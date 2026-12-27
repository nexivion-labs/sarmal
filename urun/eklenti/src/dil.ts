// ═══════════════════════════════════════════════════════════════════════════
// dil.ts — VS Code yüzeyleri için TEK etkin dil kapısı
//
//   `sarmal.language = auto` iken yalnız VS Code'un görüntü dili okunur.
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
import { readSetting, readUserSetting, settingChanged } from "./settings.ts";

// Paketleyici JSON'u eklenti gövdesine alır; kurulu VSIX depo dışına çıkıp dosya aramaz.
dilSozlugunuBagla(DIL_SOZLUGU as unknown as DilSozlugu);

export type DilAyari = "otomatik" | CiktiDili;

/** Ayar anahtarı da etkin dil okumasıyla aynı kapıda yaşar. */
export function dilAyariDegistiMi(olay: vscode.ConfigurationChangeEvent): boolean {
  return settingChanged(olay, "language");
}

/** Eklentinin bütün okuma yüzeylerinin kullandığı tek etkin dil çözümleyicisi. */
export function etkinDil(): CiktiDili {
  const ayar = readSetting("language");
  if (ayar === "tr" || ayar === "en") return ayar;
  return displayLanguage();
}

/** VS Code'un görüntü dili: Türkçeyse Türkçe, başka her dilde İngilizce. / The display language of VS Code: Turkish, or English for every other one. */
const displayLanguage = (): CiktiDili => vscode.env.language.toLowerCase().startsWith("tr") ? "tr" : "en";

/** Dosyanın bu eklentiden geldiğini söyler; elle yazılmış bir seçim bu imi taşımaz. / Says that the file comes from this extension; a choice written by hand does not carry it. */
const WRITER = "vscode";

/**
 * Eklentinin kullandığı dili motorun da okuduğu dosyaya yazar; ayar otomatikse bu, VS Code'un dilidir. Böylece komut satırı ve yapay zekâ
 * aracı projesiz bir klasörde de aynı dille konuşur. Otomatik ayar elle yazılmış bir seçimi ezmez. Yalnız kullanıcı ayarı
 * sayılır: tek bir çalışma alanının seçimi öteki projelere sızmaz.
 * Writes the language this extension uses to the file the engine reads too; with the automatic setting that is the language of
 * VS Code. The command line and an AI tool then speak it as well, also in a folder without a project. The automatic setting
 * never replaces a choice written by hand. Only the user setting counts: the choice of one workspace must not leak into others.
 */
export function storeLanguageForEngine(environment: Environment = process.env): void {
  const file = languageFile(environment), choice = readUserSetting("language").user;
  if (file === undefined) return;
  const forced = choice === "tr" || choice === "en" ? choice : undefined;
  try {
    let old: string | undefined;
    try { old = readFileSync(file, "utf8"); } catch { /* henüz yok / not there yet */ }
    if (!forced && old !== undefined && writtenByHand(old)) return;
    const text = `${JSON.stringify({ language: forced ?? displayLanguage(), writer: WRITER })}\n`;
    if (old !== text) { mkdirSync(dirname(file), { recursive: true }); writeFileAtomic(file, Buffer.from(text)); }
  } catch { /* ev klasörü yazılamıyor; motor VS Code'un dilini izler / the home folder cannot be written; the engine follows VS Code */ }
}

function writtenByHand(text: string): boolean {
  try {
    const stored = JSON.parse(text) as { language?: unknown; writer?: unknown } | null;
    return stored?.writer !== WRITER && (stored?.language === "tr" || stored?.language === "en");
  } catch { return false; }                                      // okunamayan dosya bir seçim değildir / an unreadable file is no choice
}
