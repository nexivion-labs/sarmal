// ═══════════════════════════════════════════════════════════════════════════
// file-words.ts — metindeki adlar dosyanın dilinde / names in a text follow the file
//
//   İpucu ve tamamlama metinlerinin kod aralıkları (`görünür: yaş >= 18`) dosyada
//   yazılacak biçimi gösterir. Katalog hangi dilde yazılmış olursa olsun aralık
//   burada dosyanın diline çevrilir; cümleye ve kullanıcının sözüne dokunulmaz.
//   The code spans of a hover or a completion show what is written in the file.
//   Whatever language the catalogue used, a span is turned into the language of the
//   file here. Sentences and the user's own words are not touched.
//
//   Sözcük taşıyan düzenli ifade de elle yazılmaz: `spellings` onu sözlükten kurar.
//   No regular expression spells a word by hand: `spellings` builds it from the vocabulary.
// ═══════════════════════════════════════════════════════════════════════════

import { VOCABULARY_DATA } from "../../cekirdek/src/vocabulary-data.ts";
import { canonicalOf, wordFor, type Lang, type WordRole } from "../../cekirdek/src/vocabulary.ts";

/** Asıl adın iki dildeki yazımı, düzenli ifade seçeneği olarak. / Both spellings of a name as a regular expression choice. */
export function spellings(role: WordRole, names: readonly string[], field?: string): string {
  const both = names.flatMap((name) => [name, wordFor(name, role, "en", field)]);
  return `(?:${[...new Set(both)].sort((a, b) => b.length - a.length).join("|")})`;
}

/** Yazılan sözcüğün dosya dilindeki karşılığı; sözlük tanımıyorsa sözcük olduğu gibi. / A word in the language of the file. */
export function inLanguage(word: string, role: WordRole, lang: Lang, field?: string): string {
  const canonical = canonicalOf(word, role, field);
  return canonical === undefined ? word : wordFor(canonical, role, lang, field);
}

const WORD = /[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*/gu;
const VALUE_FIELDS = Object.keys(VOCABULARY_DATA.values);

/** Alanı söylenmemiş değer: bütün alanlar aynı karşılığı veriyorsa o yazılır. / A value without its field: used when every field agrees. */
function loneValue(word: string, lang: Lang): string | undefined {
  // Durum sözcüğü önce gelir: `bekliyor` durumda ve sonuçta ayrı karşılık taşır. / A status comes first: `bekliyor` has two English words.
  if (canonicalOf(word, "value", "durum") !== undefined) return inLanguage(word, "value", lang, "durum");
  const found = new Set<string>();
  for (const field of VALUE_FIELDS) if (canonicalOf(word, "value", field) !== undefined) found.add(inLanguage(word, "value", lang, field));
  return found.size === 1 ? [...found][0] : undefined;
}

/**
 * Tek bir kod parçasını dosyanın dilinde yazar. `field`, parçanın hangi alanı anlattığını söyler; değerler onunla çözülür.
 * Writes one piece of code in the language of the file. `field` says which field the piece explains, so its values are known.
 */
export function codeInLanguage(code: string, lang: Lang, field?: string): string {
  let current = field;
  return code.replace(WORD, (word, at: number) => {
    const before = code[at - 1] ?? "", rest = code.slice(at + word.length);
    if (/[#.\\]/u.test(before) || (before === "/" && (current === undefined || canonicalOf(word, "value", current) === undefined)) || /^\.[\p{L}]/u.test(rest) || rest.startsWith("=\"")) return word;
    const quoted = (code.slice(0, at).match(/"/gu)?.length ?? 0) % 2 === 1;
    if (quoted) return code.includes(" · ") ? inLanguage(word, "contract", lang) : word;
    const next = rest.trimStart()[0];
    if (next === ":") {
      const canonical = canonicalOf(word, "field");
      if (canonical !== undefined) current = canonical;
      return inLanguage(word, "field", lang);
    }
    const roles: WordRole[] = next === "(" || /^\p{Lu}/u.test(word) ? ["type", "keyword"] : ["keyword", "field", "docTag", "diagnostic"];
    if (current !== undefined && next !== "(" && canonicalOf(word, "value", current) !== undefined) return inLanguage(word, "value", lang, current);
    for (const role of roles) if (canonicalOf(word, role) !== undefined) return inLanguage(word, role, lang);
    return loneValue(word, lang) ?? word;
  });
}

/** Markdown metnindeki kod aralıkları ile ‹bölüm› etiketlerini dosyanın dilinde yazar. / Rewrites code spans and ‹section› tags of a Markdown text. */
export function namesInLanguage(markdown: string, lang: Lang, field?: string): string {
  return markdown
    .replace(/‹(\/?)([\p{L}\p{N}_-]+)/gu, (_all, slash: string, tag: string) => `‹${slash}${tagInLanguage(tag, lang)}`)
    .split(/(```[\s\S]*?```)/u)
    .map((part, i) => i % 2 ? part : part.replace(/`([^`\n]+)`/gu, (_all, code: string) => `\`${code.startsWith("‹") ? code : codeInLanguage(code, lang, field)}\``))
    .join("");
}

/** Belge bölüm etiketinin asıl adı (`why` → `neden`). / Canonical name of a document section tag. */
export function canonicalTag(tag: string): string {
  return canonicalOf(tag, "docTag") ?? canonicalOf(tag, "field") ?? tag;
}
function tagInLanguage(tag: string, lang: Lang): string {
  return canonicalOf(tag, "docTag") !== undefined ? inLanguage(tag, "docTag", lang) : inLanguage(tag, "field", lang);
}
