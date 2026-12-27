// ═══════════════════════════════════════════════════════════════════════════
// language-project.ts — dili değiştirilen proje ve diski / the project whose language changes, and its disk
//
//   Bir dosyanın hangi projeye ait olduğunu, projenin dosyalarını, git'in hâlini,
//   verilen cevabı, tek pencere kilidini ve özgün dosyaların kopyasını bilir. VS Code bilmez.
//   Knows which project a file belongs to, the files of a project, the state of git, the
//   answer that was given, the lock of the working window and the copies of original files.
//   Knows nothing of VS Code.
// ═══════════════════════════════════════════════════════════════════════════

import { execFile, execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { canliGirisSec, girisVarlikAdi, okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { covers, isSkippedFolder, pathKey, type Answer, type FilterProject } from "./git-filter-core.ts";
import { diskPath, isAbandonedWrite, LOCK_FILE, processLives, removeEmpty, settingsOf, writeFileAtomic, writeSettings, type RecordPlace } from "./working-tree-record.ts";

export { otherLanguage, pathKey, type Answer } from "./git-filter-core.ts";
export { writeFileAtomic } from "./working-tree-record.ts";

// ── PROJE / PROJECT ──────────────────────────────────────────────────────────

export interface GitPlace {
  /** Çalışma ağacının kökü. / Root of the working tree. */
  worktree: string;
  /** Bu çalışma ağacının kendi git klasörü; birleştirme izleri burada durur. / Private git folder of this working tree; traces of a merge live here. */
  directory: string;
  /** Bütün çalışma ağaçlarının ortak git klasörü. / Git folder shared by all working trees. */
  common: string;
}

export interface LanguageProject { root: string; name: string; git?: GitPlace }

/** Yol bu klasörün kendisi ya da içinde mi? / Is a path this folder or inside it? */
export const isInside = (folder: string, path: string): boolean => {
  const r = relative(pathKey(folder), pathKey(path));
  return r === "" || (r !== ".." && !r.startsWith(`..${sep}`) && !isAbsolute(r));
};
/** Klasörün çalışma ağacına göreli yolu, git'in yazdığı gibi. / The path of a folder inside its working tree, written as git does. */
export const inTree = (project: LanguageProject, path: string): string => relative(diskPath(project.git?.worktree ?? project.root), diskPath(path)).replaceAll("\\", "/");

/** Dosya gerçekten bu projede mi duruyor? Başka bir yere giden bağ o yerin dosyasıdır. / Does the file really stand in this project? A link to another place is a file of that place. */
export function standsInProject(project: LanguageProject, path: string): boolean {
  try { return !lstatSync(path).isSymbolicLink() && isInside(diskPath(project.root), diskPath(path)); } catch { return true; }   // henüz diskte olmayan dosya / a file that is not on the disk yet
}

/** Klasörü taşıyan git deposu; git süreci çağrılmaz. / The git repository of a folder, found without starting git. */
export function gitPlace(folder: string): GitPlace | undefined {
  for (let at = resolve(folder); ; at = dirname(at)) {
    const entry = join(at, ".git");
    try {
      if (statSync(entry).isDirectory()) return { worktree: at, directory: entry, common: entry };
      const target = /^gitdir: (.+)$/mu.exec(readFileSync(entry, "utf8"))?.[1]?.trim();
      if (target) {
        const directory = resolve(at, target);
        let common = directory;
        try { common = resolve(directory, readFileSync(join(directory, "commondir"), "utf8").trim()); } catch { /* alt modül / a submodule */ }
        return { worktree: at, directory, common };
      }
    } catch { /* burada depo yok / no repository here */ }
    if (dirname(at) === at) return undefined;
  }
}

/** Bitmemiş birleştirme, taban değiştirme ya da seçme; çözülmemiş bir `.sar` çakışması da öyle. / An unfinished merge, rebase, cherry-pick or revert, and an unresolved conflict in a `.sar` file. */
export function gitIsBusy(git: GitPlace | undefined, program?: string): boolean {
  return git !== undefined && (["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply"].some((n) => existsSync(join(git.directory, n))) || hasConflicts(git, program));
}

const conflicts = new Map<string, { stamp: string; found: boolean }>();
/** `git stash pop` ve `git merge --squash` çakışması yalnız sahnede iz bırakır. Sahne değişmedikçe git'e yeniden sorulmaz. / A conflict of `git stash pop` and `git merge --squash` leaves its trace only in the index. Git is asked again only when the index has changed. */
function hasConflicts(git: GitPlace, program = "git"): boolean {
  let stamp: string;
  try { const s = statSync(join(git.directory, "index"), { bigint: true }); stamp = `${s.ino}:${s.size}:${s.mtimeNs}`; } catch { return false; }
  const last = conflicts.get(git.directory);
  if (last?.stamp === stamp) return last.found;
  try {
    const found = execFileSync(program, ["-C", git.worktree, "ls-files", "-u", "-z", "--", ":(top)*.sar"], { env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).length > 0;
    conflicts.set(git.directory, { stamp, found });
    return found;
  } catch { return false; }                                      // git yok ya da reddediyor; bunu işin kendisi söyler / git is missing or refuses; the work itself tells that
}

function projectAt(root: string, git: GitPlace | undefined): LanguageProject {
  let entry: string | undefined;
  try { entry = canliGirisSec(readdirSync(root)); } catch { /* okunamayan klasör / unreadable folder */ }
  return { root, name: (entry && girisVarlikAdi(join(root, entry))) || basename(root), ...(git ? { git } : {}) };
}

/** Projenin kendi kök dosyası. / The root file of the project itself. */
export function rootFile(project: LanguageProject): string | undefined {
  try { const name = canliGirisSec(readdirSync(project.root)); return name && join(project.root, name); } catch { return undefined; }
}
/** Kök dosyanın diskteki dili. / The language of the root file on the disk. */
export function rootLanguage(project: LanguageProject): Lang | undefined {
  const file = rootFile(project);
  try { return file === undefined ? undefined : findSourceLanguage(readFileSync(file, "utf8")); } catch { return undefined; }
}

/**
 * Dosyanın projesi ve onu saran projeler, en yakından en dışa. Arama git deposunun dışına çıkmaz; kök dosyası olmayan
 * klasörde proje, deponun ya da çalışma alanının köküdür. Çalışma alanı dışındaki dosyanın projesi yoktur.
 * The project of a file and the projects around it, nearest first. The search stays inside the git repository. Without a
 * root file the project is the repository or the workspace folder. A file outside the workspace has no project.
 */
export function projectsAround(file: string, workspaceFolders: readonly string[]): LanguageProject[] {
  const folder = workspaceFolders.filter((f) => isInside(f, file)).sort((a, b) => b.length - a.length)[0];
  if (folder === undefined) return [];
  const git = gitPlace(dirname(file)), result: LanguageProject[] = [];
  for (let at = dirname(file); ; at = dirname(at)) {
    let entry: string | undefined;
    try { entry = canliGirisSec(readdirSync(at)); } catch { /* okunamayan klasör / unreadable folder */ }
    if (entry !== undefined) result.push(projectAt(at, git));
    if (at === git?.worktree || dirname(at) === at) break;
    // Git yoksa ilk kök yeter: üst klasörün işi sorulmaz. / Without git the first root is enough.
    if (!git && result.length > 0) break;
  }
  return result.length > 0 ? result : [projectAt(git?.worktree ?? folder, git)];
}

/**
 * Projenin çevrilebilir `.sar` dosyaları. Mühürlü dosyalar, gizli klasörler, iç içe depolar ve `except` klasörleri dışarıda kalır.
 * The `.sar` files of a project that may be translated. Sealed files, hidden folders, nested repositories and `except` stay out.
 */
export async function sarFiles(project: LanguageProject, except: readonly string[] = [], leftovers: string[] = []): Promise<string[]> {
  const found: string[] = [], others = new Set(except.map(pathKey));
  const walk = async (folder: string): Promise<void> => {
    let entries;
    try { entries = await readdir(folder, { withFileTypes: true }); } catch { return; }
    if (folder !== project.root && (others.has(pathKey(folder)) || entries.some((e) => e.name === ".git"))) return;
    for (const e of entries) {
      const path = join(folder, e.name);
      if (e.isDirectory()) { if (!isSkippedFolder(e.name)) await walk(path); }
      else if (e.isFile() && e.name.endsWith(".sar") && !okunmazMuhurlu(relative(project.root, path))) found.push(path);
      else if (e.isFile() && e.name.includes(".sar.") && isAbandonedWrite(e.name)) leftovers.push(path);   // yarıda kesilmiş yazma / an interrupted write
    }
  };
  await walk(project.root);
  return found.sort();
}

const digest = (data: string | Uint8Array, algorithm = "sha1"): string => createHash(algorithm).update(data).digest("hex");
export const digestOf = (bytes: Uint8Array): string => digest(bytes);

// ── CEVAP VE KAYIT / THE ANSWER AND THE RECORD ───────────────────────────────

export interface LanguageChoice {
  /** `follow`: dosyalar seçilen dili izler. `keep`: olduğu gibi kalır. / Files follow the chosen language, or stay as they are. */
  answer: Answer;
  /** Projenin evi: git'in sakladığı dil, git yoksa ilk çeviriden önceki dil. Proje evindeyse yazılmaz. / Home of the project: the language git stores, without git the one before the first translation. Missing while the project is at home. */
  original?: Lang;
  /** Bu çalışma ağacında dosyaların dili; `pending` yarım kalmış işi söyler. / Language of the files in this working tree; `pending` tells of unfinished work. */
  places: Record<string, { language: Lang; pending?: Lang }>;
}

/** Projenin bu çalışma ağacındaki kaydı. / The record of a project in this working tree. */
export type SwitchRecord = Omit<FilterProject, "folder">;

/**
 * Cevap kullanıcınındır ve eklentinin kendi klasöründe durur. Dosyaların hâli ise çalışma ağacınındır ve onun git
 * klasöründe durur; bütün pencereler, editörler ve git süzgeci aynısını okur.
 * The answer belongs to the user and lives in the extension's own folder. The state of the files belongs to the working tree
 * and lives in its git folder; every window, every editor and the git filter read the same.
 */
export class LanguageChoices {
  private readonly storage: string;
  constructor(storage: string) { this.storage = storage; }

  /** Önce bu çalışma ağacının, sonra kopyanın adı; yeni bir ağaç kopyanın son cevabıyla başlar. / The name of this working tree first, then that of the clone; a new tree starts with the last answer of the clone. */
  private keys(project: LanguageProject): string[] {
    return project.git ? [project.git.worktree, project.git.common].map((folder) => `${diskPath(folder)}|${inTree(project, project.root)}`) : [diskPath(project.root)];
  }
  private file(key: string): string { return join(this.storage, "project-languages", `${digest(key)}.json`); }
  key(project: LanguageProject): string { return this.keys(project)[0]!; }

  answer(project: LanguageProject): Answer | undefined {
    for (const key of this.keys(project)) {
      try {
        const { answer } = JSON.parse(readFileSync(this.file(key), "utf8")) as { answer?: Answer };
        if (answer === "follow" || answer === "keep") return answer;
      } catch { /* cevap yok / no answer */ }
    }
    return undefined;
  }
  /** Bitişte yazılacak klasör yazılabiliyor mu? İlk dosya değişmeden sorulur; yazılamıyorsa fırlatır. / Can the folder be written that the end of the work needs? Asked before the first file changes; throws when not. */
  tryStorage(): void {
    const probe = join(this.storage, `probe-${process.pid}`);
    mkdirSync(this.storage, { recursive: true });
    try { writeFileSync(probe, "x"); } finally { rmSync(probe, { force: true }); }
  }
  setAnswer(project: LanguageProject, answer: Answer): void {
    mkdirSync(join(this.storage, "project-languages"), { recursive: true });
    for (const key of this.keys(project)) writeFileAtomic(this.file(key), Buffer.from(JSON.stringify({ project: key, answer }, null, 1)));
  }

  private place(project: LanguageProject): RecordPlace {
    if (project.git) return { own: join(project.git.directory, "sarmal"), main: join(project.git.common, "sarmal") };
    const folder = join(this.storage, "places", digest(diskPath(project.root)));
    return { own: folder, main: folder };
  }
  /** Proje evindeyse tanımsız. / Undefined while the project is at home. */
  record(project: LanguageProject): SwitchRecord | undefined {
    const folder = inTree(project, project.root), entry = settingsOf(this.place(project))?.projects.find((p) => p.folder === folder);
    return entry && (entry.view !== "stored" || entry.open) ? entry : undefined;
  }
  /** Kendi cevabı olmayan iç projeler dıştakiyle birlikte değişir. / Inner projects without an answer of their own change with the outer one. */
  setRecord(project: LanguageProject, record: SwitchRecord | undefined, except: readonly string[] = []): void {
    const place = this.place(project), folder = inTree(project, project.root), others = except.map((e) => inTree(project, e));
    const { language, left } = record?.open ?? {}, open = language && { language, ...(left ? { left } : {}) };
    const projects = (settingsOf(place)?.projects ?? []).map((p): FilterProject => {
      if (p.folder === folder) return { folder, ...(record ?? { view: "stored", repository: p.repository }) };
      if (!covers(folder, p.folder) || others.some((e) => covers(e, p.folder))) return p;
      return { folder: p.folder, view: record?.view ?? "stored", repository: p.repository, ...(open ? { open } : {}) };
    });
    if (record && !projects.some((p) => p.folder === folder)) projects.push({ folder, ...record });
    writeSettings(place, projects);
  }

  read(project: LanguageProject): LanguageChoice | undefined {
    const answer = this.answer(project), record = this.record(project);
    if (!answer) return undefined;
    if (!record) return { answer, places: {} };
    const { view, repository, open } = record;
    return { answer: open?.answer ?? answer, original: repository, places: { [project.root]: { language: view === "stored" ? repository : view, ...(open ? { pending: open.language } : {}) } } };
  }
  write(project: LanguageProject, { answer, original, places }: LanguageChoice): void {
    this.setAnswer(project, answer);
    const place = places[project.root];
    if (!place || !original) return;
    const open = place.pending && { language: place.pending, answer };
    this.setRecord(project, place.language === original && !open ? undefined : { view: place.language === original ? "stored" : place.language, repository: original, ...(open ? { open } : {}) });
  }
}

// ── TEK PENCERE / ONE WINDOW ─────────────────────────────────────────────────

const BEAT_MS = 2_000, SILENT_LOOKS = 30;

const lockFile = (project: LanguageProject, storage: string): string =>
  project.git ? join(project.git.common, "sarmal", LOCK_FILE) : join(storage, "locks", `${digest(diskPath(project.root))}.lock`);

/** Bakılan kilitler ve değişmeden kaç kez görüldükleri; uyuyan bir bilgisayarın süresi sayılmaz. / Locks we looked at and how often they were seen unchanged; the time a computer sleeps does not count. */
const seen = new Map<string, { mark: string; looks: number; at: number }>();

/** Kilit yaşayan bir pencerenin mi? Süreci ölmüş ya da uzun süre nabız vermeyen kilit sayılmaz. / Does a living window hold the lock? Not when its process is gone or gives no sign of life for long. */
export function lockIsHeld(project: LanguageProject, storage: string): boolean {
  const file = lockFile(project, storage);
  let text: string, mark: string;
  try { text = readFileSync(file, "utf8"); mark = `${text}|${statSync(file).mtimeMs}`; } catch { seen.delete(file); return false; }
  try { if (!processLives((JSON.parse(text) as { pid: number }).pid)) return false; } catch { /* yazılmakta olan kilit canlıdır / a lock being written is alive */ }
  const last = seen.get(file), now = Date.now();
  if (last?.mark !== mark) { seen.set(file, { mark, looks: 1, at: now }); return true; }
  if (Math.abs(now - last.at) >= 900) { last.looks++; last.at = now; }
  return last.looks < SILENT_LOOKS;
}

/** Aynı kopyada iki pencere birden dosya değiştirmesin. Kilit başkasındaysa tanımsız döner. / Keeps two windows from changing the files of one clone together. Undefined when another one holds the lock. */
export async function lockProject(project: LanguageProject, storage: string): Promise<(() => void) | undefined> {
  const file = lockFile(project, storage), content = JSON.stringify({ pid: process.pid, token: randomUUID() });
  const mine = (): boolean => { try { return readFileSync(file, "utf8") === content; } catch { return false; } };
  mkdirSync(dirname(file), { recursive: true });
  try { writeFileSync(file, content, { flag: "wx" }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") { rmSync(file, { force: true }); removeEmpty(dirname(file)); throw error; }
    if (lockIsHeld(project, storage)) return undefined;
    // Ölü kilidi aynı anda iki pencere devralabilir; son yazan kazanır ve öteki bunu görür. / Two windows may take over a dead lock at once; the last writer wins, and the other one sees it.
    writeFileAtomic(file, Buffer.from(content));
    await new Promise((done) => { setTimeout(done, 80); });
    if (!mine()) return undefined;
  }
  const beat = setInterval(() => { try { utimesSync(file, new Date(), new Date()); } catch { /* sonraki vuruşta / at the next beat */ } }, BEAT_MS);
  beat.unref();
  return () => { clearInterval(beat); if (mine()) rmSync(file, { force: true }); removeEmpty(dirname(file)); };
}

/** Ölmüş bir pencerenin kilidini, onu alıp bırakarak kaldırır. / Removes the lock of a dead window by taking it and letting it go. */
export async function dropDeadLock(project: LanguageProject, storage: string): Promise<void> {
  try { if (existsSync(lockFile(project, storage)) && !lockIsHeld(project, storage)) (await lockProject(project, storage))?.(); } catch { /* salt okunur klasör / a read-only folder */ }
}

// ── ÖZGÜN HÂL / THE ORIGINALS ────────────────────────────────────────────────

/** Git bu klasörde çalışmıyorsa nedeni: bulunamadı ya da kendisi reddediyor. / Why git does not work in this folder, if it does not: it was not found, or it refuses. */
export const gitTrouble = (project: LanguageProject, git = "git"): Promise<Error | undefined> => new Promise((done) => {
  execFile(git, ["-C", project.root, "rev-parse", "--git-dir"], { env: { ...process.env, LC_ALL: "C" } }, (error, _, stderr) => { done(error ? gitFailure(error, stderr) : undefined); });
});
/** Git yok ya da yalnız Xcode'u çağıran bir taslak var. / There is no git, or only the stub that asks for Xcode. */
export class GitMissing extends Error {}
export class GitError extends Error {}
export const gitFailure = (error: Error, stderr: string): Error =>
  new ((error as NodeJS.ErrnoException).code === "ENOENT" || /xcode-select|xcrun: error/u.test(stderr) ? GitMissing : GitError)(stderr.trim() || error.message);

/** Git'in dizinde tuttuğu `.sar` dosyaları: mutlak yol (`pathKey`) → nesne kimliği. / The `.sar` files in the git index: absolute path (`pathKey`) to object id. */
export async function gitIndex(project: LanguageProject, git?: string): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!project.git) return result;
  const out = await runGit(project.root, ["ls-files", "-s", "-z", "--", "."], "", git);
  for (const entry of out?.toString("utf8").split("\0") ?? []) {
    const m = /^\d+ ([0-9a-f]+) 0\t(.+\.sar)$/su.exec(entry);
    if (m) result.set(pathKey(join(project.root, m[2]!)), m[1]!);
  }
  return result;
}

/** Bu baytlar git'te aynen duruyor mu? / Does git hold exactly these bytes? */
export function gitHolds(objectId: string | undefined, bytes: Uint8Array): boolean {
  if (objectId === undefined) return false;
  return digest(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]), objectId.length === 64 ? "sha256" : "sha1") === objectId;
}

/** Nesnelerin içerikleri, tek git süreciyle. / Contents of the objects, with one git process. */
export async function gitContents(project: LanguageProject, ids: readonly string[], git?: string): Promise<Map<string, Buffer>> {
  const result = new Map<string, Buffer>();
  if (ids.length === 0) return result;
  const out = await runGit(project.root, ["cat-file", "--batch"], ids.join("\n") + "\n", git);
  for (let at = 0; out && at < out.length;) {
    const end = out.indexOf(10, at);
    if (end < 0) break;
    const m = /^([0-9a-f]+) blob (\d+)$/u.exec(out.toString("latin1", at, end));
    at = end + 1;
    if (!m) continue;                                            // eksik nesne / a missing object
    result.set(m[1]!, out.subarray(at, at + Number(m[2])));
    at += Number(m[2]) + 1;
  }
  return result;
}

/** Git'in çıktısı; git yoksa ya da hata verirse tanımsız. / Output of git; undefined without git or on an error. */
function runGit(folder: string, args: readonly string[], input = "", git = "git"): Promise<Buffer | undefined> {
  return new Promise((done) => {
    const child = spawn(git, ["-C", folder, ...args], { env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, stdio: ["pipe", "pipe", "ignore"] });
    const parts: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => { parts.push(d); });
    child.stdin.on("error", () => { /* git erken kapandı / git closed early */ });
    child.on("error", () => { done(undefined); });
    child.on("close", (code) => { done(code === 0 ? Buffer.concat(parts) : undefined); });
    child.stdin.end(input);
  });
}

const KEEP_DAYS = 30;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/u;

/** Özgün dosyaların 30 günlük kopyası. / Copies of original files, kept for 30 days. */
export class Originals {
  private readonly folder: string;
  private readonly project: LanguageProject;
  private current: string | undefined;
  private known: Map<string, string> | undefined;

  constructor(storage: string, project: LanguageProject) {
    this.project = project;
    this.folder = join(storage, "originals", digest(diskPath(project.root)));
  }
  private place(path: string, after: string): string { return `${pathKey(relative(this.project.root, path))}\n${after}`; }

  /** Dosya yazılmadan önce çağrılır; kopya diske inmeden dönmez. / Call it before the file is written; returns when the copy is on the disk. */
  keep(path: string, before: Uint8Array, after: Uint8Array, now = new Date()): void {
    this.current ??= join(this.folder, now.toISOString().replace(/[:.]/gu, "-"));
    const name = relative(this.project.root, path);
    // Aynı dosyanın ikinci kopyası ilkini ezmez. / A second copy of the same file does not replace the first.
    let shelf = "files", copy = join(this.current, shelf, name);
    for (let n = 2; existsSync(copy); n++) { shelf = `files-${n}`; copy = join(this.current, shelf, name); }
    mkdirSync(dirname(copy), { recursive: true });
    writeFileAtomic(copy, before);
    appendFileSync(join(this.current, "index.jsonl"), JSON.stringify({ path: name, copy: join(shelf, name), after: digest(after) }) + "\n");
    this.known?.set(this.place(path, digest(after)), copy);
  }

  /** Bu metne çevrilmiş olan özgün dosya. / The original that was turned into these bytes. */
  of(path: string, bytes: Uint8Array): Buffer | undefined {
    if (!this.known) {
      this.known = new Map();
      for (const stamp of this.stamps()) {
        let lines: string[] = [];
        try { lines = readFileSync(join(this.folder, stamp, "index.jsonl"), "utf8").split("\n"); } catch { /* yarım kalmış kopya / an unfinished copy */ }
        for (const line of lines) {
          try { const e = JSON.parse(line) as { path: string; copy: string; after: string }; this.known.set(`${pathKey(e.path)}\n${e.after}`, join(this.folder, stamp, e.copy)); }
          catch { /* yarım satır / an unfinished line */ }
        }
      }
    }
    const copy = this.known.get(this.place(path, digest(bytes)));
    try { return copy === undefined ? undefined : readFileSync(copy); } catch { return undefined; }
  }
  private stamps(): string[] { try { return readdirSync(this.folder).filter((n) => STAMP.test(n)).sort(); } catch { return []; } }
}

/** 30 günü dolan kopyaları siler. / Removes copies older than 30 days. */
export function pruneOriginals(storage: string, now = Date.now()): void {
  const folder = join(storage, "originals");
  let projects: string[] = [];
  try { projects = readdirSync(folder); } catch { return; }
  for (const project of projects) {
    let stamps: string[] = [];
    try { stamps = readdirSync(join(folder, project)).filter((n) => STAMP.test(n)); } catch { continue; }
    for (const stamp of stamps) {
      const time = Date.parse(stamp.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z$/u, "T$1:$2:$3.$4Z"));
      if (now - time > KEEP_DAYS * 86_400_000) rmSync(join(folder, project, stamp), { recursive: true, force: true });
    }
  }
}
