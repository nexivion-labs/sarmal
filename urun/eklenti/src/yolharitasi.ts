// ═══════════════════════════════════════════════════════════════════════════
// yolharitasi.ts — 🚂 Yol Haritası Paneli (EKL-F7 · Founder tasarımı 2026-07-06)
//
//   Plan ağacı, Problems'ı kirletmeden KENDİ panelinde yaşar:
//     Blok(tren) → Faz(ray) → Katman → Adım(kutucuk ☐/☑)
//   • Durum dilin parametresidir (durum: beklemede|geliştirmede|tamamlandı);
//     panel yalnız AYNADIR — tek doğruluk kaynağı .sar dosyası (DIL-2 ruhu).
//   • Kutucuk tıklanınca dosyaya WorkspaceEdit ile yazılır (zombi-tampon
//     çakışması sınıfı doğmaz); dosya değişince panel kendini yeniler.
//   • Faz/Blok durumu TÜRETİLMİŞTİR: [tamam/toplam] sayacı çocuklardan
//     hesaplanır, dosyaya YAZILMAZ (çift-kayıt yasağı — DIL-2).
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { readFileSync } from "node:fs";
import { dirname, basename, join } from "node:path";
import type { Dugum, Program } from "../../cekirdek/src/sozdizim.ts";
import { yuzeyAdi, tarihRozetiKisa, baslikDuzeni } from "../../cekirdek/src/baslik.ts";   // YUZ: yüzey kodu değil adı gösterir, ad başlık düzeniyle yazılır
import { OlayHatti, TekUcusKilidi } from "./izleyici-cekirdek.ts";   // 🛰️ iz hattı hâlâ kendi olay hattıyla ve kendi kilidiyle koşar (PRF-TA-A03 sınırı)
import { dagKur, topolojikSira, type Dag, type DagDugum } from "../../cekirdek/src/dag.ts";   // 🕰️ MIM-1.2: kardeş Faz sırasının anahtarı motordan (Founder 2026-08-25) · ORK-4: ortak kodun ayrıştırılmış anahtarı motorun kendi çözücüsünden (KPS-KOD-A01)
import { etkiCoz, type EtkiSonuc } from "../../cekirdek/src/etki.ts";       // VIT-GRAF-A03: etkiler düğümleri aynı motor
import { koniCikar, koniAlani } from "../../cekirdek/src/koni.ts";     // VIT-GRAF-A04: kart koniyi TEK kaynaktan çıkarır; koniAlani → rapor/yama (STR-4 · NTK-A07)
import { kurallariCikar, dugumeDusenKurallar, kuralNe, KAPSAM_JOKER, type KuralBilgi } from "../../cekirdek/src/kuralci.ts";   // #7: Adım'a düşen kurallar (kapsam TEK KAYNAK)
import { degerBicimle, satirdaDegerDegistir } from "../../cekirdek/src/deger-yaz.ts";
import { geciktir, nabizAbone } from "./nabiz.ts";   // EKL-F9-A07/A08: tek geciktirici + tek kalp (aktif-varlık nabzı ZRF-A06)
import { programAl } from "./onbellek.ts";   // VIT-GRAF-A05: imleç-takibi paylaşımlı AST'den okur
import { GOMULU_KAYIT } from "./gomulu-kanon.ts";   // tip simgeleri kanondan — koni-kartı/hover yüzü (ikon katmanı YUZ-4.2)
import { anadizinBul } from "../../cekirdek/src/denetci.ts";   // DIL-1.2: varlık girişi desenle bulunur (yalnız tur DIŞI aidiyet sorusu için)
import { belirtecle } from "../../cekirdek/src/belirtec.ts";   // 🪆 varlık kimliği AĞAÇTAN okunur; ikinci bir okuma kuralı yazılmaz
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { kapsayiciEvre, gecisSinifla, yasakGecisMesaji, type DurumGecisleri } from "../../cekirdek/src/durum.ts";   // YUZ-4 tek tanım + TUR-2 durum makinesi (Adım sayaçlarının türetmesi PRF-TA-A03 ile çekirdeğe indi)
import { YURUTUCU_ROLU } from "../../cekirdek/src/kopru/iz.ts";   // HST-MTR-A04: yürütücü satırı yazanla aynı sabitten tanınır
import { containerStatus } from "./minigraf-cekirdek.ts";
import { miniGrafKaydi, type MiniGrafGorunumu, type OdakKapisi, type MeyveKapisi } from "./minigraf.ts";   // VIT-GRAF-A08: yol haritasının altındaki mini graf
import {
  EKSEN_TIPLERI, eksenSvgVaryanti, aileyeCevir, satirSvgGovdesi,
  type EksenTipi, type SatirSimgesi, type AnlamRengi,
} from "./simge-cizelgesi.ts";   // VIT-KIMLIK-A03/A05: geometrik aile TEK kaynaktan · A07: webview işaretleri de buradan
import { satirIkonu } from "./ortak.ts";   // VIT-KIMLIK-A05: satır simgelerinin iki-tema köprüsü
import {
  varlikUstleri, enDerinVarlik, varlikSimgesi, grafImzasi, SiraBellegi, cagirCevrimi,
  anadizinHaritasi, evrenCozucu, ogeleriTopla, planAlani, varlikCozucu, varlikKimligi, varliklariKur, koksuzVarlik,
  KOKSUZ_VARLIK_TIPI,
  dagDugumunuCoz,   // ORK-4: ortak kodun panel karşılığı (KPS-KOD-A01 · panel yarısı)
  kardesKarsilastir,   // MIM-1.2: kardeş sırası motorun Faz karşılaştırıcısından (KPS-SIR-A01)
  binaAgaci, binaBirimi, kapsamIcinde, kendiDeposuMu, klasorSayimi, musteriAdi, type BinaDugumu, type BinaRolu,   // PNL-A31: çalışma alanının bina ağacı ve eklentinin kendi deposu
  type PlanOgesi, type PlanVarligi, type VarlikKimligi,
} from "./yolharitasi-cekirdek.ts";   // 🪆 EKL-F7-A09: küme ilişkisi vscode'suz çekirdekten · ⚡ PRF-A06: kenar imzası + topolojik sıra belleği · 🗺️ PRF-TA-A03: öğe toplama ile varlık kurulumu
import { sonTurGoruntusu, turGoruntusunuDinle, type TurGoruntusu } from "./tur-goruntusu.ts";   // 🗺️ PRF-TA-A03: panelin TEK veri kaynağı turun yayınıdır
import {
  IZ_METINLERI, YOL_METINLERI, YUZEY_BOS_DURUM, BINA_METINLERI,
} from "./yuzey-metinleri.ts";
import {
  binaOku, logoCoz, projeKitapliklari, projeProfili, yasaKuralSayisi, ucKuvvetOku, yolDuzle, ZEMIN_KATI,
  type Bina, type BinaKitapligi, type BinaProfili, type UcKuvvet, type Yasa, type YasaDugumu,
} from "../../cekirdek/src/bina.ts";   // PNL-A31: binanın katları ve yönetim katının yasası motorun kendi okumasından
import { panelLanguage, statusWord, typeWord, valueWord } from "./panel-words.ts";   // Sarmal sözcükleri okuyanın dilinde / Sarmal's words in the reader's language
import { canonicalOf, wordFor } from "../../cekirdek/src/vocabulary.ts";
import { sourceLanguage } from "../../cekirdek/src/file-language.ts";
import { projectLanguage } from "../../cekirdek/src/project-language.ts";
import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { readSwitch } from "./settings.ts";
import { CLOSE_STEP_COMMAND, StepClosingPanel } from "./step-closing-panel.ts";   // tamamlandı yalnız kapanış kapısından yazılır / done is written only through the closing gate
import { BINA_SIMGESI } from "./bina-gorunum.ts";   // PNL-A31: bina ağacının codicon tablosu (tek kaynak)
import { join as yolBirlestir, resolve as yolCoz } from "node:path";

// ── YUZ-4 RENK KANUNU (Founder kilidi 2026-07-12): renk = YALNIZ DURUM kanalı.
//    Karar mantığı SAF modülde (yol-dekor.ts — davranış testli, Terra-RED
//    onarımı); burada yalnız vscode kabuğu yaşar. Tip zaten üç kanalda konuşur
//    (ikon şekli + kod öneki + girinti) — yazıya tip yüklemek yasak.
import { dekorCoz, DURUM_ROZET, DURUM_ANAHTAR, DURUM_ANLAMI, type Durum } from "./yol-dekor.ts";

// ── 📏 PANEL SAYAÇLARI (PRF-TA-A03) ─────────────────────────────────────────
//   Kabul ölçütü "panelin doğrudan dosya araması ve belge açma sayısı sıfırdır"
//   diyor. Bir iddia ancak sayılabiliyorsa kanıtlanabilir; sayaçlar bu yüzden
//   üretimin içindedir ve dış yüzden okunur (onay-tarayici.ts `tarayiciOlcumleri`
//   deseni).
//
//   SAYAÇLAR CANLIDIR ve bu bilinçlidir: `dosyaAramasi` ile `belgeAcma` bu
//   modüldeki HER `findFiles` ve HER `openTextDocument` çağrısını sayar, hiç
//   kıpırdamayan bir sayaç hiçbir şey ölçmediği için. Bugün ikisini de PANEL TURU
//   artırmaz: arama yalnız izlerin kendi hattında (Adımın sınırı dışında), belge
//   açma yalnız kullanıcının kendi gezinmesinde (satıra atlama ile kutucuk yazımı)
//   yaşar. Ölçüt bu yüzden bir TUR ölçütüdür: bir panel turunda `goruntuTuru` bir
//   artarken bu iki sayaç kıpırdamaz, ki gerçek kabuk nöbeti (PRF-TA-A04) tam
//   olarak bunu okuyabilsin.
const panelSayacı = {
  goruntuTuru: 0, tamDegisim: 0, izTuru: 0, dosyaAramasi: 0, belgeAcma: 0,
};

/** Panelin bugünkü sayaçları — nöbet bu kapıdan okur. */
export function panelOlcumleri(): Readonly<typeof panelSayacı> {
  return { ...panelSayacı };
}

/** Nöbet için: sayaçları sıfırlar. Üretim yolu bunu çağırmaz. */
export function panelOlcumleriniSifirla(): void {
  panelSayacı.goruntuTuru = 0; panelSayacı.tamDegisim = 0; panelSayacı.izTuru = 0;
  panelSayacı.dosyaAramasi = 0; panelSayacı.belgeAcma = 0;
}

// Tip kimliği ŞEKİLDE yaşar (YUZ-4 aynen): kapsayıcı satırın şekli
// Founder'ın 2026-07-28'de galeriden seçtiği GEOMETRİK SVG ailesidir
// (VIT-KIMLIK-A03 · tek kaynak: simge-cizelgesi.ts + medya/simgeler rafı).
// VIT-KIMLIK-A05: codicon geri-düşüş çizelgesi SÖKÜLDÜ — kök bilinmeyen
// kurulumda satır simgesiz kalır (uydurma yapılmaz, hazır ikona dönülmez).
// Yazı rengi tip DEĞİL (YUZ-4; YUZ-4.1 gereği rayRenkleri paleti söküldü).

// Varlık satırının simgesi artık sabit değil tipe bağlıdır (EKL-F7-A09 küme
// kimliği): çalışma alanı İSTASYON, proje ile uygulama SEFER — seçim
// yolharitasi-cekirdek.ts içindeki varlikSimgesi işlevinden okunur.

/** Panel satırını DURUMA boyar; blokaj `!` rozeti kapsayıcıdan köke tırmanır
 *  (ikon rengi ÇALINMAZ). Karar yol-dekor.dekorCoz'da — burada yalnız sarma. */
export class YolRenklendirici implements vscode.FileDecorationProvider {
  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    if (uri.scheme !== "sarmal-yol") return undefined;
    const [anahtar, blokluHam] = uri.path.slice(1).split("/");
    const d = dekorCoz(anahtar, Number(blokluHam ?? "0") || 0);
    return d
      ? new vscode.FileDecoration(d.rozet, d.ipucu, d.renk ? new vscode.ThemeColor(d.renk) : undefined)
      : undefined;
  }
}

/** 🏦 VARLIK EKSENİ (MIM-1, Founder 2026-07-06): panel kökü = gerçek varlık/proje
 *  düğümü (ÇalışmaAlanı|Proje|Uygulama — ana.sar'dan). Bloklar altına biner;
 *  aidiyet = dosyanın bağlı olduğu ana.sar kökü (MIM-3: klasör=ayna, kod=kanun). */
//  PRF-TA-A03: kaydın kendisi vscode'suz çekirdektedir (yolharitasi-cekirdek.ts);
//  panel yalnız kimlik türünü, yani gerçek `Uri`yi yerine koyar.
type Varlik = PlanVarligi<vscode.Uri>;
type PanelOge = Varlik | Oge | Kosum | Bilgi | BilgiGrup | KatOge;
/**
 * 🏢 PNL-A31: bina ağacının plan düğümü olmayan satırı: kat bandı, varlık kökü olmayan ofis, Kitaplık
 * grubu (müşteri dâhil) ya da bina dışı satırı. Nesne tur ömürlüdür, böylece açık-kapalı tercihi ve geri
 * dönüş zinciri aynı satırda kalır. Satırın bütün metni ve simgesi kurulurken bina ağacından okunur.
 */
interface KatOge {
  tur: "kat";
  /** `yasa`: yönetim katı projesinin yasa grubu ya da yasa düğümü; `klasor`: bina dışındaki projesiz Kitaplık. */
  bicim: "kat" | "ofis" | "grup" | "musteri" | "disari" | "yasa" | "klasor";
  /** Satırın kararlı kimliği (çalışma alanının kökü ve Kitaplık dizini ya da kat numarası). */
  anahtar: string;
  ad: string;
  aciklama: string;
  ipucu: string;
  /** Codicon kimliği (`BINA_SIMGESI`); kat bandı simgesizdir. */
  ikon?: string;
  cocuklar: PanelOge[];
  ust: PanelOge;
  /** Tıklanınca tanımına gidilen düğümün konumu (yasa satırları). */
  hedef?: { dosya: string; satir: number };
  /** Tıklanınca gezginde gösterilen klasör (bina dışı klasör satırı). */
  klasor?: string;
  /** Satır kapalı doğar (yasa grupları ve yasa düğümleri). */
  kapali?: boolean;
}
/**
 * 🏢 PNL-A31 (Founder hükmü 2026-11-04 gecesi): yönetim katı projesinin yasa görünümü. Yönetim katı proje
 * çağırmaz: katın altında proje satırı, plan ağacı ve sayaç yoktur, yalnız yasa grupları durur.
 */
interface YasaGorunumu {
  yasa: Yasa;
  /** Projenin üç kuvveti; yasama bölümü `yasa` ile aynı okumadır (IKD-BIN-E02). / The three powers of the project. */
  kuvvet: UcKuvvet;
  /** Kat başlığına (ya da projenin yasa başlığına) tıklanınca açılan Anayasa düğümü. */
  hedef?: { dosya: string; satir: number };
  /** Yönetmelik satırı sayısı (Mekanizma, Politika ve Mevzuat). */
  yonetmelik: number;
}

/**
 * 🏢 PNL-A31: bina dışındaki projesiz bir Kitaplığın klasör sayımı. Dizinin yalnız doğrudan çocuklarının
 * adları okunur (tek `readdir`, tur başına Kitaplık başına bir kez); mühürlü klasörlerin içine inilmez.
 */
function binaKlasorAdlari(dizin: string): Array<{ ad: string; dizin: boolean }> {
  try { return readdirSync(dizin, { withFileTypes: true }).map((g) => ({ ad: g.name, dizin: g.isDirectory() })); } catch { return []; }
}

/** 🏢 PNL-A31: bina ağacındaki bir varlık satırının rolü; simge ve (ofiste) ad ile çocuklar buradan gelir. */
interface BinaYeri {
  rol: BinaRolu | "ofis";
  /** Ofis satırında Kitaplığın adı ve proje sayısı. */
  ad?: string;
  birim?: number;
  /** Ofis satırında Kitaplık düzeninden kurulan çocuklar (varlığın kendi plan ögelerinden önce). */
  cocuklar?: PanelOge[];
  /** Proje eklentinin kendi deposudur: satır roket yerine Sarmal'ın marka simgesini taşır. */
  marka?: boolean;
}

/**
 * 🏢 PNL-A31: bina ağacının TEK disk okuma kapısı. Okunanlar yalnız iki küçük dosyadır: bina
 * içindeki varlık köklerinin git yapılandırması (eklentinin kendi deposunu tanımak için) ve çalışma
 * alanının logosu. Okuma yalnız kat alanı taşıyan bir çalışma alanında ve tur başına bir kez yapılır.
 */
function binaDosyasi(yol: string): string | undefined {
  try { return statSync(yol).isFile() ? readFileSync(yol, "utf8") : undefined; } catch { return undefined; }
}

/**
 * 🏢 PNL-A31: bir varlık kökünün git yapılandırma metni. `.git` bir klasörse onun `config` dosyası, bir
 * dosyaysa (çalışma ağacı) gösterdiği git dizininin ortak dizinindeki `config` okunur. Git deposu
 * olmayan ya da okunamayan kökte tanımsızdır; karar tanımsızı "kendi deposu değil" sayar.
 */
function gitYapilandirmasi(kok: string): string | undefined {
  const git = yolBirlestir(kok, ".git");
  if (!existsSync(git)) return undefined;
  const dogrudan = binaDosyasi(yolBirlestir(git, "config"));
  if (dogrudan !== undefined) return dogrudan;
  const m = /^gitdir:\s*(.+)$/m.exec(binaDosyasi(git) ?? "");
  if (!m) return undefined;
  const gitDizini = yolCoz(kok, m[1]!.trim());
  const ortak = binaDosyasi(yolBirlestir(gitDizini, "commondir"));
  return binaDosyasi(yolBirlestir(ortak !== undefined ? yolCoz(gitDizini, ortak.trim()) : gitDizini, "config"));
}

/**
 * 🏢 PNL-A31: binanın kök satırının logo simgesi. Logo çekirdeğin `logoCoz` kararından geçer (kök dışı,
 * SVG olmayan, betik ya da dış kaynak taşıyan logo reddedilir); reddedilen ya da yazılmamış logoda
 * satır `organization` simgesine düşer.
 */
function binaLogosu(bina: Bina): { logo?: vscode.Uri } {
  if (!bina.logo) return {};
  const sonuc = logoCoz(bina.kokDizin, bina.logo.yol, binaDosyasi, (y) => realpathSync(y));
  return sonuc.tur === "svg" ? { logo: vscode.Uri.file(sonuc.yol) } : {};
}

/** 🏢 PNL-A31: proje satırının durum anlamının codicon rengi (geometrik ailenin anlam renkleriyle aynı rol). */
/** 🏢 PNL-A31: Sarmal'ın vektörel marka simgesi (eklenti köküne göreli; paket ilanının simgesiyle aynı çizim ailesi). */
export const MARKA_SIMGESI = "ikonlar/sarmal.svg";

const ANLAM_TEMA_RENGI: Partial<Record<AnlamRengi, string>> = {
  basari: "testing.iconPassed", uyari: "charts.yellow", notr: "disabledForeground", aktif: "focusBorder",
};

// (YUZ-4 süpürmesi: VARLIK_SIMGE emoji haritası kalktı — varlık satırı da kanuna uyar:
//  şekil=sefer (satır çizelgesinin sefer simgesi · tren dili), renk=durum, tip hover'da.)

// ── HALKA-IZLE-A03: canlı orkestrasyon akışı — trace satırı panel düğümü olur ──
/** Bir trace (.sarmal/trace/*.jsonl) satırının panel karşılığı (çekirdek IzSatiri ikizi). */
interface IzKaydi {
  zaman?: string;
  adım?: string;
  rol?: string;
  ajanİmza?: { kod: string; ad: string };
  model?: string;
  beceriler?: string[];
  hamPrompt?: string;
  hamYanıt?: unknown;
  tokenGiriş?: number;
  tokenÇıkış?: number;
  sıra?: number;
  // HST-MTR-A04: dış yürütücünün teması (çekirdek YurutucuIziSatiri ikizi) — rolü YURUTUCU_ROLU.
  arac?: string;
  durum?: string;
  yurutucu?: string;
}
/** İşlenen Adım'ın altındaki orkestrasyon alt-düğümü (üretici · denetçi · güvenlik). */
interface Kosum {
  tur: "koşum";                // ayraçlı union üyesi (oturum-24 PanelOge dersi)
  etiket: string;
  aciklama: string;
  kayit: IzKaydi;
}
/** HST-MTR-A04: dış yürütücünün teması — satır aracı, yürütücüyü ve yazılan durumu söyler. */
function yurutucuSatiri(k: IzKaydi): Kosum {
  return {
    tur: "koşum",
    etiket: YOL_METINLERI.yurutucuTemasi(k.arac ?? "?"),
    aciklama: YOL_METINLERI.yurutucuAciklamasi(k.yurutucu, k.durum && statusWord(k.durum)),
    kayit: k,
  };
}

// ── VIT-GRAF-A03: Adım'ın graf-kenarı alt-düğümleri — panel graf müfettişine büyür ──
/** Adım altında beliren bilgi satırı: ↳bağımlı (rozetli, tıkla→atla) · ↳etkiler · ↳kabul. */
interface Bilgi {
  anlam?: AnlamRengi;          // simgenin anlam rengi (müfettiş IDE-renkleri — Founder 2026-07-12 · A05: üretici ekseni)
  tur: "bilgi";                // ayraçlı union üyesi (oturum-24 PanelOge dersi)
  etiket: string;
  aciklama: string;
  simge: SatirSimgesi;         // geometrik ailenin satır simgesi (VIT-KIMLIK-A05)
  hedef?: { dosya: vscode.Uri; satir: number };   // tıkla → o düğüme atla
}
/** VIT-GRAF-A06: kenar satırlarını toplayan KATLANABİLİR grup — '↳ etkiler [N]'
 *  (Founder 2026-07-11: düz satırlar Adım altını şişiriyordu, geçişli kapanış büyükse liste uzar). */
interface BilgiGrup {
  anlam?: AnlamRengi;
  tur: "bilgi-grup";
  etiket: string;
  aciklama: string;
  simge: SatirSimgesi;
  cocuklar: Bilgi[];
}
/** Kenar listesi taşarsa sessiz kırpma YOK — kalan sayı satır olarak söylenir. */
const KENAR_USTU = 8;
// 🐢 PRF-A05: bu eşiği aşan getChildren turu merceğe düşer — genişletme yolu
// da ölçülür (tazeleme 🗺️ · iz 🛰️ · genişletme 🐢: panelin üç yolu tamam).
const YAVAS_GENISLETME_ESIK_MS = 30;

//  PRF-TA-A03: plan satırının kaydı da, onu kuran öğe toplayıcısı da vscode'suz
//  çekirdektedir. Panel yalnız kimlik türünü yerine koyar: gerçek `Uri` taşınır,
//  çünkü tanı yayını ile satıra atlama dosyayı ona göre adresler.
type Oge = PlanOgesi<vscode.Uri>;

/** Webview HTML kaçışı — ham metin güvenli basılır (konuşma detayı + koni kartı ortak). */
function kacir(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Ortak webview gövde stili (konuşma detayı + koni kartı — tema-token; ZRF-A04
 *  Founder tarifi: APPLE USULÜ BUZLU CAM — başlıklar TAM YUVARLAK hap, gerçek
 *  backdrop-filter buzu; arkaya kanon gradyanından eriyen renk lekeleri konur ki
 *  buzun ardında dağıtacağı ışık olsun. Boya kaynağı kanon gradyanı (YAS-4.2). */
const KART_PALET = (GOMULU_KAYIT as { renkPaleti?: { gradyan?: string[] } }).renkPaleti ?? {};
const [KART_GRD_A, KART_GRD_B] = KART_PALET.gradyan ?? ["#7C3AED", "#06B6D4"];
const WEBVIEW_STIL = `<style>body{font-family:var(--vscode-editor-font-family);padding:1rem;line-height:1.5}
body::before{content:"";position:fixed;top:-80px;left:-60px;width:340px;height:280px;z-index:-1;pointer-events:none;
background:radial-gradient(circle at 30% 30%,${KART_GRD_A}55,transparent 60%),radial-gradient(circle at 75% 20%,${KART_GRD_B}44,transparent 55%);filter:blur(48px)}
pre{background:var(--vscode-textCodeBlock-background);padding:.8rem;border-radius:14px;white-space:pre-wrap;word-break:break-word}
h1,h2{display:inline-block;border-radius:999px;background:rgba(255,255,255,.07);
-webkit-backdrop-filter:blur(14px) saturate(1.5);backdrop-filter:blur(14px) saturate(1.5);
border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.20),0 4px 14px rgba(0,0,0,.14)}
h1{padding:.2rem .8rem}
h2{padding:.1rem .65rem}
.k{color:var(--vscode-descriptionForeground)}
.sr-simge{vertical-align:-0.14em;margin-right:.35em}
.sr-durum{display:inline-flex;align-items:center}
ul{padding-left:1.2rem}
a{color:var(--vscode-textLink-foreground);text-decoration:none}
a:hover{text-decoration:underline}
summary{cursor:pointer;margin:.4rem 0}
details ul{margin-top:.4rem}</style>`;

/** #7: şemanın widget tip listesi (GOMULU_KAYIT'ten, siniflama'nın panel ikizi) —
 *  kapsam aile-eşleşmesi (kural kapsam: "akış" gibi bir AİLEyi hedefleyebilir) ve
 *  Yasa rolü (KPS-KON-A01) için; çekirdek koni sayımıyla aynı evreni kurar. */
const WIDGET_TIPLERI: ReadonlyArray<{ ad: string; aile: string; caprazRoller?: string[] }> =
  (GOMULU_KAYIT.widgetTipleri as Array<{ ad: string; aile: string; caprazRoller?: string[] }>) ?? [];

/** #7: kural otoritesi → rozet + sıra (YAS-2.3 · YAS-2.4 · anayasa > politika > tercih). */
// VIT-KIMLIK-A07: rozet artık emoji taşımaz — ailedeki simgenin ADINI ve
// metinsel etiketini ayrı taşır; işaret sunum, etiket anlamdır (YUZ-4.2).
const OTORITE_ROZET: Record<string, { simge: SatirSimgesi; ad: string }> = {
  anayasa:  { simge: "anayasa",  ad: "anayasa" },
  politika: { simge: "politika", ad: "politika" },
  tercih:   { simge: "tercih",   ad: "tercih" },
};
const OTORITE_SIRA: Record<string, number> = { anayasa: 3, politika: 2, tercih: 1 };

const varlikOnbellek = new Map<string, VarlikKimligi>();

/**
 * TUR DIŞI aidiyet sorusunun cevabı: bir dosyadan yukarı yürünür ve girişi olan
 * ilk dizin varlık kökü sayılır (DIL-1.2 deseni `*_anadizin.sar`; eski `ana.sar`
 * da tanınır).
 *
 * Bu yol panelin TUR yolundan ayrıdır ve bilerek öyledir. Panel kendi ağacını
 * turun görüntüsünden kurar ve orada hiçbir dosya aramaz; buradaki soru ise
 * "şu an açık olan şu dosya hangi projeye ait" biçimindedir, turun evrenine
 * bağlı değildir ve kapsam dışı bir dosya için de sorulur (Onaylar ile tanı
 * yüzeylerinin aidiyet satırı). Kimliğin ÇIKARILMASI yine de tek kuraldır:
 * giriş dosyası ayrıştırılır ve kimlik çekirdeğin `varlikKimligi` işlevinden
 * okunur, dolayısıyla iki yüzey aynı dosyayı farklı Projeye yazamaz.
 */
// 🗺️ PRF-TA-A03 ikinci tur (denetçi bulgusu: kök bulma kuralı ikiydi): aidiyet
// sorusu ÖNCE turun görüntüsüne sorulur ve panelle aynı çözücüyle (anadizin
// haritası + yukarı yürüyüş) cevaplanır; dosya turun evreninin dışındaysa diske
// düşülür. Üçüncü tur (denetçi bulgusu: üyelik üst dizinle ölçülüyordu ve dışlanmış
// iç içe bir kök dıştaki görüntü köküne bağlanıyordu): üyelik görüntünün YOL
// KÜMESİYLE ölçülür ve kararı çekirdeğin `evrenCozucu` işlevi verir; bu dosya
// yalnız yedeği (disk yürüyüşü) sağlar. Çözücü görüntünün sıra numarasına bağlıdır
// ve yeni yayında yeniden kurulur; bayat kimlik taşınmaz.
let goruntuCozucu: { sıra: number; coz: (yol: string) => VarlikKimligi } | undefined;

function varlikBul(dosyaYolu: string): VarlikKimligi {
  const g = sonTurGoruntusu();
  if (!g) return diskYuruyusu(dosyaYolu);   // henüz tur yok: yalnız disk
  if (!goruntuCozucu || goruntuCozucu.sıra !== g.sıra) {
    goruntuCozucu = { sıra: g.sıra, coz: evrenCozucu(g.yollar, (anaSar) => g.programlar.get(anaSar), diskYuruyusu) };
  }
  return goruntuCozucu.coz(dosyaYolu);
}

/** Evren DIŞI dosyanın aidiyeti: eski yukarı yürüyüş (tur DIŞI aidiyet sorusu). */
function diskYuruyusu(dosyaYolu: string): VarlikKimligi {
  let dizin = dirname(dosyaYolu);
  for (let i = 0; i < 12; i++) {
    const bellek = varlikOnbellek.get(dizin);
    if (bellek) return bellek;
    const anaSar = anadizinBul(dizin);
    if (anaSar) {
      let program: Program | undefined;
      try { program = ayristir(belirtecle(readFileSync(anaSar, "utf8"))); }
      catch { program = undefined; }   // okunamayan ya da kırık giriş: klasör kimliği yeter
      const sonuc = varlikKimligi(program, dizin, anaSar);
      varlikOnbellek.set(dizin, sonuc);
      return sonuc;
    }
    const ust = dirname(dizin);
    if (ust === dizin) break;
    dizin = ust;
  }
  // KPS-FAZ-A02: girişsiz dosya sahte Proje almaz; motorun köksüz hükmü gösterilir (tek kapı: çekirdek).
  return koksuzVarlik(dosyaYolu);
}

/**
 * Bir dosyanın bağlı olduğu Projenin kimliği (kod ile insan adı). Tanı sunum
 * yüzeyleri (Hatırlatıcılar ile Bildirimler) kayıtlarını bu kimliğe göre
 * gruplar ve Yol Haritası ile AYNI kimlik çıkarma kuralını kullanır; ikinci bir
 * okuma kuralı yazılmaz, dolayısıyla iki panel aynı dosyayı farklı Projeye yazamaz.
 */
export function projeKimligi(dosyaYolu: string): { kod: string; ad: string; tip: string } {
  const v = varlikBul(dosyaYolu);
  // PNL-A25: tip de taşınır; panelin her Proje satırı simgesini Yol Haritasıyla aynı kuraldan seçer.
  return { kod: v.kod, ad: v.ad, tip: v.tip };
}

export class YolHaritasi implements vscode.TreeDataProvider<PanelOge> {
  private degisti = new vscode.EventEmitter<PanelOge | void>();
  /** Kapanış kapısı; yazılmayan kapanışta ağaç yeniden çizilir ve kutucuk geri döner. / The closing gate; when nothing is written the tree is drawn again and the checkbox returns. */
  closing = new StepClosingPanel({ restore: () => this.degisti.fire() });
  readonly onDidChangeTreeData = this.degisti.event;
  private varliklar: Varlik[] = [];
  // 🪆 EKL-F7-A09: varlıklar arası küme ilişkisi — üstü olmayan köktedir,
  // kapsananlar kapsayıcının çocuğu olarak basılır.
  private varlikUst = new Map<Varlik, Varlik | undefined>();
  /** 🏢 PNL-A31: kat alanı taşıyan çalışma alanlarının binası, çocukları ve (gösterilebilirse) logo simgesi (tur ömürlü). */
  private binalar = new Map<Varlik, { bina: Bina; cocuklar: PanelOge[]; logo?: vscode.Uri; birim: number }>();
  /** 🏢 PNL-A31: bina ağacındaki varlıkların rolü. */
  private binaYeri = new Map<Varlik, BinaYeri>();
  /** 🏢 PNL-A31: bina ağacındaki her satırın üstü (geri dönüş zinciri ağacın kendisinden geçer). */
  private binaUst = new Map<PanelOge, PanelOge>();
  /**
   * 🏢 PNL-A31: eklentinin paket ilanındaki depo adresi (`repository.url`). Bina ağacında git uzak adresi
   * bununla aynı olan proje eklentinin kendi deposudur ve marka simgesini taşır. Kayıtta dolar.
   */
  kendiDepoAdresi?: string;
  // ── ZRF-A06 · aktif-varlık nabzı (Founder 2026-07-18: "hangi proje üzerindeysek
  //    o proje ikonu yanıp sönse, aktifliği belli olsun") — imlecin yaşadığı varlığın
  //    roketi tek kalple atar; tazeleme YALNIZ o satırı yeniden çizer (öğe-hedefli fire).
  private aktifVarlik?: Varlik;
  private aktifAtis = true;

  /** Aktif editörün dosyası hangi varlığın kökündeyse onu aktif işaretler (MIM-1.1 deseni). */
  aktifligiGuncelle(editor: vscode.TextEditor | undefined): void {
    const yol = editor?.document.uri.fsPath;
    // 🪆 EKL-F7-A09: iç içe köklerde ilk eşleşen değil EN DERİN varlık aktifleşir.
    const yeni = yol ? enDerinVarlik(this.varliklar, yol) : undefined;
    if (yeni === this.aktifVarlik) return;
    const eski = this.aktifVarlik;
    this.aktifVarlik = yeni;
    if (eski) this.degisti.fire(eski);
    if (yeni) this.degisti.fire(yeni);
  }

  /** Kalp atışı — yalnız aktif varlık satırı tazelenir (tüm ağaç DEĞİL; maliyet tek öğe). */
  nabizAt(atis: boolean): void {
    this.aktifAtis = atis;
    if (this.aktifVarlik) this.degisti.fire(this.aktifVarlik);
  }
  /** YUZ-4 karşı-tanısı: ayrıştırılamayan dosyalar sessiz kaybolmaz — kök satırda sayılır. */
  private kirikDosyalar: string[] = [];
  /** 🗺️ PRF-TA-A03: diskten OKUNAMAYIP atlanan dosya sayısı — kırıktan ayrı sayılır.
   *  Görüntü bu küme için ad listesi taşımaz, yalnız sayı taşır; panel bilmediği
   *  adı uydurmaz ve sayıyı susmaktansa söyler. */
  private okunamayanSayisi = 0;
  /** IZLE-A03: Adım KOD → trace kayıtları (.sarmal/trace/*.jsonl — koşum alt-düğümleri). */
  private izler = new Map<string, IzKaydi[]>();
  /** VIT-GRAF-A03: yenile()'nin kurduğu Dag saklanır — kenar/etki düğümleri tuş başına
   *  yeniden KURULMAZ (onbellek deseni); serileştirme mantığı graf.ts'te tek kaynak. */
  private dag?: Dag;
  /** #7: çalışma alanındaki TÜM kurallar (yenile()'de toplanır) + kural→kaynak URI
   *  (koni kartında atla-linki için). Kapsam eşleşmesi cekirdek/kuralci TEK KAYNAK. */
  private kurallar: KuralBilgi[] = [];
  private kuralUri = new Map<KuralBilgi, vscode.Uri>();
  /** 🐢 PRF-A05: kenar-grubu önbelleği (YENİLE-ÖMÜRLÜ) — Adım KODU → bilgiUret çıktısı.
   *  Graf yalnız yenile()'de kurulur; turlar arasında veri değişmez. Faz aç/kapa
   *  yeniden hesap TETİKLEMEZ — kapanış taramaları tek karede üst üste binmez.
   *  Koşum satırları BURADA DEĞİL: iz canlılığı feda edilmez (izTazele hızlı yolu). */
  private bilgiOnbellek = new Map<string, (Bilgi | BilgiGrup)[]>();

  diliTazele(): void {
    this.bilgiOnbellek.clear();
    this.degisti.fire();
  }
  /** 🐢 PRF-A05: etkiCoz kapanış-sonucu önbelleği (yenile-ömürlü) — koni kartı da buradan okur. */
  private etkiOnbellek = new Map<string, EtkiSonuc | undefined>();
  /** 🐢 PRF-A05 saha bulgusu 2 (Founder kanal ekranı: ilk genişletme ~950 ms): topolojik
   *  sıra yenile()'de ZATEN kurulur — saklanır ve etkiCoz'a enjekte edilir; Adım-başına
   *  tüm-graf sıralaması (ilk hesap dahil) tamamen biter. */
  private topoSira: readonly string[] = [];
  /** ⚡ PRF-A06: topolojik sıra belleği — kenar yapısı değişmediği sürece sıra
   *  YENİDEN HESAPLANMAZ. Ölçüm (2026-08-29): hesap çatı ölçeğinde 2093 ms,
   *  imza 1,6 ms; yani düz yazıya ya da duruma dokunan her kayıt bugüne dek iki
   *  saniyelik bölünmez bir bloğu boşuna ödüyordu. Bellek yalnız imzaya bakar,
   *  dolayısıyla kenar değişen turda eskisi gibi tam hesap koşar. */
  private siraBellegi = new SiraBellegi();
  /** ⚡ PRF-A06: son turun kenar imzası — etki önbelleğinin turlar arası
   *  yaşamasının koşulu budur (etkiCoz yalnız kenarları ve sırayı okur). */
  private sonImza: string | undefined;

  /** 🐢 PRF-A05: etki sonucu TEK hesaplanır — aynı yenile turunda ikinci etkiCoz koşusu yok. */
  private etkiAl(kod: string): EtkiSonuc | undefined {
    if (!this.dag || !kod) return undefined;
    if (!this.etkiOnbellek.has(kod)) this.etkiOnbellek.set(kod, etkiCoz(this.dag, kod, this.topoSira));
    return this.etkiOnbellek.get(kod);
  }
  /** VIT-GRAF-A08: mini graf saklı Dag'ı BURADAN okur (yeni tarama yok — tek kaynak). */
  dagAl(): Dag | undefined { return this.dag; }
  /** VIT-KIMLIK-A03: eklenti kökü — geometrik SVG iconPath'leri buradan mutlaklaşır.
   *  Kayıt sırasında context.extensionUri'den dolar; köksüz (saf sınama)
   *  kurulumda codicon geri düşüşü çalışır, ağaç ikonsuz kalmaz. */
  eklentiKoku?: vscode.Uri;
  /** 🗺️ PRF-A04: panel-turu ölçüm yazıcısı — eklenti.ts 'Sarmal Performans'
   *  kanalını bağlar (A01 merceğinin panel kör-noktası kapanır). */
  olcum?: (satir: string) => void;
  /** PRF-A04: trace dosyası içerik önbelleği (değişme-zamanı anahtarlı) —
   *  her turda bütün JSONL'leri baştan okuma borcu kapandı. */
  private izOnbellek = new Map<string, { degisti: number; kayitlar: IzKaydi[] }>();

  /** Trace dosyalarını okuyup Adım koduna göre gruplar (IZLE-A03 · sessiz-toleranslı).
   *  PRF-A04: yalnız değişme-zamanı yenilenen dosya yeniden okunur/ayrıştırılır. */
  private async izleriYukle(): Promise<void> {
    // RED-2: yerel haritada kurup ATOMİK takas — eşzamanlı iz/panel turları
    // birbirinin yarım hâlini görmez (izler hiçbir an boş pencerede kalmaz).
    const yeniIzler = new Map<string, IzKaydi[]>();
    panelSayacı.dosyaAramasi += 1;   // iz hattının KENDİ araması; panel turu bu sayacı artırmaz
    const dosyalar = await vscode.workspace.findFiles("**/.sarmal/trace/*.jsonl", "**/node_modules/**");
    const bulunan = new Set<string>();
    for (const uri of dosyalar) {
      bulunan.add(uri.fsPath);
      try {
        const st = await vscode.workspace.fs.stat(uri);
        const eski = this.izOnbellek.get(uri.fsPath);
        let kayitlar: IzKaydi[];
        if (eski && eski.degisti === st.mtime) kayitlar = eski.kayitlar;
        else {
          kayitlar = [];
          const metin = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8");
          for (const satir of metin.split("\n")) {
            if (!satir.trim()) continue;
            try {
              const k = JSON.parse(satir) as IzKaydi;
              if (k.adım) kayitlar.push(k);
            } catch { /* bozuk satır akışı kırmaz */ }
          }
          this.izOnbellek.set(uri.fsPath, { degisti: st.mtime, kayitlar });
        }
        for (const k of kayitlar) {
          if (!yeniIzler.has(k.adım!)) yeniIzler.set(k.adım!, []);
          yeniIzler.get(k.adım!)!.push(k);
        }
      } catch { /* okunamayan trace dosyası atlanır */ }
    }
    for (const yol of [...this.izOnbellek.keys()]) if (!bulunan.has(yol)) this.izOnbellek.delete(yol);
    this.izler = yeniIzler;
  }

  /** 🛰️ IZLE-A03 HIZLI YOLU (RED-2 onarımı): trace olayı TAM panel turunu
   *  (findFiles + AST + DAG + ağaç) BEKLEMEZ — yalnız izleri tazeler ve ağacı
   *  çizdirir. Koşum düğümleri getChildren'da this.izler'den okunduğu için bu
   *  yeterlidir; ≤1sn sözleşmesinin (sef_halka IZLE-A03) yapısal güvencesi:
   *  350 ms geciktirme + küçük iz turu, tam-tur kuyruğundan bağımsız. */
  async izTazele(tetik = "iz-olayı"): Promise<void> {
    const turBasi = Date.now();
    panelSayacı.izTuru += 1;
    await this.izleriYukle();
    this.degisti.fire();
    this.olcum?.(IZ_METINLERI.izTuru(
      new Date().toTimeString().slice(0, 8), Date.now() - turBasi, tetik,
    ));
  }

  /**
   * 🗺️ PANEL TURU (PRF-TA-A03): tek veri kaynağı turun görüntüsüdür.
   *
   * Panel eskiden burada kendi taramasını koşturuyordu: tur başına iki dosya
   * araması, taranan her dosya için bir `openTextDocument` çağrısı ve turun
   * ZATEN kurduğu ağacın ikinci bir kopyası. Kanalda ölçülen panel turu yirmi
   * bin dokuz milisaniyeydi ve soğuk açılışta yarışı kaybeden dosya sahte kırık
   * damgası yiyordu. Artık hesap bir kez yapılır, sonucu tur yayınlar ve panel o
   * yayının abonesidir; buradaki iş yalnız ağacın kurulmasıdır.
   *
   * İşlev SENKRONDUR ve bu bilinçli bir seçimdir: görüntü hazır geldiği için
   * beklenecek bir şey yoktur ve bekleme noktası olmayan bir tur, iki yayın
   * arasında birbirine karışamaz. İz hattı kendi kilidiyle ve kendi turuyla
   * yaşamaya devam eder (Adımın sınırı).
   *
   * Mevsim çevrimi BURADA KOŞMAZ: tur onu yayından önce koşturur ve bunu
   * tur-goruntusu.test.ts ⑤ KAYNAK nöbeti kilitler. İkinci bir çevrim, turun
   * paylaştığı ağacı boşuna yeniden yazardı.
   */
  yenile(goruntu: TurGoruntusu): void {
    const turBasi = Date.now();   // 🗺️ PRF-A04: panel turu mercekten okunur
    panelSayacı.goruntuTuru += 1;
    const tetik = goruntu.tetik;
    // Program haritası turun KENDİ ağacıdır; kopyalanmaz, çünkü kopya bir sonraki
    // turda bayatlayan ikinci bir gerçektir (tur-goruntusu.ts sözleşmesi).
    const programlar = goruntu.programlar;
    // Kimlik ÜRETİCİSİ: çekirdek yalnız taşır, kabuk kurar. Gerçek `Uri` taşınır,
    // çünkü satıra atlama ile tanı yayını dosyayı ona göre adresler.
    const kimlik = (yol: string): vscode.Uri => vscode.Uri.file(yol);
    const yeni: Oge[] = [];
    this.kurallar = [];
    this.kuralUri.clear();
    for (const [yol, program] of programlar) {
      const uri = kimlik(yol);
      yeni.push(...ogeleriTopla(program.bildirimler, uri, program.language));
      // #7: çalışma alanı geneli kurallar — koni kartı düğüme düşenleri süzer
      for (const k of kurallariCikar(program)) { this.kurallar.push(k); this.kuralUri.set(k, uri); }
    }
    // YUZ-4 karşı-tanısı: kaybolan dosya SESSİZ kaybolmaz. İki liste ayrıdır ve
    // ayrı kalmalıdır (A01 sözleşmesi): sözdizimi kırık dosya YAZILARAK onarılır,
    // okunamayan dosya ise silinmiş ya da erişilemezdir. Panelin bunları tek
    // satırda toplaması, kullanıcıya yapamayacağı bir onarımı önerirdi.
    this.kirikDosyalar = [...goruntu.kirik];
    this.okunamayanSayisi = goruntu.okunamayan;
    // DIL-1.2 ad göçü: varlık girişleri `*_anadizin.sar`, eski ad `ana.sar`. Liste
    // turun yol kümesinden AD ÖLÇÜTÜYLE süzülür; ikinci bir dosya araması yoktur
    // (Founder kararı 2026-07-06: Blok'suz kök de RAY'dır).
    const anadizinler = anadizinHaritasi(goruntu.yollar);
    // kararlı taban sırası: dosya yolu + satır (topolojik eşitlikte kaynak sırası kazanır)
    yeni.sort((a, b) => a.dosya.fsPath.localeCompare(b.dosya.fsPath) || a.satir - b.satir);

    // 🌀 ÇAĞIR-ÇEVRİMİ: Faz'ın çağırdığı kök Blok Faz'ın altına biner ve sayaçlar
    // kabarcıklanır; başka projenin Fazına ad alanıyla bağlanan Blok ise kendi
    // projesinde kalır ve yalnız not taşır (KPS-ADA-A01). Karar saf çekirdektedir
    // ve nöbeti oradadır (yolharitasi-hiyerarsi.test.ts). Varlık çözücüsü bu yüzden
    // çevrimden ÖNCE kurulur; tur ömürlüdür ve hiçbir dosyaya dokunmaz.
    const coz = varlikCozucu(anadizinler, (anaSar) => programlar.get(anaSar));
    cagirCevrimi(yeni, (o) => coz(o.dosya.fsPath));

    // 🔗 ORK-1.2: kardeşler TOPOLOJİK sıraya dizilir — Adım rütbesi DAG'dan, kapsayıcı
    // rütbesi çocuklarının EN GEÇinden TÜRETİLİR (panel aynadır, DIL-2: kenar yaprakta
    // bir kez; kenarsız öğe rütbesiz kalır ve kaynak sırasını korur — serbest iş).
    // PNL-A14: Dag KARARLI SIRAYLA kurulur. Turun dosya araması yolları her turda başka sırayla
    // verir; Dag'ın ekleme sırası ve kenar listeleri o sırayı izlediği için Mini Graf aynı dosyalardan
    // her turda başka bir düğüm sırası çıkarıyor ve grafı boşuna yeniden çiziyordu (gerçek VS Code
    // ölçümü 2026-10-28: ardışık üç turda kök Teknoloji düğümlerinin yeri her turda değişti). Taban
    // sıra Ray ağacınınkiyle aynıdır (dosya yolu); harita yalnız bu kuruluş için dizilir, programlar
    // kopyalanmaz.
    this.dag = dagKur(new Map([...programlar].sort(([a], [b]) => a.localeCompare(b))));   // VIT-GRAF-A03: graf saklanır — kenar düğümleri buradan
    // 🐢 PRF-A05: graf değişti — kenar grubu önbelleği yalnız BURADA boşalır
    // (yenile-ömürlü sözleşme: bayat veri gösterilmez, aç/kapa hesap tetiklemez).
    // Bu önbellek düz yazıyı, durumu ve kabul sayısını da okuduğu için kenar
    // yapısı değişmese bile her turda boşaltılır; davranışı PRF-A05'teki gibidir.
    this.bilgiOnbellek.clear();
    // ⚡ PRF-A06: kenar imzası — topolojik sıra ile etki kapanışı bu yapının SAF
    // işlevleridir, dolayısıyla yapı değişmediği turda ikisi de hâlâ geçerlidir.
    // Ölçüm (2026-08-29): imza 1,6 ms · sıra hesabı çatı ölçeğinde 2093 ms.
    const imza = grafImzasi(this.dag.dugumler);
    // Etki önbelleği YALNIZ yapı değiştiğinde boşalır. Bayat sonuç göstermesi
    // imkânsızdır: etkiCoz yalnız `sonrakiler` kenarlarını ve topolojik sırayı
    // okur, ikisi de imzanın kapsamındadır.
    if (imza !== this.sonImza) { this.etkiOnbellek.clear(); this.sonImza = imza; }
    const { sira } = this.siraBellegi.al(imza, () => topolojikSira(this.dag!).sira);
    this.topoSira = sira;   // 🐢 PRF-A05: kenar grupları aynı sırayı paylaşır (etkiAl enjeksiyonu)
    const rutbeHarita = new Map(sira.map((k, i) => [k, i]));
    const rutbe = (o: Oge): number => {
      if (o.tip === "Adım") return o.cocuklar.length === 0 ? (rutbeHarita.get(o.kod) ?? -1) : -1;
      let r = -1;
      for (const c of o.cocuklar) r = Math.max(r, rutbe(c));
      return r;
    };
    // 🕰️ MIM-1.2 (Founder 2026-08-25): kardeş Fazlar TARİH sırasına dizilir — Founder
    // panelde mevsimlerin ad ve dosya sırasıyla karıştığını gördü. KPS-SIR-A01: iki Faz
    // arasındaki karar motorun Faz karşılaştırıcısından gelir (tarih, eşitlikte dosya
    // önekinin doğal sayı sırası); Faz öğeleri ötekilerin önünde durur ve Faz olmayan
    // öğeler topolojik sırayı korur. Anahtar sözlük sıralı olduğu için karışık tipli
    // listede de toplam sıra geçişlidir; karşılaştırıcı saf çekirdektedir ve
    // sınaması vscode'suz koşar.
    const topolojikSirala = (liste: Oge[]): void => {
      liste.sort((a, b) => kardesKarsilastir(a, b, rutbe, (o) => o.dosya.fsPath));
      for (const o of liste) topolojikSirala(o.cocuklar);
    };

    // MIM-1: Bloklar varlık köklerine biner (ÇalışmaAlanı/Proje/Uygulama). Kurulum
    // saf çekirdektedir; çözücü TUR ÖMÜRLÜDÜR ve girişini turun kendi ağacından
    // okur, dolayısıyla panel varlık kimliği için de hiçbir dosyaya dokunmaz.
    varlikOnbellek.clear();   // tur dışı aidiyet belleği turla birlikte tazelenir
    const harita = varliklariKur(yeni, anadizinler, coz, (u) => u.fsPath);
    // 🔗 ORK-1.2: her varlığın Blok'ları + tüm alt-kardeşler topolojik sıraya dizilir
    // (BLK-DOGUS gibi çok-bağımlı bloklar kendiliğinden en alta iner).
    for (const v of harita.values()) topolojikSirala(v.cocuklar);
    this.varliklar = [...harita.values()].sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
    this.varlikUst = varlikUstleri(this.varliklar);   // 🪆 EKL-F7-A09: küme ilişkisi her turda taze kurulur
    // 🏢 PNL-A31: kat alanı taşıyan çalışma alanının kapsadıkları kat bantlarına dağılır; katsız
    // çalışma alanında hiçbir bant kurulmaz ve görünüm bugünkü gibi kalır.
    this.binaKur(programlar);
    // ZRF-A06: varlık nesneleri yeniden kuruldu — bayat aktif referansı taze eşine bağlanır.
    this.aktifVarlik = undefined;
    this.aktifligiGuncelle(vscode.window.activeTextEditor);
    // Turun TEK tam değişim olayı. Sayaç bunu üretimin içinden sayar ki "tur başına
    // tam bir değişim olayı" bir temenni değil, ölçülmüş bir olgu olsun.
    panelSayacı.tamDegisim += 1;
    this.degisti.fire();
    // 🗺️ PRF-A04: panel turu kanala düşer — A01 merceğinin kör noktası kapandı.
    // Dosya sayısı turun süzülmüş yol kümesinden gelir; panelin kendi sayımı yoktur.
    this.olcum?.(IZ_METINLERI.panelTuru(
      new Date().toTimeString().slice(0, 8), Date.now() - turBasi, goruntu.yollar.length, tetik,
    ));
  }

  /**
   * 🏢 PNL-A31: kat alanı taşıyan çalışma alanlarının bina ağacını kurar (Founder şeması 2026-11-04).
   * Ağaç çekirdekteki `binaAgaci` kararından gelir; burada yalnız satır nesnelerine çevrilir. Binanın
   * içindeki öteki çalışma alanlarının Kitaplık ilanları da okunur (kendi anadizinli ofisin müşterileri
   * gibi). Bir binanın içindeki ikinci katlı çalışma alanı ayrıca bina sayılmaz: dıştaki bina kazanır.
   */
  private binaKur(programlar: ReadonlyMap<string, Program>): void {
    this.binalar.clear();
    this.binaYeri.clear();
    this.binaUst.clear();
    const kendiDepo = new Map<string, boolean>();
    const kendiDeposu = (kok: string): boolean => {
      let k = kendiDepo.get(kok);
      if (k === undefined) { k = kendiDeposuMu(gitYapilandirmasi(kok), this.kendiDepoAdresi); kendiDepo.set(kok, k); }
      return k;
    };
    const catilar = this.varliklar.filter((v) => v.tip === "ÇalışmaAlanı" && v.anaSar)
      .sort((a, b) => a.kokDizin.length - b.kokDizin.length);
    for (const cati of catilar) {
      if ([...this.binalar.keys()].some((b) => kapsamIcinde(cati.kokDizin, b.kokDizin))) continue;
      const program = programlar.get(cati.anaSar!);
      const bina = program ? binaOku(program, cati.anaSar!) : undefined;
      if (!bina || !bina.katlar.length) continue;
      const icindekiler = this.varliklar.filter((v) => v !== cati && kapsamIcinde(v.kokDizin, cati.kokDizin));
      const ek: BinaKitapligi[] = [];
      for (const v of icindekiler) {
        if (v.tip !== "ÇalışmaAlanı" || !v.anaSar) continue;
        const p = programlar.get(v.anaSar);
        const b = p ? binaOku(p, v.anaSar) : undefined;
        if (b) ek.push(...b.kitapliklar);
      }
      // Yerleşecek varlıklar: üstü çatı ya da bir ofisin kendi varlığı olanlar; öteki alt varlıklar
      // kendi varlıklarının altında bugünkü gibi kalır.
      const ofisDizinleri = new Set(bina.kitapliklar.filter((k) => k.kendiKati !== undefined).map((k) => yolDuzle(k.dizin)));
      const yerlesen = icindekiler.filter((v) => {
        const u = this.varlikUst.get(v);
        return u === cati || (u !== undefined && ofisDizinleri.has(yolDuzle(u.kokDizin)));
      });
      const agac = binaAgaci(bina, ek, yerlesen);
      if (!agac) continue;
      // Müşterinin kimlik kartı: müşteri Kitaplığının içindeki Profil, yoksa müşterinin kendi proje
      // kökünün Profili (Kitaplığın dizini bir varlık köküyse ya da müşteri serbest duran bir projeyse).
      const musteriProfili = (d: Extract<BinaDugumu<Varlik>, { tur: "musteri" }>): BinaProfili | undefined => {
        if (d.kitaplik?.profil) return d.kitaplik.profil;
        const kendi = d.cocuklar.find((c): c is Extract<BinaDugumu<Varlik>, { tur: "varlik" }> =>
          c.tur === "varlik" && yolDuzle(c.varlik.kokDizin) === yolDuzle(d.dizin));
        const p = kendi?.varlik.anaSar ? programlar.get(kendi.varlik.anaSar) : undefined;
        return p ? projeProfili(p) : undefined;
      };
      const musteriOgesi = (d: Extract<BinaDugumu<Varlik>, { tur: "musteri" }>, ust: PanelOge): KatOge => {
        const profil = musteriProfili(d);
        const tek = d.cocuklar[0]?.tur === "varlik" ? d.cocuklar[0].varlik : undefined;
        const ad = musteriAdi(profil, d.kitaplik?.ad ?? (tek ? yuzeyAdi(tek.ad, tek.kod, tek.language) : d.dizin.replace(/^.*\//, "")));
        return { tur: "kat", bicim: "musteri", anahtar: `bina:${d.dizin}`, ad, ikon: BINA_SIMGESI.musteri,
          aciklama: YOL_METINLERI.kumeAciklama(d.birim), ipucu: BINA_METINLERI.musteriIpucu(ad, profil?.ad, d.dizin), cocuklar: [], ust };
      };
      const cevir = (d: BinaDugumu<Varlik>, ust: PanelOge): PanelOge => {
        if (d.tur === "varlik") {
          this.binaYeri.set(d.varlik, { rol: d.rol, ...(d.rol === "proje" && kendiDeposu(d.varlik.kokDizin) ? { marka: true } : {}) });
          this.binaUst.set(d.varlik, ust);
          return d.varlik;
        }
        if (d.tur === "klasor") {
          // Projesiz bina dışı Kitaplık: klasörleri yalnız adlarıyla sayılır, satır gezginde gösterir.
          const mutlak = yolDuzle(d.kitaplik.dizin.startsWith("/") ? d.kitaplik.dizin : `${cati.kokDizin}/${d.kitaplik.dizin}`);
          const n = klasorSayimi(binaKlasorAdlari(mutlak));
          const oge: KatOge = { tur: "kat", bicim: "klasor", anahtar: `bina:${d.kitaplik.dizin}`, ad: d.kitaplik.ad,
            ikon: n.muhurlu ? BINA_SIMGESI.disari : BINA_SIMGESI.klasor, aciklama: BINA_METINLERI.klasorSayisi(n.klasor, n.muhurlu),
            ipucu: BINA_METINLERI.klasorIpucu(d.kitaplik.ad, d.kitaplik.ne, d.kitaplik.dizin, n.muhurlu), cocuklar: [], ust, klasor: mutlak };
          this.binaUst.set(oge, ust);
          return oge;
        }
        if (d.tur === "ofis" && d.varlik) {
          const yer: BinaYeri = { rol: "ofis", ad: d.kitaplik.ad, birim: d.birim, cocuklar: [] };
          this.binaYeri.set(d.varlik, yer);
          this.binaUst.set(d.varlik, ust);
          yer.cocuklar = d.cocuklar.map((c) => cevir(c, d.varlik!));
          return d.varlik;
        }
        // Yönetim katı binanın en üst katıdır (IKD-BIN-A10). / The management floor is the top floor of the building.
        if (d.tur === "kat" && d.kat === bina.yonetimKati) return this.yonetimKati(cati, d, ust, programlar);
        const oge: KatOge = d.tur === "kat"
          ? { tur: "kat", bicim: "kat", anahtar: `bina:${cati.kokDizin}:kat:${d.kat}`, ad: BINA_METINLERI.katAdi(d.kat, bina.yonetimKati),
              aciklama: "", ipucu: BINA_METINLERI.katIpucu(BINA_METINLERI.katAdi(d.kat, bina.yonetimKati)), cocuklar: [], ust }
          : d.tur === "ofis"
            ? { tur: "kat", bicim: "ofis", anahtar: `bina:${d.kitaplik.dizin}`, ad: d.kitaplik.ad,
                // Zemin katının kitaplığı ofis değildir: kendi simgesini ve ipucunu taşır (IKD-BIN-E01).
                // A library on the ground floor is not an office: it carries its own icon and tip.
                ikon: d.kitaplik.kendiKati === ZEMIN_KATI ? BINA_SIMGESI.zemin : BINA_SIMGESI.ofis,
                aciklama: YOL_METINLERI.kumeAciklama(d.birim),
                ipucu: d.kitaplik.kendiKati === ZEMIN_KATI ? BINA_METINLERI.zeminIpucu(d.kitaplik.ad, d.kitaplik.dizin) : BINA_METINLERI.ofisIpucu(d.kitaplik.ad, d.kitaplik.dizin),
                cocuklar: [], ust }
            : d.tur === "grup"
              ? { tur: "kat", bicim: "grup", anahtar: `bina:${d.kitaplik.dizin}`, ad: d.kitaplik.ad,
                  ...(d.disari ? { ikon: BINA_SIMGESI.disari } : {}),
                  aciklama: YOL_METINLERI.kumeAciklama(d.birim), ipucu: BINA_METINLERI.grupIpucu(d.kitaplik.ad, d.kitaplik.dizin), cocuklar: [], ust }
              : d.tur === "musteri"
                ? musteriOgesi(d, ust)
                : { tur: "kat", bicim: "disari", anahtar: `bina:${cati.kokDizin}:disari`, ikon: BINA_SIMGESI.disari,
                  ad: BINA_METINLERI.binaDisiSatiri(d.kitapliklar.map((k) => k.ad)),
                  aciklama: binaBirimi(d.cocuklar) ? YOL_METINLERI.kumeAciklama(binaBirimi(d.cocuklar)) : "",
                  ipucu: BINA_METINLERI.binaDisiIpucu, cocuklar: [], ust };
        this.binaUst.set(oge, ust);
        oge.cocuklar = d.cocuklar.map((c) => cevir(c, oge));
        return oge;
      };
      // Binanın proje sayısı ağacın kendisinden sayılır; yönetim katı proje çağırmadığı için sayıya girmez. Yönetim
      // katı plan taşımadığı için kökün sayacına da yazılmaz (IKD-BIN-E10). / The management floor adds nothing to the counter.
      this.binalar.set(cati, { bina, cocuklar: agac.map((d) => cevir(d, cati)), ...binaLogosu(bina), birim: binaBirimi(agac) });
    }
  }

  /**
   * 🏢 PNL-A31 (Founder hükmü 2026-11-04 gecesi): yönetim katının bandı. Yönetim katı proje çağırmaz: katın
   * altında proje satırı, roket, plan ağacı ya da sayaç yoktur; yasa grupları doğrudan bandın altında durur.
   * Katta tek proje varsa gruplar onun yasasından türer; birden çok proje varsa her biri roketsiz bir yasa
   * başlığı alır. Bandın açıklaması Kural, yönetmelik ve Karar toplamıdır ve banda tıklanınca ilk Anayasa
   * açılır. Projelerin plan ağacı Ray ağacına girmez; Tren, Sinyaller ve öteki yüzeyler değişmez.
   */
  private yonetimKati(
    cati: Varlik, d: Extract<BinaDugumu<Varlik>, { tur: "kat" }>, ust: PanelOge, programlar: ReadonlyMap<string, Program>,
  ): KatOge {
    const projeler: Varlik[] = [];
    const topla = (ds: readonly BinaDugumu<Varlik>[]): void => {
      for (const c of ds) {
        if (c.tur === "varlik") projeler.push(c.varlik);
        else if ("cocuklar" in c) topla(c.cocuklar);
      }
    };
    topla(d.cocuklar);
    const M = BINA_METINLERI;
    const ad = M.katAdi(d.kat, d.kat);   // bu bant yönetim katının kendisidir / this band is the management floor itself
    const bant: KatOge = { tur: "kat", bicim: "kat", anahtar: `bina:${cati.kokDizin}:kat:${d.kat}`, ad, aciklama: "",
      ipucu: M.katIpucu(ad), cocuklar: [], ust };
    this.binaUst.set(bant, ust);
    const gorunumler = projeler.map((v) => this.yasaGorunumu(v, programlar));
    let kural = 0, yonetmelik = 0, karar = 0;
    for (const g of gorunumler) { kural += g.yasa.kuralSayisi; yonetmelik += g.yonetmelik; karar += g.yasa.karar.length; }
    bant.aciklama = projeler.length ? M.yasaAciklamasi(kural, yonetmelik, karar) : "";
    const ilk = gorunumler.find((g) => g.hedef)?.hedef;
    if (ilk) { bant.hedef = ilk; bant.ipucu = `${bant.ipucu}\n${M.yasaIpucu}`; }
    if (projeler.length === 1) {
      bant.cocuklar = this.kuvvetBasliklari(projeler[0]!, gorunumler[0]!, bant);
    } else {
      bant.cocuklar = projeler.map((v, i) => {
        const g = gorunumler[i]!;
        const ad = yuzeyAdi(v.ad, v.kod, v.language);
        const bas: KatOge = { tur: "kat", bicim: "yasa", anahtar: `yasa:${v.kokDizin}`, ad, ikon: BINA_SIMGESI.yonetim,
          aciklama: M.yasaAciklamasi(g.yasa.kuralSayisi, g.yonetmelik, g.yasa.karar.length), ipucu: `${ad}\n${M.yasaIpucu}`,
          cocuklar: [], ust: bant, ...(g.hedef ? { hedef: g.hedef } : {}) };
        this.binaUst.set(bas, bant);
        bas.cocuklar = this.kuvvetBasliklari(v, g, bas);
        return bas;
      });
    }
    return bant;
  }

  /**
   * 🏢 PNL-A31: bir yönetim katı projesinin yasa okuması. Gruplar yalnız tiplerden türer (çekirdek
   * `yasaOku`); proje adı, kod öneki ya da dosya adı okunmaz. Projenin dosyaları, en derin varlığı bu proje
   * olan dosyalardır; iç içe projelerin dosyaları onlarda kalır.
   */
  private yasaGorunumu(v: Varlik, programlar: ReadonlyMap<string, Program>): YasaGorunumu {
    const dosyalar: Array<readonly [string, Program]> = [];
    for (const [yol, p] of programlar) {
      if (kapsamIcinde(yol, v.kokDizin) && enDerinVarlik(this.varliklar, yol) === v) dosyalar.push([yol, p]);
    }
    const ana = v.anaSar ? programlar.get(v.anaSar) : undefined;
    const kuvvet = ucKuvvetOku(dosyalar, ana ? projeKitapliklari(ana, v.anaSar!) : []);
    const yasa = kuvvet.yasama;
    const ilk = yasa.anayasa.find((d) => d.tip === "Anayasa") ?? yasa.anayasa[0];
    return { yasa, kuvvet, yonetmelik: yasa.yonetmelik.filter((d) => d.tip !== "Kural").length,
      ...(ilk ? { hedef: { dosya: ilk.dosya, satir: ilk.satir } } : {}) };
  }

  /**
   * 🏛️ IKD-BIN-E02 (Founder kararı 2026-12-30): yönetim katı projesinin üç başlığı. Yasama bugünkü dört yasa
   * grubunu, yürütme projenin plan ağacını, durum kayıtlarını, kartlarını, görev emirlerini ve biçimlerini,
   * yargı hükümleri, güvenlik bulgularını ve denetçinin kartını taşır. Üçü de çekirdeğin tiplerden türeyen
   * okumasından gelir (`ucKuvvetOku`); boş başlık yerini korur ve boş olduğunu söyler. Plan ağacı ofis
   * projelerindeki plan ögelerinin kendisidir: kutucuk, sayaç ve tanıma gitme davranışı aynıdır.
   * The three headings of a management project: legislature, executive and judiciary. An empty heading keeps its place.
   */
  private kuvvetBasliklari(v: Varlik, g: YasaGorunumu, ust: PanelOge): KatOge[] {
    const M = BINA_METINLERI;
    const { yurutme, yargi } = g.kuvvet;
    const baslik = (anahtar: string, ad: string, ikon: string, aciklama: string, ek: Partial<KatOge> = {}): KatOge => {
      const k: KatOge = { tur: "kat", bicim: "yasa", anahtar: `kuvvet:${v.kokDizin}:${anahtar}`, ad, ikon, aciklama,
        ipucu: M.kuvvetIpucu(ad), cocuklar: [], ust, ...ek };
      this.binaUst.set(k, ust);
      return k;
    };
    const satir = (d: YasaDugumu, ustSatir: PanelOge, aciklama = ""): KatOge => {
      const o: KatOge = { tur: "kat", bicim: "yasa", anahtar: `kuvvet:${d.dosya}:${d.satir}:${d.kod}`, ad: d.ad, aciklama,
        ipucu: M.yasaSatiriIpucu(typeWord(d.tip), d.kod), cocuklar: [], ust: ustSatir, hedef: { dosya: d.dosya, satir: d.satir }, kapali: true };
      this.binaUst.set(o, ustSatir);
      return o;
    };
    const grup = (ustBaslik: KatOge, anahtar: string, ad: string, ikon: string, uyeler: readonly YasaDugumu[], aciklama: string, satirAciklamasi: (d: YasaDugumu) => string = () => ""): KatOge[] => {
      if (!uyeler.length) return [];
      const k: KatOge = { tur: "kat", bicim: "yasa", anahtar: `kuvvet:${v.kokDizin}:${anahtar}`, ad, ikon, aciklama,
        ipucu: M.yasaGrubuIpucu(ad), cocuklar: [], ust: ustBaslik, kapali: true,
        ...(uyeler.every((d) => d.dosya === uyeler[0]!.dosya) ? { hedef: { dosya: uyeler[0]!.dosya, satir: uyeler[0]!.satir } } : {}) };
      k.cocuklar = this.dosyaSatirlari(v, k, uyeler, (d, ustSatir) => satir(d, ustSatir, satirAciklamasi(d)));
      this.binaUst.set(k, ustBaslik);
      return [k];
    };
    // ── Yasama: bugünkü dört grup, içeriği değişmeden.
    const yasama = baslik("yasama", M.kuvvetYasama, BINA_SIMGESI.yonetim,
      M.yasaAciklamasi(g.yasa.kuralSayisi, g.yonetmelik, g.yasa.karar.length), g.hedef ? { hedef: g.hedef } : {});
    yasama.cocuklar = this.yasaGruplari(v, g, yasama);
    // ── Yürütme: yalnız takımın ve ajanların görevleriyle ilgili kayıtlar. Yönetim katı plan taşımaz (Founder kuralı
    //    2027-01-01 · IKD-BIN-E10): hiçbir Faz, Blok ya da Adım bu katta çizilmez ve plan sayacı yazılmaz. Yönetim
    //    projesinde kalmış bir planı motorun uyarısı bildirir; panel onu başka bir yerde de göstermez.
    //    The executive shows the records of the duties of the team and of the agents only. The management floor
    //    carries no plan: no phase, block or step is drawn on this floor.
    const yurutmeBos = !yurutme.durumlar.length && !yurutme.kartlar.length && !yurutme.gorevler.length && !yurutme.bicimler.length;
    const yurutmeBasligi = baslik("yurutme", M.kuvvetYurutme, BINA_SIMGESI.yurutme,
      yurutmeBos ? M.yasaBos : M.yurutmeAciklamasi(yurutme.durumlar.length, yurutme.kartlar.length, yurutme.gorevler.length));
    yurutmeBasligi.cocuklar = [
      ...grup(yurutmeBasligi, "durumlar", M.yurutmeDurumlar, BINA_SIMGESI.yonetmelik, yurutme.durumlar, String(yurutme.durumlar.length)),
      ...grup(yurutmeBasligi, "kartlar", M.yurutmeKartlar, BINA_SIMGESI.musteri, yurutme.kartlar, String(yurutme.kartlar.length)),
      ...grup(yurutmeBasligi, "gorevler", M.yurutmeGorevler, BINA_SIMGESI.yurutme, yurutme.gorevler, String(yurutme.gorevler.length)),
      ...grup(yurutmeBasligi, "bicimler", M.yurutmeBicimler, BINA_SIMGESI.klasor, yurutme.bicimler, String(yurutme.bicimler.length)),
    ];
    // ── Yargı: hükümler, güvenlik bulguları ve denetçinin kartı.
    const yargiBos = !yargi.hukumler.length && !yargi.bulgular.length && !yargi.kartlar.length;
    const yargiBasligi = baslik("yargi", M.kuvvetYargi, BINA_SIMGESI.yargi,
      yargiBos ? M.yasaBos : M.yargiAciklamasi(yargi.hukumler.length, yargi.bulgular.length));
    yargiBasligi.cocuklar = [
      ...grup(yargiBasligi, "hukumler", M.yargiHukumler, BINA_SIMGESI.karar, yargi.hukumler,
        M.kararDagilimiSozcuklu(yargi.hukumler.length, yargi.sonuclar.map(([s, n]) => [valueWord("sonuç", s, "Hüküm"), n] as const)),
        (d) => [d.sonuc ? valueWord("sonuç", d.sonuc, "Hüküm") : "", d.klasor ?? ""].filter(Boolean).join(" · ")),
      ...grup(yargiBasligi, "bulgular", M.yargiBulgular, BINA_SIMGESI.yargi, yargi.bulgular, String(yargi.bulgular.length)),
      ...grup(yargiBasligi, "denetci", M.yargiDenetci, BINA_SIMGESI.musteri, yargi.kartlar, String(yargi.kartlar.length)),
    ];
    return [yasama, yurutmeBasligi, yargiBasligi];
  }

  /**
   * 📄 IKD-BIN-E09 (Founder isteği 2027-01-01): bir grubun üye satırları. Üyeler birden çok dosyaya yayılmışsa ve en az
   * bir dosya birden çok üye taşıyorsa her dosya bir satırdır: adı dosyanın adından türer, açıklaması taşıdığı üye
   * sayısıdır, tıklanınca dosya açılır ve üyeler kendi dosyasının altında durur. Tek dosyalı grup ile her dosyası tek
   * üye taşıyan grup düz listedir, çünkü orada dosya ile üye aynı şeydir ve araya giren satır yalnız bir tıklama ekler.
   * The member rows of a group. When the members are spread over several files and at least one file holds more than
   * one, each file is a row: named after the file, counting its members, opening the file on click.
   */
  private dosyaSatirlari(v: Varlik, k: KatOge, uyeler: readonly YasaDugumu[], satir: (d: YasaDugumu, ust: PanelOge) => KatOge): KatOge[] {
    const dosyalar = new Map<string, YasaDugumu[]>();
    for (const d of uyeler) (dosyalar.get(d.dosya) ?? dosyalar.set(d.dosya, []).get(d.dosya)!).push(d);
    if (dosyalar.size < 2 || ![...dosyalar.values()].some((ds) => ds.length > 1)) return uyeler.map((d) => satir(d, k));
    return [...dosyalar].map(([dosya, ds]) => {
      const ad = baslikDuzeni(dosya.replace(/^.*[\\/]/u, "").replace(/\.sar$/u, ""), v.language);
      const f: KatOge = { tur: "kat", bicim: "yasa", anahtar: `dosya:${k.anahtar}:${dosya}`, ad, ikon: BINA_SIMGESI.dosya,
        aciklama: String(ds.length), ipucu: BINA_METINLERI.dosyaSatiriIpucu(dosya, ds.length), cocuklar: [], ust: k,
        hedef: { dosya, satir: 1 }, kapali: true };
      f.cocuklar = ds.map((d) => satir(d, f));
      this.binaUst.set(f, k);
      return f;
    });
  }

  /** 🏢 PNL-A31: yasa okumasının dört grubu (Anayasa, Yönetmelikler, Kararlar, Arayüz Dili); boş grup yerini korur. */
  private yasaGruplari(v: Varlik, g: YasaGorunumu, ust: PanelOge): KatOge[] {
    const { yasa } = g;
    const M = BINA_METINLERI;
    const satir = (d: YasaDugumu, ustSatir: PanelOge): KatOge => {
      const kural = yasaKuralSayisi(d);
      const saran = d.tip === "Mekanizma" || d.tip === "Politika" || d.tip === "Mevzuat" || d.tip === "Anayasa";
      const o: KatOge = { tur: "kat", bicim: "yasa", anahtar: `yasa:${d.dosya}:${d.satir}:${d.kod}`, ad: d.ad,
        aciklama: saran ? (kural ? M.kuralSayisi(kural) : M.yasaBos) : "",
        ipucu: M.yasaSatiriIpucu(typeWord(d.tip), d.kod, d.durum && statusWord(d.durum)), cocuklar: [], ust: ustSatir,
        hedef: { dosya: d.dosya, satir: d.satir }, kapali: true };
      o.cocuklar = d.cocuklar.map((c) => satir(c, o));
      this.binaUst.set(o, ustSatir);
      return o;
    };
    /** Bütün üyeleri tek dosyadaysa grup satırı ilk üyenin tanımına gider; dağınık grup yalnız açılıp kapanır. */
    const tekDosya = (ds: readonly YasaDugumu[]): { hedef?: { dosya: string; satir: number } } =>
      ds.length && ds.every((d) => d.dosya === ds[0]!.dosya) ? { hedef: { dosya: ds[0]!.dosya, satir: ds[0]!.satir } } : {};
    const grup = (anahtar: string, ad: string, ikon: string, aciklama: string, uyeler: readonly YasaDugumu[], ek: Partial<KatOge> = {}): KatOge => {
      const k: KatOge = { tur: "kat", bicim: "yasa", anahtar: `yasa:${v.kokDizin}:${anahtar}`, ad, ikon, aciklama,
        ipucu: M.yasaGrubuIpucu(ad), cocuklar: [], ust, kapali: true, ...tekDosya(uyeler), ...ek };
      k.cocuklar = this.dosyaSatirlari(v, k, uyeler, satir);
      this.binaUst.set(k, ust);
      return k;
    };
    // Tek Anayasa varsa grubun adı onun adını taşır ve Kuralları doğrudan grubun altında durur.
    const tek = yasa.anayasa.length === 1 && yasa.anayasa[0]!.tip === "Anayasa" ? yasa.anayasa[0]! : undefined;
    const anayasaKurali = yasa.anayasa.reduce((n, d) => n + (d.tip === "Kural" ? 1 : yasaKuralSayisi(d)), 0);
    const anayasa = grup("anayasa", tek ? M.yasaAnayasaAdli(tek.ad) : M.yasaAnayasa, BINA_SIMGESI.anayasa,
      yasa.anayasa.length ? M.kuralSayisi(anayasaKurali) : M.yasaBos,
      tek ? tek.cocuklar : yasa.anayasa, tek ? { hedef: { dosya: tek.dosya, satir: tek.satir }, ipucu: M.yasaSatiriIpucu(typeWord("Anayasa"), tek.kod) } : {});
    const yonetmelik = grup("yonetmelik", M.yasaYonetmelik, BINA_SIMGESI.yonetmelik, g.yonetmelik ? String(g.yonetmelik) : yasa.yonetmelik.length ? "" : M.yasaBos, yasa.yonetmelik);
    const karar = grup("karar", M.yasaKararlar, BINA_SIMGESI.karar,
      yasa.karar.length ? M.kararDagilimi(yasa.karar.length, yasa.kararDurumlari.map(([d, n]) => [statusWord(d), n] as const)) : M.yasaBos, yasa.karar);
    const arayuz = grup("arayuz", M.yasaArayuz, BINA_SIMGESI.arayuz, yasa.arayuz.length ? "" : M.yasaBos, yasa.arayuz);
    return [anayasa, yonetmelik, karar, arayuz];
  }

  /**
   * BKM-DNT-A05: Yol Haritası'nın boş durum cümlesi. Öteki paneller gibi cümle
   * katalogdan gelir; Sarmal paneli (Ray sekmesi) ağaç yerine bunu yazar. Varlık
   * listesi dolduğu an cümle geri çekilir. Ölçüt varlık sayısıdır, kırık dosya
   * uyarıları değil: kırık dosya satırı zaten kendi cümlesini taşır.
   */
  bosMesaj(): string | undefined {
    return this.varliklar.length ? undefined : YUZEY_BOS_DURUM.yolHaritası;
  }

  /** Panelin kutucuğu: yalnız Adım satırlarında durum yazılır (varlık ve koşumda kutucuk yoktur). */
  async kutuIsaretle(oge: unknown, isaretli: boolean): Promise<void> {
    const o = oge as PanelOge;
    if (o.tur !== "oge") return;
    await this.durumYaz(o, isaretli ? "tamamlandı" : "beklemede");
  }

  /** Satırın plan kodu (Adım, Blok, Faz...); kodsuz satırlarda tanımsız. Mini Graf seçimi bunu kullanır. */
  ogeKodu(oge: unknown): string | undefined {
    const o = oge as PanelOge;
    return o.tur === "oge" && o.kod ? o.kod : undefined;
  }

  /** `oge` bir varlık düğümü mü (Ray değiştirme yalnız varlık zincirini açar). */
  varlikMi(oge: unknown): boolean { return (oge as PanelOge).tur === "varlık"; }

  /** 🏢 PNL-A31: varlık zincirinin geçtiği düğüm mü (varlık ya da kat bandı)? Ray değiştirme bantların içine de iner. */
  varlikZinciriMi(oge: unknown): boolean { const t = (oge as PanelOge).tur; return t === "varlık" || t === "kat"; }

  /**
   * 🏢 PNL-A31: yol haritasının tepesindeki bina: kat alanı taşıyan ilk kök çalışma alanının adı ve logo
   * ilanı. Katsız çalışma alanında tanımsızdır ve tepede hiçbir şey çizilmez.
   */
  binaAl(): Bina | undefined {
    const v = this.binaKoku();
    return v ? this.binalar.get(v)!.bina : undefined;
  }

  /**
   * 🏢 PNL-A31 (Founder onayı 2026-11-04 gecesi): binası çizilen kök çalışma alanının satırı. Ray sekmesi
   * bu satırı ağaçtan çıkarıp tepeye taşır: şirket yalnız bir kez, logosuyla en üstte durur ve katlar
   * doğrudan "Yol Haritası" başlığının altında açılır. Katsız çalışma alanında tanımsızdır.
   */
  binaKoku(): Varlik | undefined {
    return this.kokVarliklar().find((v) => this.binalar.has(v));
  }

  varlikListesi(): Varlik[] { return this.varliklar; }

  /**
   * 📏 Panelin ŞU AN gösterdiği plan kodları — salt okur ölçüm kapısı (PRF-TA-A04).
   *
   * Emsali `onayKapilari()` kapısıdır ve var olma gerekçesi birebir aynıdır: VS
   * Code bir ağaç görünüşünün içeriğini dışarıya vermez, dolayısıyla "görüntüden
   * kurulan ağaç eski taramayla AYNI kod kümesini verir" cümlesi gerçek kabukta
   * ancak böyle bir kapıdan ölçülebilir. Kapı hiçbir şey hesaplamaz ve hiçbir şey
   * değiştirmez: kurulmuş ağacı gezer ve kodların bir kopyasını verir.
   */
  panelKodlari(): string[] {
    const kodlar: string[] = [];
    const gez = (liste: readonly Oge[]): void => {
      for (const o of liste) { kodlar.push(o.kod); gez(o.cocuklar); }
    };
    for (const v of this.varliklar) gez(v.cocuklar);
    return kodlar;
  }

  /** VIT-GRAF-A05: KOD'dan panel Oge'si — canlı-harita imleç takibi buradan bulur. */
  kodlaBul(kod: string): Oge | undefined {
    const ara = (l: Oge[]): Oge | undefined => {
      for (const o of l) {
        if (o.kod === kod) return o;
        const alt = ara(o.cocuklar);
        if (alt) return alt;
      }
      return undefined;
    };
    for (const v of this.varliklar) {
      const b = ara(v.cocuklar);
      if (b) return b;
    }
    return undefined;
  }

  getParent(p: PanelOge): PanelOge | undefined {
    // 🪆 EKL-F7-A09: kapsanan varlık artık kökte değil — reveal üstünü bilmeli.
    if (p.tur === "varlık") return this.binaUst.get(p) ?? this.varlikUst.get(p);
    if (p.tur === "kat") return p.ust;   // 🏢 PNL-A31
    return undefined;   // öteki türlerde kök-seviye çözümü yeterli
  }

  /** VIT-GRAF-A03 + A06: Adım'ın graf-kenarı bilgisi — kenarlar '↳ bağımlı [N]' / '↳ etkiler [N]'
   *  KATLANABİLİR grubuna toplanır (düz satırlar Adım altını şişiriyordu — Founder 2026-07-11);
   *  taşan liste grubun içinde de sessiz kırpılmaz: '… +N daha' satırı kalanı sayıyla söyler. */
  /**
   * ORK-4 · ORTAK KODUN PANELDEKİ KARŞILIĞI (KPS-KOD-A01 · panel yarısı).
   *
   * Çatı penceresinde kardeş Projeler aynı kodu ilan ettiğinde graf o kodu
   * `PRJ::KOD` anahtarına alır; panel ise düğümü ÇIPLAK koduyla arıyordu ve
   * arama boş dönüyordu. Görünen bedeli şuydu: ortak kodlu bir düğümün bağımlı
   * listesi, etkisi ve müfettiş açıcısı çatı penceresinde sessizce boş kalıyor,
   * aynı düğüm tek projeli pencerede dolu görünüyordu; iki yüzey aynı düğüm
   * için iki ayrı şey söylüyordu.
   *
   * Çözüm motorun kendi çözücüsünden gider ve ikinci bir eşleme yazılmaz:
   * seçenekleri `adAlaniSecenekleri` verir. Seçim DOSYADAN yapılır, çünkü panel
   * Ögesi hangi dosyadan doğduğunu bilir ve o dosya hangi Projenin kökünde
   * yaşıyorsa kastedilen düğüm odur. Eşleşme kurulamazsa araç sessizce bir
   * seçeneği SEÇMEZ ve bugünkü davranışta kalır (tanımsız döner); sessizce
   * birini seçmek, kapanan kusurun başka bir kılıkta tekrarı olurdu.
   */
  private dagDugumu(kod: string, dosya?: vscode.Uri): DagDugum | undefined {
    return dagDugumunuCoz(this.dag, kod, dosya?.fsPath);   // gövde vscode'suz çekirdekte yaşar ve nöbeti oradan koşar
  }

  private bilgiUret(o: Oge): (Bilgi | BilgiGrup)[] {
    // 🐢 PRF-A05: yenile-ömürlü önbellek — kalabalık Faz kapatılıp açıldığında
    // kenar grupları hazırdan gelir (Adım-başına kapanış taraması tekrarlanmaz).
    const hazir = o.kod ? this.bilgiOnbellek.get(o.kod) : undefined;
    if (hazir) return hazir;
    const sonuc: (Bilgi | BilgiGrup)[] = [];
    const d = this.dagDugumu(o.kod, o.dosya);   // ORK-4: ortak kod çatıda `PRJ::KOD` anahtarındadır (KPS-KOD-A01)
    const grupYap = (onek: string, simge: SatirSimgesi, kodlar: string[], ozet: string, not?: (k: string) => string, anlam?: AnlamRengi): BilgiGrup => {
      const cocuklar: Bilgi[] = kodlar.slice(0, KENAR_USTU).map((k) => {
        const hedefD = this.dag?.dugumler.get(k);
        // Founder 2026-07-12: emoji nokta yerine durum-RENKLİ nokta (IDE dili);
        // A05: nokta geometrik aileden, rengi DURUM_ANLAMI ekseninden gelir.
        const durumAnlam = hedefD?.durum ? DURUM_ANLAMI[hedefD.durum as Durum] : undefined;
        return {
          tur: "bilgi" as const, simge: "nokta" as const, anlam: durumAnlam,
          etiket: k,
          aciklama: not?.(k) ?? (hedefD ? typeWord(hedefD.tip) : ""),
          hedef: hedefD ? { dosya: vscode.Uri.file(hedefD.dosya), satir: hedefD.satir } : undefined,
        };
      });
      if (kodlar.length > KENAR_USTU) {
        // A05: taşan satır grup simgesini TEKRARLAMAZ (grup ile kayıt aynı simgeyi
        // taşımaz kanunu) — devam üç noktası kalan sayının dürüst işaretidir.
        cocuklar.push({ tur: "bilgi", simge: "devam", anlam, etiket: YOL_METINLERI.daha(kodlar.length - KENAR_USTU),
          aciklama: YOL_METINLERI.grafinTamami });
      }
      return { tur: "bilgi-grup", simge, anlam, etiket: `↳ ${onek} [${kodlar.length}]`, aciklama: ozet, cocuklar };
    };
    if (d?.oncekiler.length) sonuc.push(grupYap(YOL_METINLERI.bagimli, "baglanti-geri", d.oncekiler, "", undefined, "kenar"));   // 🔗 editördeki bağımlı: pembesiyle aynı dil
    if (this.dag && d) {
      const e = this.etkiAl(o.kod);   // 🐢 PRF-A05: kapanış hesabı önbellekten
      if (e && (e.dogrudan.length || e.gecisli.length)) {
        const gecisliKume = new Set(e.gecisli);
        sonuc.push(grupYap(YOL_METINLERI.etkiler, "baglanti-ileri", [...e.dogrudan, ...e.gecisli],
          YOL_METINLERI.etkiSayaci(e.dogrudan.length, e.gecisli.length),
          (k) => gecisliKume.has(k) ? YOL_METINLERI.gecisliDuz : YOL_METINLERI.dogrudanDuz, "turuncu"));
      }
    }
    if (o.kabulSayisi > 0) {
      sonuc.push({ tur: "bilgi", simge: "kabul", anlam: "basari", etiket: YOL_METINLERI.kabul(o.kabulSayisi),
        aciklama: YOL_METINLERI.koniDetayi, hedef: { dosya: o.dosya, satir: o.satir } });
    }
    if (o.kod) this.bilgiOnbellek.set(o.kod, sonuc);   // 🐢 PRF-A05
    return sonuc;
  }

  /** Adım'ın genişleyebilir olup olmadığı — kenar/kabul/koşum bilgisi varsa müfettiş açılır. */
  bilgili(o: Oge): boolean {
    const d = this.dagDugumu(o.kod, o.dosya);   // ORK-4: müfettiş açıcısı ortak kodda da dolu kalır (KPS-KOD-A01)
    return Boolean(o.kabulSayisi > 0 || d?.oncekiler.length || d?.sonrakiler.length ||
      (this.izler.get(o.kod)?.length ?? 0) > 0);
  }

  getChildren(oge?: PanelOge): PanelOge[] {
    // 🐢 PRF-A05: genişletme yolu da ölçülür — eşiği aşan tur kanala tek satır
    // düşer; saha ölçümü hissiyata muhtaç kalmaz (tazeleme 🗺️ · iz 🛰️ · genişletme 🐢).
    const bas = Date.now();
    const sonuc = this.cocuklariUret(oge);
    const sure = Date.now() - bas;
    if (sure >= YAVAS_GENISLETME_ESIK_MS) {
      const kim = oge === undefined ? YOL_METINLERI.kokSatiri
        : oge.tur === "varlık" || oge.tur === "oge" ? oge.kod : oge.tur === "kat" ? oge.anahtar : oge.etiket;
      this.olcum?.(IZ_METINLERI.yavasGenisletme(
        new Date().toTimeString().slice(0, 8), YOL_METINLERI.yavasGenisletme(sure, kim, sonuc.length),
      ));
    }
    return sonuc;
  }

  private cocuklariUret(oge?: PanelOge): PanelOge[] {
    if (!oge) {
      // YUZ-4: karşı-tanı — panel "her şey yolunda" YALANI söyleyemez. Haritaya
      // giremeyen dosyalar kök satırda sayıyla görünür ve İKİ AYRI grupta durur
      // (PRF-TA-A03 · A01 sözleşmesi): sözdizimi kırık dosya yazılarak onarılır ve
      // adı bilindiği için tıkla-aç listesiyle gelir; okunamayan dosya ise silinmiş
      // ya da erişilemezdir, görüntü onun için ad taşımaz ve panel ad uydurmaz.
      const uyarilar: PanelOge[] = [];
      if (this.kirikDosyalar.length) {
        uyarilar.push({
          tur: "bilgi-grup", simge: "uyari", anlam: "uyari",
          etiket: YOL_METINLERI.kirikDosya(this.kirikDosyalar.length),
          aciklama: YOL_METINLERI.kirikDosyaAciklamasi,
          cocuklar: this.kirikDosyalar.map((yol) => ({
            tur: "bilgi" as const, simge: "dosya" as const, anlam: "uyari" as const,
            etiket: basename(yol), aciklama: yol,
            hedef: { dosya: vscode.Uri.file(yol), satir: 1 },
          })),
        });
      }
      // Okunamayan küme YAPRAK satırdır, grup değil: açılacak bir çocuğu yoktur ve
      // boş açılan bir grup kullanıcıya kaybolmuş bir liste vaat ederdi.
      if (this.okunamayanSayisi) {
        uyarilar.push({
          tur: "bilgi", simge: "uyari", anlam: "uyari",
          etiket: YOL_METINLERI.okunamayanDosya(this.okunamayanSayisi),
          aciklama: YOL_METINLERI.okunamayanDosyaAciklamasi,
        });
      }
      return [...uyarilar, ...this.kokVarliklar()];
    }
    if (oge.tur === "koşum" || oge.tur === "bilgi") return [];   // koşum/bilgi yapraktır
    if (oge.tur === "bilgi-grup") return oge.cocuklar;           // VIT-GRAF-A06: kenar grubu açılır
    // IZLE-A03 + VIT-GRAF-A03: işlenen Adım'ın altında orkestrasyon akışı (koşumlar,
    // trace sırasında) + graf-kenarı bilgi satırları (bağımlı · etkiler · kabul).
    if (oge.tur === "oge" && oge.tip === "Adım") {
      const kayitlar = this.izler.get(oge.kod) ?? [];
      const kosum: Kosum[] = kayitlar.map((k) => k.rol === YURUTUCU_ROLU ? yurutucuSatiri(k) : ({
        tur: "koşum",
        // A07: rol adı kendi etiketidir; ağaç etiketi resim taşımadığı için
        // rolün emoji işareti düştü ve kelime kaldı (YUZ-4.2).
        etiket: `${k.rol ? YOL_METINLERI.rolAdi(k.rol) : "?"}${k.ajanİmza ? ` · ${k.ajanİmza.kod}` : ""}`,
        aciklama: [
          typeof k.tokenGiriş === "number" || typeof k.tokenÇıkış === "number"
            ? `${k.tokenGiriş ?? "?"}→${k.tokenÇıkış ?? "?"}tk` : "",
          k.model ?? "",
          k.beceriler?.length ? YOL_METINLERI.beceriSayisi(k.beceriler.length) : "",
        ].filter(Boolean).join(" · "),
        kayit: k,
      }));
      return [...kosum, ...this.bilgiUret(oge), ...oge.cocuklar];
    }
    if (oge.tur === "varlık") {
      // 🪆 EKL-F7-A09: kapsanan varlıklar kapsayıcının altında, kendi plan
      // ögelerinden ÖNCE görünür — küme önce üyelerini, sonra kendi işini anlatır.
      // 🏢 PNL-A31: binası olan çalışma alanında ve kendi varlıklı ofiste üyeler bina ağacındadır.
      const bina = this.binalar.get(oge)?.cocuklar ?? this.binaYeri.get(oge)?.cocuklar;
      return [...(bina ?? this.altVarliklar(oge)), ...oge.cocuklar];
    }
    if (oge.tur === "kat") return oge.cocuklar;
    return oge.cocuklar;   // Oge cocuklar: Oge[] taşır
  }

  /** 🪆 EKL-F7-A09: kökte yalnız üstü olmayan varlıklar — kapsananlar kümesinin içindedir. */
  private kokVarliklar(): Varlik[] { return this.varliklar.filter((v) => !this.varlikUst.get(v)); }

  /** 🪆 EKL-F7-A09: bir kapsayıcının doğrudan sardığı varlıklar. */
  private altVarliklar(ust: Varlik): Varlik[] { return this.varliklar.filter((v) => this.varlikUst.get(v) === ust); }

  /**
   * 🏢 PNL-A31: bina ağacındaki varlık satırının simgesi (Founder onayı 2026-11-04): şirket kökü logo ya
   * da `organization`, ofis `building`, yönetim katının projesi `law`, proje `rocket`; müşteri satırı bir
   * varlık değildir ve `person` simgesini kendi satırında taşır. Proje ve yönetim simgesi durum rengini taşır. Tek istisna eklentinin kendi deposudur: o
   * satır Sarmal'ın marka simgesini taşır (rengi kendi çiziminde, iki temada da aynı dosya).
   */
  private binaSimgesi(
    binasi: { logo?: vscode.Uri } | undefined, yer: BinaYeri | undefined, anlam: AnlamRengi,
  ): vscode.ThemeIcon | { light: vscode.Uri; dark: vscode.Uri } {
    if (binasi) return binasi.logo ? { light: binasi.logo, dark: binasi.logo } : new vscode.ThemeIcon(BINA_SIMGESI.kok);
    if (yer?.rol === "ofis") return new vscode.ThemeIcon(BINA_SIMGESI.ofis);
    if (yer?.marka && this.eklentiKoku) {
      const marka = vscode.Uri.joinPath(this.eklentiKoku, MARKA_SIMGESI);
      return { light: marka, dark: marka };
    }
    const renk = ANLAM_TEMA_RENGI[anlam];
    const ad = BINA_SIMGESI[yer?.rol === "yonetim" ? "yonetim" : "proje"];
    return new vscode.ThemeIcon(ad, renk ? new vscode.ThemeColor(renk) : undefined);
  }

  getTreeItem(p: PanelOge): vscode.TreeItem {
    if (p.tur === "bilgi-grup") {
      // VIT-GRAF-A06 — kenarlar tek katlanabilir grupta: Adım altı şişmez, sayı etikette.
      const eleman = new vscode.TreeItem(p.etiket, vscode.TreeItemCollapsibleState.Collapsed);
      eleman.description = p.aciklama;
      eleman.tooltip = YOL_METINLERI.bilgiGrubuIpucu(p.etiket, p.aciklama ?? "");
      eleman.iconPath = satirIkonu(this.eklentiKoku, p.simge, p.anlam);
      return eleman;
    }
    if (p.tur === "bilgi") {
      // VIT-GRAF-A03 satırı — kenar tıklaması hedef düğüme atlar (satıra-atla korunur).
      const eleman = new vscode.TreeItem(p.etiket, vscode.TreeItemCollapsibleState.None);
      eleman.description = p.aciklama;
      eleman.tooltip = YOL_METINLERI.bilgiIpucu(p.etiket, p.aciklama ?? "", !!p.hedef);
      eleman.iconPath = satirIkonu(this.eklentiKoku, p.simge, p.anlam);
      if (p.hedef) eleman.command = {
        command: "vscode.open", title: YOL_METINLERI.dugumeAtla,
        arguments: [p.hedef.dosya, { selection: new vscode.Range(p.hedef.satir - 1, 0, p.hedef.satir - 1, 0) }],
      };
      return eleman;
    }
    if (p.tur === "kat") {
      // 🏢 PNL-A31: bina ağacının plan düğümü olmayan satırı; açık doğar, içi boşsa yapraktır.
      const eleman = new vscode.TreeItem(p.ad,
        !p.cocuklar.length ? vscode.TreeItemCollapsibleState.None
          : p.kapali ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.Expanded);
      eleman.id = p.anahtar;
      if (p.aciklama) eleman.description = p.aciklama;
      eleman.tooltip = p.ipucu;
      if (p.ikon) eleman.iconPath = new vscode.ThemeIcon(p.ikon);
      eleman.contextValue = "sarmalKat";
      // 🏢 PNL-A31: yasa satırı tanımına gider; bina dışı klasör satırı klasörü gezginde gösterir.
      if (p.hedef) eleman.command = {
        command: "vscode.open", title: YOL_METINLERI.ac,
        arguments: [vscode.Uri.file(p.hedef.dosya), { selection: new vscode.Range(p.hedef.satir - 1, 0, p.hedef.satir - 1, 0) }],
      };
      else if (p.klasor) eleman.command = { command: "revealInExplorer", title: YOL_METINLERI.ac, arguments: [vscode.Uri.file(p.klasor)] };
      return eleman;
    }
    if (p.tur === "koşum") {
      // IZLE-A03 satırı — tıklama IZLE-A04 konuşma detayını açar (webview).
      const eleman = new vscode.TreeItem(p.etiket, vscode.TreeItemCollapsibleState.None);
      eleman.description = p.aciklama;
      eleman.iconPath = satirIkonu(this.eklentiKoku, "kosum", "turuncu");
      // HST-MTR-A04: yürütücü satırı ham istem ve yanıt taşımaz; boş bir konuşma kartı açılmaz.
      if (p.kayit.rol === YURUTUCU_ROLU) {
        eleman.tooltip = YOL_METINLERI.yurutucuIpucu(p.etiket, p.kayit.zaman ?? "");
        return eleman;
      }
      eleman.tooltip = YOL_METINLERI.kosumIpucu(p.etiket, p.kayit.zaman ?? "");
      eleman.command = { command: "sarmal.konusmaDetay", title: YOL_METINLERI.konusmaDetayi, arguments: [p.kayit] };
      return eleman;
    }
    if (p.tur === "varlık") {
      const evre = kapsayiciEvre(p);   // YUZ-4: "bitti" tek tanımdan (cekirdek/durum.ts)
      // 🪆 EKL-F7-A09: kendi Blok'u olmasa da varlık sarıyorsa satır katlanabilir
      // kalır ve açıklama boş ray yerine kaç proje sardığını söyler (küme kimliği).
      const yer = this.binaYeri.get(p);   // 🏢 PNL-A31: bina ağacındaki rolü
      const binasi = this.binalar.get(p);
      const sardigi = yer?.rol === "ofis" ? yer.cocuklar!.length : binasi ? binasi.birim : this.altVarliklar(p).length;
      const eleman = new vscode.TreeItem(
        // YUZ (Founder hükmü 2026-08-26): yüzey KODU göstermez — kod makinenin
        // kimliğidir ve tip zaten ikonla söylenir; geliştiricinin okuduğu tek şey
        // ADdır ve başlık düzeniyle yazılır. Kod hover ipucunda yaşamaya devam eder.
        // Adsız düğümde kod OLDUĞU GİBİ yazılır — dönüşüm ada uygulanır, koda değil
        // (Founder turu 2026-08-27 bulgu ①; tek kapı: cekirdek/baslik.yuzeyAdi).
        yer?.ad ?? yuzeyAdi(p.ad, p.kod, p.language),
        p.cocuklar.length || sardigi || binasi?.cocuklar.length ? vscode.TreeItemCollapsibleState.Expanded
                                     : vscode.TreeItemCollapsibleState.None);
      // 🧮 IKD-BIN-E10: kökün sayacı yalnız kökün kendi planını sayar; yönetim katı plan taşımaz (IKD-BIN-E08 kararı
      // Founder'ın 2027-01-01 kuralıyla geri alınmıştır). / The counter of the root counts the plan of the root only.
      const sayac = p.cocuklar.length ? `[${p.tamam}/${p.toplam}]` : "";
      eleman.description = yer?.rol === "ofis"
        ? [YOL_METINLERI.kumeAciklama(yer.birim ?? 0), sayac].filter(Boolean).join(" · ")
          : sardigi
            ? [YOL_METINLERI.kumeAciklama(sardigi), sayac].filter(Boolean).join(" · ")
            : (sayac || YOL_METINLERI.bosRay);
      eleman.tooltip = YOL_METINLERI.varlikIpucu(p.tip === KOKSUZ_VARLIK_TIPI ? YOL_METINLERI.koksuz : typeWord(p.tip), p.kod, p.kokDizin, p.cocuklar.length, p.bloklu);
      // Şekil=SEFER (tren metaforu — A05: geometrik satır ailesinin sefer simgesi),
      // renk=durum (YUZ-4); blokaj ! rozeti köke kadar tırmanır.
      // ZRF-A06: AKTİF varlığın seferi kalp atışıyla vurgu rengine gidip gelir —
      // durum rengi öteki yarım fazda görünmeye devam eder (YUZ-4 feda edilmez),
      // aktiflik ayrıca etikette 📍 ile sabit beyan edilir.
      const durumAnlami: AnlamRengi = evre === "bitti" ? "basari" : evre === "sürüyor" ? "uyari" : "notr";
      const aktifMi = p === this.aktifVarlik;
      const anlam: AnlamRengi = aktifMi && this.aktifAtis ? "aktif" : durumAnlami;
      eleman.iconPath = binasi || yer ? this.binaSimgesi(binasi, yer, anlam)
        : satirIkonu(this.eklentiKoku, varlikSimgesi(p.tip), anlam);
      if (aktifMi) {
        eleman.description = YOL_METINLERI.aktifAciklama(String(eleman.description ?? ""));
        eleman.tooltip = YOL_METINLERI.aktifIpucu(String(eleman.tooltip ?? ""));
      }
      eleman.resourceUri = vscode.Uri.parse(`sarmal-yol:/${evre === "bitti" ? "bitti" : "notr"}/${p.bloklu}`);
      // MIM-1.1 ② el-ile odak (Founder 2026-07-18): varlık satırına tıklamak Problems
      // panelini O varlığa odaklar (ve anadizinini açar) — çok-proje tek panelde,
      // tanılar karışmadan.
      eleman.command = {
        command: "sarmal.varligaOdaklan", title: YOL_METINLERI.varligaOdaklan,
        arguments: [p.kokDizin, p.anaSar || undefined] };
      return eleman;
    }
    const o = p;   // p yukarıdaki bilgi/koşum/varlık dallarından sonra Oge'ye daraldı
    const kapsayici = o.tip !== "Adım";
    // IZLE-A03 + VIT-GRAF-A03: koşumlu YA DA kenar/kabul bilgili Adım açılabilir —
    // altında orkestrasyon akışı + graf müfettişi (bağımlı · etkiler · kabul) yaşar.
    const acilir = o.tip === "Adım" && this.bilgili(o);
    const eleman = new vscode.TreeItem(
      // HTR-YOLHARITASI-INSAN-ADI (DIL-1.1 ⑥ · Founder 2026-07-20): yol haritası İNSAN
      // içindir — etiket ad:'ı gösterir (ad yoksa koda düşer); kod tooltip'te yaşar
      // (satır 748) ve ikon tipi zaten söyler → tip öneki etikette tekrarlanmaz.
      // Başlık düzeni YALNIZ ada uygulanır; koda düşülen satırda kod aynen kalır
      // (Founder turu 2026-08-27 bulgu ①: `YTK-A01` bir kimliktir, `Ytk A01` değildir).
      // Kodsuz düğümün "kodu" tip adıdır; o da okuyanın dilinde yazılır. / A node without a code carries its type name.
      yuzeyAdi(o.ad, o.kod === o.tip ? typeWord(o.tip) : o.kod, o.language),
      // 🐢 PRF-A05 (Founder rota onayı 2026-07-19): Blok da varsayılan KAPALI —
      // kalabalık mevsim Faz'ı açılınca bütün gövdeler tek karede kurulmaz;
      // gövdenin içi kullanıcı isteğiyle açılır (yalnız açılış durumu değişti).
      kapsayici && o.cocuklar.length
        ? vscode.TreeItemCollapsibleState.Collapsed
        : acilir ? vscode.TreeItemCollapsibleState.Collapsed
                 : vscode.TreeItemCollapsibleState.None,
    );
    if (o.tip === "Adım") eleman.contextValue = "adim";   // VIT-GRAF-A04: koni kartı menüsü
    const rozet = DURUM_ROZET[o.durum] ?? DURUM_ROZET["beklemede"];
    // Founder 2026-07-12 (18:56 bulgusu): açıklama SATIRDA DEĞİL — kimi düğümün
    // ne'si var kimi yok, satır tutarsız görünüyordu; ne metni HOVER'da yaşar.
    // Satırda yalnız sayaç (kapsayıcı ilerlemesi) kalır; Adım satırı yalın KOD.
    // Founder 2026-07-14 İSTİSNA: AKTİF (geliştirmede) Adım "NEDEN RAYDA"yı HEP gösterir —
    //   hover'sız anımsatıcı (motor-susmaz ruhu): sarı satır + görev özeti = neden geliştiriliyor.
    let nedenAktif = "";
    if (o.tip === "Adım" && o.durum === "geliştirmede") {
      const g = koniCikar(o.dugum).görev;
      const n = ((g && !g.startsWith("<!--")) ? g : (o.ne ?? "")).replace(/\s+/g, " ").trim();
      // 🟡 kaldırıldı (VIT-KIMLIK-A07): satırın ikonu zaten "sürüyor" rengindedir
      // ve emoji o rengin İKİNCİ, temadan bağımsız bir kopyasıydı (YUZ-4.2).
      nedenAktif = n ? (n.length > 48 ? n.slice(0, 46) + "…" : n) : YOL_METINLERI.gelistiriliyor;
    }
    // 🧊 MIM-1.2 · `planlanmamış` beyanı (KPS-SIR-A01 · Founder hükmü 2026-09-29): beyan artık
    // meşru bir erteleme DEĞİLDİR. Fazsız Blok motorda `fazsız-blok` hatası verir ve panel bu
    // hatayı Problems yüzeyinde gösterir; satır beyanı kelimeyle işaretler (VIT-KIMLIK-A07 ·
    // sayaç), ipucu ise beyanın bir zaman bağı olmadığını ve Blokun bir Faza bağlanması
    // gerektiğini söyler.
    const planNeden = o.tip === "Blok" ? (planAlani(o.dugum, "planlanmamış")?.deger.metin ?? "").trim() : "";
    // 📅 YUZ (Founder hükmü 2026-08-26): Faz'ın zaman bilgisi ADIN İÇİNDE yaşamaz —
    // başlık kısa kalır ve panel sağa doğru kaydırılmak zorunda bırakmaz. Tarih,
    // satırın kenarında SOLUK yazıyla durur ve kaynağı `hedefTarih` alanıdır; elle
    // yazılmış bir ay adıyla çelişmesi bu yüzden imkânsızdır.
    // Satırda KISA tarih durur (31 Ağustos); tam hâli — yıl ve gün adıyla — hover'da
    // yaşar. Gerekçe ölçümdür: tam tarih satırda dururken sayaç kırpılıyordu ve ağaç
    // görünümü ikinci satırı desteklemediği için tek çare kısaltmaktı. Bilgi silinmedi,
    // yeri değişti.
    const hedefTarihDegeri = o.tip === "Faz" ? planAlani(o.dugum, "hedefTarih")?.deger.metin : undefined;
    const tarih = tarihRozetiKisa(hedefTarihDegeri, undefined, panelLanguage());
    const sayac = planNeden ? YOL_METINLERI.planlanmamisSayac(o.tamam, o.toplam) : `[${o.tamam}/${o.toplam}]`;
    // KPS-ADA-A01 (Founder şerhi 2026-09-13): başka projenin Fazına ad alanıyla
    // bağlanan Blok kendi projesinin altında durur; bağlandığı Faz ile o Fazın
    // projesi satırın yanında not olarak yazılır ve sebep ipucunda söylenir.
    const bag = o.bagliFaz;
    const bagFaz = bag ? yuzeyAdi(bag.faz.ad, bag.faz.kod, bag.faz.language) : "";
    const bagProje = bag ? yuzeyAdi(bag.proje.ad, bag.proje.kod, bag.proje.language) : "";
    eleman.description = kapsayici
      ? [tarih, sayac, bag ? YOL_METINLERI.caprazFaz(bagFaz, bagProje) : ""].filter(Boolean).join("  ·  ")
      : nedenAktif;
    // İpucu panelin `title` niteliğine yazılır ve orada Markdown çözülmez: metin düzdür, kullanıcının
    // `ne` metni olduğu gibi kalır. / The hover ends in a `title`: plain text, user text untouched.
    let ipucu = o.kod === o.tip ? typeWord(o.tip) : `${typeWord(o.tip)} · ${o.kod}`;
    if (kapsayici) ipucu += `  [${o.tamam}/${o.toplam}]`;
    if (o.hedefTarih) ipucu += YOL_METINLERI.tarife(o.hedefTarih);
    if (planNeden) ipucu += YOL_METINLERI.planlanmamis(planNeden);
    if (bag) ipucu += YOL_METINLERI.caprazFazIpucu(bagFaz, bagProje);
    // KOD-INGILIZCE-YUZ: düğümün `ne` metni dosyanın içeriğidir ve her dilde olduğu gibi
    // basılır; İngilizce yüz onu tipin sözlük tarifiyle değiştiremez.
    if (o.ne) ipucu += `\n\n${o.ne}`;
    // Kapsayıcının durumu Adımlarından türer; simge ve Mini Graf da onu gösterir. / A container shows its derived state.
    ipucu += `\n\n${statusWord(kapsayici ? containerStatus(o) : o.durum)}`;
    if (o.bloklu > 0 && kapsayici) ipucu += YOL_METINLERI.blokluAlt(o.bloklu);
    eleman.tooltip = ipucu;
    if (kapsayici) {
      // YUZ-4 (Founder kilitleri 2026-07-12): ŞEKİL=TİP DAİMA (paket hep
      // Blok, takvim hep Faz — hiçbir durumda değişmez) · RENK=DURUM daima
      // (yeşil=bitti · sarı=sürüyor · gri=bekliyor — kanonik evre durumTuret'ten;
      // renk kurulu BUG ① kapandı: bloklu-içeren kapsayıcı ! rozetini decoration'dan
      // alır, ikon rengi ÇALINMAZ). Yazı rengi tip DEĞİL — YUZ-4 durum anahtarı.
      const evre = kapsayiciEvre(o);
      // VIT-KIMLIK-A03 (Founder seçimi 2026-07-28): kapsayıcı satırın şekli
      // GEOMETRİK SVG ailesinden gelir ve TEK kaynaktan (simge-cizelgesi.ts)
      // okunur. iconPath currentColor çözmediği için açık/koyu + evre
      // varyantları build'de arac/simge-uret.mjs ile AYNI kaynaktan türer;
      // renk değeri yalnız üreticinin çizelgesinde yaşar (YUZ-4.1). YUZ-4
      // kilidi aynen: ŞEKİL=TİP DAİMA (dosya gövdesi) · RENK=DURUM daima (evre eki).
      // VIT-KIMLIK-A05: codicon geri-düşüşü yok — kök ya da eksen bilinmiyorsa
      // satır simgesiz kalır (uydurma yapılmaz, hazır ikona dönülmez).
      const eksen = (EKSEN_TIPLERI as readonly string[]).includes(o.tip)
        ? (o.tip as EksenTipi) : undefined;
      eleman.iconPath = (this.eklentiKoku && eksen)
        ? {
            light: vscode.Uri.joinPath(this.eklentiKoku, eksenSvgVaryanti(eksen, evre, "acik")),
            dark:  vscode.Uri.joinPath(this.eklentiKoku, eksenSvgVaryanti(eksen, evre, "koyu")),
          }
        : undefined;
      eleman.resourceUri = vscode.Uri.parse(`sarmal-yol:/${evre === "bitti" ? "bitti" : "notr"}/${o.bloklu}`);
      // Founder 2026-07-12: "Faz'a tıklayınca neden kod bloğuna gidemiyoruz?" —
      // kapsayıcı satırı da tanımına atlar (Adım'la aynı hak; ok işareti aç/kapa'ya bakar).
      eleman.command = {
        command: "vscode.open", title: YOL_METINLERI.ac,
        arguments: [o.dosya, { selection: new vscode.Range(o.satir - 1, 0, o.satir - 1, 0) }],
      };
    } else {
      // YUZ-4 checkbox kanunu — TEK SEMBOL (Founder 2026-07-13): en küçük Adım'da
      // kutu TEK durum/eylem yüzeyidir. beklemede/geliştirmede/tamamlandı hep
      // checkbox ile gösterilir (☐/☑); AYRI durum çemberi ÇİZİLMEZ — eskiden
      // kutu + ○ çember iki sembol veriyordu (kafa karışıklığı). Durum RENGİ
      // satır decoration'ından okunur (YUZ-4: geliştirmede=sarı label · tamamlandı=
      // soluk). YALNIZ bloklu'da checkbox YOK ("tıklanacak şey yok" dürüstlüğü) →
      // orada ikon (circle-slash) tek sembol olur.
      // Founder 2026-07-14 REGRESYON ONARIMI: AKTİF (geliştirmede) Adım DÖNEN ikon
      //   (sync~spin animasyonu) taşımalı — "şu an bunun üstünde çalışılıyor" göstergesi.
      //   YUZ-4'da checkbox eklenince kaybolmuştu; checkbox iconPath'i GİZLİYOR (VS Code
      //   kısıtı) → geliştirmede'de checkbox yerine SALT dönen ikon (animasyon öncelikli).
      //   beklemede/tamamlandı checkbox (işaretle→tamamla) · bloklu circle-slash.
      // YAS-4: doğrulanmamış da ikon dalında — checkbox "işaretle→tamamla" davet eder,
      // oysa kanıtsız işte elle 'tamamlandı' yaz-anında reddedilir (yanlış davet olmaz).
      if (o.durum === "geliştirmede" || o.durum === "bloklu" || o.durum === "doğrulanmamış") {
        eleman.iconPath = new vscode.ThemeIcon(rozet.ikon, new vscode.ThemeColor(rozet.renk));
      } else {
        eleman.checkboxState = o.durum === "tamamlandı"
          ? vscode.TreeItemCheckboxState.Checked
          : vscode.TreeItemCheckboxState.Unchecked;
      }
      eleman.resourceUri = vscode.Uri.parse(`sarmal-yol:/${DURUM_ANAHTAR[o.durum] ?? "notr"}/0`);
      // dosyada konuma zıpla
      eleman.command = {
        command: "vscode.open", title: YOL_METINLERI.ac,
        arguments: [o.dosya, { selection: new vscode.Range(o.satir - 1, 0, o.satir - 1, 0) }],
      };
    }
    return eleman;
  }

  /** VIT-KIMLIK-A07: webview metnindeki arayüz işaretlerini kilitli vektörel
   *  aileye çevirir. Kök yoksa (saf sınama kurulumu) metin DOKUNULMADAN döner —
   *  panel çökmez ve metinsel etiket her hâlde yerinde kalır (YUZ-4.2). */
  private aile(metin: string): string {
    const kok = this.eklentiKoku;
    if (!kok) return metin;
    return aileyeCevir(metin, (g) => readFileSync(join(kok.fsPath, g), "utf8"));
  }

  /** Ailenin bir üyesini webview'e ADIYLA basar. Emoji anahtarı üzerinden
   *  geçmez: yüzeyin kendi yazdığı işaret doğrudan aile adıyla anılır ve
   *  kaynakta emoji kalmaz. */
  private ikon(ad: SatirSimgesi): string {
    const kok = this.eklentiKoku;
    if (!kok) return "";
    return satirSvgGovdesi(ad, (g) => readFileSync(join(kok.fsPath, g), "utf8"));
  }

  /** Durum rozetinin webview karşılığı. YUZ-4 kilidi burada da geçerlidir:
   *  ŞEKİL sabittir (nokta), RENK durumdan gelir ve tema ROLÜNDEN okunur —
   *  ham renk değeri hiçbir yere yazılmaz (YUZ-4.1). Rol adının tek kaynağı
   *  DURUM_ROZET çizelgesidir; webview'de CSS değişkenine çevrilir. */
  private durumIkonu(durum: Durum): string {
    const kok = this.eklentiKoku;
    if (!kok) return "";
    const rol = (DURUM_ROZET[durum] ?? DURUM_ROZET["beklemede"]).renk.replace(/\./g, "-");
    const govde = satirSvgGovdesi("nokta", (g) => readFileSync(join(kok.fsPath, g), "utf8"));
    return `<span class="sr-durum" style="color:var(--vscode-${rol})">${govde}</span>`;
  }

  /** VIT-GRAF-A04: koni detay KARTI — Adım'ın koni alanları + graf kenarları tek
   *  webview'de (Founder kart fikri · 2026-07-10). YALNIZ okuma; yazım koniYaz kapısında. */
  koniKartHtml(o: Oge): string {
    const koni = koniCikar(o.dugum);                      // TEK kaynak: cekirdek/koni.ts
    const d = this.dagDugumu(o.kod, o.dosya);   // ORK-4: koni kartının kenar yüzü ortak kodda da dolu kalır (KPS-KOD-A01)
    const e = this.etkiAl(o.kod);   // 🐢 PRF-A05: kart da önbellekten okur
    const atlaLink = (kod: string): string => {
      const h = this.dag?.dugumler.get(kod);
      const r = h?.durum ? this.durumIkonu(h.durum as Durum) : "";
      const metin = `${r}${kacir(kod)}${h ? ` <span class="k">(${kacir(typeWord(h.tip))})</span>` : ""}`;
      return h
        ? `<a href="command:sarmal.dosyaAc?${encodeURIComponent(JSON.stringify([h.dosya, h.satir]))}">${metin}</a>`
        : metin;
    };
    const liste = (kodlar: string[], not?: (k: string) => string): string =>
      kodlar.length
        ? `<ul>${kodlar.map((k) => `<li>${atlaLink(k)}${not ? ` <span class="k">${not(k)}</span>` : ""}</li>`).join("")}</ul>`
        : `<p class="k">${YOL_METINLERI.yok}</p>`;
    const alan = (baslik: string, metin: string): string =>
      `<h2>${this.aile(baslik)}</h2><pre>${kacir(metin)}</pre>`;
    const gecisliKume = new Set(e?.gecisli ?? []);

    // #7 (Founder açık-ucu): "Adım bir Kural/Anayasa'ya bağlıysa bağlı kuralları göster."
    // Kapsam eşleşmesi cekirdek/kuralci TEK KAYNAK (dugumeDusenKurallar). SALIENCE
    // BÜTÇESİ (YUZ-4 ruhu): joker (genel/tümü) kurallar Yasa rolünde olmayan TÜM düğümlere
    // düşer (KPS-KON-A01: Karar gibi bir hükmün kendisine joker yük düşmez) — bu düğüme
    // ÖZEL değildir; tam listelenirse kart boğulur (Founder'ın KONI_ESIGI=20 kaygısı).
    // Bu yüzden HEDEFLİ kurallar (ad/aile/kod eşleşen — bu Adım'ı özelleştiren) tam
    // gösterilir; genel yasa yalnız SAYIYLA anılır (otorite'ye göre sıralı — anayasa üstte).
    const otoriteSirala = (a: KuralBilgi, b: KuralBilgi): number =>
      (OTORITE_SIRA[b.otorite ?? "tercih"] ?? 1) - (OTORITE_SIRA[a.otorite ?? "tercih"] ?? 1);
    const dusen = dugumeDusenKurallar(o.dugum, this.kurallar, WIDGET_TIPLERI);
    const hedefli = dusen.filter((k) => !KAPSAM_JOKER.has(k.kapsam ?? "")).sort(otoriteSirala);
    const joker = dusen.filter((k) => KAPSAM_JOKER.has(k.kapsam ?? "")).sort(otoriteSirala);
    const kuralSatiri = (k: KuralBilgi): string => {
      const rozet = OTORITE_ROZET[k.otorite ?? "tercih"] ?? OTORITE_ROZET["tercih"];
      const uri = this.kuralUri.get(k);
      const baslik = `${k.ebedi ? this.ikon("kilit") : ""}${kacir(k.kod)}`;
      const bag = uri
        ? `<a href="command:sarmal.dosyaAc?${encodeURIComponent(JSON.stringify([uri.fsPath, k.d.satir]))}">${baslik}</a>`
        : baslik;
      const ne = kuralNe(k);
      const hamKapsam = k.kapsam ?? "";
      const kapsam = valueWord("kapsam", hamKapsam);   // genel, tip ya da aile adı / global, a type or a family name
      const ust = `${this.ikon(rozet.simge)}${valueWord("otorite", rozet.ad)}${YOL_METINLERI.kuralKapsami(k.katman ? kacir(valueWord("katman", k.katman)) : "", kacir(kapsam))}`;
      return `<li>${bag} <span class="k">${ust}</span>${ne ? `<br><span class="k">${kacir(ne)}</span>` : ""}</li>`;
    };
    // genel yasa TÜM düğümlere düşer → katlı (salience): sayı görünür, liste tıkla-aç.
    const jokerBolum = joker.length
      ? `<details><summary class="k">${YOL_METINLERI.genelYasa(joker.length)}</summary><ul>${joker.map(kuralSatiri).join("")}</ul></details>`
      : "";
    const kurallarBolum = hedefli.length
      ? `<h2>${this.aile(YOL_METINLERI.bagliKurallar(hedefli.length))}</h2><ul>${hedefli.map(kuralSatiri).join("")}</ul>${jokerBolum}`
      : `<h2>${this.aile(YOL_METINLERI.bagliKurallar())}</h2><p class="k">${YOL_METINLERI.ozelKuralYok}</p>${jokerBolum}`;

    return `<!DOCTYPE html><html lang="${YOL_METINLERI.webDili}"><meta charset="UTF-8">${WEBVIEW_STIL}<body>
<h1>${this.ikon("kart")}${this.durumIkonu(o.durum)}${kacir(o.kod)}</h1>
<p class="k">${kacir(typeWord(o.tip))} · ${kacir(statusWord(o.durum))} ·
<a href="command:sarmal.dosyaAc?${encodeURIComponent(JSON.stringify([o.dosya.fsPath, o.satir]))}">${this.aile(YOL_METINLERI.dosyadaAc)}</a></p>
<p>${kacir(o.ne)}</p>
${alan(YOL_METINLERI.alan("görev"), koni.görev)}
${alan(YOL_METINLERI.alan("kabul"), koni.kabul)}
${alan(YOL_METINLERI.alan("sınır"), koni.sınır)}
${koni.dokunulmaz !== "<!-- TODO -->" ? alan(YOL_METINLERI.alan("dokunulmaz"), koni.dokunulmaz) : ""}
${koni.referans !== "<!-- TODO -->" ? alan(YOL_METINLERI.alan("referans"), koni.referans) : ""}
${koniAlani(o.dugum, "rapor") !== "<!-- TODO -->" ? alan(YOL_METINLERI.alan("rapor"), koniAlani(o.dugum, "rapor")) : ""}
${koniAlani(o.dugum, "yama") !== "<!-- TODO -->" ? alan(YOL_METINLERI.alan("yama"), koniAlani(o.dugum, "yama")) : ""}
<h2>${this.aile(YOL_METINLERI.bagimliDugumler)}</h2>${liste(d?.oncekiler ?? [])}
<h2>${this.aile(YOL_METINLERI.etkiledigiDugumler)}</h2>${liste([...(e?.dogrudan ?? []), ...(e?.gecisli ?? [])],
      (k) => this.aile(gecisliKume.has(k) ? YOL_METINLERI.gecisli : YOL_METINLERI.dogrudan))}
${kurallarBolum}
</body></html>`;
  }

  /**
   * Kutucuk → dosyaya durum yaz (WorkspaceEdit; autosave diske indirir). `tamamlandı` bu işlevin kendi
   * yazımına hiç ulaşmaz: kapanış kapısı onu kanıtla ya da gerekçeyle yazar (step-closing-panel.ts).
   * `done` never reaches the writer below: the closing gate writes it with evidence or with a reason.
   */
  async durumYaz(o: Oge, yeni: Durum): Promise<void> {
    // Sınamalar koşarken aynı Adıma ikinci bir yazım yapılmaz. / No second write to the same Step while its tests run.
    if (this.closing.isRunning(o.dosya, o.kod)) { this.degisti.fire(); return; }
    // ── TUR-2 DURUM MAKİNESİ (Founder kilidi): yasak geçiş panelden de YAZILAMAZ —
    //    tablo gömülü kanondan (üç yazıcı aynı tabloyu okur, aynı cümleyi söyler).
    const gecisler = (GOMULU_KAYIT as { durumGecisleri?: DurumGecisleri }).durumGecisleri;
    const sinif = gecisSinifla(o.durum, yeni, gecisler);
    panelSayacı.belgeAcma += 1;   // kullanıcı gezinmesi — panel TURU belge açmaz
    const doc = await vscode.workspace.openTextDocument(o.dosya);
    // Yazılan sözcük DOSYANIN dilindedir, panelin değil. / The written word is in the language of the FILE, not of the panel.
    const language = sourceLanguage(doc.getText(), projectLanguage(dirname(o.dosya.fsPath)));
    if (sinif === "yasak") {
      // Cümle okuyanın, durumun adı dosyanın dilindedir. / The sentence is for the reader, the status is named as in the file.
      void vscode.window.showWarningMessage(yasakGecisMesaji(o.durum, yeni, o.kod, panelLanguage(), language));
      this.degisti.fire();   // reddedilen checkbox görsel durumu geri alınsın
      return;
    }
    if (sinif === "bilgi") {
      void vscode.window.setStatusBarMessage(YOL_METINLERI.geriAlma(o.kod, statusWord(o.durum), statusWord(yeni)), 5000);
    }
    if (yeni === "tamamlandı") { await this.closing.close(o.dosya, o.kod); return; }
    const edit = new vscode.WorkspaceEdit();
    const word = wordFor(yeni, "value", language, "durum");
    if (o.durumSatir !== undefined && o.durumSutun !== undefined && o.durumUzunluk) {
      // mevcut değeri quote-güvenli değiştir (EKL-F9-A09): tırnak sınırları otomatik
      // kapsanır — yarım tırnak/bayat-konum bozması imkânsız (null → dokunma).
      const satirNo = o.durumSatir - 1;
      const eskiSatir = doc.lineAt(satirNo).text;
      // Dosya arada öteki dile çevrilmişse konum bayattır: orada bu durumun sözcüğü yoksa dokunulmaz.
      // After a switch of language the position is stale: without this status at that place nothing is written.
      const at = o.durumSutun - 1;
      const found = eskiSatir[at] === '"' ? eskiSatir.slice(at + 1, at + 1 + o.durumUzunluk) : eskiSatir.slice(at, at + o.durumUzunluk);
      if (canonicalOf(found, "value", "durum") !== o.durum) { this.degisti.fire(); return; }
      const yeniSatir = satirdaDegerDegistir(eskiSatir, o.durumSutun, o.durumUzunluk, word);
      if (yeniSatir === null) return;   // fail-safe: konum bayat — dosyayı bozma
      edit.replace(o.dosya, new vscode.Range(satirNo, 0, satirNo, eskiSatir.length), yeniSatir);
    } else {
      // parametre yok → düğüm adından sonraki ilk "(" ardına ekle
      const satir = doc.lineAt(o.satir - 1).text;
      // ÇİFT-YAZIM KALKANI (ray1 vakası 2026-07-12): satırda zaten durum: varsa
      // öge bayattır (watcher tazelemeden ikinci tık) — dosyayı bozma, dokunma.
      if ([...satir.matchAll(/([\p{L}]+)\s*:/gu)].some((m) => canonicalOf(m[1]!, "field") === "durum")) return;
      const ac = satir.indexOf("(", 0);
      if (ac < 0) return;
      edit.insert(o.dosya, new vscode.Position(o.satir - 1, ac + 1), ` ${wordFor("durum", "field", language)}: ${degerBicimle(word)},`);
    }
    await vscode.workspace.applyEdit(edit);
  }
}

/**
 * Panelin gövdeye verdiği yüz: dil tazelemesi ile salt okur ölçüm kapısı.
 *
 * `kodlar()` PRF-TA-A04 nöbeti içindir ve eklentinin dış yüzüne bağlanır
 * (eklenti.ts `SarmalEklentiYuzu`); panelin gösterdiği ağaç başka türlü
 * dışarıdan okunamaz.
 */
/** `sarmal.dosyaAc` komutunun isteğe bağlı üçüncü argümanı. */
export interface DosyaAcSecenegi {
  /** Dosya editörde açılır fakat odak çağıran yüzeyde (Sarmal paneli) kalır. */
  odakPanelde?: boolean;
}

export interface PanelBagi {
  /** Ray değiştirme: varlık satırının atalarını açar, satırı seçer ve görünür kılar. */
  varligaGit(varlik: unknown): void;
  /** Sarmal paneli şu an görünür mü. */
  gorunurMu(): boolean;
}

export interface YolHaritasiYuzu {
  /** Panelin okuduğu veri kaynağı (kendi TreeView'ü yoktur). */
  readonly saglayici: YolHaritasi;
  readonly miniGraf: MiniGrafGorunumu;
  /** Sarmal paneli kurulunca ray değiştirme ile görünürlük ölçümü ona bağlanır. */
  panelBagla(p: PanelBagi): void;
  diliTazele(): void;
  /** Panelin ŞU AN gösterdiği plan kodları — salt okur. */
  kodlar(): string[];
  /** 🧩 VIT-K78-A10: ağaç şu an görünür mü (Ray bölümü seçiliyken doğru) — salt okur. */
  gorunurMu(): boolean;
}

/** Paneli kur: ağaç + kutucuk olayları + tur görüntüsü aboneliği + koni-kartı menüsü.
 *  PRF-A04: olcum verilirse panel turları 'Sarmal Performans' kanalına düşer.
 *  PRF-TA-A03: `turIste` gövdeden gelir ve el ile yenileme düğmesi bir DENETİM TURU
 *  ister; panelin kendi turu, kendi kilidi ve kendi izleyicisi yoktur. */
export function yolHaritasiKaydi(context: vscode.ExtensionContext,
                                 olcum?: (satir: string) => void,
                                 odak?: OdakKapisi,
                                 meyve?: MeyveKapisi,
                                 turIste?: (tetik: string) => void): YolHaritasiYuzu {
  // YUZ-4: panel satırları DURUM renginde + blokaj ! rozeti (sarmal-yol:// dekorasyonu)
  context.subscriptions.push(vscode.window.registerFileDecorationProvider(new YolRenklendirici()));
  const saglayici = new YolHaritasi();
  saglayici.eklentiKoku = context.extensionUri;   // VIT-KIMLIK-A03: geometrik iconPath kökü
  // 🏢 PNL-A31: eklentinin kendi deposu paket ilanından okunur (bina ağacında marka simgesinin tek istisnası).
  const depo = (context.extension?.packageJSON as { repository?: { url?: unknown } | string } | undefined)?.repository;
  saglayici.kendiDepoAdresi = typeof depo === "string" ? depo : typeof depo?.url === "string" ? depo.url : undefined;
  saglayici.olcum = olcum;
  // Founder 2026-10-21: ağaç artık kendi TreeView'ünü kurmaz; Sarmal paneli (Ray sekmesi)
  // sağlayıcıyı olduğu gibi okur ve satırları kendi webview'ünde çizer (panel.ts).

  // ── VIT-GRAF-A08: 🕸️ mini graf — yol haritasının altındaki boşlukta tek proje
  //    grafı; panel seçimi + imleç (aşağıdaki geciktirici) buraya da akar.
  //    Odak kapısı eklenti gövdesinden gelir: graf ODAKTAKİ VARLIĞI gösterir ve
  //    odak değişince tazelenir (üç tanı yüzeyiyle aynı süzgeç, aynı olay).
  //    Meyve kapısı da gövdeden gelir: graf beyan edilen teslimin diskte olup
  //    olmadığını buradan öğrenir ve boş camı ona göre çizer (VIT-GRAF-A12).
  const miniGraf = miniGrafKaydi(context, () => saglayici.dagAl(), odak, meyve);
  let panelBagi: PanelBagi | undefined;

  // ── ZRF-A06 · aktif-varlık nabzı: imlecin yaşadığı proje roketi tek kalple atar ──
  saglayici.aktifligiGuncelle(vscode.window.activeTextEditor);
  context.subscriptions.push(
    nabizAbone((a) => saglayici.nabizAt(a)),
    vscode.window.onDidChangeActiveTextEditor((e) => saglayici.aktifligiGuncelle(e)),
  );

  // ── VIT-GRAF-A05: 🧠 CANLI HARİTA — tek koni kartı + imleç takibi ──────────
  // Kart açıkken imleç KOD'lu bir düğüme gelince kart TIKLAMASIZ o düğüme
  // tazelenir ("IDE değil proje beyni"). Geciktirici tuş-seli hesabını keser;
  // sarmal.liveMap ayarı kapatınca imleç sessizdir (kart elle-tık kalır).
  let acikKart: vscode.WebviewPanel | undefined;
  let acikKartKodu = "";
  const kartGoster = (oge: Oge): void => {
    if (acikKart) {
      acikKart.title = YOL_METINLERI.kartBasligi(oge.kod);
      acikKart.webview.html = saglayici.koniKartHtml(oge);
      acikKart.reveal(vscode.ViewColumn.Beside, true);
    } else {
      acikKart = vscode.window.createWebviewPanel(
        "sarmalKoniKart", YOL_METINLERI.kartBasligi(oge.kod), { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
        { enableCommandUris: true });   // yalnız kendi ürettiğimiz escape'li komut linkleri
      // 🎴 VIT-KIMLIK-A07: sekmenin işareti BAŞLIK METNİNDE değil, sekmenin kendi
      // ikon yuvasında yaşar. Bir webview sekmesi `iconPath` taşır, yani ailenin
      // FİZİKSEL olarak ulaştığı bir yüzeydir ve YUZ-4.2 gereği işaret oradan
      // gelir; başlıkta kalan emoji ise platforma göre başka çizilir ve rengini
      // temadan almazdı. Metinsel etiket (KOD) yerinde kalır — ikon onu İKAME
      // ETMEZ, yalnız yanında durur.
      acikKart.iconPath = satirIkonu(context.extensionUri, "kart");
      acikKart.onDidDispose(() => { acikKart = undefined; acikKartKodu = ""; });
      acikKart.webview.html = saglayici.koniKartHtml(oge);
    }
    acikKartKodu = oge.kod;
  };
  // İmleç satırını kapsayan EN DERİN kod'lu düğüm (anahat kapsam mantığının ikizi).
  const imlecKodu = (doc: vscode.TextDocument, satir: number): string | undefined => {
    const bildirimler = programAl(doc)?.bildirimler;
    if (!bildirimler) return undefined;
    let bulunan: string | undefined;
    const sonSatir = (d: Dugum): number => {
      let s = d.satir;
      for (const c of d.cocuklar) s = Math.max(s, sonSatir(c));
      return s;
    };
    const gez = (d: Dugum): void => {
      if (satir + 1 >= d.satir && satir + 1 <= sonSatir(d) + 1) {
        const kod = d.parametreler.find((p) => p.ad === "kod")?.deger.metin;
        if (kod) bulunan = kod;          // daha derini bulursa üzerine yazar
        d.cocuklar.forEach(gez);
      }
    };
    bildirimler.forEach(gez);
    return bulunan;
  };
  const imlecTakip = geciktir(() => {
    const ed = vscode.window.activeTextEditor;
    if (!ed || ed.document.languageId !== "sarmal") return;
    const kod = imlecKodu(ed.document, ed.selection.active.line);
    if (!kod) return;
    miniGraf.dugumSec(kod);   // VIT-GRAF-A08: mini graf imleci hep izler (kart açık olmasa da)
    if (!acikKart) return;
    if (!readSwitch("liveMap", true)) return;
    if (kod === acikKartKodu) return;
    const oge = saglayici.kodlaBul(kod);
    if (oge) kartGoster(oge);
  });
  context.subscriptions.push(
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (e.textEditor.document.languageId === "sarmal") imlecTakip.cagir();
    }),
  );

  // ── 🗺️ PRF-TA-A03: PANEL TURUN YAYININA ABONEDİR ──────────────────────────
  //    Panelin kendi `**/*.sar` izleyicisi, üç yüz elli milisaniyelik olay hattı,
  //    tek-uçuş kilidi ve açılış tetiği KALKTI. Gerekçe ölçülmüştür: denetim turu
  //    zaten aynı dosyaları topluyor, ayrıştırıyor ve mevsim çevrimini uyguluyordu;
  //    panelin ikinci hattı aynı işi ikinci kez yapıyor, üstelik iki hat yarıştığı
  //    için soğuk açılışta kaybeden dosya sahte kırık damgası yiyordu. Artık tek
  //    hat vardır, tek kilit vardır (gövdedeki `denetimKilidi`) ve panel o hattın
  //    sonucunu dinler. Mini Graf de AYNI dinleyicide tazelenir: graf panelin
  //    kurduğu Dag'ı okur ve ayrı bir tetik ikinci bir çizim turu doğururdu.
  const goreli = (u: vscode.Uri): string => vscode.workspace.asRelativePath(u, false);
  const goruntuyuIsle = (g: TurGoruntusu): void => {
    saglayici.yenile(g);
    miniGraf.tazele();
  };
  context.subscriptions.push({ dispose: turGoruntusunuDinle(goruntuyuIsle) });
  // Geç kurulan tüketici ilk turu kaçırmasın (tur-goruntusu.ts `sonTurGoruntusu`
  // sözleşmesi). Bu bir TUR İSTEĞİ değildir: elde bir kayıt varsa panel kendini
  // ondan doldurur, yoksa ilk yayını bekler ve hiçbir tarama başlatmaz.
  const acilistakiGoruntu = sonTurGoruntusu();
  if (acilistakiGoruntu) goruntuyuIsle(acilistakiGoruntu);
  // El ile yenileme bir DENETİM TURU ister; 'el-ile' tetiği tam tur kümesindedir
  // (izleyici-cekirdek · TAM_TUR_TETIKLERI), çünkü kullanıcı düğmeye bastığında
  // bütün çalışma alanının yeniden kurulmasını bekler. Gövde kapıyı vermediyse
  // düğme sessizdir: panel kendi turunu KURAMAZ, ikinci bir tur gövdesi doğmaz.
  const tazele = (): void => turIste?.("el-ile");
  // IZLE-A03: trace yazımı → panel ≤1sn (350ms debounce dahil) — 'anlık' ölçülür (lig uzlaşısı).
  // Trace yolları .sarmal altındadır (süzgeç onları bilerek eler) → kendi hattı süzgeçsizdir.
  // RED-2 onarımı: iz yolu KENDİ kilidiyle koşar — tam panel turunun (findFiles+AST+DAG)
  // kuyruğuna girmez; meşgul panel turunda bile ≤1sn yapısal olarak korunur (davranış-testli).
  const izIzleyici = vscode.workspace.createFileSystemWatcher("**/.sarmal/trace/*.jsonl");
  const izKilidi = new TekUcusKilidi((tetik) => saglayici.izTazele(tetik), undefined,
    (h) => saglayici.olcum?.(IZ_METINLERI.turCoktu("iz", h instanceof Error ? h.message : String(h))));
  const izHatti = new OlayHatti({ gurultu: () => false, gecikmeMs: 350,
    iste: (t) => izKilidi.iste(t) });
  const izTazele = (u: vscode.Uri): void => izHatti.olay(goreli(u), "iz-olayı");
  // İzler açılışta bir kez yüklenir. Eskiden bu yükleme panelin kendi tam turunun
  // içindeydi ve o tur kalktığı için yükleme kendi hattına indi; hat aynı hattır,
  // yalnız ilk isteği kendisi verir. Aksi hâlde koşum satırları eklenti açıldıktan
  // sonra ilk trace yazımına kadar boş kalırdı.
  izKilidi.iste("başlangıç");

  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => izKilidi.iste("klasör")),
    izIzleyici,
    izIzleyici.onDidCreate(izTazele), izIzleyici.onDidChange(izTazele), izIzleyici.onDidDelete(izTazele),
    // IZLE-A04: koşum düğümüne tıkla → tam konuşma webview'i (ham prompt · ham yanıt ·
    // model · ajan imzası · token — hiçbir alan gizlenmez; onizleme.ts webview deseni)
    vscode.commands.registerCommand("sarmal.konusmaDetay", (kayit: Record<string, unknown>) => {
      const panel = vscode.window.createWebviewPanel(
        "sarmalKonusma", YOL_METINLERI.konusmaBasligi(kayit?.rol && YOL_METINLERI.rolAdi(String(kayit.rol)), kayit?.adım),
        vscode.ViewColumn.Beside, {});
      // 🎴 VIT-KIMLIK-A07: koni kartıyla AYNI desen — sekmenin işareti başlık
      // metninde değil, sekmenin kendi ikon yuvasındadır ve kilitli aileden gelir.
      panel.iconPath = satirIkonu(context.extensionUri, "kosum");
      const imza = kayit?.ajanİmza as { kod?: string; ad?: string } | undefined;
      // VIT-KIMLIK-A07: konuşma kartının işaretleri de kilitli aileden gelir;
      // okuyucu eklenti kökünden beslenir ve gömülü SVG temanın rengini miras alır.
      const oku = (g: string): string => readFileSync(join(context.extensionUri.fsPath, g), "utf8");
      const aile = (metin: string): string => aileyeCevir(metin, oku);
      const ikon = (ad: SatirSimgesi): string => satirSvgGovdesi(ad, oku);
      panel.webview.html = `<!DOCTYPE html><html lang="${YOL_METINLERI.webDili}"><meta charset="UTF-8">${WEBVIEW_STIL}<body>
<h1>${ikon("kosum")}${kacir(kayit?.rol && YOL_METINLERI.rolAdi(String(kayit.rol)))} · ${kacir(kayit?.adım)}</h1>
<p class="k">${aile(YOL_METINLERI.konusmaOzeti(kacir(kayit?.zaman), kacir(imza ? `${imza.kod} (${imza.ad})` : "—"), kacir(kayit?.tokenGiriş ?? "?"), kacir(kayit?.tokenÇıkış ?? "?"), kacir(kayit?.sıra)))}</p>
${Array.isArray(kayit?.beceriler) && (kayit.beceriler as string[]).length
  ? `<p class="k">${aile(YOL_METINLERI.beceriler(kacir((kayit.beceriler as string[]).join(" · "))))}</p>` : ""}
<h2>${aile(YOL_METINLERI.hamPrompt)}</h2><pre>${kacir(kayit?.hamPrompt)}</pre>
<h2>${aile(YOL_METINLERI.hamYanit)}</h2><pre>${kacir(JSON.stringify(kayit?.hamYanıt, null, 2))}</pre>
</body></html>`;
    }),
    // VIT-GRAF-A04: 🃏 koni kartı — panelde Adım'a sağ-tık/inline düğme → detay webview
    // (satıra-atla tıklaması korunur, kart onu EZMEZ). YALNIZ okuma (DIL-2).
    // A05: TEK canlı kart — açıkken yeniden istenirse öne gelir + tazelenir;
    // imleç-takibi (aşağıda) aynı paneli günceller.
    vscode.commands.registerCommand("sarmal.koniKart", (oge?: PanelOge) => {
      if (!oge || oge.tur !== "oge" || oge.tip !== "Adım") return;
      kartGoster(oge);
    }),
    vscode.commands.registerCommand("sarmal.dosyaAc", async (yol: string, satir: number, secenek?: DosyaAcSecenegi) => {
      panelSayacı.belgeAcma += 1;   // kullanıcı gezinmesi — panel TURU belge açmaz
      const doc = await vscode.workspace.openTextDocument(yol);
      // Sarmal panelinden gelen açılışta odak panelde kalır (OZK-13 · PNL-A05); öteki yüzeyler değişmez.
      await vscode.window.showTextDocument(doc, {
        selection: new vscode.Range(Math.max(0, satir - 1), 0, Math.max(0, satir - 1), 0),
        preserveFocus: secenek?.odakPanelde === true,
      });
    }),
    vscode.commands.registerCommand("sarmal.yolHaritasiYenile", tazele),
    // Editör ampulündeki "Adımı tamamla" panelle aynı kapıdan geçer. / "Complete the Step" of the editor bulb uses the same gate.
    vscode.commands.registerCommand(CLOSE_STEP_COMMAND, (uri: vscode.Uri, kod: string) => saglayici.closing.close(uri, kod)),
    // 🚆 Ray Değiştir (MIM-1): varlıklar/projeler arası tek tuşla geçiş
    vscode.commands.registerCommand("sarmal.rayDegistir", async () => {
      const varliklar = saglayici.varlikListesi();
      const secim = await vscode.window.showQuickPick(
        varliklar.map((v) => ({
          label: yuzeyAdi(v.ad, v.kod, v.language),
          description: YOL_METINLERI.rayBloklari(v.tamam, v.toplam, v.cocuklar.length),
          varlik: v,
        })),
        { placeHolder: YOL_METINLERI.raySec });
      if (secim) panelBagi?.varligaGit(secim.varlik);
    }),
  );
  // Açılış tetiği YOKTUR: ilk resmi turun ilk yayını getirir (gövdedeki
  // `denetimKilidi.iste("başlangıç")`). Panelin ayrıca tetiklemesi, aynı ağacı iki
  // kez kuran ve soğuk açılışta birbiriyle yarışan ikinci hattın ta kendisiydi.
  return {
    kodlar: () => saglayici.panelKodlari(),
    gorunurMu: () => panelBagi?.gorunurMu() ?? false,
    saglayici,
    miniGraf,
    panelBagla: (p) => { panelBagi = p; },
    diliTazele(): void {
      saglayici.diliTazele();
      miniGraf.yenidenCiz("dil");
      if (acikKart && acikKartKodu) {
        const oge = saglayici.kodlaBul(acikKartKodu);
        if (oge) {
          acikKart.title = YOL_METINLERI.kartBasligi(oge.kod);
          acikKart.webview.html = saglayici.koniKartHtml(oge);
        }
      }
    },
  };
}
