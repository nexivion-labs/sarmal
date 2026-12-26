// first-paint.ts — denetim turu ilk boyayı beklesin / the audit round waits for the first colours
//
//   Ölçülen kusur (2026-12-26, HTR-PLAN-DOSYASINDA-BAGLILIK-CIZGISI-VE-GEC-BOYAMA): VS Code renkleri dosya açıldıktan
//   kısa süre sonra ister; denetim turu ise aynı iş parçacığında saniyelerce bölünmeden koşar. İstek turun arkasında
//   kalınca renkler 4-5 saniye geç geliyordu. Üstelik VS Code yavaş cevap alınca sonraki istekleri de 2 saniyeye kadar
//   geciktirir. Tur artık görünen dosyaların ilk rengini bekler, ama bekleyişin sınırı vardır.
//   Measured fault: VS Code asks for the colours shortly after a file opens, while the audit round blocks the same
//   thread for seconds. When the request fell behind the round, colours came 4 to 5 seconds late, and VS Code then
//   delays later requests as well. The round now waits for the first colours of the visible files, up to a limit.
import * as vscode from "vscode";
import { sarmalEditors } from "./visible-editors.ts";

/** Renk istemeyen bir editör (renklendirme kapalı) turu bundan uzun tutamaz. Yalnız sürecin boş olduğu süre sayılır: yüklü
 *  makinede sınır, renk isteği daha işlenmeden doluyor ve tur yine öne geçiyordu.
 *  Longest wait when no request comes. Only the time in which the process is free counts: on a busy machine the limit ran
 *  out before the waiting colour request was even read, and the round went first again. */
export const FIRST_PAINT_LIMIT_MS = 1500;
const STEP_MS = 50;

const ANSWER_LEAVES_MS = 50;

const served = new WeakMap<vscode.TextDocument, boolean>();
const waiting = new Set<() => void>();
let lastAnswer = 0;

/** Renk sağlayıcı bu belgeye cevap verdi. / The colour provider answered for this document. */
export function colorsServed(doc: vscode.TextDocument, withColors: boolean): void {
  served.set(doc, withColors || served.get(doc) === true);
  lastAnswer = Date.now();
  for (const check of [...waiting]) check();
}

/** Bu belge daha önce renk aldı mı? / Has this document had colours before? */
export const hasColors = (doc: vscode.TextDocument): boolean => served.get(doc) === true;

/** Görünen her .sar dosyası renk cevabını alınca ya da sınır dolunca döner. / Resolves when every visible .sar file is served. */
function colorsDone(limit: number): Promise<void> {
  const done = (): boolean => sarmalEditors().every((e) => served.has(e.document));
  const rest = (): number => Math.max(0, lastAnswer + ANSWER_LEAVES_MS - Date.now());
  if (done()) return rest() ? new Promise((resolve) => { setTimeout(resolve, rest()); }) : Promise.resolve();
  return new Promise((resolve) => {
    const finish = (): void => { clearInterval(timer); waiting.delete(check); resolve(); };
    // Cevap önce VS Code'a gitsin: eklenti süreci iletilerini kısa bir gecikmeyle yazar, hemen başlayan tur onları tutardı.
    // Let the answer leave first: the extension host writes its messages with a short delay, and a round that starts
    // at once would hold them back.
    const check = (): void => { if (done()) { waiting.delete(check); setTimeout(finish, rest()); } };
    // Tıkanan süreçte ara başına bir vuruş gelir. / A blocked process gets one beat per block, however long it was.
    let free = 0;
    const timer = setInterval(() => {
      if ((free += STEP_MS) < limit) return;
      // İstek hiç gelmedi: bu belge bir daha beklenmez. / No request came: do not wait for this document again.
      for (const e of sarmalEditors()) if (!served.has(e.document)) served.set(e.document, false);
      finish();
    }, STEP_MS);
    waiting.add(check);
  });
}

// ── Renklerden hemen sonra / right after the colours ─────────────────────────
//   Dosyanın kalanını boyayan işler sıraya girer ve tek tek koşar; aralarındaki kısa pay, biten işin ekrana gitmesini
//   sağlar. Denetim turu bu sıranın bitmesini de bekler: hemen başladığında hazır süsler saniyelerce süreçte kalıyordu.
//   The jobs that paint the rest of a file queue up and run one by one; the short pause between them lets the finished
//   one reach the screen. The audit round waits for this queue too: when it started at once, decorations that were ready
//   stayed in the process for seconds.
const queue: Array<() => void> = [];
let running: Promise<void> | undefined;
const pause = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

export function afterColors(job: () => void): void {
  queue.push(job);
  running ??= (async () => {
    try {
      await pause(0);
      await colorsDone(FIRST_PAINT_LIMIT_MS);
      for (let next = queue.shift(); next; next = queue.shift()) {
        try { next(); } catch (e) { console.error(e); }   // bir boyacının hatası ötekileri durdurmaz / one painter must not stop the others
        await pause(ANSWER_LEAVES_MS);
      }
    } finally { running = undefined; }
  })();
}

/** Görünen dosyalar renklerini ve bütün süslerini alınca döner. / Resolves when the visible files have colours and decorations. */
export async function firstPaint(limit = FIRST_PAINT_LIMIT_MS): Promise<void> {
  await colorsDone(limit);
  while (running) await running;
}

// ── Önce ekrandaki satırlar / the rows on screen first ──────────────────────
//   Binlerce satırlık bir planda bütün dekorların kurulması ve VS Code'a işlenmesi iki saniyeyi buluyordu. Büyük dosyada
//   önce yalnız ekrandaki satırlar ve çevresi boyanır; dosyanın kalanı, ilk renk geldikten sonra boyanır.
//   In a plan with thousands of lines, building all decorations and handing them to VS Code took about two seconds. In a
//   big file only the rows on screen and around it are painted first; the rest follows after the first colours.

/** Boyanacak satırlar, iki uç dahil. / Rows to paint, both ends included. */
export interface Rows { readonly from: number; readonly to: number }
export type Painter = (editor: vscode.TextEditor, rows?: Rows) => void;
/** Bundan kısa dosya tek seferde boyanır. / A shorter file is painted in one go. */
export const BIG_FILE_LINES = 1500;

export const isIn = (row: number, rows: Rows | undefined): boolean => !rows || (row >= rows.from && row <= rows.to);

export function paintScreenFirst(editor: vscode.TextEditor, paint: Painter): void {
  const screen = (): Rows | undefined => {
    const seen = editor.visibleRanges ?? [];
    if (editor.document.lineCount < BIG_FILE_LINES || !seen.length) return undefined;
    const from = Math.min(...seen.map((r) => r.start.line)), to = Math.max(...seen.map((r) => r.end.line));
    const margin = Math.max(to - from + 1, 50);
    return { from: from - margin, to: to + margin };
  };
  const rows = screen();
  paint(editor, rows);
  if (!rows) return;
  // Dosyanın kalanı boyanmadan kaydırılırsa yeni satırlar hemen boyanır. / Rows that come on screen before the rest is painted are painted at once.
  const scroll = vscode.window.onDidChangeTextEditorVisibleRanges((e) => { if (e.textEditor === editor) paint(editor, screen()); });
  afterColors(() => {
    scroll.dispose();
    if (sarmalEditors().includes(editor)) { paint(editor); pinnedLinesStale(); }
  });
}

/** Yeni görünen her editörü bir kez boyatır; aynı metni ikinci kez boyatmaz. / Paints each editor once per text when it appears. */
export function onSarmalEditors(paint: Painter): vscode.Disposable {
  const painted = new WeakMap<vscode.TextEditor, string>();
  const stamp = (e: vscode.TextEditor): string => `${e.document.uri.toString()}@${e.document.version}`;
  const run = (): void => {
    for (const e of sarmalEditors()) {
      if (painted.get(e) === stamp(e)) continue;
      painted.set(e, stamp(e));
      paintScreenFirst(e, paint);
    }
  };
  run();
  return vscode.Disposable.from(vscode.window.onDidChangeVisibleTextEditors(run), vscode.window.onDidChangeActiveTextEditor(run));
}

// ── Sabit üst satırlar / the pinned top lines ───────────────────────────────
//   VS Code editörün tepesine sabitlediği satırları (Faz, Blok) yalnız renkler değişince yeniden çizer, süs değişince
//   çizmez. Dosya bir anda değişince (dil değişimi, git) bu satırlar renkten sonra gelen kapsül ve simgeden yoksun kalıyordu.
//   Süsler yerine oturunca renkler bir kez daha istenir; aynı metnin cevabı hazırdır.
//   VS Code redraws the lines it pins to the top of the editor (Phase, Block) only when colours change, not when
//   decorations do. After a sudden change of the whole file (language switch, git) they stayed without the capsules and
//   icons that come after the colours. Once the decorations are in place the colours are asked for once more; the answer
//   for the same text is ready.

/** Yazma durduktan sonra bütün boyacıların bitirdiği süre. / By then every painter is done after the last key. */
export const PAINTERS_DONE_MS = 600;

const pinnedListeners = new Set<() => void>();
let pinnedTimer: ReturnType<typeof setTimeout> | undefined;

export function onPinnedLinesStale(run: () => void): void { pinnedListeners.add(run); }

export function pinnedLinesStale(delay = PAINTERS_DONE_MS): void {
  const pinned = sarmalEditors().some((e) => (e.visibleRanges?.[0]?.start.line ?? 0) > 0
    && vscode.workspace.getConfiguration("editor", e.document).get<boolean>("stickyScroll.enabled") !== false);
  if (!pinned) return;
  clearTimeout(pinnedTimer);
  pinnedTimer = setTimeout(() => { for (const run of pinnedListeners) run(); }, delay);
}
