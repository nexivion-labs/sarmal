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
//     Dönüşte / On the way back: dosyalar, release(depo), refreshIndex(depo, dosyalar)
//
//   Program ve git ayarı bütün çalışma ağaçlarının ortağıdır; neyin hangi dilde
//   göründüğünü her ağaç kendi kaydında tutar (working-tree-record.ts). Kurulum,
//   hiçbir ağacın ona ihtiyacı kalmayınca silinir.
//   Program and git settings are shared by all working trees; what is shown in which
//   language stands in the record of each tree (working-tree-record.ts). The
//   installation is erased when no tree needs it any more.
//
//   Süzgeç `required` olarak kurulur: çalışmıyorsa git değişmiş dosyayı saklamaz
//   ve durur. Böylece yanlış dil sessizce bir işlemeye giremez.
//   The filter is installed as `required`: when it does not run, git stops instead of
//   storing a changed file. So the wrong language cannot reach a commit in silence.
// ═══════════════════════════════════════════════════════════════════════════

import { execFile } from "node:child_process";
import { constants, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from "node:fs";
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
import { covers, otherLanguage, pathKey, projectOf } from "./git-filter-core.ts";
import type { FilterProject, FilterSettings } from "./git-filter-core.ts";
import { DIFF, DIFF_SCRIPT, LAUNCHER, launcherScript } from "./git-filter-launcher.ts";
import { decode, Knowledge, objectName, ObjectReader, parseIndex, storedForm, writeAtomically } from "./git-filter-program.ts";
import type { IndexEntry } from "./git-filter-program.ts";
import { GitError, gitFailure, GitMissing } from "./language-project.ts";
import { diskPath, filterIsNeeded, LOCK_FILE, needsFilter, processLives, RECORD_FILE, removeEmpty, settingsOf, writeFileAtomic, writeSettings } from "./working-tree-record.ts";
import type { RecordPlace } from "./working-tree-record.ts";

export type { FilterProject } from "./git-filter-core.ts";

export interface FilterOptions {
  /** Yalnız bu proje klasörü (mutlak ya da depoya göreli); verilmezse deponun tamamı. / Only this project folder (absolute or relative); the whole repository when missing. */
  folder?: string;
  /** Klasörün içinde kendi yolunda giden projeler. / Projects inside the folder that go their own way. */
  except?: readonly string[];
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
  | "git-missing"           // git bulunamadı / git was not found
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
  /** Kök dosyasının saklandığı dil değişmiş projeler. / Projects whose stored root file changed its language. */
  changed?: string[];
  /** `.sar` dosyalarını isteyen öteki süzgeç. / The other filter that wants the `.sar` files. */
  foreign?: string;
  /** Kurulumun kaydı yitmiş. / The record of the installation is gone. */
  lost?: true;
  /** Hiçbir çalışma ağacının ihtiyacı kalmamış. / No working tree needs it any more. */
  idle?: true;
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

class Git {
  readonly root: string;
  readonly program: string;
  constructor(root: string, program = "git") { this.root = root; this.program = program; }

  run(args: readonly string[], input?: string | Uint8Array, env: NodeJS.ProcessEnv = {}): Promise<string> {
    return new Promise((done, fail) => {
      const child = execFile(this.program, [...args], { cwd: this.root, maxBuffer: 1 << 30, env: { ...cleanEnvironment(), ...env } }, (error, stdout, stderr) => {
        if (!error) done(stdout); else fail(gitFailure(error, stderr));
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

/** `folder` bütün çalışma ağaçlarının paylaştığı `<git>/sarmal` klasörüdür. / `folder` is `<git>/sarmal`, shared by all working trees. */
interface Place { git: Git; attributes: string; folder: string; record: RecordPlace }

/** Depoyu bulur. / Finds the repository. */
async function locate(repoRoot: string, program: string | undefined): Promise<Place | undefined> {
  if (!existsSync(repoRoot)) return undefined;
  const here = new Git(repoRoot, program);
  const top = (await here.try(["rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/u, "");
  if (!top) return undefined;
  const git = new Git(top, program);
  const paths = (await git.try(["rev-parse", "--git-common-dir", "--git-path", "info/attributes", "--git-dir"]))?.split(/\r?\n/u);
  if (!paths?.[0] || !paths[1] || !paths[2]) return undefined;
  const folder = join(resolve(top, paths[0]), "sarmal");
  return { git, folder, attributes: resolve(top, paths[1]), record: { own: join(resolve(top, paths[2]), "sarmal"), main: folder } };
}

// ── YAZILANLAR / WHAT IS WRITTEN ─────────────────────────────────────────────

const BEGIN = "# sarmal: begin (written by the Sarmal extension, removed together with the filter)", END = "# sarmal: end";
// Kullanıcının son satırı satır sonu taşımıyorsa `~` bunu hatırlatır ve kaldırma o baytı da geri alır.
// When the user's last line had no line end, `~` remembers it and the removal takes that byte back too.
const BLOCK = /(?:\n(?=# sarmal: begin[^\n]* ~\n)|^|(?<=\n))# sarmal: begin[^\n]*\n(?:[^\n]*\n)*?# sarmal: end\r?(?:\n|$)/gu;
// Yol git'e sorulur, böylece klasör taşınınca süzgeç bozulmaz. / The path is asked from git, so moving the folder does not break the filter.
const COMMAND = `sh "$(git rev-parse --git-common-dir)/sarmal/${LAUNCHER}" "$PPID"`;
// `textconv` her sürüm için koşar; ana ağaçta git'e sormadan bulunur. / `textconv` runs for every version; in the main tree it is found without asking git.
const TEXTCONV = `[ -d .git/sarmal ] && git=.git || git=$(git rev-parse --git-common-dir); sh "$git/sarmal/${DIFF}" "$PPID"`;
const CONFIG: readonly (readonly [string, string])[] = [
  ["filter.sarmal.process", COMMAND],
  ["filter.sarmal.required", "true"],
  ["diff.sarmal.textconv", TEXTCONV],
];

const readText = (file: string): string | undefined => { try { return readFileSync(file, "utf8"); } catch { return undefined; } };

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
  for (const section of ["filter.sarmal", "diff.sarmal"]) {
    if (await git.try(["config", "--local", "--get-regexp", `^${section.replace(".", "\\.")}\\.`])) await git.run(["config", "--local", "--remove-section", section]);
  }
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
      const [, name, value] = parts.slice(i, i + 3) as [string, string, string];
      if (value === "unspecified") continue;
      if (name === "diff") result.ownDiff = false;
      else if (value === "unset") continue;
      else if (name === "filter") result.filter ??= value;
      else result.encoding ??= value;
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
      const folder = pathKey(folderOf(path)), list = roots.get(folder);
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
      const language = await majority((p) => pathKey(p).startsWith(`${extraFolder}/`)) ?? read(extraFolder);
      if (language) result.set(extraFolder, language);
    }
    if (!result.has("")) {
      const language = await majority(() => true) ?? read("") ?? (extraFolder === undefined ? undefined : result.get(extraFolder));
      if (language) result.set("", language);
    }
    return result;
  } finally { objects.close(); }
}

/** Git'in bu proje için sakladığı dil; git ya da kök dosya söylemiyorsa tanımsız. / The language git stores for a project; undefined when neither git nor the root file tells. */
export async function repositoryLanguage(repoRoot: string, options: FilterOptions = {}): Promise<Lang | undefined> {
  const place = await locate(repoRoot, options.git);
  if (!place) return undefined;
  const folder = insidePath(place.git, options.folder) ?? "";
  return (await storedLanguages(place.git, await place.git.sarFiles(), folder)).get(folder);
}

/** Mutlak ya da göreli klasörü deponun içindeki yola çevirir. / Turns a folder into its path inside the repository. */
function insidePath(git: Git, folder: string | undefined): string | undefined {
  if (folder === undefined) return undefined;
  const path = isAbsolute(folder) ? relative(diskPath(git.root), diskPath(folder)) : pathKey(folder);
  const clean = path.replaceAll("\\", "/").replace(/^\.\/|\/+$/gu, "");
  if (clean === ".." || clean.startsWith("../") || isAbsolute(clean)) throw new Error(`The folder is outside of the repository: ${folder}`);
  return clean === "." ? "" : clean;
}

// ── DENEME / TRIAL ───────────────────────────────────────────────────────────

const SAMPLE = 'Adım( kod: PROBE-A01, durum: beklemede, ne: "x" )\n';

/** Süzgeci git'in kendisine çalıştırtır ve sonucu ölçer. Çevrilmiş projesi olmayan ağaçta metin olduğu gibi kalmalıdır. / Lets git itself run the filter and measures the result. In a tree without a translated project the text must stay as it is. */
async function runsCorrectly(git: Git, settings: FilterSettings): Promise<string | undefined> {
  const project = settings.projects.find(needsFilter), path = project?.folder ? `${project.folder}/${PROBE}` : PROBE;
  const text = (lang: Lang): string => translateText(SAMPLE, lang).text, given = text(project ? otherLanguage(project.repository) : "en");
  try {
    const found = (await git.run(["hash-object", "--stdin", `--path=${path}`], given)).trim();
    return found === objectName(project ? text(project.repository) : given, found.length === 64 ? "sha256" : "sha1") ? undefined : "the trial file was not translated";
  } catch (error) { return error instanceof Error ? error.message : String(error); }
}

/**
 * Programı gerçekten çalıştırabilen dosyalar. Sürüm yöneticilerinin klasöre göre seçim yapan betiği yerine, arkasındaki dosya yazılır.
 * The executables that can really run the program. The scripts of version managers pick a version by folder; the file behind them is recorded instead.
 */
export async function workingRuntimes(candidates: readonly string[]): Promise<string[]> {
  const real = (file: string): string => { try { return realpathSync(file); } catch { return file; } };
  const behind = (file: string): Promise<string | undefined> => new Promise((done) => {
    execFile(file, ["-e", "process.stdout.write(process.versions.node + '\\n' + process.execPath)"], { timeout: 15_000, env: { ...cleanEnvironment(), ELECTRON_RUN_AS_NODE: "1" } }, (error, stdout) => {
      const [version, path] = stdout.split("\n");
      done(!error && Number.parseInt(version!, 10) >= 18 ? path : undefined);
    });
  });
  const result = new Set<string>();
  for (const file of new Set(candidates)) {
    if (!isAbsolute(file) || !existsSync(file)) continue;
    const path = await behind(file);
    if (path !== undefined) result.add(real(path) === real(file) ? file : path);
  }
  return [...result];
}

/** PATH üzerindeki `node`; VS Code'un kendi çalıştırıcısı yedektir. / `node` on the PATH; the runtime of VS Code is the reserve. */
export function nodesOnPath(): string[] {
  return (process.env["PATH"] ?? "").split(delimiter).filter(isAbsolute).map((folder) => join(folder, process.platform === "win32" ? "node.exe" : "node")).filter((file) => existsSync(file)).slice(0, 2);
}

const bundledProgram = (options: FilterOptions): string => options.program ?? join(__dirname, "git-filter-program.js");

// ── KURMA / INSTALLATION ─────────────────────────────────────────────────────

/** `folder` ve içindeki, `except` dışındaki projeler. / The project at `folder` and those inside it, except `except`. */
function coveredBy(git: Git, options: FilterOptions): (folder: string) => boolean {
  const only = insidePath(git, options.folder), except = (options.except ?? []).map((e) => insidePath(git, e)!);
  return (folder) => (only === undefined || covers(only, folder)) && !except.some((e) => e !== only && covers(e, folder));
}

/** Programı, onu CommonJS kılan paket dosyasını ve başlatıcıyı yazar. / Writes the program, the package file that makes it CommonJS, and the launcher. */
async function writeProgram(folder: string, options: FilterOptions, language: Lang): Promise<void> {
  const runtimes = await workingRuntimes(options.runtimes ?? [...nodesOnPath(), process.execPath]);
  mkdirSync(folder, { recursive: true });
  // Node, `.js` dosyasının türünü üstteki ilk package.json'dan okur; deponunki "module" diyebilir ya da o an okunamaz olabilir.
  // Node reads the kind of a `.js` file from the first package.json above it; the one of the repository may say "module" or be unreadable at the moment.
  writeAtomically(join(folder, "package.json"), COMMONJS);
  writeAtomically(join(folder, "filter.js"), readFileSync(bundledProgram(options)));
  writeAtomically(join(folder, LAUNCHER), launcherScript(runtimes, language), 0o755);
  writeAtomically(join(folder, DIFF), DIFF_SCRIPT, 0o755);
}
const COMMONJS = '{ "type": "commonjs" }\n';

/**
 * Süzgeci kurar ya da ayarını değiştirir; ikinci çağrı zarar vermez. Çalışma dosyalarına dokunmaz.
 * Kurulum yarıda kalırsa ya da deneme başarısızsa kopya eski hâline döner.
 * Installs the filter or changes its settings; calling it twice is harmless. Does not touch the working files.
 * When the installation breaks off or the trial fails the clone goes back to its old state.
 */
export async function install(repoRoot: string, language: Lang, options: FilterOptions = {}): Promise<InstallResult> {
  const refuse = (reason: RefusalReason, detail: string): InstallResult => ({ ok: false, reason, detail });
  let place: Place | undefined;
  try { place = await locate(repoRoot, options.git); }
  catch (error) { if (error instanceof GitMissing) return refuse("git-missing", error.message); throw error; }
  if (!place) return refuse("not-a-repository", repoRoot);
  const { git, folder, record } = place;

  const version = /(\d+)\.(\d+)/u.exec(await git.run(["version"]));
  if (!version || Number(version[1]) < 2 || (Number(version[1]) === 2 && Number(version[2]) < 11)) return refuse("git-too-old", version?.[0] ?? "");
  if (!existsSync(bundledProgram(options))) return refuse("program-missing", bundledProgram(options));

  const files = await git.sarFiles(), only = insidePath(git, options.folder), covered = coveredBy(git, options);
  const foreign = await foreignAttributes(place, [...new Set(files.map((f) => f.path))]);
  if (foreign.filter !== undefined) return refuse("foreign-filter", foreign.filter);
  if (foreign.encoding !== undefined) return refuse("foreign-encoding", foreign.encoding);

  // Bilinen projenin depo dili değişmez: yanlış dilde saklanmış bir kök dosya bütün depoyu çevirtmemeli.
  // The stored language of a known project stays: a root file stored in the wrong language must not turn the whole repository.
  const before = settingsOf(record)?.projects ?? [], known = new Map(before.map((p) => [p.folder, p]));
  const languages = await storedLanguages(git, files, only);
  if (options.repositoryLanguage) {
    languages.set(only ?? "", options.repositoryLanguage);
    if (only === undefined) for (const key of [...languages.keys()]) languages.set(key, options.repositoryLanguage);
    if (!languages.has("")) languages.set("", options.repositoryLanguage);
  }
  if (!languages.has("") || (only !== undefined && !languages.has(only))) return refuse("language-unknown", only ?? "");
  const projects = [...languages].map(([path, stored]): FilterProject => {
    const old = known.get(path);
    return { ...old, folder: path, view: covered(path) ? language : old?.view ?? "stored", repository: options.repositoryLanguage && covered(path) ? options.repositoryLanguage : old?.repository ?? stored };
  });
  for (const old of before) if (!languages.has(old.folder)) projects.push(covered(old.folder) ? { ...old, view: language } : old);

  const takeBack = async (): Promise<void> => { writeSettings(record, before); if (!filterIsNeeded(folder)) await erase(place); };
  let trouble: string | undefined;
  try {
    await writeProgram(folder, options, language);
    writeSettings(record, projects);
    await writeConfig(git);
    // Öznitelik satırı süzgeci açar; bu yüzden en son yazılır. / The attributes line switches the filter on, so it is written last.
    writeAttributes(place.attributes, `*.sar filter=sarmal${foreign.ownDiff ? " diff=sarmal" : ""}`);
    trouble = await runsCorrectly(git, { version: 1, projects });
  } catch (error) { await takeBack().catch(() => undefined); throw error; }
  if (trouble === undefined) return { ok: true, projects, trackedFiles: new Set(files.map((f) => f.path)).size };
  await takeBack();
  return refuse("does-not-run", trouble);
}

/** Kurulumu siler. Kayıt ve kilit kendi sahiplerinindir. / Erases the installation. The record and the lock belong to their owners. */
async function erase(place: Place): Promise<void> {
  writeAttributes(place.attributes, undefined);
  await clearConfig(place.git);
  const names = (folder: string): string[] => { try { return readdirSync(folder); } catch { return []; } };
  for (const name of names(place.folder)) if (name !== RECORD_FILE && name !== LOCK_FILE) rmSync(join(place.folder, name), { recursive: true, force: true });
  for (const name of names(dirname(place.attributes))) if (/^\.sarmal-\d+-\w+\.tmp$/u.test(name)) rmSync(join(dirname(place.attributes), name), { force: true });   // yarıda kesilmiş yazma / an interrupted write
  removeEmpty(place.folder);
}

/** Kurulu programı eklentinin bugünkü hâliyle değiştirir; ayarlara ve dosyalara dokunmaz. / Replaces the installed program with today's one of the extension; settings and files stay. */
export async function renew(repoRoot: string, options: FilterOptions = {}): Promise<void> {
  const place = await locate(repoRoot, options.git), shown = place && settingsOf(place.record)?.projects.find((p) => p.view !== "stored")?.view;
  if (place) await writeProgram(place.folder, options, shown === "tr" ? "tr" : "en");
}

/** Bozulmuş kurulumu kayıtlı dillerle yeniden yazar; kayıt yittiyse `language` ile kurar. / Writes a damaged installation again with its recorded languages; uses `language` when the record is lost. */
export async function repair(repoRoot: string, language: Lang, options: FilterOptions = {}): Promise<InstallResult> {
  const place = await locate(repoRoot, options.git), projects = (place && settingsOf(place.record))?.projects ?? [];
  const seen = projects.filter((p) => p.view !== "stored");
  if (seen.length === 0) return install(repoRoot, language, options);
  let result: InstallResult | undefined;
  for (const p of seen) {
    result = await install(repoRoot, p.view as Lang, { ...options, folder: p.folder, except: projects.filter((q) => q.view !== p.view).map((q) => q.folder) });
    if (!result.ok) return result;
  }
  return result!;
}

// ── DENETİM / HEALTH CHECK ───────────────────────────────────────────────────

/** Süzgecin durumu; hiçbir şey yazmaz. / State of the filter; writes nothing. */
export async function status(repoRoot: string, options: FilterOptions = {}): Promise<FilterStatus> {
  const place = await locate(repoRoot, options.git);
  if (!place) return { installed: false, healthy: false, problems: [], projects: [] };
  const { git, folder } = place, settings = settingsOf(place.record), attributes = readText(place.attributes) ?? "";
  const line = attributes.match(BLOCK) !== null;
  const values = await Promise.all(CONFIG.map(async ([key, value]) => (await git.try(["config", "--local", "--get-all", key]))?.trimEnd() === value));
  if (!line && values.every((v) => !v) && !settings?.projects.some(needsFilter)) return { installed: false, healthy: false, problems: [], projects: [] };

  const problems: FilterProblem[] = [];
  const program = readText(join(folder, "filter.js"));
  if (!settings || program === undefined || !existsSync(join(folder, LAUNCHER)) || !existsSync(join(folder, DIFF)) || readText(join(folder, "package.json")) !== COMMONJS) problems.push("program-missing");
  else if (existsSync(bundledProgram(options)) && (program !== readText(bundledProgram(options)) || readText(join(folder, DIFF)) !== DIFF_SCRIPT)) problems.push("program-outdated");
  if (!line || values.includes(false)) problems.push("configuration-missing");
  const files = await git.sarFiles(), foreign = (await foreignAttributes(place, [...new Set(files.map((f) => f.path))])).filter;
  if (foreign !== undefined) problems.push("foreign-filter");
  const changed = settings ? await changedRoots(git, files, settings) : [];
  if (changed.length > 0) problems.push("repository-language-changed");
  if (settings && !problems.includes("program-missing") && !problems.includes("configuration-missing") && (await runsCorrectly(git, settings)) !== undefined) problems.push("does-not-run");
  return { installed: true, healthy: problems.length === 0, problems, projects: settings?.projects ?? [], ...(changed.length > 0 ? { changed } : {}), ...(foreign !== undefined ? { foreign } : {}), ...(!settings ? { lost: true as const } : filterIsNeeded(folder) ? {} : { idle: true as const }) };
}

/** Kök dosyası depoda artık öteki dilde duran çevrilmiş projeler. / Translated projects whose root file is stored in the other language by now. */
async function changedRoots(git: Git, files: readonly IndexEntry[], settings: FilterSettings): Promise<string[]> {
  const roots = files.filter((f) => girisSinifi(f.path) !== undefined && !okunmazMuhurlu(f.path));
  const languages = await storedLanguages(git, roots, undefined), own = new Set(roots.map((r) => pathKey(folderOf(r.path))));
  return settings.projects.filter((p) => p.view !== "stored" && own.has(p.folder) && (languages.get(p.folder) ?? p.repository) !== p.repository).map((p) => p.folder);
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
  const place = await locate(repoRoot, options.git), settings = place && settingsOf(place.record);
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
export function languageVotes(text: string): { tr: number; en: number } {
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
 * Ölçüm sahnenin bir kopyasında yapılır ve git'in kendi kilidiyle yerine konur: uzun ölçüm başka bir git'i bekletmez,
 * o sırada sahnelenmiş bir değişiklik de ezilmez. Kilit birkaç saniyede boşalmazsa fırlatır.
 * Call it after a program rewrote files only to change their language. Git calls a file of another size "modified" without
 * reading it; this clears the recorded size, so git measures the content again. The staged content does not change.
 * The measuring happens in a copy of the index, which is put in place under git's own lock: no other git waits for the long
 * measuring, and nothing that was staged meanwhile is overwritten. Throws when the lock does not get free in a few seconds.
 */
export async function refreshIndex(repoRoot: string, paths?: readonly string[], options: FilterOptions = {}): Promise<void> {
  const place = await locate(repoRoot, options.git);
  if (!place) return;
  const { git } = place, wanted = paths && new Set(paths.map((p) => { try { return insidePath(git, p); } catch { return undefined; } }));   // başka deponun dosyası atlanır / a file of another repository is skipped
  const index = resolve(git.root, (await git.run(["rev-parse", "--git-path", "index"])).trimEnd());
  // Aynı süreçte aynı sahne için tek tazeleme yürür: bir pencerede aynı deponun iki projesi ya da kaydetme ile dil geçişi
  // aynı anda çağırabilir. Sıraya girmeyen çağrılar birbirinin kopyasını siliyor ve sahneden dosya düşürüyordu.
  // One refresh at a time for one index in one process: two projects of one repository in a window, or a save and a
  // language switch, may call at the same moment. Calls that did not queue removed each other's copy and lost entries.
  const earlier = INDEX_QUEUE.get(index) ?? Promise.resolve();
  const turn = earlier.catch(() => undefined).then(() => refreshIndexAlone(git, index, wanted));
  INDEX_QUEUE.set(index, turn);
  try { await turn; } finally { if (INDEX_QUEUE.get(index) === turn) INDEX_QUEUE.delete(index); }
}

/** Sahne başına süren tazeleme (süreç içi sıra). / The refresh that runs for an index (the queue inside one process). */
const INDEX_QUEUE = new Map<string, Promise<void>>();
/** Kopya adının süreç içi sıra numarası: iki çağrı aynı kopyayı hiçbir zaman paylaşmaz. / The serial of a copy inside the process: two calls never share one copy. */
let copySerial = 0;

async function refreshIndexAlone(git: Git, index: string, wanted: Set<string | undefined> | undefined): Promise<void> {
  const copy = `${index}.sarmal-${process.pid}-${++copySerial}`, env = { GIT_INDEX_FILE: copy };
  const stamp = (): string => { const s = statSync(index, { bigint: true }); return `${s.ino}:${s.size}:${s.mtimeNs}`; };
  if (!existsSync(index)) return;
  clearDeadIndexWork(dirname(index));
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const before = stamp();
      copyFileSync(index, copy);
      // Küçük harfli ve `S` işaretli girdiler git'e "bu dosyaya bakma" denmiş dosyalardır. / Lower case and `S` tags mark files git was told not to look at.
      const watched = new Set((await git.run(["ls-files", "-v", "-z", "--", ":(top)*.sar"], "", env)).split("\0").filter((l) => l.startsWith("H ")).map((l) => l.slice(2)));
      const entries = parseIndex(await git.run(["ls-files", "-s", "-z", "--", ":(top)*.sar"], "", env))
        .filter((e) => e.stage === 0 && watched.has(e.path) && (!wanted || wanted.has(pathKey(e.path))) && e.oid !== objectName("", e.oid.length === 64 ? "sha256" : "sha1"));
      if (entries.length === 0) return;
      await git.run(["update-index", "-z", "--index-info"], entries.map((e) => `${e.mode} ${e.oid} 0\t${e.path}\0`).join(""), env);
      await git.try(["update-index", "-q", "--refresh"], "", env);
      await takeIndexLock(`${index}.lock`, copy);
      if (stamp() === before) { renameSync(`${index}.lock`, index); return; }
      rmSync(`${index}.lock`, { force: true });                  // sahne bu arada değişti; ölçüm yenilenir / the index changed meanwhile; measure again
    }
    throw new GitError("the index keeps changing");
  } finally { for (const file of [copy, `${copy}.lock`]) rmSync(file, { force: true }); }
}

/**
 * Git'in sahne kilidini, yeni sahneyi içine koyarak alır. Kilit kopyanın ikinci adıdır: bir anda doğar ve süreç o anda ölürse kimin olduğu bellidir.
 * Takes git's lock of the index with the new index inside it. The lock is a second name of the copy: it is there at once, and when the
 * process dies at that moment one can tell whose it is.
 */
async function takeIndexLock(lock: string, content: string): Promise<void> {
  for (let waited = 0; ; waited += 100) {
    try {
      try { linkSync(content, lock); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") throw error; copyFileSync(content, lock, constants.COPYFILE_EXCL); }   // ikinci ad tanımayan disk / a disk without second names
      return;
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST" || waited >= 3_000) throw error; }
    await new Promise((done) => { setTimeout(done, 100); });
  }
}

/** Ölmüş bir pencerenin sahne kopyasını ve onunla aynı dosya olan kilidi siler; başkasının kilidine dokunmaz. / Removes the index copy of a dead window and the lock that is the same file; the lock of anybody else stays. */
export function clearDeadIndexWork(gitDirectory: string): void {
  try {
    for (const name of readdirSync(gitDirectory)) {
      const pid = Number(/^index\.sarmal-(\d+)(?:-\d+)?(?:\.lock)?$/u.exec(name)?.[1]);   // eski ad sıra numarası taşımaz / an old name has no serial
      if (!(pid > 0) || pid === process.pid || processLives(pid)) continue;
      const copy = join(gitDirectory, name), lock = join(gitDirectory, "index.lock");
      if (existsSync(lock) && statSync(lock).ino === statSync(copy).ino) rmSync(lock);
      rmSync(copy, { force: true });
    }
  } catch { /* klasör okunamıyor; git kendi sözünü söyler / the folder cannot be read; git tells by itself */ }
}

// ── KALDIRMA / REMOVAL ───────────────────────────────────────────────────────

/**
 * Projeyi bırakır; çalışma dosyaları çağıranın işidir. Hiçbir çalışma ağacının ihtiyacı kalmadıysa kurulum silinir ve `true` döner.
 * Lets a project go; the working files are the caller's work. Erases the installation and returns `true` when no working tree
 * needs it any more.
 */
export async function release(repoRoot: string, options: FilterOptions = {}): Promise<boolean> {
  const place = await locate(repoRoot, options.git);
  if (!place) return false;
  const covered = coveredBy(place.git, options);
  writeSettings(place.record, (settingsOf(place.record)?.projects ?? []).map((p) => (covered(p.folder) ? { ...p, view: "stored" as const } : p)));
  if (filterIsNeeded(place.folder)) return false;
  await erase(place);
  return true;
}

/**
 * Dosyaları deponun diline döndürür ve projeyi bırakır. Editörü bilmez: kaydedilmemiş değişiklikleri olan dosyaları önce
 * çağıran taraf çevirir. Eklentinin dil değişimi dosyaları kendisi döndürür ve yalnız `release` çağırır.
 * Turns the files back into the language of the repository and lets the project go. Knows no editor: files with unsaved changes
 * are converted by the caller first. The language switch of the extension turns the files back itself and calls only `release`.
 */
export async function remove(repoRoot: string, options: FilterOptions = {}): Promise<RemoveResult> {
  const place = await locate(repoRoot, options.git);
  if (!place) return { removed: false, converted: [], left: [] };
  const { git, folder } = place, only = insidePath(git, options.folder);
  const settings = settingsOf(place.record) ?? await recoveredSettings(git);
  const covered = (path: string): boolean => only === undefined || projectOf(settings, path).folder === only || (only !== "" && path.startsWith(`${only}/`));
  const { converted, left } = await turnBack(git, settings, new Knowledge(folder), covered);
  const removed = await release(repoRoot, options);
  if (converted.length > 0) await refreshIndex(repoRoot, converted, options);
  return { removed, converted, left };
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
      let bytes: Buffer;
      try { if (!lstatSync(file).isFile()) continue; bytes = readFileSync(file); } catch { continue; }
      const text = decode(bytes);
      if (text === undefined) continue;
      const stored: string[] = [];
      for (const e of entries) { const b = await objects.read(e.oid), t = b && decode(b); if (t !== undefined) stored.push(t); }
      const next = storedForm(text, project, stored, known);
      if (next === text) continue;
      if (next === undefined) { left.push(path); continue; }
      // Bu sırada başka bir program yazdıysa onun metni kalır. / If another program wrote it meanwhile, its text stays.
      if (!readFileSync(file).equals(bytes)) { left.push(path); continue; }
      writeFileAtomic(file, Buffer.from(next), undefined, undefined, true);
      converted.push(path);
    }
  } finally { objects.close(); }
  return { converted, left };
}
