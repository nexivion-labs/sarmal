// ═══════════════════════════════════════════════════════════════════════════
// step-closing-panel.test.ts: panelden ve ampulden Adım kapatma / closing a Step from the panel and the bulb
//
//   İlk bölüm sahte kapıyla kabuk davranışını ölçer: ne sorulur, ne zaman yazılmaz. İkinci bölüm
//   gerçek kapıyı geçici bir projede koşturur; sınama dosyaları gerçekten çalışır.
//   The first part uses a fake gate and measures the shell: what is asked and when nothing is
//   written. The second part runs the real gate in a temporary project, where tests really run.
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import { belgeKoy, kabuk, kabukSifirla, Uri } from "./kabuk-kur.ts";
import { after, afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import type { ClosingRequest, ClosingResult, RunnerOptions } from "../../cekirdek/src/step-closing.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";
import { workspace, type Range } from "./vscode-sahtesi.ts";

const { YolHaritasi } = await import("../src/yolharitasi.ts");
const { changedLines, projectRoot, stepWithStatusAt, testRunner } = await import("../src/step-closing-panel.ts");

const READERS = ["tr", "en"] as const;
const ROOT = mkdtempSync(join(tmpdir(), "sarmal-closing-panel-"));
after(() => rmSync(ROOT, { recursive: true, force: true }));
/** Açılan klasör: kök araması onun üstüne çıkmaz. / The opened folder: the search for the root never leaves it. */
const open = (folder: string): void => { (workspace as { workspaceFolders: unknown }).workspaceFolders = [{ uri: Uri.file(folder), name: "w", index: 0 }]; };
beforeEach(() => { kabukSifirla(); open(ROOT); });
afterEach(() => yuzeyDiliniAyarla("tr"));

interface Shop { folder: string; plan: string; source: string }
let count = 0;
const PASSING = 'import { test } from "node:test";\ntest("the total is right", () => {});\n';
const FAILING = 'import { test } from "node:test";\ntest("an empty basket costs nothing", () => { throw new Error("no"); });\n';

/** Küçük bir proje: bir plan ve isteğe bağlı bir sınama dosyası. / A small project: one plan and, when asked, one test file. */
function shop(lang: Lang, options: { test?: string; status?: string } = {}): Shop {
  const folder = join(ROOT, `shop-${count++}`), plan = join(folder, "work", "plan.sar"), tr = lang === "tr";
  mkdirSync(join(folder, "work"), { recursive: true });
  mkdirSync(join(folder, "tests"));
  writeFileSync(join(folder, tr ? "shop_anadizin.sar" : "shop_main.sar"), tr ? 'Proje( kod: PRJ-SHOP, ad: "Shop" )\n' : 'Project( id: PRJ-SHOP, name: "Shop" )\n');
  if (options.test !== undefined) writeFileSync(join(folder, "tests", "basket.test.mjs"), options.test);
  const link = options.test === undefined ? "" : tr
    ? ',\n    üretir: [ Sınama( kod: KOD-SNM-A, ne: "x", dosya: "tests/basket.test.mjs" ) ]'
    : ',\n    produces: [ Test( id: KOD-SNM-A, what: "x", file: "tests/basket.test.mjs" ) ]';
  const status = options.status ?? (tr ? "geliştirmede" : "in-progress");
  const source = tr
    ? `Blok( kod: BLK-A, ad: "Basket", ne: "x" ) {\n  Adım( kod: ADM-A01, durum: ${status}, ne: "Total"${link} )\n  Adım( kod: ADM-A02, durum: beklemede, ne: "Next" )\n}\n`
    : `Block( id: BLK-A, name: "Basket", what: "x" ) {\n  Step( id: ADM-A01, status: ${status}, what: "Total"${link} )\n  Step( id: ADM-A02, status: pending, what: "Next" )\n}\n`;
  writeFileSync(plan, source);
  return { folder, plan, source };
}

function roadmapOf(s: Shop): InstanceType<typeof YolHaritasi> {
  const programs = new Map([[s.plan, ayristir(belirtecle(s.source))]]), roadmap = new YolHaritasi();
  roadmap.yenile({ programlar: programs, yollar: [s.plan], kirik: [], okunamayan: 0, dilDışı: [], tetik: "sinama", kapsam: undefined, belgeler: new Map(), sıra: 1 } as never);
  roadmap.closing.parts.programs = () => programs;
  return roadmap;
}

/** Kutucuğa tıklanmış gibi. / As if the checkbox was clicked. */
const click = (roadmap: InstanceType<typeof YolHaritasi>, checked = true, step = "ADM-A01"): Promise<void> => roadmap.kutuIsaretle(roadmap.kodlaBul(step), checked);

/** Kabuğa istenen düzenlemeler uygulanmış belge. / The document after the edits the shell was asked for. */
function edited(source: string): string {
  return kabuk.duzenlemeler.reduce((text, edit) => {
    const { start, end } = edit.konum as Range, lines = text.split("\n"), at = (l: number, c: number): number => lines.slice(0, l).reduce((n, x) => n + x.length + 1, 0) + c;
    return text.slice(0, at(start.line, start.character)) + edit.metin + text.slice(at(end.line, end.character));
  }, source);
}

/** Sahte kapı: gerekçe verilince kabul eder, yoksa verilen hükmü söyler. / A fake gate: accepts a reason, else gives the given verdict. */
function fakeGate(roadmap: InstanceType<typeof YolHaritasi>, verdict: ClosingResult, seen: ClosingRequest[] = []): ClosingRequest[] {
  roadmap.closing.parts.runner = async () => ({});
  roadmap.closing.parts.gate = async (request) => {
    seen.push(request);
    return request.reason === undefined ? verdict : { kind: "ready", record: { kind: "reason", reason: request.reason, skipped: [], date: request.date } };
  };
  roadmap.closing.parts.write = (source, _path, _step, record) => ({ text: source.replace("durum: geliştirmede", `durum: tamamlandı /* ${record.kind} */`) });
  return seen;
}
const READY: ClosingResult = { kind: "ready", record: { kind: "evidence", runs: [{ file: "a.test.mjs", outcome: "passed", exitCode: 0, passed: 2, failedTests: [] }], date: "2027-01-01" } };
const redraws = (roadmap: InstanceType<typeof YolHaritasi>): { n: number } => { const c = { n: 0 }; roadmap.onDidChangeTreeData(() => { c.n++; }); return c; };

// ── KABUK: SAHTE KAPI / THE SHELL: A FAKE GATE ───────────────────────────────

test("kapı hazır derse kayıt belgeye yazılır / a ready gate writes its record into the document", async () => {
  const s = shop("tr"), roadmap = roadmapOf(s), seen = fakeGate(roadmap, READY);
  belgeKoy(s.plan, s.source);
  await click(roadmap);
  assert.match(edited(s.source), /ADM-A01, durum: tamamlandı \/\* evidence \*\//u);
  assert.equal(seen[0]!.root, s.folder, "kök, planın üstündeki projedir / the root is the project above the plan");
  assert.equal(seen[0]!.source, s.source);
  assert.equal(kabuk.ilerlemeler[0]!.secenek.cancellable, true);
  assert.match(kabuk.durumMesajlari.join(), /2 sınama geçti/u);
});

test("gerekçe kutusu nedeni söyler, boş gerekçeyi kabul etmez; Esc yazmaz / the input box says why and refuses a blank reason; Esc writes nothing", async () => {
  for (const reader of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(reader);
    const s = shop("tr"), roadmap = roadmapOf(s), redrawn = redraws(roadmap);
    fakeGate(roadmap, { kind: "reason-required", why: "no-tests", message: "WHY" });
    belgeKoy(s.plan, s.source);
    await click(roadmap);   // Esc: kutu cevapsız / no answer
    assert.equal(kabuk.duzenlemeler.length, 0);
    assert.ok(redrawn.n > 0, "kutucuk geri dönmedi / the checkbox did not return");
    const box = kabuk.kutular[0]!;
    assert.equal(box.prompt, "WHY");
    for (const blank of ["", "  ", "...", "-"]) assert.match(box.validateInput!(blank)!, reader === "tr" ? /boş olamaz/u : /cannot be empty/u);
    assert.equal(box.validateInput!("docs only"), undefined);
    kabuk.kutuCevabi = () => "docs only";
    await click(roadmap);
    assert.match(edited(s.source), /tamamlandı \/\* reason \*\//u);
  }
});

test("kırık sınama: uyarı, sınamayı açma ve gerekçeyle kapatma / a failed test: the warning, opening it and closing with a reason", async () => {
  for (const reader of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(reader);
    const s = shop("tr", { test: FAILING }), roadmap = roadmapOf(s), testFile = join(s.folder, "tests/basket.test.mjs");
    const [open, close] = reader === "tr" ? ["Sınamayı aç", "Gerekçeyle kapat"] : ["Open the test", "Close with a reason"];
    fakeGate(roadmap, { kind: "tests-failed", message: "basket › total", runs: [{ file: "tests/basket.test.mjs", outcome: "failed", exitCode: 1, passed: 0, failedTests: ["total"] }] });
    belgeKoy(s.plan, s.source); belgeKoy(testFile, FAILING);
    let offered: string[] = [];
    kabuk.uyariCevabi = (_m, buttons) => { offered = buttons; return open; };
    await click(roadmap);
    assert.deepEqual(offered, [open, close]);
    assert.deepEqual(kabuk.uyarilar, ["basket › total"]);
    assert.equal(kabuk.gosterilen[0]!.dosya, testFile);
    assert.equal(kabuk.duzenlemeler.length, 0);
    kabuk.uyariCevabi = () => close; kabuk.kutuCevabi = () => "known problem";
    await click(roadmap);
    assert.match(edited(s.source), /\/\* reason \*\//u);
  }
});

test("koşulamayan sınama ve yasak geçiş: neden söylenir, yazılmaz / tests that did not run and a forbidden change: the reason is told, nothing is written", async () => {
  const s = shop("tr"), roadmap = roadmapOf(s);
  let buttons: string[] = [];
  kabuk.uyariCevabi = (_m, b) => { buttons = b; return undefined; };
  belgeKoy(s.plan, s.source);
  fakeGate(roadmap, { kind: "tests-not-run", runs: [], message: "180 s" });
  await click(roadmap);
  assert.deepEqual(buttons, ["Gerekçeyle kapat"]);
  fakeGate(roadmap, { kind: "forbidden", message: "FORBIDDEN" });
  await click(roadmap);
  assert.deepEqual(buttons, []);
  assert.deepEqual(kabuk.uyarilar, ["180 s", "FORBIDDEN"]);
  assert.equal(kabuk.duzenlemeler.length, 0);
  // Panelin bildiği bloklu Adım kapıya hiç gitmez. / A Step the panel knows as blocked never reaches the gate.
  const blocked = shop("tr", { status: "bloklu" }), other = roadmapOf(blocked), seen = fakeGate(other, READY);
  belgeKoy(blocked.plan, blocked.source);
  await click(other);
  assert.equal(seen.length, 0);
  assert.equal(kabuk.duzenlemeler.length, 0);
});

test("sınamalar koşarken ikinci tıklama yok sayılır / a second click while the tests run is ignored", async () => {
  const s = shop("tr"), roadmap = roadmapOf(s), seen = fakeGate(roadmap, READY);
  belgeKoy(s.plan, s.source);
  let finish!: () => void;
  const wait = new Promise<void>((done) => { finish = done; }), gate = roadmap.closing.parts.gate;
  roadmap.closing.parts.gate = async (...a) => { await wait; return gate(...a); };
  const first = click(roadmap);
  await new Promise((done) => setImmediate(done));
  await click(roadmap);          // yeniden işaretleme / checked again
  await click(roadmap, false);   // işareti kaldırma: beklemede yazılmamalı / unchecked: pending must not be written
  await roadmap.closing.close(Uri.file(s.plan) as never, "ADM-A01");   // ampul / the bulb
  assert.equal(kabuk.duzenlemeler.length, 0);
  finish(); await first;
  assert.equal(seen.length, 1);
  assert.equal(kabuk.duzenlemeler.length, 1);
});

test("arada değişen belgeye ve durdurulan koşudan sonra yazılmaz / nothing is written to a document that changed, or after a cancel", async () => {
  const s = shop("tr"), roadmap = roadmapOf(s), doc = belgeKoy(s.plan, s.source);
  fakeGate(roadmap, READY);
  const gate = roadmap.closing.parts.gate;
  roadmap.closing.parts.gate = async (...a) => { doc.metin = `// edited\n${s.source}`; return gate(...a); };
  await click(roadmap);
  assert.equal(kabuk.duzenlemeler.length, 0);
  assert.match(kabuk.uyarilar[0]!, /dosya bu sırada değişti/u);

  let signal: AbortSignal | undefined;
  roadmap.closing.parts.gate = async (_r, options?: RunnerOptions) => { signal = options?.signal; kabuk.ilerlemeler.at(-1)!.iptal(); return { kind: "tests-not-run", runs: [], message: "signal" }; };
  await click(roadmap);
  assert.equal(signal?.aborted, true);
  assert.equal(kabuk.uyarilar.length, 1, "durdurma bir hata gibi bildirilmez / a cancel is no warning");
  assert.match(kabuk.durumMesajlari.at(-1)!, /durduruldu/u);

  // Kapının beklenmedik hatası da yazmaz ve Adımı kilitli bırakmaz. / An unexpected error writes nothing and leaves no lock.
  roadmap.closing.parts.gate = async () => { throw new Error("boom"); };
  await click(roadmap);
  assert.match(kabuk.uyarilar.at(-1)!, /Durum yazılmadı: boom/u);
  assert.equal(roadmap.closing.isRunning(Uri.file(s.plan) as never, "ADM-A01"), false);

  roadmap.closing.parts.gate = gate; kabuk.duzenlemeKabul = false;
  await click(roadmap);
  assert.match(kabuk.uyarilar.at(-1)!, /dosya bu sırada değişti/u, "editörün reddettiği düzenleme söylenir / an edit the editor refused is told");
});

test("kaydedilmemiş belge olduğu gibi korunur: kapı açık metni okur / an unsaved document is kept: the gate reads the open text", async () => {
  const s = shop("tr"), roadmap = roadmapOf(s), dirty = `// not saved\n${s.source.replace('"Next"', '"Next, edited"')}`, seen = fakeGate(roadmap, READY);
  belgeKoy(s.plan, dirty);
  await click(roadmap);
  assert.equal(seen[0]!.source, dirty);
  assert.equal(edited(dirty), dirty.replace("durum: geliştirmede", "durum: tamamlandı /* evidence */"));
});

test("yardımcılar: değişen satırlar, Adım kodu, kök ve çalıştırıcı / helpers: changed lines, Step id, root and runner", async () => {
  assert.deepEqual(changedLines("a\r\nb\r\nc", "a\r\nX\r\nY\r\nc"), { from: 1, to: 1, endCharacter: 1, text: "X\r\nY" });
  assert.deepEqual(changedLines("a\nb", "a\nn\nb"), { from: 1, to: 1, endCharacter: 1, text: "n\nb" });
  assert.equal(stepWithStatusAt("Step( id: A-1, status: done )\nStep( id: A-2, status: in-progress )", 2), "A-2");
  assert.equal(stepWithStatusAt("Step( id: ", 1), undefined);
  const s = shop("en");
  assert.deepEqual(projectRoot(s.plan), { root: s.folder, found: true });
  // Projenin alt klasörü açıldıysa arama orada durur; üstteki giriş dosyası kök olmaz. / With a subfolder opened the search stops there.
  open(join(s.folder, "work"));
  assert.deepEqual(projectRoot(s.plan), { root: join(s.folder, "work"), found: false });
  const own = await testRunner([]);
  assert.deepEqual([own.executable, own.env?.["ELECTRON_RUN_AS_NODE"]], [process.execPath, "1"]);
  assert.ok((await testRunner([process.execPath])).executable);
});

// ── UÇTAN UCA: GERÇEK KAPI / END TO END: THE REAL GATE ───────────────────────

const words = { tr: { done: "durum: tamamlandı", run: "koşu:", proof: "kanıt:", reason: "gerekçe:" }, en: { done: "status: done", run: "lastRun:", proof: "evidence:", reason: "rationale:" } } as const;

test("gerçek kapı: geçen sınama durumu ve kanıtı yazar / the real gate: a passing test writes the status and the evidence", async () => {
  for (const lang of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(lang);
    const s = shop(lang, { test: PASSING }), roadmap = roadmapOf(s);
    belgeKoy(s.plan, s.source);
    await click(roadmap);
    const text = edited(s.source);
    assert.deepEqual(kabuk.uyarilar, []);
    for (const part of [words[lang].done, words[lang].run, words[lang].proof, "tests/basket.test.mjs"]) assert.ok(text.includes(part), `${part}\n${text}`);
    assert.ok(text.includes(lang === "tr" ? "ADM-A02, durum: beklemede" : "ADM-A02, status: pending"), "öteki Adım değişti / the other Step changed");
    ayristir(belirtecle(text));
  }
});

test("gerçek kapı: kırık sınamada hiçbir şey yazılmaz ve ad söylenir / the real gate: a failing test writes nothing and is named", async () => {
  for (const lang of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(lang);
    const s = shop(lang, { test: FAILING }), roadmap = roadmapOf(s);
    belgeKoy(s.plan, s.source);
    await click(roadmap);
    assert.equal(kabuk.duzenlemeler.length, 0);
    assert.match(kabuk.uyarilar[0]!, /tests\/basket\.test\.mjs/u);
    assert.match(kabuk.uyarilar[0]!, /an empty basket costs nothing/u);
  }
});

test("gerçek kapı: sınamasız Adım gerekçeyle kapanır, boş gerekçe reddedilir / the real gate: a Step without tests needs a reason, and a blank one is refused", async () => {
  for (const lang of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(lang);
    const s = shop(lang), roadmap = roadmapOf(s), answers: (string | undefined)[] = ["...", undefined];
    belgeKoy(s.plan, s.source);
    kabuk.kutuCevabi = () => answers.shift();   // kutunun doğrulaması aşılsa bile kapı reddeder / the gate refuses even past the validation of the box
    await click(roadmap);
    assert.equal(kabuk.kutular.length, 2);
    assert.equal(kabuk.duzenlemeler.length, 0);
    kabuk.kutuCevabi = () => "Only documents changed";
    await click(roadmap);
    const text = edited(s.source);
    for (const part of [words[lang].done, words[lang].reason, "Only documents changed"]) assert.ok(text.includes(part), `${part}\n${text}`);
    assert.ok(!text.includes(words[lang].proof));
  }
});

test("gerçek kapı: alt klasör açıkken dışarıdaki sınama koşmaz ve neden söylenir / the real gate: with a subfolder opened a test outside it does not run, and the reason is told", async () => {
  for (const lang of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(lang);
    const trace = `import { writeFileSync } from "node:fs";\nimport { test } from "node:test";\nwriteFileSync(new URL("./ran", import.meta.url), "");\ntest("t", () => {});\n`;
    const s = shop(lang, { test: trace }), roadmap = roadmapOf(s);
    open(join(s.folder, "work"));
    belgeKoy(s.plan, s.source);
    await click(roadmap);
    assert.equal(kabuk.duzenlemeler.length, 0);
    assert.equal(existsSync(join(s.folder, "tests", "ran")), false, "sınama koştu / the test ran");
    assert.match(kabuk.uyarilar[0]!, lang === "tr" ? /açılan klasörün dışında aranmaz/u : /not looked for outside the folder/u);
  }
});

test("gerçek kapı: eskiden tamamlanmış Adım uyarı vermez ve geri alınabilir / the real gate: a Step finished long ago gives no warning and can be set back", async () => {
  for (const lang of READERS) {
    kabukSifirla(); yuzeyDiliniAyarla(lang);
    const done = lang === "tr" ? "tamamlandı" : "done", field = lang === "tr" ? "durum" : "status", pending = lang === "tr" ? "beklemede" : "pending";
    const s = shop(lang, { status: done }), roadmap = roadmapOf(s);
    belgeKoy(s.plan, s.source);
    await click(roadmap);
    assert.deepEqual([kabuk.uyarilar, kabuk.kutular, kabuk.duzenlemeler], [[], [], []]);
    await click(roadmap, false);
    assert.equal(edited(s.source), s.source.replace(`${field}: ${done}`, `${field}: ${pending}`));
  }
});
