// ═══════════════════════════════════════════════════════════════════════════
// mixed-language.ts — iki dil karışıyor mu? / do two languages mix?
//
//   Bir metinde ÖTEKİ dilden kalan sözcükleri bulur: İngilizce cümlede Türkçe,
//   Türkçe cümlede İngilizce. Kural şudur: cümle okuyanın dilindedir, adlar
//   dosyanın dilinde; ikisi de İngilizceyse metinde hiç Türkçe sözcük kalmaz.
//   Finds the words of the OTHER language in a text. The rule: the sentence is in
//   the reader's language and the names are in the file's language; when both are
//   English, no Turkish word is left.
//
//   Bu bir sınama aracıdır; ürün onu çalışırken çağırmaz. İngilizce de olan kısa
//   adlar (`ad`, `not`, `plan`) düzyazıda tek başına kanıt sayılmaz.
//   This is a tool for tests, the product never calls it. Short names that are
//   English words too (`ad`, `not`, `plan`) prove nothing in prose.
// ═══════════════════════════════════════════════════════════════════════════

import { VOCABULARY_DATA as DATA } from "./vocabulary-data.ts";
import type { Lang } from "./vocabulary.ts";

const TURKISH_LETTER = /[çğışöüÇĞİŞÖÜ]/u;

/** Türkçe harf taşımayan sık Türkçe sözcükler; hiçbiri İngilizce değildir. / Common Turkish words without a Turkish letter; none is English. */
const TURKISH_STOP_WORDS = new Set(("ve veya ile bir bunu buna bunun onu ona onun icin gibi ama fakat daha kadar yok var olarak olan olur oldu yani diye " +
  "hem kendi yalniz sadece burada orada simdi satir dosya kayit deger sayac ekle eder edilir yazilir yazilmaz olmaz olmali hangi nasil bulgu hata bilgi").split(" "));

const ENGLISH_STOP_WORDS = new Set(("the and or is are was were of to in on at for from with without this that these those it its be been has have had not no " +
  "when which what who how why must should can cannot will does do did than then there here only every each add write remove found missing").split(" "));

/** Türkçe metinde de geçen İngilizce yazımlı sözcükler. / English spellings that are ordinary in a Turkish text as well. */
const SHARED = new Set(("ad not plan park red model tema test form log git google github linkedin apple microsoft react flutter fastapi mockup metrik " +
  "founder sarmal logo profil politika ne on o an at it in no do has").split(" "));

const words = (table: Readonly<Record<string, string>>): [string[], string[]] => [Object.keys(table), Object.values(table)];

interface Names { turkish: ReadonlySet<string>; english: ReadonlySet<string> }
let names: Names | undefined;

function vocabularyNames(): Names {
  if (names) return names;
  const turkish = new Set<string>(), english = new Set<string>();
  for (const table of [DATA.types, DATA.fields, DATA.keywords, DATA.diagnosticIds, DATA.contractWords, ...Object.values(DATA.values)]) {
    const [tr, en] = words(table);
    for (const w of tr) turkish.add(w);
    for (const w of en) english.add(w);
  }
  return (names = { turkish: difference(turkish, english), english: difference(english, turkish) });
}
const difference = (a: ReadonlySet<string>, b: ReadonlySet<string>): Set<string> => new Set([...a].filter((w) => !b.has(w) && !SHARED.has(w.toLowerCase())));

/**
 * `lang` dilindeki bir metinde öteki dilden kalan sözcükler; boş liste temiz demektir. `allowed` metne bilerek giren
 * içeriktir: kullanıcının cümlesi, dosya yolu, MCP araç adı.
 * The words of the other language in a text written in `lang`; an empty list means clean. `allowed` is content that
 * belongs there: a sentence of the user, a path, the name of an MCP tool.
 */
export function foreignWords(text: string, lang: Lang, allowed: Iterable<string> = []): string[] {
  const { turkish, english } = vocabularyNames();
  const found: string[] = [];
  let prose = text;
  for (const part of [...allowed].filter((p) => p.trim() !== "").sort((a, b) => b.length - a.length)) {
    prose = prose.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${part.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![\\p{L}\\p{N}_])`, "gu"), " ");
  }
  prose = prose
    .replace(/(?:https?|file):\/\/\S+|\bcommand:\S+/gu, " ")            // adres ve komut bağı okunmaz / a link target is not read
    .replace(/(?<![\p{L}\p{N}])[\p{Lu}][\p{Lu}\p{N}_]*(?:-[\p{Lu}\p{N}_…]+)+(?:\.\d+)*/gu, " ");   // KOD-ADI, YAS-4.1
  // Kod aralığı adların yeridir; orada camelCase olmayan ad da kanıttır. / Inside code marks every vocabulary name counts.
  const code = new Set((prose.match(/`[^`]*`/gu) ?? []).flatMap((span) => span.match(/[\p{L}_][\p{L}\p{N}_-]*/gu) ?? []));
  for (const word of prose.match(/[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*/gu) ?? []) {
    const lower = word.toLowerCase();
    if (lang === "en") {
      if (TURKISH_LETTER.test(word) || turkish.has(word) || TURKISH_STOP_WORDS.has(lower)) found.push(word);
    } else if (ENGLISH_STOP_WORDS.has(lower) && !SHARED.has(lower)) found.push(word);
    else if (english.has(word) && (code.has(word) || /\p{Ll}\p{Lu}/u.test(word))) found.push(word);
  }
  return found;
}
