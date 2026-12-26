// ═══════════════════════════════════════════════════════════════════════════
// message-names.ts — iletideki adlar dosyanın dilinde / names in a message follow the file
//
//   Cümle OKUYANIN dilindedir, adlar DOSYANIN: İngilizce bir dosyayı anlatan ileti
//   `Adım` ve `durum: beklemede` demez, `Step` ve `status: pending` der. İleti
//   kataloğu asıl Türkçe adlarla yazılır; bu dosya, tanı bir dosyaya bağlanırken
//   adları o dosyanın diline çevirir. Türkçe dosyada hiçbir şey değişmez.
//   The sentence is in the READER's language, the names in the FILE's. The catalogue
//   is written with the canonical Turkish names; here they get the file's language
//   when a finding is attached to its file. For a Turkish file nothing changes.
//
//   Neye dokunulmaz: tırnak içindeki içerik, yollar, düğüm kodları ve `own`
//   listesindeki metinler (kullanıcının kendi sözleri).
//   Not touched: quoted content, paths, node codes and the texts in `own`, which
//   are the user's own words.
//
//   Tanı kimliği ad değildir, OKUYANI izler: `[kırık-referans]` ↔ `[broken-reference]`.
//   A diagnostic id is not a name of the file; it follows the reader.
// ═══════════════════════════════════════════════════════════════════════════

import { isTurkishSuffix, withTurkishSuffix } from "./turkish-suffix.ts";
import { VOCABULARY_DATA as DATA } from "./vocabulary-data.ts";
import { canonicalOf, KEYWORDS, valueTable, wordFor, wordTable, type Lang } from "./vocabulary.ts";

// ── tanı kimliği / diagnostic ids ───────────────────────────────────────────

/** Kimliğin okuyana gösterilen yazımı. / The id as the reader sees it. */
export function diagnosticName(id: string, reader: Lang): string { return wordFor(id, "diagnostic", reader); }

/** İki dilin herhangi birinde yazılmış kimliğin asıl adı; bilinmiyorsa tanımsız. / The canonical id for a spelling in either language. */
export function canonicalDiagnostic(id: string): string | undefined { return canonicalOf(id, "diagnostic"); }

// ── adlar / names ───────────────────────────────────────────────────────────

/** Aynı yazımla sıradan İngilizce sözcük olan Türkçe adlar; İngilizce düzyazıda ad sayılmaz. / Turkish names that are ordinary English words. */
const ENGLISH_WORDS = new Set(["not", "ad", "red", "park", "el", "temel", "evidence"]);

/** Türkçe cümlenin başında da yalnız Sarmal'ın tipini anlatan adlar. / Types that mean the Sarmal type even as the first word of a Turkish sentence. */
const PLAIN_TYPES = new Set(["Adım", "Blok", "Katman", "AltKatman", "Faz", "Proje", "Takım", "Teknoloji", "Meyve", "Hatırlatıcı", "Kitaplık", "Raf", "Profil", "Etmen"]);

/** Türkçe düzyazıda iki nokta alan sıradan sözcükler; alan adı sayılmaz. / Ordinary Turkish words before a colon, not field names. */
const TURKISH_WORDS = new Set(["örnek", "not", "neden", "sonuç", "ne", "değer", "değerler"]);

/** Rolü bilinmeyen tek sözcüğün karşılığı; önce gelen çizelge kazanır. / A word without a known role: the first table wins. */
const ANY = new Map<string, string>();
const VALUE_ORDER = ["durum", "düzey", "görünürlük", "terfi", ...Object.keys(DATA.values)];
for (const table of [DATA.types, DATA.fields, DATA.keywords, ...VALUE_ORDER.map((field) => DATA.values[field]), ...Object.values(DATA.mapKeys), DATA.contractWords, DATA.dateWords]) {
  for (const [tr, en] of Object.entries(table ?? {})) if (!ANY.has(tr)) ANY.set(tr, en);
}
// `mcpİzinleri` kipleri; kapı iki yazımı da tanır (gateway.ts). / Modes of `mcpPermissions`; the gateway knows both spellings.
for (const [tr, en] of [["oku", "read"], ["yaz", "write"]] as const) ANY.set(tr, en);
const PATHS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?<![\p{L}\p{N}_-])is\/plan\/faz\//gu, "work/plan/phase/"], [/(?<![\p{L}\p{N}_/-])is\/plan\//gu, "work/plan/"], [/(?<![\p{L}\p{N}_/-])is\/(?!\p{L})/gu, "work/"],
  [/(?<![\p{L}\p{N}_/-])faz\//gu, "phase/"], [/_anadizin\.sar/gu, "_main.sar"],
];
const SEALS = new RegExp(`@(${Object.keys(DATA.fileSeals).join("|")})@`, "gu");
const HEADINGS = new RegExp(`(?<=## )(${Object.keys(DATA.headings).join("|")})(?!\\p{L})`, "gu");
/** `"<kod>" (beklemede)`: kodun yanındaki durum. / The status next to a code. */
const STATE_IN_BRACKETS = new RegExp(`(?<=\\()(?:${Object.keys(DATA.values["durum"]!).join("|")})(?=\\))`, "gu");
const STOP = Object.entries(DATA.stopConditions).filter(([tr]) => tr.includes("."));

/** Kataloğun örnek kodlarında tipin kısaltması; kullanıcının koduna dokunulmaz. / Type prefixes of the EXAMPLE codes of the catalogue; codes of the user stay. */
const PREFIXES: Readonly<Record<string, string>> = {
  ADM: "STP", KAT: "LYR", ALT: "SUB", FAZ: "PHS", TEK: "TEC", TAKIM: "TEAM", KRL: "RUL", MYV: "FRT", HTR: "REM", KTP: "LIB", RAF: "SHF",
  CAL: "WSP", KMK: "IDR", KMS: "IDP", TEM: "THM", SZL: "CTR", KOD: "COD", MEK: "MCH", ETM: "AGT", BLK: "BLK", PRJ: "PRJ",
};
const EXAMPLE_CODE = new RegExp(`(?<![\\p{L}\\p{N}-])(${Object.keys(PREFIXES).join("|")})-(?=(?:EXAMPLE|ORNEK|X|Y|MAIN|ANA|OWN|KENDI|FIRST|ILK|NEXT|ARDIL|ONCUL|RELATED|ILGILI|SOURCE|KAYNAK|` +
  "FRONTEND|ONYUZ|SHARED|ORTAK|BOUNDARY|SINIR|CODING|KODLAMA|CHEF|SEF|OFFICE|OFIS|WORK|IS|PLAN|FLUTTER|GOOGLE)(?![\\p{L}\\p{N}-])|[…<])", "gu");

/** Sözcük: harf, rakam, alt çizgi; tireyle bağlı parçalarla. / A word with its hyphenated parts. */
const WORD = "[\\p{L}_][\\p{L}\\p{N}_]*(?:-[\\p{L}\\p{N}_]+)*";
/** Çevrilen adın önündeki işaret; tanımlık seçilince düşer. / Marks a translated name until its article is chosen. */
const MARK = "\uE002";

/** Bir dosyanın adı mı, yoksa kullanıcının sözü mü? Kod ve ad dizisi addır. / A list of names and codes, or words of the user? */
function isNames(text: string): boolean {
  return text.split(/[\s·,;()[\]|+"'→]+/u).every((part) => part === "" || ANY.has(part) || /^[\p{Lu}\p{N}…][\p{Lu}\p{N}_.:…-]*$/u.test(part) || /^[\d.:]+$/u.test(part) || /^@\p{Lu}+@_?$/u.test(part));
}

const KNOWN = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...ANY.keys()].sort((a, b) => b.length - a.length).join("|")}|KOD|CODE|## )|@|/|anadizin`, "u");

/**
 * İleti bağlamındaki kullanıcı sözleri: içinde dilin bir adı geçen, kendisi ad olmayan değerler.
 * The user's words in the context of a message: values that contain a name of the language but are not names.
 */
export function ownWords(context: Readonly<Record<string, unknown>>): string[] {
  const own = new Set<string>();
  for (const value of Object.values(context).flat()) {
    // Kullanıcının kodu bir örnek koda benzeyebilir (`KTP-IS`). / A code of the user may look like an example code.
    if (typeof value === "string" && (value.search(EXAMPLE_CODE) >= 0 || KNOWN.test(value) && !isNames(value))) own.add(value);
  }
  return [...own];
}

/** İletide sayılan adların ayracı. / What stands between the names of a list. */
const LIST = " · ";

/**
 * Alanı bilinen değerlerin ve eksik alanların listesi, asıl ve İngilizce yazımıyla.
 * The values of a known field and the missing fields of a node, canonical and English.
 */
export function listedNames(context: Readonly<Record<string, unknown>>): (readonly [string, string])[] {
  const pairs: (readonly [string, string])[] = [], { alan, izinli, eksikler, aileler, secenekler, written } = context;
  const add = (list: unknown, english: (name: string) => string | undefined): void => {
    if (!Array.isArray(list) || !list.length) return;
    const names = list.map(String);
    pairs.push([names.join(LIST), names.map((name) => english(name) ?? name).join(LIST)]);
  };
  if (typeof alan === "string") add(izinli, (name) => valueTable(alan)?.toEn.get(name));
  // `ne | ad`: ikisinden biri yeter. / Either of the two is enough.
  const field = (names: string): string | undefined => {
    const parts = names.split(" | ").map((name) => wordTable("field")!.toEn.get(name));
    return parts.every((name) => name !== undefined) ? parts.join(" | ") : undefined;
  };
  add(aileler, (name) => valueTable("aile")!.toEn.get(name));
  // `durunca · turLimiti`: her öge bir ya da birkaç alandır. / Every item is one or more fields.
  if (typeof secenekler === "string") pairs.push([secenekler, secenekler.replace(/\p{L}+/gu, (name) => wordTable("field")!.toEn.get(name) ?? name)]);
  if (typeof written === "string") pairs.push([`"${written}"`, `"${written}"`]);
  // Eksik alanlardan sonra belge borcu gelebilir; o cümledir, ad değildir. / A missing document may follow the fields; it is prose, not a name.
  if (Array.isArray(eksikler)) {
    const end = eksikler.findIndex((name) => field(String(name)) === undefined);
    add(end < 0 ? eksikler : eksikler.slice(0, end), field);
  }
  return pairs;
}

/**
 * İletideki asıl Türkçe adları dosyanın diline çevirir. `sentence` cümlenin, `file` dosyanın dilidir.
 * Turns the canonical names of a message into the language of the file.
 */
export function nameAsInFile(text: string, sentence: Lang, file: Lang, own: readonly string[] = [], listed: ReadonlyArray<readonly [string, string]> = []): string {
  if (file === "tr" || text === "") return text;
  const kept: string[] = [];
  const keep = (part: string): string => `\uE000${kept.push(part) - 1}\uE001`;
  let body = text;
  for (const words of [...own].sort((a, b) => b.length - a.length)) body = body.split(words).join(keep(words));
  // Liste iki noktadan sonra gelir ve noktayla biter. / A list follows a colon and ends with a full stop.
  // Tırnaktaki söz dosyada yazdığı gibi kalır. / A quoted word stays as it is written in the file.
  for (const [names, english] of listed) body = names.startsWith('"') ? body.replaceAll(names, keep(english)) : body.split(new RegExp(`(?<=: )${names.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=\\.| · )`, "u")).join(keep(english));
  for (const [from, to] of PATHS) body = body.replace(from, to);
  // Dosyanın adında Türkçe mühür yazıyorsa ileti de onu söyler. / When the file name carries the Turkish seal, the message says so.
  if (!own.some((words) => words.search(SEALS) >= 0)) body = body.replace(SEALS, (_all, seal: string) => `@${DATA.fileSeals[seal as keyof typeof DATA.fileSeals]}@`);
  body = body.replace(HEADINGS, (heading: string) => (DATA.headings as Record<string, string>)[heading]!);
  for (const [tr, en] of STOP) body = body.replaceAll(tr, en);
  body = body.replace(EXAMPLE_CODE, (_all, prefix: string) => `${PREFIXES[prefix]}-`)
    .replace(sentence === "en" ? /(?<![\p{L}\p{N}-])(?:KOD|CODE)(?![\p{L}\p{N}-])/gu : /(?<=[<[])KOD(?=[>\]])/gu, `${MARK}ID`)
    .replace(STATE_IN_BRACKETS, (state: string) => DATA.values["durum"]![state]!).replace(/(?<![\p{L}\p{N}-])CODEs(?!\p{L})/gu, "IDs");
  // Kod aralığı ve « » kaynaktır, kalanı düzyazı. / Code spans and « » are source, the rest is prose.
  body = body.split(/(```[\s\S]*?```|`[^`]*`|«[^»]*»)/u).map((part, i) => (i % 2 ? inSource(part, sentence) : inProse(sentence === "tr" ? inTurkish(part, keep) : part, sentence))).join("");
  if (sentence === "en") body = body.replace(new RegExp(`(?<![\\p{L}'])([Aa])n?(\\s+[\`"'“«]?)${MARK}(?=(.))`, "gu"), (_all, a: string, gap: string, next: string) => `${a}${/[aeiou]/iu.test(next) ? "n" : ""}${gap}`);
  return body.replaceAll(MARK, "").replace(/\uE000(\d+)\uE001/gu, (_all, i: string) => kept[Number(i)]!);
}

// ── Türkçe cümle, İngilizce dosya / a Turkish sentence about an English file ─
//   Türkçe düzyazıda alan ve değer adı sıradan sözcüktür; ad olduğunu ancak yanı söyler: kesme, tırnak, eğik çizgi, `·`.
//   In Turkish prose a field or value is an ordinary word; only its surroundings tell that it is a name.

type Table = Readonly<Record<string, string>>;
const NAME = "\\p{L}+", STATES = DATA.values["durum"]!;
const FIELD_OR_STATE: Table = { ...DATA.fields, beklemede: STATES["beklemede"]!, geliştirmede: STATES["geliştirmede"]!, tamamlandı: STATES["tamamlandı"]!, doğrulanmamış: STATES["doğrulanmamış"]!, bloklu: STATES["bloklu"]! };
/** Bir listenin bütün adları tek çizelgeden gelir. / All names of a list come from one table. */
const LISTS: readonly Table[] = [STATES, DATA.fields, ...Object.values(DATA.values), ...Object.values(DATA.mapKeys), DATA.keywords];
const TYPE_OR_FIELD: Table = { ...DATA.fields, ...DATA.types };
const together = (words: readonly string[], tables: readonly Table[]): readonly string[] | undefined => {
  const table = tables.find((one) => words.every((word) => word in one));
  return table && words.map((word) => table[word]!);
};
const IN_TURKISH: ReadonlyArray<readonly [RegExp, (match: string, ...parts: string[]) => string]> = [
  [/durum\(KOD\) == tamamlandı/gu, () => `${DATA.fields["durum"]}(ID) == ${STATES["tamamlandı"]}`],
  [/(?<!\p{L})Tip(?= (?:[^\s()]+\(|"))/gu, () => DATA.keywords["Tip"]],
  [new RegExp(`(?<=^|[.] )(${NAME})(?= için bu alanlar)`, "gu"), (type) => (DATA.types as Table)[type] ?? type],
  [new RegExp(`(?<=örn\\. )(${NAME})(?=\\))`, "gu"), (type) => (DATA.types as Table)[type] ?? type],
  [/(?<=katman \()(yapısal|eşik|niyet)(?=\))|(?<=katmanı )niyet(?= yap)/gu, (layer) => DATA.values["katman"]![layer]!],
  [new RegExp(`(?<=" \\()(${Object.keys(DATA.values["aile"]!).join("|")})(?=\\))`, "gu"), (family) => DATA.values["aile"]![family]!],
  [/ADIM-KOD(?!\p{L})/gu, () => "STEP-ID"],
  [/\(genel\)/gu, () => `(${DATA.values["kapsam"]!["genel"]})`],
  // `beklemede · geliştirmede`, `sınır/görev`
  [new RegExp(`(?<![\\p{L}\\d"'+-]|· ?#?)${NAME}(?:( ?· ?)${NAME})+(?![\\p{L}"'+-]| ?·)`, "gu"), (list) => together(list.split(/ ?· ?/u), LISTS)?.join(/ ?· ?/u.exec(list)![0]) ?? list],
  [new RegExp(`(?<![\\p{L}\\d/.'"-])${NAME}(?:/${NAME})+(?=(?:'| alan| yok))`, "gu"), (list) => together(list.split("/"), [TYPE_OR_FIELD])?.join("/") ?? list],
  // `'bağımlı'dır`, `geliştirmede'ye`, `tamamlandı yap`
  [new RegExp(`(?<![\\p{L}\\d'])'(${NAME})'(\\p{Ll}{1,5})(?!\\p{L})`, "gu"), (all, name, ending) => (name! in FIELD_OR_STATE ? `'${withTurkishSuffix(FIELD_OR_STATE[name!]!, ending!, name!)}` : all)],
  [new RegExp(`(?<![\\p{L}\\d'-])(${NAME})'(\\p{Ll}{1,5})(?!\\p{L})`, "gu"), (all, name, ending) => (name! in FIELD_OR_STATE && isTurkishSuffix(ending!) ? withTurkishSuffix(FIELD_OR_STATE[name!]!, ending!, name!) : all)],
  [new RegExp(`(?<![\\p{L}\\d'-])(${NAME})(?= (?:kenarı|alanı))`, "gu"), (name) => DATA.fields[name as keyof typeof DATA.fields] ?? name],
  [/(?<![\p{L}'-])(beklemede|geliştirmede|tamamlandı|doğrulanmamış|bloklu|kararlaştı)(?= (?:yap|yaz|etiketi))/gu, (state) => STATES[state]!],
];

/** Türkçe cümlede yanından belli olan adlar; çevrilen parça bir daha okunmaz. / Names that the surroundings give away; a translated part is not read again. */
function inTurkish(prose: string, keep: (part: string) => string): string {
  return IN_TURKISH.reduce((text, [pattern, english]) => text.replace(pattern, (match: string, ...parts: unknown[]) => {
    const name = english(match, ...parts.filter((part): part is string => typeof part === "string"));
    return name === match ? match : keep(name);
  }), prose);
}

/** Kod aralığındaki söz dizimi: rolü yazımından bellidir. / Source text: the spelling tells the role of a word. */
function inSource(code: string, sentence: Lang): string {
  let field = "", depth = 0, fieldDepth = 0;
  return code.replace(new RegExp(`"[^"]*"|\\S*/\\S*|<[^<>]*>|\\.[\\p{L}]+|@?${WORD}|[(){}\\[\\],;]`, "gu"), (part: string, at: number) => {
    if (/^[([{]$/u.test(part)) { depth++; return part; }
    if (/^[)\]}]$/u.test(part)) { depth--; if (depth < fieldDepth) field = ""; return part; }
    if (part === "," || part === ";") { if (depth <= fieldDepth) field = ""; return part; }
    const after = code.slice(at + part.length);
    if (part.startsWith('"')) return field && isContract(part) ? `"${part.slice(1, -1).split(" · ").map((word) => (DATA.contractWords as Record<string, string>)[word] ?? word).join(" · ")}"` : part;
    if (part.startsWith(".")) return `.${ANY.get(part.slice(1)) ?? part.slice(1)}`;
    if (part.startsWith("<")) return part.startsWith("<!") ? part : words(part, sentence);   // yer tutucu düzyazıdır / a placeholder is prose
    if (part.includes("/") && !/^(?:[\p{Ll}\p{Lu}:]+\/)+[\p{L}:]+$/u.test(part)) return part;
    if (part.includes("/")) return part.split("/").map((word) => named(word.replace(/:$/u, ""), sentence) + (word.endsWith(":") ? ":" : "")).join("/");
    if (part.startsWith("@")) return part === "@mühür" ? `@${wordFor("mühür", "keyword", "en")}` : part;
    if (/^\s*:(?!:)/u.test(after)) {
      const key = field && wordTable("mapKey", field)?.toEn.get(part) || anyMapKey(part, field);
      const known = key ?? wordTable("field")!.toEn.get(part);
      if (!(field && depth > fieldDepth && key)) { field = part; fieldDepth = depth; }
      return known === undefined || known === part ? part : MARK + known;
    }
    if (/^\s*\(/u.test(after)) return named(part, sentence, DATA.types);
    if (field) {
      const value = valueTable(field)?.toEn.get(part) ?? (field === "tanı" || field === "anlatır" ? diagnosticName(part, "en") : undefined) ?? KEYWORDS.toEn.get(part);
      if (value !== undefined) return value === part ? part : MARK + value;
    }
    if (/^\s*\.\p{L}/u.test(after)) return named(part, sentence, Object.fromEntries(wordTable("root")!.toEn));
    return named(part, sentence);
  });
}
const isContract = (quoted: string): boolean => quoted.slice(1, -1).split(" · ").every((word) => word in DATA.contractWords);
const anyMapKey = (word: string, field: string): string | undefined =>
  field === "" || wordTable("field")!.toEn.has(word) ? undefined : Object.values(DATA.mapKeys).map((table) => table[word]).find((en) => en !== undefined);

function named(word: string, sentence: Lang, table?: Readonly<Record<string, string>>): string {
  const name = table?.[word] ?? ANY.get(word) ?? (sentence === "en" && word.includes("-") ? wordTable("diagnostic")!.toEn.get(word) : undefined);
  return name === undefined || name === word ? word : MARK + name;
}

function inProse(prose: string, sentence: Lang): string {
  // Tırnaktaki tek ad addır, başka içerik kullanıcınındır; `'alan: [ … ]'` kaynaktır.
  // One name in quotes is a name, other content belongs to the user; `'field: [ … ]'` is source text.
  let before = "";
  return prose.split(/("[^"\n]*"|“[^”\n]*”|‹[^›\n]*›|(?<![\p{L}\p{N}])'[^'\n]*'(?![\p{L}\p{N}]))/u).map((part, i) => {
    if (i % 2 === 0) return words(before = part, sentence);
    if (part.startsWith('"') && canonicalOf(/(\p{L}+):\s*$/u.exec(before)?.[1] ?? "", "field")) return part;   // `alan: "değer"`: değer kullanıcınındır / the value is the user's
    const content = part.slice(1, -1);
    if (/^\p{L}+:?$/u.test(content) || ANY.has(content)) return part.charAt(0) + named(content.replace(/:$/u, ""), sentence) + (content.endsWith(":") ? ":" : "") + part.slice(-1);
    return new RegExp(`^${WORD}(?::(?!:)|\\()|^çağır `, "u").test(content) || isNames(content) ? part.charAt(0) + inSource(content, sentence) + part.slice(-1) : part;
  }).join("");
}

const PROSE_WORD = new RegExp(`(?<![\\p{L}\\p{N}_\uE000.-])(${WORD})(?!\\.\\p{L})(?=(:?)(\\s*)(\\S?))`, "gu");

function words(prose: string, sentence: Lang): string {
  let field = "";
  return prose.replace(PROSE_WORD, (word: string, _word: string, colon: string, gap: string, next: string, at: number) => {
    const value = field && valueTable(field)?.toEn.get(word) || (field ? KEYWORDS.toEn.get(word) : undefined);
    const wasField = field;
    field = "";
    if (wasField && value) return value === word ? word : MARK + value;
    if (sentence === "tr" && /^\p{Ll}+\p{Lu}/u.test(word)) return named(word, sentence, DATA.fields);
    if (colon && wordTable("field")!.toEn.has(word) && !(sentence === "tr" && TURKISH_WORDS.has(word) && !(word === "ne" && next === "" && gap === " "))) { field = word; if (sentence === "en" || gap !== "\n") return named(word, sentence, DATA.fields); }
    if (sentence === "en") return ENGLISH_WORDS.has(word) ? word : named(word, sentence);
    // Türkçe düzyazıda yalnız tip adı addır; öteki sözcükler cümlenin kendisidir. / In Turkish prose only a type name is a name.
    const type = word === "Bloklu" ? undefined : typeAtStart(word), hardened = type ? word : word.replace(/ğ(?=[ıiuü])/u, "k");
    if (!type && hardened !== word && typeAtStart(hardened)) return words(hardened, sentence);   // `Kitaplığın` → `Kitaplıkın`
    if (!type) return word;
    const first = /(?:^|[.!?:;—•\n]\s*|\n\s*)$/u.test(prose.slice(0, at));
    if (first && !PLAIN_TYPES.has(type) && next !== "" && !/["'(\uE000]/u.test(next)) return word;   // sonunda tırnak gelir / a quote follows
    return withTurkishSuffix((DATA.types as Record<string, string>)[type]!, word.slice(type.length), type);
  });
}

const TYPE_NAMES = Object.keys(DATA.types).sort((a, b) => b.length - a.length);
const typeAtStart = (word: string): string | undefined => TYPE_NAMES.find((type) => word.startsWith(type) && isTurkishSuffix(word.slice(type.length)));
