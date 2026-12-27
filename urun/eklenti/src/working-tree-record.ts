// ═══════════════════════════════════════════════════════════════════════════
// working-tree-record.ts — çalışma ağacının kaydı / the record of a working tree
//
//   Hangi projenin dosyaları hangi dilde duruyor, hangi değişim yarım kaldı? Cevap tek
//   dosyadadır ve o dosya ağacın kendi git klasöründe yaşar. Süzgeç, bütün pencereler ve
//   bütün editörler aynı kaydı okur; ağaç silinince kaydı da gider.
//   Which project is shown in which language, and which switch is unfinished? One file
//   answers, and it lives in the private git folder of the tree. The filter, every window
//   and every editor read the same record; it goes when the tree goes.
//
//     ana ağaç / main tree       <git>/sarmal/settings.json
//     ek ağaç / linked tree      <git>/worktrees/<ad>/sarmal/settings.json
//     git'siz klasör / no git    <eklentinin deposu / storage>/places/<özet>/settings.json
// ═══════════════════════════════════════════════════════════════════════════

import { spawnSync } from "node:child_process";
import { chmodSync, closeSync, existsSync, fsyncSync, ftruncateSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, statSync, utimesSync, writeSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathKey, type FilterProject, type FilterSettings } from "./git-filter-core.ts";

/** `own` bu ağacın, `main` ana ağacın kayıt klasörüdür; ana ağaçta ikisi birdir. / `own` is the folder of this tree, `main` that of the main tree. */
export interface RecordPlace { own: string; main: string }

export const RECORD_FILE = "settings.json", LOCK_FILE = "translate.lock";
const TEMPORARY = ".sarmal-tmp";

/** Yolun diskteki gerçek hâli: bağlar çözülür, harfler diskteki büyük ve küçük yazımını alır. Henüz olmayan parça yazıldığı gibi kalır. / The path as it stands on the disk: links are resolved and letters get the case of the disk. A part that does not exist yet stays as it is written. */
export function diskPath(path: string): string {
  try { return pathKey(realpathSync.native(path)); }
  catch { return dirname(path) === path ? pathKey(path) : join(diskPath(dirname(path)), pathKey(basename(path))); }
}

// ── YAZMA / WRITING ──────────────────────────────────────────────────────────

/**
 * Dosyayı bütün hâlde değiştirir: geçici ada yazar, diske indirir, sonra adını verir. Yarıda kesilen iş eski dosyayı bırakır.
 * Geçici ad sürece özgüdür, çünkü iki pencere aynı dosyayı aynı anda yazabilir. `still` ad verilmeden hemen önce sorulur.
 * `folder` geçici dosyanın yeridir: git'in klasöründe durursa kesilen işin kalıntısı kullanıcının işlemesine giremez.
 * `belongings` kullanıcının dosyası içindir: yerine kendi kopyası yazılır; etiketleri, erişim kuralları ve doğum tarihi böyle korunur.
 * Replaces a file as a whole: writes to a temporary name, flushes, then renames. An interrupted run leaves the old file. The
 * temporary name belongs to the process, because two windows may write one file at the same time. `still` is asked just before
 * the rename. `folder` is the place of the temporary file: in the folder of git the rest of a cut run cannot get into a commit.
 * `belongings` is for a file of the user: it is replaced by a copy of itself, which keeps its tags, access rules and creation date.
 */
export function writeFileAtomic(path: string, bytes: Uint8Array, still: () => boolean = () => true, folder = dirname(path), belongings = false): boolean {
  const temporary = join(folder, `${basename(path)}.${process.pid}-${Math.random().toString(36).slice(2, 8)}${TEMPORARY}`);
  let mode: number | undefined;
  try { mode = statSync(path).mode & 0o7777; } catch { /* yeni dosya / a new file */ }
  try {
    const handle = (belongings && openCopy(path, temporary)) || openSync(temporary, "wx", mode ?? 0o644);
    try { for (let at = 0; at < bytes.length;) at += writeSync(handle, bytes, at); fsyncSync(handle); } finally { closeSync(handle); }
    if (mode !== undefined) chmodSync(temporary, mode);
    if (!still()) { rmSync(temporary, { force: true }); return false; }
    renameSync(temporary, path);
    return true;
  } catch (error) {
    rmSync(temporary, { force: true });
    // Git klasörü başka bir birimdeyse geçici dosya yanına yazılır. / When the folder of git is on another volume the temporary file goes beside the file.
    if ((error as NodeJS.ErrnoException).code === "EXDEV" && folder !== dirname(path)) return writeFileAtomic(path, bytes, still, undefined, belongings);
    throw error;
  }
}

/**
 * Dosyanın her özelliğiyle kopyası, boşaltılmış ve yazmaya açık; kopyalanamıyorsa tanımsız. Node etiketleri ve erişim
 * kurallarını kopyalamaz, `cp` kopyalar.
 * A copy of the file with everything it carries, emptied and open for writing; undefined when it cannot be copied. Node
 * does not copy tags and access rules, `cp` does.
 */
function openCopy(path: string, copy: string): number | undefined {
  if (process.platform === "win32") return undefined;
  try {
    if (spawnSync("cp", ["-a", path, copy], { stdio: "ignore" }).status !== 0) throw new Error("not copied");
    const { mode, birthtime } = statSync(path);
    chmodSync(copy, (mode & 0o7777) | 0o200);
    utimesSync(copy, birthtime, birthtime);                      // macOS doğum tarihini de geri çeker / macOS moves the creation date back too
    const handle = openSync(copy, "r+");
    ftruncateSync(handle);
    return handle;
  } catch { rmSync(copy, { force: true }); return undefined; }
}

/** Ölmüş bir sürecin yarım bıraktığı yazma mı? / Is this a write a dead process left unfinished? */
export function isAbandonedWrite(name: string): boolean {
  if (!name.endsWith(TEMPORARY)) return false;
  const pid = Number(/\.(\d+)-\w+\.sarmal-tmp$/u.exec(name)?.[1]);
  return !(pid > 0) || pid === process.pid || !processLives(pid);
}

/** Klasördeki yarım yazmaları siler. / Removes the unfinished writes in a folder. */
export function clearAbandonedWrites(folder: string): void {
  try { for (const name of readdirSync(folder)) if (isAbandonedWrite(name)) rmSync(join(folder, name), { force: true }); } catch { /* klasör yok ya da salt okunur / no folder, or read-only */ }
}

export function processLives(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code !== "ESRCH"; }
}

// ── OKUMA / READING ──────────────────────────────────────────────────────────

export function readSettings(folder: string): FilterSettings | undefined {
  try {
    const value = JSON.parse(readFileSync(join(folder, RECORD_FILE), "utf8")) as FilterSettings;
    return value.version === 1 && Array.isArray(value.projects) ? value : undefined;
  } catch { return undefined; }
}

/** Kaydı olmayan ağaç ana ağacın görünümüyle doğmuştur; onun yarım işi ise kendisine ait değildir. / A tree without a record was born with the view of the main tree; the unfinished work of that tree is not its own. */
export function settingsOf({ own, main }: RecordPlace): FilterSettings | undefined {
  return readSettings(own) ?? (own === main ? undefined : withoutWork(readSettings(main)));
}
const withoutWork = (settings: FilterSettings | undefined): FilterSettings | undefined =>
  settings && { version: 1, projects: settings.projects.map((p) => { const { open: _, ...rest } = p; return rest; }) };

/** Bu projenin dosyaları öteki dilde olabilir mi? / Can files of this project be in the other language? */
export const needsFilter = (p: FilterProject): boolean => p.view !== "stored" || (p.open !== undefined && p.open.left?.length !== 0);

/** Bütün çalışma ağaçlarının kayıt klasörleri. Klasörü silinmiş ağaç sayılmaz; git de onu budar. / Record folders of all working trees. A tree whose folder is gone does not count; git prunes it too. */
export function allTrees(main: string): string[] {
  const linked = join(dirname(main), "worktrees");
  let names: string[] = [];
  try { names = readdirSync(linked); } catch { /* ek ağaç yok / no linked tree */ }
  return [main, ...names.filter((name) => {
    const folder = join(linked, name);
    try { return existsSync(join(folder, "locked")) || existsSync(resolve(folder, readFileSync(join(folder, "gitdir"), "utf8").trim())); } catch { return false; }
  }).map((name) => join(linked, name, "sarmal"))];
}

/** Bir ağaç süzgeci hâlâ gerektiriyor mu? / Does any working tree still need the filter? */
export const filterIsNeeded = (main: string): boolean => allTrees(main).some((own) => settingsOf({ own, main })?.projects.some(needsFilter) ?? false);

// ── DEĞİŞTİRME / CHANGING ────────────────────────────────────────────────────

/**
 * Ağacın projelerini yazar. Kaydı olmayan ağaçlar önce bugünkü hâlleriyle kayda geçer: birinin değişmesi ötekini
 * değiştirmez. Saklanacak bir şey kalmadıysa kayıtlar silinir.
 * Writes the projects of a tree. Trees without a record are first written down as they are, so a change of one tree does not
 * change another. When nothing is left to remember the records are removed.
 */
export function writeSettings({ own, main }: RecordPlace, projects: readonly FilterProject[]): void {
  const trees = allTrees(main), worthKeeping = (p: FilterProject): boolean => p.view !== "stored" || p.open !== undefined;
  const others = trees.filter((tree) => tree !== own), born = withoutWork(readSettings(main)) ?? { version: 1, projects: [] };
  if (!projects.some(worthKeeping) && !others.some((tree) => (readSettings(tree) ?? born).projects.some(worthKeeping))) {
    for (const tree of new Set([own, ...trees])) { rmSync(join(tree, RECORD_FILE), { force: true }); removeEmpty(tree); }
    return;
  }
  for (const tree of others) if (!readSettings(tree)) write(tree, born);
  write(own, { version: 1, projects: [...projects].sort((a, b) => (a.folder < b.folder ? -1 : 1)) });
}

function write(folder: string, settings: FilterSettings): void {
  mkdirSync(folder, { recursive: true });
  writeFileAtomic(join(folder, RECORD_FILE), Buffer.from(`${JSON.stringify(settings, null, 1)}\n`));
}
export function removeEmpty(folder: string): void { try { rmdirSync(folder); } catch { /* boş değil / not empty */ } }
