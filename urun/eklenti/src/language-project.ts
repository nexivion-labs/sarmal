// ═══════════════════════════════════════════════════════════════════════════
// language-project.ts — dili değiştirilen proje ve diski / the project whose language changes, and its disk
//
//   Bir dosyanın hangi projeye ait olduğunu, projenin dosyalarını, git'in hâlini,
//   verilen cevabı ve özgün dosyaların kopyasını bilir. VS Code bilmez.
//   Knows which project a file belongs to, the files of a project, the state of git,
//   the answer that was given and the copies of original files. Knows nothing of VS Code.
// ═══════════════════════════════════════════════════════════════════════════

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync, chmodSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync,
  renameSync, rmSync, statSync, writeFileSync, writeSync,
} from "node:fs";
import { readdir } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { canliGirisSec, girisVarlikAdi, okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";

export const otherLanguage = (lang: Lang): Lang => (lang === "tr" ? "en" : "tr");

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

const inside = (folder: string, path: string): boolean => {
  const r = relative(folder, path);
  return r === "" || (r !== ".." && !r.startsWith(`..${sep}`) && !isAbsolute(r));
};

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

/** Bitmemiş birleştirme, taban değiştirme ya da seçme. / An unfinished merge, rebase, cherry-pick or revert. */
export function gitIsBusy(git: GitPlace | undefined): boolean {
  return git !== undefined && ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply"].some((n) => existsSync(join(git.directory, n)));
}

function projectAt(root: string, git: GitPlace | undefined): LanguageProject {
  let entry: string | undefined;
  try { entry = canliGirisSec(readdirSync(root)); } catch { /* okunamayan klasör / unreadable folder */ }
  return { root, name: (entry && girisVarlikAdi(join(root, entry))) || basename(root), ...(git ? { git } : {}) };
}

/**
 * Dosyanın projesi ve onu saran projeler, en yakından en dışa. Arama git deposunun dışına çıkmaz; kök dosyası olmayan
 * klasörde proje, deponun ya da çalışma alanının köküdür. Çalışma alanı dışındaki dosyanın projesi yoktur.
 * The project of a file and the projects around it, nearest first. The search stays inside the git repository. Without a
 * root file the project is the repository or the workspace folder. A file outside the workspace has no project.
 */
export function projectsAround(file: string, workspaceFolders: readonly string[]): LanguageProject[] {
  const folder = workspaceFolders.filter((f) => inside(f, file)).sort((a, b) => b.length - a.length)[0];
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

const SKIPPED = new Set(["node_modules", "dist", "out", "__pycache__"]);

/**
 * Projenin çevrilebilir `.sar` dosyaları. Mühürlü dosyalar, gizli klasörler, iç içe depolar ve `except` klasörleri dışarıda kalır.
 * The `.sar` files of a project that may be translated. Sealed files, hidden folders, nested repositories and `except` stay out.
 */
export async function sarFiles(project: LanguageProject, except: readonly string[] = [], leftovers: string[] = []): Promise<string[]> {
  const found: string[] = [];
  const walk = async (folder: string): Promise<void> => {
    let entries;
    try { entries = await readdir(folder, { withFileTypes: true }); } catch { return; }
    if (folder !== project.root && (except.includes(folder) || entries.some((e) => e.name === ".git"))) return;
    for (const e of entries) {
      const path = join(folder, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith(".") && !SKIPPED.has(e.name)) await walk(path); }
      else if (e.isFile() && e.name.endsWith(".sar") && !okunmazMuhurlu(relative(project.root, path))) found.push(path);
      else if (e.isFile() && e.name.endsWith(`.sar${TEMPORARY}`)) leftovers.push(path);   // yarıda kesilmiş yazma / an interrupted write
    }
  };
  await walk(project.root);
  return found.sort();
}

// ── YAZMA / WRITING ──────────────────────────────────────────────────────────

const TEMPORARY = ".sarmal-tmp";

/**
 * Dosyayı bütün hâlde değiştirir: yanına yazar, diske indirir, sonra adını verir. Yarıda kesilen iş eski dosyayı bırakır.
 * Replaces a file as a whole: writes next to it, flushes, then renames. An interrupted run leaves the old file.
 */
export function writeFileAtomic(path: string, bytes: Uint8Array): void {
  const temporary = `${path}${TEMPORARY}`;
  let mode: number | undefined;
  try { mode = statSync(path).mode & 0o7777; } catch { /* yeni dosya / a new file */ }
  try {
    const handle = openSync(temporary, "w", mode ?? 0o644);
    try { for (let at = 0; at < bytes.length;) at += writeSync(handle, bytes, at); fsyncSync(handle); } finally { closeSync(handle); }
    if (mode !== undefined) chmodSync(temporary, mode);
    renameSync(temporary, path);
  } catch (error) { rmSync(temporary, { force: true }); throw error; }
}

const digest = (data: string | Uint8Array, algorithm = "sha1"): string => createHash(algorithm).update(data).digest("hex");

// ── CEVAP / THE ANSWER ───────────────────────────────────────────────────────

export interface LanguageChoice {
  /** `follow`: dosyalar seçilen dili izler. `keep`: olduğu gibi kalır. / Files follow the chosen language, or stay as they are. */
  answer: "follow" | "keep";
  /** İlk çeviriden önceki dil; git deposunun dili. / Language before the first translation; the language of the repository. */
  original: Lang;
  /** Çalışma ağacı başına son tamamlanan dil; `pending` yarım kalmış işi söyler. / Last finished language per working tree; `pending` tells of unfinished work. */
  places: Record<string, { language: Lang; pending?: Lang }>;
}

/** Cevaplar eklentinin kendi klasöründe proje başına bir dosyadır; bütün pencereler aynısını okur. / One file per project in the extension's own folder; every window reads the same. */
export class LanguageChoices {
  private readonly folder: string;
  constructor(storage: string) { this.folder = join(storage, "project-languages"); }

  key(project: LanguageProject): string {
    return project.git ? `${project.git.common}|${relative(project.git.worktree, project.root)}` : project.root;
  }
  private file(project: LanguageProject): string { return join(this.folder, `${digest(this.key(project))}.json`); }

  read(project: LanguageProject): LanguageChoice | undefined {
    try {
      const c = JSON.parse(readFileSync(this.file(project), "utf8")) as LanguageChoice;
      return (c.answer === "follow" || c.answer === "keep") && c.places ? c : undefined;
    } catch { return undefined; }
  }
  write(project: LanguageProject, choice: LanguageChoice): void {
    mkdirSync(this.folder, { recursive: true });
    writeFileAtomic(this.file(project), Buffer.from(JSON.stringify({ project: this.key(project), ...choice }, null, 1)));
  }
  /** En yakın cevaplı proje. / The nearest project with an answer. */
  nearest(projects: readonly LanguageProject[]): { project: LanguageProject; choice: LanguageChoice } | undefined {
    for (const project of projects) { const choice = this.read(project); if (choice) return { project, choice }; }
    return undefined;
  }
}

// ── TEK PENCERE / ONE WINDOW ─────────────────────────────────────────────────

const LOCK_AGE_MS = 15 * 60_000;

/** Aynı projeyi iki pencere birden çevirmesin. Kilit alınamazsa tanımsız döner. / Keeps two windows from translating the same project. Undefined when another one holds the lock. */
export function lockProject(project: LanguageProject, storage: string): (() => void) | undefined {
  const file = project.git ? join(project.git.common, "sarmal", "translate.lock") : join(storage, "locks", `${digest(project.root)}.lock`);
  mkdirSync(dirname(file), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(file, JSON.stringify({ pid: process.pid }), { flag: "wx" });
      return () => { rmSync(file, { force: true }); };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (!lockIsDead(file)) return undefined;
      rmSync(file, { force: true });
    }
  }
  return undefined;
}

function lockIsDead(file: string): boolean {
  try {
    if (Date.now() - statSync(file).mtimeMs > LOCK_AGE_MS) return true;
    const { pid } = JSON.parse(readFileSync(file, "utf8")) as { pid: number };
    try { process.kill(pid, 0); return false; } catch (error) { return (error as NodeJS.ErrnoException).code === "ESRCH"; }
  } catch { return false; }                                     // yazılmakta olan kilit canlı sayılır / a lock being written counts as alive
}

// ── ÖZGÜN HÂL / THE ORIGINALS ────────────────────────────────────────────────

/** Git'in dizinde tuttuğu `.sar` dosyaları: mutlak yol → nesne kimliği. / The `.sar` files in the git index: absolute path to object id. */
export async function gitIndex(project: LanguageProject): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!project.git) return result;
  const out = await runGit(project.root, ["ls-files", "-s", "-z", "--", "."]);
  for (const entry of out?.toString("utf8").split("\0") ?? []) {
    const m = /^\d+ ([0-9a-f]+) 0\t(.+\.sar)$/su.exec(entry);
    if (m) result.set(join(project.root, m[2]!), m[1]!);
  }
  return result;
}

/** Bu baytlar git'te aynen duruyor mu? / Does git hold exactly these bytes? */
export function gitHolds(objectId: string | undefined, bytes: Uint8Array): boolean {
  if (objectId === undefined) return false;
  return digest(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]), objectId.length === 64 ? "sha256" : "sha1") === objectId;
}

/** Nesnelerin içerikleri, tek git süreciyle. / Contents of the objects, with one git process. */
export async function gitContents(project: LanguageProject, ids: readonly string[]): Promise<Map<string, Buffer>> {
  const result = new Map<string, Buffer>();
  if (ids.length === 0) return result;
  const out = await runGit(project.root, ["cat-file", "--batch"], ids.join("\n") + "\n");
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
function runGit(folder: string, args: readonly string[], input = ""): Promise<Buffer | undefined> {
  return new Promise((done) => {
    const child = spawn("git", ["-C", folder, ...args], { env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, stdio: ["pipe", "pipe", "ignore"] });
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
    this.folder = join(storage, "originals", digest(project.root));
  }
  private place(path: string, after: string): string { return `${relative(this.project.root, path)}\n${after}`; }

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
          try { const e = JSON.parse(line) as { path: string; copy: string; after: string }; this.known.set(`${e.path}\n${e.after}`, join(this.folder, stamp, e.copy)); }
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
