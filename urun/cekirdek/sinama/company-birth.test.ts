// ═══════════════════════════════════════════════════════════════════════════
// company-birth.test.ts — 🏢 Şirket binası doğuşu / the birth of a company building (IKD-DIL-A09)
//
//   Doğuş aracının üçüncü türü tek çağrıda bir şirket binası kurar: birinci katta yönetim katı ve yasa rafları,
//   ikinci katta verilen ofisler. Bina iki dilde denetimden temiz geçer; logo çekirdeğin süzgecinden geçmeden yazılmaz.
//   The third kind of the birth tool builds a company building in one call: the management floor with its law shelves
//   on floor 2, the top floor, and the given offices on floor 1. The building passes the audit in both languages, and a logo is never
//   written before it has passed the filter of the engine.
// ═══════════════════════════════════════════════════════════════════════════
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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

  test(`the building born in ${lang} has the management floor on floor 2, the top floor, and every office on floor 1`, () => {
    const root = newFolder();
    dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    const { file, read } = building(root, ending);
    assert.deepEqual(read.katlar, [1, 2]);
    const floor = (n: number) => read.kitapliklar.filter((k) => k.kendiKati === n);
    assert.deepEqual(floor(2).map((k) => k.dizin), [join(root, management)]);
    assert.deepEqual(floor(2).map((k) => k.ad), [lang === "en" ? "Management" : "Yönetim"]);
    assert.deepEqual(floor(1).map((k) => k.ad), OFFICES);
    // Ofis klasörü diskte vardır ve depoya girecek bir dosya taşır. / The folder of an office exists and holds a file that goes into the repository.
    for (const office of floor(1)) assert.ok(readdirSync(office.dizin).length > 0, `${office.dizin} is empty`);
    // Öz kitaplığı görünen adıyla doğar ve klasörü doğuş düzeninin klasörüdür. / The core library has a name, and its folder is the one of the layout.
    // Bina okuması onu öz kitaplığı olarak tanır, böylece bina görünümüne girmez. / The building reading knows it as the core library, so it stays out of the building view.
    const core = read.kitapliklar.find((k) => k.dizin === join(root, OWN_CORE[lang].folder));
    assert.ok(core && !core.ad.includes(" "), `the core library of ${file} has no short name`);
    assert.ok(read.ozDizinleri?.includes(core.dizin), "the building reading does not know the core library");
  });

  // IKD-BIN-A13 (Founder kuralı 2027-01-01): yönetim katı plan taşımaz. Doğan yönetim projesinde plan rafı, Faz dosyası
  // ve Adım yoktur; plan kendi projesinin klasöründe yaşar. / The management floor is born without a plan.
  test(`the management floor born in ${lang} has four law shelves with a file each and carries no plan`, () => {
    const root = newFolder();
    dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    for (const path of law) assert.ok(existsSync(join(root, management, path)), `${path} is missing`);
    assert.ok(!existsSync(join(root, management, plan)), `${plan} was born on the management floor`);
    assert.ok(!existsSync(join(root, management, dirname(dirname(plan)))), "the plan shelf was born on the management floor");
    const files = dogusManifesti("Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES }).filter((f) => f.yol.startsWith(`${management}/`) && f.yol.endsWith(".sar"));
    for (const f of files) assert.ok(!/^\s*(?:Faz|Blok|Adım|Phase|Block|Step)\(/mu.test(f.icerik), `${f.yol} declares a plan node`);
    const rootFile = files.find((f) => f.yol.endsWith(ending))!.icerik;
    assert.ok(!/RAF-PLAN|SHF-PLAN/u.test(rootFile), "the root file of the management floor declares a plan shelf");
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
  assert.deepEqual(building(root, "_main.sar").read.katlar, [2]);   // yönetim en üst kattır; ofis yokken birinci kat boştur (IKD-BIN-A10) / management is the top floor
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
  assert.deepEqual(building(root, "_main.sar").read.kitapliklar.filter((k) => k.kendiKati === 1).map((k) => k.ad), ["Alpha", 'Beta "Labs"']);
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
    assert.deepEqual(read.kitapliklar.filter((k) => k.kendiKati === 1).map((k) => k.ad)[0], office);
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
  company_main: "sirket_anadizin", management_main: "yonetim_anadizin", management_handover: "yonetim_durum_devir",
  constitution: "anayasa", regulations: "yonetmelik", decisions: "kararlar", interface: "arayuz",
};

test("every English template of the company building is the same tree as its Turkish twin", () => assertTwins("dogus/", COMPANY_TWINS, ".sar"));

// ── 🧱 IKD-BIN-A07: ZEMİN, OFİSLERİ TOPLAYAN KLASÖR VE ÜÇ KUVVET (Founder kararı 2026-12-30) ─────
//   Doğuş zemin katını, ofisleri tek klasörde toplamayı ve numaralı ofis klasörlerini isteğe bağlı kurar;
//   yönetim katı her zaman üç kuvvetin kitaplıklarıyla doğar: yasa, iş ve denetim.
//   The birth builds the ground floor, a folder that gathers the offices and numbered office folders on request;
//   the management floor is always born with the libraries of the three powers.
for (const [lang, ending, management, wrapper, ground, audit] of [
  ["tr", "_anadizin.sar", "kurum", "ofisler", ["Omurga", "Ortak"], ["denetim/guvenlik", "denetim/hukumler"]],
  ["en", "_main.sar", "management", "offices", ["Platform", "Shared"], ["audit/security", "audit/verdicts"]],
] as const) {
  test(`a building born in ${lang} with a ground floor, gathered and numbered offices passes the audit and reads as floors 0, 1 and 2`, () => {
    const root = newFolder();
    const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES, zemin: ground, ofisKlasoru: wrapper, numarali: true });
    assert.deepEqual([result.zemin, result.ofisKlasoru, result.ofisler], [[...ground], wrapper, OFFICES]);
    assert.deepEqual(findings(root), []);
    const { read } = building(root, ending);
    assert.deepEqual(read.katlar, [0, 1, 2]);
    const floor = (n: number) => read.kitapliklar.filter((k) => k.kendiKati === n);
    assert.deepEqual(floor(0).map((k) => k.ad), [...ground]);
    assert.deepEqual(floor(1).map((k) => k.ad), OFFICES);
    // Toplayan klasörün kendi katı yoktur; ofisler onun içinde, sıra numarasıyla durur.
    // The gathering folder has no floor of its own; the offices stand inside it with their number.
    const gathering = read.kitapliklar.find((k) => k.dizin === join(root, wrapper));
    assert.ok(gathering && gathering.kendiKati === undefined && gathering.kat === undefined, "the gathering folder carries a floor");
    assert.deepEqual(floor(1).map((k) => k.dizin), [join(root, wrapper, "01_alpha"), join(root, wrapper, "02_beta_works")]);
    // Boş doğan her klasör depoya girecek bir dosya taşır. / Every folder that is born empty holds a file that goes into the repository.
    for (const k of [...floor(0), ...floor(1)]) assert.deepEqual(readdirSync(k.dizin), [".gitkeep"], k.dizin);
    for (const shelf of audit) assert.deepEqual(readdirSync(join(root, management, shelf)), [".gitkeep"], shelf);
    const report = dogusRaporu(result, root, lang);
    assert.ok(report.includes(ground.join(", ")) && report.includes(`"${wrapper}"`), "the report does not name the ground floor and the gathering folder");
  });

  test(`a building born in ${lang} without the new options keeps its offices under the root and still has the audit library`, () => {
    const root = newFolder();
    const result = dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    assert.deepEqual([result.zemin, result.ofisKlasoru], [undefined, undefined]);
    const { read } = building(root, ending);
    assert.deepEqual(read.katlar, [1, 2]);
    assert.deepEqual(read.kitapliklar.filter((k) => k.kendiKati === 1).map((k) => k.dizin), [join(root, "alpha"), join(root, "beta_works")]);
    for (const shelf of audit) assert.ok(existsSync(join(root, management, shelf, ".gitkeep")), `${shelf} is missing`);
  });
}

test("a ground library or a gathering folder that would take a folder already in use is refused before anything is written", () => {
  for (const [options, word] of [
    [{ zemin: ["Management"] }, "Management"],
    [{ zemin: ["Core"] }, "Core"],
    [{ zemin: ["Offices"], ofisKlasoru: "offices" }, "offices"],
    [{ ofisler: ["Platform"], zemin: ["Platform"] }, "Platform"],
  ] as const) {
    const root = newFolder();
    assert.throws(() => dogusYaz(root, "Acme", DATE, "sirket", undefined, "en", options), new RegExp(word, "u"), JSON.stringify(options));
    assert.deepEqual(readdirSync(root), [], `something was written for ${JSON.stringify(options)}`);
  }
  // Toplayan klasörün içinde ofis adı zemin kitaplığının adıyla aynı olabilir: klasörleri ayrıdır.
  // Inside a gathering folder an office may share its name with a ground library: their folders differ.
  const root = newFolder();
  dogusYaz(root, "Acme", DATE, "sirket", undefined, "en", { ofisler: ["Platform"], zemin: ["Platform"], ofisKlasoru: "offices" });
  assert.deepEqual(findings(root), []);
});

test("the command line creates the ground floor, the gathering folder and numbered offices in both languages", () => {
  for (const [lang, args, ending] of [
    ["tr", ["doğuş", "--tur", "sirket", "--ad", "Acme", "--ofisler", "Ürün, Satış", "--zemin", "Omurga", "--ofis-klasoru", "ofisler", "--numarali"], "_anadizin.sar"],
    ["en", ["new", "--kind", "company", "--name", "Acme", "--offices", "Product, Sales", "--ground", "Platform", "--office-folder", "offices", "--numbered"], "_main.sar"],
  ] as const) {
    const root = newFolder();
    const run = spawnSync(process.execPath, [ENGINE, args[0], root, ...args.slice(1), "--lang", lang], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: lang } });
    assert.equal(run.status, 0, run.stderr);
    const { read } = building(root, ending);
    assert.deepEqual(read.katlar, [0, 1, 2], lang);
    assert.ok(read.kitapliklar.filter((k) => k.kendiKati === 1).every((k) => /\/0[12]_/u.test(k.dizin)), `${lang}: an office folder has no number`);
    // Numara birden başlar: sıfır numaralı ofis doğmaz (IKD-BIN-A09). / Numbers start at one: no office is born with number zero.
    assert.ok(!read.kitapliklar.some((k) => /\/00_/u.test(k.dizin)), `${lang}: an office folder carries number zero`);
    assert.deepEqual(findings(root), [], lang);
  }
  const ignored = spawnSync(process.execPath, [ENGINE, "new", newFolder(), "--kind", "project", "--ground", "Platform", "--lang", "en"], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "en" } });
  assert.equal(ignored.status, 0, ignored.stderr);
  assert.match(ignored.stderr, /--ground/u);
});

// ── 🚧 IKD-BIN-A08: YAZMA BÖLGESİ KAPISI (Founder kararı 2026-12-30) ─────────────────────────────
//   Şirket binası üçüncü bir kancayla doğar: bir ajan yalnız kendi bölgesine yazar. Bölge tablosu yasanın içindeki
//   düğümlerden okunur (kart → kural → kitaplık); kanca klasör listesi taşımaz ve motora sorar. Kapı emin olduğunda
//   durdurur, emin olmadığında söyler ve kayda geçer. Ölçüm doğan kancanın kendisini gerçek motorla koşturur.
//   A company building is born with a third hook: an agent writes only inside its own zone. The hook holds no list
//   of folders; it asks the engine, which reads the table from the law. The test runs the born hook with the real engine.
const SARMAL_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const ZONES = {
  tr: { hook: ".claude/kanca/bolge-kapisi.mjs", log: ".sarmal/bolge-kapisi.log", management: "kurum", audit: "denetim/hukumler", law: "yasa/kararlar",
    table: `Mekanizma( kod: MEK-BOLGE, ne: "Kim nereye yazar" ) {
  Kural denetimBolgesi( kod: KRL-BOLGE-DENETIM, ne: "Denetimi yalnız denetçi yazar", otorite: politika, katman: niyet, kapsam: KTP-DENETIM )
  Kural yasaBolgesi( kod: KRL-BOLGE-YASA, ne: "Yasayı lider yazar", otorite: politika, katman: niyet, kapsam: KTP-YASA )
}
Raf( kod: RAF-KARTLAR, yol: "kartlar/", ne: "Kartlar" ) {
  Etmen( kod: ETM-LIDER, ad: "lider", tür: apex, uzmanlık: "yönetim", yetki: L4, bellek: paylaşık, ne: "Lider", uygular: [ KRL-BOLGE-YASA ] )
  Etmen( kod: ETM-DENETCI, ad: "denetci", tür: uzman, uzmanlık: "denetim", yetki: L5, bellek: izole, ne: "Denetçi", uygular: [ KRL-BOLGE-DENETIM ] )
}
`, auditor: "denetci", auditRule: "KRL-BOLGE-DENETIM", lawRule: "KRL-BOLGE-YASA" },
  en: { hook: ".claude/hooks/zone-gate.mjs", log: ".sarmal/zone-gate.log", management: "management", audit: "audit/verdicts", law: "law/decisions",
    table: `Mechanism( id: MEC-ZONES, what: "Who writes where" ) {
  Rule auditZone( id: RUL-ZONE-AUDIT, what: "Only the auditor writes the audit", authority: policy, layer: intent, scope: LIB-AUDIT )
  Rule lawZone( id: RUL-ZONE-LAW, what: "The lead writes the law", authority: policy, layer: intent, scope: LIB-LAW )
}
Shelf( id: SHF-CARDS, path: "cards/", what: "Cards" ) {
  Agent( id: AGT-LEAD, name: "lead", kind: apex, expertise: "management", access: L4, memory: shared, what: "Lead", applies: [ RUL-ZONE-LAW ] )
  Agent( id: AGT-AUDITOR, name: "auditor", kind: specialist, expertise: "audit", access: L5, memory: isolated, what: "Auditor", applies: [ RUL-ZONE-AUDIT ] )
}
`, auditor: "auditor", auditRule: "RUL-ZONE-AUDIT", lawRule: "RUL-ZONE-LAW" },
} as const;

/** Doğan kancayı kancanın alacağı girdiyle koşturur. / Runs the born hook with the input a hook receives. */
function runHook(root: string, hook: string, input: Record<string, unknown>, environment: Record<string, string | undefined> = { SARMAL_KOK: SARMAL_ROOT }) {
  const env: Record<string, string | undefined> = { ...process.env, CLAUDE_PROJECT_DIR: root, ...environment };
  return spawnSync(process.execPath, [join(root, hook)], { input: JSON.stringify(input), encoding: "utf8", env });
}

for (const lang of ["tr", "en"] as const) {
  const z = ZONES[lang];
  test(`the zone gate born in ${lang} stops a known role at the wall of another role and names the rule that holds`, () => {
    const root = newFolder();
    dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    assert.ok(existsSync(join(root, z.hook)) && existsSync(join(root, z.management, z.hook)), "the building and its management floor both need the gate");
    assert.ok(readFileSync(join(root, ".claude/settings.json"), "utf8").includes(z.hook), "the hook settings do not call the gate");
    const write = (path: string, agent?: string) => runHook(root, z.hook, { hook_event_name: "PreToolUse", tool_name: "Write", cwd: root, tool_input: { file_path: join(root, z.management, path) }, ...(agent ? { agent_type: agent } : {}) });
    // Bölge tablosu yazılmadan kapı hiçbir yazımı tutmaz. / Without a zone table the gate holds nothing.
    assert.deepEqual([write(`${z.audit}/a.sar`).status, write(`${z.audit}/a.sar`).stderr], [0, ""]);
    writeFileSync(join(root, z.management, z.law, "zones.sar"), z.table);
    // Ana oturum liderdir: yasaya yazar, denetçinin bölgesine yazamaz. / The main session is the lead.
    assert.equal(write(`${z.law}/x.sar`).status, 0);
    const lead = write(`${z.audit}/a.sar`);
    assert.equal(lead.status, 2, lead.stdout + lead.stderr);
    assert.ok(lead.stderr.includes(z.auditRule), `the message does not name the rule: ${lead.stderr}`);
    // Denetçi kendi bölgesine yazar, yasaya yazamaz. / The auditor writes in its own zone and not in the law.
    assert.equal(write(`${z.audit}/a.sar`, z.auditor).status, 0);
    const auditor = write(`${z.law}/x.sar`, z.auditor);
    assert.equal(auditor.status, 2);
    assert.ok(auditor.stderr.includes(z.lawRule), auditor.stderr);
    // Göreli yol da aynı hükmü alır. / A relative path gets the same verdict.
    assert.equal(runHook(root, z.hook, { tool_name: "Edit", cwd: join(root, z.management), tool_input: { file_path: `${z.audit}/a.sar` } }).status, 2);
  });

  test(`the zone gate born in ${lang} never stops what it is not sure about, and records it`, () => {
    const root = newFolder();
    dogusYaz(root, "Acme", DATE, "sirket", undefined, lang, { ofisler: OFFICES });
    writeFileSync(join(root, z.management, z.law, "zones.sar"), z.table);
    const target = join(root, z.management, z.audit, "a.sar");
    // Kartı olmayan ajan: yazım sürer, kapı söyler ve kayda geçer. / An agent without a card: the write goes on.
    const stranger = runHook(root, z.hook, { tool_name: "Write", cwd: root, tool_input: { file_path: target }, agent_type: "stranger" });
    assert.equal(stranger.status, 0, stranger.stderr);
    assert.ok(stranger.stdout.includes("stranger") && stranger.stdout.includes("additionalContext"), stranger.stdout);
    const log = readFileSync(join(root, z.log), "utf8");
    assert.ok(log.includes("stranger") && log.includes(z.auditRule), log);
    // Motor bulunamazsa kapı durdurmaz ve onarımı söyler. / Without the engine the gate does not stop and shows the repair.
    const noEngine = runHook(root, z.hook, { tool_name: "Write", cwd: root, tool_input: { file_path: target } }, { SARMAL_KOK: join(root, "nowhere") });
    assert.equal(noEngine.status, 0);
    assert.ok(noEngine.stdout.includes("SARMAL_KOK"), noEngine.stdout);
    // Duvarın dışı, kökün dışı, başka araç ve bozuk girdi sessizce geçer. / Outside the walls, outside the root, another tool and broken input pass in silence.
    for (const input of [
      { tool_name: "Write", cwd: root, tool_input: { file_path: join(root, "notes.txt") } },
      { tool_name: "Write", cwd: root, tool_input: { file_path: join(base, "elsewhere.txt") } },
      { tool_name: "Bash", cwd: root, tool_input: { command: `echo x > ${target}` } },
      { tool_name: "Write", cwd: root, tool_input: {} },
    ]) {
      const run = runHook(root, z.hook, input);
      assert.deepEqual([run.status, run.stdout, run.stderr], [0, "", ""], JSON.stringify(input));
    }
    const broken = spawnSync(process.execPath, [join(root, z.hook)], { input: "not json", encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: root, SARMAL_KOK: SARMAL_ROOT } });
    assert.deepEqual([broken.status, broken.stdout, broken.stderr], [0, "", ""]);
  });
}

test("a project and a workspace are born without the zone gate, and their hook settings do not call it", () => {
  for (const [kind, lang] of [["proje", "tr"], ["calisma-alani", "tr"], ["proje", "en"], ["calisma-alani", "en"]] as const) {
    const root = newFolder();
    const written = dogusYaz(root, "Acme", DATE, kind, undefined, lang).yazilan;
    assert.deepEqual(written.filter((path) => /bolge-kapisi|zone-gate/u.test(path)), [], `${kind} ${lang}`);
    assert.doesNotMatch(readFileSync(join(root, ".claude/settings.json"), "utf8"), /bolge-kapisi|zone-gate/u);
  }
});

