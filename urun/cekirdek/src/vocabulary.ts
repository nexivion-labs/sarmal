// ═══════════════════════════════════════════════════════════════════════════
// vocabulary.ts — iki dilin ortak sözlüğü / the shared vocabulary of both languages
//
//   Motorun içindeki asıl ad Türkçedir; İngilizce, dosyada eşit bir yazımdır.
//   Bir sözcüğün karşılığı ROLÜNE bağlıdır: `open` bir durumda `açık`, `public`
//   ise görünürlükte `açık` demektir. Bu yüzden her soru rolü de söyler.
//   The canonical name inside the engine is Turkish; English is an equal spelling
//   in the file. The meaning of a word depends on its ROLE, so every question
//   names the role. No file is read here; the data is generated.
// ═══════════════════════════════════════════════════════════════════════════

import { VOCABULARY_DATA as DATA } from "./vocabulary-data.ts";

export type Lang = "tr" | "en";

export type WordRole =
  | "keyword"       // çağır · Tip · Kural · ve · veya · değil · mühür · uzunluk · evet · hayır
  | "type"          // Adım
  | "field"         // görev, bağımlı — alan ve kenar aynı biçimde yazılır / fields and edges are written the same way
  | "value"         // durum: beklemede — alan adı ister / needs the field
  | "mapKey"        // kişiler: { hitap: … } — alan adı ister / needs the field
  | "root"          // koşul: adım.durum == … içindeki `adım` / the `adım` of a condition
  | "contract"      // metin · zorunlu
  | "diagnostic"    // kırık-referans
  | "heading"       // ## Amaç
  | "docTag"        // <ne-zaman>
  | "approval"      // onay: "onaylandı — …"
  | "stopCondition" // durunca: "karne.hata == 0"
  | "lifecycle"     // kök dosyanın evresi / lifecycle of the root file
  | "dateWord"      // belirsiz
  | "pragma"        // // sarmal: bilerek-hatalı
  | "fileSeal"      // @ARSIV@_
  | "callWord"      // tur: calisma-alani
  | "birthPath";    // is/plan/faz/1_dogus.sar

/** Bir çizelgenin iki yönü. / Both directions of one table. */
export interface WordPair {
  readonly toTr: ReadonlyMap<string, string>;
  readonly toEn: ReadonlyMap<string, string>;
}

function pair(...tables: Readonly<Record<string, string>>[]): WordPair {
  const toTr = new Map<string, string>(), toEn = new Map<string, string>();
  for (const table of tables) for (const [tr, en] of Object.entries(table)) { toEn.set(tr, en); toTr.set(en, tr); }
  return { toTr, toEn };
}

/** Dilin kuralıyla küçük harf; Türkçe kural İngilizce adı bozar ("INVOICE" → "ınvoıce"). / Lower case by the rule of the language. */
export function toLower(text: string, lang: Lang): string { return lang === "tr" ? text.toLocaleLowerCase("tr") : text.toLowerCase(); }
/** Dilin kuralıyla büyük harf. / Upper case by the rule of the language. */
export function toUpper(text: string, lang: Lang): string { return lang === "tr" ? text.toLocaleUpperCase("tr") : text.toUpperCase(); }

const lowerFirst = (name: string, lang: Lang): string => toLower(name.charAt(0), lang) + name.slice(1);

export const KEYWORDS = pair(DATA.keywords);
export const TYPES = pair(DATA.types);
export const FIELDS = pair(DATA.fields);
export const CONTRACT_WORDS = pair(DATA.contractWords);
/** Koşul kökü: tipin ilk harfi küçük yazımı (`adım` ↔ `step`). / Condition root: the type name with a small first letter. */
export const ROOTS = pair(Object.fromEntries(Object.entries(DATA.types).map(([tr, en]) => [lowerFirst(tr, "tr"), lowerFirst(en, "en")])));

const MAP_KEYS = new Map(Object.entries(DATA.mapKeys).map(([field, table]) => [field, pair(table)]));
const VALUES = new Map(Object.entries(DATA.values).map(([field, table]) => [field,
  // `kapsam` bir seçicidir: genel ve tümü yanında tip ya da aile adı da taşır. / `scope` also takes a type or a family name.
  field === "kapsam" ? pair(table, DATA.types, DATA.values["aile"]!) : pair(table)]));
// `içerir` tip adı taşır (Tip Kutu( içerir: [ Adım ] )). / `contains` holds type names.
VALUES.set("içerir", TYPES);
const SCOPES = new Map(Object.entries(DATA.valueScope).map(([field, types]) => [field, new Set(types)]));

const BY_ROLE: Readonly<Record<Exclude<WordRole, "value" | "mapKey">, WordPair>> = {
  keyword: KEYWORDS, type: TYPES, field: FIELDS, root: ROOTS, contract: CONTRACT_WORDS,
  diagnostic: pair(DATA.diagnosticIds), heading: pair(DATA.headings), docTag: pair(DATA.docTags), approval: pair(DATA.approvals),
  stopCondition: pair(DATA.stopConditions), lifecycle: pair(DATA.rootLifecycle), dateWord: pair(DATA.dateWords), pragma: pair(DATA.pragmas),
  fileSeal: pair(DATA.fileSeals), callWord: pair(DATA.callWords), birthPath: pair(DATA.birthPaths),
};

/**
 * Bir alanın kapalı değer çizelgesi; değer serbestse tanımsız. Tip verilmezse kapsam sorulmaz.
 * The closed values of a field, undefined when the value is free. Without a type the scope is not asked.
 * Adlar asıl Türkçe adlardır. / Both names are canonical.
 */
export function valueTable(field: string, type?: string): WordPair | undefined {
  const table = VALUES.get(field);
  if (!table || type === undefined) return table;
  const scope = SCOPES.get(field);
  return !scope || scope.has("*") || scope.has(type) ? table : undefined;
}

/** Projenin kendi değer sözcükleri: alan → çiftler. / The value words of a project: field → pairs. */
export type ProjectWords = ReadonlyMap<string, WordPair>;

/**
 * Örtünün `en` haritasını okur: `{ "departman": { "saha": "fieldwork" } }`. Dilin tanıdığı, iki kez verilen ya da tek ad olmayan
 * sözcük alınmaz; böylece dönüş yolu birebir kalır.
 * Reads the `en` map of an overlay. A word the language knows, a word given twice and a word that is not one name are left
 * out, so the way back stays exact.
 */
export function projectWords(en: unknown): ProjectWords | undefined {
  if (en === null || typeof en !== "object") return undefined;
  const result = new Map<string, WordPair>();
  for (const [name, table] of Object.entries(en)) {
    if (table === null || typeof table !== "object") continue;
    const field = canonicalOf(name, "field") ?? name, own = valueTable(field);
    const { toTr, toEn } = (result.get(field) ?? { toTr: new Map(), toEn: new Map() }) as { toTr: Map<string, string>; toEn: Map<string, string> };
    for (const [tr, english] of Object.entries(table)) {
      if (typeof english !== "string" || !ONE_NAME.test(tr) || !ONE_NAME.test(english)) continue;
      if ([tr, english].some((w) => own?.toEn.has(w) || own?.toTr.has(w) || toEn.has(w) || toTr.has(w))) continue;
      toEn.set(tr, english);
      toTr.set(english, tr);
    }
    if (toEn.size > 0) result.set(field, { toTr, toEn });
  }
  return result.size > 0 ? result : undefined;
}
const ONE_NAME = /^\p{L}[\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*$/u;

/** Dilin kendi harita anahtarları; `alanlar.*` ikinci kademedir. / Map keys owned by the language; `alanlar.*` is the second level. */
export function mapKeyTable(field: string): WordPair | undefined { return MAP_KEYS.get(field); }

/** Rolün bütün sözcükleri; tamamlama ve sınama için. / Every word of a role, for completion and tests. */
export function wordTable(role: WordRole, field?: string, type?: string): WordPair | undefined {
  if (role === "value") return field === undefined ? undefined : valueTable(field, type);
  if (role === "mapKey") return field === undefined ? undefined : mapKeyTable(field);
  return BY_ROLE[role];
}

/**
 * Herhangi bir dildeki sözcüğün asıl Türkçe adı; sözlük tanımıyorsa tanımsız.
 * The canonical Turkish name of a word in either language; undefined when the vocabulary does not know it.
 */
export function canonicalOf(word: string, role: WordRole, field?: string, type?: string): string | undefined {
  const table = wordTable(role, field, type);
  if (!table) return undefined;
  return table.toEn.has(word) ? word : table.toTr.get(word);
}

/**
 * Asıl adın istenen dildeki yazımı; sözlük tanımıyorsa sözcük olduğu gibi döner.
 * The spelling of a canonical name in a language; a word the vocabulary does not know comes back unchanged.
 */
export function wordFor(canonical: string, role: WordRole, lang: Lang, field?: string): string {
  return lang === "tr" ? canonical : wordTable(role, field)?.toEn.get(canonical) ?? canonical;
}

/**
 * Dosyada yazan sözcük. Her uzunluk ve her aralık bundan ölçülür; `ad.length` İngilizce dosyada yanlıştır.
 * The word that stands in the file. Every length and every range is measured with it, never with `ad.length`.
 */
export function writtenForm(x: { readonly ad?: string; readonly metin?: string; readonly written?: string }): string {
  return x.written ?? x.ad ?? x.metin ?? "";
}

/** Kapanış etiketi yorumu ve kök dosya adı; `{type}`, `{id}`, `<name>` yer tutucudur. / Closing label comment and root file name with placeholders. */
export const CLOSING_LABEL: Readonly<Record<Lang, string>> = { tr: Object.keys(DATA.closingLabel)[0]!, en: Object.values(DATA.closingLabel)[0]! };
export const ROOT_FILE: Readonly<Record<Lang, string>> = { tr: Object.keys(DATA.rootFile)[0]!, en: Object.values(DATA.rootFile)[0]! };
