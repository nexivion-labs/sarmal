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
//   Günlük tavan: aynı sınıf, ayrı bir adla (isleyici.ts GUNLUK_NESNE_ADI) kurulan
//   tek bir nesnede UTC günü boyunca kova başına kabul sayar. Sayım bellekte tutulur
//   ve her GUNLUK_KAYIT_ARALIGI kabulde bir, gün değişince ve tavan dolunca depoya
//   yazılır; nesne bellekten atılırsa en çok o kadar kabul eksik sayılır. Böylece
//   günlük tavan payın satır yazımını tavanın elliye birine indirir.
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
const GUNLUK_ANAHTARI = "gunluk";

/** Bir gün, milisaniye (UTC günü). */
export const GUN_MS = 86_400_000;
/** Günlük tavanın kabul edilen en büyük değeri. */
export const EN_BUYUK_GUNLUK_TAVAN = 1_000_000;
/** Günlük sayım depoya bu kadar kabulde bir yazılır. */
export const GUNLUK_KAYIT_ARALIGI = 50;

/** Günlük kovalar: genel anahtarsız trafik ve claude.ai çıkış adresleri. */
export type GunlukKova = "genel" | "anthropic";
const KOVALAR: readonly GunlukKova[] = ["genel", "anthropic"];

/** Günlük sayaç isteğinin gövdesi. */
export interface GunlukIstegi {
  readonly tur: "gunluk";
  readonly kova: GunlukKova;
  readonly tavan: number;
}

/** Depodaki günlük kayıt: UTC gün numarası ve kova başına kabul sayısı. */
interface GunlukKaydi {
  gun: number;
  sayim: Record<GunlukKova, number>;
}

/**
 * Depodaki kayıt: kabul zamanları, onları sayan pencere (alarm penceresi bilmek için)
 * ve IP günlük payı açıksa o UTC gününün kabul sayısı.
 */
interface SayacKaydi {
  readonly zamanlar: readonly number[];
  readonly pencere: number;
  readonly gun?: number;
  readonly gunlukSayim?: number;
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

/**
 * Sayaç isteğinin gövdesi: işleyici sınırı ve pencereyi her istekte bildirir.
 * `gunlukPay` verilirse aynı adres UTC günü başına en çok o kadar kabul alır.
 */
export interface SayacIstegi {
  readonly sinir: number;
  readonly pencere?: number;
  readonly gunlukPay?: number;
}

/** Sayaç yanıtının gövdesi; `gunluk` ret günlük paydan geldiyse doğrudur. */
export interface SayacYaniti {
  readonly kabul: boolean;
  readonly sonra: number;
  readonly gunluk?: boolean;
}

/** UTC gün numarası ve ertesi güne kalan saniye. */
const gunNo = (z: number): number => Math.floor(z / GUN_MS);
const geceYarisinaSaniye = (z: number): number => Math.max(1, Math.ceil(((gunNo(z) + 1) * GUN_MS - z) / 1000));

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
  /** IP günlük payının günü ve sayımı (yalnız `gunlukPay` gelen isteklerde kullanılır). */
  #gun = -1;
  #gunlukSayim = 0;
  /** Kurulu alarm: `undefined` bilinmiyor (depodan sorulur), `null` yok. */
  #alarm: number | null | undefined;
  #gunluk: GunlukKaydi | undefined;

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
        else if (okunan) {
          this.#zamanlar = okunan.zamanlar;
          this.#pencere = okunan.pencere;
          this.#gun = okunan.gun ?? -1;
          this.#gunlukSayim = okunan.gunlukSayim ?? 0;
        }
        else this.#zamanlar = [];
      }
    }
  }

  async fetch(istek: Request): Promise<Response> {
    if (istek.method !== "POST") return new Response("Yalnız POST\n", { status: 405 });
    let govde: Partial<SayacIstegi> & Partial<Omit<GunlukIstegi, "tur">> & { tur?: unknown };
    try { govde = (await istek.json()) as typeof govde; } catch { return new Response("Bozuk istek\n", { status: 400 }); }
    if (govde.tur === "gunluk") {
      if (!KOVALAR.includes(govde.kova as GunlukKova) || !tamSayiMi(govde.tavan, 1, EN_BUYUK_GUNLUK_TAVAN)) {
        return new Response("Geçersiz kova ya da tavan\n", { status: 400 });
      }
      return SayacNesnesi.#json(await this.#gunlukKarar(govde.kova as GunlukKova, govde.tavan));
    }
    const pencere = govde.pencere ?? PENCERE_MS;
    const pay = govde.gunlukPay;
    if (!tamSayiMi(govde.sinir, 1, EN_BUYUK_SINIR) || !tamSayiMi(pencere, 1_000, 3_600_000)
      || (pay !== undefined && !tamSayiMi(pay, 1, EN_BUYUK_GUNLUK_TAVAN))) {
      return new Response("Geçersiz sınır, pencere ya da günlük pay\n", { status: 400 });
    }
    // Depo beklenirken nesne başka olay işlemez (Cloudflare giriş kapısı).
    const simdi = this.#saat();
    await this.#yukle();
    const bugun = gunNo(simdi);
    if (this.#gun !== bugun) { this.#gun = bugun; this.#gunlukSayim = 0; }
    // Günlük pay dolduysa pencereye bakılmaz ve hiçbir şey yazılmaz.
    if (pay !== undefined && this.#gunlukSayim >= pay) {
      return SayacNesnesi.#json({ kabul: false, sonra: geceYarisinaSaniye(simdi), gunluk: true });
    }
    const karar = pencereKarari(this.#zamanlar!, simdi, govde.sinir, pencere);
    this.#zamanlar = karar.zamanlar;
    if (karar.kabul) {
      this.#pencere = pencere;
      if (pay !== undefined) this.#gunlukSayim++;
      // Alarm yazımdan ÖNCE kurulur: alarm kurulamazsa kayıt da yazılmaz ve istek cevapsız
      // sayılır; böylece temizlik alarmı olmayan yetim depo kalmaz. Alarm yalnız kurulu
      // değilse kurulur: her kabulde yeniden kurmak her kabulü iki satır yazımına çıkarırdı.
      // Günlük pay açıksa sayım gün boyu tutulmalıdır: alarm doğrudan ertesi UTC gece
      // yarısına kurulur, böylece adres başına yine tek alarm ve tek temizlik ödenir.
      if (this.#alarm === undefined) this.#alarm = await this.#depo.getAlarm();
      if (this.#alarm === null) {
        const zaman = pay !== undefined ? (bugun + 1) * GUN_MS : simdi + pencere;
        await this.#depo.setAlarm(zaman);
        this.#alarm = zaman;
      }
      const kayit: SayacKaydi = this.#gunlukSayim > 0
        ? { zamanlar: karar.zamanlar, pencere, gun: this.#gun, gunlukSayim: this.#gunlukSayim }
        : { zamanlar: karar.zamanlar, pencere };
      await this.#depo.put(DEPO_ANAHTARI, kayit);
    }
    return SayacNesnesi.#json({ kabul: karar.kabul, sonra: karar.sonra });
  }

  static #json(yanit: SayacYaniti): Response {
    return new Response(JSON.stringify(yanit), { headers: { "Content-Type": "application/json" } });
  }

  /** Günlük tavan kararı: UTC günü değişince sayım sıfırlanır; dolu kova ertesi güne kadar reddeder. */
  async #gunlukKarar(kova: GunlukKova, tavan: number): Promise<SayacYaniti> {
    if (this.#gunluk === undefined) {
      const okunan = await this.#depo.get<GunlukKaydi>(GUNLUK_ANAHTARI);
      this.#gunluk ??= okunan ?? { gun: -1, sayim: { genel: 0, anthropic: 0 } };
    }
    const simdi = this.#saat();
    const gun = Math.floor(simdi / GUN_MS);
    const g = this.#gunluk;
    let yaz = false;
    if (g.gun !== gun) { g.gun = gun; g.sayim = { genel: 0, anthropic: 0 }; yaz = true; }
    if (g.sayim[kova] >= tavan) return { kabul: false, sonra: geceYarisinaSaniye(simdi) };
    g.sayim[kova]++;
    if (yaz || g.sayim[kova] % GUNLUK_KAYIT_ARALIGI === 0 || g.sayim[kova] >= tavan) {
      await this.#depo.put(GUNLUK_ANAHTARI, { gun: g.gun, sayim: { ...g.sayim } });
    }
    return { kabul: true, sonra: 0 };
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
    // Bugünün günlük sayımı varsa depo gün sonuna kadar kalır.
    if (this.#gun === gunNo(simdi) && this.#gunlukSayim > 0) {
      this.#zamanlar = kalan;
      const zaman = (gunNo(simdi) + 1) * GUN_MS;
      await this.#depo.setAlarm(zaman);
      this.#alarm = zaman;
      return;
    }
    if (kalan.length === 0) {
      await this.#depo.deleteAll();
      this.#zamanlar = [];
      this.#gun = -1;
      this.#gunlukSayim = 0;
      this.#alarm = null;
      return;
    }
    this.#zamanlar = kalan;
    const zaman = kalan[kalan.length - 1]! + pencere;
    await this.#depo.setAlarm(zaman);
    this.#alarm = zaman;
  }
}
