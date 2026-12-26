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

const BIRTH_KINDS: readonly string[] = ["proje", "calisma-alani"];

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
  `${en} (an absolute path is recommended). When omitted, the session's working directory is used; a path outside it is reported at the start of the response.`,
);

/** EKL-F6-A07: kök dışı dizin notu — cevabın ilk cümlesidir ve iş yine yapılır. */
export const MCP_KOK_DISI_NOTU: DilHaneleri<(dizin: string, oturum: string) => string> = {
  tr: (dizin, oturum) =>
    `⚠️ Verilen dizin (${dizin}) bu oturumun çalışma dizininin (${oturum}) dışındadır; araç istenen dizinde çalıştı, fakat sonuç oturumun kendi ağacına ait olmayabilir.`,
  en: (dizin, oturum) =>
    `⚠️ The given directory (${dizin}) is outside this session's working directory (${oturum}); the tool ran in the requested directory, but the result may not belong to the session's own tree.`,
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
        "Builds the orchestrator's cone-, skill-, and constraint-filled prompt for ⟦a:Adım⟧ ⟦KOD~ID⟧ " +
        "(context assembly). The prompt carries the task of the ⟦Adım⟧, its acceptance criteria, its boundaries " +
        "and referenced rulings; the skills of the ⟦Etmen⟧ assigned through the ⟦Görev⟧ are also injected. " +
        "`dizin` is a workspace (the .sar tree root).",
    ),
    inputSchema: {
      type: "object",
      properties: {
        adim: parametre("string", "Adım KOD'u (biçim: <ONEK>-<KONU>-A<NN>)", "⟦Adım⟧ ⟦KOD~ID⟧ (format: ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧-A<NN>)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "workspace directory—the .sar tree root"),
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
        "Sarmal's learning gateway: a call without `konu` returns the welcome card generated FROM THE CANON " +
        "(a copyable minimal project, the complete backbone, cone fields, and required edges—from the SAME source as the CLI `sarmal ogret`); " +
        "when `konu` is provided, it returns the FULL matching ⟦Beceri⟧ card from the learning shelf; the topic may be a name (for example, 'uretir-kenari') or a card id in the form BCR-<TOPIC>.",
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
        "Looks up a design or software concept—the gateway to the intent dialogue (BCR-NIYET-DIYALOGU). " +
        "When `kelime` is provided, it returns the canon path, Flutter/React/SwiftUI and backend mappings, and the TR↔EN term; " +
        "when `baglam` is provided (for example, '⟦Ekran⟧' or '⟦Adım⟧.⟦görev⟧'), it returns candidate concept families for that context (question plus fully mapped members). " +
        "Data is read FROM DISK so the canon stays current. " +
        "BOUNDARY: the tool offers OPTIONS; it does not choose.",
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
    ekAciklama: okur("Etmen karnesini oku", "Read the agent report card"),
    description: aciklama(
      () =>
        "Etmen karne raporu — Founder-onaylı ⭐ beş-derece skalası ve kadrodaki Etmen dökümü. " +
        "Sicil verisi henüz toplanmadığından hiçbir etmene derece BASILMAZ; rapor 'henüz sicil yok' der. " +
        "Ağırlık ve formül örtü tarafının gizli politikasıdır, bu araçta yaşamaz.",
      () =>
        "⟦Etmen⟧ report card—the Founder-approved five-grade ⭐ scale and a roster of ⟦Etmen⟧ records. " +
        "Because registry data has not been collected yet, no ⟦Etmen⟧ receives a grade; the report says 'no registry yet'. " +
        "Weighting and formulas are private overlay policy and do not live in this tool.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("çalışma alanı kökü", "workspace root"),
      },
    },
  },

  [MCP_ARAC_ADI.basla]: {
    ekAciklama: okur("Doğuş rehberi ve şablon iste", "Request the birth guide and a template"),
    description: aciklama(
      (b) =>
        "DOĞUŞ REHBERİ: bir Sarmal projesinin ya da düğümünün yazım SIRASINI bildirir — " +
        "anadizin ve Teknoloji, sonra Faz, Blok ve Katman ekseni, sonra Adım KONİSİ, sonra KAVUŞUM " +
        "omurgası. Tür verilirse KONİ-DOLU şablon döner. Türler: " + b.sablonTurleri.join(" · ") + ". " +
        "Bu araç REHBER ve şablon verir; dosyayı AJAN yazar — burası yönetişim katmanıdır, derleyici değil.",
      (b) =>
        "BIRTH GUIDE: reports the ORDER in which a Sarmal project or node is written—" +
        "the root file and ⟦Teknoloji⟧ first; then the ⟦Faz⟧, ⟦Blok⟧, and ⟦Katman⟧ axis; then the ⟦Adım⟧ CONE; then the MEETING POINT backbone. " +
        "When a type is supplied, it returns a CONE-FILLED template. Types: " + b.sablonTurleri.join(" · ") + ". " +
        "This tool provides GUIDANCE and a template; the AGENT writes the file. It is a guidance surface, not a compiler.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        tur: parametre("string", "Doğurulacak düğüm türü (verilmezse omurga + tür listesi döner)", "node type to create (when omitted, returns the backbone and type list)", (b) => b.sablonTurleri),
      },
    },
  },

  [MCP_ARAC_ADI.dogus]: {
    // Ölçüm: dogus.ts var olan dosyayı existsSync ile atlar ve raporlar; yazım
    // yalnız EKLEYİCİDİR, bu yüzden yıkıcılık ipucu dürüstçe yanlış beyan edilir.
    ekAciklama: yazar("Doğuş paketini diske yaz", "Write the birth package to disk", false),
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
        "tur verilmezse araç yazmadan soruyu döndürür. Doğan proje denetle'den sıfır hata ile çıkar; her dosya " +
        "kendi doldurma öğretisini taşır. Var olan dosya ASLA ezilmez — atlanır ve raporlanır; tek istisna yok " +
        "sayma dosyasıdır ve orada da hiçbir satır silinmez, yalnız eksik satırlar sona eklenir: küresel " +
        "yok sayma kuralının istisnası ile motorun iz klasörü (`.sarmal/`). " +
        "`basla` REHBER verir (yazmaz), bu araç PAKETİ YAZAR; ikisi kardeştir.",
      () =>
        "BIRTH PACKAGE (DPK-A02, flutter-create parity): creates a WORKING project in the target directory—" +
        "the entry declaration (with ⟦a:Kitaplık⟧ tier); ⟦is/durum/durum_devir~work/status/handover⟧; ⟦ogreti/ogrenme/dersler~learning/notes/lessons⟧ plus ⟦geribildirim~feedback⟧; " +
        "and ⟦is/plan/faz/1_dogus~work/plan/phase/1_foundation⟧ (in the ⟦Faz⟧ file layout, a complete strict-mode backbone with a cone-filled first ⟦Adım⟧). THE ROOT'S GATES are born too: " +
        "a `!*.sar` exception against the global ignore rule, an executor setting that resolves the Sarmal server, " +
        "a byte-identical instruction twin (CLAUDE.md ≡ AGENTS.md), a birth lock plus an audit hook, and a canon pointer; " +
        "all of them live in the new root's OWN files and the global settings are left untouched. " +
        "IT ASKS FIRST: with tur = project the target becomes the ⟦Proje⟧ root; " +
        "with tur = workspace the target becomes the ⟦ÇalışmaAlanı⟧ root and the first project is born beneath it with its own root (MIM-1.1); " +
        "when tur is omitted the tool returns the question without writing. The new project passes denetle with zero errors, " +
        "and each file carries guidance for filling it in. Existing files are NEVER overwritten; they are skipped and reported. " +
        "The single exception is the ignore file, and even there no line is deleted—only missing lines are appended: " +
        "the exception to the global ignore rule and the engine's trace folder (`.sarmal/`). " +
        "`basla` provides the GUIDE without writing, while this tool WRITES THE PACKAGE; they are companion tools.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        hedef: parametre("string", "Projenin ya da çalışma alanının doğacağı dizin (yoksa oluşturulur)", "directory where the project or workspace will be created (created if absent)"),
        tur: parametre("string", "Ne doğacak: proje (hedef doğrudan Proje kökü olur) ya da calisma-alani (hedef ÇalışmaAlanı kökü olur, ilk proje altında kendi köküyle doğar); verilmezse araç hiçbir dosya yazmadan bu soruyu sorar", "what is born: project (the target becomes the ⟦Proje⟧ root) or workspace (the target becomes the ⟦ÇalışmaAlanı⟧ root and the first project is born beneath it with its own root); when omitted the tool asks this question without writing any file", (b) => b.birthKinds ?? BIRTH_KINDS),
        ad: parametre("string", "Proje ya da çalışma alanı adı (verilmezse hedef dizinin adı kullanılır)", "project or workspace name (when omitted, uses the target directory name)"),
        proje: parametre("string", "Çalışma alanı seçildiğinde altında doğacak ilk projenin adı (verilmezse ilk_proje)", "name of the first project born under the workspace (when omitted, the engine chooses one)"),
        lang: parametre("string", "Doğacak dosyaların, klasörlerin ve yönergelerin dili: tr ya da en (verilmezse okuyanın dili)", "language of the new files, folders and instructions: tr or en (defaults to the language of the reader)", ["tr", "en"]),
      },
      required: ["hedef"],
    },
  },

  [MCP_ARAC_ADI.graf]: {
    ekAciklama: okur("Proje grafını oku", "Read the project graph"),
    description: aciklama(
      () =>
        "Projenin kanonik grafını döndürür — derleyicinin DAG çıktısı determinist JSON: " +
        "düğümler (kod·tip·durum·kapsayan içerme-kenarı·öncekiler/sonrakiler bağımlılık-kenarları) " +
        "+ kopuk uçlar + karne özeti. Çıktı 'bu değişiklik neyi etkiler' ve 'plan nerede' " +
        "sorularının verisini taşır. `kok` verilirse alt-graf (kapsananlar+atalar+ileri kapanış). " +
        "YALNIZ okuma — yazım koniYaz kapısından geçer.",
      () =>
        "Returns the project's canonical graph as deterministic JSON from the compiler DAG: " +
        "nodes (kod, type, status, containing edge, and predecessor/successor dependency edges), dangling ends, and a report-card summary. " +
        "The output carries the data behind 'what does this change affect?' and 'where is the plan?'. " +
        "When `kok` is provided, returns a subgraph of contained nodes, ancestors, and the forward closure. " +
        "READ ONLY—writes pass through their own gateway.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "workspace directory—the .sar tree root"),
        kok: parametre("string", "isteğe bağlı odak KOD — alt-graf filtresi (biçim: <ONEK>-<KONU>)", "optional focus ⟦KOD~ID⟧ used as a subgraph filter (format: ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧)"),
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
        "Returns the DEFINITION and ALL REFERENCES of the node with a given ⟦KOD~ID⟧, with file:line:column locations, mirroring a developer's F12 (go to definition) and ⇧F12 (find references). " +
        "Results come from the identity index and answer 'where is this ⟦Adım⟧ defined, and what depends on it?'; " +
        "they include structural references through ⟦bağımlı⟧:/⟦uygular⟧:/⟦çağır~call⟧ and textual references in strings or comments; " +
        "the reference universe covers .sar, .md, and .ts files, including decision logs, the changelog, and code-comment touchpoints. " +
        "Broken references and duplicate definitions are reported plainly. It complements graf for impact analysis: graf gives EDGES; gezin gives LOCATIONS.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kod: parametre("string", "Aranan KOD (düğüm, karar ya da akış kimliği)", "⟦KOD~ID⟧ to locate (a node, decision, or flow identity)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "workspace directory—the .sar tree root"),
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
        "Checks one .sar source with the Sarmal engine and returns location-aware drift diagnostics for SNF-0 schema and containment conformance. " +
        "The ⟦ÇalışmaAlanı⟧ overlay (⟦ortu.json~overlay.json⟧ enum extension) is resolved by find-up from the file directory when `yol` is provided, or from the `dizin` argument otherwise (A11/E2). " +
        "⚠️ BOUNDARY (A7): this tool checks ONE FILE OR SOURCE. Cross-file gates—broken references, missing structure/disk agreement, DAG/cycles, and the rule engine—DO NOT RUN HERE; " +
        "they run in the `denetle-proje` tool or CLI `sarmal denetle <dizin>`. " +
        "A green single-file result IS NOT a green project. FULL GREEN means zero errors and zero warnings.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kaynak: parametre("string", ".sar kaynak metni (doğrudan denetlenir)", ".sar source text to check directly"),
        yol: parametre("string", ".sar dosya yolu (kaynak verilmezse dosyadan okunur; örtü bu dizinden çözülür)", ".sar file path (read when `kaynak` is omitted; the overlay is resolved from this directory)"),
        dizin: parametre("string", "çalışma-alanı dizini — kaynak-metin denetlenirken örtü (ortu.json) buradan çözülür (opsiyonel); oturumun çalışma dizini dışındaki bir yol cevabın başında bildirilir", "workspace directory used to resolve the overlay (⟦ortu.json~overlay.json⟧) when checking source text (optional); a path outside the session's working directory is reported at the start of the response"),
        agac: parametre("boolean", "true → yanıta yapı ağacı da eklenir (CLI --agac ile birebir aynı çekirdek)", "true adds the structure tree to the response (the exact same core as CLI --agac)"),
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
        "Returns Sarmal's canonical rules from yasa/kanon—the project's constitution. " +
        "A call without `kategori` returns the section list and the rule-to-gate map. " +
        "Sections: " + b.kuralBolumleri.join(" · ") + ". " +
        "Rules are returned as their .sar source; the rule sentences are Turkish and are not translated.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kategori: parametre("string", "Kanon bölümü (verilmezse bölüm listesi + harita döner)", "canon section (when omitted, returns the section list and map)", (b) => b.kuralBolumleri),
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
        "Returns the SNF-0 type canon: which types, edges, and containment relationships are valid. " +
        "A call without `tip` returns an overview of families, types, edges, and the surface rule. " +
        "When `tip` is provided, it returns that type's family, schema (required fields, enums, and field types), and containment relationships.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        tip: parametre("string", "Widget tip adı (örn. Adım, Etmen, Takım)", "Widget type name (for example, ⟦Adım⟧, ⟦Etmen⟧, or ⟦Takım⟧)"),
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
        "FULL PROJECT check: runs CLI `sarmal denetle <dizin>` as a child process and returns its output EXACTLY " +
        "(one source; MCP carries no separate checking logic). It goes beyond the MCP `denetle` tool's ONE-FILE boundary (A7): " +
        "all guards run, including broken references, disk agreement, DAG/cycles, and the rule engine; " +
        "the drift verdict for the WHOLE project comes from this surface or the CLI.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("proje/çalışma-alanı dizini — .sar ağacı kökü", "project or workspace directory—the .sar tree root"),
      },
    },
  },

  [MCP_ARAC_ADI.iskelet]: {
    // Ölçüm: `uret: true` verildiğinde iskeletYaz diske klasör ve dosya üretir,
    // dolayısıyla araç bir bütün olarak YAZARDIR — önizleme kipinin diske
    // dokunmaması aracı okur yapmaz, ipucu en geniş davranışı beyan etmelidir.
    // Var olan yapı ezilmez (existsSync ile atlanır) → yazım yalnız ekleyicidir.
    ekAciklama: yazar("İlan edilen iskeleti üret", "Generate the declared skeleton", false),
    description: aciklama(
      () =>
        "İSKELET ÜRET (ilan→scaffold→doldur döngüsünü MCP'de kapatır · GBR-A04/#7): giriş " +
        "dosyasında (<varlık>_anadizin.sar) İLAN EDİLEN ama diskte OLMAYAN klasör/dosyaları " +
        "materyalize eder — `kayıp-yapı` tanısının doğrudan çözümü. Çekirdek CLI `--iskelet` " +
        "ile TEK kaynak (iskeletYaz · kopya mantık yok). GÜVENLİ VARSAYILAN: `uret` verilmezse " +
        "ÖNİZLEME döner (ne üretileceğini yazar, diske DOKUNMAZ); `uret: true` gerçek üretimi yapar. " +
        "Mevcut dosya/klasörleri EZMEZ (yalnız eksikleri ekler).",
      () =>
        "GENERATE SKELETON (closes the declare→scaffold→fill loop in MCP, GBR-A04/#7): materializes directories and files " +
        "DECLARED in the entry file (⟦<entity>_anadizin.sar~<name>_main.sar⟧) but MISSING on disk—the direct remedy for a `missing-structure` diagnostic. " +
        "It shares ONE source with core CLI `--iskelet` (iskeletYaz, no copied logic). SAFE DEFAULT: when `uret` is omitted, it PREVIEWS what would be created and DOES NOT touch disk; " +
        "`uret: true` performs the actual generation. Existing files and directories are NEVER overwritten; only missing items are added.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("proje dizini — giriş dosyasının (<varlık>_anadizin.sar) kökü", "project directory—the root containing the entry file (⟦<entity>_anadizin.sar~<name>_main.sar⟧)"),
        uret: parametre("boolean", "true → eksik yapıyı DİSKE üret; verilmez/false → yalnız önizleme (güvenli varsayılan)", "true creates missing structure ON DISK; omitted or false only previews (safe default)"),
      },
    },
  },

  [MCP_ARAC_ADI.etki]: {
    ekAciklama: okur("Etki analizini oku", "Read the impact analysis"),
    description: aciklama(
      () =>
        "💥 Etki analizi: 'bu düğüme dokunursam NE etkilenir?' — verilen KOD'u bekleyen " +
        "doğrudan + geçişli tüm ardıllar, topolojik sırada, durum rozetleriyle (CLI etki " +
        "yüzüyle aynı çekirdek). graf KENARLARI, gezin KONUMLARI, etki SONUÇLARI verir.",
      () =>
        "💥 Impact analysis: answers 'what will be affected if I touch this node?' by returning every direct and transitive successor waiting on the given ⟦KOD~ID⟧, " +
        "in topological order with status badges, using the same core as the CLI impact surface. graf gives EDGES, gezin gives LOCATIONS, and etki gives CONSEQUENCES.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kod: parametre("string", "etkisi sorulan KOD (biçim: Adım için <ONEK>-<KONU>-A<NN>, öteki düğümler için <ONEK>-<KONU>)", "⟦KOD~ID⟧ whose impact is requested (format: ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧-A<NN> for ⟦a:Adım⟧, ⟦<ONEK>-<KONU>~<PREFIX>-<TOPIC>⟧ for other nodes)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "workspace directory—the .sar tree root"),
      },
      required: ["kod"],
    },
  },

  [MCP_ARAC_ADI.bul]: {
    ekAciklama: okur("Düğüm metninde ara", "Search node text"),
    description: aciklama(
      () =>
        "🔎 Metin arama (⌘T'nin ajan hâli): düğümlerin KOD'unda, adında (ne/ad) ve niyetinde " +
        "(görev + /// belge) geçen metni arar; dosya:satır:sütun konumlarıyla döndürür. " +
        "gezin KOD'u TAM bilinen durumda tanım ve atıfları verir; bul ise KOD'un BİLİNMEDİĞİ " +
        "('şu konuyu hangi düğüm anlatıyordu?') durumların aracıdır.",
      () =>
        "🔎 Text search (the agent counterpart of ⌘T): searches text in node ⟦KODs~IDs⟧, names (⟦ne⟧/⟦ad⟧), and intent (⟦görev⟧ plus /// document blocks), " +
        "then returns file:line:column locations. gezin is the precise surface when the exact ⟦KOD~ID⟧ is known, because it returns the definition and references; " +
        "bul covers the cases where the ⟦KOD~ID⟧ is NOT known, such as 'which node described this topic?'.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        metin: parametre("string", "aranan metin (büyük/küçük harf duyarsız, Türkçe-normalize)", "text to search for (case-insensitive)"),
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "workspace directory—the .sar tree root"),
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
        "🪞 Standard formatting: brings .sar source to Sarmal's format—two spaces per level, trailing whitespace removed, and repeated blank lines collapsed—and RETURNS THE TEXT. " +
        "It DOES NOT write the file; writing remains the agent's or editor's job. It uses the SAME bicimle.ts core as ⇧⌥F in the extension and is idempotent. " +
        "It DOES NOT alter content inside comments, strings, or document blocks.",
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
    ekAciklama: okur("Kaynağı başka yüze yansıt", "Project the source to another surface"),
    description: aciklama(
      () =>
        "🔺 Prizma yüzleri: tek .sar kaynağını istenen yüze yansıtır — json · yaml · xml " +
        "(yapısal ikizler) · md (belge yüzü). CLI prizma ile AYNI çekirdeği kullanır; kaynak " +
        "TEK kalır ve yüzler ondan türetilir. json yapısal işleme, md insan-okur özet içindir.",
      () =>
        "🔺 Prizma surfaces: projects one .sar source into the requested surface—json, yaml, or xml structural twins, or the md document surface. " +
        "It uses the SAME core as CLI prizma; the source stays SINGLE and the surfaces are derived from it. " +
        "json serves structural processing and md a human-readable summary.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        kaynak: parametre("string", "yansıtılacak .sar kaynak metni", ".sar source text to project"),
        yuz: parametre("string", "istenen yüz", "requested surface", ["json", "yaml", "xml", "md"]),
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
        "✍️ İLK YAZAN ARAÇ (Founder onayı 2026-07-12 · DAR SINIR): bir Adım'ın YALNIZ " +
        "`durum:` alanını, YALNIZ geçerli enum değerine günceller — başka alan/tip yazamaz. " +
        "Yazım tek mekanizmadan geçer (satirdaDegerDegistir + yazma-kilidi + re-parse guard, " +
        "SENK-A05 TEK-YAZAR): geçersiz değerde ya da en küçük şüphede dosyaya DOKUNULMAZ, " +
        "dürüst hata döner.",
      () =>
        "✍️ FIRST WRITING TOOL (Founder approval 2026-07-12, NARROW BOUNDARY): updates ONLY ⟦a:Adım⟧'s `⟦durum⟧:` field and ONLY to a valid enum value; it cannot write another field or type. " +
        "Writing passes through one mechanism—an in-line value replacement, a write lock, and re-parse guard under the SENK-A05 SINGLE-WRITER rule. " +
        "For an invalid value or the smallest uncertainty, the file is NOT touched and a clear error is returned.",
    ),
    inputSchema: {
      type: "object",
      properties: {
        dizin: dizinParametresi("çalışma-alanı dizini — .sar ağacı kökü", "workspace directory—the .sar tree root"),
        kod: parametre("string", "durumu güncellenecek Adım KOD'u", "⟦Adım⟧ ⟦KOD~ID⟧ whose status will be updated"),
        durum: parametre("string", "yeni durum (kanon enum)", "new status (canonical enum)", (b) => b.adimDurumlari),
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
    "This project is governed by Sarmal: plans, rules, types and status live only in .sar files, and this server's tools are their sole authoritative reading surface.",
    "When a question concerns structure, progress, dependencies or health, ask these tools FIRST: denetle-proje for the whole project's verdict, gezin for a code's definition and references, graf for the graph and scorecard, etki for a change's blast radius, siniflama for the type schema, sef before starting ⟦a:Adım⟧, basla before writing.",
    "A new tree, entry declaration or architecture is NEVER hand-written, and that prohibition holds in an empty directory too; the order is mandatory: read the basla guide, let dogus give birth to the tree, let iskelet land the declared-but-missing structure on disk, and run denetle-proje after every .sar write. At the moment of birth no skill card can fire, because cards fire only while ⟦a:Adım⟧ is ⟦durum=geliştirmede⟧; the teaching for that moment lives in the ogret and basla outputs, and both run in an empty directory.",
    "The tools may be deferred in the client and need loading before the first call; loading is one call, skipping it costs a wrong number.",
    "Reading .sar files with raw grep, sed or a hand-written parser is possible but misleading: raw search misses aligned code fields, multi-line declarations and duplicate definitions, produces a number, and the number looks right. This server's tools answer the same question from the identity index and the graph: gezin gives the definition and every reference, graf gives edges and dangling ends, denetle-proje gives the whole project's verdict. Raw search is the right tool for non-.sar files and for things not yet declared.",
    "The write gate has three parts; do not conflate them. FIRST: ⟦a:Adım⟧'s `⟦durum⟧:` field is never edited by hand — the single write gate is the durum-guncelle tool. SECOND: every other field — ⟦ne⟧, ⟦görev⟧, the acceptance text, ⟦sınır⟧, ⟦bağımlı⟧, ⟦referans⟧ and the body — is edited normally and then passes the check; for those fields the gate is NOT closed. THIRD: changes that carry a ruling, namely loosening ⟦a:Adım⟧'s acceptance criterion or changing the schema/canon version, require Founder approval and are not made without it.",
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
