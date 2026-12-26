// raw-word.test.ts — dosyanın diline kör kod geri gelmesin (IKD-EDT-A01) / code that is blind to the language of the file
//
//   İki kusur türü ölçülür: ① dosyadaki sözcüğün uzunluğunu asıl adla ölçmek (`bağımlı` 7, `dependsOn` 9 harf), ② dil
//   sözcüğünü düzenli ifadeyle aramak (`/durum:/` İngilizce dosyada hiçbir şey bulmaz).
//   Two faults: ① measuring a word of the file by its canonical name, ② searching a word of the language with a
//   regular expression, which finds nothing in an English file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { VOCABULARY_DATA as DATA } from "../../cekirdek/src/vocabulary-data.ts";

const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
const SRC = fileURLToPath(new URL("../src/", import.meta.url));

/** Türkçesi İngilizcesinden ayrı olan her dil sözcüğü. / Every word whose Turkish and English differ. */
const WORDS = new Set([DATA.types, DATA.fields, DATA.keywords, ...Object.values(DATA.values)]
  .flatMap((table) => Object.entries(table as Record<string, string>)).filter(([tr, en]) => tr !== en).map(([tr]) => tr));

interface Fault { rule: "length" | "regex"; line: number; text: string }
export function faults(name: string, source: string): Fault[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true);
  const out: Fault[] = [];
  const note = (rule: Fault["rule"], node: import("typescript").Node): void => {
    out.push({ rule, line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: node.getText().slice(0, 80) });
  };
  const visit = (node: import("typescript").Node): void => {
    if (ts.isPropertyAccessExpression(node) && node.name.text === "length" && /\.(?:ad|metin)[!?]*$/u.test(node.expression.getText())) note("length", node);
    if (node.kind === ts.SyntaxKind.RegularExpressionLiteral
      && (node.getText().replace(/\\[pP]\{\w+\}|\\./gu, " ").replace(/\[[^\]]*\]/gu, " ").match(/[\p{L}]+(?:-[\p{L}]+)*/gu) ?? []).some((w) => WORDS.has(w))) note("regex", node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

/**
 * 2026-12-26'da kalan yerler; her birinin sahibi başka bir Adımdır (IKD-EDT-A02, A03, A05). Sayı yalnız AZALABİLİR; dosya
 * temizlenince satırı silinir. / Spots left on 2026-12-26; other steps own them. A count may only go down.
 */
const LEFT: Readonly<Record<string, number>> = {
  // Dil sözcüğü değil: dosya adı, serbest metin, görünüm kimliği. / No words of the language: a file name, free text, a view id.
  "durum-cekirdek.ts": 1, "panel-cekirdek.ts": 1,
  // İkisi öyle (onay metni, sunum kısaltması), üçü değil. / Two of these are free text, three are not.
  "onay-cekirdek.ts": 5,
  "duzeltme.ts": 6, "ipucu-cekirdek.ts": 4, "katla.ts": 1, "takdir.ts": 1, "tamamlama.ts": 1,
  "yolharitasi-cekirdek.ts": 1, "yolharitasi.ts": 1, "yuzey-cekirdek.ts": 2,
};

test("no source file measures a written word by its canonical name or searches it with a regular expression", () => {
  const found: Record<string, Fault[]> = {};
  for (const name of readdirSync(SRC).filter((n) => n.endsWith(".ts") && n !== "gomulu-kanon.ts").sort()) {
    const list = faults(name, readFileSync(SRC + name, "utf8"));
    if (list.length > (LEFT[name] ?? 0)) found[name] = list;
  }
  assert.deepEqual(found, {}, "use writtenForm(x).length, or read the tree instead of the text");
});

test("the test itself sees both faults", () => {
  assert.deepEqual(faults("x.ts", 'const a = p.ad.length; const b = v.metin?.length; const c = /durum:\\s*/u; const d = /[a-z]+/; const e = name.length;').map((f) => f.rule), ["length", "length", "regex"]);
});
