// ═══════════════════════════════════════════════════════════════════════════
// tani-metinleri.ts — 🗣️ YENİ KANON TANI METİNLERİ (mesaj anahtarı katmanı)
//
//   Bu dosya, yeni omurga kanonunun ilan ettiği tanıların tamamının kullanıcı
//   metnini tutar; kümenin güncel sayısı ve kademe kırılımı canlı sicilden
//   (`tani-sicili.ts` içindeki `YENI_TANI_KANONU`) okunur ve buraya yazılmaz,
//   çünkü buraya yazılan her sabit sayı sicil büyüdüğünde bayatlar. Metin
//   üretici işlevin içine gömülmez; üretici yalnız parametreleri verir ve
//   cümleyi buradan alır. Gerekçesi dil desteğidir: ikinci bir dil
//   eklendiğinde çevrilecek tek dosya budur, elli yerde dağılmış şablon
//   dizesi değildir.
//
//   ÖNERİ SÖZLEŞMESİ: her `oneri` metni ihlali tarif etmekle yetinmez,
//   yapıştırılabilir bir düzeltme örneği taşır. Gerekçesi saha bulgusudur: dış
//   bir projede ajan uyarıyı gördü fakat ne yazacağını bilemedi. Tarif eden
//   değil, düzelten cümle yazılır.
//
//   DİL HİJYENİ: kullanıcı metni iç karar, plan ya da madde numarası taşımaz.
//   Numara sicilde yaşar; kullanıcı jargonsuz, öğreten bir cümle görür.
//
//   ADLAR ASIL TÜRKÇE YAZIMLA YAZILIR (IKD-DIL-A05). İki dilin cümlesi de `Adım`,
//   `durum: beklemede` ve `KAT-EXAMPLE` yazar; tanı İngilizce bir dosyaya bağlanırken
//   `attachToFile` bunları `Step`, `status: pending` ve `LYR-EXAMPLE` yapar. Durum ve
//   değer adı düzyazıda çıplak durmaz, alanıyla birlikte kod aralığına yazılır:
//   `durum: açık`; böylece karşılığı tektir. Bir düğümü anlatan cümle o düğümün
//   koduyla başlar, çünkü panel satırın konusunu cümlenin ilk kodundan okur.
//   NAMES ARE WRITTEN IN CANONICAL TURKISH in both sentences; `attachToFile` gives them
//   the language of the file. A value stands in a code span together with its field, so
//   it has one translation. A sentence about a node starts with the code of that node,
//   because the panel takes the first code as the subject.
//
//   İKİ KATALOG, TEK KAYNAK: `TANI_METINLERI` yeni omurga kanonunun tanılarını
//   besler ve düzeyini sicilin terfi kademesinden alır; `ONCEKI_TANI_METINLERI`
//   yeni omurgadan önce yazılmış tanıların cümlelerini taşır ve düzeyini çağıran
//   üretici seçer, çünkü o tanıların terfi kademesi sicilde yaşamaz. İkisi de bu
//   dosyadadır, dolayısıyla motorun konuştuğu her cümle tek dosyada okunur ve
//   çevirmen nereye bakacağını arayarak bulmak zorunda kalmaz.
// ═══════════════════════════════════════════════════════════════════════════

import type { Duzey, Tani, TaniDilMetni } from "./tani.ts";
import type { SozDizimHatasi } from "./belirtec.ts";
import { YENI_TANI_INDEKS } from "./tani-sicili.ts";
import { OVERLAY_EXAMPLE } from "./siniflama.ts";
import { dilHanesi, type CiktiDili } from "./cevir.ts";
import { diagnosticName, listedNames, markedContext, markedText, nameAsInFile, ownWords } from "./message-names.ts";
import type { Lang } from "./vocabulary.ts";

/** Metin üreticilerine verilen bağlam — üretici yalnız olguyu geçirir. */
export interface TaniBaglami {
  readonly [alan: string]: string | number | boolean | readonly string[] | undefined;
}

export interface TaniMetni {
  mesaj: (p: TaniBaglami) => string;
  oneri: (p: TaniBaglami) => string;
}

/**
 * Önceki kanonun metin girdisi. `oneri` isteğe bağlıdır, çünkü bu kümede
 * öneri taşımayan tanılar vardır ve olmayan bir öneriyi uydurmak bu turun
 * işi değildir; tur metinleri TAŞIR, yazmaz.
 */
export interface OncekiTaniMetni {
  mesaj: (p: TaniBaglami) => string;
  /** Öneri kurucusu; bağlama göre öneri doğmuyorsa `undefined` döndürebilir. */
  oneri?: (p: TaniBaglami) => string | undefined;
}

/** Bağlam alanını güvenli okur — eksik alan cümleyi bozmaz. */
const a = (p: TaniBaglami, ad: string, yedek = "?"): string => {
  const v = p[ad];
  return v === undefined || v === "" ? yedek : String(v);
};

/** Değer dosyada yazıldığı gibi; üretici vermediyse asıl adı. / The value as the file spells it, else the canonical one. */
const writtenValue = (p: TaniBaglami): string => a(p, "written", a(p, "deger"));

/** Bağlam alanını sayı olarak okur — sayısal dallanma metnin içinde kalsın diye. */
const s = (p: TaniBaglami, ad: string, yedek = 0): number => {
  const v = p[ad];
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : yedek;
};

/** Bağlam alanını liste olarak okur — ayraç ve sıralama metnin içinde yaşasın diye. */
const d = (p: TaniBaglami, ad: string): readonly string[] => {
  const v = p[ad];
  if (Array.isArray(v)) return v as readonly string[];
  return v === undefined || v === "" ? [] : [String(v)];
};

/**
 * Kırpılmamış ikiz cümleyi yalnız GERÇEKTEN kazanç varsa alana koyar.
 *
 * Gövde zaten kırpma eşiğinin altındaysa iki cümle birebir aynı çıkar; aynı
 * metni ikinci bir alanda taşımak hem kaydı şişirir hem de okuyucuya var olmayan
 * bir fark olduğunu düşündürür. Bu yüzden ikiz, kısa cümleden farklı olduğunda
 * yazılır ve aksi hâlde alan hiç doğmaz.
 */
function tamMesajEki(tamMesaj: string | undefined, mesaj: string): { tamMesaj?: string } {
  return tamMesaj && tamMesaj !== mesaj ? { tamMesaj } : {};
}

/** Bağlam alanını mantıksal bayrak olarak okur — koşullu cümle burada kurulur. */
const b = (p: TaniBaglami, ad: string): boolean => {
  const v = p[ad];
  return v === true || v === "1" || v === 1;
};

/**
 * Üreticinin hiç geçmediği alanın adı (KOD-INGILIZCE-YUZ): yolu bilinmeyen dosya ya da adı
 * bilinmeyen alan için cümle kendi yer tutucusunu basar. Geçilen boş değer ise
 * eski üretici davranışıyla aynı biçimde `a` yedeğine düşer.
 */
const varsayilanli = (p: TaniBaglami, ad: string, yerTutucu: string): string => (p[ad] == null ? yerTutucu : a(p, ad));

/** Durum alanı elle yazılmaz; iki kapısı vardır. / The status is not edited by hand; it has two gates. */
const STATUS_GATE = {
  tr: "Durum elle yazılmaz; yol haritası panelindeki kutucuktan ya da `durum-guncelle` aracıyla değişir.",
  en: "The status is not edited by hand; it changes with the checkbox of the roadmap panel or with the `durum-guncelle` tool.",
} as const;

/** `erken-faz-işi` listesi: üretici ilk sekiz işi ve toplam sayıyı geçer, kuyruk burada kurulur. */
const isListesi = (p: TaniBaglami, dil: "tr" | "en"): string => {
  const isler = d(p, "isler");
  if (!isler.length) return a(p, "isler");
  const fazla = s(p, "islerSayi") - isler.length;
  if (fazla <= 0) return isler.join(", ");
  return isler.join(", ") + (dil === "tr" ? ` ve ${fazla} Adım daha` : ` and ${fazla} more`);
};

// ── KUSUR YAN CÜMLELERİ (KOD-INGILIZCE-YUZ · Founder hükmü 2026-10-10) ─────────────────
//   Bir kısım tanı olgunun ayrıntısını bir yan cümleyle anlatır ("kapsam beyanı
//   yok"). Bu yan cümleyi eskiden üretici Türkçe olarak kurup `kusur` alanına
//   yazıyordu ve iki dilin cümlesi aynı Türkçe ifadeyi basıyordu; İngilizce bir
//   tanının ortasında Türkçe bir yan cümle kalıyordu. Yan cümle de kullanıcı
//   metnidir ve öteki cümleler gibi bu dosyada iki dilde yaşar: üretici `kusur`
//   alanına yan cümlenin kimliğini, öteki alanlara olgunun değerlerini yazar.
//   Türkçe yan cümle önceki hâliyle birebirdir; İngilizce yan cümle İngilizce
//   konuşur ve dosyadaki adları aynen anar. Kimliği bu çizelgede bulunmayan bir
//   `kusur` değeri olduğu gibi basılır, çünkü kimi tanı o alana yalnız bir dal
//   kimliği yazar ve cümlenin dalını o kimlik seçer.

interface KusurYanCumlesi {
  readonly tr: (p: TaniBaglami) => string;
  readonly en: (p: TaniBaglami) => string;
}

/** İki dilli küçük ad çizelgesinden seçilen dildeki adı okur; bilinmeyen ad olduğu gibi kalır. */
const adlar = (cizelge: Readonly<Record<string, readonly [string, string]>>, dil: "tr" | "en") =>
  (kimlik: string): string => cizelge[kimlik]?.[dil === "tr" ? 0 : 1] ?? kimlik;

/** Sayıya göre İngilizce yüklem: tek öğe için tekil, çok öğe için çoğul. */
const ekEn = (adet: number, tekil: string, cogul: string): string => (adet === 1 ? tekil : cogul);
/** Sayı ve sözcüğü: `1 file`, `3 files`. / A number with its word. */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** `1 Adım is still open`, `3 Adım nodes are still open`. */
const openSteps = (n: number): string => count(n, "Adım is still open", "Adım nodes are still open");

const BECERI_EKSIKLERI: Readonly<Record<string, readonly [string, string]>> = {
  hedef: ["hedef bağı", "`uygular`"],
  tetik: ["tetikleyici tarifi", "`neZaman`"],
  ornek: ["uygulama örneği", "`örnek`"],
  kabul: ["kabul kanıtı", "`kabul` or `doğrulama`"],
};
const KAPANIS_PARCALARI: Readonly<Record<string, readonly [string, string]>> = {
  kapsam: ["kapsam envanteri", "the scope"],
  dogrulama: ["doğrulama sonucu", "the result of the check"],
  borc: ["sahipli borç kaydı", "the open rest with its owner"],
  etki: ["devredilen etki kümesi", "the impact"],
};
const OMURGA_KAYITLARI: Readonly<Record<string, readonly [string, string]>> = {
  tip: ["tip kaydı", "the type"],
  sema: ["şema kaydı", "the list of its fields"],
  sarma: ["izinli sarma kaydı", "its place"],
};
const TERFI_KANITLARI: Readonly<Record<string, readonly [string, string]>> = {
  uygulama: ["çalışan uygulama bağı", "`uygulama` or `tanı`"],
  dogrulama: ["tekrar üretilebilir doğrulama bağı", "`doğrulama`"],
  kabul: ["yetkili açık kabul kaydı", "`kabul`"],
};
const TANI_ALANLARI: Readonly<Record<string, readonly [string, string]>> = {
  duzey: ["düzey", "a level"],
  kod: ["tekil kod", "a unique code"],
  mesaj: ["eyleme dönük mesaj", "an actionable message"],
  konum: ["kaynak konumu", "a source location"],
  oneri: ["düzeltme önerisi", "a correction recommendation"],
  sicil: ["kanonik sicil kaydı", "a canonical registry record"],
};
const ESIK_IZLERI: Readonly<Record<string, readonly [string, string]>> = {
  "guven-esikleri": ["karar motoru güven eşikleri", "the decision-engine confidence thresholds"],
  "strateji-kumesi": ["strateji seçici kümesi", "the strategy selector set"],
  "tetik-koreografisi": ["tetikleyici koreografisi", "the trigger choreography"],
  "risk-ozellik-sayisi": ["risk özellik sayısı", "the risk feature count"],
  "deneme-limitleri": ["yeniden deneme ve eskalasyon limitleri", "the retry and escalation limits"],
  "kanca-tavani": ["kanca tavanı ve zaman aşımı", "the hook ceiling and timeout"],
};
const UCLU_KANIT_EN: Readonly<Record<string, string>> = { uygulama: "implementation", doğrulama: "verification", kanon: "canon" };

/** Diskteki girdinin cinsi, İngilizce. / The kind of an entry on disk. */
const diskEn = (p: TaniBaglami, ad: string): string => ({ dosya: "file", dizin: "folder", "klasör": "folder" } as Record<string, string>)[a(p, ad)] ?? a(p, ad);

/** Kural sözleşmesinin eksik parçaları — sıra, cümlenin önceki sırasıdır. */
function kuralSozlesmeEksikleri(p: TaniBaglami, dil: "tr" | "en"): string[] {
  const tr = dil === "tr";
  const parca = (alan: string, yok: boolean, gecersiz: string): string[] => {
    if (yok) return [tr ? `${alan} beyanı` : `\`${alan}\``];
    if (gecersiz) return [tr ? `geçerli ${alan} (yazılan değer "${gecersiz}")` : `a valid \`${alan}\` instead of "${gecersiz}"`];
    return [];
  };
  return [
    ...parca("otorite", b(p, "otoriteYok"), a(p, "otoriteGecersiz", "")),
    ...parca("katman", b(p, "katmanYok"), a(p, "katmanGecersiz", "")),
    ...(b(p, "kapsamYok") ? [tr ? "kapsam beyanı" : "`kapsam`"] : []),
  ];
}

/** Terfi kapısı bulgusunun İngilizce gerekçesi (kodlar `terfiKapisiBulgulari` çıktısıdır). */
function terfiBulgusuEn(kod: string): string {
  const [tur, ...parca] = kod.split(":");
  if (tur === "atlama") return `a level was skipped (from ${parca[0]} to ${parca[1]})`;
  if (tur === "sayac") return "the finding is still reported somewhere";
  if (tur === "kanit") return `a proof is missing (${(parca[0] ?? "").split(",").map((x) => UCLU_KANIT_EN[x] ?? x).join(" · ")})`;
  if (tur === "kabul") return "there is no approval";
  return kod;
}

export const KUSUR_YAN_CUMLELERI: Readonly<Record<string, KusurYanCumlesi>> = {
  // ── Adım, Meyve ve dosya beyanı ──
  "coklu-kabul-kapisi": {
    tr: (p) => `${a(p, "sayi")} ayrı kabul kapısı taşıyor`,
    en: (p) => `it has ${count(s(p, "sayi"), "Kapı", "Kapı nodes")}`,
  },
  "meyvesiz-kapanis": {
    tr: () => "tamamlandı ilan edilmiş ama hiçbir Meyve teslim etmemiş",
    en: () => "it is `tamamlandı` but delivers no Meyve",
  },
  "dosya-beyani-yok": { tr: () => "dosya beyanı yazılmamış", en: () => "it has no `dosya`" },
  "yol-kok-disinda": {
    tr: (p) => `beyan edilen yol proje kökünün dışına taşıyor ("${a(p, "yol")}")`,
    en: (p) => `its path leads out of the project ("${a(p, "yol")}")`,
  },
  "yol-diskte-yok": {
    tr: (p) => `beyan edilen yol diskte çözülmüyor ("${a(p, "yol")}")`,
    en: (p) => `its file does not exist ("${a(p, "yol")}")`,
  },
  // ── İlişki sınıfı, mimari kapsama, yürütme ve üretim kökeni ──
  "hedef-uretim-ve-sira": {
    tr: (p) => `"${a(p, "hedef")}" hedefi hem üretim kökeni hem yürütme sırası kenarında yazılmış`,
    en: (p) => `target "${a(p, "hedef")}" stands both in \`üretir\` and in an edge for the order`,
  },
  "hedef-kapsama-ve-sira": {
    tr: (p) => `"${a(p, "hedef")}" hedefi hem kapsama hem yürütme sırası kenarında yazılmış`,
    en: (p) => `target "${a(p, "hedef")}" stands both in an edge for the structure and in an edge for the order`,
  },
  "kademe-esini-sarar": {
    tr: (p) => `"${a(p, "kademe")}" kademesi kendi eşini sarıyor`,
    en: (p) => `a ${a(p, "kademe")} stands inside a ${a(p, "kademe")}`,
  },
  "ara-kademe-atlandi": {
    tr: (p) => `"${a(p, "ust")}" kademesinden "${a(p, "alt")}" kademesine geçilirken ara kademe atlanmış`,
    en: (p) => `a level is missing between ${a(p, "ust")} and ${a(p, "alt")}`,
  },
  "kaynak-kademe-sira": {
    tr: (p) => `kenarın kaynağı "${a(p, "kaynakTip")}" kademesi, oysa yürütme sırası yalnız Adımlar arasında kurulur`,
    en: (p) => `it stands on a ${a(p, "kaynakTip")}, but only an Adım can wait`,
  },
  "hedef-yineleniyor": {
    tr: (p) => `"${a(p, "hedef")}" hedefi aynı kenarda ikinci kez yazılmış`,
    en: (p) => `target "${a(p, "hedef")}" is written twice`,
  },
  "hedef-adim-degil": {
    tr: (p) => `"${a(p, "hedef")}" hedefi "${a(p, "hedefTip")}" tipinde, oysa yürütme kenarı yalnız Adıma yönelir`,
    en: (p) => `target "${a(p, "hedef")}" is a ${a(p, "hedefTip")}, not an Adım`,
  },
  "uretim-kaynagi-adim-degil": {
    tr: (p) => `kenarın kaynağı "${a(p, "kaynakTip")}" tipinde, oysa üretim kökeni yalnız Adımdan doğar`,
    en: (p) => `it stands on a ${a(p, "kaynakTip")}, but only an Adım produces something`,
  },
  "uretim-hedefi-teslim-degil": {
    tr: (p) => `hedefi "${a(p, "hedefTip")}" tipinde; teslim olmayan bir düğüme yönelen bu kenar yürütme sırası kurar`,
    en: (p) => `its target is a ${a(p, "hedefTip")}, which is not a result`,
  },
  "kenar-kaynagi-tipi": {
    tr: (p) => `kenarın kaynağı "${a(p, "kaynakTip")}" tipinde`,
    en: (p) => `it stands on a ${a(p, "kaynakTip")}`,
  },
  "kenar-cok-hedef": {
    tr: (p) => `kenar ${a(p, "sayi")} hedefe yöneliyor, oysa tekil olmak zorundadır`,
    en: (p) => `it has ${count(s(p, "sayi"), "target", "targets")}, but only one is allowed`,
  },
  "hedef-tipi-beklenmedik": {
    tr: (p) => `hedef "${a(p, "hedefTip")}" tipinde, oysa "${a(p, "beklenen")}" bekleniyordu` +
      (a(p, "yonlendir", "") === "takim" ? " — Takım bağı `takım:` kenarıyla yazılır"
        : a(p, "yonlendir", "") === "kullanir" ? " — Teknoloji bağı `kullanır:` kenarıyla yazılır" : ""),
    en: (p) => `its target is a ${a(p, "hedefTip")}, but it needs a ${a(p, "beklenen")}` +
      (a(p, "yonlendir", "") === "takim" ? "; a Takım is written in `takım:`"
        : a(p, "yonlendir", "") === "kullanir" ? "; a Teknoloji is written in `kullanır:`" : ""),
  },
  "takim-kaynagi-katman-degil": {
    tr: (p) => `kenarın kaynağı "${a(p, "kaynakTip")}" tipinde, oysa sahiplik bağı yalnız Katmandan doğar`,
    en: (p) => `it stands on a ${a(p, "kaynakTip")}, but only a Katman has a Takım`,
  },
  "kademe-sira-alani": {
    tr: (p) => `"${a(p, "kademe")}" kademesi kendi üstünde bir sıra alanı taşıyor`,
    en: (p) => `this ${a(p, "kademe")} has a \`sıra\` field`,
  },
  // ── Döngü ve Kapı ──
  "dongu-eksikleri": {
    tr: (p) => [
      ...(b(p, "hedefYok") ? ["işletim hedefi yazılmamış"] : d(p, "cozulmeyen").map((h) => `işletim hedefi "${h}" hiçbir kaynakta tanımlı değil`)),
      ...(b(p, "sonlanmaYok") ? ["sonlanma koşulu yazılmamış"] : []),
    ].join("; "),
    en: (p) => [
      ...(b(p, "hedefYok") ? ["it does not say what to run (`koşar`)"] : d(p, "cozulmeyen").map((h) => `"${h}" in \`koşar\` is not defined`)),
      ...(b(p, "sonlanmaYok") ? ["it does not say when to stop (`durunca` or `turLimiti`)"] : []),
    ].join("; "),
  },
  "kabul-yok": { tr: () => "kabul ölçütü yazılmamış", en: () => "it has no `kabul`" },
  "kapi-kanitsiz": {
    tr: () => "kapı geçildi işaretli ama doğrulanmış kanıt bağı yok",
    en: () => "it has `durum: geçildi` but names no proof",
  },
  // ── Kimlik omurgası ──
  "saglayici-koksuz": {
    tr: () => "kimlik sağlayıcısı hiçbir kimlik kökünün altında yaşamıyor",
    en: () => "a KimlikSağlayıcısı stands inside a KimlikKökü",
  },
  "politika-kok-disinda": {
    tr: () => "kimlik politikası kök dışında ilan edilmiş",
    en: () => "a KimlikPolitikası stands inside a KimlikKökü",
  },
  "proje-cok-kimlik-koku": {
    tr: (p) => `Proje ${a(p, "sayi")} ayrı kimlik köküne bağlanmış`,
    en: (p) => `the Proje uses ${count(s(p, "sayi"), "KimlikKökü", "KimlikKökü nodes")}, but only one is allowed`,
  },
  "ortak-kok-bagi-yok": {
    tr: () => "ortak kimlik köküne giden bağ hiç yazılmamış",
    en: () => "it names no KimlikKökü",
  },
  "cok-ortak-kok": {
    tr: (p) => `çalışma alanında ${a(p, "sayi")} kimlik kökü var, oysa ortak kök tekil olmalıdır`,
    en: (p) => `the workspace has ${count(s(p, "sayi"), "KimlikKökü", "KimlikKökü nodes")}, but only one can be shared`,
  },
  // ── İş bölümü ve oturum ──
  "ayni-etmen-iki-rol": {
    tr: (p) => `aynı etmen ("${a(p, "etmen")}") hem üretici hem denetçi olarak yazılmış`,
    en: (p) => `the same Etmen ("${a(p, "etmen")}") is both \`üretici\` and \`denetçi\``,
  },
  "kosum-kanitsiz": {
    tr: () => "koşum doğrulandı mührü taşıyor ama bağımsız kanıt bağı yazılmamış",
    en: () => "the Koşum says VERIFIED but names no proof",
  },
  "kosum-cok-is": {
    tr: (p) => `koşum kaydı ${a(p, "sayi")} ayrı işi birlikte gösteriyor`,
    en: (p) => `the run names ${count(s(p, "sayi"), "job", "jobs")}`,
  },
  // ── Madde grafı ve kanon kodu ──
  "madde-kodu-yineleniyor": {
    tr: () => "aynı madde kodu ikinci kez ilan edilmiş",
    en: () => "this number is used twice",
  },
  "sifirinci-madde-yok": {
    tr: (p) => `"${a(p, "bolum")}" bölümü sıfırıncı maddesini ilan etmemiş`,
    en: (p) => `the section "${a(p, "bolum")}" has no rule with the number 0`,
  },
  "ana-madde-yok": {
    tr: (p) => `noktalı alt numaranın ana maddesi ("${a(p, "anaMadde")}") ilan edilmemiş`,
    en: (p) => `its parent "${a(p, "anaMadde")}" does not exist`,
  },
  "ardisiklik-koptu": {
    tr: (p) => `ardışıklık kopmuş; "${a(p, "atlanan")}" atlanmış`,
    en: (p) => `"${a(p, "atlanan")}" is missing before it`,
  },
  "dayanak-onek-disi": {
    tr: (p) => `dayanağı "${a(p, "dayanak")}" kanonun sekiz bölüm önekinin dışında bir kod evrenine yöneliyor`,
    en: (p) => `its basis "${a(p, "dayanak")}" does not belong to one of the eight sections`,
  },
  "dayanak-yok": { tr: () => "dayanak bağı hiç yazılmamış", en: () => "it has no `dayanak`" },
  "dayanak-cozulmuyor": {
    tr: (p) => `dayanağı "${a(p, "dayanak")}" hiçbir kaynakta çözülmüyor`,
    en: (p) => `its basis "${a(p, "dayanak")}" does not exist`,
  },
  "dayanak-dongusu": { tr: () => "dayanak zinciri kendine dönüyor", en: () => "its parents form a circle" },
  "dayanak-koke-ulasmiyor": {
    tr: () => "dayanak zinciri kendi bölümünün dayanaksız köküne ulaşmıyor",
    en: () => "its parents do not lead to the root rule of the section",
  },
  // ── Öğretim ──
  "kaynaksiz-baglayici": {
    tr: () => "metin bağlayıcı cümle taşıyor ama hangi kanonik kaynaktan türediğini söylemiyor",
    en: () => "it contains a binding sentence but does not name its source",
  },
  "kunye-kaynagi-cozulmuyor": {
    tr: (p) => `künyedeki kaynak ("${a(p, "kaynakYol")}") çözülmüyor`,
    en: (p) => `the source named at its start ("${a(p, "kaynakYol")}") does not exist`,
  },
  "kunye-muhru-uyusmuyor": {
    tr: () => "künyedeki mühür kaynağın bugünkü içeriğiyle uyuşmuyor",
    en: () => "its source has changed since then",
  },
  "bolge-disi-baglayici": {
    tr: () => "üretim bölgesinin dışında bağlayıcı cümle yazılmış",
    en: () => "a binding sentence stands outside the generated part",
  },
  "basvuru-bolgesi-farkli": {
    tr: () => "başvuru bölgesi kanonik sicilden üretilen içerikle birebir değil",
    en: () => "the generated part is not what the generator would write today",
  },
  "beceri-eksikleri": {
    tr: (p) => `${d(p, "eksik").map(adlar(BECERI_EKSIKLERI, "tr")).join(" · ")} yazılmamış`,
    en: (p) => `${d(p, "eksik").map(adlar(BECERI_EKSIKLERI, "en")).join(" · ")} ${ekEn(d(p, "eksik").length, "is", "are")} missing`,
  },
  "terfi-dogrulamasiz": {
    tr: () => "terfi tamamlandı görünüyor ama yinelenebilir doğrulama bağı yok",
    en: () => "it has `terfi: tamamlandı` but no `doğrulama`",
  },
  "ogrenim-kanitsiz": {
    tr: () => "öğrenim terfi ettirilmiş ama yinelenebilir doğrulama kanıtı bağlanmamış",
    en: () => "it names no test",
  },
  "ogretim-etkisi-islenmedi": {
    tr: () => "kanonik kaynağı değiştirmiş ama öğretim etkisi ne işlenmiş ne de etkisizliği beyan edilmiş",
    en: () => "it has neither `etkiler` nor `etkisiz`",
  },
  // ── Göç ──
  "asama-sirasi": {
    tr: (p) => `"${a(p, "acikAsama")}" aşaması hâlâ açıkken "${a(p, "asama")}" aşaması başlatılmış`,
    en: (p) => `"${a(p, "asama")}" was started while "${a(p, "acikAsama")}" is still open`,
  },
  "kapanis-eksikleri": {
    tr: (p) => `kapanış kaydında ${d(p, "eksik").map(adlar(KAPANIS_PARCALARI, "tr")).join(" · ")} yok`,
    en: (p) => `it lacks ${d(p, "eksik").map(adlar(KAPANIS_PARCALARI, "en")).join(" · ")}`,
  },
  // ── Açık ve kapalı sınır, bağımlılık, yayın ──
  "gizli-yol": {
    tr: () => "açık taraftaki kaynak gizli ürün ağacına doğrudan yol veriyor",
    en: () => "it contains a path into the closed product",
  },
  "esik-izi": {
    tr: (p) => `kapalı üründeki eşik envanterinin ${a(p, "bolum")} bölümünden türeyen ${adlar(ESIK_IZLERI, "tr")(a(p, "iz"))} açık tarafta düz metin duruyor`,
    en: (p) => `it contains ${adlar(ESIK_IZLERI, "en")(a(p, "iz"))} (section ${a(p, "bolum")})`,
  },
  "calisma-zamani-bagimliligi": {
    tr: (p) => `çalışma-zamanı bağımlılığı ilan edilmiş (${d(p, "adlar").join(" · ")})`,
    en: (p) => `the program needs it while it runs (${d(p, "adlar").join(" · ")})`,
  },
  "yayin-kaydi-eksik": {
    tr: () => "yayın beyanı var ama geçişli etki kümesi ve kapı sonucu kayda geçmemiş",
    en: () => "it has `yayın`, but neither its effects nor the result of the check are written down",
  },
  // ── Tip evreni, omurga ve şema ──
  "tip-tanimsiz": {
    tr: (p) => `"${a(p, "tip")}" tipi sarma ya da kenar kaydında anılıyor ama tip evreninde tanımlı değil`,
    en: (p) => `type "${a(p, "tip")}" is used in a list but not defined`,
  },
  "aile-katalogda-yok": {
    tr: (p) => `"${a(p, "tip")}" tipinin ailesi ("${a(p, "aile")}") aile kataloğunda yok`,
    en: (p) => `the family of type "${a(p, "tip")}" ("${a(p, "aile")}") does not exist`,
  },
  "omurga-eksikleri": {
    tr: (p) => `${d(p, "eksik").map(adlar(OMURGA_KAYITLARI, "tr")).join(" · ")} bulunmuyor`,
    en: (p) => `${d(p, "eksik").map(adlar(OMURGA_KAYITLARI, "en")).join(" · ")} ${ekEn(d(p, "eksik").length, "is", "are")} missing`,
  },
  "sema-kaydi-yok": { tr: () => "tipin şema kaydı hiç yazılmamış", en: () => "there is no entry for it" },
  "ortu-izinsiz-alan": {
    tr: (p) => `"${a(p, "tip")}" şemasında örtü izinli enum birleşimi dışında alan yazıyor (${d(p, "alanlar").join(" · ")})`,
    en: (p) => `"${a(p, "tip")}" contains ${d(p, "alanlar").map((x) => `"${x}"`).join(" · ")}, but only "enum" is allowed`,
  },
  "terfi-kanitlari-eksik": {
    tr: (p) => `${d(p, "eksik").map(adlar(TERFI_KANITLARI, "tr")).join(" · ")} bağlanmamış`,
    en: (p) => `${d(p, "eksik").map(adlar(TERFI_KANITLARI, "en")).join(" · ")} ${ekEn(d(p, "eksik").length, "is", "are")} missing`,
  },
  // ── Yüzeyler ve prizma ──
  "kunyesiz-yapisal-yuz": {
    tr: () => "kaynağıyla aynı adı taşıyan yapısal yüz üretim künyesi göstermiyor",
    en: () => "it has the name of its source but does not say that it is generated",
  },
  "es-yetkili-ikiz": {
    tr: () => "kanonik kaynakla aynı adı taşıyor, bağlayıcı cümle kuruyor ve üretim künyesi yok",
    en: () => "it has the name of a source, contains binding sentences and does not say that it is generated",
  },
  "bolge-dengesiz": {
    tr: (p) => `"${a(p, "bolge")}" üretim bölgesi ${a(p, "acilis")} kez açılmış, ${a(p, "kapanis")} kez kapanmış`,
    en: (p) => `the part "${a(p, "bolge")}" is opened ${count(s(p, "acilis"), "time", "times")} and closed ${count(s(p, "kapanis"), "time", "times")}`,
  },
  "bolge-yineleniyor": {
    tr: (p) => `"${a(p, "bolge")}" üretim bölgesi aynı dosyada ${a(p, "sayi")} kez tanımlanmış; üretici hangisini yenileyeceğini seçemez`,
    en: (p) => `the part "${a(p, "bolge")}" exists ${count(s(p, "sayi"), "time", "times")} in the file`,
  },
  "sicilsiz-tani-kimligi": {
    tr: (p) => `sunum katmanı sicilde bulunmayan "${a(p, "taniKodu")}" tanı kimliğini kendisi üretiyor`,
    en: (p) => `the editor itself creates the finding "${diagnosticName(a(p, "taniKodu"), "en")}", which the engine does not know`,
  },
  "kararli-kimlik-yok": {
    tr: () => "yüzeyin kararlı kimliği yazılmamış; taşındığında geçmişi kopar",
    en: () => "it has no `kod`",
  },
  "rol-palette-yok": { tr: () => "bu rol kanonik palette tanımlı değil", en: () => "the palette has no such role" },
  // ── Rejim ──
  "rejim-cok-beyan": {
    tr: (p) => ` ve beyanı ${a(p, "sayi")} kez yazmış`,
    en: (p) => ` correctly: it is written ${count(s(p, "sayi"), "time", "times")}`,
  },
  "rejim-gecersiz-deger": {
    tr: (p) => `; beyan "${a(p, "deger", "")}" değerini taşıyor`,
    en: (p) => ` correctly: "${a(p, "deger", "")}" is not a valid value`,
  },
  "departmansiz-kademe": {
    tr: (p) => `${a(p, "sayi")} departman kademesi hangi sorumluluğu taşıdığını beyan etmiyor`,
    en: (p) => s(p, "sayi") === 1
      ? "1 AltKatman has no `departman`"
      : `${a(p, "sayi")} AltKatman nodes have no \`departman\``,
  },
  // ── Seçilebilirlik ──
  "acik-oncul": {
    tr: (p) => `${a(p, "sayi")} öncülü tamamlanmamış: ${d(p, "oncul").join(", ")}` +
      (s(p, "sayi") > 3 ? ` ve ${s(p, "sayi") - 3} öncül daha` : "") +
      (s(p, "fazdan") ? ` — bunların ${s(p, "fazdan")} tanesi önceki Fazdan Faz sırasıyla gelir` : ""),
    en: (p) => `${a(p, "sayi")} ${ekEn(s(p, "sayi"), "Adım before it is", "Adım nodes before it are")} not finished: ${d(p, "oncul").join(", ")}` +
      (s(p, "sayi") > 3 ? ` and ${s(p, "sayi") - 3} more` : "") +
      (s(p, "fazdan") ? ` — ${s(p, "fazdan")} of them ${ekEn(s(p, "fazdan"), "is", "are")} in an earlier Faz` : ""),
  },
  // ── Kural ──
  "hukum-makine-kosulu": {
    tr: (p) => `"${a(p, "tip")}" hükmü makine koşulu taşıyor, oysa zorlama koşulu Kural gövdesinde yaşar`,
    en: (p) => `a ${a(p, "tip")} has no \`koşul\`; a condition belongs into a Kural`,
  },
  "kural-hukum-metni": {
    tr: () => "Kural gövdesi kilitli hüküm metnini taşıyor, oysa hükmün niçini Karar tipinde yaşar",
    en: () => "a Kural has no `karar`; a choice and its reason belong into a Karar",
  },
  "kural-sozlesme-eksikleri": {
    tr: (p) => `${kuralSozlesmeEksikleri(p, "tr").join(" · ")} yok`,
    en: (p) => `${kuralSozlesmeEksikleri(p, "en").join(" · ")} ${ekEn(kuralSozlesmeEksikleri(p, "en").length, "is", "are")} missing`,
  },
  "terfi-kapisi": {
    tr: (p) => `kural "${a(p, "taniKodu")}" tanısını "${a(p, "duzey")}" düzeyinde ilan ediyor, oysa bu hüküm motorda henüz "${a(p, "kademe")}" kademesinde gözleniyor`,
    en: (p) => `it wants "${diagnosticName(a(p, "taniKodu"), "en")}" as "${a(p, "duzey")}", but the engine reports it as "${a(p, "kademe")}"`,
  },
  // ── Tek-dosya bekçileri ──
  "ciplak-bolum-oneki": {
    tr: (p) => `çıplak bölüm öneki bir kimlik değildir, bölüm kök kimliği \`${a(p, "uye")}-0\` yazılmalı`,
    en: (p) => `the ID of the section is \`${a(p, "uye")}-0\``,
  },
  "kok-kimlik-disi": {
    tr: () => "bu üyelik sekiz bölüm kök kimliğinin dışında",
    en: () => "it is not one of the eight sections",
  },
  "uyelik-yineleniyor": {
    tr: () => "aynı üyelik listede ikinci kez yazılmış",
    en: () => "it is written twice",
  },
  "gorunurluk-yok": { tr: () => "görünürlük beyanı hiç yazılmamış", en: () => "it has no `görünürlük`" },
  "gorunurluk-cok": {
    tr: (p) => `görünürlük beyanı ${a(p, "sayi")} kez yazılmış, oysa tam bir kez yazılır`,
    en: (p) => `\`görünürlük\` is written ${count(s(p, "sayi"), "time", "times")}`,
  },
  "gizli-kosulsuz": {
    tr: () => "yüzey gizli beyan edilmiş ama açılma koşulu yazılmamış",
    en: () => "it is `gizli` but has no `açılmaKoşulu`",
  },
  "tam-sayi": { tr: () => "tam sayı olmalı", en: () => "must be a whole number" },
  "sayi-olmali": { tr: () => "sayı olmalı", en: () => "must be a number" },
  "tarih-bicimi": {
    tr: () => "ISO 8601 biçiminde bir tarih olmalı (gün belliyse YYYY-AA-GG, yalnız ay belliyse YYYY-AA, henüz bilinmiyorsa `belirsiz`)",
    en: () => "must be an ISO 8601 date: YYYY-MM-DD when the day is known, YYYY-MM when only the month is known, or `belirsiz` while it is still unknown",
  },
  "olmayan-ay": {
    tr: (p) => `takvimde olmayan ay taşıyor (${a(p, "ay")} — ay 01-12 aralığındadır)`,
    en: (p) => `has a month that does not exist (${a(p, "ay")})`,
  },
  "olmayan-gun": {
    tr: (p) => `takvimde olmayan gün taşıyor (${a(p, "yil")}-${a(p, "ay")} ayı ${a(p, "sonGun")} gün çeker, ${a(p, "gun")} yazılmış)`,
    en: (p) => `has a day that does not exist (${a(p, "yil")}-${a(p, "ay")} has ${a(p, "sonGun")} days)`,
  },
  "mantiksal": { tr: () => "mantıksal olmalı (evet·hayır)", en: () => "must be `evet` or `hayır`" },
  "eposta": { tr: () => "e-posta biçiminde olmalı", en: () => "must be an e-mail address" },
  // ── Orkestrasyon hükümleri ──
  "tani-alanlari-eksik": {
    tr: (p) => `${d(p, "eksik").map(adlar(TANI_ALANLARI, "tr")).join(" · ")} yok`,
    en: (p) => `${d(p, "eksik").map(adlar(TANI_ALANLARI, "en")).join(" · ")} ${ekEn(d(p, "eksik").length, "is", "are")} missing`,
  },
  "kapsam-proje-kapisinda": {
    tr: (p) => `"${a(p, "kapsam")}" kapsamındaki tanı Proje kapısında üretilmiş`,
    en: (p) => `its scope is "${a(p, "kapsam")}", but the check of the whole project produced it`,
  },
  "cok-kok-tek-dizin": {
    tr: (p) => `çalışma alanında ${a(p, "sayi")} Proje kökü var (${d(p, "projeler").join(" · ")}) ama bulgular tek bir dizin kimliği altında toplanıyor`,
    en: (p) => `the workspace has ${count(s(p, "sayi"), "Proje", "Proje nodes")} (${d(p, "projeler").join(" · ")}), but the findings are collected for only one of them`,
  },
  "evsiz-bulgular": {
    tr: (p) => `çalışma alanında ${a(p, "sayi")} Proje kökü var (${d(p, "projeler").join(" · ")}) ama ${a(p, "evsizSayi")} dosyanın bulgusu hiçbir Proje koduna bağlanamadı (${d(p, "evsiz").join(" · ")}${s(p, "evsizSayi") > 3 ? " · …" : ""})`,
    en: (p) => `the workspace has ${count(s(p, "sayi"), "Proje", "Proje nodes")} (${d(p, "projeler").join(" · ")}), but findings from ${a(p, "evsizSayi")} ${ekEn(s(p, "evsizSayi"), "file belongs", "files belong")} to none of them (${d(p, "evsiz").join(" · ")}${s(p, "evsizSayi") > 3 ? " · …" : ""})`,
  },
  "yuz-kademe-sapmasi": {
    tr: (p) => `sicil bugünkü kademeyi "${a(p, "kademe")}" ilan ediyor, yüzey "${d(p, "duzeyler").join(" ve ")}" gösteriyor` +
      (a(p, "terfiGerekce", "") ? `; bu yükseltme bir terfidir ve terfi kapısından geçmemiştir (${a(p, "terfiGerekce", "")})` : ""),
    en: (p) => `its level is "${a(p, "kademe")}", but it was reported as ${d(p, "duzeyler").map((x) => `"${x}"`).join(" and ")}` +
      (d(p, "terfiBulgulari").length
        ? `; the change of the level has not been approved (${d(p, "terfiBulgulari").map(terfiBulgusuEn).join(" · ")})` : ""),
  },
  "coklu-duzey": {
    tr: (p) => `aynı koşumda ${d(p, "duzeyler").join(" ve ")} düzeylerinde birden gösterilmiş`,
    en: (p) => `the same check reports it as ${d(p, "duzeyler").join(" and as ")}`,
  },
  "iskeletsiz-oneri": {
    tr: () => "tanının önerisi ne yapılacağını gösteren yapıştırılabilir bir iskelet taşımıyor; düzeltmeyi tarif ediyor ama göstermiyor",
    en: () => "the advice has no example that can be pasted",
  },
  "atlanan-kapilar": {
    tr: (p) => `zorunlu denetim kapılarından ${a(p, "sayi")} tanesi çalıştırılamadı (${d(p, "kapilar").join(" · ")})`,
    en: (p) => `${count(s(p, "sayi"), "part", "parts")} of the check could not run (${d(p, "kapilar").map((k) => `\`${k}\``).join(" · ")})`,
  },
};

/**
 * Bağlamdaki kusurun seçilen dildeki yan cümlesi. Kimliği çizelgede bulunmayan
 * değer olduğu gibi basılır; alan hiç yoksa `yedek` döner (önceki `a(p, "kusur")`
 * davranışı).
 */
const yc = (p: TaniBaglami, dil: "tr" | "en", yedek = "?"): string => {
  const cumle = KUSUR_YAN_CUMLELERI[a(p, "kusur", "")];
  return cumle ? cumle[dil](p) : a(p, "kusur", yedek);
};

/**
 * Eksik-alan listesinin bir girdisini seçilen dilde adlandırır. Alan adları
 * dosyadaki adlardır ve olduğu gibi kalır; belge borçları `@` önekli bir
 * kimlikle gelir, çünkü onların adı bir alan adı değil bir tariftir.
 */
const eksikAdi = (p: TaniBaglami, dil: "tr" | "en") => (oge: string): string => {
  const ortak = dil === "tr" ? ORTAK_TANI_METINLERI : ORTAK_TANI_METINLERI_EN;
  if (oge === "@belge") return ortak.belgeEksikAdi({});
  if (oge === "@anlati") return ortak.anlatiBelgesiEksikAdi({ bölümler: d(p, "bolumler") });
  if (oge.startsWith("@bolum:")) return ortak.belgeBolumuEksikAdi({ bölüm: oge.slice("@bolum:".length) });
  return oge;
};

export const TANI_METINLERI: Readonly<Record<string, TaniMetni>> = {
  "altkatman-tekilliği-ihlali": {
    mesaj: (p) => (a(p, "kusur") === "ad"
      ? `Katman "${a(p, "katman")}" altında "${a(p, "deger")}" adı ikinci kez kullanılmış; ilk taşıyıcı "${a(p, "onceki")}" düğümüdür. Aynı adı taşıyan iki kademe yol haritasında art arda iki özdeş satır olarak görünür ve bir Adıma giden yol adlarıyla tarif edilemez.`
      : `Katman "${a(p, "katman")}" altında "${a(p, "deger")}" departmanı ikinci kez açılmış; ilk kademe "${a(p, "onceki")}" düğümüdür. AltKatman bir konu başlığı değil sorumluluk kademesidir ve aynı departman ikiye bölündüğünde kabulün sahibi okunamaz hâle gelir (MIM-1.7).`),
    oneri: (p) => (a(p, "kusur") === "ad"
      ? `Bu kademeye kendi işini anlatan ayrı bir ad yaz, ya da iki kademe gerçekten aynı işi taşıyorsa birleştir. Örnek: \`AltKatman( kod: ${a(p, "onceki")}, ... )\` düğümünün altına taşı.`
      : `Bu kademenin Adımlarını var olan kademenin altına taşı ve kademeyi kaldır. Örnek: \`AltKatman( kod: ${a(p, "onceki")}, departman: ${a(p, "deger")} ) { ... buradaki Adımlar ... }\`. Konu ayrımı Adım kademesinde yapılır; ikinci bir departman kademesi hiçbir şey kazandırmaz.`),
  },
  // ── Mevsim ritüeli (ORK-8) ────────────────────────────────────────────────
  "mevsim-vadesi-geçti": {
    mesaj: (p) => `"${a(p, "kimlik")}" mevsiminin hedef tarihi ${a(p, "vade")} günü geçmiştir, buna karşılık sardığı ${a(p, "gövde")} gövdenin altında ${a(p, "açık")} Adım hâlâ açıktır. Mevsim beyanı ile grafın söylediği ayrışmıştır: kapanmış görünen bir dönem açık iş taşıyamaz.`,
    oneri: () => `Açık işi yürürlükteki mevsime devret ya da mevsimin hedef tarihini gerçeğe çek; kapanmayacak iş varsa gerekçesiyle düşür, sessiz bırakma (ORK-8 kapanış basamakları). Devretmek için açık Bloku gövdesiyle birlikte yürürlükteki Fazın gövdesine taşı. Örnek: \`Faz( kod: FAZ-<yürürlükteki> ) { Blok( kod: BLK-… ) { … } }\`.`,
  },
  "mevsim-mührü-çelişkili": {
    mesaj: (p) => `"${a(p, "kimlik")}" mevsimi metninde ${a(p, "iddia") === "mühür" ? "mühürlendiğini" : "açık işini devrettiğini"} yazmaktadır, buna karşılık sardığı ${a(p, "gövde")} gövdenin altında ${a(p, "açık")} Adım hâlâ açıktır. Mührün ölçütü metnin iddiası değil grafın sayısıdır: kapandığını söyleyen bir mevsim açık iş taşıyamaz (ORK-8 kapanış basamakları).`,
    oneri: () => `Açık işi yürürlükteki mevsime devret ya da mevsim gerçekten kapanmadıysa mühür cümlesini kaldır; kapanmayacak iş varsa gerekçesiyle düşür, sessiz bırakma. Devretmek için açık Bloku gövdesiyle birlikte yürürlükteki Fazın gövdesine taşı. Örnek: \`Faz( kod: FAZ-<yürürlükteki> ) { Blok( kod: BLK-… ) { … } }\`.`,
  },
  // ── Dosya mühürleri (MIM-3.4 · KPS-MHR-A01) ──────────────────────────────
  "dosya-mührü": {
    // KPS-MHR-A02: `yer` "klasör" ise mühür bir klasörün adındadır ve bütün içeriği kapsar.
    mesaj: (p) => a(p, "yer") === "klasör"
      ? (a(p, "tür") === "eğitim"
        ? `"${a(p, "yol")}" klasörü eğitim mührü (@${a(p, "etiket")}@_) taşıyor: motor klasörün bütün içeriğini okur ve sözleşmelerine göre doğrular, fakat onu ürün karnesine ve açık iş gündemine saymaz, çünkü eğitim malzemesi ürün işi değildir.`
        : `"${a(p, "yol")}" klasörü arşiv mührü (@${a(p, "etiket")}@_) taşıyor ve bütün içeriğiyle graf dışında: motor klasörün içine inmez; graf, kod dizini, karne, açık iş gündemi ve kardeş kök çözümü içindeki hiçbir dosyayı saymaz. Mührün türü ve klasörün adı her denetimde bu satırla listelenir.`)
      : a(p, "tür") === "eğitim"
      ? `"${a(p, "yol")}" dosyası eğitim mührü (@${a(p, "etiket")}@_) taşıyor: motor dosyayı okur ve sözleşmelerine göre doğrular, fakat onu ürün karnesine ve açık iş gündemine saymaz, çünkü eğitim malzemesi ürün işi değildir.`
      : `"${a(p, "yol")}" dosyası arşiv mührü (@${a(p, "etiket")}@_) taşıyor ve graf dışında: motor dosyayı okumaz; graf, kod dizini, karne ve açık iş gündemi onu saymaz. Mührün türü ve dosyanın adı her denetimde bu satırla listelenir.`,
    oneri: (p) => `Mühür, ${a(p, "yer") === "klasör" ? "klasörün" : "dosyanın"} sahibinin açık beyanıdır ve bir bulguyu susturmak için kullanılamaz; ${a(p, "yer") === "klasör" ? "klasör" : "dosya"} yeniden canlı kaynak olacaksa mührü addan kaldır. Örnek: \`git mv "${a(p, "yol")}" "${a(p, "canlı")}"\`.`,
  },
  "sonraya-bırakılmış-dosya": {
    mesaj: (p) => {
      const kaynak = a(p, "kaynak");
      const olcum = kaynak === "git"
        ? `Süre, mührün depoya işlendiği ${a(p, "tarih")} gününden ölçülür.`
        : kaynak === "dosya"
          ? `Mühür henüz depoya işlenmediği için süre, dosyanın yeniden adlandırıldığı ${a(p, "tarih")} gününden, yani dosyanın durum değişikliği tarihinden ölçülür.`
          : "Bekleme süresi ölçülemedi, çünkü ne depo kaydı ne de dosya tarihi okunabildi.";
      if (a(p, "yer") === "klasör") {
        return `"${a(p, "yol")}" klasörü sonraya bırakılmış (@${a(p, "etiket")}@_) ve ${a(p, "gün")} gündür bekliyor; motor klasörün içine inmez ve klasörü yalnız bu hatırlatmayla görünür tutar. ${olcum.replace("dosyanın yeniden adlandırıldığı", "klasörün yeniden adlandırıldığı").replace("dosyanın durum değişikliği", "klasörün durum değişikliği").replace("dosya tarihi", "klasör tarihi")}`;
      }
      return `"${a(p, "yol")}" dosyası sonraya bırakılmış (@${a(p, "etiket")}@_) ve ${a(p, "gün")} gündür bekliyor; motor içeriğini okumaz ve dosyayı yalnız bu hatırlatmayla görünür tutar. ${olcum}`;
    },
    oneri: (p) => `İşe dönme zamanı geldiyse mührü kaldır ve dosyayı canlı kaynağa geri al; iş düşürüldüyse sonra mührünü arşiv mührüne çevir. Örnek: \`git mv "${a(p, "yol")}" "${a(p, "canlı")}"\`.`,
  },
  "geçersiz-dosya-adı": {
    mesaj: (p) => {
      // KPS-MHR-A02: klasör adında büyük harf serbesttir; yalnız mühüre benzeyen klasör adı ölçülür.
      if (a(p, "yer") === "klasör") {
        switch (a(p, "kusur")) {
          case "bilinmeyen-etiket":
            return `"${a(p, "yol")}" klasör adı "@${a(p, "etiket")}@_" biçiminde başlıyor fakat bu etiket kapalı mühür kümesinde (${a(p, "küme")}) değil; klasör mühürsüz sayılır ve içeriği canlı kaynak olarak okunur.`;
          case "mühür-sonrası-büyük-harf":
            return `"${a(p, "yol")}" klasör adı geçerli bir mühür taşıyor fakat mührü izleyen ad büyük harf taşıyor; mührün ardından ad küçük harfle sürer.`;
          default:
            return `"${a(p, "yol")}" klasör adı bir mühre benziyor fakat mühür biçimine uymuyor; mühür adın başına \`@ETİKET@_\` biçiminde ve büyük harfli bir etiketle yazılır (${a(p, "küme")}). Klasör mühürsüz sayılır ve içeriği canlı kaynak olarak okunur.`;
        }
      }
      switch (a(p, "kusur")) {
        case "bilinmeyen-etiket":
          return `"${a(p, "yol")}" adı "@${a(p, "etiket")}@_" biçiminde başlıyor fakat bu etiket kapalı mühür kümesinde (${a(p, "küme")}) değil; dosya mühürsüz sayılır ve canlı kaynak olarak okunur.`;
        case "bozuk-biçim":
          return `"${a(p, "yol")}" adı @ işaretiyle başlıyor fakat mühür biçimine uymuyor; mühür \`@ETİKET@_\` biçiminde ve büyük harfli bir etiketle yazılır (${a(p, "küme")}). Dosya mühürsüz sayılır ve canlı kaynak olarak okunur.`;
        case "mühür-sonrası-büyük-harf":
          return `"${a(p, "yol")}" geçerli bir mühür taşıyor fakat mührü izleyen ad büyük harf taşıyor; mührün ardından ad küçük harfle sürer.`;
        default:
          return `"${a(p, "yol")}" dosya adı büyük harf taşıyor fakat geçerli bir dosya mührü değil; dosya adında büyük harf yalnız mühüre ayrılmıştır.`;
      }
    },
    oneri: (p) => a(p, "yer") === "klasör"
      ? `Mührü kapalı kümeden (${a(p, "küme")}) doğru biçimde adın başına yaz ya da mühre benzeyen parçayı addan kaldır. Örnek: \`git mv "${a(p, "yol")}" "${a(p, "öneri")}"\`.`
      : `Adı küçük harfle yaz ya da kapalı kümeden (${a(p, "küme")}) bir mühür kullan. Örnek: \`git mv "${a(p, "yol")}" "${a(p, "öneri")}"\`.`,
  },
  // ── Profil tipi (TIP-1.17 · BKM-OLG-A13) ────────────────────────────────
  "profil-eksik-alan": {
    mesaj: (p) => `"${a(p, "kimlik")}" Profilinin zorunlu ${d(p, "alanlar").map((x) => `"${x}"`).join(", ")} alanı yazılmış ama boş ya da yer tutucu kalmış; Profil motorun okuyabildiği bir kimlik kartıdır ve boş bir zorunlu alan eksik bir kimlik demektir (TIP-1.17).`,
    oneri: (p) => `Alanı gerçek değeriyle doldur; değer henüz bilinmiyorsa onu açık bir Hatırlatıcıya bağla ve alanı yer tutucuyla bırakma. Örnek: \`Profil( kod: ${a(p, "kimlik")}, ad: "Örnek Fırın", ne: "Mahalle fırını.", sektör: "gıda", şehir: "Ankara" )\``,
  },
  "profil-kişisel-veri": {
    mesaj: (p) => `"${a(p, "kimlik")}" Profilinin "${a(p, "alan")}" alanında kişisel veri bulundu (${d(p, "türler").join(", ")}); Profil kişileri yalnız hitap, rol ve sorumluluk düzeyinde taşır ve telefon, e-posta, banka hesabı, kart numarası ya da açık adres taşıyamaz (TIP-1.17). Bulunan değer güvenlik gereği bu metinde yinelenmez.`,
    oneri: () => 'Değeri profilden çıkar; iletişim bilgisi gerekiyorsa onu sürüm denetimine girmeyen bir yerde tut ve kişiyi yalnız hitabı ile rolüyle an. Örnek: `kişiler: [ { hitap: "Hanım", rol: "muhatap", sorumluluk: "onay" } ]`',
  },
  "profil-çift": {
    mesaj: (p) => `"${a(p, "kimlik")}" Profili "${a(p, "proje")}" proje kökünde ikinci profil; aynı kökün "${a(p, "önceki")}" Profili zaten "${a(p, "öncekiDosya")}" dosyasında yaşıyor ve bir proje kökünün tek bir kimlik kartı olur (TIP-1.17).`,
    oneri: (p) => `İki profili tek düğümde birleştir ve fazlasını kaldır; ikinci profil başka bir işletmeyi anlatıyorsa onu kendi Proje kökünün altına taşı. Örnek: \`Profil( kod: ${a(p, "önceki")}, ad: "Örnek Fırın", ne: "Mahalle fırını.", sektör: "gıda", şehir: "Ankara" )\``,
  },
  // ── Yönetim katı plan taşımaz (MIM-3.2 · IKD-BIN-A13) ────────────────────
  "yönetim-katında-plan": {
    mesaj: (p) => `"${a(p, "kitaplık")}" Kitaplığı yönetim katındadır (kat ${a(p, "kat")}) ve "${a(p, "dosya")}" dosyasındaki "${a(p, "kimlik")}" ${a(p, "tip")} düğümü onun içinde yaşıyor; yönetim katı plan taşımaz, yalnız yasayı, görev kayıtlarını ve denetimi taşır (MIM-3.2). Panel bu planı göstermez.`,
    oneri: (p) => `Planı işin yapıldığı projenin klasörüne taşı; orada plan rafının faz klasöründe kendi dosyasında yaşar. Kararlar, kurallar, durum kaydı ve görev emirleri yönetim katında kalır. Plan bitmişse klasörünü arşiv mührüyle mühürle. O projenin kök dosyasında plan rafını ilan et. Örnek: \`Kitaplık( kod: KTP-IS, yol: "is/" ) { Raf( kod: RAF-PLAN, yol: "plan/", ne: "Bu projenin planı; ${a(p, "kimlik")} buraya taşınır" ) }\``,
  },
  // ── Çalışma alanının katları ve logosu (MIM-3.2 · PNL-A31) ───────────────
  "geçersiz-kat": {
    mesaj: (p) => a(p, "neden") === "iç-içe"
      ? `"${a(p, "kimlik")}" Kitaplığı kat ${a(p, "kat")} ilan ediyor, fakat kat ${a(p, "üstKat")} ilan eden "${a(p, "üst")}" Kitaplığının içinde yaşıyor; bir kat binanın tek bir yatay dilimidir ve katlı bir Kitaplığın içinde ikinci bir kat açılamaz (MIM-3.2). Panel bu Kitaplığı üst Kitaplığının katında gösterir.`
      : `"${a(p, "kimlik")}" Kitaplığının kat değeri ${a(p, "kat")} sıfırdan küçük; zemin katı sıfırdır ve en üst kat yönetim katıdır (MIM-3.2). Panel bu Kitaplığı katsız sayar.`,
    oneri: (p) => a(p, "neden") === "iç-içe"
      ? `İç Kitaplığın \`kat:\` satırını kaldır; o Kitaplık üst Kitaplığının katını kendiliğinden taşır. Başka bir kata ait ise onu katlı Kitaplığın dışına, çalışma alanının köküne taşı. Örnek: \`Kitaplık( kod: KTP-OFIS, yol: "ofis/", kat: 1 ) { Kitaplık( kod: ${a(p, "kimlik")}, yol: "ekip/" ) }\``
      : `Katı sıfır ya da pozitif bir tam sayıyla yaz ya da satırı kaldırıp Kitaplığı bina dışında bırak. Örnek: \`Kitaplık( kod: ${a(p, "kimlik")}, yol: "yonetim/", kat: 2 )\``,
  },
  "geçersiz-logo": {
    mesaj: (p) => `"${a(p, "kimlik")}" çalışma alanının logosu gösterilmiyor: ${({
      "boş": "logo yolu boş",
      "kök-dışı": `"${a(p, "yol")}" yolu çalışma alanı kökünün dışına çıkıyor`,
      "svg-değil": `"${a(p, "yol")}" bir SVG dosyası değil`,
      "yok": `"${a(p, "yol")}" dosyası diskte yok`,
      "büyük": `"${a(p, "yol")}" dosyası 256 KB sınırını aşıyor`,
      "betik": `"${a(p, "yol")}" dosyası betik taşıyor (script, olay niteliği, javascript adresi ya da foreignObject)`,
      "dış-kaynak": `"${a(p, "yol")}" dosyası dış kaynağa bağlanıyor (belge dışı href, url, @import ya da DOCTYPE)`,
    } as Record<string, string>)[a(p, "neden")] ?? a(p, "neden")}. Logo panelde bir resim olarak gösterilir ve yalnız kökün içindeki, betiksiz ve kendi kendine yeten bir SVG kabul edilir (MIM-3.2).`,
    oneri: () => 'Logoyu çalışma alanı kökünün içinde, betik ve dış bağlantı taşımayan düz bir SVG olarak kaydet ve yolunu köke göreli yaz. Örnek: `ÇalışmaAlanı( kod: CAL-ORNEK, ad: "Örnek Atölye", logo: "oz/marka/logo.svg" )`',
  },
  // ── Düğüm kodu standardı (DIL-1.8 · RFM-MOTOR-A02) ──────────────────────
  "ilansız-önek": {
    mesaj: (p) => `"${a(p, "kimlik")}" kodu (${a(p, "tip")}) projenin önek sicilinde ilanı olmayan "${a(p, "önek")}" önekiyle doğmuş. Her önek tek bir yerde, anadizindeki Proje düğümünün \`önekler\` listesinde ilan edilir ve ilansız bir önekle yeni kod doğmaz (DIL-1.8).`,
    oneri: (p) => `Önek yeni bir iş konusunu adlandırıyorsa onu anadizindeki sicile ekle; konu zaten ilanlı bir önekle anılıyorsa kodu o önekle yaz. Örnek: \`Proje( kod: PRJ-ORNEK, önekler: [ PRJ, ${a(p, "önek")} ] )\`.`,
  },
  "kod-biçimi-uyumsuz": {
    mesaj: (p) => {
      const kod = a(p, "kimlik");
      switch (a(p, "kusur")) {
        case "tek-parça":
          return `"${kod}" kodu (${a(p, "tip")}) tek parçadan oluşuyor; bir düğüm kodu tireyle ayrılan en az iki parça taşır ve ilk parçası önektir (DIL-1.8).`;
        case "önek":
          return `"${kod}" kodunun (${a(p, "tip")}) öneki iki ile dört harf arasında değil ya da harf dışı bir karakter taşıyor; önek, işin konusunu bildiren kısa bir harf dizisidir (DIL-1.8).`;
        case "adım-sırası":
          return `"${kod}" Adım kodunun son parçası tek bir seri harfi ile iki basamaklı bir sıra sayısından oluşmuyor; sıra kapsayıcısı içinde birden başlar (DIL-1.8).`;
        default:
          return `"${kod}" kodu (${a(p, "tip")}) yalnız büyük ASCII harfleri, rakamlar ve tek tirelerden kurulmamış ya da harfle başlamıyor; küçük harf, alt çizgi, nokta, boşluk ve Türkçe diakritik kodda yaşayamaz, çünkü kodun anlamını \`ne\` ile \`ad\` alanları taşır (DIL-1.8).`;
      }
    },
    oneri: (p) => `Yeni kodu standarda uygun yaz; kod standarttan önce doğmuşsa yeniden adlandırma, anadizindeki \`biçimMuafları\` listesine adıyla ekle. Örnek: \`Adım( kod: RFM-KANON-A01 )\` ya da \`biçimMuafları: [ ${a(p, "kimlik")} ]\`.`,
  },
  // ── Projesiz Faz (MIM-1.2 · KPS-FAZ-A02) ─────────────────────────────────
  "kitaplıksız-kök": {
    mesaj: (p) => `'${a(p, "kök")}' kökünün altında hiç Kitaplık yok ve Raf doğrudan kökün altına yazılmış — dallanan her klasör bir Kitaplıktır ve Raflar Kitaplıkların İÇİNDE yaşar (MIM-3.2).`,
    oneri: () => 'Rafları bir Kitaplığın içine al; kök, ağaç büyüdükçe okunamaz bir raf listesine dönmesin diye kademeyi bekler. Örnek: `Kitaplık( kod: KTP-IS, yol: "is/" ) { Raf( kod: RAF-PLAN, yol: "plan/" ) }`',
  },
  "projesiz-faz": {
    mesaj: (p) => `"${a(p, "kimlik")}" Fazı hiçbir Proje köküne çözülemiyor: ${a(p, "sebep") === "ayrışık" ? "dosyasını aynı derinlikte birden çok Proje kodu kapsıyor ve bağ tekil olmadığı için kurulmadı" : "dosyası hiçbir Proje kökünün altında yaşamıyor ve Faz iç içe bir Proje gövdesinde de yazılmamış"}. Zaman diliminin kimin olduğu graftan okunamaz (MIM-1.2).`,
    oneri: (p) => `Plan dosyasını ait olduğu Proje kökünün altına taşı ya da Fazı Proje gövdesinin içine yaz; ayrışık kökte iki giriş ilanından birini kaldır. Örnek: \`<proje-kökü>/is/plan/faz/faz.sar\` içinde \`Faz( kod: ${a(p, "kimlik")}, … )\` ve kökte tek bir \`<ad>_anadizin.sar\` girişi.`,
  },
  // ── Faz sırası ve Blok yapısı (MIM-1.2 · MIM-1.3 · MIM-1.6 · KPS-SIR-A01) ──
  "ters-faz-bağımlılığı": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümündeki \`${a(p, "kenar")}\` kenarı ("${a(p, "hedef")}") Faz sırasıyla çelişiyor: öncül "${a(p, "oncul")}" sonraki "${a(p, "onculFazi")}" Fazında, ardıl ise daha önceki "${a(p, "ardilFazi")}" Fazında duruyor. Bir iş kendinden sonraki bir zaman dilimindeki işi bekleyemez; kenar sıra hesabına alınmadı (MIM-1.2).${b(p, "tarihsel") ? " İki uç da tamamlanmış olduğu için çelişki tarihseldir: Blok gövdesi biten Adımlarıyla birlikte sonraki bir Faza devredilmiş görünür." : ""}`,
    oneri: (p) => `Ya ardılı öncülün Fazına ya da ondan sonraki bir Faza taşı, ya da öncülü daha önceki bir Faza al; bağımlılık gerçek değilse kenarı kaldır. Örnek: ardıl Blokunu \`Faz( kod: ${a(p, "onculFazi")} ) { … }\` gövdesine taşı ve \`bağımlı: [ ${a(p, "oncul")} ]\` kenarını koru.`,
  },
  "erken-faz-işi": {
    mesaj: (p) => `"${a(p, "kimlik")}" Fazında başlamış ya da bitmiş iş var (${isListesi(p, "tr")}), oysa önceki "${a(p, "onceki")}" Fazı hâlâ ${a(p, "acik")} açık Adım taşıyor. Faz sırası katıdır: önceki Faz kapanmadan sonraki Fazda iş başlamaz (MIM-1.2).`,
    oneri: (p) => `Önce önceki Fazın açık işini kapat ya da işi başlamış Adımı geri al; iş zaten bitmişse sıranın yanlış olduğu yer planıdır; iş gerçekten önce gelmeliyse Blokunu önceki Faza taşı. Örnek: sonraki Fazdaki Adımı \`durum: beklemede\` konumuna çek ya da Blokunu \`Faz( kod: ${a(p, "onceki")} ) { … }\` gövdesine al.`,
  },
  "yabancı-faz-bağı": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" zamanını başka bir Projenin Fazına bağlıyor (\`mevsim: ${a(p, "mevsim")}\` · "${a(p, "proje")}")${a(p, "kendi") ? `, oysa kendi Projesi "${a(p, "kendi")}"` : ""}. Blok kendi Projesinin zaman diliminde yer alır; ${a(p, "acik") === "0" ? "işi tamamlanmış olduğu için bağ tarihsel bir kayıt olarak görünür kalır" : `altında ${a(p, "acik")} açık Adım var ve kardeş projenin Faz sırası bu işi yönetemez`} (MIM-1.2).`,
    oneri: (p) => `Bloku gövdesiyle birlikte kendi Projesindeki bir Fazın gövdesine taşı; iş gerçekten kardeş projeye aitse Bloku o projenin planına taşı. Örnek: \`Faz( kod: FAZ-KENDI ) { Blok( kod: ${a(p, "kimlik")} ) { … } }\`.`,
  },
  "katmansız-blok": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" hiçbir Katman taşımıyor. Blok bir iş sonucunu farklı teknolojilere bağlı Katmanları aynı dikey gövdede kavuşturarak üretir; Katmansız Blok bir gövde değil boş bir kaptır (MIM-1.3).`,
    oneri: (p) => `Bloka işin teknoloji dilimlerini Katman olarak ekle ya da Blok henüz tasarlanmadıysa planı Katmanları yazılınca aç. Örnek: \`Blok( kod: ${a(p, "kimlik")} ) { Katman( kod: KAT-ORNEK, kullanır: TEK-ORNEK ) { AltKatman( kod: ALT-ORNEK, departman: kodlama ) { Adım( kod: ADM-ORNEK, durum: beklemede ) } } }\``,
  },
  "adımsız-kapsayıcı": {
    mesaj: (p) => `${a(p, "tip")} "${a(p, "kimlik")}" hiçbir Adım taşımıyor. Adım en küçük yürütme birimidir; Adımı olmayan kapsayıcı yol haritasında ilerleme gösteremez ve iş olarak ölçülemez (MIM-1.6).`,
    oneri: (p) => `Kapsayıcıya işini anlatan en az bir Adım yaz ya da henüz iş taşımıyorsa kapsayıcıyı plandan kaldır. Örnek: \`${a(p, "tip")}( kod: ${a(p, "kimlik")} ) { … Adım( kod: ADM-ORNEK, durum: beklemede, ne: "işin kendisi" ) }\``,
  },
  "tek-adımlı-blok": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" yalnız tek bir Adım taşıyor ("${a(p, "adim")}"). Blok birden çok Katmanı kavuşturan bir iş gövdesidir; tek Adımlık iş çoğu zaman var olan bir Blokun içinde bir Adım olarak yaşar (MIM-1.3).`,
    oneri: (p) => `Adımı ilgili bir Blokun uygun Katmanına taşı ya da Blokun kavuşturduğu öteki Katmanların Adımlarını yaz. Örnek: \`Blok( kod: BLK-ILGILI ) { Katman( kod: KAT-ILGILI ) { AltKatman( kod: ALT-ILGILI ) { Adım( kod: ${a(p, "adim")}, durum: beklemede ) } } }\``,
  },
  // ── Girinti ile yapının uyumu (DIL-2.2 · KPS-SIR-A02) ──
  "girinti-yapı-uyumsuz": {
    mesaj: (p) => `Dosyanın ${a(p, "sayi")} yapısal satırının girintisi yapının derinliğiyle uyuşmuyor; ilki bu satırdır: yapı ${a(p, "beklenen")} boşluk bekliyor, satır ${a(p, "bulunan")} boşlukla yazılmış. Motor yapıyı girintiden değil ayrıştırmadan okur; bozuk girinti yalnız okuru yanlış bir hiyerarşiye götürür.`,
    oneri: (p) => `Dosyayı biçimlendir (eklentide ⇧⌥F ya da MCP bicimle aracı): biçimlendirici yapısal girintiyi her kat için iki boşlukla yeniden yazar, metne ve hizalamaya dokunmaz. Örnek: satır ${a(p, "beklenen")} boşlukla başlar, \`Blok( kod: BLK-… ) {\` gövdesindeki \`Katman( kod: KAT-… ) {\` bir kat içeride yazılır.`,
  },
  // ── Faz dosyası düzeni (MIM-1.2 · KPS-SIR-A03 · Founder hükmü 2026-09-29) ──
  "çok-fazlı-dosya": {
    mesaj: (p) => `Bu dosya ${a(p, "sayi")} Faz taşıyor; "${a(p, "kimlik")}" Fazı "${a(p, "ilk")}" Fazıyla aynı dosyada ilan edilmiş. Her Faz plan rafının faz klasöründe sıra önekli kendi dosyasında yaşar ve sonraki Faz yeni bir dosyada doğar (MIM-1.2).`,
    oneri: (p) => `"${a(p, "kimlik")}" Fazını gövdesindeki Bloklarla birlikte kendi dosyasına taşı; dosyanın adı Faz sırasını önekle taşır. Örnek: \`is/plan/faz/2_surum.sar\` dosyasının tepesinde \`Faz( kod: ${a(p, "kimlik")} ) { Blok( … ) { … } }\`.`,
  },
  "faz-dışı-blok": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" Faz gövdesinin dışında duruyor ve "${a(p, "faz")}" Fazına ${a(p, "bag") === "çağır" ? "Fazın `çağır` listesiyle" : "kendi `mevsim:` alanıyla"} bağlanmış. Blok Faza yalnız Faz gövdesine sarılarak bağlanır; dosyayı açan kişi Blokun hangi zaman diliminde yaşadığını ancak böyle görür (MIM-1.2).`,
    oneri: (p) => `Bloku gövdesiyle birlikte "${a(p, "faz")}" Fazının dosyasına taşı ve Faz gövdesinin içine yaz; ${a(p, "bag") === "çağır" ? "`çağır` satırını" : "`mevsim:` alanını"} kaldır. Örnek: \`Faz( kod: ${a(p, "faz")} ) { Blok( kod: ${a(p, "kimlik")} ) { … } }\`.`,
  },
  "faz-ilanı-tepede-değil": {
    mesaj: (p) => `"${a(p, "kimlik")}" Faz ilanı dosyanın tepesinde durmuyor: ${b(p, "gomulu") ? `Faz başka bir düğümün (${a(p, "onceki")}) gövdesine yazılmış` : `kendisinden önce ${a(p, "onceki")} ilan edilmiş`}. Faz dosyası Faz ilanıyla başlar; Bloklar onun gövdesinde büyür (MIM-1.2).`,
    oneri: (p) => `Faz ilanını dosyanın ilk bildirimi yap ve öteki ilanları ya Faz gövdesine ya da kendi raflarındaki dosyalara taşı. Örnek: dosya \`Faz( kod: ${a(p, "kimlik")} ) { Blok( … ) { … } }\` ile başlar.`,
  },
  "yersiz-faz-dosyası": {
    mesaj: (p) => `"${a(p, "kimlik")}" Fazı "${a(p, "dosyaAdi")}" dosyasında yaşıyor; ${b(p, "klasor") ? "dosya faz klasöründe fakat adı sıra önekli değil" : "dosya plan rafının faz klasöründe değil"}. Her Faz \`faz/\` klasöründe sıra önekli (\`0_\`, \`1_\`, …) kendi dosyasında yaşar; Fazların sırası dosya adından okunur (MIM-1.2).`,
    oneri: (p) => `${b(p, "klasor") ? "Dosyanın adına Faz sırasını önek olarak yaz" : "Dosyayı plan rafının faz klasörüne taşı ve adına Faz sırasını önek olarak yaz"}. Örnek: \`is/plan/faz/1_${a(p, "dosyaAdi").replace(/^\d+_/, "")}\` dosyasının tepesinde \`Faz( kod: ${a(p, "kimlik")} ) { … }\`.`,
  },
  // ── Dil ve söz dizimi ─────────────────────────────────────────────────────
  "kanonik-kaynak-biçimi": {
    mesaj: (p) => `"${a(p, "dosya")}" dosyası kanonik hüküm metnini kaynak-gerçek gibi taşıyor, oysa kaynak-gerçek yalnız .sar biçiminde yaşar. Türetilmiş bir metin yüzü kaynakla eş yetkili sayılamaz.`,
    oneri: () => `Hükmü kanonik kaynağa taşı ve metin dosyasını üretilmiş yüz olarak işaretle. Örnek: hükmü \`yasa/kanon/<bölüm>.sar\` içine \`Karar( kod: <KOD>, durum: kilitli, karar: "…" )\` olarak yaz, metin dosyasının başına \`<!-- üretilmiştir: <kaynak>.sar -->\` satırını koy.`,
  },
  "orthografi-kaybı": {
    mesaj: (p) => `"${a(p, "ad")}" adı Türkçe orthografiyi eksik yazıyor; kanonik yazımı "${a(p, "kanonik")}" olmalıydı. Şapkası düşürülmüş ad kanonik kimlikten sessizce ayrılır.`,
    oneri: (p) => `Adı tam orthografiyle yaz. Örnek: \`${a(p, "ad")}:\` yerine \`${a(p, "kanonik")}:\` yaz; arama ve yapılandırma girdisi şapkasız yazımı zaten kabul eder, kaynak kanonik yazımı taşır.`,
  },
  "belge-şekil-drift": {
    mesaj: (p) => `"${varsayilanli(p, "dosya", "bu dosya")}" dosyasındaki belge bloğunun satır düzeni, aynı kaynaktan türetilen biçimli yüzde değişiyor (ilk fark ${a(p, "fark")}. satırda). Belge bloğunun metni, satır sırası ve şekil karakterleri kayıpsız korunmak zorundadır.`,
    oneri: () => `Belge bloğunu kanonik açılış ve ayna kapanış imleri arasında, satır sırasını ve girintisini bozmadan yaz. Örnek: \`-->|\\n# Başlık\\n| sütun | değer |\\n|<--\` iskeletini kullan; çizelge satırlarının başındaki boşlukları silme ve blok içine yapısal girinti ekleme.`,
  },
  "çok-satırlı-değer-drift": {
    mesaj: (p) => `"${varsayilanli(p, "alan", "çok satırlı değer")}" alanının çok satırlı değeri biçimlendirmede içerik kaybediyor (ilk fark ${a(p, "fark")}. satırda). Biçimlendirme yalnız yapısal girintiyi düzenler, kullanıcının anlam taşıyan hizasını değiştiremez.`,
    oneri: (p) => `Çok satırlı değeri üç tırnaklı biçimde yaz ve içerik satırlarını olduğu gibi bırak. Örnek: \`${varsayilanli(p, "alan", "çok satırlı değer")}: """\` satırından sonra metni yaz, hizalamayı koru ve \`"""\` ile kapat.`,
  },
  "kenar-tip-uyuşmazlığı": {
    mesaj: (p) => `"${a(p, "kaynak")}" düğümündeki \`${a(p, "kenar")}\` kenarı "${a(p, "hedef")}" hedefine yöneliyor, oysa bu kenarın hedefi "${a(p, "beklenen")}" tipinde olmalıydı. Kenarın kaynak ve hedef tipi kanonik sözleşmeyle uyuşmuyor.`,
    oneri: (p) => `Kenarı ilanlı kaynak-hedef çiftine göre kur. Örnek: \`${a(p, "kenar")}: <${a(p, "beklenen")} kodu>\` yaz; hedef başka bir role aitse o rolün kendi kenar adını kullan.`,
  },
  "numara-grafı-uyumsuz": {
    mesaj: (p) => `Madde kodu "${a(p, "kod")}" tek numara grafına katılmıyor: ${yc(p, "tr")}. Kanon yalnız sekiz bölümün hiyerarşik madde kodlarından oluşan tek bir numara grafı kullanır.`,
    oneri: () => `Kodu kendi bölüm önekiyle ve çözülebilir bir üst dayanakla yaz. Örnek: \`Kural <ad>( kod: STR-1.1, dayanak: STR-1 )\` — dayanak zinciri kendi bölümünün sıfırıncı maddesine ulaşmalı ve döngü kurmamalıdır.`,
  },
  "madde-kodu-uyumsuz": {
    mesaj: (p) => `Madde kodu "${a(p, "kod")}" hiyerarşik kod sözleşmesini bozuyor: ${yc(p, "tr")}. Her bölüm kendi önekiyle yazılan sıfırıncı maddeden başlar, ana maddeler boşluksuz ardışık sayılarla ilerler ve özelleşmeler var olan ana maddenin koduna noktalı alt numara ekler.`,
    oneri: (p) => `Kodu ardışık ve ebeveynli yaz. Örnek: \`Kural <ad>( kod: ${a(p, "onerilen")}, ne: "<madde başlığı>", dayanak: <ana madde kodu> )\` biçiminde yaz; bir alt numara yazacaksan önce ana maddesini ilan et.`,
  },
  "ilgili-önek-geçersiz": {
    mesaj: (p) => `\`ilgili\` listesi "${a(p, "uye")}" üyesini taşıyor: ${yc(p, "tr")}. Üyelikler açık, tekil ve kanonik yazılır.`,
    oneri: () => `Listeyi yalnız sekiz bölümün kök madde kimliğinden kur ve yinelemeyi temizle; çıplak bölüm öneki kimlik değildir. Örnek: \`ilgili: [ MIM-0, DIL-0, TIP-0, YAS-0, YUZ-0, STR-0, OGR-0, ORK-0 ]\` kümesinden gerekli olanları seç.`,
  },

  // ── Mimari omurga ─────────────────────────────────────────────────────────
  "proje-köksüz-üretim": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) üretken bir düğüm ama hiçbir Proje kökünün altında yaşamıyor. Kimlik, sahiplik ve tanı grubu Proje düğümünden türer; köksüz üretim bu üçünü de türetemez.`,
    oneri: () => `Üretken ağacı bir Proje kökünün altına al. Örnek: \`ÇalışmaAlanı( kod: CAL-ANA ) { Proje( kod: PRJ-ANA, rejim: katı ) { Faz( kod: FAZ-ILK ) { … } } }\` yerleşimini kur.`,
  },
  "çok-teknolojili-katman": {
    mesaj: (p) => `Katman "${a(p, "kimlik")}" birden çok Teknolojiye bağlanıyor (${a(p, "hedefler")}). Katman tam olarak bir teknoloji dalının mimari sınırıdır.`,
    oneri: (p) => `Her teknoloji için ayrı Katman kur. Örnek: \`Katman( kod: ${a(p, "kimlik")}-ONYUZ, ad: "önyüz", kullanır: <birinci teknoloji> )\` ve \`Katman( kod: ${a(p, "kimlik")}-ARKAYUZ, ad: "arkayüz", kullanır: <ikinci teknoloji> )\` biçiminde böl.`,
  },
  "adım-atomikliği": {
    mesaj: (p) => `Adım "${a(p, "kimlik")}" atomiklik sözleşmesini sağlamıyor: ${yc(p, "tr")}. Her Adım tek oturumda yürütülen, tek kabul kapısıyla sonuçlanan ve en az bir Meyve teslim eden en küçük yürütme birimidir.`,
    oneri: () => `İşi böl ya da eksik teslimi beyan et. Örnek: \`Adım( kod: <KOD>, durum: beklemede ) { ne: "tek cümlelik iş" kabul: [ "tek kabul ölçütü" ] üretir: [ Meyve( kod: MYV-<KOD>, tür: Kod, dosya: "src/<dosya>" ) ] }\` biçiminde yaz.`,
  },
  "üretimsiz-meyve": {
    mesaj: (p) => `Meyve "${a(p, "kimlik")}" hiçbir Adımın \`üretir\` bağına bağlı değil; teslimin üretim yeri izlenemiyor. Her Meyve tam olarak bir üreten Adıma bağlanır.`,
    oneri: (p) => `Meyveyi üreten Adımın gövdesine bağla. Örnek: \`Adım( kod: <ADIM> ) { üretir: [ Meyve( kod: ${a(p, "kimlik")}, tür: Kod, dosya: "src/<dosya>" ) ] }\` yaz.`,
  },
  "meyve-dosyası-eksik": {
    // `tip` hanesi düğümün widget adını taşır (varsayılan Meyve): aynı MIM-2.1
    // doğrulaması Kod düğümünün dosya beyanını da ölçer (V1B-KODMEYVE-A01) ve
    // cümle düğümü kendi adıyla anar — Kod düğümüne "Meyve" denmez.
    mesaj: (p) => a(p, "tip", "Meyve") === "Kod"
      ? `Kod "${a(p, "kimlik")}" somut bir kaynak-dosya teslimi ama ${yc(p, "tr")}. Beyan edilen dosya yolu proje kökü içinde çözülen somut ve tekil bir yol olmak zorundadır.`
      : `Meyve "${a(p, "kimlik")}" (tür: ${a(p, "tur")}) dosya-zorunlu bir teslim ama ${yc(p, "tr")}. Bu türlerde proje kökü içinde çözülen somut bir yol beyan edilmek zorundadır.`,
    oneri: (p) => a(p, "tip", "Meyve") === "Kod"
      ? `Proje kökü içinde çözülen bir yol yaz. Örnek: \`Kod( kod: ${a(p, "kimlik")}, dosya: "src/<klasör>/<dosya>" )\` — yol proje dışına taşmamalı ve diskte karşılığı bulunmalıdır.`
      : `Proje kökü içinde çözülen bir yol yaz. Örnek: \`Meyve( kod: ${a(p, "kimlik")}, tür: ${a(p, "tur")}, dosya: "src/<klasör>/<dosya>" )\` — yol proje dışına taşmamalı ve diskte karşılığı bulunmalıdır.`,
  },

  // ── Öğretim ───────────────────────────────────────────────────────────────
  "öğretim-kaynak-drifti": {
    mesaj: (p) => `"${a(p, "dosya")}" öğretim metni kanonik kaynaktan türemiyor: ${yc(p, "tr")}. Öğretim metinlerinin normatif içeriği elle yazılamaz, kanonik düğüm ya da sicilden üretilir.`,
    oneri: () => `Metni üretim zincirine bağla. Örnek: dosyanın başına \`<!-- üretilmiştir: <kaynak>.sar · üretici: <komut> -->\` satırını koy ve normatif cümleyi kaynak düğüme taşı.`,
  },
  "öğretim-yüzü-uyumsuz": {
    mesaj: (p) => `"${a(p, "kod")}" tanısının öğretim yüzleri birbiriyle çelişiyor: ${yc(p, "tr")}. İhlal öncesindeki açıklama ile ihlal anındaki mesaj ve öneri aynı kavramı, gerekçeyi ve düzeltme yönünü öğretmelidir.`,
    oneri: (p) => `Tanının mesajını ve önerisini tek metin kaynağından besle; öneri düzeltmeyi yapıştırılabilir bir iskeletle göstersin. Örnek: katalog girdisini \`"${a(p, "kod")}": { mesaj: (p) => \\\`<ne bulundu ve neden sorun>\\\`, oneri: () => \\\`<nasıl düzeltilir> Örnek: \\\\\\\`<yapıştırılabilir iskelet>\\\\\\\`\\\` }\` biçiminde yaz.`,
  },
  "beceri-kartı-eksik": {
    mesaj: (p) => `Beceri "${a(p, "kimlik")}" öğretim sözleşmesini tamamlamıyor: ${yc(p, "tr")}. Her Beceri kartı hedefini, tetikleyicisini, uygulama adımlarını ve kabul kanıtını birlikte taşır.`,
    oneri: (p) => `Eksik bağı ekle. Örnek: \`Beceri( kod: ${a(p, "kimlik")}, uygular: <hedef kodu>, neZaman: "hangi durumda tetiklenir", örnek: "nasıl uygulanır", kabul: "hangi kanıtla doğrulanır" )\` yaz.`,
  },
  "başvuru-sicil-drifti": {
    mesaj: (p) => `"${a(p, "dosya")}" başvuru yüzü kanonik sicilden ayrışıyor: ${yc(p, "tr")}. Başvuru satırları ilgili sicillerden eksiksiz ve deterministik olarak üretilir.`,
    oneri: () => `Elle tutulan ikiz tabloyu üretime devret. Örnek: tabloyu \`<!-- SARMAL:BAŞVURU -->\` ve \`<!-- /SARMAL:BAŞVURU -->\` işaretleri arasına al, içeriği üreticiye yazdır.`,
  },
  "öğretim-etki-eksik": {
    mesaj: (p) => `"${a(p, "kimlik")}" kanonik yeniliği öğretim etkisini işlememiş: ${yc(p, "tr")}. Her yenilik aynı değişiklikte ajan bağlamına, öğretim yüzlerine ve hedeflediği Beceri kartlarına bağlanır.`,
    oneri: (p) => `Etki bağını aynı değişiklikte kur. Örnek: \`Adım( kod: ${a(p, "kimlik")} ) { etkiler: [ <öğretim yüzü kodu>, <beceri kodu> ] }\` yaz; etkilenmeyen yüz varsa gerekçesini \`etkisiz: "neden"\` alanıyla beyan et.`,
  },
  "önceliksiz-adım": {
    mesaj: (p) => `${a(p, "kapsayıcı")} kapsayıcısında ${a(p, "sayı")} açık Adım öncelik beyanı taşımıyor: ${a(p, "örnek")}. Beyansız açık Adımın sıralamadaki yeri okunamaz.`,
    oneri: () => `Her açık Adıma bir kademe yaz. Örnek: \`Adım( kod: ADM-X, durum: beklemede, öncelik: p2 )\` — kademe seçimi insan hükmüdür ve motor onu önermez; yalnız beyanın yokluğunu görür.`,
  },
  "ateşlemiş-hatırlatıcı": {
    mesaj: (p) => `"${a(p, "kimlik")}" hatırlatıcısının beklediği "${a(p, "hedef")}" Adımı tamamlandı; hatırlatıcı hâlâ ${a(p, "durum")} durumunda, yani ateşlemiş ve kapatılmayı bekliyor.`,
    oneri: (p) => `Hatırlatıcıyı kapat ya da yeni hedefine bağla. Örnek: iş gerçekten bittiyse \`Hatırlatıcı( kod: ${a(p, "kimlik")}, durum: tamamlandı )\` yaz; iş sürüyorsa \`hatırlat:\` kenarını devam eden Adıma taşı.`,
  },
  "öğretim-bayat": {
    mesaj: (p) => `"${a(p, "dosya")}" öğretim çıktısı güncel sayılamaz: ${yc(p, "tr")}. Çıktı, üretildiği kaynağın kimliğini ve girdi mührünü izlemek zorundadır.`,
    oneri: () => `Çıktıyı yeniden üret ve mührü tazele. Örnek: dosyanın başına \`<!-- üretilmiştir: <kaynak>.sar · mühür: <özet> -->\` satırını yaz ve kaynak değişince üreticiyi yeniden koştur.`,
  },
  "üretilmiş-öğretim-değiştirilmiş": {
    mesaj: (p) => `"${a(p, "dosya")}" üretilmiş öğretim metni izinli üretim bölgesinin dışında elle değiştirilmiş: ${yc(p, "tr")}. Kalıcı içerik değişikliği kanonik kaynağa yapılır.`,
    oneri: () => `Değişikliği kaynağa taşı ve çıktıyı yeniden üret. Örnek: elle yazılan cümleyi kaynak düğüme \`ne: "<cümle>"\` olarak al, üretilecek bölgeyi \`<!-- SARMAL:BÖLGE -->\` ile \`<!-- /SARMAL:BÖLGE -->\` arasına kapat ve üreticiyi yeniden koştur.`,
  },
  "kanıtsız-beceri-terfisi": {
    mesaj: (p) => `"${a(p, "kimlik")}" öğrenimi kanıtsız terfi etmiş: ${yc(p, "tr")}. Bir ders ancak hedef davranış üzerinde yinelenebilir kanıt sağlandıktan sonra Beceriye yükselir.`,
    oneri: (p) => `Terfiyi kanıta bağla. Örnek: \`Bellek( kod: ${a(p, "kimlik")}, terfi: tamamlandı, doğrulama: <sınama kodu> )\` yaz ve terfi eden Beceriyi \`uygular: <hedef kodu>\` ile bağla.`,
  },

  // ── Orkestrasyon ve ilişki sınıfları ──────────────────────────────────────
  "ilişki-sınıfı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümündeki \`${a(p, "kenar")}\` kenarı yanlış ilişki sınıfında kullanılmış: ${yc(p, "tr")}. Mimari görünürlük, Adım sırası ve üretim kökeni birbirinin anlamını üstlenemez.`,
    oneri: () => `Kenarı ilanlı sınıfına taşı. Örnek: kapsama ilişkisi için düğümü ebeveynin gövdesine al, yürütme sırası için \`bağımlı: [ <Adım kodu> ]\`, üretim kökeni için \`üretir: [ Meyve( … ) ]\` yaz.`,
  },
  "mimari-bağı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümünün mimari kapsama bağı kademe sözleşmesini bozuyor: ${yc(p, "tr")}. Mimari görünürlük yalnız ardışık gövde, dal, modül ve iş kademeleri arasında kurulur.`,
    oneri: () => `Kademeyi atlamadan sar. Örnek: \`Blok( … ) { Katman( … ) { AltKatman( … ) { Adım( … ) } } }\` sırasını kur; eş kademeler arasında kapsama bağı yazma.`,
  },
  "yürütme-kenarı-sözleşmesi": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümündeki \`${a(p, "kenar")}\` kenarı yürütme sözleşmesini bozuyor: ${yc(p, "tr")}. Yürütme kenarları yalnız Adım kaynakları ile Adım hedefleri arasında tek yönlü, döngüsüz graf kurar.`,
    oneri: () => `Kenarı Adımdan Adıma kur ve ters yazımı tekrarlama. Örnek: \`Adım( kod: ADM-ARDIL, bağımlı: [ ADM-ONCUL ] )\` yeterlidir; aynı çifti ayrıca \`besler\` ile yazma.`,
  },
  "üretim-kökeni-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümündeki \`üretir\` kenarı üretim kökeni sözleşmesini bozuyor: ${yc(p, "tr")}. Bu kenar yalnız bir Adımdan bir Meyveye yönelir ve yürütme sırası kurmaz.`,
    oneri: (p) => `Kenarı Adımdan Meyveye kur. Örnek: \`Adım( kod: ${a(p, "kimlik")} ) { üretir: [ Meyve( kod: MYV-KAYNAK, tür: Kod, dosya: "src/<dosya>" ) ] }\` yaz; sıra gerekiyorsa ayrıca \`bağımlı:\` kenarı ekle.`,
  },
  "kullanır-kenarı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümündeki \`${p.kenar ? a(p, "kenar") : "kullanır"}\` kenarı izinli çift dışında: ${yc(p, "tr")}. Zemin iki tip-saf kenarla yazılır: \`kullanır\` Projeyi ortak kimlik köküne ya da Katmanı tek bir somut Teknolojiye, \`takım\` ise Katmanı onu yürüten bir ya da birden çok Takıma bağlar; iki kenar birbirinin yerine geçmez.`,
    oneri: () => `Kenarı izinli çifte indir. Örnek: \`Katman( kod: KAT-ONYUZ, takım: TAKIM-ONYUZ, kullanır: TEK-FLUTTER )\` ya da \`Proje( kod: PRJ-ANA, kullanır: KMK-ORTAK )\` yaz; başka bir bağ için kendi kenar adını kullan.`,
  },
  "deterministik-sıra-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümü yürütme sırasını Adım grafının dışından türetiyor: ${yc(p, "tr")}. Sıra yalnız Adımlar arasındaki yürütme kenarlarından, kararlı topolojik sıralamayla çıkar.`,
    oneri: () => `Sırayı Adım kenarlarıyla yaz. Örnek: kapsayıcıdaki \`bağımlı:\` alanını kaldır, sırayı \`Adım( kod: ADM-ARDIL, bağımlı: [ ADM-ONCUL ] )\` biçiminde Adımın kendisine taşı.`,
  },
  "seçilemez-adım-yürütümü": {
    mesaj: (p) => `Adım "${a(p, "kimlik")}" seçilebilir değilken yürütülmüş görünüyor: ${yc(p, "tr")}. Yalnız açık durumdaki ve bütün öncülleri tamamlanmış işler seçilebilir.`,
    oneri: () => `Önce öncülü kapat, sonra bu Adımı başlat. Örnek: öncül Adımı \`durum: tamamlandı\` yap ya da bu Adımı \`durum: beklemede\` konumuna geri al.`,
  },
  "döngü-sonlanması-eksik": {
    mesaj: (p) => `Döngü "${a(p, "kimlik")}" sonlanma güvencesini taşımıyor: ${yc(p, "tr")}. Her Döngü en az bir çözülebilir işletim hedefi ve en az bir sonlanma koşulu ilan eder.`,
    oneri: (p) => `Hedefi ve sonlanmayı birlikte yaz. Örnek: \`Döngü( kod: ${a(p, "kimlik")}, tetik: koşul, koşar: <hedef kodu>, durunca: "kapı temiz", turLimiti: 5 )\` biçiminde tamamla.`,
  },
  "kapı-kabul-kanıtı-eksik": {
    mesaj: (p) => `Kapı "${a(p, "kimlik")}" kabul kanıtı olmadan geçilmiş görünüyor: ${yc(p, "tr")}. Bir kapı yalnız ilanlı kabul ölçütlerinin tamamını karşılayan, çözülebilir ve doğrulanmış kanıtla geçilir.`,
    oneri: (p) => `Kabul ölçütünü ve kanıtını birlikte yaz. Örnek: \`Kapı( kod: ${a(p, "kimlik")}, kabul: [ "sıfır hata ve sıfır uyarı" ], kanıt: <sınama kodu> )\` yaz.`,
  },
  "çapraz-proje-ad-alanı": {
    mesaj: (p) => `"${a(p, "kimlik")}" düğümündeki \`${a(p, "kenar")}\` kenarı başka bir Projedeki "${a(p, "hedef")}" hedefine niteliksiz yöneliyor. Niteliksiz kimlik yalnız kendi Projesi içinde çözülür; tesadüfî küresel eşleşme geçerli bağ sayılmaz.`,
    oneri: (p) => `Hedefi açık Proje ad-alanıyla yaz. Örnek: \`${a(p, "kenar")}: ${a(p, "onerilen", "PRJ-DIGER::" + a(p, "hedef"))}\` biçiminde nitele.`,
  },
  "auth-omurgası-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" kimlik omurgası sözleşmesini bozuyor: ${yc(p, "tr")}. Kimlik sağlayıcıları yalnız bir kimlik kökünün altında yaşar ve ortak kimlik kullanımı Proje kimliklerini birleştirmez.`,
    oneri: () => `Sağlayıcıyı kökün altına al. Örnek: \`KimlikKökü( kod: KMK-ORTAK ) { KimlikSağlayıcısı( kod: KMS-GOOGLE, tür: google ) }\` yerleşimini kur, Projeyi \`kullanır: KMK-ORTAK\` ile bağla.`,
  },
  "founder-ortak-auth-eksik": {
    mesaj: (p) => `Kurucu Projesi "${a(p, "kimlik")}" çalışma alanının ortak kimlik kökünü göstermiyor: ${yc(p, "tr")}. Bu bağ isteğe bağlı bırakılamaz ve yerel bir kökle ikame edilemez.`,
    oneri: (p) => `Ortak kökü zorunlu bağla. Örnek: \`Proje( kod: ${a(p, "kimlik")}, rejim: katı, kullanır: KMK-ORTAK )\` yaz; çalışma alanında tam olarak bir ortak kök bulunmalıdır.`,
  },
  "şef-akışı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" işinde orkestrasyon akışı bozulmuş: ${yc(p, "tr")}. Yürütme yalnız seçilebilir işten bağlam kurar ve durumu yalnız doğrulanmış kabul kanıtına göre değiştirir.`,
    oneri: () => `Durum değişikliğini kanıta bağla. Örnek: koşum kaydını \`koşu: Koşum( karar: VERIFIED, kanıt: <sınama kodu> )\` biçiminde yaz, ancak ondan sonra \`durum: tamamlandı\` yap.`,
  },
  "üretici-denetçi-çakışması": {
    mesaj: (p) => `"${a(p, "kimlik")}" teslimi için üretici ve denetçi rolleri ayrılmamış: ${yc(p, "tr")}. Aynı teslimi üreten oturum kendi işine kabul hükmü veremez.`,
    oneri: () => `Denetimi ayrı bir oturuma ver. Örnek: \`Adım( kod: <KOD>, üretici: <üretici etmen kodu>, denetçi: <başka etmen kodu> )\` yaz; iki alan aynı kimliği taşıyamaz.`,
  },
  "oturum-adım-sınırı": {
    mesaj: (p) => `"${a(p, "kimlik")}" oturumu birden çok işi birlikte yürütüyor: ${yc(p, "tr")}. Bir oturum tam olarak bir işi yürütür ve o işin kabul, teslim, kanıt ve durum kapanışı tamamlanmadan başkasına geçmez.`,
    oneri: () => `İşi ayrı ve sıralı oturumlara böl. Örnek: \`Koşum( kod: <KOD>, adım: <tek Adım kodu> )\` yaz; ikinci iş için ayrı bir koşum kaydı aç.`,
  },

  // ── Strateji, göç ve sınırlar ─────────────────────────────────────────────
  "unutma-kapısı-ihlali": {
    mesaj: (p) => `"${a(p, "dosya")}" kanonik kaynağı geçmiş bir kimliğe atıf taşıyor: "${a(p, "atif")}". Geçmiş kimlikler kanonik dosyaya açıklama ya da izlenebilirlik gerekçesiyle dahi geri sokulamaz.`,
    oneri: () => `Atfı kaldır ve dayanağı yeni madde grafında kur. Örnek: \`dayanak: <eski kimlik>\` satırını \`dayanak: STR-1\` gibi yürürlükteki bir madde koduyla değiştir; kimliği yorum içinde de saklama.`,
  },
  "kanon-kodu-uyumsuz": {
    mesaj: (p) => `"${a(p, "kod")}" maddesinin dayanak bağı tek kod grafına katılmıyor: ${yc(p, "tr")}. Sıfırıncı madde dışındaki her dayanak çözülebilir olmalı ve kendi bölümünün kökine ulaşan döngüsüz bir zincire katılmalıdır.`,
    oneri: (p) => `Dayanağı çözülebilir bir üst maddeye bağla. Örnek: \`Kural <ad>( kod: ${a(p, "kod")}, dayanak: ${a(p, "onerilen", "<üst madde kodu>")} )\` yaz.`,
  },
  "göç-sırası-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" göç aşaması, zorunlu öncülünün temiz kapısı kapanmadan başlamış: ${yc(p, "tr")}. Göç aşamaları sırasını eksiksiz izler, atlanamaz ve tersine çevrilemez.`,
    oneri: () => `Eksik aşamaya dön ve kapısını kapat. Örnek: öncül Adımı \`durum: tamamlandı\` yapıp koşu kaydını yaz, ancak sonra ardıl aşamayı \`durum: geliştirmede\` yap.`,
  },
  "göç-kapısı-eksik": {
    mesaj: (p) => `"${a(p, "kimlik")}" göç aşaması eksik kapanış kaydıyla kapatılıyor: ${yc(p, "tr")}. Bir aşama kapsam envanteri, doğrulama sonucu, sahipli borç kaydı ve devredilen etki kümesi birlikte yazılmadan kapanamaz.`,
    oneri: (p) => `Kapanış kaydını dört parçasıyla yaz. Örnek: \`Adım( kod: ${a(p, "kimlik")} ) { koşu: "kapsam envanteri tamdır; doğrulama sıfır hata ve sıfır uyarı verdi; kalan borç sahibiyle kayıtlıdır; devredilen etki kümesi açıktır." }\` biçiminde tamamla.`,
  },
  "açık-gizli-sınır-ihlali": {
    mesaj: (p) => `"${a(p, "dosya")}" açık çekirdek dosyası gizli ürün tarafına zorunlu bağ kuruyor: ${yc(p, "tr")}. Açık dil ve motor, gizli orkestrasyon ürününden bağımsız olarak kullanılabilir ve sınanabilir kalmalıdır.`,
    oneri: () => `Bağı ilanlı bir sözleşme sınırına taşı. Örnek: doğrudan yol yerine açık tarafta \`Sözleşme( kod: SZL-SINIR, ne: "<hangi yetenek>", alanlar: { … } )\` ilan et; gizli ürün bu sözleşmeyi kendi tarafında uygulasın ve açık çekirdek gizli ağaca hiç bakmasın.`,
  },
  "çekirdek-bağımlılık-drifti": {
    mesaj: (p) => `"${a(p, "dosya")}" bağımlılık sadeliğinden ayrılıyor: ${yc(p, "tr")}. Açık çekirdek yalnız temel işlev için zorunlu, ilanlı ve ikame edilebilir bağımlılıkları taşır.`,
    oneri: () => `Bağımlılığı ilan et ya da kaldır. Örnek: gerçekten zorunluysa paket bildiriminde \`"dependencies": { "<paket>": "^<sürüm>" }\` girdisini gerekçesiyle bırak; değilse girdiyi sil ve kullanımı çekirdek dışına taşı.`,
  },
  "yürütücü-bağımlılığı": {
    mesaj: (p) => `"${a(p, "kimlik")}" hükmü belirli bir dış yürütücüye bağlanıyor: "${a(p, "iz")}". Kanonik hüküm, öğretim ve orkestrasyon sözleşmesi yürütücü kimliğinden bağımsız anlaşılabilir olmalıdır.`,
    oneri: () => `Sözleşmeyi yetenekten bağımsız yaz. Örnek: yürütücü adı yerine \`gereken yetenek: "uzun bağlamda yapısal çıkarım"\` gibi bir koşul yaz; kabul ölçütünü çıktıya bağla, araca değil.`,
  },
  "etki-yayın-kapısı-eksik": {
    mesaj: (p) => `"${a(p, "kimlik")}" değişikliği yayın kapısı kapanmadan yürürlüğe alınıyor: ${yc(p, "tr")}. Her kanonik değişiklik, geçişli etki kümesi doğrulanıp kapı tam yeşil olmadan yürürlük başlatamaz.`,
    oneri: (p) => `Etki kümesini ve kapı sonucunu kayda geçir. Örnek: \`Adım( kod: ${a(p, "kimlik")} ) { koşu: "geçişli etki kümesi çıkarıldı ve doğrulandı; kapı sıfır hata ve sıfır uyarı verdi." }\` yaz.`,
  },
  "ölü-iz": {
    mesaj: (p) => `"${a(p, "iz")}" artık kanonik anlam taşımıyor fakat etkin kapsamda duruyor (${p.dugum == null ? a(p, "yer") : `${a(p, "dugum")} düğümünün "${a(p, "kenar")}" kenarı`}). Ölü izin korunması, yürürlükten kalkmış seçeneği canlıymış gibi gösterir.`,
    oneri: () => `İzi sahipli biçimde emekliye ayır. Örnek: kaydı kaldır ya da \`emekli: "hangi hükümle ve ne zaman kalktı"\` alanıyla gerekçesini beyan et.`,
  },

  // ── Tip sistemi ───────────────────────────────────────────────────────────
  "tip-evreni-eksik": {
    mesaj: (p) => `Kanonik tip evreninde eksik kayıt var: ${yc(p, "tr")}. Hiçbir düğüm tipi yeni omurga dışında bırakılamaz, yeniden adlandırılamaz ya da sessizce emekli edilemez.`,
    oneri: (p) => `Eksik kaydı tip kanonuna geri koy. Örnek: sınıflama kaydına \`{ "ad": "${a(p, "tip")}", "aile": "<aile>", "ne": "<tek cümlelik tarif>" }\` girdisini ekle.`,
  },
  "omurga-tipi-eksik": {
    mesaj: (p) => `Yeni omurga tipi "${a(p, "tip")}" kanonik kayıtta eksik: ${yc(p, "tr")}. Bu roller genel ürün ya da servis tipleriyle ikame edilemez.`,
    oneri: (p) => `Tipi ailesi, şeması ve sarma kaydıyla birlikte ilan et. Örnek: sınıflama kaydına \`{ "ad": "${a(p, "tip")}", "aile": "<aile>", "ne": "<tek cümlelik tarif>" }\` girdisini, \`"semalar": { "${a(p, "tip")}": { "zorunlu": [ "kod" ] } }\` şemasını ve \`"izinliSarma": { "<ebeveyn>": [ "${a(p, "tip")}" ] }\` satırını birlikte yaz.`,
  },
  "şema-tanımı-eksik": {
    mesaj: (p) => `"${a(p, "tip")}" tipinin yapısal sözleşmesi makine-okur biçimde beyan edilmemiş: ${yc(p, "tr")}. Düğüm doğrulaması yalnız kanonik şemadan türetilir.`,
    oneri: (p) => `Şemayı kanona yaz. Örnek: sınıflama kaydına \`"${a(p, "tip")}": { "zorunlu": [ "kod" ], "opsiyonel": [ "ne" ] }\` girdisini ekle.`,
  },
  "şema-dışı-alan": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) düğümünde "${a(p, "alan")}" alanı kullanılıyor, oysa bu alan tipin kanonik şemasında ve ortak alan sözlüğünde yok. Şema dışındaki alan veri olarak durabilir ama doğrulanmış sayılmaz.`,
    oneri: (p) => p["yakinAlan"]
      ? `Bunu mu demek istedin: \`${a(p, "yakinAlan")}\`? Alanın adını düzelt. Örnek: \`${a(p, "yakinAlan")}: …\`.`
      : `Satırı kaldır ya da yazıyı tipin bir alanına taşı. Örnek: \`${a(p, "yer", "ne")}: "…"\`. Tipin bütün alanlarını \`siniflama\` aracı listeler.`,
  },
  "örtü-ihlali": {
    mesaj: (p) => `Çalışma alanı örtüsü taban kanonu değiştiriyor: ${yc(p, "tr")}. Örtü yalnız izin verilen kümelere birleşim yoluyla değer ekler, taban değerlerini koruyamadığı yerde geçersizdir.`,
    oneri: (p) => `Örtüde yalnız yeni değer ekle; taban değerleri yineleme, silme ve şema gövdesini yeniden yazma. Örnek: \`${a(p, "örnek", OVERLAY_EXAMPLE.tr)}\`.`,
  },

  // ── Yönetişim ve rejim ────────────────────────────────────────────────────
  "rejim-beyanı-eksik": {
    mesaj: (p) => `Proje "${a(p, "kimlik")}" zorlama rejimini beyan etmiyor${yc(p, "tr", "")}. Rejim tam bir kez ve yalnız katı ya da esnek değeriyle yazılır; hiçbir motor, yüzey ya da koşum sessiz varsayım üretemez.`,
    oneri: (p) => `Beyanı Proje bildirimine ekle. Örnek: \`Proje( kod: ${a(p, "kimlik")}, rejim: katı )\` — küçük ya da deneysel bir iş yürütüyorsan \`rejim: esnek\` yaz.`,
  },
  "katı-rejim-altkatman-eksik": {
    mesaj: (p) => `Katman "${a(p, "kimlik")}" katı rejimde doğrudan Adım taşıyor. Katı rejimde her Katman ile Adım arasındaki yol en az bir departman kademesinden geçer.`,
    oneri: (p) => `Araya departman kademesi koy. Örnek: \`Katman( kod: ${a(p, "kimlik")} ) { AltKatman( kod: ALT-KODLAMA, ad: "Kodlama", departman: kodlama ) { Adım( kod: <ADIM> ) } }\` yerleşimini kur.`,
  },
  "rejim-geçiş-uyumsuzluğu": {
    mesaj: (p) => `Proje "${a(p, "kimlik")}" rejimini "${a(p, "rejim")}" olarak beyan ediyor ama yapı bu rejimi sağlamıyor (${yc(p, "tr")}). Motor mevcut yapıyı kendiliğinden sarmaz, taşımaz ya da silmez.`,
    oneri: () => `Aykırı düğümleri elle düzelt ya da rejimi geri al. Örnek: eksik departman kademelerini \`AltKatman( kod: ALT-KODLAMA, ad: "Kodlama", departman: kodlama )\` ile ekle; hazır değilsen \`rejim: esnek\` yazıp geçişi sonraya bırak.`,
  },
  "hüküm-türü-uyumsuz": {
    mesaj: (p) => `"${a(p, "kimlik")}" hükmünün rolü seçilen yasa tipiyle uyuşmuyor: ${yc(p, "tr")}. Niyet, zorlama, üst sınır, işletim ve dış yükümlülük rolleri birbirinin otoritesini üstlenemez.`,
    oneri: () => `Hükmü rolüne uygun tipe taşı. Örnek: makinenin zorlayacağı koşulu \`Kural <ad>( kod: <KOD>, katman: yapısal, koşul: <ifade> )\` olarak yaz; yalnız yön kilitleyen hükmü \`Karar( kod: <KOD>, durum: kilitli, karar: "…" )\` olarak bırak.`,
  },
  "kural-sözleşmesi-eksik": {
    mesaj: (p) => `Kural "${a(p, "kimlik")}" otorite, katman ve çözülebilir kapsam üçlüsünü taşımıyor: ${yc(p, "tr")}. Bu üçlü eksikken kuralın kimin üstünde olduğu, kimin zorlayacağı ve nereye uygulanacağı bilinemez.`,
    oneri: (p) => `Üçlüyü tamamla. Örnek: \`Kural <ad>( kod: ${a(p, "kimlik")}, otorite: anayasa, katman: yapısal, kapsam: Adım, koşul: <ifade> )\` biçiminde yaz.`,
  },
  "tanı-sözleşmesi-uyumsuz": {
    mesaj: (p) => `"${a(p, "kod", "adsız tanı")}" tanısı sözleşmesini tamamlamıyor: ${yc(p, "tr")}. Her tanı düzey, tekil kod, eyleme dönük mesaj, kaynak konumu ve uygulanabilir düzeltme önerisi taşır ve kodu kanonik sicilde bulunur.`,
    oneri: () => `Eksik alanı doldur ve kodu sicile kaydet. Örnek: tanıyı \`{ duzey: "hata", kod: "<kimlik>", mesaj: "<ne bulundu ve neden sorun>", satir: <satır>, sutun: <sütun>, oneri: "<nasıl düzeltilir>" }\` biçiminde tamamla.`,
  },
  "tanı-kapsamı-karışması": {
    mesaj: (p) => `"${a(p, "kod")}" tanısı yanlış kapıda çalıştırıldı: ${yc(p, "tr")}. Tek-dosya kapısı ile Proje kapısı birbirinin kapsamını taklit edemez ve tek-dosya temizliği Proje temizliği diye sunulamaz.`,
    oneri: (p) => `Tanıyı kendi kapısına taşı. Örnek: sicil kaydını \`{ kod: "${a(p, "kod")}", kapsam: "tek-dosya", uretici: "dogrulayici.ts" }\` olarak okuyup üretimi o üreticiye al; bütün Proje indeksini ya da diski gerektiren bulguyu Proje kapısında bırak.`,
  },
  "proje-tanı-kimliği-uyumsuz": {
    mesaj: (p) => `Tanı kümesinin kimliği Proje kodundan türemiyor: ${yc(p, "tr")}. Bulgu grupları, graf ve karne kimliği fiziksel dizin yolundan değil, tekil Proje kodundan doğar.`,
    oneri: () => `Kimliği Proje koduna bağla. Örnek: çalışma alanındaki her üretken ağacı \`Proje( kod: PRJ-<AD> )\` altına al; aynı dizindeki ayrı Projelerin bulguları birleşmemelidir.`,
  },
  "tanı-terfi-kapısı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" hükmünün tanı düzeyi kapısız yükseltilmiş: ${yc(p, "tr")}. Yeni bir hüküm önce gözlem düzeyinde izlenir, bulguları temizlendikçe yükselir ve düzey atlanamaz.`,
    oneri: (p) => `Düzeyi bir kademe geri al ve terfiyi kanıta bağla. Örnek: \`Kural <ad>( kod: ${a(p, "kimlik")}, düzey: bilgi )\` ile başlat; bulgular sıfırlanınca \`düzey: uyarı\`, kabul kaydı alınınca \`düzey: hata\` yaz.`,
  },
  "sahte-tam-yeşil": {
    mesaj: (p) => `Tam yeşil ilanı geçerli değil: ${yc(p, "tr")}. Bir kapı yalnız kapsamındaki hata ve uyarı sayısı sıfırken tam yeşildir; atlanan denetim ya da yalnız tek-dosya temizliği tam yeşil sayılamaz.`,
    oneri: () => `Kalan bulguları kapat ya da iddiayı düzelt. Örnek: kapanış kaydını \`koşu: "kapı sıfır hata ve sıfır uyarı verdi; atlanan denetim yoktur; <n> bilgi kaydı görünür kalmaktadır."\` biçiminde yaz; bilgi kayıtları sonucu bozmaz, atlanan kapı bozar.`,
  },
  "terfi-kanıtı-eksik": {
    mesaj: (p) => `"${a(p, "kimlik")}" hükmünün düzeyi eksik kanıtla yükseltilmiş: ${yc(p, "tr")}. Terfi ancak çalışan uygulama bağı, tekrar üretilebilir doğrulama ve yetkili açık kabul kaydı birlikte bulunduğunda yapılır.`,
    oneri: (p) => `Üç kanıtı da bağla. Örnek: \`Kural <ad>( kod: ${a(p, "kimlik")}, uygulama: <tanı kodu>, doğrulama: <sınama kodu>, kabul: <onay kodu> )\` yaz.`,
  },

  // ── Yüzeyler ve prizma ────────────────────────────────────────────────────
  "prizma-kaynak-ayrışması": {
    mesaj: (p) => `"${a(p, "dosya")}" türetilmiş yüzü tek nötr ağaçtan ayrışıyor: ${yc(p, "tr")}. Hiçbir yüz kaynağı yeniden yorumlayamaz, alan ekleyemez ya da çocuk sırasını değiştiremez.`,
    oneri: (p) => `Yüzü ortak ağaçtan üret ve künyesini yaz. Örnek: çıktının başına \`<!-- üretilmiştir: ${a(p, "dosya", "<kaynak>.sar")} · yüz: json -->\` satırını koy, yüzeye özgü dönüşümü kaldır; alan eklemek gerekiyorsa alanı kaynak düğüme \`<alan>: <değer>\` olarak yaz.`,
  },
  "eş-yetkili-yüz-ikizi": {
    mesaj: (p) => `"${a(p, "dosya")}" elle yazılan bir yüz dosyası, kanonik kaynağın eş-yetkili ikizi gibi kullanılıyor (${yc(p, "tr")}). Türetilmiş yüz yalnız yeniden üretilebilir çıktıdır.`,
    oneri: () => `Dosyayı ya üretime bağla ya insan yüzüne indir. Örnek: başına \`<!-- üretilmiştir: <kaynak>.sar -->\` satırını koyup üreticiye devret, ya da normatif cümleleri kaldırıp yalnız karşılama ve yönlendirme bırak.`,
  },
  "yüz-idempotans-drifti": {
    mesaj: (p) => `"${a(p, "dosya")}" yüzü aynı kaynak ve aynı seçeneklerle farklı sonuç veriyor: ${yc(p, "tr")}. Üretici yalnız kendisine ayrılmış bölgeyi yenileyebilir.`,
    oneri: () => `Üretim bölgesini işaretle ve dışına dokunma. Örnek: üretilecek alanı \`<!-- SARMAL:BÖLGE -->\` ve \`<!-- /SARMAL:BÖLGE -->\` arasına al; elle korunan bölümleri bu işaretlerin dışında bırak.`,
  },
  "geliştirme-yüzü-drifti": {
    mesaj: (p) => `Geliştirme yüzü kanonik anlamdan ayrışıyor: ${yc(p, "tr")}. Geliştirme yüzleri aynı kimlikleri, metinleri ve tanı nesnelerini paylaşır; sunum katmanı yorumlama ve zorlama yapamaz.`,
    oneri: () => `Anlamı çekirdekte tut, yüzeyde yalnız taşı. Örnek: yüzeydeki yerel metni silip \`const tani = cekirdek.dogrula(program, snf); yuzeyeBas({ kod: tani.kod, duzey: tani.duzey, mesaj: tani.mesaj, oneri: tani.oneri })\` biçiminde çekirdeğin ürettiği nesneyi olduğu gibi bas.`,
  },
  "tanı-yüzü-uyumsuz": {
    mesaj: (p) => `"${a(p, "kod")}" tanısı yüzler arasında bozuluyor: ${yc(p, "tr")}. Aynı ihlal her yüzde aynı kod, düzey, mesaj özü, konum ve düzeltme yönlendirmesiyle görünür.`,
    oneri: () => `Tanıyı tek nesne olarak taşı; yüzey kendi cümlesini kurmasın. Örnek: her yüzeyde \`{ duzey: tani.duzey, kod: tani.kod, mesaj: tani.mesaj, satir: tani.satir, sutun: tani.sutun, oneri: tani.oneri }\` alanlarını olduğu gibi bas ve düzeyi yerel olarak yeniden derecelendirme.`,
  },
  "tanı-yüzeyi-karışması": {
    mesaj: (p) => `"${a(p, "kod")}" tanısı doğasına uymayan bir sunum yüzeyinde gösteriliyor: "${a(p, "atanan")}" yüzeyine yönlendirilmiş, oysa "${a(p, "beklenen")}" yüzeyine aittir. Düzeltilecek sapma, bilinçli ileri-bağlam ve salt bilgilendirme tek panelde yığılınca "düzelt / hatırla / bil" ayrımı silinir.`,
    oneri: (p) => `Tanıyı doğasının yüzeyine yönlendir; kimliğini ve düzeyini değiştirme. Örnek: yönlendirme kaydını \`{ kod: "${a(p, "kod")}", yüzey: "${a(p, "beklenen")}" }\` olarak yaz — hata ve uyarı düzeyli drift Problems'a, açık Hatırlatıcı düğümleri Hatırlatıcılar'a, bilgi düzeyli ölçüm ve durum işaretleri Bildirimler'e gider.`,
  },
  "yüzey-sözleşmesi-eksik": {
    mesaj: (p) => `Yüzey "${a(p, "kimlik")}" tamamlanmış ürün sözleşmesini taşımıyor: ${yc(p, "tr")}. Her yüzey kararlı kimliğini, üretim kökenini, görünürlük durumunu, tema rolünü ve erişilebilirlik koşulunu birlikte taşır.`,
    oneri: (p) => `Eksik sözleşmeyi tamamla. Örnek: \`Ekran( kod: ${a(p, "kimlik")}, görünürlük: açık, tema: TEM-ANA, referans: <üreten Adım kodu>, erişilebilirlik: "ekran okuyucu etiketi" )\` yaz.`,
  },
  "palet-yüz-drifti": {
    mesaj: (p) => `"${a(p, "rol")}" tema rolü kanonik paletten türemiyor: ${yc(p, "tr")}. Bütün görüntü yüzleri gerçek değerleri aynı üretilmiş paletten alır ve yerel palet kopyası kuramaz.`,
    oneri: (p) => `Rolü tek palete bağla. Örnek: yüzey düğümünde yalnız \`renk: ${a(p, "rol", "birincil")}\` yaz, değeri Tema düğümünün \`dosya:\` beyanındaki teknoloji temasına taşı.`,
  },
  "görünürlük-sözleşmesi-eksik": {
    mesaj: (p) => `Yüzey "${a(p, "kimlik")}" görünürlük sözleşmesini taşımıyor: ${yc(p, "tr")}. Her yüzey görünürlüğünü tam bir kez beyan eder ve gizli yüzey makinece çözülebilen bir açılma koşulu taşır.`,
    oneri: (p) => `Beyanı tamamla. Örnek: \`${a(p, "ad", "Ekran")}( kod: ${a(p, "kimlik")}, görünürlük: açık )\` yaz; gizli tutacaksan \`görünürlük: gizli, açılmaKoşulu: <çözülebilir koşul>\` biçiminde koşulu da yaz.`,
  },
};

/**
 * İngilizce tanı hanesi. Türkçe kurucular yukarıdaki kanonik katalogda bayt
 * değiştirmeden kalır; bu paralel hane aynı kimlikleri ikinci dilde taşır.
 * Önerilerdeki yapıştırılabilir `.sar` örnekleri bilinçli olarak Türkçedir:
 * kaynak dili Türkçe kaldığı için örnek kodu çevirmek geçersiz kaynak üretirdi.
 */
export const TANI_METINLERI_EN: Readonly<Record<string, TaniMetni>> = {
  "altkatman-tekilliği-ihlali": {
    mesaj: (p) => (a(p, "kusur") === "ad"
      ? `Katman "${a(p, "katman")}" has two AltKatman nodes with the name "${a(p, "deger")}"; the first is "${a(p, "onceki")}". The roadmap would show two rows that look the same.`
      : `Katman "${a(p, "katman")}" has two AltKatman nodes for the department "${a(p, "deger")}"; the first is "${a(p, "onceki")}". One department per Katman keeps it clear who accepts the work.`),
    oneri: (p) => (a(p, "kusur") === "ad"
      ? `Give this AltKatman its own name, or merge the two when they carry the same work. Example: move the work into \`AltKatman( kod: ${a(p, "onceki")}, … )\`.`
      : `Move the Adım nodes into the first one and remove this one. Example: \`AltKatman( kod: ${a(p, "onceki")}, departman: ${a(p, "deger")} ) { … }\`. To separate topics, use separate Adım nodes.`),
  },
  // ── Season ritual (ORK-8) ─────────────────────────────────────────────────
  "mevsim-vadesi-geçti": {
    mesaj: (p) => `Faz "${a(p, "kimlik")}" passed its target date (${a(p, "vade")}), but ${openSteps(s(p, "açık"))} in ${count(s(p, "gövde"), "Blok", "Blok nodes")}.`,
    oneri: () => `Finish the work, move the date, or move the open Blok with its body into the current Faz. Drop work that will not be done and write down why. Example: \`Faz( kod: FAZ-<current> ) { Blok( kod: BLK-… ) { … } }\`.`,
  },
  "mevsim-mührü-çelişkili": {
    mesaj: (p) => `Faz "${a(p, "kimlik")}" says in its text that it ${a(p, "iddia") === "mühür" ? "is closed" : "has handed its open work over"}, but ${openSteps(s(p, "açık"))} in ${count(s(p, "gövde"), "Blok", "Blok nodes")}.`,
    oneri: () => `Move the open Blok with its body into the current Faz, or remove the sentence when the Faz is not closed yet. Example: \`Faz( kod: FAZ-<current> ) { Blok( kod: BLK-… ) { … } }\`.`,
  },
  // ── File seals (MIM-3.4 · KPS-MHR-A01) ───────────────────────────────────
  "dosya-mührü": {
    mesaj: (p) => {
      const folder = a(p, "yer") === "klasör", what = `The ${folder ? "folder" : "file"} "${a(p, "yol")}"`;
      return a(p, "tür") === "eğitim"
        ? `${what} is marked as training material (@${a(p, "etiket")}@_). Sarmal checks training material, but does not count it as work of the project.`
        : `${what} is archived (@${a(p, "etiket")}@_). Sarmal does not read archived files and does not count them anywhere.`;
    },
    oneri: (p) => `To use the ${a(p, "yer") === "klasör" ? "folder" : "file"} again, remove the mark from its name. Do not use the mark to hide a finding. Example: \`git mv "${a(p, "yol")}" "${a(p, "canlı")}"\`.`,
  },
  "sonraya-bırakılmış-dosya": {
    mesaj: (p) => {
      const folder = a(p, "yer") === "klasör", kaynak = a(p, "kaynak");
      const since = kaynak === "git" ? ` since ${a(p, "tarih")}, the day the mark was committed`
        : kaynak === "dosya" ? ` since ${a(p, "tarih")}, the day the ${folder ? "folder" : "file"} was renamed` : "";
      return `The ${folder ? "folder" : "file"} "${a(p, "yol")}" was put off for later (@${a(p, "etiket")}@_). ` +
        (since ? `It has been waiting for ${count(s(p, "gün"), "day", "days")}${since}.` : "Its waiting time is not known, because neither Git nor the file system gives a date.") +
        ` Sarmal reads nothing that carries this mark.`;
    },
    oneri: (p) => `To continue the work, remove the mark from the name. If the work was dropped, use the archive mark instead. Example: \`git mv "${a(p, "yol")}" "${a(p, "canlı")}"\`.`,
  },
  "geçersiz-dosya-adı": {
    mesaj: (p) => {
      const folder = a(p, "yer") === "klasör", what = `The ${folder ? "folder" : "file"} name "${a(p, "yol")}"`, read = `Sarmal reads the ${folder ? "folder" : "file"} like any other.`;
      switch (a(p, "kusur")) {
        case "bilinmeyen-etiket": return `${what} starts with "@${a(p, "etiket")}@_", which is not a known mark. Known marks: ${a(p, "küme")}. ${read}`;
        case "mühür-sonrası-büyük-harf": return `${what} has a valid mark, but capital letters after it. The rest of the name is written in lower case.`;
        default: return folder || a(p, "kusur") === "bozuk-biçim"
          ? `${what} looks like a mark but is not one. A mark stands at the start of the name: \`@TAG@_\`. Known marks: ${a(p, "küme")}. ${read}`
          : `${what} has capital letters. In a file name, capital letters are kept for marks such as \`@TAG@_\`.`;
      }
    },
    oneri: (p) => a(p, "yer") === "klasör"
      ? `Correct the mark (${a(p, "küme")}) or remove it from the name. Example: \`git mv "${a(p, "yol")}" "${a(p, "öneri")}"\`.`
      : `Write the name in lower case, or use a known mark (${a(p, "küme")}). Example: \`git mv "${a(p, "yol")}" "${a(p, "öneri")}"\`.`,
  },
  // ── Profile type (TIP-1.17 · BKM-OLG-A13) ───────────────────────────────
  "profil-eksik-alan": {
    mesaj: (p) => `Profil "${a(p, "kimlik")}": the required ${d(p, "alanlar").length > 1 ? "fields" : "field"} ${d(p, "alanlar").map((x) => `"${x}"`).join(", ")} ${ekEn(d(p, "alanlar").length, "is", "are")} empty or still ${ekEn(d(p, "alanlar").length, "a placeholder", "placeholders")}.`,
    oneri: (p) => `Write the real value. If you do not know it yet, open a Hatırlatıcı for it. Example: \`Profil( kod: ${a(p, "kimlik")}, ad: "Sample Bakery", ne: "A neighborhood bakery.", sektör: "food", şehir: "Ankara" )\``,
  },
  "profil-kişisel-veri": {
    mesaj: (p) => `Profil "${a(p, "kimlik")}": the field "${a(p, "alan")}" contains personal data (${d(p, "türler").join(", ")}). The value is not repeated here. A Profil describes people only by how they are addressed, their role and their responsibility.`,
    oneri: () => 'Remove the value. Keep contact details outside version control. Example: `kişiler: [ { hitap: "Ms", rol: "contact", sorumluluk: "approval" } ]`',
  },
  "profil-çift": {
    mesaj: (p) => `Profil "${a(p, "kimlik")}" is the second Profil of the project "${a(p, "proje")}". The first one, "${a(p, "önceki")}", is in "${a(p, "öncekiDosya")}". A project has one Profil.`,
    oneri: (p) => `Merge the two. If this one describes another business, move it into the project of that business. Example: \`Profil( kod: ${a(p, "önceki")}, ad: "Sample Bakery", ne: "A neighborhood bakery.", sektör: "food", şehir: "Ankara" )\``,
  },
  // ── The management floor carries no plan (MIM-3.2 · IKD-BIN-A13) ────────
  "yönetim-katında-plan": {
    mesaj: (p) => `Kitaplık "${a(p, "kitaplık")}" is on the management floor (floor ${a(p, "kat")}), and ${a(p, "tip")} "${a(p, "kimlik")}" in "${a(p, "dosya")}" lives in it. The management floor carries no plan, and the panel does not show this one.`,
    oneri: (p) => `Move the plan into the folder of the project that does the work. Decisions, rules, the handover and task orders stay on the management floor. If the plan is finished, seal its folder as an archive. Declare the plan shelf in the root file of that project. Example: \`Kitaplık( kod: KTP-WORK, yol: "work/" ) { Raf( kod: RAF-PLAN, yol: "plan/", ne: "The plan of this project; ${a(p, "kimlik")} moves here" ) }\``,
  },
  // ── Workspace floors and logo (MIM-3.2 · PNL-A31) ───────────────────────
  "geçersiz-kat": {
    mesaj: (p) => a(p, "neden") === "iç-içe"
      ? `Kitaplık "${a(p, "kimlik")}" is on floor ${a(p, "kat")}, but it stands inside Kitaplık "${a(p, "üst")}", which is on floor ${a(p, "üstKat")}. The panel shows a nested Kitaplık on the floor of its parent.`
      : `Kitaplık "${a(p, "kimlik")}" has the floor ${a(p, "kat")}. Floors start at 0, the ground floor; with a value below 0 the panel shows no floor.`,
    oneri: (p) => a(p, "neden") === "iç-içe"
      ? `Remove the \`kat:\` line of the inner Kitaplık. If it belongs on another floor, move it out of the outer one. Example: \`Kitaplık( kod: KTP-OFFICE, yol: "office/", kat: 1 ) { Kitaplık( kod: ${a(p, "kimlik")}, yol: "team/" ) }\``
      : `Write a whole number from 0, or remove the line. Example: \`Kitaplık( kod: ${a(p, "kimlik")}, yol: "management/", kat: 2 )\``,
  },
  "geçersiz-logo": {
    mesaj: (p) => `The logo of the workspace "${a(p, "kimlik")}" is not shown: ${({
      "boş": "the path is empty",
      "kök-dışı": `the path "${a(p, "yol")}" leads out of the workspace`,
      "svg-değil": `"${a(p, "yol")}" is not an SVG file`,
      "yok": `the file "${a(p, "yol")}" does not exist`,
      "büyük": `the file "${a(p, "yol")}" is larger than 256 KB`,
      "betik": `the file "${a(p, "yol")}" contains a script (a script element, an event attribute, a javascript address or foreignObject)`,
      "dış-kaynak": `the file "${a(p, "yol")}" loads something from outside (href to another document, url, @import or DOCTYPE)`,
    } as Record<string, string>)[a(p, "neden")] ?? a(p, "neden")}.`,
    oneri: () => 'Save the logo inside the workspace as a plain SVG without scripts and links. Example: `ÇalışmaAlanı( kod: CAL-EXAMPLE, ad: "Sample Studio", logo: "brand/logo.svg" )`',
  },
  // ── Node code standard (DIL-1.8 · RFM-MOTOR-A02) ─────────────────────────
  "ilansız-önek": {
    mesaj: (p) => `The ID "${a(p, "kimlik")}" (${a(p, "tip")}) uses the prefix "${a(p, "önek")}", which the project does not declare.`,
    oneri: (p) => `Add the prefix to the \`önekler\` list of the Proje, or use a prefix that is already there. Example: \`Proje( kod: PRJ-EXAMPLE, önekler: [ PRJ, ${a(p, "önek")} ] )\`.`,
  },
  "kod-biçimi-uyumsuz": {
    mesaj: (p) => {
      const kod = a(p, "kimlik");
      switch (a(p, "kusur")) {
        case "tek-parça": return `The ID "${kod}" (${a(p, "tip")}) has only one part. An ID has at least two parts with a hyphen between them; the first part is the prefix.`;
        case "önek": return `The ID "${kod}" (${a(p, "tip")}) has a wrong prefix. A prefix is two to four letters long.`;
        case "adım-sırası": return `The ID "${kod}" of this Adım does not end with a letter and a two-digit number, for example \`A01\`.`;
        default: return `The ID "${kod}" (${a(p, "tip")}) may contain only the capital letters A to Z, digits and single hyphens, and starts with a letter.`;
      }
    },
    oneri: (p) => `Give the node a correct ID. If the ID is old and used in many places, keep it and add it to \`biçimMuafları\` in the root file. Example: \`Adım( kod: APP-LOGIN-A01 )\` or \`biçimMuafları: [ ${a(p, "kimlik")} ]\`.`,
  },
  // ── Project-less Phase (MIM-1.2 · KPS-FAZ-A02) ───────────────────────────
  "kitaplıksız-kök": {
    mesaj: (p) => `The root '${a(p, "kök")}' has a Raf but no Kitaplık. A Raf stands inside a Kitaplık.`,
    oneri: () => 'Put the Raf nodes into a Kitaplık. Example: `Kitaplık( kod: KTP-WORK, yol: "is/" ) { Raf( kod: RAF-PLAN, yol: "plan/" ) }`',
  },
  "projesiz-faz": {
    mesaj: (p) => `Faz "${a(p, "kimlik")}" belongs to no Proje: ${a(p, "sebep") === "ayrışık" ? "two root files declare a Proje for the same folder" : "its file is not in the folder of a Proje, and it is not written inside a Proje either"}.`,
    oneri: (p) => `${a(p, "sebep") === "ayrışık" ? "Remove one of the two root files" : "Move the plan file into the folder of its Proje"}. Example: \`<project>/is/plan/faz/1_first.sar\` with \`Faz( kod: ${a(p, "kimlik")}, … )\`, and one \`<name>_anadizin.sar\` in \`<project>\`.`,
  },
  // ── Phase order and Blok structure (MIM-1.2 · MIM-1.3 · MIM-1.6 · KPS-SIR-A01) ──
  "ters-faz-bağımlılığı": {
    mesaj: (p) => `"${a(p, "kimlik")}" has the edge \`${a(p, "kenar")}: ${a(p, "hedef")}\`, but "${a(p, "oncul")}" is in the later Faz "${a(p, "onculFazi")}" and the work that needs it is in the earlier Faz "${a(p, "ardilFazi")}". Work cannot wait for a later Faz, so the order ignores this edge.${b(p, "tarihsel") ? " Both ends of the edge are finished; this is only a note about the past." : ""}`,
    oneri: (p) => `Move the waiting work into the later Faz, or remove the edge if it is not real. Example: move its Blok into \`Faz( kod: ${a(p, "onculFazi")} ) { … }\` and keep \`bağımlı: [ ${a(p, "oncul")} ]\`.`,
  },
  "erken-faz-işi": {
    mesaj: (p) => `Faz "${a(p, "kimlik")}" already has started or finished work (${isListesi(p, "en")}), but ${openSteps(s(p, "acik"))} in the earlier Faz "${a(p, "onceki")}". Work starts in a Faz after the earlier one is closed.`,
    oneri: (p) => `Finish the earlier Faz first, or move the Blok into it if the work belongs there. Example: set the started Adım back to \`durum: beklemede\`, or move its Blok into \`Faz( kod: ${a(p, "onceki")} ) { … }\`.`,
  },
  "yabancı-faz-bağı": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" is tied to a Faz of another Proje (\`mevsim: ${a(p, "mevsim")}\` in "${a(p, "proje")}")${a(p, "kendi") ? `, but it belongs to "${a(p, "kendi")}"` : ""}. ${a(p, "acik") === "0" ? "The work of the Blok is finished; this is only a note about the past." : `The order of that Proje cannot guide ${count(s(p, "acik"), "open Adım", "open Adım nodes")} of this Blok.`}`,
    oneri: (p) => `Move the Blok with its body into a Faz of its own Proje. Example: \`Faz( kod: FAZ-OWN ) { Blok( kod: ${a(p, "kimlik")} ) { … } }\`.`,
  },
  "katmansız-blok": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" has no Katman. A Blok joins the Katman nodes that produce one result together.`,
    oneri: (p) => `Add a Katman for every technology that the work touches. Example: \`Blok( kod: ${a(p, "kimlik")} ) { Katman( kod: KAT-EXAMPLE, kullanır: TEK-EXAMPLE ) { AltKatman( kod: ALT-EXAMPLE, departman: kodlama ) { Adım( kod: ADM-EXAMPLE, durum: beklemede ) } } }\``,
  },
  "adımsız-kapsayıcı": {
    mesaj: (p) => `${a(p, "tip")} "${a(p, "kimlik")}" has no Adım, so the roadmap cannot show its progress.`,
    oneri: (p) => `Write at least one Adım, or remove the ${a(p, "tip")} until it carries work. Example: \`${a(p, "tip")}( kod: ${a(p, "kimlik")} ) { … Adım( kod: ADM-EXAMPLE, durum: beklemede, ne: "the work itself" ) }\``,
  },
  "tek-adımlı-blok": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" has only one Adım ("${a(p, "adim")}"). One Adım usually belongs into an existing Blok.`,
    oneri: (p) => `Move the Adım into a related Blok, or write the missing work of this one. Example: \`Blok( kod: BLK-RELATED ) { Katman( kod: KAT-RELATED ) { AltKatman( kod: ALT-RELATED ) { Adım( kod: ${a(p, "adim")}, durum: beklemede ) } } }\``,
  },
  // ── Indentation and structure (DIL-2.2 · KPS-SIR-A02) ──
  "girinti-yapı-uyumsuz": {
    mesaj: (p) => `${count(s(p, "sayi"), "line is", "lines are")} not indented to match the structure. The first one needs ${count(s(p, "beklenen"), "space", "spaces")} and has ${a(p, "bulunan")}. Sarmal reads the brackets, not the indentation, but a reader sees a wrong structure.`,
    oneri: () => `Format the file: ⇧⌥F in the editor, or the MCP tool \`bicimle\`. It uses two spaces per level and does not touch your text. Example: \`Katman( kod: KAT-… ) {\` stands two spaces further in than its \`Blok( kod: BLK-… ) {\`.`,
  },
  // ── Phase file layout (MIM-1.2 · KPS-SIR-A03 · Founder ruling 2026-09-29) ──
  "çok-fazlı-dosya": {
    mesaj: (p) => `This file has ${count(s(p, "sayi"), "Faz", "Faz nodes")}; Faz "${a(p, "kimlik")}" follows Faz "${a(p, "ilk")}". Every Faz has its own file.`,
    oneri: (p) => `Move Faz "${a(p, "kimlik")}" with its body into a new file whose name starts with its number. Example: \`is/plan/faz/2_release.sar\` with \`Faz( kod: ${a(p, "kimlik")} ) { Blok( … ) { … } }\`.`,
  },
  "faz-dışı-blok": {
    mesaj: (p) => `Blok "${a(p, "kimlik")}" stands outside its Faz "${a(p, "faz")}" and is only tied to it ${a(p, "bag") === "çağır" ? "by a `çağır` line" : "by the field `mevsim:`"}. A Blok stands inside the body of its Faz.`,
    oneri: (p) => `Move the Blok with its body into the Faz and remove the ${a(p, "bag") === "çağır" ? "`çağır` line" : "field `mevsim:`"}. Example: \`Faz( kod: ${a(p, "faz")} ) { Blok( kod: ${a(p, "kimlik")} ) { … } }\`.`,
  },
  "faz-ilanı-tepede-değil": {
    mesaj: (p) => `Faz "${a(p, "kimlik")}" is not the first thing in its file: ${b(p, "gomulu") ? `it stands inside ${a(p, "onceki")}` : `${a(p, "onceki")} comes before it`}.`,
    oneri: (p) => `Put the Faz first, and move the rest into its body or into another file. Example: \`Faz( kod: ${a(p, "kimlik")} ) { Blok( … ) { … } }\`.`,
  },
  "yersiz-faz-dosyası": {
    mesaj: (p) => `Faz "${a(p, "kimlik")}" is in the file "${a(p, "dosyaAdi")}". ${b(p, "klasor") ? "The folder is right, but the name does not start with a number" : "That file is not in the folder for phases"}. The number (\`0_\`, \`1_\`, …) gives the order of the phases.`,
    oneri: (p) => `${b(p, "klasor") ? "Put the number in front of the file name" : "Move the file and put a number in front of its name"}. Example: \`is/plan/faz/1_${a(p, "dosyaAdi").replace(/^\d+_/, "")}\` with \`Faz( kod: ${a(p, "kimlik")} ) { … }\`.`,
  },
  // ── Language, architecture, teaching and orchestration (1–35) ───────────
  "kanonik-kaynak-biçimi": {
    mesaj: (p) => `"${a(p, "dosya")}" states a rule of the project as if it were the source. Rules live in .sar files; other texts are made from them.`,
    oneri: () => `Write the rule in a .sar file and mark this text as generated. Example: \`Karar( kod: <ID>, durum: kilitli, karar: "…" )\`, and \`<!-- generated from: <source>.sar -->\` at the start of the text.`,
  },
  "orthografi-kaybı": {
    mesaj: (p) => `The name "${a(p, "ad")}" is missing Turkish letters; it is spelled "${a(p, "kanonik")}".`,
    oneri: (p) => `Write the full spelling. Example: \`${a(p, "kanonik")}:\` instead of \`${a(p, "ad")}:\`.`,
  },
  "belge-şekil-drift": {
    mesaj: (p) => `The document block in ${p.dosya == null ? "this file" : `"${a(p, "dosya")}"`} changes when the file is formatted; the first difference is in line ${a(p, "fark")}. Formatting must not change it.`,
    oneri: () => `Keep the lines of the block between its opening and closing marks as they are. Example: \`-->|\\n# Title\\n| column | value |\\n|<--\`. If the block still changes, report it to Sarmal.`,
  },
  "çok-satırlı-değer-drift": {
    mesaj: (p) => `${p.alan == null ? "A text over several lines" : `The text of "${a(p, "alan")}"`} changes when the file is formatted; the first difference is in line ${a(p, "fark")}. Formatting must not change it.`,
    oneri: (p) => `Write the text between triple quotes. Example: \`${varsayilanli(p, "alan", "<field>")}: """\`, then the lines, then \`"""\`.`,
  },
  "kenar-tip-uyuşmazlığı": {
    mesaj: (p) => `"${a(p, "kaynak")}" has the edge \`${a(p, "kenar")}: ${a(p, "hedef")}\`, but this edge needs a target of the type ${a(p, "beklenen")}.`,
    oneri: (p) => `Point it at the right node, or use the edge that fits this target. Example: \`${a(p, "kenar")}: <ID of a ${a(p, "beklenen")}>\`.`,
  },
  "numara-grafı-uyumsuz": {
    mesaj: (p) => `The rule "${a(p, "kod")}" does not fit into the numbering of the rules: ${yc(p, "en")}.`,
    oneri: () => `Give the rule a number of its own section and a parent. Example: \`Kural <name>( kod: STR-1.1, dayanak: STR-1 )\`.`,
  },
  "madde-kodu-uyumsuz": {
    mesaj: (p) => `The rule "${a(p, "kod")}" has a wrong number: ${yc(p, "en")}. A section starts with 0 and counts up without gaps; 1.1 stands below 1.`,
    oneri: (p) => `Use the next free number and write the parent first. Example: \`Kural <name>( kod: ${a(p, "onerilen")}, ne: "<title>", dayanak: <parent> )\`.`,
  },
  "ilgili-önek-geçersiz": {
    mesaj: (p) => `The list \`ilgili\` contains "${a(p, "uye")}": ${yc(p, "en")}.`,
    oneri: () => `Use only the root rules of the eight sections, each of them once. Example: \`ilgili: [ MIM-0, DIL-0, TIP-0, YAS-0, YUZ-0, STR-0, OGR-0, ORK-0 ]\`.`,
  },
  "proje-köksüz-üretim": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) is outside every Proje, so nothing tells whose work it is.`,
    oneri: () => `Put it into a Proje. Example: \`ÇalışmaAlanı( kod: CAL-MAIN ) { Proje( kod: PRJ-MAIN, rejim: katı ) { Faz( kod: FAZ-FIRST ) { … } } }\`.`,
  },
  "çok-teknolojili-katman": {
    mesaj: (p) => `Katman "${a(p, "kimlik")}" uses more than one Teknoloji (${a(p, "hedefler")}). A Katman has exactly one Teknoloji.`,
    oneri: (p) => `Make one Katman per Teknoloji. Example: \`Katman( kod: ${a(p, "kimlik")}-FRONTEND, ad: "Frontend", kullanır: <first> )\` and \`Katman( kod: ${a(p, "kimlik")}-BACKEND, ad: "Backend", kullanır: <second> )\`.`,
  },
  "adım-atomikliği": {
    mesaj: (p) => `Adım "${a(p, "kimlik")}" is not one single piece of work: ${yc(p, "en")}. An Adım fits into one session, has one acceptance and delivers at least one result.`,
    oneri: () => `Split the work, or write down what it delivers. Example: \`Adım( kod: <ID>, durum: beklemede ) { ne: "<the job in one sentence>" kabul: [ "<when it is done>" ] üretir: [ Meyve( kod: MYV-<ID>, tür: Kod, dosya: "src/<file>" ) ] }\`.`,
  },
  "üretimsiz-meyve": {
    mesaj: (p) => `Meyve "${a(p, "kimlik")}" is produced by no Adım.`,
    oneri: (p) => `Write it into the Adım that produces it. Example: \`Adım( kod: <ID> ) { üretir: [ Meyve( kod: ${a(p, "kimlik")}, tür: Kod, dosya: "src/<file>" ) ] }\`.`,
  },
  "meyve-dosyası-eksik": {
    mesaj: (p) => a(p, "tip", "Meyve") === "Kod"
      ? `Kod "${a(p, "kimlik")}" stands for a source file, but ${yc(p, "en")}.`
      : `Meyve "${a(p, "kimlik")}" (tür: ${a(p, "tur")}) stands for a file, but ${yc(p, "en")}.`,
    oneri: (p) => a(p, "tip", "Meyve") === "Kod"
      ? `Write the path of an existing file inside the project. Example: \`Kod( kod: ${a(p, "kimlik")}, dosya: "src/<folder>/<file>" )\`.`
      : `Write the path of an existing file inside the project. Example: \`Meyve( kod: ${a(p, "kimlik")}, tür: ${a(p, "tur")}, dosya: "src/<folder>/<file>" )\`.`,
  },
  "öğretim-kaynak-drifti": {
    mesaj: (p) => `The guide text in "${a(p, "dosya")}" does not come from a source: ${yc(p, "en")}. Binding sentences are generated, not written by hand.`,
    oneri: () => `Move the sentence into the source and generate the text. Example: \`<!-- generated from: <source>.sar · producer: <command> -->\` at the start of the file.`,
  },
  "öğretim-yüzü-uyumsuz": {
    mesaj: (p) => `The texts of the finding "${diagnosticName(a(p, "kod"), "en")}" do not agree: ${yc(p, "en")}.`,
    oneri: (p) => `Show the correction with an example that can be pasted. Example: \`"${a(p, "kod")}": { mesaj: (p) => "<what is wrong>", oneri: () => "<what to do> Example: <text to paste>" }\`.`,
  },
  "beceri-kartı-eksik": {
    mesaj: (p) => `Beceri "${a(p, "kimlik")}" is not complete: ${yc(p, "en")}.`,
    oneri: (p) => `Add what is missing. Example: \`Beceri( kod: ${a(p, "kimlik")}, uygular: <target ID>, neZaman: "<when to use it>", örnek: "<how to do it>", kabul: "<how to see that it worked>" )\`.`,
  },
  "başvuru-sicil-drifti": {
    mesaj: (p) => `The reference page "${a(p, "dosya")}" does not match its source: ${yc(p, "en")}.`,
    oneri: () => `Let the generator write the table. Example: put \`<!-- SARMAL:REFERENCE -->\` before it and \`<!-- /SARMAL:REFERENCE -->\` after it.`,
  },
  "öğretim-etki-eksik": {
    mesaj: (p) => `The change "${a(p, "kimlik")}" does not say which guides it touches: ${yc(p, "en")}.`,
    oneri: (p) => `Name the guides and Beceri cards in the same change. Example: \`Adım( kod: ${a(p, "kimlik")} ) { etkiler: [ <guide ID>, <Beceri ID> ] }\`, or \`etkisiz: "<why none>"\`.`,
  },
  "önceliksiz-adım": {
    mesaj: (p) => `${ekEn(s(p, "sayı"), "1 open Adım", `${a(p, "sayı")} open Adım nodes`)} under ${a(p, "kapsayıcı")} ${ekEn(s(p, "sayı"), "has", "have")} no priority: ${a(p, "örnek")}.`,
    oneri: () => `Write a priority for every open Adım. Example: \`Adım( kod: ADM-X, durum: beklemede, öncelik: p2 )\`. A person decides the priority; Sarmal only reports that it is missing.`,
  },
  "ateşlemiş-hatırlatıcı": {
    mesaj: (p) => `Hatırlatıcı "${a(p, "kimlik")}" is due: the Adım "${a(p, "hedef")}" it waits for is done, but the Hatırlatıcı still has \`durum: ${a(p, "durum")}\`.`,
    oneri: (p) => `Close it, or let it wait for another Adım. Example: \`Hatırlatıcı( kod: ${a(p, "kimlik")}, durum: tamamlandı )\`, or a new target in \`hatırlat:\`.`,
  },
  "öğretim-bayat": {
    mesaj: (p) => `The generated guide "${a(p, "dosya")}" is out of date: ${yc(p, "en")}.`,
    oneri: () => `Run its generator again. Example: the file then starts with \`<!-- generated from: <source>.sar · seal: <hash> -->\`.`,
  },
  "üretilmiş-öğretim-değiştirilmiş": {
    mesaj: (p) => `The generated guide "${a(p, "dosya")}" was changed by hand: ${yc(p, "en")}.`,
    oneri: () => `Make the change in the source and run the generator again. Example: write the sentence as \`ne: "<sentence>"\` in the source; the generated part stands between \`<!-- SARMAL:REGION -->\` and \`<!-- /SARMAL:REGION -->\`.`,
  },
  "kanıtsız-beceri-terfisi": {
    mesaj: (p) => `The lesson "${a(p, "kimlik")}" became a Beceri without proof: ${yc(p, "en")}.`,
    oneri: (p) => `Name the test that proves it. Example: \`Bellek( kod: ${a(p, "kimlik")}, terfi: tamamlandı, doğrulama: <test ID> )\`, and \`uygular: <target ID>\` on the Beceri.`,
  },
  "ilişki-sınıfı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" uses the edge \`${a(p, "kenar")}\` for something else than its meaning: ${yc(p, "en")}.`,
    oneri: () => `Use one edge for one meaning. Example: \`bağımlı: [ <ID> ]\` for the order of the work, \`üretir: [ Meyve( … ) ]\` for what it produces, and the body of a node for what belongs to it.`,
  },
  "mimari-bağı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" stands at a wrong level: ${yc(p, "en")}.`,
    oneri: () => `Do not skip a level. Example: \`Blok( … ) { Katman( … ) { AltKatman( … ) { Adım( … ) } } }\`.`,
  },
  "yürütme-kenarı-sözleşmesi": {
    mesaj: (p) => `"${a(p, "kimlik")}" has a wrong \`${a(p, "kenar")}\` edge: ${yc(p, "en")}. An edge of the execution connects an Adım with an Adım.`,
    oneri: () => `Write it once, from one Adım to the other. Example: \`Adım( kod: ADM-NEXT, bağımlı: [ ADM-FIRST ] )\`; do not write the same pair again with \`besler\`.`,
  },
  "üretim-kökeni-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" has a wrong \`üretir\` edge: ${yc(p, "en")}. The edge \`üretir\` points from an Adım to its result.`,
    oneri: (p) => `Point it at a result. Example: \`Adım( kod: ${a(p, "kimlik")} ) { üretir: [ Meyve( kod: MYV-SOURCE, tür: Kod, dosya: "src/<file>" ) ] }\`. For the order of the work, use \`bağımlı:\`.`,
  },
  "kullanır-kenarı-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" has a wrong \`${p.kenar ? a(p, "kenar") : "kullanır"}\` edge: ${yc(p, "en")}. \`kullanır\` connects a Katman with one Teknoloji, or a Proje with the shared KimlikKökü; \`takım\` connects a Katman with a Takım.`,
    oneri: () => `Use the edge that fits the target. Example: \`Katman( kod: KAT-FRONTEND, takım: TAKIM-FRONTEND, kullanır: TEK-FLUTTER )\` or \`Proje( kod: PRJ-MAIN, kullanır: KMK-SHARED )\`.`,
  },
  "deterministik-sıra-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" sets an order outside the Adım nodes: ${yc(p, "en")}. The order comes only from the edges between Adım nodes.`,
    oneri: () => `Write the order on the Adım that has to wait. Example: \`Adım( kod: ADM-NEXT, bağımlı: [ ADM-FIRST ] )\`.`,
  },
  "seçilemez-adım-yürütümü": {
    mesaj: (p) => `Adım "${a(p, "kimlik")}" was started too early: ${yc(p, "en")}.`,
    oneri: () => `Finish the earlier work first, or set this Adım back to \`beklemede\`. Example: \`durum: beklemede\`.`,
  },
  "döngü-sonlanması-eksik": {
    mesaj: (p) => `Döngü "${a(p, "kimlik")}" is not complete: ${yc(p, "en")}. A Döngü needs something to run and a condition that ends it.`,
    oneri: (p) => `Write both. Example: \`Döngü( kod: ${a(p, "kimlik")}, tetik: koşul, koşar: <ID>, durunca: "karne.hata == 0", turLimiti: 5 )\`.`,
  },
  "kapı-kabul-kanıtı-eksik": {
    mesaj: (p) => `Kapı "${a(p, "kimlik")}" counts as passed without proof: ${yc(p, "en")}.`,
    oneri: (p) => `Write what must be true and the test that shows it. Example: \`Kapı( kod: ${a(p, "kimlik")}, kabul: [ "The check reports 0 errors and 0 warnings." ], kanıt: <test ID> )\`.`,
  },
  "çapraz-proje-ad-alanı": {
    mesaj: (p) => `"${a(p, "kimlik")}" has the edge \`${a(p, "kenar")}: ${a(p, "hedef")}\`, but that node is in another Proje. An ID without the name of its Proje is searched only in the Proje that uses it.`,
    oneri: (p) => `Write the ID of the Proje in front. Example: \`${a(p, "kenar")}: ${a(p, "onerilen", "PRJ-OTHER::" + a(p, "hedef"))}\`.`,
  },
  "auth-omurgası-ihlali": {
    mesaj: (p) => `"${a(p, "kimlik")}" does not fit into the sign-in setup: ${yc(p, "en")}.`,
    oneri: () => `Put it into the KimlikKökü. Example: \`KimlikKökü( kod: KMK-SHARED ) { KimlikSağlayıcısı( kod: KMS-GOOGLE, tür: google ) }\`, and \`kullanır: KMK-SHARED\` on the Proje.`,
  },
  "founder-ortak-auth-eksik": {
    mesaj: (p) => `Proje "${a(p, "kimlik")}" does not use the shared sign-in of the workspace: ${yc(p, "en")}.`,
    oneri: (p) => `Connect it with the one shared KimlikKökü. Example: \`Proje( kod: ${a(p, "kimlik")}, rejim: katı, kullanır: KMK-SHARED )\`.`,
  },
  "şef-akışı-ihlali": {
    mesaj: (p) => `The run of "${a(p, "kimlik")}" has no proof: ${yc(p, "en")}.`,
    oneri: () => `Write the run with its proof first, then set the status. Example: \`koşu: Koşum( karar: VERIFIED, kanıt: <test ID> )\`, then \`durum: tamamlandı\`.`,
  },
  "üretici-denetçi-çakışması": {
    mesaj: (p) => `The same agent does and accepts the work "${a(p, "kimlik")}": ${yc(p, "en")}.`,
    oneri: () => `Let another agent accept it. Example: \`Adım( kod: <ID>, üretici: <agent ID>, denetçi: <other agent ID> )\`.`,
  },
  // ── Strategy, type system, governance and surfaces (36–70) ───────────────
  "oturum-adım-sınırı": {
    mesaj: (p) => `The session "${a(p, "kimlik")}" runs more than one job: ${yc(p, "en")}. One session does one Adım and closes it before the next one.`,
    oneri: () => `Write one run per Adım. Example: \`koşu: Koşum( kod: <ID>, … )\` in the body of each Adım.`,
  },
  "unutma-kapısı-ihlali": {
    mesaj: (p) => `"${a(p, "dosya")}" refers to "${a(p, "atif")}", an ID that is no longer in use.`,
    oneri: () => `Refer to the rule that replaced it. Example: \`dayanak: STR-1\` instead of \`dayanak: <old ID>\`.`,
  },
  "kanon-kodu-uyumsuz": {
    mesaj: (p) => `The rule "${a(p, "kod")}" has a wrong basis: ${yc(p, "en")}.`,
    oneri: (p) => `Name an existing parent rule. Example: \`Kural <name>( kod: ${a(p, "kod")}, dayanak: ${a(p, "onerilen", "<parent ID>")} )\`.`,
  },
  "göç-sırası-ihlali": {
    mesaj: (p) => `The migration step "${a(p, "kimlik")}" was started too early: ${yc(p, "en")}.`,
    oneri: () => `Close the earlier step first. Example: \`durum: tamamlandı\` on the earlier one, then \`durum: geliştirmede\` here.`,
  },
  "göç-kapısı-eksik": {
    mesaj: (p) => `The migration step "${a(p, "kimlik")}" is closed without a complete record: ${yc(p, "en")}.`,
    oneri: (p) => `Write all four parts; the check looks for the words scope, error, debt and impact in \`koşu\`. Example: \`Adım( kod: ${a(p, "kimlik")} ) { koşu: "scope: the list is complete; 0 errors and 0 warnings; debt: the rest is written down with its owner; impact: every touched file is listed." }\`.`,
  },
  "açık-gizli-sınır-ihlali": {
    mesaj: (p) => `The open-source file "${a(p, "dosya")}" depends on the closed product: ${yc(p, "en")}. The open part must work without it.`,
    oneri: () => `Declare a contract on the open side and let the product fulfill it. Example: \`Sözleşme( kod: SZL-BOUNDARY, ne: "<what it offers>", alanlar: { … } )\`.`,
  },
  "çekirdek-bağımlılık-drifti": {
    mesaj: (p) => `"${a(p, "dosya")}" adds a dependency that the engine should not have: ${yc(p, "en")}.`,
    oneri: () => `Remove it, or keep it and write down why it is needed. Example: \`"dependencies": { "<package>": "^<version>" }\`.`,
  },
  "yürütücü-bağımlılığı": {
    mesaj: (p) => `The rule "${a(p, "kimlik")}" names one specific product: "${a(p, "iz")}". A rule must be true for every tool.`,
    oneri: () => `Write what the tool must be able to do. Example: \`needs: "structured answers over a long text"\` instead of the name of the product.`,
  },
  "etki-yayın-kapısı-eksik": {
    mesaj: (p) => `The change "${a(p, "kimlik")}" is published too early: ${yc(p, "en")}.`,
    oneri: (p) => `Write down what the change touches and the result of the check; the check looks for the words impact and error or warning in \`koşu\`. Example: \`Adım( kod: ${a(p, "kimlik")} ) { koşu: "impact: every touched file was checked; 0 errors and 0 warnings." }\`.`,
  },
  "ölü-iz": {
    mesaj: (p) => `"${a(p, "iz")}" is retired but still used (${p.dugum == null ? a(p, "yer") : `edge "${a(p, "kenar")}" of ${a(p, "dugum")}`}).`,
    oneri: () => `Remove it, or write down when and why it was retired. Example: \`emekli: "<which decision, and when>"\`.`,
  },
  "tip-evreni-eksik": {
    mesaj: (p) => `The list of types is not complete: ${yc(p, "en")}.`,
    oneri: (p) => `Add the type to the list. Example: \`{ "ad": "${a(p, "tip")}", "aile": "<family>", "ne": "<one sentence>" }\`.`,
  },
  "omurga-tipi-eksik": {
    mesaj: (p) => `The basic type "${a(p, "tip")}" is not completely declared: ${yc(p, "en")}.`,
    oneri: (p) => `Declare the type, its fields and its place. Example: \`{ "ad": "${a(p, "tip")}", "aile": "<family>", "ne": "<one sentence>" }\`, \`"semalar": { "${a(p, "tip")}": { "zorunlu": [ "kod" ] } }\` and \`"izinliSarma": { "<parent>": [ "${a(p, "tip")}" ] }\`.`,
  },
  "şema-tanımı-eksik": {
    mesaj: (p) => `The fields of the type "${a(p, "tip")}" are not declared: ${yc(p, "en")}.`,
    oneri: (p) => `Declare them. Example: \`"${a(p, "tip")}": { "zorunlu": [ "kod" ], "opsiyonel": [ "ne" ] }\`.`,
  },
  "şema-dışı-alan": {
    mesaj: (p) => `${a(p, "ad")} "${a(p, "kimlik")}" has no field \`${a(p, "alan")}\`. Sarmal keeps the text but does not check it.`,
    oneri: (p) => p["yakinAlan"]
      ? `Did you mean \`${a(p, "yakinAlan")}\`? Correct the name of the field. Example: \`${a(p, "yakinAlan")}: …\`.`
      : `Remove the line, or move the text into a field of the type. Example: \`${a(p, "yer", "ne")}: "…"\`. The tool \`siniflama\` lists all fields of a type.`,
  },
  "örtü-ihlali": {
    mesaj: (p) => `The overlay of the workspace changes a built-in type: ${yc(p, "en")}. An overlay can only add new values.`,
    oneri: (p) => `Keep only the new values, without repeating or removing the built-in ones. Example: \`${a(p, "örnek", OVERLAY_EXAMPLE.en)}\`.`,
  },
  "rejim-beyanı-eksik": {
    mesaj: (p) => `Proje "${a(p, "kimlik")}" does not declare its \`rejim\`${yc(p, "en", "")}.`,
    oneri: (p) => `Write \`katı\` for a real product, or \`esnek\` for a small or experimental one. Example: \`Proje( kod: ${a(p, "kimlik")}, rejim: katı )\`.`,
  },
  "katı-rejim-altkatman-eksik": {
    mesaj: (p) => `Katman "${a(p, "kimlik")}" has an Adım directly inside it. With \`rejim: katı\` an AltKatman stands between Katman and Adım.`,
    oneri: (p) => `Put the Adım into an AltKatman. Example: \`Katman( kod: ${a(p, "kimlik")} ) { AltKatman( kod: ALT-CODING, ad: "Coding", departman: kodlama ) { Adım( kod: <ID> ) } }\`.`,
  },
  "rejim-geçiş-uyumsuzluğu": {
    mesaj: (p) => `Proje "${a(p, "kimlik")}" declares \`rejim: ${a(p, "rejim")}\`, but its structure does not fit (${yc(p, "en")}).`,
    oneri: () => `Correct the structure, or write \`rejim: esnek\` until it is ready. Example: \`AltKatman( kod: ALT-CODING, ad: "Coding", departman: kodlama )\`.`,
  },
  "hüküm-türü-uyumsuz": {
    mesaj: (p) => `"${a(p, "kimlik")}" has the wrong type for what it says: ${yc(p, "en")}.`,
    oneri: () => `Use a Kural for something Sarmal can check, and a Karar for a choice and its reason. Example: \`Kural <name>( kod: <ID>, katman: yapısal, koşul: <expression> )\` or \`Karar( kod: <ID>, durum: kilitli, karar: "…" )\`.`,
  },
  "kural-sözleşmesi-eksik": {
    mesaj: (p) => `Kural "${a(p, "kimlik")}" is not complete: ${yc(p, "en")}. A Kural says who set it, who enforces it and where it applies.`,
    oneri: (p) => `Write all three. Example: \`Kural <name>( kod: ${a(p, "kimlik")}, otorite: anayasa, katman: yapısal, kapsam: Adım, koşul: <expression> )\`.`,
  },
  "tanı-sözleşmesi-uyumsuz": {
    mesaj: (p) => `${a(p, "kod", "") ? `The finding "${diagnosticName(a(p, "kod"), "en")}"` : "A finding without a name"} is not complete: ${yc(p, "en")}.`,
    oneri: () => `Fill in what is missing. Example: \`{ "duzey": "hata", "kod": "<name>", "mesaj": "<what is wrong>", "satir": <line>, "sutun": <column>, "oneri": "<what to do>" }\`.`,
  },
  "tanı-kapsamı-karışması": {
    mesaj: (p) => `The finding "${diagnosticName(a(p, "kod"), "en")}" was produced by the wrong check: ${yc(p, "en")}.`,
    oneri: (p) => `Move it to the check it belongs to. Example: \`{ "kod": "${a(p, "kod")}", "kapsam": "tek-dosya" }\` for a finding that needs only one file.`,
  },
  "proje-tanı-kimliği-uyumsuz": {
    mesaj: (p) => `Some findings cannot be assigned to a Proje: ${yc(p, "en")}.`,
    oneri: () => `Put every tree with work into a Proje with its own ID. Example: \`Proje( kod: PRJ-<NAME> )\`.`,
  },
  "tanı-terfi-kapısı-ihlali": {
    mesaj: (p) => `The rule "${a(p, "kimlik")}" was made stricter without its conditions: ${yc(p, "en")}. A new rule starts as an information, becomes a warning and then an error.`,
    oneri: (p) => `Go back one level. Example: \`Kural <name>( kod: ${a(p, "kimlik")}, düzey: bilgi )\`; write \`düzey: uyarı\` when it reports nothing anymore, and \`düzey: hata\` after an approval.`,
  },
  "sahte-tam-yeşil": {
    mesaj: (p) => `The check is not complete: ${yc(p, "en")}. Only 0 errors and 0 warnings of all parts count as clean.`,
    oneri: () => `Run the check again; if the same part is skipped again, report it to Sarmal. Example: \`koşu: "0 errors and 0 warnings; no part of the check was skipped."\``,
  },
  "terfi-kanıtı-eksik": {
    mesaj: (p) => `The rule "${a(p, "kimlik")}" was made stricter without complete proof: ${yc(p, "en")}.`,
    oneri: (p) => `Write all three proofs. Example: \`Kural <name>( kod: ${a(p, "kimlik")}, uygulama: <finding>, doğrulama: <test ID>, kabul: <approval ID> )\`.`,
  },
  "prizma-kaynak-ayrışması": {
    mesaj: (p) => `The view "${a(p, "dosya")}" does not match its source: ${yc(p, "en")}.`,
    oneri: (p) => `Generate the view again and do not change it by hand. Example: \`<!-- generated from: ${a(p, "dosya", "<source>.sar")} · surface: json -->\` at its start.`,
  },
  "eş-yetkili-yüz-ikizi": {
    mesaj: (p) => `"${a(p, "dosya")}" was written by hand but repeats a .sar source (${yc(p, "en")}). Two sources will not stay equal.`,
    oneri: () => `Generate the file, or keep only an introduction in it. Example: \`<!-- generated from: <source>.sar -->\` at its start.`,
  },
  "yüz-idempotans-drifti": {
    mesaj: (p) => `The generator of "${a(p, "dosya")}" cannot find its place: ${yc(p, "en")}.`,
    oneri: () => `Mark the generated part once. Example: \`<!-- SARMAL:REGION -->\` before it and \`<!-- /SARMAL:REGION -->\` after it.`,
  },
  "geliştirme-yüzü-drifti": {
    mesaj: (p) => `The editor shows something else than the engine: ${yc(p, "en")}.`,
    oneri: () => `Show the finding of the engine unchanged. Example: \`const tani = cekirdek.dogrula(program, snf); yuzeyeBas(tani)\`.`,
  },
  "tanı-yüzü-uyumsuz": {
    mesaj: (p) => `The finding "${diagnosticName(a(p, "kod"), "en")}" is not shown the same way everywhere: ${yc(p, "en")}.`,
    oneri: () => `Show the finding of the engine unchanged. Example: \`yuzeyeBas(tani)\`.`,
  },
  "tanı-yüzeyi-karışması": {
    mesaj: (p) => `The finding "${diagnosticName(a(p, "kod"), "en")}" is shown in "${a(p, "atanan")}" but belongs in "${a(p, "beklenen")}".`,
    oneri: (p) => `Change its place in the table. Example: \`{ "kod": "${a(p, "kod")}", "yuzey": "${a(p, "beklenen")}" }\`.`,
  },
  "yüzey-sözleşmesi-eksik": {
    mesaj: (p) => `"${a(p, "kimlik")}" is not completely described: ${yc(p, "en")}.`,
    oneri: (p) => `Add what is missing. Example: \`Ekran( kod: ${a(p, "kimlik")}, görünürlük: açık, tema: TEM-MAIN, referans: <ID of the Adım>, erişilebilirlik: "<text for screen readers>" )\`.`,
  },
  "palet-yüz-drifti": {
    mesaj: (p) => `The color role "${a(p, "rol")}" does not come from the palette: ${yc(p, "en")}.`,
    oneri: (p) => `Use a role of the palette. Example: \`renk: ${a(p, "rol", "birincil")}\`; the color itself stands in the theme file.`,
  },
  "görünürlük-sözleşmesi-eksik": {
    mesaj: (p) => `"${a(p, "kimlik")}" does not say correctly who sees it: ${yc(p, "en")}.`,
    oneri: (p) => `Write the visibility once. Example: \`${a(p, "ad", "Ekran")}( kod: ${a(p, "kimlik")}, görünürlük: açık )\`, or \`görünürlük: gizli, açılmaKoşulu: <condition>\`.`,
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// ÖNCEKİ KANONUN TANI METİNLERİ
//
//   Yeni omurgadan önce yazılmış tanıların cümleleri buraya TAŞINDI; hiçbirinin
//   metni değişmedi, yalnız yeri değişti. Düzey burada yazılmaz, çünkü bu kümede
//   aynı tanı farklı kapılarda farklı düzeyle üretilebilir ve düzeyi üreticinin
//   kendisi bilir; katalog cümleyi verir, üretici düzeyi ve konumu verir.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Ayrışan satırın bir yüzünü okunur kılar. Satır hiç yoksa ya da boşsa çıplak
 * tırnak kullanıcıya hiçbir şey söylemez; bu yüzden yokluk ve boşluk açıkça
 * cümleye yazılır. Metin katalogda yaşar, çünkü kullanıcı onu okur ve çevrilir.
 */
const ikizSatirYuzu = (p: TaniBaglami, onek: string, yok: string, bos: string): string => {
  if (b(p, `${onek}Yok`)) return yok;
  if (b(p, `${onek}Boş`)) return bos;
  return `«${a(p, `${onek}Metin`)}»`;
};

export const ONCEKI_TANI_METINLERI: Readonly<Record<string, OncekiTaniMetni>> = {
  // ── Bağımlılık grafı ──────────────────────────────────────────────────────
  "öz-bağımlılık": {
    mesaj: (p) => b(p, "dolaylı")
      ? `'${a(p, "kaynak")}', ${a(p, "kenar")} hedefi '${a(p, "hedef")}' kendi kapsayıcısı — genişleme kendini içeriyor (dolaylı öz-bağımlılık).`
      : `'${a(p, "kaynak")}' kendine ${a(p, "kenar")} — bir iş kendinden önce gelemez; sıra hesabı bu kenarı kuramaz.`,
    oneri: (p) => `Kenarı kaldır ya da gerçek öncülün KOD'unu yaz; kök iş ise bilinçli-bağımsız beyanı kullan: ${a(p, "kenar")}: [].`,
  },
  "kayıp-kenar": {
    mesaj: (p) => `'${a(p, "adım")}', '${a(p, "sahibi")}' Adımının meyvesini (${a(p, "hedef")}) referans alıyor ama ona bağımlı DEĞİL — kenar mı unuttun? Sıra hesabı bu bağı göremiyor.`,
    oneri: (p) => `Gerçek bir üretim-sırası bağıysa 'bağımlı: [ ${a(p, "sahibi")} ]' ekle; yalnız bilgi-bağıysa bu uyarıyı 'bağımlı: []' bilinçli-bağımsız beyanı susturmaz — referans'ı koru, kenarı bilinçli değerlendir.`,
  },
  "durum-tutarsızlığı": {
    mesaj: (p) => `'${a(p, "kod")}' tamamlandı ama öncülü '${a(p, "öncül")}' ${a(p, "öncülDurumu")} — öncül bitmeden iş bitmiş olamaz.`,
    oneri: (p) => `Ya '${a(p, "öncül")}' gerçekten bitmişse durumunu tamamlandı yap, ya '${a(p, "kod")}' durumunu geliştirmede'ye indir — plan gerçeği yansıtsın.`,
  },
  "kopuk-zincir": {
    mesaj: (p) => `'${a(p, "kaynak")}' düğümünün '${a(p, "kenar")}: ${a(p, "hedef")}' kenarı ÇÖZÜLMÜYOR — hedef hiçbir .sar'da tanımlı değil, zincir kopuk (sıra hesabı bu bağı göremez).`,
    oneri: (p) => `Hedefi düzelt: '${a(p, "hedef")}' bir yazım hatasıysa doğru KOD'u yaz; düğüm henüz doğmadıysa önce onu ilan et — kopuk kenar = yanlış yürütme sırası.`,
  },
  "döngüsel-bağımlılık": {
    mesaj: (p) => `'${a(p, "kod")}' bir bağımlılık döngüsünde — zincir sıralanamıyor (döngüyü kır).`,
    oneri: (p) => `Döngüyü kır: '${a(p, "kod")}' halkasındaki bağımlı/besler kenarlarından birini kaldır.`,
  },

  // ── Tema ve renk ──────────────────────────────────────────────────────────
  "geçersiz-renk": {
    mesaj: (p) => `Tema renk "${a(p, "ad")}" geçerli bir hex değil: "${a(p, "deger")}".`,
    oneri: () => `Hex renk bekleniyor: #RGB ya da #RRGGBB (örn. #1A1C1E).`,
  },
  "düşük-kontrast": {
    mesaj: (p) => `Tema "ana" ↔ "nötr" kontrast oranı ${a(p, "oran")}:1 — WCAG AA eşiği (4.5:1) altında.`,
    oneri: () => `Metin-zemin okunabilirliği için kontrastı ≥ 4.5:1 yap (koyu/açık farkını artır).`,
  },

  // ── Etmen yetki omurgası ──────────────────────────────────────────────────
  "rbac-yönetici-üretir": {
    mesaj: (p) => `Etmen "${a(p, "etmen")}": tür:yönetici 'üretir' kenarı taşıyamaz (akışı yönetir, üretmez)`,
    oneri: () => "üretimi bir uzman Etmen'e devret; yönetici yalnız koordine eder.",
  },
  "rbac-l5-paylaşık": {
    mesaj: (p) => `Etmen "${a(p, "etmen")}": yetki:L5 + bellek:paylaşık = HATA — denetçi izole olmalı (EBEDİ)`,
    oneri: () => "bellek: izole yap (L5 denetçi bağımsızlığı EBEDİ mühür).",
  },
  "rbac-l6-kalıcı": {
    mesaj: (p) => `Etmen "${a(p, "etmen")}": yetki:L6 kalıcı atanamaz (kurucu-vekili istisnai/geçici)`,
    oneri: () => "kalıcı Etmen için L1-L5 kullan; L6 yalnız geçici yükseltme.",
  },
  "rbac-apex-tekil": {
    mesaj: (p) => `${a(p, "sayı")} apex Etmen — apex TEKİL olmalı (ikinci apex = hata)`,
    oneri: () => "Tek apex orkestratör bırak; diğerlerini tür:yönetici/uzman yap.",
  },

  // ── Araç geçidi izinleri ──────────────────────────────────────────────────
  "gateway-izin-biçim": {
    mesaj: (p) => {
      if (a(p, "kusur") === "biçim") return `Etmen "${a(p, "etmen")}": mcpİzinleri girdisi '${a(p, "ham")}' biçimsiz — 'MCP-KOD:mod' bekleniyor`;
      if (a(p, "kusur") === "mod") return `Etmen "${a(p, "etmen")}": mcpİzinleri '${a(p, "ham")}' geçersiz mod taşıyor. Mod yalnız oku, yaz ya da çağır olabilir; '${a(p, "mod")}' bu üçünden biri değildir.`;
      return `Etmen "${a(p, "etmen")}": mcpİzinleri tanımsız araç '${a(p, "araç")}' — MCP/Araç düğümü yok`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "biçim") return "Her izni 'ARAÇ-KOD:mod' biçiminde yaz ve mod yerine oku, yaz ya da çağır kiplerinden birini koy.";
      if (a(p, "kusur") === "mod") return "Mod'u oku/yaz/çağır'dan seç.";
      return "Aracı bir MCP/Araç widget'ı olarak ilan et ya da KOD'u düzelt.";
    },
  },

  // ── Kural gövdesi, çatışma ve mühür ───────────────────────────────────────
  "katman-uyumsuz": {
    mesaj: (p) => {
      if (a(p, "kusur") === "niyet-koşullu") return `Kural "${a(p, "kod")}" niyet katmanında ama koşul: yazılmış — niyet katmanı ZORLANAMAZ (koşul yalnız zorlanan katmanlarda anlamlı).`;
      if (a(p, "kusur") === "katmansız") return `Kural "${a(p, "kod")}" koşul taşıyor ama katman beyanı yok — bu kuralı KİM zorlayacak belirsiz.`;
      return `Kural "${a(p, "kod")}" bilinmeyen katman: "${a(p, "katman")}".`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "niyet-koşullu") return "Koşul makinece zorlanacaksa katmanı değiştir: eşik ya da yapısal. Zorlanmayacaksa koşul'u kaldır — ne: metni prompt'a gider.";
      if (a(p, "kusur") === "katmansız") return "katman: ekle — yapısal (Denetçi, graf üstünde) · eşik (koşul çalışma anında değerlendirilir).";
      return "Geçerli katmanlar: yapısal (graf/Denetçi zorlar) · eşik (koşul motoru) · niyet (zorlanamaz — prompt'a gider).";
    },
  },
  "zorlanamayan-kural": {
    mesaj: (p) => `Kural "${a(p, "kod")}" ${a(p, "katman")} katmanı beyan etmiş ama koşul: yok — makine bu kuralı ZORLAYAMAZ.`,
    oneri: () => "Koşul ekle (örn. koşul: güven >= 0.7) ya da katmanı niyet yap (dürüstlük: kim zorluyor?).",
  },
  "düzyazı-koşul": {
    mesaj: (p) => `Kural "${a(p, "kod")}" makine-zorlamalı katman (${a(p, "katman")}) beyan etmiş ama koşulu serbest cümleyle yazılmış — motor serbest cümleyi değerlendiremez, bu koşul kendiliğinden ZORLANMAZ.`,
    oneri: () => `Bu kuralı motorun başka bir denetimi zaten zorluyorsa sorun yok — cümle o denetimi tarif eden meşru bir açıklamadır. Zorlayan yoksa iki seçenek var: koşulu motorun anlayacağı ifade diline çevir (örnek: karne.hata == 0) ya da katmanı niyet yap — niyet katmanı "bu kuralı makine değil insan/ajan gözetir" demektir.`,
  },
  "ebedi-ihlal": {
    mesaj: (p) => {
      if (a(p, "kusur") === "otorite") return `Kural "${a(p, "kod")}" ebedi: evet taşıyor ama otoritesi "${a(p, "otorite")}" — ebedi bayrağı YALNIZ anayasa kuralında olabilir.`;
      if (a(p, "kusur") === "arşiv") return `EBEDİ kural "${a(p, "kod")}" arşiv mühürlü "${a(p, "yol")}" dosyasında yaşıyor — ebedî kural taşıyan bir dosya arşiv mührü alamaz, çünkü ebedî kuralı graftan çıkarmak onu silmektir.`;
      if (a(p, "kusur") === "silinmiş") return `EBEDİ kural "${a(p, "kod")}" SİLİNMİŞ — mühürde var, hiçbir .sar'da yok (silmek de değiştirmektir).`;
      return `EBEDİ kural "${a(p, "kod")}" DEĞİŞTİRİLMİŞ — mühürlenen tanımdan sapmış (bu kural kilitli, kurucu bile değiştiremez).`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "otorite") return "Ya otorite: anayasa yap (ve Anayasa gövdesine taşı) ya da ebedi bayrağını kaldır.";
      if (a(p, "kusur") === "arşiv") return `Arşiv mührünü kaldır ya da ebedî kuralı canlı bir kaynak dosyasına taşıdıktan sonra dosyayı mühürle. Örnek: \`git mv "${a(p, "yol")}" "${a(p, "canlı")}"\`.`;
      if (a(p, "kusur") === "silinmiş") return "Kuralı geri getir; bilinçli kaldırıysa KARARLAR'a yaz + 'sarmal kilitle' ile mührü yenile.";
      return "Değişikliği geri al. Gerçekten değişecekse: bu bilinçli bir anayasa işlemidir — kuralı geri al, kararı KARARLAR'a yaz, sonra 'sarmal kilitle' ile YENİDEN mühürle (loglu override — FEL-4).";
    },
  },
  "koni-taşması": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) düğümüne ${a(p, "sayı")} kural düşüyor (eşik: ${a(p, "eşik")}) — bağlam boğulması (çok fazla kural tek düğüme yığılmış).`,
    oneri: (p) => `Kuralları birleştir ya da kapsamları daralt — ajan ${a(p, "sayı")} kuralı aynı anda taşıyamaz (koni şişer).`,
  },
  "ağırlık-toplamı": {
    mesaj: (p) => `Değerlendirme "${a(p, "kimlik")}" boyut ağırlıkları ${a(p, "toplam")} — toplam 1.00 olmalı.`,
    oneri: () => "Ağırlıkları 1.00'a tamamla — eksik/fazla ağırlık skoru sessizce çarpıtır.",
  },
  "eşik-sırası": {
    mesaj: (p) => a(p, "kusur") === "sıra"
      ? `Değerlendirme "${a(p, "kimlik")}" eşik bandı bozuk: "${a(p, "ad")}: ${a(p, "deger")}" öncekinden (${a(p, "onceki")}) küçük değil — bant azalan-monoton olmalı (her eşik bir öncekinden küçük).`
      : `Değerlendirme "${a(p, "kimlik")}" eşiği "${a(p, "ad")}: ${a(p, "deger")}" (0,1] aralığı dışında.`,
    oneri: (p) => a(p, "kusur") === "sıra"
      ? "Eşikleri büyükten küçüğe sırala (örn. kabul: 0.90 › kabulNotlu: 0.75 › …) — örtüşen/boşluklu bant aksiyonu belirsizleştirir."
      : "Skor eşikleri 0'dan büyük, en çok 1 olur.",
  },
  "kural-çatışması": {
    mesaj: (p) => {
      if (a(p, "kusur") === "çelişki") return `"${a(p, "kod")}" ile "${a(p, "öteki")}" çelişiyor: "${a(p, "yol")}" için ${a(p, "koşul")} ve ${a(p, "ötekiKoşul")} AYNI ANDA sağlanamaz (kapsam kesişiyor, otorite eşit).`;
      if (a(p, "kusur") === "daraltmıyor") {
        return `"${a(p, "alt")}" (${a(p, "altOtorite")}) "${a(p, "yol")}" üzerinde "${a(p, "üst")}" (${a(p, "üstOtorite")}) kuralını DARALTMIYOR — ` +
          `${a(p, "altKoşul")} aralığı ${a(p, "üstKoşul")} içinde kalmıyor (gevşetme/çelişki). ` +
          `Alt otorite üst kuralı yalnız daraltabilir: alt kural üst kuralın aralığı içinde kalır, genişletemez.`;
      }
      return `"${a(p, "kod")}" İKİ KEZ farklı tanımlanmış (satır ${a(p, "birinci")} ve ${a(p, "ikinci")}) — aynı kavram iki gövde, makine hangisine uysun?`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "çelişki") return "Birini düzelt ya da otoritelerini ayır (anayasa > politika > tercih) — eşit otoritede çelişki çözülemez.";
      if (a(p, "kusur") === "daraltmıyor") return `"${a(p, "alt")}" koşulunu üst kuralın içinde kalacak şekilde KATILAŞTIR (daraltma serbest) ya da üst kuralı değiştir — sessiz galibiyet yok.`;
      return "Tek tanım bırak — kopyayı sil ya da farklıysa KOD'unu ayır. (Eski sistemde RBAC iki modülde farklı tanımlıydı, kimse görmedi.)";
    },
  },
  "birleşim-çatışması": {
    mesaj: (p) => {
      const detay = a(p, "kusur") === "daraltmıyor"
        ? `alt otorite "${a(p, "alt")}" (${a(p, "altOtorite")}) üst kuralı "${a(p, "üst")}" (${a(p, "üstOtorite")}) daraltmıyor`
        : "otorite eşit, aralıklar ayrık — ikisi birden sağlanamaz";
      return `⊥ "${a(p, "kimlik")}" düğümüne uygulanan "${a(p, "kod")}" ile "${a(p, "öteki")}" kısıtları "${a(p, "yol")}" üzerinde BİRLEŞMİYOR (${detay}): ${a(p, "koşul")} ∧ ${a(p, "ötekiKoşul")} = mantıksal taban.`;
    },
    oneri: () => "İki kuraldan birinin koşulunu uyumlu aralığa çek ya da uygular bağlarından birini kaldır — çelişki sessizce çözülmez, spec yalan söyleyemez.",
  },
  "kural-ihlali": {
    mesaj: (p) => {
      switch (a(p, "kusur")) {
        case "giriş-ayrıştırılamıyor":
          return `Giriş dosyası (${a(p, "dosya")}) bilerek-hatalı işaretli ve AYRIŞTIRILAMIYOR — denetim yapılamaz (giriş dosyası projenin kaynağı-gerçeğidir, bozuk kalamaz).`;
        case "ad-kuralı":
          return `'${a(p, "yol")}' adı kurala aykırı — küçük ASCII olmalı (boşluk, diakritik, büyük harf yasak; ayraç alt-çizgi).`;
        case "girişsiz-dizin":
          // Cümle yalnız ÖLÇÜLEN durumu iddia eder: yolun bir kap olduğu
          // varsayımı, o yol gerçekten bir dizin olarak ölçülmedikçe kurulmaz.
          // BKM-DNT-A13: yol `--ana` bayrağından geldiğinde cümle de bayrağın
          // ne beklediğini söyler — "dizininde giriş dosyası yok" demek burada
          // yanlış olurdu, çünkü kullanıcı dizin değil bir DOSYA vermek istemişti.
          if (b(p, "disBeyan") && a(p, "hedef", "dizin") === "dizin") {
            return `'${a(p, "dizin")}' bir dizindir; \`--ana\` ise giriş ilanının kendisini, yani tek bir DOSYA yolunu bekler ve verilen yol dosya olmadığı için okuma hiç başlayamadı.`;
          }
          switch (a(p, "hedef", "dizin")) {
            case "dosya":
              return `'${a(p, "dizin")}' bir dosyadır, dizin değildir; proje denetimi ise giriş dosyasını bir dizinin içinde arar ve verilen yol dizin olmadığı için arama hiç başlayamadı.`;
            case "yok":
              return `'${a(p, "dizin")}' yolu diskte bulunamadı; denetim, var olmayan bir yolun içinde giriş dosyası arayamadığı için durdu.`;
            default:
              return `'${a(p, "dizin")}' dizininde giriş dosyası yok — her proje bir giriş dosyasıyla başlar. Beklenen ad: <varlık>_anadizin.sar (eski ana.sar da tanınır).`;
          }
        default:
          return `"${a(p, "ad")}" (${a(p, "kimlik")}) düğümünde şu kural ihlal edildi: ${a(p, "ihlal", `Kural "${a(p, "kod")}" ihlal edildi`)} [kural: ${a(p, "kod")}]`;
      }
    },
    oneri: (p) => {
      switch (a(p, "kusur")) {
        case "giriş-ayrıştırılamıyor":
          return "Giriş dosyasının söz-dizimini düzelt ya da bilerek-hatalı pragmasını kaldır — muafiyet fikstürler içindir, giriş için değil.";
        case "ad-kuralı":
          return `'${a(p, "ad")}' adını '${a(p, "onerilen")}' olarak değiştir.`;
        case "girişsiz-dizin":
          // BKM-DNT-A13: öneri, kullanıcının FİİLEN kullandığı bayrağı anar.
          // Ölçülen kusur şuydu: `--ana` ile var olmayan bir spec dosyası
          // verildiğinde öneri "var olan bir proje dizini ver" diyordu, oysa
          // kullanıcı dizin değil bir GİRİŞ DOSYASI vermişti ve bayrağın adı
          // önerinin hiçbir yerinde geçmiyordu; kullanıcı kendi komutunu
          // önerinin içinde bulamıyordu.
          if (b(p, "disBeyan")) {
            switch (a(p, "hedef", "dizin")) {
              case "dizin":
                return "`--ana` bir DOSYA bekler, dizin değil: giriş ilanının kendi yolunu ver (`--ana <varlık>_anadizin.sar`). Dizin üzerinde koşmak istiyorsan bayrağı hiç verme; denetim giriş dosyasını dizinin içinde kendisi arar.";
              case "yok":
                return "`--ana` ile verdiğin yol diskte yok: yazımını düzelt ya da bayrağı kaldır. Bayrak verilmediğinde denetim giriş dosyasını dizinin içinde desenle arar (`<varlık>_anadizin.sar`).";
              default:
                return "`--ana` ile verdiğin dosya bir giriş ilanı değil; ilanın hiyerarşi, raf ve teknoloji beyanlarını taşıdığından emin ol ya da bayrağı kaldır.";
            }
          }
          switch (a(p, "hedef", "dizin")) {
            case "dosya":
              return "Proje denetimini dosyanın bulunduğu dizine koş (`sarmal denetle <dizin>`); yalnız bu tek dosyayı denetlemek istiyorsan dosyayı doğrudan motora ver (`sarmal <dosya.sar>`), çünkü tek-dosya denetimi ayrı bir kiptir.";
            case "yok":
              return "Yolu düzelt ya da var olan bir proje dizini ver; denetim ancak diskte bulunan bir dizin üzerinde koşabilir.";
            default:
              return "Giriş dosyasını elle yazma, projeyi doğur: boş bir dizinde `sarmal doğuş <dizin>` komutu ya da MCP sunucusunun `dogus` aracı giriş dosyasını, ilk planı ve durum kaydını birlikte kurar. Dizin bir projenin alt klasörüyse denetimi projenin kök dizininde koştur.";
          }
        default:
          return `Kural koşulu: ${a(p, "koşul")} — bu düğümde sağlanmıyor.`;
      }
    },
  },
  "zorlanamayan-koşul": {
    mesaj: (p) => `Kural "${a(p, "kod")}" koşulu kapsamdaki ${a(p, "kapsamda")} düğümün HİÇBİRİNDE değerlendirilemedi (belirsiz)${b(p, "eşik") ? " — eşik koşulu; çalışma anında zorlanır" : " — sessizce geçilemez"}.`,
    oneri: () => "Koşuldaki alan yolunu kontrol et (düğüm.alan; türetilmiş .uzunluk ve Kural-argümanı ikamesi desteklenir).",
  },
  "mühürsüz-ebedi": {
    mesaj: (p) => `Ebedi kural "${a(p, "kod")}" mühürsüz — değişirse kimse fark edemez.`,
    oneri: () => "Mühürle: sarmal kilitle <dizin> — mühür sonrası her değişiklik ebedi-ihlal olur.",
  },
  "çıplak-adımlı-katman": {
    mesaj: (p) => b(p, "özet")
      ? `${a(p, "sayı")} Katman, Adımlarını doğrudan taşıyor; önerilen düzen bunları konu modüllerine (AltKatman) toplamak ve her Katmanın altına önce bir AltKatman, o kademenin altına da Adımları yerleştirmektir. Örnek: ${a(p, "örnekler")}${s(p, "sayı") > 3 ? " …" : ""}`
      : "Bu Katman, Adımları doğrudan taşıyor; önerilen düzen, iş parçalarını konu modüllerine (AltKatman) toplamak ve Katmanın altına önce bir AltKatman, o kademenin altına da Adımları yerleştirmektir.",
    oneri: (p) => b(p, "özet")
      ? "Adımları konularına göre AltKatman modüllerine gruplayabilirsin; ayrıntı dosya başına tekil denetimde görünür."
      : "Adımları konularına göre AltKatman() modüllerine gruplayabilirsin; her AltKatman bir konu dalıdır ve Adımlar onun altında yaşar.",
  },
  "mühür-kırık": {
    mesaj: (p) => `"çağır ${a(p, "hedef")}" mühürlü referansı KIRIK — hedefin güncel mührü ${a(p, "güncel")}, pinlenen ${a(p, "pin")} (hedef sessizce değişmiş).`,
    oneri: (p) => `Hedefteki değişiklik BİLİNÇLİYSE pini güncelle: @mühür:${a(p, "güncel")} (karar iziyle — FEL-4); değilse hedefi mühürlenen hâline geri al.`,
  },

  // ── Tek-dosya doğrulaması: belge, kimlik ve alan hijyeni ──────────────────
  "sahipsiz-belge": {
    mesaj: () => '"///" belge-yorumu altında bir düğüm yok — belge bloğu hemen altındaki düğüme bağlanır; altında düğüm olmayınca belge sahipsiz kalır ve hiçbir yüzeyde görünmez.',
    oneri: () => 'Bloğu, ait olduğu düğümün açılış satırının hemen üstüne taşı; bir düğüme ait olmayan serbest notsa "//" satır yorumuna çevir.',
  },
  "halefsiz-revize": {
    mesaj: (p) => `Karar "${a(p, "kod")}" revize damgalı ama halef göstermiyor — hükmü KİM güncelledi?`,
    oneri: () => "halef: K-nn ekle (hükmü güncelleyen karar) — damga+halef modeli (HZL-B01); halefsiz revize kör damgadır.",
  },
  "öneksiz-blok": {
    mesaj: (p) => `Blok kodu "${a(p, "kod")}" BLK içermiyor — tip, addan okunmuyor (panel/defter kimliği).`,
    oneri: () => "Kodu BLK- önekiyle kur (ör. BLK-SEF) — atıflar birlikte göçer; kimlik ilk bakışta okunur.",
  },
  "yinelenen-parametre": {
    mesaj: (p) => `"${a(p, "alan")}" bu düğümde ikinci kez yazılmış — motor İLK değeri okur, bu satırdaki değer sessizce yok sayılır.`,
    oneri: (p) => `İki "${a(p, "alan")}" satırından birini sil (ilki ${a(p, "ilkSatır")}. satırda) — aynı alan tek evde yaşar, ikinci yazım drift tohumudur.`,
  },
  "gayrimeşru-geçiş": {
    mesaj: (p) => a(p, "kusur") === "kanıtsız"
      ? `Son koşu COMPLETED (kanıtsız teslim) mühürlü ama durum "tamamlandı" — kanıtsız iş bitmiş ilan edilemez; bu terfi motorun arkasından elle yazılmış görünüyor.`
      : `Son koşu BLOCKED mühürlü ama durum "tamamlandı" — bloklu iş bitmiş İLAN EDİLEMEZ; bu geçiş motorun arkasından elle yazılmış görünüyor.`,
    oneri: (p) => a(p, "kusur") === "kanıtsız"
      ? "Koşuyu kanıt üretecek şekilde yeniden koştur — sicil kanıtlı VERIFIED mühür hem koşu kaydını hem 'tamamlandı'yı kendisi yazar; kanıt yoksa durumu doğrulanmamış'a geri al."
      : "Blokaj gerçekten çözüldüyse önce yeni bir koşu/karar kaydı düş (koşu: güncellensin), sonra tamamlandı yaz; çözülmediyse durumu bloklu'ya geri al.",
  },
  "doğrulanamayan-tanı-iddiası": {
    mesaj: (p) => `Kural "tanı: ${a(p, "kod")}" iddia ediyor ama motorun tanı sicilinde böyle bir kapı YOK — "motorda" iddiası doğrulanamıyor.`,
    oneri: () => "Kapı gerçekten varsa sicile ekle (cekirdek/src/tani-sicili.ts — nöbet testi kaynak taramasıyla tutar); yoksa iddiayı kaldır — kural katman:niyet olarak dürüst yaşar.",
  },
  "dayanaksız-kural": {
    mesaj: (p) => b(p, "özet")
      ? `⚖️ Bu dosyada ${a(p, "sayı")} kural dayanak: kenarı taşımıyor (${d(p, "adlar").slice(0, 4).join(" · ")}${d(p, "adlar").length > 4 ? ` · +${d(p, "adlar").length - 4} daha` : ""}) — metin anması yapısal bağ değildir, kenar küme-eşleme oturumunda yazılır`
      : `⚖️ Kural "${a(p, "kod")}", onu doğuran Karar'a henüz makinenin okuyabildiği bir dayanak: bağıyla bağlanmamış — metindeki K-XX yalnız bir anmadır.`,
    oneri: (p) => b(p, "özet")
      ? "Her kurala dayanak: K-nn ekle (kuralı hangi kararın doğurduğunu söyler); bilinçli dayanaksızlık ise gerekçesiyle beyan edilir."
      : `Doğuran Karar'ı doğrula ("bu kuralı ben doğurdum" demeli), sonra tekse dayanak: K-XX, birden çoksa dayanak: [ K-XX, … ] yaz; doğuran karar yoksa bilinçli beyan: dayanaksız: "gerekçe metni".`,
  },
  "aile-geçersiz": {
    mesaj: (p) => `"Tip ${a(p, "ad")}" bilinmeyen bir aileye konmuş: "${a(p, "aile")}".`,
    oneri: (p) => `Geçerli aileler: ${d(p, "aileler").join(" · ")}.`,
  },
  "tarif-eksik": {
    mesaj: (p) => `"${a(p, "ad")}" tipinin açıklaması yok — 'ne:' alanı boş; kodu yazacak AI bu kavramı anlayamaz.`,
    oneri: (p) => `Gövdeye ekle, parantezin içine değil. Örnek: \`Tip ${a(p, "ad")}( ) { ne: "bu kavram nedir, tek cümle" }\`.`,
  },
  "ad-biçimi": {
    mesaj: (p) => a(p, "kusur") === "parametre"
      ? `Parametre adı küçük harfle başlamalı: "${a(p, "ad")}".`
      : `Tip adı büyük harfle başlamalı: "${a(p, "ad")}".`,
    oneri: (p) => a(p, "kusur") === "parametre"
      ? `"${a(p, "onerilen")}" yaz — parametre adları küçükHarfle başlar.`
      : `"${a(p, "onerilen")}" yaz — tip adları BüyükHarfle, parametre adları küçükHarfle başlar.`,
  },
  "kod-ilk-değil": {
    mesaj: (p) => `"${a(p, "ad")}" için 'kod' ${a(p, "sıra")}. sırada — 'kod' her zaman İLK parametre olmalı ki kimlik ilk bakışta okunsun.`,
    oneri: () => "'kod:' parametresini parantezin başına taşı.",
  },
  "belge-yanlış-düğüm": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) belge-eksik görünüyor AMA içindeki "${a(p, "çocukAd")}" (${a(p, "çocukKimlik")}) bir belge bloğu taşıyor — belge YANLIŞ düğüme bağlanmış (belge, ait olduğu düğümden hemen önce gelir; içine konursa ilk çocuğa bağlanır).`,
    oneri: (p) => `Belge bloğunu "${a(p, "ad")}"in açılış satırından HEMEN ÖNCEsine taşı (-->| ## ${d(p, "bölümler").join(" · ## ")} |<-- sonra ${a(p, "ad")}( … )) — gövdenin { } içine değil.`,
  },
  "geçersiz-enum": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) — "${a(p, "alan")}" için bilinmeyen değer: "${writtenValue(p)}".`,
    oneri: (p) => `Geçerli değerler: ${d(p, "izinli").join(" · ")}.`,
  },
  "geçersiz-tür": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) — "${a(p, "alan")}" alanı ${yc(p, "tr")}; yazılan değer: "${writtenValue(p)}".`,
    oneri: (p) => `Bu alan ${a(p, "tür")} türünde olmalı.`,
  },
  "eksik-alan": {
    mesaj: (p) => b(p, "enAzBiri")
      ? `"${a(p, "ad")}" (${a(p, "kimlik")}) en az bir yüz taşımalı: ${a(p, "secenekler")}.`
      : `"${a(p, "ad")}" (${a(p, "kimlik")}) zorunlu alan eksik: ${d(p, "eksikler").map(eksikAdi(p, "tr")).join(" · ")}.`,
    oneri: (p) => b(p, "enAzBiri")
      ? "Bu gruplardan birini tam ver."
      : `${a(p, "ad")} için bu alanlar zorunludur.`,
  },
  "ham-renk": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) — "${a(p, "alan")}" ham hex taşıyor: "${a(p, "deger")}". Renk niyeti ROL ile ifade edilir, DEĞER teknoloji temasında yaşar.`,
    oneri: () => "Tema rolü kullan (birincil · ikincil · vurgu · hata · yüzey · arkaplan · nötr — kanon: temaRolleri.renk); hex değeri Tema'nın 'dosya:' beyanındaki teknoloji temasına taşı.",
  },
  "açık-hatırlatıcı": {
    mesaj: (p) => b(p, "özet")
      ? `🔔 ${a(p, "sayı")} açık/kararlaşmış hatırlatıcı (❗${a(p, "açık")} açık · ➡️${a(p, "kararlaşmış")} kararlaşmış) — hepsi görünür, tek özet. Örnek: ${a(p, "örnek")}${s(p, "sayı") > 3 ? " …" : ""}`
      : `❗ Açık hatırlatıcı (${a(p, "kimlik")}): ${a(p, "ne", "")}`,
    oneri: (p) => b(p, "özet")
      ? "Hedef aktifleştiğinde hatırlatıcı koniyle birlikte 🔔 Bağlı Hatırlatıcılar panelinde kendiliğinden görünür. Kararı verdiğinde durum alanına kararlaştı yaz ve hatırlat: ADIM-KOD alanıyla kaydı zincire bağla; iş bittiğinde durumu tamamlandı yap. Kayıtlara tek tek bakmak için sarmal gezin <hatırlatıcının kodu> komutunu koştur."
      : "Hedef aktifleştiğinde hatırlatıcı koniyle birlikte kendiliğinden gelir. Kararı verdiğinde durum alanına kararlaştı yaz ve hatırlat: ADIM-KOD alanını ekle; kayıt böylece zincire girer. İş bittiğinde durumu tamamlandı yap.",
  },
  "kararlaşmış-hatırlatıcı": {
    mesaj: (p) => `❗➡️ Kararlaşmış hatırlatıcı (${a(p, "kimlik")})${p["hedef"] ? ` — zincirdeki Adım: ${a(p, "hedef")}` : " — HEDEFSİZ (zincire girmemiş!)"}: ${a(p, "ne", "")}`,
    oneri: () => "Üç geçerli yol vardır. Birincisi, işi mevcut bir Adıma eklemektir. İkincisi, araya yeni bir Adım açmaktır. Üçüncüsü, hedef zaten tamamlandıysa hatırlatıcının kodunu ANINDA güncellemektir ve Sarmal zinciri kendisi hizalar. İş zincirde bittiğinde durum alanına tamamlandı yaz.",
  },
  "politika-dayanaksız": {
    mesaj: (p) => `⚓ Politika (${a(p, "kimlik")}) hiçbir karara yaslanmıyor — hangi KARAR bu politikayı doğurdu?`,
    oneri: () => 'dayanak: K-nn ekle (KARARLAR kaydına bağ) — yönetişim izi izlenebilir olsun.',
  },
  "beceri-terfisi": {
    mesaj: (p) => `🟡 Bellek dersi terfi bekliyor (${a(p, "kimlik")}): ${a(p, "ne", "")}`,
    oneri: () => "Bu dersi Beceri'ye (skill) dönüştür ve bir kenara bağla (Etmen/Adım) — sonra terfi: tamamlandı.",
  },
  "geliştirmede-çapa": {
    mesaj: (p) => `🚧 Geliştirmede (${a(p, "kimlik")}): ${a(p, "ne", "")}`,
    oneri: () => `Bu satır bir hata değil, aktif işin işaretidir — şu an bu Adım üzerinde çalışılıyor. İş bitince durum: tamamlandı yap. ${STATUS_GATE.tr}`,
  },
  "bloklu-çapa": {
    mesaj: (p) => `⛔ Bloklu (${a(p, "kimlik")}): ${a(p, "ne", "")} — orkestratör koşusu bu Adımı bloklu mühürledi (kabul ölçütü karşılanmadı).`,
    oneri: () => "koşu: kaydındaki bulguları gider ve Adımı yeniden koştur; koşu kabul edilince durum: tamamlandı olur.",
  },
  "doğrulanmamış-çapa": {
    mesaj: (p) => `🟠 Doğrulanmamış (${a(p, "kimlik")}): ${a(p, "ne", "")} — iş teslim edildi ama bağımsız kanıt (koşum sicili) henüz yok.`,
    oneri: () => "Koşuyu kanıt üretecek şekilde yeniden koştur — sicil kanıtlı VERIFIED mühür 'tamamlandı'yı kendisi yazar; elle 'tamamlandı' yazımı yaz-anında reddedilir.",
  },
  "geçersiz-durum": {
    mesaj: (p) => `"Adım" (${a(p, "kimlik")}) bilinmeyen durum: "${writtenValue(p)}".`,
    oneri: () => "Geçerli değerler: beklemede · geliştirmede · tamamlandı · doğrulanmamış · bloklu.",
  },
  "bilinmeyen-tip": {
    mesaj: (p) => `"${a(p, "ad")}" diye bir tip yok.`,
    oneri: (p) => p["yakin"]
      ? `Bunu mu demek istedin: "${a(p, "yakin")}"? (Geçerli tipleri \`siniflama\` aracı listeler. Kendi tipini tanımla: Tip ${a(p, "ad")}( ... ).)`
      : `Geçerli tipleri \`siniflama\` aracı listeler. Kendi tipini tanımla: Tip ${a(p, "ad")}( ... ).`,
  },
  "derin-dal": {
    mesaj: () => "AltKatman zinciri üç kademeyi aştı — dal 4+ seviye derinleşti. Bu derinlik gerekli mi?",
    oneri: () => "Gerekliyse böyle kalsın (bilgi cezasızdır); değilse en içteki AltKatman'ın Adımlarını üste al — yapı yalınlaşır.",
  },
  "izinsiz-sarma": {
    mesaj: (p) => {
      const e = a(p, "ebeveyn"), c = a(p, "çocuk");
      switch (a(p, "kusur")) {
        case "ilan-dışı":
          return `İzin verilmeyen yerleşim: "${e}" (Tip ilanına göre) içinde "${c}" olamaz. İlan edilen çocuklar: ${d(p, "izinli").join(" · ")}.`;
        case "ilansız-yaprak":
          return `İzin verilmeyen yerleşim: "${e}" içerir: ilan etmemiş — yaprak sayılır, çocuk saramaz. (İlana «içerir: [${c}]» ekle.)`;
        case "yüzey-dışı":
          return `İzin verilmeyen yerleşim: Yüzey düzen widget'ı ("${e}") yalnız yüzey widget'ı sarar; "${c}" yüzey değil.`;
        case "yaprak":
          return `İzin verilmeyen yerleşim: "${e}" bir yaprak (Metin/Düğme/Görsel/İkon) — çocuk widget saramaz.`;
        case "sarmaz":
          return `İzin verilmeyen yerleşim: "${e}" çocuk widget sarmaz.`;
        default:
          return `İzin verilmeyen yerleşim: "${e}" içinde "${c}" olamaz. İzinli çocuklar: ${d(p, "izinli").join(" · ")}.`;
      }
    },
    oneri: (p) => {
      if (a(p, "çocuk") === "Mekanizma") {
        return "Mekanizma plana gömülmez — üst-düzeye (ortak/mekanizma rafına) taşı; kullanan Adım 'bağımlı: MEK-…' ile REFERANS versin (bir kez ilan, her yerden bağ).";
      }
      const ebeveynler = [...d(p, "ebeveynler"), ...(b(p, "yuzeyDuzeni") ? [ORTAK_TANI_METINLERI.yuzeyDuzeniEbeveyni({})] : [])];
      return ebeveynler.length ? `"${a(p, "çocuk")}" şuraya konur: ${ebeveynler.join(" · ")}.` : undefined;
    },
  },

  // ── Proje kapısı: disk, omurga ve kuruluş ─────────────────────────────────
  "beyansız-yapı": {
    mesaj: (p) => `'${a(p, "ad")}/' diskte var ama ${a(p, "giriş")}'da ilan edilmemiş — açılan her klasör giriş dosyasında bildirilmelidir; ilansız yapı zamanla plandan kopar.`,
    oneri: (p) => `${a(p, "giriş")}'a ekle: Kitaplık( kod: KTP-…, yol: "${a(p, "ad")}/", ne: "…" ) — ya da klasörü kaldır.`,
  },
  "ilansız-gövde": {
    mesaj: (p) => {
      const ornek = d(p, "örnekler").join(", ");
      const artan = s(p, "artan") > 0 ? ` ve ${s(p, "artan")} dosya daha` : "";
      return b(p, "kök")
        ? `Çalışma alanının kökünde ilanı bulunmayan ${a(p, "sayı")} kaynak dosyası yaşıyor (${ornek}${artan}). Kök klasör ağacını beyan eder, gövde toplamaz; bu yüzden bu dosyaların varlığını ${a(p, "giriş")} hiç bilmiyor ve zamanla plandan kopuyorlar.`
        : `'${a(p, "yer")}/' bir kitaplıktır ve kitaplıkta raflar durur; buna karşılık burada ilanı bulunmayan ${a(p, "sayı")} kaynak dosyası doğrudan yaşıyor (${ornek}${artan}). Kitaplığın ilanı bu gövdeleri kapsamaz, çünkü kitaplık yalnız raf taşımaya beyan edilmiştir.`;
    },
    oneri: (p) => b(p, "kök")
      ? `Bu gövdeleri toplayacak rafı ${a(p, "giriş")} dosyasında ilan et ve dosyaları oraya taşı; kökün altına çıplak Raf yazılmaz, çünkü raf Kitaplığın İÇİNDE yaşar. Örnek: \`Kitaplık( kod: KTP-…, yol: "…/", ne: "bu kitaplığın neyi topladığı" ) { Raf( kod: RAF-…, yol: "…/", ne: "bu rafın neyi topladığı" ) }\`. Gövde bu ağaca ait değilse dışına çıkar; ilanı senin yerine motor yazmaz, çünkü bir gövdenin hangi rafa ait olduğu bir niyet kararıdır.`
      : `Kitaplığın İÇİNE gövdeyi toplayacak bir raf ilan et ve dosyaları oraya taşı; rafın yolu kitaplığa GÖREDİR, kitaplığın adını rafa yeniden yazma. Örnek: \`Kitaplık( kod: KTP-…, yol: "${a(p, "yer")}/" ) { Raf( kod: RAF-…, yol: "…/", ne: "bu rafın neyi topladığı" ) }\`. Gövde başka bir yere aitse kitaplığın dışına çıkar; ilanı senin yerine motor yazmaz, çünkü bir gövdenin hangi rafa ait olduğu bir niyet kararıdır.`,
  },
  "teknolojisiz-yüzey": {
    mesaj: (p) => `${a(p, "yüzey")} ilan edilmiş ama proje hiçbir teknoloji seçmemiş — teknoloji seçilmeden ekran/uç doğamaz.`,
    oneri: () => 'Önce köke bir Takım kur (ör. Takım( kod: TAKIM-ONYUZ, ne: "önyüz yığını", bağımlı: [ FLUTTER ] )) — şablon: sarmal başla proje.',
  },
  "yer-uyuşmazlığı": {
    mesaj: (p) => `'${a(p, "kod")}' kanonik yerinde değil: '${a(p, "beklenen")}' olmalı, diskte '${a(p, "gerçek")}'.`,
    oneri: (p) => `Dosyayı '${a(p, "gerçek")}' konumundan kanonik yeri olan '${a(p, "beklenen")}' konumuna taşı; kod kanundur ve klasör onun aynasıdır (FEL-3: dosya yapısı beyandan türer).`,
  },
  "harf-farkı": {
    mesaj: (p) => `'${a(p, "yol")}' ilan edilmiş; diskte yalnız BÜYÜK/küçük harf farkıyla eşleşen bir ${a(p, "tür")} var — macOS bunu aynı sayar, Linux "dosya yok" der (çapraz-platform kırılması).`,
    oneri: () => "Diskteki adı ilana birebir eşitle (git mv ile — büyük/küçük harf değişikliği macOS'ta iki adımlı olabilir).",
  },
  "kayıp-yapı": {
    mesaj: (p) => p["diskte"] === undefined
      ? `'${a(p, "yol")}' ana.sar'da ilan edilmiş ama diskte yok.`
      : `'${a(p, "yol")}' ${a(p, "tür")} olarak ilan edilmiş ama diskte ${a(p, "diskte")}.`,
    oneri: (p) => p["diskte"] === undefined
      ? "İskeletçiyle üret: sarmal <ana.sar> --iskelet <hedef> — ya da ilanı kaldır."
      : "Diskteki türü ilana uydur (ya da ilanı düzelt).",
  },
  "bildirilmemiş-dosya": {
    mesaj: (p) => `'${a(p, "yol")}' diskte var ama ana.sar'da ilan edilmemiş (yetim ${a(p, "tür")}).`,
    oneri: () => "Giriş dosyasına ilan et; standart araç-zinciri iziyse (config/scaffold/üretilen) sahibi teknolojiye `ayakizi:` beyan et; omurgaya ait değilse dışına taşı ya da sil.",
  },
  "doğuş-eksik": {
    mesaj: (p) => `"${a(p, "plan")}" plan düğümü var ama dosyada projenin kuruluş iskeleti (doğuş omurgası) görünmüyor — ne giriş dosyasına çağır köprüsü ne bir Teknoloji/Takım bağı var; plan, temeli atılmamış bir projeye yazılıyor olabilir.`,
    oneri: () => "Önce <varlık>_anadizin.sar + Teknoloji/Takım ilan et (şablon: sarmal başla) ve planın Katmanını `takım:` ile onu yürüten Takıma, Takım yoksa `kullanır:` ile tek bir Teknolojiye bağla; anadizinli projedeysen bütünü `sarmal denetle <dizin>` ile denetle.",
  },
  "doğuş-sırası": {
    mesaj: (p) => `Projede plan düğümü ('${a(p, "plan")}') var ama hiçbir dosyada TEKNOLOJİ omurgası yok: ne bir Teknoloji ya da Takım ilanı ne de onlara giden bir çağır köprüsü bulunuyor. Anadizindeki Proje kökü tek başına omurga sayılmaz, çünkü teknolojisi ilan edilmemiş bir projede plan hangi yığın üzerinde yürüyeceğini söyleyemez. Kuruluş sırası şudur: önce teknoloji ilanı, sonra plan.`,
    oneri: () => "Önce <varlık>_anadizin.sar + Teknoloji/Takım ilan et (şablon: sarmal başla); planın Katmanını `takım:` ile onu yürüten Takıma, Takım yoksa `kullanır:` ile tek bir Teknolojiye bağla. Anadizinli projedeysen bütünü `sarmal denetle <kök>` ile denetle (fragman tek başına değil).",
  },
  "olgunluk-onayı": {
    mesaj: (p) => `🔒 Plan olgun görünüyor (${a(p, "adımSayısı")} Adım koni-dolu, kod HENÜZ başlamamış) — planlamadan kodlamaya geçiş anı. Kodlamaya başlamadan İNSAN OLGUNLUK ONAYI al ("plan hazır, koda geçebiliriz"). Motor hatırlatır, KESMEZ.`,
    oneri: () => "Planı son kez gözden geçir ve üç soruyu yanıtla: koni tam mı, denetim temiz mi, Teknoloji sürümleri kilitli mi? Üçü de evetlendikten sonra insan onayını al ve ilk Adımı ŞEF'e vererek kodlamaya geç. Olgunlaşmamış plan üstüne yazılan kod, plandan kopuşla biter.",
  },
  "ad-ayracı": {
    mesaj: (p) => `Dosya adında tire var ('${a(p, "ad")}') — Sarmal dosya adlarında ayraç alt-çizgidir.`,
    oneri: (p) => `Yeniden adlandır: ${a(p, "onerilen")} (atıflarıyla birlikte).`,
  },
  "kenar-metin": {
    mesaj: (p) => a(p, "kusur") === "kapsayıcı-alan"
      ? `'${a(p, "kenar")}' bir KENARDIR — KOD ister, metin bulundu: "${a(p, "metin", "")}". Bağımlı olduğun düğümün KOD'u ne?`
      : `'${a(p, "kenar")}' bir KENARDIR — KOD ister, metin bulundu: "${a(p, "metin", "")}". Tırnaklı hedef çözülmez, bağ kurulmaz.`,
    oneri: (p) => a(p, "kusur") === "kapsayıcı-alan"
      ? `${a(p, "kenar")}: [KOD] yaz — motor DAG'da takip etsin; anlatı sınır/görev'e. Yapıştır-düzelt: hedef henüz ilansızsa önce düğümünü ilan et (örn. Kod( kod: KOD-X, dosya: "yol/dosya.ts", ne: "🍎 …" )), sonra ${a(p, "kenar")}: [ KOD-X ]. ayrıntı: sarmal ogret uretir-kenari.`
      : `Tırnakları kaldır (${a(p, "kenar")}: ${a(p, "onerilenHedef")}) — hedef gerçek bir düğüm KOD'u olsun; anlatı sınır/görev alanlarına. Yapıştır-düzelt (dosya yolu vakası): önce Kod( kod: KOD-X, dosya: "yol/dosya.ts", ne: "🍎 …" ) ilan et, sonra ${a(p, "kenar")}: [ KOD-X ] yaz. ayrıntı: sarmal ogret uretir-kenari.`,
  },
  "kırık-referans": {
    mesaj: (p) => {
      switch (a(p, "kusur")) {
        case "meyve": return `'üretir: ${a(p, "hedef")}' meyvesi hiçbir yerde ilan edilmemiş.`;
        case "ileri-bağlama": return `'hatırlat: ${a(p, "hedef")}' hedefi henüz doğmamış (ileri-bağlama).`;
        case "çağır": return `'çağır ${a(p, "hedef")}' çözülmüyor — bu KOD hiçbir .sar'da tanımlı değil.`;
        // ORK-4 üç durumlu okunuş (KPS-ADA-A01): ad alanı ölçülebiliyorsa hedef
        // gerçekten kırıktır; ölçülemiyorsa atıf kırık değil MUAFTIR ve muafiyet
        // burada adıyla söylenir — sessiz yeşil geçiş yoktur.
        case "ad-alanı-kırık": return `'${p.kenar ? `${a(p, "kenar")}: ` : "çağır "}${a(p, "hedef")}' hedefi GERÇEKTEN kırık — ad alanı '${a(p, "adAlani")}' çözüldü, fakat yerel KOD o Projenin kapsamında ilan edilmemiş.`;
        case "ad-alanı-ölçülemez": return `'${p.kenar ? `${a(p, "kenar")}: ` : "çağır "}${a(p, "hedef")}' hedefi bu kökten ÖLÇÜLEMEZ — ad alanı '${a(p, "adAlani")}' ne yüklü evrende bir Proje kodu ne de çatı ilanında duyurulmuş bir kardeş kök; atıf kırık sayılmadı, MUAF bırakıldı.`;
        default: return `'${a(p, "kenar")}: ${a(p, "hedef")}' hedefi çözülmüyor — bu KOD hiçbir .sar'da tanımlı değil.`;
      }
    },
    oneri: (p) => {
      switch (a(p, "kusur")) {
        case "meyve": return `İstersen '${a(p, "hedef")}' için bir Ürün 🍎 widget'ı ilan et (izlenebilirlik).`;
        case "ileri-bağlama": return "Hedef Adım doğunca kendiliğinden bağlanır; istersen şimdi ilan et.";
        case "ad-alanı-kırık": return `Kardeş kökte '${a(p, "hedef")}' yazımını doğrula: KOD'u düzelt ya da hedefi o Projede ilan et; arşiv ve sonra mühürlü dosyalardaki tanımlar okunmaz (MIM-3.4).`;
        case "ad-alanı-ölçülemez": return `Muafiyet sessiz kalmasın diye bildirildi: denetimi çatı kökünden koştur ya da '${a(p, "adAlani")}' kökünü çatı ilanına Kitaplık olarak ekle; o zaman hedef gerçekten doğrulanır.`;
        default: return `'${a(p, "hedef")}' tanımını içeren .sar'ı projeye ekle — ya da KOD'u düzelt.`;
      }
    },
  },
  "karşılıksız-metin-atfı": {
    mesaj: (p) => `'${a(p, "kod")}' bir kod gibi yazılmış ama hiçbir .sar'da tanımlı değil — ${b(p, "belgede") ? "belge" : "kod yorumu"} çözülmeyen bir kimliğe atıf yapıyor.`,
    oneri: (p) => `'${a(p, "kod")}' hâlâ yaşıyorsa tanımını ilan et; adı değiştiyse metni güncelle; geçmişi anlatıyorsa (bayat atıf) bu bilgi doğaldır.`,
  },
  "kırık-halef": {
    mesaj: (p) => `Karar "${a(p, "kod")}" revize damgası taşıyor ve halefi olarak "${a(p, "halef")}" kararını gösteriyor, fakat böyle bir Karar tanımlı DEĞİLDİR; atıf karşılıksız kalmıştır.`,
    oneri: () => "halef: değerini hükmü güncelleyen gerçek bir Karar KOD'una düzelt (ya da revize damgasını kaldır).",
  },
  "halef-döngü": {
    mesaj: (p) => `Karar "${a(p, "kod")}" halef zinciri DÖNGÜ oluşturuyor; zincir şu kararları sırayla izleyip başladığı yere dönüyor: ${d(p, "zincir").join(", ")}. Bu yüzden güncel hüküm belirsizdir.`,
    oneri: () => "Zincir yürürlükteki (revize-olmayan) bir kararda BİTMELİ; fazla halef damgasını kaldır ya da doğru halefi göster.",
  },
  "yinelenen-kod": {
    mesaj: (p) => `KOD "${a(p, "kod")}" aynı varlığın içinde ${a(p, "sayı")} kez tanımlı (${d(p, "dosyalar").join(" · ")}) — kimlik bir varlığın içinde TEKİL olmalı.`,
    oneri: () => "Tek sahibi bırak; diğer kullanım yerleri `çağır KOD` ile bağlansın. Ayrı bir varlığın aynı adı taşıması çakışma değildir; sınır varlıktır, tarama kapsamı değil.",
  },
  "kırık-koşar": {
    mesaj: (p) => `"Döngü" (${a(p, "kimlik")}) koşar hedefi '${a(p, "hedef")}' hiçbir yerde ilan edilmemiş — bu döngü koşulamaz.`,
    oneri: (p) => `Hedef Adım'ı ilan et (kod: ${a(p, "hedef")}) ya da listeden çıkar — koşucu şu an yalnızca Adım'ları çalıştırır.`,
  },
  "durunca-sözlüğü": {
    mesaj: (p) => `"Döngü" (${a(p, "kimlik")}) durunca koşulu koşucunun tanıdığı sözlükte değil: "${a(p, "ham")}" — koşucu bunu değerlendiremez.`,
    oneri: () => "Tanınan kalıplar: karne.hata == 0 · karne.uyari <= N · durum(KOD) == tamamlandı.",
  },
  "kapsayıcı-kenar": {
    mesaj: (p) => `'${a(p, "ad")}' bir KAPSAYICIDIR — kenar (${a(p, "kenar")}) yalnız Adım'da beyan edilir; kapsayıcının sırası çocuklarından hesaplanır.`,
    oneri: () => "Kenarı ilgili Adıma indir. Kenarın hedefi bir kapsayıcı olabilir; bağımlı: [BLOK-KODU] yazdığında motor bağı yapraklara kendisi genişletir. Bu kademede yalnız Katmanın Takım ve Teknoloji bağı serbesttir.",
  },
  "yanlış-alan": {
    mesaj: () => "KOD listesi taşıyan kenarın adı 'bağımlı'dır — 'bağımlılık' diye bir alan yok (sıra, bağımlı kenarından hesaplanır).",
    oneri: () => "Alan adını `bağımlı:` yap — liste o kenarda DAG'a girer.",
  },
  "gizli-bağımlılık": {
    mesaj: (p) => `Düzyazı 'bağımlılık' metninin içinde çözülür KOD gizli: ${d(p, "gizli").join(", ")} — motor bu bağı bağımlılık grafında TAKİP EDEMEZ; bağımlılık mekaniktir, kenarla beyan edilir.`,
    oneri: (p) => `bağımlı: [${d(p, "gizli").join(", ")}] kenarına çevir; kalan anlatıyı sınır/görev'e taşı.`,
  },
  "bağımlılık-mekanik": {
    mesaj: () => "Bağımlılıkta niyet ifade edilmez — mekaniktir: bağlı olduğun düğümün kodu ne?",
    oneri: () => "bağımlı: [KOD] yaz; KOD yoksa bu bir bağımlılık değildir — anlatıyı sınır/görev'e taşı.",
  },
  "tek-çocuk-kapsayıcı": {
    mesaj: (p) => a(p, "kusur") === "tek-katman"
      ? "Bu Faz tek bir Katman taşıyor ve Katman bir Blok gövdesine sarılmamış. Katman bir iş gövdesinin teknoloji dilimidir; Faz ile Katman arasındaki Blok kademesi atlanamaz (MIM-1)."
      : "Bu Faz (zaman dilimi) tek bir Blok taşıyor. Bu bir kusur değildir ve Faz atlanamaz, çünkü hiçbir Blok Fazsız yaşamaz (MIM-1.2); gözlem yalnız Fazın kapsamını gözden geçirmen için yazılır.",
    oneri: (p) => a(p, "kusur") === "tek-katman"
      ? "Katmanı bir Blokun gövdesine sar. Örnek: `Faz( kod: FAZ-… ) { Blok( kod: BLK-… ) { Katman( kod: KAT-… ) { … } } }`."
      : "Faz gerçekten tek bir iş gövdesi taşıyorsa olduğu gibi bırak; dönemin öteki işleri varsa onları aynı Fazın gövdesine yeni Bloklar olarak yaz. Fazı kaldırıp Bloku köke alma: Fazsız Blok `fazsız-blok` hatası verir.",
  },
  "rafsız-anadizin": {
    mesaj: (p) => `'${a(p, "kök")}' kökü hiçbir klasör yapısı İLAN ETMİYOR (raflar/Kitaplık/Raf yok) — yapı önce ilan edilir; ilansız yapıda üretilen her dosyanın yeri TAHMİN olur.`,
    oneri: () => 'Köke raf ilanı ekle (raflar: { belge: "açıklama" } ya da Kitaplık/Raf düğümleri) — şablon: sarmal başla proje; plan-yalnız erken evredeysen bile hedef yapıyı şimdi ilan et.',
  },
  "anadizin-plan-karışması": {
    mesaj: (p) => `'${a(p, "kök")}' anadizin kökü doğrudan '${a(p, "bulunan")}' plan düğümünü içeriyor. Anadizin MİMARİ çizer ve Kitaplık, Raf ile yol ilanlarını taşır; Faz kademesinden Blok, Katman ve Adım kademelerine inen plan ise işin Kitaplığı içindeki plan rafında, yani is/plan/ altında, AYRI bir .sar dosyasında yaşar. Kuruluş kuralı şudur: önce anadizin mimariyi çizer, plan sonra ayrı dosyada büyür.`,
    oneri: () => 'Plan düğümlerini is/plan/ altında ayrı .sar\'a taşı; rafı Kitaplığın İÇİNDE ilan et, çünkü kökün altına çıplak Raf yazılmaz (Kitaplık( kod: KTP-IS, yol: "is/" ) { Raf( kod: RAF-PLAN, yol: "plan/" ) }). Şablon: sarmal başla proje.',
  },
  "kavuşumsuz-paralellik": {
    mesaj: (p) => `'${a(p, "kod")}' (${d(p, "takımlar").join("+")}) farklı takımın Adımına ('${a(p, "hedef")}' · ${d(p, "hedefTakımları").join("+")}) DOĞRUDAN bağımlı — ön/arka birbirine zincirlendi, paralel koşamaz; kavuşum Sözleşme üzerinden olmalı.`,
    oneri: (p) => `Ortak bir Sözleşme ilan et (SZL-…); '${a(p, "hedef")}' onu üretir/referans versin, '${a(p, "kod")}' ona bağlansın — doğrudan Adım kenarı kalkar, iki taraf paralel koşar (önce sözleşme yaklaşımı).`,
  },
  "silo-blok": {
    mesaj: (p) => `'${a(p, "kod")}' Blok yalnız ${b(p, "önyüz") ? "önyüz (yuzey)" : "arkayüz (arkayuz)"} düğümü taşıyor, karşı yüz ve güvenlik yok — dikey dilim değil, silo (önyüz+arkayüz+güvenlik bir Blok'ta kavuşmalı).`,
    oneri: (p) => b(p, "önyüz")
      ? "Bloka bir arkayüz düğümü (Uç ya da Servis) ve bir güvenlik düğümü (Güvenlik ya da Mekanizma) ekle, sonra Ekran ile Uç arasındaki kavuşumu Sözleşme üzerinden kur; Blok böylece dikey bir dilim olur. Bu Blok bilinçli olarak tek yüzlüyse ayrı bir Katman notu ya da proje-soul notu düş."
      : "Bloka bir önyüz düğümü (Ekran ya da Form) ve bir güvenlik düğümü (Güvenlik ya da Mekanizma) ekle, sonra Ekran ile Uç arasındaki kavuşumu Sözleşme üzerinden kur; Blok böylece dikey bir dilim olur. Bu Blok bilinçli olarak tek yüzlüyse bir proje-soul notu düş.",
  },
  "kavuşumsuz-dilim": {
    mesaj: (p) => `'${a(p, "kod")}' Blok hem yüzey ('${a(p, "önyüz")}') hem arkayüz ('${a(p, "arkayüz")}') düğümü taşıyor ama aralarında KAVUŞUM yok — önyüz ve arkayüz var, birbirine bağlanmamış (dikey dilim ama kavuşumsuz).`,
    oneri: (p) => `Yüzey ile arkayüzü kavuştur. Birinci yol doğrudan bağdır: '${a(p, "önyüz")}' düğümünü çağırır ya da kullanır kenarıyla '${a(p, "arkayüz")}' düğümüne bağla. İkinci yol önce sözleşme yaklaşımıdır: ortak bir Sözleşme ilan et, '${a(p, "arkayüz")}' onu SZL-… koduyla üretsin ve '${a(p, "önyüz")}' ona referans versin. İki yüz Sözleşmede buluşsun.`,
  },
  "bilinmeyen-kapsam": {
    mesaj: (p) => `Kural "${a(p, "kod")}" kapsamı çözülmüyor: "${a(p, "kapsam")}" ne aile, ne tip, ne tanımlı KOD — bu kuralın kapsamı BOŞ KÜME (hiçbir düğüme uygulanmaz).`,
    oneri: (p) => `Geçerli seçiciler: joker (genel) · aile adı (örn. yuzey · plan · etmen) · tip adı (örn. Tema) · tek KOD. Aile listesi: ${d(p, "aileler").join(" · ")}.`,
  },
  "boş-kapsam": {
    mesaj: (p) => `Kural "${a(p, "kod")}" yapısal koşul taşıyor ama kapsamı ("${a(p, "kapsam")}") çalışma alanında HİÇBİR düğümle eşleşmiyor — koşul hiçbir yerde koşmayacak (sessiz ölüm).`,
    oneri: () => "Kapsamı gerçek bir hedefe çevir ya da hedef düğümler doğana dek kuralı katman: niyet'e çek (dürüstlük: kim zorluyor?).",
  },
  "kullanımsız-tip": {
    mesaj: (p) => `Tip "${a(p, "ad")}" (${a(p, "aile")}) kanonda tanımlı ama CANLI bahçede hiç kullanılmıyor ve muafiyeti beyan edilmemiş — "format yazıp uygulamama" adayı.`,
    oneri: () => "Ya kendi bahçende ≥1 gerçek düğümle kullan, ya kayit.json 'tipMuafiyetleri'ne gerekçesiyle ekle (dış-proje / OS-vadeli / A04-bekleyen). Sessiz doğum yasaktır: tanımlanan tip ya canlı kullanılır ya da muafiyeti gerekçesiyle beyan edilir.",
  },
  "fazsız-blok": {
    mesaj: (p) => `Blok "${a(p, "kod")}" bir Faz altında DEĞİL — Blok, Faz ile aynı hiyerarşide olamaz (Faz zaman dilimidir; Blok o dilimin içinde büyür).${p.neden ? ` \`planlanmamış\` beyanı ("${a(p, "neden")}") bir zaman bağı değildir ve hatayı kaldırmaz (MIM-1.2).` : ""}`,
    oneri: (p) => `Bloku gövdesiyle birlikte bir Fazın gövdesine yaz: \`Faz( kod: FAZ-… ) { Blok( kod: ${a(p, "kod", "BLK-…")} ) { … } }\`. Yürürlükteki Faz uyuyorsa onu kullan, uymuyorsa yeni bir Faz aç; \`hedefTarih:\` yazarsan vade takibi çalışır, yazmazsan motor yalnız hatırlatır. Önceliklendirme bekleyen iş de bir Faza bağlanır; sıra Fazın tarihiyle ve Blok bağımlılığıyla ifade edilir.`,
  },
  "çift-mevsim-kaydı": {
    mesaj: (p) => `Blok "${a(p, "kod")}" mevsim bağını İKİ yerde yazıyor: hem ${b(p, "fazAltında") ? "bir Faz gövdesinin içinde" : "Faz'ın çağır listesinde"} hem kendi mevsim: alanında — bir bağ tek yerde yazılır.`,
    oneri: (p) => b(p, "fazAltında")
      ? "Blokun `mevsim:` alanını kaldır; Bloku Faza bağlayan şey Faz gövdesindeki yeridir."
      : "Bloku gövdesiyle birlikte Faz gövdesinin içine taşı, sonra Blokun `mevsim:` alanını ve Fazdaki `çağır` satırını kaldır.",
  },
  "planlanmamış-çelişki": {
    mesaj: (p) => `Blok "${a(p, "kod")}" planlanmamış beyanı taşıyor AMA altında geliştirmede Adım var ("${a(p, "başlayan")}") — iş başlamış, gövde hâlâ 'önceliklendirme bekliyor' diyor.`,
    oneri: () => `İkisinden biri doğru: iş gerçekten başladıysa planlanmamış: alanını kaldır; başlamadıysa Adım'ın durumunu beklemede'ye çek. ${STATUS_GATE.tr}`,
  },
  "katmansız-adım": {
    mesaj: (p) => `Adım "${a(p, "adım")}" doğrudan Blok "${a(p, "blok")}" altında — arada Katman YOK. Blok, Katman olmadan Adım saramaz (Blok işi, Katman teknolojiyi söyler; Adım bir kademe altta yaşar).`,
    oneri: () => "Adım'ı bir Katman (ya da AltKatman) içine al: Blok { Katman(...) { Adım... } }.",
  },
  "yetim-meyve": {
    mesaj: (p) => `"${a(p, "yol")}" diskte yaşıyor ama hiçbir dosya:/üretir beyanına bağlı değil — kod plandan önde (planda karşılığı ilan edilmemiş).`,
    oneri: (p) => `Yapıştır-düzelt: Kod( kod: KOD-X, dosya: "${a(p, "yol")}", ne: "🍎 …" ) ilan et ve üreten Adım'a üretir: [ KOD-X ] kenarıyla bağla — ya da dosya gerçekten araçsa beyan haritasına (meyve-haritasi) ekle. ayrıntı: sarmal ogret uretir-kenari.`,
  },
  "doc-drift": {
    mesaj: (p) => `'${a(p, "adım")}' tamamlandı diyor ama meyvesi '${a(p, "meyve")}' (${a(p, "beyan")}) DİSKTE YOK — plan gerçeğin önünde: 'tamamlandı' diyor ama ürün ortada yok.`,
    oneri: (p) => `Ya meyveyi üret (${a(p, "beyan")}), ya Adım durumunu geriye çek, ya da meyve ilanının dosya: yolunu düzelt — plan gerçeği yansıtsın.`,
  },
  "katmansız-teknoloji": {
    mesaj: (p) => `Katman "${a(p, "kod")}" zemin bağı taşımıyor — Katman teknoloji dilimidir ve zeminini iki tip-saf kenardan en az biriyle beyan eder: takım: kenarı onu yürüten Takıma, kullanır: kenarı tek bir somut Teknolojiye yönelir.`,
    oneri: () => 'Önce takım: TAKIM-X yaz: Katmanı yürüten Takım kendi Teknolojilerine bağlıdır ve iki ekip ortaksa takım: [ TAKIM-X, TAKIM-Y ] yazılır. Takım yoksa kullanır: TEK-X ile tek bir somut Teknolojiye bağlan. Takım bağı kullanır: ile, Teknoloji bağı takım: ile yazılmaz. teknolojiBağımsız: "gerekçe" kaçışı yalnız projede henüz hiçbir Teknoloji ve Takım ilan edilmemişken, yani doğuş anında meşrudur ve zemin ilan edilince kaldırılır. İşin türü (karar, süreç, inceleme) Katmanın zemininde değil AltKatmanın departman: alanında yazılır.',
  },
  "yersiz-teknoloji-kaçışı": {
    mesaj: (p) => a(p, "hal") === "bağlı"
      ? `Katman "${a(p, "kod")}" zemin bağı taşıdığı hâlde teknolojiBağımsız kaçışını da taşıyor — kaçış gereksizdir ve okuyana Katmanın zeminsiz olduğunu söyleyerek yanıltır.`
      : `Katman "${a(p, "kod")}" teknolojiBağımsız kaçışı taşıyor, oysa projesi en az bir Teknoloji ya da Takım ilan etmiştir — kaçış yalnız doğuş anında, proje henüz hiçbir zemin ilan etmemişken meşrudur.`,
    oneri: (p) => a(p, "hal") === "bağlı"
      ? `teknolojiBağımsız satırını "${a(p, "kod")}" Katmanından kaldır; zemin bağı zaten takım: ya da kullanır: kenarıyla beyan edilmiştir.`
      : `"${a(p, "kod")}" Katmanını önce takım: TAKIM-X ile onu yürüten Takıma, Takım yoksa kullanır: TEK-X ile tek bir Teknolojiye bağla ve teknolojiBağımsız satırını kaldır. İşin türü (karar, süreç, inceleme) AltKatmanın departman: alanında yazılır. Katmanı susturmak için gerçekte onu yürütmeyen bir Takım uydurma; gerçek sahip belli değilse uyarı açık iş olarak kalsın.`,
  },
  "uygulanmamış-karar": {
    mesaj: (p) => `⚖️ Karar "${a(p, "kod")}" kilitli ve 'uygulama: gerekli' beyanlı AMA onu uygulayan hiçbir bağ yok — karar verilmiş, plana inmemiş; kilitli karar plana inmelidir.`,
    oneri: (p) => `Bir plan Adımı/Bloğu bu karara referans: [ ${a(p, "kod")} ] (ya da dayanak:/uygular:) ile bağlansın; uygulama gerçekten ertelendiyse uygulama: ertelendi + ertelemeGerekçesi: "neden" beyan et.`,
  },
  "diakritik-kayıp": {
    mesaj: (p) => `'${a(p, "ad")}' şapkasız yazılmış — Sarmal alanı '${a(p, "dogru")}'dur; şapkasız ad şema gözünde bilinmeyen alandır (değeri okunmaz, niyet sessizce kaybolur).`,
    oneri: (p) => `Alan adını '${a(p, "dogru")}:' olarak düzelt — alan adları Türkçe yazılır.`,
  },
  "normalizasyon-uyumsuz": {
    mesaj: () => "Dosya diskte NFD (ayrışık) Türkçe karakter içeriyor — motor girişte NFC'ye çevirir ama ham metin dış araçlarla (grep · diff · editör araması) uyuşmaz.",
    oneri: () => "Dosyayı NFC olarak yeniden kaydet — macOS kopyala-yapıştır ve bazı editörler NFD sızdırabilir.",
  },
  "beceri-drift": {
    mesaj: (p) => `Beceri "${a(p, "kod")}" anlattığı hedefe bağlanamıyor: '${a(p, "hedef")}' ${b(p, "kodHedefi") ? "hiçbir düğüme çözülmüyor" : "tanı sicilinde yok"} — öğreten kart, öğrettiği kuraldan kopmuş (bayat içerik riski).`,
    oneri: () => "Hedef yeniden adlandırıldıysa beyanı güncelle; kural/tanı kaldırıldıysa beceri kartını gözden geçir (öğretisi hâlâ geçerli mi?) — kopuk beyan silinmez, düzeltilir.",
  },
  "durumsuz-adım": {
    mesaj: (p) => `Adım "${a(p, "kod")}" durum: taşımıyor — motor onu açık-iş gündeminde GÖREMEZ (şema varsayılanı beklemede'dir ama tarayıcı örtük varsayılanı uygulamaz, iş sessizce kaybolur).`,
    oneri: () => "Adıma bir durum yaz ve değeri beklemede, geliştirmede ya da tamamlandı kiplerinden biri olsun; örtük varsayılana güvenme, çünkü durumu yazılmayan bir Adım gözden kolayca kaçar.",
  },
  "kanıtsız-kapanış": {
    mesaj: (p) => b(p, "özet")
      ? `Bu dosyadaki ${a(p, "sayı")} tamamlanmış Adım ne kanıt ne gerekçe taşıyor (${d(p, "adlar").slice(0, 3).join(", ")}${d(p, "adlar").length > 3 ? `, +${d(p, "adlar").length - 3}` : ""}).`
      : a(p, "gerekçe", "")
        ? `"${a(p, "kod")}" kanıtsız, gerekçeli olarak kapandı: "${a(p, "gerekçe")}".`
        : `"${a(p, "kod")}" bitmiş görünüyor, fakat ne kanıtı ne gerekçesi var.`,
    oneri: (p) => a(p, "gerekçe", "") && !b(p, "özet")
      ? "Sınama yazıldığında Adımı `durum: geliştirmede` yap ve yeniden kapat; kanıt o zaman kaydedilir."
      : "Adım yeni kapandıysa onu `durum: geliştirmede` yap ve `durum-guncelle` aracıyla ya da yol haritası panelinden yeniden kapat. Eskiden kapandıysa dokunma; geriye dönük kanıt yazılmaz.",
  },
  "açık-adım": {
    mesaj: (p) => b(p, "özet")
      ? `🔵 ${a(p, "sayı")} adım BEKLEMEDE — planlamada normal (motor susmaz: tamamlandıkça sayı düşer). Örnek: ${a(p, "örnek")}${a(p, "artan", "")}`
      : `${a(p, "emoji")} AÇIK ADIM ('${a(p, "durum")}') "${a(p, "kod")}"${a(p, "neden", "") ? ` — neden rayda: ${a(p, "neden")}` : ""}. Motor bunu unutmuyor: tamamlandı olana dek gündemde kalır (motor susmaz).`,
    oneri: (p) => {
      if (b(p, "özet")) return `Sıradakini başlat (durum: geliştirmede) ya da gereksizi kaldır — beklemede yazıp unutmak plan yalanıdır. Aktif cephe (geliştirmede) ayrıntılı listede; tümü denetle-proje/panelde görünür. ${STATUS_GATE.tr}`;
      return a(p, "durum") === "geliştirmede"
        ? `İşi BİTİR ve durum: tamamlandı yap (koni-dolu üretir/kabul ile) — ya da bilinçli beklemede'ye al; yarım bırakılan geliştirmede en sık unutulan drift'tir. ${STATUS_GATE.tr}`
        : `Sıraya girince başlat (durum: geliştirmede) ya da gereksizse kaldır — beklemede etiketi yazıp unutmak plan yalanıdır; ertelenen iş sahipsiz borca dönüşemez. ${STATUS_GATE.tr}`;
    },
  },
  "günsüz-tarih": {
    mesaj: (p) => `🗓️ AY BELİRTTİN: "${a(p, "kod")}" için hedefTarih "${a(p, "ayTarihi")}" — gün de belirtmek ister misin? Vade takibi şimdilik ayın son gününü (${a(p, "vade")}) esas alıyor.`,
    oneri: (p) => `İstersen hedefTarih: "${a(p, "ayTarihi")}-GG" biçimine tamamla; ay hassasiyeti de geçerli bir taahhüttür, gün zorunlu değildir.`,
  },
};

/** Önceki kanon tanılarının İngilizce ikinci hanesi. */
export const ONCEKI_TANI_METINLERI_EN: Readonly<Record<string, OncekiTaniMetni>> = {
  // ── Graph, rules and single-file validation (1–34) ───────────────────────
  "öz-bağımlılık": {
    mesaj: (p) => b(p, "dolaylı")
      ? `'${a(p, "kaynak")}' has the edge '${a(p, "kenar")}: ${a(p, "hedef")}', but '${a(p, "hedef")}' contains it. A node cannot wait for the node it is part of.`
      : `'${a(p, "kaynak")}' points at itself with '${a(p, "kenar")}'. Work cannot wait for itself.`,
    oneri: (p) => `Write the ID of the work that really comes first. If nothing does, write '${a(p, "kenar")}: []'.`,
  },
  "kayıp-kenar": {
    mesaj: (p) => `'${a(p, "adım")}' refers to a result (${a(p, "hedef")}) of the Adım '${a(p, "sahibi")}' but does not depend on it, so it could run too early.`,
    oneri: (p) => `If it needs that result, add 'bağımlı: [ ${a(p, "sahibi")} ]'. If it only mentions it, leave it as it is.`,
  },
  "durum-tutarsızlığı": {
    mesaj: (p) => `'${a(p, "kod")}' is done, but '${a(p, "öncül")}', which comes before it, still has \`durum: ${a(p, "öncülDurumu")}\`.`,
    oneri: (p) => `If '${a(p, "öncül")}' is finished, set it to \`durum: tamamlandı\`. If not, set '${a(p, "kod")}' back to \`durum: geliştirmede\`.`,
  },
  "kopuk-zincir": {
    mesaj: (p) => `'${a(p, "kaynak")}' has the edge '${a(p, "kenar")}: ${a(p, "hedef")}', but no .sar file defines that ID. The order of the work ignores this edge.`,
    oneri: (p) => `Correct the ID '${a(p, "hedef")}', or write the missing node first.`,
  },
  "döngüsel-bağımlılık": {
    mesaj: (p) => `'${a(p, "kod")}' is part of a circle: every node in it waits for another one, so there is no order.`,
    oneri: (p) => `Remove one \`bağımlı\` or \`besler\` edge from the circle around '${a(p, "kod")}'.`,
  },
  "geçersiz-renk": {
    mesaj: (p) => `The color "${a(p, "ad")}" of the Tema is not a hex color: "${a(p, "deger")}".`,
    oneri: () => `Write #RGB or #RRGGBB, for example #1A1C1E.`,
  },
  "düşük-kontrast": {
    mesaj: (p) => `The colors "ana" and "nötr" of the Tema have a contrast of ${a(p, "oran")}:1. Readable text needs at least 4.5:1 (WCAG AA).`,
    oneri: () => `Make one of the two colors lighter or darker.`,
  },
  "rbac-yönetici-üretir": {
    mesaj: (p) => `Etmen "${a(p, "etmen")}" has \`tür: yönetici\` and an \`üretir\` edge. A manager guides the work and produces nothing itself.`,
    oneri: () => "Give the work to an Etmen with `tür: uzman`.",
  },
  "rbac-l5-paylaşık": {
    mesaj: (p) => `Etmen "${a(p, "etmen")}" has \`yetki: L5\` and \`bellek: paylaşık\`. An auditor must not share its memory with the agents it checks.`,
    oneri: () => "Write `bellek: izole`.",
  },
  "rbac-l6-kalıcı": {
    mesaj: (p) => `Etmen "${a(p, "etmen")}" has \`yetki: L6\`. The level L6 acts for the owner and is only given for a short time, not to an Etmen permanently.`,
    oneri: () => "Use L1 to L5.",
  },
  "rbac-apex-tekil": {
    mesaj: (p) => `The project has ${count(s(p, "sayı"), "Etmen", "Etmen nodes")} at the top. A project can have only one Etmen there.`,
    oneri: () => "Keep one at the top and give the others `tür: yönetici` or `tür: uzman`.",
  },
  "gateway-izin-biçim": {
    mesaj: (p) => {
      if (a(p, "kusur") === "biçim") return `Etmen "${a(p, "etmen")}": the entry '${a(p, "ham")}' in \`mcpİzinleri\` is not in the form 'MCP-<ID>:<mode>'.`;
      if (a(p, "kusur") === "mod") return `Etmen "${a(p, "etmen")}": the entry '${a(p, "ham")}' in \`mcpİzinleri\` has the unknown mode '${a(p, "mod")}'.`;
      return `Etmen "${a(p, "etmen")}": \`mcpİzinleri\` names the tool '${a(p, "araç")}', which the project does not declare.`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "araç") return "Declare the tool as a node of type MCP or Araç, or correct its ID.";
      return "The mode is `oku`, `yaz` or `çağır`, for example 'MCP-<ID>:oku'.";
    },
  },
  "katman-uyumsuz": {
    mesaj: (p) => {
      if (a(p, "kusur") === "niyet-koşullu") return `Kural "${a(p, "kod")}" has \`katman: niyet\` and a \`koşul\`. Nothing checks a rule with \`katman: niyet\`, so its condition has no effect.`;
      if (a(p, "kusur") === "katmansız") return `Kural "${a(p, "kod")}" has a \`koşul\` but no \`katman\`, so nobody knows who checks it.`;
      return `Kural "${a(p, "kod")}" has an unknown layer: "${a(p, "katman")}".`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "niyet-koşullu") return "Write `katman: yapısal` or `katman: eşik` if Sarmal should check it. If not, remove the condition; agents still read the text of the rule.";
      return "Write `katman: yapısal` when the check should enforce it, `katman: eşik` when it is measured while the work runs, or `katman: niyet` when people and agents only read it.";
    },
  },
  "zorlanamayan-kural": {
    mesaj: (p) => `Kural "${a(p, "kod")}" has \`katman: ${a(p, "katman")}\` but no \`koşul\`, so nothing can check it.`,
    oneri: () => "Add a condition, for example `koşul: confidence >= 0.7`, or write `katman: niyet`.",
  },
  "düzyazı-koşul": {
    mesaj: (p) => `Kural "${a(p, "kod")}" has \`katman: ${a(p, "katman")}\`, but its condition is a sentence. Sarmal cannot calculate a sentence, so it does not check the rule.`,
    oneri: () => `Write the condition as an expression, for example \`koşul: karne.hata == 0\`. If the sentence only explains the rule, write \`katman: niyet\`.`,
  },
  "ebedi-ihlal": {
    mesaj: (p) => {
      if (a(p, "kusur") === "otorite") return `Kural "${a(p, "kod")}" has \`ebedi: evet\` and the authority "${a(p, "otorite")}". Only a rule of the constitution can be immutable.`;
      if (a(p, "kusur") === "arşiv") return `The immutable rule "${a(p, "kod")}" is in the archived file "${a(p, "yol")}". Sarmal does not read archived files, so a rule in such a file would be gone.`;
      if (a(p, "kusur") === "silinmiş") return `The immutable rule "${a(p, "kod")}" was removed: it is in the lock file but in no .sar file.`;
      return `The immutable rule "${a(p, "kod")}" was changed: it is not the same as in the lock file.`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "otorite") return "Write `otorite: anayasa` and move the rule into the Anayasa, or remove `ebedi`.";
      if (a(p, "kusur") === "arşiv") return `Move the rule into a file in use, or remove the archive mark. Example: \`git mv "${a(p, "yol")}" "${a(p, "canlı")}"\`.`;
      if (a(p, "kusur") === "silinmiş") return "Restore the rule. If it has to go, write the reason as a Karar and run `sarmal lock` again.";
      return "Undo the change. If it has to change, write the reason as a Karar and run `sarmal lock` again.";
    },
  },
  "koni-taşması": {
    mesaj: (p) => `${count(s(p, "sayı"), "rule applies", "rules apply")} to "${a(p, "ad")}" (${a(p, "kimlik")}); the limit is ${a(p, "eşik")}. An agent cannot keep so many rules in mind.`,
    oneri: () => `Merge rules, or let them apply to fewer nodes.`,
  },
  "ağırlık-toplamı": {
    mesaj: (p) => `The weights of the Değerlendirme "${a(p, "kimlik")}" add up to ${a(p, "toplam")} instead of 1.00.`,
    oneri: () => "Change the weights so that they add up to 1.00.",
  },
  "eşik-sırası": {
    mesaj: (p) => a(p, "kusur") === "sıra"
      ? `Değerlendirme "${a(p, "kimlik")}": the threshold "${a(p, "ad")}: ${a(p, "deger")}" is not lower than the one before it (${a(p, "onceki")}).`
      : `Değerlendirme "${a(p, "kimlik")}": the threshold "${a(p, "ad")}: ${a(p, "deger")}" is not between 0 and 1.`,
    oneri: (p) => a(p, "kusur") === "sıra"
      ? "Write the thresholds from high to low, for example `accept: 0.90`, `review: 0.75`."
      : "A threshold is greater than 0 and at most 1.",
  },
  "kural-çatışması": {
    mesaj: (p) => {
      if (a(p, "kusur") === "çelişki") return `The rules "${a(p, "kod")}" and "${a(p, "öteki")}" contradict each other for "${a(p, "yol")}": ${a(p, "koşul")} and ${a(p, "ötekiKoşul")} cannot both be true, and both have the same authority.`;
      if (a(p, "kusur") === "daraltmıyor") {
        return `"${a(p, "alt")}" (${a(p, "altOtorite")}) allows more than the higher rule "${a(p, "üst")}" (${a(p, "üstOtorite")}) for "${a(p, "yol")}": ${a(p, "altKoşul")} is not inside ${a(p, "üstKoşul")}. A lower rule may only be stricter.`;
      }
      return `"${a(p, "kod")}" is defined twice with different content (lines ${a(p, "birinci")} and ${a(p, "ikinci")}).`;
    },
    oneri: (p) => {
      if (a(p, "kusur") === "çelişki") return "Correct one of the rules, or give them different authority: `otorite: anayasa` is stronger than `politika`, and `politika` is stronger than `tercih`.";
      if (a(p, "kusur") === "daraltmıyor") return `Make the condition of "${a(p, "alt")}" stricter, or change the higher rule.`;
      return "Keep one of them. If the other one means something else, give it its own ID.";
    },
  },
  "birleşim-çatışması": {
    mesaj: (p) => {
      const why = a(p, "kusur") === "daraltmıyor"
        ? `"${a(p, "alt")}" (${a(p, "altOtorite")}) is not stricter than the higher rule "${a(p, "üst")}" (${a(p, "üstOtorite")})`
        : "both have the same authority";
      return `"${a(p, "kimlik")}" follows two rules that contradict each other for "${a(p, "yol")}": "${a(p, "kod")}" says ${a(p, "koşul")}, "${a(p, "öteki")}" says ${a(p, "ötekiKoşul")} (${why}).`;
    },
    oneri: () => "Change one of the conditions, or remove one of the two `uygular` edges.",
  },
  "kural-ihlali": {
    mesaj: (p) => {
      switch (a(p, "kusur")) {
        case "giriş-ayrıştırılamıyor": return `The root file (${a(p, "dosya")}) is marked as invalid on purpose and cannot be read. Without its root file a project cannot be checked.`;
        case "ad-kuralı": return `The name '${a(p, "yol")}' is not allowed. Use lower-case letters without accents, digits and underscores.`;
        case "girişsiz-dizin":
          if (b(p, "disBeyan") && a(p, "hedef", "dizin") === "dizin") return `'${a(p, "dizin")}' is a folder, but \`--main\` needs the path of the root file.`;
          switch (a(p, "hedef", "dizin")) {
            case "dosya": return `'${a(p, "dizin")}' is a file. The check of a project needs its folder.`;
            case "yok": return `'${a(p, "dizin")}' was not found.`;
            default: return `The folder '${a(p, "dizin")}' has no root file. A project starts with a file named \`<name>_anadizin.sar\`.`;
          }
        default: return `"${a(p, "ad")}" (${a(p, "kimlik")}) breaks a rule: ${a(p, "ihlal", `Kural "${a(p, "kod")}"`)} [${a(p, "kod")}]`;
      }
    },
    oneri: (p) => {
      switch (a(p, "kusur")) {
        case "giriş-ayrıştırılamıyor": return "Correct the root file and remove the mark; it is meant for test files only.";
        case "ad-kuralı": return `Rename '${a(p, "ad")}' to '${a(p, "onerilen")}'.`;
        case "girişsiz-dizin":
          if (b(p, "disBeyan")) {
            switch (a(p, "hedef", "dizin")) {
              case "dizin": return "Give the path of the file (`--main <name>_anadizin.sar`), or leave the option out; the check then finds the root file in the folder.";
              case "yok": return "Correct the path after `--main`, or leave the option out; the check then finds the root file in the folder.";
              default: return "The file after `--main` is not a root file. Give the right one, or leave the option out.";
            }
          }
          switch (a(p, "hedef", "dizin")) {
            case "dosya": return "Give the folder (`sarmal check <folder>`), or check only this file (`sarmal <file.sar>`).";
            case "yok": return "Correct the path.";
            default: return "Create the project with `sarmal new <folder>` or the MCP tool `dogus`; do not write the root file by hand. If this folder is part of a project, check the main folder of that project.";
          }
        default: return `The condition of the rule is not true here: ${a(p, "koşul")}.`;
      }
    },
  },
  "zorlanamayan-koşul": {
    mesaj: (p) => `The condition of Kural "${a(p, "kod")}" could not be calculated for any of its ${count(s(p, "kapsamda"), "node", "nodes")}${b(p, "eşik") ? "; it is measured while the work runs" : ""}.`,
    oneri: () => "Check the names in the condition. It can read `<node>.<field>`, `.uzunluk` and the arguments of the Kural.",
  },
  "mühürsüz-ebedi": {
    mesaj: (p) => `The immutable rule "${a(p, "kod")}" is not sealed, so nobody would notice a change.`,
    oneri: () => `Seal it with \`sarmal lock <folder>\`. After that, every change is reported as \`${diagnosticName("ebedi-ihlal", "en")}\`.`,
  },
  "çıplak-adımlı-katman": {
    mesaj: (p) => b(p, "özet")
      ? `${count(s(p, "sayı"), "Katman has its", "Katman nodes have their")} Adım nodes directly inside. We recommend an AltKatman between Katman and Adım. Example: ${a(p, "örnekler")}${s(p, "sayı") > 3 ? " …" : ""}`
      : "This Katman has its Adım nodes directly inside. We recommend an AltKatman between Katman and Adım.",
    oneri: () => "Group the Adım nodes by department, each group in its own AltKatman.",
  },
  "mühür-kırık": {
    mesaj: (p) => `The target of "çağır ${a(p, "hedef")}" was changed: the seal written here is ${a(p, "pin")}, but the target now has ${a(p, "güncel")}.`,
    oneri: (p) => `If the change is right, write @mühür:${a(p, "güncel")}. If not, undo the change in the target.`,
  },
  "sahipsiz-belge": {
    mesaj: () => 'The "///" comment has no node below it. Such a comment describes the node that follows it.',
    oneri: () => 'Move it above its node, or write "//" for a free comment.',
  },
  "halefsiz-revize": {
    mesaj: (p) => `Karar "${a(p, "kod")}" has \`durum: revize\` but does not name the decision that replaced it.`,
    oneri: () => "Add `halef: KRR-…` with the decision that replaces this one.",
  },
  "öneksiz-blok": {
    mesaj: (p) => `The ID "${a(p, "kod")}" of this Blok does not contain BLK, so nobody sees in a list that it is a Blok.`,
    oneri: () => "Start the ID with BLK-, for example BLK-LOGIN, and change it everywhere it is used.",
  },
  "yinelenen-parametre": {
    mesaj: (p) => `The field "${a(p, "alan")}" is written twice. Sarmal reads the first value of a field and ignores every later one.`,
    oneri: (p) => `Remove one of the two; the first is in line ${a(p, "ilkSatır")}.`,
  },
  "gayrimeşru-geçiş": {
    mesaj: (p) => a(p, "kusur") === "kanıtsız"
      ? "The status is `tamamlandı`, but the last run has no proof."
      : "The status is `tamamlandı`, but the last run was blocked.",
    oneri: (p) => a(p, "kusur") === "kanıtsız"
      ? "Run the work again so that it gives a proof, or set the status to `doğrulanmamış`."
      : "If the problem is solved, record a new run first. If not, set the status back to `bloklu`.",
  },
  "doğrulanamayan-tanı-iddiası": {
    mesaj: (p) => `The Kural names \`tanı: ${a(p, "kod")}\`, but Sarmal has no finding with this name.`,
    oneri: () => "Correct the name, or remove `tanı` and write `katman: niyet`.",
  },
  "dayanaksız-kural": {
    mesaj: (p) => b(p, "özet")
      ? `${count(s(p, "sayı"), "rule in this file does", "rules in this file do")} not say which Karar they come from (${d(p, "adlar").slice(0, 4).join(" · ")}${d(p, "adlar").length > 4 ? ` · +${d(p, "adlar").length - 4} more` : ""}).`.replace(/^1 rule in this file does not say which Karar they come from/u, "1 rule in this file does not say which Karar it comes from")
      : `Kural "${a(p, "kod")}" does not say which Karar it comes from.`,
    oneri: () => "Add `dayanak: KRR-…`. If there is no decision behind it, write `dayanaksız: \"<reason>\"`.",
  },
  "aile-geçersiz": {
    mesaj: (p) => `Tip "${a(p, "ad")}" is in the family "${a(p, "aile")}", which does not exist.`,
    oneri: (p) => `Valid families are: ${d(p, "aileler").join(" · ")}.`,
  },
  // ── Fields, reminders, structure and references (35–67) ─────────────────
  "tarif-eksik": {
    mesaj: (p) => `Tip "${a(p, "ad")}" has no description in its body, so nobody knows what it stands for.`,
    oneri: (p) => `Write it in the body, not in the parentheses. Example: \`Tip ${a(p, "ad")}( ) { ne: "<what it is, in one sentence>" }\`.`,
  },
  "ad-biçimi": {
    mesaj: (p) => a(p, "kusur") === "parametre"
      ? `The name of a field starts with a lower-case letter: "${a(p, "ad")}".`
      : `The name of a type starts with a capital letter: "${a(p, "ad")}".`,
    oneri: (p) => `Write "${a(p, "onerilen")}".`,
  },
  "kod-ilk-değil": {
    mesaj: (p) => `In "${a(p, "ad")}" the field \`kod\` is in position ${a(p, "sıra")}. The field \`kod\` always comes first.`,
    oneri: () => "Move `kod:` to the start of the parentheses.",
  },
  "belge-yanlış-düğüm": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) has no document, but its child "${a(p, "çocukAd")}" (${a(p, "çocukKimlik")}) has one. A document belongs to the node right after it, so this one probably stands in the wrong place.`,
    oneri: (p) => `Move the document (-->| ## ${d(p, "bölümler").join(" · ## ")} |<--) out of the body, right before "${a(p, "ad")}( … )".`,
  },
  "geçersiz-enum": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) — unknown value for "${a(p, "alan")}": "${writtenValue(p)}".`,
    oneri: (p) => `Valid values are: ${d(p, "izinli").join(" · ")}.`,
  },
  "geçersiz-tür": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) — field "${a(p, "alan")}" ${yc(p, "en")}: "${writtenValue(p)}".`,
    oneri: (p) => `Write a value of the kind \`${a(p, "tür")}\`.`,
  },
  "eksik-alan": {
    mesaj: (p) => b(p, "enAzBiri")
      ? `"${a(p, "ad")}" (${a(p, "kimlik")}) needs at least one of these: ${a(p, "secenekler")}.`
      : `"${a(p, "ad")}" (${a(p, "kimlik")}) is missing ${ekEn(d(p, "eksikler").length, "a required field", "required fields")}: ${d(p, "eksikler").map(eksikAdi(p, "en")).map((name) => name.replaceAll(" | ", " or ")).join(" · ")}.`,
    oneri: (p) => b(p, "enAzBiri")
      ? "Write all fields of one of the groups."
      : `Every ${a(p, "ad")} needs them.`.replace("them", d(p, "eksikler").length === 1 ? "it" : "them"),
  },
  "ham-renk": {
    mesaj: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}): "${a(p, "alan")}" contains the color "${a(p, "deger")}". A screen names a color role; the color itself stands in the theme.`,
    oneri: () => "Use a role of the Tema: `birincil` · `ikincil` · `vurgu` · `hata` · `yüzey` · `arkaplan` · `nötr`. Write the color into the file that the Tema names in `dosya:`.",
  },
  "açık-hatırlatıcı": {
    mesaj: (p) => b(p, "özet")
      ? `🔔 ${count(s(p, "sayı"), "reminder", "reminders")}: ❗${a(p, "açık")} open · ➡️${a(p, "kararlaşmış")} decided. Example: ${a(p, "örnek")}${s(p, "sayı") > 3 ? " …" : ""}`
      : `❗ Open reminder (${a(p, "kimlik")}): ${a(p, "ne", "")}`,
    oneri: (p) => b(p, "özet")
      ? "A reminder comes back by itself when its Adım becomes active. After a decision, write `durum: kararlaştı` and `hatırlat: <ID>`; when it is settled, write `durum: tamamlandı`. `sarmal find <ID>` shows one of them."
      : "It comes back by itself when its Adım becomes active. After a decision, write `durum: kararlaştı` and `hatırlat: <ID>`; when it is settled, write `durum: tamamlandı`.",
  },
  "kararlaşmış-hatırlatıcı": {
    mesaj: (p) => `❗➡️ Decided reminder (${a(p, "kimlik")})${p["hedef"] ? `, waiting for the Adım ${a(p, "hedef")}` : ", but no Adım is named"}: ${a(p, "ne", "")}`,
    oneri: () => "Add the work to the Adım, or write a new Adım for it. If that Adım is already done, make the change now. Then write `durum: tamamlandı`.",
  },
  "politika-dayanaksız": {
    mesaj: (p) => `⚓ Politika (${a(p, "kimlik")}) does not say which Karar it comes from.`,
    oneri: () => "Add `dayanak: KRR-…`.",
  },
  "beceri-terfisi": {
    mesaj: (p) => `🟡 A lesson that could become a Beceri (${a(p, "kimlik")}): ${a(p, "ne", "")}`,
    oneri: () => "Write a Beceri for it, connect it with the Etmen or Adım that needs it, then write `terfi: tamamlandı`.",
  },
  "geliştirmede-çapa": {
    mesaj: (p) => `🚧 In progress (${a(p, "kimlik")}): ${a(p, "ne", "")}`,
    oneri: () => `This is not a mistake; it shows what is being worked on. When the work is finished, set \`durum: tamamlandı\`. ${STATUS_GATE.en}`,
  },
  "bloklu-çapa": {
    mesaj: (p) => `⛔ Blocked (${a(p, "kimlik")}): ${a(p, "ne", "")}. The last run did not meet the acceptance.`,
    oneri: () => "Solve what the last run reports in `koşu:` and run the Adım again. When the run is accepted, the status becomes `tamamlandı`.",
  },
  "doğrulanmamış-çapa": {
    mesaj: (p) => `🟠 Not verified (${a(p, "kimlik")}): ${a(p, "ne", "")}. The work was delivered, but no run proves it yet.`,
    oneri: () => "Run it again so that it gives a proof; the run then sets `tamamlandı` itself.",
  },
  "geçersiz-durum": {
    mesaj: (p) => `"Adım" (${a(p, "kimlik")}) has unknown durum "${writtenValue(p)}".`,
    oneri: () => "Valid values are: beklemede · geliştirmede · tamamlandı · doğrulanmamış · bloklu.",
  },
  "bilinmeyen-tip": {
    mesaj: (p) => `There is no type named "${a(p, "ad")}".`,
    oneri: (p) => `${p["yakin"] ? `Did you mean "${a(p, "yakin")}"? ` : ""}The tool \`siniflama\` lists all types. You can also define your own: \`Tip ${a(p, "ad")}( ) { ne: "<what it is, in one sentence>" }\`.`,
  },
  "derin-dal": {
    mesaj: () => "There are four or more AltKatman nodes inside each other here.",
    oneri: () => "If you need them, leave them. If not, move the Adım nodes of the innermost one up.",
  },
  "izinsiz-sarma": {
    mesaj: (p) => {
      const e = a(p, "ebeveyn"), c = a(p, "çocuk"), allowed = d(p, "izinli");
      switch (a(p, "kusur")) {
        case "ilan-dışı": return `"${c}" cannot stand inside "${e}": the declaration of "${e}" allows only: ${allowed.join(" · ")}.`;
        case "ilansız-yaprak": return `"${c}" cannot stand inside "${e}": its declaration allows no children. Add «içerir: [${c}]» to it.`;
        case "yüzey-dışı": return `"${c}" cannot stand inside "${e}": "${e}" is part of a screen, "${c}" is not.`;
        case "yaprak": return `"${c}" cannot stand inside "${e}": Metin, Düğme, Görsel and İkon have no children.`;
        case "sarmaz": return `"${c}" cannot stand inside "${e}": "${e}" has no children.`;
        default: return `"${c}" cannot stand inside "${e}". Allowed inside it: ${allowed.join(" · ")}.`;
      }
    },
    oneri: (p) => {
      if (a(p, "çocuk") === "Mekanizma") return "Declare a Mekanizma once, in a file of its own, and name it where you use it: `bağımlı: MEK-…`.";
      const ebeveynler = [...d(p, "ebeveynler"), ...(b(p, "yuzeyDuzeni") ? [ORTAK_TANI_METINLERI_EN.yuzeyDuzeniEbeveyni({})] : [])];
      return ebeveynler.length ? `"${a(p, "çocuk")}" belongs under: ${ebeveynler.join(" · ")}.` : undefined;
    },
  },
  "beyansız-yapı": {
    mesaj: (p) => `The folder '${a(p, "ad")}/' exists but is not declared in ${a(p, "giriş")}.`,
    oneri: (p) => `Add \`Kitaplık( kod: KTP-…, yol: "${a(p, "ad")}/", ne: "…" )\` to ${a(p, "giriş")}, or remove the folder.`,
  },
  "ilansız-gövde": {
    mesaj: (p) => {
      const files = `${d(p, "örnekler").join(", ")}${s(p, "artan") > 0 ? ` and ${s(p, "artan")} more` : ""}`;
      return b(p, "kök")
        ? `${count(s(p, "sayı"), "source file lies", "source files lie")} directly in the main folder and ${ekEn(s(p, "sayı"), "is", "are")} not declared in ${a(p, "giriş")} (${files}).`
        : `${count(s(p, "sayı"), "source file lies", "source files lie")} directly in '${a(p, "yer")}/' (${files}), the folder of a Kitaplık. The files of a Kitaplık belong into a Raf inside it.`;
    },
    oneri: (p) => b(p, "kök")
      ? `Declare a Kitaplık with a Raf in ${a(p, "giriş")} and move the files there, or take them out of the project. Example: \`Kitaplık( kod: KTP-…, yol: "…/", ne: "<what it holds>" ) { Raf( kod: RAF-…, yol: "…/", ne: "<what it holds>" ) }\`.`
      : `Declare a Raf inside the Kitaplık and move the files there. The path of the Raf starts at the Kitaplık. Example: \`Kitaplık( kod: KTP-…, yol: "${a(p, "yer")}/" ) { Raf( kod: RAF-…, yol: "…/", ne: "<what it holds>" ) }\`.`,
  },
  "teknolojisiz-yüzey": {
    mesaj: (p) => `The project has ${a(p, "yüzey")}, but no Teknoloji yet.`,
    oneri: () => 'Choose the technology first and declare a Takım in the root file, for example `Takım( kod: TAKIM-FRONTEND, ne: "frontend", bağımlı: [ FLUTTER ] )`. `sarmal start project` shows a template.',
  },
  "yer-uyuşmazlığı": {
    mesaj: (p) => `'${a(p, "kod")}' is in '${a(p, "gerçek")}' but is declared for '${a(p, "beklenen")}'.`,
    oneri: (p) => `Move the file to '${a(p, "beklenen")}', or correct the declaration.`,
  },
  "harf-farkı": {
    mesaj: (p) => `'${a(p, "yol")}' is declared, but the ${diskEn(p, "tür")} on disk is spelled with other capital letters. A path with other capital letters works on macOS and fails on Linux.`,
    oneri: () => "Rename it with `git mv` so that both are the same; macOS may need two steps for that.",
  },
  "kayıp-yapı": {
    mesaj: (p) => p["diskte"] === undefined
      ? `'${a(p, "yol")}' is declared in the root file but does not exist.`
      : `'${a(p, "yol")}' is declared as a ${diskEn(p, "tür")} but is a ${diskEn(p, "diskte")}.`,
    oneri: (p) => p["diskte"] === undefined
      ? "Create it with `sarmal <root file> --skeleton <folder>`, or remove the declaration."
      : "Correct the declaration or the disk.",
  },
  "bildirilmemiş-dosya": {
    mesaj: (p) => `The ${diskEn(p, "tür")} '${a(p, "yol")}' exists but is not declared in the root file.`,
    oneri: () => "Declare it. If a tool created it, such as a configuration file, name it in `ayakizi:` of its Teknoloji. If it does not belong to the project, remove it.",
  },
  "doğuş-eksik": {
    mesaj: (p) => `The plan has "${a(p, "plan")}", but this file is connected neither with a root file nor with a Teknoloji or Takım.`,
    oneri: () => "Create the project first (`sarmal start` shows how). Then connect each Katman with its Takım (`takım:`) or its Teknoloji (`kullanır:`), and check the whole project with `sarmal check <folder>`.",
  },
  "doğuş-sırası": {
    mesaj: (p) => `The plan has '${a(p, "plan")}', but no file declares a Teknoloji or a Takım. The technology comes first, the plan second.`,
    oneri: () => "Declare the Teknoloji or the Takım in the root file, then connect each Katman with its Takım (`takım:`) or its Teknoloji (`kullanır:`). `sarmal start` shows a template.",
  },
  "olgunluk-onayı": {
    mesaj: (p) => `🔒 The plan looks complete: ${count(s(p, "adımSayısı"), "Adım has its", "Adım nodes have their")} full context, and no code has been started. Ask a person to approve the plan before you begin.`,
    oneri: () => "Review the plan and get the approval. Then begin: call `sef` for the first Adım to get its briefing.",
  },
  "ad-ayracı": {
    mesaj: (p) => `The file name '${a(p, "ad")}' has a hyphen. File names of Sarmal use underscores.`,
    oneri: (p) => `Rename it to ${a(p, "onerilen")} and correct the places that name it.`,
  },
  "kenar-metin": {
    mesaj: (p) => `\`${a(p, "kenar")}\` needs an ID, but a text was found: "${a(p, "metin", "")}". Sarmal cannot connect a node to a text.`,
    oneri: (p) => a(p, "kusur") === "kapsayıcı-alan"
      ? `Write \`${a(p, "kenar")}: [ <ID> ]\`, and move an explanation to \`sınır\` or \`görev\`. If the target does not exist yet, declare it first, for example \`Kod( kod: KOD-X, dosya: "path/to/file.ts", ne: "🍎 …" )\`. More: \`sarmal teach uretir-kenari\`.`
      : `Write the ID without quotation marks (\`${a(p, "kenar")}: ${a(p, "onerilenHedef")}\`), and move an explanation to \`sınır\` or \`görev\`. For a file, declare it first: \`Kod( kod: KOD-X, dosya: "path/to/file.ts", ne: "🍎 …" )\`, then \`${a(p, "kenar")}: [ KOD-X ]\`. More: \`sarmal teach uretir-kenari\`.`,
  },
  "kırık-referans": {
    mesaj: (p) => {
      const written = `${p.kenar ? `${a(p, "kenar")}: ` : "çağır "}${a(p, "hedef")}`;
      switch (a(p, "kusur")) {
        case "meyve": return `The result 'üretir: ${a(p, "hedef")}' is not declared anywhere.`;
        case "ileri-bağlama": return `The target of 'hatırlat: ${a(p, "hedef")}' does not exist yet.`;
        case "çağır": return `'çağır ${a(p, "hedef")}' was not found: no .sar file defines this ID.`;
        case "ad-alanı-kırık": return `'${written}' was not found: '${a(p, "adAlani")}' was read, but it does not define this ID.`;
        case "ad-alanı-ölçülemez": return `'${written}' could not be checked from here: '${a(p, "adAlani")}' is neither part of this check nor declared in the workspace, so it is not counted as broken.`;
        default: return `'${a(p, "kenar")}: ${a(p, "hedef")}' was not found: no .sar file defines this ID.`;
      }
    },
    oneri: (p) => {
      switch (a(p, "kusur")) {
        case "meyve": return `You can declare a Meyve 🍎 for '${a(p, "hedef")}', so that it can be followed.`;
        case "ileri-bağlama": return "It is connected as soon as the Adım exists.";
        case "ad-alanı-kırık": return `Correct the ID '${a(p, "hedef")}', or declare it in that Proje. Archived and postponed files are not read.`;
        case "ad-alanı-ölçülemez": return `Run the check in the main folder of the workspace, or declare the folder of '${a(p, "adAlani")}' there as a Kitaplık.`;
        default: return `Correct the ID '${a(p, "hedef")}', or declare the node.`;
      }
    },
  },
  "karşılıksız-metin-atfı": {
    mesaj: (p) => `The ${b(p, "belgede") ? "document" : "comment"} mentions '${a(p, "kod")}', which looks like an ID, but no .sar file defines it.`,
    oneri: (p) => `Correct '${a(p, "kod")}' or declare it. If the text tells about the past, leave it.`,
  },
  // ── Execution graph, planning and remaining guards (68–100) ─────────────
  "kırık-halef": {
    mesaj: (p) => `Karar "${a(p, "kod")}" names "${a(p, "halef")}" as its \`halef\`, but there is no such Karar.`,
    oneri: () => "Write the ID of the decision that replaced it, or remove `durum: revize`.",
  },
  "halef-döngü": {
    mesaj: (p) => `The decisions replace each other in a circle, starting at Karar "${a(p, "kod")}": ${d(p, "zincir").join(", ")}. In a circle of decisions nobody can tell which one is valid.`,
    oneri: () => "The last one must be valid: remove its `halef` and give it another status than `revize`.",
  },
  "yinelenen-kod": {
    mesaj: (p) => `The ID "${a(p, "kod")}" is defined ${count(s(p, "sayı"), "time", "times")} in the same project (${d(p, "dosyalar").join(" · ")}). An ID is unique in its project.`,
    oneri: () => "Keep one definition. Where you only want to use the node, write `çağır <ID>`.",
  },
  "kırık-koşar": {
    mesaj: (p) => `"Döngü" (${a(p, "kimlik")}) should run '${a(p, "hedef")}', but nothing with this ID is declared.`,
    oneri: (p) => `Declare the Adım (kod: ${a(p, "hedef")}), or remove it from the list.`,
  },
  "durunca-sözlüğü": {
    mesaj: (p) => `"Döngü" (${a(p, "kimlik")}) should end when "${a(p, "ham")}", but Sarmal does not understand this condition.`,
    oneri: () => "You can write: `karne.hata == 0` · `karne.uyari <= N` · `durum(CODE) == tamamlandı`.",
  },
  "kapsayıcı-kenar": {
    mesaj: (p) => `'${a(p, "ad")}' has the edge ${a(p, "kenar")}, but only an Adım has this edge. The order of a container comes from the Adım nodes inside it.`,
    oneri: () => "Move the edge to the Adım that has to wait. Its target may be a container: `bağımlı: [ <ID> ]`.",
  },
  "yanlış-alan": {
    mesaj: () => "There is no field named 'bağımlılık'. The edge is named 'bağımlı'.",
    oneri: () => "Rename the field to `bağımlı:`.",
  },
  "gizli-bağımlılık": {
    mesaj: (p) => `The text in 'bağımlılık' only mentions ${d(p, "gizli").join(", ")}. Sarmal does not read an ID inside a text as an edge.`,
    oneri: (p) => `Write \`bağımlı: [ ${d(p, "gizli").join(", ")} ]\`, and move the rest of the text to \`sınır\` or \`görev\`.`,
  },
  "bağımlılık-mekanik": {
    mesaj: () => "This dependency is only a text. Sarmal needs the ID of the node that comes first.",
    oneri: () => "Write `bağımlı: [ <ID> ]`. If there is no such node, move the text to `sınır` or `görev`.",
  },
  "tek-çocuk-kapsayıcı": {
    mesaj: (p) => a(p, "kusur") === "tek-katman"
      ? "This Faz has a Katman directly inside. A Blok stands between Faz and Katman."
      : "This Faz has only one Blok. One child is allowed; it is only worth a look whether something is missing.",
    oneri: (p) => a(p, "kusur") === "tek-katman"
      ? "Put the Katman into a Blok. Example: `Faz( kod: FAZ-… ) { Blok( kod: BLK-… ) { Katman( kod: KAT-… ) { … } } }`."
      : "If there is more work in this period, add it as another Blok. If not, leave it as it is.",
  },
  "rafsız-anadizin": {
    mesaj: (p) => `The root file '${a(p, "kök")}' declares no folders, so nobody knows where a new file belongs.`,
    oneri: () => 'Add the folders to the root file, with `raflar: { docs: "<what it holds>" }` or with Kitaplık and Raf nodes. `sarmal start project` shows a template.',
  },
  "anadizin-plan-karışması": {
    mesaj: (p) => `The root file '${a(p, "kök")}' contains a part of the plan: '${a(p, "bulunan")}'. The root file describes the folders and technologies; the plan has its own files.`,
    oneri: () => 'Move it into a .sar file under `is/plan/`. The folder is declared like this: `Kitaplık( kod: KTP-WORK, yol: "is/" ) { Raf( kod: RAF-PLAN, yol: "plan/" ) }`. `sarmal start project` shows a template.',
  },
  "kavuşumsuz-paralellik": {
    mesaj: (p) => `'${a(p, "kod")}' (${d(p, "takımlar").join("+")}) waits for the Adım '${a(p, "hedef")}' of another team (${d(p, "hedefTakımları").join("+")}), so the two teams cannot work at the same time.`,
    oneri: (p) => `Agree on a Sözleşme first (SZL-…). '${a(p, "hedef")}' fulfills it, '${a(p, "kod")}' uses it, and the direct edge goes away.`,
  },
  "silo-blok": {
    mesaj: (p) => `Blok '${a(p, "kod")}' has only a ${b(p, "önyüz") ? "frontend" : "backend"}. A Blok joins frontend, backend and security.`,
    oneri: (p) => b(p, "önyüz")
      ? "Add the backend (Uç or Servis) and the security (Güvenlik or Mekanizma), and connect Ekran and Uç through a Sözleşme. If this Blok needs only one side, say so in a note."
      : "Add the frontend (Ekran or Form) and the security (Güvenlik or Mekanizma), and connect Ekran and Uç through a Sözleşme. If this Blok needs only one side, say so in a note.",
  },
  "kavuşumsuz-dilim": {
    mesaj: (p) => `Blok '${a(p, "kod")}' has the frontend '${a(p, "önyüz")}' and the backend '${a(p, "arkayüz")}', but nothing connects them.`,
    oneri: (p) => `Connect '${a(p, "önyüz")}' with '${a(p, "arkayüz")}' through \`çağırır\` or \`kullanır\`, or through a Sözleşme that one of them produces and the other refers to.`,
  },
  "bilinmeyen-kapsam": {
    mesaj: (p) => `Kural "${a(p, "kod")}" applies to nothing: its scope "${a(p, "kapsam")}" is neither a family, a type nor an ID.`,
    oneri: (p) => `Write \`genel\` for everything, a type such as \`Tema\`, an ID, or a family. Families are: ${d(p, "aileler").join(" · ")}.`,
  },
  "boş-kapsam": {
    mesaj: (p) => `Kural "${a(p, "kod")}" applies to "${a(p, "kapsam")}", but the project has no such node, so the rule is never checked.`,
    oneri: () => "Correct the scope, or write `katman: niyet` until such nodes exist.",
  },
  "kullanımsız-tip": {
    mesaj: (p) => `Tip "${a(p, "ad")}" (${a(p, "aile")}) is defined but never used.`,
    oneri: () => "Use it at least once, or write down in 'tipMuafiyetleri' why it stays.",
  },
  "fazsız-blok": {
    mesaj: (p) => `Blok "${a(p, "kod")}" is not in a Faz. A Faz is a period of time, and every Blok belongs to one.${p.neden ? ` \`planlanmamış\` ("${a(p, "neden")}") does not replace it.` : ""}`,
    oneri: (p) => `Write the Blok with its body into a Faz: \`Faz( kod: FAZ-… ) { Blok( kod: ${a(p, "kod", "BLK-…")} ) { … } }\`. Use the current Faz, or open a new one. With \`hedefTarih:\` Sarmal also watches the date.`,
  },
  "çift-mevsim-kaydı": {
    mesaj: (p) => `Blok "${a(p, "kod")}" names its Faz twice: ${b(p, "fazAltında") ? "it stands inside a Faz" : "a `çağır` line of the Faz names it"}, and it also has the field \`mevsim:\`.`,
    oneri: (p) => b(p, "fazAltında")
      ? "Remove `mevsim:`."
      : "Move the Blok with its body into the Faz, then remove `mevsim:` and the `çağır` line.",
  },
  "planlanmamış-çelişki": {
    mesaj: (p) => `Blok "${a(p, "kod")}" is marked \`planlanmamış\`, but the Adım "${a(p, "başlayan")}" in it is already \`geliştirmede\`.`,
    oneri: () => `If the work has started, remove \`planlanmamış\`. If not, set the Adım back to \`beklemede\`. ${STATUS_GATE.en}`,
  },
  "katmansız-adım": {
    mesaj: (p) => `Adım "${a(p, "adım")}" stands directly in the Blok "${a(p, "blok")}". A Katman stands between Blok and Adım.`,
    oneri: () => "Put the Adım into a Katman: `Blok( … ) { Katman( … ) { Adım( … ) } }`.",
  },
  "yetim-meyve": {
    mesaj: (p) => `The file "${a(p, "yol")}" exists, but no Adım says that it produces it.`,
    oneri: (p) => `Declare \`Kod( kod: KOD-X, dosya: "${a(p, "yol")}", ne: "🍎 …" )\` and write \`üretir: [ KOD-X ]\` on the Adım. If a tool created the file, declare it as such. More: \`sarmal teach uretir-kenari\`.`,
  },
  "doc-drift": {
    mesaj: (p) => `'${a(p, "adım")}' is \`tamamlandı\`, but its result '${a(p, "meyve")}' (${a(p, "beyan")}) does not exist on disk.`,
    oneri: (p) => `Create ${a(p, "beyan")}, correct the path in \`dosya:\`, or set the Adım back.`,
  },
  "katmansız-teknoloji": {
    mesaj: (p) => `Katman "${a(p, "kod")}" names neither its Takım nor its Teknoloji. One of them is needed: takım: points at the Takım that does the work, kullanır: points at one Teknoloji.`,
    oneri: () => 'Write `takım: TAKIM-X`, or `takım: [ TAKIM-X, TAKIM-Y ]` when two teams share the work. Without a Takım, write `kullanır: TEK-X`. Only while the project has neither, `teknolojiBağımsız: "<reason>"` is allowed. The kind of work (planning, coding, review) is the `departman:` of the AltKatman.',
  },
  "yersiz-teknoloji-kaçışı": {
    mesaj: (p) => a(p, "hal") === "bağlı"
      ? `Katman "${a(p, "kod")}" already names its Takım or Teknoloji, so \`teknolojiBağımsız\` is not needed.`
      : `Katman "${a(p, "kod")}" has \`teknolojiBağımsız\`, but the project now has a Teknoloji or a Takım.`,
    oneri: (p) => a(p, "hal") === "bağlı"
      ? `Remove \`teknolojiBağımsız\` from "${a(p, "kod")}".`
      : `Write \`takım: TAKIM-X\` or \`kullanır: TEK-X\` on "${a(p, "kod")}" and remove \`teknolojiBağımsız\`. If you do not know yet who does the work, leave the warning; do not invent a Takım.`,
  },
  "uygulanmamış-karar": {
    mesaj: (p) => `⚖️ Karar "${a(p, "kod")}" has \`uygulama: gerekli\`, but nothing in the plan carries it out.`,
    oneri: (p) => `Write \`referans: [ ${a(p, "kod")} ]\` on the Adım or Blok that does it. If it has to wait, write \`uygulama: ertelendi\` and \`ertelemeGerekçesi: "<reason>"\`.`,
  },
  "diakritik-kayıp": {
    mesaj: (p) => `The field '${a(p, "ad")}' is missing a Turkish letter; it is spelled '${a(p, "dogru")}'. Sarmal does not read the value of a field with a misspelled name.`,
    oneri: (p) => `Write '${a(p, "dogru")}:'.`,
  },
  "normalizasyon-uyumsuz": {
    mesaj: () => "This file stores accented letters in two parts (Unicode NFD). Sarmal reads such letters, but a search in other tools does not find the words that contain them.",
    oneri: () => "Save the file as Unicode NFC. The other form often comes from copying text on macOS.",
  },
  "beceri-drift": {
    mesaj: (p) => `Beceri "${a(p, "kod")}" explains '${a(p, "hedef")}', but ${b(p, "kodHedefi") ? "no node has this ID" : "there is no finding with this name"}.`,
    oneri: () => "Correct the name. If the thing no longer exists, check whether the Beceri is still true.",
  },
  "durumsuz-adım": {
    mesaj: (p) => `Adım "${a(p, "kod")}" has no \`durum\`, so it does not appear in the list of open work.`,
    oneri: () => "Write `durum: beklemede`, `durum: geliştirmede` or `durum: tamamlandı`.",
  },
  "kanıtsız-kapanış": {
    mesaj: (p) => b(p, "özet")
      ? `${count(s(p, "sayı"), "finished Adım in this file has", "finished Adım nodes in this file have")} neither evidence nor a reason (${d(p, "adlar").slice(0, 3).join(", ")}${d(p, "adlar").length > 3 ? `, +${d(p, "adlar").length - 3}` : ""}).`
      : a(p, "gerekçe", "")
        ? `"${a(p, "kod")}" was closed without proof, with a reason: "${a(p, "gerekçe")}".`
        : `"${a(p, "kod")}" is finished, but it has neither evidence nor a reason.`,
    oneri: (p) => a(p, "gerekçe", "") && !b(p, "özet")
      ? "When a test exists, set the Adım back to `durum: geliştirmede` and close it again; the evidence is recorded then."
      : "If the work was closed just now, set it back to `durum: geliştirmede` and close it again with the `durum-guncelle` tool or in the roadmap panel. If it was finished long ago, leave it as it is; evidence is not written afterwards.",
  },
  "açık-adım": {
    mesaj: (p) => b(p, "özet")
      ? `🔵 ${count(s(p, "sayı"), "Adım is", "Adım nodes are")} still \`beklemede\`. That is normal while the plan is worked on. Example: ${a(p, "örnek")}${a(p, "artan", "")}`
      : `${a(p, "emoji")} Adım "${a(p, "kod")}" is still open (\`${a(p, "durum")}\`).${a(p, "neden", "") ? ` Task: ${a(p, "neden")}` : ""}`,
    oneri: (p) => {
      if (b(p, "özet")) return `Start the next one with \`durum: geliştirmede\`, and remove work that is no longer needed. ${STATUS_GATE.en}`;
      return a(p, "durum") === "geliştirmede"
        ? `When it is finished, set \`durum: tamamlandı\`. If you stop working on it, set it back to \`beklemede\`. ${STATUS_GATE.en}`
        : `Start it with \`durum: geliştirmede\` when its turn comes, or remove it if it is no longer needed. ${STATUS_GATE.en}`;
    },
  },
  "günsüz-tarih": {
    mesaj: (p) => `🗓️ \`hedefTarih\` of "${a(p, "kod")}" is a month: "${a(p, "ayTarihi")}". Sarmal counts until the last day of the month (${a(p, "vade")}).`,
    oneri: (p) => `You can add the day: \`hedefTarih: "${a(p, "ayTarihi")}-DD"\`. A month alone is also fine.`,
  },
};


// ═══════════════════════════════════════════════════════════════════════════
// ÇALIŞMA ALANI KÖKÜ KAPILARININ METİNLERİ (ikiz nöbeti)
//
//   Bu katalog, varlık denetiminin DIŞINDA duran kök kapılarının cümlelerini
//   taşır. Metinler burada yaşar çünkü kullanıcı onları okur ve çevrilmeleri
//   gerekir; tek çeviri kaynağı bu dosyadır ve kural cümlenin nerede yaşadığı
//   üzerinedir, hangi kapının bastığı üzerine değildir.
//
//   ÖLÇÜLEN YÜZ CÜMLEYE YAZILIR. Nöbet iki kipte çalışır: çalışma ağacı yüzü ile
//   deponun sahnelenmiş yüzü. Aynı kimlik iki yüzü de bildirebildiği için cümle
//   hangi yüzün ölçüldüğünü açıkça söylemek zorundadır; söylemeseydi sahnelenmiş
//   yüzdeki bir ayrışmayı okuyan kullanıcı diskteki dosyaları karşılaştırır, hiçbir
//   fark bulamaz ve raporu yanlış sanardı. Dallanma `sahne` bayrağıyla yapılır.
// ═══════════════════════════════════════════════════════════════════════════

/** Ölçülen yüzün adı — cümlenin hangi soruya cevap verdiğini okuyucuya söyler. */
const ikizYuzAdi = (p: TaniBaglami): string => (b(p, "sahne") ? "sahnelenmiş yüz" : "çalışma ağacı");

export const IKIZ_NOBET_METINLERI: Readonly<Record<string, OncekiTaniMetni>> = {
  "ikiz-ayrışması": {
    mesaj: (p) => b(p, "özet")
      ? `İkiz ayrışması (${ikizYuzAdi(p)}) — '${a(p, "çıpaYol")}' ile '${a(p, "karşıYol")}' arasında toplam ${s(p, "toplam")} satır ayrışıyor; ilk ${s(p, "gösterilen")} tanesi yukarıda adresiyle listelendi, kalan ${s(p, "toplam") - s(p, "gösterilen")} satır bu özet satırının arkasında saklıdır.`
      : `İkiz ayrışması (${ikizYuzAdi(p)}) — '${a(p, "çıpaYol")}' ile '${a(p, "karşıYol")}' ${s(p, "satırNo")}. satırda ayrılıyor: '${a(p, "çıpaYol")}' dosyası ${ikizSatirYuzu(p, "çıpa", "(satır yok — dosya burada bitiyor)", "(boş satır)")} taşırken '${a(p, "karşıYol")}' dosyası ${ikizSatirYuzu(p, "karşı", "(satır yok — dosya burada bitiyor)", "(boş satır)")} taşıyor.`,
    oneri: (p) => b(p, "özet")
      ? (b(p, "sahne")
        ? `Farkın tamamını deponun sahnelenmiş yüzünde karşılaştır; diskteki dosyalar özdeş görünebilir. Örnek: \`diff <(git show :./'${a(p, "çıpaYol")}') <(git show :./'${a(p, "karşıYol")}')\``
        : `Farkın tamamını görmek için iki dosyayı karşılaştır. Örnek: \`diff '${a(p, "çıpaYol")}' '${a(p, "karşıYol")}'\``)
      : (b(p, "sahne")
        ? `Ayrışma deponun SAHNELENMİŞ yüzündedir; diskteki iki dosya özdeş olsa bile bu işleme depoya ayrışmış bir ikiz yazar. En sık nedeni, iki dosyaya da yapılan değişikliğin yalnız birinin sahnelenmesidir — küresel yok sayma kuralı yüzünden her ikiz ayrı ayrı \`git add -f\` ister. İki yüzü elle eşitle, sonra ikisini birden sahnele. Örnek: \`git add -f '${a(p, "çıpaYol")}' '${a(p, "karşıYol")}'\`. Küme gerekçesi: ${a(p, "gerekçe")}`
        : `Motor hangi yüzün doğru olduğunu bilemez ve kopyalamaz; iki dosyayı elle eşitle. Doğru olan yüzü seçtikten sonra örnek: \`cp '${a(p, "çıpaYol")}' '${a(p, "karşıYol")}'\` ya da ters yön. Küme gerekçesi: ${a(p, "gerekçe")}`),
  },
  "ikiz-eksik-dosya": {
    mesaj: (p) => b(p, "sahne")
      ? `İkiz kümesi '${a(p, "kümeAdı")}' üyesi '${a(p, "yol")}' deponun sahnelenmiş yüzünde bulunamadı; dosya diskte duruyor olabilir, fakat bu işleme onu depoya yazmayacaktır ve ikizin bir yüzü tarihte hiç doğmayacaktır.`
      : `İkiz kümesi '${a(p, "kümeAdı")}' üyesi '${a(p, "yol")}' diskte bulunamadı; eksik ikiz, ayrışmanın en uç hâlidir çünkü metnin bir yüzü hiç yoktur.`,
    oneri: (p) => b(p, "sahne")
      ? `Dosyayı depoya ekle ya da kaydını ikiz listesinden düşür. Küresel yok sayma kuralı en olası nedendir. Örnek: \`git check-ignore -v '${a(p, "yol")}'\` çalıştır, dosya yok sayılıyorsa \`git add -f '${a(p, "yol")}'\` ile zorla sahnele.`
      : `Dosyayı yerine koy ya da kaydını ikiz listesinden düşür. Dosya diskte duruyor fakat depoda görünmüyorsa küresel yok sayma kuralını denetle. Örnek: \`git check-ignore -v '${a(p, "yol")}'\` çalıştır, dosya yok sayılıyorsa \`git add -f '${a(p, "yol")}'\` ile zorla ekle.`,
  },
  "ikiz-tekil": {
    mesaj: (p) => `İkiz kümesi '${a(p, "kümeAdı")}' tek dosya taşıyor; bir dosya kendisiyle ayrışamayacağı için nöbet bu kümede hiçbir şey korumuyor.`,
    oneri: (p) => `Kümeye ikinci dosyayı ekle ya da kümeyi ikiz listesinden düşür. Örnek: '${a(p, "kümeAdı")}' kümesinin dosya listesine ikizin adını yaz.`,
  },

};

/** English face name — same branch, so both languages tell which face was measured. */
const ikizYuzAdiEn = (p: TaniBaglami): string => (b(p, "sahne") ? "staged face" : "working tree");

export const IKIZ_NOBET_METINLERI_EN: Readonly<Record<string, OncekiTaniMetni>> = {
  "ikiz-ayrışması": {
    mesaj: (p) => b(p, "özet")
      ? `Twin divergence (${ikizYuzAdiEn(p)}) — '${a(p, "çıpaYol")}' and '${a(p, "karşıYol")}' differ on ${s(p, "toplam")} lines in total; the first ${s(p, "gösterilen")} are listed above with their addresses, and the remaining ${s(p, "toplam") - s(p, "gösterilen")} lines stand behind this summary line.`
      : `Twin divergence (${ikizYuzAdiEn(p)}) — '${a(p, "çıpaYol")}' and '${a(p, "karşıYol")}' differ on line ${s(p, "satırNo")}: '${a(p, "çıpaYol")}' carries ${ikizSatirYuzu(p, "çıpa", "(no such line — the file ends here)", "(empty line)")} while '${a(p, "karşıYol")}' carries ${ikizSatirYuzu(p, "karşı", "(no such line — the file ends here)", "(empty line)")}.`,
    oneri: (p) => b(p, "özet")
      ? (b(p, "sahne")
        ? `Compare the whole difference on the staged face; the files on disk may look identical. Example: \`diff <(git show :./'${a(p, "çıpaYol")}') <(git show :./'${a(p, "karşıYol")}')\``
        : `Compare the two files to see the whole difference. Example: \`diff '${a(p, "çıpaYol")}' '${a(p, "karşıYol")}'\``)
      : (b(p, "sahne")
        ? `The divergence lives on the STAGED face; even if the two files on disk are identical, this commit would write a diverged twin into the repository. The most frequent cause is staging only one of two edited twins — the global ignore rule forces a separate \`git add -f\` per twin. Make the two equal by hand, then stage both together. Example: \`git add -f '${a(p, "çıpaYol")}' '${a(p, "karşıYol")}'\`. Set rationale: ${a(p, "gerekçe")}`
        : `The engine cannot know which face is correct and will not copy; make the two files equal by hand. Once you have chosen the correct face, example: \`cp '${a(p, "çıpaYol")}' '${a(p, "karşıYol")}'\` or the reverse direction. Set rationale: ${a(p, "gerekçe")}`),
  },
  "ikiz-eksik-dosya": {
    mesaj: (p) => b(p, "sahne")
      ? `Member '${a(p, "yol")}' of twin set '${a(p, "kümeAdı")}' was not found on the staged face of the repository; the file may well sit on disk, yet this commit will not write it, so one face of the twin would never be born in history.`
      : `Member '${a(p, "yol")}' of twin set '${a(p, "kümeAdı")}' was not found on disk; a missing twin is the most extreme form of divergence, because one face of the text does not exist at all.`,
    oneri: (p) => b(p, "sahne")
      ? `Add the file to the repository or drop its entry from the twin list. The global ignore rule is the likeliest cause. Example: run \`git check-ignore -v '${a(p, "yol")}'\`, and if it is ignored stage it forcibly with \`git add -f '${a(p, "yol")}'\`.`
      : `Restore the file or drop its entry from the twin list. If the file is on disk but invisible to the repository, inspect the global ignore rule. Example: run \`git check-ignore -v '${a(p, "yol")}'\`, and if it is ignored add it forcibly with \`git add -f '${a(p, "yol")}'\`.`,
  },
  "ikiz-tekil": {
    mesaj: (p) => `Twin set '${a(p, "kümeAdı")}' carries a single file; since a file cannot diverge from itself, the guard protects nothing in this set.`,
    oneri: (p) => `Add the second file to the set or drop the set from the twin list. Example: write the twin's name into the file list of set '${a(p, "kümeAdı")}'.`,
  },

};

/**
 * Kök kapısının bulgusunu kurar: cümleyi ikiz nöbeti kataloğundan alır, düzeyi
 * çağıran kapı seçer. Üretici yalnız olguyu ve konumu verir; cümle kurmaz.
 * Kimliği olmayan bir metin sessizce boş cümleye düşmesin diye katalogsuz kimlik
 * hata fırlatır — motor uydurma metin basmaz.
 */
export function ikizTanisi(
  kod: string,
  duzey: Duzey,
  baglam: TaniBaglami,
  konum: { satir?: number; sutun?: number },
  dil: CiktiDili = "tr",
): Tani {
  const haneler = {
    tr: { mesaj: IKIZ_NOBET_METINLERI[kod]?.mesaj(baglam), oneri: IKIZ_NOBET_METINLERI[kod]?.oneri?.(baglam) },
    en: { mesaj: IKIZ_NOBET_METINLERI_EN[kod]?.mesaj(baglam), oneri: IKIZ_NOBET_METINLERI_EN[kod]?.oneri?.(baglam) },
  };
  if (!haneler.tr.mesaj || !haneler.en.mesaj) throw new Error(`Tanı metni yok: ${kod}`);
  const metin = dilHanesi(haneler, dil);
  return {
    duzey,
    kod,
    mesaj: metin.mesaj,
    satir: konum.satir ?? 0,
    sutun: konum.sutun ?? 0,
    ...fileWordsOf(baglam),
    ...(metin.oneri === undefined ? {} : { oneri: metin.oneri }),
    dilMetinleri: {
      tr: { mesaj: haneler.tr.mesaj, ...(haneler.tr.oneri === undefined ? {} : { oneri: haneler.tr.oneri }) },
      en: { mesaj: haneler.en.mesaj, ...(haneler.en.oneri === undefined ? {} : { oneri: haneler.en.oneri }) },
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// KÖK YÜZEYİ NÖBETİNİN METİNLERİ (KYN-MTR-A04)
//
//   Kök yüzeyi nöbeti de çalışma alanı kökünde çalışan bir kapıdır ve bulguları
//   hiçbir varlığın karnesine yazılmaz; bu yüzden kimlikleri varlık siciline
//   girmez ve cümleleri ikiz nöbetinin yanında, kendi kataloğunda yaşar. Katalog
//   ayrı tutulur çünkü iki kapı ayrı sorular sorar: ikiz nöbeti iki dosyanın
//   özdeşliğini, kök yüzeyi nöbeti ise bir dosyanın dış dünyaya söylediği
//   kimliklerin hâlâ karşılığı olup olmadığını ölçer.
//
//   ÖNERİ CÜMLESİ DÜZELTMEYİ DAYATMAZ. Karşılıksız bir atfın üç meşru sebebi
//   olabilir: kimlik hâlâ yaşıyordur ve ilanı eksiktir, adı değişmiştir, ya da
//   metin bilinçli olarak geçmişi anlatmaktadır. Cümle üç ihtimali de söyler ve
//   kararı okuyana bırakır, çünkü nöbetin işi metni onarmak değil bulguyu
//   görünür kılmaktır.
// ═══════════════════════════════════════════════════════════════════════════

export const KOK_YUZEYI_METINLERI: Readonly<Record<string, OncekiTaniMetni>> = {
  "kök-yüzeyi-karşılıksız-atıf": {
    mesaj: (p) => `Kök yüzeyi '${a(p, "yol")}' içinde '${a(p, "kod")}' bir kimlik gibi yazılmış, fakat bu kimlik açık aracın hiçbir kaynağında tanımlı değil; deponun dünyaya bakan yüzü okuyucuyu bulunmayan bir adrese gönderiyor.`,
    oneri: (p) => `'${a(p, "kod")}' hâlâ yaşıyorsa tanımını ilan et; adı değiştiyse kök yüzeyindeki metni yeni adla güncelle; metin bilinçli olarak geçmişi anlatıyorsa kimliği anmak yerine olayı anlat, çünkü kök yüzeyi bir tarihçe değil bugünün tanıtımıdır.`,
  },
  "kök-yüzeyi-eksik-dosya": {
    mesaj: (p) => `İlan edilmiş kök yüzeyi '${a(p, "yol")}' diskte bulunamadı; ilan ile disk ayrıştığı için bu yüzey hiç ölçülemiyor.`,
    oneri: (p) => `Dosyayı yerine koy ya da kaydını kök yüzeyi listesinden düşür. Listedeki gerekçesi şudur: ${a(p, "ne")}.`,
  },
  "kök-yüzeyi-beyansız": {
    mesaj: (p) => `Çalışma alanı kökünde '${a(p, "yol")}' dosyası duruyor, fakat bu dosya ne kök yüzeyi olarak ne de kapsam dışı olarak ilan edilmiş; ilansız yapı zamanla nöbetin görüş alanından sessizce düşer.`,
    oneri: (p) => `'${a(p, "yol")}' dosyası bizim kimliklerimizi anlatıyorsa kök yüzeyi listesine ekle; dış dünyaya ait standart bir belgeyse kapsam dışı listesine gerekçesiyle yaz.`,
  },
  "kök-yüzeyi-evrensiz": {
    mesaj: (p) => `Kök yüzeyi nöbetinin atıf evreni olarak ilan edilen '${a(p, "evren")}' dizini bulunamadı; evren okunamadığı için hiçbir kimlik çözülemez ve nöbet yeşil veremez.`,
    oneri: (p) => `Nöbeti çalışma alanının kökünden koştur ya da '${a(p, "evren")}' dizininin yerinde olduğunu doğrula. Evren adı kaynakta ilan edilir; yerleşim gerçekten değiştiyse ilan da bilinçli olarak güncellenmelidir.`,
  },
};

export const KOK_YUZEYI_METINLERI_EN: Readonly<Record<string, OncekiTaniMetni>> = {
  "kök-yüzeyi-karşılıksız-atıf": {
    mesaj: (p) => `In root surface '${a(p, "yol")}', '${a(p, "kod")}' is written like an identity, yet no source of the open tool defines it; the face the repository shows to the world sends its reader to an address that does not exist.`,
    oneri: (p) => `If '${a(p, "kod")}' is still alive, declare its definition; if it was renamed, update the root surface text with the new name; if the sentence deliberately describes history, narrate the event instead of naming the identity, because a root surface is today's introduction rather than a chronicle.`,
  },
  "kök-yüzeyi-eksik-dosya": {
    mesaj: (p) => `Declared root surface '${a(p, "yol")}' was not found on disk; declaration and disk have diverged, so this surface cannot be measured at all.`,
    oneri: (p) => `Restore the file or drop its entry from the root surface list. The rationale recorded in the list is: ${a(p, "ne")}.`,
  },
  "kök-yüzeyi-beyansız": {
    mesaj: (p) => `File '${a(p, "yol")}' sits at the workspace root, yet it is declared neither as a root surface nor as being out of scope; undeclared structure quietly falls out of the guard's view over time.`,
    oneri: (p) => `If '${a(p, "yol")}' speaks about our identities, add it to the root surface list; if it is a standard document belonging to the outside world, record it in the out-of-scope list together with its rationale.`,
  },
  "kök-yüzeyi-evrensiz": {
    mesaj: (p) => `The directory '${a(p, "evren")}', declared as the reference universe of the root surface guard, was not found; no identity can be resolved while the universe is unreadable, so the guard cannot report green.`,
    oneri: (p) => `Run the guard from the workspace root, or verify that the '${a(p, "evren")}' directory is in place. The name of the universe is declared in the source; if the layout has genuinely changed, the declaration must be updated deliberately as well.`,
  },
};

/**
 * Kök yüzeyi kapısının bulgusunu kurar: cümleyi kendi kataloğundan alır, düzeyi
 * çağıran kapı seçer. İkiz nöbetinin kurucusuyla aynı sözleşmeyi taşır ve aynı
 * gerekçeyle katalogsuz kimlikte hata fırlatır — motor uydurma metin basmaz.
 */
export function kokYuzeyiTanisi(
  kod: string,
  duzey: Duzey,
  baglam: TaniBaglami,
  konum: { satir?: number; sutun?: number },
  dil: CiktiDili = "tr",
): Tani {
  const haneler = {
    tr: { mesaj: KOK_YUZEYI_METINLERI[kod]?.mesaj(baglam), oneri: KOK_YUZEYI_METINLERI[kod]?.oneri?.(baglam) },
    en: { mesaj: KOK_YUZEYI_METINLERI_EN[kod]?.mesaj(baglam), oneri: KOK_YUZEYI_METINLERI_EN[kod]?.oneri?.(baglam) },
  };
  if (!haneler.tr.mesaj || !haneler.en.mesaj) throw new Error(`Tanı metni yok: ${kod}`);
  const metin = dilHanesi(haneler, dil);
  return {
    duzey,
    kod,
    mesaj: metin.mesaj,
    satir: konum.satir ?? 0,
    sutun: konum.sutun ?? 0,
    ...fileWordsOf(baglam),
    ...(metin.oneri === undefined ? {} : { oneri: metin.oneri }),
    dilMetinleri: {
      tr: { mesaj: haneler.tr.mesaj, ...(haneler.tr.oneri === undefined ? {} : { oneri: haneler.tr.oneri }) },
      en: { mesaj: haneler.en.mesaj, ...(haneler.en.oneri === undefined ? {} : { oneri: haneler.en.oneri }) },
    },
  };
}

/**
 * KOD ÜSTÜ ORTAK CÜMLELER — tek bir tanı kimliğine ait olmayan, gösterim
 * katmanının konuştuğu metinler. Bir tanı seli tek satıra indirildiğinde
 * kullanıcının okuduğu özet cümlesi bunlardandır: kimliği ve düzeyi özetlenen
 * tanıdan devralır, cümlesi ise buradan gelir. Kaynağa gömülmezler, çünkü
 * kullanıcı onları da okur ve çevrilmeleri gerekir.
 */
export const ORTAK_TANI_METINLERI: Readonly<Record<string, (p: TaniBaglami) => string>> = {
  /**
   * Bir dosyada aynı tanıdan çok sayıda bulgu varken basılan özet satırı.
   * Cümle iki şeyi açıkça söyler, çünkü ikisi de karıştırıldı: saklanan sayı
   * YALNIZ bu dosyaya aittir ve türün koşum geneli ağırlığı bu satırda değil,
   * çıktının sonundaki tür dökümündedir.
   */
  dosyaBulguOzeti: (p) =>
    `Yalnız bu dosyada aynı türden ${a(p, "toplam")} bulgu var; ilk ${a(p, "sınır")} tanesi yukarıda tek tek listelendi, kalan ${s(p, "toplam") - s(p, "sınır")} tanesi bu satıra katlandı. Buradaki sayı tek bir dosyanın sayısıdır, türün toplamı değildir; bu türün çalışma alanı genelindeki gerçek toplamını çıktının sonundaki tür dökümü bölümünde okursun (tam listeyi görmek istersen denetimi \`--tam-liste\` ile koştur).`,
  /** Aynı özetin Proje kapısındaki hali — kapsam dosya değil Projedir. */
  projeBulguOzeti: (p) =>
    `Yalnız bu Proje kapısında aynı türden ${a(p, "toplam")} bulgu var; ilk ${a(p, "sınır")} tanesi yukarıda tek tek listelendi, kalan ${s(p, "toplam") - s(p, "sınır")} tanesi bu satıra katlandı. Buradaki sayı tek bir kapının sayısıdır, türün toplamı değildir; bu türün çalışma alanı genelindeki gerçek toplamını çıktının sonundaki tür dökümü bölümünde okursun (tam listeyi görmek istersen denetimi \`--tam-liste\` ile koştur).`,
  /**
   * Zorunlu kenar cümlesinin gövdesi kanondan gelir; motorun eklediği şey
   * yalnız hangi düğümün konuşulduğudur. İki parça burada birleşir ki kanon
   * cümlesi ile motor önekinin arası hiçbir dosyada ayrışmasın.
   */
  zorunluKenarCumlesi: (p) => `"${a(p, "ad")}" (${a(p, "kimlik")}) ${a(p, "kanonCumlesi", "")}`,
  /** Yüzey yapraklarının meşru ebeveyni — liste değil, insanca yazılmış bir yer. */
  yuzeyDuzeniEbeveyni: () => "bir yüzey düzeni (Ekran/Sütun/Satır…)",
  /** Eksik alan listesinde görünen belge borçlarının adları. */
  belgeEksikAdi: () => "belge açıklaması (-->| … |<--)",
  anlatiBelgesiEksikAdi: (p) => `anlatı belgesi (-->| ## ${d(p, "bölümler").join(" · ## ")} |<--)`,
  belgeBolumuEksikAdi: (p) => `belge bölümü "## ${a(p, "bölüm")}"`,
  /** Planlama evresinde yumuşatılan tanıların önerisine eklenen açıklama. */
  planlamaEvresiEki: () => "(planlama evresinde ilan meşru — `sarmal <giriş> --iskelet <hedef>` ile üret; kod başlayınca / 'bitti'de bu HATA olur.)",
};

/** Katalog üstü gösterim cümlelerinin İngilizce okuma yüzü. */
export const ORTAK_TANI_METINLERI_EN: Readonly<Record<string, (p: TaniBaglami) => string>> = {
  // KOD-INGILIZCE-YUZ: eksik-alan ve izinsiz-sarma listelerine giren adların İngilizce yüzü;
  // belge imleri dilin kendi söz dizimidir ve çevrilmez.
  yuzeyDuzeniEbeveyni: () => "a surface layout (Ekran/Sütun/Satır…)",
  belgeEksikAdi: () => "a document block (-->| … |<--)",
  anlatiBelgesiEksikAdi: (p) => `a narrative document (-->| ## ${d(p, "bölümler").join(" · ## ")} |<--)`,
  belgeBolumuEksikAdi: (p) => `the document section "## ${a(p, "bölüm")}"`,
  dosyaBulguOzeti: (p) =>
    `This file has ${a(p, "toplam")} findings of this kind. The first ${a(p, "sınır")} are listed above, ${s(p, "toplam") - s(p, "sınır")} more ${ekEn(s(p, "toplam") - s(p, "sınır"), "is", "are")} folded into this row. \`--full-list\` shows all of them.`,
  projeBulguOzeti: (p) =>
    `The project has ${a(p, "toplam")} findings of this kind. The first ${a(p, "sınır")} are listed above, ${s(p, "toplam") - s(p, "sınır")} more ${ekEn(s(p, "toplam") - s(p, "sınır"), "is", "are")} folded into this row. \`--full-list\` shows all of them.`,
};

/**
 * Kanonun `zorunluKenarlar` kayıtlarının İngilizce cümlesi; Türkçesi kayıtta yaşar (kayit.json).
 * The English sentences of the required fields; the Turkish ones live in the canon.
 */
export const REQUIRED_EDGE_TEXTS_EN: Readonly<Record<string, readonly [string, string]>> = {
  "konisiz-adım": ["is in progress, but its fields are empty (`görev`, `kabul`, `üretir`, …). Whoever does the work cannot see what is wanted.",
    "Write at least one of them: `görev` (the work), `kabul` (when it is done), `üretir` (the files it produces), `bağımlı`, `referans`. If the work has not started, set `durum: beklemede`."],
  "bağımlılık-beyansız": ["is in progress but does not say what has to come first (`bağımlı:`).",
    "Write `bağımlı: [ <ID> ]`. If nothing has to come first, write `bağımlı: []`."],
  "niyet-drift": ["is done but says neither what it produced (`üretir:`) nor how it was accepted (`kabul:`).",
    "Add `üretir: KOD-…` with the declared file, or `kabul: [ … ]` with the points that were checked."],
  "meyvesiz-geliştirme": ["is in progress but does not say which file it produces (`üretir:`).",
    "Add `üretir: KOD-…` and declare that Kod with its file. This is a suggestion; the work can go on."],
  "referanssız-geliştirme": ["is in progress but does not say which decision or source it is based on (`referans:`).",
    "Add `referans: [ <ID> ]` with the decision or the note behind it. This is a suggestion; the work can go on."],
  "öksüz-düğme": ["does not say what happens when it is pressed.",
    "Add one of these: `çağırır` (an endpoint), `gider` (a screen or a route), `gönderir` or `eylem`."],
  "kavuşumsuz-ekran": ["is not connected with the plan.", "Write the Adım that builds it in `referans:`."],
  "temasız-ekran": ["does not name its Tema, so nobody knows which colors and fonts it uses.",
    "Declare one Tema for the project and name it on every screen: `tema: TEM-…`."],
  "ölçüsüz-metin": ["does not say how large it is: is it a heading or body text?",
    "Write a role of the Tema in `stil:`: `başlık1` · `başlık2` · `başlık3` · `başlık4` · `gövde` · `etiket`."],
};

/** Zorunlu alanı eksik düğümün iki dildeki cümlesi. / The sentence for a node without a required field, in both languages. */
export function requiredEdgeFinding(kod: string, duzey: Duzey, baglam: { ad: string; kimlik: string; grup: readonly string[]; kanonCumlesi: string; oneri: string }, konum: { satir: number; sutun: number }): Tani {
  const own = REQUIRED_EDGE_TEXTS_EN[kod], group = baglam.grup.map((name) => `\`${name}:\``).join(" · ");
  const build = (p: TaniBaglami): Record<CiktiDili, { mesaj: string; oneri: string }> => ({
    tr: { mesaj: ORTAK_TANI_METINLERI.zorunluKenarCumlesi({ ...p, kanonCumlesi: baglam.kanonCumlesi }), oneri: baglam.oneri },
    en: { mesaj: `${a(p, "ad")} "${a(p, "kimlik")}" ${own?.[0] ?? (baglam.grup.length > 1 ? `needs at least one of these fields: ${group}.` : `does not name ${group}.`)}`, oneri: own?.[1] ?? `Add ${baglam.grup.length > 1 ? "one of them" : group}.` },
  });
  // Kanonun cümlesi kullanıcının sözü değildir; adları dosyanın diline çevrilir. / The sentence of the canon is no word of the user, so its names follow the file.
  const context = { ad: baglam.ad, kimlik: baglam.kimlik }, haneler = build(context);
  return { duzey, kod, mesaj: haneler.tr.mesaj, satir: konum.satir, sutun: konum.sutun, ...fileWordsOf(context, undefined, haneler, build), oneri: haneler.tr.oneri, dilMetinleri: haneler };
}

/** Bağlamdaki kullanıcı sözleri; yoksa alan hiç doğmaz. / The user's words in the context; without any the field is absent. */
type Face = { mesaj?: string | undefined; oneri?: string | undefined; tamMesaj?: string | undefined };
type Faces = Readonly<Record<CiktiDili, Face>>;
function fileWordsOf(baglam: TaniBaglami, tamBaglam?: TaniBaglami, plain?: Faces, build?: (baglam: TaniBaglami, tamBaglam?: TaniBaglami) => Faces): { fileWords?: readonly string[]; fileNames?: ReadonlyArray<readonly [string, string]> } {
  const marks = build && markedContext(baglam), marked = marks && build(marks, tamBaglam && (markedContext(tamBaglam) ?? tamBaglam));
  const faces = marked ? (["tr", "en"] as const).flatMap((dil) => (["mesaj", "oneri", "tamMesaj"] as const).map((face) => markedText(marked[dil][face], plain?.[dil][face]))) : [];
  const own = [...new Set([...faces.filter((text) => text !== undefined), ...ownWords(baglam), ...(tamBaglam ? ownWords(tamBaglam) : [])])], names = listedNames(baglam);
  return { ...(own.length ? { fileWords: own } : {}), ...(names.length ? { fileNames: names } : {}) };
}

/**
 * Tanıyı dosyasına bağlar: iki dilin cümlesinde de adlar dosyanın dilinde yazılır. Türkçe dosyada tanı AYNI nesnedir.
 * Attaches a finding to its file: the names in both sentences get the language of the file. For a Turkish file the
 * finding is the SAME object. Dosya yoksa (`undefined`: henüz kök dosyası olmayan klasör) adlar cümlenin dilini izler. /
 * Without a file, in a folder that has no root yet, the names follow the sentence. Denetim bunu tek yerde yapar (denetim.ts).
 * Bağlanan tanı bitmiştir: ikinci çağrı aynı nesneyi döner, yoksa kullanıcının sözü çevrilirdi. / An attached finding is
 * finished: a second call returns the same object, because it would translate the word of the user.
 */
export function attachToFile(tani: Tani, file: Lang | undefined, name: typeof nameAsInFile = nameAsInFile): Tani {
  if (file === "tr" || ATTACHED.has(tani)) return tani;
  const { fileWords, fileNames, ...rest } = tani;
  // Metin ancak okununca çevrilir: bir okuyan tek dil okur ve açık Adımların çoğunu hiç görmez.
  // A text is turned only when it is read: a reader reads one language and never sees most of the open steps.
  const face = <T extends TaniDilMetni>(copy: T, metin: TaniDilMetni, sentence: Lang): T => {
    for (const key of ["mesaj", "oneri", "tamMesaj"] as const) {
      const text = metin[key];
      if (text !== undefined) onFirstRead(copy, key, () => name(text, sentence, file ?? sentence, fileWords, fileNames));
    }
    return copy;
  };
  const spoken: Lang = tani.dilMetinleri && tani.mesaj === tani.dilMetinleri.en.mesaj ? "en" : "tr";
  const bound = face<Tani>({ ...rest }, tani, spoken);
  if (tani.dilMetinleri) {
    const { tr, en } = tani.dilMetinleri;
    bound.dilMetinleri = { tr: face({ ...tr }, tr, "tr"), en: face({ ...en }, en, "en") };
  }
  if (file) ATTACHED.add(bound);
  return bound;
}
const ATTACHED = new WeakSet<Tani>();

/** Değeri ilk okunuşta kurulan alan; yayma, JSON ve karşılaştırma onu her alan gibi okur. / A field whose value is made at the first read; spread, JSON and comparison read it like any field. */
function onFirstRead(target: object, key: string, make: () => string): void {
  const keep = (value: string): string => { Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true }); return value; };
  Object.defineProperty(target, key, { get: () => keep(make()), set: keep, enumerable: true, configurable: true });
}

/**
 * Bir tanının kimlik/konum/düzeyini koruyup yalnız okuma yüzünü seçer. `file` verilirse adlar o dosyanın diline
 * çevrilir; tek dosyayı denetleyen yüzeyler (editör, MCP) dili buradan geçirir.
 * Chooses the sentence of the reader. With `file` the names get that file's language; surfaces that check a single
 * file (editor, MCP) pass it here.
 */
export function taniDilineCevir(tani: Tani, dil: CiktiDili, file: Lang = "tr"): Tani {
  const bound = attachToFile(tani, file);
  const metin = bound.dilMetinleri?.[dil];
  if (!metin) return bound;
  // Kırpılmamış ikiz de haneyle birlikte döner; yoksa üst alan da düşer, çünkü
  // seçilen dilin ikizi yokken önceki dilin ikizini bırakmak iki dili karıştırır.
  const { tamMesaj: _eski, ...kalan } = bound;
  return { ...kalan, mesaj: metin.mesaj, oneri: metin.oneri, ...tamMesajEki(metin.tamMesaj, metin.mesaj) };
}

/**
 * Ayrıştırılamayan kaynağın tanı kimliği (kanonun DİL bölümü · sicilin önceki
 * kodları). MGZ-A03: komut satırı ve eklenti kimliği bu sabitten okur; kimlik
 * iki yerde ayrı ayrı yazılırsa iki yüz aynı kaydı farklı adla anlatabilir.
 * Kimlik bir kayıt alanı olarak yazılır, çünkü tanı sicilinin kaynak taraması
 * (motor-guven.test.ts) sicildeki her kimliğin üreticisini `kod: "…"` biçiminden tanır.
 */
const SOZ_DIZIM_KIMLIGI = { kod: "söz-dizim" } as const;
export const SOZ_DIZIM_KODU: string = SOZ_DIZIM_KIMLIGI.kod;

/** Listenin sonu beklenirken bulunan sözcük; başka hatada tanımsız. / The word found where a list should end; undefined for other errors. */
const wordInsteadOfEnd = (message: string): string | undefined =>
  /^"[)\]}]" \((?:parametre listesi|liste|harita) sonu\) bekleniyordu, "([\p{L}\p{N}_][^"\n]*)" bulundu\.$/u.exec(message)?.[1];

const shortened = (word: string): string => (word.length > 30 ? `${word.slice(0, 30)}…` : word);

/**
 * En sık iki yazım hatasının önerisi: unutulan virgül ve tırnaksız metin. Dosyanın bittiği yerde öneri yoktur.
 * Advice for the two most frequent writing mistakes: a forgotten comma and a text without quotation marks.
 */
function syntaxAdvice(found: string | undefined, english: string): Readonly<Record<CiktiDili, string>> | undefined {
  if (found === undefined || found === "dosya sonu") return undefined;
  const word = shortened(found);
  return {
    tr: `"${word}" yeni bir alan ya da ögeyse önüne virgül koy; bir metnin devamıysa metnin tamamını tırnak içine al. Örnek: \`Adım( kod: ADM-ORNEK, ne: "iki sözcük" )\`.`,
    en: `If "${shortened(english)}" starts a new field or item, put a comma before it; if it continues a text, put the whole text in quotation marks. Example: \`Adım( kod: ADM-EXAMPLE, ne: "two words" )\`.`,
  };
}

/**
 * Ayrıştırıcının dinamik söz-dizim cümlesini iki paralel tanı hanesine bağlar. Kırık dosyanın dili, hatanın yerine
 * kadar okunan sözcüklerden bellidir; belli değilse bağlayan yüzey projenin dilini verir.
 * Ties the sentence of the parser to both languages. The words read before the error tell the language of a broken file.
 */
export function sozDizimTanisi(hata: SozDizimHatasi): Tani {
  const instead = wordInsteadOfEnd(hata.message), advice = syntaxAdvice(instead, /was expected, "(.*)" was found\.$/u.exec(hata.ingilizceMesaj)?.[1] ?? instead ?? "");
  const tani: Tani = {
    duzey: "hata",
    kod: SOZ_DIZIM_KODU,
    mesaj: hata.message,
    ...(advice ? { oneri: advice.tr } : {}),
    // Bulunan söz kullanıcınındır; önerideki kısası da. / The word that was found belongs to the user, and so does its short form in the advice.
    ...(hata.found === undefined ? {} : { fileNames: [hata.found, shortened(hata.found)].map((word) => [`"${word}"`, `"${word}"`] as const) }),
    satir: hata.satir,
    sutun: hata.sutun,
    dilMetinleri: {
      tr: { mesaj: hata.message, ...(advice ? { oneri: advice.tr } : {}) },
      en: { mesaj: hata.ingilizceMesaj, ...(advice ? { oneri: advice.en } : {}) },
    },
  };
  return (hata.votes?.en ?? 0) > (hata.votes?.tr ?? 0)
    ? attachToFile(tani, "en")
    : tani;
}

/**
 * Önceki kanonun tanısını kurar: cümleyi katalogdan alır, düzeyi ve konumu
 * çağırandan. Katalogda karşılığı olmayan bir kimlik sessizce geçmez — motor
 * kendi sicilinde bulunmayan bir cümleyi uydurmaktansa durur.
 */
export function eskiTani(
  kod: string,
  duzey: Duzey,
  baglam: TaniBaglami,
  konum: { satir?: number; sutun?: number },
  dil: CiktiDili = "tr",
  tamBaglam?: TaniBaglami,
): Tani {
  const kataloglar = { tr: ONCEKI_TANI_METINLERI, en: ONCEKI_TANI_METINLERI_EN } as const;
  const build = (short: TaniBaglami, full?: TaniBaglami) => {
    const face = (metin?: OncekiTaniMetni): Face => ({ mesaj: metin?.mesaj(short), oneri: metin?.oneri?.(short), tamMesaj: full && metin?.mesaj(full) });
    return { tr: face(kataloglar.tr[kod]), en: face(kataloglar.en[kod]) };
  };
  const built = build(baglam, tamBaglam), { tr, en } = built;
  if (!tr.mesaj || !en.mesaj) throw new Error(`Tanı metni yok: ${kod}`);
  const haneler = { tr: { ...tr, mesaj: tr.mesaj }, en: { ...en, mesaj: en.mesaj } };
  const metin = dilHanesi(haneler, dil);
  return {
    duzey,
    kod,
    mesaj: metin.mesaj,
    satir: konum.satir ?? 0,
    sutun: konum.sutun ?? 0,
    ...fileWordsOf(baglam, tamBaglam, haneler, build),
    ...(metin.oneri === undefined ? {} : { oneri: metin.oneri }),
    ...tamMesajEki(metin.tamMesaj, metin.mesaj),
    dilMetinleri: {
      tr: {
        mesaj: haneler.tr.mesaj,
        ...(haneler.tr.oneri === undefined ? {} : { oneri: haneler.tr.oneri }),
        ...tamMesajEki(haneler.tr.tamMesaj, haneler.tr.mesaj),
      },
      en: {
        mesaj: haneler.en.mesaj,
        ...(haneler.en.oneri === undefined ? {} : { oneri: haneler.en.oneri }),
        ...tamMesajEki(haneler.en.tamMesaj, haneler.en.mesaj),
      },
    },
  };
}

/**
 * Yeni kanon tanısını kurar: metni katalogdan alır, düzeyi sicilin terfi
 * kademesinden okur. Üretici işlev yalnız olguyu ve konumu verir; cümleyi
 * kurmaz, düzeyi seçmez.
 */
export function yeniTani(
  kod: string,
  baglam: TaniBaglami,
  konum: { satir?: number; sutun?: number },
  dil: CiktiDili = "tr",
  tamBaglam?: TaniBaglami,
): Tani {
  const kataloglar = { tr: TANI_METINLERI, en: TANI_METINLERI_EN } as const;
  const tr = kataloglar.tr[kod];
  const en = kataloglar.en[kod];
  const kayit = YENI_TANI_INDEKS.get(kod);
  if (!tr || !en || !kayit) {
    throw new Error(`Tanı metni ya da sicil kaydı yok: ${kod}`);
  }
  // Cümle her dil için bir kez kurulur; kırpılmamış ikiz istendiğinde aynı şablon
  // ikinci kez, bu kez tam gövdeyle koşturulur. Metin elle kesilip yapıştırılmaz,
  // çünkü iki yüz tek şablondan doğmazsa zamanla birbirinden ayrışır.
  const build = (short: TaniBaglami, full?: TaniBaglami) => {
    const hane = (katalog: TaniMetni): TaniDilMetni => {
      const mesaj = katalog.mesaj(short);
      return { mesaj, oneri: katalog.oneri(short), ...tamMesajEki(full && katalog.mesaj(full), mesaj) };
    };
    return { tr: hane(tr), en: hane(en) };
  };
  const haneler = build(baglam, tamBaglam);
  const metin = dilHanesi(haneler, dil);
  return {
    duzey: kayit.kademe,
    kod,
    mesaj: metin.mesaj,
    satir: konum.satir ?? 0,
    sutun: konum.sutun ?? 0,
    ...fileWordsOf(baglam, tamBaglam, haneler, build),
    oneri: metin.oneri,
    ...tamMesajEki(metin.tamMesaj, metin.mesaj),
    dilMetinleri: haneler,
  };
}

/**
 * KPS-SIR-A01 · Yeni kanon tanısını sicilin TARİHSEL KAYIT düzeyine indirir. Kanon
 * bazı tanıların, ihlal edilen iş tamamen bittiğinde tarihsel bir kayıt olarak
 * daha alçak düzeyde konuştuğunu yazar; düzey üreticide seçilmez, sicilin
 * `tarihselKademe` alanından okunur. Alanı olmayan tanı için çağrı fırlatır, çünkü
 * sicilin izin vermediği bir düzey sessizce basılmamalıdır.
 */
export function tarihselTani(t: Tani): Tani {
  const duzey = YENI_TANI_INDEKS.get(t.kod)?.tarihselKademe;
  if (!duzey) throw new Error(`Tanının tarihsel kayıt düzeyi sicilde yok: ${t.kod}`);
  return { ...t, duzey };
}

/**
 * Öneri metninin YAPIŞTIRILABİLİR bir düzeltme iskeleti taşıyıp taşımadığını ölçer.
 *
 * Şart üç parçalıdır ve üçü birden aranır, çünkü yalnız "Örnek:" sözcüğünü aramak
 * şartı beyan eder ama ölçmez: saf düzyazı bir "Örnek:" cümlesi nöbetten geçerdi.
 *   ① metin bir örnek işareti taşır (Türkçe yüzde "Örnek:", İngilizce yüzde
 *      "Example:" · KOD-INGILIZCE-YUZ),
 *   ② örnek, ters tırnakla ayrılmış bir kod parçası içinde verilir,
 *   ③ o parça gerçekten bir iskelettir: alan ataması, çağrı imzası ya da işaret
 *      satırı biçiminde en az bir `:` veya `=` bağı kurar.
 * Böylece kullanıcı metni okuyup anlamak zorunda kalmadan doğrudan yapıştırabilir.
 */
export function yapistirilabilirOrnekVar(oneri: string | undefined): boolean {
  if (!oneri || !/(?:Örnek|Example):/.test(oneri)) return false;
  const parcalar = oneri.match(/`[^`]+`/g) ?? [];
  return parcalar.some((p) => {
    const govde = p.slice(1, -1).trim();
    // göç motor turu A08 kapanışı (devredilen bulgu D-8): belgesi ile davranışı ayrışıyordu —
    // belge `-->|` ve `|<--` belge imlerini izinli sayıyor, fakat altı karakterlik
    // uzunluk eşiği bu dört karakterlik imleri jeton denetimine varmadan
    // reddediyordu. DAVRANIŞ belgeye uyduruldu: belge imleri kendi başlarına
    // yapıştırılabilir bir iskelet parçasıdır ve uzunluk eşiğinden muaftır.
    // Öteki jetonlar için altı karakterlik alt sınır sürüyor.
    if (BELGE_IMLERI.some((im) => govde.includes(im))) return true;
    // KPS-MHR-A01 (MIM-3.4): düzeltmesi bir dosyanın ADINI değiştirmek olan tanıda
    // yapıştırılabilir iskelet tek bir taşıma komutudur; komut iki yol taşır ve
    // olduğu gibi kabuğa yapıştırılır. Yalnız iki bağımsız değişkenli taşıma tanınır.
    if (/^(?:git\s+mv|mv)\s+(?:--\s+)?"[^"]+"\s+"[^"]+"$/.test(govde)) return true;
    if (govde.length < 6) return false;
    // Yapısal jeton: alan ataması, çağrı imzası, kapsam ayracı,
    // çok satırlı değer ya da üretim bölgesi işareti.
    return /[:=]|[({[]|"""|<!--/.test(govde);
  });
}

/** Belge bloğu imleri — kısa oldukları için uzunluk eşiğinden muaftır (D-8). */
const BELGE_IMLERI: readonly string[] = ["-->|", "|<--"];

/**
 * Kataloğun sicille birebir olup olmadığını söyler.
 *
 * göç motor turu A08 kapanışı (devredilen bulgu D-5): bu işlev halka 2'de "katalog bütünlük
 * ölçeri" diye tanıtılmış fakat hiçbir çağıranı yazılmamıştı — ölü koddu ve
 * hiçbir şey ölçmüyordu. Kaldırmak yerine GERÇEK BİR NÖBETE bağlandı: üçlü
 * senkron nöbeti (motor-guven.test.ts) bu işlevi çağırır ve dönen listenin boş
 * olmasını şart koşar. Böylece sicile eklenip metni yazılmayan bir tanı kapıda
 * görünür; ayrıca `yeniTani()` kurucusunun çalışma anında fırlattığı hata,
 * fikstürü olmayan kimliklerde sessizce beklenmek zorunda kalmaz.
 */
export function metinsizYeniTanilar(): string[] {
  return [...YENI_TANI_INDEKS.keys()].filter((k) => !TANI_METINLERI[k]);
}

/** Ters yön: metni yazılmış fakat sicilde karşılığı olmayan kimlikler (D-5 ikizi). */
export function sicilsizTaniMetinleri(): string[] {
  return Object.keys(TANI_METINLERI).filter((k) => !YENI_TANI_INDEKS.has(k));
}
