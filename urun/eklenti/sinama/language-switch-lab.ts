// language-switch-lab.ts — dil değişimi sınamalarının gerçek zemini / the real ground of the language switch tests
//   Gerçek git, gerçek süzgeç ve gerekirse ikinci bir süreç; yalnız editör sahtedir. / Real git, the real filter and, where needed, a second process; only the editor is a fake.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Uri } from "./kabuk-kur.ts";
import { closeEditors, openDocument, type LiveDocument } from "./editor-simulation.ts";
import { window, workspace } from "./vscode-sahtesi.ts";
import { CROOKED, LAB, OPTIONS, plan, Repo, ROOT } from "./git-filter-lab.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { SWITCH_TEXTS } from "../src/language-switch-texts.ts";
import type { GitFilter } from "../src/project-translation.ts";

export const { LanguageSwitch, gitFilterWith } = await import("../src/language-switch.ts");
export const EN = SWITCH_TEXTS.en, TR = SWITCH_TEXTS.tr;
export type Window = InstanceType<typeof LanguageSwitch>;

/** Bir projenin en küçük hâli: kök, plan ve elle eğri hizalanmış dosya. / The smallest project: root, plan and a file aligned by hand. */
export const FILES: Readonly<Record<string, string>> = { "a_anadizin.sar": ROOT, "is/plan.sar": plan("P1"), "is/crooked.sar": CROOKED };
export const PLAN = "is/plan.sar";

// ── EDİTÖR / THE EDITOR ──────────────────────────────────────────────────────

export interface Shown { kind: "info" | "warning" | "error"; text: string; buttons: string[] }
export const shown: Shown[] = [];
/** Sıradaki cevaplar: düğme metni ya da o an koşup düğmeyi söyleyen işlev. / The next answers: a button text, or a function that runs then and tells the button. */
export const answers: (string | undefined | (() => string | undefined))[] = [];
export const editor = { language: "en" as Lang, storage: "", bar: "", picked: [] as { description?: string; detail?: string }[], onProgress: undefined as ((text: string) => void) | undefined };

/** Düğmesini adıyla anan her cümlede o düğme bulunmalıdır; bulunmayanlar burada toplanır. / A sentence that names a button must have it; those that do not are collected here. */
export const missingButtons: string[] = [];
const TITLES = [EN, TR].flatMap((t) => [t.undo, t.tryAgain, t.showFiles, t.showDetails, t.repair, t.stopTranslating]);

const w = window as unknown as Record<string, unknown>;
const message = (kind: Shown["kind"]) => async (text: string, ...rest: unknown[]): Promise<unknown> => {
  if (typeof rest[0] === "object" && rest[0] !== null && !("title" in rest[0])) text += `\n${(rest.shift() as { detail?: string }).detail ?? ""}`;
  const title = (b: unknown): string => (typeof b === "string" ? b : (b as { title: string }).title);
  shown.push({ kind, text: text.trimEnd(), buttons: rest.map(title) });
  if (TITLES.some((b) => text.includes(`“${b}”`) && !rest.some((r) => title(r) === b))) missingButtons.push(text);
  const next = answers.shift(), wanted = typeof next === "function" ? next() : next;
  return rest.find((b) => title(b) === wanted);
};
w["showInformationMessage"] = message("info");
w["showWarningMessage"] = message("warning");
w["showErrorMessage"] = message("error");
w["withProgress"] = async (_: unknown, work: (r: unknown) => Promise<unknown>) => work({ report: (r: { message: string }) => { editor.onProgress?.(r.message); } });
w["createStatusBarItem"] = () => { let text = ""; return { set text(t: string) { text = t; }, show() { editor.bar = text; }, hide() { editor.bar = ""; }, dispose() { editor.bar = ""; } }; };
w["showQuickPick"] = async (items: typeof editor.picked) => { editor.picked = items; return undefined; };
const ws = workspace as unknown as Record<string, unknown>;
ws["asRelativePath"] = (path: string) => relative((workspace.workspaceFolders as { uri: Uri }[])[0]!.uri.fsPath, path);
ws["findFiles"] = async () => (workspace.workspaceFolders as { uri: Uri }[]).flatMap((f) =>
  (readdirSync(f.uri.fsPath, { recursive: true }) as string[]).filter((n) => /_(?:anadizin|main)\.sar$/u.test(n) && !/(^|\/)\./u.test(n)).map((n) => Uri.file(join(f.uri.fsPath, n))));

const windows: Window[] = [];
export const realFilter: GitFilter = gitFilterWith(OPTIONS);
/** Yeni bir pencere: aynı depo klasörü, boş bellek. Öncekiler kapanır. / A new window: same storage, empty memory. The earlier ones close. */
export function openWindow(folders: readonly string[], filter: GitFilter = realFilter): Window {
  for (const s of windows.splice(0)) s.dispose();
  workspace.workspaceFolders = folders.map((f, index) => ({ uri: Uri.file(f), name: f, index }));
  const s = new LanguageSwitch({ language: () => editor.language, storage: editor.storage, filter });
  windows.push(s);
  return s;
}
export const closeWindows = (): void => { for (const s of windows.splice(0)) s.dispose(); closeEditors(); };

let count = 0;
/** Her sınama boş bir editörle başlar. / Every test starts with an empty editor. */
export function freshEditor(language: Lang = "en"): void {
  closeWindows();
  shown.length = answers.length = 0;
  Object.assign(editor, { language, storage: join(LAB, `storage-${process.pid}-${++count}`), bar: "", picked: [], onProgress: undefined });
}
export const settle = async (ms = 0): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); if (ms > 0) await new Promise((r) => setTimeout(r, ms)); };
/** Koşul doğru olana dek bekler; olmazsa sınamanın kendi ölçümü düşer. / Waits until the condition holds; otherwise the test's own measurement fails. */
export async function until(condition: () => boolean, ms = 20_000): Promise<void> { for (const end = Date.now() + ms; !condition() && Date.now() < end;) await settle(25); }

/** Bir dosyayı gösterir ve kullanıcı çeviriyi kabul eder. / Shows a file, and the user agrees to the translation. */
export async function agree(root: string, file = PLAN, ...after: typeof answers): Promise<Window> {
  const s = openWindow([root]);
  closeEditors();
  openDocument(join(root, file), { show: true });
  answers.push(editor.language === "en" ? EN.translate : TR.translate, ...after);
  await s.look(true);
  await settle(20);
  return s;
}
export async function switchTo(s: Window, language: Lang): Promise<void> { editor.language = language; await s.languageChanged(); await settle(20); }
export function show(root: string, file: string, options: { text?: string; dirty?: boolean } = {}): LiveDocument { closeEditors(); return openDocument(join(root, file), { ...options, show: true }); }

// ── ÖLÇÜM / MEASURING ────────────────────────────────────────────────────────

/** Süzgecin bu kopyada bıraktığı her iz. / Every trace of the filter in this clone. */
export function traces(repo: Repo): string[] {
  const attributes = existsSync(join(repo.root, ".git/info/attributes")) ? repo.read(".git/info/attributes") : "";
  return [...(existsSync(join(repo.root, ".git/sarmal")) ? [`folder: ${readdirSync(join(repo.root, ".git/sarmal")).join(" ")}`] : []), ...(attributes.includes("sarmal") ? ["attributes"] : []), ...repo.try(["config", "--local", "--get-regexp", "sarmal"]).out.split("\n").filter(Boolean)];
}
export const filterIsThere = (repo: Repo): boolean => traces(repo).length > 0;
/** Baytları ilkinden ayrılan dosyalar. / Files whose bytes differ from the first ones. */
export const changedFiles = (repo: Repo, files: Readonly<Record<string, string>> = FILES): string[] => Object.entries(files).filter(([name, text]) => repo.read(name) !== text).map(([name]) => name);
export const isEnglish = (text: string): boolean => /\b(?:Step|Phase|Decision|Project)\( id:/u.test(text.replace(/^-->[\s\S]*?<--/u, ""));

// ── İKİNCİ SÜREÇ / THE SECOND PROCESS ────────────────────────────────────────

/** Gerçek bir ikinci pencere. `at` verilirse o dosyada ya da git ölçerken kill -9 ile ölür. / A real second window. With `at` it dies by kill -9 at that file, or while git measures. */
export function startWindow(options: { root: string; action: "agree" | "undo" | "stop" | "follow" | "start"; language?: Lang; at?: number | "measuring"; go?: string }): { ready: () => Promise<void>; done: Promise<string> } {
  const child = spawn(process.execPath, [fileURLToPath(new URL("./language-switch-child.ts", import.meta.url)), JSON.stringify({ language: editor.language, ...options, storage: editor.storage })],
    { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, TMPDIR: LAB } });   // ölen sürecin geçici klasörü bizimkiyle silinir / the temporary folder of a killed process goes with ours
  let out = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (d: Buffer) => { out += String(d); });
  return {
    ready: async () => { while (!out.includes("ready") && child.exitCode === null) await settle(10); },
    done: new Promise((resolve) => { child.on("close", (code, signal) => { resolve(`${signal ?? code}\n${out}`); }); }),
  };
}
