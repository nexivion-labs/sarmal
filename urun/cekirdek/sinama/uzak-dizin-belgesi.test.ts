// ═══════════════════════════════════════════════════════════════════════════
// uzak-dizin-belgesi.test.ts — 📄 dizin belgesi ve gizlilik metni ile kodun tutarlılığı
//
//   src/uzak/DIZIN.md (Connectors dizini başvuru malzemesi) ve kökteki
//   PRIVACY.md'nin *Uzak MCP sunucusu* bölümü, uzak sunucunun koduna dair
//   olgular söyler. Bu süit o olguları koddan okur ve belgeyle karşılaştırır:
//     - araç tablosundaki adlar, başlıklar ve "salt okunur" sütunu, uzak
//       işleyicinin tools/list cevabıyla aynıdır;
//     - belgelerde yazan hız sınırı sayıları isleyici.ts ve wrangler.jsonc ile aynıdır;
//     - belgelerin "kodla doğrulandı" diye andığı dosyalar ve adlar yerindedir;
//     - istek verisini saklayacak tek katman, kesin sayaç, yapılandırmada kapalıdır.
//   Bilinen bir ayrışma `todo` olarak durur; belge düzelince sınama geçer.
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "../src/uzak/kip.ts";

uzakKipiAc();

const { IP_SINIRI, KURESEL_SINIR, uzakIsleyici } = await import("../src/uzak/isleyici.ts");
const { SayacNesnesi } = await import("../src/uzak/sayac-nesnesi.ts");

const yol = (g: string): string => fileURLToPath(new URL(g, import.meta.url));
const MOTOR_KOKU = yol("../../../").replace(/\/+$/, "");
const UZAK = yol("../src/uzak/");
const DIZIN = readFileSync(yol("../src/uzak/DIZIN.md"), "utf8");
const GIZLILIK = readFileSync(yol("../../../PRIVACY.md"), "utf8");
const WRANGLER = readFileSync(yol("../wrangler.jsonc"), "utf8");

/** PRIVACY.md'nin iki dildeki uzak sunucu bölümleri (bir sonraki ### başlığına kadar). */
function bolum(metin: string, baslik: string): string {
  const bas = metin.indexOf(`### ${baslik}`);
  assert.ok(bas >= 0, `PRIVACY.md içinde '### ${baslik}' yok`);
  const son = metin.indexOf("\n### ", bas + 4);
  return metin.slice(bas, son < 0 ? undefined : son);
}
const GIZLILIK_TR = bolum(GIZLILIK, "Uzak MCP sunucusu");
const GIZLILIK_EN = bolum(GIZLILIK, "Remote MCP server");
/** Satır kırılımlarından bağımsız arama için boşlukları sadeleştirilmiş yüzler. */
const duz = (m: string): string => m.replace(/\s+/g, " ");
const DIZIN_DUZ = duz(DIZIN);
const GIZLILIK_TR_DUZ = duz(GIZLILIK_TR);
const GIZLILIK_EN_DUZ = duz(GIZLILIK_EN);

type Arac = { name: string; title?: string; annotations?: { readOnlyHint?: boolean } };

/** Uzak işleyicinin tools/list cevabı (açık kip, sınırsız sahte bağlarla, indekssiz sahte okuyucu). */
async function uzakAraclar(): Promise<Arac[]> {
  const okuyucu = {
    meta: { depo: "nexivion-labs/sarmal", islem: "0000000000", zaman: "2026-12-12T00:00:00Z" },
    cagir: () => undefined,
    notu: () => "",
  };
  const isle = uzakIsleyici({ okuyucu: okuyucu as never, kanonKoku: MOTOR_KOKU });
  const serbest = { limit: async () => ({ success: true }) };
  const yanit = await isle(
    new Request("http://yerel/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }),
    { ERISIM_KIPI: "acik", HIZ_SINIRI: serbest, KURESEL_SINIR: serbest },
  );
  assert.equal(yanit.status, 200);
  return ((await yanit.json()) as { result: { tools: Arac[] } }).result.tools;
}

/** DIZIN.md araç tablosu: `| \`ad\` | başlık | evet/hayır … |`. */
function tablo(): Array<{ ad: string; baslik: string; saltOkunur: boolean }> {
  const satirlar = [...DIZIN.matchAll(/^\| `([^`]+)` \| (.+?) \| (evet|hayır)[^|]*\|$/gm)];
  assert.ok(satirlar.length > 0, "DIZIN.md içinde araç tablosu bulunamadı");
  return satirlar.map((m) => ({ ad: m[1]!, baslik: m[2]!.trim(), saltOkunur: m[3] === "evet" }));
}

// ── araç tablosu ────────────────────────────────────────────────────────────

test("DIZIN.md araç tablosu: adlar ve sıra uzak tools/list ile aynı", async () => {
  const araclar = await uzakAraclar();
  assert.deepEqual(tablo().map((s) => s.ad), araclar.map((a) => a.name));
});

test("DIZIN.md araç tablosu: başlıklar aracın title alanıyla aynı", async () => {
  const basliklar = new Map((await uzakAraclar()).map((a) => [a.name, a.title]));
  for (const s of tablo()) assert.equal(s.baslik, basliklar.get(s.ad), `${s.ad} başlığı`);
});

test("DIZIN.md araç tablosu: 'Salt okunur' sütunu readOnlyHint ile aynı; sayım cümlesi doğru", async () => {
  const araclar = await uzakAraclar();
  const ipucu = new Map(araclar.map((a) => [a.name, a.annotations?.readOnlyHint === true]));
  for (const s of tablo()) assert.equal(s.saltOkunur, ipucu.get(s.ad), `${s.ad} salt okunur`);
  const salt = araclar.filter((a) => a.annotations?.readOnlyHint === true).length;
  assert.ok(DIZIN_DUZ.includes(`${araclar.length} aracın ${salt}'ü`) || DIZIN_DUZ.includes(`${araclar.length} aracın ${salt}'i`),
    `DIZIN.md "${araclar.length} aracın ${salt}…" sayımını taşımıyor`);
});

// ── hız sınırı sayıları ─────────────────────────────────────────────────────

/** wrangler.jsonc içindeki bir ratelimits bağının limit/period değerleri. */
function bag(ad: string): { limit: number; period: number } {
  const m = new RegExp(`"name":\\s*"${ad}"[^}]*"simple":\\s*\\{\\s*"limit":\\s*(\\d+),\\s*"period":\\s*(\\d+)`).exec(WRANGLER);
  assert.ok(m, `wrangler.jsonc içinde ${ad} bağı yok`);
  return { limit: Number(m[1]), period: Number(m[2]) };
}

test("hız sınırı: belgelerdeki IP başına sayı ve pencere kodla aynı", () => {
  const ip = bag("HIZ_SINIRI");
  assert.equal(ip.limit, IP_SINIRI, "wrangler.jsonc HIZ_SINIRI ile isleyici.ts IP_SINIRI ayrışmış");
  assert.ok(DIZIN_DUZ.includes(`IP başına dakikada ${IP_SINIRI} istek`), "DIZIN.md IP başına sınırı");
  assert.ok(GIZLILIK_TR_DUZ.includes(`IP başına dakikada ${IP_SINIRI} istek`), "PRIVACY.md (TR) IP başına sınırı");
  assert.ok(GIZLILIK_TR_DUZ.includes(`${ip.period} saniyelik`), "PRIVACY.md (TR) pencere");
  assert.ok(GIZLILIK_EN_DUZ.includes(`${IP_SINIRI} requests per minute per IP`), "PRIVACY.md (EN) IP başına sınırı");
  assert.ok(GIZLILIK_EN_DUZ.includes(`${ip.period}-second window`), "PRIVACY.md (EN) pencere");
});

test("hız sınırı: wrangler KURESEL_SINIR isleyici.ts ile aynı", () => {
  assert.equal(bag("KURESEL_SINIR").limit, KURESEL_SINIR);
});

test("hız sınırı: belgeler konum başına ortak sınırı da anlatıyor",
  { todo: "DIZIN.md ve PRIVACY.md yalnız IP başına 10'u anlatıyor; konum başına ortak KURESEL_SINIR (dakikada 50) ve sınırın Cloudflare konumu başına sayıldığı yazılmamış" },
  () => {
    // Çıplak "50" araması belgedeki özet dizilerinde de eşleşir; tam ifade aranır.
    assert.ok(DIZIN_DUZ.includes(`dakikada ${KURESEL_SINIR}`), "DIZIN.md ortak sınırı anmıyor");
    assert.ok(GIZLILIK_TR_DUZ.includes(`dakikada ${KURESEL_SINIR}`), "PRIVACY.md (TR) ortak sınırı anmıyor");
    assert.ok(GIZLILIK_EN_DUZ.includes(`${KURESEL_SINIR} requests per minute`), "PRIVACY.md (EN) ortak sınırı anmıyor");
  });

// ── "kodla doğrulandı" atıfları ────────────────────────────────────────────

test("PRIVACY.md'nin 'kodla doğrulandı' diye andığı dosyalar ve adlar yerinde", () => {
  const dosya = (ad: string): string => readFileSync(`${UZAK}${ad}`, "utf8");
  for (const ad of ["isleyici.ts", "dogrulayici.ts", "worker.ts"]) {
    assert.ok(GIZLILIK_TR.includes(`\`${ad}\``) && GIZLILIK_EN.includes(`\`${ad}\``), `PRIVACY.md ${ad} dosyasını anmıyor`);
    assert.ok(existsSync(`${UZAK}${ad}`), `src/uzak/${ad} yok`);
  }
  const isleyici = dosya("isleyici.ts");
  for (const ad of ["sinirAnahtari", "sinirla", "KAPALI_ARACLAR", "CF-Connecting-IP"]) assert.ok(isleyici.includes(ad), `isleyici.ts içinde ${ad} yok`);
  assert.ok(dosya("dogrulayici.ts").includes("SHA-256"), "dogrulayici.ts SHA-256 karşılaştırması");
  assert.ok(dosya("dogrulayici.ts").includes("DOGRULAMA_ADRESI"), "dogrulayici.ts DOGRULAMA_ADRESI");
  assert.ok(/"ERISIM_KIPI":\s*"acik"/.test(WRANGLER), "wrangler.jsonc ERISIM_KIPI acik");
  assert.ok(WRANGLER.includes('"observability": { "enabled": true }'), "wrangler.jsonc observability");
});

test("PRIVACY.md'nin 'src/uzak/ altında dış istek yalnız dogrulayici.ts ve oturum.ts içindedir' iddiası koda uyar", () => {
  // fetch ya da enjekte edilen getir çağrısı yapan kaynak dosyalar sayılır. Oturumlu
  // kipteki anahtar kümesi okuması ve iç gözlem isteği oturum.ts içindedir. Yeni bir
  // dış istek eklenince bu sınama kırmızıya döner ve gizlilik metninin güncellenmesi
  // gerektiğini söyler.
  // Kesin sayacın `fetch` yazımları dış istek değildir ve sayılmaz: `nesne.fetch(` aynı hesaptaki
  // sayaç nesnesine sorar (bağı kapalıdır), `fetch(istek: Request)` o nesnenin arayüz bildirimidir.
  const nesneArayuzu = /\bnesne\.fetch\(|\bfetch\(istek: Request\)/g;
  const istekYapanlar = readdirSync(UZAK)
    .filter((ad) => ad.endsWith(".ts"))
    .filter((ad) => /\b(?:fetch|getir)\s*\(/.test(readFileSync(`${UZAK}${ad}`, "utf8").replace(nesneArayuzu, "")))
    .sort();
  assert.deepEqual(istekYapanlar, ["dogrulayici.ts", "oturum.ts"]);
  assert.ok(GIZLILIK_TR_DUZ.includes("dış istek yalnız `dogrulayici.ts` ve `oturum.ts` içindedir"), "PRIVACY.md (TR) iddia değişti; sınamayı güncelle");
  assert.ok(GIZLILIK_EN_DUZ.includes("outbound requests under `src/uzak/` exist only in `dogrulayici.ts` and `oturum.ts`"), "PRIVACY.md (EN) iddia değişti; sınamayı güncelle");
});

test("PRIVACY.md'nin 'istek verisi kalıcı saklanmaz' iddiası koda uyar: kesin sayaç wrangler.jsonc'de kapalıdır", () => {
  // Kesin sayaç (sayac-nesnesi.ts) her adresin kabul zamanlarını nesnenin deposunda tutar. Cloudflare o
  // depoyu ancak yapılandırma sınıfı ilan edince açar (durable_objects bağı ile migrations ya da exports);
  // worker.ts'teki dışa aktarım tek başına yok sayılır. Açma kararı kurucunundur: o işleme bu sınamayı ve
  // gizlilik metninin iki dildeki saklama cümlesini birlikte değiştirir.
  const ayarOku = (metin: string): Record<string, unknown> =>
    JSON.parse(metin.split("\n").filter((s) => !s.trim().startsWith("//")).join("\n"));
  const ayar = ayarOku(WRANGLER);
  for (const alan of ["durable_objects", "migrations", "exports"]) assert.equal(ayar[alan], undefined, `${alan} yorum dışında yazılmış`);
  assert.doesNotMatch(JSON.stringify(ayar), /SINIR_SAYACI|SayacNesnesi|GUNLUK_/, "kesin sayacın ayarı yorum dışında yazılmış");
  assert.ok(GIZLILIK_TR_DUZ.includes("Sarmal'ın kodu istek verisini kalıcı olarak saklamaz"), "PRIVACY.md (TR) iddia değişti; sınamayı güncelle");
  assert.ok(GIZLILIK_EN_DUZ.includes("Sarmal's code does not store request data permanently"), "PRIVACY.md (EN) iddia değişti; sınamayı güncelle");
  // Belgenin tarif ettiği yol doğrudur: yorumdaki iki satır açılınca ayar okunur ve sınıfı adıyla bulur.
  const acik = ayarOku(WRANGLER.replace(/^(\s*)\/\/ (?="(?:durable_objects|migrations)":)/gm, "$1"));
  assert.deepEqual(acik.durable_objects, { bindings: [{ name: "SINIR_SAYACI", class_name: SayacNesnesi.name }] });
  assert.deepEqual(acik.migrations, [{ tag: "v1-sinir-sayaci", new_sqlite_classes: [SayacNesnesi.name] }]);
});

test("DIZIN.md'nin bağlantı verdiği OKU.md ve andığı 'Bağlanma rehberi' bölümü yerinde", () => {
  assert.ok(DIZIN.includes("[OKU.md](OKU.md)"));
  assert.ok(existsSync(`${UZAK}OKU.md`), "src/uzak/OKU.md yok");
  assert.ok(/^## Bağlanma rehberi$/m.test(readFileSync(`${UZAK}OKU.md`, "utf8")), "OKU.md 'Bağlanma rehberi' başlığını taşımıyor");
});
