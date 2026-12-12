// ═══════════════════════════════════════════════════════════════════════════
// panel-kipi.test.ts — 🧪 PANEL KİPİ EŞİTLİK NÖBETİ (PRF-PK-A04 · mutasyon kanıtlı)
//
//   Denetçinin şartı tek cümledir: panel kipinin akışı, tam kipin panel
//   üreticileriyle süzülmüş akışıyla birebir olmadıkça teslim sayılmaz.
//   Nöbet yedi alanı karşılaştırır (kimlik, düzey, dosya, konum, mesaj, öneri,
//   köken) ve ayrıca tanının bütün alanlarını JSON olarak eşler. İki mutasyon
//   nöbetin kör olmadığını gösterir: ilandan bir panel üreticisi düşürülünce ve
//   yalnız komut satırına ayrılmış bir üretici panele alınınca nöbet kırmızıdır.
//
//   Program enjeksiyonu (PRF-PK-A03) aynı dosyada ölçülür: enjekte yol disk
//   yoluyla birebirdir ve enjekte edilen kaynak diskteki metnin yerine geçer.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { denetimKos, type DenetimSonucu, type DenetimSecenek } from "../src/denetim.ts";
import { diskTara, mevsimNormalize, programlariYukle, programYukuKur, type ProgramGirdisi } from "../src/denetci.ts";
import { KAPI_KAPSAMI, panelCaprazUreticiKumesi, type KapiGirdisi } from "../src/kapi-kapsami.ts";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import type { Program } from "../src/sozdizim.ts";

const SNF_YOL = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const MOTOR_KOKU = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/+$/, "");
const ORNEK = join(MOTOR_KOKU, "ogreti/ornek/altin_yol");
const TEMEL: DenetimSecenek = { snfYol: SNF_YOL, bugun: "2026-12-12", tamListe: true, kirikDosyayiAtla: true };

/** Yedi alan ve köken; ek olarak tanının tamamı (yedi alanın dışında kalan bir fark da kaçmasın). */
function satirlar(s: DenetimSonucu, suzgec?: ReadonlySet<string>): string[] {
  const cikti: string[] = [];
  for (const r of s.akis) {
    for (const t of r.tanilar) {
      const koken = s.koken.get(t);
      if (suzgec && !(koken !== undefined && suzgec.has(koken))) continue;
      cikti.push(JSON.stringify({
        kimlik: t.kod, duzey: t.duzey, dosya: r.dosya, konum: [t.satir, t.sutun],
        mesaj: t.mesaj, oneri: t.oneri ?? null, koken: koken ?? null, tani: t,
      }));
    }
  }
  return cikti;
}

const uretimSayilari = (s: DenetimSonucu): Map<string, number> => {
  const say = new Map<string, number>();
  for (const r of s.akis) for (const t of r.tanilar) {
    const u = s.koken.get(t);
    if (u !== undefined) say.set(u, (say.get(u) ?? 0) + 1);
  }
  return say;
};

const panelsiz = (ilan: readonly KapiGirdisi[], uretici: string): KapiGirdisi[] =>
  ilan.map((g) => g.uretici === uretici ? { ...g, yuzeyler: g.yuzeyler.filter((y) => y !== "panel") } : g);
const panelli = (ilan: readonly KapiGirdisi[], uretici: string): KapiGirdisi[] =>
  ilan.map((g) => g.uretici === uretici ? { ...g, yuzeyler: [...g.yuzeyler, "panel"] } : g);

for (const [ad, kok] of [["örnek çalışma alanı", ORNEK], ["motorun kendi deposu", MOTOR_KOKU]] as const) {
  test(`eşitlik (${ad}): panel kipinin akışı tam kipin süzülmüş akışıyla birebirdir`, () => {
    const kume = panelCaprazUreticiKumesi();
    const tam = denetimKos(kok, TEMEL);
    const panel = denetimKos(kok, { ...TEMEL, yuzey: "panel" });
    const beklenen = satirlar(tam, kume);
    assert.ok(beklenen.length > 0, "fikstür panel tanısı üretmeli; boş akış eşitliği hiçbir şey kanıtlamaz");
    assert.deepEqual(satirlar(panel), beklenen);
    // Atlanan üretici tanı üretmez ve köken haritasına girmez.
    for (const u of uretimSayilari(panel).keys()) assert.ok(kume.has(u), `${u} panel kipinde koşmamalıydı`);
    const atlanan = [...uretimSayilari(tam).keys()].filter((u) => !kume.has(u));
    assert.ok(atlanan.length > 0, "tam kipte en az bir panel dışı üretici tanı basmalı; yoksa atlama ölçülmez");
  });
}

test("tam kip varsayılandır: yüzey verilmeyen çağrı komut satırına ayrılmış üreticileri de koşar", () => {
  const tam = denetimKos(ORNEK, TEMEL);
  const kume = panelCaprazUreticiKumesi();
  assert.ok([...uretimSayilari(tam).keys()].some((u) => !kume.has(u)));
  assert.equal(tam.tamKosum, true);
});

test("mutasyon 1: ilandan bir panel üreticisi düşürülünce nöbet kırmızıya döner", () => {
  const tam = denetimKos(ORNEK, TEMEL);
  const kume = panelCaprazUreticiKumesi();
  const beklenen = satirlar(tam, kume);
  const kurban = [...uretimSayilari(tam).keys()].find((u) => kume.has(u));
  assert.ok(kurban, "mutasyon için tanı basan bir panel üreticisi gerekir");
  const mutant = denetimKos(ORNEK, { ...TEMEL, yuzey: "panel", ilan: panelsiz(KAPI_KAPSAMI, kurban) });
  assert.notDeepEqual(satirlar(mutant), beklenen, `${kurban} düşünce eşitlik bozulmalıydı`);
  assert.ok(!uretimSayilari(mutant).has(kurban));
});

test("mutasyon 2: komut satırına ayrılmış bir üretici panele alınınca nöbet kırmızıya döner", () => {
  const tam = denetimKos(ORNEK, TEMEL);
  const kume = panelCaprazUreticiKumesi();
  const beklenen = satirlar(tam, kume);
  const kurban = "olgunlukOnayiTanilari";
  assert.ok(!kume.has(kurban), `${kurban} bugün yalnız komut satırında olmalı`);
  assert.ok((uretimSayilari(tam).get(kurban) ?? 0) > 0, "örnek çalışma alanı bu üreticiden tanı basmalı");
  const mutant = denetimKos(ORNEK, { ...TEMEL, yuzey: "panel", ilan: panelli(KAPI_KAPSAMI, kurban) });
  assert.notDeepEqual(satirlar(mutant), beklenen, `${kurban} panele alınınca eşitlik bozulmalıydı`);
  assert.ok((uretimSayilari(mutant).get(kurban) ?? 0) > 0);
});

// ── PRF-PK-A03 · program enjeksiyonu ───────────────────────────────────────

function diskGirdileri(kok: string, degistir?: (etiket: string, kaynak: string) => string): ProgramGirdisi[] {
  return diskTara(kok).girdiler.filter((g) => g.tur === "dosya" && g.yol.endsWith(".sar")).map((g) => {
    const kaynak = (degistir ?? ((_e: string, k: string) => k))(g.yol, readFileSync(join(kok, g.yol), "utf8"));
    let program;
    try { program = ayristir(belirtecle(kaynak)); } catch { program = undefined; }
    return { etiket: g.yol, kaynak, program };
  });
}

test("enjeksiyon: kurucu disk yükleyicisiyle aynı yükü verir", () => {
  const disk = programlariYukle(ORNEK);
  const enj = programYukuKur(diskGirdileri(ORNEK));
  assert.deepEqual([...enj.programlar.keys()].sort(), [...disk.programlar.keys()].sort());
  assert.deepEqual([...enj.muaflar].sort(), [...disk.muaflar].sort());
  assert.deepEqual(enj.hatalar, disk.hatalar);
  assert.deepEqual([...enj.hamlar].sort(), [...disk.hamlar].sort());
});

for (const [ad, kok] of [["örnek çalışma alanı", ORNEK], ["motorun kendi deposu", MOTOR_KOKU]] as const) {
  test(`enjeksiyon (${ad}): enjekte yolun akışı disk yoluyla birebirdir, tam ve panel kipte`, () => {
    for (const ek of [{}, { yuzey: "panel" as const }]) {
      const disk = denetimKos(kok, { ...TEMEL, ...ek });
      const enj = denetimKos(kok, { ...TEMEL, ...ek, yuklu: programYukuKur(diskGirdileri(kok)) });
      assert.deepEqual(satirlar(enj), satirlar(disk));
      assert.deepEqual(enj.kirikDosyalar, disk.kirikDosyalar);
    }
  });
}

test("enjeksiyon: verilen kaynak diskteki metnin yerine geçer (.sar dosyaları yeniden okunmaz)", () => {
  // Bir dosyayı yalnız bellekte bozarız: disk yolu temiz kalır, enjekte yol kırık dosyayı görür.
  const girdiler = diskGirdileri(ORNEK);
  const hedef = girdiler.find((g) => g.etiket.includes("/") && !g.kaynak.includes("bilerek-hatalı"));
  assert.ok(hedef);
  const bozuk = girdiler.map((g) => g === hedef ? { etiket: g.etiket, kaynak: `${g.kaynak}\n)(` } : g);
  const disk = denetimKos(ORNEK, TEMEL);
  const enj = denetimKos(ORNEK, { ...TEMEL, yuklu: programYukuKur(bozuk) });
  assert.equal(disk.kirikDosyalar, undefined);
  assert.deepEqual(enj.kirikDosyalar?.map((k) => k.etiket), [hedef.etiket]);
});

test("enjeksiyon: dış giriş dosyasıyla birlikte verilemez", () => {
  const giris = diskTara(ORNEK).girdiler.find((g) => g.tur === "dosya" && g.yol.endsWith("_anadizin.sar"));
  assert.ok(giris);
  assert.throws(() => denetimKos(ORNEK, { ...TEMEL, anaYolu: join(ORNEK, giris.yol), yuklu: programYukuKur([]) }), /anaYolu/);
});

// ── PRF-PK-B01 · turun kaynağı ─────────────────────────────────────────────
// Eklenti turu açık belgelerin metnini ve zaten ayrıştırıp mevsim çevriminden
// geçirdiği ağaçları `turKaynagi` ile verir. Evren yine diskin taramasıdır.

/** Eklenti turunun yaptığını taklit eder: her dosyayı ayrıştırır, mevsim çevrimini uygular. */
function turHaritasi(kok: string): Map<string, { kaynak: string; program?: Program }> {
  const harita = new Map<string, { kaynak: string; program?: Program }>();
  const programlar = new Map<string, Program>();
  for (const g of diskTara(kok).girdiler) {
    if (g.tur !== "dosya" || !g.yol.endsWith(".sar")) continue;
    const tamYol = join(kok, g.yol);
    const kaynak = readFileSync(tamYol, "utf8");
    let program: Program | undefined;
    try { program = ayristir(belirtecle(kaynak)); } catch { program = undefined; }
    if (program) programlar.set(tamYol, program);
    harita.set(tamYol, { kaynak, program });
  }
  mevsimNormalize(programlar);
  return harita;
}

for (const [ad, kok] of [["örnek çalışma alanı", ORNEK], ["motorun kendi deposu", MOTOR_KOKU]] as const) {
  test(`tur kaynağı (${ad}): turun ağaçlarıyla panel akışı disk yoluyla birebir, ağaçlar ikinci turda da aynı akışı verir`, () => {
    const disk = denetimKos(kok, { ...TEMEL, yuzey: "panel" });
    const harita = turHaritasi(kok);
    const sorulan: string[] = [];
    const turKaynagi = (tamYol: string): { kaynak: string; program?: Program } | undefined => { sorulan.push(tamYol); return harita.get(tamYol); };
    const ilk = denetimKos(kok, { ...TEMEL, yuzey: "panel", turKaynagi });
    assert.deepEqual(satirlar(ilk), satirlar(disk));
    assert.ok(sorulan.length > 0 && sorulan.every((y) => harita.has(y)), "işlev yalnız diskteki .sar yolları için sorulur");
    const ikinci = denetimKos(kok, { ...TEMEL, yuzey: "panel", turKaynagi });
    assert.deepEqual(satirlar(ikinci), satirlar(disk), "denetim turun ağaçlarını kalıcı biçimde değiştirmez");
  });
}

test("tur kaynağı: işlevin metni diskteki metnin yerine geçer, vermediği dosya diskten okunur", () => {
  const harita = turHaritasi(ORNEK);
  const hedef = [...harita].find(([y, v]) => y.slice(ORNEK.length + 1).includes("/") && !v.kaynak.includes("bilerek-hatalı"));
  assert.ok(hedef);
  const [hedefYol, hedefDeger] = hedef;
  const bozuk = denetimKos(ORNEK, { ...TEMEL, yuzey: "panel", turKaynagi: (y) => y === hedefYol ? { kaynak: `${hedefDeger.kaynak}\n)(` } : undefined });
  assert.deepEqual(bozuk.kirikDosyalar?.map((k) => join(ORNEK, k.etiket)), [hedefYol]);
  const bos = denetimKos(ORNEK, { ...TEMEL, yuzey: "panel", turKaynagi: () => undefined });
  assert.deepEqual(satirlar(bos), satirlar(denetimKos(ORNEK, { ...TEMEL, yuzey: "panel" })));
});

// ── PRF-PK-A06 · panel kipinde güvenlik üreticileri ───────────────────────
// Panel kipi yalnız komut satırına ayrılmış üreticileri atlar. Güvenlik
// incelemesinin hükmü (gerekçeler PR'da ve #10 kaydında):
//   - açık-gizli sınır nöbeti (`stratejiTanilari`, STR-3 kapalı ürün sızıntısı)
//     ve gizli bağımlılık nöbeti (`gizliBagimlilikTanilari`) panel ilanındadır
//     ve panel kipinde KOŞAR;
//   - atlanan on üreticinin hiçbiri güvenlik üreticisi değildir (olgunluk,
//     açık adım ve hatırlatıcı gösterimi, yapı ve ad biçimi, dil, kullanılmayan
//     tip, terfi kanıtı, doğuş eksikliği).
// Atlanan küme sabitlenir: ilana yeni bir yalnız-komut-satırı üretici girerse
// nöbet kırmızıdır ve yeni üretici aynı güvenlik incelemesinden geçer.
const ATLANAN_INCELENMIS = [
  "acikAdimGosterimi", "acikAdimTanilari", "acikHatirlaticiGosterimi", "adAyraciTanilari", "dilTanilari",
  "dogusEksikTanilari", "kullanimsizTipTanilari", "olgunlukOnayiTanilari", "tekCocukTanilari", "terfiKanitiTanilari",
];

test("PRF-PK-A06: güvenlik nöbetleri panel kipinde koşar, atlanan küme incelenmiş listeyle aynıdır", () => {
  const panel = panelCaprazUreticiKumesi();
  for (const u of ["stratejiTanilari", "gizliBagimlilikTanilari"]) assert.ok(panel.has(u), `${u} panel kipinden düştü`);
  const atlanan = KAPI_KAPSAMI.filter((g) => !g.yuzeyler.includes("panel")).map((g) => g.uretici).sort();
  assert.deepEqual(atlanan, ATLANAN_INCELENMIS, "panelden atlanan üretici kümesi değişti: güvenlik incelemesi yenilenmeli");
});
