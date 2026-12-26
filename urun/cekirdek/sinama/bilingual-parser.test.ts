// bilingual-parser.test.ts — ayrıştırıcının iki dili tanıması (IKD-DIL-A02) / the parser reads both languages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ayristir, parseWithWords } from "../src/ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "../src/belirtec.ts";
import { agacYüz } from "../src/agac.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { dugumMuhru, ebediEnvanter, ebediTanilar, muhurTanilari } from "../src/kuralci.ts";
import type { EbediKilit } from "../src/kuralci.ts";
import { yalınla, yamlYüz } from "../src/prizma.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { translateText } from "../src/translate-text.ts";
import { KEYWORDS, writtenForm } from "../src/vocabulary.ts";
import type { Deger, Dugum, Program } from "../src/sozdizim.ts";
import { everyWord, meaning } from "./bilingual-fixture.ts";

const parse = (source: string): Program => ayristir(belirtecle(source));
const first = (source: string): Dugum => parse(source).bildirimler[0]!;
const same = (turkish: string, english: string): void => {
  assert.equal(meaning(parse(english)), meaning(parse(turkish)));
  assert.deepEqual(yalınla(parse(english)), yalınla(parse(turkish)), "yansıma yüzü written taşımaz / the projection has no written");
};

test("sözlükteki her sözcük iki dilde aynı ağacı verir / every word gives the same tree in both languages", () => {
  same(everyWord("tr"), everyWord("en"));
  assert.equal(parse(everyWord("tr")).language, "tr");
  assert.equal(parse(everyWord("tr")).votes?.en, 0, "Türkçe metinde İngilizce oy yoktur");
  assert.equal(parse(everyWord("en")).language, "en");
  assert.equal(parse(everyWord("en")).votes?.tr, 0);
});

test("Phase/Faz, task/görev, status: pending/durum: beklemede aynı şeydir / the three plain examples", () => {
  same(`Faz( kod: F, ad: "x" ) { Adım( kod: A, durum: beklemede, bağımlı: [ B ] ) { görev: "g" --> C } }`,
    `Phase( id: F, name: "x" ) { Step( id: A, status: pending, dependsOn: [ B ] ) { task: "g" --> C } }`);
});

test("written yalnız yazım farklıysa dolar / written is present only when the spelling differs", () => {
  assert.doesNotMatch(JSON.stringify(parse(everyWord("tr"))), /"written/u);
  const step = first(`Step( id: A, durum: done )`);
  assert.equal(step.ad, "Adım");
  assert.equal(step.written, "Step");
  assert.deepEqual(step.parametreler.map((p) => [p.ad, p.written, p.deger.metin, p.deger.written]),
    [["kod", "id", "A", undefined], ["durum", undefined, "tamamlandı", "done"]]);
  assert.equal("written" in first(`Model( kod: M )`), false, "iki dilde aynı sözcük / a word equal in both languages");
});

test("kullanıcının anahtarları çevrilmez / keys of the user are never translated", () => {
  const source = `Sözleşme( kod: S, alanlar: { name: metin, status: { type: text, required: yes }, id: { tür: sayı } }, istek: { task: text, owner: { name: number } }, yanıt: { kod: metin } )
    Proje( kod: P, terimler: { Step: "x", ad: "y" }, raflar: { phase: "p/" }, hatalar: { open: "z" } )`;
  const [contract, project] = parse(source).bildirimler;
  const map = (n: Dugum, field: string): string[] => n.parametreler.find((p) => p.ad === field)!.deger.ciftler!.map((c) => c.ad);
  assert.deepEqual(map(contract!, "alanlar"), ["name", "status", "id"]);
  assert.deepEqual(map(contract!, "istek"), ["task", "owner"]);
  assert.deepEqual(map(contract!, "yanıt"), ["kod"]);
  assert.deepEqual(map(project!, "terimler"), ["Step", "ad"]);
  assert.deepEqual(map(project!, "raflar"), ["phase"]);
  assert.deepEqual(map(project!, "hatalar"), ["open"]);
  const status = contract!.parametreler[1]!.deger.ciftler![1]!.deger;
  assert.deepEqual(status.ciftler!.map((c) => [c.ad, c.deger.metin]), [["tür", "metin"], ["zorunlu", "evet"]]);
  const owner = contract!.parametreler[2]!.deger.ciftler![1]!.deger;
  assert.deepEqual(owner.ciftler!.map((c) => [c.ad, c.deger.metin]), [["name", "sayı"]]);
});

test("dilin kendi harita anahtarları iki dilde yazılır / map keys of the language", () => {
  same(`Proje( kod: P, kişiler: [ { hitap: "A", rol: kurucu, sorumluluk: "x" } ] ) Tema( kod: T, renkler: { birincil: "#000" }, tipografi: { başlık1: "x" } )`,
    `Project( id: P, people: [ { displayName: "A", role: founder, responsibility: "x" } ] ) Theme( id: T, colors: { primary: "#000" }, typography: { heading1: "x" } )`);
});

test("kapalı değer tipe bağlıdır / a closed value depends on the type", () => {
  const run = (source: string): string | undefined => first(source).parametreler[0]!.deger.metin;
  assert.equal(run(`Run( decision: accept )`), "kabul");
  assert.equal(run(`Decision( decision: accept )`), "accept", "serbest metin alanı / a free field");
  assert.equal(run(`Step( name: open )`), "open");
  assert.equal(run(`Step( status: "done" )`), "tamamlandı", "tırnaklı tam sözcük değerdir / the exact word in quotes is the value");
  assert.equal(run(`Step( status: "done today" )`), "done today");
});

test("seçici genel, tip ve aile adını iki dilde alır / the selector takes global, a type or a family", () => {
  same(`Kural a( kapsam: [ genel, Adım, etmen, POL-X ], tanı: [ bilinmeyen-tip ] )`, `Rule a( scope: [ global, Step, agent, POL-X ], diagnostics: [ unknown-type ] )`);
});

test("evet ve hayır her alanda okunur, haritada kullanıcınındır / yes and no are read on every field", () => {
  same(`Adım( kod: A, ebedi: evet, dayanaksız: hayır )`, `Step( id: A, immutable: yes, noBasis: no )`);
  assert.equal(first(`Ayar( kod: A, değerler: { sesli: no } )`).parametreler[1]!.deger.ciftler![0]!.deger.metin, "no");
});

test("koşul dili iki dilde aynıdır / the condition language is the same", () => {
  same(`Kural a( azami: 40, süre: 5, koşul: adım.durum == geliştirmede ve değil adım.görev veya kod.uzunluk <= azami )`,
    `Rule a( azami: 40, duration: 5, condition: step.status == in-progress and not step.task or id.length <= azami )`);
  same(`Kural a( koşul: görev )`, `Rule a( condition: task )`);
  same(`Kural a( süre: 5, koşul: çıktı.güven >= süre )`, `Rule a( duration: 5, condition: output.güven >= duration )`);
  same(`Kural a( koşul: tamamlandı == adım.durum )`, `Rule a( condition: done == step.status )`);
  assert.equal(meaning(parse(`Rule a( condition: step.status == "done" )`)), meaning(parse(`Kural a( koşul: adım.durum == "tamamlandı" )`)));
  same(`Kural a( koşul: uç.yetki == herkese )`, `Rule a( condition: endpoint.access == public )`);
  const path = first(`Rule a( condition: step.status == done )`).parametreler[0]!.deger.sol!;
  assert.equal(path.metin, "adım.durum");
  assert.equal(writtenForm(path), "step.status");
});

/** İki yazım aynı ağacı verir ve biri ötekine çevrilir. / Both spellings give the same tree and one translates into the other. */
const twins = (turkish: string, english: string): void => {
  same(turkish, english);
  assert.equal(translateText(turkish, "en").text, english);
  assert.equal(translateText(english, "tr").text, turkish);
};

test("koşulun her biçimi bütünüyle çevrilir / every form of a condition is translated completely", () => {
  const condition = (tr: string, en: string): void => twins(`Kural a( süre: 5, koşul: ${tr} )`, `Rule a( duration: 5, condition: ${en} )`);
  condition("değil adım.durum == tamamlandı", "not step.status == done");
  condition("değil fikir.tür != Kod", "not idea.kind != Code");
  condition("adım.durum == beklemede veya geliştirmede", "step.status == pending or in-progress");
  condition("adım.durum == beklemede veya geliştirmede veya değil tamamlandı ve görev", "step.status == pending or in-progress or not done and task");
  condition("adım.durum == (beklemede veya bloklu)", "step.status == (pending or blocked)");
  condition("(adım.durum == beklemede veya bloklu) ve değil (görev)", "(step.status == pending or blocked) and not (task)");
  condition("adım.durum == [ beklemede, bloklu ]", "step.status == [ pending, blocked ]");
  condition("[ beklemede, bloklu ] == durum", "[ pending, blocked ] == status");
  condition("adım.durum == tamamlandı ve evet", "step.status == done and yes");
  condition("boş", "empty");
  condition("görev.uzunluk * 2 <= süre", "task.length * 2 <= duration");
  twins(`Ekran( kod: E, açılmaKoşulu: adım.durum == tamamlandı )`, `Screen( id: E, opensWhen: step.status == done )`);
});

test("düğüm.alan, kapsamdaki her düğümü anlatır / node.field names any node of the scope", (t) => {
  // Çift sözlüktedir; sözlük onu taşımıyorsa ad olduğu gibi kalır. / The pair lives in the dictionary; without it the name stays as written.
  if (!KEYWORDS.toEn.has("düğüm")) { t.skip("sözlükte düğüm ↔ node yok / the dictionary has no such pair"); return; }
  twins(`Kural a( koşul: düğüm.durum == tamamlandı )`, `Rule a( condition: node.status == done )`);
});

test("Rule( ve Type( kullanıcının kendi tipidir / Rule( and Type( are types of the user", () => {
  const own = `Tip Rule( ne: "x" ) Rule( kod: A ) Faz( kod: F ) { Type( kod: B ) Rule( kod: C ) }`;
  const [definition, rule, phase] = parse(own).bildirimler;
  assert.deepEqual([definition!.tur, definition!.ad, rule!.tur, rule!.ad], ["tipTanım", "Rule", "widget", "Rule"]);
  assert.deepEqual(phase!.cocuklar.map((c) => [c.tur, c.ad]), [["widget", "Type"], ["widget", "Rule"]]);
  twins(own, `Type Rule( what: "x" ) Rule( id: A ) Phase( id: F ) { Type( id: B ) Rule( id: C ) }`);
  assert.throws(() => parse(`Kural( kod: A )`), SozDizimHatasi, "Türkçe anahtar sözcük eskisi gibidir / the Turkish keyword is as before");
});

test("istek ve yanıt içinde alanın uzun yazımı da çevrilir / the long form of a field in request and response", () => {
  twins(`Sözleşme( kod: S, istek: { eposta: { tür: metin, zorunlu: evet, enÇok: 80, name: "x" } }, yanıt: { iç: { ad: { tür: sayı } } } )`,
    `Contract( id: S, request: { eposta: { type: text, required: yes, max: 80, name: "x" } }, response: { iç: { ad: { type: number } } } )`);
  // `tür` burada kullanıcının alanıdır. / Here `tür` is a field of the user.
  twins(`Sözleşme( kod: S, istek: { tür: metin, adres: { tür: metin, sokak: metin } } )`, `Contract( id: S, request: { tür: text, adres: { tür: text, sokak: text } } )`);
});

test("tırnaklı değer yansımada yazarın metnidir / a quoted value is the author's text in the projection", () => {
  const face = yamlYüz(`Profil( kod: P, rol: "founder", durum: "open", tür: "reference" )`);
  assert.match(face, /rol: founder\n\s*durum: open\n\s*tür: reference/u);
  // Karar ise anlamla verilir. / A decision still follows the meaning.
  assert.match(agacYüz(`Project( id: P, name: "p" ) { Shelf( id: R, stability: "fixed" ) }`), /R .*\[/u);
});

test("çok uzun koşul zinciri yığını taşırmaz, iç içe ayraç yerini söyler / a very long chain does not overflow the stack", () => {
  const chain = Array.from({ length: 50_000 }, () => "adım.durum == bloklu").join(" ve ");
  assert.equal(parse(`Kural a( koşul: ${chain} )`).votes?.tr, 200_001);
  const deep = `Kural a( koşul: ${"(".repeat(100_000)}görev`;
  assert.throws(() => parse(deep), (e: unknown) => e instanceof SozDizimHatasi && e.sutun > 100 && e.votes?.tr === 1);
});

test("not, and, or işleç değilken ad kalır / not, and, or stay names when they are not operators", () => {
  const step = first(`Adım( kod: A, not: "n", ilgili: not, x: [ or, and ] ) { not: "m" }`);
  assert.deepEqual(step.parametreler.map((p) => p.ad), ["kod", "not", "ilgili", "x"]);
  assert.equal(step.parametreler[2]!.deger.metin, "not");
  assert.deepEqual(step.parametreler[3]!.deger.ogeler!.map((o) => o.metin), ["or", "and"]);
  assert.equal(step.ozellikler[0]!.ad, "not");
});

test("virgülsüz gövdede not bir değer, or( ve and( bir çocuktur / in a body without commas", () => {
  const body = (text: string): [string[], string[]] => {
    const step = first(`Adım( kod: A ) { ${text} }`);
    return [step.ozellikler.map((p) => `${p.ad}=${p.deger.metin ?? p.deger.tur}`), step.cocuklar.map((c) => c.ad)];
  };
  assert.deepEqual(body(`etiket: not\n ad: "x"`), [["etiket=not", "ad=x"], []]);
  assert.deepEqual(body(`etiket: not\n Adım( kod: B )`), [["etiket=not"], ["Adım"]]);
  assert.deepEqual(body(`etiket: not\n çağır B`), [["etiket=not"], ["B"]]);
  assert.deepEqual(body(`etiket: not\n --> B`), [["etiket=not", "besler=B"], []]);
  assert.deepEqual(body(`besler: X\n or( kod: B )\n and()`), [["besler=X"], ["or", "and"]]);
  assert.deepEqual(body(`besler: X\n not( kod: B )`), [["besler=X"], ["not"]]);
  same(`Kural a( koşul: ad veya (görev) ve değil (kod) ve değil\n görev ve değil değil (kod) )`, `Rule a( condition: name or (task) and not (id) and not\n task and not not (id) )`);
});

test("@seal ve @mühür aynı pini taşır / @seal and @mühür carry the same pin", () => {
  same(`çağır ANA @mühür:3f2a`, `call ANA @seal:3f2a`);
  const node = first(`call ANA @seal:3f2a`);
  assert.equal(node.writtenKeyword, "call");
  assert.equal(node.parametreler[0]!.written, "seal");
  assert.throws(() => parse(`çağır ANA @pin:3f2a`), SozDizimHatasi);
});

test("kullanıcının tipi adını korur, yerleşik tipi yeniden tanımlayan ad iki dilde aynıdır / types defined by the user", () => {
  const own = parse(`Type Customer( id: C, what: "x" ) Customer( id: C1, name: "A", status: done )`);
  assert.deepEqual(own.bildirimler.map((d) => [d.tur, d.ad]), [["tipTanım", "Customer"], ["widget", "Customer"]]);
  assert.equal(own.bildirimler[1]!.parametreler[2]!.deger.metin, "tamamlandı", "ortak alan her tipte aynıdır / a shared field");
  same(`Tip Kart( ne: "x" ) Kart( kod: K )`, `Type Card( what: "x" ) Card( id: K )`);
  assert.equal(first(`Rule Step( id: K )`).ad, "Step", "kuralın adı kullanıcınındır / the name of a rule belongs to the user");
});

test("bilinmeyen sözcük yazıldığı gibi kalır / an unknown word stays as written", () => {
  const node = first(`Widgetish( colour: teal, durum: sunny )`);
  assert.deepEqual([node.ad, ...node.parametreler.flatMap((p) => [p.ad, p.deger.metin])], ["Widgetish", "colour", "teal", "durum", "sunny"]);
  assert.doesNotMatch(JSON.stringify(node), /"written/u);
});

test("emoji yazımı oy vermez ve written alanında durur / emoji keeps its spelling and never votes", () => {
  const program = parse(`🍃( 🆔: A, 🚦: ⏳ )`);
  const step = program.bildirimler[0]!;
  assert.deepEqual([step.ad, step.written], ["Adım", "🍃"]);
  assert.deepEqual(step.parametreler.map((p) => [p.ad, p.written, p.deger.metin, p.deger.written]), [["kod", "🆔", "A", undefined], ["durum", "🚦", "beklemede", "⏳"]]);
  assert.deepEqual(program.votes, { tr: 0, en: 0 });
  assert.equal(program.language, undefined);
});

/** Ağaçtaki her sözcüğün konumunda dosyada o yazım durmalıdır. / At every position the file holds exactly that word. */
function checkPositions(source: string): number {
  const lines = source.split("\n");
  let count = 0;
  const at = (line: number, column: number, word: string): void => {
    count++;
    assert.equal(lines[line - 1]!.slice(column - 1, column - 1 + word.length), word, `${line}:${column}`);
  };
  const value = (d: Deger): void => {
    if (d.tur === "kod" || d.tur === "erişim" || d.tur === "sayı") at(d.satir, d.sutun, writtenForm(d));
    if (d.tur === "metin" && lines[d.satir - 1]![d.sutun - 1] === '"') at(d.satir, d.sutun + 1, writtenForm(d));
    if (d.dugum) node(d.dugum);
    d.ogeler?.forEach(value);
    for (const c of d.ciftler ?? []) { at(c.satir, c.sutun, writtenForm(c)); value(c.deger); }
    if (d.sol) value(d.sol);
    if (d.sag) value(d.sag);
  };
  const node = (n: Dugum): void => {
    at(n.satir, n.sutun, n.tur === "widget" ? writtenForm(n) : n.writtenKeyword ?? { çağır: "çağır", tipTanım: "Tip", kuralTanım: "Kural" }[n.tur]);
    for (const p of [...n.parametreler, ...n.ozellikler]) {
      if (lines[p.satir - 1]![p.sutun - 1] === "@") at(p.satir, p.sutun + 1, writtenForm(p));
      else { at(p.satir, p.sutun, writtenForm(p)); value(p.deger); }
    }
    n.cocuklar.forEach(node);
  };
  parse(source).bildirimler.forEach(node);
  for (const w of parseWithWords(belirtecle(source)).words) at(w.line, w.column, w.written);
  return count;
}

test("satır ve sütun dosyadaki sözcüğü gösterir: Türkçe, İngilizce, karışık / positions point at the word", () => {
  assert.ok(checkPositions(everyWord("tr")) > 1000);
  assert.ok(checkPositions(everyWord("en")) > 1000);
  const tr = everyWord("tr").split("\n"), en = everyWord("en").split("\n");
  const mixed = tr.map((line, i) => (i % 2 ? line : en[i])).join("\n");
  checkPositions(mixed);
  assert.equal(meaning(parse(mixed)), meaning(parse(everyWord("tr"))), "karışık dosya geçerlidir / a mixed file is legal");
});

test("belirteç dizisi değişmez / the token list is never changed", () => {
  const tokens = belirtecle(everyWord("en"));
  const before = JSON.stringify(tokens);
  assert.equal(meaning(ayristir(tokens)), meaning(ayristir(tokens)));
  assert.equal(JSON.stringify(tokens), before);
});

test("deponun Türkçe dosyalarının ağacı bugünkü ağaçtır / Turkish files of the repository keep today's tree", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const files = execFileSync("git", ["-C", root, "ls-files", "-z", "*.sar"], { encoding: "utf8" }).split("\0").filter(Boolean);
  let read = 0;
  for (const file of files) {
    let program: Program;
    try { program = parse(readFileSync(root + file, "utf8")); } catch { continue; }
    read++;
    if (program.language === "en") continue;                     // İngilizce şablon / an English template
    // Yazım taşımayan ağaç, her adın belirteçteki sözcük olduğunu söyler: eski ayrıştırıcının ağacı.
    // A tree without `written` holds the word of every token: exactly the tree of the old parser.
    assert.doesNotMatch(JSON.stringify(program), /"written/u, file);
  }
  assert.ok(read > 100, `yalnız ${read} dosya okundu`);
});

test("adı yazılmamış kural ne eksik olduğunu söyler / a rule without its name says what is missing", () => {
  const snf = siniflamaYukle(fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)));
  const advice = (source: string): string | undefined => dogrula(parse(source), snf).find((t) => t.kod === "bilinmeyen-tip")?.oneri;
  assert.match(advice(`Rule( id: A, what: "x" )`)!, /"Rule name"/u);
  assert.equal(advice(`Tip Rule( ne: "x" ) Rule( kod: A, ne: "y" )`), undefined, "tanımlı tip geçerlidir / a defined type is valid");
});

// ── DİLDEN ÖNCE ATILMIŞ MÜHÜRLER / SEALS MADE BEFORE THE SECOND LANGUAGE ─────
//   Kilit ve pinler e39462c sürümünün kendi çıktısıdır; o sürüm İngilizce sözcük bilmiyordu.
//   The lock and the pins are the output of version e39462c, which knew no English word.

const OLD_FILE = `Kural sıra( kod: KRL-1, otorite: anayasa, katman: niyet, kapsam: Adım, ebedi: evet, ne: "n", koşul: commit.message.length <= 72, ihlal: "x", düzey: hata )
Kural açık( kod: KRL-2, otorite: anayasa, katman: niyet, kapsam: [ genel, Step ], ebedi: evet, ne: "n", koşul: test.passed ve screen.title == "open", ihlal: "x", severity: high )
Kural eski( kod: KRL-3, otorite: anayasa, katman: niyet, kapsam: Step, ebedi: evet, ne: "n", koşul: adım.message != done, ihlal: "x", düzey: error )
Kişi( kod: KSI-1, ad: "Awa", rol: founder, durum: "open", owner: next )
`;
const OLD_LOCK: EbediKilit = {
  not: "", muhurlenme: "2026-12-26",
  kurallar: {
    "KRL-1": `anayasa | ebedi | niyet | Adım | "n" | (commit.message.length <= 72) | "x" | hata`,
    "KRL-2": `anayasa | ebedi | niyet |  | "n" | (test.passed ve (screen.title == "open")) | "x" | `,
    "KRL-3": `anayasa | ebedi | niyet | Step | "n" | (adım.message != done) | "x" | error`,
  },
};
const OLD_PINS: Readonly<Record<string, string>> = { "KRL-1": "4b83620abc56", "KRL-2": "6179bff8b60c", "KRL-3": "1a4c0e8c1135", "KSI-1": "4e4ad3b10f00" };

const altered = (source: string, lock = OLD_LOCK): string[] =>
  ebediTanilar(ebediEnvanter(new Map([["a.sar", parse(source)]])), lock).map((f) => `${f.tani.kod} ${/KRL-\d/u.exec(f.tani.mesaj)?.[0]}`);
const broken = (source: string, pins = OLD_PINS): number =>
  muhurTanilari(new Map([["a.sar", parse(source)], ["b.sar", parse(Object.entries(pins).map(([id, pin]) => `çağır ${id} @mühür:${pin}`).join("\n"))]])).length;

test("dokunulmamış proje güncellemeden sonra temiz kalır / an untouched project stays clean after the update", () => {
  assert.deepEqual(altered(OLD_FILE), []);
  assert.equal(broken(OLD_FILE), 0);
});

test("eski mühür çevrilen dosyada da geçerlidir / an old seal also holds in the translated file", () => {
  const file = OLD_FILE.replace(", severity: high", "");
  const english = translateText(file, "en").text;
  assert.match(english, /condition: step\.message != done/u);
  assert.deepEqual(altered(english), []);
});

test("gerçek değişiklik iki dilde de yakalanır / a real change is caught in both languages", () => {
  const edits: [string, string][] = [["<= 72", "<= 73"], ["commit.message", "commit.text"], ["message.length", "message.count"], ["düzey: hata", "düzey: uyarı"], [`ne: "n", koşul: commit`, `ne: "N", koşul: commit`]];
  for (const [from, to] of edits) {
    assert.ok(OLD_FILE.includes(from), from);
    const changed = OLD_FILE.replace(from, to);
    assert.deepEqual(altered(changed), ["ebedi-ihlal KRL-1"], to);
    assert.deepEqual(altered(translateText(changed.replace(", severity: high", ""), "en").text), ["ebedi-ihlal KRL-1"], `en: ${to}`);
    assert.equal(broken(changed), 1, to);
  }
});

test("yeni mühür asıl adlarla atılır ve çeviriden etkilenmez / a new seal uses canonical names and survives a translation", () => {
  const lock = (source: string): EbediKilit => ({ ...OLD_LOCK, kurallar: Object.fromEntries([...ebediEnvanter(new Map([["a.sar", parse(source)]]))].map(([id, e]) => [id, e.imza])) });
  const english = translateText(OLD_FILE, "en").text;
  assert.deepEqual(lock(english), lock(OLD_FILE));
  assert.deepEqual(altered(english, lock(OLD_FILE)), []);
  const pins = Object.fromEntries(parse(OLD_FILE).bildirimler.map((d) => [d.parametreler[0]!.deger.metin!, dugumMuhru(d)]));
  assert.equal(broken(english, pins), 0);
});
