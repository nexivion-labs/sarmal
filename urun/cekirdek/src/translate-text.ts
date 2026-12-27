// ═══════════════════════════════════════════════════════════════════════════
// translate-text.ts — kayıpsız dil dönüştürücüsü / the lossless converter
//
//   Bir .sar metnini öteki dilin sözcükleriyle yazar. Yalnız ayrıştırıcının
//   bildirdiği sözlük sözcükleri değişir; cümleler, kodlar, yorumlar, belge
//   blokları ve satır sayısı aynı kalır.
//   Writes a .sar text with the words of the other language. Only the words the
//   parser reports are changed; sentences, codes, comments, document blocks and
//   the number of lines stay the same.
//
//   İKİ KİP / TWO MODES
//     plain    hiçbir boşluğa dokunmaz; geri dönüş her zaman birebirdir.
//              touches no space; the way back is always exact.
//     default  alt alta hizalı değerleri, asılı satırları ve yorum sütunlarını
//              hizalı tutar; birebir dönmeyecek satırları bildirir.
//              keeps value columns, hanging lines and comment columns aligned
//              and reports the lines that would not come back exactly.
// ═══════════════════════════════════════════════════════════════════════════

import { parseWithWords } from "./ayristirici.ts";
import type { Word } from "./ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "./belirtec.ts";
import { bicimle, valueColumnGroups } from "./bicimle.ts";
import type { Deger, Dugum, Param } from "./sozdizim.ts";
import { CLOSING_LABEL, canonicalOf, wordFor, writtenForm } from "./vocabulary.ts";
import type { Lang, ProjectWords } from "./vocabulary.ts";

export type TranslateMode = "default" | "plain";

/** Tek satırlık düzenleme; konum verilen kaynağa göre 1 tabanlıdır, uzunluk UTF-16 birimidir. / One edit inside a line, 1-based, against the given source. */
export interface TextEdit { line: number; column: number; length: number; text: string }

export interface Translation {
  /** Dosya ayrıştırılamadıysa hata; o zaman metin değişmez. / The syntax error of an unparsable file; the text is then unchanged. */
  error?: SozDizimHatasi;
  text: string;
  /** Geri çevrilince her bayt aynı mı? / Does every byte come back when translated back? */
  exact: boolean;
  /** Birebir dönmeyecek satırlar (1 tabanlı). / Lines that would not come back exactly (1-based). */
  inexactLines: number[];
  /** Değişen sözcük sayısı. / Number of changed words. */
  changed: number;
  /** Kaynaktan metne giden küçük düzenlemeler, sıralı ve örtüşmez. / Minimal edits from source to text, sorted and disjoint. */
  edits: TextEdit[];
}

/** Metni istenen dile çevirir ve geri dönüşü bellekte sınar. Fırlatmaz. / Translates and checks the way back in memory. Never throws for a broken file. */
export function translateText(source: string, lang: Lang, mode: TranslateMode = "default", project?: ProjectWords): Translation {
  let result: Conversion;
  let back: string;
  try {
    result = convert(source, lang, mode, project);
    if (result.edits.length === 0) return { ...result, exact: true, inexactLines: [] };
    const other = lang === "en" ? "tr" : "en";
    back = convert(result.text, other, mode, project).text;
    // Geri dönüş zaten birebir değilse bütün sütunlar korunur; görünüş kazanır. / When the way back is not exact anyway, every column is kept: the look wins.
    if (back !== source && mode === "default") {
      result = convert(source, lang, mode, project, true);
      back = convert(result.text, other, mode, project, true).text;
    }
  } catch (error) {
    return { error: asSyntaxError(error), text: source, exact: false, inexactLines: [], changed: 0, edits: [] };
  }
  const inexactLines: number[] = [];
  if (back !== source) {
    const returned = back.split("\n");
    source.split("\n").forEach((line, i) => { if (line !== returned[i]) inexactLines.push(i + 1); });
  }
  return { ...result, exact: inexactLines.length === 0, inexactLines };
}

/** Yığını taşıran iç içelik de bir dosya hatasıdır; git süzgeci onunla düşmemelidir. / Nesting that overflows the stack is an error of the file; it must not crash the git filter. */
function asSyntaxError(error: unknown): SozDizimHatasi {
  if (error instanceof SozDizimHatasi) return error;
  if (error instanceof RangeError) return new SozDizimHatasi("Dosyadaki ayraçlar okunamayacak kadar iç içe.", 1, 1, "The brackets of the file are nested too deeply to be read.");
  throw error;
}

/** Düzenlemeleri kaynağa uygular. / Applies the edits to the source. */
export function applyEdits(source: string, edits: readonly TextEdit[]): string {
  const lines = source.split("\n");
  const byLine = new Map<number, TextEdit[]>();
  for (const e of edits) push(byLine, e.line, e);
  for (const [line, list] of byLine) {
    const old = lines[line - 1]!;
    let text = "", at = 0;
    for (const e of list.sort((a, b) => a.column - b.column || a.length - b.length)) {
      text += old.slice(at, e.column - 1) + e.text;
      at = e.column - 1 + e.length;
    }
    lines[line - 1] = text + old.slice(at);
  }
  return lines.join("\n");
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value); else map.set(key, [value]);
}

// ── DÖNÜŞTÜRME / CONVERSION ──────────────────────────────────────────────────

interface Conversion { text: string; changed: number; edits: TextEdit[] }
/** Bir satırın düzenlemesi, 0 tabanlı. / Edit of one line, 0-based. */
interface Edit { col: number; len: number; text: string }

function convert(source: string, lang: Lang, mode: TranslateMode, project?: ProjectWords, everyColumn = false): Conversion {
  // Belirteçleyici NFC metnin sütununu verir; ölçü NFC satırda yapılır, sonda özgün satıra taşınır.
  // The tokenizer counts columns in NFC text; measuring happens there and is mapped back at the end.
  // CRLF satırının `\r`si yerleşime girmez; böylece iki satır sonu aynı sonucu verir.
  // The `\r` of a CRLF line takes no part in the layout, so both line endings give the same result.
  const lines = source.normalize("NFC").split("\n").map(withoutReturn);
  const { program, words } = parseWithWords(belirtecle(source), project);
  const layout = scan(lines);
  const edits: Edit[][] = lines.map(() => []);
  let changed = 0;
  const nextLength = new Map<string, number>();                 // "satır:sütun" → yeni uzunluk / new length

  for (const w of words) {
    const own = w.role === "value" ? project?.get(w.field!)?.toEn.get(w.canonical) : undefined;
    const next = own === undefined ? wordFor(w.canonical, w.role, lang, w.field) : lang === "en" ? own : w.canonical;
    if (next === w.written) continue;
    changed++;
    nextLength.set(`${w.line}:${w.column}`, next.length);
    edits[w.line - 1]!.push({ col: w.column - 1, len: w.written.length, text: next });
  }
  lines.forEach((line, i) => {
    const label = layout.frozen[i] ? undefined : closingLabelEdit(line, lang);
    if (label) { edits[i]!.push(label); changed++; }
  });
  if (mode === "default" && changed > 0) {
    alignValues(program.bildirimler, words, lines, layout, nextLength, edits, everyColumn);
    moveHangingLines(lines, layout, edits);
    alignComments(lines, layout, edits);
  }

  const raw = source.split("\n");
  const result: TextEdit[] = [];
  edits.forEach((list, i) => {
    const line = lines[i]!, stored = withoutReturn(raw[i]!), column = stored === line ? undefined : columnMap(stored);
    // Aynı sütunda önce ekleme, sonra değiştirme gelir. / In one column an insertion comes before a replacement.
    for (const e of list.sort((a, b) => a.col - b.col || a.len - b.len)) {
      if (line.slice(e.col, e.col + e.len) === e.text) continue;
      const from = column ? column(e.col) : e.col, to = column ? column(e.col + e.len) : e.col + e.len;
      result.push({ line: i + 1, column: from + 1, length: to - from, text: e.text });
    }
  });
  return { text: applyEdits(source, result), changed, edits: result };
}

function withoutReturn(line: string): string { return line.endsWith("\r") ? line.slice(0, -1) : line; }

/** NFC sütunundan özgün (ayrık yazılmış) satırın sütununa. / From an NFC column to the column of the original, decomposed line. */
export function columnMap(raw: string): (column: number) => number {
  const map: number[] = [];
  let at = 0;
  // Birleşen im ve Hangul ünlüsü önceki harfe yapışır. / Combining marks and Hangul vowels join the letter before them.
  for (const part of raw.match(/[^][\p{M}\u1160-\u11FF]*/gu) ?? []) {
    for (let i = part.normalize("NFC").length; i > 0; i--) map.push(at);
    at += part.length;
  }
  return (column) => map[column] ?? at;
}

/** Düzenlemelerden sonra eski sütunun yeni yeri. / Where an old column of a line ends up after the edits. */
function newColumn(edits: readonly Edit[], column: number): number {
  let result = column;
  for (const e of edits) if (e.col + e.len <= column) result += e.text.length - e.len;
  return result;
}

// ── KAPANIŞ ETİKETİ / CLOSING LABEL: `} // ── Faz X kapanışı ──` ─────────────

const LABEL_PATTERN: Readonly<Record<Lang, RegExp>> = { tr: labelPattern("tr"), en: labelPattern("en") };

function labelPattern(lang: Lang): RegExp {
  const body = CLOSING_LABEL[lang].replace(/[.*+?^$()|[\]\\/]/gu, "\\$&").replace("{type}", "(?<type>\\p{L}+)").replace("{id}", "(?<id>\\S+)");
  return new RegExp(`^(?<before>\\s*[)}\\]][)}\\],\\s]*)${body}(?<after>\\s*)$`, "u");
}

function closingLabelEdit(line: string, lang: Lang): Edit | undefined {
  const m = LABEL_PATTERN[lang === "en" ? "tr" : "en"].exec(line)?.groups;
  if (!m) return undefined;
  const type = canonicalOf(m.type!, "type");
  const text = CLOSING_LABEL[lang].replace("{type}", type === undefined ? m.type! : wordFor(type, "type", lang)).replace("{id}", m.id!);
  return { col: m.before!.length, len: line.length - m.before!.length - m.after!.length, text };
}

// ── YERLEŞİM / LAYOUT ────────────────────────────────────────────────────────

/** Açık ayraç: satırı, sütunu ve aynı satırdaki ilk içeriği (0 tabanlı). / An open bracket with its first content on the same line. */
interface Bracket { line: number; col: number; content: number | undefined }
interface Layout {
  /** Satır bir metnin, belgenin ya da yorumun içinde mi başlıyor? / Does the line start inside a string, a document or a comment? */
  frozen: boolean[];
  /** Satır başında açık olan en içteki ayraç. / Innermost bracket that is open at the start of the line. */
  open: (Bracket | undefined)[];
  /** Satırdaki `//` yorumunun sütunu. / Column of the `//` comment of the line. */
  comment: (number | undefined)[];
}

function scan(lines: readonly string[]): Layout {
  const frozen: boolean[] = [], open: (Bracket | undefined)[] = [], comment: (number | undefined)[] = [];
  const stack: Bracket[] = [];
  let until = "";                                                // kapanışı beklenen im / the closing sign we wait for
  lines.forEach((line, s) => {
    frozen[s] = until !== "";
    open[s] = stack.at(-1);
    let i = 0;
    while (i < line.length) {
      if (until === '"') {
        if (line[i] === "\\") { i += 2; continue; }
        if (line[i] === '"') until = "";
        i++;
        continue;
      }
      if (until !== "") {
        const end = line.indexOf(until, i);
        if (end < 0) break;
        i = end + until.length;
        until = "";
        continue;
      }
      if (line.startsWith("//", i)) { comment[s] = i; break; }
      if (line.startsWith("/*", i)) { until = "*/"; i += 2; continue; }
      if (line.startsWith("-->|", i)) { until = "|<--"; i += 4; continue; }
      if (line.startsWith('"""', i)) { until = '"""'; i += 3; continue; }
      const c = line[i]!;
      if (c === '"') until = '"';
      else if ("([{".includes(c)) {
        const content = i + 1 + /^ */u.exec(line.slice(i + 1))![0].length;
        stack.push({ line: s, col: i, content: content < line.length ? content : undefined });
      } else if (")]}".includes(c)) stack.pop();
      i++;
    }
  });
  return { frozen, open, comment };
}

/** Metin açık bir ayraçla mı biter? Uzun satırda sondan okunur. / Does the text end with an open bracket? Read from the end, so a long line stays fast. */
function opensBracket(before: string): boolean {
  let i = before.length - 1;
  while (i >= 0 && (before[i] === " " || before[i] === "\t")) i--;
  return before[i] === "(" || before[i] === "{";
}

/**
 * Aynı sütunda başlayan ve satırını ya da ayracını açan alanlar birlikte bir kümedir. Bir düğümün parametreleri ile
 * gövdesi tek listedir: `ne: "…" ) {` satırından sonra gövde aynı sütunda sürebilir.
 * Fields of one list that start in one column form a group. The parameters and the body of a node are one list,
 * because the body may go on in the same column after a line like `what: "…" ) {`.
 */
function fieldGroups(roots: readonly Dugum[], lines: readonly string[]): Param[][] {
  const groups: Param[][] = [];
  const list = (...lists: (readonly Param[])[]): void => {
    const byColumn = new Map<number, Param[]>();
    for (const params of lists) params.forEach((p, i) => {
      const line = lines[p.satir - 1]!, before = line.slice(0, p.sutun - 1);
      if (line[p.sutun - 1] === "-") return;                     // --> KOD
      if (/^\s*$/u.test(before) || (i === 0 && opensBracket(before))) push(byColumn, p.sutun, p);
    });
    groups.push(...byColumn.values());
  };
  const value = (d: Deger): void => {
    if (d.dugum) node(d.dugum);
    d.ogeler?.forEach(value);
    if (d.ciftler) { list(d.ciftler); for (const c of d.ciftler) value(c.deger); }
    if (d.sol) value(d.sol);
    if (d.sag) value(d.sag);
  };
  const node = (n: Dugum): void => {
    list(n.parametreler, n.ozellikler);
    for (const p of [...n.parametreler, ...n.ozellikler]) value(p.deger);
    n.cocuklar.forEach(node);
  };
  roots.forEach(node);
  return groups;
}

function isFormatted(lines: readonly string[], words: readonly Word[]): boolean {
  const text = lines.join("\n").trimEnd();
  return bicimle(text, "\n", words).trimEnd() === text;
}

/** Alanın adı, yeni adı ve değerden önceki boşluğu. / Name, new name and the spaces before the value of a field. */
interface Cell { line: number; opensLine: boolean; name: number; next: number; padColumn: number; pad: number }

/**
 * Değerleri bilerek aynı sütuna yazılmış alanlar çeviriden sonra da aynı sütunda durur; her alanı tek boşlukla
 * yazılmış küme hizalanmaz. Biçimli dosya biçimleyicinin sütun kuralını izler.
 * Fields whose values were put in one column on purpose share one after translation too; a group with one space
 * everywhere is left alone. A formatted file keeps the column rule of the formatter, so it is still formatted after
 * the translation.
 */
function alignValues(roots: readonly Dugum[], words: readonly Word[], lines: readonly string[], layout: Layout, nextLength: ReadonlyMap<string, number>, edits: Edit[][], everyColumn: boolean): void {
  const cell = (p: Param): Cell | undefined => {
    const line = lines[p.satir - 1]!, name = writtenForm(p).length, end = p.sutun - 1 + name;
    const m = /^\s*:( *)/u.exec(line.slice(end));
    if (!m) return undefined;
    const valueColumn = end + m[0].length;
    // Değer bir sonraki satırdaysa ya da sekmeyle ayrıldıysa sütunu yoktur. / A value on the next line or after a tab has no column.
    if (valueColumn >= line.trimEnd().length || line[valueColumn] === "\t" || valueColumn === layout.comment[p.satir - 1]) return undefined;
    return { line: p.satir - 1, opensLine: line.slice(0, p.sutun - 1).trim() === "", name, next: nextLength.get(`${p.satir}:${p.sutun}`) ?? name, padColumn: valueColumn - m[1]!.length, pad: m[1]!.length };
  };
  const column = (c: Cell): number => c.name + c.pad;
  const align = (cells: readonly Cell[]): void => {
    const gap = Math.min(...cells.map((c) => c.pad)), widest = Math.max(...cells.map((c) => c.next));
    for (const c of cells) edits[c.line]!.push({ col: c.padColumn, len: c.pad, text: " ".repeat(widest - c.next + gap) });
  };
  const all = fieldGroups(roots, lines).map((g) => g.map(cell).filter((c) => c !== undefined));
  let groups = all.filter((g) => g.length > 1);

  const cells = new Map(all.flat().filter((c) => c.opensLine).map((c) => [c.line, c]));
  const formatted = valueColumnGroups(lines, layout.frozen).map((g) => g.map(({ row }) => cells.get(row)));
  if (formatted.length > 0 && formatted.every((g) => g.every((c) => c !== undefined)) && isFormatted(lines, words)) {
    for (const g of formatted) align(g as Cell[]);
    const done = new Set(formatted.flat().map((c) => c!.line));
    groups = groups.filter((g) => !g.some((c) => done.has(c.line)));
  }

  for (const g of groups) {
    const byColumn = new Map<number, Cell[]>();
    for (const c of g) push(byColumn, column(c), c);
    // Kümede boşluksuz yazılmış değer varsa tek boşluk da itmedir. / Next to a value without a space, one space is a push too.
    const order = new Map(g.map((c, i) => [c, i])), usual = Math.min(1, ...g.map((c) => c.pad)), pushed = (c: Cell): boolean => c.pad > usual;
    const columns = [...byColumn].map(([at, part]) => ({ at, blocks: neighbours(part, order) }));
    // Yeni sütuna başka bir alan da düşerse geri çeviride ikisi karışır; o zaman yalnız komşular hizalanır.
    // When another field lands on the new column, the way back would join them; then only neighbours are aligned.
    const landsOn = new Map(g.map((c) => [c, c.next + c.pad]));
    for (const { blocks } of columns) for (const block of blocks) if (block.some(pushed)) for (const c of block) landsOn.set(c, width(block));
    for (const { at, blocks } of columns) for (const part of joined(blocks, pushed)) {
      const cells = part.flat(), target = width(cells);
      const together = part.length === 1 || everyColumn || !g.some((c) => column(c) !== at && landsOn.get(c) === target);
      for (const block of together ? [cells] : part) if (block.length > 1 && block.some(pushed)) align(block);
    }
  }
}

/** Değerlerin çeviriden sonraki sütunu. / The column of the values after the translation. */
const width = (cells: readonly Cell[]): number => Math.max(...cells.map((c) => c.next)) + Math.min(...cells.map((c) => c.pad));

/** Bir sütunun yan yana duran parçaları; çok satırlı bir değer ya da başka sütundaki bir alan onları ayırır. / The blocks of a column; a value of many lines or a field in another column separates them. */
function neighbours(part: readonly Cell[], order: ReadonlyMap<Cell, number>): Cell[][] {
  const blocks: Cell[][] = [];
  for (const c of part) {
    const last = blocks.at(-1)?.at(-1);
    if (last && c.line <= last.line + 2 && order.get(c) === order.get(last)! + 1) blocks.at(-1)!.push(c);
    else blocks.push([c]);
  }
  return blocks;
}

/**
 * Birlikte hizalanan parçalar. Adların aynı boyda olması sütun değildir; sütunu fazladan boşluk gösterir. En uzun adı
 * kendi içinde duran parça yalnız kalır; her alanı boşlukla itilmiş parça, uzun adı taşıyan en yakın parçaya aradakilerle katılır.
 * The blocks that are aligned together. Names of equal length are no column; extra spaces show the intent. A block that
 * holds its own longest name stands alone; a block with extra spaces everywhere joins the nearest one that holds it, with those between.
 */
function joined(blocks: readonly Cell[][], pushed: (c: Cell) => boolean): Cell[][][] {
  const all = blocks.map((_, i) => i), holders = all.filter((i) => !blocks[i]!.every(pushed));
  if (holders.length === 0) return [[...blocks]];
  const padded = holders.filter((i) => blocks[i]!.some(pushed)), candidates = padded.length > 0 ? padded : holders;
  const distance = (i: number, j: number): number => blocks[Math.max(i, j)]![0]!.line - blocks[Math.min(i, j)]!.at(-1)!.line;
  const tied = new Set<number>();                                // bir önceki parçaya bağlı / tied to the block before it
  for (const i of all) if (!holders.includes(i)) {
    const near = candidates.reduce((best, j) => (distance(i, j) < distance(i, best) ? j : best));
    for (let k = Math.min(i, near) + 1; k <= Math.max(i, near); k++) tied.add(k);
  }
  const parts: Cell[][][] = [];
  blocks.forEach((b, i) => { if (tied.has(i)) parts.at(-1)!.push(b); else parts.push([b]); });
  return parts;
}

/** Açık ayracın içeriğine ya da kendisine yaslanan satır onunla birlikte kayar. / A line that hangs under a bracket or its content moves with it. */
function moveHangingLines(lines: readonly string[], layout: Layout, edits: Edit[][]): void {
  lines.forEach((line, s) => {
    const b = layout.open[s];
    if (!b || layout.frozen[s] || line.trim() === "") return;
    const indent = /^ */u.exec(line)![0].length;
    const anchor = indent === b.content ? b.content : indent === b.col && /^\s*[)\]}]/u.test(line) ? b.col : undefined;
    if (anchor === undefined) return;
    const delta = newColumn(edits[b.line]!, anchor) - anchor;
    if (delta > 0) edits[s]!.push({ col: 0, len: 0, text: " ".repeat(delta) });
    else if (delta < 0) edits[s]!.push({ col: 0, len: Math.min(indent, -delta), text: "" });
  });
}

/** Alt alta aynı sütunda duran satır sonu yorumları aynı sütunda kalır. / Trailing comments that share a column keep sharing one. */
function alignComments(lines: readonly string[], layout: Layout, edits: Edit[][]): void {
  const alone = (s: number): boolean => lines[s]!.slice(0, layout.comment[s]).trim() === "";
  const tabbed = (s: number): boolean => { const before = lines[s]!.slice(0, layout.comment[s]); return before.slice(before.trimEnd().length).includes("\t"); };
  for (let i = 0; i < lines.length;) {
    const column = layout.comment[i];
    if (column === undefined || alone(i) || lines[i]![column - 1] !== " " || tabbed(i)) { i++; continue; }
    let j = i + 1;
    // Sekmeyle yanaştırılan yorum taşınmaz; sekme boşluğa dönmez. / A comment placed with tabs is left alone; a tab never becomes spaces.
    while (j < lines.length && layout.comment[j] === column && !tabbed(j)) j++;
    const rows = [];
    for (let s = i; s < j; s++) {
      const end = lines[s]!.slice(0, column).trimEnd().length;
      rows.push({ s, end, next: end === 0 ? 0 : newColumn(edits[s]!, end), alone: alone(s) });
    }
    i = j;
    const real = rows.filter((r) => !r.alone);
    if (real.length < 2) continue;
    const target = Math.max(...real.map((r) => r.next)) + Math.min(...real.map((r) => column - r.end));
    for (const r of rows) {
      if (r.alone) edits[r.s] = [];                              // girintiyi yorum sütunu belirler / the comment column decides the indent
      edits[r.s]!.push({ col: r.end, len: column - r.end, text: " ".repeat(target - r.next) });
    }
  }
}
