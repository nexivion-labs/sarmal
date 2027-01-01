// closing-evidence.test.ts — kanıtsız kapanış bilgisi / the note about a step closed without proof (IKD-KPN-A02)
//
//   Denetim yalnız planı okur: kanıt taşıyan Adımda susar, gerekçeyle kapanan Adımı gerekçesiyle söyler, kaydı
//   olmayanları dosya başına tek satırda toplar. Hiçbir kol bilgiden yukarı çıkmaz ve hiçbir sınama koşmaz.
//   The check only reads the plan: silent with evidence, it names a closing with a reason, and it folds steps without
//   a record into one line per file. Every case is a note, and no test ever runs.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { denetimKos, type DenetimSonucu } from "../src/denetim.ts";
import { taniDilineCevir } from "../src/tani-metinleri.ts";
import type { Tani } from "../src/tani.ts";

const SCHEMA = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const ID = "kanıtsız-kapanış";
const PLAN = "is/plan/faz/1_ilk.sar";

interface Checked { result: DenetimSonucu; notes: Array<{ file: string; tani: Tani }>; exists: (path: string) => boolean }

/** Geçici projeyi denetler ve `read` bitince siler. / Checks a temporary project and removes it after `read`. */
function check(files: Record<string, string>, read: (checked: Checked) => void, options: { tamListe?: boolean; yuzey?: "panel" } = {}): void {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-closing-"));
  try {
    for (const [name, text] of Object.entries({ "x_anadizin.sar": 'Proje( kod: PRJ-X, ad: "X" ) { }\n', ...files })) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), text);
    }
    const result = denetimKos(folder, { snfYol: SCHEMA, bugun: "2027-01-01", ...options });
    const notes = result.akis.flatMap((r) => r.tanilar.filter((t) => t.kod === ID).map((tani) => ({ file: r.dosya, tani })));
    read({ result, notes, exists: (path) => existsSync(join(folder, path)) });
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
const step = (id: string, fields = ""): string => `Adım( kod: ${id}, ne: "x", durum: tamamlandı${fields} )\n`;
const run = (fields: string): string => `, koşu: Koşum( kod: KSM-1, ne: "x"${fields} )`;
const DOC = "-->|\n## Amaç\nÖrnek.\n## Kapsam\nÖrnek.\n## Sonuç\nÖrnek.\n|<--\n";
/** Kendi başına uyarısız geçen kök ve plan. / A root and a plan that pass the check without a warning. */
const CLEAN_ROOT = `${DOC}Proje( kod: PRJ-X, ad: "X", ne: "x", rejim: esnek ) { Teknoloji( kod: TEK-X, ad: "x", ne: "x" ) Kitaplık( kod: KTP-IS, yol: "is/", ne: "x" ) { Raf( kod: RAF-PLAN, yol: "plan/", ne: "x" ) } }\n`;
const cleanPlan = (n: number, steps: string): string =>
  `Faz( kod: FAZ-${n}, ad: "X", ne: "x", hedefTarih: "2027-0${n}-28" ) {\n${DOC}Blok( kod: BLK-${n}, ad: "X", ne: "x" ) { Katman( kod: KAT-${n}, ad: "x", ne: "x", kullanır: TEK-X ) { AltKatman( kod: ALT-${n}, ad: "x", ne: "x", departman: kodlama ) {\n${steps}} } }\n}\n`;
const both = (tani: Tani, file: "tr" | "en" = "tr"): { tr: string; en: string } =>
  ({ tr: taniDilineCevir(tani, "tr", file).mesaj, en: taniDilineCevir(tani, "en", file).mesaj });

test("a run with evidence and a plain-text run get no note, and neither does an open step", () => {
  const open = 'Adım( kod: ADM-C, ne: "x", durum: beklemede )\n';
  check({ [PLAN]: step("ADM-A", run(', kanıt: "çıkış 0"')) + step("ADM-B", ', koşu: "3 sınama geçti"') + open }, ({ notes }) => assert.deepEqual(notes, []));
  check({ [PLAN]: step("ADM-A", run(', kanıt: "çıkış 0", gerekçe: "x"')) }, ({ notes }) => assert.deepEqual(notes, []));
});

test("a reason written as a nested list is still shown as a reason", () => {
  check({ [PLAN]: step("ADM-A", run(', gerekçe: [ [ "Yalnız belge değişti" ] ]')) }, ({ notes }) => {
    assert.equal(notes.length, 1);
    assert.match(both(notes[0]!.tani).tr, /kanıtsız, gerekçeli olarak kapandı: "Yalnız belge değişti"/u);
  });
});

test("the check never runs the test of a step", () => {
  const files = {
    [PLAN]: step("ADM-A", ', üretir: [ Sınama( kod: SNM-A, ne: "x", dosya: "sinama/a.test.mjs" ) ]'),
    "sinama/a.test.mjs": 'import { writeFileSync } from "node:fs";\nwriteFileSync(new URL("../ran.txt", import.meta.url), "ran");\nprocess.exit(1);\n',
  };
  check(files, ({ notes, exists }) => {
    assert.ok(exists("sinama/a.test.mjs"));
    assert.equal(notes.length, 1);
    assert.equal(exists("ran.txt"), false);
  });
});

test("a closing with a reason is a note that quotes the reason, one line for each step", () => {
  const reason = "Yalnız belge değişti.";
  check({ [PLAN]: step("ADM-A", run(`, gerekçe: "${reason}"`)) + step("ADM-B", run(', gerekçe: "Kod yok."')) }, ({ notes }) => {
    assert.deepEqual(notes.map((n) => n.tani.duzey), ["bilgi", "bilgi"]);
    const text = both(notes[0]!.tani);
    assert.match(text.tr, /"ADM-A".*kanıtsız, gerekçeli/u);
    assert.match(text.en, /"ADM-A".*without proof, with a reason/u);
    for (const said of Object.values(text)) assert.ok(said.includes(reason), said);
  });
});

test("an empty reason counts as no record", () => {
  for (const empty of ["", "   ", "..."]) check({ [PLAN]: step("ADM-A", run(`, gerekçe: "${empty}"`)) }, ({ notes }) => {
    assert.equal(notes.length, 1);
    assert.equal(notes[0]!.tani.duzey, "bilgi");
    assert.match(both(notes[0]!.tani).tr, /ne kanıtı ne gerekçesi var/u);
    assert.match(both(notes[0]!.tani).en, /neither evidence nor a reason/u);
  });
});

test("an old project: steps without a run fold into one note per file and the check still passes", () => {
  const cone = ', bağımlı: [], görev: "x", kabul: [ "x" ]';
  const old = {
    "x_anadizin.sar": CLEAN_ROOT,
    [PLAN]: cleanPlan(1, ["ADM-A", "ADM-B", "ADM-C", "ADM-D"].map((id) => step(id, cone)).join("") + step("ADM-E", `${cone}, koşu: "bitti"`)),
    "is/plan/faz/2_ikinci.sar": cleanPlan(2, step("ADM-F", cone)),
  };
  check(old, ({ result, notes }) => {
    assert.equal(result.cikis, 0);
    assert.deepEqual([result.toplamHata, result.toplamUyari], [0, 0]);
    assert.deepEqual(notes.map((n) => [n.file, n.tani.duzey, n.tani.ozetlenen]), [[PLAN, "bilgi", 4], ["is/plan/faz/2_ikinci.sar", "bilgi", undefined]]);
    assert.match(both(notes[0]!.tani).tr, /^Bu dosyadaki 4 tamamlanmış Adım .*\(ADM-A, ADM-B, ADM-C, \+1\)\.$/u);
    assert.match(both(notes[0]!.tani).en, /^4 finished .*\(ADM-A, ADM-B, ADM-C, \+1\)\.$/u);
    assert.equal(result.turDokumu.find((t) => t.kod === ID)?.toplam, 5, "katlama sayımı değiştirmez");
  });
  // Tam liste de katlar; sayım değişmez. / The full list folds too; the count stays.
  check(old, ({ notes }) => assert.equal(notes.length, 2), { tamListe: true });
  check(old, ({ notes }) => assert.equal(notes.length, 2), { yuzey: "panel" });
  // Panel tam listeyle koşar ve yine katlar. / The panel runs with the full list and still folds.
  check(old, ({ notes }) => assert.equal(notes.length, 2), { tamListe: true, yuzey: "panel" });
});

test("a plan written in English gives the same notes, with the names of its language", () => {
  const done = (id: string, rest = ""): string => `Step( id: ${id}, what: "x", status: done${rest} )\n`;
  const files = {
    "x_anadizin.sar": 'Project( id: PRJ-X, name: "X" ) { }\n',
    [PLAN]: done("STP-A", ', lastRun: Run( id: RUN-1, what: "x", rationale: "Only the text changed." )') + done("STP-B", ', lastRun: Run( id: RUN-2, what: "x", evidence: "exit 0" )')
      + done("STP-C") + done("STP-D", ', lastRun: Run( id: RUN-3, what: "x", rationale: "" )'),
  };
  check(files, ({ notes }) => {
    assert.deepEqual(notes.map((n) => n.tani.duzey), ["bilgi", "bilgi"]);
    assert.equal(both(notes[0]!.tani, "en").en, '"STP-A" was closed without proof, with a reason: "Only the text changed.".');
    assert.match(both(notes[0]!.tani, "en").tr, /kanıtsız, gerekçeli.*Only the text changed\./u);
    assert.equal(both(notes[1]!.tani, "en").en, "2 finished Steps in this file have neither evidence nor a reason (STP-C, STP-D).");
    assert.match(taniDilineCevir(notes[1]!.tani, "en", "en").oneri ?? "", /`status: in-progress`/u);
  });
});

test("teaching material is skipped", () => {
  check({ "ogreti/ornek/1_ders.sar": step("ADM-A") + step("ADM-B", run(', gerekçe: "Kod yok."')) }, ({ notes }) => assert.deepEqual(notes, []));
});
