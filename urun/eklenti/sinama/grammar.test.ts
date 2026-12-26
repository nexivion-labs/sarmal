// grammar.test.ts — dilbilgisi iki dilde aynı renk sınıflarını verir (IKD-EDT-A01) / the grammar gives the same scopes in both languages
//
//   Kısıtlı Modda renkleri yalnız dilbilgisi verir; o yol ağaca hiç uğramaz.
//   In Restricted Mode the grammar is the only source of colour; that path never touches the tree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { VOCABULARY_DATA } from "../../cekirdek/src/vocabulary-data.ts";
import { everyWord } from "../../cekirdek/sinama/bilingual-fixture.ts";
import { DEFAULTS, generateGrammar } from "../arac/grammar-generate.mjs";
import { tokenize } from "./textmate-mini.ts";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const FILES: Record<string, string> = {
  "every word of the vocabulary": everyWord("tr"),
  "plan": read("is/plan/faz/8_arac_koprusu.sar"),
  "long plan": read("is/plan/faz/6_iki_dil.sar"),
  "root file": read("sarmal_anadizin.sar"),
  "law": read("yasa/kanon/mim.sar"),
};
const GRAMMAR = readFileSync(DEFAULTS.grammar, "utf8");

test("the grammar on disk is the one the vocabulary generates", () => {
  assert.equal(generateGrammar(readFileSync(DEFAULTS.dictionary, "utf8"), GRAMMAR), GRAMMAR, "run: node arac/grammar-generate.mjs");
});

test("a missing English word stops the generator", () => {
  const dictionary = JSON.parse(readFileSync(DEFAULTS.dictionary, "utf8"));
  delete dictionary.keywords["çağır"].en;
  assert.throws(() => generateGrammar(JSON.stringify(dictionary), GRAMMAR), /çağır/u);
});

for (const [name, source] of Object.entries(FILES)) test(`${name}: the grammar gives the same scopes in the same order`, () => {
  const scopes = (text: string): string[] => tokenize(GRAMMAR, text).map((p) => `${p.line} ${p.scopes}`);
  const turkish = scopes(source), english = scopes(translateText(source, "en").text);
  const first = turkish.findIndex((s, i) => s !== english[i]);
  assert.equal(first === -1 ? undefined : `${english[first]} instead of ${turkish[first]}`, undefined);
  assert.equal(english.length, turkish.length);
});

test("call, Type, Rule, and, or, not are keywords; `not:` stays a field", () => {
  const scope = (text: string, word: string): string | undefined => tokenize(GRAMMAR, text).find((p) => p.text.trim() === word)?.scopes;
  const { keywords } = VOCABULARY_DATA;
  for (const word of ["çağır", "Tip", "Kural"]) assert.equal(scope(`${keywords[word]} X`, keywords[word]!), "keyword.control.sar");
  for (const word of ["ve", "veya", "değil"]) assert.equal(scope(`a ${keywords[word]} b`, keywords[word]!), "keyword.operator.logical.sar");
  assert.equal(scope('Adım( kod: X, not: "a" )', "not"), "variable.parameter.sar");
});
