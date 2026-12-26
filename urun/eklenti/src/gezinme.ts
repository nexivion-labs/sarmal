// ═══════════════════════════════════════════════════════════════════════════
// gezinme.ts — 🎯 Kimlik-gezinme ailesi: F12 · ⇧F12 · F2 · Ctrl+T (EKL-F11-A02/A03 · YUZ-3.2)
//
//   Beş ekosistemin ortak kas hafızası Sarmal'a iner: F12 atıftan tanım
//   düğümüne zıplar, ⇧F12 bir kod'un tüm atıflarını listeler, F2 bir kod'u
//   TÜM dokunuşlarıyla yeniden adlandırır, Ctrl+T kod/ad'a atlar. Konumlar
//   kimlik indeksinden (cekirdek/kimlik.ts · EKL-F11-A01/A05 — MCP `gezin`
//   aracı ve CLI ile AYNI çekirdek, DIL-2); sorgu öncesi AKTİF belge
//   tazelenir ki kirli (kaydedilmemiş) tampondaki kod da bulunur olsun —
//   tek dosya taraması ~1.6ms, hissedilmez.
//
//   MIM-1.1/STR-3 varlık sınırı: kaynak dosyanın varlık kökü bulunur, sonuçlar
//   o varlık + köksüz dosyalarla sınırlanır (Nexivion'dayken Nexivion) —
//   çapraz-varlık atıf zaten denetçinin yasağında, gezinme de sınırı aşmaz.
//   Köksüz kaynaktan sınır çizilmez (yapışkan-panel felsefesiyle tutarlı).
//   F2 aynı süzgeçle yazar: başka varlığın dosyasına DOKUNMAZ.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { kimlikIndeksi, gezinmeSuzgeci, adAlanliTanimlar, butunAtiflar, MADDE_KUYRUGU, type DosyaSuzgeci } from "../../cekirdek/src/kimlik.ts";   // ORK-4: ad alanlı kod kardeş kökte çözülür (KPS-ADA-A01)
import { GEZINME_METINLERI, gezinmeRetCumlesi, surfaceLanguage } from "./yuzey-metinleri.ts";
import { canonicalOf, toLower, wordFor, type Lang } from "../../cekirdek/src/vocabulary.ts";
import { gezinmeRetSebebi } from "./gezinme-cekirdek.ts";   // VIT-K78-A09: sessiz ret biter

/** Kod sözcesi: tire/alt-çizgi İÇEREN tam sözce (EKL-F11-A01 · şüphedeDur).
 *  VS Code'un varsayılan sözcük deseni tirede böler — buradaki desen bölmez.
 *  ORK-4 ad alanı ayracı (`::`) da sözcenin İÇİNDEDİR (KPS-ADA-A01): ayraç
 *  dışarıda kalsaydı imleç `PRJ-A::KOD-X` üstündeyken yalnız yarısı seçilir ve
 *  F12 ad alanının kendisini arardı. Noktalı madde kuyruğu (`ORK-1.2`)
 *  çekirdeğin kimlik deseninden gelir; bağlantı dekoru ile ipucu da aynı
 *  kaynaktan okur (HST-YUZ-A05), üç yüz aynı sözceyi seçer. */
export const KOD_SOZCUK = new RegExp(
  String.raw`[0-9A-Za-zÇĞİÖŞÜçğıöşü_][0-9A-Za-zÇĞİÖŞÜçğıöşü_-]*(?:::[0-9A-Za-zÇĞİÖŞÜçğıöşü_][0-9A-Za-zÇĞİÖŞÜçğıöşü_-]*)?${MADDE_KUYRUGU}`);

/**
 * Kod Türkçe de İngilizce de olabilir; `INVOICE` Türkçe kuralla `ınvoıce` olur ve "invoice" araması onu bulamazdı.
 * An id may be Turkish or English. By the Turkish rule `INVOICE` becomes `ınvoıce`, and a search for "invoice" missed it.
 */
export function includesName(text: string, part: string): boolean {
  return (["tr", "en"] as const).some((lang) => toLower(text, lang).includes(toLower(part, lang)));
}

/** Sembol listesinde tipin adı okuyanın dilinde; liste bütün dosyaları birden gösterir. / Type name in the symbol list, in the reader's language. */
export function symbolTypeName(type: string, reader: Lang): string {
  if (reader === "tr") return type;
  if (type === "tipTanım") return wordFor("Tip", "keyword", reader);
  if (type === "kuralTanım") return wordFor("Kural", "keyword", reader);
  return wordFor(type, canonicalOf(type, "type") === undefined ? "keyword" : "type", reader);
}

export function gezinmeKaydi(
  context: vscode.ExtensionContext,
  varlikKoku: (yol: string) => string | undefined,
): void {
  // KPN-A01: karar mantığı SAF çekirdekte (kimlik.gezinmeSuzgeci — fikstürlü testli):
  // ürün kaynaklı gezinmede ders-dünyası (şablon/örnek) kopyaları sonuca girmez,
  // MIM-1.1 varlık sınırı korunur, ders dosyası kendi evreninde serbest gezinir.
  const suzgec = (kaynak: vscode.TextDocument): DosyaSuzgeci =>
    gezinmeSuzgeci(kaynak.uri.scheme === "file" ? kaynak.uri.fsPath : undefined, varlikKoku);

  const kodAl = (doc: vscode.TextDocument, poz: vscode.Position): string | undefined => {
    const aralik = doc.getWordRangeAtPosition(poz, KOD_SOZCUK);
    return aralik ? doc.getText(aralik) : undefined;
  };

  // Kirli tampon tazeliği: sorgudan hemen önce aktif belge indekse yazılır —
  // kapsam-dışı (ornek/arsiv…) belge DAHİL: açık dosyanın KENDİ içinde gezinme
  // her zaman çalışmalı (vscode-test dersi: ornek/ altındaki dosyada F12 ölüydü).
  // Kirlilik sınırlı: kapsam-dışı belge KAPANINCA indeksten düşer (eklenti.ts).
  const tazele = (doc: vscode.TextDocument): void => {
    if (doc.uri.scheme !== "file") return;
    if (doc.isDirty || !kimlikIndeksi.dosyaVar(doc.uri.fsPath))
      kimlikIndeksi.dosyaGuncelle(doc.uri.fsPath, doc.getText());
  };

  // 🚧 SESSİZ RET BİTER (VIT-K78-A09 · HTR-GEZINME-SESSIZ-RET). Gezinme
  // durduğunda sebebi TEK SATIRLIK bir bildirimle söylenir. Kural DEĞİŞMEZ:
  // burada yalnız zaten verilmiş kararın sebebi okunur ve cümleye çevrilir.
  // Sebep ölçülemiyorsa yüzey susar — uydurma sebep basmak, sessizlikten daha
  // kötüdür (YUZ-3.1: yanlış sebep de bir gizlemedir).
  const retBildir = (doc: vscode.TextDocument, kod: string, gorunenSayi: number): void => {
    // BAŞARILI GEZİNMEDE HİÇBİR ÖLÇÜM YAPILMAZ. Ret ölçümü indekse iki süzgeçsiz
    // sorgu daha sorar; bunu her F12'de ödemek, yalnız reddin sebebini söylemek
    // için sıcak yolu yavaşlatmak olurdu.
    if (gorunenSayi > 0) return;
    const kaynakYolu = doc.uri.scheme === "file" ? doc.uri.fsPath : undefined;
    const sebep = gezinmeRetSebebi({
      kaynakYolu,
      gorunenSayi,
      tumTanimlar: kimlikIndeksi.tanimlar(kod).map((t) => t.dosya),
      atifVar: kimlikIndeksi.atiflar(kod).length > 0,
      varlikKoku,
    });
    if (sebep) void vscode.window.showInformationMessage(gezinmeRetCumlesi(sebep, kod));
  };

  const yer = (dosya: string, satir: number, sutun: number, uzunluk: number): vscode.Location =>
    new vscode.Location(
      vscode.Uri.file(dosya),
      new vscode.Range(satir - 1, sutun - 1, satir - 1, sutun - 1 + uzunluk));

  context.subscriptions.push(
    // F12 · Tanıma Git — yinelenen tanım varsa hepsi listelenir (dürüst ayna).
    vscode.languages.registerDefinitionProvider("sarmal", {
      provideDefinition(doc, poz) {
        const kod = kodAl(doc, poz);
        if (!kod) return undefined;
        tazele(doc);
        const yerel = kimlikIndeksi.tanimlar(kod, suzgec(doc));
        // ORK-4 (KPS-ADA-A01): ad alanlı kodun tanımı yüklü evrende değil, çatının
        // duyurduğu kardeş kökte yaşar; yerel indeks sustuğunda oraya bakılır.
        const kaynak = doc.uri.scheme === "file" ? doc.uri.fsPath : undefined;
        const tanimlar = yerel.length || !kaynak ? yerel : adAlanliTanimlar(kod, kaynak);
        // Ölçü BÜTÜN yolların sonundadır: ad alanlı kardeş kök de sustuysa
        // gezinme gerçekten reddedilmiştir ve sebebi söylenir.
        retBildir(doc, kod, tanimlar.length);
        return tanimlar.map((t) => yer(t.dosya, t.satir, t.sutun, t.kod.length));
      },
    }),
    // ⇧F12 · Tüm Referanslar — atıflar + (istenirse) tanımın kendisi.
    vscode.languages.registerReferenceProvider("sarmal", {
      provideReferences(doc, poz, baglam) {
        const kod = kodAl(doc, poz);
        if (!kod) return undefined;
        tazele(doc);
        const s = suzgec(doc);
        // KPS-SIR-A02 · YUZ-3.2: bütün atıflar MCP `gezin` ile aynı çekirdekten gelir;
        // çıplak koda başka projeden `PRJ::KOD` diye verilen atıf da listededir ve
        // vurgu her atfın kendi yazımının uzunluğunu taşır.
        const yerler = butunAtiflar(kimlikIndeksi, kod, s)
          .map((a) => yer(a.dosya, a.satir, a.sutun, a.kod.length));
        if (baglam.includeDeclaration) {
          // ORK-4: ad alanlı kodun tanımı kardeş köktedir; yerel indeks susunca
          // ⇧F12 de tanıma gitme ile AYNI çekirdekten okur (YUZ-1.2).
          const yerelTanimlar = kimlikIndeksi.tanimlar(kod, s);
          const kaynak = doc.uri.scheme === "file" ? doc.uri.fsPath : undefined;
          const tanimlar = yerelTanimlar.length || !kaynak
            ? yerelTanimlar : adAlanliTanimlar(kod, kaynak);
          yerler.push(...tanimlar.map((t) => yer(t.dosya, t.satir, t.sutun, t.kod.length)));
        }
        return yerler;
      },
    }),
    // F2 · Yeniden Adlandır (A03) — tanım + TÜM atıflar tek WorkspaceEdit'te
    // (DIL-1.2 göçünde 47 dosya elle taranmıştı; o acı buraya iner). Geri-al
    // VS Code güvencesinde; dosya-adı taşıma İLK SÜRÜMDE KAPSAM DIŞI (bilgi verilir).
    vscode.languages.registerRenameProvider("sarmal", {
      prepareRename(doc, poz) {
        const aralik = doc.getWordRangeAtPosition(poz, KOD_SOZCUK);
        if (!aralik) throw new Error(GEZINME_METINLERI.yenidenAdlandirilacakKodYok);
        const kod = doc.getText(aralik);
        tazele(doc);
        if (!kimlikIndeksi.tanimlar(kod).length && !kimlikIndeksi.atiflar(kod).length)
          throw new Error(GEZINME_METINLERI.indeksteYok(kod));
        return { range: aralik, placeholder: kod };
      },
      provideRenameEdits(doc, poz, yeniAd) {
        const kod = kodAl(doc, poz);
        if (!kod) return undefined;
        yeniAd = yeniAd.trim();
        if (!/^[0-9A-Za-zÇĞİÖŞÜçğıöşü_][0-9A-Za-zÇĞİÖŞÜçğıöşü_-]*$/.test(yeniAd))
          throw new Error(GEZINME_METINLERI.gecersizKod(yeniAd));
        if (yeniAd === kod) return undefined;
        tazele(doc);
        const s = suzgec(doc);
        const duzenle = new vscode.WorkspaceEdit();
        const konumlar = [...kimlikIndeksi.tanimlar(kod, s), ...kimlikIndeksi.atiflar(kod, s)];
        for (const k of konumlar) {
          duzenle.replace(vscode.Uri.file(k.dosya),
            new vscode.Range(k.satir - 1, k.sutun - 1, k.satir - 1, k.sutun - 1 + kod.length), yeniAd);
        }
        // Dosya adı koddan türemişse (kod→ad indirme izi) elle taşınmalı — dürüst bilgi.
        const adGovdesi = kod.replace(/-/g, "_");
        const dosyaEsli = kimlikIndeksi.tanimlar(kod, s)
          .filter((t) => includesName(t.dosya, adGovdesi));
        if (dosyaEsli.length) {
          void vscode.window.showInformationMessage(GEZINME_METINLERI.dosyaAdlari(kod, dosyaEsli.length));
        }
        return duzenle;
      },
    }),
    // Ctrl+T · Çalışma-alanı sembolleri (A03) — tüm kod tanımları + ad: değerleri.
    vscode.languages.registerWorkspaceSymbolProvider({
      provideWorkspaceSymbols(sorgu) {
        return kimlikIndeksi.tumTanimlar()
          .filter((t) => !sorgu
            || includesName(t.kod, sorgu)
            || includesName(t.ad ?? "", sorgu))
          .map((t) => {
            const gorunenTip = symbolTypeName(t.tip, surfaceLanguage());
            return new vscode.SymbolInformation(
              t.kod,
              t.tip === "tipTanım" ? vscode.SymbolKind.Class
                : t.tip === "kuralTanım" ? vscode.SymbolKind.Interface
                : vscode.SymbolKind.Field,
              t.ad ? `${gorunenTip} · ${t.ad}` : gorunenTip,
              yer(t.dosya, t.satir, t.sutun, t.kod.length));
          });
      },
    }),
  );
}
