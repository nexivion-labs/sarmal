// two-language-surfaces.test.ts — aynı dosya iki dilde aynı görünür (IKD-EDT-A01) / the same file looks the same in both languages
//
//   Bir dosya Türkçe ve İngilizce hâliyle eklentinin GERÇEK girişinde açılır. Çevirici her sözcüğün yerini bildirir;
//   Türkçe dosyada boyanan her şeyin İngilizce dosyada tam karşılığı aranır: aynı tür, aynı simge, aynı satır, sözcüğün
//   aynı ucu. Fazla da eksik de kırmızıdır.
//   One file is opened in Turkish and in English through the REAL entry of the extension. The converter reports where
//   every word went, so each painted thing must have its exact counterpart: same kind, same icon, same line, same word.
//
//   MUTASYON KANITI 2026-12-26 (cp ile geri alındı) / mutation proof: ad.length in renk.ts · raw name in simge-cizelgesi.ts ·
//   only `dosya` in cam.ts · raw type in dallar-cekirdek.ts → each turned red.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { translateText, type TextEdit } from "../../cekirdek/src/translate-text.ts";
import { canonicalOf, wordFor, type Lang } from "../../cekirdek/src/vocabulary.ts";
import { everyWord } from "../../cekirdek/sinama/bilingual-fixture.ts";
import { etkinlestir, geciciAlan, kabukTemizle, type ColoredWord } from "./etkinlesme-kabugu.ts";
import { EKSEN_TIPLERI, PARAMETRE_SIMGESI } from "../src/simge-cizelgesi.ts";

after(kabukTemizle);
// Nabız gibi atan notların evresi iki açılışta aynı olsun. / Keep the pulsing notes in the same phase in both runs.
const { setInterval } = globalThis;
globalThis.setInterval = (() => ({ unref() { return this; } })) as never;
after(() => { globalThis.setInterval = setInterval; });
const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const STEP = 'Blok( kod: BLK-X, ad: "x" ) {\n  Katman(\n    kod: KAT-Y,\n    ne: "y" ) {\n    Adım( kod: ADM-Z ) {\n      görev: "a"\n      sınır: "b"\n      meyve: Kod( kod: KOD-Q, dosya: "src/a.ts" )\n    }\n  }\n\n}\n';
const FILES: Record<string, string> = {
  "small plan": STEP,
  "every word of the vocabulary": everyWord("tr"),
  "plan": read("is/plan/faz/8_arac_koprusu.sar"),
  "long plan": read("is/plan/faz/6_iki_dil.sar"),
  "root file": read("sarmal_anadizin.sar"),
  "law": read("yasa/kanon/mim.sar"),
};

/** Türkçe dosyadaki bir sütunun İngilizce dosyadaki yeri. / Where a column of the Turkish file is in the English one. */
function mover(edits: readonly TextEdit[]): (line: number, column: number) => number {
  const byLine = new Map<number, TextEdit[]>();
  for (const e of edits) byLine.set(e.line - 1, [...(byLine.get(e.line - 1) ?? []), e]);
  return (line, column) => {
    let shift = 0;
    for (const e of byLine.get(line) ?? []) if (e.column - 1 + e.length <= column) shift += e.text.length - e.length;
    return column + shift;
  };
}

interface Spot { line: number; character: number }
interface Painted { range?: { start: Spot; end: Spot }; start?: Spot; end?: Spot; renderOptions?: Record<string, unknown> }
interface Outline { name: string; detail: string; kind: number; selectionRange: { start: Spot; end: Spot }; children: Outline[] }
interface Look { decorations: string[]; colors: string[]; outline: string[]; lenses: string[]; findings: string[]; labels: string[]; violet: number }

/** Dosyayı eklentide açar ve görünen her şeyi yazıya döker. / Opens the file in the extension and writes down all it shows. */
async function look(text: string, lang: Lang, move: (line: number, column: number) => number): Promise<Look> {
  const folder = geciciAlan("sarmal-two-languages-");
  const say = (word: string, role: "type" | "field"): string => wordFor(word, role, lang);
  writeFileSync(join(folder, "deneme_anadizin.sar"), `${say("Proje", "type")}( ${say("kod", "field")}: PRJ-X, ${say("ad", "field")}: "x", ${say("ne", "field")}: "x" )\n`);
  mkdirSync(join(folder, "is/plan/faz"), { recursive: true });
  const file = join(folder, "is/plan/faz/1_x.sar");
  writeFileSync(file, text);
  const e = etkinlestir({ klasorler: [folder], etkinDosya: file, ayarlar: { language: "tr" } });
  try {
    await e.turBekle();
    await new Promise((r) => setTimeout(r, 500));   // gecikmeli boyacılar / delayed painters
    const at = (line: number, column: number): string => `${line}:${move(line, column)}`;
    const out: Look = { decorations: [], colors: [], outline: [], lenses: [], findings: [], labels: [], violet: 0 };
    for (const [type, list] of e.kayit.dekorlar) for (const d of list as Painted[]) {
      const start = d.range?.start ?? d.start!, end = d.range?.end ?? d.end!;
      const picture = JSON.stringify(d.renderOptions ?? {}, (key, v: unknown) => {
        if (key !== "contentText" || typeof v !== "string") return v;
        const label = /^ {2}‹ (\p{L}+)(.*)$/u.exec(v);
        if (!label) return /[\p{L}]/u.test(v) ? "text" : v;   // cümleleri başka sınamalar ölçer / sentences have their own tests
        out.labels.push(v.trim());
        return `${canonicalOf(label[1]!, "type") ?? label[1]}${label[2]}`;
      });
      out.decorations.push(`${type} ${at(start.line, start.character)}-${at(end.line, end.character)} ${picture}`);
    }
    // Ürün yolunun kapsülü meyve morudur (#C173CE). / The capsule of a product path is the fruit violet.
    out.violet = [...e.kayit.dekorTurleri].filter(([, o]) => /box-shadow[^;]*#C173CE/u.test(JSON.stringify(o))).reduce((n, [type]) => n + (e.kayit.dekorlar.get(type)?.length ?? 0), 0);
    for (const w of e.kayit.colorProviders[0]!.provideDocumentSemanticTokens(e.etkinBelge)?.words ?? [] as ColoredWord[])
      out.colors.push(`${w.type} ${at(w.line, w.column)}-${at(w.line, w.column + w.length)}`);
    const walk = (list: Outline[], depth: number): void => { for (const s of list) {
      const [word, ...rest] = s.name.split(" ");
      const name = [canonicalOf(word!, "type") ?? canonicalOf(word!, "keyword") ?? word, ...rest.map((r) => canonicalOf(r, "type") ?? r)].join(" ");
      out.outline.push(`${depth} ${name} | ${s.detail} | ${s.kind} ${at(s.selectionRange.start.line, s.selectionRange.start.character)}-${at(s.selectionRange.end.line, s.selectionRange.end.character)}`);
      walk(s.children, depth + 1);
    } };
    walk((e.kayit.symbolProviders[0]!.provideDocumentSymbols(e.etkinBelge) ?? []) as unknown as Outline[], 0);
    for (const p of e.kayit.lensProviders) for (const l of (await p.provideCodeLenses(e.etkinBelge) ?? []) as { range: { start: Spot } }[])
      out.lenses.push(at(l.range.start.line, l.range.start.character));
    for (const f of (e.yuz!.sinyalKayitlari!() as { kod: string; satir: number; dosya: string }[])) if (f.dosya === file) out.findings.push(`${f.kod} ${f.satir}`);
    for (const list of [out.decorations, out.colors, out.lenses, out.findings]) list.sort();
    return out;
  } finally { e.kapat(); }
}

for (const [name, source] of Object.entries(FILES)) test(`${name}: every icon, colour, capsule, line, label, outline row, lens and finding is the same in English`, async () => {
  const { text, edits, error } = translateText(source, "en", "plain");
  assert.equal(error, undefined);
  const turkish = await look(source, "tr", mover(edits));
  const english = await look(text, "en", (_line, column) => column);
  assert.ok(turkish.colors.length > 10 && turkish.decorations.length > 20, "the fixture paints too little to prove anything");
  for (const surface of ["colors", "decorations", "outline", "lenses", "findings"] as const) {
    const missing = turkish[surface].filter((x) => !english[surface].includes(x)), extra = english[surface].filter((x) => !turkish[surface].includes(x));
    assert.deepEqual({ surface, count: english[surface].length, missing: missing.slice(0, 9), extra: extra.slice(0, 9) },
      { surface, count: turkish[surface].length, missing: [], extra: [] });
  }
});

test("the plan shows its icons, its violet file capsule and closing labels with type and id in both languages", async () => {
  const source = STEP;
  const english = translateText(source, "en").text;
  const tr = await look(source, "tr", (_l, c) => c), en = await look(english, "en", (_l, c) => c);
  assert.deepEqual(tr.labels, ["‹ Adım ADM-Z", "‹ Katman KAT-Y", "‹ Blok BLK-X"]);
  assert.deepEqual(en.labels, ["‹ Step ADM-Z", "‹ Layer KAT-Y", "‹ Block BLK-X"]);
  const icons = (l: Look): number => l.decorations.filter((d) => d.includes("medya/simgeler")).length;
  assert.equal(icons(tr), 5);
  assert.equal(icons(en), 5);
  assert.equal(tr.violet, 1);
  assert.equal(en.violet, 1);
  assert.deepEqual(tr.outline.map((o) => o.split(" | ")[0]), ["0 Blok · BLK-X", "1 Katman · KAT-Y", "2 Adım · ADM-Z"]);
});

test("every word with an icon or a colour of its own has an English word", () => {
  const own = [...Object.keys(PARAMETRE_SIMGESI), "bağımlı", "besler"].map((w) => [w, "field"] as const);
  for (const [word, role] of [...own, ...EKSEN_TIPLERI.map((w) => [w as string, "type"] as const)]) {
    const english = wordFor(word, role, "en");
    assert.notEqual(english, word, `${word} stays Turkish in an English file`);
    assert.equal(canonicalOf(english, role), word);
  }
});

test("the indentation of every line is the same, so the lines and bands do not move", () => {
  const indents = (text: string): number[] => text.split("\n").map((l) => /^ */u.exec(l)![0].length);
  for (const source of [FILES["plan"]!, FILES["long plan"]!, FILES["root file"]!, FILES["law"]!]) assert.deepEqual(indents(translateText(source, "en", "plain").text), indents(source));
});
