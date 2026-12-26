// english-project-discovery.test.ts — İngilizce doğan projede kanon işaretçisi ve hasat dosyası (IKD-DIL-A06)
//   the canon pointer and the feedback file in a project that was born in English
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dogusYaz } from "../../cekirdek/src/dogus.ts";
import { siniflamaYukle } from "../../cekirdek/src/siniflama.ts";
import { hasatHedefiBul, isaretciPlani, isaretciYaz, varlikDosyasiBul, KANON_KAYDI } from "../src/kanon-kesif.ts";

const INSTALLATION = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/u, "");
const root = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-english-")));
after(() => rmSync(root, { recursive: true, force: true }));

test("the pointer of an English project leads to the type registry", () => {
  const project = join(root, "pointer");
  dogusYaz(project, "app", "2026-12-26", "proje", undefined, "en");
  const before = process.env.SARMAL_KOK;
  try {
    process.env.SARMAL_KOK = INSTALLATION;
    assert.equal(varlikDosyasiBul(join(project, "work"), KANON_KAYDI), join(INSTALLATION, KANON_KAYDI));
    delete process.env.SARMAL_KOK;
    assert.equal(varlikDosyasiBul(join(project, "work"), KANON_KAYDI), undefined, "without the variable the pointer is ignored");
  } finally {
    if (before === undefined) delete process.env.SARMAL_KOK; else process.env.SARMAL_KOK = before;
  }
});

test("the command writes the pointer into the English shelf, in English", () => {
  const project = join(root, "write"), canon = join(root, "installation");
  dogusYaz(project, "app", "2026-12-26", "proje", undefined, "en");
  rmSync(join(project, "core", "taxonomy", "pointer.json"));
  mkdirSync(join(canon, "oz", "siniflama"), { recursive: true });
  for (const name of ["kayit.json", "rehber.json"]) writeFileSync(join(canon, "oz", "siniflama", name), "{}");
  assert.deepEqual(isaretciPlani(project, [canon]), { tur: "yaz", hedef: project, kanonKoku: canon });
  const path = isaretciYaz(project, canon);
  assert.equal(path, join(project, "core", "taxonomy", "pointer.json"));
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(path, "utf8")) as object), ["_intent", "canonRoot"]);
  assert.equal(varlikDosyasiBul(project, KANON_KAYDI), join(canon, KANON_KAYDI));
});

test("the feedback of an English project goes into learning/notes/feedback.sar", () => {
  const project = join(root, "harvest");
  dogusYaz(project, "app", "2026-12-26", "proje", undefined, "en");
  const canon = siniflamaYukle(join(INSTALLATION, KANON_KAYDI));
  assert.equal(hasatHedefiBul(project, [project], () => canon)?.goreli, "learning/notes/feedback.sar");
});
