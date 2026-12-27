// ═══════════════════════════════════════════════════════════════════════════
// short-pattern.test.ts — kısa sınıflar tam sınıflarla birdir / the short classes equal the full ones
// ═══════════════════════════════════════════════════════════════════════════

import assert from "node:assert/strict";
import { test } from "node:test";
import { LazyRegExp, SHORT_CLASSES, SHORT_TEXT } from "../src/short-pattern.ts";

test("kısa sınıf, kapsadığı her karakterde tam sınıfla aynı cevabı verir / a short class answers like the full one for every character it covers", () => {
  const classes = Object.entries(SHORT_CLASSES).map(([name, ranges]) => [name, new RegExp(`[${ranges}]`, "u"), new RegExp(`\\p{${name}}`, "u")] as const);
  let covered = 0;
  for (let code = 0; code <= 0x10ffff; code++) {
    const c = String.fromCodePoint(code);
    if (!SHORT_TEXT.test(c)) continue;
    covered++;
    for (const [name, short, full] of classes) assert.equal(short.test(c), full.test(c), `\\p{${name}} U+${code.toString(16)}`);
  }
  assert.ok(covered > 3000);
  for (const outside of ["Δ", "Ж", "日", "ℹ", "Ⅳ", "₂", "ʰ", "ā", "a\u0301", "𝐀", "\ud83c", "🄀"]) assert.ok(!SHORT_TEXT.test(outside), outside);
});

test("tembel desen RegExp ile aynı sonucu verir / the lazy pattern gives the result of RegExp", () => {
  const sources = ["(?<![\\p{L}\\d'-])(\\p{L}+)'(\\p{Ll}{1,5})(?!\\p{L})", "[^\\p{L}\\p{N}_]+", "^[\\p{Lu}\\p{N}…][\\p{Lu}\\p{N}_.:…-]*$", "\\[\\p{L}+\\]|[\\]\\p{N}[]+", "(\\p{L}+)|(\\d)"];
  const texts = ["Adım'ın yeri [kısa] 12", "BLK-PLAN · KAT-X", "🔵 AÇIK ADIM (beklemede) ⚠️", "Δελτα'ya [Ж] Ⅳ", "a\u0301'ya 𝐀dım'ın", "]½[²", ""];
  for (const source of sources) for (const text of texts) {
    const lazy = new LazyRegExp(source, "gu"), full = new RegExp(source, "gu"), swap = (match: string, ...parts: unknown[]): string => `<${match}|${parts.length}>`;
    assert.equal(text.replace(lazy, swap), text.replace(full, swap), `${source} ${text}`);
    assert.equal(text.replace(lazy, "$1-"), text.replace(full, "$1-"));
    assert.equal(text.search(lazy), text.search(full));
    assert.deepEqual(text.split(lazy), text.split(full));
    assert.equal(new LazyRegExp(source, "u").test(text), new RegExp(source, "u").test(text));
    assert.deepEqual(new LazyRegExp(source, "u").exec(text), new RegExp(source, "u").exec(text));
  }
});
