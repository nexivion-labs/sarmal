// ═══════════════════════════════════════════════════════════════════════════
// uzak/dogrulayici.ts — uzak MCP sunucusunda erişim belirtecini doğrulayan arayüz
//
//   v1: `Authorization: Bearer <anahtar>` başlığı, tek bir statik anahtarla
//   (ERISIM_ANAHTARI sırrı). Sonraki aşamada kullanıcı başına anahtarı ayrı bir
//   hizmet doğrular; sunucu ona RFC 7662 belirteç iç gözlemiyle sorar. Adres
//   koda yazılmaz, DOGRULAMA_ADRESI ayarıyla verilir.
//
//   Hiçbir yol 401 dönmez: Claude 401 görünce OAuth akışını başlatır ve bu
//   sunucu bir yetkilendirme sunucusu değildir. Eksik ya da yanlış anahtar 403 alır.
// ═══════════════════════════════════════════════════════════════════════════

export interface Dogrulayici {
  /** Belirteç geçerli mi? Hata fırlatmaz; ulaşılamayan dış uç "geçersiz" sayılır. */
  dogrula(belirtec: string): Promise<boolean>;
  /** Her doğrulama dışarıya istek atıyorsa true; işleyici sınırı aşmış adresi o zaman doğrulamaya sokmaz. */
  readonly disariGider?: boolean;
}

/** Sunucunun doğrulama için okuduğu sırlar ve ayarlar. */
export interface DogrulamaOrtami {
  /** v1 statik anahtar (sır). */
  readonly ERISIM_ANAHTARI?: string;
  /** Kullanıcı anahtarını doğrulayan dış uç (RFC 7662). Verilirse statik anahtarın yerine geçer. */
  readonly DOGRULAMA_ADRESI?: string;
  /** Dış uca sunucunun kendini tanıttığı anahtar (sır, isteğe bağlı). */
  readonly DOGRULAMA_ANAHTARI?: string;
  /** Dış ucun cevabında aranan kapsam; verilmezse "sarmal:read". */
  readonly DOGRULAMA_KAPSAMI?: string;
}

/** Uzunluğu sızdırmayan sabit süreli karşılaştırma. */
export function esitMi(a: string, b: string): boolean {
  let fark = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) fark |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return fark === 0;
}

/** `Authorization: Bearer <belirteç>` başlığındaki belirteç; yoksa boş. Adreste anahtar kabul edilmez. */
export function belirtecAl(yetki: string | null | undefined): string {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(yetki ?? "");
  return m ? m[1]! : "";
}

/** Metnin SHA-256 özeti (onaltılık, her zaman 64 karakter). */
async function ozet(metin: string): Promise<string> {
  const bayt = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(metin)));
  let hex = "";
  for (const x of bayt) hex += x.toString(16).padStart(2, "0");
  return hex;
}

/**
 * Sabit anahtarla doğrulama. Karşılaştırma iki tarafın SHA-256 özeti üzerinde
 * yapılır: özetlerin boyu sabit olduğu için süre anahtarın uzunluğunu da sızdırmaz.
 */
export function statikDogrulayici(anahtar: string): Dogrulayici {
  const beklenen = ozet(anahtar);
  return { dogrula: async (b) => b !== "" && esitMi(await ozet(b), await beklenen) };
}

/**
 * RFC 7662 iç gözlem: `token=<belirteç>` gönderilir, cevap `{ active: true }`
 * ve (varsa) `scope` içinde beklenen kapsam taşımalıdır. Yalnız https adres kabul edilir.
 */
export function disDogrulayici(adres: string, ayar: { istemciAnahtari?: string; kapsam?: string; getir?: typeof fetch } = {}): Dogrulayici {
  const url = new URL(adres);
  if (url.protocol !== "https:") throw new Error("✖ DOGRULAMA_ADRESI https olmalıdır.");
  const getir = ayar.getir ?? fetch;
  const kapsam = ayar.kapsam ?? "sarmal:read";
  return {
    disariGider: true,
    dogrula: async (b) => {
      if (!b) return false;
      try {
        const cevap = await getir(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            ...(ayar.istemciAnahtari ? { Authorization: `Bearer ${ayar.istemciAnahtari}` } : {}),
          },
          body: new URLSearchParams({ token: b }).toString(),
          redirect: "error",
          signal: AbortSignal.timeout(5_000),
        });
        if (!cevap.ok) return false;
        const j = (await cevap.json()) as { active?: unknown; scope?: unknown };
        if (j.active !== true) return false;
        return typeof j.scope !== "string" || j.scope.split(/\s+/).includes(kapsam);
      } catch {
        return false;
      }
    },
  };
}

/** Ortama göre doğrulayıcı; hiçbiri ayarlı değilse undefined (sunucu 503 döner). */
export function dogrulayiciKur(ortam: DogrulamaOrtami): Dogrulayici | undefined {
  if (ortam.DOGRULAMA_ADRESI) {
    return disDogrulayici(ortam.DOGRULAMA_ADRESI, { istemciAnahtari: ortam.DOGRULAMA_ANAHTARI, kapsam: ortam.DOGRULAMA_KAPSAMI });
  }
  if (ortam.ERISIM_ANAHTARI) return statikDogrulayici(ortam.ERISIM_ANAHTARI);
  return undefined;
}
