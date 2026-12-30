// ═══════════════════════════════════════════════════════════════════════════
// verdict.test.ts — ⚖️ Hüküm tipi / the Verdict type (IKD-BIN-A02 · TIP-1.18)
//
//   Founder 2026-12-30: bağımsız denetçinin hükmü kendi tipiyle yazılır. Hüküm nitelik ailesinin bir yaprağıdır:
//   bir rafın içinde yaşar, sonucunu kapalı bir kümeden alır ve gerekçesiz yazılamaz.
//   The verdict of the independent auditor has a type of its own. It is a leaf of the quality family: it lives inside
//   a shelf, takes its result from a closed set and cannot be written without a reason.
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { dogrula } from "../src/dogrulayici.ts";
import { siniflamaYukle } from "../src/siniflama.ts";
import { wordFor } from "../src/vocabulary.ts";

const CANON = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const SNF = siniflamaYukle(CANON);
const findings = (source: string): string[] => dogrula(ayristir(belirtecle(source)), SNF).map((t) => t.kod);

const TURKISH = `Raf( kod: RAF-HUKUMLER, yol: "hukumler/", ne: "Hükümler" ) {
  Hüküm( kod: HKM-ORNEK-01, ne: "Giriş formunun teslimi", sonuç: şartlı-kabul,
    gerekçe: "Boş form sınaması eksik; öteki ölçütler karşılandı.", tarih: "2026-12-30", referans: [ ADM-GIRIS-01 ] )
}`;
const ENGLISH = `Shelf( id: SHF-VERDICTS, path: "verdicts/", what: "Verdicts" ) {
  Verdict( id: VRD-SAMPLE-01, what: "Delivery of the sign-in form", result: conditional,
    rationale: "The test for the empty form is missing; the other criteria are met.", date: "2026-12-30", references: [ STP-SIGNIN-01 ] )
}`;

test("Hüküm tip sisteminde yaşar: nitelik ailesinde, rafa konabilir ve çocuk taşımaz", () => {
  const tip = SNF.widgetTipleri.find((t) => t.ad === "Hüküm");
  assert.equal(tip?.aile, "nitelik");
  assert.ok(SNF.izinliSarma["Raf"]!.includes("Hüküm"), "Hüküm rafa konabilmeli");
  assert.equal(SNF.izinliSarma["Hüküm"], undefined, "Hüküm bir yapraktır");
  assert.deepEqual(SNF.semalar!["Hüküm"]!.zorunlu, ["kod", "ne", "sonuç", "gerekçe"]);
  assert.deepEqual(SNF.semalar!["Hüküm"]!.enum!["sonuç"], ["kabul", "ret", "şartlı-kabul"]);
  assert.equal(wordFor("Hüküm", "type", "en"), "Verdict");
});

test("rafın içinde yazılmış hüküm iki dilde bulgusuz doğrulanır ve aynı ağaca çıkar", () => {
  assert.deepEqual(findings(TURKISH), []);
  assert.deepEqual(findings(ENGLISH), []);
  const shape = (source: string): unknown => {
    const node = ayristir(belirtecle(source)).bildirimler[0]!.cocuklar[0]!;
    return [node.ad, [...node.parametreler, ...node.ozellikler].map((p) => [p.ad, p.ad === "sonuç" ? p.deger.metin : p.deger.tur])];
  };
  assert.deepEqual(shape(ENGLISH), shape(TURKISH));
});

test("kapalı kümenin dışındaki sonuç ve eksik gerekçe bulgu doğurur; her üç sonuç değeri kabul edilir", () => {
  assert.ok(findings(TURKISH.replace("sonuç: şartlı-kabul", "sonuç: belki")).includes("geçersiz-enum"));
  assert.ok(findings(ENGLISH.replace("result: conditional", "result: maybe")).includes("geçersiz-enum"));
  const withoutReason = TURKISH.replace(/\n {4}gerekçe: "[^"]*",/u, "\n   ");
  assert.notEqual(withoutReason, TURKISH);
  assert.ok(findings(withoutReason).includes("eksik-alan"), "gerekçesiz hüküm eksik alan bulgusu doğurmalı");
  for (const value of ["kabul", "ret", "şartlı-kabul"]) assert.deepEqual(findings(TURKISH.replace("şartlı-kabul", value)), [], value);
  for (const value of ["accepted", "rejected", "conditional"]) assert.deepEqual(findings(ENGLISH.replace("conditional", value)), [], value);
});

test("hüküm bir kapsayıcı değildir ve yasa kararının yerine geçmez", () => {
  const withChild = TURKISH.replace("referans: [ ADM-GIRIS-01 ] )", "referans: [ ADM-GIRIS-01 ] ) { Karar( kod: KRR-X, ne: \"x\", karar: \"x\", gerekçe: \"x\", durum: kilitli ) }");
  assert.ok(findings(withChild).includes("izinsiz-sarma"), "hükmün içine düğüm sarılamamalı");
});
