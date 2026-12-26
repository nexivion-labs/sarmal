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
import { bicimAskisi } from "./bicimlendir.ts";
import { documentLanguage } from "./document-language.ts";
import { Originals } from "./language-project.ts";
import { applyToDocument, isSarmalFile, saveUnformatted, type LanguageSwitch } from "./language-switch.ts";
import { blockedBy, decode, planUnification, translationIsRunning, type TextPlan } from "./project-translation.ts";

export const QUIET_MS = 5_000;

export function languageOnSave(languages: LanguageSwitch, storage: string): vscode.Disposable {
  /** Belgeyi tek dile getiren düzenlemeler; `onlyFollowed` yalnız dili izleyen ya da çevrilmiş projeye bakar. / The edits that bring a document to one language; `onlyFollowed` looks only at a project that follows the language or is translated. */
  const planFor = async (doc: vscode.TextDocument, onlyFollowed: boolean): Promise<Extract<TextPlan, { kind: "write" }> | undefined> => {
    const text = doc.getText(), language = await languages.languageFor(doc.uri.fsPath, documentLanguage(doc), onlyFollowed), plan = language && planUnification(text, language);
    return plan && plan.kind === "write" ? plan : undefined;
  };

  const willSave = vscode.workspace.onWillSaveTextDocument((event) => {
    const doc = event.document;
    // Eklentinin kendi yazımı tek alan ekler; yanında başka satır değişmez. / A write of the extension adds one field and changes no other line.
    if (!isSarmalFile(doc) || bicimAskisi.askidaMi(doc.uri.fsPath)) return;
    event.waitUntil(planFor(doc, false).then((plan) => {
      if (!plan) return [];
      unified.add(doc.uri.fsPath);
      return plan.edits.map((e) => vscode.TextEdit.replace(new vscode.Range(e.line - 1, e.column - 1, e.line - 1, e.column - 1 + e.length), e.text));
    }));
  });

  /** Sözcükleri bu kaydetmede çevrilen dosyalar. / Files whose words this save translates. */
  const unified = new Set<string>();
  const didSave = vscode.workspace.onDidSaveTextDocument((doc) => { if (unified.delete(doc.uri.fsPath)) void languages.measureAgain(doc.uri.fsPath); });

  // ── BAŞKA PROGRAMLAR / OTHER PROGRAMS ──────────────────────────────────────

  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const visible = (doc: vscode.TextDocument): boolean => vscode.window.visibleTextEditors.some((e) => e.document === doc);

  const translateQuietFile = async (doc: vscode.TextDocument): Promise<void> => {
    if (!isSarmalFile(doc) || doc.isDirty || !visible(doc)) return;
    if (translationIsRunning()) { wait(doc); return; }
    const path = doc.uri.fsPath, text = doc.getText(), plan = await planFor(doc, true);
    // Salt okunur ya da ikinci adı olan dosya sessizce yazılmaz. / A read-only file or one with a second name is not written in silence.
    if (!plan || doc.isDirty || blockedBy(path)) return;
    const bytes = readFileSync(path), disk = decode(bytes);
    if (disk?.text !== text || doc.getText() !== text) return;   // editör henüz yenilenmedi; yenilenince olay gelir / the editor has not reloaded yet; an event will come
    // Karışık dosyanın geri çevirisi birebir değildir; özgün hâli saklanır. / A mixed file does not come back exactly, so the original is kept.
    if (!plan.exact) new Originals(storage, languages.decisionFor(path)!.project).keep(path, bytes, Buffer.from(disk.mark + plan.text));
    if (await applyToDocument(doc, plan.edits)) { await saveUnformatted(doc); await languages.measureAgain(path); }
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
