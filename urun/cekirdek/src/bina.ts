// ═══════════════════════════════════════════════════════════════════════════
// bina.ts — 🏢 ÇALIŞMA ALANININ KATLARI VE LOGOSU (PNL-A31 · saf çekirdek)
//
//   Founder 2026-11-04: çok ofisli bir çalışma alanı panelde bir bina gibi
//   görünür. Kat, Kitaplık düğümünün isteğe bağlı `kat:` alanıyla ilan edilir ve
//   klasörler yerinden oynamaz; katsız Kitaplıklar bina dışında kalır. Founder
//   2026-12-30: kat sıfır zemin katıdır ve bütün ofislerin dayandığı ortak omurgayı
//   taşır (IKD-BIN-A04). Founder 2026-12-31: bina gerçek bir bina gibi okunur;
//   ilan edilen en üst kat yönetim katıdır, zeminle onun arasındaki katlar çalışan
//   ofislerdir (IKD-BIN-A10). Logo ÇalışmaAlanı
//   düğümünün isteğe bağlı `logo:` alanıdır ve çalışma alanı köküne göreli bir
//   SVG dosyasını gösterir.
//
//   Bu dosya üç şeyin TEK EVİDİR ve ne diske ne de VS Code'a dokunur:
//     1. Binanın okunması: ÇalışmaAlanı kökünün Kitaplık ilanları, çözülmüş
//        dizinleri ve her birinin etkin katı (kendi katı ya da en yakın katlı
//        atasının katı). Yol haritası, Tren şeması ve motor aynı okumayı kullanır.
//     2. Kat kusurları: katlı bir Kitaplığın başka bir katlı Kitaplığın içinde
//        yaşaması ve sıfırdan küçük kat değeri (`geçersiz-kat` tanısı).
//     3. Logonun güvenlik kararı: yol kökün dışına çıkamaz, yalnız `.svg` kabul
//        edilir ve içerik betik ya da dış kaynak taşıyorsa logo GÖSTERİLMEZ
//        (`geçersiz-logo` tanısı). Süzgeç içeriği onarmaz, reddeder: onarılmış bir
//        SVG kullanıcının yazmadığı bir resimdir ve onarımın kaçırdığı her yol bir
//        açıktır. Webview ayrıca logoyu `<img>` içinde veri adresiyle gösterir ve
//        tarayıcı o bağlamda betik koşturmaz; iki savunma birbirinin yedeğidir.
//
//   Dosya okuma dışarıdan verilir (`oku`, `gercekYol`), böylece motor ile eklenti
//   aynı kararı verir ve nöbet diske dokunmadan sınar.
// ═══════════════════════════════════════════════════════════════════════════

import type { Dugum, Param, Program } from "./sozdizim.ts";
import { degerMetni } from "./yolcoz.ts";
import { toUpper, wordFor } from "./vocabulary.ts";
import { ilkDilParcasi } from "./baslik.ts";
import type { Lang } from "./vocabulary.ts";

/** Binanın bir Kitaplık ilanı: çözülmüş dizini, kendi katı ve etkin katı. */
export interface BinaKitapligi {
  kod: string;
  /** Görünen ad: `ad` alanı, yoksa `ne` metninin ilk cümlesi, o da yoksa kod. */
  ad: string;
  /** İlanın `ne` metni (bina dışı klasör satırının ipucu alanın kuralını buradan okur). */
  ne?: string;
  /** Çalışma alanı köküne göre çözülmüş dizin (eğik çizgiyle, sonda ayraçsız). */
  dizin: string;
  /** İlanın kendi `kat:` değeri (geçerliyse). */
  kendiKati?: number;
  /** Etkin kat: kendi katı ya da en yakın katlı atasının katı; katsızsa tanımsız. */
  kat?: number;
  /** İlan sırası (kaynakta baştan sona); kat bandında projelerin sırası buradan gelir. */
  sira: number;
  satir: number;
  /** Kitaplığın doğrudan içinde ilan edilmiş Profil (müşteri düzeyindeki kimlik kartı gibi). */
  profil?: BinaProfili;
}

/**
 * 🪪 Bir Profil düğümünün bina ağacının okuduğu yüzü (TIP-1.17): kimliği, adı ve kişiler listesindeki
 * ilk kişinin hitabı. Profil kişileri yalnız hitap, rol ve sorumlulukla taşır; ad soyad alanı yoktur,
 * dolayısıyla kişinin görünen adı hitaptır.
 */
export interface BinaProfili {
  kod: string;
  ad: string;
  /** Kişiler listesindeki ilk kişinin hitabı; kişi yazılmamışsa tanımsız. */
  kisi?: string;
}

/** Bir Profil düğümünü okur; düğüm Profil değilse tanımsız döner. */
export function profilOku(d: Dugum): BinaProfili | undefined {
  if (d.tur !== "widget" || d.ad !== "Profil") return undefined;
  const kod = metin(d, "kod");
  let kisi: string | undefined;
  for (const o of alan(d, "kişiler")?.deger.ogeler ?? []) {
    const hitap = o.tur === "harita" ? (o.ciftler ?? []).find((c) => c.ad === "hitap") : undefined;
    const m = hitap ? degerMetni(hitap.deger).trim() : "";
    if (m) { kisi = m; break; }
  }
  return { kod, ad: metin(d, "ad") || kod, ...(kisi ? { kisi } : {}) };
}

/** Bir düğümün doğrudan çocukları arasındaki ilk Profil. */
function cocukProfili(d: Dugum): BinaProfili | undefined {
  for (const c of d.cocuklar) { const p = profilOku(c); if (p) return p; }
  return undefined;
}

/**
 * Bir proje giriş dosyasının kimlik kartı: kök Proje (ya da Uygulama) düğümünün doğrudan içindeki ya
 * da dosyanın tepesindeki ilk Profil. Proje kökünde tek Profil bulunur (`profil-çift`).
 */
export function projeProfili(program: Program): BinaProfili | undefined {
  for (const d of program.bildirimler) {
    const p = profilOku(d);
    if (p) return p;
    if (d.tur === "widget" && (d.ad === "Proje" || d.ad === "Uygulama")) {
      const ic = cocukProfili(d);
      if (ic) return ic;
    }
  }
  return undefined;
}

/** Bir ÇalışmaAlanı kökünün bina okuması. */
export interface Bina {
  kod: string;
  ad: string;
  /** Giriş dosyasının dizini (ÇalışmaAlanı kökü). */
  kokDizin: string;
  /**
   * Çalışma alanının kendi öz kitaplığının dizinleri; bina görünümünde yer almazlar (IKD-EDT-A07). Türkçe klasör her zaman
   * sayılır; İngilizce klasör yalnız tip işaretçisinin rafını ilan ediyorsa sayılır, böylece aynı adı taşıyan sıradan bir
   * kitaplık gizlenmez.
   * The folders of the workspace's own core library; they are not part of the building view. The Turkish folder always
   * counts; the English one only when it declares the shelf of the type pointer, so an ordinary library with the same
   * name is never hidden.
   */
  ozDizinleri?: string[];
  /** `logo:` alanı yazılmışsa ham değeri ve konumu. */
  logo?: { yol: string; satir: number; sutun: number };
  kitapliklar: BinaKitapligi[];
  /** Kullanılan katlar, artan sırayla (boşsa bina katsızdır); panel bunları bina gibi azalan sırayla çizer (IKD-BIN-E07). / The floors in use, in rising order; the panel draws them in falling order, like a building. */
  katlar: number[];
  /** Yönetim katı: ilan edilen en üst kat; zeminden başka kat yoksa tanımsızdır (IKD-BIN-A10). / The management floor: the highest declared floor. */
  yonetimKati?: number;
}

/** `geçersiz-kat` kusuru. */
export interface KatKusuru {
  kimlik: string;
  kat: string;
  neden: "iç-içe" | "negatif";
  /** İç içe kusurda katlı atanın kodu ve katı. */
  ust?: string;
  ustKat?: number;
  satir: number;
  sutun: number;
}

const alan = (d: Dugum, ad: string): Param | undefined =>
  d.parametreler.find((p) => p.ad === ad) ?? d.ozellikler.find((p) => p.ad === ad);
const metin = (d: Dugum, ad: string): string => { const p = alan(d, ad); return p ? degerMetni(p.deger).trim() : ""; };

/** Yol yazımını tek biçime indirir: ters eğik çizgi düz olur, `.` ve `..` çözülür, sondaki ayraç atılır. */
export function yolDuzle(yol: string): string {
  const parcalar: string[] = [];
  const s = yol.replace(/\\/g, "/");
  const mutlak = s.startsWith("/");
  for (const p of s.split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") parcalar.pop(); else parcalar.push(p);
  }
  return (mutlak ? "/" : "") + parcalar.join("/");
}

/** `dizin` yolu `yol`u kapsıyor mu (kendisi dâhil; ad benzerliği taşıyan kardeş kapsanmaz)? */
export function dizinKapsar(dizin: string, yol: string): boolean {
  const d = yolDuzle(dizin), y = yolDuzle(yol);
  return y === d || y.startsWith(d === "/" ? "/" : `${d}/`);
}

/** Zemin katı: bütün ofislerin dayandığı ortak omurga (MIM-3.2 · IKD-BIN-A04). / The ground floor: the backbone every office stands on. */
export const ZEMIN_KATI = 0;
/**
 * Yönetim katı binada ilan edilen en üst kattır (MIM-3.2 · Founder kararı 2026-12-31 · IKD-BIN-A10): bina gibi okunur,
 * yönetim en üstte, ofisler onun altındaki katlarda, zemin en altta durur. Zeminden başka kat ilan edilmemişse
 * binanın yönetim katı yoktur.
 * The management floor is the highest floor declared in the building: it reads like a real building, with the
 * management on top, the offices on the floors below it and the ground floor at the bottom. A building that
 * declares no floor but the ground floor has no management floor.
 */
export function yonetimKatiBul(katlar: readonly number[]): number | undefined {
  const ust = katlar.filter((k) => k !== ZEMIN_KATI);
  return ust.length ? Math.max(...ust) : undefined;
}

/** Kat değeri: sıfır ya da pozitif tam sayı ise sayı, değilse tanımsız; sıfır zemin katıdır. / Zero or a positive whole number; zero is the ground floor. */
export function katDegeri(ham: string): number | undefined {
  return /^\d+$/.test(ham) ? Number(ham) : undefined;
}

/**
 * Çalışma alanının kendi öz kitaplığının klasörü ve tip işaretçisinin rafı, iki dilde (IKD-EDT-A07). Türkçe adlar doğuş
 * düzeninin işaretçi yolundan, İngilizceleri ortak sözlükteki karşılığından okunur; ad başka hiçbir yerde yazılmaz.
 * The folder of the workspace's own core library and the shelf of its type pointer, in both languages. The Turkish names
 * come from the pointer path of the birth layout, the English ones from its entry in the shared vocabulary.
 */
export const OWN_CORE_POINTER = "oz/siniflama/isaretci.json";
const coreParts = (pointer: string): { folder: string; shelf: string } => { const [folder, shelf] = pointer.split("/"); return { folder: folder!, shelf: shelf! }; };
export const OWN_CORE: Readonly<Record<Lang, { folder: string; shelf: string }>> = {
  tr: coreParts(OWN_CORE_POINTER),
  en: coreParts(wordFor(OWN_CORE_POINTER, "birthPath", "en")),
};

/** Görünen ad yazılmamışken iki noktada kesilecek en kısa satır; bundan kısa satır zaten bir addır. / The shortest first line that is cut at a colon; a shorter line is a name already. */
const UZUN_AD_SINIRI = 40;

/**
 * İlanın görünen adı (Tren departman adıyla aynı kural: ad → `ne`nin başı → kod). Baştaki simgeler ve bayraklar ayıklanır
 * ve yalnız ilk satır okunur. Ad uzun çizgide biter; uzun çizgi yoksa ve satır uzunsa iki noktada biter, çünkü İngilizce
 * şablonlar açıklamayı addan iki noktayla ayırır. Noktada kesilmez: kısaltmalar (Dr., A.Ş., 2. kat) adı ortasından böler
 * (IKD-EDT-A07).
 * The name shown for a declaration: `ad`, else the start of `ne`, else the id. Leading symbols and flags are dropped and
 * only the first line is read. The name ends at the long dash; without one, a long line ends at the colon, because the
 * English templates separate the description from the name with a colon. A full stop never cuts: abbreviations would
 * split the name in the middle.
 */
export function binaIlanAdi(d: Dugum, kod: string): string {
  const ad = metin(d, "ad");
  if (ad) return ad;
  const satir = metin(d, "ne").replace(/^[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D\s]+/u, "").split(/\r?\n/u)[0]!;
  const parca = /\s+—\s+/u.test(satir) ? satir.split(/\s+—\s+/u)[0]!
    : satir.length > UZUN_AD_SINIRI ? satir.split(/:\s/u)[0]! : satir;
  const ilk = parca.replace(/\s+/g, " ").trim();
  return ilk || kod;
}

/**
 * Bir programdaki ÇalışmaAlanı kökünün bina okuması. `dosya` giriş dosyasının yoludur; Kitaplık
 * dizinleri onun dizinine göre çözülür (iskeletci.ts ile aynı kural: `yol:` üst Kitaplığa göreli).
 * Program bir ÇalışmaAlanı kökü taşımıyorsa tanımsız döner. Kusurlar `kusurlar` dizisine eklenir.
 */
export function binaOku(program: Program, dosya: string, kusurlar?: KatKusuru[]): Bina | undefined {
  const kok = program.bildirimler.find((d) => d.tur === "widget" && d.ad === "ÇalışmaAlanı");
  if (!kok) return undefined;
  const duz = yolDuzle(dosya);
  const kokDizin = duz.includes("/") ? duz.slice(0, duz.lastIndexOf("/")) || "/" : ".";
  const kitapliklar: BinaKitapligi[] = [];
  let sira = 0;
  const gez = (d: Dugum, taban: string, ustKatli: BinaKitapligi | undefined): void => {
    for (const c of d.cocuklar) {
      if (c.tur !== "widget") continue;
      if (c.ad !== "Kitaplık") { if (c.ad !== "Proje" && c.ad !== "Uygulama") gez(c, taban, ustKatli); continue; }
      const kod = metin(c, "kod") || c.ad;
      const yol = metin(c, "yol");
      const dizin = yol ? yolDuzle(`${taban}/${yol}`) : taban;
      const katP = alan(c, "kat");
      const ham = katP ? degerMetni(katP.deger).trim() : "";
      const kendi = katP ? katDegeri(ham) : undefined;
      if (katP && kendi === undefined && /^-?\d+$/.test(ham)) {
        kusurlar?.push({ kimlik: kod, kat: ham, neden: "negatif", satir: katP.satir, sutun: katP.sutun });
      }
      if (kendi !== undefined && ustKatli) {
        kusurlar?.push({ kimlik: kod, kat: ham, neden: "iç-içe", ust: ustKatli.kod, ustKat: ustKatli.kendiKati,
          satir: katP!.satir, sutun: katP!.sutun });
      }
      const profil = cocukProfili(c);
      const k: BinaKitapligi = {
        kod, ad: binaIlanAdi(c, kod), dizin, sira: sira++, satir: c.satir,
        ...(metin(c, "ne") ? { ne: metin(c, "ne") } : {}),
        ...(kendi !== undefined ? { kendiKati: kendi } : {}),
        ...(profil ? { profil } : {}),
      };
      // Etkin kat: iç içe kusurlu ilanda atanın katı geçerli kalır (tanı konuşur, görünüm atlamaz).
      const etkin = ustKatli?.kendiKati ?? kendi;
      if (etkin !== undefined) k.kat = etkin;
      kitapliklar.push(k);
      gez(c, dizin, ustKatli ?? (kendi !== undefined ? k : undefined));
    }
  };
  gez(kok, kokDizin, undefined);
  const logoP = alan(kok, "logo");
  const logoYolu = logoP ? degerMetni(logoP.deger).trim() : "";
  const kod = metin(kok, "kod");
  const klasor = (d: Dugum): string => metin(d, "yol").replace(/\/+$/u, "");
  const ingilizceOz = kok.cocuklar.some((c) => c.tur === "widget" && c.ad === "Kitaplık" && klasor(c) === OWN_CORE.en.folder
    && c.cocuklar.some((r) => r.tur === "widget" && r.ad === "Raf" && klasor(r) === OWN_CORE.en.shelf));
  const ozDizinleri = [OWN_CORE.tr.folder, ...(ingilizceOz ? [OWN_CORE.en.folder] : [])].map((ad) => yolDuzle(`${kokDizin}/${ad}`));
  const katlar = [...new Set(kitapliklar.map((k) => k.kat).filter((k): k is number => k !== undefined))].sort((a, b) => a - b);
  const yonetimKati = yonetimKatiBul(katlar);
  return {
    kod, ad: metin(kok, "ad") || kod || kokDizin.replace(/^.*\//, ""), kokDizin, ozDizinleri,
    ...(logoP ? { logo: { yol: logoYolu, satir: logoP.satir, sutun: logoP.sutun } } : {}),
    kitapliklar,
    katlar,
    ...(yonetimKati !== undefined ? { yonetimKati } : {}),
  };
}

/**
 * Program haritasındaki binalar: her ÇalışmaAlanı kökü bir binadır. Yol haritası ve Tren yalnız
 * katı olan binayı bina gibi çizer; motor katsız binanın logosunu da denetler.
 */
export function binalariBul(programlar: Iterable<readonly [string, Program]>): Bina[] {
  const sonuc: Bina[] = [];
  for (const [dosya, p] of programlar) {
    const b = binaOku(p, dosya);
    if (b) sonuc.push(b);
  }
  return sonuc.sort((a, b) => a.kokDizin.length - b.kokDizin.length || a.kokDizin.localeCompare(b.kokDizin));
}

/** Bir yolun düştüğü en derin Kitaplık ilanı ve onun etkin katı. */
export function katBul(bina: Bina, yol: string): { kat?: number; kitaplik?: BinaKitapligi } {
  let sec: BinaKitapligi | undefined;
  for (const k of bina.kitapliklar) {
    if (!dizinKapsar(k.dizin, yol)) continue;
    if (!sec || k.dizin.length > sec.dizin.length) sec = k;
  }
  return sec ? { kat: sec.kat, kitaplik: sec } : {};
}

// ── LOGO ─────────────────────────────────────────────────────────────────────

/** Logonun gösterilmeme sebebi; her sebep `geçersiz-logo` tanısının bir dalıdır. */
export type LogoKusuru = "boş" | "kök-dışı" | "svg-değil" | "yok" | "büyük" | "betik" | "dış-kaynak";

/** Bir logo dosyasının en büyük boyutu (bayt). Logo bir simgedir; daha büyüğü panelde iş görmez. */
export const LOGO_EN_BUYUK = 256 * 1024;

/**
 * SVG içeriğinin güvenlik kararı: içerik gösterilebilirse tanımsız, değilse sebep döner. Süzgeç
 * reddeder, onarmaz. Betik sayılanlar: `<script>`, `on…=` olay nitelikleri, `javascript:` adresi,
 * `<foreignObject>` (HTML gömer). Dış kaynak sayılanlar: belge içi çapa (`#`) ya da `data:image/`
 * dışında bir `href`/`src`, `url(…)` içinde dış adres, `@import` ve DOCTYPE ya da ENTITY bildirimi.
 */
export function svgSuzgeci(icerik: string): LogoKusuru | undefined {
  if (icerik.length > LOGO_EN_BUYUK) return "büyük";
  const govde = icerik.replace(/^\uFEFF/, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!/^(<\?xml[^>]*\?>\s*)?<svg[\s>]/i.test(govde)) return "svg-değil";
  if (/<\s*script\b/i.test(govde) || /\son[a-z]+\s*=/i.test(govde) || /javascript\s*:/i.test(govde) || /<\s*foreignObject\b/i.test(govde)) return "betik";
  if (/<!DOCTYPE|<!ENTITY/i.test(govde) || /@import/i.test(govde)) return "dış-kaynak";
  for (const m of govde.matchAll(/\b(?:xlink:)?(?:href|src)\s*=\s*(["'])(.*?)\1/gis)) {
    const v = m[2]!.trim();
    if (!v.startsWith("#") && !/^data:image\/(png|jpeg|gif|webp);base64,/i.test(v)) return "dış-kaynak";
  }
  for (const m of govde.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
    if (!m[2]!.trim().startsWith("#")) return "dış-kaynak";
  }
  return undefined;
}

/** Logonun çözümü: gösterilebilir SVG metni ya da kusur ve çözülmüş mutlak yol. */
export type LogoSonucu =
  | { tur: "svg"; svg: string; yol: string }
  | { tur: "kusur"; neden: LogoKusuru; yol: string };

/**
 * Logo yolunu çözer ve içeriği süzer. `kokDizin` çalışma alanı köküdür (mutlak). Yol köke göreli
 * yazılır; mutlak yol, `..` ile kökün dışına çıkan yol ve (verilmişse `gercekYol` ile) kökün dışına
 * giden sembolik bağ reddedilir. `oku` dosya yoksa ya da okunamıyorsa tanımsız döner.
 */
export function logoCoz(
  kokDizin: string, logoYolu: string,
  oku: (mutlakYol: string) => string | undefined,
  gercekYol: (mutlakYol: string) => string = (y) => y,
): LogoSonucu {
  const kok = yolDuzle(kokDizin);
  const ham = logoYolu.trim();
  const mutlak = yolDuzle(`${kok}/${ham}`);
  if (!ham) return { tur: "kusur", neden: "boş", yol: mutlak };
  if (ham.startsWith("/") || /^[a-z]:[\\/]/i.test(ham) || ham.startsWith("\\") || !dizinKapsar(kok, mutlak) || mutlak === kok) {
    return { tur: "kusur", neden: "kök-dışı", yol: mutlak };
  }
  if (!/\.svg$/i.test(mutlak)) return { tur: "kusur", neden: "svg-değil", yol: mutlak };
  const icerik = oku(mutlak);
  if (icerik === undefined) return { tur: "kusur", neden: "yok", yol: mutlak };
  let gercek: string;
  try { gercek = yolDuzle(gercekYol(mutlak)); } catch { return { tur: "kusur", neden: "yok", yol: mutlak }; }
  let gercekKok: string;
  try { gercekKok = yolDuzle(gercekYol(kok)); } catch { gercekKok = kok; }
  if (!dizinKapsar(gercekKok, gercek)) return { tur: "kusur", neden: "kök-dışı", yol: mutlak };
  const neden = svgSuzgeci(icerik);
  return neden ? { tur: "kusur", neden, yol: mutlak } : { tur: "svg", svg: icerik, yol: mutlak };
}

/** Gösterilebilir logonun webview veri adresi (`<img src>` için; CSP `img-src data:` izinlidir). */
export function logoVeriAdresi(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

// ── YÖNETİM KATININ YASASI ───────────────────────────────────────────────────
//
//   Founder 2026-11-04 gecesi: yönetim katındaki bir proje yasanın yeridir ve açılınca
//   plan ağacı değil yasası görünür. Gruplar yalnız tiplerden türer (SNF-0); hiçbir proje
//   adı, kod öneki ya da dosya adı okunmaz:
//     • Anayasa: Anayasa düğümleri ve sardıkları Kurallar; hiçbir şeyin sarmadığı
//       `otorite: anayasa` Kuralları da buraya düşer.
//     • Yönetmelik ve Politikalar: Politika ve Mevzuat düğümleri, Kural ya da Politika
//       saran Mekanizmalar (Kural ile Politika şemada Mekanizmaya konabilir) ve bir yasa
//       Kitaplığında duran Mekanizmalar; sarılmamış öteki Kurallar da buraya düşer.
//       Yasa Kitaplığı, dosyalarından birinde Anayasa, Kural, Karar, Politika ya da Mevzuat
//       düğümü taşıyan Kitaplıktır; içi henüz boş bir yönetmelik böylece yerini korur.
//     • Kararlar: Karar düğümleri; açıklama `durum` dağılımını sayılarla verir.
//     • Arayüz Dili: Tema düğümleri (tasarım sistemi sözleşmesi).

/** Yasa görünümündeki bir düğüm: tanımına gidilecek konum, görünen ad ve sardığı yasa düğümleri. */
export interface YasaDugumu {
  kod: string;
  /** Kanon tipi (Anayasa, Kural, Politika, Mekanizma, Mevzuat, Karar, Tema). */
  tip: string;
  ad: string;
  dosya: string;
  satir: number;
  /** Karar düğümünün `durum` değeri. */
  durum?: string;
  /** Hüküm düğümünün `sonuç` değeri (IKD-BIN-A05). / The result of a verdict. */
  sonuc?: string;
  /** Hükmün yaşadığı klasörün adı; hükümler proje klasörüne göre okunur. / The folder a verdict lives in. */
  klasor?: string;
  /** Sardığı Kurallar ve Politikalar (Politika da kendi Kurallarını sarar). */
  cocuklar: YasaDugumu[];
}

/** Bir yönetim katı projesinin yasası. Gruplar boş olsa da vardır; boş grup yüzeyde boş diye yazılır. */
export interface Yasa {
  anayasa: YasaDugumu[];
  yonetmelik: YasaDugumu[];
  karar: YasaDugumu[];
  arayuz: YasaDugumu[];
  /** Yasa görünümündeki bütün Kuralların sayısı (her grupta, her derinlikte). */
  kuralSayisi: number;
  /** Karar durumlarının dağılımı: çoktan aza, eşitlikte ada göre. */
  kararDurumlari: Array<readonly [string, number]>;
}

/** Bir tipin yasa ağacında tuttuğu yer; tip kanonun adıdır. */
const YASA_SARAN = new Set(["Anayasa", "Politika", "Mekanizma"]);
const YASA_ROLU = new Set(["Anayasa", "Kural", "Karar", "Politika", "Mevzuat"]);

/** Kuralın düğüm tipi: `Kural ad(...)` tanımı ya da `Kural(...)` widget'ı. */
const kuralMi = (d: Dugum): boolean => (d.tur === "kuralTanım") || (d.tur === "widget" && d.ad === "Kural");

/** Tanım adı (`yasaKatmanları`) → görünen ad (`Yasa Katmanları`). */
function tanimAdi(ad: string, lang: Lang): string {
  return ad.replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2").replace(/^\p{Ll}/u, (h) => toUpper(h, lang));
}

/**
 * Yasa satırının görünen adı: `ad` alanı; Kural tanımında kuralın adı; o da yoksa `ne` alanının kısa
 * hâli (baştaki simge atılır, iki nokta ya da uzun çizgiden önceki parça alınır, uzun metin kısaltılır).
 * `lang` dosyanın dilidir: `insan` Türkçede `İnsan`, `invoice` İngilizcede `Invoice` olur.
 * `lang` is the language of the file; it decides how a letter is capitalised.
 */
export function yasaAdi(d: Dugum, kod: string, lang: Lang = "tr"): string {
  const ad = metin(d, "ad");
  if (ad) return ad;
  if (d.tur === "kuralTanım" && d.ad) return tanimAdi(d.ad, lang);
  // İki dilli `ne` her dili bayrağıyla başlatır; ad yalnız ilk dilden türer (IKD-BIN-A11).
  const ne = ilkDilParcasi(metin(d, "ne")).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "").replace(/\s+/g, " ").trim();
  const ilk = baslikHarfi(ne.split(/:\s|\s—\s|\.\s/)[0]!.trim(), lang);
  if (!ilk) return kod;
  return ilk.length > 60 ? `${ilk.slice(0, 58).trimEnd()}…` : ilk;
}

/** Bağlaçlar başlıkta küçük kalır. */
const BAGLACLAR: Readonly<Record<Lang, ReadonlySet<string>>> = {
  tr: new Set(["ve", "ile", "ya", "da", "de", "ki", "veya", "için"]),
  en: new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "at", "by", "for", "with", "from", "as"]),
};

/**
 * `ne` metninden türeyen adın başlık biçimi: her sözcüğün yalnız ilk harfi büyür, sözcüğün geri kalanı
 * olduğu gibi kalır (`ASCII`, `WhatsApp` bozulmaz); ilk sözcük dışındaki bağlaçlar küçük kalır.
 */
function baslikHarfi(metin: string, lang: Lang): string {
  return metin.split(" ").map((s, i) => (i > 0 && BAGLACLAR[lang].has(s)) ? s
    : s.replace(/^\p{Ll}/u, (h) => toUpper(h, lang))).join(" ");
}

/** Bir proje kökünün (Proje ya da Uygulama) Kitaplık dizinleri; `yol:` üst Kitaplığa göreli çözülür. */
export function projeKitapliklari(program: Program, dosya: string): string[] {
  const duz = yolDuzle(dosya);
  const kokDizin = duz.includes("/") ? duz.slice(0, duz.lastIndexOf("/")) || "/" : ".";
  const sonuc: string[] = [];
  const gez = (d: Dugum, taban: string): void => {
    for (const c of d.cocuklar) {
      if (c.tur !== "widget") continue;
      if (c.ad !== "Kitaplık") { gez(c, taban); continue; }
      const yol = metin(c, "yol");
      const dizin = yol ? yolDuzle(`${taban}/${yol}`) : taban;
      sonuc.push(dizin);
      gez(c, dizin);
    }
  };
  for (const d of program.bildirimler) {
    if (d.tur === "widget" && (d.ad === "Proje" || d.ad === "Uygulama")) gez(d, kokDizin);
  }
  return sonuc;
}

/**
 * Bir yönetim katı projesinin yasa okuması. `dosyalar` projenin kendi dosyalarıdır (iç içe projelerin
 * dosyaları çağıran tarafından ayrılmıştır); `kitapliklar` projenin Kitaplık dizinleridir.
 */
export function yasaOku(dosyalar: Iterable<readonly [string, Program]>, kitapliklar: readonly string[] = []): Yasa {
  const liste = [...dosyalar].sort((a, b) => a[0].localeCompare(b[0]));
  const yasa: Yasa = { anayasa: [], yonetmelik: [], karar: [], arayuz: [], kuralSayisi: 0, kararDurumlari: [] };
  const enDerinKitaplik = (yol: string): string | undefined => {
    let sec: string | undefined;
    for (const k of kitapliklar) if (dizinKapsar(k, yol) && (!sec || k.length > sec.length)) sec = k;
    return sec;
  };
  // Yasa Kitaplıkları: dosyalarından birinde yasa rolünde bir düğüm taşıyan Kitaplıklar.
  const yasaKitapliklari = new Set<string>();
  const yasaVarMi = (ds: readonly Dugum[]): boolean =>
    ds.some((d) => kuralMi(d) || (d.tur === "widget" && YASA_ROLU.has(d.ad)) || yasaVarMi(d.cocuklar));
  for (const [dosya, p] of liste) {
    const k = enDerinKitaplik(dosya);
    if (k && yasaVarMi(p.bildirimler)) yasaKitapliklari.add(k);
  }
  const diller = new Map(liste.map(([dosya, p]) => [dosya, p.language ?? "tr"] as const));
  const dugum = (d: Dugum, dosya: string, tip: string): YasaDugumu => {
    const kod = metin(d, "kod") || d.ad;
    const durum = tip === "Karar" ? metin(d, "durum") : "";
    return { kod, tip, ad: yasaAdi(d, kod, diller.get(dosya)), dosya, satir: d.satir, ...(durum ? { durum } : {}), cocuklar: [] };
  };
  /** Saran düğümün içindeki Kurallar ve Politikalar. */
  const ic = (d: Dugum, dosya: string): YasaDugumu[] => {
    const sonuc: YasaDugumu[] = [];
    for (const c of d.cocuklar) {
      if (kuralMi(c)) { sonuc.push(dugum(c, dosya, "Kural")); yasa.kuralSayisi += 1; continue; }
      if (c.tur === "widget" && c.ad === "Politika") { const p = dugum(c, dosya, "Politika"); p.cocuklar = ic(c, dosya); sonuc.push(p); }
    }
    return sonuc;
  };
  const sarar = (d: Dugum): boolean => d.cocuklar.some((c) => kuralMi(c) || (c.tur === "widget" && c.ad === "Politika"));
  const serbestAnayasa: YasaDugumu[] = [];
  const gez = (ds: readonly Dugum[], dosya: string, yasaKitapligi: boolean): void => {
    for (const d of ds) {
      if (kuralMi(d)) {
        const k = dugum(d, dosya, "Kural");
        yasa.kuralSayisi += 1;
        (metin(d, "otorite") === "anayasa" ? serbestAnayasa : yasa.yonetmelik).push(k);
        continue;
      }
      if (d.tur !== "widget") { gez(d.cocuklar, dosya, yasaKitapligi); continue; }
      if (d.ad === "Anayasa") { const a = dugum(d, dosya, "Anayasa"); a.cocuklar = ic(d, dosya); yasa.anayasa.push(a); continue; }
      if (d.ad === "Politika" || d.ad === "Mevzuat") { const p = dugum(d, dosya, d.ad); p.cocuklar = ic(d, dosya); yasa.yonetmelik.push(p); continue; }
      if (d.ad === "Mekanizma" && (yasaKitapligi || sarar(d))) {
        const m = dugum(d, dosya, "Mekanizma"); m.cocuklar = ic(d, dosya); yasa.yonetmelik.push(m); continue;
      }
      if (d.ad === "Karar") { yasa.karar.push(dugum(d, dosya, "Karar")); continue; }
      if (d.ad === "Tema") { yasa.arayuz.push(dugum(d, dosya, "Tema")); continue; }
      if (YASA_SARAN.has(d.ad)) continue;
      gez(d.cocuklar, dosya, yasaKitapligi);
    }
  };
  for (const [dosya, p] of liste) {
    const k = enDerinKitaplik(dosya);
    gez(p.bildirimler, dosya, k !== undefined && yasaKitapliklari.has(k));
  }
  // Hiçbir Anayasanın sarmadığı anayasa otoriteli Kurallar: tek Anayasa varsa onun yanına, yoksa grubun kendisine.
  if (serbestAnayasa.length) {
    if (yasa.anayasa.length === 1) yasa.anayasa[0]!.cocuklar.push(...serbestAnayasa); else yasa.anayasa.push(...serbestAnayasa);
  }
  const say = new Map<string, number>();
  for (const k of yasa.karar) if (k.durum) say.set(k.durum, (say.get(k.durum) ?? 0) + 1);
  yasa.kararDurumlari = [...say].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
  return yasa;
}

/** Bir yasa düğümünün (her derinlikte) sardığı Kural sayısı. */
export function yasaKuralSayisi(d: YasaDugumu): number {
  return d.cocuklar.reduce((n, c) => n + (c.tip === "Kural" ? 1 : 0) + yasaKuralSayisi(c), 0);
}

// ── 🏛️ YÖNETİM KATININ ÜÇ KUVVETİ (IKD-BIN-A05 · Founder kararı 2026-12-30) ──────────────────────
//   Yönetim katındaki proje üç başlıkta okunur: yasama, yürütme ve yargı. Üçü de YALNIZ düğüm tiplerinden
//   türer; hiçbir klasör, proje ya da kod adı okunmaz. Yasama bugünkü dört yasa grubudur. Yürütme projenin
//   planını (Faz), durum kayıtlarını, kartlarını, görev emirlerini ve biçimlerini taşır. Yargı hükümleri ve
//   güvenlik bulgularını taşır; bağımsız denetçinin kartı da oradadır. Denetçi tipten tanınır: kanon L5
//   yetkisini yalnız denetçiye verir ve onu izole belleğe bağlar (Etmen şeması · ORK-6.1).
//   The project on the management floor is read under three headings: legislature, executive and judiciary.
//   All three come from node types only; no folder, project or id name is read.

/** Bağımsız denetçinin yetki kademesi; kanon bu kademeyi yalnız denetçiye verir. / The level the canon gives to the auditor alone. */
export const DENETCI_YETKISI = "L5";

/** Yürütme: plan, durum kayıtları, kartlar, görev emirleri ve biçimler. / The executive. */
export interface Yurutme {
  durumlar: YasaDugumu[];
  kartlar: YasaDugumu[];
  gorevler: YasaDugumu[];
  bicimler: YasaDugumu[];
  /** Projenin Faz sayısı; plan ağacının kendisini yüzey kendi plan okumasından çizer. / The number of phases. */
  fazSayisi: number;
}

/** Yargı: hükümler, güvenlik bulguları ve denetçinin kartı. / The judiciary. */
export interface Yargi {
  hukumler: YasaDugumu[];
  bulgular: YasaDugumu[];
  kartlar: YasaDugumu[];
  /** Hüküm sonuçlarının dağılımı: çoktan aza, eşitlikte ada göre. / How the results are spread. */
  sonuclar: Array<readonly [string, number]>;
}

/** Yönetim katındaki bir projenin üç kuvveti. Boş kuvvet de vardır; yüzey boş olduğunu yazar. / The three powers of a project. */
export interface UcKuvvet {
  yasama: Yasa;
  yurutme: Yurutme;
  yargi: Yargi;
}

/**
 * Bir yönetim katı projesinin üç kuvvet okuması. `dosyalar` ve `kitapliklar` yasa okumasındakiyle aynıdır;
 * yasama bölümü `yasaOku` çıktısının kendisidir, dolayısıyla yasa grupları bu okumayla hiç değişmez.
 * The reading of the three powers. The legislature is the output of `yasaOku` itself, so the law groups do not change.
 */
export function ucKuvvetOku(dosyalar: Iterable<readonly [string, Program]>, kitapliklar: readonly string[] = []): UcKuvvet {
  const liste = [...dosyalar].sort((a, b) => a[0].localeCompare(b[0]));
  const yurutme: Yurutme = { durumlar: [], kartlar: [], gorevler: [], bicimler: [], fazSayisi: 0 };
  const yargi: Yargi = { hukumler: [], bulgular: [], kartlar: [], sonuclar: [] };
  const klasorAdi = (dosya: string): string => { const p = yolDuzle(dosya).split("/"); return p.length > 1 ? p[p.length - 2]! : ""; };
  for (const [dosya, p] of liste) {
    const lang = p.language ?? "tr";
    const dugum = (d: Dugum, tip: string): YasaDugumu => {
      const kod = metin(d, "kod") || d.ad;
      return { kod, tip, ad: yasaAdi(d, kod, lang), dosya, satir: d.satir, cocuklar: [] };
    };
    const gez = (ds: readonly Dugum[]): void => {
      for (const d of ds) {
        if (d.tur === "widget") {
          if (d.ad === "Faz") yurutme.fazSayisi += 1;
          else if (d.ad === "DurumKaydı") yurutme.durumlar.push(dugum(d, d.ad));
          else if (d.ad === "Görev") yurutme.gorevler.push(dugum(d, d.ad));
          else if (d.ad === "Şablon") yurutme.bicimler.push(dugum(d, d.ad));
          else if (d.ad === "Etmen") (metin(d, "yetki") === DENETCI_YETKISI ? yargi.kartlar : yurutme.kartlar).push(dugum(d, d.ad));
          else if (d.ad === "Güvenlik") yargi.bulgular.push(dugum(d, d.ad));
          else if (d.ad === "Hüküm") {
            const sonuc = metin(d, "sonuç"), klasor = klasorAdi(dosya);
            yargi.hukumler.push({ ...dugum(d, d.ad), ...(sonuc ? { sonuc } : {}), ...(klasor ? { klasor } : {}) });
          }
        }
        gez(d.cocuklar);
      }
    };
    gez(p.bildirimler);
  }
  const say = new Map<string, number>();
  for (const h of yargi.hukumler) if (h.sonuc) say.set(h.sonuc, (say.get(h.sonuc) ?? 0) + 1);
  yargi.sonuclar = [...say].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
  return { yasama: yasaOku(liste, kitapliklar), yurutme, yargi };
}
