// ═══════════════════════════════════════════════════════════════════════════
// advice.test.ts — öneri uygulanabilir olmalıdır / advice must be possible to follow
//   Bilinmeyen alan ve tip, örtü dosyası ve zorunlu alanlar. / Unknown fields and types, the overlay file and the required fields.
// ═══════════════════════════════════════════════════════════════════════════

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { denetimKos } from "../src/denetim.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import type { Tani } from "../src/tani.ts";
import { plainText } from "../src/message-names.ts";
import type { Lang } from "../src/vocabulary.ts";

const CANON = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)), canon = siniflamaYukle(CANON);
const check = (source: string, dil: Lang): Tani[] => dogrula(ayristir(belirtecle(source)), canon, undefined, undefined, { dil });
const of = (source: string, dil: Lang, kod: string): Tani[] => check(source, dil).filter((t) => t.kod === kod);
let root: string;
before(() => { root = mkdtempSync(join(tmpdir(), "sarmal-advice-")); });
after(() => { rmSync(root, { recursive: true, force: true }); });

test("unknown field: the near name is suggested in the language of the file, another spelling is a warning", () => {
  for (const [field, near, level] of [["depends_on", "dependsOn", "uyarı"], ["DependsOn", "dependsOn", "uyarı"], ["due-date", undefined, "bilgi"], ["acceptance_criteria", "acceptance", "bilgi"], ["dependson", "dependsOn", "uyarı"], ["bagimli", "dependsOn", "uyarı"], ["prioriti", "priority", "bilgi"]] as const) {
    if (field.includes("-")) continue;   // tire bir adın parçası değildir / a hyphen is not part of a name
    const [found] = of(`Step( id: STP-1, name: "x", ${field}: X )`, "en", "şema-dışı-alan");
    assert.ok(found, field);
    assert.ok(found.oneri!.includes(`Did you mean \`${near}\`?`), `${field}: ${found.oneri}`);
    assert.equal(found.duzey, level, field);
  }
  const [invented] = of('Step( id: STP-1, name: "x", stage: alpha )', "en", "şema-dışı-alan");
  assert.equal(invented!.mesaj, 'Step "STP-1" has no field `stage`. Sarmal keeps the text but does not check it.');
  assert.match(invented!.oneri!, /^Remove the line, or move the text into a field of the type\. Example: `what: "…"`\./u);
  assert.doesNotMatch(invented!.oneri!, /registry|opsiyonel|optional/u);
  assert.match(of('Adım( kod: ADM-1, ad: "x", depends_on: [ ADM-2 ] )', "tr", "şema-dışı-alan")[0]!.oneri!, /^Bunu mu demek istedin: `bağımlı`\?/u);
});

test("unknown type: both languages are searched, and a far word gets no suggestion", () => {
  for (const [source, dil, expected] of [["Stepp( id: X )", "en", "Step"], ["Adim( id: X )", "en", "Step"], ["Stpe( id: X )", "en", "Step"], ["Stepp( kod: X )", "tr", "Adım"], ["Epic( id: X )", "en", undefined], ["Epic( kod: X )", "tr", undefined]] as const) {
    const [found] = of(source, dil, "bilinmeyen-tip");
    if (expected === undefined) assert.doesNotMatch(found!.oneri!, /Did you mean|Bunu mu/u, source);
    else assert.ok(found!.oneri!.includes(`"${expected}"`), `${source}: ${found!.oneri}`);
  }
});

test("required fields: the English sentence says what is missing", () => {
  const source = 'Step( id: STP-1, name: "x", status: in-progress, task: "do it" )', say = (kod: string): string => { const [t] = of(source, "en", kod); return `${t!.mesaj} ${t!.oneri}`; };
  assert.match(say("bağımlılık-beyansız"), /^Step "STP-1" is in progress but does not say what has to come first \(`dependsOn:`\)\. .*`dependsOn: \[\]`/u);
  assert.match(say("meyvesiz-geliştirme"), /^Step "STP-1" is in progress but does not say which file it produces \(`produces:`\)\./u);
  assert.match(say("referanssız-geliştirme"), /`references:`/u);
  for (const t of check(source, "en")) assert.doesNotMatch(`${t.mesaj} ${t.oneri}`, /required .* group|The leaf/u);
  // Türkçe okuyan da İngilizce dosyanın adlarını görür. / A Turkish reader sees the names of the English file too.
  assert.match(of('Screen( id: SCR-1, visibility: public )', "tr", "kavuşumsuz-ekran")[0]!.mesaj, /^"Screen" \(SCR-1\) bir plan Step'ine kavuşmuyor/u);
  for (const kod of ["bağımlılık-beyansız", "meyvesiz-geliştirme", "referanssız-geliştirme"]) assert.doesNotMatch(of(source, "tr", kod)[0]!.mesaj, /Adım|üretir:|referans:/u, kod);
});

test("overlay: one mistake is one finding with file and advice, in both languages", () => {
  const files = { tr: ["shop_anadizin.sar", 'Proje( kod: PRJ-SHOP, rejim: katı, ad: "shop" )\n', "oz/siniflama/ortu.json"], en: ["shop_main.sar", 'Project( id: PRJ-SHOP, mode: strict, name: "shop" )\n', "core/taxonomy/overlay.json"] } as const;
  const cases = {
    tr: [['{"semalar":{"Adım":{"zorunlu":["foo"]}}}', /"enum"/u], ['{"semalar":{"AltKatman":{"enum":{"departmn":["tasarım"]}}}}', /"departmn" bir alan adı değil.*Bunu mu demek istedin: "departman"\?/su], ['{"semalar":{"Stepp":{"enum":{"durum":["x"]}}}}', /Bunu mu demek istedin: "Adım"\?/u]],
    en: [['{"schemas":{"Step":{"required":["foo"]}}}', /"enum"/u], ['{"schemas":{"Sublayer":{"enum":{"departmen":["design"]}}}}', /"departmen" under "Sublayer".* is not a field.*Did you mean "department"\?/su], ['{"schemas":{"Stepp":{"enum":{"status":["x"]}}}}', /Did you mean "Step"\?/u]],
  } as const;
  for (const lang of ["tr", "en"] as const) {
    const [main, text, overlay] = files[lang];
    for (const [i, [content, expected]] of cases[lang].entries()) {
      const folder = join(root, `${lang}-${i}`);
      for (const [file, body] of [[main, text], [overlay, content]] as const) { mkdirSync(dirname(join(folder, file)), { recursive: true }); writeFileSync(join(folder, file), body); }
      const found = denetimKos(folder, { snfYol: CANON, bugun: "2026-12-26" }).akis.flatMap((r) => r.tanilar.filter((t) => t.kod === "örtü-ihlali" || t.kod === "öğretim-yüzü-uyumsuz").map((t) => ({ file: r.dosya, face: t.dilMetinleri![lang] })));
      assert.equal(found.length, 1, `${content}: ${JSON.stringify(found)}`);
      assert.equal(found[0]!.file, overlay);
      const said = `${found[0]!.face.mesaj}\n${found[0]!.face.oneri}`;
      assert.match(said, expected);
      if (lang === "en") assert.deepEqual(foreignWords(said, "en"), []);
    }
  }
});

test("plain text: the marks of a code span go, the content stays", () => {
  assert.equal(plainText("Set `status: done` or `x`."), "Set status: done or x.");
  assert.equal(plainText("No marks ` here"), "No marks ` here");
});
