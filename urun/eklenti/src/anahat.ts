// ═══════════════════════════════════════════════════════════════════════════
// anahat.ts — Anahat / Outline (DocumentSymbolProvider)
//
//   Widget ağacını Outline panelinde + breadcrumb'da gösterir → Faz › Blok ›
//   Katman › AltKatman › Adım gezinme (MIM-1 dizilişi). İkon: Proje=paket ·
//   Blok=sınıf · Faz/Katman/AltKatman=ad-alanı · Adım=alan. Ayrıştırılamayan belge → anahat yok.
//   Çatı ilanında Kitaplık/Raf satırının altında o klasörün Proje kökü görünür (KPS-CAT-A02).
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { programAl } from "./onbellek.ts";   // EKL-F9-A06: paylaşımlı AST önbelleği
import type { Dugum, Deger } from "../../cekirdek/src/sozdizim.ts";
import { wordFor, writtenForm, type Lang, type WordRole } from "../../cekirdek/src/vocabulary.ts";
import { fileLanguage } from "../../cekirdek/src/file-language.ts";
import { catiIlaniProjeleri, type CatiProjeBagi } from "../../cekirdek/src/kimlik.ts";   // KPS-CAT-A02: çatı bağı grafın tek kaynağından

export function anahatSaglayici(): vscode.DocumentSymbolProvider {
  return {
    provideDocumentSymbols(doc) {
      const program = programAl(doc);
      const bildirimler = program?.bildirimler;
      if (!program || !bildirimler) return undefined; // ayrıştırılamıyorsa anahat yok
      // KPS-CAT-A02 · MIM-1.1: çatı ilanı açıldığında çalışma alanının projeleri
      // ilan satırlarının altında görünür. Disk yalnız ÇalışmaAlanı taşıyan bir
      // dosya diskte açıkken okunur; öteki belgelerin anahattı hiç dokunulmaz.
      const catiProjeleri = doc.uri.scheme === "file" && bildirimler.some((b) => b.ad === "ÇalışmaAlanı")
        ? catiIlaniProjeleri(doc.uri.fsPath, program)
        : undefined;
      const lang = fileLanguage(program, "tr");
      return bildirimler.map((b) => sembol(b, lang, catiProjeleri));
    },
  };
}

/** Anahat adı dosyanın yazdığı gibi söyler: `Adım` ya da `Step`; emoji yazım dosyanın dilindeki adıyla okunur.
 *  The outline says a name as the file writes it; an emoji spelling is read in the language of the file. */
const nameInFile = (canonical: string, written: string | undefined, role: WordRole, lang: Lang): string =>
  written === undefined ? canonical : /^\p{L}/u.test(written) ? written : wordFor(canonical, role, lang);

function sembol(d: Dugum, lang: Lang, catiProjeleri?: ReadonlyMap<string, CatiProjeBagi[]>): vscode.DocumentSymbol {
  const kaps = kapsam(d);
  const tamAralik = new vscode.Range(kaps.bS, kaps.bC, kaps.sS, kaps.sC);
  const secim = new vscode.Range(d.satir - 1, d.sutun - 1, d.satir - 1, d.sutun - 1 + headLength(d).word);
  const sym = new vscode.DocumentSymbol(isim(d, lang), detay(d), tur(d), tamAralik, secim);
  // ağaç-yüzü turu: outline = agacUret ağaç-yapısı — gerçek çocuklar ÖNCE, `raflar: {}`
  // kısayol yaprakları SONRA (çocuklarıTopla ile aynı sıra; girinti anlamı bir).
  sym.children = [...d.cocuklar.map((c) => sembol(c, lang, catiProjeleri)), ...rafSembolleri(d), ...catiProjeSembolleri(d, secim, lang, catiProjeleri)];
  return sym;
}

// KPS-CAT-A02: çatı ilanının Kitaplık/Raf satırı bir proje klasörünü duyuruyorsa o
// klasördeki Proje kökü satırın çocuğu olarak gösterilir. Proje başka bir dosyada
// yaşadığı için sembolün aralığı ilan satırının kendisidir; seçim oraya iner.
function catiProjeSembolleri(
  d: Dugum, aralik: vscode.Range, lang: Lang, catiProjeleri?: ReadonlyMap<string, CatiProjeBagi[]>,
): vscode.DocumentSymbol[] {
  if (!catiProjeleri || (d.ad !== "Kitaplık" && d.ad !== "Raf")) return [];
  const kod = paramMetni(d, "kod");
  const baglar = kod ? catiProjeleri.get(kod) : undefined;
  if (!baglar) return [];
  return baglar.map((b) => new vscode.DocumentSymbol(
    `${wordFor("Proje", "type", lang)} · ${b.proje}`, b.projeAd ?? "", vscode.SymbolKind.Package, aralik, aralik));
}

// `raflar: { src: "…", sinama: "…" }` kısayolu agacUret'te çocuk satırlardır (agac.ts
// çocuklarıTopla) — outline aynı düğümleri Folder olarak gösterir ki iki yüz bir konuşsun.
function rafSembolleri(d: Dugum): vscode.DocumentSymbol[] {
  const raflar = d.parametreler.find((x) => x.ad === "raflar") ?? d.ozellikler.find((x) => x.ad === "raflar");
  if (!raflar || raflar.deger.tur !== "harita") return [];
  return (raflar.deger.ciftler ?? []).map((c) => {
    const s = (c.deger.satir ?? raflar.satir) - 1;
    const b = (c.deger.sutun ?? raflar.sutun) - 1;
    const aralik = new vscode.Range(s, Math.max(0, b), s, Math.max(0, b) + writtenForm(c.deger).length);
    const sym = new vscode.DocumentSymbol(c.ad + "/", c.deger.metin ?? "", vscode.SymbolKind.Package, aralik, aralik);
    return sym;
  });
}

// Düğümün kapsadığı aralık: adından son torununun aralık-sonuna kadar
// (parser henüz kapanış konumu tutmuyor → torunlardan türetilir; nesting doğru).
function kapsam(d: Dugum): { bS: number; bC: number; sS: number; sC: number } {
  const bS = d.satir - 1;
  const bC = d.sutun - 1;
  let sS = bS;
  let sC = bC + headLength(d).all;
  for (const c of d.cocuklar) {
    const k = kapsam(c);
    if (k.sS > sS || (k.sS === sS && k.sC > sC)) { sS = k.sS; sC = k.sC; }
  }
  return { bS, bC, sS, sC };
}

const KEYWORDS: Readonly<Record<string, string>> = { "çağır": "çağır", "tipTanım": "Tip", "kuralTanım": "Kural" };

/** Düğümün ilk sözcüğünün ve adıyla birlikte başının uzunluğu, dosyadaki yazımla.
 *  Length of the first word of a node, and of its whole head, as written in the file. */
function headLength(d: Dugum): { word: number; all: number } {
  const keyword = KEYWORDS[d.tur], name = writtenForm(d).length;
  if (!keyword) return { word: name, all: name };
  const word = (d.writtenKeyword ?? keyword).length;
  return { word, all: word + 1 + name };
}

function isim(d: Dugum, lang: Lang): string {
  const keyword = KEYWORDS[d.tur];
  if (keyword) return `${nameInFile(keyword, d.writtenKeyword, "keyword", lang)} ${writtenForm(d)}`;
  const kod = paramMetni(d, "kod");
  const gorunenTip = nameInFile(d.ad, d.written, "type", lang);
  return kod ? `${gorunenTip} · ${kod}` : gorunenTip;
}

function detay(d: Dugum): string {
  if (d.tur !== "widget") return "";
  return paramMetni(d, "ad") ?? "";
}

function tur(d: Dugum): vscode.SymbolKind {
  if (d.tur === "çağır") return vscode.SymbolKind.Module;
  if (d.tur === "tipTanım") return vscode.SymbolKind.Interface;
  if (d.tur === "kuralTanım") return vscode.SymbolKind.Function;
  switch (d.ad) {
    case "Proje":
    case "Uygulama":
    case "ÇalışmaAlanı":
      return vscode.SymbolKind.Package;
    case "Blok":
      return vscode.SymbolKind.Class;
    case "Faz":
    case "Katman":
    case "AltKatman":
      return vscode.SymbolKind.Namespace;
    case "Adım":
      return vscode.SymbolKind.Field;
    default:
      return vscode.SymbolKind.Object;
  }
}

function paramMetni(d: Dugum, ad: string): string | undefined {
  // A11/E1: gövde-özellikli alan (ne: gövdede) anahatta boş kalmasın — motorla aynı ikili arama.
  const p = d.parametreler.find((x) => x.ad === ad) ?? d.ozellikler.find((x) => x.ad === ad);
  if (!p) return undefined;
  return degerMetni(p.deger);
}

function degerMetni(v: Deger): string {
  if (v.tur === "liste") return (v.ogeler ?? []).map(degerMetni).join(", ");
  return v.metin ?? "";
}
