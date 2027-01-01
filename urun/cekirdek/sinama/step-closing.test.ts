// step-closing.test.ts — elle "tamamlandı" yalnız geçen sınamayla ya da gerekçeyle yazılır; sınamalar gerçekten koşar
//   "done" by hand is written only with passing tests or a reason; the tests really run
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { adimDurumYaz, closedSource } from "../src/koniYaz.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { checkClosing, checkClosingAsync, closingEvidence, readTap } from "../src/step-closing.ts";
import type { ClosingRecord, ClosingRequest, ClosingResult, RunnerOptions } from "../src/step-closing.ts";
import type { Dugum, Program } from "../src/sozdizim.ts";

const taxonomy = siniflamaYukle(fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)));
const parse = (source: string): Program => ayristir(belirtecle(source));
const PASS = `import test from "node:test";\ntest("toplam doğrudur", () => {});\ntest("boş sepet sıfırdır", () => {});\n`;
const FAIL = `import test, { describe, it } from "node:test";\ndescribe("sepet", () => { it("boş sepet #1 sıfırdır", () => { throw new Error("x"); }); it("iyi", () => {}); });\n`;
const DATE = "2027-01-02";

interface Project { root: string; plan: string; text: () => string; request: (extra?: Partial<ClosingRequest>) => ClosingRequest }
/** Geçici proje: bir plan ve dosyaları. / A temporary project: one plan and its files. */
async function inProject(source: string, files: Record<string, string>, work: (p: Project) => unknown): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "step-closing-"));
  try {
    const plan = join(root, "plan.sar");
    writeFileSync(plan, source);
    for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); }
    await work({ root, plan, text: () => readFileSync(plan, "utf8"),
      request: (extra = {}) => ({ file: plan, step: "ADM-1", programs: new Map([["plan.sar", parse(source)]]), root, date: DATE, reader: "tr", ...extra }) });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
/** Kullanıcının yolu: kapı sorulur, hazırsa yazılır. / The way of a user: ask the gate, write when it is ready. */
function closeStep(p: Project, extra: Partial<ClosingRequest> = {}, options?: RunnerOptions): ClosingResult {
  const result = checkClosing(p.request(extra), options);
  const record = result.kind === "ready" ? result.record : undefined;
  const written = adimDurumYaz(p.plan, "ADM-1", "tamamlandı", undefined, extra.reader ?? "tr", record);
  assert.equal(written.yazildi, record !== undefined, written.sebep ?? "");
  return result;
}
const turkish = (files: string[], rest = ""): string => `// üst yorum\nAdım( kod: ADM-1, durum: geliştirmede, ne: "iş",${rest}\n  üretir: [ ${files.map((f, i) => `Kod( kod: KOD-${i}, dosya: "${f}", ne: "k" )`).join(", ")} ] )\n`;
const english = (file: string): string => `Step( id: ADM-1, status: in-progress, what: "work",\n  produces: [ Test( id: TST-1, file: "${file}", what: "t" ) ] )\n`;
const stepOf = (source: string): Dugum => parse(source).bildirimler[0]!;
const run = (source: string): Record<string, string | undefined> => {
  const value = stepOf(source).parametreler.find((p) => p.ad === "koşu")!.deger.dugum!;
  return Object.fromEntries(value.parametreler.map((p) => [p.ad, p.deger.metin]));
};
const message = (r: ClosingResult): string => r.kind === "ready" ? assert.fail("hazır / ready") : r.message;
const EVIDENCE: ClosingRecord = { kind: "evidence", date: DATE, runs: [{ file: "a.test.ts", outcome: "passed", exitCode: 0, passed: 3, failedTests: [] }] };
const REASON: ClosingRecord = { kind: "reason", reason: "Yalnız belge değişti.", skipped: [], date: DATE };
const closed = (source: string, record: ClosingRecord): string => {
  const result = closedSource(source, "/yok/plan.sar", "ADM-1", record, "tr");
  return "text" in result ? result.text : assert.fail(result.sebep);
};

// ── geçen / passing ─────────────────────────────────────────────────────────

test("geçen sınama: durum ve kanıt birlikte yazılır, Türkçe dosyada Türkçe / passing test: status and evidence are written together", () =>
  inProject(turkish(["src/sepet.ts", "sinama/sepet.test.mjs"]), { "sinama/sepet.test.mjs": PASS }, (p) => {
    assert.equal(closeStep(p).kind, "ready");
    assert.ok(p.text().includes(`durum: tamamlandı, koşu: Koşum( kod: KSM-ADM-1, ne: "Elle kapanış: 1 sınama dosyası koştu ve geçti.", karar: kabul, kanıt: "node --test · çıkış 0 · 2 sınama geçti · sinama/sepet.test.mjs", tarih: 2027-01-02 ), ne: "iş"`), p.text());
    assert.ok(p.text().startsWith("// üst yorum\n"));
    assert.equal(closingEvidence(stepOf(p.text())), "evidence");
    assert.doesNotMatch(p.text(), /mühür|VERIFIED/u);
    assert.deepEqual(dogrula(parse(p.text()), taxonomy).filter((t) => /Koşum|koşu|gerekçe/u.test(t.mesaj)), []);
  }));

test("passing test in an English file: English words, also for a Turkish reader", () =>
  inProject(english("tests/cart.test.ts"), { "tests/cart.test.ts": PASS.replace("() => {}", "(): void => {}") }, (p) => {
    assert.equal(closeStep(p).kind, "ready");
    assert.ok(p.text().includes(`status: done, lastRun: Run( id: KSM-ADM-1, what: "Closed by hand: 1 test file ran and passed.", decision: accept, evidence: "node --test · exit 0 · 2 tests passed · tests/cart.test.ts", date: 2027-01-02 )`), p.text());
  }));

test("sınama koduyla bağlanan, başka plandaki düğümden bulunur; aynı dosya bir kez koşar / the test is found by id in another plan and runs once", () =>
  inProject(`Adım( kod: ADM-1, durum: beklemede, üretir: [ KOD-A, KOD-B ] )\n`, { "t/[slug]/a.test.mjs": `import fs from "node:fs"; fs.appendFileSync("iz", "x");\n${PASS}` }, (p) => {
    const other = (key: string): [string, Program] => [key, parse(`Kod( kod: KOD-A, dosya: "t/[slug]/a.test.mjs" )\nSınama( kod: KOD-B, dosya: "./t/[slug]/a.test.mjs" )`)];
    const wrong: [string, Program] = ["baska/plan.sar", parse(`Kod( kod: KOD-A, dosya: "yanlis.test.mjs" )`)];
    const name = p.root.split("/").at(-1)!;
    assert.equal(closeStep(p, { programs: new Map([wrong, [`${name}/plan.sar`, parse(p.text())], other(`${name}/oteki.sar`)]) }).kind, "ready");
    assert.equal(readFileSync(join(p.root, "iz"), "utf8"), "x");
  }));

test("başka projedeki aynı kodlu düğüm Adımın sınaması sayılmaz; ad alanlı hedef adıyla söylenir / a node with the same id in another project is not the test of the step; a namespaced target is named", () =>
  inProject(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ KOD-SNM ] )\n`, { "tests/smoke.test.mjs": `import fs from "node:fs"; fs.writeFileSync("iz", "");\n${PASS}` }, async (p) => {
    // Kardeş proje aynı kodu taşır; yolu Adımın kökünde ilgisiz bir dosyayı gösterir. / The sibling project carries the same id; its path names an unrelated file in the root of the step.
    const sibling: [string, Program] = ["../kardes/plan.sar", parse(`Kod( kod: KOD-SNM, dosya: "tests/smoke.test.mjs" )\nKod( kod: KOD-KAYNAK, dosya: "src/a.ts" )`)];
    const programs = (source: string): Map<string, Program> => new Map([["plan.sar", parse(source)], sibling]);
    for (const reader of ["tr", "en"] as const) {
      const asked = closeStep(p, { programs: programs(p.text()), reader });
      assert.ok(asked.kind === "reason-required" && asked.why === "other-project", JSON.stringify(asked));
      assert.match(asked.message, reader === "tr" ? /şu sınama başka bir projede duruyor: KOD-SNM\. Başka projedeki sınama burada koşturulmaz/u : /this test of its `üretir:` field lives in another project: KOD-SNM\. A test of another project is not run here/u);
    }
    assert.equal(existsSync(join(p.root, "iz")), false, "başka projenin sınaması koştu / the test of another project ran");
    assert.equal(closeStep(p, { programs: programs(p.text()), reason: "Kardeş projede koşturuldu, yeşil." }).kind, "ready");
    assert.match(run(p.text())["ne"]!, /Atlanan sınama: KOD-SNM\./u);
  }));

test("ad alanlı hedef kendi projesindeki aynı kodlu düğüme düşmez; sınama olmayan yabancı ürün sorun değildir / a namespaced target never falls back to a local node; a foreign product that is no test is no problem", () =>
  inProject(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ PRJ-B::KOD-1, KOD-KAYNAK, Kod( kod: KOD-Y, dosya: "iyi.test.mjs" ) ] )\nKod( kod: KOD-1, dosya: "yerel.test.mjs" )\n`,
    { "yerel.test.mjs": `import fs from "node:fs"; fs.writeFileSync("iz", "");\n${PASS}`, "iyi.test.mjs": PASS }, (p) => {
      const sibling: [string, Program] = ["../b/plan.sar", parse(`Kod( kod: KOD-1, dosya: "b.test.mjs" )\nKod( kod: KOD-KAYNAK, dosya: "src/a.ts" )`)];
      const asked = closeStep(p, { programs: new Map([["plan.sar", parse(p.text())], sibling]) });
      assert.ok(asked.kind === "reason-required" && asked.why === "other-project" && asked.message.includes("PRJ-B::KOD-1") && !asked.message.includes("KOD-KAYNAK"), JSON.stringify(asked));
      assert.equal(existsSync(join(p.root, "iz")), false);
    }));

test("hiçbir yerde tanımlı olmayan hedef sessizce atlanmaz / a target defined nowhere is not skipped in silence", () =>
  inProject(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ KOD-YOK, Kod( kod: KOD-Y, dosya: "iyi.test.mjs" ) ] )\n`, { "iyi.test.mjs": PASS }, (p) => {
    const asked = closeStep(p);
    assert.ok(asked.kind === "reason-required" && asked.why === "unknown-target" && /şu hedef hiçbir planda tanımlı değil: KOD-YOK\./u.test(asked.message), JSON.stringify(asked));
    assert.match(message(closeStep(p, { reader: "en" })), /no plan defines this target of its `üretir:` field: KOD-YOK\./u);
  }));

// Proje kökleri yüklüyken ayrım motorun proje kapsamıyla yapılır. / With project roots loaded, the project scope of the engine decides.
const ROOT_A = `Proje( kod: PRJ-A, ad: "A", ne: "x" )\n`, ROOT_B = `Proje( kod: PRJ-B, ad: "B", ne: "x" )\n`;
/** İki projeli çalışma alanı; anahtarlar alanın köküne görelidir. / A workspace with two projects; the keys are relative to its root. */
async function inWorkspace(planA: string, planB: string, files: Record<string, string>, work: (w: { root: string; plan: string; request: (extra?: Partial<ClosingRequest>) => ClosingRequest; text: () => string }) => unknown): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "step-closing-ws-"));
  try {
    const all: Record<string, string> = { "a/a_anadizin.sar": ROOT_A, "a/plan.sar": planA, "b/b_anadizin.sar": ROOT_B, "b/plan.sar": planB, ...files };
    for (const [name, text] of Object.entries(all)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); }
    const plan = join(root, "a", "plan.sar"), programs = new Map(Object.entries(all).filter(([name]) => name.endsWith(".sar")).map(([name, text]) => [name, parse(text)]));
    await work({ root, plan, text: () => readFileSync(plan, "utf8"),
      request: (extra = {}) => ({ file: plan, step: "ADM-1", programs, root: join(root, "a"), date: DATE, reader: "tr", ...extra }) });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const TRACE = `import fs from "node:fs"; fs.writeFileSync(new URL("./iz", import.meta.url), "");\n${PASS}`;

test("çalışma dizini alanın kökü olsa da kardeş proje yakın sayılmaz / a sibling project is never near, also when the working directory is the root of the workspace", () =>
  inWorkspace(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ KOD-SNM ] )\n`, `Kod( kod: KOD-SNM, dosya: "tests/smoke.test.mjs" )\n`, { "a/tests/smoke.test.mjs": TRACE }, (w) => {
    const before = process.cwd();
    process.chdir(w.root);
    try {
      const asked = checkClosing(w.request());
      assert.ok(asked.kind === "reason-required" && asked.why === "other-project", JSON.stringify(asked));
      assert.equal(existsSync(join(w.root, "a", "tests", "iz")), false, "kardeş projenin koduyla yerel dosya koştu / a local file ran under the id of the sibling project");
    } finally { process.chdir(before); }
  }));

test("ad alanı projenin koduyla eşleşir: kendi kodu yerelde aranır, başka kod hiç yerele düşmez / a namespace is matched with the id of the project", async () => {
  const local = `Kod( kod: KOD-1, dosya: "yerel.test.mjs" )\n`;
  // Kendi projesinin adıyla yazılan hedef yereldir; kardeşte aynı kod olsa da. / A target under the name of its own project is local, even if the sibling has the same id.
  await inWorkspace(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ PRJ-A::KOD-1 ] )\n${local}`, `Kod( kod: KOD-1, dosya: "b.test.mjs" )\n`, { "a/yerel.test.mjs": PASS }, (w) =>
    assert.equal(checkClosing(w.request()).kind, "ready"));
  // Başka projenin adıyla yazılan hedef orada yoksa yerel düğüme düşmez. / A target under the name of another project never falls back to a local node when it is missing there.
  await inWorkspace(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ PRJ-B::KOD-1 ] )\n${local}`, `Kod( kod: KOD-2, dosya: "b.test.mjs" )\n`, { "a/yerel.test.mjs": TRACE }, (w) => {
    const asked = checkClosing(w.request());
    assert.ok(asked.kind === "reason-required" && asked.why === "unknown-target" && asked.message.includes("PRJ-B::KOD-1"), JSON.stringify(asked));
    assert.equal(existsSync(join(w.root, "a", "iz")), false);
  });
  // Adı geçen projede sınamaysa başka projede diye söylenir; sınama değilse sorun değildir. / A test in the named project is reported as abroad; another product there is no problem.
  await inWorkspace(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ PRJ-B::KOD-1, PRJ-B::KOD-2, Kod( kod: KOD-Y, dosya: "iyi.test.mjs" ) ] )\n`, `Kod( kod: KOD-1, dosya: "b.test.mjs" )\nKod( kod: KOD-2, dosya: "src/b.ts" )\n`, { "a/iyi.test.mjs": PASS }, (w) => {
    const asked = checkClosing(w.request());
    assert.ok(asked.kind === "reason-required" && asked.why === "other-project" && asked.message.includes("PRJ-B::KOD-1") && !asked.message.includes("KOD-2"), JSON.stringify(asked));
  });
});

test("kendi ad alanıyla yazılıp kendi projesinde olmayan hedef ve çatıdaki aynı kodlu düğüm hedefi yutmaz / a target under its own namespace that is missing at home, and a node with the same id at the roof, swallow nothing", async () => {
  const good = `Kod( kod: KOD-Y, dosya: "iyi.test.mjs" )`;
  // PRJ-A::KOD-1 kendi projesinde yok; kardeşteki sınama olmayan KOD-1 onun yerine geçmez. / PRJ-A::KOD-1 is missing at home; the sibling's KOD-1, no test, does not stand in.
  await inWorkspace(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ PRJ-A::KOD-1, ${good} ] )\n`, `Kod( kod: KOD-1, dosya: "src/b.ts" )\n`, { "a/iyi.test.mjs": PASS }, (w) => {
    const asked = checkClosing(w.request());
    assert.ok(asked.kind === "reason-required" && asked.why === "unknown-target" && asked.message.includes("PRJ-A::KOD-1"), JSON.stringify(asked));
  });
  // Çatıdaki sınama olmayan KOD-1, PRJ-B'deki sınamayı gölgelemez. / A KOD-1 at the roof that is no test does not hide the test in PRJ-B.
  await inWorkspace(`Adım( kod: ADM-1, durum: geliştirmede, üretir: [ PRJ-B::KOD-1, ${good} ] )\n`, `Kod( kod: KOD-1, dosya: "b.test.mjs" )\n`, { "a/iyi.test.mjs": PASS, "0_ortak.sar": `Kod( kod: KOD-1, dosya: "src/ortak.ts" )\n` }, (w) => {
    const asked = checkClosing(w.request());
    assert.ok(asked.kind === "reason-required" && asked.why === "other-project" && asked.message.includes("PRJ-B::KOD-1"), JSON.stringify(asked));
  });
});

test("proje kökü yüklü değilken göreli anahtarın tabanı çalışma dizininden çıkmaz / without project roots the base of a relative key does not come from the working directory", async () => {
  const root = mkdtempSync(join(tmpdir(), "step-closing-plain-"));
  try {
    const all: Record<string, string> = { "a/plan.sar": `Adım( kod: ADM-1, durum: geliştirmede, üretir: [ KOD-SNM ] )\n`, "b/plan.sar": `Kod( kod: KOD-SNM, dosya: "tests/smoke.test.mjs" )\n`, "a/tests/smoke.test.mjs": TRACE };
    for (const [name, text] of Object.entries(all)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); }
    const programs = new Map(Object.entries(all).filter(([name]) => name.endsWith(".sar")).map(([name, text]) => [name, parse(text)]));
    const before = process.cwd();
    process.chdir(root);
    try {
      const asked = checkClosing({ file: join(root, "a", "plan.sar"), step: "ADM-1", programs, root: join(root, "a"), date: DATE, reader: "tr" });
      assert.ok(asked.kind === "reason-required" && asked.why === "other-project", JSON.stringify(asked));
      assert.equal(existsSync(join(root, "a", "tests", "iz")), false);
    } finally { process.chdir(before); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("alanın kökündeki Adım için alt projenin planı yakın değildir / for a step at the root of a workspace the plan of a project below is not near", async () => {
  const root = mkdtempSync(join(tmpdir(), "step-closing-yard-"));
  try {
    const all: Record<string, string> = {
      "yard_anadizin.sar": `ÇalışmaAlanı( kod: CLA-Y, ad: "Y" )\n`, "plan.sar": `Adım( kod: ADM-1, durum: geliştirmede, üretir: [ KOD-SNM ] )\n`,
      "shop/shop_anadizin.sar": ROOT_B, "shop/plan.sar": `Kod( kod: KOD-SNM, dosya: "tests/smoke.test.mjs" )\n`, "tests/smoke.test.mjs": TRACE,
    };
    for (const [name, text] of Object.entries(all)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); }
    const programs = new Map(Object.entries(all).filter(([name]) => name.endsWith(".sar")).map(([name, text]) => [name, parse(text)]));
    const asked = checkClosing({ file: join(root, "plan.sar"), step: "ADM-1", programs, root, date: DATE, reader: "tr" });
    assert.ok(asked.kind === "reason-required" && asked.why === "other-project", JSON.stringify(asked));
    assert.equal(existsSync(join(root, "tests", "iz")), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ── kırık / failing ─────────────────────────────────────────────────────────

test("kırık sınama: durum yazılmaz, dosya bayt bayt aynı kalır, sınamanın adı söylenir / failing test: nothing is written and it is named", () => {
  const source = turkish(["iyi.test.mjs", "sepet.test.mjs"]);
  return inProject(source, { "iyi.test.mjs": PASS, "sepet.test.mjs": FAIL }, (p) => {
    const result = closeStep(p);
    assert.equal(result.kind, "tests-failed");
    assert.equal(message(result), "'ADM-1' kapatılmadı: 1 sınama kırık. sepet.test.mjs › boş sepet #1 sıfırdır");
    assert.equal(p.text(), source);
    assert.equal(message(closeStep(p, { reader: "en" })), "'ADM-1' was not closed: 1 test fails. sepet.test.mjs › boş sepet #1 sıfırdır");
  });
});

test("planda var, diskte yok: kırık sayılır ve adı söylenir / a test file that is not on disk fails by name", () =>
  inProject(turkish(["yok.test.ts", "iyi.test.mjs"]), { "iyi.test.mjs": PASS }, (p) => {
    const result = closeStep(p);
    assert.equal(result.kind, "tests-failed");
    assert.match(message(result), /yok\.test\.ts \(dosya diskte yok\)/u);
  }));

test("yüklenemeyen sınama dosyası kırıktır / a test file that throws on load fails", () =>
  inProject(turkish(["a.test.mjs"]), { "a.test.mjs": "throw new Error('x')" }, (p) => {
    assert.equal(message(closeStep(p)), "'ADM-1' kapatılmadı: 1 sınama kırık. a.test.mjs");
  }));

// ── gerekçe / reason ────────────────────────────────────────────────────────

test("sınamasız Adım gerekçe ister; gerekçe yazılır, kanıt yazılmaz / a step without tests needs a reason", () =>
  inProject(turkish(["src/a.ts"]), {}, (p) => {
    const asked = closeStep(p);
    assert.ok(asked.kind === "reason-required" && asked.why === "no-tests");
    assert.equal(closeStep(p, { reason: `  Yalnız "belge" değişti;\nC:\\yol  ` }).kind, "ready");
    assert.equal(run(p.text())["gerekçe"], `Yalnız "belge" değişti; · C:\\yol`);
    assert.equal(run(p.text())["kanıt"], undefined);
    assert.equal(closingEvidence(stepOf(p.text())), "reason");
    assert.deepEqual(dogrula(parse(p.text()), taxonomy).filter((t) => /Koşum|koşu|gerekçe/u.test(t.mesaj)), []);
  }));

test("gerekçe verilince sınama koşmaz ve atlanan dosya kayda geçer / with a reason no test runs and the skipped file is recorded", () =>
  inProject(english("a.test.mjs"), { "a.test.mjs": `import fs from "node:fs"; fs.writeFileSync("iz", "");` }, (p) => {
    assert.equal(closeStep(p, { reason: "Needs a device." }).kind, "ready");
    assert.equal(existsSync(join(p.root, "iz")), false);
    assert.ok(p.text().includes(`what: "Closed by hand: no test ran, a reason was written. Skipped test: a.test.mjs.", decision: accept, rationale: "Needs a device."`), p.text());
  }));

test("boş gerekçe kabul edilmez / an empty reason is refused", () => {
  const source = turkish([]);
  return inProject(source, {}, (p) => {
    for (const reason of ["", "  \n", "...", "—?!"]) {
      const result = closeStep(p, { reason });
      assert.ok(result.kind === "reason-required" && result.why === "blank-reason", reason);
      assert.equal(p.text(), source);
      assert.equal(adimDurumYaz(p.plan, "ADM-1", "tamamlandı", undefined, "tr", { ...REASON, reason }).yazildi, false, "yazıcı da reddeder / the writer refuses it too");
    }
    assert.equal(p.text(), source);
  });
});

test("koşturulamayan sınama geçti sayılmaz / a test without a runner never counts as passed", async () => {
  for (const file of ["lib/a_test.dart", "test_a.py", "a_test.py", "a.test.tsx"]) await inProject(turkish([file, "iyi.test.mjs"]), { [file]: "", "iyi.test.mjs": PASS }, (p) => {
    const result = closeStep(p);
    assert.ok(result.kind === "reason-required" && result.why === "no-runner" && result.message.includes(file), file);
  });
});

test("içinde geçen sınama olmayan dosya kanıt değildir / a file in which no test passed is no evidence", async () => {
  const empty = ["", `import { test } from "node:test"; test.skip("a", () => {}); test.todo("b");`, `import { describe } from "node:test"; describe("a", () => {});`];
  for (const text of empty) await inProject(turkish(["iyi.test.mjs", "a.test.mjs"]), { "iyi.test.mjs": PASS, "a.test.mjs": text }, (p) => {
    const result = closeStep(p);
    assert.ok(result.kind === "reason-required" && result.why === "empty-tests" && result.message.includes("a.test.mjs"), text);
  });
});

test("çıkış kodu sıfır olsa da kırık bildiren koşu kanıt değildir / a run that reports a failure is no evidence, whatever its exit code", { skip: process.platform === "win32" }, () =>
  inProject(turkish(["a.test.mjs"]), { "a.test.mjs": PASS, "yalanci": `#!/bin/sh\nprintf 'TAP version 13\\nok 1 - iyi\\nnot ok 2 - bozuk\\n1..2\\n'\nexit 0\n` }, async (p) => {
    chmodSync(join(p.root, "yalanci"), 0o755);
    const source = p.text();
    for (const ask of [checkClosing, checkClosingAsync]) {
      const result = await ask(p.request(), { executable: join(p.root, "yalanci") });
      assert.equal(result.kind, "tests-failed");
      assert.match(message(result), /a\.test\.mjs › bozuk/u);
    }
    assert.equal(p.text(), source);
  }));

test("sınama adını taşıyan klasör dosya sayılmaz; çoğul iletiler çoğul konuşur / a folder with the name of a test is no file; several files are named as several", async () => {
  await inProject(turkish(["a.test.mjs"]), { "a.test.mjs/ic.txt": "" }, (p) => {
    const result = closeStep(p);
    assert.equal(result.kind, "tests-failed");
    assert.match(message(result), /a\.test\.mjs \(dosya diskte yok\)/u);
  });
  await inProject(turkish(["a_test.py", "b_test.py"]), { "a_test.py": "", "b_test.py": "" }, (p) => {
    assert.match(message(closeStep(p)), /şu sınama dosyalarını koşturamaz: a_test\.py, b_test\.py/u);
    assert.match(message(closeStep(p, { reader: "en" })), /cannot run these test files: a_test\.py, b_test\.py/u);
    assert.equal(closeStep(p, { reason: "Elle koşturuldu." }).kind, "ready");
    assert.match(run(p.text())["ne"]!, /Atlanan sınamalar: a_test\.py, b_test\.py\./u);
  });
  await inProject(turkish(["yok.test.mjs"]), {}, (p) => {
    assert.match(message(closeStep(p, { rootIsLimit: true })), /Sınama, verilen ya da açılan klasörün dışında aranmaz/u);
    assert.match(message(closeStep(p, { rootIsLimit: true, reader: "en" })), /A test is not looked for outside the folder that was given or opened/u);
  });
});

// ── koşulamadı / could not run ──────────────────────────────────────────────

const HANGS = `import test from "node:test"; import fs from "node:fs"; fs.writeFileSync("pid", String(process.pid)); test("döner", () => { while (true) {} });`;
const gone = (root: string): boolean => {
  const pid = readFileSync(join(root, "pid"), "utf8");
  try { return execFileSync("ps", ["-o", "stat=", "-p", pid], { encoding: "utf8" }).trim().startsWith("Z"); } catch { return true; }
};

test("zaman aşımı kırık değildir, durum yazılmaz ve alt süreç öksüz kalmaz / a timeout is not a failure and leaves no process behind", { skip: process.platform === "win32" }, () => {
  const source = turkish(["a.test.mjs"]);
  return inProject(source, { "a.test.mjs": HANGS }, async (p) => {
    for (const ask of [checkClosing, checkClosingAsync]) {
      const result = await ask(p.request(), { timeoutMs: 2000 });
      assert.equal(result.kind, "tests-not-run");
      assert.match(message(result), /2 saniyede bitmedi/u);
      await new Promise((r) => setTimeout(r, 200));
      assert.ok(gone(p.root), "asılı sınama yaşıyor / the hanging test is alive");
    }
    assert.equal(p.text(), source);
  });
});

test("iptal, olmayan çalıştırıcı ve tanınmayan seçenek koşulamadı demektir / an abort, a missing executable and an unknown option mean: could not run", () =>
  inProject(turkish(["a.test.mjs"]), { "a.test.mjs": HANGS }, async (p) => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 700);
    assert.match(message(await checkClosingAsync(p.request({ reader: "en" }), { signal: stop.signal })), /the run was stopped/u);
    for (const ask of [checkClosing, checkClosingAsync]) assert.equal((await ask(p.request(), { executable: join(p.root, "yok") })).kind, "tests-not-run");
    assert.equal(checkClosing(p.request(), { env: { ...process.env, NODE_OPTIONS: "--boyle-bir-secenek-yok" } }).kind, "tests-not-run");
  }));

test("kök dışındaki sınama koşturulmaz / a test outside the root is never run", () =>
  inProject(turkish(["../disari.test.mjs", "iyi.test.mjs"]), { "iyi.test.mjs": `import fs from "node:fs"; fs.writeFileSync("iz", "");\n${PASS}` }, (p) => {
    const result = closeStep(p);
    assert.equal(result.kind, "tests-not-run");
    assert.match(message(result), /\.\.\/disari\.test\.mjs \(proje klasörünün dışında/u);
    assert.equal(existsSync(join(p.root, "iz")), false);
  }));

test("eşzamansız kapı eşzamanlıyla aynı hükmü verir / both gates give the same verdict", async () => {
  for (const text of [PASS, FAIL, ""]) await inProject(turkish(["a.test.mjs"]), { "a.test.mjs": text }, async (p) =>
    assert.deepEqual(await checkClosingAsync(p.request()), checkClosing(p.request())));
});

test("açık belgenin metni diskten önce gelir / the text of the open document wins over the disk", () =>
  inProject(turkish([]), { "a.test.mjs": PASS }, (p) => assert.equal(checkClosing(p.request({ source: turkish(["a.test.mjs"]) })).kind, "ready")));

// ── durumlar / statuses ─────────────────────────────────────────────────────

test("bloklu ve doğrulanmamış hâlâ yasaktır, sınama koşmaz, gerekçe de açmaz / blocked and unverified stay forbidden", async () => {
  for (const state of ["bloklu", "doğrulanmamış"]) {
    const source = turkish(["a.test.mjs"]).replace("geliştirmede", state);
    await inProject(source, { "a.test.mjs": `import fs from "node:fs"; fs.writeFileSync("iz", "");` }, (p) => {
      assert.equal(closeStep(p).kind, "forbidden");
      assert.equal(closeStep(p, { reason: "neden" }).kind, "forbidden");
      assert.equal(adimDurumYaz(p.plan, "ADM-1", "tamamlandı", undefined, "tr", EVIDENCE).yazildi, false);
      assert.equal(p.text(), source);
      assert.equal(existsSync(join(p.root, "iz")), false);
    });
  }
});

test("durumsuz Adım da kapıdan geçer / a step without a status passes the gate too", () =>
  inProject(`Adım( kod: ADM-1, ne: "iş" )\n`, {}, (p) => {
    assert.equal(closeStep(p).kind, "reason-required");
    assert.equal(closeStep(p, { reason: "belge işi" }).kind, "ready");
    assert.ok(p.text().startsWith(`Adım( kod: ADM-1, durum: tamamlandı, koşu: Koşum( `), p.text());
  }));

test("eski proje: koşusuz tamamlanmış Adıma dokunulmaz; aynı değer ve geri alma serbesttir / an old finished step is left alone", () => {
  const source = `Adım( kod: ADM-1, durum: tamamlandı, ne: "eski" )\n`;
  return inProject(source, {}, (p) => {
    for (const record of [undefined, EVIDENCE]) assert.equal(adimDurumYaz(p.plan, "ADM-1", "tamamlandı", undefined, "tr", record).yazildi, true);
    assert.equal(p.text(), source);
    assert.equal(closed(source, EVIDENCE), source);
    assert.equal(checkClosing(p.request()).kind, "forbidden");
    assert.equal(adimDurumYaz(p.plan, "ADM-1", "geliştirmede").yazildi, true);
    assert.equal(p.text(), source.replace("tamamlandı", "geliştirmede"));
  });
});

test("kapının kaydı olmadan hiçbir çağıran tamamlandı yazamaz / no caller can write done without a record of the gate", () => {
  const source = turkish([]);
  return inProject(source, {}, (p) => {
    const bad: (ClosingRecord | undefined)[] = [undefined, { kind: "evidence", runs: [], date: DATE }, { kind: "evidence", date: DATE, runs: [{ file: "a", outcome: "failed", exitCode: 1, passed: 3, failedTests: ["x"] }] }];
    for (const record of bad) assert.match(adimDurumYaz(p.plan, "ADM-1", "done", undefined, "en", record).sebep ?? "", /cannot be closed without proof/u);
    assert.equal(p.text(), source);
  });
});

test("olmayan Adım ve kırık plan / a missing step and a broken plan", () =>
  inProject(turkish([]), {}, (p) => {
    assert.equal(checkClosing(p.request({ step: "YOK" })).kind, "not-found");
    assert.equal(checkClosing(p.request({ source: "Adım( kod: ADM-1 ne" })).kind, "not-found");
    assert.equal(checkClosing(p.request({ file: join(p.root, "yok.sar") })).kind, "not-found");
  }));

// ── var olan koşu kaydı / an existing run record ────────────────────────────

const MULTI = `Adım( kod: ADM-1, durum: geliştirmede,
  koşu: Koşum( kod: KSM-X, tarih: 2026-12-28, mühür: BLOCKED, karar: red,
    // ajanın notu
    kanıt: "süit 40/40 yeşil (parantez) · tip temiz",
    model: "m", iterasyon: 3,
    ne: "İki \\"kabul\\" kalemi karşılandı." ),
  referans: [ X ] )
`;

test("çok satırlı kayıt yerinde güncellenir: insanın sözü, model ve yorum kalır, BLOCKED düşer / a record over several lines is updated in place", () => {
  assert.equal(closed(MULTI, EVIDENCE), MULTI.replace("geliştirmede", "tamamlandı").replace("2026-12-28, mühür: BLOCKED, karar: red", "2027-01-02, karar: kabul")
    .replace(`"süit`, `"node --test · çıkış 0 · 3 sınama geçti · a.test.ts · süit`));
  const own = `Adım(\n  kod: ADM-1,\n  koşu: Koşum(\n    kod: K,\n    ne: "n",\n    mühür: BLOCKED\n  ),\n)\n`;
  assert.deepEqual(run(closed(own, EVIDENCE)), { kod: "K", ne: "n", karar: "kabul", "kanıt": "node --test · çıkış 0 · 3 sınama geçti · a.test.ts", tarih: undefined });
});

test("yeniden kapanışta eski makine satırı yenisiyle değişir / closing again replaces the old machine line", () => {
  const reopen = (text: string): string => text.replace("durum: tamamlandı", "durum: geliştirmede");
  const once = closed(MULTI, EVIDENCE);
  assert.equal(closed(reopen(once), EVIDENCE), once);
  const plain = `Adım( kod: ADM-1, durum: geliştirmede )\n`, first = closed(plain, EVIDENCE);
  assert.equal(closed(reopen(closed(reopen(first), REASON)), EVIDENCE), first);
  assert.equal(run(closed(reopen(first), REASON))["kanıt"], undefined, "eski koşunun kanıtı yeni kapanışı kanıtlamaz / old evidence does not prove the new closing");
});

test("gerekçeyle kapanışta insanın eski kanıtı kaybolmaz fakat kanıt sayılmaz / with a reason, older evidence is kept but does not count", () => {
  const text = closed(MULTI, REASON), after = run(text);
  assert.equal(after["ne"], `İki "kabul" kalemi karşılandı. · Önceki kanıt: süit 40/40 yeşil (parantez) · tip temiz · Elle kapanış: sınama koşmadı, gerekçe yazıldı.`);
  assert.equal(closingEvidence(stepOf(text)), "reason");
});

test("geri açılan Adımın eski mührü yeni kapanışı kanıtlamaz: alan kalkar, tarihçe kalır / the old seal of a reopened step proves nothing: the field goes, the history stays", () => {
  for (const seal of ["VERIFIED", "COMPLETED"]) {
    const source = MULTI.replace("BLOCKED", seal);
    // Gerekçeyle: mühür de eski kanıt da alan olarak kalmaz; denetim Adımı gerekçeli görür. / With a reason: neither stays as a field, so the check sees a reason.
    const reasoned = closed(source, REASON), after = run(reasoned);
    assert.deepEqual([after["mühür"], after["kanıt"], after["gerekçe"]], [undefined, undefined, "Yalnız belge değişti."]);
    assert.equal(after["ne"], `İki "kabul" kalemi karşılandı. · Önceki mühür: ${seal} · Önceki kanıt: süit 40/40 yeşil (parantez) · tip temiz · Elle kapanış: sınama koşmadı, gerekçe yazıldı.`);
    assert.equal(closingEvidence(stepOf(reasoned)), "reason");
    // Geçen sınamayla: yeni kanıt yazılır, eski mühür yine kalkar. / With passing tests: the new evidence is written and the old seal still goes.
    const proven = run(closed(source, EVIDENCE));
    assert.equal(proven["mühür"], undefined);
    assert.equal(proven["ne"], `İki "kabul" kalemi karşılandı. · Önceki mühür: ${seal}`);
    assert.match(proven["kanıt"]!, /^node --test · çıkış 0 · 3 sınama geçti · a\.test\.ts · süit 40\/40/u);
  }
  const english = `Step( id: ADM-1, status: in-progress, lastRun: Run( id: R-1, seal: VERIFIED, decision: accept, evidence: "old", what: "first" ) )\n`;
  const result = closedSource(english, "/yok/plan.sar", "ADM-1", REASON, "en");
  assert.ok("text" in result && result.text.includes(`what: "first · Earlier seal: VERIFIED · Earlier evidence: old · Closed by hand: no test ran, a reason was written."`), JSON.stringify(result));
});

test("gövdesinde yazılmış kayıt ve tek parametreli kayıt bozulmadan kapanır / a record written in its body, and one with a single parameter, close without damage", () => {
  const body = run(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum() { kod: KSM-1 ne: "ilk koşu" model: "m" } )\n`, EVIDENCE));
  assert.deepEqual([body["kod"], body["ne"], body["model"], body["karar"]], ["KSM-1", "ilk koşu", "m", "kabul"]);
  const single = run(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum( mühür: BLOCKED ) )\n`, EVIDENCE));
  assert.deepEqual([single["mühür"], single["karar"]], [undefined, "kabul"]);
  assert.match(single["kanıt"]!, /^node --test/u);
  const mixed = closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum( mühür: BLOCKED ) { kod: KSM-1, ne: "x" } )\n`, EVIDENCE);
  assert.equal(closingEvidence(stepOf(mixed)), "evidence");
  assert.ok(mixed.includes(`{ kod: KSM-1, ne: "x" }`), mixed);
  // Parantezdeki tek alan silinirken yenisi yazılır: sıra çökme üretmez. / The only field in the parentheses goes while a new one comes: the order does not break.
  const inBody = `{ kod: KSM-1, ne: "x", karar: kabul, tarih: 2027-01-01 }`;
  assert.equal(closingEvidence(stepOf(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum( kanıt: "eski" ) ${inBody} )\n`, REASON))), "reason");
  assert.equal(closingEvidence(stepOf(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum( gerekçe: "eski" ) ${inBody} )\n`, EVIDENCE))), "evidence");
  assert.equal(closingEvidence(stepOf(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum( mühür: BLOCKED ) { kod: KSM-1, ne: "x", karar: kabul, kanıt: "k", tarih: 2027-01-01 } )\n`, EVIDENCE))), "evidence");
  // Alanı olmayan boş kayıt: söz dizimi `ne` alanına yazılmaz. / An empty record: its syntax is not written into `what`.
  for (const empty of ["Koşum()", "Koşum() {}"]) {
    const after = run(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: ${empty} )\n`, REASON));
    assert.equal(after["ne"], "Elle kapanış: sınama koşmadı, gerekçe yazıldı.");
  }
});

test("satır sonu yorumu yeni alanı yutmaz, silinen alanın üstündeki yorum kalır / a comment at the end of a line does not swallow the new field, and a comment above a removed field stays", () => {
  const trailing = closed(`Adım(\n  kod: ADM-1,\n  durum: geliştirmede // aktif iş\n)\n`, EVIDENCE);
  assert.equal(closingEvidence(stepOf(trailing)), "evidence");
  assert.ok(trailing.includes("// aktif iş"), trailing);
  const inRun = closed(`Adım( kod: ADM-1, durum: geliştirmede,\n  koşu: Koşum( kod: KSM-1,\n    ne: "x" // not\n  ) )\n`, REASON);
  assert.equal(closingEvidence(stepOf(inRun)), "reason");
  assert.ok(inRun.includes("// not"), inRun);
  const above = closed(`Adım( kod: ADM-1, durum: geliştirmede,\n  koşu: Koşum( kod: KSM-1, ne: "x",\n    // denetim notu\n    mühür: BLOCKED\n  ) )\n`, EVIDENCE);
  assert.ok(above.includes("// denetim notu"), above);
  assert.equal(run(above)["mühür"], undefined);
  const list = run(closed(`Adım( kod: ADM-1, durum: geliştirmede, koşu: Koşum( kod: KSM-1, ne: "x", kanıt: [ "a", "b" ] ) )\n`, EVIDENCE));
  assert.equal(list["kanıt"], "node --test · çıkış 0 · 3 sınama geçti · a.test.ts · a · b");
});

test("düz metin koşu, sözü eksiksiz korunarak kayda çevrilir / a plain text run becomes a record and keeps its words", () => {
  const source = `Adım( kod: ADM-1, durum: geliştirmede, ne: "x" ) {\n  koşu: "28 Temmuz: \\"yeşil\\" · 12/12 C:\\\\x"\n  kabul: [ "a" ]\n}\n`;
  const text = closed(source, EVIDENCE);
  const value = stepOf(text).ozellikler.find((p) => p.ad === "koşu")!.deger.dugum!;
  assert.equal(value.parametreler.find((p) => p.ad === "ne")!.deger.metin, `28 Temmuz: "yeşil" · 12/12 C:\\x`);
  assert.ok(text.endsWith(`)\n  kabul: [ "a" ]\n}\n`), text);
  const block = closed(`Adım( kod: ADM-1, koşu: """\n  bir\n  iki\n  """, ne: "x" )\n`, REASON);
  assert.equal(run(block)["ne"], "bir · iki · Elle kapanış: sınama koşmadı, gerekçe yazıldı.");
});

test("emoji, ayrık harf ve satır sonu korunur / emoji, decomposed letters and line ends are kept", () => {
  assert.match(closed(`🍃( 🆔: ADM-1, 🚦: 🔨, 🏃: "eski söz", ne: "x" )\n`, EVIDENCE), /🚦: tamamlandı, 🏃: Koşum\( kod: KSM-ADM-1, ne: "eski söz"/u);
  const source = MULTI.replaceAll("\n", "\r\n").normalize("NFD"), text = closed(source, EVIDENCE);
  assert.equal(text.normalize("NFC"), closed(MULTI, EVIDENCE).replaceAll("\n", "\r\n"));
  assert.ok(text.includes("ajanın notu".normalize("NFD")));
});

// ── ölçüt ve ileti / measure and message ────────────────────────────────────

test("closingEvidence: kanıt, gerekçe, düz metin ve hiçbiri / evidence, reason, plain text and none", () => {
  const of = (value: string): string => closingEvidence(stepOf(`Adım( kod: A, durum: tamamlandı${value && `, koşu: ${value}`} )`));
  assert.deepEqual(['Koşum( kanıt: "x" )', 'Koşum( kanıt: "x", gerekçe: "y" )', 'Koşum( kanıt: " ", gerekçe: "y" )', 'Koşum( gerekçe: "..." )', "Koşum( kod: K )", '"bitti"', '""', ""].map(of),
    ["evidence", "evidence", "reason", "none", "none", "plain-text", "none", "none"]);
});

test("TAP: yaprak sınama sayılır, açıklama bloğundaki satır okunmaz / leaves are counted, lines inside a block are not", () => {
  const tap = readTap(["TAP version 13", "# ok 9 - sahte", "    not ok 1 - iç \\# bir", "      ---", "      error: |-", "    ok 1 - blokta", "      ...", "    ok 2 - iyi", "not ok 1 - dış", "ok 2 - a.test.ts", "not ok 3 - b # TODO", ""].join("\n"), "a.test.ts");
  assert.deepEqual(tap, { points: 5, passed: 1, failed: ["iç # bir"], fileFailed: false });
  const many = Array.from({ length: 30 }, (_, i) => `test("t${i}", () => { throw 1; });`).join("");
  return inProject(turkish(["a.test.mjs"]), { "a.test.mjs": `import test from "node:test";${many}` }, (p) => {
    const result = checkClosing(p.request());
    assert.equal(result.kind === "tests-failed" && result.runs[0]!.failedTests.length, 20);
  });
});

test("every message is whole in English for an English file, and carries no internal code", () =>
  inProject(english("a.test.mjs"), { "a.test.mjs": "" }, (p) => {
    const ask = (extra: Partial<ClosingRequest>): string => message(checkClosing(p.request({ reader: "en", ...extra })));
    const none = `Step( id: ADM-1, status: pending )`;
    writeFileSync(join(p.root, "b.test.mjs"), "");
    for (const text of [ask({}), ask({ reason: "" }), ask({ source: none }), ask({ source: english("a_test.py") }), ask({ source: english("gone.test.ts") }), ask({ source: english("../a.test.ts") }),
      ask({ source: none.replace("pending", "done") }), ask({ source: none.replace("pending", "blocked") }), ask({ step: "X" }),
      // başka proje, tanımsız hedef, sınırda duran kök, çoğul kollar / another project, an unknown target, the root at its limit, the plural arms
      ask({ source: `Step( id: ADM-1, status: pending, produces: [ TST-1, TST-2 ] )`, programs: new Map([["plan.sar", parse(none)], ["../b/plan.sar", parse(`Test( id: TST-1, file: "b.test.mjs" )\nTest( id: TST-2, file: "c.test.mjs" )`)]]) }),
      ask({ source: `Step( id: ADM-1, status: pending, produces: [ TST-8, TST-9 ] )` }), ask({ source: english("gone.test.ts"), rootIsLimit: true }),
      ask({ source: `Step( id: ADM-1, status: pending, produces: [ Test( id: T1, file: "a_test.py" ), Test( id: T2, file: "b_test.py" ) ] )` }),
      ask({ source: `Step( id: ADM-1, status: pending, produces: [ Test( id: T1, file: "a.test.mjs" ), Test( id: T2, file: "b.test.mjs" ) ] )` })]) {
      // Klasörün yolu kullanıcının sözüdür, taranmaz. / The path of the folder is the user's own text and is not scanned.
      assert.deepEqual(foreignWords(text.replaceAll(p.root, ""), "en"), [], text);
      assert.doesNotMatch(text, /OZK-|IKD-|\{\}/u);
    }
    assert.equal(ask({ source: none }), "'ADM-1' was not closed: no test file is linked to the Step. Link one in its `produces:` field or give a written reason.");
    assert.match(ask({ source: `Step( id: ADM-1, status: pending, produces: [ Test( id: T1, file: "a.test.mjs" ), Test( id: T2, file: "b.test.mjs" ) ] )` }), /no test passed in these files: a\.test\.mjs, b\.test\.mjs/u);
  }));
