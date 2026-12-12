// ═══════════════════════════════════════════════════════════════════════════
// uzak-sunucu.test.ts — 🌐 uzak MCP yüzü (src/uzak/)
//
//   Uzak sunucu depoları GitHub tarball'u olarak indirir, geçici dizine açar ve
//   mcp.ts içindeki araç gövdesini HTTP üzerinden çağırır. Bu süit GitHub'ın
//   yerine yerel bir HTTP sunucusu koyar ve şunları ölçer: tar ayrıştırması,
//   erişim anahtarı, salt okunur kip (yazan araçlar listede yok), dizin çevirisi
//   ve yanıtlardaki geçici yolların "sahip/depo/..." biçimine dönmesi.
// ═══════════════════════════════════════════════════════════════════════════
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { gzipSync } from "node:zlib";
import { mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "../src/uzak/kip.ts";
import { tarAc, depoCoz } from "../src/uzak/github.ts";
import { anahtarDogru, uzakIsleyici, type Ortam } from "../src/uzak/isleyici.ts";

uzakKipiAc();

/** Sınama için en küçük ustar arşivi: her dosyaya bir başlık, 512 bayta dolgu. */
function tarYap(onek: string, dosyalar: Record<string, string>): Uint8Array {
  const kodla = new TextEncoder();
  const bloklar: Uint8Array[] = [];
  const alanYaz = (b: Uint8Array, bas: number, metin: string): void => { b.set(kodla.encode(metin), bas); };
  for (const [ad, icerik] of Object.entries(dosyalar)) {
    const veri = kodla.encode(icerik);
    const baslik = new Uint8Array(512);
    alanYaz(baslik, 0, `${onek}/${ad}`);
    alanYaz(baslik, 100, "0000644\0");
    alanYaz(baslik, 124, veri.length.toString(8).padStart(11, "0") + "\0");
    alanYaz(baslik, 156, "0");
    alanYaz(baslik, 257, "ustar\0");
    bloklar.push(baslik, veri, new Uint8Array((512 - (veri.length % 512)) % 512));
  }
  bloklar.push(new Uint8Array(1024));
  const toplam = new Uint8Array(bloklar.reduce((n, b) => n + b.length, 0));
  let konum = 0;
  for (const b of bloklar) { toplam.set(b, konum); konum += b.length; }
  return toplam;
}

const DENEME_SAR = 'Proje( kod: PRJ-UZAK-DENEME, ne: "uzak sunucu sınaması için en küçük proje" )\n';
let sunucu: Server;
let ortam: Ortam;
let indirmeSayisi = 0;
let isle: (istek: Request, ortam: Ortam) => Promise<Response>;
const DEPO_KOKU = join(mkdtempSync(join(tmpdir(), "uzak-sinama-")), "depo");

before(async () => {
  const arsiv = gzipSync(tarYap("nexivion-labs-deneme-abc123", { "ana.sar": DENEME_SAR }));
  sunucu = createServer((q, r) => {
    if (q.url?.startsWith("/repos/nexivion-labs/deneme/tarball")) { indirmeSayisi += 1; r.writeHead(200); r.end(arsiv); return; }
    r.writeHead(404); r.end();
  });
  await new Promise<void>((tamam) => sunucu.listen(0, "127.0.0.1", tamam));
  const adres = sunucu.address();
  const port = typeof adres === "object" && adres ? adres.port : 0;
  ortam = {
    GITHUB_TOKEN: "sinama",
    ERISIM_ANAHTARI: "gizli-anahtar",
    SARMAL_DEPO: "nexivion-labs/sarmal",
    CALISMA_DEPOLARI: "nexivion-labs/deneme",
    VARSAYILAN_DEPO: "nexivion-labs/deneme",
    ONBELLEK_SANIYE: "600",
  };
  // GitHub adresi ortamdan okunmaz; sınama yerel sunucuyu yalnız koddan verir.
  isle = uzakIsleyici({
    kanonKoku: fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, ""),
    depoKoku: DEPO_KOKU,
    kanonuIndir: false,
    herIstekteYaz: false,
    altSurecVar: false,
    sinamaApiTabani: `http://127.0.0.1:${port}`,
  });
});
after(() => { sunucu.close(); });

let kimlik = 0;
// Yanıt gövdesi JSON-RPC'nin serbest biçimli sonucudur; sınama alanları tek tek okur.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function cagir(method: string, params: unknown, anahtar = "gizli-anahtar"): Promise<{ status: number; govde: any }> {
  const yanit = await isle(new Request(`http://yerel/mcp/${anahtar}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++kimlik, method, params }),
  }), ortam);
  const metin = await yanit.text();
  const json = (yanit.headers.get("Content-Type") ?? "").includes("json");
  return { status: yanit.status, govde: json && metin ? JSON.parse(metin) : metin };
}
const aracMetni = (g: { result: { content: Array<{ text: string }> } }): string => g.result.content[0]!.text;

test("tarAc: GitHub önekini atar, yalnız düz dosyaları döner, depo dışına çıkan yolu reddeder", () => {
  const dosyalar = tarAc(tarYap("sahip-depo-sha", { "a.sar": "x", "alt/b.txt": "yy", "../kacak.txt": "z" }));
  assert.deepEqual(dosyalar.map(([yol, veri]) => [yol, veri.length]), [["a.sar", 1], ["alt/b.txt", 2]]);
});

test("depoCoz: 'sahip/depo' ve 'sahip/depo@dal' biçimlerini çözer, bozuk biçimi reddeder", () => {
  assert.deepEqual(depoCoz("nexivion-labs/sarmal"), { sahip: "nexivion-labs", ad: "sarmal" });
  assert.deepEqual(depoCoz("nexivion-labs/sarmal@gelistirme"), { sahip: "nexivion-labs", ad: "sarmal", dal: "gelistirme" });
  assert.equal(depoCoz("tek-parca"), undefined);
});

test("erişim anahtarı yanlışsa 401 döner ve hiçbir araç koşmaz", async () => {
  const y = await cagir("tools/list", {}, "yanlis");
  assert.equal(y.status, 401);
});

test("tools/list salt okunurdur: dosya yazan araçlar listede yoktur, dizin alanı uzak biçimi anlatır", async () => {
  const y = await cagir("tools/list", {});
  const adlar: string[] = y.govde.result.tools.map((a: { name: string }) => a.name);
  assert.ok(!adlar.includes("durum-guncelle") && !adlar.includes("dogus"), adlar.join(","));
  assert.ok(!adlar.includes("denetle-proje"), "uzak kipte alt süreç açılmaz, denetle-proje sunulmaz");
  const gezin = y.govde.result.tools.find((a: { name: string }) => a.name === "gezin");
  assert.match(gezin.inputSchema.properties.dizin.description, /sahip\/depo/);
});

test("gezin çalışma deposunu GitHub'dan okur ve yolu 'sahip/depo/...' biçiminde gösterir; ikinci çağrı önbellekten gelir", async () => {
  const once = indirmeSayisi;
  const y = await cagir("tools/call", { name: "gezin", arguments: { dizin: "nexivion-labs/deneme", kod: "PRJ-UZAK-DENEME" } });
  const metin = aracMetni(y.govde);
  assert.match(metin, /nexivion-labs\/deneme\/ana\.sar/);
  assert.ok(!metin.includes("uzak-sinama-"), "geçici kök yanıta sızmaz");
  await cagir("tools/call", { name: "gezin", arguments: { kod: "PRJ-UZAK-DENEME" } });   // dizinsiz → varsayılan depo
  assert.equal(indirmeSayisi - once, 1, "önbellek süresi içinde depo yeniden indirilmez");
});

test("yazan araç çağrılırsa salt okunur gerekçesiyle reddedilir", async () => {
  const y = await cagir("tools/call", { name: "durum-guncelle", arguments: { kod: "X", durum: "tamamlandı" } });
  assert.equal(y.govde.result.isError, true);
  assert.match(aracMetni(y.govde), /salt okunur/);
});

test("yerel mutlak yol ve izinsiz depo reddedilir", async () => {
  const yerel = await cagir("tools/call", { name: "gezin", arguments: { dizin: "/Users/biri/proje", kod: "A" } });
  assert.match(aracMetni(yerel.govde), /yerel diski göremez/);
  const izinsiz = await cagir("tools/call", { name: "gezin", arguments: { dizin: "nexivion-labs/gizli", kod: "A" } });
  assert.match(aracMetni(izinsiz.govde), /izinli değil/);
});

test("anahtar başlıkta ya da yolda kabul edilir; boş ya da yanlış anahtar reddedilir", () => {
  assert.equal(anahtarDogru("/mcp", "Bearer gizli", "gizli"), true);
  assert.equal(anahtarDogru("/mcp/gizli", undefined, "gizli"), true);
  assert.equal(anahtarDogru("/mcp", "Bearer yanlis", "gizli"), false);
  assert.equal(anahtarDogru("/mcp", undefined, "gizli"), false);
  assert.equal(anahtarDogru("/mcp/gizli", undefined, undefined), false);
});

test("sembolik bağla depo kökünün dışına uzanan yol reddedilir", async () => {
  await cagir("tools/call", { name: "gezin", arguments: { dizin: "nexivion-labs/deneme", kod: "PRJ-UZAK-DENEME" } });
  const disari = mkdtempSync(join(tmpdir(), "uzak-disari-"));
  mkdirSync(join(DEPO_KOKU, "nexivion-labs", "deneme"), { recursive: true });
  symlinkSync(disari, join(DEPO_KOKU, "nexivion-labs", "deneme", "kacis"));
  const y = await cagir("tools/call", { name: "gezin", arguments: { dizin: "nexivion-labs/deneme/kacis", kod: "A" } });
  assert.equal(y.govde.result.isError, true);
  assert.match(aracMetni(y.govde), /kökünün dışına çıkamaz/);
});

test("Node kabuğu: anahtar gövdeden önce denetlenir, gövde 256 KB ile sınırlıdır, denetle-proje yoktur", async () => {
  const bos = createServer();
  await new Promise<void>((tamam) => bos.listen(0, "127.0.0.1", tamam));
  const adres = bos.address();
  const port = typeof adres === "object" && adres ? adres.port : 0;
  await new Promise<void>((tamam) => bos.close(() => tamam()));
  const surec: ChildProcess = spawn(process.execPath, [fileURLToPath(new URL("../src/uzak/sunucu.ts", import.meta.url))], {
    env: { PATH: process.env.PATH ?? "", PORT: String(port), GITHUB_TOKEN: "sinama", ERISIM_ANAHTARI: "gizli-anahtar" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  try {
    await new Promise<void>((tamam, ret) => {
      const sure = setTimeout(() => ret(new Error("sunucu açılmadı")), 15_000);
      surec.stderr!.on("data", (b: Buffer) => { if (b.toString().includes("hazır")) { clearTimeout(sure); tamam(); } });
    });
    const uc = `http://127.0.0.1:${port}/mcp`;
    const anahtarsiz = await fetch(uc, { method: "POST", body: "x".repeat(1024 * 1024) }).catch(() => undefined);
    assert.equal(anahtarsiz?.status, 401, "anahtarsız istek gövdesi okunmadan reddedilir");
    const buyuk = await fetch(uc, { method: "POST", headers: { Authorization: "Bearer gizli-anahtar" }, body: "x".repeat(300 * 1024) }).catch(() => undefined);
    assert.equal(buyuk?.status, 413);
    const liste = await fetch(uc, {
      method: "POST",
      headers: { Authorization: "Bearer gizli-anahtar", "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(liste.status, 200);
    const adlar = ((await liste.json()) as { result: { tools: Array<{ name: string }> } }).result.tools.map((a) => a.name);
    assert.ok(adlar.includes("gezin") && !adlar.includes("denetle-proje"), adlar.join(","));
  } finally {
    surec.kill();
  }
});
