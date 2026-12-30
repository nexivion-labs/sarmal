// language-switch.test.ts — dilin seçimi ve proje dosyalarının dil değişimi (IKD-EDT-A04)
//   The choice of the language and the switch of the project files. Real folders and real git; only the editor is a fake.
import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { kabukSifirla, Uri } from "./kabuk-kur.ts";
import { Selection, Position, env, window, workspace } from "./vscode-sahtesi.ts";
import { closeEditors, configurationChanged, openDocument, refuse, showDocument } from "./editor-simulation.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { languageFile, readerLanguage } from "../../cekirdek/src/reader-language.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import type { GitFilter } from "../src/project-translation.ts";
import type { LanguageProject } from "../src/language-project.ts";
import { SWITCH_TEXTS } from "../src/language-switch-texts.ts";

const { LanguageSwitch, movedPosition } = await import("../src/language-switch.ts");
const { etkinDil, storeLanguageForEngine } = await import("../src/dil.ts");
const { gitPlace, projectsAround } = await import("../src/language-project.ts");
const { translationIsRunning } = await import("../src/project-translation.ts");

// ── DÜZENEK / SETUP ──────────────────────────────────────────────────────────

const temporary = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-switch-")));
after(() => { rmSync(temporary, { recursive: true, force: true }); });
let number = 0;

const ROOT = `Proje( kod: P, ad: "Deneme", ne: "durum ve görev cümlesi" ) {\n  Kitaplık( kod: K, ad: "is" )\n}\n`;
const PLAN = `Faz( kod: F1, ad: "bir", ne: "sınır burada bir sözcüktür" ) {\n  Adım( kod: A1, durum: beklemede, ne: "görev cümlesi" ) {\n    görev: [ "Adım yaz" ]   // durum yorumu\n    kabul: [ "biter" ]\n  }\n}\n`;
/** Hizası elle bozulmuş değer sütunu: çeviri düzeltir, geri dönüş birebir olmaz. / A ragged value column: the way back is not exact. */
const RAGGED = `Karar( kod: KRR-1,\n  ne:     "bir",\n  durum:  kilitli,\n  neden:     "iki",\n  gerekçe:  "üç" )\n`;
const BROKEN = `Adım( kod: A9, durum: beklemede, ne: "kapanmamış )\n`;
const FILES: Record<string, string> = { "p_anadizin.sar": ROOT, "is/plan.sar": PLAN, "is/@ARSIV@_eski.sar": PLAN };

function project(files: Record<string, string>, git = false): string {
  const root = join(temporary, `p${++number}`);
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); }
  if (git) { runGit(root, "init", "-q"); runGit(root, "add", "-A", "-f");   /* küresel dışlama .sar içerebilir / a global ignore file may name .sar */ runGit(root, "commit", "-qm", "x"); }
  return root;
}
const runGit = (root: string, ...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root, encoding: "utf8" });
const read = (root: string, name: string): string => readFileSync(join(root, name), "utf8");
const english = (text: string): string => translateText(text, "en").text;

interface Shown { text: string; modal: boolean; detail: string | undefined; buttons: string[] }
const shown: Shown[] = [];
/** Sıradaki cevaplar: düğme metni; boşsa bildirim kapatılır. / The next answers by button text; without one the message is dismissed. */
const answers: (string | (() => string | undefined))[] = [];
const status = { text: "", visible: false };
const calls: string[] = [];
const filter: GitFilter & { broken: boolean; refuses: boolean; changed: boolean } = {
  broken: false, refuses: false, changed: false,
  async install(p: LanguageProject, language: Lang, original: Lang) { if (filter.refuses) throw new Error("git-crypt"); calls.push(`install ${p.name} ${language}`); return original; },
  async refresh(_p: LanguageProject, paths: readonly string[]) { calls.push(`refresh ${paths.length}`); },
  async remove(p: LanguageProject) { calls.push(`remove ${p.name}`); },
  async check() { return filter.broken ? "broken" : filter.changed ? "language-changed" : "healthy"; },
  async storeAs(p: LanguageProject, language: Lang, repository: Lang) { calls.push(`store ${p.name} ${language} ${repository}`); },
};

const w = window as unknown as Record<string, unknown>;
const message = async (text: string, ...rest: unknown[]): Promise<unknown> => {
  const options = typeof rest[0] === "object" && rest[0] !== null && !("title" in rest[0]) ? rest.shift() as { modal?: boolean; detail?: string } : {};
  const title = (b: unknown): string => (typeof b === "string" ? b : (b as { title: string }).title);
  shown.push({ text, modal: options.modal ?? false, detail: options.detail, buttons: rest.map(title) });
  const next = answers.shift(), wanted = typeof next === "function" ? next() : next;
  return rest.find((b) => title(b) === wanted);
};
w["showInformationMessage"] = message;
w["showWarningMessage"] = message;
w["showErrorMessage"] = message;
const progress: string[] = [];
w["withProgress"] = async (_: unknown, work: (r: unknown) => Promise<unknown>) => work({ report: (r: { message: string }) => { progress.push(r.message); } });
w["createStatusBarItem"] = () => ({ set text(t: string) { status.text = t; }, show() { status.visible = true; }, hide() { status.visible = false; }, dispose() { status.visible = false; } });
let picked: { label: string; detail?: string }[] = [];
w["showQuickPick"] = async (items: typeof picked) => { picked = items; return undefined; };
const settings: Record<string, unknown> = {};
const ws = workspace as unknown as Record<string, unknown>;
ws["getConfiguration"] = () => ({ get: (k: string, v: unknown) => settings[k] ?? v, inspect: (k: string) => ({ globalValue: settings[k] }), has: () => false, update: async () => undefined });
ws["findFiles"] = async () => (workspace.workspaceFolders as { uri: Uri }[]).flatMap((f) =>
  (readdirSync(f.uri.fsPath, { recursive: true }) as string[]).filter((n) => /_(?:anadizin|main)\.sar$/u.test(n)).map((n) => Uri.file(join(f.uri.fsPath, n))));

const switches: InstanceType<typeof LanguageSwitch>[] = [];
let language: Lang = "en", storage = "", finished = 0;
/** Pencere açar: aynı depo klasörü, yeni bellek. / Opens a window: the same storage, a fresh memory. */
function openWindow(...folders: string[]): InstanceType<typeof LanguageSwitch> {
  for (const s of switches.splice(0)) s.dispose();
  workspace.workspaceFolders = folders.map((f, index) => ({ uri: Uri.file(f), name: f, index }));
  const s = new LanguageSwitch({ language: () => language, storage, filter, onFinished: () => { finished++; } });
  switches.push(s);
  return s;
}
/** Bekleyen söz zincirleri otursun. / Lets pending promise chains settle. */
const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
/** Koşul sağlanana dek bekler: düğmenin başlattığı iş gerçek dosya yazar ve yavaş makinede sabit tur sayısına sığmaz. / Waits until the condition holds: the work a button starts writes real files and does not fit a fixed number of turns on a slow machine. */
const until = async (condition: () => boolean, ms = 10_000): Promise<void> => { for (const end = Date.now() + ms; !condition() && Date.now() < end;) await settle(); };

beforeEach(() => {
  kabukSifirla(); closeEditors(); refuse.edits = false;
  shown.length = answers.length = calls.length = progress.length = 0; picked = [];
  filter.broken = filter.refuses = filter.changed = false; status.visible = false; language = "en"; finished = 0;
  storage = join(temporary, `storage${++number}`);
  for (const k of Object.keys(settings)) delete settings[k];
});
const EN = SWITCH_TEXTS.en, TR = SWITCH_TEXTS.tr;

// ── DİLİN SEÇİMİ / THE CHOICE ────────────────────────────────────────────────

test("automatic follows VS Code and a forced language wins, in all four combinations", () => {
  const old = env.language;
  try {
    for (const [display, setting, expected] of [["en", undefined, "en"], ["tr", undefined, "tr"], ["tr", "en", "en"], ["en", "tr", "tr"], ["de", "otomatik", "en"], ["tr-TR", "otomatik", "tr"]] as const) {
      env.language = display;
      if (setting) settings["language"] = setting; else delete settings["language"];
      assert.equal(etkinDil(), expected, `${display} + ${setting}`);
    }
  } finally { env.language = old; }
});

test("the engine speaks the language of the extension, automatic too, and a choice written by hand stays", () => {
  const environment = { HOME: join(temporary, `home${++number}`) }, old = env.language;
  const engine = (): string => { storeLanguageForEngine(environment); return readerLanguage({ environment, project: "tr" }); };
  try {
    env.language = "en"; assert.equal(engine(), "en");
    env.language = "tr"; assert.equal(engine(), "tr");
    settings["language"] = "en"; assert.equal(engine(), "en");
    settings["language"] = "auto"; assert.equal(engine(), "tr");
    writeFileSync(languageFile(environment)!, '{ "language": "tr" }');
    env.language = "en"; assert.equal(engine(), "tr", "automatic replaced a choice written by hand");
    settings["language"] = "en"; assert.equal(engine(), "en");
  } finally { env.language = old; }
});

// ── SORU VE CEVAP / QUESTION AND ANSWER ──────────────────────────────────────

test("one question per project: the exact texts, both kinds of folder, and the answer survives a new window", async () => {
  const root = project(FILES);
  let s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.keep);
  await s.start();
  assert.equal(shown.length, 1);
  assert.deepEqual(shown[0], {
    text: `Show the Sarmal files of "p" in English? 2 .sar files are written in Turkish. Sarmal will rewrite only its own words, for example Adım becomes Step and sınır becomes boundary. Your sentences, ids, comments and layout stay the same. You can switch back at any time. This folder is not in a Git repository, so the files themselves change. Sarmal keeps a copy of the originals for 30 days.`,
    modal: false, detail: undefined, buttons: ["Translate this project", "Keep Turkish"],
  });
  assert.equal(read(root, "is/plan.sar"), PLAN);
  assert.deepEqual([status.visible, status.text], [true, "Turkish files"]);
  await s.look(false);
  s = openWindow(root);
  await s.start();
  assert.equal(shown.length, 1, "the answer must be remembered");
  // Durum çubuğu yeniden sorar, bu kez pencereyle. / The status bar asks again, this time as a dialog.
  answers.push(EN.translate);
  await s.translateCommand();
  assert.equal(shown[1]?.modal, true);
  assert.equal(shown[1]?.text, `Show the Sarmal files of "p" in English?`);
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
  assert.equal(status.visible, false);
});

test("the Turkish question goes the other way, and a dismissed question counts as keep", async () => {
  const root = project({ "p_main.sar": english(ROOT), "work/plan.sar": english(PLAN) }, true), s = openWindow(root);
  language = "tr";
  openDocument(join(root, "work/plan.sar"), { show: true });
  await s.start();
  assert.equal(shown[0]?.text, `"p" projesinin Sarmal dosyaları Türkçe gösterilsin mi? 2 .sar dosyası İngilizce yazılmış. Sarmal yalnız kendi sözcüklerini değiştirir; örneğin Step yerine Adım, boundary yerine sınır yazar. Cümleleriniz, kodlarınız, yorumlarınız ve düzeniniz aynı kalır. İstediğiniz zaman geri dönebilirsiniz. Git dosyaları İngilizce saklamaya devam eder. Geçmişiniz temiz kalır ve İngilizce kullananlar bir değişiklik görmez.`);
  assert.deepEqual(shown[0]?.buttons, [TR.translate, TR.keep]);
  await openWindow(root).start();
  assert.equal(shown.length, 1);
  assert.equal(status.text, "İngilizce dosyalar");
});

test("no question when the files already are in the language, for a sealed file, outside the workspace and during a merge", async () => {
  const root = project(FILES, true);
  let s = openWindow(root);
  language = "tr";
  openDocument(join(root, "is/plan.sar"), { show: true });
  await s.start();
  language = "en";
  showDocument(openDocument(join(root, "is/@ARSIV@_eski.sar")));
  await s.look(true);
  writeFileSync(join(root, ".git/MERGE_HEAD"), "0\n");
  showDocument(openDocument(join(root, "p_anadizin.sar")));
  await s.look(true);
  assert.equal(shown.length, 0);
  await s.translateCommand();
  assert.equal(shown[0]?.text, EN.gitBusy);
  s = openWindow(project({}, false) + "x");
  await s.look(true);
  assert.equal(shown.length, 1);
});

test("several projects: one button translates all of them", async () => {
  const roots = [project(FILES), project({ ...FILES, "p_anadizin.sar": ROOT }), project({ "q_main.sar": english(ROOT) })], s = openWindow(...roots);
  openDocument(join(roots[0]!, "is/plan.sar"), { show: true });
  answers.push("All 2 projects");
  await s.look(true);
  await settle();
  assert.deepEqual(shown[0]?.buttons, [EN.translate, "All 2 projects", EN.keep]);
  for (const root of roots.slice(0, 2)) assert.equal(read(root, "is/plan.sar"), english(PLAN));
  assert.equal(shown[1]?.text, "The Sarmal words in 4 files are now English. Your sentences, comments and names stay as you wrote them.");
});

test("the three buttons fit together into the notification, also with a two-digit number of projects", () => {
  // Ölçü: 59 harflik Türkçe üçlü tam sığar, 67 harflik İngilizce üçlü kesilmişti. / Measured: the Turkish three with 59 letters fit, English ones with 67 were cut.
  for (const t of [EN, TR]) assert.ok([t.translate, t.translateAll(12), t.keep].join("").length <= 60, [t.translate, t.translateAll(12), t.keep].join(" | "));
});

// ── DOSYALAR / FILES ─────────────────────────────────────────────────────────

test("an unsaved file is translated in the editor and stays unsaved; one undo returns the text; the cursor stays", async () => {
  const root = project(FILES), s = openWindow(root);
  const typed = PLAN.replace("biter", "biter ve kaydedilmedi");
  const doc = openDocument(join(root, "is/plan.sar"), { text: typed, dirty: true }), editor = showDocument(doc);
  // Seçili `beklemede` sözcüğü çeviriden sonra da seçilidir. / The selected word `beklemede` is still selected after the translation.
  const word = (text: string, w: string): Selection => {
    const at = text.split("\n")[1]!.indexOf(w);
    return new Selection(new Position(1, at), new Position(1, at + w.length));
  };
  editor.selection = word(typed, "beklemede");
  answers.push(EN.translate);
  await s.look(true);
  await settle();
  assert.equal(doc.getText(), english(typed));
  assert.equal(doc.isDirty, true);
  assert.equal(doc.saves, 0);
  assert.equal(read(root, "is/plan.sar"), PLAN, "the disk waits for the save");
  assert.equal(doc.undoStack.length, 1);
  assert.deepEqual(editor.selection, word(english(typed), "pending"));
  assert.equal(editor.gosterilenAraliklar.length, 0, "nothing scrolls the editor");
  assert.equal(shown[1]?.text, "The Sarmal words in 2 files are now English. Your sentences, comments and names stay as you wrote them. 1 open file was translated in the editor and still has unsaved changes.");
  doc.undo();
  assert.equal(doc.getText(), typed);
});

test("a cursor stays beside its own word, inside a word and behind an edit too", () => {
  const edits = [{ line: 1, column: 1, length: 4, text: "Step" }, { line: 1, column: 7, length: 3, text: "id" }, { line: 1, column: 15, length: 0, text: "  " }];
  const at = (character: number, line = 0): number => movedPosition(new Position(line, character) as never, edits).character;
  assert.deepEqual([0, 2, 4, 6, 9, 12, 14, 16].map((c) => at(c)), [0, 2, 4, 6, 8, 11, 13, 17]);
  assert.equal(at(9, 1), 9, "another line does not move");
});

test("an open saved file is edited in place with small edits and saved without formatting", async () => {
  const root = project(FILES), s = openWindow(root), doc = openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  assert.equal(doc.isDirty, false);
  assert.equal(doc.saves, 1);
  assert.equal(doc.undoStack.length, 1);
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
});

test("a document in memory without a tab is written on the disk, because VS Code may close it at any moment", async () => {
  const root = project(FILES), s = openWindow(root), hidden = openDocument(join(root, "is/plan.sar"));
  openDocument(join(root, "p_anadizin.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  assert.equal(hidden.undoStack.length + hidden.saves, 0);
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
});

test("Undo returns every byte, and the project stays as it was", async () => {
  const root = project(FILES), s = openWindow(root), doc = openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate, EN.undo);
  await s.look(true);
  await until(() => shown.at(-1)?.text === "The Sarmal words in 2 files are Turkish again.");
  assert.equal(doc.getText(), PLAN);
  for (const [name, text] of Object.entries(FILES)) assert.equal(read(root, name), text, name);
  assert.equal(shown.at(-1)?.text, "The Sarmal words in 2 files are Turkish again.");
  await openWindow(root).start();
  assert.equal(read(root, "is/plan.sar"), PLAN);
});

test("Undo keeps what was typed after the translation", async () => {
  const root = project(FILES), s = openWindow(root);
  openDocument(join(root, "p_anadizin.sar"), { show: true });
  answers.push(EN.translate, () => { writeFileSync(join(root, "is/plan.sar"), english(PLAN).replace("biter", "sonradan yazıldı")); return EN.undo; });
  await s.look(true);
  await until(() => shown.at(-1)?.text.endsWith("are Turkish again.") === true);
  assert.equal(read(root, "is/plan.sar"), PLAN.replace("biter", "sonradan yazıldı"));
});

test("a file that fails the way-back check is not touched and is listed; so are a broken file and one that is not UTF-8", async () => {
  // Bir satırda iki dil: geri çevirisi birebir olamaz. / Two languages in one line: it cannot come back exactly.
  const mixed = `Adım( kod: A1, status: pending, ne: "bir", görev: [ "x" ] )\n`;
  const root = project({ ...FILES, "is/mixed.sar": mixed, "is/broken.sar": BROKEN }), s = openWindow(root);
  const latin = Buffer.from(`Adım( kod: A1, ne: "g\xf6rev" )\n`, "latin1");
  writeFileSync(join(root, "is/latin.sar"), latin);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate, EN.showFiles);
  await s.look(true);
  await until(() => picked.length >= 3);
  assert.equal(read(root, "is/mixed.sar"), mixed);
  assert.equal(read(root, "is/broken.sar"), BROKEN);
  assert.ok(readFileSync(join(root, "is/latin.sar")).equals(latin));
  assert.equal(shown[1]!.text, `The Sarmal words in 2 files are now English. Your sentences, comments and names stay as you wrote them. ${EN.leftOut(3, "tr", ["syntax", "encoding", "lossy"])}`);
  assert.deepEqual(picked.slice(0, 3).map((p) => [p.label, p.detail]), [
    ["broken.sar", "left in Turkish: the file has a syntax error"],
    ["latin.sar", "left as it is: the file is not UTF-8"],
    ["mixed.sar", "left in Turkish: it could not be translated without loss"],
  ]);
});

test("a sealed file is never converted", async () => {
  const root = project(FILES), s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  assert.equal(read(root, "is/@ARSIV@_eski.sar"), PLAN);
});

test("the mode of the file, its line endings and its byte order mark survive; no temporary file is left", async () => {
  const windowsText = PLAN.replaceAll("\n", "\r\n"), root = project({ ...FILES, "is/plan.sar": "\uFEFF" + windowsText }), s = openWindow(root);
  chmodSync(join(root, "is/plan.sar"), 0o640);
  writeFileSync(join(root, "is/plan.sar.sarmal-tmp"), "a crash left this");
  openDocument(join(root, "p_anadizin.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  assert.equal(read(root, "is/plan.sar"), "\uFEFF" + english(windowsText));
  assert.equal(statSync(join(root, "is/plan.sar")).mode & 0o777, 0o640);
  assert.deepEqual(readdirSync(join(root, "is")).filter((n) => n.includes("tmp")), []);
});

test("a failed write leaves the file whole and names it", async () => {
  const root = project(FILES), s = openWindow(root);
  openDocument(join(root, "p_anadizin.sar"), { show: true });
  chmodSync(join(root, "is"), 0o555);
  try {
    answers.push(EN.translate);
    await s.look(true);
    await settle();
    assert.equal(read(root, "is/plan.sar"), PLAN);
    assert.match(shown[1]!.text, /1 file was left in Turkish/u);
  } finally { chmodSync(join(root, "is"), 0o755); }
});

test("a refused edit leaves the open file as it is", async () => {
  const root = project(FILES), s = openWindow(root), doc = openDocument(join(root, "is/plan.sar"), { show: true });
  refuse.edits = true;
  answers.push(EN.translate);
  await s.look(true);
  await settle();
  assert.equal(doc.getText(), PLAN);
  assert.equal(read(root, "is/plan.sar"), PLAN);
  assert.match(shown[1]!.text, /^The Sarmal words in 1 file are now English\. Your sentences, comments and names stay as you wrote them\. 1 file was left in Turkish/u);
});

test("a run that was cut in the middle is finished at the next start", async () => {
  const root = project(FILES), s = openWindow(root), [p] = projectsAround(join(root, "is/plan.sar"), [root]);
  s.choices.write(p!, { answer: "follow", original: "tr", places: { [root]: { language: "tr", pending: "en" } } });
  writeFileSync(join(root, "p_anadizin.sar"), english(ROOT));      // ilk dosya çevrilmişti / the first file was done
  await openWindow(root).start();
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
  assert.equal(s.decisionFor(join(root, "is/plan.sar"))?.language, "en");
});

test("a second window does not translate at the same time, and a dead lock does not block", async () => {
  const root = project(FILES, true), s = openWindow(root), lock = join(root, ".git/sarmal/translate.lock");
  openDocument(join(root, "is/plan.sar"), { show: true });
  mkdirSync(dirname(lock));
  writeFileSync(lock, JSON.stringify({ pid: process.ppid }));
  answers.push(EN.translate);
  await s.look(true);
  assert.equal(read(root, "is/plan.sar"), PLAN);
  assert.equal(shown[1]?.text, EN.locked);
  writeFileSync(lock, JSON.stringify({ pid: 2 ** 22 + 12345 }));
  await s.translateCommand();
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
  assert.equal(existsSync(lock), false);
});

// ── SONRAKİ DEĞİŞİMLER / LATER SWITCHES ──────────────────────────────────────

test("a project that agreed follows the language without a question, shows the result with Undo, and returns the original bytes", async () => {
  const root = project({ ...FILES, "is/ragged.sar": RAGGED }), s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  shown.length = 0;
  language = "tr";
  configurationChanged.fire({});
  await s.languageChanged();
  assert.equal(shown.length, 1);
  assert.match(shown[0]!.text, /^\d dosyadaki Sarmal sözcükleri artık Türkçe\. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı\.$/u);
  assert.deepEqual(shown[0]!.buttons, [TR.undo, TR.showFiles]);
  assert.equal(read(root, "is/plan.sar"), PLAN);
  assert.equal(read(root, "is/ragged.sar"), RAGGED);
  assert.equal(translationIsRunning(), false);
  assert.equal(finished, 2, "one audit round per translation");
});

test("stop translating brings the first language back and removes the git helper", async () => {
  const root = project(FILES, true), s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  await s.stopCommand();
  assert.equal(shown[0]?.text, `Sarmal does not translate the files of "p".`);
  answers.push(EN.translate);
  await s.look(true);
  calls.length = 0;
  await s.stopCommand();
  assert.equal(read(root, "is/plan.sar"), PLAN);
  assert.deepEqual(calls, ["remove p", "refresh 2"]);
  assert.equal(runGit(root, "status", "--porcelain"), "");
});

// ── GİT ──────────────────────────────────────────────────────────────────────

test("in a git repository the helper comes first, and a file that would not come back exactly is changed only while git holds it", async () => {
  const mixed = `Adım( kod: A1, status: pending, ne: "bir", görev: [ "x" ] )\n`;
  const root = project({ ...FILES, "is/held.sar": mixed, "is/changed.sar": mixed }, true), s = openWindow(root);
  writeFileSync(join(root, "is/changed.sar"), mixed.replace("bir", "iki"));
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  assert.deepEqual(calls, ["install p en", "refresh 3"]);
  assert.equal(read(root, "is/held.sar"), english(mixed));
  assert.equal(read(root, "is/changed.sar"), mixed.replace("bir", "iki"));
  assert.match(shown[0]!.detail!, /Git will keep storing the files in Turkish\./u);
  calls.length = 0;
  language = "tr";
  await s.languageChanged();
  assert.equal(read(root, "is/held.sar"), mixed, "the bytes come from git");
  assert.equal(runGit(root, "status", "--porcelain"), " M is/changed.sar\n");
  assert.deepEqual(calls, ["remove p", "refresh 3"]);
});

test("the git helper stays while a file is unsaved and goes after the save", async () => {
  const root = project(FILES, true), s = openWindow(root), doc = openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  doc.isDirty = true;
  calls.length = 0;
  language = "tr";
  await s.languageChanged();
  assert.deepEqual(calls, ["refresh 1"]);
  await doc.save();
  await s.saved();
  assert.deepEqual(calls, ["refresh 1", "remove p", "refresh 1"]);
});

test("without the git helper no file changes; a broken helper is repaired on request", async () => {
  const root = project(FILES, true);
  let s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  filter.refuses = true;
  answers.push(EN.translate);
  await s.look(true);
  assert.equal(read(root, "is/plan.sar"), PLAN);
  assert.equal(shown[1]?.text, EN.filterRefused("git-crypt"));
  filter.refuses = false;
  answers.push(EN.translate);
  await s.translateCommand();
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
  filter.broken = true;
  calls.length = 0;
  s = openWindow(root);
  answers.push(EN.repair);
  await s.start();
  await settle();
  assert.equal(shown.at(-1)?.text, "The Git helper of Sarmal does not run, so commits would store English files.");
  assert.deepEqual(calls, ["install p en"]);
});

test("files that git ignores change for real, so the question promises a copy", async () => {
  const root = project(FILES);
  writeFileSync(join(root, ".gitignore"), "*.sar\n");
  runGit(root, "init", "-q");
  const s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.keep);
  await s.look(true);
  assert.match(shown[0]!.detail!, /Git does not store these files, so the files themselves change\. Sarmal keeps a copy/u);
  assert.doesNotMatch(shown[0]!.detail!, /Git will keep storing/u);
});

test("when the stored root file changed its language for good, one question settles what git stores", async () => {
  const root = project(FILES, true);
  let s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  filter.changed = true;
  calls.length = 0;
  s = openWindow(root);
  answers.push(EN.storeAs("en"));
  await s.start();
  await settle();
  assert.equal(shown.at(-1)?.text, 'The Git repository of "p" now holds its root file in English. Should Git store all Sarmal files of this project in English from now on?');
  assert.deepEqual(calls, ["store p en en"]);
  assert.equal(s.choices.read(projectsAround(join(root, "is/plan.sar"), [root])[0]!)?.original, "en");
});

test("a project that was put back into another language than the repository still has its git helper checked", async () => {
  const root = project(FILES, true), s = openWindow(root), [p] = projectsAround(join(root, "is/plan.sar"), [root]);
  s.choices.write(p!, { answer: "keep", original: "tr", places: { [root]: { language: "en" } } });
  filter.broken = true;
  answers.push(EN.repair);
  await openWindow(root).start();
  await settle();
  assert.deepEqual(calls, ["install p en"]);
});

test("a linked working tree shares the answer and is translated on its own", async () => {
  const root = project(FILES, true), second = join(temporary, `tree${++number}`);
  runGit(root, "worktree", "add", "-q", second, "-b", "side");
  assert.equal(gitPlace(second)?.common, join(root, ".git"));
  let s = openWindow(root);
  openDocument(join(root, "is/plan.sar"), { show: true });
  answers.push(EN.translate);
  await s.look(true);
  shown.length = 0;
  closeEditors();
  s = openWindow(second);
  await s.start();
  assert.equal(shown[0]?.text, "The Sarmal words in 2 files are now English. Your sentences, comments and names stay as you wrote them.");
  assert.equal(read(second, "is/plan.sar"), english(PLAN));
});

test("a project inside another one keeps its own answer", async () => {
  const root = project({ ...FILES, "in/q_anadizin.sar": ROOT }, true), s = openWindow(root);
  openDocument(join(root, "in/q_anadizin.sar"), { show: true });
  answers.push(EN.keep);
  await s.look(false);
  showDocument(openDocument(join(root, "is/plan.sar")));
  answers.push(EN.translate);
  await s.look(false);
  assert.deepEqual(shown.slice(0, 2).map((m) => m.text.split("?")[0]), [`Show the Sarmal files of "q" in English`, `Show the Sarmal files of "p" in English`]);
  assert.equal(read(root, "in/q_anadizin.sar"), ROOT);
  assert.equal(read(root, "is/plan.sar"), english(PLAN));
});

// ── EKLENTİNİN GERÇEK GİRİŞİ / THE REAL ENTRY OF THE EXTENSION ───────────────

test("the real entry asks once in English VS Code, stays silent in Restricted Mode, and trust brings the question", async () => {
  const { etkinlestir, kabukTemizle } = await import("./etkinlesme-kabugu.ts");
  const root = project(FILES), plan = join(root, "is/plan.sar"), until = async (test: () => boolean): Promise<void> => {
    for (let i = 0; i < 500 && !test(); i++) await new Promise((r) => setTimeout(r, 20));
  };
  const editor = etkinlestir({ klasorler: [root], etkinDosya: plan, dil: "en", guvenilir: false });
  const questions = (): string[] => editor.kayit.bilgiler.filter((m) => m.startsWith("Show the Sarmal files of"));
  try {
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(questions(), []);
    editor.guvenVer();
    await until(() => questions().length > 0);
    assert.equal(questions().length, 1);
    await until(() => editor.kayit.durumOgeleri.some((o) => o.text === "Turkish files" && o.gorunur));
    assert.ok(editor.kayit.durumOgeleri.some((o) => o.text === "Turkish files" && o.gorunur), "the dismissed question leaves the way back in the status bar");
    assert.equal(read(root, "is/plan.sar"), PLAN);
    for (const command of ["sarmal.translateProjectFiles", "sarmal.stopTranslatingProject"]) assert.ok(editor.kayit.komutlar.has(command), command);
    // Dil Türkçeye dönünce Türkçe dosya için ne soru ne işaret vardır. / Back in Turkish there is neither a question nor a sign.
    editor.ayarDegistir("language", "tr");
    await until(() => editor.kayit.durumOgeleri.every((o) => o.text !== "Turkish files" || !o.gorunur));
    assert.ok(editor.kayit.durumOgeleri.every((o) => o.text !== "Turkish files" || !o.gorunur));
    assert.equal(editor.kayit.bilgiler.length, 1);
  } finally { editor.kapat(); kabukTemizle(); }
});
