// birth-fixture.ts — doğuş ve şablon sınamalarının ortak ölçüleri / shared measures of the birth and template tests (IKD-DIL-A06)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { denetimKos } from "../src/denetim.ts";
import { MCP_ARAC_ADI } from "../src/mcp-metinleri.ts";
import type { Dugum, Param } from "../src/sozdizim.ts";
import { valueTable } from "../src/vocabulary.ts";

export const DATE = "2026-12-26";
export const TEMPLATES = fileURLToPath(new URL("../../../ogreti/sablon/", import.meta.url));
const REGISTRY = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));

/** Ürünün değişmeyen adları: MCP araçları ile bağımsız değişkenleri, ortam değişkeni ve kurulumun yolları. / Names of the product that never change. */
export const PRODUCT_NAMES = [
  ...Object.values(MCP_ARAC_ADI), ...Object.values(MCP_ARAC_ADI).map((n) => `mcp__sarmal__${n}`),
  "tur", "tip", "hedef", "proje", "SARMAL_KOK", "urun/cekirdek/src/mcp.ts", "urun/cekirdek/src/sarmal.ts",
];

/** Denetimin hata ve uyarıları. / The errors and warnings of the audit. */
export function findings(root: string): string[] {
  const r = denetimKos(root, { snfYol: REGISTRY, bugun: DATE, tamListe: true });
  assert.equal(r.tamKosum, true, "the audit did not run to the end");
  return r.akis.flatMap((a) => a.tanilar.filter((t) => t.duzey !== "bilgi").map((t) => `${t.duzey} ${t.kod}`));
}

/** Ağacın biçimi: tipler, alanlar, kapalı değerler ve belgeler; kodlar ile cümleler dışarıda kalır. / Types, fields, closed values and documents, without ids and sentences. */
function shape(node: Dugum): unknown {
  // Tırnaklı metin ancak sözlüğün tanıdığı bir değerse biçime girer. / A quoted text belongs to the shape only when the vocabulary knows it as a value.
  const known = (p: Param): boolean => { const table = valueTable(p.ad, node.ad); return !!table && (p.deger.tur !== "metin" || table.toEn.has(p.deger.metin!)); };
  const field = (p: Param): unknown => [p.ad, p.deger.tur, known(p) ? p.deger.metin : undefined, p.deger.ogeler?.length];
  return [node.tur, node.tur === "widget" ? node.ad : "", node.parametreler.map(field), node.ozellikler.map(field),
    (node.belge?.match(/^\s*## /gmu) ?? []).length, node.cocuklar.map(shape)];
}
const tree = (file: string): unknown[] =>
  ayristir(belirtecle(readFileSync(join(TEMPLATES, file), "utf8").replace(/\{\{\w+\}\}/gu, "X"))).bildirimler.map(shape);

/** İki dildeki şablonlar aynı ağaçtır ve hiçbiri eksik değildir. / The templates of both languages are the same trees and none is missing. */
export function assertTwins(folder: string, twins: Readonly<Record<string, string>>, ending: string): void {
  for (const [english, turkish] of Object.entries(twins)) assert.deepEqual(tree(`${folder}en/${english}${ending}`), tree(`${folder}${turkish}.sar`), english);
  const sar = (path: string): string[] => readdirSync(join(TEMPLATES, path)).filter((n) => /\.sar(?:\.txt)?$/u.test(n));
  assert.equal(sar(`${folder}en`).length, sar(folder).length, "a template has no twin");
}
