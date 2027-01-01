// ═══════════════════════════════════════════════════════════════════════════
// yeni-kanon-tanilari.test.ts — 🧪 YENİ KANONUN ALTMIŞ DOKUZ TANISI
//
//   Motor turunun ikinci halkası altmış dokuz tanıyı üç üreticiye dağıttı. Bu
//   süit her tanının GERÇEKTEN üretildiğini fikstürle gösterir: sicile kaydedip
//   üreticisini yazmamak, motorun sessizce yalan söylemesi demektir.
//
//   Süitin sonundaki kapanış sınaması, altmış dokuz kimliğin tamamının bu
//   dosyada bir fikstürle karşılandığını doğrular — yeni bir tanı eklenip
//   fikstürü yazılmazsa süit kırmızıya döner.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { GIZLI_KOK_ADI } from "../src/kok-yuzeyi.ts";
import { belirtecle } from "../src/belirtec.ts";
import { ayristir } from "../src/ayristirici.ts";
import { dogrula, sekilDriftTanilari } from "../src/dogrulayici.ts";
import { kuralDenetle } from "../src/kuralci.ts";
import {
  kodIndeksle, rejimTanilari, katiRejimliDosyalar, omurgaTanilari, iliskiSinifiTanilari, authTanilari,
  sefAkisiTanilari, dilKanonTanilari, ogretimTanilari, stratejiTanilari,
  tipEvreniTanilari, terfiKanitiTanilari, yuzTanilari,
  onceliksizAdimTanilari, atesleyenHatirlaticiTanilari,
  mevsimVadeTanilari, mevsimMuhurTanilari, dosyaMuhruTanilari, projesizFazTanilari, kitapliksizKokTanilari,
  fazSirasiTanilari, blokYapisiTanilari, fazDosyasiTanilari, mevsimNormalize, dilTanilari, kodStandardiTanilari, profilTanilari, binaTanilari,
  type DiskAnlikGoruntu, altKatmanTekilligiTanilari, diskTara, yoksaymaSabitYollari,
} from "../src/denetci.ts";
import { dagKur } from "../src/dag.ts";
import { denetimKos, orkestrasyonTanilari } from "../src/denetim.ts";
import { YENI_TANI_KANONU, YENI_TANI_KODLARI } from "../src/tani-sicili.ts";
import { TANI_METINLERI, yapistirilabilirOrnekVar } from "../src/tani-metinleri.ts";
import { taksonomiMd } from "../src/siniflama.ts";
import type { Program } from "../src/sozdizim.ts";
import type { Siniflama } from "../src/siniflama.ts";
import type { Tani } from "../src/tani.ts";

// Dil makineye bağlı kalmasın: sunucu dili her çağrıda okur (reader-language.ts).
// The answer must not depend on the machine: the server reads the language on every call.
process.env["SARMAL_DIL"] = "tr";

const SNF_YOL = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const SNF: Siniflama = JSON.parse(readFileSync(SNF_YOL, "utf8"));

/** Fikstürde üretildiği kanıtlanan kimlikler — kapanış sınaması bunu sayar. */
const KANITLANAN = new Set<string>();

function ayr(kaynak: string): Program {
  return ayristir(belirtecle(kaynak));
}

function harita(girdiler: Record<string, string>): ReadonlyMap<string, Program> {
  return new Map(Object.entries(girdiler).map(([ad, k]) => [ad, ayr(k)]));
}

function bosDisk(yollar: string[] = []): DiskAnlikGoruntu {
  return { girdiler: yollar.map((y) => ({ yol: y, tur: "dosya" as const })) } as DiskAnlikGoruntu;
}

/**
 * Bir tanı listesinin kimliklerini okur. Üreticiler iki şekil döndürür: bazıları
 * çıplak `Tani` verir, bazıları ise tanıyı `{ dosya, tani }` zarfına sarar. Bu
 * ayrımı tek yerde çözmek gerekir, çünkü zarflı bir listeyi çağrı yerinde tekrar
 * daraltmaya kalkışmak tipi `never`'a düşürür: zarflı elemanda `tani` alanı her
 * zaman bulunduğundan çıplak dal hiç erişilemez hâle gelir. Birleşim tipi burada
 * ilan edildiği için iki dal da yaşar ve her iki şekil de güvenle okunur.
 */
function taniKodlari(tanilar: Array<Tani | { tani: Tani }>): string[] {
  return tanilar.map((t) => ("tani" in t ? t.tani.kod : t.kod));
}

/** Beklenen kimliğin üretildiğini doğrular ve kanıt defterine yazar. */
function uretildi(kod: string, tanilar: Array<Tani | { tani: Tani }>): void {
  const kodlar = taniKodlari(tanilar);
  assert.ok(kodlar.includes(kod),
    `"${kod}" fikstürde üretilmedi — üretilen kimlikler: ${[...new Set(kodlar)].join(" · ") || "hiçbiri"}`);
  KANITLANAN.add(kod);
}

// ══ A05 · TEK-DOSYA KAPSAMI (beş tanı) ══════════════════════════════════════

test("tek-dosya: ilgili üyeliği kanonik önek dışına çıkarsa ve yinelenirse yakalanır", () => {
  const kaynak = `Kural denemeKuralı( kod: DIL-9, ne: "deneme", ilgili: [ MIM, XYZ, MIM ] )\n`;
  uretildi("ilgili-önek-geçersiz", dogrula(ayr(kaynak), SNF, "fikstur.sar", kaynak));
});

test("tek-dosya: şemada ilan edilmemiş alan uyarı üretir", () => {
  const kaynak = `Adım( kod: ADM-FIK, ne: "iş", uydurmaAlan: "değer" )\n`;
  uretildi("şema-dışı-alan", dogrula(ayr(kaynak), SNF, "fikstur.sar", kaynak));
});

test("tek-dosya: görünürlük beyanı eksik ya da gizli yüzey koşulsuzsa yakalanır", () => {
  const kaynak = `Ekran( kod: EKR-FIK, görünürlük: gizli )\n`;
  uretildi("görünürlük-sözleşmesi-eksik", dogrula(ayr(kaynak), SNF, "fikstur.sar", kaynak));
});

test("tek-dosya: belge bloğunun şekli türetilmiş yüzde bozulursa yakalanır", () => {
  // Bu hüküm ancak biçimlendirici bozulduğunda sağlanır; nöbet arızayı kendisi kurar:
  // kaynakta belge bloğu vardır, türetilmiş yüzde satırları kaybolmuştur.
  const kaynak = `-->|\n# Başlık\n| sütun | değer |\n|<--\nAdım( kod: ADM-BLG, ne: "iş" )\n`;
  const bozukYuz = `-->|\n# Başlık\n|<--\nAdım( kod: ADM-BLG, ne: "iş" )\n`;
  uretildi("belge-şekil-drift", sekilDriftTanilari(kaynak, bozukYuz, "fikstur.sar"));
  // Sağlam biçimlendirme bulgu üretmez (yanlış pozitif nöbeti).
  assert.equal(sekilDriftTanilari(kaynak, kaynak, "fikstur.sar").length, 0);
});

test("tek-dosya: çok satırlı değerin içeriği türetilmiş yüzde değişirse yakalanır", () => {
  const kaynak = `Adım( kod: ADM-COK, ne: """\n  ilk satır\n  ikinci satır\n""" )\n`;
  const bozukYuz = `Adım( kod: ADM-COK, ne: """\n  ilk satır\n  DEĞİŞTİRİLMİŞ satır\n""" )\n`;
  uretildi("çok-satırlı-değer-drift", sekilDriftTanilari(kaynak, bozukYuz, "fikstur.sar"));
  assert.equal(sekilDriftTanilari(kaynak, kaynak, "fikstur.sar").length, 0);
});

// Gerçek boru hattı bu iki nöbeti biçimlendiricinin kendi çıktısıyla koşar:
// kaynak ile biçimli yüz arasındaki her fark aynı hükme düşer.
test("tek-dosya: sağlam kaynak gerçek boru hattında şekil bulgusu üretmez", () => {
  const kaynak = `-->|\n# Başlık\n|<--\nAdım( kod: ADM-TEMIZ, ne: "iş" )\n`;
  const t = dogrula(ayr(kaynak), SNF, "fikstur.sar", kaynak);
  assert.equal(t.filter((x) => x.kod === "belge-şekil-drift" || x.kod === "çok-satırlı-değer-drift").length, 0);
});

// ══ A06 · PROJE KAPSAMI (elli beş tanı) ═════════════════════════════════════

test("proje: rejim beyanı eksik, katı rejim normu ve geçiş uyumsuzluğu", () => {
  const beyansiz = rejimTanilari(harita({ "a.sar": `Proje( kod: PRJ-FIK )\n` }));
  uretildi("rejim-beyanı-eksik", beyansiz);

  const kati = rejimTanilari(harita({
    "b.sar": `Proje( kod: PRJ-KATI, rejim: katı ) {\n  Katman( kod: KAT-F, ad: "k" ) {\n    Adım( kod: ADM-F, ne: "iş" )\n  }\n  Katman( kod: KAT-G, ad: "g" ) {\n    AltKatman( kod: ALT-F, ad: "a" ) {\n      Adım( kod: ADM-G, ne: "iş" )\n    }\n  }\n}\n`,
  }));
  uretildi("katı-rejim-altkatman-eksik", kati);
  uretildi("rejim-geçiş-uyumsuzluğu", kati);
});

// ══ KPS-REJ-A01 · REJİM PROJE KAPSAMINDADIR ═════════════════════════════════
//   Rejim beyanı anadizinde yaşar, planlar ayrı dosyalarda üst düzey Blok olarak
//   durur. Üretici yalnız Proje düğümünün ALTINI gezdiği sürece kanonun HATA
//   dediği ihlaller sessiz kalıyordu (canlı ölçüm 2026-08-27: kapalı üründe beş
//   Katman doğrudan Adım taşırken motor yalnız bilgi düzeyli tavsiye veriyordu).
//   Aşağıdaki nöbetler tam o yerleşimi kurar ve hükmün dosya sınırını geçtiğini,
//   ama proje sınırını GEÇMEDİĞİNİ kanıtlar.

test("proje: katı rejim hükmü ayrı dosyadaki plana ulaşır ve sınırını aşmaz", () => {
  const AYRIK_PLAN = `Blok( kod: BLK-EV ) {\n  Katman( kod: KAT-EV, ad: "k" ) {\n    Adım( kod: ADM-EV, ne: "iş" )\n  }\n}\n`;

  const ayrik = rejimTanilari(harita({
    "ev/ev_anadizin.sar": `Proje( kod: PRJ-EV, rejim: katı )\n`,
    "ev/is/plan/govde.sar": AYRIK_PLAN,
  }));
  const bulgu = ayrik.filter((x) => x.tani.kod === "katı-rejim-altkatman-eksik");
  assert.equal(bulgu.length, 1, "ayrı dosyada yaşayan plan katı rejim hükmünden kaçamaz");
  // MUTASYON KANITI: bulgu Proje düğümünün dosyasında DEĞİL, planın kendi
  // dosyasında doğar. Proje düğümünün altını gezen eski yazım bu satırı hiçbir
  // koşulda üretemezdi; nöbetin kırmızıya dönmesi kapsamın geri daralmasıdır.
  assert.equal(bulgu[0].dosya, "ev/is/plan/govde.sar");

  // Esnek rejimde aynı yerleşim hüküm üretmez — tavsiye tanısı yerini korur (YAS-1.2).
  const esnek = rejimTanilari(harita({
    "ev/ev_anadizin.sar": `Proje( kod: PRJ-EV, rejim: esnek )\n`,
    "ev/is/plan/govde.sar": AYRIK_PLAN,
  }));
  assert.equal(esnek.filter((x) => x.tani.kod === "katı-rejim-altkatman-eksik").length, 0,
    "esnek rejimde katı norm konuşursa rejim ayrımı anlamsızlaşır");

  // ÖN EK TUZAĞI: ad benzerliği taşıyan kardeş kök kapsanan sayılmaz; aksi hâlde
  // `ev-arsiv/` deposu komşusunun rejimini miras alırdı.
  const kardes = rejimTanilari(harita({
    "ev/ev_anadizin.sar": `Proje( kod: PRJ-EV, rejim: katı )\n`,
    "ev-arsiv/plan/govde.sar": `Blok( kod: BLK-ARS ) {\n  Katman( kod: KAT-ARS, ad: "k" ) {\n    Adım( kod: ADM-ARS, ne: "iş" )\n  }\n}\n`,
  }));
  assert.equal(kardes.filter((x) => x.tani.kod === "katı-rejim-altkatman-eksik").length, 0,
    "kardeş kök ön ek benzerliğiyle kapsanırsa MIM-1.1 kimlik ayrılığı çiğnenir");

  // İÇ İÇE ÇATI: en yakın anadizin kazanır. Alt projenin esnek beyanı kendi
  // evinde geçerlidir; çatının katı hükmü yalnız çatının kendi planına iner.
  const icice = rejimTanilari(harita({
    "cati_anadizin.sar": `Proje( kod: PRJ-CATI, rejim: katı )\n`,
    "alt/alt_anadizin.sar": `Proje( kod: PRJ-ALT, rejim: esnek )\n`,
    "alt/plan/govde.sar": `Blok( kod: BLK-ALT ) {\n  Katman( kod: KAT-ALT, ad: "k" ) {\n    Adım( kod: ADM-ALT, ne: "iş" )\n  }\n}\n`,
    "plan/cati_govde.sar": `Blok( kod: BLK-CTI ) {\n  Katman( kod: KAT-CTI, ad: "k" ) {\n    Adım( kod: ADM-CTI, ne: "iş" )\n  }\n}\n`,
  }));
  const iciceBulgu = icice.filter((x) => x.tani.kod === "katı-rejim-altkatman-eksik");
  assert.equal(iciceBulgu.length, 1, "alt proje kendi rejimini yaşar, çatınınkini değil");
  assert.equal(iciceBulgu[0].dosya, "plan/cati_govde.sar");
});

test("proje: katı rejimin kapsadığı dosyalar tavsiye tanısını susturur", () => {
  // TEK OLGU TEK BİLDİRİM: katı rejimde olgu `katı-rejim-altkatman-eksik` ile
  // HATA düzeyinde konuşur; aynı olguyu bilgi düzeyinde anlatan tavsiye
  // (`çıplak-adımlı-katman`) orada susar. Denetim hattı bu kümeyi okur.
  const kati = katiRejimliDosyalar(harita({
    "ev/ev_anadizin.sar": `Proje( kod: PRJ-EV, rejim: katı )\n`,
    "ev/is/plan/govde.sar": `Blok( kod: BLK-EV ) { }\n`,
    "dis/plan/baska.sar": `Blok( kod: BLK-DIS ) { }\n`,
  }));
  assert.ok(kati.has("ev/is/plan/govde.sar"), "katı kökün altındaki plan kapsama girer");
  assert.ok(kati.has("ev/ev_anadizin.sar"), "kökün kendi dosyası da kapsamdadır");
  assert.ok(!kati.has("dis/plan/baska.sar"), "kökün dışındaki dosya katı kapsama giremez");

  const esnekKapsam = katiRejimliDosyalar(harita({
    "ev/ev_anadizin.sar": `Proje( kod: PRJ-EV, rejim: esnek )\n`,
    "ev/is/plan/govde.sar": `Blok( kod: BLK-EV ) { }\n`,
  }));
  assert.equal(esnekKapsam.size, 0, "esnek rejimde tavsiye susturulursa öneri kanalı ölür");
});

test("proje: omurga kökü, teknoloji tekilliği, atomiklik ve meyve hükümleri", () => {
  const programlar = harita({
    "kok.sar": `Proje( kod: PRJ-OMR, rejim: esnek ) {\n  Raf( kod: RAF-PLAN, yol: "plan/", ne: "ilanlı plan" )\n  Katman( kod: KAT-COK, ad: "k", kullanır: [ TEK-BIR, TEK-IKI ] ) {\n    Adım( kod: ADM-TAM, ne: "iş", durum: tamamlandı )\n  }\n}\n`,
    "plan/ilanli.sar": `Blok( kod: BLK-ILANLI ) {\n  Katman( kod: KAT-ILANLI, ad: "k" )\n}\n`,
    "kopuk.sar": `Blok( kod: BLK-KOPUK ) {\n  Katman( kod: KAT-KOPUK, ad: "k" )\n}\n`,
    "meyve.sar": `Meyve( kod: MYV-OKSUZ, tür: Kod )\n`,
  });
  const t = omurgaTanilari(programlar, kodIndeksle(programlar), bosDisk());
  uretildi("çok-teknolojili-katman", t);
  uretildi("adım-atomikliği", t);
  uretildi("proje-köksüz-üretim", t);
  uretildi("üretimsiz-meyve", t);
  uretildi("meyve-dosyası-eksik", t);
  assert.equal(t.filter((x) => x.dosya === "plan/ilanli.sar" && x.tani.kod === "proje-köksüz-üretim").length, 0);
  const terfiBulgu = t.find((x) => x.dosya === "kopuk.sar" && x.tani.kod === "proje-köksüz-üretim")!.tani;
  const a02Anligi = {
    kod: "proje-köksüz-üretim",
    mesaj: '"Blok" (BLK-KOPUK) üretken bir düğüm ama hiçbir Proje kökünün altında yaşamıyor. Kimlik, sahiplik ve tanı grubu Proje düğümünden türer; köksüz üretim bu üçünü de türetemez.',
    satir: 1,
    sutun: 1,
    oneri: "Üretken ağacı bir Proje kökünün altına al. Örnek: `ÇalışmaAlanı( kod: CAL-ANA ) { Proje( kod: PRJ-ANA, rejim: katı ) { Faz( kod: FAZ-ILK ) { … } } }` yerleşimini kur.",
    dilMetinleri: {
      tr: {
        mesaj: '"Blok" (BLK-KOPUK) üretken bir düğüm ama hiçbir Proje kökünün altında yaşamıyor. Kimlik, sahiplik ve tanı grubu Proje düğümünden türer; köksüz üretim bu üçünü de türetemez.',
        oneri: "Üretken ağacı bir Proje kökünün altına al. Örnek: `ÇalışmaAlanı( kod: CAL-ANA ) { Proje( kod: PRJ-ANA, rejim: katı ) { Faz( kod: FAZ-ILK ) { … } } }` yerleşimini kur.",
      },
      en: {
        mesaj: '"Blok" (BLK-KOPUK) is outside every Proje, so nothing tells whose work it is.',
        oneri: "Put it into a Proje. Example: `ÇalışmaAlanı( kod: CAL-MAIN ) { Proje( kod: PRJ-MAIN, rejim: katı ) { Faz( kod: FAZ-FIRST ) { … } } }`.",
      },
    },
  };
  const { duzey: terfiDuzeyi, ...sabitAlanlar } = terfiBulgu;
  assert.deepEqual(sabitAlanlar, a02Anligi,
    "A05 aynı ihlalin kodunu, mesajını, önerisini ve konumunu değiştirmemelidir");
  assert.equal(terfiDuzeyi, "hata", "A05 kabulü aynı ihlali uyarı→hata yükseltmelidir");
});

test("proje: Kod düğümünün dosya beyanı Meyve ile aynı disk doğrulamasından geçer (V1B-KODMEYVE-A01)", () => {
  // Nöbet ÜRETİM yolunu ölçer: fikstür omurgaTanilari'dan geçirilir, kendi ikizi
  // yazılmaz. Dört ihlal biçimi ve üç meşru biçim birlikte ölçülür ki doğrulamanın
  // hem ateşlediği hem sustuğu yerler kanıtlansın.
  const programlar = harita({
    "kod.sar": [
      `Kod( kod: KOD-YOK, dosya: "src/boyle-bir-dosya-yok.ts", ne: "diskte karşılıksız beyan" )`,
      `Kod( kod: KOD-DISARI, dosya: "../disari.ts", ne: "kök dışına taşan beyan" )`,
      `Kod( kod: KOD-BOS, dosya: "", ne: "boş beyan" )`,
      `Kod( kod: KOD-ARTI, dosya: "src/var.ts + src/ikinci.ts", ne: "artı ile birleştirilmiş beyan tek yol olarak çözülmez" )`,
      `Kod( kod: KOD-VAR, dosya: "src/var.ts", ne: "diskte çözülen meşru beyan" )`,
      `Kod( kod: KOD-BEYANSIZ, ne: "dosyasız Kod bu turda muaftır — alanı zorunlu kılmak kanon hükmü ister" )`,
      `Kod( kod: KOD-KOR-NOKTA, dosya: "ogreti/sablon/dongu.sar", ne: "taranmayan sentetik gövdenin içeriği anlık görüntüde yaşamaz; ölçülemeyen beyan suçlanmaz" )`,
      `Kod( kod: KOD-KULLANICI-SABLON, dosya: "sablon/kurumsal/yok.ts", ne: "KPS-IND-A01 nöbeti: kullanıcının kendi şablon kitaplığı TARANIR, dolayısıyla karşılıksız beyanı suçlanır" )`,
      "",
    ].join("\n"),
  });
  const t = omurgaTanilari(programlar, kodIndeksle(programlar), bosDisk(["src/var.ts"]));
  const kodBulgulari = t.filter((x) => x.tani.kod === "meyve-dosyası-eksik");
  const kimlikler = kodBulgulari.map((x) => x.tani.mesaj.match(/Kod "([^"]+)"/)?.[1]).sort();
  assert.deepEqual(kimlikler, ["KOD-ARTI", "KOD-BOS", "KOD-DISARI", "KOD-KULLANICI-SABLON", "KOD-YOK"],
    "beş ihlal ateşlemeli; meşru yol, beyansız düğüm ve öğreti kitaplığındaki kör-nokta susmalıdır");
  uretildi("meyve-dosyası-eksik", kodBulgulari);
  // Cümle düğümü kendi adıyla anar ve iki dil hanesi birlikte dolar (Kod'a "Meyve" denmez).
  const yok = kodBulgulari.find((x) => x.tani.mesaj.includes("KOD-YOK"))!.tani;
  assert.equal(yok.duzey, "hata", "Kod beyanının düzeyi Meyve doğrulamasının düzeyiyle AYNI kalmalıdır");
  assert.ok(yok.dilMetinleri!.tr.mesaj.startsWith('Kod "KOD-YOK"'), "Türkçe cümle düğümü Kod adıyla anmalıdır");
  assert.ok(yok.dilMetinleri!.en.mesaj.startsWith('Kod "KOD-YOK"'), "İngilizce cümle düğümü Kod adıyla anmalıdır");
  assert.ok(yok.dilMetinleri!.tr.oneri!.includes("Kod( kod: KOD-YOK"), "Türkçe öneri Kod iskeleti taşımalıdır");
  assert.ok(yok.dilMetinleri!.en.oneri!.includes("Kod( kod: KOD-YOK"), "İngilizce öneri Kod iskeleti taşımalıdır");
});

test("proje: deponun adıyla yok saydığı derleme çıktısı taze klonda suçlanmaz (EKL-F6-A07)", () => {
  // Taze klonda gömülü kanon ikizi yoktu ve ilk denetim hata veriyordu: dosya
  // derlemede üretilir ve yok sayma dosyasında adıyla durur. Muafiyet yalnız o
  // ADLANDIRILMIŞ yola tanınır; yok sayılmayan karşılıksız beyan suçlanmaya devam eder.
  const programlar = harita({
    "kod.sar": [
      `Kod( kod: KOD-URETILEN, dosya: "urun/eklenti/src/uretilen.ts", ne: "derlemede üretilen ve depoya girmeyen dosya" )`,
      `Kod( kod: KOD-KAYIP, dosya: "urun/eklenti/src/kayip.ts", ne: "yok sayılmayan ve diskte bulunmayan dosya" )`,
      "",
    ].join("\n"),
  });
  const disk = { ...bosDisk(), yoksayilanDosyalar: ["urun/eklenti/src/uretilen.ts"] } as DiskAnlikGoruntu;
  const kimlikler = omurgaTanilari(programlar, kodIndeksle(programlar), disk)
    .filter((x) => x.tani.kod === "meyve-dosyası-eksik")
    .map((x) => x.tani.mesaj.match(/Kod "([^"]+)"/)?.[1]);
  assert.deepEqual(kimlikler, ["KOD-KAYIP"], "adıyla yok sayılan derleme çıktısı susmalı, öteki karşılıksız beyan ateşlemeli");

  // Ayrıştırıcı yalnız sabit yolları alır: joker, dizin deseni ve eğik çizgisiz ad her
  // derinlikte eşleştiği için tek bir yol adlandırmaz; olumsuzlama ayrı döner.
  const s = yoksaymaSabitYollari("# yorum\nsrc/uretilen.ts\n*.vsix\ndist/\nkoksuz.ts\n/kokte.ts\nsrc/*.js\n!src/geri.ts\n", "urun/eklenti");
  assert.deepEqual(s.yoksay, ["urun/eklenti/src/uretilen.ts", "urun/eklenti/kokte.ts"]);
  assert.deepEqual(s.geriAl, ["urun/eklenti/src/geri.ts"]);

  // Üretim yolu: diskTara gizli yok sayma dosyasını girdi saymaz fakat okur; iç içe
  // dosya kendi dizinine göre çözülür ve olumsuzlanan yol muafiyetten düşer.
  const kok = mkdtempSync(join(tmpdir(), "sarmal-yoksay-"));
  try {
    writeFileSync(join(kok, ".gitignore"), "urun/eklenti/src/uretilen.ts\nurun/eklenti/src/geri.ts\n");
    mkdirSync(join(kok, "urun", "eklenti"), { recursive: true });
    writeFileSync(join(kok, "urun", "eklenti", ".gitignore"), "src/ic.ts\n!src/geri.ts\n");
    const tarama = diskTara(kok);
    assert.deepEqual([...(tarama.yoksayilanDosyalar ?? [])].sort(), ["urun/eklenti/src/ic.ts", "urun/eklenti/src/uretilen.ts"]);
    assert.ok(!tarama.girdiler.some((g) => g.yol.endsWith(".gitignore")), "yok sayma dosyası girdi sayılmamalı");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("proje: ilişki sınıfları, mimari bağı ve üretim kökeni", () => {
  const programlar = harita({
    "a.sar": `Proje( kod: PRJ-ILS, rejim: esnek ) {\n  Blok( kod: BLK-I ) {\n    Blok( kod: BLK-IC ) { }\n    Adım( kod: ADM-I, ne: "iş", üretir: [ ADM-J ], bağımlı: [ ADM-J, ADM-J ] )\n    Adım( kod: ADM-J, ne: "iş" )\n  }\n  Katman( kod: KAT-I, ad: "k", bağımlı: [ ADM-J ], sıra: "1" ) { }\n}\n`,
  });
  const t = iliskiSinifiTanilari(programlar, kodIndeksle(programlar));
  uretildi("ilişki-sınıfı-ihlali", t);
  uretildi("mimari-bağı-ihlali", t);
  uretildi("yürütme-kenarı-sözleşmesi", t);
  uretildi("üretim-kökeni-ihlali", t);
  uretildi("deterministik-sıra-ihlali", t);
});

test("yürütme kenarı: kapsayıcının ZEMİN bağı meşrudur, YÜRÜTME bağı ihlaldir", () => {
  // Kanonun iki hükmü birlikte okunur. MIM ve ORK, `katmansız-teknoloji` tanısıyla
  // Katman'ın teknoloji bağı taşımasını ZORUNLU kılar; ORK-1.2 ise `kapsayıcı-kenar`
  // ile yürütme sırasının Adım'da kurulmasını şart koşar. İkisi çelişmez çünkü iki
  // ayrı kenardan söz ederler — fakat ikisi de `bağımlı:` alanını kullanır, dolayısıyla
  // ayrımı yapabilecek tek ölçüt hedefin TİPİDİR.
  //
  // Ölçülmüş kusur (2026-07-29): kural hedefe hiç bakmadan ateşliyordu; canlı depoda
  // ürettiği yüz altmış altı bulgunun tamamı yanlış pozitifti — yüz on beşi Takım,
  // otuzu Teknoloji hedefliyordu. Motor kendi karşılama kartının öğrettiği deseni
  // ihlal sayıyordu.

  // ① MEŞRU ZEMİN: Katman teknolojiye ve takıma bağlanır — tanı ÜRETİLMEMELİ.
  const zemin = harita({
    "a.sar": `Proje( kod: PRJ-ZEMIN, rejim: esnek ) {\n  Blok( kod: BLK-Z ) {\n    Katman( kod: KAT-Z, ad: "arkayuz", bağımlı: [ TEK-Z, TAKIM-Z ] ) {\n      Adım( kod: ADM-Z, ne: "iş", durum: beklemede )\n    }\n  }\n}\n`,
    "tek.sar": `Teknoloji( kod: TEK-Z, ne: "t" )\nTakım( kod: TAKIM-Z, ne: "ekip" )\n`,
  });
  const tZemin = iliskiSinifiTanilari(zemin, kodIndeksle(zemin));
  const zeminKodlari = taniKodlari(tZemin);
  assert.ok(!zeminKodlari.includes("yürütme-kenarı-sözleşmesi"),
    `Katman'ın teknoloji/takım zemini ihlal sayıldı — kanon bu bağı ZORUNLU kılar. Üretilenler: ${[...new Set(zeminKodlari)].join(" · ") || "hiçbiri"}`);

  // ② GERÇEK İHLAL: Katman başka bir Adıma bağımlı — tanı ÜRETİLMELİ.
  const ihlal = harita({
    "a.sar": `Proje( kod: PRJ-IHLAL, rejim: esnek ) {\n  Blok( kod: BLK-I2 ) {\n    Katman( kod: KAT-I2, ad: "k", bağımlı: [ ADM-ONCE ] ) {\n      Adım( kod: ADM-SONRA, ne: "iş", durum: beklemede )\n    }\n    Adım( kod: ADM-ONCE, ne: "iş", durum: beklemede )\n  }\n}\n`,
  });
  uretildi("yürütme-kenarı-sözleşmesi", iliskiSinifiTanilari(ihlal, kodIndeksle(ihlal)));
});

test("proje: kullanır kenarı, çapraz Proje ad-alanı ve seçilebilir Adım", () => {
  const programlar = harita({
    "a.sar": `Proje( kod: PRJ-A, rejim: esnek, kullanır: TEK-YANLIS ) {\n  Adım( kod: ADM-A, ne: "iş", durum: geliştirmede, bağımlı: [ ADM-B ] )\n}\n`,
    "b.sar": `Proje( kod: PRJ-B, rejim: esnek ) {\n  Adım( kod: ADM-B, ne: "iş", durum: beklemede )\n}\n`,
    "tek.sar": `Teknoloji( kod: TEK-YANLIS, ne: "t" )\n`,
  });
  const t = iliskiSinifiTanilari(programlar, kodIndeksle(programlar));
  uretildi("kullanır-kenarı-ihlali", t);
  uretildi("çapraz-proje-ad-alanı", t);
  // KPS-SIR-A01: seçilebilirlik grafın genişletilmiş öncül listesini okur ve
  // ilişki sınıfı üreticisinden Faz sırası üreticisine taşınmıştır.
  assert.equal(t.filter((x) => x.tani.kod === "seçilemez-adım-yürütümü").length, 0, "tanı eski üreticide ikinci kez basılmamalı");
  const s = fazSirasiTanilari(dagKur(programlar));
  uretildi("seçilemez-adım-yürütümü", s);
  assert.equal(s.find((x) => x.tani.kod === "seçilemez-adım-yürütümü")!.tani.duzey, "uyarı");
});

test("proje: Döngü sonlanması ve Kapı kabul kanıtı", () => {
  const programlar = harita({
    "a.sar": `Proje( kod: PRJ-DNG, rejim: esnek ) {\n  Döngü( kod: DNG-F, tetik: koşul, koşar: YOK-BOYLE )\n  Kapı( kod: KPI-F )\n}\n`,
  });
  const t = iliskiSinifiTanilari(programlar, kodIndeksle(programlar));
  uretildi("döngü-sonlanması-eksik", t);
  uretildi("kapı-kabul-kanıtı-eksik", t);
});

test("proje: kimlik omurgası ve kurucu Projesinin ortak kimlik bağı", () => {
  const t = authTanilari(harita({
    "a.sar": `KimlikSağlayıcısı( kod: KMS-OKSUZ, tür: google )\nProje( kod: PRJ-KURUCU, rejim: katı, kurucu: "evet" )\n`,
  }));
  uretildi("auth-omurgası-ihlali", t);
  uretildi("founder-ortak-auth-eksik", t);
});

test("proje: iş bölümü, üretici-denetçi ayrılığı ve oturum sınırı", () => {
  const t = sefAkisiTanilari(harita({
    "a.sar": `Adım( kod: ADM-SEF, ne: "iş", durum: tamamlandı, üretici: "ETM-BIR", denetçi: "ETM-BIR", koşu: Koşum( kod: KSM-X, karar: "VERIFIED" ) )\nKoşum( kod: KSM-COK, adım: [ ADM-BIR, ADM-IKI ] )\n`,
  }));
  uretildi("üretici-denetçi-çakışması", t);
  uretildi("şef-akışı-ihlali", t);
  uretildi("oturum-adım-sınırı", t);
});

test("proje: dil, kenar tipi ve numara grafı hükümleri", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-dil-"));
  try {
    mkdirSync(join(kok, "yasa"), { recursive: true });
    writeFileSync(join(kok, "yasa", "hukum.md"), "**Hüküm:** elle yazılmış bağlayıcı metin.\n", "utf8");
    const programlar = harita({
      "a.sar": `Kural birinci( kod: DIL-1, ne: "b", dayanak: DIL-0, tanı: [ soz-dizim ] )\n`
        + `Kural ikinci( kod: DIL-1, ne: "i", dayanak: DIL-0 )\n`
        + `Kural ucuncu( kod: MIM-3, ne: "u", dayanak: DIL-0 )\n`
        + `Adım( kod: ADM-KNR, ne: "iş", tema: ADM-KNR )\n`,
    });
    const t = dilKanonTanilari(programlar, bosDisk(["yasa/hukum.md"]), kok);
    uretildi("kanonik-kaynak-biçimi", t);
    uretildi("orthografi-kaybı", t);
    uretildi("kenar-tip-uyuşmazlığı", t);
    uretildi("numara-grafı-uyumsuz", t);
    uretildi("madde-kodu-uyumsuz", t);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("DIL-5.1 ve STR-1.1 regresyonu: ilk alt madde ile Karar taşıyıcısı yanlış pozitif üretmez", () => {
  const programlar = harita({
    "yasa/kanon/dil.sar": `Karar( kod: DIL-0, durum: kilitli, ne: "kök" )\n`
      + `Karar( kod: DIL-1, durum: kilitli, ne: "bölüm", karar: "Hüküm; dayanak: DIL-0; ilgili: [DIL]." )\n`
      + `Kural ilkAltMadde( kod: DIL-1.1, ne: "ilk çocuk", dayanak: DIL-1 )\n`,
  });
  const dilTanilari = dilKanonTanilari(programlar, bosDisk(), ".");
  const stratejiTanilariSonucu = stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), ".");
  assert.equal(taniKodlari(dilTanilari).filter((kod) => kod === "madde-kodu-uyumsuz").length, 0);
  assert.equal(taniKodlari(stratejiTanilariSonucu).filter((kod) => kod === "kanon-kodu-uyumsuz").length, 0);
});

test("proje: öğretim kaynağı, başvuru sicili, bayatlık ve elle düzenleme", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-ogr-"));
  try {
    mkdirSync(join(kok, "ogrenme"), { recursive: true });
    writeFileSync(join(kok, "ogrenme", "ders.md"), "Bu adım zorunludur ve atlanamaz.\n", "utf8");
    writeFileSync(join(kok, "bayat.md"),
      "<!-- üretilmiştir: yok/olmayan.sar · mühür: abc123 -->\nmetin\n", "utf8");
    writeFileSync(join(kok, "elle.md"),
      "<!-- üretilmiştir: ogrenme/ders.md -->\n<!-- SARMAL:BOLGE -->\niçerik\n<!-- /SARMAL:BOLGE -->\nBu kural yasaktır.\n", "utf8");
    writeFileSync(join(kok, "basvuru.md"),
      "<!-- SARMAL:TAKSONOMI -->\neski içerik\n<!-- /SARMAL:TAKSONOMI -->\n", "utf8");
    const programlar = harita({
      "a.sar": `Beceri( kod: BCR-FIK, ne: "b" )\n`
        + `Bellek( kod: BLK-FIK, tür: ders, ne: "d", terfi: tamamlandı )\n`
        + `Adım( kod: ADM-OGR, ne: "iş", durum: tamamlandı ) {\n  Meyve( kod: MYV-KNN, tür: Kod, dosya: "yasa/kanon/dil.sar" )\n}\n`,
    });
    const t = ogretimTanilari(programlar, SNF, bosDisk(["ogrenme/ders.md", "bayat.md", "elle.md", "basvuru.md"]), kok);
    uretildi("öğretim-kaynak-drifti", t);
    uretildi("öğretim-bayat", t);
    uretildi("üretilmiş-öğretim-değiştirilmiş", t);
    uretildi("başvuru-sicil-drifti", t);
    uretildi("beceri-kartı-eksik", t);
    uretildi("kanıtsız-beceri-terfisi", t);
    uretildi("öğretim-etki-eksik", t);

    writeFileSync(join(kok, "basvuru-temiz.md"), taksonomiMd(SNF) + "\n", "utf8");
    const temiz = ogretimTanilari(new Map(), SNF, bosDisk(["basvuru-temiz.md"]), kok);
    assert.equal(temiz.filter((x) => x.tani.kod === "başvuru-sicil-drifti").length, 0,
      "üreticinin idempotent taksonomi bloğu kendi denetiminde drift sayılmamalıdır");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("proje: strateji, göç sırası, sınır, bağımlılık ve ölü iz hükümleri", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-str-"));
  try {
    mkdirSync(join(kok, "urun", "cekirdek"), { recursive: true });
    writeFileSync(join(kok, "urun", "cekirdek", "package.json"),
      JSON.stringify({ name: "fikstur", dependencies: { "bir-paket": "^1.0.0" } }), "utf8");
    const programlar = harita({
      "yasa/kanon/dil.sar": `Karar( kod: DIL-0, durum: kilitli, ne: "kök" )\n`
        + `Kural sapma( kod: DIL-4, ne: "s", dayanak: DIL-3, model: "gpt-5 sürümüne bağlıdır" )\n`,
      "plan.sar": `Adım( kod: ADM-SPEC, ne: "iş", aşama: "spec", durum: geliştirmede )\n`
        + `Adım( kod: ADM-MTR, ne: "iş", aşama: "motor", durum: tamamlandı, koşu: "bitti" )\n`
        + `Adım( kod: ADM-YAY, ne: "iş", yayın: "v", durum: tamamlandı, koşu: "bitti" )\n`
        + `Karar( kod: KAR-EMEKLI, durum: emekli, ne: "eski" )\n`
        + `Adım( kod: ADM-CANLI, ne: "iş", referans: [ KAR-EMEKLI ] )\n`,
    });
    const hamlar = new Map<string, string>([
      ["yasa/kanon/dil.sar", "// K-51 eski karara atıf\nKarar( kod: DIL-0 )\n"],
      // Kapalı kökün adı fikstürde SABİT YAZILMAZ (GOC-A06): ad değişince bu fikstür
      // kırılmaz, körleşir — nöbet artık ihlal görmez ve sınama yeşil kalırken
      // hiçbir şey ölçmez. Ad motorun tek kaynağından okunur.
      ["plan.sar", `-->|\n${GIZLI_KOK_ADI}/plan/gecmis.sar değerlendirme girdisidir.\n|<--\n`
        + `Adım( kod: ADM-ANLATI, görev: "${GIZLI_KOK_ADI}/plan/hedef.sar ayrı tarafta yaşar" )\n`
        + `const yol = "${GIZLI_KOK_ADI}/gizli.sar";\n`],
    ]);
    const t = stratejiTanilari(programlar, hamlar, kodIndeksle(programlar), kok);
    uretildi("unutma-kapısı-ihlali", t);
    uretildi("kanon-kodu-uyumsuz", t);
    uretildi("göç-sırası-ihlali", t);
    uretildi("göç-kapısı-eksik", t);
    uretildi("açık-gizli-sınır-ihlali", t);
    uretildi("çekirdek-bağımlılık-drifti", t);
    uretildi("yürütücü-bağımlılığı", t);
    uretildi("etki-yayın-kapısı-eksik", t);
    uretildi("ölü-iz", t);
    assert.equal(t.filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length, 1,
      "belge/anlatı atfı bağ değildir; yalnız yürütülebilir doğrudan erişim konuşmalıdır");
    const gizliKokTanilari = stratejiTanilari(programlar, hamlar, kodIndeksle(programlar), join("/tmp", GIZLI_KOK_ADI));
    assert.equal(gizliKokTanilari.filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length, 0,
      "gizli ürünün kendi kökündeki öz-başvuruları açık→gizli bağ sayılmamalıdır");

    // Sınırın hangi yakasında olduğumuz KLASÖR ADINDAN değil, projenin KENDİ
    // beyanından da okunur (Founder hükmü 2026-08-26): kapalı ürün kendi deposuna
    // ayrıldığı gün adı artık yer tutucuyla eşleşmez ve nöbet onu kendi evinde
    // haksız yere suçlardı. Beyan `gizli` ise nöbet susar; beyan yoksa ya da
    // `açık` ise konuşmaya devam eder — sessiz varsayım nöbeti gevşetmez.
    const beyanliGizli = harita({
      "anadizin.sar": `Proje( kod: PRJ-GIZLI, ad: "kapali", rejim: katı, görünürlük: gizli, ne: "kapalı ürün" ) { }\n`,
    });
    const beyanliTanilar = stratejiTanilari(beyanliGizli, hamlar, kodIndeksle(beyanliGizli), kok);
    assert.equal(beyanliTanilar.filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length, 0,
      "görünürlük: gizli beyan eden proje kendi evinde sınır ihlaliyle suçlanamaz");

    const beyanliAcik = harita({
      "anadizin.sar": `Proje( kod: PRJ-ACIK, ad: "acik", rejim: katı, görünürlük: açık, ne: "açık araç" ) { }\n`,
    });
    const acikTanilar = stratejiTanilari(beyanliAcik, hamlar, kodIndeksle(beyanliAcik), kok);
    assert.ok(acikTanilar.some((x) => x.tani.kod === "açık-gizli-sınır-ihlali"),
      "görünürlük: açık beyan eden projede nöbet susarsa gerçek sızıntı görünmez olur");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// HST-MTR-A09: `Kural ad( … )` biçiminde ADLI yazılan Kural ayrıştırıcıda `kuralTanım`
// türüne düşer. Ölü iz toplayıcısının emekli envanteri ve kaynak kenar taraması yalnız
// `widget` türünü gezdiği için adlı Kuralın emekli karara verdiği dayanak uyarı
// üretmiyordu; aynı bağın widget biçimli GenelKural karşılığı ise üretiyordu. Körlük,
// BKM-BUG-A12'nin uygulanmamış-karar bekçisinde onardığı adlı bildirim körlüğünün ikizidir.
test("proje: emekli karara adlı Kuralla bağlanan dayanak ölü iz üretir; GenelKural biçimindeki bağın uyarısı değişmez (HST-MTR-A09)", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-oluiz-"));
  try {
    const programlar = harita({
      "yasa/kararlar.sar": `Karar( kod: KRR-EMEKLI, durum: emekli, ne: "eski", karar: "k", gerekçe: "g" )\n`
        + `Karar( kod: KRR-CANLI, durum: kilitli, ne: "canlı", karar: "k", gerekçe: "g" )\n`,
      "yasa/anayasa.sar": `Anayasa( kod: ANY-ORNEK, ad: "Örnek Anayasa", ne: "fikstür" ) {\n`
        + `  Kural adliKural( kod: KRL-ADLI, otorite: anayasa, katman: niyet, kapsam: genel, dayanak: [ KRR-EMEKLI ], ne: "adlı biçimde yazılmış kural" )\n`
        + `  GenelKural( kod: KRL-ADSIZ, ad: "adsizKural", otorite: anayasa, katman: niyet, kapsam: genel, dayanak: [ KRR-EMEKLI ], ne: "widget biçiminde yazılmış kural" )\n`
        + `  Kural canliKural( kod: KRL-CANLI, otorite: anayasa, katman: niyet, kapsam: genel, dayanak: [ KRR-CANLI ], ne: "canlı karara bağlı kural" )\n`
        + `  Kural eskiKural( kod: KRL-EMEKLI, durum: emekli, otorite: anayasa, katman: niyet, kapsam: genel, dayanak: [ KRR-EMEKLI ], ne: "emekli adlı kural" )\n`
        + `}\n`,
      "plan.sar": `Adım( kod: ADM-CANLI, ne: "iş", referans: [ KRL-EMEKLI ] )\n`,
    });
    const oluIz = stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), kok, undefined, bosDisk())
      .filter((x) => x.tani.kod === "ölü-iz");
    const yer = (kaynak: string, kenar: string, iz: string) =>
      oluIz.find((x) => x.tani.mesaj.includes(`"${iz}"`) && x.tani.mesaj.includes(`(${kaynak} düğümünün "${kenar}" kenarı)`));

    // Kırmızıdan yeşile: adlı Kuralın emekli karara verdiği dayanak uyarı üretir ve
    // bulgu adlı Kuralın kendi dosyasını ve dayanak değerinin konumunu gösterir.
    const adli = yer("KRL-ADLI", "dayanak", "KRR-EMEKLI");
    assert.ok(adli, `adlı Kuralın emekli dayanağı ölü iz üretmeli — gelen: ${JSON.stringify(oluIz.map((x) => x.tani.mesaj))}`);
    assert.equal(adli.dosya, "yasa/anayasa.sar");
    assert.equal(adli.tani.satir, 2);
    // Emekli envanterinin öteki yüzü: emekli beyanlı adlı Kural da envantere girer ve
    // ona canlı kenarla bağlanan Adım aynı uyarıyı alır.
    assert.ok(yer("ADM-CANLI", "referans", "KRL-EMEKLI"),
      "emekli beyanlı adlı Kurala verilen canlı referans da ölü iz üretmeli");

    // Regresyon: widget biçimli GenelKural'ın aynı bağı önceki düzey, metin ve konumla uyarı üretir.
    const adsiz = yer("KRL-ADSIZ", "dayanak", "KRR-EMEKLI");
    assert.ok(adsiz, "GenelKural biçimindeki bağın uyarısı kaybolmamalı");
    assert.equal(adsiz.dosya, "yasa/anayasa.sar");
    assert.equal(adsiz.tani.satir, 3);
    assert.equal(adsiz.tani.mesaj,
      `"KRR-EMEKLI" artık kanonik anlam taşımıyor fakat etkin kapsamda duruyor (KRL-ADSIZ düğümünün "dayanak" kenarı). `
      + `Ölü izin korunması, yürürlükten kalkmış seçeneği canlıymış gibi gösterir.`);

    // Canlı karara bağlı Kural ile kendisi emekli olan Kuralın kenarı konuşmaz; toplam tam üçtür.
    assert.equal(yer("KRL-CANLI", "dayanak", "KRR-CANLI"), undefined);
    assert.equal(yer("KRL-EMEKLI", "dayanak", "KRR-EMEKLI"), undefined,
      "kendisi emekli olan düğümün kenarı canlı kenar sayılmaz");
    assert.equal(oluIz.length, 3, `beklenen üç ölü iz, gelen: ${JSON.stringify(oluIz.map((x) => x.tani.mesaj))}`);
    assert.ok(oluIz.every((x) => x.tani.duzey === "uyarı"), "ölü iz tanısının düzeyi değişmez");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// (a) İÇERİK biçimli sızıntı: kapalı üründeki eşik envanterinden türeyen ikinci
//     dalga sabitleri açık taraftaki bir belgeye düz metin olarak düşerse nöbet
//     kırmızıya döner. Bu fikstür kapalı varlığın adını HİÇ anmaz; yol biçimli
//     nöbetin göremediği körlüğün kapandığını gösteren şey tam olarak budur.
//
//     FİKSTÜR SAYILARI UYDURMADIR (0.9/0.4 · 7): nöbetçi biçim tanıdığı için
//     sınama gerçek ayarlanmış değere ihtiyaç duymaz. Kapalı sabiti buraya
//     yazmak, sızıntıyı kapatan turun kendi süitinde sızıntı açması olurdu.
test("proje: sınır nöbeti içerik biçimli sızıntıyı belge yüzeyinde yakalar", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-sizinti-"));
  try {
    mkdirSync(join(kok, "plan"), { recursive: true });
    writeFileSync(join(kok, "plan", "yol.md"),
      "# Yol haritası\n"
      + "- Karar-motoru eşikleri — conf <0.9→eskale, <0.4→reject.\n"
      + "- Strateji-seçici — single/sequential/parallel/debate + fallback.\n"
      + "- Tetikleyici koreografisi — risk→debate→human-escalate + 7-özellikli risk.\n", "utf8");
    const programlar = harita({ "plan.sar": `Adım( kod: ADM-SIZ, ne: "iş" )\n` });
    const t = stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), kok);
    const sinir = t.filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali");
    assert.equal(sinir.length, 4,
      "dört ikinci-dalga izi de (karar eşiği · strateji kümesi · koreografi · risk özelliği) yakalanmalıdır");
    assert.ok(sinir.every((x) => x.dosya === "plan/yol.md"),
      "bulgu sızıntının yaşadığı belge dosyasını göstermelidir");
    assert.ok(sinir.some((x) => x.tani.satir === 2),
      "bulgu sızan satırı adreslemelidir");

    // Kapalı varlığın KENDİ kökünde aynı sabitler meşrudur: envanterin evi orasıdır.
    const gizliKok = stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), join("/tmp", GIZLI_KOK_ADI));
    assert.equal(gizliKok.filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length, 0,
      "kapalı ürün kendi eşik envanterini taşıdığı için kendi kökünde alarm üretilmez");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// (b) YANLIŞ ALARM YOK: açık kaynak minimal sürüm (birinci dalga · ZKA-A06 ajan
//     eşleyici puanlaması) Founder hükmüyle açık tarafta YAYIMLANIR. Nöbetçi bu
//     meşru sabitlerde susmalıdır. Sınama ayrımın gerçekten çalıştığını da ölçer:
//     aynı satır kaydı taşıyınca sessiz, kaydı kalkınca sesli olmalıdır — yoksa
//     "yanlış alarm yok" iddiası boş yere geçerdi.
test("proje: sınır nöbeti açık kaynak minimal sürümün meşru sabitlerinde susar", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-minimal-"));
  try {
    mkdirSync(join(kok, "plan"), { recursive: true });
    writeFileSync(join(kok, "plan", "minimal.md"),
      "# Açık kaynak minimal sürüm\n"
      + "- Ajan-matcher skorlama — `alan.30+dil.20+başarı.25+hız.10+hata.15`, eşik 0.80/0.60.\n"
      + "  Bu kalem birinci dalgadadır (ZKA-A06) ve taşınmaz.\n", "utf8");
    const programlar = harita({ "plan.sar": `Adım( kod: ADM-MIN, ne: "iş" )\n` });
    const t = stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), kok);
    assert.equal(t.filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length, 0,
      "eşleyici ağırlık vektörü ile kabul eşikleri açık kaynak minimal sürümün parçasıdır, sızıntı değildir");

    // VALF DARALTILDI (Founder hükmü 2026-08-05): muafiyet somut kaleme bağlıdır,
    // sihirli sözcüğe değil. Kapalı bir eşiği açık tarafa yazıp yanına iyi
    // niyetle "minimal sürüm" notu düşmek nöbetçiyi SUSTURMAZ; susturabilseydi
    // valf, bugün kapatılan kusurun aynısını başka kılıkta geri getirirdi.
    writeFileSync(join(kok, "plan", "minimal.md"),
      "# İbare taşısa da kapalı kalem sesli çıkar\n"
      + "- Karar eşiği conf <0.9→eskale, <0.4→reject — açık kaynak minimal sürüm kapsamındadır.\n", "utf8");
    assert.ok(
      stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), kok)
        .filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length > 0,
      "ibare yazmak kapalı kalemi muaf kıldı; kaçış valfi daraltılmamış");
    writeFileSync(join(kok, "plan", "minimal.md"),
      "# Kayıtsız ikiz\n"
      + "- Karar eşiği conf <0.9→eskale, <0.4→reject.\n", "utf8");
    assert.equal(
      stratejiTanilari(programlar, new Map(), kodIndeksle(programlar), kok)
        .filter((x) => x.tani.kod === "açık-gizli-sınır-ihlali").length, 1,
      "kaydı olmayan aynı sabit sızıntıdır; muafiyet satırı körü körüne geçirmemelidir");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("proje: tip evreni, omurga tipleri, şema sözleşmesi ve katkılı örtü", () => {
  const eksikSnf: Siniflama = {
    ...SNF,
    widgetTipleri: [{ ad: "Adım", aile: "plan", ne: "iş" }, { ad: "Hayalet", aile: "yok-aile", ne: "t" }],
    semalar: {},
    izinliSarma: { "Adım": ["Bilinmeyen"] },
    zorunluKenarlar: {},
  };
  const t = tipEvreniTanilari(eksikSnf, { semalar: { "Adım": { zorunlu: ["kod"], enum: { durum: ["x"] } } } } as object, "ana.sar");
  uretildi("tip-evreni-eksik", t);
  uretildi("omurga-tipi-eksik", t);
  uretildi("şema-tanımı-eksik", t);
  uretildi("örtü-ihlali", t);
});

test("proje: terfi kanıtı üç bağıyla birlikte istenir", () => {
  const t = terfiKanitiTanilari(harita({
    "a.sar": `Kural sertKural( kod: KUR-TRF, ne: "k", otorite: anayasa, katman: yapısal, kapsam: Adım, düzey: hata )\n`,
  }));
  uretildi("terfi-kanıtı-eksik", t);
});

test("proje: yüzey, prizma, ikiz, idempotans ve palet hükümleri", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-yuz-"));
  try {
    mkdirSync(join(kok, "urun", "eklenti", "src"), { recursive: true });
    writeFileSync(join(kok, "kaynak.sar"), `Adım( kod: ADM-Y, ne: "iş" )\n`, "utf8");
    writeFileSync(join(kok, "kaynak.json"), `{ "elle": true }\n`, "utf8");
    writeFileSync(join(kok, "kaynak.md"), "Bu hüküm zorunludur.\n", "utf8");
    writeFileSync(join(kok, "bolge.md"),
      "<!-- SARMAL:BOLGE -->\na\n<!-- /SARMAL:BOLGE -->\n<!-- SARMAL:BOLGE -->\nb\n<!-- /SARMAL:BOLGE -->\n", "utf8");
    writeFileSync(join(kok, "urun", "eklenti", "src", "yuz.ts"), `const t = { kod: "uydurma-yüzey-kodu" };\n`, "utf8");
    const programlar = harita({
      "a.sar": `Ekran( ne: "kimliksiz ekran" ) {\n  Metin( kod: MTN-Y, stil: "olmayan-rol", ne: "m" )\n}\n`,
    });
    const disk = bosDisk(["kaynak.sar", "kaynak.json", "kaynak.md", "bolge.md"]);
    const t = yuzTanilari(programlar, SNF, disk, kok);
    uretildi("prizma-kaynak-ayrışması", t);
    uretildi("eş-yetkili-yüz-ikizi", t);
    uretildi("yüz-idempotans-drifti", t);
    uretildi("geliştirme-yüzü-drifti", t);
    uretildi("yüzey-sözleşmesi-eksik", t);
    uretildi("palet-yüz-drifti", t);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// ══ A07 · KURAL VE ORKESTRASYON (dokuz tanı) ════════════════════════════════

test("kural: hüküm türü, sözleşme üçlüsü ve terfi kapısı", () => {
  const kaynak = `Karar( kod: KAR-KSL, durum: kilitli, ne: "k", koşul: sayı > 3 )\n`
    + `Kural eksikKural( kod: KUR-EKS, ne: "e" )\n`
    + `Kural terfiKuralı( kod: KUR-TER, ne: "t", otorite: anayasa, katman: yapısal, kapsam: Adım,\n`
    + `                   düzey: hata, tanı: [ orthografi-kaybı ] )\n`;
  const t = kuralDenetle(ayr(kaynak), SNF, "fikstur.sar");
  uretildi("hüküm-türü-uyumsuz", t);
  uretildi("kural-sözleşmesi-eksik", t);
  uretildi("tanı-terfi-kapısı-ihlali", t);
});

test("orkestrasyon: tanı sözleşmesi, kapsam, Proje kimliği ve yüz tutarlılığı", () => {
  // KPS-AYR-A01: hüküm artık Proje kökü SAYISINI değil gruplamanın TAMLIĞINI
  // ölçer. İki kökün yan yana durması tek başına kusur değildir; kusur, bir
  // bulgunun hiçbir Proje evine giremeyip çatı kimliğinde kalmasıdır. Fikstür
  // bu yüzden iki ayrı kökün DIŞINDA bir plan dosyası taşır: o dosyanın
  // bulgusu evsiz kalır ve tanı gerçek sebebiyle doğar.
  const kok = mkdtempSync(join(tmpdir(), "sarmal-ork-"));
  try {
    mkdirSync(join(kok, "bir"), { recursive: true });
    mkdirSync(join(kok, "iki"), { recursive: true });
    mkdirSync(join(kok, "disarida"), { recursive: true });
    writeFileSync(join(kok, "fikstur_anadizin.sar"),
      `-->|\n## Amaç\nFikstür.\n## Kapsam\nFikstür.\n## Sonuç\nFikstür.\n|<--\n`
      + `ÇalışmaAlanı( kod: CAL-FIK ) {\n`
      + `  Kitaplık( kod: KTP-BIR, yol: "bir/", ne: "Birinci kök." )\n`
      + `  Kitaplık( kod: KTP-IKI, yol: "iki/", ne: "İkinci kök." )\n`
      + `  Kitaplık( kod: KTP-DIS, yol: "disarida/", ne: "Hiçbir Projenin malı olmayan gövde." )\n`
      + `}\n`, "utf8");
    writeFileSync(join(kok, "bir", "bir_anadizin.sar"), `Proje( kod: PRJ-BIR, rejim: esnek )\n`, "utf8");
    writeFileSync(join(kok, "iki", "iki_anadizin.sar"), `Proje( kod: PRJ-IKI, rejim: esnek )\n`, "utf8");
    writeFileSync(join(kok, "disarida", "plan.sar"),
      `Adım( kod: ADM-EVSIZ, durum: beklemede, ne: "Hiçbir Proje kökünün altında yaşamayan iş." )\n`, "utf8");
    const sonuc = denetimKos(kok, { snfYol: SNF_YOL, bugun: "2026-07-27" });
    const tumu = sonuc.akis.flatMap((r) => r.tanilar);
    uretildi("proje-tanı-kimliği-uyumsuz", tumu);
    const kimlik = tumu.find((x) => x.kod === "proje-tanı-kimliği-uyumsuz")!;
    assert.match(kimlik.mesaj, /disarida\/plan\.sar/, "tanı evsiz dosyayı adıyla söylemeli");
    assert.equal(sonuc.atlananKapilar?.length ?? 0, 0,
      `zorunlu denetim kapısı düştü: ${(sonuc.atlananKapilar ?? []).join(" · ")}`);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("kök denetim: proje dışı .md notundaki bilgi bulgusu proje-tanı-kimliği-uyumsuz hatasına dönüşmez", () => {
  // İki belirti birlikte ölçülür. Birincisi, ML öneki gerçek bir Adımda yaşarken
  // standart algoritma adının karşılıksız metin atfı doğurmamasıdır. İkincisi,
  // aynı nottaki gerçek bilgi bulgusunun kök denetimde HATA kimliğine
  // yükselmemesidir. .sar gövdesindeki evsiz bulgu bu hükmün konusu olarak kalır
  // ve yukarıdaki sınama onu ayrıca tutar.
  const kok = mkdtempSync(join(tmpdir(), "sarmal-md-bilgi-"));
  try {
    mkdirSync(join(kok, "bir", "plan"), { recursive: true });
    mkdirSync(join(kok, "iki"), { recursive: true });
    mkdirSync(join(kok, "notlar"), { recursive: true });
    writeFileSync(join(kok, "cati_anadizin.sar"),
      `-->|\n## Amaç\nFikstür.\n## Kapsam\nFikstür.\n## Sonuç\nFikstür.\n|<--\n`
      + `ÇalışmaAlanı( kod: CAL-FIK ) {\n`
      + `  Kitaplık( kod: KTP-BIR, yol: "bir/", ne: "Birinci kök." )\n`
      + `  Kitaplık( kod: KTP-IKI, yol: "iki/", ne: "İkinci kök." )\n`
      + `}\n`, "utf8");
    writeFileSync(join(kok, "bir", "bir_anadizin.sar"),
      `Proje( kod: PRJ-BIR, rejim: esnek, ne: "bir" ) {\n  Raf( kod: RAF-PLN, yol: "plan/", ne: "plan" )\n}\n`, "utf8");
    writeFileSync(join(kok, "bir", "plan", "is.sar"),
      `Adım( kod: ML-MODEL-A01, durum: beklemede, ne: "Model işi." )\n`
      + `Adım( kod: ADM-VAR-A01, durum: beklemede, ne: "Gerçek adım." )\n`, "utf8");
    writeFileSync(join(kok, "iki", "iki_anadizin.sar"),
      `Proje( kod: PRJ-IKI, rejim: esnek, ne: "iki" )\n`, "utf8");
    writeFileSync(join(kok, "notlar", "algoritma.md"),
      "Anahtar kapsülleme ML-KEM-768, imza ML-DSA-65. Kırık adım ADM-YOK-A99.\n", "utf8");
    const sonuc = denetimKos(kok, { snfYol: SNF_YOL, bugun: "2026-12-11", tamListe: true });
    const tumu = sonuc.akis.flatMap((r) => r.tanilar);
    const metin = tumu.filter((t) => t.kod === "karşılıksız-metin-atfı");
    for (const ad of ["ML-KEM-768", "ML-DSA-65"]) {
      assert.ok(!tumu.some((t) => t.mesaj.includes(ad)), `${ad} kök denetimde Sarmal kodu sanılmamalı`);
    }
    assert.ok(metin.some((t) => t.mesaj.includes("ADM-YOK-A99") && t.duzey === "bilgi"),
      "gerçek kırık kod bilgi bulgusu olarak kalmalı");
    assert.deepEqual(tumu.filter((t) => t.kod === "proje-tanı-kimliği-uyumsuz"), [],
      "proje dışı nottaki bilgi bulgusu HATA kimliğine dönüşmemeli");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("YAS-3.3 regresyonu: örnek dünyasındaki Proje ürün kimliği sayımına girmez", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-ork-ornek-"));
  try {
    // KPS-IND-A01: ders dünyası öğreti kitaplığına demirlidir; fikstür oraya konur.
    mkdirSync(join(kok, "ogreti", "ornek"), { recursive: true });
    writeFileSync(join(kok, "fikstur_anadizin.sar"),
      `Proje( kod: PRJ-URUN, rejim: esnek )\n`, "utf8");
    writeFileSync(join(kok, "ogreti", "ornek", "ders.sar"),
      `Proje( kod: PRJ-DERS, rejim: esnek )\n`, "utf8");
    const sonuc = denetimKos(kok, { snfYol: SNF_YOL, bugun: "2026-07-27" });
    const kimlikTanilari = sonuc.akis.flatMap((r) => r.tanilar)
      .filter((x) => x.kod === "proje-tanı-kimliği-uyumsuz");
    assert.equal(kimlikTanilari.length, 0);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("orkestrasyon: sözleşme, kapsam karışması, yüz uyumsuzluğu ve tam yeşil hükmü", () => {
  // Bu beş hüküm ancak MOTOR bozulduğunda sağlanır; fikstür arızayı enjekte eder.
  const konum = { satir: 1, sutun: 1 };
  const t = orkestrasyonTanilari({
    uretilen: [
      // Önerisi olmayan ve sicilde bulunmayan tanı → sözleşme ihlali.
      { dosya: "a.sar", tani: { duzey: "uyarı", kod: "uydurma-kimlik", mesaj: "bulgu", satir: 1, sutun: 1 } },
      // Aynı kimlik iki ayrı düzeyde → yüzler arası bozulma.
      { dosya: "a.sar", tani: { duzey: "hata", kod: "rejim-beyanı-eksik", mesaj: "m", satir: 1, sutun: 1, oneri: "Örnek: yaz" } },
      { dosya: "b.sar", tani: { duzey: "bilgi", kod: "rejim-beyanı-eksik", mesaj: "m", satir: 1, sutun: 1, oneri: "Örnek: yaz" } },
      // Örneksiz öneri → öğretim yüzü düzeltmeyi öğretmiyor.
      { dosya: "c.sar", tani: { duzey: "bilgi", kod: "ölü-iz", mesaj: "m", satir: 1, sutun: 1, oneri: "bunu düzelt" } },
    ],
    // Tek-dosya kapsamındaki kimlik Proje kapısında üretilmiş → kapsam karışması.
    projeKapisi: [{ dosya: "a.sar", tani: { duzey: "bilgi", kod: "şema-dışı-alan", mesaj: "m", satir: 1, sutun: 1, oneri: "Örnek: yaz" } }],
    projeKodlari: new Set<string>(["PRJ-BIR"]),
    atlananKapilar: ["rejim"],
    sicil: new Set(YENI_TANI_KODLARI),
    anaEtiket: "ana.sar",
  });
  void konum;
  uretildi("tanı-sözleşmesi-uyumsuz", t);
  uretildi("tanı-kapsamı-karışması", t);
  uretildi("tanı-yüzü-uyumsuz", t);
  uretildi("öğretim-yüzü-uyumsuz", t);
  uretildi("sahte-tam-yeşil", t);
});

test("orkestrasyon: atlanan zorunlu kapı varken sonuç tam yeşil dönemez", () => {
  const temiz = orkestrasyonTanilari({
    uretilen: [], projeKapisi: [], projeKodlari: new Set<string>(),
    atlananKapilar: [], sicil: new Set(YENI_TANI_KODLARI), anaEtiket: "ana.sar",
  });
  assert.deepEqual(temiz, [], "temiz koşumda orkestrasyon hükmü bulgu üretmemeli");
});

test("orkestrasyon: tanı doğası yanlış sunum yüzeyine yönlendirilirse yakalanır (YUZ-3.3)", () => {
  // GOC-MOTOR-A08 · devredilen bulgu D-4: kanonun ilan ettiği YETMİŞİNCİ tanı.
  // Hüküm ancak bir YÖNLENDİRME TABLOSU varken konuşur; tablo verilmezse
  // yönlendirilmemiş bir tanının yanlış yüzeye düşmesi de mümkün değildir.
  const ortak = {
    projeKapisi: [], projeKodlari: new Set<string>(), atlananKapilar: [],
    sicil: new Set(YENI_TANI_KODLARI), anaEtiket: "ana.sar",
  };
  const uretilen = [
    // Drift doğası (uyarı) — Problems'a aittir, Bildirimler'e yönlendirilmiş.
    { dosya: "a.sar", tani: { duzey: "uyarı" as const, kod: "rejim-beyanı-eksik", mesaj: "m", satir: 1, sutun: 1, oneri: "Örnek: `rejim: katı` yaz." } },
    // İleri-bağlam doğası — Hatırlatıcılar'a aittir, Problems'a yönlendirilmiş.
    { dosya: "b.sar", tani: { duzey: "bilgi" as const, kod: "açık-hatırlatıcı", mesaj: "m", satir: 1, sutun: 1, oneri: "Örnek: `durum: tamamlandı` yaz." } },
  ];
  const karisik = orkestrasyonTanilari({
    ...ortak, uretilen,
    yuzeyAtamalari: new Map([["rejim-beyanı-eksik", "bildirimler" as const], ["açık-hatırlatıcı", "problems" as const]]),
  });
  uretildi("tanı-yüzeyi-karışması", karisik);
  assert.equal(karisik.filter((t) => t.tani.kod === "tanı-yüzeyi-karışması").length, 2,
    "iki ayrı doğa da yanlış yüzeye düşmüş — ikisi de bulgu vermeli");

  // Doğru yönlendirme SUSAR (yanlış-pozitif nöbeti).
  const dogru = orkestrasyonTanilari({
    ...ortak, uretilen,
    yuzeyAtamalari: new Map([["rejim-beyanı-eksik", "problems" as const], ["açık-hatırlatıcı", "hatırlatıcılar" as const]]),
  });
  assert.equal(dogru.filter((t) => t.tani.kod === "tanı-yüzeyi-karışması").length, 0,
    "doğru yönlendirilmiş tanı bulgu üretmemeli");

  // Tablo YOKSA hüküm susar — yapılmamış yönlendirme bozulmuş sayılamaz.
  assert.equal(orkestrasyonTanilari({ ...ortak, uretilen })
    .filter((t) => t.tani.kod === "tanı-yüzeyi-karışması").length, 0);
});

test("proje: vadesi geçmiş mevsim açık iş sarıyorsa ORK-8 tanısı fikstürle doğar", () => {
  // Faz ile sardığı Blok AYRI dosyalardadır — kararın neden proje kapsamında
  // verildiğinin fikstürdeki kanıtı budur (Founder ölçümü 2026-08-27).
  const programlar = harita({
    "is/plan/faz.sar": `Faz( kod: FAZ-GECMIS, ad: "Mevsim", hedefTarih: "2026-07-31" ) {\n  çağır BLK-F\n}\n`,
    "is/plan/govde.sar": `Blok( kod: BLK-F, ad: "gövde" ) {\n  Katman( kod: KAT-MVS, ad: "katman" ) {\n    AltKatman( kod: ALT-MVS, ad: "modül" ) {\n      Adım( kod: ADM-MVS, durum: geliştirmede, ne: "süren iş" )\n    }\n  }\n}\n`,
  });
  const t = mevsimVadeTanilari(programlar, "2026-08-27");
  uretildi("mevsim-vadesi-geçti", t);
  assert.equal(t.length, 1);
  assert.equal(t[0].tani.duzey, "bilgi");
});

test("proje: mühürlendiğini yazan mevsim açık iş sarıyorsa ORK-8 mühür tanısı fikstürle doğar", () => {
  // Ölçüt metnin iddiası değil grafın sayısıdır; tarih okunmaz, çözücü vade
  // bekçisiyle ortaktır (KPS-MVS-A01 ikinci teslim · kontrolcü hükmü 2026-09-10).
  const programlar = harita({
    "is/plan/faz.sar": `Faz( kod: FAZ-MUHURLU, ad: "Mevsim", ne: "Bu mevsim MÜHÜRLENDİ" ) {\n  çağır BLK-M\n}\n`,
    "is/plan/govde.sar": `Blok( kod: BLK-M, ad: "gövde" ) {\n  Katman( kod: KAT-MHR, ad: "katman" ) {\n    AltKatman( kod: ALT-MHR, ad: "modül" ) {\n      Adım( kod: ADM-MHR, durum: beklemede, ne: "bekleyen iş" )\n    }\n  }\n}\n`,
  });
  const t = mevsimMuhurTanilari(programlar);
  uretildi("mevsim-mührü-çelişkili", t);
  assert.equal(t.length, 1);
  assert.equal(t[0].tani.duzey, "bilgi");
});

test("proje: hiçbir Proje köküne çözülemeyen Faz MIM-1.2 projesiz Faz gözlemini fikstürle doğurur", () => {
  // KPS-FAZ-A02 (Founder hükmü 2026-09-19): bağ klasörden kurulur ve kurulamadığı
  // hâl susmaz. Plan dosyası hiçbir Proje kökünün altında yaşamamaktadır.
  const programlar = harita({
    "a/a_anadizin.sar": `Proje( kod: PRJ-A, ad: "A Projesi" ) { Teknoloji( kod: TEK-A, ad: "A tekniği" ) }`,
    "disarida/faz.sar": `Faz( kod: FAZ-DIS, ad: "Dış Mevsim" ) {\n  Blok( kod: BLK-DIS, ne: "dış gövde" ) {\n    Katman( kod: KAT-DIS, ad: "katman" ) {\n      AltKatman( kod: ALT-DIS, ad: "modül" ) {\n        Adım( kod: ADM-DIS, durum: beklemede, ne: "bekleyen iş" )\n      }\n    }\n  }\n}\n`,
  });
  const t = projesizFazTanilari(dagKur(programlar), programlar);
  uretildi("projesiz-faz", t);
  assert.equal(t.length, 1);
  assert.equal(t[0].tani.duzey, "bilgi");
});

// ══ MIM-1.2 · MIM-1.3 · MIM-1.6 · FAZ SIRASI VE BLOK YAPISI (KPS-SIR-A01) ═══

/** Tek Projeli, Fazları ayrı dosyalarda yaşayan küçük plan (Faz → Blok → Katman → AltKatman → Adım). */
const sirFazi = (ek: string, tarih: string, adimlar: string): string =>
  `Faz( kod: FAZ-${ek}, ad: "${ek}", hedefTarih: "${tarih}" ) {\n  Blok( kod: BLK-${ek}, ne: "gövde" ) {\n    Katman( kod: KAT-${ek}, ad: "k" ) {\n      AltKatman( kod: ALT-${ek}, ad: "m" ) {\n${adimlar}\n      }\n    }\n  }\n}\n`;
const SIR_KOK = `Proje( kod: PRJ-SIR, ad: "Sıra" ) { Teknoloji( kod: TEK-SIR, ad: "t" ) }`;

test("proje: öncülü sonraki Fazda duran Adım MIM-1.2 ters Faz bağımlılığı hatasını doğurur", () => {
  const programlar = harita({
    "p/p_anadizin.sar": SIR_KOK,
    "p/is/plan/faz/1_ilk.sar": sirFazi("ILK", "2026-10", `        Adım( kod: ADM-ILK, durum: beklemede, bağımlı: [ ADM-SON ], ne: "iş" )`),
    "p/is/plan/faz/2_son.sar": sirFazi("SON", "2026-11", `        Adım( kod: ADM-SON, durum: beklemede, ne: "iş" )`),
  });
  const t = fazSirasiTanilari(dagKur(programlar));
  uretildi("ters-faz-bağımlılığı", t);
  assert.equal(t.filter((x) => x.tani.kod === "ters-faz-bağımlılığı")[0].tani.duzey, "hata");
});

test("proje: önceki Faz açıkken sonraki Fazda başlamış iş MIM-1.2 erken Faz işi uyarısını doğurur", () => {
  const programlar = harita({
    "p/p_anadizin.sar": SIR_KOK,
    "p/is/plan/faz/1_ilk.sar": sirFazi("ILK", "2026-10", `        Adım( kod: ADM-ILK, durum: beklemede, ne: "iş" )`),
    "p/is/plan/faz/2_son.sar": sirFazi("SON", "2026-11", `        Adım( kod: ADM-SON, durum: geliştirmede, ne: "iş" )`),
  });
  const t = fazSirasiTanilari(dagKur(programlar));
  uretildi("erken-faz-işi", t);
  assert.equal(t.filter((x) => x.tani.kod === "erken-faz-işi")[0].tani.duzey, "uyarı");
});

test("proje: kardeş projenin Fazına bağlanan Blok MIM-1.2 yabancı Faz bağı gözlemini doğurur", () => {
  const programlar = harita({
    "p/p_anadizin.sar": SIR_KOK,
    "p/is/plan/blok.sar": `Blok( kod: BLK-YAB, mevsim: PRJ-KARDES::FAZ-K, ne: "gövde" ) {\n  Katman( kod: KAT-YAB, ad: "k" ) {\n    AltKatman( kod: ALT-YAB, ad: "m" ) {\n      Adım( kod: ADM-YAB, durum: beklemede, ne: "iş" )\n      Adım( kod: ADM-YAB2, durum: beklemede, ne: "iş" )\n    }\n  }\n}\n`,
  });
  const t = blokYapisiTanilari(programlar, dagKur(programlar));
  uretildi("yabancı-faz-bağı", t);
  assert.equal(t.filter((x) => x.tani.kod === "yabancı-faz-bağı")[0].tani.duzey, "uyarı");
});

test("proje: Katmansız Blok, tek Adımlı Blok ve Adımsız kapsayıcı MIM-1.3 ile MIM-1.6 gözlemlerini doğurur", () => {
  const programlar = harita({
    "p/p_anadizin.sar": SIR_KOK,
    "p/is/plan/faz.sar": `Faz( kod: FAZ-Y, ad: "y" ) {\n  Blok( kod: BLK-BOS, ne: "boş" )\n  Blok( kod: BLK-TEK, ne: "tek" ) {\n    Katman( kod: KAT-TEK, ad: "k" ) {\n      AltKatman( kod: ALT-TEK, ad: "m" ) {\n        Adım( kod: ADM-TEK, durum: beklemede, ne: "iş" )\n      }\n    }\n    Katman( kod: KAT-ISSIZ, ad: "k2" ) {\n      AltKatman( kod: ALT-ISSIZ, ad: "m2" )\n    }\n  }\n}\n`,
  });
  const t = blokYapisiTanilari(programlar, dagKur(programlar));
  uretildi("katmansız-blok", t);
  uretildi("tek-adımlı-blok", t);
  uretildi("adımsız-kapsayıcı", t);
  assert.equal(t.find((x) => x.tani.kod === "katmansız-blok")!.tani.duzey, "uyarı");
  assert.equal(t.find((x) => x.tani.kod === "tek-adımlı-blok")!.tani.duzey, "bilgi");
  assert.equal(t.find((x) => x.tani.kod === "adımsız-kapsayıcı")!.tani.duzey, "bilgi");
});

// ══ MIM-1.2 · FAZ DOSYASI DÜZENİ (KPS-SIR-A03 · Founder hükmü 2026-09-29) ═══

test("proje: Faz dosyası düzeninin dört ihlali MIM-1.2 bilgi gözlemlerini doğurur", () => {
  const blok = (kod: string, ek = ""): string =>
    `Blok( kod: ${kod}${ek}, ne: "g" ) {\n  Katman( kod: KAT-${kod}, ad: "k" ) {\n    AltKatman( kod: ALT-${kod}, ad: "m" ) {\n      Adım( kod: ADM-${kod}, durum: beklemede, ne: "iş" )\n    }\n  }\n}\n`;
  const programlar = new Map(Object.entries({
    "p/p_anadizin.sar": SIR_KOK,
    "p/is/plan/faz.sar": `Hatırlatıcı( kod: HTR-ONCE, ne: "önce" )\nFaz( kod: FAZ-BIR, ad: "b" ) {\n  çağır BLK-CAGRILI\n}\nFaz( kod: FAZ-IKI, ad: "i" )\n`,
    "p/is/plan/blok/cagrili.sar": blok("BLK-CAGRILI"),
    "p/is/plan/blok/mevsimli.sar": blok("BLK-MEVSIMLI", ", mevsim: FAZ-BIR"),
  }).map(([ad, k]) => [ad, ayr(k)]));
  mevsimNormalize(programlar);
  const t = fazDosyasiTanilari(programlar);
  for (const kod of ["çok-fazlı-dosya", "faz-dışı-blok", "faz-ilanı-tepede-değil", "yersiz-faz-dosyası"]) {
    uretildi(kod, t);
    assert.ok(t.filter((x) => x.tani.kod === kod).every((x) => x.tani.duzey === "bilgi"), `${kod} bilgi düzeyinde doğmalı`);
  }
});

// ══ DIL-2.2 · GİRİNTİ İLE YAPININ UYUMU (KPS-SIR-A02) ══════════════════════

test("proje: yapısal girintisi bozuk dosya DIL-2.2 girinti gözlemini bilgi düzeyinde doğurur", () => {
  const kaynak = `Faz( kod: FAZ-G, ad: "f" ) {\n  Blok( kod: BLK-G, ne: "g" ) {\n  Katman( kod: KAT-G, ad: "k" ) {\n  }\n  }\n}\n`;
  const t = dilTanilari(new Map([["p/is/plan/g.sar", ayr(kaynak)]]), new Map([["p/is/plan/g.sar", kaynak]]));
  uretildi("girinti-yapı-uyumsuz", t);
  assert.ok(t.filter((x) => x.tani.kod === "girinti-yapı-uyumsuz").every((x) => x.tani.duzey === "bilgi"));
});

test("proje: kökün altına çıplak Raf yazılınca MIM-3.2 Kitaplık kademesi gözlemi doğar", () => {
  // KPS-CEL-A01 · ikinci ayrışma (Founder hükmü 2026-09-09): dallanan her klasör
  // bir Kitaplıktır ve Raflar Kitaplıkların İÇİNDE yaşar; kademe atlandığında
  // madde kendi kademesiyle, yani uyarı düzeyinde konuşur. Hiç yapı ilanı
  // taşımayan kök bu bekçinin değil `rafsız-anadizin` bekçisinin işidir.
  const ana = ayr(
    `Proje( kod: PRJ-A, ad: "A Projesi", rejim: katı, ne: "Kademe atlanmış kök." ) {\n` +
    `  Raf( kod: RAF-PLAN, yol: "is/plan/", ne: "Plan rafı." )\n}`,
  );
  const t = kitapliksizKokTanilari(ana, SNF, "a_anadizin.sar");
  uretildi("kitaplıksız-kök", t.map((tani) => ({ dosya: "a_anadizin.sar", tani })));
  assert.equal(t.length, 1);
  assert.equal(t[0].duzey, "uyarı");
});

// ══ MIM-3.4 · DOSYA MÜHÜRLERİ (KPS-MHR-A01 · Founder hükmü 2026-09-11) ═══════

test("proje: arşiv, eğitim ve sonra mühürlü dosyalar listelenir, biçime uymayan ad uyarı alır", () => {
  // Arşiv ile sonra mühürlü dosyalar disk anlık görüntüsünde AYRI listede durur
  // ve hiçbir yükleyici onları okumaz; eğitim mühürlü dosya okunur ve olağan
  // listede kalır. Tarih çözücüsü enjekte edilir, çünkü bekleme süresi git'e ya
  // da dosyanın durum tarihine sorulur ve sınama takvime bağlanamaz.
  const disk: DiskAnlikGoruntu = {
    girdiler: [
      { tur: "dosya", yol: "is/plan/@EGITIM@_ders.sar" },
      { tur: "dosya", yol: "is/plan/Rapor.sar" },
      { tur: "dosya", yol: "is/plan/@FOO@_x.sar" },
    ],
    muhurlular: [
      { tur: "dosya", yol: "arsiv/@ARSIV@_eski.sar" },
      { tur: "dosya", yol: "is/plan/@SONRA@_bekleyen.sar" },
    ],
  };
  const t = dosyaMuhruTanilari(disk, "/yok", "2026-09-11", "x_anadizin.sar", () => ({ tarih: "2026-09-01", kaynak: "git" }));
  uretildi("dosya-mührü", t);
  uretildi("sonraya-bırakılmış-dosya", t);
  uretildi("geçersiz-dosya-adı", t);
  const kod = (k: string): Array<{ dosya: string; tani: Tani }> => t.filter((x) => x.tani.kod === k);
  assert.equal(kod("dosya-mührü").length, 2, "arşiv ile eğitim mühürlü iki dosya listelenmeli");
  assert.equal(kod("sonraya-bırakılmış-dosya").length, 1, "sonra mühürlü dosya tek satırla listelenmeli");
  assert.match(kod("sonraya-bırakılmış-dosya")[0].tani.mesaj, /10 gündür bekliyor/);
  assert.equal(kod("geçersiz-dosya-adı").length, 2, "büyük harfli ad ile bilinmeyen etiket ayrı ayrı uyarılmalı");
  assert.ok(kod("geçersiz-dosya-adı").every((x) => x.tani.duzey === "uyarı"));
  assert.ok(t.every((x) => x.dosya === "x_anadizin.sar"), "bulgular giriş dosyasına yazılmalı ki panel onları yayımlayabilsin");
});

// ══ MIM-1.7 · ALTKATMAN TEKİLLİĞİ (Founder hükmü 2026-08-28) ════════════════

test("proje: bir Katman altında aynı departman ikinci kez açılırsa hata doğar", () => {
  // Kök sebep bir hüküm boşluğuydu: MIM-1.5 her AltKatmanın tam olarak bir
  // departmanı temsil ettiğini söylüyordu, fakat aynı departmanın Katman içinde
  // kaç kez temsil edilebileceğini hiçbir madde yazmıyordu.
  const programlar = harita({
    "plan.sar": `Katman( kod: KAT-X, ad: "katman" ) {
  AltKatman( kod: ALT-A, departman: kodlama, ad: "bir" ) { Adım( kod: A1, ne: "iş" ) }
  AltKatman( kod: ALT-B, departman: kodlama, ad: "iki" ) { Adım( kod: A2, ne: "iş" ) }
}`,
  });
  uretildi("altkatman-tekilliği-ihlali", altKatmanTekilligiTanilari(programlar));
});

// ══ KAPANIŞ NÖBETİ ══════════════════════════════════════════════════════════

test("GOC-TERFI-A05: kabul edilen tanılar hatada, kanon-uyarı tanıları uyarıda, borç ve gözlem kimlikleri bilgide kalır", () => {
  // Sekizi GOC-TERFI-A05 turunun terfi REDDİ olan borçtur ve terfi ederse
  // burada yakalanır. İkisi 2026-08-22 tarihinde Founder onayıyla DOĞRUDAN
  // bilgi düzeyinde doğan gözlemlerdir: beyanın yokluğunu ve bekleyen işi
  // görünür kılarlar, düzeltilecek bir sapma bildirmezler.
  const borclar = [
    "adım-atomikliği", "beceri-kartı-eksik", "yürütme-kenarı-sözleşmesi",
    "üretim-kökeni-ihlali", "kullanır-kenarı-ihlali", "seçilemez-adım-yürütümü",
    "şema-dışı-alan", "terfi-kanıtı-eksik",
    "önceliksiz-adım", "ateşlemiş-hatırlatıcı",
    // On birincisi 2026-08-27 tarihinde Founder ölçümüyle doğdu: ORK-8 mevsim
    // ritüelinin ilk motor karşılığıdır ve beyan ile grafın ayrıştığını söyler,
    // düzeltilecek bir sapma bildirmez; bu yüzden doğrudan bilgi düzeyindedir.
    "mevsim-vadesi-geçti",
    // On ikincisi 2026-09-10 tarihinde kontrolcü hükmüyle doğdu: ORK-8 kapanışının
    // dördüncü basamağı olan mührün dürüstlüğü. Metnin iddiası ile grafın sayısının
    // çeliştiğini söyler, düzeltilecek bir sapma dayatmaz; doğrudan bilgi düzeyindedir.
    "mevsim-mührü-çelişkili",
    // On üçüncüsü ile on dördüncüsü 2026-09-11 tarihinde Founder hükmüyle doğdu
    // (MIM-3.4 dosya mühürleri): mühürlü dosyayı listeleyen gözlem ile sonraya
    // bırakılmış dosyanın bekleme hatırlatması. İkisi de bir sapma bildirmez,
    // mührün sessiz olmamasını sağlar; kanon ikisini de bilgi düzeyinde yazar.
    "dosya-mührü", "sonraya-bırakılmış-dosya",
    // On beşincisi 2026-09-19 tarihinde Founder hükmüyle doğdu (KPS-FAZ-A02 ·
    // MIM-1.2): hiçbir Proje köküne çözülemeyen Fazın gözlemi. Yerleşim ya da
    // tarih dayatmaz, yalnız bağın kurulamadığını görünür kılar; kanon onu
    // bilgi düzeyinde yazar ve ders dünyası muaftır.
    "projesiz-faz",
    // KPS-SIR-A01 (Founder hükmü 2026-09-29): iki yapı gözlemi doğrudan bilgi
    // düzeyinde doğdu (MIM-1.3 tek Adımlı Blok, MIM-1.6 Adımsız kapsayıcı); buna
    // karşılık `seçilemez-adım-yürütümü` aynı turda kanonun yazdığı uyarıya çıktı.
    "tek-adımlı-blok", "adımsız-kapsayıcı",
    // KPS-SIR-A03 (Founder hükmü 2026-09-29): MIM-1.2 Faz dosyası düzeninin dört
    // gözlemi kanonun yazdığı bilgi düzeyinde doğdu; var olan planlar taşınana dek
    // hiçbir kapıyı kırmızıya düşürmezler ve düzey yükselişi ayrı bir Founder kapısıdır.
    "çok-fazlı-dosya", "faz-dışı-blok", "faz-ilanı-tepede-değil", "yersiz-faz-dosyası",
    // KPS-SIR-A02 (2026-09-29): DIL-2.2 girinti gözlemi kanonun yazdığı bilgi düzeyinde
    // doğdu; motor yapıyı girintiden okumadığı için hiçbir kapıyı kırmızıya düşürmez.
    "girinti-yapı-uyumsuz",
  ].filter((k) => k !== "seçilemez-adım-yürütümü").sort();
  const bilgide = YENI_TANI_KANONU.filter((k) => k.kademe === "bilgi").map((k) => k.kod).sort();
  const uyarida = YENI_TANI_KANONU.filter((k) => k.kademe === "uyarı");
  const hatada = YENI_TANI_KANONU.filter((k) => k.kademe === "hata");
  assert.deepEqual(bilgide, borclar, "sıfırdan büyük sayaçlı bir tanı yanlışlıkla terfi etmiş olabilir");
  // Kırk yedinci hata kimliği 2026-08-28 tarihinde Founder hükmüyle doğdu:
  // MIM-1.7 AltKatman tekilliği. Kök sebep bir hüküm boşluğuydu ve madde o
  // boşluğu kapattığı için tanı doğrudan hata düzeyinde doğdu; terfi turundan
  // gelmedi, dolayısıyla A05'in kırk altılık aday kümesini değiştirmez.
  // Kırk sekizinci hata kimliği 2026-09-29 tarihinde Founder hükmüyle doğdu:
  // MIM-1.2 `ters-faz-bağımlılığı` (KPS-SIR-A01); terfi turundan gelmedi.
  // HST-MTR-A12: hata ve uyarı kümelerinin büyüklüğü burada dondurulmaz; tek kaydı
  // TANI_KUMESI_SAYIMI (src/kanon-tutarlilik.ts), kayda karşı tek nöbeti kanon
  // tutarlılık sınamasındaki tanı kümesi sayım nöbetidir. Burada düzeyin kanonla
  // uyumu ölçülür.
  assert.ok(hatada.length > 0 && hatada.every((k) => k.kanonDüzey === "hata"), "kanon hedefi hata olmayan tanı hataya çıkarılmış");
  // On yedinci uyarı kimliği 2026-09-11 tarihinde Founder hükmüyle doğdu: MIM-3.4
  // `geçersiz-dosya-adı`. Kanon düzeyi uyarıdır ve sayacı Sarmal'ın ağacında
  // sıfırdır; terfi turundan gelmedi, dolayısıyla A05'in on altılık kararını değiştirmez.
  // On sekizinci uyarı kimliği 2026-09-19 tarihinde Founder hükmüyle doğdu:
  // MIM-3.2 `kitaplıksız-kök`. Kanon düzeyi uyarıdır ve sayacı Sarmal'ın kendi
  // ağacında sıfırdır, çünkü depo Kitaplık kademesini zaten taşır; terfi
  // turundan gelmedi, dolayısıyla A05'in on altılık kararını değiştirmez.
  // KPS-SIR-A01 (Founder hükmü 2026-09-29): üç yeni uyarı doğdu (MIM-1.2 erken Faz
  // işi ile yabancı Faz bağı, MIM-1.3 Katmansız Blok) ve ORK-3.2 seçilemez Adım
  // yürütümü bilgi kademesinden uyarıya çıktı; kümenin o günkü büyüklüğü yirmi ikiydi.
  // RFM-MOTOR-A02 (Founder onayı 2026-10-10): DIL-1.8 düğüm kodu standardının uyarıları
  // terfi turundan gelmeden, kanonun yazdığı uyarı düzeyinde doğdu; kümenin bugünkü
  // büyüklüğü TANI_KUMESI_SAYIMI kaydındadır.
  assert.ok(uyarida.length > 0 && uyarida.every((k) => k.kanonDüzey === "uyarı"), "kanon hedefi uyarı olmayan tanı uyarıda bırakılmış");
});

// ══ ORK-3.4 · ÖNCELİK BEYANI ve YUZ-3.4 · ATEŞLEMİŞ HATIRLATICI (2026-08-22) ══

test("proje: öncelik beyanı olmayan AÇIK Adım gözlem üretir, tamamlanmış olan üretmez", () => {
  const programlar = harita({
    "plan.sar":
      // KYN-ONC-A03 mutasyon ölçümü (2026-09-10): fikstürde ÖNCEDEN tek beyansız
      // Adım vardı ve gruplama sökülse bile bulgu sayısı bir kalıyordu, yani
      // üçüncü tasarım sınırı (gürültü) hiçbir nöbetle korunmuyordu. İKİNCİ
      // beyansız Adım o körlüğü kapatır: gruplama sökülürse sayı ikiye çıkar.
      `Adım( kod: ADM-BEYANSIZ, durum: beklemede, ne: "iş" )\n` +
      `Adım( kod: ADM-BEYANSIZ-IKI, durum: geliştirmede, ne: "iş" )\n` +
      `Adım( kod: ADM-BEYANLI, durum: geliştirmede, öncelik: p1, ne: "iş" )\n` +
      `Adım( kod: ADM-KAPALI, durum: tamamlandı, ne: "iş", koşu: "bitti" )\n`,
  });
  const t = onceliksizAdimTanilari(programlar);
  uretildi("önceliksiz-adım", t);
  assert.equal(t.length, 1,
    "bulgular kapsayıcıya göre gruplanmalı — İKİ beyansız Adım tek gözlemde toplanır, çünkü elli üç ayrı satır gerçek nedeni örter");
  assert.match(t[0].tani.mesaj, /ADM-BEYANSIZ/, "gözlem beyansız Adımı adıyla anmalı");
  assert.match(t[0].tani.mesaj, /ADM-BEYANSIZ-IKI/, "gruplanan gözlem ikinci beyansız Adımı da anmalı");
  assert.match(t[0].tani.mesaj, /2/, "gözlem kaç Adımın beyansız olduğunu sayıyla söylemeli");
  assert.ok(!t[0].tani.mesaj.includes("ADM-KAPALI"),
    "tamamlanmış Adım gözleme girmiş — biten işin sıralaması artık anlam taşımaz");
  assert.ok(!t[0].tani.mesaj.includes("ADM-BEYANLI"), "beyanlı Adım gözleme girmiş");
});

test("proje: ders dünyası öncelik gözleminin DIŞINDADIR", () => {
  const programlar = harita({
    "ogreti/ornek/ders.sar": `Adım( kod: ORN-BEYANSIZ, durum: beklemede, ne: "iş" )\n`,
    "sinama/fikstur.sar": `Adım( kod: SNM-BEYANSIZ, durum: beklemede, ne: "iş" )\n`,
  });
  assert.deepEqual(onceliksizAdimTanilari(programlar), [],
    "örnek ve sınama gövdeleri öğretim malzemesidir ve kasıtlı olarak eksik yazılabilir");
  // KPS-IND-A01 NÖBETİ: kullanıcının kendi kökü altındaki `ornek/` kitaplığı ders
  // rafı DEĞİLDİR; oradaki beyansız Adım gözleme girer (Founder hükmü 2026-09-10).
  assert.equal(onceliksizAdimTanilari(harita({
    "ornek/musteri/plan.sar": `Adım( kod: KLL-BEYANSIZ, durum: beklemede, ne: "iş" )\n`,
  })).length, 1, "kullanıcı ağacındaki örnek kitaplığı öncelik gözleminden kaçmamalı");
});

test("proje: hedefi tamamlanmış hatırlatıcı ATEŞLEMİŞ sayılır, uykudaki sayılmaz", () => {
  const programlar = harita({
    "plan.sar": `Adım( kod: ADM-BITEN, durum: tamamlandı, ne: "iş", koşu: "bitti" )\n`
      + `Adım( kod: ADM-SUREN, durum: beklemede, öncelik: p2, ne: "iş" )\n`,
    "oz/htr.sar":
      `Hatırlatıcı( kod: HTR-ATESLEYEN, durum: kararlaştı, hatırlat: ADM-BITEN, ne: "bekleyen iş" )\n` +
      `Hatırlatıcı( kod: HTR-UYKUDA, durum: açık, hatırlat: ADM-SUREN, ne: "henüz gelmedi" )\n` +
      `Hatırlatıcı( kod: HTR-KAPANMIS, durum: tamamlandı, hatırlat: ADM-BITEN, ne: "işi bitti" )\n`,
  });
  const t = atesleyenHatirlaticiTanilari(programlar);
  uretildi("ateşlemiş-hatırlatıcı", t);
  assert.equal(t.length, 1, "yalnız ateşleyen hatırlatıcı bildirilmeli");
  assert.match(t[0].tani.mesaj, /HTR-ATESLEYEN/);
  assert.match(t[0].tani.mesaj, /ADM-BITEN/, "gözlem hangi Adımın kapandığını söylemeli");
});

test("proje: ateşlemiş hatırlatıcı ölçütü GRAFTAN türetilir, serbest metinden değil", () => {
  // Dönüş tetikleyicisi cümlesi ne derse desin ölçüt hedefin durumudur; cümlenin
  // yorumlanması kimsenin doğrulayamayacağı bir karar üretirdi.
  const programlar = harita({
    "plan.sar": `Adım( kod: ADM-SUREN, durum: geliştirmede, öncelik: p1, ne: "iş", bağımlı: [], görev: "x", kabul: [ "y" ], referans: [ ADM-SUREN ], üretir: [ ] )\n`,
    "oz/htr.sar": `Hatırlatıcı( kod: HTR-METIN, durum: açık, hatırlat: ADM-SUREN, dönüşTetikleyici: "zamanı çoktan geldi", ne: "x" )\n`,
  });
  assert.deepEqual(atesleyenHatirlaticiTanilari(programlar), [],
    "serbest metin yorumlanmış — hedef Adım sürüyorken hatırlatıcı ateşlemiş sayılamaz");
});

test("proje: önek sicili beyan eden projede ilansız önek ve biçim dışı kod DIL-1.8 uyarılarını doğurur (RFM-MOTOR-A02)", () => {
  const programlar = harita({
    "p/p_anadizin.sar": `Proje( kod: PRJ-P, rejim: esnek, önekler: [ PRJ, ADM ], ne: "p" )\n`,
    "p/is/plan.sar": `Adım( kod: XYZ-A01, durum: beklemede, ne: "ilansız önek" )\nAdım( kod: ADM-kucuk-A01, durum: beklemede, ne: "biçim dışı" )\n`,
  });
  const t = kodStandardiTanilari(programlar);
  uretildi("ilansız-önek", t);
  uretildi("kod-biçimi-uyumsuz", t);
  assert.ok(t.every((x) => x.tani.duzey === "uyarı"), "DIL-1.8 tanıları uyarıyı aşamaz");
});

test("proje: Profil tipinin üç tanısı TIP-1.17 düzeyinde doğar (BKM-OLG-A13)", () => {
  // Fikstür değerlerinin tamamı uydurmadır; e-posta ayrılmış örnek alan adını taşır.
  const programlar = harita({
    "p/p_anadizin.sar": `Proje( kod: PRJ-P, rejim: esnek, ne: "p" )\n`,
    "p/kimlik/profil.sar": `Profil( kod: PFL-P, ad: "Örnek", ne: "Örnek.", sektör: "", şehir: "Ankara", bölge: "iletisim@ornek.example" )\n`,
    "p/kimlik/ikinci.sar": `Profil( kod: PFL-P2, ad: "Örnek", ne: "Örnek.", sektör: "gıda", şehir: "Ankara" )\n`,
  });
  const t = profilTanilari(programlar, SNF);
  uretildi("profil-eksik-alan", t);
  uretildi("profil-kişisel-veri", t);
  uretildi("profil-çift", t);
  assert.deepEqual(t.map((x) => [x.tani.kod, x.tani.duzey]),
    [["profil-eksik-alan", "uyarı"], ["profil-kişisel-veri", "hata"], ["profil-çift", "hata"]]);
});

test("proje: çalışma alanının katları ve logosu MIM-3.2 uyarılarını doğurur (PNL-A31)", () => {
  // Fikstür adları uydurmadır. Disk okuması enjekte edilir; kök /bina dizinidir.
  const programlar = harita({
    "w/w_anadizin.sar": `ÇalışmaAlanı( kod: CAL-W, ad: "Örnek Atölye", logo: "oz/logo.svg" ) {\n`
      + `  Kitaplık( kod: KTP-YON, yol: "yon/", ne: "yönetim", kat: 1 ) { Kitaplık( kod: KTP-IC, yol: "ic/", ne: "iç", kat: 2 ) }\n`
      + `  Kitaplık( kod: KTP-SIFIR, yol: "sifir/", ne: "sıfırın altı", kat: "-1" )\n}\n`,
    "v/v_anadizin.sar": `ÇalışmaAlanı( kod: CAL-V, logo: "../disari.svg" )\n`,
  });
  const t = binaTanilari(programlar, "/bina", new Set(), (y) => (y === "/bina/w/oz/logo.svg" ? "<svg><script>x()</script></svg>" : undefined), (y) => y);
  uretildi("geçersiz-kat", t);
  uretildi("geçersiz-logo", t);
  assert.deepEqual(t.map((x) => [x.tani.kod, x.tani.duzey, x.dosya]), [
    ["geçersiz-kat", "uyarı", "w/w_anadizin.sar"], ["geçersiz-kat", "uyarı", "w/w_anadizin.sar"],
    ["geçersiz-logo", "uyarı", "w/w_anadizin.sar"], ["geçersiz-logo", "uyarı", "v/v_anadizin.sar"],
  ]);
  // Temiz bina: geçerli katlar ve betiksiz logo hiçbir tanı doğurmaz; kat ve logo taşımayan ilan da öyle.
  const temiz = harita({
    "w/w_anadizin.sar": `ÇalışmaAlanı( kod: CAL-W, logo: "logo.svg" ) {\n  Kitaplık( kod: KTP-YON, yol: "yon/", ne: "y", kat: 1 ) { Kitaplık( kod: KTP-IC, yol: "ic/", ne: "i" ) }\n  Kitaplık( kod: KTP-ARSIV, yol: "arsiv/", ne: "a" )\n}\n`,
    "p/p_anadizin.sar": `Proje( kod: PRJ-P, rejim: esnek, ne: "p" ) { Kitaplık( kod: KTP-P, yol: "x/", ne: "x" ) }\n`,
  });
  assert.deepEqual(binaTanilari(temiz, "/bina", new Set(), () => '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>', (y) => y), []);
});

test("proje: yönetim katındaki plan MIM-3.2 uyarısını binanın kök dosyasında doğurur (IKD-BIN-A13)", () => {
  // Founder kuralı 2027-01-01: yönetim katı plan taşımaz. Fikstür adları uydurmadır.
  const bina = `ÇalışmaAlanı( kod: CAL-B, ad: "Örnek Bina" ) {\n`
    + `  Kitaplık( kod: KTP-YON, yol: "yonetim/", ne: "yönetim", kat: 2 )\n`
    + `  Kitaplık( kod: KTP-OFIS, yol: "ofis/", ne: "ofis", kat: 1 )\n`
    + `  Kitaplık( kod: KTP-ZEMIN, yol: "zemin/", ne: "zemin", kat: 0 )\n}\n`;
  const faz = (kod: string): string => `Faz( kod: ${kod}, ad: "F" ) { Blok( kod: BLK-${kod}, ad: "B" ) }\n`;
  const programlar = harita({
    "bina_anadizin.sar": bina,
    "yonetim/kurum/kurum_anadizin.sar": `Proje( kod: PRJ-KURUM, rejim: esnek, ne: "k" )\n`,
    "yonetim/kurum/is/plan/faz/1_dogus.sar": faz("FAZ-KURUM"),
    "yonetim/kurum/is/plan/yetim.sar": `Blok( kod: BLK-YETIM, ad: "Fazsız" )\n`,
    "yonetim/kurum/yasa/kararlar.sar": `Karar( kod: KRR-K, durum: kilitli, karar: "k", gerekçe: "g", ne: "n" )\n`,
    "ofis/a/a_anadizin.sar": `Proje( kod: PRJ-A, rejim: esnek, ne: "a" )\n`,
    "ofis/a/is/plan/faz/1_ilk.sar": faz("FAZ-OFIS"),
    "zemin/z/z_anadizin.sar": `Proje( kod: PRJ-Z, rejim: esnek, ne: "z" )\n`,
    "zemin/z/is/plan/faz/1_ilk.sar": faz("FAZ-ZEMIN"),
  });
  const t = binaTanilari(programlar, "/bina", new Set(), () => undefined, (y) => y);
  uretildi("yönetim-katında-plan", t);
  // Faz bir kez bildirilir, içindeki Blok ayrıca sayılmaz; Fazın dışındaki Blok kendi adıyla bildirilir. Ofisin ve
  // zeminin Fazı uyarı almaz. Tanı planın dosyasına değil binanın kök dosyasına, yönetim Kitaplığının satırına yazılır.
  assert.deepEqual(t.map((x) => [x.tani.kod, x.tani.duzey, x.dosya, x.tani.satir]), [
    ["yönetim-katında-plan", "uyarı", "bina_anadizin.sar", 2], ["yönetim-katında-plan", "uyarı", "bina_anadizin.sar", 2],
  ]);
  assert.match(t[0]!.tani.mesaj, /FAZ-KURUM/);
  assert.match(t[0]!.tani.mesaj, /yonetim\/kurum\/is\/plan\/faz\/1_dogus\.sar/);
  assert.match(t[1]!.tani.mesaj, /BLK-YETIM/);
  // Çatı koşumunda devredilen kökün dosyaları ilk evrende değildir; plan tam evrenden aranır.
  const catiPayi = harita({ "bina_anadizin.sar": bina });
  assert.deepEqual(binaTanilari(catiPayi, "/bina", new Set(), () => undefined, (y) => y), []);
  assert.equal(binaTanilari(catiPayi, "/bina", new Set(), () => undefined, (y) => y, programlar).length, 2);
  // Yönetim katı olmayan çalışma alanı (katsız) hiçbir uyarı doğurmaz.
  const katsiz = harita({ "bina_anadizin.sar": `ÇalışmaAlanı( kod: CAL-B ) { Kitaplık( kod: KTP-YON, yol: "yonetim/", ne: "y" ) }\n`, "yonetim/kurum/is/plan/faz/1_dogus.sar": faz("FAZ-KURUM") });
  assert.deepEqual(binaTanilari(katsiz, "/bina", new Set(), () => undefined, (y) => y), []);
});

test("kapanış: YETMİŞ BİR kimliğin tamamı fikstürle kanıtlanmış olmalı", () => {
  const eksik = YENI_TANI_KODLARI.filter((k) => !KANITLANAN.has(k));
  assert.deepEqual(eksik, [],
    `fikstürle kanıtlanmamış tanı kimlikleri: ${eksik.join(" · ")}`);
});

// ══ YÜZLER ARASI UYUM · ÖNERİ ŞARTI ═════════════════════════════════════════

test("öneri şartı MAKİNEYLE tutulur: yetmiş önerinin tamamı yapıştırılabilir iskelet taşır", () => {
  const baglam = {
    kimlik: "PRJ-ANA", ad: "Ekran", kanonik: "kullanır", alan: "renk", tip: "Meyve",
    kod: "DIL-5", onerilen: "DIL-4", rol: "birincil", dosya: "yuz/okuma.md", tur: "Kod",
    uye: "XYZ", hedef: "KOD-X", kenar: "üretir", beklenen: "Meyve", iz: "eski-kimlik",
    kusur: "eksik", fark: 3, yer: "kenar", rejim: "katı", hedefler: "TEK-BIR · TEK-IKI",
    kaynak: "ADM-BIR", atif: "ESKI-1",
  };
  const iskeletsiz = Object.entries(TANI_METINLERI)
    .filter(([, v]) => !yapistirilabilirOrnekVar(v.oneri(baglam)))
    .map(([k]) => k);
  assert.deepEqual(iskeletsiz, [],
    `öneri yalnız tarif ediyor, düzeltmeyi göstermiyor: ${iskeletsiz.join(" · ")}`);
});

test("öneri şartı ölçüttür, beyan değil: düzyazı bir örnek cümlesi nöbetten GEÇEMEZ", () => {
  assert.equal(yapistirilabilirOrnekVar("Şunu düzelt. Örnek: alanı kaldır ve yeniden yaz."), false,
    "ters tırnaksız düzyazı örnek yapıştırılabilir sayılmamalı");
  assert.equal(yapistirilabilirOrnekVar("Şunu düzelt. Örnek: `kaldır`"), false,
    "yapısal jeton taşımayan kısa parça yapıştırılabilir sayılmamalı");
  assert.equal(yapistirilabilirOrnekVar("Şunu düzelt. Örnek: `rejim: katı` yaz."), true);
  // KPS-MHR-A01: ad düzeltmesinin iskeleti iki yollu tek bir taşıma komutudur.
  assert.equal(yapistirilabilirOrnekVar('Adı düzelt. Örnek: `git mv "is/Rapor.sar" "is/rapor.sar"`.'), true);
  assert.equal(yapistirilabilirOrnekVar("Adı düzelt. Örnek: `git mv`."), false, "yolsuz komut iskelet sayılmamalı");
  assert.equal(yapistirilabilirOrnekVar('Adı düzelt. Örnek: `git mv "tek-yol"`.'), false, "tek yollu komut iskelet sayılmamalı");
  assert.equal(yapistirilabilirOrnekVar("`rejim: katı` yaz."), false,
    "örnek işareti olmadan geçilmemeli");
});

/** MCP yüzünü GERÇEK süreç sınırından ölçer — modülü içe aktarmak sunucuyu başlatır. */
function mcpKimlikleri(kaynak: string): string[] {
  const mcpYol = fileURLToPath(new URL("../src/mcp.ts", import.meta.url));
  const istek = JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "tools/call",
    params: { name: "denetle", arguments: { kaynak } },
  }) + "\n";
  const ham = execFileSync(process.execPath, [mcpYol], { input: istek, encoding: "utf8", timeout: 60_000 });
  const cevap = JSON.parse(ham.trim().split("\n").filter(Boolean).pop()!) as
    { result?: { content?: Array<{ text?: string }> } };
  const govde = cevap.result?.content?.[0]?.text ?? "";
  return [...new Set([...govde.matchAll(/\[([a-zçğıöşü][a-zçğıöşü0-9-]*)\]/g)].map((m) => m[1]))].sort();
}

// Şekil-drift fikstürü: eski karar defterinden izole edilmiş, sentetik KRR-*
// kimlikli köşe-durum (string içinde `///` jetonu + satır-belge bloğu birleşimi
// biçimli yüzde belge-bölgesi sayımını kaydırır). Defterin kendisi 2026-07-31
// tarihinde repo dışı arşive indi; bu parça tanıyı doğuran TEK bilinen canlı
// fikstürdür ve .txt uzantısı bilinçlidir — proje taramasına .sar olarak girmez.
const SEKIL_FIKSTUR_YOL = fileURLToPath(new URL("./fikstur-sekil-drift.txt", import.meta.url));

test("yüzler arası uyum: MCP yüzü çekirdek yüzüyle aynı kimlikleri verir", () => {
  // Şekil nöbetleri HAM kaynak ister. Ham kaynağı geçirmeyen bir yüzey bu
  // hükmü sessizce susturur ve bu hâl `tanı-yüzü-uyumsuz` hükmünün yasakladığı
  // durumdur. Ölçüm şekil bulgusu doğuran fikstürle yapılır.
  const kaynak = readFileSync(SEKIL_FIKSTUR_YOL, "utf8");
  // CLI ile düzenleyici yüzü aynı çekirdek yolunu çağırır ve ham kaynağı geçirir.
  const cekirdek = [...new Set(dogrula(ayr(kaynak), SNF, "fikstur-sekil-drift", kaynak).map((t) => t.kod))].sort();
  assert.deepEqual(mcpKimlikleri(kaynak), cekirdek,
    "MCP yüzü çekirdek yüzünden ayrışıyor: fikstur-sekil-drift");
});

test("yüzler arası uyum: şekil nöbetleri ÜÇ yüzeyde de görünür (D-7: adı kadar ölçer)", () => {
  const kaynak = readFileSync(SEKIL_FIKSTUR_YOL, "utf8");
  // ① çekirdek/CLI yüzü — sarmal.ts kabuğunun çağırdığı yol.
  const cekirdek = dogrula(ayr(kaynak), SNF, "dil_format.sar", kaynak).map((t) => t.kod);
  assert.ok(cekirdek.includes("belge-şekil-drift"), "çekirdek yüzü şekil bulgusunu vermeli");
  // ② MCP yüzü — gerçek süreç sınırından, JSON-RPC ile.
  assert.ok(mcpKimlikleri(kaynak).includes("belge-şekil-drift"), "MCP yüzü şekil bulgusunu vermeli");
  // ③ PROJE KAPISI yüzü — halka 2'de bu üçüncü yüz hiç ölçülmemişti; sınamanın
  //    adı "üç yüzey" derken gövdesi yalnız ikisini sayıyordu (devredilen D-7).
  const kok = mkdtempSync(join(tmpdir(), "sarmal-uc-yuz-"));
  try {
    writeFileSync(join(kok, "fikstur_anadizin.sar"),
      `-->|\n## Amaç\nFikstür.\n## Kapsam\nFikstür.\n## Sonuç\nFikstür.\n|<--\n`
      + `ÇalışmaAlanı( kod: CAL-UC ) { Proje( kod: PRJ-UC, rejim: katı ) }\n`, "utf8");
    writeFileSync(join(kok, "sekil.sar"), kaynak, "utf8");
    const sonuc = denetimKos(kok, { snfYol: SNF_YOL, bugun: "2026-07-27" });
    const projeKodlari = sonuc.akis.flatMap((r) => r.tanilar.map((t) => t.kod));
    assert.ok(projeKodlari.includes("belge-şekil-drift"),
      `proje kapısı şekil bulgusunu vermeli — gelen: ${[...new Set(projeKodlari)].join(" · ")}`);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("yüzler arası uyum: ham kaynağı geçirmeyen bir yüzey şekil nöbetlerini susturur", () => {
  // D-7 (devredilen bulgu): bu nöbetin eski fikstürü HER İKİ DALDA da sıfır tanı
  // üretiyordu ve iddia `0 >= 0`'a düşüyordu — nöbet hiçbir şey ölçmüyordu.
  // Fikstür artık GERÇEKTEN şekil bulgusu doğuran canlı bir kaynaktır ve iddia
  // eşitsizlik değil KİMLİK KÜMESİ farkıdır: ham metin geçilmezse iki şekil
  // hükmünün ikisi de yok olmalıdır, geçilirse ikisi de doğmalıdır.
  const kaynak = readFileSync(SEKIL_FIKSTUR_YOL, "utf8");
  const program = ayr(kaynak);
  const SEKIL = ["belge-şekil-drift", "çok-satırlı-değer-drift"];
  const hamsiz = new Set(dogrula(program, SNF, "uyum.sar").map((t) => t.kod));
  const hamli = new Set(dogrula(program, SNF, "uyum.sar", kaynak).map((t) => t.kod));
  const kazanilan = SEKIL.filter((k) => hamli.has(k));
  assert.ok(kazanilan.length > 0,
    "fikstür hiç şekil bulgusu doğurmuyor — nöbet yine boş küme üstünde koşuyor olurdu");
  for (const k of kazanilan)
    assert.ok(!hamsiz.has(k), `ham metin geçilmediği hâlde '${k}' üretildi — nöbet farkı ölçemiyor`);
});

// ── DEVREDİLEN BULGU D-6: nöbet DÖRT çağrı yerinin dördünü de kapsar ─────────
//   Halka 2 denetimi dört `dogrula()` çağrı yerini tek tek bozdu ve yalnız
//   `mcp.ts` mutasyonunda süitin kırmızıya döndüğünü ölçtü; öteki üçünde
//   regresyon GERÇEKTİ (CLI `belge-şekil-drift` bulgusunu kaybediyor, proje
//   kapısının şekil bulguları üçten sıfıra düşüyor) fakat süit sessiz kalıyordu.
//   Davranış nöbeti üç yüzeyi ölçer; bu YAPI nöbeti dördüncüyü (düzenleyici) de
//   kapsar ve dördünün her birinde mutasyonu kırmızıya çevirir.
test("D-6: ham kaynağı `dogrula()`'ya geçiren DÖRT çağrı yerinin dördü de korunur", () => {
  const cagriYerleri: ReadonlyArray<readonly [string, string]> = [
    ["cekirdek/src/denetim.ts", "../src/denetim.ts"],
    ["cekirdek/src/sarmal.ts", "../src/sarmal.ts"],
    ["cekirdek/src/mcp.ts", "../src/mcp.ts"],
    ["eklenti/src/eklenti.ts", "../../eklenti/src/eklenti.ts"],
  ];
  const eksik: string[] = [];
  for (const [ad, goreli] of cagriYerleri) {
    const kaynak = readFileSync(fileURLToPath(new URL(goreli, import.meta.url)), "utf8");
    // `dogrula(` çağrılarının argüman listesini kabaca çıkar ve DÖRDÜNCÜ
    // argümanın (ham metin) verilip verilmediğini say. Yorum satırları elenir.
    const cagrilar = [...kaynak.matchAll(/(?<!\w)dogrula\(([^;]*?)\)[,;\s\]]/g)]
      .map((m) => m[1])
      .filter((arg) => !/^\s*program,\s*snf\s*\)/.test(arg));
    const hamGeciren = cagrilar.filter((arg) => arg.split(",").length >= 4);
    if (!cagrilar.length) { eksik.push(`${ad}: hiç dogrula() çağrısı bulunamadı — nöbet kör kalmış`); continue; }
    if (!hamGeciren.length)
      eksik.push(`${ad}: dogrula() çağrısı ham kaynağı DÖRDÜNCÜ argüman olarak geçirmiyor — `
        + `bu yüzey 'belge-şekil-drift' ve 'çok-satırlı-değer-drift' hükümlerini susturur (YUZ-3.1 ihlali)`);
  }
  assert.deepEqual(eksik, [], eksik.join("\n"));
});

// `makro-dongu.ts:93` çağrısı BİLİNÇLİ olarak ham metin almaz ve bu nöbetin
// kapsamında değildir: iç döngü kullanıcı yüzü değildir, ayrıştırılmış ağaç
// üzerinden ilerler ve elinde dosyanın ham metni bulunmaz. Şekil hükümleri
// kullanıcıya görünen dört yüzeyde konuşur; iç döngüde sessizlikleri kayıp
// değildir. Bu cümle, halka 2 denetiminin B-1 kapanış şartının son maddesidir.

// ══ KPS-KAD-A01 · KADEME AYRIŞMASININ SİCİLLE BAĞLANMASI ═══════════════════
//
//   Sekiz tanı kanonun öngördüğü düzeyin ALTINDA üretilir ve bu ayrışma bilinçli
//   bir terfi borcudur, kaza değildir. Borç kayda yazıldı (KPS-KAD-A01 gövdesi);
//   bu nöbet kaydın bayatlamasını engeller. YAS-4 terfiyi sıralı basamağa ve
//   temizlik kapısına bağlar, dolayısıyla kümenin sessizce büyümesi ya da bir
//   tanının kapı geçilmeden yükseltilmesi kanon ihlalidir.

test("KPS-KAD-A01: kanon düzeyiyle bugünkü kademesi ayrışan tanı kümesi TAM OLARAK yedidir", () => {
  const ayrisan = YENI_TANI_KANONU.filter((k) => k.kademe !== k.kanonDüzey);
  assert.deepEqual(ayrisan.map((k) => k.kod).sort(), [
    "adım-atomikliği", "beceri-kartı-eksik", "kullanır-kenarı-ihlali",
    "terfi-kanıtı-eksik", "yürütme-kenarı-sözleşmesi",
    "üretim-kökeni-ihlali", "şema-dışı-alan",
  ].sort(), "terfi borcu kümesi değişti — KPS-KAD-A01 kaydı da aynı turda tazelenmelidir (KPS-SIR-A01: seçilemez Adım yürütümü uyarıya çıktı)");
});

test("KPS-KAD-A01: ayrışan her tanı BUGÜN bilgi kademesindedir — basamak atlanmamıştır", () => {
  for (const k of YENI_TANI_KANONU.filter((x) => x.kademe !== x.kanonDüzey)) {
    assert.equal(k.kademe, "bilgi",
      `"${k.kod}" bilgi kademesinden çıkmış; YAS-4 terfiyi sıralı basamağa bağlar ve atlama yasaktır`);
  }
});

test("KPS-KAD-A01: kanonun HATA dediği yerde bilgi basan tanılar TAM OLARAK üçtür", () => {
  const hataBorcu = YENI_TANI_KANONU
    .filter((k) => k.kanonDüzey === "hata" && k.kademe === "bilgi").map((k) => k.kod).sort();
  assert.deepEqual(hataBorcu,
    ["kullanır-kenarı-ihlali", "yürütme-kenarı-sözleşmesi", "üretim-kökeni-ihlali"].sort(),
    "kanonun hata dediği yerde bilgi basan küme değişti; bu kümenin her üyesi YAS-4.2'nin üç kanıtını ayrı ayrı ister");
});

// ═══════════════════════════════════════════════════════════════════════════
// KPS-IND-A01 · DERS DIŞLAMASININ KENDİ EVİNE DEMİRLENMESİ (Founder 2026-09-10)
//
//   Kusur 2026-09-10 tarihinde iki koşumla ölçüldü ve iki koşum arasındaki tek
//   fark bir klasörün ADIYDI: `sablon/` adlı bir kitaplığın altında yaşayan Proje
//   kökü graftan tamamen düşüyor, karne on yedi düğümden beşe iniyor ve denetim o
//   ağaç için sıfır hata diyordu, çünkü hiç bakmadığı bir yere hata üretemez.
//   Bu nöbet o iki koşumu tek sınamada donduruyor: aynı ağaç iki kez kurulur, tek
//   fark kitaplığın adıdır ve İKİ KOŞUM AYNI SAYIYI vermek zorundadır.
// ═══════════════════════════════════════════════════════════════════════════

/** Tek Proje kökü taşıyan bir kitaplığı verilen adla kurar ve karne sayısını döndürür. */
function kitaplikKarnesi(kitaplikAdi: string): { dugum: number; adim: number; kayipYapi: number; bulgu: number } {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-ind-a01-"));
  try {
    mkdirSync(join(kok, kitaplikAdi, "kurumsal", "plan"), { recursive: true });
    writeFileSync(join(kok, "cati_anadizin.sar"),
      `ÇalışmaAlanı( kod: CAL-CATI, ad: "cati", ne: "ölçüm çatısı" ) {\n` +
      `  Kitaplık( kod: KTP-KUTU, yol: "${kitaplikAdi}/", ne: "kitaplık" ) {\n` +
      `    Kitaplık( kod: KTP-KURUMSAL, yol: "kurumsal/", ne: "kendi kökü olan proje" )\n` +
      `  }\n}\n`, "utf8");
    writeFileSync(join(kok, kitaplikAdi, "kurumsal", "kurumsal_anadizin.sar"),
      `Proje( kod: PRJ-KURUMSAL, ad: "kurumsal", rejim: esnek, ne: "kullanıcının kendi projesi" ) {\n` +
      `  Raf( kod: RAF-KURUMSAL-PLAN, yol: "plan/", ne: "plan rafı" )\n}\n`, "utf8");
    writeFileSync(join(kok, kitaplikAdi, "kurumsal", "plan", "plan.sar"),
      `Blok( kod: BLK-KURUMSAL, ad: "Kurumsal Açılış", ne: "🏢 açılış işi" ) {\n` +
      `  Adım( kod: KRM-A01, durum: beklemede, ne: "🏢 açılış sayfası", görev: "sayfa kurulur" )\n}\n`, "utf8");
    const sonuc = denetimKos(kok, { snfYol: SNF_YOL, bugun: "2026-09-10" });
    const tanilar = sonuc.akis.flatMap((r) => r.tanilar);
    return {
      dugum: sonuc.karne?.dugum ?? 0,
      adim: sonuc.karne?.adim ?? 0,
      kayipYapi: tanilar.filter((t) => t.kod === "kayıp-yapı").length,
      // Toplam bulgu da ölçülür: ad tabanlı üçüncü bir muafiyet listesi (ilansız
      // gövde bekçisi gibi) kullanıcı ağacını sessizce muaf tutarsa sayı ayrışır.
      bulgu: tanilar.length,
    };
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
}

test("KPS-IND-A01: kullanıcı kitaplığının adı karneyi değiştirmez — iki koşum aynı sayıyı verir", () => {
  const kalip = kitaplikKarnesi("kalip");       // listede hiç geçmeyen kıyas adı
  for (const ad of ["sablon", "arsiv", "fikstur", "ornek"]) {
    const olculen = kitaplikKarnesi(ad);
    assert.deepEqual(olculen, kalip,
      `"${ad}" adlı kullanıcı kitaplığı kıyas adından farklı ölçüldü — ders dışlaması kendi evinden taşmış`);
  }
  assert.equal(kalip.kayipYapi, 0, "kıyas koşumu sahte kayıp-yapı üretmemeli");
  assert.ok(kalip.adim >= 1, "kullanıcı kitaplığının Adımı karnede sayılmalı");
});

test("KPS-IND-A01: öğreti kitaplığının altındaki ders rafı karne dışında kalmayı sürdürür", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-ind-a01-ders-"));
  try {
    mkdirSync(join(kok, "ogreti", "ornek"), { recursive: true });
    writeFileSync(join(kok, "ders_anadizin.sar"),
      `Proje( kod: PRJ-DERS-KOK, ad: "ders", rejim: esnek, ne: "ders kökü" ) {\n` +
      `  Kitaplık( kod: KTP-OGRETI, yol: "ogreti/", ne: "öğreti kitaplığı" ) {\n` +
      `    Raf( kod: RAF-ORNEK, yol: "ornek/", ne: "örnek korpus" )\n` +
      `  }\n}\n`, "utf8");
    writeFileSync(join(kok, "ogreti", "ornek", "ders.sar"),
      `Adım( kod: ADM-DERS-MUAF, durum: beklemede, ne: "ders", görev: "ders malzemesi" )\n`, "utf8");
    const sonuc = denetimKos(kok, { snfYol: SNF_YOL, bugun: "2026-09-10" });
    assert.equal(sonuc.karne?.adim, 0, "OGR-5: ders Adımı ürün karnesine girmez");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});
