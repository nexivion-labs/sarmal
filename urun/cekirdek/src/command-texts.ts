// ═══════════════════════════════════════════════════════════════════════════
// command-texts.ts — komut satırının iki dili / the two languages of the command line
//
//   Komutların bastığı her cümle burada iki dilde yan yana durur. Türkçe hane
//   bugünkü metindir ve değişmez. İki kural geçerlidir:
//     1. Cümle okuyanın dilindedir.
//     2. Kullanıcının dosyasına yazacağı sözcük PROJENİN dilindedir (`write`).
//   Every sentence a command prints stands here in both languages, side by side.
//   The Turkish text is today's text. Two rules hold:
//     1. The sentence is in the reader's language.
//     2. A word the user writes into a file is in the PROJECT's language (`write`).
//
//   Bu dosya hiçbir dosya okumaz. / This file reads no file.
// ═══════════════════════════════════════════════════════════════════════════

import { ROOT_FILE, TYPES, toLower, wordFor } from "./vocabulary.ts";
import type { Lang } from "./vocabulary.ts";
import { nameAsInFile } from "./message-names.ts";

// ── KOMUT VE BAYRAK ADLARI / COMMAND AND FLAG NAMES ─────────────────────────

/** İngilizce komut adı → dağıtıcının tanıdığı ad. Türkçe adlar olduğu gibi çalışır. / English command name → the name the dispatcher knows. */
export const COMMAND_ALIASES: Readonly<Record<string, string>> = {
  start: "basla", new: "dogus", document: "belge", render: "yansit", tree: "agac", "theme-md": "tema-md",
  check: "denetle", lock: "kilitle", "instruction-twins": "yonerge-ikizi", "root-surface": "kok-yuzeyi", zone: "bolge",
  graph: "graf", find: "gezin", impact: "etki", order: "sira", rail: "ray", next: "sonraki", backbone: "omurga",
  brief: "sef", "verify-output": "sef-dogrula", "run-step": "sef-dongu", "run-chain": "sef-akis", "run-parallel": "sef-paralel",
  "tool-proof": "sef-arac-kanit", "run-loop": "dongu-kos", league: "lig",
  "generate-pages": "belge-yuzleri-uret", "generate-canon-report": "kanon-tutarlilik-uret", "generate-taxonomy": "taksonomi-uret",
  contents: "icindekiler", teach: "ogret", scorecard: "karne", word: "cevir", translate: "cevir-proje",
};

/** İngilizce bayrak → Türkçe bayrak. / English flag → Turkish flag. */
export const FLAG_ALIASES: Readonly<Record<string, string>> = {
  "--skeleton": "--iskelet", "--write": "--yaz", "--id": "--kod", "--root": "--kok", "--export": "--dışa",
  "--main": "--ana", "--full-list": "--tam-liste", "--diagnostic": "--tanı", "--date": "--tarih", "--staged": "--sahnelenmiş",
  "--kind": "--tur", "--name": "--ad", "--project": "--proje", "--offices": "--ofisler", "--ground": "--zemin", "--office-folder": "--ofis-klasoru", "--numbered": "--numarali", "--path": "--yol", "--agent": "--ajan",
  "--contracts": "--sozlesme", "--real": "--gercek", "--trace": "--iz", "--security": "--guvenlik", "--ordered": "--sirali",
  "--watch": "--izle", "--interval": "--aralik", "--file": "--dosya", "--decision": "--karar", "--models": "--modeller",
};

/** Komut satırını tek yazıma indirir: ilk sözcük komut, `--` ile başlayanlar bayraktır; değerlere dokunulmaz. / One spelling for the dispatcher; values stay as they are. */
export function canonicalArguments(args: readonly string[]): string[] {
  return args.map((a, i) => (i === 0 ? own(COMMAND_ALIASES, a) : a.startsWith("--") ? own(FLAG_ALIASES, a) : undefined) ?? a);
}
const own = (table: Readonly<Record<string, string>>, key: string): string | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

/** Komutun okuyana gösterilen adı. / The name of a command as shown to the reader. */
export function commandName(command: string, lang: Lang): string {
  return lang === "en" ? Object.keys(COMMAND_ALIASES).find((en) => COMMAND_ALIASES[en] === command) ?? command : command;
}

// `başla` türleri küçük harfli tip adlarıdır; bu üçü tip adı değildir ya da ayrı yazılır.
// The kinds of `start` are type names in lower case; these are the exceptions.
const KIND_EXCEPTIONS: Readonly<Record<string, string>> = { "arkayüz": "backend" };

/** `başla`nın şablon türü, okuyanın dilinde. / A template kind of `start` in the reader's language. */
export function kindName(kind: string, lang: Lang): string {
  if (lang === "tr") return kind;
  if (KIND_EXCEPTIONS[kind]) return KIND_EXCEPTIONS[kind];
  const type = [...TYPES.toEn.keys()].find((t) => toLower(t, "tr") === kind);
  return type ? toLower(TYPES.toEn.get(type)!, "en") : kind;
}

/** Girilen türün motordaki adı; iki dil de kabul edilir. / The engine's name of a typed kind; both languages are accepted. */
export function kindOf(input: string): string {
  const exception = Object.entries(KIND_EXCEPTIONS).find(([, en]) => en === input.toLowerCase())?.[0];
  if (exception) return exception;
  const type = [...TYPES.toTr].find(([en]) => toLower(en, "en") === input.toLowerCase())?.[1];
  return type ? toLower(type, "tr") : input;
}

/** Tanı kimliğinin okuyana gösterilen yüzü. / The face of a diagnostic id for the reader. */
export function diagnosticName(id: string, lang: Lang): string { return wordFor(id, "diagnostic", lang); }

/** Söz dizimi hatasının cümlesi, okuyanın dilinde. / The sentence of a syntax error in the reader's language. */
export function syntaxMessage(e: { message: string; ingilizceMesaj?: string; found?: string }, lang: Lang, file: Lang = lang): string {
  const found = e.found === undefined ? [] : [`"${e.found}"`];   // bulunan söz kullanıcınındır / the word that was found belongs to the user
  return nameAsInFile(lang === "en" ? e.ingilizceMesaj ?? e.message : e.message, lang, file, found);
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

// ── ANA KOMUT YÜZÜ / THE MAIN COMMAND SHELL ─────────────────────────────────

/**
 * Dağıtıcının cümleleri. `project` yalnız `write` ile anılan sözcükleri etkiler.
 * The sentences of the dispatcher. `project` only changes the words named with `write`.
 */
export function commandTexts(lang: Lang, project: Lang = lang) {
  const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
  const write = {
    field: (name: string): string => wordFor(name, "field", project),
    value: (name: string, field: string): string => wordFor(name, "value", project, field),
    type: (name: string): string => wordFor(name, "type", project),
  };
  return {
    // ── genel / general
    usage: y("Kullanım: node src/sarmal.ts <dosya.sar> [--iskelet <hedef>] | denetle <dizin> | yonerge-ikizi [kök] [--sahnelenmiş] | kok-yuzeyi [kök] | doğuş <hedef> [--ad <proje-adı>] | sarmal --help (tam komut listesi)",
      "Usage: sarmal <file.sar> [--skeleton <target>] | check <folder> | new <target> [--name <project>] | instruction-twins [root] [--staged] | root-surface [root] | sarmal --help (all commands)"),
    badLanguage: (value: string | undefined) => y(`✖ --lang yalnız "en" ya da "tr" olabilir${value === undefined ? "" : `; verilen: "${value}"`}.`,
      `✖ --lang takes "en" or "tr"${value === undefined ? "" : `, not "${value}"`}.`),
    syntaxErrors: (n: number) => y(`✖ ${n} sözdizim hatası — önce düzelt (sarmal <dosya> ile bak).`,
      `✖ ${plural(n, "syntax error")} — fix ${n === 1 ? "it" : "them"} first (sarmal <file> shows where).`),
    syntaxError: (line: number, column: number, message: string) => y(`✖ Söz dizimi (${line}:${column}): ${message}`, `✖ Syntax (${line}:${column}): ${message}`),
    targetFor: (flag: string, name: string) => y(`✖ ${flag} için hedef dosya gerekli: ${flag} <${name}>`, `✖ --write needs a target file: --write <${name.replace("hedef", "target")}>`),
    skeletonTarget: y("✖ --iskelet için hedef dizin gerekli: --iskelet <hedef>", "✖ --skeleton needs a target folder: --skeleton <target>"),
    contractsFolder: y("✖ --sozlesme için dizin gerekli: --sozlesme <dizin>", "✖ --contracts needs a folder: --contracts <folder>"),
    mcpOnly: (tool: string) => y(`✖ "${tool}" komut satırında yaşamaz — yalnız Sarmal MCP sunucusu üzerinden çağrılan bir araçtır. Çözüm: MCP sunucusu bağlıysa "${tool}" aracını doğrudan çağır (araç adı: mcp__sarmal__${tool}); komut satırından eşdeğer bir kanıt istiyorsan "sarmal --help" ile mevcut komutlara bak.`,
      `✖ "${tool}" is not a command — it is a tool of the Sarmal MCP server. If the server is connected, call the tool "${tool}" directly (tool name: mcp__sarmal__${tool}); "sarmal --help" lists what the command line can do.`),
    fileNotFound: (path: string) => y(`✖ Dosya bulunamadı: "${path}". Çözüm: yol yazımını denetle ve var olan bir .sar dosyasının doğru yolunu ver; proje geneli bir denetim istiyorsan "sarmal denetle <dizin>" komutunu kullan.`,
      `✖ File not found: "${path}". Check the path and give an existing .sar file; to check a whole project use "sarmal check <folder>".`),
    unknownCommand: (word: string, near: string | undefined) => y(`✖ Bilinmeyen komut: "${word}".${near ? ` Bunu mu demek istedin: "sarmal ${near}"?` : ""} Çözüm: tam komut listesi için "sarmal --help" çalıştır.`,
      `✖ Unknown command: "${word}".${near ? ` Did you mean "sarmal ${near}"?` : ""} "sarmal --help" lists all commands.`),
    isFolder: (path: string) => y(`✖ "${path}" bir dizindir, .sar dosyası değildir. Çözüm: bu dizinin proje genelinde denetimini istiyorsan "sarmal denetle ${path}" komutunu çalıştır; belirli bir .sar dosyasını incelemek istiyorsan dosyanın tam yolunu ver.`,
      `✖ "${path}" is a folder, not a .sar file. To check the whole project run "sarmal check ${path}"; to look at one file give its full path.`),
    notAFile: (path: string) => y(`✖ "${path}" bir .sar dosyası değildir (desteklenmeyen dosya sistemi türü). Çözüm: var olan bir .sar dosyasının yolunu ver.`,
      `✖ "${path}" is not a .sar file (unsupported kind of file system entry). Give the path of an existing .sar file.`),

    // ── gerekli argümanlar / required arguments
    needs: {
      bolge: y("✖ bolge için yazılan dosyanın yolu gerekli: sarmal bolge <kök> --yol <dosya> [--ajan <ad>]", "✖ zone needs the path of the file that is written: sarmal zone <root> --path <file> [--agent <name>]"),
      denetle: y("✖ denetle için proje dizini gerekli: sarmal denetle <dizin> [--ana <spec.sar>] [--tam-liste]", "✖ check needs a project folder: sarmal check <folder> [--main <spec.sar>] [--full-list]"),
      ana: y("✖ --ana için spec dosyası gerekli: --ana <spec.sar>", "✖ --main needs a file: --main <spec.sar>"),
      dogus: y("✖ doğuş için hedef dizin gerekli: sarmal doğuş <hedef> [--tur proje|calisma-alani|sirket] [--ad <ad>] [--proje <ilk-proje-adı>] [--ofisler <a,b>] [--logo <dosya.svg>] [--zemin <a,b>] [--ofis-klasoru <ad>] [--numarali]",
        "✖ new needs a target folder: sarmal new <target> [--kind project|workspace|company] [--name <name>] [--project <first-project>] [--offices <a,b>] [--logo <file.svg>] [--ground <a,b>] [--office-folder <name>] [--numbered] [--lang en|tr]"),
      donguKos: y("✖ dongu-kos için Döngü KOD gerekli: sarmal dongu-kos <DNG-KOD> [dizin] [--izle] [--aralik <ms>]", "✖ run-loop needs the id of a loop: sarmal run-loop <LOOP-ID> [folder] [--watch] [--interval <ms>]"),
      gezin: y("✖ gezin için KOD gerekli: sarmal gezin <KOD> [dizin]", "✖ find needs an id: sarmal find <ID> [folder]"),
      sef: y("✖ sef için Adım KOD gerekli: sarmal sef <ADIM-KOD> [dizin]", "✖ brief needs the id of a step: sarmal brief <STEP-ID> [folder]"),
      sefDogrula: y("✖ Kullanım: sarmal sef-dogrula <SOZLESME-KOD> <cikti.json> [dizin]", "✖ Usage: sarmal verify-output <CONTRACT-ID> <output.json> [folder]"),
      sefDongu: y("✖ sef-dongu için Adım KOD gerekli: sarmal sef-dongu <ADIM-KOD> [dizin] [--sozlesme <dizin>]", "✖ run-step needs the id of a step: sarmal run-step <STEP-ID> [folder] [--contracts <folder>]"),
      sefAracKanit: y("✖ sef-arac-kanit CANLI kanıt turudur — GERÇEK NVIDIA çağrısı yapar (token harcar).\n  Bilerek koş: sarmal sef-arac-kanit [dizin] --gercek [--dosya <yol>]",
        "✖ tool-proof is a LIVE proof: it calls the real NVIDIA service and spends tokens.\n  Run it on purpose: sarmal tool-proof [folder] --real [--file <path>]"),
      sefAkis: y("✖ Kullanım: sarmal sef-akis <ADIM1> <ADIM2> ... [dizin] [--sirali] [--sozlesme <dizin>]", "✖ Usage: sarmal run-chain <STEP1> <STEP2> ... [folder] [--ordered] [--contracts <folder>]"),
      sefParalel: y("✖ Kullanım: sarmal sef-paralel <ADIM1> <ADIM2> ... [dizin] [--cap N] [--guvenlik] [--iz] [--yaz]", "✖ Usage: sarmal run-parallel <STEP1> <STEP2> ... [folder] [--cap N] [--security] [--trace] [--write]"),
      lig: y("✖ Kullanım: sarmal lig <plan.sar> [--karar <karar.md>] [--modeller a,b,c]", "✖ Usage: sarmal league <plan.sar> [--decision <decision.md>] [--models a,b,c]"),
      belge: y("✖ belge için .sar dosyası gerekli: sarmal belge <dosya.sar> [--yaz <hedef.md>]", "✖ document needs a .sar file: sarmal document <file.sar> [--write <target.md>]"),
      yansit: y("✖ yansıt için .sar dosyası gerekli: sarmal yansıt <dosya.sar> --json|--yaml|--xml|--md [--yaz <hedef>]", "✖ render needs a .sar file: sarmal render <file.sar> --json|--yaml|--xml|--md [--write <target>]"),
      yuz: y("✖ yüz seç: --json (makine) · --yaml (config) · --xml (ajan) · --md (insan)", "✖ choose a format: --json (machine) · --yaml (config) · --xml (agent) · --md (human)"),
      etki: y("✖ Kullanım: sarmal etki <KOD> [dizin]", "✖ Usage: sarmal impact <ID> [folder]"),
      grafKok: y("✖ --kok için düğüm kodu gerekli: sarmal graf <dizin> --kok <KOD>", "✖ --root needs the id of a node: sarmal graph <folder> --root <ID>"),
      icindekiler: y("✖ Kullanım: sarmal icindekiler <dosya.md>", "✖ Usage: sarmal contents <file.md>"),
      agac: y("✖ agac için .sar dosyası gerekli: sarmal agac <dosya.sar> [--kod] [--kok <KOD>] [--yaz <hedef.txt>] [--readme <hedef.md>]",
        "✖ tree needs a .sar file: sarmal tree <file.sar> [--id] [--root <ID>] [--write <target.txt>] [--readme <target.md>]"),
      agacKok: y("✖ --kok için düğüm KOD'u gerekli: --kok <KOD>", "✖ --root needs the id of a node: --root <ID>"),
      agacReadme: y("✖ --readme için hedef .md gerekli: --readme <README.md>", "✖ --readme needs a target .md file: --readme <README.md>"),
      temaMd: y("✖ tema-md için dosya gerekli: sarmal tema-md <dosya.md | dosya.sar> [--dışa]", "✖ theme-md needs a file: sarmal theme-md <file.md | file.sar> [--export]"),
      cevir: y("✖ cevir için kelime gerekli: sarmal cevir <kelime>", "✖ word needs a word: sarmal word <word>"),
      kilitle: y("✖ kilitle için proje dizini gerekli: sarmal kilitle <dizin>", "✖ lock needs a project folder: sarmal lock <folder>"),
      cevirProje: y("✖ Kullanım: sarmal cevir-proje <dizin | dosya.sar> --lang en|tr [--plain] [--dry-run]", "✖ Usage: sarmal translate <folder | file.sar> --lang en|tr [--plain] [--dry-run]"),
    },

    // ── doğuş / new
    optionNeeds: (flag: string, what: string) => {
      const en = Object.keys(FLAG_ALIASES).find((k) => FLAG_ALIASES[k] === flag) ?? flag;
      const name = ({ "ad": "name", "ilk-proje-adı": "first-project", "tür": "kind" } as Record<string, string>)[what] ?? what;
      return y(`✖ ${flag} için ${what} gerekli: ${flag} <${what}>`, `✖ ${en} needs a value: ${en} <${name}>`);
    },
    badKind: (value: string, question: string) => y(`✖ --tur yalnız "proje", "calisma-alani" ya da "sirket" olabilir; verilen: "${value}".\n${question}`, `✖ --kind takes "project", "workspace" or "company", not "${value}".\n${question}`),
    companyOnly: y("ℹ️ --ofisler, --logo, --zemin, --ofis-klasoru ve --numarali yalnız şirket binasında kullanılır (--tur sirket); bu türde yok sayıldı.",
      "ℹ️ --offices, --logo, --ground, --office-folder and --numbered are only used for a company building (--kind company); they were ignored for this kind."),
    birthFailed: (reason: string) => y(`✖ Doğuş paketi yazılamadı: ${reason}`, `✖ Nothing was created: ${reason}`),
    kindPrompt: y("   Seçimin [1 = tek proje · 2 = çalışma alanı · 3 = şirket binası]: ", "   Your choice [1 = one project · 2 = workspace · 3 = company]: "),
    kindUnclear: (answer: string) => y(`✖ Cevap anlaşılmadı: "${answer}". 1, 2 ya da 3 yaz, ya da --tur bayrağını ver.`, `✖ I did not understand "${answer}". Type 1, 2 or 3, or use --kind.`),
    kindAssumed: y("ℹ️ --tur verilmedi ve etkileşimli uçbirim yok; tek proje varsayıldı. Çalışma alanı doğurmak için: --tur calisma-alani · şirket binası için: --tur sirket",
      "ℹ️ No --kind was given and this is not an interactive terminal, so one project is created. For a workspace use --kind workspace, for a company building --kind company."),

    // ── başla / start
    startIntro: y("🌱 SARMAL ŞABLON KÜTÜPHANESİ — kanonik şablonlar sablon/ altında yaşar.", "🌱 SARMAL TEMPLATE LIBRARY — one ready template for every kind of node."),
    startUsage: (kinds: readonly string[]) => y(`📐 Kullanım: sarmal başla <tür>   ·   türler: ${kinds.join(" · ")}`, `📐 Usage: sarmal start <kind>   ·   kinds: ${kinds.map((k) => kindName(k, "en")).join(" · ")}`),
    startAdvice: [
      y("Her şablon eksiksiz gelir (boş iskelet bırakma — eksik niyet drift'e yol açar);", "Every template is complete. Leave no empty frame: missing intent leads to drift."),
      y("yazdıktan sonra `sarmal denetle` ile doğrula.", "After writing, verify it with `sarmal check`."),
    ],
    unknownKind: (kind: string, kinds: readonly string[]) => y(`✖ Bilinmeyen tür: "${kind}". Geçerli: ${kinds.join(" · ")}`, `✖ Unknown kind: "${kind}". Valid kinds: ${kinds.map((k) => kindName(k, "en")).join(" · ")}`),
    templateHeading: y("📋 ŞABLON (kopyala, doldur — <...> yer-tutucuları gerçek değerle değiştir):", "📋 TEMPLATE (copy it and fill it in — replace every <...> with a real value):"),
    saveAs: [
      y("💾 KAYDET: giriş dosyasını '<varlık>_anadizin.sar' olarak yaz (ör. ida_anadizin.sar) —", `💾 SAVE: name the root file '${ROOT_FILE.en}' (for example ida${ROOT_FILE.en.replace("<name>", "")}) —`),
      y("   önek varlık kimliğidir; motor giriş dosyasını bu desenle tanır (öneksiz ad 'ana-yok' verir · MIM-3).",
        `   the first part is the name of the project; the engine finds the root file by this pattern (without it the check finds no root file · MIM-3).`),
    ],
    guard: y("🛡️ BEKÇİ (boş bırakırsan motor uyarır): ", "🛡️ GUARD (the engine reports it when left empty): "),

    // ── dosya yüzleri / faces of one file
    documentWritten: (path: string) => y(`✅ Belge yazıldı → ${path}`, `✅ Document written → ${path}`),
    faceWritten: (face: string, path: string) => y(`✅ ${face} yüzü yazıldı → ${path}`, `✅ ${face} written → ${path}`),
    treeWritten: (path: string) => y(`✅ Ağaç yüzü yazıldı → ${path}`, `✅ Tree written → ${path}`),
    treeRootMissing: (id: string) => y(`✖ '${id}' kodlu düğüm bu kaynakta yok — alt ağacın kökü çözülemediği için ağaç üretilemedi.`, `✖ This file has no node with the id '${id}', so no tree could be drawn.`),
    readmeTreeCurrent: (path: string) => y(`✅ README ağacı güncel — ${path} değişmedi (idempotent).`, `✅ The README tree is up to date — ${path} was not changed.`),
    readmeTreeWritten: (path: string, source: string) => y(`🌳 README ağacı tazelendi → ${path} (kaynak: ${source}).`, `🌳 README tree refreshed → ${path} (source: ${source}).`),
    contentsCurrent: (path: string) => y(`✅ içindekiler güncel — ${path} değişmedi (idempotent).`, `✅ The table of contents is up to date — ${path} was not changed.`),
    contentsWritten: (path: string, n: number) => y(`📑 içindekiler tazelendi → ${path} (${n} başlık).`, `📑 Table of contents refreshed → ${path} (${plural(n, "heading")}).`),
    taxonomyMissing: (path: string) => y(`✖ taksonomi-uret: ${path} bulunamadı.`, `✖ generate-taxonomy: ${path} was not found.`),
    taxonomyCurrent: (path: string) => y(`✅ taksonomi güncel — ${path} değişmedi (idempotent).`, `✅ The taxonomy is up to date — ${path} was not changed.`),
    taxonomyWritten: (path: string) => y(`📇 makine-envanteri tazelendi → ${path} (kaynak: kayit.json kanonu).`, `📇 Taxonomy tables refreshed → ${path} (source: kayit.json).`),
    pagesGenerated: (changed: number, same: number, articles: number, tools: number) => y(`📚 belge yüzleri: ${changed} değişti · ${same} aynı · ${articles} madde · ${tools} araç.`,
      `📚 Generated pages: ${changed} changed · ${same} unchanged · ${articles} articles · ${tools} tools.`),
    canonReport: (changed: boolean, all: number, fresh: number, old: number, retired: number, debt: number) => y(
      `⚖️ kanon tutarlılık: ${changed ? "tazelendi" : "aynı"} · ${all} madde · ${fresh} yeni · ${old} önceki · ${retired} emekli · ${debt} açık emeklilik borcu.`,
      `⚖️ Canon report: ${changed ? "refreshed" : "unchanged"} · ${all} articles · ${fresh} new · ${old} earlier · ${retired} retired · ${debt} retirements still open.`),
    canonCarrier: (ids: readonly string[]) => y(`⚠️ taşıyıcısı belge metninden ayrışan madde: ${ids.join(" · ")} (ayrıntı: is/nitelik/goc/kanon_tutarlilik.sar).`,
      `⚠️ Articles whose carrier differs from the text of the document: ${ids.join(" · ")} (details: is/nitelik/goc/kanon_tutarlilik.sar).`),
    nodeMissing: (id: string) => y(`✖ '${id}' kodlu düğüm grafikte yok — önce ilan et (kod: ${id}).`, `✖ The graph has no node with the id '${id}' — declare it first (${write.field("kod")}: ${id}).`),

    // ── cevir / word
    wordUnknown: (word: string) => y(`ℹ "${word}" sözlüklerde yok (keyword/kavram/terim değil ya da henüz eklenmedi).`, `ℹ "${word}" is in none of the dictionaries (not a word of the language, a concept or a term, or not added yet).`),
    wordLanguage: (kind: "widget" | "parametre", canonical: string) => y(`  [dil] ${kind} · kanonik: ${canonical}`, `  [language] ${kind === "widget" ? "type" : "field"} · canonical: ${canonical}`),
    wordStack: (concept: string) => y(`  [stack] kavram: ${concept}`, `  [stack] concept: ${concept}`),
    wordOfLanguage: (kind: string) => y(`  [dil] ${kind}`, `  [language] ${kind}`),
    wordConcept: (name: string, meaning: string) => y(`  [Sarmal kavramı] ${name}: ${meaning}`, `  [concept of Sarmal] ${name}: ${meaning}`),
    onlyInSarmal: y("✖ Bu komut yalnız Sarmal'ın kendi deposunda çalışır.", "✖ This command works only in the repository of Sarmal itself."),
    pathMissing: (path: string) => y(`✖ '${path}' bulunamadı.`, `✖ '${path}' was not found.`),
    pathProblem: (path: string, code: string) => y(`✖ '${path}' açılamadı (${code}).`, `✖ '${path}' could not be opened (${code}).`),
    fileNeeded: (path: string) => y(`✖ '${path}' bir klasördür; bu komut bir dosya ister.`, `✖ '${path}' is a folder; this command needs a file.`),
    folderNeeded: (path: string) => y(`✖ '${path}' bir dosyadır; bu komut proje klasörünü ister.`, `✖ '${path}' is a file; this command needs the folder of the project.`),
    wordTerm: (tr: string, en: string) => y(`  [terim] ${tr} ↔ ${en}`, `  [term] ${tr} ↔ ${en}`),

    // ── kilitle / lock
    lockExempt: (n: number) => y(`ℹ ${n} dosya bilerek-hatalı — parse edilenler envantere girer, bozuk olanlar mühürlemeyi kesmez.`, `ℹ ${plural(n, "file is", "files are")} broken on purpose — what can be read is included, the rest does not stop the lock.`),
    lockEmpty: y("ℹ Mühürlenecek ebedi kural yok (ebedi: evet taşıyan Kural bulunamadı).", `ℹ Nothing to lock: no rule carries ${write.field("ebedi")}: ${wordFor("evet", "keyword", project)}.`),
    /** Kilit dosyasının içine yazılır; dili projenindir. / Written into the lock file, in the project's language. */
    lockNote: project === "en"
      ? "Seals of the immutable rules, written by 'sarmal lock <folder>'. Do not edit this file by hand; to change a rule, record the decision and lock again."
      : "EBEDİ kural mührü — 'sarmal kilitle <dizin>' üretir; ELLE DÜZENLENMEZ (FEL-4: değişiklik = bilinçli karar + KARARLAR kaydı + yeniden mühür).",
    locked: (n: number, path: string) => y(`🔏 ${n} ebedi kural mühürlendi → ${path}`, `🔏 ${plural(n, "immutable rule")} locked → ${path}`),

    // ── tek dosya / one file
    skeletonRefused: y("\n✖ İskelet üretilmedi — önce yukarıdaki drift'i gider.", "\n✖ No skeleton was created — fix the drift above first."),
    singleFileNote: y("ℹ Tek-dosya görünümü — çok-dosya tanıları (kırık-referans · yinelenen-kod · DAG/döngü · yapı-aynası) yalnız `sarmal denetle <dizin>` kapısında koşar.",
      "ℹ This is the view of one file. Broken references, duplicate ids, dependency cycles and the comparison with the folders are checked only by `sarmal check <folder>`."),
    noDrift: y("\n✅ Drift yok — ağaç Sınıflama'ya (SNF-0) uygun.", "\n✅ No drift — the tree follows the taxonomy (SNF-0)."),
    drift: (n: number) => y(`\n── DRİFT (${n}) ──`, `\n── DRIFT (${n}) ──`),
    skeleton: (target: string) => y(`\n── İSKELET → ${target} ──`, `\n── SKELETON → ${target} ──`),
    skeletonKind: (kind: string) => y(kind, ({ "dizin": "folder", "dosya": "file", "atlandı": "skipped" } as Record<string, string>)[kind] ?? kind),
    exists: y("   (zaten var)", "   (already there)"),
    skeletonDone: (folders: number, files: number, skipped: number) => y(`\n✅ ${folders} dizin · ${files} dosya oluşturuldu${skipped ? ` · ${skipped} atlandi` : ""}.`,
      `\n✅ ${plural(folders, "folder")} · ${plural(files, "file")} created${skipped ? ` · ${skipped} skipped` : ""}.`),

    // ── sira · sonraki · ray / order · next · rail
    cycle: (n: number, what: "order" | "next" | "rail") => y(
      `✖ ${n} düğüm bağımlılık döngüsünde — ${{ order: "topolojik sıra üretilemez", next: "seçici güvenli sıra üretemez", rail: "ray sırası üretilemez" }[what]}:`,
      `✖ ${plural(n, "node is", "nodes are")} in a dependency cycle, so no order can be derived:`),
    before: (ids: readonly string[]) => y(`  ← önce: [${ids.join(", ")}]`, `  ← after: [${ids.join(", ")}]`),
    after: (ids: readonly string[]) => y(`  → sonra: [${ids.join(", ")}]`, `  → before: [${ids.join(", ")}]`),
    orderHeading: (nodes: number, chained: number) => y(`🔗 Bağımlılık güdümlü sıra — ${nodes} düğüm · ${chained} zincirli Adım\n`, `🔗 Order derived from the dependencies — ${plural(nodes, "node")} · ${plural(chained, "step")} in a chain\n`),
    orderEmpty: y("(hiçbir Adım'da bağımlı/besler kenarı yok — tüm işler bağımsız)", "(no step depends on another one — all work is independent)"),
    nextEmpty: y("🟢 Koşulabilir Adım yok — ray boşaldı ya da açık Adımların öncülleri henüz bitmedi (denetle motor-susmaz gündemini gösterir).",
      "🟢 No step can start now — everything is done, or the open steps still wait for others (`sarmal check` lists the open steps)."),
    nextHeading: (all: number, active: number) => y(`🎯 Adım-seçici — ${all} koşulabilir Adım (🚧 ${active} aktif cephe · 🔵 ${all - active} hazır-bekleyen)\n`,
      `🎯 What can be done now — ${plural(all, "step")} (🚧 ${active} in progress · 🔵 ${all - active} ready to start)\n`),
    noIntent: y("(niyet yazılmamış)", "(no intent written)"),
    nextFirst: (id: string, active: boolean) => y(`\n▶ ŞEF girdisi: sıradaki = ${id} (${active ? "aktif cephe — önce bunu bitir" : "hazır — öncülleri tamam"}). Hangisinin seçileceği ve kime atanacağı orkestrasyon zekâsının işidir.`,
      `\n▶ First in line: ${id} (${active ? "in progress — finish it first" : "ready — everything it needs is done"}). Which one to take and who takes it is your decision.`),
    railEmpty: y("🚂 Rayda Blok yok — henüz Blok ilan edilmemiş (anadizin/plan'da Blok açınca otomatik iner).", "🚂 The rail is empty — no block is declared yet. A block in the plan appears here by itself."),
    railHeading: (all: number, open: number) => y(`🚂 RAY — Blok→ray otomatik iniş (E1-A07) · ${all} Blok · ${open} açık (elle-wire yok, DAG'dan türetildi)\n`,
      `🚂 RAIL — ${plural(all, "block")} in dependency order · ${open} open (derived from the plan, nothing is wired by hand)\n`),
    railOpen: (n: number) => y(`\n🚧 Motor susmaz: ${n} Blok tamamlanmayı bekliyor.`, `\n🚧 ${plural(n, "block is", "blocks are")} still open.`),
    railDone: y(`\n🟢 Tüm Bloklar tamamlandı — ray boşaldı, motor susar.`, `\n🟢 All blocks are done — the rail is empty.`),

    // ── döngü ve iz kabuğu / loop and trace shell
    traceOn: (path: string) => y(`📜 iz: trace → ${path} (HAM prompt+yanıt · rotasyon 5MB)`, `📜 trace → ${path} (raw prompt and answer · a new file every 5 MB)`),
    statusPublished: (file: string, id: string, status: string) => y(`🚦 durum yayını (IZLE-A02): ${file} → ${id} durum: ${status}`, `🚦 status written: ${file} → ${id} ${write.field("durum")}: ${write.value(status, "durum")}`),
    statusSkipped: (reason: string | undefined) => y(`🚦 durum yayını atlandı (fail-safe): ${reason}`, `🚦 The status was not written, the file is untouched: ${reason}`),
    writeStepMissing: (id: string) => y(`✍️  --yaz: '${id}' Adım dosyası bulunamadı — plan güncellenmedi.`, `✍️  --write: the file of the step '${id}' was not found — the plan was not updated.`),
    planUpdated: (file: string, status: string) => y(`✍️  plan güncellendi (canlı spec): ${file} → durum: ${status} + koşu kaydı`, `✍️  Plan updated: ${file} → ${write.field("durum")}: ${write.value(status, "durum")} and the record of the run`),
    planNotUpdated: (reason: string | undefined) => y(`✍️  --yaz başarısız (fail-safe, dosyaya dokunulmadı): ${reason}`, `✍️  --write failed, the file is untouched: ${reason}`),
    ordered: (ids: readonly string[]) => y(`🔢 --sirali: motor sırası uygulandı → ${ids.join(" → ")}`, `🔢 --ordered: the engine put the steps in dependency order → ${ids.join(" → ")}`),
    loopRound: (n: number, runs: readonly { kod: string; cikis: number }[], errors: number, warnings: number, verdict: string) => {
      const list = runs.map((k) => `${k.kod}(${k.cikis})`).join(" · ") || "—";
      return y(`🔁 tur ${n}: ${list} → hata ${errors} · uyarı ${warnings} [${verdict}]`, `🔁 round ${n}: ${list} → ${plural(errors, "error")} · ${plural(warnings, "warning")} [${LOOP_VERDICT_EN[verdict] ?? verdict}]`);
    },
    loopEnd: (mark: string, reason: string, rounds: number) => y(`${mark} ${reason} (${rounds} tur)`, `${mark} ${reason} (${plural(rounds, "round")})`),

    // ── denetle / check
    check: {
      heading: (folder: string, main?: string) => y(`── DENETİM → ${folder}${main ? ` (spec: ${main})` : ""} ──`, `── CHECK → ${folder}${main ? ` (spec: ${main})` : ""} ──`),
      filterNeeds: y("✖ --tanı için tanı kimliği gerekli: --tanı <kod> (kanonik ya da diakritiksiz yazım kabul edilir)", "✖ --diagnostic needs the id of a diagnostic: --diagnostic <id> (the English and the Turkish id both work)"),
      filterUnknown: (id: string) => y(`✖ '${id}' tanı sicilinde çözülmedi — motor uydurma kimlik basmaz; sicildeki kanonik yazımı kullan.`, `✖ There is no diagnostic '${id}'. Use an id as the check prints it.`),
      filter: (id: string, input: string) => y(`🔎 Tanı süzgeci: ${id}${id === input ? "" : ` (girdi '${input}' katlanmış arama adıyla çözüldü)`} — özet satırı TAM koşumu anlatır, süzgeç yalnız listeyi daraltır.`,
        `🔎 Only ${diagnosticName(id, "en")}${[id, diagnosticName(id, "en")].includes(input) ? "" : ` (you typed '${input}')`} — the summary below still describes the full run; only the list is shorter.`),
      fullList: y("🔓 Özetleme kapalı (--tam-liste): aynı türden bulgular tek satıra katlanmadı, her bulgu kendi satırıyla basıldı. Tür dökümündeki sayılar özetli kiptekilerle birebir aynıdır — değişen yalnız sunumdur.",
        "🔓 Full list (--full-list): every finding has its own row, none were folded together. The numbers in the breakdown are the same as without this flag."),
      exempt: (n: number) => y(`\nℹ️ ${n} dosya bilerek-hatalı (tanıları atlandı): `, `\nℹ️ ${plural(n, "file is", "files are")} broken on purpose (their findings are skipped): `),
      lessons: (n: number) => y(`\n📚 Örnek dünyasında ${n} açık ${write.type("Adım")} — ders malzemesidir ve kasıtlı olarak açıktır; ürün gündemine ve karneye girmez.`,
        `\n📚 ${plural(n, "open step")} in the examples — teaching material, open on purpose; not counted in the scorecard.`),
      basisOpen: (n: number, idle: number) => y(`\n⚖️ Dayanak eşleme: ürün ${n} kural dayanaksız — nöbet işaretledi (Problems/denetim; ${write.field("dayanak")}: ${project === "en" ? "DEC-…" : "K-nn"} yaz ya da ${write.field("dayanaksız")}: "gerekçe" beyan et)${idle ? ` · ters envanter: ${idle} kilitli karar hiçbir kuralın dayanağı değil` : ""}`,
        `\n⚖️ ${plural(n, "rule")} without a basis (listed above; write ${write.field("dayanak")}: ${project === "en" ? "DEC" : "KRR"}-… or ${write.field("dayanaksız")}: "reason")${idle ? ` · ${plural(idle, "locked decision")} not used by any rule` : ""}`),
      basisFull: (declared: number, samples: number, idle: number) => y(`\n⚖️ Dayanak haritası TAM: ürün kuralları bağlı${declared ? ` (bilinçli-beyanlı ${declared} dahil)` : ""} · ders-dünyası ${samples} örnek kuralı kasıtlı olarak dayanaksızdır${idle ? ` · ters envanter: ${idle} kilitli karar hiçbir kuralın dayanağı değil` : ""}`,
        `\n⚖️ Every rule names its basis${declared ? ` (${declared} declared on purpose to have none)` : ""}${samples ? ` · ${plural(samples, "example rule")} without one on purpose` : ""}${idle ? ` · ${plural(idle, "locked decision")} not used by any rule` : ""}`),
      umbrella: y("çatının kendi ilanı (hiçbir Projenin malı değil)", "the umbrella itself (belongs to no project)"),
      projectCard: (nodes: number, steps: number) => y(` · ${nodes} düğüm · ${steps} ${write.type("Adım")} → `, ` · ${plural(nodes, "node")} · ${plural(steps, "step")} → `),
      projectCounts: (e: number, w: number, i: number, f: number) => y(`✖ ${e} hata · ⚠ ${w} uyarı · ℹ ${i} bilgi · ${f} dosya`, `✖ ${plural(e, "error")} · ⚠ ${plural(w, "warning")} · ℹ ${i} info · ${plural(f, "file")}`),
      sharedIds: (n: number) => y(`\n   🔀 kardeş projelerde ortak kod: ${n} (beklenen durum, tanı değil — her biri kendi Projesi altında \`PRJ::KOD\` anahtarıyla ayrı düğümdür): `,
        `\n   🔀 ${plural(n, "id")} used in more than one project (this is fine — each project has its own, addressed as \`PRJ::ID\`): `),
      inseparable: (list: string) => y(`\n   ⚠️ ad alanı olmadan ayrışamayan Proje kökü: ${list} — aynı Proje kodu birden çok kökte ilanlı; \`PRJ::KOD\` iki kökü birden gösterdiği için graf bu kökleri AYIRAMADI ve ilk tanım kazandı`,
        `\n   ⚠️ Projects that cannot be told apart: ${list} — the same project id is declared in more than one root file, so \`PRJ::ID\` points to all of them and the first definition is used`),
      projects: (n: number) => y(`\n\n🏛️ PROJE AYRIMI — ${n} Proje kökü. Her hanenin kimliği dizin yolu değil tekil Proje kodudur (YAS-3.3); bir Proje taşınsa hanesi adıyla korunur ve ayrı Projelerin bulguları birleşmez:\n`,
        `\n\n🏛️ PROJECTS — ${n}. A project is identified by its id, not by its folder, so moving it changes nothing here:\n`),
      card: (nodes: number, steps: number) => y(`📋 Karne (ürün): ${nodes} düğüm · ${steps} ${write.type("Adım")} → `, `📋 Scorecard: ${plural(nodes, "node")} · ${plural(steps, "step")} → `),
      moreOpen: (n: number) => y(`\n   … ve ${n} açık ${write.type("Adım")} daha`, `\n   … and ${plural(n, "more open step")}`),
      open: (all: number, active: number, waiting: number) => y(`\n\n🚧 MOTOR SUSMUYOR — ${all} açık ${write.type("Adım")} (🚧 ${active} ${write.value("geliştirmede", "durum")} · 🔵 ${waiting} ${write.value("beklemede", "durum")}). Hepsi '${write.value("tamamlandı", "durum")}' olunca motor susar:\n`,
        `\n\n🚧 STILL OPEN — ${plural(all, "step")} (🚧 ${active} in progress · 🔵 ${waiting} pending). This list disappears when all of them are done:\n`),
      badge: (level: string) => (level === "hata" ? y("✖ hata", "✖ error") : level === "uyarı" ? y("⚠ uyarı", "⚠ warning") : y("ℹ bilgi", "ℹ info")),
      files: (n: number) => y(`${n} dosya`, plural(n, "file")),
      kinds: (kinds: number, all: number, printed: number) => y(`\n\n📊 TÜR DÖKÜMÜ — ${kinds} tanı türü · ${all} GERÇEK bulgu (yukarıda ${printed} satır basıldı; aradaki fark özet satırlarına katlandı):\n`,
        `\n\n📊 BREAKDOWN — ${plural(kinds, "kind")} · ${plural(all, "finding")} (${plural(printed, "row")} printed above; the rest is folded into summary rows):\n`),
      kindsNote: y(`\n   ℹ️ Bu sayılar tam sayımdır: özet satırlarının katladığı bulgular dâhildir. Tek tek görmek istersen denetimi \`--tam-liste\` ile koştur; tek bir türe bakmak istersen \`--tanı <kimlik>\` süzgecini kullan.`,
        `\n   ℹ️ These numbers count every finding, also the folded ones. \`--full-list\` prints them one by one; \`--diagnostic <id>\` shows a single kind.`),
      allGreen: (main: string | undefined) => y(`\n✅ Drift yok + tüm Adımlar tamamlandı — disk ${main} ilanına uygun (kod=KANUN, klasör=ayna). Motor SUSTU (TAM-yeşil).`,
        `\n✅ No drift and every step is done — the folders match ${main}. Nothing is left to report.`),
      cleanButOpen: y(`\n🟡 Yapı temiz (drift yok) AMA iş bitmedi — motor susmuyor.`, `\n🟡 The structure is clean (no drift), but there is still open work.`),
      summary: (e: number, w: number) => y(`\n── ÖZET: ${e} hata · ${w} uyarı ──`, `\n── SUMMARY: ${plural(e, "error")} · ${plural(w, "warning")} ──`),
      most: (list: string) => y(`\n🔥 En çok tanı: ${list}`, `\n🔥 Most findings: ${list}`),
    },

    // ── cevir-proje / translate
    translate: {
      heading: (path: string, target: Lang, plain: boolean) => y(`── ÇEVİRİ → ${path} · ${target === "en" ? "İngilizce" : "Türkçe"}${plain ? " · --plain" : ""} ──`, `── TRANSLATE → ${path} · ${target === "en" ? "English" : "Turkish"}${plain ? " · --plain" : ""} ──`),
      notFound: (path: string) => y(`✖ Dizin ya da .sar dosyası bulunamadı: "${path}".`, `✖ No such folder or .sar file: "${path}".`),
      row: (file: string, words: number) => y(`+ ${file} (${words} sözcük)`, `+ ${file} (${plural(words, "word")})`),
      converted: (files: number, words: number, dry: boolean) => dry
        ? y(`🔎 ${files} dosya çevrilirdi (${words} sözcük). Hiçbir dosyaya yazılmadı (--dry-run).`, `🔎 ${plural(files, "file")} would be translated (${plural(words, "word")}). Nothing was written (--dry-run).`)
        : y(`✅ ${files} dosyadaki ${words} Sarmal sözcüğü çevrildi.`, `✅ ${plural(words, "Sarmal word")} in ${plural(files, "file")} translated.`),
      nothing: (target: Lang) => y(`✅ Çevrilecek sözcük yok; Sarmal sözcükleri zaten ${target === "en" ? "İngilizce" : "Türkçe"}.`, `✅ Nothing to translate. The Sarmal words are already ${target === "en" ? "English" : "Turkish"}.`),
      notTranslated: (target: Lang, folder: boolean) => y(
        `ℹ Çevrilmeyenler: cümleler, yorumlar, başlıklar ${folder ? "ve kodlar; klasör ve dosya adları; AGENTS.md, CLAUDE.md ve kancalar" : "ve kodlar"}. ${folder ? "Proje" : "Dosya"} ${target === "en" ? "Türkçe" : "İngilizce"} bilmeyen birine gidecekse bunları önce bir insan çevirmelidir.`,
        `ℹ Not translated: sentences, comments, headings${folder ? ", ids, folder and file names, AGENTS.md, CLAUDE.md and the hooks" : " and ids"}. A person has to translate these before the ${folder ? "project" : "file"} can go to someone who reads no ${target === "en" ? "Turkish" : "English"}.`),
      same: (files: number, target: Lang) => y(`· ${files} dosyada çevrilecek sözcük yok; ${target === "en" ? "İngilizce" : "Türkçe"} ya da dilden bağımsız.`, `· ${plural(files, "file needs", "files need")} no translation.`),
      inexact: (files: number, lines: number) => y(`\n⚠ ${files} dosyanın ${lines} satırı geri çevrilince bayt bayt aynı gelmez; anlam değişmez, yalnız hizalama boşlukları ya da karışık dilli sözcükler farklı olur. Boşluklara hiç dokunmamak için: --plain`,
        `\n⚠ ${plural(lines, "line")} in ${plural(files, "file")} would not come back byte for byte; the meaning is the same, only alignment spaces or words of a mixed file differ. To leave every space alone use --plain.`),
      lines: (file: string, lines: string) => y(`   ${file} · satır ${lines}`, `   ${file} · ${/[-,]/u.test(lines) ? "lines" : "line"} ${lines}`),
      unparsable: (files: number) => y(`\n✖ ${files} dosya ayrıştırılamadı ve olduğu gibi bırakıldı:`, `\n✖ ${plural(files, "file")} could not be read and ${files === 1 ? "was" : "were"} left as ${files === 1 ? "it is" : "they are"}:`),
      refused: (files: number) => y(`\n✖ ${files} dosya güvenle çevrilemediği için olduğu gibi bırakıldı:`, `\n✖ ${plural(files, "file")} could not be translated safely and ${files === 1 ? "was" : "were"} left as ${files === 1 ? "it is" : "they are"}:`),
      reason: { meaning: y("çeviri anlamı değiştirecekti", "the translation would change the meaning"), encoding: y("dosya UTF-8 değil", "the file is not UTF-8"),
        changed: y("dosya çeviri sırasında değişti; komutu yeniden çalıştır", "the file changed meanwhile; run the command again"), write: y("dosyaya yazılamadı", "the file could not be written") },
      sealed: (files: number) => y(`🔒 ${files} mühürlü dosya (arşiv ya da sonra) çevrilmedi.`, `🔒 ${plural(files, "sealed file")} (archive or later) left as written.`),
      git: y("ℹ Bu klasör bir git deposundadır: çevrilen her dosya git'te değişmiş görünür.", "ℹ This folder is in a git repository: every translated file shows up as changed."),
    },
    help: (mcpTools: readonly string[]) => helpText(lang, mcpTools),
  };
}
export type CommandTexts = ReturnType<typeof commandTexts>;

const LOOP_VERDICT_EN: Readonly<Record<string, string>> = { devam: "go on", durunca: "stop condition met", turLimiti: "round limit", "ilerlemesiz-döngü": "no progress" };

// ── OMURGA / BACKBONE ───────────────────────────────────────────────────────

/** `omurga` komutunun durakları; durum sözcükleri okuyanın dilindedir. / The stops of the `backbone` command. */
export function backboneTexts(lang: Lang) {
  const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
  const ids = (...list: string[]): string => list.map((id) => diagnosticName(id, lang)).join(" · ");
  return {
    heading: (folder: string) => y(`🧭 AKIŞ OMURGASI — ${folder} (harita: is/plan/akis_omurgasi.sar · her durağın bekçileri motora İŞLİ)\n`, `🧭 BACKBONE — ${folder} (where the project stands, and which checks guard each stop)\n`),
    plan: y("  EVRE 1 · PLAN ──────────────────────────────────────────────", "  PHASE 1 · PLAN ─────────────────────────────────────────────"),
    code: y("  EVRE 2 · KOD ───────────────────────────────────────────────", "  PHASE 2 · CODE ─────────────────────────────────────────────"),
    birth: { name: y("🌱 DOĞUŞ", "🌱 BIRTH"), done: y("kimlik+teknoloji ilanlı", "identity and technology declared"), partial: y("anadizin var, Teknoloji/Takım eksik", "root file present, technology or team missing"), none: y("anadizin yok", "no root file"),
      guard: `${y("ana-yok", "no root file")} · ` + ids("rafsız-anadizin", "anadizin-plan-karışması", "doğuş-sırası", "teknolojisiz-yüzey") },
    law: { name: y("⚖️ YASA+MEKANİZMA", "⚖️ LAW AND MECHANISM"), done: y("yasa/mekanizma ilanlı", "law or mechanism declared"), none: y("yasa henüz yok", "no law yet"),
      guard: `${ids("kural-ihlali", "kural-çatışması", "ebedi-ihlal")} · ${y("kapsam", "scope")}` },
    frame: { name: y("🧱 İSKELET/DİKEY-DİLİM", "🧱 FRAME / VERTICAL SLICE"), done: y("tam-zincir plan var", "the plan is a full chain"), none: y("plan iskeleti eksik", "the frame of the plan is incomplete"),
      guard: `${ids("silo-blok", "kavuşumsuz-dilim", "fazsız-blok", "katmansız-adım")} · ${y("DAG · ray", "dependency order · rail")}` },
    cone: { name: y("🎯 KONİ+KAVUŞUM", "🎯 CONE AND MEETING POINTS"), done: (full: number, all: number) => y(`${full}/${all} Adım koni-dolu`, `${full} of ${plural(all, "step")} with their full context`), none: y("Adım yok", "no steps"),
      guard: `${ids("konisiz-adım", "öksüz-düğme", "kavuşumsuz-ekran", "yetim-meyve")} · ${y("çalışma-anı-konisi üretir ✓", "builds the briefing of a step ✓")}` },
    maturity: { name: y("🔒 OLGUNLUK KAPISI", "🔒 MATURITY GATE"), state: y("İNSAN ONAYI — makine karışmaz", "HUMAN APPROVAL — the machine stays out"),
      guard: y("olgunluk-onayı HATIRLATICI ✓ (B2=A · geçiş anında ateşler, kesmez)", "a reminder at the moment of the change; it does not block ✓") },
    build: { name: y("⌨️ KODLA→ÇALIŞTIR→DÜZELT", "⌨️ CODE → RUN → FIX"), some: (n: number) => y(`${n} Adım kodlanıyor/kodlandı`, `${plural(n, "step")} in progress or done`), none: y("kodlama başlamadı", "coding has not started"),
      guard: y("ŞEF: üretici≠denetçi · kabulGate · AŞ-0..10 (hedef #13)", "the producer is never the auditor · acceptance gate · stages 0 to 10") },
    status: { name: y("✅ DURUM", "✅ STATUS"), guard: lang === "en" ? `${ids("açık-adım", "durum-tutarsızlığı", "gayrimeşru-geçiş")} · deadlines of the phases` : "açık-adım (MOTOR-SUSMAZ) · durum-tutarsızlığı · gayrimeşru-geçiş · faz-vade" },
    notBorn: y("\n⬜ Henüz doğuş yok — `sarmal başla proje` ile başla (DOĞUŞ durağı).", "\n⬜ There is no project here yet — begin with `sarmal start project`."),
    finished: y("\n🟢 Tüm Adımlar tamamlandı — yolculuk bitti, motor susar (TAM-yeşil).", "\n🟢 All steps are done — nothing is left to do."),
    focus: (stop: string) => y(`\n👉 Şu an odak: ${stop} — bir sonraki geçilecek durak.`, `\n👉 Focus now: ${stop} — the next stop to pass.`),
    mature: y("\n🔒 Plan olgun görünüyor — OLGUNLUK KAPISI: insan onayıyla EVRE-2'ye geç.", "\n🔒 The plan looks mature — MATURITY GATE: a human approves the change to phase 2."),
  };
}

// ── YARDIM / HELP ───────────────────────────────────────────────────────────

type HelpRow = readonly [string, string];

/** Komut listesi. Türkçe sütun bugünkü hizasını korur; İngilizce sütun kendini hizalar. / The list of commands. The English column aligns itself. */
function helpText(lang: Lang, mcpTools: readonly string[]): string {
  const group = (heading: string, rows: readonly string[]): string => `${heading}\n${rows.map((r) => `  ${r}`).join("\n")}`;
  if (lang === "tr") return [
    "🌀 SARMAL — komut satırı arayüzü. Kullanım: sarmal <komut> [argümanlar]",
    "",
    group("🌱 DOĞUŞ VE ŞABLON", [
      "başla [tür]                                Kanonik şablon kütüphanesini listeler; tür verilirse o şablonun tam metnini basar.",
      "doğuş <hedef> [--tur proje|calisma-alani|sirket] Boş bir dizinde yeni proje, çalışma alanı ya da şirket binası doğurur; tür verilmezse sorar. Ek: --ad <ad> --proje <ilk-proje-adı> --ofisler <a,b> --logo <dosya.svg> --zemin <a,b> --ofis-klasoru <ad> --numarali.",
    ]),
    "",
    group("🌳 TEKİL DOSYA YÜZLERİ (Prizma — kaynak asla değişmez)", [
      "<dosya.sar> [--iskelet <hedef>]             Dosyayı ayrıştırır, ağacını ve drift tanılarını basar; --iskelet ile klasör/dosya iskeleti üretir.",
      "belge <dosya.sar> [--yaz <hedef.md>]        İnsan-okur Markdown yüzünü üretir.",
      "yansıt <dosya.sar> --json|--yaml|--xml|--md Makine/config/ajan/insan yüzünü üretir (JSON · YAML · XML · okunur MD).",
      "agac <dosya.sar> [--kod] [--kok K] [...]    Klasör-ağacı çizimini basar (├──/└──).",
      "tema-md <dosya> [--dışa]                    DESIGN.md standardı ile Sarmal Tema kaynağı arasında dönüştürür.",
    ]),
    "",
    group("🚦 PROJE GENELİ DENETİM", [
      "denetle <dizin> [--ana S] [--tam-liste]     Proje dizinini uçtan uca denetler: yapı, kural, DAG ve dayanak tanılarını tek raporda toplar (Kapı 2).",
      "kilitle <dizin>                             Dizindeki EBEDİ kuralları mühürler; mühür sonrası her dokunuş ebedi-ihlal hatası doğurur.",
      "yonerge-ikizi [kök] [--sahnelenmiş]         CLAUDE.md ile AGENTS.md yönerge ikizlerinin bayt özdeşliğini denetler.",
      "kok-yuzeyi [kök]                            Çalışma alanı kökündeki yüzey dosyalarının kod atıflarını denetler.",
      "bolge <kök> --yol <dosya> [--ajan <ad>]     Bir yazımın bölge hükmünü basar: kart, kural ve kitaplık zincirinden okur; hiçbir yazımı durdurmaz.",
    ]),
    "",
    group("🧭 YAPI VE BAĞIMLILIK SORGULARI", [
      "graf [dizin] [--kok K]                      Kanonik graf yüzünü (düğüm + kenar + karne) JSON olarak basar.",
      "gezin <KOD> [dizin]                         Bir kodun tanımını ve tüm atıflarını dosya:satır:sütun olarak listeler.",
      "etki <KOD> [dizin]                          Bir düğüme dokunulursa hangi Adımların etkileneceğini topolojik sırada gösterir.",
      "sira <dizin>                                Bağımlılık zincirinden türetilen topolojik yürütme sırasını listeler.",
      "ray <dizin>                                 Bloklardan otomatik türetilen ray sırasını (Blok→ray) gösterir.",
      "sonraki <dizin>                             Şu anda koşulabilir Adımları listeler (ŞEF'in girdisi).",
      "omurga <dizin>                              Projenin akış omurgasında hangi durakta olduğunu canlı gösterir.",
    ]),
    "",
    group("🎯 ŞEF VE ORKESTRASYON", [
      "sef <ADIM-KOD> [dizin]                      Bir Adımın konisinden bağlam-montajlı prompt ve token raporu üretir (dosya yazmaz).",
      "sef-dogrula <SÖZLEŞME-KOD> <çıktı.json>     Etmen çıktısını bir sözleşmeye vurar.",
      "sef-dongu <ADIM-KOD> [dizin] [bayraklar]    İzole üret→denetle→yama döngüsünü koşturur.",
      "sef-akis <ADIM1> <ADIM2> ... [dizin]        Çok adımlı ŞEF zincirini, kararı bir sonrakine devrederek koşturur.",
      "sef-paralel <ADIM1> <ADIM2> ... [dizin]     Bağımsız Adımları DAG'dan türetilen paralel kümelerde eşzamanlı koşturur.",
      "sef-arac-kanit [dizin] --gercek             Gerçek NVIDIA modeliyle canlı tool-round kanıtı üretir (token harcar).",
      "dongu-kos <DNG-KOD> [dizin] [--izle]        Bir Döngü tanımını el/koşul ya da olay/zaman kipinde koşturur.",
      "rbac [dizin]                                Etmen kadrosunu yetki kurallarına vurur.",
      "gateway [dizin]                             Etmenlerin mcpİzinleri beyanlarını denetler.",
      "lig <plan.sar> [--karar K] [--modeller ...] Planı çalgıcı-ligi modellerine sunar, uzlaşı sentezi döner.",
    ]),
    "",
    group("🛠️ ÜRETİM VE BAKIM", [
      "cevir-proje <dizin> --lang en|tr            Projenin .sar dosyalarını öteki dilin sözcükleriyle yazar. Ek: --plain (boşluklara dokunmaz) --dry-run (yalnız gösterir).",
      "icindekiler <dosya.md>                      Bir Markdown dosyasının ### başlıklarından içindekiler bloğu üretir.",
    ]),
    "",
    group("🌀 YALNIZ SARMAL'IN KENDİ DEPOSUNDA", [
      "belge-yuzleri-uret [dizin]                  Kalıcı yüzlerin (README, indeks) işaretli üretim bölgelerini kanondan tazeler.",
      "kanon-tutarlilik-uret [dizin]                Kanon sekizlisinden örnek, tanı eşlemesi ve kaynak mührü üretir.",
      "taksonomi-uret [dizin]                      kayit.json şemasından kayit.md makine-envanterini üretir.",
    ]),
    "",
    group("📖 BİLGİ", [
      "ogret [konu]                                Kanondan üretilen karşılama kartını basar.",
      "karne [dizin]                                Etmen karne raporunu (onaylı skala + kadro) basar.",
      "cevir <kelime>                               Bir kelimeyi i18n, stack ve terim sözlüklerinde arar.",
    ]),
    "",
    `MCP-YALNIZ ARAÇLAR — komut satırı karşılığı yoktur, yalnız Sarmal MCP sunucusundan çağrılır: ${mcpTools.join(" · ")}`,
    "",
    "Çıkış kodu sözleşmesi: 0 temiz/yalnız-uyarı · 1 kullanım hatası · 2 söz dizim hatası · 4 drift (hata).",
  ].join("\n");

  const groups: ReadonlyArray<readonly [string, readonly HelpRow[]]> = [
    ["🌱 START A PROJECT", [
      ["new <target> [--kind project|workspace|company]", "Creates a new project, a workspace or a company building in an empty folder; asks when no kind is given. Also: --name <name> --project <first-project> --offices <a,b> --logo <file.svg> --ground <a,b> --office-folder <name> --numbered --lang en|tr."],
      ["start [kind]", "Lists the templates; with a kind it prints that template in full."],
    ]],
    ["🌳 ONE FILE (the source is never changed)", [
      ["<file.sar> [--skeleton <target>]", "Shows the tree of a file and its findings; --skeleton creates the declared folders and files."],
      ["document <file.sar> [--write <target.md>]", "Prints the file as Markdown for people."],
      ["render <file.sar> --json|--yaml|--xml|--md", "Prints the file for a machine, a configuration, an agent or a person."],
      ["tree <file.sar> [--id] [--root ID] [...]", "Draws the folder tree (├──/└──)."],
      ["theme-md <file> [--export]", "Converts between a DESIGN.md file and a Sarmal theme."],
    ]],
    ["🚦 THE WHOLE PROJECT", [
      ["check <folder> [--main S] [--full-list]", "Checks the project from end to end: structure, rules, dependencies and references in one report."],
      ["lock <folder>", "Seals the immutable rules; every later change to one of them is an error."],
      ["instruction-twins [root] [--staged]", "Checks that CLAUDE.md and AGENTS.md are the same, byte for byte."],
      ["root-surface [root]", "Checks the ids mentioned in the files at the root of the workspace."],
      ["zone <root> --path <file> [--agent <name>]", "Prints the zone verdict on one write, read from the chain of card, rule and library; it stops nothing."],
    ]],
    ["🧭 STRUCTURE AND DEPENDENCIES", [
      ["graph [folder] [--root ID]", "Prints the graph (nodes, edges, scorecard) as JSON."],
      ["find <ID> [folder]", "Shows where an id is defined and every place that refers to it."],
      ["impact <ID> [folder]", "Shows which steps are affected when you change a node."],
      ["order [folder]", "Lists the steps in the order their dependencies demand."],
      ["rail [folder]", "Lists the blocks in dependency order with their state."],
      ["next [folder]", "Lists the steps that can be done now."],
      ["backbone [folder]", "Shows how far the project has come, from plan to code."],
    ]],
    ["🎯 AGENTS", [
      ["brief <STEP-ID> [folder]", "Prints the briefing of a step for an agent and its size in tokens; writes no file."],
      ["verify-output <CONTRACT-ID> <output.json>", "Checks the output of an agent against a contract."],
      ["run-step <STEP-ID> [folder] [flags]", "Runs the loop produce → audit → patch for one step."],
      ["run-chain <STEP1> <STEP2> ... [folder]", "Runs several steps one after another and hands each decision on."],
      ["run-parallel <STEP1> <STEP2> ... [folder]", "Runs independent steps at the same time."],
      ["tool-proof [folder] --real", "Live proof of a tool call with a real NVIDIA model (spends tokens)."],
      ["run-loop <LOOP-ID> [folder] [--watch]", "Runs a declared loop once, on a condition, on a change or on a timer."],
      ["rbac [folder]", "Checks the agents against the access rules."],
      ["gateway [folder]", "Checks which tools the agents declare."],
      ["league <plan.sar> [--decision D] [...]", "Shows the plan to several models and sums up their opinions. Also: --models a,b,c."],
    ]],
    ["🛠️ TRANSLATE AND WRITE", [
      ["translate <folder> --lang en|tr", "Writes the .sar files of a project with the words of the other language. Also: --plain (leaves every space alone) --dry-run (only shows what would happen)."],
      ["contents <file.md>", "Writes a table of contents from the ### headings of a Markdown file."],
    ]],
    ["🌀 ONLY IN THE REPOSITORY OF SARMAL ITSELF", [
      ["generate-pages [folder]", "Refreshes the generated parts of README and index pages."],
      ["generate-canon-report [folder]", "Writes the consistency report of the canon."],
      ["generate-taxonomy [folder]", "Writes kayit.md from kayit.json."],
    ]],
    ["📖 KNOWLEDGE", [
      ["teach [topic]", "Prints the welcome card, or the card of a topic."],
      ["scorecard [folder]", "Prints the scorecard of the agents."],
      ["word <word>", "Looks a word up in the dictionaries of the language, of the stacks and of design terms."],
    ]],
  ];
  const width = Math.max(...groups.flatMap(([, rows]) => rows.map(([c]) => c.length))) + 2;
  return [
    "🌀 SARMAL — command line. Usage: sarmal <command> [arguments]",
    "",
    ...groups.flatMap(([heading, rows]) => [group(heading, rows.map(([c, text]) => c.padEnd(width) + text)), ""]),
    "The Turkish names of the commands work as well. --lang en|tr chooses the language of an answer.",
    "",
    `ONLY IN THE MCP SERVER — these tools have no command: ${mcpTools.join(" · ")}`,
    "",
    "Exit codes: 0 clean or only warnings · 1 wrong usage · 2 syntax error · 4 drift (error).",
  ].join("\n");
}
