// ═══════════════════════════════════════════════════════════════════════════
// kimlik.ts — 🗂️ Kimlik İndeksi (saf metin+AST · EKL-F11-A01/A05)
//
//   Çalışma-alanı geneli kod → konum haritası. İki katman:
//     • AST katmanı: kod: beyanı = TANIM (değer konumuyla — rename buradan
//       vuracak) · Tip/Kural tanımı adıyla tanımdır (DIL-3/TIP-1) · bağımlı:/
//       uygular: gibi kod-değerleri + çağır düğümleri = ATIF ADAYI.
//     • Metin katmanı: BÜYÜK-HARF-çok-parçalı kod deseni (DIL-1.2, BKM-ARC-A02…)
//       satır satır taranır → string/yorum içi "metin atıfları" da bulunur;
//       söz-dizimi KIRIK dosyada bile atıflar yaşar (AST katmanı o an atlanır).
//
//   ARTIMLI: dosyaGuncelle yalnız o dosyanın kaydını değiştirir; adaylar
//   dosya-YEREL toplanır, kod→atıf birleştirmesi sorguda yapılır — yeni bir
//   tanım geldiğinde diğer dosyaları yeniden taramak GEREKMEZ.
//
//   ÜÇ YÜZ, TEK ÇEKİRDEK (YUZ-1.2): eklenti (F12/⇧F12 · gezinme.ts) + MCP
//   (`gezin` aracı — ajanın F12'si) + CLI (`sarmal gezin`) aynı sınıfı çağırır.
//   EKL-F11-A05'te eklenti/src/indeks.ts'ten çekirdeğe indi (Founder isteği:
//   "ajanlar da bu kısa yolları MCP ile kullanabilsin").
//
//   Konumlar 1-tabanlı (belirtec konvansiyonu); vscode.Position'a çeviren
//   tüketici -1 uygular (anahat deseni). STR-3/MIM-1.1: indeks varlık AYIRMAZ —
//   sorgular süzgeç alır, varlık sınırını tüketici çizer (aktif-varlık kökü;
//   çapraz-varlık atıf zaten denetçinin yasağında).
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve, isAbsolute } from "node:path";
import { belirtecle } from "./belirtec.ts";
import { ayristir } from "./ayristirici.ts";
import type { Deger, Dugum, DugumTuru, Program } from "./sozdizim.ts";
import { canonicalOf, valueTable, wordFor, writtenForm, type Lang } from "./vocabulary.ts";

/** Bir kod'un TANIMI: kod: parametresinin (ya da Tip/Kural adının) konumu. */
export interface Tanim {
  kod: string;
  /** Tanımlayan widget'ın tipi (Adım · Faz · …) ya da tipTanım/kuralTanım. */
  tip: string;
  /** Kardeş ad: parametresi (varsa) — Ctrl+T ad-araması bundan beslenir (A03). */
  ad?: string;
  dosya: string;
  satir: number;
  sutun: number;
}

/** Bir kod'a dokunan konum (bağımlı: · çağır · uygular: · metin/yorum atıfı). */
export interface Atif {
  kod: string;
  dosya: string;
  satir: number;
  sutun: number;
}

/** Bir düğümün GİDEN kenarı (hatırlatıcı-rayı turu · DOC-4): kaynak-KOD'un tanım gövdesinde
 *  beyan ettiği hedef (bağımlı/besler/hatırlat/üretir). gezin bunu "GİDEN" böler —
 *  ileri-bağlama düğümü (ör. Hatırlatıcı) sahte "kimse kullanmıyor" ölü-kod sanılmasın. */
export interface GidenKenar {
  kaynak: string;
  hedef: string;
  kenar: string;
  satir: number;
  sutun: number;
}

/** Tek dosyanın yerel kaydı — dosya yolu bilmez, artımlılığın temeli. */
export interface DosyaKaydi {
  tanimlar: { kod: string; tip: string; ad?: string; satir: number; sutun: number }[];
  adaylar: { metin: string; satir: number; sutun: number }[];
  giden: GidenKenar[];
}

/** Kaydın okunduğu dosyanın dili; kayıt yapısı değişmez. / Language of the scanned file; the record itself stays as it is. */
const RECORD_LANGUAGE = new WeakMap<DosyaKaydi, Lang>();

// Kod deseni: BÜYÜK-harf/rakam parçaları '-' ile ≥2 parça (EKL-F11-A01 · DIL-1.2).
// Tek parça ("TAM", "YOK") ve harfsiz eşleşme (tarih: 2026-07-11) kod SAYILMAZ.
const KOD_PARCASI = "[A-Z0-9ÇĞİÖŞÜ_]+";
const KOD_GOVDESI = `${KOD_PARCASI}(?:-${KOD_PARCASI})+`;
// ORK-4 (KPS-ADA-A01): ad alanlı kod TEK sözcedir. `::` ayracı olmasaydı metin
// katmanı `PRJ-A::KOD-X` yazımını iki ayrı koda bölerdi ve gezinme yüzeyleri
// ad alanının yarısına atlardı; ayraç bu yüzden desenin içinde yaşar.
// HST-MTR-A06 · KİMLİK SINIRI: noktalı madde kodu (ör. ORK-1.2) da TEK
// kimliktir. Belirteç (Karar D) noktayı yalnız ardından rakam geldiğinde ve en
// çok iki derinlik yutar. Kuyruk burada eksik olduğu sürece metin katmanı
// `ORK-1.2` yazımını önekinden kesiyor ve üst maddeye sahte atıf yazıyordu
// (2026-10-10 ölçümü: ORK-1'e bildirilen 204 gelen atfın 153'ü alt madde
// yazımıydı). Cümle sonundaki noktayı rakam izlemediği için kuyruğa girmez,
// yalın atıf düşmez.
// HST-YUZ-A05 · TEK KAYNAK: eklentinin kod sözceleri (gezinme, bağlantı dekoru,
// ipucu) kuyruğu buradan alır ve kendi kopyasını yazmaz. Kopya yaşadığı sürece
// F12 alt maddeye giderken dekor ile ipucu üst maddenin kartını açıyordu.
export const MADDE_KUYRUGU = String.raw`(?:\.[0-9]+){0,2}`;
const KOD_DESENI = new RegExp(`${KOD_GOVDESI}(?:::${KOD_GOVDESI})?${MADDE_KUYRUGU}`, "g");
const SINIR_DISI = /[0-9A-Za-zÇĞİÖŞÜçğıöşü_-]/; // bitişikse eşleşme kod değildir
const HARF_VAR = /[A-ZÇĞİÖŞÜ]/;

// HST-MTR-A05 · KOD BİÇİMİ SORUSU: metin katmanının tanıdığı biçim yukarıdaki
// desende yaşar ve bu yüklem ikinci bir desen yazmadan onu bütün sorguya uygular.
// Sorgu bu biçimde değilse metin katmanı onu hiçbir dosyada taramamıştır; ad
// yalnız .sar yapısal katmanında aranır ve cevap ölçmediği katmanı adıyla söyler.
const KOD_BICIMI = new RegExp(`^(?:${KOD_DESENI.source})$`);

// Standart kriptografik algoritma adı (FIPS 203 · FIPS 204 · FIPS 205). Metin
// katmanı büyük harfli ve tireli her sözceyi kimlik adayı sayar; `ML-KEM-768`
// ile `ML-DSA-65` aynı biçime uyar fakat bir Adımın ya da varlığın kodu
// değildir. Parametre kümesi son parçadır ve yalnız rakamdan, ya da rakam ile
// tek bir seviye harfinden kurulur (`128S`). Adım kuyruğu (`A01`) harfle
// başladığı için bu kalıba girmez; iki parçalı kanon kodu (`DIL-1`, `K-86`) da
// girmez. Ad alanlı yazımda hüküm gövdeye bakar.
const STANDART_ALGORITMA_ADI = /^(?:ML-KEM|ML-DSA|SLH-DSA(?:-SHA2|-SHAKE)?)-\d+[A-Z]?$/u;

/** Sözce, standart bir kriptografik algoritma adı mıdır? Böyle bir ad Sarmal kimliği değildir. */
export function standartAlgoritmaAdiMi(kod: string): boolean {
  const govde = kod.includes("::") ? kod.slice(kod.lastIndexOf("::") + 2) : kod;
  const maddesiz = govde.replace(/(?:\.[0-9]+){1,2}$/u, "");
  return STANDART_ALGORITMA_ADI.test(maddesiz);
}

/** Sorgu, metin katmanının tanıdığı KOD biçiminde mi (büyük harfli, tireli; ad alanı ve madde kuyruğu dâhil)? */
export function kodBicimliMi(sorgu: string): boolean {
  return KOD_BICIMI.test(sorgu) && HARF_VAR.test(sorgu) && !standartAlgoritmaAdiMi(sorgu);
}

/** Tek dosyayı tara. SAF.
 *  sarMi=true → AST katmanı (tanım + yapısal atıf) + metin katmanı;
 *  sarMi=false → YALNIZ metin katmanı (YUZ-3.2 ④: .md/.ts atıf evreni —
 *  KARARLAR/CHANGELOG/raporlar ve kod yorumları; tanım hep .sar'da). */
// hatırlatıcı-rayı turu (DOC-4): gezin GİDEN bölümünde gösterilecek beyanlı çıkış kenarları.
// RF-T6-A02 + Sol denetimi (2026-07-19 · KISMİ KABUL bulgusu ①): dayanak da
// YAPISAL kenardır — gezin onu ATIF değil tipli GİDEN bağ olarak izler.
const GIDEN_KENAR_PARAM: ReadonlySet<string> = new Set(["bağımlı", "besler", "hatırlat", "üretir", "dayanak"]);

/** Örnek kaynak çiti — `sar` etiketli açılış. Varlık içi metin atıf kapısında
 *  etiketsiz çit ölçülmeye devam eder, çünkü depo hakkında olgusal iddia (raf
 *  ağacı gibi) taşıyabilir. */
const ORNEK_CIT_ACILIS = /^\s*```+\s*sar\s*$/iu;

/** Herhangi bir çit satırı — kapanışı tanımak için açılıştan bağımsız aranır. */
const CIT_SATIRI = /^\s*```/u;

/** Her kod çitinin açılışı (HST-YUZ-A04): en az üç ters tırnak ya da tilde ve
 *  isteğe bağlı bir etiket. Ters tırnaklı çitin etiketi ters tırnak taşımaz;
 *  böylece aynı satırda kapanan satır içi kod çit sayılmaz. */
const HER_CIT_ACILIS = /^\s*(`{3,}(?=[^`]*$)|~{3,})/u;

/**
 * Boşaltmanın kapsamı. `sar` yalnız `sar` etiketli örnek çitini boşaltır ve varlık
 * içi .md/.ts metin atıf kapısının kuralıdır. `tum` her kod çitini boşaltır ve kök
 * yüzeyi nöbetinin kuralıdır (HST-YUZ-A04): kök tanıtım dosyası tanının nasıl
 * göründüğünü ancak tanının kendi metnini yazarak öğretebilir, dolayısıyla oradaki
 * çitin içi örnek çıktıdır ve atıf sayılmaz.
 */
export type CitKapsami = "sar" | "tum";

/**
 * Çit bloklarının içini boşaltır (saf). Satır SAYISI korunur, çünkü bulgunun
 * adresi kullanıcının dosyada gideceği yerdir ve satırları kaydıran bir temizlik
 * adresi yalanlar. Blok kapanmadan dosya biterse kalan satırlar da boşaltılır;
 * kapanmamış bir örnek bloğunu düz metin saymak, o bloğun tamamını sahte bulgu
 * kaynağına çevirirdi.
 *
 * `tum` kapsamında kapanış açılışla aynı işaretle ve en az onun uzunluğunda
 * yazılır, ardında yalnız boşluk durur; dört ters tırnaklı bir çit içindeki üç
 * ters tırnaklı satır bu yüzden onu kapatmaz.
 *
 * TEK KAYNAK: kök yüzeyi kapısı ile .md/.ts metin-atıf kapısı (dosyayiTara) çit
 * ayrıştırmasını buradan okur; ayrıştırıcı ikizlenirse iki kapı sessizce ayrışır.
 * İki kapının kapsamı bilinçli olarak farklıdır ve fark yalnız `kapsam` değeriyle,
 * çağrı yerindeki gerekçesiyle birlikte yazılır.
 */
export function ornekCitleriniBosalt(metin: string, kapsam: CitKapsami = "sar"): string {
  const satirlar = metin.split("\n");
  let kapanis: RegExp | undefined;   // içinde bulunulan çitin kapanış deseni
  const cikti = satirlar.map((satir) => {
    if (!kapanis) {
      if (kapsam === "sar") {
        if (ORNEK_CIT_ACILIS.test(satir)) { kapanis = CIT_SATIRI; return ""; }
        return satir;
      }
      const acilis = HER_CIT_ACILIS.exec(satir)?.[1];
      if (!acilis) return satir;
      kapanis = new RegExp(`^\\s*${acilis[0] === "`" ? "`" : "~"}{${acilis.length},}\\s*$`, "u");
      return "";
    }
    if (kapanis.test(satir)) kapanis = undefined;
    return "";
  });
  return cikti.join("\n");
}

// ── HST-MTR-A15 · Adlı tanımın tipi anahtar sözcüktür ────────────────────────
//   Ayrıştırıcı `Kural ad( … )` ile `Tip Ad( … )` bildirimlerinde paranteze
//   bitişik sözcüğü tanımın ADI olarak okur (ayristirici.ts ayristirTanim). Kod
//   tanımının tipi ve bağlam kartının adresi bu adı tip sanıyordu; gezin bu
//   yüzden KRL-SAR-ARAC için "araçÖnce" basıyordu. Tip düğümün sözdizimi
//   türünden okunur; adsız düğümde tip yine düğümün adıdır.
const ADLI_TANIM_TIPLERI: Readonly<Partial<Record<DugumTuru, string>>> = { kuralTanım: "Kural", tipTanım: "Tip" };

/** Bir düğümün tipi: adlı tanımda anahtar sözcük, öteki düğümlerde düğüm adı. */
function dugumTipi(n: Dugum): string {
  return ADLI_TANIM_TIPLERI[n.tur] ?? n.ad;
}

export function dosyayiTara(metin: string, sarMi = true): DosyaKaydi {
  // ÖĞRETİM ÖRNEĞİ KAPISI (.md/.ts): ```sar çitinin içi örnektir, atıf değildir.
  // Ölçülen kusur (2026-09-01): doğuş paketinin ürettiği AGENTS.md bir örnek plan
  // taşır ve o örnekteki Adım kodu hiçbir .sar'da çözülmez; doğan HER proje ilk
  // denetiminde sahte `karşılıksız-metin-atfı` alıyordu, dosya iki kopya olduğu
  // için de uyarı iki kez sayılıyordu. Üretici bunu kaynağında kodu ikiye bölerek
  // atlatıyordu ("ADM-GIR" + "IS-01"); o hile yalnız BU depoyu koruyor, üretilen
  // dosyada harfler birleştiği için müşterinin evini korumuyordu. Boşaltma kuralı
  // ikizlenmez: kök yüzeyi kapısının da kullandığı `ornekCitleriniBosalt` TEK
  // kaynaktır. Bu kapı onun `sar` kapsamını kullanır ve yalnız `sar` etiketli çiti
  // örnek sayar — etiketsiz ``` bloğu deponun kendisi hakkında olgusal iddia
  // taşıyabildiği için burada ölçülmeye devam eder. Kök yüzeyi nöbeti ise her çiti
  // örnek sayar (`tum` kapsamı · HST-YUZ-A04).
  // .sar dosyaları kapsam dışıdır: oradaki belge blokları gezin'in atıf listesini
  // besler ve bu kapı onlara dokunmaz.
  if (!sarMi) metin = ornekCitleriniBosalt(metin);
  const tanimlar: DosyaKaydi["tanimlar"] = [];
  const giden: GidenKenar[] = [];
  // Aday anahtarı konum bazlı — AST ile metin katmanı aynı sözceyi bulunca teklenir.
  const adaylar = new Map<string, { metin: string; satir: number; sutun: number }>();
  const adayEkle = (m: string, satir: number, sutun: number): void => {
    adaylar.set(`${satir}:${sutun}`, { metin: m, satir, sutun });
  };

  // ── Metin katmanı: string · yorum · bağımlı listesi — hepsi tek geçişte ──
  const satirlar = metin.split("\n");
  for (let i = 0; i < satirlar.length; i++) {
    const satir = satirlar[i];
    // ⚡ PRF-MK-A02 · tire ön süzgeci: KOD_GOVDESI en az iki parçayı tireyle bağlar
    // (`(?:-PARÇA)+`), dolayısıyla tire taşımayan satırda desen eşleşemez ve
    // regex hiç koşmaz. Ölçüm: satırların yalnız yaklaşık dörtte biri tire taşır;
    // sarmal taraması yüz yirmi sekizden altmış, çatı yüz yetmiş ikiden seksen bir
    // milisaniyeye indi ve aday kümeleri birebir aynı kaldı (PERFORMANS.md 3a).
    if (!satir.includes("-")) continue;
    for (const es of satir.matchAll(KOD_DESENI)) {
      const once = satir[es.index - 1];
      const sonra = satir[es.index + es[0].length];
      if (once !== undefined && SINIR_DISI.test(once)) continue;
      if (sonra !== undefined && SINIR_DISI.test(sonra)) continue;
      if (!HARF_VAR.test(es[0])) continue; // 2026-07-11 gibi tarihler kod değil
      if (standartAlgoritmaAdiMi(es[0])) continue; // ML-KEM-768 gibi standart algoritma adı kimlik değildir
      adayEkle(es[0], i + 1, es.index + 1);
    }
  }

  // ── AST katmanı: tanımlar + yapısal atıflar (küçük-harfli adlar dahil) ──
  let bildirimler: Dugum[] | undefined, language: Lang | undefined;
  if (sarMi) {
    try { ({ bildirimler, language } = ayristir(belirtecle(metin))); }
    catch { bildirimler = undefined; } // kırık dosya: metin katmanı yeter
  }

  const degerGez = (d: Deger): void => {
    if (d.tur === "kod" && d.metin) adayEkle(d.metin, d.satir, d.sutun);
    d.ogeler?.forEach(degerGez);
    d.ciftler?.forEach((c) => degerGez(c.deger));
    if (d.dugum) dugumGez(d.dugum);
    if (d.sol) degerGez(d.sol);
    if (d.sag) degerGez(d.sag);
  };
  const dugumGez = (n: Dugum): void => {
    if (n.tur === "çağır") {
      // Düğüm konumu "çağır" sözcüğünü gösterir — AD'ın konumu satırdan bulunur
      // ki metin katmanının bulduğuyla TEKLENSİN (aynı sözce iki atıf olmasın).
      const adIdx = (satirlar[n.satir - 1] ?? "").indexOf(n.ad, n.sutun - 1);
      adayEkle(n.ad, n.satir, adIdx >= 0 ? adIdx + 1 : n.sutun);
    }
    // Tip/Kural adıyla çağrılır (`uygular: şüphedeDur`) — adı tanımdır (DIL-3/TIP-1).
    // Konum AD'a hizalanır (düğüm konumu "Tip"/"Kural" sözcüğünü gösterebilir);
    // F12/⇧F12 vurgusu böylece tam sözcenin üstüne düşer.
    if (n.tur === "tipTanım" || n.tur === "kuralTanım") {
      // Konum dosyadaki yazımdan bulunur. / The position comes from the word in the file.
      const adIdx = (satirlar[n.satir - 1] ?? "").indexOf(writtenForm(n), n.sutun - 1);
      tanimlar.push({ kod: n.ad, tip: n.tur, satir: n.satir, sutun: adIdx >= 0 ? adIdx + 1 : n.sutun });
    }
    // Kardeş ad: değeri Ctrl+T ad-aramasını besler (A03) — tanımla birlikte taşınır.
    const adParam = [...n.parametreler, ...n.ozellikler]
      .find((p) => p.ad === "ad" && p.deger.tur === "metin")?.deger.metin;
    // hatırlatıcı-rayı turu: düğümün kendi KOD'u — GİDEN kenarları buna bağlanır (ileri-bağlama görünür).
    const nodeKodP = [...n.parametreler, ...n.ozellikler]
      .find((p) => p.ad === "kod" && (p.deger.tur === "kod" || p.deger.tur === "metin") && p.deger.metin);
    const nodeKod = nodeKodP?.deger.metin;
    for (const p of [...n.parametreler, ...n.ozellikler]) {
      if (p.ad === "kod" && (p.deger.tur === "kod" || p.deger.tur === "metin") && p.deger.metin) {
        tanimlar.push({ kod: p.deger.metin, tip: dugumTipi(n), ad: adParam, satir: p.deger.satir, sutun: p.deger.sutun });
      } else {
        // GİDEN kenar (beyanlı çıkış): kaynak-KOD → hedef (bağımlı/besler/hatırlat/üretir)
        if (nodeKod && GIDEN_KENAR_PARAM.has(p.ad)) {
          const topla = (d: Deger): void => {
            if (d.tur === "kod" && d.metin) giden.push({ kaynak: nodeKod, hedef: d.metin, kenar: p.ad, satir: d.satir, sutun: d.sutun });
            d.ogeler?.forEach(topla);
          };
          topla(p.deger);
        }
        degerGez(p.deger);
      }
    }
    n.cocuklar.forEach(dugumGez);
  };
  bildirimler?.forEach(dugumGez);

  const record: DosyaKaydi = { tanimlar, adaylar: [...adaylar.values()], giden };
  if (language) RECORD_LANGUAGE.set(record, language);
  return record;
}

/** Sorgu süzgeci — tüketici varlık sınırını buradan çizer (MIM-1.1 deseni). */
export type DosyaSuzgeci = (dosya: string) => boolean;

// ── KPS-IND-A01 · DIŞLAMANIN İKİYE AYRILMASI (Founder hükmü 2026-09-10) ──────
//   Bu iki desen 2026-09-10 tarihine kadar tek bir listeydi ve o liste denetlenen
//   HER ağacın HER yol parçasına uygulanıyordu. Ölçüm iki koşumla yapıldı ve iki
//   koşum arasındaki tek fark bir klasörün adıydı: `sablon/` adlı bir kitaplığın
//   altında yaşayan Proje kökü graftan tamamen düşüyor, karne on yedi düğümden
//   beşe iniyor ve denetim o ağaç için sıfır hata diyordu, çünkü hiç bakmadığı
//   bir yere hata üretemez. Sessiz görünmezlik yanlış bir yeşile dönüşüyordu ve
//   bu, YUZ-3.1 hükmünün yasakladığı şeyin ta kendisidir.
//
//   ÖRNEK ADININ FARKLI DAVRANIŞI DA ÖLÇÜLDÜ ve sebebi nitelendirildi: liste
//   tekbiçimli değildi, çünkü aynı niyeti İKİ AYRI küme taşıyordu. Diskin
//   yürüyüşünü yöneten küme (`denetci.ts` YOKSAY) arşiv, fikstür ve şablon
//   adlarını taşıyor fakat örnek adını TAŞIMIYORDU; bu desen ise dördünü birden
//   taşıyordu. Sonuç şuydu: `ornek/` adlı bir klasörün dosyaları ayrıştırılıyor
//   ve grafa giriyordu (düğüm sayısı TAM kalıyordu), buna karşılık OGR-5 kapıları
//   bu deseni okuduğu için o düğümlerin Adımları karneye ve gündeme girmiyor,
//   Proje kökleri kapsam kurmuyor ve graf geçişi seyreliyordu. Öteki üç adda iki
//   küme aynı hükmü verdiğinden klasör hiç açılmıyor, ağaç tümden düşüyor ve
//   üstüne sahte bir `kayıp-yapı` bulgusu doğuyordu.
//
//   Founder hükmü şudur: ders dünyasının karne dışında tutulması bir klasör
//   ADINDAN değil, o klasörün ÖĞRETİ KİTAPLIĞI ALTINDA yaşamasından türer.
//   Bu yüzden desen ikiye ayrılır ve iki desenin gerekçesi ayrı olduğu için
//   adları da ayrıdır. OGR-5 hükmünün METNİNE dokunulmamıştır; değişen yalnız
//   niyetin hangi yolla tanındığıdır.

// ── KPS-MHR-A01 · DOSYA MÜHÜRLERİ (MIM-3.4 · Founder hükmü 2026-09-11) ───────
//   Bir `.sar` dosyasının canlı kaynak olmaktan çıkarıldığı, dosya ADININ başına
//   yazılan bir mühürle beyan edilir: `@ETİKET@_ad.sar`. Mühür tanıması bu tek
//   noktada yaşar; yükleme, disk mutabakatı, kod dizini, graf, karne, açık iş
//   gündemi ve eklentinin tarama süzgeci aynı çözücüyü okur. İkinci bir desen
//   yazılmaz, çünkü iki desen aynı dosyaya iki ayrı hüküm verir ve bu, KPS-IND-A01
//   turunda ölçülen kusurun ta kendisidir.
//
//   Taban küme KAPALIDIR ve üç mühürden oluşur. Arşiv ile sonra mühürlü dosyalar
//   OKUNMAZ; eğitim mühürlü dosya okunur ve doğrulanır fakat ders dünyası gibi
//   karneye ve gündeme sayılmaz. Bu yüzden eğitim mührü aşağıdaki ders dünyası
//   deseninin İÇİNE bağlanır: OGR-5 muafiyetini soran her çağrı yeri mührü de
//   kendiliğinden görür ve ikinci bir muafiyet dalı açılmaz.
//
//   Örtü genişletmesi (TIP-2.5) bu turda BAĞLANMADI: örtü mekanizması yalnız
//   `semalar → tip → enum → alan` kümelerine değer ekler, oysa mühür kümesi bir
//   tipin alanı değildir ve her yeni etikete bir davranış da atanmak zorundadır;
//   ikisi de yeni bir şema ister ve yeni şema Founder kararıdır (Adım sınırı).

/** Mührün davranış türü — üç mühür üç ayrı davranıştır. */
export type MuhurTuru = "arşiv" | "eğitim" | "sonra";

/** TABAN KÜME (kapalı): etiket → davranış. Etiket büyük ASCII harfleriyle yazılır. */
export const DOSYA_MUHRU_KUMESI: ReadonlyMap<string, MuhurTuru> = new Map<string, MuhurTuru>([
  ["ARSIV", "arşiv"],
  ["EGITIM", "eğitim"],
  ["SONRA", "sonra"],
]);

/** Etiketin davranışı; İngilizce etiket (`ARCHIVE`) Türkçe eşiyle aynıdır. / What a label does; an English label equals its Turkish twin. */
export function sealKind(label: string): MuhurTuru | undefined {
  return DOSYA_MUHRU_KUMESI.get(canonicalOf(label, "fileSeal") ?? label);
}

/** Bir dilin mühür etiketleri, bildirim sırasıyla. / The seal labels of one language, in declared order. */
export function sealLabels(lang: Lang): string[] {
  return [...DOSYA_MUHRU_KUMESI.keys()].map((label) => wordFor(label, "fileSeal", lang));
}

/** Mühür biçimi — dosya adının BAŞINDA `@`, büyük ASCII etiket ve `@_`. */
export const DOSYA_MUHRU_BICIMI = /^@([A-Z]+)@_/;

/** Çözülmüş dosya mührü. */
export interface DosyaMuhru { etiket: string; tur: MuhurTuru }

/** Yolun son parçası; ayraç hem `/` hem `\` olabilir (eklenti Windows yolunda da koşar). */
function yolunDosyaAdi(yol: string): string {
  const kesim = Math.max(yol.lastIndexOf("/"), yol.lastIndexOf("\\"));
  return kesim < 0 ? yol : yol.slice(kesim + 1);
}

/** TEK ÇÖZÜCÜ: yolun dosya adı kapalı kümeden geçerli bir mühür taşıyorsa onu döndürür. */
export function dosyaMuhru(yol: string): DosyaMuhru | undefined {
  const m = DOSYA_MUHRU_BICIMI.exec(yolunDosyaAdi(yol));
  const tur = m ? sealKind(m[1]) : undefined;
  return m && tur ? { etiket: m[1], tur } : undefined;
}

// ── GİRİŞ DOSYASI ADI (MIM-3) ────────────────────────────────────────────────
//   Bir varlığın giriş dosyası üç adla tanınır: `<varlık>_anadizin.sar`, onun
//   İngilizce eşi `<varlık>_main.sar` ve geçişten kalan eski `ana.sar`. Adı ölçen
//   bütün yüzeyler (giriş çözümü, varlık sınırı, kök devri, varlık adı, çatı
//   rafı, çatı kardeşleri, ŞEF proje kökü ve yayın paketi koruması) bu üç saf
//   işleve sorar; ikinci bir ad karşılaştırması yazılmaz. Ölçüt yalnız yolun son
//   parçasına bakar, iki ayracı da kabul eder, harfe duyarlıdır, diski okumaz ve
//   fırlatmaz. Mühürlü bir ad canlı giriş değildir (MIM-3.4). Öneksiz `main.sar`
//   bir giriş sayılmaz, çünkü ek ancak önüne yazılan varlık adıyla anlam taşır.

/** Giriş adının sınıfı; dizi sırası aynı dizindeki iki giriş arasındaki önceliktir. */
export type GirisSinifi = "anadizin" | "main" | "eski";

/** Sınıf → ölçüt: ekli sınıflar adın SONUNA, eski sınıf adın TAMAMINA bakar. */
const GIRIS_OLCUTLERI: ReadonlyArray<{ sinif: GirisSinifi; ek?: string; tamAd?: string }> = [
  { sinif: "anadizin", ek: "_anadizin.sar" },
  { sinif: "main", ek: "_main.sar" },
  { sinif: "eski", tamAd: "ana.sar" },
];

/** TEK ÇÖZÜCÜ: yolun son parçası canlı bir giriş adıysa sınıfını, değilse tanımsız döndürür. */
export function girisSinifi(yol: string): GirisSinifi | undefined {
  const ad = yolunDosyaAdi(yol);
  if (dosyaMuhru(ad)) return undefined;
  return GIRIS_OLCUTLERI.find((o) => (o.ek !== undefined ? ad.endsWith(o.ek) : ad === o.tamAd))?.sinif;
}

/** Bir ad (ya da aynı dizindeki yol) kümesinden canlı girişi seçer: önce sınıf
 *  önceliği, sınıf içinde sıralamada önce gelen. Canlı giriş yoksa tanımsız. */
export function canliGirisSec(adlar: Iterable<string>): string | undefined {
  const sira = (ad: string): number => GIRIS_OLCUTLERI.findIndex((o) => o.sinif === girisSinifi(ad));
  const adaylar = [...adlar].filter((a) => girisSinifi(a) !== undefined).sort();
  return adaylar.sort((a, b) => sira(a) - sira(b))[0];
}

/** Giriş adından varlık adını çıkarır (`sarmal_anadizin.sar` → "sarmal"). Eski
 *  `ana.sar` adı varlık adını taşımadığı için onun adı bulunduğu klasörden okunur;
 *  yol klasör taşımıyorsa ya da ad canlı bir giriş değilse tanımsız döner. */
export function girisVarlikAdi(yol: string): string | undefined {
  const sinif = girisSinifi(yol);
  const olcut = GIRIS_OLCUTLERI.find((o) => o.sinif === sinif);
  if (!olcut) return undefined;
  if (olcut.ek !== undefined) return yolunDosyaAdi(yol).slice(0, -olcut.ek.length);
  const kesim = Math.max(yol.lastIndexOf("/"), yol.lastIndexOf("\\"));
  return kesim < 0 ? undefined : yolunDosyaAdi(yol.slice(0, kesim));
}

// ── KPS-MHR-A02 · KLASÖR MÜHRÜ (MIM-3.4 · Founder hükmü 2026-11-03) ──────────
//   Aynı mühür bir klasörün ADINA da basılabilir ve o klasörün bütün içeriğini
//   kapsar. Biçim ve küme dosya mührününkiyle aynıdır, dolayısıyla klasör adı da
//   `dosyaMuhru` çözücüsünden geçer; ikinci bir desen yazılmaz. Klasör mührü bir
//   ad tahmini değildir: `arsiv/` adlı bir klasör hiçbir şey beyan etmez, yalnız
//   `@ARSIV@_` önekiyle yazılmış ad beyan eder. Yol köke GÖRELİ verilmelidir;
//   kökün üstündeki klasörlerin adı ölçüme katılmaz, çünkü kullanıcının
//   çalışma alanının nerede yaşadığı onun içeriği hakkında bir beyan değildir.

/** Çözülmüş klasör mührü: mührün kendisi ve mühürlü klasörün köke göreli yolu. */
export interface KlasorMuhru extends DosyaMuhru { klasor: string }

/**
 * TEK ÇÖZÜCÜ (klasör yüzü): köke göreli bir DOSYA yolunun klasör parçalarından
 * geçerli bir mühür taşıyanı döndürür; son parça dosya adıdır ve sayılmaz. Arşiv
 * ya da sonra mührü eğitim mühründen ağır basar, çünkü okunmayan bir klasörün
 * içi hiçbir derinlikte okunmaz; aynı türden iki mühürde en dıştaki kazanır.
 */
export function klasorMuhru(yol: string): KlasorMuhru | undefined {
  const parcalar = yol.split(/[\\/]/).filter((p) => p.length > 0);
  let egitim: KlasorMuhru | undefined;
  for (let i = 0; i < parcalar.length - 1; i++) {
    const m = dosyaMuhru(parcalar[i]);
    if (!m) continue;
    const bulunan = { ...m, klasor: parcalar.slice(0, i + 1).join("/") };
    if (m.tur !== "eğitim") return bulunan;
    egitim ??= bulunan;
  }
  return egitim;
}

/** Motorun İÇERİĞİNİ OKUMADIĞI mühürlü dosya: adında ya da köke göreli yolunun
 *  bir klasör parçasında arşiv ya da sonra mührü taşır (MIM-3.4). */
export function okunmazMuhurlu(yol: string): boolean {
  const tur = dosyaMuhru(yol)?.tur;
  if (tur === "arşiv" || tur === "sonra") return true;
  const klasor = klasorMuhru(yol)?.tur;
  return klasor === "arşiv" || klasor === "sonra";
}

/**
 * Bir KLASÖR adının mühür biçimine uyup uymadığını ölçer. Klasör adında büyük harf
 * dosya adındaki gibi yasak değildir; bu yüzden yalnız mühüre benzeyen ad ölçülür:
 * `@` ile başlayan ya da `@ETİKET@` parçası taşıyan ad geçerli bir mühür değilse,
 * ya da geçerli mührü izleyen ad büyük harf taşıyorsa kusur döner.
 */
export function klasorAdiKusuru(ad: string): DosyaAdiKusuru | undefined {
  const m = DOSYA_MUHRU_BICIMI.exec(ad);
  if (m) {
    if (!sealKind(m[1])) return { kusur: "bilinmeyen-etiket", etiket: m[1] };
    return /\p{Lu}/u.test(ad.slice(m[0].length)) ? { kusur: "mühür-sonrası-büyük-harf", etiket: m[1] } : undefined;
  }
  return ad.startsWith("@") || /@\p{Lu}+@/u.test(ad) ? { kusur: "bozuk-biçim" } : undefined;
}

/** Dosya adının MIM-3.4 biçim kusuru. */
export type DosyaAdiKusuru =
  | { kusur: "büyük-harf" }
  | { kusur: "bilinmeyen-etiket"; etiket: string }
  | { kusur: "bozuk-biçim" }
  | { kusur: "mühür-sonrası-büyük-harf"; etiket: string };

/**
 * Bir `.sar` dosya adının mühür biçimine uyup uymadığını ölçer. Dosya adında
 * büyük harf yalnız mühüre ayrılmıştır: mühürsüz ad büyük harf taşıyamaz, mührü
 * izleyen ad küçük harfle sürer, biçimi `@X@_` olan fakat etiketi kümede
 * bulunmayan ad ile `@` ile başlayıp biçime uymayan ad sessiz geçmez.
 */
export function dosyaAdiKusuru(yol: string): DosyaAdiKusuru | undefined {
  const ad = yolunDosyaAdi(yol);
  const m = DOSYA_MUHRU_BICIMI.exec(ad);
  if (m) {
    if (!sealKind(m[1])) return { kusur: "bilinmeyen-etiket", etiket: m[1] };
    return /\p{Lu}/u.test(ad.slice(m[0].length)) ? { kusur: "mühür-sonrası-büyük-harf", etiket: m[1] } : undefined;
  }
  if (ad.startsWith("@")) return { kusur: "bozuk-biçim" };
  return /\p{Lu}/u.test(ad) ? { kusur: "büyük-harf" } : undefined;
}

/** Eğitim mührünün iki dildeki etiketi — ders dünyası deseni onu kümeden okur, elle yazmaz.
 *  The training label in both languages; the pattern reads it from the set. */
const EGITIM_ETIKETI = `(?:${[...DOSYA_MUHRU_KUMESI].filter(([, tur]) => tur === "eğitim")
  .flatMap(([label]) => [label, wordFor(label, "fileSeal", "en")]).join("|")})`;

/** Ders rafları: Türkçe ve İngilizce klasör adı. Kitaplık `ogreti/` ya da `learning/` adını taşır.
 *  Teaching shelves: Turkish and English folder name. The library is called `ogreti/` or `learning/`. */
const TEACHING_SHELVES: Readonly<Record<string, string>> = { arsiv: "archive", ornek: "example", fikstur: "fixture", sablon: "template" };
const teachingPath = (...shelves: string[]): string =>
  `(?:ogreti\\/(?:[^/]+\\/)*(?:${shelves.join("|")})|learning\\/(?:[^/]+\\/)*(?:${shelves.map((s) => TEACHING_SHELVES[s]).join("|")}))`;
const ALL_SHELVES = teachingPath(...Object.keys(TEACHING_SHELVES));

/** OGR-5 · DERS DÜNYASI — öğreti kitaplığının ALTINDAKİ ders rafları (arşiv ·
 *  örnek · fikstür · şablon), hangi derinlikte olurlarsa olsunlar. Gerekçe
 *  OGR-5'tir: öğretim malzemesi ürün karnesine, gündemine ve ürün kimliğine
 *  girmez. Demirleme `ogreti/` kitaplığınadır: kullanıcının kendi kökünün
 *  altında açtığı `sablon/`, `arsiv/` ya da `fikstur/` adlı bir kitaplık ürünün
 *  kendi öğreti rafı DEĞİLDİR ve bu desen ona dokunmaz. Adının başında eğitim
 *  mührü (`@EGITIM@_`) taşıyan dosya da, nerede yaşarsa yaşasın, ders dünyasıdır
 *  (MIM-3.4 · KPS-MHR-A01); etiket elle yazılmaz, mühür kümesinden okunur. */
export const DERS_DUNYASI = new RegExp(
  String.raw`(^|\/)${ALL_SHELVES}(\/|$)` +
  // KPS-MHR-A01 · MIM-3.4: eğitim mührü taşıyan dosya da ders dünyasıdır (OGR-5).
  // KPS-MHR-A02: aynı mührü taşıyan KLASÖRÜN bütün içeriği de ders dünyasıdır.
  `|(^|\/)@${EGITIM_ETIKETI}@_[^/]*(\\/|$)`,
);

/** BAĞIMLILIK VE DERLEME ÇIKTISI — yol parçası NEREDE geçerse geçsin taranmaz.
 *  Gerekçe ders dünyasınınkinden ayrıdır ve öğretimle ilgisi yoktur: bu gövdeler
 *  insan eliyle yazılmaz, bir paket yöneticisinin ya da derleyicinin ürünüdür,
 *  dolayısıyla kaynak sayılamaz ve hiçbir ağaçta drift ölçümüne girmez. */
export const URETILMIS_GOVDE = /(^|\/)(?:node_modules|dist|dist-sinama)(\/|$)/;

/** İNDEKS KAPSAMI DIŞI = ders dünyası ∪ üretilmiş gövde. Kimlik indeksinin ve
 *  eklenti beslemesinin kapsam kararı iki gerekçeyi birlikte sorar; OGR-5
 *  muafiyeti soran çağrı yerleri ise `DERS_DUNYASI` desenini tek başına okur.
 *  KPS-MHR-A02: eğitim mühürlü bir KLASÖRÜN içi de ders rafı gibi bu kapsamın
 *  dışındadır; içindeki Proje kök sayılmaz. Dal yalnız klasörü yakalar (adı
 *  eğik çizgi izler), dolayısıyla eğitim mühürlü dosyanın mevcut davranışı değişmez. */
export const INDEKS_DISI = new RegExp(
  String.raw`(^|\/)(?:${ALL_SHELVES}|node_modules|dist|dist-sinama)(\/|$)` +
  String.raw`|(^|\/)@` + EGITIM_ETIKETI + String.raw`@_[^/]*\/`,
);

/** AYRIŞTIRILMAYAN SENTETİK GÖVDE — yer tutucu taşıyan şablon, kapatılmış arşiv ve
 *  sınama fikstürü. İki demirli evi vardır ve ikisi de klasörün ADINDAN değil
 *  YERİNDEN tanınır: öğreti kitaplığının altındaki ders rafları (OGR-5) ile bir
 *  sınama rafının altındaki fikstür klasörü (sentetik sınama malzemesi —
 *  `METIN_ATIF_DOSYASI` süzgecinin `*.test.ts` gerekçesinin aynısı). Kullanıcının
 *  kendi kökünün altında açtığı aynı adlı bir kitaplık ÜRÜNDÜR ve taranır;
 *  kusurun kendisi buydu (KPS-IND-A01 · Founder hükmü 2026-09-10).
 *  Örnek rafı bilerek dışarıdadır: OGR-5 öğretim malzemesinin karneye girmemesini
 *  ister fakat DOĞRULANMASINI zorunlu kılar, dolayısıyla örnek korpusu
 *  ayrıştırılmaya devam eder ve tanılarını almaya devam eder. */
export const AYRISTIRILMAZ_SENTETIK = new RegExp(
  String.raw`(^|\/)(?:${teachingPath("arsiv", "fikstur", "sablon")}|sinama\/(?:[^/]+\/)*fikstur)(\/|$)`);

/** İndekslenen dosya uzantıları (YUZ-3.2 ④): .sar TAM (tanım+atıf), .md/.ts yalnız ATIF. */
export const INDEKS_DOSYASI = /\.(sar|md|ts)$/;

// ── KPN-A01 · Varlık/şablon sınır bilinci (Founder onayı 2026-07-19: sınır+etiket) ──
//   Problem: RAF-PLAN gibi standart kodlar şablonlarda ve iki varlıkta yinelenir;
//   indeks ayırt edemeyince gezinme yanlış kapıya gider, yinelenen işaret gerçek
//   drift ile ders kopyasını karıştırır. Çözüm iki bacak: ürün kaynaklı gezinme
//   sonuçlarından ders-dünyası kopyaları SÜZÜLÜR (kendi evreninde gezinme serbest),
//   gezin raporu her tanımı bölge/varlık ROZETİYLE etiketler (hiçbir bilgi gizlenmez).

/** Ders-dünyası bölge rozetleri — INDEKS_DISI ailesinin insan-okur yüzü. */
const BOLGE_ROZETLERI: Record<string, string> = {
  arsiv: "🗄️ arşiv", ornek: "🎓 örnek dünyası", fikstur: "🧪 fikstür", sablon: "📋 şablon",
};

/** En dıştaki ders rafı; rozet onun adını taşır. / The outermost teaching shelf; the badge carries its name. */
const TEACHING_BADGE = new RegExp(String.raw`(?:^|\/)(?:ogreti\/(?:[^/]+\/)*?(${Object.keys(TEACHING_SHELVES).join("|")})|learning\/(?:[^/]+\/)*?(${Object.values(TEACHING_SHELVES).join("|")}))(?:\/|$)`);

/** Dosyadan yukarı yürüyüp varlık girişini (MIM-3: *_anadizin.sar · *_main.sar · eski ana.sar) arar;
 *  bulunca varlık adını döndürür (sarmal_anadizin.sar → "sarmal"). Saf değil (disk okur)
 *  ama enjekte edilebilir — testler kendi çözücüsünü verir. */
export function varlikAdi(dosya: string): string | undefined {
  let d = dirname(resolve(dosya));
  for (let i = 0; i < 12; i++) {
    try {
      // Giriş seçimi ve ad çıkarımı tek çözücüdedir; mühürlü giriş canlı sayılmaz (MIM-3.4).
      const giris = canliGirisSec(readdirSync(d));
      if (giris) return girisVarlikAdi(join(d, giris));
    } catch { /* okunamayan dizin — yürümeye devam */ }
    const ust = dirname(d);
    if (ust === d) break;
    d = ust;
  }
  return undefined;
}

// ═══════════════════════════════════════════════════════════════════════════
// ORK-4 · ÇAPRAZ-PROJE AD ALANI (KPS-ADA-A01)
//
//   Kanon hükmü şudur: niteliksiz bir KOD yalnız bulunduğu Projenin içinde
//   çözülür; başka bir Projedeki hedefe kurulan her kenar `PRJ-A::KOD-X`
//   biçimindeki açık ad alanını taşır ve tesadüfî küresel kod eşleşmesi hiçbir
//   zaman geçerli bağ sayılmaz. Bu bölüm o hükmün motordaki karşılığıdır.
//
//   BORCUN DOĞUŞU ÖLÇÜLMÜŞTÜR. 26 Ağustos 2026 tarihli depo ayrılığından önce
//   dört gövde tek depoda yaşıyordu ve `mevsim: FAZ-2026-AGUSTOS` yazımı aynı
//   proje içinde bir atıftı. Ayrılıktan sonra aynı satırlar çapraz proje atıfı
//   hâline geldi, fakat kimlik çözümü proje sınırı tanımadığı için motor hiç ses
//   çıkarmadı: bugün `FAZ-2026-AGUSTOS` yalnız `sarmal/is/plan/faz/faz.sar`
//   dosyasında tanımlıdır, buna karşılık ona üç ayrı projeden beş Blok
//   bağlanmaktadır ve yalnız biri meşrudur. Çatı penceresinde kapalı ürünün
//   Blokları açık aracın Fazının altında görünüyordu; kusur buradaydı.
//
//   KAPSAM ÖNEKİ AYIRICIYLA BİTER. Bir Projenin kapsamı, Proje düğümünü taşıyan
//   dosyanın dizinidir ve önek klasör ayracıyla kapatılır. Ayırıcı kasıtlıdır:
//   çıplak `startsWith` kullanılsaydı ad benzerliği taşıyan kardeş bir kök
//   (`sarmal-arsiv/`) `sarmal/` tarafından kapsanmış sayılırdı. Aynı tuzağın
//   emsali denetçinin rejim kapsamı çözümüdür ve o çözüm bu bölümdeki
//   `kapsamOneki` işlevine bağlanmıştır; ikinci bir kapsama kuralı yazılmaz,
//   çünkü iki kural olsaydı biri sessizce bayatlar ve rejim ile kimlik aynı
//   dosya için farklı proje söylerdi.
// ═══════════════════════════════════════════════════════════════════════════

/** Ad alanı ayracı (ORK-4) — `PRJ-A::KOD-X` yazımının ortasındaki iki nokta. */
export const AD_ALANI_AYRACI = "::";

/** Bir kodun ad alanı ile yerel parçası; ayraç yoksa `adAlani` tanımsızdır. */
export interface AdAlanliKod {
  adAlani?: string;
  yerel: string;
}

/**
 * Bir kodu ad alanı ile yerel parçasına ayırır. Ayraç yoksa, kodun başındaysa
 * ya da sonundaysa kod niteliksiz sayılır ve olduğu gibi geri döner — yarım
 * yazılmış bir ad alanı sessizce meşru bir bağa dönüşemez.
 */
export function adAlaniAyir(kod: string): AdAlanliKod {
  const yer = kod.indexOf(AD_ALANI_AYRACI);
  if (yer <= 0) return { yerel: kod };
  const yerel = kod.slice(yer + AD_ALANI_AYRACI.length);
  if (!yerel || yerel.includes(AD_ALANI_AYRACI)) return { yerel: kod };
  return { adAlani: kod.slice(0, yer), yerel };
}

/**
 * Bir dosyanın kapsam öneki — dizini, ayırıcıyla biter. Ayırıcı kasıtlıdır: ad
 * benzerliği taşıyan kardeş kök (`sarmal-arsiv/`) `sarmal/` tarafından
 * kapsanmış sayılmaz. Kök dosyanın öneki boş dizedir ve her dosyayı kapsar.
 */
export function kapsamOneki(dosya: string): string {
  const egik = dosya.replace(/\\/g, "/");
  const son = egik.lastIndexOf("/");
  return son < 0 ? "" : egik.slice(0, son + 1);
}

/** Verilen kapsam öneki dosyayı kapsıyor mu? Boş önek (kök) her dosyayı kapsar. */
export function onekKapsar(onek: string, dosya: string): boolean {
  if (!onek) return true;
  return dosya.replace(/\\/g, "/").startsWith(onek);
}

/** Yüklü evrendeki bir Proje kökü: düğümün kodu ve kapsadığı önek. */
export interface ProjeKapsami {
  kod: string;
  onek: string;
  dosya: string;
}

/** Bir düğüm ağacında verilen adı taşıyan widget'ları dolaşır. */
function widgetGez(n: Dugum, ad: string, gor: (d: Dugum) => void): void {
  if (n.tur === "widget" && n.ad === ad) gor(n);
  for (const c of n.cocuklar) widgetGez(c, ad, gor);
  for (const p of [...n.parametreler, ...n.ozellikler]) {
    const dolas = (d: Deger): void => {
      if (d.dugum) widgetGez(d.dugum, ad, gor);
      d.ogeler?.forEach(dolas);
      d.ciftler?.forEach((c) => dolas(c.deger));
    };
    dolas(p.deger);
  }
}

/** Bir düğümün `kod` alanı (parametre ya da özellik olarak yazılmış olabilir). */
function dugumKodu(n: Dugum): string | undefined {
  const p = [...n.parametreler, ...n.ozellikler]
    .find((x) => x.ad === "kod" && (x.deger.tur === "kod" || x.deger.tur === "metin"));
  return p?.deger.metin;
}

/**
 * Yüklü programlardan Proje kapsamlarını çıkarır. Her Proje düğümü kendi
 * dosyasının DİZİNİYLE bir kapsam kurar; bu, anadizin yürüyüşünün saf ikizidir
 * ve disk okumadığı için denetimin her yüzeyinde aynı cevabı verir. Ders
 * dünyası (INDEKS_DISI) kök saymaz: ürün hükmü oraya inmez ve şablon içindeki
 * örnek Proje bildirimleri gerçek bir sınır doğurmaz.
 */
export function projeKapsamlari(programlar: ReadonlyMap<string, Program>): ProjeKapsami[] {
  const kapsamlar: ProjeKapsami[] = [];
  for (const [dosya, program] of programlar) {
    if (INDEKS_DISI.test(dosya)) continue;
    for (const b of program.bildirimler) {
      widgetGez(b, "Proje", (d) => {
        const kod = dugumKodu(d);
        if (kod) kapsamlar.push({ kod, onek: kapsamOneki(dosya), dosya });
      });
    }
  }
  return kapsamlar;
}

/**
 * Dosyayı kapsayan EN YAKIN Proje — iç içe çatı düzeninde en uzun önek, yani
 * alt proje kazanır. Hiçbir kapsam eşleşmiyorsa dosya köksüzdür; köksüz dosya
 * (çatı ilanı, ders dünyası) sınır çizmez ve herkese görünür kalır.
 */
export function sahipProjeKapsami(
  dosya: string,
  kapsamlar: readonly ProjeKapsami[],
): ProjeKapsami | undefined {
  let kazanan: ProjeKapsami | undefined;
  for (const k of kapsamlar) {
    if (!onekKapsar(k.onek, dosya)) continue;
    if (!kazanan || k.onek.length > kazanan.onek.length) kazanan = k;
  }
  return kazanan;
}

/**
 * Dosyanın klasörden okunan Proje kökü — YALNIZ bağ tekil ve kesinse (KPS-FAZ-A01).
 *
 * `sahipProjeKapsami` en uzun öneki kazandırır ve eşitlik hâlinde ilk gördüğünü
 * döndürür; bu, sınır çizmek ve görünürlük süzmek için yeterlidir, çünkü orada
 * yanlış tarafta kalmanın bedeli yalnız bir sonucun gizlenmesidir. Grafa bir
 * içerme kenarı YAZMAK ise başka bir iddiadır: "bu Faz şu Projenin zaman
 * dilimidir" cümlesi tahminle kurulursa panel yanlış aidiyeti gerçek gibi
 * gösterir. Bu yüzden burada eşit derinlikte iki AYRI Proje kodu bulunursa bağ
 * kurulmaz ve düğüm köksüz kalır; sessiz başarı taklidi yapılmaz.
 *
 * Aynı Proje kodunun aynı önekte iki kez ilan edilmesi belirsizlik DEĞİLDİR
 * (yinelenen ilan kendi nöbetinin işidir) ve bağı engellemez; ayrışma yalnız
 * KODLAR farklıysa vardır. Ders dünyası (INDEKS_DISI) hiç sorulmaz: şablon ile
 * örnek kendi evrenlerinde yaşar ve ürün Projesinin zaman eksenine binmez.
 */
export function kesinProjeKapsami(
  dosya: string,
  kapsamlar: readonly ProjeKapsami[],
): ProjeKapsami | undefined {
  if (INDEKS_DISI.test(dosya)) return undefined;
  let derinlik = -1;
  let kazanan: ProjeKapsami | undefined;
  let ayrisik = false;
  for (const k of kapsamlar) {
    if (!onekKapsar(k.onek, dosya)) continue;
    if (k.onek.length > derinlik) { derinlik = k.onek.length; kazanan = k; ayrisik = false; continue; }
    if (k.onek.length === derinlik && kazanan && k.kod !== kazanan.kod) ayrisik = true;
  }
  return ayrisik ? undefined : kazanan;
}

/**
 * Çatı ilanının duyurduğu TEK bir raf: hangi ÇalışmaAlanı, hangi öneki sarıyor
 * (KPS-CAT-A01 · MIM-1.1). `ProjeKapsami`nin bir kademe YUKARISIDIR ve aynı
 * disiplini taşır: kapsam yolun kendisinden değil, çatının kendi İLANINDAN
 * doğar. Bir klasörün çatının yanında durması onu çatının çocuğu yapmaz;
 * çocukluk yalnız ilan edilmiş bir Kitaplık ya da Raf satırından türer.
 */
export interface CatiKapsami {
  /** ÇalışmaAlanı düğümünün kodu (CAL-…). */
  kod: string;
  /** Rafın kapsadığı önek — çatı dosyasının dizini + ilan edilen yol. */
  onek: string;
  /** İlanın yaşadığı dosya. */
  dosya: string;
}

/**
 * ÇalışmaAlanı düğümünün DOĞRUDAN çocuğu olan Kitaplık/Raf yolları.
 *
 * Yalnız doğrudan çocuk okunur, çünkü çatı ilanındaki `yol` değeri kendi
 * ebeveynine görelidir: `Kitaplık( yol: "oz/" ) { Raf( yol: "siniflama/" ) }`
 * yazımında iç rafın yolu çatı köküne değil `oz/` klasörüne görelidir ve
 * düzleştirilirse çatı köküne "siniflama/" diye yanlış bir kapsam yazılır.
 * `catiKardesleri` iç içe yolları ebeveynleriyle birleştirerek okur
 * (BKM-OLG-A14); düzleştirilmiş bir yol orada kardeş kökü sessizce
 * kaybettiriyordu. Burada ise grafa KENAR yazılır ve yanlış bir kenar sessizce
 * düşmez, yanlış aidiyeti gerçek gibi gösterir.
 */
function catiRafYollari(ca: Dugum): string[] {
  const yollar: string[] = [];
  for (const c of ca.cocuklar) {
    if (c.tur !== "widget" || (c.ad !== "Kitaplık" && c.ad !== "Raf")) continue;
    const yol = [...c.parametreler, ...c.ozellikler]
      .find((x) => x.ad === "yol" && x.deger.tur === "metin")?.deger.metin;
    if (yol && !yollar.includes(yol)) yollar.push(yol);
  }
  return yollar;
}

/** Bir ilan yolunu ("birinci_proje/") çatı dosyasının dizinine göre öneke çevirir. */
function rafOneki(catiDosyasi: string, yol: string): string {
  const temiz = yol.replace(/\\/g, "/").replace(/^\.\//, "");
  const sonlu = temiz.endsWith("/") ? temiz : `${temiz}/`;
  return `${kapsamOneki(catiDosyasi)}${sonlu}`;
}

/**
 * Yüklü programlardan ÇATI kapsamlarını çıkarır: her ÇalışmaAlanı düğümü,
 * doğrudan ilan ettiği her Kitaplık/Raf için bir kapsam kurar. Bu, Proje
 * kapsamlarının saf ikizidir ve disk okumaz. Ders dünyası (INDEKS_DISI) kök
 * saymaz: şablon içindeki örnek bir çatı ilanı gerçek bir sınır doğurmaz ve
 * ürün ağacının aidiyetine karışmaz — aynı hüküm `projeKapsamlari` için de
 * geçerlidir, dolayısıyla iki kademe aynı evreni görür.
 */
export function catiKapsamlari(programlar: ReadonlyMap<string, Program>): CatiKapsami[] {
  const kapsamlar: CatiKapsami[] = [];
  for (const [dosya, program] of programlar) {
    if (INDEKS_DISI.test(dosya)) continue;
    for (const b of program.bildirimler) {
      widgetGez(b, "ÇalışmaAlanı", (ca) => {
        const kod = dugumKodu(ca);
        if (!kod) return;
        for (const yol of catiRafYollari(ca)) kapsamlar.push({ kod, onek: rafOneki(dosya, yol), dosya });
      });
    }
  }
  return kapsamlar;
}

/**
 * Dosyayı sarmalayan ÇATI — YALNIZ bağ tekil ve kesinse (KPS-CAT-A01).
 *
 * Disiplin `kesinProjeKapsami` ile birebir aynıdır ve gerekçesi de aynıdır:
 * grafa bir içerme kenarı yazmak "bu Proje şu çatının altında yaşıyor"
 * cümlesini kurmaktır; tahminle kurulursa panel yanlış aidiyeti gerçek gibi
 * gösterir. Aynı derinlikte iki AYRI ÇalışmaAlanı kodu bulunursa bağ kurulmaz
 * ve Proje kökü köksüz kalır; sessiz başarı taklidi yapılmaz. Aynı çatının
 * aynı öneki iki kez ilan etmesi belirsizlik DEĞİLDİR ve bağı engellemez.
 */
export function kesinCatiKapsami(
  dosya: string,
  kapsamlar: readonly CatiKapsami[],
): CatiKapsami | undefined {
  if (INDEKS_DISI.test(dosya)) return undefined;
  let derinlik = -1;
  let kazanan: CatiKapsami | undefined;
  let ayrisik = false;
  for (const k of kapsamlar) {
    if (!onekKapsar(k.onek, dosya)) continue;
    if (k.onek.length > derinlik) { derinlik = k.onek.length; kazanan = k; ayrisik = false; continue; }
    if (k.onek.length === derinlik && kazanan && k.kod !== kazanan.kod) ayrisik = true;
  }
  return ayrisik ? undefined : kazanan;
}

/**
 * Çatının bir rafı bu dosyayı GERÇEKTEN sarıyor mu — bağ kurulabilsin ya da
 * kurulamasın. `kesinCatiKapsami` belirsizlikte susar; bu yordam ise susmanın
 * sebebini ölçülebilir kılar: çatının altında yaşayıp çatıya bağlanamayan bir
 * Proje kökü, ancak "kapsanıyor ama çözülmüyor" ikilisiyle görünür olur.
 */
export function catiAltindaMi(dosya: string, kapsamlar: readonly CatiKapsami[]): boolean {
  if (INDEKS_DISI.test(dosya)) return false;
  return kapsamlar.some((k) => onekKapsar(k.onek, dosya));
}

// ── KPS-CAT-A02 · ÇATI BAĞININ GRAF DIŞI YÜZLERİ ────────────────────────────
//   Ölçüm (2026-09-28, gerçek çatı): KPS-CAT-A01'in kurduğu kapsama kenarı
//   grafta YERİNDEDİR — çatı kökünden çözülen grafta üç Proje kökünün üçünün de
//   kapsayanı çalışma alanı düğümüdür. Görünmeyen yer bağlam kartıdır: kart
//   (`dugumBaglami`) yalnız tanımın KENDİ DOSYASININ sözdizim ağacını okur ve
//   çatı bağı dosyalar arası bir kenardır; dolayısıyla kart bu bağı hiçbir
//   zaman gösteremezdi, çatı ilanının Raf ya da Kitaplık yazılması bunu
//   değiştirmez. Aşağıdaki iki yordam grafın çatı çevrimini (dag.ts ①b) kart ve
//   anahat yüzlerine taşır. İkinci bir klasör→çatı kuralı YAZILMAZ: bağ
//   `catiKapsamlari` + `kesinCatiKapsami` ikilisinden okunur, yani grafa kenar
//   yazan tek kaynaktan; iki yüz aynı olguya iki ayrı cevap veremez (YUZ-3.1).

/** Çatı ilanının bağladığı tek bir Proje kökü. */
export interface CatiProjeBagi {
  /** ÇalışmaAlanı kodu. */
  cati: string;
  /** ÇalışmaAlanının insan adı (varsa). */
  catiAd?: string;
  /** Bağlanan Proje kodu. */
  proje: string;
  /** Projenin insan adı (varsa). */
  projeAd?: string;
  /** Proje tanımının dosyası. */
  dosya: string;
  /** Bağı kuran Kitaplık/Raf ilanının öneki. */
  onek: string;
}

/** Bir programın ÜST KADEMESİZ Proje kökleri — graf çevriminin öznesiyle aynı küme:
 *  başka bir düğümün içine yazılmış Proje zaten sözdizimsel bir kapsayana sahiptir
 *  ve çevrim ona dokunmaz. */
export function ustKademesizProjeler(program: Program): Array<{ kod: string; ad?: string }> {
  const out: Array<{ kod: string; ad?: string }> = [];
  for (const b of program.bildirimler) {
    if (b.tur !== "widget" || b.ad !== "Proje") continue;
    const kod = dugumKodu(b);
    if (kod) out.push({ kod, ad: widgetAlani(b, "ad") });
  }
  return out;
}

function widgetAlani(n: Dugum, ad: string): string | undefined {
  return [...n.parametreler, ...n.ozellikler].find((x) => x.ad === ad && x.deger.tur === "metin")?.deger.metin;
}

/**
 * Çatı ilanlarının bağladığı Proje kökleri (KPS-CAT-A02 · MIM-1.1). Girdi çatı
 * ilanlarını taşıyan programlar ile üst kademesiz Proje tanımlarıdır; çıktı,
 * grafın çatı çevriminin aynı girdiyle kuracağı kenarların listesidir. Bağ
 * tekil ve kesin değilse (aynı derinlikte iki ayrı çatı kodu) listeye girmez,
 * tıpkı grafta kenar yazılmadığı gibi.
 */
export function catiProjeBaglari(
  catiProgramlari: ReadonlyMap<string, Program>,
  projeler: ReadonlyArray<{ kod: string; ad?: string; dosya: string }>,
): CatiProjeBagi[] {
  const kapsamlar = catiKapsamlari(catiProgramlari);
  if (!kapsamlar.length) return [];
  const catiAdlari = new Map<string, string | undefined>();
  for (const program of catiProgramlari.values()) {
    for (const b of program.bildirimler) {
      widgetGez(b, "ÇalışmaAlanı", (ca) => {
        const kod = dugumKodu(ca);
        if (kod && !catiAdlari.has(kod)) catiAdlari.set(kod, widgetAlani(ca, "ad"));
      });
    }
  }
  const out: CatiProjeBagi[] = [];
  for (const p of projeler) {
    const k = kesinCatiKapsami(p.dosya, kapsamlar);
    if (!k) continue;
    out.push({ cati: k.kod, catiAd: catiAdlari.get(k.kod), proje: p.kod, projeAd: p.ad, dosya: p.dosya, onek: k.onek });
  }
  return out.sort((a, b) => a.proje.localeCompare(b.proje, "tr"));
}

/**
 * Kimlik indeksinden çatı bağları — gezin kartının girdisi. Çatı ilanları ile
 * Proje tanımları indeksin kendi tanım listesinden seçilir ve yalnız o
 * dosyalar ayrıştırılır; graf kurulmaz. Ders dünyası indekse zaten girmez.
 */
export function indekstenCatiBaglari(
  indeks: KimlikIndeksi,
  dosyaOku: (dosya: string) => string | undefined,
): CatiProjeBagi[] {
  // Evren grafın evreniyle aynıdır: yükleyicinin ayrıştırmadığı sentetik gövde
  // (sınama fikstürü · şablon · arşiv) indekste bulunsa bile bağ doğurmaz.
  const tumu = indeks.tumTanimlar().filter((t) => !AYRISTIRILMAZ_SENTETIK.test(t.dosya.replace(/\\/g, "/")));
  const catiDosyalari = [...new Set(tumu.filter((t) => t.tip === "ÇalışmaAlanı").map((t) => t.dosya))];
  if (!catiDosyalari.length) return [];
  const ayristirilmis = new Map<string, Program | undefined>();
  const programAl = (dosya: string): Program | undefined => {
    if (ayristirilmis.has(dosya)) return ayristirilmis.get(dosya);
    let p: Program | undefined;
    const metin = dosyaOku(dosya);
    if (metin !== undefined) { try { p = ayristir(belirtecle(metin)); } catch { p = undefined; } }
    ayristirilmis.set(dosya, p);
    return p;
  };
  const catiProgramlari = new Map<string, Program>();
  for (const d of catiDosyalari) { const p = programAl(d); if (p) catiProgramlari.set(d, p); }
  const projeler: Array<{ kod: string; ad?: string; dosya: string }> = [];
  for (const d of new Set(tumu.filter((t) => t.tip === "Proje").map((t) => t.dosya))) {
    const p = programAl(d);
    if (p) for (const pr of ustKademesizProjeler(p)) projeler.push({ ...pr, dosya: d });
  }
  return catiProjeBaglari(catiProgramlari, projeler);
}

/**
 * Çatı ilanı DOSYASININ kendi Kitaplık/Raf satırlarına bağlanan Proje kökleri —
 * eklenti anahattının girdisi (KPS-CAT-A02). Anahat yalnız açık belgeyi görür;
 * bu yordam ilanın doğrudan çocuğu olan her Kitaplık/Rafın klasöründeki giriş
 * dosyasını okur ve oradaki üst kademesiz Proje kökünü, grafın kullandığı aynı
 * `kesinCatiKapsami` hükmünden geçirerek döndürür. Sonuç ilan satırının koduna
 * göre gruplanır. Diske erişilemezse boş döner; anahat bu yüzden düşmez.
 */
export function catiIlaniProjeleri(catiDosyasi: string, program: Program): Map<string, CatiProjeBagi[]> {
  const sonuc = new Map<string, CatiProjeBagi[]>();
  const catiProgramlari = new Map([[catiDosyasi.replace(/\\/g, "/"), program]]);
  const catiDizini = dirname(catiDosyasi);
  for (const b of program.bildirimler) {
    widgetGez(b, "ÇalışmaAlanı", (ca) => {
      for (const c of ca.cocuklar) {
        if (c.tur !== "widget" || (c.ad !== "Kitaplık" && c.ad !== "Raf")) continue;
        const rafKod = dugumKodu(c);
        const yol = widgetAlani(c, "yol");
        if (!rafKod || !yol) continue;
        // KPS-MHR-A02 · MIM-3.4: mühürlü klasördeki Proje kökü canlı bağ kurmaz (bkz. catiKardesleri).
        if (okunmazMuhurlu(`${yol.replaceAll("\\", "/").replace(/\/+$/, "")}/_`)) continue;
        const rafDizini = resolve(catiDizini, yol);
        let girisler: string[];
        try { girisler = readdirSync(rafDizini); } catch { continue; }
        const projeler: Array<{ kod: string; ad?: string; dosya: string }> = [];
        for (const g of girisler) {
          if (girisSinifi(g) === undefined) continue;   // tek çözücü: mühürlü giriş canlı değildir (MIM-3.4)
          const dosya = join(rafDizini, g);
          try {
            const p = ayristir(belirtecle(readFileSync(dosya, "utf8")));
            for (const pr of ustKademesizProjeler(p)) projeler.push({ ...pr, dosya: dosya.replace(/\\/g, "/") });
          } catch { /* kırık giriş anahattı düşürmez */ }
        }
        const baglar = catiProjeBaglari(catiProgramlari, projeler);
        if (baglar.length) sonuc.set(rafKod, baglar);
      }
    });
  }
  return sonuc;
}

/** Çatı ilanında raf olarak duyurulmuş bir kardeş proje kökü. */
export interface KardesProje {
  /** Kardeş kökün kendi anadizininde ilan ettiği Proje kodu (PRJ-…). */
  kod: string;
  /** Kökün mutlak dizini. */
  kok: string;
}

/** Bir programda ÇalışmaAlanı altında ilan edilmiş raf yollarını toplar. */
function calismaAlaniRaflari(program: Program): string[] {
  const yollar: string[] = [];
  for (const b of program.bildirimler) {
    widgetGez(b, "ÇalışmaAlanı", (ca) => {
      // KİTAPLIK KADEMESİ (Founder hükmü 2026-09-09 · ölçüm 2026-09-10): çatı
      // artık kardeş projeleri `Kitaplık` olarak duyurur, çünkü dallanan her
      // klasör bir Kitaplıktır ve kökün altına çıplak Raf yazılmaz. Bu okuyucu
      // yalnız `Raf` düğümlerini tarıyordu ve hükümden SONRA doğan her çalışma
      // alanına yapısal olarak kör kalıyordu: kardeş kök bulunamadığı için doğru
      // yazılmış bir çapraz atıf "ad alanı görünmüyor" hükmü alıyordu. İki tip de
      // okunur; `Raf` hükümden önce doğmuş çatılar için geriye dönük uyumdur.
      // İÇ İÇE KİTAPLIK (BKM-OLG-A14): `yol` kendi ebeveynine görelidir; iç
      // düğümün yolu üst Kitaplığın yoluyla birleştirilir (bkz. catiRafYollari).
      const gez = (ebeveyn: Dugum, onek: string): void => {
        for (const c of ebeveyn.cocuklar) {
          if (c.tur !== "widget") continue;
          const yol = c.ad === "Kitaplık" || c.ad === "Raf" ? widgetAlani(c, "yol") : undefined;
          const tam = yol ? (isAbsolute(yol) ? yol : join(onek, yol)) : onek;
          if (yol && !yollar.includes(tam)) yollar.push(tam);
          gez(c, tam);
        }
      };
      gez(ca, "");
    });
  }
  return yollar;
}

/** Bir dizindeki canlı giriş dosyalarını (girisSinifi) ayrıştırıp döndürür (okunamayan atlanır). */
function anadizinProgramlari(dizin: string): Program[] {
  let girisler: string[];
  try { girisler = readdirSync(dizin); } catch { return []; }
  const out: Program[] = [];
  for (const g of girisler) {
    if (girisSinifi(g) === undefined) continue;   // tek çözücü: mühürlü giriş canlı değildir (MIM-3.4)
    try { out.push(ayristir(belirtecle(readFileSync(join(dizin, g), "utf8")))); }
    catch { /* kırık anadizin çatı çözümünü düşürmez */ }
  }
  return out;
}

/**
 * Çatı ilanında duyurulmuş kardeş proje köklerini çözer. Başlangıç dizininden
 * yukarı yürünür ve ÇalışmaAlanı ile raf ilanı TAŞIYAN ilk anadizin çatı
 * sayılır; projenin kendi anadizini (Proje taşır, raf ilanıyla ÇalışmaAlanı
 * taşımaz) yürüyüşü durdurmaz. Her rafın kökündeki anadizinden o projenin kodu
 * okunur. İlansız klasör kardeş SAYILMAZ: çözüm yalnız çatının duyurduğu
 * kökleri tanır ve diskteki tesadüfî bir komşu klasör ad alanı doğuramaz.
 */
export function catiKardesleri(baslangicDizin: string): KardesProje[] {
  let d = resolve(baslangicDizin);
  for (let i = 0; i < 12; i++) {
    for (const program of anadizinProgramlari(d)) {
      const raflar = calismaAlaniRaflari(program);
      if (!raflar.length) continue;
      const kardesler: KardesProje[] = [];
      for (const yol of raflar) {
        // KPS-MHR-A02 · MIM-3.4: arşiv ya da sonra mühürlü bir klasörün içindeki
        // Proje kökü kardeş sayılmaz ve ad alanı çözümüne girmez. Raf yolu çatıya
        // görelidir; son parça da klasördür, bu yüzden yol bir dosya adıyla uzatılır.
        if (okunmazMuhurlu(`${yol.replaceAll("\\", "/").replace(/\/+$/, "")}/_`)) continue;
        const kok = resolve(d, yol);
        for (const p of anadizinProgramlari(kok)) {
          for (const b of p.bildirimler) {
            widgetGez(b, "Proje", (pr) => {
              const kod = dugumKodu(pr);
              if (kod && !kardesler.some((k) => k.kod === kod)) kardesler.push({ kod, kok });
            });
          }
        }
      }
      if (kardesler.length) return kardesler;
    }
    const ust = dirname(d);
    if (ust === d) break;
    d = ust;
  }
  return [];
}

/** Bir kardeş kökteki TANIMLI kodların kümesi — ad alanlı hedefin sınandığı evren. */
export function projeninKodlari(kok: string): ReadonlySet<string> {
  const kume = new Set<string>();
  for (const t of dizindenIndeks(kok).tumTanimlar()) kume.add(t.kod);
  return kume;
}

/** ORK-4 çözümünün dışa açık yüzü — bir kenar hedefi gerçekten bağlanıyor mu? */
export interface AdAlaniKapsami {
  /** Hedef, bu kaynak dosyadan ORK-4 hükmüne göre çözülüyor mu? */
  cozulur(hedef: string, kaynakDosya: string): boolean;
  /** Ad alanının kardeş kökü — yüzeyler tanıma gitmek için buradan okur. */
  kardesKok(adAlani: string): string | undefined;
  /**
   * Ad alanı bu kökten ÖLÇÜLEBİLİYOR mu? Yüklü evrende bir Proje kapsamıysa ya
   * da çatının duyurduğu bir kardeş kökse evet. Hayır demek hedefin kırık olduğu
   * anlamına gelmez: hedef ölçülemez ve denetim bunu susarak değil adıyla söyler
   * (KPS-ADA-A01 · altıncı görev — muafiyet dürüstçe bildirilir).
   */
  adAlaniBilinir(adAlani: string): boolean;
}

/** `adAlaniKapsamiKur` seçenekleri; disk bağımlılıkları sınama için enjekte edilir. */
export interface AdAlaniSecenegi {
  /** Yüklü evrendeki Proje kapsamları. */
  kapsamlar: readonly ProjeKapsami[];
  /** Bir kodun yüklü evrendeki TÜM tanım dosyaları. */
  tanimDosyalari: (kod: string) => readonly string[];
  /** Kardeş kökleri çözmek için başlangıç dizini (verilmezse çatı okunmaz). */
  kokDizin?: string;
  /** Kardeş kök listesi — verilirse çatı diskten okunmaz (sınama yüzü). */
  kardesler?: readonly KardesProje[];
  /** Bir kardeş kökün kod kümesi — verilirse disk taranmaz (sınama yüzü). */
  kardesKodlari?: (kok: string) => ReadonlySet<string>;
}

/**
 * ORK-4 çözücüsünü kurar. Çatı okuması ile kardeş kök taraması TEMBELDİR: ad
 * alanlı bir koda gerçekten rastlanmadıkça hiçbir disk erişimi yapılmaz,
 * dolayısıyla ad alanı kullanmayan bir projenin denetimi hiçbir bedel ödemez.
 * Bir kez okunan kardeş kök çözücünün ömrü boyunca bellekte kalır.
 */
export function adAlaniKapsamiKur(secenek: AdAlaniSecenegi): AdAlaniKapsami {
  const { kapsamlar, tanimDosyalari, kokDizin } = secenek;
  let kardesler: readonly KardesProje[] | undefined = secenek.kardesler;
  const kodOnbellegi = new Map<string, ReadonlySet<string>>();

  const kardesListesi = (): readonly KardesProje[] => {
    if (kardesler === undefined) kardesler = kokDizin ? catiKardesleri(kokDizin) : [];
    return kardesler;
  };
  const kardesKok = (adAlani: string): string | undefined =>
    kardesListesi().find((k) => k.kod === adAlani)?.kok;
  const kardesKodKumesi = (kok: string): ReadonlySet<string> => {
    let kume = kodOnbellegi.get(kok);
    if (!kume) {
      kume = secenek.kardesKodlari ? secenek.kardesKodlari(kok) : projeninKodlari(kok);
      kodOnbellegi.set(kok, kume);
    }
    return kume;
  };

  const cozulur = (hedef: string, kaynakDosya: string): boolean => {
    const { adAlani, yerel } = adAlaniAyir(hedef);
    if (adAlani !== undefined) {
      // ① Ad alanı yüklü evrende bir Proje kapsamına karşılık geliyorsa hedef
      //    YALNIZ o kapsamın altında aranır — küresel eşleşme burada da bağ değildir.
      const kapsam = kapsamlar.filter((k) => k.kod === adAlani);
      if (kapsam.length) {
        return tanimDosyalari(yerel).some((d) => kapsam.some((k) => onekKapsar(k.onek, d)));
      }
      // ② Ad alanı yüklü değilse çatının duyurduğu kardeş kökten okunur.
      const kok = kardesKok(adAlani);
      return kok !== undefined && kardesKodKumesi(kok).has(yerel);
    }
    // Niteliksiz kod: yalnız kaynağın kendi projesinde çözülür.
    const dosyalar = tanimDosyalari(yerel);
    if (!dosyalar.length) return false;
    const sahip = sahipProjeKapsami(kaynakDosya, kapsamlar);
    if (!sahip) return true;   // köksüz kaynak — sınır çizilmez (gezinmeSuzgeci deseni)
    return dosyalar.some((d) => {
      if (DERS_DUNYASI.test(d)) return true;                   // ders dünyası herkese açıktır (OGR-5)
      const tanimSahibi = sahipProjeKapsami(d, kapsamlar);
      return !tanimSahibi || tanimSahibi.kod === sahip.kod;     // köksüz tanım herkese görünür
    });
  };

  const adAlaniBilinir = (adAlani: string): boolean =>
    kapsamlar.some((k) => k.kod === adAlani) || kardesKok(adAlani) !== undefined;

  return { cozulur, kardesKok, adAlaniBilinir };
}

// ── Ad alanlı gezinme: kardeş kökteki tanıma gitmek (KPS-ADA-A01 · dördüncü madde) ──
//   Tanıma gitme, atıf bulma ve atıf dekoru yüzeylerinin ortak çekirdeği. Yüzeyler
//   ad alanını kendileri çözmez: hepsi buradan okur, dolayısıyla F12'nin gittiği yer
//   ile dekorun bağladığı yer bir daha ayrışamaz (YUZ-1.2 · üç yüz tek çekirdek).

/** Kardeş kök indeksleri — bir kök oturum boyunca bir kez taranır. */
const kardesIndeksOnbellegi = new Map<string, KimlikIndeksi>();

/** Kardeş kök önbelleğini boşaltır; kardeş depo değiştiğinde ve sınamada çağrılır. */
export function kardesOnbelleginiTemizle(): void {
  kardesIndeksOnbellegi.clear();
}

/** Bir kardeş kökün kimlik indeksi — ilk çağrıda taranır, sonra bellekten döner. */
export function kardesIndeksi(kok: string): KimlikIndeksi {
  let indeks = kardesIndeksOnbellegi.get(kok);
  if (!indeks) {
    indeks = dizindenIndeks(kok);
    kardesIndeksOnbellegi.set(kok, indeks);
  }
  return indeks;
}

/**
 * Ad alanlı bir kodun KARDEŞ kökteki tanım konumları. Kaynak dosyanın
 * dizininden çatıya yürünür, ad alanının duyurduğu kök bulunur ve kodun yerel
 * parçası orada aranır. Kod niteliksizse ya da ad alanı çatıda ilan edilmemişse
 * boş liste döner; ilansız klasör kardeş sayılmaz ve gezinme oraya atlamaz.
 *
 * Bu geçiş MIM-1.1 varlık sınırını OKUR-YALNIZ aşar ve bir bağımlılık kurmaz:
 * ad alanlı yazım zaten "başka projeye bakıyorum" beyanının kendisidir.
 */
export function adAlanliTanimlar(kod: string, kaynakDosya: string): Tanim[] {
  const { adAlani, yerel } = adAlaniAyir(kod);
  if (adAlani === undefined) return [];
  const kok = catiKardesleri(dirname(resolve(kaynakDosya))).find((k) => k.kod === adAlani)?.kok;
  if (!kok) return [];
  return kardesIndeksi(kok).tanimlar(yerel);
}

/** KPN-A01: bir dosyanın bölge/varlık rozeti — ders dünyası regex'ten, varlık adı
 *  anadizin yürüyüşünden. Gezin raporu tanımları bununla etiketler. */
export function bolgeEtiketi(dosya: string, varlikAdiBul: (yol: string) => string | undefined = varlikAdi): string {
  // KPS-IND-A01: rozet de kendi evine demirlidir — kullanıcının kökü altındaki
  // `sablon/` bir ders rafı değildir ve varlık adıyla etiketlenir (YUZ-3.1).
  const m = TEACHING_BADGE.exec(dosya);
  const shelf = m?.[1] ?? Object.keys(TEACHING_SHELVES).find((s) => TEACHING_SHELVES[s] === m?.[2]);
  if (shelf) return BOLGE_ROZETLERI[shelf];
  const ad = varlikAdiBul(dosya);
  return ad ? `🧭 ${ad}` : "🧭 köksüz";
}

/** KPN-A01: gezinme sonuç süzgeci — üç yüzün (F12/⇧F12/F2) ortak sınır bilinci.
 *  ① Ürün kaynaklı gezinmede ders-dünyası (DERS_DUNYASI) kopyaları sonuç listesine
 *    girmez; kaynak dosyanın KENDİSİ her zaman görünür (belge-içi gezinme yaşar).
 *  ② Kaynak ders dünyasındaysa süzme uygulanmaz — şablon/örnek kendi evreninde
 *    serbest gezinir (vscode-test dersi: ornek/ içinde F12 ölmemeli).
 *  ③ MIM-1.1 varlık sınırı korunur: kaynak bir varlık köküne bağlıysa sonuçlar o
 *    varlık + köksüz dosyalarla sınırlanır (çapraz-varlık zaten denetçi yasağı). */
export function gezinmeSuzgeci(
  kaynakYolu: string | undefined,
  varlikKoku: (yol: string) => string | undefined,
): DosyaSuzgeci {
  const kaynakDersDunyasi = kaynakYolu !== undefined && DERS_DUNYASI.test(kaynakYolu);
  const kok = kaynakYolu ? varlikKoku(kaynakYolu) : undefined;
  return (dosya) => {
    if (dosya === kaynakYolu) return true;
    if (!kaynakDersDunyasi && DERS_DUNYASI.test(dosya)) return false;
    if (!kok) return true;                            // köksüz kaynak: varlık sınırı çizilmez
    const k = varlikKoku(dosya);
    return !k || k === kok;                           // köksüz dosya hep görünür (MIM-1.1 deseni)
  };
}

/** Çalışma-alanı geneli kimlik indeksi — dosya başına yerel kayıt, sorguda birleşim. */
export class KimlikIndeksi {
  private dosyalar = new Map<string, DosyaKaydi>();

  /** ARTIMLI: yalnız bu dosyanın kaydı yenilenir (kabul: dosya-yerel güncelleme).
   *  Katman uzantıdan seçilir: .sar TAM, diğerleri yalnız metin-atıf (YUZ-3.2 ④). */
  dosyaGuncelle(dosya: string, metin: string): void {
    this.dosyalar.set(dosya, dosyayiTara(metin, dosya.endsWith(".sar")));
  }

  dosyaSil(dosya: string): void {
    this.dosyalar.delete(dosya);
  }

  /** Dosya indekste mi? — gezinme tazelemesi 'ilk kez mi görüyorum' kararında kullanır. */
  dosyaVar(dosya: string): boolean {
    return this.dosyalar.has(dosya);
  }

  dosyaSayisi(): number {
    return this.dosyalar.size;
  }

  /** Bir dosyanın dili; bilinmiyorsa bütün dosyaların çoğunluğu. / Language of a file, else the majority of all files. */
  language(dosya?: string): Lang {
    const record = dosya === undefined ? undefined : this.dosyalar.get(dosya), own = record && RECORD_LANGUAGE.get(record);
    if (own) return own;
    let en = 0, tr = 0;
    for (const r of this.dosyalar.values()) { const l = RECORD_LANGUAGE.get(r); if (l === "en") en++; else if (l === "tr") tr++; }
    return en > tr ? "en" : "tr";
  }

  /** Bir kod'un tanım(lar)ı — yinelenen tanım ayrı drift türü, liste döner. */
  tanimlar(kod: string, suzgec?: DosyaSuzgeci): Tanim[] {
    const sonuc: Tanim[] = [];
    for (const [dosya, kayit] of this.dosyalar) {
      if (suzgec && !suzgec(dosya)) continue;
      for (const t of kayit.tanimlar) if (t.kod === kod) sonuc.push({ ...t, dosya });
    }
    return sonuc;
  }

  /** Bir kod'un tüm atıfları — tanım SATIRINDAKİ kendisi hariç. */
  atiflar(kod: string, suzgec?: DosyaSuzgeci): Atif[] {
    const sonuc: Atif[] = [];
    for (const [dosya, kayit] of this.dosyalar) {
      if (suzgec && !suzgec(dosya)) continue;
      const tanimSatirlari = new Set(
        kayit.tanimlar.filter((t) => t.kod === kod).map((t) => t.satir));
      for (const a of kayit.adaylar) {
        if (a.metin !== kod || tanimSatirlari.has(a.satir)) continue;
        sonuc.push({ kod, dosya, satir: a.satir, sutun: a.sutun });
      }
    }
    return sonuc;
  }

  /** hatırlatıcı-rayı turu (DOC-4): bir kod'un GİDEN kenarları — tanım gövdesinde beyan ettiği
   *  hedefler (bağımlı/besler/hatırlat/üretir). İleri-bağlama düğümü (Hatırlatıcı)
   *  gelen atıfı olmasa da GİDEN'i vardır → sahte "ölü kod" değildir. */
  giden(kod: string, suzgec?: DosyaSuzgeci): (GidenKenar & { dosya: string })[] {
    const sonuc: (GidenKenar & { dosya: string })[] = [];
    for (const [dosya, kayit] of this.dosyalar) {
      if (suzgec && !suzgec(dosya)) continue;
      for (const g of kayit.giden) if (g.kaynak === kod) sonuc.push({ ...g, dosya });
    }
    return sonuc;
  }

  /** Tüm tanımlar — Ctrl+T sembol araması (A03) buradan beslenecek. */
  tumTanimlar(suzgec?: DosyaSuzgeci): Tanim[] {
    const sonuc: Tanim[] = [];
    for (const [dosya, kayit] of this.dosyalar) {
      if (suzgec && !suzgec(dosya)) continue;
      for (const t of kayit.tanimlar) sonuc.push({ ...t, dosya });
    }
    return sonuc;
  }

  /** TÜM atıf adayları (kod süzgeci YOK) — `atiflar(kod)` verilen koda göre süzer,
   *  yani "hangi adaylar KARŞILIKSIZ?" sorusunu SORAMAZ (kanıt-ekseni turu · B9). Denetim yüzü
   *  (denetci.metinAtifTanilari) evreni buradan görür; tanım SATIRINDAKİ kendisi
   *  atıf sayılmaz — `atiflar` ile aynı kural. */
  tumAdaylar(suzgec?: DosyaSuzgeci): Atif[] {
    const sonuc: Atif[] = [];
    for (const [dosya, kayit] of this.dosyalar) {
      if (suzgec && !suzgec(dosya)) continue;
      const tanimSatirlari = new Map<string, Set<number>>();
      for (const t of kayit.tanimlar) {
        if (!tanimSatirlari.has(t.kod)) tanimSatirlari.set(t.kod, new Set());
        tanimSatirlari.get(t.kod)!.add(t.satir);
      }
      for (const a of kayit.adaylar) {
        if (tanimSatirlari.get(a.metin)?.has(a.satir)) continue;
        sonuc.push({ kod: a.metin, dosya, satir: a.satir, sutun: a.sutun });
      }
    }
    return sonuc;
  }
}

/** Eklenti-geneli tek örnek — gezinme sağlayıcıları ve izleyici beslemesi paylaşır. */
export const kimlikIndeksi = new KimlikIndeksi();

// ── MCP/CLI yüzü: dizinden indeks + Türkçe rapor ────────────────────────────

/** Bir dizindeki tüm indekslenebilir dosyaları (.sar tam · .md/.ts atıf — YUZ-3.2 ④;
 *  INDEKS_DISI hariç) indeksler — MCP `gezin` + CLI `sarmal gezin` bunun üstünde.
 *  Okunamayan dosya sessiz atlanır. */
export function dizindenIndeks(dizin: string): KimlikIndeksi {
  const indeks = new KimlikIndeksi();
  const gez = (d: string): void => {
    let girdiler;
    try { girdiler = readdirSync(d, { withFileTypes: true }); }
    catch { return; }
    for (const g of girdiler) {
      if (g.name.startsWith(".")) continue;   // .git/.sarmal gibi gizli dizinler
      const yol = join(d, g.name);
      if (g.isDirectory()) {
        // KPS-IND-A01: sınama TAM YOLA yapılır, klasör adına değil — ders dışlaması
        // öğreti kitaplığına demirlendiği için ad tek başına hüküm veremez.
        // KPS-MHR-A02 · MIM-3.4: mühürlü klasörün içi kod dizinine girmez — arşiv ile
        // sonra okunmaz, eğitim ise mühürlü dosya gibi indeks kapsamının dışındadır.
        if (!INDEKS_DISI.test(yol.replaceAll("\\", "/") + "/") && !dosyaMuhru(g.name)) gez(yol);
      } else if (INDEKS_DOSYASI.test(g.name) && !dosyaMuhru(g.name)) {
        // KPS-MHR-A01 · MIM-3.4: mühürlü dosya kod dizinine girmez — arşiv ile sonra
        // okunmaz, eğitim ise ders rafı gibi indeks kapsamının dışındadır.
        try { indeks.dosyaGuncelle(yol, readFileSync(yol, "utf8")); }
        catch { /* okunamayan dosya atlanır */ }
      }
    }
  };
  gez(dizin);
  return indeks;
}

/** `gezin` sonucunu ajanın/insanın okuyacağı Türkçe metne çevirir (MCP+CLI ortak). */
// ── NTK-A06 · BAĞLAM KARTI: bir kodun çevresi tek çağrıda ───────────────────
//   Founder isteği: ajan, bug → Adım → Blok → bağımlılık zincirini grep/cat
//   çalıştırmadan, tıklaya tıklaya gezmeli ve bağlamı TEK SEFERDE almalıdır.
//   gezin tanım+atıf+kenar veriyordu; kart, üst zinciri, kardeşleri ve koni
//   özetini ekler. Tasarım kararı: ayrı araç değil gezin'in zenginleşmesi —
//   ajanın tek alışkanlığı (YUZ-3.2: önce gezin) tek araçla beslenmelidir.

/** Kartta bir düğümün kimliği — tip + kod + insan adı. */
export interface BaglamDugumu { tip: string; kod?: string; ad?: string }

/** Bir kodun yapısal çevresi: üst zincir · kardeşler · çocuklar · koni özeti. */
export interface Baglam {
  dugum: BaglamDugumu;
  /**
   * Düğümün sözdizimi türü (HST-YUZ-A06). Adlı bir tanımda (`Kural ad(` ·
   * `Tip Ad(`) `dugum.tip` tanımın ADINI taşır; düğümün tipini gösteren bir
   * yüzey bu alana bakar.
   */
  tur: DugumTuru;
  zincir: BaglamDugumu[];
  kardesler: BaglamDugumu[];
  cocuklar: BaglamDugumu[];
  alanlar: [string, string][];
}

/** Founder geribildirim kanalları (STR-4 · EKL-F10-A01): eklentinin tamamlanan
 *  Adıma parametre olarak yazdığı dört kanal. Adlar eklentideki tanımla aynıdır ve
 *  motor onları çevirmez; kart ve ŞEF bu listeden okur (EKL-F10-A12). */
export const GERIBILDIRIM_KANALLARI: readonly string[] = ["teşekkür", "takdir", "onur", "öneri"];

/** Kartta gösterilen koni alanları — Adım'ın anlamını taşıyan çekirdek. Dört
 *  geribildirim kanalı da karttadır: Founder'ın bir Adıma yazdığı takdir ajanın
 *  ilk baktığı yerde görünmezse geribildirim döngüsü kâğıtta kalır (EKL-F10-A12). */
const KART_ALANLARI = ["durum", "ne", "bağımlı", "üretir", "kullanır", "referans", "kabul", ...GERIBILDIRIM_KANALLARI];

function baglamOzeti(n: Dugum): BaglamDugumu {
  const al = (ad: string): string | undefined =>
    [...n.parametreler, ...n.ozellikler].find((p) => p.ad === ad && p.deger.metin)?.deger.metin;
  return { tip: dugumTipi(n), kod: al("kod"), ad: al("ad") };
}

function koniOzeti(n: Dugum): [string, string][] {
  const sonuc: [string, string][] = [];
  for (const ad of KART_ALANLARI) {
    const p = [...n.parametreler, ...n.ozellikler].find((x) => x.ad === ad);
    if (!p) continue;
    const d = p.deger;
    let deger: string | undefined;
    if (d.tur === "liste") {
      const kodlar = (d.ogeler ?? []).map((o) => o.metin).filter(Boolean);
      deger = ad === "kabul"
        ? `${(d.ogeler ?? []).length} ölçüt`
        : kodlar.length ? kodlar.join(" · ") : `${(d.ogeler ?? []).length} öge`;
    } else if (d.metin) {
      deger = d.metin.length > 140 ? d.metin.slice(0, 140) + "…" : d.metin;
    }
    if (deger) sonuc.push([ad, deger]);
  }
  return sonuc;
}

/** Kart için güvenli dosya okuyucu — okunamayan dosyada kart sessizce düşer, rapor yaşar. */
export function dosyaOkuGuvenli(dosya: string): string | undefined {
  try { return readFileSync(dosya, "utf8"); } catch { return undefined; }
}

/** Verilen kaynak metinde `kod`un yapısal bağlamını çıkarır (kırık dosyada undefined). */
export function dugumBaglami(metin: string, kod: string): Baglam | undefined {
  let bildirimler: Dugum[];
  try { bildirimler = ayristir(belirtecle(metin)).bildirimler; } catch { return undefined; }
  let sonuc: Baglam | undefined;
  const gez = (n: Dugum, zincir: Dugum[]): void => {
    if (sonuc) return;
    if (baglamOzeti(n).kod === kod) {
      const ebeveyn = zincir[zincir.length - 1];
      sonuc = {
        dugum: baglamOzeti(n),
        tur: n.tur,
        zincir: zincir.map(baglamOzeti),
        kardesler: (ebeveyn?.cocuklar ?? []).filter((c) => c !== n).map(baglamOzeti),
        cocuklar: n.cocuklar.map(baglamOzeti),
        alanlar: koniOzeti(n),
      };
      return;
    }
    for (const c of n.cocuklar) gez(c, [...zincir, n]);
  };
  for (const b of bildirimler) gez(b, []);
  return sonuc;
}

/**
 * ORK-4 ÇÖZÜMÜNÜN GEZİNME YÜZÜ (KPS-ADA-A01). Ad alanlı bir kodun tanımı ham
 * kimlikle aranırsa hiçbir zaman bulunmaz, çünkü indekste `PRJ-A::KOD-X` diye
 * bir tanım yoktur — tanım `KOD-X` adıyla, `PRJ-A` kapsamının altında yaşar.
 *
 * Ölçüm (2026-09-10): `gezin PRJ-SARMAL::TAKIM-CEKIRDEK` çağrısı bu depoda
 * "TANIM: yok — bu kod hiçbir yerde ilan edilmemiş" diyordu, oysa `PRJ-SARMAL`
 * bu deponun kendi Proje kodudur ve `TAKIM-CEKIRDEK` is/plan/takimlar.sar
 * dosyasında ilanlıdır. Yani araç, kanonun ORK-4 hükmünü uyguladığı hâlde
 * gezinme yüzünde uygulamıyor ve doğru yazılmış bir çapraz atfa kırık diyordu.
 *
 * Çözüm üç durumludur ve üçüncüsü dürüstlük içindir: ad alanı YÜKLÜ evrende bir
 * Proje ise tanım o projenin kapsamında aranır; yüklü değilse çatının duyurduğu
 * kardeş kökten okunur; ikisi de olmuyorsa araç "tanım yok" demez, AD ALANININ
 * çözülemediğini söyler. Aradaki fark küçük görünür fakat büyüktür: birincisi
 * atfın yanlış olduğunu, ikincisi ölçümün yapılamadığını bildirir.
 */
export interface AdAlanliCozum {
  tanimlar: Tanim[];
  /** Ad alanı çözülemediyse okunabilir gerekçe; çözüldüyse tanımsız. */
  cozulemedi?: string;
}

export function adAlanliGezinCozumu(indeks: KimlikIndeksi, kod: string, tarananDizin?: string): AdAlanliCozum {
  const { adAlani, yerel } = adAlaniAyir(kod);
  if (adAlani === undefined) return { tanimlar: [] };
  // ① Ad alanı YÜKLÜ evrende bir Proje mi? Öyleyse yerel parça o Projenin
  //    kapsam öneki altında aranır — küresel eşleşme burada da bağ değildir.
  const projeTanimlari = indeks.tanimlar(adAlani).filter((t) => t.tip === "Proje");
  if (projeTanimlari.length) {
    const onekler = projeTanimlari.map((t) => kapsamOneki(t.dosya));
    const kapsamli = indeks.tanimlar(yerel).filter((t) => onekler.some((o) => onekKapsar(o, t.dosya)));
    if (kapsamli.length) return { tanimlar: kapsamli };
    return { tanimlar: [], cozulemedi: `ad alanı "${adAlani}" bu evrende çözüldü fakat "${yerel}" o Projenin kapsamında ilan edilmemiş — atıf gerçekten kırık` };
  }
  // ② Ad alanı yüklü değilse çatının duyurduğu kardeş kökten okunur.
  // Kardeş arama başlangıcı TARANAN DİZİNDİR, sürecin çalışma dizini değil:
  // aynı sorunun cevabı çağıranın nerede durduğuna göre değişemez (YUZ-1.2).
  const kardes = tarananDizin === undefined
    ? undefined
    : catiKardesleri(tarananDizin).find((k) => k.kod === adAlani);
  if (kardes) {
    const kardesTanimlari = kardesIndeksi(kardes.kok).tanimlar(yerel);
    if (kardesTanimlari.length) return { tanimlar: kardesTanimlari };
    return { tanimlar: [], cozulemedi: `kardeş kök "${adAlani}" bulundu (${kardes.kok}) fakat "${yerel}" orada ilan edilmemiş — atıf gerçekten kırık` };
  }
  // ③ Ölçüm yapılamadı: muafiyet DÜRÜSTÇE bildirilir, sessiz geçiş yoktur.
  return { tanimlar: [], cozulemedi: `ad alanı "${adAlani}" bu kökten görünmüyor: ne yüklü evrende bir Proje kodu, ne de çatı ilanında duyurulmuş bir kardeş kök. Atıf KIRIK DEĞİL, ÖLÇÜLEMEZ; çatı köküne çıkıp denetimi oradan koştur ya da kardeş kökü çatı ilanına ekle` };
}

/**
 * Her tanımın ait olduğu Proje kodu (KPS-KOD-A01). Sahiplik kimlik.ts'in tek
 * kaynağından okunur (projeKapsamlari + sahipProjeKapsami); ders dünyası ve
 * köksüz dosya `undefined` döner. Yüklü evrende Proje ilanı yoksa liste
 * tümüyle tanımsızdır ve gezinme yüzü bugünkü gibi davranır.
 */
function tanimProjeleri(indeks: KimlikIndeksi, tanimlar: readonly Tanim[]): (string | undefined)[] {
  const kapsamlar: ProjeKapsami[] = indeks.tumTanimlar()
    .filter((t) => t.tip === "Proje" && !INDEKS_DISI.test(t.dosya))
    .map((t) => ({ kod: t.kod, onek: kapsamOneki(t.dosya), dosya: t.dosya }));
  if (!kapsamlar.length) return tanimlar.map(() => undefined);
  return tanimlar.map((t) => DERS_DUNYASI.test(t.dosya) ? undefined : sahipProjeKapsami(t.dosya, kapsamlar)?.kod);
}

/** Ad alanlı kodun, ad alanı yüklü evrende bir Proje ise o kapsamdaki çıplak atıfları (yoksa boş). */
function adAlanliKapsamAtiflari(indeks: KimlikIndeksi, kod: string, suzgec?: DosyaSuzgeci): Atif[] {
  const { adAlani, yerel } = adAlaniAyir(kod);
  if (adAlani === undefined) return [];
  const onekler = indeks.tanimlar(adAlani).filter((t) => t.tip === "Proje").map((t) => kapsamOneki(t.dosya));
  if (!onekler.length) return [];
  return indeks.atiflar(yerel, (dosya) => onekler.some((o) => onekKapsar(o, dosya)) && adAlanliGorunur(dosya, suzgec));
}

/** Ad alanlı bağın süzgeci: varlık sınırı uygulanmaz, ders dünyası yine süzülür
 *  (gerekçe `adAlanliGelenAtiflar` belgesinde). */
function adAlanliGorunur(dosya: string, suzgec?: DosyaSuzgeci): boolean {
  return !suzgec || suzgec(dosya) || !DERS_DUNYASI.test(dosya);
}

/**
 * ÇIPLAK KODA GELEN AD ALANLI ATIFLAR (KPS-SIR-A02 · YUZ-3.2 · ORK-4).
 *
 * Başka bir projeden `PRJ-A::KOD-X` diye yazılan atıf, `PRJ-A` Projesinin
 * kapsamında ilanlı `KOD-X` tanımına çözülür; aynı düğümdür. Ölçüm
 * (2026-09-29): indeks atıfları birebir metin eşitliğiyle arıyordu, dolayısıyla
 * `KOD-X` sorgusu bu yazımı hiç görmüyor ve tanım kimse kullanmıyormuş gibi
 * görünüyordu; ters yön (ad alanlı sorgu → çıplak yazım) ise zaten kapsanıyordu.
 *
 * Bağ yalnız tanımın SAHİBİ olan Proje üzerinden kurulur: tanımın dosyasını
 * kapsayan Projenin kodu `P` ise `P::KOD-X` yazımları eklenir, başka hiçbir ad
 * alanı eklenmez. Ders dünyası tanımı sahip saymaz. Yüklü evrende Proje ilanı
 * yoksa liste boştur ve davranış değişmez.
 *
 * Süzgeç ad alanlı atıflarda VARLIK SINIRINI uygulamaz: ad alanlı yazım zaten
 * "başka projeden bakıyorum" beyanıdır ve onu kendi projesiyle sınırlamak atfı
 * tam da gösterilmesi gereken yerde gizlerdi. Ders dünyası ise yine süzülür.
 *
 * SAHİP KÜMESİ İSE SÜZGEÇTEN GEÇER (KPS-SIR-A02 · inceleme bulgusu). Süzgeç
 * verildiğinde sorgu bir kaynak dosyadan yapılmıştır ve kastedilen tanım o
 * kaynağın Projesindeki tanımdır. Doğuş paketi her projeye aynı kuruluş Adımını
 * verdiği için aynı çıplak kod birden çok kardeşte ilanlıdır; sahipler süzgeçsiz
 * hesaplansaydı A projesinden yapılan sorgu `PRJ-C::KOD` atfını da A'nın
 * tanımına bağlardı. Süzgeçsiz sorgu (MCP `gezin`) bütün sahipleri birleştirir
 * ve her Projenin kartını ayrı basar.
 */
function adAlanliGelenAtiflar(indeks: KimlikIndeksi, kod: string, suzgec?: DosyaSuzgeci): Atif[] {
  if (adAlaniAyir(kod).adAlani !== undefined) return [];
  const tanimlar = indeks.tanimlar(kod, suzgec).filter((t) => !DERS_DUNYASI.test(t.dosya));
  if (!tanimlar.length) return [];
  const sahipler = new Set(tanimProjeleri(indeks, tanimlar).filter((p): p is string => p !== undefined));
  return [...sahipler].flatMap((p) => indeks.atiflar(`${p}${AD_ALANI_AYRACI}${kod}`, (d) => adAlanliGorunur(d, suzgec)));
}

/**
 * Bir kodun BÜTÜN atıfları — tanıma gitme, bütün atıfları bulma ve bağlam kartı
 * aynı kümeyi okur (YUZ-3.2: tek kanonik indeks). Kümenin üç kaynağı vardır:
 * birebir yazım, ad alanlı sorguda o Projenin kapsamındaki çıplak yazım ve çıplak
 * sorguda tanımın sahibi Projeye ad alanıyla verilen atıf. Her atıf kendi yazımını
 * `kod` alanında taşır; yüzeyler vurgu uzunluğunu oradan okur.
 */
export function butunAtiflar(indeks: KimlikIndeksi, kod: string, suzgec?: DosyaSuzgeci): Atif[] {
  return [
    ...indeks.atiflar(kod, suzgec),
    ...adAlanliKapsamAtiflari(indeks, kod, suzgec),
    ...adAlanliGelenAtiflar(indeks, kod, suzgec),
  ];
}

/**
 * Bağlam kartına çatı bağını işler (KPS-CAT-A02). Üst kademesiz bir Proje
 * kökünün kartı üst zincirinde kendisini kapsayan çalışma alanını, kardeşleri
 * arasında aynı çatının öteki Projelerini gösterir; çalışma alanının kartı ise
 * bağladığı Projeleri çocukları arasında sayar. Bağlar yalnız istendiğinde ve
 * kart başına bir kez çözülür; Proje ya da ÇalışmaAlanı olmayan bir kodun
 * kartı hiçbir disk okuması doğurmaz.
 */
function catiBaginiKartaEkle(b: Baglam, tanim: Tanim, baglariAl: () => CatiProjeBagi[]): void {
  const projeDugumu = (x: CatiProjeBagi): BaglamDugumu => ({ tip: "Proje", kod: x.proje, ad: x.projeAd });
  if (tanim.tip === "Proje" && b.zincir.length === 0) {
    const bag = baglariAl().find((x) => x.dosya === tanim.dosya && x.proje === b.dugum.kod);
    if (!bag) return;
    b.zincir = [{ tip: "ÇalışmaAlanı", kod: bag.cati, ad: bag.catiAd }];
    b.kardesler = baglariAl().filter((x) => x.cati === bag.cati && x !== bag).map(projeDugumu);
    return;
  }
  if (tanim.tip === "ÇalışmaAlanı" && b.dugum.kod) {
    const cocuk = baglariAl().filter((x) => x.cati === b.dugum.kod);
    b.cocuklar = [...b.cocuklar, ...cocuk.map(projeDugumu)];
  }
}

/** MGZ-A11: bölge rozetlerinin İngilizce okuma yüzü; varlık adı dosyadaki gibidir. */
const ROZET_INGILIZCE: Readonly<Record<string, string>> = {
  "🗄️ arşiv": "🗄️ archive", "🎓 örnek dünyası": "🎓 example world", "🧪 fikstür": "🧪 fixture",
  "📋 şablon": "📋 template", "🧭 köksüz": "🧭 rootless",
};

export function gezinRaporu(indeks: KimlikIndeksi, kod: string, dosyaOku?: (dosya: string) => string | undefined, rozetTr: (dosya: string) => string = bolgeEtiketi, tarananDizin?: string, dil: "tr" | "en" = "tr"): string {
  // MGZ-A11: `dil` yalnız düzyazıyı seçer; kodlar, tipler, alan adları ve yollar dosyadaki gibidir.
  const y = (tr: string, en: string): string => (dil === "en" ? en : tr);
  // Ad, tanımın dosyasında yazdığı gibidir; tek dosyası olmayan cümle çoğunluğun dilini alır.
  // A name is spelled as in the file of the definition; a sentence without one file takes the majority.
  const typeName = (tip: string, file?: string): string => wordFor(tip, "type", indeks.language(file));
  const main = indeks.language(), KOD = main === "en" ? "ID" : "KOD";
  const words = { type: wordFor("Tip", "keyword", main), rule: wordFor("Kural", "keyword", main), id: wordFor("kod", "field", main), call: wordFor("çağır", "keyword", main) };
  const rozet = (dosya: string): string => {
    const r = rozetTr(dosya);
    return dil === "en" ? (ROZET_INGILIZCE[r] ?? r) : r;
  };
  const hamTanimlar = indeks.tanimlar(kod);
  // ORK-4: ham kimlikle bulunamayan ad alanlı kod, kanon hükmüyle yeniden çözülür.
  const adAlanli = hamTanimlar.length ? { tanimlar: hamTanimlar } : adAlanliGezinCozumu(indeks, kod, tarananDizin);
  const tanimlar = hamTanimlar.length ? hamTanimlar : adAlanli.tanimlar;
  // KPS-KOD-A01: ad alanlı sorguda (`PRJ-A::KOD`) atıflar o Projenin kapsamındaki
  // ÇIPLAK yazımı da kapsar — proje içinden `KOD` diye anılan şey aynı düğümdür.
  // KPS-SIR-A02: ters yön de kapsanır — çıplak sorgu, tanımın sahibi Projeye başka
  // bir projeden `PRJ::KOD` diye verilen atfı da bulur (butunAtiflar · YUZ-3.2).
  const atiflar = butunAtiflar(indeks, kod);
  const giden = indeks.giden(kod);   // hatırlatıcı-rayı turu: beyanlı çıkış kenarları (ileri-bağlama)
  // HST-MTR-A05 · BULUNAMADI İLE GEÇMİYOR AYRIMI: KOD biçimi dışındaki ad yalnız
  // .sar yapısal katmanında aranır, metin katmanı onu hiçbir dosyada taramaz.
  // Ölçüm (2026-09-10): yedi dosyada geçen deve gövdeli bir işlev adı "hiçbir
  // yerde geçmiyor" cevabı alıyordu ve ajan bu cümleden sembolün var olmadığına
  // hükmediyordu. Ölçülmeyen katman için yokluk cümlesi kurulmaz; ORK-4 üç
  // durumlu cevabının dersi burada da geçerlidir. KOD biçimli sorgunun bütün
  // cümleleri aynen kalır.
  const kodBicimli = kodBicimliMi(kod);
  const YAPISAL_KATMAN = y(`gezin böyle bir adı yalnız .sar dosyalarının yapısal katmanında, yani ${words.type} ve ${words.rule} adlarında, ${words.id} değerlerinde ve ${words.call} satırlarında arar`,
    `gezin looks for such a name only in the structural layer of .sar files, that is in ${words.type} and ${words.rule} names, ${words.id} values and ${words.call} lines`);
  if (!tanimlar.length && !atiflar.length) {
    if (!kodBicimli) {
      return y(`✖ '${kod}' bulunamadı (${indeks.dosyaSayisi()} dosya tarandı), fakat bu, adın hiçbir yerde geçmediği anlamına gelmez. ` +
        `Ad KOD biçiminde değildir ve ${YAPISAL_KATMAN}; .md ile .ts dosyalarında ve .sar içindeki metin ile yorumlarda geçip geçmediği ÖLÇÜLMEDİ. ` +
        "Bir kod sembolü arıyorsan dil sunucusunu ya da metin aramasını kullan.",
      `✖ '${kod}' was not found (${indeks.dosyaSayisi()} files scanned), but this does not mean the name occurs nowhere. ` +
        `The name is not in ${KOD} form and ${YAPISAL_KATMAN}; whether it occurs in .md and .ts files or in text and comments inside .sar files was NOT MEASURED. ` +
        "If you are looking for a code symbol, use the language server or a text search.");
    }
    return y(`✖ '${kod}' hiçbir yerde geçmiyor (${indeks.dosyaSayisi()} dosya tarandı) — kod doğru yazıldı mı?`,
      `✖ '${kod}' occurs nowhere (${indeks.dosyaSayisi()} files scanned) — is the ${KOD} spelled correctly?`);
  }
  const satir = (x: { dosya: string; satir: number; sutun: number }): string =>
    `  ${x.dosya}:${x.satir}:${x.sutun}`;
  const bolumler: string[] = [y(`── 🗂️ ${kod} (${indeks.dosyaSayisi()} dosya tarandı) ──`, `── 🗂️ ${kod} (${indeks.dosyaSayisi()} files scanned) ──`)];
  if (!kodBicimli) {
    bolumler.push(y(`KAPSAM: '${kod}' KOD biçiminde değil ve ${YAPISAL_KATMAN}; .md ile .ts dosyalarındaki ve .sar içindeki metin ile yorumlardaki geçişler taranmadı. Aşağıdaki yokluk cümleleri yalnız bu katman için geçerlidir.`,
      `SCOPE: '${kod}' is not in ${KOD} form and ${YAPISAL_KATMAN}; occurrences in .md and .ts files and in text and comments inside .sar files were not scanned. The absence statements below hold only for this layer.`));
  }
  // KPN-A01: her tanım bölge/varlık rozetiyle etiketlenir — RAF-PLAN gibi standart
  // kodlarda hangi kapının gerçek olduğu (varlık · şablon · örnek) tek bakışta okunur.
  bolumler.push(tanimlar.length
    ? y(`TANIM (${tanimlar.length}):\n`, `DEFINITION (${tanimlar.length}):\n`) +
      tanimlar.map((t) => `${satir(t)}  [${typeName(t.tip, t.dosya)}${t.ad ? ` · ${t.ad}` : ""}] · ${rozet(t.dosya)}`).join("\n")
    // Ad alanlı kodda "tanım yok" demek yanlış bir hükümdür: ölçüm yapılamamış
    // olabilir. Araç hangisi olduğunu söyler (ORK-4 · KPS-ADA-A01).
    : adAlanli.cozulemedi
      ? y(`TANIM: çözülemedi — ${adAlanli.cozulemedi}.`, `DEFINITION: could not be resolved — ${adAlanli.cozulemedi}.`)
      : kodBicimli
        ? y("TANIM: yok — bu kod hiçbir yerde ilan edilmemiş (kırık atıf olabilir).",
          `DEFINITION: none — this ${KOD} is declared nowhere (it may be a broken reference).`)
        : y("TANIM: .sar yapısal katmanında yok; ad KOD biçiminde olmadığı için öteki dosyalardaki tanımı ÖLÇÜLMEDİ.",
          `DEFINITION: not in the .sar structural layer; because the name is not in ${KOD} form, its definition in other files was NOT MEASURED.`));
  // KPS-KOD-A01 · ORK-4: aynı kod birden çok KARDEŞ Projede ilanlıysa araç
  // sessizce ilkini seçmez — her Projenin tanımı kendi kartıyla gösterilir ve
  // hangisinin kastedildiği `PRJ::KOD` yazımıyla SORULUR. Ders dünyası kopyaları
  // (şablon · örnek) bu sayıma girmez: onlar kardeş değil öğreti malzemesidir.
  const projeler = tanimProjeleri(indeks, tanimlar);
  const kardesProjeler = [...new Set(projeler.filter((p): p is string => p !== undefined))];
  const cokProjeli = kardesProjeler.length > 1;
  if (cokProjeli) {
    const { yerel } = adAlaniAyir(kod);
    bolumler.push(y(`🔀 '${yerel}' ${kardesProjeler.length} kardeş Projede birden ilanlı (beklenen durum: şablondan doğan projeler aynı kodu taşır). Hangisini kastettiğini ad alanıyla söyle (ORK-4):\n`,
      `🔀 '${yerel}' is declared in ${kardesProjeler.length} sibling ${typeName("Proje")} roots at once (an expected state: projects born from a template carry the same ${KOD}). Say which one you mean with its namespace (ORK-4):\n`) +
      kardesProjeler.map((p) => `  ${p}${AD_ALANI_AYRACI}${yerel}`).join("\n"));
  }
  // NTK-A06 · BAĞLAM KARTI: üst zincir + kardeşler + çocuklar + koni özeti — ajan,
  // "bu Adım hangi Blok'ta, yanında ne var, ne iş yapar" sorularını tek çağrıda alır.
  // Çok projeli hâlde kart HER Projenin tanımı için ayrı basılır ve Projesiyle etiketlenir.
  if (tanimlar.length && dosyaOku) {
    const kartTanimlari = cokProjeli
      ? tanimlar.filter((t, i) => projeler[i] !== undefined && tanimlar.findIndex((u, j) => projeler[j] === projeler[i]) === i)
      : [tanimlar[0]];
    let catiBaglari: CatiProjeBagi[] | undefined;
    for (const tanim of kartTanimlari) {
      const metin = dosyaOku(tanim.dosya);
      const b = metin ? dugumBaglami(metin, adAlaniAyir(kod).yerel) : undefined;
      if (!b) continue;
      // KPS-CAT-A02 · MIM-1.1: çatı bağı dosyalar arası bir kenardır ve sözdizim
      // ağacında görünmez; kart onu grafın çatı çevrimiyle aynı kaynaktan okur.
      catiBaginiKartaEkle(b, tanim, () => (catiBaglari ??= indekstenCatiBaglari(indeks, dosyaOku)));
      const adres = (x: BaglamDugumu): string =>
        `${typeName(x.tip, tanim.dosya)}${x.kod ? ` ${x.kod}` : ""}${x.ad ? ` (${x.ad})` : ""}`;
      const kart: string[] = [];
      if (b.zincir.length) kart.push(y("  üst zincir: ", "  parent chain: ") + b.zincir.map(adres).join(" › "));
      if (b.kardesler.length) kart.push(y(`  kardeşler (${b.kardesler.length}): `, `  siblings (${b.kardesler.length}): `) + b.kardesler.map(adres).join(" · "));
      if (b.cocuklar.length) kart.push(y(`  çocuklar (${b.cocuklar.length}): `, `  children (${b.cocuklar.length}): `) + b.cocuklar.map(adres).join(" · "));
      // Alan adı dosyadaki addır; yalnız motorun kurduğu sayım sözcüğü çevrilir.
      const lang = indeks.language(tanim.dosya);
      for (const [a, value] of b.alanlar) {
        const v = valueTable(a) ? wordFor(value, "value", lang, a) : value;
        kart.push(`  ${wordFor(a, "field", lang)}: ${dil === "en" ? v.replace(/^(\d+) ölçüt$/u, "$1 criteria").replace(/^(\d+) öge$/u, "$1 items") : v}`);
      }
      const proje = cokProjeli ? projeler[tanimlar.indexOf(tanim)] : undefined;
      // KPS-SIR-A02: tanıma başka projeden ad alanıyla verilen atıflar kartta da
      // görünür; kart ile ATIFLAR bölümü aynı kümeyi okur (YUZ-3.2).
      const sahip = projeler[tanimlar.indexOf(tanim)];
      const nitelikli = sahip === undefined ? [] : atiflar.filter((a) => a.kod === `${sahip}${AD_ALANI_AYRACI}${adAlaniAyir(kod).yerel}`);
      // Kart bir özettir: ilk beş kaynak adresiyle yazılır, tam liste ATIFLAR bölümündedir.
      if (nitelikli.length) {
        const ilk = nitelikli.slice(0, 5).map((a) => `${a.kod} ← ${a.dosya}:${a.satir}`).join(" · ");
        kart.push(y(`  ad alanlı atıflar (${nitelikli.length}): ${ilk}${nitelikli.length > 5 ? ` · … ve ${nitelikli.length - 5} atıf daha (ATIFLAR bölümünde)` : ""}`,
          `  namespaced references (${nitelikli.length}): ${ilk}${nitelikli.length > 5 ? ` · … and ${nitelikli.length - 5} more (in the REFERENCES section)` : ""}`));
      }
      if (kart.length) bolumler.push(y("BAĞLAM KARTI", "CONTEXT CARD") + `${proje ? ` · ${proje}` : ""}:\n${kart.join("\n")}`);
    }
  }
  // ATIFLAR (gelen): boşsa "kimse kullanmıyor" — AMA GİDEN kenarı varsa bu düğüm
  // ileri-bağlamadır (ör. Hatırlatıcı: kimse ONA atıf vermez, o HEDEFİNE hatırlat eder);
  // ölü-kod smell'i bastırılır (hatırlatıcı-rayı turu · DOC-4).
  bolumler.push(atiflar.length
    ? y(`ATIFLAR — gelen (${atiflar.length}):\n`, `REFERENCES — incoming (${atiflar.length}):\n`) + atiflar.map(satir).join("\n")
    : giden.length
      ? y("ATIFLAR — gelen: yok — ama bu bir İLERİ-BAĞLAMA düğümü (aşağıdaki GİDEN kenarlarına bak); ölü kod DEĞİL.",
        "REFERENCES — incoming: none — but this is a FORWARD-BINDING node (see the OUTGOING edges below); it is NOT dead code.")
      : kodBicimli
        ? y("ATIFLAR — gelen: yok — tanımlı ama kimse kullanmıyor (yetim olabilir).",
          "REFERENCES — incoming: none — defined but used by nobody (it may be an orphan).")
        // HST-MTR-A05: metin geçişleri taranmadan yetim hükmü kurulmaz.
        : y("ATIFLAR — gelen: .sar yapısal katmanında yok; metin geçişleri taranmadığı için yetim olup olmadığı ÖLÇÜLMEDİ.",
          "REFERENCES — incoming: none in the .sar structural layer; because text occurrences were not scanned, whether it is an orphan was NOT MEASURED."));
  // GİDEN (bu düğümün beyan ettiği çıkış kenarları) — forward-binding görünür olur.
  if (giden.length) {
    bolumler.push(y(`GİDEN — çıkış kenarları (${giden.length}):\n`, `OUTGOING — exit edges (${giden.length}):\n`) +
      giden.map((g) => `  → ${g.hedef} [${wordFor(g.kenar, "field", indeks.language(g.dosya))}]  (${g.dosya}:${g.satir}:${g.sutun})`).join("\n"));
  }
  if (tanimlar.length > 1) bolumler.push(y("⚠️ Birden çok tanım — rozetlere bak: 📋 şablon ile 🎓 örnek kopyası ders malzemesidir, sapma değildir; farklı 🧭 varlık ise varlık sınırıdır (her varlık kendi eş kodunu taşıyabilir); AYNI varlıkta çift tanım gerçek yinelenen-kod drifti olabilir (denetle ile doğrula).",
    `⚠️ More than one definition — look at the badges: a 📋 template or 🎓 example copy is teaching material, not drift; a different 🧭 entity is an entity boundary (each entity may carry its own twin ${KOD}); a double definition in the SAME entity may be real ${wordFor("yinelenen-kod", "diagnostic", "en")} drift (verify with denetle).`));
  return bolumler.join("\n\n");
}

/** `sarmal gezin <KOD> [dizin]` — F12/⇧F12'nin CLI ikizi (YUZ-1.2 dogfood). */
export function gezinKomutu(dizin: string, kod: string, dil: "tr" | "en" = "tr"): number {
  const indeks = dizindenIndeks(dizin);
  const rapor = gezinRaporu(indeks, kod, dosyaOkuGuvenli, bolgeEtiketi, dizin, dil);
  console.log(rapor);
  return rapor.startsWith("✖") ? 4 : 0;
}
