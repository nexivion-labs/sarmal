// ═══════════════════════════════════════════════════════════════════════════
// dallar.ts — 🌳 Ağaç Kılavuz Çizgileri (kaynak editöründe canlı hiyerarşi)
//
//   Founder 2026-07-03: "Dart'taki işaret çubukları Sarmal'da da olsun."
//   Founder 2026-07-09: "çizgiler satır aralarında kesiliyor — kesilmesin; dal
//   çubuklarıyla aileyi/bağımlılığı göster, UI güzel olsun. Çok projeyi başka
//   türlü yönetemeyiz." → Bu sürüm KESİNTİSİZ + DALLI + gradyan:
//     • ayrıştırıcı düğüm ağacından çizilir (her düğüm satır + kardeş bilir)
//     • │ dikey bağ her satırda akar (boş/kısa satır dahil — kopma yok)
//     • ├─ ara-kardeş · └─ son-kardeş dal bağlaçları
//     • her derinlik ağaç-gradyanıyla renklenir (kök→dal→meyve)
//     • kapanış `}`'ine hayalet etiket: ‹ Blok BLK-X (kaynak kirlenmez)
//   Kutu-glifler mutlak-konumla girintinin ÜZERİNE biner → metin kaymaz.
//
//   KAPANIŞ ETİKETİ DOSYANIN YAZDIĞI ADI TAŞIR (KOD-INGILIZCE-YUZ · IKD-EDT-A01).
//   Türkçe dosyada `‹ Blok BLK-X`, İngilizce dosyada `‹ Block BLK-X` görünür;
//   arayüzün dili etiketi değiştirmez, bu yüzden dil değişikliği kılavuzları
//   yeniden çizdirmez.
//
//   KESİNTİ SINIRLARI (VIT-K78-A04 · 2026-07-11 · IKD-EDT-A01 2026-12-26):
//   dalIzgarasi() (dallar-cekirdek.ts) ebeveynden son çocuğa ARALIKSIZ │ koyar — yorum/belge satırları dahil;
//   muafiyet-kaynaklı dal-çizgisi kesintisi YOKTUR. Kıvrılan uzun satırın alt
//   ekran satırları da çizgi taşır: glif yalnız ilk ekran satırına düştüğü için
//   oradaki çizgiyi bütün satırı kaplayan bir zemin verir (wrapped rows get
//   their line from a whole-line background). Kalan tek kesinti CodeLens sanal
//   satırıdır; dekorasyon oraya ulaşamaz. Kesintisiz bütün görünüm Yol
//   Haritası paneli + koni kartında yaşar (Founder kararı 2026-07-10: yüzey =
//   panel+kart; editör-içi kart yolları KAPALI). belgeSatirlari() muafiyeti
//   ARTIK HİÇBİR boyamaya uygulanmıyor (Founder 2026-07-12 süreklilik kararı —
//   girinti.ts de yorum/belge satırlarını boyar); işlev katla/anahat için yaşar.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { programAl } from "./onbellek.ts";   // EKL-F9-A06: paylaşımlı AST önbelleği
import type { Program } from "../../cekirdek/src/sozdizim.ts";
import { isIn, onSarmalEditors, type Rows } from "./first-paint.ts";
import { sarmalEditors } from "./visible-editors.ts";
import { dalIzgarasi, satirDizesi, blokAraliklari, continuationColumns, rowAfterEdit, gridAfterEdit, type Izgara, type TextChange } from "./dallar-cekirdek.ts";   // KPS-SIR-A02: sütun yapı derinliğinden

// Tek taban tür — glif/renk/konum her aralıkta ayrıca (renderOptions) verilir.
const glifTuru = vscode.window.createTextEditorDecorationType({});
const etiketTuru = vscode.window.createTextEditorDecorationType({});

const ETIKET_ESIGI = 4;      // (kapanış − açılış) satır farkı bu değerden küçükse etiket yok

/** `sarmal.girintiRenkleri` ayarının varsayılanı (PNL-A24): kapalıdır, yani editör 0.9.194'ün mor tül
 *  derinliğiyle açılır. PNL-A06 bu değeri true yapmıştı; Founder'ın istediği görünüm ise
 *  0.9.194'teki mor tüldür. Paketin ilanıyla (package.json) aynı olmak zorundadır; birim nöbeti ikisini
 *  karşılaştırır. */
export const GIRINTI_RENKLERI_VARSAYILANI = false;

/** İnce stil (tül derinlik): `sarmal.girintiRenkleri` açıkça true verilmedikçe geçerlidir. Ayar
 *  verilmemişse, okunamazsa ya da boolean değilse varsayılan görünüm, yani mor tül çizilir; gökkuşağı
 *  bantları yalnız ayar açıkken çizilir (girinti.ts). */
export function inceStilMi(): boolean {
  try { return vscode.workspace.getConfiguration("sarmal").get<boolean>("girintiRenkleri", GIRINTI_RENKLERI_VARSAYILANI) !== true; }
  catch { return !GIRINTI_RENKLERI_VARSAYILANI; }
}

/** Belge/yorum satırları (0-tabanlı): `-->| … |<--` blokları + tam-satır `//`.
 *  Kod-DIŞI bölge → ağaç çizgileri ve girinti boyası burada GÖRÜNMEZ (yalnız kod). */
export function belgeSatirlari(doc: vscode.TextDocument): Set<number> {
  const küme = new Set<number>();
  let içeride = false;
  for (let s = 0; s < doc.lineCount; s++) {
    const t = doc.lineAt(s).text;
    if (içeride) { küme.add(s); if (t.includes("|<--")) içeride = false; continue; }
    if (t.includes("-->|")) { küme.add(s); içeride = !t.includes("|<--"); continue; }
    if (t.trimStart().startsWith("//")) küme.add(s);   // tam-satır yorum
  }
  return küme;
}

// ── glif ızgarası: SAF çekirdekte (dallar-cekirdek.ts · KPS-SIR-A02) ──────────
//   Bağlaç sütunu girintiden değil ayrıştırıcının verdiği yapı derinliğinden
//   hesaplanır; girintisi bozuk dosyada da ağaç yapıyı doğru gösterir.

/** Kapanış `}` etiketleri: ortak blok taramasından (dallar-cekirdek.ts) türer. */
function etiketleriTara(doc: vscode.TextDocument): vscode.DecorationOptions[] {
  const satirlar: string[] = [];
  for (let s = 0; s < doc.lineCount; s++) satirlar.push(doc.lineAt(s).text);
  const etiketler: vscode.DecorationOptions[] = [];
  const ince = inceStilMi();
  for (const b of blokAraliklari(satirlar)) {
    if (!b.ad || b.kapanan - b.acan < ETIKET_ESIGI) continue;
    const m = satirlar[b.kapanan];
    etiketler.push({
      range: new vscode.Range(b.kapanan, m.length, b.kapanan, m.length),
      renderOptions: { after: {
        contentText: `  ‹ ${b.ad}${b.kod ? " " + b.kod : ""}`,
        // İnce stilde etiket daha da soluk: kılavuz çizgisini bastırmasın.
        color: ince ? "rgba(150,150,150,0.32)" : "rgba(150,150,150,0.5)", fontStyle: "italic",
      },
      // Açık temada aynı gri beyaza karışıyordu; kod okunabilsin. / On a light theme this grey melted into the white.
      light: { after: { color: ince ? "rgba(90,90,90,0.55)" : "rgba(90,90,90,0.75)" } } },
    });
  }
  return etiketler;
}

// ── Flutter tekniği (dart-code eklentisi · FlutterUiGuideDecorations) ────────
//   Satır başına TEK inline dize: kutu-karakterleri doğru sütunlara koy, araları
//   NBSP; `width:"0"` ile metni İTMEDEN before olarak bas. Inline karakterler
//   satır yüksekliğini DOĞAL doldurur → satır aralarında boşluk YOK (kopmaz).
const CIZGI_RENGI = "rgba(206,166,102,0.9)";        // koyu tema: sıcak altın (Flutter gibi temiz)
const CIZGI_RENGI_ACIK = "rgba(138,96,38,0.9)";     // açık tema: koyu bronz — beyaz zeminde kaybolmaz (RF-T1-A02)

// ── Kıvrılan satırların çizgisi / the line beside wrapped rows ──────────────
//   Sütun başına bir tür: zemin, satırın bütün ekran satırlarında bir piksellik dikey çizgi çizer. `ch` editörün
//   kendi harf genişliğidir; çizgi glifin tam üstüne düşer (glif, kenar payı yüzünden bir piksel soldadır). Kısa ve boş
//   satırlar da aynı zemini alır, yoksa çizginin parlaklığı satırdan satıra değişirdi.
//   One type per column: its background draws a one pixel line on every screen row of the line. `ch` is the letter
//   width of the editor, so the line falls exactly on the glyph (which sits one pixel left because of its margin). Short
//   and empty lines get it too, otherwise the line would change its brightness from row to row.
const wrapLines = new Map<number, vscode.TextEditorDecorationType>();
function wrapLineType(column: number): vscode.TextEditorDecorationType {
  let type = wrapLines.get(column);
  if (!type) {
    const line = (color: string): string =>
      `transparent; background-image: linear-gradient(${color}, ${color}); background-repeat: no-repeat; ` +
      `background-size: 1px 100%; background-position: calc(${column + 0.5}ch - 1.5px) 0`;
    type = vscode.window.createTextEditorDecorationType({
      isWholeLine: true, backgroundColor: line(CIZGI_RENGI), light: { backgroundColor: line(CIZGI_RENGI_ACIK) },
    });
    wrapLines.set(column, type);
  }
  return type;
}

/** Art arda gelen satırları tek aralıkta toplar; binlerce satırlık planda VS Code'a birkaç yüz aralık gider.
 *  Joins consecutive rows into one range, so a plan with thousands of lines sends a few hundred ranges. */
function lineSpans(rows: number[]): vscode.Range[] {
  const spans: { from: number; to: number }[] = [];
  for (const row of rows.sort((a, b) => a - b)) {
    const last = spans.at(-1);
    if (last && last.to === row - 1) last.to = row; else spans.push({ from: row, to: row });
  }
  return spans.map(({ from, to }) => new vscode.Range(from, 0, to, 0));
}

/** Kıvrılan satır girintisiz akıyorsa ya da harf aralığı değişmişse çizgi yazıya değerdi; o zaman çizilmez.
 *  Without a wrapping indent, or with extra letter spacing, the line would touch the text; then it is not drawn. */
function wrapLinesFit(doc: vscode.TextDocument): boolean {
  const editor = vscode.workspace.getConfiguration("editor", doc);
  return editor.get<string>("wrappingIndent") !== "none" && !editor.get<number>("letterSpacing");
}

/** Izgarayı satır-içi kılavuz dizelerine çevirir (Flutter tekniği). / Turns the grid into the strings drawn on each row. */
function drawGrid(doc: vscode.TextDocument, g: Izgara, only?: Rows): { glifler: vscode.DecorationOptions[]; wrapped: Map<number, vscode.Range[]> } {
  const glifler: vscode.DecorationOptions[] = [];
  const rows = new Map<number, number[]>();
  const fits = wrapLinesFit(doc);
  for (const [satır, sr] of g) {
    if (satır >= doc.lineCount || !isIn(satır, only)) continue;
    // KPS-SIR-A02: dize saf çekirdekte kurulur; az girintili düğümün dalı metnin
    // önündeki son sütuna sıkıştırılır (sınırı dallar-cekirdek.ts belgesindedir).
    const info = doc.lineAt(satır);
    // Boş satırda çizgiyi kesecek yazı yoktur. / An empty line has no text that could cut the line.
    if (fits) for (const column of continuationColumns(sr, info.isEmptyOrWhitespace ? Infinity : info.firstNonWhitespaceCharacterIndex)) {
      const list = rows.get(column);
      if (list) list.push(satır); else rows.set(column, [satır]);
    }
    const sonuc = satirDizesi(sr, info.firstNonWhitespaceCharacterIndex, info.range.end.character);
    if (!sonuc) continue;
    const { capa: çapa, dize } = sonuc;
    glifler.push({
      range: new vscode.Range(satır, çapa, satır, çapa),
      renderOptions: {
        before: {
          contentText: dize,
          color: CIZGI_RENGI,
          fontStyle: "normal",
          width: "0",                 // metni İTMEZ — Flutter'ın anahtarı
          margin: "0 1px 0 -1px",
        },
        // RF-T1-A02: açık temada altın çizgi beyaza karışıyordu — tema-duyarlı renk.
        light: { before: { color: CIZGI_RENGI_ACIK } },
      },
    });
  }
  const wrapped = new Map([...rows].map(([column, list]) => [column, lineSpans(list)] as const));
  return { glifler, wrapped };
}

// Her etiket artık kendi kodunu taşır ve VS Code her ayrı metin için bir stil kuralı kurar. Büyük planda yüzlerce kural
// ilk boyayı geciktirirdi; bu yüzden yalnız görünen satırların ve iki ekran çevresinin etiketi basılır.
// Every label now carries its own id, and VS Code makes one style rule per distinct text. Hundreds of rules would delay
// the first paint of a big plan, so only the labels near the visible rows are drawn.
const labels = new WeakMap<vscode.TextEditor, vscode.DecorationOptions[]>();
/** Görünen satırlarla iki ekran çevresindeki imler. / The marks on the visible rows and two screens around them. */
export function nearScreen(editor: vscode.TextEditor, marks: vscode.DecorationOptions[]): vscode.DecorationOptions[] {
  const near = editor.visibleRanges?.map((r) => ({ from: r.start.line - 2 * (r.end.line - r.start.line + 1), to: r.end.line + 2 * (r.end.line - r.start.line + 1) }));
  return near?.length ? marks.filter((m) => near.some((n) => m.range.start.line >= n.from && m.range.start.line <= n.to)) : marks;
}
function paintLabels(editor: vscode.TextEditor, all = labels.get(editor) ?? []): void {
  labels.set(editor, all);
  editor.setDecorations(etiketTuru, nearScreen(editor, all));
}

const grids = new WeakMap<vscode.TextEditor, Izgara>();
function paintGrid(editor: vscode.TextEditor, grid: Izgara, rows?: Rows): void {
  grids.set(editor, grid);
  const { glifler, wrapped } = drawGrid(editor.document, grid, rows);
  // Ağaç çizgileri (├─ ╰ │) her stilde çizilir (Founder 2026-10-21: "çizgiler yine
  // kaybolmuş"); tül derinlik stilinde girinti.ts yalnız zemini boyar, çizgiyi bu dosya verir.
  editor.setDecorations(glifTuru, glifler);
  for (const column of wrapped.keys()) wrapLineType(column);
  for (const [column, type] of wrapLines) editor.setDecorations(type, wrapped.get(column) ?? []);
}

/** Dosya ayrıştırılamazken eldeki çizgiler ve etiketler yazıyla birlikte kayar; kapanışı silinen ya da başka bir yazıya dönüşen etiket
 *  düşer. Eskiden kaydırma etiketleri eski satır numaralarına geri basıyor, hızlı yazarken geç varan bir çizim de çizgileri
 *  yanlış satırda bırakıyordu.
 *  While the file does not parse, the lines and labels move with the text; a label whose brace is gone is dropped. Before,
 *  scrolling put the labels back on their old row numbers, and a drawing that arrived late left the lines on wrong rows. */
function moveDrawing(editor: vscode.TextEditor, changes: readonly TextChange[]): void {
  const doc = editor.document;
  const grid = grids.get(editor);
  if (grid) paintGrid(editor, gridAfterEdit(grid, changes, (row) => (row < doc.lineCount ? doc.lineAt(row).text : "")));
  paintLabels(editor, (labels.get(editor) ?? []).flatMap((label) => {
    const row = rowAfterEdit(label.range.start, changes);
    const text = row === undefined || row >= doc.lineCount ? "" : doc.lineAt(row).text;
    return /\}[\s,)]*$/u.test(text) ? [{ ...label, range: new vscode.Range(row!, text.length, row!, text.length) }] : [];
  }));
}

/** Etkin editöre dalları çizer; dosya ayrıştırılamadıysa false döner. / Draws the lines; false when the file does not parse. */
export function dallariCiz(editor: vscode.TextEditor | undefined, rows?: Rows): boolean {
  if (!editor || editor.document.languageId !== "sarmal") return true;
  const açık = vscode.workspace.getConfiguration("sarmal").get<boolean>("agacCizgileri") !== false;
  if (!açık) {
    editor.setDecorations(glifTuru, []);
    grids.delete(editor);
    paintLabels(editor, []);
    for (const type of wrapLines.values()) editor.setDecorations(type, []);
    return true;
  }
  const program: Program | undefined = programAl(editor.document);   // EKL-F9-A06: tek parse
  if (!program) return false;
  paintGrid(editor, dalIzgarasi(program), rows);
  paintLabels(editor, etiketleriTara(editor.document));
  return true;
}

/** Etkinleştirme: editör/belge/ayar değişimlerine bağlanır. Çizim dilden
 *  bağımsız olduğu için yalnız kılavuz ayarı yeniden çizdirir (KOD-INGILIZCE-YUZ). */
export function dallarKaydi(context: vscode.ExtensionContext): void {
  const paintAll = (): void => sarmalEditors().forEach((e) => dallariCiz(e));
  const scrolling = new Map<vscode.TextEditor, ReturnType<typeof setTimeout>>();
  context.subscriptions.push(
    onSarmalEditors(dallariCiz),
    vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
      if (!labels.has(e.textEditor)) return;
      clearTimeout(scrolling.get(e.textEditor));
      scrolling.set(e.textEditor, setTimeout(() => paintLabels(e.textEditor), 60));
    }),
    vscode.workspace.onDidChangeTextDocument((e) => sarmalEditors(e.document).forEach((editor) => {
      if (!dallariCiz(editor)) moveDrawing(editor, e.contentChanges);
    })),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("sarmal.agacCizgileri") || e.affectsConfiguration("sarmal.girintiRenkleri")
        || e.affectsConfiguration("editor.wrappingIndent") || e.affectsConfiguration("editor.letterSpacing")) paintAll();
    }),
    { dispose: () => { scrolling.forEach((t) => clearTimeout(t)); scrolling.clear(); glifTuru.dispose(); etiketTuru.dispose(); wrapLines.forEach((t) => t.dispose()); wrapLines.clear(); } },
  );
}
