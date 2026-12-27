// ═══════════════════════════════════════════════════════════════════════════
// git-filter-program.ts — git'in çağırdığı süzgeç programı / the filter program that git starts
//
//   Eklentiden ayrı paketlenir ve kopyanın `<git>/sarmal/filter.js` dosyası olarak
//   yaşar; VS Code'a ihtiyaç duymaz. Bir git komutu boyunca tek süreç çalışır
//   (gitattributes: "long running filter process", sürüm 2).
//   Bundled on its own and copied to `<git>/sarmal/filter.js` of the clone; it needs
//   no VS Code. One process serves one git command (protocol version 2).
//
//   clean   çalışma dosyası → depo     working file → repository
//   smudge  depo → çalışma dosyası     repository → working file
// ═══════════════════════════════════════════════════════════════════════════

import { execFile, spawn } from "node:child_process";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Readable } from "node:stream";
import { belirtecMemosuyla } from "../../cekirdek/src/belirtec.ts";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { filledTemplate, hasConflictMarkers, otherLanguage, parses, projectOf, sameExceptSpaces, toRepository, toWorking, withLineEndsOf, withoutCarriageReturns } from "./git-filter-core.ts";
import type { Base, FilterProject } from "./git-filter-core.ts";
import { needsFilter, processLives, settingsOf } from "./working-tree-record.ts";

// ── BAYTLAR / BYTES ──────────────────────────────────────────────────────────

/** UTF-8 metin; başka bir kodlama ise tanımsız ve dosyaya dokunulmaz. / UTF-8 text; undefined for any other encoding, which is never touched. */
export function decode(bytes: Uint8Array): string | undefined {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return undefined; }
}

/** Bir akıştan istenen sayıda bayt ya da satır okur. / Reads a number of bytes or a line from a stream. */
class ByteReader {
  private readonly chunks: AsyncIterator<Buffer>;
  private rest: Buffer = Buffer.alloc(0);
  constructor(stream: Readable) { this.chunks = stream[Symbol.asyncIterator]() as AsyncIterator<Buffer>; }

  private async more(): Promise<Buffer | undefined> {
    const next = await this.chunks.next();
    return next.done ? undefined : next.value;
  }

  /** Akış tam bir sınırda biterse tanımsız. / Undefined when the stream ends exactly here. */
  async bytes(count: number): Promise<Buffer | undefined> {
    const parts = [this.rest];
    let have = this.rest.length;
    while (have < count) {
      const chunk = await this.more();
      if (!chunk) { if (have === 0) return undefined; throw new Error("the stream ended in the middle of a packet"); }
      parts.push(chunk);
      have += chunk.length;
    }
    const all = parts.length === 1 ? parts[0]! : Buffer.concat(parts);
    this.rest = all.subarray(count);
    return all.subarray(0, count);
  }

  async line(): Promise<string | undefined> {
    for (;;) {
      const end = this.rest.indexOf(10);
      if (end >= 0) { const line = this.rest.subarray(0, end).toString("utf8"); this.rest = this.rest.subarray(end + 1); return line; }
      const chunk = await this.more();
      if (!chunk) return undefined;
      this.rest = Buffer.concat([this.rest, chunk]);
    }
  }
}

// ── GİT NESNELERİ / GIT OBJECTS ──────────────────────────────────────────────

/** Tek bir `git cat-file --batch` süreciyle nesne okur. / Reads objects through one `git cat-file --batch` process. */
export class ObjectReader {
  private child: ChildProcessWithoutNullStreams | undefined;
  private reader: ByteReader | undefined;
  private readonly git: string;
  private readonly cwd: string | undefined;
  private readonly env: NodeJS.ProcessEnv;
  constructor(git = "git", cwd?: string, env: NodeJS.ProcessEnv = process.env) { this.git = git; this.cwd = cwd; this.env = env; }

  /** Nesne yoksa ya da git okuyamıyorsa tanımsız. / Undefined when the object is missing or git cannot read it. */
  async read(name: string): Promise<Buffer | undefined> {
    if (/[\n\r]/u.test(name)) return undefined;
    if (!this.child) {
      this.child = spawn(this.git, ["cat-file", "--batch"], { cwd: this.cwd, env: { ...this.env, GIT_NO_LAZY_FETCH: "1" }, stdio: ["pipe", "pipe", "ignore"] }) as unknown as ChildProcessWithoutNullStreams;
      this.child.on("error", () => {});
      this.child.stdin.on("error", () => {});
      this.reader = new ByteReader(this.child.stdout);
    }
    this.child.stdin.write(`${name}\n`);
    const header = await this.reader!.line();
    const size = /^[0-9a-f]+ blob (\d+)$/u.exec(header ?? "")?.[1];
    if (size === undefined) {
      const other = /^[0-9a-f]+ \w+ (\d+)$/u.exec(header ?? "")?.[1];
      if (other !== undefined) await this.reader!.bytes(Number(other) + 1);
      return undefined;
    }
    return (await this.reader!.bytes(Number(size) + 1))?.subarray(0, Number(size));
  }

  close(): void { this.child?.stdin.end(); this.child = undefined; }
}

/** `git hash-object` ile aynı ad. / The same name as `git hash-object` gives. */
export function objectName(text: string | Uint8Array, format: "sha1" | "sha256"): string {
  const bytes = typeof text === "string" ? Buffer.from(text, "utf8") : text;
  return createHash(format).update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

export interface IndexEntry { mode: string; oid: string; stage: number; path: string }

/** `git ls-files -s -z` çıktısı. / Output of `git ls-files -s -z`. */
export function parseIndex(output: string): IndexEntry[] {
  return output.split("\0").filter(Boolean).map((line) => {
    const tab = line.indexOf("\t"), [mode, oid, stage] = line.slice(0, tab).split(" ");
    return { mode: mode!, oid: oid!, stage: Number(stage), path: line.slice(tab + 1) };
  });
}

/**
 * Sahnedeki `.sar` girdileri; sahne dosyası değişince yeniden okunur, çünkü bir yeniden temellendirme onu tek süreçte defalarca yazar.
 * The staged `.sar` entries; read again when the index file changes, because one rebase process writes it many times.
 */
class StagedFiles {
  private file: string | undefined;
  private stamp = "";
  private entries = new Map<string, IndexEntry[]>();
  objectFormat: "sha1" | "sha256" = "sha1";

  private static run(args: string[]): Promise<string | undefined> {
    return new Promise((resolve) => execFile("git", args, { maxBuffer: 1 << 30, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } }, (error, stdout) => resolve(error ? undefined : stdout)));
  }

  async of(path: string): Promise<IndexEntry[]> {
    this.file ??= (await StagedFiles.run(["rev-parse", "--git-path", "index"]))?.trim() ?? "";
    let stamp = "none";
    try { const s = statSync(this.file, { bigint: true }); stamp = `${s.ino}:${s.size}:${s.mtimeNs}`; } catch { /* sahne henüz yok / no index yet */ }
    if (stamp !== this.stamp) {
      this.stamp = stamp;
      this.entries = new Map();
      for (const e of parseIndex(await StagedFiles.run(["ls-files", "-s", "-z", "--full-name", "--", ":(top)*.sar"]) ?? "")) {
        if (e.oid.length === 64) this.objectFormat = "sha256";
        const list = this.entries.get(e.path);
        if (list) list.push(e); else this.entries.set(e.path, [e]);
      }
    }
    return this.entries.get(path) ?? [];
  }
}

// ── YAZIM BELLEĞİ / MEMORY OF SPELLINGS ──────────────────────────────────────

/**
 * Çevirisi kullanıcının metnini birebir vermeyen depo metinleri için kullanıcının metnini saklar (kırık dosya,
 * elle hizalanmış satır, karışık sözcük). Bellek yitse de hiçbir içerik yitmez; yalnız boşluk farkları görünür.
 * Keeps the user's text for stored texts whose translation is not exactly that text (a broken file, hand-made spacing,
 * mixed words). Losing the memory loses no content.
 */
export class SpellingMemory {
  private names: Set<string> | undefined;
  private readonly folder: string;
  constructor(folder: string) { this.folder = folder; }

  private load(): Set<string> {
    if (!this.names) { try { this.names = new Set(readdirSync(this.folder)); } catch { this.names = new Set(); } }
    return this.names;
  }

  /** Yarım yazılmış bir kayıt kullanılmaz: ad, içeriğin özetini taşır. / A half-written record is never used: the name carries the hash of the content. */
  of(stored: string): string[] {
    const key = `${SpellingMemory.key(stored)}.`, texts: string[] = [];
    for (const name of this.load()) {
      if (!name.startsWith(key)) continue;
      try {
        const text = decode(readFileSync(join(this.folder, name)));
        if (text === undefined || name !== key + SpellingMemory.hash(text)) continue;
        texts.push(text);
        const now = new Date();
        utimesSync(join(this.folder, name), now, now);             // en uzun süre kullanılmayan önce silinir / the least recently used goes first
      } catch { /* silinmiş / removed meanwhile */ }
    }
    return texts;
  }

  add(stored: string, seen: string): void {
    const text = withoutCarriageReturns(seen), name = `${SpellingMemory.key(stored)}.${SpellingMemory.hash(text)}`;
    if (this.load().has(name)) return;
    try {
      mkdirSync(this.folder, { recursive: true });
      this.prune();
      writeAtomically(join(this.folder, name), text);
      this.names!.add(name);
    } catch { /* salt okunur klasör / read-only folder */ }
  }

  /** Yazarken oluşan ara hâller birikmesin. / Intermediate states that arise while typing must not pile up. */
  private prune(): void {
    if (this.load().size < MEMORY_LIMIT) return;
    const byAge = [...this.names!].map((name) => { let time = 0; try { time = statSync(join(this.folder, name)).mtimeMs; } catch { /* yok / gone */ } return { name, time }; }).sort((a, b) => a.time - b.time);
    for (const { name } of byAge.slice(0, MEMORY_LIMIT / 2)) {
      try { unlinkSync(join(this.folder, name)); } catch { /* yok / gone */ }
      this.names!.delete(name);
    }
  }

  private static key(stored: string): string { return objectName(withoutCarriageReturns(stored), "sha1"); }
  private static hash(text: string): string { return createHash("sha256").update(text).digest("hex").slice(0, 24); }
}
const MEMORY_LIMIT = 600;

/**
 * "Bu depo metni bu yazımla göründü" çiftlerinin özetleri. Dokunulmamış dosya çevrilmeden tanınır; program yenilenip
 * çeviri kuralı değişse bile eski yazım deponun baytlarına geri döner.
 * Hashes of the pairs "this stored text was shown as this text". An untouched file is recognised without translating it;
 * even after an update with new rules the old spelling still leads back to the bytes of the repository.
 */
export class KnownPairs {
  private pairs: Set<string> | undefined;
  private readonly file: string;
  constructor(file: string) { this.file = file; }

  private static name(stored: string, shown: string): string {
    // Git'in nesne adı kullanılır, çünkü Node bulamayan başlatıcı da bu çiftleri okur. / The object names of git, because the launcher reads the pairs too when it finds no Node.
    return [stored, shown].map((text) => objectName(withoutCarriageReturns(text), "sha1")).join(" ");
  }

  private load(): Set<string> {
    if (this.pairs) return this.pairs;
    let lines: string[] = [];
    try { lines = readFileSync(this.file, "latin1").split("\n").filter((l) => /^[0-9a-f]{40} [0-9a-f]{40}$/u.test(l)); } catch { /* henüz yok / not there yet */ }
    if (lines.length > PAIR_LIMIT) {
      lines = lines.slice(-PAIR_LIMIT / 2);
      try { writeAtomically(this.file, `${lines.join("\n")}\n`); } catch { /* salt okunur klasör / read-only folder */ }
    }
    this.pairs = new Set(lines);
    return this.pairs;
  }

  has(stored: string, shown: string): boolean { return this.load().has(KnownPairs.name(stored, shown)); }

  add(stored: string, shown: string): void {
    const name = KnownPairs.name(stored, shown);
    if (this.load().has(name)) return;
    this.pairs!.add(name);
    // Baştaki satır sonu, yarım kalmış bir satırı ayırır. / The leading line end separates a line that was cut off.
    try { appendFileSync(this.file, `\n${name}`); } catch { /* salt okunur klasör / read-only folder */ }
  }
}
const PAIR_LIMIT = 40_000;

/** Aynı klasörde geçici dosya yazar, sonra adını değiştirir. / Writes a temporary file beside it, then renames. */
export function writeAtomically(file: string, content: string | Uint8Array, mode?: number): void {
  const temporary = join(dirname(file), `.sarmal-${process.pid}-${Math.random().toString(36).slice(2)}.tmp`);
  try { writeFileSync(temporary, content, mode === undefined ? {} : { mode }); renameSync(temporary, file); }
  catch (error) { try { unlinkSync(temporary); } catch { /* yazılmadı / not written */ } throw error; }
}

// ── İKİ YÖN / BOTH DIRECTIONS ────────────────────────────────────────────────

/** Süzgecin kopya başına tuttuğu bilgi. / What the filter remembers for a clone. */
export class Knowledge {
  readonly memory: SpellingMemory;
  readonly pairs: KnownPairs;
  constructor(folder: string) { this.memory = new SpellingMemory(join(folder, "memory")); this.pairs = new KnownPairs(join(folder, "pairs")); }
}

/** Depodaki metin → çalışma dosyası. / Stored text → working file. */
export function smudgeText(stored: string, project: FilterProject, known: Knowledge): string {
  if (project.view === "stored") return stored;
  return belirtecMemosuyla(() => {
    const shown = toWorking(stored, project.view), own = known.memory.of(stored);
    // Kullanıcının kendi boşlukları, kırık dosyada kendi satırları geri gelir. / The user's own spacing comes back, and in a broken file the user's own lines.
    const best = own.find((text) => sameExceptSpaces(text, shown)) ?? (own.length === 0 || parses(stored) ? undefined : own.find((text) => (findSourceLanguage(text) ?? project.view) === project.view));
    const result = best === undefined ? shown : stored.includes("\r\n") ? best.replaceAll("\n", "\r\n") : best;
    if (result !== stored) known.pairs.add(stored, result);
    return result;
  });
}

/** Çalışma dosyası → depo metni; `stored` bu yolun depodaki sürümleridir. / Working file → stored text; `stored` are the versions of this path in the repository. */
export function cleanText(working: string, project: FilterProject, stored: readonly string[], known: Knowledge): { text: string; left: number[] } {
  if (project.view === "stored") return toRepository(working, project.repository, stored.map((s) => ({ stored: s, seen: [s] })), true);
  const { view } = project, { memory, pairs } = known;
  return belirtecMemosuyla(() => {
    const plain = withoutCarriageReturns(working);
    const seen = stored.map((s): Base => ({ stored: s, seen: [] }));
    for (const base of seen) {                                     // hızlı yol: dokunulmamış dosya / the fast way: an untouched file
      const same = withoutCarriageReturns(base.stored) === plain || pairs.has(base.stored, working);
      const shown = same ? working : toWorking(base.stored, view);
      base.seen = same ? [working] : [shown, ...memory.of(base.stored), base.stored];
      if (same) return toRepository(working, project.repository, [base]);
      if (withoutCarriageReturns(shown) === plain) pairs.add(base.stored, shown);
    }
    const result = toRepository(working, project.repository, seen);
    if (!hasConflictMarkers(working)) {
      const text = withoutCarriageReturns(result.text);
      if (plain !== text && withoutCarriageReturns(toWorking(text, view)) !== plain) memory.add(text, plain);
    }
    return result;
  });
}

/**
 * Çalışma dosyasının, git'in şimdi saklayacağı hâli: dokunulmamış satırlar deponun baytlarıdır, satır sonları dosyanınkidir.
 * Söz dizimi kırık olduğu için bütünüyle dönemeyen dosya için tanımsız.
 * The working file as git would store it now: untouched lines are the bytes of the repository, line ends are those of the file.
 * Undefined for a file that cannot return as a whole because its syntax is broken.
 */
export function storedForm(working: string, project: FilterProject, stored: readonly string[], known: Knowledge): string | undefined {
  const { text, left } = cleanText(working, project, stored, known), same = (a: string, b: string): boolean => withoutCarriageReturns(a) === withoutCarriageReturns(b);
  if (same(text, working)) return working;
  if (left.length > 0 || (!stored.some((s) => same(s, text)) && !parses(working))) return undefined;
  return withLineEndsOf(text, working);
}

// ── GİT KONUŞMASI / THE CONVERSATION WITH GIT ────────────────────────────────

const PACKET = 65516;

/**
 * Bu git komutunda iki yönün son metinleri: dosyadaki ve depodaki hâl. Git `textconv` betiğini hemen ardından çağırır;
 * betik deponun metnini buradan bulur (git-filter-launcher.ts).
 * The last texts of both directions in this git command: as in the file and as in the repository. Git calls the `textconv`
 * script right afterwards; the script finds the text of the repository here (git-filter-launcher.ts).
 */
class LastTexts {
  private readonly folder: string;
  private readonly caller: string;
  private readonly names = new Set<string>();
  constructor(folder: string, caller: string) { this.folder = join(folder, "shown"); this.caller = caller; }

  private write(kind: string, content: string | Uint8Array): void {
    const file = join(this.folder, `${this.caller}.${kind}`);
    try {
      if (this.names.size === 0) { mkdirSync(this.folder, { recursive: true }); this.clearDead(); }
      this.names.add(kind);
      writeFileSync(file, content);
    } catch { /* salt okunur klasör / read-only folder */ }
  }
  /** Kullanıcının dili açıkça istendi. / The user's language was asked for by name. */
  asked(): void { this.write("asked", ""); }
  set(kind: "clean" | "smudge", file: string | Uint8Array, stored: string | Uint8Array, path = ""): void {
    // Saklanacak metnin satır sonlarını git sonra çevirir; o dosyayı betik git'e sorar. / Git converts the line ends of a text to be stored afterwards; the script asks git about that file.
    if (kind === "clean" && Buffer.from(stored).includes(13)) { this.drop(kind); return; }
    this.write(`${kind}-stored`, stored);
    this.write(kind, file);
    if (kind === "clean") this.write("path", `${path}\n`);
  }
  private drop(kind: string): void { try { unlinkSync(join(this.folder, `${this.caller}.${kind}`)); } catch { /* yok / gone */ } }
  /** Yarıda kesilmiş komutların bıraktıkları. / What commands left that were cut off. */
  private clearDead(): void {
    for (const name of readdirSync(this.folder)) if (!processLives(Number.parseInt(name, 10))) try { unlinkSync(join(this.folder, name)); } catch { /* yok / gone */ }
  }
  close(): void {
    if (this.names.size === 0) return;
    for (const kind of this.names) this.drop(kind);
    try { rmdirSync(this.folder); } catch { /* başka bir komut kullanıyor / another command uses it */ }
  }
}

/** Bu komut satırı `git archive` mi? / Is this command line `git archive`? */
export function isArchive([program = "", ...words]: readonly string[]): boolean {
  if (/(?:^|[\\/])git-(?:upload-)?archive(?:\.exe)?$/u.test(program)) return true;
  let at = 0;
  while (words[at]?.startsWith("-")) at += TAKES_VALUE.test(words[at]!) ? 2 : 1;
  // `ps` boşluklu bir klasör adını böler: "-C /my archive checkout" bir arşiv değildir. / `ps` splits a folder name with a space: "-C /my archive checkout" is no archive.
  return /^(?:upload-)?archive(?:--writer)?$/u.test(words[at] ?? "") && !words.slice(at + 1).some((word) => WRITES_FILES.test(word));
}
const TAKES_VALUE = /^(?:-[Cc]|--(?:git-dir|work-tree|namespace|exec-path|super-prefix|config-env|attr-source))$/u;
const WRITES_FILES = /^(?:am|apply|checkout|checkout-index|cherry-pick|clone|merge|pull|read-tree|rebase|reset|restore|revert|stash|submodule|switch|worktree)$/u;

/** Git'in komut satırı; okunamıyorsa boş. / The command line of git; empty when it cannot be read. */
async function commandLine(pid: string): Promise<string[]> {
  if (!/^[1-9]\d*$/u.test(pid)) return [];
  try { return readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean); } catch { /* macOS ve Windows / macOS and Windows */ }
  return new Promise((done) => { execFile("ps", ["-ww", "-o", "args=", "-p", pid], (error, out) => { done(error ? [] : out.trim().split(/\s+/u)); }); });
}

/** `folder` programın ve ana ağacın klasörü, `tree` komutun koştuğu ağacın git klasörü, `caller` git'in sürecidir. / `folder` holds the program and the record of the main tree, `tree` is the git folder of the tree the command runs in, `caller` the process of git. */
async function serve(folder: string, tree: string, caller: string): Promise<void> {
  const settings = settingsOf({ own: resolve(tree, "sarmal"), main: folder });
  if (!settings) throw new Error("the record of this working tree is missing");
  // Hiçbir projesi çevrilmemiş ağaçta süzgeç yok gibidir. / In a tree without a translated project it is as if there were no filter.
  const idle = !settings.projects.some(needsFilter);
  const input = new ByteReader(process.stdin), staged = new StagedFiles(), objects = new ObjectReader(), known = new Knowledge(folder), last = new LastTexts(folder, caller), asking = idle ? undefined : commandLine(caller);
  let archive: boolean | undefined;

  const packet = async (): Promise<Buffer | undefined | null> => {      // null: akış bitti / the stream ended · undefined: boşaltma / flush
    const head = await input.bytes(4);
    if (!head) return null;
    const size = parseInt(head.toString("latin1"), 16);
    if (size === 0) return undefined;
    if (!(size >= 4)) throw new Error("unexpected packet from git");
    return size === 4 ? Buffer.alloc(0) : (await input.bytes(size - 4)) ?? null;
  };
  const group = async (): Promise<Buffer[] | null> => {
    const parts: Buffer[] = [];
    for (;;) {
      const p = await packet();
      if (p === null) return null;
      if (p === undefined) return parts;
      parts.push(p);
    }
  };
  const send = (...parts: (string | Buffer | undefined)[]): Promise<void> => {
    const bytes = Buffer.concat(parts.flatMap((part) => {
      if (part === undefined) return [Buffer.from("0000")];
      const body = Buffer.from(part);
      return [Buffer.from((body.length + 4).toString(16).padStart(4, "0")), body];
    }));
    return new Promise((resolve, reject) => { process.stdout.write(bytes, (error) => (error ? reject(error) : resolve())); });
  };

  const answer = async (command: string, path: string, bytes: Buffer, object: string | undefined): Promise<Uint8Array> => {
    const text = idle ? undefined : decode(bytes);
    if (text === undefined) return bytes;
    if (archive === undefined) {
      const words = await asking!;
      archive = isArchive(words);
      if (words.includes("--textconv")) last.asked();
    }
    const shown = projectOf(settings, path);
    if (command === "smudge") {
      // Yayın arşivi deponun metnini taşır; aynı komut başka bir bilgisayarda da onu verir. / An archive for a release holds the text of the repository, as the same command gives on another computer.
      if (archive) return bytes;
      const result = smudgeText(text, shown, known);
      // Git satır sonlarını süzgeçten önce çevirir; asıl baytlar nesnenin kendisindedir. / Git converts line ends before the filter; the real bytes are in the object itself.
      last.set("smudge", result, (bytes.includes(13) && object !== undefined && await objects.read(object)) || bytes);
      return Buffer.from(result);
    }
    // Değişim bitmediyse dosya iki dilden birinde olabilir; öteki dilin görünümü ikisini de tanır. / While a switch is open the file may be in either language; the view of the other one knows both.
    const project = shown.open ? { ...shown, view: otherLanguage(shown.repository) } : shown;
    const entries = await staged.of(path);
    // Çakışmada önce bizim, sonra onların sürümü bellek olur. / In a conflict our version is the memory first, then theirs.
    const order = [0, 2, 3, 1], bases: string[] = [];
    for (const e of [...entries].sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage))) {
      const stored = await objects.read(e.oid);
      const version = stored && decode(stored);
      if (version !== undefined) bases.push(version);
    }
    if (entries.length === 0) {
      const stored = await objects.read(`HEAD:${path}`), version = stored && decode(stored);
      if (version !== undefined) bases.push(version);
      // Yeri değişen mühürlü ya da çevrilmeyen dosya depoda zaten bu baytlarla durur. / A moved file that is sealed or not translated is in the repository with these bytes already.
      else if (project.view === "stored" && await objects.read(objectName(bytes, staged.objectFormat))) return bytes;
    }
    const usable = process.env["SARMAL_RESTORE_LANGUAGE"] === "1" ? bases.filter((b) => (findSourceLanguage(b) ?? project.repository) === project.repository) : bases;
    const result = cleanText(text, project, usable, known);
    // Deponun dilindeki şablonda çevrilecek söz yoktur. / In a template in the language of the repository there is nothing to translate.
    const template = result.left.length > 0 ? filledTemplate(result.text) : undefined;
    if (result.left.length > 0 && project.view !== project.repository && !(template !== undefined && translateText(template, project.repository).edits.length === 0)) {
      const lines = result.left.slice(0, 5).join(", ") + (result.left.length > 5 ? " …" : "");
      process.stderr.write(project.view === "en"
        ? `sarmal: ${path}: syntax error, these lines could not be translated and are stored as typed: ${lines}\n`
        : `sarmal: ${path}: söz dizimi hatası, şu satırlar çevrilemedi ve yazıldığı gibi saklanır: ${lines}\n`);
    }
    last.set("clean", bytes, result.text, path);
    return Buffer.from(result.text);
  };

  const hello = await group();
  if (hello?.[0]?.toString().trimEnd() !== "git-filter-client") throw new Error("this program is started by git");
  await send("git-filter-server\n", "version=2\n", undefined);
  await group();
  await send("capability=clean\n", "capability=smudge\n", undefined);

  for (;;) {
    const head = await group();
    if (!head) break;
    const values = new Map(head.map((line) => { const s = line.toString("utf8").replace(/\n$/u, ""), at = s.indexOf("="); return [s.slice(0, at), s.slice(at + 1)] as const; }));
    const content = await group();
    if (!content) break;
    let result: Uint8Array;
    try { result = await answer(values.get("command") ?? "", values.get("pathname") ?? "", Buffer.concat(content), values.get("blob")); }
    catch (error) {
      process.stderr.write(`sarmal: ${values.get("pathname")}: ${error instanceof Error ? error.message : String(error)}\n`);
      await send("status=error\n", undefined);
      continue;
    }
    const parts: Buffer[] = [];
    for (let at = 0; at < result.length; at += PACKET) parts.push(Buffer.from(result.subarray(at, at + PACKET)));
    await send("status=success\n", undefined, ...parts, undefined, undefined);
  }
  objects.close();
  last.close();
}

// Yalnız paketlenmiş program kendini başlatır; sınamalar ve eklenti bu dosyayı kitaplık gibi okur.
// Only the bundled program starts itself; tests and the extension read this file as a library.
declare const SARMAL_FILTER_PROGRAM: boolean | undefined;
if (typeof SARMAL_FILTER_PROGRAM !== "undefined" && SARMAL_FILTER_PROGRAM) {
  serve(dirname(process.argv[1]!), process.argv[2] ?? join(dirname(process.argv[1]!), ".."), process.argv[3] ?? "0").then(() => process.exit(0), (error: unknown) => {
    process.stderr.write(`sarmal: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
