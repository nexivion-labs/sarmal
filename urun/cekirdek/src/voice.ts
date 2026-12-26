// ═══════════════════════════════════════════════════════════════════════════
// voice.ts — cümle okuyanın, ad dosyanın / the sentence is the reader's, the name is the file's
//
//   Bir cevabın iki dili vardır: cümlenin dili (`lang`) okuyanındır, içinde geçen
//   adların dili (`names`) sözü edilen dosyanındır. İngilizce okuyan, Türkçe bir
//   projede `görev:` alanını dosyada durduğu gibi görür; İngilizce bir projede `task:`.
//   An answer has two languages: the sentence (`lang`) belongs to the reader, the names
//   in it (`names`) belong to the file it speaks about.
//
//   Metin, dosyada yazılan bir adı `⟦Adım⟧` jetonuyla taşır (biçimleri: cevir.ts).
//   A text carries a name that stands in a file as a token; the forms are in cevir.ts.
//   Sözlükte bulunmayan ad iki yazımını kendi taşır / a name outside the vocabulary carries
//   both spellings: `⟦<ad>_anadizin.sar~<name>_main.sar⟧`.
// ═══════════════════════════════════════════════════════════════════════════

import { adJetonlariniCoz, sozlukDuzYazisi, type DuzYaziBolumu } from "./cevir.ts";
import type { Program } from "./sozdizim.ts";
import { canonicalOf, wordFor, type Lang } from "./vocabulary.ts";

export interface Voice {
  /** Cümleyi seçer ve ad jetonlarını çözer. / Picks the sentence and solves its name tokens. */
  (tr: string, en: string): string;
  readonly lang: Lang;
  readonly names: Lang;
  /** Asıl adın dosyadaki yazımı. / The spelling of a canonical name in the file. */
  type(name: string): string;
  field(name: string): string;
  keyword(name: string): string;
  /** Yalnız alanın kapalı değerini çevirir; serbest metin olduğu gibi döner. / Only a closed value; free text comes back unchanged. */
  value(field: string, value: string, type?: string): string;
  /** Tanı kimliği okuyanın dilindedir. / A diagnostic id is in the reader's language. */
  diagnostic(id: string): string;
  /** Kanonun kısa tarifi okuyanın dilinde. / A short description of the canon in the reader's language. */
  prose(section: DuzYaziBolumu, key: string, turkish: string): string;
  /** Sözlükte bulunmayan dosya adı gibi bir ad. / A name outside the vocabulary, such as a file name. */
  pick(tr: string, en: string): string;
}

/** `Tip X` ve `Kural x` birleşik adlarının ilk sözcüğü anahtar sözcüktür. / The first word of `Kural x` is a keyword. */
function typeName(name: string, names: Lang): string {
  const rule = /^(Kural|Tip) (.+)$/su.exec(name);
  return rule ? `${wordFor(rule[1]!, "keyword", names)} ${rule[2]!}` : wordFor(name, "type", names);
}

const PAIR = /⟦([^⟧~]+)~([^⟧]+)⟧/gu;

export function voice(lang: Lang, names: Lang = lang): Voice {
  // Jetonun İngilizce karşılığı yalnız "ceviri" kipinde okunur; Türkçe ad jetonun kendisidir.
  // The English spelling of a token is read only in the "ceviri" mode; the Turkish one is the token itself.
  const say = (tr: string, en: string): string => {
    const text = lang === "en" ? en : tr;
    if (!text.includes("⟦")) return text;
    return adJetonlariniCoz(text.replace(PAIR, names === "en" ? "$2" : "$1"), "en", names === "en" ? "ceviri" : "kaynak");
  };
  return Object.assign(say, {
    lang, names,
    type: (name: string) => typeName(name, names),
    field: (name: string) => wordFor(name, "field", names),
    keyword: (name: string) => wordFor(name, "keyword", names),
    value: (field: string, value: string, type?: string) =>
      (canonicalOf(value, "value", field, type) === value ? wordFor(value, "value", names, field) : value),
    diagnostic: (id: string) => wordFor(id, "diagnostic", lang),
    prose: (section: DuzYaziBolumu, key: string, turkish: string) => sozlukDuzYazisi(section, key, turkish, lang, names === "en" ? "ceviri" : "kaynak"),
    pick: (tr: string, en: string) => (names === "en" ? en : tr),
  });
}

/** Birden çok dosyanın ortak dili: oyların toplamı; eşitlikte `fallback`. / The shared language of several files: the sum of their votes. */
export function programsLanguage(programs: Iterable<Pick<Program, "votes">>, fallback: Lang = "tr"): Lang {
  let tr = 0, en = 0;
  for (const { votes } of programs) { tr += votes?.tr ?? 0; en += votes?.en ?? 0; }
  return tr === en ? fallback : tr > en ? "tr" : "en";
}
