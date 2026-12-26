// first-paint.test.ts — renkler ve çizgiler zamanında gelir ve yerinde kalır / colours and lines come in time and stay
//
//   Kusur: HTR-PLAN-DOSYASINDA-BAGLILIK-CIZGISI-VE-GEC-BOYAMA. Gerçek VS Code'da ölçüldü (2026-12-26): renk isteği denetim
//   turunun arkasında kaldığında renkler 4,5 saniye geç geliyordu; önünde kaldığında 1,2 saniyede geliyordu.
//   Measured in the real VS Code: colours came 4.5 seconds late when the request fell behind the audit round.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import { etkinlestir, geciciAlan, kabukTemizle, type EtkinEklenti, type EtkinlesmeSecenegi } from "./etkinlesme-kabugu.ts";

const open: EtkinEklenti[] = [];
after(() => { for (const e of open.splice(0)) e.kapat(); kabukTemizle(); });

const PLAN = 'Faz( kod: FAZ-A, ad: "a" ) {\n\n  Blok( kod: BLK-A, ad: "b" ) {\n    Adım( kod: ADM-A, ad: "c" ) {\n      görev: "d"\n    }\n\n  }\n}\n';
function start(options: Partial<EtkinlesmeSecenegi> = {}): { e: EtkinEklenti; file: string; second: string } {
  const folder = geciciAlan("sarmal-first-paint-");
  writeFileSync(join(folder, "x_anadizin.sar"), 'Proje( kod: PRJ-X, ad: "x" )\n');
  const file = join(folder, "a.sar"), second = join(folder, "b.sar");
  writeFileSync(file, PLAN);
  writeFileSync(second, PLAN);
  const e = etkinlestir({ klasorler: [folder], etkinDosya: file, ...options, ...(options.otherVisibleFiles ? { otherVisibleFiles: [second] } : {}) });
  open.push(e);
  return { e, file, second };
}
const roundDone = (e: EtkinEklenti): boolean => e.yuz!.sonGoruntuOzeti!() !== undefined;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

test("the audit round waits until the visible file has its colours", async () => {
  const { e } = start({ colorRequest: 900 });
  const provider = e.kayit.colorProviders[0]!, answer = provider.provideDocumentSemanticTokens.bind(provider);
  let asked = false;
  provider.provideDocumentSemanticTokens = (doc) => { asked = true; return answer(doc); };
  for (let i = 0; i < 1000 && !roundDone(e); i++) await sleep(5);
  assert.equal(roundDone(e), true);
  assert.equal(asked, true, "the round ran before VS Code asked for the colours; on a big project they come seconds late");
});

test("a window that never asks for colours still gets its audit round", async () => {
  const { e } = start({ colorRequest: false });
  await e.turBekle(6000);
});

test("a file open beside the active one is painted without a click", async () => {
  const { e, second } = start({ otherVisibleFiles: [""] });
  await e.turBekle();
  const kinds = (m: ReadonlyMap<string, readonly unknown[]>): string[] => [...m].filter(([, list]) => list.length).map(([type]) => type);
  const painters = [...e.kayit.dekorTurleri].filter(([, o]) => /border-radius|rgba\(199,146,234|linear-gradient\(rgba/u.test(JSON.stringify(o))).map(([type]) => type);
  const active = kinds(e.kayit.dekorlar).filter((t) => painters.includes(t));
  assert.ok(active.length >= 5, "capsules, tint and lines of the active file");
  assert.deepEqual(kinds(e.kayit.otherDecorations.get(second)!).filter((t) => painters.includes(t)), active);
});

test("a half-typed line wipes neither the lines nor the icons nor the colours", async () => {
  const { e, file } = start();
  await e.turBekle();
  await sleep(300);
  const drawn = (): number[] => [/contentIconPath/u, /├|╰/u].map((what) => [...e.kayit.dekorlar.values()].filter((list) => what.test(JSON.stringify(list))).length);
  const before = drawn();
  assert.deepEqual(before.map((n) => n > 0), [true, true]);
  e.belgeDuzenle(file, PLAN.replace('ad: "c"', 'ad: "c'));
  await sleep(500);
  assert.deepEqual(drawn(), before);

  let text = PLAN, version = 1;
  const doc = { uri: { fsPath: file, scheme: "file", toString: () => "file:///half-typed.sar" }, languageId: "sarmal", getText: () => text, get version() { return version; } };
  const colours = e.kayit.colorProviders[0]!;
  assert.ok(colours.provideDocumentSemanticTokens(doc)!.words.length > 5);
  text = PLAN.replace('ad: "c"', 'ad: "c'); version = 2;
  assert.throws(() => colours.provideDocumentSemanticTokens(doc), /busy/u);   // VS Code "busy" sözünde eldeki renkleri korur
});

/** Atıf bağlantılarının boyandığı aralıklar. / The ranges painted as links to a definition. */
const links = (e: EtkinEklenti): number => [...e.kayit.dekorTurleri]
  .filter(([, o]) => (o as { textDecoration?: string }).textDecoration === "underline").reduce((n, [type]) => n + (e.kayit.dekorlar.get(type)?.length ?? 0), 0);
const until = async (test: () => boolean, ms = 6000): Promise<boolean> => {
  for (const end = Date.now() + ms; Date.now() < end && !test(); ) await sleep(20);
  return test();
};

test("references to other files become links in the file that is open at the start, without an edit", async () => {
  const folder = geciciAlan("sarmal-first-links-");
  writeFileSync(join(folder, "x_anadizin.sar"), 'Proje( kod: PRJ-X, ad: "x" )\n');
  const file = join(folder, "a.sar");
  writeFileSync(file, 'Faz( kod: FAZ-A, ad: "a", takım: TAKIM-B ) { }\n');
  writeFileSync(join(folder, "b.sar"), 'Takım( kod: TAKIM-B, ad: "b" )\n');
  const e = etkinlestir({ klasorler: [folder], etkinDosya: file });
  open.push(e);
  assert.equal(await until(() => links(e) === 1), true, "TAKIM-B stayed plain text");
});

test("on a busy machine the round still waits for the colours", async () => {
  const { e } = start({ colorRequest: 3300 });
  const provider = e.kayit.colorProviders[0]!, answer = provider.provideDocumentSemanticTokens.bind(provider);
  let asked = false, roundFirst = false;
  provider.provideDocumentSemanticTokens = (doc) => { asked = true; roundFirst = roundDone(e); return answer(doc); };
  for (const end = Date.now() + 2500; Date.now() < end; ) { /* süreç dolu / the process is busy */ }
  assert.equal(await until(() => asked), true);
  assert.equal(roundFirst, false, "the limit ran out while the process was busy, and the round went first");
});

test("after the decorations of a changed file the pinned top lines are drawn again", async () => {
  for (const [firstRow, expected] of [[3, true], [0, false]] as const) {
    const { e, file } = start({ firstRow });
    await e.turBekle();
    await sleep(1200);
    let asked = 0, capsules = -1;
    const shape = [...e.kayit.dekorTurleri].filter(([, o]) => /border-radius/u.test(JSON.stringify(o))).map(([type]) => type);
    e.kayit.colorProviders[0]!.onDidChangeSemanticTokens!(() => { asked++; capsules = e.kayit.dekorlar.get(shape[0]!)!.length; });
    e.belgeDuzenle(file, PLAN.replace("}\n}\n", '}\n  Blok( kod: BLK-C, ad: "c" ) { }\n}\n'));
    await until(() => asked > 0, expected ? 6000 : 1500);
    assert.equal(asked > 0, expected, `first row ${firstRow}: VS Code redraws pinned lines only when it gets colours`);
    if (expected) assert.equal(capsules, 4, "asked before the capsules of the new text were painted");
  }
});

/** first-paint.ts ile bir büyük dosyanın editörü. / first-paint.ts with the editor of one big file. */
function bigFile(): { api: typeof import("../src/first-paint.ts"); editor: unknown; scrollTo(row: number): void } {
  const folder = geciciAlan("sarmal-first-paint-unit-");
  const src = join(dirname(fileURLToPath(import.meta.url)), "../src/first-paint.ts"), out = join(folder, "first-paint.cjs");
  const listeners = new Set<(e: unknown) => void>();
  const editor = { document: { languageId: "sarmal", lineCount: 8000 }, visibleRanges: [{ start: { line: 0 }, end: { line: 40 } }] };
  (globalThis as Record<string, unknown>).__FIRST_PAINT_VSCODE__ = {
    window: {
      activeTextEditor: editor, visibleTextEditors: [editor],
      onDidChangeTextEditorVisibleRanges: (run: (e: unknown) => void) => { listeners.add(run); return { dispose: () => listeners.delete(run) }; },
    },
    workspace: { getConfiguration: () => ({ get: () => undefined }) },
  };
  writeFileSync(join(folder, "vscode.cjs"), "module.exports = globalThis.__FIRST_PAINT_VSCODE__;\n");
  esbuild.buildSync({ entryPoints: [src], bundle: true, format: "cjs", platform: "node", outfile: out, alias: { vscode: join(folder, "vscode.cjs") }, logLevel: "error" });
  const scrollTo = (row: number): void => {
    editor.visibleRanges = [{ start: { line: row }, end: { line: row + 40 } }];
    for (const run of [...listeners]) run({ textEditor: editor });
  };
  return { api: createRequire(import.meta.url)(out), editor, scrollTo };
}

test("rows that come on screen before a big file is painted are painted at once", async () => {
  const { api, editor, scrollTo } = bigFile();
  const painted: Array<string> = [];
  api.paintScreenFirst(editor as never, (_e, rows) => { painted.push(rows ? `${rows.from}-${rows.to}` : "all"); });
  scrollTo(3000);
  assert.deepEqual(painted, ["-50-90", "2950-3090"]);
  api.colorsServed((editor as { document: never }).document, true);
  await api.firstPaint();
  assert.deepEqual(painted, ["-50-90", "2950-3090", "all"], "the round must also wait for the decorations of the whole file");
  scrollTo(5000);
  assert.equal(painted.length, 3, "a painted file is not painted again on every scroll");
});

test("links to files and decisions are searched after the colours", async () => {
  const { e, file } = start({ colorRequest: 700 });
  const provider = e.kayit.colorProviders[0]!, answer = provider.provideDocumentSemanticTokens.bind(provider);
  let coloured = false;
  provider.provideDocumentSemanticTokens = (doc) => { coloured = true; return answer(doc); };
  const lines = PLAN.split("\n");
  const doc = { uri: { fsPath: file, scheme: "file", toString: () => "file:///links.sar" }, languageId: "sarmal", version: 1,
    getText: () => PLAN, lineCount: lines.length, lineAt: (n: number) => ({ text: lines[n] }) };
  assert.ok(e.kayit.linkProviders.length >= 2);
  await Promise.all(e.kayit.linkProviders.map(async (links) => {
    await links.provideDocumentLinks(doc);
    assert.equal(coloured, true, "the search for links ran before the colours of the file");
  }));
});

test("findings from other files move with the text until the next round", async () => {
  const { e, file } = start({ ayarlar: { sorunlarPaneli: true } });   // Fazın bir Projenin altında durmadığını yalnız tam tur bilir / only the full round knows that no Project holds the Phase
  await e.turBekle();
  const rows = (): number[] => (e.kayit.tanilar.get(file) ?? []).filter((t) => /Proje kökünün altında/u.test(t.message)).map((t) => t.range.start.line).sort((a, b) => a - b);
  const before = rows();
  assert.ok(before.length > 0, "the full round reports them");
  e.belgeDuzenle(file, `\n\n${PLAN}`);
  assert.deepEqual(rows(), before.map((row) => row + 2));
});
