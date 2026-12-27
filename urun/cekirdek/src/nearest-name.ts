// ═══════════════════════════════════════════════════════════════════════════
// nearest-name.ts — yazım hatasına en yakın ad / the name nearest to a misspelling
//
//   Tip, alan, örtü ve sözlük önerileri aynı ölçüyü kullanır; iki dilin yazımları birlikte aranır.
//   Suggestions for types, fields, overlays and the dictionary share one measure and search the spellings of both languages.
// ═══════════════════════════════════════════════════════════════════════════

import { toLower, wordFor } from "./vocabulary.ts";

/** Bir adın iki dildeki yazımı, asıl adıyla. / Both spellings of a name, with its canonical form. */
export const bothSpellings = (name: string, role: "type" | "field"): ReadonlyArray<readonly [string, string]> => [[name, name], [wordFor(name, role, "en"), name]];

/** Büyük harf ve Türkçe işaretler yazım farkı sayılmaz. / Case and Turkish marks do not count as a difference. */
export const folded = (text: string): string => toLower(text, "en").replace(/[\u0307]/gu, "").replace(/[ışğüöç]/gu, (letter) => ({ ı: "i", ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c" })[letter]!);

/**
 * Yazım hatasına en yakın ad; `spellings` her yazımın karşılığını taşır (`Stepp` → `Step` → `Adım`). Sözcüğün üçte birinden
 * çoğu farklıysa öneri yoktur. / The name nearest to a misspelling, or nothing when more than a third of the word differs.
 */
export function nearestSpelling(word: string, spellings: ReadonlyArray<readonly [string, string]>): string | undefined {
  const asked = folded(word);
  let best: string | undefined, distance = Math.max(1, Math.floor(asked.length / 3)) + 1;
  for (const [spelling, name] of spellings) {
    if (Math.abs(spelling.length - asked.length) >= distance) continue;
    const now = uzaklik(asked, folded(spelling));
    if (now < distance && now < spelling.length - 1) { distance = now; best = name; }
  }
  return best;
}

function uzaklik(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const bedel = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + bedel);
      // Yer değiştirmiş iki harf tek hatadır. / Two swapped letters are one mistake.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}
