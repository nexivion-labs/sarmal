// ═══════════════════════════════════════════════════════════════════════════
// navigation-language.test.ts — gezinme iki dilde / navigation in both languages
//
//   Kural: cümle okuyanın, ad dosyanın dilindedir (IKD-EDT-A02).
//   The rule: sentences follow the reader, names follow the file.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import {  } from "./assist-fixture.ts";

const { includesName, symbolTypeName } = await import("../src/gezinme.ts");

test("gezinme: İngilizce kod küçük harfle aranınca bulunur, sembolün tipi okuyanın dilindedir", () => {
  assert.ok(includesName("BLK-INVOICE", "invoice"));
  assert.ok(includesName("BLK-IŞIK", "ışık"));
  assert.ok(!includesName("BLK-INVOICE", "payment"));
  assert.deepEqual([symbolTypeName("Adım", "en"), symbolTypeName("kuralTanım", "en"), symbolTypeName("tipTanım", "en"), symbolTypeName("Müşteri", "en")], ["Step", "Rule", "Type", "Müşteri"]);
  assert.deepEqual([symbolTypeName("Adım", "tr"), symbolTypeName("kuralTanım", "tr")], ["Adım", "kuralTanım"]);
});
