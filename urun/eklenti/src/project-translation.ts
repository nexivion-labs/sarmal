// ═══════════════════════════════════════════════════════════════════════════
// project-translation.ts — projenin dosyalarını öteki dile çevirir / translates the files of a project
//
//   VERİ GÜVENLİĞİ / DATA SAFETY
//     Bir dosya ancak üç durumdan birinde yazılır: geri çevirisi her baytı verir,
//     özgün hâli git'te aynen durur, ya da özgün baytların kendisi geri konur.
//     Ötekilere dokunulmaz ve adları söylenir.
//     A file is written only when translating back gives every byte, when git holds
//     the original, or when the original bytes themselves are put back. Every other
//     file is left alone and named.
//
//   Açık dosya editörün içinde küçük düzenlemelerle değişir; kaydedilmemiş dosya
//   kaydedilmemiş kalır. Kapalı dosya bütün hâlde değiştirilir.
//   An open file is changed inside the editor with small edits, and an unsaved file
//   stays unsaved. A closed file is replaced as a whole.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync, rmSync } from "node:fs";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { translateText, type TextEdit } from "../../cekirdek/src/translate-text.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { spellings } from "./file-words.ts";
import {
  gitContents, gitHolds, gitIndex, gitIsBusy, lockProject, Originals, otherLanguage, sarFiles, writeFileAtomic,
  type LanguageProject,
} from "./language-project.ts";

// ── METİN / TEXT ─────────────────────────────────────────────────────────────

export type LeftReason =
  | "syntax"      // ayrıştırılamıyor / does not parse
  | "lossy"       // kayıpsız dönmüyor / would not come back exactly
  | "encoding"    // UTF-8 değil / not UTF-8
  | "failed";     // yazılamadı ya da arada değişti / could not be written, or changed meanwhile

export type TextPlan = { kind: "same" } | { kind: "write"; text: string; edits: TextEdit[]; exact: boolean } | { kind: "leave"; reason: LeftReason };

const isTranslationOf = (original: string, text: string, lang: Lang): boolean =>
  translateText(original, lang).text === text || translateText(original, lang, "plain").text === text;

/** Bütün dosyanın çevirisi; `held` özgünün başka yerde durduğunu söyler. / Translation of a whole file; `held` says that the original is kept elsewhere. */
export function planTranslation(text: string, lang: Lang, held: () => boolean, original?: () => string | undefined): TextPlan {
  const nice = translateText(text, lang);
  if (nice.error) return findSourceLanguage(text) === otherLanguage(lang) ? { kind: "leave", reason: "syntax" } : { kind: "same" };
  if (nice.edits.length === 0) return { kind: "same" };
  const before = original?.();
  if (before !== undefined && before !== text && isTranslationOf(before, text, otherLanguage(lang))) {
    const edits = lineEdits(text, before);
    if (edits) return { kind: "write", text: before, edits, exact: true };
  }
  if (nice.exact) return { kind: "write", text: nice.text, edits: nice.edits, exact: true };
  if (held()) return { kind: "write", text: nice.text, edits: nice.edits, exact: false };
  const plain = translateText(text, lang, "plain");
  return plain.exact ? { kind: "write", text: plain.text, edits: plain.edits, exact: true } : { kind: "leave", reason: "lossy" };
}

/**
 * Karışık dosyayı tek dile getirir. Kanıt: önceki ve sonraki metin öteki dilde aynı bayttır; yani yalnız sözcüklerin dili değişmiştir.
 * Brings a mixed file to one language. The proof: both texts are the same bytes in the other language, so only the
 * language of words has changed.
 */
export function planUnification(text: string, lang: Lang): TextPlan {
  const nice = translateText(text, lang);
  if (nice.error) return { kind: "leave", reason: "syntax" };
  if (nice.edits.length === 0) return { kind: "same" };
  const back = otherLanguage(lang), plain = translateText(text, lang, "plain");
  if (translateText(plain.text, back, "plain").text !== translateText(text, back, "plain").text) return { kind: "leave", reason: "lossy" };
  const best = nice.exact || translateText(nice.text, back).text === translateText(text, back).text ? nice : plain;
  return { kind: "write", text: best.text, edits: best.edits, exact: best.exact };
}

/** Satır sayısı aynı iki metin arasındaki en küçük düzenlemeler; sayı farklıysa tanımsız. / Smallest edits between two texts with the same number of lines, otherwise undefined. */
export function lineEdits(from: string, to: string): TextEdit[] | undefined {
  const a = from.split("\n"), b = to.split("\n");
  if (a.length !== b.length) return undefined;
  const edits: TextEdit[] = [];
  a.forEach((line, i) => {
    const next = b[i]!;
    if (line === next) return;
    let start = 0, end = 0;
    const shorter = Math.min(line.length, next.length);
    while (start < shorter && line[start] === next[start]) start++;
    while (end < shorter - start && line[line.length - 1 - end] === next[next.length - 1 - end]) end++;
    edits.push({ line: i + 1, column: start + 1, length: line.length - start - end, text: next.slice(start, next.length - end) });
  });
  return edits;
}

const BOM = "\uFEFF";
/** UTF-8 metni; bayt sırası imi ayrı tutulur. Başka kodlama tanımsızdır. / The UTF-8 text with its byte order mark apart; undefined for another encoding. */
export function decode(bytes: Uint8Array): { text: string; mark: string } | undefined {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return text.startsWith(BOM) ? { text: text.slice(1), mark: BOM } : { text, mark: "" };
  } catch { return undefined; }
}

// ── PROJE / PROJECT ──────────────────────────────────────────────────────────

/** Editörde açık bir dosya. / A file open in the editor. */
export interface OpenFile {
  text(): string;
  isDirty(): boolean;
  /** Tek geri alma adımı olarak uygular. / Applies the edits as one undo step. */
  edit(edits: readonly TextEdit[]): Promise<boolean>;
  /** Biçimlendirmeden kaydeder. / Saves without formatting. */
  save(): Promise<boolean>;
}
export interface TranslationHost {
  openFile(path: string): OpenFile | undefined;
  progress?(done: number, total: number): void;
}

/** Git tarafı; gerçek hâli `git-filter.ts` dosyasındadır. / The git side; the real one is in `git-filter.ts`. */
export interface GitFilter {
  /** Kurar ve deponun dilini söyler; kurulamazsa fırlatır. / Installs and tells the language of the repository; throws when it cannot. */
  install(project: LanguageProject, language: Lang, original: Lang, kept: readonly string[]): Promise<Lang>;
  /** Yalnız dili değişen dosyaları git'e yeniden ölçtürür. / Lets git measure files again of which only the language changed. */
  refresh(project: LanguageProject, paths: readonly string[]): Promise<void>;
  remove(project: LanguageProject, except: readonly string[]): Promise<void>;
  /** `language-changed`: biri kök dosyayı depoda kalıcı olarak öteki dile çevirmiştir. / Somebody translated the stored root file for good. */
  check(project: LanguageProject): Promise<"healthy" | "broken" | "language-changed">;
  /** Deponun bundan sonra saklayacağı dil. / The language the repository stores from now on. */
  storeAs(project: LanguageProject, language: Lang, repository: Lang): Promise<void>;
}

export interface ChangedFile { path: string; before: string; after: string; mark: string; unsaved: boolean }
export interface LeftFile { path: string; reason: LeftReason }
export type TranslationResult =
  /** `original` deponun gerçek dili; `filterStays` kaydedilmemiş dosyalar yüzünden süzgecin kaldırılmadığını söyler. / The real language of the repository; the filter stays while files are unsaved. */
  | { state: "done"; changed: ChangedFile[]; left: LeftFile[]; original: Lang; filterStays: boolean }
  | { state: "git-busy" | "locked" }
  | { state: "filter-failed"; error: unknown };

export interface TranslationRequest {
  project: LanguageProject;
  language: Lang;
  /** Depoda saklanan dil. / The language stored in the repository. */
  original: Lang;
  host: TranslationHost;
  storage: string;
  filter: GitFilter;
  /** Kendi cevabı olan iç projeler. / Inner projects with their own answer. */
  except?: readonly string[];
  /** Bunlardan "kalsın" demiş olanlar. / Those of them that said keep. */
  kept?: readonly string[];
}

const SETTLING_MS = 3_000;
let running = 0, settlesAt = 0;

/**
 * Proje çevriliyor mu, ya da diskteki izleri hâlâ geliyor mu? Dosya izleyen yüzeyler o sırada dosya dosya çalışmaz;
 * iş bitince tek denetim turu hepsini tazeler.
 * Is a project being translated, or are its disk events still coming in? Surfaces that watch files do not work file by
 * file then; one audit round after the work refreshes them all.
 */
export const translationIsRunning = (): boolean => running > 0;
export const translationIsSettling = (): boolean => running > 0 || Date.now() < settlesAt;

/** Uzun iş editörü kilitlemesin. / A long run must not block the editor. */
const breathe = (): Promise<void> => new Promise((done) => { setImmediate(done); });

/** Projedeki dosyaların dillere göre sayısı; dilini söylemeyen dosya sayılmaz. / Number of files per language; a file that does not tell is not counted. */
export async function countFiles(project: LanguageProject, except: readonly string[] = []): Promise<Record<Lang, number>> {
  const count = { tr: 0, en: 0 };
  let last = Date.now();
  for (const path of await sarFiles(project, except)) {
    try { const own = findSourceLanguage(decode(readFileSync(path))?.text ?? ""); if (own) count[own]++; } catch { /* okunamayan dosya / an unreadable file */ }
    if (Date.now() - last > 20) { await breathe(); last = Date.now(); }
  }
  return count;
}

export function translateProject(request: TranslationRequest): Promise<TranslationResult> {
  return withGit(request, (original) => translateFiles(request, original));
}

/** İki yönün ortak sırası: kilit, süzgeç, dosyalar, git'in yeniden ölçümü. / The order both directions share: lock, filter, files, git measures again. */
async function withGit(request: TranslationRequest, work: (original: Lang) => Promise<{ changed: ChangedFile[]; left: LeftFile[] }>): Promise<TranslationResult> {
  const { project, language, filter, except = [], kept = [] } = request;
  if (gitIsBusy(project.git)) return { state: "git-busy" };
  const unlock = lockProject(project, request.storage);
  if (!unlock) return { state: "locked" };
  running++;
  try {
    let original = request.original;
    // Süzgeç dosyalardan önce gelir: ilk değişen dosyada bile git depodaki dili görür.
    // The filter comes before the files, so git sees the language of the repository from the first changed file on.
    if (project.git && language !== original) {
      try { original = await filter.install(project, language, original, kept); } catch (error) { return { state: "filter-failed", error }; }
    }
    const result = await work(original);
    let filterStays = false;
    if (project.git) {
      // Kaydedilmemiş dosyanın diskteki hâli eski dildedir; süzgeç o kaydedilene dek kalır.
      // The disk copy of an unsaved file is still in the old language, so the filter stays until it is saved.
      filterStays = language === original && result.changed.some((f) => f.unsaved);
      try {
        if (language === original && !filterStays) await filter.remove(project, except);
        await filter.refresh(project, result.changed.filter((f) => !f.unsaved).map((f) => f.path));
      } catch { filterStays = language === original; }
    }
    return { state: "done", ...result, original, filterStays };
  } finally { running--; settlesAt = Date.now() + SETTLING_MS; unlock(); }
}

/** Okunamayan baytlarda Sarmal dosyasının izi: `kod:` ya da `id:`. / The trace of a Sarmal file in bytes that cannot be read. */
const ID_FIELD = new RegExp(String.raw`\b${spellings("field", ["kod"])} *:`, "u");

async function translateFiles({ project, language, host, storage, except }: TranslationRequest, original: Lang): Promise<{ changed: ChangedFile[]; left: LeftFile[] }> {
  const changed: ChangedFile[] = [], left: LeftFile[] = [], leftovers: string[] = [];
  const paths = await sarFiles(project, except, leftovers);
  for (const path of leftovers) rmSync(path, { force: true });
  const index = await gitIndex(project), copies = new Originals(storage, project);
  const stored = language === original ? await gitContents(project, [...new Set(index.values())]) : new Map<string, Buffer>();
  let last = Date.now();
  for (const [i, path] of paths.entries()) {
    host.progress?.(i + 1, paths.length);
    if (Date.now() - last > 20) { await breathe(); last = Date.now(); }
    try {
      const bytes = readFileSync(path), disk = decode(bytes);
      const open = host.openFile(path), unsaved = open?.isDirty() ?? false;
      if (!disk && !unsaved) { if (ID_FIELD.test(bytes.toString("latin1"))) left.push({ path, reason: "encoding" }); continue; }
      const before = unsaved ? open!.text() : disk!.text, mark = disk?.mark ?? "";
      const plan = planTranslation(before, language, () => !unsaved && gitHolds(index.get(path), bytes), () => {
        const old = copies.of(path, bytes) ?? stored.get(index.get(path) ?? "");
        return old && decode(old)?.text;
      });
      if (plan.kind === "same") continue;
      if (plan.kind === "leave") { left.push({ path, reason: plan.reason }); continue; }
      const next = Buffer.from(mark + plan.text);
      // Git'in saklamadığı dosyanın kopyası durur; git deposunda yok sayılan dosya da böyledir. / A file git does not store gets a copy, also when a repository ignores it.
      if (!unsaved && !index.has(path)) copies.keep(path, bytes, next);
      const file: ChangedFile = { path, before, after: plan.text, mark, unsaved };
      if (!await put(host, file, bytes, plan.edits)) { left.push({ path, reason: "failed" }); continue; }
      changed.push(file);
    } catch { left.push({ path, reason: "failed" }); }
  }
  return { changed, left };
}

/** Metni editöre ya da diske koyar. / Puts the text into the editor or onto the disk. */
async function put(host: TranslationHost, file: ChangedFile, bytes: Uint8Array, edits: readonly TextEdit[]): Promise<boolean> {
  const open = host.openFile(file.path);
  if (open && open.text() === file.before) {
    if (!await open.edit(edits)) return false;
    // Kaydedilemeyen dosya editörde çevrilmiş ve kaydedilmemiş durur. / A file that cannot be saved stays translated and unsaved.
    if (!file.unsaved && !await open.save()) file.unsaved = true;
    return true;
  }
  if (file.unsaved || open?.isDirty()) return false;             // kullanıcı bu arada yazdı / the user typed meanwhile
  if (!readFileSync(file.path).equals(bytes)) return false;      // başka bir program yazdı / another program wrote it
  writeFileAtomic(file.path, Buffer.from(file.mark + file.after));
  return true;
}

/** Çeviriyi geri alır: dokunulmamış dosya eski baytlarına, sonradan değişen dosya eski diline döner. / Takes a translation back: untouched files get their old bytes, files changed since get their old language. */
export function undoTranslation(request: TranslationRequest, changed: readonly ChangedFile[]): Promise<TranslationResult> {
  const { language, host } = request;
  return withGit(request, async () => {
    const done: ChangedFile[] = [], left: LeftFile[] = [];
    for (const [i, f] of changed.entries()) {
      host.progress?.(i + 1, changed.length);
      try {
        const open = host.openFile(f.path), bytes = readFileSync(f.path), disk = decode(bytes);
        const unsaved = open?.isDirty() ?? false, now = unsaved ? open!.text() : disk?.text;
        if (now === undefined) { left.push({ path: f.path, reason: "encoding" }); continue; }
        const old = now === f.after ? lineEdits(now, f.before) : undefined;
        const plan: TextPlan = old ? { kind: "write", text: f.before, edits: old, exact: true } : planTranslation(now, language, () => false);
        if (plan.kind === "same") continue;
        if (plan.kind === "leave") { left.push({ path: f.path, reason: plan.reason }); continue; }
        const file: ChangedFile = { path: f.path, before: now, after: plan.text, mark: disk?.mark ?? f.mark, unsaved };
        if (await put(host, file, bytes, plan.edits)) done.push(file); else left.push({ path: f.path, reason: "failed" });
      } catch { left.push({ path: f.path, reason: "failed" }); }
      await breathe();
    }
    return { changed: done, left };
  });
}
