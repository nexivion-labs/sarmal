// ═══════════════════════════════════════════════════════════════════════════
// assist-texts.ts — ipucu ve tamamlamanın yeni metinleri / new texts of hover and completion
//
//   Cümle okuyanın dilinde, adlar çağıranın verdiği yazımla, yani dosyanın dilindedir.
//   Eski metinler yuzey-metinleri.ts kataloğunda kalır; buraya yalnız iki dilli
//   dosyayla doğan metin yazılır.
//   The sentence is in the reader's language; names arrive as they are spelled in the
//   file. Older texts stay in yuzey-metinleri.ts; only texts born with the bilingual
//   file live here.
// ═══════════════════════════════════════════════════════════════════════════

import { sozlukDuzYazisi } from "../../cekirdek/src/cevir.ts";
import { wordFor, type Lang } from "../../cekirdek/src/vocabulary.ts";
import { codeInLanguage, namesInLanguage } from "./file-words.ts";
import { FIELD_SUMMARY, KEYWORD_SUMMARY, TYPE_SUMMARY, VALUE_SUMMARY } from "./vocabulary-guide.ts";
import { ipucuIsareti, ipucuParamMetni } from "./yuzey-metinleri.ts";

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Alanın kapalı değerleri dosyanın dilinde. / Closed values of a field in the language of the file. */
export function valueList(field: string, values: readonly string[], file: Lang): string {
  return values.map((v) => `\`${wordFor(v, "value", file, field)}\``).join(" · ");
}

/** Türkçe okuyan İngilizce dosyada sözcüğün Türkçesini görür. / A Turkish reader sees the Turkish word in an English file. */
const turkishName = (canonical: string): string => `Türkçesi: \`${canonical}\``;

/** Katalogda metni olmayan alanın balonu. / Hover of a field the catalogue has no text for. */
export function fieldHover(written: string, canonical: string, values: readonly string[], reader: Lang, file: Lang): string {
  const list = values.length ? `\n\n${reader === "tr" ? "Değerleri" : "Values"}: ${valueList(canonical, values, file)}` : "";
  const text = reader === "tr" ? turkishName(canonical) : `${upperFirst(FIELD_SUMMARY[canonical] ?? "a field of the project")}.`;
  return `${ipucuIsareti("beceri")}**${written}** — ${reader === "tr" ? "parametre" : "field"}\n\n${text}${list}`;
}

/** Bir değerin balonu: anlamı ve alanın öteki değerleri. / Hover of a value: its meaning and the other values of the field. */
export function valueHover(written: string, canonical: string, field: string, values: readonly string[], reader: Lang, file: Lang): string {
  const name = wordFor(field, "field", file);
  const meaning = reader === "tr" ? turkishName(canonical) : VALUE_SUMMARY[field]?.[canonical];
  return `${ipucuIsareti("beceri")}**${written}** — ${reader === "tr" ? `\`${name}\` değeri` : `value of \`${name}\``}` +
    (meaning ? `\n\n${reader === "tr" ? meaning : `${upperFirst(meaning)}.`}` : "") +
    (values.length > 1 ? `\n\n${reader === "tr" ? "Değerler" : "Values"}: ${valueList(field, values, file)}` : "");
}

/** Dilin kendi küçük sözcüğünün balonu (`yes`, `seal`, `required`). / Hover of a small word of the language itself. */
export function wordHover(written: string, canonical: string, reader: Lang): string {
  const meaning = reader === "tr" ? turkishName(canonical) : KEYWORD_SUMMARY[canonical] && `${upperFirst(KEYWORD_SUMMARY[canonical])}.`;
  return `${ipucuIsareti("anahtar")}**${written}** — ${reader === "tr" ? "dilin sözcüğü" : "word of the language"}${meaning ? `\n\n${meaning}` : ""}`;
}

// ── Tamamlama: satır kısa, açıklama yan pencerede / completion: a short row, the explanation beside it ──

export function typeRow(canonical: string, icon: string): string | undefined {
  const text = TYPE_SUMMARY[canonical];
  return text && `${icon ? `${icon} ` : ""}${text}`;
}

export function fieldRow(canonical: string, badge = ""): string | undefined {
  const text = FIELD_SUMMARY[canonical];
  return text && `${badge && badge !== "·" ? `${badge} ` : ""}${text}`;
}

export function valueRow(canonical: string, field: string): string | undefined {
  return VALUE_SUMMARY[field]?.[canonical];
}

/** İngilizce okuyanın yan penceresi: alanın hangi tipte olduğu, zorunluluğu, uzun tarifi. / The side panel of an English reader. */
export function fieldPanel(raw: string, canonical: string, type: string | undefined, badge: string, values: readonly string[], file: Lang): string {
  const need = badge === "★" ? " · required" : badge === "◇" ? " · one of a required group" : badge === "·" ? " · optional" : "";
  const owner = type ? ` — field of \`${wordFor(type, "type", file)}\`${need}` : " — field";
  const schema = schemaFieldLabel(raw, canonical, "en", file), detail = /\((.*)\)$/su.exec(schema)?.[1];
  const long = ipucuParamMetni(canonical, file);
  return `**${wordFor(canonical, "field", file)}**${owner}\n\n` +
    (long ? namesInLanguage(long, file, canonical) : `${upperFirst(FIELD_SUMMARY[canonical] ?? canonical)}.`) +
    (detail && !values.length ? `\n\n${upperFirst(detail)}.` : "") +
    (values.length ? `\n\nValues: ${valueList(canonical, values, file)}` : "");
}

/**
 * Kanondaki alan dizgesi (`durum (açık|kilitli)`) okuyanın cümlesi ve dosyanın adlarıyla.
 * A field entry of the canon with the reader's sentence and the names of the file.
 */
export function schemaFieldLabel(raw: string, canonical: string, reader: Lang, file: Lang): string {
  if (reader === "tr" && file === "tr") return raw;
  const text = sozlukDuzYazisi("semaAlani", raw, raw, reader, file === "en" ? "ceviri" : "kaynak");
  const at = text.indexOf("(");
  if (at < 0) return wordFor(canonical, "field", file);
  const inner = text.slice(at + 1).replace(/\)\s*$/u, "");
  // Yalnız değer sayan parantez bütünüyle, cümle taşıyan parantez kod aralıklarıyla çevrilir. / A bare list of values is turned as a whole.
  const bare = !/\s\p{L}+\s\p{L}+/u.test(inner);
  return `${wordFor(canonical, "field", file)} (${bare ? codeInLanguage(inner, file, canonical) : namesInLanguage(inner, file, canonical)})`;
}
