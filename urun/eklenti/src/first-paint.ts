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

/** Renk istemeyen bir editör (renklendirme kapalı) turu bundan uzun tutamaz. / Longest wait when no request comes. */
export const FIRST_PAINT_LIMIT_MS = 1500;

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
export function firstPaint(limit = FIRST_PAINT_LIMIT_MS): Promise<void> {
  const done = (): boolean => sarmalEditors().every((e) => served.has(e.document));
  const rest = (): number => Math.max(0, lastAnswer + ANSWER_LEAVES_MS - Date.now());
  if (done()) return rest() ? new Promise((resolve) => { setTimeout(resolve, rest()); }) : Promise.resolve();
  return new Promise((resolve) => {
    const finish = (): void => { clearTimeout(timer); waiting.delete(check); resolve(); };
    // Cevap önce VS Code'a gitsin: eklenti süreci iletilerini kısa bir gecikmeyle yazar, hemen başlayan tur onları tutardı.
    // Let the answer leave first: the extension host writes its messages with a short delay, and a round that starts
    // at once would hold them back.
    const check = (): void => { if (done()) { waiting.delete(check); setTimeout(finish, rest()); } };
    const timer = setTimeout(() => {
      // İstek hiç gelmedi: bu belge bir daha beklenmez. / No request came: do not wait for this document again.
      for (const e of sarmalEditors()) if (!served.has(e.document)) served.set(e.document, false);
      finish();
    }, limit);
    waiting.add(check);
  });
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
  const seen = editor.visibleRanges ?? [];
  if (editor.document.lineCount < BIG_FILE_LINES || !seen.length) { paint(editor); return; }
  const from = Math.min(...seen.map((r) => r.start.line)), to = Math.max(...seen.map((r) => r.end.line));
  const margin = Math.max(to - from + 1, 50);
  paint(editor, { from: from - margin, to: to + margin });
  setTimeout(() => void firstPaint().then(() => { if (sarmalEditors().includes(editor)) paint(editor); }), 0);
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
