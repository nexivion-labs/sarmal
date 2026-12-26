// editor-simulation.ts — düzenlenebilen sahte editör / a fake editor whose documents really change
//
//   Kabuk sahtesi yalnız kaydeder; burada düzenleme belgeyi değiştirir, kaydetme dosyaya yazar ve geri alma eski metni
//   getirir. Kaydetme VS Code'daki gibi önce `onWillSaveTextDocument` dinleyicilerini bekler.
//   The shell fake only records. Here an edit changes the document, a save writes the file, and undo brings the old text
//   back. Like in VS Code, a save first waits for the `onWillSaveTextDocument` listeners.
import { readFileSync, writeFileSync } from "node:fs";
import { EventEmitter, Position, SahteBelge, SahteEditor, Selection, kabuk, window, workspace, type Range, type TextEdit, type WorkspaceEdit } from "./vscode-sahtesi.ts";

type Piece = { range: Range; newText: string };

function applied(text: string, pieces: readonly Piece[]): string {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  const at = (p: { line: number; character: number }): number => starts[p.line]! + p.character;
  const sorted = pieces.map((p) => ({ from: at(p.range.start), to: at(p.range.end), text: p.newText })).sort((a, b) => a.from - b.from);
  let out = "", end = 0;
  for (const p of sorted) {
    if (p.from < end) throw new Error("overlapping edits");
    out += text.slice(end, p.from) + p.text;
    end = p.to;
  }
  return out + text.slice(end);
}

let versions = 100;

export class LiveDocument extends SahteBelge {
  // Sürüm hiç yinelenmez; ortak ağaç önbelleği sürüme bakar. / Never repeats, because the shared tree cache looks at it.
  override version = ++versions;
  readonly undoStack: { text: string; dirty: boolean }[] = [];
  saves = 0;
  /** Kaydetme reddedilsin mi? / Refuse the next saves? */
  refuseSave = false;

  change(pieces: readonly Piece[]): void {
    this.undoStack.push({ text: this.metin, dirty: this.isDirty });
    this.metin = applied(this.metin, pieces);
    this.version = ++versions;
    this.isDirty = true;
    changed.fire({ document: this, contentChanges: pieces });
  }
  /** Bir adım geri alır; diskteki metne dönmek belgeyi temiz yapmaz. / One undo step. */
  undo(): void {
    const last = this.undoStack.pop();
    if (!last) return;
    this.metin = last.text;
    this.version = ++versions;
    this.isDirty = true;
    changed.fire({ document: this, contentChanges: [{}] });
  }
  /** Başka bir program dosyayı yazdı; temiz belge diskten yenilenir. / Another program wrote the file; a clean document reloads. */
  reload(): void {
    this.metin = readFileSync(this.uri.fsPath, "utf8");
    this.version = ++versions;
    changed.fire({ document: this, contentChanges: [{}] });
  }
  override async save(reason = 1): Promise<boolean> {
    if (this.refuseSave) return false;
    const waits: Promise<TextEdit[] | undefined>[] = [];
    willSave.fire({ document: this, reason, waitUntil: (p: Promise<TextEdit[]>) => { waits.push(p); } });
    for (const edits of await Promise.all(waits)) {
      if (edits?.length) { this.undoStack.push({ text: this.metin, dirty: true }); this.metin = applied(this.metin, edits); this.version = ++versions; }
    }
    if (this.uri.scheme === "file" && this.uri.fsPath.startsWith("/")) { try { writeFileSync(this.uri.fsPath, this.metin); } catch { /* bellekte yaşayan belge / memory only */ } }
    this.isDirty = false;
    this.saves++;
    saved.fire(this);
    return true;
  }
}

export const changed = new EventEmitter<unknown>();
export const saved = new EventEmitter<unknown>();
export const willSave = new EventEmitter<unknown>();
export const visibleChanged = new EventEmitter<unknown>();
export const configurationChanged = new EventEmitter<unknown>();
/** Düzenleme reddedilsin mi? / Refuse the edits? */
export const refuse = { edits: false };

const target = workspace as unknown as Record<string, unknown>;
target["onDidChangeTextDocument"] = changed.event;
target["onDidSaveTextDocument"] = saved.event;
target["onWillSaveTextDocument"] = willSave.event;
target["onDidChangeConfiguration"] = configurationChanged.event;
target["applyEdit"] = async (edit: WorkspaceEdit): Promise<boolean> => {
  if (refuse.edits) return false;
  const byFile = new Map<string, Piece[]>();
  for (const p of edit.parcalar) {
    const range = (p.tur === "ekle" ? { start: p.konum, end: p.konum } : p.konum) as Range;
    byFile.set(p.dosya, [...(byFile.get(p.dosya) ?? []), { range, newText: p.metin }]);
  }
  for (const [file, pieces] of byFile) {
    const doc = kabuk.belgeler.get(file) as LiveDocument;
    doc.change(pieces);
    // Gerçek VS Code imleci son düzenlemenin sonuna götürür (1.151.1'de ölçüldü). / The real VS Code moves the cursor to the end of the last edit (measured in 1.151.1).
    const last = [...pieces].sort((a, b) => a.range.start.line - b.range.start.line || a.range.start.character - b.range.start.character).at(-1)!;
    const end = new Position(last.range.start.line, last.range.start.character + last.newText.length);
    for (const e of window.visibleTextEditors as SahteEditor[]) if (e.document === doc) e.selection = new Selection(end, end);
  }
  return true;
};
(window as unknown as Record<string, unknown>)["onDidChangeVisibleTextEditors"] = visibleChanged.event;

/** Belgeyi açar; `show` onu ekrana da koyar. / Opens a document; `show` also puts it on the screen. */
export function openDocument(path: string, options: { text?: string; dirty?: boolean; show?: boolean } = {}): LiveDocument {
  const doc = new LiveDocument(path, options.text ?? readFileSync(path, "utf8"));
  doc.isDirty = options.dirty ?? false;
  kabuk.belgeler.set(path, doc);
  workspace.textDocuments.push(doc);
  if (options.show) showDocument(doc);
  return doc;
}
export function showDocument(doc: LiveDocument): SahteEditor {
  const editor = new SahteEditor(doc);
  window.visibleTextEditors = [editor];
  kabuk.etkinEditor = editor;
  visibleChanged.fire(window.visibleTextEditors);
  return editor;
}
export function closeEditors(): void {
  window.visibleTextEditors = [];
  kabuk.etkinEditor = undefined;
  workspace.textDocuments.length = 0;
  kabuk.belgeler.clear();
}
