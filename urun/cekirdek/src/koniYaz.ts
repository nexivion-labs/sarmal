// ═══════════════════════════════════════════════════════════════════════════
// koniYaz.ts — ✍️ runtime→plan geri-yazımı (STR-4 · HALKA-SENK-A05)
//
//   Bir ŞEF koşusu bitince kararı Adım'ın .sar'ına KALICI yazar: `durum:`
//   (mühür→ tamamlandı|bloklu) + `koşu: Koşum(...)` kaydı (kosumYaz). Hedefli
//   STRING-SPLICE — AST yeniden-yazımı YOK (yorumlar/biçim korunur, STR-4).
//   Quote-güvenli zemin: deger-yaz (EKL-F9-A09). Her adım FAIL-SAFE: konum
//   bayat / koşu çok-satırlı / re-parse kırık → DOSYAYA DOKUNULMAZ (sebep döner).
//   Yalnız --yaz bayrağıyla çağrılır (çekirdek varsayılan salt-okuma; STR-3
//   Spec≠Runtime — tek-yönlü besleme, denetle sözleşmesi bozulmaz).
//
//   DİL (IKD-DIL-A04): yazılan her sözcük dosyanın dilindedir; değiştirilecek değerin uzunluğu
//   dosyadaki yazımdan ölçülür. Yeni alan koddan sonra yazılır.
//   LANGUAGE: every written word is in the language of the file and the length of a replaced value
//   is measured with the word of the file. A new field goes after the id.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync, writeFileSync, mkdirSync, rmdirSync } from "node:fs";
import { dirname } from "node:path";
import { belirtecle, SozDizimHatasi } from "./belirtec.ts";
import { ayristir } from "./ayristirici.ts";
import type { Deger, Dugum, Param, Program } from "./sozdizim.ts";
import { degerBicimle, satirdaDegerDegistir } from "./deger-yaz.ts";
import { nameAsInFile } from "./message-names.ts";
import { sourceLanguage } from "./file-language.ts";
import { projectLanguage } from "./project-language.ts";
import { columnMap } from "./translate-text.ts";
import { canonicalOf, wordFor, writtenForm } from "./vocabulary.ts";
import type { Lang } from "./vocabulary.ts";
import { kosumYaz } from "./dongu.ts";
import type { DonguSonuç } from "./dongu.ts";
import { closingEvidence, gecisSinifla, hasWords, yasakGecisMesaji, type DurumGecisleri } from "./durum.ts";   // TUR-2: yaz-anında RED
import type { ClosingRecord } from "./step-closing.ts";

/** Mühür → plan durumu (STR-4 · YAS-4.2): VERIFIED→tamamlandı · COMPLETED→doğrulanmamış
 *  (iş teslim, bağımsız kanıt yok — plan yüzeyi dürüst konuşur) · BLOCKED→bloklu.
 *  Kanıtlı terfi (doğrulanmamış→tamamlandı) YALNIZ bu yoldan gelir: VERIFIED mührü
 *  kanıt-ekseni turu gereği zaten koşum-sicili kanıtı taşır. */
export function muhurDurum(mühür: DonguSonuç["mühür"]): "tamamlandı" | "doğrulanmamış" | "bloklu" {
  return mühür === "BLOCKED" ? "bloklu" : mühür === "VERIFIED" ? "tamamlandı" : "doğrulanmamış";
}

// ── YAZMA KİLİDİ (SENK-A05 · lig uzlaşısı: TEK-YAZAR) ────────────────────────
//    Aynı .sar'a eşzamanlı yazım (CLI koşusu ∥ eklenti durum-yayını IZLE-A02)
//    SERİLEŞTİRİLİR: mkdir atomikliği kilittir — dizin varsa başka yazar aktif.
//    Bu, .sar-yazımının TEK kilit mekanizmasıdır; IZLE-A02 de buradan geçer.

/** Senkron bekleme (busy-wait yok — Atomics.wait gerçek uyku). */
function bekle(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Dosya-yazma kilidini al: başarıda BIRAKICI fonksiyon döner, ~2sn içinde
 * alınamazsa null (çağıran fail-safe davranır — yazmaz, sebep raporlar).
 */
export function yazmaKilidiAl(dosyaYolu: string): (() => void) | null {
  const kilit = dosyaYolu + ".sarmal-kilit";
  for (let deneme = 0; deneme < 40; deneme++) {   // 40 × 50ms ≈ 2sn
    try {
      mkdirSync(kilit);
      return () => { try { rmdirSync(kilit); } catch { /* zaten bırakılmış */ } };
    } catch { bekle(50); }
  }
  return null;
}

export interface GeriYazSonuc {
  yazildi: boolean;
  sebep?: string;    // yazılamadıysa neden (fail-safe görünür — sessiz düşme yok)
}

/**
 * Yazım reddinin sebepleri, iki dilde; adlar asıl yazımla durur, `refusal` dosyanın diline çevirir.
 * Why nothing was written, in both languages; the names are canonical and `refusal` gives them the language of the file.
 */
const REASONS = {
  lockedWaited: ["yazma kilidi alınamadı — başka yazar aktif (2sn bekledi, fail-safe: dokunulmadı)", "the write lock could not be taken because another writer is active (waited 2 s; nothing was written)"],
  locked: ["yazma kilidi alınamadı — başka yazar aktif (fail-safe)", "the write lock could not be taken because another writer is active"],
  unreadable: ["dosya okunamadı: {}", "the file could not be read: {}"],
  noStep: ["{} kodlu Adım dosyada yok", "the file has no Adım with the KOD {}"],
  runOpen: ["mevcut koşu kaydı tek satırda kapanmıyor — dokunulmadı (fail-safe)", "the existing `koşu:` record does not close on its own line; nothing was written"],
  noPlace: ["Adım açılışında güvenli bir yer bulunamadı — dokunulmadı", "there is no safe place for the new field in the Adım; nothing was written"],
  parse: ["parse: {}", "the file does not parse: {}"],
  runBroke: ["koşu yazımı Adım'ı bozdu — geri alındı (yazılmadı)", "the `koşu:` record would break the Adım; nothing was written"],
  stale: ["durum konumu bayat — dokunulmadı (fail-safe)", "the place of the `durum:` field has changed in the meantime; nothing was written"],
  reparse: ["re-parse (koşu sonrası): {} — yazılmadı", "with the `koşu:` record the file would not parse: {}; nothing was written"],
  unverified: ["guard: yazım sonucu doğrulanamadı — dosyaya yazılmadı", "the result could not be verified; nothing was written"],
  statusUnverified: ["guard: durum yazımı doğrulanamadı — yazılmadı", "the new `durum:` could not be verified; nothing was written"],
  stepBroke: ["guard: yazım Adım'ı bozdu — yazılmadı", "the change would break the Adım; nothing was written"],
  noProof: ["Adım kanıtsız kapanmaz: `durum:` bu değeri ancak sınamalar geçtiğinde ya da yazılı gerekçeyle alır — yazılmadı", "the Adım cannot be closed without proof: its `durum:` gets this value only when its tests pass or a written reason is given; nothing was written"],
  fileBroke: ["guard: yazım .sar'ı bozuyordu — yazılmadı ({})", "the change would break the .sar file; nothing was written ({})"],
} as const satisfies Record<string, readonly [string, string]>;

/** Yazılmadı: sebep okuyanın dilinde. `detail` bir kod ya da bir hatadır. / Not written: the reason in the language of the reader. `detail` is a code or an error. */
function refusal(reader: Lang, file: Lang, reason: keyof typeof REASONS, detail?: unknown): GeriYazSonuc {
  const text = nameAsInFile(REASONS[reason][reader === "en" ? 1 : 0], reader, file);
  const shown = detail instanceof SozDizimHatasi && reader === "en" ? detail.ingilizceMesaj : detail instanceof Error ? detail.message : `'${String(detail)}'`;
  return { yazildi: false, sebep: text.replace("{}", () => shown) };
}

interface AdimKonum { program: Program; dugum: Dugum; kodP: Param; durumP?: Param; kosuP?: Param }

/** Kaynakta `kod: adimKod` taşıyan Adım'ı ve durum/koşu parametrelerini bulur (saf). */
function adimBul(kaynak: string, adimKod: string): AdimKonum | null {
  const program = ayristir(belirtecle(kaynak));
  let bulunan: AdimKonum | null = null;
  const gez = (d: Dugum): void => {
    if (bulunan) return;
    if (d.tur === "widget" && d.ad === "Adım") {
      const kodP = d.parametreler.find((p) => p.ad === "kod");
      if (kodP?.deger.metin === adimKod) {
        const tum = [...d.parametreler, ...d.ozellikler];
        bulunan = {
          program,
          dugum: d,
          kodP,
          durumP: tum.find((p) => p.ad === "durum"),
          kosuP: tum.find((p) => p.ad === "koşu"),
        };
        return;
      }
    }
    for (const c of d.cocuklar) gez(c);
  };
  for (const b of program.bildirimler) gez(b);
  return bulunan;
}

/** Satırda `bas`tan başlayan `(`'nin AYNI satırdaki dengeli kapanışını bulur (-1 = yok). */
function parenKapat(satir: string, bas: number): number {
  let derinlik = 0;
  for (let i = bas; i < satir.length; i++) {
    if (satir[i] === "(") derinlik++;
    else if (satir[i] === ")" && --derinlik === 0) return i;
  }
  return -1;
}

/** Dosyanın dili; dosya söylemiyorsa projenin dili. Klasörler yalnız o zaman okunur. / The file's language, else the project's; folders are read only then. */
function languageOf(program: Program, path: string): Lang {
  return program.language ?? projectLanguage(dirname(path));
}

/** NFC sütununu satırın kendisine taşır; ayrık yazılmış harf (NFD) sütunu kaydırır. / From an NFC column to the line as it is stored. */
function rawColumn(line: string): (column: number) => number {
  return line === line.normalize("NFC") ? (column) => column : columnMap(line);
}

/** `durum:` değerini dosyanın dilindeki sözcükle değiştirir; konum bayatsa null. / Replaces the status with the word of the file's language. */
function replaceStatus(source: string, status: Param, canonical: string, lang: Lang): string | null {
  const lines = source.split("\n"), row = status.deger.satir - 1, line = lines[row]!;
  const at = rawColumn(line), from = status.deger.sutun - 1;
  const start = at(from), length = at(from + writtenForm(status.deger).length) - start;
  const next = satirdaDegerDegistir(line, start + 1, length, wordFor(canonical, "value", lang, "durum"));
  if (next === null) return null;
  lines[row] = next;
  return lines.join("\n");
}

/**
 * Yeni bir parametreyi verilen parametrenin ardına yazar. O parametre kendi satırındaysa yeni alan da kendi satırını
 * alır ve değeri aynı sütunda başlar; değilse aynı satırda devam eder. Yer bulunamazsa null.
 * Writes a new parameter after the given one. When that one has a line of its own, the new field gets its own line too,
 * with the value in the same column; otherwise it continues on the same line. Null when there is no safe place.
 */
function insertAfter(source: string, node: Dugum, before: Param, name: string, value: string): string | null {
  const tokens = belirtecle(source), lines = source.split("\n");
  let i = tokens.findIndex((t) => t.satir === before.deger.satir && t.sutun === before.deger.sutun);
  if (i < 0) return null;
  for (let depth = 0; i < tokens.length; i++) {
    const kind = tokens[i]!.tur;
    if (depth === 0 && (kind === "virgül" || kind === "parenKapa")) break;
    if (kind === "parenAç" || kind === "köşeAç" || kind === "süsAç") depth++;
    else if (kind === "parenKapa" || kind === "köşeKapa" || kind === "süsKapa") depth--;
  }
  const end = tokens[i];
  if (!end) return null;
  const row = end.satir - 1, line = lines[row]!, column = rawColumn(line)(end.sutun - 1);
  if (end.tur === "virgül") {
    const rest = line.slice(column + 1).trim(), indent = line.slice(0, rawColumn(line)(before.sutun - 1));
    if (before.satir === end.satir && before.deger.satir === end.satir && indent.trim() === "" && (rest === "" || rest.startsWith("//"))) {
      // Değerler bir sütundaysa yeni değer de orada başlar. / When the values stand in a column, the new one starts there too.
      const spaces = (p: Param): number => p.deger.satir === p.satir ? p.deger.sutun - p.sutun - writtenForm(p).length - 1 : 0;
      const inColumn = node.parametreler.some((p) => p.sutun === before.sutun && spaces(p) > 1);
      const pad = inColumn ? Math.max(1, writtenForm(before).length + spaces(before) - name.length) : 1;
      lines.splice(row + 1, 0, `${indent}${name}:${" ".repeat(pad)}${value},${line.endsWith("\r") ? "\r" : ""}`);
    } else lines[row] = `${line.slice(0, column + 1)} ${name}: ${value},${line.slice(column + 1)}`;
    return lines.join("\n");
  }
  // Son parametre: kapanıştan önceki son yazının ardına. / The last parameter: after the last text before the closing sign.
  const head = [...lines.slice(0, row), line.slice(0, column)].join("\n"), kept = head.trimEnd();
  // Değer ile kapanış arasında yorum varsa alan değerin hemen ardına girer; yoksa yorumun içinde kaybolurdu.
  // With a comment between the value and the closing sign the field goes right behind the value, or it would vanish in the comment.
  const value_ = valueRange(source, before.deger);
  if (value_ && value_.end < kept.length) return `${source.slice(0, value_.end)}, ${name}: ${value}${source.slice(value_.end)}`;
  return `${kept}, ${name}: ${value}${head.slice(kept.length)}${[line.slice(column), ...lines.slice(row + 1)].join("\n")}`;
}

/** Durumu değiştirir; hiç yazılmamışsa koddan sonra ekler. / Replaces the status, or inserts it after the id when it is missing. */
function durumYerlestir(kaynak: string, bul: AdimKonum, durum: string, lang: Lang): string | null {
  return bul.durumP
    ? replaceStatus(kaynak, bul.durumP, durum, lang)
    : insertAfter(kaynak, bul.dugum, bul.kodP, wordFor("durum", "field", lang), degerBicimle(wordFor(durum, "value", lang, "durum")));
}

/**
 * Koşu sonucunu Adım'ın .sar dosyasına geri yazar: `durum:` güncellenir/eklenir +
 * `koşu: Koşum(...)` kaydı değiştirilir/eklenir (son koşu kazanır — tek kayıt).
 * Her aşama arasında TAZE parse (konum kayması imkânsız); sonda re-parse guard +
 * davranışsal doğrulama — geçemezse dosya YAZILMAZ.
 */
export function adimGeriYaz(
  dosyaYolu: string,
  adimKod: string,
  sonuç: DonguSonuç,
  ek?: { tarih?: string; model?: string },
  reader: Lang = "tr",
): GeriYazSonuc {
  // ── ⓪ YAZMA KİLİDİ (SENK-A05): oku-değiştir-yaz bütünü tek-yazar korumasında ──
  const birak = yazmaKilidiAl(dosyaYolu);
  if (!birak) return refusal(reader, "tr", "lockedWaited");
  try {
    return kilitAltindaGeriYaz(dosyaYolu, adimKod, sonuç, ek, reader);
  } finally {
    birak();
  }
}

function kilitAltindaGeriYaz(
  dosyaYolu: string,
  adimKod: string,
  sonuç: DonguSonuç,
  ek: { tarih?: string; model?: string } | undefined,
  reader: Lang,
): GeriYazSonuc {
  let kaynak: string, lang: Lang = "tr";
  try { kaynak = readFileSync(dosyaYolu, "utf8"); }
  catch (e) { return refusal(reader, lang, "unreadable", e); }

  const yeniDurum = muhurDurum(sonuç.mühür);

  // ── ① koşu kaydı: varsa DEĞİŞTİR (son koşu kazanır), yoksa durumun ya da kodun ardına EKLE ──
  try {
    const bul = adimBul(kaynak, adimKod);
    if (!bul) return refusal(reader, sourceLanguage(kaynak, projectLanguage(dirname(dosyaYolu))), "noStep", adimKod);
    lang = languageOf(bul.program, dosyaYolu);
    const parca = kosumYaz(sonuç, ek, lang);
    if (bul.kosuP) {
      const satirlar = kaynak.split("\n");
      const s = bul.kosuP.satir - 1;
      const satir = satirlar[s];
      const adBas = rawColumn(satir)(bul.kosuP.sutun - 1);
      const ac = satir.indexOf("(", adBas);
      const kapa = ac < 0 ? -1 : parenKapat(satir, ac);
      if (kapa < 0) return refusal(reader, lang, "runOpen");
      satirlar[s] = satir.slice(0, adBas) + parca + satir.slice(kapa + 1);
      kaynak = satirlar.join("\n");
    } else {
      const once = bul.durumP && bul.dugum.parametreler.includes(bul.durumP) ? bul.durumP : bul.kodP;
      const ayrac = parca.indexOf(": ");
      const yeni = insertAfter(kaynak, bul.dugum, once, parca.slice(0, ayrac), parca.slice(ayrac + 2));
      if (yeni === null) return refusal(reader, lang, "noPlace");
      kaynak = yeni;
    }
  } catch (e) { return refusal(reader, lang, "parse", e); }

  // ── ② durum: TAZE parse ile güncelle/ekle (① konumları kaydırmış olabilir) ──
  try {
    const bul = adimBul(kaynak, adimKod);
    if (!bul) return refusal(reader, lang, "runBroke");
    const yeni = durumYerlestir(kaynak, bul, yeniDurum, lang);
    if (yeni === null) return refusal(reader, lang, "stale");
    kaynak = yeni;
  } catch (e) { return refusal(reader, lang, "reparse", e); }

  // ── ③ re-parse guard + DAVRANIŞSAL doğrulama (VARLIK≠DOĞRULUK) — sonra yaz ──
  try {
    const dogrulama = adimBul(kaynak, adimKod);
    if (dogrulama?.durumP?.deger.metin !== yeniDurum || !dogrulama.kosuP) {
      return refusal(reader, lang, "unverified");
    }
  } catch (e) { return refusal(reader, lang, "fileBroke", e); }

  writeFileSync(dosyaYolu, kaynak);
  return { yazildi: true };
}

/**
 * Canlı durum yayını (HALKA-IZLE-A02 · saf-olmayan kabuk yardımcısı): Adım'ın
 * yalnız `durum:` alanını kilit altında yazar — koşu BAŞLARKEN 'geliştirmede',
 * panel FileSystemWatcher'ı satırı ANLIK yansıtır. Koşu SONU durumunu
 * adimGeriYaz yazar (tamamlandı/bloklu — geri-alınabilirlik oradan).
 * AYNI kilit mekanizması (yazmaKilidiAl) — SENK-A05 ile TEK-YAZAR garantisi.
 * Durum iki dilde de verilebilir; dosyaya dosyanın dilindeki sözcük yazılır.
 * The status may be given in either language; the file gets the word of its own language.
 * `reader`: ret sebebinin dili. / the language of the reason when nothing is written.
 * `closing`: kapının verdiği kayıt (step-closing.ts). `tamamlandı` onsuz yazılmaz; onunla koşu kaydı da yazılır.
 * `closing`: the record of the gate (step-closing.ts). `done` is not written without it; with it the run record is written too.
 */
export function adimDurumYaz(dosyaYolu: string, adimKod: string, durumSozu: string, gecisler?: DurumGecisleri, reader: Lang = "tr", closing?: ClosingRecord): GeriYazSonuc {
  const durum = canonicalOf(durumSozu, "value", "durum", "Adım") ?? durumSozu;
  const birak = yazmaKilidiAl(dosyaYolu);
  if (!birak) return refusal(reader, "tr", "locked");
  try {
    let kaynak: string, lang: Lang = "tr", bul: AdimKonum | null;
    try { kaynak = readFileSync(dosyaYolu, "utf8"); }
    catch (e) { return refusal(reader, lang, "unreadable", e); }
    try { bul = adimBul(kaynak, adimKod); } catch (e) { return refusal(reader, lang, "parse", e); }
    if (!bul) return refusal(reader, sourceLanguage(kaynak, projectLanguage(dirname(dosyaYolu))), "noStep", adimKod);
    lang = languageOf(bul.program, dosyaYolu);
    // ── TUR-2 DURUM MAKİNESİ (Founder kilidi): yasak geçiş YAZ-ANINDA reddedilir —
    //    bloklu→tamamlandı üç yazıcının hiçbirinden geçemez (MCP bu kapıdan geçer).
    const eskiDurum = bul.durumP?.deger.metin;
    if (gecisSinifla(eskiDurum, durum, gecisler) === "yasak") {
      return { yazildi: false, sebep: yasakGecisMesaji(eskiDurum!, durum, adimKod, reader, lang) };
    }
    // Kanıtsız kapanış en alt katmanda durur; aynı değere yazım ve geri alma serbesttir. / Closing without proof stops here, in the lowest layer.
    if (durum === "tamamlandı" && eskiDurum !== durum) {
      if (!closing) return refusal(reader, lang, "noProof");
      const closed = closedSource(kaynak, dosyaYolu, adimKod, closing, reader);
      if ("sebep" in closed) return { yazildi: false, sebep: closed.sebep };
      writeFileSync(dosyaYolu, closed.text);
      return { yazildi: true };
    }
    const yeniKaynak = durumYerlestir(kaynak, bul, durum, lang);
    if (yeniKaynak === null) return refusal(reader, lang, "stale");
    // re-parse guard: yazım .sar'ı bozuyorsa DOSYAYA DOKUNULMAZ
    try {
      const dogrulama = adimBul(yeniKaynak, adimKod);
      if (dogrulama && dogrulama.durumP?.deger.metin !== durum) return refusal(reader, lang, "statusUnverified");
      if (!dogrulama) return refusal(reader, lang, "stepBroke");
    } catch (e) { return refusal(reader, lang, "fileBroke", e); }
    writeFileSync(dosyaYolu, yeniKaynak);
    return { yazildi: true };
  } finally {
    birak();
  }
}

// ── ELLE KAPANIŞ / CLOSING BY HAND ──────────────────────────────────────────

/** Ağaçtaki konumun (NFC sütunu) dosyadaki yeri. / The offset in the file of a position in the tree (NFC column). */
function offsetOf(source: string, row: number, column: number): number {
  let start = 0;
  for (let i = 1; i < row; i++) start = source.indexOf("\n", start) + 1;
  const end = source.indexOf("\n", start);
  return start + rawColumn(source.slice(start, end < 0 ? undefined : end))(column - 1);
}

/** Değerin dosyadaki aralığı, kaç satır olursa olsun; `next` ardından gelen belirtecin sırası. / The range of a value in the file, over any number of lines; `next` is the index of the token behind it. */
function valueRange(source: string, value: Deger): { start: number; end: number; next: number } | null {
  const tokens = belirtecle(source), first = tokens.findIndex((t) => t.satir === value.satir && t.sutun === value.sutun);
  if (first < 0) return null;
  const opens = (i: number): boolean => ["parenAç", "köşeAç", "süsAç"].includes(tokens[i]?.tur ?? "");
  const close = (i: number): number => {
    for (let depth = 0; i < tokens.length; i++) {
      if (opens(i)) depth++;
      else if (["parenKapa", "köşeKapa", "süsKapa"].includes(tokens[i]!.tur) && --depth === 0) return i;
    }
    return -1;
  };
  let last = first;
  for (;;) {
    if (opens(last)) last = close(last);
    else if (tokens[last]?.tur === "ad" && tokens[last + 1]?.tur === "parenAç") {
      last = close(last + 1);
      if (last >= 0 && tokens[last + 1]?.tur === "süsAç") last = close(last + 1);
    }
    if (last < 0) return null;
    // `2027-01-02` bir ifadedir: 2027, 01 ve 02 işleçle bağlanır. / A date is an expression of three numbers.
    if (!["işleç", "nokta"].includes(tokens[last + 1]?.tur ?? "")) break;
    last += 2;
  }
  const end = tokens[last];
  if (!end) return null;
  const at = offsetOf(source, end.satir, end.sutun);
  const length = (): number => {
    if (end.tur !== "metin") return offsetOf(source, end.satir, end.sutun + (end.written ?? end.deger).length + (end.tur === "anahtar" ? 1 : 0)) - at;
    if (source.startsWith('"""', at)) return source.indexOf('"""', at + 3) + 3 - at;
    let i = at + 1;
    while (i < source.length && source[i] !== '"') i += source[i] === "\\" ? 2 : 1;
    return i + 1 - at;
  };
  return { start: offsetOf(source, value.satir, value.sutun), end: at + length(), next: last + 1 };
}

/** Parametreyi virgülüyle siler; satırında yalnız o varsa satır da gider. / Removes a parameter with its comma, and its line when nothing else stands there. */
function withoutField(source: string, field: Param): string | null {
  const range = valueRange(source, field.deger);
  if (!range) return null;
  const tokens = belirtecle(source), after = tokens[range.next]!;
  let start = offsetOf(source, field.satir, field.sutun), end = range.end, comma = -1;
  if (after.tur === "virgül") end = offsetOf(source, after.satir, after.sutun) + 1;
  else {
    const before = tokens[tokens.findIndex((t) => t.satir === field.satir && t.sutun === field.sutun) - 1];
    if (before?.tur === "virgül") {
      const at = offsetOf(source, before.satir, before.sutun);
      // Virgül ile alan arasında yorum varsa yorum kalır, yalnız virgül gider. / A comment between the comma and the field stays; only the comma goes.
      if (source.slice(at + 1, start).trim() === "") start = at; else comma = at;
    }
  }
  if (comma >= 0) {
    const rest = withoutRange(source, start, end, false);
    return rest.slice(0, comma) + rest.slice(comma + 1);
  }
  return withoutRange(source, start, end, after.tur === "virgül");
}

/** Aralığı siler; satırında başka bir şey yoksa satır da gider. / Removes a range, and its line when nothing else stands there. */
function withoutRange(source: string, start: number, end: number, followed: boolean): string {
  while (source[end] === " " || source[end] === "\t") end++;
  const lineStart = source.lastIndexOf("\n", start - 1) + 1, lineEnd = source.slice(end).match(/^\r?\n/u);
  if (lineEnd && source.slice(lineStart, start).trim() === "") return source.slice(0, lineStart) + source.slice(end + lineEnd[0].length);
  const head = source.slice(0, start);
  return (lineEnd ? head.trimEnd() : head) + (followed || lineEnd ? "" : " ") + source.slice(end);
}

/** Tek satırlık dizgi; tırnak ve ters bölü kaçışla korunur. / A string on one line; quotes and backslashes are kept as escapes. */
function quoted(text: string): string {
  return `"${text.trim().replace(/\s*\n\s*/gu, " · ").replace(/[\\"]/gu, "\\$&")}"`;
}

const MACHINE_PROOF = /^node --test · (?:çıkış|exit) 0 · \d+ (?:sınama geçti|tests? passed) · .*?(?: · |$)/u;
const MACHINE_NOTE = /^(?:Elle kapanış|Closed by hand): /u;
/** Motorun önceki kapanışta yazdığı cümle düşer, insanın sözü kalır. / The sentence of an earlier closing goes, the words of people stay. */
const humanNote = (text: string): string => text.split(" · ").filter((part) => !MACHINE_NOTE.test(part)).join(" · ").trim();

/** Kapanış kaydının dosyaya giden sözleri, dosyanın dilinde. / The words of the record, in the language of the file. */
function closingWords(record: ClosingRecord, lang: Lang): { note: string; proof?: string; reason?: string } {
  const en = lang === "en";
  if (record.kind === "reason") {
    const skipped = record.skipped.join(", "), one = record.skipped.length === 1;
    // Atlanan, bir sınama dosyası ya da başka projedeki bir hedefin adıdır. / What was skipped is a test file, or the name of a target in another project.
    return { reason: record.reason, note: en ? `Closed by hand: no test ran, a reason was written.${skipped && ` Skipped ${one ? "test" : "tests"}: ${skipped}.`}`
      : `Elle kapanış: sınama koşmadı, gerekçe yazıldı.${skipped && ` Atlanan ${one ? "sınama" : "sınamalar"}: ${skipped}.`}` };
  }
  const files = record.runs.length, tests = record.runs.reduce((sum, r) => sum + r.passed, 0), names = record.runs.map((r) => r.file).join(", ");
  return en ? { note: `Closed by hand: ${files} test ${files === 1 ? "file" : "files"} ran and passed.`, proof: `node --test · exit 0 · ${tests} ${tests === 1 ? "test" : "tests"} passed · ${names}` }
    : { note: `Elle kapanış: ${files} sınama dosyası koştu ve geçti.`, proof: `node --test · çıkış 0 · ${tests} sınama geçti · ${names}` };
}

/** Kapının verebileceği bir kayıt mı? / Is it a record the gate can give? */
function holdsProof(record: ClosingRecord): boolean {
  return record.kind === "reason" ? hasWords(record.reason)
    : record.runs.length > 0 && record.runs.every((r) => r.outcome === "passed" && r.exitCode === 0 && r.passed > 0);
}

/**
 * Saf: kaynağa durumu ve koşu kaydını birlikte yazar. Panel sonucu WorkspaceEdit ile uygular. Zaten tamamlanmış Adımın metni değişmez.
 * Var olan kayıtta insanın yazdığı kalır: `ne`, model, iterasyon ve eski kanıt. Eski mühür hangisi olursa olsun alan olarak kalkar, çünkü geri açılmış
 * bir Adımın eski mührü yeni kapanışı kanıtlamaz; VERIFIED ve COMPLETED `ne` alanında tarihçe olarak durur. Gerekçeyle kapanışta eski kanıt da `ne`
 * alanına taşınır; yoksa denetim sınamasız kapanışı kanıtlı sanırdı. Alanlarını yalnız gövdesinde taşıyan kayıt parantez içine alınır; gövdedeki yorum taşınmaz.
 * Pure: writes the status and the run record together. The panel applies the result with a WorkspaceEdit. A step that is already done stays as it is.
 * What people wrote in an existing record is kept. An old seal goes as a field, whichever it is, because the seal of a reopened step proves nothing
 * about the new closing; VERIFIED and COMPLETED stay in `what` as history. When a reason closes the step, older evidence moves into `what` too, or the
 * check would take the closing for a proven one. A record that keeps its fields in the body only is moved into the parentheses; a comment in that body is not carried over.
 */
export function closedSource(source: string, path: string, step: string, record: ClosingRecord, reader: Lang): { text: string } | { sebep: string } {
  let lang: Lang = "tr", text = source;
  const refuse = (reason: keyof typeof REASONS, detail?: unknown): { sebep: string } => ({ sebep: refusal(reader, lang, reason, detail).sebep! });
  let found: AdimKonum | null;
  try { found = adimBul(source, step); }
  catch (e) { lang = sourceLanguage(source, projectLanguage(dirname(path))); return refuse("parse", e); }
  if (!found) { lang = sourceLanguage(source, projectLanguage(dirname(path))); return refuse("noStep", step); }
  lang = languageOf(found.program, path);
  const before = found.durumP?.deger.metin;
  if (before === "tamamlandı") return { text: source };
  if (gecisSinifla(before, "tamamlandı") === "yasak") return { sebep: yasakGecisMesaji(before!, "tamamlandı", step, reader, lang) };
  if (!holdsProof(record)) return refuse("noProof");

  const field = (name: string): string => wordFor(name, "field", lang);
  const words = closingWords(record, lang), accept = wordFor("kabul", "value", lang, "karar"), date = /^\d{4}-\d{2}-\d{2}$/u.test(record.date) ? record.date : quoted(record.date);
  const replace = (value: Deger, next: string): string | null => {
    const range = valueRange(text, value);
    return range && text.slice(0, range.start) + next + text.slice(range.end);
  };
  try {
    const withStatus = durumYerlestir(text, found, "tamamlandı", lang);
    if (withStatus === null) return refuse("stale");
    text = withStatus;
    found = adimBul(text, step)!;
    let run = found.kosuP?.deger;
    // Alanlarını yalnız gövdesinde taşıyan kayıt önce parantez içine alınır; yerinde yazım parametreye dayanır.
    // A record that keeps its fields in the body only is first moved into the parentheses; writing in place rests on parameters.
    if (run?.dugum?.ad === "Koşum" && run.dugum.parametreler.length === 0 && run.dugum.ozellikler.length > 0) {
      const inBody: string[] = [];
      for (const p of run.dugum.ozellikler) {
        const range = valueRange(text, p.deger);
        if (!range) return refuse("stale");
        inBody.push(`${writtenForm(p)}: ${text.slice(range.start, range.end)}`);
      }
      const whole = valueRange(text, run);
      if (!whole) return refuse("stale");
      text = `${text.slice(0, whole.start)}${writtenForm(run.dugum)}( ${inBody.join(", ")} )${text.slice(whole.end)}`;
      found = adimBul(text, step)!;
      run = found.kosuP?.deger;
    }
    const old = run?.dugum?.ad === "Koşum" && run.dugum.parametreler.length ? run.dugum : undefined;

    if (!old) {
      // Kayıt yok ya da düz metin: yeni Koşum yazılır, eski söz `ne` içinde kalır. / No record or plain text: a new Run; the old words stay in `what`.
      const range = run && valueRange(text, run);
      if (run && !range) return refuse("stale");
      // Alanı olmayan boş bir kayıt söz taşımaz; söz dizimi `ne` alanına yazılmaz. / An empty record without fields carries no words; its syntax is not written into `what`.
      const said = run && range && run.dugum?.ad !== "Koşum" ? humanNote(run.metin ?? text.slice(range.start, range.end)) : "";
      const note = !said ? words.note : record.kind === "reason" ? `${said} · ${words.note}` : said;
      const parts = [`${field("kod")}: KSM-${step}`, `${field("ne")}: ${quoted(note)}`, `${field("karar")}: ${accept}`,
        words.proof !== undefined ? `${field("kanıt")}: ${quoted(words.proof)}` : `${field("gerekçe")}: ${quoted(words.reason!)}`, `${field("tarih")}: ${date}`];
      const value = `${wordFor("Koşum", "type", lang)}( ${parts.join(", ")} )`;
      const next = run ? replace(run, value)
        : insertAfter(text, found.dugum, found.durumP && found.dugum.parametreler.includes(found.durumP) ? found.durumP : found.kodP, field("koşu"), value);
      if (next === null) return refuse("noPlace");
      text = next;
    } else {
      const fieldsNow = (): Param[] => { const node = adimBul(text, step)!.kosuP!.deger.dugum!; return [...node.parametreler, ...node.ozellikler]; };
      const now = (name: string): Param | undefined => fieldsNow().find((p) => p.ad === name);
      let broken = false;
      const apply = (next: string | null): void => { if (next === null) broken = true; else text = next; };
      // Silmeler en sona kalır: tek parametresi silinen kayıtta yeni alanın yazılacağı yer kalmazdı. / Removals wait until the end, or a record whose only parameter goes would have no place for a new field.
      const removed: string[] = [];
      const set = (name: string, value: string | undefined): void => {
        const p = now(name);
        if (value === undefined) { removed.push(name); return; }
        if (p) { apply(replace(p.deger, value)); return; }
        const node = adimBul(text, step)!.kosuP!.deger.dugum!;
        const beside = name === "kanıt" || name === "gerekçe" ? node.parametreler.find((x) => x.ad === "karar") : undefined;
        apply(insertAfter(text, node, beside ?? node.parametreler.at(-1)!, field(name), value));
      };
      const flat = (value: Deger): string => value.ogeler ? value.ogeler.map(flat).filter(Boolean).join(" · ") : (value.metin ?? "").trim();
      const textOf = (name: string): string => {
        const value = now(name)?.deger;
        if (!value) return "";
        if (value.metin !== undefined || value.ogeler) return flat(value);
        const range = valueRange(text, value);
        return range ? text.slice(range.start, range.end) : "";
      };
      const sealed = textOf("mühür"), note = textOf("ne"), proof = textOf("kanıt").replace(MACHINE_PROOF, "").trim();
      // Gerekçeyle kapanışta eski kanıt, mühür ne olursa olsun `ne` alanına taşınır. / With a reason the older evidence moves into `what`, under any seal.
      const moved = record.kind === "reason" ? proof : "";
      // Eski mühür yeni kapanışı kanıtlamaz; alan kalkar, VERIFIED ve COMPLETED tarihçe olarak kalır. / An old seal proves nothing about this closing; the field goes, and the two positive seals stay as history.
      const history = sealed === "VERIFIED" || sealed === "COMPLETED" ? `${lang === "en" ? "Earlier seal" : "Önceki mühür"}: ${sealed}` : "";
      const said = humanNote(note), parts = [said, history, moved && `${lang === "en" ? "Earlier evidence" : "Önceki kanıt"}: ${moved}`, record.kind === "reason" || !said ? words.note : ""].filter(Boolean).join(" · ");
      if (parts !== note) set("ne", quoted(parts));
      set("karar", accept);
      const keep = moved ? "" : proof;
      const evidence = [words.proof, keep].filter(Boolean).join(" · ");
      if (record.kind === "evidence" || evidence !== textOf("kanıt")) set("kanıt", evidence ? quoted(evidence) : undefined);
      set("gerekçe", words.reason === undefined ? undefined : quoted(words.reason));
      set("tarih", date);
      if (sealed) set("mühür", undefined);
      for (const name of removed) { const p = now(name); if (p) apply(withoutField(text, p)); }
      if (broken) return refuse("noPlace");
    }
  } catch (e) { return refuse("reparse", e); }

  // Yeniden ayrıştırma kalkanı: sonuç okunur ve dayanağı ölçülür. / The guard: the result is read again and its proof is measured.
  try {
    const check = adimBul(text, step), proof = check && closingEvidence(check.dugum);
    if (!check || check.durumP?.deger.metin !== "tamamlandı" || (proof !== "evidence" && proof !== record.kind)) return refuse("unverified");
  } catch (e) { return refuse("fileBroke", e); }
  return { text };
}
