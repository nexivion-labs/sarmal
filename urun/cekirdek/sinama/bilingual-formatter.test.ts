// bilingual-formatter.test.ts — biçimlendirici bir dosyayı ve ikizini aynı yerden böler (IKD-DIL-A04) / a file and its twin break at the same places
import { test } from "node:test";
import assert from "node:assert/strict";
import { bicimle } from "../src/bicimle.ts";
import { translateText } from "../src/translate-text.ts";
import { hostileSource } from "./hostile-source.ts";

const english = (source: string): string => translateText(source, "en").text;
/** Satırların boşluksuz yüzü: nerede bölündüğünü gösterir. / The lines without spaces: where the text was broken. */
const broken = (source: string): string[] => source.split("\n").map((line) => line.replace(/ +/gu, ""));

test("dosya ve ikizi yüz sütun çevresinde aynı yerden bölünür / a file and its twin break at the same places around column 100", () => {
  let split = 0, whole = 0, disagree = 0;
  for (let n = 0; n < 60; n++) for (const line of [
    `Adım( kod: A, ad: "${"x".repeat(n)}", durum: geliştirmede, bağımlı: [ B ], öncelik: p0 )`,
    `Adım( kod: A, ad: "${"x".repeat(n)}", kabul: "k", dokunulmaz: "d", sınır: "s", durum: beklemede ) {`,
    `  koşu:    Koşum( kod: K, ne: "${"x".repeat(n)}", mühür: VERIFIED, karar: kabul, iterasyon: 1 ),`,
  ]) {
    const source = line.endsWith("{") ? `${line}\n}` : line.endsWith(",") ? `Adım(\n  kod:     A,\n${line}\n  bağımlı: [ B ],\n)` : line;
    const formatted = bicimle(source, "\n");
    if (formatted === source) whole++; else split++;
    for (const mode of ["plain", "default"] as const) {
      const twin = translateText(source, "en", mode).text;
      assert.deepEqual(broken(bicimle(twin, "\n")), broken(english(formatted)), `${mode} ${n}: ${line}`);
      const longest = Math.max(...twin.split("\n").map((l) => l.length));
      if (longest > 100 !== (formatted !== source)) disagree++;
    }
    assert.equal(english(formatted), bicimle(english(formatted), "\n"), "biçimli dosyanın ikizi de biçimlidir / the twin of a formatted file is formatted");
  }
  assert.ok(split > 30 && whole > 30 && disagree > 5, `sınır sınanmadı: ${split} ${whole} ${disagree}`);
});

test("zor dosyalar da iki dilde aynı bölünür / hard files break the same way in both languages", () => {
  for (let seed = 0; seed < 120; seed++) {
    const source = hostileSource(seed);
    assert.deepEqual(broken(bicimle(english(source), "\n")), broken(english(bicimle(source, "\n"))), `${seed}`);
  }
});

test("yarım kalmış İngilizce dosyada satır bölünmez / a half-written English file keeps its lines", () => {
  const long = `Step( id: A, name: "${"x".repeat(40)}", boundary: "b", acceptance: "k", status: in-progress, dependsOn: [ B ] )`;
  assert.ok(long.length > 100);
  assert.equal(bicimle(`${long}\nStep( id: B, name: "yarım`, "\n"), `${long}\nStep( id: B, name: "yarım`);
  assert.equal(bicimle(long, "\n").split("\n").length, 8, "bitmiş dosyada bölünür / it is broken in a finished file");
});
