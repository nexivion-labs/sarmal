// ═══════════════════════════════════════════════════════════════════════════
// schema-view.ts — tip kanonunun iki dilde okunuşu / the type canon read in both languages
//
//   Kanon (kayit.json) Türkçe adlarla yazılıdır ve değişmez. `siniflama` aracı onu gösterirken alan, değer ve tip adlarını
//   projenin dilinde, açıklamaları okuyanın dilinde verir. JSON anahtarları yapıdır ve hiçbir dilde değişmez.
//   The canon is written with Turkish names and does not change. This module shows names in the language of the project
//   and descriptions in the language of the reader. JSON keys are structure and stay the same in every language.
// ═══════════════════════════════════════════════════════════════════════════

import { VOCABULARY_DATA as DATA } from "./vocabulary-data.ts";
import { enYakin } from "./dogrulayici.ts";
import { nameAsInFile } from "./message-names.ts";
import { canonicalOf, FIELDS, TYPES, wordFor, type Lang } from "./vocabulary.ts";
import type { Voice } from "./voice.ts";

/** Kanonun sözlükte karşılığı bulunmayan açıklamaları. / Canon notes that have no English text in the dictionary. */
const NOTES: Readonly<Record<string, readonly string[]>> = {
  "Etmen.yapisalKurallar": [
    "there is only ONE apex — a second apex is an error  ✅(enforced at run time)",
    "`⟦tür⟧: ⟦tür=yönetici⟧` CANNOT produce — it carries no `⟦üretir⟧` edge and only runs the flow  ✅(enforced at run time)",
    "`⟦yetki⟧: L5` and `⟦bellek⟧: ⟦bellek=paylaşık⟧` cannot be written together, the auditor is ALWAYS isolated  ✅(enforced at run time); that this access level belongs only to an auditor is not measured at the declaration but at the call",
    "`⟦yetki⟧: L6` can never be assigned permanently  ✅(enforced at run time)",
  ],
  "Profil.yapisalKurallar": [
    "a project root has one ⟦Profil⟧ only (duplicate-profile)",
    "a person record carries only ⟦hitap~displayName⟧, ⟦rol~role⟧ and ⟦sorumluluk~responsibility⟧; there is no surname and no contact field (profile-personal-data)",
    "no field carries a phone number, an e-mail address, an IBAN, a card number or a street address (profile-personal-data)",
  ],
  "Proje.not": ["Visibility: a ⟦Proje⟧ that will be published declares `⟦görünürlük=açık⟧`, one that stays closed declares `⟦görünürlük=gizli⟧`; without the field the project counts as public, which makes the guard stricter, not weaker. " +
    "Prefixes (DIL-1.8): the `⟦önekler⟧` list declares the id prefixes of the project in one place; from then on an id with an undeclared prefix or in another form gets a warning. " +
    "`⟦biçimMuafları⟧` names older ids that are exempt from that form; an item without a hyphen exempts every id with that prefix."],
  "Proje.beyanZorunlu.rejim": ["Every ⟦Proje⟧ declares `⟦rejim⟧` exactly once, as ⟦rejim=katı⟧ or ⟦rejim=esnek⟧; there is no default on purpose, because YAS-1 forbids a silent one"],
  "AltKatman.beyanZorunlu.departman": ["Every ⟦AltKatman⟧ carries exactly one department in its `⟦departman⟧:` field; the base set cannot be changed in place and is extended only by the overlay of the workspace (TIP-2.5)"],
};

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Node = { [key: string]: Json };

/** Türkçe ve İngilizce düzyazıda da geçen kısa adlar tek başına bir ad sayılmaz. / Short names that are ordinary English words as well. */
const ORDINARY = new Set("ad not plan park red model tema test form log git metrik logo profil politika ne kat".split(" "));

/** Asıl ad → İngilizcesi; alana göre değişen bir sözcük (açık) burada yoktur. / Canonical name → English, without words that depend on the field. */
const NAMES: ReadonlyMap<string, string> = ((): ReadonlyMap<string, string> => {
  const all = new Map<string, Set<string>>();
  for (const table of [DATA.types, DATA.fields, DATA.keywords, ...Object.values(DATA.values), ...Object.values(DATA.mapKeys)]) {
    for (const [tr, en] of Object.entries(table)) all.set(tr, (all.get(tr) ?? new Set()).add(en));
  }
  return new Map([...all].filter(([tr, en]) => en.size === 1 && !ORDINARY.has(tr)).map(([tr, en]) => [tr, [...en][0]!]));
})();

/** Birden çok büyük harfli bir tip adı düzyazı sözcüğü olamaz. / A type name with several capital letters is never an ordinary word. */
const COMPOUND = /\p{Lu}\p{Ll}+(?:\p{Lu}\p{Ll}+)+/gu;
/**
 * Türkçe bir açıklamanın içindeki adları İngilizce dosyanın yazımına çevirir; tanı iletileriyle aynı kural (message-names.ts).
 * Names inside a Turkish description, spelled as in an English file; the same rule as for the messages of the check.
 */
function englishNames(text: string): string {
  const lists = text.replace(/\(([\p{L}]+(?: · [\p{L}]+)+)\)/gu, (m, list: string) => {
    const names = list.split(" · ").map((w) => FIELDS.toEn.get(w));
    return names.every((w) => w !== undefined) ? `(${names.join(" · ")})` : m;
  });
  return nameAsInFile(lists, "tr", "en").replace(COMPOUND, (w) => TYPES.toEn.get(w) ?? w);
}

/** İngilizce bir açıklamanın içindeki adları projenin diline, tanı kimliklerini okuyanın diline çevirir. / Names inside an English description. */
export function namesInProse(text: string, v: Voice): string {
  if (v.lang !== "en") return v.names === "en" ? englishNames(text) : text;
  return text.replace(/[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*/gu, (word) => {
    const id = v.diagnostic(word);
    return id !== word ? id : v.names === "en" ? NAMES.get(word) ?? word : word;
  });
}

/**
 * Sözlüğün kural metinleri İngilizce adlarla yazılıdır; Türkçe projede ad dosyadaki gibi okunur. Alan adı yalnız kod aralığında ve
 * `(a · b · c)` sayımında, tip adı büyük harfiyle tanınır.
 * The rule texts of the dictionary use English names; in a Turkish project a name reads as in the file. A field is recognised only
 * inside code marks and in an `(a · b · c)` list, a type by its capital letter.
 */
function turkishNames(text: string): string {
  const field = (part: string): string => part.replace(/[A-Za-z][A-Za-z]*/gu, (w) => FIELDS.toTr.get(w) ?? TYPES.toTr.get(w) ?? w);
  return text
    .replace(/`([a-zA-Z]+): ([a-z-]+)`/gu, (m, f: string, value: string) => {
      const name = FIELDS.toTr.get(f);
      return name ? `\`${name}: ${canonicalOf(value, "value", name) ?? value}\`` : m;
    })
    .replace(/`[^`]*`/gu, field)
    .replace(/\(([a-zA-Z]+(?: · [a-zA-Z]+)+)\)/gu, (m, list: string) => (list.split(" · ").every((w) => FIELDS.toTr.has(w)) ? field(m) : m))
    .replace(/(?<![`\p{L}])\p{Lu}\p{Ll}[\p{L}]*(?![`\p{L}])/gu, (w) => TYPES.toTr.get(w) ?? (TYPES.toTr.has(w.replace(/s$/u, "")) ? `${TYPES.toTr.get(w.replace(/s$/u, ""))} nodes` : w))
    .replace(/(?<!\p{L})([Aa]) (?=[AEIOUİÖÜ]\p{Ll})/gu, "$1n ");
}

/** Yazım hatası için en yakın ad; denetimin önerisiyle aynı ölçü. / The nearest name for a misspelling, measured as in the advice of the check. */
export const nearestName = (word: string, names: string[], lang: Lang): string | undefined => enYakin(word, names, lang);

/** Aile adı: `yuzey` ↔ `surface`. / The name of a type family. */
export const familyName = (family: string, v: Voice): string => wordFor(family, "value", v.names, "aile");

/** Bir tipin şeması; Türkçe okuyan ve Türkçe proje için kanonun kendisidir. / The schema of a type; for a Turkish reader in a Turkish project the canon itself. */
export function schemaView(type: string, schema: unknown, v: Voice): unknown {
  if ((v.lang === "tr" && v.names === "tr") || schema === null || typeof schema !== "object") return schema;
  const s = schema as Node;
  const view: Node = {};
  for (const [key, value] of Object.entries(s)) view[key] = part(type, key, value, v);
  return view;
}

const strings = (value: Json, change: (s: string) => string): Json =>
  (Array.isArray(value) ? value.map((x) => strings(x, change)) : typeof value === "string" ? change(value) : value);
const entries = (value: Json, change: (key: string, item: Json) => [string, Json]): Json =>
  Object.fromEntries(Object.entries(value as Node).map(([k, x]) => change(k, x)));

/** "etkiler (kenar: …)" biçimindeki alan tarifi: ad ve açıklaması. / A field with its description in brackets. */
function fieldText(text: string, v: Voice): string {
  const [, name, rest] = /^([\p{L}\p{N}_]+)( \(.*)?$/su.exec(text) ?? [];
  if (name === undefined) return text;
  if (rest === undefined) return v.field(name);
  const levels = /^ \(([\p{L}]+(?:\|[\p{L}]+)+)\)$/u.exec(rest);
  if (levels) return `${v.field(name)} (${levels[1]!.split("|").map((x) => v.value(name, x)).join("|")})`;
  const described = v.prose("semaAlani", text, text);
  return v.field(name) + namesInProse(described.slice(described.indexOf(" (")), v);
}

function note(key: string, turkish: Json, v: Voice): Json {
  const english = NOTES[key];
  if (v.lang === "tr") return strings(turkish, (x) => namesInProse(x, v));
  if (!english) return turkish;
  return Array.isArray(turkish) ? turkish.map((tr, i) => v(String(tr), english[i] ?? String(tr))) : v(String(turkish), english[0]!);
}

/** `metin|liste` ↔ `text|list`; `kod` bir sözleşme türü değil, alan adıyla aynı kavramdır. / The kinds of a value. */
const kindText = (text: string, v: Voice): string => text.split("|").map((w) => (w === "kod" ? v.field(w) : wordFor(w, "contract", v.names))).join("|");

function part(type: string, key: string, value: Json, v: Voice): Json {
  switch (key) {
    case "zorunlu": case "opsiyonel": case "birindenBiri": case "enAzBiri": return strings(value, (x) => fieldText(x, v));
    case "enum": return entries(value, (field, list) => [v.field(field), strings(list, (x) => (x.startsWith("*") ? "*" + v.value(field, x.slice(1)) : v.value(field, x)))]);
    case "varsayilan": return entries(value, (field, x) => [v.field(field), v.value(field, String(x))]);
    case "tür": return entries(value, (field, x) => [v.field(field), kindText(String(x), v)]);
    case "kosullu": return (value as Node[]).map((c) => ({
      ...c, alan: v.field(String(c["alan"])), deger: v.value(String(c["alan"]), String(c["deger"])), gerekli: strings(c["gerekli"]!, v.field),
    }));
    case "bolumZorunlu": return strings(value, (x) => wordFor(x, "heading", v.names));
    case "dosyaZorunluTürler": case "dosyaMuafTürler": return strings(value, (x) => v.value("tür", v.type(x)));
    case "beyanZorunlu": return entries(value, (field, d) => [v.field(field), {
      ...(d as Node),
      ...("tanı" in (d as Node) ? { "tanı": v.diagnostic(String((d as Node)["tanı"])) } : {}),
      ...("düzey" in (d as Node) ? { "düzey": v.value("düzey", String((d as Node)["düzey"])) } : {}),
      not: note(`${type}.beyanZorunlu.${field}`, (d as Node)["not"] ?? null, v),
    }]);
    case "kural": return v.lang === "en" && v.names === "tr" ? turkishNames(namesInProse(v.prose("semaKural", type, String(value)), v)) : namesInProse(v.prose("semaKural", type, String(value)), v);
    case "not": case "yapisalKurallar": return note(`${type}.${key}`, value, v);
    default: return value;
  }
}

/** Şemanın metin yüzünde yapı anahtarları da okuyanın dilindedir. / In the text for a reader the structural keys are in their language too. */
const STRUCTURE: Readonly<Record<string, string>> = {
  zorunlu: "required", opsiyonel: "optional", birindenBiri: "oneOf", enAzBiri: "atLeastOneOf", enum: "values", varsayilan: "default", "tür": "kinds",
  kosullu: "conditional", bolumZorunlu: "requiredHeadings", belgeZorunlu: "documentRequired", "dosyaZorunluTürler": "fileRequiredFor", "dosyaMuafTürler": "noFileFor",
  beyanZorunlu: "declaration", kural: "rule", not: "note", yapisalKurallar: "structuralRules", koken: "origin",
};
const INNER: Readonly<Record<string, string>> = { alan: "field", deger: "value", gerekli: "required", dayanak: "basis", "tanı": "diagnostic", "düzey": "level", not: "note" };

export function schemaText(view: unknown, v: Voice): string {
  if (v.lang === "tr" || view === null || typeof view !== "object") return JSON.stringify(view, null, 2);
  const inner = (x: Json): Json => (x !== null && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).map(([k, y]) => [INNER[k] ?? k, y])) : x);
  return JSON.stringify(Object.fromEntries(Object.entries(view as Node).map(([key, x]) => [STRUCTURE[key] ?? key,
    key === "kosullu" ? (x as Json[]).map(inner) : key === "beyanZorunlu" ? entries(x, (f, d) => [f, inner(d)]) : x])), null, 2);
}
