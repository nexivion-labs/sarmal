// ═══════════════════════════════════════════════════════════════════════════
// language-on-save.ts — kaydetme, yazma ve başka programlar / saving, typing and other programs
//
//   Öteki dilde yazılan sözcük geçerlidir ve hemen renklenir; kaydedince dosyanın
//   diline döner. Başka bir program ekrandaki temiz bir dosyayı değiştirirse dosya
//   beş sessiz saniyeden sonra bir kez çevrilir; ekranda olmayan dosya bekler.
//   A word of the other language is valid and coloured at once; a save brings it to the
//   language of the file. When another program changes a clean file on the screen it is
//   translated once, after five quiet seconds. Files not on the screen wait.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { readFileSync } from "node:fs";
import { okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { bicimAskisi } from "./bicimlendir.ts";
import { documentLanguage } from "./document-language.ts";
import { gitIsBusy, Originals } from "./language-project.ts";
import { applyToDocument, isSarmalFile, saveUnformatted, type LanguageSwitch } from "./language-switch.ts";
import { decode, planUnification, translationIsRunning } from "./project-translation.ts";

export const QUIET_MS = 5_000;

export function languageOnSave(languages: LanguageSwitch, storage: string): vscode.Disposable {
  /** Kaydetmenin götüreceği dil: projenin izlediği dil, yoksa dosyanın kendi dili. / The language a save goes to: the one the project follows, otherwise the file's own. */
  const target = (doc: vscode.TextDocument, onlyFollowed: boolean): Lang | undefined => {
    const path = doc.uri.fsPath, decision = okunmazMuhurlu(path) ? undefined : languages.decisionFor(path);
    if (!decision || gitIsBusy(decision.project.git)) return undefined;
    return decision.language ?? (onlyFollowed ? undefined : documentLanguage(doc));
  };

  const willSave = vscode.workspace.onWillSaveTextDocument((event) => {
    const doc = event.document;
    // Eklentinin kendi yazımı tek alan ekler; yanında başka satır değişmez. / A write of the extension adds one field and changes no other line.
    if (!isSarmalFile(doc) || bicimAskisi.askidaMi(doc.uri.fsPath)) return;
    const language = target(doc, false), plan = language && planUnification(doc.getText(), language);
    if (!plan || plan.kind !== "write") return;
    unified.add(doc.uri.fsPath);
    event.waitUntil(Promise.resolve(plan.edits.map((e) =>
      vscode.TextEdit.replace(new vscode.Range(e.line - 1, e.column - 1, e.line - 1, e.column - 1 + e.length), e.text))));
  });

  /** Sözcükleri bu kaydetmede çevrilen dosyalar. / Files whose words this save translates. */
  const unified = new Set<string>();
  const measureAgain = (path: string): void => { void languages.measureAgain(path).catch(() => undefined); };   // git sonraki işleminde kendisi ölçer / git measures by itself at its next command
  const didSave = vscode.workspace.onDidSaveTextDocument((doc) => { if (unified.delete(doc.uri.fsPath)) measureAgain(doc.uri.fsPath); });

  // ── BAŞKA PROGRAMLAR / OTHER PROGRAMS ──────────────────────────────────────

  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const visible = (doc: vscode.TextDocument): boolean => vscode.window.visibleTextEditors.some((e) => e.document === doc);

  const translateQuietFile = async (doc: vscode.TextDocument): Promise<void> => {
    if (!isSarmalFile(doc) || doc.isDirty || !visible(doc)) return;
    if (translationIsRunning()) { wait(doc); return; }
    const language = target(doc, true), text = doc.getText(), plan = language && planUnification(text, language);
    if (!plan || plan.kind !== "write") return;
    const path = doc.uri.fsPath, bytes = readFileSync(path), disk = decode(bytes);
    if (disk?.text !== text) return;                             // editör henüz yenilenmedi; yenilenince olay gelir / the editor has not reloaded yet; an event will come
    // Karışık dosyanın geri çevirisi birebir değildir; özgün hâli saklanır. / A mixed file does not come back exactly, so the original is kept.
    if (!plan.exact) new Originals(storage, languages.decisionFor(path)!.project).keep(path, bytes, Buffer.from(disk.mark + plan.text));
    if (await applyToDocument(doc, plan.edits)) { await saveUnformatted(doc); measureAgain(path); }
  };
  const wait = (doc: vscode.TextDocument): void => {
    if (!isSarmalFile(doc) || doc.isDirty || !visible(doc)) return;
    const key = doc.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      // Dosya bu arada silinmiş olabilir; o zaman yapılacak iş yoktur. / The file may be gone by now; then there is nothing to do.
      void translateQuietFile(doc).catch(() => undefined);
    }, QUIET_MS));
  };

  return vscode.Disposable.from(
    willSave, didSave,
    vscode.workspace.onDidChangeTextDocument((e) => { if (e.contentChanges.length > 0) wait(e.document); }),
    vscode.window.onDidChangeVisibleTextEditors((editors) => { for (const e of editors) wait(e.document); }),
    { dispose: () => { for (const t of timers.values()) clearTimeout(t); timers.clear(); } },
  );
}
