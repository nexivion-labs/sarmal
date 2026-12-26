// ═══════════════════════════════════════════════════════════════════════════
// durumlar.test.ts — 📍 DURUMLAR YÜZEYİ NÖBETİ (YUZ-3.5 · UYM-DRM-A02)
//
//   ÖLÇÜLEN EKSİK. Durum kaydı, en çok okunan kayıt cinsi olduğu hâlde hiçbir
//   yüzeyi bulunmayan tek kayıt cinsiydi; nerede kalındığını okumak için dosya
//   ağacına inmek gerekiyordu. Yüzey Makinist ağacının bir üst düğümü olarak
//   doğdu ve bu dosya onun dört vaadini ölçer:
//     ① satırlar KAYNAKTAN türer (ayrışmış ağaçtan, alan uydurmadan),
//     ② sıra en yeni kayıttan eskiye doğrudur ve kararlıdır,
//     ③ satıra tıklamak kaydın kaynağındaki satırı açar,
//     ④ yüzey kaydı DÜZENLEYEMEZ.
//
//   DÖRDÜNCÜ VAAT BİR NÖBETLE KORUNUR (Adımın kabul ölçütü). Denetim saf bir
//   işlev olarak yazıldı ve mutasyon kaynakları üzerinde ayrıca koşturulur;
//   yüzeye yazım yolu ekleyen bir değişiklik denetimden geçemiyorsa iddia sahte
//   değildir.
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import { kabukSifirla, Uri } from "./kabuk-kur.ts";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import {
  DURUM_KAYDI_TIPI, ayirtEdiciEkler, durumGorunumu, durumKayitlariniTopla, durumParmakIzi, durumlariSirala,
  type DurumDugumu, type DurumSatiri,
} from "../src/durum-cekirdek.ts";
import { MAKINIST_GRUPLARI, type ProjeKimligi } from "../src/yuzey-cekirdek.ts";
import { EYLEM_KOMUTLARI, satirEylemleri } from "../src/panel-cekirdek.ts";
import {
  MAKINIST_METINLERI, YUZEY_ACIKLAMALARI, YUZEY_BOS_DURUM, durumAciklamasi, yuzeyDiliniAyarla,
} from "../src/yuzey-metinleri.ts";

// Kabuğu içeri alan modüller kanca kurulduktan SONRA yüklenir (kabuk-kur.ts).
const { Durumlar, durumlarKaydi, DURUM_SATIRI_BAGLAMI } = await import("../src/durumlar.ts");
const { MakinistAgaci } = await import("../src/makinist.ts");

const oku = (u: string): string => readFileSync(fileURLToPath(new URL(u, import.meta.url)), "utf8");
const EKLENTI_KOKU = fileURLToPath(new URL("..", import.meta.url));
const DURUMLAR_KAYNAK = oku("../src/durumlar.ts");
const CEKIRDEK_KAYNAK = oku("../src/durum-cekirdek.ts");
const EKLENTI_KAYNAK = oku("../src/eklenti.ts");

beforeEach(() => kabukSifirla());

// ── Fikstür ─────────────────────────────────────────────────────────────────

const ALFA: ProjeKimligi = { kod: "PRJ-ALFA", ad: "Alfa" };
const BETA: ProjeKimligi = { kod: "PRJ-BETA", ad: "Beta" };
const GAMA: ProjeKimligi = { kod: "PRJ-GAMA", ad: "Gama" };

const dugum = (p: Partial<DurumDugumu>): DurumDugumu => ({
  kod: "DRM-X", tarih: "", oturum: "", neredeyiz: "", sıradaki: "", satir: 1, sutun: 1, ...p,
});
const satir = (proje: ProjeKimligi, dosya: string, p: Partial<DurumDugumu>): DurumSatiri =>
  ({ proje, dosya, durum: dugum(p) });

const topla = (kaynak: string): DurumDugumu[] => durumKayitlariniTopla(ayristir(belirtecle(kaynak)).bildirimler);

// ── ① SATIRLAR KAYNAKTAN TÜRER ──────────────────────────────────────────────

test("durumlar: toplayıcı DurumKaydı düğümünün alanlarını kaynakta yazıldığı gibi okur", () => {
  const kayitlar = topla(
    `// başlık yorumu\n\n` +
    `DurumKaydı( kod: DRM-ORNEK, tarih: "2026-03-02", oturum: 7,\n` +
    `            neredeyiz: ILK-TASLAK-YAZILDI, sıradaki: GOZDEN-GECIRME-TURU ) {\n` +
    `  özet: """serbest anlatı"""\n` +
    `}\n`);
  assert.equal(kayitlar.length, 1);
  assert.deepEqual(kayitlar[0], {
    kod: "DRM-ORNEK", tarih: "2026-03-02", oturum: "7",
    neredeyiz: "ILK-TASLAK-YAZILDI", sıradaki: "GOZDEN-GECIRME-TURU", satir: 3, sutun: 1,
  });
});

test("durumlar: toplayıcı yalnız DurumKaydı tipini alır, yazılmamış alanı boş taşır ve hiçbir kaydı süzmez", () => {
  assert.equal(DURUM_KAYDI_TIPI, "DurumKaydı");
  const kayitlar = topla(
    `Fikir( kod: FKR-1, ne: "başka tip", durum: ham, dönüşTetikleyici: "bir gün" )\n` +
    `DurumKaydı( kod: DRM-BIR, tarih: "2026-01-05", neredeyiz: A, sıradaki: B )\n` +
    `DurumKaydı( kod: DRM-IKI, neredeyiz: C )\n`);
  assert.deepEqual(kayitlar.map((k) => k.kod), ["DRM-BIR", "DRM-IKI"], "başka tip listeye girmiş ya da bir kayıt düşmüş");
  assert.equal(kayitlar[0]!.oturum, "", "yazılmamış oturum alanına değer uydurulmuş");
  assert.deepEqual([kayitlar[1]!.tarih, kayitlar[1]!.sıradaki], ["", ""], "yazılmamış alan boş taşınmıyor");
});

// ── ② SIRA EN YENİDEN ESKİYE DOĞRUDUR ───────────────────────────────────────

test("durumlar: sıra en yeni kayıttan eskiye doğrudur; tarih eşitse büyük oturum üsttedir", () => {
  const girdi = [
    satir(ALFA, "/a/durum.sar", { tarih: "2026-01-10", oturum: "3" }),
    satir(BETA, "/b/durum.sar", { tarih: "2026-03-02", oturum: "9" }),
    satir(GAMA, "/g/durum.sar", { tarih: "2026-03-02", oturum: "12" }),
  ];
  const kopya = [...girdi];
  assert.deepEqual(durumlariSirala(girdi).map((k) => k.proje.ad), ["Gama", "Beta", "Alfa"]);
  assert.deepEqual(girdi, kopya, "sıralama girdiyi yerinde değiştirdi");
});

test("durumlar: tarihi yazılmamış ya da kanonik biçimde olmayan kayıt en üste çıkamaz", () => {
  const sirali = durumlariSirala([
    satir(ALFA, "/a/durum.sar", { tarih: "" }),
    satir(BETA, "/b/durum.sar", { tarih: "9 Mart 2026" }),
    satir(GAMA, "/g/durum.sar", { tarih: "2025-12-31" }),
  ]);
  assert.equal(sirali[0]!.proje.ad, "Gama", "biçimi bozuk tarih gerçek tarihin üstüne çıktı");
  assert.deepEqual(sirali.slice(1).map((k) => k.proje.ad), ["Alfa", "Beta"], "tarihsiz kayıtların sırası kararlı değil");
});

test("durumlar: aynı kayıtlar hangi sırayla gelirse gelsin aynı diziyi verir", () => {
  const a = satir(ALFA, "/a/durum.sar", { tarih: "2026-02-01", oturum: "4" });
  const b = satir(ALFA, "/a/ikinci.sar", { tarih: "2026-02-01", oturum: "4" });
  const c = satir(BETA, "/b/durum.sar", { tarih: "2026-02-01", oturum: "4" });
  const bir = durumParmakIzi(durumlariSirala([a, b, c]));
  assert.equal(durumParmakIzi(durumlariSirala([c, b, a])), bir);
  assert.equal(durumParmakIzi(durumlariSirala([b, c, a])), bir);
});

// ── ③ SATIR NE BASAR ────────────────────────────────────────────────────────

test("durumlar: satır Projenin adını, tarihi ve sıradaki işi kaynakta yazıldığı biçimde basar", () => {
  const g = durumGorunumu(satir(ALFA, "/a/is/durum/durum_devir.sar", {
    kod: "DRM-ALFA", tarih: "2026-03-02", oturum: "7", neredeyiz: "TASLAK-YAZILDI", sıradaki: "GOZDEN-GECIRME", satir: 11,
  }));
  assert.equal(g.etiket, "Alfa");
  assert.equal(g.aciklama, "2026-03-02 · GOZDEN-GECIRME");
  assert.deepEqual([g.dosya, g.satir], ["/a/is/durum/durum_devir.sar", 11]);
  for (const parca of ["Alfa", "DRM-ALFA", "2026-03-02", "7", "TASLAK-YAZILDI", "GOZDEN-GECIRME", "/a/is/durum/durum_devir.sar:11"]) {
    assert.ok(g.ipucu.includes(parca), `ipucunda "${parca}" yok`);
  }
});

test("durumlar: yazılmamış alan uydurulmaz, eksik olduğu iki dilde söylenir", () => {
  assert.equal(durumAciklamasi("", ""), "tarih yazılmamış · sıradaki iş yazılmamış");
  const bos = satir(ALFA, "/a/durum.sar", { kod: "" });
  assert.ok(durumGorunumu(bos).ipucu.includes("kimliksiz durum kaydı"));
  assert.ok(!/Oturum/.test(durumGorunumu(bos).ipucu), "yazılmamış oturum ipucunda boş bir hane olarak basılmış");
  yuzeyDiliniAyarla("en");
  try {
    assert.equal(durumAciklamasi("", ""), "no date written · no next step written");
    assert.ok(durumGorunumu(bos).ipucu.includes("not written"));
    assert.equal(MAKINIST_METINLERI.durumlar, "Status records", "İngilizce katalogda düğüm adı yok");
    assert.ok(YUZEY_BOS_DURUM.durumlar.includes("StatusRecord"), "İngilizce boş durum cümlesi tipin İngilizce adını söylemiyor");
  } finally {
    yuzeyDiliniAyarla("tr");
  }
  assert.equal(MAKINIST_METINLERI.durumlar, "Durumlar");
});

// ── AYNI ADLI SATIRLAR AYIRT EDİLİR (2026-12-19 çatı ölçümü) ────────────────

const MERKEZ: ProjeKimligi = { kod: "PRJ-MERKEZ", ad: "merkez" };

test("durumlar: iki ofiste aynı adı ve kodu taşıyan iki Proje, ofis klasörüyle ayrılır; adı tekil satır ek almaz", () => {
  const kayitlar = [
    satir(MERKEZ, "/k/ofis-a/merkez/is/durum/durum_devir.sar", {}),
    satir(ALFA, "/k/ofis-a/alfa/is/durum/durum_devir.sar", {}),
    satir(MERKEZ, "/k/ofis-b/merkez/is/durum/durum_devir.sar", {}),
  ];
  assert.deepEqual(ayirtEdiciEkler(kayitlar), ["ofis-a", "", "ofis-b"]);
  assert.equal(durumGorunumu(kayitlar[0]!, "ofis-a").etiket, "merkez · ofis-a");
  assert.equal(durumGorunumu(kayitlar[1]!).etiket, "Alfa", "eksiz satırın etiketine ayraç eklenmiş");
});

test("durumlar: bir Projenin Blok kaydı kayıt köküyle ayrılır, ana kayıt eksiz kalır", () => {
  const kayitlar = [
    satir(BETA, "/k/beta/is/durum/durum_devir.sar", {}),
    satir(BETA, "/k/beta/is/durum/blok_durum/blk-gelinlik_durum_devir.sar", {}),
  ];
  assert.deepEqual(ayirtEdiciEkler(kayitlar), ["", "blk-gelinlik"]);
});

test("durumlar: ekten sonra da çakışan satırlar kayıt köküyle ayrılır; Windows yolu da aynı sonucu verir", () => {
  const kayitlar = [
    satir(GAMA, "/k/ofis-a/gama/is/durum/durum_devir.sar", {}),
    satir(GAMA, "/k/ofis-b/gama/is/durum/durum_devir.sar", {}),
    satir(GAMA, "/k/ofis-b/gama/is/durum/blok_durum/blk-x_durum_devir.sar", {}),
  ];
  const ekler = ayirtEdiciEkler(kayitlar);
  assert.equal(new Set(kayitlar.map((k, i) => durumGorunumu(k, ekler[i]).etiket)).size, 3, `etiketler hâlâ çakışıyor: ${ekler.join(" | ")}`);
  assert.deepEqual(
    ayirtEdiciEkler([satir(MERKEZ, "C:\\k\\ofis-a\\merkez\\durum.sar", {}), satir(MERKEZ, "C:\\k\\ofis-b\\merkez\\durum.sar", {})]),
    ["ofis-a", "ofis-b"]);
});

// ── SAĞLAYICI (kabuk sahtesiyle gerçekten yüklenir) ─────────────────────────

test("durumlar: sağlayıcı kayıtları dizer, satıra tıklamak kaydın kaynağındaki satırı açar", () => {
  const s = new Durumlar();
  s.eklentiKoku = Uri.file(EKLENTI_KOKU) as never;
  s.yerlestir([
    satir(ALFA, "/a/durum.sar", { tarih: "2026-01-10", satir: 5 }),
    satir(BETA, "/b/durum.sar", { tarih: "2026-03-02", sıradaki: "SONRAKI-IS", satir: 19 }),
  ]);
  assert.equal(s.kayitSayisi, 2);
  const kokler = s.getChildren();
  assert.deepEqual(kokler.map((k) => s.getTreeItem(k).label), ["Beta", "Alfa"], "en yeni kayıt en üstte değil");
  const ilk = s.getTreeItem(kokler[0]!);
  assert.equal(ilk.description, "2026-03-02 · SONRAKI-IS");
  assert.equal(ilk.collapsibleState, 0, "durum satırı açılır kapanır çizilmiş; ağaç tek kademedir");
  assert.deepEqual(s.getChildren(kokler[0]), [], "durum satırının altında çocuk var");
  assert.equal(ilk.contextValue, DURUM_SATIRI_BAGLAMI);
  assert.deepEqual(
    [ilk.command?.command, ilk.command?.arguments], ["sarmal.dosyaAc", ["/b/durum.sar", 19]],
    "satır kaydın kaynağındaki satıra götürmüyor");
});

test("durumlar: aynı içerik ikinci kez gelince yenileme üretilmez; içerik değişince bir kez üretilir", () => {
  const s = new Durumlar();
  let olay = 0;
  s.onDidChangeTreeData(() => { olay += 1; });
  const a = satir(ALFA, "/a/durum.sar", { tarih: "2026-01-10" });
  const b = satir(BETA, "/b/durum.sar", { tarih: "2026-03-02" });
  s.yerlestir([a, b]);
  s.yerlestir([b, a]);   // aynı küme, başka geliş sırası
  assert.equal(olay, 1, "aynı içerik yeniden çizim istedi");
  s.yerlestir([a, satir(BETA, "/b/durum.sar", { tarih: "2026-03-02", sıradaki: "DEGISTI" })]);
  assert.equal(olay, 2, "değişen alan ekrana ulaşmadı");
  s.yerlestir([]);
  assert.equal(olay, 3);
  assert.equal(s.kayitSayisi, 0);
});

test("durumlar: kayıt işlevi ayrı görünüm kurmaz ve boşken ne yapılacağını söyler", () => {
  const baglam = { subscriptions: [] as { dispose(): unknown }[], extensionUri: Uri.file(EKLENTI_KOKU), extension: { packageJSON: {} } };
  const s = durumlarKaydi(baglam as never);
  assert.equal(s.gorunum?.description, YUZEY_ACIKLAMALARI.durumlar);
  assert.equal(s.gorunum?.message, YUZEY_BOS_DURUM.durumlar, "açılışta boş durum cümlesi yok");
  s.yerlestir([satir(ALFA, "/a/durum.sar", { tarih: "2026-01-10" })]);
  assert.equal(s.gorunum?.message, undefined, "dolu yüzeyde boş durum cümlesi kalmış");
  s.yerlestir([]);
  assert.equal(s.gorunum?.message, YUZEY_BOS_DURUM.durumlar);
  assert.ok(!/createTreeView|registerTreeDataProvider/.test(DURUMLAR_KAYNAK),
    "Durumlar sağlayıcısı kendi görünümünü kuruyor; Makinist ağacının üst düğümüdür");
});

// ── MAKİNİST AĞACINDAKİ YERİ ────────────────────────────────────────────────

const bosKaynak = () => ({
  kayitSayisi: 0, gorunum: {}, onDidChangeTreeData: () => ({ dispose() {} }),
  getChildren: () => [], getTreeItem: () => ({ label: "" }),
});

test("durumlar: Makinist ağacının EN ALT üst düğümüdür, sayısı kaynağın sayacıdır ve rozete girmez", () => {
  assert.equal(MAKINIST_GRUPLARI.at(-1), "durumlar", "Durumlar Makinist ağacının en altında değil");
  const s = new Durumlar();
  s.yerlestir([
    satir(ALFA, "/a/durum.sar", { tarih: "2026-01-10" }),
    satir(BETA, "/b/durum.sar", { tarih: "2026-03-02" }),
  ]);
  const agac = new MakinistAgaci(
    { onaylar: bosKaynak(), hatirlaticilar: bosKaynak(), fikirler: bosKaynak(), durumlar: s } as never,
    Uri.file(EKLENTI_KOKU) as never);
  const kokler = agac.getChildren() as Array<{ grup: string }>;
  assert.deepEqual(kokler.map((k) => k.grup), ["onaylar", "hatirlaticilar", "fikirler", "durumlar"]);
  const grup = agac.getTreeItem(kokler.at(-1));
  assert.equal(grup.label, "Durumlar");
  assert.equal(grup.description, "2", "üst düğümün sayısı kaynağın kayıt sayısından ayrışmış");
  assert.equal(grup.collapsibleState, 1, "dolu Durumlar düğümü kapalı başlamalı");
  const satirlar = agac.getChildren(kokler.at(-1));
  assert.deepEqual(satirlar.map((x) => agac.getTreeItem(x).label), ["Beta", "Alfa"], "ağaç satırları kaynağın sırasıyla vermiyor");
  assert.equal(agac.rozetSayisi, 0, "durum kayıtları bekleyen iş rozetine sayılmış; yüzey karar ya da iş istemez");
});

test("durumlar: dar panelde Projenin adı kısalmaz; kural üst düğümün gerçek kimliğine bağlıdır", () => {
  // Yerleşimin kendisini tarayıcı ölçer (arac/gorsel-kontrol.mjs); burada kuralın varlığı ve doğru düğümü
  // hedeflediği ölçülür: üst düğümün kimliği değişirse kural sessizce boşa düşerdi.
  const s = new Durumlar();
  const agac = new MakinistAgaci(
    { onaylar: bosKaynak(), hatirlaticilar: bosKaynak(), fikirler: bosKaynak(), durumlar: s } as never, Uri.file(EKLENTI_KOKU) as never);
  const grupKimligi = agac.getTreeItem((agac.getChildren() as unknown[]).at(-1)).id;
  assert.equal(grupKimligi, "makinist.durumlar");
  assert.ok(
    oku("../src/panel-betik.ts").includes(`body:not(.tek) #makinist-agac .sat[data-id^="makinist/${grupKimligi}/"] .et{flex-shrink:0}`),
    "Durumlar satırında Projenin adını kısalmaktan koruyan kural yok ya da alt paneldeki saran görünüme de uygulanıyor");
  assert.equal(typeof s.getTreeItem({ tur: "durum", kayit: satir(ALFA, "/a/durum.sar", {}) }).tooltip, "string",
    "ipucu biçim işaretli gönderilmiş; panel onu düz metin olarak basar ve işaretler olduğu gibi görünür");
});

test("durumlar: kaynağı bağlanmamış ağaçta grup çizilmez; boş kaynakta grup boş durum cümlesiyle durur", () => {
  const kok = Uri.file(EKLENTI_KOKU) as never;
  const kaynaksiz = new MakinistAgaci({ onaylar: bosKaynak(), hatirlaticilar: bosKaynak(), fikirler: bosKaynak() } as never, kok);
  assert.ok(!(kaynaksiz.getChildren() as Array<{ grup: string }>).some((k) => k.grup === "durumlar"));
  const baglam = { subscriptions: [], extensionUri: Uri.file(EKLENTI_KOKU), extension: { packageJSON: {} } };
  const bos = durumlarKaydi(baglam as never);
  const agac = new MakinistAgaci({ onaylar: bosKaynak(), hatirlaticilar: bosKaynak(), fikirler: bosKaynak(), durumlar: bos } as never, kok);
  const grup = agac.getTreeItem((agac.getChildren() as unknown[]).at(-1));
  assert.equal(grup.description, undefined, "boş Durumlar düğümü sayı basıyor");
  assert.equal(grup.tooltip, YUZEY_BOS_DURUM.durumlar, "boş düğüm ne yapılacağını söylemiyor");
});

test("durumlar: eklenti gövdesi yüzeyi turun tek dağıtım noktasından, komşularla aynı kapsam süzgeciyle besler", () => {
  assert.ok(/makinistKaydi\(context, \{[^}]*\bdurumlar\b[^}]*\}\)/.test(EKLENTI_KAYNAK),
    "Durumlar kaynağı Makinist ağacına bağlanmamış; grup hiç çizilmez");
  assert.ok(/new KayitDefteri<DurumSatiri>\(\s*\(kayitlar\) => durumlar\?\.yerlestir\(kayitlar\),\s*\(dosya\) => panelDeGorunur\(dosya\),\s*\)/.test(EKLENTI_KAYNAK),
    "durum defteri komşu yüzeylerin kapsam süzgecini (panelDeGorunur) kullanmıyor");
  const dagitim = EKLENTI_KAYNAK.slice(EKLENTI_KAYNAK.indexOf("function yuzeylereDagit("));
  assert.ok(/durumDefteri\.yaz\(/.test(dagitim.slice(0, dagitim.indexOf("\n}\n"))),
    "durum kayıtları ortak dağıtım noktasının dışında bir yoldan besleniyor");
  // Yorumdaki çağrı sayılmaz: yalnız çalışan kod ölçülür (bağımsız denetim bulgusu 2026-12-19).
  const govde = yorumsuz(EKLENTI_KAYNAK);
  for (const cagri of ["durumDefteri.buda(", "durumDefteri.sil(", "durumDefteri.temizle();", "durumDefteri.temizle(false)", "durumDefteri.yayımla();"]) {
    assert.ok(govde.includes(cagri), `eklenti gövdesinde ${cagri} yok; bayat durum satırı kalır`);
  }
  // Her Fikir defteri çağrısının Durum defteri karşılığı vardır; komşu yüzeylerden biri susup öteki susmazsa bayat satır kalır.
  const say = (d: RegExp): number => (govde.match(d) ?? []).length;
  for (const islem of ["buda", "sil", "temizle", "yayımla", "yaz"]) {
    assert.equal(say(new RegExp(`durumDefteri\\.${islem}\\(`, "g")), say(new RegExp(`fikirDefteri\\.${islem}\\(`, "g")),
      `durumDefteri.${islem} çağrılarının sayısı fikirDefteri.${islem} sayısından ayrışmış`);
  }
  assert.equal((govde.match(/durumKayitlariniTopla\(/g) ?? []).length, 1, "durum kayıtları ikinci bir yerde de toplanıyor");
});

// ── ④ YÜZEY KAYDI DÜZENLEYEMEZ (kabul ölçütü · nöbet) ───────────────────────

/** Yorum satırlarını düşürür: yorumdaki bir sözcük ne iz sayılır ne de bir çağrının yerini tutar. */
function yorumsuz(kaynak: string): string {
  // Satır bazlıdır: blok yorum deseni dizgelerdeki `**/*.sar` gibi kalıpları yorum sanıp kodu yutardı.
  return kaynak.split("\n")
    .filter((s) => !/^\s*(\/\/|\/\*|\*)/.test(s))
    .map((s) => s.replace(/\s+\/\/\s.*$/, ""))
    .join("\n");
}

/**
 * Bir kaynakta dosyaya yazabilecek ya da kaydı değiştirebilecek yolların izlerini
 * arar. Denetim SAF bir işlevdir ki hem gerçek kaynakların hem de mutasyon
 * kaynaklarının üstünde koşturulabilsin.
 *
 * İZLER BİÇİME DEĞİL MODÜLE VE ÇAĞRIYA BAKAR (bağımsız denetim bulgusu 2026-12-19). İlk yazımda
 * modül izi yalnız çift tırnaklı `from` biçimini, komut izi yalnız tırnaklı sabiti görüyordu; tek tırnaklı
 * içe alım, `node:` önekli `require`, dinamik `import`, kopyalama ve kesme çağrıları, alt süreç ve sabite
 * bağlanmış komut iz bırakmadan geçebiliyordu. Bu yolların her biri aşağıda bir mutantla ölçülür.
 */
function yazimYoluIzleri(kaynak: string): string[] {
  const k = yorumsuz(kaynak);
  const izler: Array<[string, RegExp]> = [
    ["dosya sistemi modülü", /["'`](node:)?fs(\/promises)?["'`]/],
    ["alt süreç modülü", /["'`](node:)?child_process["'`]/],
    ["dosya yazımı", /\b(writeFile|appendFile|createWriteStream|copyFile|cp|truncate|rename|unlink|rm|rmdir|mkdir|symlink|chmod|utimes)(Sync)?\s*\(/],
    ["editör dosya sistemi", /\.fs\.\w+\s*\(/],
    ["alt süreç çağrısı", /\b(exec|execFile|spawn|fork)(Sync)?\s*\(/],
    ["editör düzenlemesi", /WorkspaceEdit|applyEdit|\.edit\s*\(|TextEdit|insertText/],
    ["durum yazım kapısı", /durum-guncelle|durumGuncelle|satirdaDegerDegistir/],
    ["kaynağı açmak dışında komut", /["'`]sarmal\.(?!dosyaAc["'`])[A-Za-z.]+["'`]/],
    ["sabit dizgeye bağlanmamış komut", /\bcommand\s*:(?!\s*["']sarmal\.dosyaAc["'])/],
    ["komut çalıştırma", /executeCommand|registerCommand/],
  ];
  return izler.filter(([, desen]) => desen.test(k)).map(([ad]) => ad);
}

/**
 * Eklenti gövdesinde Durumlar sağlayıcısına dokunan satırlar. Her satır izinli biçimlerden biriyle
 * eşleşmelidir: kurulum, yerleştirme, dil tazelemesi, kapanış ve Makinist ağacına bağlanış. Gövdeye
 * sağlayıcıyı bir komuta ya da yazım yoluna bağlayan yeni bir satır girerse liste boş kalmaz.
 */
const DURUMLAR_IZINLI_KULLANIM: readonly RegExp[] = [
  /^\s*let durumlar: Durumlar \| undefined;$/,
  /^\s*durumlar = durumlarKaydi\(context\);/,
  /makinistKaydi\(context, \{[^}]*\bdurumlar\b[^}]*\}\)/,
  /^\s*\(kayitlar\) => durumlar\?\.yerlestir\(kayitlar\),$/,
  /^\s*durumlar\?\.diliTazele\(\);$/,
  /^\s*durumlar = undefined;/,
];
function izinsizDurumlarKullanimi(govde: string): string[] {
  return yorumsuz(govde).split("\n")
    .filter((s) => /\bdurumlar\b/.test(s) && !/^\s*import\b/.test(s))
    .filter((s) => !DURUMLAR_IZINLI_KULLANIM.some((d) => d.test(s)))
    .map((s) => s.trim());
}

test("durumlar: yüzeyin dosyaya yazan ya da kaydı değiştiren hiçbir yolu YOKTUR", () => {
  assert.deepEqual(yazimYoluIzleri(DURUMLAR_KAYNAK), [], "Durumlar sağlayıcısına yazım yolu girmiş (YUZ-3.5)");
  assert.deepEqual(yazimYoluIzleri(CEKIRDEK_KAYNAK), [], "Durumlar çekirdeğine yazım yolu girmiş (YUZ-3.5)");
  assert.deepEqual([...DURUMLAR_KAYNAK.matchAll(/command: "([^"]+)"/g)].map((m) => m[1]), ["sarmal.dosyaAc"],
    "durum satırının tek komutu kaynağı açan komut olmalı");
  assert.deepEqual(satirEylemleri(DURUM_SATIRI_BAGLAMI), [], "durum satırına eylem düğmesi bağlanmış");
  for (const komut of EYLEM_KOMUTLARI) {
    assert.ok(!/durum/i.test(komut), `satır eylemleri arasında durum kaydına dokunan komut var: ${komut}`);
  }
  // Editörün menü haritası da durum satırına bir eylem bağlamaz (sağ tık ya da satır içi düğme).
  const menuler = Object.values((JSON.parse(oku("../package.json")) as { contributes: { menus: Record<string, Array<{ when?: string }>> } })
    .contributes.menus).flat();
  assert.deepEqual(menuler.filter((m) => m.when?.includes(DURUM_SATIRI_BAGLAMI)), [], "paket bildirimi durum satırına bir menü eylemi bağlamış");
  // Eklenti gövdesi sağlayıcıyı yalnız izinli biçimlerde kullanır.
  assert.deepEqual(izinsizDurumlarKullanimi(EKLENTI_KAYNAK), [], "eklenti gövdesi Durumlar sağlayıcısını izinsiz bir yolda kullanıyor");
});

test("MUTASYON · durumlar: yüzeye yazım yolu ekleyen her değişiklik denetimi kırar", () => {
  const mutantlar: Array<[string, string]> = [
    ["dosya sistemi içeri alındı", 'import { writeFileSync } from "node:fs";'],
    ["dosya sistemi tek tırnakla içeri alındı", "import fs from 'node:fs';"],
    ["dosya sistemi node: önekli require ile alındı", 'const fs = require("node:fs");'],
    ["dosya sistemi dinamik içe alımla alındı", '  const fs = await import("node:fs/promises");'],
    ["dosya kopyalandı", "  fs.copyFileSync(kaynak, hedef);"],
    ["dosya kesildi", "  truncateSync(dosya, 0);"],
    ["dosyaya editör dosya sistemiyle yazıldı", "  await vscode.workspace.fs.writeFile(uri, veri);"],
    ["editör dosya sistemiyle kopyalandı", "  await vscode.workspace.fs.copy(a, b);"],
    ["alt süreç modülü alındı", "import { exec } from 'node:child_process';"],
    ["alt süreç çağrıldı", '  exec(`sed -i "" s/a/b/ ${dosya}`);'],
    ["editör düzenlemesi kuruldu", "  const duzenleme = new vscode.WorkspaceEdit();"],
    ["durum yazım kapısı çağrıldı", '  await durumGuncelle(kod, "tamamlandı");'],
    ["satıra ikinci komut bağlandı", '  item.command = { command: "sarmal.durumDuzenle", title: "" };'],
    ["satıra sabite bağlı komut bağlandı", "  item.command = { command: DUZENLE_KOMUTU, title: \"\" };"],
    ["komut kaydedildi", '  vscode.commands.registerCommand("x", () => {});'],
  ];
  for (const [ad, satirMetni] of mutantlar) {
    assert.notDeepEqual(yazimYoluIzleri(`${DURUMLAR_KAYNAK}\n${satirMetni}\n`), [], `mutant sessiz geçti: ${ad}`);
  }
  // Yorumdaki sözcük iz sayılmaz: nöbet yorum okuyarak sahte kırmızı vermez.
  assert.deepEqual(yazimYoluIzleri(`${DURUMLAR_KAYNAK}\n// writeFileSync( ve "node:fs" burada yalnız anlatılır\n`), []);
  // Eklenti gövdesinde sağlayıcıyı bir komuta bağlayan satır izinsiz kullanım olarak yakalanır.
  const govdeMutanti = `${EKLENTI_KAYNAK}\n  vscode.commands.registerCommand("x", (o) => durumlar?.yerlestir([]));\n`;
  assert.equal(izinsizDurumlarKullanimi(govdeMutanti).length, 1, "eklenti gövdesine giren izinsiz kullanım sessiz geçti");
});
