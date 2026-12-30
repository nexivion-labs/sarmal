// ═══════════════════════════════════════════════════════════════════════════
// company-birth.test.ts — 🏢 Şirket binası doğuşu / the birth of a company building (IKD-DIL-A09)
//
//   Doğuş aracının üçüncü türü tek çağrıda bir şirket binası kurar: birinci katta yönetim katı ve yasa rafları,
//   ikinci katta verilen ofisler. Bina iki dilde denetimden temiz geçer; logo çekirdeğin süzgecinden geçmeden yazılmaz.
//   The third kind of the birth tool builds a company building in one call: the management floor with its law shelves
//   on floor 1 and the given offices on floor 2. The building passes the audit in both languages, and a logo is never
//   written before it has passed the filter of the engine.
// ═══════════════════════════════════════════════════════════════════════════
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { binaOku, OWN_CORE, type LogoKusuru } from "../src/bina.ts";
import { dilBaglami } from "../src/dil-baglami.ts";
import { dogusManifesti, dogusRaporu, dogusSorusu, dogusTuruCoz, dogusYaz, logoRedMetni } from "../src/dogus.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { assertTwins, DATE, findings, PRODUCT_NAMES } from "./birth-fixture.ts";

const ENGINE = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url));
const base = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-company-")));
after(() => rmSync(base, { recursive: true, force: true }));
let count = 0;
const newFolder = (): string => { const d = join(base, `t${++count}`); mkdirSync(d); return d; };
const OFFICES = ["Alpha", "Beta Works"];
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>\n';

/** Doğan binanın çatı dosyası ve bina okuması. / The root file of a new building and what the engine reads from it. */
function building(root: string, ending: string) {
  const file = readdirSync(root).find((n) => n.endsWith(ending));
  assert.ok(file, `no root file that ends with ${ending}`);
  const read = binaOku(ayristir(belirtecle(readFileSync(join(root, file), "utf8"))), join(root, file));
  assert.ok(read, "the root file has no workspace");
  return { file, read };
}

for (const [lang, ending, management, law, plan] of [
  ["tr", "_anadizin.sar", "kurum", ["yasa/anayasa/anayasa.sar", "yasa/yonetmelik/yonetmelik.sar", "yasa/kararlar/kararlar.sar", "yasa/arayuz/arayuz.sar"], "is/plan/faz/1_dogus.sar"],
  ["en", "_main.sar", "management", ["law/constitution/constitution.sar", "law/regulations/regulations.sar", "law/decisions/decisions.sar", "law/interface/interface.sar"], "work/plan/phase/1_foundation.sar"],
] as const) {
  test(`a company building born in ${lang} passes the audit with zero errors and zero warnings`, () => {
    const root = newFolder();
    const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    assert.equal(result.tur, "sirket");
    assert.deepEqual(result.ofisler, OFFICES);
    assert.deepEqual(findings(root), []);
  });

  test(`the building born in ${lang} has the management floor on floor 1 and every office on floor 2`, () => {
    const root = newFolder();
    dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    const { file, read } = building(root, ending);
    assert.deepEqual(read.katlar, [1, 2]);
    const floor = (n: number) => read.kitapliklar.filter((k) => k.kendiKati === n);
    assert.deepEqual(floor(1).map((k) => k.dizin), [join(root, management)]);
    assert.deepEqual(floor(1).map((k) => k.ad), [lang === "en" ? "Management" : "Yönetim"]);
    assert.deepEqual(floor(2).map((k) => k.ad), OFFICES);
    // Ofis klasörü diskte vardır ve depoya girecek bir dosya taşır. / The folder of an office exists and holds a file that goes into the repository.
    for (const office of floor(2)) assert.ok(readdirSync(office.dizin).length > 0, `${office.dizin} is empty`);
    // Öz kitaplığı görünen adıyla doğar ve klasörü doğuş düzeninin klasörüdür. / The core library has a name, and its folder is the one of the layout.
    // Bina okuması onu öz kitaplığı olarak tanır, böylece bina görünümüne girmez. / The building reading knows it as the core library, so it stays out of the building view.
    const core = read.kitapliklar.find((k) => k.dizin === join(root, OWN_CORE[lang].folder));
    assert.ok(core && !core.ad.includes(" "), `the core library of ${file} has no short name`);
    assert.ok(read.ozDizinleri?.includes(core.dizin), "the building reading does not know the core library");
  });

  test(`the management floor born in ${lang} has four law shelves with a file each and no temporary escape`, () => {
    const root = newFolder();
    dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    for (const path of law) assert.ok(existsSync(join(root, management, path)), `${path} is missing`);
    const foundation = readFileSync(join(root, management, plan), "utf8");
    assert.ok(!/teknolojiBağımsız|stackAgnostic/u.test(foundation), "the foundation layer still has the escape for a missing technology");
  });
}

test("an English company building has no Turkish word in any file", () => {
  for (const file of dogusManifesti("Acme", DATE, "sirket", undefined, "en", { ofisler: OFFICES })) {
    assert.deepEqual(foreignWords(file.yol.replace(/[/_.-]/gu, " "), "en"), [], `folder or file name: ${file.yol}`);
    assert.ok(!file.icerik.includes("{{"), `${file.yol} still has a placeholder`);
    if (/(?:^|\/)(?:AGENTS|CLAUDE)\.md$/u.test(file.yol)) assert.equal(file.icerik, dilBaglami(DATE, "en"), file.yol);
    else assert.deepEqual(foreignWords(file.icerik, "en", PRODUCT_NAMES), [], file.yol);
  }
});

test("a valid logo is copied to the brand shelf and written into the root file", () => {
  for (const [lang, ending, shelf] of [["tr", "_anadizin.sar", "oz/marka"], ["en", "_main.sar", "core/brand"]] as const) {
    const root = newFolder(), logo = join(newFolder(), "Acme Mark.svg");
    writeFileSync(logo, SVG);
    const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES, logo });
    assert.equal(result.logo, `${shelf}/acme-mark.svg`);
    assert.equal(readFileSync(join(root, shelf, "acme-mark.svg"), "utf8"), SVG);
    assert.equal(building(root, ending).read.logo?.yol, `${shelf}/acme-mark.svg`);
    assert.deepEqual(findings(root), []);
  }
});

test("a logo that is not an SVG or that carries a script is not written, and the report says why", () => {
  const folder = newFolder();
  const cases: ReadonlyArray<readonly [name: string, content: string, reason: LogoKusuru]> = [
    ["mark.png", "not an svg", "svg-değil"],
    ["mark.svg", '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "betik"],
    ["missing.svg", "", "yok"],
  ];
  for (const [name, content, reason] of cases) {
    const root = newFolder(), logo = join(folder, name);
    if (content) writeFileSync(logo, content);
    const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, "en", { ofisler: OFFICES, logo });
    assert.equal(result.logo, undefined, name);
    assert.equal(result.logoReddi, reason, name);
    assert.equal(building(root, "_main.sar").read.logo, undefined, name);
    assert.ok(!existsSync(join(root, "core/brand")), `${name} was copied`);
    assert.deepEqual(findings(root), [], name);
    // Rapor nedeni okuyanın dilinde söyler. / The report gives the reason in the language of the reader.
    for (const reader of ["tr", "en"] as const) assert.ok(dogusRaporu(result, root, reader).includes(logoRedMetni(reason, reader)), `${name}: the ${reader} report is silent`);
  }
});

test("a building without offices and without a logo is born clean", () => {
  const root = newFolder();
  const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, "en");
  assert.deepEqual(result.ofisler, []);
  assert.deepEqual(building(root, "_main.sar").read.katlar, [1]);
  assert.deepEqual(findings(root), []);
});

test("the kind is understood in both languages, and the question names all three kinds", () => {
  for (const answer of ["sirket", "şirket", "şirket binası", "3", "company", "Company building"]) assert.equal(dogusTuruCoz(answer), "sirket", answer);
  for (const lang of ["tr", "en"] as const) assert.match(dogusSorusu(lang), /③/u, lang);
});

test("the project and the workspace kinds write no file of the company building", () => {
  for (const lang of ["tr", "en"] as const) {
    for (const kind of ["proje", "calisma-alani"] as const) {
      const paths = dogusManifesti("Acme", DATE, kind, undefined, lang).map((f) => f.yol).join("\n");
      assert.ok(!/yasa\/|law\/|\.gitkeep/u.test(paths), `${lang} ${kind}`);
    }
  }
});

test("an office that would take a folder of the building itself is refused before anything is written", () => {
  for (const [lang, name] of [["en", "Management"], ["en", "Core"], ["tr", "Kurum"], ["tr", "Oz"]] as const) {
    const root = newFolder();
    assert.throws(() => dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: ["Alpha", name] }), new RegExp(name, "u"), `${lang} ${name}`);
    assert.deepEqual(readdirSync(root), [], `${lang} ${name}: files were written`);
  }
});

test("office names are trimmed, an empty name and a repeated name are dropped", () => {
  const root = newFolder();
  const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, "en", { ofisler: [" Alpha ", "", "alpha", "Beta \"Labs\""] });
  assert.deepEqual(result.ofisler, ["Alpha", 'Beta "Labs"']);
  assert.deepEqual(building(root, "_main.sar").read.kitapliklar.filter((k) => k.kendiKati === 2).map((k) => k.ad), ["Alpha", 'Beta "Labs"']);
  assert.deepEqual(findings(root), []);
});

test("a company building is refused in a folder that already has a root file, and nothing is written there", () => {
  const snapshot = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: "utf8" }).sort();
  for (const lang of ["tr", "en"] as const) {
    for (const first of ["proje", "calisma-alani", "sirket"] as const) {
      const root = newFolder();
      dogusYaz(root, "Acme", DATE, first, undefined, lang, { ofisler: ["Alpha"] });
      const before = snapshot(root);
      assert.throws(() => dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: ["Alpha", "Legal"] }), /_anadizin\.sar|_main\.sar/u, `${lang} ${first}`);
      assert.deepEqual(snapshot(root), before, `${lang} ${first}: files were written`);
    }
  }
});

test("office names that cannot be written are left out and named in the result and in the report", () => {
  for (const [lang, names, written, dropped] of [
    ["tr", ["Satış", "Satis", "Ürün", "Urun", "IT", "it"], ["Satış", "Ürün", "IT"], ["Satis", "Urun", "it"]],
    ["en", ["Sales", "المبيعات", "销售", "L".repeat(300)], ["Sales"], ["المبيعات", "销售", "L".repeat(300)]],
  ] as const) {
    const root = newFolder();
    const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: names });
    assert.deepEqual(result.ofisler, written, lang);
    assert.deepEqual(result.atlananOfisler, dropped, lang);
    assert.deepEqual(findings(root), [], lang);
    for (const reader of ["tr", "en"] as const) assert.ok(dogusRaporu(result, root, reader).includes(`"${dropped[0]}"`), `${lang}: the ${reader} report is silent`);
  }
});

test("the handover of the management floor speaks of writing the law, not of choosing a technology", () => {
  for (const [lang, path, wrong] of [["tr", "kurum/is/durum/durum_devir.sar", /mimari diyalog/u], ["en", "management/work/status/handover.sar", /architecture dialogue/u]] as const) {
    const file = dogusManifesti("Acme", DATE, "sirket", undefined, lang).find((f) => f.yol === path);
    assert.ok(file, `${path} is not in the manifest`);
    assert.doesNotMatch(file.icerik, wrong, path);
    assert.match(file.icerik, lang === "en" ? /constitution/u : /anayasa/u, path);
  }
});

test("the command line creates a company building with offices and a logo in both languages", () => {
  const logo = join(newFolder(), "mark.svg");
  writeFileSync(logo, SVG);
  for (const [lang, args, ending, office, shelf] of [
    ["tr", ["doğuş", "--tur", "sirket", "--ad", "Acme", "--ofisler", "Ürün, Satış"], "_anadizin.sar", "Ürün", "oz/marka/mark.svg"],
    ["en", ["new", "--kind", "company", "--name", "Acme", "--offices", "Product, Sales"], "_main.sar", "Product", "core/brand/mark.svg"],
  ] as const) {
    const root = newFolder();
    const run = spawnSync(process.execPath, [ENGINE, args[0], root, ...args.slice(1), "--logo", logo, "--lang", lang], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: lang } });
    assert.equal(run.status, 0, run.stderr);
    const { read } = building(root, ending);
    assert.deepEqual(read.kitapliklar.filter((k) => k.kendiKati === 2).map((k) => k.ad)[0], office);
    assert.equal(read.logo?.yol, shelf);
    assert.deepEqual(findings(root), [], lang);
  }
});

test("the command line refuses a reserved office name with one clear line and says when offices are ignored", () => {
  const refused = spawnSync(process.execPath, [ENGINE, "new", newFolder(), "--kind", "company", "--offices", "Alpha,Core", "--lang", "en"], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "en" } });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /^✖ .*Core/u);
  assert.doesNotMatch(refused.stderr, /\n\s+at /u, "the error still prints a stack trace");
  const ignored = spawnSync(process.execPath, [ENGINE, "new", newFolder(), "--kind", "project", "--offices", "Alpha", "--lang", "en"], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "en" } });
  assert.equal(ignored.status, 0, ignored.stderr);
  assert.match(ignored.stderr, /--offices/u);
});

const COMPANY_TWINS: Readonly<Record<string, string>> = {
  company_main: "sirket_anadizin", management_main: "yonetim_anadizin", management_1_foundation: "yonetim_1_dogus", management_handover: "yonetim_durum_devir",
  constitution: "anayasa", regulations: "yonetmelik", decisions: "kararlar", interface: "arayuz",
};

test("every English template of the company building is the same tree as its Turkish twin", () => assertTwins("dogus/", COMPANY_TWINS, ".sar"));
