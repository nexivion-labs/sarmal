// ═══════════════════════════════════════════════════════════════════════════
// signature-language.test.ts — imza yardımı iki dilde / signature help in both languages
//
//   Kural: cümle okuyanın, ad dosyanın dilindedir (IKD-EDT-A02).
//   The rule: sentences follow the reader, names follow the file.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { HEAD, open, yuzeyDiliniAyarla } from "./assist-fixture.ts";
import { Position } from "./vscode-sahtesi.ts";
import { foreignWords } from "../../cekirdek/src/mixed-language.ts";

const { imzaSaglayici } = await import("../src/imza.ts");

test("imza: Step( içinde açılır, adları ve değerleri dosyanın dilinde yazar", async () => {
  for (const reader of ["en", "tr"] as const) {
    yuzeyDiliniAyarla(reader);
    const line = "Step( id: STP-TWO, status: ";
    const help = await imzaSaglayici(() => reader).provideSignatureHelp(open(HEAD + line) as never, new Position(1, line.length) as never, undefined as never, undefined as never) as
      { signatures: Array<{ label: string; parameters: Array<{ label: string; documentation: string }> }>; activeParameter: number } | undefined;
    const s = help?.signatures[0];
    assert.match(s?.label ?? "", /^Step\( id, \[priority\], \[task\], \[acceptance\], \[boundary\]/u);
    assert.deepEqual(foreignWords(s!.parameters.filter((p) => !p.label.includes("(")).map((p) => `\`${p.label}\``).join(" "), "en"), []);
    if (reader === "en") assert.ok(s!.parameters.find((p) => p.label === "[task]")!.documentation.includes("type: text|list"));
  }
  // Kanonun cümlesi ad listesinde değil, altında okunur ve alan imleçle seçilir. / The sentence of the canon is below the list, and the field at the cursor is selected.
  for (const [reader, line, name, sentence] of [["en", "Step( id: STP-TWO, affects: ", "[affects]", /\nEdge: the teaching texts/u], ["tr", "Adım( kod: ADM-IKI, etkiler: ", "[etkiler]", /\nKenar: bu işin dokunduğu/u]] as const) {
    yuzeyDiliniAyarla(reader);
    const help = await imzaSaglayici(() => reader).provideSignatureHelp(open(line) as never, new Position(0, line.length) as never, undefined as never, undefined as never) as
      { signatures: Array<{ label: string; parameters: Array<{ label: string; documentation: string }> }>; activeParameter: number };
    const s = help.signatures[0]!, active = s.parameters[help.activeParameter]!;
    assert.equal(active.label, name);
    assert.match(active.documentation, sentence);
    assert.doesNotMatch(s.label.slice(s.label.indexOf("(") + 1), /\(/u, "ad listesinde cümle var");
  }
  const prose = '-->|\nStep (the smallest';
  assert.equal(await imzaSaglayici(() => "en").provideSignatureHelp(open(prose) as never, new Position(1, 18) as never, undefined as never, undefined as never), undefined,
    "belge bloğundaki cümle imza açmamalı");
});
