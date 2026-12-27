// ═══════════════════════════════════════════════════════════════════════════
// message-names.test.ts — cümle okuyanı, ad dosyayı izler (IKD-DIL-A05)
//                         the sentence follows the reader, the names follow the file
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { ayristir } from "../src/ayristirici.ts";
import { belirtecle, type SozDizimHatasi } from "../src/belirtec.ts";
import { syntaxMessage } from "../src/command-texts.ts";
import { denetimKos } from "../src/denetim.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { canonicalDiagnostic, diagnosticName, nameAsInFile, ownWords } from "../src/message-names.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { ONCEKI_TANI_METINLERI, ONCEKI_TANI_METINLERI_EN, TANI_METINLERI, TANI_METINLERI_EN, attachToFile, eskiTani, sozDizimTanisi, taniDilineCevir, yeniTani, type TaniBaglami } from "../src/tani-metinleri.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { SABIT_TANI_KODLARI, taniKodCoz } from "../src/tani-sicili.ts";
import { translateText } from "../src/translate-text.ts";
import { withTurkishSuffix } from "../src/turkish-suffix.ts";
import { VOCABULARY_DATA } from "../src/vocabulary-data.ts";
import { wordFor } from "../src/vocabulary.ts";

const TYPE_CANON = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));

test("names: a Turkish file changes nothing, not even the object", () => {
  const finding = yeniTani("tek-adımlı-blok", { kimlik: "BLK-A", adim: "ADM-1" }, { satir: 3, sutun: 1 });
  assert.equal(attachToFile(finding, "tr"), finding);
  assert.equal(taniDilineCevir(finding, "tr").mesaj, finding.mesaj);
  for (const text of [finding.mesaj, finding.dilMetinleri!.en.mesaj]) assert.equal(nameAsInFile(text, "en", "tr"), text);
});

test("names: the four combinations of reader and file", () => {
  const finding = yeniTani("katmansız-blok", { kimlik: "BLK-A" }, {});
  assert.match(taniDilineCevir(finding, "tr", "tr").mesaj, /^Blok "BLK-A" hiçbir Katman taşımıyor\./u);
  assert.match(taniDilineCevir(finding, "en", "tr").mesaj, /^Blok "BLK-A" has no Katman\. A Blok joins the Katman nodes/u);
  assert.match(taniDilineCevir(finding, "en", "en").mesaj, /^Block "BLK-A" has no Layer\. A Block joins the Layers that/u);
  assert.match(taniDilineCevir(finding, "tr", "en").mesaj, /^Block "BLK-A" hiçbir Layer taşımıyor\. .*farklı teknolojilere bağlı Layer'ları/u);
  assert.match(taniDilineCevir(finding, "en", "en").oneri!, /`Block\( id: BLK-A \) \{ Layer\( id: LYR-EXAMPLE, uses: TEC-EXAMPLE \) \{ Sublayer\( id: SUB-EXAMPLE, department: coding \) \{ Step\( id: STP-EXAMPLE, status: pending \) \} \} \}`/u);
});

test("names: the role decides, and the article follows the word", () => {
  const en = (text: string): string => nameAsInFile(text, "en", "en");
  assert.equal(en("Write `durum: açık` or `görünürlük: açık`."), "Write `status: open` or `visibility: public`.");
  assert.equal(en("An Adım wraps no Katman; a Uç is an Uç."), "A Step wraps no Layer; an Endpoint is an Endpoint.");
  assert.equal(en("'bağımlı: [KOD]' does not say `kişiler: [ { hitap: \"Ms\", rol: \"contact\" } ]`."), "'dependsOn: [ID]' does not say `people: [ { displayName: \"Ms\", role: \"contact\" } ]`.");
  assert.equal(en("Recognized: karne.hata == 0 · durum(CODE) == tamamlandı."), "Recognized: check.errors == 0 · status(ID) == done.");
  assert.equal(en("Only \"mühür\" may follow \"@\" (for example @mühür:3f2a…)."), "Only \"seal\" may follow \"@\" (for example @seal:3f2a…).");
  assert.equal(en("Put it in `is/plan/faz/1_first.sar` below `<project>_anadizin.sar`."), "Put it in `work/plan/phase/1_first.sar` below `<project>_main.sar`.");
});

test("names: a list of values follows its field, in both sentences", () => {
  const both = (code: string, context: Parameters<typeof eskiTani>[2]): string[] => (["en", "tr"] as const).map((reader) => {
    const found = taniDilineCevir(eskiTani(code, "uyarı", context, {}), reader, "en");
    return `${found.mesaj} ${found.oneri ?? ""}`;
  });
  // `açık` tek başına `open` demektir, görünürlük alanında ise `public`. / `açık` alone means `open`, but `public` for the visibility field.
  const [en, tr] = both("geçersiz-enum", { ad: "Ekran", kimlik: "EKR-1", alan: "görünürlük", deger: "x", izinli: ["açık", "gizli"] });
  assert.match(en!, /Valid values are: public · private\./u);
  assert.match(tr!, /bilinmeyen değer: "x"\..*Geçerli değerler: public · private\./u);
  const [missing, eksik] = both("eksik-alan", { ad: "Adım", kimlik: "ADM-1", eksikler: ["ad", "ne | ad", "gerekçe"], bolumler: [] });
  assert.match(missing!, /missing required fields: name · what or name · rationale\./u);
  assert.match(eksik!, /zorunlu alan eksik: name · what \| name · rationale\./u);
  const [, durum] = both("geçersiz-durum", { ad: "Adım", kimlik: "ADM-1", deger: "x", durum: "x" });
  assert.match(durum!, /Geçerli değerler: pending · in-progress · done · unverified · blocked\./u);
  assert.equal(taniDilineCevir(eskiTani("geçersiz-enum", "uyarı", { ad: "Ekran", kimlik: "EKR-1", alan: "görünürlük", deger: "x", izinli: ["açık", "gizli"] }, {}), "tr", "tr").oneri, "Geçerli değerler: açık · gizli.");
});

test("names: the words of the user are never translated", () => {
  const what = "Adım durumunu panelde göster", path = "is/plan/faz/2_blok.sar";
  assert.deepEqual(ownWords({ what, path, kimlik: "ADM-1", tip: "Adım", alanlar: ["durum", "kabul"], sayi: 3 }), [what, path], "names and codes need no protection");
  const finding = eskiTani("geliştirmede-çapa", "bilgi", { kod: "ADM-1", kimlik: "ADM-1", ne: what }, {});
  const english = attachToFile(finding, "en");
  if (finding.mesaj.includes(what)) assert.ok(english.dilMetinleri!.en.mesaj.includes(what), english.dilMetinleri!.en.mesaj);
  assert.equal("fileWords" in english, false, "an attached finding is finished");
  assert.equal(attachToFile(english, "en"), english, "a second call changes nothing");
  const shelf = attachToFile(yeniTani("adımsız-kapsayıcı", { tip: "Blok", kimlik: "BLK-PLAN" }, {}), "en"), library = attachToFile(yeniTani("geçersiz-kat", { kimlik: "KTP-IS", kat: "0" }, {}), "en");
  assert.match(shelf.dilMetinleri!.en.mesaj, /^Block "BLK-PLAN"/u);
  assert.match(library.dilMetinleri!.en.mesaj, /^Library "KTP-IS"/u, "a code of the user is not an example code");
  assert.equal(nameAsInFile(`File '${path}' says: ${what}`, "en", "en", [what, path]), `File '${path}' says: ${what}`);
  const sealed = "docs/@ARSIV@_old.sar", seals = "@ARSIV@_, @EGITIM@_, @SONRA@_";
  assert.deepEqual(ownWords({ sealed, seals }), [sealed]);
  assert.equal(nameAsInFile(`"${sealed}" carries @ARSIV@_`, "en", "en", [sealed]), `"${sealed}" carries @ARSIV@_`, "the seal is part of the file name");
  assert.equal(nameAsInFile(`Use one of ${seals}`, "en", "en"), "Use one of @ARCHIVE@_, @TRAINING@_, @LATER@_");
  assert.equal(nameAsInFile('Adım "Katman durumu" (ad: "Karar") is new.', "en", "en"), 'Step "Katman durumu" (name: "Karar") is new.', "quoted content stays");
});

test("names: a Turkish sentence puts Turkish endings on English names", () => {
  for (const [name, ending, turkish, expected] of [
    ["Step", "ın", "Adım", "Step'in"], ["Block", "a", "Blok", "Block'a"], ["Layer", "ı", "Katman", "Layer'ı"], ["Phase", "ında", "Faz", "Phase'inde"],
    ["Project", "nin", "Proje", "Project'in"], ["Technology", "ye", "Teknoloji", "Technology'ye"], ["Library", "ın", "Kitaplık", "Library'nin"], ["Library", "ının", "Kitaplık", "Library'sinin"],
    ["Fruit", "yi", "Meyve", "Fruit'u"], ["Step", "lardan", "Adım", "Step'lerden"], ["Reminder", "ya", "Hatırlatıcı", "Reminder'a"], ["Team", "", "Takım", "Team"],
  ] as const) assert.equal(withTurkishSuffix(name, ending, turkish), expected);
  assert.equal(nameAsInFile("Bu Kitaplığın Adımları `durum: beklemede` taşır; Kapsayıcıya bakma.", "tr", "en"), "Bu Library'nin Step'leri `status: pending` taşır; Kapsayıcıya bakma.");
});

test("diagnostic ids: the reader sees the own language, both spellings are accepted", () => {
  assert.equal(diagnosticName("kırık-referans", "tr"), "kırık-referans");
  assert.equal(diagnosticName("kırık-referans", "en"), "broken-reference");
  for (const id of SABIT_TANI_KODLARI) {
    const english = diagnosticName(id, "en");
    assert.deepEqual(foreignWords(english, "en"), [], id);
    assert.equal(canonicalDiagnostic(english), id);
    assert.equal(taniKodCoz(english), id, english);
    assert.equal(taniKodCoz(id), id);
  }
  assert.equal(canonicalDiagnostic("no-such-finding"), undefined);
  assert.match(eskiTani("mühürsüz-ebedi", "bilgi", { kod: "KRL-A" }, {}, "en").oneri!, /`immutable-violation`/u, "an id inside a message follows the reader");
});

// Panel satırın kodunu cümlenin ilk kodundan okur (yuzey-cekirdek.ts · dugumKodu); iki dilin cümlesi aynı düğümle
// başlamazsa bir hatırlatıcı iki kez sayılır. / The panel takes the first code of the sentence as its subject.
test("subject: both languages name the same node first", () => {
  const code = /"([A-Z]+(?:-[A-Z0-9]+)+)"|\(([A-Z]+(?:-[A-Z0-9]+)+)\)/u;
  const first = (text: string): string | undefined => { const m = code.exec(text.split("\n")[0]!); return m?.[1] ?? m?.[2]; };
  // Her alan kendi kodunu verir; ad taşıyan alanlar sözcük kalır. / Every key gives its own code; keys that carry a name stay a word.
  const NAMES = ["ad", "aile", "alan", "alanlar", "ebeveyn", "kenar", "tip", "türler", "çocuk"], KEYS: string[] = [];
  const own = (key: string): string => { if (!KEYS.includes(key)) KEYS.push(key); return `NODE-${KEYS.indexOf(key)}`; };
  const differs: string[] = [];
  for (const [tr, en] of [[TANI_METINLERI, TANI_METINLERI_EN], [ONCEKI_TANI_METINLERI, ONCEKI_TANI_METINLERI_EN]] as const) {
    for (const id of Object.keys(tr)) for (const branch of [{}, { kusur: "biçim" }, { dolaylı: true }, { enAzBiri: true }, { özet: true }]) {
      const every = new Proxy<Record<string, unknown>>(branch, { get: (given, key) => given[String(key)] ?? (NAMES.includes(String(key)) ? "word" : own(String(key))) }) as TaniBaglami;
      if (first(tr[id]!.mesaj(every)) !== first(en[id]!.mesaj(every))) differs.push(`${id}: ${en[id]!.mesaj(every)}`);
    }
  }
  assert.deepEqual(differs, []);
  const p: TaniBaglami = { kimlik: "HTR-OWN", kod: "HTR-OWN", hedef: "ADM-TARGET", ne: "x", durum: "kararlaştı", zincir: "ADM-TARGET" };
  for (const id of ["ateşlemiş-hatırlatıcı"]) for (const catalogue of [TANI_METINLERI, TANI_METINLERI_EN]) assert.equal(first(catalogue[id]!.mesaj(p)), "HTR-OWN", id);
  for (const id of ["açık-hatırlatıcı", "kararlaşmış-hatırlatıcı"]) for (const catalogue of [ONCEKI_TANI_METINLERI, ONCEKI_TANI_METINLERI_EN]) assert.equal(first(catalogue[id]!.mesaj(p)), "HTR-OWN", id);
  const fired = yeniTani("ateşlemiş-hatırlatıcı", p, {});
  assert.match(taniDilineCevir(fired, "en", "tr").mesaj, /^Hatırlatıcı "HTR-OWN" .*`durum: kararlaştı`/u);
  assert.equal(taniDilineCevir(fired, "en", "en").mesaj,
    'Reminder "HTR-OWN" is due: the Step "ADM-TARGET" it waits for is done, but the Reminder still has `status: decided`.');
});

/** Kusurlu küçük bir proje; içeriği İngilizcedir ki kalan her Türkçe sözcük motorun olsun. / A faulty project with English content, so every Turkish word left is the engine's. */
const FAULTY: Readonly<Record<string, string>> = {
  "shop_anadizin.sar": `ÇalışmaAlanı( kod: CAL-SHOP, ad: "Shop" ) {
  Proje( kod: PRJ-SHOP, ad: "Shop", rejim: katı ) {
    Kitaplık( kod: KTP-WORK, yol: "work/" ) { Raf( kod: RAF-PLAN, yol: "plan/" ) }
    Kitaplık( kod: KTP-DOCS, yol: "docs/" )
  }
}
Karar( kod: KRR-ONE, durum: kilitli, uygulama: gerekli, karar: "Use one database", gerekçe: "Fewer moving parts" )
Karar( kod: KRR-TWO, durum: revize, karar: "Use two databases", gerekçe: "History" )
Kural naming( kod: KRL-ONE, ne: "Names are short", otorite: anayasa, katman: niyet, kapsam: Adım, koşul: adım.durum == tamamlandı )
`,
  "work/plan/orders.sar": `Faz( kod: FAZ-ONE, ad: "Orders", hedefTarih: "2027-01" ) {
  Blok( kod: BLK-ORDERS, ad: "Orders" ) {
    Katman( kod: KAT-API, ad: "API" ) {
      Adım( kod: ADM-API-A01, durum: tamamlandı, ne: "Write the endpoint" )
      Adım( ad: "no id", kod: ADM-API-A02, durum: geliştirmede, ne: "Write the page", bağımlı: [ ADM-API-A09 ] )
      Adım( kod: ADM-API-A02, durum: opened, ne: "Same id again" )
      Adım( kod: ADM-API-A03, ne: "No status", üretir: "a page" )
    }
    Adım( kod: ADM-API-A04, durum: beklemede, bağımlı: [ ADM-API-A04 ] )
  }
  Blok( kod: ORDERS-TWO, ad: "Empty" )
}
Hatırlatıcı( kod: HTR-ONE, ne: "Ask about refunds", çapa: adım, durum: kararlaştı, hatırlat: ADM-API-A01 )
Hatırlatıcı( kod: HTR-TWO, ne: "Look again", çapa: gelecek, durum: açık )
Etmen( kod: ETM-ONE, ad: "Writer", tür: yönetici, yetki: L6, üretir: ADM-API-A01 )
Customer( kod: CUS-ONE )
`,
};

test("audit: an English project gets the findings of its Turkish twin, without one Turkish word", () => {
  const root = mkdtempSync(join(tmpdir(), "sarmal-message-names-"));
  try {
    const run = (language: "tr" | "en") => {
      const folder = join(root, language);
      for (const [name, text] of Object.entries(FAULTY)) {
        mkdirSync(join(folder, "work/plan"), { recursive: true });
        writeFileSync(join(folder, name), language === "tr" ? text : translateText(text, "en").text);
      }
      const result = denetimKos(folder, { snfYol: TYPE_CANON, bugun: "2026-12-26", tamListe: true });
      return result.akis.flatMap((report) => report.tanilar.map((finding) => ({ file: report.dosya, finding })));
    };
    const turkish = run("tr"), english = run("en");
    const place = ({ file, finding }: (typeof turkish)[number]): string => `${file}:${finding.satir} ${finding.kod}`;
    assert.deepEqual(english.map(place), turkish.map(place));
    const kinds = new Set(english.map((x) => x.finding.kod));
    assert.ok(kinds.size > 25, `the project is meant to be faulty, only ${kinds.size} kinds`);
    const left = english.flatMap(({ finding }) => {
      const { mesaj, oneri } = finding.dilMetinleri!.en;
      return foreignWords(`${mesaj}\n${oneri ?? ""}`, "en", ["shop_anadizin.sar", "uretir-kenari", "ana.sar"]).map((word) => `${finding.kod}: ${word} — ${mesaj} ${oneri ?? ""}`);
    });
    assert.deepEqual(left, []);
    // Türkçe dosyada iki dilin cümlesi de dosyada yazan adları anar. / In the Turkish file both sentences name what the file says.
    const layer = turkish.find((x) => x.finding.kod === "katmansız-teknoloji")!.finding;
    assert.match(layer.dilMetinleri!.en.mesaj, /^Katman "KAT-API" names neither its Takım nor its Teknoloji\..*takım: points at the Takım/u);
    assert.ok(turkish.every((x) => !("dilMetinleri" in x.finding) || x.finding.mesaj === x.finding.dilMetinleri!.tr.mesaj));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("single file: a surface that names its reader gets attached findings", () => {
  const canon = siniflamaYukle(TYPE_CANON), run = (source: string, dil?: "tr" | "en") => dogrula(ayristir(belirtecle(source)), canon, undefined, undefined, dil ? { dil } : undefined);
  const source = 'Step( id: ADM-1, status: opened, what: "x" )';
  const finding = (dil?: "tr" | "en") => run(source, dil).find((t) => t.kod === "geçersiz-durum")!;
  assert.match(finding("en").mesaj, /^"Step" \(ADM-1\) has unknown status "opened"/u);
  assert.match(finding("en").oneri!, /pending · in-progress · done · unverified · blocked/u);
  assert.match(finding("tr").mesaj, /^"Step" \(ADM-1\)/u);
  assert.match(finding().mesaj, /^"Adım" \(ADM-1\)/u, "without a reader the finding stays canonical for the audit");
});

test("audit: a folder without a root file names it in the language of the sentence", () => {
  const root = mkdtempSync(join(tmpdir(), "sarmal-message-names-"));
  try {
    const { tr, en } = denetimKos(root, { snfYol: TYPE_CANON, bugun: "2026-12-26" }).akis[0]!.tanilar[0]!.dilMetinleri!;
    assert.match(tr.mesaj, /_anadizin\.sar/u);
    assert.match(en.mesaj, /<name>_main\.sar/u);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ── Söylenen ad yazılabilir olmalı / a name in a message must be a name the engine accepts ─────
const checked = (source: string, reader: "tr" | "en") => dogrula(ayristir(belirtecle(source)), siniflamaYukle(TYPE_CANON), "x.sar", undefined, { dil: reader, ozetle: false });
const SCHEMAS = Object.entries(siniflamaYukle(TYPE_CANON).semalar ?? {}).filter(([type]) => type !== "*" && type !== "Kural");

test("advice: every value that is listed for a closed field is accepted when it is written", () => {
  let tried = 0;
  for (const [type, schema] of SCHEMAS) {
    for (const field of Object.keys({ ...siniflamaYukle(TYPE_CANON).ortakEnum, ...(schema.enum ?? {}) })) {
      const name = wordFor(field, "field", "en"), node = (value: string): string => `${wordFor(type, "type", "en")}( id: A, ${name}: ${value} )`;
      const unknown = (value: string, reader: "tr" | "en") => checked(node(value), reader).filter((t) => (t.kod === "geçersiz-enum" && t.mesaj.includes(`"${name}"`)) || t.kod === "geçersiz-durum");
      const [en, tr] = (["en", "tr"] as const).map((reader) => unknown("zzz", reader)[0]?.oneri?.replace(/^[^:]*: |\.$|`/gu, ""));
      if (en === undefined) continue;
      assert.equal(tr, en, `${type}.${field}: the two readers see different words`);
      for (const value of en.split(" · ")) { tried++; assert.deepEqual(unknown(/^\p{L}[\p{L}\p{N}_-]*$/u.test(value) ? value : `"${value}"`, "en"), [], `${type}.${field}: ${value}`); }
    }
  }
  assert.ok(tried > 300, `only ${tried} values were tried`);
  // Aile bir alanla değil kendi tanısıyla söylenir. / Families have a finding of their own.
  const family = (value: string, reader: "tr" | "en") => checked(`Type Plan9( family: ${value}, what: "y" )`, reader).find((t) => t.kod === "aile-geçersiz")?.oneri;
  assert.equal(family("foo", "tr")!.split(": ")[1], family("foo", "en")!.split(": ")[1]);
  for (const value of family("foo", "en")!.split(": ")[1]!.replace(/\.$/u, "").split(" · ")) assert.equal(family(value, "en"), undefined, value);
});

test("advice: a node without fields is told the field names of its own language", () => {
  const fields = new Set(Object.values(VOCABULARY_DATA.fields) as string[]);
  for (const [type] of SCHEMAS) for (const reader of ["en", "tr"] as const) {
    const name = wordFor(type, "type", "en");
    for (const found of checked(`${name}( color: "x" )`, reader).filter((t) => t.kod === "eksik-alan")) {
      const listed = found.mesaj.slice(found.mesaj.indexOf(": ") + 2).replace(/\.$/u, "").split(/ · (?!##)| \| |\+/u).filter((part) => /^\p{L}+$/u.test(part));
      assert.ok(listed.length > 0, found.mesaj);
      assert.deepEqual(listed.filter((part) => !fields.has(part)), [], found.mesaj);
      if (reader === "tr" && found.oneri!.includes(" için ")) assert.ok(found.oneri!.startsWith(`${name} için`), found.oneri ?? "");
    }
  }
});

test("a Turkish sentence about an English file keeps no Turkish name", () => {
  const tr = (code: string, context: TaniBaglami): string => {
    const found = taniDilineCevir(eskiTani(code, "uyarı", context, {}), "tr", "en");
    return `${found.mesaj} ${found.oneri ?? ""}`;
  };
  assert.match(tr("eksik-alan", { ad: "Döngü", kimlik: "L", secenekler: "durunca · turLimiti", enAzBiri: true }), /^"Loop" \(L\) en az bir yüz taşımalı: stopWhen · maxRounds\./u);
  assert.match(tr("tarif-eksik", { ad: "X" }), /Gövdeye ekle, parantezin içine değil\. Örnek: `Type X\( \) \{ what: "bu kavram nedir/u);
  assert.match(tr("bilinmeyen-tip", { ad: "Stp" }), /Kendi tipini tanımla: Type Stp\(/u);
  assert.match(tr("bilinmeyen-kapsam", { kod: "R", kapsam: "x", aileler: ["temel", "yuzey"] }), /joker \(global\) · aile adı \(örn\. surface · plan · agent\) · tip adı \(örn\. Theme\).*: foundation · surface\./u);
  assert.match(tr("durum-tutarsızlığı", { kod: "A", öncül: "B", öncülDurumu: "beklemede" }), /durumunu done yap, ya 'A' durumunu in-progress'e indir/u);
  assert.match(tr("bloklu-çapa", { kimlik: "A", ne: "x" }), /^⛔ Bloklu \(A\)/u);
  assert.match(tr("ham-renk", { ad: "Ekran", kimlik: "E", alan: "stil", deger: "#fff" }), /\(primary · secondary · accent · error · surface · background · neutral — kanon/u);
  assert.equal(nameAsInFile('Tip "Policy" (orkestrasyon) kanonda tanımlı; makine-zorlamalı katman (yapısal), ya da katmanı niyet yap.', "tr", "en"), 'Type "Policy" (orchestration) kanonda tanımlı; makine-zorlamalı katman (structural), ya da katmanı intent yap.');
  assert.equal(nameAsInFile("KOD listesi taşıyan kenarın adı 'bağımlı'dır; değer (metin · KOD · #anahtar · ifade) onu üretir/referans verir.", "tr", "en"), "KOD listesi taşıyan kenarın adı 'dependsOn'dur; değer (metin · KOD · #anahtar · ifade) onu üretir/referans verir.");
  assert.match(tr("geçersiz-tür", { ad: "Etmen", kimlik: "A", alan: "kalıcı", kusur: "mantiksal", deger: "zzz", tür: "mantıksal" }), /mantıksal olmalı \(yes·no\); yazılan değer: "zzz"/u);
});

test("a wrong value is shown as it is written in the file", () => {
  for (const [reader, file, written] of [["en", "en", "finished"], ["tr", "en", "finished"], ["tr", "tr", "finished"], ["en", "tr", "finished"], ["en", "en", "açık"], ["tr", "tr", "open"]] as const) {
    for (const [code, context] of [["geçersiz-durum", { kimlik: "A", deger: "bitti", written }], ["geçersiz-enum", { ad: "Ekran", kimlik: "E", alan: "durum", deger: "bitti", izinli: ["açık"], written }]] as const) {
      assert.ok(taniDilineCevir(eskiTani(code, "uyarı", context, {}), reader, file).mesaj.endsWith(`"${written}".`), `${code} ${reader} ${file}`);
    }
  }
});

test("wrong date: one whole sentence in each language", () => {
  const found = checked('Faz( kod: FAZ-X, ad: "n", hedefTarih: "31.12.2026" )', "tr").find((t) => t.kod === "geçersiz-tür")!;
  assert.equal(found.mesaj, '"Faz" (FAZ-X) — "hedefTarih" alanı ISO 8601 biçiminde bir tarih olmalı (gün belliyse YYYY-AA-GG, yalnız ay belliyse YYYY-AA, henüz bilinmiyorsa `belirsiz`); yazılan değer: "31.12.2026".');
  assert.doesNotMatch(found.mesaj, /\b(?:field|has)\b/u);
  const english = checked(`Phase( id: PHS-X, name: "n", ${wordFor("hedefTarih", "field", "en")}: "31.12.2026" )`, "en").find((t) => t.kod === "geçersiz-tür")!;
  assert.match(english.mesaj, /must be an ISO 8601 date: .* or `unknown` while/u);
});

test("syntax: the two most frequent mistakes get advice, the end of the file does not", () => {
  const broken = (source: string, reader: "tr" | "en") => {
    try { ayristir(belirtecle(source)); } catch (error) { return taniDilineCevir(sozDizimTanisi(error as SozDizimHatasi), reader, source.startsWith("Step") ? "en" : "tr"); }
    throw new Error("the source parses");
  };
  assert.equal(broken('Step( id: A name: "x" )', "en").oneri, 'If "name" starts a new field or item, put a comma before it; if it continues a text, put the whole text in quotation marks. Example: `Step( id: STP-EXAMPLE, what: "two words" )`.');
  assert.match(broken("Step( id: A, what: my long text )", "tr").oneri!, /^"long" yeni bir alan .*`Step\( id: STP-ORNEK, what: "iki sözcük" \)`\.$/u);
  assert.match(broken("Adım( kod: A, bağımlı: [ B C ] )", "tr").oneri!, /^"C" yeni bir alan ya da ögeyse önüne virgül koy/u);
  // Sözcük dosyadaki yazımıyla anılır. / The word is quoted as the file spells it.
  assert.match(broken('Step( id: A, name: x ne: "x" )', "en").mesaj, /"ne" was found/u);
  assert.equal(broken("Adım( kod: A", "tr").oneri, undefined);
});

test("syntax: the word that was found stays as the user wrote it, in both languages", () => {
  const broken = (source: string): SozDizimHatasi => {
    try { ayristir(belirtecle(source)); } catch (error) { return error as SozDizimHatasi; }
    throw new Error("the source parses");
  };
  for (const word of ["red", "park", "ad", "not", "Kural"]) for (const source of [
    `Theme( id: THM-1, colors: { "${word}": "#d64545" } )`,        // JSON alışkanlığı / a habit from JSON
    `Rule "${word}"( id: RUL-1 )`,
    `Step( id: STP-1, what: "x" ) { "${word}" }`,
    `Step( id: STP-1, "${word}": 1 )`,
    `Step( id: STP-1, dependsOn: STP-2 @${word}:3f )`,
  ]) for (const reader of ["en", "tr"] as const) {
    const error = broken(source), shown = [taniDilineCevir(sozDizimTanisi(error), reader, "en").mesaj, syntaxMessage(error, reader, "en")];
    for (const text of shown) assert.ok(text.includes(`"${word}"`), `${source} → ${text}`);
  }
  assert.equal(taniDilineCevir(sozDizimTanisi(broken('Theme( id: THM-1, colors: { "red": "x" } )')), "en", "en").mesaj, 'A map key was expected, "red" was found.');
  // Uzun sözün önerideki kısası da çevrilmez; emoji ise dilin sözcüğüdür. / The short form of a long word stays too; an emoji is a word of the language.
  const long = taniDilineCevir(sozDizimTanisi(broken('Step( id: STP-1, what: x "red · park · red · park · red · park" )')), "en", "en");
  assert.ok(long.mesaj.includes('"red · park · red · park · red · park"') && long.oneri!.includes('"red · park · red · park · red …"'), `${long.mesaj} ${long.oneri}`);
  assert.match(taniDilineCevir(sozDizimTanisi(broken("Step( id: STP-1, status: x ✅ )")), "en", "en").mesaj, /"acceptance" was found/u);
});

test("syntax: the check of a project quotes the word of the user too, on the command line and for agents", async () => {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-quoted-key-")), engine = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url)), server = fileURLToPath(new URL("../src/mcp.ts", import.meta.url));
  try {
    writeFileSync(join(folder, "shop_main.sar"), 'Project( id: PRJ-SHOP, name: "Shop", what: "a shop" )\n');
    for (const word of ["red", "not", "park", "ad"]) {
      writeFileSync(join(folder, "theme.sar"), `Theme( id: THM-A, what: "t", colors: { "${word}": "#d64545" } )\n`);
      for (const reader of ["en", "tr"] as const) {
        const expected = reader === "en" ? `A map key was expected, "${word}" was found.` : `harita anahtarı bekleniyordu, "${word}" bulundu.`;
        const finding = denetimKos(folder, { snfYol: TYPE_CANON }).sozdizimHata!.tani;
        assert.equal(taniDilineCevir(finding, reader, "en").mesaj, expected);
        const options = { encoding: "utf8", env: { ...process.env, SARMAL_DIL: reader } } as const;
        const shown = spawnSync(process.execPath, [engine, "check", folder], options);
        assert.ok(shown.stderr.includes(expected), shown.stderr);
        const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "denetle-proje", arguments: { dizin: folder } } };
        const answer = spawnSync(process.execPath, [server], { ...options, input: `${JSON.stringify(call)}\n` });
        assert.ok(answer.stdout.includes(JSON.stringify(expected).slice(1, -1)), answer.stdout || answer.stderr);
      }
    }
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("advice: the example of a missing description removes the finding", () => {
  for (const [source, ids] of [['Type Ticket( what: "a request of a customer" )', ["tarif-eksik"]], ['Ticket( id: TCK-1, what: "x" )', ["bilinmeyen-tip", "tarif-eksik"]], ['Tip Bilet( ne: "müşterinin isteği" )', ["tarif-eksik"]]] as const) for (const reader of ["en", "tr"] as const) {
    const found = checked(source, reader).find((t) => t.kod === ids[0])!;
    if (reader === "tr" && ids[0] === "bilinmeyen-tip") continue;   // Türkçe öneri yalnız biçimi gösterir / the Turkish advice shows only the form
    const example = /`((?:Tip|Type) [^`]+)`/u.exec(found.oneri!)![1]!, after = checked(`${example}\n${ids.length > 1 ? source : ""}`, reader);
    assert.deepEqual(after.filter((t) => (ids as readonly string[]).includes(t.kod)), [], `${found.oneri}`);
  }
  assert.equal(checked('Type Ticket( what: "x" )', "en")[0]!.oneri, 'Write it in the body, not in the parentheses. Example: `Type Ticket( ) { what: "<what it is, in one sentence>" }`.');
});

test("advice: no retired link, no status by hand, no root file by hand", () => {
  const texts = [TANI_METINLERI, TANI_METINLERI_EN, ONCEKI_TANI_METINLERI, ONCEKI_TANI_METINLERI_EN].flatMap((catalogue) => ["fazsız-blok", "mevsim-vadesi-geçti", "mevsim-mührü-çelişkili", "planlanmamış-çelişki"].map((code) => catalogue[code]?.oneri?.({ kod: "BLK-A", kimlik: "FAZ-A" }) ?? ""));
  for (const text of texts) assert.doesNotMatch(text, /mevsim: FAZ-|çağır BLK-/u);
  for (const code of ["fazsız-blok", "mevsim-vadesi-geçti"]) assert.ok(texts.some((text) => /`Faz\( kod: FAZ-[^)]* \) \{ Blok\(/u.test(text)), code);
  for (const catalogue of [ONCEKI_TANI_METINLERI, ONCEKI_TANI_METINLERI_EN]) {
    assert.match(catalogue["geliştirmede-çapa"]!.oneri!({})!, /durum-guncelle/u);
    assert.match(catalogue["açık-adım"]!.oneri!({ durum: "geliştirmede" })!, /durum-guncelle/u);
    assert.match(catalogue["kural-ihlali"]!.oneri!({ kusur: "girişsiz-dizin" })!, /`dogus`/u);
    assert.match(catalogue["doğuş-eksik"]!.oneri!({})!, /`takım:`.*`kullanır:`/u);
    assert.doesNotMatch(catalogue["doğuş-eksik"]!.oneri!({})!, /bağımlı/u);
  }
});

// ── İkinci inceleme / second review ─────────────────────────────────────────
test("names: a word of the user stays, also when it looks like a Turkish name", () => {
  const say = (reader: "tr" | "en", code: string, context: Parameters<typeof eskiTani>[2]): string => {
    const found = taniDilineCevir(eskiTani(code, "uyarı", context, {}), reader, "en");
    return `${found.mesaj} ${found.oneri ?? ""}`;
  };
  for (const reader of ["en", "tr"] as const) for (const word of ["red", "park", "el", "temel", "ad", "ve"]) {
    assert.ok(say(reader, "geçersiz-renk", { ad: word, deger: word }).split(`"${word}"`).length >= 3, `${reader} ${word}: ${say(reader, "geçersiz-renk", { ad: word, deger: word })}`);
    assert.ok(say(reader, "geçersiz-enum", { ad: word, kimlik: "RUL-1", alan: "otorite", deger: word, written: word, izinli: ["anayasa"] }).startsWith(`"${word}" (RUL-1)`));
    assert.ok(say(reader, "kırık-referans", { kaynak: "STP-1", kenar: "bağımlı", hedef: word }).includes(`'dependsOn: ${word}'`));
    assert.ok(say(reader, "tarif-eksik", { ad: word }).includes(`"${word}"`));
    assert.ok(say(reader, "durunca-sözlüğü", { kimlik: "LOP-1", ham: word }).includes(`"${word}"`));
  }
  // Klasör adı da kullanıcınındır: `kod/` diskte öyle durur. / A folder name belongs to the user too: `kod/` is its name on the disk.
  for (const reader of ["en", "tr"] as const) for (const folder of ["kod", "plan", "kod/apps", "Kod", "Karar", "Kural", "Proje", "Kod/apps"]) {
    const text = say(reader, "kayıp-yapı", { yol: folder });
    assert.ok(text.includes(`'${folder}'`), text);
    const moved = say(reader, "yer-uyuşmazlığı", { kod: "FIL-1", beklenen: folder, gerçek: "durum" });
    assert.ok(moved.includes("'durum'") && moved.split(`'${folder}'`).length === 3, moved);
    const back = say(reader, "yer-uyuşmazlığı", { kod: "FIL-1", beklenen: "durum", gerçek: folder });
    assert.ok(back.includes(`'${folder}'`) && back.includes("'durum'"), back);
  }
  // Beklenen tip ve kökün tipi ise dilindir. / An expected type and the type of the root belong to the language.
  for (const reader of ["en", "tr"] as const) {
    const said = (code: string, context: Parameters<typeof yeniTani>[1]): string => taniDilineCevir(yeniTani(code, context, {}), reader, "en").mesaj;
    assert.match(said("kenar-tip-uyuşmazlığı", { kaynak: "STP-1", kenar: "bağımlı", hedef: "DEC-1", beklenen: "Karar" }), /Decision/u);
    assert.match(said("kitaplıksız-kök", { kök: "Proje" }), /'Project'/u);
  }
  // Kodun yanındaki durum dilindir, kod kullanıcının. / The status next to a code belongs to the language, the code to the user.
  for (const reader of ["en", "tr"] as const) for (const code of ["STP-2", "red", "stp_a"]) {
    const text = taniDilineCevir(yeniTani("seçilemez-adım-yürütümü", { kimlik: "STP-1", kusur: "acik-oncul", sayi: 1, oncul: [`"${code}" (beklemede)`], fazdan: 0 }, {}), reader, "en").mesaj;
    assert.ok(text.includes(`"${code}" (pending)`), text);
  }
  // Yumuşayan k de korunur. / A softened k is protected too.
  const task = "Denetçi Belleğinin Yalıtımı.";
  assert.deepEqual(ownWords({ neden: task }), [task]);
  for (const reader of ["en", "tr"] as const) assert.ok(say(reader, "açık-adım", { ad: "Adım", kimlik: "STP-1", kod: "STP-1", durum: "beklemede", neden: task }).includes(task));
});

test("names: Turkish prose about an English file stays Turkish prose", () => {
  const tr = (text: string): string => nameAsInFile(text, "tr", "en");
  assert.equal(tr("ad alanı 'PRJ-X' ne yüklü evrende bir Proje kodu"), "ad alanı 'PRJ-X' ne yüklü evrende bir Project kodu");
  assert.equal(tr("ne ürettiği (üretir:) ve neye göre kabul edildiği (kabul:) yazılmamış"), "ne ürettiği (produces:) ve neye göre kabul edildiği (acceptance:) yazılmamış");
  assert.equal(tr("Örnek: `{ ... buradaki Adımlar ... }`"), "Örnek: `{ ... buradaki Step'ler ... }`");
  assert.equal(tr("ekle: görev (yapılacak iş) · kabul (ölçüt) · bağımlı · referans."), "ekle: task (yapılacak iş) · acceptance (ölçüt) · dependsOn · references.");
  assert.equal(tr('"Ekran" şuraya konur: Uygulama · Proje · Raf · bir yüzey düzeni.'), '"Screen" şuraya konur: App · Project · Shelf · bir yüzey düzeni.');
  assert.equal(tr("diğerlerini tür:yönetici/uzman yap; koşul: güven >= 0.7; yalnız katı ya da esnek değeriyle"), "diğerlerini kind:manager/specialist yap; condition: confidence >= 0.7; yalnız strict ya da flexible değeriyle");
  assert.equal(tr("Döngü koşar hedefi ve durunca koşulu; eşik katmanı; revize damgası; tamamlandı olana dek; dayanak: K-nn ya da [ K-XX, … ]"),
    "Loop runs hedefi ve stopWhen koşulu; threshold katmanı; superseded damgası; done olana dek; basedOn: DEC-… ya da [ DEC-…, … ]");
  assert.equal(tr("değeri beklemede, geliştirmede ya da tamamlandı kiplerinden biri; bağımlı/besler kenarları"), "değeri pending, in-progress ya da done kiplerinden biri; dependsOn/feeds kenarları");
});

test("endings: with and without an apostrophe in the source, every name gets the same Turkish ending", () => {
  for (const [name, english] of Object.entries(VOCABULARY_DATA.types)) for (const ending of ["ı", "ın", "a", "da", "dan", "ları", "larda", "ına", "dır"]) {
    const vowel = [...name.toLocaleLowerCase("tr")].filter((c) => /[aeıioöuü]/u.test(c)).at(-1) ?? "e", front = /[eiöü]/u.test(vowel), round = /[oöuü]/u.test(vowel);
    let spoken = ending.replace(/a/gu, front ? "e" : "a").replace(/ı/gu, front ? (round && !ending.includes("a") ? "ü" : "i") : round && !ending.includes("a") ? "u" : "ı");
    if (/[aeıioöuü]$/u.test(name) && /^[aeıiuü]/u.test(spoken)) spoken = (/n$/u.test(ending) ? "n" : ending === "ına" ? "s" : "y") + spoken;
    const joined = nameAsInFile(`bir ${name}${spoken} bak`, "tr", "en"), apart = nameAsInFile(`bir ${name}'${spoken} bak`, "tr", "en");
    if (name === "Not" || name.toLowerCase() === "ad") continue;
    assert.equal(apart, `bir ${withTurkishSuffix(english, spoken, name)} bak`, `${name}'${spoken}`);
    if (joined !== `bir ${name}${spoken} bak`) assert.equal(joined, apart, `${name}${spoken}`);
  }
  assert.equal(nameAsInFile("Hedef Adım'ı ilan et: Adım'ları, Adım'da, Adım'ına, Beceri'ye, Tema'nın", "tr", "en"), "Hedef Step'i ilan et: Step'leri, Step'te, Step'ine, Skill'e, Theme'in");
});
