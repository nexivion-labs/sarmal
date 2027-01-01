// ═══════════════════════════════════════════════════════════════════════════
// simge-cizelgesi.ts — 🎨 TEK KAYNAK SİMGE ÇİZELGESİ (SAF — vscode importsuz)
//
//   VIT-KIMLIK-A03: altı eksen tipinin (Faz · Blok · Katman · AltKatman ·
//   Adım · Meyve) görsel kimliği TEK modülden okunur. İki yüz aynı KİMLİKTEN
//   türer, birbirinin yerine geçmez:
//
//     • EMOJİ — düz metin yüzeylerin karşılığı (hover baloncuğu, tamamlama,
//       koni kartı, Mini Graf'ın cam merceği). Değer KANONDAN okunur
//       (tipSimgeleri → aile kademesi); bu modül İKİNCİ BİR KOPYA KURMAZ.
//     • SVG — grafik yüzeylerin karşılığı (Yol Haritası ağacının iconPath'i,
//       .sar dosya ikonu). Kaynak dosyalar `medya/simgeler/` rafında yaşar;
//       Founder 2026-07-28 galeriden GEOMETRİK aileyi seçti.
//
//   Ölçülmüş ders (VIT-KIMLIK-A03 gerekçesi): Mini Graf ile Yol Haritası'nın
//   simgeleri birbirinden ayrıştı ve bunu hiçbir kapı yakalamadı — Founder
//   gözle buldu. İki tüketici de BU modülden okuduğu için ayrışma artık
//   yapısal olarak imkânsızdır; kapsam eşitliğini simge-cizelgesi.test.ts
//   nöbeti ölçer.
//
//   YUZ-4.1 (renk simgeye GÖMÜLMEZ): raf kaynakları currentColor konturludur.
//   TreeItem.iconPath currentColor ÇÖZMEZ (VS Code kısıtı); bu yüzden somut
//   renkli varyantlar `arac/simge-uret.mjs` üreticisiyle TEK kaynaktan türer
//   ve renk DEĞERLERİ yalnız o üreticinin çizelgesinde yaşar. Bu modül renk
//   taşımaz — yalnız yol üretir.
//
//   SAF'lık notu (VIT-KIMLIK-A06 sonrası): çalışma zamanında vscode importu
//   yine YOKTUR — dosyanın sonundaki EDİTÖR HANESİ vscode'u yalnız tip olarak
//   alır ve kabuğu parametreyle taşır (kabuğun dışarıdan verildiği saf modül
//   deseni); node:test bu modülü doğrudan koşmaya devam eder.
// ═══════════════════════════════════════════════════════════════════════════

import type * as vscode from "vscode";
import { GOMULU_KAYIT } from "./gomulu-kanon.ts";
import { wordsAfterEdit } from "./dallar-cekirdek.ts";
import type { Program, Dugum } from "../../cekirdek/src/sozdizim.ts";
import {
  adimDurumu, durumTuret, adimDurumlariTopla, kapsayiciEvre,
  ADIM_YASAM_DURUMLARI, type AdimDurumu, type KapsayiciEvre,
} from "../../cekirdek/src/durum.ts";
import { writtenForm } from "../../cekirdek/src/vocabulary.ts";
import { programAl } from "./onbellek.ts";

/**
 * TİP SİMGESİ (emoji) İKİ KADEMELİ okunur ve iki kademenin de kaynağı KANONDUR
 * (TIP-0): önce tipin kendi simgesi denenir, yoksa tipin AİLE simgesine düşülür.
 * İkinci kademe meyve rolü için zorunludur — kanonda `Kod`, `Veri` ya da `Meyve`
 * tipinin kendi simgesi yoktur, ama ailesi (`urun` → 🍎, `teknoloji` → 🔌)
 * vardır. Aile haritası kanonun `widgetTipleri` listesinden BİR KEZ kurulur;
 * koda gömülü ikinci bir simge çizelgesi YOKTUR ve olmamalıdır (gömülen çizelge
 * kanonla sessizce ayrışır ve aynı kavram iki yüzde iki ayrı işaretle görünür).
 */
const tipSimgeleri: Record<string, string> =
  ((GOMULU_KAYIT as { tipSimgeleri?: Record<string, string> }).tipSimgeleri) ?? {};
const aileSimgeleri: Record<string, string> =
  ((GOMULU_KAYIT as { aileSimgeleri?: Record<string, string> }).aileSimgeleri) ?? {};
const TIP_AILESI: Record<string, string> = Object.fromEntries(
  ((GOMULU_KAYIT as { widgetTipleri?: ReadonlyArray<{ ad: string; aile: string }> }).widgetTipleri ?? [])
    .map((w) => [w.ad, w.aile]));

/** Bir tipin düz metin yüzlerdeki simgesi — tip kademesi, sonra aile kademesi. */
export function tipSimgesi(tip: string): string {
  return tipSimgeleri[tip] ?? aileSimgeleri[TIP_AILESI[tip] ?? ""] ?? "◦";
}

/** Plan omurgasının ALTI EKSEN TİPİ — geometrik SVG ailesinin kapsamı budur.
 *  Meyve bir tip değil ROLDÜR (minigraf-cekirdek dersi) ama görsel kimlik
 *  taşır; bu yüzden eksende sayılır. */
export const EKSEN_TIPLERI = ["Faz", "Blok", "Katman", "AltKatman", "Adım", "Meyve"] as const;
export type EksenTipi = (typeof EKSEN_TIPLERI)[number];

/** Eksen tipi → raf dosya adı (ASCII — dosya sistemi Türkçe karakter taşımaz). */
const EKSEN_SVG_AD: Record<EksenTipi, string> = {
  Faz: "faz", Blok: "blok", Katman: "katman",
  AltKatman: "altkatman", Adım: "adim", Meyve: "meyve",
};

/** Simge rafı — currentColor konturlu KAYNAK dosyaların eklenti-köküne göre yeri. */
export const SIMGE_RAFI = "medya/simgeler";
/** Üretilmiş varyant rafı — `arac/simge-uret.mjs` çıktıları (build'de doğar). */
export const URETILMIS_RAF = "medya/simgeler/uretilmis";

/** Bir eksen tipinin currentColor KAYNAK SVG'si (eklenti-köküne göreli yol). */
export function eksenSvgKaynagi(tip: EksenTipi): string {
  return `${SIMGE_RAFI}/${EKSEN_SVG_AD[tip]}.svg`;
}

/** Evre → üretilmiş dosya-adı parçası (ASCII). Evre kümesi kanonik
 *  KapsayiciEvre'dir (durum.ts) — ikinci bir evre listesi kurulmaz. */
const EVRE_AD: Record<KapsayiciEvre, string> = {
  "bitti": "bitti", "sürüyor": "suruyor", "bekliyor": "bekliyor",
};

/** Tema adları — VS Code'un iki ikon kanalı (TreeItem.iconPath.light/dark). */
export type SimgeTemasi = "acik" | "koyu";

/**
 * Bir eksen tipinin ÜRETİLMİŞ, evre-renkli varyantı (eklenti-köküne göreli yol).
 * YUZ-4 Founder kilidi (2026-07-12) burada da geçerlidir: ŞEKİL=TİP DAİMA
 * (dosya adının gövdesi), RENK=DURUM daima (evre eki). Renk değerinin kendisi
 * bu modülde YOKTUR — yalnız üreticinin çizelgesinde yaşar.
 */
export function eksenSvgVaryanti(tip: EksenTipi, evre: KapsayiciEvre, tema: SimgeTemasi): string {
  return `${URETILMIS_RAF}/${EKSEN_SVG_AD[tip]}-${EVRE_AD[evre]}-${tema}.svg`;
}

// ── PANEL HANESİ (VIT halka 1 · Founder 2026-08-04: panel ailesi GEOMETRİK) ──
//    Kenar çubuğu görünüşlerinin simgesi TEK kaynaktan okunur; iki görünüşün aynı
//    simgeyi taşıması Founder'ın 2026-07-28 canlı bulgusuydu ve o kusurun geri
//    gelmemesi simge-cizelgesi.test.ts nöbetiyle ölçülür. Anahtar, package.json'daki
//    görünüş KİMLİĞİDİR (kapsayıcı dahil değil). Founder 2026-10-21: Onaylar ·
//    Hatırlatıcılar · Gözlemler · Fikirler ayrı görünüş olmaktan çıktı, tek
//    `sarmalMakinist` ağacının üst düğümleri oldu; düğümler satır simgesi taşır.

/** Kenar çubuğu görünüşlerinin kimliği — package.json `views["sarmal-yol"]` kapsamı.
 *  🧩 VIT-K78-A10: dört bölüm yuvası da bu haneye girer; yuvalar
 *  kardeş eklentilerin kaydettiği bölümleri taşır ve her biri kendi simgesiyle
 *  ayrılır (bolum-cekirdek.ts `YUVA_GORUNUSLERI`). Kısıtlı modun karşılama
 *  görünüşü panel değildir ve aşağıda `KISITLI_KARSILAMA_GORUNUSU` olarak ayrı
 *  ilan edilir (MGZ-A08). */
export const PANEL_GORUNUSLERI = [
  "sarmalPanel",
  "sarmalBolumYuvasi1", "sarmalBolumYuvasi2", "sarmalBolumYuvasi3", "sarmalBolumYuvasi4",
] as const;
export type PanelGorunusu = (typeof PANEL_GORUNUSLERI)[number];

/** Görünüş kimliği → raf dosya adı gövdesi (ASCII; görünen adı izler). */
const PANEL_SVG_AD: Record<PanelGorunusu, string> = {
  sarmalPanel: "yolharitasi",
  sarmalBolumYuvasi1: "yuva-1",
  sarmalBolumYuvasi2: "yuva-2",
  sarmalBolumYuvasi3: "yuva-3",
  sarmalBolumYuvasi4: "yuva-4",
};

/** Bir panel görünüşünün currentColor KAYNAK SVG'si (eklenti-köküne göreli yol). */
export function panelSvgKaynagi(gorunus: PanelGorunusu): string {
  return `${SIMGE_RAFI}/panel-${PANEL_SVG_AD[gorunus]}.svg`;
}

/** Etkinlik çubuğu kapsayıcısının simgesi: kapsayıcı ayrı bir kimlik taşımaz ve
 *  kabın en üstündeki bölüm sırasının simgesini, yani Sarmal sarmalını paylaşır.
 *  🧩 VIT-K78-A10 (Founder hükmü 2026-09-28): etkinlik çubuğunda tek bir Sarmal
 *  simgesi durur; Ray, kabın içindeki bölümlerden biridir ve raylı Yol Haritası
 *  simgesi artık kabın değil Ray bölümünün işaretidir. */
export const KAPSAYICI_SIMGE = `${SIMGE_RAFI}/panel-sarmal.svg`;

/** 🛡️ MGZ-A08 · Kısıtlı modun karşılama görünüşü. Panel ailesine girmez: veri
 *  taşımaz, sağlayıcı istemez ve yalnız klasöre güvenilmediğinde görünür. O an
 *  kapta tek başına durduğu için kabın Sarmal sarmalını taşır (Founder hükmü
 *  2026-10-10: kısıtlı modda Sarmal simgesi kalır). Güvenilir klasörde hiç
 *  görünmediğinden bölüm sırasıyla aynı simgeyi paylaşması, iki panelin yan yana
 *  karışması kusurunu (Founder 2026-07-28) geri getiremez. */
export const KISITLI_KARSILAMA_GORUNUSU = "sarmalKisitliKarsilama";
export const KISITLI_KARSILAMA_SIMGESI = KAPSAYICI_SIMGE;

/** Bölüm sırasında Ray bölümünün işareti: Ray'in ilk paneli olan Yol Haritasının
 *  iki raylı simgesidir; ayrı bir çizim doğmaz. */
export const RAY_BOLUM_SIMGESI = panelSvgKaynagi("sarmalPanel");

/** Dört yerleşik bölümün başlık eylemi simgelerinin KAYNAKLARI (Founder 2026-10-21).
 *  Kaynaklar currentColor konturludur; başlık eylemi simgesi somut renk ister, bu
 *  yüzden `arac/simge-uret.mjs` her kaynaktan düz ve seçili, açık ve koyu tema
 *  varyantlarını `uretilmis/` rafına türetir (üretici aynı eşlemeyi taşır ve
 *  nöbet ikisinin ayrışmadığını ölçer). Graf, Tren ve Makinist ayrı bir çizim taşımaz; kendi
 *  görünüşlerinin panel simgesini okur, böylece aynı çizimin iki kopyası doğmaz. */
export const BOLUM_SIMGE_KAYNAKLARI = {
  ray: `${SIMGE_RAFI}/bolum/ray.svg`,
  graf: `${SIMGE_RAFI}/panel-minigraf.svg`,
  tren: `${SIMGE_RAFI}/bolum/tren-ajan.svg`,
  makinist: `${SIMGE_RAFI}/panel-makinist.svg`,
} as const;

/** Sarmal panelinin sekme şeridindeki beş simge (Founder 2026-10-21 · OZK-13): şerit bu dosyaları satır
 *  içi SVG olarak gömer. Tren sekmesi, lokomotif ile yapay zekâ ajanını birleştiren `bolum/tren-ajan.svg`
 *  çizimini taşır; etkinlik çubuğu dışında hiçbir yerde başka bir Tren simgesi kullanılmaz. Gözlemler
 *  sekmesi Makinist ağacındaki Gözlemler grubunun kutu simgesini, Ayarlar sekmesi ailenin tercih
 *  (anahtar) simgesini okur; yeni bir çizim doğmaz. */
export const SEKME_SIMGE_KAYNAKLARI = {
  ray: BOLUM_SIMGE_KAYNAKLARI.ray,
  tren: BOLUM_SIMGE_KAYNAKLARI.tren,
  makinist: BOLUM_SIMGE_KAYNAKLARI.makinist,
  sinyaller: `${SIMGE_RAFI}/satir-sinyal.svg`,
  ayarlar: `${SIMGE_RAFI}/satir-tercih.svg`,
} as const;

/** Başlık eylemi simgesinin üretilmiş varyantı (eklenti köküne göreli). Düz hâl tema
 *  ön plan rengindedir; seçili hâl daha kalın kontur, alt çizgi ve marka mavisidir. */
export function bolumKomutSimgesi(bolum: keyof typeof BOLUM_SIMGE_KAYNAKLARI, secili: boolean, tema: SimgeTemasi): string {
  return `${URETILMIS_RAF}/bolum-${bolum}-${secili ? "secili" : "duz"}-${tema}.svg`;
}

// ── SATIR HANESİ (VIT-KIMLIK-A05 · Founder hükmü 2026-08-04: IDE'nin içi ─────
//    baştan aşağı geometrik çizim dilinden konuşur — satır içi çan/katman/
//    nokta/roket gibi hazır codicon'lar da dahil). Dört panelin kayıt ve grup
//    satırlarına basılan her simge BU haneden okunur; paneller codicon kimliği
//    taşımaz. Kaynaklar `medya/simgeler/satir-*.svg` rafında currentColor
//    konturlu yaşar; TreeItem.iconPath currentColor çözmediği için somut
//    renkli varyantlar `arac/simge-uret.mjs` üreticisinin ANLAM_RENK
//    çizelgesiyle build'de türer. Bu modül renk taşımaz — yalnız yol üretir
//    (YUZ-4.1).

/** Satır simge ailesi — dört panelin kayıt ve grup satırlarının tüm şekilleri. */
export const SATIR_SIMGELERI = [
  "sefer",            // Yol Haritası varlık/proje satırı (eski rocket)
  "istasyon",         // Yol Haritası ÇALIŞMA ALANI satırı — çatı örtüsü altında kapsanan birimler (EKL-F7-A09 küme kimliği)
  "yerimi",           // Hatırlatıcılar proje satırı (eski bookmark)
  "can",              // Hatırlatıcılar kayıt satırı (eski bell)
  "kutu",             // Gözlemler proje satırı (eski inbox)
  "katmanlar",        // Gözlemler kök-özet grup satırı (eski layers)
  "nokta",            // tekil kayıt/düğüm noktası (eski circle-small-filled · circle-filled)
  "baglanti-geri",    // bağımlı kenar grubu (eski arrow-left)
  "baglanti-ileri",   // etki kenar grubu (eski arrow-right)
  "kabul",            // kabul ölçütleri satırı (eski checklist)
  "uyari",            // kırık dosya grubu (eski warning)
  "dosya",            // kırık dosya kaydı (eski file)
  "kosum",            // orkestrasyon koşum satırı (eski comment-discussion)
  "kapi",             // Onaylar kapı satırı (eski 💬 emoji — webview'de inline basılır)
  "kopya",            // Onaylar bağlam kopyalama eylemi (eski 📋 emoji — webview'de inline basılır)
  "onay",             // Onaylar karar düğmesi: kabul (eski ✅ emoji)
  "serh",             // Onaylar karar düğmesi: şerhle kabul (eski 📝 emoji)
  "ret",              // Onaylar karar düğmesi: ret (eski ⛔ emoji)
  "devam",            // taşan kenar listesinin '… +N daha' satırı
  "fikir",            // Fikirler panelinin kayıt satırı (KYN-YUZ-A01 · VIT-GRAF-A16)
  // ── VIT-KIMLIK-A07 · envanterin eksik ilan ettiği yirmi işaret ─────────────
  //    Founder 2026-08-05 hükmü: geliştirme ortamında görünen her işaret
  //    kilitli vektörel aileden gelir. Aşağıdaki yirmi ad, envanterin ARAYÜZ
  //    İŞARETİ sınıfına koyduğu ve ailede karşılığı BULUNMAYAN kalemlerdir;
  //    her satırın yorumu, işaretin bugün hangi emojiyle ve hangi yüzeyde
  //    çizildiğini söyler. Yüzeylere BAĞLANMA işi bu Adımın dördüncü görev
  //    maddesidir ve ayrı bir turda yapılır — bu hane şimdilik ailenin
  //    kapsamını ilan eder, tüketicisini değil.
  "gorev",            // koni kartının 'görev' başlığı (eski 🎯 · yolharitasi webview)
  "sinir",            // koni kartının 'sınır' başlığı (eski 🚧 · yolharitasi webview)
  "dokunulmaz",       // koni kartının 'dokunulmaz' başlığı (eski 🛑 · yolharitasi webview)
  "referans",         // koni kartının 'referans' başlığı (eski 📚 · yolharitasi webview)
  "yama",             // koni kartının 'yama' başlığı (eski 🩹 · yolharitasi webview)
  "kural",            // koni kartının 'bağlı kurallar' başlığı (eski 📏 · yolharitasi webview)
  "kart",             // koni kartının kendi başlığı (eski 🃏 · yolharitasi webview)
  "dogrudan",         // doğrudan kenar işareti (eski ⚡ · koni kartı etki listesi)
  "gecisli",          // geçişli kenar işareti (eski 🌊 · koni kartı etki listesi)
  "zaman",            // koşum dökümünün saati (eski 🕐 · konuşma kartı webview)
  "kisi",             // koşum dökümünün ajan/insan tarafı (eski 👤 · konuşma kartı webview)
  "jeton",            // koşumun token bütçesi (eski 🎫 · konuşma kartı webview)
  "giden",            // ŞEF'in ham istemi (eski 📤 · konuşma kartı webview)
  "gelen",            // etmenin ham yanıtı (eski 📥 · konuşma kartı webview)
  "terfi",            // terfi bekleyen bellek dersi (eski 🎓 · yildiz satır-içi dekoru)
  "kilit",            // ebedi/kilitli düğüm (eski 🔒 · Yol Haritası kural satırı)
  "planlanmamis",     // mevsime bağlanmamış Blok (eski 🧊 · Yol Haritası sayaç satırı)
  "tip",              // ipucu balonunun tip rozeti (eski 🧩 · hover markdown)
  "konum",            // imlecin durduğu aktif varlık (eski 📍 · Yol Haritası açıklaması)
  "beceri",           // etmenin beceri sayacı (eski ⚙️ · Yol Haritası etmen satırı)
  "anayasa",          // kural otoritesi: anayasa (eski ⚖️ · koni kartı kural satırı)
  "politika",         // kural otoritesi: politika (eski 📋 · koni kartı kural satırı)
  "tercih",           // kural otoritesi: tercih (eski 🔧 · koni kartı kural satırı)
  // ── VIT-KIMLIK-A07 · okuma modunun yapı başlığı ───────────────────────────
  //    Okuma modu bir webview'dir, yani ailenin FİZİKSEL olarak ulaştığı bir
  //    yüzeydir; başlığındaki işaret bu yüzden Founder kararına bırakılmaz,
  //    aileye çevrilir. Ailede yapı ağacını anlatan bir çizim yoktu ve bu Adım
  //    "eksik simgeleri ailenin kendi diliyle çiz" der.
  "agac",             // okuma modunun 'Yapı Ağacı' başlığı (eski 🌳 · onizleme webview)
  // ── VIT-KIMLIK-A07 · ipucu balonunun işaretleri ───────────────────────────
  //    Kontrolcü hükmü 2026-09-10: ipucu balonu Markdown olarak çizilir ve
  //    dosya adresli görsel kabul eder, yani ailenin ULAŞTIĞI bir yüzeydir.
  //    Balonun işaretlerinden ailede karşılığı bulunmayan dokuzu çizildi.
  "belge",            // belge bloğu açılışı ve kapanışı (eski 📖 · ipucu balonu)
  "etiket",           // belge bölüm etiketi (eski 🏷️ · ipucu balonu)
  "ajan",             // yapay zekâ etmeninin faydası (eski 🤖 · ipucu balonu)
  "varsayilan",       // tipin kanon varsayılanları (eski ✳️ · ipucu balonu)
  "kenar",            // kenar sözcüğünün kartı (eski 🔗 · ipucu balonu)
  "anahtar",          // anahtar sözcüğün kartı (eski 🔑 · ipucu balonu)
  "dil",              // i18n sözlük anahtarı (eski 🌐 · ipucu balonu)
  "islec",            // ifade işleci (eski 🧮 · ipucu balonu)
  "yildiz",           // Kuzey Yıldızı önerisi (eski 🌟 · ipucu balonu)
  // ── PNL-A09 · Sinyaller sekmesi (OZK-14) ──────────────────────────────────
  "sinyal",           // Sinyaller sekmesi ve bantları: demiryolu sinyali (Dur · Dikkat · Bilgi rengiyle)
] as const;
export type SatirSimgesi = (typeof SATIR_SIMGELERI)[number];

/** Satır renklerinin ANLAM ekseni — bugüne dek ThemeColor rolleriyle verilen
 *  anlamların adları. Renk DEĞERLERİ burada yoktur; yalnız üreticinin
 *  ANLAM_RENK çizelgesinde yaşar (YUZ-4.1 — anlam korunur, ham renk gömülmez). */
export const ANLAM_RENKLERI = [
  "duz",       // renksiz ThemeIcon karşılığı (icon.foreground)
  "bilgi",     // charts.blue     — bilgi kaydı
  "uyari",     // charts.yellow   — uyarı kaydı · sürüyor/geliştirmede
  "hata",      // charts.red      — hata kaydı · bloklu
  "basari",    // yeşil aile      — tamamlandı · kabul
  "notr",      // disabledForeground — bekliyor
  "turuncu",   // charts.orange   — etki kenarı · doğrulanmamış
  "kenar",     // sarmal.kenar    — bağımlılık pembesi
  "aktif",     // focusBorder     — aktif seferin nabız vurgusu
] as const;
export type AnlamRengi = (typeof ANLAM_RENKLERI)[number];

/** Bir satır simgesinin currentColor KAYNAK SVG'si (eklenti-köküne göreli yol). */
export function satirSvgKaynagi(ad: SatirSimgesi): string {
  return `${SIMGE_RAFI}/satir-${ad}.svg`;
}

/** Bir satır simgesinin ÜRETİLMİŞ, anlam-renkli varyantı (eklenti-köküne göreli
 *  yol). YUZ-4 kilidi satırlarda da geçerlidir: ŞEKİL=KADEME/İŞ daima (dosya
 *  gövdesi), RENK=ANLAM daima (anlam eki). */
export function satirSvgVaryanti(ad: SatirSimgesi, anlam: AnlamRengi, tema: SimgeTemasi): string {
  return `${URETILMIS_RAF}/satir-${ad}-${anlam}-${tema}.svg`;
}

/** İPUCU HANESİ (VIT-KIMLIK-A07 · kontrolcü hükmü 2026-09-10): ipucu balonuna
 *  gömülen aile işaretinin Markdown yazımı. Balon işareti `<img>` ile çizer ve
 *  `<img>` currentColor çözmez; adres bu yüzden üretilmiş ANLAM-renkli
 *  varyanttır ve renk değeri bu modülde yazılmaz (YUZ-4.1). Alternatif metin
 *  BOŞTUR, çünkü işaret sunumdur ve yanındaki kelime etiketi zaten taşır
 *  (YUZ-4.2). Ölçü VS Code'un `|width=,height=` ekiyle sabitlenir. */
export const IPUCU_ISARET_PX = 14;
export function ipucuIsaretiMd(adres: string): string {
  return `![](${adres}|width=${IPUCU_ISARET_PX},height=${IPUCU_ISARET_PX})`;
}

// ── SATIR SONU HANESİ (VIT-KIMLIK-A07 · Founder sade hâli, 2026-09-13) ───────
//    Editördeki satır sonu notları, yani Founder onayı bekleyen kapı, terfi
//    bekleyen ders ve uyarı, editörün kendi çizim yüzeyindedir ve dekorasyonun
//    görsel ekiyle aile simgesi taşıyabilir. Founder'ın sade hâli kararı yeni
//    çizim ve yeni renk istemez: not, raftaki mevcut simgenin zaten üretilen
//    anlam-renkli varyantıyla çizilir ve kelimesi yanında kalır.
//
//    MEKANİZMA: simge `before`, kelime `after` ekidir. VS Code tek bir ekte hem
//    resim hem metin basamaz, çünkü ikisi aynı CSS `content` alanına yazılır.
//    İki ek aynı dekorun satır sonundaki BOŞ aralığına oturur; `before` önce
//    çizildiği için sıra her zaman simge ve ardından kelimedir. Simge `light`
//    ve `dark` kanallarından verilir, dolayısıyla tema değişince editör doğru
//    varyantı kendisi seçer (eksen hanesiyle aynı desen).
//
//    NABIZ KORUNUR (Founder 2026-07-06 ve 2026-07-17): parlak evre simge ile
//    kelimedir ve simge notun anlam rengini taşır; sönük evre aynı simgenin
//    ailedeki mat varyantıdır ve kelime taşımaz. Bu, eski emojinin soluk renkle
//    çizilen sönük evresinin aile içindeki karşılığıdır.

/** Üç satır sonu notunun simgesi ve parlak evredeki anlam rengi. Anlam, notun
 *  kelimesinin taşıdığı kanon rozet renginin ailedeki karşılığıdır: onay ve
 *  terfi sarı, uyarı turuncudur. */
export const SATIR_SONU_NOTLARI = {
  onayBekliyor:  { simge: "kapi",  anlam: "uyari" },     // Founder onayı bekleyen kapı (eski 📬, sönük evresi 📪)
  terfiBekliyor: { simge: "terfi", anlam: "uyari" },     // terfi bekleyen bellek dersi (eski 🎓)
  uyari:         { simge: "uyari", anlam: "turuncu" },   // uyarı satırı (eski ⚠️)
} as const satisfies Record<string, { simge: SatirSimgesi; anlam: AnlamRengi }>;
export type SatirSonuNotu = keyof typeof SATIR_SONU_NOTLARI;
export type NabizEvresi = "parlak" | "sonuk";
/** Sönük evrenin anlamı: ailenin mat rengi (bekliyor evresinin rengi). */
export const SONUK_ANLAM: AnlamRengi = "notr";

/** Bir satır sonu notunun üretilmiş varyantı (eklenti köküne göreli yol). */
export function satirSonuVaryanti(not: SatirSonuNotu, evre: NabizEvresi, tema: SimgeTemasi): string {
  const { simge, anlam } = SATIR_SONU_NOTLARI[not];
  return satirSvgVaryanti(simge, evre === "parlak" ? anlam : SONUK_ANLAM, tema);
}

/**
 * Satır sonu notunun dekorasyon seçenekleri. Simge `before`, kelime `after`
 * ekidir; kelime verilmezse (sönük evre) yalnız simge çizilir. Dekor aralığı
 * satırın sonunda BOŞ olmalıdır, yoksa `before` satırın başına düşer.
 */
export function satirSonuSecenekleri(
  kabuk: typeof vscode,
  extensionUri: vscode.Uri,
  not: SatirSonuNotu,
  evre: NabizEvresi,
  etiket?: { readonly metin: string; readonly renk: string },
): vscode.DecorationRenderOptions {
  const ek = (tema: SimgeTemasi): vscode.ThemableDecorationAttachmentRenderOptions => ({
    contentIconPath: kabuk.Uri.joinPath(extensionUri, satirSonuVaryanti(not, evre, tema)),
    // Üretilmiş SVG boyutsuzdur; em ölçüsü simgeyi yazı boyuna bağlar. Sol pay
    // eski notun iki boşluğunun, sağ pay simge ile kelime arasının yeridir.
    width: "1em", height: "1em", margin: "0 0.35em 0 1.2em",
  });
  return {
    light: { before: ek("acik") },
    dark: { before: ek("koyu") },
    ...(etiket ? { after: { contentText: etiket.metin, color: etiket.renk } } : {}),
  };
}

/** .sar dosya ikonu (Founder hükmü 2026-08-04): dosyaların kimliği MARKA
 *  ikonudur — Founder'ın kendi çizimi olan gradyanlı sarmal birebir kullanılır;
 *  geometrik aile IDE içindeki eksen satırlarının dilidir, dosya ikonunun değil. */
export const DOSYA_IKON_KAYNAGI = "ikonlar/sarmal.svg";
export const DOSYA_IKONU: Record<SimgeTemasi, string> = {
  acik: DOSYA_IKON_KAYNAGI,
  koyu: DOSYA_IKON_KAYNAGI,
};

// ── EDİTÖR HANESİ (VIT-KIMLIK-A06 · Founder hükmü 2026-08-04: "ide içerisinde ──
//    dosya, mesela blok/katman yazan yerlerde de görünmesi gerekiyor") —
//    geometrik aile kaynak dosyanın İÇİNDE de konuşur: açık bir .sar
//    editöründe altı eksen tipinin bildirim satırlarına, tip adının hemen
//    soluna ilgili simge dekorasyonla basılır.
//
//    MEKANİZMA SEÇİMİ (ölçülmüş gerekçe): TextEditorDecorationType +
//    satır-başına renderOptions.light/dark.before.contentIconPath.
//      • before eki simgeyi tip adının YANINA koyar — Founder'ın hükmü "yazan
//        yerde" der; gutterIconPath satırın dışına düşer ve kesme-noktası/
//        katla oklarıyla yarışır, inset/CodeLens ise satır yüksekliğini bozar.
//      • light/dark kanalları VS Code'un KENDİ tema anahtarına bağlıdır: aktif
//        tema değişince editör doğru varyantı kendisi seçer, ikinci bir
//        onDidChangeActiveColorTheme dinleyicisi kurulmaz.
//    Kaynak metne HİÇBİR düzenleme uygulanmaz: kaydetme, kopyalama, ayrıştırma
//    ve git yüzü baytı baytına aynı kalır (nöbet: sha256 önce=sonra).
//
//    PERFORMANS (Founder'ın kasma regresyonu tekrarlanamaz): parse maliyeti
//    SIFIRDIR — karar, öteki editör süsleriyle paylaşılan AST önbelleğinden
//    (onbellek.programAl · EKL-F9-A06) okur; belge değişimi gecikmeli
//    (debounce) tazelenir, tuş vuruşu başına boyama yapılmaz.

/** VS Code aralığına çevrilmeden önceki saf dekorasyon kararı (0-tabanlı konum). */
export interface EksenDekorKarari {
  readonly satir: number;
  readonly baslangic: number;
  readonly bitis: number;
  readonly tip: EksenTipi;
  readonly evre: KapsayiciEvre;
}

/**
 * Adım durumu → eksen evresi. Eksen ailesinin üretilmiş varyantları ÜÇ evre
 * taşır (bitti · sürüyor · bekliyor — arac/simge-uret.mjs kapsamı); beş Adım
 * durumu bu üç evreye dürüstçe iner: bitmemiş hiçbir durum "bitti" boyanmaz,
 * bloklu nötr kalır (kırmızıyı satır-içi tanı lensi ve rozetler konuşur —
 * ikinci bir kırmızı kanal salience bütçesini aşar, YUZ-4 ②).
 */
export const ADIM_EVRESI: Record<AdimDurumu, KapsayiciEvre> = {
  "tamamlandı":    "bitti",
  "geliştirmede":  "sürüyor",
  "doğrulanmamış": "sürüyor",
  "beklemede":     "bekliyor",
  "bloklu":        "bekliyor",
};

/** Bir eksen düğümünün RENK evresi — kaynağı kanonik durum.ts türetmesidir
 *  (YUZ-1.2 tek kaynak): kendi durumu olan düğüm onu konuşur, kapsayıcı alt
 *  ağacındaki Adımlardan türetir, durumsuz yaprak (Meyve) nötrdür. */
export function eksenEvresi(d: Dugum): KapsayiciEvre {
  const durum = adimDurumu(d);
  if (durum !== undefined && ADIM_YASAM_DURUMLARI.has(durum)) {
    return ADIM_EVRESI[durum as AdimDurumu];
  }
  if (d.cocuklar.length > 0) return kapsayiciEvre(durumTuret(adimDurumlariTopla(d)));
  return "bekliyor";
}

/**
 * Simge harfle yazılmış adın önüne konur; emoji yazımı zaten bir simgedir. Ad iki dilde de olabilir.
 * The icon goes before a name written in letters, in either language; an emoji spelling already is an icon.
 */
function iconWord(x: { ad: string; written?: string }, text: string | undefined, start: number): string | undefined {
  const word = writtenForm(x);
  return /^\p{L}/u.test(word) && text?.slice(start, start + word.length) === word ? word : undefined;
}

const EKSEN_KUMESI: ReadonlySet<string> = new Set<string>(EKSEN_TIPLERI);

/**
 * Belgedeki eksen bildirimlerinin dekorasyon kararlarını toplar. Program
 * paylaşılan önbellekten gelir (bu işlev parse ETMEZ); bozuk/geçici belgede
 * önbellek undefined verir ve o kare dekorsuzdur — editör akışı kesilmez.
 * Tablo asıl adla aranır, yer ise dosyadaki yazımla ölçülür (`Adım` ya da `Step`).
 * Emoji yazımlı satır (🍃) ZATEN bir simge taşıdığı için karar almaz. `tipler` kapısı
 * yalnız nöbetin mutasyon kanıtı içindir; üretimde daima çizelge kümesidir.
 */
export function eksenDekorKararlari(
  kaynak: string,
  program: Program | undefined,
  tipler: ReadonlySet<string> = EKSEN_KUMESI,
): EksenDekorKarari[] {
  if (!program) return [];
  const satirlar = kaynak.split("\n");
  const kararlar: EksenDekorKarari[] = [];
  const gez = (d: Dugum): void => {
    if (d.tur === "widget" && tipler.has(d.ad)) {
      const satir = d.satir - 1;
      const baslangic = d.sutun - 1;
      const word = iconWord(d, satirlar[satir], baslangic);
      if (word) {
        kararlar.push({
          satir, baslangic, bitis: baslangic + word.length,
          tip: d.ad as EksenTipi, evre: eksenEvresi(d),
        });
      }
    }
    for (const c of d.cocuklar) gez(c);
  };
  for (const b of program.bildirimler) gez(b);
  return kararlar;
}

/** Editörde duran simgeler: ağaç yokken yazıyla kayarlar, yoksa geç varan bir çizim onları yanlış satırda bırakırdı.
 *  The icons of each editor: without a tree they move with the text; a drawing that arrived late left them on wrong rows. */
function heldIcons<T extends { satir: number; baslangic: number; bitis: number }>() {
  const icons = new WeakMap<vscode.TextEditor, (T & { word: string })[]>();
  const reader = (doc: vscode.TextDocument) => (row: number): string => (row < doc.lineCount ? doc.lineAt(row).text : "");
  return {
    of(editor: vscode.TextEditor, fresh: readonly T[] | undefined): readonly T[] | undefined {
      if (!fresh) return icons.get(editor);
      const text = reader(editor.document);
      icons.set(editor, fresh.map((k) => ({ ...k, word: text(k.satir).slice(k.baslangic, k.bitis) })));
      return fresh;
    },
    move(editors: readonly vscode.TextEditor[], { document, contentChanges }: vscode.TextDocumentChangeEvent): void {
      for (const editor of editors) {
        const marks = icons.get(editor);
        if (marks && editor.document === document) icons.set(editor, wordsAfterEdit<T>(marks, contentChanges, reader(document)));
      }
    },
  };
}

/**
 * Eksen simge dekorasyonunun yaşam döngüsü. Tek dekorasyon türü açılışta
 * kurulur; simge farkı satır-başına renderOptions ile verilir (satirici
 * emsali). Belge değişimi `gecikmeMs` ile tazelenir — art arda tuş vuruşları
 * tek boyamaya iner ve Founder'ın kasma regresyonu geri gelemez.
 */
export function eksenDekorKaydi(
  context: vscode.ExtensionContext,
  kabuk: typeof vscode,
  gecikmeMs = 200,
): void {
  const tur = kabuk.window.createTextEditorDecorationType({
    rangeBehavior: kabuk.DecorationRangeBehavior.ClosedClosed,
  });

  // Simge URI'leri tembel kurulur ve anahtar başına BİR KEZ üretilir
  // (6 tip × 3 evre = en çok 18 çift) — boyama döngüsü nesne üretmez.
  const uriBellek = new Map<string, { light: vscode.Uri; dark: vscode.Uri }>();
  const simgeUri = (tip: EksenTipi, evre: KapsayiciEvre): { light: vscode.Uri; dark: vscode.Uri } => {
    const anahtar = `${tip}|${evre}`;
    let cift = uriBellek.get(anahtar);
    if (!cift) {
      cift = {
        light: kabuk.Uri.joinPath(context.extensionUri, eksenSvgVaryanti(tip, evre, "acik")),
        dark:  kabuk.Uri.joinPath(context.extensionUri, eksenSvgVaryanti(tip, evre, "koyu")),
      };
      uriBellek.set(anahtar, cift);
    }
    return cift;
  };

  const ek = (uri: vscode.Uri): vscode.ThemableDecorationAttachmentRenderOptions => ({
    contentIconPath: uri,
    // Üretilmiş SVG boyutsuzdur (yalnız viewBox); em ölçüsü simgeyi yazı
    // boyuna bağlar, sağ pay simgeyi tip adından ayırır.
    width: "1em", height: "1em", margin: "0 0.4em 0 0",
  });

  const held = heldIcons<EksenDekorKarari>();
  const boya = (editor: vscode.TextEditor): void => {
    if (editor.document.languageId !== "sarmal") return;
    // Yarım kalmış bir satır simgeleri silmesin: ağaç yoksa eldeki simgeler yazıyla kaymış yerlerine çizilir.
    // A half-typed line must not wipe the icons: without a tree the last ones are drawn where the text took them.
    const program = programAl(editor.document);
    const marks = held.of(editor, program && eksenDekorKararlari(editor.document.getText(), program));
    if (!marks) return;
    const dekor: vscode.DecorationOptions[] = marks.map((k) => {
      const cift = simgeUri(k.tip, k.evre);
      return {
        range: new kabuk.Range(k.satir, k.baslangic, k.satir, k.bitis),
        renderOptions: { light: { before: ek(cift.light) }, dark: { before: ek(cift.dark) } },
      };
    });
    editor.setDecorations(tur, dekor);
  };

  const gorunenleriBoya = (): void => {
    for (const editor of kabuk.window.visibleTextEditors) boya(editor);
  };

  let zamanlayici: ReturnType<typeof setTimeout> | undefined;
  context.subscriptions.push(
    kabuk.window.onDidChangeVisibleTextEditors(gorunenleriBoya),
    kabuk.workspace.onDidChangeTextDocument((olay) => {
      if (olay.document.languageId !== "sarmal") return;
      held.move(kabuk.window.visibleTextEditors, olay);
      if (zamanlayici !== undefined) clearTimeout(zamanlayici);
      zamanlayici = setTimeout(() => { zamanlayici = undefined; gorunenleriBoya(); }, gecikmeMs);
    }),
    { dispose: (): void => {
        if (zamanlayici !== undefined) clearTimeout(zamanlayici);
        tur.dispose();
      } },
  );
  gorunenleriBoya();
}

// ── PARAMETRE HANESİ (VIT-KIMLIK-A08 · Founder isteği 2026-08-30: aile ───────
//    simgeleri editörde, ilgili oldukları parametrelerin yanında görünür).
//    A06'nın eksen deseni parametre satırlarına uzatılır: bir gövdedeki
//    `görev`, `sınır`, `referans`, `kabul` ve kardeşleri SATIR BAŞINDA
//    yazıldığında parametre adının soluna raftaki aile simgesi basılır.
//
//    TEK KAYNAK: parametre adından simgeye eşleme yalnız aşağıdaki çizelgede
//    yaşar. Çizelge dışı ad simge almaz; dekorasyon kodu hiçbir parametre
//    adını kendisi yazmaz. Değerler `SatirSimgesi` tipindedir, dolayısıyla
//    çizelge aileyi GENİŞLETEMEZ, yalnız raftaki mevcut çizimleri yerleştirir.
//    Eşlemenin dayanağı koni kartının alan başlıklarıdır (ARAYUZ_ISARETI):
//    aynı alan editörde ve kartta aynı simgeyle görünür.
//
//    PERFORMANS (PRF-A06 kapısının üstüne biner): karar YALNIZ görünür aralık
//    ve onun bir ekran üstü ile bir ekran altı için verilir; satır metni
//    yalnız aday satırlar için okunur, belge bütünüyle bölünmez. Program
//    paylaşılan AST önbelleğinden gelir. Belge değişimi ve kaydırma gecikmeli
//    tazelenir; her boyamanın süresi ölçülür ve çağırana bildirilir (eklenti
//    bunu Sarmal Performans kanalına yazar).

/** Parametre adı → satır simgesi. Anahtarlar kanonik parametre adlarıdır
 *  (dilin yazdığı biçim); değerler raftaki aile üyeleridir. */
export const PARAMETRE_SIMGESI: Readonly<Record<string, SatirSimgesi>> = {
  "görev":      "gorev",          // koni alanı: görev
  "sınır":      "sinir",          // koni alanı: sınır
  "dokunulmaz": "dokunulmaz",     // koni alanı: dokunulmaz
  "referans":   "referans",       // koni alanı: referans
  "kabul":      "kabul",          // koni alanı: kabul
  "yama":       "yama",           // koni alanı: yama
  "rapor":      "dosya",          // koni alanı: rapor
  "bağımlı":    "baglanti-geri",  // koni kartı: bağımlı olduğu düğümler
  "koşu":       "kosum",          // Adımın koşum kaydı
  "tarih":      "zaman",          // koşum dökümünün saati
  "kurallar":   "kural",          // beceri kartının kural listesi
};

/** Parametre simgelerinin anlam rengi: renksiz ikon karşılığı. Parametre durum
 *  taşımaz; RENK=DURUM kilidi (YUZ-4) eksen satırlarına aittir ve parametre
 *  simgesi o kanalla yarışmamalıdır. Değer bu modülde yazılmaz (YUZ-4.1). */
export const PARAMETRE_ANLAMI: AnlamRengi = "duz";

/** Bir parametre simgesinin üretilmiş varyantı (eklenti köküne göreli yol). */
export function parametreSvgVaryanti(simge: SatirSimgesi, tema: SimgeTemasi): string {
  return satirSvgVaryanti(simge, PARAMETRE_ANLAMI, tema);
}

/** Simge girintinin son iki harfine çizilir ve yer kaplamaz: eksi pay genişliğini geri alır, hizalı değer sütunu düz kalır.
 *  Ölçü, soldaki bağlantı çizgisine değmeyecek kadardır.
 *  The icon is drawn into the last two letters of the indentation and takes no room: the negative margin gives its width
 *  back, so an aligned value column stays straight. It is just small enough not to touch the connection line beside it. */
export const FIELD_ICON_BOX = { width: "0.85em", height: "0.85em", margin: "0 0.14em 0 -0.99em" } as const;

/** Satır aralığı — 0 tabanlı, iki uç dahil. */
export interface SatirAraligi {
  readonly bas: number;
  readonly son: number;
}

/** VS Code aralığına çevrilmeden önceki saf parametre dekor kararı (0 tabanlı). */
export interface ParametreDekorKarari {
  readonly satir: number;
  readonly baslangic: number;
  readonly bitis: number;
  readonly parametre: string;
  readonly simge: SatirSimgesi;
}

/**
 * Görünür aralıktaki parametre satırlarının dekor kararlarını toplar. Program
 * paylaşılan önbellekten gelir (bu işlev ayrıştırmaz). Bir parametre ancak
 * satırın İLK sözcüğüyse karar alır (satır başı), dosyada harfle yazılmışsa
 * karar alır (`görev` ya da `task`; dizgi ya da yorum içindeki ad AST'de
 * parametre değildir) ve ancak çizelgede varsa karar alır. `cizelge` parametresi yalnız nöbetin mutasyon kanıtı içindir.
 */
export function parametreDekorKararlari(
  program: Program | undefined,
  satirOku: (satir: number) => string | undefined,
  araliklar: ReadonlyArray<SatirAraligi>,
  cizelge: Readonly<Record<string, SatirSimgesi>> = PARAMETRE_SIMGESI,
): ParametreDekorKarari[] {
  if (!program || araliklar.length === 0) return [];
  const gorunur = (s: number): boolean => araliklar.some((a) => s >= a.bas && s <= a.son);
  const kararlar: ParametreDekorKarari[] = [];
  const gorulen = new Set<number>();

  const paramBak = (p: { ad: string; written?: string; satir: number; sutun: number; deger: Dugum["parametreler"][number]["deger"] }): void => {
    const simge = Object.hasOwn(cizelge, p.ad) ? cizelge[p.ad] : undefined;
    const satir = p.satir - 1;
    if (simge !== undefined && !gorulen.has(satir) && gorunur(satir)) {
      const metin = satirOku(satir);
      const baslangic = p.sutun - 1;
      const word = iconWord(p, metin, baslangic);
      if (word && metin!.slice(0, baslangic).trim() === "") {
        gorulen.add(satir);
        kararlar.push({ satir, baslangic, bitis: baslangic + word.length, parametre: p.ad, simge });
      }
    }
    degerGez(p.deger);
  };
  const degerGez = (d: Dugum["parametreler"][number]["deger"] | undefined): void => {
    if (!d) return;
    if (d.dugum) dugumGez(d.dugum);
    if (d.ogeler) for (const o of d.ogeler) degerGez(o);
  };
  const dugumGez = (d: Dugum): void => {
    for (const p of d.parametreler) paramBak(p);
    for (const p of d.ozellikler) paramBak(p);
    for (const c of d.cocuklar) dugumGez(c);
  };
  for (const b of program.bildirimler) dugumGez(b);
  return kararlar.sort((a, b) => a.satir - b.satir);
}

/** Görünür aralıkları bir ekran yukarı ve bir ekran aşağı genişletir; kısa
 *  kaydırmada simge sonradan belirmez. Sonuç belge sınırına kırpılır. */
export function payliAraliklar(
  gorunur: ReadonlyArray<SatirAraligi>,
  satirSayisi: number,
): SatirAraligi[] {
  return gorunur.map((a) => {
    const yukseklik = a.son - a.bas + 1;
    return { bas: Math.max(0, a.bas - yukseklik), son: Math.min(satirSayisi - 1, a.son + yukseklik) };
  });
}

/** Bir dekor boyamasının ölçümü — eklenti performans kanalına yazar. */
export interface DekorOlcumu {
  readonly sureMs: number;
  readonly simge: number;
  readonly satir: number;
  readonly tetik: "acilis" | "belge" | "kaydirma" | "editor";
}

/**
 * Parametre simge dekorasyonunun yaşam döngüsü (A06 kaydının ikizi). Tek
 * dekorasyon türü açılışta kurulur; simge farkı satır başına renderOptions
 * ile verilir. Belge değişimi `gecikmeMs`, kaydırma `kaydirmaGecikmeMs` ile
 * tazelenir. Her boyama ölçülür ve `olcum` verildiyse ona bildirilir.
 */
export function parametreDekorKaydi(
  context: vscode.ExtensionContext,
  kabuk: typeof vscode,
  olcum?: (o: DekorOlcumu) => void,
  gecikmeMs = 200,
  kaydirmaGecikmeMs = 60,
): void {
  const tur = kabuk.window.createTextEditorDecorationType({
    rangeBehavior: kabuk.DecorationRangeBehavior.ClosedClosed,
  });

  // Simge seçenekleri tembel kurulur ve simge başına BİR KEZ üretilir.
  const secenekBellek = new Map<SatirSimgesi, vscode.DecorationInstanceRenderOptions>();
  const secenek = (simge: SatirSimgesi): vscode.DecorationInstanceRenderOptions => {
    let s = secenekBellek.get(simge);
    if (!s) {
      const ek = (tema: SimgeTemasi): vscode.ThemableDecorationAttachmentRenderOptions => ({
        contentIconPath: kabuk.Uri.joinPath(context.extensionUri, parametreSvgVaryanti(simge, tema)),
        ...FIELD_ICON_BOX,
      });
      s = { light: { before: ek("acik") }, dark: { before: ek("koyu") } };
      secenekBellek.set(simge, s);
    }
    return s;
  };

  const held = heldIcons<ParametreDekorKarari>();
  const boya = (editor: vscode.TextEditor, tetik: DekorOlcumu["tetik"]): void => {
    const belge = editor.document;
    if (belge.languageId !== "sarmal") return;
    const bas = performance.now();
    const araliklar = payliAraliklar(
      editor.visibleRanges.map((r) => ({ bas: r.start.line, son: r.end.line })),
      belge.lineCount,
    );
    const program = programAl(belge);
    const kararlar = held.of(editor, program && parametreDekorKararlari(
      program,
      (n) => (n >= 0 && n < belge.lineCount ? belge.lineAt(n).text : undefined),
      araliklar,
    ));
    if (!kararlar) return;
    editor.setDecorations(tur, kararlar.map((k) => ({
      range: new kabuk.Range(k.satir, k.baslangic, k.satir, k.bitis),
      renderOptions: secenek(k.simge),
    })));
    olcum?.({
      sureMs: performance.now() - bas,
      simge: kararlar.length,
      satir: araliklar.reduce((t, a) => t + (a.son - a.bas + 1), 0),
      tetik,
    });
  };

  const gorunenleriBoya = (tetik: DekorOlcumu["tetik"]): void => {
    for (const editor of kabuk.window.visibleTextEditors) boya(editor, tetik);
  };

  let belgeZamanlayici: ReturnType<typeof setTimeout> | undefined;
  const kaydirmaZamanlayici = new Map<vscode.TextEditor, ReturnType<typeof setTimeout>>();
  context.subscriptions.push(
    kabuk.window.onDidChangeVisibleTextEditors(() => gorunenleriBoya("editor")),
    kabuk.window.onDidChangeTextEditorVisibleRanges((olay) => {
      if (olay.textEditor.document.languageId !== "sarmal") return;
      const onceki = kaydirmaZamanlayici.get(olay.textEditor);
      if (onceki !== undefined) clearTimeout(onceki);
      kaydirmaZamanlayici.set(olay.textEditor, setTimeout(() => {
        kaydirmaZamanlayici.delete(olay.textEditor);
        boya(olay.textEditor, "kaydirma");
      }, kaydirmaGecikmeMs));
    }),
    kabuk.workspace.onDidChangeTextDocument((olay) => {
      if (olay.document.languageId !== "sarmal") return;
      held.move(kabuk.window.visibleTextEditors, olay);
      if (belgeZamanlayici !== undefined) clearTimeout(belgeZamanlayici);
      belgeZamanlayici = setTimeout(() => { belgeZamanlayici = undefined; gorunenleriBoya("belge"); }, gecikmeMs);
    }),
    { dispose: (): void => {
        if (belgeZamanlayici !== undefined) clearTimeout(belgeZamanlayici);
        for (const z of kaydirmaZamanlayici.values()) clearTimeout(z);
        kaydirmaZamanlayici.clear();
        tur.dispose();
      } },
  );
  gorunenleriBoya("acilis");
}

// ── WEBVIEW HANESİ (VIT-KIMLIK-A07 · dördüncü görev maddesinin ULAŞILABİLİR ──
//    yarısı). Founder 2026-08-05 hükmü arayüz işaretlerini kilitli vektörel
//    aileye bağlar. Ölçüm, hükmün uygulanabildiği yüzeyin dört tane olduğunu
//    gösterdi: ağaç öğesinin ikon alanı, panel ile etkinlik çubuğu ikonu,
//    editör dekorasyonunun ikon alanı ve WEBVIEW İÇİNDEKİ İŞARETLEME. İlk üçü
//    daha önceki hanelerde yaşar; bu hane dördüncüsünü kurar.
//
//    MEKANİZMA (ölçülmüş gerekçe): webview'e simge <img> ile değil GÖMÜLÜ SVG
//    olarak girer. Gerekçe YUZ-4.1'dir — <img> etiketi currentColor ÇÖZMEZ ve
//    simgeyi temadan kopuk sabit bir renge mahkûm eder; gömülü SVG ise
//    kapsayıcısının renk rolünü miras alır, dolayısıyla renk değeri hiçbir
//    yerde yazılmaz. Erişilebilirlik korunur: simge `aria-hidden` işaretlidir
//    ve METİN ETİKETİN YERİNE GEÇMEZ, yalnız yanında durur (YUZ-4.2).

/** Gömülü SVG önbelleği — aynı simge her boyamada diskten okunmaz. */
const govdeBellek = new Map<string, string>();

/**
 * Bir satır simgesinin webview'e GÖMÜLECEK ham SVG gövdesi. `oku` parametresi
 * dosya okuyucusudur ve çağıran tarafından verilir; bu modül `node:fs` bağımlısı
 * DEĞİLDİR ve saflığını (vscode'suz, yan etkisiz) korur.
 */
export function satirSvgGovdesi(
  ad: SatirSimgesi,
  oku: (goreliYol: string) => string,
): string {
  let govde = govdeBellek.get(ad);
  if (govde === undefined) {
    govde = oku(satirSvgKaynagi(ad))
      .replace(/^\s*<svg /, '<svg class="sr-simge" width="1em" height="1em" aria-hidden="true" focusable="false" ')
      .replace(/\n\s*/g, " ")
      .trim();
    govdeBellek.set(ad, govde);
  }
  return govde;
}

/**
 * Bir EKSEN simgesinin webview'e gömülecek ham SVG gövdesi — satır simgesinin
 * ikizidir ve aynı önbelleği paylaşır. Okuma modunun yapı ağacı plan
 * kademelerini (Faz · Blok · Katman · AltKatman · Adım · Meyve) kendi
 * simgeleriyle çizsin diye vardır; ikinci bir çizim yolu doğmaz, çünkü kaynak
 * yine `eksenSvgKaynagi` rafıdır. Önbellek anahtarı eksen adıyla önekli
 * tutulur, böylece satır çizelgesiyle çakışmaz.
 */
export function eksenSvgGovdesi(
  tip: EksenTipi,
  oku: (goreliYol: string) => string,
): string {
  const anahtar = `eksen:${tip}`;
  let govde = govdeBellek.get(anahtar);
  if (govde === undefined) {
    govde = oku(eksenSvgKaynagi(tip))
      .replace(/^\s*<svg /, '<svg class="sr-simge" width="1em" height="1em" aria-hidden="true" focusable="false" ')
      .replace(/\n\s*/g, " ")
      .trim();
    govdeBellek.set(anahtar, govde);
  }
  return govde;
}

/** Sınama kolaylığı: gömülü SVG önbelleğini boşaltır (mutasyon nöbeti kullanır). */
export function govdeBellegiBosalt(): void { govdeBellek.clear(); }

/**
 * ARAYÜZ İŞARETİ ÇİZELGESİ — bugün yüzeylerde emojiyle çizilen her işaretin
 * ailedeki karşılığı. Çizelge TEK KAYNAKTIR: bir yüzey "hangi simge" diye
 * sormaz, metnini `aileyeCevir` süzgecinden geçirir ve karşılık buradan gelir.
 * Böylece aynı emoji iki yüzeyde iki ayrı simgeye çevrilemez.
 *
 * Kapsam yalnız ULAŞILABİLİR yüzeylerdir. Ailenin fiziksel olarak ulaşamadığı
 * yüzeyler (komut paleti başlığı yalnız codicon alır, bildirim ve tanı iletisi
 * düz metindir, durum çubuğu yalnız codicon yazı tipi basar, ağaç öğesinin
 * etiketi ve açıklaması resim taşımaz) bu çizelgenin dışındadır. Founder'ın
 * sade hâli kararı (2026-09-13) oralardaki akıbeti bağladı: işaret düşer ve
 * yalnız kelime kalır.
 */
export const ARAYUZ_ISARETI: Readonly<Record<string, SatirSimgesi>> = {
  "🃏": "kart",             // koni kartının başlığı
  "🎯": "gorev",            // koni alanı: görev
  "✅": "kabul",            // koni alanı: kabul
  "🚧": "sinir",            // koni alanı: sınır
  "🛑": "dokunulmaz",       // koni alanı: dokunulmaz
  "📚": "referans",         // koni alanı: referans
  "📄": "dosya",            // koni alanı: rapor
  "🩹": "yama",             // koni alanı: yama
  "📏": "kural",            // koni kartı: bağlı kurallar
  "📂": "dosya",            // koni kartı: dosyada aç
  "⬅️": "baglanti-geri",    // koni kartı: bağımlı olduğu düğümler
  "➡️": "baglanti-ileri",   // koni kartı: etkilediği düğümler
  "⚡": "dogrudan",         // kenar notu: doğrudan
  "🌊": "gecisli",          // kenar notu: geçişli
  "🔒": "kilit",            // ebedi kural
  "⚖️": "anayasa",          // kural otoritesi: anayasa
  "📋": "politika",         // kural otoritesi: politika
  "🔧": "tercih",           // kural otoritesi: tercih
  "🔬": "kosum",            // konuşma kartının başlığı
  "🕐": "zaman",            // konuşma özeti: saat
  "👤": "kisi",             // konuşma özeti: ajan
  "🎫": "jeton",            // konuşma özeti: token
  "⚙️": "beceri",           // konuşma kartı: beceriler
  "📤": "giden",            // konuşma kartı: ham istem
  "📥": "gelen",            // konuşma kartı: ham yanıt
};

const ISARET_DESENI = new RegExp(
  Object.keys(ARAYUZ_ISARETI)
    .sort((a, b) => b.length - a.length)   // uzun eşleşme önce: "⚙️" (VS16'lı) "⚙"den önce denenir
    .map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"), "gu");

/**
 * Bir yüzey metnindeki her arayüz işaretini ailedeki karşılığıyla değiştirir.
 * Çizelgede karşılığı olmayan işaret DOKUNULMADAN geçer — sessizce silinmez,
 * çünkü kaybolan bir işaret nöbetten de kaçar; kalanı arayüz nöbeti sayar.
 */
export function aileyeCevir(metin: string, oku: (goreliYol: string) => string): string {
  return metin.replace(ISARET_DESENI, (e) => {
    const ad = ARAYUZ_ISARETI[e];
    return ad ? satirSvgGovdesi(ad, oku) : e;
  });
}

// ── 🏢 BİNA HANESİ (PNL-A31 · IKD-BIN-E06 · Founder kararı 2026-12-31) ───────────────────────────
//    Bina ağacının simgeleri ailenin bu hanesinde, anlamlarıyla birlikte tek tabloda yaşar: hangi simgenin ne
//    anlama geldiği buradan okunur ve panel çizimi yalnız buradan alır. Kimlikler bina ağacının satır türlerine
//    `bina-gorunum.ts` içindeki BINA_SIMGESI tablosuyla bağlanır. Çizimler on altılık ızgarada, currentColor
//    konturludur; webview codicon yazı tipi taşımadığı için panel bu çizimleri satır içi SVG olarak basar.
//    The icons of the building tree live in this group of the family, in one table with their meanings: the
//    panel takes its drawings from here only.

/** Bina hanesinin bir simgesi: iki dilde anlamı ve çizimi. / One icon of the building group: its meaning and its drawing. */
export interface BinaSimgesi {
  anlam: { tr: string; en: string };
  cizim: string;
}

/** Bina hanesi: kimlik → anlam ve çizim. / The building group: id → meaning and drawing. */
export const BINA_SIMGE_AILESI: Readonly<Record<string, BinaSimgesi>> = {
  "organization": {
    anlam: { tr: "Şirketin kendisi: binanın kökü; logo yoksa bu simge görünür", en: "The company itself: the root of the building; shown when there is no logo" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="4.4" r="2"/><path d="M4.6 11.6a3.4 3.4 0 0 1 6.8 0"/><circle cx="3.2" cy="7.2" r="1.4"/><circle cx="12.8" cy="7.2" r="1.4"/><path d="M1 12.6a2.4 2.4 0 0 1 3-2.2M15 12.6a2.4 2.4 0 0 0-3-2.2"/></g>`,
  },
  "law": {
    anlam: { tr: "Yasama: yönetim katının yasası ve yönetim katındaki projenin başlığı", en: "Legislature: the law of the management floor, and the heading of a project on that floor" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2v11M5 13.6h6M2.8 4.4h10.4M2.8 4.4 1.3 8.6M2.8 4.4l1.5 4.2M13.2 4.4l-1.5 4.2M13.2 4.4l1.5 4.2"/><path d="M1.1 8.6h3.4a1.7 1.7 0 0 1-3.4 0zM11.5 8.6h3.4a1.7 1.7 0 0 1-3.4 0z"/></g>`,
  },
  "checklist": {
    anlam: { tr: "Yürütme: takımın ve ajanların görevleriyle ilgili kayıtlar; durum kayıtları, kartlar ve görev emirleri", en: "Executive: the records of the duties of the team and of the agents; status records, cards and task orders" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 4.2 L3.4 5.4 L5.4 3.2 M2.2 8.2 L3.4 9.4 L5.4 7.2 M2.2 12.2 L3.4 13.4 L5.4 11.2 M7.6 4.4 L13.8 4.4 M7.6 8.4 L13.8 8.4 M7.6 12.4 L13.8 12.4"/></g>`,
  },
  "shield": {
    anlam: { tr: "Yargı: bağımsız denetçinin hükümleri ve güvenlik bulguları", en: "Judiciary: the verdicts of the independent auditor and the security findings" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.8 L13.4 3.8 L13.4 7.6 C13.4 10.6 11.2 13 8 14.2 C4.8 13 2.6 10.6 2.6 7.6 L2.6 3.8 Z"/><path d="M5.6 8 L7.3 9.7 L10.6 6.2"/></g>`,
  },
  "building": {
    anlam: { tr: "Ofis: ikinci kattaki bir şirketin ofisi; projeleri içinde durur", en: "Office: the office of a company on floor two; its projects stand inside it" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 14 L3.2 2.4 L10.4 2.4 L10.4 14 M10.4 6.6 L13.2 6.6 L13.2 14 M1.8 14 L14.4 14"/><path d="M5.4 5 L5.5 5 M8.1 5 L8.2 5 M5.4 7.6 L5.5 7.6 M8.1 7.6 L8.2 7.6 M5.4 10.2 L5.5 10.2 M8.1 10.2 L8.2 10.2"/></g>`,
  },
  "type-hierarchy": {
    anlam: { tr: "Zemin: bütün ofislerin bağlandığı ortak omurganın bir kitaplığı", en: "Ground: a library of the shared backbone that every office connects to" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="1.9"/><circle cx="3.2" cy="3.4" r="1.3"/><circle cx="12.8" cy="3.4" r="1.3"/><circle cx="8" cy="13.4" r="1.3"/><path d="M6.6 6.7 L4.1 4.3 M9.4 6.7 L11.9 4.3 M8 9.9 V12.1"/></g>`,
  },
  "rocket": {
    anlam: { tr: "Proje: bir ofisin ya da zeminin içindeki, kendi kökü olan iş", en: "Project: work with a root of its own, inside an office or on the ground floor" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.6c2.2 1.6 3.2 4 3 7l-1.4 2.4H6.4L5 8.6c-.2-3 .8-5.4 3-7z"/><circle cx="8" cy="6" r="1.1"/><path d="M5 8.6 3.2 10.8l2.4.5M11 8.6l1.8 2.2-2.4.5M7 13l1 1.6 1-1.6"/></g>`,
  },
  "person": {
    anlam: { tr: "Kişi: bir ofisin müşterisi ya da bir rol kartı", en: "Person: a client of an office, or a role card" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5" r="2.6"/><path d="M3 14a5 5 0 0 1 10 0"/></g>`,
  },
  "archive": {
    anlam: { tr: "Bina dışı: katı ilan edilmemiş kitaplıklar", en: "Outside the building: libraries without a floor" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.8" y="2.6" width="12.4" height="3.2" rx=".6"/><path d="M2.8 5.8 L2.8 13.4 L13.2 13.4 L13.2 5.8 M6.4 8.4 L9.6 8.4"/></g>`,
  },
  "book": {
    anlam: { tr: "Anayasa: bütün binayı bağlayan kurallar", en: "Constitution: the rules that bind the whole building" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4.2 C6.6 3 4.4 2.6 2 2.8 L2 12.6 C4.4 12.4 6.6 12.8 8 14 C9.4 12.8 11.6 12.4 14 12.6 L14 2.8 C11.6 2.6 9.4 3 8 4.2 Z M8 4.2 L8 14"/></g>`,
  },
  "notebook": {
    anlam: { tr: "Yönetmelikler ve durum kayıtları: bir alanın çalışma kuralları ve nerede kalındığının kaydı", en: "Regulations and status records: the working rules of one area, and the record of where the work was left" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.2" y="1.8" width="10" height="12.4" rx="1"/><path d="M5.6 1.8 L5.6 14.2 M2 4.6 L4.4 4.6 M2 8 L4.4 8 M2 11.4 L4.4 11.4 M7.8 5.2 L11 5.2 M7.8 7.6 L11 7.6"/></g>`,
  },
  "verified": {
    anlam: { tr: "Kararlar ve hükümler: mühürlenmiş bir karar ya da bir incelemenin sonucu", en: "Decisions and verdicts: a sealed decision, or the result of a review" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.6 L9.6 2.9 L11.7 2.7 L12.2 4.8 L14 5.9 L13.2 7.9 L14 9.9 L12.2 11 L11.7 13.1 L9.6 12.9 L8 14.2 L6.4 12.9 L4.3 13.1 L3.8 11 L2 9.9 L2.8 7.9 L2 5.9 L3.8 4.8 L4.3 2.7 L6.4 2.9 Z"/><path d="M5.6 8 L7.3 9.7 L10.6 6.3"/></g>`,
  },
  "symbol-color": {
    anlam: { tr: "Arayüz dili: ürünlerin ortak görünümü", en: "Interface language: the shared look of the products" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.8 A6.2 6.2 0 1 0 8 14.2 C9.2 14.2 9.6 13.4 9.2 12.6 C8.7 11.6 9.3 10.6 10.4 10.6 L11.8 10.6 A2.4 2.4 0 0 0 14.2 8.2 C14.2 4.6 11.4 1.8 8 1.8 Z"/><circle cx="5" cy="7" r=".9"/><circle cx="7.6" cy="4.6" r=".9"/><circle cx="10.8" cy="5.6" r=".9"/></g>`,
  },
  "folder": {
    anlam: { tr: "Klasör: bina dışındaki projesiz kitaplık ve biçimler", en: "Folder: a library without projects outside the building, and templates" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 3.4 L6.2 3.4 L7.6 5 L14.2 5 L14.2 13 L1.8 13 Z"/></g>`,
  },
  "file": {
    anlam: { tr: "Dosya: bir grubun birden çok dosyaya yayılan üyelerinden bir dosyanın taşıdıkları", en: "File: what one file holds, when the members of a group are spread over several files" },
    cizim: `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 1.8 L9.4 1.8 L12.4 4.8 L12.4 14.2 L4 14.2 Z M9.4 1.8 L9.4 4.8 L12.4 4.8"/><path d="M6.2 8 L10.2 8 M6.2 10.8 L10.2 10.8"/></g>`,
  },
};
