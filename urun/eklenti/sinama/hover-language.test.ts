// ═══════════════════════════════════════════════════════════════════════════
// hover-language.test.ts — ipucu balonu iki dilde / the hover in both languages
//
//   Kural: cümle okuyanın, ad dosyanın dilindedir (IKD-EDT-A02).
//   The rule: sentences follow the reader, names follow the file.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { HEAD, SAMPLE, hover, names, open } from "./assist-fixture.ts";
import { wordFor, wordTable } from "../../cekirdek/src/vocabulary.ts";
import { KEYWORD_SUMMARY, VALUE_SUMMARY } from "../src/vocabulary-guide.ts";
import { KEYWORD_SUMMARY_TR, VALUE_SUMMARY_TR } from "../src/vocabulary-guide-tr.ts";
import { codeInLanguage, namesInLanguage } from "../src/file-words.ts";
import { VOCABULARY_DATA as WORDS } from "../../cekirdek/src/vocabulary-data.ts";
import { foreignWords } from "../../cekirdek/src/mixed-language.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { kodTanimlariTara } from "../src/ipucu-cekirdek.ts";

test("hover: her tip, kenar, alan ve değer İngilizce dosyada açılır ve adı dosyadaki gibi yazar", async () => {
  const missing: string[] = [], foreign: string[] = [];
  const check = async (label: string, line: string, word: string): Promise<void> => {
    const doc = open(HEAD + line);
    assert.ok(translateText(HEAD + line, "en").error === undefined, `${label}: fikstür ayrışmıyor`);
    const at = line.lastIndexOf(word);
    const md = await hover(doc, 1, at, "en");
    if (!md.split("\n")[0].includes(`**${word}**`)) missing.push(`${label}: ${md.split("\n")[0] || "boş"}`);
    const f = foreignWords(names(md), "en", [...SAMPLE, "kayit.json", "kayit.md"]);   // dosya adları / file names
    if (f.length) foreign.push(`${label}: ${f.join(", ")}`);
  };
  for (const [tr, en] of wordTable("type")!.toEn) await check(`tip ${tr}`, tr === "Kural" ? `${en} one( id: NOD-X )` : `${en}( id: NOD-X )`, en);
  for (const [tr, en] of wordTable("field")!.toEn) await check(`alan ${tr}`, `Step( id: NOD-X, ${en}: "x" )`, en);
  const scopes = WORDS.valueScope as Record<string, readonly string[]>;
  for (const field of Object.keys(WORDS.values)) {
    if (["tanı", "anlatır", "tipografi", "renkler"].includes(field)) continue;   // tanı kimlikleri ve harita anahtarları / diagnostic ids and map keys
    const type = (scopes[field] ?? ["*"])[0];
    for (const [tr, en] of wordTable("value", field)!.toEn) {
      if (/^\d|^[a-z]\d$/u.test(en) && en !== tr) continue;
      await check(`değer ${field}=${tr}`, `${type === "Kural" ? "Rule one" : type === "*" ? "Step" : wordFor(type, "type", "en")}( id: NOD-X, ${wordFor(field, "field", "en")}: ${en} )`, en);
    }
  }
  assert.deepEqual(missing, [], "bu sözcükler İngilizce dosyada balon açmıyor");
  assert.deepEqual(foreign, [], "bu balonlar İngilizce dosyada Türkçe ad gösteriyor");
});

test("hover: aynı sözcük rolüne göre anlatılır", async () => {
  const doc = open(`${HEAD}Decision( id: DEC-A, visibility: public, status: open, what: "x" )\nRule one( authority: constitution )`);
  assert.match(await hover(doc, 1, 34, "en"), /\*\*public\*\* — value of `visibility`/u);
  assert.match(await hover(doc, 1, 50, "en"), /\*\*open\*\* — value of `status`/u);
  assert.match(await hover(doc, 2, 22, "en"), /\*\*constitution\*\* — value of `authority`\n\nHighest/u);
});

test("hover: değer listesi içinde durulan tipin kendi değerleridir", async () => {
  const doc = open(`${HEAD}Decision( id: DEC-A, status: locked, what: "x" )`);
  const step = await hover(doc, 0, 28, "en"), decision = await hover(doc, 1, 29, "en");
  assert.match(step, /`pending` · `in-progress` · `done` · `unverified` · `blocked`$/u);
  assert.ok(decision.includes("`superseded`") && !decision.includes("in-progress"), decision);
});

test("hover: yarım kalmış dosyada da rol yazıldığı yerden okunur, dizgi içi susar", async () => {
  const doc = open(`${HEAD}Step( id: STP-TWO, status: done, what: "one step and a name"\nBlock( id: `);
  assert.match(await hover(doc, 1, 1, "en"), /\*\*Step\*\*/u);
  assert.match(await hover(doc, 1, 20, "en"), /\*\*status\*\*/u);
  assert.match(await hover(doc, 1, 28, "en"), /\*\*done\*\*/u);
  assert.equal(await hover(doc, 1, 45, "en"), "", "dizgi içindeki `step` insan metnidir");
});

test("hover: kod kartı tipin adını önündeki dosyanın dilinde yazar", async () => {
  assert.deepEqual(kodTanimlariTara('Decision( id: DEC-A,\n  what: "w", summary: "s", decision: "d" )\nRule safe( id: YAS-1 )'), [
    { kod: "DEC-A", satir: 0, tip: "Karar", ne: "w", hukum: "d", ozet: "s" },
    { kod: "YAS-1", satir: 2, tip: "Kural", ne: "", hukum: undefined, ozet: undefined },
  ]);
});

test("hover: Türkçe okuyan İngilizce dosyada Türkçe cümle ve dosyadaki adı görür", async () => {
  const doc = open(HEAD);
  assert.match(await hover(doc, 0, 20, "tr"), /^\*\*status\*\* — parametre\n\nDüğümün şu anki durumu\.\n\nTürkçesi: `durum`\n\nDeğerleri: `pending`/u);
  assert.match(await hover(doc, 0, 28, "tr"), /^\*\*pending\*\* — `status` değeri\n\nHenüz başlamadı\.\n\nTürkçesi: `beklemede`/u);
  assert.match(await hover(doc, 0, 1, "tr"), /\*\*Step\*\* — _plan_ ailesi/u);
});

test("hover: Türkçe okuyan alanı, değeri ve listeyi İngilizce okuyan kadar açık görür / the Turkish hover explains as much as the English one", async () => {
  const doc = open('Adım( kod: ADM-BIR, durum: beklemede, görev: "x", yetki: L1 )');
  assert.match(await hover(doc, 0, 21, "tr"), /^\*\*durum\*\* — parametre\n\nDüğümün şu anki durumu\.\n\nDeğerleri: `beklemede` · `geliştirmede`/u);
  assert.match(await hover(doc, 0, 28, "tr"), /^\*\*beklemede\*\* — `durum` değeri\n\nHenüz başlamadı\.\n\nDeğerler: `beklemede` · `geliştirmede`/u);
  assert.equal(await hover(doc, 0, 39, "tr"), "**görev** — parametre\n\nAdım'ın yapacağı iş — bağlam-konisi (orkestratör prompt üretir)\n\n🌍 Emoji eşdeğeri: `🛠️` — iki yazım aynı grafı üretir");
});

test("hover: iki dil aynı alanları ve değerleri açıklar / both languages explain the same fields and values", async () => {
  const keys = (guide: Readonly<Record<string, Readonly<Record<string, string>>>>): string[] => Object.entries(guide).flatMap(([field, texts]) => Object.keys(texts).map((v) => `${field}=${v}`)).sort();
  assert.deepEqual(keys(VALUE_SUMMARY_TR), keys(VALUE_SUMMARY));
  assert.deepEqual(Object.keys(KEYWORD_SUMMARY_TR).sort(), Object.keys(KEYWORD_SUMMARY).sort());
  const lower: string[] = [], silent: string[] = [];
  for (const [tr, en] of wordTable("field")!.toEn) {
    for (const [reader, word, line] of [["tr", tr, `Adım( kod: NOD-X, ${tr}: "x" )`], ["en", en, `${HEAD}Step( id: NOD-X, ${en}: "x" )`]] as const) {
      const at = line.split("\n").at(-1)!.lastIndexOf(`${word}:`), text = (await hover(open(line), line.split("\n").length - 1, at, reader)).split("\n\n")[1] ?? "";
      if (!text || text === "Projenin kendi alanı." || text === "A field of the project.") silent.push(`${reader} ${word}`);
      if (/^\p{Ll}/u.test(text)) lower.push(`${reader} ${word}: ${text}`);
    }
  }
  assert.deepEqual(silent, [], "bu alanlar anlatılmadan kaldı / fields without an explanation");
  assert.deepEqual(lower, [], "balon metni küçük harfle başlıyor / a hover text begins with a small letter");
});

test("hover: kuralın kapsamı tip ya da aile olunca balon ne anlama geldiğini söyler", async () => {
  const at = (line: string, word: string): [number, number] => [line.split("\n").length - 1, line.split("\n").at(-1)!.indexOf(word)];
  const type = `${HEAD}Rule one( scope: Endpoint, layer: intent )`, family = `${HEAD}Rule one( scope: agent )`, tur = "Kural bir( kapsam: Uç )", aile = "Kural bir( kapsam: etmen )";
  assert.equal(await hover(open(type), ...at(type, "Endpoint"), "en"), "**Endpoint** — value of `scope`\n\nThe rule applies to every `Endpoint`.");
  assert.match(await hover(open(family), ...at(family, "agent"), "en"), /\n\nThe rule applies to every type of the agent family\.$/u);
  assert.equal(await hover(open(tur), ...at(tur, "Uç"), "tr"), "**Uç** — `kapsam` değeri\n\nKural her `Uç` için geçerlidir.");
  assert.match(await hover(open(aile), ...at(aile, "etmen"), "tr"), /\n\nKural etmen ailesindeki her tip için geçerlidir\.$/u);
  assert.match(await hover(open(type), ...at(type, "layer"), "en"), /`intent` \(nobody can check it; its `what` goes into the prompt\)/u);
});

test("hover: İngilizce okuyanın Türkçe dosyasında kod aralıkları Türkçe kalır", async () => {
  const doc = open('Adım( kod: ADM-BIR, durum: beklemede, uygular: [ X ], otorite: anayasa )');
  assert.match(await hover(doc, 0, 21, "en"), /\*\*durum\*\* — field\n\nCurrent state\.\n\nValues: `beklemede` · `geliştirmede`/u);
  assert.match(await hover(doc, 0, 55, "en"), /`anayasa` › `politika` › `tercih`/u);
});

test("hover: İngilizce cümle Türkçe dosyada Türkçe, İngilizce dosyada İngilizce ad anar", async () => {
  // Cümle kataloğundan gelen ad da dosyanın dilindedir. / A name inside the sentence of the catalogue follows the file too.
  const turkish = open('Adım( kod: ADM-BIR, durum: beklemede, boyutlar: "x", gerekçe: "y" )\n--> ADM-IKI'), english = open(`Step( id: STP-ONE, status: pending, dimensions: "x", rationale: "y" )\n--> STP-TWO`);
  assert.match(await hover(turkish, 0, 1, "en"), /\bAdım\b/u);
  assert.doesNotMatch(await hover(turkish, 0, 1, "en"), /\bStep\b/u);
  assert.match(await hover(turkish, 0, 40, "en"), /Weights of the Değerlendirme:/u);
  assert.match(await hover(english, 0, 38, "en"), /Weights of the Eval:/u);
  assert.match(await hover(turkish, 1, 1, "en"), /short for `besler: ID`/u);
  assert.match(await hover(english, 1, 1, "en"), /short for `feeds: ID`/u);
});

test("kod aralığı: alan, değer, koşul ve sözleşme sözcüğü çevrilir; kullanıcının adı ve dizgisi kalır", () => {
  const en = (code: string, field?: string): string => codeInLanguage(code, "en", field);
  assert.equal(en("görünür: yaş >= 18 ve değil kilitli"), "visible: yaş >= 18 and not locked");
  assert.equal(en("Tip Ad( aile:, içerir:, renk: ){ ne: }"), "Type Ad( family:, contains:, color: ){ what: }");
  assert.equal(en('rota: "/giris"'), 'route: "/giris"');
  assert.equal(en('eposta: "metin · zorunlu · eposta-biçimi"'), 'eposta: "text · required · email"');
  assert.equal(en("TR · AB · ABD · küresel", "yargıAlanı"), "TR · EU · US · global");
  assert.equal(en("bağla: DRM-OTURUM.hatırla"), "bind: DRM-OTURUM.hatırla");
  assert.equal(codeInLanguage("visible: age >= 18 and not x", "tr"), "görünür: age >= 18 ve değil x");
  assert.equal(namesInLanguage("Metin `ve` düz ve\n```\nve ‹ne-zaman›\n```", "en"), "Metin `and` düz ve\n```\nve ‹when-to-use›\n```");
});
