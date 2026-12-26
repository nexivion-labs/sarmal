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
import { belirtecle } from "./belirtec.ts";
import { ayristir } from "./ayristirici.ts";
import type { Dugum, Param, Program } from "./sozdizim.ts";
import { degerBicimle, satirdaDegerDegistir } from "./deger-yaz.ts";
import { projectLanguage } from "./project-language.ts";
import { columnMap } from "./translate-text.ts";
import { canonicalOf, wordFor, writtenForm } from "./vocabulary.ts";
import type { Lang } from "./vocabulary.ts";
import { kosumYaz } from "./dongu.ts";
import type { DonguSonuç } from "./dongu.ts";
import { gecisSinifla, yasakGecisMesaji, type DurumGecisleri } from "./durum.ts";   // TUR-2: yaz-anında RED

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
): GeriYazSonuc {
  // ── ⓪ YAZMA KİLİDİ (SENK-A05): oku-değiştir-yaz bütünü tek-yazar korumasında ──
  const birak = yazmaKilidiAl(dosyaYolu);
  if (!birak) return { yazildi: false, sebep: "yazma kilidi alınamadı — başka yazar aktif (2sn bekledi, fail-safe: dokunulmadı)" };
  try {
    return kilitAltindaGeriYaz(dosyaYolu, adimKod, sonuç, ek);
  } finally {
    birak();
  }
}

function kilitAltindaGeriYaz(
  dosyaYolu: string,
  adimKod: string,
  sonuç: DonguSonuç,
  ek?: { tarih?: string; model?: string },
): GeriYazSonuc {
  let kaynak: string;
  try { kaynak = readFileSync(dosyaYolu, "utf8"); }
  catch (e) { return { yazildi: false, sebep: `dosya okunamadı: ${(e as Error).message}` }; }

  const yeniDurum = muhurDurum(sonuç.mühür);

  // ── ① koşu kaydı: varsa DEĞİŞTİR (son koşu kazanır), yoksa durumun ya da kodun ardına EKLE ──
  let lang: Lang;
  try {
    const bul = adimBul(kaynak, adimKod);
    if (!bul) return { yazildi: false, sebep: `'${adimKod}' kodlu Adım dosyada yok` };
    lang = languageOf(bul.program, dosyaYolu);
    const parca = kosumYaz(sonuç, ek, lang);
    if (bul.kosuP) {
      const satirlar = kaynak.split("\n");
      const s = bul.kosuP.satir - 1;
      const satir = satirlar[s];
      const adBas = rawColumn(satir)(bul.kosuP.sutun - 1);
      const ac = satir.indexOf("(", adBas);
      const kapa = ac < 0 ? -1 : parenKapat(satir, ac);
      if (kapa < 0) return { yazildi: false, sebep: "mevcut koşu kaydı tek satırda kapanmıyor — dokunulmadı (fail-safe)" };
      satirlar[s] = satir.slice(0, adBas) + parca + satir.slice(kapa + 1);
      kaynak = satirlar.join("\n");
    } else {
      const once = bul.durumP && bul.dugum.parametreler.includes(bul.durumP) ? bul.durumP : bul.kodP;
      const ayrac = parca.indexOf(": ");
      const yeni = insertAfter(kaynak, bul.dugum, once, parca.slice(0, ayrac), parca.slice(ayrac + 2));
      if (yeni === null) return { yazildi: false, sebep: "Adım açılışında güvenli bir yer bulunamadı — dokunulmadı" };
      kaynak = yeni;
    }
  } catch (e) { return { yazildi: false, sebep: `parse: ${(e as Error).message}` }; }

  // ── ② durum: TAZE parse ile güncelle/ekle (① konumları kaydırmış olabilir) ──
  try {
    const bul = adimBul(kaynak, adimKod);
    if (!bul) return { yazildi: false, sebep: "koşu yazımı Adım'ı bozdu — geri alındı (yazılmadı)" };
    const yeni = durumYerlestir(kaynak, bul, yeniDurum, lang);
    if (yeni === null) return { yazildi: false, sebep: "durum konumu bayat — dokunulmadı (fail-safe)" };
    kaynak = yeni;
  } catch (e) { return { yazildi: false, sebep: `re-parse (koşu sonrası): ${(e as Error).message} — yazılmadı` }; }

  // ── ③ re-parse guard + DAVRANIŞSAL doğrulama (VARLIK≠DOĞRULUK) — sonra yaz ──
  try {
    const dogrulama = adimBul(kaynak, adimKod);
    if (dogrulama?.durumP?.deger.metin !== yeniDurum || !dogrulama.kosuP) {
      return { yazildi: false, sebep: "guard: yazım sonucu doğrulanamadı — dosyaya yazılmadı" };
    }
  } catch (e) { return { yazildi: false, sebep: `guard: yazım .sar'ı bozuyordu — yazılmadı (${(e as Error).message})` }; }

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
 */
export function adimDurumYaz(dosyaYolu: string, adimKod: string, durumSozu: string, gecisler?: DurumGecisleri): GeriYazSonuc {
  const durum = canonicalOf(durumSozu, "value", "durum", "Adım") ?? durumSozu;
  const birak = yazmaKilidiAl(dosyaYolu);
  if (!birak) return { yazildi: false, sebep: "yazma kilidi alınamadı — başka yazar aktif (fail-safe)" };
  try {
    let kaynak: string;
    try { kaynak = readFileSync(dosyaYolu, "utf8"); }
    catch (e) { return { yazildi: false, sebep: `dosya okunamadı: ${(e as Error).message}` }; }
    const bul = adimBul(kaynak, adimKod);
    if (!bul) return { yazildi: false, sebep: `'${adimKod}' kodlu Adım dosyada yok` };
    // ── TUR-2 DURUM MAKİNESİ (Founder kilidi): yasak geçiş YAZ-ANINDA reddedilir —
    //    bloklu→tamamlandı üç yazıcının hiçbirinden geçemez (MCP bu kapıdan geçer).
    const eskiDurum = bul.durumP?.deger.metin;
    if (gecisSinifla(eskiDurum, durum, gecisler) === "yasak") {
      return { yazildi: false, sebep: yasakGecisMesaji(eskiDurum!, durum, adimKod) };
    }
    const yeniKaynak = durumYerlestir(kaynak, bul, durum, languageOf(bul.program, dosyaYolu));
    if (yeniKaynak === null) return { yazildi: false, sebep: "durum konumu bayat — dokunulmadı (fail-safe)" };
    // re-parse guard: yazım .sar'ı bozuyorsa DOSYAYA DOKUNULMAZ
    try {
      const dogrulama = adimBul(yeniKaynak, adimKod);
      if (dogrulama && dogrulama.durumP?.deger.metin !== durum) return { yazildi: false, sebep: "guard: durum yazımı doğrulanamadı — yazılmadı" };
      if (!dogrulama) return { yazildi: false, sebep: "guard: yazım Adım'ı bozdu — yazılmadı" };
    } catch (e) { return { yazildi: false, sebep: `guard: yazım .sar'ı bozuyordu — yazılmadı (${(e as Error).message})` }; }
    writeFileSync(dosyaYolu, yeniKaynak);
    return { yazildi: true };
  } finally {
    birak();
  }
}
