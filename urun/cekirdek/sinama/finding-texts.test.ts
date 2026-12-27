// ═══════════════════════════════════════════════════════════════════════════
// finding-texts.test.ts — İngilizce tanı metinlerinin dili / the language of the English findings
//   Sayı alan her cümle 1 ile de doğru okunur; iç geçmiş, İngiliz yazımı ve kaba çeviri geri gelmez.
//   Every sentence with a number is right for 1 too; inner history, British spelling and word-for-word translation stay out.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";

import { nameAsInFile } from "../src/message-names.ts";
import * as M from "../src/tani-metinleri.ts";

const LISTS = new Set(["adlar", "dosyalar", "takımlar", "hedefTakımları", "eksikler", "izinli", "aileler", "projeler", "örnekler", "zincir", "gizli", "ebeveynler", "bölümler", "bolumler", "alanlar", "türler", "evsiz", "kapilar", "duzeyler", "oncul", "cozulmeyen", "eksik", "isler"]);
const FLAGS = ["özet", "kök", "önyüz", "tarihsel", "klasor", "fazAltında"];
const KINDS = new Set(Object.keys(M.KUSUR_YAN_CUMLELERI));

/** Bütün İngilizce metinler, sayılar `n` iken. / All English texts with every number set to `n`. */
function texts(n: number, faces: ReadonlyArray<"mesaj" | "oneri"> = ["mesaj", "oneri"]): Array<readonly [string, string]> {
  const out: Array<readonly [string, string]> = [];
  const source = (branch: Record<string, unknown>) => new Proxy(branch, { get: (given, key) => {
    const name = String(key);
    if (name in given) return given[name];
    if (FLAGS.includes(name) || name === "hedefYok" || name === "sonlanmaYok") return false;
    return LISTS.has(name) ? ["NODE-A"] : /^(?:say[ıi]|toplam|sınır|açık|acik|gövde|artan|gün|kapsamda|adımSayısı|evsizSayi|acilis|kapanis|fazdan|kat|üstKat|beklenen|islerSayi|gösterilen|kararlaşmış)$/u.test(name) ? n : "NODE-A";
  } }) as M.TaniBaglami;
  const cases = [{}, ...FLAGS.map((flag) => ({ [flag]: true })), ...[...KINDS, "sıra", "ad", "çelişki", "daraltmıyor", "otorite", "arşiv", "silinmiş", "biçim", "mod", "kanıtsız", "tek-katman", "girişsiz-dizin"].map((kusur) => ({ kusur }))];
  const catalogues = { new: M.TANI_METINLERI_EN, old: M.ONCEKI_TANI_METINLERI_EN, root: M.KOK_YUZEYI_METINLERI_EN };
  for (const [name, catalogue] of Object.entries(catalogues)) for (const [id, text] of Object.entries(catalogue)) for (const branch of cases) {
    for (const face of faces) { const said = text[face]?.(source(branch)); if (said) out.push([`${name}:${id}`, nameAsInFile(said, "en", "en")]); }
  }
  for (const [id, text] of Object.entries(M.ORTAK_TANI_METINLERI_EN)) out.push([id, nameAsInFile(text(source({ toplam: n + 3, sınır: 3 })), "en", "en")]);
  return out;
}

test("numbers: every English text is right when the number is one", () => {
  const wrong = [...new Set(texts(1).flatMap(([, text]) => {
    const hit = /(?<![\d.,:/§[-])\b1 (?:[a-z-]+ )?(?:open )?(?:[A-Z]?[a-z]+(?:s|ies)|are|have|nodes)\b(?!:)|\b1 [A-Za-z]+ (?:are|have|do)\b|\((?:s|ies)\)/u.exec(text);
    return hit && !/^1 (?:more is|is|line is|file belongs|rule applies|has|does|warnings|errors|less|across)/u.test(hit[0]) ? [text.slice(hit.index, hit.index + 60)] : [];
  }))];
  assert.deepEqual(wrong, []);
  const three = texts(3).map(([, text]) => text);
  assert.ok(three.some((text) => text.includes("3 Steps are still open")));
  assert.deepEqual([...new Set(three.filter((text) => /\b[A-Z][a-z]+ nodes\b/u.test(text)))], [], "types get their plural");
});

test("examples: a decision has the prefix of the language of the file", () => {
  for (const id of ["halefsiz-revize", "dayanaksız-kural", "politika-dayanaksız"]) for (const reader of ["tr", "en"] as const) {
    const advice = M.taniDilineCevir(M.eskiTani(id, "uyarı", { kod: "RUL-1", kimlik: "DEC-1" }, {}), reader, "en").oneri ?? "";
    assert.match(advice, /(?:basedOn|supersededBy): DEC-…/u, `${reader} ${id}`);
    assert.doesNotMatch(advice, /K-nn|K-XX|KRR-|"DEC-/u, `${reader} ${id}`);
  }
});

test("English findings: no inner history, no word-for-word translation, American spelling", () => {
  const BANNED = /\b(?:MIM|DIL|TIP|ORK|FEL|YUZ|HZL|OGR)-[\dB][\w.]*\)|K-nn|K-XX|HZL-|\bchef\b|\bcone\b|ownerless|fall silent|on track|\bETERNAL\b|\b[Ee]ternal\b|enforcement regime|\bregime\b|bottom|catalogue|neighbourhood|judgement|[Ss]ynchronise|\baudit(?:s|ing)?\b(?! ID)|<directory>|[Ff]ront-?[ ]?[Ee]nd\b(?<!Frontend|frontend|FRONTEND)|[Bb]ack[- ][Ee]nd|must be UNIQUE|cannot lie|\bborn\b|The old system|YOU SPECIFIED|tani-sicili/u;
  const found = [...new Set(texts(2).filter(([id]) => id !== "new:ilgili-önek-geçersiz").flatMap(([id, text]) => { const hit = BANNED.exec(text); return hit ? [`${id}: ${hit[0]} — ${text.slice(Math.max(0, hit.index - 40), hit.index + 40)}`] : []; }))];
  assert.deepEqual(found, []);
});

test("the last sentence of a message has a meaning alone, because the Signals tab lifts it into the heading of the group", () => {
  const torn = texts(2, ["mesaj"]).flatMap(([id, text]) => {
    const sentences = text.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}`"'(])/u), last = sentences.at(-1)!;
    return sentences.length > 1 && /^(?:It|Its|They|Their|That|This|These|Those|There)\b|\b(?:between them|until then|the own one)\b|\bexactly one\./u.test(last) ? [`${id}: ${last}`] : [];
  });
  assert.deepEqual([...new Set(torn)], []);
  const unmeasured = M.ONCEKI_TANI_METINLERI_EN["kırık-referans"]!.mesaj({ kusur: "ad-alanı-ölçülemez", kenar: "bağımlı", hedef: "X/ADM-A", adAlani: "X" });
  assert.match(unmeasured, /, so it is not counted as broken\.$/u);
  assert.doesNotMatch(unmeasured, /[.!?]\s/u);
});
