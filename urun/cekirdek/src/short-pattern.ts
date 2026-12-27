// ═══════════════════════════════════════════════════════════════════════════
// short-pattern.ts — `\p{L}` taşıyan desenlerin ucuz hâli / the cheap form of patterns with `\p{L}`
//
//   `\p{L}` yüzlerce aralıktır: onu taşıyan her desen, kurulurken ve ilk koşusunda milisaniyeler yer, sonra da yavaş
//   koşar. İletilerin hemen hepsi yalnız Latin-1 ve Türk harfleri taşır. Öyle bir metinde kısa sınıflar AYNI eşleşmeyi
//   verir; metinde başka bir harf ya da rakam olabilecekse desenin kendisi koşar. Sonuç bu yüzden her metinde birdir.
//   `\p{L}` is hundreds of ranges: a pattern with it costs milliseconds when it is made and when it first runs, and it
//   runs slowly afterwards. Nearly every message holds only Latin-1 and Turkish letters. In such a text the short
//   classes give the SAME match; when the text may hold another letter or digit, the pattern itself runs.
// ═══════════════════════════════════════════════════════════════════════════

/** Kısa sınıfların yettiği metin: Latin-1, altı Türk harfi, harf ya da rakam olmayan imler ve emojiler. / The text that the short classes cover: Latin-1, six Turkish letters, signs that are neither letters nor digits, and emoji. */
const PLAIN = "[\\u0000-\\u00ffĞğİıŞş\\u2010-\\u2027\\u2030-\\u205e\\u2190-\\u23ff\\u2500-\\u2767\\ufe0f\\ue000-\\ue0ff]*", EMOJI = "(?:\\ud83c[\\udf00-\\udfff]|\\ud83d[\\udc00-\\udfff]|\\ud83e[\\udc00-\\udeff])";
export const SHORT_TEXT = new RegExp(`^${PLAIN}(?:${EMOJI}${PLAIN})*$`);

/** O metindeki `\p{…}` sınıfları; sınama bütün kod birimlerini karşılaştırır. / The `\p{…}` classes inside such a text; a test compares every code unit. */
export const SHORT_CLASSES: Readonly<Record<string, string>> = {
  L: "A-Za-zªµºÀ-ÖØ-öø-ÿĞğİıŞş",
  Lu: "A-ZÀ-ÖØ-ÞĞİŞ",
  Ll: "a-zµß-öø-ÿğış",
  N: "0-9²³¹¼-¾",
};

/** Desenin `replace`, `search`, `split`, `test` ve `exec` ile kullanılan yüzü; hazır bir `RegExp` de buna uyar. / What the callers use of a pattern; a ready `RegExp` fits too. */
export interface Pattern {
  [Symbol.replace](text: string, by: string): string;
  [Symbol.replace](text: string, by: (match: string, ...parts: unknown[]) => string): string;
  [Symbol.search](text: string): number;
  [Symbol.split](text: string, limit?: number): string[];
  test(text: string): boolean;
  exec(text: string): RegExpExecArray | null;
}

/**
 * `new RegExp(source, flags)` gibi yazılır; ilk gereken anda ve metne uyan yazımıyla derlenir. `g` bayraklı desen
 * `test` ve `exec` ile kullanılmaz, çünkü ikisi kaldığı yeri desende saklar.
 * Written like `new RegExp(source, flags)`; it is compiled when it is first needed, in the form that fits the text. A
 * pattern with the flag `g` is not used with `test` or `exec`, because those keep their position in the pattern.
 */
export const LazyRegExp: new (source: string, flags: string) => Pattern = class {
  readonly #source: string;
  readonly #flags: string;
  #short: RegExp | undefined;
  #full: RegExp | undefined;
  constructor(source: string, flags: string) { this.#source = source; this.#flags = flags; }
  #fitting(text: string): RegExp {
    return SHORT_TEXT.test(text) ? (this.#short ??= new RegExp(shortSource(this.#source), this.#flags)) : (this.#full ??= new RegExp(this.#source, this.#flags));
  }
  [Symbol.replace](text: string, by: string | ((match: string, ...parts: unknown[]) => string)): string { return text.replace(this.#fitting(text), by as string); }
  [Symbol.search](text: string): number { return text.search(this.#fitting(text)); }
  [Symbol.split](text: string, limit?: number): string[] { return text.split(this.#fitting(text), limit); }
  test(text: string): boolean { return this.#fitting(text).test(text); }
  exec(text: string): RegExpExecArray | null { return this.#fitting(text).exec(text); }
};

/** `\p{L}+` → `[A-Za-z…]+`; köşeli ayraç içinde yalnız aralıklar. / Inside square brackets only the ranges. */
function shortSource(source: string): string {
  let inside = false;
  return source.replace(/\\p\{(L|Lu|Ll|N)\}|\\.|[[\]]/gu, (part: string, name?: string) => {
    if (name !== undefined) return inside ? SHORT_CLASSES[name]! : `[${SHORT_CLASSES[name]!}]`;
    if (part === "[" || part === "]") inside = part === "[";
    return part;
  });
}
