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

// Bu dosyada `RegExp`, ancak gerekince derlenen desendir; Türkçe bir projede çoğu hiç gerekmez. / In this file `RegExp` is a pattern that is compiled only when needed; a Turkish project never needs most of them.
import { LazyRegExp as RegExp, type Pattern } from "./short-pattern.ts";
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
const PLAIN_TYPES = new Set(["Adım", "Blok", "Katman", "AltKatman", "Faz", "Proje", "Takım", "Teknoloji", "Meyve", "Hatırlatıcı", "Kitaplık", "Raf", "Profil", "Etmen", "Tema"]);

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
const PATHS: ReadonlyArray<readonly [Pattern, string]> = [
  [new RegExp("(?<![\\p{L}\\p{N}_-])is/plan/faz/", "gu"), "work/plan/phase/"], [new RegExp("(?<![\\p{L}\\p{N}_/-])is/plan/", "gu"), "work/plan/"], [new RegExp("(?<![\\p{L}\\p{N}_/-])is/(?!\\p{L})", "gu"), "work/"],
  [new RegExp("(?<![\\p{L}\\p{N}_/-])faz/", "gu"), "phase/"], [/_anadizin\.sar/gu, "_main.sar"],
];
const SEALS = new RegExp(`@(${Object.keys(DATA.fileSeals).join("|")})@`, "gu");
const HEADINGS = new RegExp(`(?<=## )(${Object.keys(DATA.headings).join("|")})(?!\\p{L})`, "gu");
/** `"<kod>" (beklemede)`: kodun yanındaki durum. / The status next to a code. */
const STATE_IN_BRACKETS = new RegExp(`(?<=\\()(?:${Object.keys(DATA.values["durum"]!).join("|")})(?=\\))`, "gu");
const STOP = Object.entries(DATA.stopConditions).filter(([tr]) => tr.includes("."));

/** Kataloğun örnek kodlarında tipin kısaltması; kullanıcının koduna dokunulmaz. / Type prefixes of the EXAMPLE codes of the catalogue; codes of the user stay. */
const PREFIXES: Readonly<Record<string, string>> = {
  ADM: "STP", KAT: "LYR", ALT: "SUB", FAZ: "PHS", TEK: "TEC", TAKIM: "TEAM", KRL: "RUL", MYV: "FRT", HTR: "REM", KTP: "LIB", RAF: "SHF",
  CAL: "WSP", KMK: "IDR", KMS: "IDP", TEM: "THM", SZL: "CTR", KRR: "DEC", KOD: "COD", MEK: "MCH", ETM: "AGT", BLK: "BLK", PRJ: "PRJ",
};
const EXAMPLE_CODE = new RegExp(`(?<![\\p{L}\\p{N}-])(${Object.keys(PREFIXES).join("|")})-(?=(?:EXAMPLE|ORNEK|X|Y|MAIN|ANA|OWN|KENDI|FIRST|ILK|NEXT|ARDIL|ONCUL|RELATED|ILGILI|SOURCE|KAYNAK|` +
  "FRONTEND|ONYUZ|SHARED|ORTAK|BOUNDARY|SINIR|CODING|KODLAMA|CHEF|SEF|OFFICE|OFIS|WORK|IS|PLAN|FLUTTER|GOOGLE)(?![\\p{L}\\p{N}-])|[…<])", "gu");

/** Sözcük: harf, rakam, alt çizgi; tireyle bağlı parçalarla. / A word with its hyphenated parts. */
const WORD = "[\\p{L}_][\\p{L}\\p{N}_]*(?:-[\\p{L}\\p{N}_]+)*";
/** Çevrilen adın önündeki işaret; tanımlık seçilince düşer. / Marks a translated name until its article is chosen. */
const MARK = "\uE002";

const PLAIN_CODE = new RegExp("^[\\p{Lu}\\p{N}…][\\p{Lu}\\p{N}_.:…-]*$", "u"), SEALED = new RegExp("^@\\p{Lu}+@_?$", "u"), BETWEEN_WORDS = new RegExp("[^\\p{L}\\p{N}_]+", "u");

/** Bir dosyanın adı mı, yoksa kullanıcının sözü mü? Kod ve ad dizisi addır. / A list of names and codes, or words of the user? */
function isNames(text: string): boolean {
  return text.split(/[\s·,;()[\]|+"'→]+/u).every((part) => part === "" || ANY.has(part) || PLAIN_CODE.test(part) || /^[\d.:]+$/u.test(part) || SEALED.test(part));
}

/** `Bellek` → `Belleğ`: ünlüyle başlayan ek son k'yi yumuşatır. / A suffix that starts with a vowel softens the last k. */
const softened = (name: string): string => name.replace(/k$/u, "[kğ]");
const KNOWN = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...ANY.keys()].sort((a, b) => b.length - a.length).map(softened).join("|")}|KOD|CODE|## )|@|/|anadizin`, "u");

// ── kullanıcının sözü / words of the user ───────────────────────────────────
//   Üreticinin bu alanlara koyduğu değer dosyadan gelir ve bir ada benzese de (`red`, `park`) kullanıcınındır. Cümle bir de
//   işaretli bağlamla kurulur; işaret, sözün cümledeki yerini tam gösterir.
//   A producer fills these keys from the file; the value belongs to the user even when it looks like a name (`red`, `park`).
//   The sentence is built once more with marks around such values, so their place in the sentence is exact.
const USER_KEYS = new Set(["ad", "kimlik", "kod", "hedef", "kaynak", "ham", "mod", "written", "deger", "ne", "neden", "metin", "etmen", "adım", "adim", "sahibi", "onceki", "önceki", "öteki", "çocukAd", "çocukKimlik", "adlar", "örnekler", "hedefler", "cozulmeyen", "beyan", "iddia", "gerekçe",
  "otoriteGecersiz", "katmanGecersiz", "atif", "halef", "meyve", "faz", "blok", "plan", "proje", "projeler", "takımlar", "hedefTakımları", "oncul", "öncül", "tip", "hedefTip", "kaynakTip", "çocuk", "ebeveyn", "alt", "üst"]);
/** Bu alanlarda dilin kendi adı da kullanıcının yazdığı da durabilir; çizelgede olmayan kullanıcınındır. / Here a name of the language or a word of the user may stand; what the table lacks is the user's. */
const MIXED_KEYS: Readonly<Record<string, Readonly<Record<string, string>>>> = { katman: DATA.values["katman"]!, alan: DATA.fields };
/** Klasör ya da dosya adı: `kod/apps` zaten söz sayılır, tek başına `kod` ise bir ada benzer. / A folder or a file: `kod/apps` counts as words anyway, `kod` alone looks like a name. */
const PATH_KEYS = new Set(["yol", "çıpaYol", "karşıYol", "dosya", "öncekiDosya", "dosyaAdi", "dizin", "kök", "giriş", "gerçek", "beklenen"]);
const OPEN = "\uE010", CLOSE = "\uE011", MARKED = /\uE010([^\uE010\uE011]*)\uE011/gu;
const withoutMarks = (text: string): string => text.replace(/[\uE010\uE011]/gu, "");

/** `"…" (beklemede)`: kod kullanıcınındır, durum dilin. / The code belongs to the user, the status to the language. */
const CODE_WITH_STATE = new RegExp(`^("?)([^"()]+)\\1 \\((${Object.keys(DATA.values["durum"]!).join("|")})\\)$`, "u");

const isUsers = (key: string, value: unknown): boolean => USER_KEYS.has(key)
  || Object.hasOwn(MIXED_KEYS, key) && !Object.hasOwn(MIXED_KEYS[key]!, String(value))
  || PATH_KEYS.has(key) && typeof value === "string" && !/[./]/u.test(value);

/** Kullanıcının sözleri işaretlenmiş bağlam; işaretlenecek söz yoksa tanımsız. / The context with the user's words marked; undefined without any. */
export function markedContext<T extends Readonly<Record<string, unknown>>>(context: T): T | undefined {
  let found = false;
  const wrap = (words: string): string => { found = true; return OPEN + words + CLOSE; };
  const mark = (value: unknown): unknown => {
    if (typeof value !== "string" || !KNOWN.test(value) || Object.hasOwn(DATA.types, value)) return value;   // adsız düğüm tipiyle anılır / a node without a name is called by its type
    const typed = /^(\p{L}+) (?=[\p{Lu}\d][\p{Lu}\d_-]*$)/u.exec(value);   // `Karar DEC-1`: tip ve kod / a type and a code
    if (typed && Object.hasOwn(DATA.types, typed[1]!)) return value;
    const listed = CODE_WITH_STATE.exec(value);
    if (listed) return `${listed[1]}${String(mark(listed[2]))}${listed[1]} (${listed[3]})`;
    return wrap(value);
  };
  // `Kod/` klasörü tip adı değildir. `kök` bir tiptir; `beklenen` de yanında `gerçek` yoksa öyledir. / The folder `Kod/` is no type. `kök` is one, and so is `beklenen` without `gerçek`.
  const isFolder = (key: string): boolean => PATH_KEYS.has(key) && key !== "kök" && (key !== "beklenen" || Object.hasOwn(context, "gerçek"));
  const marked = Object.fromEntries(Object.entries(context).map(([key, value]) => [key, !isUsers(key, value) ? value : isFolder(key) ? (KNOWN.test(String(value)) ? wrap(String(value)) : value) : Array.isArray(value) ? value.map(mark) : mark(value)]));
  return found ? marked as T : undefined;
}

/** Aynı cümlenin işaretli yazımı; işaret cümleyi değiştirdiyse tanımsız. / The marked spelling of the same sentence; undefined when the marks changed it. */
export const markedText = (marked: string | undefined, plain: string | undefined): string | undefined =>
  marked !== undefined && plain !== undefined && marked !== plain && withoutMarks(marked) === plain ? marked : undefined;

/**
 * İleti bağlamındaki kullanıcı sözleri: içinde dilin bir adı geçen, kendisi ad olmayan değerler.
 * The user's words in the context of a message: values that contain a name of the language but are not names.
 */
export function ownWords(context: Readonly<Record<string, unknown>>): string[] {
  const own = new Set<string>();
  for (const given of Object.values(context).flat()) {
    const value: unknown = typeof given === "string" ? CODE_WITH_STATE.exec(given)?.[2] ?? given : given;
    if (typeof value !== "string" || ANY.has(value) || value === "") continue;
    // Kullanıcının kodu bir örnek koda benzeyebilir (`KTP-IS`). / A code of the user may look like an example code.
    if (value.includes("-") && value.search(EXAMPLE_CODE) >= 0 || !/^[A-Z0-9][A-Z0-9_.:-]*$/.test(value) && !PLAIN_CODE.test(value) && holdsKnown(value) && !isNames(value)) own.add(value);
  }
  return [...own];
}

/**
 * `KNOWN` ile aynı cevap. Sözlerin çoğunda bir adla başlayan sözcük vardır; o büyük desen yalnız kalanlar için derlenir.
 * The answer of `KNOWN`. Most texts hold a word that starts with a name; the large pattern is compiled only for the rest.
 */
function holdsKnown(text: string): boolean {
  if (text.includes("/") || text.includes("@")) return true;
  for (const word of text.split(BETWEEN_WORDS)) for (let n = word.length; n > 0; n--) if (ANY.has(word.slice(0, n))) return true;
  return KNOWN.test(text);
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
    const names = end < 0 ? eksikler : eksikler.slice(0, end);
    add(names, field);
    // İngilizce cümle `ne | ad` yerine `ne or ad` der. / The English sentence says `or`.
    if (names.some((name) => String(name).includes(" | "))) pairs.push([names.join(LIST).replaceAll(" | ", " or "), names.map((name) => field(String(name))).join(LIST).replaceAll(" | ", " or ")]);
  }
  return pairs;
}

/**
 * İletideki asıl Türkçe adları dosyanın diline çevirir. `sentence` cümlenin, `file` dosyanın dilidir.
 * Turns the canonical names of a message into the language of the file.
 */
export function nameAsInFile(text: string, sentence: Lang, file: Lang, own: readonly string[] = [], listed: ReadonlyArray<readonly [string, string]> = []): string {
  if (file === "tr" || text === "") return text;
  // Cümlede geçmeyen söz onu değiştirmez; öneri böylece bellekten gelir. / A word that is not in the text changes nothing, so the advice still comes from the cache.
  const here = own.filter((words) => words.search(SEALS) >= 0 || text.includes(withoutMarks(words)));
  if (here.length || listed.some(([names]) => text.includes(names))) return respell(text, sentence, here, listed);
  // Aynı öneri bir denetimde yüzlerce kez geçer. / The same advice comes back hundreds of times in one check.
  const cache = CACHE[sentence];
  let known = cache.get(text);
  if (known === undefined) {
    if (cache.size > 5000) cache.clear();
    cache.set(text, known = respell(text, sentence, own, listed));
  }
  return known;
}
const CACHE: Readonly<Record<Lang, Map<string, string>>> = { tr: new Map(), en: new Map() };

function respell(text: string, sentence: Lang, own: readonly string[], listed: ReadonlyArray<readonly [string, string]>): string {
  const kept: string[] = [];
  const keep = (part: string): string => `\uE000${kept.push(part) - 1}\uE001`;
  let body = text;
  for (const marked of own) if (marked.includes(OPEN)) body = body.replace(withoutMarks(marked), () => marked);
  body = body.replace(MARKED, (_all, words: string) => keep(words));
  for (const words of [...own].sort((a, b) => b.length - a.length)) if (!words.includes(OPEN)) body = body.split(words).join(keep(words));
  // Liste iki noktadan sonra gelir ve noktayla biter. / A list follows a colon and ends with a full stop.
  // Tırnaktaki söz dosyada yazdığı gibi kalır. / A quoted word stays as it is written in the file.
  for (const [names, english] of listed) body = names.startsWith('"') ? body.replaceAll(names, keep(english)) : body.split(new RegExp(`(?<=: )${names.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=\\.| · )`, "u")).join(keep(english));
  if (sentence === "en") body = body.replace(TYPE_NODES, (_all, type: string) => keep(plural((DATA.types as Record<string, string>)[type]!)));
  for (const [from, to] of PATHS) body = body.replace(from, to);
  // Dosyanın adında Türkçe mühür yazıyorsa ileti de onu söyler. / When the file name carries the Turkish seal, the message says so.
  if (!own.some((words) => !words.includes(OPEN) && words.search(SEALS) >= 0)) body = body.replace(SEALS, (_all, seal: string) => `@${DATA.fileSeals[seal as keyof typeof DATA.fileSeals]}@`);
  body = body.replace(HEADINGS, (heading: string) => (DATA.headings as Record<string, string>)[heading]!);
  for (const [tr, en] of STOP) body = body.replaceAll(tr, en);
  body = body.replace(EXAMPLE_CODE, (_all, prefix: string) => `${PREFIXES[prefix]}-`)
    .replace(sentence === "en" ? CODE_IN_ENGLISH : /(?<=[<[])KOD(?=[>\]])/gu, `${MARK}ID`)
    .replace(STATE_IN_BRACKETS, (state: string) => DATA.values["durum"]![state]!).replace(CODES, "IDs");
  // Kod aralığı ve « » kaynaktır, kalanı düzyazı. / Code spans and « » are source, the rest is prose.
  body = body.split(/(```[\s\S]*?```|`[^`]*`|«[^»]*»)/u).map((part, i) => (i % 2 ? inSource(part, sentence) : inProse(sentence === "tr" ? inTurkish(part, keep) : part, sentence))).join("");
  if (sentence === "en") body = body.replace(ARTICLE, (_all, a: string, gap: string, next: string) => `${a}${/[aeiou]/iu.test(next) ? "n" : ""}${gap}`);
  return body.replaceAll(MARK, "").replace(/\uE000(\d+)\uE001/gu, (_all, i: string) => kept[Number(i)]!);
}

/** Kod yerine duran sözcük. / The word that stands for a code. */
const CODE_IN_ENGLISH = new RegExp("(?<![\\p{L}\\p{N}-])(?:KOD|CODE)(?![\\p{L}\\p{N}-])", "gu"), CODES = new RegExp("(?<![\\p{L}\\p{N}-])CODEs(?!\\p{L})", "gu");
/** Çevrilen adın önündeki tanımlık. / The article in front of a translated name. */
const ARTICLE = new RegExp(`(?<![\\p{L}'])([Aa])n?(\\s+[\`"'“«]?)${MARK}(?=(.))`, "gu");

/**
 * Aynı cümleyi bir turda bir kez çeviren `nameAsInFile`: bulguların önerileri çoğunlukla yinelenir. Tur bitince düşer.
 * A `nameAsInFile` that turns the same sentence once per run, because most suggestions repeat. It goes away with the run.
 */
export function namesOfOneRun(name: typeof nameAsInFile = nameAsInFile): typeof nameAsInFile {
  const done = new Map<string, { sentence: Lang; file: Lang; words: readonly string[]; named: string }[]>();
  return (text, sentence, file, own = [], listed = []) => {
    const words = [...own, "", ...listed.flat()], before = done.get(text) ?? [];
    let one = before.find((b) => b.sentence === sentence && b.file === file && b.words.length === words.length && b.words.every((word, i) => word === words[i]));
    if (!one) done.set(text, [...before, one = { sentence, file, words, named: name(text, sentence, file, own, listed) }]);
    return one.named;
  };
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
const IN_TURKISH: ReadonlyArray<readonly [Pattern, (match: string, ...parts: string[]) => string]> = [
  [/durum\(KOD\) == tamamlandı/gu, () => `${DATA.fields["durum"]}(ID) == ${STATES["tamamlandı"]}`],
  [new RegExp("(?<!\\p{L})Tip(?= (?:[^\\s()]+\\(|\"))", "gu"), () => DATA.keywords["Tip"]],
  [new RegExp(`(?<=^|[.] )(${NAME})(?= (?:için bu alanlar|ilan edilmiş))`, "gu"), (type) => (DATA.types as Table)[type] ?? type],
  [new RegExp(`(?<=örn\\. )(${NAME})(?=\\))`, "gu"), (type) => (DATA.types as Table)[type] ?? type],
  [/(?<=katman \()(yapısal|eşik|niyet)(?=\))|(?<=katmanı )niyet(?= yap)/gu, (layer) => DATA.values["katman"]![layer]!],
  [new RegExp(`(?<=" \\()(${Object.keys(DATA.values["aile"]!).join("|")})(?=\\))`, "gu"), (family) => DATA.values["aile"]![family]!],
  [new RegExp("ADIM-KOD(?!\\p{L})", "gu"), () => "STEP-ID"],
  [/çağır · Tip · Kural/gu, () => ["çağır", "Tip", "Kural"].map((word) => (DATA.keywords as Table)[word]!).join(" · ")],
  [new RegExp("(?<![\\p{L}\\p{N}-])K-(?:nn|XX)(?![\\p{L}\\p{N}-])", "gu"), () => "DEC-…"],
  [/(?<=: )güven(?= >= 0\.7)/gu, () => "confidence"],   // eşik kuralının örnek koşulu / the example of a threshold rule
  [new RegExp("(?<![\\p{L}\\d'-])(?:koşar(?= hedefi)|durunca(?= koşulu))", "gu"), (field) => (DATA.fields as Table)[field]!],
  [new RegExp("(?<!\\p{L})eşik(?= katmanı)", "gu"), (layer) => DATA.values["katman"]![layer]!],
  [new RegExp("(?<!\\p{L})revize(?= damga)", "gu"), (state) => STATES[state] ?? state],
  [/\(genel\)/gu, () => `(${DATA.values["kapsam"]!["genel"]})`],
  // `görev (yapılacak iş) · kabul (…)`, `Uygulama · Proje · Raf · …`, `tür:yönetici/uzman`, `katı ya da esnek değeriyle`
  [new RegExp(`(?<![\\p{L}\\d"'+#-]|· ?)${NAME}(?: \\([^()\\n]*\\))?(?: · ${NAME}(?: \\([^()\\n]*\\))?)+(?![\\p{L}"'+-]| ?·)`, "gu"), (list) => {
    const items = list.split(/(?<=[\p{L})]) · /u), english = together(items.map((item) => item.replace(/ \(.*$/u, "")), LISTS);
    return english ? items.map((item, i) => item.replace(/^\p{L}+/u, english[i]!)).join(" · ") : list;
  }],
  [new RegExp(`(?<![\\p{L}\\d"'+-]|· ?)(?:${Object.keys(DATA.types).join("|")})(?: · (?:${Object.keys(DATA.types).join("|")}))+(?![\\p{L}"'+-])`, "gu"), (list) => together(list.split(" · "), [DATA.types])!.join(" · ")],
  [new RegExp(`(?<!\\p{L})(${NAME}):(${NAME}(?:/${NAME})+)(?!\\p{L})`, "gu"), (all, field, list) => {
    const values = (DATA.fields as Table)[field!] && DATA.values[field!], english = values && together(list!.split("/"), [values]);
    return english ? `${(DATA.fields as Table)[field!]}:${english.join("/")}` : all;
  }],
  [new RegExp(`(?<![\\p{L}\\d"'-])${NAME}(?:, ${NAME})+ (ya da|veya) ${NAME}(?!\\p{L})|(?<![\\p{L}\\d"'-])${NAME} (ya da|veya) ${NAME}(?= değer)`, "gu"), (list) => {
    const parts = list.split(/(, | (?:ya da|veya) )/u), english = together(parts.filter((_, i) => i % 2 === 0), Object.values(DATA.values));
    return english ? parts.map((part, i) => (i % 2 ? part : english[i / 2]!)).join("") : list;
  }],
  [new RegExp(`(?<![\\p{L}\\d"'.-])(${NAME})(?= (?:[<>]=?|[!=]=) )`, "gu"), (name) => wordTable("root")!.toEn.get(name) ?? (DATA.fields as Table)[name] ?? name],
  // `beklemede · geliştirmede`, `sınır/görev`
  [new RegExp(`(?<![\\p{L}\\d"'+-]|· ?#?)${NAME}(?:( ?· ?)${NAME})+(?![\\p{L}"'+-]| ?·)`, "gu"), (list) => together(list.split(/ ?· ?/u), LISTS)?.join(/ ?· ?/u.exec(list)![0]) ?? list],
  [new RegExp(`(?<![\\p{L}\\d/.'"-])${NAME}(?:/${NAME})+(?=(?:'| alan| kenar| yok| ile))`, "gu"), (list) => together(list.split("/"), [TYPE_OR_FIELD])?.join("/") ?? list],
  // `Adım'ı`: metin eki kesmeyle ayırmış olsa da ek İngilizce ada göre yeniden kurulur. / The suffix is built again, also after an apostrophe.
  [new RegExp(`(?<![\\p{L}\\d'-])(${Object.keys(DATA.types).join("|")})'(\\p{Ll}{1,8})(?!\\p{L})`, "gu"), (all, type, ending) => (isTurkishSuffix(ending!) ? withTurkishSuffix((DATA.types as Table)[type!]!, ending!, type!) : all)],
  // `'bağımlı'dır`, `geliştirmede'ye`, `tamamlandı yap`
  [new RegExp(`(?<![\\p{L}\\d'])'(${NAME})'(\\p{Ll}{1,5})(?!\\p{L})`, "gu"), (all, name, ending) => (name! in FIELD_OR_STATE ? `'${withTurkishSuffix(FIELD_OR_STATE[name!]!, ending!, name!)}` : all)],
  [new RegExp(`(?<![\\p{L}\\d'-])(${NAME})'(\\p{Ll}{1,5})(?!\\p{L})`, "gu"), (all, name, ending) => (name! in FIELD_OR_STATE && isTurkishSuffix(ending!) ? withTurkishSuffix(FIELD_OR_STATE[name!]!, ending!, name!) : all)],
  // `ad alanı` bir kod alanıdır (namespace), `ad:` alanı değil. / `ad alanı` means a namespace, not the field `ad:`.
  [new RegExp(`(?<![\\p{L}\\d'-])(?!ad alan)(${NAME})(?= (?:kenarı|alanı))`, "gu"), (name) => DATA.fields[name as keyof typeof DATA.fields] ?? name],
  [/(?<![\p{L}'-])(beklemede|geliştirmede|tamamlandı|doğrulanmamış|bloklu|kararlaştı)(?= (?:yap|yaz|etiketi|olana))/gu, (state) => STATES[state]!],
];

/** Türkçe cümlede yanından belli olan adlar; çevrilen parça bir daha okunmaz. / Names that the surroundings give away; a translated part is not read again. */
function inTurkish(prose: string, keep: (part: string) => string): string {
  if (!KNOWN.test(prose)) return prose;   // hiçbir ad yok, desenler boşuna koşmaz / no name in it, so the patterns need not run
  return IN_TURKISH.reduce((text, [pattern, english]) => text.replace(pattern, (match: string, ...parts: unknown[]) => {
    const name = english(match, ...parts.filter((part): part is string => typeof part === "string"));
    return name === match ? match : keep(name);
  }), prose);
}

const SOURCE_PART = new RegExp(`"[^"]*"|\\S*/\\S*|<[^<>]*>|\\.[\\p{L}]+|@?${WORD}|[(){}\\[\\],;]`, "gu");
const NAMES_WITH_SLASH = new RegExp("^(?:[\\p{Ll}\\p{Lu}:]+/)+[\\p{L}:]+$", "u"), BEFORE_FIELD = new RegExp("^\\s*\\.\\p{L}", "u");
const ROOT_NAMES: Table = Object.fromEntries(wordTable("root")!.toEn);

/** Kod aralığındaki söz dizimi: rolü yazımından bellidir. / Source text: the spelling tells the role of a word. */
function inSource(code: string, sentence: Lang): string {
  let field = "", depth = 0, fieldDepth = 0;
  return code.replace(SOURCE_PART, (part: string, at: number) => {
    if (/^[([{]$/u.test(part)) { depth++; return part; }
    if (/^[)\]}]$/u.test(part)) { depth--; if (depth < fieldDepth) field = ""; return part; }
    if (part === "," || part === ";") { if (depth <= fieldDepth) field = ""; return part; }
    const after = code.slice(at + part.length);
    if (part.startsWith('"')) return field && isContract(part) ? `"${part.slice(1, -1).split(" · ").map((word) => (DATA.contractWords as Record<string, string>)[word] ?? word).join(" · ")}"` : part;
    if (part.startsWith(".")) return `.${ANY.get(part.slice(1)) ?? part.slice(1)}`;
    if (part.startsWith("<")) return part.startsWith("<!") ? part : words(part, sentence);   // yer tutucu düzyazıdır / a placeholder is prose
    if (part.includes("/") && !NAMES_WITH_SLASH.test(part)) return part;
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
    if (BEFORE_FIELD.test(after)) return named(part, sentence, ROOT_NAMES);
    return named(part, sentence);
  });
}
const isContract = (quoted: string): boolean => quoted.slice(1, -1).split(" · ").every((word) => word in DATA.contractWords);
const anyMapKey = (word: string, field: string): string | undefined =>
  field === "" || wordTable("field")!.toEn.has(word) ? undefined : Object.values(DATA.mapKeys).map((table) => table[word]).find((en) => en !== undefined);

function named(word: string, sentence: Lang, table?: Readonly<Record<string, string>>): string {
  const name = table?.[word] ?? ANY.get(word) ?? (sentence === "en" && word.includes("-") ? wordTable("diagnostic")!.toEn.get(word) : undefined);
  const type = name === undefined && sentence === "tr" ? typeAtStart(word) : undefined;   // kod aralığındaki `buradaki Adımlar` / inside a code span
  if (type) return withTurkishSuffix((DATA.types as Record<string, string>)[type]!, word.slice(type.length), type);
  return name === undefined || name === word ? word : MARK + name;
}

/** Tırnaklı parça, tırnaktan önceki alan, tek ad ve tırnaktaki kaynağın başı (`alan:`, `Tip(`, `çağır`). / A quoted part, the field before it, a single name, and how source text in quotes starts. */
const QUOTED = new RegExp(`("[^"\\n]*"|“[^”\\n]*”|‹[^›\\n]*›|(?<![\\p{L}\\p{N}])'[^'\\n]*'(?![\\p{L}\\p{N}]))`, "u"), LAST_NAME = new RegExp("(\\p{L}+):\\s*$", "u"), ONE_NAME = new RegExp("^\\p{L}+:?$", "u");
const SOURCE_START = new RegExp(`^${WORD}(?::(?!:)|\\()|^çağır `, "u");

function inProse(prose: string, sentence: Lang): string {
  // Tırnaktaki tek ad addır, başka içerik kullanıcınındır; `'alan: [ … ]'` kaynaktır.
  // One name in quotes is a name, other content belongs to the user; `'field: [ … ]'` is source text.
  let before = "";
  return prose.split(QUOTED).map((part, i) => {
    if (i % 2 === 0) return words(before = part, sentence);
    if (part.startsWith('"') && canonicalOf(LAST_NAME.exec(before)?.[1] ?? "", "field")) return part;   // `alan: "değer"`: değer kullanıcınındır / the value is the user's
    const content = part.slice(1, -1);
    if (ONE_NAME.test(content) || ANY.has(content)) return part.charAt(0) + named(content.replace(/:$/u, ""), sentence) + (content.endsWith(":") ? ":" : "") + part.slice(-1);
    return SOURCE_START.test(content) || isNames(content) ? part.charAt(0) + inSource(content, sentence) + part.slice(-1) : part;
  }).join("");
}

/** `3 Adım nodes` İngilizce dosyada `3 Steps` olur. / In an English file `3 Adım nodes` reads `3 Steps`. */
const TYPE_NODES = new RegExp(`(?<![\\p{L}\\p{N}_-])(${Object.keys(DATA.types).join("|")}) nodes(?!\\p{L})`, "gu");
const plural = (name: string): string => /[^aeiou]y$/u.test(name) ? `${name.slice(0, -1)}ies` : /(?:s|x|ch|sh)$/u.test(name) ? `${name}es` : /[^f]f$/u.test(name) ? `${name.slice(0, -1)}ves` : `${name}s`;

const PROSE_WORD = new RegExp(`(?<![\\p{L}\\p{N}_\uE000.-])(${WORD})(?!\\.\\p{L})(?=(:?)(\\s*)(\\S?))`, "gu");

function words(prose: string, sentence: Lang): string {
  let field = "", end = 0;
  return prose.replace(PROSE_WORD, (word: string, _word: string, colon: string, gap: string, next: string, at: number) => {
    // Değer iki noktanın hemen ardındadır; `(üretir:) ve` içindeki `ve` cümlenin sözcüğüdür. / A value stands right after the colon.
    if (field && !/^:[\s[{"'“]*$/u.test(prose.slice(end, at))) field = "";
    end = at + word.length;
    const value = field && valueTable(field)?.toEn.get(word) || (field ? KEYWORDS.toEn.get(word) : undefined);
    const wasField = field;
    field = "";
    if (wasField && value) return value === word ? word : MARK + value;
    if (sentence === "tr" && CAMEL.test(word)) return named(word, sentence, DATA.fields);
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

const CAMEL = new RegExp("^\\p{Ll}+\\p{Lu}", "u");
const TYPE_NAMES = Object.keys(DATA.types).sort((a, b) => b.length - a.length);
const TYPES_BY_LETTER = new Map<string, string[]>();
for (const type of TYPE_NAMES) TYPES_BY_LETTER.set(type.charAt(0), [...(TYPES_BY_LETTER.get(type.charAt(0)) ?? []), type]);
const typeAtStart = (word: string): string | undefined => TYPES_BY_LETTER.get(word.charAt(0))?.find((type) => word.startsWith(type) && isTurkishSuffix(word.slice(type.length)));

/** Düz metin gösteren yüzeyler (ağaç satırı, başlık, durum çubuğu, satır içi yazı) kod işaretini basmaz. / For surfaces that show plain text: the marks of a code span go, its content stays. */
export const plainText = (text: string): string => text.replace(/`([^`\n]*)`/gu, "$1");
