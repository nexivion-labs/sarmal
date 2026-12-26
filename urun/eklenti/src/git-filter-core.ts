// ═══════════════════════════════════════════════════════════════════════════
// git-filter-core.ts — git süzgecinin saf çekirdeği / the pure core of the git filter
//
//   Depodaki metin ile kullanıcının gördüğü metin arasındaki iki yönü hesaplar.
//   Disk, git ve VS Code bilmez.
//   Computes both directions between the text of the repository and the text the
//   user sees. Knows nothing about disk, git or VS Code.
//
//   ÜÇ GÜVENCE / THREE GUARANTEES
//     1. Kullanıcının dokunmadığı dosya deponun baytlarını aynen geri verir.
//        A file the user did not touch gives back the exact bytes of the repository.
//     2. Dokunulan dosyada yalnız değişen satırlar değişir (satır belleği).
//        In a touched file only the changed lines change (line memory).
//     3. Çeviri iki yazımın anlamı aynıysa kullanılır; değilse metin olduğu gibi kalır.
//        A translation is used only when both spellings mean the same; otherwise the text stays.
// ═══════════════════════════════════════════════════════════════════════════

import { ayristir, parseWithWords } from "../../cekirdek/src/ayristirici.ts";
import type { Word } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "../../cekirdek/src/belirtec.ts";
import type { Belirtec, BelirtecTuru } from "../../cekirdek/src/belirtec.ts";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import { applyEdits, translateText } from "../../cekirdek/src/translate-text.ts";
import { wordFor } from "../../cekirdek/src/vocabulary.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";

/** Çalışma dosyasının dili; `stored` depodaki hâli demektir. / Language of the working file; `stored` means as in the repository. */
export type View = Lang | "stored";

export const otherLanguage = (lang: Lang): Lang => (lang === "tr" ? "en" : "tr");

/** Kullanıcının cevabı: dosyalar seçilen dili izler ya da olduğu gibi kalır. / The answer of the user: the files follow the chosen language, or stay as they are. */
export type Answer = "follow" | "keep";

/** Başlamış ve bitmemiş değişim. / A switch that has started and is not finished. */
export interface OpenSwitch {
  language: Lang;
  /** İş bitince hatırlanacak cevap; yalnız işin sahibi olan projede durur. / The answer to remember at the end; only at the project that owns the work. */
  answer?: Answer;
  /** Yalnız bu dosyalar kaldı (ağaca göreli). Yoksa ya da boşsa her dosyaya yeniden bakılır; boş liste bütün dosyaların evde olduğunu söyler. / Only these files are left (relative to the tree). When missing or empty every file is looked at again; an empty list says that all files are at home. */
  left?: string[];
}

/** Değişimin çevirmediği dosyanın o günkü dili ve özeti. / Language and digest of a file on the day the switch did not translate it. */
export interface Untouched { language?: Lang; digest: string }

/** Depodaki bir projenin dilleri; boş klasör geri kalan her şeydir. / Languages of one project; the empty folder is everything else. */
export interface FilterProject {
  folder: string; view: View; repository: Lang;
  /** Çevirinin parçası olmayan dosyalar (ağaca göreli). / Files that are no part of the translation (relative to the tree). */
  untouched?: Record<string, Untouched>;
  open?: OpenSwitch;
}

/** Bir çalışma ağacının kaydı; working-tree-record.ts yazar. / The record of a working tree; written by working-tree-record.ts. */
export interface FilterSettings { version: 1; projects: FilterProject[] }

/** Aynı adın iki Unicode yazımı aynı yoldur: macOS klasörü ayrık, git ve editör birleşik harfle söyler. / Two Unicode spellings of a name are one path: a macOS folder says it decomposed, git and the editor composed. */
export const pathKey = (path: string): string => path.normalize("NFC");

const SKIPPED = new Set(["node_modules", "dist", "out", "__pycache__"]);
/** Çeviri bu klasöre girmez. / The translation does not enter this folder. */
export const isSkippedFolder = (name: string): boolean => name.startsWith(".") || SKIPPED.has(name);
/** Projesine göreli yol: mühürlü ya da çevirinin girmediği bir klasördeki dosya hep depodaki hâliyle görünür. / Path inside the project: a sealed file, or one in a folder the translation does not enter, is always shown as stored. */
export const isLeftAlone = (path: string): boolean => okunmazMuhurlu(path) || path.split("/").slice(0, -1).some(isSkippedFolder);
/** Bir projenin çevirisi bu iç projeyi de kapsar mı? / Does the translation of a project include this inner one? */
export const covers = (folder: string, inner: string): boolean =>
  inner === folder || ((folder === "" || inner.startsWith(`${folder}/`)) && !isLeftAlone(`${inner.slice(folder === "" ? 0 : folder.length + 1)}/x`));

/** Yolu kapsayan en derin proje ve bu dosyanın dilleri. / Deepest project of a path, with the languages of this file. */
export function projectOf(settings: FilterSettings, path: string): FilterProject {
  const name = pathKey(path);
  let best: FilterProject = { folder: "", view: "stored", repository: "tr" }, length = -1;
  for (const p of settings.projects) {
    if (p.folder.length > length && (p.folder === "" || name.startsWith(`${p.folder}/`))) { best = p; length = p.folder.length; }
  }
  const { folder, view, repository, open } = best;
  // Geçişten önce de öteki dilde duran dosya o dilde saklanır. / A file that was in the other language before the switch is stored in that language.
  for (const p of settings.projects) {
    const language = p.untouched?.[name]?.language;
    if (language !== undefined && language !== p.repository) return { folder, view: "stored", repository: language };
  }
  return isLeftAlone(folder === "" ? name : name.slice(folder.length + 1)) ? { folder, view: "stored", repository } : { folder, view, repository, ...(open ? { open } : {}) };
}

// ── SATIRLAR / LINES ─────────────────────────────────────────────────────────

/** Satır sonu işareti git'in işidir; karşılaştırma onsuz yapılır. / Line endings belong to git; texts are compared without them. */
const bare = (line: string): string => (line.endsWith("\r") ? line.slice(0, -1) : line);
const bareLines = (text: string): string[] => text.split("\n").map(bare);
export const withoutCarriageReturns = (text: string): string => bareLines(text).join("\n");

/** Metni örnek metnin satır sonlarıyla yazar. / Writes a text with the line endings of the model text. */
export const withLineEndsOf = (text: string, model: string): string => joinLike(bareLines(text), model);

/** Satırları, örnek metnin satır sonlarıyla birleştirir. / Joins lines with the line endings of the model text. */
function joinLike(lines: readonly string[], model: string): string {
  const old = model.split("\n");
  return lines.map((line, i) => (old[i]?.endsWith("\r") ? `${line}\r` : line)).join("\n");
}

/** Dosya başındaki bayt sırası işareti metnin parçası değildir, fakat yerinde kalır. / A byte order mark is not part of the text, but it stays in place. */
const BOM = "\uFEFF";
const withoutBom = (text: string): string => (text.startsWith(BOM) ? text.slice(1) : text);

const sameLines = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((line, i) => line === b[i]);
const noSpaces = (text: string): string => text.replace(/[ \t\r]+/gu, "");
/** İki metin yalnız boşluklarda mı ayrışıyor? / Do two texts differ in spaces only? */
export const sameExceptSpaces = (a: string, b: string): boolean => noSpaces(a) === noSpaces(b);

const MAX_DIFFERENCE = 1200;

/** `b` satırının `a` içindeki eşi; eşi yoksa -1 (Myers). / For every line of `b` its partner in `a`, or -1 (Myers). */
export function matchLines(a: readonly string[], b: readonly string[]): number[] {
  const result = new Array<number>(b.length).fill(-1);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) { result[start] = start; start++; }
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; result[endB] = endA; }
  const n = endA - start, m = endB - start;
  if (n === 0 || m === 0) return result;
  const limit = Math.min(n + m, MAX_DIFFERENCE), at = new Int32Array(2 * limit + 3), trace: Int32Array[] = [];
  const mid = limit + 1;
  for (let d = 0; d <= limit; d++) {
    trace.push(at.slice(mid - d - 1, mid + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && at[mid + k - 1]! < at[mid + k + 1]!) ? at[mid + k + 1]! : at[mid + k - 1]! + 1;
      while (x < n && x - k < m && a[start + x] === b[start + x - k]) x++;
      at[mid + k] = x;
      if (x < n || x - k < m) continue;
      // Geri izleme: köşegenler eş satırlardır. / Walking back: the diagonals are the equal lines.
      let y = x - k, diagonal = k;
      for (let step = d; step >= 0; step--) {
        const row = trace[step]!, value = (q: number): number => row[q + step + 1]!;
        const previous = diagonal === -step || (diagonal !== step && value(diagonal - 1) < value(diagonal + 1)) ? diagonal + 1 : diagonal - 1;
        const fromX = step === 0 ? 0 : value(previous), fromY = step === 0 ? 0 : fromX - previous;
        while (x > fromX && y > fromY) { x--; y--; result[start + y] = start + x; }
        x = fromX; y = fromY; diagonal = previous;
      }
      return result;
    }
  }
  return result;
}

// ── ÇEVİRİ / TRANSLATION ─────────────────────────────────────────────────────

const POSITION_KEYS = new Set(["written", "writtenKeyword", "language", "votes", "satir", "sutun"]);

/** Dosyanın dilden bağımsız anlamı; ayrıştırılamıyorsa tanımsız. / The meaning of a file without its language; undefined when it does not parse. */
function meaning(text: string): string | undefined {
  try { return JSON.stringify(ayristir(belirtecle(text)), (key, value: unknown) => (POSITION_KEYS.has(key) ? undefined : value)); }
  catch (error) { if (error instanceof SozDizimHatasi) return undefined; throw error; }
}

/** Bütün metnin çevirisi; dosya kırıksa ya da anlamı değişecekse tanımsız. / The whole text translated; undefined for a broken file or when the meaning would change. */
function translate(text: string, lang: Lang): string | undefined {
  for (const mode of ["default", "plain"] as const) {
    const result = translateText(text, lang, mode);
    if (result.error) return undefined;
    if (result.edits.length === 0) return text;
    if (meaning(result.text) === meaning(text) && result.text.split("\n").length === text.split("\n").length) return result.text;
  }
  return undefined;
}

/**
 * Doldurulacak yerleri {{ }} olan şablonun, o yerler doldurulmuş gibi okunan hâli; şablon değilse tanımsız. Şablonda düzeltilecek bir hata yoktur.
 * A template with places to fill in, {{ }}, read as if they were filled; undefined for any other file. There is no error to correct in a template.
 */
export function filledTemplate(text: string): string | undefined {
  const filled = text.replace(/\{\{[^{}\n]*\}\}/gu, (place) => "X".repeat(place.length));
  return filled !== text && translateText(text, "tr").error && !translateText(filled, "tr").error ? filled : undefined;
}

const CLOSERS: Partial<Record<BelirtecTuru, BelirtecTuru>> = { "parenAç": "parenKapa", "süsAç": "süsKapa", "köşeAç": "köşeKapa" };

/** Kırık dosyada hatadan önce kesin okunan sözcükler ve hatanın satırı. / The words read for certain before the error of a broken file, and the line of the error. */
function certainWords(text: string): { words: readonly Word[]; errorLine: number } {
  let tokens: Belirtec[], error: SozDizimHatasi;
  try {
    tokens = belirtecle(text);
    try { return { words: parseWithWords(tokens).words, errorLine: Infinity }; }
    catch (e) { if (!(e instanceof SozDizimHatasi)) throw e; error = e; }
  } catch (e) {
    if (!(e instanceof SozDizimHatasi)) throw e;
    tokens = e.tokens ?? [];
    error = e;
  }
  const errorLine = error.satir;
  const before = (t: Belirtec): boolean => t.tur !== "dosyaSonu" && (t.satir < error.satir || (t.satir === error.satir && t.sutun < error.sutun));
  let read = tokens.filter(before);
  // Açık ayraçlar kapatılır; yarım kalan son sözceler atılarak okunana dek denenir.
  // Open brackets are closed; unfinished last tokens are dropped until the rest can be read.
  for (let i = 0; i < 12 && read.length > 0; i++, read = read.slice(0, -1)) {
    const open: BelirtecTuru[] = [];
    for (const t of read) { const c = CLOSERS[t.tur]; if (c) open.push(c); else if (t.tur === open.at(-1)) open.pop(); }
    const end = (tur: BelirtecTuru): Belirtec => ({ tur, deger: "", satir: error.satir, sutun: error.sutun });
    try { return { words: parseWithWords([...read, ...open.reverse().map(end), end("dosyaSonu")]).words, errorLine }; }
    catch (e) { if (!(e instanceof SozDizimHatasi)) throw e; }
  }
  return { words: [], errorLine };
}

/** Kırık metinde yalnız kesin sözcükleri çevirir; boşluklara dokunmaz. / Translates only the certain words of a broken text; touches no space. */
function translateCertain(text: string, lang: Lang): { lines: string[]; errorLine: number } {
  // Ayrık yazılmış harflerde sütunlar kayar; öyle bir metne dokunulmaz. / Columns move in decomposed text; such a text is left alone.
  if (text !== text.normalize("NFC")) return { lines: bareLines(text), errorLine: 0 };
  const { words, errorLine } = certainWords(text);
  const edits = words.map((w) => ({ line: w.line, column: w.column, length: w.written.length, text: wordFor(w.canonical, w.role, lang, w.field) })).filter((e, i) => e.text !== words[i]!.written);
  return { lines: bareLines(applyEdits(text, edits)), errorLine };
}

// ── BİRLEŞTİRME ÇAKIŞMASI / MERGE CONFLICT ───────────────────────────────────

/** Her satırın yeri: ortak, bizim, taban, onların ya da işaret. / Where a line belongs: common, ours, base, theirs or a marker. */
type Side = "common" | "ours" | "base" | "theirs" | "marker";

/** Çakışma işaretli metnin satır yerleri; işaret yoksa ya da düzensizse tanımsız. / Places of the lines of a text with conflict markers; undefined without a clean set of markers. */
function conflictSides(lines: readonly string[]): Side[] | undefined {
  const sides: Side[] = [];
  let at = "common" as Side, found = false;
  for (const line of lines) {
    const next: Side | undefined =
      /^<{7} /u.test(line) && at === "common" ? "ours"
      : /^\|{7}( |$)/u.test(line) && at === "ours" ? "base"
      : /^={7}$/u.test(line) && (at === "ours" || at === "base") ? "theirs"
      : /^>{7} /u.test(line) && at === "theirs" ? "common"
      : undefined;
    if (next === undefined) { sides.push(at); continue; }
    sides.push("marker");
    at = next;
    found = true;
  }
  return found && at === "common" ? sides : undefined;
}

export const hasConflictMarkers = (text: string): boolean => conflictSides(bareLines(text)) !== undefined;

/** Çakışan dosyanın her yanını kendi başına çevirir ve satır satır geri birleştirir. / Translates every side of a conflicted file on its own and joins them line by line. */
function mapConflict(lines: readonly string[], sides: readonly Side[], convert: (text: string) => string[] | undefined): string[] | undefined {
  const result = [...lines];
  for (const side of ["theirs", "base", "ours"] as const) {             // ortak satırları son yazan `ours` belirler / `ours` comes last and decides the common lines
    if (!sides.includes(side)) continue;
    const rows = sides.flatMap((s, i) => (s === "common" || s === side ? [i] : []));
    const part = convert(rows.map((i) => lines[i]!).join("\n"));
    if (part?.length !== rows.length) return undefined;
    rows.forEach((row, i) => { result[row] = part[i]!; });
  }
  return result;
}

// ── DEPO → DOSYA / REPOSITORY → FILE ─────────────────────────────────────────

/** Depodaki metnin kullanıcıya görünen hâli. Kırık dosya olduğu gibi kalır. / The stored text as the user sees it. A broken file stays as it is. */
export function toWorking(stored: string, view: View): string {
  if (view === "stored") return stored;
  if (stored.startsWith(BOM)) return BOM + toWorking(stored.slice(1), view);
  const whole = translate(stored, view);
  if (whole !== undefined) return whole;
  const lines = bareLines(stored), sides = conflictSides(lines);
  const joined = sides && mapConflict(lines, sides, (text) => translate(text, view)?.split("\n"));
  return joined ? joinLike(joined, stored) : stored;
}

export const parses = (text: string): boolean => meaning(text) !== undefined;

// ── DOSYA → DEPO / FILE → REPOSITORY ─────────────────────────────────────────

/** Depodaki bir sürüm ve çalışma klasöründe alabileceği yazımlar. / A stored version and the texts it can have in the working folder. */
export interface Base { stored: string; seen: string[] }

export interface Stored {
  text: string;
  /** Söz dizimi kırık olduğu için çevrilemeyen değişmiş satırlar (1 tabanlı). / Changed lines that could not be translated because the syntax is broken (1-based). */
  left: number[];
}

/**
 * Çalışma dosyasının depoya girecek hâli. `keepLanguage`, dosyanın dili tabanla aynıysa hiçbir şeyi değiştirmez
 * (kullanıcının çevrilmesini istemediği projeler ve mühürlü dosyalar).
 * The text a working file gets in the repository. `keepLanguage` changes nothing while the file has the language of its
 * base (projects the user did not translate, and sealed files).
 */
export function toRepository(working: string, repository: Lang, bases: readonly Base[], keepLanguage = false): Stored {
  if (working.startsWith(BOM) || bases.some((b) => b.stored.startsWith(BOM))) {
    const plain = bases.map((b) => ({ stored: withoutBom(b.stored), seen: b.seen.map(withoutBom) }));
    const result = toRepository(withoutBom(working), repository, plain, keepLanguage);
    return working.startsWith(BOM) ? { ...result, text: BOM + result.text } : result;
  }
  const lines = bareLines(working);
  const done = (result: readonly string[], left: number[] = []): Stored => ({ text: joinLike(result, working), left });

  // Dokunulmamış dosya: deponun baytları. / An untouched file: the bytes of the repository.
  for (const base of bases) {
    if (base.seen.includes(working) && base.stored.split("\n").length === lines.length) return { text: base.stored, left: [] };
  }
  for (const base of bases) {
    const stored = bareLines(base.stored);
    if (stored.length === lines.length && base.seen.some((text) => sameLines(bareLines(text), lines))) return done(stored);
  }

  const language = bases.map((b) => findSourceLanguage(b.stored)).find((l) => l !== undefined);
  const target = keepLanguage ? language ?? repository : repository;
  if (keepLanguage && (findSourceLanguage(working) ?? target) === target) return { text: working, left: [] };

  const sides = conflictSides(lines);
  if (sides) {
    const left = new Set<number>();
    const joined = mapConflict(lines, sides, (text) => {
      const part = toRepository(text, target, bases);
      if (part.left.length > 0) left.add(1);
      return part.text.split("\n");
    });
    if (joined) return done(joined, [...left]);
  }

  // Yanlış dilde saklanmış bir sürüm bellek olamaz; o dosya ilk değişiklikte bütünüyle düzelir.
  // A version stored in the wrong language is no memory; such a file is repaired as a whole by its first edit.
  const memory = bases.filter((b) => (findSourceLanguage(b.stored) ?? target) === target).map((b) => bestMatch(b, lines)).filter((m) => m !== undefined);
  const kept = lines.map((_, i) => { for (const m of memory) { const from = m.match[i]!; if (from >= 0) return m.stored[from]; } return undefined; });

  const whole = translate(lines.join("\n"), target)?.split("\n");
  if (!whole) {
    if (!parses(lines.join("\n"))) return done(...storeBroken(lines, target, memory[0], kept));
    // Sağlam bir dosya anlamı bozulmadan çevrilemiyorsa kullanıcının yazdığı saklanır. / If a sound file cannot be translated without changing its meaning, what the user wrote is stored.
    return done(lines, lines.map((_, i) => i + 1));
  }

  // Satırın anlamı çevresine bağlıdır; birleşim aynı şeyi söylemiyorsa yalnız boşluğu farklı satırlar korunur.
  // The meaning of a line depends on its neighbours; if the mix says something else, only lines that differ in spaces are kept.
  const expected = meaning(whole.join("\n"));
  const mixed = whole.map((line, i) => kept[i] ?? line);
  if (meaning(mixed.join("\n")) === expected) return done(mixed);
  const careful = whole.map((line, i) => (kept[i] !== undefined && sameExceptSpaces(kept[i], line) ? kept[i] : line));
  return done(meaning(careful.join("\n")) === expected ? careful : whole);
}

interface Match { stored: string[]; seen: string[]; match: number[] }

/** Tabanın yazımlarından çalışma dosyasına en çok benzeyeni. / The text of a base that is closest to the working file. */
function bestMatch(base: Base, lines: readonly string[]): Match | undefined {
  const stored = bareLines(base.stored);
  let best: Match | undefined, most = -1;
  for (const text of new Set(base.seen)) {
    const seen = bareLines(text);
    if (seen.length !== stored.length) continue;
    const match = matchLines(seen, lines), equal = match.reduce((n, from) => n + (from >= 0 ? 1 : 0), 0);
    if (equal > most) { best = { stored, seen, match }; most = equal; }
  }
  return best;
}

const MAX_HUNKS = 40;

/**
 * Kırık dosya: dokunulmayan satırlar bellekten gelir. Kendi başına okunabilen her değişiklik çevrilir; dosyayı kıran
 * değişiklikte hatadan önceki sözcükler çevrilir, kalanı yazıldığı gibi kalır ve bildirilir.
 * A broken file: untouched lines come from the memory. Every change that can be read on its own is translated; in the
 * change that breaks the file the words before the error are translated, the rest stays as typed and is reported.
 */
function storeBroken(lines: readonly string[], target: Lang, memory: Match | undefined, kept: readonly (string | undefined)[]): [string[], number[]] {
  const result = lines.map((line, i) => kept[i] ?? line), left: number[] = [];
  const certain = (text: readonly string[], rows: readonly number[], offset: number): void => {
    const { lines: translated, errorLine } = translateCertain(text.join("\n"), target);
    for (const row of rows) {
      if (kept[row] !== undefined) continue;
      result[row] = translated[row + offset]!;
      if (row + offset + 1 >= errorLine && /\p{L}/u.test(lines[row]!)) left.push(row + 1);
    }
  };
  const all = lines.map((_, i) => i);
  const hunks = memory && parses(memory.seen.join("\n")) ? hunksOf(memory, lines.length) : [];
  if (!memory || hunks.length === 0 || hunks.length > MAX_HUNKS) { certain(lines, all, 0); return [result, left]; }

  // Değişiklikler sağlam metne sırayla eklenir; metni kıran değişiklik dışarıda kalır. / The changes are added to the sound text one by one; a change that breaks it stays out.
  const accepted: Hunk[] = [], broken: Hunk[] = [];
  const build = (parts: readonly Hunk[]): { text: string[]; rowOf: Map<number, number> } => {
    const text: string[] = [], rowOf = new Map<number, number>();
    let at = 0;
    for (const h of [...parts].sort((x, y) => x.fromA - y.fromA || x.fromB - y.fromB)) {
      text.push(...memory.seen.slice(at, h.fromA));
      for (let row = h.fromB; row < h.toB; row++) { rowOf.set(row, text.length); text.push(lines[row]!); }
      at = h.toA;
    }
    text.push(...memory.seen.slice(at));
    return { text, rowOf };
  };
  for (const h of hunks) (parses(build([...accepted, h]).text.join("\n")) ? accepted : broken).push(h);
  const sound = build(accepted), translated = translate(sound.text.join("\n"), target)?.split("\n");
  if (!translated) { certain(lines, all, 0); return [result, left]; }
  for (const [row, at] of sound.rowOf) result[row] = translated[at]!;
  for (const h of broken) {
    const { text, rowOf } = build([...accepted, h]), first = rowOf.get(h.fromB);
    if (first !== undefined) certain(text, all.slice(h.fromB, h.toB), first - h.fromB);
  }
  return [result, left];
}

/** Eski metnin [fromA, toA) satırları yerine yeni metnin [fromB, toB) satırları. / Lines [fromB, toB) of the new text instead of [fromA, toA) of the old one. */
interface Hunk { fromA: number; toA: number; fromB: number; toB: number }

function hunksOf(memory: Match, length: number): Hunk[] {
  const hunks: Hunk[] = [];
  let a = 0, b = 0;
  for (let i = 0; i <= length; i++) {
    const from = i < length ? memory.match[i]! : memory.seen.length;
    if (from < 0) continue;
    if (from > a || i > b) hunks.push({ fromA: a, toA: from, fromB: b, toB: i });
    a = from + 1;
    b = i + 1;
  }
  return hunks;
}
