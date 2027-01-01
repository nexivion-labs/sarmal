// ═══════════════════════════════════════════════════════════════════════════
// quick-fix-language.test.ts — hızlı düzeltme iki dilde / quick fixes in both languages
//
//   Kural: cümle okuyanın, ad dosyanın dilindedir (IKD-EDT-A02).
//   The rule: sentences follow the reader, names follow the file.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { HEAD, open, yuzeyDiliniAyarla } from "./assist-fixture.ts";
import { Position, Range } from "./vscode-sahtesi.ts";
import type { CodeAction, SahteBelge } from "./vscode-sahtesi.ts";
import { canonicalOf } from "../../cekirdek/src/vocabulary.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { foreignWords } from "../../cekirdek/src/mixed-language.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { noktaliVirgulMaddele } from "../src/katla.ts";

const { duzeltmeSaglayici } = await import("../src/duzeltme.ts");
const { CLOSE_STEP_COMMAND } = await import("../src/step-closing-panel.ts");
const { sorunKaynaginiBagla } = await import("../src/sorun-tanilari.ts");

const fixes = (text: string, line: number, reader: Lang, diagnostic?: { code: string; message: string; start: number; end: number }): { doc: SahteBelge; actions: CodeAction[] } => {
  yuzeyDiliniAyarla(reader);
  const doc = open(text) as SahteBelge & { lineAt(n: number): { text: string; lineNumber: number; range: Range } };
  const lines = text.split("\n");
  doc.lineAt = ((n: number | Position) => { const i = typeof n === "number" ? n : n.line; return { text: lines[i] ?? "", lineNumber: i, range: new Range(i, 0, i, (lines[i] ?? "").length) }; }) as never;
  const link = sorunKaynaginiBagla(() => diagnostic
    ? [{ ...diagnostic, source: "Sarmal", range: new Range(line, diagnostic.start, line, diagnostic.end) }] as never : []);
  try { return { doc, actions: duzeltmeSaglayici(() => reader).provideCodeActions(doc as never, new Range(line, 0, line, 0) as never, undefined as never, undefined as never) as never }; }
  finally { link.dispose(); }
};
/** Eylemin metne uygulanmış hâli. / The text after the action. */
function applied(text: string, action: CodeAction): string {
  const lines = text.split("\n");
  for (const p of action.edit!.parcalar) {
    const [from, to] = p.konum instanceof Range ? [p.konum.start, p.konum.end] : [p.konum, p.konum];
    const joined = lines.join("\n"), at = (q: Position): number => lines.slice(0, q.line).reduce((n, l) => n + l.length + 1, 0) + q.character;
    return joined.slice(0, at(from)) + p.metin + joined.slice(at(to));
  }
  return text;
}
const LONG = "a sentence that is long enough to be folded because it does not fit into one line of the editor at all, so it is folded";

test("ampul: metin yazan her düzeltme İngilizce dosyada çıkar ve İngilizce yazar", () => {
  const cases: Array<[string, string, number, Parameters<typeof fixes>[3], RegExp]> = [
    ["durum başla", `${HEAD}Step( id: STP-TWO, status: pending )`, 1, undefined, /STP-TWO, status: in-progress \)/u],
    ["özet", `${HEAD}Decision( id: DEC-A,\n          what: "x" )`, 1, undefined, /DEC-A,\n {10}summary: "TODO: explain/u],
    ["madde", `${HEAD}Step( id: STP-TWO ) {\n  boundary: "one; two"\n}`, 2, undefined, /boundary: \[\n {4}"one",\n {4}"two"\n {2}\]/u],
    ["katla", `${HEAD}Step( id: STP-TWO ) {\n  what: "${LONG}",\n}`, 2, undefined, /what: """\n/u],
    ["tablo", `${HEAD}-->|\n| a | b |\n|---|---|\n| long cell | c |\n|<--`, 2, undefined, /\| a {9}\| b {3}\|/u],
    ["terfi", `${HEAD}Memory( id: BLK-X, what: "y" )\n`, 1, { code: "skill-promotion", message: "x", start: 0, end: 7 }, /\nSkill\( id: BCR-X, provides: YTN-TODO, stack: universal,\n {7}when: /u],
    ["tip adı", `${HEAD}Stpe( id: STP-TWO )`, 1, { code: "unknown-type", message: "x", start: 0, end: 5 }, /\nStep\( id: STP-TWO \)/u],
  ];
  assert.equal(canonicalOf("skill-promotion", "diagnostic"), "beceri-terfisi", "sözlükte tanının İngilizcesi değişti");
  for (const [name, text, line, diagnostic, expected] of cases) {
    const { actions } = fixes(text, line, "en", diagnostic);
    const done = actions.map((a) => applied(text, a)), hit = done.find((t) => expected.test(t));
    assert.ok(hit, `${name}: beklenen düzeltme çıkmadı: ${done.join("\n---\n") || "eylem yok"}`);
    assert.deepEqual(foreignWords(hit, "en"), [], name);
    assert.equal(translateText(hit, "en").changed, 0, `${name}: dosyaya Türkçe sözcük yazıldı`);
  }
});

test("ampul: Adımı tamamlamak metni yazmaz, kapanış kapısının komutunu çağırır / completing a Step calls the closing gate and writes nothing", () => {
  const cases: Array<[Lang, string, string, RegExp]> = [
    ["en", `${HEAD}Step( id: STP-TWO, status: in-progress )`, "STP-TWO", /^Complete the Step/u],
    ["tr", "Adım( kod: ADM-BIR, durum: beklemede )\nAdım( kod: ADM-IKI, durum: geliştirmede )", "ADM-IKI", /^Adımı tamamla/u],
  ];
  for (const [reader, text, id, title] of cases) {
    const { doc, actions } = fixes(text, 1, reader), action = actions.find((a) => title.test(a.title));
    assert.ok(action, actions.map((a) => a.title).join(" · "));
    assert.equal(action.edit, undefined, "ampul tamamlandı durumunu doğrudan yazamaz / the bulb may not write done itself");
    assert.equal(action.command?.command, CLOSE_STEP_COMMAND);
    assert.deepEqual(action.command?.arguments, [doc.uri, id]);
  }
  // Kod okunamıyorsa kapıya gidecek bir Adım yoktur. / Without an id there is no Step for the gate.
  assert.equal(fixes("Step( status: in-progress )", 0, "en").actions.some((a) => a.command), false);
});

test("ampul: Türkçe dosyada Türkçe yazar ve tip adını düzeltirken parantezi silmez", () => {
  const text = "Adım( kod: ADM-BIR, durum: beklemede )\nAdm( kod: ADM-IKI )";
  assert.match(applied(text, fixes(text, 0, "tr").actions[0]), /durum: geliştirmede/u);
  const { actions } = fixes(text, 1, "tr", { code: "bilinmeyen-tip", message: 'Bunu mu demek istedin: "Adım"?', start: 0, end: 4 });
  assert.equal(applied(text, actions[0]).split("\n")[1], "Adım( kod: ADM-IKI )");
});

test("madde listesi: iki dilde de aynı biçim, alan adı dosyadaki gibi", () => {
  assert.equal(noktaliVirgulMaddele('  task: "a; b",'), '  task: [\n    "a",\n    "b"\n  ],');
  assert.equal(noktaliVirgulMaddele('  görev: "a; b",'), '  görev: [\n    "a",\n    "b"\n  ],');
});
