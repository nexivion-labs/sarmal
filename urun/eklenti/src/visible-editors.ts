// visible-editors.ts — boyacıların ortak editör listesi / the editors every painter works on
//
//   Boyacılar eskiden yalnız ETKİN editörü boyuyordu: yan yana açılan ikinci dosya, içine tıklanana kadar çizgisiz,
//   kapsülsüz ve girinti boyasız duruyordu. Artık ekranda görünen her .sar editörü göründüğü anda boyanır.
//   The painters used to paint the ACTIVE editor only: a second file opened side by side had no lines, capsules or
//   indent tint until it was clicked. Every visible .sar editor is now painted as soon as it appears.
import * as vscode from "vscode";

/** Görünen .sar editörleri, etkin olan sonda; `doc` verilirse yalnız onu gösterenler. / Visible .sar editors, the active one last. */
export function sarmalEditors(doc?: vscode.TextDocument): vscode.TextEditor[] {
  const active = vscode.window.activeTextEditor;
  const all = [...(vscode.window.visibleTextEditors ?? []).filter((e) => e !== active), ...(active ? [active] : [])];
  return all.filter((e) => e.document.languageId === "sarmal" && (!doc || e.document === doc));
}
