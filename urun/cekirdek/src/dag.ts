// ═══════════════════════════════════════════════════════════════════════════
// dag.ts — Bağımlılık Grafiği: DAG-denetim + ters-bağ türetme + topolojik sıra (ORK-3)
//
//   `bağımlı`/`besler` kenarlarından yönlü graf kurar; döngü (cycle) tespit eder
//   (döngüsel-bağımlılık = hata), ters-kenarları (ardıl) TÜRETİR (ORK-1.2 tek-kaynak:
//   yalnız `bağımlı`/`besler` yazılır, ardıl hesaplanır — `.sar`'a iki kez yazılmaz)
//   ve Kahn ile KARARLI topolojik sıra üretir. Saf — I/O yok (STR-3.1 soru-①:
//   deterministik graf işlemi → AÇIK). RAY-3'ten öne çekildi (ray1: "DAG-denetim +
//   ters-bağ-türetme yok"). Çok-bağımlı adım (ör. doğuş rehberi) kendiliğinden en sona düşer.
// ═══════════════════════════════════════════════════════════════════════════

import type { Dugum, Program, Deger } from "./sozdizim.ts";
import type { Tani } from "./tani.ts";
import { eskiTani } from "./tani-metinleri.ts";   // tanı cümlesi tek kaynakta yaşar (CDL-A02)
import { durumTuret, adimDurumlariTopla, ADIM_YASAM_DURUMLARI } from "./durum.ts";   // kapsayıcı sayaçları tek tanımdan gelir (durum ikizi yazılmaz)
import { DERS_DUNYASI, AD_ALANI_AYRACI, girisSinifi, adAlaniAyir, projeKapsamlari, kesinProjeKapsami, sahipProjeKapsami, onekKapsar, kapsamOneki, catiKapsamlari, kesinCatiKapsami, catiAltindaMi, type ProjeKapsami, type CatiKapsami } from "./kimlik.ts";   // OGR-5: karne ürün kapsamı — ders dünyası tek kaynaktan ayrılır · ORK-4: ad alanı çözümü TEK kaynaktan (KPS-ADA-A01) · MIM-1.2: klasör→Proje çözümü TEK kaynaktan (KPS-FAZ-A01) · MIM-1.1: klasör→ÇalışmaAlanı çözümü TEK kaynaktan (KPS-CAT-A01)

/** MIM-1.2 · katı üretim omurgasının plan kademeleri — proje çevriminin öznesi.
 *  Bir Proje kökü YALNIZ bu tiplere içerme kenarı verir; kanon, karar, hatırlatıcı
 *  ve durum düğümleri planın zaman ekseninde yaşamaz ve klasörden kök almaz.
 *
 *  Süzgecin ikinci ve ölçülmüş bir görevi daha vardır: Proje düğümünün KENDİSİ de
 *  kendi kökünün altında yaşadığı için, süzgeç kalkarsa Proje kendi kendisinin
 *  kapsayanı olur ve `kapsayan` zinciri bir öz-halkaya kapanır. Mutasyon ölçümü
 *  (2026-09-10) bunu somut olarak gösterdi: süzgeç sökülünce `grafCikar` alt-graf
 *  ata yürüyüşü (`while (a) … a = kapsayan`) sonlanmadı ve nöbet dosyası beş
 *  dakikada bitmedi. Tip süzgeci bu halkanın doğmasını yapısal olarak engeller. */
const PLAN_KADEMELERI: ReadonlySet<string> = new Set(["Faz", "Blok", "Katman", "AltKatman", "Adım"]);

/** Graf düğümü — `kod` taşıyan bir widget (çoğunlukla Adım). */
export interface DagDugum {
  kod: string;
  /** ORK-4 · KOD AD ALANI (KPS-KOD-A01): kod kardeş bir Projede de ilan edilmişse
   *  `kod` alanı `PRJ::KOD` anahtarını taşır ve düğümün ilan edildiği ÇIPLAK kod
   *  burada durur. Kod ortak değilse alan hiç dolmaz — tek projeli bir deponun
   *  grafı bu alandan tek bayt etkilenmez. */
  yerelKod?: string;
  tip: string;            // Adım · Faz · Blok …
  dosya: string;
  satir: number;
  sutun: number;
  durum?: string;         // Adım durumu (beklemede·geliştirmede·tamamlandı·bloklu) — durum-tutarlılığı için
  ad?: string;            // insan-adı (HTR-YOLHARITASI-INSAN-ADI · Mini Graf etiketi; yoksa koda düşer)
  ne?: string;            // düğümün niyeti (Adım-seçici/ŞEF panel özeti için — ilk cümle alınır)
  kapsayan?: string;      // en yakın KOD'lu kapsayıcının kodu (içerme kenarı — TÜRETİLİR, ORK-1.2)
  oncekiler: string[];    // bu düğümden ÖNCE gelmeliler (`bağımlı` + `besler`den)
  sonrakiler: string[];   // TÜRETİLMİŞ ardıl: bu düğümden SONRA gelenler (ORK-1.2 — yazılmaz)
  /** hatırlatıcı-rayı turu (IDA dogfood oturum-2 · BUG-2): `hatırlat` YUMUŞAK kenar — topolojik
   *  sıraya (oncekiler/sonrakiler) GİRMEZ (ileri-bağlam, sıra kısıtı değil).
   *  hatırlatanlar = bu düğüme `hatırlat` eden Hatırlatıcı KOD'ları (gelen);
   *  hatırlatıyor = bu düğümün `hatırlat` hedefleri (giden — düğüm Hatırlatıcı'ysa). */
  hatırlatanlar?: string[];
  hatırlatıyor?: string[];
  /** RF-T6-A02 + Sol denetimi (2026-07-19 KISMİ KABUL ①): `dayanak` da YUMUŞAK
   *  kenardır — topolojik sıraya GİRMEZ (yasa bağı, iş sırası değil); graf/gezin
   *  yapısal bağ olarak serer. dayanıyor = bu Kural'ın dayandığı Karar KOD'ları
   *  (giden); dayananlar = bu Karar'a dayanan Kural KOD'ları (gelen — türetilir). */
  dayanıyor?: string[];
  dayananlar?: string[];
  /** VIT-GRAF-A12: `üretir` de YUMUŞAK kenardır — `hatırlat`/`dayanak` deseninin
   *  TESLİM ikizi. Topolojik sıraya (oncekiler/sonrakiler) GİRMEZ: meyve bir iş
   *  sırası kısıtı değil, bir Adım'ın ne teslim ettiğinin beyanıdır. üretiyor =
   *  bu Adım'ın `üretir` hedefleri (giden — hedef çözülmese de beyan kaydolur);
   *  üretenler = bu meyveyi üreten Adım KOD'ları (gelen — türetilir). */
  üretiyor?: string[];
  üretenler?: string[];
  /** VIT-GRAF-A12 · ZEMİN: kapsayıcının (Faz·Blok·Katman·AltKatman) Takım ya da
   *  Teknoloji hedefli zemin kenarı. Zemin iki tip-saf kenarla yazılır (MIM-1.4 ·
   *  KPS-CEL-A01 · Founder hükmü 2026-09-19): `kullanır:` Teknolojiye, `takım:`
   *  Takıma yönelir ve ikisi de bu kayda iner; Takım/Teknoloji hedefli eski
   *  `bağımlı` yazımı da, kanon onu artık zemin beyanı saymasa bile, çizim
   *  kaybolmasın diye aynı kayda inmeyi sürdürür. Bu kenar yürütme sırası KURMAZ, zemin kurar ("bu katman şu
   *  takımın ve şu teknolojinin üstünde durur"). genislet() bağımlı kenarını
   *  yaprak Adımlara açtığı için kapsayıcının kendisinde hiçbir iz kalmıyordu
   *  (ölçüm: 149 Katman düğümünün SIFIRI oncekiler/sonrakiler taşıyor); graf yüzü
   *  kapsayıcının zeminini gösterebilsin diye burada ayrıca korunur.
   *  `oncekiler`/`sonrakiler` bundan etkilenmez. */
  zemin?: string[];
  /** VIT-GRAF-A12 · MEVSİM: Blok'un bağlı olduğu Faz'ın kodu (zaman-ekseni
   *  aidiyeti — MIM-1.2). Kaynak, Faz'ın `çağır` çocuklarıdır: gerçek `çağır`
   *  yazımı da Blok'un `mevsim:` alanından mevsimNormalize'ın kurduğu SANAL
   *  kenar da aynı çocukta buluşur; bu yüzden burada `mevsim:` alanı yeniden
   *  okunmaz ve çevrim tek noktada kalır. Fiziksel iç içe geçen Blok'un bağı
   *  zaten `kapsayan` alanındadır. Ölçülmüş kusur (Founder 2026-08-10): bağını
   *  mevsim alanıyla kuran Blok grafta köksüz görünüyordu, çünkü kenar listesi
   *  yalnız bağımlı, besler ile üretir tanıyordu ve 18 canlı çağır kenarının
   *  sıfırı Dag'a iniyordu. */
  mevsim?: string;
  /** VIT-GRAF-A12: düğümün BEYAN ettiği teslim yolu (`dosya:` parametresi).
   *  DİKKAT — yukarıdaki `dosya` alanından FARKLIDIR: `dosya` düğümün yaşadığı
   *  `.sar` KAYNAĞIDIR, bu ise düğümün diskte ürettiğini söylediği yerdir.
   *  Beyan ile gerçeği karşılaştıran yüzeyler (Mini Graf boş camı) bunu okur. */
  beyanYolu?: string;
  /** MIM-1.2 · ZAMAN: Faz'ın `hedefTarih` beyanı ("YYYY-AA-GG" ya da "YYYY-AA"). Kardeş
   *  Faz sırası bu alandan türer (fazKarsilastir); yalnız Faz düğümünde dolar. */
  hedefTarih?: string;
  /** IKD-BIN-A11 · KLASÖR: düğümün dosyasını taşıyan en derin ilanlı klasörün (yolu ilan
   *  edilmiş Raf ya da Kitaplık) kodu. TÜRETİLİR ve yalnız dosyasının kök düzeyinde
   *  tanımlanmış düğümde dolar; iç içe yazılmış düğümün bağı zaten `kapsayan`
   *  alanındadır. `kapsayan` alanına dokunmaz: karne, sahiplik ve yürütme sırası bu
   *  alandan etkilenmez. / The declared folder the file of the node lives in; derived. */
  klasör?: string;
  /** IKD-BIN-A11: klasör düğümünün çözülmüş öneki (ilan dosyasının dizini ve üst
   *  klasörlerin yolları ile birlikte; ayraçla biter). Yalnız yolu ilan edilmiş Raf ve
   *  Kitaplıkta dolar. / The resolved prefix of a folder node. */
  klasörYolu?: string;
  /** IKD-BIN-A11 · ORK-2.2: yazılı `içerir` kenarı YUMUŞAK kenardır; yapısal kapsamı
   *  söyler ve yürütme sırası kurmaz. içeriyor = bu düğümün yazdığı hedefler (giden);
   *  içerenler = bu düğümü içerdiğini yazan düğümler (gelen, türetilir). Çözülemeyen
   *  hedef buraya girmez; onu kırık atıf tanısı söyler. / The written containment edge. */
  içeriyor?: string[];
  içerenler?: string[];
}

export interface Dag {
  dugumler: Map<string, DagDugum>;
  /** Çözülmeyen kenar uçları (ORK-1.2 ① kopuk-zincir): `bağımlı`/`besler` hedefi hiçbir
   *  KOD'lu düğüme bağlanamadı — kenar SESSİZCE düşerdi (yanlış sıra üretirdi),
   *  artık kaydedilir ve `kopukZincirTanilari` uyarır. */
  kopuk: Array<{ kaynak: string; hedef: string; kenar: "bağımlı" | "besler"; dosya: string; satir: number; sutun: number }>;
  /** Öz-bağımlılık beyanları (TUR-2 · Terra kanıtı: `bağımlı: [KENDİSİ]` ne kenar
   *  ne tanı üretiyordu — sessiz atlanıyordu). Doğrudan (hedef=kendisi) VE dolaylı
   *  (hedef kendi kapsayıcısı → genişleme kendini içerir) hâlleri kaydedilir;
   *  `ozBagimlilikTanilari` HATA üretir — bir iş kendinden önce gelemez. */
  oz: Array<{ kaynak: string; hedef: string; kenar: "bağımlı" | "besler"; dosya: string; satir: number; sutun: number }>;
  /** ORK-4 · ÇAPRAZ-PROJE YÜRÜTME KENARI (KPS-ADA-A01): ad alanlı hedefi bu grafın
   *  evreninde değil KARDEŞ bir projede çözülen `bağımlı`/`besler` kenarları. Kenar
   *  kopuk DEĞİLDİR — hedefi gerçekten vardır, yalnız başka bir deponun kökünde
   *  yaşadığı için bu grafta bir düğüme karşılık gelmez ve yerel sıra hesabına
   *  giremez. ORK-1.2 ① hükmü gereği yine de sessiz düşmez: kenar burada kaydolur,
   *  böylece "yedi kenar nereye gitti" sorusunun ölçülebilir bir cevabı olur. */
  disProje: Array<{ kaynak: string; hedef: string; kenar: "bağımlı" | "besler"; dosya: string; satir: number; sutun: number }>;
  /** MIM-1.1 · ÇATIYA BAĞLANAMAYAN PROJE KÖKÜ (KPS-CAT-A01). Çatının ilan ettiği
   *  bir rafın altında yaşayan, dolayısıyla çatının çocuğu OLMASI GEREKEN, fakat
   *  bağı tekil ve kesin çözülemediği için köksüz bırakılan Proje kökleri. Bağ
   *  kurulamadığında çevrim susar (sessiz başarı taklidi yapmaz) ve susmanın
   *  kendisi burada ölçülebilir hâle gelir: aksi hâlde "çatı bu projeyi neden
   *  yutmuyor" sorusunun cevabı hiçbir yüzeyde okunamazdı. Bağ kurulduğunda ya
   *  da ortada hiç çatı yokken bu liste BOŞTUR — tek projeli bir depo bu
   *  alandan hiç etkilenmez. */
  catisiz: Array<{ proje: string; dosya: string; satir: number; sutun: number; sebep: string }>;
  /** ORK-4 · KARDEŞ PROJELERDE ORTAK KOD (KPS-KOD-A01 · Founder hükmü 2026-09-10).
   *  Aynı çatı altında birden çok Proje kökünün ilan ettiği kodlar ve hangi
   *  Projelerde ilan edildikleri. Bu bir KUSUR DEĞİL BEKLENEN DURUMDUR: şablondan
   *  doğan her müşteri aynı Kitaplık ve Raf kodlarını taşır ve taşımalıdır; liste
   *  tanı üretmez, yalnız çevrimin hangi kodları `PRJ::KOD` anahtarına aldığını
   *  ölçülebilir kılar. Tek projeli bir depoda BOŞTUR. */
  ortakKod: Array<{ kod: string; projeler: string[] }>;
  /** ORK-4 · AD ALANI OLMADAN AYRIŞAMAYAN PROJE KÖKÜ (KPS-KOD-A01). Aynı Proje
   *  kodu birden çok kök dizinde ilan edilmişse ad alanının kendisi çoğalmıştır:
   *  `PRJ-A::KOD` iki ayrı kökü aynı anda gösterir ve çevrim onları ayıramaz.
   *  Çevrim bu hâlde SUSAR (bugünkü ilk-tanım davranışı korunur) fakat susma
   *  burada adıyla ölçülür; araç "ayrıştırdım" demez, ayrıştıramadığını söyler. */
  ayrisamayan: Array<{ kod: string; dosyalar: string[] }>;
  /** MIM-1.2 · TERS FAZ BAĞIMLILIĞI (KPS-SIR-A01 · Founder hükmü 2026-09-29). Aynı
   *  Projenin Faz zincirinde öncülü SONRAKİ bir Fazda duran açık yürütme kenarları.
   *  Faz sırası kanondur ve kenar onunla çelişir; iki kenar birlikte grafa girseydi
   *  iki Fazın bütün yaprakları tek bir döngüde kilitlenirdi ve döngü tanısı yüzlerce
   *  Adımı tek tek sayardı. Bu yüzden çelişen açık kenar sıra hesabına GİRMEZ ve
   *  burada adıyla kaydolur; `fazSirasiTanilari` onu HATA olarak, iki ucu da
   *  tamamlanmış tarihsel çifti ise BİLGİ olarak bildirir. Alan
   *  isteğe bağlıdır: elle kurulan graf nesneleri onu taşımak zorunda değildir. */
  tersFaz?: Array<{ kaynak: string; hedef: string; kenar: "bağımlı" | "besler"; oncul: string; ardil: string; onculFazi: string; ardilFazi: string;
    /** Kenarın ters çiftlerinin hepsinde iki uç da tamamlanmış: çelişki tarihseldir. */
    tarihsel: boolean; dosya: string; satir: number; sutun: number }>;
  /** MIM-1.2 · YALNIZ Faz sırasından doğan kenar çiftleri (`önce\u0000sonra`). Aynı çift
   *  açık bir kenarla da yazılmışsa burada durmaz. Durum tutarlılığı bu çiftleri
   *  okumaz: önceki Faz açıkken sonraki Fazda başlamış ya da BİTMİŞ iş kendi adıyla (`erken-faz-işi`) ve
   *  kanondaki düzeyiyle bildirilir, genel bir durum çelişkisi olarak değil. */
  fazKenari?: ReadonlySet<string>;
  /** MIM-1.2 · Faz → (kardeş grubu, grup içindeki sıra). Grup, Fazın Projesidir;
   *  Projesi çözülemeyen Faz kendi dosyasında gruplanır (ders dünyası ve köksüz dosya). */
  fazSirasi?: ReadonlyMap<string, { grup: string; sira: number }>;
  /** MIM-1.2 · Adım → yürürlükte olduğu Faz (iç içe yazımdan ya da Blokun `çağır`
   *  ve `mevsim` bağından). Fazı çözülemeyen Adım bu haritada yer almaz. */
  adimFazi?: ReadonlyMap<string, string>;
}

/** Faz sırası kenar çiftinin anahtarı (`Dag.fazKenari`). */
export function fazKenarAnahtari(once: string, sonra: string): string {
  return `${once}\u0000${sonra}`;
}

/**
 * `dagKur` seçenekleri. Bugün tek kalemi ORK-4 kardeş kök kapısıdır ve bilinçli
 * olarak ENJEKTE edilir: `dagKur` saf kalır (STR-3.1), disk okuması çağıranın
 * elindedir ve sınama yüzü kapıyı bir dize kümesiyle taklit edebilir.
 */
export interface DagSecenegi {
  /**
   * ORK-4 · ad alanlı bir hedef kardeş projenin kökünde çözülüyor mu? Yalnız ad
   * alanı YÜKLÜ EVRENDE bulunamadığında sorulur; verilmezse kardeş kök hiç
   * okunmaz ve çözülmeyen ad alanlı hedef kopuk sayılır (bugünkü davranış).
   */
  adAlaniCozulur?: (hedef: string, kaynakDosya: string) => boolean;
}

export interface SiraSonuc {
  /** topolojik sıra (döngüde OLMAYAN düğümler, kararlı). */
  sira: string[];
  /** döngüde kalan düğümler (in-derece hiç 0'a inmeyen) — kararlı. */
  dongu: string[];
}

/** 🛡️ PRF-KP-B05 · isteğe bağlı yığın ölçümü. `topolojikSira` bu nesneyi ikinci
 *  parametre olarak alırsa koşu başında iki sayacı sıfırlar, yığına yapılan toplam
 *  ekleme sayısını ve görülen en yüksek yığın boyutunu buraya yazar; verilmezse
 *  gövde hiçbir sayaç tutmaz ve çıktı birebir aynı kalır. Kanca, yığının bellek
 *  büyümesinin düğüm sayısıyla doğrusal kaldığını (her düğüm yığına en fazla bir
 *  kez girer) koşu kanıtıyla gösteren nöbet içindir; `AsgariYigin` dışa açılmaz. */
export interface SiraOlcumu {
  /** yığına yapılan toplam ekleme sayısı (bir düğüm için en fazla bir). */
  ekleme: number;
  /** koşu boyunca görülen en yüksek yığın boyutu. */
  azamiBoyut: number;
}

// ── Yardımcılar (saf) ─────────────────────────────────────────────────────────

function param(node: Dugum, ad: string): Deger | undefined {
  return [...node.parametreler, ...node.ozellikler].find((p) => p.ad === ad)?.deger;
}

function kodDeger(node: Dugum): string | undefined {
  const d = param(node, "kod");
  return d && (d.tur === "kod" || d.tur === "metin") ? d.metin : undefined;
}

/** VIT-GRAF-A12 · ZEMİN kenarının iki ucu. Kaynak plan kapsayıcısıdır, hedef
 *  ZEMİN tipidir; ölçüm bu kenarın Katman→Katman hâlinin çalışma alanında hiç
 *  bulunmadığını, tamamının Takım (116) ve Teknoloji (35) hedefli olduğunu
 *  gösterdi — yani bu kenar yürütme sırası değil ZEMİN kurar. */
const KAPSAYICI_TIPLERI = new Set(["Faz", "Blok", "Katman", "AltKatman"]);
/** Graf yüzü de bu kümeyi okur (mini graf kenar sınıfını kaynağın tipinden
 *  türetir); İKİNCİ BİR ÇİZELGE yazılmasın diye dışa açıktır. */
export const ZEMIN_TIPLERI: ReadonlySet<string> = new Set(["Takım", "Teknoloji"]);

/**
 * IKD-BIN-A11: bir klasör ilanının çözülmüş öneki. `taban` üst klasörün önekidir, `yol` ilanın
 * göreli yoludur; `.` ve `..` çözülür ve sonuç ayraçla biter. Kök dizin boş önektir.
 * The resolved prefix of a folder declaration; it ends with a separator, and the root is empty.
 */
function klasorOneki(taban: string, yol: string): string {
  const mutlak = taban.startsWith("/");
  const parcalar: string[] = [];
  for (const p of `${taban}/${yol}`.replace(/\\/g, "/").split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") parcalar.pop(); else parcalar.push(p);
  }
  return parcalar.length ? `${mutlak ? "/" : ""}${parcalar.join("/")}/` : (mutlak ? "/" : "");
}

/** Bir kenar değerinden KOD hedeflerini çıkarır (tek `kod` ya da `liste`). */
function kenarHedefleri(deger: Deger): string[] {
  if (deger.tur === "liste") return (deger.ogeler ?? []).flatMap(kenarHedefleri);
  if (deger.tur === "kod" && deger.metin) return [deger.metin];
  return [];
}

/** MIM-1.2 · KARDEŞ FAZ SIRASI (Founder hükmü 2026-08-25): zaman ekseni kaynak
 *  sırasından değil TARİHTEN türer. Anahtar sözlük sırasıyla karşılaştırılır:
 *  günlü tarih olduğu gibi, ay hassasiyetli beyan ay sonu sayılarak ("YYYY-AA-99" —
 *  aynı ayın günlü tarihlerinden sonra, vade nöbetinin ay-sonu okumasıyla uyumlu),
 *  tarihsiz Faz dizilişin SONUNA ("9999-99-99") düşer; eşit anahtarı kaynak sırası
 *  çözer. Panel bu anahtarı buradan okur — ikinci bir çeviri yazılmaz (DIL-2). */
export function fazTarihAnahtari(hedefTarih?: string): string {
  const ham = hedefTarih?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(ham)) return ham;
  if (/^\d{4}-\d{2}$/.test(ham)) return `${ham}-99`;
  return "9999-99-99";
}

/** MIM-1.2 · DOSYA YOLUNUN DOĞAL SAYI SIRASI (KPS-SIR-A01). Faz dosyaları sıra
 *  önekiyle adlanır (`1_…`, `2_…`, `10_…`) ve düz sözlük sırası `10_` önekini `2_`
 *  önekinin önüne koyar; karşılaştırma sayı parçalarını sayı olarak okur. Eşit
 *  okunan iki farklı yol bayt sırasıyla ayrılır, böylece sıra daima toplamdır.
 *  Panel aynı işlevi okur; ikinci bir çeviri yazılmaz (DIL-2). */
export function dogalYolKarsilastir(a: string, b: string): number {
  if (a === b) return 0;
  return a.localeCompare(b, "tr", { numeric: true }) || (a < b ? -1 : 1);
}

/** Kardeş Faz karşılaştırıcısı: tarih anahtarı; eşitlikte ayrı dosyalar dosya yolunun
 *  doğal sayı sırasıyla, aynı dosyadakiler kaynak satırıyla dizilir (deterministik).
 *  KPS-SIR-A01: kardeş grubu artık dosyayı değil Projeyi kapsar; ayrı dosyalardaki
 *  eşit tarihli Fazları satır numarasıyla karşılaştırmak anlamsız bir sıra üretirdi. */
export function fazKarsilastir(
  a: { hedefTarih?: string; satir: number; dosya?: string },
  b: { hedefTarih?: string; satir: number; dosya?: string },
): number {
  const ka = fazTarihAnahtari(a.hedefTarih), kb = fazTarihAnahtari(b.hedefTarih);
  if (ka !== kb) return ka < kb ? -1 : 1;
  if (a.dosya !== undefined && b.dosya !== undefined && a.dosya !== b.dosya) return dogalYolKarsilastir(a.dosya, b.dosya);
  return a.satir - b.satir;
}

// ── Graf kurma (saf) ──────────────────────────────────────────────────────────

/**
 * Tüm programlardaki `kod`'lu widget'lardan bağımlılık grafiği kurar.
 *   `A bağımlı B` → B, A'dan ÖNCE (B ∈ A.oncekiler · A ∈ B.sonrakiler — türetilir).
 *   `A besler  B` → A, B'den ÖNCE (A ∈ B.oncekiler · B ∈ A.sonrakiler — türetilir).
 * Yalnız İKİ ucu da tanımlı kenarlar bağlanır (çözülmeyen hedef = referansTanilari işi).
 *
 * ORK-4 · ÇAPRAZ-PROJE AD ALANI (KPS-ADA-A01 · ikinci tur). Yürütme kenarının
 * hedefi `PRJ-A::KOD-X` yazımını taşıyabilir ve bu yazım bu modülde ÇÖZÜLMEDİĞİ
 * için kenar sessizce kopuyordu. Kusur canlı ölçülmüştür: laboratuvarın yedi
 * yürütme kenarının tamamı ad alanlı hedefe yönelmekte ve yedisinin de hedefi
 * açık deponun kökünde gerçekten tanımlı bulunmakta, buna karşılık `dugumler`
 * haritası çıplak KOD ile anahtarlandığı için ad alanlı anahtarın aranması daima
 * boş dönmekteydi. Aynı ad alanı referans, uygular ve kullanır kenarlarında dört
 * modülde tanındığı hâlde yürütme kenarında tanınmıyordu; onarım o boşluğu
 * kapatır ve hükmü GEVŞETMEZ: ad alanlı hedef yalnız kendi projesinin kapsamında
 * aranır, niteliksiz KOD'un çözümüne hiç dokunulmaz ve tesadüfî küresel eşleşme
 * hiçbir yeni yol kazanmaz.
 */
export function dagKur(programlar: ReadonlyMap<string, Program>, secenek?: DagSecenegi): Dag {
  const dugumler = new Map<string, DagDugum>();
  // kapsayıcı KOD → altındaki yaprak Adım KOD'ları (kapsayıcı-hedef genişlemesi için)
  const yapraklar = new Map<string, string[]>();

  // ①· PROJE ÇEVRİMİ (KPS-FAZ-A01 · MIM-1.2 · HTR-FAZ-PROJE-KENARI-GRAFTA-YOK):
  //    bir plan dosyasının yaşadığı Proje kökü, o dosyanın ÜST KADEMESİZ plan
  //    düğümlerine `kapsayan` olarak normalize edilir. Çevrim mevsim
  //    normalizasyonunun ikizidir ve aynı disiplini taşır: klasör→Proje çözümü
  //    burada YENİDEN HESAPLANMAZ, kimlik.ts'in tek kaynağından (projeKapsamlari
  //    + kesinProjeKapsami) okunur; bu modül yalnız çözülen kökü içerme kenarına
  //    çevirir. Ölçülmüş kusur (Founder 2026-09-09): `kapsayan` yalnız İÇ İÇE
  //    YAZIMDAN türediği için klasörle kurulan bağ grafta hiç görünmüyordu —
  //    PRJ-SARMAL kökü sorulduğunda otuz üç düğümün tamamı Kitaplık, Raf,
  //    Teknoloji ve Sınıflama olarak dönüyor, üç canlı Fazın hiçbiri alt grafa
  //    girmiyordu. MIM-1.2'nin Blok↔Faz yarısı motorda zorlanırken Faz↔Proje
  //    yarısı hiç kurulmamıştı; bu çevrim o yarıyı kurar.
  //
  //    SINIR: bağ yalnız klasör ilişkisi TEKİL VE KESİN olduğunda kurulur. Dosya
  //    hiçbir Proje kökünün altında yaşamıyorsa ya da aynı derinlikte iki AYRI
  //    Proje kodu onu kapsıyorsa çevrim uygulanmaz ve düğüm köksüz kalır
  //    (kesinProjeKapsami). Tesadüfî eşleşme hiçbir zaman bağ sayılmaz.
  //
  //   Proje kapsamları TEMBEL hesaplanır ve bu graftaki İKİ okur (proje çevrimi ile
  //   ORK-4 ad alanı çözümü) AYNI önbelleği paylaşır: bir depo ne plan düğümü ne
  //   `::` taşıyan hedef içeriyorsa tek bir ağaç bile dolaşılmaz, taşıyorsa da
  //   kapsam listesi koşu başına yalnız bir kez kurulur. Bu, kimlik çözümündeki
  //   kardeş kök okumasının tembelliğiyle aynı hükmün ikizidir.
  let kapsamOnbellegi: readonly ProjeKapsami[] | undefined;
  const kapsamlar = (): readonly ProjeKapsami[] => (kapsamOnbellegi ??= projeKapsamlari(programlar));
  const dosyaKoku = new Map<string, string | undefined>();
  /** Bu dosyanın üst kademesiz plan düğümlerine binecek Proje kodu (dosya başına bir kez). */
  const projeKoku = (dosya: string): string | undefined => {
    if (dosyaKoku.has(dosya)) return dosyaKoku.get(dosya);
    const kod = kesinProjeKapsami(dosya, kapsamlar())?.kod;
    dosyaKoku.set(dosya, kod);
    return kod;
  };

  // ①b· ÇATI ÇEVRİMİ (KPS-CAT-A01 · MIM-1.1 · Founder ölçümü 2026-09-10):
  //    üst kademesiz bir PROJE kökü, kendisini sarmalayan ÇalışmaAlanına
  //    `kapsayan` olarak normalize edilir. Çevrim proje çevriminin bir kademe
  //    YUKARISIDIR ve onunla aynı üç disiplini taşır. Birincisi, klasör→çatı
  //    çözümü burada YENİDEN HESAPLANMAZ; kimlik.ts'in tek kaynağından
  //    (catiKapsamlari + kesinCatiKapsami) okunur ve bu modül yalnız çözülen
  //    kökü içerme kenarına çevirir. İkincisi, iç içe yazımla zaten bir
  //    kapsayıcının içinde duran Proje dokunulmaz kalır: bağın yazım yeri
  //    değişmez, yalnız yazılmamış yerde türetilir. Üçüncüsü, bağ ancak ilan
  //    TEKİL VE KESİNSE kurulur; aynı derinlikte iki ayrı çatı kodu varsa
  //    çevrim susar ve susma `catisiz` listesinde ölçülür.
  //
  //    Ölçülmüş kusur (Founder 2026-09-10): çatı kökünden çözülen graf dört bin
  //    üç yüz doksan düğüm ve on beş kök döndürüyor, fakat çalışma alanı düğümü
  //    ile onun altında yaşayan Proje kökleri arasında hiçbir kenar
  //    bulunmuyordu; Nexivion Labs çatısı grafta VAR, sarmal · laboratuvar ve
  //    orkestrasyon Projeleri onun ALTINDA değil YANINDA öksüz duruyordu.
  //    Kusurun bedeli şudur: hiçbir yüzey ağaçları yan yana dizemez, çünkü
  //    hangi ağacın hangi çatıya ait olduğu graftan okunamaz.
  //
  //    SINIR: çevrimin öznesi YALNIZ `Proje` tipidir. Kanon, karar, kod,
  //    hatırlatıcı ve durum düğümleri çatıdan kök almaz; onların köksüzlüğü bir
  //    kusur değil tasarımdır ve ayrımın gerekçesi planın kayıt bloğundadır.
  let catiOnbellegi: readonly CatiKapsami[] | undefined;
  const catilar = (): readonly CatiKapsami[] => (catiOnbellegi ??= catiKapsamlari(programlar));
  const dosyaCatisi = new Map<string, string | undefined>();
  /** Bu dosyanın üst kademesiz Proje köküne binecek ÇalışmaAlanı kodu. */
  const catiKoku = (dosya: string): string | undefined => {
    if (dosyaCatisi.has(dosya)) return dosyaCatisi.get(dosya);
    const kod = kesinCatiKapsami(dosya, catilar())?.kod;
    dosyaCatisi.set(dosya, kod);
    return kod;
  };

  // ①c· KOD AD ALANI ÇEVRİMİ (KPS-KOD-A01 · ORK-4 · Founder hükmü 2026-09-10:
  //    TEKDÜZELİK KORUNUR, TEKİLLİK ÇATIDA KURULUR). Graf kodla anahtarlanır ve
  //    ilk tanım kazanır; bu, tek projeli bir depoda doğru, iki kardeş projeli bir
  //    çatıda yanlıştır. Ölçüm (2026-09-10, doğuş paketiyle doğmuş iki kardeş):
  //    giriş ilanlarındaki sekiz kodun sekizi aynıdır (üç Kitaplık, dört Raf ve
  //    kuruluş Adımının kodu), çatı grafında her birinin TEK düğümü kalıyor ve kazanan
  //    proje tarama sırasına bağlı çıkıyordu; ikinci projenin karnesi on dört
  //    yerine altı düğüm gösteriyordu, fark tam sekizdi.
  //
  //    Founder çözümü kodlara önek eklemek DEĞİL, çakışmayı BİRLEŞTİRME ANINDA
  //    çözmektir: kod projenin içinde kısa ve tekdüze kalır (şablon müşteriye
  //    hiçbir kod değişmeden kopyalanır, beceri kartı RAF-PLAN'ı yüz müşteride
  //    aynı adla anar), graf onu hangi Proje kökünün altında bulduğuna göre
  //    ayırır. Mekanizma ORK-4'ün kendisidir: niteliksiz kod yalnız bulunduğu
  //    Proje içinde çözülür; ayrıştırılan düğümün anahtarı `PRJ-A::KOD-X` olur.
  //
  //    ÜÇ DİSİPLİN. Birincisi, çevrim YALNIZ ORTAK kodlara iner: bir kod tek bir
  //    Proje kökünde ilanlıysa anahtarı çıplak kalır, dolayısıyla tek projeli bir
  //    deponun grafı tek bayt değişmez. İkincisi, klasör→Proje çözümü burada
  //    yeniden hesaplanmaz; proje çevriminin okuduğu `projeKoku` (kimlik.ts ·
  //    kesinProjeKapsami) aynı cevabı verir ve ders dünyası ile köksüz dosyalar
  //    hiç ad alanı almaz. Üçüncüsü, çevrim ayıramadığı yerde SUSAR ve susmayı
  //    ölçer: aynı Proje kodu iki kökte ilanlıysa ad alanı çoğalmıştır ve bu
  //    `ayrisamayan` listesinde adıyla görünür; ortak kodların kendisi ise
  //    `ortakKod` listesinde beklenen durum olarak sayılır, tanı üretmez.
  const kodProjeleri = new Map<string, Set<string>>();
  const ilanGez = (node: Dugum, dosya: string): void => {
    const kod = node.tur === "widget" ? kodDeger(node)
      : node.tur === "kuralTanım" ? (kodDeger(node) ?? node.ad) : undefined;
    // Proje kodu ad alanının KENDİSİDİR; `PRJ-A::PRJ-A` diye bir anahtar yoktur.
    if (kod && !(node.tur === "widget" && node.ad === "Proje")) {
      const p = projeKoku(dosya);
      if (p) (kodProjeleri.get(kod) ?? kodProjeleri.set(kod, new Set()).get(kod)!).add(p);
    }
    for (const c of node.cocuklar) ilanGez(c, dosya);
  };
  for (const [dosya, program] of programlar) for (const b of program.bildirimler) ilanGez(b, dosya);
  const ortakKodHaritasi = new Map<string, string[]>();
  for (const [kod, projeler] of kodProjeleri) {
    if (projeler.size > 1) ortakKodHaritasi.set(kod, [...projeler].sort((a, b) => a.localeCompare(b, "tr")));
  }
  /** Bir ilan ya da hedef kodunun bu graftaki ANAHTARI: ortak kod, dosyanın Projesi altında `PRJ::KOD` olur. */
  const anahtar = (kod: string, dosya: string): string => {
    if (!ortakKodHaritasi.has(kod)) return kod;
    const p = projeKoku(dosya);
    return p ? `${p}${AD_ALANI_AYRACI}${kod}` : kod;
  };

  // IKD-BIN-A11: dosyasının kök düzeyinde tanımlanmış düğümler (kodlu atası olmayanlar).
  // Proje ve çatı çevrimleri `kapsayan` alanını doldurduğu için ayrım o alandan okunamaz.
  const kokDuzeyi = new Set<string>();

  // ① düğümleri topla (ilk tanım kazanır — kodIndeksle ile tutarlı) + yaprak haritası
  //    kapsayan = en yakın KOD'lu ata (içerme kenarı graf yüzüne türetilir — ORK-1.2)
  const toplaGez = (node: Dugum, dosya: string, kapsayan?: string): string[] => {
    const hamKod = kodDeger(node);
    // ①c· ortak kod bu dosyanın Projesi altında `PRJ::KOD` anahtarını alır.
    const kod = hamKod !== undefined ? anahtar(hamKod, dosya) : undefined;
    if (kod && hamKod && node.tur === "widget" && !dugumler.has(kod)) {
      if (kapsayan === undefined) kokDuzeyi.add(kod);   // IKD-BIN-A11: klasör çevriminin öznesi
      const durumP = param(node, "durum");
      const neP = param(node, "ne");
      const adP = param(node, "ad");
      // VIT-GRAF-A12: `dosya:` BEYAN edilen teslim yoludur — düğümün kaynağı olan
      // `dosya` alanıyla karıştırılmamalıdır (ikisi ayrı gerçeği söyler).
      const dosyaP = param(node, "dosya");
      // MIM-1.2: Faz'ın zaman beyanı düğüme iner — kardeş sırası buradan türer.
      const tarihP = node.ad === "Faz" ? param(node, "hedefTarih") : undefined;
      dugumler.set(kod, { kod, ...(kod !== hamKod ? { yerelKod: hamKod } : {}), tip: node.ad, dosya, satir: node.satir, sutun: node.sutun,
        durum: durumP?.tur === "metin" || durumP?.tur === "kod" ? durumP.metin : undefined,
        ad: adP?.tur === "metin" ? adP.metin : undefined,
        ne: neP?.tur === "metin" ? neP.metin : undefined,
        beyanYolu: dosyaP?.tur === "metin" ? dosyaP.metin : undefined,
        hedefTarih: tarihP?.metin,
        // ①· proje çevrimi: yalnız üst kademesiz PLAN düğümü klasörden kök alır.
        // ①b· çatı çevrimi: yalnız üst kademesiz PROJE kökü klasörden çatı alır.
        // Zaten bir kapsayıcının içinde yazılmış düğüm (iç içe yazım) dokunulmaz
        // kalır — bağın yazım yeri değişmez, yalnız yazılmamış yerde türetilir.
        kapsayan: kapsayan
          ?? (PLAN_KADEMELERI.has(node.ad) ? projeKoku(dosya)
            : node.ad === "Proje" ? catiKoku(dosya) : undefined),
        oncekiler: [], sonrakiler: [] });
    }
    // RF-T6-A02 sertleştirme (Sol ⑤): Kural BİLDİRİMLERİ (kuralTanım — `Kural ad(...)`)
    // de grafa kaydolur: dayanak kenarının kural ucu düğümsüz kalmasın, graf/gezin
    // kural→karar yönünü iki uçlu yürüyebilsin. Kimlik: kod parametresi varsa o,
    // yoksa kural adı (DIL-3 adıyla çağrılır).
    if (node.tur === "kuralTanım") {
      const kkodHam = hamKod ?? node.ad;
      const kkod = kkodHam ? anahtar(kkodHam, dosya) : undefined;
      if (kkod && !dugumler.has(kkod)) {
        if (kapsayan === undefined) kokDuzeyi.add(kkod);   // IKD-BIN-A11
        dugumler.set(kkod, { kod: kkod, ...(kkod !== kkodHam ? { yerelKod: kkodHam } : {}), tip: "Kural", dosya, satir: node.satir, sutun: node.sutun,
          durum: undefined, kapsayan, oncekiler: [], sonrakiler: [] });
      }
    }
    const altKapsayan = kod && node.tur === "widget" ? kod : kapsayan;
    const altYapraklar: string[] = [];
    for (const c of node.cocuklar) altYapraklar.push(...toplaGez(c, dosya, altKapsayan));
    if (kod && node.tur === "widget") {
      if (node.ad === "Adım") altYapraklar.push(kod);           // yaprak = kendisi
      if (!yapraklar.has(kod)) yapraklar.set(kod, altYapraklar);
    }
    return altYapraklar;
  };
  for (const [dosya, program] of programlar) for (const b of program.bildirimler) toplaGez(b, dosya);

  // ②0· MIM-1.2 · ÇAĞRILAN GÖVDENİN ZAMAN AİDİYETİ (KPS-SIR-A01). Faz bir Bloku iki
  //    yolla kapsar: gövdesine iç içe yazarak ya da `çağır` ile (mevsim çevriminin
  //    sanal `çağır` kenarı dâhil · MIM-1.3 Provider deseni). Yaprak haritası yalnız
  //    iç içe yazımdan kurulduğu için çağrılan Blokun Adımları Faza hiç inmiyordu ve
  //    Faz sırası o Adımlara ulaşmıyordu; bu ön geçiş çağrılan Blokun yapraklarını
  //    Fazın yapraklarına ekler. SINIR: yalnız Faz ile Blok aynı Proje kökündeyse
  //    bağ sayılır; kardeş projenin Fazına bağlanan Blok o Fazın zincirine girmez
  //    (o hâli `yabancı-faz-bağı` gözlemi bildirir) ve iç içe yazılmış Blok ikinci
  //    bir Faza çağrılsa da ilk bağını korur. İlk Faz kazanır (deterministik).
  const blokFazi = new Map<string, string>();
  const icIceFazli = (kod: string): boolean => {
    let a = dugumler.get(kod)?.kapsayan;
    for (let i = 0; a && i < 64; i++) {
      const d = dugumler.get(a);
      if (!d) return false;
      if (d.tip === "Faz") return true;
      a = d.kapsayan;
    }
    return false;
  };
  {
    const cagirGez = (node: Dugum, dosya: string): void => {
      if (node.tur === "widget" && node.ad === "Faz") {
        const hamFaz = kodDeger(node);
        const faz = hamFaz !== undefined ? anahtar(hamFaz, dosya) : undefined;
        if (faz && dugumler.get(faz)?.tip === "Faz") {
          for (const c of node.cocuklar) {
            if (c.tur !== "çağır") continue;
            const blok = dugumler.has(anahtar(c.ad, dosya)) ? anahtar(c.ad, dosya) : c.ad;
            const bd = dugumler.get(blok);
            if (!bd || bd.tip !== "Blok" || blokFazi.has(blok) || icIceFazli(blok)) continue;
            if (projeKoku(bd.dosya) !== projeKoku(dosya)) continue;
            blokFazi.set(blok, faz);
            const y = yapraklar.get(faz) ?? [];
            yapraklar.set(faz, [...y, ...(yapraklar.get(blok) ?? []).filter((k) => !y.includes(k))]);
          }
        }
      }
      for (const c of node.cocuklar) cagirGez(c, dosya);
    };
    for (const [dosya, program] of programlar) for (const b of program.bildirimler) cagirGez(b, dosya);
  }
  /** Bir düğümün yürürlükte olduğu Faz: kendisi Fazsa kendisi, değilse ilk Faz atası
   *  ya da ilk çağrılmış Blok atasının Fazı. Çözülemeyen düğüm Fazsızdır. */
  const fazOnbellegi = new Map<string, string | undefined>();
  const fazi = (kod: string): string | undefined => {
    if (fazOnbellegi.has(kod)) return fazOnbellegi.get(kod);
    let sonuc: string | undefined;
    let a: string | undefined = kod;
    for (let i = 0; a && i < 64; i++) {
      const d = dugumler.get(a);
      if (!d) break;
      if (d.tip === "Faz") { sonuc = a; break; }
      if (d.tip === "Blok" && blokFazi.has(a)) { sonuc = blokFazi.get(a); break; }
      a = d.kapsayan;
    }
    fazOnbellegi.set(kod, sonuc);
    return sonuc;
  };

  // Hedef bir plan-kapsayıcısıysa (Blok/Faz/Katman) MEKANİK genişler: "kapsayıcıya
  // bağımlı" = "onun TÜM yaprak Adımlarına bağımlı" (ORK-1.2 — beyan Adım'da, tek kez).
  const genislet = (kod: string): string[] => {
    const d = dugumler.get(kod);
    if (d && (d.tip === "Blok" || d.tip === "Faz" || d.tip === "Katman" || d.tip === "AltKatman")) {
      const y = yapraklar.get(kod) ?? [];
      if (y.length) return y;
    }
    return [kod];
  };

  // ② kenarları çöz — `once` düğümü `sonra` düğümünden ÖNCE gelir.
  //    KPS-SIR-A01: Faz sırasından doğan çift `fazKenari` kümesinde işaretlenir; aynı
  //    çift açık bir kenarla da yazılırsa işaret kalkar. `atla` verilirse (açık kenarın
  //    ters Faz denetimi) çelişen çift sıra hesabına girmez.
  const fazKenari = new Set<string>();
  const kenarEkle = (onceHam: string, sonraHam: string, fazdan = false, atla?: (once: string, sonra: string) => boolean): void => {
    for (const once of genislet(onceHam)) for (const sonra of genislet(sonraHam)) {
      if (once === sonra) continue;                     // öz-döngü: sessiz atla (v1)
      const o = dugumler.get(once), s = dugumler.get(sonra);
      if (!o || !s) continue;                           // çözülmeyen uç → referansTanilari işi
      if (atla?.(once, sonra)) continue;
      const yeni = !s.oncekiler.includes(once);
      if (yeni) s.oncekiler.push(once);
      if (!o.sonrakiler.includes(sonra)) o.sonrakiler.push(sonra);   // ters-türetme (ORK-1.2)
      const cift = fazKenarAnahtari(once, sonra);
      if (fazdan) { if (yeni) fazKenari.add(cift); } else fazKenari.delete(cift);
    }
  };
  // ②a MIM-1.2 FAZ-SIRASI TÜRETME (zaman ekseni makinede): kardeş Fazlar TARİH sırasında
  //    zincirlenir (Founder hükmü 2026-08-25 — önceki kaynak-sırası kuralı emekli; tarihsiz
  //    Faz dizilişin sonunda kalır, fazKarsilastir) — Faz-N+1, Faz-N'in Kapısına (varsa;
  //    yoksa Faz-N'in kendisine) örtük bağımlı olur; genislet() bunu yaprak Adımlara açar
  //    (ORK-1.2 mekaniği).
  //    KPS-SIR-A01 (Founder hükmü 2026-09-29): kardeş grubunun anahtarı artık DOSYA
  //    DEĞİL PROJEDİR. Eski anahtar dosya adını taşıyordu ve her Fazı kendi dosyasında
  //    yaşayan bir planda her grup tek üyeli kalıyor, Fazlar arasında hiçbir sıra kenarı
  //    kurulmuyordu. Projesi çözülemeyen Faz (ders dünyası, köksüz dosya) eskisi gibi
  //    kendi dosyasında gruplanır. Eşit tarihli ya da tarihsiz Fazlar dosyalar arasında
  //    dosya yolunun doğal sayı sırasıyla dizilir.
  //    NOT (TERFİ 2026-07-12): Blok{Faz} artık izinsiz-sarma HATASIDIR — aşağıdaki
  //    kapsayan-Blok atlaması bozuk-girdide zincir kurmamak için SAVUNMACI kalır.
  const fazSirasi = new Map<string, { grup: string; sira: number }>();
  {
    const fazGruplari = new Map<string, DagDugum[]>();
    for (const d of dugumler.values()) {
      if (d.tip !== "Faz") continue;
      const kapsayanTip = d.kapsayan ? dugumler.get(d.kapsayan)?.tip : undefined;
      if (kapsayanTip === "Blok") continue;   // savunmacı: bozuk girdi (TERFİ sonrası hata zaten)
      const grup = d.kapsayan ?? `\u0000dosya:${d.dosya}`;
      (fazGruplari.get(grup) ?? fazGruplari.set(grup, []).get(grup)!).push(d);
    }
    const kapilar = [...dugumler.values()].filter((d) => d.tip === "Kapı");
    for (const [anahtarGrup, grup] of fazGruplari) {
      grup.sort(fazKarsilastir);   // tarih sırası = zaman sırası; eşitlikte doğal dosya sırası, sonra satır
      grup.forEach((f, i) => fazSirasi.set(f.kod, { grup: anahtarGrup, sira: i }));
      for (let i = 1; i < grup.length; i++) {
        const onceki = grup[i - 1];
        const kapi = kapilar
          .filter((k) => k.kapsayan === onceki.kod)
          .sort((a, b) => a.satir - b.satir)[0];
        if (kapi) {
          // Kapı gerçek geçittir: Faz-N'in yaprakları → Kapı → Faz-N+1'in yaprakları
          kenarEkle(onceki.kod, kapi.kod, true);
          kenarEkle(kapi.kod, grup[i].kod, true);
        } else {
          kenarEkle(onceki.kod, grup[i].kod, true);
        }
      }
    }
  }
  /** Açık kenarın öncülü, ardılının Fazından SONRAKİ bir kardeş Fazda mı? */
  const tersFazMi = (once: string, sonra: string): boolean => {
    const fo = fazi(once), fs = fazi(sonra);
    if (!fo || !fs || fo === fs) return false;
    const so = fazSirasi.get(fo), ss = fazSirasi.get(fs);
    return !!so && !!ss && so.grup === ss.grup && so.sira > ss.sira;
  };
  const tersFaz: NonNullable<Dag["tersFaz"]> = [];

  const kopuk: Dag["kopuk"] = [];
  const oz: Dag["oz"] = [];
  const disProje: Dag["disProje"] = [];

  // ── ORK-4 · ad alanlı yürütme hedefinin çözümü (KPS-ADA-A01 · ikinci tur) ──
  //   Kapsam listesi yukarıdaki paylaşılan tembel `kapsamlar()` okurundan gelir.

  /** Bir yürütme kenarı hedefinin bu graftaki karşılığı. */
  type HedefCozum =
    | { tur: "yerel"; kod: string }   // bu grafta bir düğüme çözüldü — kenar kurulur
    | { tur: "dış" }                  // kardeş projede çözüldü — bu grafın dışında, kopuk değil
    | { tur: "kopuk" };               // hiçbir yerde çözülmedi — ORK-1.2 ① uyarısı

  const hedefiCoz = (hedef: string, kaynakDosya: string): HedefCozum => {
    const { adAlani, yerel } = adAlaniAyir(hedef);
    // Niteliksiz hedef: bugünkü davranış korunur (hüküm gevşetilmez de,
    // sıkılaştırılmaz da); tek fark ORTAK kodun kaynağın kendi Projesi altında
    // çözülmesidir (KPS-KOD-A01 · ORK-4: niteliksiz kod yalnız bulunduğu Proje
    // içinde çözülür). Köksüz bir kaynak ortak koda çıplak bakar; çıplak düğüm
    // yoksa hedef kopuktur — tesadüfî kardeş eşleşmesi bağ sayılmaz.
    if (adAlani === undefined) {
      const k = anahtar(hedef, kaynakDosya);
      return dugumler.has(k) ? { tur: "yerel", kod: k } : { tur: "kopuk" };
    }
    // Ad alanlı hedefin bu grafta AYRIŞTIRILMIŞ karşılığı varsa (kod ortaktı ve
    // çevrim onu `PRJ::KOD` anahtarına aldı) hedef doğrudan o düğümdür.
    if (dugumler.has(hedef)) return { tur: "yerel", kod: hedef };
    // ① Ad alanı YÜKLÜ evrende bir Proje kapsamıysa (çatı penceresi) hedef yalnız
    //    o kapsamın altında aranır; küresel eşleşme burada da bağ değildir.
    const hedefKapsamlar = kapsamlar().filter((k) => k.kod === adAlani);
    if (hedefKapsamlar.length) {
      const d = dugumler.get(yerel);
      return d && hedefKapsamlar.some((k) => onekKapsar(k.onek, d.dosya))
        ? { tur: "yerel", kod: yerel }
        : { tur: "kopuk" };
    }
    // ② Ad alanı yüklü değilse (deponun kendi kökünden koşulan denetim) kararı
    //    kardeş kök kapısı verir. Kapı yoksa hedef çözülemez ve kopuk sayılır.
    return secenek?.adAlaniCozulur?.(hedef, kaynakDosya) ? { tur: "dış" } : { tur: "kopuk" };
  };

  const kenarGez = (node: Dugum, dosya: string): void => {
    // RF-T6-A02 sertleştirme: kuralTanım da kenar beyan edebilir (dayanak: K-nn) —
    // kimliği adı (DIL-3); widget'larla aynı kenar mantığından geçer.
    const hamKod = kodDeger(node) ?? (node.tur === "kuralTanım" ? node.ad : undefined);
    // ①c· kaynağın anahtarı da ilan anahtarıyla aynı çevrimden geçer (KPS-KOD-A01).
    const kod = hamKod !== undefined && (node.tur === "widget" || node.tur === "kuralTanım") ? anahtar(hamKod, dosya) : undefined;
    if (kod && hamKod) {
      /** Yumuşak kenar hedefinin bu graftaki düğümü: ortak kod kaynağın Projesi altında, ad alanlı yazım kendi anahtarıyla. */
      const hedefDugumu = (t: string): DagDugum | undefined => dugumler.get(anahtar(t, dosya)) ?? dugumler.get(t);
      const isle = (kenar: "bağımlı" | "besler", t: string): void => {
        // ÖZ-BAĞIMLILIK (TUR-2): kendine kenar sessizce atlanmaz — HATA sicili.
        if (t === hamKod || t === kod) {
          oz.push({ kaynak: kod, hedef: t, kenar, dosya, satir: node.satir, sutun: node.sutun });
          return;
        }
        // ORK-4: hedef ad alanlıysa kendi projesinin kapsamında çözülür; kardeş
        // depoda çözülen hedef bu grafın dışındadır ve kopuk sayılmaz.
        const cozum = hedefiCoz(t, dosya);
        if (cozum.tur === "dış") {
          disProje.push({ kaynak: kod, hedef: t, kenar, dosya, satir: node.satir, sutun: node.sutun });
          return;
        }
        if (cozum.tur === "kopuk") {   // çözülmeyen uç: kenar düşer ama artık SESSİZ değil (ORK-1.2 ①)
          kopuk.push({ kaynak: kod, hedef: t, kenar, dosya, satir: node.satir, sutun: node.sutun });
          return;
        }
        // Bundan sonrası ÇÖZÜLMÜŞ yerel kod üzerinden yürür: ad alanlı yazım
        // (`PRJ-A::KOD-X`) burada çıplak KOD'a inmiştir ve graf tek anahtar tanır.
        const h = cozum.kod;
        // Öz-bağımlılığın ad alanlı hâli: `PRJ-A::KENDİSİ` de kendine kenardır.
        if (h === kod) {
          oz.push({ kaynak: kod, hedef: t, kenar, dosya, satir: node.satir, sutun: node.sutun });
          return;
        }
        // Dolaylı öz: hedef kendi kapsayıcısı — genişleme kendini içerir (ORK-3.1 yan etkisi).
        if (genislet(h).includes(kod)) {
          oz.push({ kaynak: kod, hedef: t, kenar, dosya, satir: node.satir, sutun: node.sutun });
        }
        // VIT-GRAF-A12 · ZEMİN KAYDI: kapsayıcının Takım/Teknoloji hedefli `bağımlı`
        // kenarı kapsayıcının KENDİSİNDE de saklanır. genislet() aşağıdaki kenarEkle
        // çağrısında hedefi yaprak Adımlara açtığı için kapsayıcıda hiçbir iz
        // kalmıyordu; bu YALNIZ EK bir kayıttır — kenarEkle davranışı değişmez.
        if (kenar === "bağımlı") {
          const kaynakD = dugumler.get(kod), hedefD = dugumler.get(h);
          if (kaynakD && hedefD && KAPSAYICI_TIPLERI.has(kaynakD.tip) && ZEMIN_TIPLERI.has(hedefD.tip)) {
            if (!(kaynakD.zemin ??= []).includes(h)) kaynakD.zemin.push(h);
          }
        }
        // KPS-SIR-A01 · MIM-1.2: öncülü sonraki bir kardeş Fazda duran çift sıra
        // hesabına girmez ve kenar başına bir kez adıyla kaydolur (ters-faz-bağımlılığı).
        // İki ucu da tamamlanmış çift TARİHSELDİR: Blok gövdesi sonraki bir Faza
        // devredildiğinde (Provider deseni) biten Adımları da yeni Faza taşınmış
        // görünür; bu çift yürütme sırasını artık etkilemez ve kayıt onu ayrıca işaretler.
        let tersKayit: NonNullable<Dag["tersFaz"]>[number] | undefined;
        const atla = (once: string, sonra: string): boolean => {
          if (!tersFazMi(once, sonra)) return false;
          const bitti = dugumler.get(once)?.durum === "tamamlandı" && dugumler.get(sonra)?.durum === "tamamlandı";
          if (!tersKayit) {
            tersKayit = { kaynak: kod, hedef: t, kenar, oncul: once, ardil: sonra,
              onculFazi: fazi(once)!, ardilFazi: fazi(sonra)!, tarihsel: bitti, dosya, satir: node.satir, sutun: node.sutun };
            tersFaz.push(tersKayit);
          } else if (!bitti && tersKayit.tarihsel) {
            // Açık uçlu ilk çift bulguyu adlandırır: tarihsel kayıt yerini canlı ihlale bırakır.
            Object.assign(tersKayit, { oncul: once, ardil: sonra, onculFazi: fazi(once)!, ardilFazi: fazi(sonra)!, tarihsel: false });
          }
          return true;
        };
        if (kenar === "bağımlı") kenarEkle(h, kod, false, atla); else kenarEkle(kod, h, false, atla);
      };
      const bag = param(node, "bağımlı");
      if (bag) for (const t of kenarHedefleri(bag)) isle("bağımlı", t);   // A bağımlı B → B önce
      const bes = param(node, "besler");
      if (bes) for (const t of kenarHedefleri(bes)) isle("besler", t);    // A besler B → A önce
      // V1B-KANON-A01: `kullanır` MIM-1.4/ORK-2.4 zemin kenarıdır — yürütme sırası
      // KURMAZ (kenarEkle'ye girmez, ORK-1.2 tek yetkili), yalnız kapsayıcının
      // zemin kaydına iner ki graf yüzü Katman→Teknoloji bağını çizmeyi sürdürsün.
      // KPS-CEL-A01 (Founder hükmü 2026-09-19): zemin iki tip-saf kenarla yazılır —
      // `kullanır` Teknolojiye, `takım` Takıma yönelir. İkisi de aynı zemin kaydına
      // iner ve ikisi de yürütme sırası kurmaz. `takım` burada okunmasaydı göç edilen
      // kırk sekiz Katmanın zemin bağı graf yüzünden SESSİZCE düşerdi: denetim bunu
      // göremez, çünkü kayıp bir tanı değil çizilmeyen bir kenardır.
      for (const zeminKenari of ["kullanır", "takım"] as const) {
        const zeminP = param(node, zeminKenari);
        if (!zeminP) continue;
        const kaynakD = dugumler.get(kod);
        for (const t of kenarHedefleri(zeminP)) {
          const hedefD = hedefDugumu(t);
          if (kaynakD && hedefD && KAPSAYICI_TIPLERI.has(kaynakD.tip) && ZEMIN_TIPLERI.has(hedefD.tip)) {
            if (!(kaynakD.zemin ??= []).includes(hedefD.kod)) kaynakD.zemin.push(hedefD.kod);
          }
        }
      }
      // hatırlatıcı-rayı turu: `hatırlat` YUMUŞAK kenar — kenarEkle'ye (topolojik sıra) GİRMEZ, yalnız
      // düğümlere gelen/giden olarak işaretlenir (graf/etki serer; sıra/döngü etkilenmez).
      const htr = param(node, "hatırlat");
      if (htr) {
        const kaynak = dugumler.get(kod);
        for (const t of kenarHedefleri(htr)) {
          const hedef = hedefDugumu(t);
          if (kaynak) (kaynak.hatırlatıyor ??= []).push(hedef?.kod ?? t);   // kaynağın gideni (beyan — hedef çözülmese de)
          if (hedef && !(hedef.hatırlatanlar ??= []).includes(kod)) hedef.hatırlatanlar.push(kod);   // hedefe gelen
        }
      }
      // RF-T6-A02 + Sol ①: `dayanak` yumuşak kenarı — hatırlat deseninin yasa ikizi.
      const dyn = param(node, "dayanak");
      if (dyn) {
        const kaynak = dugumler.get(kod);
        for (const t of kenarHedefleri(dyn)) {
          const hedef = hedefDugumu(t);
          if (kaynak) (kaynak.dayanıyor ??= []).push(hedef?.kod ?? t);
          if (hedef && !(hedef.dayananlar ??= []).includes(kod)) hedef.dayananlar.push(kod);
        }
      }
      // VIT-GRAF-A12: `üretir` yumuşak kenarı — hatırlat/dayanak deseninin TESLİM
      // ikizi. kenarEkle ÇAĞRILMAZ: meyve topolojik sıraya girmez, yalnız düğümlere
      // giden/gelen olarak işaretlenir (graf yüzü serer; sıra/döngü etkilenmez).
      const urt = param(node, "üretir");
      if (urt) {
        const kaynak = dugumler.get(kod);
        for (const t of kenarHedefleri(urt)) {
          const hedef = hedefDugumu(t);
          const h = hedef?.kod ?? t;
          if (kaynak && !(kaynak.üretiyor ??= []).includes(h)) kaynak.üretiyor.push(h);   // beyan — hedef çözülmese de
          if (hedef && !(hedef.üretenler ??= []).includes(kod)) hedef.üretenler.push(kod);
        }
      }
      // IKD-BIN-A11 · ORK-2.2: yazılı `içerir` kenarı yapısal kapsamı söyler. Kenar
      // bugüne kadar denetlenir fakat grafa inmezdi: hedefi çözülemediğinde kırık atıf
      // tanısı doğar, çözüldüğünde ise hiçbir yüzey onu göstermezdi. kenarEkle
      // ÇAĞRILMAZ; kapsam bir iş sırası değildir. Tip ilanındaki `içerir` tip adı
      // taşır ve widget olmadığı için buraya girmez.
      const icr = node.tur === "widget" ? param(node, "içerir") : undefined;
      if (icr) {
        const kaynak = dugumler.get(kod);
        for (const t of kenarHedefleri(icr)) {
          const hedef = hedefDugumu(t);
          if (!kaynak || !hedef || hedef.kod === kod) continue;
          if (!(kaynak.içeriyor ??= []).includes(hedef.kod)) kaynak.içeriyor.push(hedef.kod);
          if (!(hedef.içerenler ??= []).includes(kod)) hedef.içerenler.push(kod);
        }
      }
      // VIT-GRAF-A12 · MEVSİM KAYDI: Faz'ın `çağır` çocuğu, hedef Blok'un zaman
      // aidiyetidir (MIM-1.2). Gerçek `çağır` yazımı da Blok'un `mevsim:`
      // alanından mevsimNormalize'ın kurduğu sanal kenar da aynı çocukta
      // buluştuğu için `mevsim:` alanı burada yeniden okunmaz — çevrim tek
      // noktada kalır. Kenar yürütme sırası KURMAZ (kenarEkle çağrılmaz; sırayı
      // zaten ②a Faz-sırası türetmesi kurar); graf yüzü Blok'un hangi mevsimde
      // büyüdüğünü buradan okur. İlk Faz kazanır (deterministik).
      if (node.tur === "widget" && node.ad === "Faz") {
        for (const c of node.cocuklar) {
          if (c.tur !== "çağır") continue;
          const hedef = hedefDugumu(c.ad);
          if (hedef && hedef.tip === "Blok" && !hedef.mevsim) hedef.mevsim = kod;
        }
      }
    }
    for (const c of node.cocuklar) kenarGez(c, dosya);
  };
  for (const [dosya, program] of programlar) for (const b of program.bildirimler) kenarGez(b, dosya);

  // ①f· KLASÖR ÇEVRİMİ (IKD-BIN-A11 · ORK-2.2 · Founder ölçümü 2027-01-01): yolu ilan
  //    edilmiş bir Raf ya da Kitaplık bir klasördür ve o klasörün dosyalarında kök
  //    düzeyinde tanımlanmış düğümler onun içeriğidir. Bağ proje ve çatı çevrimlerinin
  //    ikizidir: elle yazılmaz, klasörden türetilir. Ölçülmüş kusur: on üç kararı sekiz
  //    dosyada taşıyan bir karar rafı kök olarak sorulduğunda alt graf yalnız rafı ve
  //    atalarını döndürüyordu; kararların hepsi özetin kök kademesinde öksüz duruyordu.
  //
  //    ÜÇ DİSİPLİN. Birincisi, bağ `kapsayan` alanına YAZILMAZ; ayrı bir alandır.
  //    `kapsayan` zincirini okuyan karne, sahiplik ve Faz çözümü bu çevrimden tek bayt
  //    etkilenmez ve zincire yeni bir halka girmediği için orada döngü doğamaz.
  //    İkincisi, bağ yalnız ilan ile dosya AYNI proje kapsamındayken kurulur: bir rafın
  //    klasöründe yaşayan başka bir projenin dosyaları o projeye aittir, rafın içeriği
  //    değildir. Üçüncüsü, klasörü ilan eden dosyanın kendi düğümleri klasörün içeriği
  //    sayılmaz; yolu kendi dizinini gösteren bir klasör kendi atasını içeriğine alamaz.
  //    Yol kuralı Tren okumasıyla ve bina okumasıyla aynıdır: `yol:` üst klasöre görelidir.
  interface KlasorIlani { kod: string; onek: string; dosya: string; proje: string | undefined }
  const klasorIlanlari: KlasorIlani[] = [];
  const klasorGez = (node: Dugum, dosya: string, taban: string): void => {
    let alt = taban;
    if (node.tur === "widget" && (node.ad === "Raf" || node.ad === "Kitaplık")) {
      const yolP = param(node, "yol");
      const yol = yolP && (yolP.tur === "metin" || yolP.tur === "kod") ? yolP.metin : undefined;
      if (yol) {
        alt = klasorOneki(taban, yol);
        const ham = kodDeger(node);
        const d = ham !== undefined ? dugumler.get(anahtar(ham, dosya)) : undefined;
        // İlk tanım kazanır: yinelenen bir kodun ikinci ilanı klasör kurmaz.
        if (d && d.dosya === dosya && d.satir === node.satir && d.klasörYolu === undefined) {
          d.klasörYolu = alt;
          klasorIlanlari.push({ kod: d.kod, onek: alt, dosya, proje: projeKoku(dosya) });
        }
      }
    }
    for (const c of node.cocuklar) klasorGez(c, dosya, alt);
  };
  for (const [dosya, program] of programlar) for (const b of program.bildirimler) klasorGez(b, dosya, kapsamOneki(dosya));
  if (klasorIlanlari.length) {
    const dosyaKlasoru = new Map<string, string | undefined>();
    const klasorBul = (dosya: string): string | undefined => {
      if (dosyaKlasoru.has(dosya)) return dosyaKlasoru.get(dosya);
      const proje = projeKoku(dosya);
      let sec: KlasorIlani | undefined;
      for (const k of klasorIlanlari) {
        if (k.dosya === dosya || k.proje !== proje || !onekKapsar(k.onek, dosya)) continue;
        // En derin klasör kazanır; aynı klasörü iki ilan gösteriyorsa kod sırası karar verir.
        if (!sec || k.onek.length > sec.onek.length || (k.onek.length === sec.onek.length && k.kod.localeCompare(sec.kod, "tr") < 0)) sec = k;
      }
      dosyaKlasoru.set(dosya, sec?.kod);
      return sec?.kod;
    };
    for (const kod of kokDuzeyi) {
      const d = dugumler.get(kod);
      if (!d) continue;
      const k = klasorBul(d.dosya);
      if (k && k !== kod) d.klasör = k;
    }
  }

  // ①c· ÇATIYA BAĞLANAMAYAN PROJE KÖKÜ ÖLÇÜMÜ (KPS-CAT-A01). Çevrim yalnız bağ
  //    tekil ve kesinken kenar yazar; sustuğu her hâl burada sayılır ki susma
  //    sessizlik olmasın. Ölçüm iki koşulun kesişimidir: düğüm köksüz KALMIŞ ve
  //    dosyası çatının ilan ettiği bir rafın altında YAŞIYOR. Çatısı hiç olmayan
  //    bir Proje kökü — tek projeli bir deponun kendi kökü gibi — bu listeye
  //    GİRMEZ, çünkü orada bağlanacak bir çatı yoktur ve olmayan bir bağın
  //    kurulamaması bir kusur değildir.
  const catisiz: Dag["catisiz"] = [];
  for (const d of dugumler.values()) {
    if (d.tip !== "Proje" || d.kapsayan !== undefined) continue;
    if (!catiAltindaMi(d.dosya, catilar())) continue;
    catisiz.push({ proje: d.kod, dosya: d.dosya, satir: d.satir, sutun: d.sutun,
      sebep: "çatının ilan ettiği bir rafın altında yaşıyor fakat aynı derinlikte birden çok ÇalışmaAlanı kodu onu kapsıyor; bağ tekil olmadığı için kurulmadı" });
  }
  catisiz.sort((a, b) => a.proje.localeCompare(b.proje, "tr"));

  // ①d· ORTAK KOD ÖLÇÜMÜ ile AYRIŞAMAYAN PROJE KÖKÜ (KPS-KOD-A01). Birincisi
  //    beklenen durumu sayar ve tanı üretmez; ikincisi çevrimin sustuğu yeri
  //    adıyla söyler: aynı Proje kodu birden çok kök dizinde ilanlıysa
  //    `PRJ::KOD` ad alanı iki kökü birden gösterir ve hiçbir kod ad alanıyla
  //    çözülemez. Tek projeli bir depoda iki liste de BOŞTUR.
  const ortakKod = [...ortakKodHaritasi.entries()]
    .map(([kod, projeler]) => ({ kod, projeler }))
    .sort((a, b) => a.kod.localeCompare(b.kod, "tr"));
  const projeOnekleri = new Map<string, Map<string, string>>();
  for (const k of kapsamlar()) {
    (projeOnekleri.get(k.kod) ?? projeOnekleri.set(k.kod, new Map()).get(k.kod)!).set(k.onek, k.dosya);
  }
  const ayrisamayan: Dag["ayrisamayan"] = [];
  for (const [kod, onekler] of projeOnekleri) {
    if (onekler.size > 1) ayrisamayan.push({ kod, dosyalar: [...onekler.values()].sort((a, b) => a.localeCompare(b, "tr")) });
  }
  ayrisamayan.sort((a, b) => a.kod.localeCompare(b.kod, "tr"));

  // ①e· Adım → Faz haritası (KPS-SIR-A01): Faz sırası tanıları Adımın yürürlükte
  //    olduğu Fazı buradan okur; ikinci bir kapsama çözümü kurulmaz.
  const adimFazi = new Map<string, string>();
  for (const d of dugumler.values()) {
    if (d.tip !== "Adım") continue;
    const f = fazi(d.kod);
    if (f) adimFazi.set(d.kod, f);
  }

  return { dugumler, kopuk, oz, disProje, catisiz, ortakKod, ayrisamayan, tersFaz, fazKenari, fazSirasi, adimFazi };
}

/**
 * Çıplak bir kodun bu grafta AYRIŞTIRILMIŞ karşılıkları (KPS-KOD-A01). Kod
 * kardeş projelerde ortaksa çevrim onu `PRJ::KOD` anahtarlarına almıştır ve
 * çıplak `dugumler.get(kod)` boş döner; bir kodu adıyla arayan her yüzey
 * (graf kökü, etki, gezinme) "yok" demeden önce buraya sorar ve bulduğu
 * seçeneklerin HEPSİNİ projesiyle gösterir — sessizce birini seçmek bugünkü
 * kusurun tekrarıdır. Kod ortak değilse liste boştur.
 */
export function adAlaniSecenekleri(dag: Dag, kod: string): string[] {
  const o = dag.ortakKod.find((x) => x.kod === kod);
  if (!o) return [];
  return o.projeler.map((p) => `${p}${AD_ALANI_AYRACI}${kod}`).filter((k) => dag.dugumler.has(k));
}

/**
 * Bir kodu adıyla arayan yüzeylerin ortak "yok" cümlesi (KPS-KOD-A01): kod
 * gerçekten yoksa eski cümle aynen kalır; ortaksa araç seçenekleri projesiyle
 * sıralar ve hangisinin kastedildiğini SORAR. Tek bir yüzeyin kendi cümlesini
 * kurması, üç yüzün üç ayrı şey söylemesi demekti (YUZ-1.2).
 */
export function dugumYokMetni(dag: Dag, kod: string, yoksa: string, dil: "tr" | "en" = "tr", names: "tr" | "en" = "tr"): string {
  const secenekler = adAlaniSecenekleri(dag, kod);
  if (!secenekler.length) return yoksa;
  // MGZ-A11: İngilizce kipte yalnız düzyazı değişir; ad alanı seçenekleri dosyadaki kodlardır.
  const bas = dil === "en"
    ? `✖ The ${names === "en" ? "ID" : "KOD"} '${kod}' is declared in ${secenekler.length} sibling ${names === "en" ? "Project" : "Proje"} roots under this umbrella; say which one you mean with its namespace (ORK-4):\n`
    : `✖ '${kod}' kodu bu çatıda ${secenekler.length} kardeş Projede birden ilanlı; hangisini kastettiğini ad alanıyla söyle (ORK-4):\n`;
  return `${bas}${secenekler.map((s) => `  ${s}`).join("\n")}`;
}

/**
 * Öz-bağımlılık tanıları (TUR-2 · RF-T2-A01 — Terra canlı kanıtı): `bağımlı:
 * [KENDİSİ]` ne kenar ne tanı üretiyordu; artık HATA — bir iş kendinden önce
 * gelemez, sıra hesabı kilitlenir. Dolaylı hâl (kendi kapsayıcısına bağımlılık)
 * da yakalanır: genişleme kendini içerir. Saf.
 */
export function ozBagimlilikTanilari(dag: Dag): Array<{ dosya: string; tani: Tani }> {
  return dag.oz.map((k) => ({
    dosya: k.dosya,
    tani: eskiTani("öz-bağımlılık", "hata",
      { kaynak: k.kaynak, kenar: k.kenar, hedef: k.hedef, dolaylı: k.hedef !== k.kaynak },
      { satir: k.satir, sutun: k.sutun }),
  }));
}

// ── Topolojik sıra + döngü (Kahn, kararlı) ────────────────────────────────────

/**
 * Kahn topolojik sıralaması — KARARLI (in-derece 0 olanlar arasında `kod`'a göre
 * seçilir → deterministik, `Math.random`/zaman yok). Döngüde kalanlar `dongu`'da.
 */
export function topolojikSira(dag: Dag, olcum?: SiraOlcumu): SiraSonuc {
  // ⚡ PRF-A06 (2026-08-29 · CPU profili): eski gövde her yerleşimde BÜTÜN grafı
  // baştan tarayıp süzüp sıralıyordu ve bin yedi yüz düğümlü çatıda tek başına
  // turun üçte birini (650 ms) yiyordu; ayrıştırma aynı turda 84 ms idi. Aynı
  // kararlı sonuç bir asgari yığınla üretilir: hazır düğüm yığına bir kez girer,
  // her çıkarım logaritmiktir. Sıralama anahtarı ve eşitlik kuralı DEĞİŞMEZ —
  // eski gövde `.sort()` ile kod dizgisini varsayılan (UTF-16 birim) sırada
  // karşılaştırıyordu, yığın da aynı karşılaştırmayı kullanır. İki gövdenin
  // birebir aynı diziyi ürettiği, kontrolcü ve güvenilirlik mühendisi tarafından
  // beş bin rastgele grafta ölçülmüştür; eşdeğerlik nöbeti PRF-KP-B03 Adımıyla
  // depodadır (sinama/dag.test.ts · tohumlu batarya, on üç şekil ve `dagKur`
  // değişmezliği), sınır güvenliği ise sinama/dag-sinir.test.ts dosyasındadır.
  const inDeg = new Map<string, number>();
  const yigin = new AsgariYigin();
  // 🛡️ PRF-KP-B05 · yığına giren her düğüm bu tek yoldan geçer; ölçüm nesnesi
  // verilmişse ekleme sayısı ve azami boyut buradan yazılır, verilmemişse yol
  // yalnız `yigin.ekle` çağrısıdır.
  if (olcum) { olcum.ekleme = 0; olcum.azamiBoyut = 0; }
  const yiginaEkle = (kod: string): void => {
    yigin.ekle(kod);
    if (olcum) {
      olcum.ekleme++;
      if (yigin.boyut > olcum.azamiBoyut) olcum.azamiBoyut = yigin.boyut;
    }
  };
  for (const [kod, d] of dag.dugumler) {
    inDeg.set(kod, d.oncekiler.length);
    if (d.oncekiler.length === 0) yiginaEkle(kod);
  }

  const yerlesti = new Set<string>();
  const sira: string[] = [];
  for (let k = yigin.cikar(); k !== undefined; k = yigin.cikar()) {
    // 🛡 PRF-KP-B02 · çıkarma anı doğrulaması: eski gövde her yerleşimde `=== 0`
    // sınamasını yeniden yapıyordu. Simetrik olmayan bir grafta (bir düğümün
    // `sonrakiler` listesinde aynı hedef iki kez geçerken hedefin `oncekiler`
    // listesinde bir kez geçmesi gibi) in-derecesi geçici sıfırda yığına giren
    // düğüm sonradan negatife düşebilir; eski gövde onu hiç yerleştirmiyor ve
    // döngü kümesine düşürüyordu. Aynı davranış koşulsuz korunsun diye düğüm,
    // yığından çıktığı anda iki koşulla yeniden doğrulanır: zaten yerleşmişse
    // ya da güncel in-derecesi sıfır değilse atlanır. Atlanan düğüm eski kuralla
    // `dongu` kümesine düşer.
    if (yerlesti.has(k) || inDeg.get(k) !== 0) continue;
    yerlesti.add(k);
    sira.push(k);
    for (const s of dag.dugumler.get(k)!.sonrakiler) {
      const kalan = (inDeg.get(s) ?? 1) - 1;
      inDeg.set(s, kalan);
      // Eski gövde in-derecesi sıfıra inen her düğümü bir sonraki taramada görüyordu;
      // burada aynı an yığına girer. Grafta olmayan bir hedef (kopuk kenar) eski
      // gövdede de hiç yerleşmiyordu; `dugumler` içinde yoksa yığına da girmez.
      if (kalan === 0 && dag.dugumler.has(s) && !yerlesti.has(s)) yiginaEkle(s);
    }
  }

  const dongu = [...dag.dugumler.keys()].filter((k) => !yerlesti.has(k)).sort();
  return { sira, dongu };
}

/** Dizgi anahtarlı asgari yığın — `Array.prototype.sort` varsayılan sırasıyla
 *  (UTF-16 kod birimi) birebir aynı karşılaştırma; topolojikSira'nın kararlılık
 *  sözleşmesi bu eşitliğe dayanır. */
class AsgariYigin {
  private readonly a: string[] = [];
  /** anlık eleman sayısı; yalnız PRF-KP-B05 ölçüm kancası okur. */
  get boyut(): number { return this.a.length; }
  ekle(k: string): void {
    const a = this.a;
    a.push(k);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]! <= a[i]!) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  cikar(): string | undefined {
    const a = this.a;
    if (a.length === 0) return undefined;
    const kok = a[0]!;
    const son = a.pop()!;
    if (a.length > 0) {
      a[0] = son;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l]! < a[m]!) m = l;
        if (r < a.length && a[r]! < a[m]!) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return kok;
  }
}

/**
 * Verilen Adım listesini MOTOR sırasına dizer (ORK-3 · ZINCIR-A03): elle
 * argüman-sırası yerine Kahn topolojik rütbesi. Grafikte olmayan kodlar sona
 * (aralarında verilen sıra korunur — kararlı sort).
 */
export function motorSirala(adimlar: readonly string[], dag: Dag): string[] {
  const { sira } = topolojikSira(dag);
  const rutbe = new Map(sira.map((k, i) => [k, i]));
  return [...adimlar].sort(
    (a, b) => (rutbe.get(a) ?? Number.MAX_SAFE_INTEGER) - (rutbe.get(b) ?? Number.MAX_SAFE_INTEGER));
}

// ── ADIM-SEÇİCİ (RAY-3 · ŞEF runtime envanteri) ──────────────────────────────
//   Bu bölüm, ŞEF runtime çalışmasının Adım-seçici kaleminden doğmuştur. O kalemin
//   plan kaydı bugün bu deponun dışında, laboratuvar arşivindeki eski omurga
//   planında yaşar. Arşiv gövdesi CANLI bir `.sar` ilanı olmadığı için taşıdığı
//   Adım kodu motorun çözebileceği bir tanım vermez; bu yüzden köken burada kodla
//   değil anlatıyla anılır.
//   ŞEF döngüsünün "sıradaki koşulabilir işi seç" ucu. STR-3 AÇIK mekanizma:
//   motor HANGİ Adımların KOŞULABİLİR olduğunu deterministik hesaplar (DAG'dan);
//   koşulabilirler arasından HANGİSİNİN seçileceği/kime atanacağı ZEKÂ'nın işidir
//   (Apex politikası — GİZLİ, STR-3). Panel yol-haritası ve ŞEF traversal bunu
//   okur; "makine takip eder, insan elle wire etmez" (blokRayi'nin Adım ikizi).

/** Bir kodun Adım yaşam-döngüsü açısından "bitmiş" sayılıp sayılmadığı. Öncül
 *  kapısı: yalnız tamamlandı bir öncül ardılın önünü açar (ORK-3.1 durum-tutarlılığı
 *  ile aynı ölçüt). Durumsuz öncül (Teknoloji/Takım) ve Adım-dışı düğüm nötrdür —
 *  iş ilerlemesi taşımaz, önü kapatmaz (ADIM_YASAM_DURUMLARI süzgeci). */
function onculAcik(kod: string, dag: Dag): boolean {
  const d = dag.dugumler.get(kod);
  if (!d) return true;                                   // çözülmeyen öncül sıra hesabına girmez (kopuk-zincir işi)
  if (!d.durum || !ADIM_YASAM_DURUMLARI.has(d.durum)) return true;   // durumsuz/Adım-dışı = nötr
  return d.durum === "tamamlandı";
}

export interface SecilebilirAdim {
  kod: string;
  ne: string;                 // Adım'ın niyeti (ilk cümle — panel/ŞEF için)
  durum: string;              // beklemede · geliştirmede
  dosya: string;
  satir: number;
  aktif: boolean;             // geliştirmede mi (aktif cephe — ORK-3.2: önce bunu bitir)
  bekleyenOncul: string[];    // henüz tamamlanmamış Adım öncülleri (boşsa koşulabilir)
}

/**
 * Koşulabilir (hazır) Adımları topolojik sırada döndürür — ŞEF'in "şimdi ne
 * koşulabilir?" sorusunun deterministik cevabı. Ölçüt:
 *   • durum ∈ { beklemede, geliştirmede }  (tamamlandı/bloklu/doğrulanmamış hariç)
 *   • bütün Adım öncülleri tamamlandı (öncül bitmeden ardıl koşamaz — ORK-3.1)
 * Ders dünyası (DERS_DUNYASI) ürün gündemine girmez (OGR-5). geliştirmede olanlar
 * ÖNE alınır (aktif cephe — ORK-3.2: yarım işi bitir, yeni açma), ardından beklemede
 * hazırlar; her küme kendi içinde topolojik rütbede (kararlı).
 */
export function secilebilirAdimlar(dag: Dag): SecilebilirAdim[] {
  const { sira } = topolojikSira(dag);
  const rutbe = new Map(sira.map((k, i) => [k, i]));
  const aday: SecilebilirAdim[] = [];
  for (const [kod, d] of dag.dugumler) {
    if (d.tip !== "Adım") continue;
    if (DERS_DUNYASI.test(d.dosya)) continue;                       // OGR-5: ders dünyası gündeme girmez
    if (d.durum !== "beklemede" && d.durum !== "geliştirmede") continue;
    // Adım öncülleri: durumsuz/Adım-dışı kenarlar (Teknoloji bağımlılığı) elenir.
    const bekleyen = d.oncekiler.filter((o) => !onculAcik(o, dag));
    if (bekleyen.length) continue;                                 // henüz hazır değil
    aday.push({ kod, ne: (d.ne ?? "").split(/[.\n]/)[0].trim(), durum: d.durum!,
                dosya: d.dosya, satir: d.satir, aktif: d.durum === "geliştirmede",
                bekleyenOncul: [] });
  }
  return aday.sort((a, b) => {
    if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;              // geliştirmede önce (ORK-3.2)
    return (rutbe.get(a.kod) ?? 0) - (rutbe.get(b.kod) ?? 0);      // sonra topolojik rütbe
  });
}

/** Sıradaki TEK Adım — koşulabilirlerin ilki (aktif cephe önce). ŞEF bir sonraki
 *  işi bundan alır; hiç koşulabilir yoksa undefined (ray boşaldı ya da hepsi
 *  bekleyen-öncüllü/bloklu — motor-susmaz gündemi bunu ayrıca raporlar). */
export function siradakiAdim(dag: Dag): SecilebilirAdim | undefined {
  return secilebilirAdimlar(dag)[0];
}

export interface RayBlok {
  kod: string;
  ad: string;
  dosya: string;
  satir: number;
  sutun: number;
  durum: "beklemede" | "geliştirmede" | "tamamlandı";   // Adımlardan TÜRETİLİR (tek tanım)
  oncekiler: string[];   // topolojik önce gelmesi gereken Blok'lar (bağımlı DAG'ından)
  sira: number;          // 1-tabanlı ray sırası
}

/**
 * Blok→ray OTOMATİK iniş (E1-A07 · Founder 2026-07-13 · anadizin-takip mekanizması):
 * "bir blok açıldığında ray'a otomatik inmeli — makine takip eder, insan elle wire
 * etmez." Tüm ilan edilmiş Blok'ları toplar, bağımlı DAG'ının topolojik sırasına
 * OTOMATİK oturtur (elle koşar-listesi YOK) ve durumlarını Adımlardan TÜRETİR.
 * Deterministik MEKANİZMA (STR-3 AÇIK tarafı); "hangi Blok önce/hangi ajan koşar" =
 * ZEKÂ, kapsam dışı (STR-3 gizli). Panel yol-haritası + ŞEF traversal bunu okur —
 * yeni Blok ilanı elle-bağlamasız rayda görünür.
 */
export function blokRayi(programlar: ReadonlyMap<string, Program>, dag: Dag): RayBlok[] {
  // ① Blok Dugum'larını + her Blok'un yaprak Adım kodlarını topla (durum + Blok-düzeyi öncelik türetimi).
  const blokDugum = new Map<string, Dugum>();
  const blokAdimlari = new Map<string, Set<string>>();   // Blok kodu → içindeki Adım kodları
  const gez = (n: Dugum, sahipBlok?: string): void => {
    let blok = sahipBlok;
    if (n.tur === "widget" && n.ad === "Blok") {
      const kod = kodDeger(n);
      if (kod) { blok = kod; if (!blokDugum.has(kod)) { blokDugum.set(kod, n); blokAdimlari.set(kod, new Set()); } }
    } else if (n.tur === "widget" && n.ad === "Adım" && blok) {
      const kod = kodDeger(n);
      if (kod) blokAdimlari.get(blok)?.add(kod);
    }
    n.cocuklar.forEach((c) => gez(c, blok));
  };
  for (const [, p] of programlar) p.bildirimler.forEach((b) => gez(b));

  const kodlar = new Set<string>([...blokDugum.keys()]);
  // ② Adım → sahip Blok tersi (Blok-düzeyi öncelik için).
  const adimBlok = new Map<string, string>();
  for (const [blok, adimlar] of blokAdimlari) for (const a of adimlar) adimBlok.set(a, blok);

  // ③ Blok-düzeyi öncelik: Blok X'in bir Adımı, Blok Y'nin bir Adımına (Y≠X) bağımlıysa Y, X'ten ÖNCE.
  //    (Blok→Blok bağımlı kenarı ORK-1.2'de yaprak Adımlara genişler — öncelik Adım kenarlarından TÜRETİLİR.)
  const blokOncekiler = new Map<string, Set<string>>([...kodlar].map((k) => [k, new Set<string>()]));
  for (const [blok, adimlar] of blokAdimlari) {
    for (const a of adimlar) {
      for (const onceki of dag.dugumler.get(a)?.oncekiler ?? []) {
        const sahip = adimBlok.get(onceki);
        if (sahip && sahip !== blok) blokOncekiler.get(blok)!.add(sahip);
      }
    }
  }

  // ④ Blok-DAG'ı üstünde KARARLI Kahn topolojik sıralaması (bağımsızlar alfabetik — deterministik).
  const inDeg = new Map<string, number>([...kodlar].map((k) => [k, blokOncekiler.get(k)!.size]));
  const sonrakiBlok = new Map<string, string[]>([...kodlar].map((k) => [k, []]));
  for (const [blok, onc] of blokOncekiler) for (const o of onc) sonrakiBlok.get(o)!.push(blok);
  const yerlesti = new Set<string>();
  const sirali: string[] = [];
  const sonraki = () => [...kodlar].filter((k) => !yerlesti.has(k) && (inDeg.get(k) ?? 0) === 0).sort((a, b) => a.localeCompare(b, "tr"))[0];
  for (let k = sonraki(); k !== undefined; k = sonraki()) {
    yerlesti.add(k); sirali.push(k);
    for (const s of sonrakiBlok.get(k) ?? []) inDeg.set(s, (inDeg.get(s) ?? 1) - 1);
  }
  for (const k of [...kodlar].filter((k) => !yerlesti.has(k)).sort((a, b) => a.localeCompare(b, "tr"))) sirali.push(k);   // döngüde kalan (savunmacı)

  return sirali.map((kod, i) => {
    const dug = blokDugum.get(kod)!;
    const dd = dag.dugumler.get(kod);
    const t = durumTuret(adimDurumlariTopla(dug));
    const durum: RayBlok["durum"] = t.bitti ? "tamamlandı" : t.gelistirmede > 0 ? "geliştirmede" : "beklemede";
    const adDeger = [...dug.parametreler, ...dug.ozellikler].find((p) => p.ad === "ad" || p.ad === "ne")?.deger.metin;
    return {
      kod, ad: adDeger ?? kod, dosya: dd?.dosya ?? "?", satir: dug.satir, sutun: dug.sutun,
      durum, oncekiler: [...blokOncekiler.get(kod)!].sort((a, b) => a.localeCompare(b, "tr")), sira: i + 1,
    };
  });
}

/**
 * Kayıp-kenar türetme (ORK-1.2 · ZINCIR-A04 · saf): bir Adım'ın `referans` hedefi,
 * BAŞKA bir Adım'ın `üretir` meyvesiyse ama aralarında (geçişli) bağımlılık yoksa
 * "kenar mı unuttun?" uyarısı. Zorunlu-beyan SESSİZLİĞİ yakalar; bu kural YANLIŞ
 * bağımsızlık beyanını yakalar. Yalnız ADAY önerir — otomatik kenar YAZMAZ (kenar beyanı insanın ya da ajanın kalemidir).
 */
export function kayipKenarTanilari(
  dag: Dag,
  programlar: ReadonlyMap<string, Program>,
): Array<{ dosya: string; tani: Tani }> {
  // ① meyve haritası: KOD → üreten Adım (üretir kenarından)
  const ureten = new Map<string, string>();
  // ② Adım → referans hedefleri
  const referanslar = new Map<string, string[]>();
  const gez = (node: Dugum): void => {
    const kod = kodDeger(node);
    if (kod && node.tur === "widget" && node.ad === "Adım") {
      const u = param(node, "üretir");
      if (u) for (const t of kenarHedefleri(u)) if (!ureten.has(t)) ureten.set(t, kod);
      const r = param(node, "referans");
      if (r) referanslar.set(kod, kenarHedefleri(r));
    }
    for (const c of node.cocuklar) gez(c);
  };
  for (const [, p] of programlar) for (const b of p.bildirimler) gez(b);

  // geçişli öncül kümesi (yanlış-pozitif önleme: zincir zaten sıralıyorsa susar)
  const oncullerTum = (kod: string): Set<string> => {
    const kume = new Set<string>();
    const yigin = [...(dag.dugumler.get(kod)?.oncekiler ?? [])];
    while (yigin.length) {
      const k = yigin.pop()!;
      if (kume.has(k)) continue;
      kume.add(k);
      yigin.push(...(dag.dugumler.get(k)?.oncekiler ?? []));
    }
    return kume;
  };

  const out: Array<{ dosya: string; tani: Tani }> = [];
  for (const [adim, hedefler] of referanslar) {
    const d = dag.dugumler.get(adim);
    if (!d) continue;
    if (d.durum === "tamamlandı") continue;   // ORK-3.2·B-05: bitmiş işte üretim-sırası moot — kayıp-kenar susar (konisiz-adım "olgun denetle" ilkesi)
    const onculler = oncullerTum(adim);
    for (const hedef of hedefler) {
      const sahibi = ureten.get(hedef);
      if (!sahibi || sahibi === adim) continue;          // meyve değil ya da kendi meyvesi
      if (onculler.has(sahibi)) continue;                 // zincir zaten kurulu (geçişli dahil)
      out.push({
        dosya: d.dosya,
        tani: eskiTani("kayıp-kenar", "uyarı",
          { adım: adim, sahibi, hedef },
          { satir: d.satir, sutun: d.sutun }),
      });
    }
  }
  return out;
}

// ── Karne özeti (YUZ-3 · VIT-K77-A02 · saf) ────────────────────────────────────

export interface KarneOzeti {
  dugum: number;                      // KOD'lu düğüm toplamı
  adim: number;                       // Adım sayısı
  durumlar: Record<string, number>;   // durum → Adım adedi (yalnız durum taşıyanlar)
}

/** Plan sağlığının tek-bakış özeti — mevcut graf üzerinden, yeni tarama yok.
 *  Adım sayacı kanonik durumTuret'ten (tek tanım: histogram burada,
 *  "bitti/açık-iş" hükmü cekirdek/durum.ts'te — üçüncü tanım doğamaz). */
export function karneOzeti(dag: Dag): KarneOzeti {
  const durumlar: Record<string, number> = {};
  const adimDurumlari: (string | undefined)[] = [];
  for (const [, d] of dag.dugumler) {
    if (d.tip !== "Adım") continue;
    // OGR-5 · ÖRNEK-DÜNYASI MUAFİYETİ: ders kapsamındaki (DERS_DUNYASI) Adımlar
    // ürün karnesine girmez — karne satırı ürün ağacının gerçeğini söyler.
    // Ders dünyası gizlenmez: sayısı denetim çıktısında ayrı satırla raporlanır.
    if (DERS_DUNYASI.test(d.dosya)) continue;
    adimDurumlari.push(d.durum);
    if (d.durum) durumlar[d.durum] = (durumlar[d.durum] ?? 0) + 1;
  }
  return { dugum: dag.dugumler.size, adim: durumTuret(adimDurumlari).toplam, durumlar };
}

/**
 * PROJE SAHİPLİĞİ — bir dosyanın hangi Proje koduna ait olduğunun TEK cevabı
 * (KPS-AYR-A01 · YAS-3.3). Karne, graf ve bulgu gruplaması bu tek yordamdan
 * okur; üç yüzeyin ayrı ayrı sahiplik hesaplaması, üçünün aynı dosyayı üç ayrı
 * projeye yazabilmesi demekti ve kanon bunu açıkça yasaklar.
 *
 * Neden `sahipProjeKapsami` ile ölçülür, `kesinProjeKapsami` ile değil: içerme
 * KENARI yazmak ile bulgu GRUPLAMAK ayrı iddialardır. Kenar bir cümledir ve
 * yanlışsa panelde yalan söyler, bu yüzden belirsizlikte susar. Gruplama ise
 * TAM olmak zorundadır: her bulgunun bir evi olmalıdır, yoksa bulgu tablodan
 * düşer ve sessizce kaybolur. Belirsizlikte en yakın kök kazanır, çünkü hiçbir
 * eve girmemektense en yakın eve girmek okunabilir bir sonuçtur.
 */
export function projeSahibi(dosya: string, kapsamlar: readonly ProjeKapsami[]): string | undefined {
  return sahipProjeKapsami(dosya, kapsamlar)?.kod;
}

/**
 * PROJE KÖKLERİ — çatı kökünden koşan denetimin KENDİ KÖKÜNE DEVRETTİĞİ Projeler
 * (KPS-AYR-A01 ikinci yarı · MIM-1.1 · YAS-3.3).
 *
 * Kök, `projeSahibi` yordamının okuduğu Proje kapsamlarının TA KENDİSİNDEN
 * türer; bir dosyanın hangi Projeye ait olduğu ile hangi kökten ölçüleceği
 * aynı listeden okunur ve ikinci bir çözücü yazılmaz. İki hesap ayrı yaşasaydı
 * bir dosya bir Projenin hanesinde sayılıp başka bir kökten ölçülebilirdi.
 *
 * Devredilen kök, bir ALT dizindeki giriş dosyasında (MIM-3 · `*_anadizin.sar`,
 * `*_main.sar`, eski `ana.sar`; ölçüt kimlik.ts girisSinifi) ilan edilmiş Projedir, çünkü denetimin o kökten koşabilmesi
 * için orada bir giriş dosyası bulunmak zorundadır. Koşulan kökün kendisinde
 * ilan edilen Proje (boş önek) devredilmez: tek projeli bir depo kendi kökünden
 * koşar ve liste boş döner. Giriş dosyası dışında ilan edilmiş bir Proje de
 * devredilmez; o Projenin bulguları yine `projeSahibi` ile kendi hanesine
 * düşer, yalnız kök çözümü kapsayan kökte kalır. İç içe kökler için yalnız EN
 * DIŞTAKİ döner; içteki, dıştakinin kendi koşumunda aynı yordamla devredilir
 * ve böylece çatı kökünden okunan tablo her kökün kendi tablosuyla birebir
 * aynı kalır. Ders dünyası listeye hiç girmez, çünkü `projeKapsamlari` onu
 * zaten kök saymaz.
 */
export function projeKokleri(kapsamlar: readonly ProjeKapsami[]): ProjeKapsami[] {
  const girisMi = (k: ProjeKapsami): boolean => {
    const ad = k.dosya.replace(/\\/g, "/").slice(k.onek.length);
    return !ad.includes("/") && girisSinifi(ad) !== undefined;
  };
  const adaylar = kapsamlar.filter((k) => k.onek !== "" && girisMi(k));
  const kokler: ProjeKapsami[] = [];
  for (const k of adaylar) {
    if (adaylar.some((u) => u.onek.length < k.onek.length && onekKapsar(u.onek, k.dosya))) continue;
    if (kokler.some((v) => v.onek === k.onek)) continue;   // aynı önekte tek koşum
    kokler.push(k);
  }
  return kokler;
}

/** Tek bir Projenin karnesi — kodu, insan adı ve kendi düğüm/Adım sayıları. */
export interface ProjeKarnesi extends KarneOzeti {
  kod: string;
  ad?: string;
}

/**
 * ÇOK PROJELİ KARNE (KPS-AYR-A01). Bugüne kadar karne çalışma alanı düzeyinde
 * TEK bir sayı basıyordu; yüz müşterili bir çatıda o sayı hiçbir müşterinin
 * karnesi olmaz ve hangi projenin kaç açık Adımı olduğu okunamazdı.
 *
 * Sahiplik grafın kendisinden okunur: bir düğümün Projesi, `kapsayan` zinciri
 * yukarı yürünerek bulunan ilk `Proje` düğümüdür. Zincir bir Projeye varmıyorsa
 * (omurga dışı tipler — kanon, kayıt, kadro) dosya sahipliğine düşülür; iki yol
 * da aynı kaynağı okur, dolayısıyla graf kimliği ile karne kimliği ayrışamaz.
 * Ders dünyası `karneOzeti` ile aynı hükümle elenir — ikinci bir muafiyet
 * tanımı doğmaz.
 */
export function projeKarneleri(dag: Dag, kapsamlar: readonly ProjeKapsami[]): ProjeKarnesi[] {
  /** Düğümün Projesi: önce graf zinciri, sonra dosya sahipliği. */
  const sahip = (d: DagDugum): string | undefined => {
    if (d.tip === "Proje") return d.kod;
    let a = d.kapsayan;
    for (let i = 0; a && i < 32; i++) {
      const ata = dag.dugumler.get(a);
      if (!ata) break;
      if (ata.tip === "Proje") return ata.kod;
      a = ata.kapsayan;
    }
    return projeSahibi(d.dosya, kapsamlar);
  };
  const kutu = new Map<string, { ad?: string; dugum: number; adimDurumlari: (string | undefined)[]; durumlar: Record<string, number> }>();
  const al = (kod: string) => {
    let k = kutu.get(kod);
    if (!k) { k = { dugum: 0, adimDurumlari: [], durumlar: {} }; kutu.set(kod, k); }
    return k;
  };
  for (const d of dag.dugumler.values()) {
    if (d.tip === "Proje") al(d.kod).ad = d.ad;
    const kod = sahip(d);
    if (!kod) continue;
    const k = al(kod);
    k.dugum++;
    if (d.tip !== "Adım" || DERS_DUNYASI.test(d.dosya)) continue;
    k.adimDurumlari.push(d.durum);
    if (d.durum) k.durumlar[d.durum] = (k.durumlar[d.durum] ?? 0) + 1;
  }
  return [...kutu.entries()]
    .map(([kod, k]) => ({ kod, ...(k.ad ? { ad: k.ad } : {}), dugum: k.dugum, adim: durumTuret(k.adimDurumlari).toplam, durumlar: k.durumlar }))
    .sort((a, b) => a.kod.localeCompare(b.kod, "tr"));
}

// ── Denetim tanıları (döngü = hata) ───────────────────────────────────────────

/**
 * Durum-tutarlılığı (ORK-3.1 · GLM lig bulgusu 2026-07-10): bir Adım `tamamlandı`
 * ise, `durum` taşıyan TÜM öncülleri de `tamamlandı` olmalı — öncül bitmeden iş
 * bitmiş olamaz (topolojik durum-denetimi; sahte-yeşilin zincir hali). Durumsuz
 * öncüller (Teknoloji vb.) atlanır. Düzey: HATA — STR-4 kademe deseni tamamlandı:
 * uyarıyla yaşadı (oturum 28, gerçek ihlal DGS-09↔DGS-06 bulundu+düzeltildi),
 * repo yeşilken terfi etti (oturum 29 · DURUM-TUTARLILIK-HATA-TERFI). Saf.
 */
export function durumTutarlilikTanilari(dag: Dag): Array<{ dosya: string; tani: Tani }> {
  const out: Array<{ dosya: string; tani: Tani }> = [];
  for (const [, d] of dag.dugumler) {
    if (d.tip !== "Adım" || d.durum !== "tamamlandı") continue;
    for (const onceKod of d.oncekiler) {
      // KPS-SIR-A01 · MIM-1.2: yalnız Faz sırasından doğan öncül burada okunmaz; Faz
      // sırası ihlali kendi adıyla ve kanondaki düzeyiyle bildirilir (erken-faz-işi).
      if (dag.fazKenari?.has(fazKenarAnahtari(onceKod, d.kod))) continue;
      const once = dag.dugumler.get(onceKod);
      if (!once?.durum || once.durum === "tamamlandı") continue;   // durumsuz öncül nötr
      // Adım yaşam-döngüsü DIŞI durum taşıyan öncül (Teknoloji durum:aktif gibi)
      // "bitmemiş iş" değil, seçim/yaşam-döngüsü beyanıdır — nötr sayılır
      // (OS kataloğu bulgusu 2026-07-20: bağımlı [SARMAL] sahte durum-tutarsızlığı).
      if (!ADIM_YASAM_DURUMLARI.has(once.durum)) continue;
      out.push({
        dosya: d.dosya,
        tani: eskiTani("durum-tutarsızlığı", "hata",
          { kod: d.kod, öncül: onceKod, öncülDurumu: once.durum },
          { satir: d.satir, sutun: d.sutun }),
      });
    }
  }
  return out;
}

/**
 * Kopuk-zincir tanıları (ORK-1.2 ① ikinci yarı · saf): `bağımlı`/`besler` hedefi hiçbir
 * KOD'lu düğüme çözülmediyse kenar grafiğe GİRMEMİŞTİR — motor o Adım'ı yanlış sırada
 * koşabilir. Eskiden sessizce düşüyordu (referansTanilari yalnız ana.sar'a bakar);
 * artık uyarı: zincir kopuk, hedef ya yazım hatası ya doğmamış düğüm.
 */
export function kopukZincirTanilari(dag: Dag): Array<{ dosya: string; tani: Tani }> {
  return dag.kopuk.map((k) => ({
    dosya: k.dosya,
    tani: eskiTani("kopuk-zincir", "uyarı",
      { kaynak: k.kaynak, kenar: k.kenar, hedef: k.hedef },
      { satir: k.satir, sutun: k.sutun }),
  }));
}

/** DAG döngü tanıları — döngüdeki her düğüm için `döngüsel-bağımlılık` HATASI (saf).
 *  Dosya-bazlı döner (denetleKomutu `raporla(dosya, tani)` deseniyle uyumlu). */
export function dagTanilari(dag: Dag): Array<{ dosya: string; tani: Tani }> {
  const { dongu } = topolojikSira(dag);
  return dongu.map((kod) => {
    const d = dag.dugumler.get(kod)!;
    return {
      dosya: d.dosya,
      tani: eskiTani("döngüsel-bağımlılık", "hata", { kod }, { satir: d.satir, sutun: d.sutun }),
    };
  });
}
