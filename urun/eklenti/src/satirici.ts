// ═══════════════════════════════════════════════════════════════════════════
// satirici.ts — 🩺 Satır-İçi Tanılar (errorlens'in Sarmal'lısı · native)
//
//   Founder 2026-07-09: "o eklentilerin özelliklerini Sarmal'a koyalım — kendi
//   kendine yetsin." errorlens = motor tanılarını satır SONUNA yazar; biz de
//   kendi DiagnosticCollection'ımızı (source: "Sarmal") okuyup satır-içi
//   `after` decoration olarak düzeye göre renkli basıyoruz — üçüncü-partiye
//   gerek kalmadan aynı "canlı panel" hissi.
//     🔴 hata · 🟠 uyarı · 🔵 bilgi (kanon rozet renkleri).
//   Kapatma: sarmal.inlineDiagnostics = false.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { nabizAbone } from "./nabiz.ts";   // VIT-K78-A01: hata lensi TEK kalpten nabız atar
// PNL-A22: tanılar editörün tanı kaynağından okunur; Sorunlar paneli kapalıyken de satır içi tanı yazılır.
import { sorunTanilari, sorunTanilariDegisince } from "./sorun-tanilari.ts";
// PNL-A33: satır sonu metni en çok altmış harf gösterir; sınırı ve kısaltmayı saf çekirdek taşır.
import { kisalt } from "./sinyaller-cekirdek.ts";
import { rowAfterEdit, type TextChange } from "./dallar-cekirdek.ts";
import { readSwitch, settingChanged } from "./settings.ts";

// Kanon rozet renkleri (settings.json workbench.colorCustomizations ile aynı).
//
// 🪦 BİLGİ DALININ SAHİPLİĞİ (GOC-YUZEY düzeltme halkası, 2026-07-28). Üç sunum
// yüzeyi ayrımından sonra bilgi düzeyli kayıtlar Problems koleksiyonunu terk
// etti ve Bildirimler görünüşüne taşındı. Satır-içi lens yalnız Problems'i okur
// (`vscode.languages.getDiagnostics` + Sarmal kaynak süzgeci), dolayısıyla
// `düzey` işlevi bugün "bilgi" değerini bir daha döndürmez ve bu üç satır ölü
// koddur. YİNE DE BİLEREK BIRAKILDI, iki gerekçeyle. Birincisi, `düzey` işlevi
// `DiagnosticSeverity` numaralandırmasının DÖRT değerini birden karşılayan tam
// bir işlevdir; bilgi dalını silmek Information ve Hint değerlerini "uyari"
// diye yalan söylemeye ya da işlevi kısmî bırakmaya zorlardı, ikisi de bu
// düzeltmenin kazandırdığından fazlasını götürür. İkincisi, bu dal bir güvenlik
// ağıdır: terfi turu bir tanının kademesini yükselttiğinde ya da başka bir
// sağlayıcı Sarmal koleksiyonuna bilgi düzeyli kayıt bastığında lens renksiz
// kalmaz. Dal ateşlenmediği sürece hiçbir maliyeti yoktur.
const RENK = {
  hata:  "#EF4444",
  uyari: "#FF8C42",
  bilgi: "#4D9FFF",
};
const ARKA = {   // satır fonu — çok hafif (metni ezmez, satırı işaretler)
  hata:  "rgba(239,68,68,0.07)",
  uyari: "rgba(255,140,66,0.07)",
  bilgi: "rgba(59,130,246,0.06)",
};

/** Tanı bizim mi? MIM-1.1'ten beri kaynak "Sarmal · <varlık>" etiketli — düz "Sarmal"
 *  karşılaştırması varlık-içi TÜM satır-içi mesajları susturuyordu (Founder canlı
 *  testte yakaladı 2026-07-11: "sadece uyarı yazıyor, sorunun ne olduğunu bildirmiyor"). */
export function sarmalKaynakli(source: string | undefined): boolean {
  return source === "Sarmal" || (source?.startsWith("Sarmal · ") ?? false);
}

function düzey(sev: vscode.DiagnosticSeverity): keyof typeof RENK {
  return sev === vscode.DiagnosticSeverity.Error ? "hata"
    : sev === vscode.DiagnosticSeverity.Warning ? "uyari" : "bilgi";
}

// Tek taban tür; renk/fon/metin her satırda renderOptions ile verilir.
// İpucu yalnız satır sonundaki metnindir; `isWholeLine` onu satırın her yerine yayar ve tanının kendi balonunu tekrar ederdi.
// The hint belongs to the text at the end of the row; `isWholeLine` would spread it over the row and repeat the diagnostic's own hover.
const tur = vscode.window.createTextEditorDecorationType({
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
});
// YUZ-3 ① (VIT-K78-A01): hata lensi NABIZ atar — iki tür dönüşümlü (parlak↔sönük).
// Yalnız HATA düzeyi atar; uyarı/bilgi statik kalır (dikkat hiyerarşisi).
const turHataParlak = vscode.window.createTextEditorDecorationType({
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
});
const turHataSonuk = vscode.window.createTextEditorDecorationType({
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
});
let hataParlakDekor: vscode.DecorationOptions[] = [];
let hataSonukDekor: vscode.DecorationOptions[] = [];
let hataAtis = true;

function hataBoya(editor: vscode.TextEditor | undefined): void {
  if (!editor || editor.document.languageId !== "sarmal") return;
  editor.setDecorations(hataAtis ? turHataParlak : turHataSonuk, hataAtis ? hataParlakDekor : hataSonukDekor);
  editor.setDecorations(hataAtis ? turHataSonuk : turHataParlak, []);
}

/** Satır-içi tanı metnini sadeleştir: çok-satır → tek satır (↳ ile). */
function tekSatır(mesaj: string): string {
  return mesaj.replace(/\s*\n\s*/g, "  ").replace(/\s+/g, " ").trim();
}

/** Satır sonunda iletisi yazılan satırlar: her satırın en ağır Sarmal tanısı; ayar kapalıysa boştur.
 *  The rows that show a message at their end, each with its most severe Sarmal diagnostic; empty when switched off. */
export function inlineMessages(uri: vscode.Uri): Map<number, vscode.Diagnostic> {
  const worst = new Map<number, vscode.Diagnostic>();
  if (!readSwitch("inlineDiagnostics", true)) return worst;
  for (const t of sorunTanilari(uri)) {
    if (!sarmalKaynakli(t.source)) continue;
    const s = t.range.start.line;
    const v = worst.get(s);
    if (!v || t.severity < v.severity) worst.set(s, t);   // Error(0) < Warning(1) < Info(2)
  }
  return worst;
}

/** Yeni denetim gelene kadar satır sonu imleri düzenlenen yazıyla kayar; yoksa sonraki nabız onları eski satırlarına basardı.
 *  Until the next audit the marks at line ends move with the edited text; otherwise the next pulse would put them back. */
export function moveMarks(marks: readonly vscode.DecorationOptions[], doc: vscode.TextDocument, changes: readonly TextChange[]): vscode.DecorationOptions[] {
  return marks.flatMap((mark) => {
    const row = rowAfterEdit(mark.range.end, changes);
    if (row === undefined || row >= doc.lineCount) return [];
    const { end } = doc.lineAt(row).range;
    return [{ ...mark, range: new vscode.Range(end, end) }];
  });
}

/** Düz metin ipucu. `appendText` boşlukları bölünmez yazar ve satır sözcüğün ortasından kırılır. / A plain hint; `appendText` writes spaces that cannot break, so a row would break inside a word. */
function plainHint(text: string): vscode.MarkdownString {
  const hint = new vscode.MarkdownString().appendText(text);
  hint.value = hint.value.replaceAll("&nbsp;", " ");
  return hint;
}

/** Etkin editöre satır-içi tanıları çizer (source: "Sarmal" olanlar). */
export function satiriciCiz(editor: vscode.TextEditor | undefined): void {
  if (!editor || editor.document.languageId !== "sarmal") return;
  // Satır başına EN AĞIR tanı gösterilir (errorlens deseni — satır sonu tek mesaj).
  const dekor: vscode.DecorationOptions[] = [];
  hataParlakDekor = []; hataSonukDekor = [];
  for (const [satır, t] of inlineMessages(editor.document.uri)) {
    if (satır >= editor.document.lineCount) continue;   // dosya kısaldı, tanı henüz eski / the file became shorter meanwhile
    const d = düzey(t.severity);
    const satırUzunluk = editor.document.lineAt(satır).text.length;
    const tam = tekSatır(t.message);
    const kisa = kisalt(tam);
    const kendiBalonu = t.range.end.line > satır || t.range.end.character >= satırUzunluk;   // sözcüğün balonu satır sonunu zaten kapsar / the word's own hover already covers the row end
    const secenek = (renk: string): vscode.DecorationOptions => ({
      range: new vscode.Range(satır, satırUzunluk, satır, satırUzunluk),
      // PNL-A33: kısaltılan metnin tamamı üzerine gelince okunur. Kısalmayan metne ipucu eklenmez, çünkü
      // tamamı zaten görünür ve aynı cümle iki kez okunmaz.
      ...(kisa !== tam && !kendiBalonu ? { hoverMessage: plainHint(tam) } : {}),
      renderOptions: {
        after: {
          contentText: "   " + kisa,
          color: renk,
          fontStyle: "italic",
        },
      },
    });
    if (d === "hata") {   // YUZ-3 ①: hata nabız çiftine gider (parlak ↔ %55 görünür); 8C = %55, metin sönükken de okunur / 8C is 55 percent, so the dim text stays readable
      hataParlakDekor.push(secenek(RENK.hata));
      hataSonukDekor.push(secenek(RENK.hata + "8C"));
    } else {
      dekor.push(secenek(RENK[d]));
    }
  }
  // Fon: ayrı geçiş ister, çünkü tür tektir ve fon after ile birleşmez;
  // basitlik + performans için yalnız satır-içi metin (errorlens'in çekirdeği). Fon
  // istenirse düzey-başına ayrı tür eklenebilir; şimdilik metin yeterli.
  void ARKA;
  editor.setDecorations(tur, dekor);
  hataBoya(editor);
}

/** Etkinleştirme: tanı/editör/belge değişimlerine bağlanır. */
export function satiriciKaydi(context: vscode.ExtensionContext): void {
  satiriciCiz(vscode.window.activeTextEditor);
  // YUZ-3 ①: hata lensi tek kalpten atar (nabiz.ts — takdir/yildiz ile AYNI zamanlayıcı).
  const nabiz = nabizAbone((a) => { hataAtis = a; hataBoya(vscode.window.activeTextEditor); });
  context.subscriptions.push(
    // Tanılar değişince (motor yeniden denetleyince) satır-içini tazele.
    sorunTanilariDegisince(() => satiriciCiz(vscode.window.activeTextEditor)),
    vscode.window.onDidChangeActiveTextEditor(satiriciCiz),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document !== vscode.window.activeTextEditor?.document) return;
      hataParlakDekor = moveMarks(hataParlakDekor, e.document, e.contentChanges);
      hataSonukDekor = moveMarks(hataSonukDekor, e.document, e.contentChanges);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (settingChanged(e, "inlineDiagnostics")) satiriciCiz(vscode.window.activeTextEditor);
    }),
    nabiz,
    { dispose: () => { tur.dispose(); turHataParlak.dispose(); turHataSonuk.dispose(); } },
  );
}
