// ═══════════════════════════════════════════════════════════════════════════
// uzak-oturum.test.ts — 🔐 uzak MCP sunucusunun oturumlu kipi (src/uzak/oturum.ts)
//
//   Oturumlu kipte Sarmal yalnız OAuth 2.0 kaynak sunucusudur. Bu süit sınama
//   içinde üretilen RSA ve EC anahtarlarıyla imzalanmış belirteçlerle şunları ölçer:
//     - belirteçsiz istek 401 alır; başlık RFC 9728 bilgi adresini ve kapsamı taşır;
//     - bilgi adresi (iki yol) yalnız oturumlu kipte yayımlanır ve ayardan kurulur;
//     - geçerli RS256 ve ES256 belirteçleri geçer; iss, aud, exp, nbf, imza, alg
//       ("none" ve HS256), typ ve bilinmeyen kid geçersiz sayılır (401 invalid_token);
//     - kapsamı eksik belirteç 403 insufficient_scope alır;
//     - JWKS önbelleği ve anahtar döndürmede yeniden okuma;
//     - iç gözlem (RFC 7662) bağdaştırıcısı aynı kuralları uygular;
//     - eksik ayar genel 503 alır (ad yalnız günlükte); açık ve anahtarlı kipler değişmez (401 yok, 404);
//     - uzak kipteki her araç title ve readOnlyHint taşır.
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
const { AYAR_EKSIK_ILETISI, bellekHizSiniri, IP_SINIRI, uzakIsleyici } = await import("../src/uzak/isleyici.ts");
const {
  icGozlemDogrulayici, jwtDogrulayici, kaynakBilgisi, kaynakBilgisiAdresi, oturumAyariCoz, yetkiBasligi,
  IC_GOZLEM_BEKLEME, JWKS_ONBELLEK, JWKS_YENIDEN_OKUMA, KULLANICI_SINIRI,
} = await import("../src/uzak/oturum.ts");
type OturumAyari = import("../src/uzak/oturum.ts").OturumAyari;
type Ortam = import("../src/uzak/isleyici.ts").Ortam;

const MOTOR_KOKU = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, "");
const ORNEK = resolve(MOTOR_KOKU, "ogreti/ornek/altin_yol");
const PAKET = join(mkdtempSync(join(tmpdir(), "uzak-oturum-")), "uzak-paket");

// Adresler sınamaya özgü yer tutuculardır; hiçbir gerçek hizmeti göstermez.
const YAYINCI = "https://yetki.ornek.test";
const KAYNAK = "https://sarmal.ornek.test/mcp";
const JWKS = "https://yetki.ornek.test/.well-known/jwks.json";
const IC_GOZLEM = "https://yetki.ornek.test/oauth/introspect";
const BILGI = "https://sarmal.ornek.test/.well-known/oauth-protected-resource/mcp";

const OTURUM_ORTAMI = {
  ERISIM_KIPI: "oturumlu", OAUTH_YAYINCI: YAYINCI, OAUTH_KAYNAK: KAYNAK, OAUTH_JWKS_ADRESI: JWKS,
} as const;

// ── Anahtarlar ve belirteç üretimi ─────────────────────────────────────────

const b64url = (bayt: Uint8Array): string =>
  btoa(String.fromCharCode(...bayt)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const metin64 = (s: string): string => b64url(new TextEncoder().encode(s));

interface Imzaci { alg: "RS256" | "ES256"; kid: string; ozel: CryptoKey; jwk: JsonWebKey }
let rsa: Imzaci;
let ec: Imzaci;
let yabanci: Imzaci;   // JWKS'te olmayan, aynı kid'i taşıyan anahtar (sahte imza)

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

/** Sahte JWKS ucu: kaç kez okunduğunu sayar, anahtar kümesi değiştirilebilir. */
function jwksUcu(anahtarlar: () => JsonWebKey[]) {
  const sayac = { n: 0 };
  const getir = (async (adres: string | URL | Request) => {
    sayac.n++;
    assert.equal(String(adres), JWKS);
    return new Response(JSON.stringify({ keys: anahtarlar() }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { getir, sayac };
}

let okuyucu: InstanceType<typeof IndeksOkuyucu>;

before(async () => {
  rsa = await imzaciUret("RS256", "rsa-1");
  ec = await imzaciUret("ES256", "ec-1");
  yabanci = await imzaciUret("RS256", "rsa-1");
  await indeksUret({ kok: ORNEK, cikti: PAKET, depo: "nexivion-labs/ornek", islem: "abc1234def", zaman: "2026-12-12T00:00:00Z" });
  okuyucu = new IndeksOkuyucu({ oku: (y) => { try { return readFileSync(join(PAKET, y), "utf8"); } catch { return undefined; } } });
  okuyucu.isit();
});

function ayar(ek: Record<string, string> = {}): OturumAyari {
  const a = oturumAyariCoz({ ...OTURUM_ORTAMI, ...ek });
  assert.ok(!("hata" in a), JSON.stringify(a));
  return a;
}

const INIT = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
const istek = (yol: string, secenek: { yetki?: string; govde?: string; yontem?: string; ip?: string } = {}): Request =>
  new Request(`https://sarmal.ornek.test${yol}`, {
    method: secenek.yontem ?? (secenek.govde !== undefined ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      ...(secenek.yetki ? { Authorization: secenek.yetki } : {}),
      ...(secenek.ip ? { "CF-Connecting-IP": secenek.ip } : {}),
    },
    body: secenek.govde,
  });

function sunucu(getir: typeof fetch) {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir, simdi: () => SIMDI } });
  const ortam: Ortam = { ...OTURUM_ORTAMI, HIZ_SINIRI: bellekHizSiniri(1000), KURESEL_SINIR: bellekHizSiniri(1000) };
  return (r: Request, o: Ortam = ortam) => isle(r, o);
}

// ── Ayar ───────────────────────────────────────────────────────────────────

test("ayar: adresler https olmalı; eksik ayar adıyla söylenir, sessizce geçilmez", () => {
  const eksik = oturumAyariCoz({ ERISIM_KIPI: "oturumlu" } as never);
  assert.ok("hata" in eksik);
  for (const ad of ["OAUTH_YAYINCI", "OAUTH_KAYNAK", "OAUTH_JWKS_ADRESI"]) assert.match(eksik.hata, new RegExp(ad));
  const httpYayinci = oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_YAYINCI: "http://yetki.ornek.test" });
  assert.ok("hata" in httpYayinci && /OAUTH_YAYINCI/.test(httpYayinci.hata));
  const icGozlemsiz = oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_BICIM: "ic-gozlem" });
  assert.ok("hata" in icGozlemsiz && /OAUTH_IC_GOZLEM_ADRESI/.test(icGozlemsiz.hata));
  const hs = oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_ALGORITMALAR: "RS256,HS256" });
  assert.ok("hata" in hs && /OAUTH_ALGORITMALAR/.test(hs.hata));
  const a = ayar();
  assert.equal(a.kapsam, "sarmal:read");
  assert.equal(a.bicim, "jwt");
  assert.deepEqual(a.algoritmalar, ["RS256", "ES256"]);
  assert.equal(kaynakBilgisiAdresi(a), BILGI);
  assert.equal(kaynakBilgisiAdresi({ kaynak: "https://x.ornek.test/" }), "https://x.ornek.test/.well-known/oauth-protected-resource");
});

// ── 401 ve korunan kaynak bilgisi ──────────────────────────────────────────

test("oturumlu kip: belirteçsiz istek 401 alır ve başlık bilgi adresini taşır", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  for (const r of [istek("/mcp", { govde: INIT }), istek("/mcp"), istek("/mcp", { govde: INIT, yetki: "Basic abc" })]) {
    const y = await kos(r);
    assert.equal(y.status, 401);
    assert.equal(y.headers.get("WWW-Authenticate"), `Bearer resource_metadata="${BILGI}", scope="sarmal:read"`);
    const j = await y.json() as { error: { code: number } };
    assert.equal(j.error.code, -32001);
  }
});

test("oturumlu kip: korunan kaynak bilgisi iki yolda yayımlanır ve ayardan kurulur", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  for (const yol of ["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"]) {
    const y = await kos(istek(yol));
    assert.equal(y.status, 200, yol);
    assert.equal(y.headers.get("Content-Type"), "application/json");
    assert.deepEqual(await y.json(), {
      resource: KAYNAK, authorization_servers: [YAYINCI], scopes_supported: ["sarmal:read"],
      bearer_methods_supported: ["header"], resource_name: "Sarmal",
    });
  }
  assert.equal((await kos(istek("/.well-known/oauth-protected-resource/baska"))).status, 404);
  assert.equal((await kos(istek("/.well-known/oauth-authorization-server"))).status, 404, "Sarmal yetkilendirme sunucusu değildir");
  assert.equal((await kos(istek("/authorize"))).status, 404);
  assert.equal((await kos(istek("/.well-known/oauth-protected-resource", { yontem: "POST", govde: "{}" }))).status, 405);
});

test("oturumlu kip: geçerli RS256 ve ES256 belirteçleri geçer, motor cevap verir", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk, ec.jwk]).getir);
  for (const imzaci of [rsa, ec]) {
    const y = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(imzaci)}` }));
    assert.equal(y.status, 200, imzaci.alg);
    const j = await y.json() as { result: { serverInfo: { name: string } } };
    assert.ok(j.result.serverInfo.name);
  }
  // aud dizi olabilir; kapsam `scp` dizisiyle de gelebilir.
  const dizi = await belirtec(rsa, { aud: ["baska", KAYNAK], scope: undefined, scp: ["sarmal:read"] });
  assert.equal((await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${dizi}` }))).status, 200);
});

test("oturumlu kip: geçersiz belirteç 401 invalid_token alır", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk, ec.jwk]).getir);
  const none = `${metin64(JSON.stringify({ alg: "none", typ: "JWT" }))}.${metin64(JSON.stringify({ iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read", exp: SIMDI + 600 }))}.`;
  const hs = `${metin64(JSON.stringify({ alg: "HS256", kid: "rsa-1" }))}.${metin64(JSON.stringify({ iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read", exp: SIMDI + 600 }))}.${metin64("x")}`;
  const ornekler: Record<string, string> = {
    "yanlış iss": await belirtec(rsa, { iss: "https://baska.ornek.test" }),
    "yanlış aud": await belirtec(rsa, { aud: "https://baska.ornek.test/mcp" }),
    "süresi geçmiş": await belirtec(rsa, { exp: SIMDI - 120 }),
    "exp yok": await belirtec(rsa, { exp: undefined }),
    "henüz geçerli değil": await belirtec(rsa, { nbf: SIMDI + 600 }),
    "sahte imza": await belirtec(yabanci),
    "bilinmeyen kid": await belirtec(rsa, {}, { kid: "yok" }),
    "alg none": none,
    "alg HS256": hs,
    "yanlış typ": await belirtec(rsa, {}, { typ: "id+jwt" }),
    "crit": await belirtec(rsa, {}, { crit: ["b64"] }),
    "bozuk": "abc.def",
    "oynanmış gövde": (await belirtec(rsa)).replace(/\.([^.]+)\./, (_m, g: string) => `.${g.slice(0, -2)}AA.`),
  };
  // Her örnek ayrı adresten gelir: geçersiz belirteç IP sınırına sayılır ve
  // yalıtım sayacı bağ ne derse desin 11. istekte durdurur.
  let n = 0;
  for (const [ad, b] of Object.entries(ornekler)) {
    const y = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${b}`, ip: `198.51.100.${++n}` }));
    assert.equal(y.status, 401, ad);
    assert.equal(y.headers.get("WWW-Authenticate"), `Bearer error="invalid_token", resource_metadata="${BILGI}", scope="sarmal:read"`, ad);
  }
  // Süre payı: 60 saniyeden az geçmiş belirteç hâlâ geçer.
  assert.equal((await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(rsa, { exp: SIMDI - 30 })}` }))).status, 200);
});

test("oturumlu kip: iki katmanlı sınır; bağ gevşek olsa da yalıtım sayacı durdurur, claude.ai adresi kovaya sayılmaz", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  const kodlar: number[] = [];
  for (let i = 0; i < IP_SINIRI + 2; i++) kodlar.push((await kos(istek("/mcp", { govde: INIT, yetki: "Bearer bozuk", ip: "203.0.113.9" }))).status);
  assert.deepEqual(kodlar, [...Array(IP_SINIRI).fill(401), 429, 429]);
  const claude: number[] = [];
  for (let i = 0; i < IP_SINIRI + 2; i++) claude.push((await kos(istek("/mcp", { govde: INIT, yetki: "Bearer bozuk", ip: "160.79.104.20" }))).status);
  assert.ok(claude.every((k) => k === 401), "Anthropic çıkış adresi IP kovasına sayılmaz");
});

test("oturumlu kip: geçerli belirteç sahibi başına dakikada 60 istek; başka sahip ve sub'suz belirteç ayrı sayılır", async () => {
  assert.equal(KULLANICI_SINIRI, 60);
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  const ali = await belirtec(rsa, { sub: "ali" });
  const kodlar: number[] = [];
  for (let i = 0; i < KULLANICI_SINIRI + 1; i++) kodlar.push((await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${ali}` }))).status);
  assert.deepEqual(kodlar, [...Array(KULLANICI_SINIRI).fill(200), 429]);
  const asim = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(rsa, { sub: "ali", jti: "baska" })}` }));
  assert.equal(asim.status, 429, "aynı sahibin yeni belirteci sınırı sıfırlamaz");
  assert.equal(asim.headers.get("Retry-After"), "60");
  assert.equal((await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(rsa, { sub: "ayse" })}` }))).status, 200, "başka sahip etkilenmez");
  const subsuz = await belirtec(rsa, { sub: undefined });
  assert.equal((await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${subsuz}` }))).status, 200, "sub'suz belirteç kendi özetiyle sayılır");
});

test("oturumlu kip: OAUTH_KULLANICI_SINIRI ayarı; 0 kapatır, küçük değer uygulanır, bozuk değer reddedilir", async () => {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI } });
  const b = await belirtec(rsa, { sub: "veli" });
  const say = async (ortam: Ortam, n: number): Promise<number[]> => {
    const k: number[] = [];
    for (let i = 0; i < n; i++) k.push((await isle(istek("/mcp", { govde: INIT, yetki: `Bearer ${b}` }), ortam)).status);
    return k;
  };
  assert.deepEqual(await say({ ...OTURUM_ORTAMI, OAUTH_KULLANICI_SINIRI: "2" } as Ortam, 3), [200, 200, 429]);
  assert.ok((await say({ ...OTURUM_ORTAMI, OAUTH_KULLANICI_SINIRI: "0" } as Ortam, KULLANICI_SINIRI + 5)).every((k) => k === 200), "0 sınırı kapatır");
  for (const bozuk of ["-1", "on", "1.5", "100000"]) {
    assert.ok("hata" in oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_KULLANICI_SINIRI: bozuk }), bozuk);
  }
  const varsayilan = oturumAyariCoz(OTURUM_ORTAMI);
  assert.ok(!("hata" in varsayilan) && varsayilan.kullaniciSiniri === KULLANICI_SINIRI);
});

test("oturumlu kip: kapsamı eksik belirteç 403 insufficient_scope alır", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  const y = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(rsa, { scope: "sarmal:write profil" })}` }));
  assert.equal(y.status, 403);
  assert.equal(y.headers.get("WWW-Authenticate"), `Bearer error="insufficient_scope", resource_metadata="${BILGI}", scope="sarmal:read"`);
});

test("oturumlu kip: belirteçsiz ve geçersiz istekler hız sınırına sayılır", async () => {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI } });
  const ortam: Ortam = { ...OTURUM_ORTAMI, HIZ_SINIRI: bellekHizSiniri(2), KURESEL_SINIR: bellekHizSiniri(1000) };
  const kodlar: number[] = [];
  for (let k = 0; k < 4; k++) kodlar.push((await isle(istek("/mcp", { govde: INIT }), ortam)).status);
  assert.deepEqual(kodlar, [401, 401, 429, 429]);
  // Geçerli belirteç sınıra takılmaz.
  assert.equal((await isle(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(rsa)}` }), ortam)).status, 200);
});

test("oturumlu kip: eksik ayar genel 503 alır, ayar adı yalnız günlüğe yazılır, bilgi adresi yayımlanmaz", async () => {
  const asil = console.error;
  const gunluk: string[] = [];
  console.error = (...p: unknown[]) => { gunluk.push(p.map(String).join(" ")); };
  try {
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
    const ortam = { ERISIM_KIPI: "oturumlu", OAUTH_YAYINCI: YAYINCI } as Ortam;
    for (const yol of ["/mcp", "/.well-known/oauth-protected-resource/mcp"]) {
      const y = await isle(istek(yol, { govde: INIT }), ortam);
      assert.equal(y.status, 503, yol);
      const govde = await y.text();
      assert.equal(govde, AYAR_EKSIK_ILETISI, yol);
      assert.doesNotMatch(govde, /OAUTH_|ERISIM_|DOGRULAMA_|https?:/, "yanıt ayar adı ya da adres taşımaz");
    }
    assert.equal(gunluk.length, 1, "aynı eksik ayar yalıtım başına bir kez yazılır");
    assert.match(gunluk[0]!, /OAUTH_KAYNAK/);
  } finally {
    console.error = asil;
  }
});

// ── JWKS önbelleği ─────────────────────────────────────────────────────────

test("JWKS: önbellekten okunur, süresi dolunca ve bilinmeyen kid'de (aralıkla) yeniden okunur", async () => {
  let kume: JsonWebKey[] = [rsa.jwk];
  const { getir, sayac } = jwksUcu(() => kume);
  let saat = 0;
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI, saat: () => saat });
  assert.equal((await d.dogrula(await belirtec(rsa))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa))).durum, "gecerli");
  assert.equal(sayac.n, 1, "aynı anahtar için JWKS bir kez okunur");

  // Anahtar döndürme: yeni kid gelir, aralık dolmadıysa yeniden okunmaz.
  kume = [rsa.jwk, ec.jwk];
  assert.equal((await d.dogrula(await belirtec(ec))).durum, "gecersiz");
  assert.equal(sayac.n, 1, "aralık dolmadan yeniden okunmaz");
  saat += JWKS_YENIDEN_OKUMA;
  assert.equal((await d.dogrula(await belirtec(ec))).durum, "gecerli");
  assert.equal(sayac.n, 2);

  saat += JWKS_ONBELLEK;
  assert.equal((await d.dogrula(await belirtec(rsa))).durum, "gecerli");
  assert.equal(sayac.n, 3, "önbellek süresi dolunca yeniden okunur");
});

test("JWKS: ulaşılamayan uç belirteci geçersiz sayar, hata fırlatmaz", async () => {
  const getir = (async () => { throw new Error("ağ yok"); }) as typeof fetch;
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI });
  assert.deepEqual(await d.dogrula(await belirtec(rsa)), { durum: "gecersiz", neden: "anahtar" });
  const bes = (async () => new Response("x", { status: 500 })) as typeof fetch;
  assert.equal((await jwtDogrulayici(ayar(), { getir: bes, simdi: () => SIMDI }).dogrula(await belirtec(rsa))).durum, "gecersiz");
});

test("JWT: yalnız izinli algoritmalar; EC anahtarı RS256 belirtecini doğrulamaz", async () => {
  const { getir } = jwksUcu(() => [rsa.jwk, ec.jwk]);
  const yalnizEs = jwtDogrulayici(ayar({ OAUTH_ALGORITMALAR: "ES256" }), { getir, simdi: () => SIMDI });
  assert.deepEqual(await yalnizEs.dogrula(await belirtec(rsa)), { durum: "gecersiz", neden: "alg" });
  assert.equal((await yalnizEs.dogrula(await belirtec(ec))).durum, "gecerli");
  // RS256 başlıklı fakat EC anahtarının kid'ini gösteren belirteç: anahtar türü uymaz.
  assert.deepEqual(await jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI }).dogrula(await belirtec(rsa, {}, { kid: "ec-1" })), { durum: "gecersiz", neden: "anahtar" });
});

// ── İç gözlem bağdaştırıcısı ───────────────────────────────────────────────

test("iç gözlem: active, iss, aud, exp ve kapsam denetlenir; istek RFC 7662 biçimindedir", async () => {
  const cevaplar: Record<string, Record<string, unknown>> = {
    iyi: { active: true, iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read", exp: SIMDI + 60, sub: "k1" },
    pasif: { active: false },
    yabanci: { active: true, iss: "https://baska.ornek.test", aud: KAYNAK, scope: "sarmal:read" },
    audsuz: { active: true, iss: YAYINCI, scope: "sarmal:read" },
    eski: { active: true, iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read", exp: SIMDI - 120 },
    dar: { active: true, iss: YAYINCI, aud: KAYNAK, scope: "profil" },
  };
  const gorulen: string[] = [];
  const getir = (async (adres: string | URL | Request, secenek?: RequestInit) => {
    assert.equal(String(adres), IC_GOZLEM);
    assert.equal(secenek?.method, "POST");
    const h = secenek?.headers as Record<string, string>;
    assert.equal(h["Content-Type"], "application/x-www-form-urlencoded");
    gorulen.push(h.Authorization ?? "");
    const govde = new URLSearchParams(String(secenek?.body));
    assert.equal(govde.get("token_type_hint"), "access_token");
    const c = cevaplar[govde.get("token") ?? ""];
    return c ? new Response(JSON.stringify(c), { status: 200 }) : new Response("yok", { status: 404 });
  }) as typeof fetch;
  const d = icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM, OAUTH_IC_GOZLEM_ANAHTARI: "sunucu-anahtari" }), { getir, simdi: () => SIMDI });
  assert.deepEqual(await d.dogrula("iyi"), { durum: "gecerli", ozne: "k1" });
  assert.equal((await d.dogrula("pasif")).durum, "gecersiz");
  assert.equal((await d.dogrula("yabanci")).durum, "gecersiz");
  assert.equal((await d.dogrula("audsuz")).durum, "gecersiz");
  assert.equal((await d.dogrula("eski")).durum, "gecersiz");
  assert.equal((await d.dogrula("dar")).durum, "yetersiz-kapsam");
  assert.equal((await d.dogrula("bilinmeyen")).durum, "gecersiz");
  assert.equal((await d.dogrula("")).durum, "gecersiz");
  assert.ok(gorulen.every((g) => g === "Bearer sunucu-anahtari"));
});

test("iç gözlem: oturumlu kipte opak belirteçle uçtan uca", async () => {
  const getir = (async (_a: string | URL | Request, s?: RequestInit) => {
    const t = new URLSearchParams(String(s?.body)).get("token");
    return new Response(JSON.stringify(t === "opak-iyi"
      ? { active: true, iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read" }
      : { active: false }), { status: 200 });
  }) as typeof fetch;
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir, simdi: () => SIMDI } });
  const ortam = { ...OTURUM_ORTAMI, OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM, OAUTH_JWKS_ADRESI: undefined } as Ortam;
  assert.equal((await isle(istek("/mcp", { govde: INIT, yetki: "Bearer opak-iyi" }), ortam)).status, 200);
  assert.equal((await isle(istek("/mcp", { govde: INIT, yetki: "Bearer opak-kotu" }), ortam)).status, 401);
});

// ── Dış uca giden doğrulamanın sınırları ─────────────────────────────────

test("JWKS okunamazsa her istekte yeniden istenmez; eşzamanlı istekler tek okumayı paylaşır", async () => {
  let n = 0;
  let kapali = true;
  const getir = (async () => {
    n++;
    await new Promise((t) => setTimeout(t, 5));
    if (kapali) throw new Error("ulaşılamadı");
    return new Response(JSON.stringify({ keys: [rsa.jwk] }), { status: 200 });
  }) as typeof fetch;
  let saat = 0;
  const d = jwtDogrulayici(ayar(), { getir, simdi: () => SIMDI, saat: () => saat });
  const b = await belirtec(rsa);
  const ilk = await Promise.all([d.dogrula(b), d.dogrula(b), d.dogrula(b)]);
  assert.ok(ilk.every((s) => s.durum === "gecersiz"));
  assert.equal(n, 1, "eşzamanlı üç istek tek okuma yapar");
  for (let k = 0; k < 5; k++) { saat += 1_000; await d.dogrula(b); }
  assert.equal(n, 1, "başarısız okuma aralık dolmadan yinelenmez");
  kapali = false;
  saat += JWKS_YENIDEN_OKUMA;
  assert.equal((await d.dogrula(b)).durum, "gecerli");
  assert.equal(n, 2);
});

test("iç gözlem ucu ulaşılamazsa ya da 5xx dönerse bekleme süresince uca gidilmez", async () => {
  let n = 0;
  let durum = 503;
  const getir = (async () => { n++; return new Response("{}", { status: durum }); }) as typeof fetch;
  let saat = 0;
  const d = icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM }), { getir, simdi: () => SIMDI, saat: () => saat });
  assert.equal(d.disariGider, true);
  assert.equal((await d.dogrula("x")).durum, "gecersiz");
  for (let k = 0; k < 5; k++) { saat += 1_000; assert.equal((await d.dogrula("x")).durum, "gecersiz"); }
  assert.equal(n, 1, "bekleme süresince uca gidilmez");
  durum = 404;
  saat += IC_GOZLEM_BEKLEME;
  await d.dogrula("x");
  await d.dogrula("x");
  assert.equal(n, 3, "4xx beklemeye sokmaz: belirtecin kendisi reddedildi");
});

test("iç gözlemde sınırı aşan adres doğrulamaya sokulmaz: 429 dış uca istek attırmaz", async () => {
  let n = 0;
  const getir = (async (_a: string | URL | Request, s?: RequestInit) => {
    n++;
    const t = new URLSearchParams(String(s?.body)).get("token");
    return new Response(JSON.stringify(t === "opak-iyi" ? { active: true, iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read" } : { active: false }), { status: 200 });
  }) as typeof fetch;
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir, simdi: () => SIMDI } });
  const ortam = { ...OTURUM_ORTAMI, OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM, OAUTH_JWKS_ADRESI: undefined,
    HIZ_SINIRI: bellekHizSiniri(2), KURESEL_SINIR: bellekHizSiniri(1000) } as Ortam;
  const kotu = (): Request => istek("/mcp", { govde: INIT, yetki: "Bearer opak-kotu" });
  const kodlar: number[] = [];
  for (let k = 0; k < 6; k++) kodlar.push((await isle(kotu(), ortam)).status);
  assert.deepEqual(kodlar, [401, 401, 429, 429, 429, 429]);
  assert.equal(n, 3, "sınır aşıldıktan sonra uca istek gitmez");
  assert.equal((await isle(istek("/mcp", { govde: INIT, yetki: "Bearer opak-iyi" }), ortam)).status, 429, "engel süresince aynı adres doğrulanmaz");
  assert.equal(n, 3);
});

test("iç gözlemde genel kova ya da claude.ai kovası doluysa doğrulamaya sokulmaz: 429 dış uca istek attırmaz", async () => {
  for (const kova of ["genel", "claude.ai"] as const) {
    let n = 0;
    const getir = (async (_a: string | URL | Request, s?: RequestInit) => {
      n++;
      const t = new URLSearchParams(String(s?.body)).get("token");
      return new Response(JSON.stringify(t === "opak-iyi" ? { active: true, iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read" } : { active: false }), { status: 200 });
    }) as typeof fetch;
    const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir, simdi: () => SIMDI } });
    const ortam = { ...OTURUM_ORTAMI, OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM, OAUTH_JWKS_ADRESI: undefined,
      HIZ_SINIRI: bellekHizSiniri(1000), KURESEL_SINIR: bellekHizSiniri(kova === "genel" ? 2 : 1000),
      ...(kova === "claude.ai" ? { ANTHROPIC_SINIRI: bellekHizSiniri(2) } : {}) } as Ortam;
    // Her istek başka bir adresten: IP sayacı hiç dolmaz, yalnız kova dolar.
    const adres = (k: number): string => (kova === "genel" ? `203.0.113.${k + 1}` : `160.79.104.${k + 1}`);
    const kodlar: number[] = [];
    for (let k = 0; k < 6; k++) kodlar.push((await isle(istek("/mcp", { govde: INIT, yetki: "Bearer opak-kotu", ip: adres(k) }), ortam)).status);
    assert.deepEqual(kodlar, [401, 401, 429, 429, 429, 429], kova);
    assert.equal(n, 3, `${kova}: kova dolduktan sonra uca istek gitmez`);
    const iyi = await isle(istek("/mcp", { govde: INIT, yetki: "Bearer opak-iyi", ip: adres(9) }), ortam);
    assert.equal(iyi.status, 429, `${kova}: kova doluyken geçerli belirteç de doğrulanmaz (bilinen bedel)`);
    assert.equal(n, 3);
    if (kova === "claude.ai") {
      assert.equal((await isle(istek("/mcp", { govde: INIT, yetki: "Bearer opak-iyi", ip: "203.0.113.50" }), ortam)).status, 200,
        "claude.ai kovasının dolması öteki adresleri kapatmaz");
    }
  }
});

test("oturum önbelleği ortam nesnesinin kimliğine bağlı değildir: aynı değerli yeni ortam sayacı sıfırlamaz", async () => {
  const getir = jwksUcu(() => [rsa.jwk]);
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir: getir.getir, simdi: () => SIMDI } });
  const b = await belirtec(rsa, { sub: "zeynep" });
  const kodlar: number[] = [];
  for (let i = 0; i < 3; i++) {
    const ortam = { ...OTURUM_ORTAMI, OAUTH_KULLANICI_SINIRI: "2" } as Ortam;   // her istekte yeni nesne
    kodlar.push((await isle(istek("/mcp", { govde: INIT, yetki: `Bearer ${b}` }), ortam)).status);
  }
  assert.deepEqual(kodlar, [200, 200, 429]);
  assert.equal(getir.sayac.n, 1, "JWKS önbelleği de korunur");
  const baska = { ...OTURUM_ORTAMI, OAUTH_KULLANICI_SINIRI: "3" } as Ortam;
  assert.equal((await isle(istek("/mcp", { govde: INIT, yetki: `Bearer ${b}` }), baska)).status, 200, "değeri değişen ortam yeni ayarla kurulur");
});

test("kullanıcı sınırı: sub'suz belirteçte client_id sahibi belirler; yenilenen belirteç sayacı sıfırlamaz", async () => {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU, oturum: { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI } });
  const ortam = { ...OTURUM_ORTAMI, OAUTH_KULLANICI_SINIRI: "2" } as Ortam;
  const kos = async (govde: Record<string, unknown>): Promise<number> =>
    (await isle(istek("/mcp", { govde: INIT, yetki: `Bearer ${await belirtec(rsa, { sub: undefined, ...govde })}` }), ortam)).status;
  assert.deepEqual([await kos({ client_id: "istemci-a", jti: "1" }), await kos({ client_id: "istemci-a", jti: "2" }), await kos({ client_id: "istemci-a", jti: "3" })],
    [200, 200, 429]);
  assert.equal(await kos({ client_id: "istemci-b" }), 200, "başka istemci ayrı sayılır");
});

test("JWT: jku, x5u ve jwk başlıkları yok sayılır; anahtar yalnız ayardaki JWKS adresinden okunur", async () => {
  const adresler: string[] = [];
  const getir = (async (adres: string | URL | Request) => {
    adresler.push(String(adres));
    if (String(adres) !== JWKS) return new Response(JSON.stringify({ keys: [yabanci.jwk] }), { status: 200 });
    return new Response(JSON.stringify({ keys: [rsa.jwk] }), { status: 200 });
  }) as typeof fetch;
  const kos = sunucu(getir);
  const saldiri = { jku: "https://saldirgan.ornek.test/jwks.json", x5u: "https://saldirgan.ornek.test/sertifika.pem", jwk: yabanci.jwk };
  const sahte = await belirtec(yabanci, {}, saldiri);
  const r = await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${sahte}` }));
  assert.equal(r.status, 401, "saldırganın anahtarıyla imzalanmış belirteç geçmez");
  const gercek = await belirtec(rsa, {}, saldiri);
  assert.equal((await kos(istek("/mcp", { govde: INIT, yetki: `Bearer ${gercek}` }))).status, 200);
  assert.ok(adresler.length > 0 && adresler.every((a) => a === JWKS), adresler.join(", "));
});

// ── Öteki kipler değişmez ──────────────────────────────────────────────────

test("açık ve anahtarlı kip değişmez: hiçbir yanıt 401 değil, bilgi adresi 404", async () => {
  const isle = uzakIsleyici({ okuyucu, kanonKoku: MOTOR_KOKU });
  // OAuth ayarları tanımlı olsa bile oturumlu kip seçilmedikçe hiçbiri kullanılmaz.
  const ek = { OAUTH_YAYINCI: YAYINCI, OAUTH_KAYNAK: KAYNAK, OAUTH_JWKS_ADRESI: JWKS };
  const ortamlar: Ortam[] = [
    { ERISIM_KIPI: "acik", ...ek, HIZ_SINIRI: bellekHizSiniri(1000), KURESEL_SINIR: bellekHizSiniri(1000) },
    { ERISIM_KIPI: "anahtarli", ERISIM_ANAHTARI: "gizli", ...ek },
    { ERISIM_ANAHTARI: "gizli", ...ek },
  ];
  for (const ortam of ortamlar) {
    for (const yol of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
      assert.equal((await isle(istek(yol), ortam)).status, 404, `${ortam.ERISIM_KIPI} ${yol}`);
    }
    for (const yetki of [undefined, "Bearer yanlis"]) {
      const y = await isle(istek("/mcp", { govde: INIT, yetki }), ortam);
      assert.notEqual(y.status, 401, `${ortam.ERISIM_KIPI} ${yetki}`);
      assert.equal(y.headers.get("WWW-Authenticate"), null);
    }
  }
  const acik = await isle(istek("/mcp", { govde: INIT }), ortamlar[0]!);
  assert.equal(acik.status, 200, "açık kipte anahtarsız istek geçer");
});

test("JWT türü: yalnız ayardaki typ kabul edilir; typ'sız ve kimlik belirteci türü geçmez", async () => {
  const d = jwtDogrulayici(ayar(), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: "application/at+jwt" }))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: "JWT" }))).durum, "gecersiz");
  assert.equal((await d.dogrula(await belirtec(rsa, {}, { typ: undefined }))).durum, "gecersiz");
  const genis = jwtDogrulayici(ayar({ OAUTH_JWT_TURLERI: "at+jwt, JWT" }), { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await genis.dogrula(await belirtec(rsa, {}, { typ: "JWT" }))).durum, "gecerli");
  assert.equal((await genis.dogrula(await belirtec(rsa, {}, { typ: undefined }))).durum, "gecersiz", "typ'sız belirteç ayarla da açılmaz");
  assert.ok("hata" in oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_JWT_TURLERI: " , " }));
});

test("kapsam: OAUTH_KAPSAM'daki her kapsam ayrı istenir ve bilgi ile başlıkta ayrı yazılır", async () => {
  const a = ayar({ OAUTH_KAPSAM: "sarmal:read  sarmal:tools" });
  const d = jwtDogrulayici(a, { getir: jwksUcu(() => [rsa.jwk]).getir, simdi: () => SIMDI });
  assert.equal((await d.dogrula(await belirtec(rsa, { scope: "sarmal:tools sarmal:read" }))).durum, "gecerli");
  assert.equal((await d.dogrula(await belirtec(rsa, { scope: "sarmal:read" }))).durum, "yetersiz-kapsam");
  assert.deepEqual(kaynakBilgisi(a).scopes_supported, ["sarmal:read", "sarmal:tools"]);
  assert.match(yetkiBasligi(a), /scope="sarmal:read sarmal:tools"/);
  assert.ok("hata" in oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_KAPSAM: 'sarmal:read x"y' }), "başlığı bozacak kapsam reddedilir");
});

test("RFC 9728 §3.1: kaynağın sonundaki eğik çizgi bilgi yolunda korunur", () => {
  assert.equal(kaynakBilgisiAdresi({ kaynak: "https://x.ornek.test/mcp/" }), "https://x.ornek.test/.well-known/oauth-protected-resource/mcp/");
  assert.equal(kaynakBilgisiAdresi({ kaynak: "https://x.ornek.test/mcp" }), "https://x.ornek.test/.well-known/oauth-protected-resource/mcp");
});

test("iç gözlem: yalnız erişim belirteci türü geçer, yenileme belirteci geçmez", async () => {
  let tur: unknown;
  const getir = (async () => new Response(JSON.stringify({
    active: true, iss: YAYINCI, aud: KAYNAK, scope: "sarmal:read", exp: SIMDI + 600, ...(tur === undefined ? {} : { token_type: tur }),
  }), { status: 200 })) as typeof fetch;
  const d = icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM }), { getir, simdi: () => SIMDI });
  for (const [deger, beklenen] of [[undefined, "gecerli"], ["Bearer", "gecerli"], ["access_token", "gecerli"],
    ["refresh_token", "gecersiz"], ["DPoP", "gecersiz"], [1, "gecersiz"]] as const) {
    tur = deger;
    assert.equal((await d.dogrula("opak")).durum, beklenen, `token_type ${String(deger)}`);
  }
});

test("iç gözlem: aud'suz cevap yalnız OAUTH_IC_GOZLEM_AUD=varsa iken geçer; yanlış aud hiç geçmez", async () => {
  let cevap: Record<string, unknown> = { active: true, iss: YAYINCI, scope: "sarmal:read" };
  const getir = (async () => new Response(JSON.stringify(cevap), { status: 200 })) as typeof fetch;
  const kur = (ek: Record<string, string>) => icGozlemDogrulayici(ayar({ OAUTH_BICIM: "ic-gozlem", OAUTH_IC_GOZLEM_ADRESI: IC_GOZLEM, ...ek }), { getir, simdi: () => SIMDI });
  assert.equal((await kur({}).dogrula("opak")).durum, "gecersiz", "varsayılan zorunlu");
  assert.equal((await kur({ OAUTH_IC_GOZLEM_AUD: "varsa" }).dogrula("opak")).durum, "gecerli");
  cevap = { ...cevap, aud: "https://baska.ornek.test/mcp" };
  assert.equal((await kur({ OAUTH_IC_GOZLEM_AUD: "varsa" }).dogrula("opak")).durum, "gecersiz", "aud varsa bu kaynağı içermeli");
  assert.ok("hata" in oturumAyariCoz({ ...OTURUM_ORTAMI, OAUTH_IC_GOZLEM_AUD: "kapali" }));
});

test("yetki başlığı: hata parametresi yalnız verildiğinde yazılır", () => {
  const a = ayar({ OAUTH_KAPSAM: "sarmal:oku" });
  assert.equal(yetkiBasligi(a), `Bearer resource_metadata="${BILGI}", scope="sarmal:oku"`);
  assert.equal(yetkiBasligi(a, "invalid_token"), `Bearer error="invalid_token", resource_metadata="${BILGI}", scope="sarmal:oku"`);
});

// ── Araç etiketleri ────────────────────────────────────────────────────────

test("araçlar: uzak kipteki her araç title ve readOnlyHint taşır", async () => {
  const kos = sunucu(jwksUcu(() => [rsa.jwk]).getir);
  const y = await kos(istek("/mcp", { govde: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }), yetki: `Bearer ${await belirtec(rsa)}` }));
  assert.equal(y.status, 200);
  const { result } = await y.json() as { result: { tools: Array<{ name: string; title?: string; annotations?: { title?: string; readOnlyHint?: boolean } }> } };
  assert.ok(result.tools.length >= 10, `araç sayısı ${result.tools.length}`);
  for (const a of result.tools) {
    assert.ok(a.annotations?.title?.trim(), `${a.name}: annotations.title yok`);
    assert.equal(a.annotations?.readOnlyHint, true, `${a.name}: uzak kip salt okunurdur`);
  }
});
