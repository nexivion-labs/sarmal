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
//   Kimlik iki kiptir (ERISIM_KIPI ayarı):
//     acik      → anahtarsız istek kabul edilir, IP başına hız sınırıyla (429);
//                 anahtar gönderen istek doğrulanır ve hız sınırına takılmaz;
//     anahtarli → (varsayılan) her istek geçerli anahtar ister.
//   Her iki kipte yanlış anahtar 403 alır. Hiçbir yanıt 401 değildir ve
//   /.well-known/oauth-protected-resource yayımlanmaz; böylece Claude bağlayıcıyı
//   eklerken OAuth akışına girmez. Doğrulama: dogrulayici.ts.
//
//   İki kabuk işleyiciyi sarar: worker.ts (Cloudflare Workers) ve sunucu.ts (Node).
// ═══════════════════════════════════════════════════════════════════════════

import type { Cevap, Istek } from "../mcp.ts";
import { belirtecAl, dogrulayiciKur, type DogrulamaOrtami, type Dogrulayici } from "./dogrulayici.ts";
import type { AracSonucu, IndeksOkuyucu } from "./indeks.ts";
import { uzakKokleriniAyarla } from "./kip.ts";
import { EN_BUYUK_GUNLUK_TAVAN, GUN_MS, PENCERE_MS, type GunlukIstegi, type GunlukKova, type SayacIstegi, type SayacYaniti } from "./sayac-nesnesi.ts";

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
 * Günlük tavanlar (UTC günü). Kesin sayaç bağı (SINIR_SAYACI) varsa dakikalık
 * sınırları geçen her anahtarsız istek kendi günlük kovasında da sayılır: genel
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
export interface Ortam extends DogrulamaOrtami {
  /** "acik" ya da "anahtarli" (varsayılan). */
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
   * anahtarsız istek önce IP nesnesine, sonra günlük nesneye (GUNLUK_NESNE_ADI)
   * sorulur. Nesneler bütün yalıtımlar ve konumlar için tek yerde saydığı için her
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
export const UZAK_ISKELET_NOTU = "Uzak kip salt okunurdur: `uret: true` verilse de dosya yazılmaz, yalnız önizleme döner. ";

/** Uzak kipte hiç sunulmayan araçlar ve nedenleri. */
const KAPALI_ARACLAR: Readonly<Record<string, string>> = {
  "durum-guncelle": "durum-guncelle uzak kipte kapalıdır, çünkü uzak sunucu depoya salt okunur erişir. Adım durumunu yerel Sarmal sunucusuyla ya da VS Code eklentisiyle güncelle.",
  "dogus": "dogus uzak kipte kapalıdır, çünkü uzak sunucu depoya dosya yazmaz. Doğuş paketini yerel Sarmal sunucusuyla üret.",
  "denetle-proje": "denetle-proje uzak kipte kapalıdır, çünkü tam denetim motorun komut satırını alt süreç olarak çalıştırır. Tek dosya için denetle aracını kullan; tam denetim için yerel sunucuyu ya da `node src/sarmal.ts denetle` komutunu kullan.",
};

const ERISIM_HATASI = "Erişim anahtarı eksik ya da yanlış. İstek `Authorization: Bearer <anahtar>` başlığını taşımalı.";
const SINIR_HATASI = "Bu adresten çok sık istek geldi; bir dakika sonra yeniden dene. Daha yüksek sınır için erişim anahtarıyla bağlan.";
const KURESEL_HATASI = "Sunucu şu anda çok yoğun; bir dakika sonra yeniden dene.";
const IP_GUNLUK_HATASI = "Bu adresin anahtarsız erişim için günlük payı doldu; pay her gün 00:00 UTC'de yenilenir. Daha yüksek sınır için erişim anahtarıyla bağlan.";
const GUNLUK_HATASI = "Sunucunun anahtarsız erişim için günlük tavanı doldu; tavan her gün 00:00 UTC'de yenilenir. Erişim anahtarıyla bağlanan istek bu tavana sayılmaz.";
const IC_HATA = "Sunucuda beklenmeyen bir hata oldu; isteği yeniden dene.";
/** Her yanıtta: tarayıcı içerik türünü tahmin etmesin. */
const ORTAK_BASLIK = { "X-Content-Type-Options": "nosniff" } as const;

const metinYaniti = (durum: number, metin: string, ek: Record<string, string> = {}): Response =>
  new Response(metin, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", ...ORTAK_BASLIK, ...ek } });
const jsonYaniti = (govde: unknown, durum = 200, ek: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(govde), { status: durum, headers: { "Content-Type": "application/json", ...ORTAK_BASLIK, ...ek } });

/** 403: JSON-RPC hata gövdesiyle; `WWW-Authenticate` başlığı taşımaz. */
export const erisimYok = (): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: ERISIM_HATASI } }, 403, { Connection: "close" });
/** 429: IP başına ya da ortak sınır aşıldı; gövde okunmadan döner. */
const sinirAsildi = (ileti = SINIR_HATASI, sonra = 60): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32029, message: ileti } }, 429, { "Retry-After": String(sonra) });
/** Günlük tavan doldu: Retry-After ertesi UTC gününün başına kadar saniye. */
/** 00:00 UTC'ye kalan saniye (Retry-After için). */
const geceYarisina = (simdi: number): number => Math.max(1, Math.ceil((GUN_MS - (simdi % GUN_MS)) / 1000));
const gunlukAsildi = (simdi: number): Response => sinirAsildi(GUNLUK_HATASI, geceYarisina(simdi));

export type Motor = (i: Istek) => Cevap | null;
let motorSozu: Promise<Motor> | undefined;
/** Motor ilk istekte içe alınır: kabuk uzak kipi açtıktan SONRA (stdio döngüsü kurulmaz). */
const motor = (): Promise<Motor> => (motorSozu ??= import("../mcp.ts").then((m) => m.isle));

const aracCevabi = (id: Istek["id"], sonuc: AracSonucu): Cevap => ({ jsonrpc: "2.0", id: id ?? null, result: sonuc });

/** Tek JSON-RPC mesajını uzak kip kurallarıyla işler. */
function mesajIsle(m: Istek, isle: Motor, okuyucu: IndeksOkuyucu): Cevap | null {
  if (m.method === "tools/call") {
    const p = (m.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const ad = p.name ?? "";
    const arg = p.arguments ?? {};
    const neden = KAPALI_ARACLAR[ad];
    if (neden) return aracCevabi(m.id, { content: [{ type: "text", text: `✖ ${neden}` }], isError: true });
    const indeksten = okuyucu.cagir(ad, arg);
    if (indeksten) {
      return aracCevabi(m.id, { ...indeksten, content: [...indeksten.content, { type: "text", text: okuyucu.notu() }] });
    }
    // Canlı araçlar depoya bakmaz; denetle { kaynak } taban kanonla denetlenir (dizin örtüsü uzakta yoktur).
    const canli: Record<string, unknown> = { ...arg };
    delete canli.dizin;
    delete canli.yol;
    return isle({ ...m, params: { ...p, arguments: canli } });
  }

  const cevap = isle(m);
  if (!cevap || !("result" in cevap)) return cevap;
  const depo = okuyucu.meta.depo;
  if (m.method === "tools/list") {
    const r = cevap.result as { tools: Array<{ name: string; description?: string; annotations?: Record<string, unknown>; inputSchema?: { properties?: Record<string, { description?: string }> } }> };
    r.tools = r.tools.filter((a) => !(a.name in KAPALI_ARACLAR));
    for (const a of r.tools) {
      // Uzak kipte iskelet `uret: true` ile bile diske yazmaz (indeks.ts yalnız önizleme döndürür);
      // ipucu ve açıklama bu davranışı beyan eder, yerel kipteki "yazar" ipucunu taşımaz.
      if (a.name === "iskelet") {
        const ipucu: Record<string, unknown> = { ...a.annotations, readOnlyHint: true };
        delete ipucu.destructiveHint;
        a.annotations = ipucu;
        a.description = UZAK_ISKELET_NOTU + (a.description ?? "");
      }
      const ozellik = a.inputSchema?.properties;
      if (ozellik?.dizin) ozellik.dizin.description = `Uzak kip: verilmez ya da "${depo}". ` + (ozellik.dizin.description ?? "");
      if (a.name === "denetle" && ozellik?.yol) ozellik.yol.description = `Uzak kip: ${depo} deposunda köke göre .sar yolu (ör. is/plan/faz/x.sar). ` + (ozellik.yol.description ?? "");
    }
  }
  if (m.method === "initialize") {
    const r = cevap.result as { instructions?: string };
    r.instructions = (r.instructions ?? "") + `\n\nUzak kip: bu Sarmal sunucusu ${depo} deposunun ön-hesaplı indeksini salt okunur sunar `
      + `(işleme ${okuyucu.meta.islem.slice(0, 7)} · ${okuyucu.meta.zaman}). \`dizin\` alanını verme ya da "${depo}" ver. `
      + `Burada olmayan araçlar: ${Object.keys(KAPALI_ARACLAR).join(", ")}.`;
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

/** Kabuğun düzeniyle bir Request → Response işleyicisi kurar. */
export function uzakIsleyici(duzen: UzakDuzen): (istek: Request, ortam: Ortam) => Promise<Response> {
  uzakKokleriniAyarla([duzen.kanonKoku]);
  const dogrulayicilar = new WeakMap<object, Dogrulayici | undefined>();
  // İki katmanlı sınır. Cloudflare'in hız sınırı bağı sayacı her makinede yerel
  // önbellekte tutar ve konumla arka planda, gecikmeli eşler; belgesi onu
  // "izin verici, sonunda tutarlı" diye tanımlar. Üretimde ölçülen belirti
  // (2026-12-12): tek adresten art arda 41 istek, dakikada 10 sınırına rağmen
  // hepsi geçti. Bu yüzden her istek önce yalıtımın kendi kesin sayacına sorulur
  // (aynı yalıtıma düşen ani yığın 11. istekte durur), sonra bağa (yalıtımlar ve
  // makineler arası, gecikmeli). Katmanlar ancak birlikte geçilir.
  // İsteğe bağlı üçüncü katman SINIR_SAYACI bağıdır (Durable Object): her IP için
  // tek bir nesne sayar, bu yüzden her isteğe yeni bağlantı açan istemci de 11.
  // istekte durur. Aynı bağ günün tavanını tek bir günlük nesnede sayar. Dakikalık
  // ortak sınır nesneye sorulmaz; nesneler yalnız dakikalık sınırları geçmiş istekte
  // sorulur, böylece nesne payı en çok günlük tavanlar kadar harcanır.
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
  const engelle = (anahtar: string, sonra = 60): Response => {
    if (engelliler.size >= 10_000) engelliler.clear();
    engelliler.set(anahtar, Date.now() + Math.max(ENGEL_SURESI, sonra * 1000));
    return sinirAsildi(SINIR_HATASI, sonra);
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
  const gunlukSay = async (kova: GunlukKova, ortam: Ortam, zatenCevapsiz = false, zamanAsimi = SAYAC_ZAMAN_ASIMI_MS): Promise<Response | undefined> => {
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
    return gunlukAsildi(simdi);
  };
  return async (istek, ortam) => {
    const url = new URL(istek.url);
    const acik = ortam.ERISIM_KIPI === "acik";
    if (url.pathname === "/") {
      return metinYaniti(200, `Sarmal uzak MCP sunucusu (${okuyucuNotu(duzen)}). Uç nokta: POST /mcp`
        + (acik ? " (anahtarsız; IP başına sınırlı)\n" : " (Authorization: Bearer <anahtar>)\n"));
    }
    if (url.pathname !== "/mcp" && url.pathname !== "/mcp/") return metinYaniti(404, "Bulunamadı\n");

    // Kimlik gövdeye dokunmadan karara bağlanır.
    if (!dogrulayicilar.has(ortam)) dogrulayicilar.set(ortam, dogrulayiciKur(ortam));
    const dogrulayici = dogrulayicilar.get(ortam);
    const yetki = istek.headers.get("Authorization");
    // Geçerli anahtar taşımayan her istek (anahtarsız, yanlış anahtarlı ya da ayarsız
    // sunucuya gelen) önce IP sınırına, sonra ortak sınıra sayılır.
    const hamIp = istek.headers.get("CF-Connecting-IP");
    const ipAnahtari = sinirAnahtari(hamIp);
    const ortakCikis = anthropicCikisiMi(hamIp);
    const sinirla = async (): Promise<Response | undefined> => {
      if (duzen.bagBeklenir && acik && !bagUyarisiYazildi) {
        // Kesin sayaç (SINIR_SAYACI) isteğe bağlıdır ve varsayılan yapılandırmada yoktur; eksikliği uyarı sayılmaz.
        const eksik = (["HIZ_SINIRI", "KURESEL_SINIR"] as const).filter((b) => !ortam[b]);
        if (eksik.length > 0) {
          bagUyarisiYazildi = true;
          console.warn(`sarmal uzak: hız sınırı bağı yok (${eksik.join(" / ")}); eksik katman yerine öteki katmanlar sayıyor.`);
        }
      }
      const kova: GunlukKova = ortakCikis ? "anthropic" : "genel";
      // Günün tavanı bu yalıtımda dolmuş bilindiyse hiçbir sayaca (nesne dâhil) sorulmaz.
      const simdi = Date.now();
      if (gunlukDolu.get(kova) === Math.floor(simdi / GUN_MS)) return gunlukAsildi(simdi);
      if (ortakCikis) {
        // claude.ai kovası: IP ve genel ortak kova yerine yalnız bu kova sayar.
        if (!(await yalitimAnthropic.limit({ key: "anthropic" })).success) return sinirAsildi(KURESEL_HATASI);
        const bag = ortam.ANTHROPIC_SINIRI ?? ortam.KURESEL_SINIR;
        if (bag && !(await bagaSor(bag, "anthropic"))) return sinirAsildi(KURESEL_HATASI);
        return gunlukSay(kova, ortam);
      }
      if (!(await yalitimSiniri.limit({ key: ipAnahtari })).success) return engelle(ipAnahtari);
      if (ortam.HIZ_SINIRI && !(await bagaSor(ortam.HIZ_SINIRI, ipAnahtari))) return engelle(ipAnahtari);
      if (!(await yalitimKuresel.limit({ key: "kuresel" })).success) return sinirAsildi(KURESEL_HATASI);
      if (ortam.KURESEL_SINIR && !(await bagaSor(ortam.KURESEL_SINIR, "kuresel"))) return sinirAsildi(KURESEL_HATASI);
      // Kesin IP sayacı: yalnız dakikalık sınırları geçen istek sorulur; cevap yoksa atlanır.
      // İki nesne sorgusu birlikte SAYAC_ZAMAN_ASIMI_MS içinde kalır: asılı bir nesne isteği
      // en çok o kadar bekletir.
      let kesinCevapsiz = false;
      const sayacBasi = Date.now();
      if (ortam.SINIR_SAYACI) {
        if (ipGunlukDolu.get(ipAnahtari) === Math.floor(simdi / GUN_MS)) return sinirAsildi(IP_GUNLUK_HATASI, geceYarisina(simdi));
        const pay = tavanOku(ortam.GUNLUK_IP_PAYI, GUNLUK_IP_PAYI);
        const kesin = await kesinSayacaSor(ortam.SINIR_SAYACI, ipAnahtari, IP_SINIRI, SAYAC_ZAMAN_ASIMI_MS, pay);
        if (kesin && !kesin.kabul && kesin.gunluk) {
          if (ipGunlukDolu.size >= 10_000) ipGunlukDolu.clear();
          ipGunlukDolu.set(ipAnahtari, Math.floor(simdi / GUN_MS));
          return sinirAsildi(IP_GUNLUK_HATASI, kesin.sonra || geceYarisina(simdi));
        }
        if (kesin && !kesin.kabul) return engelle(ipAnahtari, kesin.sonra || 60);
        if (!kesin) { sayacCevapVermedi(); kesinCevapsiz = true; }
      }
      return gunlukSay(kova, ortam, kesinCevapsiz, SAYAC_ZAMAN_ASIMI_MS - (Date.now() - sayacBasi));
    };
    if (yetki !== null || !acik) {
      if (!dogrulayici) {
        const asim = await sinirla();
        if (asim) return asim;
        if (acik) return erisimYok();   // açık kipte anahtar beklenmiyor: gönderilen her anahtar yanlıştır
        return metinYaniti(503, "Sunucu ayarlanmadı: ERISIM_ANAHTARI sırrı ya da DOGRULAMA_ADRESI ayarı gerekli.\n");
      }
      if (dogrulayici.disariGider && (engelliMi(ipAnahtari) || yalitimSiniri.dolu(ipAnahtari))) return sinirAsildi();
      if (!(await dogrulayici.dogrula(belirtecAl(yetki)))) return (await sinirla()) ?? erisimYok();
    } else {
      const asim = await sinirla();
      if (asim) return asim;
    }
    if (istek.method !== "POST") return metinYaniti(405, "Yalnız POST desteklenir\n", { Allow: "POST" });
    if (Number(istek.headers.get("Content-Length") ?? "0") > EN_BUYUK_GOVDE) return metinYaniti(413, "İstek gövdesi 256 KB sınırını aşıyor\n", { Connection: "close" });

    const ham = await govdeOku(istek);
    if (ham === undefined) return metinYaniti(413, "İstek gövdesi 256 KB sınırını aşıyor\n", { Connection: "close" });
    let govde: unknown;
    try {
      govde = JSON.parse(ham);
    } catch {
      return jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    const toplu = Array.isArray(govde);
    const mesajlar = (toplu ? govde : [govde]) as Istek[];
    if (toplu && mesajlar.length > EN_COK_TOPLU) {
      return jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32600, message: `Toplu istek en çok ${EN_COK_TOPLU} mesaj taşıyabilir.` } }, 400);
    }
    const isle = duzen.motor ?? await motor();
    const cevaplar: Cevap[] = [];
    for (const m of mesajlar) {
      let c: Cevap | null;
      try { c = mesajIsle(m, isle, duzen.okuyucu); }
      catch (e) {
        // Ayrıntı yalnız günlüğe yazılır; istemci genel bir ileti alır.
        console.error("sarmal uzak: araç hatası", e);
        c = m?.id === undefined || m.id === null ? null : { jsonrpc: "2.0", id: m.id, error: { code: -32603, message: IC_HATA } };
      }
      if (c) cevaplar.push(c);
    }
    if (cevaplar.length === 0) return new Response(null, { status: 202, headers: ORTAK_BASLIK });
    return jsonYaniti(toplu ? cevaplar : cevaplar[0]);
  };
}
