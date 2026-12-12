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
import { belirtecAl, dogrulayiciKur, type DogrulamaOrtami, type Dogrulayici } from "./dogrulayici.ts";
import {
  kaynakBilgisi, kaynakBilgisiYollari, oturumAyariCoz, oturumDogrulayiciKur, yetkiBasligi,
  type DogrulayiciSecenek, type OturumAyari, type OturumDogrulayici, type OturumOrtami,
} from "./oturum.ts";
import type { AracSonucu, IndeksOkuyucu } from "./indeks.ts";
import { uzakKokleriniAyarla } from "./kip.ts";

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
}

/** Cloudflare'in hız sınırı bağının (ratelimits) yüzü; Node kabuğu ve sınamalar bellekHizSiniri kullanır. */
export interface HizSiniri {
  limit(secenek: { key: string }): Promise<{ success: boolean }>;
}

/** Cloudflare'in worker'a verdiği ortam (sırlar, vars ve bağlar); Node kabuğu da aynısını kurar. */
export interface Ortam extends DogrulamaOrtami, OturumOrtami {
  /** "acik", "anahtarli" (varsayılan) ya da "oturumlu". */
  readonly ERISIM_KIPI?: string;
  /** Anahtarsız isteklerin IP başına sınırı; verilmezse yalıtım içi bellek sınırı (dakikada IP_SINIRI) kullanılır. */
  readonly HIZ_SINIRI?: HizSiniri;
  /** Bütün anahtarsız isteklerin ortak sınırı (Workers'ta konum başına); verilmezse dakikada KURESEL_SINIR. */
  readonly KURESEL_SINIR?: HizSiniri;
}

/**
 * Yalıtım (ya da süreç) içinde tutulan basit pencere sınırı: her anahtara
 * `sure` milisaniyede en çok `sinir` istek. Bellek, `enCokAnahtar` aşılınca boşaltılır.
 */
export function bellekHizSiniri(sinir = IP_SINIRI, sure = 60_000, enCokAnahtar = 10_000): HizSiniri {
  const sayac = new Map<string, { bas: number; n: number }>();
  return {
    limit({ key }) {
      const simdi = Date.now();
      let k = sayac.get(key);
      if (!k || simdi - k.bas >= sure) {
        if (!k && sayac.size >= enCokAnahtar) sayac.clear();
        k = { bas: simdi, n: 0 };
        sayac.set(key, k);
      }
      k.n++;
      return Promise.resolve({ success: k.n <= sinir });
    },
  };
}

/**
 * Hız sınırının anahtarı. IPv6'da bir kişi bütün bir /64 bloğuna sahip olabildiği
 * için anahtar bloğun önekidir; IPv4'e eşlenmiş IPv6 adresi IPv4 sayılır.
 */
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

/** Uzak kipte hiç sunulmayan araçlar ve nedenleri. */
const KAPALI_ARACLAR: Readonly<Record<string, string>> = {
  "durum-guncelle": "durum-guncelle uzak kipte kapalıdır, çünkü uzak sunucu depoya salt okunur erişir. Adım durumunu yerel Sarmal sunucusuyla ya da VS Code eklentisiyle güncelle.",
  "dogus": "dogus uzak kipte kapalıdır, çünkü uzak sunucu depoya dosya yazmaz. Doğuş paketini yerel Sarmal sunucusuyla üret.",
  "denetle-proje": "denetle-proje uzak kipte kapalıdır, çünkü tam denetim motorun komut satırını alt süreç olarak çalıştırır. Tek dosya için denetle aracını kullan; tam denetim için yerel sunucuyu ya da `node src/sarmal.ts denetle` komutunu kullan.",
};

const OTURUM_HATASI = "Bu sunucu oturum açılmasını istiyor. Bağlayıcıyı yeniden bağla ve hesabınla giriş yap.";
const KAPSAM_HATASI = "Belirteç bu sunucuyu okuma iznini taşımıyor. Bağlayıcıyı yeniden bağla ve okuma iznini ver.";
const ERISIM_HATASI = "Erişim anahtarı eksik ya da yanlış. İstek `Authorization: Bearer <anahtar>` başlığını taşımalı.";
const SINIR_HATASI = "Bu adresten çok sık istek geldi; bir dakika sonra yeniden dene. Daha yüksek sınır için erişim anahtarıyla bağlan.";
const KURESEL_HATASI = "Sunucu şu anda çok yoğun; bir dakika sonra yeniden dene.";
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
const sinirAsildi = (ileti = SINIR_HATASI): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32029, message: ileti } }, 429, { "Retry-After": "60" });

const KULLANICI_HATASI = "Bu hesap için dakikalık istek sınırı aşıldı; bir dakika sonra yeniden dene.";

/**
 * Kullanıcı sınırının anahtarı: yayıncı ve sub. sub taşımayan belirteçte
 * belirtecin SHA-256 özeti kullanılır; belirtecin kendisi bellekte tutulmaz.
 */
async function sahipAnahtari(ayar: OturumAyari, ozne: string | undefined, belirtec: string): Promise<string> {
  if (ozne) return `sub ${ayar.yayinci} ${ozne}`;
  const ozet = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(belirtec)));
  return `belirtec ${Array.from(ozet, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** 401 (oturumlu kip): korunan kaynak bilgisinin adresini `WWW-Authenticate` başlığında taşır. */
const oturumGerekli = (ayar: OturumAyari, hata?: "invalid_token"): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: OTURUM_HATASI } }, 401, { "WWW-Authenticate": yetkiBasligi(ayar, hata) });
/** 403 (oturumlu kip): belirteç geçerli fakat kapsamı yetmiyor. */
const kapsamYetmez = (ayar: OturumAyari): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: KAPSAM_HATASI } }, 403, { "WWW-Authenticate": yetkiBasligi(ayar, "insufficient_scope") });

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
    const r = cevap.result as { tools: Array<{ name: string; annotations?: Record<string, unknown>; inputSchema?: { properties?: Record<string, { description?: string }> } }> };
    r.tools = r.tools.filter((a) => !(a.name in KAPALI_ARACLAR));
    for (const a of r.tools) {
      // Uzak kip hiçbir dosyaya yazmaz (iskelet burada yalnız önizler); etiket de bunu söyler.
      const { destructiveHint: _yikici, ...kalan } = a.annotations ?? {};
      a.annotations = { ...kalan, readOnlyHint: true };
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

/** Ayarı eksik sunucunun istemciye verdiği tek ileti; ayar adı taşımaz. */
export const AYAR_EKSIK_ILETISI = "Sunucu henüz ayarlanmadı. Ayrıntı sunucu günlüğündedir.\n";

/** Kabuğun düzeniyle bir Request → Response işleyicisi kurar. */
export function uzakIsleyici(duzen: UzakDuzen): (istek: Request, ortam: Ortam) => Promise<Response> {
  uzakKokleriniAyarla([duzen.kanonKoku]);
  const dogrulayicilar = new WeakMap<object, Dogrulayici | undefined>();
  // Eksik ayar istemciye adıyla söylenmez: hangi sırrın ya da ayarın eksik
  // olduğu saldırgana sunucunun nasıl kurulduğunu anlatır. Ayrıntı yalnız
  // günlüğe, her ileti yalıtım başına bir kez yazılır.
  const yazilanAyarHatalari = new Set<string>();
  const ayarEksik = (ayrinti: string): Response => {
    if (!yazilanAyarHatalari.has(ayrinti) && yazilanAyarHatalari.size < 100) {
      yazilanAyarHatalari.add(ayrinti);
      console.error(`sarmal uzak: sunucu ayarlanmadı: ${ayrinti}`);
    }
    return metinYaniti(503, AYAR_EKSIK_ILETISI);
  };
  type Oturum = { ayar: OturumAyari; dogrulayici: OturumDogrulayici; kullaniciSayaci?: HizSiniri };
  const oturumlar = new WeakMap<object, Oturum | { hata: string }>();
  const oturumAl = (ortam: Ortam) => {
    let o = oturumlar.get(ortam);
    if (!o) {
      const ayar = oturumAyariCoz(ortam);
      o = "hata" in ayar ? ayar : {
        ayar, dogrulayici: oturumDogrulayiciKur(ayar, duzen.oturum),
        kullaniciSayaci: ayar.kullaniciSiniri > 0 ? bellekHizSiniri(ayar.kullaniciSiniri) : undefined,
      };
      oturumlar.set(ortam, o);
    }
    return o;
  };
  const yedekSinir = bellekHizSiniri(IP_SINIRI);
  const yedekKuresel = bellekHizSiniri(KURESEL_SINIR);
  // IP sınırını aşmış adresin süresi dolana kadar (yalıtım içi) bitiş anı.
  // Doğrulayıcı her istekte dışarıya gidiyorsa (iç gözlem, DOGRULAMA_ADRESI) bu
  // adresten gelen kimlikli istek doğrulamaya sokulmadan 429 alır; böylece
  // sınırı aşan bir kaynak dış uca istek attıramaz. Yerel doğrulayıcılarda
  // (sabit anahtar, JWT) geçerli kimlik sınıra takılmaz; JWT'nin JWKS okuması
  // zaten aralıkla sınırlıdır (oturum.ts).
  const engelliler = new Map<string, number>();
  const ENGEL_SURESI = 60_000;
  const ipAnahtari = (istek: Request): string => sinirAnahtari(istek.headers.get("CF-Connecting-IP"));
  const engelliMi = (istek: Request): boolean => {
    const bitis = engelliler.get(ipAnahtari(istek));
    if (bitis === undefined) return false;
    if (Date.now() < bitis) return true;
    engelliler.delete(ipAnahtari(istek));
    return false;
  };
  /** Geçerli kimlik taşımayan isteği IP ve ortak sınıra sayar; aşılan sınırda 429 döner. */
  const sinirla = async (istek: Request, ortam: Ortam): Promise<Response | undefined> => {
    const anahtar = ipAnahtari(istek);
    if (!(await (ortam.HIZ_SINIRI ?? yedekSinir).limit({ key: anahtar })).success) {
      if (engelliler.size >= 10_000) engelliler.clear();
      engelliler.set(anahtar, Date.now() + ENGEL_SURESI);
      return sinirAsildi();
    }
    if (!(await (ortam.KURESEL_SINIR ?? yedekKuresel).limit({ key: "kuresel" })).success) return sinirAsildi(KURESEL_HATASI);
    return undefined;
  };
  return async (istek, ortam) => {
    const url = new URL(istek.url);
    const acik = ortam.ERISIM_KIPI === "acik";
    if (ortam.ERISIM_KIPI === "oturumlu") return oturumluIsle(istek, ortam, url);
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
    if (yetki !== null || !acik) {
      if (!dogrulayici) {
        const asim = await sinirla(istek, ortam);
        if (asim) return asim;
        if (acik) return erisimYok();   // açık kipte anahtar beklenmiyor: gönderilen her anahtar yanlıştır
        return ayarEksik("ERISIM_ANAHTARI sırrı ya da DOGRULAMA_ADRESI ayarı gerekli.");
      }
      if (dogrulayici.disariGider && engelliMi(istek)) return sinirAsildi();
      if (!(await dogrulayici.dogrula(belirtecAl(yetki)))) return (await sinirla(istek, ortam)) ?? erisimYok();
    } else {
      const asim = await sinirla(istek, ortam);
      if (asim) return asim;
    }
    return govdeIsle(istek);
  };

  /** Geçerli anahtarlı ya da belirteçli isteğin gövdesini işler (üç kipte ortak). */
  async function govdeIsle(istek: Request): Promise<Response> {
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
  }

  /**
   * Oturumlu kip (OAuth 2.0 kaynak sunucusu). Belirteç taşımayan ya da geçersiz
   * belirteçli istek hız sınırına sayılır ve 401 alır; 401'in başlığı korunan
   * kaynak bilgisinin adresini taşır (RFC 9728 §5.1). Kapsamı yetmeyen belirteç
   * 403 alır. Ayar eksikse sunucu genel bir 503 döner; neyin eksik olduğu
   * yalnız sunucu günlüğüne yazılır.
   */
  async function oturumluIsle(istek: Request, ortam: Ortam, url: URL): Promise<Response> {
    const o = oturumAl(ortam);
    if (url.pathname === "/") {
      return metinYaniti(200, `Sarmal uzak MCP sunucusu (${okuyucuNotu(duzen)}). Uç nokta: POST /mcp (OAuth 2.0 erişim belirteci)\n`);
    }
    const bilgiYolu = url.pathname.startsWith("/.well-known/oauth-protected-resource");
    if (!bilgiYolu && url.pathname !== "/mcp" && url.pathname !== "/mcp/") return metinYaniti(404, "Bulunamadı\n");
    if ("hata" in o) return ayarEksik(o.hata);
    if (bilgiYolu) {
      if (!kaynakBilgisiYollari(o.ayar).has(url.pathname)) return metinYaniti(404, "Bulunamadı\n");
      if (istek.method !== "GET" && istek.method !== "HEAD") return metinYaniti(405, "Yalnız GET desteklenir\n", { Allow: "GET, HEAD" });
      return jsonYaniti(kaynakBilgisi(o.ayar), 200, { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" });
    }
    const sinir = (): Promise<Response | undefined> => sinirla(istek, ortam);
    const belirtec = belirtecAl(istek.headers.get("Authorization"));
    if (!belirtec) return (await sinir()) ?? oturumGerekli(o.ayar);
    if (o.dogrulayici.disariGider && engelliMi(istek)) return sinirAsildi();
    const sonuc = await o.dogrulayici.dogrula(belirtec);
    if (sonuc.durum === "gecersiz") return (await sinir()) ?? oturumGerekli(o.ayar, "invalid_token");
    if (sonuc.durum === "yetersiz-kapsam") return (await sinir()) ?? kapsamYetmez(o.ayar);
    if (o.kullaniciSayaci && !(await o.kullaniciSayaci.limit({ key: await sahipAnahtari(o.ayar, sonuc.ozne, belirtec) })).success) {
      return sinirAsildi(KULLANICI_HATASI);
    }
    return govdeIsle(istek);
  }
}
