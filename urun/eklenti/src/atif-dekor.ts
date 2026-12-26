// ═══════════════════════════════════════════════════════════════════════════
// atif-dekor.ts — 🔗 Çözülen Atıf Görünümü (NTK-A01 · Founder 2026-07-17)
//
//   Founder isteği: "Tıklanıp açılabilen her şey görsel bir uyaran taşısın ki
//   okunması gereken bir şey olduğu anlaşılsın." Bir .sar belgesindeki KOD
//   atıfları (DIL-1.1 · kanıt-ekseni turu · BLK-EMJ), kimlik indeksinde TANIMI VARSA link
//   renginde ve altı çizili boyanır — kullanıcı, F12/⌘+tık ile gidilebilen
//   yeri koddan değil renkten tanır. Kapsam bütün belge gövdesidir: parametre
//   değerleri, yorum satırları ve belge blokları (-->| |<--) dahildir.
//   Tanımsız sözce boyanmaz (kırık atıf link değildir — baglanti.ts ilkesi).
//   Görünen her editör boyanır, yalnız etkin olan değil. / Every visible editor is painted, not only the active one.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { kimlikIndeksi, INDEKS_DISI, adAlanliTanimlar } from "../../cekirdek/src/kimlik.ts";   // ORK-4: ad alanı kardeş kökte çözülür (KPS-ADA-A01)
import { atifAraliklariTopla } from "./atif-cekirdek.ts";   // SAF karar mantığı — fikstürlü testte (NTK-A01)
import { afterColors, pinnedLinesStale } from "./first-paint.ts";
import { sarmalEditors } from "./visible-editors.ts";

/** Link görünümü — tema link rengi + altı çizgi (kullanıcının tanıdığı evrensel işaret). */
const tur = vscode.window.createTextEditorDecorationType({
  color: new vscode.ThemeColor("textLink.foreground"),
  textDecoration: "underline",
});

// Hangi belgenin hangi sürümü indekste: aynı metin iki kez taranmaz. / Which version of a document the index holds.
const indexed = new WeakMap<vscode.TextDocument, number>();

/** Editördeki çözülen atıfları boyar — karar mantığı saf çekirdekte (atif-cekirdek.ts). */
export function atifDekorBoya(editor: vscode.TextEditor | undefined): void {
  if (!editor || editor.document.languageId !== "sarmal") return;
  const doc = editor.document;

  // Kirli tampon tazeliği (gezinme.ts deseni): boyamadan önce aktif belge indekse yazılır.
  if (doc.uri.scheme === "file" && indexed.get(doc) !== doc.version) {
    kimlikIndeksi.dosyaGuncelle(doc.uri.fsPath, doc.getText());
    indexed.set(doc, doc.version);
  }

  // Tanım evreni TEK geçişte kurulur — sözce başına indeks taraması yapılmaz (maliyet kalkanı).
  // KPN-A01: açık ders-dünyası (şablon/örnek) dosyasının tanımları ürün belgesinin link
  // evrenine karışmaz; belgenin KENDİ tanımları her zaman evrende (belge-içi linkler yaşar).
  const tanimlar = kimlikIndeksi.tumTanimlar(
    (d) => d === doc.uri.fsPath || !INDEKS_DISI.test(d));
  const kodlar = new Set(tanimlar.map((t) => t.kod));
  const buradakiTanimlar = new Set(
    tanimlar.filter((t) => t.dosya === doc.uri.fsPath).map((t) => `${t.kod}@${t.satir - 1}`));

  const satirlar: string[] = [];
  for (let s = 0; s < doc.lineCount; s++) satirlar.push(doc.lineAt(s).text);
  // ORK-4 (KPS-ADA-A01): ad alanlı sözcenin tanımı bu çalışma alanının indeksinde
  // değil kardeş kökte yaşar; dekor onu tanıma gitme yüzeyiyle AYNI çekirdekten sorar.
  const adAlanliCozulur = (kod: string): boolean =>
    adAlanliTanimlar(kod, doc.uri.fsPath).length > 0;
  editor.setDecorations(tur, atifAraliklariTopla(satirlar, kodlar, buradakiTanimlar, adAlanliCozulur)
    .map((a) => new vscode.Range(a.satir, a.baslangic, a.satir, a.bitis)));
}

/** İndeksin kendi olayı yoktur; tarama ile dosya izleyicisi onu sessizce doldurur. Bu dinleyici, bir dosyanın kaydı
 *  yenilenince ya da silinince haber verir.
 *  The index has no event of its own; the scan and the file watcher fill it silently. This tells when the record of a
 *  file was renewed or removed. */
function onIndexChange(run: (file: string) => void): vscode.Disposable {
  const { dosyaGuncelle, dosyaSil } = kimlikIndeksi;
  kimlikIndeksi.dosyaGuncelle = (file, text): void => { dosyaGuncelle.call(kimlikIndeksi, file, text); run(file); };
  kimlikIndeksi.dosyaSil = (file): void => { dosyaSil.call(kimlikIndeksi, file); run(file); };
  return { dispose: () => Object.assign(kimlikIndeksi, { dosyaGuncelle, dosyaSil }) };
}

const REPAINT_MS = 200;

/** Etkinleştirme: editör, belge ve indeks değişimlerine bağlanır. Açılışta açık olan dosyanın atıfları, öteki dosyaların
 *  tanımları indekse girince boyanır; eskiden ilk düzenlemeye kadar düz yazı olarak kalıyordu.
 *  Bound to editor, document and index changes. The references of the file that is open at the start are painted once the
 *  definitions of the other files are in the index; they used to stay plain text until the first edit. */
export function atifDekorKaydi(context: vscode.ExtensionContext): void {
  let timer: ReturnType<typeof setTimeout> | undefined, painting = false;
  const paintAll = (): void => {
    painting = true;
    try { sarmalEditors().forEach(atifDekorBoya); } finally { painting = false; }
  };
  // Ekrandaki renk, çizgi ve kapsüllerden sonra; bkz. first-paint.ts. / After the colours, lines and capsules on screen.
  const repaint = (delay = REPAINT_MS): void => {
    clearTimeout(timer);
    timer = setTimeout(() => afterColors(() => { paintAll(); pinnedLinesStale(); }), delay);
  };
  repaint(0);
  context.subscriptions.push(
    vscode.window.onDidChangeVisibleTextEditors(() => repaint()),
    vscode.workspace.onDidChangeTextDocument((e) => { if (sarmalEditors(e.document).length) repaint(); }),
    onIndexChange((file) => {
      if (painting) return;
      // Kaydı başkası yazdı: diskteki metin olabilir. / Somebody else wrote the record; it may be the text on disk.
      for (const e of sarmalEditors()) if (e.document.uri.fsPath === file) indexed.delete(e.document);
      repaint();
    }),
    { dispose: () => { clearTimeout(timer); tur.dispose(); } },
  );
}
