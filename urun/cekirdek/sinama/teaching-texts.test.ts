// ═══════════════════════════════════════════════════════════════════════════
// teaching-texts.test.ts — 📖 öğretim metinleri doğru söyler / the teaching texts say what is true (IKD-DIL-A03)
//
//   Ajanın ve yeni gelenin okuduğu metinler motorla sınanır: anlatılan alan, komut ve dosya gerçekten öyledir.
//   What an agent or a newcomer reads is measured against the engine: every field, command and file works as described.
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { belirtecle } from "../src/belirtec.ts";
import { ayristir } from "../src/ayristirici.ts";
import { COMMAND_ALIASES } from "../src/command-texts.ts";
import { dilBaglami } from "../src/dil-baglami.ts";
import { karneSatiri } from "../src/karne.ts";
import { MCP_SUNUCU_TALIMATI, mcpAracSemalari } from "../src/mcp-metinleri.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { ogretKarti, overlayExample } from "../src/ogret.ts";
import { mimariDiyalog, sablonMetni, sablonTurleri } from "../src/sablon.ts";
import { canonicalOverlay, siniflamaOrtuMerge, siniflamaYukle } from "../src/siniflama.ts";
import type { Dugum } from "../src/sozdizim.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CLI = join(ROOT, "urun/cekirdek/src/sarmal.ts");
const TAXONOMY = siniflamaYukle(join(ROOT, "oz/siniflama/kayit.json"));
const CONTEXT = { sablonTurleri: sablonTurleri(), adimDurumlari: ["beklemede"], kuralBolumleri: ["mim"] };
const README = readFileSync(join(ROOT, "README.md"), "utf8");
const BIRTH = ["1_foundation.sar", "workspace_main.sar", "main.sar", "handover.sar", "audit_gate.mjs"]
  .map((f): [string, string] => [f, readFileSync(join(ROOT, "ogreti/sablon/dogus/en", f), "utf8")]);

const folder = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-teaching-")));
after(() => rmSync(folder, { recursive: true, force: true }));

const catalog = (): string => mcpAracSemalari("en", CONTEXT)
  .map((t) => [t.title, t.description, ...Object.values(t.inputSchema.properties).map((p) => p.description)].join("\n")).join("\n");
// Tip, kenar ve aile cümleleri sözlükten gelir ve orada sınanır. / The sentences about types, edges and families come from the dictionary and are tested there.
const withoutDictionary = (text: string): string => text.split("\n").filter((l) => !/^(?:- \*\*[\p{L}]+\*\* (?:—|\()|###? \p{L}+ — |> \*\*)/u.test(l)).join("\n");
const ENGLISH: ReadonlyArray<readonly [string, string]> = [
  ["welcome card", ogretKarti(TAXONOMY, "en")], ["AGENTS.md", withoutDictionary(dilBaglami("2026-12-26", "en"))],
  ["tools", catalog()], ["server instructions", MCP_SUNUCU_TALIMATI.en], ["architecture dialogue", mimariDiyalog("en")],
  ["scorecard", karneSatiri(TAXONOMY, "en")!], ["README.md", README], ...BIRTH,
  ...sablonTurleri("en").map((k): [string, string] => [`template ${k}`, sablonMetni(k, "en")!.sablon]),
];

test("one name for each thing: root file, check, scorecard, new project", () => {
  const OLD_NAMES = /\bentry (?:file|declaration)|\breport[- ]card|\bgiv(?:e|es|ing) birth|\bbirth (?:guide|package|backbone|tools?)\b|\bthe audit (?:reports|checks|warns|gives|runs)\b|\bno registry\b|\bTechStack\b/iu;
  for (const [name, text] of ENGLISH) assert.doesNotMatch(text, OLD_NAMES, name);
});

test("American spelling, and no plan numbers of this repository", () => {
  for (const [name, text] of ENGLISH) {
    assert.doesNotMatch(text, /behaviour|catalogue|modelled|summaris|prioritis|artefact|dependants|\bcolours?\b/u, name);
    assert.doesNotMatch(text, /DPK-A02|GBR-A04|SENK-A05|\(A7\)|A11\/E2|Founder[- ]approv/u, name);
  }
});

test("nobody is promised a warning before a date, only a report after it / yaklaşan tarih için söz verilmez", () => {
  for (const [name, text] of ENGLISH) assert.doesNotMatch(text, /approaching|come close|only reminds you/u, name);
  for (const text of [ogretKarti(TAXONOMY, "tr"), dilBaglami("2026-12-26", "tr"), readFileSync(join(ROOT, "ogreti/sablon/dogus/1_dogus.sar"), "utf8")]) {
    assert.doesNotMatch(text, /yaklaşan durağı|rötarı\/yaklaşanı|motor yalnız hatırlatır/u);
    assert.match(text, /tarihi geçtiği\s+(?:",\s+")?hâlde açık Adımı/u);
  }
});

test("a Layer is tied with team or uses, in both languages / Katman zemini takım ya da kullanır ile yazılır", () => {
  assert.match(dilBaglami("2026-12-26", "en"), /\*\*Layer = TECHNOLOGY\*\* — names its ground with `team:`.*`uses:`/u);
  assert.match(dilBaglami("2026-12-26", "tr"), /\*\*Katman = TEKNOLOJİ\*\* — zeminini `takım:`.*`kullanır:`/u);
});

test("in the templates a Step waits only for Steps; contracts and teams have their own fields", () => {
  const steps = (d: Dugum): Dugum[] => [...(d.ad === "Adım" ? [d] : []), ...d.cocuklar.flatMap(steps)];
  for (const lang of ["en", "tr"] as const) for (const kind of sablonTurleri(lang)) {
    const text = sablonMetni(kind, lang)!.sablon;
    for (const step of ayristir(belirtecle(text)).bildirimler.flatMap(steps)) {
      const waits = [...step.parametreler, ...step.ozellikler].find((p) => p.ad === "bağımlı")?.deger;
      for (const o of waits?.ogeler ?? []) assert.match(o.metin ?? "", /^(?:STP|ADM)-/u, `${lang} ${kind}`);
    }
    assert.doesNotMatch(text, /(?:Step|Adım)\([^)]*(?:dependsOn|bağımlı): \[ (?!STP|ADM|\])/u, `${lang} ${kind}`);
  }
});

test("the overlay example works exactly as it is printed / örtü örneği basıldığı hâliyle çalışır", () => {
  for (const [lang, value] of [["en", "design"], ["tr", "tasarım"]] as const) {
    const example = overlayExample(lang);
    for (const text of [ogretKarti(TAXONOMY, lang), dilBaglami("2026-12-26", lang)]) assert.ok(text.includes(example), lang);
    const values = siniflamaOrtuMerge(TAXONOMY, canonicalOverlay(JSON.parse(example))).semalar?.["AltKatman"]?.enum?.["departman"] ?? [];
    assert.ok(values.length === (TAXONOMY.semalar?.["AltKatman"]?.enum?.["departman"] ?? []).length + 1, `${lang}: nothing was added`);
    assert.ok(values.includes(value) || values.includes("tasarım"), lang);
  }
});

test("every command in the English texts exists, by its English name", () => {
  for (const [name, text] of ENGLISH) {
    for (const [, command] of text.matchAll(/`(?:\$ )?sarmal ([a-z][a-z-]*)|^sarmal ([a-z][a-z-]*)/gmu).map((m) => [m[0], m[1] ?? m[2]!] as const))
      assert.ok(Object.hasOwn(COMMAND_ALIASES, command), `${name}: sarmal ${command}`);
  }
});

test("the README example is English and gives the findings it shows", () => {
  const plan = /```sar\n([\s\S]*?)```/u.exec(README)![1]!;
  assert.equal(ayristir(belirtecle(plan)).language, "en");
  assert.deepEqual(foreignWords(plan, "en", []), []);
  const run = (...args: string[]): string => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "en" } }).stdout;
  const project = join(folder, "booking");
  run("new", project, "--kind", "project", "--lang", "en");
  const root = join(project, "booking_main.sar");
  writeFileSync(root, readFileSync(root, "utf8").replace(/\n {2}\/\/ ② /u, `\n  Technology( id: TEC-NODE, what: "backend" )\n  Team( id: TEAM-BACKEND, what: "backend team", dependsOn: [ TEC-NODE ] )\n$&`));
  writeFileSync(join(project, "work/plan/phase/2_booking.sar"), plan);
  const shown = [...README.matchAll(/^✖ (\S+(?::\d+:\d+)? \[[a-z-]+\])/gmu)].map((m) => m[1]!);
  assert.equal(shown.length, 3);
  const first = run("check", project);
  for (const line of shown.slice(0, 2)) assert.ok(first.includes(`✖ ${line}`), `${line}\n${first}`);
  // Dosya yazılınca klasörü ilan edilmemiş bulunur. / Once the file exists, its folder turns out to be undeclared.
  mkdirSync(join(project, "src")); writeFileSync(join(project, "src/bookings.ts"), "export {};\n");
  assert.ok(run("check", project).includes(`✖ ${shown[2]!}`), shown[2]);
});
