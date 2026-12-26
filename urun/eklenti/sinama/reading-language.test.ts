// ═══════════════════════════════════════════════════════════════════════════
// reading-language.test.ts — okuma modu iki dilde / reading mode in both languages
//
//   Kural: cümle okuyanın, ad dosyanın dilindedir (IKD-EDT-A02).
//   The rule: sentences follow the reader, names follow the file.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { ONIZLEME_METINLERI, yuzeyDiliniAyarla } from "./assist-fixture.ts";
import { belgeBolgesi, belgeMetinleri, yapiAgaci } from "../src/onizleme-cekirdek.ts";
import type { MasaGirdisi } from "../src/onizleme-cekirdek.ts";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";

const PAGE = { metinler: ONIZLEME_METINLERI, palet: { agacRenkleri: { Adım: "#000000" } }, aile: () => undefined, simge: () => "<i></i>", agacSimgesi: "", atifCoz: () => undefined, satirBaglantisi: String, stil: "", kaynak: "", dosyaAdi: "x.sar" } as unknown as MasaGirdisi;

test("okuma modu: İngilizce başlık Türkçe başlığın biçimini alır, Amaç da artık alır", () => {
  const classes = (md: string): string[] => [...belgeBolgesi(md, PAGE).matchAll(/class="(sarmal-(?:bolum|yazim)[^"]*)"/gu)].map((m) => m[1]);
  const tr = classes("## Amaç\nx\n\n## Kapsam\nx\n\n## Neden\nx\n\n## Sonuç\nx\n\n## Nasıl\nx\n\n**Hüküm:** a\n\n**Gerekçe:** b\n\n**Örnek:** c\n\n**Zorlama:** d");
  const en = classes("## Purpose\nx\n\n## Scope\nx\n\n## Why\nx\n\n## Outcome\nx\n\n## How\nx\n\n**Ruling:** a\n\n**Rationale:** b\n\n**Example:** c\n\n**Enforcement:** d");
  assert.equal(tr.filter((c) => c.startsWith("sarmal-bolum")).length, 5, "beş başlığın beşi de biçim almalı");
  assert.deepEqual(en, tr);
  assert.equal(classes("## Scopes of work").length, 0, "başka sözcük başlık sayılmamalı");
});

test("okuma modu: yinelenen metin İngilizce türün altında da bulunur, ağaç ipucu dosyadaki adı söyler", () => {
  const sentence = "This sentence is long enough to be recognised as printed.";
  assert.equal(belgeMetinleri(`-->|\n**Ruling:** ${sentence}\n|<--\nStep( id: A, what: "${sentence}" )`, "title").get(sentence), "Ruling");
  yuzeyDiliniAyarla("en");
  const tree = yapiAgaci(ayristir(belirtecle('Step( id: STP-A )\nRule safe( id: YAS-1 )\n🍃( 🆔: STP-B )')).bildirimler, PAGE);
  assert.deepEqual([...tree.matchAll(/title="([^"]*)"/gu)].map((m) => m[1].split(" · ")[0]), ["Step", "Rule", "Adım"]);
  assert.match(tree, /--renk:var\(--sr-agac-adim\)/u);
});
