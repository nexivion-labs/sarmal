// decision-links.test.ts — kardeş projeden gelen karar bağı / a decision linked from a sibling project (IKD-DIL-A08)
//
//   Bir karar bir projede verilir, başka bir projenin Adımı onu uygular. Bağ klasördeki bütün projelerden toplanır
//   ve `PROJE::KARAR` yazımı yalnız adı yazılan projenin kararına sayılır. Bağsız karar uyarı vermeye devam eder.
//   A decision is made in one project and applied by a step of another one. Links are collected from all projects
//   in the folder, and `PROJECT::DECISION` counts for the named project only. A decision without a link still warns.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { uygulanmamisKararTanilari } from "../src/denetci.ts";
import { denetimKos } from "../src/denetim.ts";

const SCHEMA = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const ROOF = 'ÇalışmaAlanı( kod: CAL-X, ad: "X" ) { Kitaplık( kod: KTP-A, ad: "A", yol: "a/" ) Kitaplık( kod: KTP-B, ad: "B", yol: "b/" ) }';
const project = (id: string, body = ""): string => `Proje( kod: ${id}, ad: "${id}" ) { }\n${body}`;
const decision = (id: string): string => `Karar( kod: ${id}, ad: "x", durum: kilitli, uygulama: gerekli, karar: "x" )\n`;
const step = (target: string): string => `Adım( kod: ADM-1, ad: "x", durum: beklemede, referans: [ ${target} ] )\n`;

/** Uyarı alan kararlar, dosyasıyla. / Decisions that warn, with their file. */
function warned(files: Record<string, string>, audited = "."): string[] {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-decisions-"));
  try {
    for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, name)), { recursive: true }); writeFileSync(join(folder, name), text); }
    const run = denetimKos(join(folder, audited), { snfYol: SCHEMA, bugun: "2026-12-26", tamListe: true });
    return run.akis.flatMap((r) => r.tanilar.filter((t) => t.kod === "uygulanmamış-karar").map((t) => `${r.dosya} ${/KRR-[A-Z]+/.exec(t.mesaj)![0]}`)).sort();
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
const folder = (a: string, b: string): Record<string, string> => ({ "x_anadizin.sar": ROOF, "a/a_anadizin.sar": project("PRJ-A", a), "b/b_anadizin.sar": project("PRJ-B", b) });

test("a decision applied only by a step of a sibling project does not warn", () => {
  assert.deepEqual(warned(folder(decision("KRR-ORTAK"), step("PRJ-A::KRR-ORTAK"))), []);
});

test("a decision that no project applies still warns, also next to a linked one", () => {
  assert.deepEqual(warned(folder(decision("KRR-ORTAK"), "")), ["a/a_anadizin.sar KRR-ORTAK"]);
  assert.deepEqual(warned(folder(decision("KRR-ORTAK") + decision("KRR-YALNIZ"), step("PRJ-A::KRR-ORTAK"))), ["a/a_anadizin.sar KRR-YALNIZ"]);
});

test("the same code in two projects: a link counts only for the project it names", () => {
  const both = (target: string): string[] => warned(folder(decision("KRR-ORTAK"), decision("KRR-ORTAK") + step(target)));
  assert.deepEqual(both("PRJ-A::KRR-ORTAK"), ["b/b_anadizin.sar KRR-ORTAK"]);
  assert.deepEqual(both("PRJ-B::KRR-ORTAK"), ["a/a_anadizin.sar KRR-ORTAK"]);
  assert.deepEqual(both("KRR-ORTAK"), ["a/a_anadizin.sar KRR-ORTAK"], "niteliksiz kod kendi projesinin kararıdır");
});

test("a bare code of a sibling, a wrong project name and another decision are no links", () => {
  assert.deepEqual(warned(folder(decision("KRR-ORTAK"), step("KRR-ORTAK"))), ["a/a_anadizin.sar KRR-ORTAK"]);
  assert.deepEqual(warned(folder(decision("KRR-ORTAK"), step("PRJ-C::KRR-ORTAK"))), ["a/a_anadizin.sar KRR-ORTAK"]);
  assert.deepEqual(warned(folder(decision("KRR-ORTAK"), 'Karar( kod: KRR-IKI, ad: "x", durum: kilitli, karar: "x", referans: [ PRJ-A::KRR-ORTAK ] )')), ["a/a_anadizin.sar KRR-ORTAK"], "karar kararı uygulamaz");
});

test("a decision of the workspace file is applied by a project, and the workspace file applies one of a project", () => {
  const roof = folder("", step("KRR-CATI"));
  assert.deepEqual(warned({ ...roof, "x_anadizin.sar": `${ROOF}\n${decision("KRR-CATI")}` }), []);
  assert.deepEqual(warned({ ...folder(decision("KRR-ORTAK"), ""), "x_anadizin.sar": `${ROOF}\n${step("KRR-ORTAK")}` }), []);
});

test("projects outside the audited folder are not scanned", () => {
  const files = folder(decision("KRR-ORTAK"), step("PRJ-A::KRR-ORTAK"));
  assert.deepEqual(warned(files, "a"), ["a_anadizin.sar KRR-ORTAK"]);
});

test("the check itself reads a set of programs without any project as before", () => {
  const programs = new Map([["k.sar", ayristir(belirtecle(decision("KRR-ORTAK")))], ["p.sar", ayristir(belirtecle(step("KRR-ORTAK")))]]);
  assert.deepEqual(uygulanmamisKararTanilari(programs), []);
  programs.delete("p.sar");
  assert.equal(uygulanmamisKararTanilari(programs).length, 1);
});
