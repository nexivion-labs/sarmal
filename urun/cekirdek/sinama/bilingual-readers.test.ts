// bilingual-readers.test.ts — ham metin ve tırnak içi küçük diller / raw text and quoted mini languages (IKD-DIL-A02)
//
//   Ayrıştırıcının görmediği yerler: dosya mührü, klasör adı, durma koşulu, sözleşme metni, belge başlığı, tarih,
//   doğruluk sözcüğü, yorum işareti ve kök dosyanın evresi. Her satır Türkçe ve İngilizce yazımla aynı sonucu verir.
//   Places the parser does not see. Every case gives the same result in the Turkish and in the English spelling.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { beceriKartiBul } from "../src/beceri-karti.ts";
import { belirtecle } from "../src/belirtec.ts";
import { dagKur } from "../src/dag.ts";
import * as D from "../src/denetci.ts";
import { denetimKos } from "../src/denetim.ts";
import { dogrula, ilkKarakterBicimi } from "../src/dogrulayici.ts";
import { dogusYaz } from "../src/dogus.ts";
import * as K from "../src/kimlik.ts";
import { ifadeDegerlendir, ciftCatismasi, kuralImzasi, kurallariCikar } from "../src/kuralci.ts";
import { duruncaDegerlendir } from "../src/makro-dongu.ts";
import { overlayFile, siniflamaOrtuMerge, siniflamaOrtuYukle, siniflamaYukle } from "../src/siniflama.ts";
import { alanSemasi } from "../src/sozlesme.ts";
import type { Program } from "../src/sozdizim.ts";
import { translateText } from "../src/translate-text.ts";
import { wordFor } from "../src/vocabulary.ts";

const SCHEMA = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const snf = siniflamaYukle(SCHEMA);
const parse = (source: string): Program => ayristir(belirtecle(source));
const english = (source: string): string => { const t = translateText(source, "en", "plain"); assert.equal(t.error, undefined); return t.text; };
const ids = (source: string, file?: string): string[] => dogrula(parse(source), snf, file, source).map((t) => t.kod);
const only = <T extends { tani: { kod: string } }>(list: T[], id: string): T[] => list.filter((x) => x.tani.kod === id);

function inFolder<T>(files: Record<string, string>, run: (folder: string) => T): T {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-readers-"));
  try {
    for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, name)), { recursive: true }); writeFileSync(join(folder, name), text); }
    return run(folder);
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
const audit = (folder: string) => denetimKos(folder, { snfYol: SCHEMA, bugun: "2026-12-26", tamListe: true });

// ── dosya mühürleri ve klasör adları / file seals and folder names ──────────

test("file seals: an English label acts like its Turkish twin, for files and folders", () => {
  for (const [tr, en] of [["ARSIV", "ARCHIVE"], ["EGITIM", "TRAINING"], ["SONRA", "LATER"]] as const) {
    assert.equal(K.dosyaMuhru(`is/@${en}@_x.sar`)?.tur, K.dosyaMuhru(`is/@${tr}@_x.sar`)?.tur);
    assert.equal(K.dosyaMuhru(`@${en}@_x.sar`)?.etiket, en, "etiket dosyada yazdığı gibidir");
    assert.equal(K.okunmazMuhurlu(`@${en}@_old/a.sar`), K.okunmazMuhurlu(`@${tr}@_old/a.sar`));
    for (const pattern of [K.DERS_DUNYASI, K.INDEKS_DISI]) for (const path of ["@X@_old/a.sar", "is/@X@_a.sar"])
      assert.equal(pattern.test(path.replace("X", en)), pattern.test(path.replace("X", tr)), `${en} ${path} ${pattern}`);
    assert.equal(K.dosyaAdiKusuru(`@${en}@_x.sar`), undefined);
    assert.equal(K.klasorAdiKusuru(`@${en}@_x`), undefined);
  }
  assert.deepEqual(K.dosyaAdiKusuru("@ARCHIV@_x.sar"), { kusur: "bilinmeyen-etiket", etiket: "ARCHIV" }, "tanınmayan etiket yine bildirilir");
});

test("a wrong file name lists the seals and suggests the name in the project's language", () => {
  const found = (root: string, name: string): string => inFolder({ [root]: root === "x_main.sar" ? 'Project( id: PRJ-X, name: "X" ) { }' : 'Proje( kod: PRJ-X, ad: "X" ) { }' }, (folder) => {
    const list = only(D.dosyaMuhruTanilari({ girdiler: [{ tur: "dosya", yol: name }] }, folder, "2026-12-26", root), "geçersiz-dosya-adı");
    assert.equal(list.length, 1);
    return `${list[0]!.tani.mesaj} ${list[0]!.tani.oneri}`;
  });
  assert.match(found("x_main.sar", "@archive@_old.sar"), /@ARCHIVE@_old\.sar/);
  assert.match(found("x_main.sar", "@FOO@_old.sar"), /@ARCHIVE@_ · @TRAINING@_ · @LATER@_/);
  assert.match(found("x_anadizin.sar", "@FOO@_old.sar"), /@ARSIV@_ · @EGITIM@_ · @SONRA@_/);
});

test("learning/ is the teaching library of an English project", () => {
  for (const [tr, en] of [["arsiv", "archive"], ["ornek", "example"], ["fikstur", "fixture"], ["sablon", "template"]] as const) {
    for (const shape of ["LIB/SHELF/a.sar", "x/LIB/deep/SHELF/a.sar", "SHELF/a.sar", "LIB/a.sar"]) {
      const a = shape.replace("LIB", "ogreti").replace("SHELF", tr), b = shape.replace("LIB", "learning").replace("SHELF", en);
      for (const pattern of [K.DERS_DUNYASI, K.INDEKS_DISI, K.AYRISTIRILMAZ_SENTETIK]) assert.equal(pattern.test(b), pattern.test(a), `${b} ${pattern}`);
      assert.equal(K.bolgeEtiketi(b, () => "x"), K.bolgeEtiketi(a, () => "x"));
    }
  }
});

test("phase/ is the folder of phase files in an English project", () => {
  const at = (path: string): string[] => only(D.fazDosyasiTanilari(new Map([[path, parse('Faz( kod: FAZ-A, ad: "A" ) { }')]])), "yersiz-faz-dosyası").map((x) => x.tani.kod);
  assert.deepEqual([at("is/plan/faz/1_a.sar"), at("work/plan/phase/1_a.sar")], [[], []]);
  assert.deepEqual([at("is/plan/faz/a.sar"), at("work/plan/phase/a.sar"), at("work/plan/1_a.sar")].map((x) => x.length), [1, 1, 1]);
});

test("the overlay of an English project lives in core/taxonomy/overlay.json, with English or canonical keys", () => {
  const overlay = (path: string, body: unknown) => inFolder({ [path]: JSON.stringify(body) }, (folder) => {
    const read = siniflamaOrtuYukle(join(folder, "work"));
    return { file: overlayFile(read), values: siniflamaOrtuMerge(snf, read).semalar!["Beceri"]!.enum!["yığın"]!.slice(-1) };
  });
  assert.deepEqual(overlay("oz/siniflama/ortu.json", { semalar: { Beceri: { enum: { yığın: ["payments"] } } } }), { file: "oz/siniflama/ortu.json", values: ["payments"] });
  assert.deepEqual(overlay("core/taxonomy/overlay.json", { semalar: { Beceri: { enum: { yığın: ["payments"] } } } }), { file: "core/taxonomy/overlay.json", values: ["payments"] });
  assert.deepEqual(overlay("core/taxonomy/overlay.json", { schemas: { Skill: { enum: { stack: ["payments"] } } } }), { file: "core/taxonomy/overlay.json", values: ["payments"] });
  // Dilin kendi değeri asıl adıyla eklenir. / A value of the language itself is added by its canonical name.
  inFolder({ "core/taxonomy/overlay.json": JSON.stringify({ schemas: { Sublayer: { enum: { department: ["security", "legal", "payments"] } } } }) }, (folder) =>
    assert.deepEqual(siniflamaOrtuYukle(folder)?.semalar?.["AltKatman"]?.enum, { departman: ["güvenlik", "hukuk", "payments"] }));
});

// ── kök dosya, muafiyet, ebedî / root file, exemption, immutable ────────────

test("lifecycle of the root file: planning and building in both languages, capital letters included", () => {
  const phase = (word: string): boolean | undefined => D.anadizinEvreBeyani(parse(`Project( id: P, lifecycle: "${word}" )`));
  for (const word of ["planlama", "planning", "PLANNING", "design", "Tasarım"]) assert.equal(phase(word), true, word);
  for (const word of ["kodlama", "building", "BUILDING", "implementation", "development", "Kodlama"]) assert.equal(phase(word), false, word);
  assert.equal(phase("someday"), undefined);
});

test("the pragma of a file that is broken on purpose", () => {
  for (const line of ["// sarmal: bilerek-hatalı", "  // sarmal: intentionally-broken (demo)"]) assert.ok(D.BILEREK_HATALI.test(line), line);
  assert.ok(!D.BILEREK_HATALI.test("// sarmal: intentionally-brokenish"));
  inFolder({ "x_main.sar": 'Project( id: PRJ-X, name: "X" ) { }', "b.sar": "// sarmal: intentionally-broken\nStep( id: " }, (folder) => {
    const read = D.programlariYukle(folder);
    assert.deepEqual([[...read.muaflar], read.hatalar.length], [["b.sar"], 0]);
  });
});

test("an immutable rule in a sealed archive that does not parse still blocks, in both languages", () => {
  for (const [name, rule] of [["@ARSIV@_a.sar", "Kural x( kod: K-1, ebedi: evet"], ["@ARCHIVE@_a.sar", "Rule x( id: K-1, immutable: yes"]] as const) {
    inFolder({ [name]: rule }, (folder) => assert.deepEqual([...D.arsivEbediEnvanteri(folder, D.diskTara(folder)).keys()], [`${name}#?`]));
    inFolder({ [name]: `${rule} )` }, (folder) => assert.deepEqual([...D.arsivEbediEnvanteri(folder, D.diskTara(folder)).keys()], ["K-1"]));
  }
});

test("front matter of a Markdown file: id counts like kod, and kod wins when both stand there", () => {
  const read = (text: string) => inFolder({ "a.md": text }, (folder) => D.diskTara(folder).girdiler[0]!.kod);
  assert.equal(read("---\nkod: ADM-1\n---\n"), "ADM-1");
  assert.equal(read("---\nid: STP-1\nname: x\n---\n"), "STP-1");
  assert.equal(read("---\nid: page\nkod: ADM-1\n---\n"), "ADM-1");
  assert.equal(read("text\n---\nid: STP-1\n---\n"), undefined);
});

// ── durma koşulu / stop condition ───────────────────────────────────────────

test("stop condition: the audit accepts and the runner evaluates both spellings", () => {
  const dag = dagKur(new Map([["a.sar", parse('Adım( kod: ADM-1, ad: "x", durum: tamamlandı )')]]));
  const cases: Array<[string, string, boolean]> = [
    ["karne.hata == 0", "check.errors == 0", true], ["karne.uyari <= 1", "check.warnings <= 1", false], ["karne.uyari < 9", "check.warnings < 9", true],
    ["durum(ADM-1) == tamamlandı", "status(ADM-1) == done", true], ["durum(ADM-1) == geliştirmede", "status(ADM-1) == in-progress", false],
    ["durum(ADM-1) == beklemede", "status( ADM-1 ) == pending", false],
  ];
  for (const [tr, en, expected] of cases) for (const text of [tr, en]) {
    assert.equal(duruncaDegerlendir(text, { hata: 0, uyari: 3 }, dag), expected, text);
    const loop = parse(`Döngü( kod: DNG-1, tetik: el, koşar: [ ADM-1 ], durunca: "${text}" )`);
    assert.deepEqual(only(D.donguTanilari(new Map([["a.sar", loop]]), new Map([["ADM-1", {}]]) as never), "durunca-sözlüğü"), [], text);
  }
  for (const text of ["check.notes == 0", "status(ADM-1) == finished", "status ADM-1"]) assert.equal(duruncaDegerlendir(text, { hata: 0, uyari: 0 }, dag), undefined, text);
});

// ── sözleşme metni, başlık, tarih, doğruluk / contract text, headings, dates, truth words ──

test("contract text: 'text · required' is 'metin · zorunlu'", () => {
  for (const [tr, en] of [["metin · zorunlu · a|b", "text · required · a|b"], ["sayı · 0..1", "number · 0..1"], ["liste · üretim yeri", "list · üretim yeri"], ["metin", "text"]] as const)
    assert.deepEqual(alanSemasi(en), alanSemasi(tr));
  assert.deepEqual(alanSemasi("text · required · required|optional").enum, ["required", "optional"], "seçenekler kullanıcınındır");
});

test("## Purpose, ## Scope and ## Outcome satisfy the required headings; a missing one is still named", () => {
  const block = (...headings: string[]): string => `-->|\n${headings.map((h) => `  ## ${h}\n  x`).join("\n")}\n|<--\nBlok( kod: BLK-A, ad: "A", ne: "x" ) { }`;
  const missing = (...headings: string[]): string[] => dogrula(parse(block(...headings)), snf).filter((t) => t.kod === "eksik-alan").map((t) => t.mesaj);
  assert.deepEqual([missing("Amaç", "Kapsam", "Sonuç"), missing("Purpose", "Scope", "Outcome"), missing("Purpose", "Kapsam", "Outcome")], [[], [], []]);
  assert.deepEqual(missing("Purpose", "Scope"), missing("Amaç", "Kapsam"));
  assert.equal(missing("Purposeful", "Scope", "Outcome").length, 1, "ön ek başlık sayılmaz");
});

test("typed values: unknown dates and yes/no", () => {
  const kinds = (source: string): string[] => ids(source).filter((id) => id === "geçersiz-tür");
  assert.deepEqual(kinds('Phase( id: F, name: "x", dueDate: "unknown" )'), kinds('Faz( kod: F, ad: "x", hedefTarih: "belirsiz" )'));
  assert.deepEqual(kinds('Phase( id: F, name: "x", dueDate: "unknown" )'), []);
  assert.equal(kinds('Phase( id: F, name: "x", dueDate: "soon" )').length, 1);
});

test("truth words of a condition: yes, on, open and their opposites", () => {
  const rule = kurallariCikar(parse("Kural r( kod: R, koşul: adım.flag )"))[0]!;
  const value = (word: string) => ifadeDegerlendir(rule.kosul!, parse(`Step( id: A, flag: ${word} )`).bildirimler[0]!);
  for (const word of ["evet", "açık", "yes", "on", "open", "ON", "true"]) assert.equal(value(word), true, word);
  for (const word of ["hayır", "kapalı", "no", "off", "closed", "OFF", "false"]) assert.equal(value(word), false, word);
});

test("a type may name the types it contains in either language", () => {
  const source = 'Tip Kutu( aile: plan, içerir: [ Adım ] ) { ne: "x" }\nKutu( kod: K-1 ) { Adım( kod: A-1, ad: "x", durum: beklemede ) }';
  assert.match(english(source), /contains: \[ Step \]/);
  assert.deepEqual(ids(english(source)), ids(source));
  assert.ok(!ids(english(source)).includes("izinsiz-sarma"));
});

test("skill cards are read through the parser, also when the id is not on the first line", () => {
  inFolder({ "a.sar": 'Skill(\n  // note\n  id: BCR-INVOICE, name: "x" )', "b.sar": 'Beceri( kod: BCR-FATURA, ad: "x" )', "c.sar": "Skill( id: BCR-BROKEN" }, (folder) => {
    for (const [query, file] of [["BCR-INVOICE", "a.sar"], ["bcr invoice", "a.sar"], ["BCR-FATURA", "b.sar"]] as const) assert.match(beceriKartiBul(query, folder).metin, new RegExp(`^📚 ${file}`));
    assert.equal(beceriKartiBul("BCR-BROKEN", folder).isError, true);
  });
});

// ── düzyazıdan okunan iddialar / claims read from prose ─────────────────────

test("a season that says it is sealed or handed over while a step is open", () => {
  const claims = (what: string, language: "tr" | "en"): number => {
    const source = `Faz( kod: FAZ-A, ad: "A", ne: "${what}" ) { Blok( kod: BLK-A, ad: "A" ) { Katman( kod: KAT-A, ad: "A" ) { Adım( kod: ADM-1, ad: "A", durum: beklemede ) } } }`;
    return D.mevsimMuhurTanilari(new Map([["a.sar", parse(language === "en" ? english(source) : source)]])).length;
  };
  assert.deepEqual([claims("Mevsim mühürlendi", "tr"), claims("This season was sealed.", "en"), claims("Its open work has been handed over", "en")], [1, 1, 1]);
  assert.deepEqual([claims("It will be sealed later", "en"), claims("It is not sealed", "en"), claims("This season was sealed.", "tr")], [0, 0, 0]);
});

test("the closing record of a migration stage is read in English in an English file", () => {
  const eksik = (source: string) => only(D.stratejiTanilari(new Map([["a.sar", parse(source)]]), new Map(), new Map() as never, "/none", undefined, { girdiler: [] }), "göç-kapısı-eksik").length;
  const turkish = (run: string): string => `Adım( kod: ADM-1, ad: "x", durum: tamamlandı, aşama: spec, koşu: "${run}" )`;
  assert.equal(eksik(turkish("Kapsam tamam, kapı yeşil, kalan yok, etki yok")), 0);
  assert.equal(eksik(english(turkish("Scope complete, tests green, nothing remains, no impact"))), 0);
  assert.equal(eksik(english(turkish("done"))), 1);
  assert.equal(eksik(turkish("Scope complete, tests green, nothing remains, no impact")), 1, "Türkçe dosyada hüküm değişmez");
});

// ── büyük ve küçük harf / letter case ───────────────────────────────────────

test("no Turkish casing on an English name: item becomes Item, and the nearest type is searched in English", () => {
  assert.deepEqual([ilkKarakterBicimi("i").buyuk, ilkKarakterBicimi("i", "en").buyuk, ilkKarakterBicimi("I", "en").kucuk], ["İ", "I", "i"]);
  const advice = (source: string, id: string): string => { const t = dogrula(parse(source), snf).find((x) => x.kod === id)!; return `${t.mesaj} ${t.oneri}`; };
  assert.match(advice('item( id: A, name: "x" )', "ad-biçimi"), /Item/);
  assert.match(advice('item( kod: A, ad: "x" )', "ad-biçimi"), /İtem/, "Türkçe dosyada bugünkü öneri kalır");
  // Yalnız harf boyu sapan ad sözlükteki yazımıyla önerilir. / A name that is wrong only in its case gets the spelling of the vocabulary.
  assert.match(advice('Step( ID: A, what: "x", task: "y" )', "ad-biçimi"), /[^\p{L}]id[^\p{L}]/u);
  assert.match(advice('Step( id: A, DEPENDSON: [ B ] )', "ad-biçimi"), /[^\p{L}]dependsOn[^\p{L}]/u);
  assert.match(advice('Adım( KOD: A, ne: "x" )', "ad-biçimi"), /[^\p{L}]kod[^\p{L}]/u);
  assert.match(advice('altkatman( kod: A, ad: "x" )', "ad-biçimi"), /AltKatman/);
  assert.match(advice('Step( id: A, Notes: "x" )', "ad-biçimi"), /[^\p{L}]notes[^\p{L}]/u, "sözlükte olmayan ad eski kuralla önerilir / an unknown name keeps the old rule");
  const near = (source: string): string => advice(source, "bilinmeyen-tip");
  assert.match(near('Stpe( id: A, name: "x" )'), /Adım|Step/, "tanı metni bağlanınca Step yazar / the message layer prints Step");
  assert.match(near('Adm( kod: A, ad: "x" )'), /Adım/);
});

test("a condition measures .length on the word in the file", () => {
  const broken = (status: string, limit: number): boolean => ids(`Rule r( id: R-1, authority: policy, layer: structural, scope: Step, what: "x", condition: step.status.length <= ${limit}, violation: "v", severity: error )
Step( id: A, name: "abcdef", what: "x", task: "y", status: ${status} )`).includes("kural-ihlali");
  assert.deepEqual([broken("pending", 7), broken("pending", 6)], [false, true], "pending: 7");
  assert.deepEqual([broken("beklemede", 9), broken("beklemede", 8)], [false, true], "beklemede: 9");
});

test("a translated value does not widen the schema", () => {
  const found = (source: string): string[] => ids(source).filter((id) => id === "geçersiz-enum");
  for (const word of ["security", "guvenlik"]) assert.equal(found(`Skill( id: B, name: "x", what: "y", stack: ${word} )`).length, 1, word);
  for (const word of ["content", "içerik"]) assert.equal(found(`Sublayer( id: B, name: "x", what: "y", department: ${word} )`).length, 1, word);
  assert.equal(found('Sublayer( id: B, name: "x", what: "y", department: security )').length, 0);
});

// ── şekil nöbeti / shape guard ──────────────────────────────────────────────

test("a document mark inside a sentence or a comment opens no document block", () => {
  const source = [
    'Reminder( id: HTR-1, status: open, what: "the mark -->| opens a block", why: "y" )',
    "// a comment with -->| in it",
    'Reminder( id:   HTR-2,', '  status:    open,', '    what: "x" )',
    "-->|", "  ## Purpose", "    text", "|<--", 'Blok( kod: BLK-A, ad: "A", ne: """', "  a", "  b", '""" ) { }', "",
  ].join("\n");
  for (const text of [source, source.replaceAll("\n", "\r\n")]) assert.deepEqual(ids(text).filter((id) => /drift/.test(id)), []);
});

// ── görünen adlar / visible names ───────────────────────────────────────────

test("a rule message shows the condition as the file spells it; the seal of the rule stays the same", () => {
  const source = 'Kural a( kod: R-A, ne: "x", otorite: politika, katman: yapısal, kapsam: Adım, koşul: adım.sıra > 5 ve adım.durum == tamamlandı )\nKural b( kod: R-B, ne: "x", otorite: politika, katman: yapısal, kapsam: Adım, koşul: adım.sıra < 3 )';
  const [a, b] = kurallariCikar(parse(source)), [c, d] = kurallariCikar(parse(english(source)));
  assert.match(ciftCatismasi(a!, b!)!.mesaj, /adım\.sıra > 5\) ve \(adım\.durum == tamamlandı/);
  assert.match(ciftCatismasi(c!, d!)!.mesaj, /step\.order > 5\) and \(step\.status == done/);
  assert.deepEqual([kuralImzasi(c!), kuralImzasi(d!)], [kuralImzasi(a!), kuralImzasi(b!)]);
});

test("gezin names types, fields and values as the file of the definition spells them", () => {
  const source = 'Blok( kod: BLK-A, ad: "A" ) { Adım( kod: ADM-1, ad: "Bir", durum: geliştirmede, bağımlı: [ ADM-2 ], görev: "x" ) Adım( kod: ADM-2, ad: "İki", durum: beklemede ) }';
  const report = (text: string, dil: "tr" | "en"): string => { const index = new K.KimlikIndeksi(); index.dosyaGuncelle("a.sar", text); return K.gezinRaporu(index, "ADM-1", () => text, () => "", undefined, dil); };
  assert.match(report(source, "tr"), /\[Adım · Bir\][^]*Blok BLK-A[^]*durum: geliştirmede[^]*→ ADM-2 \[bağımlı\]/);
  const en = report(english(source), "en");
  assert.match(en, /\[Step · Bir\][^]*Block BLK-A[^]*status: in-progress[^]*→ ADM-2 \[dependsOn\]/);
  assert.doesNotMatch(en, /Adım|Blok|durum|geliştirmede|bağımlı/);
  // Yeniden tanımlanan yerleşik tipin konumu dosyadaki sözcüktür. / The position of a redefined built-in type is the word in the file.
  assert.equal(K.dosyayiTara("Type Card( id: X )").tanimlar[0]!.sutun, 6);
});

test("the list of open steps is folded by facts, not by words of the sentence", () => {
  const steps = (language: "tr" | "en") => {
    const source = Array.from({ length: 5 }, (_, i) => `Adım( kod: ADM-${i}, ad: "x", durum: ${i ? "beklemede" : "geliştirmede"}, ne: "geliştirmede kalan" )`).join("\n");
    const list = D.acikAdimTanilari(new Map([["a.sar", parse(language === "en" ? english(source) : source)]]));
    // Cümlenin dili değişse de sonuç aynıdır. / The result does not depend on the language of the sentence.
    return D.acikAdimGosterimi(list.map((x) => ({ ...x, tani: { ...x.tani, mesaj: language === "en" ? "Open Step" : x.tani.mesaj } })));
  };
  assert.deepEqual([steps("tr").length, steps("en").length], [2, 2]);
  assert.equal(steps("en")[1]!.tani.ozetlenen, 4);
  assert.match(steps("en")[1]!.tani.mesaj, /ADM-1 · ADM-2 · ADM-3/);
});

// ── yinelenen kod / duplicate id ────────────────────────────────────────────

const PHASE = (id: string, body: string): string => `Faz( kod: FAZ-${id}, ad: "${id}" ) {\n  Blok( kod: BLK-${id}, ad: "x" ) {\n    Katman( kod: KAT-${id}, ad: "x" ) {\n${body}    }\n  }\n}\n`;
const GROUP = (id: string, step: string): string => `      AltKatman( kod: ${id}, ad: "x", departman: kodlama ) {\n        ${step}\n      }\n`;

test("the second definition of an id is reported at its own line, before the errors that follow from it", () => {
  const files = {
    "x_anadizin.sar": 'Proje( kod: PRJ-X, ad: "X" ) { }',
    "is/plan/faz/1_a.sar": PHASE("A", GROUP("ALT-ORTAK", 'Adım( kod: ADM-1, ad: "x", durum: beklemede )')),
    "is/plan/faz/2_b.sar": PHASE("B", GROUP("ALT-ORTAK", 'Adım( kod: ADM-2, ad: "x", durum: beklemede, bağımlı: [ ADM-3 ] )') + GROUP("ALT-B", 'Adım( kod: ADM-3, ad: "x", durum: beklemede )')),
  };
  for (const twin of [files, Object.fromEntries(Object.entries(files).map(([name, text]) => [name, english(text)]))]) inFolder(twin, (folder) => {
    const all = audit(folder).akis.flatMap((r) => r.tanilar.map((t) => ({ file: r.dosya, id: t.kod, line: t.satir, text: t.mesaj })));
    const at = all.findIndex((x) => x.id === "yinelenen-kod");
    assert.deepEqual([all[at]!.file, all[at]!.line], ["is/plan/faz/2_b.sar", 4]);
    assert.match(all[at]!.text, /ALT-ORTAK/);
    const derived = all.findIndex((x) => x.id === "ters-faz-bağımlılığı");
    assert.ok(derived > at, "türeyen hata vardır ve asıl nedenden sonra gelir / the error that follows comes after its cause");
  });
});

// ── bütün / the whole ───────────────────────────────────────────────────────

/** Doğan projenin İngilizce ikizi: sözcükler, klasörler ve başlıklar. / English twin of a born project: words, folders and headings. */
function twinProject(folder: string, target: string): void {
  const paths: Array<[RegExp, string]> = [
    [/is\/plan\/faz\/1_dogus\.sar/g, "work/plan/phase/1_foundation.sar"], [/is\/durum\/durum_devir\.sar/g, "work/status/handover.sar"],
    [/ogreti\/ogrenme\/dersler\.sar/g, "learning/notes/lessons.sar"], [/ogreti\/ogrenme\/geribildirim\.sar/g, "learning/notes/feedback.sar"],
    [/oz\/siniflama\//g, "core/taxonomy/"], [/_anadizin\.sar/g, "_main.sar"],
  ];
  const shelves: Record<string, string> = { is: "work", plan: "plan", faz: "phase", durum: "status", ogreti: "learning", ogrenme: "notes", oz: "core", siniflama: "taxonomy" };
  const walk = (dir: string): string[] => readdirSync(join(folder, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  for (const file of walk(".")) {
    let text = readFileSync(join(folder, file), "utf8");
    if (file.endsWith(".sar")) {
      text = english(text).replace(/^(\s*## )(Amaç|Kapsam|Sonuç)$/gmu, (_, lead: string, heading: string) => lead + wordFor(heading, "heading", "en"));
      text = text.replace(/(path:\s*")([a-z]+)(\/?")/g, (all, a: string, name: string, z: string) => (shelves[name] ? a + shelves[name] + z : all));
    }
    const to = paths.reduce((path, [from, name]) => path.replace(from, name), file.replaceAll("\\", "/"));
    mkdirSync(dirname(join(target, to)), { recursive: true });
    writeFileSync(join(target, to), text);
  }
}

test("a born project and its English twin, folders included, get the same findings", () => {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-readers-")), target = mkdtempSync(join(tmpdir(), "sarmal-readers-"));
  try {
    dogusYaz(folder, "Deneme", "2026-12-26");
    twinProject(folder, target);
    const findings = (root: string) => { const s = audit(root); return { errors: s.toplamHata, warnings: s.toplamUyari, kinds: s.turDokumu.map((t) => `${t.kod} ${t.toplam}`).sort() }; };
    assert.ok(readdirSync(target).some((f) => f.endsWith("_main.sar")), "ikiz İngilizce kök dosya taşımalı");
    assert.deepEqual(findings(target), findings(folder));
    assert.equal(findings(target).errors, 0);
  } finally { for (const f of [folder, target]) rmSync(f, { recursive: true, force: true }); }
});
