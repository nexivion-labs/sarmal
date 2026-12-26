// ═══════════════════════════════════════════════════════════════════════════
// message-names.test.ts — cümle okuyanı, ad dosyayı izler (IKD-DIL-A05)
//                         the sentence follows the reader, the names follow the file
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { denetimKos } from "../src/denetim.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { canonicalDiagnostic, diagnosticName, nameAsInFile, ownWords } from "../src/message-names.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { ONCEKI_TANI_METINLERI, ONCEKI_TANI_METINLERI_EN, TANI_METINLERI, TANI_METINLERI_EN, attachToFile, eskiTani, taniDilineCevir, yeniTani, type TaniBaglami } from "../src/tani-metinleri.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { SABIT_TANI_KODLARI, taniKodCoz } from "../src/tani-sicili.ts";
import { translateText } from "../src/translate-text.ts";
import { withTurkishSuffix } from "../src/turkish-suffix.ts";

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
  assert.match(taniDilineCevir(finding, "en", "tr").mesaj, /^Blok "BLK-A" carries no Katman\. A Blok produces/u);
  assert.match(taniDilineCevir(finding, "en", "en").mesaj, /^Block "BLK-A" carries no Layer\. A Block produces/u);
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
  assert.match(missing!, /missing required fields: name · what \| name · rationale\./u);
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
  const shelf = attachToFile(yeniTani("adımsız-kapsayıcı", { tip: "Blok", kimlik: "BLK-PLAN" }, {}), "en"), library = attachToFile(yeniTani("geçersiz-kat", { kimlik: "KTP-IS", kat: "0" }, {}), "en");
  assert.match(shelf.dilMetinleri!.en.mesaj, /^Block "BLK-PLAN"/u);
  assert.match(library.dilMetinleri!.en.mesaj, /of Library "KTP-IS"/u, "a code of the user is not an example code");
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
    'Reminder "HTR-OWN" has fired and is waiting to be closed: the Step "ADM-TARGET" it waits for is complete, yet it still says `status: decided`.');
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
    assert.match(layer.dilMetinleri!.en.mesaj, /^Katman "KAT-API" has no ground binding .*takım: points at the Takım/u);
    assert.ok(turkish.every((x) => !("dilMetinleri" in x.finding) || x.finding.mesaj === x.finding.dilMetinleri!.tr.mesaj));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("single file: a surface that names its reader gets attached findings", () => {
  const canon = siniflamaYukle(TYPE_CANON), run = (source: string, dil?: "tr" | "en") => dogrula(ayristir(belirtecle(source)), canon, undefined, undefined, dil ? { dil } : undefined);
  const source = 'Step( id: ADM-1, status: opened, what: "x" )';
  const finding = (dil?: "tr" | "en") => run(source, dil).find((t) => t.kod === "geçersiz-durum")!;
  assert.match(finding("en").mesaj, /^"Step" \(ADM-1\) has unknown status "opened"/u);
  assert.match(finding("en").oneri!, /`pending` · `in-progress` · `done` · `unverified` · `blocked`/u);
  assert.match(finding("tr").mesaj, /^"Step" \(ADM-1\)/u);
  assert.match(finding().mesaj, /^"Adım" \(ADM-1\)/u, "without a reader the finding stays canonical for the audit");
});

test("audit: a folder without a root file names it in the language of the sentence", () => {
  const root = mkdtempSync(join(tmpdir(), "sarmal-message-names-"));
  try {
    const { tr, en } = denetimKos(root, { snfYol: TYPE_CANON, bugun: "2026-12-26" }).akis[0]!.tanilar[0]!.dilMetinleri!;
    assert.match(tr.mesaj, /_anadizin\.sar/u);
    assert.match(en.mesaj, /<project>_main\.sar/u);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
