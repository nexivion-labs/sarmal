// ═══════════════════════════════════════════════════════════════════════════
// uzak/isleyici.ts — Sarmal MCP sunucusunun uzak yüzü (platformdan bağımsız çekirdek)
//
//   Yerel sunucu (src/mcp.ts) stdio üzerinden konuşur ve diskteki çalışma
//   alanını okur. Bu işleyici aynı araçları HTTP üzerinden sunar (MCP
//   "Streamable HTTP" taşıması, durumsuz JSON yanıt kipi):
//
//     POST /mcp  (Authorization: Bearer <anahtar>) → JSON-RPC isteği (tek ya da toplu)
//     GET  /mcp                                     → 405 (sunucu akış açmaz)
//
//   Depoya bağlı araçlar (gezin · etki · sef · graf · karne · iskelet · bul ·
//   denetle { yol }) ön-hesaplı indeksten cevap verir (indeks.ts); depoya
//   bakmayan araçlar motorla canlı koşar. Uzak kip SALT OKUNURDUR: dosya
//   yazan ve alt süreç açan araçlar sunulmaz. Sunucu çalışırken GitHub'a
//   gitmez ve GitHub anahtarı taşımaz.
//
//   Kimlik üç kiptir (ERISIM_KIPI ayarı):
//     acik      → anahtarsız istek kabul edilir, IP başına hız sınırıyla (429);
//                 anahtar gönderen istek doğrulanır ve hız sınırına takılmaz;
//     anahtarli → (varsayılan) her istek geçerli anahtar ister;
//     oturumlu  → OAuth 2.0 kaynak sunucusu (oturum.ts): geçerli belirteç
//                 taşımayan istek 401 ve korunan kaynak bilgisinin adresini alır.
//   İlk iki kipte yanlış anahtar 403 alır, hiçbir yanıt 401 değildir ve
//   /.well-known/oauth-protected-resource yayımlanmaz; böylece Claude bağlayıcıyı
//   eklerken OAuth akışına girmez. Doğrulama: dogrulayici.ts. Yalnız oturumlu
//   kip 401 döner ve bilgi adresini yayımlar.
//
//   İki kabuk işleyiciyi sarar: worker.ts (Cloudflare Workers) ve sunucu.ts (Node).
// ═══════════════════════════════════════════════════════════════════════════

import type { Cevap, Istek } from "../mcp.ts";
import { belirtecAl, dogrulayiciKur, type DogrulamaOrtami } from "./dogrulayici.ts";
import {
  kaynakBilgisi, kaynakBilgisiYollari, oturumAyariCoz, oturumDogrulayiciKur, yetkiBasligi,
  type DogrulayiciSecenek, type OturumAyari, type OturumDogrulayici, type OturumOrtami,
} from "./oturum.ts";
import type { AracSonucu, IndeksOkuyucu } from "./indeks.ts";
import { uzakKokleriniAyarla } from "./kip.ts";
import { EN_BUYUK_GUNLUK_TAVAN, GUN_MS, PENCERE_MS, type GunlukIstegi, type GunlukKova, type SayacIstegi, type SayacYaniti } from "./sayac-nesnesi.ts";
import { readerLanguage } from "../reader-language.ts";
import type { Lang } from "../vocabulary.ts";

// ── CEVABIN DİLİ / THE LANGUAGE OF AN ANSWER ─────────────────────────────────
//   Sıra: çağrının `lang` girdisi, isteğin Accept-Language başlığı, sunucunun SARMAL_DIL ayarı, Türkçe. Sunucunun kendi
//   makinesindeki ev klasörü ve VS Code ayarı okuyana ait olmadığı için okunmaz.
//   Order: the `lang` input of the call, the Accept-Language header, SARMAL_DIL of the server, Turkish. The home folder and
//   the VS Code setting of the server machine are not the reader's and are not read.
interface Text { readonly tr: string; readonly en: string }

/** Accept-Language içindeki ilk Türkçe ya da İngilizce tercih. / The first Turkish or English preference in the header. */
export function headerLanguage(header: string | null): Lang | undefined {
  return /(?:^|,)\s*(tr|en)(?=[-;,\s]|$)/iu.exec(header ?? "")?.[1]?.toLowerCase() as Lang | undefined;
}
const readerOf = (requested: unknown, header: Lang | undefined): Lang => readerLanguage({
  argument: requested === "tr" || requested === "en" ? requested : header,
  environment: { SARMAL_DIL: process.env["SARMAL_DIL"] },
});

/** İstek gövdesinin üst sınırı. */
export const EN_BUYUK_GOVDE = 256 * 1024;
/** Bir toplu JSON-RPC isteğindeki en çok mesaj (MCP 2025-06-18 toplu isteği kaldırdı; eski istemciler için küçük bir pay). */
export const EN_COK_TOPLU = 10;
/**
 * Anahtarsız isteklerin sınırları, dakika başına. IP (IPv6'da /64 bloğu) başına 10
 * istek günde 14.400 eder; ücretsiz planın günlük 100.000 isteğini tek başına bir
 * kaynak bitiremez. Konum başına 50 istek sunucunun toplam işini sınırlar.
 * Workers'ta değerler wrangler.jsonc'deki ratelimits bağlarında da yazılıdır.
 */
export const IP_SINIRI = 10;
export const KURESEL_SINIR = 50;
/**
 * claude.ai çıkış adreslerinin (ANTHROPIC_CIKIS_ARALIKLARI) kendi ortak kovası,
 * dakika başına. Bu trafik IP kovasına ve genel ortak kovaya sayılmaz, yalnız bu
 * kovaya sayılır: tek bir kullanıcı genel kovayı doldurup claude.ai dışındaki
 * herkesi, genel trafik de claude.ai kullanıcılarını 429'a düşüremez. Kova bütün
 * claude.ai kullanıcılarınca paylaşılır, bu yüzden genel kovadan büyüktür.
 */
export const ANTHROPIC_SINIRI = 200;

/** Kabuğun işleyiciye bildirdiği düzen. */
export interface UzakDuzen {
  readonly okuyucu: IndeksOkuyucu;
  /** Motorun kanon dosyalarını okuduğu kök; motor uzak kipte yalnız bu kökün içindeki yolları kabul eder. */
  readonly kanonKoku: string;
  /**
   * Önceden yüklenmiş motor. Workers kabuğu motoru başlangıçta (global kapsamda)
   * yükleyip burada verir; böylece yalıtımın ilk isteği modül yükleme CPU'sunu
   * ödemez. Verilmezse motor ilk istekte tembel yüklenir (Node kabuğu, sınamalar).
   */
  readonly motor?: Motor;
  /** Oturumlu kipte belirteç doğrulayıcısının getiricisi ve saati; sınamalar enjekte eder. */
  readonly oturum?: DogrulayiciSecenek;
  /**
   * Kabuk Cloudflare'in hız sınırı bağlarını bekliyor mu (Workers kabuğu: evet).
   * Bekleniyor ve açık kipte bağ yoksa yalıtım bunu bir kez günlüğe yazar; böylece
   * yayının bağları gerçekten taşıyıp taşımadığı Cloudflare günlüğünden okunur.
   */
  readonly bagBeklenir?: boolean;
}

/** Cloudflare'in hız sınırı bağının (ratelimits) yüzü; Node kabuğu ve sınamalar bellekHizSiniri kullanır. */
export interface HizSiniri {
  limit(secenek: { key: string }): Promise<{ success: boolean }>;
}

/**
 * Kesin sayacın (Durable Object) ad alanı bağının kullanılan yüzü: ada bağlı nesneyi
 * bulur ve ona istek atar. Workers'ta `SINIR_SAYACI` bağıdır (sayac-nesnesi.ts).
 */
export interface SayacAdAlani {
  idFromName(ad: string): unknown;
  get(kimlik: never): { fetch(istek: Request): Promise<Response> };
}

/** Kesin sayaç bu sürede cevap vermezse istek öteki katmanlarla karara bağlanır. */
export const SAYAC_ZAMAN_ASIMI_MS = 2_000;

/** Kesin sayaç cevap vermediğinde uyarının yalıtım başına en sık yazılma aralığı. */
export const SAYAC_UYARI_ARALIGI_MS = 10 * 60_000;

/**
 * Günlük tavanlar (UTC günü), yalnız açık kipte. Kesin sayaç bağı (SINIR_SAYACI) varsa
 * dakikalık sınırları geçen her anahtarsız istek kendi günlük kovasında da sayılır: genel
 * kova ve claude.ai kovası ayrıdır, biri dolunca öteki etkilenmez. İkisi birlikte
 * Cloudflare'in ücretsiz planındaki günlük 100.000 worker isteğinin %40'ıdır; kalan
 * pay anahtarlı istekler, 429 yanıtları ve duman sınaması içindir. `GUNLUK_TAVAN`
 * ve `GUNLUK_TAVAN_ANTHROPIC` değişkenleriyle değiştirilir; "0" o kovayı kapatır.
 */
export const GUNLUK_TAVAN = 20_000;
export const GUNLUK_TAVAN_ANTHROPIC = 20_000;
/**
 * Genel kovada tek bir IP'nin (IPv6'da /64 bloğunun) günlük payı: varsayılan genel
 * tavanın onda biri, böylece tek bir adres bütün genel kovayı dolduramaz.
 * `GUNLUK_IP_PAYI` ile değişir; "0" kapatır. claude.ai kovasında uygulanmaz, çünkü
 * o adresler bütün claude.ai kullanıcılarınca paylaşılır (OKU.md "Günlük tavan").
 */
export const GUNLUK_IP_PAYI = 2_000;
/** Günlük sayacın nesne adı; IP anahtarlarıyla çakışmaz (sinirAnahtari "~" üretmez). */
export const GUNLUK_NESNE_ADI = "~gunluk";

/** Ortam değişkenindeki tavanı okur: boş ya da bozuksa varsayılan, "0" kapalı. */
export function tavanOku(ham: string | undefined, varsayilan: number): number {
  if (ham === undefined || ham.trim() === "") return varsayilan;
  const n = Number(ham);
  if (!Number.isInteger(n) || n < 0) return varsayilan;
  return Math.min(n, EN_BUYUK_GUNLUK_TAVAN);
}

/** Yalıtım içi sayaç; `dolu` sayacı ilerletmeden sınırın dolup dolmadığını söyler. */
export interface BellekHizSiniri extends HizSiniri {
  dolu(key: string): boolean;
}

/** Cloudflare'in worker'a verdiği ortam (sırlar, vars ve bağlar); Node kabuğu da aynısını kurar. */
export interface Ortam extends DogrulamaOrtami, OturumOrtami {
  /** "acik", "anahtarli" (varsayılan) ya da "oturumlu". */
  readonly ERISIM_KIPI?: string;
  /**
   * Anahtarsız isteklerin IP başına konum geneli sınırı (Cloudflare bağı). Yalıtım
   * içi bellek sınırı (dakikada IP_SINIRI) bağ olsa da olmasa da önce sorulur.
   */
  readonly HIZ_SINIRI?: HizSiniri;
  /** Bütün anahtarsız isteklerin ortak sınırı (Workers'ta konum başına); yalıtım içi KURESEL_SINIR her zaman önce sorulur. */
  readonly KURESEL_SINIR?: HizSiniri;
  /**
   * claude.ai çıkış adreslerinin kovası için isteğe bağlı bağ (dakikada
   * ANTHROPIC_SINIRI). wrangler.jsonc'de bugün YOKTUR: yeni bir bağdır ve
   * Founder kararıyla eklenir. Yoksa yalıtım sayacının ardından KURESEL_SINIR
   * bağı "anthropic" anahtarıyla sorulur: kova genel kovadan yine ayrıdır, fakat
   * yalıtımlar arası tavanı o bağın sınırıdır (OKU.md "claude.ai kovası").
   */
  readonly ANTHROPIC_SINIRI?: HizSiniri;
  /**
   * İsteğe bağlı kesin sayaç (Durable Object). Varsa dakikalık sınırları geçen
   * anahtarsız istek önce IP nesnesine, açık kipte sonra günlük nesneye
   * (GUNLUK_NESNE_ADI) sorulur. Nesneler bütün yalıtımlar ve konumlar için tek yerde saydığı için her
   * isteğe yeni bağlantı açan istemci de sınıra takılır ve günün tavanı kesin
   * tutulur. Bağ yoksa ya da nesne cevap vermezse öteki katmanlar karar verir.
   */
  readonly SINIR_SAYACI?: SayacAdAlani;
  /** Genel kovanın günlük tavanı (varsayılan GUNLUK_TAVAN); "0" kapatır. */
  readonly GUNLUK_TAVAN?: string;
  /** claude.ai kovasının günlük tavanı (varsayılan GUNLUK_TAVAN_ANTHROPIC); "0" kapatır. */
  readonly GUNLUK_TAVAN_ANTHROPIC?: string;
  /** Genel kovada IP başına günlük pay (varsayılan GUNLUK_IP_PAYI); "0" kapatır. */
  readonly GUNLUK_IP_PAYI?: string;
}

/**
 * Kesin sayaca sorar. Nesne cevap vermez, hata ya da geçersiz yanıt dönerse
 * undefined döner; çağıran bu durumda öteki katmanlara güvenir (sayaç sunucuyu
 * kapatmaz). Ad alanı yoksa da undefined döner.
 */
export async function kesinSayacaSor(
  adAlani: SayacAdAlani | undefined, anahtar: string, sinir: number, zamanAsimi = SAYAC_ZAMAN_ASIMI_MS, gunlukPay = 0,
): Promise<SayacYaniti | undefined> {
  const govde: SayacIstegi = gunlukPay > 0 ? { sinir, pencere: PENCERE_MS, gunlukPay } : { sinir, pencere: PENCERE_MS };
  return nesneyeSor(adAlani, anahtar, govde, zamanAsimi);
}

/** Ada bağlı nesneye gövdeyi gönderir; cevapsız, hatalı ya da geçersiz yanıtta undefined. */
async function nesneyeSor(
  adAlani: SayacAdAlani | undefined, ad: string, govde: SayacIstegi | GunlukIstegi, zamanAsimi: number,
): Promise<SayacYaniti | undefined> {
  if (!adAlani) return undefined;
  let sure: ReturnType<typeof setTimeout> | undefined;
  try {
    const nesne = adAlani.get(adAlani.idFromName(ad) as never);
    const zamanAsti = new Promise<undefined>((coz) => { sure = setTimeout(() => coz(undefined), zamanAsimi); });
    const yanit = await Promise.race([nesne.fetch(new Request("https://sayac/", { method: "POST", body: JSON.stringify(govde) })), zamanAsti]);
    if (!yanit || !yanit.ok) return undefined;
    const g = (await yanit.json()) as Partial<SayacYaniti>;
    if (typeof g.kabul !== "boolean") return undefined;
    const sonra = typeof g.sonra === "number" && g.sonra > 0 ? Math.ceil(g.sonra) : 0;
    return g.gunluk === true ? { kabul: g.kabul, sonra, gunluk: true } : { kabul: g.kabul, sonra };
  } catch {
    return undefined;
  } finally {
    if (sure !== undefined) clearTimeout(sure);
  }
}

/**
 * Günlük sayaca sorar; kesinSayacaSor gibi cevapsız durumda undefined döner.
 */
export async function gunlukSayacaSor(
  adAlani: SayacAdAlani | undefined, kova: GunlukKova, tavan: number, zamanAsimi = SAYAC_ZAMAN_ASIMI_MS,
): Promise<SayacYaniti | undefined> {
  const govde: GunlukIstegi = { tur: "gunluk", kova, tavan };
  return nesneyeSor(adAlani, GUNLUK_NESNE_ADI, govde, zamanAsimi);
}

/**
 * Yalıtım (ya da süreç) içinde tutulan kayan pencere sınırı: her anahtara
 * herhangi bir `sure` milisaniyede en çok `sinir` istek. Reddedilen istek
 * sayılmaz. Bellekte en çok `enCokAnahtar` anahtar tutulur.
 */
export function bellekHizSiniri(sinir = IP_SINIRI, sure = 60_000, enCokAnahtar = 10_000): BellekHizSiniri {
  // Kayan pencere: her anahtar son `sure` içinde geçen isteklerin anlarını
  // tutar (en çok `sinir` tane). Sabit pencerede pencerenin son anı ile
  // yenisinin ilk anında sınırın iki katı geçerdi.
  const gecenler = new Map<string, number[]>();
  const ayikla = (dizi: number[], simdi: number): number[] => {
    let i = 0;
    while (i < dizi.length && simdi - dizi[i]! >= sure) i++;
    return i ? dizi.slice(i) : dizi;
  };
  const guncel = (key: string, simdi: number): number[] | undefined => {
    const eski = gecenler.get(key);
    if (!eski) return undefined;
    const dizi = ayikla(eski, simdi);
    if (dizi.length === 0) { gecenler.delete(key); return undefined; }
    if (dizi !== eski) gecenler.set(key, dizi);
    return dizi;
  };
  // Bellek dolunca önce süresi dolanlar, sonra sınırı dolmamış en eski anahtar
  // bırakılır; sınırı dolmuş sayaç pencere bitmeden silinmez. Hepsi dolmuşsa
  // yeni anahtar sayılmadan reddedilir (bu yalnız binlerce ayrı kaynak aynı
  // anda sınırdayken olur ve en geç `sure` sonunda çözülür).
  const yerAc = (simdi: number): boolean => {
    for (const key of [...gecenler.keys()]) guncel(key, simdi);
    if (gecenler.size < enCokAnahtar) return true;
    for (const [key, dizi] of gecenler) {
      if (dizi.length < sinir) { gecenler.delete(key); return true; }
    }
    return false;
  };
  return {
    limit({ key }) {
      const simdi = Date.now();
      let dizi = guncel(key, simdi);
      if (!dizi) {
        if (gecenler.size >= enCokAnahtar && !yerAc(simdi)) return Promise.resolve({ success: false });
        dizi = [];
        gecenler.set(key, dizi);
      }
      if (dizi.length >= sinir) return Promise.resolve({ success: false });
      dizi.push(simdi);
      return Promise.resolve({ success: true });
    },
    dolu(key) {
      const dizi = guncel(key, Date.now());
      return dizi !== undefined && dizi.length >= sinir;
    },
  };
}

/**
 * Hız sınırının anahtarı. IPv6'da bir kişi bütün bir /64 bloğuna sahip olabildiği
 * için anahtar bloğun önekidir; IPv4'e eşlenmiş IPv6 adresi IPv4 sayılır.
 */
/**
 * Anthropic'in giden (çıkış) IPv4 aralıkları: claude.ai bağlayıcılarının MCP
 * çağrıları bu adreslerden gelir ve bütün Anthropic müşterileri bunları paylaşır.
 * Kaynak: https://platform.claude.com/docs/en/api/ip-addresses (2026-12-12'de
 * okundu; sayfa adreslerin habersiz değişmeyeceğini söyler, IPv6 aralığı yok).
 * Bu adreslerden gelen istek IP sınırına ve genel ortak sınıra sayılmaz, kendi
 * ortak kovasına (ANTHROPIC_SINIRI) sayılır: IP sınırında tek bir yoğun sohbet o
 * konumdaki bütün claude.ai kullanıcılarını 429'a kilitlerdi, genel kovada ise
 * tek bir kullanıcı claude.ai dışındaki herkesi de düşürebilirdi.
 * CF-Connecting-IP Cloudflare'de istemcice sahtelenemez.
 * Bu ayrı kova erişim denetimi DEĞİLDİR: bu adreslerden gelen istek hangi
 * Anthropic müşterisinden geldiğini göstermez, yalnız claude.ai trafiğinin
 * ortak IP kovasına kilitlenmemesi içindir. Kimlik ERISIM_KIPI ile denetlenir.
 */
export const ANTHROPIC_CIKIS_ARALIKLARI: readonly string[] = ["160.79.104.0/21", "153.61.208.0/20"];

function ipv4Sayi(ip: string): number | undefined {
  const p = ip.split(".");
  if (p.length !== 4) return undefined;
  let n = 0;
  for (const parca of p) {
    if (!/^\d{1,3}$/.test(parca) || Number(parca) > 255) return undefined;
    n = n * 256 + Number(parca);
  }
  return n;
}

/** Adres (IPv4 ya da IPv4'e eşlenmiş IPv6) Anthropic'in çıkış aralıklarından birinde mi. */
export function anthropicCikisiMi(ham: string | null, araliklar: readonly string[] = ANTHROPIC_CIKIS_ARALIKLARI): boolean {
  const ip = (ham ?? "").trim().replace(/^::ffff:/i, "");
  const n = ipv4Sayi(ip);
  if (n === undefined) return false;
  return araliklar.some((a) => {
    const [ag, onekHam] = a.split("/");
    const taban = ipv4Sayi(ag ?? "");
    const onek = Number(onekHam);
    if (taban === undefined || !Number.isInteger(onek) || onek < 0 || onek > 32) return false;
    const blok = 2 ** (32 - onek);
    return Math.floor(n / blok) === Math.floor(taban / blok);
  });
}

export function sinirAnahtari(ham: string | null): string {
  const ip = (ham ?? "").trim().replace(/%.*$/, "");
  if (!ip) return "bilinmeyen";
  const eslenik = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (eslenik) return eslenik[1]!;
  if (!ip.includes(":")) return ip;
  const parca = ip.split("::");
  if (parca.length > 2) return ip.toLowerCase();
  const bas = parca[0] ? parca[0].split(":") : [];
  const son = parca.length === 2 && parca[1] ? parca[1].split(":") : [];
  const dolgu = parca.length === 2 ? Array<string>(Math.max(0, 8 - bas.length - son.length)).fill("0") : [];
  const tam = [...bas, ...dolgu, ...son];
  if (tam.length !== 8 || !tam.every((h) => /^[0-9a-f]{1,4}$/i.test(h))) return ip.toLowerCase();
  return tam.slice(0, 4).map((h) => h.toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/** Uzak kipte iskelet aracının açıklamasının başına eklenen not. */
const ISKELET_NOTE_EN = "The remote mode is read-only: even with `uret: true` no file is written, only a preview is returned. ";
export const UZAK_ISKELET_NOTU = "Uzak kip salt okunurdur: `uret: true` verilse de dosya yazılmaz, yalnız önizleme döner. ";

/** Uzak kipte hiç sunulmayan araçlar ve nedenleri. */
const KAPALI_ARACLAR: Readonly<Record<string, Text>> = {
  "durum-guncelle": {
    tr: "durum-guncelle uzak kipte kapalıdır, çünkü uzak sunucu depoya salt okunur erişir. Adım durumunu yerel Sarmal sunucusuyla ya da VS Code eklentisiyle güncelle.",
    en: "durum-guncelle is closed in the remote mode, because the remote server reads the repository only. Change the status with a local Sarmal server or with the VS Code extension.",
  },
  "dogus": {
    tr: "dogus uzak kipte kapalıdır, çünkü uzak sunucu depoya dosya yazmaz. Doğuş paketini yerel Sarmal sunucusuyla üret.",
    en: "dogus is closed in the remote mode, because the remote server writes no files. Create the birth package with a local Sarmal server.",
  },
  "denetle-proje": {
    tr: "denetle-proje uzak kipte kapalıdır, çünkü tam denetim motorun komut satırını alt süreç olarak çalıştırır. Tek dosya için denetle aracını kullan; tam denetim için yerel sunucuyu ya da `node src/sarmal.ts denetle` komutunu kullan.",
    en: "denetle-proje is closed in the remote mode, because the full check runs the command line of the engine as a child process. Use denetle for one file; for the full check use a local server or the command `node src/sarmal.ts denetle`.",
  },
};

const OTURUM_HATASI: Text = {
  tr: "Bu sunucu oturum açılmasını istiyor. Bağlayıcıyı yeniden bağla ve hesabınla giriş yap.",
  en: "This server requires you to sign in. Reconnect the connector and sign in with your account.",
};
const KAPSAM_HATASI: Text = {
  tr: "Belirteç bu sunucuyu okuma iznini taşımıyor. Bağlayıcıyı yeniden bağla ve okuma iznini ver.",
  en: "The token does not carry permission to read this server. Reconnect the connector and grant read access.",
};
const ERISIM_HATASI: Text = {
  tr: "Erişim anahtarı eksik ya da yanlış. İstek `Authorization: Bearer <anahtar>` başlığını taşımalı.",
  en: "The access key is missing or wrong. The request must carry the header `Authorization: Bearer <key>`.",
};
const SINIR_HATASI: Text = {
  tr: "Bu adresten çok sık istek geldi; bir dakika sonra yeniden dene. Daha yüksek sınır için erişim anahtarıyla bağlan.",
  en: "Too many requests came from this address; try again in a minute. Connect with an access key for a higher limit.",
};
const KURESEL_HATASI: Text = {
  tr: "Sunucu şu anda çok yoğun; bir dakika sonra yeniden dene.",
  en: "The server is very busy right now; try again in a minute.",
};
const IC_HATA: Text = {
  tr: "Sunucuda beklenmeyen bir hata oldu; isteği yeniden dene.",
  en: "An unexpected error happened on the server; try the request again.",
};
const IP_GUNLUK_HATASI: Text = {
  tr: "Bu adresin anahtarsız erişim için günlük payı doldu; pay her gün 00:00 UTC'de yenilenir. Daha yüksek sınır için erişim anahtarıyla bağlan.",
  en: "This address has used up its daily share of keyless access; the share renews every day at 00:00 UTC. Connect with an access key for a higher limit.",
};
const GUNLUK_HATASI: Text = {
  tr: "Sunucunun anahtarsız erişim için günlük tavanı doldu; tavan her gün 00:00 UTC'de yenilenir. Erişim anahtarıyla bağlanan istek bu tavana sayılmaz.",
  en: "The server has reached its daily ceiling for keyless access; the ceiling renews every day at 00:00 UTC. Requests with an access key do not count toward it.",
};
/** Her yanıtta: tarayıcı içerik türünü tahmin etmesin. */
const ORTAK_BASLIK = { "X-Content-Type-Options": "nosniff" } as const;

const metinYaniti = (durum: number, metin: string, ek: Record<string, string> = {}): Response =>
  new Response(metin, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", ...ORTAK_BASLIK, ...ek } });
const jsonYaniti = (govde: unknown, durum = 200, ek: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(govde), { status: durum, headers: { "Content-Type": "application/json", ...ORTAK_BASLIK, ...ek } });

/** 403: JSON-RPC hata gövdesiyle; `WWW-Authenticate` başlığı taşımaz. */
export const erisimYok = (lang: Lang = "tr"): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: ERISIM_HATASI[lang] } }, 403, { Connection: "close" });
/** 429: IP başına ya da ortak sınır aşıldı; gövde okunmadan döner. */
const sinirAsildi = (lang: Lang, ileti = SINIR_HATASI, sonra = 60): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32029, message: ileti[lang] } }, 429, { "Retry-After": String(sonra) });
/** 00:00 UTC'ye kalan saniye (Retry-After için). */
const geceYarisina = (simdi: number): number => Math.max(1, Math.ceil((GUN_MS - (simdi % GUN_MS)) / 1000));
/** Günlük tavan doldu: Retry-After ertesi UTC gününün başına kadar saniye. */
const gunlukAsildi = (lang: Lang, simdi: number): Response => sinirAsildi(lang, GUNLUK_HATASI, geceYarisina(simdi));

const KULLANICI_HATASI: Text = {
  tr: "Bu hesap için dakikalık istek sınırı aşıldı; bir dakika sonra yeniden dene.",
  en: "The request limit per minute for this account is reached; try again in a minute.",
};

/**
 * Kullanıcı sınırının anahtarı: yayıncı ve sub. sub taşımayan belirteçte
 * (örneğin istemci kimliğiyle alınmış belirteç) yayıncı ve client_id; o da
 * yoksa son çare olarak belirtecin SHA-256 özeti kullanılır. Son çarede her
 * yenilenen belirteç yeni bir sayaç açar; bu yüzden sınır o durumda kullanıcıyı
 * değil belirteci sınırlar. Belirtecin kendisi bellekte tutulmaz.
 * @internal
 */
export async function sahipAnahtari(ayar: Pick<OturumAyari, "yayinci">, ozne: string | undefined, belirtec: string, istemci?: string): Promise<string> {
  if (ozne) return `sub ${ayar.yayinci} ${ozne}`;
  if (istemci) return `istemci ${ayar.yayinci} ${istemci}`;
  const ozet = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(belirtec)));
  return `belirtec ${Array.from(ozet, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** 401 (oturumlu kip): korunan kaynak bilgisinin adresini `WWW-Authenticate` başlığında taşır. */
const oturumGerekli = (ayar: OturumAyari, lang: Lang, hata?: "invalid_token"): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: OTURUM_HATASI[lang] } }, 401, { "WWW-Authenticate": yetkiBasligi(ayar, hata) });
/** 403 (oturumlu kip): belirteç geçerli fakat kapsamı yetmiyor. */
const kapsamYetmez = (ayar: OturumAyari, lang: Lang): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: KAPSAM_HATASI[lang] } }, 403, { "WWW-Authenticate": yetkiBasligi(ayar, "insufficient_scope") });

/**
 * Uzak kipin `initialize` talimatı: yalnız betimler, yönlendirmez. Kapalı araçlar
 * listelenmez, çünkü tools/list onları zaten göstermez; adlarını anmak ajanı var
 * olmayan araçlara yöneltir.
 */
export function uzakTalimati(depo: string, islem: string, zaman: string): string {
  return `Sarmal uzak MCP sunucusu (salt okunur). Sarmal dilinin tip kanonunu ve kurallarını, `
    + `${depo} deposunun ön-hesaplı indeksini (işleme ${islem} · ${zaman}) sunar; ayrıca kullanıcının verdiği `
    + `.sar metnini denetler, biçimlendirir ve başka yüze yansıtır. Hiçbir dosyaya yazmaz. `
    + `\`dizin\` alanı verilmez ya da "${depo}" verilir.\n\n`
    + `Sarmal remote MCP server (read-only). It serves the Sarmal language's type canon and rules and a `
    + `prebuilt index of the ${depo} repository (commit ${islem} · ${zaman}); it also checks, formats and `
    + `re-renders .sar text that the user provides. It writes no files. Omit the \`dizin\` field or pass "${depo}".`;
}

export type Motor = (i: Istek, requested?: string) => Cevap | null;
let motorSozu: Promise<Motor> | undefined;
/** Motor ilk istekte içe alınır: kabuk uzak kipi açtıktan SONRA (stdio döngüsü kurulmaz). */
const motor = (): Promise<Motor> => (motorSozu ??= import("../mcp.ts").then((m) => m.isle));

const aracCevabi = (id: Istek["id"], sonuc: AracSonucu): Cevap => ({ jsonrpc: "2.0", id: id ?? null, result: sonuc });

/** Tek JSON-RPC mesajını uzak kip kurallarıyla işler. */
function mesajIsle(m: Istek, isle: Motor, okuyucu: IndeksOkuyucu, header: Lang | undefined): Cevap | null {
  if (m.method === "tools/call") {
    const p = (m.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const ad = p.name ?? "";
    const arg = p.arguments ?? {};
    const lang = readerOf(arg.lang, header);
    const neden = KAPALI_ARACLAR[ad];
    if (neden) return aracCevabi(m.id, { content: [{ type: "text", text: `✖ ${neden[lang]}` }], isError: true });
    const indeksten = okuyucu.cagir(ad, arg, lang);
    if (indeksten) {
      return aracCevabi(m.id, { ...indeksten, content: [...indeksten.content, { type: "text", text: okuyucu.notu(lang) }] });
    }
    // Canlı araçlar depoya bakmaz; denetle { kaynak } taban kanonla denetlenir (dizin örtüsü uzakta yoktur).
    const canli: Record<string, unknown> = { ...arg };
    delete canli.dizin;
    delete canli.yol;
    return isle({ ...m, params: { ...p, arguments: canli } }, lang);
  }

  const lang = readerOf(undefined, header);
  const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
  const cevap = isle(m, lang);
  if (!cevap || !("result" in cevap)) return cevap;
  const depo = okuyucu.meta.depo;
  if (m.method === "tools/list") {
    const r = cevap.result as { tools: Array<{ name: string; description?: string; annotations?: Record<string, unknown>; inputSchema?: { properties?: Record<string, { description?: string }> } }> };
    r.tools = r.tools.filter((a) => !(a.name in KAPALI_ARACLAR));
    for (const a of r.tools) {
      // Uzak kip hiçbir dosyaya yazmaz (iskelet burada yalnız önizler); etiket de bunu söyler.
      const { destructiveHint: _yikici, ...kalan } = a.annotations ?? {};
      a.annotations = { ...kalan, readOnlyHint: true };
      // Uzak kipte iskelet `uret: true` ile bile diske yazmaz (indeks.ts yalnız önizleme döndürür);
      // açıklama da bu davranışı beyan eder.
      if (a.name === "iskelet") a.description = y(UZAK_ISKELET_NOTU, ISKELET_NOTE_EN) + (a.description ?? "");
      const ozellik = a.inputSchema?.properties;
      if (ozellik?.dizin) ozellik.dizin.description = y(`Uzak kip: verilmez ya da "${depo}". `, `Remote mode: leave it out or pass "${depo}". `) + (ozellik.dizin.description ?? "");
      // Büyük kökler sayfalanır (indeks.ts GRAF_SAYFA_BAYTI); sayfa alanı yalnız uzak kipte vardır.
      if (a.name === "graf" && ozellik) {
        (ozellik as Record<string, unknown>).sayfa = {
          type: "integer", minimum: 1,
          description: y("Uzak kip: büyük bir kökün cevabı sayfalanır; 1'den başlar, verilmezse 1. Cevabın son satırı toplam sayfayı ve sonraki çağrıyı söyler.",
            "Remote mode: the answer for a large root comes in pages; it starts at 1, and 1 is the default. The last line of the answer tells the number of pages and the next call."),
        };
      }
      if (a.name === "denetle" && ozellik?.yol) ozellik.yol.description = y(`Uzak kip: ${depo} deposunda köke göre .sar yolu (ör. is/plan/faz/x.sar). `,
        `Remote mode: .sar path relative to the root of ${depo} (for example, is/plan/faz/x.sar). `) + (ozellik.yol.description ?? "");
    }
  }
  if (m.method === "initialize") {
    // Yerel sunucunun talimatı ajana çalışma düzeni dayatır ("ÖNCE bu araçlara sor",
    // "ELLE YAZILMAZ", Founder onayı) ve uzakta kapalı araçları anar. Uzak sunucu
    // herkesin sohbetine bağlanır: Connectors dizini ölçütleri, Claude'a nasıl
    // davranacağını söyleyen ya da başka araçları kullanmasına karışan metni reddeder.
    // Bu yüzden uzak kip yerel talimatı DEVRALMAZ; yalnız sunucunun ne sunduğunu anlatır.
    const r = cevap.result as { instructions?: string };
    r.instructions = uzakTalimati(depo, okuyucu.meta.islem.slice(0, 7), okuyucu.meta.zaman);
  }
  return cevap;
}

/** Gövdeyi en çok EN_BUYUK_GOVDE bayta kadar okur; sınır aşılırsa okumayı keser ve undefined döner. */
async function govdeOku(istek: Request): Promise<string | undefined> {
  if (!istek.body) return "";
  const okur = istek.body.getReader();
  const parcalar: Uint8Array[] = [];
  let boyut = 0;
  for (;;) {
    const { done, value } = await okur.read();
    if (done) break;
    boyut += value.byteLength;
    if (boyut > EN_BUYUK_GOVDE) { await okur.cancel(); return undefined; }
    parcalar.push(value);
  }
  const tum = new Uint8Array(boyut);
  let i = 0;
  for (const p of parcalar) { tum.set(p, i); i += p.byteLength; }
  return new TextDecoder().decode(tum);
}

const okuyucuNotu = (duzen: UzakDuzen): string => `${duzen.okuyucu.meta.depo} @ ${duzen.okuyucu.meta.islem.slice(0, 7)}`;

const NOT_CONFIGURED_EN = "The server is not configured yet. The details are in the server log.\n";
/** Ayarı eksik sunucunun istemciye verdiği tek ileti; ayar adı taşımaz. */
export const AYAR_EKSIK_ILETISI = "Sunucu henüz ayarlanmadı. Ayrıntı sunucu günlüğündedir.\n";

/**
 * Ortamdan kurulan nesnenin önbelleği. Anahtar, ortamın metin değerlerinin
 * (sırlar ve ayarlar) izidir; bağlar (nesneler) ize girmez. En çok birkaç
 * farklı ortam tutulur; sınır aşılırsa önbellek boşaltılır.
 * @internal
 */
export function ortamOnbellegi<T>(kur: (ortam: Ortam) => T, enCok = 8): (ortam: Ortam) => T {
  const kayitlar = new Map<string, T>();
  return (ortam) => {
    const iz = JSON.stringify(Object.keys(ortam).sort()
      .filter((k) => typeof (ortam as Record<string, unknown>)[k] === "string")
      .map((k) => [k, (ortam as Record<string, unknown>)[k]]));
    if (kayitlar.has(iz)) return kayitlar.get(iz) as T;
    if (kayitlar.size >= enCok) kayitlar.clear();
    const deger = kur(ortam);
    kayitlar.set(iz, deger);
    return deger;
  };
}

/** Kabuğun düzeniyle bir Request → Response işleyicisi kurar. */
export function uzakIsleyici(duzen: UzakDuzen): (istek: Request, ortam: Ortam) => Promise<Response> {
  uzakKokleriniAyarla([duzen.kanonKoku]);
  // Ortamdan kurulan doğrulayıcı ve oturum önbelleği ortam nesnesinin kimliğine
  // değil, ortamın metin değerlerinin izine bağlıdır: Workers çalışma zamanı
  // her istekte aynı `env` nesnesini vereceğini söz vermez; nesne değişirse
  // WeakMap'te kullanıcı sayacı sessizce sıfırlanırdı. İz sır değerlerini
  // içerir: yalnız bellekte anahtar olarak tutulur, hiçbir yere yazılmaz.
  const dogrulayicilar = ortamOnbellegi((ortam: Ortam) => dogrulayiciKur(ortam));
  // Eksik ayar istemciye adıyla söylenmez: hangi sırrın ya da ayarın eksik
  // olduğu saldırgana sunucunun nasıl kurulduğunu anlatır. Ayrıntı yalnız
  // günlüğe, her ileti yalıtım başına bir kez yazılır.
  const yazilanAyarHatalari = new Set<string>();
  const ayarEksik = (ayrinti: string, lang: Lang): Response => {
    if (!yazilanAyarHatalari.has(ayrinti) && yazilanAyarHatalari.size < 100) {
      yazilanAyarHatalari.add(ayrinti);
      console.error(`sarmal uzak: sunucu ayarlanmadı: ${ayrinti}`);
    }
    return metinYaniti(503, lang === "en" ? NOT_CONFIGURED_EN : AYAR_EKSIK_ILETISI);
  };
  type Oturum = { ayar: OturumAyari; dogrulayici: OturumDogrulayici; kullaniciSayaci?: HizSiniri };
  const oturumAl = ortamOnbellegi((ortam: Ortam): Oturum | { hata: string } => {
    const ayar = oturumAyariCoz(ortam);
    return "hata" in ayar ? ayar : {
      ayar, dogrulayici: oturumDogrulayiciKur(ayar, duzen.oturum),
      kullaniciSayaci: ayar.kullaniciSiniri > 0 ? bellekHizSiniri(ayar.kullaniciSiniri) : undefined,
    };
  });
  // İki katmanlı sınır. Cloudflare'in hız sınırı bağı sayacı her makinede yerel
  // önbellekte tutar ve konumla arka planda, gecikmeli eşler; belgesi onu
  // "izin verici, sonunda tutarlı" diye tanımlar. Üretimde ölçülen belirti
  // (2026-12-12): tek adresten art arda 41 istek, dakikada 10 sınırına rağmen
  // hepsi geçti. Bu yüzden her istek önce yalıtımın kendi kesin sayacına sorulur
  // (aynı yalıtıma düşen ani yığın 11. istekte durur), sonra bağa (yalıtımlar ve
  // makineler arası, gecikmeli). Katmanlar ancak birlikte geçilir.
  // İsteğe bağlı üçüncü katman SINIR_SAYACI bağıdır (Durable Object): her IP için
  // tek bir nesne sayar, bu yüzden her isteğe yeni bağlantı açan istemci de 11.
  // istekte durur. Aynı bağ açık kipte günün tavanını da tek bir günlük nesnede sayar.
  // Dakikalık ortak sınır nesneye sorulmaz; nesneler yalnız dakikalık sınırları geçmiş
  // istekte sorulur, böylece açık kipte nesne payı en çok günlük tavanlar kadar harcanır.
  const yalitimSiniri = bellekHizSiniri(IP_SINIRI);
  const yalitimKuresel = bellekHizSiniri(KURESEL_SINIR);
  const yalitimAnthropic = bellekHizSiniri(ANTHROPIC_SINIRI);
  let bagUyarisiYazildi = false;
  let sayacUyarisiAni = -Infinity;
  let sayacCevapsiz = 0;
  // Günlük kovası dolmuş kovanın UTC gün numarası: yalıtım o gün nesneye bir daha sormaz.
  const gunlukDolu = new Map<GunlukKova, number>();
  let bagHatasiYazildi = false;
  // Bağın kendisi hata verirse istek 500 almaz: yalıtım sayacı zaten sorulmuştur
  // ve karar ona kalır. Hata yalıtım başına bir kez günlüğe yazılır.
  const bagaSor = async (bag: HizSiniri, key: string): Promise<boolean> => {
    try {
      return (await bag.limit({ key })).success;
    } catch (e) {
      if (!bagHatasiYazildi) { bagHatasiYazildi = true; console.error("sarmal uzak: hız sınırı bağı hata verdi; yalıtım sayacıyla sürülüyor.", e); }
      return true;
    }
  };
  // IP sınırını aşmış adresin süresi dolana kadar (yalıtım içi) bitiş anı.
  // Doğrulayıcı her istekte dışarıya gidiyorsa (DOGRULAMA_ADRESI) bu adresten
  // gelen kimlikli istek doğrulamaya sokulmadan 429 alır; böylece sınırı aşan
  // bir kaynak dış uca istek attıramaz. Sabit anahtarda geçerli kimlik sınıra
  // takılmaz.
  const engelliler = new Map<string, number>();
  const ENGEL_SURESI = 60_000;
  const engelliMi = (anahtar: string): boolean => {
    const bitis = engelliler.get(anahtar);
    if (bitis === undefined) return false;
    if (Date.now() < bitis) return true;
    engelliler.delete(anahtar);
    return false;
  };
  const engelle = (anahtar: string, lang: Lang, sonra = 60): Response => {
    if (engelliler.size >= 10_000) engelliler.clear();
    engelliler.set(anahtar, Date.now() + Math.max(ENGEL_SURESI, sonra * 1000));
    return sinirAsildi(lang, SINIR_HATASI, sonra);
  };
  // Günlük pay dolunca nesne her istekte hata verir; bu yüzden uyarı yalnız bir kez değil,
  // yalıtım başına en çok SAYAC_UYARI_ARALIGI_MS'de bir, aradaki cevapsız sayıyla yazılır.
  const sayacCevapVermedi = (): void => {
    sayacCevapsiz++;
    const simdi = Date.now();
    if (simdi - sayacUyarisiAni >= SAYAC_UYARI_ARALIGI_MS) {
      console.warn(`sarmal uzak: kesin sayaç cevap vermedi (${sayacCevapsiz} istek); istek yalıtım sayacı ve Cloudflare bağıyla sayıldı. Günlük nesne payı dolmuş olabilir.`);
      sayacUyarisiAni = simdi;
      sayacCevapsiz = 0;
    }
  };
  // Günlük tavan: kovanın tavanı dolunca 429 ve Retry-After ertesi UTC gününe kadar.
  // Nesne cevap vermezse istek geçer (sunucu kapanmaz) ve uyarı yazılır.
  // IP günlük payı dolan adresler o gün için bellekte tutulur; nesneye yeniden sorulmaz.
  const ipGunlukDolu = new Map<string, number>();
  const gunlukSay = async (kova: GunlukKova, ortam: Ortam, lang: Lang, zatenCevapsiz = false, zamanAsimi = SAYAC_ZAMAN_ASIMI_MS): Promise<Response | undefined> => {
    if (!ortam.SINIR_SAYACI) return undefined;
    const tavan = kova === "anthropic"
      ? tavanOku(ortam.GUNLUK_TAVAN_ANTHROPIC, GUNLUK_TAVAN_ANTHROPIC)
      : tavanOku(ortam.GUNLUK_TAVAN, GUNLUK_TAVAN);
    if (tavan === 0) return undefined;
    const cevap = zamanAsimi > 0 ? await gunlukSayacaSor(ortam.SINIR_SAYACI, kova, tavan, zamanAsimi) : undefined;
    // Aynı istekte IP nesnesi de cevap vermediyse cevapsız istek bir kez sayılır.
    if (!cevap) { if (!zatenCevapsiz) sayacCevapVermedi(); return undefined; }
    if (cevap.kabul) return undefined;
    const simdi = Date.now();
    gunlukDolu.set(kova, Math.floor(simdi / GUN_MS));
    return gunlukAsildi(lang, simdi);
  };
  // Ortak kovaların (genel, claude.ai) bağ tarafında dolduğu an da süre boyunca
  // anımsanır. IP engellerinden ayrı tutulur: başlıktan gelen adres metni
  // hiçbir değerle bir kovanın anahtarına denk gelemez.
  const KURESEL_KOVA = "kuresel";
  const ANTHROPIC_KOVASI = "anthropic";
  const kovaEngelleri = new Map<string, number>();
  const kovaEngelliMi = (kova: string): boolean => (kovaEngelleri.get(kova) ?? 0) > Date.now();
  const kovaDoldu = (kova: string, lang: Lang): Response => {
    kovaEngelleri.set(kova, Date.now() + ENGEL_SURESI);
    return sinirAsildi(lang, KURESEL_HATASI);
  };
  /**
   * Geçerli kimlik taşımayan isteği IP ve ortak sınıra sayar; aşılan sınırda 429
   * döner. Anahtarlı, açık ve oturumlu kip aynı iki katmanlı sınırı kullanır.
   * SINIR_SAYACI bağı açılırsa bu iki katmanı geçen istek kesin IP sayacına da
   * sorulur; günlük tavan ve günlük IP payı ise yalnız açık kipte sayılır. Bağ
   * yokken (varsayılan yapılandırma) ek katmanların hiçbiri çalışmaz.
   */
  const sinirla = async (istek: Request, ortam: Ortam): Promise<Response | undefined> => {
    const lang = readerOf(undefined, headerLanguage(istek.headers.get("Accept-Language")));
    if (duzen.bagBeklenir && ortam.ERISIM_KIPI !== "anahtarli" && !bagUyarisiYazildi && (!ortam.HIZ_SINIRI || !ortam.KURESEL_SINIR)) {
      bagUyarisiYazildi = true;
      console.warn("sarmal uzak: hız sınırı bağı yok (HIZ_SINIRI / KURESEL_SINIR); yalnız yalıtım içi sayaç çalışıyor.");
    }
    const hamIp = istek.headers.get("CF-Connecting-IP");
    const ortakCikis = anthropicCikisiMi(hamIp);
    const ipAnahtari = sinirAnahtari(hamIp);
    // Günlük tavan anahtarsız erişimin tavanıdır, bu yüzden yalnız açık kipte sayılır.
    // Öteki kiplerde anahtarsız istek zaten hizmet almaz; oturumlu kipte tavanın 429'u
    // girişi başlatan 401'in yerine geçer ve kimse oturum açamazdı.
    const gunlukVar = ortam.ERISIM_KIPI === "acik";
    const kova: GunlukKova = ortakCikis ? "anthropic" : "genel";
    const simdi = Date.now();
    // Günün tavanı bu yalıtımda dolmuş bilindiyse bağlara ve nesneye sorulmaz. Yalıtımın kendi
    // sayaçları yine ilerler: `disariKapali` onları okur, böylece dolu günde de sınırı aşan bir
    // kaynak dış doğrulama ucuna istek attıramaz.
    if (gunlukVar && gunlukDolu.get(kova) === Math.floor(simdi / GUN_MS)) {
      if (ortakCikis) await yalitimAnthropic.limit({ key: "anthropic" });
      else if ((await yalitimSiniri.limit({ key: ipAnahtari })).success) await yalitimKuresel.limit({ key: "kuresel" });
      return gunlukAsildi(lang, simdi);
    }
    if (ortakCikis) {
      // claude.ai kovası: IP ve genel ortak kova yerine yalnız bu kova sayar.
      if (!(await yalitimAnthropic.limit({ key: "anthropic" })).success) return sinirAsildi(lang, KURESEL_HATASI);
      const bag = ortam.ANTHROPIC_SINIRI ?? ortam.KURESEL_SINIR;
      if (bag && !(await bagaSor(bag, "anthropic"))) return kovaDoldu(ANTHROPIC_KOVASI, lang);
      return gunlukVar ? gunlukSay(kova, ortam, lang) : undefined;
    }
    if (!(await yalitimSiniri.limit({ key: ipAnahtari })).success) return engelle(ipAnahtari, lang);
    if (ortam.HIZ_SINIRI && !(await bagaSor(ortam.HIZ_SINIRI, ipAnahtari))) return engelle(ipAnahtari, lang);
    if (!(await yalitimKuresel.limit({ key: "kuresel" })).success) return sinirAsildi(lang, KURESEL_HATASI);
    if (ortam.KURESEL_SINIR && !(await bagaSor(ortam.KURESEL_SINIR, "kuresel"))) return kovaDoldu(KURESEL_KOVA, lang);
    if (!ortam.SINIR_SAYACI) return undefined;
    // Kesin IP sayacı: yalnız dakikalık sınırları geçen istek sorulur; cevap yoksa atlanır.
    // İki nesne sorgusu birlikte SAYAC_ZAMAN_ASIMI_MS içinde kalır: asılı bir nesne isteği
    // en çok o kadar bekletir.
    const sayacBasi = Date.now();
    if (gunlukVar && ipGunlukDolu.get(ipAnahtari) === Math.floor(simdi / GUN_MS)) return sinirAsildi(lang, IP_GUNLUK_HATASI, geceYarisina(simdi));
    const pay = gunlukVar ? tavanOku(ortam.GUNLUK_IP_PAYI, GUNLUK_IP_PAYI) : 0;
    const kesin = await kesinSayacaSor(ortam.SINIR_SAYACI, ipAnahtari, IP_SINIRI, SAYAC_ZAMAN_ASIMI_MS, pay);
    if (kesin && !kesin.kabul && kesin.gunluk) {
      if (ipGunlukDolu.size >= 10_000) ipGunlukDolu.clear();
      ipGunlukDolu.set(ipAnahtari, Math.floor(simdi / GUN_MS));
      return sinirAsildi(lang, IP_GUNLUK_HATASI, kesin.sonra || geceYarisina(simdi));
    }
    if (kesin && !kesin.kabul) return engelle(ipAnahtari, lang, kesin.sonra || 60);
    if (!kesin) sayacCevapVermedi();
    return gunlukVar ? gunlukSay(kova, ortam, lang, kesin === undefined, SAYAC_ZAMAN_ASIMI_MS - (Date.now() - sayacBasi)) : undefined;
  };
  /**
   * Doğrulama dışarı gidiyorsa istek, sayılacağı kovalardan biri doluysa
   * doğrulamaya sokulmaz: adres engelliyse ya da IP sayacı doluysa, ve
   * adresin kovası (genel ya da claude.ai kovası) doluysa. Böylece sınırı
   * aşılmış bir kova üzerinden dış uca istek attırılamaz. Bedeli: kova
   * doluyken geçerli belirteç taşıyan kullanıcı da o süre 429 alır.
   */
  const disariKapali = (istek: Request): boolean => {
    const hamIp = istek.headers.get("CF-Connecting-IP");
    if (anthropicCikisiMi(hamIp)) return kovaEngelliMi(ANTHROPIC_KOVASI) || yalitimAnthropic.dolu("anthropic");
    const ipAnahtari = sinirAnahtari(hamIp);
    return engelliMi(ipAnahtari) || yalitimSiniri.dolu(ipAnahtari)
      || kovaEngelliMi(KURESEL_KOVA) || yalitimKuresel.dolu("kuresel");
  };
  return async (istek, ortam) => {
    const url = new URL(istek.url);
    const lang = readerOf(undefined, headerLanguage(istek.headers.get("Accept-Language")));
    const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
    const acik = ortam.ERISIM_KIPI === "acik";
    if (ortam.ERISIM_KIPI === "oturumlu") return oturumluIsle(istek, ortam, url);
    if (url.pathname === "/") {
      return metinYaniti(200, y("Sarmal uzak MCP sunucusu", "Sarmal remote MCP server") + ` (${okuyucuNotu(duzen)}). ` + y("Uç nokta", "Endpoint") + ": POST /mcp"
        + (acik ? y(" (anahtarsız; IP başına sınırlı)\n", " (without a key; limited per IP address)\n") : y(" (Authorization: Bearer <anahtar>)\n", " (Authorization: Bearer <key>)\n")));
    }
    if (url.pathname !== "/mcp" && url.pathname !== "/mcp/") return metinYaniti(404, y("Bulunamadı\n", "Not found\n"));

    // Kimlik gövdeye dokunmadan karara bağlanır.
    const dogrulayici = dogrulayicilar(ortam);
    const yetki = istek.headers.get("Authorization");
    // Geçerli anahtar taşımayan her istek (anahtarsız, yanlış anahtarlı ya da ayarsız
    // sunucuya gelen) önce IP sınırına, sonra ortak sınıra sayılır.
    if (yetki !== null || !acik) {
      if (!dogrulayici) {
        const asim = await sinirla(istek, ortam);
        if (asim) return asim;
        if (acik) return erisimYok(lang);   // açık kipte anahtar beklenmiyor: gönderilen her anahtar yanlıştır
        return ayarEksik("ERISIM_ANAHTARI sırrı ya da DOGRULAMA_ADRESI ayarı gerekli.", lang);
      }
      if (dogrulayici.disariGider && disariKapali(istek)) return sinirAsildi(lang);
      if (!(await dogrulayici.dogrula(belirtecAl(yetki)))) return (await sinirla(istek, ortam)) ?? erisimYok(lang);
    } else {
      const asim = await sinirla(istek, ortam);
      if (asim) return asim;
    }
    return govdeIsle(istek, lang);
  };

  /** Geçerli anahtarlı ya da belirteçli isteğin gövdesini işler (üç kipte ortak). */
  async function govdeIsle(istek: Request, lang: Lang): Promise<Response> {
    const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
    const header = headerLanguage(istek.headers.get("Accept-Language"));
    if (istek.method !== "POST") return metinYaniti(405, y("Yalnız POST desteklenir\n", "Only POST is supported\n"), { Allow: "POST" });
    if (Number(istek.headers.get("Content-Length") ?? "0") > EN_BUYUK_GOVDE) return metinYaniti(413, y("İstek gövdesi 256 KB sınırını aşıyor\n", "The request body is over the limit of 256 KB\n"), { Connection: "close" });

    const ham = await govdeOku(istek);
    if (ham === undefined) return metinYaniti(413, y("İstek gövdesi 256 KB sınırını aşıyor\n", "The request body is over the limit of 256 KB\n"), { Connection: "close" });
    let govde: unknown;
    try {
      govde = JSON.parse(ham);
    } catch {
      return jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    const toplu = Array.isArray(govde);
    const mesajlar = (toplu ? govde : [govde]) as Istek[];
    if (toplu && mesajlar.length > EN_COK_TOPLU) {
      return jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32600, message: y(`Toplu istek en çok ${EN_COK_TOPLU} mesaj taşıyabilir.`, `A batch can carry at most ${EN_COK_TOPLU} messages.`) } }, 400);
    }
    const isle = duzen.motor ?? await motor();
    const cevaplar: Cevap[] = [];
    for (const m of mesajlar) {
      let c: Cevap | null;
      try { c = mesajIsle(m, isle, duzen.okuyucu, header); }
      catch (e) {
        // Ayrıntı yalnız günlüğe yazılır; istemci genel bir ileti alır.
        console.error("sarmal uzak: araç hatası", e);
        c = m?.id === undefined || m.id === null ? null : { jsonrpc: "2.0", id: m.id, error: { code: -32603, message: IC_HATA[lang] } };
      }
      if (c) cevaplar.push(c);
    }
    if (cevaplar.length === 0) return new Response(null, { status: 202, headers: ORTAK_BASLIK });
    return jsonYaniti(toplu ? cevaplar : cevaplar[0]);
  }

  /**
   * Oturumlu kip (OAuth 2.0 kaynak sunucusu). Belirteç taşımayan ya da geçersiz
   * belirteçli istek hız sınırına sayılır ve 401 alır; 401'in başlığı korunan
   * kaynak bilgisinin adresini taşır (RFC 9728 §5.1). Kapsamı yetmeyen belirteç
   * 403 alır. Ayar eksikse sunucu genel bir 503 döner; neyin eksik olduğu
   * yalnız sunucu günlüğüne yazılır.
   */
  async function oturumluIsle(istek: Request, ortam: Ortam, url: URL): Promise<Response> {
    const lang = readerOf(undefined, headerLanguage(istek.headers.get("Accept-Language")));
    const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
    const o = oturumAl(ortam);
    if (url.pathname === "/") {
      return metinYaniti(200, y(`Sarmal uzak MCP sunucusu (${okuyucuNotu(duzen)}). Uç nokta: POST /mcp (OAuth 2.0 erişim belirteci)\n`,
        `Sarmal remote MCP server (${okuyucuNotu(duzen)}). Endpoint: POST /mcp (OAuth 2.0 access token)\n`));
    }
    const bilgiYolu = url.pathname.startsWith("/.well-known/oauth-protected-resource");
    if (!bilgiYolu && url.pathname !== "/mcp" && url.pathname !== "/mcp/") return metinYaniti(404, y("Bulunamadı\n", "Not found\n"));
    if ("hata" in o) return ayarEksik(o.hata, lang);
    if (bilgiYolu) {
      if (!kaynakBilgisiYollari(o.ayar).has(url.pathname)) return metinYaniti(404, y("Bulunamadı\n", "Not found\n"));
      if (istek.method !== "GET" && istek.method !== "HEAD") return metinYaniti(405, y("Yalnız GET desteklenir\n", "Only GET is supported\n"), { Allow: "GET, HEAD" });
      return jsonYaniti(kaynakBilgisi(o.ayar), 200, { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" });
    }
    const sinir = (): Promise<Response | undefined> => sinirla(istek, ortam);
    const belirtec = belirtecAl(istek.headers.get("Authorization"));
    if (!belirtec) return (await sinir()) ?? oturumGerekli(o.ayar, lang);
    if (o.dogrulayici.disariGider && disariKapali(istek)) return sinirAsildi(lang);
    const sonuc = await o.dogrulayici.dogrula(belirtec);
    if (sonuc.durum === "gecersiz") return (await sinir()) ?? oturumGerekli(o.ayar, lang, "invalid_token");
    if (sonuc.durum === "yetersiz-kapsam") return (await sinir()) ?? kapsamYetmez(o.ayar, lang);
    if (o.kullaniciSayaci && !(await o.kullaniciSayaci.limit({ key: await sahipAnahtari(o.ayar, sonuc.ozne, belirtec, sonuc.istemci) })).success) {
      return sinirAsildi(lang, KULLANICI_HATASI);
    }
    return govdeIsle(istek, lang);
  }
}
