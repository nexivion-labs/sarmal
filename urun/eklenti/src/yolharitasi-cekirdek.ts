// ═══════════════════════════════════════════════════════════════════════════
// yolharitasi-cekirdek.ts — 🪆 VARLIK KÜMESİ ÇEKİRDEĞİ (EKL-F7-A09)
//
//   Founder hükmü (2026-08-24): yol haritasında varlıklar birbirini kapsayan
//   kümeler gibi görünür — kökte yalnız kapsayıcı durur, kapsananlar onun
//   altına iner. Bu dosya o ilişkinin vscode'suz saf çekirdeğidir; panel
//   (yolharitasi.ts) yalnız buradan okur ve birim nöbeti bu dosyayı sınar
//   (yolharitasi-hiyerarsi.test.ts). Dosya AİDİYET çözümüne dokunmaz: bir
//   dosyanın hangi varlığa ait olduğu yukarı yürüme ile (varlikBul) bulunur,
//   burada yalnız varlıkların birbirini kapsaması modellenir.
//
//   PRF-TA-A03 ile dosya büyüdü: panelin plan ögelerini toplaması ve varlık
//   köklerini kurması da buraya indi (aşağıdaki üçüncü bölüm). Modül vscode'u ne
//   çalışma zamanında ne de tip olarak ithal eder; kimlik türü dışarıdan gelir.
// ═══════════════════════════════════════════════════════════════════════════

import type { Dugum, Param, Program } from "../../cekirdek/src/sozdizim.ts";
import { durumTuret } from "../../cekirdek/src/durum.ts";   // YUZ-4: Adım sayaçları kanonik türetmeden
import { adAlaniAyir, canliGirisSec, dosyaMuhru, girisSinifi } from "../../cekirdek/src/kimlik.ts";   // ORK-4: ad alanı ayrımı motorun tek kuralından okunur
import { adAlaniSecenekleri, fazKarsilastir, type Dag, type DagDugum } from "../../cekirdek/src/dag.ts";   // ORK-4: ortak kodun ayrıştırılmış anahtarı motorun kendi çözücüsünden (KPS-KOD-A01)
import { writtenForm, type Lang } from "../../cekirdek/src/vocabulary.ts";   // uzunluk dosyadaki yazımdan / lengths come from the written word
import type { Durum } from "./yol-dekor.ts";                // tip-yalnız ithal: çalışma zamanında iz bırakmaz
import { basename, dirname } from "node:path";
import { dizinKapsar, yolDuzle, yonetimKatiBul, type Bina, type BinaKitapligi, type BinaProfili } from "../../cekirdek/src/bina.ts";   // PNL-A31: binanın katları motorun kendi okumasından

/**
 * Bir yol, verilen kökün KAPSAMINDA mı? Kökün kendisi de kapsama dâhildir.
 *
 * Sınır klasör ayracıdır ve bu bilerek böyledir: çıplak `startsWith` kullanılsa
 * "…-arsiv" gibi ad benzerliği taşıyan kardeş bir kök yanlışlıkla kapsanan
 * sayılırdı. Yol ayırıcıları karşılaştırma öncesinde eşitlenir ve sondaki ayırıcı
 * düşer; aksi hâlde aynı dizin iki farklı yazımla iki farklı kök sayılırdı.
 *
 * BU İŞLEV KAPSAMA İLİŞKİSİNİN TEK EVİDİR. Yol haritasındaki varlık kümeleri de,
 * panellerin aktif varlık süzgeci de (eklenti.panelDeGorunur) buradan okur.
 * İkinci bir kapsama kuralı yazılmaz: iki kural olsaydı biri sessizce bayatlar ve
 * yol haritası bir varlığı çatının altında gösterirken paneller onu gizlerdi.
 */
export function kapsamIcinde(yol: string, ustKok: string): boolean {
  const duzle = (y: string): string => y.replace(/\\/g, "/").replace(/\/+$/, "");
  const k = duzle(yol);
  const u = duzle(ustKok);
  return k === u || k.startsWith(`${u}/`);
}


/** Her varlığı, kök dizinini önek olarak kapsayan EN DERİN diğer varlığa
 *  bağlar; üstü olmayan varlık küme köküdür. */
export function varlikUstleri<T extends { kokDizin: string }>(varliklar: readonly T[]): Map<T, T | undefined> {
  const usteBagla = new Map<T, T | undefined>();
  for (const v of varliklar) {
    let ust: T | undefined;
    for (const aday of varliklar) {
      if (aday === v || aday.kokDizin === v.kokDizin) continue;
      if (!kapsamIcinde(v.kokDizin, aday.kokDizin)) continue;
      if (!ust || aday.kokDizin.length > ust.kokDizin.length) ust = aday;
    }
    usteBagla.set(v, ust);
  }
  return usteBagla;
}

/** Varlık satırının simgesi tipine göre ayrışır (Founder 2026-08-25): kapsayan
 *  çalışma alanı İSTASYONDUR, kapsanan proje ile uygulama SEFERDİR — tren
 *  dilinde lokomotifler istasyonun çatısı altında yaşar. */
export function varlikSimgesi(tip: string): "istasyon" | "sefer" {
  return tip === "ÇalışmaAlanı" ? "istasyon" : "sefer";
}

/** Bir dosya yolunun yaşadığı EN DERİN varlık — iç içe köklerde ilk eşleşen
 *  değil en uzun önek kazanır; aktiflik nabzı yanlış kümeye vurmaz. */
export function enDerinVarlik<T extends { kokDizin: string }>(varliklar: readonly T[], yol: string): T | undefined {
  let secim: T | undefined;
  for (const v of varliklar) {
    if (!kapsamIcinde(yol, v.kokDizin)) continue;
    if (!secim || v.kokDizin.length > secim.kokDizin.length) secim = v;
  }
  return secim;
}

// ── ⚡ PRF-A06: KENAR YAPISI İMZASI VE TOPOLOJİK SIRA BELLEĞİ ────────────────
//
//   Ölçülmüş kusur (2026-08-29, bu Adımın ölçüm merceği): panel tazelemesi her
//   turda `topolojikSira` işlevini bütün grafa yeniden koşturuyordu. İşlevin
//   maliyeti düğüm sayısıyla karesel büyür, çünkü sırada bir sonraki düğümü
//   seçen yardımcısı her adımda bütün anahtar listesini yeniden kurup
//   sıralamaktadır. Ölçüm şudur: sarmal kökünde bin üç yüz altmış iki düğüm için
//   üç yüz yetmiş altı milisaniye, dört projeyi kapsayan çatı kökünde iki bin
//   dokuz yüz otuz iki düğüm için iki bin doksan üç milisaniye. Bu süre, tur
//   koşarken eklenti sürecinin bölünmeden bloke olduğu süredir ve Founder'ın
//   yazarken duyduğu takılmanın ölçülmüş kaynağıdır.
//
//   Onarımın dayanağı şudur: sıra, kenar yapısının SAF bir işlevidir. Bir `.sar`
//   kaydının büyük çoğunluğu düz yazıya (`ne:`, `koşu:`, `rapor:`) ya da duruma
//   dokunur ve kenar yapısına hiç dokunmaz; böyle bir turda önceki sıra hâlâ
//   birebir doğrudur ve yeniden hesaplanması saf israftır. İmza kenar yapısının
//   kanonik özetidir ve iki milisaniyenin altında kurulur; imza değişmediyse
//   hesaplama hiç koşmaz, değiştiyse eskisi gibi tam hesaplama koşar. Böylece hiçbir
//   turda bayat sıra gösterilmez ve kenar değiştiren turda gerileme olmaz.
//
//   Motorun kendisine (cekirdek/dag.ts) DOKUNULMAMIŞTIR: bu Adımın sınırı
//   çekirdeği artımlı hâle getirmeyi dışarıda bırakır. Karesel maliyet orada
//   durmaya devam eder ve ayrı bir Adımın konusudur; burada yalnız o maliyetin
//   kaç kez ödendiği düşürülür.

/** İmzanın okuduğu en dar düğüm yüzü — çekirdeğin `Dag` tipine bağlanmadan
 *  yapısal olarak eşleşir, böylece çekirdek imzası değişse de bu dosya
 *  vscode'suz ve motor-bağımsız kalır. */
export interface KenarliDugum {
  readonly oncekiler: readonly string[];
  readonly sonrakiler: readonly string[];
}

/**
 * Kenar yapısının kanonik özeti — topolojik sıranın ve etki kapanışının
 * bağlı olduğu TEK girdi.
 *
 * Özet, düğüm anahtarlarına göre SIRALANIR: `dagKur` haritasını dosya keşif
 * sırasıyla kurar ve aynı graf iki turda farklı ekleme sırasıyla doğabilir.
 * Sıralama olmasaydı yapı hiç değişmediği hâlde imza değişir, önbellek ıskalar
 * ve kazanç sessizce kaybolurdu. Kenar listeleri de sıralanır: aynı gerekçe
 * onlar için de geçerlidir.
 *
 * Ayraçlar (`<`, `>`, `;`) kod ile kenar listesi arasındaki sınırı belirsiz
 * bırakmaz; ayraçsız birleştirmede iki ayrı grafın aynı dizeye çökmesi
 * mümkündür ve o durumda değişen bir yapı değişmemiş sayılırdı.
 */
export function grafImzasi(dugumler: ReadonlyMap<string, KenarliDugum>): string {
  const parcalar: string[] = [];
  for (const kod of [...dugumler.keys()].sort()) {
    const d = dugumler.get(kod)!;
    parcalar.push(kod, "<", [...d.oncekiler].sort().join(","),
                  ">", [...d.sonrakiler].sort().join(","), ";");
  }
  return parcalar.join("");
}

/**
 * Topolojik sıra belleği: aynı kenar yapısı için hesabı bir kez koşar.
 *
 * Bellek YALNIZ imzaya bakar ve başka hiçbir şeye bakmaz; bu yüzden bayat sıra
 * döndürmesi imkânsızdır — yapı değiştiği anda imza da değişir ve hesaplama koşar.
 * `yenidenHesaplandi` alanı nöbetin ölçtüğü kanıttır: hesabın koşup koşmadığı
 * süre ölçümüne değil bu bayrağa bakılarak sınanır, çünkü süre ölçümü makinenin
 * anlık yüküne göre dalgalanır ve nöbeti kırılgan yapardı.
 */
export class SiraBellegi {
  private imza: string | undefined;
  private sira: readonly string[] = [];

  al(imza: string, hesapla: () => readonly string[]): { sira: readonly string[]; yenidenHesaplandi: boolean } {
    if (this.imza === imza) return { sira: this.sira, yenidenHesaplandi: false };
    this.imza = imza;
    this.sira = hesapla();
    return { sira: this.sira, yenidenHesaplandi: true };
  }

  /** Belleği boşaltır — bir sonraki istek hesabı koşturur. */
  unut(): void { this.imza = undefined; this.sira = []; }
}

// ── 🌳 PRF-TA-A03: PLAN ÖĞELERİNİN TOPLANMASI VE VARLIK KURULUMU ─────────────
//
//   ÖLÇÜLMÜŞ KUSUR (2026-08-30 · SRN-IDE-KASMA-SOL-KOSUSU · OZK-12): yol
//   haritası paneli kendi ayrı taramasını koşturuyordu. Tur başına iki dosya
//   araması yapıyor, taranan her dosya için bir belge açma çağrısı gönderiyor ve
//   denetim turunun ZATEN kurduğu ağacın ikizini yeniden kuruyordu; kanalda
//   panel turu yirmi bin dokuz milisaniye ölçüldü. Panelin tek veri kaynağı
//   bundan sonra turun yayınladığı görüntüdür (tur-goruntusu.ts).
//
//   Bu bölüm o kurulumun SAF yarısıdır ve editör kabuğu tanımaz. Buraya
//   çekilmesinin gerekçesi ölçülebilirliktir: eski yol (dosya araması ile
//   ayrıştırma) ile yeni yolun (görüntüden) AYNI kod kümesini ve aynı sayaçları
//   verdiği ancak iki yolun ortak hesabı kabuktan ayrıldığında sınanabilir.
//   Kimlik türü dışarıdan gelir (`K`): panel gerçek `vscode.Uri` taşır, çünkü
//   tanı yayını ile satıra atlama dosyayı ona göre adresler; nöbet düz yol
//   dizesi taşır ve host istemez. Çekirdek kimliği ne kurar ne okur, yalnız
//   taşır — bu yüzden vscode'suz kalır (tur-belgesi.ts emsalinin ikizi).

/** Panelin ağaca bastığı plan tipleri — kapsayıcı kademeler ile Adım. */
export const PLAN_TIPLERI: ReadonlySet<string> = new Set([
  "Blok", "Faz", "Katman", "AltKatman", "Adım",
]);

/** Varlık girişinin kök düğüm tipleri (MIM-1: panel kökü gerçek varlıktır). */
export const VARLIK_TIPLERI: ReadonlySet<string> = new Set([
  "ÇalışmaAlanı", "Proje", "Uygulama",
]);

/**
 * Bir alanın değeri. Alan HEM parametre HEM gövde özelliği olarak yazılabilir
 * (motorun `alanDeger` dersi); yalnız parametreye bakan bir okuma, durumunu
 * gövdesinde bildiren Adımı panelde yanlış rozetliyordu.
 */
export function planAlani(d: Dugum, ad: string): Param | undefined {
  return d.parametreler.find((p) => p.ad === ad) ?? d.ozellikler.find((p) => p.ad === ad);
}

/** Panelin plan satırı. Kimlik (`dosya`) türü dışarıdan gelir; çekirdek onu taşır. */
export interface PlanOgesi<K> {
  tur: "oge";
  tip: string;                 // Blok | Faz | Katman | AltKatman | Adım
  kod: string;
  ad?: string;                 // insan yüzü; yoksa etiket koda düşer
  ne: string;
  durum: Durum;                // Adım için dosyadan; kapsayıcıda türetilir
  dosya: K;
  satir: number;               // düğüm başlangıcı (durum yazıcısı buradan arar)
  durumSatir?: number;         // mevcut durum DEĞERİNİN konumu (varsa)
  durumSutun?: number;
  durumUzunluk?: number;       // dosyada yazan sözcüğün boyu / length of the word in the file
  language?: Lang;             // dosyanın dili: ad onun kuralıyla başlıklanır / the file's language
  cocuklar: PlanOgesi<K>[];
  tamam: number;               // türetilmiş sayaç (Adım: 0|1)
  toplam: number;
  gelistirmede: number;
  bloklu: number;
  dugum: Dugum;                // AST düğümü — koni kartı TEK kaynaktan çıkarır
  kabulSayisi: number;
  hedefTarih?: string;
  cagirlar?: string[];         // gövdedeki `çağır KOD` hedefleri
  bagliFaz?: CaprazFazBagi<K>; // Blok: başka projenin Fazına ad alanıyla bağlıysa o bağ (KPS-ADA-A01)
}

/**
 * 🕰️ KARDEŞ SIRASI (MIM-1.2 · KPS-SIR-A01). Yol haritası bir kapsayıcının
 * çocuklarını bu karşılaştırıcıyla dizer. İki Faz karşılaştırıldığında karar
 * motorun kendi Faz karşılaştırıcısından gelir: tarih, eşitlikte dosya yolunun
 * doğal sayı sırası (`1_`, `2_`, … `10_`), aynı dosyada satır. Eski panel Fazları
 * önce topolojik rütbeyle, sonra düz sözlük sırasıyla diziyordu; Adımsız bir Faz
 * rütbesiz kaldığı için en üste fırlıyor, `10_` öneki de `2_` önekinin önüne
 * geçiyordu. Panel ikinci bir çeviri yazmaz (DIL-2).
 *
 * TOPLAM SIRA. Karşılaştırıcı sözlük sıralı tek bir anahtar kurar ve bu yüzden
 * geçişlidir: önce tip grubu (Faz öğeleri ötekilerin önünde), Fazlar arasında
 * motorun Faz karşılaştırıcısı, öteki öğeler arasında topolojik rütbe, dosya yolu
 * ve satır. İlk sürüm Faz ile Faz olmayanı zaman anahtarı ve rütbeyle karışık
 * karşılaştırıyordu ve tarihsiz iki Faz ile bir Kapı arasında A<B, B<X, X<A
 * döngüsü kurulabiliyordu (bağımsız inceleme bulgusu · 2026-09-29).
 */
export function kardesKarsilastir<T extends { tip: string; hedefTarih?: string; satir: number }>(
  a: T, b: T, rutbe: (o: T) => number, yol: (o: T) => string,
): number {
  const fa = a.tip === "Faz", fb = b.tip === "Faz";
  if (fa && fb) {
    return fazKarsilastir({ hedefTarih: a.hedefTarih, satir: a.satir, dosya: yol(a) },
      { hedefTarih: b.hedefTarih, satir: b.satir, dosya: yol(b) });
  }
  if (fa !== fb) return fa ? -1 : 1;
  return (rutbe(a) - rutbe(b)) || yol(a).localeCompare(yol(b)) || a.satir - b.satir;
}

/**
 * Başka bir projenin Fazına ad alanıyla bağlanan Blokun panel notu: bağlandığı
 * Faz ile o Fazın projesi. Blok taşınmadığı için bağ yalnız burada görünür.
 */
export interface CaprazFazBagi<K> {
  faz: PlanOgesi<K>;
  proje: VarlikKimligi;
}

/**
 * Bir programın plan ögelerini süzer: kök Blok ya da Faz düğümleri ve onların
 * altındaki plan kademeleri. Sayaçlar kanonik `durumTuret` çıktısından gelir ki
 * panelde üçüncü bir durum tanımı doğmasın (YUZ-4).
 */
export function ogeleriTopla<K>(bildirimler: readonly Dugum[], dosya: K, language?: Lang): PlanOgesi<K>[] {
  const kokler: PlanOgesi<K>[] = [];
  const yap = (d: Dugum): PlanOgesi<K> => {
    const durumP = planAlani(d, "durum");
    const durum = (durumP?.deger.metin as Durum) || "beklemede";
    const kabulP = [...d.parametreler, ...d.ozellikler].find((p) => p.ad === "kabul");
    const oge: PlanOgesi<K> = {
      tur: "oge",
      tip: d.ad,
      kod: planAlani(d, "kod")?.deger.metin ?? d.ad,
      ad: planAlani(d, "ad")?.deger.metin,
      ne: planAlani(d, "ne")?.deger.metin ?? "",
      durum,
      dosya,
      satir: d.satir,
      durumSatir: durumP?.deger.satir,
      durumSutun: durumP?.deger.sutun,
      durumUzunluk: durumP?.deger.metin === undefined ? undefined : writtenForm({ metin: durumP.deger.metin, written: durumP.deger.written }).length,
      ...(language === undefined ? {} : { language }),
      cocuklar: [],
      tamam: 0,
      toplam: 0,
      gelistirmede: 0,
      bloklu: 0,
      dugum: d,
      kabulSayisi: kabulP ? (kabulP.deger.tur === "liste" ? (kabulP.deger.ogeler?.length ?? 0) : 1) : 0,
      hedefTarih: planAlani(d, "hedefTarih")?.deger.metin,
      cagirlar: d.cocuklar.filter((c) => c.tur === "çağır").map((c) => c.ad),
    };
    for (const c of d.cocuklar) if (PLAN_TIPLERI.has(c.ad)) oge.cocuklar.push(yap(c));
    if (d.ad === "Adım") {
      const t = durumTuret([durum]);
      oge.toplam = t.toplam; oge.tamam = t.tamam;
      oge.gelistirmede = t.gelistirmede; oge.bloklu = t.bloklu;
    } else {
      for (const c of oge.cocuklar) {
        oge.tamam += c.tamam; oge.toplam += c.toplam;
        oge.gelistirmede += c.gelistirmede; oge.bloklu += c.bloklu;
      }
      // Kapsayıcının KENDİ `durum: bloklu` beyanı sayaçtan kaçamaz; bloklu bir
      // kapsayıcı rozetsiz kalırsa kullanıcı engeli hiç görmez.
      if (durum === "bloklu") oge.bloklu += 1;
    }
    return oge;
  };
  const gez = (d: Dugum): void => {
    // Kök Blok VEYA Faz olabilir: Faz zaman eksenidir ve Blok'u sarar; alt
    // kademeler `yap` içinde PLAN_TIPLERI süzgecinden geçer.
    //
    // KAPSAYANSIZ PLAN DÜĞÜMÜ DE KÖKTÜR (KPS-CEL-A01 · ölçülmüş kusur 2026-09-16).
    // Bu yürüyüş bir Blokun ya da Fazın İÇİNE hiç inmez; dolayısıyla burada
    // karşılaşılan her Katman, AltKatman ya da Adım tanımı gereği bir Blokun ve
    // bir Fazın DIŞINDA doğmuştur. Eski gövde onları kök saymıyor ve çocuklarına
    // inip yine Blok arıyordu: bulamayınca altındaki Adımlar hiçbir yere
    // asılmıyor, sayılmıyor ve gösterilmiyordu. Ölçülen bedel şudur: bir Katman
    // Blokunun kapanış parantezinin dışına doğmuş, komut satırı Adımını saymış,
    // panel saymamış ve fark sekiz gün fark edilmemiştir. Sessiz düşürme, yeşil
    // panelin yeşil ağaç anlamına gelmesi ilkesini bozar; yerleşimin DOĞRU olup
    // olmadığı panelin değil motorun hükmüdür, panelin işi var olanı göstermektir.
    if (PLAN_TIPLERI.has(d.ad)) { kokler.push(yap(d)); return; }
    for (const c of d.cocuklar) gez(c);
  };
  for (const b of bildirimler) gez(b);
  return kokler;
}

/**
 * 🌀 ÇAĞIR-ÇEVRİMİ (Founder 2026-07-12: "Blok neden Faz'ın altına yerleşmiyor?"):
 * MIM-1 ③ Provider deseni — mevsim Faz'ı Blok'ları `çağır BLK-X` ile kapsar
 * (kopya yasak, DIL-2). Panel bu kenarı AĞACA çevirir: çağrılan KÖK Blok,
 * çağıran Faz'ın altına biner (aynı öge — kopya değil, taşıma); sayaçlar
 * kabarcıklanır → mevsim ilerlemesi [tamam/toplam] gerçek olur. İlk çağıran
 * kazanır; kök olmayan hedefler ve çözülmeyen kodlar dokunulmaz.
 *
 * ÇAPRAZ PROJE BAĞI TAŞINMAZ (KPS-ADA-A01 · Founder şerhi 2026-09-13). Başka
 * bir projenin Fazına ad alanıyla bağlanan Blok kendi projesinin altında durur,
 * yabancı Fazın sayacına girmez ve bağı `bagliFaz` notuyla taşır. Gerekçe
 * Founder'ındır: her projenin işi kendi ağacında sayılır; başka projenin açık
 * Adımları bir mevsimi bitmemiş gösterirse sayaç yanlış bir şey söyler.
 *
 * Motorun Faz bağı DEĞİŞMEZ: mevsim çevrimi ad alanlı beyanı gerçek bir Faz bağı
 * sayar, Faz'a sanal kenarı kurar ve fazsız-blok ateşlenmez. Burada değişen
 * yalnız panelin yerleşimidir. Ölçüt iki koşulun birlikteliğidir: Blokun
 * `mevsim:` beyanı ad alanlıdır VE Blok ile Faz ayrı varlıklara çözülür.
 * Niteliksiz beyan ile gerçek `çağır` hiçbir zaman çapraz sayılmaz, çünkü ORK-4
 * niteliksiz kodu yalnız kendi projesinde çözer; kendi projesini ad alanıyla
 * yazan Blok da aynı varlıkta kaldığı için eskisi gibi taşınır. Varlık
 * çözücüsü dışarıdan gelir ki panel ile nöbet aynı aidiyet kuralını kullansın.
 */
export function cagirCevrimi<K>(
  ogeler: PlanOgesi<K>[],
  varlikAl: (oge: PlanOgesi<K>) => VarlikKimligi,
): void {
  const kokler = new Map(ogeler.map((o) => [o.kod, o]));
  const tasinan = new Set<PlanOgesi<K>>();
  const caprazMi = (blok: PlanOgesi<K>, faz: PlanOgesi<K>): boolean => {
    const mevsim = planAlani(blok.dugum, "mevsim")?.deger.metin;
    if (!mevsim || adAlaniAyir(mevsim).adAlani === undefined) return false;
    return varlikAl(blok).kokDizin !== varlikAl(faz).kokDizin;
  };
  for (const faz of ogeler) {
    if (faz.tip !== "Faz" || !faz.cagirlar?.length) continue;
    for (const hedefKod of faz.cagirlar) {
      const hedef = kokler.get(hedefKod);
      if (!hedef || hedef === faz || hedef.tip !== "Blok" || tasinan.has(hedef)) continue;
      if (caprazMi(hedef, faz)) { hedef.bagliFaz ??= { faz, proje: varlikAl(faz) }; continue; }
      faz.cocuklar.push(hedef);
      tasinan.add(hedef);
      faz.tamam += hedef.tamam; faz.toplam += hedef.toplam;
      faz.gelistirmede += hedef.gelistirmede; faz.bloklu += hedef.bloklu;
    }
  }
  for (let i = ogeler.length - 1; i >= 0; i--) if (tasinan.has(ogeler[i])) ogeler.splice(i, 1);
}

/**
 * Hiçbir girişe çözülemeyen dosyanın varlık tipi (KPS-FAZ-A02 · MIM-1.2 · Founder
 * hükmü 2026-09-19). Panel eskiden kök dışında yaşayan bir plan dosyası için
 * klasör adından sahte bir `Proje` uyduruyordu; motor ise aynı düğümü dürüstçe
 * köksüz bırakıyordu ve iki yüzey aynı olguda iki ayrı gerçek söylüyordu. Bu
 * tip motorun köksüz hükmünün panel ikizidir: kod boştur, çünkü uydurulacak
 * bir kimlik yoktur; ad klasörün adıdır, çünkü dosyanın nerede yaşadığı bir
 * olgudur, kimin olduğu değil.
 */
export const KOKSUZ_VARLIK_TIPI = "Köksüz";

/** Girişsiz dosyanın köksüz kimliği — tek kapı, iki çözücü (tur içi ve disk yedeği) aynı cevabı verir. */
export function koksuzVarlik(dosyaYolu: string): VarlikKimligi {
  const kok = dirname(dosyaYolu);
  return { tur: "varlık", tip: KOKSUZ_VARLIK_TIPI, kod: "", ad: basename(kok), kokDizin: kok, anaSar: "" };
}

/** Bir varlığın kimliği: giriş dosyasının KÖK düğümünden okunur, icat edilmez. */
export interface VarlikKimligi {
  tur: "varlık";
  tip: string;                 // ÇalışmaAlanı | Proje | Uygulama | Köksüz (girişsiz dosya — KOKSUZ_VARLIK_TIPI)
  kod: string;
  ad: string;
  kokDizin: string;            // varlık girişinin dizini
  anaSar: string;              // varlık girişinin tam yolu ("" = giriş bulunamadı)
  language?: Lang;             // giriş dosyasının dili / the language of the root file
}

/** Panel kökü: varlık kimliği artı ona binen plan ögeleri ve türetilmiş sayaçlar. */
export interface PlanVarligi<K> extends VarlikKimligi {
  cocuklar: PlanOgesi<K>[];
  tamam: number;
  toplam: number;
  gelistirmede: number;
  bloklu: number;
}

/**
 * Varlık girişinin ad ölçütü: `*_anadizin.sar`, İngilizce eşi `*_main.sar` ve eski `ana.sar`; karar motorundur.
 * The name of a root file, in both languages; the engine decides.
 */
export function anadizinYoluMu(yol: string): boolean {
  return girisSinifi(yol) !== undefined;
}

/**
 * Taranan yol kümesinden dizin → varlık girişi haritası.
 *
 * Bir dizinde birden çok giriş varsa seçimi motorun `canliGirisSec` işlevi yapar;
 * iki kural olsaydı panel ile çekirdek aynı klasörü iki ayrı varlığa bağlayabilirdi.
 *
 * Harita turun KENDİ yol kümesinden kurulur; panelin ikinci bir dosya araması
 * yoktur. Bunun ölçülmüş bir sonucu vardır ve bilinçle kabul edilir: taranan
 * evrenin DIŞINDA kalan bir giriş dosyası (çalışma alanı kökünün üstündeki bir
 * anadizin gibi) panelde kök olmaz, çünkü panel yalnız gördüğü evreni anlatır.
 */
export function anadizinHaritasi(yollar: Iterable<string>): Map<string, string> {
  const harita = new Map<string, string>();
  for (const yol of yollar) {
    if (!anadizinYoluMu(yol)) continue;
    const dizin = dirname(yol);
    const eski = harita.get(dizin);
    if (eski === undefined) { harita.set(dizin, yol); continue; }
    harita.set(dizin, canliGirisSec([eski, yol]) ?? eski);
  }
  return harita;
}

/**
 * Varlık kimliğini giriş dosyasının AĞACINDAN okur — panel icat etmez, dili
 * aynalar (MIM-1). Kök düğüm bulunamazsa ya da alanları eksikse klasör adı
 * yeter; uydurma bir kimlik göstermek hiç göstermemekten kötüdür.
 *
 * Kimlik YALNIZ kök düğümün kendi alanlarından okunur. Eski okuma ham metinde
 * kök eşleşmesinden SONRAKİ ilk `kod:` ile `ad:` alanlarını arıyordu ve kökün
 * alanı eksikse dosyadaki başka bir düğümün alanını varlığa yazabiliyordu.
 */
export function varlikKimligi(
  program: Program | undefined, kokDizin: string, anaSar: string,
): VarlikKimligi {
  let tip = "Proje";
  let kod = basename(kokDizin);
  let ad = kod;
  const kok = program?.bildirimler.find((d) => VARLIK_TIPLERI.has(d.ad));
  if (kok) {
    tip = kok.ad;
    kod = planAlani(kok, "kod")?.deger.metin ?? kod;
    ad = planAlani(kok, "ad")?.deger.metin ?? ad;
  }
  return { tur: "varlık", tip, kod, ad, kokDizin, anaSar, ...(program?.language ? { language: program.language } : {}) };
}

/** Dosyadan yukarı yürürken taranan en çok dizin sayısı (eski çözümün sınırı). */
export const VARLIK_YUKARI_SINIRI = 12;

/**
 * Bir tur ömürlü varlık çözücüsü: dosyadan yukarı yürür ve girişi olan ilk
 * dizini varlık kökü sayar. Bulunan kimlik dizin başına bir kez kurulur, çünkü
 * aynı varlığın altındaki yüzlerce dosya aynı cevabı ister.
 *
 * Çözücü tur başına yeniden kurulur; modül ömürlü bir bellek, bir varlığın
 * girişi değiştiğinde bayat kimliği sonsuza dek taşırdı.
 */
export function varlikCozucu(
  anadizinler: ReadonlyMap<string, string>,
  agacAl: (anaSar: string) => Program | undefined,
): (dosyaYolu: string) => VarlikKimligi {
  const bellek = new Map<string, VarlikKimligi>();
  return (dosyaYolu: string): VarlikKimligi => {
    let dizin = dirname(dosyaYolu);
    for (let i = 0; i < VARLIK_YUKARI_SINIRI; i++) {
      const hazir = bellek.get(dizin);
      if (hazir) return hazir;
      const anaSar = anadizinler.get(dizin);
      if (anaSar !== undefined) {
        const kimlik = varlikKimligi(agacAl(anaSar), dizin, anaSar);
        bellek.set(dizin, kimlik);
        return kimlik;
      }
      const ust = dirname(dizin);
      if (ust === dizin) break;
      dizin = ust;
    }
    // KPS-FAZ-A02: girişsiz dosya sahte Proje almaz; motorun köksüz hükmü gösterilir.
    return koksuzVarlik(dosyaYolu);
  };
}

/**
 * Aidiyet çözücüsü: turun görüntüsünün EVRENİNDEKİ dosya panelle aynı çözücüyle
 * cevaplanır; evren dışı dosya (kapsam dışı, dışlanmış bir dizindeki ya da henüz
 * taranmamış bir dosya) verilen yedeğe düşer. Üyelik görüntünün YOL KÜMESİYLE
 * ölçülür, üst dizinle değil: dışlanmış iç içe bir kök (`ornek/…` altındaki kendi
 * girişini taşıyan bir bahçe) yukarı yürüyüşte dıştaki görüntü kökünü bulur ve
 * üyelik üst dizinle ölçülseydi ona bağlanırdı (PRF-TA-A03 üçüncü tur, denetçi
 * bulgusu). Kararı bu işlev verir, kabuk vermez; nöbet de burada ölçer.
 */
export function evrenCozucu(
  yollar: readonly string[],
  agacAl: (anaSar: string) => Program | undefined,
  yedek: (dosyaYolu: string) => VarlikKimligi,
): (dosyaYolu: string) => VarlikKimligi {
  const evren: ReadonlySet<string> = new Set(yollar);
  const coz = varlikCozucu(anadizinHaritasi(yollar), agacAl);
  return (dosyaYolu: string): VarlikKimligi => (evren.has(dosyaYolu) ? coz(dosyaYolu) : yedek(dosyaYolu));
}

/**
 * Plan ögelerini varlık köklerine bindirir ve sayaçları köke kabartır.
 *
 * Girişi olup Blok'u olmayan dizin de bir RAY'dır ve panelde görünür: henüz
 * blok dikilmemiş bahçe de istasyondadır (Founder 2026-07-06). Sayaçlar
 * ögelerden toplanır, dosyaya YAZILMAZ (çift kayıt yasağı — DIL-2).
 */
export function varliklariKur<K>(
  ogeler: readonly PlanOgesi<K>[],
  anadizinler: ReadonlyMap<string, string>,
  coz: (dosyaYolu: string) => VarlikKimligi,
  yolAl: (kimlik: K) => string,
): Map<string, PlanVarligi<K>> {
  const harita = new Map<string, PlanVarligi<K>>();
  const kokAl = (kimlik: VarlikKimligi): PlanVarligi<K> => {
    let v = harita.get(kimlik.kokDizin);
    if (!v) {
      v = { ...kimlik, cocuklar: [], tamam: 0, toplam: 0, gelistirmede: 0, bloklu: 0 };
      harita.set(kimlik.kokDizin, v);
    }
    return v;
  };
  for (const oge of ogeler) {
    const v = kokAl(coz(yolAl(oge.dosya)));
    v.cocuklar.push(oge);
    v.tamam += oge.tamam;
    v.toplam += oge.toplam;
    v.gelistirmede += oge.gelistirmede;
    v.bloklu += oge.bloklu;   // blokaj rozeti köke kadar tırmanır (YUZ-4)
  }
  for (const anaSar of anadizinler.values()) kokAl(coz(anaSar));
  return harita;
}

// ── ORK-4 · ORTAK KODUN PANELDEKİ KARŞILIĞI (KPS-KOD-A01 · panel yarısı) ──────
//   Çatı penceresinde kardeş Projeler aynı kodu ilan ettiğinde graf o kodu
//   `PRJ::KOD` anahtarına alır; panel ise düğümü ÇIPLAK koduyla arıyordu ve arama
//   boş dönüyordu. Görünen bedeli şuydu: ortak kodlu bir düğümün bağımlı listesi,
//   etki kapanışı ve müfettiş açıcısı çatı penceresinde sessizce boş kalıyor, aynı
//   düğüm tek projeli pencerede dolu görünüyordu; iki yüzey aynı düğüm için iki
//   ayrı şey söylüyordu ve hangisinin doğru olduğu okunamıyordu (YUZ-3.1).

/**
 * Bir panel Ögesinin graftaki düğümü — ortak kod ayrıştırılmışsa da bulunur.
 *
 * Seçenekleri motorun kendi çözücüsü verir ve burada ikinci bir eşleme kurulmaz.
 * Seçim DOSYADAN yapılır, çünkü panel Ögesi hangi dosyadan doğduğunu bilir ve o
 * dosya hangi Projenin kökünde yaşıyorsa kastedilen düğüm odur. Eşleşme
 * kurulamazsa fonksiyon sessizce bir seçeneği SEÇMEZ ve tanımsız döner; sessizce
 * birini seçmek, kapanan kusurun başka bir kılıkta tekrarı olurdu (ORK-4 tesadüfî
 * eşleşme yasağı). Tek projeli bir depoda ilk arama daima tutar ve bu gövde hiç
 * çalışmaz.
 */
export function dagDugumunuCoz(dag: Dag | undefined, kod: string, dosyaYolu?: string): DagDugum | undefined {
  if (!dag) return undefined;
  const dogrudan = dag.dugumler.get(kod);
  if (dogrudan) return dogrudan;
  const adaylar = adAlaniSecenekleri(dag, kod)
    .map((anahtar) => dag.dugumler.get(anahtar))
    .filter((d): d is DagDugum => d !== undefined);
  if (adaylar.length === 1) return adaylar[0];
  if (dosyaYolu === undefined) return undefined;
  const yol = dosyaYolu.replace(/\\/g, "/");
  return adaylar.find((d) => {
    const hedef = d.dosya.replace(/\\/g, "/");
    return yol === hedef || yol.endsWith(`/${hedef}`);
  });
}


// ── 🏢 PNL-A31: ÇALIŞMA ALANININ BİNA AĞACI (Founder 2026-11-04) ──────────────
//   Kat alanı taşıyan bir ÇalışmaAlanı yol haritasında bina gibi görünür ve ağaç
//   yalnız anadizinlerin Kitaplık düzeninden türer (Kök › Kat › Ofis › Proje); panel
//   elle liste tutmaz ve hiçbir ofis ya da proje adı kodda yazılmaz. Founder'ın
//   onayladığı şema şudur:
//     • Kat bantları bina gibi azalan sırayla gelir, zemin en alttadır (IKD-BIN-E07).
//       En üst kat yönetim katıdır (IKD-BIN-A10): o katın
//       Kitaplıklarına düşen projeler bandın altında doğrudan durur.
//     • Üst katlarda kendi `kat:` alanını taşıyan her Kitaplık bir ofistir. Ofisin
//       dizininde bir varlık kökü yaşıyorsa (kendi anadizinli bir ofis) ofis satırı o
//       varlığın kendisidir; içerik yine Kitaplık düzeninden kurulur.
//     • Ofisin içinde dizini bir varlık kökü olan Kitaplık o varlığın satırıdır;
//       varlık kökü olmayan ve proje taşıyan Kitaplık bir gruptur, proje taşımayan
//       Kitaplık görünmez. Ofisin doğrudan altındaki bir grubun çocukları ofisin
//       müşterileridir (ajansın Müşteriler grubu gibi); daha derindeki projeler
//       yine projedir.
//     • Müşteri kademesi Kişi › Proje › Faz düzenindedir (Founder onayı 2026-11-04
//       gecesi): her müşteri kendi satırını alır, tek projeli müşteri de iki projeli
//       müşteri de aynı biçimde görünür ve projeleri onun altında durur. Satırın adı
//       müşterinin Profil düğümünden okunur (müşteri Kitaplığının içindeki Profil, o
//       yoksa müşterinin kendi proje kökünün Profili); kişi yazılmamışsa Profilin adı,
//       Profil de yoksa Kitaplığın adı yazar. Müşteri üst satırın sayısında bir sayılır.
//     • Katı olmayan üst Kitaplıklar (çalışma alanının kendi `oz/` kitaplığı hariç)
//       en altta bina dışı satırında anılır.
//   Bina okuması motorun kendi okumasıdır (cekirdek/src/bina.ts).

/** Bina ağacındaki bir varlığın rolü; panel simgeyi bu rolden seçer. */
export type BinaRolu = "yonetim" | "proje";

/**
 * Bina ağacının düğümü. `birim`, ofisin, grubun ve müşterinin açıklamasında yazan proje sayısıdır.
 * Müşteri düğümünün `kitaplik` alanı müşteriyi ilan eden Kitaplıktır; Kitaplığı olmayan (müşteriler
 * grubunda serbest duran) proje kendi başına bir müşteridir ve yalnız `dizin` taşır.
 */
export type BinaDugumu<T> =
  | { tur: "kat"; kat: number; cocuklar: BinaDugumu<T>[] }
  | { tur: "ofis"; kitaplik: BinaKitapligi; varlik?: T; cocuklar: BinaDugumu<T>[]; birim: number }
  | { tur: "grup"; kitaplik: BinaKitapligi; disari: boolean; cocuklar: BinaDugumu<T>[]; birim: number }
  | { tur: "musteri"; kitaplik?: BinaKitapligi; dizin: string; cocuklar: BinaDugumu<T>[]; birim: number }
  | { tur: "varlik"; varlik: T; rol: BinaRolu }
  | { tur: "disari"; kitapliklar: BinaKitapligi[]; cocuklar: BinaDugumu<T>[] }
  /** Bina dışında projesi olmayan Kitaplık: diskteki klasörleri yalnız adlarıyla sayılır. */
  | { tur: "klasor"; kitaplik: BinaKitapligi };

/**
 * 🏢 PNL-A31 (Founder bulgusu 2026-11-04 gecesi): bina dışındaki projesiz bir Kitaplığın klasör sayımı.
 * Girdiler dizinin doğrudan çocuklarıdır ve yalnız adları okunur; mühürlü klasörün (arşiv ya da sonra
 * mührü, MIM-3.4) içine inilmez. Gizli adlar (`.git` gibi) ve dosyalar sayılmaz.
 */
export function klasorSayimi(girdiler: Iterable<{ ad: string; dizin: boolean }>): { klasor: number; muhurlu: number } {
  let klasor = 0, muhurlu = 0;
  for (const g of girdiler) {
    if (!g.dizin || g.ad.startsWith(".")) continue;
    const tur = dosyaMuhru(g.ad)?.tur;
    if (tur === "arşiv" || tur === "sonra") muhurlu += 1; else klasor += 1;
  }
  return { klasor, muhurlu };
}

/**
 * Müşteri satırının adı: Profildeki ilk kişinin hitabı, kişi yazılmamışsa Profilin adı (firma), Profil
 * yoksa yedek ad (Kitaplığın ya da projenin adı). Kodda hiçbir müşteri adı yazılmaz.
 */
export function musteriAdi(profil: BinaProfili | undefined, yedek: string): string {
  return profil?.kisi || profil?.ad || yedek;
}

/** Çalışma alanının kendi öz kitaplığının klasörü; motor kanonu da `<kök>/oz/` altında arar. */
export const OZ_KLASORU = "oz";

/**
 * Bir düğüm listesinin proje sayısı: her varlık ve her müşteri grubu bir sayılır, öteki gruplar
 * içlerindeki projelerle sayılır. Müşterinin içindeki projeler müşteriyi çoğaltmaz.
 */
/**
 * Yönetim katının varlıkları (IKD-BIN-E08). Yönetim projesi proje sayılmaz, çünkü o iş binanın kendi işidir;
 * bu yüzden Adımları bina kökünün sayacına yazılır ve kök satırı işi varken "iş yok" demez.
 * The entities of the management floor. A management project is not counted as a project, because that work is
 * the building's own; so its Steps are counted on the root row of the building.
 */
export function yonetimVarliklari<T>(dugumler: readonly BinaDugumu<T>[]): T[] {
  const cikti: T[] = [];
  for (const d of dugumler) {
    if (d.tur === "varlik") { if (d.rol === "yonetim") cikti.push(d.varlik); }
    else if ("cocuklar" in d) cikti.push(...yonetimVarliklari(d.cocuklar));
  }
  return cikti;
}

export function binaBirimi<T>(dugumler: readonly BinaDugumu<T>[]): number {
  let n = 0;
  for (const d of dugumler) {
    // Yönetim katı proje çağırmaz (Founder hükmü 2026-11-04 gecesi): yönetim projesi proje sayısına girmez.
    if ((d.tur === "varlik" && d.rol !== "yonetim") || d.tur === "musteri") n += 1;
    else if (d.tur === "grup" || d.tur === "ofis" || d.tur === "kat" || d.tur === "disari") n += binaBirimi(d.cocuklar);
  }
  return n;
}

/**
 * Bina ağacını kurar. `bina` kat alanı taşıyan çalışma alanının okumasıdır; `ekKitapliklar` binanın
 * içindeki öteki anadizinlerin Kitaplık ilanlarıdır (kendi anadizinli bir ofisin müşterileri gibi) ve
 * aynı dizini iki ilan anarsa önce gelen kazanır. `varliklar` binanın içinde yerleştirilecek
 * varlıklardır; bir varlığın içinde yaşayan alt varlıkları çağıran dışarıda bırakır, onlar kendi
 * varlıklarının altında kalır. Bina katsızsa tanımsız döner ve panel bugünkü görünümü korur.
 */
export function binaAgaci<T extends { kokDizin: string }>(
  bina: Bina, ekKitapliklar: readonly BinaKitapligi[], varliklar: readonly T[],
): BinaDugumu<T>[] | undefined {
  if (!bina.katlar.length) return undefined;
  const kok = yolDuzle(bina.kokDizin);
  const kitapliklar: BinaKitapligi[] = [];
  const gorulen = new Set<string>();
  for (const k of [...bina.kitapliklar, ...ekKitapliklar]) {
    const d = yolDuzle(k.dizin);
    if (d === kok || gorulen.has(d)) continue;
    gorulen.add(d);
    kitapliklar.push(k);
  }
  // Her Kitaplığın üstü: onu kapsayan en derin öteki Kitaplık.
  const ust = new Map<BinaKitapligi, BinaKitapligi | undefined>();
  for (const k of kitapliklar) {
    let sec: BinaKitapligi | undefined;
    for (const a of kitapliklar) {
      if (a === k || !dizinKapsar(a.dizin, k.dizin) || yolDuzle(a.dizin) === yolDuzle(k.dizin)) continue;
      if (!sec || a.dizin.length > sec.dizin.length) sec = a;
    }
    ust.set(k, sec);
  }
  // Varlığın yeri: kökü bir Kitaplığın dizinine eşitse o Kitaplığın kimliğidir, değilse onu
  // kapsayan en derin Kitaplıkta serbest durur; hiçbir Kitaplığa düşmeyen varlık bina dışındadır.
  const kimlik = new Map<BinaKitapligi, T>();
  const serbest = new Map<BinaKitapligi | undefined, T[]>();
  for (const v of varliklar) {
    const d = yolDuzle(v.kokDizin);
    let ev: BinaKitapligi | undefined;
    for (const k of kitapliklar) {
      if (!dizinKapsar(k.dizin, d)) continue;
      if (!ev || k.dizin.length > ev.dizin.length) ev = k;
    }
    if (ev && yolDuzle(ev.dizin) === d && !kimlik.has(ev)) { kimlik.set(ev, v); continue; }
    const l = serbest.get(ev) ?? [];
    l.push(v);
    serbest.set(ev, l);
  }
  // Sıra ilan sırasıdır; iki anadizinin ilanları birleştiği için sıra birleşik listedeki konumdur.
  const konum = new Map(kitapliklar.map((k, i) => [k, i] as const));
  const siraIle = (a: BinaKitapligi, b: BinaKitapligi): number => konum.get(a)! - konum.get(b)!;
  const dizinIle = (a: T, b: T): number => a.kokDizin.localeCompare(b.kokDizin);
  /**
   * `kap` Kitaplığının içeriği; `rol` içerideki varlıkların rolüdür. Ofisin doğrudan altındaki
   * (`ofisDuzeyi`) grubun çocukları müşteridir (`musteriler`): her biri bir müşteri düğümü olur ve
   * içindeki projeler yine projedir. Öteki grupların içi bulundukları yerin rolünü taşır.
   */
  const icerik = (kap: BinaKitapligi, rol: BinaRolu, ofisDuzeyi: boolean, disari: boolean, musteriler = false): BinaDugumu<T>[] => {
    const cikti: BinaDugumu<T>[] = [];
    for (const c of kitapliklar.filter((k) => ust.get(k) === kap && k.kendiKati === undefined).sort(siraIle)) {
      const v = kimlik.get(c);
      if (musteriler) {
        // Müşteri: kendi proje kökü olan Kitaplık tek projeli müşteridir, öteki Kitaplık projelerini sarar.
        const cocuklar: BinaDugumu<T>[] = v ? [{ tur: "varlik", varlik: v, rol: "proje" }] : icerik(c, "proje", false, disari);
        if (cocuklar.length) cikti.push({ tur: "musteri", kitaplik: c, dizin: c.dizin, cocuklar, birim: binaBirimi(cocuklar) });
        continue;
      }
      if (v) { cikti.push({ tur: "varlik", varlik: v, rol }); continue; }
      const cocuklar = icerik(c, rol, false, disari, ofisDuzeyi);
      if (!cocuklar.length) continue;
      cikti.push({ tur: "grup", kitaplik: c, disari, cocuklar, birim: binaBirimi(cocuklar) });
    }
    for (const v of (serbest.get(kap) ?? []).sort(dizinIle)) {
      cikti.push(musteriler
        ? { tur: "musteri", dizin: v.kokDizin, cocuklar: [{ tur: "varlik", varlik: v, rol: "proje" }], birim: 1 }
        : { tur: "varlik", varlik: v, rol });
    }
    return cikti;
  };
  const dugumler: BinaDugumu<T>[] = [];
  // Bantların sırası (Founder kararı 2026-12-31 · IKD-BIN-E07): bina gibi okunur, en yüksek kat en üstte ve zemin
  // en altta durur; bina dışı satırı en sondadır. / The bands read like a building: the highest floor on top and
  // the ground floor at the bottom; the row outside the building comes last.
  const yonetimKati = yonetimKatiBul(bina.katlar);   // binanın en üst katı (IKD-BIN-A10) / the top floor of the building
  for (const kat of [...bina.katlar].sort((a, b) => b - a)) {
    const katlilar = kitapliklar.filter((k) => k.kendiKati === kat).sort(siraIle);
    if (kat === yonetimKati) {
      // Yönetim katında ofis satırı yoktur: katın Kitaplıklarına düşen projeler bandın altında durur.
      const cocuklar: BinaDugumu<T>[] = [];
      for (const k of katlilar) {
        const v = kimlik.get(k);
        if (v) cocuklar.push({ tur: "varlik", varlik: v, rol: "yonetim" });
        cocuklar.push(...icerik(k, "yonetim", false, false));
      }
      dugumler.push({ tur: "kat", kat, cocuklar });
      continue;
    }
    const ofisler: BinaDugumu<T>[] = katlilar.map((k) => {
      const cocuklar = icerik(k, "proje", true, false);
      const v = kimlik.get(k);
      return { tur: "ofis", kitaplik: k, ...(v ? { varlik: v } : {}), cocuklar, birim: binaBirimi(cocuklar) };
    });
    dugumler.push({ tur: "kat", kat, cocuklar: ofisler });
  }
  // Bina dışı: katı olmayan üst Kitaplıklar (öz kitaplığı hariç) ve hiçbir Kitaplığa düşmeyen varlıklar.
  // Öz kitaplığının dizinlerini bina okuması verir: Türkçe `oz` ve tip işaretçisinin rafını ilan eden İngilizce `core` (IKD-EDT-A07).
  // The building reading gives the folders of the core library: the Turkish `oz`, and the English `core` when it declares the pointer shelf.
  const ozlar = new Set(bina.ozDizinleri ?? [`${kok}/${OZ_KLASORU}`]);
  const dislar = kitapliklar.filter((k) => ust.get(k) === undefined && k.kendiKati === undefined && !ozlar.has(yolDuzle(k.dizin))).sort(siraIle);
  // Ofisleri tek klasörde toplayan sarmalayıcı (IKD-EDT-A08): katı olmayan bir Kitaplık, içinde kendi katını ilan eden
  // Kitaplıklar taşıyor ve bina dışında gösterecek başka hiçbir şeyi yoksa bina dışı satırında anılmaz. İçindeki ofisler
  // zaten kat bandında görünür; klasörün kendisi yalnız dosya düzenidir. Katsız içeriği olan sarmalayıcı eskisi gibi görünür.
  // The wrapper that gathers the offices in one folder: a library without a floor that holds libraries with their own floor
  // and has nothing else to show is not named in the row outside the building. Its offices already stand in their floor band.
  const katliTasir = (k: BinaKitapligi): boolean =>
    kitapliklar.some((c) => c !== k && c.kendiKati !== undefined && dizinKapsar(k.dizin, c.dizin));
  const anilanlar: BinaKitapligi[] = [];
  const disCocuk: BinaDugumu<T>[] = [];
  for (const k of dislar) {
    const v = kimlik.get(k);
    if (v) { anilanlar.push(k); disCocuk.push({ tur: "varlik", varlik: v, rol: "proje" }); continue; }
    const cocuklar = icerik(k, "proje", false, true);
    if (!cocuklar.length && katliTasir(k)) continue;
    anilanlar.push(k);
    if (cocuklar.length) disCocuk.push({ tur: "grup", kitaplik: k, disari: true, cocuklar, birim: binaBirimi(cocuklar) });
    else disCocuk.push({ tur: "klasor", kitaplik: k });   // projesiz Kitaplık klasör sayısıyla görünür
  }
  for (const v of (serbest.get(undefined) ?? []).sort(dizinIle)) disCocuk.push({ tur: "varlik", varlik: v, rol: "proje" });
  if (anilanlar.length || disCocuk.length) dugumler.push({ tur: "disari", kitapliklar: anilanlar, cocuklar: disCocuk });
  return dugumler;
}

// ── 🏢 PNL-A31: EKLENTİNİN KENDİ DEPOSU (Founder 2026-11-04) ──────────────────
//   Bina ağacında proje satırı roket taşır; tek bilinçli istisna, paneli çizen
//   aracın kendi deposudur ve o satır Sarmal'ın marka simgesini taşır. İstisna ad
//   ile değil depo kimliğiyle türer: projenin git uzak adresi eklentinin paket
//   ilanındaki depo adresiyle aynıysa proje bu eklentinin kendi deposudur.

/** Git yapılandırma metnindeki bütün uzak adresler (`url = ...` satırları). */
export function gitUzakAdresleri(yapilandirma: string): string[] {
  const adresler: string[] = [];
  for (const m of yapilandirma.matchAll(/^\s*url\s*=\s*(.+?)\s*$/gm)) adresler.push(m[1]!);
  return adresler;
}

/**
 * Depo adresinin karşılaştırma biçimi: `git@host:sahip/ad.git`, `ssh://git@host/sahip/ad`,
 * `https://host/sahip/ad.git` ve `git+https://...` aynı depoyu gösteriyorsa aynı metne iner
 * (`host/sahip/ad`, küçük harfle). Çözülemeyen adres tanımsız döner.
 */
export function depoAdresiNormal(adres: string): string | undefined {
  let a = adres.trim().replace(/^git\+/, "");
  const scp = /^[^@/\s]+@([^:/\s]+):(.+)$/.exec(a);
  if (scp) a = `${scp[1]}/${scp[2]}`;
  else {
    const url = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(a);
    if (!url) return undefined;
    a = `${url[1]}/${url[2]}`;
  }
  a = a.replace(/\/+$/, "").replace(/\.git$/i, "").toLowerCase();
  return /^[^/]+\/.+/.test(a) ? a : undefined;
}

/** Git yapılandırması `kendiAdres` ile aynı depoyu gösteren bir uzak adres taşıyor mu? */
export function kendiDeposuMu(yapilandirma: string | undefined, kendiAdres: string | undefined): boolean {
  const hedef = kendiAdres ? depoAdresiNormal(kendiAdres) : undefined;
  if (!hedef || !yapilandirma) return false;
  return gitUzakAdresleri(yapilandirma).some((u) => depoAdresiNormal(u) === hedef);
}
