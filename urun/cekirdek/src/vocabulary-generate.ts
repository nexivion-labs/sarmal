// ═══════════════════════════════════════════════════════════════════════════
// vocabulary-generate.ts — oz/ceviri/dil-sozlugu.json → src/vocabulary-data.ts
//
//   Sözlük tek kaynaktır. Ayrıştırıcı eklenti paketinde, git süzgecinde ve uzak
//   sunucuda da koşar ve oralarda diskten dosya okuyamaz; bu araç sözlüğü bir
//   kaynak dosyaya çevirir. Üretilen dosya elle değiştirilmez.
//   The dictionary is the only source. The parser also runs inside the extension
//   bundle, the git filter and the remote server, where no file can be read; this
//   tool turns the dictionary into a source file. Never edit the generated file.
//
//   node src/vocabulary-generate.ts          yazar / writes
//   node src/vocabulary-generate.ts --check  yalnız ölçer / only checks
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

type Entry = { en: string };
type Table = Record<string, Entry>;
type Dictionary = Record<string, Record<string, unknown>>;

export const DICTIONARY_FILE = fileURLToPath(new URL("../../../oz/ceviri/dil-sozlugu.json", import.meta.url));
export const DATA_FILE = fileURLToPath(new URL("./vocabulary-data.ts", import.meta.url));

/** Sözlükteki bölüm → üretilen dosyadaki ad. / Section of the dictionary → name in the generated file. */
const SMALL_TABLES: Readonly<Record<string, string>> = {
  keywords: "keywords", contractWords: "contractWords", headings: "headings", docTags: "docTags", approvals: "approvals",
  stopConditions: "stopConditions", rootLifecycle: "rootLifecycle", dateWords: "dateWords", pragmas: "pragmas",
  fileSeals: "fileSeals", callWords: "callWords", closingLabel: "closingLabel", rootFile: "rootFile", birthPaths: "birthPaths",
};

/** Üretilen dosyanın tam metni; aynı sözlük her zaman aynı baytları verir. / Full text of the generated file; the same dictionary always gives the same bytes. */
export function renderVocabularyData(dictionary: Dictionary): string {
  const constants: string[] = [];
  const names = new Map<unknown, string>();
  // Paylaşılan çizelge bir kez yazılır. / A shared table is written once.
  const constant = (name: string, table: Table): string => {
    const known = names.get(table);
    if (known) return known;
    const rows = Object.entries(table).map(([tr, entry]) => `  ${JSON.stringify(tr)}: ${JSON.stringify(entry.en)},`);
    constants.push(`const ${name}: Table = {\n${rows.join("\n")}\n};`);
    names.set(table, name);
    return name;
  };
  // "deger.stil" ya da "diagnosticIds" gibi bir gösterge başka bir çizelgeyi işaret eder. / A string points to another table.
  const resolve = (value: unknown): Table => {
    if (typeof value !== "string") return value as Table;
    const [section, key] = value.split(".") as [string, string | undefined];
    return (key === undefined ? dictionary[section] : dictionary[section]![key]) as Table;
  };
  const identifier = (prefix: string, i: number): string => `${prefix}${i + 1}`;

  const types = constant("types", dictionary.widget as Table);
  const fields = constant("fields", { ...dictionary.parametre, ...dictionary.kenar } as Table);
  const diagnostics = constant("diagnosticIds", dictionary.diagnosticIds as Table);
  const small = Object.entries(SMALL_TABLES).map(([section, name]) => `  ${name}: ${constant(name, dictionary[section] as Table)},`);
  const valueTables = { ...dictionary.deger, ...dictionary.valueSameAs };
  const values = Object.entries(valueTables).map(([field, table], i) => `    ${JSON.stringify(field)}: ${constant(identifier("value", i), resolve(table))},`);
  const mapKeys = Object.entries(dictionary.mapKeys!).map(([field, table], i) => `    ${JSON.stringify(field)}: ${constant(identifier("mapKey", i), resolve(table))},`);
  const scope = Object.entries(dictionary.valueScope!).map(([field, owners]) => `    ${JSON.stringify(field)}: ${JSON.stringify(owners)},`);

  return `// ═══════════════════════════════════════════════════════════════════════════
// vocabulary-data.ts — ÜRETİLMİŞTİR, ELLE DEĞİŞTİRMEYİN / GENERATED, DO NOT EDIT
//
//   Kaynak / source: oz/ceviri/dil-sozlugu.json
//   Üretici / generator: node src/vocabulary-generate.ts
//   Her satır: asıl Türkçe sözcük → İngilizce yazımı. / Each line: canonical Turkish word → English spelling.
// ═══════════════════════════════════════════════════════════════════════════

type Table = Readonly<Record<string, string>>;

${constants.join("\n\n")}

export const VOCABULARY_DATA = {
  types: ${types},
  fields: ${fields},
  diagnosticIds: ${diagnostics},
${small.join("\n")}
  /** alan → kapalı değerleri / field → its closed values */
  values: {
${values.join("\n")}
  } as Readonly<Record<string, Table>>,
  /** alan → değerlerin geçerli olduğu tipler ("*" hepsi) / field → types on which the values are closed ("*" means all) */
  valueScope: {
${scope.join("\n")}
  } as Readonly<Record<string, readonly string[]>>,
  /** alan → dilin kendi harita anahtarları / field → map keys that belong to the language */
  mapKeys: {
${mapKeys.join("\n")}
  } as Readonly<Record<string, Table>>,
};
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = renderVocabularyData(JSON.parse(readFileSync(DICTIONARY_FILE, "utf8")) as Dictionary);
  let current = "";
  try { current = readFileSync(DATA_FILE, "utf8"); } catch { /* ilk üretim / first run */ }
  if (text === current) console.log("vocabulary-data.ts: güncel / up to date");
  else if (process.argv.includes("--check")) { console.error("vocabulary-data.ts: bayat / stale — node src/vocabulary-generate.ts"); process.exitCode = 1; }
  else { writeFileSync(DATA_FILE, text); console.log("vocabulary-data.ts: yazıldı / written"); }
}
