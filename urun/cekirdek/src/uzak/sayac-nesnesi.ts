// ═══════════════════════════════════════════════════════════════════════════
// uzak/sayac-nesnesi.ts — kesin hız sınırı sayacı (Cloudflare Durable Object)
//
//   Yalıtım sayacı yalnız kendi yalıtımına düşen istekleri görür; Cloudflare'in
//   hız sınırı bağı ise sayacı makinede yerel tutar ve gecikmeli eşler. Her
//   isteğe yeni bağlantı açan bir istemci bu iki katmanın arasından geçebilir.
//   Bu modül her sınır anahtarı (IP ya da IPv6 /64 bloğu) için tek bir nesne
//   kurar: Cloudflare bir ada bağlı nesneyi dünyada tek bir yerde çalıştırır ve
//   ona gelen istekleri sırayla işler, bu yüzden sayım kesindir.
//
//   Pencere kayan penceredir: nesne son `pencere` milisaniyedeki kabul edilmiş
//   isteklerin zamanlarını tutar (en çok `sinir` tane). Zamanlar nesnenin
//   deposuna yazılır; nesne bellekten atılıp yeniden kurulsa da sayım sürer.
//   Reddedilen istek depoya yazılmaz, böylece aşırı istek yazma bedeli doğurmaz.
//
//   Temizlik: ilk kabulde nesne, penceresi kapanınca çalışacak bir alarm kurar.
//   Alarm çalıştığında pencerede kabul kalmamışsa nesnenin bütün deposu silinir
//   (`deleteAll`); kalmışsa alarm en yeni kabulün penceresinin sonuna kurulur.
//   Böylece depo yalnız son pencerede istek atmış adresleri tutar ve sunucuya
//   gelen farklı adres sayısıyla sonsuza dek büyümez.
//
//   Nesne eski tarz `fetch` arayüzüyle konuşur ve `cloudflare:workers` modülünü
//   içe almaz; bu sayede aynı sınıf Node'da sahte bir depoyla sınanır.
//   Bağ ve göç wrangler.jsonc'de, işleyicideki kullanım isleyici.ts'te yazılıdır.
// ═══════════════════════════════════════════════════════════════════════════

/** Varsayılan pencere: bir dakika. */
export const PENCERE_MS = 60_000;
/** Bir nesneye istenebilecek en büyük sınır; sahte ya da bozuk isteğin belleği şişirmesini önler. */
export const EN_BUYUK_SINIR = 1_000;
const DEPO_ANAHTARI = "zamanlar";

/** Depodaki kayıt: kabul zamanları ve onları sayan pencere (alarm penceresi bilmek için). */
interface SayacKaydi {
  readonly zamanlar: readonly number[];
  readonly pencere: number;
}

/** Kayan pencere kararı. */
export interface PencereKarari {
  readonly kabul: boolean;
  /** Pencerede kalan (ve kabulde yeni eklenen) zamanlar, eskiden yeniye. */
  readonly zamanlar: readonly number[];
  /** Reddedildiyse yeniden denemeden önce beklenecek saniye; kabulde 0. */
  readonly sonra: number;
}

/**
 * Saf karar: `zamanlar` önceki kabullerin zamanlarıdır (eskiden yeniye). Penceresi
 * geçmiş olanlar atılır; kalan sayı `sinir`in altındaysa istek kabul edilir ve
 * zamanı eklenir. Reddedilen istek pencereye eklenmez.
 */
export function pencereKarari(zamanlar: readonly number[], simdi: number, sinir: number, pencere = PENCERE_MS): PencereKarari {
  const kalan = zamanlar.filter((z) => z > simdi - pencere && z <= simdi);
  if (kalan.length < sinir) return { kabul: true, zamanlar: [...kalan, simdi], sonra: 0 };
  // En eski kabulün penceresi kapanınca bir yer açılır.
  const bekle = kalan[0]! + pencere - simdi;
  return { kabul: false, zamanlar: kalan, sonra: Math.max(1, Math.ceil(bekle / 1000)) };
}

/** Nesnenin kullandığı depo yüzü (Durable Object deposunun anahtar-değer yöntemlerinin alt kümesi). */
export interface NesneDeposu {
  get<T>(anahtar: string): Promise<T | undefined>;
  put<T>(anahtar: string, deger: T): Promise<void>;
  /** Nesnenin bütün deposunu siler; Cloudflare bunu nesnenin depo ücretini bitirmek için önerir. */
  deleteAll(): Promise<void>;
  /** Kurulu alarmın zamanı (epoch ms) ya da `null`. */
  getAlarm(): Promise<number | null>;
  /** Tek alarmı kurar; kurulu alarm varsa yerine geçer. */
  setAlarm(zaman: number): Promise<void>;
}

/** Cloudflare'in nesne kurucusuna verdiği durum (yalnız kullanılan alan). */
export interface NesneDurumu {
  readonly storage: NesneDeposu;
}

/** Sayaç isteğinin gövdesi: işleyici sınırı ve pencereyi her istekte bildirir. */
export interface SayacIstegi {
  readonly sinir: number;
  readonly pencere?: number;
}

/** Sayaç yanıtının gövdesi. */
export interface SayacYaniti {
  readonly kabul: boolean;
  readonly sonra: number;
}

const tamSayiMi = (d: unknown, en: number, cok: number): d is number =>
  typeof d === "number" && Number.isInteger(d) && d >= en && d <= cok;

/**
 * Durable Object sınıfı. wrangler.jsonc'deki `SINIR_SAYACI` bağı bu sınıfa
 * bağlanır ve worker.ts sınıfı dışa aktarır. Üçüncü parametre yalnız sınamalar
 * içindir; Cloudflare nesneyi iki parametreyle kurar.
 */
export class SayacNesnesi {
  readonly #depo: NesneDeposu;
  readonly #saat: () => number;
  #zamanlar: readonly number[] | undefined;
  #pencere = PENCERE_MS;
  /** Kurulu alarm: `undefined` bilinmiyor (depodan sorulur), `null` yok. */
  #alarm: number | null | undefined;

  constructor(durum: NesneDurumu, _ortam?: unknown, saat: () => number = Date.now) {
    this.#depo = durum.storage;
    this.#saat = saat;
  }

  /**
   * Kaydı bir kez okur. Okuma beklenirken gelen ikinci olay ilkinin kararını ezmesin diye
   * atama ancak hâlâ boşsa yapılır; çağıran, beklemeden sonra `#zamanlar`ı yeniden okur.
   */
  async #yukle(): Promise<void> {
    if (this.#zamanlar === undefined) {
      const okunan = await this.#depo.get<SayacKaydi | number[]>(DEPO_ANAHTARI);
      if (this.#zamanlar === undefined) {
        if (Array.isArray(okunan)) this.#zamanlar = okunan;
        else if (okunan) { this.#zamanlar = okunan.zamanlar; this.#pencere = okunan.pencere; }
        else this.#zamanlar = [];
      }
    }
  }

  async fetch(istek: Request): Promise<Response> {
    if (istek.method !== "POST") return new Response("Yalnız POST\n", { status: 405 });
    let govde: Partial<SayacIstegi>;
    try { govde = (await istek.json()) as Partial<SayacIstegi>; } catch { return new Response("Bozuk istek\n", { status: 400 }); }
    const pencere = govde.pencere ?? PENCERE_MS;
    if (!tamSayiMi(govde.sinir, 1, EN_BUYUK_SINIR) || !tamSayiMi(pencere, 1_000, 3_600_000)) {
      return new Response("Geçersiz sınır ya da pencere\n", { status: 400 });
    }
    // Depo beklenirken nesne başka olay işlemez (Cloudflare giriş kapısı).
    const simdi = this.#saat();
    await this.#yukle();
    const karar = pencereKarari(this.#zamanlar!, simdi, govde.sinir, pencere);
    this.#zamanlar = karar.zamanlar;
    if (karar.kabul) {
      this.#pencere = pencere;
      // Alarm yazımdan ÖNCE kurulur: alarm kurulamazsa kayıt da yazılmaz ve istek cevapsız
      // sayılır; böylece temizlik alarmı olmayan yetim depo kalmaz. Alarm yalnız kurulu
      // değilse kurulur: her kabulde yeniden kurmak her kabulü iki satır yazımına çıkarırdı.
      if (this.#alarm === undefined) this.#alarm = await this.#depo.getAlarm();
      if (this.#alarm === null) {
        const zaman = simdi + pencere;
        await this.#depo.setAlarm(zaman);
        this.#alarm = zaman;
      }
      const kayit: SayacKaydi = { zamanlar: karar.zamanlar, pencere };
      await this.#depo.put(DEPO_ANAHTARI, kayit);
    }
    const yanit: SayacYaniti = { kabul: karar.kabul, sonra: karar.sonra };
    return new Response(JSON.stringify(yanit), { headers: { "Content-Type": "application/json" } });
  }

  /**
   * Cloudflare alarmı: penceresi kapanmış kabulleri atar. Kabul kalmadıysa nesnenin
   * deposunu siler; kaldıysa alarmı en yeni kabulün penceresinin sonuna kurar.
   * Hata olursa bellekteki alarm bilgisi unutulur; Cloudflare alarmı yeniden dener,
   * denemeler biterse sonraki kabul alarmı depodan sorup yeniden kurar.
   */
  async alarm(): Promise<void> {
    this.#alarm = undefined;
    await this.#yukle();
    const simdi = this.#saat();
    const pencere = this.#pencere;
    const kalan = this.#zamanlar!.filter((z) => z > simdi - pencere && z <= simdi);
    if (kalan.length === 0) {
      await this.#depo.deleteAll();
      this.#zamanlar = [];
      this.#alarm = null;
      return;
    }
    this.#zamanlar = kalan;
    const zaman = kalan[kalan.length - 1]! + pencere;
    await this.#depo.setAlarm(zaman);
    this.#alarm = zaman;
  }
}
