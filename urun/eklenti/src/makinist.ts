// ═══════════════════════════════════════════════════════════════════════════
// makinist.ts — 🧑‍✈️ MAKINIST AĞACI (Founder 2026-10-21 · üçüncü hüküm)
//
//   Makinist (insan) bölümü TEK bir ağaçtır: Onaylar, Hatırlatıcılar, Fikirler
//   ve Durumlar (YUZ-3.5) bu ağacın üst düğümleridir. Gözlemler PNL-A09'dan beri (OZK-14)
//   Sinyaller sekmesinin ayrı bölümündedir (sinyaller.ts). Ağacın kendi TreeView'ü
//   yoktur (Founder 2026-10-21, dördüncü hüküm): Sarmal paneli (Makinist sekmesi)
//   sağlayıcıyı olduğu gibi okur ve satırları kendi webview'ünde çizer; bekleyen
//   kayıt sayısı panelin rozetine gider.
//
//   AĞAÇ KARAR VERMEZ VE VERİ ÜRETMEZ. Kaynakların verisi ve satır çizimi
//   mevcut sağlayıcılardan gelir (hatirlaticilar.ts · fikirler.ts
//   ve Onaylar defteri); burada yeni ayrıştırıcı ya da tarama yoktur. Alt düğümler
//   kaynağın KENDİ nesneleridir (sarmalaşmaz), böylece "satırı kopyala" gibi komutlar
//   kaynağın düğümünü olduğu gibi alır; sahip kaynak, nesneden bir `WeakMap` ile
//   bulunur.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { GORUNUS_MAKINIST, MAKINIST_GRUPLARI, type MakinistGrubu } from "./yuzey-cekirdek.ts";
import { MAKINIST_METINLERI } from "./yuzey-metinleri.ts";
import { satirIkonu } from "./ortak.ts";
import type { SatirSimgesi } from "./simge-cizelgesi.ts";
import type { OnayPaneli } from "./onay-paneli.ts";
import type { YuzDurumu } from "./ortak.ts";
import type { ProjePayi } from "./kapsam-sayaci.ts";


/** Ağacın üst düğümleri; kimlikleri sabittir. */
export interface MakinistGrupOgesi { readonly tur: "makinist-grup"; readonly grup: MakinistGrubu }

/** Mevcut bir ağaç sağlayıcısının ağaca verdiği yüz. */
export interface MakinistKaynagi {
  /** Satır sayısı; üst düğümün yanındaki sayı bunun kendisidir (ikinci bir sayaç yoktur). */
  kayitSayisi: number;
  /** Boşken ne yapılacağını söyleyen cümle; doluyken tanımsız (sağlayıcının kendi yüz durumundan). */
  gorunum?: YuzDurumu;
  readonly onDidChangeTreeData: vscode.Event<unknown>;
  getChildren(oge?: never): unknown[];
  getTreeItem(oge: never): vscode.TreeItem;
  /** Ateşlemiş hatırlatıcı sayısı (YUZ-3.4); yalnız Hatırlatıcılar kaynağında vardır ve dış rozete girer (PNL-A08). */
  readonly atesmisSayisi?: number;
  /** Ateşlemiş hatırlatıcıların proje kırılımı (çatı kapsamında rozetin ipucunda dökülür). */
  atesmisPaylari?(): ProjePayi[];
}

/**
 * Onaylar defteri için ağaç yüzü: satırlar kapılardır. `bugun` kararı bugün verilebilecek kapıları
 * (Onaylar grubu), `ileride` Adımı beklemede olan kapıları ("İleride onay isteyecek" grubu) taşır (PNL-A08).
 */
class OnayKaynagi implements MakinistKaynagi {
  readonly onDidChangeTreeData: vscode.Event<unknown>;
  gorunum: YuzDurumu = {};
  private readonly panel: OnayPaneli;
  private readonly kok: vscode.Uri | undefined;
  private readonly kume: "bugun" | "ileride";
  constructor(panel: OnayPaneli, kok: vscode.Uri | undefined, kume: "bugun" | "ileride" = "bugun") {
    this.panel = panel;
    this.kok = kok;
    this.kume = kume;
    this.onDidChangeTreeData = panel.onDegisti;
  }
  get kayitSayisi(): number { return this.kume === "bugun" ? this.panel.kapiSayisi : this.panel.ilerideKapiSayisi; }
  getChildren(): unknown[] {
    return this.panel.kapilar(this.kume).map((k) => ({ tur: "kapi", kayit: k }));
  }
  getTreeItem(oge: { tur: "kapi"; kayit: ReturnType<OnayPaneli["kapilar"]>[number] }): vscode.TreeItem {
    const { dosya, kapi } = oge.kayit;
    const item = new vscode.TreeItem(kapi.kod, vscode.TreeItemCollapsibleState.None);
    item.description = dosya.split(/[\\/]/).pop();
    item.tooltip = new vscode.MarkdownString(`${kapi.ne}\n\n${kapi.olcut}\n\n${MAKINIST_METINLERI.kapiIpucu}`);
    item.iconPath = satirIkonu(this.kok, "kapi", "uyari");
    item.contextValue = "sarmalOnayKapisi";
    item.command = { command: "sarmal.onayKapisiAc", title: MAKINIST_METINLERI.kapiIpucu, arguments: [dosya, kapi.satir, kapi.kod] };
    return item;
  }
}

const GRUP_SIMGESI: Readonly<Record<MakinistGrubu, SatirSimgesi>> = {
  onaylar: "kapi", ileride: "kapi", hatirlaticilar: "yerimi", fikirler: "fikir", durumlar: "konum",
};

export { GORUNUS_MAKINIST, MAKINIST_GRUPLARI, type MakinistGrubu };

/**
 * Grupların kaynakları; "İleride onay isteyecek" (PNL-A08) ve Durumlar (UYM-DRM-A02) kaynakları isteğe
 * bağlıdır, verilmeyen kaynağın grubu hiç çizilmez.
 */
export type MakinistKaynaklari = Readonly<Record<Exclude<MakinistGrubu, "ileride" | "durumlar">, MakinistKaynagi>>
  & { readonly ileride?: MakinistKaynagi; readonly durumlar?: MakinistKaynagi };

export class MakinistAgaci implements vscode.TreeDataProvider<unknown> {
  private readonly degisti = new vscode.EventEmitter<unknown>();
  readonly onDidChangeTreeData = this.degisti.event;
  private readonly gruplar: ReadonlyMap<MakinistGrubu, MakinistGrupOgesi> =
    new Map(MAKINIST_GRUPLARI.map((g) => [g, { tur: "makinist-grup" as const, grup: g }]));
  private readonly sahipler = new WeakMap<object, MakinistKaynagi>();

  private readonly kaynaklar: MakinistKaynaklari;
  private readonly kok: vscode.Uri | undefined;
  /** Onaylar defteri (PNL-A07): Sarmal paneli karar kademesini bu defterden çizer ve eylemleri ona iletir. */
  onay?: OnayPaneli;

  constructor(kaynaklar: MakinistKaynaklari, kok: vscode.Uri | undefined) {
    this.kaynaklar = kaynaklar;
    this.kok = kok;
  }

  /** Kaynak değiştiğinde ağacı bir kez tazeler; panel rozeti `rozetSayisi`ndan okur. */
  yenile(): void {
    this.degisti.fire(undefined);
  }

  private grupBaslik(g: MakinistGrubu): string {
    return { onaylar: MAKINIST_METINLERI.onaylar, ileride: MAKINIST_METINLERI.ileride,
      hatirlaticilar: MAKINIST_METINLERI.hatirlaticilar, fikirler: MAKINIST_METINLERI.fikirler,
      durumlar: MAKINIST_METINLERI.durumlar }[g];
  }

  /** Makinist sekmesinin rozeti: kararı bugün verilebilecek kapılar + hatırlatıcılar. */
  get rozetSayisi(): number {
    return this.kaynaklar.onaylar.kayitSayisi + this.kaynaklar.hatirlaticilar.kayitSayisi;
  }

  /** Kararı bugün verilebilecek kapı sayısı (PNL-A08): Onaylar grubunun sayısının kendisidir. */
  get onaySayisi(): number {
    return this.kaynaklar.onaylar.kayitSayisi;
  }

  /** Ateşlemiş hatırlatıcı sayısı (YUZ-3.4): Hatırlatıcılar kaynağının kendi kümesinden. */
  get atesmisSayisi(): number {
    return this.kaynaklar.hatirlaticilar.atesmisSayisi ?? 0;
  }

  /** Ateşlemiş hatırlatıcıların proje kırılımı. */
  atesmisPaylari(): ProjePayi[] {
    return this.kaynaklar.hatirlaticilar.atesmisPaylari?.() ?? [];
  }

  /**
   * Görünen üst düğümler: "İleride onay isteyecek" grubu yalnız böyle bir kapı varken görünür (PNL-A08);
   * Durumlar grubu kaynağı bağlandığında görünür ve kayıt yokken de boş durum cümlesiyle durur.
   */
  private gorunenGruplar(): MakinistGrubu[] {
    return MAKINIST_GRUPLARI.filter((g) =>
      g === "ileride" ? (this.kaynaklar.ileride?.kayitSayisi ?? 0) > 0
        : g === "durumlar" ? this.kaynaklar.durumlar !== undefined : true);
  }

  getChildren(oge?: unknown): unknown[] {
    if (!oge) return this.gorunenGruplar().map((g) => this.gruplar.get(g)!);
    const grup = (oge as Partial<MakinistGrupOgesi>).tur === "makinist-grup" ? (oge as MakinistGrupOgesi) : undefined;
    const kaynak = grup ? this.kaynaklar[grup.grup] : this.sahipler.get(oge as object);
    if (!kaynak) return [];
    const cocuklar = (kaynak.getChildren as (o?: unknown) => unknown[])(grup ? undefined : oge);
    for (const c of cocuklar) if (c && typeof c === "object") this.sahipler.set(c, kaynak);
    return cocuklar;
  }

  getTreeItem(oge: unknown): vscode.TreeItem {
    if ((oge as Partial<MakinistGrupOgesi>).tur === "makinist-grup") {
      const g = (oge as MakinistGrupOgesi).grup;
      const k = this.kaynaklar[g];
      if (!k) return new vscode.TreeItem("");
      const n = k.kayitSayisi;
      const item = new vscode.TreeItem(this.grupBaslik(g),
        n > 0 ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None);
      item.id = `makinist.${g}`;
      item.description = n > 0 ? String(n) : undefined;
      item.tooltip = g === "ileride" ? MAKINIST_METINLERI.ilerideIpucu : n > 0 ? undefined : k.gorunum?.message;
      // İleride onay isteyecek kapılar bugün bir şey istemez: grup gri durur ve dikkat çekmez (PNL-A08).
      item.iconPath = satirIkonu(this.kok, GRUP_SIMGESI[g], n > 0 && g !== "ileride" ? "bilgi" : "notr");
      item.contextValue = `sarmalMakinistGrubu.${g}`;
      return item;
    }
    const sahip = this.sahipler.get(oge as object);
    return sahip ? (sahip.getTreeItem as (o: unknown) => vscode.TreeItem)(oge) : new vscode.TreeItem("");
  }

  getParent(): undefined { return undefined; }
}

export interface MakinistGirdileri {
  onayPaneli: OnayPaneli;
  hatirlaticilar: MakinistKaynagi;
  fikirler: MakinistKaynagi;
  /** Durumlar yüzeyi (YUZ-3.5 · UYM-DRM-A02); verilmezse grup çizilmez. */
  durumlar?: MakinistKaynagi;
}

/** Ağacı kurar: kaynakların değişimi tek yenilemeye bağlanır; kendi görünümü yoktur. */
export function makinistKaydi(context: vscode.ExtensionContext, g: MakinistGirdileri): MakinistAgaci {
  const onay = new OnayKaynagi(g.onayPaneli, context.extensionUri);
  const ileride = new OnayKaynagi(g.onayPaneli, context.extensionUri, "ileride");
  const agac = new MakinistAgaci(
    { onaylar: onay, ileride, hatirlaticilar: g.hatirlaticilar, fikirler: g.fikirler, durumlar: g.durumlar },
    context.extensionUri,
  );
  agac.onay = g.onayPaneli;
  context.subscriptions.push(
    g.hatirlaticilar.onDidChangeTreeData(() => agac.yenile()),
    g.fikirler.onDidChangeTreeData(() => agac.yenile()),
    onay.onDidChangeTreeData(() => agac.yenile()),
  );
  if (g.durumlar) context.subscriptions.push(g.durumlar.onDidChangeTreeData(() => agac.yenile()));
  agac.yenile();
  return agac;
}
