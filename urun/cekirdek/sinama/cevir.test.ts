// cevir.test.ts — çeviri katmanı (3 sözlük) sınamaları

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { adJetonlariniCoz, cevir, etkinCiktiDili, sozlukDuzYazisi } from "../src/cevir.ts";
import { nameAsInFile } from "../src/message-names.ts";
import { REQUIRED_EDGE_TEXTS_EN, requiredEdgeFinding } from "../src/tani-metinleri.ts";
import { foreignWords } from "../src/mixed-language.ts";

test("① i18n: Ekran → Screen (keyword TR→EN)", () => {
  assert.equal(cevir("Ekran").i18n?.diller.en, "Screen");
});

test("① i18n ters: Screen → Ekran (EN→kanonik TR)", () => {
  assert.equal(cevir("Screen").i18n?.kanonik, "Ekran");
});

test("② stack: kapsayıcı → Container / <div> / ZStack (kanondan — TIP-3)", () => {
  const c = cevir("kapsayıcı");
  assert.equal(c.stack?.hedefler.flutter, "Container");
  assert.equal(c.stack?.hedefler.react, "<div>");
});

test("② stack kanon genişliği: mantik ve matematik bölümleri de çevrilir (ikizde yoktu)", () => {
  assert.ok(cevir("süz").stack, "mantik.süz kanondan çevrilmeli");
  assert.ok(cevir("koşul").stack, "mantik.koşul kanondan çevrilmeli");
});

test("② stack arkayüz: uç → FastAPI/Express", () => {
  const c = cevir("uç");
  assert.ok(c.stack?.hedefler.python?.includes("app"));
});

test("③ terim: hover ↔ üzerine gelme (TR↔EN)", () => {
  const c = cevir("hover");
  assert.ok(c.terim);
  assert.match(c.terim!.en, /hover/i);
});

test("çok-katman: Metin hem i18n (keyword) hem stack (kod)", () => {
  const c = cevir("Metin");
  assert.equal(c.i18n?.diller.en, "Text");        // keyword: Metin→Text
  assert.equal(c.stack?.hedefler.flutter, "Text"); // stack: metin→Text
});

test("bilinmeyen kelime → bulundu:false", () => {
  assert.equal(cevir("xyzzy123").bulundu, false);
});

test("katalog dışı dokuz zorunluKenar tanısının İngilizce yüzü dosyadaki adları anar (KOD-INGILIZCE-YUZ)", () => {
  const kanon = JSON.parse(readFileSync(
    fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)), "utf8",
  )) as {
    zorunluKenarlar: Record<string, Array<{ grup: string[]; tanı: string }>>;
  };
  const kimlikler = new Set<string>();
  for (const [tip, kurallar] of Object.entries(kanon.zorunluKenarlar)) {
    for (const kural of kurallar) {
      kimlikler.add(kural.tanı);
      const metin = requiredEdgeFinding(kural.tanı, "uyarı", { ad: tip, kimlik: "KOD-ORNEK", grup: kural.grup, kanonCumlesi: "eksik", oneri: "ekle" }, { satir: 1, sutun: 1 }).dilMetinleri!.en;
      // Türkçe dosyada tanı Türkçe adı anar; aynı cümle İngilizce dosyaya bağlanınca hiç Türkçe sözcük kalmaz (IKD-DIL-A05).
      // In a Turkish file the names are Turkish; attached to an English file no Turkish word is left.
      assert.ok(Object.hasOwn(REQUIRED_EDGE_TEXTS_EN, kural.tanı), `${kural.tanı}: kendi İngilizce cümlesi yok / no English sentence of its own`);
      assert.ok(metin.mesaj.startsWith(`${tip} "KOD-ORNEK"`), `${kural.tanı}: mesaj tipi dosyadaki adıyla anmıyor: ${metin.mesaj}`);
      assert.ok(kural.grup.some((ad) => metin.oneri!.includes(ad)), `${kural.tanı}: öneri hiçbir alanı anmıyor: ${metin.oneri}`);
      assert.deepEqual(foreignWords(nameAsInFile(`${metin.mesaj}\n${metin.oneri}`, "en", "en"), "en"), [], `${kural.tanı}: Türkçe sözcük kaldı`);
      assert.doesNotMatch(metin.mesaj, /required .* group|The leaf/u);
    }
  }
  // Kümenin büyüklüğü burada dondurulmaz (HST-MTR-A12): sınıflamadan türeyen tanı
  // kümesinin tek kaydı çekirdekteki TANI_KUMESI_SAYIMI'dır. Bu nöbet yalnız
  // ölçtüğü kümenin boş kalmadığını doğrular.
  assert.ok(kimlikler.size > 0, "zorunluKenarlar kümesi boş kaldı; çeviri nöbeti hiçbir kimliği ölçmüyor demektir");
});

// ── ④ SARMAL'IN KENDİ KAVRAMLARI (V1B-KAVRAM-A01) ───────────────────────────
//   Ölçüm 2026-08-22'de şunu gösterdi: `koni` dört belgede geçiyordu ve hiçbir
//   yerde tanımlı değildi; `kavuşum` motorca zorlanıyordu fakat kavram aracı
//   onu hiç bulamıyordu ve "kanonda böyle bir kavram yaşamıyor" diyordu, oysa
//   kavram kanonda yaşıyordu. Sorgu yüzeyi ile kanonun ayrışması, aracın
//   kullanıcıya yanlış bilgi vermesi demektir; bu nöbetler o ayrışmayı kapatır.

test("④ Sarmal'ın kendi kavramları sorgulanabilir ve kanonik dayanağını taşır", () => {
  for (const kavram of ["koni", "kavuşum"]) {
    const c = cevir(kavram);
    assert.equal(c.bulundu, true, `'${kavram}' sorgusu boş döndü — kavram aracı kanonda yaşayan bir kavramı bulamıyor`);
    assert.ok(c.sarmal, `'${kavram}' Sarmal kavramı olarak çözülmedi`);
    assert.equal(c.sarmal!.kavram, kavram);
    assert.ok(c.sarmal!.tanim.length > 120, `'${kavram}' tanımı bir cümlelik etiketten ibaret — kavram öğretilmiyor`);
    assert.ok(c.sarmal!.dayanak.length > 20,
      `'${kavram}' kanonik dayanağını söylemiyor; dayanaksız tanım, kaynağından koparılmış ikizdir (YUZ-1.2)`);
  }
});

test("④ İngilizce karşılık da aynı kavrama çözülür", () => {
  assert.equal(cevir("cone").sarmal?.kavram, "koni");
  for (const word of ["meeting point", "convergence"]) assert.equal(cevir(word).sarmal?.kavram, "kavuşum");
});

test("④ dördüncü sözlük ötekileri gölgelemez: tasarım kavramı hâlâ stack'e çözülür", () => {
  const c = cevir("kapsayıcı");
  assert.ok(c.stack, "tasarım sözlüğü kapandı — dördüncü katman ötekilerin önüne geçmiş olabilir");
  assert.equal(c.sarmal, undefined, "tasarım kavramı yanlışlıkla Sarmal kavramı sayılmış");
});

// ── iki dil (IKD-DIL-A05) / two languages ─────────────────────────────────────

test("dictionary prose: the token follows the file, in both sentences", () => {
  const text = "⟦A:Adım⟧ has ⟦durum=revize⟧, ⟦kişiler=hitap⟧ and `⟦çağır⟧`; ⟦Katman|s⟧.";
  assert.equal(adJetonlariniCoz(text, "en", "tr"), "An Adım has revize, hitap and `çağır`; Katman nodes.");
  assert.equal(adJetonlariniCoz(text, "en", "en"), "A Step has superseded, displayName and `call`; Layers.");
  assert.equal(adJetonlariniCoz(text, "en", "kaynak"), adJetonlariniCoz(text, "en", "tr"));
  assert.equal(sozlukDuzYazisi("widgetNe", "Adım", "Katmanın `bağımlı:` kenarı", "tr", "en"), "Layer'ın `dependsOn:` kenarı");
  assert.equal(sozlukDuzYazisi("widgetNe", "Adım", "Katmanın `bağımlı:` kenarı", "tr", "tr"), "Katmanın `bağımlı:` kenarı");
});

test("reader: the order of the sources, with an environment of our own", () => {
  const vscode = (userLocale: string): string => JSON.stringify({ userLocale });
  assert.equal(etkinCiktiDili({}), "tr");
  assert.equal(etkinCiktiDili({ VSCODE_NLS_CONFIG: vscode("en") }), "en");
  assert.equal(etkinCiktiDili({ VSCODE_NLS_CONFIG: vscode("tr") }), "tr");
  assert.equal(etkinCiktiDili({ SARMAL_DIL: "tr", VSCODE_NLS_CONFIG: vscode("en") }), "tr");
  for (const SARMAL_DIL of ["auto", "", undefined]) assert.equal(etkinCiktiDili({ SARMAL_DIL, VSCODE_NLS_CONFIG: vscode("en") }), "en", `SARMAL_DIL=${SARMAL_DIL} means continue`);
});

test("tasarım sözlüğünün kod örnekleri dil taşımaz / the code examples of the concept dictionary have no Turkish word", async () => {
  const { kavramVerisiYukle } = await import("../src/sef.ts");
  const { foreignWords } = await import("../src/mixed-language.ts");
  const words = (o: unknown): string[] => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.entries(o).flatMap(([k, x]) => (k.startsWith("_") ? [] : words(x))) : []);
  const examples = words(kavramVerisiYukle()!.kanon);
  assert.ok(examples.length > 500);
  assert.deepEqual(examples.filter((e) => foreignWords(e, "en", ["not"]).length > 0 || /\b(?:liste|topla|toplam|oran|uzunluk|konumlu|paket)\b/u.test(e)), []);
});
