// ═══════════════════════════════════════════════════════════════════════════
// durumlar.ts — 📍 DURUMLAR YÜZEYİ (YUZ-3.5 · UYM-DRM-A02)
//
//   Her projenin durum kaydı bugüne dek yalnız dosya ağacından elle açılarak
//   okunuyordu. Bu sağlayıcı kayıtları Makinist ağacının bir üst düğümü olarak
//   listeler: satır Projenin adını, kaydın tarihini ve sıradaki işi taşır ve
//   tıklandığında kaydın kaynağındaki satır açılır.
//
//   AĞAÇ TEK KADEMEDİR. Komşu yüzeyler Proje ile kayıt arasına bir kademe koyar,
//   çünkü bir Projenin birçok kaydı vardır; burada satırın kendisi Projedir.
//
//   YÜZEY YALNIZ GÖSTERİR (YUZ-3.5). Sağlayıcının dosyaya yazan hiçbir yolu
//   yoktur ve satırın tek komutu kaynağı açan komuttur; düzenlenebilir bir durum
//   yüzeyi kaydın ikinci yazarını doğururdu. Bu sınır nöbetle korunur
//   (sinama/durumlar.test.ts).
//
//   SAĞLAYICI KARAR VERMEZ. Sıra, etiket, gri açıklama ve ipucu saf çekirdeğin
//   tarifinden (durum-cekirdek.ts) gelir; kullanıcıya görünen cümleler metin
//   kataloğunda yaşar. Kayıtlar turun tek yayınından gelir; sağlayıcının kendi
//   taraması ve kendi sayacı yoktur.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { YUZEY_ACIKLAMALARI, YUZEY_BOS_DURUM, kaydaGitBasligi } from "./yuzey-metinleri.ts";
import { ayirtEdiciEkler, durumGorunumu, durumParmakIzi, durumlariSirala, type DurumSatiri } from "./durum-cekirdek.ts";
import { projeSatiriIkonu, type YuzDurumu } from "./ortak.ts";

/** Durum satırının bağlam değeri; satır eylemi taşımaz (panel-cekirdek.satirEylemleri). */
export const DURUM_SATIRI_BAGLAMI = "sarmalDurumKaydi";

interface PanelOge { readonly tur: "durum"; readonly kayit: DurumSatiri; readonly ek?: string }

export class Durumlar implements vscode.TreeDataProvider<PanelOge> {
  private degisti = new vscode.EventEmitter<PanelOge | void>();
  readonly onDidChangeTreeData = this.degisti.event;
  private kayitlar: readonly DurumSatiri[] = [];
  /** Aynı adı taşıyan satırların ayırt edici ekleri; `kayitlar` ile aynı sıradadır. */
  private ekler: readonly string[] = [];

  /** Yüzeyde yaşayan kayıt sayısı; üst düğümün yanındaki sayı bunun kendisidir. */
  get kayitSayisi(): number {
    return this.kayitlar.length;
  }

  gorunum?: YuzDurumu;
  /** Satır simgelerinin üretilmiş varyant kökü (kayıtta bağlanır). */
  eklentiKoku?: vscode.Uri;

  /** Dil ayarı değiştiğinde aynı kayıtları yeni okuma yüzüyle yeniden çizer. */
  diliTazele(): void {
    if (!this.gorunum) return;
    this.gorunum.description = YUZEY_ACIKLAMALARI.durumlar;
    this.bosDurumuGuncelle();
    this.degisti.fire();
  }

  /**
   * Defterden gelen kayıtları en yeniden eskiye dizerek yerleştirir. Aynı içerik
   * ikinci kez geldiğinde yenileme olayı üretilmez; ölçüyü saf çekirdeğin parmak
   * izi verir.
   */
  yerlestir(kayitlar: readonly DurumSatiri[]): void {
    const sirali = durumlariSirala(kayitlar);
    if (durumParmakIzi(this.kayitlar) === durumParmakIzi(sirali)) return;
    this.kayitlar = sirali;
    this.ekler = ayirtEdiciEkler(sirali);
    this.bosDurumuGuncelle();
    this.degisti.fire();
  }

  private bosDurumuGuncelle(): void {
    if (!this.gorunum) return;
    this.gorunum.message = this.kayitlar.length ? undefined : YUZEY_BOS_DURUM.durumlar;
  }

  getChildren(oge?: PanelOge): PanelOge[] {
    return oge ? [] : this.kayitlar.map((kayit, i) => ({ tur: "durum" as const, kayit, ek: this.ekler[i] }));
  }

  getTreeItem(oge: PanelOge): vscode.TreeItem {
    const g = durumGorunumu(oge.kayit, oge.ek);
    const item = new vscode.TreeItem(g.etiket, vscode.TreeItemCollapsibleState.None);
    item.description = g.aciklama;
    item.tooltip = g.ipucu;   // düz metin: panel ipucunu `title` niteliğine yazar
    // Satırın kendisi Projedir; simgesi Yol Haritasının varlık simgesi kuralından okunur (PNL-A25).
    item.iconPath = projeSatiriIkonu(this.eklentiKoku, oge.kayit.proje, "bilgi");
    item.contextValue = DURUM_SATIRI_BAGLAMI;
    item.command = { command: "sarmal.dosyaAc", title: kaydaGitBasligi(), arguments: [g.dosya, g.satir] };
    return item;
  }

  getParent(): undefined { return undefined; }
}

/**
 * Sağlayıcıyı kurar ve döndürür (Fikirler emsalinin ikizi). Ayrı görünümü yoktur:
 * Makinist ağacının bir üst düğümüdür (makinist.ts) ve alt paneldeki Makinist
 * görünümünde de aynı ağaçla çizilir.
 */
export function durumlarKaydi(context: vscode.ExtensionContext): Durumlar {
  const saglayici = new Durumlar();
  saglayici.eklentiKoku = context.extensionUri;
  saglayici.gorunum = { description: YUZEY_ACIKLAMALARI.durumlar, message: YUZEY_BOS_DURUM.durumlar };
  return saglayici;
}
