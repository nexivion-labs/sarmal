// ═══════════════════════════════════════════════════════════════════════════
// panel-words.ts — panellerde Sarmal sözcüklerinin okuyanın dilindeki yazımı
//                  Sarmal's own words in the reader's language, for the panels
//
//   Kural: editörde ad dosyadaki gibi, panelde, grafta ve iletide arayüzün diliyle
//   yazılır. Ağaçtaki ad daima asıl Türkçe addır; bir panel onu ekrana basmadan önce
//   buradan geçirir. Türkçe yüz sözcüğü olduğu gibi alır; yalnız bitişik iki tip adı ayrılır. Sözlüğün tanımadığı sözcük
//   (kullanıcının kendi tipi, kendi departmanı) değişmeden kalır.
//   Rule: the editor shows a name as the file writes it; panels, graphs and messages
//   show it in the language of the interface. Names in the tree are canonical Turkish,
//   so a panel passes them through this file. Unknown words stay as they are.
// ═══════════════════════════════════════════════════════════════════════════

import { valueTable, wordFor, type Lang } from "../../cekirdek/src/vocabulary.ts";
import { PANEL_METINLERI } from "./yuzey-metinleri.ts";

/** Panellerin dili; etkin dil kapısından gelir. / The language of the panels. */
export function panelLanguage(): Lang { return PANEL_METINLERI.dil === "en" ? "en" : "tr"; }

/**
 * Büyük harfe çevrilen kullanıcı metninin dil niteliği. İngilizce sayfada Türkçe bir ad "BECERI" değil "BECERİ"
 * olsun diye, metin Türkçe harf taşıyorsa öğeye `lang="tr"` yazılır; Türkçe sayfada hiçbir şey eklenmez.
 * The language attribute of user text that the style turns into capitals: Turkish text on an English page keeps
 * its dotted İ. A Turkish page gets no attribute.
 */
export function textLanguageAttribute(text: string): string {
  return panelLanguage() === "en" && /[çğışöüÇĞİŞÖÜ]/.test(text) ? ' lang="tr"' : "";
}

/** Türkçede bitişik yazılan tip adlarının okunan yazımı. / Compound Turkish type names as people read them. */
const READABLE_TR: Readonly<Record<string, string>> = { AltKatman: "Alt katman", ÇalışmaAlanı: "Çalışma alanı" };

/** Tip adı: `Adım` → Step. / Type name. */
export function typeWord(type: string): string {
  return panelLanguage() === "tr" ? READABLE_TR[type] ?? type : wordFor(type, "type", "en");
}

/** Alan ya da kenar adı: `bağımlı` → dependsOn. / Field or edge name. */
export function fieldWord(field: string): string { return wordFor(field, "field", panelLanguage()); }

/**
 * Alanın kapalı değeri: `kilitli` → locked. Tip verilirse yalnız o tipte kapalı olan değer çevrilir.
 * A closed value of a field; with a type, only values that are closed on that type.
 */
export function valueWord(field: string, value: string, type?: string): string {
  return type !== undefined && !valueTable(field, type) ? value : wordFor(value, "value", panelLanguage(), field);
}

/** Durum değeri: `geliştirmede` → in-progress. / A status value. */
export function statusWord(status: string): string { return valueWord("durum", status); }

/** Tanı kimliği: `kırık-referans` → broken-reference. / A diagnostic id. */
export function diagnosticWord(id: string): string { return wordFor(id, "diagnostic", panelLanguage()); }
