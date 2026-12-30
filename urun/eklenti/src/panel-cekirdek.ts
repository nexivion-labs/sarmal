// ═══════════════════════════════════════════════════════════════════════════
// panel-cekirdek.ts — 🧭 SARMAL PANELİNİN SAF ÇEKİRDEĞİ (vscode importsuz)
//
//   Founder 2026-10-21 (bağlayıcı çizim): Sarmal etkinlik çubuğu kabı TEK bir
//   webview görünümüdür (`sarmalPanel`). Kabın başlığının hemen altında sekme
//   şeridi durur; şeridin altından seçili sekmenin içeriği başlar. Kapta her an
//   yalnız bir görünüm görünür, böylece VS Code görünüm başlığını kap başlığıyla
//   birleştirir ve webview bütün yüksekliği kaplar. Founder 2026-10-27 (OZK-13):
//   sekmeler sırasıyla Ray · Tren · Makinist · Gözlemler · Ayarlar'dır.
//
//   Bu dosya üç iş yapar ve hiçbirinde VS Code'u tanımaz:
//     1. Mevcut AĞAÇ SAĞLAYICILARINI (Yol Haritası · Tren · Makinist) olduğu
//        gibi okur: `getChildren` ve `getTreeItem` çağrılır, yeni ayrıştırıcı ya
//        da tarama yoktur. Yalnız AÇIK düğümlerin çocukları üretilir; 700+
//        düğümlü bir projede kapalı varsayılanla çıktı küçük kalır.
//     2. Satırları, sekme şeridini ve bölümleri HTML'e çevirir (bütün metinler
//        kaçırılır; istemci betiğine hiçbir veri yorumlanacak metin olarak girmez).
//     3. Sekme kimliklerini, klavye komşuluğunu ve Mini Graf gövdesinin gölge
//        köke taşınmasını (stil seçicileri) saf işlevlerle karara bağlar.
// ═══════════════════════════════════════════════════════════════════════════

import { AYAR_METINLERI, PANEL_METINLERI, SINYAL_METINLERI, TREN_METINLERI } from "./yuzey-metinleri.ts";
import { BINA_STILI, binaBasligiHtml, type BinaBasligi } from "./bina-gorunum.ts";   // PNL-A31: binanın tepesi (ad ve logo)
import { GORUNUM_KAPAT_KOMUTU, GORUNUM_SEC_KOMUTU, type GrafGorunumu } from "./minigraf-gorunum.ts";
import { TREN_SEMA_GORUNUMLERI, type TrenSemaGorunumu } from "./tren-gorunum.ts";
import { PANEL_BETIGI, PANEL_STILI } from "./panel-betik.ts";
import { TREN_BETIGI, TREN_STILI } from "./tren-betik.ts";
import { TREN_CANLI_BETIGI, TREN_CANLI_STILI } from "./tren-canli-betik.ts";

// ── SEKMELER ────────────────────────────────────────────────────────────────

/** Şeritteki sekmeler, soldan sağa (OZK-13; dördüncü sekme OZK-14'ten beri Sinyaller'dir). */
export const SEKMELER = ["ray", "tren", "makinist", "sinyaller", "ayarlar"] as const;
export type SekmeKimligi = (typeof SEKMELER)[number];
/** İçeriği henüz kurulmamış sekme: yalnız boş durum cümlesi taşır (PNL-A03 sınırı). */
export type BosSekme = Extract<SekmeKimligi, "ayarlar">;

/**
 * SEKME SIRASI (PNL-A23 · OZK-14 DÖRDÜNCÜSÜ · Founder 2026-10-28). Beş sekmenin hepsi sürüklenerek
 * yeniden sıralanabilir; sıra kullanıcı ayarında (`sarmal.tabOrder`) durur ve ayar yoksa paketin
 * varsayılan sırası uygulanır. Sıra ile seçim ayrı şeylerdir: sırayı değiştirmek seçili sekmeyi
 * değiştirmez. Ayardan okunan değer güvenilmez ve bu işlevden geçer: dizi değilse varsayılana düşer;
 * bilinmeyen ve yinelenen kimlikler atılır; eksik kimlikler varsayılandaki sırasıyla sona eklenir.
 * Varsayılan da aynı kurala göre `SEKMELER`e karşı tamamlanır; bozuk bir paket varsayılanı da paneli
 * bozamaz. Sonuç her zaman beş kimliğin her birini tam bir kez taşır.
 */
export function sekmeSirasiNormalle(deger: unknown, varsayilan: unknown = SEKMELER): SekmeKimligi[] {
  const taban = Array.isArray(varsayilan) ? siraTamamla(varsayilan, SEKMELER) : [...SEKMELER];
  return Array.isArray(deger) ? siraTamamla(deger, taban) : taban;
}

function siraTamamla(dizi: readonly unknown[], eksikSirasi: readonly SekmeKimligi[]): SekmeKimligi[] {
  const sonuc: SekmeKimligi[] = [];
  for (const x of dizi) {
    if ((SEKMELER as readonly unknown[]).includes(x) && !sonuc.includes(x as SekmeKimligi)) sonuc.push(x as SekmeKimligi);
  }
  for (const s of eksikSirasi) if (!sonuc.includes(s)) sonuc.push(s);
  return sonuc;
}

/** İki sıra aynı mı (kimlikler aynı yerde mi)? */
export function ayniSira(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Bilinmeyen ya da bozuk değer Ray'e düşer (kalıcı durumdan okunan değer güvenilmez). */
export function sekmeNormalle(v: unknown): SekmeKimligi {
  return (SEKMELER as readonly unknown[]).includes(v) ? (v as SekmeKimligi) : "ray";
}

/** Klavye komşuluğu: oklar sarar, Home ve End uçlara gider; başka tuş seçimi değiştirmez. */
export function komsuSekme(secili: SekmeKimligi, tus: string): SekmeKimligi {
  const i = SEKMELER.indexOf(secili);
  switch (tus) {
    case "ArrowRight": return SEKMELER[(i + 1) % SEKMELER.length]!;
    case "ArrowLeft": return SEKMELER[(i - 1 + SEKMELER.length) % SEKMELER.length]!;
    case "Home": return SEKMELER[0]!;
    case "End": return SEKMELER[SEKMELER.length - 1]!;
    default: return secili;
  }
}

// ── KAÇIRMA VE KÜÇÜK YARDIMCILAR ─────────────────────────────────────────────

/** HTML metni ve nitelik değeri için kaçırma. */
export function kacir(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** SVG'yi tek satıra indirir: yorumlar atılır, boşluklar daralır (CSS veri adresi ve satır içi kullanım). */
export function svgKucult(svg: string): string {
  return svg.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
}

/** Kararlı kısa özet (FNV-1a, 32 bit): ikon sınıf adı içeriğe bağlıdır, sıraya değil. */
function ozet(metin: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < metin.length; i++) { h ^= metin.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

// ── İKON DEFTERİ ─────────────────────────────────────────────────────────────

/**
 * Satır ikonlarının defteri. Ağaç ikonları açık ve koyu tema için AYRI dosyalardır
 * (somut renkli, `iconPath` deseni); webview'de her satıra gömülmek yerine bir kez
 * CSS kuralı olarak yazılır, satır yalnız sınıf adı taşır. Böylece yüzlerce satırda
 * aynı çizim tekrar etmez.
 */
export class IkonDefteri {
  private readonly kayit = new Map<string, { a: string; k: string }>();

  /** Açık ve koyu çizimi kaydeder, satırın taşıyacağı sınıf adını verir. */
  ekle(acik: string, koyu: string): string {
    const a = svgKucult(acik);
    const k = svgKucult(koyu);
    const sinif = `i${ozet(a + "\u0001" + k)}`;
    this.kayit.set(sinif, { a, k });
    return sinif;
  }

  /** Kayıtlı bütün ikonların CSS kuralları (varsayılan açık, koyu temada koyu çizim). */
  stil(): string {
    const uri = (s: string): string => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
    const kurallar: string[] = [];
    for (const [sinif, { a, k }] of this.kayit) {
      kurallar.push(`.${sinif}{background-image:${uri(a)}}`);
      if (a !== k) {
        kurallar.push(`body.vscode-dark .${sinif},body.vscode-high-contrast:not(.vscode-high-contrast-light) .${sinif}{background-image:${uri(k)}}`);
      }
    }
    return kurallar.join("\n");
  }

  get boyut(): number { return this.kayit.size; }
}

// ── TEMA İKONLARI (codicon karşılıkları; webview'de codicon yazı tipi yoktur) ──

const TEMA_IKONLARI: Readonly<Record<string, string>> = {
  "pass-filled": `<circle cx="8" cy="8" r="6" fill="currentColor"/><path d="M5.2 8.2l1.9 1.9 3.7-3.9" fill="none" stroke="var(--vscode-sideBar-background,#fff)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  "pass": `<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.4 8.2l1.8 1.8 3.5-3.7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`,
  "circle-large-outline": `<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.3"/>`,
  "circle-slash": `<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4.2 11.8l7.6-7.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>`,
  // 🏢 PNL-A31 bina ağacı (Founder onayı 2026-11-04): codicon kimlikleri, panelin kendi çizimiyle.
  "organization": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="4.4" r="2"/><path d="M4.6 11.6a3.4 3.4 0 0 1 6.8 0"/><circle cx="3.2" cy="7.2" r="1.4"/><circle cx="12.8" cy="7.2" r="1.4"/><path d="M1 12.6a2.4 2.4 0 0 1 3-2.2M15 12.6a2.4 2.4 0 0 0-3-2.2"/></g>`,
  "law": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2v11M5 13.6h6M2.8 4.4h10.4M2.8 4.4 1.3 8.6M2.8 4.4l1.5 4.2M13.2 4.4l-1.5 4.2M13.2 4.4l1.5 4.2"/><path d="M1.1 8.6h3.4a1.7 1.7 0 0 1-3.4 0zM11.5 8.6h3.4a1.7 1.7 0 0 1-3.4 0z"/></g>`,
  // 🧱 IKD-BIN-E01 zemin katı (Founder kararı 2026-12-30): üst üste duran katmanlar.
  "layers": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2 L14 5.4 L8 8.6 L2 5.4 Z M2.6 8.4 L8 11.3 L13.4 8.4 M2.6 11 L8 13.9 L13.4 11"/></g>`,
  // 🏢 IKD-BIN-E05 ofis binası (Founder kararı 2026-12-31): pencereli bina ve yanında ek yapı; panelin kendi çizimi.
  "building": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 14 L3.2 2.4 L10.4 2.4 L10.4 14 M10.4 6.6 L13.2 6.6 L13.2 14 M1.8 14 L14.4 14"/><path d="M5.4 5 L5.5 5 M8.1 5 L8.2 5 M5.4 7.6 L5.5 7.6 M8.1 7.6 L8.2 7.6 M5.4 10.2 L5.5 10.2 M8.1 10.2 L8.2 10.2"/></g>`,
  "rocket": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.6c2.2 1.6 3.2 4 3 7l-1.4 2.4H6.4L5 8.6c-.2-3 .8-5.4 3-7z"/><circle cx="8" cy="6" r="1.1"/><path d="M5 8.6 3.2 10.8l2.4.5M11 8.6l1.8 2.2-2.4.5M7 13l1 1.6 1-1.6"/></g>`,
  "person": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5" r="2.6"/><path d="M3 14a5 5 0 0 1 10 0"/></g>`,
  "archive": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.8" y="2.6" width="12.4" height="3.2" rx=".6"/><path d="M2.8 5.8 L2.8 13.4 L13.2 13.4 L13.2 5.8 M6.4 8.4 L9.6 8.4"/></g>`,
  // Yönetim katının yasa grupları ve bina dışı klasör satırı (Founder onayı 2026-11-04 gecesi).
  "book": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4.2 C6.6 3 4.4 2.6 2 2.8 L2 12.6 C4.4 12.4 6.6 12.8 8 14 C9.4 12.8 11.6 12.4 14 12.6 L14 2.8 C11.6 2.6 9.4 3 8 4.2 Z M8 4.2 L8 14"/></g>`,
  "notebook": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.2" y="1.8" width="10" height="12.4" rx="1"/><path d="M5.6 1.8 L5.6 14.2 M2 4.6 L4.4 4.6 M2 8 L4.4 8 M2 11.4 L4.4 11.4 M7.8 5.2 L11 5.2 M7.8 7.6 L11 7.6"/></g>`,
  "verified": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.6 L9.6 2.9 L11.7 2.7 L12.2 4.8 L14 5.9 L13.2 7.9 L14 9.9 L12.2 11 L11.7 13.1 L9.6 12.9 L8 14.2 L6.4 12.9 L4.3 13.1 L3.8 11 L2 9.9 L2.8 7.9 L2 5.9 L3.8 4.8 L4.3 2.7 L6.4 2.9 Z"/><path d="M5.6 8 L7.3 9.7 L10.6 6.3"/></g>`,
  "symbol-color": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.8 A6.2 6.2 0 1 0 8 14.2 C9.2 14.2 9.6 13.4 9.2 12.6 C8.7 11.6 9.3 10.6 10.4 10.6 L11.8 10.6 A2.4 2.4 0 0 0 14.2 8.2 C14.2 4.6 11.4 1.8 8 1.8 Z"/><circle cx="5" cy="7" r=".9"/><circle cx="7.6" cy="4.6" r=".9"/><circle cx="10.8" cy="5.6" r=".9"/></g>`,
  "folder": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 3.4 L6.2 3.4 L7.6 5 L14.2 5 L14.2 13 L1.8 13 Z"/></g>`,
  // 🏛️ IKD-BIN-E02 yönetim katının üç kuvveti (Founder kararı 2026-12-30): yürütme ve yargı başlıkları.
  "checklist": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 4.2 L3.4 5.4 L5.4 3.2 M2.2 8.2 L3.4 9.4 L5.4 7.2 M2.2 12.2 L3.4 13.4 L5.4 11.2 M7.6 4.4 L13.8 4.4 M7.6 8.4 L13.8 8.4 M7.6 12.4 L13.8 12.4"/></g>`,
  "shield": `<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.8 L13.4 3.8 L13.4 7.6 C13.4 10.6 11.2 13 8 14.2 C4.8 13 2.6 10.6 2.6 7.6 L2.6 3.8 Z"/><path d="M5.6 8 L7.3 9.7 L10.6 6.2"/></g>`,
  "sync": `<g class="don"><path d="M13 8a5 5 0 0 1-8.6 3.5M3 8a5 5 0 0 1 8.6-3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M12.4 2.4l0 2.5H9.9M3.6 13.6v-2.5h2.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></g>`,
};

/** `sync~spin` gibi değiştiricili kimliğin gövdesi; bilinmeyen kimlik boş döner. */
function temaGovdesi(kimlik: string): string {
  const ad = kimlik.split("~")[0]!;
  return TEMA_IKONLARI[ad] ?? "";
}

/** Tema rengi kimliği (`charts.yellow`) → CSS değişkeni (`--vscode-charts-yellow`). */
export function temaRengiDegiskeni(kimlik: string): string {
  return `--vscode-${kimlik.replace(/\./g, "-")}`;
}

// ── AĞAÇ SAĞLAYICISINI SATIRLARA ÇEVİRME ────────────────────────────────────

/** `vscode.TreeItem` yüzünün bu çekirdeğin okuduğu en küçük hâli. */
export interface AgacOgesi {
  id?: string;
  label?: string | { label: string };
  description?: string | boolean;
  tooltip?: string | { value: string };
  iconPath?: unknown;
  /** 0 yaprak · 1 kapalı · 2 açık (`vscode.TreeItemCollapsibleState`). */
  collapsibleState?: number;
  command?: { command: string; arguments?: unknown[] };
  contextValue?: string;
  resourceUri?: { path: string };
  /** 0 işaretsiz · 1 işaretli (`vscode.TreeItemCheckboxState`); ayrıntılı biçimde `{ state }`. */
  checkboxState?: number | { state: number };
}

/** Ağaç sağlayıcısının bu çekirdeğin kullandığı yüzü. */
export interface AgacKaynagi {
  getChildren(oge?: unknown): readonly unknown[];
  getTreeItem(oge: unknown): AgacOgesi;
}

/** Satır eylemi (üzerine gelince beliren küçük düğme). */
export interface PanelEylemi {
  komut: string;
  ad: string;
  ikon: "kart" | "kopya" | "onay";
}

/** İkon çözümünün sonucu: dosyadan gelen çizim çifti ya da tema ikonu. */
export type IkonSonucu =
  | { tur: "dosya"; acik: string; koyu: string }
  | { tur: "tema"; ad: string; renk?: string };

export interface PanelSatiri {
  id: string;
  derinlik: number;
  etiket: string;
  aciklama: string;
  ipucu: string;
  ikonSinifi?: string;
  temaIkonu?: { ad: string; renk?: string };
  /** Adım satırı: açıklaması gerekçe cümlesidir. / The row of a Step; its note is a sentence. */
  step?: boolean;
  /** Yazı rengi için tema değişkeni adı (`--vscode-...`). */
  renk?: string;
  rozet?: string;
  /**
   * Ray satırının Dur ve Dikkat işareti (PNL-A21): `kendi` düğümün kendi tanılarını, `toplam` alt ağacının
   * tamamını sayar. Açık dal kendisini, kapalı dal toplamı gösterir; seçim CSS'te satırın açıklığına bağlıdır,
   * böylece dal webview'de açılıp kapanınca (PNL-A27) işaret eklentiyi beklemeden doğru sayıyı gösterir.
   */
  sinyal?: { kendi: { dur: number; dikkat: number }; toplam: { dur: number; dikkat: number } };
  /** Kutucuk durumu; tanımsızsa satırda kutucuk yoktur. */
  isaret?: boolean;
  /** "yaprak" · "kapali" · "acik". */
  durum: "yaprak" | "kapali" | "acik";
  /** Satırın bir komutu var (tıklayınca çalışır); yoksa tıklama aç-kapa yapar. */
  komutlu: boolean;
  eylemler: PanelEylemi[];
}

export interface UretilenSatir {
  satir: PanelSatiri;
  oge: unknown;
  item: AgacOgesi;
}

export interface UretimSecenekleri {
  /** Kullanıcının açık-kapalı tercihi; tercih yoksa düğümün kendi varsayılanı kullanılır. */
  acikMi(id: string, varsayilan: boolean): boolean;
  ikonCoz(iconPath: unknown): IkonSonucu | undefined;
  /** `resourceUri` karar yolu: yazı rengi ve rozet (yol-dekor.ts `dekorCoz` çağıran kabuk). */
  dekor(resourceUri: { path: string } | undefined): { renk?: string; rozet?: string } | undefined;
  eylemler(contextValue: string | undefined): PanelEylemi[];
  defter: IkonDefteri;
  /** Kimlik önekü (kaynaklar arası çakışmayı önler). */
  onek: string;
}

const etiketMetni = (l: AgacOgesi["label"]): string => (typeof l === "string" ? l : l?.label ?? "");
/**
 * Markdown ipucunun düz hâli: `title` niteliği biçim çizmez, yıldızı ve ters tırnağı olduğu gibi gösterir.
 * Yol örüntüsündeki yıldızlar (`src/**` + `/x`) kalın yazı işareti değildir ve yerinde kalır.
 * The plain form of a Markdown tooltip: a `title` attribute draws no formatting and shows stars and backticks as they are.
 * The stars of a path pattern (`src/**` + `/x`) are not bold marks and stay.
 */
export function plainTooltip(markdown: string): string {
  return markdown.split(/(`[^`\n]+`)/u).map((part, i) => i % 2 ? part.slice(1, -1) : part
    .replace(/^> ?/gmu, "")
    .replace(/\[([^\]\n]+)\]\((?:[a-z][a-z0-9+.-]*:)[^)\s]*\)/giu, "$1")
    .replace(/(^|[^\w*/])\*\*(?=\S)([^\n]*?\S)\*\*(?![\w*/])/gmu, "$1$2")).join("");
}

const ipucuMetni = (t: AgacOgesi["tooltip"]): string => (typeof t === "string" ? t : plainTooltip(t?.value ?? ""));

function durumunuBul(item: AgacOgesi, id: string, sec: UretimSecenekleri): "yaprak" | "kapali" | "acik" {
  const cs = item.collapsibleState ?? 0;
  if (cs === 0) return "yaprak";
  return sec.acikMi(id, cs === 2) ? "acik" : "kapali";
}

/** Bir öğeden satır kurar (ağaç gezisinden bağımsız: tek satır yamasında da kullanılır). */
export function satirKur(kaynak: AgacKaynagi, oge: unknown, id: string, derinlik: number, sec: UretimSecenekleri): UretilenSatir {
  const item = kaynak.getTreeItem(oge);
  const etiket = etiketMetni(item.label);
  const dekor = sec.dekor(item.resourceUri);
  const ikon = sec.ikonCoz(item.iconPath);
  const aciklama = typeof item.description === "string" ? item.description : "";
  const satir: PanelSatiri = {
    id, derinlik, etiket, aciklama,
    ipucu: ipucuMetni(item.tooltip) || [etiket, aciklama].filter(Boolean).join("  "),
    durum: durumunuBul(item, id, sec),
    komutlu: Boolean(item.command),
    eylemler: sec.eylemler(item.contextValue),
  };
  if (ikon?.tur === "dosya") satir.ikonSinifi = sec.defter.ekle(ikon.acik, ikon.koyu);
  else if (ikon?.tur === "tema") satir.temaIkonu = { ad: ikon.ad, renk: ikon.renk };
  if (item.contextValue === "adim") satir.step = true;
  if (dekor?.renk) satir.renk = dekor.renk;
  if (dekor?.rozet) satir.rozet = dekor.rozet;
  if (item.checkboxState !== undefined) {
    satir.isaret = (typeof item.checkboxState === "number" ? item.checkboxState : item.checkboxState.state) === 1;
  }
  return { satir, oge, item };
}

/**
 * Sağlayıcının düğümlerini derinlik öncelikli düz satır listesine açar. Açık düğümlerin
 * altı her zaman listededir; kapalı düğümlerin altı ÖNDEN `onden` kapalı kademe kadar
 * listeye girer (PNL-A27). Webview böylece görünen her kapalı dalın çocuklarını elinde
 * tutar ve dalı eklentiye sormadan anında açar. Bütün ağacı göndermek ölçüldü ve
 * reddedildi: Sarmal deposunun planında 11 608 satır, 6,2 MB ve 761 ms'lik üretim her
 * turda eklentinin iş parçacığını tutuyordu. Görünen satırlar `gorunurSatirlar`, çizim
 * kapalı dalın çocuklarını çizilmeyen bir `<template>` içine koyan `satirlarHtml` ile
 * ayrılır. Önden üretilmemiş bir kapalı dalın şablonu yoktur ve o dal eklentiye sorulur.
 * Kardeşler arasında aynı etiket tekrarlanırsa kimlik sıra sayısıyla ayrılır.
 */
export function satirlariUret(kaynak: AgacKaynagi, sec: UretimSecenekleri, onden = 1): UretilenSatir[] {
  const cikti: UretilenSatir[] = [];
  const gez = (ust: unknown | undefined, ustId: string, derinlik: number, kalan: number): void => {
    const cocuklar = kaynak.getChildren(ust);
    const sayac = new Map<string, number>();
    for (const c of cocuklar) {
      const item0 = kaynak.getTreeItem(c);
      const taban = item0.id ?? (etiketMetni(item0.label) || "?");
      const n = sayac.get(taban) ?? 0;
      sayac.set(taban, n + 1);
      const id = `${ustId}/${n ? `${taban}#${n}` : taban}`;
      const u = satirKur(kaynak, c, id, derinlik, sec);
      cikti.push(u);
      // Açık dalın altı aynı payla, kapalı dalın altı pay kalmışsa bir eksik payla üretilir.
      if (u.satir.durum === "acik") gez(c, id, derinlik + 1, kalan);
      else if (u.satir.durum === "kapali" && kalan > 0) gez(c, id, derinlik + 1, kalan - 1);
    }
  };
  gez(undefined, sec.onek, 0, onden);
  return cikti;
}

/**
 * Derinlik öncelikli bütün satır listesinden görünenler (PNL-A27): bütün ataları açık
 * olan satırlar. Kapalı bir satırın altındaki her satır, o satırın derinliğine dönene
 * dek gizlidir.
 */
export function gorunurSatirlar<T extends { satir: Pick<PanelSatiri, "derinlik" | "durum"> }>(tum: readonly T[]): T[] {
  const cikti: T[] = [];
  let kapaliDerinlik = Infinity;
  for (const u of tum) {
    if (u.satir.derinlik > kapaliDerinlik) continue;
    kapaliDerinlik = u.satir.durum === "acik" ? Infinity : u.satir.derinlik;
    cikti.push(u);
  }
  return cikti;
}

/**
 * Hedef öğenin kimliğini bulur. `gez` verilen öğenin altına inilip inilmeyeceğini
 * söyler (Ray değiştirme yalnız varlık düğümlerinin içinde arar, bütün ağacı gezmez).
 * Kimlik, `satirlariUret` ile birebir aynı kuralla kurulur. Bulunamazsa `undefined`.
 */
export function ogeKimligiBul(
  kaynak: AgacKaynagi, hedef: unknown, onek: string, gez: (oge: unknown) => boolean,
): { id: string; atalar: string[] } | undefined {
  const ara = (ust: unknown | undefined, ustId: string, atalar: string[]): { id: string; atalar: string[] } | undefined => {
    const sayac = new Map<string, number>();
    for (const c of kaynak.getChildren(ust)) {
      const item = kaynak.getTreeItem(c);
      const taban = item.id ?? (etiketMetni(item.label) || "?");
      const n = sayac.get(taban) ?? 0;
      sayac.set(taban, n + 1);
      const id = `${ustId}/${n ? `${taban}#${n}` : taban}`;
      if (c === hedef) return { id, atalar };
      if (gez(c)) {
        const bulunan = ara(c, id, [...atalar, id]);
        if (bulunan) return bulunan;
      }
    }
    return undefined;
  };
  return ara(undefined, onek, []);
}

// ── SATIR VE AĞAÇ HTML'İ ─────────────────────────────────────────────────────

const OK_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const EYLEM_SVG: Readonly<Record<PanelEylemi["ikon"], string>> = {
  kart: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="3" width="11" height="10" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5 6.2h6M5 8.6h6M5 11h3.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
  kopya: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.4" y="5.4" width="7.6" height="8.1" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M10.6 3.3L10.6 3.1a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1l0 6.3a1 1 0 0 0 1 1h.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
  onay: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5.4 8.2l1.8 1.8 3.5-3.7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

/**
 * Yol haritasında dar panelde kısalan yarı (panel-betik.ts). Kısa not (sayaç, tarih) kesilince anlamsız kalır: ad kısalır.
 * Uzun döküm ve cümlede ad kalır, dökümün sonu kısalır. Adım satırı ikisini birlikte kısaltır.
 * Which half of a roadmap row gives way in a narrow panel: the name before a short note, the tail of a long note before the name.
 */
function noteLength(s: PanelSatiri): "short" | "long" | undefined {
  return !s.id.startsWith("ray/") || s.step || !s.aciklama ? undefined : s.aciklama.length <= 30 ? "short" : "long";
}

/** Tek satırın HTML'i. */
export function satirHtml(s: PanelSatiri): string {
  const oznitelik = [
    `class="sat"`, `role="treeitem"`, `data-id="${kacir(s.id)}"`, `data-d="${s.derinlik}"`,
    `aria-level="${s.derinlik + 1}"`, `tabindex="-1"`, `style="--d:${s.derinlik}"`,
    `title="${kacir(s.ipucu)}"`,
  ];
  if (s.komutlu) oznitelik.push(`data-komut="1"`);
  const note = noteLength(s);
  if (note) oznitelik.push(`data-note="${note}"`);
  if (s.durum !== "yaprak") oznitelik.push(`aria-expanded="${s.durum === "acik"}"`);
  const ok = `<span class="ok">${s.durum === "yaprak" ? "" : OK_SVG}</span>`;
  const kutu = s.isaret === undefined ? ""
    : `<input type="checkbox" class="kt"${s.isaret ? " checked" : ""} aria-label="${kacir(s.etiket)}">`;
  let ikon = "";
  if (s.temaIkonu) {
    const stil = s.temaIkonu.renk ? ` style="color:var(${temaRengiDegiskeni(s.temaIkonu.renk)})"` : "";
    ikon = `<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"${stil}>${temaGovdesi(s.temaIkonu.ad)}</svg>`;
  } else if (s.ikonSinifi) {
    ikon = `<span class="ik ${s.ikonSinifi}" aria-hidden="true"></span>`;
  }
  const renk = s.renk ? ` style="color:var(${temaRengiDegiskeni(s.renk)})"` : "";
  const rozet = s.rozet ? `<span class="rz"${renk} aria-hidden="true">${kacir(s.rozet)}</span>` : "";
  const isaret = s.sinyal ? raySinyalIsareti(s.sinyal, s.durum === "yaprak") : "";
  const eylemler = s.eylemler.length
    ? `<span class="eyler">${s.eylemler.map((e) => {
        const onay = e.komut === "sarmal.hatirlaticiKapat"
          ? ` data-onay-metni="${kacir(PANEL_METINLERI.hatirlaticiOnayMetni)}" data-onayla="${kacir(PANEL_METINLERI.hatirlaticiOnayla)}"`
            + ` data-vazgec="${kacir(PANEL_METINLERI.hatirlaticiVazgec)}" data-geri="${kacir(PANEL_METINLERI.hatirlaticiGeriAl)}"`
            + ` data-geri-metni="${kacir(PANEL_METINLERI.hatirlaticiGeriMetni)}" data-geri-ipucu="${kacir(PANEL_METINLERI.hatirlaticiGeriAlIpucu)}"`
          : "";
        return `<button type="button" class="ey" data-komut="${kacir(e.komut)}" title="${kacir(e.ad)}" aria-label="${kacir(e.ad)}"${onay}>${EYLEM_SVG[e.ikon]}</button>`;
      }).join("")}</span>`
    : "";
  return `<div ${oznitelik.join(" ")}>${ok}${kutu}${ikon}<span class="et"${renk}>${kacir(s.etiket)}</span>`
    + (s.aciklama ? `<span class="ac">${kacir(s.aciklama)}</span>` : "") + isaret + rozet + eylemler + `</div>`;
}

/**
 * Ray satırındaki Dur ve Dikkat işareti (PNL-A21): sıfır olmayan bandın rozeti. Dal satırı iki kümeyi
 * taşır; `sny-acik` dal açıkken (kendi tanıları), `sny-kapali` kapalıyken (alt ağacın toplamı) görünür.
 */
function raySinyalIsareti(s: NonNullable<PanelSatiri["sinyal"]>, yaprak: boolean): string {
  const kume = (n: { dur: number; dikkat: number }, sinif: string): string => (n.dur + n.dikkat > 0
    ? `<span class="${sinif}" title="${kacir(SINYAL_METINLERI.rayIsaretIpucu(n.dur, n.dikkat))}">`
      + (n.dur ? `<span class="rozet dur">${n.dur}</span>` : "") + (n.dikkat ? `<span class="rozet dikkat">${n.dikkat}</span>` : "") + `</span>`
    : "");
  const ic = yaprak ? kume(s.kendi, "sny-acik sny-kapali") : kume(s.kendi, "sny-acik") + kume(s.toplam, "sny-kapali");
  return ic ? `<span class="sny" role="button" data-sinyal-git="1">${ic}</span>` : "";
}

/** Satır listesinin HTML'i. */
/**
 * Satır listesinin çizimi. Kapalı satırın altındaki satırlar (liste derinlik öncelikli
 * olduğu için hemen ardından gelenler) çizilmeyen bir `<template data-ust="<kimlik>">`
 * içine konur (PNL-A27): veri webview'dedir, düzen ve boyama dal ilk açılana dek
 * yapılmaz. Şablonun içinde açık dallar düz, kapalı dallar yine şablon olarak durur.
 * `sonra` bir satırın hemen ardına basılacak ek çizimi verir (Makinist'te kapının
 * karar kademesi). Yalnız görünen satırlar verilirse çizim eskisinin aynısıdır.
 */
export function satirlarHtml(satirlar: readonly PanelSatiri[], sonra?: (s: PanelSatiri) => string): string {
  let i = 0;
  const parca = (ustId: string | undefined): string => {
    let html = "";
    while (i < satirlar.length && (ustId === undefined || satirlar[i]!.id.startsWith(`${ustId}/`))) {
      const s = satirlar[i++]!;
      html += satirHtml(s) + (sonra?.(s) ?? "");
      if (s.durum === "kapali") {
        const ic = parca(s.id);
        if (ic) html += `<template data-ust="${kacir(s.id)}">${ic}</template>`;
      }
    }
    return html;
  };
  return parca(undefined);
}

// ── MİNİ GRAF GÖVDESİNİ GÖLGE KÖKE HAZIRLAMA ────────────────────────────────

/**
 * Mini Graf çizicileri tam belge döndürür (`<html><meta><style>…<body>…`). Gölge
 * kökte `body` ve `:root` seçicileri eşleşmez; bu yüzden stil bloklarındaki `body{`
 * ve `:root{` seçicileri `:host{` olur, belge sarmalayıcıları atılır ve gövde ile
 * stiller tek parça verilir. `:root` çevrilmezse satır yüksekliği (`--sat`), kademe
 * girintisi (`--g`) ve kılavuz rengi (`--iz`) tanımsız kalır: satırlar 22 yerine
 * yaklaşık 17 piksel çizilir, 22 piksellik düzene göre çizilen bağ şeridi satırların
 * altından taşar ve gövdeyi uzatır; aşağı kaydıran kullanıcı yazısız çizgiler görür
 * ve yapışkan sekme şeridi gövdenin sonunda ekrandan çıkar.
 * Çizimin kendisine DOKUNULMAZ (Founder: Mini Graf görünüşü aynen kalır).
 */
export function grafParcasi(belge: string): string {
  const stiller = [...belge.matchAll(/<style>([\s\S]*?)<\/style>/g)]
    .map((m) => `<style>${m[1]!.replace(/(^|\})(\s*)(?:body|:root)\s*\{/g, "$1$2:host{")}</style>`).join("");
  const govde = /<body[^>]*>([\s\S]*?)<\/body>/.exec(belge)?.[1] ?? "";
  return `${stiller}${govde}`;
}

// ── BÖLÜMLER ─────────────────────────────────────────────────────────────────

export interface RayBolumu {
  /**
   * 🏢 PNL-A31: kat alanı taşıyan çalışma alanında yol haritasının tepesindeki bina başlığı. Başlık "Yol
   * Haritası" bölüm başlığının ÜSTÜNDE durur ve kök satırının yerini alır (Founder onayı 2026-11-04 gecesi).
   */
  bina?: BinaBasligi;
  /** Tepeye taşınan kök satırının Dur ve Dikkat sayıları (alt ağacın toplamı). */
  binaSinyali?: PanelSatiri["sinyal"];
  agac: string;
  /** Yol Haritası boşken ağaç yerine gösterilen cümle. */
  bosMesaj?: string;
  /** Mini Graf tam belgesi; tanımsızsa Mini Graf bölümü hiç çizilmez (ayar kapalı). */
  graf?: string;
  /** Katlanmış bölümler (eski ayrı görünümlerin başlığına tıklayınca kapanması gibi). */
  kapali?: Readonly<Partial<Record<BolumKimligi, boolean>>>;
}

/** Ray sekmesinin katlanabilen bölümleri. */
export const BOLUMLER = ["agac", "graf"] as const;
export type BolumKimligi = typeof BOLUMLER[number];
/** Bölümün katlanma durumunun açık-kapalı haritasındaki anahtarı (satır kimlikleriyle çakışmaz). */
export const bolumAnahtari = (b: BolumKimligi): string => `bolum:${b}`;

/**
 * Katlanan bölüm başlığı. Eski panelde Yol Haritası ve Mini Graf ayrı VS Code görünümleriydi ve
 * başlıklarına tıklayınca katlanıyordu (Founder 2026-10-22); başlık düğmedir, ok taşır ve
 * `aria-expanded` bildirir. Gövde `hidden` ile gizlenir; içindeki parça kimlikleri değişmez.
 */
function bolumBasligi(b: BolumKimligi, ad: string, kapali: boolean, araya: boolean): string {
  return `<h2 class="bas${araya ? " araya" : ""}"><button type="button" class="bb" data-bolum="${b}" aria-expanded="${!kapali}"`
    + ` aria-controls="bolum-${b}"><span class="ok">${OK_SVG}</span>${kacir(ad)}</button></h2>`;
}

/**
 * Ray sekmesi: "YOL HARİTASI" başlığı ve ağaç, ardından Mini Graf. Her bölüm başlığıyla birlikte
 * kendi sütununda (`.kol`) durur ve sütunlar `.ray-duzen` içinde dizilir. Geniş ve alçak panelde
 * (Founder'ın alt paneli, PNL-A03) sütunlar yan yana yayılır, dar panelde alt alta akar; bu karar
 * yalnız stildedir (panel-betik.ts), HTML iki ölçüde de aynıdır.
 */
export function rayBolumuHtml(b: RayBolumu): string {
  const baslik = PANEL_METINLERI.yolHaritasiBasligi.toLocaleUpperCase(PANEL_METINLERI.dil);
  const kapali = (k: BolumKimligi): boolean => b.kapali?.[k] === true;
  const govde = (k: BolumKimligi, ic: string): string => `<div id="bolum-${k}" class="bolum"${kapali(k) ? " hidden" : ""}>${ic}</div>`;
  const kolon = (k: BolumKimligi, ic: string): string => `<div class="kol" data-kol="${k}">${ic}</div>`;
  const ag = b.bosMesaj
    ? `<p class="bos">${kacir(b.bosMesaj)}</p>`
    : `<div id="agac" role="tree" aria-label="${kacir(baslik)}">${b.agac}</div>`;
  const bos = b.bosMesaj ? `<div id="agac" role="tree" hidden></div>` : "";
  const graf = b.graf === undefined ? ""
    : kolon("graf", bolumBasligi("graf", PANEL_METINLERI.miniGrafBasligi.toLocaleUpperCase(PANEL_METINLERI.dil), kapali("graf"), true)
      + govde("graf", `<div id="graf"></div><template id="graf-sablon">${grafParcasi(b.graf)}</template>`));
  const tepe = b.bina ? `<div id="${BINA_TEPESI_KIMLIGI}">${binaTepesiIcerik(b.bina, b.binaSinyali)}</div>` : "";
  return `<div class="ray-duzen">${kolon("agac", tepe + bolumBasligi("agac", baslik, kapali("agac"), false) + govde("agac", `${ag}${bos}`))}${graf}</div>`;
}

/** Ray sekmesinin tepesindeki bina başlığının parça kimliği (ağaç tazelenince yalnız bu parça yazılır). */
export const BINA_TEPESI_KIMLIGI = "bina-tepe";

/** Tepedeki bina başlığının içi: ad, logo, açıklama ve Dur ile Dikkat toplamı. */
export function binaTepesiIcerik(bina: BinaBasligi, sinyal?: PanelSatiri["sinyal"]): string {
  return binaBasligiHtml(bina, sinyal ? binaTepesiIsareti(sinyal) : "");
}

/**
 * Tepedeki bina başlığının Dur ve Dikkat sayıları: kök satırının bütün alt ağacının toplamı. Başlık bir
 * ağaç satırı olmadığı için açık-kapalı ayrımı yoktur ve sayılar yalnız bilgi verir.
 */
export function binaTepesiIsareti(s: NonNullable<PanelSatiri["sinyal"]>): string {
  const n = s.toplam;
  if (n.dur + n.dikkat <= 0) return "";
  return `<span class="sny" title="${kacir(SINYAL_METINLERI.rayIsaretIpucu(n.dur, n.dikkat))}">`
    + (n.dur ? `<span class="rozet dur">${n.dur}</span>` : "") + (n.dikkat ? `<span class="rozet dikkat">${n.dikkat}</span>` : "") + `</span>`;
}

/**
 * 🏢 PNL-A31 (Founder onayı 2026-11-04 gecesi): binası çizilen kök satırını ağaçtan ayırır. Şirket yalnız
 * bir kez, tepedeki başlıkta görünür; kökün alt ağacındaki satırlar bir kademe yukarı çıkar ve katlar
 * doğrudan "Yol Haritası" başlığının altında açılır. Satır kimlikleri değişmez, böylece açık-kapalı
 * tercihleri ve tıklama iletileri aynı satırlara gider. `kok` ağaçta kök kademesinde yoksa liste olduğu
 * gibi döner.
 */
export function binaKokunuAyir<T extends { satir: PanelSatiri; oge: unknown }>(
  tum: readonly T[], kok: unknown,
): { tepe?: T; satirlar: T[] } {
  const tepe = tum.find((u) => u.oge === kok && u.satir.derinlik === 0);
  if (!tepe) return { satirlar: [...tum] };
  const onek = `${tepe.satir.id}/`;
  const satirlar: T[] = [];
  for (const u of tum) {
    if (u === tepe) continue;
    if (u.satir.id.startsWith(onek)) u.satir.derinlik -= 1;
    satirlar.push(u);
  }
  return { tepe, satirlar };
}

/** Tren şemasının iki parçası (tren-gorunum.ts `trenSemaHtml`): sol sütundaki şema ve sağ sütundaki profil. */
export interface TrenSemaParcalari { sema: string; profil: string }

/** Kardeş eklentinin Canlı görünümü (PNL-A13 · tren-yuvasi.ts): gövde ve seçicinin ipucu. */
export interface TrenCanliParcasi { html: string; ipucu: string }

/** Öğe METNİ için kaçırma: yalnız `&`, `<` ve `>` (kardeşin gövdesi belgeye ham girmez, metin olarak taşınır). */
function metinKacir(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Canlı yuvasının çizimi (PNL-A13): "Plan | Canlı" seçicisi ve Canlı kabı. Kardeşin gövdesi gizli bir
 * öğenin METNİDİR; istemci betiği onu Canlı kabının gölge köküne yazar (tren-canli-betik.ts). Seçim
 * webview'dedir; kayıt seçimi değiştirmez ve açılış Plan görünümüyle başlar.
 */
export function trenCanliHtml(c: TrenCanliParcasi): string {
  const dugme = (ad: "plan" | "canli", metin: string, sec: boolean, ipucu = ""): string =>
    `<button type="button" class="tr-gs" role="tab" data-tren-gorunum="${ad}" aria-selected="${sec}" tabindex="${sec ? 0 : -1}"`
    + `${ipucu ? ` title="${kacir(ipucu)}"` : ""}>${kacir(metin)}</button>`;
  return `<div class="tr-gorunumler" role="tablist" aria-label="${kacir(TREN_METINLERI.gorunumSeridi)}">`
    + dugme("plan", TREN_METINLERI.planGorunumu, true) + dugme("canli", TREN_METINLERI.canliGorunumu, false, c.ipucu) + `</div>`
    + `<div class="tr-canli" role="tabpanel" aria-label="${kacir(TREN_METINLERI.canliGorunumu)}">`
    + `<div id="tren-canli-veri" hidden>${metinKacir(c.html)}</div><div id="tren-canli"></div></div>`;
}

/**
 * Tren sekmesi (PNL-A11 · PNL-A12): solda ajanların şirket şeması, sağda profil kartı ve altında
 * geliştirmedeki işin ağacı (son Koşum mührü ve Adım zincirleri). Geniş panelde iki sütun yan yana
 * durur ve her biri kendi içinde kayar; dar panelde alt alta akar. Ajan, Adım ve mühür yoksa yalnız
 * boş durum cümlesi görünür; ağacın kabı her durumda yerindedir.
 */
export function trenBolumuHtml(sema: TrenSemaParcalari, agac: string, bos: boolean, kardesVar: boolean, canli?: TrenCanliParcasi): string {
  const kardes = kardesVar
    ? `<p class="kardes"><a href="#" data-kardes="1" role="button">${kacir(PANEL_METINLERI.kardesBaglantisi)}</a></p>`
    : "";
  // PNL-A13: kardeşin Canlı görünümü kayıtlıysa seçici ve Canlı kabı açık yüzün yanına eklenir; açık yüz sarılmaz.
  const yuva = canli ? trenCanliHtml(canli) : "";
  if (bos) return `${yuva}<p class="bos">${kacir(TREN_METINLERI.bosDurum)}</p><div id="tren-agac" role="tree" hidden></div>${kardes}`;
  const is = `<section class="tr-is"><div id="tren-agac" role="tree" aria-label="${kacir(PANEL_METINLERI.sekmeAdi("tren"))}">${agac}</div></section>`;
  return `${yuva}<div class="tren-duzen"><div class="tr-sol">${sema.sema}</div><div class="tr-yan">${sema.profil}${is}${kardes}</div></div>`;
}

/** Makinist satır yüksekliği (PNL-A10). Varsayılan bugünkü 22 pikselik satırdır. */
export const MAKINIST_GORUNUMLERI = ["sik", "standart", "genis"] as const;
export type MakinistGorunumu = (typeof MAKINIST_GORUNUMLERI)[number];
export function makinistGorunumNormalle(v: unknown): MakinistGorunumu {
  return (MAKINIST_GORUNUMLERI as readonly unknown[]).includes(v) ? v as MakinistGorunumu : "standart";
}

/** Makinist sekmesi: dört açılır grup. Görünüm yalnız kabın niteliğidir (PNL-A10). */
export function makinistBolumuHtml(agac: string, gorunum: MakinistGorunumu = "standart"): string {
  return `<div id="makinist-agac" role="tree" data-gorunum="${makinistGorunumNormalle(gorunum)}" aria-label="${kacir(PANEL_METINLERI.sekmeAdi("makinist"))}">${agac}</div>`;
}

/** Ayarlar sekmesinin Görünüm bölümü (PNL-A10). Her yüz kendi seçeneklerini taşır; seçili olan basılıdır. */
export interface AyarGorunumu { miniGraf: GrafGorunumu; tren: TrenSemaGorunumu; makinist: MakinistGorunumu }
/** Mini Graf sırası Founder'ın saydığı sıradır: ağaç, ilerleme, klasik. */
const AYAR_SECENEKLERI: Record<keyof AyarGorunumu, readonly string[]> = {
  miniGraf: ["agac", "ilerleme", "klasik"],
  tren: TREN_SEMA_GORUNUMLERI,
  makinist: MAKINIST_GORUNUMLERI,
};
export function ayarlarGorunumHtml(secili: AyarGorunumu): string {
  const gruplar = (Object.keys(AYAR_SECENEKLERI) as Array<keyof AyarGorunumu>).map((yuz) => {
    const dugmeler = AYAR_SECENEKLERI[yuz].map((ad) => {
      const basili = secili[yuz] === ad;
      return `<button type="button" class="ayar-sec" data-gorunum-yuz="${yuz}" data-gorunum-ad="${ad}" aria-pressed="${basili ? "true" : "false"}">${kacir(AYAR_METINLERI.secenek(yuz, ad))}</button>`;
    }).join("");
    return `<div class="ayar-grup" data-yuz="${yuz}"><h3 id="ayar-ad-${yuz}">${kacir(AYAR_METINLERI.yuz(yuz))}</h3><div class="ayar-secenekler" role="group" aria-labelledby="ayar-ad-${yuz}">${dugmeler}</div></div>`;
  }).join("");
  return `<section id="ayarlar-gorunum" class="ayar-gorunum"><h2 class="bas">${kacir(AYAR_METINLERI.baslik.toLocaleUpperCase(PANEL_METINLERI.dil))}</h2>${gruplar}</section>`;
}

/**
 * Sinyaller sekmesi (PNL-A09 · OZK-14): Dur, Dikkat ve Bilgi bantları ile ayrı Gözlemler
 * bölümü tek ağaçtadır; ağaç sinyaller.ts sağlayıcısından gelir. Kapsamda hiç kayıt
 * yoksa kısa bir boş durum cümlesi gösterilir ve ağacın kabı yine yerinde durur.
 */
export function sinyallerBolumuHtml(agac: string, bos: boolean): string {
  const etiket = kacir(PANEL_METINLERI.sekmeAdi("sinyaller"));
  return bos
    ? `<p class="bos">${kacir(SINYAL_METINLERI.bos)}</p><div id="sinyaller-agac" role="tree" aria-label="${etiket}" hidden></div>`
    : `<div id="sinyaller-agac" role="tree" aria-label="${etiket}">${agac}</div>`;
}

/** Ayarlar sekmesi bu Adımda yalnız boş bölüm olarak doğar; içeriği sonraki Adımların işidir. */
export function bosSekmeHtml(s: BosSekme): string {
  return `<p class="bos" data-bos-sekme="${s}">${kacir(PANEL_METINLERI.bosSekme(s))}</p>`;
}

// ── TAM BELGE ────────────────────────────────────────────────────────────────

export type SekmeSimgeleri = Record<SekmeKimligi, string>;

/** Bir sekmenin bölümü: içerik HTML'i ve satır ikonlarının CSS kuralları. */
export interface SekmeBolumu { html: string; ikonStili: string }

export interface PanelBelgesi {
  /** Seçili sekme: şeritte işaretlidir ve yalnız onun bölümü görünür. */
  sekme: SekmeKimligi;
  /**
   * Beş sekmenin bölümü (PNL-A18). Hepsi webview'de hazır durur; sekme geçişi eklentiye
   * gidip gelen bir yanıt beklemez, yalnız hangi bölümün görüneceğini değiştirir.
   */
  bolumler: Readonly<Record<SekmeKimligi, SekmeBolumu>>;
  simgeler: SekmeSimgeleri;
  nonce: string;
  /** `webview.cspSource` (sınamada boş verilebilir). */
  cspSource: string;
  /** Alt paneldeki görünüm: sekme şeridi gizlenir, yalnız seçili bölüm görünür. */
  tekBolum?: boolean;
  /** Makinist sekmesinin yanındaki sayı (bekleyen kayıt); 0 ise gizli. */
  rozet: number;
  /** Sinyaller sekmesinin yanındaki Dur ve Dikkat sayıları (PNL-A09); 0 olan gizlidir. */
  sinyalRozeti?: { dur: number; dikkat: number };
  /** Şeritteki sekme sırası (PNL-A23); verilmezse `SEKMELER`. Normallenmiş olmalıdır (`sekmeSirasiNormalle`). */
  sira?: readonly SekmeKimligi[];
}

/** Satır içi SVG simgesi: yalnız kaynak dosyanın kendi svg'si; küçük şeride göre 14 piksele indirilir (PNL-A03). */
function simgeSvg(svg: string): string {
  return svgKucult(svg).replace(/^<svg /, `<svg width="14" height="14" aria-hidden="true" focusable="false" `);
}

/** Sinyaller sekmesinin iki rozeti: Dur ve Dikkat sayıları; sıfır olan gizlidir. */
function sinyalRozetleriHtml(r: { dur: number; dikkat: number }): string {
  const tek = (sinif: "dur" | "dikkat", n: number): string =>
    `<span class="rozet ${sinif}"${n > 0 ? "" : " hidden"}>${n > 0 ? n : ""}</span>`;
  return `<span class="sinyal-rozetleri" title="${kacir(SINYAL_METINLERI.rozetIpucu(r.dur, r.dikkat))}">${tek("dur", r.dur)}${tek("dikkat", r.dikkat)}</span>`;
}

/**
 * Sekme şeridi. Düğmeler verilen sırayla dizilir ve sürüklenebilir (PNL-A23); rozetler kendi düğmesinin
 * içinde durduğu için sırayla birlikte taşınır. Sıra ne olursa olsun seçili sekme `secili`dir.
 */
export function sekmeSeridiHtml(secili: SekmeKimligi, simgeler: SekmeSimgeleri, rozet: number,
  sinyalRozeti: { dur: number; dikkat: number } = { dur: 0, dikkat: 0 }, sira: readonly SekmeKimligi[] = SEKMELER): string {
  const dugmeler = sekmeSirasiNormalle(sira).map((s) => {
    const sec = s === secili;
    const sayi = s === "makinist"
      ? `<span class="rozet"${rozet > 0 ? "" : " hidden"}>${rozet > 0 ? rozet : ""}</span>`
      : s === "sinyaller" ? sinyalRozetleriHtml(sinyalRozeti) : "";
    const etiket = s === "makinist" ? PANEL_METINLERI.makinistEtiketi(rozet)
      : s === "sinyaller" ? PANEL_METINLERI.sinyallerEtiketi(sinyalRozeti.dur, sinyalRozeti.dikkat) : PANEL_METINLERI.sekmeAdi(s);
    return `<button type="button" class="sekme" role="tab" id="sekme-${s}" aria-controls="panel-${s}" data-sekme="${s}" aria-selected="${sec}" tabindex="${sec ? 0 : -1}" aria-label="${kacir(etiket)}"`
      + ` draggable="true" title="${kacir(`${PANEL_METINLERI.sekmeIpucu(s)}\n${PANEL_METINLERI.sekmeTasimaIpucu}`)}">${simgeSvg(simgeler[s])}<span class="sk-ad">${kacir(PANEL_METINLERI.sekmeAdi(s))}</span>${sayi}</button>`;
  }).join("");
  return `<nav class="seritler" role="tablist" aria-label="${kacir(PANEL_METINLERI.seritEtiketi)}">${dugmeler}</nav>`;
}

/**
 * Sekmenin bölüm kabı (PNL-A18): sekme kimliğini taşır ve yalnız seçili sekmeninki görünür. Eklentiden
 * gelen her güncelleme hedefini kendi sekmesinin kabının içinde arar; bir sekmenin içeriği başka bir
 * sekmenin kabına yazılamaz.
 */
export function sekmePaneliHtml(s: SekmeKimligi, secili: SekmeKimligi, icerik: string): string {
  return `<div id="panel-${s}" class="sekme-paneli" role="tabpanel" data-sekme="${s}" aria-labelledby="sekme-${s}"${s === secili ? "" : " hidden"}>${icerik}</div>`;
}

/** Webview'in tam belgesi: şerit, beş sekmenin bölümü, betik. Bölümler ilk çizimle birlikte gelir. */
/**
 * Alt paneldeki tek bölümlü görünümün stili: sekme şeridi gizlidir, uzun satır kesilmez ve alt satıra
 * sarılır, satırın düğmeleri (kopyalama) üzerine gelmeden de görünür.
 */
const TEK_BOLUM_STILI = ".tek .seritler{display:none}"
  + ".tek .sat{height:auto;min-height:22px;align-items:flex-start;white-space:normal;padding-top:3px;padding-bottom:3px}"
  + ".tek .et{flex:0 1 auto;min-width:0;overflow:visible;text-overflow:clip;white-space:normal}"
  + ".tek .ac{flex:0 0 auto;max-width:60%;overflow:visible;text-overflow:clip;white-space:normal}"
  + ".tek .eyler{display:inline-flex}";

export function panelHtml(b: PanelBelgesi): string {
  const csp = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `script-src 'nonce-${b.nonce}'`,
    `img-src data: ${b.cspSource}`.trim(),
    `font-src ${b.cspSource}`.trim(),
  ].join("; ");
  return `<!DOCTYPE html><html lang="${PANEL_METINLERI.dil}"><head><meta charset="UTF-8">`
    + `<meta http-equiv="Content-Security-Policy" content="${csp}">`
    + `<meta name="viewport" content="width=device-width, initial-scale=1.0">`
    + `<title>${kacir(PANEL_METINLERI.panelAdi)}</title>`
    + `<style>${PANEL_STILI}${TREN_STILI}${TREN_CANLI_STILI}${BINA_STILI}${b.tekBolum ? TEK_BOLUM_STILI : ""}</style>`
    // Her sekmenin satır ikonları kendi stil öğesindedir: bir sekmenin güncellemesi ötekinin ikonlarını silmez.
    + SEKMELER.map((s) => `<style id="ikon-stil-${s}">${b.bolumler[s].ikonStili}</style>`).join("")
    + `</head><body${b.tekBolum ? ' class="tek"' : ""}>`
    + sekmeSeridiHtml(b.sekme, b.simgeler, b.rozet, b.sinyalRozeti, b.sira)
    + `<div id="icerik">${SEKMELER.map((s) => sekmePaneliHtml(s, b.sekme, b.bolumler[s].html)).join("")}</div>`
    + `<script nonce="${b.nonce}">${PANEL_BETIGI}${TREN_BETIGI}${TREN_CANLI_BETIGI}</script></body></html>`;
}

// ── KOMUT KÖPRÜSÜ ───────────────────────────────────────────────────────────

/** İzinli komut köprüsü: Mini Graf bağları yalnız bu üç komutu çalıştırabilir. */
export const GRAF_KOMUTLARI: ReadonlySet<string> = new Set(["sarmal.dosyaAc", GORUNUM_SEC_KOMUTU, GORUNUM_KAPAT_KOMUTU]);
/** Satır eylemi olarak çalıştırılabilen komutlar (satırın kendi eylem listesinde de bulunmalıdır). */
export const EYLEM_KOMUTLARI: ReadonlySet<string> = new Set(["sarmal.koniKart", "sarmal.satiriKopyala", "sarmal.hatirlaticiKapat"]);

/** Satırın bağlam değerinden eylem düğmeleri (üzerine gelince beliren küçük düğmeler). */
export function satirEylemleri(contextValue: string | undefined): PanelEylemi[] {
  if (!contextValue) return [];
  const kopya: PanelEylemi = { komut: "sarmal.satiriKopyala", ad: PANEL_METINLERI.satiriKopyala, ikon: "kopya" };
  if (contextValue === "adim") return [{ komut: "sarmal.koniKart", ad: PANEL_METINLERI.koniKarti, ikon: "kart" }];
  if (contextValue === "sarmalHatirlaticiAtesledi") {
    return [{ komut: "sarmal.hatirlaticiKapat", ad: PANEL_METINLERI.hatirlaticiKapat, ikon: "onay" }, kopya];
  }
  if (/^sarmal(Hatirlatici|Bildirim|Fikir|Sinyal)/.test(contextValue)) return [kopya];
  return [];
}

/** `command:kimlik?[argümanlar]` bağını ayrıştırır; izinsiz komut ya da bozuk argüman `undefined` döner. */
export function grafKomutu(href: string): { komut: string; argumanlar: unknown[] } | undefined {
  if (!href.startsWith("command:")) return undefined;
  const govde = href.slice("command:".length);
  const i = govde.indexOf("?");
  const komut = i < 0 ? govde : govde.slice(0, i);
  if (!GRAF_KOMUTLARI.has(komut)) return undefined;
  let argumanlar: unknown[] = [];
  if (i >= 0) {
    try {
      const ham = JSON.parse(decodeURIComponent(govde.slice(i + 1))) as unknown;
      argumanlar = Array.isArray(ham) ? ham : [ham];
    } catch { return undefined; }
  }
  if (komut === "sarmal.dosyaAc" && !(typeof argumanlar[0] === "string" && typeof argumanlar[1] === "number")) return undefined;
  if (komut === GORUNUM_SEC_KOMUTU && typeof argumanlar[0] !== "string") return undefined;
  return { komut, argumanlar };
}

