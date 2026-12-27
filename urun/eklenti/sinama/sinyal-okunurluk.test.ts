// ═══════════════════════════════════════════════════════════════════════════
// sinyal-okunurluk.test.ts — 🚦 SİNYALLERİN OKUNURLUĞU NÖBETİ (PNL-A33)
//
//   ÖLÇÜLEN EKSİK (Founder 2026-12-18). Motorun bir dosyada yakaladığı sorun satır
//   sonuna tam metniyle yazılıyor ve uzun ileti sağa doğru bitmeden uzuyordu;
//   sinyallerin tamamı tek tıkla bir ajana taşınamıyor ve durum çubuğundaki sayaç
//   yalnız sayı söylüyordu. Bu dosya üç vaadi ölçer:
//     ① satır sonu metni en çok altmış harf gösterir ve tamamı üzerine gelince okunur,
//     ② başlıktaki düğme bütün sinyalleri satır kopyalamanın BİÇİMİYLE panoya yazar,
//     ③ sayacın balonu ilk on sinyali tam metniyle döker ve kalanını sayıyla söyler.
//
//   İKİNCİ BİR BİÇİM DOĞMAZ. Toplu kopyanın ve balonun metni, satır kopyalamanın
//   metniyle aynı işlevden türer; nöbet bunu bantların tek tek kopyalanan metniyle
//   karşılaştırarak ölçer.
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import { kabuk, kabukSifirla, Uri } from "./kabuk-kur.ts";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Tani } from "../../cekirdek/src/tani.ts";
import {
  BALON_SINYAL_SAYISI, SATIR_ICI_SINIR, SINYAL_BANTLARI, ilkKayitlar, kisalt, type SinyalBandi,
} from "../src/sinyaller-cekirdek.ts";
import { DURUM_CUBUGU_GIRDILERI, type SayacKaynagi, type YuzeyKaydi } from "../src/yuzey-cekirdek.ts";
import { SINYAL_METINLERI, durumCubuguIpucu, DURUM_CUBUGU_METINLERI, yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";

// Kabuğu içeri alan modüller kanca kurulduktan SONRA yüklenir (kabuk-kur.ts).
const vscode = await import("vscode");
const { SinyallerAgaci } = await import("../src/sinyaller.ts");
const { DurumCubugu } = await import("../src/durum-cubugu.ts");
const { satiriciCiz } = await import("../src/satirici.ts");
const { sorunKaynaginiBagla } = await import("../src/sorun-tanilari.ts");

const oku = (u: string): string => readFileSync(fileURLToPath(new URL(u, import.meta.url)), "utf8");
const EKLENTI_KAYNAK = oku("../src/eklenti.ts");

beforeEach(() => kabukSifirla());

// ── Fikstür ─────────────────────────────────────────────────────────────────

const DUZEY: Readonly<Record<SinyalBandi, string>> = { dur: "hata", dikkat: "uyarı", bilgi: "bilgi" };
const ALFA = { kod: "PRJ-ALFA", ad: "Alfa" };
const BETA = { kod: "PRJ-BETA", ad: "Beta" };

/** Bandı, sırası ve projesi verilen bir kayıt; ileti kaydı tekil kılar ki eksilen ya da yinelenen kayıt görünsün. */
function kayit(bant: SinyalBandi, sira: number, proje = ALFA, oneri?: string): YuzeyKaydi {
  const tani = {
    kod: `ornek-${bant}`, duzey: DUZEY[bant], mesaj: `${bant} iletisi ${sira}`, satir: sira, sutun: 1,
    ...(oneri ? { oneri } : {}),
  } as Tani;
  return { proje, dosya: `/calisma/${proje.ad.toLowerCase()}/plan.sar`, tani };
}

/** `dur`, `dikkat` ve `bilgi` bantlarında verilen sayıda kayıt taşıyan ağaç. */
function agac(sayilar: Partial<Record<SinyalBandi, number>>): InstanceType<typeof SinyallerAgaci> {
  const kayitlar: YuzeyKaydi[] = [];
  for (const bant of SINYAL_BANTLARI) {
    for (let i = 1; i <= (sayilar[bant] ?? 0); i++) kayitlar.push(kayit(bant, i, i % 2 ? ALFA : BETA, i === 1 ? "İlanı tamamlayın." : undefined));
  }
  const a = new SinyallerAgaci(undefined);
  a.yerlestir(kayitlar, undefined);
  return a;
}

/** Ağacın üst düğümleri: bantlar, şeritteki sırayla. */
const bantDugumleri = (a: InstanceType<typeof SinyallerAgaci>): unknown[] => a.getChildren();

// ── ① SATIR SONU METNİ ──────────────────────────────────────────────────────

test("PNL-A33 · kısaltma: sınıra sığan metin olduğu gibi kalır, aşan metin tam sınırda üç nokta imiyle biter", () => {
  assert.equal(SATIR_ICI_SINIR, 60);
  const tam = "a".repeat(60);
  assert.equal(kisalt(tam), tam, "sınırdaki metin kısaltılmış");
  const uzun = "a".repeat(61);
  const kisa = kisalt(uzun);
  assert.equal(Array.from(kisa).length, 60, "kısaltılan metin sınırı tutmuyor");
  assert.ok(kisa.endsWith("…"), "kesildiği söylenmiyor");
  assert.equal(kisa.slice(0, -1), "a".repeat(59), "kısaltma metnin başını değil başka bir yerini taşıyor");
  for (const n of [0, 1, 59, 60, 61, 200]) {
    const m = "x".repeat(n);
    assert.ok(Array.from(kisalt(m)).length <= Math.max(n, 0), `${n}: kısaltma metni uzattı`);
    assert.ok(Array.from(kisalt(m)).length <= SATIR_ICI_SINIR, `${n}: sınır aşıldı`);
  }
});

test("PNL-A33 · kısaltma: harf kod noktasıyla sayılır, iki birimlik im bölünmez ve üç noktadan önce boşluk kalmaz", () => {
  const imler = "🚦".repeat(70);
  const kisa = kisalt(imler);
  assert.equal(Array.from(kisa).length, 60);
  assert.doesNotThrow(() => encodeURIComponent(kisa), "iki birimlik im ortasından bölündü");
  assert.equal(kisa, "🚦".repeat(59) + "…");
  // Elli dokuzuncu harf boşluksa üç nokta sözcüğe yapışır.
  const bosluklu = "b".repeat(58) + " " + "c".repeat(20);
  assert.equal(kisalt(bosluklu), "b".repeat(58) + "…");
  assert.equal(kisalt("uzun bir ileti", 1), "…");
  assert.equal(kisalt("uzun bir ileti", 0), "");
  assert.equal(kisalt("kısa", 10), "kısa");
});

/** Satır içi tanıyı tek tanıyla çizer ve editöre verilen süslemeleri döndürür. */
function satirIciCiz(ileti: string, duzey: number): Array<{ hoverMessage?: { value: string }; renderOptions: { after: { contentText: string } } }> {
  const cizilen: Array<{ hoverMessage?: { value: string }; renderOptions: { after: { contentText: string } } }> = [];
  const baglanti = sorunKaynaginiBagla(() => [{
    source: "Sarmal", severity: duzey, message: ileti, range: new vscode.Range(0, 0, 0, 4),
  } as never]);
  const editor = {
    document: { languageId: "sarmal", uri: Uri.file("/calisma/alfa/plan.sar"), lineAt: () => ({ text: "Adım( kod: X )" }) },
    setDecorations(_tur: unknown, dekor: typeof cizilen) { cizilen.push(...dekor); },
  };
  try { satiriciCiz(editor as never); } finally { baglanti.dispose(); }
  return cizilen;
}

test("PNL-A33 · satır sonu: uzun ileti altmış harfte kesilir ve tamamı üzerine gelince okunur; kısa iletiye ipucu eklenmez", () => {
  const uzun = "Bu Adımın kabul ölçütü sınanabilir bir koşul taşımıyor ve görev alanı yalnız tek bir sözcükten oluşuyor.";
  assert.ok(Array.from(uzun).length > SATIR_ICI_SINIR);
  for (const duzey of [vscode.DiagnosticSeverity.Warning, vscode.DiagnosticSeverity.Error]) {
    const cizilen = satirIciCiz(uzun, duzey);
    assert.ok(cizilen.length > 0, "tanı satır sonuna yazılmadı");
    for (const d of cizilen) {
      assert.equal(d.renderOptions.after.contentText, "   " + kisalt(uzun), "satır sonu metni kısaltılmamış");
      assert.equal(Array.from(d.renderOptions.after.contentText.trimStart()).length, SATIR_ICI_SINIR);
      assert.equal(d.hoverMessage?.value, uzun, "kısaltılan metnin tamamı ipucunda okunmuyor");
    }
  }
  const kisa = "Kabul ölçütü boş.";
  for (const d of satirIciCiz(kisa, vscode.DiagnosticSeverity.Warning)) {
    assert.equal(d.renderOptions.after.contentText, "   " + kisa);
    assert.equal(d.hoverMessage, undefined, "kısalmayan metne ipucu eklendi; aynı cümle iki kez okunur");
  }
});

test("PNL-A33 · satır sonu: çok satırlı ileti önce tek satıra iner, sonra kısalır; ipucu tek satırlık tam metni taşır", () => {
  const cokSatirli = "Adımın bağımlı alanı ilan edilmemiş bir koda gidiyor.\n   Tanımı bulunamadı: BLK-ORNEK-KOD-ADI-COK-UZUN";
  const tekSatir = "Adımın bağımlı alanı ilan edilmemiş bir koda gidiyor. Tanımı bulunamadı: BLK-ORNEK-KOD-ADI-COK-UZUN";
  const cizilen = satirIciCiz(cokSatirli, vscode.DiagnosticSeverity.Warning);
  assert.equal(cizilen.length, 1);
  assert.equal(cizilen[0]!.renderOptions.after.contentText, "   " + kisalt(tekSatir));
  assert.equal(cizilen[0]!.hoverMessage?.value, tekSatir);
});

// ── ② TÜMÜNÜ KOPYALA ────────────────────────────────────────────────────────

test("PNL-A33 · tümünü kopyala: bütün bantların kayıtları şerit sırasıyla ve satır kopyalamanın biçimiyle gelir, hiçbir kayıt düşmez", () => {
  const a = agac({ dur: 3, dikkat: 2, bilgi: 4 });
  assert.deepEqual([a.sayilar.dur, a.sayilar.dikkat, a.sayilar.bilgi], [3, 2, 4], "fikstür bantlara beklendiği gibi yerleşmedi");
  const tum = a.tumPanoMetni();
  assert.ok(tum);
  assert.equal(tum.adet, 9);
  // Biçim ikinci kez yazılmamıştır: toplu metin, bantların tek tek kopyalanan metinlerinin şerit sırasıyla birleşimidir.
  const bantBant = bantDugumleri(a).map((b) => a.panoMetni(b)!);
  assert.equal(bantBant.length, 3);
  assert.equal(tum.metin, bantBant.map((p) => p.metin).join("\n\n"));
  assert.equal(tum.adet, bantBant.reduce((t, p) => t + p.adet, 0));
  const satirlar = tum.metin.split("\n");
  for (const bant of SINYAL_BANTLARI) {
    for (let i = 1; i <= ({ dur: 3, dikkat: 2, bilgi: 4 })[bant]; i++) {
      const ileti = `${bant} iletisi ${i}`;
      assert.equal(satirlar.filter((s) => s === ileti).length, 1, `${ileti}: kayıt toplu metinde tam bir kez geçmiyor`);
    }
  }
  assert.ok(tum.metin.indexOf("dur iletisi 1") < tum.metin.indexOf("dikkat iletisi 1"), "Dur bandı Dikkat bandından sonra yazılmış");
  assert.ok(tum.metin.indexOf("dikkat iletisi 1") < tum.metin.indexOf("bilgi iletisi 1"), "Dikkat bandı Bilgi bandından sonra yazılmış");
  assert.ok(tum.metin.includes(`${SINYAL_METINLERI.oneri}: İlanı tamamlayın.`), "öneri toplu metne girmemiş");
  assert.ok(tum.metin.startsWith(`${SINYAL_METINLERI.bantAdi("dur")} · ornek-dur · `), "kayıt başlığı düzeyi ve tanı kimliğini taşımıyor");
});

test("düz metinde kod imi görünmez, biçimli balonda söz kod olarak kalır / no code signs in plain text, code in the Markdown hover", async () => {
  const { sinyalHoverMetni } = await import("../src/editor-sinyalleri.ts");
  const k = kayit("dikkat", 1, ALFA, "Set its *status* to `done`.");
  k.tani.mesaj = "The Step `STP-1` is open";
  const a = new SinyallerAgaci(undefined);
  a.yerlestir([k], undefined);
  const texts: string[] = [];
  const walk = (o: unknown): void => {
    const item = a.getTreeItem(o as never);
    texts.push(...[item.label, item.description, item.tooltip].filter((t): t is string => typeof t === "string"));
    for (const child of a.getChildren(o as never)) walk(child);
  };
  bantDugumleri(a).forEach(walk);
  texts.push(a.tumPanoMetni()!.metin);
  assert.ok(texts.some((t) => t.includes("Set its *status* to done.")), texts.join("\n"));
  assert.deepEqual(texts.filter((t) => t.includes("`")), []);
  assert.ok(sinyalHoverMetni(k.tani).includes("Set its \\*status\\* to `done`\\."), sinyalHoverMetni(k.tani));
});

test("PNL-A33 · tümünü kopyala: sinyal yokken metin de yoktur; yalnız bir bant doluyken yalnız o bant gelir", () => {
  assert.equal(agac({}).tumPanoMetni(), undefined);
  const yalnizBilgi = agac({ bilgi: 2 }).tumPanoMetni();
  assert.equal(yalnizBilgi?.adet, 2);
  assert.ok(!yalnizBilgi!.metin.includes(SINYAL_METINLERI.bantAdi("dur") + " ·"));
});

test("PNL-A33 · tümünü kopyala: komut ilan edilmiştir, iki dilde adı vardır ve yalnız Sinyaller'in iki görünümünün başlığında durur", () => {
  const paket = JSON.parse(oku("../package.json")) as {
    contributes: {
      commands: Array<{ command: string; title: string; icon?: unknown }>;
      menus: Record<string, Array<{ command: string; when?: string; group?: string }>>;
    };
  };
  const komut = paket.contributes.commands.filter((k) => k.command === "sarmal.sinyalleriKopyala");
  assert.equal(komut.length, 1, "komut ilan edilmemiş ya da iki kez ilan edilmiş");
  assert.equal(komut[0]!.title, "%command.copyAllSignals%");
  assert.ok(komut[0]!.icon, "başlık düğmesinin simgesi yok; düğme yazıyla taşar");
  for (const [dosya, ad] of [["../package.nls.tr.json", "Sinyallerin tümünü kopyala"], ["../package.nls.json", "Copy All Signals"]] as const) {
    assert.equal((JSON.parse(oku(dosya)) as Record<string, string>)["command.copyAllSignals"], ad);
  }
  const baslik = paket.contributes.menus["view/title"]!.filter((m) => m.command === "sarmal.sinyalleriKopyala");
  assert.deepEqual(baslik.map((m) => m.when).sort(), [
    "view == sarmalPanel && sarmal.panel.sekme == sinyaller",
    "view == sarmalSinyalAlt",
  ]);
  for (const grup of Object.keys(paket.contributes.menus).filter((g) => g !== "view/title" && g !== "commandPalette")) {
    assert.ok(!paket.contributes.menus[grup]!.some((m) => m.command === "sarmal.sinyalleriKopyala"), `${grup}: toplu kopya başka bir menüye de eklenmiş`);
  }
});

test("PNL-A33 · tümünü kopyala: komut metni sinyallerin ağacından ister, boşsa söyler ve panoya yalnız metin varken yazar", () => {
  const govde = /registerCommand\("sarmal\.sinyalleriKopyala"[\s\S]*?\n    \}\),/.exec(EKLENTI_KAYNAK)?.[0] ?? "";
  assert.ok(govde.length > 0, "komutun gövdesi okunamadı");
  assert.equal(EKLENTI_KAYNAK.match(/registerCommand\("sarmal\.sinyalleriKopyala"/g)?.length, 1, "komut iki kez kaydediliyor");
  const istek = govde.indexOf("sinyaller?.tumPanoMetni()");
  const bosIleti = govde.indexOf("SINYAL_METINLERI.kopyalanacakYok");
  const yazim = govde.indexOf("clipboard.writeText(pano.metin)");
  assert.ok(istek > 0, "metin sinyallerin ağacından istenmiyor; ikinci bir biçim doğmuş olabilir");
  assert.ok(bosIleti > istek && yazim > bosIleti, "boş metin denetimi pano yazımından önce gelmiyor");
  assert.ok(/if \(!pano\) \{[\s\S]*?return;/.test(govde), "metin yokken komut durmuyor");
  assert.equal(govde.match(/clipboard\.writeText/g)?.length, 1);
});

// ── ③ SAYACIN BALONU ────────────────────────────────────────────────────────

test("PNL-A33 · ilk kayıtlar: varsayılan on kayıttır ve dışarıda kalan sayısıyla birlikte liste eksiksiz hesap verir", () => {
  assert.equal(BALON_SINYAL_SAYISI, 10);
  for (let n = 0; n <= 25; n++) {
    const liste = Array.from({ length: n }, (_, i) => i);
    const { ilk, kalan } = ilkKayitlar(liste);
    assert.equal(ilk.length, Math.min(n, 10));
    assert.equal(ilk.length + kalan, n, `${n}: kayıt sessizce düştü`);
    assert.deepEqual([...ilk], liste.slice(0, 10), "ilk kayıtlar listenin başı değil");
  }
  assert.deepEqual(ilkKayitlar([1, 2, 3], 2), { ilk: [1, 2], kalan: 1 });
  assert.deepEqual(ilkKayitlar([1, 2, 3], -1), { ilk: [], kalan: 3 });
});

test("PNL-A33 · balon dökümü: Dur ve Dikkat bantlarının ilk on kaydı tam metniyle gelir, kalanı sayıyla söylenir, Bilgi bandı girmez", () => {
  const a = agac({ dur: 7, dikkat: 5, bilgi: 9 });
  const dokum = a.onizleme(["dur", "dikkat"]);
  assert.equal(dokum.length, 11, "on kayıt ve bir kalan satırı beklenir");
  const durMetni = a.panoMetni(bantDugumleri(a)[0])!.metin.split("\n\n");
  const dikkatMetni = a.panoMetni(bantDugumleri(a)[1])!.metin.split("\n\n");
  assert.deepEqual(dokum.slice(0, 10), [...durMetni, ...dikkatMetni].slice(0, 10), "balon satır kopyalamanın metnini taşımıyor ya da sırası farklı");
  assert.equal(dokum[10], SINYAL_METINLERI.balonKalan(2));
  assert.ok(dokum.every((d) => !d.includes("bilgi iletisi")), "Bilgi bandı balona girdi");
});

test("PNL-A33 · balon dökümü: on kayda kadar kalan satırı yazılmaz, kayıt yokken döküm boştur", () => {
  const tam = agac({ dur: 4, dikkat: 6 }).onizleme(["dur", "dikkat"]);
  assert.equal(tam.length, 10);
  assert.ok(tam.every((d) => d.includes("iletisi")), "on kayıtlık dökümde kalan satırı yazılmış");
  assert.deepEqual(agac({ bilgi: 3 }).onizleme(["dur", "dikkat"]), []);
  assert.deepEqual(agac({}).onizleme(["dur", "dikkat"]), []);
  assert.equal(agac({ dur: 3 }).onizleme(["dur", "dikkat"], 2).length, 3);
});

test("PNL-A33 · balon dökümü: kalan satırı iki dilde yazılır ve sayıyı taşır", () => {
  const tr = SINYAL_METINLERI.balonKalan(7);
  yuzeyDiliniAyarla("en");
  try {
    const en = SINYAL_METINLERI.balonKalan(7);
    assert.notEqual(tr, en);
    assert.ok(tr.includes("7") && en.includes("7"));
    assert.ok(SINYAL_METINLERI.balonKalan(1).includes("1 more signal;"));
    assert.ok(SINYAL_METINLERI.kopyalanacakYok.length > 0);
  } finally {
    yuzeyDiliniAyarla("tr");
  }
});

/** Sayaç kaynağı: yalnız sınamanın ilgilendiği alanlar dolu, ötekiler sıfırdır. */
function kaynak(ek: Partial<SayacKaynagi>): SayacKaynagi {
  const sifir = (): number => 0;
  return { hata: sifir, uyarı: sifir, gözlem: sifir, hatırlatıcı: sifir, fikir: sifir, kapı: sifir, dur: () => 2, dikkat: () => 1, ...ek };
}
const ipuclari = (c: InstanceType<typeof DurumCubugu>): string[] =>
  (c as unknown as { ogeler: Array<{ tooltip: string }> }).ogeler.map((o) => o.tooltip);

test("PNL-A33 · durum çubuğu: Dur ve Dikkat girdisinin balonu sayı cümlesinin altında dökümü taşır; öteki girdiler değişmez", () => {
  assert.equal(DURUM_CUBUGU_GIRDILERI[0]!.metin, "sinyaller");
  const dokum = ["Dur · ornek-dur · /calisma/alfa/plan.sar:1\ndur iletisi 1", "Dikkat · ornek-dikkat · /calisma/alfa/plan.sar:2\ndikkat iletisi 1"];
  const sorulan: string[] = [];
  const dokumlu = new DurumCubugu(kaynak({ onizleme: (g) => { sorulan.push(String(g)); return g === "sinyaller" ? dokum : []; } }));
  const dokumsuz = new DurumCubugu(kaynak({}));
  dokumlu.tazele();
  dokumsuz.tazele();
  const [sinyal, ...otekiler] = ipuclari(dokumlu);
  const [yalinSinyal, ...yalinOtekiler] = ipuclari(dokumsuz);
  const beklenen = durumCubuguIpucu(DURUM_CUBUGU_METINLERI.sinyaller.ad, 3, DURUM_CUBUGU_METINLERI.sinyaller.eylem, undefined, []);
  assert.equal(yalinSinyal, beklenen, "dökümü olmayan girdinin balonu değişmiş");
  assert.equal(sinyal, [beklenen, ...dokum].join("\n\n"));
  assert.deepEqual(otekiler, yalinOtekiler, "sinyal dökümü başka bir girdinin balonuna sızdı");
  assert.deepEqual(sorulan, DURUM_CUBUGU_GIRDILERI.map((g) => String(g.metin)), "döküm her girdi için kendi adıyla sorulmuyor");
  dokumlu.dispose();
  dokumsuz.dispose();
});

test("PNL-A33 · durum çubuğu: eklenti gövdesi dökümü yalnız Dur ve Dikkat girdisine ve sinyallerin kendi ağacından bağlar", () => {
  const satir = EKLENTI_KAYNAK.split("\n").filter((s) => /^\s*onizleme:/.test(s));
  assert.equal(satir.length, 1, "döküm bağı yok ya da birden çok");
  assert.ok(satir[0]!.includes('girdi === "sinyaller"') && satir[0]!.includes('sinyaller?.onizleme(["dur", "dikkat"])'),
    "döküm başka bir girdiye ya da başka bir kaynağa bağlanmış");
  assert.equal(kabuk.pano.length, 0, "sınama panoya yazdı");
});
