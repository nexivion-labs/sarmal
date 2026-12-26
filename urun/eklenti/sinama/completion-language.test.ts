// ═══════════════════════════════════════════════════════════════════════════
// completion-language.test.ts — tamamlama ve kalıplar iki dilde / completion and snippets in both languages
//
//   Kural: cümle okuyanın, ad dosyanın dilindedir (IKD-EDT-A02).
//   The rule: sentences follow the reader, names follow the file.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { HEAD, SAMPLE, complete, inserted, open, panel } from "./assist-fixture.ts";
import { canonicalOf, wordTable } from "../../cekirdek/src/vocabulary.ts";
import { FIELD_SUMMARY, KEYWORD_SUMMARY, ROW_LIMIT, TYPE_SUMMARY, VALUE_SUMMARY } from "../src/vocabulary-guide.ts";
import { foreignWords } from "../../cekirdek/src/mixed-language.ts";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";

const CONTEXTS = ["", "Phase( id: PHS-A ) {\n  ", "Step( ", "Layer( id: LYR-A, ", "Decision( id: DEC-A, status: ", "Step( id: A, status: in-", "Rule one( authority: ", "Text( id: TXT-A, style: ", "Agent( id: AGT-A, access: "];

test("tamamlama: İngilizce dosyaya yalnız İngilizce sözcük yazılır ve satır sözcük ortasından kesilmez", async () => {
  const foreign: string[] = [], long: string[] = [];
  let measured = 0;
  for (const context of CONTEXTS) {
    for (const it of await complete(HEAD + context, "en")) {
      measured++;
      const f = foreignWords(`${it.label} \`${inserted(it)}\` ${it.detail ?? ""}`, "en", SAMPLE);
      if (f.length) foreign.push(`"${context}" ${it.label} → ${inserted(it)} | ${it.detail}: ${f.join(", ")}`);
      const row = `${it.label}  ${it.detail ?? ""}`;
      if (row.length > ROW_LIMIT) long.push(`${row} (${row.length})`);
    }
  }
  assert.ok(measured > 300, `yalnız ${measured} öneri ölçüldü`);
  assert.deepEqual(foreign, []);
  assert.deepEqual([...new Set(long)], [], `satır ${ROW_LIMIT} karakteri aşıyor`);
});

test("tamamlama: Türkçe adla arayan İngilizce öneriyi bulur", async () => {
  const step = (await complete(HEAD + "Phase( id: PHS-A ) {\n  Ad", "en")).find((it) => it.label === "Step");
  assert.ok(step, "Step önerilmiyor");
  assert.equal(step.filterText, "Step Adım");
  assert.equal(inserted(step), "Step( id: ${1:ID} )");
  assert.match(panel(step), /\*\*Step\*\*/u);
});

test("tamamlama: tireli değer yarısından tamamlanır", async () => {
  const text = `${HEAD}Step( id: STP-TWO, status: in-`;
  const it = (await complete(text, "en")).find((x) => x.label === "in-progress");
  assert.ok(it?.range, "in-progress önerisi aralık taşımıyor");
  const line = text.split("\n")[1];
  assert.equal(line.slice(it.range.start.character, it.range.end.character), "in-");
});

test("tamamlama: Türkçe dosyada öneri ve kalıp eskisi gibidir, öteki dil karışmaz", async () => {
  const items = await complete("Adım( kod: ADM-BIR )\n", "tr");
  assert.ok(items.every((it) => it.filterText === undefined));
  assert.deepEqual(items.filter((it) => it.kind === 14).map((it) => it.label), ["blok", "faz", "katman", "adım", "karar", "çağır", "tip"]);
  assert.equal(inserted(items.find((it) => it.label === "Adım")!), "Adım( kod: ${1:KOD} )");
});

test("tamamlama: kalıplar iki dilde aynı düğümü yazar", async () => {
  const bodies = async (head: string): Promise<string[]> => (await complete(head, "en")).filter((it) => it.kind === 14)
    .map((it) => inserted(it).replace(/\$\{\d+:([^}]*)\}|\$\d/gu, (_a, t?: string) => t ?? "").replace(/\t/gu, "  "));
  const tr = await bodies("Adım( kod: ADM-BIR )\n"), en = await bodies(HEAD);
  const shape = (text: string): string => JSON.stringify(ayristir(belirtecle(text)).bildirimler, (k, v) => ["ad", "tur", "parametreler", "ozellikler", "bildirimler"].includes(k) || k === "" || /^\d+$/.test(k) ? v : undefined);
  assert.equal(tr.length, 7);
  tr.forEach((body, i) => { if (!/^(?:Tip|çağır)/u.test(body)) assert.equal(shape(en[i]), shape(body)); });
});

test("tamamlama: boş dosyada ad okuyanın dilindedir, dosya konuşunca dosyanınki geçerlidir", async () => {
  assert.ok((await complete("", "en")).some((it) => it.label === "Step"));
  assert.ok((await complete("", "tr")).some((it) => it.label === "Adım"));
  const doc = open(HEAD);
  await complete(HEAD, "tr", doc);
  doc.metin = "St";
  assert.ok((await complete("St", "tr", doc)).some((it) => it.label === "Step"), "son bilinen dil unutulmuş");
});

test("rehber: her tip, kenar ve alanın kısa açıklaması vardır ve Türkçe sözcük taşımaz", () => {
  assert.deepEqual([...wordTable("type")!.toEn.keys()].filter((t) => !TYPE_SUMMARY[t]), []);
  assert.deepEqual([...wordTable("field")!.toEn.keys()].filter((t) => !FIELD_SUMMARY[t]), []);
  for (const [field, table] of Object.entries(VALUE_SUMMARY))
    for (const value of Object.keys(table)) assert.equal(canonicalOf(value, "value", field), value, `${field}=${value} sözlükte yok`);
  const texts = [TYPE_SUMMARY, FIELD_SUMMARY, KEYWORD_SUMMARY, ...Object.values(VALUE_SUMMARY)].flatMap((g) => Object.values(g));
  assert.deepEqual(texts.filter((t) => foreignWords(t, "en").length), []);
});
