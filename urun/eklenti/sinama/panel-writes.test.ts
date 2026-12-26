// ═══════════════════════════════════════════════════════════════════════════
// panel-writes.test.ts — panelin yazdığı sözcük dosyanın dilindedir / the panel writes words in the language of the file (IKD-EDT-A03)
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import { belgeKoy, kabuk, kabukSifirla } from "./kabuk-kur.ts";
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { satirdaDegerDegistir } from "../../cekirdek/src/deger-yaz.ts";
import { hatirlaticiDurumAlani, hatirlaticiKapatmaAraligi } from "../src/yuzey-cekirdek.ts";
import { yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";
import { ENGLISH_COMPANY, PLAN, TURKISH_COMPANY, type Files } from "./panel-language-fixture.ts";

const { YolHaritasi } = await import("../src/yolharitasi.ts");
beforeEach(() => { kabukSifirla(); yuzeyDiliniAyarla("en"); });
afterEach(() => yuzeyDiliniAyarla("tr"));

function roadmapOf(files: Files): InstanceType<typeof YolHaritasi> {
  const programs = new Map(Object.entries(files).map(([path, source]) => [path, ayristir(belirtecle(source))]));
  const roadmap = new YolHaritasi();
  roadmap.yenile({ programlar: programs, yollar: [...programs.keys()], kirik: [], okunamayan: 0, dilDışı: [], tetik: "sinama", kapsam: undefined, belgeler: new Map(), sıra: 1 } as never);
  return roadmap;
}

/** Panelden durum yazar ve belgenin yeni hâlini döndürür. / Writes a status from the panel and returns the new document. */
async function write(files: Files, code: string, status: "tamamlandı" | "geliştirmede", current = files[PLAN]!): Promise<string> {
  const roadmap = roadmapOf(files);
  belgeKoy(PLAN, current);
  await roadmap.durumYaz(roadmap.kodlaBul(code)! as never, status);
  const textLines = current.split("\n");
  for (const edit of kabuk.duzenlemeler) {
    const at = edit.konum as unknown as { line: number; character: number; start?: { line: number; character: number }; end?: { character: number } };
    const line = at.start?.line ?? at.line;
    textLines[line] = textLines[line]!.slice(0, at.start?.character ?? at.character) + edit.metin + textLines[line]!.slice(at.end?.character ?? at.character);
  }
  return textLines.join("\n");
}
const lineOf = (source: string, code: string): string => source.split("\n").find((l) => l.includes(`${code},`))!.trim();

test("panelden yazılan durum dosyanın dilindedir / a status written from the panel is in the language of the file", async () => {
  assert.match(lineOf(await write(ENGLISH_COMPANY, "STP-3", "geliştirmede"), "STP-3"), /status: in-progress, dependsOn/);
  kabukSifirla();
  assert.match(lineOf(await write(TURKISH_COMPANY, "STP-3", "geliştirmede"), "STP-3"), /durum: geliştirmede, bağımlı/);
});

test("durum alanı yoksa alan da dosyanın dilinde eklenir / a missing status field is added in the language of the file", async () => {
  const drop = (files: Files, field: string): Files => ({ ...files, [PLAN]: files[PLAN]!.replace(new RegExp(` ${field}: (pending|beklemede),( (?:dependsOn|bağımlı): \\[ STP-2)`), "$2") });
  assert.match(lineOf(await write(drop(ENGLISH_COMPANY, "status"), "STP-3", "geliştirmede"), "STP-3"), /^Step\( status: in-progress,/);
  kabukSifirla();
  assert.match(lineOf(await write(drop(TURKISH_COMPANY, "durum"), "STP-3", "geliştirmede"), "STP-3"), /^Adım\( durum: geliştirmede,/);
});

test("dosya arada öteki dile çevrildiyse bayat konuma yazılmaz / nothing is written at a stale place after a switch of language", async () => {
  const current = TURKISH_COMPANY[PLAN]!;
  assert.equal(await write(ENGLISH_COMPANY, "STP-3", "geliştirmede", current), current);
  assert.equal(kabuk.duzenlemeler.length, 0);
});

test("hatırlatıcı kapanınca dosyanın diliyle yazılır / closing a reminder writes the language of the file", () => {
  for (const [files, word] of [[ENGLISH_COMPANY, "status: done"], [TURKISH_COMPANY, "durum: tamamlandı"]] as const) {
    const source = files[PLAN]!;
    const result = hatirlaticiKapatmaAraligi(source, hatirlaticiDurumAlani(ayristir(belirtecle(source)).bildirimler, "REM-1"), satirdaDegerDegistir);
    assert.equal(result.tur, "aralık", JSON.stringify(result));
    if (result.tur === "aralık") assert.ok(result.yeniSatir.includes(word), result.yeniSatir);
  }
});
