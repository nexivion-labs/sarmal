// ═══════════════════════════════════════════════════════════════════════════
// durum-cekirdek.ts — 📍 DURUMLAR YÜZEYİNİN SAF ÇEKİRDEĞİ (vscode importsuz · UYM-DRM-A02)
//
//   KANONİK DAYANAK. YUZ-3.5 durum kayıtlarının Hatırlatıcılar ve Fikirler ile
//   aynı kademede, Durumlar adıyla kendi yüzeyini taşımasını hükme bağlar:
//   gösterilen her satır kaynaktan türetilir, her satırdan kaynağına gidilir ve
//   yüzey kaydı düzenleyemez. Bu modül o yüzeyin veri yarısıdır.
//
//   BESLENME YOLU YENİ DEĞİLDİR. Motor DurumKaydı düğümü için tanı üretmez;
//   kayıtlar Fikir hanesinde olduğu gibi turun zaten ayrıştırdığı ağaçtan okunur
//   (fikir-cekirdek.ts emsali). İkinci bir tarama, ikinci bir dosya okuması ve
//   ikinci bir ayrıştırıcı kurulmaz.
//
//   SIRA EN YENİ KAYITTAN ESKİYE DOĞRUDUR (Founder 2026-12-19). Yüzeyin
//   cevapladığı soru çalışmanın nerede kaldığıdır ve cevap çoğunlukla en son
//   dokunulan projededir; ada göre dizilen bir liste o projeyi öteki satırların
//   arasına gömer.
//
//   SINIR: bulunan her DurumKaydı düğümü kendi satırını alır. Blok durum
//   kayıtlarının ana kaydın altında gruplanması, o kayıtları ve aralarındaki
//   kenarı doğuran Adımın işidir (MIM-3.3 · UYM-DRM-A01); kenar tip şemasında
//   doğmadan burada bir gruplama kuralı uydurulmaz.
// ═══════════════════════════════════════════════════════════════════════════

import type { Dugum } from "../../cekirdek/src/sozdizim.ts";
import type { ProjeKimligi } from "./yuzey-cekirdek.ts";
// Alan okuyucusu TEKTİR: parametre ve özellik hanelerinin ikisine de bakan işlev
// Fikir çekirdeğinde yaşar ve burada ikinci kez yazılmaz.
import { alanMetni } from "./fikir-cekirdek.ts";
import { durumAciklamasi, durumIpucu } from "./yuzey-metinleri.ts";

/** Kanonik tip adı — toplayıcı bu adı TEK yerden okur. */
export const DURUM_KAYDI_TIPI = "DurumKaydı";

/**
 * Ayrışmış ağaçtan okunan tek bir DurumKaydı düğümü. Alan adları sınıflamanın
 * alanlarıyla birebirdir ve hiçbirine varsayılan uydurulmaz: kaynakta yazılmamış
 * alan boş dize olarak taşınır.
 */
export interface DurumDugumu {
  readonly kod: string;
  /** Kaydın tarihi, kaynakta yazıldığı biçimde (kanonda `YYYY-AA-GG`). */
  readonly tarih: string;
  /** Oturum numarası, kaynakta yazıldığı biçimde; isteğe bağlı alandır. */
  readonly oturum: string;
  readonly neredeyiz: string;
  readonly sıradaki: string;
  /** Bildirimin kaynak satırı, 1-tabanlı (`sarmal.dosyaAc` bu düzeni bekler). */
  readonly satir: number;
  readonly sutun: number;
}

/** Ayrışmış ağaçtaki bütün DurumKaydı düğümlerini kaynak sırasıyla toplar; toplayıcı süzmez. */
export function durumKayitlariniTopla(bildirimler: readonly Dugum[]): DurumDugumu[] {
  const kayitlar: DurumDugumu[] = [];
  const gez = (d: Dugum): void => {
    if (d.ad === DURUM_KAYDI_TIPI) {
      kayitlar.push({
        kod: alanMetni(d, "kod"),
        tarih: alanMetni(d, "tarih"),
        oturum: alanMetni(d, "oturum"),
        neredeyiz: alanMetni(d, "neredeyiz"),
        sıradaki: alanMetni(d, "sıradaki"),
        satir: d.satir,
        sutun: d.sutun,
      });
    }
    for (const c of d.cocuklar) gez(c);
  };
  for (const b of bildirimler) gez(b);
  return kayitlar;
}

/** Yüzeyde tek bir satır: hangi Projenin, hangi dosyadaki durum kaydı. */
export interface DurumSatiri {
  readonly proje: ProjeKimligi;
  readonly dosya: string;
  readonly durum: DurumDugumu;
}

/**
 * Sıralama anahtarı olarak tarih. Yalnız kanonik biçim (`YYYY-AA-GG`) anahtar
 * olur; başka biçimde yazılmış ya da hiç yazılmamış tarih boş anahtar alır ve
 * kayıt listenin sonuna düşer. Biçimi bozuk bir tarihin yeni sayılıp en üste
 * çıkması, yüzeyin tek vaadini bozardı.
 */
function tarihAnahtari(tarih: string): string {
  const t = tarih.trim();
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : "";
}

function oturumSayisi(oturum: string): number {
  const n = Number(oturum.trim());
  return Number.isFinite(n) ? n : 0;
}

/**
 * Kayıtları en yeniden eskiye dizer: önce tarih, tarih eşitse oturum numarası
 * (ikisi de büyükten küçüğe), sonra Proje adı, dosya ve kaynak satırı. Son üç
 * ölçüt yalnız sırayı kararlı kılar; aynı girdi her turda aynı sırayı verir.
 */
export function durumlariSirala(kayitlar: readonly DurumSatiri[]): DurumSatiri[] {
  return [...kayitlar].sort((a, b) => {
    const ta = tarihAnahtari(a.durum.tarih);
    const tb = tarihAnahtari(b.durum.tarih);
    if (ta !== tb) return ta < tb ? 1 : -1;
    return oturumSayisi(b.durum.oturum) - oturumSayisi(a.durum.oturum)
      || a.proje.ad.localeCompare(b.proje.ad, "tr")
      || a.dosya.localeCompare(b.dosya, "tr")
      || a.durum.satir - b.durum.satir;
  });
}

const yolParcalari = (dosya: string): string[] => dosya.split(/[\\/]/).filter(Boolean);

/** Kayıt dosyasının kökü: `.sar` uzantısı ve `durum_devir` soneki düşer; geriye bir şey kalmazsa dosyanın adı kalır. */
function kayitKoku(dosya: string): string {
  const ad = yolParcalari(dosya).at(-1) ?? "";
  const govde = ad.replace(/\.sar$/, "");
  return govde.replace(/_?durum_devir$/, "") || govde;
}

/**
 * Aynı adı taşıyan satırların ayırt edici eki; dizi girdiyle aynı sıradadır ve adı tekil olan satırın eki boştur.
 *
 * ÖLÇÜLMÜŞ GEREKSİNİM (2026-12-19 çatı ölçümü). Kimlik, Projenin adı ve kodu ile kurulur ve iki ayrı ofiste
 * aynı adı ve aynı kodu taşıyan iki Proje bulunabilir; bir Proje de ana kaydının yanında bir Blok kaydı
 * taşıyabilir. İki durumda da yüzey iki özdeş satır basıyordu. Ek yalnız dosya yolundan türer, yeni bir
 * çözümleme yapılmaz: satırların klasörlerinin ilk ayrıştığı kademe bulunur. Bütün satırlar o kademede bir
 * klasör taşıyorsa ek o klasörün adıdır (ofisler); bir satırın klasörü ötekinin içindeyse içteki satırın eki
 * kayıt dosyasının köküdür ve dıştaki ana kayıt eksiz kalır. Ekten sonra da çakışan satırlara kayıt kökü eklenir.
 */
export function ayirtEdiciEkler(kayitlar: readonly DurumSatiri[]): string[] {
  const ekler = kayitlar.map(() => "");
  const gruplar = new Map<string, number[]>();
  kayitlar.forEach((k, i) => { gruplar.set(k.proje.ad, [...(gruplar.get(k.proje.ad) ?? []), i]); });
  for (const sira of gruplar.values()) {
    if (sira.length < 2) continue;
    const klasorler = sira.map((i) => yolParcalari(kayitlar[i]!.dosya).slice(0, -1));
    const enKisa = Math.min(...klasorler.map((k) => k.length));
    let kademe = 0;
    while (kademe < enKisa && klasorler.every((k) => k[kademe] === klasorler[0]![kademe])) kademe += 1;
    const hepsiKlasorlu = klasorler.every((k) => k.length > kademe);
    sira.forEach((i, j) => {
      if (hepsiKlasorlu) ekler[i] = klasorler[j]![kademe]!;
      else if (klasorler[j]!.length > kademe) ekler[i] = kayitKoku(kayitlar[i]!.dosya);
    });
    const etiketler = sira.map((i) => `${kayitlar[i]!.proje.ad}·${ekler[i]}`);
    sira.forEach((i, j) => {
      if (etiketler.indexOf(etiketler[j]!) !== etiketler.lastIndexOf(etiketler[j]!)) {
        ekler[i] = [ekler[i], kayitKoku(kayitlar[i]!.dosya)].filter(Boolean).join(" · ");
      }
    });
  }
  return ekler;
}

/** Bir durum satırının yüzeyde nasıl görüneceğinin SAF tarifi (Fikir satırının `fikirGorunumu` kardeşi). */
export interface DurumGorunumu {
  /** Basılan etiket: Projenin adı; ad başka bir satırla çakışıyorsa ayırt edici ekiyle. */
  readonly etiket: string;
  /** Gri açıklama: kaydın tarihi ve sıradaki iş. */
  readonly aciklama: string;
  readonly ipucu: string;
  readonly dosya: string;
  readonly satir: number;
}

/** Kaydı yüzey satırına çevirir: metin katalogdan, olgu düğümden gelir; `ek` ayirtEdiciEkler'den gelir. */
export function durumGorunumu(kayit: DurumSatiri, ek = ""): DurumGorunumu {
  const d = kayit.durum;
  return {
    etiket: ek ? `${kayit.proje.ad} · ${ek}` : kayit.proje.ad,
    aciklama: durumAciklamasi(d.tarih, d.sıradaki),
    ipucu: durumIpucu({
      proje: kayit.proje.ad, kod: d.kod, tarih: d.tarih, oturum: d.oturum,
      neredeyiz: d.neredeyiz, sıradaki: d.sıradaki, dosya: kayit.dosya, satir: d.satir,
    }),
    dosya: kayit.dosya,
    satir: d.satir,
  };
}

/**
 * Görünür içeriğin kimliği: iki yerleşimin aynı olup olmadığını ölçer ve yinelenen
 * çizimi sıfırda tutar. Yüzeyin bastığı her alan ize girer; sıra da izin parçasıdır.
 */
export function durumParmakIzi(kayitlar: readonly DurumSatiri[]): string {
  return kayitlar
    .map((k) => [
      k.proje.kod, k.proje.ad, k.dosya, k.durum.satir, k.durum.kod,
      k.durum.tarih, k.durum.oturum, k.durum.neredeyiz, k.durum.sıradaki,
    ].join("|"))
    .join(";");
}
