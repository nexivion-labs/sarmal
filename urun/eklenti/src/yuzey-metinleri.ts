// ═══════════════════════════════════════════════════════════════════════════
// yuzey-metinleri.ts — 🗣️ SUNUM YÜZEYİ ARAYÜZ METİNLERİ (mesaj anahtarı katmanı)
//
//   Bu dosya, Hatırlatıcılar ve Bildirimler yüzeylerinin kullanıcıya görünen
//   bütün metinlerini tutar: görünüş başlıkları, ağaç düğümü etiketleri, grup
//   satırları, boş-durum cümleleri ve ipuçları. Hiçbiri sağlayıcı koduna
//   gömülmez; sağlayıcı yalnız olguyu geçirir ve cümleyi buradan alır.
//
//   GEREKÇESİ DİL DESTEĞİDİR: ikinci bir dil eklendiğinde çevrilecek tek dosya
//   budur, iki sağlayıcıya dağılmış şablon dizesi değildir. Çekirdek tarafında
//   emsali `cekirdek/src/tani-metinleri.ts` dosyasıdır ve aynı deseni izler.
//
//   SINIRI DÜRÜSTÇE YAZIYORUZ: eklentinin ESKİ metinleri hâlâ kendi
//   modüllerinin içinde yaşar ve oradan taşınmaları ayrı bir Adımın işidir.
//   Bu katalog yalnız yüzey turunda yazılan YENİ metinleri besler.
//
//   YAZIM ÖLÇÜTÜ: Sarmal'ı ilk kez açan bir geliştirici, gördüğü satırda ne
//   yapacağını anlamalıdır. Bu yüzden her cümle tam cümledir, kısaltma
//   sözlüğü istemez ve iç karar numarası taşımaz.
// ═══════════════════════════════════════════════════════════════════════════

// Yalnız TİP alınır; çalışma zamanında hiçbir bağ kurulmaz (derlemede silinir).
// Katalog gövdeyi tanımaz, gövdenin İSTEDİĞİ demetin şeklini tanır.
import type { GovdeMetinleri } from "./onay-govde.ts";
import type { GezinmeRetSebebi } from "./gezinme-cekirdek.ts";
import type { AnlamRengi, SatirSimgesi } from "./simge-cizelgesi.ts";
import { acilToplami, dokulur, type AcilSayilar, type ProjePayi, type SayiKapsami } from "./kapsam-sayaci.ts";
import { dilHanesi, sozlukDuzYazisi, type CiktiDili } from "../../cekirdek/src/cevir.ts";

let yuzeyDili: CiktiDili | undefined;

/** Etkin dil yalnız `dil.ts` kapısından türetilir ve kataloğa buradan verilir. */
export function yuzeyDiliniAyarla(dil: CiktiDili): void {
  yuzeyDili = dil;
}

/** Yüzeyin o anki dili; dil parametresi almayan editör yardımları buradan sorar. / Current language of the surface. */
export function surfaceLanguage(): CiktiDili {
  if (!yuzeyDili) throw new Error("Yüzey dili etkin dil kapısından bağlanmadı.");
  return yuzeyDili;
}

function yuzeyMetni(tr: string, en: string): string {
  if (!yuzeyDili) throw new Error("Yüzey dili etkin dil kapısından bağlanmadı.");
  return dilHanesi({ tr, en }, yuzeyDili);
}

// ── İPUCU BALONUNUN İŞARETİ (VIT-KIMLIK-A07 · YUZ-4.2) ─────────────────────
//   İpucu balonu Markdown olarak çizilir ve dosya adresli görsel kabul eder;
//   aile oraya ULAŞIR (kontrolcü hükmü 2026-09-10). Katalog bu yüzden balonun
//   işaretini emojiyle değil ailenin adıyla yazar ve çizimi, etkinleşmede
//   kurulan çiziciye bırakır. Çizici kurulmamışsa (sınama, VS Code dışı
//   tüketici) işaret düşer ve kelime kalır; ikon etiketin yerine geçmediği
//   için metin tek başına eksiksizdir.
let ipucuCizici: ((ad: SatirSimgesi, anlam: AnlamRengi) => string) | undefined;

/** Etkinleşme kapısı ipucu balonunun işaret çizicisini buradan bağlar. */
export function ipucuIsaretCiziciniKur(cizici: ((ad: SatirSimgesi, anlam: AnlamRengi) => string) | undefined): void {
  ipucuCizici = cizici;
}

/** İpucu balonuna gömülecek aile işareti ve ardındaki boşluk; çizici yoksa boş. */
export function ipucuIsareti(ad: SatirSimgesi, anlam: AnlamRengi = "duz"): string {
  return ipucuCizici ? `${ipucuCizici(ad, anlam)} ` : "";
}

// ── 📍 ÇALIŞMA ALANI KÖKLERİ — kaynak satırının okunur yazımı (VIT-GRAF-A18) ──
//
//   Founder 2026-08-16 tarihli canlı turda ipucu penceresinin kaynak satırında
//   upuzun bir mutlak yol bastığını bildirdi. Kullanıcının okuduğu satır kendi
//   çalışma alanının içindedir ve o alanın dışını anlatan yüz karakterlik önek
//   hiçbir şey öğretmez; okunur olan, kökten sonraki parçadır.
//
//   KÖK BURAYA KAPIDAN VERİLİR, TÜRETİLMEZ. Katalog saf kalmalıdır ve editör
//   kabuğunu tanımaz; kökleri yalnız `eklenti.ts` bilir ve etkin dille aynı
//   desende buraya bağlar. Kök bağlanmamışsa yol OLDUĞU GİBİ basılır, çünkü
//   bilinmeyen bir kökü tahmin etmek kullanıcıya var olmayan bir yol gösterir.
let yuzeyKokleri: readonly string[] = [];

/** Çalışma alanı kökleri yalnız `eklenti.ts` kabuğundan türetilir ve kataloğa buradan verilir. */
export function yuzeyKokleriniAyarla(kokler: readonly string[]): void {
  yuzeyKokleri = [...kokler];
}

/**
 * Mutlak yolu çalışma alanı köküne göreli yazar. Birden çok kök varsa yolu
 * gerçekten kapsayan EN UZUN kök seçilir, çünkü iç içe geçmiş iki kökten kısa
 * olanı seçmek kullanıcıya kendi projesinin adını ikinci kez okutur. Hiçbir kök
 * yolu kapsamıyorsa yol olduğu gibi döner ve kayıt yerini kaybetmez.
 */
export function calismaAlaninaGoreli(yol: string): string {
  let enUzunOnek = "";
  for (const kok of yuzeyKokleri) {
    const onek = kok.endsWith("/") ? kok : `${kok}/`;
    if (yol.startsWith(onek) && onek.length > enUzunOnek.length) enUzunOnek = onek;
  }
  return enUzunOnek ? yol.slice(enUzunOnek.length) : yol;
}

/**
 * Bir tipin yüzeyde görünen adı. İNGİLİZCE YÜZ DOSYADAKİ ADI ANAR (KOD-INGILIZCE-YUZ ·
 * Founder hükmü 2026-10-10): tip her dilde dosyada yazıldığı gibi, yani kanonik
 * Türkçe adıyla basılır. Türkçe yüz çağıranın verdiği okunur biçimi kullanmayı
 * sürdürür ("Alt katman" gibi); İngilizce yüz kanonik adı kullanır, çünkü
 * kullanıcı o adı dosyada arar. Eski İngilizce yüz burada `Step` ve `Layer`
 * basıyordu ve dosyada bulunmayan bir ad öğretiyordu.
 */
export function kanonikWidgetAdi(tip: string, turkce: string): string {
  if (!yuzeyDili) throw new Error("Yüzey dili etkin dil kapısından bağlanmadı.");
  return yuzeyDili === "tr" ? turkce : tip;
}

/**
 * Kenar çubuğundaki kapsayıcının adı. Görünüş başlıkları bu adı TEKRAR ETMEZ:
 * kapsayıcı zaten "Sarmal" yazdığı için görünüş de "Sarmal …" derse kullanıcı
 * aynı sözcüğü iki kez okur ve ikinci okuma hiçbir şey öğretmez (Founder canlı
 * bulgusu 2026-07-28). Paket bildirimi bu değeri aynalar ve nöbet eşitliği
 * ölçer; ayrıca hiçbir görünüş başlığının bu adı içermediğini de ölçer.
 */
// Beş görünüşün adı yalnız package.nls*.json dosyalarında yaşar. Sağlayıcılar
// çalışma anında `TreeView.title` yazmaz; VS Code bildirimin yerelleştirilmiş
// adını kullanır. Böylece görünüş adı TypeScript içinde ikinci kez doğmaz.

/**
 * Görünüş başlığının yanında duran kısa açıklama. Kullanıcı panelin ne işe
 * yaradığını, tek bir kayıt bile görmeden okur.
 */
export const YUZEY_ACIKLAMALARI = {
  get hatırlatıcılar(): string {
    return yuzeyMetni("sonraya bıraktığınız işler", "work you deliberately left for later");
  },
  get fikirler(): string {
    return yuzeyMetni("taahhüde dönüşmemiş ham düşünceler", "raw thoughts that are not yet commitments");
  },
  get bildirimler(): string {
    return yuzeyMetni("düzeltme istemeyen ölçümler", "measurements that do not require a fix");
  },
  get onayPaneli(): string {
    return yuzeyMetni("kararınızı bekleyen kapılar", "gates awaiting your decision");
  },
  get durumlar(): string {
    return yuzeyMetni("her projenin kaldığı yer", "where each project left off");
  },
} as const;

/**
 * Boş-durum cümleleri. Boş bir panel tek başına hiçbir şey öğretmez; bu yüzden
 * boşluk, panelin ne zaman dolacağını ve kullanıcının ne yazması gerektiğini
 * anlatır.
 */
export const YUZEY_BOS_DURUM = {
  /**
   * Yol Haritası panelinin boşluk cümlesi (BKM-DNT-A05). Altı panelin beşi boş
   * durumda bir cümle söylerken bu panel hiçbir şey söylemiyordu; varlıksız bir
   * çalışma alanında kullanıcı bomboş bir kutuya bakıyor ve panelin ne zaman
   * dolacağını hiçbir yerden okuyamıyordu. Cümle öteki panellerin desenini izler:
   * panelin neyi gösterdiğini, hangi dosyayla dolacağını ve o dosyayı nasıl
   * doğurabileceğini söyler.
   */
  get yolHaritası(): string {
    return yuzeyMetni(
      "Haritada gösterilecek bir varlık yok. Yol Haritası, çalışma alanınızdaki " +
        "her varlığın planını Faz, Blok, Katman ve Adım zinciri olarak gösterir; " +
        "bir varlık kendini bir anadizin dosyasıyla, yani adı _anadizin.sar ile " +
        "biten bir dosyayla ilan eder. Boş bir klasörde Doğuş komutunu çalıştırın " +
        "ya da var olan bir projenin anadizinini açın; ilan yazıldığı an harita dolar.",
      "There is nothing to show on the map yet. The roadmap shows the plan of every " +
        "entity in your workspace as a chain of Faz, Blok, Katman and Adım nodes; " +
        "an entity declares itself with a root file whose name ends in _anadizin.sar. " +
        "Run the Genesis command in an empty folder or open the root file of an " +
        "existing project; the map fills in the moment the declaration is written.",
    );
  },
  get hatırlatıcılar(): string {
    return yuzeyMetni(
      "Bekleyen bir hatırlatıcınız yok. Bir işi bilerek sonraya bırakacağınız " +
        "zaman onu kaynağın içine bir Hatırlatıcı düğümü olarak yazın; " +
        "yazdığınız an bu panelde belirir ve siz kapatana kadar burada durur.",
      "You have no pending reminders. When you deliberately leave work for later, " +
        "write it into the source as a Hatırlatıcı node; it appears in this panel " +
        "the moment you write it and stays here until you close it.",
    );
  },
  /**
   * Fikirler panelinin kendi boşluk cümlesi (VIT-GRAF-A16).
   *
   * Cümle KENDİ HANESİNİ anlatır ve komşusundan hiçbir şey ödünç almaz. Hane
   * Hatırlatıcılar panelinin içinde yaşarken boşluk ölçüsü iki haneyi birlikte
   * sayıyordu ve tek bir Fikir yazmış kullanıcı fikrini listede görürken üstünde
   * hatırlatıcıdan söz eden bir cümle okuyordu. Hane kendi evine taşınınca o
   * ödünç cümle de yerini bu cümleye bıraktı; burada Fikrin ne olduğu, dönüş
   * tetikleyicisinin ne işe yaradığı ve olgunlaşan bir Fikrin Karar'a
   * yükseldiği söylenir. Bu üç bilgi daha önce bölüm başlığının ipucunda
   * yaşıyordu ve bölüm kalkınca kaybolmasın diye buraya taşındı.
   */
  get fikirler(): string {
    return yuzeyMetni(
      "Kayıtlı bir fikriniz yok. Fikir, henüz taahhüde dönüşmemiş ham " +
        "düşüncedir; kaybetmek istemediğiniz bir düşünceyi kaynağın içine bir " +
        "Fikir düğümü olarak yazın, yazdığınız an bu panelde belirir. " +
        "Olgunlaşan bir fikri Karar'a yükseltmek size aittir; panel bunu " +
        "kendiliğinden yapmaz.",
      "You have no recorded ideas. An idea is a raw thought that has not yet " +
        "become a commitment; write a thought you do not want to lose into the " +
        "source as a Fikir node, and it appears in this panel the moment you " +
        "write it. Promoting a matured Fikir to a Karar is up to you; the " +
        "panel never does it on its own.",
    );
  },
  get bildirimler(): string {
    return yuzeyMetni(
      "Gösterilecek bir gözlem yok. Motorun sizden düzeltme istemediği, yalnız " +
        "haber verdiği ölçüm ve durum satırları burada toplanır; düzeltme " +
        "gerektiren sapmalar ise Sorunlar sekmesine düşer.",
      "There are no observations to show. This panel collects measurement and " +
        "status rows the engine reports without asking you to fix them; drift " +
        "that requires a fix lands in the Problems tab instead.",
    );
  },
  get onayPaneli(): string {
    return yuzeyMetni(
      "Kararınızı bekleyen bir kapı yok. Bir Adımın kabul ölçütü sizin " +
        "onayınızı şart koştuğunda kapısı buraya kendiliğinden düşer; " +
        "verdiğiniz karar Adımın kendi kaydına yazılır.",
      "No gate is awaiting your decision. When an Adım's kabul criteria " +
        "require your approval, its gate lands here automatically; the decision " +
        "you make is written back to the Adım's own record.",
    );
  },
  /** Durumlar yüzeyinin boşluk cümlesi (YUZ-3.5 · UYM-DRM-A02). */
  get durumlar(): string {
    return yuzeyMetni(
      "Bu kapsamda bir durum kaydı yok. Bir projenin nerede kaldığını ve " +
        "sıradaki işini kaynağın içine bir DurumKaydı düğümü olarak yazın; " +
        "yazdığınız an burada belirir ve satıra tıklayınca kaydın kendisi açılır.",
      "There is no status record in this scope. Write where a project left off " +
        "and what comes next into the source as a DurumKaydı node; it appears " +
        "here the moment you write it, and selecting the row opens the record itself.",
    );
  },
} as const;

/**
 * Panel ağacının en üst kademesi Proje satırıdır. Etiket Projenin insan adını ve
 * tür özetini, açıklama ise kaç kayıt ile kaç tür bulunduğunu söyler.
 */
export function projeSatiriAciklamasi(adet: number, turSayisi?: number): string {
  const kayit = adet === 1
    ? yuzeyMetni("1 kayıt", "1 record")
    : yuzeyMetni(`${adet} kayıt`, `${adet} records`);
  // TÜR SAYISI NEDEN BURADA. Etiketteki özet yalnız baskın türleri basar ve
  // kullanıcı, gördüğü üç türün tamamı sanabilir. Kaç ayrı tür bulunduğunu
  // söylemek o yanılgıyı sekiz karakterle kapatır: sayı, satırın bir SEÇKİ
  // olduğunu ilan eder ve tamamının ipucunda beklediğini ima eder.
  if (turSayisi === undefined || turSayisi <= 0) return kayit;
  const tur = turSayisi === 1
    ? yuzeyMetni("1 tür", "1 type")
    : yuzeyMetni(`${turSayisi} tür`, `${turSayisi} types`);
  return `${kayit} · ${tur}`;
}

/**
 * TANI KİMLİĞİNİN KISA ADI — özet satırının taşıyabildiği tek biçim.
 *
 * `taniBasligi` bir kimliği tam bir CÜMLEYE çevirir ve o cümle bir grup
 * başlığı için doğrudur; bir satırda üç türü yan yana basmak isteyen özet için
 * ise fazla uzundur. Burada kimliğin kendisi kullanılır ve yalnız tireleri
 * çözülür: ikinci bir ad çizelgesi kurulmaz, çünkü iki ad çizelgesi zamanla
 * ayrışır ve aynı tür iki satırda iki adla görünür. Kimlik kanoniktir ve
 * yüzeyler arasında değişmez (YUZ-3.1), dolayısıyla dile göre de çevrilmez.
 * İngilizce yüz kimliği tireleriyle birlikte tam olarak anar (KOD-INGILIZCE-YUZ), çünkü
 * tireleri çözülmüş Türkçe kimlik İngilizce bir satırda düzyazı gibi okunurdu.
 */
export function taniKisaAdi(taniKodu: string): string {
  return yuzeyMetni(taniKodu.replace(/-/g, " ").trim(), taniKodu.trim());
}

/**
 * Proje satırının etiketi: önce Projenin adı, sonra baskın türlerin özeti.
 *
 * BİÇİM DEPONUN KENDİ EMSALİNDEN GELİR. Sayı ile ad arasındaki çarpı işareti
 * denetim çıktısının tür dökümünde zaten kullanılıyor ("31 × şema-dışı-alan");
 * aynı veriyi iki yüzde iki ayrı biçimde yazmak kullanıcıya iki kural öğretir.
 * Sayının önde durması ayrıca bir okuma kolaylığıdır: baskınlık bir sayı
 * karşılaştırmasıdır ve göz sayıları hizalı okur.
 *
 * Dağılım boşsa etiket yalnız Projenin adıdır; boş bir tire ile biten satır
 * kullanıcıya hiçbir şey öğretmez.
 */
export function projeSatiriEtiketi(
  projeAdi: string,
  baskinlar: ReadonlyArray<{ kod: string; adet: number }>,
): string {
  if (!baskinlar.length) return projeAdi;
  return `${projeAdi} — ${baskinlar.map((t) => `${t.adet} × ${taniKisaAdi(t.kod)}`).join(" · ")}`;
}

/**
 * Proje satırının ipucu metni — hangi kimliğin altında toplandığını ve
 * dağılımın TAMAMINI söyler.
 *
 * Etiketteki özet bilerek kısadır ve yalnız baskın türleri basar; elenen türler
 * kaybolmaz, burada tek tek sayılarıyla durur. Kullanıcı bakışta baskını, fareyi
 * getirdiğinde tabloyu görür.
 */
export function projeSatiriIpucu(
  projeAdi: string,
  projeKodu: string,
  adet: number,
  tumu: ReadonlyArray<{ kod: string; adet: number }> = [],
): string {
  const bas = yuzeyMetni(
    `"${projeAdi}" Projesinde ${adet === 1 ? "bir" : adet} kayıt toplandı. ` +
      `Bu satırın altındaki her kayıt ${projeKodu} kimliğine bağlıdır ve başka bir Projeyle karışmaz.`,
    `${adet === 1 ? "One record was" : `${adet} records were`} collected in Proje "${projeAdi}". ` +
      `Every record under this row belongs to ${projeKodu} and cannot be mixed with another Proje.`,
  );
  if (!tumu.length) return bas;
  const baslik = yuzeyMetni(
    `Tür dağılımının tamamı (${tumu.length === 1 ? "tek tür" : `${tumu.length} tür`}):`,
    `The complete type distribution (${tumu.length === 1 ? "one type" : `${tumu.length} types`}):`,
  );
  const satirlar = tumu.map((t) => `- ${t.adet} × ${taniKisaAdi(t.kod)}`);
  return [bas, "", baslik, "", ...satirlar].join("\n");
}

/**
 * GRUP BAŞLIKLARI — tanı kimliğinin okunur karşılığı.
 *
 * Bir tanı kimliği makine adıdır: tekildir, aranabilir ve kararlıdır. Başlık
 * değildir. Yüz yetmiş iki kayıt kod adlarıyla gruplanınca panel gezilebilir
 * olmaktan çıkar; kullanıcı "şema-dışı-alan" satırını açmadan ne olduğunu
 * bilemez (Founder canlı bulgusu 2026-07-28). Bu çizelge her kimliğe, ne
 * bulunduğunu tek cümlede söyleyen bir başlık verir. Kimlik kaybolmaz: satırın
 * açıklamasında ve ipucunda aynen durur, arama yine kimlikle yapılır.
 *
 * ÇİZELGEDE OLMAYAN KİMLİK BAŞLIKSIZ KALMAZ: `taniBasligi` kimliği okunur bir
 * söz öbeğine çevirir. Bu, yeni bir tanı eklendiğinde panelin çıplak koda
 * düşmesini yapısal olarak imkânsız kılar; çizelge bayatlarsa yüz bozulmaz,
 * yalnız o satır daha az öğretici olur.
 */
const GRUP_BASLIKLARI: Readonly<Record<string, string>> = {
  // ── Dil, tip ve şema ──────────────────────────────────────────────────────
  "şema-dışı-alan": "Bir alan kullanılmış ama tipin şemasında ilan edilmemiş",
  "çok-satırlı-değer-drift": "Çok satırlı bir değer biçimlendirmede içerik kaybediyor",
  "belge-şekil-drift": "Belge bloğunun satır düzeni biçimli yüzde değişiyor",
  "kanonik-kaynak-biçimi": "Bir metin dosyası kanonik hükmü kaynak gibi taşıyor",
  "orthografi-kaybı": "Bir ad Türkçe orthografiyi eksik yazıyor",
  "geçersiz-enum": "Bir alana sözlükte bulunmayan bir değer yazılmış",
  "yanlış-alan": "Alan adı bu tipe ait değil",
  "eksik-alan": "Zorunlu bir alan yazılmamış",
  "bilinmeyen-tip": "Kanonda bulunmayan bir tip adı yazılmış",
  "ad-ayracı": "Dosya adında tire var; ayraç alt çizgi olmalı",
  "kullanımsız-tip": "Kanonda ilan edilmiş bir tip hiçbir yerde kullanılmıyor",
  "ilgili-önek-geçersiz": "İlgili listesi kanonik önek kümesinin dışına çıkıyor",
  "madde-kodu-uyumsuz": "Madde kodu numara grafıyla uyuşmuyor",
  "kanon-kodu-uyumsuz": "Kanon kodu beklenen numara düzenine oturmuyor",

  // ── Yapı ve plan omurgası ─────────────────────────────────────────────────
  "çıplak-adımlı-katman": "Bir Katman Adımlarını doğrudan taşıyor, ara kademe yok",
  "tek-çocuk-kapsayıcı": "Bir kapsayıcının altında tek çocuk var",
  "adım-atomikliği": "Bir Adım tek bir işten fazlasını üstleniyor",
  "meyvesiz-geliştirme": "Geliştirmedeki Adım hangi dosyayı üreteceğini yazmamış",
  "yetim-meyve": "İlan edilmiş meyve diskte bulunamıyor",
  "proje-köksüz-üretim": "Üretim bir Proje köküne bağlanmadan yapılıyor",
  "katmansız-teknoloji": "Teknoloji hiçbir Katmana bağlanmamış",
  "yersiz-teknoloji-kaçışı": "Katman zemin ilanlı projede teknoloji kaçışı taşıyor",
  "kopuk-zincir": "Zincir kopmuş; düğüm hiçbir öncüle bağlanmıyor",
  "kayıp-kenar": "Beklenen bir bağ hiç kurulmamış",
  "durum-tutarsızlığı": "Durum, öncüllerin durumuyla çelişiyor",
  "silo-blok": "Bir Blok kavuşum gövdesine hiç bağlanmıyor",
  "kavuşumsuz-paralellik": "Paralel yürüyen işlerin buluşma noktası yok",
  "kavuşumsuz-dilim": "Bir dilim kavuşuma bağlanmadan duruyor",

  // ── Yasa, karar ve yönetişim ──────────────────────────────────────────────
  "kural-sözleşmesi-eksik": "Bir kural otorite, katman ve kapsam üçlüsünü tamamlamıyor",
  "düzyazı-koşul": "Kural koşulu düzyazı yazılmış; makine bunu zorlayamaz",
  "zorlanamayan-koşul": "Koşul yazılmış ama hiçbir motor onu ölçemiyor",
  "dayanaksız-kural": "Bir kural hiçbir karara yaslanmıyor",
  "politika-dayanaksız": "Bir politika hangi karardan doğduğunu söylemiyor",
  "uygulanmamış-karar": "Kilitli bir karar henüz hiçbir yerde uygulanmamış",
  "yürütücü-bağımlılığı": "Bir hüküm belirli bir dış yürütücüye bağlanıyor",
  "üretim-kökeni-ihlali": "Üretilmiş bir yüz kaynak gibi düzenlenmiş",
  "yürütme-kenarı-sözleşmesi": "Yürütme kenarı sözleşmesini tamamlamıyor",
  "rejim-beyanı-eksik": "Proje zorlama rejimini beyan etmemiş",
  "açık-gizli-sınır-ihlali": "Açık çekirdek gizli ürün tarafına doğrudan bağ kuruyor",
  "yüz-idempotans-drifti": "Üretilen yüz aynı kaynaktan farklı sonuç veriyor",
  "görünürlük-sözleşmesi-eksik": "Bir yüzey görünürlüğünü beyan etmemiş",
  "beceri-kartı-eksik": "Bir beceri kendi kartını taşımıyor",

  // ── Bilerek açık bırakılan işaretler ──────────────────────────────────────
  "açık-hatırlatıcı": "Sonraya bırakılmış, henüz karara bağlanmamış iş",
  "kararlaşmış-hatırlatıcı": "Kararı verilmiş hatırlatıcı; zincirdeki yerini bekliyor",
  "açık-adım": "Henüz kapanmamış Adım",
  "geliştirmede-çapa": "Geliştirme evresinde duran çapa",
  "bloklu-çapa": "Yolu kesilmiş çapa",
  "doğrulanmamış-çapa": "İş teslim edilmiş ama bağımsız kanıtı yok",

  // ── Belge ve atıf ─────────────────────────────────────────────────────────
  "karşılıksız-metin-atfı": "Belge, hiçbir kaynakta tanımlı olmayan bir kimliğe atıf yapıyor",
  "doc-drift": "Belge ile kaynak birbirinden ayrışmış",
  "sahipsiz-belge": "Belge hiçbir düğüme bağlanmamış",
} as const;

const GRUP_BASLIKLARI_EN: Readonly<Record<string, string>> = {
  "şema-dışı-alan": "A field is used but was not declared in the type schema",
  "çok-satırlı-değer-drift": "A multiline value loses content during formatting",
  "belge-şekil-drift": "Document-block line layout changes in the formatted view",
  "kanonik-kaynak-biçimi": "A text file carries a canonical ruling as though it were source",
  "orthografi-kaybı": "A name is missing its canonical Turkish orthography",
  "geçersiz-enum": "A field contains a value that is absent from its vocabulary",
  "yanlış-alan": "The field name does not belong to this type",
  "eksik-alan": "A required field is missing",
  "bilinmeyen-tip": "A type name absent from the canon is used",
  "ad-ayracı": "The filename uses a hyphen where an underscore is required",
  "kullanımsız-tip": "A type declared in the canon is not used anywhere",
  "ilgili-önek-geçersiz": "The related list leaves the canonical prefix set",
  "madde-kodu-uyumsuz": "The clause code does not match the numbering graph",
  "kanon-kodu-uyumsuz": "The canon code does not match the expected numbering pattern",
  "çıplak-adımlı-katman": "A Katman holds Adım nodes directly, with no intermediate level",
  "tek-çocuk-kapsayıcı": "A container has only one child",
  "adım-atomikliği": "An Adım takes responsibility for more than one task",
  "meyvesiz-geliştirme": "An Adım in geliştirmede does not say which file it will produce",
  "yetim-meyve": "A declared Meyve cannot be found on disk",
  "proje-köksüz-üretim": "Production occurs without a Proje root",
  "katmansız-teknoloji": "A Teknoloji is not bound to any Katman",
  "yersiz-teknoloji-kaçışı": "A Katman keeps the teknolojiBağımsız escape in a project that has declared its ground",
  "kopuk-zincir": "The chain is broken; a node has no resolvable predecessor",
  "kayıp-kenar": "An expected relationship was never established",
  "durum-tutarsızlığı": "A durum value conflicts with its predecessor's durum",
  "silo-blok": "A Blok never connects to a convergence trunk",
  "kavuşumsuz-paralellik": "Parallel work has no meeting point",
  "kavuşumsuz-dilim": "A slice remains disconnected from convergence",
  "kural-sözleşmesi-eksik": "A Kural does not complete its otorite, katman and kapsam trio",
  "düzyazı-koşul": "A rule condition is prose and cannot be enforced by the engine",
  "zorlanamayan-koşul": "A condition is written but no engine measures it",
  "dayanaksız-kural": "A Kural is not grounded in any Karar",
  "politika-dayanaksız": "A Politika does not identify the Karar it came from",
  "uygulanmamış-karar": "A locked Karar has not been applied anywhere",
  "yürütücü-bağımlılığı": "A ruling is tied to a specific external executor",
  "üretim-kökeni-ihlali": "A generated surface is edited as source",
  "yürütme-kenarı-sözleşmesi": "An execution edge does not complete its contract",
  "rejim-beyanı-eksik": "The Proje does not declare its rejim",
  "açık-gizli-sınır-ihlali": "The open core binds directly to the private product side",
  "yüz-idempotans-drifti": "The generated surface differs across runs from the same source",
  "görünürlük-sözleşmesi-eksik": "A surface does not declare its visibility",
  "beceri-kartı-eksik": "A Beceri does not carry its own card",
  "açık-hatırlatıcı": "Work deliberately left for later and not yet decided",
  "kararlaşmış-hatırlatıcı": "A decided Hatırlatıcı waiting for its place in the chain",
  "açık-adım": "An Adım that is not yet closed",
  "geliştirmede-çapa": "An anchor currently in development",
  "bloklu-çapa": "An anchor whose path is blocked",
  "doğrulanmamış-çapa": "Work delivered without independent evidence",
  "karşılıksız-metin-atfı": "A document refers to an identity defined by no source",
  "doc-drift": "The document and source have diverged",
  "sahipsiz-belge": "A document is not bound to any node",
} as const;

/** Türkçe ilk-harf büyütmesi — "ı" ile "i" ayrımı korunur. */
function bastanBuyut(s: string): string {
  const dil = yuzeyDili === "en" ? "en" : "tr";
  return s.length ? s[0].toLocaleUpperCase(dil) + s.slice(1) : s;
}

/**
 * Tanı kimliğinin çizelgede yazılı tek cümlelik anlamı; çizelgede yoksa tanımsızdır ve
 * yerine kimlikten türetilmiş bir söz öbeği konmaz (Sinyaller'in tür satırı, PNL-A28).
 */
export function taniAnlami(taniKodu: string): string | undefined {
  const cizelge = yuzeyDili === "en" ? GRUP_BASLIKLARI_EN : GRUP_BASLIKLARI;
  return Object.hasOwn(cizelge, taniKodu) ? cizelge[taniKodu] : undefined;
}

/**
 * Tanı kimliğinin panelde görünen başlığı. Çizelgede karşılığı varsa cümle,
 * yoksa kimliğin okunur söz öbeği hâli döner; hiçbir durumda çıplak kimlik
 * (tire ile yazılmış makine adı) başlık olarak basılmaz.
 */
export function taniBasligi(taniKodu: string): string {
  const yazili = taniAnlami(taniKodu);
  if (yazili) return yazili;
  return yuzeyMetni(
    bastanBuyut(taniKodu.replace(/-/g, " ").trim()),
    `Diagnostic · ${taniKodu}`,
  );
}

/**
 * Aynı kökten gelen kayıtlar tek bir grup satırının altında toplanır. Başlık
 * ne bulunduğunu söyler; sayı ile kimlik satırın açıklamasında ve ipucunda
 * durur, yani gizlenmez, yalnız geri çekilir.
 */
export function ozetSatiriEtiketi(taniKodu: string, _adet: number): string {
  return taniBasligi(taniKodu);
}

/** Grup satırının yanındaki gri açıklama — kaç kayıt ve hangi kimlik. */
export function ozetSatiriAciklamasi(taniKodu: string, adet: number): string {
  return yuzeyMetni(`${adet} kayıt · ${taniKodu}`, `${adet} ${adet === 1 ? "record" : "records"} · ${taniKodu}`);
}

/** Özet satırının ipucu metni — özetin neyi gizlemediğini açıkça söyler. */
export function ozetSatiriIpucu(taniKodu: string, adet: number): string {
  return yuzeyMetni(
    `**${taniBasligi(taniKodu)}**\n\n` +
      `Aynı kökten gelen ${adet} kayıt "${taniKodu}" kimliği altında toplandı. ` +
      "Hiçbiri elenmedi; satırı açtığında hepsini tek tek görürsün.",
    `**${taniBasligi(taniKodu)}**\n\n` +
      `${adet} ${adet === 1 ? "record" : "records"} from the same root were grouped under the "${taniKodu}" identity. ` +
      "None were removed; expand the row to see each one.",
  );
}

/**
 * MUTLAK YOL: kök eğik çizgiyle ya da sürücü harfiyle başlayan, en az iki
 * parçalı yol. Kullanıcıya görünen metinde tam yol basmak okumayı bitirir:
 * satır zaten kesilir ve kesilen kısım her zaman anlamlı olan sondur.
 *
 * GÖRELİ YOLA DOKUNULMAZ (EKL-F6-A10). Desen eskiden eşleşmenin nerede
 * başladığına bakmıyordu: `is/plan/blok/@SONRA@_x.sar` gibi göreli bir yolda
 * ilk eğik çizgiden başlayan kuyruğu mutlak yol sanıyor, klasör parçasını
 * silip `is@SONRA@_x.sar` basıyordu (Founder canlı bulgusu 2026-09-12). Eşleşme
 * artık bir yol parçasının ortasında başlayamaz; satır başında ya da boşluk,
 * tırnak, parantez veya iki nokta gibi bir ayraçtan sonra başlar.
 */
const MUTLAK_YOL = /(?<![\p{L}\p{N}._~@-])(?:[A-Za-z]:)?(?:\/[^\s"'`)]+){2,}/gu;

/** KOD imzası: BÜYÜK harfli, tireli makine kimliği (göç terfi turu A99 kapanışı gibi). */
const KOD_GOVDESI = "[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]*(?:-[A-ZÇĞİÖŞÜ0-9]+)+";

/** Segmentin TAMAMI bir kimlikten ibaret mi (zincir kimliği gibi). */
const TEK_KOD = new RegExp(`^${KOD_GOVDESI}$`, "u");

/**
 * "Tür adı (KİMLİK)" başlangıcı. Bu desen bilerek DAR tutulmuştur: yalnız
 * harfle başlayan bir tür adının ardından parantez içinde bir kimlik gelen
 * baş segmentler düşer. Cümlenin kendisi tırnakla ya da bir olguyla başlıyorsa
 * (…"DIL-1.1" hükmü … : …) hiçbir şey atılmaz, çünkü orada baş segment asıl
 * bilgiyi taşır ve atmak cümleyi sakatlar.
 */
const KIMLIK_BASI = new RegExp(`^\\p{Lu}[\\p{L} ]{0,40}\\(${KOD_GOVDESI}\\)`, "u");

/** Baştaki simge/işaret kümesi — harf ya da rakam gelene kadar. */
const BAS_SIMGELERI = /^[^\p{L}\p{N}"'(]+/u;

/** Mutlak yolları dosya adına indirir; göreli yollara ve metne dokunmaz. */
export function yolusuzlastir(metin: string): string {
  return metin.replace(MUTLAK_YOL, (y) => y.slice(y.lastIndexOf("/") + 1));
}

/**
 * Tek bir kaydın ağaç etiketi. Kullanıcı ASIL CÜMLEYİ önce okur; kimlik ve tür
 * bilgisi geriye çekilir (Founder canlı bulgusu 2026-07-28: bir satırda önce
 * iki simge, sonra bir tür adı, sonra bir kod, sonra bir zincir kimliği ve
 * ancak ondan sonra asıl bilgi geliyordu).
 *
 * ÜÇ SADELEŞTİRME, ÜÇÜ DE DİL BİLGİSİNİ BOZMAZ:
 *   ① Mutlak dosya yolları dosya adına iner.
 *   ② "Tür adı (KİMLİK): gövde" biçimindeki mesajlarda kimlik taşıyan BAŞ
 *      segmentleri düşer — iki nokta üst üste zaten "etiket: içerik" demektir,
 *      dolayısıyla başı atmak cümleyi kırmaz. Son segment her zaman korunur.
 *   ③ Baştaki simge kümesi düşer.
 * Cümlenin ortasındaki hiçbir şey kırpılmaz: parantez içindeki kimlik cümlenin
 * dil bilgisel parçasıysa (…"Adım" (KOD) düğümünde…) yerinde bırakılır.
 */
export function kayitEtiketi(mesaj: string): string {
  const ham = yolusuzlastir(mesaj.split("\n")[0].trim());
  const parcalar = ham.split(": ");
  while (parcalar.length > 1) {
    const bas = parcalar[0].replace(BAS_SIMGELERI, "").trim();
    if (!KIMLIK_BASI.test(bas) && !TEK_KOD.test(bas)) break;
    parcalar.shift();
  }
  const tekSatir = (parcalar.join(": ").replace(BAS_SIMGELERI, "").trim() || ham);
  return tekSatir.length > 120 ? `${tekSatir.slice(0, 117)}…` : tekSatir;
}

/** Kaydın etiketinin yanındaki gri açıklama — dosya adı ve satır numarası. */
export function kayitAciklamasi(dosyaAdi: string, satir: number): string {
  return `${dosyaAdi}:${satir}`;
}

/**
 * Kaydın ipucu metni. Kanonik tanı nesnesinin hiçbir alanı kaybolmaz: kimlik,
 * düzey, tam mesaj, kaynak konumu ve düzeltme önerisi birlikte görünür.
 *
 * KIRPILMAMIŞ GÖVDE (VIT-GRAF-A18). Motor, ağaç satırına ve komut satırına sığsın
 * diye düğümün gövdesini kısaltarak tanı mesajına gömer; pencere ise kaydın
 * tamamını taşımak üzere açılır. Bu yüzden tanı, kırpılmamış gövdeyle kurulmuş
 * ikinci bir cümleyi `tamMesaj` alanında ayrıca taşır ve pencere varsa onu
 * gösterir. Alan yoksa davranış değişmez ve kısa cümle basılır; böylece bu
 * alanı taşımayan tanılar da eskisi gibi çalışır.
 */
export function kayitIpucu(p: {
  kod: string;
  duzey: string;
  mesaj: string;
  dosya: string;
  satir: number;
  sutun: number;
  oneri?: string;
  tamMesaj?: string;
}): string {
  const duzey = yuzeyDili === "en"
    ? ({ hata: "error", uyarı: "warning", bilgi: "information" } as Record<string, string>)[p.duzey] ?? p.duzey
    : p.duzey;
  // 📍 İpucu penceresinde kaynak satırı çalışma alanına GÖRELİ yazılır; tam yol
  //    pano kopyasında yaşamaya devam eder (panoKaydiMetni bu değişimden etkilenmez).
  const govde = p.tamMesaj?.trim() ? p.tamMesaj : p.mesaj;
  const kaynak = `${calismaAlaninaGoreli(p.dosya)}:${p.satir}:${p.sutun}`;
  const satirlar = yuzeyDili === "en"
    ? [`**${p.kod}** · ${duzey} severity`, "", govde, "", `Source: ${kaynak}`]
    : [`**${p.kod}** · ${p.duzey} düzeyi`, "", govde, "", `Kaynak: ${kaynak}`];
  if (p.oneri?.trim()) satirlar.push("", yuzeyMetni(`Ne yapmalı: ${p.oneri.trim()}`, `What to do: ${p.oneri.trim()}`));
  satirlar.push("", yuzeyMetni(
    "Satıra gitmek için bu kaydın üzerine tıklayın.",
    "Select this record to go to its source line.",
  ));
  return satirlar.join("\n");
}

/** Kayda tıklandığında koşan komutun kullanıcıya görünen adı. */
export function kaydaGitBasligi(): string {
  return yuzeyMetni("Kaydın geldiği satıra git", "Go to the record's source line");
}

/**
 * Problems satırına eklenen ilgili konumun metni (MGZ-A06). Satırın kendisi kaydın
 * yazıldığı giriş dosyasını açar; bu konum ise bulgunun anlattığı dosyayı ya da
 * klasörü açar ve hangisini açtığını göreli yoluyla söyler.
 */
export function hedefBaglantiMetni(yol: string, klasor: boolean): string {
  return klasor
    ? yuzeyMetni(`Bulgunun anlattığı klasör: ${yol}`, `Folder this finding describes: ${yol}`)
    : yuzeyMetni(`Bulgunun anlattığı dosya: ${yol}`, `File this finding describes: ${yol}`);
}

// ═══════════════════════════════════════════════════════════════════════════
// 💡 FİKİR SATIRI — Fikirler panelinin metinleri (KYN-YUZ-A01 · VIT-GRAF-A16)
//
//   Sınıflama Fikir tipini "ham, taahhütsüz fikir; olgunlaşırsa Karar'a
//   yükselir" diye tanımlar. Satır bu yüzden Hatırlatıcı satırıyla aynı dille ve
//   aynı kısalıkta konuşur; yalnız bir şeyi başka türlü söyler — Hatırlatıcı
//   "ne zaman hatırlatılacağını" bildirir, Fikir "hangi olayla canlanacağını".
//   Bu yüzden dönüş tetikleyicisi satırın gri açıklamasına yazılır ve okumak
//   için fare gerekmez.
//
//   BÖLÜM BAŞLIĞININ METİNLERİ EMEKLİ EDİLDİ (VIT-GRAF-A16). Hane Hatırlatıcılar
//   panelinin içinde bir bölüm olarak yaşarken bölüm satırının kendi başlığı,
//   gri açıklaması ve ipucu vardı. Hane kendi paneline taşınınca bölüm satırı da
//   ortadan kalktı; başlık artık paket bildiriminin yerelleştirilmiş görünüş adı
//   olarak yaşar, sayı durum çubuğundaki kendi girdisinde okunur ve bölüm
//   ipucunun öğrettiği üç şey panelin boş durum cümlesine taşındı. Aynı cümlenin
//   iki evi olsaydı biri sessizce bayatlardı.
// ═══════════════════════════════════════════════════════════════════════════

/** Kullanıcıya görünen metinlerin kırpma sınırları — ağaç satırı zaten kesilir. */
const FIKIR_ETIKET_SINIRI = 120;
const FIKIR_ACIKLAMA_SINIRI = 72;

/** Bir metni sınıra kırpar ve kırpıldığını üç noktayla söyler. */
function kirp(metin: string, sinir: number): string {
  return metin.length > sinir ? `${metin.slice(0, sinir - 1)}…` : metin;
}

/**
 * FİKİR SATIRININ KOD HANESİ (VIT-GRAF-A15 · Founder hükmü 2026-08-08).
 *
 * Fikir satırı da ortak biçime çevrildi ve kodunu başında taşır. Founder'ın
 * gerekçesi üç maddedir. Birincisi tutarlılıktır, çünkü tek panelin içinde iki
 * biçim kullanıcıya iki kural öğretir ve bu, iki panelde iki biçimden daha
 * kötüdür. İkincisi izlenebilirliktir, çünkü kanon Fikir'in olgunlaşınca Karar'a
 * yükseleceğini söyler ve terfi eden fikrin hangi kayıttan doğduğu ancak kimliği
 * baştan görünürse izlenir. Üçüncüsü bedelin küçüklüğüdür, çünkü kırpılma
 * bedelini zaten bütün öteki satırlar ödemektedir.
 *
 * HANE ASLA BOŞ DÖNMEZ, çünkü ortak biçim bir kod bekler ve kodsuz bir önek
 * satırı çıplak bir ayraçla başlatırdı. Kimlik kaynakta yazılmamışsa uydurma
 * bir kod ÜRETİLMEZ; hanenin yerini eksikliği söyleyen bir söz öbeği alır ve
 * kullanıcı kaydın kimliksiz olduğunu bakışta okur.
 */
export function fikirSatirKodu(kod: string): string {
  return kod.trim() || yuzeyMetni("kimliksiz Fikir", "Fikir without a kod");
}

/**
 * Tek bir Fikrin ağaç etiketindeki CÜMLE hanesi. Kod hanesi ayrıdır ve etiketin
 * başına ortak biçim işleviyle geçirilir (`kodluEtiket`); burada yalnız fikrin
 * amaç cümlesi yaşar. Amaç kaynakta yazılmamışsa cümle eksikliği AÇIKÇA söyler —
 * boş cümle basmak satırı okunmaz kılar ve kimliği yalnız başta bırakırdı.
 */
export function fikirEtiketi(ne: string): string {
  const amac = yolusuzlastir(ne).trim();
  return amac
    ? kirp(amac, FIKIR_ETIKET_SINIRI)
    : yuzeyMetni("amacı kaynakta yazılmamış", "purpose not stated in the source");
}

/**
 * Fikir satırının gri açıklaması: DÖNÜŞ TETİKLEYİCİSİ. Hatırlatıcı kaydında bu
 * hane `dosya:satır` taşır; burada taşımaz ve ayrım bilinçlidir. Fikrin bekleme
 * sebebi tetikleyicisidir ve kullanıcı onu fare getirmeden okumalıdır; kaynağın
 * tam konumu ipucunda ve tıklama davranışında korunur. Tetikleyici yazılmamışsa
 * eksiklik sessizce geçilmez, çünkü tetikleyicisiz bir Fikir hiçbir zaman
 * canlanmayacak bir fikirdir.
 */
export function fikirAciklamasi(dönüşTetikleyici: string): string {
  const tetik = dönüşTetikleyici.trim();
  if (!tetik) {
    return yuzeyMetni("dönüş tetikleyicisi yazılmamış", "no return trigger written");
  }
  return yuzeyMetni(
    `dönüş: ${kirp(tetik, FIKIR_ACIKLAMA_SINIRI)}`,
    `returns when: ${kirp(tetik, FIKIR_ACIKLAMA_SINIRI)}`,
  );
}

/**
 * Fikrin ipucu metni. Sınıflamanın dört zorunlu alanının hiçbiri kaybolmaz:
 * kimlik, amaç, durum ve dönüş tetikleyicisi tam hâlleriyle görünür, altlarında
 * Projenin adı ile kaynağın tam konumu durur. Yazılmamış bir alan uydurulmaz;
 * eksik olduğu söylenir.
 */
export function fikirIpucu(p: {
  kod: string;
  ne: string;
  durum: string;
  dönüşTetikleyici: string;
  proje: string;
  dosya: string;
  satir: number;
}): string {
  const kimlik = p.kod.trim() || yuzeyMetni("kimliksiz Fikir", "Fikir without a kod");
  const amac = p.ne.trim();
  const durum = p.durum.trim();
  const tetik = p.dönüşTetikleyici.trim();
  const satirlar = yuzeyDili === "en"
    ? [
      `**${kimlik}** · Fikir`,
      "",
      amac ? amac : "_Its purpose is not stated in the source._",
      "",
      `**durum:** ${durum || "not written"}`,
      `**dönüşTetikleyici:** ${tetik || "not written; this Fikir will never be revived on its own"}`,
      "",
      `Proje: ${p.proje}`,
      `Source: ${p.dosya}:${p.satir}`,
      "",
      "Select this row to open the Fikir at its source line.",
    ]
    : [
      `**${kimlik}** · fikir`,
      "",
      amac ? amac : "_Amacı kaynakta yazılmamış._",
      "",
      `**Durum:** ${durum || "yazılmamış"}`,
      `**Dönüş tetikleyicisi:** ${tetik || "yazılmamış; bu fikir kendiliğinden canlanmayacak"}`,
      "",
      `Proje: ${p.proje}`,
      `Kaynak: ${p.dosya}:${p.satir}`,
      "",
      "Fikri kaynağındaki satırda açmak için bu satıra tıklayın.",
    ];
  return satirlar.join("\n");
}

// ═══════════════════════════════════════════════════════════════════════════
// 📍 DURUM SATIRI — Durumlar yüzeyinin metinleri (YUZ-3.5 · UYM-DRM-A02)
//
//   Satırın etiketi Projenin adıdır ve katalogdan gelmez. Gri açıklama kaydın
//   tarihini ve sıradaki işi kaynakta yazıldığı biçimde taşır; ipucu kaydın
//   bütün başlık alanlarını ve kaynağın tam konumunu verir. Yazılmamış bir alan
//   uydurulmaz, eksik olduğu söylenir.
// ═══════════════════════════════════════════════════════════════════════════

/** Durum satırının gri açıklaması: kaydın tarihi ve sıradaki iş. */
export function durumAciklamasi(tarih: string, sıradaki: string): string {
  return [
    tarih.trim() || yuzeyMetni("tarih yazılmamış", "no date written"),
    sıradaki.trim() || yuzeyMetni("sıradaki iş yazılmamış", "no next step written"),
  ].join(" · ");
}

/** Durum satırının ipucu metni: kaydın başlık alanları, Projenin adı ve kaynağın tam konumu. */
export function durumIpucu(p: {
  proje: string;
  kod: string;
  tarih: string;
  oturum: string;
  neredeyiz: string;
  sıradaki: string;
  dosya: string;
  satir: number;
}): string {
  const en = yuzeyDili === "en";
  const yok = en ? "not written" : "yazılmamış";
  const kimlik = p.kod.trim() || (en ? "DurumKaydı without a kod" : "kimliksiz durum kaydı");
  const oturum = p.oturum.trim();
  // İPUCU DÜZ METİNDİR. Panel ipucunu satırın `title` niteliğine yazar ve orada
  // biçim işaretleri çizilmez, olduğu gibi görünür; bu yüzden vurgu işareti kullanılmaz.
  const satirlar = en
    ? [
      `${p.proje} · DurumKaydı ${kimlik}`,
      `tarih: ${p.tarih.trim() || yok}${oturum ? ` · oturum: ${oturum}` : ""}`,
      "",
      `neredeyiz: ${p.neredeyiz.trim() || yok}`,
      `sıradaki: ${p.sıradaki.trim() || yok}`,
      "",
      `Source: ${p.dosya}:${p.satir}`,
      "Select this row to open the status record at its source line. This surface never edits the record.",
    ]
    : [
      `${p.proje} · durum kaydı ${kimlik}`,
      `Tarih: ${p.tarih.trim() || yok}${oturum ? ` · Oturum: ${oturum}` : ""}`,
      "",
      `Neredeyiz: ${p.neredeyiz.trim() || yok}`,
      `Sıradaki: ${p.sıradaki.trim() || yok}`,
      "",
      `Kaynak: ${p.dosya}:${p.satir}`,
      "Durum kaydını kaynağındaki satırda açmak için bu satıra tıklayın. Bu yüzey kaydı düzenlemez.",
    ];
  return satirlar.join("\n");
}

// ═══════════════════════════════════════════════════════════════════════════
// 🗂️ DOSYA KADEMESİ — Proje ile kayıt arasındaki ara satır (VIT-GRAF-A13)
//
//   Founder canlı görünümde altmış iki kaydın tek yığın hâlinde gezilemediğini
//   bildirdi (2026-07-28). Ölçüm onu doğruladı: Gözlemler panelinde tek bir
//   özet satırının altında yüz otuz altı kayıt yığılıyordu. Dosya satırı o
//   yığını böler ve teknoloji simgesine bir ev açar.
// ═══════════════════════════════════════════════════════════════════════════

/** Dosya satırının yanındaki gri açıklama — o dosyada kaç kayıt bulunduğu. */
export function dosyaSatiriAciklamasi(adet: number): string {
  return adet === 1
    ? yuzeyMetni("1 kayıt", "1 record")
    : yuzeyMetni(`${adet} kayıt`, `${adet} records`);
}

/**
 * Dosya satırının ipucu metni. MUTLAK YOL BURADA YAŞAR: etikette dosyanın
 * yalnız adı görünür, çünkü ağaç satırı kesildiğinde her zaman anlamlı olan son
 * kısım kaybolur. Yolun tamamına ihtiyaç duyan kullanıcı onu ipucunda bulur —
 * Onaylar panelinin dosya satırıyla aynı sözleşme.
 */
export function dosyaSatiriIpucu(dosya: string, adet: number): string {
  return yuzeyMetni(
    `Bu dosyada ${adet === 1 ? "bir" : adet} kayıt toplandı.\n\nKaynak: ${dosya}`,
    `${adet === 1 ? "One record was" : `${adet} records were`} collected in this file.\n\nSource: ${dosya}`,
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 📋 PANOYA KOPYALAMA — satırın TAM metni (VIT-GRAF-A13)
//
//   Founder'ın cümlesi şudur: "hatırlatıcı bildirim metinlerini
//   kopyalayamıyorum." Ağaç görünüşlerinde metin seçilemez; kopyalama ancak bir
//   komutla olur. Kopyalanan metin satırın kendisinden daha fazlasını taşır:
//   etiket, gri açıklama, tam gövde, düzeltme önerisi ve TAM DOSYA YOLU satır
//   numarasıyla birlikte iner. Kullanıcı metni başka bir yere yapıştırdığında
//   bağlamı kaybetmez; kaydın nereden geldiği metnin içinde yaşar.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Tek bir kaydın pano bloğu. Blok kendi kendine yeter: ilk satır kullanıcının
 * panelde okuduğu cümledir, son satır kaydın tam kaynağıdır. Aradaki satırlar
 * kanonik tanının hiçbir alanını düşürmez.
 */
export function panoKaydiMetni(p: {
  etiket: string;
  aciklama: string;
  kod: string;
  duzey: string;
  mesaj: string;
  dosya: string;
  satir: number;
  sutun: number;
  oneri?: string;
}): string {
  const satirlar = [
    `${p.etiket} — ${p.aciklama}`,
    yuzeyMetni(`${p.kod} · ${p.duzey} düzeyi`, `${p.kod} · ${p.duzey} severity`),
    p.mesaj.trim(),
  ];
  if (p.oneri?.trim()) satirlar.push(yuzeyMetni(`Ne yapmalı: ${p.oneri.trim()}`, `What to do: ${p.oneri.trim()}`));
  satirlar.push(yuzeyMetni(`Kaynak: ${p.dosya}:${p.satir}:${p.sutun}`, `Source: ${p.dosya}:${p.satir}:${p.sutun}`));
  return satirlar.join("\n");
}

/**
 * Bir Fikir satırının pano bloğu. Fikir bir tanı DEĞİLDİR: düzeyi, sütunu ve
 * düzeltme önerisi yoktur, çünkü kimseden düzeltme istemez. Blok bu yüzden
 * kaydın kendi alanlarını taşır — kimlik, cümle, bekleme sebebi ve tam kaynak.
 */
export function panoFikirMetni(p: {
  kod: string;
  ne: string;
  dönüşTetikleyici: string;
  dosya: string;
  satir: number;
}): string {
  const satirlar = yuzeyDili === "en"
    ? [`${p.kod} — ${p.ne}`, `Awaiting: ${p.dönüşTetikleyici}`, `Source: ${p.dosya}:${p.satir}`]
    : [`${p.kod} — ${p.ne}`, `Dönüş tetikleyicisi: ${p.dönüşTetikleyici}`, `Kaynak: ${p.dosya}:${p.satir}`];
  return satirlar.join("\n");
}

/**
 * Bir grup satırının pano metni: başlık, ardından altındaki her kaydın bloğu.
 * Grup satırı kopyalanınca kullanıcı bütün alt kayıtları tek seferde alır;
 * bloklar boş satırla ayrılır ve hiçbir kayıt elenmez.
 */
export function panoKumeMetni(baslik: string, bloklar: readonly string[]): string {
  return [baslik, "", ...bloklar].join("\n\n").trimEnd();
}

/**
 * Kopyalama komutunun kullanıcıya görünen adı — sağ tık menüsünde okunur.
 *
 * EMOJİ TAŞIMAZ (YUZ-4.2): görüntü yüzleri kaynak düzeyindeki Unicode emoji
 * sözlüğünden bağımsız, kilitli bir işaret setiyle konuşur ve işaret metinsel
 * etiketi ikame edemez. Menü girdisinin simgesini paket bildirimi verir; cümle
 * yalnız ne yapıldığını söyler.
 */
export function panoyaKopyalaBasligi(): string {
  return yuzeyMetni("Satırı panoya kopyala", "Copy row to clipboard");
}

/** Kopyalama başarıyla bittiğinde durum çubuğunda bir süre duran cümle. */
export function panoyaYazildi(satirSayisi: number): string {
  return satirSayisi === 1
    ? yuzeyMetni("Satır panoya kopyalandı.", "Row copied to the clipboard.")
    : yuzeyMetni(`${satirSayisi} satır panoya kopyalandı.`, `${satirSayisi} rows copied to the clipboard.`);
}

/** Kopyalanacak bir satır bulunamadığında gösterilen cümle. */
export function panoyaKopyalanacakSatirYok(): string {
  return yuzeyMetni(
    "Kopyalanacak satır bulunamadı. Kopyalamak istediğiniz satıra sağ tıklayın ve menüden seçin.",
    "No row was found to copy. Right-click the row you want and choose the command from the menu.",
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 📊 DURUM ÇUBUĞU — dört yüzeyin sayısı (VIT-GRAF-A13)
//
//   Founder hükmü 2026-07-28: dört yüzey de durum çubuğunda görünsün, girdi
//   tıklanınca ilgili panel açılsın ve SAYI SIFIRKEN DE KAYBOLMASIN — çünkü
//   sıfır da bir bilgidir ve kullanıcı sayacın çalıştığını görmelidir.
//
//   Metinler burada yaşar, sayılar burada YAŞAMAZ: durum çubuğu kendi taramasını
//   kurmaz ve kendi sayacını tutmaz, panellerin zaten tuttuğu sayıları okur.
// ═══════════════════════════════════════════════════════════════════════════

/** Durum çubuğu girdisinin ipucu cümlesi — hangi yüzey, kaç kayıt, tıklayınca ne olur. */
export function durumCubuguIpucu(
  yuzeyAdi: string, adet: number, eylem: string, kapsam?: SayiKapsami, paylar: readonly ProjePayi[] = [],
): string {
  // PNL-A08: sayının kapsamı adıyla yazılır; çatı kapsamında sayı proje proje dökülür.
  const bas = kapsam ? `Sarmal · ${yuzeyAdi} · ${KAPSAM_METINLERI.kapsamAdi(kapsam)}` : `Sarmal · ${yuzeyAdi}`;
  const sayi = adet === 0
    ? yuzeyMetni(`${bas}: şu anda hiçbir kayıt yok.`, `${bas}: no records right now.`)
    : yuzeyMetni(`${bas}: ${adet === 1 ? "bir" : adet} kayıt.`, `${bas}: ${adet === 1 ? "one record" : `${adet} records`}.`);
  return [sayi, ...(dokulur(kapsam) ? KAPSAM_METINLERI.dokum(paylar) : []), eylem].join("\n");
}

/**
 * Sayının kapsamının adı ve çatı kapsamındaki proje kırılımı (PNL-A08 · HTR-PANEL-KAPSAM-SAYIMI).
 * Aynı sayı bir projenin dosyası açıkken başka, çatıdayken başka çıkar; kullanıcı hangisini gördüğünü
 * yalnız kapsamın adından okuyabilir.
 */
export const KAPSAM_METINLERI = {
  kapsamAdi: (k: SayiKapsami): string => ({
    proje: () => yuzeyMetni(`${k.ad} projesi`, `${k.ad} project`),
    cati: () => yuzeyMetni(`${k.ad} çatısı`, `${k.ad} root`),
    alan: () => yuzeyMetni(`${k.ad} çalışma alanı`, `${k.ad} workspace`),
  })[k.tur](),
  /** Çatı sayısının proje proje dökümü; pay yoksa satır da yoktur. */
  dokum: (paylar: readonly ProjePayi[]): string[] => paylar.length
    ? [yuzeyMetni("Projelere göre:", "By project:"), ...paylar.map((p) => `  ${p.ad}: ${p.adet}`)]
    : [],
} as const;

/** Durum çubuğunda görünen yüzeylerin adları ve tıklama vaadi. */
export const DURUM_CUBUGU_METINLERI = {
  get sorunlar(): { ad: string; eylem: string } { return { ad: yuzeyMetni("Sorunlar", "Problems"), eylem: yuzeyMetni("Tıklayınca Problems paneli açılır.", "Select to open the Problems panel.") }; },
  get gözlemler(): { ad: string; eylem: string } { return { ad: yuzeyMetni("Gözlemler", "Observations"), eylem: yuzeyMetni("Tıklayınca Gözlemler paneli açılır.", "Select to open the Observations panel.") }; },
  get hatırlatıcılar(): { ad: string; eylem: string } { return { ad: yuzeyMetni("Hatırlatıcılar", "Reminders"), eylem: yuzeyMetni("Tıklayınca Hatırlatıcılar paneli açılır.", "Select to open the Reminders panel.") }; },
  get fikirler(): { ad: string; eylem: string } { return { ad: yuzeyMetni("Fikirler", "Ideas"), eylem: yuzeyMetni("Tıklayınca Fikirler paneli açılır.", "Select to open the Ideas panel.") }; },
  get onayPaneli(): { ad: string; eylem: string } { return { ad: yuzeyMetni("Onaylar", "Approvals"), eylem: yuzeyMetni("Tıklayınca Onaylar paneli açılır.", "Select to open the Approvals panel.") }; },
  /** PNL-A08: Sorunlar paneline gönderim kapalıyken VS Code'un kendi sayacı Sarmal tanılarını saymaz; bu girdi sayar. */
  get sinyaller(): { ad: string; eylem: string } {
    return {
      ad: yuzeyMetni("Dur ve Dikkat sinyalleri", "Stop and Caution signals"),
      eylem: yuzeyMetni(
        "Tıklayınca Sinyaller sekmesi açılır. Sorunlar paneline gönderim kapalı olduğu için bu sayıyı VS Code'un kendi sayacı göstermez.",
        "Select to open the Signals tab. Sending to the Problems panel is off, so VS Code's own counter does not show this number."),
    };
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 🪧 TABAN KANON İŞARETİ (EKL-F6-A04) — sessiz düşüşün sonu
//
//   Kanon kaydı bulunamadığında eklenti gömülü taban kanonla çalışır. Bu durum
//   kullanıcıdan gizlenemez, çünkü renkler ve ipuçları çalışmaya devam ettiği
//   için kullanıcı gördüğü tip sisteminin kendi projesine ait olduğunu sanır.
//   İşaret durum çubuğunda yaşar: görünür fakat işi kesmez ve kanon bulunduğu
//   anda kendiliğinden kaybolur.
// ═══════════════════════════════════════════════════════════════════════════

export const TABAN_KANON_METINLERI = {
  /** Durum çubuğu girdisinin kendisi — ikon codicon ailesindendir. */
  get cubukMetni(): string {
    // Bilgi durumu: uyarı simgesi yok (sarı zemin yalnız gerçek sorunda — atlandiMetni).
    return yuzeyMetni("Sarmal · gömülü kanon", "Sarmal · built-in canon");
  },
  /**
   * İpucu sebebi ve çözümü tam cümlelerle söyler. EKL-F6-A09: çözüm artık kanon
   * işaretçisidir; kanon kaydını projeye kopyalama önerisi, ilk kanon
   * güncellemesinde bayatlayan ve BKM-DNT-A15 ile terk edilmiş çözüm olduğu için kalktı.
   */
  cubukIpucu(belgeYolu?: string): string {
    const ozet = yuzeyMetni(
      "Bu klasörde tip kaydı yok; eklentinin gömülü kanonu kullanılıyor.",
      "This folder has no type record; the extension's built-in canon is in use.");
    const baslik = yuzeyMetni(
      "Bu projede tip sistemi kaydı da kanon işaretçisi de bulunamadı; Sarmal eklentinin kendi kanon kopyasıyla çalışıyor ve tam proje denetimi de bu kopyayla koşuyor.",
      "Neither a type system record nor a canon pointer was found for this project, so Sarmal is running on the extension's own canon copy, and the full project check runs on that copy as well.");
    const cozum = yuzeyMetni(
      "Projenin kendi kanonunu göstermek için komut paletinden Sarmal: Kanon İşaretçisini Yaz komutunu çalıştırın; komut, çalışma alanında bulduğu Sarmal kanon kökünün adresini projenin oz/siniflama/isaretci.json dosyasına yazar. Bu işarete tıklamak da aynı komutu çalıştırır.",
      "To show the project's own canon, run Sarmal: Write Canon Pointer from the command palette; the command writes the address of the Sarmal canon root it finds in the workspace into the project's oz/siniflama/isaretci.json file. Clicking this indicator runs the same command.");
    const belge = belgeYolu
      ? yuzeyMetni(`Son ölçüm şu belge için yapıldı: ${belgeYolu}`, `The latest measurement was taken for this document: ${belgeYolu}`)
      : undefined;
    return [ozet, baslik, cozum, belge].filter((s): s is string => Boolean(s)).join("\n");
  },
  /** EKL-F6-A09: tam proje denetiminin hiç koşmadığı hâlin durum çubuğu metni. */
  get atlandiMetni(): string {
    return `$(warning) ${yuzeyMetni("Sarmal: tam denetim koşmadı", "Sarmal: full check did not run")}`;
  },
  /** Sebep, sonuç ve çözüm tam cümlelerle; kökler adıyla söylenir. */
  atlandiIpucu(kokler: readonly string[]): string {
    const liste = kokler.join(", ");
    const baslik = yuzeyMetni(
      `Şu kökte tip sistemi kaydı bulunamadığı ve eklentinin kendi kanon kopyası da okunamadığı için tam proje denetimi koşmadı: ${liste}.`,
      `The full project check did not run for this root because no type system record was found and the extension's own canon copy could not be read either: ${liste}.`);
    const sonuc = yuzeyMetni(
      "Kırık atıf, disk mutabakatı ve bağımlılık grafı tanıları bu kökte üretilmiyor; panelin boş görünmesi ağacın temiz olduğu anlamına gelmez.",
      "Broken reference, disk reconciliation and dependency graph diagnostics are not produced for this root, so an empty panel does not mean the tree is clean.");
    const cozum = yuzeyMetni(
      "Eklentiyi yeniden kurmak kanon kopyasını geri getirir; çalışma alanında bir Sarmal kanon kökü varsa Sarmal: Kanon İşaretçisini Yaz komutu da denetimi geri açar. Komut satırındaki sarmal denetle komutu ise tam hükmü her durumda verir.",
      "Reinstalling the extension restores the canon copy, and if the workspace holds a Sarmal canon root, Sarmal: Write Canon Pointer also brings the check back. The sarmal denetle command on the command line gives the full verdict in every case.");
    return [baslik, sonuc, cozum].join("\n");
  },
  /**
   * MGZ-A04: tam denetimi bir hatayla yarıda kalan köklerin ipucu. Sebep
   * kanonsuzluk değil çöküş olduğu için kanon onarımı önerilmez; kök ve hatanın
   * iletisi adıyla söylenir, hatanın tamamını gösteren yol gösterilir. Birden
   * çok kök çöktüğünde cümleler çoğul kurulur. `sonucuAtla` kanonsuz kökün
   * ipucuyla birlikte basılırken verilir: sonuç cümlesi orada zaten yazılıdır
   * ve birleşik ipucunda ikinci kez geçmez.
   */
  coktuIpucu(coken: readonly { readonly kok: string; readonly hata: string }[], sonucuAtla = false): string {
    const liste = coken.map((c) => `${c.kok} (${c.hata})`).join("; ");
    const cogul = coken.length > 1;
    const baslik = cogul
      ? yuzeyMetni(
        `Şu köklerde tam proje denetimi birer hata yüzünden yarıda kaldığı için koşmadı: ${liste}.`,
        `The full project check did not run for these roots because each one stopped with an error: ${liste}.`)
      : yuzeyMetni(
        `Şu kökte tam proje denetimi bir hata yüzünden yarıda kaldığı için koşmadı: ${liste}.`,
        `The full project check did not run for this root because it stopped with an error: ${liste}.`);
    const sonuc = cogul
      ? yuzeyMetni(
        "Kırık atıf, disk mutabakatı ve bağımlılık grafı tanıları bu köklerde üretilmiyor; panelin boş görünmesi ağacın temiz olduğu anlamına gelmez.",
        "Broken reference, disk reconciliation and dependency graph diagnostics are not produced for these roots, so an empty panel does not mean the tree is clean.")
      : yuzeyMetni(
        "Kırık atıf, disk mutabakatı ve bağımlılık grafı tanıları bu kökte üretilmiyor; panelin boş görünmesi ağacın temiz olduğu anlamına gelmez.",
        "Broken reference, disk reconciliation and dependency graph diagnostics are not produced for this root, so an empty panel does not mean the tree is clean.");
    const cozum = cogul
      ? yuzeyMetni(
        "Hatalar Sarmal Performans çıktı kanalına da yazıldı. Komut satırındaki sarmal denetle komutu her kökte hatanın tamamını gösterir; hatalar giderildiğinde bir sonraki denetim turu bu işareti kendiliğinden kaldırır.",
        "The errors were also written to the Sarmal Performance output channel. The sarmal denetle command on the command line shows the complete error for each of these roots, and once the errors are fixed the next check run removes this indicator by itself.")
      : yuzeyMetni(
        "Hata Sarmal Performans çıktı kanalına da yazıldı. Komut satırındaki sarmal denetle komutu aynı kökte hatanın tamamını gösterir; hata giderildiğinde bir sonraki denetim turu bu işareti kendiliğinden kaldırır.",
        "The error was also written to the Sarmal Performance output channel. The sarmal denetle command on the command line shows the complete error for the same root, and once the error is fixed the next check run removes this indicator by itself.");
    return [baslik, ...(sonucuAtla ? [] : [sonuc]), cozum].join("\n");
  },
  /**
   * MGZ-A12: tam denetimi kırık dosyalar dışarıda bırakılarak EKSİK koşan
   * köklerin ipucu. Sebep ne kanonsuzluk ne çöküştür; kökün kendi dosyası söz
   * dizimi hatasıyla ayrıştırılamamış ve turdan düşürülmüştür. Sonuç cümlesi
   * ötekilerden farklıdır: öteki dosyaların çapraz tanıları ÜRETİLMİŞTİR,
   * eksik olan kırık dosyanın ilan ettiği kodlar ile kenarlardır; ona atıf
   * veren satırlar bu yüzden kırık atıf görünebilir. Onarım dosyanın
   * kendisidir ve Sorunlar panelindeki söz dizimi tanısı yerini gösterir.
   */
  eksikIpucu(eksik: readonly { readonly kok: string; readonly dosyalar: readonly string[] }[]): string {
    const liste = eksik.map((e) => `${e.kok} (${e.dosyalar.join(", ")})`).join("; ");
    const cogul = eksik.length > 1;
    const baslik = cogul
      ? yuzeyMetni(
        `Şu köklerde tam proje denetimi eksik koştu, çünkü söz dizimi hatası taşıyan şu dosyalar ayrıştırılamadı ve tur dışında bırakıldı: ${liste}.`,
        `The full project check ran incompletely for these roots because the following files could not be parsed due to a syntax error and were left out of the run: ${liste}.`)
      : yuzeyMetni(
        `Şu kökte tam proje denetimi eksik koştu, çünkü söz dizimi hatası taşıyan şu dosya ayrıştırılamadı ve tur dışında bırakıldı: ${liste}.`,
        `The full project check ran incompletely for this root because the following file could not be parsed due to a syntax error and was left out of the run: ${liste}.`);
    const sonuc = yuzeyMetni(
      "Öteki dosyaların kırık atıf, disk mutabakatı ve bağımlılık grafı tanıları üretildi; kırık dosyanın ilan ettiği kodlar ve kenarlar ise bu turda yoktur, dolayısıyla ona atıf veren satırlar kırık atıf görünebilir ve panel o dosya için eksik konuşur.",
      "Broken reference, disk reconciliation and dependency graph diagnostics were produced for the other files; the codes and edges declared by the broken file are missing from this run, so lines that refer to it may show as broken references and the panel speaks incompletely about that file.");
    const cozum = yuzeyMetni(
      "Kırık dosyanın söz dizimi tanısı Sorunlar panelinde yerini gösterir; dosya onarıldığında bir sonraki denetim turu bu işareti kendiliğinden kaldırır.",
      "The syntax diagnostic of the broken file in the Problems panel points to the spot; once the file is repaired the next check run removes this indicator by itself.");
    return [baslik, sonuc, cozum].join("\n");
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// KISITLI MOD (MGZ-A08) — HTR-KISITLI-MODDA-EKLENTI-SESSIZ
//
//   Güvenilmeyen klasörde Sarmal yalnız dili tanır ve renklendirir; kapalı
//   kalanı ve güvenmenin yolunu TEK cümle söyler. Aynı cümle hem durum
//   çubuğu işaretinin ipucunda hem kısıtlı modda çağrılan bir komutun
//   iletisinde basılır; iki bağlamda da anlamlı kalsın diye cümle bir tıklama
//   yerini değil, güvenin verildiği iki yeri (Kısıtlı Mod şeridi ve Sarmal
//   işareti) anar. Sol şeritteki Sarmal simgesinin açtığı karşılama görünümü
//   (MGZ-A08) aynı durumu birkaç paragrafla anlatır ve Klasöre Güven düğmesini
//   taşır.
// ═══════════════════════════════════════════════════════════════════════════

export const KISITLI_MOD_METINLERI = {
  /** Durum çubuğu girdisi — kalkan simgesi VS Code'un kendi kısıtlı mod simgesidir. */
  get cubukMetni(): string {
    return `$(shield) ${yuzeyMetni("Sarmal: kısıtlı mod", "Sarmal: Restricted Mode")}`;
  },
  /** Kapalı kalanı ve güvenmenin yolunu söyleyen tek cümle. */
  get ipucu(): string {
    return yuzeyMetni(
      "Bu klasöre güvenilmediği için Sarmal yalnız .sar dosyalarını tanıyıp renklendiriyor; denetim ve Sarmal panelleri, Kısıtlı Mod şeridinden ya da Sarmal işaretinden klasöre güvendiğiniz anda pencere yeniden yüklenmeden açılır.",
      "Because this folder is not trusted, Sarmal only recognizes and colors .sar files; validation and the Sarmal panels turn on without reloading the window as soon as you trust the folder from the Restricted Mode banner or the Sarmal indicator.");
  },
  /** Kısıtlı modda çağrılan komutun iletisindeki düğme — VS Code'un güven ekranını açar. */
  get guvenDugmesi(): string {
    return yuzeyMetni("Klasöre Güven", "Trust Folder");
  },
  /**
   * MGZ-A08 · Kısıtlı modda sol şeritteki Sarmal simgesinin açtığı karşılama
   * görünümünün içeriği. VS Code bu içeriği sağlayıcısı olmayan görünümde
   * bildirimden okur (`viewsWelcome`), dolayısıyla iki yerelleştirme dosyası bu
   * değeri birebir aynalar ve kisitli-mod nöbeti eşitliği iki dilde ölçer. Her
   * satır ayrı bir paragraftır; kendi satırında duran komut bağlantısını VS Code
   * düğme olarak çizer ve düğme, durum çubuğu işaretiyle aynı güven ekranını açar.
   */
  karsilama(guvenKomutu: string): string {
    return [
      yuzeyMetni(
        "Bu klasöre güvenilmediği için Sarmal yalnız .sar dosyalarını tanıyıp renklendiriyor.",
        "Because this folder is not trusted, Sarmal only recognizes and colors .sar files."),
      yuzeyMetni(
        "Denetim diski taradığı ve süreç başlatabildiği için kapalıdır; bu yüzden Sorunlar panelinde Sarmal tanısı görünmez ve Sarmal panelleri açılmaz.",
        "Validation is off because it scans the disk and can start processes, so no Sarmal diagnostics appear in the Problems panel and the Sarmal panels do not open."),
      yuzeyMetni(
        "Klasöre güvendiğiniz anda denetim ve paneller pencere yeniden yüklenmeden açılır.",
        "As soon as you trust the folder, validation and the panels turn on without reloading the window."),
      `[${this.guvenDugmesi}](command:${guvenKomutu})`,
    ].join("\n");
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// KANON İŞARETÇİSİ KOMUTU (EKL-F6-A09) — HTR-TABAN-KANON-IPUCU-ESKI-COZUM-ONERIYOR
//
//   Komutun her sonucu kullanıcıya tam cümleyle söylenir: yazıldıysa hangi
//   dosyanın hangi kanonu gösterdiği, yazılmadıysa neden yazılmadığı. Sürüme
//   bağlı eklenti klasörü işaretçiye yazılmadığı için o hâlde eklentinin kendi
//   kanonuyla zaten çalışıldığı ve işaretçiye gerek olmadığı söylenir.
// ═══════════════════════════════════════════════════════════════════════════

export const KANON_ISARETCISI_METINLERI = {
  /** Birden çok aday proje varken seçim kutusunun başlığı. */
  get secimBasligi(): string {
    return yuzeyMetni("Kanon işaretçisinin yazılacağı projeyi seçin", "Choose the project that should receive the canon pointer");
  },
  /** İşaretçiye muhtaç hiçbir proje yok. */
  get hedefYok(): string {
    return yuzeyMetni(
      "Kanon işaretçisine ihtiyaç duyan bir Sarmal projesi bulunamadı; açık projelerin her biri kanonunu zaten buluyor ya da çalışma alanında *_anadizin.sar ilanı taşıyan bir proje yok.",
      "No Sarmal project needs a canon pointer: every open project already finds its canon, or the workspace holds no project with a *_anadizin.sar declaration.");
  },
  /** İşaretçi yazıldı. */
  yazildi(isaretciYolu: string, kanonKoku: string): string {
    return yuzeyMetni(
      `Kanon işaretçisi yazıldı: ${isaretciYolu} dosyası artık ${kanonKoku} kökündeki kanonu gösteriyor ve tam denetim bu kanonla yeniden koşuyor.`,
      `Canon pointer written: ${isaretciYolu} now points to the canon at ${kanonKoku}, and the full check runs again against that canon.`);
  },
  /** Hedef kanonunu zaten buluyor. */
  gereksiz(proje: string): string {
    return yuzeyMetni(
      `${proje} projesi kanonunu zaten buluyor; kendi tip sistemi kaydı ya da geçerli bir kanon işaretçisi olduğu için yeni bir işaretçiye gerek yok.`,
      `${proje} already finds its canon through its own type system record or a valid canon pointer, so no new pointer is needed.`);
  },
  /** Kullanılabilir kanon kökü yok; eklentinin kendi kanonu zaten çalışıyor. */
  get eklentiKanonu(): string {
    return yuzeyMetni(
      "Çalışma alanında işaretçinin gösterebileceği bir Sarmal kanon kökü bulunamadı; eklenti kendi kanon kopyasıyla zaten çalışıyor ve işaretçiye gerek yok. Sürüme göre adı değişen eklenti klasörü işaretçiye asla yazılmaz, çünkü eklenti güncellendiğinde o adres kırılır.",
      "No Sarmal canon root that a pointer could point to was found in the workspace; the extension already runs on its own canon copy, so no pointer is needed. The extension folder, whose name changes with every version, is never written into a pointer because that address breaks when the extension updates.");
  },
  /** Hedefte raf yok; ilansız klasör doğmasın diye yazılmadı. */
  rafYok(proje: string): string {
    return yuzeyMetni(
      `${proje} projesinde oz/siniflama klasörü yok; işaretçi ilan edilmemiş bir klasör doğurmasın diye yazılmadı. Giriş dosyası bu klasörü ilan ediyorsa önce İskeleti Kur komutuyla klasörü oluşturun, ilan etmiyorsa önce ilanı yazın.`,
      `${proje} has no oz/siniflama folder, so the pointer was not written to avoid creating an undeclared folder. If the entry file declares this folder, create it first with the Build Scaffold command; otherwise add the declaration first.`);
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// KURULU PAKET BAYATLIĞI (EKL-F6-A11) — HTR-SURUM-DAMGASI-TUZAGI
//
//   Geliştirme çalışma alanında kurulu eklenti depodaki paket bildiriminden
//   gerideyse durum çubuğunda bir uyarı belirir. Bildirimler yüzeyi seçilmedi,
//   çünkü o yüzeydeki her kayıt kanonik bir tanı kimliği ister ve bu kimlik bir
//   kanon maddesi olmadan doğamaz (BKM-DNT-A12 koşu kaydı). Açılış iletisi de
//   seçilmedi, çünkü ürünle ilk karşılaşma bir kutu olmamalıdır (VIT-KIMLIK-A04);
//   emsal taban kanon işaretidir.
// ═══════════════════════════════════════════════════════════════════════════

export const SURUM_TAZELIGI_METINLERI = {
  /** Durum çubuğu girdisinin kendisi — ikon codicon ailesindendir. */
  get cubukMetni(): string {
    return `$(warning) ${yuzeyMetni("Sarmal: kurulu paket bayat", "Sarmal: installed package is stale")}`;
  },
  /** İpucu iki sürümü, sebebi ve çözümü tam cümlelerle söyler. */
  cubukIpucu(satir: string, kuruluSurum: string, depoSurumu: string): string {
    const baslik = yuzeyMetni(satir,
      `The installed extension runs version ${kuruluSurum}, while the package manifest in the repository is at ${depoSurumu};`
      + " because the installed package is stale, what you see in the panels may not reflect the source as it is today."
      + " Do not treat panel output as the verdict of the source until the package is reinstalled.");
    const cozum = yuzeyMetni(
      "Paketi yeniden kurmak için depo kökünde node urun/eklenti/arac/kur.mjs komutunu koştur ve ardından pencereyi yenile.",
      "To reinstall, run node urun/eklenti/arac/kur.mjs from the repository root and then reload the window.");
    return `${baslik}\n${cozum}`;
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 📬 ONAYLAR PANELİ — Founder onayı bekleyen kapıların panel metinleri
//
//   Kapı kayıtları motorun tanı akışından gelmez; onay tarayıcısından gelir.
//   Metinleri yine de bu katalogda yaşar, çünkü çevrilecek tek dosya budur ve
//   panel sağlayıcısına gömülen bir şablon dizesi ikinci bir metin evreni açar.
//
//   AŞAĞIDAKİ İKİ SINIR İŞARETİ BİR NÖBETİN ERİŞİMİDİR, süs değildir. Emoji
//   nöbeti (`onay-yuzeyleri.test.ts`) bu iki işaret arasındaki HER dizgiyi
//   süpürür; elle seçilmiş bir liste tutmaz. Gerekçe ölçülmüştür: adı yüzeyin
//   tamamını iddia eden fakat erişimi elle sayılmış birkaç metinle sınırlı olan
//   bir nöbet, ertesi gün eklenen metni yeşilden geçirir ve iddiasını yalanlar.
//   Buraya yeni bir onay metni eklendiğinde nöbet onu kendiliğinden kapsar.
// ═══════════════════════════════════════════════════════════════════════════
// NÖBET-SINIRI: ONAY-YÜZEYİ-METİNLERİ BAŞLANGIÇ

/** Dosya satırının yanındaki gri açıklama — o dosyada kaç kapı beklediği. */
export function onayDosyaAciklamasi(adet: number, proje?: string): string {
  const sayi = adet === 1
    ? yuzeyMetni("1 kapı", "1 gate")
    : yuzeyMetni(`${adet} kapı`, `${adet} gates`);
  // PROJE ADI SAYININ ÖNÜNDE DURUR ve bu bilinçlidir: satır kesildiğinde önce
  // sonu kaybolur, dolayısıyla dar panelde kaybolması gereken sayı, kalması
  // gereken ise aidiyettir. Proje çözülemezse satır yalnız sayıyı söyler;
  // uydurma bir ad basılmaz.
  return proje ? `${proje} · ${sayi}` : sayi;
}

/**
 * Dosya satırının ipucu metni. MUTLAK YOL BURADA YAŞAR: etikette dosyanın
 * yalnız adı görünür, çünkü ağaç satırı kesildiğinde her zaman anlamlı olan
 * son kısım kaybolur (Founder canlı bulgusu 2026-07-28, Bildirimler panelinde
 * ölçüldü). Yolun tamamına ihtiyaç duyan kullanıcı onu ipucunda bulur.
 */
export function onayDosyaIpucu(dosya: string, adet: number): string {
  return yuzeyMetni(
    `Bu dosyada ${adet === 1 ? "bir" : adet} kapı kararını bekliyor.\n\nKaynak: ${dosya}`,
    `${adet === 1 ? "One gate is" : `${adet} gates are`} awaiting a decision in this file.\n\nSource: ${dosya}`,
  );
}

/**
 * Tek bir kapının ağaç etiketi: önce kapının kimliği, sonra Adımın amacı.
 * Kimlik burada öne alınır, çünkü kullanıcı kararı kimliğe göre arar ve
 * kimliği kararın kaydında yeniden görür; amaç cümlesi kimliği tamamlar.
 */
export function onayKapiEtiketi(kod: string, ne: string): string {
  const amac = yolusuzlastir(ne).trim();
  const tam = amac ? `${kod} — ${amac}` : yuzeyMetni(`${kod} — amacı yazılmamış Adım`, `${kod} — Adım with no stated purpose`);
  return tam.length > 120 ? `${tam.slice(0, 117)}…` : tam;
}

/** Kapı satırının yanındaki gri açıklama — dosya adı ve satır numarası. */
export function onayKapiAciklamasi(dosyaAdi: string, satir: number): string {
  return `${dosyaAdi}:${satir}`;
}

/**
 * Kapının ipucu metni. Kararı vermek için gereken her şey burada durur: kapının
 * kimliği, Adımın amacı, onayı şart koşan kabul ölçütü ve kaynağın tam konumu.
 * Kullanıcı dosyayı açmadan neye karar vereceğini okur.
 */
export function onayKapiIpucu(p: {
  kod: string;
  ne: string;
  olcut: string;
  dosya: string;
  satir: number;
}): string {
  return yuzeyMetni(
    [`**${p.kod}** kararınızı bekliyor.`, "", p.ne ? `**Adımın amacı:** ${p.ne}` : "**Adımın amacı:** yazılmamış.", "", `**Onay isteyen ölçüt:**\n> ${p.olcut}`, "", `Kaynak: ${p.dosya}:${p.satir}`, "", "Tek tıkla bu satır açılır ve Adım kaynağında önizleme sekmesinde gösterilir; odak panelde kalır. Hemen altında panelin kendi gerekçe kutusu açılır, onun altında da üç karar satırı durur: onayla, şerhle onayla ya da reddet."].join("\n"),
    [`**${p.kod}** is awaiting a decision.`, "", p.ne ? `**Adım purpose:** ${p.ne}` : "**Adım purpose:** not stated.", "", `**Criterion requiring approval:**\n> ${p.olcut}`, "", `Source: ${p.dosya}:${p.satir}`, "", "Select this row to open it and show the Adım's source in a preview tab while focus remains in the panel. The panel's rationale box appears directly below it, followed by three decision rows: approve, approve with note, or reject."].join("\n"),
  );
}

/**
 * Karar satırının ipucu metni. Bu satırların bugüne kadar HİÇ ipucu yoktu:
 * kullanıcı kapı satırının "kararın sorulur" vaadini okuyup tıklıyor, altında
 * ipucusuz satırlar buluyordu (ölçülmüş Kusur 5). Her satır artık ne yapacağını,
 * not isteyip istemediğini ve kaydın nereye yazıldığını kendisi söyler.
 *
 * METİN YENİ YERLEŞİMİ ANLATIR (Founder ekran görüntüsü 2026-07-29): gerekçe
 * kutusu kapının hemen altında, ÜÇ SEÇENEĞİN ÜSTÜNDE durur ve üçünün ORTAK
 * girdisidir. Artık hiçbir aşamada pencerenin tepesinde bir giriş kutusu açılmaz.
 */
export function onayKararIpucu(p: {
  kod: string; damga: string; notIster: boolean;
}): string {
  const notTr = p.notIster
    ? "Gerekçeyi bu satırın hemen ÜSTÜNDEKİ kutuya, panelin içinde yazarsın ve " +
      "gerekçe zorunludur; kutu boşken bu satır hiçbir şey yazmaz. Kapı açılınca " +
      "imleç kutuya kendiliğinden gelir; Escape ya da Shift+Tab seni kutudan " +
      "çıkarıp kapı satırına döndürür (kapı açık kalır, yazdığın durur), kapı " +
      "satırındaki ikinci Escape ise kapıyı kapatır. Hiçbiri kayıt yazmaz. "
    : "Ek bir soru sorulmaz. Üstteki kutuda yazılmış bir gerekçe varsa bu satır " +
      "yine de yazmaz ve seni uyarır; gerekçeli onay için şerh satırını seç. ";
  const notEn = p.notIster
    ? "Write the required rationale in the box immediately ABOVE this row, inside the panel. This row writes nothing while the box is empty. When the gate opens, focus moves to the box. Escape or Shift+Tab returns to the gate row without writing or discarding text; a second Escape on the gate row closes it. "
    : "No additional question is asked. If the box above contains a rationale, this row writes nothing and warns you; choose the noted-approval row instead. ";
  return yuzeyMetni(
    `**${p.kod}** kapısına "${p.damga}" hükmünü yazar. ${notTr}Karar, Adımın kendi satırına \`onay: "${p.damga} — tarih"\` kaydı olarak işlenir ve ancak kayıt diskten geri okunduktan sonra başarı bildirilir.`,
    `Writes the "${p.damga}" ruling to gate **${p.kod}**. ${notEn}The decision is written to the Adım's own row as \`onay: "${p.damga} — YYYY-MM-DD"\` and success is reported only after the record is read back from disk.`,
  );
}

/**
 * Bağlam kopyalama satırının etiketi ve ipucu (VIT-POSTA-A04). Founder canlı
 * bulgusu 2026-08-04: kapı satırları düğme öğesiyle basıldığı için panel metni
 * seçilemiyor ve Kopyala boş seçim üzerinde sessizce hiçbir şey yapmıyordu.
 * Asıl niyet kapının bağlamını karar için asistan sohbetine taşımaktı; her kapı
 * bu yüzden açık bir kopyalama eylemi taşır.
 */
export function onayKopyaEtiketi(): string {
  return yuzeyMetni("Bağlamı kopyala", "Copy context");
}

export function onayKopyaIpucu(kod: string): string {
  return yuzeyMetni(
    `**${kod}** kapısının tam bağlamını (kimlik, kaynak konumu, Adımın durumu, amacı ve onay isteyen ölçüt) panoya kopyalar. Hiçbir karar yazmaz; kopyaladığın bloğu karar vermek için asistan sohbetine ya da başka bir yere yapıştırabilirsin.`,
    `Copies the full context of gate **${kod}** (identity, source location, the Adım's durum, its purpose and the criterion requiring approval) to the clipboard. It writes no decision; paste the copied block into an assistant chat or anywhere else to reason about it.`,
  );
}

/**
 * Panoya yazılan bağlam bloğu. Blok okunurdur ve tam cümlelidir: kapının
 * kimliği, kaynak konumu, Adımın durumu, amacı ve onay isteyen ölçüt. Koşu ve
 * onay tarihçesi panelin defterinde YAŞAMAZ (onay kaydı yazılmış Adım kuyruğa
 * hiç girmez); blok bu yüzden var olmayan bir tarihçe uydurmaz.
 */
export function onayKapiBaglami(p: {
  kod: string; ne: string; olcut: string; dosya: string; satir: number; durum: string;
}): string {
  return yuzeyMetni(
    [
      `${p.kod} kapısı Founder kararını bekliyor.`,
      `Kaynak konumu: ${p.dosya}:${p.satir}`,
      `Adımın durumu: ${p.durum}`,
      p.ne ? `Adımın amacı: ${p.ne}` : "Adımın amacı kaynakta yazılmamış.",
      `Onay isteyen kabul ölçütü: ${p.olcut}`,
    ].join("\n"),
    [
      `Gate ${p.kod} is awaiting the Founder's decision.`,
      `Source location: ${p.dosya}:${p.satir}`,
      `Adım durum: ${p.durum}`,
      p.ne ? `Adım purpose: ${p.ne}` : "The Adım's purpose is not stated in the source.",
      `Acceptance criterion requiring approval: ${p.olcut}`,
    ].join("\n"),
  );
}

/** Kopyalama bildirimi. Kapının KODU geçer: kullanıcı hangi kapıyı taşıdığını görür. */
export function onayBaglamKopyalandi(kod: string): string {
  return yuzeyMetni(
    `${kod} kapısının bağlamı panoya kopyalandı.`,
    `The context of gate ${kod} was copied to the clipboard.`,
  );
}

/** Kapı defterden düşmüşse panoya hiçbir şey yazılmaz ve sebep açıkça söylenir. */
export function onayBaglamKapiYok(kod: string): string {
  return yuzeyMetni(
    `${kod} kapısının bağlamı kopyalanamadı, çünkü kapı panelin defterinde artık bulunmuyor; bu arada karara bağlanmış olabilir. Panoya hiçbir şey yazılmadı.`,
    `The context of gate ${kod} could not be copied because the gate is no longer in the panel's ledger; it may have been decided meanwhile. Nothing was written to the clipboard.`,
  );
}

/** Panel başlığındaki sayı rozetinin ipucu cümlesi. */
/**
 * Hatırlatıcılar panelinin sayı rozetindeki ipucu.
 *
 * Rozetler bilerek AYNI biçimde konuşur: sayı ile o sayının neyi saydığı. Founder
 * dört panelin sayısını bir arada okur ve dördü farklı cümle kurarsa okuma her
 * seferinde yeniden öğrenilir.
 */
export function hatirlaticiRozetIpucu(adet: number): string {
  return adet === 1
    ? yuzeyMetni("Bir açık hatırlatıcı var.", "One open reminder.")
    : yuzeyMetni(`${adet} açık hatırlatıcı var.`, `${adet} open reminders.`);
}

/** Gözlemler panelinin sayı rozetindeki ipucu. */
export function gozlemRozetIpucu(adet: number): string {
  return adet === 1
    ? yuzeyMetni("Bir gözlem var.", "One observation.")
    : yuzeyMetni(`${adet} gözlem var.`, `${adet} observations.`);
}

/** Fikirler panelinin sayı rozetindeki ipucu. */
export function fikirRozetIpucu(adet: number): string {
  return adet === 1
    ? yuzeyMetni("Bir fikir var.", "One idea.")
    : yuzeyMetni(`${adet} fikir var.`, `${adet} ideas.`);
}

/** Fikirler panelindeki proje satırının gri açıklaması. */
export function fikirProjeAciklamasi(adet: number): string {
  return adet === 1
    ? yuzeyMetni("1 fikir", "1 idea")
    : yuzeyMetni(`${adet} fikir`, `${adet} ideas`);
}

/** Fikirler panelindeki proje satırının ipucu metni. */
export function fikirProjeIpucu(ad: string, kod: string, adet: number): string {
  const sayi = adet === 1
    ? yuzeyMetni("1 fikir", "1 idea")
    : yuzeyMetni(`${adet} fikir`, `${adet} ideas`);
  return yuzeyMetni(
    `**${ad}** · \`${kod}\`\n\nBu projede ${sayi} bekliyor.`,
    `**${ad}** · \`${kod}\`\n\nThis project holds ${sayi}.`,
  );
}

export function onayRozetIpucu(adet: number): string {
  return adet === 1
    ? yuzeyMetni("Bir kapı kararını bekliyor.", "One gate is awaiting a decision.")
    : yuzeyMetni(`${adet} kapı kararını bekliyor.`, `${adet} gates are awaiting a decision.`);
}

/**
 * KAPI SATIRININ komutunun kullanıcıya görünen adı (Founder hükmü 2026-07-29:
 * ayrı bir "Kapıya git" çocuğu yoktur, işi kapı satırının kendisi yapar).
 *
 * Eski ad "Kapıya git ve kararını ver" idi ve YALAN SÖYLÜYORDU: o satır yalnız
 * dosyayı açıyor, hiçbir karar sormuyordu. Vaadi tutulmayan bir arayüz, doğru
 * çalışsa bile "bozuk" hükmünü alır.
 */
export function kapiyaGitBasligi(): string {
  return yuzeyMetni("Adımı kaynakta aç", "Open Adım in source");
}

// ═══════════════════════════════════════════════════════════════════════════
// 🧭 KARAR YAZICISININ METİNLERİ (panel içi karar · 2026-07-29 onarım turu)
//
//   COMMENTS KARAR PENCERESİ GÖRÜNÜR AKIŞTAN EMEKLİYE AYRILDI. Ölçüm (prob 5)
//   şunu gösterdi: "Kapıya git" satırı çizilmeyen bir Comments iş parçacığı
//   kuruyor (`canlı yüzey: 1`), kullanıcı dosyaya gidiyor ve orada boşluk
//   buluyor. Denetleyici KİMLİĞİ (`sarmal-onay`) korunur — kullanıcının menü
//   koşulları ona bağlıdır — fakat görünür karar nesnesi üretilmez. Karar
//   yüzeyine ait karşılama, etiket ve kurulum hatası metinleri bu yüzden
//   katalogdan düştü: kullanıcıya görünmeyen metin katalogda yaşamaz.
//
//   Yerlerine yazıcının GERÇEKTEN gösterdiği metinler geldi. Her çıkış yolu ya
//   kanıtlı başarıdır ya açık hatadır; hiçbiri sessiz değildir.
// ═══════════════════════════════════════════════════════════════════════════

/** Comments denetleyicisinin KULLANICIYA GÖRÜNEN adı — kuyruk çağrıştırmaz. */
export function etkinKararAdi(): string {
  return yuzeyMetni("Sarmal Etkin Karar", "Sarmal active decision");
}

/** Onaylar panelini açan komutun kullanıcıya görünen adı. */
export function onayPaneliniAcBasligi(): string {
  return yuzeyMetni(
    "Onaylar panelini aç (Founder kararını bekleyen kapılar)",
    "Open the Approvals panel (gates awaiting the Founder's decision)",
  );
}

/** Kirli belge çatışmasının üç seçeneği — metinler tek kaynakta yaşar. */
export const CATISMA_SECENEKLERI = {
  get kaydet(): string { return yuzeyMetni("Taslağı kaydet ve kararı işle", "Save the draft and apply the decision"); },
  get kapıyaGit(): string { return yuzeyMetni("Kapıya git", "Go to gate"); },
  get iptal(): string { return yuzeyMetni("İptal", "Cancel"); },
} as const;

/**
 * Kirli belge çatışması. Bu soru YALNIZ hedef belge gerçekten kaydedilmemiş
 * düzenleme taşıdığında çıkar. Temiz belgede hiç çıkmaz — her geçişte çıkan bir
 * onay, onay olmaktan çıkar (Founder hükmü 2026-07-28).
 */
export function kirliBelgeSorusu(kod: string, dosyaAdi: string): string {
  return yuzeyMetni(
    `"${dosyaAdi}" dosyasında kaydedilmemiş değişikliklerin var. ${kod} kapısının kararını işlemek için bu dosyanın kaydedilmesi gerekir ve kaydetme senin taslağını da diske indirir. Ne yapmak istersin?`,
    `"${dosyaAdi}" has unsaved changes. Applying the decision for gate ${kod} requires saving the file, which will also write your draft to disk. What would you like to do?`,
  );
}

/** Aynı kapı hâlâ işlenirken gelen ikinci tıklama. */
export function kararUcusta(kod: string): string {
  return yuzeyMetni(
    `${kod} kapısının kararı zaten işleniyor. İkinci tıklama işleme alınmadı; sonucu bekle, kapı ya listeden düşecek ya da açık bir hata göreceksin.`,
    `The decision for gate ${kod} is already being applied. The second selection was ignored; wait for the result and the gate will either leave the list or show an explicit error.`,
  );
}

/**
 * Hedef kapı dosya+kod ile bulunamadı — çoğu zaman KAPI ÇOKTAN KARARA BAĞLANMIŞTIR.
 *
 * Eski cümle teknikti ve kullanıcıyı suçlar gibiydi ("Karar İŞLENEMEDİ").
 * Founder bu cümleyi 2026-07-29'da canlı gördü ve haklı olarak kusur saydı:
 * kullanıcı yanlış bir şey yapmamıştı, panel ona BAYAT bir satır göstermişti ve
 * o satıra tıklamıştı. Yeni cümle üç şeyi söyler ve hiçbiri suçlayıcı değildir:
 * ① büyük olasılıkla kararın zaten verilmiştir, ② hiçbir şey bozulmadı ve ikinci
 * bir kayıt yazılmadı, ③ panel kendini tazeledi, satır kendiliğinden düşecek.
 */
export function kararKapiYok(kod: string): string {
  return yuzeyMetni(
    `${kod} artık kararını beklemiyor — bu kapı büyük olasılıkla zaten karara bağlanmıştı ve Adım'ın kendi satırında onay kaydı duruyor. Hiçbir şey bozulmadı, ikinci bir kayıt yazılmadı; yanlış yere yazmaktansa durduk. Panel tazelendi, satır kendiliğinden düşüyor.`,
    `${kod} is no longer awaiting a decision. This gate was probably already decided and its approval record is on the Adım's own row. Nothing was damaged and no duplicate record was written; writing to the wrong place was refused. The panel has refreshed and the row will disappear.`,
  );
}

/**
 * Aynı dosyada aynı kod birden çok kez bulundu. Yazım DURUR: kimlik belirsizken
 * hangi Adıma yazılacağını tahmin etmek, sessiz yanlış yazımın ta kendisidir.
 */
export function kararKimlikCakismasi(kod: string, adet: number, dosyaAdi: string): string {
  return yuzeyMetni(
    `Karar YAZILMADI — "${dosyaAdi}" dosyasında ${kod} kodu ${adet} kez geçiyor ve hangi Adıma yazılacağı belirsiz. Kodlardan birini benzersiz yapıp yeniden dene; belirsiz kimlikte tahmin yürütmek yanlış Adıma karar yazardı.`,
    `Decision NOT WRITTEN — code ${kod} occurs ${adet} times in "${dosyaAdi}", so the target Adım is ambiguous. Make one code unique and try again; guessing could write the decision to the wrong Adım.`,
  );
}

/** `applyEdit` reddedildi ya da bir sözle patladı. */
export function kararUygulanamadi(kod: string, neden: string): string {
  return yuzeyMetni(
    `Karar İŞLENEMEDİ — ${kod}: düzenleme uygulanamadı (${neden}). Dosya bu sırada değişmiş olabilir. Kapı Onaylar panelinde duruyor; yeniden dene.`,
    `Decision COULD NOT BE APPLIED — ${kod}: the edit failed (${neden}). The file may have changed meanwhile. The gate remains in the Approvals panel; try again.`,
  );
}

/** `doc.save()` doğru dönmedi. Başarı bildirilmez; kapı listede kalır. */
export function kararKaydedilemedi(kod: string, neden: string, geriAlindi: boolean): string {
  return yuzeyMetni(
    `Karar DİSKE YAZILAMADI — ${kod}: kaydetme başarısız oldu (${neden}). ${geriAlindi ? "Bellekteki ek geri alındı, dosyan karar öncesindeki hâlinde. " : "Bellekteki ek geri ALINAMADI; dosyayı aç ve durum satırını gözle kontrol et. "}Kapı Onaylar panelinde kararını beklemeye devam ediyor.`,
    `Decision NOT WRITTEN TO DISK — ${kod}: save failed (${neden}). ${geriAlindi ? "The in-memory addition was reverted and the file is back to its pre-decision state. " : "The in-memory addition COULD NOT be reverted; open the file and inspect the durum row. "}The gate remains in the Approvals panel.`,
  );
}

/** Bellekteki değer beklenen karar metnine eşit değil. */
export function kararBellekUyusmazligi(kod: string, beklenen: string, bulunan: string): string {
  return yuzeyMetni(
    `Karar DOĞRULANAMADI — ${kod}: yazımdan sonra bellekte beklenen kayıt yok. Beklenen: "${beklenen}" · bulunan: "${bulunan || "hiçbir onay kaydı"}". Dosyayı aç, durum satırını gözle kontrol et; başarı bildirilmedi.`,
    `Decision COULD NOT BE VERIFIED — ${kod}: the expected record is absent from memory after writing. Expected: "${beklenen}" · found: "${bulunan || "no approval record"}". Open the file and inspect the durum row; success was not reported.`,
  );
}

/** Hedefli disk okuması beklenen değeri vermedi. */
export function kararDiskUyusmazligi(kod: string, beklenen: string, bulunan: string): string {
  return yuzeyMetni(
    `Karar DİSKTE DOĞRULANAMADI — ${kod}: aynı dosya geri okundu ve beklenen kayıt bulunamadı. Beklenen: "${beklenen}" · diskte: "${bulunan || "hiçbir onay kaydı"}". Karar başarılı sayılmadı; kapı listede duruyor.`,
    `Decision COULD NOT BE VERIFIED ON DISK — ${kod}: the file was read back and the expected record was absent. Expected: "${beklenen}" · on disk: "${bulunan || "no approval record"}". The decision was not considered successful and the gate remains listed.`,
  );
}

/**
 * Belge ya da diskteki dosya ayrıştırılamıyor. "Kapı listede yok" ile AYNI ŞEY
 * DEĞİLDİR (VIT-POSTA-A02 · Kusur 2): ayrıştırma hatasında kapı listesi zaten
 * boşalır ve eski doğrulama bozulan dosya için başarı bildiriyordu. Yazım
 * sonrası evrelerde kullanıcıya dosyanın bozulmuş olabileceği AÇIKÇA söylenir.
 */
export function kararBelgeAyrisilamadi(
  kod: string, evre: "yazımÖncesi" | "bellek" | "disk",
): string {
  if (evre === "yazımÖncesi") {
    return yuzeyMetni(
      `${kod} işlenemedi — dosya şu anda ayrıştırılamıyor, söz dizimi kırık görünüyor. Bu, kapının kapandığı anlamına gelmez; hiçbir karar yazılmadı. Dosyayı açıp söz dizimini onardıktan sonra yeniden dene.`,
      `${kod} could not be applied because the file cannot currently be parsed and its syntax appears broken. This does not mean the gate closed; no decision was written. Repair the syntax and try again.`,
    );
  }
  const yerTr = evre === "bellek" ? "editördeki belge" : "diskteki dosya";
  const yerEn = evre === "bellek" ? "the document in the editor" : "the file on disk";
  return yuzeyMetni(
    `Karar DOĞRULANAMADI — ${kod}: yazımdan sonra ${yerTr} ayrıştırılamıyor ve dosya BOZULMUŞ OLABİLİR. Bu bir başarı değildir: kapının listeden düşmesi kararın işlendiğini değil, belgenin okunamadığını gösterir. Dosyayı aç, durum satırını gözle kontrol et ve gerekirse son değişikliği geri al.`,
    `Decision COULD NOT BE VERIFIED — ${kod}: after writing, ${yerEn} cannot be parsed and the file MAY BE DAMAGED. This is not success: the gate leaving the list can mean the document became unreadable. Open the file, inspect the durum row and undo the last change if necessary.`,
  );
}

/**
 * Ekleme noktası kaynak metinle bayt düzeyinde doğrulanamadı (Kusur 1). Nokta bir
 * hesaptır ve hesap yalnız tırnaksız durum değerinde doğrudur; uymayan noktaya
 * yazmak dosyayı sessizce bozardı. Hiçbir şey yazılmaz ve nedeni söylenir.
 */
export function kararEklemeNoktasiDogrulanamadi(
  kod: string, beklenen: string, bulunan: string,
): string {
  return yuzeyMetni(
    `Karar YAZILMADI — ${kod}: ekleme noktası kaynak metinle doğrulanamadı. Noktanın hemen önünde "${beklenen}" metni beklenirdi; "${bulunan}" bulundu. Bu noktaya yazmak dosyayı bozabilirdi, bu yüzden hiçbir şey değiştirilmedi. Durum değeri tırnaklı ya da alışılmadık biçimde olabilir; kaydı Adım satırına elle işleyebilir ya da durum değerini tırnaksız yazıp yeniden deneyebilirsin.`,
    `Decision NOT WRITTEN — ${kod}: the insertion point could not be verified against source text. "${beklenen}" was expected immediately before it; "${bulunan}" was found. Writing there could damage the file, so nothing changed. The durum value may be quoted or unusually formatted; write the record on the Adım row manually or write the durum value without quotes and try again.`,
  );
}

/**
 * `onayBekler` alanı kaldırılamadı (Founder hükmü · 2026-08-29). İki yol bu
 * mesaja çıkar: silme aralığı yazımdan ÖNCE kaynakla doğrulanamadı (o hâlde
 * hiçbir şey yazılmamıştır) ya da yazımdan SONRA alan hâlâ duruyor (o hâlde
 * kayıt diske inmiştir ve alan elle kaldırılmalıdır). Metin ikisini de karşılar,
 * çünkü kullanıcıya söylenmesi gereken tek şey aynıdır: düğüm bugün iki beyanı
 * birden taşıyabilir ve kaynağın dürüstlüğü elle geri kurulmalıdır.
 */
export function kararBeklerKaldirilamadi(
  kod: string, beklenen: string, bulunan: string,
): string {
  return yuzeyMetni(
    `${kod}: onayBekler alanı kaldırılamadı. Beklenen "${beklenen}"; bulunan "${bulunan}". Onay yazıldığında bu alanın kalkması gerekir, çünkü bekleme ilanı ile verilmiş karar aynı düğümde birlikte duramaz. Alanı Adım satırından elle kaldır ve kaynağı bir kez daha denetle.`,
    `${kod}: the onayBekler field could not be removed. Expected "${beklenen}"; found "${bulunan}". The field must disappear when an approval is written, because a pending declaration and a recorded decision cannot coexist on one node. Remove the field from the Adım row by hand and audit the source once more.`,
  );
}

/** Kanıtlı başarı: üç kanıt da alındıktan sonra basılır. Metin işaretsizdir
 *  (YUZ-4.2): arayüz işareti emojiyle değil, yüzeyin kendi ikon ailesiyle
 *  verilir ve bildirim kutusunda zaten ikon yeri yoktur. */
export function kararBasarili(kod: string, damga: string): string {
  return yuzeyMetni(
    `Karar işlendi ve diskte doğrulandı — ${kod}: ${damga}`,
    `Decision applied and verified on disk — ${kod}: ${damga}`,
  );
}

/** Gerekçe kutusu Escape ile kapatıldı — sessizlik yasaktır, durum çubuğunda söylenir. */
export function kararIptalEdildi(kod: string): string {
  return yuzeyMetni(
    `${kod} için karar verilmedi — kapı Onaylar panelinde duruyor.`,
    `No decision was made for ${kod}; the gate remains in the Approvals panel.`,
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ✍️ PANEL İÇİ GEREKÇE KUTUSUNUN METİNLERİ (Founder yerleşimi 2026-07-29)
//
//   Kutu kapı satırının hemen altında, üç seçeneğin ÜSTÜNDE durur ve üçünün
//   ortak girdisidir. Metinler burada yaşar, çünkü çevrilecek tek dosya budur ve
//   gövdeye gömülen bir şablon dizesi ikinci bir metin evreni açardı.
// ═══════════════════════════════════════════════════════════════════════════

/** Kutunun üstündeki etiket — ne için yazıldığını söyler. */
export function notBasligi(): string {
  return yuzeyMetni("Gerekçe (şerh ve ret için zorunlu):", "Rationale (required for noted approval and rejection):");
}

/** Boş kutunun içindeki yol gösterici cümle. */
export function notYerTutucu(): string {
  return yuzeyMetni(
    "Kısa bir cümle yeter. Düz onay için boş bırakabilirsin.",
    "A short sentence is enough. Leave blank for a plain approval.",
  );
}

/**
 * Şerh ve ret gerekçesi boş bırakılamaz. Aynı kural bugüne kadar `validateInput`
 * ile işliyordu; panel içi kutuda da aynen işler ve hata kullanıcının gözünün
 * önünde, kutunun hemen yanında görünür.
 */
export function gerekceZorunlu(): string {
  return yuzeyMetni(
    "Gerekçe zorunludur: yukarıdaki kutuya kısa bir cümle yaz. Kutu boşken şerh ve ret yazılmaz; gerekçesiz onaylamak istiyorsan Onayla satırını seç.",
    "A rationale is required: write a short sentence in the box above. Noted approval and rejection are not written while it is empty; choose Approve for an approval without rationale.",
  );
}

/**
 * Kutuda gerekçe varken düz onay seçildi.
 *
 * SESSİZ KAYIP YASAKTIR. Yazılmış metni atmak bu depoda bu hafta ölçülmüş bir
 * kusur ailesidir; düz onayı sessizce şerhe çevirmek ise daha kötüdür, çünkü
 * kullanıcının SEÇMEDİĞİ bir damgayı diske yazar ve yazılmış kayıt geriye dönük
 * yalanlanamaz. Üçüncü yol seçildi: yazım durur, metin yerinde kalır, ne
 * yapılacağı söylenir.
 */
export function gerekceArtik(): string {
  return yuzeyMetni(
    "Kutuda bir gerekçe yazılı. Düz onay gerekçe taşımaz ve yazdığın metni sessizce atmayız: gerekçeli onay istiyorsan Şerhle onayla satırını seç, gerekçesiz onaylamak istiyorsan kutuyu boşalt.",
    "The box contains a rationale. A plain approval carries no rationale and your text will not be discarded silently: choose Approve with note to keep it, or clear the box for an approval without rationale.",
  );
}

/**
 * Karar komutu panelden gelmeyen bir çağrıyla geçersiz türde argüman aldı
 * (gerekçe dizgi değil ya da gerekçe bayrağı boole değil). Hiçbir kayıt
 * yazılmaz; çağıran yakalanmamış bir hata yerine bu cümleyi görür (MGZ-A01).
 */
export function kararArgumaniGecersiz(kod: string): string {
  return yuzeyMetni(
    `${kod} için karar yazılmadı: komut geçersiz türde bir argüman aldı. Kararı Onaylar panelinden ver.`,
    `No decision was written for ${kod}: the command received an argument of an invalid type. Make the decision in the Approvals panel.`,
  );
}

/**
 * Emekli Comments karar komutları çağrılırsa basılan uyumluluk cümlesi. Komut
 * kimlikleri korunur (kullanıcının menü koşulları onlara bağlıdır) fakat karar
 * artık panelde verilir.
 */
export function commentsEmekli(): string {
  return yuzeyMetni(
    "Karar artık Onaylar panelinde veriliyor: kapı satırını aç ve altındaki karar satırlarından birini seç. Açıklamalar panelindeki eski karar yüzeyi emekliye ayrıldı.",
    "Decisions are now made in the Approvals panel: expand the gate row and choose a decision below it. The former decision surface in Comments has been retired.",
  );
}

export const ONAY_YUZEY_METINLERI = {
  // Satır sonu notunun kelimesi; simgesi ailenin kapı simgesidir ve dekorun
  // `before` ekinde çizilir (simge-cizelgesi.ts SATIR_SONU_NOTLARI · VIT-KIMLIK-A07).
  get bekliyorSus(): string { return yuzeyMetni("Founder onayını bekliyor", "awaiting Founder approval"); },
  hover: (kod: string, olcut: string): string => yuzeyMetni(
    `**${kod}** Founder onayını bekliyor — üstündeki lense tıklayın, bu kapı Onaylar panelinde seçili gelir; kararınızı orada Onayla, Şerhle onayla ya da Reddet satırlarından verirsiniz.\n\n**Onay isteyen ölçüt:**\n> ${olcut}`,
    `**${kod}** is awaiting Founder approval. Select the lens above to reveal this gate in the Approvals panel, then choose Approve, Approve with note, or Reject.\n\n**Criterion requiring approval:**\n> ${olcut}`,
  ),
  lensBasligi: (kod: string): string => yuzeyMetni(`${kod} — Founder onayı bekliyor · Onaylar panelinde aç`, `${kod} — awaiting Founder approval · open in Approvals`),
  get lensIpucu(): string { return yuzeyMetni("Bu kapı Onaylar panelinde seçili gelir ve satırı açılır; kararınızı orada verirsiniz (Onayla · Şerhle onayla · Reddet) ve kayıt Adım'a onay: olarak işlenir", "This gate is selected and expanded in the Approvals panel. Decide there (Approve · Approve with note · Reject); the record is written to the Adım as onay:."); },
  paneldeBulunamadi: (kod: string): string => yuzeyMetni(`${kod} panelde bulunamadı — kuyruk henüz tazelenmemiş olabilir. Onaylar açıldı; kapı bir sonraki tazelemede görünür.`, `${kod} was not found in the panel; the queue may not have refreshed yet. Approvals was opened and the gate will appear on the next refresh.`),
  kararDosyasiOkunamiyor: (dosya: string): string => yuzeyMetni(`Karar işlenemedi — "${dosya}" okunamıyor. Dosya taşınmış ya da silinmiş olabilir.`, `The decision could not be applied because "${dosya}" cannot be read. The file may have been moved or deleted.`),
  kapiDosyasiOkunamiyor: (dosya: string): string => yuzeyMetni(`Kapı açılamadı — "${dosya}" okunamıyor. Dosya taşınmış ya da silinmiş olabilir; panel bir sonraki tazelemede düzelir.`, `The gate could not be opened because "${dosya}" cannot be read. The file may have been moved or deleted; the panel will correct itself on the next refresh.`),
  artikBeklemiyor: (kod: string): string => yuzeyMetni(`${kod} artık kararını beklemiyor — kapı bu arada kapanmış olabilir. Panel tazelendi.`, `${kod} is no longer awaiting a decision; the gate may have closed meanwhile. The panel has refreshed.`),
} as const;

// NÖBET-SINIRI: ONAY-YÜZEYİ-METİNLERİ BİTİŞ
// ═══════════════════════════════════════════════════════════════════════════
// ORTAK EKLENTİ KABUĞU — ileti, kanal ve kısa eylem metinleri
// ═══════════════════════════════════════════════════════════════════════════

export const EKLENTI_KABUK_METINLERI = {
  get performansKanali(): string { return yuzeyMetni("Sarmal Performans", "Sarmal Performance"); },
  get kararYuzeyiKanali(): string { return yuzeyMetni("Sarmal Karar Yüzeyi", "Sarmal decision surface"); },
  get geribildirimDenetleyicisi(): string { return yuzeyMetni("Sarmal Geribildirim", "Sarmal Feedback"); },
  get iskeletIcinBelgeGerekli(): string {
    return yuzeyMetni(
      "Sarmal: iskelet kurmak icin bir .sar dosyasi acik olmali.",
      "Sarmal: open a .sar file before building its scaffold.",
    );
  },
  get siniflamaBulunamadi(): string {
    return yuzeyMetni(
      "Sarmal: SNF-0 bulunamadi — iskelet kurulamadi.",
      "Sarmal: SNF-0 was not found, so the scaffold could not be built.",
    );
  },
  get giydirKlasorGerekli(): string {
    return yuzeyMetni(
      "Giydir çalışma alanı ister — önce bir klasör aç (ayarlar Workspace hedefine yazılır, kullanıcı ayarına değil).",
      "Dressing requires a workspace — open a folder first (the settings are written at workspace level, not in user settings).",
    );
  },
  get giydirildi(): string {
    return yuzeyMetni(
      "Çalışma alanı giydirildi — Sarmal görünümü bu çalışma alanında etkin (kullanıcı ayarına dokunulmadı).",
      "Workspace dressed — the Sarmal appearance is active in this workspace (user settings were not changed).",
    );
  },
  get eskiKopyaSaltOkunur(): string {
    return yuzeyMetni(
      "Bu görünüm salt-okunur bir ESKİ kopya (git/zaman tüneli) — karar yalnız gerçek dosyada verilir. Dosyanın kendisini açıp yeniden dene.",
      "This is a read-only HISTORICAL copy. Decisions can only be made in the current file; open that file and try again.",
    );
  },
} as const;

export const IZ_METINLERI = {
  denetimCoktu: (hata: string): string => yuzeyMetni(`⛔ denetim turu çöktü: ${hata}`, `⛔ validation run failed: ${hata}`),
  // MGZ-A04: turun kendisi değil, tek bir kökün tam denetimi çöktüğünde kanala düşen satır.
  kokDenetimiCoktu: (kok: string, hata: string): string => yuzeyMetni(`tam denetim şu kökte çöktü: ${kok} (${hata})`, `full check failed for this root: ${kok} (${hata})`),
  // MGZ-A12: bir kökün tam denetimi kırık dosya dışarıda bırakılarak eksik koştuğunda kanala düşen satır.
  kokDenetimiEksik: (kok: string, dosyalar: readonly string[]): string => yuzeyMetni(
    `tam denetim şu kökte kırık dosya dışarıda bırakılarak eksik koştu: ${kok} (${dosyalar.join(", ")})`,
    `full check ran incompletely for this root, leaving out a broken file: ${kok} (${dosyalar.join(", ")})`),
  // 🎯 PNL-A26: odak değişiminin tur kararı performans kanalına gerekçesiyle yazılır.
  odakKarari: (proje: string, tur: "yok" | "dar" | "tam"): string => ({
    yok: yuzeyMetni(`odak ${proje}: proje taze, denetim turu başlatılmadı; panel son turun kayıtlarını yeni odağa göre gösterir`,
      `focus ${proje}: project is fresh, no validation run started; the panel shows the last run's records for the new focus`),
    dar: yuzeyMetni(`odak ${proje}: proje son hesaplamadan sonra değişmiş, yalnız bu proje denetlenir (tetik=odak-dar)`,
      `focus ${proje}: project changed since it was last computed, only this project is validated (trigger=odak-dar)`),
    tam: yuzeyMetni(`odak ${proje}: proje bayat ve dar tur kurulamıyor (odak çalışma alanı kökünde ya da odak ayarı kapalı), tam tur`,
      `focus ${proje}: project is stale and a narrowed run is not possible (focus is a workspace root or focus is off), full run`),
  }[tur]),
  get eklentiEtkin(): string { return yuzeyMetni("🌀 Sarmal eklentisi etkin — .sar canlı denetim + tamamlama.", "🌀 Sarmal extension active — live .sar validation and completion."); },
  performansTuru: (p: { saat: string; sure: number; dosya: number; tetik: string; olaylar: string; suzulen: number; atlanan: number; ertelenen: number; belgeler?: string; asamalar?: string }): string => yuzeyMetni(
    `🔬 ${p.saat} denetim turu: ${p.sure} ms · ${p.dosya} dosya · tetik=${p.tetik} | aradaki olaylar: ${p.olaylar} · süzülen ${p.suzulen} · atlanan ${p.atlanan} · ertelenen ${p.ertelenen}${p.belgeler ? ` | ${p.belgeler}` : ""}${p.asamalar ? ` | ${p.asamalar}` : ""}`,
    `🔬 ${p.saat} validation run: ${p.sure} ms · ${p.dosya} files · trigger=${p.tetik} | intervening events: ${p.olaylar} · filtered ${p.suzulen} · skipped ${p.atlanan} · deferred ${p.ertelenen}${p.belgeler ? ` | ${p.belgeler}` : ""}${p.asamalar ? ` | ${p.asamalar}` : ""}`,
  ),
  // ⏱️ PNL-A14: denetim turu satırının aşama bölümü. Denetim, çapraz ve dosya
  // paylarının toplamıdır; bölünmez blok, belge toplamadan sonra ana iş
  // parçacığında kesintisiz koşan senkron penceredir (OZK-12 ölçütü).
  turAsamalari: (p: { okuma: number; ayristirma: number; denetim: number; capraz: number; dosya: number; yayin: number; bolunmez: number }): string => yuzeyMetni(
    `aşamalar: okuma ${p.okuma} · ayrıştırma ${p.ayristirma} · denetim ${p.denetim} (çapraz ${p.capraz} · dosya ${p.dosya}) · yayın ${p.yayin} ms · bölünmez blok ${p.bolunmez} ms`,
    `phases: read ${p.okuma} · parse ${p.ayristirma} · validation ${p.denetim} (cross-file ${p.capraz} · per-file ${p.dosya}) · publish ${p.yayin} ms · uninterrupted block ${p.bolunmez} ms`,
  ),
  // 📄 PRF-KP-A02: denetim turu satırının belge bölümü. Açma sayısı sabit
  // sıfırdır ve açıkça yazılır, çünkü turun belge açmadığı iddiası ancak gözle
  // okunur bir sayıyla doğrulanır; sayı sabittir, çünkü turun kabuğunda belge
  // açan bir üye yoktur ve olmaması tip düzeyinde zorlanır (tur-belgesi.ts).
  turBelgeleri: (p: { aciktan: number; diskten: number; atlanan: number; okunanBayt: number }): string => yuzeyMetni(
    `belgeler: açıktan ${p.aciktan} · diskten ${p.diskten} · atlanan ${p.atlanan} · açma 0 · okunan ${p.okunanBayt} bayt`,
    `documents: from editor ${p.aciktan} · from disk ${p.diskten} · skipped ${p.atlanan} · opened 0 · read ${p.okunanBayt} bytes`,
  ),
  get olayYok(): string { return yuzeyMetni("olay yok", "no events"); },
  izTuru: (saat: string, sure: number, tetik: string): string => yuzeyMetni(
    `🛰️ ${saat} iz turu: ${sure} ms · tetik=${tetik}`,
    `🛰️ ${saat} trace run: ${sure} ms · trigger=${tetik}`,
  ),
  panelTuru: (saat: string, sure: number, dosya: number, tetik: string): string => yuzeyMetni(
    `🗺️ ${saat} panel turu: ${sure} ms · ${dosya} dosya · tetik=${tetik}`,
    `🗺️ ${saat} panel run: ${sure} ms · ${dosya} files · trigger=${tetik}`,
  ),
  // VIT-KIMLIK-A08: parametre simge dekorasyonunun bir boyaması. Süre iki
  // ondalıkla yazılır, çünkü görünür aralık boyaması milisaniyenin altında
  // kalır ve tam sayıya yuvarlamak ölçümü sıfıra indirirdi.
  dekorTuru: (p: { saat: string; sure: number; simge: number; satir: number; tetik: string }): string => yuzeyMetni(
    `${p.saat} parametre dekoru: ${p.sure.toFixed(2)} ms · ${p.simge} simge · ${p.satir} satır · tetik=${p.tetik}`,
    `${p.saat} parameter decoration: ${p.sure.toFixed(2)} ms · ${p.simge} icons · ${p.satir} lines · trigger=${p.tetik}`,
  ),
  yavasGenisletme: (saat: string, detay: string): string => yuzeyMetni(
    `🐢 ${saat} yavaş genişletme: ${detay}`,
    `🐢 ${saat} slow expansion: ${detay}`,
  ),
  turCoktu: (tur: "panel" | "iz", hata: string): string => tur === "panel"
    ? yuzeyMetni(`⛔ panel turu çöktü: ${hata}`, `⛔ panel run failed: ${hata}`)
    : yuzeyMetni(`⛔ iz turu çöktü: ${hata}`, `⛔ trace run failed: ${hata}`),
  get onayKuruldu(): string { return yuzeyMetni("onay yüzeyi kuruldu · karar komutları kaydediliyor", "approval surface initialized · registering decision commands"); },
  kararSonucu: (kod: string, sonuc: string): string => yuzeyMetni(`karar sonucu · ${kod} · ${sonuc}`, `decision result · ${kod} · ${sonuc}`),
  get commentsEmekliYonlendirme(): string { return yuzeyMetni("emekli Comments karar komutu çağrıldı · Onaylar paneline yönlendiriliyor", "retired Comments decision command invoked · redirecting to Approvals"); },
  mercek: (kod: string): string => yuzeyMetni(`mercek · ${kod} · Onaylar panelinde gösteriliyor`, `lens · ${kod} · revealing in Approvals`),
  panelKarari: (kod: string, damga: string): string => yuzeyMetni(`panelden karar · ${kod} · ${damga}`, `decision from panel · ${kod} · ${damga}`),
  kararYazilmadi: (kod: string, neden: string): string => yuzeyMetni(`karar YAZILMADI · ${kod} · ${neden}`, `decision NOT WRITTEN · ${kod} · ${neden}`),
  kararIptal: (kod: string): string => yuzeyMetni(`karar İPTAL · ${kod}`, `decision CANCELLED · ${kod}`),
  kapiAyrisilamadi: (kod: string): string => yuzeyMetni(`kapı açılamadı · ${kod} · belge ayrıştırılamıyor`, `gate could not be opened · ${kod} · document cannot be parsed`),
  kapiAraniyor: (kod: string, adet: number): string => yuzeyMetni(`kapı aranıyor · ${kod} · belgede ${adet} kapı var`, `searching for gate · ${kod} · document contains ${adet} gates`),
  kapiBulunamadi: (kod: string): string => yuzeyMetni(`kapı BULUNAMADI · ${kod}`, `gate NOT FOUND · ${kod}`),
  komutlarKayitli: (panelBagli: boolean): string => yuzeyMetni(
    `komutlar kayıtlı · panel bağlı: ${panelBagli ? "evet" : "HAYIR"}`,
    `commands registered · panel connected: ${panelBagli ? "yes" : "NO"}`,
  ),
} as const;

export const ONAY_CEKIRDEK_METINLERI = {
  get mekanikOlcut(): string {
    return yuzeyMetni(
      "Adım kapanışını Founder onayına mekanik alanla bağlıyor (onayBekler: founder).",
      "This Adım binds closure to Founder approval through the mechanical field `onayBekler: founder`.",
    );
  },
  get satirYok(): string { return yuzeyMetni("(satır yok)", "(line missing)"); },
  get nfcUyusmazligi(): string {
    return yuzeyMetni(
      "(satır NFC değil — normalizasyon uyuşmazlığı, yazım güvenli değil)",
      "(line is not NFC — normalization mismatch; writing is unsafe)",
    );
  },
  get cokSatirliAlan(): string {
    return yuzeyMetni(
      "(alan birden çok satıra yayılmış — silme aralığı kanıtlanamaz)",
      "(the field spans several lines — the deletion range cannot be proven)",
    );
  },
  get beklerKalkmali(): string {
    return yuzeyMetni(
      "(onay yazıldı — onayBekler alanı kalkmış olmalıydı)",
      "(the approval was written — the onayBekler field should have been removed)",
    );
  },
  get ayiriciYok(): string {
    return yuzeyMetni(
      "(alanın virgül ayırıcısı kaynakta bulunamadı)",
      "(the field's comma separator was not found in the source)",
    );
  },
} as const;

export function baglantiAcIpucu(metin: string): string {
  return yuzeyMetni(`Aç: ${metin}`, `Open: ${metin}`);
}

/** VIT-GRAF-A14 · çapraz-varlık bakış linki: hedef öbür varlıkta yaşar, dosya
 *  salt okunur açılır — bağımlılık değil, yalnız bakış (STR-3). */
export function caprazBakisIpucu(kod: string): string {
  return yuzeyMetni(
    `${kod} öbür varlıkta yaşıyor — salt okunur bakış olarak açılır`,
    `${kod} lives in the other entity — opens as a read-only view`,
  );
}

export function panelOdakMesaji(proje: string): string {
  return yuzeyMetni(`Sarmal panel odağı: ${proje}`, `Sarmal panel focus: ${proje}`);
}

export function iskeletSozDizimHatasi(satir: number, sutun: number): string {
  return yuzeyMetni(
    `Sarmal: soz dizim hatasi (${satir}:${sutun}) — iskelet kurulamadi.`,
    `Sarmal: syntax error (${satir}:${sutun}) — the scaffold could not be built.`,
  );
}

export function iskeletKuruldu(olusan: number, atlanan: number): string {
  return yuzeyMetni(
    `Iskelet kuruldu — ${olusan} olusturuldu · ${atlanan} atlandi`,
    `Scaffold built — ${olusan} created · ${atlanan} skipped`,
  );
}

export const DUZELTME_METINLERI = {
  get beceriTerfisi(): string {
    return yuzeyMetni(
      "Beceri iskeleti oluştur ve olgunlaşan kaydı ona bağla",
      "Create a Beceri scaffold and bind the matured Bellek record to it",
    );
  },
  get tabloyuHizala(): string {
    return yuzeyMetni("Tabloyu hizala (sütunlar nizami)", "Align table (orderly columns)");
  },
  get uzunNiyetiKatla(): string {
    return yuzeyMetni(
      "Uzun niyeti üç tırnaklı çok satırlı biçime katla",
      "Fold long intent into triple-quoted multiline form",
    );
  },
  get kosuyaBasla(): string {
    return yuzeyMetni(
      "Koşuya başla — durumu geliştirmede yap (işe başlarken işaretlenir)",
      "Start the run — set durum to geliştirmede",
    );
  },
  get adimiTamamla(): string {
    return yuzeyMetni(
      "Adımı tamamla — durum: tamamlandı (üretir: meyvesini yazmayı unutma)",
      "Complete the Adım — set durum to tamamlandı (remember to declare its Meyve with üretir:)",
    );
  },
  get kararOzetiEkle(): string {
    return yuzeyMetni(
      "Karar'a özet alanı ekle — bağlamı bilmeyen de okuyabilsin",
      "Add an özet field to the Karar so it is readable without prior context",
    );
  },
} as const;

export function alaniMaddeleBasligi(alan: string): string {
  return yuzeyMetni(
    `${alan} alanını madde listesine çevir — her iş kendi maddesinde dursun`,
    `Convert the ${alan} field to a list — keep each task in its own item`,
  );
}

export function onerilenYazimaDuzelt(oneri: string): string {
  return yuzeyMetni(`"${oneri}" olarak düzelt`, `Change to "${oneri}"`);
}

// ═══════════════════════════════════════════════════════════════════════════
// GEZİNME · GİYDİRME · İMZA · KUZEY YILDIZI
// ═══════════════════════════════════════════════════════════════════════════

export const GEZINME_METINLERI = {
  get yenidenAdlandirilacakKodYok(): string { return yuzeyMetni("Burada yeniden adlandırılacak bir kod yok.", "There is no code to rename here."); },
  indeksteYok: (kod: string): string => yuzeyMetni(`'${kod}' indekste yok — yeniden adlandırılamaz.`, `'${kod}' is absent from the index and cannot be renamed.`),
  gecersizKod: (kod: string): string => yuzeyMetni(`Geçersiz kod biçimi: '${kod}' — harf/rakam/alt-çizgi/tire kullanın (boşluk yok).`, `Invalid code format: '${kod}'. Use letters, digits, underscores or hyphens, with no spaces.`),
  dosyaAdlari: (kod: string, adet: number): string => yuzeyMetni(
    `'${kod}' kimliği ${adet} dosyanın adında da geçiyor. Metin atıfları güncellendi; dosyaların yeniden adlandırılmasını sen yapmalısın.`,
    `Identity '${kod}' also occurs in ${adet} filename${adet === 1 ? "" : "s"}. Text references were updated; you must rename the files yourself.`,
  ),
  // 🚧 GEZİNME REDDİNİN SEBEBİ (VIT-K78-A09 · HTR-GEZINME-SESSIZ-RET). Üç kural
  // da bilinçlidir; sessizlik ise değildir. Her cümle TEK SATIRDIR, kısadır,
  // "Gidilemez:" ile başlar ve sebebi gündelik dille söyler; iç terim ve kanon
  // maddesi anmaz (Founder şerhi 2026-09-13). Sonuç cümlenin BAŞINDA durur,
  // çünkü bildirim kutusu uzun cümlenin sonunu keser ve sona bırakılan sonuç
  // hiç görünmez. Türkçe biçimler Founder onaylıdır; değişikliği Founder verir.
  retDersDunyasi: (kod: string): string => yuzeyMetni(
    `Gidilemez: '${kod}' yalnız öğretim örneklerinde var.`,
    `Cannot navigate: '${kod}' exists only in teaching examples.`,
  ),
  retVarlikSiniri: (kod: string): string => yuzeyMetni(
    `Gidilemez: '${kod}' başka bir projenin kodu.`,
    `Cannot navigate: '${kod}' belongs to another project.`,
  ),
  retTanimYok: (kod: string): string => yuzeyMetni(
    `Gidilemez: '${kod}' hiçbir yerde tanımlı değil.`,
    `Cannot navigate: '${kod}' is not defined anywhere.`,
  ),
} as const;

/**
 * Ret sebebini kullanıcı cümlesine çevirir — kabuk sebep adını metne KENDİ
 * çevirmez, çünkü ikinci bir çeviri noktası iki dilin ayrışmasına kapı açar
 * (YUZ-1.2 deseni: aynı hüküm iki yerde yaşamaz).
 */
export function gezinmeRetCumlesi(sebep: GezinmeRetSebebi, kod: string): string {
  if (sebep === "ders-dünyası") return GEZINME_METINLERI.retDersDunyasi(kod);
  if (sebep === "varlık-sınırı") return GEZINME_METINLERI.retVarlikSiniri(kod);
  return GEZINME_METINLERI.retTanimYok(kod);
}

/**
 * ✅ ATEŞLEMİŞ HATIRLATICININ KAPATILMASI (KYN-YUZ-A03).
 *
 * Başarı cümlesi durum çubuğuna, başarısızlık cümlesi hata yüzeyine gider ve
 * ikisi de kaydın KODUNU anar; kod olmadan kullanıcı hangi hatırlatıcının
 * kapandığını ya da kapanmadığını ölçemez. Başarısızlık cümlesi sebebini de
 * söyler, çünkü "olmadı" demek kullanıcıyı kaynağa körlemesine gönderir.
 */
export const HATIRLATICI_KAPATMA_METINLERI = {
  get kapatilamaz(): string {
    return yuzeyMetni(
      "Bu satır kapatılamaz: kapatma yalnız ATEŞLEMİŞ hatırlatıcıya uygulanır. Uykuda bekleyen bir hatırlatıcı, hedefi henüz kapanmamış bir taahhüttür.",
      "This row cannot be closed: closing applies only to a FIRED Hatırlatıcı. A sleeping Hatırlatıcı is a commitment whose target has not closed yet.");
  },
  kapatildi: (kod: string): string => yuzeyMetni(
    `${kod} kapatıldı — hatırlatıcı yerinde kalır, yalnız durumu tamamlandı oldu.`,
    `${kod} was closed. The Hatırlatıcı stays in place; only its durum became tamamlandı.`),
  zatenKapali: (kod: string): string => yuzeyMetni(
    `${kod} zaten kapalı — dosyaya dokunulmadı.`,
    `${kod} is already closed; the file was left untouched.`),
  basarisiz: (kod: string, neden: string): string => yuzeyMetni(
    `${kod} kapatılamadı ve dosyaya DOKUNULMADI. Sebep: ${neden}. Kaynağı açıp durum alanını elle yazabilirsin.`,
    `${kod} could not be closed and the file was left UNTOUCHED. Reason: ${neden}. You may open the source and set the durum field by hand.`),
  get ayristirilamadi(): string {
    return yuzeyMetni("dosya ayrıştırılamadı", "the file could not be parsed");
  },
  get belgeDegisti(): string {
    return yuzeyMetni("belge ölçümden sonra değişti", "the document changed after the measurement");
  },
  get yazilamadi(): string {
    return yuzeyMetni("düzenleme uygulanamadı", "the edit could not be applied");
  },
  sureDoldu: (kod: string): string => yuzeyMetni(
    `${kod} için geri alma süresi doldu; dosyaya dokunulmadı.`,
    `The undo window for ${kod} has closed, so the file was left untouched.`),
  geriAlinamadi: (kod: string, neden: string): string => yuzeyMetni(
    `${kod} geri alınamadı ve dosyaya dokunulmadı. Sebep: ${neden}.`,
    `${kod} could not be undone and the file was left untouched. Reason: ${neden}.`),
  geriAlindi: (kod: string): string => yuzeyMetni(
    `${kod} geri alındı; dosya önceki hâline döndü.`,
    `${kod} was undone and the file returned to its previous text.`),
} as const;

export const GIYDIR_METINLERI = {
  get soru(): string { return yuzeyMetni("Bu çalışma alanında Sarmal görünümü giydirilmemiş — kanondaki renk/dekor ayarları uygulansın mı? (yalnız bu çalışma alanına yazılır)", "This workspace does not have the Sarmal appearance applied. Apply the canonical color and decoration settings? (Only this workspace is changed.)"); },
  get giydir(): string { return yuzeyMetni("Giydir", "Apply appearance"); },
  get birDahaSorma(): string { return yuzeyMetni("Bu projede sorma", "Don't ask in this project"); },
} as const;

export function imzaAlanBelgesi(zorunlu: boolean, tur?: string, degerler?: readonly string[]): string {
  const parcalar = [zorunlu ? yuzeyMetni("zorunlu", "required") : yuzeyMetni("isteğe bağlı", "optional")];
  if (tur) parcalar.push(yuzeyMetni(`tür: ${tur}`, `type: ${tur}`));
  if (degerler) parcalar.push(yuzeyMetni(`değerler: ${degerler.join(" · ")}`, `values: ${degerler.join(" · ")}`));
  return parcalar.join(" — ");
}

export function imzaBelgesi(): string {
  return yuzeyMetni("Kanondan (SNF-0) — `[ad]` = isteğe bağlı.", "From the canon (SNF-0) — a field in `[brackets]` is optional.");
}

export const YILDIZ_METINLERI = {
  get uzunNiyet(): string { return yuzeyMetni("Uzun niyet metnini üç tırnaklı çok satırlı biçime katlayabilirim; uzun satır bölününce okunurluk artar.", "I can fold the long intent into triple-quoted multiline form; splitting the long line improves readability."); },
  get tablo(): string { return yuzeyMetni("Tablonun sütunlarını hizalayabilirim — dikey çizgiler aynı hizaya gelir.", "I can align the table columns so their vertical bars line up."); },
  get terfi(): string { return yuzeyMetni("Olgunlaşan bellek kaydı beceriye terfi etmeye hazır — dönüşümü başlatabilirim.", "The mature Bellek record is ready for promotion to a Beceri; I can start the conversion."); },
  get bilinmeyenTip(): string { return yuzeyMetni("Bilinmeyen tip için düzeltme önerim var — en yakın kanonlu tipe çevirebilirim.", "I have a fix for the unknown type and can change it to the nearest canonical type."); },
  ipucu: (neden: string): string => yuzeyMetni(
    `${ipucuIsareti("yildiz")}**Kuzey Yıldızı** — bu satırda uygulanabilir bir öneri var:\n\n${neden}\n\nUygulamak için satıra gel ve **⌘.** (kod aksiyonları) menüsünü aç.`,
    `${ipucuIsareti("yildiz")}**North Star** — this row has an applicable suggestion:\n\n${neden}\n\nMove to the row and open the **⌘.** (code actions) menu to apply it.`,
  ),
  // Satır sonu notlarının kelimesi; simgeleri ailenin terfi ve uyarı simgesidir
  // ve dekorun `before` ekinde çizilir (simge-cizelgesi.ts SATIR_SONU_NOTLARI · VIT-KIMLIK-A07).
  get terfiBekliyor(): string { return yuzeyMetni("terfi bekliyor", "promotion pending"); },
  get uyari(): string { return yuzeyMetni("uyarı", "warning"); },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// GERİBİLDİRİM / TAKDİR YÜZEYİ
// ═══════════════════════════════════════════════════════════════════════════

export function takdirKanallari(): ReadonlyArray<{ param: string; emoji: string; ad: string; ipucu: string }> {
  return [
    { param: "teşekkür", emoji: "🙏", ad: yuzeyMetni("Teşekkür", "teşekkür"), ipucu: yuzeyMetni("minnet — emeğe selam", "gratitude — recognition for the work") },
    { param: "takdir", emoji: "❤️", ad: yuzeyMetni("Takdir", "takdir"), ipucu: yuzeyMetni("memnuniyet — tam isabet", "satisfaction — exactly right") },
    { param: "onur", emoji: "🏅", ad: yuzeyMetni("Onur", "onur"), ipucu: yuzeyMetni("üstün başarı — onurlandırma", "outstanding achievement — recognition") },
    { param: "öneri", emoji: "💡", ad: yuzeyMetni("Öneri", "öneri"), ipucu: yuzeyMetni("yapıcı geribildirim — daha iyisi için", "constructive feedback — toward something better") },
  ];
}

export const TAKDIR_METINLERI = {
  get yerTutucu(): string { return yuzeyMetni("Kadroya notun... yazıp aşağıdan kanalını seç: 🙏 ❤️ 🏅 💡", "Your note to the team... then choose its channel below: 🙏 ❤️ 🏅 💡"); },
  get istem(): string { return yuzeyMetni("Yazdığın geribildirim dile işlenir ve ajanın hafızasına geçer", "Your feedback is recorded in the language and enters the agent's memory"); },
  karsilama: (kod: string): string => yuzeyMetni(`**${kod}** tamamlandı 🕊️ Notunu aşağıya yaz, kanalını alttaki düğmeyle seç: 🙏 teşekkür · ❤️ takdir · 🏅 onur · 💡 öneri`, `**${kod}** is complete 🕊️ Write your note below, then choose its channel: 🙏 teşekkür · ❤️ takdir · 🏅 onur · 💡 öneri`),
  etiket: (kod: string): string => yuzeyMetni(`${kod} — kadroya geribildirim`, `${kod} — feedback to the team`),
  eklemeNoktasi: (kod: string, bulunan: string): string => yuzeyMetni(
    `Geribildirim yazılamadı — ${kod} satırındaki ekleme noktası doğrulanamadı (beklenen "tamamlandı", bulunan "${bulunan}"). Dosya bozulmasın diye yazım durdu; değeri elle işleyebilirsin.`,
    `Feedback could not be written because the insertion point on ${kod} was not verified (expected "tamamlandı", found "${bulunan}"). Writing stopped to protect the file; you can apply the value manually.`,
  ),
  islendi: (emoji: string, kod: string): string => yuzeyMetni(`${emoji} Geribildirim kadroya işlendi — ${kod}`, `${emoji} Feedback recorded for the team — ${kod}`),
  get bekliyorSus(): string { return yuzeyMetni("  ❤️  geribildirimini bekliyor", "  ❤️  awaiting your feedback"); },
  get bosDavetIpucu(): string { return yuzeyMetni("💓 Bu adım tamamlandı — üstündeki lense tıklayın: 🙏 teşekkür · ❤️ takdir · 🏅 onur · 💡 öneri", "💓 This Adım is complete — select the lens above: 🙏 teşekkür · ❤️ takdir · 🏅 onur · 💡 öneri"); },
  lensBasligi: (dolu: boolean, emojiler: string): string => dolu
    ? yuzeyMetni(`${emojiler}  geribildirim (ekle/düzenle)`, `${emojiler}  feedback (add/edit)`)
    : yuzeyMetni("🤍 geribildirim — teşekkür · takdir · onur · öneri", "🤍 feedback — teşekkür · takdir · onur · öneri"),
  lensIpucu: (kod: string): string => yuzeyMetni(`${kod} tamamlandı — kadro kalbini bekliyor`, `${kod} is complete — the team awaits your response`),
  mevcutNot: (not: string): string => yuzeyMetni(`Mevcut not: ${not}`, `Current note: ${not}`),
  kanalSec: (kod: string): string => yuzeyMetni(`${kod} için bir kanal seçin — notunuz bu etmenin siciline işlenir ve zamanla hafızasına aktarılır.`, `Choose a channel for ${kod}. Your note is recorded in this agent's history and carried into its memory over time.`),
  notIstemi: (emoji: string, ad: string): string => yuzeyMetni(`${emoji} ${ad} — kadroya notun`, `${emoji} ${ad} — your note to the team`),
  get hasatBos(): string { return yuzeyMetni("🌾 Hasat boş — henüz geribildirim notu yazılmamış.", "🌾 Harvest is empty; no feedback note has been written yet."); },
  // EKL-F6-A10: yol sabit yazılmaz; hasadın gerçekten yazdığı köke göreli yol verilir.
  hasat: (adet: number, yol: string): string => yuzeyMetni(`🌾 Hasat tamam: ${adet} geribildirim → ${yol} (STR-4)`, `🌾 Harvest finished: ${adet} feedback records → ${yol} (STR-4)`),
  get rafYok(): string {
    return yuzeyMetni(
      "Geribildirim hasadı yazılmadı, çünkü kökün giriş dosyası bir öğrenme rafı (ogrenme/) ilan etmiyor. Rafı giriş dosyasındaki bir Kitaplığın içinde ilan et ve hasadı yeniden koştur.",
      "The feedback harvest was not written because the entry file of the root declares no learning Raf (ogrenme/). Declare the Raf inside a Kitaplık in the entry file and run the harvest again.",
    );
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// YOL HARİTASI VE KONİ KARTI
// ═══════════════════════════════════════════════════════════════════════════

export const YOL_METINLERI = {
  daha: (adet: number): string => yuzeyMetni(`… +${adet} daha`, `… +${adet} more`),
  get grafinTamami(): string { return yuzeyMetni("tamamı: sarmal graf / etki", "all: Sarmal graph / impact"); },
  get bagimli(): string { return yuzeyMetni("bağımlı", "bağımlı"); },
  get etkiler(): string { return yuzeyMetni("etkiler", "affects"); },
  get gecisli(): string { return yuzeyMetni("🌊 geçişli", "🌊 transitive"); },
  get dogrudan(): string { return yuzeyMetni("⚡ doğrudan", "⚡ direct"); },
  // Ağaç satırı düz metin basar ve aile oraya ulaşamaz; iki kelimenin işaretsiz
  // hâli ağacın açıklama sütunu içindir (YUZ-4.2). Emojili eşleri yalnız koni
  // kartının webview'inde yaşar ve orada aileye çevrilir.
  get gecisliDuz(): string { return yuzeyMetni("geçişli", "transitive"); },
  get dogrudanDuz(): string { return yuzeyMetni("doğrudan", "direct"); },
  etkiSayaci: (dogrudan: number, gecisli: number): string => yuzeyMetni(`${dogrudan} doğrudan · ${gecisli} geçişli`, `${dogrudan} direct · ${gecisli} transitive`),
  kabul: (adet: number): string => yuzeyMetni(`↳ kabul · ${adet} madde`, `↳ kabul · ${adet} item${adet === 1 ? "" : "s"}`),
  get koniDetayi(): string { return yuzeyMetni("detay: koni kartı", "details: cone card"); },
  yavasGenisletme: (sure: number, kim: string, adet: number): string => yuzeyMetni(`${sure} ms · ${kim} · ${adet} çocuk`, `${sure} ms · ${kim} · ${adet} children`),
  kirikDosya: (adet: number): string => yuzeyMetni(`${adet} dosya ayrıştırılamadı`, `${adet} file${adet === 1 ? "" : "s"} could not be parsed`),
  get kirikDosyaAciklamasi(): string { return yuzeyMetni("sözdizimi kırık — harita bu dosyaları göremiyor", "syntax is broken — the map cannot see these files"); },
  // 🗺️ PRF-TA-A03: okunamayan dosya ayrı sayılır. Turun görüntüsü kırık ile
  // okunamayanı iki ayrı kümede taşır ve panel de onları ayırmak zorundadır:
  // sözdizimi kırık dosya YAZILARAK onarılır, okunamayan dosya ise silinmiş ya
  // da erişilemez durumdadır ve kullanıcı ikisine aynı şeyi yapamaz. Sayı
  // görüntüden gelir, ad listesi gelmez; panel bilmediği adı uydurmaz.
  okunamayanDosya: (adet: number): string => yuzeyMetni(`${adet} dosya okunamadı`, `${adet} file${adet === 1 ? "" : "s"} could not be read`),
  get okunamayanDosyaAciklamasi(): string { return yuzeyMetni("diskten okunamadı — silinmiş ya da erişilemeyen dosya", "could not be read from disk — a deleted or inaccessible file"); },
  bilgiGrubuIpucu: (etiket: string, aciklama: string): string => yuzeyMetni(`${etiket}${aciklama ? `\n${aciklama}` : ""}\ngenişlet → hedefe tıklayın: düğüme atla`, `${etiket}${aciklama ? `\n${aciklama}` : ""}\nexpand → select a target to jump to its node`),
  bilgiIpucu: (etiket: string, aciklama: string, hedef: boolean): string => yuzeyMetni(`${etiket}${aciklama ? `\n${aciklama}` : ""}${hedef ? "\ntıklayın: düğüme atla" : ""}`, `${etiket}${aciklama ? `\n${aciklama}` : ""}${hedef ? "\nselect to jump to the node" : ""}`),
  get dugumeAtla(): string { return yuzeyMetni("Düğüme atla", "Jump to node"); },
  kosumIpucu: (etiket: string, zaman: string): string => yuzeyMetni(`${etiket}\n${zaman}\ntıklayın: tam konuşma (ham prompt + ham yanıt)`, `${etiket}\n${zaman}\nselect for the full conversation (raw prompt + raw response)`),
  // HST-MTR-A04: dış yürütücünün teması (MCP sef ve durum-guncelle) koşum satırı olur.
  // Satır yalnız çağrının kendisidir; ham istem ve yanıt toplanmadığı için konuşma vaat edilmez.
  yurutucuTemasi: (arac: string): string => yuzeyMetni(`yürütücü · ${arac}`, `executor · ${arac}`),
  yurutucuAciklamasi: (yurutucu: string | undefined, durum: string | undefined): string =>
    [yurutucu ?? "", durum ? `→ ${MINI_GRAF_METINLERI.durum(durum)}` : ""].filter(Boolean).join(" · "),
  yurutucuIpucu: (etiket: string, zaman: string): string => yuzeyMetni(`${etiket}\n${zaman}\nyürütücü teması: yalnız çağrının kendisi kaydedilir; ham istem ve yanıt toplanmaz`, `${etiket}\n${zaman}\nexecutor contact: only the call itself is recorded; the raw prompt and response are not collected`),
  get konusmaDetayi(): string { return yuzeyMetni("Konuşma Detayı", "Conversation Details"); },
  get bosRay(): string { return yuzeyMetni("ray döşendi — vagon bekleniyor", "track laid — awaiting a car"); },
  // 🪆 EKL-F7-A09: kapsayıcı varlık satırı kaç projeyi sardığını söyler (küme kimliği).
  kumeAciklama: (sayi: number): string => yuzeyMetni(`${sayi} proje`, `${sayi} project${sayi === 1 ? "" : "s"}`),
  varlikIpucu: (tip: string, kod: string, kok: string, blok: number, bloklu: number): string => {
    const gorunenTip = kanonikWidgetAdi(tip, tip);
    return yuzeyMetni(`${gorunenTip} · ${kod}\n${kok}\nBlok: ${blok}${bloklu ? `\naltında ${bloklu} bloklu adım` : ""}`, `${gorunenTip} · ${kod}\n${kok}\nBlok: ${blok}${bloklu ? `\n${bloklu} bloklu Adım node${bloklu === 1 ? "" : "s"} below` : ""}`);
  },
  aktifAciklama: (aciklama: string): string => yuzeyMetni(`aktif · ${aciklama}`, `active · ${aciklama}`),
  aktifIpucu: (ipucu: string): string => yuzeyMetni(`AKTİF VARLIK — imleç bu projede\n${ipucu}`, `ACTIVE ENTITY — the cursor is in this project\n${ipucu}`),
  get varligaOdaklan(): string { return yuzeyMetni("Varlığa odaklan", "Focus entity"); },
  get gelistiriliyor(): string { return yuzeyMetni("geliştiriliyor", "in progress"); },
  tarife: (tarih: string): string => yuzeyMetni(`\n\n${ipucuIsareti("zaman")}tarife: **${tarih}** (motor nöbeti: rötar/yaklaşıyor — faz-vade)`, `\n\n${ipucuIsareti("zaman")}schedule: **${tarih}** (engine check: overdue/approaching — faz-vade)`),
  // VIT-KIMLIK-A07 (Founder sade hâli, 2026-09-13): Blok satırının planlanmamış
  // sayacı kelimeye iner. Ağaç açıklaması düz metindir ve resim taşımaz; eski buz
  // işaretinin anlamını artık kelimenin kendisi taşır.
  planlanmamisSayac: (tamam: number, toplam: number): string => yuzeyMetni(`planlanmamış [${tamam}/${toplam}]`, `planlanmamış [${tamam}/${toplam}]`),
  // KPS-SIR-A01 (Founder hükmü 2026-09-29): beyan bir zaman bağı değildir; Fazsız Blok
  // motorda `fazsız-blok` hatasıdır ve ipucu bunu açıkça söyler (MIM-1.2).
  planlanmamis: (neden: string): string => yuzeyMetni(`\n\n${ipucuIsareti("planlanmamis")}**planlanmamış** — ${neden}\n\n_Bu beyan bir zaman bağı değildir: Fazsız Blok \`fazsız-blok\` hatası verir (MIM-1.2). Bloku bir Faza bağla._`, `\n\n${ipucuIsareti("planlanmamis")}**planlanmamış** — ${neden}\n\n_This declaration is not a time binding: a Blok without a Faz is a \`fazsız-blok\` error (MIM-1.2). Bind the Blok to a Faz._`),
  // KPS-ADA-A01 (Founder şerhi 2026-09-13): başka projenin Fazına ad alanıyla bağlanan
  // Blok kendi projesinde durur. Satırın yanındaki not bağı söyler, ipucu sebebini.
  caprazFaz: (faz: string, proje: string): string => yuzeyMetni(`${proje} projesinin ${faz} Fazına bağlı`, `bound to the Faz ${faz} of ${proje}`),
  caprazFazIpucu: (faz: string, proje: string): string => yuzeyMetni(`\n\n${ipucuIsareti("kenar")}**${proje}** projesinin **${faz}** Fazına bağlıdır. Blok kendi projesinin altında durur ve o Fazın sayacına katılmaz.`, `\n\n${ipucuIsareti("kenar")}Bound to the Faz **${faz}** of **${proje}**. The Blok stays under its own Proje and is not counted in that Faz.`),
  blokluAlt: (adet: number): string => yuzeyMetni(` · ${ipucuIsareti("ret", "hata")}altında ${adet} bloklu`, ` · ${ipucuIsareti("ret", "hata")}${adet} ${adet === 1 ? "node below is" : "nodes below are"} bloklu`),
  get ac(): string { return yuzeyMetni("Aç", "Open"); },
  yasakGecis: (turkce: string, kod: string, eski: string, yeni: string): string => yuzeyMetni(turkce, `Transition ${eski} → ${yeni} is not allowed for ${kod}.`),
  geriAlma: (kod: string, eski: string, yeni: string): string => yuzeyMetni(`${kod}: ${eski} → ${yeni} (geri-alma — denetim bilgi notu düşer)`, `${kod}: ${eski} → ${yeni} (rollback — an audit note will be recorded)`),
  kartBasligi: (kod: string): string => kod,
  rayBloklari: (tamam: number, toplam: number, adet: number): string => yuzeyMetni(`[${tamam}/${toplam}] · ${adet} blok`, `[${tamam}/${toplam}] · ${adet} Blok node${adet === 1 ? "" : "s"}`),
  get raySec(): string { return yuzeyMetni("Hangi rayın makinisti olalım?", "Which track should we drive?"); },
  get webDili(): string { return yuzeyDili === "en" ? "en" : "tr"; },
  get yok(): string { return yuzeyMetni("— yok —", "— none —"); },
  kuralKapsami: (katman: string, kapsam: string): string => yuzeyMetni(`${katman ? ` · ${katman}` : ""} · kapsam: ${kapsam}`, `${katman ? ` · ${katman}` : ""} · scope: ${kapsam}`),
  genelYasa: (adet: number): string => yuzeyMetni(`+ ${adet} genel yasa (tüm düğümlere düşer — kapsam: genel/tümü)`, `+ ${adet} general law${adet === 1 ? "" : "s"} (applies to every node — kapsam: genel/tümü)`),
  bagliKurallar: (adet?: number): string => yuzeyMetni(`📏 bağlı kurallar${adet === undefined ? "" : ` (${adet})`}`, `📏 bound rules${adet === undefined ? "" : ` (${adet})`}`),
  get ozelKuralYok(): string { return yuzeyMetni("— bu düğüme ÖZEL kural yok —", "— no rule specific to this node —"); },
  get dosyadaAc(): string { return yuzeyMetni("📂 dosyada aç", "📂 open in file"); },
  alan: (alan: "görev" | "kabul" | "sınır" | "dokunulmaz" | "referans" | "rapor" | "yama"): string => ({
    // KOD-INGILIZCE-YUZ: kartın hanesi dosyadaki alanı adlandırır; iki dilde de alanın adıdır.
    görev: yuzeyMetni("🎯 görev", "🎯 görev"), kabul: yuzeyMetni("✅ kabul", "✅ kabul"),
    sınır: yuzeyMetni("🚧 sınır", "🚧 sınır"), dokunulmaz: yuzeyMetni("🛑 dokunulmaz", "🛑 dokunulmaz"),
    referans: yuzeyMetni("📚 referans", "📚 referans"), rapor: yuzeyMetni("📄 rapor", "📄 rapor"),
    yama: yuzeyMetni("🩹 yama", "🩹 yama"),
  })[alan],
  get bagimliDugumler(): string { return yuzeyMetni("⬅️ bağımlı olduğu düğümler", "⬅️ nodes it depends on"); },
  get etkiledigiDugumler(): string { return yuzeyMetni("➡️ etkilediği düğümler", "➡️ nodes it affects"); },
  konusmaBasligi: (rol: unknown, adim: unknown): string => yuzeyMetni(`Konuşma — ${String(rol ?? "?")} · ${String(adim ?? "")}`, `Conversation — ${String(rol ?? "?")} · ${String(adim ?? "")}`),
  konusmaOzeti: (zaman: string, ajan: string, giris: string, cikis: string, sira: string): string => yuzeyMetni(`🕐 ${zaman} · 👤 ajan: <b>${ajan}</b> · 🎫 token: <b>${giris}</b> → <b>${cikis}</b> · sıra #${sira}`, `🕐 ${zaman} · 👤 agent: <b>${ajan}</b> · 🎫 tokens: <b>${giris}</b> → <b>${cikis}</b> · sequence #${sira}`),
  beceriler: (beceriler: string): string => yuzeyMetni(`⚙️ beceriler: ${beceriler}`, `⚙️ Beceri: ${beceriler}`),
  beceriSayisi: (adet: number): string => yuzeyMetni(`${adet} beceri`, `${adet} Beceri`),
  get hamPrompt(): string { return yuzeyMetni("📤 ŞEF'in ham prompt'u", "📤 Raw lead prompt"); },
  get hamYanit(): string { return yuzeyMetni("📥 Etmenin ham yanıtı", "📥 Raw agent response"); },
} as const;

export const MINI_GRAF_METINLERI = {
  get dil(): string { return yuzeyDili === "en" ? "en" : "tr"; },
  durum: (durum: string): string => ({
    // KOD-INGILIZCE-YUZ: değer dosyadaki `durum:` değeridir ve iki dilde aynen anılır.
    beklemede: yuzeyMetni("beklemede", "beklemede"),
    geliştirmede: yuzeyMetni("geliştirmede", "geliştirmede"),
    tamamlandı: yuzeyMetni("tamamlandı", "tamamlandı"),
    bloklu: yuzeyMetni("bloklu", "bloklu"),
    doğrulanmamış: yuzeyMetni("doğrulanmamış", "doğrulanmamış"),
  }[durum] ?? durum),
  eksikMeyve: (adet: number): string => yuzeyMetni(`${adet} diskte yok`, `${adet} missing from disk`),
  meyveSayaci: (adet: number): string => yuzeyMetni(`${adet} meyve`, `${adet} Meyve`),
  beyanYolu: (bos: boolean, yol: string): string => yuzeyMetni(`${bos ? "beyan edildi, diskte yok" : "diskte var"}: ${yol}`, `${bos ? "declared, missing from disk" : "present on disk"}: ${yol}`),
  kaynakIpucu: (baslik: string): string => yuzeyMetni(`${baslik}\ntıklayın: kaynağa atla`, `${baslik}\nselect to jump to source`),
  get ariaGraf(): string { return yuzeyMetni("tüm proje mini grafı", "whole-project mini graph"); },
  get bosGraf(): string { return yuzeyMetni("henüz Faz, Blok, Katman, AltKatman veya Adım yok", "there is no Faz, Blok, Katman, AltKatman or Adım yet"); },
  get dugum(): string { return yuzeyMetni("düğüm", "node"); },
  get bag(): string { return yuzeyMetni("bağ", "edge"); },
  get kuruluyor(): string { return yuzeyMetni("harita kuruluyor…", "building map…"); },
  // Görünüm seçici (Founder 2026-10-21): üç görünümün adı ve bir cümlelik tarifi.
  gorunumAdi: (g: string): string => ({
    klasik: yuzeyMetni("Klasik", "Classic"),
    agac: yuzeyMetni("Ağaç", "Tree"),
    ilerleme: yuzeyMetni("İlerleme", "Progress"),
  }[g] ?? g),
  gorunumTarifi: (g: string): string => ({
    klasik: yuzeyMetni("Cam mercekli raylarda tam proje grafı, bağımlılık eğrileriyle.", "The full project graph on glass-lens rails, with dependency curves."),
    agac: yuzeyMetni("Her düğüm kendi satırında; girinti, durum noktası ve bağ şeridi.", "One node per row, with indent, status dots and a link strip."),
    ilerleme: yuzeyMetni("Her Katman bir kart: tamamlanan ve toplam Adım, ince ilerleme çubuğu.", "One card per Katman: completed and total Adım, with a thin progress bar."),
  }[g] ?? g),
  get gorunumBasligi(): string { return yuzeyMetni("Görünüm seç", "Choose a view"); },
  gizliSatir: (n: number): string => yuzeyMetni(`+${n} tamamlanmış satır gizli`, `+${n} completed rows hidden`),
  get gorunumKapat(): string { return yuzeyMetni("Kapat", "Close"); },
} as const;

/**
 * Ailenin yüzeyde görünen adı: kanondaki anahtarın kendisi. Aile adı dosyada
 * `Tip` ilanının `aile:` alanında ve Kural `kapsam:` seçicisinde yazılır; bu
 * yüzden İngilizce yüz de onu çevirmeden anar (KOD-INGILIZCE-YUZ).
 */
export function aileAdi(aile: string): string {
  return aile;
}

export const TAMAMLAMA_ORTAK_PARAMETRELERI: Readonly<Record<string, () => string>> = {
  kod: () => yuzeyMetni("benzersiz kimlik — her düğümün ilk parametresidir", "unique identity — the first parameter of every node"),
  ad: () => yuzeyMetni("insan-okur ad (snake_case)", "human-readable name (snake_case)"),
  ne: () => yuzeyMetni("bu düğüm ne? (kısa açıklama)", "what is this node? (short description)"),
  aile: () => yuzeyMetni("tip tanımında düğümün ait olduğu aile", "the family a node belongs to in a type declaration"),
  içerir: () => yuzeyMetni("izinli çocuk tipleri (liste)", "allowed child types (list)"),
  renk: () => yuzeyMetni("aile/tip rengi (#RRGGBB)", "family/type color (#RRGGBB)"),
  her: () => yuzeyMetni("koleksiyondan üret — döngünün bildirimsel karşılığıdır", "produce from a collection — the declarative counterpart of a loop"),
  görünür: () => yuzeyMetni("koşullu göster — örnek: `görünür: yaş >= 18`", "show conditionally — example: `görünür: yaş >= 18`"),
  boşsa: () => yuzeyMetni("liste boşken ne gösterileceğinin niyeti", "intent for what to show when the list is empty"),
  rota: () => yuzeyMetni("adlandırılmış gezinme yolu", "named navigation path"),
  yetki: () => yuzeyMetni("erişim ilanı (herkese · girişli · rol) — D5 ortak sözlük", "access declaration (herkese · girişli · role) — shared D5 vocabulary"),
  yol: () => yuzeyMetni("ucun HTTP yolu", "the endpoint's HTTP path"),
  metod: () => yuzeyMetni("istek yöntemi (GET · POST …) — kanonla aynı tek kelime yazılır", "request method (GET · POST …) — written with the canonical token"),
};

export const TAMAMLAMA_METINLERI = {
  get belgeKodu(): string { return yuzeyMetni("belgedeki KOD — akış hedefi (--> = besler)", "CODE in this document — flow target (--> = besler)"); },
  get yetkiKademesi(): string { return yuzeyMetni("yetki kademesi", "clearance tier"); },
  get tipografiRolu(): string {
    return yuzeyMetni(
      "tipografi ROLÜ (Tema sözleşmesi — sayısal değer teknoloji temasında yaşar)",
      "typography ROLE (Tema contract — the numeric value lives in the technology's theme file)",
    );
  },
} as const;

export function tipTamamlamaBelgesi(simge: string, ad: string, aile: string, ne: string): string {
  return `${simge ? simge + " " : ""}**${ad}** — _${aileAdi(aile)}_ ${yuzeyMetni("ailesi", "family")}\n\n${ne}`;
}

export function enumDegeriDetayi(param: string, tip?: string): string {
  const gorunenTip = tip ? kanonikWidgetAdi(tip, tip) : undefined;
  return yuzeyMetni(
    `${param} değeri${gorunenTip ? ` (${gorunenTip})` : ""}`,
    `${param} value${gorunenTip ? ` (${gorunenTip})` : ""}`,
  );
}

export function ifadePaletiDetayi(kategori: string, es?: string): string {
  return yuzeyMetni(
    `ifade paleti · ${kategori}${es ? ` · kanonik eşleme: ${es}` : ""}`,
    `expression palette · ${kategori}${es ? ` · canonical mapping: ${es}` : ""}`,
  );
}

export function ifadePaletiBelgesi(kavram: string, kategori: string): string {
  return yuzeyMetni(
    `**${kavram}** — tasarım sözlüğü (_${kategori}_)\n\nİfade paleti önerisi: niyeti DETAYLI yazmaya yardım eder — rijit enum değil, doğrulanmaz.`,
    `**${kavram}** — design vocabulary (_${kategori}_)\n\nExpression-palette suggestion: helps describe intent in detail; it is not a rigid enum and is not validated.`,
  );
}

/**
 * Şema alan dizgesinin okuma yüzü (KOD-INGILIZCE-YUZ · kontrolcü incelemesi 2026-10-10): Türkçe
 * yüz kanondaki dizgenin kendisidir; İngilizce yüz sözlüğün `semaAlani` hanesidir ve
 * alanın adını ve enum değerlerini aynen taşır. Hanesi olmayan dizge (yalnız enum
 * değerlerinden oluşan `düzey (hata|uyarı|bilgi)` gibi) olduğu gibi gösterilir.
 */
export function semaAlaniEtiketi(ham: string): string {
  return yuzeyMetni(ham, sozlukDuzYazisi("semaAlani", ham, ham, "en", "kaynak"));
}

export function semaAlaniDetayi(rozet: string, tip: string, ham: string): string {
  const gorunenTip = kanonikWidgetAdi(tip, tip);
  return yuzeyMetni(`${rozet} ${gorunenTip} şeması — ${ham}`, `${rozet} ${gorunenTip} schema — ${semaAlaniEtiketi(ham)}`);
}

export function kenarTamamlamaDetayi(ne: string): string {
  return yuzeyMetni(`kenar · ${ne}`, `edge · ${ne}`);
}

export function kenarTamamlamaBelgesi(ad: string, ne: string): string {
  return yuzeyMetni(`**${ad}** (kenar)\n\n${ne}`, `**${ad}** (edge)\n\n${ne}`);
}

export function emojiEsdegerDetayi(mevcut: string | undefined, emoji: string): string {
  return `${mevcut ? `${mevcut} · ` : ""}🌍 ${emoji}`;
}

export function tipTamamlamaDetayi(simge: string, aile: string, ne: string): string {
  return `${simge ? `${simge} ` : ""}${aileAdi(aile)} · ${ne}`;
}

// ═══════════════════════════════════════════════════════════════════════════
// ÜZERİNE-GELME / ÖĞRENİM YÜZEYİ
//
// İpucu sağlayıcısı yalnız olguyu çözer. Kullanıcının okuduğu cümleler burada
// iki haneli yaşar; böylece sağlayıcı içinde ikinci bir Türkçe metin evreni
// doğmaz ve dil değişikliği sonraki hover çağrısında doğrudan görünür.
// ═══════════════════════════════════════════════════════════════════════════

const IPUCU_PARAM_TR: Readonly<Record<string, string>> = {
  kod: "benzersiz kimlik (KOD) — ilk parametre, global benzersiz",
  ad: "insan-okur ad (snake_case)",
  ne: "bu düğüm ne? — kısa açıklama",
  aile: "tip tanımında ait olduğu aile",
  içerir: "izinli çocuk tipleri",
  renk: "aile/tip rengi (#RRGGBB)",
  görev: "Adım'ın yapacağı iş — bağlam-konisi (orkestratör prompt üretir)",
  kabul: "kabul kriterleri — Sınama bunları meyveye karşı doğrular",
  dokunulmaz: "değiştirilemeyecekler (locked)",
  sınır: "bu adımın nerede durduğu",
  her: "koleksiyondan üret: `her: sepet.ürünler` — for döngüsünün bildirimsel karşılığı; çeviriyi ajan yapar",
  görünür: "koşullu göster: `görünür: yaş >= 18 ve değil kilitli` — if'in bildirimsel karşılığı",
  boşsa: "boş-durum niyeti: koleksiyon boşken ne gösterilir (`boşsa: MSJ-BOS`)",
  rota: "adlandırılmış gezinme yolu (`rota: \"/giris\"`)",
  koruma: "erişim bekçisi: `girişli` · `girişsiz` (auth-guard niyeti)",
  tema: "görsel anayasa referansı (Tema KOD'u)",
  bağla: "iki-yönlü durum bağı (erişim): `bağla: DRM-OTURUM.hatırla`",
  tür: "çeşit seçimi (bağlama göre: canlandırma türü · alan türü · düğme türü)",
  süre: "zaman niyeti (`\"300ms\"` · `\"5dk\"`)",
  eğri: "canlandırma eğrisi (`hızlıÇıkışYavaşGiriş` — Curves karşılığı)",
  yol: "ucun HTTP yolu (`yol: \"/giris\"` — tabanYol'a eklenir)",
  metod: "HTTP metodu: GET · POST · PUT · DELETE (kanonla tek kelime)",
  istek: "istek gövdesi sözleşmesi (Sözleşme KOD'u)",
  yanıt: "yanıt sözleşmesi (Sözleşme KOD'u)",
  yetki: "erişim ilanı — Uç'ta: `herkese` · `girişli` · rol; Etmen'de: RBAC kademesi (L1–L6, kanon yetkiSozlugu — tek kaynak)",
  şema: "tablo şeması — Sözleşme'den türetilir (tek gerçek)",
  otorite: "kural önceliği: `anayasa` › `politika` › `tercih` — çakışmada üst alttakini ezer (varsayılan: tercih)",
  ebedi: "dokunulmazlık bayrağı: `ebedi: evet` — yalnız anayasa kuralında; diff gelirse `ebedi-ihlal` (kurucu bile değiştiremez)",
  katman: "kuralı KİM zorlar: `yapısal` (graf/Denetçi) · `eşik` (koşul motoru) · `niyet` (zorlanamaz — ne: metni prompt'a gider)",
  kapsam: "kural-konisi seçicisi: aile (`etmen`) · tip (`Adım`) · tek KOD · `tümü` — kural kapsadığına otomatik bağlanır",
  uzmanlık: "Etmen'in alanı: `önyüz · arkayüz · güvenlik · yapay-zekâ · test · altyapı · yönetişim`",
  bellek: "Etmen bellek kapsamı: `izole | paylaşık` — denetçi = izole (EBEDİ); L5 + paylaşık = HATA",
  model: "model önerisi: varsayılan tercih — nihai seçim ORKESTRATÖRÜN (etmen model seçemez)",
  tetik: "Etmen'in devreye girme koşulu",
  önce: "koşum-öncesi Kanca kimlikleri: yönetişim denetiminden SONRA çalışır, atlanamaz",
  sonra: "koşum-sonrası Kanca KOD'ları: çıktı doğrulama/audit/bildirim",
  hataDa: "hata Kanca KOD'ları: fallback/eskalasyon",
  araçlar: "izinli MCP/Araç KOD listesi: yazılmayan YASAK — en-az-yetki",
  sağlar: "Beceri'nin sağladığı Yetenek KOD'u: stack-agnostik yapabilirlik — `sağlar: YTN-DURUM-YONETIMI`",
  yığın: "Beceri'nin teknoloji yığını: `flutter · react · fastapi · evrensel` — aynı Yetenek'in yığın-uygulamaları ayrı Beceriler",
  neZaman: "Beceri tetiklenme tarifi (zorunlu): hangi durumda kullanılır",
  kurallar: "Beceri uygulama kuralları (zorunlu): liste ya da üç tırnaklı blok",
  antiDesen: "kaçınılacaklar (zorunlu): numaralı anti-desen listesi",
  neden: "kural gerekçeleri — güvenlik/KVKK becerisinde ZORUNLU",
  kullanır: "tüketici-beyan kenarı: Adım `kullanır: BCR-…` — koni beceriyi otomatik getirir (çift-kaynak yasak)",
  alanlar: "veri sözleşmesinin şeması: kompakt harita — `eposta: \"metin · zorunlu · eposta-biçimi\"`",
  hatalar: "uç sözleşmesinin hata haritası: `401: \"#hata.kimlik-geçersiz\"`",
  sürüm: "sözleşme sürümü: kırıcı değişiklikte artırılır — kırıcı değişiklik denetimi çalışma anında yapılacaktır (beklemede)",
  nasılUygula: "ders belleğinde zorunlu: adım adım uygulama tarifi — gerekçesiz ders ezberdir",
  aşama: "bellek terfi hattı: `pratik → bellek → karar → yasa-taslağı → yasa` — bekleyen-terfi Denetçi ölçer",
  alan: "Politika'nın alanı: `öğrenme · maliyet · güvenlik · hız · içerik`",
  yargıAlanı: "Mevzuat'ın hukuk alanı: `TR · AB · ABD · küresel`",
  yaptırım: "Mevzuat ihlal sonucu: ceza/SLA özeti (`\"72 saat VERBİS bildirimi\"`)",
  zorunluKılar: "Mevzuat kenarı: hangi Adım/Kapı/Politika'yı bağlıyor — bağsız Mevzuat = öksüz",
  hatırlat: "Hatırlatıcı kenarı: hedef aktifleşince koniyle GELİR; açıkken hedef kapatılırsa `kaçırılmış-hatırlatıcı`",
  çapa: "Hatırlatıcı sınıfı: `mimari ≫ adım > yasa/nitelik > gelecek` — backlog önceliği",
  dönüşTetikleyici: "park edilen Fikir/Hatırlatıcı'nın dönüş koşulu",
  boyutlar: "Değerlendirme ağırlık haritası: toplam 1.0 — Denetçi doğrular",
  eşikler: "Değerlendirme skor→aksiyon: `kabul · kabulNotlu · izlemeyle · revizyon` — altı red-eskalasyon",
  hedef: "Değerlendirme'nin puanladığı şey: `etmen-çıktısı · meyve · adım`",
  gerekçe: "Karar'ın zorunlu alanı: GEREKÇESİZ KARAR GEÇERSİZ",
  teşekkür: "🙏 Founder minneti — geribildirim kanalı; hasatla ajan hafızasına akar",
  onur: "🏅 Founder onurlandırması — üstün başarı kaydı",
  öneri: "💡 Founder yapıcı geribildirimi — daha iyisi için",
  takdir: "❤️ Founder'ın kadroya kalp notu — tamamlanan Adım'a yazılır; orkestratör koni üretirken ajanlara TAŞIR",
};

const IPUCU_PARAM_EN: Readonly<Record<string, string>> = {
  kod: "unique identity (CODE) — the first parameter and globally unique",
  ad: "human-readable name (snake_case)",
  ne: "what is this node? — a short description",
  aile: "the family declared for a type",
  içerir: "allowed child types",
  renk: "family/type color (#RRGGBB)",
  görev: "the work the Adım will do — part of the context cone used to build the orchestrator prompt",
  kabul: "acceptance criteria — Sınama nodes verify the Meyve against these",
  dokunulmaz: "areas that must not be changed (locked)",
  sınır: "where this Adım stops",
  her: "produce from a collection: `her: sepet.ürünler` — the declarative counterpart of a loop; the agent translates it",
  görünür: "show conditionally: `görünür: yaş >= 18 ve değil kilitli` — the declarative counterpart of an if statement",
  boşsa: "empty-state intent: what is shown when the collection is empty (`boşsa: MSJ-BOS`)",
  rota: "named navigation path (`rota: \"/giris\"`)",
  koruma: "access guard: `girişli` · `girişsiz`",
  tema: "visual-constitution reference (Tema CODE)",
  bağla: "two-way state binding: `bağla: DRM-OTURUM.hatırla`",
  tür: "variant selection, depending on context: animation, field or button kind",
  süre: "time intent (`\"300ms\"` · `\"5dk\"`)",
  eğri: "animation curve (`hızlıÇıkışYavaşGiriş` — the Curves counterpart)",
  yol: "the endpoint's HTTP path (`yol: \"/giris\"`, appended to tabanYol)",
  metod: "HTTP method: GET · POST · PUT · DELETE (the canonical token is used)",
  istek: "request-body contract (Sözleşme CODE)",
  yanıt: "response contract (Sözleşme CODE)",
  yetki: "access declaration — `herkese` · `girişli` · role on an Uç; RBAC tier L1–L6 on an Etmen",
  şema: "table schema — derived from a Sözleşme (single source of truth)",
  otorite: "rule precedence: `anayasa` › `politika` › `tercih`; a higher authority overrides a lower one",
  ebedi: "immutability flag: `ebedi: evet`; constitutional rules only, with `ebedi-ihlal` on drift",
  katman: "who enforces the rule: `yapısal` (graph/checker) · `eşik` (threshold engine) · `niyet` (intent passed through ne:)",
  kapsam: "rule-cone selector: family (`etmen`) · type (`Adım`) · one CODE · `tümü`; the rule binds automatically",
  uzmanlık: "the Etmen's specialty: `önyüz · arkayüz · güvenlik · yapay-zekâ · test · altyapı · yönetişim`",
  bellek: "the Etmen's memory scope: `izole | paylaşık`; inspectors are `izole` and L5 with `paylaşık` is an error",
  model: "model preference — the final choice belongs to the orchestrator, not the Etmen",
  tetik: "condition that activates the Etmen",
  önce: "pre-run Kanca identities; they run after validation checks and cannot be skipped",
  sonra: "post-run Kanca CODEs for output validation, audit and notification",
  hataDa: "error Kanca CODEs for fallback and escalation",
  araçlar: "allowed MCP/tool CODE list; anything not declared is forbidden (least privilege)",
  sağlar: "Yetenek CODE provided by a Beceri: stack-agnostic ability — `sağlar: YTN-DURUM-YONETIMI`",
  yığın: "the Beceri's technology stack: `flutter · react · fastapi · evrensel`; each stack implementation is a separate Beceri",
  neZaman: "required Beceri trigger: when it should be used",
  kurallar: "required Beceri application rules: a list or triple-quoted block",
  antiDesen: "required numbered list of patterns to avoid",
  neden: "rule rationale — required on a security or privacy Beceri",
  kullanır: "consumer-declared edge: `kullanır: BCR-…`; the cone brings the Beceri automatically",
  alanlar: "data-contract schema: compact map — `eposta: \"metin · zorunlu · eposta-biçimi\"`",
  hatalar: "endpoint contract error map: `401: \"#error.invalid-credentials\"`",
  sürüm: "contract version; increment on a breaking change (live checking is pending)",
  nasılUygula: "required on a lesson Bellek (`tür: ders`): step-by-step application instructions",
  aşama: "memory promotion path: `pratik → bellek → karar → yasa-taslağı → yasa`",
  alan: "the Politika's dimension: `öğrenme · maliyet · güvenlik · hız · içerik`",
  yargıAlanı: "legal jurisdiction: `TR · AB · ABD · küresel`",
  yaptırım: "regulatory consequence: penalty/SLA summary (`\"72-hour regulator notification\"`)",
  zorunluKılar: "Mevzuat edge: the Adım, Kapı or Politika it binds; a Mevzuat bound to nothing is orphaned",
  hatırlat: "Hatırlatıcı edge: enters the cone when its target activates; closing the target while open raises `kaçırılmış-hatırlatıcı`",
  çapa: "the Hatırlatıcı's class: `mimari ≫ adım > yasa/nitelik > gelecek` — backlog priority",
  dönüşTetikleyici: "return condition for a parked Fikir or Hatırlatıcı",
  boyutlar: "the Değerlendirme's weight map; the checker verifies that the total is 1.0",
  eşikler: "the Değerlendirme's score-to-action map: `kabul · kabulNotlu · izlemeyle · revizyon`",
  hedef: "what the Değerlendirme scores: `etmen-çıktısı · meyve · adım`",
  gerekçe: "required rationale of a Karar; a Karar without rationale is invalid",
  teşekkür: "🙏 Founder gratitude — a feedback channel carried into agent memory at harvest",
  onur: "🏅 Founder recognition — a record of outstanding achievement",
  öneri: "💡 constructive Founder feedback — toward a better result",
  takdir: "❤️ Founder's note to the team — written to the completed Adım and carried into agent cones",
};

export function ipucuParamMetni(ad: string): string | undefined {
  const hane = yuzeyDili === "en" ? IPUCU_PARAM_EN : IPUCU_PARAM_TR;
  return hane[ad];
}

const IPUCU_ANAHTAR_TR: Readonly<Record<string, string>> = {
  çağır: "kod-tabanlı içe-aktarma: `çağır KOD` — yol değil, drift-bağışık",
  Tip: "kullanıcı-tanımlı tip: `Tip Ad( aile:, içerir:, renk: ){ ne: }`",
  Kural: "kullanıcı-tanımlı kural: fonksiyon-benzeri · alanları: otorite · ebedi · katman · kapsam",
  ve: "mantıksal VE: iki koşul da doğruysa doğru — `girişli ve yönetici`",
  veya: "mantıksal VEYA: en az biri doğruysa doğru",
  değil: "mantıksal DEĞİL (tekli): `değil kilitli` — koşulu tersine çevirir",
};
const IPUCU_ANAHTAR_EN: Readonly<Record<string, string>> = {
  çağır: "CODE-based import: `çağır KOD`; it uses identity rather than a drift-prone path",
  Tip: "user-defined type: `Tip Ad( aile:, içerir:, renk: ){ ne: }`",
  Kural: "user-defined, function-like rule with the `otorite`, `ebedi`, `katman` and `kapsam` fields",
  ve: "logical AND: true when both conditions are true — `girişli ve yönetici`",
  veya: "logical OR: true when at least one condition is true",
  değil: "logical NOT (unary): `değil kilitli`; reverses the condition",
};
export function ipucuAnahtarMetni(ad: string): string | undefined {
  return (yuzeyDili === "en" ? IPUCU_ANAHTAR_EN : IPUCU_ANAHTAR_TR)[ad];
}

const IPUCU_ISLEC_TR: Readonly<Record<string, string>> = {
  "==": "eşitlik — tek `=` geçersizdir, ayrıştırıcı uyarır", "!=": "eşitsizlik",
  "<=": "küçük-eşit", ">=": "büyük-eşit — `görünür: yaş >= 18`", "<": "küçüktür", ">": "büyüktür",
  "+": "toplama", "-": "çıkarma — **boşluk ister**: `puan - 10`; boşluksuz tire KOD birleşimidir (`BLK-KIMLIK`)",
  "*": "çarpma", "/": "bölme", "%": "kalan",
};
const IPUCU_ISLEC_EN: Readonly<Record<string, string>> = {
  "==": "equality — a single `=` is invalid and the parser reports it", "!=": "inequality",
  "<=": "less than or equal", ">=": "greater than or equal — `görünür: yaş >= 18`", "<": "less than", ">": "greater than",
  "+": "addition", "-": "subtraction — **requires spaces**: `puan - 10`; an unspaced hyphen joins a CODE (`BLK-KIMLIK`)",
  "*": "multiplication", "/": "division", "%": "remainder",
};
export function ipucuIslecMetni(ad: string): string | undefined {
  return (yuzeyDili === "en" ? IPUCU_ISLEC_EN : IPUCU_ISLEC_TR)[ad];
}

const IPUCU_BOLUM_TR: Readonly<Record<string, string>> = {
  "ne-zaman": "Bu referansın **ne zaman** devreye gireceği — ajanın koni tetikleyicisi. Yanlış bağlamda yüklenmesin diye sınırı da yazılır (\"DEĞİL: ...\").",
  desenler: "Kaynağın damıtılmış **desenleri** — bilginin gövdesi. Markdown serbest; şekiller `<şekil>` ile iç içe girebilir.",
  "anti-desenler": "**Kaçınılacak hatalar** (❌ maddeler) — ajan çıktısını bunlara karşı yoklar; insan hızla tarar.",
  neden: "Bu bilginin **varlık gerekçesi** — neden önemli, neye temel oluyor.",
  şekil: "**Şekil/şema taşıyıcı**: `ad=` başlık · `kaynak=` sayfa/atıf. İçerik karaktere karakter korunur; önizlemede çerçevelenir.",
};
const IPUCU_BOLUM_EN: Readonly<Record<string, string>> = {
  "ne-zaman": "**When** this reference becomes relevant — the agent's cone trigger. Include a boundary (`DEĞİL: ...`) so it is not loaded in the wrong context.",
  desenler: "The source's distilled **patterns** — the body of the knowledge. Markdown is free-form and figures may be nested with `<şekil>`.",
  "anti-desenler": "**Patterns to avoid** (❌ items) — agents check their output against them and people can scan them quickly.",
  neden: "The knowledge's **reason for existing** — why it matters and what it supports.",
  şekil: "**Figure/diagram carrier**: `ad=` title · `kaynak=` page/citation. Content is preserved character for character and framed in Preview.",
};
export function ipucuBolumMetni(ad: string): string | undefined {
  return (yuzeyDili === "en" ? IPUCU_BOLUM_EN : IPUCU_BOLUM_TR)[ad];
}
export function ipucuBolumAdlari(): string[] { return Object.keys(IPUCU_BOLUM_TR); }

export function emojiIpucuSatiri(emoji: string): string {
  return yuzeyMetni(
    `\n\n🌍 Emoji eşdeğeri: \`${emoji}\` — iki yazım aynı grafı üretir`,
    `\n\n🌍 Emoji equivalent: \`${emoji}\` — both spellings produce the same graph`,
  );
}

export const IPUCU_BELGE_METINLERI = {
  get acilis(): string { return yuzeyMetni(
    ipucuIsareti("belge") + "**`-->|`** — belge bloğu açılışı *(söz dizimi kuralı)*\n\nBuradan `|<--` kapanışına dek her şey **belge metnidir**: markdown, bölüm etiketleri ve ASCII şekiller ham akar — kod olarak yorumlanmaz. Blok, altındaki widget'ın belgesi olur.\n\n**Resmî belge iskeleti** (başlık formatları):\n```\n# Başlık            ← belgenin adı (okuma modunda büyük başlık)\n> Kaynak: ...       ← alıntı satırı (kitap/sayfa atfı)\n‹ne-zaman›          ← bu bilgi ne zaman devreye girer + \"DEĞİL:\" sınırı\n‹desenler›          ← bilginin gövdesi (## alt başlıklar serbest)\n  ‹şekil ad=\"...\" kaynak=\"...\"›  ← şekil/şema (aynen korunur)\n‹anti-desenler›     ← kaçınılacak hatalar (❌ liste)\n‹neden›             ← bu bilginin varlık gerekçesi\n```\n\n**Kime ne fayda sağlar:** " + ipucuIsareti("kisi") + "insan dosyayı okuma modunda kitap gibi okur · " + ipucuIsareti("ajan") + "AI ajanı bölümleri tanıyıp doğru bağlamda yüklenir · " + ipucuIsareti("beceri") + "makine belgeyi koddan ayırır, asla karıştırmaz.\n\n" + ipucuIsareti("uyari", "uyari") + "Akış oku `-->` ile karıştırma: ok'a **bitişik** `|` bloğu açar; `--> KOD` ise besleme kenarıdır.",
    ipucuIsareti("belge") + "**`-->|`** — document-block opening *(syntax rule)*\n\nEverything up to `|<--` is **document text**: Markdown, section tags and ASCII figures pass through unchanged and are not interpreted as code. The block documents the widget below it.\n\n**Official document skeleton** (heading forms):\n```\n# Title             ← document title (large in reading mode)\n> Source: ...       ← quotation/citation line\n‹ne-zaman›          ← when this knowledge applies + its `DEĞİL:` boundary\n‹desenler›          ← the body (## subheadings are free-form)\n  ‹şekil ad=\"...\" kaynak=\"...\"›  ← figure/diagram, preserved exactly\n‹anti-desenler›     ← mistakes to avoid (❌ list)\n‹neden›             ← why this knowledge exists\n```\n\n**Who benefits:** " + ipucuIsareti("kisi") + "people read the file like a book · " + ipucuIsareti("ajan") + "agents load the right sections in context · " + ipucuIsareti("beceri") + "the machine never confuses documentation with code.\n\n" + ipucuIsareti("uyari", "uyari") + "Do not confuse it with the flow arrow: a `|` immediately after `-->` opens a block, while `--> KOD` is a feeds edge.",
  ); },
  get kapanis(): string { return yuzeyMetni(
    ipucuIsareti("belge") + "**`|<--`** — belge bloğu kapanışı *(söz dizimi kuralı)*\n\nBelge burada biter, koda dönülür.\n\n**Neden tek `|` değil?** Belgelerdeki şekiller `|` işaretiyle doludur; tek `|` kapanış olsaydı blok ilk şekilde yanlışlıkla kapanırdı. **Ayna dizisi** `|<--` şekillerde geçmez.\n\n**Faydası:** şekil ve şemalar karakteri karakterine korunur — insan da makine de aynı çizimi görür.",
    ipucuIsareti("belge") + "**`|<--`** — document-block closing *(syntax rule)*\n\nThe document ends here and code resumes.\n\n**Why not one `|`?** Figures often contain vertical bars; a single-bar delimiter would close at the first figure. The mirrored `|<--` sequence does not occur in figures.\n\n**Benefit:** figures and diagrams are preserved character for character, so people and machines see the same drawing.",
  ); },
} as const;

export function bolumEtiketiIpucu(ad: string, aciklama?: string): string {
  if (aciklama) return yuzeyMetni(
    `${ipucuIsareti("etiket")}**\`‹${ad}›\`** — belge bölüm etiketi *(söz dizimi kuralı)*\n\n${aciklama}\n\n**Faydası:** ${ipucuIsareti("kisi")}insan bölümü başlığından tarar · ${ipucuIsareti("ajan")}AI ajanı bilgiyi doğru yerde kullanır.`,
    `${ipucuIsareti("etiket")}**\`‹${ad}›\`** — document section tag *(syntax rule)*\n\n${aciklama}\n\n**Benefit:** ${ipucuIsareti("kisi")}people scan by section heading · ${ipucuIsareti("ajan")}agents use the knowledge in the right place.`,
  );
  const kume = ipucuBolumAdlari().map((t) => `\`‹${t}›\``).join(" · ");
  return yuzeyMetni(
    `${ipucuIsareti("etiket")}**\`‹${ad}›\`** — serbest bölüm etiketi *(söz dizimi kuralı)*\n\nBelgeyi bölümlere ayırır; adı size kalmış. İnsan ile AI için ortak okuma yapısı kurar.\n\nÖnerilen çekirdek küme: ${kume}.`,
    `${ipucuIsareti("etiket")}**\`‹${ad}›\`** — free-form section tag *(syntax rule)*\n\nIt divides the document into sections; you choose the name. It creates a shared reading structure for people and agents.\n\nSuggested core set: ${kume}.`,
  );
}

export function emojiYazimiIpucu(emoji: string, ad: string, bolum: string, aciklama?: string): string {
  return yuzeyMetni(
    `🌍 **${emoji}** — **${ad}** yazımının emoji eşdeğeri (${bolum} · emoji kanonu)` +
      (aciklama ? `\n\n${aciklama}` : "") +
      "\n\nİki yüz aynı grafı üretir: emoji yazımı ile Türkçe yazım eşdeğerdir, karışık yazım serbesttir; Türkçe yazım birinci sınıf kalır.",
    `🌍 **${emoji}** — emoji equivalent of **${ad}** (${bolum} · emoji canon)` +
      (aciklama ? `\n\n${aciklama}` : "") +
      "\n\nBoth faces produce the same graph. Emoji and Turkish source spelling are equivalent and may be mixed; Turkish spelling remains first-class.",
  );
}

export function emojiBolumAdi(bolum: "kademe" | "parametre" | "durum"): string {
  return ({
    kademe: yuzeyMetni("kademe", "tier"),
    parametre: yuzeyMetni("parametre", "parameter"),
    durum: yuzeyMetni("durum değeri", "durum value"),
  })[bolum];
}

export function varsayilanlarIpucu(vars: Readonly<Record<string, unknown>>): string {
  const satirlar = Object.entries(vars).map(([a, d]) => `- \`${a}: ${String(d)}\``).join("\n");
  return yuzeyMetni(
    `\n\n**${ipucuIsareti("varsayilan")}Varsayılanlar** (yazılmadığında)\n${satirlar}`,
    `\n\n**${ipucuIsareti("varsayilan")}Defaults** (when omitted)\n${satirlar}`,
  );
}

export function kenarIpucu(ad: string, yon: string, ne: string, emojiEk: string): string {
  return yuzeyMetni(
    `${ipucuIsareti("kenar")}**${ad}** — kenar (${yon})\n\n${ne}${emojiEk}`,
    `${ipucuIsareti("kenar")}**${ad}** — edge (${yon})\n\n${ne}${emojiEk}`,
  );
}

export function anahtarIpucu(ad: string, aciklama: string, emojiEk: string): string {
  return `${ipucuIsareti("anahtar")}**${ad}**\n\n${aciklama}${emojiEk}`;
}
export function parametreIpucu(ad: string, aciklama: string, emojiEk: string): string {
  return yuzeyMetni(
    `${ipucuIsareti("beceri")}**${ad}** — parametre\n\n${aciklama}${emojiEk}`,
    `${ipucuIsareti("beceri")}**${ad}** — parameter\n\n${aciklama}${emojiEk}`,
  );
}
export function yetkiIpucu(aciklama: string, kademeler: string): string {
  return yuzeyMetni(
    `${ipucuIsareti("beceri")}**yetki** — parametre\n\n${aciklama}\n\n**RBAC kademeleri (kanon · yetkiSozlugu):**\n${kademeler}`,
    `${ipucuIsareti("beceri")}**yetki** — parameter\n\n${aciklama}\n\n**RBAC tiers (canon · yetkiSozlugu):**\n${kademeler}`,
  );
}

export const IPUCU_SOZCE_METINLERI = {
  get akisOku(): string { return yuzeyMetni(
    ipucuIsareti("baglanti-ileri") + "**`-->`** — akış oku *(söz dizimi kuralı)*\n\n`--> KOD` yazmak \"bu düğüm hedefi **besler**\" demektir (`besler: KOD`un kısa yolu) — verinin/etkinin hangi yöne aktığını gösterir. Birden çok ok, birden çok beslemedir.\n\n**Kime ne fayda sağlar:** " + ipucuIsareti("kisi") + "insan akış yönünü görür · " + ipucuIsareti("ajan") + "AI ajanı bağlam ağını bu oklardan örer · " + ipucuIsareti("beceri") + "makine hedef yoksa `kırık-referans` ile uyarır.",
    ipucuIsareti("baglanti-ileri") + "**`-->`** — flow arrow *(syntax rule)*\n\n`--> KOD` means this node **feeds** the target (short for `besler: KOD`) and shows the direction of data or effect. Multiple arrows declare multiple feeds.\n\n**Who benefits:** " + ipucuIsareti("kisi") + "people see flow direction · " + ipucuIsareti("ajan") + "agents build the context graph from these arrows · " + ipucuIsareti("beceri") + "the machine reports `kırık-referans` when the target is missing.",
  ); },
  i18n: (anahtar: string): string => yuzeyMetni(
    `${ipucuIsareti("dil")}**\`${anahtar}\`** — i18n sözlük anahtarı\n\nMetin buraya YAZILMAZ; anahtar, \`dil:\` ile ilan edilen sözlükten çözülür. Kanonik içerik Türkçe önceliklidir ve çeviri deterministiktir.`,
    `${ipucuIsareti("dil")}**\`${anahtar}\`** — i18n dictionary key\n\nText is not written here. The key resolves through the dictionary declared with \`dil:\`. Canonical content remains Turkish-first and translation is deterministic.`,
  ),
  islec: (im: string, aciklama: string): string => yuzeyMetni(
    `${ipucuIsareti("islec")}**\`${im}\`** — ifade işleci\n\n${aciklama}`,
    `${ipucuIsareti("islec")}**\`${im}\`** — expression operator\n\n${aciklama}`,
  ),
} as const;

export function tipIpucuMetni(
  ad: string, aile: string, ne: string,
  r: { tanim: string; yeri?: string; gorev?: string; ajan?: string; insan?: string } | undefined,
  simge?: string, dil: CiktiDili = "tr",
): string {
  // Tipin kanon emojisi (simgeSec) verildiyse o basılır; yoksa işaret aileden
  // gelir. Kanon emojisinin bu konumdaki akıbeti Founder sorusudur (VIT-KIMLIK-A07).
  const bas = simge ? `${simge} ` : ipucuIsareti("tip");
  if (!r) return `${bas}**${ad}** — _${aileAdi(aile)}_ ${dil === "en" ? "family" : "ailesi"}\n\n${ne}`;
  // Zengin rehber bugün yalnız Türkçe yüzde verilir; başlıkları yine de iki
  // hanelidir ki bir gün İngilizce rehber bağlandığında balon dili karıştırmasın.
  let md = `${bas}**${ad}** — _${aile}_ ${yuzeyMetni("ailesi", "family")}\n\n${r.tanim}`;
  if (r.yeri) md += `\n\n**${ipucuIsareti("agac")}${yuzeyMetni("Ağaçtaki yeri", "Place in the tree")}**\n${r.yeri}`;
  if (r.gorev) md += `\n\n**${ipucuIsareti("gorev")}${yuzeyMetni("Görevi", "Its task")}**\n${r.gorev}`;
  if (r.ajan) md += `\n\n**${ipucuIsareti("ajan")}${yuzeyMetni("Ajana faydası", "Benefit to agents")}**\n${r.ajan}`;
  if (r.insan) md += `\n\n**${ipucuIsareti("kisi")}${yuzeyMetni("İnsana faydası", "Benefit to people")}**\n${r.insan}`;
  return md;
}

export function kararMetniIpucuEki(ozet: string | undefined, hukum: string | undefined): string {
  return (ozet ? yuzeyMetni(`\n\n${ipucuIsareti("fikir")}**Özet:** ${ozet}`, `\n\n${ipucuIsareti("fikir")}**Summary (\`özet\`):** ${ozet}`) : "") +
    (hukum ? yuzeyMetni(`\n\n${ipucuIsareti("anayasa")}**Karar metni:** ${hukum}`, `\n\n${ipucuIsareti("anayasa")}**Ruling (\`karar\`):** ${hukum}`) : "");
}

export const ONIZLEME_METINLERI = {
  get htmlDili(): string { return yuzeyDili === "tr" ? "tr" : "en"; },
  get agacBasligi(): string { return yuzeyMetni("Yapı Ağacı", "Structure Tree"); },
  get sozDizimBasligi(): string { return yuzeyMetni("Söz dizimi hatası", "Syntax error"); },
  get duzelinceYenilenir(): string {
    return yuzeyMetni(
      "Okuma modu, dosya düzelince kendini yeniler.",
      "Reading mode refreshes itself after the file is corrected.",
    );
  },
  get beklenmeyenHata(): string { return yuzeyMetni("Beklenmeyen hata.", "Unexpected error."); },
  /** Dosya başındaki teknik bandın katlanmış künyesinin etiketi (EKL-F6-A05). */
  get kunyeEtiketi(): string { return yuzeyMetni("Künye", "Colophon"); },
  /** Künyenin kaynakta kapladığı satır aralığı — katlıyken de yeri okunur. */
  kunyeYeri(ilk: number, son: number): string {
    return yuzeyMetni(`satır ${ilk}–${son}`, `lines ${ilk}–${son}`);
  },
  /** Yapı ağacı satırının ipucu: hangi tip, kaynakta hangi satır. */
  agacSatirIpucu(tip: string, satir: number): string {
    return yuzeyMetni(`${tip} · kaynakta satır ${satir}`, `${tip} · source line ${satir}`);
  },
  /** Belgede zaten basılmış metnin yerine konan atfın ipucu. */
  get yinelenenMetinIpucu(): string {
    return yuzeyMetni(
      "Bu metin hemen yukarıdaki belgede basıldı; ikinci kez yazılmadı.",
      "This text was printed in the document just above; it is not repeated here.",
    );
  },
  /** Belgede basılmış BAŞLIĞIN yerine konan atfın kısa etiketi. */
  get yinelenenBaslikEtiketi(): string { return yuzeyMetni("başlık", "title"); },
  /** Madde metnindeki bir atfın ipucu — tıklanınca tanımına gidilir. */
  atifIpucu(kod: string): string {
    return yuzeyMetni(`${kod} tanımına git`, `Go to the definition of ${kod}`);
  },
} as const;

export function blokluAdimIpucu(adet: number): string {
  return yuzeyMetni(`altında ${adet} bloklu adım`, `${adet} bloklu Adım node${adet === 1 ? "" : "s"} below`);
}

export function bildirimRozetMetni(tur: "bilgi" | "uyarı" | "hata"): string {
  return {
    bilgi: yuzeyMetni(
      "Bu kayıt bilgi düzeyindedir: motor yalnız haber veriyor, sizden bir düzeltme beklemiyor.",
      "This record has information severity: the engine is only informing you and expects no correction.",
    ),
    "uyarı": yuzeyMetni(
      "Bu kayıt uyarı düzeyindedir; düzeyi motorun kanonik tanı nesnesinden gelir.",
      "This record has warning severity, read from the engine's canonical diagnostic object.",
    ),
    hata: yuzeyMetni(
      "Bu kayıt hata düzeyindedir; düzeyi motorun kanonik tanı nesnesinden gelir.",
      "This record has error severity, read from the engine's canonical diagnostic object.",
    ),
  }[tur];
}

// ═══════════════════════════════════════════════════════════════════════════
// 📦 GÖVDENİN METİN DEMETİ — panel ile nöbet AYNI demeti okur
//
//   Saf gövde (onay-govde.ts) kullanıcıya görünen hiçbir cümleyi kendisi
//   üretmez; hepsini bu demetten alır. Demet burada, katalogda yaşar ve hem
//   üretim (onay-paneli.ts) hem nöbet aynı nesneyi kullanır. İkinci bir demet
//   yazılsaydı nöbet, kullanıcının GÖRMEDİĞİ metinleri ölçer ve hiçbir şey
//   kanıtlamamış olurdu — bu depoda daha önce yakalanmış sahte nöbet deseni.
// ═══════════════════════════════════════════════════════════════════════════

export const ONAY_GOVDE_METINLERI: GovdeMetinleri = {
  get htmlDili(): string { return yuzeyDili === "tr" ? "tr" : "en"; },
  get ariaOnaylar(): string { return yuzeyMetni("Onaylar", "Approvals"); },
  get notBasligi(): string { return notBasligi(); },
  get notYerTutucu(): string { return notYerTutucu(); },
  get gerekceZorunlu(): string { return gerekceZorunlu(); },
  get gerekceArtik(): string { return gerekceArtik(); },
  dosyaAdedi: onayDosyaAciklamasi,
  kapiEtiketi: onayKapiEtiketi,
  kapiAciklamasi: onayKapiAciklamasi,
  kapiIpucu: onayKapiIpucu,
  dosyaIpucu: onayDosyaIpucu,
  kararIpucu: onayKararIpucu,
  kararEtiketi: (rol: string): string => ({
    onay: yuzeyMetni("Onayla", "Approve"),
    şerh: yuzeyMetni("Şerhle onayla", "Approve with note"),
    ret: yuzeyMetni("Reddet", "Reject"),
  })[rol] ?? rol,
  get kopyaEtiketi(): string { return onayKopyaEtiketi(); },
  kopyaIpucu: onayKopyaIpucu,
};

// ═══════════════════════════════════════════════════════════════════════════
// 🧩 BÖLÜM SIRASI (VIT-K78-A10) — kabın en üstündeki yatay sıra
//
//   Founder 2026-10-21: şeritte üç simge sekme durur; adları ve kısa tarifleri
//   yalnız tooltip ile ekran okuyucuda görünür (KOD-INGILIZCE-YUZ: arayüz İngilizce pencerede
//   İngilizce konuşur). Ray = plan, Tren = yapay zekâ ajanları, Makinist = insan;
//   İngilizce karşılıkları Rail, Train, Driver. "Driver" seçildi çünkü Train'in
//   yanında iş gören kişiyi en kısa söyleyen sözcüktür; "Engineer" yazılım
//   mühendisiyle karışır ve İngilizce "Sarmal ile çalışan mühendis" anlamına
//   kayardı. Kardeş bölümlerinin adını ve ipucunu kaydı yapan eklenti verir;
//   açık eklenti onları çevirmez.
// ═══════════════════════════════════════════════════════════════════════════

export const BOLUM_SIRASI_METINLERI = {
  get digerYerTutucu(): string { return yuzeyMetni("Bir bölüm seçin", "Pick a section"); },
  kayitReddi(sebep: string, kimlik: string): string {
    const neden: Record<string, [string, string]> = {
      "kimlik-bicimi": [
        "kimlik küçük harfle başlamalı ve yalnız küçük harf, rakam ve tire taşımalıdır",
        "the id must start with a lowercase letter and contain only lowercase letters, digits and hyphens",
      ],
      "kimlik-ayrilmis": ["bu kimlik açık eklentinin kendi bölümüne ayrılmıştır", "this id is reserved for the open extension's own section"],
      "kimlik-yinelenen": ["bu kimlikle kayıtlı bir bölüm zaten var", "a section with this id is already registered"],
      "ad-bos": ["bölümün adı boş olamaz", "the section title cannot be empty"],
      "ad-ayrilmis": [
        "Sarmal, Ray, Tren ve Makinist adları (ve Rail, Train, Driver karşılıkları) açık eklentiye ayrılmıştır",
        "the titles Sarmal, Ray, Train and Driver (and their Turkish forms Tren, Makinist) are reserved for the open extension",
      ],
      "sahip-yok": [
        "kaydı yapan eklenti okunamadı; bolumKaydet'i kendi kodunuzdan doğrudan çağırın, ör. .then((y) => y.bolumKaydet({ … })), .then(yuva.bolumKaydet) gibi bir aktarımla değil",
        "the registering extension could not be identified; call bolumKaydet directly from your own code, e.g. .then((y) => y.bolumKaydet({ … })), not through a reference such as .then(yuva.bolumKaydet)",
      ],
      "simge-kok": ["simge kaydeden eklentinin kendi klasöründe var olan bir dosya olmalıdır ve yolu .. taşıyamaz", "the icon must be an existing file inside the registering extension's own folder and its path cannot contain .."],
      "yuva-yok": ["bütün bölüm yuvaları dolu", "all section slots are taken"],
      "simge-yok": ["bölümün simgesi bir dosya adresi olmalıdır", "the section icon must be a file URI"],
      "saglayici-yok": ["bölümün bir webview sağlayıcısı olmalıdır", "the section must provide a webview view provider"],
    };
    const [tr, en] = neden[sebep] ?? [sebep, sebep];
    return yuzeyMetni(`Bölüm kaydedilemedi (${kimlik}): ${tr}.`, `Section could not be registered (${kimlik}): ${en}.`);
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 🧑‍✈️ MAKINIST AĞACI (Founder 2026-10-21) — dört üst düğümün adı ve boş cümlesi
// ═══════════════════════════════════════════════════════════════════════════

export const MAKINIST_METINLERI = {
  get onaylar(): string { return yuzeyMetni("Onaylar", "Approvals"); },
  get hatirlaticilar(): string { return yuzeyMetni("Hatırlatıcılar", "Reminders"); },
  get gozlemler(): string { return yuzeyMetni("Gözlemler", "Observations"); },
  get fikirler(): string { return yuzeyMetni("Fikirler", "Ideas"); },
  /** YUZ-3.5 · UYM-DRM-A02: her projenin durum kaydına götüren üst düğüm. */
  get durumlar(): string { return yuzeyMetni("Durumlar", "Status records"); },
  rozetIpucu: (n: number): string => yuzeyMetni(`Sizi bekleyen ${n} kayıt: onay kapıları ve hatırlatıcılar`, `${n} items waiting for you: approval gates and reminders`),
  /** PNL-A08: Adımı beklemede olan kapıların grubu; bugün karar istemez ve hiçbir sayaca girmez. */
  get ileride(): string { return yuzeyMetni("İleride onay isteyecek", "Will ask for approval later"); },
  get ilerideIpucu(): string {
    return yuzeyMetni(
      "Adımı henüz beklemede olan onay kapıları. Bugün bir karar istemezler ve hiçbir sayaca girmezler; Adım geliştirmeye geçince Onaylar grubuna taşınırlar.",
      "Approval gates whose Adım is still waiting. They ask for no decision today and enter no counter; they move to Approvals when the Adım enters development.");
  },
  /**
   * Dış Sarmal rozetinin ipucu (PNL-A08 · Founder 2026-10-28): rozet bir alarmdır ve yalnız acil işi
   * sayar; üç parça ayrı ayrı yazılır, kapsam adıyla anılır ve çatıda proje proje dökülür.
   */
  acilRozetIpucu: (kapsam: SayiKapsami | undefined, a: AcilSayilar, paylar: readonly ProjePayi[]): string => {
    const n = acilToplami(a);
    const bas = kapsam ? KAPSAM_METINLERI.kapsamAdi(kapsam) : "Sarmal";
    return [
      yuzeyMetni(`${bas}: ${n} acil iş`, `${bas}: ${n} urgent ${n === 1 ? "item" : "items"}`),
      yuzeyMetni(
        `${a.onay} onay bekleyen kapı · ${a.dur} Dur sinyali · ${a.atesmis} ateşlemiş hatırlatıcı`,
        `${a.onay} gates awaiting approval · ${a.dur} Stop signals · ${a.atesmis} fired reminders`),
      ...(dokulur(kapsam) ? KAPSAM_METINLERI.dokum(paylar) : []),
    ].join("\n");
  },
  /** Kapı satırının ikinci sütunu: Adımın amacı yerine dosya adı gösterilir. */
  get kapiIpucu(): string { return yuzeyMetni("Kapıyı kaynağında aç ve kararı kartta ver", "Open the gate in its source and decide on the card"); },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 🚆 TREN GÖRÜNÜMÜ — yapay zekâ ajanlarının bölümü (Founder 2026-10-21)
// ═══════════════════════════════════════════════════════════════════════════

export const TREN_METINLERI = {
  get bosDurum(): string {
    return yuzeyMetni(
      "Bu projede ilan edilmiş ajan ya da geliştirmede Adım yok.",
      "No declared agents or Adım nodes in development in this project.",
    );
  },
  get ajanlarBasligi(): string { return yuzeyMetni("Ajanlar", "Agents"); },
  get adimlarBasligi(): string { return yuzeyMetni("Geliştirmedeki Adımlar", "Adım nodes in development"); },
  get muhurBasligi(): string { return yuzeyMetni("Son Koşum mührü", "Latest run seal"); },
  get aciklama(): string { return yuzeyMetni("ajanlar ve sürmekte olan işler", "agents and work in progress"); },
  muhurAciklamasi(muhur: string, karar: string): string {
    return [muhur, karar].filter(Boolean).join(" · ");
  },
  muhurIpucu(kod: string, adim: string, tarih: string, ne: string): string {
    return [
      yuzeyMetni(`Koşum ${kod || "-"} · Adım ${adim}`, `Run ${kod || "-"} · Adım ${adim}`),
      tarih,
      ne,
    ].filter(Boolean).join("\n\n");
  },
  // ── Geliştirmedeki işin zinciri (PNL-A12): Adım → ajan → zemin → departman ──
  /** Adıma Görev ile atanmış ajan yok. */
  get atanmamis(): string { return yuzeyMetni("atanmamış", "unassigned"); },
  /** Adımı kapsayan Katman yok (esnek rejim ya da Katmansız Adım). */
  get katmansiz(): string { return yuzeyMetni("Katmansız", "no Katman"); },
  /** Katman var, fakat takım ya da teknoloji beyanı yok. */
  get zeminsiz(): string { return yuzeyMetni("zemin beyanı yok", "no ground declared"); },
  /** Adımı kapsayan AltKatman yok. */
  get altKatmansiz(): string { return yuzeyMetni("AltKatmansız", "no AltKatman"); },
  /** AltKatman var, fakat departman beyanı yok. */
  get departmansiz(): string { return yuzeyMetni("departman beyanı yok", "no department declared"); },
  /** Zincir parçasının satırdaki adı. */
  parcaAdi(p: "ajan" | "takım" | "teknoloji" | "zemin" | "departman"): string {
    switch (p) {
      case "ajan": return yuzeyMetni("ajan", "agent");
      case "takım": return yuzeyMetni("takım", "team");
      case "teknoloji": return yuzeyMetni("teknoloji", "technology");
      case "zemin": return yuzeyMetni("zemin", "ground");
      default: return yuzeyMetni("departman", "department");
    }
  },
  /** Adım satırının açıklaması: dört parçanın üçü (Adımın kendisi satırın adıdır). */
  zincirAciklamasi(ajan: string, zemin: string, departman: string): string {
    return `→ ${ajan} → ${zemin} → ${departman}`;
  },
  // ── Ajan şeması ve profil kartı (PNL-A11) ──
  get profilBasligi(): string { return yuzeyMetni("Profil", "Profile"); },
  get profilIpucu(): string { return yuzeyMetni("Profil kartı için şemada bir ajana tıkla.", "Click an agent in the chart to see its profile card."); },
  get ajanYok(): string { return yuzeyMetni("Bu projede ilan edilmiş ajan yok.", "No agents are declared in this project."); },
  get liderYok(): string { return yuzeyMetni("Lider ajan · tanımlı değil", "Lead agent · not defined"); },
  /** Lider ajan ve denetim gözlerinin tek işareti (OZK-16): insanlar, koltukları ve onayları Makinist sekmesindedir (OZK-15). */
  get makinisteBagli(): string { return yuzeyMetni("Makinist'e bağlı", "Linked to Driver"); },
  get makinisteBagliIpucu(): string {
    return yuzeyMetni("İnsanlar, koltukları ve onayları Makinist sekmesindedir.", "People, their seats and approvals live in the Driver tab.");
  },
  get yoneticisiYok(): string { return yuzeyMetni("yöneticisi yok", "no manager"); },
  /** Sayacın kapsamı (KOD-SNM-TREN-SEMA): tepe koltuğu dışarıdadır, kalanlar yönetir kenarı olmayan kayıtlı ajanlardır. */
  get yoneticisizIpucu(): string {
    return yuzeyMetni(
      "Tepe koltuğu bu sayıda değildir; yöneticisi Makinist'teki insandır. Sayı, tepe koltuğu dışında yönetir kenarıyla bir kayıtlı ajana bağlanmayan ajanları sayar. Denetim gözleri bu sayıda durur, çünkü bağları bir ajana değil insana gider.",
      "The lead seat is not in this count, because its manager is the person in the Driver tab. The count is every other registered agent that no registered agent links. Audit eyes stay in the count, because their link goes to the person rather than to an agent.",
    );
  },
  get yoneticisi(): string { return yuzeyMetni("yöneticisi", "manager"); },
  get rafsiz(): string { return yuzeyMetni("Rafı ilan edilmemiş", "No declared shelf"); },
  get ilanEdilmemis(): string { return yuzeyMetni("ilan edilmemiş", "not declared"); },
  get tanimaGit(): string { return yuzeyMetni("Tanımına git", "Go to definition"); },
  get ekibiDaralt(): string { return yuzeyMetni("▴ daralt", "▴ collapse"); },
  ekibiGoster(n: number): string { return yuzeyMetni(`▾ ${n} ajanı göster`, `▾ show ${n} ${n === 1 ? "agent" : "agents"}`); },
  ekipSayisi(n: number): string { return yuzeyMetni(`yönettiği ${n} ajan`, `manages ${n} ${n === 1 ? "agent" : "agents"}`); },
  ajanSayisi(n: number): string { return yuzeyMetni(`${n} ajan`, `${n} ${n === 1 ? "agent" : "agents"}`); },
  semaSayaci(toplam: number, yonetici: number, uzman: number): string {
    return yuzeyMetni(`${toplam} ajan · ${yonetici} yönetici · ${uzman} uzman`, `${toplam} agents · ${yonetici} managers · ${uzman} specialists`);
  },
  /** Etmen türünün (apex · yönetici · uzman) lejant adı. */
  turAdi(t: "apex" | "yönetici" | "uzman"): string {
    return t === "apex" ? "apex" : t === "yönetici" ? yuzeyMetni("yönetici", "manager") : yuzeyMetni("uzman", "specialist");
  },
  /** Kartın alan satırının adı. */
  alanAdi(a: "uzmanlık" | "yetki" | "bellek" | "ne" | "sınır" | "uygular" | "yönetir"): string {
    switch (a) {
      case "uzmanlık": return yuzeyMetni("Uzmanlık", "Expertise");
      case "yetki": return yuzeyMetni("Yetki", "Authority");
      case "bellek": return yuzeyMetni("Bellek", "Memory");
      case "ne": return yuzeyMetni("Ne", "Purpose");
      case "sınır": return yuzeyMetni("Sınır", "Boundary");
      case "uygular": return yuzeyMetni("Uygular", "Applies");
      default: return yuzeyMetni("Yönetir", "Manages");
    }
  },
  // ── Canlı yuvası (PNL-A13): kapalı kardeş eklentinin Tren sekmesindeki görünümü ──
  get gorunumSeridi(): string { return yuzeyMetni("Tren görünümü", "Train view"); },
  get planGorunumu(): string { return yuzeyMetni("Plan", "Plan"); },
  get canliGorunumu(): string { return yuzeyMetni("Canlı", "Live"); },
  canliIpucu(sahip: string): string { return yuzeyMetni(`Canlı görünüm · ${sahip}`, `Live view · ${sahip}`); },
  /** Kardeşin Canlı kaydının reddi (Error iletisi). */
  canliReddi(sebep: "dolu" | "sahip-yok" | "govde-tur" | "govde-buyuk"): string {
    switch (sebep) {
      case "dolu": return yuzeyMetni("Tren Canlı yuvası dolu: başka bir eklenti kayıtlı.", "Train live slot is taken: another extension is registered.");
      case "sahip-yok": return yuzeyMetni("Kaydı yapan eklenti çağrı yığınından okunamadı; kayıt kardeşin kendi kodundan doğrudan yapılmalıdır.",
        "The registering extension could not be read from the call stack; register directly from the sibling's own code.");
      case "govde-tur": return yuzeyMetni("Canlı gövde düz HTML metni olmalıdır.", "The live body must be a plain HTML string.");
      default: return yuzeyMetni("Canlı gövde boy sınırını aşıyor.", "The live body exceeds the size limit.");
    }
  },
  /** Yetki rozetinin ipucu: kanonda anlamı yazılı kademeler anlamıyla, öbürleri yalnız adıyla (PNL-A11). */
  yetkiIpucu(y: string): string {
    if (!y) return yuzeyMetni("yetki ilan edilmemiş", "authority not declared");
    if (y === "L5") return yuzeyMetni("yetki L5 · yalnız denetim ailesi; bellek izole olmak zorundadır", "authority L5 · audit family only; memory must be isolated");
    if (y === "L6") return yuzeyMetni("yetki L6 · kalıcı atanamaz", "authority L6 · cannot be assigned permanently");
    return yuzeyMetni(`yetki ${y}`, `authority ${y}`);
  },
  get izoleIpucu(): string { return yuzeyMetni("bellek izole (yalıtılmış)", "memory isolated"); },
  sinirIpucu(s: string): string { return yuzeyMetni(`sınır: ${s}`, `boundary: ${s}`); },
  get yolEtiketi(): string { return yuzeyMetni("Yol", "Path"); },
  /** Alt düğüm tipinin adı: tip adları Sarmal dilinin sözcükleridir ve iki dilde aynı yazılır. */
  altTipAdi(t: string): string { return t; },
  /** Adım satırının ipucu: dört parça ve kapsayan Katman ile AltKatman adları. */
  zincirIpucu(adim: string, ajan: string, zemin: string, departman: string, katman: string, altKatman: string): string {
    return [
      `Adım: ${adim}`,
      `${yuzeyMetni("Ajan", "Agent")}: ${ajan}`,
      `${yuzeyMetni("Zemin", "Ground")}: ${zemin}${katman ? ` (Katman ${katman})` : ""}`,
      `${yuzeyMetni("Departman", "Department")}: ${departman}${altKatman ? ` (AltKatman ${altKatman})` : ""}`,
    ].join("\n");
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// 🧭 SARMAL PANELİ — tek webview kabı (Founder 2026-10-21 · bağlayıcı çizim)
//
//   Kapta Ray · Tren · Makinist · Sinyaller · Ayarlar sekme şeridi durur (OZK-13 ·
//   OZK-14: dördüncü sekme Gözlemler yerine Sinyaller'dir). Sekme adları İngilizce
//   pencerede Rail · Train · Driver · Signals · Settings olur (KOD-INGILIZCE-YUZ); "Driver" seçimi BOLUM_SIRASI_METINLERI üstündeki
//   gerekçeyle aynıdır. Şeridin erişilebilir adı "bölüm" sözcüğünü ve
//   "Bölümler" kutusunu taşımaz: çizimde böyle bir kutu yoktur ve hiçbir yerde
//   üretilmez.
// ═══════════════════════════════════════════════════════════════════════════

export const PANEL_METINLERI = {
  get dil(): string { return yuzeyDili === "en" ? "en" : "tr"; },
  get panelAdi(): string { return "Sarmal"; },
  sekmeAdi: (s: string): string => ({
    ray: yuzeyMetni("Ray", "Rail"),
    tren: yuzeyMetni("Tren", "Train"),
    makinist: yuzeyMetni("Makinist", "Driver"),
    sinyaller: yuzeyMetni("Sinyaller", "Signals"),
    ayarlar: yuzeyMetni("Ayarlar", "Settings"),
  }[s] ?? s),
  sekmeIpucu: (s: string): string => ({
    ray: yuzeyMetni("Ray: yol haritası ve proje grafı", "Rail: roadmap and project graph"),
    tren: yuzeyMetni("Tren: yapay zekâ ajanları ve sürmekte olan işler", "Train: AI agents and work in progress"),
    makinist: yuzeyMetni("Makinist: sizi bekleyen onaylar, hatırlatıcılar ve fikirler", "Driver: approvals, reminders and ideas waiting for you"),
    sinyaller: yuzeyMetni("Sinyaller: Sarmal'ın tanıları ve gözlemleri", "Signals: Sarmal diagnostics and observations"),
    ayarlar: yuzeyMetni("Ayarlar: Sarmal panelinin ayarları", "Settings: Sarmal panel settings"),
  }[s] ?? s),
  /** Henüz içeriği olmayan sekmenin boş durum cümlesi (PNL-A03: Ayarlar boş bölüm olarak doğar). */
  bosSekme: (s: string): string => ({
    ayarlar: yuzeyMetni("Panel ayarları bu sekmede gösterilecek.", "Panel settings will be shown in this tab."),
  }[s] ?? ""),
  get seritEtiketi(): string { return yuzeyMetni("Sarmal sekmeleri", "Sarmal tabs"); },
  /** Sekme ipucunun ikinci satırı (PNL-A23): sıranın iki yolu, fare ve klavye. */
  get sekmeTasimaIpucu(): string {
    return yuzeyMetni("Yerini değiştirmek için sürükleyin ya da Alt+Sol/Sağ okuna basın", "Drag, or press Alt+Left/Right, to move this tab");
  },
  get yolHaritasiBasligi(): string { return yuzeyMetni("Yol Haritası", "Roadmap"); },
  get miniGrafBasligi(): string { return yuzeyMetni("Mini Graf", "Mini Graph"); },
  get kardesBaglantisi(): string { return yuzeyMetni("Koşular paneli kardeş eklentide", "The runs panel lives in the sibling extension"); },
  get koniKarti(): string { return yuzeyMetni("Koni kartını aç", "Open the cone card"); },
  get satiriKopyala(): string { return yuzeyMetni("Satırı kopyala", "Copy row"); },
  get hatirlaticiKapat(): string {
    return yuzeyMetni(
      "Dosyaya yazar: hatırlatıcının durumu tamamlandı olur",
      "Writes the file: the reminder is marked done and stays in place",
    );
  },
  get hatirlaticiOnayMetni(): string {
    return yuzeyMetni(
      "Bu hatırlatıcı tamamlandı olarak kapatılacak ve dosyaya yazılacak.",
      "This reminder will be marked done and written to the file.",
    );
  },
  get hatirlaticiOnayla(): string { return yuzeyMetni("Onayla", "Confirm"); },
  get hatirlaticiVazgec(): string { return yuzeyMetni("Vazgeç", "Cancel"); },
  get hatirlaticiGeriAl(): string { return yuzeyMetni("Geri al", "Undo"); },
  get hatirlaticiGeriMetni(): string {
    return yuzeyMetni(
      "Kapatma dosyaya yazıldı. Kısa süre içinde aynı yerden geri alabilirsiniz.",
      "The close was written to the file. You can undo it from here for a short time.",
    );
  },
  get hatirlaticiGeriAlIpucu(): string {
    return yuzeyMetni("Dosyayı önceki hâline döndürür.", "Restores the file to its previous text.");
  },
} as const;

/** Ayarlar sekmesinin Görünüm bölümü (PNL-A10). Üç yüzün seçenek adları burada yaşar. */
export const AYAR_METINLERI = {
  get baslik(): string { return yuzeyMetni("Görünüm", "Appearance"); },
  yuz(y: string): string {
    return {
      miniGraf: yuzeyMetni("Mini Graf", "Mini Graph"),
      tren: yuzeyMetni("Tren", "Train"),
      makinist: yuzeyMetni("Makinist", "Driver"),
    }[y] ?? y;
  },
  secenek(yuz: string, ad: string): string {
    const adlar: Record<string, string> = {
      "miniGraf:klasik": yuzeyMetni("Klasik", "Classic"),
      "miniGraf:agac": yuzeyMetni("Ağaç", "Tree"),
      "miniGraf:ilerleme": yuzeyMetni("İlerleme", "Progress"),
      "tren:seritler": yuzeyMetni("Şeritler", "Lanes"),
      "tren:sutunlar": yuzeyMetni("Sütunlar", "Columns"),
      "tren:izgara": yuzeyMetni("Kart ızgarası", "Card grid"),
      "makinist:sik": yuzeyMetni("Sıkı", "Compact"),
      "makinist:standart": yuzeyMetni("Standart", "Standard"),
      "makinist:genis": yuzeyMetni("Geniş", "Comfortable"),
    };
    return adlar[`${yuz}:${ad}`] ?? ad;
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 🚦 SİNYALLER SEKMESİ (PNL-A09 · OZK-14 · Founder 2026-10-28)
//
//   Bantların adları yalnız sunumdur; başlıktaki kısa cümle düzeyin YAS-3.1'deki
//   anlamını söyler ve hiçbir tanıyı yeniden derecelendirmez. İngilizce adlar
//   demiryolu sinyalinin karşılığıdır: Stop · Caution · Info.
// ═══════════════════════════════════════════════════════════════════════════

export const SINYAL_METINLERI = {
  bantAdi: (b: string): string => ({
    dur: yuzeyMetni("Dur", "Stop"),
    dikkat: yuzeyMetni("Dikkat", "Caution"),
    bilgi: yuzeyMetni("Bilgi", "Info"),
  }[b] ?? b),
  /** YAS-3.1: HATA kapıyı kapatan yapısal ihlal, UYARI tam yeşilden önce giderilecek drift riski, BİLGİ kapıyı kapatmayan işaret. */
  bantAnlami: (b: string): string => ({
    dur: yuzeyMetni("Kapıyı kapatan yapısal ihlal; Sarmal bunu kabul etmez.", "A structural violation that closes the gate; Sarmal does not accept it."),
    dikkat: yuzeyMetni("Tam yeşilden önce giderilmesi gereken drift riski.", "A drift risk to clear before full green."),
    bilgi: yuzeyMetni("Kapıyı kapatmayan ölçüm, istisna ya da yönlendirme işareti.", "A measurement, exception or pointer that does not close the gate."),
  }[b] ?? ""),
  get oneri(): string { return yuzeyMetni("Öneri", "Suggestion"); },
  /** Tür satırının altındaki, türün bütün kayıtlarında aynen geçen öneri (PNL-A28). */
  get ortakOneri(): string { return yuzeyMetni("Ortak öneri", "Common suggestion"); },
  /** Tür satırının ipucundaki sayı cümlesi: hiçbir kaydın elenmediğini söyler (PNL-A28). */
  turSayisi: (kod: string, adet: number): string => yuzeyMetni(
    `"${kod}" türünden ${adet} kayıt bu satırda toplandı; satırı açınca hepsi dosyaya göre görünür.`,
    `${adet} ${adet === 1 ? "record" : "records"} of type "${kod}" are grouped in this row; expand it to see each one by file.`),
  get kanonMaddesi(): string { return yuzeyMetni("Kanon maddesi", "Canon article"); },
  maddeYok: (madde: string): string => yuzeyMetni(
    `${madde} maddesinin tanımı bu çalışma alanında bulunamadı.`,
    `The definition of ${madde} was not found in this workspace.`),
  get bos(): string { return yuzeyMetni("Sarmal'ın bu kapsamda bir sinyali yok.", "Sarmal has no signals in this scope."); },
  /** PNL-A33: durum çubuğu balonunda ilk kayıtlardan sonra dışarıda kalanların sayısı ve okunacağı yer. */
  balonKalan: (adet: number): string => yuzeyMetni(
    `ve ${adet} sinyal daha; tamamı Sinyaller'de okunur.`,
    `and ${adet} more ${adet === 1 ? "signal" : "signals"}; all of them are listed in Signals.`),
  /** PNL-A33: başlıktaki kopyalama düğmesine sinyal yokken basılınca gösterilen ileti. */
  get kopyalanacakYok(): string {
    return yuzeyMetni("Bu kapsamda kopyalanacak sinyal yok.", "There are no signals to copy in this scope.");
  },
  rozetIpucu: (dur: number, dikkat: number): string => yuzeyMetni(
    `${dur} Dur · ${dikkat} Dikkat sinyali`, `${dur} Stop · ${dikkat} Caution signals`),
  /** PNL-A21: Ray satırındaki işaretin ipucu; açık dal kendi, kapalı dal alt ağacının tanılarını sayar. */
  rayIsaretIpucu: (dur: number, dikkat: number): string => yuzeyMetni(
    `${dur} Dur · ${dikkat} Dikkat sinyali. Tıklayınca Sinyaller sekmesinde bu düğümün satırları seçilir.`,
    `${dur} Stop · ${dikkat} Caution signals. Select to highlight this node's rows in the Signals tab.`),
} as const;

// ── 🏢 PNL-A31: ÇALIŞMA ALANININ KATLARI VE LOGOSU ──────────────────────────
/** Bina görünümünün metinleri: yol haritasının kat bantları ve Tren şemasının bantları. */
export const BINA_METINLERI = {
  /** Kat bandının adı; birinci kat yönetim katı, üst katlar ofislerdir (bina modeli · Founder şeması 2026-11-04). */
  katAdi(kat: number): string {
    return kat === 1 ? yuzeyMetni("1. Kat · Yönetim", "Floor 1 · Management") : yuzeyMetni(`${kat}. Kat · Ofisler`, `Floor ${kat} · Offices`);
  },
  katIpucu(ad: string): string {
    return yuzeyMetni(`${ad}\nBu kat, kat alanı taşıyan kitaplıklardan okunur.`, `${ad}\nThis floor is read from the libraries that carry a floor field.`);
  },
  ofisIpucu(ad: string, dizin: string): string {
    return yuzeyMetni(`${ad} ofisi\n${dizin}`, `${ad} office\n${dizin}`);
  },
  grupIpucu(ad: string, dizin: string): string { return `${ad}\n${dizin}`; },
  /** Müşteri satırının ipucu: görünen ad, Profilin adı (görünen addan farklıysa) ve dizin. */
  musteriIpucu(ad: string, profilAdi: string | undefined, dizin: string): string {
    const ilk = profilAdi && profilAdi !== ad ? `${ad} · ${profilAdi}` : ad;
    return yuzeyMetni(`Müşteri: ${ilk}\n${dizin}`, `Client: ${ilk}\n${dizin}`);
  },
  /** Bina dışı satırı: katı ilan edilmemiş üst kitaplıkların adlarıyla. */
  binaDisiSatiri(adlar: readonly string[]): string {
    return [yuzeyMetni("Bina dışı", "Outside the building"), ...adlar].join(" · ");
  },
  get binaDisiIpucu(): string {
    return yuzeyMetni("Kat alanı taşımayan kitaplıklar ve onların projeleri", "Libraries without a floor field and their projects");
  },
  // Yönetim katının yasa görünümü (Founder onayı 2026-11-04 gecesi): proje açılınca yasası görünür.
  /** Yönetim katının (ya da yönetim projesinin yasa başlığının) açıklaması: Kural, yönetmelik ve Karar sayıları. */
  yasaAciklamasi(kural: number, yonetmelik: number, karar: number): string {
    const c = (n: number, t: string, e: string): string => yuzeyMetni(`${n} ${t}`, `${n} ${e}${n === 1 ? "" : "s"}`);
    return [c(kural, "kural", "rule"), c(yonetmelik, "yönetmelik", "regulation"), c(karar, "karar", "decision")].join(" · ");
  },
  get yasaAnayasa(): string { return yuzeyMetni("Anayasa", "Constitution"); },
  /** Tek Anayasası olan projede grubun adı Anayasanın adını taşır. */
  yasaAnayasaAdli(ad: string): string { return `${yuzeyMetni("Anayasa", "Constitution")} · ${ad}`; },
  get yasaYonetmelik(): string { return yuzeyMetni("Yönetmelikler", "Regulations"); },
  get yasaKararlar(): string { return yuzeyMetni("Kararlar", "Decisions"); },
  get yasaArayuz(): string { return yuzeyMetni("Arayüz Dili", "Interface Language"); },
  /** Boş grubun açıklaması: yasa katmanı henüz yazılmamıştır, grup yerini korur. */
  get yasaBos(): string { return yuzeyMetni("boş", "empty"); },
  kuralSayisi(n: number): string { return yuzeyMetni(`${n} kural`, `${n} rule${n === 1 ? "" : "s"}`); },
  /** Kararlar grubunun açıklaması: toplam ve durum dağılımı (`35 · 33 kilitli · 2 bekliyor`). */
  kararDagilimi(toplam: number, durumlar: ReadonlyArray<readonly [string, number]>): string {
    return [String(toplam), ...durumlar.map(([d, n]) => `${n} ${d}`)].join(" · ");
  },
  get yasaIpucu(): string {
    return yuzeyMetni("Yönetim katı proje çağırmaz; yalnız yasası görünür: anayasa, yönetmelikler, kararlar ve arayüz dili. Tıklayınca anayasa açılır.",
      "The management floor calls no projects; only its law is shown: constitution, regulations, decisions and interface language. Select to open the constitution.");
  },
  yasaGrubuIpucu(ad: string): string {
    return yuzeyMetni(`${ad}\nBu grup düğüm tiplerinden türer.`, `${ad}\nThis group is derived from node types.`);
  },
  /** Yasa satırının ipucu: tip, kod ve (Karar için) durum. */
  yasaSatiriIpucu(tip: string, kod: string, durum?: string): string {
    return `${tip} · ${kod}${durum ? ` · ${durum}` : ""}`;
  },
  // Bina dışı kitaplıkların klasör satırları
  klasorSayisi(klasor: number, muhurlu: number): string {
    const k = klasor ? yuzeyMetni(`${klasor} klasör`, `${klasor} folder${klasor === 1 ? "" : "s"}`) : "";
    const m = muhurlu ? yuzeyMetni(`${muhurlu} mühürlü klasör`, `${muhurlu} sealed folder${muhurlu === 1 ? "" : "s"}`) : "";
    return [k, m].filter(Boolean).join(" · ") || yuzeyMetni("boş", "empty");
  },
  /**
   * Bina dışı klasör satırının ipucu: kitaplığın adı, kendi ilanındaki `ne` metni (alanın kuralı orada
   * yazılıdır), dizin ve sayımın nasıl yapıldığı. Mühürlü klasörlerin içi okunmaz.
   */
  klasorIpucu(ad: string, ne: string | undefined, dizin: string, muhurlu: number): string {
    const muhur = muhurlu
      ? yuzeyMetni("Mühürlü klasörleri motor okumaz; içleri taranmaz, yalnız adları sayılır.", "The engine does not read sealed folders; their contents are not scanned, only their names are counted.")
      : yuzeyMetni("Klasörlerin içine inilmez, yalnız adları sayılır.", "Folders are not entered; only their names are counted.");
    const tik = yuzeyMetni("Tıklayınca klasör gezginde gösterilir.", "Select to reveal the folder in the Explorer.");
    return [ad, ne, dizin, `${muhur} ${tik}`].filter(Boolean).join("\n");
  },
  logoAlt(ad: string): string { return yuzeyMetni(`${ad} logosu`, `${ad} logo`); },
  // Tren şemasının bantları
  get kanonBasligi(): string { return yuzeyMetni("Kanon", "Canon"); },
  get kanonAciklamasi(): string { return yuzeyMetni("yasa ve kararlar · bir ajan değildir", "laws and decisions · not an agent"); },
  kanonSayaci(yasa: number, karar: number): string {
    return yuzeyMetni(`${yasa} kural · ${karar} karar`, `${yasa} rule${yasa === 1 ? "" : "s"} · ${karar} decision${karar === 1 ? "" : "s"}`);
  },
  get kanonYok(): string { return yuzeyMetni("Bu katta kanon · tanımlı değil", "Canon on this floor · not defined"); },
  get isAkisiBasligi(): string { return yuzeyMetni("İş akışı ajanları", "Workflow agents"); },
  get isAkisiIpucu(): string {
    return yuzeyMetni("Lider ajanın yönettiği ve bir İşAkışı düğümünü yöneten ajanlar", "Agents managed by the lead agent that manage an İşAkışı node");
  },
  get isAkisiYuvasi(): string { return yuzeyMetni("İş akışı ajanı · tanımlı değil", "Workflow agent · not defined"); },
  get katsizKadro(): string { return yuzeyMetni("Katı ilan edilmemiş kadro", "Staff without a declared floor"); },
};
