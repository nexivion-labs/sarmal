// ═══════════════════════════════════════════════════════════════════════════
// turkish-suffix.ts — İngilizce ada Türkçe ek / a Turkish suffix on an English name
//
//   Türkçe cümle İngilizce bir dosyayı anlatırken `Adımın` sözcüğü `Step'in`
//   olur: ek kesmeyle ayrılır ve okunuşa göre uyar. Yalnız iletiler kullanır.
//   When a Turkish sentence speaks about an English file, `Adımın` becomes
//   `Step'in`: an apostrophe, then the suffix in harmony with the pronunciation.
// ═══════════════════════════════════════════════════════════════════════════

/** Ad çekiminin ekleri: çoğul, `-lık/-sız`, iyelik, hâl ve `-dır`. / Noun endings: plural, `-lık/-sız`, possessive, case, `-dır`. */
const SUFFIX = /^(?:l[ae]r)?(?:l[ıiuü]k?|s[ıiuü]z)?(?:[yns]?[ıiuü]n?|n[ıiuü]n)?(?:[yn]?[ae]|[yn]?[ıiuü]|n[ıiuü]n|n?[dt][ae]n?(?:ki)?|y?l[ae])?(?:[dt][ıiuü]r)?$/u;

export function isTurkishSuffix(text: string): boolean { return SUFFIX.test(text); }

interface Sound { vowel: string; endsInVowel: boolean; voiceless: boolean }

/** Adın son hecesi nasıl okunur? / How is the last syllable of the name spoken? */
function soundOf(name: string): Sound {
  const word = name.toLowerCase();
  if (/[^aeiou]y$/u.test(word)) return { vowel: "i", endsInVowel: true, voiceless: false };
  const voiceless = /(?:[ptkfsxh]|[ptkfcs]e|sh|ch)$/u.test(word);
  const of = (vowel: string): Sound => ({ vowel, endsInVowel: /[aio]$/u.test(word), voiceless });
  if (/(?:er|or|ion|le)$/u.test(word)) return of("ı");
  const silentE = /([aeiou])[^aeiou]+e$/u.exec(word)?.[1];
  if (silentE) return of({ a: "e", e: "i", i: "a", o: "o", u: "u" }[silentE]!);
  const group = [...word.matchAll(/[aeiou]+/gu)].at(-1)?.[0] ?? "e";
  if (/^(?:oo|ui|ou)$/u.test(group)) return of("u");
  if (/^(?:ea|ee|ie)$/u.test(group)) return of("i");
  return of(group.at(-1)!);
}

/** `suffix`, Türkçe `turkish` adına eklenmiş hâliyle verilir. / `suffix` is given as it stands on the Turkish name. */
export function withTurkishSuffix(name: string, suffix: string, turkish: string): string {
  if (suffix === "") return name;
  const sound = soundOf(name);
  let rest = suffix;
  // Ünlüyle biten Türkçe adın kaynaştırma harfi düşer. / Drop the joining letter of a Turkish name that ends in a vowel.
  const joined = /[aeıioöuü]$/u.test(turkish) && /^[yns][aeıioöuü]/u.test(rest);
  const joining = joined ? rest.charAt(0) : /^[ıiuü]n$/u.test(rest) ? "n" : /^[ıiuü]n/u.test(rest) ? "s" : "y";
  if (joined) rest = rest.slice(1);
  if (sound.endsInVowel && /^[aeıiuü]/u.test(rest)) rest = joining + rest;
  if (!sound.endsInVowel && sound.voiceless) rest = rest.replace(/^d/u, "t");
  else rest = rest.replace(/^t/u, "d");
  let last = sound.vowel, out = "";
  for (const letter of rest) {
    const front = /[eiöü]/u.test(last), round = /[oöuü]/u.test(last);
    if (/[ae]/u.test(letter)) out += last = front ? "e" : "a";
    else if (/[ıiuü]/u.test(letter)) out += last = front ? (round ? "ü" : "i") : (round ? "u" : "ı");
    else out += letter;
  }
  return `${name}'${out.replace(/k[ıuü]$/u, (end) => (/[dt][ae]k[iıuü]$/u.test(rest) ? "ki" : end))}`;
}
