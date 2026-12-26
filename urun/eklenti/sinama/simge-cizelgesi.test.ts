// ═══════════════════════════════════════════════════════════════════════════
// simge-cizelgesi.test.ts — Kapsam eşitliği NÖBETİ (VIT-KIMLIK-A03)
//
//   Amaç:   Ölçülmüş ders — iki simge çizelgesi (emoji ↔ grafik) birbirinden
//           ayrıştı ve bunu hiçbir kapı yakalamadı; Founder gözle buldu.
//           Bu nöbet, SVG rafı ile kanonun emoji çizelgesinin AYNI altı eksen
//           tipini kapsadığını ÖLÇER: raf eksik ya da fazla tip taşırsa süit
//           kırmızıya döner. Ayrıca .sar dosya ikonu ilanının (Founder hükmü
//           2026-08-03) package.json'da yaşadığını ve ikon dosyalarının diskte
//           var olduğunu aynı nöbete bağlar.
//   Kapsam: raf ↔ eksen eşitliği · emoji kanon-okuması · YUZ-4.1 (kaynağa renk
//           gömülmez) · üretilmiş varyantların varlığı · dosya ikonu ilanı ·
//           üreticinin (arac/simge-uret.mjs) geçici kopyaya karşı gerçek koşusu ·
//           satır sonu notlarının aile simgesi ve nabız evreleri (VIT-KIMLIK-A07 ·
//           Founder sade hâli, 2026-09-13).
// ═══════════════════════════════════════════════════════════════════════════
// Yüzey dili kapısını bu dosya kendi kurar: `npm test` ön-yüklemesi olmadan tek
// başına koşturulduğunda sahte kırmızı vermesin (ön-yükleme ile aynı bağ, ESM
// önbelleği yüzünden iki kez koşmaz).
import "./dil-kur.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as beklet } from "node:timers/promises";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import type { Program } from "../../cekirdek/src/sozdizim.ts";
import { ADIM_YASAM_DURUMLARI } from "../../cekirdek/src/durum.ts";
import {
  ARAYUZ_ISARETI, aileyeCevir, satirSvgGovdesi, govdeBellegiBosalt,
  EKSEN_TIPLERI, eksenSvgKaynagi, eksenSvgVaryanti, tipSimgesi,
  DOSYA_IKON_KAYNAGI, DOSYA_IKONU, SIMGE_RAFI,
  PANEL_GORUNUSLERI, panelSvgKaynagi, KAPSAYICI_SIMGE, BOLUM_SIMGE_KAYNAKLARI, SEKME_SIMGE_KAYNAKLARI, KISITLI_KARSILAMA_GORUNUSU, KISITLI_KARSILAMA_SIMGESI,
  SATIR_SIMGELERI, ANLAM_RENKLERI, satirSvgKaynagi, satirSvgVaryanti,
  ADIM_EVRESI, eksenDekorKararlari, eksenDekorKaydi,
  SATIR_SONU_NOTLARI, SONUK_ANLAM, satirSonuVaryanti, satirSonuSecenekleri, type SatirSonuNotu,
} from "../src/simge-cizelgesi.ts";
import type { KapsayiciEvre } from "../../cekirdek/src/durum.ts";
import { YOL_METINLERI } from "../src/yuzey-metinleri.ts";   // VIT-KIMLIK-A07: iki kartın BASTIĞI metinler kaynaktan okunur

const KOK = fileURLToPath(new URL("..", import.meta.url));
const oku = (goreli: string): string => readFileSync(join(KOK, goreli), "utf8");
const kayit = JSON.parse(readFileSync(fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url)), "utf8"));

/** Raftaki eksen SVG'leri: üst seviye *.svg dosyaları; dosya ikonu (sar-dosya)
 *  eksen değildir, panel simgeleri (panel-*) ve satır simgeleri (satir-*)
 *  ayrı hanelerdir, üretilmiş varyant rafı ayrı klasördür (alt dizin taranmaz). */
function rafEksenAdlari(): string[] {
  return readdirSync(join(KOK, SIMGE_RAFI), { withFileTypes: true })
    .filter((g) => g.isFile() && g.name.endsWith(".svg") && g.name !== "sar-dosya.svg"
      && !g.name.startsWith("panel-") && !g.name.startsWith("satir-"))
    .map((g) => g.name.replace(/\.svg$/, ""))
    .sort();
}

/** Raftaki satır SVG'leri: üst seviye satir-*.svg dosyaları (VIT-KIMLIK-A05). */
function rafSatirAdlari(): string[] {
  return readdirSync(join(KOK, SIMGE_RAFI), { withFileTypes: true })
    .filter((g) => g.isFile() && g.name.startsWith("satir-") && g.name.endsWith(".svg"))
    .map((g) => g.name.replace(/^satir-/, "").replace(/\.svg$/, ""))
    .sort();
}

/** Raftaki panel SVG'leri: üst seviye panel-*.svg dosyaları. */
function rafPanelAdlari(): string[] {
  return readdirSync(join(KOK, SIMGE_RAFI), { withFileTypes: true })
    .filter((g) => g.isFile() && g.name.startsWith("panel-") && g.name.endsWith(".svg"))
    .map((g) => g.name)
    .sort();
}

test("simge nöbeti: SVG rafı ile eksen çizelgesi AYNI altı tipi kapsar — eksik de fazla da kırmızı", () => {
  const raf = rafEksenAdlari();
  const beklenen = EKSEN_TIPLERI.map((t) => eksenSvgKaynagi(t).split("/").pop()!.replace(/\.svg$/, "")).sort();
  assert.deepEqual(raf, beklenen,
    `simge nöbeti: raf ${JSON.stringify(raf)}, çizelge ${JSON.stringify(beklenen)} — ` +
    "raf ile çizelge ayrıştı; SVG silmek/eklemek çizelgeyle BİRLİKTE yapılır (VIT-KIMLIK-A03 dersi)");
  assert.equal(raf.length, 6, "eksen ailesi ALTI tiptir (Faz·Blok·Katman·AltKatman·Adım·Meyve)");
});

test("simge nöbeti: altı eksen tipinin her biri kanondan emoji taşır ve simgeler birbirinden ayrıdır", () => {
  const simgeler = EKSEN_TIPLERI.map((t) => tipSimgesi(t));
  for (const [i, t] of EKSEN_TIPLERI.entries())
    assert.notEqual(simgeler[i], "◦",
      `simge nöbeti: ${t} kanon emoji çizelgesinden çözülemedi — emoji çizelgesi eksik tip taşıyor`);
  assert.equal(new Set(simgeler).size, EKSEN_TIPLERI.length,
    "simge nöbeti: iki eksen tipi aynı emojiyi paylaşıyor — kanon hükmü HER TİP AYRI SİMGE taşır");
});

test("simge nöbeti: emoji İKİNCİ KOPYADAN değil kanondan okunur (tip kademesi + Meyve'nin aile kademesi)", () => {
  for (const t of ["Faz", "Blok", "Katman", "AltKatman", "Adım"] as const)
    assert.equal(tipSimgesi(t), kayit.tipSimgeleri[t],
      `simge nöbeti: ${t} çizelgesi kanondan sapmış — ikinci kopya kurulmuş olmalı, kaynak kayit.json'dur`);
  assert.equal(tipSimgesi("Meyve"), kayit.aileSimgeleri.urun,
    "simge nöbeti: Meyve rolü ürün ailesinin kanon simgesini taşır");
});

test("simge nöbeti: raf kaynakları currentColor konturludur — simgeye renk GÖMÜLMEZ (YUZ-4.1)", () => {
  for (const t of EKSEN_TIPLERI) {
    const icerik = oku(eksenSvgKaynagi(t));
    assert.ok(icerik.includes('stroke="currentColor"'),
      `simge nöbeti: ${eksenSvgKaynagi(t)} currentColor konturunu yitirmiş`);
    assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(icerik),
      `simge nöbeti: ${eksenSvgKaynagi(t)} içinde somut renk var — renk yalnız arac/simge-uret.mjs çizelgesinde yaşar`);
  }
  // Dosya ikonu bu kuralın DIŞINDADIR: o üretilen bir varyant değil, Founder'ın
  // kendi çizimi olan marka ikonudur (2026-08-04 hükmü) — gradyanı kimliktir.
});

test("simge nöbeti: üretilmiş evre×tema varyantları diskte yaşar (ağacın iconPath'i boşa bakmaz)", () => {
  const evreler: KapsayiciEvre[] = ["bitti", "sürüyor", "bekliyor"];
  for (const t of EKSEN_TIPLERI)
    for (const e of evreler)
      for (const tema of ["acik", "koyu"] as const) {
        const yol = eksenSvgVaryanti(t, e, tema);
        assert.ok(existsSync(join(KOK, yol)),
          `simge nöbeti: ${yol} diskte yok — "npm run build" (arac/simge-uret.mjs) üretir`);
      }
});

test("simge nöbeti: .sar dosya ikonu MARKA ikonudur ve ilanı package.json'da yaşar (Founder hükmü 2026-08-04)", () => {
  const paket = JSON.parse(oku("package.json"));
  const dil = (paket.contributes?.languages as Array<{ id: string; icon?: { light?: string; dark?: string } }> | undefined)
    ?.find((d) => d.id === "sarmal");
  assert.ok(dil?.icon?.light && dil?.icon?.dark,
    "simge nöbeti: contributes.languages[sarmal].icon {light,dark} ilanı yok — .sar dosyaları ikonsuz kalır");
  assert.equal(dil.icon.light, `./${DOSYA_IKONU.acik}`,
    "simge nöbeti: açık tema dosya ikonu çizelgeden (simge-cizelgesi.DOSYA_IKONU) sapmış");
  assert.equal(dil.icon.dark, `./${DOSYA_IKONU.koyu}`,
    "simge nöbeti: koyu tema dosya ikonu çizelgeden sapmış");
  assert.equal(DOSYA_IKONU.acik, DOSYA_IKON_KAYNAGI,
    "simge nöbeti: dosya ikonu marka kaynağının kendisidir — türetilmiş kopyaya sapmış");
  assert.ok(existsSync(join(KOK, DOSYA_IKON_KAYNAGI)), `simge nöbeti: ${DOSYA_IKON_KAYNAGI} diskte yok`);
  const marka = oku(DOSYA_IKON_KAYNAGI);
  assert.ok(marka.includes("linearGradient"),
    "simge nöbeti: marka ikonu gradyanını kaybetmiş — Founder'ın çizimi birebir korunur");
});

// ── PANEL HANESİ NÖBETLERİ (VIT halka 1 · Founder 2026-08-04: geometrik aile) ──

test("panel nöbeti: raf ile panel çizelgesi AYNI görünüşleri kapsar — eksik de fazla da kırmızı", () => {
  const raf = rafPanelAdlari();
  // Founder 2026-10-21 (dördüncü hüküm): kapta tek görünüm vardır (sarmalPanel) ve beş görünüş ilanı
  // (panel + dört yuva) panel ailesidir. Ek olarak kabın etkinlik çubuğu simgesi (panel-sarmal.svg) ile
  // bölüm komutlarının kaynak çizimleri raftadır; `panel-` önekli olanlar (Graf ve Makinist) rafın aynı
  // klasöründe yaşar, `bolum/` altındakiler (Ray, Tren) alt klasörde.
  const bolumKaynaklari = Object.values(BOLUM_SIMGE_KAYNAKLARI).filter((y) => !y.includes("/bolum/")).map((y) => y.split("/").pop()!);
  const beklenen = [...PANEL_GORUNUSLERI.map((g) => panelSvgKaynagi(g).split("/").pop()!), KAPSAYICI_SIMGE.split("/").pop()!, ...bolumKaynaklari].sort();
  assert.deepEqual(raf, beklenen,
    `panel nöbeti: raf ${JSON.stringify(raf)}, çizelge ${JSON.stringify(beklenen)} — ` +
    "panel SVG'si silmek/eklemek çizelgeyle BİRLİKTE yapılır (VIT-KIMLIK-A03 dersi paneller için de geçerlidir)");
  // Sayı bilerek güncellenmiştir (VIT-GRAF-A16 altıya, VIT-K78-A10 on bire, Founder 2026-10-21 dokuza, dördüncü hüküm
  // sekize indirdi); nöbetin değeri sayının kendisinde değil, güncellemenin sessiz olamamasındadır.
  assert.equal(raf.length, 8,
    "panel rafı SEKİZ simgedir (kabın tek görünümü · dört bölüm yuvası · kabın Sarmal simgesi · Mini Graf ve Makinist kaynakları)");
});

test("Tren simgesi: lokomotif ile yapay zekâ ajanını birleştirir ve etkinlik çubuğu dışındaki her Tren simgesi bu dosyadır", () => {
  const ajan = oku(`${SIMGE_RAFI}/bolum/tren-ajan.svg`);
  assert.equal(BOLUM_SIMGE_KAYNAKLARI.tren, `${SIMGE_RAFI}/bolum/tren-ajan.svg`);
  assert.equal(SEKME_SIMGE_KAYNAKLARI.tren, BOLUM_SIMGE_KAYNAKLARI.tren, "sekme şeridinin Tren simgesi başlık komutunun simgesinden ayrışmış");
  for (const nitelik of ['viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"', 'stroke-width="1.7"', 'stroke-linecap="round"'])
    assert.ok(ajan.includes(nitelik), `tren-ajan.svg çizim dilinden ayrılıyor: ${nitelik} yok`);
  assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(ajan), "tren-ajan.svg'ye ham renk gömülmüş");
  // Çizim üç parçayı birlikte taşır: iki nokta göz (ajan yüzü), anten ve kıvılcım, iki ray ayağı.
  assert.equal((ajan.match(/<circle /g) ?? []).length, 2, "iki nokta göz yok");
  assert.ok(/<path d="M12 1 L[^"]*Z" fill="currentColor"/.test(ajan), "dört kollu kıvılcım yok");
  assert.ok(/<path d="M12 5\.8 V8\.6"\/>/.test(ajan), "kısa anten yok");
  assert.ok(ajan.includes("M8.6 18.4 L6.8 21.8") && ajan.includes("M15.4 18.4 L17.2 21.8"), "iki ray ayağı yok");
  // Eski Tren görünüm simgesi rafta kalmamıştır.
  assert.ok(!existsSync(join(KOK, SIMGE_RAFI, "panel-tren.svg")), "panel-tren.svg hâlâ rafta: ikinci bir Tren simgesi doğar");
});

test("panel nöbeti: panel simgelerinin içeriği birbirinden FARKLIDIR — aynı simge iki panele gidemez", () => {
  // Founder 2026-07-28 canlı bulgusu: iki panel aynı simgeyi taşıyordu ve
  // bakışta ayrılmıyordu. Yol karşılaştırması yetmez — içerik karşılaştırılır,
  // çünkü iki AYRI dosya aynı çizimi taşırsa kusur ad değiştirip geri gelir.
  const icerikler = PANEL_GORUNUSLERI.map((g) => oku(panelSvgKaynagi(g)));
  for (let i = 0; i < icerikler.length; i++)
    for (let j = i + 1; j < icerikler.length; j++)
      assert.notEqual(icerikler[i], icerikler[j],
        `panel nöbeti: ${panelSvgKaynagi(PANEL_GORUNUSLERI[i])} ile ` +
        `${panelSvgKaynagi(PANEL_GORUNUSLERI[j])} AYNI çizimi taşıyor — ` +
        "iki panel bakışta ayrılmaz (Founder 2026-07-28 bulgusu geri gelemez)");
});

test("panel nöbeti: panel kaynakları geometrik ailenin çizim dilini izler ve renk GÖMÜLMEZ (YUZ-4.1)", () => {
  for (const g of PANEL_GORUNUSLERI) {
    const yol = panelSvgKaynagi(g);
    const icerik = oku(yol);
    for (const nitelik of ['viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"', 'stroke-width="1.7"'])
      assert.ok(icerik.includes(nitelik),
        `panel nöbeti: ${yol} çizim dilinden ayrılıyor — ${nitelik} yok`);
    assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(icerik),
      `panel nöbeti: ${yol} içinde somut renk var — panel simgesi temadan boyanır, renk gömülmez`);
  }
});

test("panel nöbeti: package.json görünüş ilanları çizelgeyle BİREBİRDİR (kapsayıcı dahil)", () => {
  const paket = JSON.parse(oku("package.json"));
  const gorunusler = paket.contributes.views["sarmal-yol"] as Array<{ id: string; icon: string }>;
  // MGZ-A08: kısıtlı modun karşılama görünüşü panel ailesine girmez; çizelgede
  // ayrı ilanlıdır ve kabın Sarmal sarmalını taşır.
  assert.deepEqual(gorunusler.map((g) => g.id).sort(), [...PANEL_GORUNUSLERI, KISITLI_KARSILAMA_GORUNUSU].sort(),
    "panel nöbeti: package.json görünüş kimlikleri çizelgenin kapsamından ayrıştı");
  for (const g of gorunusler) {
    const cizelge = g.id === KISITLI_KARSILAMA_GORUNUSU
      ? KISITLI_KARSILAMA_SIMGESI : panelSvgKaynagi(g.id as (typeof PANEL_GORUNUSLERI)[number]);
    assert.equal(g.icon, cizelge, `panel nöbeti: ${g.id} ilanı ${g.icon} taşıyor, çizelge ${cizelge} diyor — ilan çizelgeden sapmış`);
  }
  const kapsayici = paket.contributes.viewsContainers.activitybar
    .find((k: { id: string }) => k.id === "sarmal-yol");
  assert.equal(kapsayici?.icon, KAPSAYICI_SIMGE,
    "panel nöbeti: etkinlik çubuğu kapsayıcısının simgesi çizelgeden (KAPSAYICI_SIMGE) sapmış");
  assert.equal(KISITLI_KARSILAMA_SIMGESI, KAPSAYICI_SIMGE,
    "panel nöbeti: kısıtlı modda kapta tek başına duran karşılama görünüşü kabın Sarmal sarmalını taşımalı");
});

test("simge nöbeti: üretici geçici kopyaya karşı GERÇEKTEN koşar; boyanmış kaynağı yüksek sesle reddeder", async () => {
  const { uret } = await import("../arac/simge-uret.mjs");
  const gecici = mkdtempSync(join(tmpdir(), "sarmal-simge-"));
  try {
    cpSync(join(KOK, SIMGE_RAFI), join(gecici, "raf"), { recursive: true });
    rmSync(join(gecici, "raf", "uretilmis"), { recursive: true, force: true });
    const { yazilan } = uret({ RAF: join(gecici, "raf"), URETILMIS: join(gecici, "cikti") });
    // 6 eksen × 3 evre × 2 tema = 36 · 53 satır × 9 anlam × 2 tema = 954 → 990
    // (A07 envanteri yirmi, otorite işaretleri üç, yapı ağacı bir ve ipucu
    //  balonu dokuz simge ekledi: 20 → 53 satır)
    // + 4 bölüm × {düz, seçili} × 2 tema = 16 başlık eylemi simgesi (Founder 2026-10-21) → 1006
    // PNL-A09 Sinyaller sekmesinin demiryolu sinyali satır ailesine katıldı: 54 satır × 9 × 2 → 1024
    assert.equal(yazilan.length, 1024, "üretici 1024 varyant dökmeli (6×3×2 eksen + 54×9×2 satır + 4×2×2 bölüm)");
    // Boyanmış kaynak (YUZ-4.1 ihlali) sessiz geçilmez:
    writeFileSync(join(gecici, "raf", "faz.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg"><circle stroke="#FF0000"/></svg>');
    assert.throws(() => uret({ RAF: join(gecici, "raf"), URETILMIS: join(gecici, "cikti2") }),
      /YUZ-4\.1/, "üretici renk gömülü kaynağı reddetmeli");
  } finally {
    rmSync(gecici, { recursive: true, force: true });
  }
});

// ── SATIR HANESİ NÖBETLERİ (VIT-KIMLIK-A05 · Founder hükmü 2026-08-04: IDE'nin ──
//    içi baştan aşağı geometrik çizim dilinden konuşur — satır içi hazır
//    codicon'lar da dahil). Çizelge ile disk birebirdir, kaynaklara renk
//    gömülmez ve hiçbir panel hazır ikon kimliğine geri düşmez.

test("satır nöbeti: raf ile satır çizelgesi AYNI simgeleri kapsar — eksik de fazla da kırmızı", () => {
  const raf = rafSatirAdlari();
  const beklenen = [...SATIR_SIMGELERI].sort();
  assert.deepEqual(raf, beklenen,
    `satır nöbeti: raf ${JSON.stringify(raf)}, çizelge ${JSON.stringify(beklenen)} — ` +
    "raf ile çizelge ayrıştı; satır SVG'si silmek/eklemek çizelgeyle BİRLİKTE yapılır (VIT-KIMLIK-A03 dersi)");
  // KYN-YUZ-A01 ile aile on dokuza çıkmıştı (Fikir hanesi kendi simgesini
  // aldı); EKL-F7-A09 küme kimliğiyle YİRMİYE çıktı — çalışma alanı satırı
  // artık sefer değil kendi İSTASYON simgesini taşır. VIT-KIMLIK-A07
  // envanteri, ailede karşılığı bulunmayan yirmi arayüz işareti daha saydı
  // (koni kartı başlıkları, konuşma kartı hanesi, satır-içi dekorlar) ve
  // aile KIRKA çıktı. Sayı bilerek güncellenmiştir; nöbetin değeri sayının
  // kendisinde değil, güncellemenin sessiz olamamasındadır.
  // A07'nin ikinci turunda koni kartının kural satırı aileye bağlanınca üç
  // otorite işaretinin (anayasa · politika · tercih) ailede karşılığı olmadığı
  // ölçüldü ve üçü çizildi; aile KIRK ÜÇE çıktı.
  // A07'nin üçüncü turunda okuma modunun 'Yapı Ağacı' başlığı aileye bağlandı;
  // o başlık bir WEBVIEW yüzeyindedir, yani ailenin fiziksel olarak ulaştığı bir
  // yerdedir ve işareti Founder kararına bırakılamazdı. Ailede yapı ağacını
  // anlatan bir çizim yoktu; çizildi ve aile KIRK DÖRDE çıktı.
  // A07'nin dördüncü turunda ipucu balonu aileye bağlandı (kontrolcü hükmü
  // 2026-09-10: balon Markdown çizer ve dosya adresli görsel kabul eder).
  // Balonun işaretlerinden dokuzunun ailede karşılığı yoktu; çizildi ve aile
  // ELLİ ÜÇE çıktı. PNL-A09'da Sinyaller sekmesinin demiryolu sinyali çizildi ve aile ELLİ DÖRDE çıktı.
  assert.equal(raf.length, 54, "satır ailesi ELLİ DÖRT simgedir (A05'in yirmisi + A07 envanterinin yirmisi + üç otorite işareti + yapı ağacı + ipucu balonunun dokuzu + Sinyaller'in sinyali)");
});

test("satır nöbeti: satır kaynakları geometrik ailenin çizim dilini izler ve renk GÖMÜLMEZ (YUZ-4.1)", () => {
  for (const ad of SATIR_SIMGELERI) {
    const yol = satirSvgKaynagi(ad);
    assert.ok(existsSync(join(KOK, yol)),
      `satır nöbeti: ${yol} çizelgede ilan edilmiş ama RAFTA YOK — ilan ile kaynak birlikte doğar (VIT-KIMLIK-A07)`);
    const icerik = oku(yol);
    // Ölçü VIT-KIMLIK-A07 Adımının yazdığı çizim ölçüsüdür: yirmi dört birimlik
    // kutu, dolgusuz gövde, currentColor konturu ve YUVARLATILMIŞ UÇLAR.
    for (const nitelik of ['viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"',
      'stroke-width="1.7"', 'stroke-linecap="round"', 'stroke-linejoin="round"'])
      assert.ok(icerik.includes(nitelik),
        `satır nöbeti: ${yol} çizim dilinden ayrılıyor — ${nitelik} yok`);
    assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(icerik),
      `satır nöbeti: ${yol} içinde somut renk var — renk yalnız arac/simge-uret.mjs çizelgesinde yaşar`);
  }
});

test("satır nöbeti: satır simgelerinin içeriği birbirinden FARKLIDIR — grup ile kayıt aynı simgeyi taşıyamaz", () => {
  const icerikler = SATIR_SIMGELERI.map((ad) => oku(satirSvgKaynagi(ad)));
  for (let i = 0; i < icerikler.length; i++)
    for (let j = i + 1; j < icerikler.length; j++)
      assert.notEqual(icerikler[i], icerikler[j],
        `satır nöbeti: ${satirSvgKaynagi(SATIR_SIMGELERI[i])} ile ` +
        `${satirSvgKaynagi(SATIR_SIMGELERI[j])} AYNI çizimi taşıyor — ` +
        "iki satır kademesi bakışta ayrılmaz (Founder 2026-07-28 bulgusu geri gelemez)");
});

test("satır nöbeti: üretilmiş anlam×tema varyantları diskte yaşar (satır iconPath'i boşa bakmaz)", () => {
  for (const ad of SATIR_SIMGELERI)
    for (const anlam of ANLAM_RENKLERI)
      for (const tema of ["acik", "koyu"] as const) {
        const yol = satirSvgVaryanti(ad, anlam, tema);
        assert.ok(existsSync(join(KOK, yol)),
          `satır nöbeti: ${yol} diskte yok — "npm run build" (arac/simge-uret.mjs) üretir`);
      }
});

test("satır nöbeti: üreticinin anlam çizelgesi ile çizelgenin anlam ekseni BİREBİRDİR", async () => {
  const { ANLAM_RENK } = await import("../arac/simge-uret.mjs");
  assert.deepEqual(Object.keys(ANLAM_RENK).sort(), [...ANLAM_RENKLERI].sort(),
    "satır nöbeti: üreticinin ANLAM_RENK çizelgesi çizelgenin ANLAM_RENKLERI ekseninden ayrıştı — " +
    "anlam eklemek/silmek iki dosyada BİRLİKTE yapılır");
});

test("satır nöbeti: hiçbir panel hazır ikon kimliğine GERİ DÜŞMEZ — codicon satır kalıntısı sıfır", () => {
  // Dört panelin kayıt/grup satırlarını basan kaynaklarda string-literal
  // ThemeIcon KALMADI; simge yalnız çizelgeden okunur. MEŞRU İSTİSNALAR ve
  // gerekçeleri (bu tarama bilerek kapsamaz):
  //   • yol-dekor.ts DURUM_ROZET — Adım satırının checkbox kanunu bölgesi:
  //     geliştirmede'nin DÖNEN ikonu (sync~spin) yalnız codicon'da yaşar
  //     (SVG iconPath animasyon çözmez, VS Code kısıtı) ve bloklu/doğrulanmamış
  //     aynı durum-rozet sisteminin parçasıdır (YAS-4 · Founder 2026-07-14).
  //   • yuzey-cekirdek.ts durum çubuğu $(mail|bell|eye) — StatusBarItem yalnız
  //     codicon fontu basabilir (SVG kabul etmez); satır ikonu değildir.
  //   • Onaylar dosya satırının teknoloji simgesi — kendi tek kaynağı
  //     teknoloji-simgesi.ts'dir ve dosyanın teknoloji kimliğini taşır.
  //   • Yol Haritasının bina ağacı (PNL-A31 · Founder onayı 2026-11-04): Founder
  //     kök, ofis, yönetim, proje, müşteri ve bina dışı satırları için codicon
  //     kimliklerini açıkça seçmiştir. Kimlikler tek kaynakta, bina-gorunum.ts
  //     BINA_SIMGESI tablosunda yaşar ve yolharitasi.ts onları literal yazmaz;
  //     bina dışındaki her satır geometrik aileden okunmaya devam eder.
  const paneller = [
    "src/yolharitasi.ts", "src/hatirlaticilar.ts",
    "src/bildirimler.ts", "src/onay-paneli.ts", "src/onay-govde.ts",
  ];
  for (const dosya of paneller) {
    const kaynak = oku(dosya);
    const kalinti = /new\s+vscode\.ThemeIcon\(\s*"/.exec(kaynak);
    assert.equal(kalinti, null,
      `geri-düşüş: ${dosya} hâlâ string-literal codicon basıyor (${kalinti?.[0] ?? ""}) — ` +
      "satır simgesi yalnız simge-cizelgesi.ts çizelgesinden okunur (VIT-KIMLIK-A05)");
    assert.ok(!kaynak.includes("💬"),
      `geri-düşüş: ${dosya} kapı balonunu hazır emojiyle basıyor — geometrik satir-kapi.svg kullanılır`);
  }
});

// ── EDİTÖR HANESİ NÖBETLERİ (VIT-KIMLIK-A06 · Founder hükmü 2026-08-04) ─────
//    Örnek belgede altı tipin bildirim satırları dekorasyon kararı alır, kapsam
//    çizelgeyle (EKSEN_TIPLERI) eşittir ve mutasyonla kanıtlıdır; simge yolları
//    tek kaynaktan türer ve diskte yaşar; dosyanın sha256 özeti dekorasyon
//    öncesi ve sonrası birebirdir; debounce kasma regresyonunu kilitler.

const sha256 = (veri: Uint8Array): string => createHash("sha256").update(veri).digest("hex");
const programla = (kaynak: string): Program => ayristir(belirtecle(kaynak));

// Altı eksen tipini, emoji eşadlı bir Adım'ı (🍃 → satır zaten simge taşır,
// dekor almaz), dizgi/yorum içinde geçen tip adlarını ve eksen çizelgesi
// DIŞINDA kalan meyve-ailesi Kod bildirimini birlikte taşıyan örnek belge.
const ORNEK = [
  'Faz( kod: FAZ-1, ne: "Katman bu dizgide içeriktir, dekor almaz" ) {',
  "  Blok( kod: BLK-1 ) {",
  "    Katman( kod: KAT-1 ) {",
  "      AltKatman( kod: ALT-1 ) {",
  "        Adım( kod: ADM-1, durum: tamamlandı )",
  "        Adım( kod: ADM-2, durum: geliştirmede )",
  "        🍃( kod: ADM-3, durum: beklemede )",
  "      }",
  "    }",
  "  }",
  "  // Blok bu yorumda düzyazıdır, dekor almaz",
  "}",
  'Meyve( kod: MYV-1, ne: "durumsuz meyve nötr evrede kalır" )',
  'Kod( kod: KOD-1, dosya: "x.ts", ne: "meyve ailesi ama eksen çizelgesi dışı" )',
].join("\n");

test("A06 kapsam: altı eksen tipinin bildirim satırları karar alır ve kapsam çizelgeyle EŞİTTİR — mutasyonla kanıtlı", () => {
  const bekci = (tipler?: ReadonlySet<string>): void => {
    const kararlar = eksenDekorKararlari(ORNEK, programla(ORNEK), tipler);
    assert.deepEqual(new Set(kararlar.map((k) => k.tip)), new Set(EKSEN_TIPLERI),
      "A06 nöbeti: dekor alan tip kümesi çizelgenin (EKSEN_TIPLERI) kapsamından ayrıştı");
  };
  bekci();
  // Mutasyon kanıtı (kapısız mutant deseni): çizelge kümesinden
  // Meyve düşürülmüş bir mutant kapsam nöbetinden KAÇAMAZ.
  const mutant = new Set<string>(EKSEN_TIPLERI.filter((t) => t !== "Meyve"));
  assert.throws(() => bekci(mutant), /EKSEN_TIPLERI/u,
    "A06 nöbeti: eksik-tip mutasyonu kapsam nöbetinden sessizce geçti");
});

test("A06 konum ve evre: karar tip adının kendi dilimine oturur; RENK=DURUM kanonik türetmeden gelir (YUZ-4)", () => {
  const kararlar = eksenDekorKararlari(ORNEK, programla(ORNEK));
  assert.deepEqual(
    kararlar.map((k) => [k.tip, k.satir, k.baslangic, k.bitis, k.evre]),
    [
      // Kapsayıcılar alt ağaçtan türer: 1 tamam + 1 geliştirmede → sürüyor.
      ["Faz", 0, 0, 3, "sürüyor"],
      ["Blok", 1, 2, 6, "sürüyor"],
      ["Katman", 2, 4, 10, "sürüyor"],
      ["AltKatman", 3, 6, 15, "sürüyor"],
      ["Adım", 4, 8, 12, "bitti"],
      ["Adım", 5, 8, 12, "sürüyor"],
      // 🍃 satırı kararda YOK (satır zaten simge taşıyor); Meyve durumsuz → nötr.
      ["Meyve", 12, 0, 5, "bekliyor"],
    ],
    "A06 nöbeti: konum/evre kararları beklenen çizimden saptı");
});

test("A06 evre çizelgesi: beş Adım durumunun tamamı üç evreye iner ve yalnız tamamlandı 'bitti' boyanır", () => {
  assert.deepEqual(new Set(Object.keys(ADIM_EVRESI)), new Set(ADIM_YASAM_DURUMLARI),
    "A06 nöbeti: ADIM_EVRESI çizelgesi kanonik Adım durum kümesinden ayrıştı");
  for (const [durum, evre] of Object.entries(ADIM_EVRESI)) {
    assert.equal(evre === "bitti", durum === "tamamlandı",
      `A06 nöbeti: '${durum}' durumu '${evre}' evresine gidiyor — bitmemiş iş yeşil boyanamaz (YUZ-4)`);
  }
});

test("A06 dayanıklılık: bozuk/geçici belgede program yoksa kare dekorsuzdur, akış kesilmez", () => {
  assert.deepEqual(eksenDekorKararlari("Blok( kod: BOZUK", undefined), [],
    "A06 nöbeti: program yokken karar listesi boş olmalı");
});

// ── Kayıt boru hattı: sahte kabuk + gerçek diskteki üretilmiş varyantlar ─────

interface SahteDekor {
  range: { sb: number; bb: number; ss: number; bs: number };
  renderOptions: {
    light: { before: { contentIconPath: SahteUri } };
    dark: { before: { contentIconPath: SahteUri } };
  };
}

class SahteUri {
  readonly fsPath: string;
  constructor(fsPath: string) { this.fsPath = fsPath; }
  toString(): string { return this.fsPath; }
}

/** En küçük sahte VS Code kabuğu — dekorasyonları ve dinleyicileri sayar. */
function kabukKur(metinOku: () => string): {
  kabuk: unknown;
  context: { subscriptions: Array<{ dispose(): void }>; extensionUri: SahteUri };
  boyamalar: SahteDekor[][];
  belgeDegisti: () => void;
} {
  const boyamalar: SahteDekor[][] = [];
  const belge = {
    languageId: "sarmal",
    version: 1,
    uri: { toString: () => `sahte:eksen-dekor-${Math.random()}` },
    getText: metinOku,
  };
  const editor = {
    document: belge,
    setDecorations: (_tur: unknown, dekor: SahteDekor[]): void => { boyamalar.push(dekor); },
  };
  const abonelik = { dispose(): void { /* sınama kabuğu */ } };
  let belgeDinleyici: ((olay: { document: typeof belge; contentChanges: unknown[] }) => void) | undefined;
  const kabuk = {
    DecorationRangeBehavior: { ClosedClosed: 0 },
    Range: class {
      readonly sb: number; readonly bb: number; readonly ss: number; readonly bs: number;
      constructor(sb: number, bb: number, ss: number, bs: number) {
        this.sb = sb; this.bb = bb; this.ss = ss; this.bs = bs;
      }
    },
    Uri: { joinPath: (kok: SahteUri, ...parcalar: string[]) => new SahteUri(join(kok.fsPath, ...parcalar)) },
    window: {
      visibleTextEditors: [editor],
      createTextEditorDecorationType: () => abonelik,
      onDidChangeVisibleTextEditors: () => abonelik,
    },
    workspace: {
      onDidChangeTextDocument: (f: (olay: { document: typeof belge; contentChanges: unknown[] }) => void) => {
        belgeDinleyici = f;
        return abonelik;
      },
    },
  };
  return {
    kabuk,
    context: { subscriptions: [], extensionUri: new SahteUri(KOK) },
    boyamalar,
    belgeDegisti: () => belgeDinleyici?.({ document: belge, contentChanges: [] }),
  };
}

test("A06 sha256 + tek kaynak: boru hattı altı tipi diskteki varyantlarla boyar ve dosyanın TEK BAYTINI değiştirmez", () => {
  const dizin = mkdtempSync(join(tmpdir(), "sarmal-eksen-dekor-"));
  const dosya = join(dizin, "ornek.sar");
  try {
    writeFileSync(dosya, ORNEK, "utf8");
    const once = readFileSync(dosya);
    const onceSha = sha256(once);

    const { kabuk, context, boyamalar } = kabukKur(() => readFileSync(dosya, "utf8"));
    eksenDekorKaydi(
      context as unknown as import("vscode").ExtensionContext,
      kabuk as unknown as typeof import("vscode"),
    );
    assert.equal(boyamalar.length, 1, "A06 nöbeti: kayıt açılışta görünen editörü BİR kez boyamalı");

    const dekorlar = boyamalar[0];
    const beklenen = eksenDekorKararlari(ORNEK, programla(ORNEK));
    assert.equal(dekorlar.length, beklenen.length,
      "A06 nöbeti: boyanan dekor sayısı saf kararla eşit değil");
    for (const [i, k] of beklenen.entries()) {
      const d = dekorlar[i];
      assert.deepEqual([d.range.sb, d.range.bb, d.range.ss, d.range.bs],
        [k.satir, k.baslangic, k.satir, k.bitis],
        `A06 nöbeti: ${k.tip} dekorasyonu tip adının dilimine oturmuyor`);
      for (const [tema, kanal] of [["acik", "light"], ["koyu", "dark"]] as const) {
        const yol = d.renderOptions[kanal].before.contentIconPath.fsPath;
        assert.equal(yol, join(KOK, eksenSvgVaryanti(k.tip, k.evre, tema)),
          `A06 nöbeti: ${k.tip} ${kanal} simge yolu çizelgeden (eksenSvgVaryanti) sapmış`);
        assert.ok(existsSync(yol),
          `A06 nöbeti: ${yol} diskte yok — dekorasyon boşa bakar ("npm run build" üretir)`);
      }
    }

    const sonra = readFileSync(dosya);
    assert.equal(sha256(sonra), onceSha, "A06 nöbeti: dekorasyon diskteki SHA-256 özetini değiştirdi");
    assert.deepEqual(sonra, once, "A06 nöbeti: dekorasyon kaynak baytlarını değiştirdi");
    for (const a of context.subscriptions) a.dispose();
  } finally {
    rmSync(dizin, { recursive: true, force: true });
  }
});

test("A06 performans: art arda belge değişimleri debounce ile TEK boyamaya iner (kasma regresyonu kilidi)", async () => {
  const { kabuk, context, boyamalar, belgeDegisti } = kabukKur(() => ORNEK);
  eksenDekorKaydi(
    context as unknown as import("vscode").ExtensionContext,
    kabuk as unknown as typeof import("vscode"),
    20,
  );
  assert.equal(boyamalar.length, 1, "A06 nöbeti: açılış boyaması bir kez olmalı");
  belgeDegisti();
  belgeDegisti();
  belgeDegisti();
  assert.equal(boyamalar.length, 1,
    "A06 nöbeti: tuş vuruşu ANINDA boyama tetikledi — debounce devre dışı (kasma regresyonu)");
  await beklet(60);
  assert.equal(boyamalar.length, 2,
    "A06 nöbeti: üç ardışık değişim gecikme sonunda TEK boyamaya inmeli");
  for (const a of context.subscriptions) a.dispose();
});

// ── ARAYÜZ İŞARETİ NÖBETİ (VIT-KIMLIK-A07 · Founder hükmü 2026-08-05) ───────
//    Founder geliştirme ortamında emojiyle çizilmiş düğmeler gördü ve ayrımı
//    verdi: emoji, KAYNAK METNİNİN kendi anlatımında (Adım ve Kural
//    gövdelerindeki niyet cümleleri) ve ETMEN DAVRANIŞININ TAKDİR EDİLDİĞİ
//    yüzeyde meşru bir anlatım aracıdır; buna karşılık kullanıcıya görünen
//    arayüz işaretleri (düğme, satır, panel başlığı, durum çubuğu, ağaç öğesi,
//    bildirim) kilitli vektörel aileden gelir.
//
//    Bu nöbet o ayrımı ÖLÇER ve gerilemeyi durdurur. Üç şeyi bilerek kapsam
//    dışında tutar, çünkü oralarda emoji hükmen meşrudur:
//      • KAYNAK ANLATIMI — .sar gövdeleri, kanonun gömülü aynası
//        (gomulu-kanon.ts) ve dilin emoji eşad katmanı (emoji-yuz.ts): orada
//        emoji bir arayüz işareti değil, dilin kendi yazımıdır.
//      • TAKDİR YÜZEYİ — takdir.ts ve geribildirim kanalları: Founder'ın
//        kadroya kalp notu emojiyle konuşur ve öyle kalır.
//      • KOD YORUMU — geliştirici gözüne bakan iç kayıt kullanıcıya hiç
//        ulaşmaz; bu yüzden ölçüm yorum bölgesini AYIRIR ve yalnız kod/dizgi
//        bölgesini sayar.

/** Bir TypeScript kaynağının YALNIZ kod/dizgi bölgesi — yorumlar atılır.
 *  Ölçüm buradan geçer, çünkü kod yorumundaki emoji kullanıcıya ulaşmaz ve
 *  Founder hükmüyle meşrudur; sayılırsa nöbet yanlış alarm üretir. */
export function kodBolgesi(kaynak: string): string {
  let blokYorum = false;
  let kod = "";
  for (const satir of kaynak.split("\n")) {
    let j = 0;
    let dizgi: string | undefined;
    let k = "";
    while (j < satir.length) {
      const c = satir[j];
      const c2 = satir.slice(j, j + 2);
      if (blokYorum) { if (c2 === "*/") { blokYorum = false; j += 2; continue; } j++; continue; }
      if (dizgi !== undefined) {
        if (c === "\\") { k += satir.slice(j, j + 2); j += 2; continue; }
        if (c === dizgi) dizgi = undefined;
        k += c; j++; continue;
      }
      if (c === '"' || c === "'" || c === "`") { dizgi = c; k += c; j++; continue; }
      if (c2 === "//") break;
      if (c2 === "/*") { blokYorum = true; j += 2; continue; }
      k += c; j++;
    }
    kod += k + "\n";
  }
  return kod;
}

/** Kod/dizgi bölgesindeki resimsi işaret sayısı (Unicode Extended_Pictographic). */
export function arayuzEmojiSayisi(kaynak: string): number {
  return [...kodBolgesi(kaynak).matchAll(/\p{Extended_Pictographic}/gu)].length;
}

/** Nöbetin ölçtüğü evren: eklentinin BÜTÜN kaynak dosyaları. Liste elle
 *  seçilmez. 2026-09-13 ölçümü, elle seçilmiş sıfır kuşağının kırk kaynak
 *  dosyayı ölçüm dışında bıraktığını ve ipucu balonunu basan ipucu.ts'nin
 *  sekiz emojisinin hiçbir listede yer almadığını gösterdi. Yeni doğan bir
 *  kaynak dosya kendiliğinden sıfır kuşağına girer; emoji taşıyacaksa bu
 *  taşıma aşağıdaki listelerden birinde gerekçesiyle beyan edilir. */
const KAYNAK_DOSYALARI: readonly string[] = readdirSync(join(KOK, "src"))
  .filter((f) => f.endsWith(".ts")).sort().map((f) => `src/${f}`);

/** KAPSAM DIŞI — ölçümü başka bir nöbetin işi olan dosyalar. Burada tavana
 *  bağlanmazlar; gerekçe ve ölçen nöbet her satırda yazılıdır. */
const KAPSAM_DISI: ReadonlyArray<readonly [string, string]> = [
  ["src/gomulu-kanon.ts", "kanonun gömülü aynası: türetilmiş yüzdür, emojisi dilin kendi yazımıdır ve kanonla eşitliğini gomulu-esitlik nöbeti ölçer"],
  ["src/yuzey-metinleri.ts", "yüzey metin kataloğu: emoji taşıyan her satırı arayuz-isareti-envanteri.test.ts sahip sahip sınıflar"],
  ["src/emoji-yuz.ts", "dilin emoji eşad katmanı: emoji orada dilin kendi yazımıdır ve davranışını emoji-yuz.test.ts ölçer"],
];

/** MUAF TAVAN — emojisi hükmen meşru olan dosyalar ve ölçülmüş sayıları.
 *  Muafiyet sayıyı serbest bırakmaz: muaf bir dosyaya da yeni bir arayüz
 *  işareti sızabilir, bu yüzden tavan aşılırsa süit kırmızıya döner. */
const MUAF_TAVANI: ReadonlyArray<readonly [string, number, string]> = [
  ["src/takdir.ts", 5, "takdir yüzeyi: dört kanalın emojisi ve boş kalp nabzı (YUZ-4.2 ikinci muafiyet)"],
  ["src/simge-cizelgesi.ts", 25, "ARAYUZ_ISARETI çizelgesinin ANAHTARLARI: emoji orada basılmaz, aileye çevrilir"],
  ["src/duzeltme.ts", 1, "terfi eden becerinin dosyaya yazılan niyet cümlesi: kaynak anlatımı (YUZ-4.2 birinci muafiyet)"],
  // Node 24, yıldız karakterini resimsi sayar; Node 22 saymaz. Rozet şema alanının zorunlu işaretidir ve yüzeye yeni bir emoji koymaz.
  ["src/tamamlama.ts", 2, "tamamlama ayrıntısındaki zorunlu alan rozeti yıldız karakteridir; sayım Node sürümüne göre sıfır ya da ikidir"],
  ["src/snippets.ts", 4, "kalıp açıklamalarının tip emojisi: snippets/sarmal.code-snippets dosyasından aynen taşındı, Türkçe metin değişmedi (IKD-EDT-A02)"],
];

/** BORÇ TAVANI — emoji taşıyan kullanıcı yüzeyleri ve ölçülmüş sayıları. Tavan
 *  bir ÜST sınırdır: sayı artarsa süit kırmızıya döner, azalırsa yeşil kalır.
 *  Ölçüm 2026-09-13: onizleme.ts ile minigraf-cekirdek.ts sıfıra inip sıfır
 *  kuşağına geçti; yol-dekor.ts'nin yüzeyce okunmayan emoji kolonu düştü;
 *  ipucu.ts balonun işaretleri aileye geçince sıfırlandı. Founder sade hâli,
 *  2026-09-13 son üç kalemi kapattı: Yol Haritası'nın planlanmamış sayacı
 *  kelimeye indi (yolharitasi.ts), satır sonu notunun sönük evresi aile
 *  simgesinin mat varyantına geçti (yildiz.ts ve onay-kuyrugu.ts). Tavan bu
 *  yüzden SIFIRDIR, üç dosya sıfır kuşağındadır ve aşağıdaki nöbet listenin
 *  boş kaldığını ölçer. */
const BORC_TAVANI: ReadonlyArray<readonly [string, number]> = [];

/** SIFIR KUŞAK — öteki bütün kaynak dosyalar. Türetilmiş kümedir: VIT-KIMLIK-A05
 *  panel kabuklarını hazır ikondan ve emojiden kurtardı, A07 kalanları ölçtü.
 *  Buraya bir emoji girerse süit kırmızıya döner — Adımın "gerilemeyi nöbetle
 *  durdur" maddesi budur. */
const LISTELENEN: readonly string[] = [
  ...KAPSAM_DISI.map(([d]) => d), ...MUAF_TAVANI.map(([d]) => d), ...BORC_TAVANI.map(([d]) => d),
];
const SIFIR_KUSAK: readonly string[] = KAYNAK_DOSYALARI.filter((d) => !LISTELENEN.includes(d));

test("arayüz nöbeti: KAPSAM TAMDIR — her kaynak dosya tek bir sınıftadır, listelerde bayat ad yoktur", () => {
  assert.ok(KAYNAK_DOSYALARI.length > 50,
    `arayüz nöbeti: kaynak evreni beklenmedik biçimde küçük (${KAYNAK_DOSYALARI.length}); tarama src dizinini gezmiyor olabilir`);
  assert.ok(SIFIR_KUSAK.length > 40,
    `arayüz nöbeti: sıfır kuşağı beklenmedik biçimde küçük (${SIFIR_KUSAK.length}); nöbet boş küme üstünde koşuyor olabilir`);
  const bayat = LISTELENEN.filter((d) => !KAYNAK_DOSYALARI.includes(d));
  assert.deepEqual(bayat, [] as string[],
    "arayüz nöbeti: listede adı geçen dosya diskte yok: " + bayat.join(", ") + " — ölü satır bir sonraki turu yanıltır");
  const cift = LISTELENEN.filter((d, i) => LISTELENEN.indexOf(d) !== i);
  assert.deepEqual(cift, [] as string[],
    "arayüz nöbeti: bu dosyalar iki listede birden: " + cift.join(", ") + " — her dosya tek bir sınıfa bağlanır");
});

test("arayüz nöbeti: SIFIR KUŞAK yüzeylerinde emoji SIFIRDIR (yorum bölgesi ayrılır, kaynak anlatımı kapsam dışıdır)", () => {
  for (const dosya of SIFIR_KUSAK) {
    const n = arayuzEmojiSayisi(oku(dosya));
    assert.equal(n, 0,
      `arayüz nöbeti: ${dosya} kod/dizgi bölgesinde ${n} emoji taşıyor — ` +
      "kullanıcıya görünen işaret kilitli vektörel aileden gelir (Founder hükmü 2026-08-05). " +
      "Emoji bir NİYET CÜMLESİNDEyse yorum bölgesine ait olmalıdır; hükmen meşruysa MUAF_TAVANI listesinde gerekçesiyle beyan edilir.");
  }
});

test("arayüz nöbeti: borç ve muaf tavanı AŞILAMAZ — temizlik yeşil kalır, gerileme kırmızıya döner", () => {
  for (const [dosya, tavan] of [...BORC_TAVANI, ...MUAF_TAVANI.map(([d, n]) => [d, n] as const)]) {
    const n = arayuzEmojiSayisi(oku(dosya));
    assert.ok(n <= tavan,
      `arayüz nöbeti: ${dosya} ölçümü ${n}, tavanı ${tavan} — yüzeye emoji GERİ KONDU. ` +
      "Tavan yalnız temizlik yönünde, ölçülerek indirilir.");
  }
});

test("arayüz nöbeti: borç tavanı SIFIRDIR — satır sonu notu ve planlanmamış sayacı sıfır kuşağındadır", () => {
  // Founder sade hâli, 2026-09-13 son üç borç kalemini kapattı. Tavan boş
  // kalmalıdır: bir dosyayı buraya yeniden yazmak sıfır kuşağının nöbetinden
  // kaçmanın tek yoludur ve bu yol ancak Founder hükmüyle açılabilir.
  assert.deepEqual(BORC_TAVANI.map(([d, n]) => `${d} (${n})`), [] as string[],
    "arayüz nöbeti: borç tavanına kalem yazıldı — kullanıcıya görünen yüzeyde emoji borcu yeniden açılamaz");
  for (const dosya of ["src/yolharitasi.ts", "src/yildiz.ts", "src/onay-kuyrugu.ts"])
    assert.ok(SIFIR_KUSAK.includes(dosya), `arayüz nöbeti: ${dosya} sıfır kuşağında değil`);
});

test("satır sonu notu: simge raftaki mevcut aileden gelir, sönük evre aynı simgenin mat varyantıdır, kelime yalnız parlak evrededir", () => {
  // Founder sade hâli, 2026-09-13: yeni çizim ve yeni renk yok. Üç not raftaki
  // kapı, terfi ve uyarı simgeleriyle çizilir; varyantlar üreticinin zaten
  // döktüğü anlam-renkli dosyalardır. Nabız iki evrenin rengi ayrı kaldıkça
  // görünür kalır.
  assert.deepEqual(
    Object.fromEntries(Object.entries(SATIR_SONU_NOTLARI).map(([not, t]) => [not, t.simge])),
    { onayBekliyor: "kapi", terfiBekliyor: "terfi", uyari: "uyari" },
    "satır sonu notlarının simge seçimi değişti");
  assert.equal(SONUK_ANLAM, "notr", "sönük evre ailenin mat rengini taşımıyor");
  const kabuk = { Uri: { joinPath: (_kok: unknown, yol: string) => ({ yol }) } } as unknown as Parameters<typeof satirSonuSecenekleri>[0];
  const kok = {} as Parameters<typeof satirSonuSecenekleri>[1];
  const yolu = (ek: { contentIconPath?: unknown } | undefined): string =>
    (ek?.contentIconPath as { yol?: string } | undefined)?.yol ?? "";
  for (const not of Object.keys(SATIR_SONU_NOTLARI) as SatirSonuNotu[]) {
    const tanim = SATIR_SONU_NOTLARI[not];
    assert.ok((SATIR_SIMGELERI as readonly string[]).includes(tanim.simge), `${not}: "${tanim.simge}" satır ailesinde yok`);
    assert.ok(existsSync(join(KOK, satirSvgKaynagi(tanim.simge))), `${not}: "${tanim.simge}" simgesinin rafta kaynağı yok`);
    assert.notEqual(tanim.anlam, SONUK_ANLAM, `${not}: parlak ve sönük evre aynı renkte — nabız görünmez`);
    for (const evre of ["parlak", "sonuk"] as const) {
      for (const tema of ["acik", "koyu"] as const) {
        const varyant = satirSonuVaryanti(not, evre, tema);
        assert.equal(varyant, satirSvgVaryanti(tanim.simge, evre === "parlak" ? tanim.anlam : SONUK_ANLAM, tema),
          `${not} ${evre} ${tema}: varyant ailenin anlam çizelgesinden türemiyor`);
        assert.ok(existsSync(join(KOK, varyant)), `${not} ${evre} ${tema}: üretilmiş varyant diskte yok (${varyant})`);
      }
      const secenek = satirSonuSecenekleri(kabuk, kok, not, evre,
        evre === "parlak" ? { metin: "kelime", renk: "#FFD60A" } : undefined);
      assert.equal(yolu(secenek.light?.before), satirSonuVaryanti(not, evre, "acik"),
        `${not} ${evre}: açık tema kanalı yanlış varyantı çiziyor`);
      assert.equal(yolu(secenek.dark?.before), satirSonuVaryanti(not, evre, "koyu"),
        `${not} ${evre}: koyu tema kanalı yanlış varyantı çiziyor`);
      assert.equal(secenek.after?.contentText, evre === "parlak" ? "kelime" : undefined,
        `${not} ${evre}: kelime yalnız parlak evrede basılmalı`);
    }
  }
});

test("arayüz nöbeti MUTASYONLA KANITLI: ölçüm dizgideki emojiyi yakalar, yorumdakine dokunmaz", () => {
  // Kanıt gerçek üretim içeriği üzerinde verilir: bugün temiz olan bir panel
  // kabuğu diskten okunur, ona bir emoji EKLENİR ve nöbetin düştüğü görülür.
  const temiz = oku("src/hatirlaticilar.ts");
  assert.equal(arayuzEmojiSayisi(temiz), 0, "mutasyon kanıtı: taban temiz olmalı");

  // ① Dizgiye konan emoji YAKALANIR — gerileme yolu kapalıdır.
  const dizgiMutanti = temiz.replace(
    /^import /m, 'const sahteEtiket = "🔔 hatırlatıcı";\nimport ');
  assert.ok(arayuzEmojiSayisi(dizgiMutanti) > 0,
    "mutasyon kanıtı: dizgiye konan emoji nöbetten SESSİZCE geçti — nöbet yüzeyi korumuyor");

  // ② Yoruma konan emoji YAKALANMAZ — meşru niyet cümlesi yanlış alarm üretmez.
  const yorumMutanti = temiz.replace(/^import /m, "// 🔔 niyet cümlesi\nimport ");
  assert.equal(arayuzEmojiSayisi(yorumMutanti), 0,
    "mutasyon kanıtı: yorumdaki emoji yanlış alarm üretti — kaynak anlatımı kapsam DIŞIDIR");

  // ③ Blok yorumu ve JSDoc da anlatımdır.
  assert.equal(arayuzEmojiSayisi("/** 🍎 meyve anlatımı */\nconst a = 1;"), 0,
    "mutasyon kanıtı: blok yorumundaki emoji yanlış alarm üretti");
  assert.equal(arayuzEmojiSayisi('const a = "🍎";'), 1,
    "mutasyon kanıtı: dizgideki emoji sayılmadı");
});

// ── WEBVIEW HANESİ NÖBETLERİ (VIT-KIMLIK-A07 · dördüncü görev maddesinin ─────
//    ULAŞILABİLİR yarısı). Koni kartı ile konuşma kartı, işaretlerini artık
//    kilitli aileden alır. Bu nöbetler üç şeyi ölçer: çizelgenin ailede gerçek
//    karşılığı olduğunu, gömülü SVG'nin renk taşımadığını ve iki kartın BASTIĞI
//    yüzey metinlerinde emoji kalmadığını.

/** Nöbetin dosya okuyucusu — üretimdeki okuyucunun sınama ikizi. */
const govdeOku = (goreli: string): string => oku(goreli);

test("webview nöbeti: arayüz işareti çizelgesinin her karşılığı ailede GERÇEKTEN vardır", () => {
  const aile = new Set<string>(SATIR_SIMGELERI);
  for (const [isaret, ad] of Object.entries(ARAYUZ_ISARETI)) {
    assert.ok(aile.has(ad),
      `webview nöbeti: "${isaret}" işareti "${ad}" adına çevriliyor ama bu ad satır ailesinde yok — ` +
      "çizelge ile aile ayrıştı; işaret eklemek simgeyi de eklemeyi gerektirir");
    assert.ok(existsSync(join(KOK, satirSvgKaynagi(ad))),
      `webview nöbeti: "${ad}" ailede ilanlı ama rafta kaynağı yok`);
  }
});

test("webview nöbeti: gömülü SVG currentColor konturunu KORUR ve ham renk taşımaz (YUZ-4.1)", () => {
  govdeBellegiBosalt();
  for (const ad of SATIR_SIMGELERI) {
    const govde = satirSvgGovdesi(ad, govdeOku);
    assert.ok(govde.includes('stroke="currentColor"'),
      `webview nöbeti: ${ad} gömülü gövdesi currentColor konturunu yitirmiş — webview'de tema rengini miras alamaz`);
    assert.ok(!/#[0-9A-Fa-f]{3,8}\b/.test(govde),
      `webview nöbeti: ${ad} gömülü gövdesinde somut renk var — renk yalnız tema rolünden gelir`);
    assert.ok(govde.includes('aria-hidden="true"'),
      `webview nöbeti: ${ad} gömülü gövdesi aria-hidden taşımıyor — ikon metinsel etiketi İKAME EDEMEZ (YUZ-4.2)`);
    assert.ok(govde.startsWith("<svg ") && govde.endsWith("</svg>"),
      `webview nöbeti: ${ad} gömülü gövdesi tek bir svg elemanı değil`);
  }
});

/** İki webview kartının BASTIĞI yüzey metinleri. Kart gövdesi bu metinleri
 *  aileyeCevir süzgecinden geçirir; süzgeç sonrası emoji kalırsa Founder'ın
 *  2026-08-05 hükmü o yüzeyde çiğnenmiş demektir. */
function kartYuzeyMetinleri(): Array<readonly [string, string]> {
  return [
    ["koni alanı görev", YOL_METINLERI.alan("görev")],
    ["koni alanı kabul", YOL_METINLERI.alan("kabul")],
    ["koni alanı sınır", YOL_METINLERI.alan("sınır")],
    ["koni alanı dokunulmaz", YOL_METINLERI.alan("dokunulmaz")],
    ["koni alanı referans", YOL_METINLERI.alan("referans")],
    ["koni alanı rapor", YOL_METINLERI.alan("rapor")],
    ["koni alanı yama", YOL_METINLERI.alan("yama")],
    ["bağlı kurallar", YOL_METINLERI.bagliKurallar(3)],
    ["bağlı kurallar sayısız", YOL_METINLERI.bagliKurallar()],
    ["dosyada aç", YOL_METINLERI.dosyadaAc],
    ["bağımlı düğümler", YOL_METINLERI.bagimliDugumler],
    ["etkilediği düğümler", YOL_METINLERI.etkiledigiDugumler],
    ["kenar notu geçişli", YOL_METINLERI.gecisli],
    ["kenar notu doğrudan", YOL_METINLERI.dogrudan],
    ["konuşma özeti", YOL_METINLERI.konusmaOzeti("12:00", "ETM-X", "10", "20", "3")],
    ["konuşma becerileri", YOL_METINLERI.beceriler("BCR-X")],
    ["ham istem", YOL_METINLERI.hamPrompt],
    ["ham yanıt", YOL_METINLERI.hamYanit],
  ] as const;
}

test("webview nöbeti: iki kartın bastığı yüzey metinlerinde süzgeç sonrası emoji SIFIRDIR", () => {
  govdeBellegiBosalt();
  for (const [ad, metin] of kartYuzeyMetinleri()) {
    const cevrilmis = aileyeCevir(metin, govdeOku);
    const kalan = [...cevrilmis.matchAll(/\p{Extended_Pictographic}/gu)].map((m) => m[0]);
    assert.deepEqual(kalan, [],
      `webview nöbeti: "${ad}" yüzeyinde ${JSON.stringify(kalan)} işareti aileye çevrilemedi — ` +
      "ARAYUZ_ISARETI çizelgesine karşılığını ekle (ailede yoksa önce simgeyi çiz)");
  }
});

test("webview nöbeti MUTASYONLA KANITLI: çizelgeden düşen işaret yüzeyde ÇIPLAK kalır ve nöbet düşer", () => {
  govdeBellegiBosalt();
  // ① Taban: koni kartının 'görev' başlığı süzgeçten emojisiz çıkar.
  const baslik = YOL_METINLERI.alan("görev");
  assert.ok(/\p{Extended_Pictographic}/u.test(baslik),
    "mutasyon kanıtı: taban metin bir işaret taşımalı, yoksa nöbet boşa ölçer");
  assert.ok(!/\p{Extended_Pictographic}/u.test(aileyeCevir(baslik, govdeOku)),
    "mutasyon kanıtı: taban süzgeçten emojisiz çıkmalı");

  // ② Mutasyon: çizelgeyi taklit eden bir süzgeç, o işareti TANIMASIN.
  //    aileyeCevir çizelgeyi modül düzeyinde okuduğu için mutasyon burada
  //    çizelgenin KENDİSİ üzerinden ölçülür: karşılığı olmayan bir işaret
  //    dokunulmadan geçmelidir — sessizce SİLİNMEMELİDİR, çünkü silinen işaret
  //    nöbetten de kaçar ve yüzey sessizce bozulur.
  const tanimsiz = "🦖";
  assert.equal(aileyeCevir(`${tanimsiz} deneme`, govdeOku), `${tanimsiz} deneme`,
    "mutasyon kanıtı: çizelgede karşılığı olmayan işaret sessizce silindi — kayıp işaret nöbetten kaçar");

  // ③ Kapsam kanıtı: çizelgedeki HER işaret gerçekten değişiyor mu?
  for (const isaret of Object.keys(ARAYUZ_ISARETI)) {
    const cikti = aileyeCevir(isaret, govdeOku);
    assert.ok(cikti.startsWith("<svg "),
      `mutasyon kanıtı: "${isaret}" işareti süzgeçten SVG olarak çıkmadı — çizelge satırı ölü`);
  }
});
