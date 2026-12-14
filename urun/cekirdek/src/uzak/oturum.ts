// ═══════════════════════════════════════════════════════════════════════════
// uzak/oturum.ts — uzak MCP sunucusunun oturumlu kipi (OAuth 2.0 kaynak sunucusu)
//
//   Sarmal bu kipte YALNIZ KAYNAK SUNUCUSUDUR: belirteç vermez, giriş sayfası
//   sunmaz. Belirteci ayrı bir yetkilendirme sunucusu verir; Sarmal onu
//   doğrular ve korunan kaynak bilgisini (RFC 9728) yayımlar. Böylece Claude
//   bağlayıcıyı eklerken 401 yanıtındaki adresten bilgiyi okur ve kullanıcıyı
//   doğru yetkilendirme sunucusuna yollar.
//
//   Bütün adresler ayardır, koda yazılmaz (wrangler.jsonc vars ya da Node
//   ortamı). Belirteç biçimi de ayardır ve iki bağdaştırıcı vardır:
//
//     OAUTH_BICIM=jwt        → erişim belirteci JWT'dir (RFC 9068). İmza,
//                              OAUTH_JWKS_ADRESI'nden alınan anahtarla
//                              doğrulanır; iss, aud, exp, nbf ve kapsam denetlenir.
//     OAUTH_BICIM=ic-gozlem  → belirteç opaktır (ör. önekli bir hesap anahtarı).
//                              OAUTH_IC_GOZLEM_ADRESI'ne RFC 7662 iç gözlemiyle
//                              sorulur; cevaptaki active, iss, aud, exp ve kapsam
//                              aynı kurallarla denetlenir.
//
//   Bu modül çalışma zamanında bağımlılık taşımaz (STR-3): imza doğrulaması
//   Web Crypto ile yapılır; Workers'ta ve Node 22'de aynı koddur.
//
//   Açık ve anahtarlı kipler bu modülü hiç kullanmaz; onlarda hiçbir yanıt 401
//   değildir ve /.well-known adresleri 404 kalır (isleyici.ts).
// ═══════════════════════════════════════════════════════════════════════════

/** Oturumlu kipin ortamdan okuduğu ayarlar; hepsi metindir (Workers vars). */
export interface OturumOrtami {
  /** Yetkilendirme sunucusunun kimliği (iss). https olmalı. */
  readonly OAUTH_YAYINCI?: string;
  /** Bu sunucunun kaynak kimliği; belirtecin aud alanında aranır. https olmalı, ör. https://<alan>/mcp. */
  readonly OAUTH_KAYNAK?: string;
  /** Okuma için istenen kapsam; boşlukla ayrılmış birden çok kapsamın hepsi istenir. Verilmezse "sarmal:read". */
  readonly OAUTH_KAPSAM?: string;
  /** "jwt" (varsayılan) ya da "ic-gozlem". */
  readonly OAUTH_BICIM?: string;
  /** jwt biçiminde imza anahtarlarının adresi (JWKS, RFC 7517). https olmalı. */
  readonly OAUTH_JWKS_ADRESI?: string;
  /** jwt biçiminde kabul edilen imza algoritmaları, virgülle; verilmezse "RS256,ES256". */
  readonly OAUTH_ALGORITMALAR?: string;
  /**
   * jwt biçiminde kabul edilen başlık türleri (typ), virgülle; verilmezse
   * "at+jwt" (RFC 9068 §4). Erişim belirtecini "JWT" türüyle veren bir
   * yetkilendirme sunucusu için "at+jwt,JWT" yazılır. typ'sız belirteç hiçbir
   * zaman kabul edilmez.
   */
  readonly OAUTH_JWT_TURLERI?: string;
  /** ic-gozlem biçiminde iç gözlem ucu (RFC 7662). https olmalı. */
  readonly OAUTH_IC_GOZLEM_ADRESI?: string;
  /**
   * ic-gozlem cevabında aud: "zorunlu" (varsayılan) ya da "varsa". Birçok
   * yetkilendirme sunucusu iç gözlem cevabına aud koymaz (RFC 7662'de isteğe
   * bağlıdır); "varsa" yazılınca aud'suz cevap kabul edilir, aud varsa yine bu
   * kaynağı içermelidir. jwt biçiminde aud her zaman zorunludur.
   */
  readonly OAUTH_IC_GOZLEM_AUD?: string;
  /**
   * Geçerli belirteç sahibi (iss + sub) başına dakikada en çok istek; verilmezse
   * 60, "0" sınırı kapatır. Sayaç yalıtım içidir, bu yüzden yaklaşıktır.
   */
  readonly OAUTH_KULLANICI_SINIRI?: string;
  /** ic-gozlem ucuna sunucunun kendini tanıttığı anahtar (sır, isteğe bağlı). */
  readonly OAUTH_IC_GOZLEM_ANAHTARI?: string;
}

/**
 * Geçerli belirteç sahibi başına dakikadaki varsayılan sınır. claude.ai'de bir
 * sohbet adımı birkaç aracı art arda çağırır (genelde 3–10); 60 yoğun
 * etkileşimli kullanımın üstünde kalır, sızan ya da kötüye kullanılan tek bir
 * belirtecin worker'ı tek başına doldurmasını keser.
 */
export const KULLANICI_SINIRI = 60;

/** Ortamdan çözülmüş, denetlenmiş ayar. */
export interface OturumAyari {
  readonly yayinci: string;
  readonly kaynak: string;
  /** İstenen kapsamlar boşlukla birleşik (başlıkta böyle yazılır). */
  readonly kapsam: string;
  /** İstenen kapsamların her biri; belirteç hepsini taşımalıdır. */
  readonly kapsamlar: readonly string[];
  /** Kabul edilen typ değerleri, küçük harfle ve "application/" öneki olmadan. */
  readonly jwtTurleri: readonly string[];
  readonly bicim: "jwt" | "ic-gozlem";
  readonly jwksAdresi?: string;
  readonly algoritmalar: readonly Algoritma[];
  readonly icGozlemAdresi?: string;
  readonly icGozlemAnahtari?: string;
  /** İç gözlem cevabında aud yoksa kabul edilir mi. */
  readonly icGozlemAudIstegeBagli: boolean;
  /** Belirteç sahibi başına dakikadaki en çok istek; 0 kapalı. */
  readonly kullaniciSiniri: number;
}

/** Doğrulamanın sonucu. Neden yalnız günlük ve sınama içindir; istemciye ayrıntı dönmez. */
export type OturumSonucu =
  | { readonly durum: "gecerli"; readonly ozne?: string; readonly istemci?: string }
  | { readonly durum: "gecersiz"; readonly neden: string }
  | { readonly durum: "yetersiz-kapsam" };

/** Belirteç biçiminden bağımsız doğrulayıcı. Hata fırlatmaz. */
export interface OturumDogrulayici {
  dogrula(belirtec: string): Promise<OturumSonucu>;
  /** Her doğrulama dışarıya istek atıyorsa (iç gözlem) true; işleyici sınırı aşmış adresi o zaman doğrulamaya sokmaz. */
  readonly disariGider?: boolean;
}

export type Algoritma = "RS256" | "ES256";
const DESTEKLENEN: readonly Algoritma[] = ["RS256", "ES256"];
/** Saat kayması payı, saniye. */
export const SAAT_PAYI = 60;
/** JWKS önbellek süresi ve bilinmeyen anahtarda yeniden okuma aralığı, milisaniye. */
export const JWKS_ONBELLEK = 10 * 60_000;
export const JWKS_YENIDEN_OKUMA = 60_000;
/** İç gözlem ucu ulaşılamadığında ya da 5xx döndüğünde uca yeniden gidilmeden önce beklenen süre (ms). */
export const IC_GOZLEM_BEKLEME = 10_000;

const httpsMi = (adres: string): boolean => {
  try { return new URL(adres).protocol === "https:"; } catch { return false; }
};

/**
 * Ortamdan oturum ayarını çözer. Eksik ya da hatalı ayar sessizce geçilmez:
 * dönüş `{ hata }` olur; sunucu genel bir 503 döner ve neyin eksik olduğunu
 * yalnız günlüğe yazar.
 */
export function oturumAyariCoz(ortam: OturumOrtami): OturumAyari | { hata: string } {
  const eksik: string[] = [];
  const yayinci = ortam.OAUTH_YAYINCI?.trim() ?? "";
  const kaynak = ortam.OAUTH_KAYNAK?.trim() ?? "";
  if (!httpsMi(yayinci)) eksik.push("OAUTH_YAYINCI (https)");
  if (!httpsMi(kaynak)) eksik.push("OAUTH_KAYNAK (https)");
  const bicimHam = (ortam.OAUTH_BICIM ?? "jwt").trim();
  if (bicimHam !== "jwt" && bicimHam !== "ic-gozlem") eksik.push("OAUTH_BICIM (jwt ya da ic-gozlem)");
  const bicim = bicimHam === "ic-gozlem" ? "ic-gozlem" : "jwt";
  const jwksAdresi = ortam.OAUTH_JWKS_ADRESI?.trim();
  const icGozlemAdresi = ortam.OAUTH_IC_GOZLEM_ADRESI?.trim();
  if (bicim === "jwt" && !httpsMi(jwksAdresi ?? "")) eksik.push("OAUTH_JWKS_ADRESI (https)");
  if (bicim === "ic-gozlem" && !httpsMi(icGozlemAdresi ?? "")) eksik.push("OAUTH_IC_GOZLEM_ADRESI (https)");
  const algoritmalar = (ortam.OAUTH_ALGORITMALAR ?? "RS256,ES256").split(",").map((a) => a.trim()).filter(Boolean);
  const bilinmeyen = algoritmalar.filter((a) => !DESTEKLENEN.includes(a as Algoritma));
  if (bilinmeyen.length || !algoritmalar.length) eksik.push(`OAUTH_ALGORITMALAR (yalnız ${DESTEKLENEN.join(", ")})`);
  const jwtTurleri = (ortam.OAUTH_JWT_TURLERI ?? "at+jwt").split(",").map(turYalin).filter(Boolean);
  if (!jwtTurleri.length || jwtTurleri.some((t) => !/^[a-z0-9.+-]+$/.test(t))) eksik.push("OAUTH_JWT_TURLERI (ör. at+jwt)");
  const kapsamlar = (ortam.OAUTH_KAPSAM?.trim() || "sarmal:read").split(/\s+/).filter(Boolean);
  if (kapsamlar.some((k) => /["\\]/.test(k))) eksik.push("OAUTH_KAPSAM (tırnak ve ters eğik çizgi içeremez)");
  const audHam = (ortam.OAUTH_IC_GOZLEM_AUD ?? "zorunlu").trim();
  if (audHam !== "zorunlu" && audHam !== "varsa") eksik.push("OAUTH_IC_GOZLEM_AUD (zorunlu ya da varsa)");
  const sinirHam = (ortam.OAUTH_KULLANICI_SINIRI ?? "").trim() || String(KULLANICI_SINIRI);
  const kullaniciSiniri = /^\d{1,5}$/.test(sinirHam) ? Number(sinirHam) : NaN;
  if (!Number.isInteger(kullaniciSiniri)) eksik.push("OAUTH_KULLANICI_SINIRI (0 ile 99999 arası tam sayı)");
  if (eksik.length) return { hata: `Oturumlu kip ayarlanmadı: ${eksik.join(", ")} gerekli.` };
  return {
    yayinci, kaynak,
    kapsam: kapsamlar.join(" "), kapsamlar, jwtTurleri,
    bicim, jwksAdresi, icGozlemAdresi,
    icGozlemAnahtari: ortam.OAUTH_IC_GOZLEM_ANAHTARI || undefined,
    icGozlemAudIstegeBagli: audHam === "varsa",
    kullaniciSiniri,
    algoritmalar: algoritmalar as Algoritma[],
  };
}

/** typ değerini karşılaştırma için yalınlaştırır (RFC 7515 §4.1.9: "application/" öneki atlanabilir). */
function turYalin(t: string): string {
  return t.trim().toLowerCase().replace(/^application\//, "");
}

/**
 * RFC 9728 korunan kaynak bilgisinin adresi. Kaynak `https://x/mcp` ise bilgi
 * `https://x/.well-known/oauth-protected-resource/mcp` adresindedir. §3.1
 * yalnız konaktan sonraki tek eğik çizginin silinmesini ister; yolun sonundaki
 * eğik çizgi korunur (`https://x/mcp/` → `.../oauth-protected-resource/mcp/`).
 */
export function kaynakBilgisiAdresi(ayar: Pick<OturumAyari, "kaynak">): string {
  const u = new URL(ayar.kaynak);
  const yol = u.pathname === "/" ? "" : u.pathname;
  return `${u.origin}/.well-known/oauth-protected-resource${yol}`;
}

/** Sunucunun yanıtlayacağı bilgi yolları: RFC 9728 yolu ve kök yolu. */
export function kaynakBilgisiYollari(ayar: Pick<OturumAyari, "kaynak">): ReadonlySet<string> {
  return new Set([new URL(kaynakBilgisiAdresi(ayar)).pathname, "/.well-known/oauth-protected-resource"]);
}

/** RFC 9728 korunan kaynak bilgisi. */
export function kaynakBilgisi(ayar: OturumAyari): Record<string, unknown> {
  return {
    resource: ayar.kaynak,
    authorization_servers: [ayar.yayinci],
    scopes_supported: [...ayar.kapsamlar],
    bearer_methods_supported: ["header"],
    resource_name: "Sarmal",
  };
}

/** 401 ve 403 yanıtlarının `WWW-Authenticate` başlığı (RFC 6750 · RFC 9728 §5.1). */
export function yetkiBasligi(ayar: OturumAyari, hata?: "invalid_token" | "insufficient_scope"): string {
  const parca = [`resource_metadata="${kaynakBilgisiAdresi(ayar)}"`, `scope="${ayar.kapsam}"`];
  if (hata) parca.unshift(`error="${hata}"`);
  return `Bearer ${parca.join(", ")}`;
}

// ── Ortak iddia denetimi ───────────────────────────────────────────────────

interface Iddialar {
  iss?: unknown; aud?: unknown; exp?: unknown; nbf?: unknown; sub?: unknown;
  scope?: unknown; scp?: unknown; active?: unknown; token_type?: unknown; client_id?: unknown;
}

/** Kapsamlar: `scope` boşlukla ayrılmış metin (RFC 9068/7662) ya da `scp` dizisi. */
function kapsamlar(i: Iddialar): string[] {
  if (typeof i.scope === "string") return i.scope.split(/\s+/).filter(Boolean);
  if (Array.isArray(i.scp)) return i.scp.filter((s): s is string => typeof s === "string");
  return [];
}

/**
 * iss, aud, exp, nbf ve kapsam denetimi; iki bağdaştırıcı aynı kuralı kullanır.
 * `zorunluExp`: JWT'de exp şarttır; iç gözlemde yetkilendirme sunucusu zaten
 * active alanıyla karar verdiği için exp varsa denetlenir.
 */
function iddiaDenetle(i: Iddialar, ayar: OturumAyari, simdi: number, zorunluExp: boolean, audIstegeBagli = false): OturumSonucu {
  if (i.iss !== ayar.yayinci) return { durum: "gecersiz", neden: "iss" };
  const aud = typeof i.aud === "string" ? [i.aud] : Array.isArray(i.aud) ? i.aud : [];
  if (!(audIstegeBagli && i.aud === undefined) && !aud.includes(ayar.kaynak)) return { durum: "gecersiz", neden: "aud" };
  if (typeof i.exp === "number") {
    if (i.exp + SAAT_PAYI <= simdi) return { durum: "gecersiz", neden: "exp" };
  } else if (zorunluExp) return { durum: "gecersiz", neden: "exp" };
  if (typeof i.nbf === "number" && i.nbf - SAAT_PAYI > simdi) return { durum: "gecersiz", neden: "nbf" };
  const tasinan = kapsamlar(i);
  if (!ayar.kapsamlar.every((k) => tasinan.includes(k))) return { durum: "yetersiz-kapsam" };
  return {
    durum: "gecerli",
    ozne: typeof i.sub === "string" ? i.sub : undefined,
    ...(typeof i.client_id === "string" ? { istemci: i.client_id } : {}),
  };
}

// ── JWT bağdaştırıcısı ─────────────────────────────────────────────────────

const metinCoz = new TextDecoder();

function base64urlBayt(parca: string): Uint8Array<ArrayBuffer> | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(parca)) return undefined;
  const b64 = parca.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (parca.length % 4)) % 4);
  try {
    const ikili = atob(b64);
    const bayt = new Uint8Array(ikili.length);
    for (let k = 0; k < ikili.length; k++) bayt[k] = ikili.charCodeAt(k);
    return bayt;
  } catch {
    return undefined;
  }
}

function jsonParca(parca: string): Record<string, unknown> | undefined {
  const bayt = base64urlBayt(parca);
  if (!bayt) return undefined;
  try {
    const j = JSON.parse(metinCoz.decode(bayt)) as unknown;
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

interface Jwk { kty?: string; kid?: string; alg?: string; use?: string; crv?: string; n?: string; e?: string; x?: string; y?: string }

const IMPORT: Record<Algoritma, { ice: RsaHashedImportParams | EcKeyImportParams; dogrula: AlgorithmIdentifier | EcdsaParams; kty: string }> = {
  RS256: { ice: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, dogrula: { name: "RSASSA-PKCS1-v1_5" }, kty: "RSA" },
  ES256: { ice: { name: "ECDSA", namedCurve: "P-256" }, dogrula: { name: "ECDSA", hash: "SHA-256" }, kty: "EC" },
};

/** Anahtarın bu algoritmaya uyup uymadığı: tür, eğri ve (varsa) alg ile use. */
function anahtarUyar(k: Jwk, alg: Algoritma): boolean {
  if (k.kty !== IMPORT[alg].kty) return false;
  if (alg === "ES256" && k.crv !== "P-256") return false;
  if (k.alg !== undefined && k.alg !== alg) return false;
  if (k.use !== undefined && k.use !== "sig") return false;
  return true;
}

export interface DogrulayiciSecenek {
  /** Sınamalar sahte getirici verir; verilmezse küresel fetch. */
  readonly getir?: typeof fetch;
  /** Saniye cinsinden şimdi; sınamalar enjekte eder. */
  readonly simdi?: () => number;
  /** Milisaniye cinsinden saat (önbellek için); sınamalar enjekte eder. */
  readonly saat?: () => number;
}

/**
 * JWT erişim belirteci doğrulayıcısı. JWKS bellekte JWKS_ONBELLEK süresince
 * tutulur; bilinmeyen bir `kid` gelirse en çok JWKS_YENIDEN_OKUMA aralıkla
 * yeniden okunur (anahtar döndürme). "none" ve simetrik algoritmalar reddedilir.
 */
export function jwtDogrulayici(ayar: OturumAyari, secenek: DogrulayiciSecenek = {}): OturumDogrulayici {
  const getir = secenek.getir ?? fetch;
  const simdi = secenek.simdi ?? (() => Math.floor(Date.now() / 1000));
  const saat = secenek.saat ?? Date.now;
  let anahtarlar: Jwk[] | undefined;
  let okundu = -Infinity;
  const ithal = new Map<string, Promise<CryptoKey | undefined>>();
  let okuma: Promise<void> | undefined;

  // Aynı anda gelen istekler tek okumayı paylaşır; okuma bitmeden ikincisi başlamaz.
  const jwksOku = (): Promise<void> => (okuma ??= jwksGetir().finally(() => { okuma = undefined; }));
  const jwksGetir = async (): Promise<void> => {
    okundu = saat();
    try {
      const cevap = await getir(ayar.jwksAdresi!, {
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
      if (!cevap.ok) return;
      const j = (await cevap.json()) as { keys?: unknown };
      if (Array.isArray(j.keys)) {
        anahtarlar = j.keys.filter((k): k is Jwk => !!k && typeof k === "object");
        ithal.clear();
      }
    } catch {
      // Ulaşılamayan JWKS: eldeki anahtarlar (varsa) kullanılmaya devam eder.
    }
  };

  const adaylar = (alg: Algoritma, kid: string | undefined): Jwk[] =>
    (anahtarlar ?? []).filter((k) => anahtarUyar(k, alg) && (kid === undefined || k.kid === kid));

  const anahtarIthal = (k: Jwk, alg: Algoritma): Promise<CryptoKey | undefined> => {
    const imza = `${alg}|${k.kid ?? ""}|${k.n ?? ""}|${k.x ?? ""}|${k.y ?? ""}`;
    let s = ithal.get(imza);
    if (!s) {
      const jwk: JsonWebKey = alg === "RS256"
        ? { kty: "RSA", n: k.n, e: k.e }
        : { kty: "EC", crv: "P-256", x: k.x, y: k.y };
      s = crypto.subtle.importKey("jwk", jwk, IMPORT[alg].ice, false, ["verify"]).catch(() => undefined);
      ithal.set(imza, s);
    }
    return s;
  };

  return {
    async dogrula(belirtec) {
      const parcalar = belirtec.split(".");
      if (parcalar.length !== 3) return { durum: "gecersiz", neden: "biçim" };
      const [ham0, ham1, ham2] = parcalar as [string, string, string];
      const baslik = jsonParca(ham0);
      const govde = jsonParca(ham1);
      const imza = base64urlBayt(ham2);
      if (!baslik || !govde || !imza) return { durum: "gecersiz", neden: "biçim" };
      const alg = baslik.alg;
      if (typeof alg !== "string" || !ayar.algoritmalar.includes(alg as Algoritma)) return { durum: "gecersiz", neden: "alg" };
      if (baslik.crit !== undefined) return { durum: "gecersiz", neden: "crit" };
      // RFC 9068 §4: erişim belirteci at+jwt türünü taşır; kimlik belirteci
      // (typ JWT ya da typ'sız) erişim belirteci yerine geçmesin.
      if (typeof baslik.typ !== "string" || !ayar.jwtTurleri.includes(turYalin(baslik.typ))) return { durum: "gecersiz", neden: "typ" };
      const kid = typeof baslik.kid === "string" ? baslik.kid : undefined;

      // Okunamayan JWKS her istekte yeniden istenmez: anahtar yokken de okuma en çok
      // JWKS_YENIDEN_OKUMA aralıkla denenir (olumsuz önbellek).
      const gecen = saat() - okundu;
      if (anahtarlar ? gecen >= JWKS_ONBELLEK : gecen >= JWKS_YENIDEN_OKUMA) await jwksOku();
      else if (okuma) await okuma;
      let liste = adaylar(alg as Algoritma, kid);
      if (!liste.length && saat() - okundu >= JWKS_YENIDEN_OKUMA) {
        await jwksOku();
        liste = adaylar(alg as Algoritma, kid);
      }
      if (!liste.length) return { durum: "gecersiz", neden: "anahtar" };

      const veri = new TextEncoder().encode(`${ham0}.${ham1}`);
      let imzaDogru = false;
      for (const k of liste) {
        const anahtar = await anahtarIthal(k, alg as Algoritma);
        if (!anahtar) continue;
        try {
          if (await crypto.subtle.verify(IMPORT[alg as Algoritma].dogrula, anahtar, imza, veri)) { imzaDogru = true; break; }
        } catch {
          // Bozuk imza uzunluğu vb.: bu anahtarla geçersiz.
        }
      }
      if (!imzaDogru) return { durum: "gecersiz", neden: "imza" };
      return iddiaDenetle(govde, ayar, simdi(), true);
    },
  };
}

// ── İç gözlem bağdaştırıcısı (RFC 7662) ────────────────────────────────────

/** İç gözlem cevabında erişim belirtecini anlatan token_type değerleri (RFC 6749 §7.1, RFC 8693 §3). */
const ERISIM_TURLERI = new Set(["bearer", "access_token", "urn:ietf:params:oauth:token-type:access_token"]);

/**
 * Opak belirteç doğrulayıcısı. Yetkilendirme sunucusu `active: true` dönmeli;
 * cevaptaki iss, aud ve kapsam JWT ile aynı kurallarla denetlenir. Ulaşılamayan
 * uç "geçersiz" sayılır.
 */
export function icGozlemDogrulayici(ayar: OturumAyari, secenek: DogrulayiciSecenek = {}): OturumDogrulayici {
  const getir = secenek.getir ?? fetch;
  const simdi = secenek.simdi ?? (() => Math.floor(Date.now() / 1000));
  const saat = secenek.saat ?? Date.now;
  // Uç ulaşılamadıysa ya da 5xx döndüyse IC_GOZLEM_BEKLEME boyunca uca gidilmez;
  // belirteç bu sürede geçersiz sayılır (kapı kapalı kalır).
  let bekleBitis = -Infinity;
  return {
    disariGider: true,
    async dogrula(belirtec) {
      if (!belirtec) return { durum: "gecersiz", neden: "boş" };
      if (saat() < bekleBitis) return { durum: "gecersiz", neden: "iç gözlem bekleniyor" };
      try {
        const cevap = await getir(ayar.icGozlemAdresi!, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            ...(ayar.icGozlemAnahtari ? { Authorization: `Bearer ${ayar.icGozlemAnahtari}` } : {}),
          },
          body: new URLSearchParams({ token: belirtec, token_type_hint: "access_token" }).toString(),
          redirect: "error",
          signal: AbortSignal.timeout(5_000),
        });
        if (!cevap.ok) {
          if (cevap.status >= 500) bekleBitis = saat() + IC_GOZLEM_BEKLEME;
          return { durum: "gecersiz", neden: `iç gözlem ${cevap.status}` };
        }
        const j = (await cevap.json()) as Iddialar;
        if (j.active !== true) return { durum: "gecersiz", neden: "active" };
        // Yenileme belirteci ya da başka tür erişim belirteci yerine geçmesin.
        if (j.token_type !== undefined && !(typeof j.token_type === "string" && ERISIM_TURLERI.has(j.token_type.toLowerCase()))) {
          return { durum: "gecersiz", neden: "token_type" };
        }
        return iddiaDenetle(j, ayar, simdi(), false, ayar.icGozlemAudIstegeBagli);
      } catch {
        bekleBitis = saat() + IC_GOZLEM_BEKLEME;
        return { durum: "gecersiz", neden: "iç gözlem ulaşılamadı" };
      }
    },
  };
}

/** Ayardaki biçime göre bağdaştırıcı. */
export function oturumDogrulayiciKur(ayar: OturumAyari, secenek: DogrulayiciSecenek = {}): OturumDogrulayici {
  return ayar.bicim === "ic-gozlem" ? icGozlemDogrulayici(ayar, secenek) : jwtDogrulayici(ayar, secenek);
}
