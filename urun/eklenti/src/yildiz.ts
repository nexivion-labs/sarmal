// ═══════════════════════════════════════════════════════════════════════════
// yildiz.ts — 🌟 KUZEY YILDIZI BEKÇİSİ (Founder 2026-07-06 14:21)
//
//   "Yıldızı görmek için üzerine gelmeye gerek kalmasın; BEN HEP BURDAYIM
//    desin; yanıp sönsün — tıpkı bir kalp atışı gibi."
//
//   Ampulden farkı: imleç BEKLEMEZ — eylem uygulanabilir HER satırda, satır
//   numarasının solunda (glyph kenarı) beyaz-ışıltılı yıldız yaşar ve kalp
//   ritmiyle atar (parlak↔sönük iki süs dönüşümlü). Tıklama daveti: satıra
//   gel + ⌘. — yıldız haberci, menü kapısı aynı.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { uzunNiyetiKatla, tabloHizala } from "./katla.ts";
import { rozetRenkleri } from "./ortak.ts";
import { nabizAbone, geciktir } from "./nabiz.ts";   // EKL-F9-A07/A08: tek kalp + tek geciktirici
import { YILDIZ_METINLERI } from "./yuzey-metinleri.ts";
// PNL-A22: tanılar editörün tanı kaynağından okunur; Sorunlar paneli kapalıyken de yıldız ve rozet çıkar.
import { sorunTanilari, sorunTanilariDegisince } from "./sorun-tanilari.ts";
import { inlineMessages, moveMarks } from "./satirici.ts";
import { nearScreen } from "./dallar.ts";
import { satirSonuSecenekleri, type SatirSonuNotu, type NabizEvresi } from "./simge-cizelgesi.ts";   // VIT-KIMLIK-A07: satır sonu notunun aile simgesi
import { canonicalOf } from "../../cekirdek/src/vocabulary.ts";
import { settingChanged } from "./settings.ts";

function susYap(baglam: vscode.ExtensionContext, dosya: string): vscode.TextEditorDecorationType {
  return vscode.window.createTextEditorDecorationType({
    gutterIconPath: vscode.Uri.joinPath(baglam.extensionUri, "ikonlar", dosya),
    gutterIconSize: "contain",
  });
}

/** Eylem-uygulanabilir satırları bulur; `textStars` yazıdan (katlama · tablo), `diagnosticStars` tanı düzeltmelerinden.
 *  Founder 2026-07-18 ("içerik zenginliği yok"): yıldız artık NEDENİNİ anlatır —
 *  üzerine gelen, önerinin ne olduğunu ve nasıl uygulanacağını okur. */
type Reasons = Map<number, string>;
function textStars(doc: vscode.TextDocument): Reasons {
  const nedenler: Reasons = new Map();
  const ekle = (satir: number, neden: string): void => { nedenler.set(satir, neden); };

  for (let i = 0; i < doc.lineCount; i++) {
    const metin = doc.lineAt(i).text;
    if (uzunNiyetiKatla(metin)) {
      ekle(i, YILDIZ_METINLERI.uzunNiyet);
      continue;
    }
    // tablo bloğu: ilk satırından işaretle (blok 2+ satır ve hizasızsa)
    if (/^\s*\|.*\|\s*$/.test(metin) && (i === 0 || !/^\s*\|.*\|\s*$/.test(doc.lineAt(i - 1).text))) {
      let son = i;
      while (son + 1 < doc.lineCount && /^\s*\|.*\|\s*$/.test(doc.lineAt(son + 1).text)) son++;
      if (son > i) {
        const blok = Array.from({ length: son - i + 1 }, (_, k) => doc.lineAt(i + k).text);
        if (tabloHizala(blok)) ekle(i, YILDIZ_METINLERI.tablo);
      }
    }
  }
  return nedenler;
}
function diagnosticStars(doc: vscode.TextDocument): Reasons {
  const reasons: Reasons = new Map();
  for (const { code, range: { start: { line } } } of sorunTanilari(doc.uri)) {
    const reason = code === "beceri-terfisi" ? YILDIZ_METINLERI.terfi : code === "bilinmeyen-tip" ? YILDIZ_METINLERI.bilinmeyenTip : undefined;
    if (reason && !reasons.has(line)) reasons.set(line, reason);
  }
  return reasons;
}

export function kuzeyYildiziKaydi(baglam: vscode.ExtensionContext): void {
  // 🌬️ NEFES ALAN YILDIZ (Founder 2026-07-18: "araba sinyali gibi yanıp sönmesin —
  // bir yıldız hafifçe yanar söner, tam yandığında göz kamaştırır"): iki-faz
  // aç/kapa yerine DÖRT fazlı nefes çevrimi (parlak → orta → sönük → orta) —
  // tek kalp korunur (nabiz.ts, yeni zamanlayıcı yok), her atışta bir faz ilerler;
  // yumuşak iniş-çıkış üçgen dalgası göze kırpma değil soluma olarak görünür.
  const parlak = susYap(baglam, "kuzey-parlak.svg");
  const orta = susYap(baglam, "kuzey-orta.svg");
  const sonuk = susYap(baglam, "kuzey-sonuk.svg");
  const NEFES: vscode.TextEditorDecorationType[] = [parlak, orta, sonuk, orta];

  // 💓 Uyarı rozetleri de atar (Founder 2026-07-06 14:45: "diğer uyarı satırları
  // da yanıp sönsün"). Renkler GERÇEKTEN kanondan okunur (KRR-MUT Sütun D —
  // eski elle-kopya "kanondan" diyen yorumla yaşıyordu; artık rozetRenkleri()).
  const R = rozetRenkleri();
  // VIT-KIMLIK-A07 (Founder sade hâli, 2026-09-13): rozetin işareti emojiden
  // ailenin terfi ve uyarı simgesine geçti; kelime yerinde kalır. Parlak evre
  // simge ile kelimedir, sönük evre aynı simgenin mat hâlidir ve nabız aynen
  // korunur. Rozet satır sonundaki BOŞ aralığa oturur; ipucu ayrı ve süssüz bir
  // dekorla bütün satırda kalır.
  const rozet = (not: SatirSonuNotu, evre: NabizEvresi, etiket?: { metin: string; renk: string }): vscode.TextEditorDecorationType =>
    vscode.window.createTextEditorDecorationType(satirSonuSecenekleri(vscode, baglam.extensionUri, not, evre, etiket));
  const terfiParlak = rozet("terfiBekliyor", "parlak", { metin: YILDIZ_METINLERI.terfiBekliyor, renk: R.terfi });
  const terfiSonuk  = rozet("terfiBekliyor", "sonuk");
  const uyariParlak = rozet("uyari", "parlak", { metin: YILDIZ_METINLERI.uyari, renk: R.uyari });
  const uyariSonuk  = rozet("uyari", "sonuk");
  // Satırın sonunda iletinin kendisi yazıyorsa kelime çizilmez; iki dekor aynı yerde sırasız dizilir ve "uyarı" cümlenin
  // sonuna yapışırdı. Simge iletinin önünde kalır.
  // No word where the message itself stands at the end of the line: two decorations at one place have no fixed order, and
  // "warning" stuck to the end of the sentence. The icon stays in front of the message.
  const promotionBright = rozet("terfiBekliyor", "parlak"), warningBright = rozet("uyari", "parlak");
  const rozetIpucu  = vscode.window.createTextEditorDecorationType({});

  // Açıklamalar nabız atmayan ayrı dekorlarda durur; her atışta yalnız ekrandaki satırların yeri gönderilir.
  // The explanations live in decorations that do not pulse; a beat sends only the places on screen.
  const starHints = vscode.window.createTextEditorDecorationType({});
  type Marks = vscode.DecorationOptions[];
  const none = (): { stars: Marks; promotions: Marks; quietPromotions: Marks; warnings: Marks; quietWarnings: Marks } =>
    ({ stars: [], promotions: [], quietPromotions: [], warnings: [], quietWarnings: [] });
  let araliklar: Marks = [];   // yazıdan gelen yıldızlar / the stars that come from the text
  let marks = none();          // tanılardan gelen imler / the marks that come from diagnostics
  let audited = true;          // tanılar son hesaptan sonra değişti mi / new diagnostics since the last round here
  let faz = 0;         // nefes çevrimi imleci (NEFES dizisinde döner)
  let atis = true;      // rozetlerin iki-faz ritmi (metin süsleri — eski davranış)

  /** Satır başına tek yıldız; yazıdan gelen neden öne geçer. / One star per row; the reason from the text comes first. */
  const allStars = (): Marks => {
    const rows = new Set(araliklar.map((s) => s.range.end.line));
    return [...araliklar, ...marks.stars.filter((s) => !rows.has(s.range.end.line))].sort((a, b) => a.range.end.line - b.range.end.line);
  };
  let scrolling: ReturnType<typeof setTimeout> | undefined;

  const boya = (): void => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== "sarmal") return;
    const draw = (on: vscode.TextEditorDecorationType, off: readonly vscode.TextEditorDecorationType[], list: Marks): void => {
      for (const type of off) editor.setDecorations(type, []);
      editor.setDecorations(on, nearScreen(editor, list));
    };
    // yıldız: aktif nefes fazı çizilir, kalan fazlar temizlenir (tek yıldız, yumuşak geçiş)
    const phase = NEFES[faz]!;
    draw(phase, [parlak, orta, sonuk].filter((type) => type !== phase), allStars().map(({ range }) => ({ range })));
    const pulse = (bright: vscode.TextEditorDecorationType, quiet: vscode.TextEditorDecorationType, dim: vscode.TextEditorDecorationType, list: Marks, quietList: Marks): void => {
      draw(bright, [], atis ? list : []);
      draw(quiet, [], atis ? quietList : []);
      draw(dim, [], atis ? [] : [...list, ...quietList]);
    };
    pulse(terfiParlak, promotionBright, terfiSonuk, marks.promotions, marks.quietPromotions);
    pulse(uyariParlak, warningBright, uyariSonuk, marks.warnings, marks.quietWarnings);
  };

  const hesapla = (): void => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== "sarmal") { araliklar = []; marks = none(); return; }
    const doc = editor.document;
    const at = (row: number): vscode.DecorationOptions => { const { end } = doc.lineAt(row).range; return { range: new vscode.Range(end, end) }; };
    const star = ([row, reason]: [number, string]): vscode.DecorationOptions => ({ ...at(row), hoverMessage: new vscode.MarkdownString(YILDIZ_METINLERI.ipucu(reason)) });
    araliklar = [...textStars(doc)].map(star);
    if (audited) {
      audited = false;
      marks = none();
      const inline = inlineMessages(doc.uri);
      const hints: Marks = [];
      const gorulen = new Set<number>();
      marks.stars = [...diagnosticStars(doc)].filter(([row]) => row < doc.lineCount).map(star);
      for (const tani of sorunTanilari(doc.uri)) {
        const satir = tani.range.start.line;
        const promotion = canonicalOf(String(tani.code), "diagnostic") === "beceri-terfisi";
        if (satir >= doc.lineCount || gorulen.has(satir) || !(promotion || tani.severity === vscode.DiagnosticSeverity.Warning)) continue;
        gorulen.add(satir);
        const message = inline.get(satir);
        // Rozetin ipucu satırın kalanındadır: tanının sözcüğü kendi balonunu açar, satır sonundaki ileti de kendini okutur; aynı cümle iki kez çıkmaz.
        // The hint of the mark covers the rest of the row. The word of the diagnostic has its own hover and a message at the
        // end of the row speaks for itself, so no sentence is shown twice.
        if (!message) {
          const row = doc.lineAt(satir).range, hoverMessage = new vscode.MarkdownString(tani.message);
          for (const [from, to] of [[0, tani.range.start.character - 1], [tani.range.end.character + 1, row.end.character]] as const)
            if (from <= to) hints.push({ range: new vscode.Range(satir, from, satir, to), hoverMessage });
        }
        if (message?.severity === vscode.DiagnosticSeverity.Error) continue;   // hata iletisinin önünde uyarı imi durmaz / no warning mark before an error
        if (promotion) (message ? marks.quietPromotions : marks.promotions).push(at(satir));
        else (message ? marks.quietWarnings : marks.warnings).push(at(satir));
      }
      editor.setDecorations(rozetIpucu, hints);
    }
    editor.setDecorations(starHints, allStars().map(({ range: { end }, hoverMessage }) => ({ range: new vscode.Range(end.line, 0, end.line, 0), hoverMessage })));
    boya();
  };

  // 💓 kalp atışı — "ben hep burdayım" (tek nabız: nabiz.ts · EKL-F9-A08);
  // yıldız her atışta bir nefes fazı ilerler (araba-sinyali kırpması yok).
  const kalp = nabizAbone((a) => { atis = a; faz = (faz + 1) % NEFES.length; boya(); });

  const bekletici = geciktir(hesapla);   // 350ms — tuş vuruşu başına tek hesap (EKL-F9-A07)

  baglam.subscriptions.push(
    kalp, bekletici,
    // Çizgi ve kapsüllerden sonra; bkz. first-paint.ts. Eski dosyanın satırları yeni dosyada nabız atmasın.
    // After the lines and capsules; the rows of the old file must not pulse in the new one meanwhile.
    vscode.window.onDidChangeActiveTextEditor(() => { araliklar = []; marks = none(); audited = true; setTimeout(hesapla, 100); }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document !== vscode.window.activeTextEditor?.document) return;
      // Tanılar yeni denetime kadar eski satırları söyler; imler o zamana kadar yazıyla kayar.
      // Until the next audit the diagnostics name old rows; the marks move with the text meanwhile.
      const moved = (list: Marks): Marks => moveMarks(list, e.document, e.contentChanges);
      araliklar = moved(araliklar);
      marks = { stars: moved(marks.stars), promotions: moved(marks.promotions), quietPromotions: moved(marks.quietPromotions), warnings: moved(marks.warnings), quietWarnings: moved(marks.quietWarnings) };
      bekletici.cagir();
    }),
    vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
      if (e.textEditor !== vscode.window.activeTextEditor) return;
      clearTimeout(scrolling);
      scrolling = setTimeout(boya, 60);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => { if (settingChanged(e, "inlineDiagnostics")) { audited = true; hesapla(); } }),
    sorunTanilariDegisince(() => { audited = true; bekletici.cagir(); }),
    { dispose: () => clearTimeout(scrolling) },
    parlak, orta, sonuk, terfiParlak, terfiSonuk, uyariParlak, uyariSonuk, rozetIpucu,
    promotionBright, warningBright, starHints,
  );
  hesapla();
}
