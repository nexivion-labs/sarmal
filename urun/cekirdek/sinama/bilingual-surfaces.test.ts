// bilingual-surfaces.test.ts — belge yüzü ve bina iki dilde / the document face and the building in two languages (IKD-DIL-A05)

import assert from "node:assert/strict";
import { test } from "node:test";
import { ayristir } from "../src/ayristirici.ts";
import { belgeGovdesiMd, belgeMd, kodBoya } from "../src/belgele.ts";
import { belirtecle } from "../src/belirtec.ts";
import { yasaOku } from "../src/bina.ts";

test("belge yüzü İngilizce anahtar sözcüğü, tip rengini ve şekli tanır; `not:` alan kalır", () => {
  const color = (type: string): string | undefined => (type === "Adım" ? "#123456" : undefined);
  assert.match(kodBoya("Step( id: A )", color), /style="color:#123456">Step</u);
  assert.match(kodBoya("Rule x( condition: a and not b )"), /sk-anahtar">Rule<.*sk-anahtar">and<.*sk-anahtar">not</u);
  assert.match(kodBoya('Adım( not: "x" )'), /sk-param">not</u);
  assert.match(belgeGovdesiMd('<diagram name="Flow" source="plan">a → b</diagram>'), /◈ Flow.*<em>plan</u);
  assert.match(belgeGovdesiMd("<diagram>a</diagram>"), /◈ Diagram/u);
  assert.match(belgeGovdesiMd("<şekil>a</şekil>"), /◈ Şekil/u);
  assert.equal(belgeMd("", { lang: "en" }), "*Empty .sar file — no nodes yet.*\n");
  assert.equal(belgeMd(""), "*Boş .sar — henüz düğüm yok.*\n");
});

test("adın ilk harfi dosyanın dilinde büyür: İngilizcede invoice → Invoice, Türkçede insan → İnsan", () => {
  const law = (source: string): string => yasaOku([["a.sar", ayristir(belirtecle(source))]]).yonetmelik[0]!.ad;
  assert.equal(law('Rule invoiceOrder( id: R-1, what: "x" )'), "Invoice Order");
  assert.equal(law('Policy( id: P-1, what: "invoice of the day: always" )'), "Invoice of the Day");
  assert.equal(law('Politika( kod: P-1, ne: "insan ve makine: birlikte" )'), "İnsan ve Makine");
});
