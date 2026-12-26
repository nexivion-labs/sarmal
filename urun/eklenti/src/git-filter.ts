// ═══════════════════════════════════════════════════════════════════════════
// git-filter.ts — yerel git süzgecinin kurulumu / installation of the local git filter
//
//   Çalışma klasöründeki `.sar` dosyaları kullanıcının dilinde, depo tek bir dilde
//   kalır. Yalnız kopyanın kendi `.git` klasörüne yazılır: `info/attributes`,
//   `config` ve `sarmal/`. İzlenen dosyaya, kancaya ve uzak depoya dokunulmaz.
//   The `.sar` files of the working folder are in the user's language while the
//   repository keeps one language. Only the clone's own `.git` folder is written:
//   `info/attributes`, `config` and `sarmal/`. No tracked file, hook or remote.
//
//   KULLANIM SIRASI / ORDER OF USE
//     1. install(depo, dil)              çalışma dosyaları çevrilmeden ÖNCE / BEFORE the working files are converted
//     2. dosyalar çevrilir               the files are converted
//     3. refreshIndex(depo, dosyalar)    git dosyaların aynı kaldığını yeniden ölçer / git measures again that nothing changed
//     Geri almak için / To take it back: remove(depo)
//
//   Süzgeç `required` olarak kurulur: çalışmıyorsa git değişmiş dosyayı saklamaz
//   ve durur. Böylece yanlış dil sessizce bir işlemeye giremez.
//   The filter is installed as `required`: when it does not run, git stops instead of
//   storing a changed file. So the wrong language cannot reach a commit in silence.
// ═══════════════════════════════════════════════════════════════════════════

import { execFile } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "../../cekirdek/src/belirtec.ts";
import type { Belirtec } from "../../cekirdek/src/belirtec.ts";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { canliGirisSec, girisSinifi, okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { canonicalOf, wordFor } from "../../cekirdek/src/vocabulary.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { parses, projectOf } from "./git-filter-core.ts";
import type { FilterProject, FilterSettings } from "./git-filter-core.ts";
import { launcherScript } from "./git-filter-launcher.ts";
import { cleanText, decode, Knowledge, objectName, ObjectReader, parseIndex, writeAtomically } from "./git-filter-program.ts";
import type { IndexEntry } from "./git-filter-program.ts";

export type { FilterProject } from "./git-filter-core.ts";

export interface FilterOptions {
  /** Yalnız bu proje klasörü (mutlak ya da depoya göreli); verilmezse deponun tamamı. / Only this project folder (absolute or relative); the whole repository when missing. */
  folder?: string;
  /** Kök dosya yerine geçerli olacak depo dili. / Repository language to use instead of the one of the root file. */
  repositoryLanguage?: Lang;
  /** Paketlenmiş süzgeç programı. / The bundled filter program. */
  program?: string;
  /** Programı çalıştırabilecek dosyalar; önce denenen önde. / Executables that can run the program, in order. */
  runtimes?: readonly string[];
  /** Git'in yolu (VS Code ayarı `git.path`). / Path of git. */
  git?: string;
}

/** Süzgecin kurulmama nedeni. / Why the filter is not installed. */
export type RefusalReason =
  | "not-a-repository"      // klasör bir git çalışma klasörü değil / the folder is not a git working tree
  | "git-too-old"           // git 2.11'den eski / older than 2.11
  | "foreign-filter"        // .sar dosyalarını zaten başka bir süzgeç yönetiyor (git-crypt, LFS) / another filter owns the files
  | "foreign-encoding"      // .sar dosyaları UTF-8 dışında saklanıyor / working-tree-encoding is set
  | "language-unknown"      // deponun dili okunamadı / the language of the repository cannot be read
  | "program-missing"       // paketlenmiş program yok / the bundled program is missing
  | "does-not-run";         // deneme çevirisi yanlış sonuç verdi; her şey geri alındı / the trial failed; everything was taken back

export type InstallResult =
  | { ok: true; projects: FilterProject[]; trackedFiles: number }
  | { ok: false; reason: RefusalReason; detail: string };

export type FilterProblem =
  | "program-missing"               // başlatıcı, program ya da ayar dosyası eksik / launcher, program or settings missing
  | "program-outdated"              // eklentinin taşıdığı programdan farklı / differs from the program of the extension
  | "configuration-missing"         // git ayarı ya da öznitelik satırı eksik / git setting or attributes line missing
  | "foreign-filter"                // depoya sonradan başka bir süzgeç eklendi / another filter was added later
  | "repository-language-changed"   // kök dosya artık başka bir dilde saklanıyor / the root file is stored in another language now
  | "does-not-run";                 // deneme çevirisi yanlış sonuç verdi / the trial translation failed

export interface FilterStatus {
  installed: boolean;
  /** Kurulu ve sorunsuz. / Installed and without a problem. */
  healthy: boolean;
  problems: FilterProblem[];
  projects: FilterProject[];
}

export interface RemoveResult {
  removed: boolean;
  /** Deponun diline döndürülen dosyalar. / Files that were turned back into the language of the repository. */
  converted: string[];
  /** Söz dizimi kırık olduğu için olduğu gibi bırakılan dosyalar. / Files left as they are because their syntax is broken. */
  left: string[];
}

// ── GİT ──────────────────────────────────────────────────────────────────────

/** Bir kancadan ya da başka bir git komutundan miras kalan değişkenler depoyu yanıltır. / Variables inherited from a hook or another git command would point to the wrong repository. */
function cleanEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, LC_ALL: "C" };
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_NAMESPACE", "GIT_PREFIX", "GIT_ATTR_SOURCE", "ELECTRON_RUN_AS_NODE", "NODE_OPTIONS"]) delete env[name];
  return env;
}

class GitError extends Error {}

class Git {
  readonly root: string;
  readonly program: string;
  constructor(root: string, program = "git") { this.root = root; this.program = program; }

  run(args: readonly string[], input?: string | Uint8Array, env: NodeJS.ProcessEnv = {}): Promise<string> {
    return new Promise((done, fail) => {
      const child = execFile(this.program, [...args], { cwd: this.root, maxBuffer: 1 << 30, env: { ...cleanEnvironment(), ...env } }, (error, stdout, stderr) => {
        if (error) fail(new GitError(stderr.trim() || error.message)); else done(stdout);
      });
      child.stdin?.on("error", () => {});
      child.stdin?.end(input ?? "");
    });
  }

  async try(args: readonly string[], input?: string, env?: NodeJS.ProcessEnv): Promise<string | undefined> {
    try { return await this.run(args, input, env); } catch (error) { if (error instanceof GitError) return undefined; throw error; }
  }

  async sarFiles(): Promise<IndexEntry[]> { return parseIndex(await this.run(["ls-files", "-s", "-z", "--", ":(top)*.sar"])); }
}

interface Place { git: Git; attributes: string; folder: string }

/** Depoyu bulur; `folder` bütün çalışma ağaçlarının paylaştığı `<git>/sarmal` klasörüdür. / Finds the repository; `folder` is `<git>/sarmal`, shared by all worktrees. */
async function locate(repoRoot: string, program: string | undefined): Promise<Place | undefined> {
  if (!existsSync(repoRoot)) return undefined;
  const here = new Git(repoRoot, program);
  const top = (await here.try(["rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/u, "");
  if (!top) return undefined;
  const git = new Git(top, program);
  const paths = (await git.try(["rev-parse", "--git-common-dir", "--git-path", "info/attributes"]))?.split(/\r?\n/u);
  if (!paths?.[0] || !paths[1]) return undefined;
  return { git, folder: join(resolve(top, paths[0]), "sarmal"), attributes: resolve(top, paths[1]) };
}

// ── YAZILANLAR / WHAT IS WRITTEN ─────────────────────────────────────────────

const BEGIN = "# sarmal: begin (written by the Sarmal extension, removed together with the filter)", END = "# sarmal: end";
// Kullanıcının son satırı satır sonu taşımıyorsa `~` bunu hatırlatır ve kaldırma o baytı da geri alır.
// When the user's last line had no line end, `~` remembers it and the removal takes that byte back too.
const BLOCK = /(?:\n(?=# sarmal: begin[^\n]* ~\n)|^|(?<=\n))# sarmal: begin[^\n]*\n(?:[^\n]*\n)*?# sarmal: end\r?(?:\n|$)/gu;
// Yol git'e sorulur, böylece klasör taşınınca süzgeç bozulmaz. / The path is asked from git, so moving the folder does not break the filter.
const COMMAND = 'sh "$(git rev-parse --git-common-dir)/sarmal/launch.sh"';
// Git, bir sürümü `textconv` programına vermeden önce süzgeçten geçirir; metin kullanıcının dilindedir ve aynen basılır.
// Git runs a stored version through the filter before it calls `textconv`; the text is in the user's language already.
const CONFIG: readonly (readonly [string, string])[] = [
  ["filter.sarmal.process", COMMAND],
  ["filter.sarmal.required", "true"],
  ["diff.sarmal.textconv", "cat"],
];

const readText = (file: string): string | undefined => { try { return readFileSync(file, "utf8"); } catch { return undefined; } };

function readSettings(folder: string): FilterSettings | undefined {
  try {
    const value = JSON.parse(readText(join(folder, "settings.json")) ?? "") as FilterSettings;
    return value.version === 1 && Array.isArray(value.projects) ? value : undefined;
  } catch { return undefined; }
}
const writeSettings = (folder: string, settings: FilterSettings): void => writeAtomically(join(folder, "settings.json"), `${JSON.stringify(settings, null, 2)}\n`);

function writeAttributes(file: string, line: string | undefined): void {
  const old = readText(file), rest = (old ?? "").replace(BLOCK, "");
  const target = existsSync(file) ? realpathSync(file) : file;
  if (line === undefined) {
    if (old === undefined || old === rest) return;
    // Dosyayı biz doğurduysak o da gider. / If the file was created by us it goes too.
    if (rest === "") rmSync(target); else writeAtomically(target, rest);
    return;
  }
  const text = `${rest}${rest === "" || rest.endsWith("\n") ? BEGIN : `\n${BEGIN} ~`}\n${line}\n${END}\n`;
  if (text === old) return;
  mkdirSync(dirname(target), { recursive: true });
  writeAtomically(target, text);
}

async function writeConfig(git: Git): Promise<void> {
  for (const [key, value] of CONFIG) {
    if ((await git.try(["config", "--local", "--get-all", key]))?.trimEnd() !== value) await git.run(["config", "--local", "--replace-all", key, value]);
  }
}
async function clearConfig(git: Git): Promise<void> {
  for (const section of ["filter.sarmal", "diff.sarmal"]) await git.try(["config", "--local", "--remove-section", section]);
}

// ── DEPO HAKKINDA SORULAR / QUESTIONS ABOUT THE REPOSITORY ───────────────────

const PROBE = "sarmal-probe.sar";

/** `.sar` dosyalarına bizden başka kim karışıyor? Bizim satırımız olmadan ölçülür. / Who else handles the `.sar` files? Measured without our own line. */
async function foreignAttributes(place: Place, paths: readonly string[]): Promise<{ filter?: string; encoding?: string; ownDiff: boolean }> {
  const { git } = place, temporary = mkdtempSync(join(tmpdir(), "sarmal-attributes-"));
  try {
    await git.run(["init", "-q", "--bare", temporary]);
    mkdirSync(join(temporary, "info"), { recursive: true });
    writeAtomically(join(temporary, "info", "attributes"), (readText(place.attributes) ?? "").replace(BLOCK, ""));
    const output = await git.run([`--git-dir=${temporary}`, `--work-tree=${git.root}`, "check-attr", "-z", "--stdin", "filter", "working-tree-encoding", "diff"], [...paths, PROBE].map((p) => `${p}\0`).join(""));
    const parts = output.split("\0"), result: { filter?: string; encoding?: string; ownDiff: boolean } = { ownDiff: true };
    for (let i = 0; i + 2 < parts.length; i += 3) {
      const [path, name, value] = parts.slice(i, i + 3) as [string, string, string];
      if (value === "unspecified") continue;
      if (name === "diff") result.ownDiff = false;
      else if (value === "unset") continue;
      else if (name === "filter") result.filter ??= `${path}: ${value}`;
      else result.encoding ??= `${path}: ${value}`;
    }
    return result;
  } finally { rmSync(temporary, { recursive: true, force: true }); }
}

const folderOf = (path: string): string => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** Deponun saklanan metinleri: son işleme, o yoksa sahne, o da yoksa diskteki dosya. / Stored text of a path: last commit, else the index, else the file on disk. */
async function storedText(git: Git, objects: ObjectReader, path: string): Promise<string | undefined> {
  for (const name of [`HEAD:${path}`, `:${path}`]) {
    const bytes = await objects.read(name), text = bytes && decode(bytes);
    if (text !== undefined) return text;
  }
  return readText(join(git.root, path));
}

/** Depodaki projeler ve her birinin saklandığı dil; boş klasör deponun geri kalanıdır. / Projects of the repository with the language they are stored in; the empty folder is the rest. */
async function storedLanguages(git: Git, files: readonly IndexEntry[], extraFolder: string | undefined): Promise<Map<string, Lang>> {
  const objects = new ObjectReader(git.program, git.root, cleanEnvironment());
  try {
    const result = new Map<string, Lang>(), roots = new Map<string, string[]>();
    for (const { path } of files) {
      if (girisSinifi(path) === undefined || okunmazMuhurlu(path)) continue;
      const folder = folderOf(path), list = roots.get(folder);
      if (list) list.push(path); else roots.set(folder, [path]);
    }
    for (const [folder, paths] of roots) {
      const root = canliGirisSec(paths);
      const text = root === undefined ? undefined : await storedText(git, objects, root), language = text === undefined ? undefined : findSourceLanguage(text);
      if (language) result.set(folder, language);
    }
    // Köksüz yer çoğunluğun dilindedir. / A place without a root file has the language of the majority.
    const majority = async (inside: (path: string) => boolean): Promise<Lang | undefined> => {
      const votes = { tr: 0, en: 0 };
      for (const { path } of files) {
        if (!inside(path) || okunmazMuhurlu(path)) continue;
        const text = await storedText(git, objects, path), language = text === undefined ? undefined : findSourceLanguage(text);
        if (language) votes[language]++;
      }
      return votes.tr === votes.en ? undefined : votes.tr > votes.en ? "tr" : "en";
    };
    const read = (folder: string): Lang | undefined => {
      let names: string[] = [];
      try { names = readdirSync(join(git.root, folder)); } catch { /* klasör yok / no folder */ }
      const root = canliGirisSec(names), text = root === undefined ? undefined : readText(join(git.root, folder, root));
      return text === undefined ? undefined : findSourceLanguage(text);
    };
    if (extraFolder && !result.has(extraFolder)) {
      const language = await majority((p) => p.startsWith(`${extraFolder}/`)) ?? read(extraFolder);
      if (language) result.set(extraFolder, language);
    }
    if (!result.has("")) {
      const language = await majority(() => true) ?? read("") ?? (extraFolder === undefined ? undefined : result.get(extraFolder));
      if (language) result.set("", language);
    }
    return result;
  } finally { objects.close(); }
}

/** Mutlak ya da göreli klasörü deponun içindeki yola çevirir. / Turns a folder into its path inside the repository. */
function insidePath(git: Git, folder: string | undefined): string | undefined {
  if (folder === undefined) return undefined;
  const real = (path: string): string => { try { return realpathSync(path); } catch { return path; } };
  const path = isAbsolute(folder) ? relative(real(git.root), real(folder)) : folder;
  const clean = path.replaceAll("\\", "/").replace(/^\.\/|\/+$/gu, "");
  if (clean === ".." || clean.startsWith("../") || isAbsolute(clean)) throw new Error(`The folder is outside of the repository: ${folder}`);
  return clean === "." ? "" : clean;
}

// ── DENEME / TRIAL ───────────────────────────────────────────────────────────

const SAMPLE = 'Adım( kod: PROBE-A01, durum: beklemede, ne: "x" )\n';

/** Süzgeci git'in kendisine çalıştırtır ve sonucu ölçer. / Lets git itself run the filter and measures the result. */
async function runsCorrectly(git: Git, settings: FilterSettings): Promise<string | undefined> {
  const project = settings.projects.find((p) => p.view !== "stored") ?? settings.projects[0];
  if (!project) return "no project";
  const path = project.folder === "" ? PROBE : `${project.folder}/${PROBE}`;
  const text = (lang: Lang): string => translateText(SAMPLE, lang).text;
  try {
    const found = (await git.run(["hash-object", "--stdin", `--path=${path}`], text(project.repository === "tr" ? "en" : "tr"))).trim();
    return found === objectName(text(project.repository), found.length === 64 ? "sha256" : "sha1") ? undefined : "the trial file was not translated";
  } catch (error) { return error instanceof Error ? error.message : String(error); }
}

/** Programı gerçekten çalıştırabilen dosyalar. / The executables that can really run the program. */
async function workingRuntimes(candidates: readonly string[]): Promise<string[]> {
  const works = (file: string): Promise<boolean> => new Promise((done) => {
    execFile(file, ["-e", "process.stdout.write(process.versions.node)"], { timeout: 15_000, env: { ...cleanEnvironment(), ELECTRON_RUN_AS_NODE: "1" } }, (error, stdout) => done(!error && Number.parseInt(stdout, 10) >= 18));
  });
  const result: string[] = [];
  for (const file of new Set(candidates)) if (isAbsolute(file) && existsSync(file) && await works(file)) result.push(file);
  return result;
}

/** PATH üzerindeki `node`; VS Code'un kendi çalıştırıcısı yedektir. / `node` on the PATH; the runtime of VS Code is the reserve. */
function nodesOnPath(): string[] {
  return (process.env["PATH"] ?? "").split(delimiter).filter(isAbsolute).map((folder) => join(folder, process.platform === "win32" ? "node.exe" : "node")).filter((file) => existsSync(file)).slice(0, 2);
}

const bundledProgram = (options: FilterOptions): string => options.program ?? join(__dirname, "git-filter-program.js");

// ── KURMA / INSTALLATION ─────────────────────────────────────────────────────

/**
 * Süzgeci kurar ya da ayarını değiştirir; ikinci çağrı zarar vermez. Çalışma dosyalarına dokunmaz.
 * Deneme başarısızsa kopya eski hâline döner ve neden bildirilir.
 * Installs the filter or changes its settings; calling it twice is harmless. Does not touch the working files.
 * When the trial fails the clone goes back to its old state and the reason is returned.
 */
export async function install(repoRoot: string, language: Lang, options: FilterOptions = {}): Promise<InstallResult> {
  const refuse = (reason: RefusalReason, detail: string): InstallResult => ({ ok: false, reason, detail });
  const place = await locate(repoRoot, options.git);
  if (!place) return refuse("not-a-repository", repoRoot);
  const { git, folder } = place;

  const version = /(\d+)\.(\d+)/u.exec(await git.run(["version"]));
  if (!version || Number(version[1]) < 2 || (Number(version[1]) === 2 && Number(version[2]) < 11)) return refuse("git-too-old", version?.[0] ?? "");
  const program = bundledProgram(options);
  if (!existsSync(program)) return refuse("program-missing", program);

  const files = await git.sarFiles(), only = insidePath(git, options.folder);
  const foreign = await foreignAttributes(place, [...new Set(files.map((f) => f.path))]);
  if (foreign.filter !== undefined) return refuse("foreign-filter", foreign.filter);
  if (foreign.encoding !== undefined) return refuse("foreign-encoding", foreign.encoding);

  // Bilinen projenin depo dili değişmez: yanlış dilde saklanmış bir kök dosya bütün depoyu çevirtmemeli.
  // The stored language of a known project stays: a root file stored in the wrong language must not turn the whole repository.
  const before = readSettings(folder), known = new Map((before?.projects ?? []).map((p) => [p.folder, p]));
  const languages = await storedLanguages(git, files, only);
  if (options.repositoryLanguage) {
    languages.set(only ?? "", options.repositoryLanguage);
    if (only === undefined) for (const key of [...languages.keys()]) languages.set(key, options.repositoryLanguage);
    if (!languages.has("")) languages.set("", options.repositoryLanguage);
  }
  if (!languages.has("") || (only !== undefined && !languages.has(only))) return refuse("language-unknown", only ?? "");
  const covered = (path: string): boolean => only === undefined || only === "" || path === only || path.startsWith(`${only}/`);
  const projects = [...languages].map(([path, stored]): FilterProject => {
    const old = known.get(path);
    return {
      folder: path,
      view: covered(path) && !(only === "" && path !== "" && old) ? language : old?.view ?? "stored",
      repository: options.repositoryLanguage && covered(path) ? options.repositoryLanguage : old?.repository ?? stored,
    };
  });
  for (const old of known.values()) if (!languages.has(old.folder)) projects.push(covered(old.folder) ? { ...old, view: language } : old);
  const settings: FilterSettings = { version: 1, projects: projects.sort((a, b) => (a.folder < b.folder ? -1 : 1)) };

  const runtimes = await workingRuntimes(options.runtimes ?? [...nodesOnPath(), process.execPath]);
  mkdirSync(folder, { recursive: true });
  writeAtomically(join(folder, "filter.js"), readFileSync(program));
  writeAtomically(join(folder, "launch.sh"), launcherScript(runtimes, language), 0o755);
  writeSettings(folder, settings);
  await writeConfig(git);
  // Öznitelik satırı süzgeci açar; bu yüzden en son yazılır. / The attributes line switches the filter on, so it is written last.
  writeAttributes(place.attributes, `*.sar filter=sarmal${foreign.ownDiff ? " diff=sarmal" : ""}`);

  const trouble = await runsCorrectly(git, settings);
  if (trouble !== undefined) {
    if (before) writeSettings(folder, before); else await erase(place);
    return refuse("does-not-run", trouble);
  }
  return { ok: true, projects: settings.projects, trackedFiles: new Set(files.map((f) => f.path)).size };
}

async function erase(place: Place): Promise<void> {
  writeAttributes(place.attributes, undefined);
  await clearConfig(place.git);
  rmSync(place.folder, { recursive: true, force: true });
}

/** Bozulmuş kurulumu kayıtlı dillerle yeniden yazar; kayıt yittiyse `language` ile kurar. / Writes a damaged installation again with its recorded languages; uses `language` when the record is lost. */
export async function repair(repoRoot: string, language: Lang, options: FilterOptions = {}): Promise<InstallResult> {
  const place = await locate(repoRoot, options.git), settings = place && readSettings(place.folder);
  const seen = settings?.projects.filter((p) => p.view !== "stored") ?? [];
  if (!place || !settings || seen.length === 0) return install(repoRoot, language, options);
  let result: InstallResult | undefined;
  for (const p of seen) {
    result = await install(repoRoot, p.view as Lang, { ...options, folder: p.folder });
    if (!result.ok) return result;
  }
  return result!;
}

// ── DENETİM / HEALTH CHECK ───────────────────────────────────────────────────

/** Süzgecin durumu; hiçbir şey yazmaz. / State of the filter; writes nothing. */
export async function status(repoRoot: string, options: FilterOptions = {}): Promise<FilterStatus> {
  const place = await locate(repoRoot, options.git);
  if (!place) return { installed: false, healthy: false, problems: [], projects: [] };
  const { git, folder } = place, settings = readSettings(folder), attributes = readText(place.attributes) ?? "";
  const line = attributes.match(BLOCK) !== null;
  const values = await Promise.all(CONFIG.map(async ([key, value]) => (await git.try(["config", "--local", "--get-all", key]))?.trimEnd() === value));
  if (!line && !settings && values.every((v) => !v)) return { installed: false, healthy: false, problems: [], projects: [] };

  const problems: FilterProblem[] = [];
  const program = readText(join(folder, "filter.js"));
  if (!settings || program === undefined || !existsSync(join(folder, "launch.sh"))) problems.push("program-missing");
  else if (existsSync(bundledProgram(options)) && program !== readText(bundledProgram(options))) problems.push("program-outdated");
  if (!line || values.includes(false)) problems.push("configuration-missing");
  const files = await git.sarFiles();
  if ((await foreignAttributes(place, [...new Set(files.map((f) => f.path))])).filter !== undefined) problems.push("foreign-filter");
  if (settings && (await changedRoots(git, files, settings))) problems.push("repository-language-changed");
  if (settings && !problems.includes("program-missing") && !problems.includes("configuration-missing") && (await runsCorrectly(git, settings)) !== undefined) problems.push("does-not-run");
  return { installed: true, healthy: problems.length === 0, problems, projects: settings?.projects ?? [] };
}

async function changedRoots(git: Git, files: readonly IndexEntry[], settings: FilterSettings): Promise<boolean> {
  const roots = files.filter((f) => girisSinifi(f.path) !== undefined && !okunmazMuhurlu(f.path));
  const languages = await storedLanguages(git, roots, undefined);
  return settings.projects.some((p) => p.folder !== "" || roots.some((r) => folderOf(r.path) === "") ? (languages.get(p.folder) ?? p.repository) !== p.repository : false);
}

/** Depoda yanlış dilde duran bir dosya. / A file that is stored in the wrong language. */
export interface MisplacedFile {
  path: string;
  /** `whole`: dosyanın dili yanlış; `mixed`: iki dilin sözcükleri bir arada. / The language of the file is wrong, or it holds words of both. */
  kind: "whole" | "mixed";
}

/**
 * Sahnede yanlış ya da karışık dilde duran dosyalar. Süzgeç çalıştırmayan bir git istemcisi ya da söz dizimi kırık bir
 * dosya böyle bir kayıt bırakabilir. Bütün dosyaları okur; her açılışta değil, istendiğinde çağrılır.
 * Files stored in the wrong or in a mixed language. A git client that runs no filters, or a file with broken syntax, can
 * leave one behind. Reads every file: call it on demand, not at every start.
 */
export async function misplacedFiles(repoRoot: string, options: FilterOptions = {}): Promise<MisplacedFile[]> {
  const place = await locate(repoRoot, options.git), settings = place && readSettings(place.folder);
  if (!place || !settings) return [];
  const objects = new ObjectReader(place.git.program, place.git.root, cleanEnvironment()), result: MisplacedFile[] = [];
  try {
    for (const { path, oid, stage } of await place.git.sarFiles()) {
      if (stage !== 0 || okunmazMuhurlu(path)) continue;
      const project = projectOf(settings, path), bytes = await objects.read(oid), text = bytes && decode(bytes);
      if (text === undefined || project.view === "stored") continue;
      const votes = languageVotes(text), wrong = votes[project.repository === "tr" ? "en" : "tr"];
      if (wrong > 0) result.push({ path, kind: wrong > votes[project.repository] ? "whole" : "mixed" });
    }
  } finally { objects.close(); }
  return result;
}

/** Dosyadaki sözcüklerin dil oyları; kırık dosyada tip ve alan adları komşu işaretten tanınır. / Language votes of the words of a file; in a broken file types and fields are told by the sign after them. */
function languageVotes(text: string): { tr: number; en: number } {
  let tokens: Belirtec[];
  try { tokens = belirtecle(text); }
  catch (error) { if (!(error instanceof SozDizimHatasi)) throw error; tokens = error.tokens ?? []; }
  try { const votes = ayristir(tokens).votes; if (votes) return votes; }
  catch (error) { if (!(error instanceof SozDizimHatasi) && !(error instanceof TypeError)) throw error; }
  const votes = { tr: 0, en: 0 };
  tokens.forEach((t, i) => {
    const next = tokens[i + 1]?.tur, role = next === "ikiNokta" ? "field" : next === "parenAç" ? "type" : undefined;
    const canonical = t.tur === "ad" && role ? canonicalOf(t.deger, role) : undefined;
    if (canonical === undefined || wordFor(canonical, role!, "tr") === wordFor(canonical, role!, "en")) return;
    votes[t.deger === canonical ? "tr" : "en"]++;
  });
  return votes;
}

/**
 * Yanlış dilde saklanmış dosyaları deponun dilinde SAHNELER; işlemeyi kullanıcı yapar. Üstünde kullanıcının
 * sahnelenmiş ya da sahnelenmemiş değişikliği bulunan dosyaya dokunmaz ve onu `skipped` içinde bildirir.
 * STAGES the files that are stored in the wrong language in the language of the repository; the commit is the user's.
 * A file with staged or unstaged changes of the user is left alone and returned in `skipped`.
 */
export async function restoreRepositoryLanguage(repoRoot: string, options: FilterOptions = {}): Promise<{ staged: string[]; skipped: string[] }> {
  const place = await locate(repoRoot, options.git);
  if (!place) return { staged: [], skipped: [] };
  const { git } = place, wrong = (await misplacedFiles(repoRoot, options)).filter((f) => f.kind === "whole").map((f) => f.path);
  if (wrong.length === 0) return { staged: [], skipped: [] };
  await git.try(["update-index", "-q", "--refresh"]);
  const list = async (args: string[]): Promise<string[]> => (await git.try([...args, "--name-only", "-z", "--", ":(top)*.sar"]) ?? "").split("\0").filter(Boolean);
  const busy = new Set([...await list(["diff-files"]), ...await list(["diff-index", "--cached", "HEAD"])]);
  const staged = wrong.filter((p) => !busy.has(p)), skipped = wrong.filter((p) => busy.has(p));
  for (let at = 0; at < staged.length; at += 200) await git.run(["--literal-pathspecs", "add", "--renormalize", "--", ...staged.slice(at, at + 200)], "", { SARMAL_RESTORE_LANGUAGE: "1" });
  return { staged, skipped };
}

// ── SAHNENİN TAZELENMESİ / REFRESHING THE INDEX ──────────────────────────────

/**
 * Bir program dosyayı yalnız dil değiştirerek yeniden yazdığında çağrılır. Git boyu değişen dosyayı içeriğine bakmadan
 * "değişti" sayar; bu işlev kayıtlı boyu siler ve git içeriği yeniden ölçer. Sahnelenmiş içerik değişmez.
 * Call it after a program rewrote files only to change their language. Git calls a file of another size "modified" without
 * reading it; this clears the recorded size, so git measures the content again. The staged content does not change.
 */
export async function refreshIndex(repoRoot: string, paths?: readonly string[], options: FilterOptions = {}): Promise<void> {
  const place = await locate(repoRoot, options.git);
  if (!place) return;
  const { git } = place, wanted = paths && new Set(paths.map((p) => { try { return insidePath(git, p); } catch { return undefined; } }));   // başka deponun dosyası atlanır / a file of another repository is skipped
  // Küçük harfli ve `S` işaretli girdiler git'e "bu dosyaya bakma" denmiş dosyalardır. / Lower case and `S` tags mark files git was told not to look at.
  const watched = new Set((await git.run(["ls-files", "-v", "-z", "--", ":(top)*.sar"])).split("\0").filter((l) => l.startsWith("H ")).map((l) => l.slice(2)));
  const entries = (await git.sarFiles()).filter((e) => e.stage === 0 && watched.has(e.path) && (!wanted || wanted.has(e.path)) && e.oid !== objectName("", e.oid.length === 64 ? "sha256" : "sha1"));
  if (entries.length === 0) return;
  await git.run(["update-index", "-z", "--index-info"], entries.map((e) => `${e.mode} ${e.oid} 0\t${e.path}\0`).join(""));
  await git.try(["update-index", "-q", "--refresh"]);
}

// ── KALDIRMA / REMOVAL ───────────────────────────────────────────────────────

/**
 * Dosyaları deponun diline döndürür ve süzgeci kaldırır. Editörde kaydedilmemiş değişikliği olan dosyaları önce çağıran
 * taraf çevirir. `folder` verilirse yalnız o proje bırakılır; son proje de bırakılınca kurulum silinir.
 * Turns the files back into the language of the repository and removes the filter. Files with unsaved changes in an editor
 * are converted by the caller first. With `folder` only that project is released; the last one takes the installation away.
 */
export async function remove(repoRoot: string, options: FilterOptions = {}): Promise<RemoveResult> {
  const place = await locate(repoRoot, options.git);
  if (!place) return { removed: false, converted: [], left: [] };
  const { git, folder } = place, only = insidePath(git, options.folder);
  const settings = readSettings(folder) ?? await recoveredSettings(git);
  const covered = (path: string): boolean => only === undefined || projectOf(settings, path).folder === only || (only !== "" && path.startsWith(`${only}/`));
  const { converted, left } = await turnBack(git, settings, new Knowledge(folder), covered);

  const projects = settings.projects.map((p) => (only === undefined || p.folder === only || (only !== "" && p.folder.startsWith(`${only}/`)) ? { ...p, view: "stored" as const } : p));
  const last = projects.every((p) => p.view === "stored");
  if (last) await erase(place); else writeSettings(folder, { version: 1, projects });
  if (converted.length > 0) await refreshIndex(repoRoot, converted, options);
  return { removed: last, converted, left };
}

/** Ayar dosyası silinmişse her projenin çevrilmiş olabileceği varsayılır. / When the settings are gone every project may have been converted. */
async function recoveredSettings(git: Git): Promise<FilterSettings> {
  const languages = await storedLanguages(git, await git.sarFiles(), undefined);
  return { version: 1, projects: [...languages].map(([folder, repository]) => ({ folder, repository, view: repository === "tr" ? "en" : "tr" })) };
}

async function turnBack(git: Git, settings: FilterSettings, known: Knowledge, covered: (path: string) => boolean): Promise<{ converted: string[]; left: string[] }> {
  const converted: string[] = [], left: string[] = [], stages = new Map<string, IndexEntry[]>();
  for (const e of await git.sarFiles()) { const list = stages.get(e.path); if (list) list.push(e); else stages.set(e.path, [e]); }
  for (const path of (await git.run(["ls-files", "-o", "-z", "--exclude-standard", "--", ":(top)*.sar"])).split("\0")) if (path) stages.set(path, []);
  const objects = new ObjectReader(git.program, git.root, cleanEnvironment());
  try {
    for (const [path, entries] of stages) {
      const project = projectOf(settings, path);
      if (!covered(path) || project.view === "stored") continue;
      const file = join(git.root, path);
      let bytes: Buffer, mode: number;
      try { if (!lstatSync(file).isFile()) continue; bytes = readFileSync(file); mode = statSync(file).mode; } catch { continue; }
      const text = decode(bytes);
      if (text === undefined) continue;
      const stored: string[] = [];
      for (const e of entries) { const b = await objects.read(e.oid), t = b && decode(b); if (t !== undefined) stored.push(t); }
      const result = cleanText(text, project, stored, known);
      if (result.text === text) continue;
      if (result.left.length > 0 || (!parses(text) && !stored.includes(result.text))) { left.push(path); continue; }
      // Bu sırada başka bir program yazdıysa onun metni kalır. / If another program wrote it meanwhile, its text stays.
      if (!readFileSync(file).equals(bytes)) { left.push(path); continue; }
      writeAtomically(file, result.text, mode);
      converted.push(path);
    }
  } finally { objects.close(); }
  return { converted, left };
}
