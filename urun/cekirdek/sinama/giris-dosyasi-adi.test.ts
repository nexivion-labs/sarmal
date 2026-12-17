// ═══════════════════════════════════════════════════════════════════════════
// giris-dosyasi-adi.test.ts — 🚪 CDL-ENTRY-A01 · İngilizce Giriş Dosyası Adı (MIM-3)
//
//   Bir varlığın giriş dosyası bugün `<varlık>_anadizin.sar` adını taşır ve
//   eski `ana.sar` adı da tanınır. Adım, motorun aynı girişi `<varlık>_main.sar`
//   adıyla da tanımasını ve ad ölçütünün çekirdekte tek bir yerde yaşamasını
//   ister. Bu süit hükmü davranış üzerinden ölçer: her yüzey dışa açık bir
//   işlevle ya da denetimin kendi çıktısıyla sorulur, hiçbir iç yardımcıya
//   bağlanılmaz; böylece üretici çözücünün iç yapısını serbestçe seçebilir.
//
//   Ölçülen dokuz yüzey ve bugün adı ölçen satırları (dc50c6e tabanı):
//     ① giriş çözümü           denetci.ts anadizinBul (aday süzme, sıralama, ana.sar)
//     ② dış giriş yüklemesi    denetci.ts programlariYukle (--ana verilince ikinci yükleme yok)
//     ③ varlık sınırı          denetci.ts GIRIS_DOSYASI → varlikSinirlari
//     ④ kök devri              dag.ts projeKokleri
//     ⑤ varlık adı             kimlik.ts varlikAdi
//     ⑥ çatı rafının Projesi   kimlik.ts catiIlaniProjeleri
//     ⑦ çatı kardeşleri        kimlik.ts anadizinProgramlari → catiKardesleri
//     ⑧ ŞEF proje kökü         sef.ts projeKokuBul → referansDosyalariniDogrula
//     ⑨ yayın paketi koruması  uzak/indeks-uret.ts girisMi → disGirisler
//
//   Hüküm kümeleri: (a) denetim eşdeğerliği, (b) yüzey başına tanınma,
//   (c) mühür ve dış giriş, (d) öncelik sırası, (e) geriye uyum. (b) ile (e)
//   aynı gövdeyle üç adlandırma için koşar; `_main.sar` dalı bugün kırmızı,
//   `_anadizin.sar` ve `ana.sar` dalları bugün yeşil olmak zorundadır. Bir
//   geriye uyum dalı kırmızı yanarsa kusur sınamadadır, üretimde değildir.
//
//   Yalıtım: yayın paketi üreticisi içe alındığı anda süreci uzak kipe geçirir
//   ve uzak kip denetimin git yolunu kapatır. Bu yüzden ⑨ ayrı bir alt süreçte
//   ölçülür ve aynı dosyadaki denetim hükümleri o kipten etkilenmez.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { belirtecle } from "../src/belirtec.ts";
import { ayristir } from "../src/ayristirici.ts";
import { denetimKos } from "../src/denetim.ts";
import type { DenetimSonucu } from "../src/denetim.ts";
import { anadizinBul, programlariYukle, varlikSinirlari, yinelenenKodTanilari } from "../src/denetci.ts";
import { projeKokleri } from "../src/dag.ts";
import { projeKapsamlari, varlikAdi, catiIlaniProjeleri, catiKardesleri, kardesOnbelleginiTemizle } from "../src/kimlik.ts";
import { baglamMontajla, programHaritasi, referansDosyalariniDogrula } from "../src/sef.ts";
import { dogusYaz } from "../src/dogus.ts";

const SNF_YOL = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const INDEKS_URET = new URL("../src/uzak/indeks-uret.ts", import.meta.url).href;
const BUGUN = "2026-12-18";

// ── Adlandırma biçimleri ─────────────────────────────────────────────────────

interface Adlandirma {
  /** Sınama adında görünen biçim. */
  etiket: string;
  /** Verilen varlık için giriş dosyasının adı. */
  giris: (varlik: string) => string;
}
const MAIN: Adlandirma = { etiket: "_main.sar", giris: (v) => `${v}_main.sar` };
const ANADIZIN: Adlandirma = { etiket: "_anadizin.sar", giris: (v) => `${v}_anadizin.sar` };
/** Eski ad varlık adını taşımaz; fikstür klasörleri bu yüzden varlığın adıyla açılır. */
const ANA: Adlandirma = { etiket: "ana.sar", giris: () => "ana.sar" };

// ── Fikstür yardımcıları ─────────────────────────────────────────────────────

/** Geçici bir kap açar; varlık kökleri bu kabın içinde varlığın adıyla doğar. */
const kap = (): string => mkdtempSync(join(tmpdir(), "sarmal-giris-adi-"));
function yaz(kok: string, yol: string, icerik: string): void {
  mkdirSync(dirname(join(kok, yol)), { recursive: true });
  writeFileSync(join(kok, yol), icerik, "utf8");
}
const kos = (kok: string): DenetimSonucu => denetimKos(kok, { snfYol: SNF_YOL, bugun: BUGUN, tamListe: true });

/** `ana-yok` tanısı: koşulan dizine bağlı `kural-ihlali` ve yarıda kalmış koşum. */
const anaYokVar = (s: DenetimSonucu, kok: string): boolean =>
  !s.tamKosum && s.akis.some((r) => r.dosya === kok && r.tanilar.some((t) => t.kod === "kural-ihlali"));

/** Doğuş paketinin gerçek ağacını kurar ve giriş dosyasını istenen ada taşır. */
function dogusAgaci(kapDizini: string, ad: Adlandirma): string {
  const kok = join(kapDizini, "ornek");
  dogusYaz(kok, "ornek", BUGUN, "proje");
  const hedef = ad.giris("ornek");
  if (hedef !== "ornek_anadizin.sar") renameSync(join(kok, "ornek_anadizin.sar"), join(kok, hedef));
  return kok;
}

/** Denetim akışının dosyadan bağımsız tanı imzası: kimlik ve düzey, sıralı çoklu küme. */
const imza = (s: DenetimSonucu): string[] =>
  s.akis.flatMap((r) => r.tanilar.map((t) => `${t.kod}\t${t.duzey}`)).sort();
/** Giriş dosyasının adını eşitleyerek dosya bağlı imza üretir. */
const dosyaliImza = (s: DenetimSonucu, giris: string): string[] =>
  s.akis.flatMap((r) => r.tanilar.map((t) => `${r.dosya === giris ? "<giriş>" : r.dosya}\t${t.kod}\t${t.duzey}`)).sort();

const projeKaynagi = (kod: string, ne = "Sınama projesi."): string =>
  `Proje( kod: ${kod}, ad: "${kod}", ne: "${ne}" ) { Takım( kod: TAKIM-${kod}, ne: "Projenin takımı." ) }\n`;
const catiKaynagi = (kitapliklar: Array<[string, string]>): string =>
  `ÇalışmaAlanı( kod: CAL-CATI, ad: "Çatı", ne: "Kardeş projeleri saran çatı." ) {\n`
  + kitapliklar.map(([kod, yol]) => `  Kitaplık( kod: ${kod}, yol: "${yol}", ne: "Kardeş proje." )\n`).join("")
  + "}\n";

// ═══════════════════════════════════════════════════════════════════════════
// (a) Denetim eşdeğerliği — `_main.sar` kökü `_anadizin.sar` köküyle aynı hükmü alır
// ═══════════════════════════════════════════════════════════════════════════

test("a) kökünde yalnız ornek_main.sar bulunan doğuş ağacında denetim ana-yok basmaz ve tam koşar", () => {
  const k = kap();
  try {
    const kok = dogusAgaci(k, MAIN);
    const s = kos(kok);
    assert.equal(anaYokVar(s, kok), false, `ana-yok basıldı: ${JSON.stringify(s.akis.map((r) => [r.dosya, r.tanilar.map((t) => t.kod)]))}`);
    assert.equal(s.tamKosum, true, "giriş tanındığında denetim tam koşmalı");
    assert.equal(s.anaEtiket, "ornek_main.sar", "denetim girişi kendi adıyla anmalı");
  } finally { rmSync(k, { recursive: true, force: true }); }
});

test("a) aynı içerikli ornek_main.sar ve ornek_anadizin.sar kökleri aynı tanı kimliklerini aynı düzeylerde üretir", () => {
  const k = kap();
  try {
    const anadizin = kos(dogusAgaci(join(k, "anadizin"), ANADIZIN));
    const main = kos(dogusAgaci(join(k, "main"), MAIN));
    assert.equal(anadizin.tamKosum, true, "taban ağaç tam koşmalı (sınamanın kendi ön koşulu)");
    assert.deepEqual(imza(main), imza(anadizin), "tanı kimlikleri ve düzeyleri ayrıştı");
    assert.deepEqual(dosyaliImza(main, "ornek_main.sar"), dosyaliImza(anadizin, "ornek_anadizin.sar"),
      "tanılar aynı dosyalara bağlanmalı");
    assert.deepEqual([main.cikis, main.toplamHata, main.toplamUyari], [anadizin.cikis, anadizin.toplamHata, anadizin.toplamUyari],
      "çıkış kodu ve özet sayıları ayrıştı");
  } finally { rmSync(k, { recursive: true, force: true }); }
});

// ═══════════════════════════════════════════════════════════════════════════
// (b) `_main.sar` yüzey başına tanınır · (e) aynı gövde eski iki adla bugünkü gibi çalışır
// ═══════════════════════════════════════════════════════════════════════════

function yuzeyHukumleri(ad: Adlandirma, onEk: string): void {
  test(`${onEk} · ${ad.etiket} · ① giriş çözümü girişi bulur ve denetim ana-yok basmaz`, () => {
    const k = kap();
    try {
      const kok = join(k, "ornek");
      yaz(kok, ad.giris("ornek"), projeKaynagi("PRJ-ORNEK"));
      assert.equal(anadizinBul(kok), join(kok, ad.giris("ornek")));
      assert.equal(anaYokVar(kos(kok), kok), false, "giriş tanınmalı");
    } finally { rmSync(k, { recursive: true, force: true }); }
  });

  test(`${onEk} · ${ad.etiket} · ⑤ varlık adı girişten 'ornek' olarak çözülür`, () => {
    const k = kap();
    try {
      const kok = join(k, "ornek");
      yaz(kok, ad.giris("ornek"), projeKaynagi("PRJ-ORNEK"));
      yaz(kok, "is/plan/plan.sar", `Blok( kod: BLK-ORNEK, ne: "Varlık adı sınaması." )\n`);
      assert.equal(varlikAdi(join(kok, "is/plan/plan.sar")), "ornek");
    } finally { rmSync(k, { recursive: true, force: true }); }
  });

  test(`${onEk} · ${ad.etiket} · ③ varlık sınırı alt dizindeki girişte çizilir ve iki varlığın aynı kodu çakışma sayılmaz`, () => {
    const sinir = varlikSinirlari([ad.giris("ornek"), "is/plan/plan.sar", `alt/${ad.giris("alt")}`, "alt/is/plan.sar"]);
    assert.equal(sinir.get("alt/is/plan.sar"), "alt", "alt dizindeki dosya kendi varlığına bağlanmalı");
    assert.equal(sinir.get(`alt/${ad.giris("alt")}`), "alt");
    assert.equal(sinir.get("is/plan/plan.sar"), "", "kökteki dosya kök varlıkta kalmalı");
    const blok = ayristir(belirtecle(`Blok( kod: BLK-ORTAK, ne: "İki varlıkta aynı ad." )\n`));
    const giris = ayristir(belirtecle(projeKaynagi("PRJ-X")));
    const iki = new Map([[`a/${ad.giris("a")}`, giris], ["a/plan.sar", blok], [`b/${ad.giris("b")}`, giris], ["b/plan.sar", blok]]);
    assert.deepEqual(yinelenenKodTanilari(iki).map((t) => t.tani.kod).filter((k) => k === "yinelenen-kod"), [],
      "iki ayrı varlığın aynı kodu yinelenen kod sayılmamalı");
  });

  test(`${onEk} · ${ad.etiket} · ④ alt dizindeki Proje kökü çatı kökünden devredilir`, () => {
    const k = kap();
    try {
      const cati = join(k, "cati");
      yaz(cati, ad.giris("cati"), catiKaynagi([["KTP-ALT", "alt/"]]));
      yaz(cati, `alt/${ad.giris("alt")}`, projeKaynagi("PRJ-ALT"));
      yaz(cati, "alt/is/plan/plan.sar", `Blok( kod: BLK-ALT, ne: "Alt projenin işi." )\n`);
      const kapsamlar = projeKapsamlari(programlariYukle(cati).programlar);
      assert.deepEqual(projeKokleri(kapsamlar).map((x) => x.kod), ["PRJ-ALT"]);
      // Saf yüz: disk dışından verilen kapsam listesi de aynı hükmü alır.
      const kapsam = (kod: string, dosya: string) => ({ kod, dosya, onek: dosya.slice(0, dosya.lastIndexOf("/") + 1) });
      assert.deepEqual(projeKokleri([kapsam("PRJ-KOK", ad.giris("kok")), kapsam("PRJ-DIS", `dis/${ad.giris("dis")}`)]).map((x) => x.kod),
        ["PRJ-DIS"], "koşulan kökün kendisi devredilmez, alt dizindeki giriş devredilir");
    } finally { rmSync(k, { recursive: true, force: true }); }
  });

  test(`${onEk} · ${ad.etiket} · ⑧ ŞEF çatıdan çağrıldığında referans yolunu proje kökünden çözer`, () => {
    const k = kap();
    try {
      const kok = join(k, "ornek");
      yaz(kok, ad.giris("ornek"), `Proje( kod: PRJ-SEF, ne: "uydurma proje" )\n`);
      yaz(kok, "referans/sayfa.png", "x");
      yaz(kok, "is/plan/plan.sar", String.raw`
Mockup( kod: MOK-GRS, dosya: "referans/sayfa.png", ne: "diskte olan görsel" )
Katman( kod: KAT-GRS, kullanır: TEK-GRS ){
  Adım( kod: ADM-GRS, görev: "görseli karşılaştır", referans: [ MOK-GRS ] )
}`);
      const paket = referansDosyalariniDogrula(baglamMontajla(programHaritasi(k), "ADM-GRS")!, k);
      const r = paket.referansDosyalari!.find((d) => d.kod === "MOK-GRS")!;
      assert.equal(r.mutlak, join(kok, "referans", "sayfa.png"), "yol proje köküne göre çözülmeli, çağrı dizinine göre değil");
      assert.equal(r.diskte, true);
    } finally { rmSync(k, { recursive: true, force: true }); }
  });

  test(`${onEk} · ${ad.etiket} · ⑦ çatı kardeş kökün Proje kodunu çözer`, () => {
    const k = kap();
    try {
      const cati = join(k, "cati");
      yaz(cati, ad.giris("cati"), catiKaynagi([["KTP-B", "proje_b/"]]));
      yaz(cati, `proje_b/${ad.giris("proje_b")}`, projeKaynagi("PRJ-B"));
      kardesOnbelleginiTemizle();
      assert.deepEqual(catiKardesleri(join(cati, "proje_b")).map((x) => [x.kod, x.kok]), [["PRJ-B", join(cati, "proje_b")]]);
    } finally {
      rmSync(k, { recursive: true, force: true });
      kardesOnbelleginiTemizle();
    }
  });

  test(`${onEk} · ${ad.etiket} · ⑥ çatı ilanının rafı o klasörün Proje kökünü taşır`, () => {
    const k = kap();
    try {
      const cati = join(k, "cati");
      yaz(cati, ad.giris("cati"), catiKaynagi([["KTP-A", "a/"]]));
      yaz(cati, `a/${ad.giris("a")}`, projeKaynagi("PRJ-A"));
      const dosya = join(cati, ad.giris("cati"));
      const harita = catiIlaniProjeleri(dosya, ayristir(belirtecle(readFileSync(dosya, "utf8"))));
      assert.deepEqual([...harita].map(([raf, b]) => `${raf}→${b.map((x) => x.proje).join(",")}`), ["KTP-A→PRJ-A"]);
    } finally { rmSync(k, { recursive: true, force: true }); }
  });

  test(`${onEk} · ${ad.etiket} · ⑨ yayın paketi koruması üstteki ve kardeşteki girişi bulur`, () => {
    const k = kap();
    try {
      const kok = join(k, "depo");
      yaz(kok, ad.giris("depo"), "");
      mkdirSync(join(kok, "alt"), { recursive: true });
      assert.deepEqual(disGirislerAltSurecte(kok).filter((y) => y.startsWith(k)), [], "kökün kendi girişi sayılmaz");
      yaz(k, `kardes/${ad.giris("kardes")}`, "");
      yaz(k, ad.giris("cati"), "");
      assert.deepEqual(disGirislerAltSurecte(kok).filter((y) => y.startsWith(k)).sort(),
        [join(k, ad.giris("cati")), join(k, "kardes", ad.giris("kardes"))].sort());
    } finally { rmSync(k, { recursive: true, force: true }); }
  });
}

/** ⑨ alt süreçte ölçülür: üretici içe alındığında süreç uzak kipe geçer (bkz. başlık). */
function disGirislerAltSurecte(kok: string): string[] {
  const kod = `import { disGirisler } from ${JSON.stringify(INDEKS_URET)};\n`
    + "process.stdout.write(JSON.stringify(disGirisler(process.argv[1])));\n";
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", kod, kok], { encoding: "utf8" });
  assert.equal(r.status, 0, `alt süreç düştü: ${r.stderr}`);
  return JSON.parse(r.stdout.trim().split("\n").pop() ?? "[]") as string[];
}

yuzeyHukumleri(MAIN, "b) yeni ad");
yuzeyHukumleri(ANADIZIN, "e) geriye uyum");
yuzeyHukumleri(ANA, "e) geriye uyum");

// ═══════════════════════════════════════════════════════════════════════════
// (c) Mühür ve dış giriş
// ═══════════════════════════════════════════════════════════════════════════

test("c) mühürlü @ARSIV@_eski_main.sar canlı giriş sayılmaz; yanındaki canlı _main.sar seçilir", () => {
  const k = kap();
  try {
    const kok = join(k, "ornek");
    yaz(kok, "@ARSIV@_eski_main.sar", projeKaynagi("PRJ-ESKI"));
    assert.equal(anadizinBul(kok), undefined, "yalnız mühürlü giriş varken giriş bulunmamalı");
    assert.equal(anaYokVar(kos(kok), kok), true, "yalnız mühürlü giriş varken denetim ana-yok basmalı");
    yaz(kok, "yeni_main.sar", projeKaynagi("PRJ-YENI"));
    assert.equal(anadizinBul(kok), join(kok, "yeni_main.sar"), "mühürlü aday sıralamada önce gelse de canlı giriş seçilmeli");
    yaz(kok, "is/plan/plan.sar", `Blok( kod: BLK-M, ne: "Mühür sınaması." )\n`);
    assert.equal(varlikAdi(join(kok, "is/plan/plan.sar")), "yeni", "varlık adı mühürlü girişten türememeli");
  } finally { rmSync(k, { recursive: true, force: true }); }
});

test("c) dış giriş bayrağı verildiğinde dizindeki ornek_main.sar ikinci kez yüklenmez", () => {
  const k = kap();
  try {
    const kok = join(k, "ornek");
    yaz(kok, "ornek_main.sar", projeKaynagi("PRJ-ORNEK"));
    yaz(kok, "alt/alt_main.sar", projeKaynagi("PRJ-ALT"));
    yaz(k, "dis/dis_anadizin.sar", projeKaynagi("PRJ-DIS"));
    const { programlar } = programlariYukle(kok, join(k, "dis/dis_anadizin.sar"));
    assert.ok(programlar.has("ana.sar"), "dış giriş 'ana.sar' etiketiyle yüklenmeli");
    assert.equal(programlar.has("ornek_main.sar"), false, "dizinin kendi _main.sar girişi ikinci kez yüklendi");
    assert.ok(programlar.has("alt/alt_main.sar"), "alt dizindeki giriş dizinin kendi girişi değildir, yüklenmeye devam etmeli");
  } finally { rmSync(k, { recursive: true, force: true }); }
});

test("e) geriye uyum · dış giriş bayrağı verildiğinde dizindeki _anadizin.sar ve ana.sar ikinci kez yüklenmez", () => {
  const k = kap();
  try {
    for (const ad of ["ornek_anadizin.sar", "ana.sar"]) {
      const kok = join(k, ad.replace(/\W/g, "-"));
      yaz(kok, ad, projeKaynagi("PRJ-ORNEK"));
      yaz(k, "dis/dis_anadizin.sar", projeKaynagi("PRJ-DIS"));
      const { programlar } = programlariYukle(kok, join(k, "dis/dis_anadizin.sar"));
      assert.deepEqual([...programlar.keys()], ["ana.sar"], `${ad}: yalnız dış giriş yüklenmeli`);
    }
  } finally { rmSync(k, { recursive: true, force: true }); }
});

// ═══════════════════════════════════════════════════════════════════════════
// (d) Öncelik sırası — `_anadizin.sar` › `_main.sar` › `ana.sar`; sınıf içinde sıralama
// ═══════════════════════════════════════════════════════════════════════════

/** Verilen adlarla bir dizin kurar ve giriş çözümünün seçtiği adı döndürür. */
function secilen(adlar: string[]): string | undefined {
  const k = kap();
  try {
    for (const ad of adlar) yaz(k, ad, projeKaynagi(`PRJ-${ad.replace(/\W/g, "").toUpperCase()}`));
    const g = anadizinBul(k);
    return g === undefined ? undefined : g.slice(k.length + 1);
  } finally { rmSync(k, { recursive: true, force: true }); }
}

test("d) birinci basamak: _anadizin.sar, sıralamada önce gelen _main.sar adına karşı kazanır", () => {
  assert.equal(secilen(["a_main.sar", "z_anadizin.sar"]), "z_anadizin.sar");
});

test("d) ikinci basamak: _main.sar eski ana.sar adına karşı kazanır", () => {
  assert.equal(secilen(["ana.sar", "ornek_main.sar"]), "ornek_main.sar");
});

test("d) üçüncü basamak: iki _main.sar adından sıralamada önce gelen seçilir", () => {
  assert.equal(secilen(["b_main.sar", "a_main.sar"]), "a_main.sar");
});

test("d) geriye uyum: iki _anadizin.sar adından sıralamada önce gelen seçilir, ana.sar yalnız başına seçilir", () => {
  assert.equal(secilen(["b_anadizin.sar", "a_anadizin.sar"]), "a_anadizin.sar");
  assert.equal(secilen(["ana.sar"]), "ana.sar");
  assert.equal(secilen(["ana.sar", "z_anadizin.sar"]), "z_anadizin.sar");
});

test("d) varlık adı da aynı öncelikle çözülür: _anadizin.sar › _main.sar › ana.sar", () => {
  const k = kap();
  try {
    const kur = (klasor: string, adlar: string[]): string => {
      const kok = join(k, klasor);
      for (const ad of adlar) yaz(kok, ad, projeKaynagi("PRJ-AD"));
      yaz(kok, "is/plan.sar", `Blok( kod: BLK-AD, ne: "Varlık adı önceliği." )\n`);
      return join(kok, "is/plan.sar");
    };
    assert.equal(varlikAdi(kur("bir", ["a_main.sar", "z_anadizin.sar"])), "z", "_anadizin.sar _main.sar adına karşı kazanmalı");
    assert.equal(varlikAdi(kur("iki", ["ana.sar", "ornek_main.sar"])), "ornek", "_main.sar ana.sar adına karşı kazanmalı");
  } finally { rmSync(k, { recursive: true, force: true }); }
});

// ═══════════════════════════════════════════════════════════════════════════
// (e) Geriye uyum — öneksiz `main.sar` giriş SAYILMAZ
// ═══════════════════════════════════════════════════════════════════════════

test("e) öneksiz main.sar giriş sayılmaz: giriş çözümü, denetim, varlık adı, varlık sınırı ve kök devri onu tanımaz", () => {
  const k = kap();
  try {
    const kok = join(k, "ornek");
    yaz(kok, "main.sar", projeKaynagi("PRJ-ONEKSIZ"));
    yaz(kok, "is/plan.sar", `Blok( kod: BLK-ONEKSIZ, ne: "Öneksiz ad sınaması." )\n`);
    assert.equal(anadizinBul(kok), undefined);
    assert.equal(anaYokVar(kos(kok), kok), true, "öneksiz main.sar ile denetim ana-yok basmalı");
    assert.equal(varlikAdi(join(kok, "is/plan.sar")), undefined);
    assert.equal(varlikSinirlari(["alt/main.sar", "alt/is/plan.sar"]).get("alt/is/plan.sar"), "", "öneksiz ad varlık sınırı çizmemeli");
    assert.deepEqual(projeKokleri([{ kod: "PRJ-ALT", dosya: "alt/main.sar", onek: "alt/" }]), [], "öneksiz ad kök devretmemeli");
  } finally { rmSync(k, { recursive: true, force: true }); }
});

test("e) öneksiz main.sar giriş sayılmaz: ŞEF, çatı kardeşleri, çatı rafı ve yayın paketi koruması onu tanımaz", () => {
  const k = kap();
  try {
    const cati = join(k, "cati");
    yaz(cati, "cati_anadizin.sar", catiKaynagi([["KTP-B", "proje_b/"]]));
    yaz(cati, "proje_b/main.sar", projeKaynagi("PRJ-B"));
    kardesOnbelleginiTemizle();
    assert.deepEqual(catiKardesleri(join(cati, "proje_b")), [], "öneksiz main.sar kardeş kök doğurmamalı");
    const dosya = join(cati, "cati_anadizin.sar");
    assert.equal(catiIlaniProjeleri(dosya, ayristir(belirtecle(readFileSync(dosya, "utf8")))).size, 0, "öneksiz main.sar çatı rafına Proje bağlamamalı");

    const sef = join(k, "sef");
    yaz(sef, "ornek/main.sar", `Proje( kod: PRJ-SEF, ne: "uydurma proje" )\n`);
    yaz(sef, "ornek/referans/sayfa.png", "x");
    yaz(sef, "ornek/is/plan/plan.sar", String.raw`
Mockup( kod: MOK-ONS, dosya: "referans/sayfa.png", ne: "görsel" )
Katman( kod: KAT-ONS, kullanır: TEK-ONS ){
  Adım( kod: ADM-ONS, görev: "karşılaştır", referans: [ MOK-ONS ] )
}`);
    const paket = referansDosyalariniDogrula(baglamMontajla(programHaritasi(sef), "ADM-ONS")!, sef);
    assert.equal(paket.referansDosyalari!.find((d) => d.kod === "MOK-ONS")!.mutlak, join(sef, "referans", "sayfa.png"),
      "öneksiz main.sar proje kökü sayılmamalı; yol çağrı dizinine düşmeli");

    const yayin = join(k, "yayin");
    yaz(yayin, "depo/depo_anadizin.sar", "");
    yaz(yayin, "main.sar", "");
    yaz(yayin, "kardes/main.sar", "");
    assert.deepEqual(disGirislerAltSurecte(join(yayin, "depo")).filter((y) => y.startsWith(yayin)), [],
      "öneksiz main.sar yayın paketini durdurmamalı");
  } finally {
    rmSync(k, { recursive: true, force: true });
    kardesOnbelleginiTemizle();
  }
});
