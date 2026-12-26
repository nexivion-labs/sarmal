// editor-lines.test.ts — çizgi, etiket, kapsül ve satır sonu imleri yerinde durur / lines, labels, capsules and marks stay in place
//
//   Kusurlar 2026-12-26'da gerçek VS Code'da görüldü: ayrıştırılamayan dosyada kapanış etiketleri başka satırlara sıçrıyor,
//   bağlantı çizgisi boş satırlarda kesiliyor, cümle içindeki sözcükler kapsül alıyor, simge değer sütununu itiyor ve
//   "uyarı" sözcüğü hata cümlesinin sonuna yapışıyordu.
//   Seen in the real VS Code: closing labels jumped to other rows while the file did not parse, the connection line broke at
//   empty rows, words inside sentences got capsules, an icon pushed the value column, and "warning" stuck to an error.
import "./dil-kur.ts";
import { test, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { kabuk } from "./kabuk-kur.ts";
import { EventEmitter, Range, SahteEditor, window, Uri, type Position } from "./vscode-sahtesi.ts";
import { LiveDocument } from "./editor-simulation.ts";
import { rowAfterEdit, gridAfterEdit, outsideTexts } from "../src/dallar-cekirdek.ts";

// Timers are set before the modules are loaded; the pulse then runs only when a test says so.
mock.timers.enable({ apis: ["setTimeout", "setInterval"] });

const vscode = await import("vscode");
const scrolled = new EventEmitter<unknown>(), diagnosed = new EventEmitter<unknown>();
const shell = window as unknown as Record<string, unknown>;
shell["onDidChangeTextEditorVisibleRanges"] = scrolled.event;
(vscode.languages as unknown as Record<string, unknown>)["onDidChangeDiagnostics"] = diagnosed.event;
type Mark = { range: Range; renderOptions?: { after?: { contentText?: string } } };
type Kind = { key: number; options: Record<string, { before?: unknown; contentText?: string } | undefined>; dispose(): void };
let kinds = 0;
shell["createTextEditorDecorationType"] = (options: Record<string, unknown>): Kind => ({ key: ++kinds, options: options as Kind["options"], dispose() {} });

const { dallarKaydi } = await import("../src/dallar.ts");
const { camBoya } = await import("../src/cam.ts");
const { satiriciKaydi } = await import("../src/satirici.ts");
const { kuzeyYildiziKaydi } = await import("../src/yildiz.ts");
const { FIELD_ICON_BOX, eksenDekorKaydi, parametreDekorKaydi } = await import("../src/simge-cizelgesi.ts");
const { sorunKaynaginiBagla } = await import("../src/sorun-tanilari.ts");

/** Satır bilgisini ve basılan dekorları VS Code gibi veren belge ile editör. / Answers like VS Code and keeps the decorations. */
class Doc extends LiveDocument {
  override lineAt(n: number | Position) {
    const line = super.lineAt(n), lead = line.text.length - line.text.trimStart().length;
    if (line.lineNumber >= this.lineCount) throw new Error("Illegal value for `line`");
    return { ...line, range: new Range(line.lineNumber, 0, line.lineNumber, line.text.length), isEmptyOrWhitespace: !line.text.trim(), firstNonWhitespaceCharacterIndex: lead };
  }
}
class Editor extends SahteEditor {
  readonly drawn = new Map<Kind, Mark[]>();
  visibleRanges = [new Range(0, 0, 200, 0)];
  override setDecorations(kind?: Kind, marks?: readonly unknown[]): void {
    this.drawn.set(kind!, marks!.map((m) => (m instanceof Range ? { range: m } : m) as Mark));
  }
  marks(pick: (mark: Mark, kind: Kind) => boolean): Mark[] { return [...this.drawn].flatMap(([kind, marks]) => marks.filter((m) => pick(m, kind))); }
}
let count = 0;
function show(text: string): { doc: Doc; editor: Editor } {
  const doc = new Doc(`/x/lines-${++count}.sar`, text), editor = new Editor(doc);
  window.visibleTextEditors = [editor];
  kabuk.etkinEditor = editor;
  return { doc, editor };
}
const subscriptions: { dispose(): void }[] = [];
const context = { subscriptions, extensionUri: Uri.file("/x") } as never;
afterEach(() => { for (const s of subscriptions.splice(0)) s.dispose(); });
const insert = (doc: Doc, line: number, character: number, newText: string): void =>
  doc.change([{ range: new Range(line, character, line, character), newText, text: newText } as never]);

const WORDS = { tr: { step: "Adım", block: "Blok", id: "kod", name: "ad", task: "görev" }, en: { step: "Step", block: "Block", id: "id", name: "name", task: "task" } };
const plan = (w: typeof WORDS.tr): string => [
  `${w.block}( ${w.id}: BLK-A, ${w.name}: "b" ) {`, "", `  ${w.step}( ${w.id}: ADM-A, ${w.name}: "c" ) {`, "   ", `    ${w.task}: "d"`, "", "", "  }", "", `  ${w.step}( ${w.id}: ADM-B )`, "}", ""].join("\n");

for (const lang of ["tr", "en"] as const) {
  test(`${lang}: closing labels stay on their braces while the file does not parse`, () => {
    const w = WORDS[lang];
    const { doc, editor } = show(plan(w));
    dallarKaydi(context);
    const labels = (): [string, string][] => editor.marks((m) => /‹/u.test(m.renderOptions?.after?.contentText ?? ""))
      .map((m) => [doc.lineAt(m.range.start.line).text.trim(), m.renderOptions!.after!.contentText!.trim()]);
    const both: [string, string][] = [["}", `‹ ${w.step} ADM-A`], ["}", `‹ ${w.block} BLK-A`]];
    const scroll = (): void => { scrolled.fire({ textEditor: editor }); mock.timers.tick(100); };
    assert.deepEqual(labels(), both);
    insert(doc, 4, doc.lineAt(4).text.length, '\n  "');   // yarım dizgi ve yeni satır / half a string on a new row
    scroll();
    assert.deepEqual(labels(), both);
    insert(doc, 0, 0, "\n\n");
    scroll();
    assert.deepEqual(labels(), both);
    const inner = doc.metin.split("\n").findIndex((l) => l === "  }");
    doc.change([{ range: new Range(inner, 2, inner, 3), newText: "", text: "" } as never]);
    scroll();
    assert.deepEqual(labels(), both.slice(1), "the label of a deleted brace goes");
  });

  test(`${lang}: the connection line has a background on every empty row it passes`, () => {
    const { editor } = show(plan(WORDS[lang]));
    dallarKaydi(context);
    const rows = new Set(editor.marks((_, kind) => /linear-gradient/u.test(String(kind.options["backgroundColor"])))
      .flatMap(({ range }) => Array.from({ length: range.end.line - range.start.line + 1 }, (_, i) => range.start.line + i)));
    assert.deepEqual([...rows].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  });
}

test("the icons stay on their words while the file does not parse", () => {
  const { doc, editor } = show(plan(WORDS.en));
  eksenDekorKaydi(context, vscode as never);
  parametreDekorKaydi(context, vscode as never);
  const words = (): string[] => editor.marks((m) => Boolean((m.renderOptions as { dark?: { before?: unknown } } | undefined)?.dark?.before)).map((m) => doc.getText(m.range)).sort();
  assert.deepEqual(words(), ["Block", "Step", "Step", "task"]);
  editor.drawn.clear();   // geç varan çizim: yeniden basılmayan im yanlış satırda kalırdı / whatever is not drawn again would stay wrong
  insert(doc, 0, doc.lineAt(0).text.length, '\n  "\n\n');
  insert(doc, 0, 0, "\n");
  mock.timers.tick(400);
  assert.deepEqual(words(), ["Block", "Step", "Step", "task"]);
});

test("a mark at the end of a line follows insertions, joins and deletions", () => {
  const change = (a: number, b: number, c: number, d: number, text: string) => ({ range: { start: { line: a, character: b }, end: { line: c, character: d } }, text });
  const mark = { line: 5, character: 3 };
  assert.equal(rowAfterEdit(mark, [change(5, 3, 5, 3, "\n")]), 5);
  assert.equal(rowAfterEdit(mark, [change(5, 2, 5, 2, "\n\n")]), 7);
  assert.equal(rowAfterEdit(mark, [change(4, 1, 5, 0, "")]), 4);
  assert.equal(rowAfterEdit(mark, [change(8, 0, 9, 0, ""), change(1, 0, 1, 0, "a\nb\n")]), 7);
  assert.equal(rowAfterEdit(mark, [change(5, 0, 6, 0, "")]), undefined);
});

test("the lines follow the text while the file does not parse, and go on through new rows", () => {
  const before = ["B {", "  A", "", "  C", "}"], cell = (glyph: string) => new Map([[0, glyph]]);
  const grid = new Map([[1, cell("├")], [2, cell("│")], [3, cell("└")]]);
  const edit = (line: number, character: number, toLine: number, toCharacter: number, text: string): string => {
    const at = (l: number, c: number): number => before.slice(0, l).join("\n").length + (l ? 1 : 0) + c;
    const all = before.join("\n"), after = (all.slice(0, at(line, character)) + text + all.slice(at(toLine, toCharacter))).split("\n");
    const next = gridAfterEdit(grid, [{ range: { start: { line, character }, end: { line: toLine, character: toCharacter } }, text }], (row) => after[row] ?? "");
    return after.map((_, row) => next.get(row)?.get(0) ?? ".").join("");
  };
  assert.equal(edit(1, 3, 1, 3, "x"), ".├│└.");
  assert.equal(edit(1, 3, 1, 3, "\n\n"), ".├│││└.");
  assert.equal(edit(3, 2, 3, 2, "\n  "), ".├││└.");   // yazının önünde Enter / Enter before the text
  assert.equal(edit(3, 3, 3, 3, "\n"), ".├│└..");
  assert.equal(edit(1, 3, 2, 0, ""), ".├└.");
});

test("capsules sit on code only, never on words inside sentences, comments or document blocks", () => {
  const { doc, editor } = show([
    'Hatırlatıcı( kod: H, ne: "KARAR (yetki), kabul: Adımına (bak) \\" ŞERHİ (x)", dosya: "a (b).ts" ) {   // Blok( kod: X )',
    '  ne: """', '  KAPANIŞ (bir), sınır: iki', '  """, görev: "x"', "  -->|", "  Faz (belge), ne: x", "  |<--", "}"].join("\n"));
  camBoya(editor as never);
  const capsules = editor.marks((_, kind) => /box-shadow/u.test(String(kind.options["textDecoration"]))).map(({ range }) => doc.getText(range));
  assert.deepEqual(capsules.sort(), ["Hatırlatıcı", "kod", "ne", "dosya", '"a (b).ts"', "ne", "görev"].sort());
});

test("a half-typed string hides only its own row", () => {
  assert.deepEqual(outsideTexts(['ne: "yarım', "Adım( kod: A )"]), ["ne:       ", "Adım( kod: A )"]);
});

test("a field icon takes no room, so the value column stays straight", () => {
  const em = (s: string): number => Number.parseFloat(s) || 0;
  const [, right, , left] = FIELD_ICON_BOX.margin.split(" ");
  assert.ok(Math.abs(em(FIELD_ICON_BOX.width) + em(right!) + em(left!)) < 1e-9);
});

test("a line with an error shows only its message; a warning shows its icon and message, and both move with the text", () => {
  const { doc, editor } = show("a\nb\nc\nd\n");
  let found = [["error", 1, "Error"], ["warning", 1, "Warning"], ["only a warning", 2, "Warning"], ["promotion", 3, "Warning", "beceri-terfisi"]] as [string, number, "Error" | "Warning", string?][];
  const source = sorunKaynaginiBagla(() => found.map(([message, row, severity, code]) =>
    ({ message, code, source: "Sarmal", severity: vscode.DiagnosticSeverity[severity], range: new Range(row, 0, row, 1) }) as never));
  satiriciKaydi(context);
  kuzeyYildiziKaydi(context);
  const badges = (): [string, string | undefined][] => editor.marks((_, kind) => Boolean(kind.options["dark"]?.before))
    .map((m) => [doc.lineAt(m.range.start.line).text, [...editor.drawn].find(([, marks]) => marks.includes(m))![0].options["after"]?.contentText]);
  const errors = (): string[] => editor.marks((m) => /error/u.test(m.renderOptions?.after?.contentText ?? "")).map((m) => doc.lineAt(m.range.start.line).text);
  const quiet: [string, string | undefined][] = [["c", undefined], ["d", undefined]];
  const pulse = (): void => mock.timers.tick(750);
  assert.deepEqual([badges().sort(), errors()], [quiet, ["b"]]);
  insert(doc, 0, 0, "new\nrows\n");
  for (let i = 0; i < 3; i++) { pulse(); assert.deepEqual([badges().sort(), errors()], [quiet, ["b"]]); }
  found = [["gone", 400, "Warning"]];   // dosya kısaldı, tanı henüz eski / the file became shorter, the diagnostic is still old
  source.dispose();
  const late = sorunKaynaginiBagla(() => found.map(([message, row]) => ({ message, source: "Sarmal", severity: vscode.DiagnosticSeverity.Warning, range: new Range(row, 0, row, 1) }) as never));
  assert.doesNotThrow(() => { diagnosed.fire(undefined); pulse(); });
  late.dispose();
});
