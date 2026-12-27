// ═══════════════════════════════════════════════════════════════════════════
// project-translation.ts — projenin dosyalarını öteki dile çevirir / translates the files of a project
//
//   TEK MAKİNE / ONE MACHINE
//     Çevirme, geri alma, durdurma ve yarım kalanı bitirme aynı iştir; yalnız yönü değişir.
//     İş ilk dosyadan önce kayda geçer ve kayıt ancak her şey bitince kapanır. Her adım
//     yinelenebilir; bu yüzden kesilen iş, kayıttan okunup baştan koşularak tamamlanır.
//     Translating, Undo, Stop and finishing a cut run are the same work in one of two directions.
//     The work is recorded before the first file and the record is closed only when everything is
//     done. Every step can be repeated, so a cut run is finished by running it again.
//
//   EV / HOME
//     Projenin evi, git'in onu sakladığı dildir. Eve dönen dosya git'in o an saklayacağı
//     hâli alır; git'in öteki dilde sakladığı dosya da olduğu gibi kalır.
//     The home of a project is the language git stores it in. A file that goes home becomes what
//     git would store for it now; a file that git stores in the other language stays as it is.
//
//   VERİ GÜVENLİĞİ / DATA SAFETY
//     Bir dosya ancak geri çevirisi her baytı veriyorsa, özgün hâli git'te aynen duruyorsa ya da
//     önce kopyası saklandıysa yazılır. Ötekilere dokunulmaz ve nedenleri söylenir.
//     A file is written only when translating back gives every byte, when git holds the original,
//     or after a copy of it was kept. Every other file is left alone and its reason is told.
//
//   Açık dosya editörün içinde küçük düzenlemelerle değişir; kaydedilmemiş dosya
//   kaydedilmemiş kalır. Kapalı dosya bütün hâlde değiştirilir.
//   An open file is changed inside the editor with small edits, and an unsaved file
//   stays unsaved. A closed file is replaced as a whole.
// ═══════════════════════════════════════════════════════════════════════════

import { accessSync, constants, existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { translateText, type TextEdit } from "../../cekirdek/src/translate-text.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { spellings } from "./file-words.ts";
import { filledTemplate, sameExceptSpaces, withLineEndsOf, withoutCarriageReturns, type Untouched } from "./git-filter-core.ts";
import { Knowledge, storedForm } from "./git-filter-program.ts";
import { languageVotes, repositoryLanguage } from "./git-filter.ts";
import {
  digestOf, gitContents, gitHolds, gitIndex, gitIsBusy, GitMissing, gitTrouble, inTree, LanguageChoices, lockProject, Originals, otherLanguage, pathKey,
  rootFile, rootLanguage, sarFiles, type Answer, type LanguageProject, type SwitchRecord,
} from "./language-project.ts";
import { clearAbandonedWrites, writeFileAtomic } from "./working-tree-record.ts";

// ── METİN / TEXT ─────────────────────────────────────────────────────────────

export type LeftReason =
  | "syntax"          // ayrıştırılamıyor / does not parse
  | "lossy"           // kayıpsız dönmüyor / would not come back exactly
  | "encoding"        // UTF-8 değil / not UTF-8
  | "read-only"       // kullanıcı yazmaya kapatmış / the user protected it
  | "linked"          // diskte ikinci bir adı var; değiştirmek ikisini ayırırdı / it has a second name on the disk; replacing would separate the two
  | "changed"         // o sırada başka bir program ya da kullanıcı yazdı / another program or the user wrote it at that moment
  | "no-space" | "no-permission" | "failed";
/** Dosyanın kendisinden gelen, beklemekle geçmeyen nedenler. / Reasons that lie in the file itself and do not pass by waiting. */
const LASTING: ReadonlySet<LeftReason> = new Set(["syntax", "lossy", "encoding", "read-only", "linked"]);

/** Bir hatanın düz sözle anlatılabilen türü. / The kind of an error that can be told in plain words. */
export type Trouble = "no-space" | "no-permission" | "git-locked" | "git-missing" | "unknown";
export function troubleOf(error: unknown): Trouble {
  const { code, message = String(error) } = error as NodeJS.ErrnoException;
  if (error instanceof GitMissing) return "git-missing";
  if (code === "ENOSPC" || code === "EDQUOT" || /No space left on device|quota exceeded/iu.test(message)) return "no-space";
  if (code === "EACCES" || code === "EPERM" || code === "EROFS" || /Permission denied|Read-only file system|not permitted/iu.test(message)) return "no-permission";
  if (/could not lock config file|\.lock\b|index keeps changing/u.test(message)) return "git-locked";
  return "unknown";
}

export type TextPlan = { kind: "same" } | { kind: "write"; text: string; edits: TextEdit[]; exact: boolean } | { kind: "leave"; reason: LeftReason };

/** İki metin yalnız sözcüklerin dilinde ve boşluklarda mı ayrışıyor? / Do two texts differ only in the language of words and in spaces? */
const sameWords = (a: string, b: string): boolean =>
  a.split("\n").length === b.split("\n").length && sameExceptSpaces(translateText(a, "tr", "plain").text, translateText(b, "tr", "plain").text);

/** Bütün dosyanın çevirisi; `held` özgünün başka yerde durduğunu söyler. / Translation of a whole file; `held` says that the original is kept elsewhere. */
export function planTranslation(text: string, lang: Lang, held: () => boolean, original?: () => string | undefined): TextPlan {
  const nice = translateText(text, lang);
  if (nice.error) return findSourceLanguage(text) === otherLanguage(lang) ? { kind: "leave", reason: "syntax" } : { kind: "same" };
  if (nice.edits.length === 0) return { kind: "same" };
  const before = original?.();
  if (before !== undefined && before !== text && sameWords(before, text)) {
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

// ── EDİTÖR VE GİT / THE EDITOR AND GIT ───────────────────────────────────────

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
  /** Cümleye girmeyen ham hata. / The raw error, which stays out of the sentence. */
  log?(error: unknown, path?: string): void;
}

/** Git yardımcısının hâli. / State of the git helper. */
export type GitHealth =
  | "healthy"
  | "broken"              // git ayarı eksik; işleme öteki dilde saklar / the git setting is missing; a commit stores the other language
  | "stopped"             // program çalışmıyor; git saklamayı reddeder / the program does not run; git refuses to store
  | "idle"                // kurulu, fakat hiçbir çalışma ağacının ihtiyacı yok / installed, but no working tree needs it
  | "lost"                // kurulumun kaydı yitmiş / the record of the installation is gone
  | "language-changed"    // biri kök dosyayı depoda kalıcı olarak öteki dile çevirmiş / somebody translated the stored root file for good
  | { otherTool: string };   // aynı dosyaları başka bir süzgeç de istiyor / another filter wants the same files

/** Git tarafı; gerçek hâli `git-filter.ts` dosyasındadır. / The git side; the real one is in `git-filter.ts`. */
export interface GitFilter {
  /** Kurar ve deponun dilini söyler; kurulamazsa fırlatır. / Installs and tells the language of the repository; throws when it cannot. */
  install(project: LanguageProject, language: Lang, original: Lang, except: readonly string[]): Promise<Lang>;
  /** Yalnız dili değişen dosyaları git'e yeniden ölçtürür. / Lets git measure files again of which only the language changed. */
  refresh(project: LanguageProject, paths: readonly string[]): Promise<void>;
  /** Projeyi bırakır; dosyalar evdedir. / Lets the project go; the files are at home. */
  remove(project: LanguageProject, except: readonly string[]): Promise<void>;
  /** Kendi onarabildiğini sessizce onarır. / Repairs in silence what it can. */
  check(project: LanguageProject): Promise<GitHealth>;
  /** Deponun bundan sonra saklayacağı dil. / The language the repository stores from now on. */
  storeAs(project: LanguageProject, language: Lang, repository: Lang): Promise<void>;
}

// ── DOSYALARIN EVİ / THE HOME OF THE FILES ───────────────────────────────────

/** Her dosyanın evi: git'in onu sakladığı dil; git bilmiyorsa projenin evi. / The home of every file: the language git stores it in, or that of the project when git does not know it. */
class Homes {
  private readonly project: LanguageProject;
  private readonly home: Lang;
  private readonly index: ReadonlyMap<string, string>;
  private readonly contents: ReadonlyMap<string, Buffer>;
  untouched: Record<string, Untouched>;

  private constructor(project: LanguageProject, home: Lang, untouched: Record<string, Untouched>, index: ReadonlyMap<string, string>, contents: ReadonlyMap<string, Buffer>) {
    this.project = project; this.home = home; this.untouched = untouched; this.index = index; this.contents = contents;
  }
  static async of(project: LanguageProject, home: Lang, record: SwitchRecord | undefined, git: string | undefined, only?: string): Promise<Homes> {
    const index = await gitIndex(project, git), ids = only === undefined ? [...new Set(index.values())] : [index.get(pathKey(only))].filter((id) => id !== undefined);
    return new Homes(project, home, record?.untouched ?? {}, index, await gitContents(project, ids, git));
  }

  get isStored(): boolean { return this.index.size > 0; }
  tracks(path: string): boolean { return this.index.has(pathKey(path)); }
  holds(path: string, bytes: Uint8Array): boolean { return gitHolds(this.index.get(pathKey(path)), bytes); }
  stored(path: string): string | undefined {
    const bytes = this.contents.get(this.index.get(pathKey(path)) ?? ""), file = bytes && decode(bytes);
    return file && file.mark + file.text;
  }
  of(path: string): Lang {
    const text = this.stored(path);
    return (text === undefined ? undefined : findSourceLanguage(text)) ?? this.home;
  }
  /**
   * Dosya çevirinin parçası değil mi? Geçişten beri değişmediyse ya da git bilmediği hâlde hâlâ o günkü dilindeyse.
   * Is the file no part of the translation? When it has not changed since the switch, or when git does not know it and it is
   * still in the language of that day.
   */
  leaves(path: string, bytes: Uint8Array, own?: Lang): boolean {
    const then = this.untouched[inTree(this.project, path)];
    return then !== undefined && (then.digest === digestOf(bytes) || (!this.tracks(path) && own !== undefined && then.language === own));
  }
}

/** Projenin evi; `guess` ne git'in ne kaydın bildiği hâlde geçerlidir. / Home of the project; `guess` counts when neither git nor the record tells. */
async function homeOf(project: LanguageProject, record: SwitchRecord | undefined, git: string | undefined, guess: Lang): Promise<Lang> {
  if (record) return record.repository;
  return (project.git && await repositoryLanguage(project.git.worktree, { folder: project.root, ...(git ? { git } : {}) })) ?? guess;
}

export interface Survey {
  /** Git bu projede çalışmıyorsa nedeni. / Why git does not work for this project, if it does not. */
  trouble?: Error;
  home: Lang;
  /** Geçişte çevrilecek dosyalar. / Files a switch would translate. */
  files: number;
  /** Öteki dilde duran ve öyle kalacak dosyalar. / Files in the other language that would stay so. */
  others: number;
  /** İstenen dilde olan dosyalar. / Files that are in the wanted language already. */
  already: number;
  /** Git bu dosyaları saklıyor mu? / Does git store these files? */
  stored: boolean;
}

/** Sorudan önce ölçülenler; hiçbir şey yazmaz ve fırlatmaz. / What is measured before the question; writes nothing and never throws. */
export async function surveyProject(project: LanguageProject, language: Lang, storage: string, except: readonly string[], git?: string): Promise<Survey> {
  const record = new LanguageChoices(storage).record(project), guess = rootLanguage(project) ?? otherLanguage(language), nothing = { home: guess, files: 0, others: 0, already: 0, stored: false };
  try {
    const trouble = project.git && await gitTrouble(project, git);
    if (trouble) return { trouble, ...nothing };
    const home = await homeOf(project, record, git, guess), homes = await Homes.of(project, home, record, git), breathe = breather();
    const result: Survey = { ...nothing, home, stored: homes.isStored };
    for (const path of await sarFiles(project, except)) {
      await breathe();
      try {
        const bytes = readFileSync(path), text = decode(bytes)?.text ?? "", own = findSourceLanguage(text);
        if (own === language) result.already++;
        else if (own !== undefined && language === home && (homes.of(path) === own || homes.leaves(path, bytes, own))) result.others++;
        else if (own !== undefined && filledTemplate(text) === undefined) result.files++;
      } catch { /* okunamayan dosya / an unreadable file */ }
    }
    return result;
  } catch (error) { return { trouble: error instanceof Error ? error : new Error(String(error)), ...nothing }; }
}

/**
 * Bütünü öteki dilde olan dosya bu projede yabancı mı? Git onu o dilde saklıyorsa ya da geçişten önce de öyleyse değildir.
 * Is a file that is wholly in the other language a stray in this project? Not when git stores it in that language, nor when it was
 * so before the switch.
 */
export async function isStray(project: LanguageProject, path: string, own: Lang, storage: string, git?: string): Promise<boolean> {
  const record = new LanguageChoices(storage).record(project), home = record?.repository ?? otherLanguage(own);
  if (own === home) return true;
  const homes = await Homes.of(project, home, record, git, path);
  return homes.tracks(path) ? homes.of(path) !== own : record?.open !== undefined && homes.untouched[inTree(project, path)]?.language !== own;
}

/**
 * Kaydı olmayan projenin dosyaları git'in sakladığından başka bir dilde mi duruyor? Öyleyse git'in dili. Kök dosya, o yoksa çoğunluk söyler.
 * Are the files of a project without a record in another language than git stores? Then the language of git. The root file tells, or the
 * majority without one.
 */
export async function strandedHome(project: LanguageProject, git?: string): Promise<Lang | undefined> {
  const root = rootFile(project), homes = await Homes.of(project, "tr", undefined, git, root), found = { same: 0, tr: 0, en: 0 }, breathe = breather();
  for (const path of root === undefined ? await sarFiles(project) : [root]) {
    await breathe();
    const stored = findSourceLanguage(homes.stored(path) ?? "");
    try { const shown = findSourceLanguage(readFileSync(path, "utf8")); if (stored && shown) found[shown === stored ? "same" : stored]++; } catch { /* okunamayan dosya / an unreadable file */ }
  }
  const home = found.tr > found.en ? "tr" : "en";
  return found[home] > found.same ? home : undefined;
}

// ── TEK MAKİNE / THE ONE MACHINE ─────────────────────────────────────────────

export interface ChangedFile { path: string; unsaved: boolean }
export interface LeftFile { path: string; reason: LeftReason }
export type TranslationResult =
  | {
    state: "done"; changed: ChangedFile[]; left: LeftFile[];
    /** Projenin evi. / Home of the project. */
    original: Lang;
    /** Eve dönüş bitmedi: öteki dilde dosya kaldığı için süzgeç duruyor. / The way home is not finished: the filter stays because files are still in the other language. */
    filterStays: boolean;
    /** Kesilen turlarla birlikte bu işte çevrilen dosyalar. / Files this work translated, those of the cut runs included. */
    translated: string[];
    /** Projenin dili değişti mi? Değişmediyse yalnız araya karışmış dosyalar çevrilmiştir. / Did the language of the project change? If not, only stray files were translated. */
    switched: boolean;
    /** İşi açık tutan dosyalar ve o anki hâlleri (`stateOf`). / The files that keep the work open, with their state at that moment (`stateOf`). */
    waits: ReadonlyMap<string, string>;
    /** Kayıt kapandı mı? / Was the record closed? */
    finished: boolean;
    /** Dosyalardan sonraki adımların yarıda kalma nedeni; kayıt açık durur ve iş sürer. / Why the steps after the files broke off; the record stays open and the work goes on later. */
    trouble?: Trouble;
  }
  | { state: "git-busy" | "locked" }
  | { state: "filter-failed"; error: unknown };

export interface TranslationRequest {
  project: LanguageProject;
  language: Lang;
  /** Ne git'in ne kaydın söylediği evde geçerli dil. / Home of the project when neither git nor the record tells. */
  original: Lang;
  host: TranslationHost;
  storage: string;
  filter: GitFilter;
  /** İş bitince hatırlanacak cevap; verilmezse `follow`. / The answer to remember at the end; `follow` when missing. */
  answer?: Answer;
  /** Kendi cevabı olan iç projeler. / Inner projects with their own answer. */
  except?: readonly string[];
  /** Git'in yolu. / Path of git. */
  git?: string;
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
function breather(): () => Promise<void> {
  let last = Date.now();
  return async () => { if (Date.now() - last > 20) { await new Promise((done) => { setImmediate(done); }); last = Date.now(); } };
}

export async function translateProject(request: TranslationRequest): Promise<TranslationResult> {
  if (gitIsBusy(request.project.git, request.git)) return { state: "git-busy" };
  const unlock = await lockProject(request.project, request.storage);
  if (!unlock) return { state: "locked" };
  running++;
  try { return await carryOut(request); } finally { running--; settlesAt = Date.now() + SETTLING_MS; unlock(); }
}

/** Okunamayan baytlarda Sarmal dosyasının izi: `kod:` ya da `id:`. / The trace of a Sarmal file in bytes that cannot be read. */
const ID_FIELD = new RegExp(String.raw`\b${spellings("field", ["kod"])} *:`, "u");

/** İlk dosya değişene dek her hata fırlar ve hiçbir şey değişmemiştir; sonrasında kayıt açık kalır. / Until the first file changes every error is thrown and nothing has changed; afterwards the record stays open. */
async function carryOut(request: TranslationRequest): Promise<TranslationResult> {
  const { project, language, storage, filter, host, except = [], answer = "follow", git } = request;
  const choices = new LanguageChoices(storage), before = choices.record(project), tree = project.git?.worktree ?? project.root;
  choices.tryStorage();
  const home = await homeOf(project, before, git, request.original), homeward = language === home;
  const homes = await Homes.of(project, home, before, git), copies = new Originals(storage, project);
  const known = new Knowledge(join(project.git?.common ?? tree, "sarmal")), breathe = breather();
  // Kaydı yitmiş çevrilmiş proje: kök dosya diskte zaten istenen dilde. / A translated project without a record: its root file is in the wanted language on the disk already.
  const lost = !before && !homeward && project.git !== undefined && await strandedHome(project, git) === home;
  if (project.git) for (const folder of new Set([project.git.common, project.git.directory])) clearAbandonedWrites(join(folder, "sarmal"));
  const resumed = before?.open !== undefined || lost, only = before?.open?.language === language && before.open.left?.length ? before.open.left : undefined;
  const switched = resumed || (before?.view ?? "stored") !== (homeward ? "stored" : language);

  const read = (path: string): Buffer | undefined => { try { return readFileSync(path); } catch { return undefined; } };
  const note = (path: string, bytes: Uint8Array, own: Lang | undefined): void => { homes.untouched[inTree(project, path)] = { ...(own ? { language: own } : {}), digest: digestOf(bytes) }; };
  if (!before && !homeward) {
    for (const path of await sarFiles(project, except)) {
      await breathe();
      const bytes = read(path), own = bytes && findSourceLanguage(decode(bytes)?.text ?? "");
      if (own === language && (!lost || (homes.tracks(path) && homes.of(path) === own))) note(path, bytes!, own);
    }
  }

  const record: SwitchRecord = { view: homeward ? "stored" : before?.view ?? "stored", repository: home, untouched: homes.untouched, open: { language, answer } };
  choices.setRecord(project, record, except);
  if (project.git && !homeward) {
    // Süzgeç dosyalardan önce gelir: ilk değişen dosyada bile git depodaki dili görür.
    // The filter comes before the files, so git sees the language of the repository from the first changed file on.
    try { await filter.install(project, language, home, except); }
    catch (error) {
      choices.setRecord(project, before, except);
      if (!before) await filter.remove(project, except).catch(() => undefined);
      return { state: "filter-failed", error };
    }
    record.view = language;
  }

  // ── Bir dosya / One file ───────────────────────────────────────────────────

  type FilePlan = TextPlan & { keep?: boolean };
  const plan = (path: string, text: string, mark: string): FilePlan => {
    const full = mark + text, bytes = Buffer.from(full), copy = (): string | undefined => { const old = copies.of(path, bytes), file = old && decode(old); return file?.text; };
    if (!homeward) return findSourceLanguage(text) === language ? { kind: "same" } : { ...planTranslation(text, language, () => homes.holds(path, bytes), copy), keep: !homes.holds(path, bytes) };

    const write = (whole: string, keep: boolean): FilePlan => {
      const next = whole.startsWith(mark) ? whole.slice(mark.length) : whole, edits = lineEdits(text, next);
      return edits ? { kind: "write", text: next, edits, exact: true, keep } : { kind: "leave", reason: "lossy" };
    };
    const stored = homes.stored(path);
    if (stored !== undefined && withoutCarriageReturns(stored) === withoutCarriageReturns(full)) return { kind: "same" };
    if (homes.leaves(path, bytes)) return { kind: "same" };
    // Dokunulmamış çevirinin aslı git'tedir. / The original of an untouched translation is in git.
    if (stored !== undefined && known.pairs.has(stored, full)) return write(withLineEndsOf(stored, full), false);
    const own = findSourceLanguage(text), target = homes.of(path), away = otherLanguage(target);
    // Kayıt yoksa yalnız bütünüyle öteki dildeki dosya döner; elle karıştırılmış dosya kullanıcınındır. / Without a record only a file that is in the other language returns; a file mixed by hand is the user's.
    if (own !== away && (target !== home || !before || languageVotes(text)[away] === 0)) return { kind: "same" };
    if (homes.leaves(path, bytes, own)) return { kind: "same" };
    const form = stored === undefined ? undefined : storedForm(full, { folder: "", view: away, repository: target }, [stored], known);
    if (form !== undefined && withoutCarriageReturns(form) === withoutCarriageReturns(stored!)) return write(form, false);
    const old = copy();
    if (old !== undefined && sameWords(old, text)) return write(mark + old, false);
    if (stored !== undefined) return form === undefined || form === full ? { kind: "leave", reason: "syntax" } : write(form, true);
    const whole = planTranslation(text, target, () => false), result = whole.kind === "leave" && whole.reason === "lossy" ? planUnification(text, target) : whole;
    return { ...result, keep: true };
  };

  const changed = new Map<string, ChangedFile>(), left = new Map<string, LeftReason>(), waiting = new Set<string>(), looked = new Map<string, string>();
  const state = (path: string): string => stateOf(path, host);
  const earlier: string[] = [];
  const bring = async (path: string): Promise<void> => {
    left.delete(path);
    waiting.delete(path);
    for (let attempt = 0; attempt < 3; attempt++) {
      const bytes = read(path);
      if (!bytes) { if (!homeward && existsSync(path)) left.set(path, "failed"); return; }
      const open = host.openFile(path), unsaved = open?.isDirty() ?? false, disk = decode(bytes), mark = disk?.mark ?? "";
      if (!disk && !unsaved) { if (ID_FIELD.test(bytes.toString("latin1"))) left.set(path, "encoding"); return; }
      const text = unsaved ? open!.text() : disk!.text, next = plan(path, text, mark);
      // Kaydedilmemiş belgenin diskteki hâli hâlâ eski dildedir; dosya kaydedilene dek bekler. / The disk copy of an unsaved document is still in the old language, so the file waits for the save.
      if (unsaved && disk && plan(path, disk.text, mark).kind !== "same") waiting.add(path);
      if (next.kind === "same") { if (resumed && !homes.leaves(path, bytes) && findSourceLanguage(text) === language) earlier.push(path); return; }
      const reason = next.kind === "leave" ? next.reason : blockedBy(path);
      if (reason) {
        if (!homeward && LASTING.has(reason)) note(path, bytes, findSourceLanguage(text));
        // Şablon olduğu gibi kalır ve anılmaz: kullanıcının düzelteceği bir şey yoktur. / A template stays as it is and is not mentioned: there is nothing for the user to correct.
        if (homeward || reason !== "syntax" || filledTemplate(text) === undefined) left.set(path, reason);
        return;
      }
      const file = { path, before: text, after: (next as { text: string }).text, mark, unsaved }, edits = (next as { edits: TextEdit[] }).edits;
      if (next.keep || !switched) copies.keep(path, Buffer.from(mark + text), Buffer.from(mark + file.after));
      const outcome = await put(host, project, file, bytes, edits);
      if (outcome === "failed") { left.set(path, "failed"); return; }
      if (outcome === "changed") continue;
      changed.set(path, { path, unsaved: file.unsaved });
      if (file.unsaved) waiting.add(path);
      return;
    }
    left.set(path, "changed");
  };

  // ── Bütün dosyalar / All files ─────────────────────────────────────────────

  const leftovers: string[] = [], all = (): Promise<string[]> => sarFiles(project, except, leftovers);
  let paths = only ? only.map((name) => join(tree, name)) : await all();
  for (const path of leftovers) { try { rmSync(path, { force: true }); } catch { /* salt okunur klasör / a read-only folder */ } }
  // İlk turdan sonra yalnız bu arada değişen ya da doğan dosyalara bakılır; kalanlar bittiyse son bir kez hepsine. / After the first round only files that changed or appeared meanwhile are looked at; when the left ones are done, all files one last time.
  for (let round = 0; paths.length > 0 && round < 4; round++) {
    for (const [i, path] of paths.entries()) {
      host.progress?.(i + 1, paths.length);
      await breathe();
      // Hâl okumadan önce alınır: okuma sırasında değişen dosyaya yeniden bakılır. Bizim yazdığımız dosyanınki sonra alınır.
      // The state is taken before the reading, so a file that changes meanwhile is looked at again. For a file we wrote it is taken afterwards.
      const seen = state(path), earlierChange = changed.get(path);
      try { await bring(path); } catch (error) { left.set(path, leftBy(error)); host.log?.(error, path); }
      looked.set(pathKey(path), changed.get(path) === earlierChange ? seen : state(path));
    }
    if (only && (left.size > 0 || waiting.size > 0)) break;
    paths = (await all()).filter((path) => looked.get(pathKey(path)) !== state(path));
  }

  // ── Bitiş / The end ────────────────────────────────────────────────────────

  for (const [path, reason] of left) if (homeward ? reason !== "encoding" : !LASTING.has(reason)) waiting.add(path);
  const rest = [...waiting].filter((path) => existsSync(path)).sort(), files = [...changed.values()];
  let finished = false, trouble: Trouble | undefined;
  try {
    if (project.git) {
      if (homeward && rest.length === 0) {
        // Boş liste süzgeci bırakır: her dosya evde, yalnız git henüz ölçmedi. / An empty list lets the filter go: every file is at home, only git has not measured yet.
        choices.setRecord(project, { ...record, open: { language, answer, left: [] } }, except);
        await filter.remove(project, except);
      }
      const again = resumed && !only ? await all() : [...new Set([...(only ?? []).map((name) => join(tree, name)), ...files.filter((f) => !f.unsaved).map((f) => f.path)])];
      if (again.length > 0) await filter.refresh(project, again);
    }
    // Kalanların adı en son yazılır; ondan önce kesilen iş her dosyaya yeniden bakar. / The names of the rest are written last; a run that is cut before that looks at every file again.
    if (rest.length > 0) choices.setRecord(project, { ...record, open: { language, answer, left: rest.map((path) => relative(tree, path)) } }, except);
    else {
      choices.setAnswer(project, answer);
      choices.setRecord(project, homeward ? undefined : { view: language, repository: home, untouched: homes.untouched }, except);
      finished = true;
    }
  } catch (error) { trouble = troubleOf(error); host.log?.(error); }
  return {
    state: "done", changed: files, left: [...left].map(([path, reason]) => ({ path, reason })), original: home, filterStays: homeward && !finished,
    translated: [...files.map((f) => f.path), ...(only ? [] : earlier.filter((path) => !changed.has(path)))], switched,
    waits: new Map(rest.map((path) => [path, looked.get(pathKey(path)) ?? state(path)])), finished, ...(trouble ? { trouble } : {}),
  };
}

/**
 * Yalnız bu dosyaları özgün hâline döndürür. Projenin dili değişmediyse geri alınacak bir geçiş yoktur: kayıt ve süzgeç olduğu gibi kalır.
 * Kilit çağırandadır.
 * Brings only these files back to their originals. When the language of the project did not change there is no switch to take
 * back: the record and the filter stay as they are. The caller holds the lock.
 */
export async function restoreFiles({ project, language, host, storage, filter, git }: TranslationRequest, paths: readonly string[]): Promise<TranslationResult> {
  if (gitIsBusy(project.git, git)) return { state: "git-busy" };
  running++;
  try {
    const copies = new Originals(storage, project), record = new LanguageChoices(storage).record(project), changed: ChangedFile[] = [], left: LeftFile[] = [];
    for (const [i, path] of paths.entries()) {
      host.progress?.(i + 1, paths.length);
      try {
        const bytes = readFileSync(path), open = host.openFile(path), unsaved = open?.isDirty() ?? false, disk = decode(bytes), mark = disk?.mark ?? "", text = unsaved ? open!.text() : disk?.text;
        if (text === undefined) continue;
        const copy = copies.of(path, Buffer.from(mark + text)), original = copy && decode(copy)?.text, edits = original === undefined ? undefined : lineEdits(text, original);
        // Bu arada değişen dosyanın kopyası onu anlatmaz; o çevrilir. / The copy does not tell a file that has changed since; that one is translated.
        const next = edits ? { kind: "write" as const, text: original!, edits } : planTranslation(text, language, () => false), reason = next.kind === "leave" ? next.reason : blockedBy(path);
        if (next.kind === "same") continue;
        if (reason) { left.push({ path, reason }); continue; }
        const file = { path, before: text, after: (next as { text: string }).text, mark, unsaved }, outcome = await put(host, project, file, bytes, (next as { edits: TextEdit[] }).edits);
        if (outcome === "done") changed.push({ path, unsaved: file.unsaved }); else left.push({ path, reason: outcome });
      } catch (error) { left.push({ path, reason: leftBy(error) }); host.log?.(error, path); }
    }
    if (project.git && record && changed.length > 0) await filter.refresh(project, changed.map((f) => f.path)).catch(() => undefined);   // git sonra kendisi ölçer / git measures by itself later
    return { state: "done", changed, left, original: record?.repository ?? language, filterStays: false, translated: changed.map((f) => f.path), switched: false, waits: new Map(), finished: true };
  } finally { running--; settlesAt = Date.now() + SETTLING_MS; }
}
const leftBy = (error: unknown): LeftReason => { const trouble = troubleOf(error); return trouble === "no-space" || trouble === "no-permission" ? trouble : "failed"; };

/** Dosyanın diskteki ve editördeki hâli; değişmediyse yeniden bakmanın yararı yoktur. / State of a file on the disk and in the editor; as long as it is the same another look is useless. */
export const stateOf = (path: string, host: TranslationHost): string => {
  let stamp = "gone";
  try { const s = statSync(path); stamp = `${s.ino}:${s.size}:${s.mtimeMs}:${s.ctimeMs}`; } catch { /* silinmiş / deleted */ }
  return `${stamp}${host.openFile(path)?.isDirty() ? UNSAVED : ""}`;
};
export const UNSAVED = ":unsaved";

/** Değiştirmek kullanıcının koyduğu bir korumayı ya da bağı bozar mı? / Would a change break a protection or a link the user has set? */
export function blockedBy(path: string): LeftReason | undefined {
  if (statSync(path).nlink > 1) return "linked";
  try { accessSync(path, constants.W_OK); return undefined; } catch { return "read-only"; }
}

interface NewText { path: string; before: string; after: string; mark: string; unsaved: boolean }

/** Metni editöre ya da diske koyar. / Puts the text into the editor or onto the disk. */
async function put(host: TranslationHost, { git }: LanguageProject, file: NewText, bytes: Buffer, edits: readonly TextEdit[]): Promise<"done" | "changed" | "failed"> {
  const open = host.openFile(file.path), next = Buffer.from(file.mark + file.after);
  // Kilit bu klasörde durduğu için klasör iş boyunca vardır. / The lock lives in this folder, so it exists during the work.
  const write = (still: () => boolean): boolean => writeFileAtomic(file.path, next, still, git && join(git.common, "sarmal"), true);
  if ((open?.isDirty() ?? false) !== file.unsaved) return "changed";                // kullanıcı bu arada yazdı ya da kaydetti / the user typed or saved meanwhile
  if (open && open.text() === file.before) {
    if (!await open.edit(edits)) return "failed";
    if (file.unsaved) return "done";
    // Kaydedilemeyen dosya editörde çevrilmiş ve kaydedilmemiş durur. / A file that cannot be saved stays translated and unsaved.
    if (!await open.save()) { file.unsaved = true; return "done"; }
    // Kaydetmeye başka kancalar da karışabilir (boşluk kırpma gibi); diskte yalnız çeviri durmalıdır. / Other hooks may join a save (such as trimming spaces); only the translation may stand on the disk.
    const saved = readFileSync(file.path);
    if (!saved.equals(next) && !open.isDirty()) write(() => readFileSync(file.path).equals(saved));
    return "done";
  }
  if (file.unsaved) return "changed";
  return write(() => readFileSync(file.path).equals(bytes)) ? "done" : "changed";
}
