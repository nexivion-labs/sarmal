// ogretim-ceviri.test.ts — CDL-A06 öğretim yüzeyi çeviri ve tek-kaynak nöbeti.
//
// Öğretim metni okuyanın dilindeki sözcükleri öğretir (IKD-DIL-A07 · iki dil hükmü 2026-12-26):
// İngilizce yüzde hiçbir Türkçe dil sözcüğü kalmaz ve örnek kod İngilizcedir. İki yüz aynı üretici
// iskeletinden doğar; ayrı bir İngilizce kart ya da AGENTS şablonu bu sözleşmeyi bozar. Eski ilke
// ("dosya her dilde Türkçedir, İngilizce yüz Türkçe adı anar") bu hükümle kalkmıştır.
// The teaching text teaches the words of the reader's language: the English face keeps no Turkish word
// of the language and its example code is English. Both faces come from the same producer.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { dilBaglami } from "../src/dil-baglami.ts";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { MCP_ARAC_ADI } from "../src/mcp-metinleri.ts";
import { foreignWords } from "../src/mixed-language.ts";
import type { Dugum } from "../src/sozdizim.ts";
import { dosyaMuhruOgretisi, dogusAnlatisi, minimalExample, ogretKarti } from "../src/ogret.ts";
import { siniflamaYukle, type Siniflama } from "../src/siniflama.ts";

const CEKIRDEK = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(CEKIRDEK, "src");
const SARMAL = join(SRC, "sarmal.ts");
const DOGUS = join(SRC, "dogus.ts");
const KAYIT_YOL = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const SOZLUK_YOL = fileURLToPath(new URL("../../../oz/ceviri/dil-sozlugu.json", import.meta.url));
const SNF = siniflamaYukle(KAYIT_YOL);

// BKM-DNT-A16: kart üç doğuş bölümü kazandı (🌍 hedef · 🪜 kademeli onay · 💬 diyalog
// disiplini). İskelet nöbeti onları da sayar; iki dil aynı bölümleri taşımak zorundadır.
const kartIskeleti = (metin: string): string[] => metin.split("\n")
  .map((satir) => satir.match(/^(🚪|🌍|🪜|💬|①|②|③|④|⚖️|⑤|🚦|🤖)/u)?.[1])
  .filter((x): x is string => x !== undefined);

const markdownBaslikDuzeyleri = (metin: string): number[] => metin.split("\n")
  .map((satir) => satir.match(/^(#{1,6})\s/u)?.[1].length)
  .filter((x): x is number => x !== undefined);

const ikinciSeviyeBasliklar = (metin: string): string[] => metin.split("\n")
  .filter((satir) => /^##\s/u.test(satir));

const sarOrnegi = (metin: string): string => {
  const eslesme = metin.match(/```sar\n([\s\S]*?)\n```/u);
  assert.ok(eslesme, "dil bağlamında ortak sar örneği bulunmalı");
  return eslesme[1];
};

test("CDL-A06: karşılama kartı ve dil bağlamı iki düzyazı hanesini seçer", () => {
  const kartTr = ogretKarti(SNF, "tr");
  const kartEn = ogretKarti(SNF, "en");
  assert.match(kartTr, /^🚪 SARMAL KARŞILAMA KARTI/u);
  assert.match(kartEn, /^🚪 WELCOME — this card/u);
  assert.match(kartEn, /🌀 Phase — .*stands for TIME/u, "tip adı ve açıklaması İngilizce olmalı");
  assert.match(kartEn, /Step → task\|acceptance\|produces/u, "zorunlu kenar adları İngilizce olmalı");
  assert.match(kartEn, /\(diagnostic: step-without-context\)/u, "tanı kimliği İngilizce yüzüyle anılmalı");

  const baglamTr = dilBaglami("2026-08-02", "tr");
  const baglamEn = dilBaglami("2026-08-02", "en");
  assert.match(baglamTr, /^# Sarmal Dil Bağlamı/u);
  assert.match(baglamEn, /^# Sarmal Language Context/u);
  assert.match(baglamEn, /\*\*Phase\*\* — a season, like a year ring/u, "tip kanonu İngilizce adla derlenmeli");
  assert.match(baglamEn, /\*\*dependsOn\*\* \(A->B\) — A depends on B/u, "kenar kanonu İngilizce adla derlenmeli");
  assert.match(baglamEn, /\*\*season\*\* \(Block -> Phase\)/u, "kenarın yönündeki tip adları da İngilizce olmalı");
  assert.match(baglamEn, /The field `footprint:`.*The `footprint:` field/u, "şema kuralı alanı İngilizce adla anmalı");
  assert.match(baglamEn, /📞=`call`/u, "emoji çizelgesindeki anahtar sözcük de İngilizce olmalı");
});

/** Metne bilerek giren Türkçe: MCP araç adları, Sarmal kurulumunun kendi yolları ve kavram kanonunun kimlikleri. / Content that belongs there. */
const ALLOWED = [
  ...Object.values(MCP_ARAC_ADI), "niyet-diyalogu",
  "oz/siniflama/kayit.json", "oz/kayit/asistan_kontrolcu.sar",
  "ogreti/bilgi/tasarim_sozlugu/kayit.json", "ogreti/bilgi/tasarim_sozlugu/baglam-haritasi.json",
  "onyuz.bilesen.menü", "arkayuz", "menü-ailesi",
];

test("IKD-DIL-A07: İngilizce öğretim metinlerinde hiçbir Türkçe dil sözcüğü kalmaz / the English texts keep no Turkish word", () => {
  const faces: Record<string, string> = {
    "ogretKarti": ogretKarti(SNF, "en"),
    "dogusAnlatisi": dogusAnlatisi("en"),
    "dosyaMuhruOgretisi": dosyaMuhruOgretisi("en").join("\n"),
    "dilBaglami": dilBaglami("2026-12-26", "en"),
  };
  for (const [name, text] of Object.entries(faces)) assert.deepEqual(foreignWords(text, "en", ALLOWED), [], name);
  // Ölçer kör değildir. / The meter is not blind.
  assert.deepEqual(foreignWords(faces["dilBaglami"].replace("`dependsOn:` is required", "`durum: geliştirmede` is required"), "en", ALLOWED), ["durum", "geliştirmede"]);
});

test("IKD-DIL-A07: eşit yazım bir kez söylenir / the equal spelling is said once", () => {
  for (const text of [ogretKarti(SNF, "en"), dilBaglami("2026-12-26", "en")]) {
    assert.equal(text.match(/two equal spellings, English and Turkish/gu)?.length, 1);
    assert.equal(text.match(/file keeps (?:its own language|the language it is written in)/gu)?.length, 1);
  }
});

/** Ağacın iskeleti: tip, alan adları ve kapalı değerler; cümle ve kod dışarıda kalır. / The shape of a tree: types, field names and closed values. */
function shape(source: string): unknown[] {
  const node = (d: Dugum): unknown => [d.ad, d.belge !== undefined,
    [...d.parametreler, ...d.ozellikler].map((p) => [p.ad, p.deger.tur, p.ad === "durum" || p.ad === "departman" || p.ad === "rejim" ? p.deger.metin : p.deger.ogeler?.length]),
    d.cocuklar.map(node)];
  return ayristir(belirtecle(source)).bildirimler.map(node);
}

test("IKD-DIL-A07: örnek kod okuyanın dilindedir ve iki dilde aynı ağacı kurar / the example code is in the reader's language and builds the same tree", () => {
  for (const dil of ["tr", "en"] as const) {
    const kart = ogretKarti(SNF, dil);
    for (const file of minimalExample(dil)) {
      assert.ok(kart.includes(`─── ${file.path} ───\n${file.content}`), `${dil}: kart ${file.path} örneğini birebir taşımalı`);
      assert.equal(ayristir(belirtecle(file.content)).language, dil, `${file.path} örneği ${dil} yazılmalı`);
    }
    assert.equal(ayristir(belirtecle(sarOrnegi(dilBaglami("2026-08-02", dil)))).language, dil);
  }
  minimalExample("tr").forEach((file, i) => assert.deepEqual(shape(minimalExample("en")[i].content), shape(file.content), file.path));
  assert.deepEqual(shape(sarOrnegi(dilBaglami("x", "en"))), shape(sarOrnegi(dilBaglami("x", "tr"))));
  // İngilizce örnekte Türkçe hiçbir şey kalmaz: yorum ve cümle de İngilizcedir. / Comments and sentences are English too.
  for (const text of [...minimalExample("en").map((f) => f.content), sarOrnegi(dilBaglami("x", "en"))]) assert.deepEqual(foreignWords(text, "en"), []);
});

test("CDL-A06: iki dil aynı bölüm iskeletini taşır; başlık silme mutasyonu yakalanır", () => {
  const kartTr = ogretKarti(SNF, "tr");
  const kartEn = ogretKarti(SNF, "en");
  const kartBeklenen = ["🚪", "🌍", "🪜", "💬", "①", "②", "③", "④", "⚖️", "⑤", "🚦", "🤖"];
  assert.deepEqual(kartIskeleti(kartTr), kartBeklenen);
  assert.deepEqual(kartIskeleti(kartEn), kartBeklenen);

  const baglamTr = dilBaglami("2026-08-02", "tr");
  const baglamEn = dilBaglami("2026-08-02", "en");
  assert.deepEqual(markdownBaslikDuzeyleri(baglamEn), markdownBaslikDuzeyleri(baglamTr));
  // KPS-MHR-A01 (2026-09-11): OGR-3 gereği dosya mühürleri ajan bağlamına kendi
  // bölümüyle işlendi; iki yüz de on üç ana bölüm taşır.
  assert.equal(ikinciSeviyeBasliklar(baglamTr).length, 13, "Türkçe yüzde 13 ana bölüm olmalı");
  assert.equal(ikinciSeviyeBasliklar(baglamEn).length, 13, "İngilizce yüzde 13 ana bölüm olmalı");

  const kartMutasyonu = kartEn.split("\n").filter((satir) => !satir.startsWith("③ ")).join("\n");
  assert.notDeepEqual(kartIskeleti(kartMutasyonu), kartIskeleti(kartTr),
    "tek kart bölümü silinince iskelet nöbeti kırmızı olmalı");
  const baglamMutasyonu = baglamEn.replace(/^## The edges.*\n/mu, "");
  assert.notDeepEqual(markdownBaslikDuzeyleri(baglamMutasyonu), markdownBaslikDuzeyleri(baglamTr),
    "tek AGENTS bölümü silinince başlık nöbeti kırmızı olmalı");
});

test("CDL-A06: İngilizce kart kanon mutasyonunu aynı üretici üzerinden kendiliğinden taşır", () => {
  const tanı = "sahte-tanı-cdl-a06";
  const snf2: Siniflama = {
    ...SNF,
    zorunluKenarlar: {
      ...(SNF.zorunluKenarlar ?? {}),
      SahteTip: [{ grup: ["sahteKenar"], tanı, mesaj: "m", öneri: "o" }],
    },
  };
  const tabanEn = ogretKarti(SNF, "en");
  const mutasyonEn = ogretKarti(snf2, "en");
  assert.ok(!tabanEn.includes(tanı), "taban kart sahte kanon girdisini taşımamalı");
  assert.match(mutasyonEn, new RegExp(`SahteTip → sahteKenar \\(diagnostic: ${tanı}\\)`),
    "kanona eklenen kural ayrı İngilizce kart bakımı olmadan görünmeli");
});

test("CDL-A06: aile/ağaç/karne kanon düzyazısı eksiksizdir; boş-hane mutasyonu yakalanır", () => {
  const kanon = JSON.parse(readFileSync(KAYIT_YOL, "utf8")) as {
    aileler: Record<string, string>;
    agacMetaforu: Record<string, string>;
    karneSkalasi: { dereceler: Record<string, string>; bilesenler: Record<string, string> };
  };
  type Hane = Record<string, { en?: string }>;
  type Sozluk = { aileAdi: Hane; aileNe: Hane; agacOrgani: Hane; agacMetaforuNe: Hane;
    karneDerece: Hane; karneBilesen: Hane };
  const sozluk = JSON.parse(readFileSync(SOZLUK_YOL, "utf8")) as Sozluk;
  const eksikler = (s: Sozluk): string[] => {
    const sonuc: string[] = [];
    const bak = (bolum: keyof Sozluk, anahtarlar: readonly string[]): void => {
      for (const anahtar of anahtarlar) {
        if (!s[bolum][anahtar]?.en?.trim()) sonuc.push(`${bolum}.${anahtar}.en`);
      }
    };
    bak("aileAdi", Object.keys(kanon.aileler));
    bak("aileNe", Object.keys(kanon.aileler));
    bak("agacOrgani", Object.keys(kanon.agacMetaforu));
    bak("agacMetaforuNe", Object.keys(kanon.agacMetaforu));
    bak("karneDerece", Object.keys(kanon.karneSkalasi.dereceler));
    bak("karneBilesen", Object.keys(kanon.karneSkalasi.bilesenler));
    return sonuc;
  };
  assert.deepEqual(eksikler(sozluk), []);
  const mutasyon = structuredClone(sozluk);
  mutasyon.agacMetaforuNe["kök"].en = "";
  assert.ok(eksikler(mutasyon).includes("agacMetaforuNe.kök.en"),
    "tek İngilizce hane boşalınca nöbet tam yolu göstermeli");
});

test("CDL-A06: elle yazılmış ikinci kart/bağlam üretici dosyası yoktur", () => {
  const dosyalar = readdirSync(SRC).filter((ad) => ad.endsWith(".ts"));
  const kartKaynaklari = dosyalar.filter((ad) => {
    const metin = readFileSync(join(SRC, ad), "utf8");
    return metin.includes("SARMAL KARŞILAMA KARTI") || metin.includes("🚪 WELCOME — this card");
  });
  const baglamKaynaklari = dosyalar.filter((ad) => {
    const metin = readFileSync(join(SRC, ad), "utf8");
    return metin.includes("# Sarmal Dil Bağlamı") || metin.includes("# Sarmal Language Context");
  });
  assert.deepEqual(kartKaynaklari, ["ogret.ts"], "karşılama kartının tek üretici dosyası olmalı");
  assert.deepEqual(baglamKaynaklari, ["dil-baglami.ts"], "dil bağlamının tek üretici dosyası olmalı");
  assert.equal(kartKaynaklari.filter((ad) => ad !== "ogret.ts").length, 0,
    "elle yazılmış ikinci kart dosyası sayısı sıfır olmalı");
});

test("CDL-A06: SARMAL_DIL CLI kartına ve doğuş AGENTS.md üretimine uçtan uca akar", () => {
  const kart = (dil: "tr" | "en"): string => execFileSync(process.execPath, [SARMAL, "ogret"], {
    cwd: CEKIRDEK,
    env: { ...process.env, SARMAL_DIL: dil },
    encoding: "utf8",
  });
  assert.match(kart("tr"), /^🚪 SARMAL KARŞILAMA KARTI/u);
  assert.match(kart("en"), /^🚪 WELCOME — this card/u);

  // IKD-DIL-A06: yönergenin dili artık doğan projenin dilidir ve onu okuyanın dili seçer.
  // The instructions follow the language of the new project, which the reader's language selects.
  const kod = `import { birthLanguage, dogusManifesti } from ${JSON.stringify(pathToFileURL(DOGUS).href)};` +
    `process.stdout.write(dogusManifesti("deneme", "2026-08-02", "proje", undefined, birthLanguage(".")).find((d) => d.yol === "AGENTS.md").icerik);`;
  const baglam = (dil: "tr" | "en"): string => execFileSync(
    process.execPath,
    ["--input-type=module", "--eval", kod],
    { cwd: CEKIRDEK, env: { ...process.env, SARMAL_DIL: dil }, encoding: "utf8" },
  );
  assert.match(baglam("tr"), /^# Sarmal Dil Bağlamı/u);
  assert.match(baglam("en"), /^# Sarmal Language Context/u);
});
