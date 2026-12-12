// ═══════════════════════════════════════════════════════════════════════════
// uzak-hiz-siniri-inceleme.test.ts — 🌐 uzak MCP yüzünde hız sınırının kenar durumları
//
//   uzak-sunucu.test.ts sınırın olağan yolunu ölçer. Bu süit inceleme sırasında
//   bulunan kenar durumlarını sınar:
//     - anahtar yalnız CF-Connecting-IP'den gelir; vekil başlıkları sınırı aşamaz;
//     - adressiz istekler ortak bir kovaya düşer, sınırı atlamaz;
//     - aynı /64 içinde adres değiştirmek sınırı aşamaz;
//     - 429 gövde okunmadan ve Retry-After başlığıyla döner;
//     - kök yolu sayılmaz, /mcp'ye gelen GET ve OPTIONS sayılır;
//     - bağ yoksa yalıtım sayacı yine durdurur;
//     - Node kabuğunda istemcinin uydurduğu CF-Connecting-IP yok sayılır.
//   `todo` ile işaretli sınamalar bugünkü kodda bulunan hataları belgeler;
//   düzeltme gelince işaret kaldırılır.
// ═══════════════════════════════════════════════════════════════════════════
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "../src/uzak/kip.ts";

uzakKipiAc();

const { indeksUret } = await import("../src/uzak/indeks-uret.ts");
const { IndeksOkuyucu } = await import("../src/uzak/indeks.ts");
const { bellekHizSiniri, IP_SINIRI, KURESEL_SINIR, uzakIsleyici } = await import("../src/uzak/isleyici.ts");

const MOTOR_KOKU = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, "");
const ORNEK = resolve(MOTOR_KOKU, "ogreti/ornek/altin_yol");
const DEPO = "nexivion-labs/ornek";
const PAKET = join(mkdtempSync(join(tmpdir(), "uzak-hiz-paket-")), "uzak-paket");

let okuyucu: InstanceType<typeof IndeksOkuyucu>;

before(async () => {
  await indeksUret({ kok: ORNEK, cikti: PAKET, depo: DEPO, islem: "abc1234def", zaman: "2026-12-12T00:00:00Z" });
  okuyucu = new IndeksOkuyucu({ oku: (y) => { try { return readFileSync(join(PAKET, y), "utf8"); } catch { return undefined; } } });
  okuyucu.isit();
});

const taze = (bagBeklenir = false): ReturnType<typeof uzakIsleyici> => uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, bagBeklenir });
const PING = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });
const istek = (basliklar: Record<string, string> = {}, yontem = "POST"): Request => new Request("http://yerel/mcp", {
  method: yontem, headers: basliklar, ...(yontem === "POST" ? { body: PING } : {}),
});
const gecen = (kodlar: number[]): number => kodlar.filter((k) => k === 200).length;

// ── anahtarın kaynağı ──────────────────────────────────────────────────────

test("hız sınırı anahtarı: X-Forwarded-For, X-Real-IP ve True-Client-IP değiştirmek sınırı aşamaz", async () => {
  const isle = taze();
  const kodlar: number[] = [];
  for (let i = 0; i < IP_SINIRI + 2; i++) {
    kodlar.push((await isle(istek({
      "CF-Connecting-IP": "198.51.100.20",
      "X-Forwarded-For": `192.0.2.${i}`, "X-Real-IP": `192.0.2.${i}`, "True-Client-IP": `192.0.2.${i}`,
    }), { ERISIM_KIPI: "acik" })).status);
  }
  assert.equal(gecen(kodlar), IP_SINIRI, "vekil başlıkları anahtara girmez");
  assert.equal(kodlar.at(-1), 429);
});

test("hız sınırı anahtarı: CF-Connecting-IP taşımayan istekler tek kovada sayılır, sınırı atlamaz", async () => {
  const isle = taze();
  const kodlar: number[] = [];
  for (let i = 0; i < IP_SINIRI + 1; i++) kodlar.push((await isle(istek(), { ERISIM_KIPI: "acik" })).status);
  assert.equal(gecen(kodlar), IP_SINIRI);
  assert.equal(kodlar.at(-1), 429);
  const bos = await isle(istek({ "CF-Connecting-IP": "   " }), { ERISIM_KIPI: "acik" });
  assert.equal(bos.status, 429, "boş başlık da aynı adressiz kovaya düşer");
});

test("hız sınırı anahtarı: aynı /64 içinde adres değiştirmek sınırı aşamaz, başka /64 kendi sayacıyla geçer", async () => {
  const isle = taze();
  const kodlar: number[] = [];
  for (let i = 0; i < IP_SINIRI + 1; i++) {
    kodlar.push((await isle(istek({ "CF-Connecting-IP": `2001:db8:1:2:${(i + 1).toString(16)}::${i}` }), { ERISIM_KIPI: "acik" })).status);
  }
  assert.equal(gecen(kodlar), IP_SINIRI);
  assert.equal(kodlar.at(-1), 429);
  assert.equal((await isle(istek({ "CF-Connecting-IP": "2001:db8:1:3::1" }), { ERISIM_KIPI: "acik" })).status, 200);
});

// ── 429'un biçimi ve sırası ────────────────────────────────────────────────

test("429: gövde okunmadan döner; IP ve ortak sınırın ikisi de Retry-After taşır", async () => {
  const isle = taze();
  for (let i = 0; i < IP_SINIRI; i++) await isle(istek({ "CF-Connecting-IP": "198.51.100.30" }), { ERISIM_KIPI: "acik" });
  const asan = istek({ "CF-Connecting-IP": "198.51.100.30" });
  const y = await isle(asan, { ERISIM_KIPI: "acik" });
  assert.equal(y.status, 429);
  assert.equal(y.headers.get("Retry-After"), "60");
  assert.equal(asan.bodyUsed, false, "sınırı aşan isteğin gövdesine dokunulmaz");

  const ortak = taze();
  const kodlar: number[] = [];
  let son: Response | undefined;
  for (let i = 0; i <= KURESEL_SINIR; i++) {
    son = await ortak(istek({ "CF-Connecting-IP": `203.0.113.${i}` }), { ERISIM_KIPI: "acik" });
    kodlar.push(son.status);
  }
  assert.equal(gecen(kodlar), KURESEL_SINIR);
  assert.equal(son?.status, 429);
  assert.equal(son?.headers.get("Retry-After"), "60");
  assert.match(((await son!.json()) as { error: { message: string } }).error.message, /yoğun/);
});

test("hangi istekler sayılır: kök ve bilinmeyen yol sayılmaz; /mcp'ye gelen GET ve OPTIONS sayılır", async () => {
  const isle = taze();
  const ip = { "CF-Connecting-IP": "198.51.100.40" };
  for (let i = 0; i < IP_SINIRI * 3; i++) {
    assert.equal((await isle(new Request("http://yerel/", { headers: ip }), { ERISIM_KIPI: "acik" })).status, 200);
    assert.equal((await isle(new Request("http://yerel/baska", { headers: ip }), { ERISIM_KIPI: "acik" })).status, 404);
  }
  assert.equal((await isle(istek(ip), { ERISIM_KIPI: "acik" })).status, 200, "kök ve 404 yolları sayaca girmez");
  const kodlar: number[] = [];
  for (let i = 0; i < IP_SINIRI - 1; i++) kodlar.push((await isle(istek(ip, i % 2 ? "GET" : "OPTIONS"), { ERISIM_KIPI: "acik" })).status);
  // Yanıt kodu bu sınamanın konusu değildir (OPTIONS ileride CORS ön isteği olarak
  // 204 alabilir); ölçülen yalnız bu isteklerin sınıra sayılıp 429 almamasıdır.
  assert.ok(kodlar.every((k) => k !== 429), "sınır dolmadan GET ve OPTIONS 429 almaz");
  const son = await isle(istek(ip), { ERISIM_KIPI: "acik" });
  assert.equal(son.status, 429, "GET ve OPTIONS da sınıra sayıldığı için POST durur");
});

// ── bağın yokluğu ve hatası ────────────────────────────────────────────────

test("bağ yoksa (Workers kabuğu) yalıtım sayacı yine durdurur ve istek geçmez", async () => {
  const asil = console.warn;
  console.warn = () => {};
  try {
    const isle = taze(true);
    const kodlar: number[] = [];
    for (let i = 0; i < IP_SINIRI + 1; i++) kodlar.push((await isle(istek({ "CF-Connecting-IP": "198.51.100.50" }), { ERISIM_KIPI: "acik" })).status);
    assert.equal(gecen(kodlar), IP_SINIRI);
    assert.equal(kodlar.at(-1), 429);
  } finally {
    console.warn = asil;
  }
});

test("bağ hata fırlatırsa işleyici reddedilmez: yanıt 500 değil, yalıtım sayacına ya da açık bir 429/503'e düşer",
  { todo: "isleyici.ts sinirla(): ortam.HIZ_SINIRI.limit() hatası yakalanmıyor; Workers'ta istek yakalanmamış hatayla (1101/500) biter ve bu davranış OKU.md'de yazılı değil" },
  async () => {
    const isle = taze(true);
    const bozuk = { limit: (): Promise<{ success: boolean }> => Promise.reject(new Error("bağ ulaşılamaz")) };
    const ortam = { ERISIM_KIPI: "acik", HIZ_SINIRI: bozuk, KURESEL_SINIR: bozuk };
    const y = await isle(istek({ "CF-Connecting-IP": "198.51.100.60" }), ortam);
    assert.ok([200, 429, 503].includes(y.status), `beklenmeyen durum: ${y.status}`);
  });

// ── doğrulama ile sınırın sırası ───────────────────────────────────────────

test("yanlış anahtar: sınırı aşan adres dış doğrulama ucuna yeniden sorulmaz",
  { todo: "isleyici.ts: dogrulayici.dogrula() sinirla()'dan ÖNCE koşuyor; 429 alan adres her istekte DOGRULAMA_ADRESI'ne yeni bir dış istek açtırır (sınırsız iç gözlem çağrısı)" },
  async () => {
    const asilFetch = globalThis.fetch;
    let disCagri = 0;
    globalThis.fetch = (async () => {
      disCagri++;
      return new Response(JSON.stringify({ active: false }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    try {
      const isle = taze();
      const ortam = { ERISIM_KIPI: "anahtarli", DOGRULAMA_ADRESI: "https://dogrula.example/introspect" };
      const kodlar: number[] = [];
      for (let i = 0; i < IP_SINIRI + 5; i++) {
        kodlar.push((await isle(istek({ "CF-Connecting-IP": "198.51.100.70", Authorization: `Bearer yanlis-${i}` }), ortam)).status);
      }
      assert.equal(kodlar.filter((k) => k === 403).length, IP_SINIRI);
      assert.equal(kodlar.at(-1), 429);
      assert.ok(disCagri <= IP_SINIRI, `sınırı aştıktan sonra dış uca ${disCagri - IP_SINIRI} ek çağrı gitti`);
    } finally {
      globalThis.fetch = asilFetch;
    }
  });

// ── yalıtım sayacının belleği ve penceresi ─────────────────────────────────

test("bellek hız sınırı: bellek dolunca boşaltma etkin anahtarın sayacını sıfırlamaz",
  { todo: "isleyici.ts bellekHizSiniri(): enCokAnahtar aşılınca sayac.clear() süresi dolmamış sayaçları da siler; çok sayıda /64 ile (429 alan istekler de anahtar ekler) sınırı dolmuş adres yeniden açılır. Bellek dolunca ne yapılacağı (yeni anahtarı reddetmek, boşta kalan anahtarı atmak ya da başka bir yol) mimari bir karardır ve bu sınama onu seçmez; yalnız dolmuş sayacın pencere bitmeden açılmadığını ölçer" },
  async () => {
    const s = bellekHizSiniri(1, 60_000, 2);
    assert.equal((await s.limit({ key: "a" })).success, true);
    assert.equal((await s.limit({ key: "a" })).success, false);
    await s.limit({ key: "b" });
    await s.limit({ key: "c" });
    assert.equal((await s.limit({ key: "a" })).success, false, "dolmuş sayaç pencere bitmeden açılmamalı");
  });

test("bellek hız sınırı: pencere sınırında art arda gelen yığın 60 saniyede sınırın iki katını geçiremez",
  { todo: "isleyici.ts bellekHizSiniri(): sabit pencere; pencerenin son milisaniyesi ile yenisinin ilkinde 2×sınır istek geçer — OKU.md'deki '11. istekte 429' iddiası pencere sınırında tutmaz (düşük önem)" },
  async () => {
    const asil = Date.now;
    let simdi = 1_000_000;
    Date.now = () => simdi;
    try {
      const s = bellekHizSiniri(10, 60_000);
      await s.limit({ key: "a" });                  // pencere t=0'da açılır
      simdi += 59_999;
      let sonDakika = 0;
      for (let i = 0; i < 9; i++) if ((await s.limit({ key: "a" })).success) sonDakika++;
      simdi += 1;
      for (let i = 0; i < 10; i++) if ((await s.limit({ key: "a" })).success) sonDakika++;
      assert.ok(sonDakika <= 10, `1 ms içinde ${sonDakika} istek geçti`);
    } finally {
      Date.now = asil;
    }
  });

// ── Node kabuğu ────────────────────────────────────────────────────────────

/** Boş bir port seçer (işletim sistemine sorarak). */
async function bosPort(): Promise<number> {
  const bos = createServer();
  await new Promise<void>((tamam) => bos.listen(0, "127.0.0.1", tamam));
  const adres = bos.address();
  const port = typeof adres === "object" && adres ? adres.port : 0;
  await new Promise<void>((tamam) => bos.close(() => tamam()));
  return port;
}

/** Node kabuğunu açar; "hazır" satırını bekler, çocuk erken çıkarsa yeni portla en çok üç kez dener. */
async function kabukAc(ortam: Record<string, string>): Promise<{ surec: ChildProcess; port: number }> {
  let sonHata: Error | undefined;
  for (let deneme = 0; deneme < 3; deneme++) {
    const port = await bosPort();
    const surec: ChildProcess = spawn(process.execPath, [fileURLToPath(new URL("../src/uzak/sunucu.ts", import.meta.url))], {
      env: { PATH: process.env.PATH ?? "", PORT: String(port), ...ortam },
      stdio: ["ignore", "ignore", "pipe"],
    });
    try {
      await new Promise<void>((tamam, ret) => {
        let hata = "";
        const sure = setTimeout(() => ret(new Error(`sunucu açılmadı: ${hata}`)), 30_000);
        surec.stderr!.on("data", (b: Buffer) => {
          const m = b.toString();
          hata += m;
          if (m.includes("hazır")) { clearTimeout(sure); tamam(); }
        });
        surec.once("exit", (kod) => { clearTimeout(sure); ret(new Error(`sunucu ${kod} koduyla çıktı: ${hata}`)); });
      });
      return { surec, port };
    } catch (e) {
      surec.kill();
      sonHata = e as Error;
    }
  }
  throw sonHata ?? new Error("sunucu açılmadı");
}

test("Node kabuğu (açık kip): istemcinin uydurduğu CF-Connecting-IP ve X-Forwarded-For yok sayılır", async () => {
  // sunucu.ts PORT=0 ile açılınca gerçek portu değil 0'ı yazar ve izinli Host
  // listesini de 0 ile kurar; bu yüzden boş bir port önceden seçilir. Seçim ile
  // çocuğun dinlemeye başlaması arasındaki yarışta çocuk erken çıkarsa yeni bir
  // portla yeniden denenir. Bekleme sabit değildir: çocuk çıkarsa hemen düşer.
  const { surec, port } = await kabukAc({ UZAK_PAKET: PAKET, ERISIM_KIPI: "acik" });
  try {
    const kodlar: number[] = [];
    for (let i = 0; i < IP_SINIRI + 1; i++) {
      const y = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": `192.0.2.${i}`, "X-Forwarded-For": `192.0.2.${i}` },
        body: PING,
      });
      await y.arrayBuffer();
      kodlar.push(y.status);
    }
    assert.equal(gecen(kodlar), IP_SINIRI, "anahtar soketin adresidir");
    assert.equal(kodlar.at(-1), 429);
  } finally {
    surec.kill();
  }
});
