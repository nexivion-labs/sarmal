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
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "../src/uzak/kip.ts";
import { tarAc, depoCoz } from "../src/uzak/github.ts";
import { uzakIsleyici, type Ortam } from "../src/uzak/isleyici.ts";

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
    GITHUB_API: `http://127.0.0.1:${port}`,
    ONBELLEK_SANIYE: "600",
  };
});
after(() => { sunucu.close(); });

const isle = uzakIsleyici({
  kanonKoku: fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, ""),
  depoKoku: join(mkdtempSync(join(tmpdir(), "uzak-sinama-")), "depo"),
  kanonuIndir: false,
  herIstekteYaz: false,
  altSurecVar: true,
});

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
  assert.ok(adlar.includes("denetle-proje"), "alt süreç açabilen kabukta denetle-proje sunulur");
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
