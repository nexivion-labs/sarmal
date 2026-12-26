// vocabulary.test.ts — iki dilin ortak sözlüğü (IKD-DIL-A01) / the shared vocabulary of both languages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DATA_FILE, DICTIONARY_FILE, renderVocabularyData } from "../src/vocabulary-generate.ts";
import { VOCABULARY_DATA as DATA } from "../src/vocabulary-data.ts";
import { ROOTS, canonicalOf, toLower, toUpper, valueTable, wordFor, wordTable, writtenForm } from "../src/vocabulary.ts";
import type { WordRole } from "../src/vocabulary.ts";
import { sozlukDegeri } from "../src/cevir.ts";
import { taniSicili } from "../src/tani-sicili.ts";
import { IKIZ_NOBET_METINLERI, KOK_YUZEYI_METINLERI } from "../src/tani-metinleri.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { foreignWords } from "../src/mixed-language.ts";

const TAXONOMY = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const dictionary = JSON.parse(readFileSync(DICTIONARY_FILE, "utf8"));

/** Her ad alanı ve çizelgesi. / Every namespace with its table. */
function namespaces(): [string, Readonly<Record<string, string>>][] {
  const { values, mapKeys, valueScope: _scope, ...flat } = DATA;
  return [...Object.entries(flat), ...Object.entries(values).map(([f, t]) => [`value ${f}`, t] as [string, typeof t]),
    ...Object.entries(mapKeys).map(([f, t]) => [`mapKey ${f}`, t] as [string, typeof t])];
}

test("üretilen veri sözlükle bayt bayt aynıdır / the generated data matches the dictionary byte for byte", () => {
  assert.equal(readFileSync(DATA_FILE, "utf8"), renderVocabularyData(dictionary), "node src/vocabulary-generate.ts");
  assert.equal(renderVocabularyData(dictionary), renderVocabularyData(structuredClone(dictionary)));
});

test("bir ad alanında her İngilizce sözcük tek bir Türkçe sözcüğe döner / one-to-one inside a namespace", () => {
  const problems: string[] = [];
  const all = namespaces();
  // Koşul kökü ve seçici birleşik çizelgelerdir. / The condition root and the selector are combined tables.
  all.push(["root", Object.fromEntries(ROOTS.toEn)], ["selector", Object.fromEntries(valueTable("kapsam")!.toEn)]);
  for (const [name, table] of all) {
    const seen = new Map<string, string>();
    for (const [tr, en] of Object.entries(table)) {
      if (en.trim() === "") problems.push(`${name}.${tr}: boş / empty`);
      if (seen.has(en)) problems.push(`${name}: ${en} ← ${seen.get(en)} · ${tr}`);
      if (en !== tr && Object.hasOwn(table, en)) problems.push(`${name}: ${en} aynı zamanda Türkçe bir sözcük / also a Turkish word`);
      seen.set(en, tr);
    }
  }
  assert.deepEqual(problems, []);
  assert.ok(all.length > 50, `yalnız ${all.length} ad alanı okundu`);
});

test("dosyaya yazılan her İngilizce ad belirteçleyicinin tek adıdır / every English word is one name token", () => {
  const written = [DATA.types, DATA.fields, DATA.keywords, DATA.contractWords, DATA.diagnosticIds, ...Object.values(DATA.values), ...Object.values(DATA.mapKeys)];
  const bad = written.flatMap((t) => Object.values(t)).filter((w) => !/^[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/u.test(w));
  assert.deepEqual(bad, []);
});

test("canlı tanı kimliklerinin hepsinin İngilizce yüzü vardır ve ölü kimlik yoktur / every live diagnostic id has an English face", () => {
  const live = new Set([...taniSicili(siniflamaYukle(TAXONOMY)), ...Object.keys(IKIZ_NOBET_METINLERI), ...Object.keys(KOK_YUZEYI_METINLERI)]);
  assert.deepEqual([...live].filter((id) => !DATA.diagnosticIds[id]), [], "İngilizcesi eksik / without English");
  assert.deepEqual(Object.keys(DATA.diagnosticIds).filter((id) => !live.has(id)), [], "ölü kimlik / not live");
});

test("sözlükten silinen bir sözcük üretilen veriyi değiştirir / a removed word changes the generated data", () => {
  for (const [section, key] of [["widget", "Adım"], ["parametre", "görev"], ["kenar", "bağımlı"], ["diagnosticIds", "eksik-alan"], ["keywords", "çağır"]] as const) {
    const less = structuredClone(dictionary);
    delete less[section][key];
    if (section === "kenar") delete less.parametre[key];
    assert.notEqual(renderVocabularyData(less), readFileSync(DATA_FILE, "utf8"), `${section}.${key}`);
  }
});

test("sözcüğün karşılığı rolüne bağlıdır / the meaning of a word depends on its role", () => {
  const cases: [string, WordRole, string | undefined, string][] = [
    ["Step", "type", undefined, "Adım"], ["Team", "type", undefined, "Takım"], ["id", "field", undefined, "kod"], ["dependsOn", "field", undefined, "bağımlı"],
    ["dependency", "field", undefined, "bağımlılık"], ["pending", "value", "durum", "beklemede"], ["open", "value", "durum", "açık"],
    ["public", "value", "görünürlük", "açık"], ["Step", "value", "kapsam", "Adım"], ["agent", "value", "kapsam", "etmen"], ["global", "value", "kapsam", "genel"],
    ["step", "root", undefined, "adım"], ["call", "keyword", undefined, "çağır"], ["displayName", "mapKey", "kişiler", "hitap"],
    ["unknown-type", "diagnostic", undefined, "bilinmeyen-tip"], ["unknown-type", "value", "tanı", "bilinmeyen-tip"], ["Purpose", "heading", undefined, "Amaç"],
    ["ARCHIVE", "fileSeal", undefined, "ARSIV"], ["workspace", "callWord", undefined, "calisma-alani"], ["check.errors", "stopCondition", undefined, "karne.hata"],
  ];
  for (const [english, role, field, turkish] of cases) {
    assert.equal(canonicalOf(english, role, field), turkish, `${role} ${english}`);
    assert.equal(canonicalOf(turkish, role, field), turkish, `${role} ${turkish}`);
    assert.equal(wordFor(turkish, role, "en", field), english, `${role} ${turkish} → en`);
    assert.equal(wordFor(turkish, role, "tr", field), turkish);
  }
});

test("tanınmayan sözcük uydurulmaz / an unknown word is never invented", () => {
  assert.equal(canonicalOf("Müşteri", "type"), undefined);
  assert.equal(canonicalOf("constructor", "field"), undefined, "nesne kalıtımı sızmaz / no prototype leak");
  assert.equal(wordFor("Müşteri", "type", "en"), "Müşteri");
  assert.equal(canonicalOf("pending", "value"), undefined, "alan verilmeden değer çözülmez / a value needs its field");
});

test("bir alanın değerleri yalnız kapalı olduğu tipte çözülür / values are closed only on their types", () => {
  assert.equal(canonicalOf("accept", "value", "karar", "Koşum"), "kabul");
  assert.equal(canonicalOf("accept", "value", "karar", "Karar"), undefined, "Karar tipinde `karar:` serbest metindir");
  assert.equal(wordTable("value", "ne"), undefined);
});

test("beklemede durumunun İngilizcesi pending'dir / beklemede is pending", () => {
  assert.equal(sozlukDegeri("durum", "beklemede", "en"), "pending");
});

test("harf kuralı adın dilini izler / letter case follows the language of the name", () => {
  assert.equal(toLower("INVOICE App", "en"), "invoice app");
  assert.equal(toLower("IŞIK", "tr"), "ışık");
  assert.equal(toUpper("title", "en"), "TITLE");
  assert.equal(toUpper("istek", "tr"), "İSTEK");
});

test("uzunluk dosyadaki yazımdan ölçülür / lengths come from the word in the file", () => {
  assert.equal(writtenForm({ ad: "bağımlı", written: "dependsOn" }), "dependsOn");
  assert.equal(writtenForm({ ad: "bağımlı" }), "bağımlı");
  assert.equal(writtenForm({ metin: "tamamlandı" }), "tamamlandı");
});

test("iki dil ölçeri öteki dilin sözcüğünü bulur / the mixed-language meter finds the words of the other language", () => {
  assert.deepEqual(foreignWords("Step \"STP-1\" has no `durum:` field.", "en"), ["durum"]);
  assert.deepEqual(foreignWords("The dosya bulunamadı.", "en"), ["dosya", "bulunamadı"]);
  assert.deepEqual(foreignWords("Step STP-A depends on a Step that does not exist; write `dependsOn: [ STP-B ]`.", "en"), []);
  assert.deepEqual(foreignWords("Adım \"ADM-1\" için `status:` alanı yazılmamış.", "tr"), ["status"]);
  assert.deepEqual(foreignWords("Adım \"ADM-1\" için `durum:` alanı yazılmamış.", "tr"), []);
  assert.deepEqual(foreignWords("The user wrote \"süt al\".", "en", ["süt al"]), []);
});
