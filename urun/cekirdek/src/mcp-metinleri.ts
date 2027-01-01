// ═══════════════════════════════════════════════════════════════════════════
// mcp-metinleri.ts — MCP araç kimlikleri ve okuma-yüzü metinleri
//
//   MCP araç listesi yabancı bir ajanın Sarmal'ı öğrendiği ilk yüzdür. Araç
//   adları ile parametre adları protokol kimliğidir; çevrilmez. Kullanıcıya
//   görünen araç ve parametre açıklamaları ise aynı kimliğin tr/en hanelerinde
//   burada yaşar. mcp.ts davranışı yürütür, cümle kurmaz.
//
//   Cümle okuyanın, `⟦…⟧` jetonundaki ad projenin dilindedir (voice.ts). Enum değerleri okuyanın dilinde listelenir;
//   sunucu iki dildeki değeri de kabul eder. Araç adları, girdi adları ve şema tipleri hiçbir dilde değişmez.
//   The sentence is in the reader's language, a name in a `⟦…⟧` token in the project's (voice.ts). Enum values are
//   listed for the reader and accepted in both languages. Tool names, argument names and types never change.
// ═══════════════════════════════════════════════════════════════════════════

import {
  CIKTI_DILLERI,
  type CiktiDili,
  type DilHaneleri,
} from "./cevir.ts";
import { toLower, TYPES, wordFor, type Lang } from "./vocabulary.ts";
import { voice } from "./voice.ts";

/** Araç adları protokol kimliğidir; çağrı uyumluluğu için sabit kalır. */
export const MCP_ARAC_ADI = {
  sef: "sef",
  ogret: "ogret",
  kavram: "kavram",
  karne: "karne",
  basla: "basla",
  dogus: "dogus",
  graf: "graf",
  gezin: "gezin",
  denetle: "denetle",
  kurallar: "kurallar",
  siniflama: "siniflama",
  denetleProje: "denetle-proje",
  iskelet: "iskelet",
  etki: "etki",
  bul: "bul",
  bicimle: "bicimle",
  prizma: "prizma",
  durumGuncelle: "durum-guncelle",
} as const;

export type McpAracAdi = (typeof MCP_ARAC_ADI)[keyof typeof MCP_ARAC_ADI];

/** Dinamik enum ve açıklama parçaları kanonik kaynaklarından bağlamla gelir. */
export interface McpMetinBaglami {
  readonly kuralBolumleri: readonly string[];
  readonly sablonTurleri: readonly string[];
  readonly adimDurumlari: readonly string[];
  /** Doğuşun iki türü, okuyanın dilinde. / The two kinds of birth, in the reader's language. */
  readonly birthKinds?: readonly string[];
}

const BIRTH_KINDS: readonly string[] = ["proje", "calisma-alani", "sirket"];

type AciklamaKurucu = (baglam: McpMetinBaglami) => string;
type ParametreTuru = "string" | "boolean";

export interface McpParametreMetni {
  readonly type: ParametreTuru;
  readonly enum?: readonly string[] | ((baglam: McpMetinBaglami) => readonly string[]);
  readonly description: DilHaneleri<string>;
}

/**
 * MCP `Tool` ek açıklaması — alan adları protokol şemasından alınmıştır
 * (schema 2025-06-18: `Tool.title`, `Tool.annotations` → `ToolAnnotations`
 * içinde `title` · `readOnlyHint` · `destructiveHint`).
 *
 * `readOnlyHint` ZORUNLUDUR: her araç "diske dokunur muyum" sorusunu açıkça
 * yanıtlar; beyansız araç sessiz varsayılana düşerdi ve sessiz varsayılan
 * yanlış güven üretir. `destructiveHint` ise YALNIZ yazan araçta anlamlıdır —
 * protokolün kendi cümlesi "meaningful only when `readOnlyHint == false`"
 * der — bu yüzden okur ilan edilmiş araca yazılması nöbetle yasaklanır.
 *
 * Beyan dekoratif değildir: mcp-ek-aciklama nöbeti her aracı geçici bir
 * çalışma alanında GERÇEKTEN koşturur ve dosya ağacını önce/sonra karşılaştırır;
 * beyan ile ölçüm ayrışırsa süit kırmızıya döner.
 */
export interface McpEkAciklama {
  readonly title: DilHaneleri<string>;
  readonly readOnlyHint: boolean;
  readonly destructiveHint?: boolean;
}

export interface McpAracMetni {
  readonly ekAciklama: McpEkAciklama;
  readonly description: DilHaneleri<AciklamaKurucu>;
  readonly inputSchema: {
    readonly type: "object";
    readonly properties: Readonly<Record<string, McpParametreMetni>>;
    readonly required?: readonly string[];
  };
}

const aciklama = (
  tr: AciklamaKurucu,
  en: AciklamaKurucu,
): DilHaneleri<AciklamaKurucu> => ({ tr, en });

/** Okur araç: diske dokunmaz, bu yüzden yıkıcılık ipucu bilinçli olarak yazılmaz. */
const okur = (tr: string, en: string): McpEkAciklama => ({
  title: { tr, en },
  readOnlyHint: true,
});

/** Yazar araç: yıkıcılık ipucu ZORUNLU olarak beyan edilir — sessiz varsayılan
 *  (protokolde `destructiveHint` varsayılanı `true`) yanlış korku üretir. */
const yazar = (tr: string, en: string, destructiveHint: boolean): McpEkAciklama => ({
  title: { tr, en },
  readOnlyHint: false,
  destructiveHint,
});

const parametre = (
  type: ParametreTuru,
  tr: string,
  en: string,
  secenekler?: readonly string[] | ((baglam: McpMetinBaglami) => readonly string[]),
): McpParametreMetni => ({
  type,
  ...(secenekler ? { enum: secenekler } : {}),
  description: { tr, en },
});

/**
 * EKL-F6-A07 · HTR-MCP-DIZINI-OTURUMDAN-TUREMIYOR: çalışma-alanı kökü isteyen
 * araçların ortak `dizin` parametresi. Sunucu kullanıcı düzeyinde kayıtlı olduğu
 * için her klasörde açılır; dizin verilmeyen çağrı oturumun çalışma dizininde
 * çalışır ve o dizinin dışındaki bir yol cevabın ilk cümlesinde bildirilir.
 */
const dizinParametresi = (tr: string, en: string): McpParametreMetni => parametre(
  "string",
  `${tr} (mutlak yol önerilir). Verilmezse oturumun çalışma dizini kullanılır; bu dizinin dışındaki bir yol cevabın başında bildirilir.`,
  `${en} (an absolute path is recommended). When omitted, the working folder of the session is used; a path outside it is reported at the start of the answer.`,
);

/** EKL-F6-A07: kök dışı dizin notu — cevabın ilk cümlesidir ve iş yine yapılır. */
export const MCP_KOK_DISI_NOTU: DilHaneleri<(dizin: string, oturum: string) => string> = {
  tr: (dizin, oturum) =>
    `⚠️ Verilen dizin (${dizin}) bu oturumun çalışma dizininin (${oturum}) dışındadır; araç istenen dizinde çalıştı, fakat sonuç oturumun kendi ağacına ait olmayabilir.`,
  en: (dizin, oturum) =>
    `⚠️ The given folder (${dizin}) is outside this session's working folder (${oturum}); the tool ran in the requested folder, but the result may not belong to the session's own tree.`,
};

/**
 * tools/list yüzünün tek kaynağı. Nesne sırası mevcut araç sırasını korur;
 * araç adı nesne anahtarıdır ve şema üreticisi `name` alanını buradan türetir.
 */
export const MCP_ARAC_METINLERI: Readonly<Record<McpAracAdi, McpAracMetni>> = {
  [MCP_ARAC_ADI.sef]: {
    ekAciklama: okur("Adım brifingi üret", "Build a step briefing"),
    description: aciklama(
      () =>
        "Bir Adım KOD'u için ŞEF'in koni + beceri + kısıt-dolu prompt'unu üretir " +
        "(bağlam montajı). Üretilen istem Adım'ın görevini, kabul ölçütünü, sınırlarını ve " +
        "referans hükümlerini taşır; Görev'le atanan Etmen'in becerileri de enjekte edilir. " +
        "`dizin` bir çalışma-alanı (.sar ağacı kökü).",
      () =>
        "Builds the complete briefing of ⟦a:Adım⟧ as one prompt: its task, its acceptance criteria, its limits, " +
        "the text of everything it refers to, the ⟦Takım⟧ and the stack, and the skill cards that apply. When ⟦a:Görev⟧ " +
        "assigns ⟦a:Etmen⟧, the skills of that ⟦Etmen⟧ are added. Call it before you work on ⟦a:Adım⟧. " +
        "`dizin` is the root folder of the .sar tree.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        adim: parametre("string", "Adım KOD'u (biçim: <ONEK>-<KONU>-A<NN>)", "⟦Adım⟧ ⟦KOD~ID⟧ (usually ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧-A<NN>)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "root folder of the .sar tree"),
      },
      required: ["adim"],
    },
  },

  [MCP_ARAC_ADI.ogret]: {
    ekAciklama: okur("Sarmal'ı öğret", "Teach Sarmal"),
    description: aciklama(
      () =>
        "Sarmal öğretim kapısı: konusuz çağrı KANONDAN üretilen karşılama kartını döndürür " +
        "(kopyalanabilir minimal proje + tam omurga + koni alanları + zorunlu kenarlar — CLI `sarmal ogret` ile AYNI kaynaktan üretilir); " +
        "`konu` verilirse ogreti/ogrenme/ rafındaki eşleşen Beceri kartının TAM metni döner; konu bir ad (ör. 'uretir-kenari') ya da BCR-<KONU> biçiminde bir kart kodu olabilir.",
      () =>
        "Teaches Sarmal. Without `konu` it returns the welcome card, which is generated from the canon " +
        "(a small project to copy, the levels of a plan, the fields of ⟦a:Adım⟧ and the required fields; the same card as `sarmal teach`). " +
        "With `konu` it returns the FULL skill card on that topic; the topic is a name (for example 'uretir-kenari') or the id of a card (BCR-<TOPIC>). " +
        "The skill cards are written in Turkish; the words in their examples have an English spelling too.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        konu: parametre("string", "beceri konusu ya da kodu (ad: ör. 'uretir-kenari' · kod biçimi: BCR-<KONU>); boş = karşılama kartı", "⟦Beceri⟧ topic or id (name: for example, 'uretir-kenari' · id format: BCR-<TOPIC>); empty returns the welcome card"),
      },
    },
  },

  [MCP_ARAC_ADI.kavram]: {
    ekAciklama: okur("Kavram sorgula", "Look up a concept"),
    description: aciklama(
      () =>
        "Tasarım/yazılım kavramı sorgusu — niyet diyaloğunun kapısı (BCR-NIYET-DIYALOGU). " +
        "`kelime` verilirse kanon yolu + Flutter/React/SwiftUI + arkayüz eşlemesi + TR↔EN terim döner; " +
        "`baglam` verilirse (ör. 'Ekran', 'Adım.görev') o bağlamın aday kavram aileleri (soru + üyeler, tam eşlemeli) döner. " +
        "Veri DİSKTEN okunur, böylece kanon her zaman günceldir (ogreti/bilgi/tasarim_sozlugu). " +
        "SINIR: araç ÖNERİ sunar, seçim yapmaz.",
      () =>
        "Looks up a concept of design or software. " +
        "With `kelime` it returns the path of the concept, its counterparts in Flutter, React, SwiftUI and the backend, and the Turkish and English terms; " +
        "with `baglam` (for example '⟦Ekran⟧' or '⟦Adım⟧.⟦görev⟧') it returns the families of concepts that fit there, each with its question and its members. " +
        "It offers OPTIONS and does not choose.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kelime: parametre("string", "aranacak Türkçe/İngilizce terim (ör. 'kapsayıcı', 'hover')", "Turkish or English term to look up (for example, 'container' or 'hover')"),
        baglam: parametre("string", "harita bağlam anahtarı (ör. 'Ekran', 'Adım.görev')", "map context key (for example, '⟦Ekran⟧' or '⟦Adım⟧.⟦görev⟧')"),
      },
    },
  },

  [MCP_ARAC_ADI.karne]: {
    ekAciklama: okur("Etmen karnesini oku", "Read the agent scorecard"),
    description: aciklama(
      () =>
        "Etmen karne raporu — Founder-onaylı ⭐ beş-derece skalası ve kadrodaki Etmen dökümü. " +
        "Sicil verisi henüz toplanmadığından hiçbir etmene derece BASILMAZ; rapor 'henüz sicil yok' der. " +
        "Ağırlık ve formül örtü tarafının gizli politikasıdır, bu araçta yaşamaz.",
      () =>
        "The scorecard of the agents: the ⭐ scale from one to five and the list of every ⟦Etmen⟧ in the project. " +
        "The records behind a grade are not collected yet, so no ⟦Etmen⟧ gets a grade and the answer says 'no records yet'.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("çalışma alanı kökü", "workspace root"),
      },
    },
  },

  [MCP_ARAC_ADI.basla]: {
    ekAciklama: okur("Doğuş rehberi ve şablon iste", "Get the project guide and a template"),
    description: aciklama(
      (b) =>
        "DOĞUŞ REHBERİ: bir Sarmal projesinin ya da düğümünün yazım SIRASINI bildirir — " +
        "anadizin ve Teknoloji, sonra Faz, Blok ve Katman ekseni, sonra Adım KONİSİ, sonra KAVUŞUM " +
        "omurgası. Tür verilirse KONİ-DOLU şablon döner. Türler: " + b.sablonTurleri.join(" · ") + ". " +
        "Bu araç REHBER ve şablon verir; dosyayı AJAN yazar — burası yönetişim katmanıdır, derleyici değil.",
      (b) =>
        "PROJECT GUIDE: gives the ORDER in which a Sarmal project is written: " +
        "the root file with every ⟦Teknoloji⟧ first, then ⟦Faz⟧, ⟦Blok⟧, ⟦Katman⟧ and ⟦AltKatman⟧, then ⟦Adım⟧ with its full context. " +
        "With `tur` it returns a complete template to fill in. Kinds: " + b.sablonTurleri.join(" · ") + ". " +
        "It only gives guidance; you write the file yourself.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        tur: parametre("string", "Doğurulacak düğüm türü (verilmezse omurga + tür listesi döner)", "kind of the template (when omitted, returns the guide and the list of kinds)", (b) => b.sablonTurleri),
        lang: parametre("string", "Şablonun dili: tr ya da en (verilmezse bu klasördeki projenin dili, proje yoksa okuyanın dili)", "language of the template: tr or en (defaults to the language of the project in this folder, else of the reader)", ["tr", "en"]),
      },
    },
  },

  [MCP_ARAC_ADI.dogus]: {
    // Ölçüm: dogus.ts var olan dosyayı existsSync ile atlar ve raporlar; yazım
    // yalnız EKLEYİCİDİR, bu yüzden yıkıcılık ipucu dürüstçe yanlış beyan edilir.
    ekAciklama: yazar("Doğuş paketini diske yaz", "Create a project or a workspace", false),
    description: aciklama(
      () =>
        "DOĞUŞ PAKETİ (DPK-A02 · flutter-create paritesi): hedef dizinde ÇALIŞIR proje doğurur — " +
        "giriş ilanı (Kitaplık kademeli) + is/durum/durum_devir + ogreti/ogrenme/dersler+geribildirim + " +
        "is/plan/faz/1_dogus (Faz dosyası düzeninde, katı rejimde tam-zincir, koni-dolu ilk Adım). KÖKÜN KAPILARI da doğar: " +
        "küresel yok sayma kuralına karşı `!*.sar` istisnası, Sarmal sunucusunu çözen yürütücü ayarı, " +
        "bayt özdeş yönerge ikizi (CLAUDE.md ≡ AGENTS.md), doğuş kilidi ile denetim kancası ve kanon " +
        "işaretçisi; hepsi doğan kökün KENDİ dosyalarında yaşar, küresel ayara dokunulmaz. " +
        "ÖNCE SORAR: tur alanı proje ise hedef doğrudan Proje kökü olur; " +
        "calisma-alani ise hedef ÇalışmaAlanı kökü olur ve ilk proje onun altında kendi köküyle doğar (MIM-1.1); " +
        "sirket ise hedef bir şirket binası olur: en üst katta yasa raflarıyla (anayasa, yönetmelikler, kararlar, arayüz dili) " +
        "yönetim katı, onun altındaki katta ofisler alanında adı verilen ofisler doğar ve logo alanında verilen SVG çekirdeğin " +
        "süzgecinden geçerse marka rafına kopyalanır; " +
        "tur verilmezse araç yazmadan soruyu döndürür. Doğan proje denetle'den sıfır hata ile çıkar; her dosya " +
        "kendi doldurma öğretisini taşır. Var olan dosya ASLA ezilmez — atlanır ve raporlanır; tek istisna yok " +
        "sayma dosyasıdır ve orada da hiçbir satır silinmez, yalnız eksik satırlar sona eklenir: küresel " +
        "yok sayma kuralının istisnası ile motorun iz klasörü (`.sarmal/`). " +
        "`basla` REHBER verir (yazmaz), bu araç PAKETİ YAZAR; ikisi kardeştir.",
      () =>
        "NEW PROJECT (like flutter create): creates a WORKING project in the target folder: " +
        "the root file with its libraries and shelves; ⟦is/durum/durum_devir~work/status/handover⟧; ⟦ogreti/ogrenme/dersler~learning/notes/lessons⟧ and ⟦geribildirim~feedback⟧; " +
        "and ⟦is/plan/faz/1_dogus~work/plan/phase/1_foundation⟧, the first ⟦Faz⟧ with a complete first ⟦Adım⟧. It also creates the protections of the root: " +
        "a `!*.sar` exception against a global ignore rule, the MCP settings for this server, " +
        "two identical instruction files (CLAUDE.md and AGENTS.md), the birth lock, the audit gate and the pointer to the types; " +
        "all of them are files of the new root, and no global setting is touched. " +
        "IT ASKS FIRST: with tur = project the target becomes the ⟦Proje⟧ root; " +
        "with tur = workspace the target becomes the ⟦ÇalışmaAlanı⟧ root and the first project is created inside it with its own root file; " +
        "with tur = company the target becomes a company building: the management floor with its law shelves (constitution, regulations, " +
        "decisions, interface language) on the top floor and the offices named in ofisler on the floor below it, and the SVG given in logo is copied " +
        "to the brand shelf when it passes the filter of the engine; " +
        "when tur is omitted the tool returns the question without writing. The new project passes denetle-proje with zero errors, " +
        "and every file says how to fill it in. Existing files are NEVER overwritten; they are skipped and reported. " +
        "The one exception is the ignore file: no line in it is deleted, only missing lines are added at the end " +
        "(the exception above and the trace folder of the engine, `.sarmal/`). " +
        "`basla` gives the guide and writes nothing; this tool writes the files.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        hedef: parametre("string", "Projenin, çalışma alanının ya da şirket binasının doğacağı dizin (yoksa oluşturulur)", "folder where the project, the workspace or the company building will be created (created if absent)"),
        tur: parametre("string", "Ne doğacak: proje (hedef doğrudan Proje kökü olur) · calisma-alani (hedef ÇalışmaAlanı kökü olur, ilk proje altında kendi köküyle doğar) · sirket (hedef katları, yönetim katı ve ofisleri olan bir şirket binası olur); verilmezse araç hiçbir dosya yazmadan bu soruyu sorar", "what to create: project (the target becomes the ⟦Proje⟧ root) · workspace (the target becomes the ⟦ÇalışmaAlanı⟧ root and the first project is created inside it with its own root file) · company (the target becomes a company building with floors, a management floor and offices); when omitted the tool asks this question without writing any file", (b) => b.birthKinds ?? BIRTH_KINDS),
        ad: parametre("string", "Projenin, çalışma alanının ya da şirketin adı (verilmezse hedef dizinin adı kullanılır)", "name of the project, the workspace or the company (when omitted, uses the target folder name)"),
        proje: parametre("string", "Çalışma alanı seçildiğinde altında doğacak ilk projenin adı (verilmezse ilk_proje)", "name of the first project in the workspace (when omitted, first_project)"),
        ofisler: parametre("string", "Şirket binası seçildiğinde ikinci katta doğacak ofislerin görünen adları, virgülle ayrılmış (örnek: \"Ürün, Satış\"); verilmezse bina ofissiz doğar", "names of the offices on floor 2 of a company building, separated by commas (for example \"Product, Sales\"); when omitted the building has no office yet"),
        logo: parametre("string", "Şirket binasının logosu: bir SVG dosyasının yolu; dosya çekirdeğin süzgecinden geçerse marka rafına kopyalanır ve bina planına yazılır, geçmezse yazılmaz ve nedeni raporda söylenir", "logo of the company building: the path of an SVG file; it is copied to the brand shelf and written into the building plan when it passes the filter of the engine, otherwise it is not written and the report says why"),
        zemin: parametre("string", "Şirket binası seçildiğinde zemin katında (kat sıfır) doğacak kitaplıkların görünen adları, virgülle ayrılmış (örnek: \"Platform, Ortak\"); bütün ofislerin dayandığı ortak omurganın yeridir, verilmezse bina zeminsiz doğar", "names of the libraries on the ground floor (floor zero) of a company building, separated by commas (for example \"Platform, Shared\"); it is the place of the backbone that every office stands on, and when omitted the building has no ground floor"),
        ofisKlasoru: parametre("string", "Şirket binası seçildiğinde ofisleri toplayan klasörün adı (örnek: \"ofisler\"); verilirse ofisler onun içinde doğar, klasörün kendi katı olmaz ve her ofis kendi katını ilan eder; verilmezse ofisler köke doğar", "name of the folder that gathers the offices of a company building (for example \"offices\"); the offices are created inside it, the folder has no floor of its own and every office declares its floor; when omitted the offices are created under the root"),
        numarali: parametre("boolean", "true → ofis klasörlerinin adı çağrıdaki sıra numarasıyla başlar (01_, 02_); numara bir kez verilir ve ofislerin sırasını dosya gezgininde sabitler", "true makes every office folder start with its number in the call (01_, 02_); the number is given once and keeps the order of the offices in the file explorer"),
        lang: parametre("string", "Doğacak dosyaların, klasörlerin ve yönergelerin dili: tr ya da en (verilmezse okuyanın dili)", "language of the new files, folders and instructions: tr or en (defaults to the language of the reader)", ["tr", "en"]),
      },
      required: ["hedef"],
    },
  },

  [MCP_ARAC_ADI.graf]: {
    ekAciklama: okur("Proje grafını oku", "Read the project graph"),
    description: aciklama(
      () =>
        "Projenin kanonik grafını döndürür. `kok` verilmezse özet gelir (karne, tip dökümü, kök düğümler, içeriği olan klasörler); " +
        "`kok` verilirse o düğümün alt-grafı JSON olarak gelir (kapsananlar+atalar+ileri kapanış): " +
        "düğümler (kod·tip·durum·kapsayan içerme-kenarı·klasör·öncekiler/sonrakiler bağımlılık-kenarları) " +
        "+ kopuk uçlar + özet. Kök bir Raf ya da Kitaplıksa klasörünün içeriği de gelir: dosya dosya, her dosyanın taşıdığı düğümlerle. " +
        "Çıktı 'bu değişiklik neyi etkiler', 'plan nerede' ve 'bu klasörde ne var' " +
        "sorularının verisini taşır. " +
        "YALNIZ okuma — yazım koniYaz kapısından geçer.",
      () =>
        "Returns the graph of the project: " +
        "without `kok` a summary; with `kok` the part around that node as JSON (what it contains, what contains it, and everything that waits for it). " +
        "Every node in that JSON lists the nodes it waits for and the nodes that wait for it; references that lead nowhere have a list of their own. The keys are in the language of the project. " +
        "When `kok` is a shelf or a library, the contents of its folder come too: file by file, with the nodes each file holds. " +
        "It answers 'where does the plan stand?', 'what depends on what?' and 'what is in this folder?'. READ ONLY.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "root folder of the .sar tree"),
        kok: parametre("string", "isteğe bağlı odak KOD — alt-graf filtresi (biçim: <ONEK>-<KONU>)", "optional ⟦KOD~ID⟧: return only the part of the graph around this node (usually ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧)"),
      },
    },
  },

  [MCP_ARAC_ADI.gezin]: {
    ekAciklama: okur("Tanıma ve atıflara git", "Go to definition and references"),
    description: aciklama(
      () =>
        "Bir KOD'un TANIMINI ve TÜM ATIFLARINI dosya:satır:sütun konumlarıyla döndürür — " +
        "geliştiricinin F12 (tanıma-git) + ⇧F12 (referans-bul) kısayollarının ajan ikizi. " +
        "Sonuç kimlik indeksinden gelir ve 'bu Adım nerede tanımlı, kimler bağımlı?' sorusunu " +
        "karşılar: bağımlı:/uygular:/çağır yapısal atıfları + string/yorum içi " +
        "metin atıfları dahil; atıf evreni .sar, .md ve .ts dosyalarını kapsar (KARARLAR/CHANGELOG/" +
        "kod-yorumu dokunuşları da görünür). Kırık atıf (tanımı yok) ve yinelenen tanım dürüstçe " +
        "raporlanır. Etki analizi için graf aracını tamamlar: graf KENARLARI verir, gezin KONUMLARI.",
      () =>
        "Returns the DEFINITION and ALL REFERENCES of the node with a given ⟦KOD~ID⟧, with file:line:column locations, like F12 (go to definition) and ⇧F12 (find references) in an editor. " +
        "It answers 'where is this ⟦Adım⟧ defined, and what depends on it?'. " +
        "The references are the edges (⟦bağımlı⟧, ⟦uygular⟧, ⟦çağır~call⟧ and the like) and every mention in a text or a comment, " +
        "in .sar, .md and .ts files. " +
        "An id without a definition and an id that is defined twice are reported. graf gives the EDGES, gezin gives the PLACES.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kod: parametre("string", "Aranan KOD (düğüm, karar ya da akış kimliği)", "⟦KOD~ID⟧ to locate (of any node, for example a step or a decision)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "root folder of the .sar tree"),
      },
      required: ["kod"],
    },
  },

  [MCP_ARAC_ADI.denetle]: {
    ekAciklama: okur("Tek .sar kaynağını denetle", "Check a single .sar source"),
    description: aciklama(
      () =>
        "Bir .sar kaynağını Sarmal motoruyla denetler; Türkçe, konumlu drift " +
        "tanılarını (SNF-0 şema + sarma uyumu) döndürür. " +
        "ÇalışmaAlanı örtüsü (ortu.json enum genişletmesi) `yol` verilirse dosyanın " +
        "dizininden, yoksa `dizin` argümanından find-up ile çözülür (A11/E2). " +
        "⚠️ SINIR (A7): bu araç TEK DOSYA/KAYNAK denetler — dosyalar-arası kapılar " +
        "(kırık-referans · kayıp-yapı/disk-mutabakat · DAG/döngü · kural-motoru) " +
        "BURADA KOŞMAZ; onlar `denetle-proje` aracında ya da CLI `sarmal denetle <dizin>` " +
        "komutunda koşar. Tek-dosya yeşili PROJE yeşili DEĞİLDİR; TAM-yeşil demek " +
        "sıfır hata ve sıfır uyarı demektir.",
      () =>
        "Checks one .sar source and returns every finding with its line and column: unknown types and fields, wrong values, missing fields and types that may not stand where they do. " +
        "The overlay file with your own values (⟦ortu.json~overlay.json⟧) is searched upwards from the folder of the file when `yol` is given, otherwise from `dizin`. " +
        "⚠️ This tool checks ONE FILE. Everything that needs the whole project DOES NOT RUN HERE: broken references, the comparison with the disk, cycles and the project rules. " +
        "For these use the tool `denetle-proje` or the command `sarmal check <folder>`. " +
        "One clean file IS NOT a clean project; CLEAN means zero errors and zero warnings.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kaynak: parametre("string", ".sar kaynak metni (doğrudan denetlenir)", ".sar source text to check directly"),
        yol: parametre("string", ".sar dosya yolu (kaynak verilmezse dosyadan okunur; örtü bu dizinden çözülür)", ".sar file path (read when `kaynak` is omitted; the overlay is searched upwards from its folder)"),
        dizin: parametre("string", "çalışma-alanı dizini — kaynak-metin denetlenirken örtü (ortu.json) buradan çözülür (opsiyonel); oturumun çalışma dizini dışındaki bir yol cevabın başında bildirilir", "folder from which the overlay (⟦ortu.json~overlay.json⟧) is searched when you check source text (optional); a path outside the working folder of the session is reported at the start of the answer"),
        agac: parametre("boolean", "true → yanıta yapı ağacı da eklenir (CLI --agac ile birebir aynı çekirdek)", "true adds the tree of the file to the answer"),
      },
    },
  },

  [MCP_ARAC_ADI.kurallar]: {
    ekAciklama: okur("Kanon kurallarını oku", "Read the canon rules"),
    description: aciklama(
      (b) =>
        "Sarmal kanon kurallarını (yasa/kanon) döndürür — projenin anayasası. " +
        "Kategorisiz çağrı: bölüm listesi + kural↔kapı haritası. " +
        "Bölümler: " + b.kuralBolumleri.join(" · ") + ". " +
        "Kurallar .sar kaynağıyla gelir (dil kendini kendi diliyle anlatır).",
      (b) =>
        "Returns the rules of Sarmal, the constitution of every project. " +
        "Without `kategori` it returns the list of sections and shows which diagnostic guards which rule. " +
        "Sections: " + b.kuralBolumleri.join(" · ") + ". " +
        "The rules come as .sar source; their sentences are Turkish and are not translated.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kategori: parametre("string", "Kanon bölümü (verilmezse bölüm listesi + harita döner)", "section of the canon (when omitted, returns the list of sections)", (b) => b.kuralBolumleri),
      },
    },
  },

  [MCP_ARAC_ADI.siniflama]: {
    ekAciklama: okur("Tip kanonunu oku", "Read the type canon"),
    description: aciklama(
      () =>
        "SNF-0 tip kanonunu döndürür — hangi tip, kenar ve sarma ilişkisinin geçerli olduğunu bildirir. " +
        "Tipsiz çağrı: genel bakış (aileler · tipler · kenarlar · yüzey kuralı). " +
        "Tip verilirse: o tipin ailesi, şeması (zorunlu/enum/tür), sarma ilişkileri.",
      () =>
        "Says which types, fields and edges exist and what may stand inside what. " +
        "Without `tip` it returns an overview of all families, types and edges. " +
        "With `tip` it returns one type: its family, its required fields, the values each field accepts, and where the type may stand.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        tip: parametre("string", "Widget tip adı (örn. Adım, Etmen, Takım)", "Type name (for example, ⟦Adım⟧, ⟦Etmen⟧, or ⟦Takım⟧)"),
      },
    },
  },

  [MCP_ARAC_ADI.denetleProje]: {
    // Ölçüm: alt-süreç CLI `sarmal denetle <dizin>` yolunda tek bir yazım çağrısı
    // yoktur (mühürleme `kilitle` komutunun işidir), bu yüzden köprü de okurdur.
    ekAciklama: okur("Projeyi baştan sona denetle", "Check the whole project"),
    description: aciklama(
      () =>
        "PROJE TAM-denetimi: CLI `sarmal denetle <dizin>` alt-süreç olarak koşulur, çıktı " +
        "AYNEN döner (tek-kaynak — MCP ayrı denetim mantığı taşımaz). MCP `denetle` aracının " +
        "TEK-DOSYA sınırını (A7) aşar: kırık-referans · disk-mutabakat · DAG/döngü · " +
        "kural motoru dahil TÜM bekçiler koşar; proje BÜTÜNÜNÜN drift hükmü bu yüzeyden " +
        "ya da CLI'den gelir.",
      () =>
        "Checks the WHOLE project and returns the same answer as the command `sarmal check <folder>`. " +
        "Everything runs: every file on its own, broken references, the comparison with the disk, cycles and the project rules. " +
        "Only this tool can say that a project is clean; `denetle` sees one file.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("proje/çalışma-alanı dizini — .sar ağacı kökü", "root folder of the project or workspace"),
      },
    },
  },

  [MCP_ARAC_ADI.iskelet]: {
    // Ölçüm: `uret: true` verildiğinde iskeletYaz diske klasör ve dosya üretir,
    // dolayısıyla araç bir bütün olarak YAZARDIR — önizleme kipinin diske
    // dokunmaması aracı okur yapmaz, ipucu en geniş davranışı beyan etmelidir.
    // Var olan yapı ezilmez (existsSync ile atlanır) → yazım yalnız ekleyicidir.
    ekAciklama: yazar("İlan edilen iskeleti üret", "Create the declared structure", false),
    description: aciklama(
      () =>
        "İSKELET ÜRET (ilan→scaffold→doldur döngüsünü MCP'de kapatır · GBR-A04/#7): giriş " +
        "dosyasında (<varlık>_anadizin.sar) İLAN EDİLEN ama diskte OLMAYAN klasör/dosyaları " +
        "materyalize eder — `kayıp-yapı` tanısının doğrudan çözümü. Çekirdek CLI `--iskelet` " +
        "ile TEK kaynak (iskeletYaz · kopya mantık yok). GÜVENLİ VARSAYILAN: `uret` verilmezse " +
        "ÖNİZLEME döner (ne üretileceğini yazar, diske DOKUNMAZ); `uret: true` gerçek üretimi yapar. " +
        "Mevcut dosya/klasörleri EZMEZ (yalnız eksikleri ekler).",
      () =>
        "Creates the folders and files that are DECLARED in the root file (⟦<entity>_anadizin.sar~<name>_main.sar⟧) but MISSING on the disk; " +
        "this repairs the diagnostic `missing-structure`. " +
        "Without `uret` it only SHOWS what it would create and does not touch the disk; `uret: true` creates it. " +
        "Existing files and folders are NEVER overwritten.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("proje dizini — giriş dosyasının (<varlık>_anadizin.sar) kökü", "project folder with the root file (⟦<entity>_anadizin.sar~<name>_main.sar⟧)"),
        uret: parametre("boolean", "true → eksik yapıyı DİSKE üret; verilmez/false → yalnız önizleme (güvenli varsayılan)", "true creates the missing folders and files ON DISK; omitted or false only shows them"),
      },
    },
  },

  [MCP_ARAC_ADI.etki]: {
    ekAciklama: okur("Etki analizini oku", "See what a change affects"),
    description: aciklama(
      () =>
        "💥 Etki analizi: 'bu düğüme dokunursam NE etkilenir?' — verilen KOD'u bekleyen " +
        "doğrudan + geçişli tüm ardıllar, topolojik sırada, durum rozetleriyle (CLI etki " +
        "yüzüyle aynı çekirdek). graf KENARLARI, gezin KONUMLARI, etki SONUÇLARI verir.",
      () =>
        "💥 Answers 'what is affected when I change this node?': it lists everything that waits for the given ⟦KOD~ID⟧, directly or indirectly, " +
        "in the order of the dependencies and with the status of each. graf gives the EDGES, gezin gives the PLACES, etki gives the CONSEQUENCES.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kod: parametre("string", "etkisi sorulan KOD (biçim: Adım için <ONEK>-<KONU>-A<NN>, öteki düğümler için <ONEK>-<KONU>)", "⟦KOD~ID⟧ of the node you want to change (usually ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧-A<NN> for ⟦a:Adım⟧, ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧ for other nodes)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "root folder of the .sar tree"),
      },
      required: ["kod"],
    },
  },

  [MCP_ARAC_ADI.bul]: {
    ekAciklama: okur("Düğüm metninde ara", "Search the text of the nodes"),
    description: aciklama(
      () =>
        "🔎 Metin arama (⌘T'nin ajan hâli): düğümlerin KOD'unda, adında (ne/ad) ve niyetinde " +
        "(görev + /// belge) geçen metni arar; dosya:satır:sütun konumlarıyla döndürür. " +
        "gezin KOD'u TAM bilinen durumda tanım ve atıfları verir; bul ise KOD'un BİLİNMEDİĞİ " +
        "('şu konuyu hangi düğüm anlatıyordu?') durumların aracıdır.",
      () =>
        "🔎 Searches the ids, the names (⟦ad⟧, ⟦ne⟧), the ⟦görev⟧ and the documents of all nodes " +
        "and returns file:line:column of every hit. Use it when you do NOT know the ⟦KOD~ID⟧ ('which node was about this topic?'); " +
        "when you know it, gezin gives you the definition and every reference.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        metin: parametre("string", "aranan metin (büyük/küçük harf duyarsız, Türkçe-normalize)", "text to search for (case-insensitive)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "root folder of the .sar tree"),
      },
      required: ["metin"],
    },
  },

  [MCP_ARAC_ADI.bicimle]: {
    // Ölçüm: araç biçimlenmiş METNİ döndürür; dosyayı yazmak çağıranın işidir.
    ekAciklama: okur("Kaynağı biçimlendir", "Format the source"),
    description: aciklama(
      () =>
        "🪞 BÇ-standart biçimlendirme: .sar kaynağını Sarmal biçim kuralına (2 boşluk/kat · " +
        "sağ-boşluk kırp · boş-satır teke) getirir ve METNİ DÖNDÜRÜR — dosya YAZMAZ, yazmak " +
        "ajanın ve editörün işidir. Eklentideki ⇧⌥F ile AYNI çekirdeği kullanır (bicimle.ts) ve tekrar koşturmak sonucu değiştirmez. " +
        "Yorum, dizgi ve belge bloğu içine DOKUNMAZ.",
      () =>
        "🪞 Formats a .sar source and RETURNS THE TEXT: two spaces per level, no spaces at the end of a line, never more than one empty line. " +
        "It DOES NOT write the file; you do that. The result is the same as ⇧⌥F in the VS Code extension. " +
        "Comments, texts in quotation marks and documents stay as they are.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kaynak: parametre("string", "biçimlendirilecek .sar kaynak metni", ".sar source text to format"),
      },
      required: ["kaynak"],
    },
  },

  [MCP_ARAC_ADI.prizma]: {
    ekAciklama: okur("Kaynağı başka yüze yansıt", "Show the source in another format"),
    description: aciklama(
      () =>
        "🔺 Prizma yüzleri: tek .sar kaynağını istenen yüze yansıtır — json · yaml · xml " +
        "(yapısal ikizler) · md (belge yüzü). CLI prizma ile AYNI çekirdeği kullanır; kaynak " +
        "TEK kalır ve yüzler ondan türetilir. json yapısal işleme, md insan-okur özet içindir.",
      () =>
        "🔺 Shows one .sar source in another format: json, yaml or xml carry the whole tree for a program, md is a summary for people. " +
        "The names are those of the source. The source itself is not changed.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kaynak: parametre("string", "yansıtılacak .sar kaynak metni", ".sar source text to show"),
        yuz: parametre("string", "istenen yüz", "the format", ["json", "yaml", "xml", "md"]),
      },
      required: ["kaynak", "yuz"],
    },
  },

  [MCP_ARAC_ADI.durumGuncelle]: {
    // Ölçüm: adimDurumYaz var olan `durum:` değerinin ÜSTÜNE yazar; eski değer
    // kaybolur. Yazım eklemeli değil değiştirmelidir, bu yüzden yıkıcıdır.
    ekAciklama: yazar("Adım durumunu yaz", "Write a step's status", true),
    description: aciklama(
      () =>
        "✍️ İLK YAZAN ARAÇ (Founder onayı 2026-07-12 · DAR SINIR): bir Adım'ın " +
        "`durum:` alanını YALNIZ geçerli enum değerine günceller, kapanışta ayrıca `koşu:` kaydını yazar — başka alan/tip yazamaz. " +
        "`tamamlandı` istenince planın Adıma `üretir:` ile bağladığı sınama dosyaları BU BİLGİSAYARDA çalıştırılır " +
        "(`node --test`, dosya başına en çok 180 saniye) ve çağrı onların bitmesini bekler: hepsi geçerse durum ile kanıt birlikte yazılır, " +
        "biri kırılırsa hiçbir şey yazılmaz ve kırılan sınamanın adı söylenir. Sınama yoksa ya da bilerek " +
        "atlanıyorsa `gerekce` ile yazılı gerekçe verilir ve sınama koşmaz. İstemci beklemeyi bırakırsa yazım yine de yapılmış olabilir; durumu `gezin` gösterir. " +
        "Yazım tek mekanizmadan geçer (satirdaDegerDegistir + yazma-kilidi + re-parse guard, " +
        "SENK-A05 TEK-YAZAR): geçersiz değerde ya da en küçük şüphede dosyaya DOKUNULMAZ, " +
        "dürüst hata döner.",
      () =>
        "✍️ Writes the `⟦durum⟧:` of ⟦a:Adım⟧ and, when it is closed, its `⟦koşu⟧:` record; no other field and no other type. " +
        "When ⟦durum=tamamlandı⟧ is requested, the test files that the plan links to the ⟦Adım⟧ with `⟦üretir⟧:` are RUN ON THIS COMPUTER " +
        "(`node --test`, at most 180 seconds for each file) and the call waits for them: if all pass, the status and the evidence are written together; " +
        "if one fails, nothing is written and the failing test is named. Without tests, or when they are skipped on purpose, " +
        "give a written reason in `gerekce`; then no test runs. If your client stops waiting, the change may still have been written; `gezin` shows the status. " +
        "It accepts only valid values and refuses changes that are not allowed (from ⟦durum=bloklu⟧ or ⟦durum=doğrulanmamış⟧ straight to ⟦durum=tamamlandı⟧). " +
        "When anything is unclear, the file is NOT touched and the answer says why.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "root folder of the .sar tree"),
        kod: parametre("string", "durumu güncellenecek Adım KOD'u", "⟦Adım⟧ ⟦KOD~ID⟧ whose status will be updated"),
        durum: parametre("string", "yeni durum (kanon enum)", "the new status", (b) => b.adimDurumlari),
        gerekce: parametre("string", "sınama yoksa ya da bilerek atlanıyorsa yazılı gerekçe; yalnız tamamlandı için",
          "the written reason when there are no tests or they are skipped on purpose; only for ⟦durum=tamamlandı⟧"),
      },
      required: ["kod", "durum"],
    },
  },
} as const;

/** `ToolAnnotations` yüzü — protokol şemasındaki alan adlarıyla birebir. */
export interface McpAracEkAciklamaSemasi {
  readonly title: string;
  readonly readOnlyHint: boolean;
  readonly destructiveHint?: boolean;
}

export interface McpAracSemasi {
  readonly name: McpAracAdi;
  /** `Tool.title` — 2025-06-18 şemasında görünen ad burada yaşar. */
  readonly title: string;
  readonly description: string;
  /** `Tool.annotations` — eski istemciler görünen adı buradan okur (öncelik
   *  sırası protokolde `title` → `annotations.title` → `name` biçimindedir). */
  readonly annotations: McpAracEkAciklamaSemasi;
  readonly inputSchema: {
    readonly type: "object";
    readonly properties: Readonly<Record<string, {
      readonly type: ParametreTuru;
      readonly enum?: readonly string[];
      readonly description: string;
    }>>;
    readonly required?: readonly string[];
  };
}

/**
 * `basla` türünün iki dildeki yazımı: tip adının küçük harfli hâli. `arkayüz` bir tip değil, bir ailedir.
 * The spelling of a `basla` kind: the type name in small letters; `arkayüz` is not a type but a family.
 */
export function templateKind(kind: string, lang: Lang): string {
  if (lang === "tr") return kind;
  return KINDS.toEn.get(kind) ?? kind;
}
/** İki dildeki türün asıl adı; tanınmıyorsa olduğu gibi. / The canonical kind for a word in either language. */
export function canonicalTemplateKind(word: string): string {
  const lower = toLower(word, "tr");
  return KINDS.toEn.has(lower) ? lower : KINDS.toTr.get(toLower(word, "en")) ?? word;
}
const KINDS = ((): { toEn: ReadonlyMap<string, string>; toTr: ReadonlyMap<string, string> } => {
  const pairs = [...TYPES.toEn].map(([tr, en]): [string, string] => [toLower(tr, "tr"), toLower(en, "en")]);
  pairs.push(["arkayüz", "backend"]);
  return { toEn: new Map(pairs), toTr: new Map(pairs.map(([tr, en]) => [en, tr])) };
})();

/** Kendi `lang` tarifi olmayan her aracın isteğe bağlı dil girdisi. / The optional language of every tool without a `lang` of its own. */
const LANGUAGE_ARGUMENT: McpParametreMetni = parametre("string",
  "cevabın dili: tr ya da en (verilmezse sunucu kendisi bulur)", "language of the answer: tr or en (when omitted, the server finds it)", CIKTI_DILLERI);

/** Katalogdan seçilen dilde tools/list üretir; `names` metindeki adların, yani projenin dilidir. / `names` is the language of the names in the text. */
export function mcpAracSemalari(
  dil: CiktiDili,
  tabanBaglam: McpMetinBaglami,
  names: Lang = dil,
): readonly McpAracSemasi[] {
  const say = voice(dil, names);
  const baglam: McpMetinBaglami = {
    ...tabanBaglam,
    sablonTurleri: tabanBaglam.sablonTurleri.map((k) => templateKind(k, dil)),
    adimDurumlari: tabanBaglam.adimDurumlari.map((d) => wordFor(d, "value", dil, "durum")),
    birthKinds: BIRTH_KINDS.map((k) => wordFor(k, "callWord", dil)),
  };
  const text = (h: DilHaneleri<string>): string => say(h.tr, h.en);
  return (Object.entries(MCP_ARAC_METINLERI) as Array<[McpAracAdi, McpAracMetni]>).map(([name, metin]) => {
    const properties = Object.fromEntries(Object.entries({ ...metin.inputSchema.properties, lang: metin.inputSchema.properties["lang"] ?? LANGUAGE_ARGUMENT }).map(([ad, p]) => [
      ad,
      {
        type: p.type,
        ...(p.enum ? { enum: typeof p.enum === "function" ? p.enum(baglam) : p.enum } : {}),
        description: text(p.description),
      },
    ]));
    const baslik = text(metin.ekAciklama.title);
    return {
      name,
      title: baslik,
      description: say(metin.description.tr(baglam), metin.description.en(baglam)),
      annotations: {
        title: baslik,
        readOnlyHint: metin.ekAciklama.readOnlyHint,
        ...(metin.ekAciklama.destructiveHint === undefined
          ? {}
          : { destructiveHint: metin.ekAciklama.destructiveHint }),
      },
      inputSchema: {
        type: "object",
        properties,
        ...(metin.inputSchema.required ? { required: metin.inputSchema.required } : {}),
      },
    };
  });
}

/** Nöbetin mutasyonlu katalog da alabilmesi için bilinçli olarak gevşek okuma şekli. */
export type McpMetinKatalogu = Readonly<Record<string, {
  readonly ekAciklama?: {
    readonly title?: Partial<Record<CiktiDili, unknown>>;
    readonly readOnlyHint?: unknown;
    readonly destructiveHint?: unknown;
  };
  readonly description?: Partial<Record<CiktiDili, unknown>>;
  readonly inputSchema?: {
    readonly properties?: Readonly<Record<string, {
      readonly description?: Partial<Record<CiktiDili, unknown>>;
    }>>;
  };
}>>;

/**
 * Her araç ve her parametre tarifinde yayımlanan iki dil hanesi dolu mu?
 * Eksik yol listesi boş değilse çeviri kapsama nöbeti süiti kırmızıya çevirir.
 */
// ═══════════════════════════════════════════════════════════════════════════
// SUNUCU TALİMATI — MCP `initialize` yanıtının `instructions` alanı.
//
//   Protokol bu alanı sunucunun kendi kullanım talimatı için ayırır; istemci
//   (Claude Code ve benzerleri) onu ajanın sistem bağlamına "sunucu talimatı"
//   olarak ekler. Bugüne dek boştu ve bedeli ölçüldü: ajan Sarmal deposunda bile
//   ölçümü ham grep ve el yazması ayrıştırmayla yapıyor, araçlar dururken
//   yanlış sayı üretiyordu. Founder aynı düzeltmeyi iki oturumda iki kez verdi
//   (2026-08-31 · 2026-09-02) ve hatırlatma yükünün kendisinde olmaması
//   gerektiğini söyledi. Talimat ürünün içindedir; hiçbir kullanıcının ayar
//   dosyasına, kancasına ya da hafızasına muhtaç değildir.
// ═══════════════════════════════════════════════════════════════════════════
export const MCP_SUNUCU_TALIMATI: DilHaneleri<string> = {
  tr: [
    "Bu proje Sarmal ile yönetilir: plan, kural, tip ve durum yalnız .sar dosyalarında yaşar ve bu sunucunun araçları onların tek yetkili okuma yüzüdür.",
    "Yapı, ilerleme, bağımlılık ya da sağlık sorusu geldiğinde ÖNCE bu araçlara sor: bütün projenin hükmü için denetle-proje, bir kodun tanımı ve atıfları için gezin, graf ve karne için graf, bir değişikliğin etki alanı için etki, tip şeması için siniflama, bir Adıma başlamadan önce sef, yazmadan önce basla.",
    "Yeni bir ağaç, anadizin ya da mimari ELLE YAZILMAZ ve bu yasak boş bir dizinde de geçerlidir; sıra zorunludur: basla rehberi okunur, dogus ağacı doğurur, iskelet ilandaki eksik yapıyı diske indirir ve her .sar yazımından sonra denetle-proje koşar. Doğuş anında hiçbir beceri kartı ateşleyemez, çünkü kartlar yalnız geliştirmede bir Adım varken ateşler; o anın öğretisi ogret ile basla çıktılarındadır ve ikisi de boş dizinde koşar.",
    "Araçlar istemcide ertelenmiş olabilir ve ilk çağrıdan önce yüklenmeleri gerekebilir; yüklemek bir çağrıdır, atlamak yanlış sayıya mal olur.",
    ".sar dosyalarını ham grep, sed ya da el yazması ayrıştırıcıyla okumak mümkündür fakat yanıltıcıdır: ham arama hizalanmış kod alanını, çok satırlı ilanı ve yinelenen tanımı kaçırır, bir sayı üretir ve sayı doğru görünür. Bu sunucunun araçları aynı soruyu kimlik indeksinden ve graftan cevaplar: gezin tanımı ve bütün atıfları, graf kenarları ve kopuk uçları, denetle-proje bütün projenin hükmünü verir. Ham arama .sar dışı dosyalar ve henüz ilan edilmemiş şeyler için doğru araçtır.",
    // BKM-MCP-A03: bu cümle tek parçayken bütün .sar içeriğine genellendi ve ilk dış
    // kullanıcı yazma kapısını fiilen kapalı sanıp şema sürümü ile kabul ölçütü
    // değişikliğini yapamadığını bildirdi (2026-09-05). Kilitli olan yalnız durum
    // alanıdır; ayrım üç parçaya açıldı, çünkü yazılmayan ayrım tahmin edilir.
    "Yazma kapısı üç parçadır ve üçünü karıştırma. BİRİNCİSİ: bir Adımın `durum:` alanı elle düzenlenmez, tek yazım kapısı durum-guncelle aracıdır. İKİNCİSİ: öteki bütün alanlar — ne, görev, kabul metni, sınır, bağımlı, referans ve gövde — normal biçimde düzenlenir ve denetimden geçer; bu alanlar için kapı KAPALI DEĞİLDİR. ÜÇÜNCÜSÜ: hüküm niteliğindeki değişiklikler, yani bir Adımın kabul ölçütünü gevşetmek ya da şema/kanon sürümünü değiştirmek, Founder onayı ister ve onaysız yapılmaz.",
  ].join(" "),
  en: [
    "This project is managed with Sarmal: its plan, its rules and its status live only in .sar files, and the tools of this server are the right way to read them.",
    "When a question concerns structure, progress, dependencies or health, ask these tools FIRST: denetle-proje for the state of the whole project, gezin for the definition of an id and its references, graf for the graph and scorecard, etki for what a change affects, siniflama for a type and its fields, sef before starting ⟦a:Adım⟧, basla before writing.",
    "A new tree, root file or architecture is NEVER written by hand, not even in an empty folder. Keep this order: read the guide of basla, let dogus create the tree, let iskelet create what is declared but missing on disk, and run denetle-proje after every change to a .sar file. While a project is being created no skill card applies yet, because cards apply only while ⟦a:Adım⟧ is ⟦durum=geliştirmede⟧; what you need then is in the answers of ogret and basla, and both work in an empty folder.",
    "Your client may load these tools only on request; loading takes one call, and without it you would work with wrong numbers.",
    "Do not read .sar files with grep, sed or a parser of your own: a raw search misses aligned id fields, declarations over several lines and ids that are defined twice, and the number it gives looks right although it is wrong. The tools answer the same question from the index and the graph: gezin gives the definition and every reference, graf gives the edges and the references that lead nowhere, denetle-proje gives the state of the whole project. For files that are not .sar, and for things that are not declared yet, a raw search is right.",
    "Three rules for writing. FIRST: the `⟦durum⟧:` of ⟦a:Adım⟧ is never edited by hand; only the tool durum-guncelle writes it. SECOND: every other field (⟦ne⟧, ⟦görev⟧, ⟦kabul⟧, ⟦sınır⟧, ⟦bağımlı⟧, ⟦referans⟧ and the body) is edited like any text and then checked; these fields are NOT locked. THIRD: to make the acceptance criteria of ⟦a:Adım⟧ easier, or to change the version of the schema or the canon, you need the approval of the owner of the project first.",
  ].join(" "),
};

export function mcpMetinKapsamaEksikleri(
  katalog: McpMetinKatalogu = MCP_ARAC_METINLERI,
): readonly string[] {
  const eksikler: string[] = [];
  for (const ad of Object.values(MCP_ARAC_ADI)) {
    const arac = katalog[ad];
    if (!arac) {
      eksikler.push(`${ad}`);
      continue;
    }
    for (const dil of CIKTI_DILLERI) {
      if (!arac.description?.[dil]) eksikler.push(`${ad}.description.${dil}`);
    }
    for (const [parametreAdi, p] of Object.entries(arac.inputSchema?.properties ?? {})) {
      for (const dil of CIKTI_DILLERI) {
        const deger = p.description?.[dil];
        if (typeof deger !== "string" || !deger.trim()) {
          eksikler.push(`${ad}.inputSchema.properties.${parametreAdi}.description.${dil}`);
        }
      }
    }
  }
  return eksikler;
}

/**
 * Ek açıklama beyanı eksiksiz ve protokole uygun mu? Dönen liste boş değilse
 * mcp-ek-aciklama nöbeti süiti kırmızıya çevirir. Üç kusur aranır: görünen adın
 * bir dil hanesi boş kalması, okur/yazar beyanının hiç yazılmaması ve okur ilan
 * edilmiş bir araca yıkıcılık ipucu iliştirilmesi. Sonuncusu protokolün kendi
 * sınırıdır: `destructiveHint` yalnız `readOnlyHint == false` iken anlamlıdır.
 */
export function mcpEkAciklamaEksikleri(
  katalog: McpMetinKatalogu = MCP_ARAC_METINLERI,
): readonly string[] {
  const eksikler: string[] = [];
  for (const ad of Object.values(MCP_ARAC_ADI)) {
    const ek = katalog[ad]?.ekAciklama;
    if (!ek) {
      eksikler.push(`${ad}.ekAciklama`);
      continue;
    }
    for (const dil of CIKTI_DILLERI) {
      const baslik = ek.title?.[dil];
      if (typeof baslik !== "string" || !baslik.trim()) eksikler.push(`${ad}.ekAciklama.title.${dil}`);
    }
    if (typeof ek.readOnlyHint !== "boolean") {
      eksikler.push(`${ad}.ekAciklama.readOnlyHint`);
      continue;
    }
    if (ek.readOnlyHint === false && typeof ek.destructiveHint !== "boolean") {
      eksikler.push(`${ad}.ekAciklama.destructiveHint`);
    }
    if (ek.readOnlyHint === true && ek.destructiveHint !== undefined) {
      eksikler.push(`${ad}.ekAciklama.destructiveHint(okur-araca-yazilamaz)`);
    }
  }
  return eksikler;
}
