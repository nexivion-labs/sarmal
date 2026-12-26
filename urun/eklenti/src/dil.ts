// ═══════════════════════════════════════════════════════════════════════════
// dil.ts — VS Code yüzeyleri için TEK etkin dil kapısı
//
//   `sarmal.dil = otomatik` iken yalnız VS Code'un görüntü dili okunur.
//   Açık `tr`/`en` seçimi bu değeri ezer. Başka bir ortam, işletim sistemi,
//   dosya ya da süreç dili okunmaz. Dosyaların dilini language-switch.ts yönetir.
//   Automatic follows only the display language of VS Code; an explicit choice wins.
//   The language of the files is the job of language-switch.ts.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import DIL_SOZLUGU from "../../../oz/ceviri/dil-sozlugu.json";
import {
  dilSozlugunuBagla,
  type CiktiDili,
  type DilSozlugu,
} from "../../cekirdek/src/cevir.ts";
import { languageFile, type Environment } from "../../cekirdek/src/reader-language.ts";
import { writeFileAtomic } from "./language-project.ts";

// Paketleyici JSON'u eklenti gövdesine alır; kurulu VSIX depo dışına çıkıp dosya aramaz.
dilSozlugunuBagla(DIL_SOZLUGU as unknown as DilSozlugu);

export type DilAyari = "otomatik" | CiktiDili;

/** Ayar anahtarı da etkin dil okumasıyla aynı kapıda yaşar. */
export function dilAyariDegistiMi(olay: vscode.ConfigurationChangeEvent): boolean {
  return olay.affectsConfiguration("sarmal.dil");
}

/** Eklentinin bütün okuma yüzeylerinin kullandığı tek etkin dil çözümleyicisi. */
export function etkinDil(): CiktiDili {
  const ayar = vscode.workspace
    .getConfiguration("sarmal")
    .get<DilAyari>("dil", "otomatik");
  if (ayar === "tr" || ayar === "en") return ayar;
  return vscode.env.language.toLocaleLowerCase().startsWith("tr") ? "tr" : "en";
}

const STORED = "sarmal.language.stored";

/**
 * Sabitlenen dili motorun da okuduğu dosyaya yazar; otomatikte yalnız bu eklentinin yazdığı seçimi kaldırır. Yalnız kullanıcı
 * ayarı sayılır: tek bir çalışma alanının seçimi öteki projelere sızmaz.
 * Writes a forced language to the file the engine reads too; for automatic it only takes back a choice this extension wrote.
 * Only the user setting counts: the choice of one workspace must not leak into other projects.
 */
export async function storeLanguageForEngine(state: vscode.Memento, environment: Environment = process.env): Promise<void> {
  const file = languageFile(environment), choice = vscode.workspace.getConfiguration("sarmal").inspect<DilAyari>("dil")?.globalValue;
  const forced = choice === "tr" || choice === "en" ? choice : undefined;
  if (file === undefined || (!forced && !state.get<boolean>(STORED))) return;
  const text = `${JSON.stringify({ language: forced ?? "auto" })}\n`;
  try {
    let old: string | undefined;
    try { old = readFileSync(file, "utf8"); } catch { /* henüz yok / not there yet */ }
    if (old !== text) { mkdirSync(dirname(file), { recursive: true }); writeFileAtomic(file, Buffer.from(text)); }
    await state.update(STORED, forced !== undefined);
  } catch { /* ev klasörü yazılamıyor; motor VS Code'un dilini izler / the home folder cannot be written; the engine follows VS Code */ }
}
