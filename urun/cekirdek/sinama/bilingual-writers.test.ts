// bilingual-writers.test.ts — .sar yazan her yol dosyanın dilini korur (IKD-DIL-A04) / every writer keeps the language of the file
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { degerBicimle, satirdaDegerDegistir } from "../src/deger-yaz.ts";
import { diskTara } from "../src/denetci.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { gerekceKur, kosumYaz } from "../src/dongu.ts";
import type { DonguSonuç } from "../src/dongu.ts";
import { iskeletPlani, iskeletYaz } from "../src/iskeletci.ts";
import { adimDurumYaz, adimGeriYaz } from "../src/koniYaz.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import type { Dugum } from "../src/sozdizim.ts";
import { designmdTema, temaDesignmd } from "../src/tema-designmd.ts";
import { translateText } from "../src/translate-text.ts";
import type { Lang } from "../src/vocabulary.ts";
import { meaning } from "./bilingual-fixture.ts";
import { hostileSource } from "./hostile-source.ts";

const taxonomy = siniflamaYukle(fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)));
const parse = (source: string) => ayristir(belirtecle(source));
const english = (source: string): string => translateText(source, "en").text;
/** Metin geçici bir dosyaya yazılır, iş koşar, dosyanın son hâli döner. / Runs the work on a temporary file and returns what the file says afterwards. */
function inFile<T>(source: string, work: (path: string) => T): { text: string; result: T } {
  const folder = mkdtempSync(join(tmpdir(), "bilingual-writers-"));
  try {
    const path = join(folder, "plan.sar");
    writeFileSync(path, source);
    const result = work(path);
    return { text: readFileSync(path, "utf8"), result };
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
const setStatus = (source: string, status: string, code = "A"): string => {
  const { text, result } = inFile(source, (path) => adimDurumYaz(path, code, status));
  assert.equal(result.yazildi, true, result.sebep ?? "");
  return text;
};
/** Gerekçeli kapanış; yazılan koşu kaydı metinden çıkarılır, çünkü burada yalnız durum sözcüğü ölçülür. / Closes with a reason; the run record is cut out again, only the status word is measured here. */
const close = (source: string, said = "tamamlandı"): string => {
  const { text, result } = inFile(source, (path) => adimDurumYaz(path, "A", said, undefined, "tr", { kind: "reason", reason: "x", skipped: [], date: "2027-01-02" }));
  assert.equal(result.yazildi, true, result.sebep ?? "");
  const run = / (?:koşu: Koşum|lastRun: Run)\( [^()]* \),|, (?:koşu: Koşum|lastRun: Run)\( [^()]* \)/u;
  assert.match(text, run);
  return text.replace(run, "");
};
const outcome = (verdict = "kabul", seal: DonguSonuç["mühür"] = "VERIFIED"): DonguSonuç => ({
  adımKod: "A", karar: verdict, mühür: seal, iterasyonlar: [{ no: 0 } as never],
  gerekçe: gerekceKur("A", verdict, verdict === "kabul" ? [] : [{ mesaj: "x" }], undefined), ertelenenler: verdict === "kabul" ? [] : ["x"],
});
const writeRun = (source: string, result: DonguSonuç = outcome()): string => {
  const { text, result: written } = inFile(source, (path) => adimGeriYaz(path, "A", result, { tarih: "2026-12-26", model: "demo" }));
  assert.equal(written.yazildi, true, written.sebep ?? "");
  return text;
};
/** Metinde öteki dilin sözcüğü kalmadı mı? / No word of the other language is left. */
const pure = (source: string, lang: Lang): void => assert.equal(translateText(source, lang, "plain").changed, 0, source);

// ── DURUM / STATUS ───────────────────────────────────────────────────────────

test("durum dosyanın diliyle değişir ve yalnız o sözcük değişir / the status changes in the language of the file, nothing else does", () => {
  const turkish = `// durum: geliştirmede\nAdım( kod: A,  ad: "🍃 geliştirmede", durum:  geliştirmede, görev: "x" ) // son\n`;
  assert.equal(close(turkish), turkish.replace("durum:  geliştirmede", "durum:  tamamlandı"));
  const source = `// status: in-progress\nStep( id: A,  name: "🍃 in-progress", status:  in-progress, task: "x" ) // end\n`;
  assert.equal(close(source), source.replace("status:  in-progress", "status:  done"));
});

test("her durum her duruma çevrilir, söz hangi dilde verilirse verilsin / every status can be written, whichever language the caller uses", () => {
  const words = [["beklemede", "pending"], ["geliştirmede", "in-progress"], ["tamamlandı", "done"], ["bloklu", "blocked"], ["doğrulanmamış", "unverified"]] as const;
  for (const [from, fromEn] of words) for (const [to, toEn] of words) {
    if (to === "tamamlandı" && (from === "bloklu" || from === "doğrulanmamış")) continue;   // yasak geçiş / forbidden
    // Tamamlandı değerine geçiş kanıt ya da gerekçe ister; aynı değere yazım istemez. / A change to done needs proof or a reason; writing the same value does not.
    const write = to === "tamamlandı" && from !== to ? close : setStatus;
    for (const said of [to, toEn]) {
      assert.equal(write(`Adım( kod: A, durum: ${from}, ad: "y" )`, said), `Adım( kod: A, durum: ${to}, ad: "y" )`);
      assert.equal(write(`Step( id: A, status: ${fromEn}, name: "y" )`, said), `Step( id: A, status: ${toEn}, name: "y" )`);
    }
  }
  const { text, result } = inFile(`Step( id: A, status: blocked )`, (path) => adimDurumYaz(path, "A", "done"));
  assert.equal(result.yazildi, false, "yasak geçiş İngilizce dosyada da yasaktır / forbidden in an English file too");
  assert.equal(text, `Step( id: A, status: blocked )`);
});

test("tırnaklı ve emoji yazılmış durum değiştirilir / a quoted status and an emoji status are replaced", () => {
  assert.equal(setStatus(`Step( id: A, status: "pending", name: "y" )`, "bloklu"), `Step( id: A, status: blocked, name: "y" )`);
  assert.equal(setStatus(`Adım( kod: A, durum: ⏳, ad: "y" )`, "bloklu"), `Adım( kod: A, durum: bloklu, ad: "y" )`);
});

test("eksik durum koddan sonra yazılır ve uyarı doğmaz / a missing status goes after the id and raises no finding", () => {
  const cases: [string, string][] = [
    [`Adım( kod: A, ad: "x" )`, `Adım( kod: A, durum: beklemede, ad: "x" )`],
    [`Adım( kod: A )`, `Adım( kod: A, durum: beklemede )`],
    [`Adım(kod:A)`, `Adım(kod:A, durum: beklemede)`],
    [`Adım( kod: "A" /* c */, ad: "x" )`, `Adım( kod: "A" /* c */, durum: beklemede, ad: "x" )`],
    [`Adım( kod: A,\n      ad: "x" )`, `Adım( kod: A, durum: beklemede,\n      ad: "x" )`],
    [`Adım(\n  kod:   A,   // kimlik\n  bağımlı: [],\n)`, `Adım(\n  kod:   A,   // kimlik\n  durum: beklemede,\n  bağımlı: [],\n)`],
    [`Adım(\n  kod: A,\n  ne: "x",\n)`, `Adım(\n  kod: A,\n  durum: beklemede,\n  ne: "x",\n)`],
    [`Adım(\r\n  kod:     A,\r\n  bağımlı: [],\r\n)`, `Adım(\r\n  kod:     A,\r\n  durum:   beklemede,\r\n  bağımlı: [],\r\n)`],
    [`Adım(\n  kod: A\n)`, `Adım(\n  kod: A, durum: beklemede\n)`],
    [`Katman( kod: K ) { Adım( kod: A ) { ne: "x" } }`, `Katman( kod: K ) { Adım( kod: A, durum: beklemede ) { ne: "x" } }`],
  ];
  for (const [source, expected] of cases) assert.equal(setStatus(source, "beklemede"), expected);
  assert.equal(setStatus(`Step(\n  id:        A,\n  dependsOn: [],\n)`, "beklemede"), `Step(\n  id:        A,\n  status:    pending,\n  dependsOn: [],\n)`);
  assert.equal(setStatus(`Step( id: A, name: "x" )`, "beklemede"), `Step( id: A, status: pending, name: "x" )`);
  for (const source of [`Adım( kod: A, ad: "x" )`, `Step( id: A, name: "x" )`]) {
    for (const text of [setStatus(source, "beklemede"), writeRun(source)]) assert.ok(!dogrula(parse(text), taxonomy).some((t) => t.kod === "kod-ilk-değil"), text);
  }
});

test("dili belli olmayan dosyada projenin dili geçerlidir / a file that does not tell its language gets the project's", () => {
  const source = `🍃( 🆔: A )`;
  for (const [root, expected] of [[`Project( id: P, name: "x" )`, `🍃( 🆔: A, status: pending )`], [`Proje( kod: P, ad: "x" )`, `🍃( 🆔: A, durum: beklemede )`]] as const) {
    const { text } = inFile(source, (path) => { writeFileSync(join(path, "..", "x_anadizin.sar"), root); adimDurumYaz(path, "A", "beklemede"); });
    assert.equal(text, expected);
  }
});

test("ayrık yazılmış harf yazma yerini kaydırmaz / decomposed letters do not move the place of writing", () => {
  const source = `Adım( ad: "güzel çözüm", kod: A, durum: beklemede )\n`.normalize("NFD");
  assert.equal(setStatus(source, "bloklu"), source.replace("beklemede", "bloklu"));
});

/** Adımın durumu ve koşusu dışında ağaç. / The tree without the status and the run of the step. */
function rest(source: string, code: string): string {
  const program = parse(source);
  let done = false;
  const visit = (d: Dugum): void => {
    if (!done && d.ad === "Adım" && d.parametreler.some((p) => p.ad === "kod" && p.deger.metin === code)) {
      done = true;
      for (const list of [d.parametreler, d.ozellikler]) for (const name of ["durum", "koşu"]) {
        const i = list.findIndex((p) => p.ad === name);
        if (i >= 0) list.splice(i, 1);
      }
    }
    d.cocuklar.forEach(visit);
  };
  program.bildirimler.forEach(visit);
  return meaning(program);
}

/** Dosyadaki ilk Adımın kodu. / The id of the first step of the file. */
function firstStep(source: string): string | undefined {
  const find = (d: Dugum): string | undefined => (d.ad === "Adım" ? d.parametreler.find((p) => p.ad === "kod")?.deger.metin : undefined) ?? d.cocuklar.map(find).find((x) => x !== undefined);
  return parse(source).bildirimler.map(find).find((x) => x !== undefined);
}

test("zor dosyada yazma ya doğrudur ya da hiç olmaz / on a hard file the write is right or does not happen", () => {
  let written = 0;
  inFile("", (path) => {
    for (let seed = 0; seed < 100; seed++) for (const lang of ["tr", "en"] as const) {
      const source = translateText(hostileSource(seed), lang, "plain").text, code = firstStep(source);
      if (code === undefined) continue;
      for (const work of [() => adimDurumYaz(path, code, "geliştirmede"), () => adimGeriYaz(path, code, outcome())]) {
        writeFileSync(path, source);
        const result = work(), text = readFileSync(path, "utf8");
        if (!result.yazildi) { assert.equal(text, source, `${seed}: reddedilen dosya aynı kalır / a refused file stays`); continue; }
        written++;
        assert.equal(rest(text, code), rest(source, code), `${seed} ${lang}`);
        pure(text, lang);
      }
    }
  });
  assert.ok(written > 100, `yalnız ${written} yazma sınandı`);
});

// ── KOŞU KAYDI / RUN RECORD ──────────────────────────────────────────────────

test("koşu kaydı İngilizce dosyada baştan sona İngilizcedir / a run record in an English file is English throughout", () => {
  assert.equal(writeRun(`Step( id: A, name: "x", status: in-progress, task: "y" )`),
    `Step( id: A, name: "x", status: done, lastRun: Run( id: KSM-A, what: "Orchestrator run: The step was accepted with the auditor's approval and behavioural evidence.", ` +
    `seal: VERIFIED, decision: accept, iteration: 1, date: "2026-12-26", model: "demo" ), task: "y" )`);
  const failed = writeRun(`Step( id: A )`, outcome("eskalasyon", "BLOCKED"));
  assert.match(failed, /^Step\( id: A, status: blocked, lastRun: Run\( .*with 'escalation' — open findings: 1\..*decision: escalation/u);
  for (const text of [failed, writeRun(`Step( id: A )`)]) { pure(text, "en"); assert.deepEqual(foreignWords(text, "en"), []); }
  assert.equal(writeRun(failed).match(/Run\(/gu)?.length, 1, "ikinci koşu üstüne yazar / the second run replaces the first");
});

test("Türkçe koşu kaydının sözleri bugünkü gibidir / the Turkish record says what it said before", () => {
  assert.equal(kosumYaz(outcome(), { tarih: "2026-12-26", model: "demo" }),
    `koşu: Koşum( kod: KSM-A, ne: "ŞEF koşusu: Adım denetçi onayı + davranışsal kanıtla kabul edildi.", mühür: VERIFIED, karar: kabul, iterasyon: 1, tarih: "2026-12-26", model: "demo" )`);
  assert.match(kosumYaz(outcome("eskalasyon")), /Döngü 'eskalasyon' ile sonlandı — 1 açık bulgu\./u);
});

test("başkasının cümlesi çevrilmez / a sentence written by somebody else is not translated", () => {
  const own = { ...outcome(), gerekçe: { ne: "Elle yazılmış özet", kanıt: "a.test.ts:3" } };
  assert.match(kosumYaz(own, undefined, "en"), /what: "Orchestrator run: Elle yazılmış özet".*evidence: "a\.test\.ts:3"/u);
});

// ── TEK DEĞER / ONE VALUE ────────────────────────────────────────────────────

test("işleç okunan sözcük çıplak yazılmaz / a word that reads as an operator is quoted", () => {
  for (const word of ["ve", "veya", "değil", "and", "or", "not"]) {
    assert.equal(degerBicimle(word), `"${word}"`);
    const line = `  not: eski`, next = satirdaDegerDegistir(line, 8, 4, word)!;
    assert.equal(parse(`Adım( kod: A ) {\n${next}\n  ne: x\n}`).bildirimler[0]!.ozellikler[0]!.deger.metin, word);
  }
});

// ── İSKELET VE TEMA / SCAFFOLD AND THEME ─────────────────────────────────────

test("iskelet Adım dosyasını dosyanın diliyle yazar / the scaffold writes a step file in the language of the file", () => {
  const source = `Blok( kod: B, ad: "kimlik" ) { Adım( kod: A, ad: "giriş", görev: "form", bağımlı: [ C ], durum: beklemede ) }`;
  const [turkish, translated] = [source, english(source)].map((s) => iskeletPlani(parse(s), taxonomy).ogeler);
  assert.deepEqual(translated!.map((o) => [o.tur, o.yol, o.kod, o.durum]), turkish!.map((o) => [o.tur, o.yol, o.kod, o.durum]), "aynı klasörler / the same folders");
  const file = translated!.find((o) => o.tur === "dosya")!.icerik!;
  assert.match(file, /^---\nid: A\nname: giriş\nkind: step\n---\n/u);
  assert.deepEqual(file.match(/^## .*$/gmu), ["## task", "## references", "## acceptance", "## protected", "## dependsOn", "## boundary", "## links (edges)"]);
  assert.match(file, /^## task\nform$/mu);
  assert.deepEqual(foreignWords(file, "en", ["giriş", "denetle", "ogret"]), []);
  assert.match(turkish!.find((o) => o.tur === "dosya")!.icerik!, /^---\nkod: A\nad: giriş\ntür: adım\n---\n\n> 🚪 Bu dosya bir Sarmal iskelet ürünüdür/u);
});

test("denetim İngilizce Adım dosyasının kimliğini de okur / the audit reads the id of an English step file too", () => {
  const folder = mkdtempSync(join(tmpdir(), "bilingual-scaffold-"));
  try {
    const plan = iskeletPlani(parse(`Block( id: B, name: "x" ) { Step( id: STP-1, name: "y" ) }`), taxonomy);
    iskeletYaz(plan, folder);
    assert.equal(diskTara(folder).girdiler.find((e) => e.yol === "x/y.md")?.kod, "STP-1");
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("tema istenen dilde yazılır ve aynı DESIGN.md geri gelir / a theme is written in the asked language and gives the same DESIGN.md", () => {
  const design = `---\nname: Heritage\ncolors:\n  primary: "#1A1C1E"\n  tertiary: "#B8422E"\n  accent: "#FFFFFF"\ntypography:\n  body-md:\n    fontFamily: Public Sans\n    fontSize: 1rem\n  label-caps:\n    fontFamily: Mono\n    fontSize: 0.75rem\nrounded:\n  sm: 4px\nspacing:\n  md: 16px\n---\n`;
  const turkish = designmdTema(design), theme = designmdTema(design, "en");
  assert.equal(theme, `Theme( id: TEM-Heritage, what: "Heritage theme" ) {
  colors: { primary: "#1A1C1E", tertiary: "#B8422E", accent: "#FFFFFF" }
  typography: { body: "Public Sans 1rem", label: "Mono 0.75rem" }
  radius: { sm: "4px" }
  spacing: { md: "16px" }
}
`);
  pure(theme, "en");
  assert.match(temaDesignmd(parse(theme)), /primary: .*\n  tertiary: .*\n  accent: .*\ntypography:\n  body-md:/u);
  assert.equal(temaDesignmd(parse(theme)), temaDesignmd(parse(turkish)).replaceAll("Heritage teması", "Heritage theme"));
});
