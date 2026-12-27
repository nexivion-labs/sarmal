// language-on-save.test.ts — kaydetme, yazma ve başka programların yazdığı dosya (IKD-EDT-A04)
//   Saving, typing and files changed by other programs.
import { after, afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { kabuk, kabukSifirla, Uri } from "./kabuk-kur.ts";
import { workspace } from "./vscode-sahtesi.ts";
import { closeEditors, openDocument, showDocument } from "./editor-simulation.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";

const { LanguageSwitch } = await import("../src/language-switch.ts");
const { languageOnSave, QUIET_MS } = await import("../src/language-on-save.ts");
const { projectsAround } = await import("../src/language-project.ts");
const { bicimAskisi } = await import("../src/bicimlendir.ts");

const temporary = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-save-")));
after(() => { rmSync(temporary, { recursive: true, force: true }); });
const ROOT_TR = `Proje( kod: P, ad: "Deneme", ne: "kök" )\n`, ROOT_EN = translateText(ROOT_TR, "en").text;
const EN_FILE = `Phase( id: F1, name: "bir" ) {\n  Step( id: A1, status: pending, what: "durum: tamamlandı cümlesi" )\n}\n`;
const listeners: { dispose(): unknown }[] = [];
let number = 0, storage = "";
const measured: string[] = [];

/** `follow`: dosyalar çevrilmiş ve proje dili izliyor. / The files were translated and the project follows the language. */
function open(root: string, file: string, follow?: Lang): { path: string; root: string } {
  const folder = join(temporary, `p${++number}`), path = join(folder, "work/plan.sar");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(join(folder, root === ROOT_EN ? "p_main.sar" : "p_anadizin.sar"), root);
  writeFileSync(path, file);
  workspace.workspaceFolders = [{ uri: Uri.file(folder), name: "p", index: 0 }];
  storage = join(temporary, `storage${number}`);
  const languages = new LanguageSwitch({ language: () => "en", storage, filter: { refresh: async (_: unknown, paths: string[]) => { measured.push(...paths); } } as never });
  if (follow) languages.choices.write(projectsAround(path, [folder])[0]!, { answer: "follow", original: "tr", places: { [folder]: { language: follow } } });
  listeners.push(languages, languageOnSave(languages, storage));
  return { path, root: folder };
}
beforeEach(() => { kabukSifirla(); closeEditors(); mock.timers.enable({ apis: ["setTimeout"] }); });
afterEach(() => { for (const l of listeners.splice(0)) l.dispose(); mock.timers.reset(); });
const settle = async (): Promise<void> => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
const quiet = async (ms: number): Promise<void> => { mock.timers.tick(ms); await settle(); };

test("a Turkish word typed in an English file is English after the save; the sentence stays; no dialog appears", async () => {
  const { path } = open(ROOT_EN, EN_FILE), doc = openDocument(path, { show: true });
  const typed = EN_FILE.replace("pending,", "tamamlandı,").replace("\n}\n", "\n  Adım( kod: A2, durum: beklemede, ne: \"durum\" )\n}\n");
  doc.change([{ range: { start: { line: 0, character: 0 }, end: { line: 3, character: 0 } } as never, newText: typed }]);
  for (const reason of [1, 2]) await doc.save(reason);            // elle ve otomatik kayıt / by hand and autosave
  assert.equal(doc.getText(), `Phase( id: F1, name: "bir" ) {\n  Step( id: A1, status: done, what: "durum: tamamlandı cümlesi" )\n  Step( id: A2, status: pending, what: "durum" )\n}\n`);
  assert.equal(readFileSync(path, "utf8"), doc.getText());
  assert.deepEqual([kabuk.bilgiler, kabuk.uyarilar, kabuk.hatalar], [[], [], []]);
});

test("a pure Turkish file and a broken file are saved as they are", async () => {
  const text = `Adım( kod: A1, durum: beklemede, ne: "Step and status" )\n`;
  for (const content of [text, `Step( id: A1, durum: beklemede, what: "open )\n`]) {
    const { path } = open(ROOT_TR, content), doc = openDocument(path, { show: true });
    doc.isDirty = true;
    await doc.save();
    assert.equal(doc.getText(), content);
  }
});

test("a file translated in the editor and undone gets the chosen language again at the next save", async () => {
  const turkish = translateText(EN_FILE, "tr").text, { path } = open(ROOT_EN, EN_FILE, "en"), doc = openDocument(path, { text: turkish, dirty: true, show: true });
  await doc.save();
  assert.equal(doc.getText(), EN_FILE);
});

test("a file in a project that said keep stays in its own language", async () => {
  const turkish = translateText(EN_FILE, "tr").text, { path } = open(ROOT_TR, turkish), doc = openDocument(path, { show: true });
  doc.isDirty = true;
  await doc.save();
  assert.equal(doc.getText(), turkish);
});

test("a write of the extension itself changes nothing else in the file", async () => {
  const mixed = EN_FILE.replace("pending", "beklemede"), { path } = open(ROOT_EN, mixed, "en"), doc = openDocument(path, { show: true });
  bicimAskisi.askiyaAl(path);
  try { await doc.save(); } finally { bicimAskisi.serbestBirak(path); }
  assert.equal(doc.getText(), mixed);
});

test("a visible clean file changed by another program is translated once, five quiet seconds later", async () => {
  const { path } = open(ROOT_EN, EN_FILE, "en"), doc = openDocument(path, { show: true });
  const agent = (id: string): void => { writeFileSync(path, readFileSync(path, "utf8").replace("\n}\n", `\n  Adım( kod: ${id}, durum: bloklu )\n}\n`)); doc.reload(); };
  agent("A2");
  await quiet(QUIET_MS - 1000);
  agent("A3");                                                    // yeni yazma saati baştan başlatır / a new write starts the clock again
  await quiet(QUIET_MS - 1000);
  assert.match(readFileSync(path, "utf8"), /Adım\( kod: A2/u);
  await quiet(1000);
  assert.equal(readFileSync(path, "utf8"), EN_FILE.replace("\n}\n", "\n  Step( id: A2, status: blocked )\n  Step( id: A3, status: blocked )\n}\n"));
  assert.equal(doc.saves, 1);
  assert.equal(doc.isDirty, false);
  await quiet(QUIET_MS * 3);
  assert.equal(doc.saves, 1);
  assert.equal(readdirSync(join(storage, "originals"), { recursive: true }).filter((n) => String(n).endsWith("plan.sar")).length, 1, "the mixed original is kept");
});

test("a file that is not on the screen is not rewritten until it is opened", async () => {
  const { path } = open(ROOT_EN, EN_FILE, "en"), doc = openDocument(path);
  const turkish = translateText(EN_FILE, "tr").text;
  writeFileSync(path, turkish);
  doc.reload();
  await quiet(QUIET_MS * 2);
  assert.equal(readFileSync(path, "utf8"), turkish);
  showDocument(doc);
  await quiet(QUIET_MS);
  assert.equal(readFileSync(path, "utf8"), EN_FILE);
});

test("a link into another project: opening and saving it leaves the language of that project alone", { skip: process.platform === "win32" }, async () => {
  const other = join(temporary, "other"), turkish = translateText(EN_FILE, "tr").text;
  mkdirSync(other);
  writeFileSync(join(other, "x.sar"), turkish);
  const { root } = open(ROOT_EN, EN_FILE, "en"), link = join(root, "work/link.sar");
  symlinkSync(join(other, "x.sar"), link);
  const doc = openDocument(link, { show: true });
  showDocument(doc);
  await quiet(QUIET_MS + 1_000);
  assert.equal(readFileSync(join(other, "x.sar"), "utf8"), turkish);
  doc.change([{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } } as never, newText: "// x\n" }]);
  await doc.save();
  assert.equal(readFileSync(join(other, "x.sar"), "utf8"), `// x\n${turkish}`);
  assert.ok(lstatSync(link).isSymbolicLink());
});

test("in a git repository git measures a file again whose words a save translated, and only such a file", async () => {
  const { path, root } = open(ROOT_EN, EN_FILE), languages = listeners.at(-2) as InstanceType<typeof LanguageSwitch>;
  mkdirSync(join(root, ".git"));
  languages.choices.write(projectsAround(path, [root])[0]!, { answer: "follow", original: "tr", places: { [root]: { language: "en" } } });
  const doc = openDocument(path, { text: EN_FILE.replace("pending", "beklemede"), dirty: true });
  measured.length = 0;
  await doc.save();
  await doc.save();
  await settle();
  assert.deepEqual(measured, [path]);
});

test("unsaved work, a merge, a sealed file and a project that never agreed are left alone", async () => {
  const turkish = translateText(EN_FILE, "tr").text;
  const look = async (follow: Lang | undefined, prepare: (root: string, path: string) => string | undefined, dirty = false): Promise<void> => {
    const { path, root } = open(ROOT_EN, turkish, follow), other = prepare(root, path) ?? path;
    showDocument(openDocument(other, { dirty }));
    await quiet(QUIET_MS);
    assert.equal(readFileSync(other, "utf8"), turkish);
  };
  await look("en", () => undefined, true);
  await look(undefined, () => undefined);
  await look("en", (root) => { const sealed = join(root, "work/@ARSIV@_plan.sar"); writeFileSync(sealed, turkish); return sealed; });
  // Git klasörü cevaptan önce kurulur, çünkü anahtar ona bağlıdır. / The answer belongs to the git folder, so it is written after it.
  await look(undefined, (root, path) => {
    mkdirSync(join(root, ".git/rebase-merge"), { recursive: true });
    const languages = listeners.at(-2) as InstanceType<typeof LanguageSwitch>;
    languages.choices.write(projectsAround(path, [root])[0]!, { answer: "follow", original: "tr", places: { [root]: { language: "en" } } });
    assert.equal(languages.decisionFor(path)?.language, "en");
    return undefined;
  });
});
