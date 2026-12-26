// ═══════════════════════════════════════════════════════════════════════════
// tamamlama.ts — Otomatik tamamlama (IntelliSense)
//
//   Yazarken bağlama göre öneri:
//     • gövde/kök bağlamı → geçerli widget TİPLERİ (izinli çocuklar öncelikli)
//     • parametre bağlamı  → parametre adları + kenar tipleri
//   Kaynak: SNF-0 (kayit.json). Tahmin yok.
//
//   Öneri DOSYANIN dilinde yazılır (IKD-EDT-A02): İngilizce dosyaya `Step`, Türkçe
//   dosyaya `Adım`. İngilizce okuyanın satırı kısadır, uzun açıklama yan pencerededir.
//   A suggestion is written in the language of the FILE. The row of an English reader
//   is short; the long explanation stands in the side panel.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import type { Siniflama } from "../../cekirdek/src/siniflama.ts";
import { snfBul, simgeSec, sozlukBul } from "./ortak.ts";
import { ifadePaletiCikar } from "./palet.ts";
// EMJ-A03: emoji yüzü — belge emoji yazımıyla yazılmışsa öneriler emoji ekler
// (yazım yüzü korunur); Türkçe yüzde emoji eşdeğeri bilgi olarak görünür.
import { emojiKarsiligi, emojiYuzuMu } from "./emoji-yuz.ts";
import { canonicalOf, wordFor, type Lang, type WordRole } from "../../cekirdek/src/vocabulary.ts";
import { fieldPanel, fieldRow, schemaFieldLabel, typeRow, valueList, valueRow } from "./assist-texts.ts";
import { namesInLanguage, spellings } from "./file-words.ts";
import { enclosingType, languageOf } from "./open-document.ts";
import { SNIPPETS } from "./snippets.ts";
import {
  sozlukDuzYazisi,
  type CiktiDili,
} from "../../cekirdek/src/cevir.ts";
import {
  TAMAMLAMA_METINLERI,
  TAMAMLAMA_ORTAK_PARAMETRELERI,
  documentIdDetail,
  enumDegeriDetayi,
  emojiEsdegerDetayi,
  emojiIpucuSatiri,
  ifadePaletiBelgesi,
  ifadePaletiDetayi,
  kenarTamamlamaBelgesi,
  kenarTamamlamaDetayi,
  semaAlaniDetayi,
  tipTamamlamaBelgesi,
  tipTamamlamaDetayi,
} from "./yuzey-metinleri.ts";

/** Önerinin iki dili: açıklama `reader`, yazılan ad `file`. / Both languages of a suggestion: explanation `reader`, inserted name `file`. */
interface Voice { readonly reader: Lang; readonly file: Lang }
const turkishOnly = (v: Voice): boolean => v.reader === "tr" && v.file === "tr";

/** Öteki dilde yazmaya başlayan da öneriyi bulur: `Ad` yazınca `Step` çıkar. / Typing the other language finds it too: `Ad` offers `Step`. */
function findByBothNames(it: vscode.CompletionItem, canonical: string, role: WordRole, v: Voice, field?: string): void {
  if (turkishOnly(v)) return;
  const written = wordFor(canonical, role, v.file, field), other = wordFor(canonical, role, v.file === "en" ? "tr" : "en", field);
  if (other !== written) it.filterText = `${written} ${other}`;
}

export function tamamlamaSaglayici(dil: () => CiktiDili): vscode.CompletionItemProvider {
  return {
    provideCompletionItems(doc, pos) {
      const snf = snfBul(doc);
      if (!snf) return undefined;
      const okur = dil();
      const ses: Voice = { reader: okur, file: languageOf(doc, okur) };

      // `--> ` sonrası: belgedeki KOD'ları öner (akış hedefi — DIL-1.4)
      const satirOnu = doc.lineAt(pos.line).text.slice(0, pos.character);
      if (/-->\s*[\p{L}\p{N}-]*$/u.test(satirOnu)) return kodOnerileri(doc, ses);

      const once = doc.getText(new vscode.Range(new vscode.Position(0, 0), pos));
      const cozulen = kapsamCoz(once);
      const baglam = { ...cozulen, ebeveyn: cozulen.ebeveyn && enclosingType(doc, cozulen.ebeveyn, pos.line, pos.character) };

      // EMJ-A03: yüz algısı — belge emoji yüzüyle mi yazılmış (bir kez, belge başına)
      const emojiYuz = emojiYuzuMu(doc.getText());

      // F5-A01: `param: █` → bilinen DEĞERLERİ öner (şema-farkında)
      // Tireli değer (`in-progress`) de yarıda bulunur ve bütünüyle değiştirilir. / A half-typed value with a hyphen is found and replaced as a whole.
      const degerEs = /([\p{L}_][\p{L}\p{N}_]*):\s*(\p{L}[\p{L}-]*)?$/u.exec(satirOnu);
      if (degerEs && baglam.tur === "parametre") {
        const alan = canonicalOf(degerEs[1], "field") ?? degerEs[1];
        const oneriler = degerOnerileri(snf, alan, baglam.ebeveyn, emojiYuz, ses);
        const yarim = degerEs[2] ?? "";
        if (yarim.includes("-"))
          for (const o of oneriler) o.range = new vscode.Range(new vscode.Position(pos.line, pos.character - yarim.length), pos);
        // TAS-C01 · İFADE PALETİ: yüzey bağlamında tasarım sözlüğü kavramları
        // ÖNERİ olarak eklenir (rijit enum DEĞİL — doğrulanmaz, yalnız yardım).
        oneriler.push(...paletOnerileri(snf, doc, alan, baglam.ebeveyn, ses));
        if (oneriler.length) return oneriler;
      }
      return baglam.tur === "parametre"
        ? paramOnerileri(snf, baglam.ebeveyn, emojiYuz, ses)
        : [...tipOnerileri(snf, baglam.ebeveyn, emojiYuz, ses), ...snippetItems(ses)];
    },
  };
}

// ── bağlam çözümü: imleç parametre listesinde mi ("(") gövdede mi ("{")? ──────
export function kapsamCoz(metin: string): { tur: "parametre" | "gövde"; ebeveyn?: string } {
  const yigin: Array<{ tip: "(" | "{"; ad?: string }> = [];
  // "(" öncesindeki tanımlayıcı = imza sahibi tip (F5-A01 şema-farkındalık)
  const acilisSahibi = (m: string, parIdx: number): string | undefined => {
    let j = parIdx - 1;
    while (j >= 0 && /\s/.test(m[j])) j--;
    const son = j;
    while (j >= 0 && /[\p{L}\p{N}_]/u.test(m[j])) j--;
    const ad = m.slice(j + 1, son + 1);
    return ad || undefined;
  };
  let i = 0;
  while (i < metin.length) {
    const c = metin[i];
    if (c === '"') { // dizgi atla
      i++;
      while (i < metin.length && metin[i] !== '"') { if (metin[i] === "\\") i++; i++; }
      i++;
      continue;
    }
    if (c === "/" && metin[i + 1] === "/") { while (i < metin.length && metin[i] !== "\n") i++; continue; }
    if (c === "/" && metin[i + 1] === "*") { i += 2; while (i < metin.length && !(metin[i] === "*" && metin[i + 1] === "/")) i++; i += 2; continue; }
    if (c === "(") { yigin.push({ tip: "(", ad: acilisSahibi(metin, i) }); i++; continue; }
    if (c === "{") { yigin.push({ tip: "{", ad: sahipTipAdi(metin, i) }); i++; continue; }
    if (c === ")" || c === "}") { yigin.pop(); i++; continue; }
    i++;
  }
  const ust = yigin[yigin.length - 1];
  if (!ust) return { tur: "gövde" };
  if (ust.tip === "(") return { tur: "parametre", ebeveyn: ust.ad };
  return { tur: "gövde", ebeveyn: ust.ad };
}

// "{" den önce "Ad( ... )" varsa gövdenin sahip tip adını bulur (harita ise undefined).
function sahipTipAdi(metin: string, susIdx: number): string | undefined {
  let j = susIdx - 1;
  while (j >= 0 && /\s/.test(metin[j])) j--;
  if (metin[j] !== ")") return undefined; // widget gövdesi değil (harita vb.)
  let derinlik = 0;
  while (j >= 0) {
    if (metin[j] === ")") derinlik++;
    else if (metin[j] === "(") { derinlik--; if (derinlik === 0) break; }
    j--;
  }
  j--; // "(" öncesi
  while (j >= 0 && /\s/.test(metin[j])) j--;
  const son = j;
  while (j >= 0 && /[\p{L}\p{N}_]/u.test(metin[j])) j--;
  const ad = metin.slice(j + 1, son + 1);
  return ad || undefined;
}

// ── öneri üreticiler ─────────────────────────────────────────────────────────

/** EMJ-A03: önerinin emoji eşdeğerini işler — detay her yüzde görünür (öğretir);
 *  belge emoji yüzündeyse EKLENEN metin de emoji olur (yazım yüzü korunur). */
function emojiEsdegerIsle(it: vscode.CompletionItem, ad: string, emojiYuz: boolean, emojiEkleme?: string, kisaSatir = false): void {
  const emoji = emojiKarsiligi(ad);
  if (!emoji) return;
  // Kısa satırda eşdeğer yan pencereye iner. / In a short row the emoji spelling moves to the side panel.
  if (!kisaSatir) it.detail = emojiEsdegerDetayi(it.detail, emoji);
  else if (it.documentation instanceof vscode.MarkdownString) it.documentation = new vscode.MarkdownString(it.documentation.value + emojiIpucuSatiri(emoji));
  if (emojiYuz && emojiEkleme !== undefined) it.insertText = new vscode.SnippetString(emojiEkleme);
}

/** Kalıplar; gövdesi yan pencerede okunur. / Snippets; the side panel shows the body. */
function snippetItems(v: Voice): vscode.CompletionItem[] {
  return SNIPPETS[v.file].map((s) => {
    const it = new vscode.CompletionItem(s.prefix, vscode.CompletionItemKind.Snippet);
    it.detail = s.description[v.reader];
    it.documentation = new vscode.MarkdownString("```sarmal\n" + s.body.replace(/\$\{\d+:([^}]*)\}|\$\d+/gu, (_all, text?: string) => text ?? "") + "\n```");
    it.insertText = new vscode.SnippetString(s.body);
    it.sortText = "3_" + s.prefix;
    return it;
  });
}

function tipOnerileri(
  snf: Siniflama, ebeveyn: string | undefined, emojiYuz: boolean, ses: Voice,
): vscode.CompletionItem[] {
  let izinli: string[] = [];
  if (ebeveyn) {
    izinli = snf.izinliSarma[ebeveyn] ?? [];
    if (snf.yuzeyKurali.duzen.includes(ebeveyn)) izinli = [...snf.yuzeyKurali.duzen, ...snf.yuzeyKurali.yaprak];
  }
  const izinliSet = new Set(izinli);
  const items: vscode.CompletionItem[] = [];

  for (const t of snf.widgetTipleri) {
    // Öneri etiketi dosyaya yazılacak adın kendisidir; açıklama okuyanın dilinde konuşur.
    // The label is the name that goes into the file; the explanation speaks the reader's language.
    const yazilan = wordFor(t.ad, "type", ses.file);
    const it = new vscode.CompletionItem(yazilan, vscode.CompletionItemKind.Class);
    const simge = simgeSec(snf, t.ad, t.aile);
    const ne = sozlukDuzYazisi("widgetNe", t.ad, t.ne, ses.reader, ses.file === "en" ? "ceviri" : "kaynak");
    const satir = ses.reader === "en" ? typeRow(t.ad, simge ?? "") : undefined;
    const yerTutucu = ses.file === "en" ? "ID" : "KOD";
    it.detail = satir ?? tipTamamlamaDetayi(simge ?? "", t.aile, ne);
    const belge = tipTamamlamaBelgesi(simge ?? "", yazilan, t.aile, ne);
    it.documentation = new vscode.MarkdownString(turkishOnly(ses) ? belge : namesInLanguage(belge, ses.file));
    it.insertText = new vscode.SnippetString(`${yazilan}( ${wordFor("kod", "field", ses.file)}: \${1:${yerTutucu}} )`);
    findByBothNames(it, t.ad, "type", ses);
    emojiEsdegerIsle(it, t.ad, emojiYuz, `${emojiKarsiligi(t.ad)}( ${emojiKarsiligi("kod")}: \${1:${yerTutucu}} )`, !!satir);
    if (izinliSet.has(t.ad)) { it.sortText = "0_" + yazilan; it.preselect = true; }
    else { it.sortText = "1_" + yazilan; }
    items.push(it);
  }
  for (const k of ["çağır", "Tip", "Kural"]) {
    const yazilan = wordFor(k, "keyword", ses.file);
    const it = new vscode.CompletionItem(yazilan, vscode.CompletionItemKind.Keyword);
    findByBothNames(it, k, "keyword", ses);
    it.sortText = "2_" + yazilan;
    items.push(it);
  }
  return items;
}

const ORTAK_PARAM_ADLARI = [
  "kod", "ad", "ne", "aile", "içerir", "renk", "her", "görünür", "boşsa",
  "rota", "yetki", "yol", "metod",
] as const;

const KOD_ALANI = new RegExp(String.raw`\b${spellings("field", ["kod"])}:\s*([\p{Lu}][\p{Lu}\p{N}-]*)`, "gu");

/** Belgedeki tüm `kod: X` bildirimlerini akış hedefi olarak önerir (DIL-1.4). */
function kodOnerileri(doc: vscode.TextDocument, ses: Voice): vscode.CompletionItem[] {
  const kodlar = new Set<string>();
  for (const es of doc.getText().matchAll(KOD_ALANI)) {
    kodlar.add(es[1]);
  }
  return [...kodlar].sort().map((k) => {
    const it = new vscode.CompletionItem(k, vscode.CompletionItemKind.Reference);
    it.detail = documentIdDetail(ses.file);
    return it;
  });
}

// ── F9-A04 · değer önerileri KANONDAN (çift-kayıt bitti): enum'lar artık
// kayit.json semalar[tip].enum + ortakEnum'da yaşar; tamamlama oradan okur.
// İnce yedek: anahtar KANONLA AYNI olmak zorunda (④-B9: farklı anahtar = ikinci
// gerçek). KRR-MUT-6: metod (kanon semalar.Uç.enum.metod ile birebir).
const YEDEK_ENUM: Record<string, string[]> = {
  "metod": ["GET", "POST", "PUT", "DELETE"],
};

function degerOnerileri(
  snf: Siniflama, param: string, tip: string | undefined, emojiYuz: boolean, ses: Voice,
): vscode.CompletionItem[] {
  const kume =
    (tip ? snf.semalar?.[tip]?.enum?.[param] : undefined) ??   // tip-özel kanon
    snf.ortakEnum?.[param] ??                                   // herhangi-düğüm kanonu
    YEDEK_ENUM[param] ?? [];
  return kume.map((d, i) => {
    const yazilan = wordFor(d, "value", ses.file, param);
    const it = new vscode.CompletionItem(yazilan, vscode.CompletionItemKind.EnumMember);
    it.sortText = String(i).padStart(2, "0");
    const satir = ses.reader === "en" ? valueRow(d, param) : undefined;
    if (satir) it.detail = satir;
    else if (param === "yetki" && ses.reader === "en" && snf.yetkiSozlugu?.[d]) it.detail = accessRow(d, snf.yetkiSozlugu[d]);
    else if (param === "yetki") it.detail = ses.reader === "tr"
      ? (snf.yetkiSozlugu?.[d] ?? TAMAMLAMA_METINLERI.yetkiKademesi)
      : TAMAMLAMA_METINLERI.yetkiKademesi;
    else it.detail = ses.reader === "tr"
      ? enumDegeriDetayi(wordFor(param, "field", ses.file), tip && wordFor(tip, "type", ses.file))
      : `value of ${wordFor(param, "field", ses.file)}`;
    if (ses.reader === "en") it.documentation = new vscode.MarkdownString(
      `**${yazilan}** — value of \`${wordFor(param, "field", ses.file)}\`\n\nValues: ${valueList(param, kume, ses.file)}`);
    findByBothNames(it, d, "value", ses, param);
    emojiEsdegerIsle(it, d, emojiYuz, emojiKarsiligi(d) ?? yazilan, ses.reader === "en");   // durum değerleri: ⏳ 🔨 🏁 ⛔
    it.preselect = i === 0;
    return it;
  });
}

/** Yetki kademesinin kısa satırı: açıklamanın parantezden önceki kısmı. / Short row of an access tier: the text before the bracket. */
function accessRow(tier: string, turkish: string): string {
  return sozlukDuzYazisi("yetkiNe", tier, turkish, "en", "ceviri").split(" (")[0];
}

/** Palet kategorisinin İngilizcesi. / English names of the palette categories. */
const PALETTE_CATEGORY: Readonly<Record<string, string>> = {
  onyuz: "frontend", yerlesim: "layout", metin: "text", girdi: "input", düğme: "button", bilesen: "component", kaydirma: "scrolling",
  varliklar: "assets", asenkron: "async", etkilesim: "interaction", boyama: "painting", "animasyon-widget": "animation", cupertino: "iOS",
  parametreler: "parameters", efektler: "effects", animasyonlar: "animation", arkayuz: "backend", veri: "data", mantik: "logic", matematik: "math",
  "uc-tanimi": "endpoint", "istek-yanit": "request and response", altyapi: "infrastructure",
};

/**
 * Tasarım sözlüğünün kavramları Türkçedir; İngilizce dosyaya bileşen adının sözcükleri yazılır (`TabBar` → `tab-bar`).
 * The concepts of the design dictionary are Turkish; an English file gets the words of the component name.
 */
function paletteWord(component: string | undefined): string | undefined {
  const name = /^[A-Z][A-Za-z]+/u.exec(component ?? "")?.[0];
  return name?.replace(/(?<=[a-z])(?=[A-Z])/gu, "-").toLowerCase();
}

/**
 * TAS-A01/C01 · İFADE PALETİ önerileri (rijit enum DEĞİL — motor doğrulamaz):
 *   • `stil:` → Tema tipografi ROLLERİ (kanon temaRolleri.tipografi — token-rol sözleşmesi);
 *   • yüzey-ailesi widget bağlamında HERHANGİ değer → tasarım sözlüğü kavramları
 *     (272 kavram · kategori + kanonik flutter eşlemesiyle, düşük öncelik).
 * Sözlük yoksa (dış proje) palet sessizce kapanır.
 */
function paletOnerileri(snf: Siniflama, doc: vscode.TextDocument, param: string, tip: string | undefined, ses: Voice): vscode.CompletionItem[] {
  const items: vscode.CompletionItem[] = [];
  const yuzeyMi = !!tip && (snf.widgetTipleri.some((t) => t.ad === tip && t.aile === "yuzey") ||
    snf.yuzeyKurali.duzen.includes(tip) || snf.yuzeyKurali.yaprak.includes(tip));

  // ① Tema rolleri — stil: (tipografi) · renk-rolü paletleri (temaRolleri kanonu)
  if (yuzeyMi && param === "stil") {
    const roller = snf.temaRolleri?.["tipografi"];
    if (Array.isArray(roller)) {
      roller.forEach((rol, i) => {
        const it = new vscode.CompletionItem(wordFor(rol, "value", ses.file, "stil"), vscode.CompletionItemKind.Value);
        findByBothNames(it, rol, "value", ses, "stil");
        it.detail = ses.reader === "en" ? "typography role" : TAMAMLAMA_METINLERI.tipografiRolu;
        it.sortText = "03_" + String(i).padStart(2, "0");
        items.push(it);
      });
    }
  }

  // ② Tasarım sözlüğü — İFADE PALETİ (öneri listesi; kayıplı özet/kafes değil)
  if (yuzeyMi) {
    const yazilanlar = new Set<string>();
    for (const o of ifadePaletiCikar(sozlukBul(doc))) {
      const kavram = ses.file === "en" ? paletteWord(o.es) : o.kavram;
      if (kavram === undefined || (ses.file === "en" && yazilanlar.has(kavram))) continue;
      yazilanlar.add(kavram);
      const kategori = ses.reader === "en" ? o.kategori.split(" · ").map((k) => PALETTE_CATEGORY[k] ?? k).join(" · ") : o.kategori;
      const it = new vscode.CompletionItem(kavram, vscode.CompletionItemKind.Text);
      it.detail = ses.reader === "en" ? `design word · ${kategori}` : ifadePaletiDetayi(kategori, o.es);
      it.documentation = new vscode.MarkdownString(ifadePaletiBelgesi(kavram, kategori));
      it.sortText = "9_" + kavram;
      items.push(it);
    }
  }
  return items;
}

/** Şema alan adını temizler: "tür (apex|yönetici|uzman)" → "tür". */
function alanAdi(ham: string): string {
  return ham.split(" ")[0].split("(")[0];
}

function paramOnerileri(
  snf: Siniflama, tip: string | undefined, emojiYuz: boolean, ses: Voice,
): vscode.CompletionItem[] {
  const items: vscode.CompletionItem[] = [];
  const ingilizce = ses.reader === "en";
  /** Etiket, eklenen metin, sıra ve öteki dilden bulunma: üç kaynağın ortak kısmı. / What all three sources share. */
  const kur = (ad: string, tur: vscode.CompletionItemKind, sira: string): vscode.CompletionItem => {
    const yazilan = wordFor(ad, "field", ses.file);
    const it = new vscode.CompletionItem(yazilan, tur);
    it.insertText = new vscode.SnippetString(`${yazilan}: `);
    it.sortText = sira + yazilan;
    findByBothNames(it, ad, "field", ses);
    return it;
  };

  // F5-A01: içinde bulunulan TİPİN şeması ÖNCE — ★ zorunlu, ◇ birindenBiri, opsiyonel
  const sema = tip ? snf.semalar?.[tip] : undefined;
  if (sema) {
    const eklenen = new Set<string>();
    const ekle = (ham: string, rozet: string, sira: string): void => {
      const ad = alanAdi(ham);
      if (!ad || eklenen.has(ad)) return;
      eklenen.add(ad);
      const it = kur(ad, vscode.CompletionItemKind.Field, sira);
      const satir = ingilizce ? fieldRow(ad, rozet) : undefined;
      it.detail = satir ?? semaAlaniDetayi(rozet, tip ? wordFor(tip, "type", ses.file) : "", schemaFieldLabel(ham, ad, "tr", ses.file));
      if (satir) it.documentation = new vscode.MarkdownString(fieldPanel(ham, ad, tip, rozet, sema.enum?.[ad] ?? [], ses.file));
      emojiEsdegerIsle(it, ad, emojiYuz, `${emojiKarsiligi(ad)}: `, !!satir);
      it.preselect = rozet === "★";
      items.push(it);
    };
    for (const z of sema.zorunlu ?? []) ekle(z, "★", "00_");
    for (const grup of sema.birindenBiri ?? []) for (const a of grup) ekle(a, "◇", "01_");
    for (const o of sema.opsiyonel ?? []) ekle(o, "·", "02_");
  }
  for (const ad of ORTAK_PARAM_ADLARI) {
    // Sözlükte İngilizcesi olmayan ad İngilizce dosyaya önerilmez. / A name without an English word is not offered in an English file.
    if (ses.file === "en" && canonicalOf(ad, "field") === undefined) continue;
    if (items.some((x) => x.label === wordFor(ad, "field", ses.file))) continue;   // şema önerisi öncelikli
    const it = kur(ad, vscode.CompletionItemKind.Field, "1_");
    const satir = ingilizce ? fieldRow(ad) : undefined;
    const uzun = TAMAMLAMA_ORTAK_PARAMETRELERI[ad](ses.file);
    it.detail = satir ?? (turkishOnly(ses) ? uzun : namesInLanguage(uzun, ses.file, ad));
    if (satir) it.documentation = new vscode.MarkdownString(fieldPanel(ad, ad, undefined, "", [], ses.file));
    emojiEsdegerIsle(it, ad, emojiYuz, `${emojiKarsiligi(ad)}: `, !!satir);
    items.push(it);
  }
  for (const k of snf.kenarTipleri) {
    const it = kur(k.ad, vscode.CompletionItemKind.Property, "2_");
    const ne = sozlukDuzYazisi("kenarNe", k.ad, k.ne, ses.reader, ses.file === "en" ? "ceviri" : "kaynak");
    const satir = ingilizce ? fieldRow(k.ad) : undefined;
    it.detail = satir ?? kenarTamamlamaDetayi(ne);
    const belge = kenarTamamlamaBelgesi(wordFor(k.ad, "field", ses.file), ne);
    it.documentation = new vscode.MarkdownString(turkishOnly(ses) ? belge : namesInLanguage(belge, ses.file, k.ad));
    emojiEsdegerIsle(it, k.ad, emojiYuz, `${emojiKarsiligi(k.ad)}: `, !!satir);
    items.push(it);
  }
  return items;
}
