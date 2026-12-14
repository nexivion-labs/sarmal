// ═══════════════════════════════════════════════════════════════════════════
// uzak-oturum-inceleme.test.ts — 🔍 oturumlu kip için inceleme sınamaları
//
//   uzak-oturum.test.ts'in tamamlayıcısıdır. İncelemede bulunan boşlukları ölçer:
//     - imza ve anahtar seçimi: başlıktaki jwk/jku yok sayılır, alg ile anahtar
//       türü karışmaz, use/alg uyuşmayan JWK kullanılmaz, kid'siz belirteç;
//     - süre sınırları: exp ve nbf saat payının kıyısında, metin exp;
//     - başlık güveni: Authorization ayrıştırması, sorgu dizgisindeki belirteç,
//       X-Forwarded-For'un hız sınırına etkisi olmadığı;
//     - "varsayılan kapalı": ERISIM_KIPI yazımı ve wrangler.jsonc değeri;
//     - eksik ya da bozuk ayarda kipin kapalı kaldığı ve sırrın sızmadığı;
//     - iç gözlem isteğinin biçimi ve bozuk cevaplar.
//
//   İlk sürümde `{ todo }` olarak işaretlenen sekiz bulgu #31'in dalında
//   düzeltildi; işaretler kalktı ve sınamalar artık düzeltmeyi korur.
// ═══════════════════════════════════════════════════════════════════════════
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "../src/uzak/kip.ts";

uzakKipiAc();

const { indeksUret } = await import("../src/uzak/indeks-uret.ts");
const { IndeksOkuyucu } = await import("../src/uzak/indeks.ts");
const { AYAR_EKSIK_ILETISI, bellekHizSiniri, uzakIsleyici } = await import("../src/uzak/isleyici.ts");
const {
  icGozlemDogrulayici, jwtDogrulayici, kaynakBilgisi, kaynakBilgisiAdresi, oturumAyariCoz, SAAT_PAYI,
} = await import("../src/uzak/oturum.ts");
type OturumAyari = import("../src/uzak/oturum.ts").OturumAyari;
type Ortam = import("../src/uzak/isleyici.ts").Ortam;

const CEKIRDEK = fileURLToPath(new URL("../", import.meta.url));
const MOTOR_KOKU = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, "");
const ORNEK = resolve(MOTOR_KOKU, "ogreti/ornek/altin_yol");
const PAKET = join(mkdtempSync(join(tmpdir(), "uzak-oturum-inceleme-")), "uzak-paket");

// Adresler sınamaya özgü yer tutuculardır; hiçbir gerçek hizmeti göstermez.
const YAYINCI = "https://yetki.ornek.test";
const KAYNAK = "https://sarmal.ornek.test/mcp";
const JWKS = "https://yetki.ornek.test/.well-known/jwks.json";
const IC_GOZLEM = "https://yetki.ornek.test/oauth/introspect";

const OTURUM_ORTAMI = {
  ERISIM_KIPI: "oturumlu", OAUTH_YAYINCI: YAYINCI, OAUTH_KAYNAK: KAYNAK, OAUTH_JWKS_ADRESI: JWKS,
} as const;
const IC_GOZLEM_ORTAMI = {
  ERISIM_KIPI: "oturumlu", OAUTH_YAYINCI: YAYINCI, OAUTH_KAYNAK: KAYNAK,
  OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM,
} as const;

// ── Anahtarlar ve belirteç üretimi ─────────────────────────────────────────

const b64url = (bayt: Uint8Array): string =>
  btoa(String.fromCharCode(...bayt)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const metin64 = (s: string): string => b64url(new TextEncoder().encode(s));

interface Imzaci { alg: "RS256" | "ES256"; kid: string; ozel: CryptoKey; jwk: JsonWebKey }
let rsa: Imzaci;
let rsa2: Imzaci;
let ec: Imzaci;
let saldirgan: Imzaci;

async function imzaciUret(alg: "RS256" | "ES256", kid: string): Promise<Imzaci> {
  const parametre = alg === "RS256"
    ? { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }
    : { name: "ECDSA", namedCurve: "P-256" };
  const cift = await crypto.subtle.generateKey(parametre, true, ["sign", "verify"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", cift.publicKey);
  return { alg, kid, ozel: cift.privateKey, jwk: { ...jwk, kid, alg, use: "sig" } as JsonWebKey };
}

const SIMDI = 1_800_000_000;

async function belirtec(imzaci: Imzaci, govde: Record<string, unknown> = {}, baslik: Record<string, unknown> = {}): Promise<string> {
  const b = metin64(JSON.stringify({ alg: imzaci.alg, kid: imzaci.kid, typ: "at+jwt", ...baslik }));
  const g = metin64(JSON.stringify({ iss: YAYINCI, aud: KAYNAK, sub: "kullanici-1", scope: "sarmal:read", exp: SIMDI + 600, iat: SIMDI, ...govde }));
  const algo = imzaci.alg === "RS256" ? { name: "RSASSA-PKCS1-v1_5" } : { name: "ECDSA", hash: "SHA-256" };
  const imza = new Uint8Array(await crypto.subtle.sign(algo, imzaci.ozel, new TextEncoder().encode(`${b}.${g}`)));
  return `${b}.${g}.${b64url(imza)}`;
}

/** Sahte JWKS ucu: kaç kez okunduğunu ve istek seçeneklerini kaydeder. */
function jwksUcu(anahtarlar: () => JsonWebKey[]) {
  const sayac = { n: 0, adresler: [] as string[], secenekler: [] as Array<RequestInit | undefined> };
  const getir = (async (adres: string | URL | Request, secenek?: RequestInit) => {
    sayac.n++;
    sayac.adresler.push(String(adres));
    sayac.secenekler.push(secenek);
    return new Response(JSON.stringify({ keys: anahtarlar() }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { getir, sayac };
}

let okuyucu: InstanceType<typeof IndeksOkuyucu>;

before(async () => {
  rsa = await imzaciUret("RS256", "rsa-1");
  rsa2 = await imzaciUret("RS256", "rsa-2");
  ec = await imzaciUret("ES256", "ec-1");
  saldirgan = await imzaciUret("RS256", "saldirgan");
  await indeksUret({ kok: ORNEK, cikti: PAKET, depo: "nexivion-labs/ornek", islem: "abc1234def", zaman: "2026-12-12T00:00:00Z" });
  okuyucu = new IndeksOkuyucu({ oku: (y) => { try { return readFileSync(join(PAKET, y), "utf8"); } catch { return undefined; } } });
  okuyucu.isit();
});

function ayar(ek: Record<string, string | undefined> = {}): OturumAyari {
  const a = oturumAyariCoz({ ...OTURUM_ORTAMI, ...ek });
  assert.ok(!("hata" in a), JSON.stringify(a));
  return a;
}

const INIT = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
const istek = (yol: string, secenek: { yetki?: string; govde?: string; yontem?: string; basliklar?: Record<string, string> } = {}): Request =>
  new Request(`https://sarmal.ornek.test${yol}`, {
    method: secenek.yontem ?? (secenek.govde !== undefined ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(secenek.yetki ? { Authorization: secenek.yetki } : {}), ...secenek.basliklar },
    body: secenek.govde,
  });

function sunucu(getir: typeof fetch, ortamEk: Partial<Ortam> = {}) {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir, simdi: () => SIMDI } });
  const ortam: Ortam = { ...OTURUM_ORTAMI, HIZ_SINIRI: bellekHizSiniri(1000), KURESEL_SINIR: bellekHizSiniri(1000), ...ortamEk };
  return (r: Request, o: Ortam = ortam) => isle(r, o);
}

// ── İmza ve anahtar seçimi ─────────────────────────────────────────────────

test("JWT: başlıktaki jwk ve jku yok sayılır; saldırganın kendi anahtarıyla imzaladığı belirteç geçmez", async () => {
  const { getir, sayac } = jwksUcu(() => [rsa.jwk]);
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI });
  const gomulu = await belirtec(saldirgan, {}, { jwk: saldirgan.jwk, jku: "https://saldirgan.ornek.test/jwks.json" });
  assert.deepEqual(await d.dogrula(gomulu), { durum: "gecersiz", neden: "anahtar" });
  // Gerçek anahtarın kid'ini taşısa da imza tutmaz.
  const kidli = await belirtec(saldirgan, {}, { kid: "rsa-1", jwk: saldirgan.jwk });
  assert.deepEqual(await d.dogrula(kidli), { durum: "gecersiz", neden: "imza" });
  // jku adresine hiç gidilmez: yalnız ayardaki JWKS okunur.
  assert.ok(sayac.n >= 1);
  assert.ok(sayac.adresler.every((a) => a === JWKS), sayac.adresler.join(", "));
});

test("JWT: ES256 başlıklı belirteç RSA anahtarının kid'iyle doğrulanmaz (alg/kty karışmaz)", async () => {
  const { getir } = jwksUcu(() => [rsa.jwk, ec.jwk]);
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI });
  assert.deepEqual(await d.dogrula(await belirtec(ec, {}, { kid: "rsa-1" })), { durum: "gecersiz", neden: "anahtar" });
});

test("JWT: use=enc ya da alg'ı uyuşmayan JWK imza doğrulamada kullanılmaz", async () => {
  const sifreleme = { ...rsa.jwk, use: "enc" } as JsonWebKey;
  const baskaAlg = { ...rsa.jwk, alg: "PS256" } as JsonWebKey;
  for (const k of [sifreleme, baskaAlg]) {
    const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [k]).getir, simdi: () => SIMDI });
    assert.deepEqual(await d.dogrula(await belirtec(rsa)), { durum: "gecersiz", neden: "anahtar" });
  }
});

test("JWT: kid'siz belirteç uygun türdeki bütün anahtarlarla denenir", async () => {
  const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [rsa.jwk, rsa2.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa2, {}, { kid: undefined }))).durum, "gecerli");
});

test("JWT: imza parçası boş ya da bozuk base64url ise biçim hatasıdır, hata fırlatmaz", async () => {
  const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  const [b, g] = (await belirtec(rsa)).split(".") as [string, string, string];
  assert.equal((await d.dogrula(`${b}.${g}.`)).durum, "gecersiz");
  assert.deepEqual(await d.dogrula(`${b}.${g}.a=b`), { durum: "gecersiz", neden: "biçim" });
  assert.deepEqual(await d.dogrula(`${b}.${g}.x`), { durum: "gecersiz", neden: "biçim" });
  assert.deepEqual(await d.dogrula(`${metin64("[1]")}.${g}.${metin64("x")}`), { durum: "gecersiz", neden: "biçim" });
});

// ── Süre ve iddialar ───────────────────────────────────────────────────────

test("JWT: exp ve nbf saat payının kıyısında; metin exp geçersizdir", async () => {
  const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  const durum = async (govde: Record<string, unknown>) => (await d.dogrula(await belirtec(rsa, govde))).durum;
  assert.equal(await durum({ exp: SIMDI - SAAT_PAYI }), "gecersiz", "exp + pay = şimdi: süresi geçmiş");
  assert.equal(await durum({ exp: SIMDI - SAAT_PAYI + 1 }), "gecerli");
  assert.equal(await durum({ nbf: SIMDI + SAAT_PAYI }), "gecerli", "nbf - pay = şimdi: geçerli");
  assert.equal(await durum({ nbf: SIMDI + SAAT_PAYI + 1 }), "gecersiz");
  assert.equal(await durum({ exp: String(SIMDI + 600) }), "gecersiz", "exp sayı olmalı");
  assert.equal(await durum({ iss: `${YAYINCI}/` }), "gecersiz", "iss tam eşleşir");
  assert.equal(await durum({ aud: `${KAYNAK}/` }), "gecersiz", "aud tam eşleşir");
});

test("kapsam: alt dizgi eşleşmesi yetmez, scope dizi olarak gelirse kapsam sayılmaz", async () => {
  const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa, { scope: "sarmal:readwrite" }))).durum, "yetersiz-kapsam");
  assert.equal((await d.dogrula(await belirtec(rsa, { scope: "profil  sarmal:read\tbaska" }))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa, { scope: ["sarmal:read"] }))).durum, "yetersiz-kapsam");
});

test("JWT: typ 'JWT' ya da eksik typ reddedilir (RFC 9068 §4, kimlik belirteci erişim belirteci yerine geçmesin)", async () => {
  const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: "JWT" }))).durum, "gecersiz");
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: undefined }))).durum, "gecersiz");
});

test("JWT: typ katılığı ayardır; OAUTH_JWT_TURLERI 'at+jwt,JWT' ise JWT türü geçer, typ'sız belirteç yine geçmez", async () => {
  const d = jwtDogrulayici(ayar({ OAUTH_JWT_TURLERI: "at+jwt,JWT" }), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: "JWT" }))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: "application/at+jwt" }))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: undefined }))).durum, "gecersiz");
});

// ── JWKS okuma davranışı ───────────────────────────────────────────────────

test("JWKS: okuma isteği yönlendirme izlemez ve zaman aşımı taşır", async () => {
  const { getir, sayac } = jwksUcu(() => [rsa.jwk]);
  await jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI }).dogrula(await belirtec(rsa));
  assert.equal(sayac.secenekler[0]?.redirect, "error");
  assert.ok(sayac.secenekler[0]?.signal instanceof AbortSignal);
});

test("JWKS: ilk okuma başarısızsa her istek yeniden okumaz (geri çekilme)", async () => {
  let n = 0;
  const getir = (async () => { n++; return new Response("bozuk", { status: 500 }); }) as typeof fetch;
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI, saat: () => 0 });
  for (let k = 0; k < 5; k++) assert.equal((await d.dogrula(await belirtec(rsa))).durum, "gecersiz");
  assert.ok(n <= 1, `JWKS ${n} kez okundu`);
});

test("JWKS: keys dizisi olmayan cevap da geri çekilmeye uyar", async () => {
  let n = 0;
  const getir = (async () => { n++; return new Response(JSON.stringify({ anahtar: [] }), { status: 200 }); }) as typeof fetch;
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI, saat: () => 0 });
  for (let k = 0; k < 5; k++) await d.dogrula(await belirtec(rsa));
  assert.ok(n <= 1, `JWKS ${n} kez okundu`);
});

test("JWKS: eşzamanlı ilk istekler tek okumayı paylaşır", async () => {
  let n = 0;
  const getir = (async () => {
    n++;
    await new Promise((coz) => setTimeout(coz, 5));
    return new Response(JSON.stringify({ keys: [rsa.jwk] }), { status: 200 });
  }) as typeof fetch;
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI, saat: () => 0 });
  const b = await belirtec(rsa);
  const sonuclar = await Promise.all(Array.from({ length: 5 }, () => d.dogrula(b)));
  assert.ok(sonuclar.every((s) => s.durum === "gecerli"));
  assert.equal(n, 1, `JWKS ${n} kez okundu`);
});

// ── Hız sınırı ve dış istekler ─────────────────────────────────────────────

// Tasarım gereği geçerli belirteç adres sınırına takılmaz (sahibi başına ayrı
// sınır vardır). Bu sınama yalnız GEÇERSİZ belirteçlerin, sınırı aşmış bir
// adresten gelince dış doğrulama çağrısı doğurmadığını ölçer.
test("hız sınırı: sınırı aşmış adresin geçersiz belirteçleri iç gözlem ucuna gitmez", async () => {
  let n = 0;
  const getir = (async () => { n++; return new Response(JSON.stringify({ active: false }), { status: 200 }); }) as typeof fetch;
  const kos = sunucu(getir, { ...IC_GOZLEM_ORTAMI, OAUTH_JWKS_ADRESI: undefined, HIZ_SINIRI: bellekHizSiniri(2) });
  const kodlar: number[] = [];
  for (let k = 0; k < 8; k++) kodlar.push((await kos(istek("/mcp", { govde: INIT, yetki: "Bearer opak-kotu" }))).status);
  assert.deepEqual(kodlar, [401, 401, 429, 429, 429, 429, 429, 429]);
  assert.ok(n <= 3, `iç gözlem ucu ${n} kez çağrıldı`);
});

test("hız sınırı: anahtar CF-Connecting-IP'dir; X-Forwarded-For değiştirmek sınırı aşmaz", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir, { HIZ_SINIRI: bellekHizSiniri(1) });
  const ip = { "CF-Connecting-IP": "203.0.113.7" };
  assert.equal((await kos(istek("/mcp", { govde: INIT, basliklar: { ...ip, "X-Forwarded-For": "198.51.100.1" } }))).status, 401);
  assert.equal((await kos(istek("/mcp", { govde: INIT, basliklar: { ...ip, "X-Forwarded-For": "198.51.100.2" } }))).status, 429);
});

// ── Authorization ayrıştırması ─────────────────────────────────────────────

test("Authorization: şema büyük-küçük harf duyarsız; çok parçalı ya da sorgu dizgisindeki belirteç kabul edilmez", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  const b = await belirtec(rsa);
  assert.equal((await kos(istek("/mcp", { govde: INIT, yetki: `bearer ${b}` }))).status, 200);
  const cok = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${b} ${b}` }));
  assert.equal(cok.status, 401);
  // Belirteç sorgu dizgisinde gelemez (MCP yetkilendirme: yalnız başlık).
  const sorgu = await kos(istek(`/mcp?access_token=${b}`, { govde: INIT }));
  assert.equal(sorgu.status, 401);
  assert.doesNotMatch(sorgu.headers.get("WWW-Authenticate") ?? "", /error=/, "belirteç sunulmadıysa error parametresi yazılmaz (RFC 6750 §3.1)");
});

test("401 ve 403 yanıtları belirteci ya da doğrulama nedenini istemciye geri yansıtmaz", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  for (const b of [await belirtec(rsa, { iss: "https://baska.ornek.test" }), await belirtec(rsa, { scope: "profil" })]) {
    const y = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${b}` }));
    assert.ok(y.status === 401 || y.status === 403);
    const metin = await y.text() + JSON.stringify([...y.headers]);
    assert.ok(!metin.includes(b.split(".")[1]!), "belirteç yansıtılmaz");
    assert.doesNotMatch(metin, /\biss\b|baska\.ornek/, "neden yansıtılmaz");
  }
});

// ── Varsayılan kapalı ──────────────────────────────────────────────────────

test("varsayılan kapalı: ERISIM_KIPI yazımı tam eşleşmezse oturumlu kip açılmaz", async () => {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  const ek = { OAUTH_YAYINCI: YAYINCI, OAUTH_KAYNAK: KAYNAK, OAUTH_JWKS_ADRESI: JWKS };
  for (const kip of [undefined, "OTURUMLU", " oturumlu", "oturumlu ", "Oturumlu"]) {
    const ortam = { ERISIM_KIPI: kip, ERISIM_ANAHTARI: "gizli", ...ek } as Ortam;
    assert.equal((await isle(istek("/.well-known/oauth-protected-resource/mcp"), ortam)).status, 404, String(kip));
    const y = await isle(istek("/mcp", { govde: INIT }), ortam);
    assert.notEqual(y.status, 401, String(kip));
    assert.equal(y.headers.get("WWW-Authenticate"), null);
  }
});

test("varsayılan kapalı: wrangler.jsonc ERISIM_KIPI değeri oturumlu değildir ve OAUTH_ ayarı açık yazılmamıştır", () => {
  const metin = readFileSync(join(CEKIRDEK, "wrangler.jsonc"), "utf8");
  const kodSatirlari = metin.split("\n").filter((s) => !s.trim().startsWith("//")).join("\n");
  const kip = /"ERISIM_KIPI"\s*:\s*"([^"]*)"/.exec(kodSatirlari);
  assert.ok(kip, "ERISIM_KIPI yazılı");
  assert.notEqual(kip[1], "oturumlu");
  assert.doesNotMatch(kodSatirlari, /"OAUTH_[A-Z_]+"\s*:/, "OAUTH_ ayarları yorum dışında yazılmaz");
});

// ── Eksik ya da bozuk ayar ─────────────────────────────────────────────────

test("ayar: boş ya da bilinmeyen değerler kipi açmaz (kapalı başarısızlık)", () => {
  const hataliMi = (ek: Record<string, string | undefined>) => "hata" in oturumAyariCoz({ ...OTURUM_ORTAMI, ...ek });
  assert.ok(hataliMi({ OAUTH_BICIM: "" }));
  assert.ok(hataliMi({ OAUTH_BICIM: "JWT" }));
  assert.ok(hataliMi({ OAUTH_ALGORITMALAR: "" }));
  assert.ok(hataliMi({ OAUTH_ALGORITMALAR: "none" }));
  assert.ok(hataliMi({ OAUTH_ALGORITMALAR: "rs256" }));
  assert.ok(hataliMi({ OAUTH_KAYNAK: "https://" }));
  assert.ok(hataliMi({ OAUTH_KAYNAK: "sarmal.ornek.test/mcp" }));
  assert.ok(hataliMi({ OAUTH_JWKS_ADRESI: "http://yetki.ornek.test/jwks" }));
  assert.ok(hataliMi({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: "http://yetki.ornek.test/introspect" }));
  assert.ok(!hataliMi({ OAUTH_KAPSAM: "   " }), "boş kapsam varsayılana düşer");
  assert.equal(ayar({ OAUTH_KAPSAM: "   " }).kapsam, "sarmal:read");
});

test("ayar: 503 iletisi genel kalır; ayar adı, sır değeri ya da adres yansıtmaz, ayar adı yalnız günlüğe yazılır", async () => {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  const ortam = {
    ERISIM_KIPI: "oturumlu", OAUTH_YAYINCI: YAYINCI, OAUTH_KAYNAK: KAYNAK, OAUTH_BICIM: "ic-gozlem",
    OAUTH_IC_GOZLEM_ADRESI: "http://yetki.ornek.test/introspect", OAUTH_IC_GOZLEM_ANAHTARI: "sinama-sirri-123",
  } as Ortam;
  const asil = console.error;
  const gunluk: string[] = [];
  console.error = (...p: unknown[]) => { gunluk.push(p.map(String).join(" ")); };
  try {
    const y = await isle(istek("/mcp", { govde: INIT, yetki: "Bearer bir-belirtec" }), ortam);
    assert.equal(y.status, 503);
    const metin = await y.text();
    assert.equal(metin, AYAR_EKSIK_ILETISI);
    assert.doesNotMatch(metin, /OAUTH_|ERISIM_|DOGRULAMA_/);
    assert.ok(!metin.includes("sinama-sirri-123"));
    assert.ok(!metin.includes("yetki.ornek.test"));
    assert.ok(!metin.includes("bir-belirtec"));
    const yazilan = gunluk.join("\n");
    assert.match(yazilan, /OAUTH_IC_GOZLEM_ADRESI/, "eksik ayar günlüğe adıyla yazılır");
    assert.ok(!yazilan.includes("sinama-sirri-123"), "günlük sır değerini taşımaz");
    assert.ok(!yazilan.includes("bir-belirtec"), "günlük belirteci taşımaz");
  } finally {
    console.error = asil;
  }
});

test("ayar: OAUTH_KAPSAM birden çok kapsam içeriyorsa ya reddedilir ya da her biri ayrı denetlenir", async () => {
  const sonuc = oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_KAPSAM: "sarmal:read sarmal:tools" });
  if ("hata" in sonuc) return;   // ayar düzeyinde reddetmek de kabul edilir
  const d = jwtDogrulayici(sonuc, { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa, { scope: "sarmal:read sarmal:tools" }))).durum, "gecerli");
  assert.deepEqual(kaynakBilgisi(sonuc).scopes_supported, ["sarmal:read", "sarmal:tools"]);
});

// ── Korunan kaynak bilgisi (RFC 9728) ──────────────────────────────────────

test("RFC 9728: bilgi resource değeri 401'deki adresle tutarlıdır", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  const y401 = await kos(istek("/mcp", { govde: INIT }));
  const adres = /resource_metadata="([^"]+)"/.exec(y401.headers.get("WWW-Authenticate") ?? "")?.[1];
  assert.ok(adres);
  const bilgi = await (await kos(new Request(adres))).json() as { resource: string; authorization_servers: string[] };
  assert.equal(bilgi.resource, KAYNAK);
  assert.deepEqual(bilgi.authorization_servers, [YAYINCI]);
  // HEAD de yanıtlanır.
  assert.equal((await kos(istek("/.well-known/oauth-protected-resource/mcp", { yontem: "HEAD" }))).status, 200);
});

test("RFC 9728 §3.1: sonda eğik çizgili kaynakta bilgi yolu eğik çizgiyi korur", () => {
  assert.equal(
    kaynakBilgisiAdresi({ kaynak: "https://sarmal.ornek.test/mcp/" }),
    "https://sarmal.ornek.test/.well-known/oauth-protected-resource/mcp/",
  );
});

// ── İç gözlem ──────────────────────────────────────────────────────────────

test("iç gözlem: anahtar ayarlı değilse Authorization gönderilmez; bozuk JSON ve yönlendirme geçersizdir", async () => {
  const gorulen: Array<RequestInit | undefined> = [];
  let cevap: () => Response = () => new Response("json değil", { status: 200 });
  const getir = (async (_a: string | URL | Request, s?: RequestInit) => { gorulen.push(s); return cevap(); }) as typeof fetch;
  const d = icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM }), { getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula("opak")).durum, "gecersiz");
  const h = gorulen[0]?.headers as Record<string, string>;
  assert.equal(h.Authorization, undefined);
  assert.equal(gorulen[0]?.redirect, "error");
  cevap = () => new Response(JSON.stringify({ active: "true", iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read" }), { status: 200 });
  assert.equal((await d.dogrula("opak")).durum, "gecersiz", "active yalnız true boolean olabilir");
  cevap = () => new Response(JSON.stringify(null), { status: 200 });
  assert.equal((await d.dogrula("opak")).durum, "gecersiz");
});

test("iç gözlem: yenileme belirteci erişim belirteci yerine kabul edilmez", async () => {
  const getir = (async () => new Response(JSON.stringify({
    active: true, token_type: "refresh_token", iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read",
  }), { status: 200 })) as typeof fetch;
  const d = icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM }), { getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula("yenileme")).durum, "gecersiz");
});

test("iç gözlem: token_type 'Bearer' (RFC 6749 §7.1, büyük-küçük harf duyarsız) erişim belirteci sayılır", async () => {
  const getir = (async () => new Response(JSON.stringify({
    active: true, token_type: "Bearer", iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read",
  }), { status: 200 })) as typeof fetch;
  const d = icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM }), { getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula("opak")).durum, "gecerli");
});
