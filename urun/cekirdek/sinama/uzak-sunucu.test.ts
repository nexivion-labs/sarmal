// ═══════════════════════════════════════════════════════════════════════════
// uzak-sunucu.test.ts — 🌐 uzak MCP yüzü (src/uzak/)
//
//   Uzak sunucu depoya bağlı araçları ön-hesaplı indeksten cevaplar. Bu süit
//   örnek bir çalışma alanı (ogreti/ornek/altin_yol) için indeksi üretir ve
//   şunları ölçer:
//     - indeksteki her cevap motorun aynı çağrıya verdiği cevapla bayt bayt aynı;
//     - hiçbir yanıt 401 değil: anahtarlı kipte anahtarsız ve yanlış anahtarlı
//       istek 403 alır, /.well-known yolları 404'tür (Claude OAuth akışına girmez);
//     - açık kipte anahtarsız istek IP (IPv6'da /64) başına ve ortak sınırla geçer
//       (429), yanlış anahtar sınıra sayılır ve 403 alır, toplu istek en çok 10 mesaj;
//     - sınır iki katmanlıdır: geciken Cloudflare bağı yalıtımın kesin sayacını aşamaz;
//     - isteğe bağlı kesin sayaç (Durable Object) her isteğe yeni bağlantı açan
//       istemciyi de 11. istekte durdurur; cevap vermezse öteki katmanlar sayar;
//     - salt okunur kip, dizin kilidi, gövde sınırı, doğrulayıcı arayüzü;
//     - Node kabuğu gövdeyi okumadan önce kimliği denetler.
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpIstegi } from "node:http";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "../src/uzak/kip.ts";

// Dil makineye bağlı kalmasın: sunucu dili her çağrıda okur (reader-language.ts).
// The answer must not depend on the machine: the server reads the language on every call.
process.env["SARMAL_DIL"] = "tr";

uzakKipiAc();

const { disGirisler, indeksUret } = await import("../src/uzak/indeks-uret.ts");
const { IndeksOkuyucu } = await import("../src/uzak/indeks.ts");
const { ANTHROPIC_SINIRI, anthropicCikisiMi, bellekHizSiniri, EN_COK_TOPLU, GUNLUK_IP_PAYI, GUNLUK_NESNE_ADI, gunlukSayacaSor, GUNLUK_TAVAN, IP_SINIRI, KURESEL_SINIR, kesinSayacaSor, SAYAC_UYARI_ARALIGI_MS, SAYAC_ZAMAN_ASIMI_MS, sinirAnahtari, tavanOku, uzakIsleyici } = await import("../src/uzak/isleyici.ts");
const { EN_BUYUK_GUNLUK_TAVAN, EN_BUYUK_SINIR, GUN_MS, GUNLUK_KAYIT_ARALIGI, PENCERE_MS, pencereKarari, SayacNesnesi } = await import("../src/uzak/sayac-nesnesi.ts");
const { belirtecAl, disDogrulayici, dogrulayiciKur, esitMi, statikDogrulayici } = await import("../src/uzak/dogrulayici.ts");
const { isle: motorIsle } = await import("../src/mcp.ts");

const MOTOR_KOKU = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, "");
const ORNEK = resolve(MOTOR_KOKU, "ogreti/ornek/altin_yol");
const DEPO = "nexivion-labs/ornek";
const PAKET = join(mkdtempSync(join(tmpdir(), "uzak-paket-")), "uzak-paket");
const ANAHTAR = "gizli-anahtar";

type Sonuc = { content: Array<{ type: string; text: string }>; isError: boolean };
let okuyucu: InstanceType<typeof IndeksOkuyucu>;
let isle: ReturnType<typeof uzakIsleyici>;

/** Motorun cevabı, indeks üreticisinin yaptığı gibi yerel kök "sahip/depo" biçimine çevrilmiş. */
function motorCevabi(name: string, args: Record<string, unknown>): Sonuc {
  const c = motorIsle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) as { result: Sonuc };
  const sade = (t: string): string => t.split(`${ORNEK}/`).join(`${DEPO}/`).split(ORNEK).join(DEPO);
  return JSON.parse(sade(JSON.stringify(c.result))) as Sonuc;
}

/** Bir aracın indeksteki bütün anahtarları. */
function anahtarlar(arac: string): string[] {
  const klasor = join(PAKET, "indeks", arac);
  return readdirSync(klasor).flatMap((d) => Object.keys(JSON.parse(readFileSync(join(klasor, d), "utf8")) as object)).sort();
}

before(async () => {
  await indeksUret({ kok: ORNEK, cikti: PAKET, depo: DEPO, islem: "abc1234def", zaman: "2026-12-12T00:00:00Z" });
  okuyucu = new IndeksOkuyucu({ oku: (y) => { try { return readFileSync(join(PAKET, y), "utf8"); } catch { return undefined; } } });
  okuyucu.isit();
  isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
});

// ── indeks = motor ─────────────────────────────────────────────────────────

test("indeks: gezin ve etki her KOD için motorla bayt bayt aynı", () => {
  const kodlar = anahtarlar("gezin");
  assert.ok(kodlar.length > 10, `örnekte yeterli KOD yok: ${kodlar.length}`);
  for (const kod of kodlar) {
    assert.deepEqual(okuyucu.cagir("gezin", { kod }), motorCevabi("gezin", { dizin: ORNEK, kod }), `gezin ${kod}`);
    assert.deepEqual(okuyucu.cagir("etki", { kod }), motorCevabi("etki", { dizin: ORNEK, kod }), `etki ${kod}`);
  }
});

test("indeks: büyük graf kökü sayfalanır; sayfalar birleşince motorun düğüm listesi çıkar", () => {
  const kucukButce = new IndeksOkuyucu({ oku: (y) => { try { return readFileSync(join(PAKET, y), "utf8"); } catch { return undefined; } } }, { grafSayfaBayti: 256 });
  // En çok düğümlü kök: sayfalanmaya en elverişli olan.
  const kok = anahtarlar("graf").map((k) => [k, (JSON.parse(motorCevabi("graf", { dizin: ORNEK, kok: k }).content[0]!.text) as { düğümler: unknown[] }).düğümler.length] as const)
    .sort((a, b) => b[1] - a[1])[0]![0];
  const motor = JSON.parse(motorCevabi("graf", { dizin: ORNEK, kok }).content[0]!.text) as { düğümler: unknown[] } & Record<string, unknown>;
  const ilk = kucukButce.cagir("graf", { kok })!;
  assert.equal(ilk.isError, false);
  assert.equal(ilk.content.length, 2, "sayfalı cevap sayfa bilgisini ikinci içerikte taşır");
  const m = /sayfa 1\/(\d+)/.exec(ilk.content[1]!.text);
  assert.ok(m, ilk.content[1]!.text);
  const toplam = Number(m[1]);
  assert.ok(toplam > 1, "küçük bütçeyle kök birden çok sayfaya bölünmeli");
  const birlesik: unknown[] = [];
  for (let s = 1; s <= toplam; s++) {
    const c = kucukButce.cagir("graf", { kok, sayfa: s })!;
    assert.equal(c.isError, false, `sayfa ${s}`);
    const j = JSON.parse(c.content[0]!.text) as { düğümler: unknown[] } & Record<string, unknown>;
    assert.ok(j.düğümler.length >= 1);
    // İskelet (kopuk uçlar, özet) her sayfada tam ve motorla aynı.
    assert.deepEqual({ ...j, düğümler: [] }, { ...motor, düğümler: [] }, `sayfa ${s} iskeleti`);
    birlesik.push(...j.düğümler);
    if (s === toplam) assert.match(c.content[1]!.text, /son sayfa/);
    else assert.match(c.content[1]!.text, new RegExp(`sayfa: ${s + 1}`));
  }
  assert.deepEqual(birlesik, motor.düğümler, "sayfalar sırayla birleşince motorun düğüm listesi");
  for (const kotu of [0, toplam + 1, 1.5, "2"]) {
    assert.equal(kucukButce.cagir("graf", { kok, sayfa: kotu })!.isError, true, `geçersiz sayfa ${String(kotu)}`);
  }
  // Varsayılan bütçede örnek kökler sığar: sayfa: 1 de tam cevabı verir.
  assert.deepEqual(okuyucu.cagir("graf", { kok, sayfa: 1 }), motorCevabi("graf", { dizin: ORNEK, kok }));
});

test("indeks: graf { kok } her kök için motorla bayt bayt aynı; kök verilmezse özet", () => {
  for (const kok of anahtarlar("graf")) {
    assert.deepEqual(okuyucu.cagir("graf", { kok }), motorCevabi("graf", { dizin: ORNEK, kok }), `graf ${kok}`);
  }
  assert.deepEqual(okuyucu.cagir("graf", {}), motorCevabi("graf", { dizin: ORNEK }));
});

test("indeks: sef, karne, iskelet ve denetle { yol } motorla aynı", () => {
  for (const adim of anahtarlar("sef")) assert.deepEqual(okuyucu.cagir("sef", { adim }), motorCevabi("sef", { dizin: ORNEK, adim }), `sef ${adim}`);
  assert.deepEqual(okuyucu.cagir("karne", {}), motorCevabi("karne", { dizin: ORNEK }));
  assert.deepEqual(okuyucu.cagir("iskelet", {}), motorCevabi("iskelet", { dizin: ORNEK }));
  for (const anahtar of anahtarlar("denetle")) {
    const [yol, agac] = anahtar.split("#");
    assert.deepEqual(okuyucu.cagir("denetle", { yol: `${DEPO}/${yol}`, agac: agac === "agac" }),
      motorCevabi("denetle", { yol: join(ORNEK, yol!), agac: agac === "agac" }), `denetle ${anahtar}`);
  }
});

test("indeks: bul her aramada motorla aynı (Türkçe küçük harf, 50 sonuç sınırı, boş sonuç)", () => {
  for (const metin of ["a", "e", "API", "İ", "ı", "yol", "altin", "hiç-geçmeyen-bir-söz", ""]) {
    assert.deepEqual(okuyucu.cagir("bul", { metin }), motorCevabi("bul", { dizin: ORNEK, metin }), `bul "${metin}"`);
  }
});

test("indeks: boş argüman motorla aynı; bilinmeyen KOD, yabancı dizin ve '..' anlaşılır hata verir", () => {
  for (const [arac, alan] of [["gezin", "kod"], ["etki", "kod"], ["sef", "adim"]] as const) {
    assert.deepEqual(okuyucu.cagir(arac, { [alan]: "" }), motorCevabi(arac, { dizin: ORNEK, [alan]: "" }), arac);
    const yok = okuyucu.cagir(arac, { [alan]: "YOK-BOYLE-BIR-KOD" })!;
    assert.equal(yok.isError, true);
    assert.match(yok.content[0]!.text, /uzak indekste yok/);
  }
  const yabanci = okuyucu.cagir("gezin", { kod: "A", dizin: "baska/depo" })!;
  assert.match(yabanci.content[0]!.text, /yalnız nexivion-labs\/ornek deposunun kökünü/);
  const kod = anahtarlar("gezin")[0];
  for (const dizin of [DEPO, `${DEPO}/`, ".", "", "NEXIVION-LABS/Ornek"]) {
    assert.deepEqual(okuyucu.cagir("gezin", { kod, dizin }), okuyucu.cagir("gezin", { kod }), `dizin "${dizin}"`);
  }
  assert.match(okuyucu.cagir("denetle", { yol: "../yasa/x.sar" })!.content[0]!.text, /depo dışına/);
  assert.equal(okuyucu.cagir("denetle", { kaynak: "x" }), undefined, "kaynak verilen denetle canlı koşar");
  assert.equal(okuyucu.cagir("kurallar", {}), undefined, "indekslenmeyen araç canlı koşar");
});

test("indeks: sürümü uyuşmayan ya da eksik paket açılmaz", () => {
  assert.throws(() => new IndeksOkuyucu({ oku: () => undefined }), /meta\.json yok/);
  assert.throws(() => new IndeksOkuyucu({ oku: () => JSON.stringify({ surum: 99 }) }), /sürümü 99/);
});

// ── HTTP yüzü ──────────────────────────────────────────────────────────────

const ORTAM = { ERISIM_ANAHTARI: ANAHTAR };
let kimlik = 0;
// Yanıt gövdesi JSON-RPC'nin serbest biçimli sonucudur; sınama alanları tek tek okur.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function cagir(method: string, params: unknown, yetki: string | null = `Bearer ${ANAHTAR}`, language?: string): Promise<{ status: number; basliklar: Headers; govde: any }> {
  const yanit = await isle(new Request("http://yerel/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(yetki ? { Authorization: yetki } : {}), ...(language ? { "Accept-Language": language } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++kimlik, method, params }),
  }), ORTAM);
  const metin = await yanit.text();
  const json = (yanit.headers.get("Content-Type") ?? "").includes("json");
  return { status: yanit.status, basliklar: yanit.headers, govde: json && metin ? JSON.parse(metin) : metin };
}
const aracMetni = (g: { result: { content: Array<{ text: string }> } }): string => g.result.content[0]!.text;

test("hiçbir yanıt 401 değil: anahtarsız ve yanlış anahtar 403, OAuth keşif yolları 404", async () => {
  for (const yetki of [null, "Bearer yanlis", "Basic eA==", `Bearer ${ANAHTAR}x`]) {
    const y = await cagir("initialize", {}, yetki);
    assert.equal(y.status, 403, String(yetki));
    assert.equal(y.basliklar.get("WWW-Authenticate"), null);
    assert.equal(y.govde.error.code, -32001);
  }
  for (const yol of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp",
    "/.well-known/oauth-authorization-server", "/authorize", "/register", "/token", `/mcp/${ANAHTAR}`]) {
    const y = await isle(new Request(`http://yerel${yol}`, { method: "POST", headers: { Authorization: `Bearer ${ANAHTAR}` } }), ORTAM);
    assert.equal(y.status, 404, yol);
  }
  const asil = console.error;
  const gunluk: string[] = [];
  console.error = (...p: unknown[]) => { gunluk.push(p.map(String).join(" ")); };
  try {
    const ayarsiz = await isle(new Request("http://yerel/mcp", { method: "POST", body: "{}" }), {});
    assert.equal(ayarsiz.status, 503, "anahtarı ayarlanmamış sunucu kimseye açılmaz");
    assert.doesNotMatch(await ayarsiz.text(), /ERISIM_ANAHTARI|DOGRULAMA_ADRESI/, "503 ayar adı söylemez");
    assert.ok(gunluk.some((g) => /ERISIM_ANAHTARI/.test(g)), "eksik ayar günlüğe yazılır");
  } finally {
    console.error = asil;
  }
});

test("initialize ve tools/list: yazan ve alt süreç açan araçlar yok, dizin uzak biçimi anlatır", async () => {
  const ilk = await cagir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "sinama", version: "1" } });
  assert.equal(ilk.status, 200);
  const talimat: string = ilk.govde.result.instructions;
  assert.match(talimat, /salt okunur.*nexivion-labs\/ornek.*abc1234/s);
  // Dizin ölçütü: talimat yalnız betimler; ajana çalışma düzeni dayatmaz ve
  // uzakta olmayan araçları anmaz (yerel talimat devralınmaz).
  assert.ok(talimat.length < 1200, `talimat kısa kalmalı (${talimat.length} karakter)`);
  for (const yasak of [/ÖNCE|FIRST/, /ELLE YAZILMAZ|NEVER hand-written/, /Founder/, /denetle-proje/, /dogus/, /durum-guncelle/, /grep/]) {
    assert.doesNotMatch(talimat, yasak, `talimat '${yasak}' taşımamalı`);
  }
  const y = await cagir("tools/list", {});
  const adlar: string[] = y.govde.result.tools.map((a: { name: string }) => a.name);
  assert.equal(adlar.length, 15, adlar.join(","));
  for (const kapali of ["durum-guncelle", "dogus", "denetle-proje"]) assert.ok(!adlar.includes(kapali), kapali);
  const gezin = y.govde.result.tools.find((a: { name: string }) => a.name === "gezin");
  assert.match(gezin.inputSchema.properties.dizin.description, /^Uzak kip: verilmez ya da "nexivion-labs\/ornek"/);
  const graf = y.govde.result.tools.find((a: { name: string }) => a.name === "graf");
  assert.equal(graf.inputSchema.properties.sayfa?.type, "integer", "uzak kipte graf sayfa alanı taşır");
});

test("tools/list her çağrıda aynıdır; uzak notlar üst üste binmez / the list does not grow from call to call", async () => {
  for (const lang of ["tr", "en"]) {
    const list = async (): Promise<unknown> => (await cagir("tools/list", {}, undefined, lang)).govde.result.tools;
    const first = await list();
    await list();
    assert.deepEqual(await list(), first, lang);
  }
});

test("tools/list: uzak kipte her araç başlık ve salt okunur ipucu taşır; iskelet yazar ipucu taşımaz", async () => {
  const y = await cagir("tools/list", {});
  for (const a of y.govde.result.tools as Array<{ name: string; title?: string; description?: string; annotations?: Record<string, unknown> }>) {
    assert.ok(a.title, `${a.name}: title yok`);
    assert.ok(a.name.length <= 64, `${a.name}: ad 64 karakteri aşıyor`);
    assert.equal(a.annotations?.readOnlyHint, true, `${a.name}: readOnlyHint true değil`);
    assert.ok(!("destructiveHint" in (a.annotations ?? {})), `${a.name}: destructiveHint taşımamalı`);
  }
  const iskelet = y.govde.result.tools.find((a: { name: string }) => a.name === "iskelet");
  assert.ok(iskelet.description.startsWith("Uzak kip salt okunurdur"), iskelet.description);
});

/** Bir klasör ağacının bütün yolları, boyutları ve değişme anları; yazım olup olmadığını ölçer. */
function agacIzi(kok: string): string[] {
  return (readdirSync(kok, { recursive: true }) as string[]).sort().map((y) => {
    const d = statSync(join(kok, y));
    return `${y}|${d.size}|${d.mtimeMs}`;
  });
}

test("tools/call: uzak kipte iskelet { uret: true } dosya yazmaz, yalnız önizleme döner", async () => {
  const onceOrnek = agacIzi(ORNEK);
  const oncePaket = agacIzi(PAKET);
  const onceCalisma = readdirSync(process.cwd()).sort();
  const y = await cagir("tools/call", { name: "iskelet", arguments: { uret: true } });
  assert.equal(y.govde.result.isError, false, aracMetni(y.govde));
  assert.match(aracMetni(y.govde), /^ℹ️ Uzak kip salt okunurdur; iskelet yalnız önizleme olarak gösterildi, hiçbir dosya yazılmadı\./);
  const onizleme = await cagir("tools/call", { name: "iskelet", arguments: {} });
  assert.ok(aracMetni(y.govde).endsWith(aracMetni(onizleme.govde)), "uret: true cevabı önizlemeden başka bir şey taşıyor");
  assert.deepEqual(agacIzi(ORNEK), onceOrnek, "iskelet örnek ağaca yazdı");
  assert.deepEqual(agacIzi(PAKET), oncePaket, "iskelet indeks paketine yazdı");
  assert.deepEqual(readdirSync(process.cwd()).sort(), onceCalisma, "iskelet çalışma dizinine yazdı");
});

test("indeks: iskelet cevabı eksik indeks çökmez, anlaşılır hata verir", () => {
  const eksik = new IndeksOkuyucu({ oku: (y) => {
    if (y === "tek.json") {
      const tek = JSON.parse(readFileSync(join(PAKET, y), "utf8")) as Record<string, unknown>;
      delete tek.iskelet;
      return JSON.stringify(tek);
    }
    try { return readFileSync(join(PAKET, y), "utf8"); } catch { return undefined; }
  } });
  eksik.isit();
  for (const arg of [{}, { uret: true }]) {
    const c = eksik.cagir("iskelet", arg) as Sonuc;
    assert.equal(c.isError, true);
    assert.match(c.content[0]!.text, /✖ iskelet: uzak indekste iskelet cevabı yok/);
  }
});

test("tools/call: indeksli cevap işleme notunu taşır, canlı araç kanondan koşar, kapalı araç gerekçe verir", async () => {
  const kod = anahtarlar("gezin")[0]!;
  const g = await cagir("tools/call", { name: "gezin", arguments: { kod } });
  assert.deepEqual(g.govde.result.content.slice(0, -1), motorCevabi("gezin", { dizin: ORNEK, kod }).content);
  assert.match(g.govde.result.content.at(-1).text, /📇 Uzak indeks: nexivion-labs\/ornek @ abc1234/);
  const k = await cagir("tools/call", { name: "kurallar", arguments: { dizin: "/etc" } });
  assert.equal(k.govde.result.isError, false, aracMetni(k.govde));
  assert.match(aracMetni(k.govde), /kanon/);
  const d = await cagir("tools/call", { name: "denetle", arguments: { kaynak: "Adım X-A01 {\n}\n" } });
  assert.match(aracMetni(d.govde), /DENETİM \(1 hata/);
  const yaz = await cagir("tools/call", { name: "durum-guncelle", arguments: { kod: "X", durum: "tamamlandı" } });
  assert.equal(yaz.govde.result.isError, true);
  assert.match(aracMetni(yaz.govde), /salt okunur/);
});

test("IKD-DIL-A05 · İngilizce cevap: indeks motorla aynı, dil çağrıdan ya da Accept-Language başlığından gelir / English answers", async () => {
  const lang = "en";
  for (const kod of anahtarlar("gezin").filter((k) => !k.endsWith(".json")).slice(0, 12)) {
    assert.deepEqual(okuyucu.cagir("gezin", { kod }, lang), motorCevabi("gezin", { dizin: ORNEK, kod, lang }), `gezin ${kod}`);
    assert.deepEqual(okuyucu.cagir("etki", { kod }, lang), motorCevabi("etki", { dizin: ORNEK, kod, lang }), `etki ${kod}`);
  }
  for (const adim of anahtarlar("sef")) assert.deepEqual(okuyucu.cagir("sef", { adim }, lang), motorCevabi("sef", { dizin: ORNEK, adim, lang }), `sef ${adim}`);
  for (const [arac, arg] of [["karne", {}], ["iskelet", {}], ["graf", {}], ["bul", { metin: "a" }], ["bul", { metin: "qqqq" }], ["gezin", {}], ["bul", {}]] as const) {
    assert.deepEqual(okuyucu.cagir(arac, arg, lang), motorCevabi(arac, { dizin: ORNEK, lang, ...arg }), arac);
  }
  const closed = { name: "durum-guncelle", arguments: { kod: "X", durum: "done" } };
  assert.match(aracMetni((await cagir("tools/call", closed, undefined, "en-US,en;q=0.9")).govde), /closed in the remote mode/);
  assert.match(aracMetni((await cagir("tools/call", closed, undefined, "de-DE,tr;q=0.8,en;q=0.5")).govde), /uzak kipte kapalıdır/);
  assert.match(aracMetni((await cagir("tools/call", { name: "karne", arguments: { lang: "en" } }, undefined, "tr")).govde), /SCORECARD/, "çağrının dili önce gelir");
  const list = (await cagir("tools/list", {}, undefined, "en")).govde.result.tools as Array<{ name: string; description: string; inputSchema: { properties: Record<string, { description: string }> } }>;
  assert.match(list.find((t) => t.name === "iskelet")!.description, /^The remote mode is read-only/);
  assert.match(list.find((t) => t.name === "gezin")!.inputSchema.properties["dizin"]!.description, /^Remote mode: leave it out/);
  assert.match((await cagir("tools/list", {}, null, "en")).govde.error.message, /access key is missing/);
  assert.match((await cagir("tools/list", {}, null)).govde.error.message, /Erişim anahtarı eksik/);
});

test("gövde 256 KB ile sınırlı (beyanlı ve beyansız), bozuk JSON 400, GET 405, toplu istek desteklenir", async () => {
  const buyuk = "x".repeat(300 * 1024);
  const beyanli = await isle(new Request("http://yerel/mcp", { method: "POST", headers: { Authorization: `Bearer ${ANAHTAR}` }, body: buyuk }), ORTAM);
  assert.equal(beyanli.status, 413);
  const akis = new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < 40; i++) c.enqueue(new Uint8Array(10 * 1024)); c.close(); } });
  const beyansiz = await isle(new Request("http://yerel/mcp", { method: "POST", headers: { Authorization: `Bearer ${ANAHTAR}` }, body: akis, duplex: "half" } as RequestInit), ORTAM);
  assert.equal(beyansiz.status, 413);
  const bozuk = await isle(new Request("http://yerel/mcp", { method: "POST", headers: { Authorization: `Bearer ${ANAHTAR}` }, body: "{" }), ORTAM);
  assert.equal(bozuk.status, 400);
  const get = await isle(new Request("http://yerel/mcp", { headers: { Authorization: `Bearer ${ANAHTAR}` } }), ORTAM);
  assert.equal(get.status, 405);
  const toplu = await isle(new Request("http://yerel/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${ANAHTAR}` },
    body: JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "tools/list" }, { jsonrpc: "2.0", method: "notifications/initialized" }]),
  }), ORTAM);
  const govde = (await toplu.json()) as unknown[];
  assert.equal(govde.length, 1, "bildirim cevap üretmez");
  assert.equal(toplu.headers.get("X-Content-Type-Options"), "nosniff");
  const topluIstek = (n: number): Request => new Request("http://yerel/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${ANAHTAR}` },
    body: JSON.stringify(Array.from({ length: n }, (_, i) => ({ jsonrpc: "2.0", id: i + 1, method: "tools/list" }))),
  });
  const sinirda = await isle(topluIstek(EN_COK_TOPLU), ORTAM);
  assert.equal(((await sinirda.json()) as unknown[]).length, EN_COK_TOPLU, "10 mesaj işlenir");
  const fazla = await isle(topluIstek(EN_COK_TOPLU + 1), ORTAM);
  assert.equal(fazla.status, 400, "11 mesajlı toplu istek işlenmeden reddedilir");
  assert.equal(((await fazla.json()) as { error: { code: number } }).error.code, -32600);
});

test("motor hatası istemciye ayrıntı sızdırmaz", async () => {
  const hatali = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, motor: () => { throw new Error("gizli ayrıntı /etc/sarmal"); } });
  const asil = console.error;
  console.error = () => {};
  try {
    const y = await hatali(new Request("http://yerel/mcp", {
      method: "POST", headers: { Authorization: `Bearer ${ANAHTAR}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/list" }),
    }), ORTAM);
    const g = (await y.json()) as { id: number; error: { code: number; message: string } };
    assert.equal(g.id, 7);
    assert.equal(g.error.code, -32603);
    assert.doesNotMatch(g.error.message, /gizli|\/etc/);
  } finally {
    console.error = asil;
  }
});

test("açık kip: anahtarsız istek geçer ve IP başına sınırlanır; anahtar sınırı kaldırır; yanlış anahtar 403", async () => {
  const sorulan: string[] = [];
  let kalan = 2;
  const sahteSinir = { limit: ({ key }: { key: string }) => { sorulan.push(key); return Promise.resolve({ success: kalan-- > 0 }); } };
  const ortam = { ERISIM_KIPI: "acik", ERISIM_ANAHTARI: ANAHTAR, HIZ_SINIRI: sahteSinir };
  const istek = (yetki?: string, ip = "203.0.113.7"): Request => new Request("http://yerel/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip, ...(yetki ? { Authorization: yetki } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal((await isle(istek(), ortam)).status, 200);
  assert.equal((await isle(istek(), ortam)).status, 200);
  const asim = await isle(istek(), ortam);
  assert.equal(asim.status, 429);
  assert.equal(asim.headers.get("Retry-After"), "60");
  assert.equal(((await asim.json()) as { error: { code: number } }).error.code, -32029);
  assert.deepEqual(sorulan, ["203.0.113.7", "203.0.113.7", "203.0.113.7"], "sınırın anahtarı istemcinin IP'sidir");
  assert.equal((await isle(istek(`Bearer ${ANAHTAR}`), ortam)).status, 200, "geçerli anahtar sınıra takılmaz");
  assert.equal(sorulan.length, 3, "anahtarlı istek sınıra sorulmaz");
  assert.equal((await isle(istek("Bearer yanlis"), ortam)).status, 429, "yanlış anahtar da sınıra sayılır");
  kalan = 10;
  const yanlis = await isle(istek("Bearer yanlis"), ortam);
  assert.equal(yanlis.status, 403);
  assert.equal(yanlis.headers.get("WWW-Authenticate"), null);
  assert.equal(sorulan.length, 5);
  const anahtarsizSunucu = await isle(istek("Bearer ne-olursa"), { ERISIM_KIPI: "acik", HIZ_SINIRI: sahteSinir });
  assert.equal(anahtarsizSunucu.status, 403, "anahtar tanımlanmamış açık sunucuya gönderilen anahtar kabul edilmez");
  for (const yol of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp", "/authorize"]) {
    assert.equal((await isle(new Request(`http://yerel${yol}`), ortam)).status, 404, yol);
  }
  const kok = await isle(new Request("http://yerel/"), ortam);
  assert.match(await kok.text(), /anahtarsız; IP başına sınırlı/);
});

test("hız sınırı: IPv6 /64 bloğuna, IPv4 adresine indirgenir; ortak sınır herkesi birlikte sayar", async () => {
  assert.equal(sinirAnahtari("203.0.113.7"), "203.0.113.7");
  assert.equal(sinirAnahtari("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(sinirAnahtari("2001:db8:aa:bb:1:2:3:4"), "2001:db8:aa:bb::/64");
  assert.equal(sinirAnahtari("2001:0DB8:00aa:00bb::9"), "2001:db8:aa:bb::/64", "aynı /64 içindeki adresler aynı anahtarı alır");
  assert.equal(sinirAnahtari("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(sinirAnahtari("::1"), "0:0:0:0::/64");
  assert.equal(sinirAnahtari("fe80::1%eth0"), "fe80:0:0:0::/64");
  assert.equal(sinirAnahtari(null), "bilinmeyen");
  const sorulan: string[] = [];
  const ortam = {
    ERISIM_KIPI: "acik",
    HIZ_SINIRI: { limit: ({ key }: { key: string }) => { sorulan.push(key); return Promise.resolve({ success: true }); } },
    KURESEL_SINIR: { limit: ({ key }: { key: string }) => { sorulan.push(key); return Promise.resolve({ success: false }); } },
  };
  const y = await isle(new Request("http://yerel/mcp", {
    method: "POST", headers: { "CF-Connecting-IP": "2001:db8:aa:bb:ffff::1" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  }), ortam);
  assert.equal(y.status, 429);
  assert.equal(y.headers.get("Retry-After"), "60");
  assert.match(((await y.json()) as { error: { message: string } }).error.message, /yoğun/);
  assert.deepEqual(sorulan, ["2001:db8:aa:bb::/64", "kuresel"], "önce IP, sonra ortak sınır sorulur");
});

test("hız sınırı iki katmanlı: geciken bağ yalıtım sayacını aşamaz, bağın reddi yine 429", async () => {
  // Üretim belirtisi (2026-12-12): bağ takılıyken tek adresten 41 istek geçti, çünkü
  // Cloudflare bağı sayacı yerelde tutar ve gecikmeli eşler. Burada bağ her isteğe
  // "geç" der (gecikmenin en kötü hâli); yalıtım sayacı 11. istekte durdurmalıdır.
  const taze = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  let bagaSorulan = 0;
  const gecikenBag = { limit: () => { bagaSorulan++; return Promise.resolve({ success: true }); } };
  const ortam = { ERISIM_KIPI: "acik", HIZ_SINIRI: gecikenBag, KURESEL_SINIR: gecikenBag };
  const istek = (ip: string): Request => new Request("http://yerel/mcp", {
    method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  });
  const kodlar: number[] = [];
  for (let i = 0; i < 12; i++) kodlar.push((await taze(istek("198.51.100.9"), ortam)).status);
  assert.deepEqual(kodlar, [...Array(10).fill(200), 429, 429], "yalıtım sayacı dakikada IP_SINIRI isteği geçirir");
  assert.equal((await taze(istek("198.51.100.10"), ortam)).status, 200, "başka adres kendi sayacıyla geçer");
  assert.equal(bagaSorulan, 11 * 2, "yalıtım sayacını geçen her istek bağa da sorulur (IP ve ortak)");
  // Bağın kendisi reddederse yalıtım sayacı boş olsa bile 429.
  const reddeden = { limit: () => Promise.resolve({ success: false }) };
  const ret = await taze(istek("198.51.100.11"), { ERISIM_KIPI: "acik", HIZ_SINIRI: reddeden, KURESEL_SINIR: gecikenBag });
  assert.equal(ret.status, 429);
  // Ortak sınır da yalıtımda kesin sayılır: bağ geçirse de 51. anahtarsız istek durur.
  const ortak = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  const ortakKodlar: number[] = [];
  for (let i = 0; i < 51; i++) ortakKodlar.push((await ortak(istek(`192.0.2.${i}`), ortam)).status);
  assert.equal(ortakKodlar.filter((k) => k === 200).length, 50);
  assert.equal(ortakKodlar[50], 429);
});

test("hız sınırı: bağ hata verirse istek 500 almaz, yalıtım sayacı karar verir", async () => {
  const asil = console.error;
  const yazilan: string[] = [];
  console.error = (...p: unknown[]) => { yazilan.push(String(p[0])); };
  try {
    const taze = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const bozuk = { limit: () => Promise.reject(new Error("bağ çöktü")) };
    const ortam = { ERISIM_KIPI: "acik", HIZ_SINIRI: bozuk, KURESEL_SINIR: bozuk };
    const kodlar: number[] = [];
    for (let i = 0; i < 11; i++) {
      kodlar.push((await taze(new Request("http://yerel/mcp", {
        method: "POST", headers: { "CF-Connecting-IP": "198.51.100.77" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      }), ortam)).status);
    }
    assert.deepEqual(kodlar, [...Array(10).fill(200), 429]);
    assert.equal(yazilan.filter((y) => /bağı hata verdi/.test(y)).length, 1, "hata yalıtım başına bir kez yazılır");
  } finally {
    console.error = asil;
  }
});

test("hız sınırı: dış doğrulamada sınırı aşan adres doğrulamaya sokulmaz", async () => {
  const asilFetch = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async () => { n++; return new Response(JSON.stringify({ active: false }), { status: 200 }); }) as typeof fetch;
  try {
    const taze = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const ortam = { ERISIM_KIPI: "anahtarli", DOGRULAMA_ADRESI: "https://yetki.ornek.test/dogrula" };
    const istek = (): Request => new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": "198.51.100.88", Authorization: "Bearer yanlis" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    const kodlar: number[] = [];
    for (let i = 0; i < 13; i++) kodlar.push((await taze(istek(), ortam)).status);
    assert.deepEqual(kodlar, [...Array(10).fill(403), 429, 429, 429]);
    assert.equal(n, 10, "sınır dolduktan sonra dış uca istek gitmez");
  } finally {
    globalThis.fetch = asilFetch;
  }
});

test("doğrulayıcı: yalnız dış uca giden doğrulayıcı dışarı gider diye işaretlidir", () => {
  assert.equal(disDogrulayici("https://yetki.ornek.test/dogrula").disariGider, true);
  assert.notEqual(statikDogrulayici("gizli").disariGider, true);
});

test("hız sınırı: Anthropic çıkış aralıkları sınırlarıyla tanınır", () => {
  assert.equal(anthropicCikisiMi("160.79.104.1"), true);
  assert.equal(anthropicCikisiMi("160.79.104.0"), true);
  assert.equal(anthropicCikisiMi("160.79.111.254"), true);
  assert.equal(anthropicCikisiMi("160.79.112.0"), false);
  assert.equal(anthropicCikisiMi("160.79.103.255"), false, "alt dış sınır");
  assert.equal(anthropicCikisiMi("153.61.208.0"), true);
  assert.equal(anthropicCikisiMi("153.61.223.9"), true);
  assert.equal(anthropicCikisiMi("153.61.224.0"), false);
  assert.equal(anthropicCikisiMi("153.61.207.255"), false, "alt dış sınır");
  assert.equal(anthropicCikisiMi("::ffff:160.79.105.5"), true);
  assert.equal(anthropicCikisiMi("2001:db8::1"), false);
  assert.equal(anthropicCikisiMi("160.79.104"), false);
  assert.equal(anthropicCikisiMi(null), false);
});

const pingGonderici = (isle: ReturnType<typeof uzakIsleyici>, ortam: Record<string, unknown>) => async (ip: string): Promise<number> =>
  (await isle(new Request("http://yerel/mcp", {
    method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  }), ortam as never)).status;

test("hız sınırı: claude.ai adresleri IP kovasına sayılmaz, kendi büyük kovasına sayılır", async () => {
  assert.ok(ANTHROPIC_SINIRI > KURESEL_SINIR, "claude.ai kovası genel kovadan büyük olmalı");
  const gonder = pingGonderici(uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU }), { ERISIM_KIPI: "acik" });
  const kodlar: number[] = [];
  for (let i = 0; i < KURESEL_SINIR + IP_SINIRI; i++) kodlar.push(await gonder("160.79.104.10"));
  assert.ok(kodlar.every((k) => k === 200), "paylaşılan çıkış adresi ne IP sınırına ne genel kovaya takılır");
  const kalan: number[] = [];
  for (let i = KURESEL_SINIR + IP_SINIRI; i <= ANTHROPIC_SINIRI; i++) kalan.push(await gonder("153.61.208.20"));
  assert.ok(kalan.slice(0, -1).every((k) => k === 200));
  assert.equal(kalan.at(-1), 429, "claude.ai kovası da dolunca 429 verir");
});

test("hız sınırı: claude.ai kovası ile genel kova birbirini düşürmez", async () => {
  const gonder = pingGonderici(uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU }), { ERISIM_KIPI: "acik" });
  for (let i = 0; i < ANTHROPIC_SINIRI; i++) assert.equal(await gonder("160.79.104.30"), 200);
  assert.equal(await gonder("160.79.104.31"), 429, "claude.ai kovası doldu");
  // Genel trafik etkilenmez: farklı adreslerden genel kovanın tamamı geçer.
  for (let i = 0; i < KURESEL_SINIR; i++) assert.equal(await gonder(`198.51.100.${i + 1}`), 200, "claude.ai kovası genel trafiği düşürmemeli");
  assert.equal(await gonder("198.51.100.200"), 429, "genel kova doldu");
  const taze = pingGonderici(uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU }), { ERISIM_KIPI: "acik" });
  for (let i = 0; i < KURESEL_SINIR; i++) assert.equal(await taze(`203.0.113.${i + 1}`), 200);
  assert.equal(await taze("203.0.113.250"), 429, "genel kova doldu");
  assert.equal(await taze("160.79.104.40"), 200, "genel kova dolu iken claude.ai trafiği geçer");
});

test("hız sınırı: claude.ai kovası bağı varsa onu, yoksa genel bağı kendi anahtarıyla sorar", async () => {
  const sorulan: Array<[string, string]> = [];
  const bag = (ad: string) => ({ limit: ({ key }: { key: string }) => { sorulan.push([ad, key]); return Promise.resolve({ success: true }); } });
  const kendi = pingGonderici(uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU }),
    { ERISIM_KIPI: "acik", HIZ_SINIRI: bag("ip"), KURESEL_SINIR: bag("kuresel"), ANTHROPIC_SINIRI: bag("anthropic") });
  assert.equal(await kendi("160.79.104.50"), 200);
  assert.deepEqual(sorulan, [["anthropic", "anthropic"]], "kendi bağı varken IP ve genel bağ sorulmaz");
  sorulan.length = 0;
  const yedek = pingGonderici(uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU }),
    { ERISIM_KIPI: "acik", HIZ_SINIRI: bag("ip"), KURESEL_SINIR: bag("kuresel") });
  assert.equal(await yedek("160.79.104.51"), 200);
  assert.deepEqual(sorulan, [["kuresel", "anthropic"]], "kendi bağı yokken genel bağ ayrı anahtarla sorulur");
  const red = pingGonderici(uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU }),
    { ERISIM_KIPI: "acik", ANTHROPIC_SINIRI: { limit: () => Promise.resolve({ success: false }) } });
  assert.equal(await red("160.79.104.52"), 429, "bağın reddi uygulanır");
});

test("hız sınırı: Workers kabuğunda bağ yoksa yalıtım bunu bir kez günlüğe yazar", async () => {
  const asil = console.warn;
  const yazilan: string[] = [];
  console.warn = (...p: unknown[]) => { yazilan.push(p.join(" ")); };
  try {
    const istek = (): Request => new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": "203.0.113.200" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    const workers = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, bagBeklenir: true });
    await workers(istek(), { ERISIM_KIPI: "acik" });
    await workers(istek(), { ERISIM_KIPI: "acik" });
    assert.equal(yazilan.length, 1, "uyarı yalıtım başına bir kez");
    assert.match(yazilan[0], /hız sınırı bağı yok/);
    const bag = { limit: () => Promise.resolve({ success: true }) };
    assert.match(yazilan[0], /HIZ_SINIRI \/ KURESEL_SINIR/, "eksik bağların adı yazılır");
    assert.doesNotMatch(yazilan[0], /SINIR_SAYACI/, "isteğe bağlı kesin sayaç eksik bağ sayılmaz");
    const bagli = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, bagBeklenir: true });
    await bagli(istek(), { ERISIM_KIPI: "acik", HIZ_SINIRI: bag, KURESEL_SINIR: bag, SINIR_SAYACI: sahteSayac(() => 0).adAlani });
    const node = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    await node(istek(), { ERISIM_KIPI: "acik" });
    assert.equal(yazilan.length, 1, "bütün bağlar varken ya da Node kabuğunda uyarı yazılmaz");
    const sayacsiz = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, bagBeklenir: true });
    await sayacsiz(istek(), { ERISIM_KIPI: "acik", HIZ_SINIRI: bag, KURESEL_SINIR: bag });
    assert.equal(yazilan.length, 1, "yalnız kesin sayaç eksikse uyarı yazılmaz");
  } finally {
    console.warn = asil;
  }
});

/**
 * Sahte Durable Object ad alanı: her ada bir SayacNesnesi ve kalıcı bir depo.
 * `unut` nesneleri bellekten atar (Cloudflare'in nesneyi boşta kapatması), depo kalır.
 * Her adın tek alarmı `alarmlar`da durur; `alarmCalistir` onu Cloudflare gibi tetikler.
 */
function sahteSayac(saat: () => number) {
  const depolar = new Map<string, Map<string, unknown>>();
  const alarmlar = new Map<string, number>();
  const nesneler = new Map<string, InstanceType<typeof SayacNesnesi>>();
  // Sayımlar nesne adına göre tutulur; günlük tavan nesnesi ("~gunluk") ayrıca okunur.
  const yazmalar = new Map<string, number>();
  const cagrilar = new Map<string, number>();
  const art = (m: Map<string, number>, ad: string) => m.set(ad, (m.get(ad) ?? 0) + 1);
  const topla = (m: Map<string, number>, ad?: string) => ad !== undefined ? (m.get(ad) ?? 0)
    : [...m].filter(([a]) => a !== GUNLUK_NESNE_ADI).reduce((t, [, n]) => t + n, 0);
  const depo = (ad: string) => {
    const m = depolar.get(ad) ?? new Map<string, unknown>();
    depolar.set(ad, m);
    return {
      get: <T,>(k: string) => Promise.resolve(structuredClone(m.get(k)) as T | undefined),
      put: <T,>(k: string, d: T) => { art(yazmalar, ad); m.set(k, structuredClone(d)); return Promise.resolve(); },
      deleteAll: () => { m.clear(); return Promise.resolve(); },
      getAlarm: () => Promise.resolve(alarmlar.get(ad) ?? null),
      setAlarm: (z: number) => { alarmlar.set(ad, z); return Promise.resolve(); },
    };
  };
  const nesneAl = (ad: string) => {
    let n = nesneler.get(ad);
    if (!n) { n = new SayacNesnesi({ storage: depo(ad) }, {}, saat); nesneler.set(ad, n); }
    return n;
  };
  const adAlani = {
    idFromName: (ad: string): unknown => ({ ad }),
    get: (kimlik: never) => {
      const ad = (kimlik as { ad: string }).ad;
      art(cagrilar, ad);
      const nesne = nesneAl(ad);
      return { fetch: (r: Request) => nesne.fetch(r) };
    },
  };
  // Cloudflare alarmı tetiklerken onu düşürür; işleyici gerekirse yeniden kurar.
  const alarmCalistir = (ad: string) => { alarmlar.delete(ad); return nesneAl(ad).alarm(); };
  return {
    adAlani, unut: () => nesneler.clear(),
    /** IP nesnelerinin yazma ve çağrı sayısı; `ad` verilirse yalnız o nesnenin. */
    yazma: (ad?: string) => topla(yazmalar, ad), cagri: (ad?: string) => topla(cagrilar, ad),
    alarm: (ad: string) => alarmlar.get(ad), alarmCalistir, depo: (ad: string) => depolar.get(ad),
  };
}

test("kayan pencere: sınıra kadar kabul, ret pencereye eklenmez, en eski kabul düşünce yer açılır", () => {
  let z: readonly number[] = [];
  const kararlar: boolean[] = [];
  for (let t = 0; t < 12; t++) { const k = pencereKarari(z, t * 1000, 10); z = k.zamanlar; kararlar.push(k.kabul); }
  assert.deepEqual(kararlar, [...Array(10).fill(true), false, false]);
  assert.equal(z.length, 10, "reddedilen istek pencereye eklenmez");
  const ret = pencereKarari(z, 11_000, 10);
  assert.equal(ret.sonra, 49, "en eski kabul (0. saniye) 60. saniyede düşer: 49 sn beklenir");
  assert.equal(pencereKarari(z, 59_999, 10).kabul, false);
  const acildi = pencereKarari(z, 60_000, 10);
  assert.equal(acildi.kabul, true, "pencere kayar: 60. saniyede ilk kabulün yeri açılır");
  assert.equal(acildi.zamanlar.length, 10);
  assert.equal(pencereKarari([5_000], 1_000, 10).zamanlar.length, 1, "gelecekteki zaman (saat geri kayması) atılır, yalnız yeni kabul kalır");
});

test("kesin sayaç: her isteğe yeni bağlantı (yeni yalıtım) açan istemci 11. istekte 429 alır", async () => {
  // Üretimdeki duman belirtisinin en kötü hâli: her istek ayrı bir yalıtıma düşer
  // (yalıtım sayacı her seferinde boştur) ve Cloudflare bağı hep "geç" der.
  let simdi = 1_000_000;
  const sayac = sahteSayac(() => simdi);
  const gecikenBag = { limit: () => Promise.resolve({ success: true }) };
  const istek = (ip: string): Request => new Request("http://yerel/mcp", {
    method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  });
  const yeniYalitim = () => uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });

  // Kesin sayaç yokken açık budur: 12 isteğin hepsi geçer.
  const sayacsiz: number[] = [];
  for (let i = 0; i < 12; i++) sayacsiz.push((await yeniYalitim()(istek("198.51.100.20"), { ERISIM_KIPI: "acik", HIZ_SINIRI: gecikenBag, KURESEL_SINIR: gecikenBag })).status);
  assert.deepEqual(sayacsiz, Array(12).fill(200), "sayaçsız iki katman yeni bağlantılı istemciyi durduramaz (bilinen açık)");

  const ortam = { ERISIM_KIPI: "acik", HIZ_SINIRI: gecikenBag, KURESEL_SINIR: gecikenBag, SINIR_SAYACI: sayac.adAlani };
  const kodlar: number[] = [];
  let son: Response | undefined;
  for (let i = 0; i < 12; i++) { simdi += 1000; son = await yeniYalitim()(istek("198.51.100.21"), ortam); kodlar.push(son.status); }
  assert.deepEqual(kodlar, [...Array(10).fill(200), 429, 429]);
  assert.equal(son!.headers.get("Retry-After"), "49", "Retry-After kayan pencerenin gerçek bekleme süresidir");
  assert.equal(sayac.yazma(), 10, "yalnız kabul edilen istek depoya yazılır");
  // IPv6 /64 bloğu tek nesnede sayılır.
  for (let i = 0; i < 10; i++) assert.equal((await yeniYalitim()(istek(`2001:db8:1:2::${i + 1}`), ortam)).status, 200);
  assert.equal((await yeniYalitim()(istek("2001:db8:1:2:ffff::1"), ortam)).status, 429, "aynı /64 bloğunun 11. isteği");
  // Nesne bellekten atılıp yeniden kurulsa da sayım depodan sürer.
  sayac.unut();
  assert.equal((await yeniYalitim()(istek("198.51.100.21"), ortam)).status, 429, "yeniden kurulan nesne depodaki pencereyi okur");
  // Pencere kayınca yeniden açılır.
  simdi += PENCERE_MS;
  assert.equal((await yeniYalitim()(istek("198.51.100.21"), ortam)).status, 200);
});

test("kesin sayaç: aynı nesneye eşzamanlı istekler tam sınır kadar kabul alır", async () => {
  const sayac = sahteSayac(() => 5_000);
  const sonuclar = await Promise.all(Array.from({ length: 15 }, () => kesinSayacaSor(sayac.adAlani, "203.0.113.7", 10)));
  assert.equal(sonuclar.filter((s) => s?.kabul).length, 10);
  assert.equal(sonuclar.filter((s) => s && !s.kabul).length, 5);
});

test("kesin sayaç: cevap vermez, hata ya da bozuk yanıt dönerse öteki katmanlar sayar ve uyarı aralıkla yinelenir", async () => {
  const asil = console.warn;
  const yazilan: string[] = [];
  console.warn = (...p: unknown[]) => { yazilan.push(p.join(" ")); };
  try {
    const istek = (): Request => new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": "198.51.100.30" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    const bozuk = (fetch: () => Promise<Response>) => ({ idFromName: (a: string): unknown => a, get: () => ({ fetch }) });
    const atan = bozuk(() => Promise.reject(new Error("günlük nesne payı doldu")));
    const islek = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const kodlar: number[] = [];
    for (let i = 0; i < 11; i++) kodlar.push((await islek(istek(), { ERISIM_KIPI: "acik", SINIR_SAYACI: atan })).status);
    assert.deepEqual(kodlar, [...Array(10).fill(200), 429], "sayaç hatası sunucuyu kapatmaz; yalıtım sayacı yine 11. istekte durdurur");
    assert.equal(yazilan.length, 1, "uyarı aralık içinde bir kez yazılır");
    assert.match(yazilan[0], /kesin sayaç cevap vermedi \(1 istek\)/);
    // Pay dolunca sayaç gün boyu cevap vermez; uyarı yalnız ilk istekte kalırsa günlükte kaybolur.
    const asilSaat = Date.now;
    const ileri = asilSaat() + SAYAC_UYARI_ARALIGI_MS;
    Date.now = () => ileri;
    try {
      assert.equal((await islek(istek(), { ERISIM_KIPI: "acik", SINIR_SAYACI: atan })).status, 200);
    } finally {
      Date.now = asilSaat;
    }
    assert.equal(yazilan.length, 2, "aralık geçince uyarı yeniden yazılır");
    assert.match(yazilan[1], /kesin sayaç cevap vermedi \(10 istek\)/, "aradaki cevapsız istekler sayılır");

    assert.equal(await kesinSayacaSor(bozuk(() => Promise.resolve(new Response("x", { status: 500 }))), "a", 10), undefined);
    assert.equal(await kesinSayacaSor(bozuk(() => Promise.resolve(Response.json({ kabul: "evet" }))), "a", 10), undefined);
    assert.equal(await kesinSayacaSor({ idFromName: () => { throw new Error("bağ bozuk"); }, get: () => ({ fetch: () => Promise.resolve(new Response()) }) }, "a", 10), undefined);
    const asili = bozuk(() => new Promise<Response>(() => { /* hiç cevap vermez */ }));
    const bas = Date.now();
    assert.equal(await kesinSayacaSor(asili, "a", 10, 50), undefined, "zaman aşımında öteki katmanlara düşülür");
    assert.ok(Date.now() - bas < 1_000);
    assert.equal(await kesinSayacaSor(undefined, "a", 10), undefined, "bağ yoksa sorulmaz");
  } finally {
    console.warn = asil;
  }
});

test("kesin sayaç nesnesi: yalnız POST, geçerli sınır ve pencere kabul eder", async () => {
  const n = new SayacNesnesi({ storage: {
    get: () => Promise.resolve(undefined), put: () => Promise.resolve(), deleteAll: () => Promise.resolve(),
    getAlarm: () => Promise.resolve(null), setAlarm: () => Promise.resolve(),
  } }, {}, () => 0);
  const gonder = (govde: unknown, yontem = "POST") => n.fetch(new Request("https://sayac/", yontem === "POST" ? { method: "POST", body: typeof govde === "string" ? govde : JSON.stringify(govde) } : { method: yontem }));
  assert.equal((await gonder(null, "GET")).status, 405);
  assert.equal((await gonder("{bozuk")).status, 400);
  assert.equal((await gonder({ sinir: 0 })).status, 400);
  assert.equal((await gonder({ sinir: EN_BUYUK_SINIR + 1 })).status, 400);
  assert.equal((await gonder({ sinir: 2.5 })).status, 400);
  assert.equal((await gonder({ sinir: 10, pencere: 10 })).status, 400, "bir saniyeden kısa pencere reddedilir");
  const y = await gonder({ sinir: 1 });
  assert.equal(y.status, 200);
  assert.deepEqual(await y.json(), { kabul: true, sonra: 0 });
  assert.deepEqual(await (await gonder({ sinir: 1 })).json(), { kabul: false, sonra: 60 });
});

test("indeks üretici: kökün dışında (üstte ya da kardeşte) varlık girişi varsa bulur", () => {
  const cati = mkdtempSync(join(tmpdir(), "uzak-cati-"));
  const kok = join(cati, "depo");
  mkdirSync(join(kok, "alt"), { recursive: true });
  mkdirSync(join(cati, "kardes"));
  writeFileSync(join(kok, "depo_anadizin.sar"), "");
  assert.deepEqual(disGirisler(kok).filter((y) => y.startsWith(cati)), [], "kökün kendi girişi sayılmaz");
  writeFileSync(join(cati, "kardes", "kardes_anadizin.sar"), "");
  writeFileSync(join(cati, "cati_anadizin.sar"), "");
  assert.deepEqual(disGirisler(kok).filter((y) => y.startsWith(cati)).sort(),
    [join(cati, "cati_anadizin.sar"), join(cati, "kardes", "kardes_anadizin.sar")].sort());
});

test("bellek hız sınırı: pencere başına sınır, anahtarlar ayrı, pencere dolunca yeniden açılır", async () => {
  const s = bellekHizSiniri(2, 50);
  const sonuc = async (k: string): Promise<boolean> => (await s.limit({ key: k })).success;
  assert.deepEqual([await sonuc("a"), await sonuc("a"), await sonuc("a"), await sonuc("b")], [true, true, false, true]);
  await new Promise((tamam) => setTimeout(tamam, 60));
  assert.equal(await sonuc("a"), true);
  const kucuk = bellekHizSiniri(1, 60_000, 2);
  await kucuk.limit({ key: "x" });
  await kucuk.limit({ key: "y" });
  assert.equal((await kucuk.limit({ key: "z" })).success, false, "bellek sınırı dolmuş sayaçlarla doluysa yeni anahtar sayılmadan reddedilir");
  assert.equal((await kucuk.limit({ key: "x" })).success, false, "dolmuş sayaç bellek baskısıyla açılmaz");
  const genis = bellekHizSiniri(2, 60_000, 2);
  await genis.limit({ key: "x" });
  await genis.limit({ key: "y" });
  assert.equal((await genis.limit({ key: "z" })).success, true, "sınırı dolmamış en eski anahtar bırakılır, yeni anahtar geçer");
});

test("bellek hız sınırı: kayan pencere, pencere kıyısında sınırın iki katı geçmez", async () => {
  const asil = Date.now;
  let simdi = 1_000_000;
  Date.now = () => simdi;
  try {
    const s = bellekHizSiniri(10, 60_000);
    let gecen = 0;
    for (let i = 0; i < 10; i++) if ((await s.limit({ key: "a" })).success) gecen++;
    simdi += 59_999;
    for (let i = 0; i < 10; i++) if ((await s.limit({ key: "a" })).success) gecen++;
    assert.equal(gecen, 10);
    assert.equal(s.dolu("a"), true);
    simdi += 1;
    assert.equal(s.dolu("a"), false, "en eski istekler pencereden çıkınca yer açılır");
    assert.equal((await s.limit({ key: "a" })).success, true);
  } finally {
    Date.now = asil;
  }
});

// ── doğrulayıcı ────────────────────────────────────────────────────────────

test("doğrulayıcı: Bearer biçimi, sabit süreli karşılaştırma, statik anahtar", async () => {
  assert.equal(belirtecAl("Bearer abc"), "abc");
  assert.equal(belirtecAl("bearer   abc  "), "abc");
  assert.equal(belirtecAl("Basic abc"), "");
  assert.equal(belirtecAl(null), "");
  assert.equal(esitMi("abc", "abc"), true);
  assert.equal(esitMi("abc", "abd"), false);
  assert.equal(esitMi("abc", "abcd"), false);
  const s = statikDogrulayici("gizli");
  assert.equal(await s.dogrula("gizli"), true);
  assert.equal(await s.dogrula(""), false);
  assert.equal(dogrulayiciKur({}), undefined);
});

test("doğrulayıcı: yalnız dış uca giden doğrulayıcı dışarı gider diye işaretlidir", () => {
  assert.equal(disDogrulayici("https://yetki.ornek.test/dogrula").disariGider, true);
  assert.notEqual(statikDogrulayici("gizli").disariGider, true);
});

test("doğrulayıcı: dış uç yalnız https, aktif belirteç ve kapsam ister; ağ hatası kapıyı kapatır", async () => {
  assert.throws(() => disDogrulayici("http://dogrula.example/introspect"), /https/);
  const gelen: Array<{ adres: string; govde: string; yetki: string | null }> = [];
  const sahte = (cevap: unknown, durum = 200): typeof fetch => (async (adres: string | URL | Request, ayar?: RequestInit) => {
    gelen.push({ adres: String(adres), govde: String(ayar?.body), yetki: new Headers(ayar?.headers).get("Authorization") });
    return new Response(JSON.stringify(cevap), { status: durum, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const adres = "https://dogrula.example/introspect";
  assert.equal(await disDogrulayici(adres, { getir: sahte({ active: true, scope: "sarmal:read" }), istemciAnahtari: "ist" }).dogrula("b1"), true);
  assert.equal(gelen[0]!.adres, adres);
  assert.equal(gelen[0]!.govde, "token=b1");
  assert.equal(gelen[0]!.yetki, "Bearer ist");
  assert.equal(await disDogrulayici(adres, { getir: sahte({ active: false }) }).dogrula("b1"), false);
  assert.equal(await disDogrulayici(adres, { getir: sahte({ active: true, scope: "baska" }) }).dogrula("b1"), false);
  assert.equal(await disDogrulayici(adres, { getir: sahte({ active: true }, 500) }).dogrula("b1"), false);
  const kopuk = (async () => { throw new Error("ağ yok"); }) as typeof fetch;
  assert.equal(await disDogrulayici(adres, { getir: kopuk }).dogrula("b1"), false);
  assert.equal(await disDogrulayici(adres, { getir: sahte({ active: true }) }).dogrula(""), false, "boş belirteç dışarı sorulmaz");
  const kurulu = dogrulayiciKur({ DOGRULAMA_ADRESI: adres, ERISIM_ANAHTARI: "x" });
  assert.ok(kurulu && kurulu !== undefined);
});

// ── Node kabuğu ────────────────────────────────────────────────────────────

test("Node kabuğu: kimlik gövdeden önce denetlenir (403), gövde 256 KB ile sınırlı, araçlar indeksten gelir", async () => {
  const bos = createServer();
  await new Promise<void>((tamam) => bos.listen(0, "127.0.0.1", tamam));
  const adres = bos.address();
  const port = typeof adres === "object" && adres ? adres.port : 0;
  await new Promise<void>((tamam) => bos.close(() => tamam()));
  const surec: ChildProcess = spawn(process.execPath, [fileURLToPath(new URL("../src/uzak/sunucu.ts", import.meta.url))], {
    env: { PATH: process.env.PATH ?? "", PORT: String(port), UZAK_PAKET: PAKET, ERISIM_ANAHTARI: ANAHTAR },
    stdio: ["ignore", "ignore", "pipe"],
  });
  try {
    await new Promise<void>((tamam, ret) => {
      const sure = setTimeout(() => ret(new Error("sunucu açılmadı")), 15_000);
      surec.stderr!.on("data", (b: Buffer) => { if (b.toString().includes("hazır")) { clearTimeout(sure); tamam(); } });
    });
    const uc = `http://127.0.0.1:${port}/mcp`;
    const yabanciHost = await new Promise<number>((coz, ret) => {
      const r = httpIstegi({ host: "127.0.0.1", port, path: "/", headers: { Host: "kotu.example" } }, (y) => { y.resume(); coz(y.statusCode ?? 0); });
      r.on("error", ret);
      r.end();
    });
    assert.equal(yabanciHost, 421, "izinli olmayan Host başlığı reddedilir");
    const anahtarsiz = await fetch(uc, { method: "POST", body: "x".repeat(1024 * 1024) }).catch(() => undefined);
    assert.equal(anahtarsiz?.status, 403, "anahtarsız istek gövdesi okunmadan reddedilir");
    const buyuk = await fetch(uc, { method: "POST", headers: { Authorization: `Bearer ${ANAHTAR}` }, body: "x".repeat(300 * 1024) }).catch(() => undefined);
    assert.equal(buyuk?.status, 413);
    const kod = anahtarlar("gezin")[0]!;
    const g = await fetch(uc, {
      method: "POST",
      headers: { Authorization: `Bearer ${ANAHTAR}`, "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "gezin", arguments: { kod } } }),
    });
    assert.equal(g.status, 200);
    const sonuc = ((await g.json()) as { result: Sonuc }).result;
    assert.deepEqual(sonuc.content.slice(0, -1), motorCevabi("gezin", { dizin: ORNEK, kod }).content);
  } finally {
    surec.kill();
  }
});

test("kesin sayaç temizliği: alarm penceresi kapanmış nesnenin deposunu siler, etkin nesneyi korur", async () => {
  let simdi = 0;
  const sayac = sahteSayac(() => simdi);
  const sor = () => kesinSayacaSor(sayac.adAlani, "198.51.100.7", 10);
  for (const t of [0, 1_000, 2_000]) { simdi = t; assert.equal((await sor())?.kabul, true); }
  assert.equal(sayac.alarm("198.51.100.7"), PENCERE_MS, "ilk kabulde tek alarm kurulur, sonraki kabuller yeniden kurmaz");
  assert.equal(sayac.yazma(), 3, "alarm her kabulde yeniden kurulmaz");

  // Alarm çalıştığında pencerede hâlâ iki kabul var: depo kalır, alarm en yeninin sonuna kayar.
  simdi = PENCERE_MS;
  await sayac.alarmCalistir("198.51.100.7");
  assert.ok(sayac.depo("198.51.100.7")?.size, "etkin nesnenin kaydı silinmez");
  assert.equal(sayac.alarm("198.51.100.7"), 2_000 + PENCERE_MS);

  // Nesne bellekten atılsa da alarm, pencereyi depodaki kayıttan bilir ve depoyu tümüyle siler.
  sayac.unut();
  simdi = 2_000 + PENCERE_MS;
  await sayac.alarmCalistir("198.51.100.7");
  assert.equal(sayac.depo("198.51.100.7")?.size, 0, "penceresi kapanan nesnenin deposu silinir");
  assert.equal(sayac.alarm("198.51.100.7"), undefined, "boş nesne alarm kurmaz");

  // Silinmiş nesneye yeni istek sıfırdan sayılır ve temizlik alarmı yeniden kurulur.
  simdi = 100_000;
  assert.equal((await sor())?.kabul, true);
  assert.equal(sayac.alarm("198.51.100.7"), 100_000 + PENCERE_MS);
});

test("kesin sayaç temizliği: alarm isteğin bildirdiği pencereyi kullanır, reddedilen istek alarm kurmaz", async () => {
  let simdi = 0;
  const sayac = sahteSayac(() => simdi);
  const nesne = sayac.adAlani.get(sayac.adAlani.idFromName("k") as never);
  const gonder = (sinir: number) => nesne.fetch(new Request("https://sayac/", { method: "POST", body: JSON.stringify({ sinir, pencere: 5_000 }) }));
  assert.equal(((await (await gonder(1)).json()) as { kabul: boolean }).kabul, true);
  assert.equal(sayac.alarm("k"), 5_000, "alarm kısa pencerenin sonuna kurulur");
  sayac.unut();
  simdi = 1_000;
  assert.equal(((await (await gonder(1)).json()) as { kabul: boolean }).kabul, false, "sayım depodan sürer");
  assert.equal(sayac.yazma(), 1, "ret depoya yazmaz");
  sayac.unut();
  simdi = 5_000;
  await sayac.alarmCalistir("k");
  assert.equal(sayac.depo("k")?.size, 0, "yeniden kurulan nesne de pencereyi kayıttan okur ve siler");
});

test("kesin sayaç: Anthropic'in paylaşılan çıkış adresi IP nesnesine sorulmaz, yalnız günlük kovasına sayılır", async () => {
  const sayac = sahteSayac(() => 0);
  const isleyici = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  const ortam = { ERISIM_KIPI: "acik", SINIR_SAYACI: sayac.adAlani };
  const gonder = async (ip: string): Promise<number> => (await isleyici(new Request("http://yerel/mcp", {
    method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  }), ortam)).status;
  for (let i = 0; i < IP_SINIRI + 2; i++) assert.equal(await gonder("160.79.104.20"), 200);
  assert.equal(sayac.cagri(), 0, "paylaşılan çıkış adresi için IP nesnesi kurulmaz");
  assert.equal(sayac.cagri(GUNLUK_NESNE_ADI), IP_SINIRI + 2, "her istek günlük kovaya bir kez sayılır");
  assert.equal(await gonder("203.0.113.90"), 200);
  assert.equal(sayac.cagri(), 1, "sıradan adres kesin sayaca sorulur");
});

test("günlük tavan: kova dolunca 429 ve Retry-After ertesi UTC gece yarısına kadar; kovalar ayrı", async () => {
  // Sınama saati gün başından 1 saat sonradır: Retry-After 23 saat (82800 sn) çıkmalı.
  const gunBasi = Math.floor(Date.now() / GUN_MS) * GUN_MS;
  const sayac = sahteSayac(() => gunBasi + 3_600_000);
  const asilSaat = Date.now;
  Date.now = () => gunBasi + 3_600_000;
  try {
    const ortam = { ERISIM_KIPI: "acik", SINIR_SAYACI: sayac.adAlani, GUNLUK_TAVAN: "3", GUNLUK_TAVAN_ANTHROPIC: "2" };
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const istek = (ip: string) => new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    for (let i = 0; i < 3; i++) assert.equal((await isle(istek(`198.51.100.${i + 60}`), ortam as never)).status, 200);
    const red = await isle(istek("198.51.100.70"), ortam as never);
    assert.equal(red.status, 429, "farklı adreslerden de olsa genel kovanın günlük tavanı aşılamaz");
    assert.equal(red.headers.get("Retry-After"), "82800");
    assert.match(await red.text(), /günlük/i);
    // İngilizce okuyan aynı reddi İngilizce okur. / An English reader gets the same refusal in English.
    const english = istek("198.51.100.74");
    english.headers.set("Accept-Language", "en");
    const refusal = await isle(english, ortam as never);
    assert.equal(refusal.headers.get("Retry-After"), "82800");
    assert.match(await refusal.text(), /The server has reached its daily ceiling for keyless access/);
    const onceki = sayac.cagri(GUNLUK_NESNE_ADI);
    assert.equal((await isle(istek("198.51.100.71"), ortam as never)).status, 429);
    assert.equal(sayac.cagri(GUNLUK_NESNE_ADI), onceki, "dolu bilinen kova bu yalıtımda nesneye yeniden sorulmaz");
    // claude.ai kovası genel kovanın dolmasından etkilenmez, kendi tavanıyla durur.
    assert.equal((await isle(istek("160.79.104.61"), ortam as never)).status, 200);
    assert.equal((await isle(istek("160.79.104.62"), ortam as never)).status, 200);
    assert.equal((await isle(istek("160.79.104.63"), ortam as never)).status, 429, "claude.ai kovasının tavanı ayrı işler");
    // Yeni bir yalıtım da nesneden aynı kararı alır.
    const taze = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    assert.equal((await taze(istek("198.51.100.72"), ortam as never)).status, 429, "karar nesnededir, yalıtımda değil");
    // "0" kovanın tavanını kapatır; nesneye hiç sorulmaz.
    const kapali = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const once = sayac.cagri(GUNLUK_NESNE_ADI);
    assert.equal((await kapali(istek("198.51.100.73"), { ...ortam, GUNLUK_TAVAN: "0" } as never)).status, 200);
    assert.equal(sayac.cagri(GUNLUK_NESNE_ADI), once, "kapalı tavan nesneye sorulmaz");
  } finally {
    Date.now = asilSaat;
  }
});

test("günlük tavan: IP başına günlük pay tek adresin genel kovayı doldurmasını önler; claude.ai adresine uygulanmaz", async () => {
  const gunBasi = Math.floor(Date.now() / GUN_MS) * GUN_MS;
  const z = gunBasi + 3_600_000;
  const sayac = sahteSayac(() => z);
  const asilSaat = Date.now;
  Date.now = () => z;
  try {
    const ortam = { ERISIM_KIPI: "acik", SINIR_SAYACI: sayac.adAlani, GUNLUK_IP_PAYI: "3", GUNLUK_TAVAN_ANTHROPIC: "100" };
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const istek = (ip: string) => new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    for (let i = 0; i < 3; i++) assert.equal((await isle(istek("2001:db8:5:5::1"), ortam as never)).status, 200);
    const red = await isle(istek("2001:db8:5:5::2"), ortam as never);
    assert.equal(red.status, 429, "aynı /64 bloğu günlük payını doldurdu");
    assert.equal(red.headers.get("Retry-After"), "82800");
    assert.match(await red.text(), /adresin anahtarsız erişim için günlük payı/);
    // İngilizce okuyan aynı reddi İngilizce okur. / An English reader gets the same refusal in English.
    const english = istek("2001:db8:5:5::4");
    english.headers.set("Accept-Language", "en");
    assert.match(await (await isle(english, ortam as never)).text(), /This address has used up its daily share of keyless access/);
    const once = sayac.cagri();
    assert.equal((await isle(istek("2001:db8:5:5::3"), ortam as never)).status, 429);
    assert.equal(sayac.cagri(), once, "payı dolan adres bu yalıtımda nesneye yeniden sorulmaz");
    assert.equal((await isle(istek("2001:db8:5:6::1"), ortam as never)).status, 200, "başka blok kendi payıyla geçer");
    const taze = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    assert.equal((await taze(istek("2001:db8:5:5::9"), ortam as never)).status, 429, "pay nesnededir, yeni yalıtım da reddeder");
    // claude.ai adresleri paylaşılan çıkıştır: IP payına sayılmaz, yalnız claude.ai kovasına sayılır.
    for (let i = 0; i < 5; i++) assert.equal((await isle(istek("160.79.104.70"), ortam as never)).status, 200);
    // Pay açıkken temizlik alarmı gün sonuna kurulur; pencere kapansa da sayım gün boyu kalır.
    const ad = "2001:db8:5:5::/64";
    assert.equal(sayac.alarm(ad), gunBasi + GUN_MS, "tek alarm ertesi UTC gece yarısına kurulur");
  } finally {
    Date.now = asilSaat;
  }
});

test("günlük tavan nesnesi: IP payının sayımı pencere alarmında silinmez, gün dönünce silinir", async () => {
  let simdi = 10 * GUN_MS + 1_000;
  const sayac = sahteSayac(() => simdi);
  const nesne = sayac.adAlani.get(sayac.adAlani.idFromName("k") as never);
  const gonder = async () => ((await (await nesne.fetch(new Request("https://sayac/", {
    method: "POST", body: JSON.stringify({ sinir: 10, gunlukPay: 2 }) }))).json()) as { kabul: boolean; gunluk?: boolean });
  assert.equal((await gonder()).kabul, true);
  assert.equal((await gonder()).kabul, true);
  const red = await gonder();
  assert.equal(red.kabul, false);
  assert.equal(red.gunluk, true, "ret günlük paydan geldi diye işaretlenir");
  assert.equal(sayac.yazma(), 2, "yalnız kabul yazar, ret yazmaz");
  // Alarm erken çalışırsa (Cloudflare yeniden denemesi) sayım korunur ve alarm gün sonuna kurulur.
  simdi += PENCERE_MS * 5;
  sayac.unut();
  await sayac.alarmCalistir("k");
  assert.ok(sayac.depo("k")?.size, "günün sayımı silinmez");
  assert.equal(sayac.alarm("k"), 11 * GUN_MS);
  sayac.unut();
  const yeniden = sayac.adAlani.get(sayac.adAlani.idFromName("k") as never);
  assert.equal(((await (await yeniden.fetch(new Request("https://sayac/", {
    method: "POST", body: JSON.stringify({ sinir: 10, gunlukPay: 2 }) }))).json()) as { kabul: boolean }).kabul, false, "sayım depodan sürer");
  simdi = 11 * GUN_MS;
  await sayac.alarmCalistir("k");
  assert.equal(sayac.depo("k")?.size, 0, "gün dönünce depo silinir");
  assert.equal((await nesne.fetch(new Request("https://sayac/", { method: "POST", body: JSON.stringify({ sinir: 10, gunlukPay: 0 }) }))).status, 400);
});

test("günlük tavan: geçerli anahtarlı istek hiçbir günlük kovaya ve IP payına sayılmaz", async () => {
  const sayac = sahteSayac(() => Date.now());
  const ortam = { ERISIM_KIPI: "acik", ERISIM_ANAHTARI: ANAHTAR, SINIR_SAYACI: sayac.adAlani, GUNLUK_TAVAN: "1", GUNLUK_IP_PAYI: "1" };
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  const istek = (yetki?: string) => new Request("http://yerel/mcp", {
    method: "POST", headers: { "CF-Connecting-IP": "198.51.100.80", ...(yetki ? { Authorization: yetki } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  });
  for (let i = 0; i < 5; i++) assert.equal((await isle(istek(`Bearer ${ANAHTAR}`), ortam as never)).status, 200);
  assert.equal(sayac.cagri(), 0, "anahtarlı istek IP nesnesine sorulmaz");
  assert.equal(sayac.cagri(GUNLUK_NESNE_ADI), 0, "anahtarlı istek günlük nesneye sorulmaz");
  assert.equal((await isle(istek(), ortam as never)).status, 200, "anahtarsız ilk istek tavanın tek yerini alır");
  assert.equal((await isle(istek(), ortam as never)).status, 429, "anahtarsız ikinci istek tavana takılır");
  assert.equal((await isle(istek(`Bearer ${ANAHTAR}`), ortam as never)).status, 200, "tavan dolu iken de anahtarlı istek geçer");
});

test("günlük tavan: dolu günde de geçersiz anahtar dış doğrulama ucuna dakikalık sınırdan çok sorulmaz", async () => {
  // Dolu bilinen gün erken 429 döner; yalıtım sayaçları o sırada ilerlemeseydi `disariKapali` hiç
  // dolmaz ve günü doldurmuş bir kaynak dış uca sınırsız istek attırabilirdi.
  const asilFetch = globalThis.fetch;
  let disCagri = 0;
  globalThis.fetch = (async () => {
    disCagri++;
    return new Response(JSON.stringify({ active: false }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  try {
    const sayac = sahteSayac(() => Date.now());
    const ortam = { ERISIM_KIPI: "acik", DOGRULAMA_ADRESI: "https://dogrula.example/introspect", SINIR_SAYACI: sayac.adAlani, GUNLUK_TAVAN: "1", GUNLUK_TAVAN_ANTHROPIC: "1" };
    for (const [ip, sinir] of [["198.51.100.82", IP_SINIRI], ["160.79.104.82", ANTHROPIC_SINIRI]] as const) {
      const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
      const istek = (yetki?: string) => new Request("http://yerel/mcp", {
        method: "POST", headers: { "CF-Connecting-IP": ip, ...(yetki ? { Authorization: yetki } : {}) },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      });
      assert.equal((await isle(istek(), ortam as never)).status, 200, "tavanın tek yerini anahtarsız istek alır");
      assert.equal((await isle(istek(), ortam as never)).status, 429, "yalıtım günün dolduğunu öğrenir");
      disCagri = 0;
      for (let i = 0; i < sinir + 30; i++) assert.equal((await isle(istek(`Bearer yanlis-${i}`), ortam as never)).status, 429);
      assert.ok(disCagri <= sinir, `${ip}: dolu günde dış uca ${disCagri} istek gitti, dakikalık sınır ${sinir}`);
    }
  } finally {
    globalThis.fetch = asilFetch;
  }
});

test("günlük tavan: yalnız açık kipte sayılır; oturumlu kipin 401'i ve anahtarlı kipin 403'ü tavan yüzünden 429'a dönmez", async () => {
  const kipler = [
    { kod: 401, ayar: { ERISIM_KIPI: "oturumlu", OAUTH_YAYINCI: "https://yetki.ornek.test", OAUTH_KAYNAK: "https://sarmal.ornek.test/mcp", OAUTH_JWKS_ADRESI: "https://yetki.ornek.test/jwks" } },
    { kod: 403, ayar: { ERISIM_KIPI: "anahtarli", ERISIM_ANAHTARI: ANAHTAR } },
  ];
  for (const { kod, ayar } of kipler) {
    const sayac = sahteSayac(() => Date.now());
    const ortam = { ...ayar, SINIR_SAYACI: sayac.adAlani, GUNLUK_TAVAN: "1", GUNLUK_IP_PAYI: "1" };
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const istek = () => new Request("https://sarmal.ornek.test/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": "198.51.100.83" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    for (let i = 0; i < IP_SINIRI; i++) assert.equal((await isle(istek(), ortam as never)).status, kod, `${ayar.ERISIM_KIPI}: istek kipin kendi yanıtını alır`);
    assert.equal((await isle(istek(), ortam as never)).status, 429, `${ayar.ERISIM_KIPI}: dakikalık sınır geçerlidir`);
    assert.equal(sayac.cagri(GUNLUK_NESNE_ADI), 0, `${ayar.ERISIM_KIPI}: günlük nesneye sorulmaz`);
    assert.equal(sayac.cagri(), IP_SINIRI, `${ayar.ERISIM_KIPI}: kesin IP sayacı sorulur`);
  }
});

test("kesin sayaç: iki nesne sorgusu birlikte zaman aşımı içinde kalır", async () => {
  const asil = console.warn;
  console.warn = () => {};
  try {
    const asili = { idFromName: (a: string): unknown => a, get: () => ({ fetch: () => new Promise<Response>(() => { /* hiç cevap vermez */ }) }) };
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const bas = Date.now();
    const yanit = await isle(new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": "198.51.100.81" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    }), { ERISIM_KIPI: "acik", SINIR_SAYACI: asili } as never);
    const sure = Date.now() - bas;
    assert.equal(yanit.status, 200, "asılı nesne isteği düşürmez");
    assert.ok(sure < SAYAC_ZAMAN_ASIMI_MS + 500, `iki sorgu toplam ${sure} ms bekletti`);
  } finally {
    console.warn = asil;
  }
});

test("günlük tavan nesnesi: UTC günü dönünce sıfırlanır, her 50 kabulde bir yazar, geçersiz istek 400", async () => {
  let saat = 5 * GUN_MS + 1_000;
  const depo = new Map<string, unknown>();
  let yazma = 0;
  const yeni = () => new SayacNesnesi({ storage: {
    get: <T,>(k: string) => Promise.resolve(structuredClone(depo.get(k)) as T | undefined),
    put: <T,>(k: string, d: T) => { yazma++; depo.set(k, structuredClone(d)); return Promise.resolve(); },
    deleteAll: () => { depo.clear(); return Promise.resolve(); },
    getAlarm: () => Promise.resolve(null),
    setAlarm: () => Promise.resolve(),
  } }, {}, () => saat);
  const sor = async (n: InstanceType<typeof SayacNesnesi>, govde: unknown) =>
    n.fetch(new Request("https://sayac/", { method: "POST", body: JSON.stringify(govde) }));
  const n = yeni();
  const kararlar: boolean[] = [];
  for (let i = 0; i < 120; i++) kararlar.push(((await (await sor(n, { tur: "gunluk", kova: "genel", tavan: 100 })).json()) as { kabul: boolean }).kabul);
  assert.equal(kararlar.filter(Boolean).length, 100, "tam tavan kadar kabul");
  assert.equal(yazma, 1 + 100 / GUNLUK_KAYIT_ARALIGI, "ilk kabulde, her 50 kabulde ve tavan dolunca yazar");
  // Nesne bellekten atılırsa depodaki sayımla sürer (dolu kova dolu kalır).
  const ikinci = yeni();
  assert.equal(((await (await sor(ikinci, { tur: "gunluk", kova: "genel", tavan: 100 })).json()) as { kabul: boolean }).kabul, false);
  assert.equal(((await (await sor(ikinci, { tur: "gunluk", kova: "anthropic", tavan: 100 })).json()) as { kabul: boolean }).kabul, true, "kovalar ayrı");
  saat += GUN_MS;
  const ertesi = (await (await sor(ikinci, { tur: "gunluk", kova: "genel", tavan: 100 })).json()) as { kabul: boolean; sonra: number };
  assert.equal(ertesi.kabul, true, "yeni UTC gününde sayım sıfırlanır");
  for (const bozuk of [{ tur: "gunluk", kova: "baska", tavan: 5 }, { tur: "gunluk", kova: "genel", tavan: 0 },
    { tur: "gunluk", kova: "genel", tavan: EN_BUYUK_GUNLUK_TAVAN + 1 }, { tur: "gunluk", kova: "genel", tavan: 1.5 }]) {
    assert.equal((await sor(yeni(), bozuk)).status, 400, JSON.stringify(bozuk));
  }
});

test("günlük tavan: ayar okuma ve varsayılanlar; nesne cevap vermezse istek geçer", async () => {
  assert.equal(tavanOku(undefined, GUNLUK_TAVAN), GUNLUK_TAVAN);
  assert.equal(tavanOku("", 7), 7);
  assert.equal(tavanOku("abc", 7), 7, "geçersiz değer varsayılana düşer");
  assert.equal(tavanOku("-5", 7), 7);
  assert.equal(tavanOku("0", 7), 0, "0 kapatır");
  assert.equal(tavanOku("1500", 7), 1500);
  assert.equal(tavanOku(String(EN_BUYUK_GUNLUK_TAVAN * 10), 7), EN_BUYUK_GUNLUK_TAVAN, "üst sınıra kırpılır");
  assert.ok(GUNLUK_TAVAN * 2 < 100_000, "iki kovanın varsayılan toplamı ücretsiz planın günlük isteğinin altında");
  assert.ok(GUNLUK_IP_PAYI * 10 <= GUNLUK_TAVAN, "tek adres genel kovanın en çok onda birini alır");
  const atan = { idFromName: (a: string): unknown => a, get: () => ({ fetch: () => Promise.reject(new Error("pay doldu")) }) };
  assert.equal(await gunlukSayacaSor(atan, "genel", 10), undefined);
  const asil = console.warn;
  console.warn = () => {};
  try {
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    assert.equal((await isle(new Request("http://yerel/mcp", {
      method: "POST", headers: { "CF-Connecting-IP": "160.79.104.90" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    }), { ERISIM_KIPI: "acik", SINIR_SAYACI: atan } as never)).status, 200, "günlük nesne hatası sunucuyu kapatmaz");
  } finally {
    console.warn = asil;
  }
});

test("kesin sayaç temizliği: alarm kurulamazsa kayıt da yazılmaz, yetim depo kalmaz", async () => {
  const depo = new Map<string, unknown>();
  let alarmHatasi = true;
  const n = new SayacNesnesi({ storage: {
    get: <T,>(k: string) => Promise.resolve(depo.get(k) as T | undefined),
    put: <T,>(k: string, d: T) => { depo.set(k, d); return Promise.resolve(); },
    deleteAll: () => { depo.clear(); return Promise.resolve(); },
    getAlarm: () => Promise.resolve(null),
    setAlarm: () => alarmHatasi ? Promise.reject(new Error("alarm kurulamadı")) : Promise.resolve(),
  } }, {}, () => 0);
  const gonder = () => n.fetch(new Request("https://sayac/", { method: "POST", body: JSON.stringify({ sinir: 10 }) }));
  await assert.rejects(gonder(), /alarm kurulamadı/);
  assert.equal(depo.size, 0, "alarmsız kayıt yazılmaz");
  alarmHatasi = false;
  assert.equal((await gonder()).status, 200, "sonraki istek alarmı yeniden dener");
  assert.equal(depo.size, 1);
});
