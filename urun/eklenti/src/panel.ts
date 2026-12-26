// ═══════════════════════════════════════════════════════════════════════════
// panel.ts — 🧭 SARMAL PANELİ (vscode kabuğu · Founder 2026-10-21 bağlayıcı çizim)
//
//   Etkinlik çubuğundaki Sarmal kabı TEK bir webview görünümü taşır
//   (`sarmalPanel`). VS Code kapta birden çok görünüm varken her görünüme kendi
//   başlığını koyar ve webview'in altında boşluk bırakır; Founder bunu iki kez
//   reddetti. Kapta her an yalnız bir görünüm görünür, böylece görünüm başlığı kap
//   başlığıyla birleşir ve webview bütün yüksekliği kaplar.
//
//   Bu kabuk karar vermez ve veri üretmez. Veri, mevcut sağlayıcılardan gelir:
//   Yol Haritası ağacı, Mini Graf çizicileri, Tren özeti ve Makinist ağacı (onay,
//   hatırlatıcı, gözlem, fikir). Gözlemler ve Ayarlar sekmeleri (OZK-13) bugün yalnız
//   boş durum cümlesi taşır; içerikleri sonraki Adımların işidir. Sağlayıcıların
//   `getChildren` ve `getTreeItem` yüzleri olduğu gibi okunur (panel-cekirdek.ts); kabuk
//   yalnız ileti köprüsüdür:
//   sekme seçimi, aç-kapa, tıklama, kutucuk ve satır eylemleri.
//
//   Çizim kuralları:
//     · BEŞ SEKMENİN BÖLÜMÜ WEBVIEW'DE HAZIR DURUR (PNL-A18 · Founder 2026-10-28 ekran
//       kaydı). Sekme geçişi webview'in kendi içinde, eklentiye gidip gelen bir yanıt
//       beklemeden yapılır; eklenti seçimi yalnız haber olarak alır. Eskiden yalnız seçili
//       sekmenin içeriği çiziliyor ve sekme değişince eklentiden yeni bölüm isteniyordu;
//       eklenti denetim turunun bölünmez bloğundayken vurgu yeni sekmeye geçiyor, içerik
//       eski sekmede kalıyor ya da gecikmiş bir bölüm iletisi başka sekmenin yerine
//       çiziliyordu. Bugün her güncelleme kendi sekmesinin kabına yazılır ve seçili sekme
//       ne olursa olsun bütün bölümler güncel tutulur.
//     · SEÇİLİ SEKMENİN TEK KAYNAĞI bu paneldeki `sekme` alanıdır ve tek yazım yolu
//       `sekmeyiYaz`dır. Bölüm yuvası (bolum-yuvasi.ts) yerleşik seçimi kendi saklamaz,
//       buradan okur; webview ise eklentinin seçtirdiği sekmeyi, eklentiye henüz ulaşmamış
//       daha yeni bir kullanıcı geçişi yoksa uygular (panel-betik.ts geçiş sayacı).
//     · Veri değişince yalnız ilgili parça yeniden çizilir (ağaç · Mini Graf · Tren ·
//       Makinist); yalnız bir satırı ilgilendiren değişim (aktif varlık nabzı)
//       tek satır yamasıdır. Görünmeyen panel hiçbir şey çizmez, görününce yetişir.
//     · DAL AÇMA EKLENTİYİ BEKLEMEZ (PNL-A27). Kapalı dalların çocukları da üretilir ve
//       webview'e çizilmeyen bir şablon içinde gider; dal webview'de anında açılıp kapanır
//       ve eklentiye yalnız haber gider (sayaçlı, PNL-A18'in sekme deseni). Eklentinin
//       sonraki güncellemesi o haberi henüz görmemişse webview kullanıcının açtığı ya da
//       kapattığı dalı yeniden uygular. Yalnız görünen satırlar DOM'da düzen alır.
//     · Açık-kapalı tercihleri workspaceState'te kalıcıdır. Sekme seçimi KALICI
//       DEĞİLDİR: her açılış sıranın İLK sekmesiyle başlar (PNL-A03; PNL-A23'ten önce
//       bu sekme her zaman Ray'di). Önceki sürümler seçimi
//       workspaceState'e yazıp açılışta okuyordu; pencere yeniden yüklenince panel son
//       sekmeyle (ör. Makinist) açılıyor, oysa bölüm yuvası (bolum-yuvasi.ts) her
//       açılışı Ray'le başlatıyordu ve iki seçim birbirini tutmuyordu. Seçim oturum
//       boyunca bellekte korunur, çünkü görünüm gizlenince de sağlayıcı yaşar.
//     · SEKME SIRASI KULLANICI AYARINDADIR (PNL-A23 · OZK-14 DÖRDÜNCÜSÜ). Beş sekme
//       sürüklenerek ya da Alt+Sol/Sağ ile yeniden sıralanır; webview yeni sırayı
//       iletir ve eklenti onu `sarmal.sekmeSirasi` kullanıcı ayarına yazar. Sıra
//       seçimden ayrıdır: sırayı değiştirmek seçili sekmeyi değiştirmez. Ayar yoksa
//       paketin varsayılan sırası (package.json) uygulanır; bozuk ya da eksik değer
//       `sekmeSirasiNormalle` ile varsayılana tamamlanır. Ayar başka bir yoldan
//       değişirse (varsayılana döndürme komutu, ayar dosyası, başka pencere) yeni sıra
//       webview'e iletilir ve şerit yeniden dizilir; belge yeniden yazılmaz.
//     · Yol Haritası bölümü her açılışta açık başlar; kullanıcının Mini Graf katlaması
//       kalıcıdır.
//     · Panelden tıklanan her satır dosyayı editörde ilgili satırda açar ve odak panelde
//       kalır (OZK-13): dosya açan satır komutları odağı bırakma seçeneğiyle çağrılır.
//     · ONAY KARARI PANELİN İÇİNDE VERİLİR (OZK-13 · PNL-A07): Onaylar düğümündeki kapı
//       satırına tıklayınca kaynak açılır ve kapının karar kademesi (gerekçe kutusu, üç
//       eylem) satırın hemen altında çizilir. Aynı anda yalnız bir kapı açıktır. Kademe
//       onay defterinden (onay-paneli.ts) gelir; eylemler aynı deftere iletilir ve diske
//       yazan yol değişmez.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { logoCoz, logoVeriAdresi, type Bina } from "../../cekirdek/src/bina.ts";   // PNL-A31: logonun güvenlik kararı motorla aynı
import type { BinaBasligi } from "./bina-gorunum.ts";
import { join } from "node:path";
import {
  type SekmeBolumu,
  BOLUMLER, EYLEM_KOMUTLARI, IkonDefteri, SEKMELER, bolumAnahtari, ayarlarGorunumHtml, binaKokunuAyir, binaTepesiIcerik, grafKomutu, grafParcasi, makinistBolumuHtml, makinistGorunumNormalle, ogeKimligiBul, panelHtml, rayBolumuHtml, satirEylemleri, satirHtml,
  ayniSira, gorunurSatirlar, kacir, satirKur, satirlarHtml, satirlariUret, sekmeNormalle, sekmeSirasiNormalle, sinyallerBolumuHtml, trenBolumuHtml,
  type AgacKaynagi, type AgacOgesi, type BolumKimligi, type IkonSonucu, type SekmeKimligi, type SekmeSimgeleri,
  type UretilenSatir, type UretimSecenekleri, type PanelSatiri, BINA_TEPESI_KIMLIGI,
} from "./panel-cekirdek.ts";
import { BAGLAM } from "./bolum-cekirdek.ts";
import { HATIRLATICI_GERI_ALMA_MS } from "./yuzey-cekirdek.ts";
import { PANEL_METINLERI } from "./yuzey-metinleri.ts";
import { trenGitKonumu, trenSemaGorunumNormalle, trenSemaHtml, TREN_SEMA_GORUNUMLERI, type TrenSemaGorunumu } from "./tren-gorunum.ts";
import { GORUNUM_AYARI, GORUNUMLER, gorunumNormalle } from "./minigraf-gorunum.ts";

/**
 * 🏢 PNL-A31: binanın tepesi. Logo dosyası çekirdeğin `logoCoz` kararından geçer (kök dışı, SVG olmayan,
 * betik ya da dış kaynak taşıyan logo gösterilmez; tanısını motor `geçersiz-logo` olarak verir) ve
 * gösterilebilirse veri adresine çevrilir. Dosya en çok `LOGO_EN_BUYUK` bayttır, okuma bu yüzden ucuzdur.
 */
export function binaBasligiKur(bina: Bina | undefined): BinaBasligi | undefined {
  if (!bina) return undefined;
  if (!bina.logo) return { ad: bina.ad };
  const sonuc = logoCoz(bina.kokDizin, bina.logo.yol,
    (y) => { try { return statSync(y).isFile() ? readFileSync(y, "utf8") : undefined; } catch { return undefined; } },
    (y) => realpathSync(y));
  return sonuc.tur === "svg" ? { ad: bina.ad, logo: logoVeriAdresi(sonuc.svg) } : { ad: bina.ad };
}

/** Tren şirket şemasının görünüm ayarı (PNL-A11 · PNL-A10): `sarmal.trenSemaGorunum`. */
export const TREN_SEMA_GORUNUM_AYARI = "trenSemaGorunum";
/** Makinist satır yüksekliği (PNL-A10): `sarmal.makinistGorunum`. */
export const MAKINIST_GORUNUM_AYARI = "makinistGorunum";
/** Ayardaki görünüm; bilinmeyen ya da bozuk değer varsayılana (şeritler) düşer. */
function trenSemaGorunumOku(): TrenSemaGorunumu {
  return trenSemaGorunumNormalle(vscode.workspace.getConfiguration("sarmal").get<unknown>(TREN_SEMA_GORUNUM_AYARI));
}

function makinistGorunumOku() {
  return makinistGorunumNormalle(vscode.workspace.getConfiguration("sarmal").get<unknown>(MAKINIST_GORUNUM_AYARI));
}
import type { TrenYuvasi } from "./tren-yuvasi.ts";
import { dekorCoz } from "./yol-dekor.ts";
import { SEKME_SIMGE_KAYNAKLARI } from "./simge-cizelgesi.ts";
import { MAKINIST_METINLERI } from "./yuzey-metinleri.ts";
import { ONAY_ILETILERI } from "./onay-paneli.ts";
import type { PanelMesaji } from "./onay-govde.ts";
import { panelRozeti, SINYALLER_ODAK_KOMUTU } from "./yuzey-cekirdek.ts";
import type { DosyaAcSecenegi, PanelBagi, YolHaritasiYuzu } from "./yolharitasi.ts";
import type { Tren } from "./tren.ts";
import type { MakinistAgaci } from "./makinist.ts";
import type { SinyallerAgaci } from "./sinyaller.ts";
import { acilToplami, adaGoreSay, dokulur, paylariBirlestir, type AcilSayilar, type SayiKapsami } from "./kapsam-sayaci.ts";
import { isaretSay, sinyalleriDagit } from "./ray-sinyalleri.ts";
import { sonTurGoruntusu } from "./tur-goruntusu.ts";
import type { SinyalSatiri } from "./sinyaller-cekirdek.ts";
import type { Dugum } from "../../cekirdek/src/sozdizim.ts";

/** Kabın tek görünümü. */
export const GORUNUS_PANEL = "sarmalPanel";
/** Alt paneldeki Sinyaller görünümü: soldaki Sinyaller bölümünün aynı çizimi. */
export const GORUNUS_SINYAL_ALT = "sarmalSinyalAlt";
/** Alt paneldeki Makinist görünümü (Onaylar, Hatırlatıcılar, Fikirler): soldaki Makinist bölümünün aynı çizimi. */
export const GORUNUS_MAKINIST_ALT = "sarmalMakinistAlt";
/** Editör sekmesindeki panelin webview türü; sekme pencere yeniden yüklenince bu adla geri gelir. */
export const PANEL_SEKMESI_TURU = "sarmalPanelSekmesi";
/** Paneli editör sekmesinde açan komut (komut paletinde). */
export const PANEL_SEKMEDE_KOMUTU = "sarmal.panelSekmede";
/** `sarmal.dosyaAc` seçeneği: panelden açılan dosya editörde açılır, odak panelde kalır (OZK-13). */
const ODAK_PANELDE: DosyaAcSecenegi = { odakPanelde: true };

/**
 * Panelden tıklanan satırın komut argümanları (OZK-13: "panelden tıklanan her satır dosyayı editörde
 * ilgili satırda açar ve odak panelde kalır"). Dosya açan iki komut odağı bırakma seçeneğini alır:
 * `sarmal.dosyaAc` üçüncü argümanla, `vscode.open` seçenek nesnesindeki `preserveFocus` ile. Öteki
 * komutlar olduğu gibi çalışır.
 */
export function odakPaneldeArgumanlar(komut: string, argumanlar: readonly unknown[]): unknown[] {
  if (komut === "sarmal.dosyaAc" && argumanlar.length === 2) return [...argumanlar, ODAK_PANELDE];
  if (komut === "vscode.open" && argumanlar.length >= 1) {
    const secenek = argumanlar[1] && typeof argumanlar[1] === "object" ? argumanlar[1] : {};
    return [argumanlar[0], { ...secenek, preserveFocus: true }, ...argumanlar.slice(2)];
  }
  return [...argumanlar];
}
/** Seçili sekmenin bağlam anahtarı: başlık eylemleri (Yenile · Ray değiştir · Mini Graf görünümü) bunu okur. */
export const BAGLAM_SEKME = BAGLAM.panelSekme;
/** Kardeş Tren eklentisi bu komutu kaydeder; varlığı kardeşin varlığıdır. */
export const TREN_KARDES_KOMUTU = "sarmal.tren.kardesAc";

const ACIK_ANAHTARI = "sarmal.panel.acik";
const ACIK_USTU = 800;
/** Veri değişimlerinin birleştirildiği bekleme; nabız ve tur yayını art arda gelebilir. */
const GECIKME_MS = 120;

type Kaynak = "ray" | "tren" | "makinist" | "sinyaller";
/** Makinist ağacının Onaylar düğümünün satır kimliği (kapılar bu düğümün altında durur). */
const ONAYLAR_DUGUMU = "makinist/makinist.onaylar";
const KIMLIK_PARCASI: Readonly<Record<Kaynak, string>> = { ray: "agac", tren: "tren-agac", makinist: "makinist-agac", sinyaller: "sinyaller-agac" };
/** Sinyaller sağlayıcısı verilmediğinde (sınama ve görsel kontrol kurulumu) sekme boş ağaç çizer. */
const BOS_KAYNAK: AgacKaynagi = { getChildren: () => [], getTreeItem: () => new vscode.TreeItem("") } as unknown as AgacKaynagi;
/** Ağaç kaynağı olan sekme mi? Gözlemler ve Ayarlar bugün ağaç taşımaz. */
const kaynakMi = (s: SekmeKimligi): s is Kaynak => s in KIMLIK_PARCASI;

export interface PanelGirdileri {
  yol: YolHaritasiYuzu;
  tren: Tren;
  makinist: MakinistAgaci;
  /** Sinyaller sekmesinin ağacı (PNL-A09); verilmezse sekme boş durum cümlesini gösterir. */
  sinyaller?: SinyallerAgaci;
  /**
   * Sayının kapsamı (PNL-A08): dış rozetin ipucu kapsamı adıyla yazar ve çatıda proje proje döker.
   * `projeAdi` bir kapı dosyasının hangi Projeye ait olduğunu söyler. Verilmezse ipucu kapsam yazmaz.
   */
  kapsam?: { oku(): SayiKapsami | undefined; projeAdi(dosya: string): string };
  /** Kardeş eklentinin Canlı görünümünün yuvası (PNL-A13); verilmezse Tren yalnız açık yüzünü gösterir. */
  trenYuvasi?: TrenYuvasi;
}

/** Nöbetin okuduğu salt okur ölçüm. */
export interface PanelOlcumleri {
  sekme: SekmeKimligi;
  /** Şeridin sekme sırası (PNL-A23): son belgenin ve son sıra iletisinin kullandığı sıra. */
  sekmeSirasi: readonly SekmeKimligi[];
  /** Webview'den gelen sıra iletilerinden kaç tanesinin ayara yazıldığı (değişmeyen sıra yazılmaz). */
  siraYazimi: number;
  /** Son çizimde DOM'a basılan satır sayısı (seçili sekme). */
  satirSayisi: number;
  /** Tam belge ve parça iletisi sayısı. */
  belge: number;
  parca: number;
  yama: number;
  kardesVar: boolean;
  /** Tren Canlı yuvası (PNL-A13): kayıt var mı, webview'de seçili görünüm ve kardeşe bildirilen görünürlük. */
  trenCanli: { var: boolean; gorunum: "plan" | "canli"; gorunur: boolean };
  /** Tren şirket şemasının ayardaki görünümü (PNL-A11). */
  trenSemaGorunum: TrenSemaGorunumu;
  /** Mini Graf'ın kaç kez üretildiği, son üretimlerin sebepleri ve son üretimin görünümü (PNL-A05 nöbeti). */
  grafCizim: number;
  grafSebepler: readonly string[];
  grafGorunum: string;
  /** Webview'e en son gönderilen Mini Graf çiziminde dosyaya götüren ilk bağın hedefi. */
  grafIlkBag?: { dosya: string; satir: number };
  /** Webview betiğinin kaç kez yüklendiğini bildirdiği ('hazir' iletisi). */
  hazir: number;
  /** Son Makinist çiziminde karar kademesinin altına basıldığı kapı satırının kimliği (PNL-A07). */
  onayKademesi?: string;
  /** Onay defterinde karar kademesi açık kapı (PNL-A07). */
  onayAcik?: { dosya: string; kod: string };
  /** Sinyaller sekmesinin bant sayıları ve son çizimde DOM'a basılan tanı satırı sayısı (PNL-A09). */
  sinyaller?: {
    dur: number; dikkat: number; bilgi: number; toplam: number; bantsiz: number;
    /** Hatırlatıcılar yüzeyine yönlendiği için Sinyaller'e girmeyen kayıt sayısı (YUZ-3.3). */
    hatirlatici: number;
    /** Çizilen tanı satırı sayısı; bütün bantlar açıkken `toplam`a eşittir. */
    cizilenSatir: number;
    /** Çizilen tanı satırlarının işaret ettiği farklı kayıt sayısı; bir kayıt iki kez çizilirse `cizilenSatir`dan küçük kalır. */
    tekilKayit: number;
  };
  /** Dış Sarmal rozetinin son yazımı (PNL-A08): değer, ipucu ve üç acil parça. */
  rozet?: { deger: number; ipucu: string } & AcilSayilar;
  /** Son Ray çiziminde işaret taşıyan satırlar (PNL-A21): kendi tanıları ve alt ağacın toplamı. */
  raySinyalleri: Record<string, NonNullable<UretilenSatir["satir"]["sinyal"]>>;
  /** Son işaret tıklamasının Sinyaller'de seçtiği satırlar (PNL-A21). */
  sinyalSecimi: readonly string[];
}

/**
 * Yalnız sınama kipinde (`ExtensionMode.Test`) kaydedilen komut. Gerçek VS Code süiti webview'in
 * içine ulaşamaz; bu komut panelin betiğine Mini Graf düğümüne tıklatır, webview'den gelmiş gibi
 * bir iletiyi işler ya da Ray ağacının satırlarını verir. Kurulu eklentide kayıtlı değildir.
 */
export const SINAMA_KOMUTU = "sarmal.sinama.panel";

/** Sekme sırasının kullanıcı ayarı (PNL-A23); `sarmal` bölümünün altındaki adı. */
export const SEKME_SIRASI_AYARI = "sekmeSirasi";
/** Sekme sırasını paketin varsayılanına döndüren komut (komut paletinde). */
export const SEKME_SIRASI_SIFIRLA_KOMUTU = "sarmal.sekmeSirasiniSifirla";

/**
 * Kullanıcının sekme sırası: kullanıcı ayarı, yoksa paketin varsayılanı; ikisi de `sekmeSirasiNormalle`
 * süzgecinden geçer. Paketin varsayılanı package.json katkısındaki `default` değeridir (tek kaynak).
 */
export function sekmeSirasiOku(): SekmeKimligi[] {
  const ayar = vscode.workspace.getConfiguration("sarmal");
  const i = typeof ayar.inspect === "function" ? ayar.inspect<unknown>(SEKME_SIRASI_AYARI) : undefined;
  return sekmeSirasiNormalle(i?.globalValue ?? i?.defaultValue, i?.defaultValue);
}

export interface SarmalPaneliYuzu {
  sekmeSec(s: SekmeKimligi): Promise<void>;
  /** Seçili sekme: yerleşik bölüm seçiminin tek kaynağı (PNL-A18). */
  readonly seciliSekme: SekmeKimligi;
  /** Seçili sekme her yazıldığında (değişmese de) ateşlenir; bölüm yuvası seçimini buradan yansıtır. */
  readonly onSekmeSecildi: vscode.Event<SekmeKimligi>;
  gorunurMu(): boolean;
  diliTazele(): void;
  olcumler(): PanelOlcumleri;
  /** Dış rozeti yeniden yazar (PNL-A08): sayılar aynı kalsa da kapsam değişince ipucu tazelenir. */
  rozetiTazele(): void;
}

/** Alt paneldeki Makinist görünümleri: onay yüzeyi tazelendiğinde onlar da yeniden çizilir. */
const ALT_MAKINISTLER = new Set<{ onayYuzuTazele(odakNot?: string): void }>();

/** Panelin çizildiği yüz: kenar çubuğu görünümü, alt panel görünümü ya da editör sekmesi. */
interface PanelYuzu {
  readonly webview: vscode.Webview;
  readonly visible: boolean;
  badge?: vscode.ViewBadge | undefined;
  readonly onDidChangeVisibility: vscode.Event<unknown>;
}

/** Tren Canlı yuvasını şu an gösteren paneller; kardeşe en az biri gösterdiği sürece görünür denir. */
const CANLI_GOSTERENLER = new WeakMap<TrenYuvasi, Set<object>>();

class SarmalPaneli implements vscode.WebviewViewProvider, PanelBagi, SarmalPaneliYuzu {
  private gorunum?: PanelYuzu;
  /** Editör sekmesi (yalnız `sekme` kipinde); kapatılınca silinir. */
  private editorSekmesi?: vscode.WebviewPanel;
  /** Soldaki panelin editör sekmesindeki eşi: sol panel görünmezken seçim ve odak istekleri ona gider. */
  vekil?: SarmalPaneli;
  private sekme: SekmeKimligi;
  private acik: Record<string, boolean>;
  private kirli = false;
  private kardesVar = false;
  private sonBos = false;
  private sonGraf = "";
  /**
   * 🏢 PNL-A31: Ray sekmesinin tepesindeki bina başlığının son çizimi; tanımsızsa tepe yoktur. Ağaç
   * parçası tazelendiğinde başlık da kendi parçasıyla (`bina-tepe`) güncellenir, tepe doğup kaybolursa
   * bölümün tamamı gönderilir.
   */
  private sonTepe: string | undefined;
  /** Son Ray çiziminde tepeye taşınan kök satırı. */
  private rayTepeSatiri: UretilenSatir | undefined;
  /**
   * Webview'deki Mini Graf son gönderilen çizimden yalnız betiğin taşıdığı seçim işaretiyle mi ayrılıyor
   * (PNL-A05)? Öyleyse bir sonraki çizim aynı olsa da gönderilir. Son gönderilen çizim bunun için
   * silinmez, çünkü bir sonraki satır tıklaması düğümün bağını o çizimde arar (PNL-A14 ölçümü).
   */
  private grafIsaretli = false;
  private readonly harita = new Map<string, { kaynak: Kaynak; u: UretilenSatir }>();
  private readonly ogeKimligi = new Map<unknown, string>();
  /** Son çizimde görünen satırlar (bütün ataları açık olanlar). */
  private readonly sonSatirlar: Record<Kaynak, UretilenSatir[]> = { ray: [], tren: [], makinist: [], sinyaller: [] };
  /** 🌳 PNL-A27: son çizimin bütün satırları (kapalı dalların altı dahil), derinlik öncelikli. */
  private readonly tumSatirlar: Record<Kaynak, UretilenSatir[]> = { ray: [], tren: [], makinist: [], sinyaller: [] };
  /** 🌳 PNL-A27: eklentinin işlediği son yerel dal geçişinin sayacı (webview'deki dal sayacının karşılığı). */
  private gorulenGec = 0;
  private readonly zamanlayicilar = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly dosyaOnbellegi = new Map<string, string | undefined>();
  private sayac = { belge: 0, parca: 0, yama: 0 };
  private hazirSayisi = 0;
  private sonKademe?: string;
  /** Eklentinin işlediği son kullanıcı sekme geçişinin sayacı (webview'deki geçiş sayacının karşılığı). */
  private gorulenGecis = 0;
  private readonly sekmeSecildi = new vscode.EventEmitter<SekmeKimligi>();
  readonly onSekmeSecildi = this.sekmeSecildi.event;
  /** Sınama kipinde webview'in sekme dizisi raporu (PNL-A18 nöbeti). */
  private sinamaRaporu?: unknown;
  /** Tren sekmesinde webview'in bildirdiği görünüm (PNL-A13); kayıt düşünce Plan'a döner. */
  private trenGorunumu: "plan" | "canli" = "plan";
  /** Şeridin bugünkü sekme sırası (PNL-A23); ayardan okunur ve ayar değişince tazelenir. */
  private sira: SekmeKimligi[];
  private siraYazimi = 0;

  /** Dal açıklığının saklandığı anahtar; alttaki Sinyaller görünümü kendi anahtarını kullanır. */
  private readonly acikAnahtari: string;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly g: PanelGirdileri,
    /**
     * `tam` soldaki paneldir. `sekme` aynı panelin editör sekmesindeki eşidir: beş bölümün tamamını çizer,
     * sekme bağlamına ve dış rozete dokunmaz. `sinyaller` ve `makinist` alt paneldeki tek bölümlü görünümlerdir.
     */
    private readonly kip: "tam" | "sekme" | "sinyaller" | "makinist" = "tam",
  ) {
    // Her açılış sıranın ilk sekmesiyle başlar; önceki oturumun sekmesi okunmaz (başlıktaki çizim kuralı).
    this.sira = sekmeSirasiOku();
    this.sekme = this.tekBolum ?? this.sira[0]!;
    this.acikAnahtari = kip === "tam" ? ACIK_ANAHTARI : `${ACIK_ANAHTARI}.alt.${kip}`;
    this.acik = { ...(context.workspaceState.get<Record<string, boolean>>(this.acikAnahtari) ?? {}) };
    // Yol Haritası açık başlar (PNL-A03); oturum içindeki katlama yine korunur.
    delete this.acik[bolumAnahtari("agac")];
    const abone = (d: vscode.Disposable | { dispose(): unknown }): void => { context.subscriptions.push(d as vscode.Disposable); };
    if (this.tekBolum) {
      // Alttaki görünüm yalnız kendi bölümünü dinler; sekme bağlamına ve dış rozete dokunmaz.
      if (kip === "sinyaller" && g.sinyaller) abone(g.sinyaller.onDidChangeTreeData(() => this.zamanla("sinyaller", () => this.agacTazele("sinyaller"))));
      if (kip === "makinist") {
        ALT_MAKINISTLER.add(this);
        abone({ dispose: () => { ALT_MAKINISTLER.delete(this); } });
        abone(g.makinist.onDidChangeTreeData(() => this.zamanla("makinist", () => this.agacTazele("makinist"))));
        abone(vscode.workspace.onDidChangeConfiguration((e) => {
          if (e.affectsConfiguration(`sarmal.${MAKINIST_GORUNUM_AYARI}`)) this.yaz({ tip: "makinistGorunum", ad: makinistGorunumOku() });
        }));
      }
      abone(this.sekmeSecildi);
      abone({ dispose: () => { for (const z of this.zamanlayicilar.values()) clearTimeout(z); this.zamanlayicilar.clear(); } });
      return;
    }
    // Yol Haritası: öğe hedefli olay (nabız) tek satır yamasıdır, öğesiz olay ağacın tazelenmesidir.
    abone(g.yol.saglayici.onDidChangeTreeData((e) => {
      if (e === undefined || e === null) this.zamanla("ray", () => this.agacTazele("ray"));
      else this.satirYama("ray", e);
    }));
    abone(g.yol.miniGraf.onDegisti(() => this.zamanla("graf", () => this.grafCiz())));
    abone(g.tren.onDidChangeTreeData(() => { this.kardesiYokla(); this.zamanla("tren", () => this.agacTazele("tren")); }));
    // PNL-A13: kayıt değişince Tren bölümü yeniden çizilir; gövde değişince yalnız Canlı kabı yazılır.
    if (g.trenYuvasi) abone(g.trenYuvasi.degisti((tur) => {
      if (tur === "kayit") {
        if (!g.trenYuvasi!.canliVar()) this.trenGorunumu = "plan";
        this.canliGorunurlukYaz();
        this.zamanla("tren", () => this.agacTazele("tren"));
      } else this.yaz({ tip: "trenCanli", html: g.trenYuvasi!.canliHtml() });
    }));
    abone(this.sekmeSecildi);
    if (g.sinyaller) abone(g.sinyaller.onDidChangeTreeData(() => {
      this.rozetiYaz();
      this.zamanla("sinyaller", () => this.agacTazele("sinyaller"));
      // PNL-A21: Ray satırlarının Dur ve Dikkat işareti Sinyaller'in kayıtlarından gelir; işaretler değiştiyse Ray çizilir.
      if (this.raySinyalDagilimi().iz !== this.sonRaySinyalIzi) this.zamanla("ray", () => this.agacTazele("ray"));
    }));
    abone(g.makinist.onDidChangeTreeData(() => {
      this.rozetiYaz();
      this.zamanla("makinist", () => this.agacTazele("makinist"));
    }));
    abone(vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("sarmal.miniGraf")) this.zamanla("bolum", () => this.bolumGonder("ray"));
      if (e.affectsConfiguration(`sarmal.${SEKME_SIRASI_AYARI}`)) this.siraTazele();
      // PNL-A11: görünüm değişince içerik yeniden üretilmez; webview'e yalnız görünümün adı gider.
      if (e.affectsConfiguration(`sarmal.${TREN_SEMA_GORUNUM_AYARI}`)) this.yaz({ tip: "trenSemaGorunum", ad: trenSemaGorunumOku() });
      if (e.affectsConfiguration(`sarmal.${MAKINIST_GORUNUM_AYARI}`)) this.yaz({ tip: "makinistGorunum", ad: makinistGorunumOku() });
      if (e.affectsConfiguration(`sarmal.${GORUNUM_AYARI}`)) this.yaz({ tip: "miniGrafGorunum", ad: gorunumNormalle(vscode.workspace.getConfiguration("sarmal").get(GORUNUM_AYARI)) });
    }));
    abone(vscode.extensions.onDidChange(() => this.kardesiYokla()));
    abone({ dispose: () => { for (const z of this.zamanlayicilar.values()) clearTimeout(z); this.zamanlayicilar.clear(); } });
    this.kardesiYokla();
    if (kip === "sekme") {
      ALT_MAKINISTLER.add(this);
      abone({ dispose: () => { ALT_MAKINISTLER.delete(this); } });
      return;
    }
    void this.sekmeBaglami();
    g.yol.panelBagla(this);
    // Onay kararının yüzeyi bu paneldir (PNL-A07); defter kademe değişince ya da bir kapı gösterilince buraya döner.
    g.makinist.onay?.yuzeyBagla({ tazele: (odakNot) => this.onayTazele(odakNot), goster: () => this.onayGoster() });
    if (context.extensionMode === vscode.ExtensionMode.Test) {
      abone(vscode.commands.registerCommand(SINAMA_KOMUTU, (e: unknown) => this.sinamaEylemi(e)));
    }
  }

  // ── Görünüm ────────────────────────────────────────────────────────────────

  /** Alt paneldeki görünümün tek bölümü; bütün bölümleri çizen kiplerde tanımsızdır. */
  private get tekBolum(): "sinyaller" | "makinist" | undefined {
    return this.kip === "sinyaller" || this.kip === "makinist" ? this.kip : undefined;
  }

  resolveWebviewView(gorunum: vscode.WebviewView): void { this.yuzeKur(gorunum); }

  /** Editör sekmesini açar; açıksa öne getirir. */
  sekmedeAc(): void {
    if (this.editorSekmesi) { this.editorSekmesi.reveal(); return; }
    this.sekmeyeKur(vscode.window.createWebviewPanel(
      PANEL_SEKMESI_TURU, PANEL_METINLERI.panelAdi, vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true },
    ));
  }

  /** Yeni açılan ya da pencere yeniden yüklenince VS Code'un geri verdiği sekmeye paneli çizer. */
  sekmeyeKur(p: vscode.WebviewPanel): void {
    if (this.editorSekmesi && this.editorSekmesi !== p) this.editorSekmesi.dispose();
    this.editorSekmesi = p;
    p.iconPath = vscode.Uri.joinPath(this.context.extensionUri, "ikonlar", "sarmal.svg");
    p.onDidDispose(() => {
      if (this.editorSekmesi !== p) return;
      this.editorSekmesi = undefined;
      this.gorunum = undefined;
      this.kirli = false;
      this.canliGorunurlukYaz();
    });
    this.yuzeKur({ webview: p.webview, get visible() { return p.visible; }, onDidChangeVisibility: p.onDidChangeViewState });
  }

  private yuzeKur(gorunum: PanelYuzu): void {
    this.gorunum = gorunum;
    gorunum.webview.options = { enableScripts: true };
    gorunum.webview.html = this.tamHtml(gorunum.webview.cspSource);
    this.sayac.belge += 1;
    this.rozetiYaz();
    gorunum.webview.onDidReceiveMessage((m: unknown) => { void this.iletiyiIsle(m); });
    gorunum.onDidChangeVisibility(() => {
      this.canliGorunurlukYaz();
      if (!gorunum.visible || !this.kirli) return;
      this.kirli = false;
      this.bolumGonder();
    });
  }

  gorunurMu(): boolean { return (this.gorunum?.visible ?? false) || (this.vekil?.gorunurMu() ?? false); }

  /** Sol panel görünmüyor ve editör sekmesi açıksa istek sekmeye gider. */
  private acikVekil(): SarmalPaneli | undefined {
    return !this.gorunum?.visible && this.vekil?.editorSekmesi ? this.vekil : undefined;
  }

  get seciliSekme(): SekmeKimligi { return this.sekme; }

  /** Ayar değişti: yeni sıra şeride iletilir; seçili sekme ve içerik değişmez. */
  private siraTazele(): void {
    const yeni = sekmeSirasiOku();
    if (ayniSira(yeni, this.sira)) return;
    this.sira = yeni;
    this.yaz({ tip: "sekmeSirasi", sira: this.sira });
  }

  /** Webview'de kurulan sıra kullanıcı ayarına yazılır; değişmeyen sıra yazılmaz. */
  private async siraYaz(ham: unknown): Promise<void> {
    if (!Array.isArray(ham)) return;
    const yeni = sekmeSirasiNormalle(ham, this.sira);
    if (ayniSira(yeni, this.sira)) return;
    this.sira = yeni;
    this.siraYazimi += 1;
    try {
      await vscode.workspace.getConfiguration("sarmal").update(SEKME_SIRASI_AYARI, yeni, vscode.ConfigurationTarget.Global);
    } catch { /* ayar yazılamazsa sıra yalnız bu oturumda kalır */ }
  }

  /** Sırayı paketin varsayılanına döndürür: kullanıcı ayarı silinir, şerit ayar olayıyla yeniden dizilir. */
  async siraSifirla(): Promise<void> {
    await vscode.workspace.getConfiguration("sarmal").update(SEKME_SIRASI_AYARI, undefined, vscode.ConfigurationTarget.Global);
    this.siraTazele();
  }

  olcumler(): PanelOlcumleri {
    const satirSayisi = kaynakMi(this.sekme) ? this.sonSatirlar[this.sekme].length : 0;
    const bag = /href="(command:sarmal\.dosyaAc\?[^"]*)"/.exec(this.sonGraf)?.[1];
    const k = bag ? grafKomutu(bag.replace(/&amp;/g, "&")) : undefined;
    return {
      sekme: this.sekme, sekmeSirasi: [...this.sira], siraYazimi: this.siraYazimi, satirSayisi, ...this.sayac, kardesVar: this.kardesVar,
      grafCizim: this.g.yol.miniGraf.cizimSayisi, grafSebepler: [...this.g.yol.miniGraf.cizimSebepleri], grafGorunum: this.g.yol.miniGraf.cizilenGorunum,
      grafIlkBag: k ? { dosya: String(k.argumanlar[0]), satir: Number(k.argumanlar[1]) } : undefined,
      trenCanli: { var: this.g.trenYuvasi?.canliVar() ?? false, gorunum: this.trenGorunumu, gorunur: this.g.trenYuvasi?.olcumler().gorunur ?? false },
      trenSemaGorunum: trenSemaGorunumOku(),
      hazir: this.hazirSayisi,
      onayKademesi: this.sonKademe,
      onayAcik: this.g.makinist.onay?.acikKapi(),
      sinyaller: this.g.sinyaller ? this.sinyalOlcumu(this.g.sinyaller) : undefined,
      rozet: this.sonRozet,
      raySinyalleri: Object.fromEntries(this.tumSatirlar.ray.flatMap((u) => (u.satir.sinyal ? [[u.satir.id, u.satir.sinyal] as const] : []))),
      sinyalSecimi: [...this.sonSinyalSecimi],
    };
  }

  /** Sinyaller ağacının çizim ölçüsü: sayılar ile "her tanı bir kez" nöbetinin girdisi. */
  private sinyalOlcumu(a: SinyallerAgaci): NonNullable<PanelOlcumleri["sinyaller"]> {
    const cizilen = this.sonSatirlar.sinyaller.flatMap((u) => a.sinyalKaydi(u.oge) ?? []);
    return { ...a.sayilar, cizilenSatir: cizilen.length, tekilKayit: new Set(cizilen.map((s) => s.kayit)).size };
  }

  /** Sınama kipinin eylemleri (SINAMA_KOMUTU). */
  private async sinamaEylemi(ham: unknown): Promise<unknown> {
    const e = (ham ?? {}) as { eylem?: unknown; ileti?: unknown; metin?: unknown };
    if (e.eylem === "grafTikla") { this.yaz({ tip: "sinamaTikla" }); return this.olcumler().grafIlkBag; }
    // Webview'e en son gönderilen Mini Graf çizimi verilen metni taşıyor mu (PNL-A14 nöbeti).
    if (e.eylem === "grafIcerir") return typeof e.metin === "string" && this.sonGraf.includes(e.metin);
    if (e.eylem === "ileti") { await this.iletiyiIsle(e.ileti); return true; }
    // PNL-A18: webview şeritteki sekmelere sırayla tıklar ve her geçişi kaydeder; rapor sonra okunur.
    if (e.eylem === "sekmeDizisi") {
      const d = ham as { sira?: unknown; aralik?: unknown };
      this.sinamaRaporu = undefined;
      if (!this.gorunum) return false;
      return this.gorunum.webview.postMessage({ tip: "sinamaSekmeDizisi", sira: d.sira, aralik: d.aralik });
    }
    if (e.eylem === "sekmeRaporu") return this.sinamaRaporu;
    // 🌳 PNL-A27: webview verilen satırın açma okuna kısa bir gecikmeden sonra gerçek tıklama gönderir ve
    // hemen ardından satırın durumunu ve dalın görünen çocuklarını raporlar (eklenti o sırada kilitli olabilir).
    if (e.eylem === "dalAc") {
      const d = ham as { id?: unknown; aralik?: unknown };
      this.sinamaRaporu = undefined;
      if (!this.gorunum) return false;
      return this.gorunum.webview.postMessage({ tip: "sinamaDalAc", id: d.id, aralik: d.aralik });
    }
    // 🌳 PNL-A27: bir ağacın görünen satırları ve her birinin önden gelen çocuk sayısı (nöbet ölçüsü).
    if (e.eylem === "gorunenSatirlar") {
      const k = (ham as { kaynak?: unknown }).kaynak;
      if (k !== "ray" && k !== "tren" && k !== "makinist" && k !== "sinyaller") return [];
      const tum = this.tumSatirlar[k];
      return this.sonSatirlar[k].map((u) => ({
        id: u.satir.id, derinlik: u.satir.derinlik, durum: u.satir.durum,
        onden: tum.filter((x) => x.satir.id.startsWith(`${u.satir.id}/`) && x.satir.derinlik === u.satir.derinlik + 1).length,
      }));
    }
    // 🌳 PNL-A27: bir dalın eklentideki durumu ve son çizimin bütün satır sayısı (nöbet ölçüsü).
    if (e.eylem === "dalDurumu") {
      const d = ham as { id?: unknown };
      const id = typeof d.id === "string" ? d.id : "";
      const k = this.harita.get(id)?.kaynak;
      return { acik: this.acik[id], kaynak: k, gorulenGec: this.gorulenGec, tum: k ? this.tumSatirlar[k].length : 0, gorunen: k ? this.sonSatirlar[k].length : 0 };
    }
    // PNL-A11: webview'in Tren şeması durumu; istenirse bütün ekipler açılır, görünüm ve ajan seçilir. Rapor `sekmeRaporu` ile okunur.
    if (e.eylem === "trenDurumu") {
      const d = ham as { hepsiniAc?: unknown; gorunum?: unknown; sec?: unknown };
      this.sinamaRaporu = undefined;
      if (!this.gorunum) return false;
      return this.gorunum.webview.postMessage({ tip: "trenSinama", hepsiniAc: d.hepsiniAc === true, gorunum: d.gorunum, sec: d.sec });
    }
    // PNL-A13: Canlı yuvasının webview tarafı — görünüm seçimi (seçicinin düğmesine gerçek tıklama), gövdedeki
    // ilk data-eylem öğesine tıklama ve anlık durum. Rapor `sekmeRaporu` ile okunur.
    if (e.eylem === "trenGorunumSec" || e.eylem === "trenCanliTikla" || e.eylem === "trenCanliDurumu") {
      this.sinamaRaporu = undefined;
      if (!this.gorunum) return false;
      const tip = e.eylem === "trenGorunumSec" ? "trenSinamaGorunum" : e.eylem === "trenCanliTikla" ? "trenSinamaCanliTikla" : "trenSinamaCanli";
      return this.gorunum.webview.postMessage({ tip, ad: (ham as { ad?: unknown }).ad });
    }
    // PNL-A23: webview şeritte bir sekmeyi gerçek sürükleme olaylarıyla başka bir sekmenin önüne ya da
    // arkasına bırakır; şeridin durumu (sıra, seçili sekme, görünen kap, rozetler) rapor olarak döner.
    if (e.eylem === "sekmeSurukle") {
      const d = ham as { ad?: unknown; hedef?: unknown; once?: unknown };
      this.sinamaRaporu = undefined;
      if (!this.gorunum) return false;
      return this.gorunum.webview.postMessage({ tip: "sinamaSurukle", ad: d.ad, hedef: d.hedef, once: d.once === true });
    }
    if (e.eylem === "seritDurumu") {
      this.sinamaRaporu = undefined;
      if (!this.gorunum) return false;
      return this.gorunum.webview.postMessage({ tip: "sinamaSerit" });
    }
    // Pencerenin yeniden yüklenmesinin panel ayağı: sıra ayardan okunur, seçim sıranın ilk sekmesine
    // döner ve belge baştan yazılır (yapıcının açılış yolunun aynısı).
    if (e.eylem === "yenidenAc") {
      this.sira = sekmeSirasiOku();
      this.sekmeyiYaz(this.sira[0]!);
      await this.sekmeBaglami();
      if (this.gorunum) { this.gorunum.webview.html = this.tamHtml(this.gorunum.webview.cspSource); this.sayac.belge += 1; }
      return this.sekme;
    }
    // PNL-A09: Sinyaller ağacının bütün çizili satırları (kimlik, kademe, açık-kapalı) ve tanı satırlarının dosya bağları.
    // PNL-A28: tür satırı türün kimliğini ve topladığı kayıt sayısını, tanı satırı kaydının türünü taşır.
    if (e.eylem === "sinyalAgaci") {
      return this.sonSatirlar.sinyaller.map((u) => {
        const tur = this.g.sinyaller?.sinyalTuru(u.oge);
        return {
          id: u.satir.id, derinlik: u.satir.derinlik, durum: u.satir.durum, etiket: u.satir.etiket, aciklama: u.satir.aciklama,
          kod: this.g.sinyaller?.sinyalKaydi(u.oge)?.kayit.tani.kod,
          ...(tur ? { tur: { kod: tur.kod, adet: tur.satirlar.length } } : {}),
        };
      });
    }
    if (e.eylem === "sinyalSatirlari") {
      return [...this.harita].filter(([, v]) => v.kaynak === "sinyaller").flatMap(([id, v]) => {
        const k = this.g.sinyaller?.sinyalKaydi(v.u.oge);
        return k ? [{ id, kod: k.kayit.tani.kod, dosya: k.kayit.dosya, satir: k.kayit.tani.satir, bant: k.bant, maddeler: [...k.maddeler], komutlu: v.u.satir.komutlu }] : [];
      });
    }
    if (e.eylem === "raySatirlari") {
      return [...this.harita].filter(([, v]) => v.kaynak === "ray").map(([id, v]) => ({
        id, kod: this.g.yol.saglayici.ogeKodu(v.u.oge), komutlu: v.u.satir.komutlu,
        dosya: String((v.u.item.command?.arguments?.[0] as { fsPath?: string } | undefined)?.fsPath ?? v.u.item.command?.arguments?.[0] ?? ""),
        durum: v.u.satir.durum,
      }));
    }
    return undefined;
  }

  /** Dil değişince tab şeridi ve bütün metinler yeniden yazılır. */
  diliTazele(): void {
    this.vekil?.diliTazele();
    this.dosyaOnbellegi.clear();
    if (!this.gorunum) return;
    this.gorunum.webview.html = this.tamHtml(this.gorunum.webview.cspSource);
    this.sayac.belge += 1;
  }

  /**
   * Eklentinin seçtirdiği sekme (bölüm komutu, onay kapısı, durum çubuğu sayacı). İçerik webview'de
   * hazırdır; webview'e yalnız seçim gider. İleti eklentinin o ana kadar işlediği kullanıcı geçişinin
   * sayacını taşır: webview'de eklentiye henüz ulaşmamış daha yeni bir geçiş varsa seçim uygulanmaz ve
   * o geçiş eklentiye ulaşınca son söz onun olur. Görünüm henüz çözülmemişse ilk belge bu sekmeyle üretilir.
   */
  async sekmeSec(s: SekmeKimligi): Promise<void> {
    this.sekmeyiYaz(sekmeNormalle(s));
    this.yaz({ tip: "sekmeSec", ad: this.sekme, n: this.gorulenGecis });
    await this.sekmeBaglami();
  }

  /** Seçili sekmenin TEK yazım yolu (PNL-A18): webview geçişi de eklentinin seçimi de buradan geçer. */
  private sekmeyiYaz(s: SekmeKimligi): void {
    this.sekme = s;
    if (s === "tren") this.kardesiYokla();
    this.canliGorunurlukYaz();
    this.sekmeSecildi.fire(s);
  }

  /** Canlı görünümü görünür mü (panel görünür, Tren seçili, Canlı seçili): kardeşe bildirilir (PNL-A13). */
  private canliGorunurlukYaz(): void {
    if (this.tekBolum) return;
    const y = this.g.trenYuvasi;
    if (!y) return;
    let gosterenler = CANLI_GOSTERENLER.get(y);
    if (!gosterenler) CANLI_GOSTERENLER.set(y, gosterenler = new Set());
    if ((this.gorunum?.visible ?? false) && this.sekme === "tren" && this.trenGorunumu === "canli") gosterenler.add(this);
    else gosterenler.delete(this);
    y.gorunurlukYaz(y.canliVar() && gosterenler.size > 0);
  }

  /** Bölüm komutlarının (sarmal.bolum.*) panel karşılığı: sekmeyi seçer ve kabı öne alır. */
  async sekmeSecVeOdakla(s: SekmeKimligi): Promise<void> {
    const vekil = this.acikVekil();
    if (vekil) { await vekil.sekmeSecVeOdakla(s); return; }
    await this.sekmeSec(s);
    if (this.editorSekmesi) { this.editorSekmesi.reveal(); return; }
    try { await vscode.commands.executeCommand(`${GORUNUS_PANEL}.focus`); } catch { /* görünüm henüz yoksa odak beklenmez */ }
  }

  private async sekmeBaglami(): Promise<void> {
    if (this.kip !== "tam") return;
    await vscode.commands.executeCommand("setContext", BAGLAM_SEKME, this.sekme);
  }

  /** Dış rozetin son yazımı (nöbet ölçüsü). */
  private sonRozet?: NonNullable<PanelOlcumleri["rozet"]>;

  rozetiTazele(): void { this.rozetiYaz(); }

  /**
   * Dış Sarmal rozeti bir alarmdır (PNL-A08 · Founder 2026-10-28 · YUZ-3.4): yalnız kararı bugün
   * verilebilecek onay kapılarını, Dur bandındaki tanıları ve ateşlemiş hatırlatıcıları sayar; uyuyan
   * hatırlatıcı, Dikkat ve Bilgi sayılmaz. İpucu üç sayıyı ayrı yazar, kapsamı adıyla anar ve çatıda
   * proje proje döker. Makinist sekmesinin şeritteki rozeti değişmez: kapılar ve hatırlatıcılar.
   */
  private rozetiYaz(): void {
    if (this.tekBolum) return;
    const m = this.g.makinist;
    const acil: AcilSayilar = { onay: m.onaySayisi, dur: this.g.sinyaller?.sayilar.dur ?? 0, atesmis: m.atesmisSayisi };
    const kapsam = this.g.kapsam?.oku();
    const paylar = dokulur(kapsam) ? paylariBirlestir(
      adaGoreSay((m.onay?.kapilar("bugun") ?? []).map((k) => this.g.kapsam!.projeAdi(k.dosya))),
      this.g.sinyaller?.projePaylari(["dur"]) ?? [],
      m.atesmisPaylari(),
    ) : [];
    const ipucu = MAKINIST_METINLERI.acilRozetIpucu(kapsam, acil, paylar);
    this.sonRozet = { deger: acilToplami(acil), ipucu, ...acil };
    if (this.gorunum && this.kip === "tam") this.gorunum.badge = panelRozeti(acilToplami(acil), () => ipucu);
    const sayi = m.rozetSayisi;
    this.yaz({ tip: "rozet", sayi, etiket: PANEL_METINLERI.makinistEtiketi(sayi) });
    // Sinyaller sekmesinin yanında Dur ve Dikkat sayıları (PNL-A09).
    const sinyal = this.sinyalRozeti();
    this.yaz({ tip: "sinyalRozet", ...sinyal, etiket: PANEL_METINLERI.sinyallerEtiketi(sinyal.dur, sinyal.dikkat) });
  }

  private sinyalRozeti(): { dur: number; dikkat: number } {
    const s = this.g.sinyaller?.sayilar;
    return { dur: s?.dur ?? 0, dikkat: s?.dikkat ?? 0 };
  }

  // ── Kardeş Tren eklentisi ───────────────────────────────────────────────────

  /** Kardeş Tren eklentisi `sarmal.tren.kardesAc` komutunu kaydeder; varlığı kardeşin varlığıdır. */
  private kardesiYokla(): void {
    void Promise.resolve(vscode.commands.getCommands?.(true)).then((komutlar) => {
      const var_ = Array.isArray(komutlar) && komutlar.includes(TREN_KARDES_KOMUTU);
      if (var_ === this.kardesVar) return;
      this.kardesVar = var_;
      this.zamanla("tren", () => this.agacTazele("tren"));
    }, () => undefined);
  }

  // ── Çizim ──────────────────────────────────────────────────────────────────

  private simgeler(): SekmeSimgeleri {
    const oku = (rel: string): string => {
      if (!this.dosyaOnbellegi.has(rel)) {
        let metin: string | undefined;
        try { metin = readFileSync(join(this.context.extensionUri.fsPath, rel), "utf8"); } catch { metin = undefined; }
        this.dosyaOnbellegi.set(rel, metin);
      }
      return this.dosyaOnbellegi.get(rel) ?? "";
    };
    return Object.fromEntries(SEKMELER.map((s) => [s, oku(SEKME_SIMGE_KAYNAKLARI[s])])) as SekmeSimgeleri;
  }

  private tamHtml(cspSource: string): string {
    // Yeni belgenin geçiş sayacı sıfırdan başlar; beş sekmenin bölümü birlikte üretilir (PNL-A18).
    this.gorulenGecis = 0;
    this.gorulenGec = 0;
    const tek = this.tekBolum !== undefined;
    const bos: SekmeBolumu = { html: "", ikonStili: "" };
    const bolumler = Object.fromEntries(SEKMELER.map((s) => [s, tek && s !== this.tekBolum ? bos : this.bolumUret(s)])) as Record<SekmeKimligi, SekmeBolumu>;
    return panelHtml({
      sekme: this.sekme, bolumler, simgeler: this.simgeler(), sira: this.sira,
      nonce: randomBytes(16).toString("base64"), cspSource, rozet: this.g.makinist.rozetSayisi, sinyalRozeti: this.sinyalRozeti(),
      tekBolum: tek,
    });
  }

  private kaynak(k: Kaynak): AgacKaynagi {
    if (k === "sinyaller") return (this.g.sinyaller as unknown as AgacKaynagi | undefined) ?? BOS_KAYNAK;
    return (k === "ray" ? this.g.yol.saglayici : k === "tren" ? this.g.tren : this.g.makinist) as unknown as AgacKaynagi;
  }

  private ikonOku(yol: string): string | undefined {
    if (!this.dosyaOnbellegi.has(yol)) {
      let metin: string | undefined;
      try { metin = readFileSync(yol, "utf8"); } catch { metin = undefined; }
      this.dosyaOnbellegi.set(yol, metin);
    }
    return this.dosyaOnbellegi.get(yol);
  }

  private ikonCoz = (p: unknown): IkonSonucu | undefined => {
    if (!p || typeof p !== "object") return undefined;
    const o = p as { id?: unknown; color?: { id?: unknown }; light?: { fsPath?: string }; dark?: { fsPath?: string }; fsPath?: string };
    if (typeof o.id === "string" && o.light === undefined) {
      return { tur: "tema", ad: o.id, renk: typeof o.color?.id === "string" ? o.color.id : undefined };
    }
    const acikYol = o.light?.fsPath ?? o.fsPath;
    const koyuYol = o.dark?.fsPath ?? o.fsPath;
    if (!acikYol || !koyuYol) return undefined;
    const a = this.ikonOku(acikYol);
    const k = this.ikonOku(koyuYol);
    return a && k ? { tur: "dosya", acik: a, koyu: k } : undefined;
  };

  private secenekler(onek: Kaynak, defter: IkonDefteri): UretimSecenekleri {
    return {
      acikMi: (id, varsayilan) => (id in this.acik ? this.acik[id]! : varsayilan),
      ikonCoz: this.ikonCoz,
      dekor: (uri) => {
        if (!uri || !uri.path) return undefined;
        const [anahtar, bloklu] = uri.path.replace(/^\//, "").split("/");
        const d = dekorCoz(anahtar ?? "", Number(bloklu ?? "0") || 0);
        return d ? { renk: d.renk, rozet: d.rozet } : undefined;
      },
      eylemler: satirEylemleri,
      defter,
      onek,
    };
  }

  /**
   * Bir kaynağın satırlarını üretir ve kimlik haritasını yeniler. Kapalı dalların altı da üretilir ve
   * haritaya girer (PNL-A27): webview'de anında açılan dalın satırına tıklama da çözülür. Dönen
   * `satirlar` görünen satırlardır; çizim kapalı dalların altını şablona koyar.
   */
  private agacUret(k: Kaynak): { satirlar: UretilenSatir[]; html: string; ikonStili: string } {
    const defter = new IkonDefteri();
    let tum = satirlariUret(this.kaynak(k), this.secenekler(k, defter));
    for (const [id, v] of [...this.harita]) if (v.kaynak === k) this.harita.delete(id);
    for (const o of [...this.ogeKimligi]) if (o[1].startsWith(`${k}/`)) this.ogeKimligi.delete(o[0]);
    for (const u of tum) { this.harita.set(u.satir.id, { kaynak: k, u }); this.ogeKimligi.set(u.oge, u.satir.id); }
    // Makinist: kapı satırı açılıp kapanan bir satır gibi çizilir; açık kapının karar kademesi hemen altına basılır.
    const kademeler = new Map<string, string>();
    if (k === "makinist") {
      this.sonKademe = undefined;
      for (const u of tum) {
        const kapi = this.kapiArgumanlari(u.item);
        if (!kapi) continue;
        const kademe = this.g.makinist.onay?.kademeHtml(kapi.dosya, kapi.kod);
        u.satir.durum = kademe ? "acik" : "kapali";
        if (!kademe) continue;
        this.sonKademe = u.satir.id;
        kademeler.set(u.satir.id,
          `<div class="kademe" role="group" aria-label="${kacir(u.satir.etiket)}" style="--d:${u.satir.derinlik}" data-kapi="${kacir(u.satir.id)}">${kademe}</div>`);
      }
    }
    if (k === "ray") {
      this.raySinyalleriniYaz(tum);
      // 🏢 PNL-A31: binanın kök satırı ağaçtan çıkar ve tepeye taşınır; altındakiler bir kademe yukarı çıkar.
      const kok = this.g.yol.saglayici.binaKoku();
      const ayrik = kok ? binaKokunuAyir(tum, kok) : { satirlar: tum, tepe: undefined };
      tum = ayrik.satirlar;
      this.rayTepeSatiri = ayrik.tepe;
    }
    this.tumSatirlar[k] = tum;
    const satirlar = gorunurSatirlar(tum);
    this.sonSatirlar[k] = satirlar;
    const html = satirlarHtml(tum.map((x) => x.satir), kademeler.size ? (s) => kademeler.get(s.id) ?? "" : undefined);
    return { satirlar, html, ikonStili: defter.stil() };
  }

  // ── Ray'da Dur ve Dikkat işareti (PNL-A21 · OZK-14 ikincisi) ────────────────

  /** Satır kimliği → işaretin topladığı Sinyaller kayıtları: açıkken kendi, kapalıyken alt ağacın tamamı. */
  private raySinyalHedefi = new Map<string, { kendi: SinyalSatiri[]; toplam: SinyalSatiri[] }>();
  /** Son Ray çiziminin işaret izi: Sinyaller değişince işaretler aynıysa Ray yeniden çizilmez. */
  private sonRaySinyalIzi = "";

  /**
   * Sinyaller'in Dur ve Dikkat kayıtlarının Ray düğümlerine dağılımı (ray-sinyalleri.ts). Bilgi düzeyi
   * işaret üretmez. Düğümlerin tanım aralığı turun ayrıştırdığı ağaçtan kurulur.
   */
  private raySinyalDagilimi(): { dagilim: Map<Dugum, SinyalSatiri[]>; iz: string } {
    const kayitlar = this.g.sinyaller?.bantSatirlari(["dur", "dikkat"]) ?? [];
    const programlar = sonTurGoruntusu()?.programlar;
    const rayDugumleri = new Set<Dugum>();
    const topla = (ogeler: readonly { dugum: Dugum; cocuklar: readonly unknown[] }[]): void => {
      for (const o of ogeler) { rayDugumleri.add(o.dugum); topla(o.cocuklar as never); }
    };
    for (const v of this.g.yol.saglayici.varlikListesi?.() ?? []) topla(v.cocuklar as never);
    const dagilim = kayitlar.length && programlar
      ? sinyalleriDagit(kayitlar.map((s) => ({ dosya: s.kayit.dosya, satir: s.kayit.tani.satir, s })), (d) => programlar.get(d), (d) => rayDugumleri.has(d))
      : new Map<Dugum, { s: SinyalSatiri }[]>();
    const sade = new Map([...dagilim].map(([d, l]) => [d, l.map((x) => x.s)] as const));
    const iz = [...sade.values()].flat().map((s) => `${s.kayit.dosya}:${s.kayit.tani.satir}:${s.bant}`).sort().join("|");
    return { dagilim: sade, iz };
  }

  /** Ray satırlarına işaret sayılarını yazar; kapalı dal alt ağacının toplamını, açık dal kendi tanılarını taşır. */
  private raySinyalleriniYaz(tum: readonly UretilenSatir[]): void {
    const { dagilim, iz } = this.raySinyalDagilimi();
    this.sonRaySinyalIzi = iz;
    this.raySinyalHedefi.clear();
    if (!dagilim.size) return;
    // Alt ağaç Yol Haritasının kendi çocuklarından gezilir: çatının satırı kapsadığı projelerin toplamını da taşır.
    const saglayici = this.g.yol.saglayici as unknown as AgacKaynagi;
    const altAgac = new Map<object, SinyalSatiri[]>();
    const toplam = (o: { tur?: string; dugum?: Dugum }): SinyalSatiri[] => {
      const onbellek = altAgac.get(o);
      if (onbellek) return onbellek;
      const cocuklar = o.tur === "oge" || o.tur === "varlık" || o.tur === "kat" ? saglayici.getChildren(o) as { tur?: string; dugum?: Dugum }[] : [];
      const liste = [...(o.tur === "oge" && o.dugum ? dagilim.get(o.dugum) ?? [] : []), ...cocuklar.flatMap(toplam)];
      altAgac.set(o, liste);
      return liste;
    };
    for (const u of tum) {
      const o = u.oge as { tur?: string; dugum?: Dugum };
      if (o.tur !== "oge" && o.tur !== "varlık" && o.tur !== "kat") continue;
      const hepsi = toplam(o);
      if (!hepsi.length) continue;
      const kendi = o.tur === "oge" && o.dugum ? dagilim.get(o.dugum) ?? [] : [];
      u.satir.sinyal = { kendi: isaretSay(kendi), toplam: isaretSay(hepsi) };
      this.raySinyalHedefi.set(u.satir.id, { kendi, toplam: hepsi });
    }
  }

  /**
   * İşarete tıklandı (PNL-A21): Sinyaller sekmesi seçilir, işaretin saydığı tanıların satırlarına giden
   * bant, proje ve tür satırları açılır ve tanı satırları seçilir. Açık dalın işareti kendi tanılarını,
   * kapalı dalınki alt ağacın tanılarını seçer (işaretin gösterdiği sayının kendisi).
   */
  private async sinyaleGit(id: string, acik: boolean): Promise<void> {
    const hedef = this.raySinyalHedefi.get(id);
    const sinyaller = this.g.sinyaller;
    if (!hedef || !sinyaller) return;
    const kayitlar = new Set((acik ? hedef.kendi : hedef.toplam).map((s) => s.kayit));
    // Sinyaller ağacının bütün satırları üretilir; hedef kayıtların ataları açılır.
    const tum = satirlariUret(sinyaller as unknown as AgacKaynagi, this.secenekler("sinyaller", new IkonDefteri()), Number.POSITIVE_INFINITY);
    const idler = tum.filter((u) => { const k = sinyaller.sinyalKaydi(u.oge); return k !== undefined && kayitlar.has(k.kayit); }).map((u) => u.satir.id);
    for (const t of idler) {
      const parca = t.split("/");
      for (let i = 2; i < parca.length; i++) this.acik[parca.slice(0, i).join("/")] = true;
    }
    this.acikKaydet();
    this.sekmeyiYaz("sinyaller");
    await this.sekmeBaglami();
    this.bolumGonder("sinyaller");
    this.yaz({ tip: "sekmeSec", ad: "sinyaller", n: this.gorulenGecis });
    this.yaz({ tip: "sinyalSec", idler });
    this.sonSinyalSecimi = idler;
  }
  /** Son işaret tıklamasının seçtiği Sinyaller satırları (nöbet ölçüsü). */
  private sonSinyalSecimi: string[] = [];

  /**
   * 🌳 PNL-A27 · webview dalı kendisi açtı ya da kapattı: durum kaydedilir, son çizimin satırı ve
   * görünen satırlar güncellenir; hiçbir çizim gönderilmez.
   */
  private yerelDalGecisi(k: Kaynak, id: string, ac: boolean): void {
    this.acik[id] = ac;
    this.acikKaydet();
    const u = this.tumSatirlar[k].find((x) => x.satir.id === id);
    if (u && u.satir.durum !== "yaprak") u.satir.durum = ac ? "acik" : "kapali";
    this.sonSatirlar[k] = gorunurSatirlar(this.tumSatirlar[k]);
  }

  // ── Onay kararı (PNL-A07 · OZK-13) ─────────────────────────────────────────

  /** Makinist'teki kapı satırının komut argümanları (dosya, satır, kod); kapı satırı değilse tanımsız. */
  private kapiArgumanlari(item: AgacOgesi): { dosya: string; satir: number; kod: string } | undefined {
    if (item.contextValue !== "sarmalOnayKapisi" || item.command?.command !== "sarmal.onayKapisiAc") return undefined;
    const [dosya, satir, kod] = item.command.arguments ?? [];
    return typeof dosya === "string" && typeof kod === "string" ? { dosya, satir: Number(satir) || 0, kod } : undefined;
  }

  /**
   * Kapı satırına tıklama (ya da okuna basma): kapı açıksa kademesi kapanır; kapalıysa kapının
   * komutu kaynağı satırında açar ve kademeyi açar (`sarmal.onayKapisiAc` → `gosterVeAc`).
   * Kapı satırı değilse yanlış döner.
   */
  private async onayKapisiGec(kayit: { kaynak: Kaynak; u: UretilenSatir }): Promise<boolean> {
    const onay = this.g.makinist.onay;
    const kapi = kayit.kaynak === "makinist" ? this.kapiArgumanlari(kayit.u.item) : undefined;
    if (!onay || !kapi) return false;
    if (onay.acikMi(kapi.dosya, kapi.kod)) {
      onay.kapiyiKapat();
      this.onayTazele();
      return true;
    }
    await vscode.commands.executeCommand("sarmal.onayKapisiAc", kapi.dosya, kapi.satir, kapi.kod);
    return true;
  }

  /** Onay yüzeyinin tazelemesi: Makinist ağacı hemen yeniden çizilir; istenirse gerekçe kutusuna odaklanılır. */
  private onayTazele(odakNot?: string): void {
    if (this.kip === "tam") for (const a of ALT_MAKINISTLER) a.onayYuzuTazele(odakNot);
    if (!this.gorunum) return;
    if (!this.gorunum.visible) { this.kirli = true; return; }
    this.agacTazele("makinist");
    if (odakNot) this.yaz({ tip: "onayOdak", kimlik: odakNot });
  }

  /** Alt paneldeki Makinist görünümünün onay tazelemesi (tam panelin tazelemesiyle birlikte çağrılır). */
  onayYuzuTazele(odakNot?: string): void { this.onayTazele(odakNot); }

  /** Onay yüzeyinin gösterimi: Makinist sekmesi seçilir, Onaylar düğümü açılır ve panel öne gelir. */
  private async onayGoster(): Promise<void> {
    const vekil = this.acikVekil();
    if (vekil) { await vekil.onayGoster(); return; }
    if (this.acik[ONAYLAR_DUGUMU] !== true) { this.acik[ONAYLAR_DUGUMU] = true; this.acikKaydet(); }
    await this.sekmeSecVeOdakla("makinist");
  }

  /** Ayarlar sekmesinin Görünüm bölümünün bugünkü seçimleri (PNL-A10). */
  private ayarGorunumu() {
    const a = vscode.workspace.getConfiguration("sarmal");
    return {
      miniGraf: gorunumNormalle(a.get(GORUNUM_AYARI)),
      tren: trenSemaGorunumOku(),
      makinist: makinistGorunumOku(),
    };
  }

  private grafAcik(): boolean {
    return vscode.workspace.getConfiguration("sarmal").get<boolean>("miniGraf", true);
  }

  /** Katlanmış Ray bölümleri; durum satırların açık-kapalı haritasında kalıcıdır. */
  private kapaliBolumler(): Partial<Record<BolumKimligi, boolean>> {
    const k: Partial<Record<BolumKimligi, boolean>> = {};
    for (const b of BOLUMLER) if (this.acik[bolumAnahtari(b)] === false) k[b] = true;
    return k;
  }

  /** Bir sekmenin tam içeriği. */
  private bolumUret(s: SekmeKimligi): SekmeBolumu {
    if (s === "ray") {
      const a = this.agacUret("ray");
      const bos = this.g.yol.saglayici.bosMesaj();
      this.sonBos = bos !== undefined;
      const graf = this.grafAcik() ? this.g.yol.miniGraf.html() : undefined;
      this.sonGraf = graf === undefined ? "" : grafParcasi(graf);
      this.grafIsaretli = false;
      const tepe = this.rayTepesi();
      this.sonTepe = tepe.bina ? binaTepesiIcerik(tepe.bina, tepe.binaSinyali) : undefined;
      return {
        html: rayBolumuHtml({ ...tepe, agac: a.html, bosMesaj: bos, graf, kapali: this.kapaliBolumler() }),
        ikonStili: a.ikonStili,
      };
    }
    if (s === "tren") {
      // PNL-A11: ajan şeması ve profil kartları webview'de hazır durur; PNL-A12: geliştirmedeki iş ağacı.
      const a = this.agacUret("tren");
      const y = this.g.trenYuvasi;
      const canli = y?.canliVar() ? { html: y.canliHtml(), ipucu: y.canliIpucu() } : undefined;
      const ozet = this.g.tren.ozetAl();
      return { html: trenBolumuHtml(trenSemaHtml(ozet, trenSemaGorunumOku(), binaBasligiKur(ozet.bina)), a.html, this.g.tren.bos(), this.kardesVar, canli), ikonStili: a.ikonStili };
    }
    if (s === "sinyaller") {
      const a = this.agacUret("sinyaller");
      return { html: sinyallerBolumuHtml(a.html, this.g.sinyaller?.bos ?? true), ikonStili: a.ikonStili };
    }
    if (s === "ayarlar") return { html: ayarlarGorunumHtml(this.ayarGorunumu()), ikonStili: "" };
    const a = this.agacUret("makinist");
    return { html: makinistBolumuHtml(a.html, makinistGorunumOku()), ikonStili: a.ikonStili };
  }

  private yaz(m: unknown): void {
    if (!this.gorunum) return;
    void Promise.resolve(this.gorunum.webview.postMessage(m)).catch(() => undefined);
  }

  /**
   * Bir sekmenin bölümünü baştan gönderir; sekme verilmezse beşini de (yeniden görünme). İleti
   * webview'de yalnız kendi sekmesinin kabını yazar ve seçili sekmeyi değiştirmez (PNL-A18).
   */
  private bolumGonder(s?: SekmeKimligi): void {
    if (!this.gorunum) return;
    if (!this.gorunum.visible) { this.kirli = true; return; }
    for (const sekme of s ? [s] : SEKMELER) {
      if (this.tekBolum && sekme !== this.tekBolum) continue;
      const b = this.bolumUret(sekme);
      this.sayac.parca += 1;
      this.yaz({ tip: "bolum", sekme, html: b.html, ikonStili: b.ikonStili, gec: this.gorulenGec });
    }
  }

  /**
   * Ağaç parçasını yeniden çizer; Yol Haritası boş-durum geçişinde bölümün tamamı gönderilir. Seçili
   * sekme ne olursa olsun çizilir: bütün bölümler webview'de güncel durur (PNL-A18).
   */
  private agacTazele(k: Kaynak): void {
    if (!this.gorunum) return;
    if (this.tekBolum && k !== this.tekBolum) return;
    if (!this.gorunum.visible) { this.kirli = true; return; }
    if (k === "ray" && (this.g.yol.saglayici.bosMesaj() !== undefined) !== this.sonBos) { this.bolumGonder("ray"); return; }
    if (k === "tren") { this.bolumGonder("tren"); return; }   // boş durum ve kardeş bağlantısı aynı bölümdedir
    if (k === "sinyaller") { this.bolumGonder("sinyaller"); return; }   // boş durum cümlesi aynı bölümdedir
    const a = this.agacUret(k);
    if (k === "ray") {
      // 🏢 PNL-A31: tepe doğdu ya da kayboldu → bölümün tamamı; değiştiyse yalnız tepe parçası.
      const tepe = this.rayTepesi();
      const yeni = tepe.bina ? binaTepesiIcerik(tepe.bina, tepe.binaSinyali) : undefined;
      if ((yeni === undefined) !== (this.sonTepe === undefined)) { this.bolumGonder("ray"); return; }
      if (yeni !== undefined && yeni !== this.sonTepe) {
        this.sonTepe = yeni;
        this.sayac.parca += 1;
        this.yaz({ tip: "parca", sekme: "ray", kimlik: BINA_TEPESI_KIMLIGI, html: yeni, ikonStili: "", gec: this.gorulenGec });
      }
    }
    this.sayac.parca += 1;
    this.yaz({ tip: "parca", sekme: k, kimlik: KIMLIK_PARCASI[k], html: a.html, ikonStili: a.ikonStili, gec: this.gorulenGec });
  }

  /**
   * 🏢 PNL-A31: Ray sekmesinin tepesindeki bina başlığı: binanın adı ve logosu, tepeye taşınan kök
   * satırının açıklaması (etkinlik ve proje sayısı) ve alt ağacın Dur ve Dikkat toplamı.
   */
  private rayTepesi(): { bina?: BinaBasligi; binaSinyali?: PanelSatiri["sinyal"] } {
    const bina = binaBasligiKur(this.g.yol.saglayici.binaAl());
    if (!bina) return {};
    const t = this.rayTepeSatiri?.satir;
    return { bina: { ...bina, ...(t?.aciklama ? { aciklama: t.aciklama } : {}) }, ...(t?.sinyal ? { binaSinyali: t.sinyal } : {}) };
  }

  private grafCiz(): void {
    if (!this.gorunum || !this.grafAcik()) return;
    if (!this.gorunum.visible) { this.kirli = true; return; }
    // Tur yayını grafın modelini değiştirmediyse çizim yapılmaz (PNL-A14). Mini Graf büyük olabilir
    // (Sarmal deposunun kendisinde megabayta yakın); aynı çizim ikinci kez de gönderilmez.
    // Artımlı çizimi önce soldaki panel tüketir; editör sekmesi kendi son çizimiyle karşılaştırır.
    const yeni = this.g.yol.miniGraf.guncelHtml() ?? (this.kip === "sekme" ? this.g.yol.miniGraf.html() : undefined);
    if (yeni === undefined) return;
    const html = grafParcasi(yeni);
    if (html === this.sonGraf && !this.grafIsaretli) return;
    this.sonGraf = html;
    this.grafIsaretli = false;
    this.sayac.parca += 1;
    this.yaz({ tip: "parca", sekme: "ray", kimlik: "graf", html });
  }

  /** Yalnız bir satırı ilgilendiren değişim: satır yeniden kurulur ve yamalanır. */
  private satirYama(k: Kaynak, oge: unknown): void {
    if (!this.gorunum || !this.gorunum.visible) return;
    // 🏢 PNL-A31: tepeye taşınan kök satırının ağaçta karşılığı yoktur; değişimi tepe parçasına iner.
    if (k === "ray" && this.rayTepeSatiri && oge === this.rayTepeSatiri.oge) { this.agacTazele("ray"); return; }
    const id = this.ogeKimligi.get(oge);
    if (!id) return;
    const eski = this.harita.get(id);
    if (!eski) return;
    const defter = new IkonDefteri();
    const yeni = satirKur(this.kaynak(k), oge, id, eski.u.satir.derinlik, this.secenekler(k, defter));
    if (eski.u.satir.sinyal) yeni.satir.sinyal = eski.u.satir.sinyal;   // PNL-A21: tek satır yaması işareti korur
    this.harita.set(id, { kaynak: k, u: yeni });
    for (const dizi of [this.sonSatirlar[k], this.tumSatirlar[k]]) {
      const i = dizi.findIndex((x) => x.satir.id === id);
      if (i >= 0) dizi[i] = yeni;
    }
    this.sayac.yama += 1;
    this.yaz({ tip: "satir", sekme: k, id, html: satirHtml(yeni.satir), ikonStili: defter.stil(), gec: this.gorulenGec });
  }

  /**
   * Ray satırına tıklama Mini Grafta yalnız seçimi taşır (PNL-A05): graf yeniden üretilmez ve
   * webview'e gönderilmez; seçim işareti betikte düğümün bağıyla bulunur. Düğüm son çizimde yoksa
   * (daraltılmış, tamamlanmış bir dalın içindeyse) graf o dalı açmak için bir kez çizilir.
   * Seçim Mini Grafın kendi durumuna da yazılır; imleç izleme aynı düğümü seçince çizim yapılmaz.
   */
  private grafIsaretle(kod: string): void {
    if (!this.grafAcik()) return;
    const href = this.g.yol.miniGraf.isaretle(kod);
    if (href === undefined) return;
    if (href && this.sonGraf.includes(`href="${href}"`)) {
      // Webview'deki çizim artık son gönderilenle aynı değildir; bir sonraki çizim mutlaka gönderilir.
      this.grafIsaretli = true;
      this.yaz({ tip: "grafSec", href });
      return;
    }
    this.g.yol.miniGraf.yenidenCiz("secim");
  }

  /** Aynı anahtar için art arda gelen olaylar tek çizime iner. */
  private zamanla(anahtar: string, f: () => void): void {
    const eski = this.zamanlayicilar.get(anahtar);
    if (eski) clearTimeout(eski);
    this.zamanlayicilar.set(anahtar, setTimeout(() => { this.zamanlayicilar.delete(anahtar); f(); }, GECIKME_MS));
  }

  // ── Ray değiştirme ─────────────────────────────────────────────────────────

  varligaGit(varlik: unknown): void {
    const vekil = this.acikVekil();
    if (vekil) { vekil.varligaGit(varlik); return; }
    const bulunan = ogeKimligiBul(this.kaynak("ray"), varlik, "ray", (o) => this.g.yol.saglayici.varlikZinciriMi(o));
    if (!bulunan) return;
    for (const ata of bulunan.atalar) this.acik[ata] = true;
    this.acik[bulunan.id] = true;
    this.acikKaydet();
    void (async () => {
      await this.sekmeSecVeOdakla("ray");
      this.bolumGonder("ray");
      this.yaz({ tip: "git", id: bulunan.id });
    })();
  }

  // ── İletiler ───────────────────────────────────────────────────────────────

  private acikKaydet(): void {
    const anahtarlar = Object.keys(this.acik);
    if (anahtarlar.length > ACIK_USTU) for (const a of anahtarlar.slice(0, anahtarlar.length - ACIK_USTU)) delete this.acik[a];
    void this.context.workspaceState.update(this.acikAnahtari, this.acik);
  }

  private async iletiyiIsle(ham: unknown): Promise<void> {
    const m = (ham ?? {}) as Record<string, unknown>;
    const id = typeof m.id === "string" ? m.id : "";
    const kayit = id ? this.harita.get(id) : undefined;
    switch (m.tip) {
      case "sekme": {
        // Kullanıcı sekmeyi webview'de değiştirdi ve içerik orada zaten görünüyor (PNL-A18). Eklenti
        // seçimi yalnız kaydeder; hiçbir içerik göndermez ve yanıt beklenmez.
        if (this.tekBolum) return;
        if (!(SEKMELER as readonly unknown[]).includes(m.ad)) return;
        if (typeof m.n === "number" && m.n > this.gorulenGecis) this.gorulenGecis = m.n;
        this.sekmeyiYaz(m.ad as SekmeKimligi);
        await this.sekmeBaglami();
        // Kullanıcı soldaki şeritte Sinyaller'e ya da Makinist'e bastı: aynı görünüm altta, geniş alanda açılır.
        const altGorunus = m.ad === "sinyaller" ? GORUNUS_SINYAL_ALT : m.ad === "makinist" ? GORUNUS_MAKINIST_ALT : undefined;
        if (altGorunus && this.kip === "tam" && this.context.extensionMode !== vscode.ExtensionMode.Test) {
          try { await vscode.commands.executeCommand(`${altGorunus}.focus`); } catch { /* görünüm henüz yoksa beklenmez */ }
        }
        return;
      }
      case "gec": {
        if (!kayit || typeof m.ac !== "boolean") return;
        // 🌳 PNL-A27: dal webview'de zaten açıldı ya da kapandı; eklenti yalnız kaydeder ve yanıt göndermez.
        if (m.yerel === true) {
          if (typeof m.n === "number" && m.n > this.gorulenGec) this.gorulenGec = m.n;
          this.yerelDalGecisi(kayit.kaynak, id, m.ac);
          // Açılan dalın kapalı çocukları için bir kademe daha önden veri gider; çizim geciktirilir ve
          // kullanıcının açtığı dal webview'de zaten açık olduğundan beklenmez.
          if (m.ac) this.zamanla(kayit.kaynak, () => this.agacTazele(kayit.kaynak));
          return;
        }
        if (await this.onayKapisiGec(kayit)) return;
        this.acik[id] = m.ac;
        this.acikKaydet();
        this.agacTazele(kayit.kaynak);
        return;
      }
      case "bolumGec": {
        // İstemci gövdeyi zaten gizledi ya da açtı; burada yalnız durum kalıcı yazılır.
        if (!(BOLUMLER as readonly unknown[]).includes(m.bolum) || typeof m.ac !== "boolean") return;
        this.acik[bolumAnahtari(m.bolum as BolumKimligi)] = m.ac;
        this.acikKaydet();
        return;
      }
      case "ac": {
        if (!kayit) return;
        if (kayit.kaynak === "ray") {
          const kod = this.g.yol.saglayici.ogeKodu(kayit.u.oge);
          if (kod) this.grafIsaretle(kod);
        }
        if (await this.onayKapisiGec(kayit)) return;
        const k = kayit.u.item.command;
        if (k) await vscode.commands.executeCommand(k.command, ...odakPaneldeArgumanlar(k.command, k.arguments ?? []));
        return;
      }
      case "onay": {
        // Karar kademesinin eylemleri (gerekçe taslağı, karar, vazgeçiş, bağlam kopyası) onay defterine iner.
        const ileti = m.ileti as { tur?: unknown } | undefined;
        const onay = this.g.makinist.onay;
        if (!onay || !ileti || typeof ileti !== "object" || !ONAY_ILETILERI.has(String(ileti.tur))) return;
        await onay.mesaj(ileti as PanelMesaji);
        return;
      }
      case "isaretle": {
        if (!kayit || kayit.kaynak !== "ray" || typeof m.deger !== "boolean") return;
        await this.g.yol.saglayici.kutuIsaretle(kayit.u.oge, m.deger);
        return;
      }
      case "eylem": {
        const komut = typeof m.komut === "string" ? m.komut : "";
        // KD-SNM-HATIRLATICI-KAPATMA: kapatma düğmesinin tek iletisi dosyaya yazmaz. Yazım onay iletisindedir.
        if (komut === "sarmal.hatirlaticiKapat") return;
        if (!kayit || !EYLEM_KOMUTLARI.has(komut) || !kayit.u.satir.eylemler.some((e) => e.komut === komut)) return;
        await vscode.commands.executeCommand(komut, kayit.u.oge);
        return;
      }
      case "hatirlaticiOnay": {
        if (!kayit?.u.satir.eylemler.some((e) => e.komut === "sarmal.hatirlaticiKapat")) return;
        const oldu = await vscode.commands.executeCommand("sarmal.hatirlaticiKapat", kayit.u.oge);
        if (oldu === true) {
          this.yaz({
            tip: "hatirlaticiGeriAlSun", id, ms: HATIRLATICI_GERI_ALMA_MS,
            metin: PANEL_METINLERI.hatirlaticiGeriMetni, etiket: PANEL_METINLERI.hatirlaticiGeriAl,
            ipucu: PANEL_METINLERI.hatirlaticiGeriAlIpucu,
          });
        }
        return;
      }
      case "hatirlaticiGeriAl": {
        if (!kayit?.u.satir.eylemler.some((e) => e.komut === "sarmal.hatirlaticiKapat")) return;
        await vscode.commands.executeCommand("sarmal.hatirlaticiGeriAl", kayit.u.oge);
        return;
      }
      case "gorunumSec": {
        // PNL-A10: düğme kendi ayarını yazar; ilgili sekme belge yeniden açılmadan değişir.
        const yuz = m.yuz;
        const ad = m.ad;
        const ayar = vscode.workspace.getConfiguration("sarmal");
        if (yuz === "miniGraf" && (GORUNUMLER as readonly unknown[]).includes(ad)) {
          await this.g.yol.miniGraf.gorunumSec(ad);
          return;
        }
        if (yuz === "tren" && (TREN_SEMA_GORUNUMLERI as readonly unknown[]).includes(ad)) {
          await ayar.update(TREN_SEMA_GORUNUM_AYARI, ad, vscode.ConfigurationTarget.Global);
          return;
        }
        if (yuz === "makinist" && makinistGorunumNormalle(ad) === ad) {
          await ayar.update(MAKINIST_GORUNUM_AYARI, ad, vscode.ConfigurationTarget.Global);
          return;
        }
        return;
      }
      case "komut": {
        const k = typeof m.href === "string" ? grafKomutu(m.href) : undefined;
        if (!k) return;
        // Mini Graf düğümü dosyayı editörde ilgili satırda açar ve odak panelde kalır (OZK-13).
        const ek = k.komut === "sarmal.dosyaAc" ? [ODAK_PANELDE] : [];
        await vscode.commands.executeCommand(k.komut, ...k.argumanlar, ...ek);
        return;
      }
      case "sinyalGit": { if (kayit?.kaynak === "ray") await this.sinyaleGit(id, m.acik === true); return; }
      case "trenGit": {
        // PNL-A11: şemanın ve profil kartının satırı tanımına gider. Webview dosya yolu göndermez; anahtar
        // eklentinin kendi Tren özetinden çözülür, çözülemeyen anahtar hiçbir dosya açmaz (OZK-13: odak panelde).
        const k = trenGitKonumu(this.g.tren.ozetAl(), m.anahtar);
        if (k) await vscode.commands.executeCommand("sarmal.dosyaAc", k.dosya, k.satir, ODAK_PANELDE);
        return;
      }
      case "trenGorunum": {
        // PNL-A13: kullanıcı Tren'de Plan ile Canlı arasında geçti; görünürlük kardeşe bildirilir.
        this.trenGorunumu = m.ad === "canli" && this.g.trenYuvasi?.canliVar() ? "canli" : "plan";
        this.canliGorunurlukYaz();
        return;
      }
      case "trenCanliEylem": { this.g.trenYuvasi?.eylem(m); return; }
      case "sekmeSirasi": { await this.siraYaz(m.sira); return; }
      case "hazir": { this.hazirSayisi += 1; return; }
      case "sinamaRapor": { this.sinamaRaporu = m.kayitlar; return; }
      case "kardes": {
        if (!this.kardesVar) return;
        try { await vscode.commands.executeCommand(TREN_KARDES_KOMUTU); } catch { /* kardeş kapanmış olabilir */ }
        return;
      }
      default: return;
    }
  }
}

/** Görünümü kaydeder (kapta tek görünüm). */
export function panelKaydi(context: vscode.ExtensionContext, g: PanelGirdileri): SarmalPaneliYuzu & { sekmeSecVeOdakla(s: SekmeKimligi): Promise<void> } {
  const panel = new SarmalPaneli(context, g);
  // Alttaki Sinyaller: soldaki Sinyaller bölümünün aynı çizimi, alt panelde geniş alanda.
  const alt = new SarmalPaneli(context, g, "sinyaller");
  const makinistAlt = new SarmalPaneli(context, g, "makinist");
  // Editör sekmesindeki panel: VS Code'un Aracılar penceresi eklentilerin yan panelini göstermez, sekmesini gösterir.
  const sekmeli = new SarmalPaneli(context, g, "sekme");
  panel.vekil = sekmeli;
  context.subscriptions.push(
    // Sekme sırasını paketin varsayılanına döndürür (PNL-A23).
    vscode.commands.registerCommand(SEKME_SIRASI_SIFIRLA_KOMUTU, () => panel.siraSifirla()),
    vscode.window.registerWebviewViewProvider(GORUNUS_PANEL, panel, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.registerWebviewViewProvider(GORUNUS_SINYAL_ALT, alt, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.registerWebviewViewProvider(GORUNUS_MAKINIST_ALT, makinistAlt, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.commands.registerCommand(PANEL_SEKMEDE_KOMUTU, () => sekmeli.sekmedeAc()),
    vscode.window.registerWebviewPanelSerializer(PANEL_SEKMESI_TURU, {
      deserializeWebviewPanel: async (p: vscode.WebviewPanel) => { sekmeli.sekmeyeKur(p); },
    }),
    // Durum çubuğundaki Dur ve Dikkat sayacı alttaki Sinyaller'i açar; açıkken bir daha basılınca kapatır.
    vscode.commands.registerCommand(SINYALLER_ODAK_KOMUTU, async () => {
      if (alt.gorunurMu()) { await vscode.commands.executeCommand("workbench.action.closePanel"); return; }
      // Soldaki şerit de Sinyaller'i seçer (öteki yollar seçimi oradan okur); görünüm altta, geniş alanda açılır.
      await panel.sekmeSec("sinyaller");
      try { await vscode.commands.executeCommand(`${GORUNUS_SINYAL_ALT}.focus`); } catch { await panel.sekmeSecVeOdakla("sinyaller"); }
    }),
  );
  return panel;
}
