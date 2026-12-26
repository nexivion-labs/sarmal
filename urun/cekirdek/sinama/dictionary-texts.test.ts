// Sözlükteki ve tip rehberindeki açıklayıcı cümleler doğru mu? Metnin adını andığı tanı sicilde yaşar,
// İngilizce cümlede eski ya da iç sözcük kalmaz.
// The explaining sentences of the dictionary and the type guide: a diagnostic they name exists in the registry,
// and no old or inner word is left in an English sentence.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adJetonlariniCoz } from "../src/cevir.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { taniSicili } from "../src/tani-sicili.ts";
import { canonicalOf } from "../src/vocabulary.ts";

const read = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const DICTIONARY = JSON.parse(read("oz/ceviri/dil-sozlugu.json")) as Record<string, Record<string, { en: string }>>;
const SECTIONS = ["aileNe", "agacMetaforuNe", "karneDerece", "karneBilesen", "widgetNe", "kenarNe", "yetkiNe", "semaKural", "semaAlani"];
type Guide = { girisler: Record<string, Record<string, string | string[]>> };
const guide = (file: string): Array<[string, string]> =>
  Object.entries((JSON.parse(read(`oz/siniflama/${file}`)) as Guide).girisler)
    .flatMap(([type, entry]) => Object.entries(entry).flatMap(([key, text]) => (typeof text === "string" ? [[`${type}.${key}`, text] as [string, string]] : [])));
const ENGLISH: Array<[string, string]> = [
  ...SECTIONS.flatMap((s) => Object.entries(DICTIONARY[s]!).map(([key, { en }]) => [`${s}.${key}`, en] as [string, string])),
  ...guide("guide.en.json"),
];
const LIVE = taniSicili(siniflamaYukle(new URL("../../../oz/siniflama/kayit.json", import.meta.url).pathname));

test("çoğul: f ile biten ad ves alır / plural: Shelf gives Shelves", () => {
  assert.equal(adJetonlariniCoz("⟦Raf|s⟧ · ⟦Kitaplık|s⟧ · ⟦Adım|s⟧ · ⟦Kanca|s⟧", "en", "en"), "Shelves · Libraries · Steps · Hooks");
});

test("cümlenin adını andığı tanı motorda yaşar / a diagnostic named in a sentence exists in the engine", () => {
  const dead = ENGLISH.flatMap(([place, text]) => [...text.matchAll(/⟦([^⟧=|:]+-[^⟧=|:]+)⟧/gu)]
    .filter(([, id]) => canonicalOf(id!, "diagnostic") === id && !LIVE.has(id!)).map(([, id]) => `${place}: ${id}`));
  assert.deepEqual(dead, []);
  // Türkçede tanı düz sözcüktür; ardından gelen "tanısı", "uyarısı" ya da "bildirir" onu ele verir.
  // In Turkish the id is a plain word; the word after it gives it away.
  const canon = JSON.parse(read("oz/siniflama/kayit.json")) as { semalar: Record<string, { kural?: string }>; kenarTipleri: Array<{ ad: string; ne: string }> };
  const turkish: Array<[string, string]> = [...guide("rehber.json"),
    ...Object.entries(canon.semalar).map(([type, s]) => [`semalar.${type}`, s.kural ?? ""] as [string, string]),
    ...canon.kenarTipleri.map((e) => [`kenar.${e.ad}`, e.ne] as [string, string])];
  const named = turkish.flatMap(([place, text]) => [...text.matchAll(/(\p{Ll}+(?:-\p{Ll}+)+)`? (?:bilgi )?(?:tanısı|uyarısı|hatası|HATASI|bildirir|sayılır|motor borcunda)/gu)].map((m) => [place, m[1]!] as const));
  assert.ok(named.length >= 10, `yalnız ${named.length} tanı adı bulundu`);
  assert.deepEqual(named.filter(([, id]) => !LIVE.has(id)).map(([place, id]) => `${place}: ${id}`), []);
  assert.deepEqual(turkish.filter(([, text]) => /motor turunun|motor borcunda|taraf-uyumsuz|askıda-sözleşme/u.test(text)).map(([place]) => place), []);
});

test("İngilizce cümlede eski ya da iç sözcük kalmaz / no old or inner word in an English sentence", () => {
  const old = /\b(?:regime|CODES?|BCR-|owed|locked \d{4}|context cone guard|(?:the|The) auditor (?:finds|checks|counts|catches|reports|treats)|is born|are born|born from|fuses|clearance|parameter\b.*⟦|report card|behaviour|catalogue|modelled|summarised|artefacts?|dependants?|colour)\b|\bSAME trunk\b|\(new — /u;
  assert.deepEqual(ENGLISH.filter(([, text]) => old.test(text)).map(([place, text]) => `${place}: ${old.exec(text)![0]}`), []);
  // Aynı sözcük arka arkaya iki kez okunmaz: `call` (call). / The same word is not read twice in a row.
  assert.deepEqual(ENGLISH.filter(([, text]) => /`?([a-z]+)`? \(\1\)/u.test(adJetonlariniCoz(text, "en", "en"))).map(([place]) => place), []);
});

test("Blok bir Fazın gövdesinde yaşar; metin emekli bağı çalışıyor diye anlatmaz / a Block lives in the body of its Phase", () => {
  const block = [...ENGLISH, ...guide("rehber.json")].filter(([place]) => /(?:Blok|Faz)(?:\.|$)/u.test(place) && !place.startsWith("semaKural"));
  assert.ok(block.length >= 10);
  assert.deepEqual(block.filter(([, text]) => /⟦çağır⟧|`çağır/u.test(text)).map(([place]) => place), []);
});
