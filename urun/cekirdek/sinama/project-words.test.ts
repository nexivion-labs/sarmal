// project-words.test.ts — projenin kendi değer sözcükleri / the value words of a project
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { siniflamaOrtuMerge, siniflamaOrtuYukle, siniflamaYukle } from "../src/siniflama.ts";
import { translateProject } from "../src/translate-project.ts";
import { projectWords, valueTable } from "../src/vocabulary.ts";

const TAXONOMY = siniflamaYukle(fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)));

test("örtünün en haritası çevirir, geri döner ve şemada geçer / the en map of the overlay translates, comes back and is valid", () => {
  const root = mkdtempSync(join(tmpdir(), "project-words-"));
  try {
    const write = (file: string, text: string): string => { const path = join(root, file); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); return path; };
    write("oz/siniflama/ortu.json", JSON.stringify({ semalar: { AltKatman: { enum: { departman: ["saha"] } } }, en: { departman: { saha: "fieldwork", "güvenlik": "guarding" } } }));
    const source = 'AltKatman( kod: ALT-1, ad: "Saha", ne: "x", departman: saha )\nAltKatman( kod: ALT-2, ad: "G", ne: "x", departman: güvenlik )\n';
    const plan = write("is/plan.sar", source);
    assert.equal(translateProject(root, "en")!.converted.length, 1);
    const english = readFileSync(plan, "utf8");
    assert.match(english, /department: fieldwork \)\n.*department: security \)/u);
    const snf = siniflamaOrtuMerge(TAXONOMY, siniflamaOrtuYukle(root));
    for (const text of [source, english]) assert.deepEqual(dogrula(ayristir(belirtecle(text)), snf).filter((t) => t.kod === "geçersiz-enum"), []);
    assert.equal(translateProject(root, "tr")!.converted.length, 1);
    assert.equal(readFileSync(plan, "utf8"), source);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("dilin sözcüğü, yinelenen ve geçersiz çift alınmaz / words of the language, doubles and broken pairs are left out", () => {
  const words = projectWords({ stack: { "güvenlik": "security", saha: "field", alan: "field", "iki söz": "two", bos: 3 }, departman: null });
  assert.deepEqual([...words!.keys()], ["yığın"]);
  assert.deepEqual([...words!.get("yığın")!.toEn], [["saha", "field"]]);
  assert.equal(valueTable("yığın")!.toTr.get("security"), "guvenlik");
  for (const broken of [undefined, null, 3, "x", [], {}]) assert.equal(projectWords(broken), undefined);
});
