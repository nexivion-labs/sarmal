// ═══════════════════════════════════════════════════════════════════════════
// dallar-cekirdek.ts — 🌳 Ağaç kılavuz çizgilerinin SAF çekirdeği (KPS-SIR-A02)
//
//   dallar.ts'nin ızgara mantığı vscode'suz burada yaşar; Node sınamasında
//   koşulabilir (sinama/dallar-cekirdek.test.ts).
//
//   SÜTUN YAPIDAN GELİR. Bağlaç sütunu eskiden düğümün yazıldığı sütundan
//   (girintiden) hesaplanıyordu; girintisi bozuk bir dosyada Katman, AltKatman
//   ve Adım aynı sütunda yazıldığında ağaç onları kardeş gibi çiziyor ve yapıyı
//   yanlış gösteriyordu. Sütun artık ayrıştırıcının verdiği derinlikten gelir:
//   derinliği d olan düğümün bağlacı (d − 1) × GENISLIK sütunundadır. Doğru
//   girintili dosyada iki hesap birebir aynı sonucu verir; bozuk girintiyi
//   ayrıca `girinti-yapı-uyumsuz` bilgi notu söyler (çekirdek dil denetçisi).
// ═══════════════════════════════════════════════════════════════════════════

import type { Program, Dugum } from "../../cekirdek/src/sozdizim.ts";
import { canonicalOf, wordFor } from "../../cekirdek/src/vocabulary.ts";

/** Seviye başına sütun (.sar girintisi = 2 boşluk). */
export const GENISLIK = 2;

/** Glif ızgarası: ızgara[satır][sütun] = "│" | "├" | "└" (satır sıfır tabanlı). */
export type Izgara = Map<number, Map<number, string>>;

function koy(g: Izgara, satır: number, sütun: number, glif: string, ezme = false): void {
  let sr = g.get(satır);
  if (!sr) { sr = new Map(); g.set(satır, sr); }
  if (ezme || !sr.has(sütun)) sr.set(sütun, glif);
}

/** Bir düğümün başlangıç satırı (0-tabanlı). */
function satırNo(d: Dugum): number { return Math.max(0, d.satir - 1); }

interface Kardeş { satır: number; derinlik: number; dugum?: Dugum; }

/** Düğümün çocukları: YAPISAL çocuklar + `raflar:{}` harita kısayolu (dosya-analojisi).
 *  Referans temizliği: attribute'lar (kod/durum/ne/görev…) ağaca GİRMEZ — yalnız
 *  yapısal düğümler + raflar (klasör→dosya gibi). Çok-satırlı değer içi kirlenmez. */
function çocuklar(d: Dugum, derinlik: number): Kardeş[] {
  const liste: Kardeş[] = d.cocuklar.map((c) => ({ satır: satırNo(c), derinlik, dugum: c }));
  for (const p of [...d.parametreler, ...d.ozellikler]) {
    if (p.deger.tur === "harita" && p.ad === "raflar") {
      for (const c of p.deger.ciftler ?? []) liste.push({ satır: Math.max(0, c.satir - 1), derinlik });
    }
  }
  return liste.sort((a, b) => a.satır - b.satır);
}

/** Kardeş grubunu ızgaraya döşe: ├/└ dallar + aralarında sürekli │.
 *  Bağlaç sütunu = (derinlik − 1) × GENISLIK; kökler (derinlik 0) işaretlenmez,
 *  yalnız içlerine inilir.
 *  Çizgi ebeveynin hemen altından başlar: eskiden ebeveyn ile ilk çocuk arasındaki satırlar (ne:, belge bloğu, boş
 *  satır) çizgisiz kalıyor ve dal havada başlıyordu (HTR-PLAN-DOSYASINDA-BAGLILIK-CIZGISI-VE-GEC-BOYAMA).
 *  The line starts right under the parent; before, the rows between a parent and its first child had none, so the
 *  branch began in the air. */
function döşe(g: Izgara, kardeşler: Kardeş[], parentRow?: number): void {
  const first = kardeşler[0];
  if (first && parentRow !== undefined)
    for (let row = parentRow + 1; row < first.satır; row++) koy(g, row, (first.derinlik - 1) * GENISLIK, "│");
  kardeşler.forEach((n, i) => {
    const son = i === kardeşler.length - 1;
    const bs = (n.derinlik - 1) * GENISLIK;   // bağlaç sütunu — girintiden değil yapıdan
    if (bs >= 0) {
      koy(g, n.satır, bs, son ? "└" : "├", true);              // dal (│ üstüne ezer)
      if (!son) for (let ℓ = n.satır + 1; ℓ < kardeşler[i + 1].satır; ℓ++) koy(g, ℓ, bs, "│");
    }
    if (n.dugum) döşe(g, çocuklar(n.dugum, n.derinlik + 1), n.satır);
  });
}

/** Programın dal ızgarası (saf). */
export function dalIzgarasi(program: Program): Izgara {
  const g: Izgara = new Map();
  döşe(g, program.bildirimler.map((b) => ({ satır: satırNo(b), derinlik: 0, dugum: b })));
  return g;
}

// ── Satır dizesi: ızgaradan editöre çizilen metin (KPS-SIR-A02 · inceleme bulgusu) ──
//   Flutter tekniği: satır başına TEK inline dize; kutu karakterleri doğru
//   sütunlara, araları NBSP. Dize metni itmeden `before` olarak basılır, bu yüzden
//   metnin kapladığı sütunlara glif çizilemez ve o bölge temizlenir.
//
//   AZ GİRİNTİLİ DÜĞÜM. Yapı sütunu metnin başlangıcına çarptığında (girintisi
//   bozuk dosyada Katman, AltKatman ve Adım gibi) dal glifi eskiden metnin altında
//   kalıp siliniyor ve düğüm dalsız görünüyordu. Dal glifi artık metnin hemen
//   önündeki son kullanılabilir sütuna sıkıştırılır; sıkıştırılan dal uzatma çizgisi
//   taşımaz. BİLİNÇLİ SINIR: metin sıfırıncı sütundan başlıyorsa önünde hiç yer
//   yoktur ve dal çizilmez; dikey │ çizgileri de metnin altında kalan sütunlarda
//   çizilmez. Bu hâllerde bozuk girintiyi `girinti-yapı-uyumsuz` notu söyler.

export const V = "│";      // │ dikey
export const H = "─";      // ─ yatay (dal ucu)
export const ORTA = "├";   // ├ ara-kardeş (dikey sürer)
export const SON = "╰";    // ╰ son-kardeş köşesi (yuvarlak — Flutter ile birebir)
export const NBSP = "\u00a0";

/** Izgaranın bir satırını editöre basılacak dizeye çevirir (saf). `ilkYazi` satırın
 *  ilk boşluk-dışı karakterinin sütunu, `satirSonu` satırın uzunluğudur. Çizilecek
 *  glif yoksa tanımsız döner. */
export function satirDizesi(sr: ReadonlyMap<number, string>, ilkYazi: number, satirSonu: number):
  { capa: number; dize: string } | undefined {
  const sutunlar = [...sr.keys()];
  if (!sutunlar.length) return undefined;
  const metinVar = ilkYazi < satirSonu;
  const chars: string[] = new Array(Math.max(...sutunlar) + GENISLIK).fill(NBSP);
  for (const [sutun, glif] of sr) {
    if (glif === "│") {
      if (metinVar && sutun >= ilkYazi) continue;            // çizgi yazının sağına düşemez / never right of the text
      if (chars[sutun] === NBSP) chars[sutun] = V;
      else if (chars[sutun] === SON) chars[sutun] = ORTA;   // dikey + köşe = ├
    }
  }
  for (const [sutun, glif] of sr) {
    if (glif === "│") continue;
    const dal = glif === "└" ? SON : ORTA;
    if (metinVar && sutun >= ilkYazi) {
      if (ilkYazi === 0) continue;                           // önünde yer yok: bilinçli sınır
      chars[ilkYazi - 1] = dal;                              // metnin önündeki son sütuna sıkıştır
      continue;
    }
    chars[sutun] = chars[sutun] === V && dal === SON ? ORTA : dal;
    for (let c = sutun + 1; c < sutun + GENISLIK; c++)       // ─ metne kadar uzat
      if (chars[c] === NBSP) chars[c] = H;
  }
  // Metnin bulunduğu bölgeyi temizle (kılavuz yalnız girintide görünür).
  for (let c = ilkYazi; c < Math.min(chars.length, satirSonu); c++) chars[c] = NBSP;
  const dolu = chars.findIndex((c) => c !== NBSP);
  if (dolu < 0) return undefined;
  // Çapa: ilk kılavuz sütunu (kısa satırda 0). before oraya basılır, metni itmez.
  const capa = satirSonu < dolu ? 0 : dolu;
  return { capa, dize: chars.slice(capa).join("") };
}

/** Uzun bir satır ekranda kıvrılınca altındaki ekran satırlarında da süren dikey çizgilerin sütunları: │ ve ├ iner,
 *  ╰ inmez; yazının altında kalan sütun çizilmez.
 *  Columns whose vertical line goes on below a wrapped line: │ and ├ do, ╰ does not; none under the text. */
export function continuationColumns(row: ReadonlyMap<number, string>, textStart: number): number[] {
  return [...row].filter(([column, glyph]) => glyph !== "└" && column < textStart).map(([column]) => column).sort((a, b) => a - b);
}

// ── Blok aralıkları: kapanış etiketi ve aktif blok boyası için ortak tarama ──
//   Hafif sözcüksel tarama (dal ızgarasından bağımsız): `Ad(...) { ... }` gövdelerinin
//   açılış ve kapanış satırlarını (0-tabanlı) verir. Saftır; vscode'suz sınanır.

/** `ad` dosyadaki yazımdır (`Blok` ya da `Block`), `type` asıl addır. / `ad` is the word in the file, `type` the canonical name. */
export interface BlokAraligi { ad: string; type: string; kod: string; acan: number; kapanan: number; }

const ID_WORDS: ReadonlySet<string> = new Set((["tr", "en"] as const).map((lang) => wordFor("kod", "field", lang)));
interface Call { ad: string; kod: string; depth: number }

/** Satır listesinden iç içe blok aralıklarını çıkarır; kapanış sırasıyla döner (içten dışa). */
export function blokAraliklari(satirlar: readonly string[]): BlokAraligi[] {
  const sonuc: BlokAraligi[] = [];
  const yigin: { ad: string; type: string; kod: string; acan: number }[] = [];
  const cagri: Call[] = [];
  let belge = false, uclu = false, sonKap: Call | undefined;

  for (let s = 0; s < satirlar.length; s++) {
    const m = satirlar[s];
    if (belge) { if (m.includes("|<--")) belge = false; continue; }
    let i = 0, dz = false, ad = "", ab = -1;
    while (i < m.length) {
      const k = m[i];
      if (uclu) { if (m.startsWith('"""', i)) { uclu = false; i += 3; continue; } i++; continue; }
      if (dz) { if (k === '"') dz = false; i += k === "\\" ? 2 : 1; continue; }
      if (m.startsWith('"""', i)) { uclu = true; i += 3; continue; }
      if (k === '"') { dz = true; i++; continue; }
      if (k === "/" && m[i + 1] === "/") break;
      if (m.startsWith("-->|", i)) { belge = true; break; }
      if (/[\p{L}\p{N}_-]/u.test(k)) { if (ab < 0) ab = i; i++; continue; }
      if (ab >= 0) { ad = m.slice(ab, i); ab = -1; }
      // Yeni çağrı açılınca bayat sonKap temizlenir: `raflar: {` MAP bloğu önceki
      // `Raf(...)` adını almasın.
      if (k === "(") { cagri.push({ ad, kod: "", depth: yigin.length }); ad = ""; sonKap = undefined; }
      else if (k === ")") { sonKap = cagri.pop(); }
      else if (k === "{") {
        const sh = sonKap; sonKap = undefined;
        yigin.push({ ad: sh?.ad ?? "", type: sh ? canonicalOf(sh.ad, "type") ?? sh.ad : "", kod: sh?.kod ?? "", acan: s });
      } else if (k === "}") {
        const b = yigin.pop();
        if (b) sonuc.push({ ...b, kapanan: s });
      }
      // Kod, çağrının kendi `kod:` ya da `id:` alanından okunur; içteki haritanın anahtarı sayılmaz.
      // The id is read from the call's own `kod:` or `id:` field, never from a key of a map inside it.
      const call = cagri.at(-1);
      if (k === ":" && call && !call.kod && call.depth === yigin.length && ID_WORDS.has(ad))
        call.kod = /^\s*"?([^\s,)"]+)/u.exec(m.slice(i + 1))?.[1] ?? "";
      if (k !== " ") ad = "";
      i++;
    }
    if (ab >= 0) ad = m.slice(ab);
  }
  return sonuc;
}

// ── Düzenlemeden sonra yer / where a mark stands after an edit ──────────────

export interface Place { readonly line: number; readonly character: number }
export interface TextChange { readonly range: { readonly start: Place; readonly end: Place }; readonly text: string }

/** Satır sonundaki bir imin düzenlemeden sonraki satırı; yeri silindiyse tanımsız. Değişiklikler VS Code'un verdiği gibi
 *  eski metnin konumlarını taşır ve sondan başa sıralıdır.
 *  The row of a mark at the end of a line after an edit; undefined when its place was deleted. As VS Code gives them,
 *  the changes carry positions of the old text and come from last to first. */
export function rowAfterEdit(mark: Place, changes: readonly TextChange[]): number | undefined {
  let row = mark.line;
  for (const { range: { start, end }, text } of changes) {
    if (mark.line < start.line || (mark.line === start.line && mark.character <= start.character)) continue;
    if (mark.line < end.line || (mark.line === end.line && mark.character < end.character)) return undefined;
    row += text.split("\n").length - 1 - (end.line - start.line);
  }
  return row;
}

/** Bir sözcüğe bağlı imlerin düzenlemeden sonraki yerleri; sözcüğü artık orada olmayan im düşer.
 *  The places of marks bound to a word after an edit; a mark whose word is gone is dropped. */
export function wordsAfterEdit<T extends { satir: number; baslangic: number; bitis: number }>(
  marks: readonly (T & { word: string })[], changes: readonly TextChange[], lineAt: (row: number) => string,
): (T & { word: string })[] {
  return marks.flatMap((mark) => {
    const satir = rowAfterEdit({ line: mark.satir, character: mark.bitis }, changes);
    if (satir === undefined) return [];
    const text = lineAt(satir), first = text.length - text.trimStart().length;
    const baslangic = [mark.baslangic, first].find((column) => text.startsWith(mark.word, column));
    return baslangic === undefined ? [] : [{ ...mark, satir, baslangic, bitis: baslangic + mark.word.length }];
  });
}

/** Dosya ayrıştırılamazken eldeki ızgara yazıyla kayar ve araya giren satırlarda dikey çizgi sürer. `lineAt` yeni metindir.
 *  While the file does not parse, the last grid moves with the text, and the vertical lines go on through inserted rows.
 *  `lineAt` reads the new text. */
export function gridAfterEdit(grid: Izgara, changes: readonly TextChange[], lineAt: (row: number) => string): Izgara {
  let now = grid;
  for (const { range: { start, end }, text } of changes) {
    const added = text.split("\n").length - 1, removed = end.line - start.line;
    if (!added && !removed) continue;
    // Yazının önüne giren satır, yazıyı kendisiyle birlikte aşağı iter. / A row inserted before the text pushes the text down.
    const pushed = added > 0 && !lineAt(start.line).slice(0, start.character).trim() && lineAt(start.line + added).trim() !== "";
    const from = pushed ? start.line - 1 : start.line, next: Izgara = new Map();
    for (const [row, cells] of now) {
      if (row <= from) next.set(row, cells);
      else if (row > end.line || (pushed && row === end.line)) next.set(row + added - removed, cells);
    }
    const above = new Map([...(now.get(from) ?? [])].filter(([, glyph]) => glyph !== "└").map(([column]) => [column, "│"] as const));
    if (above.size) for (let row = from + 1; row <= from + added; row++) next.set(row, above);
    now = next;
  }
  return now;
}

// ── Dizgi dışında kalan yazı / the text outside quotes ──────────────────────

/** Her satırın dizgi, yorum ve belge metinleri boşlukla örtülmüş kopyası; harflerin sütunu değişmez.
 *  A copy of every line with quoted text, comments and document blocks blanked out; the columns stay the same. */
export function outsideTexts(lines: readonly string[]): string[] {
  let open: '"""' | "|<--" | undefined;
  return lines.map((line) => {
    if (!open && !line.includes('"') && !line.includes("//") && !line.includes("-->|")) return line;
    let out = "", i = 0;
    const blank = (to: number): void => { out += " ".repeat(to - i); i = to; };
    const until = (end: '"""' | "|<--", from: number): void => {
      const at = line.indexOf(end, from);
      open = at < 0 ? end : undefined;
      blank(at < 0 ? line.length : at + end.length);
    };
    if (open) until(open, 0);
    while (i < line.length) {
      if (line.startsWith("//", i)) blank(line.length);
      else if (line.startsWith("-->|", i)) until("|<--", i + 4);
      else if (line.startsWith('"""', i)) until('"""', i + 3);
      else if (line[i] === '"') blank(i + /^"(?:\\.|[^"\\])*"?/u.exec(line.slice(i))![0].length);
      else out += line[i++];
    }
    return out;
  });
}

/** Aktif blok adayları: plan hiyerarşisinin beş düğüm türü. */
export const AKTIF_BLOK_TURLERI: ReadonlySet<string> = new Set(["Faz", "Blok", "Katman", "AltKatman", "Adım"]);

/** İmlecin (satır, 0-tabanlı) bulunduğu en içteki plan bloğu; yoksa tanımsız.
 *  Açılış satırı ve kapanış satırı bloğa dâhildir. */
export function aktifBlok(bloklar: readonly BlokAraligi[], satir: number): BlokAraligi | undefined {
  let en: BlokAraligi | undefined;
  for (const b of bloklar) {
    if (!AKTIF_BLOK_TURLERI.has(b.type) || satir < b.acan || satir > b.kapanan) continue;
    if (!en || b.acan >= en.acan) en = b;   // en geç açılan = en içteki
  }
  return en;
}
