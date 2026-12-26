// ═══════════════════════════════════════════════════════════════════════════
// document-language.ts — açık belgenin dili / the language of an open document
//
//   Dosyaya yazan her düğme (onay, geribildirim, hatırlatıcı) sözcüğünü buradan
//   sorduğu dilde yazar: önce dosyanın kendi dili, dosya söylemiyorsa projenin dili.
//   Every button that writes into a file asks here: first the language of the file,
//   and when the file does not tell, the language of its project.
// ═══════════════════════════════════════════════════════════════════════════

import type * as vscode from "vscode";
import { dirname } from "node:path";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { projectLanguage } from "../../cekirdek/src/project-language.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { programAl } from "./onbellek.ts";

export function documentLanguage(doc: vscode.TextDocument): Lang {
  const program = programAl(doc);
  // Kırık dosyada hatadan önceki oylar geçerlidir. / In a broken file the votes before the error count.
  const own = program ? program.language : findSourceLanguage(doc.getText());
  return own ?? (doc.uri.scheme === "file" ? projectLanguage(dirname(doc.uri.fsPath)) : "tr");
}
