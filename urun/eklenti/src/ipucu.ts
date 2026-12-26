// ═══════════════════════════════════════════════════════════════════════════
// ipucu.ts — Üzerine-gelme açıklaması (HoverProvider)
//
//   Bir widget tipi / kenar / anahtar / parametre üstüne gelince Türkçe
//   açıklama baloncuğu (SNF-0'dan). Öğrenmeyi hızlandırır, tahmini bitirir.
//
//   CÜMLE OKUYANIN, AD DOSYANIN DİLİNDEDİR (IKD-EDT-A02). Dosya İngilizce
//   yazılmışsa balon `Step` ve `dependsOn`, Türkçe yazılmışsa `Adım` ve `bağımlı`
//   der; balonda okunan ad dosyada her zaman bulunur.
//   THE SENTENCE FOLLOWS THE READER, THE NAME FOLLOWS THE FILE. A name in the hover
//   is always a name the reader can find in the file.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { agacYüz } from "../../cekirdek/src/agac.ts";   // ağaç-yüzü turu
import { snfBul, rehberBul, simgeSec } from "./ortak.ts";
// SAF veri mantığı — fikstürlü testte (NTK-A01): tanım taraması + hüküm eki + blok tespiti
import {
  kodTanimlariTara, kararMetniEki, blokIcindeMi, yorumIcindeMi, tanimOzetiCikar,
  IPUCU_KOD_SOZCESI, ipucuKodBicimliMi,   // HST-YUZ-A05: madde kuyruğu çekirdekten
} from "./ipucu-cekirdek.ts";
// VIT-GRAF-A14: satır-regex'in kaçırdığı (çok satırlı yazılmış) tanımlar için AST yedeği —
// kimlik indeksi dekorla AYNI evrendir; süslü sözcenin ipucusuz kalması yapısal olarak kapanır.
import { kimlikIndeksi, INDEKS_DISI, dosyaOkuGuvenli } from "../../cekirdek/src/kimlik.ts";
import { TARAMA_DISLAMA_GLOB } from "./izleyici-cekirdek.ts";   // KPS-IND-A01: tarama evreni tek kaynaktan
// EMJ-A03: emoji yüzü — kanon emojisine hover'da emoji↔ad karşılığı; Türkçe
// baloncuklara emoji eşdeğeri satırı (iki yüz birbirini öğretir).
import { emojiDeseni, emojiSozceCoz, emojiKarsiligi, yazimDisiMi } from "./emoji-yuz.ts";
// EMJ-A05: Etmen hover'ına karne satırı — sicil yokken dürüst tek cümle (çekirdek DIL-2 tek ses).
import { karneSatiri } from "../../cekirdek/src/karne.ts";
import {
  sozlukDuzYazisi,
  type CiktiDili,
} from "../../cekirdek/src/cevir.ts";
import {
  IPUCU_BELGE_METINLERI, IPUCU_SOZCE_METINLERI,
  anahtarIpucu, bolumEtiketiIpucu, emojiBolumAdi, emojiIpucuSatiri,
  emojiYazimiIpucu, ipucuAnahtarMetni, ipucuBolumMetni, ipucuIsareti, ipucuIslecMetni,
  ipucuParamMetni, kenarIpucu, parametreIpucu, tipIpucuMetni,
  varsayilanlarIpucu, yetkiIpucu,
} from "./yuzey-metinleri.ts";
import { canonicalOf, wordFor, type Lang } from "../../cekirdek/src/vocabulary.ts";
import type { Word } from "../../cekirdek/src/ayristirici.ts";
import { fieldHover, valueHover, wordHover } from "./assist-texts.ts";
import { canonicalTag, codeInLanguage, namesInLanguage } from "./file-words.ts";
import { languageOf, wordAt, wordsOf } from "./open-document.ts";
import { kapsamCoz } from "./tamamlama.ts";
import type { Siniflama } from "../../cekirdek/src/siniflama.ts";
import { ipucuIsaretiMd, satirSvgVaryanti, type AnlamRengi, type SatirSimgesi } from "./simge-cizelgesi.ts";

const EMOJI_DESENI = emojiDeseni();

/** Türkçe baloncuğa emoji eşdeğeri satırı — kanonda emojisi olmayan ad için boş. */
function emojiSatiri(ad: string): string {
  const emoji = emojiKarsiligi(ad);
  return emoji ? emojiIpucuSatiri(emoji) : "";
}

// ── F5-A02 · KOD indeksi: çalışma alanındaki tüm `kod: X` bildirimleri ───────
// Hover anında hedef düğümün kim olduğunu söyler (koni önizlemesi).
// Önbellek 20 sn tazedir — dosya kurtarma değil, göz atma aracıdır.
/**
 * Bir balonun iki dili: cümle `reader`, adlar `file`. İkisi de Türkçeyse metin olduğu gibi geçer.
 * The two languages of a hover: sentences `reader`, names `file`. With two times Turkish the text passes unchanged.
 */
interface Voice { readonly reader: Lang; readonly file: Lang }
const turkishOnly = (v: Voice): boolean => v.reader === "tr" && v.file === "tr";
const named = (text: string, v: Voice, field?: string): string => turkishOnly(v) ? text : namesInLanguage(text, v.file, field);
/** Tip adı dosyanın dilinde; adlı tanımlar (`Kural`, `Tip`) anahtar sözcüktür. / Type name in the language of the file. */
const typeName = (type: string, v: Voice): string =>
  wordFor(type, canonicalOf(type, "type") === undefined ? "keyword" : "type", v.file);

/** Kararın eki; kullanıcının cümlesine dokunulmaz. / The part for a decision; the user's sentence is left alone. */
function decisionPart(record: { ne: string; hukum?: string; ozet?: string }, v: Voice): string {
  if (turkishOnly(v)) return kararMetniEki(record);
  const marked = kararMetniEki({ ne: "", hukum: record.hukum && record.hukum !== record.ne ? "\u0001" : undefined, ozet: record.ozet && "\u0002" });
  const cut = (m: string | undefined): string => m && m.length > 420 ? m.slice(0, 420) + "…" : m ?? "";
  return namesInLanguage(marked, v.file).replace("\u0001", () => cut(record.hukum)).replace("\u0002", () => cut(record.ozet));
}

interface KodKaydi { dosya: vscode.Uri; satir: number; tip: string; ne: string; hukum?: string; ozet?: string }
let kodIndeks: Map<string, KodKaydi> | undefined;
let kodIndeksZamani = 0;

async function kodIndeksle(): Promise<Map<string, KodKaydi>> {
  const simdi = Date.now();
  if (kodIndeks && simdi - kodIndeksZamani < 20_000) return kodIndeks;
  const indeks = new Map<string, KodKaydi>();
  const dosyalar = await vscode.workspace.findFiles(
    // KPS-IND-A01: dışlama ada göre değil YERE göre yapılır — kullanıcının kendi
    // kökü altındaki `arsiv/` ya da `fikstur/` kitaplığı ipucu evreninden düşmez.
    "**/*.sar", TARAMA_DISLAMA_GLOB);
  for (const uri of dosyalar) {
    try {
      // Tarama mantığı saf çekirdekte (ipucu-cekirdek.ts) — ilk tanım kazanır (dedup burada).
      const metin = (await vscode.workspace.openTextDocument(uri)).getText();
      for (const t of kodTanimlariTara(metin)) {
        if (indeks.has(t.kod)) continue;
        indeks.set(t.kod, { dosya: uri, satir: t.satir, tip: t.tip, ne: t.ne, hukum: t.hukum, ozet: t.ozet });
      }
    } catch { /* açılamayan dosya indekse girmez */ }
  }
  kodIndeks = indeks; kodIndeksZamani = simdi;
  return indeks;
}

// ── VIT-GRAF-A14 · Kimlik-indeksi yedeği ─────────────────────────────────────
//   kodIndeksle'nin satır-regex'i, `kod:` alanı widget açılışından AYRI satırda
//   yazılmış 297 tanımı kaçırıyordu (ölçüm: 2353 AST tanımının %13'ü) — sözce
//   dekorla süsleniyor ama üzerine gelince pencere BOŞ kalıyordu. Yedek, dekorun
//   evreni olan kimlik indeksinden tanımı bulur ve YALNIZ hedef dosyayı okur —
//   yeni tarama açılmaz (VIT-GRAF-A14 performans hükmü: mevcut indeks kullanılır).
function kimlikYedekIpucu(
  kod: string, doc: vscode.TextDocument, aralik: vscode.Range, ses: Voice,
): vscode.Hover | undefined {
  // Dekorla AYNI süzgeç (KPN-A01): ders-dünyası kopyaları evrene girmez, belgenin kendisi girer.
  const tanimlar = kimlikIndeksi.tanimlar(kod, (d) => d === doc.uri.fsPath || !INDEKS_DISI.test(d));
  if (!tanimlar.length) return undefined;   // çözülmeyen kod ipucu uydurmaz (dürüst yüzey)
  const t = tanimlar[0];
  const metin = dosyaOkuGuvenli(t.dosya);
  const ozet = metin ? tanimOzetiCikar(metin, kod) : undefined;
  const gorunenTip = typeName(ozet?.tip ?? t.tip, ses);
  const uri = vscode.Uri.file(t.dosya);
  const goreli = vscode.workspace.asRelativePath(uri);
  return baloncuk(
    `${ipucuIsareti("tip")}**${kod}** — ${gorunenTip}${ozet?.ad ? ` · ${ozet.ad}` : ""}` +
    (ozet?.ne ? `\n\n${ozet.ne}` : "") +
    `\n\n${ipucuIsareti("konum")}[${goreli}:${t.satir}](${uri.toString()}#L${t.satir})`,
    aralik);
}

/** İmlecin bulunduğu satıra kadarki metin — iki bekçi de aynı diziyi okur. */
function satirlaraKadar(doc: vscode.TextDocument, pos: vscode.Position): string[] {
  const satirlar: string[] = [];
  for (let s = 0; s <= pos.line; s++) satirlar.push(doc.lineAt(s).text);
  return satirlar;
}

/** İmleç bir -->| ... |<-- belge bloğunun İÇİNDE mi? — mantık saf çekirdekte (ipucu-cekirdek.ts). */
function blokIcinde(doc: vscode.TextDocument, pos: vscode.Position): boolean {
  return blokIcindeMi(satirlaraKadar(doc, pos), pos.line, pos.character);
}

/** İmleç bir yorumun İÇİNDE mi? — mantık saf çekirdekte (ipucu-cekirdek.ts). */
function yorumIcinde(doc: vscode.TextDocument, pos: vscode.Position): boolean {
  return yorumIcindeMi(satirlaraKadar(doc, pos), pos.line, pos.character);
}

/**
 * İNSAN METNİ İÇİNDEKİ KOD ATFININ İPUCUSU — belge bloğu ile yorumun ORTAK
 * istisnası. İki bölge de insan metnidir ve ikisinde de parametre ile tip
 * kartları susar; buna karşılık bir KOD atfına gelen okuyucu hedefi dosya
 * açmadan görür. Karar tek yerde yaşar, çünkü iki bölgede iki ayrı kopya
 * yazılırsa biri düzeltilirken öteki sessizce bayatlar.
 */
async function insanMetniKodIpucu(
  doc: vscode.TextDocument, pos: vscode.Position, ses: Voice,
): Promise<vscode.Hover | undefined> {
  const kodAralik = doc.getWordRangeAtPosition(pos, IPUCU_KOD_SOZCESI);
  if (!kodAralik) return undefined;
  const kelime = doc.getText(kodAralik);
  const kayit = (await kodIndeksle()).get(kelime);
  if (kayit) {
    const goreli = vscode.workspace.asRelativePath(kayit.dosya);
    return baloncuk(
      `${ipucuIsareti("tip")}**${kelime}** — ${typeName(kayit.tip, ses)}` +
      (kayit.ne ? `\n\n${kayit.ne}` : "") +
      decisionPart(kayit, ses) +
      `\n\n${ipucuIsareti("konum")}[${goreli}:${kayit.satir + 1}](${kayit.dosya.toString()}#L${kayit.satir + 1})`,
      kodAralik);
  }
  // VIT-GRAF-A14: satır-regex kaçırdıysa AST yedeği konuşur (çok satırlı tanım).
  return kimlikYedekIpucu(kelime, doc, kodAralik, ses);
}

/**
 * İPUCU BALONUNUN İŞARET ÇİZİCİSİ (VIT-KIMLIK-A07 · kontrolcü hükmü 2026-09-10).
 * Katalog işaretin ADINI verir; çizici o adı ailenin üretilmiş varyantına
 * çevirir. Tema her çağrıda okunur, çünkü balon her üzerine gelmede yeniden
 * kurulur ve kullanıcının tema değişikliği bir sonraki balonda görünür.
 */
export function ipucuIsaretCizicisi(uzanti: vscode.Uri): (ad: SatirSimgesi, anlam: AnlamRengi) => string {
  return (ad, anlam) => {
    const tur = vscode.window.activeColorTheme.kind;
    const tema = tur === vscode.ColorThemeKind.Light || tur === vscode.ColorThemeKind.HighContrastLight ? "acik" : "koyu";
    return ipucuIsaretiMd(vscode.Uri.joinPath(uzanti, satirSvgVaryanti(ad, anlam, tema)).toString());
  };
}

export function ipucuSaglayici(dil: () => CiktiDili): vscode.HoverProvider {
  return {
    async provideHover(doc, pos) {
      const snf = snfBul(doc);
      if (!snf) return undefined;
      const etkinDil = dil();
      const ses: Voice = { reader: etkinDil, file: languageOf(doc, etkinDil) };
      const adKipi = ses.file === "en" ? "ceviri" : "kaynak";

      // ── DIL-2 sınır imleri — DIL-1.4 akış okundan ÖNCE denetlenir (karışmasın) ──
      const acilis = doc.getWordRangeAtPosition(pos, /-->\|/);
      if (acilis) {
        return baloncuk(named(IPUCU_BELGE_METINLERI.acilis, ses), acilis);
      }
      const kapanis = doc.getWordRangeAtPosition(pos, /\|<--/);
      if (kapanis) {
        return baloncuk(named(IPUCU_BELGE_METINLERI.kapanis, ses), kapanis);
      }

      // ── Blok İÇİ: belge metnidir — parametre/tip hover'ları susturulur (belge belge kalır).
      //    NTK-A01 (Founder isteği): KOD atıfları İSTİSNADIR — belge bloğundaki DIL-1.1 gibi
      //    bir atfa gelen kullanıcı, hedefi dosya açmadan ipucu penceresinde görür.
      if (blokIcinde(doc, pos)) {
        const kodIpucu = await insanMetniKodIpucu(doc, pos, ses);
        if (kodIpucu) return kodIpucu;
        const tag = doc.getWordRangeAtPosition(pos, /<\/?[\p{L}\p{N}_-]+(\s[^>]*)?>/u);
        if (tag) {
          const ad = /<\/?([\p{L}\p{N}_-]+)/u.exec(doc.getText(tag))?.[1] ?? "";
          // Etiket yazarın metnidir; yazıldığı dilde kalır. / The tag is the author's text and stays as written.
          const aciklama = ipucuBolumMetni(ad) ?? ipucuBolumMetni(canonicalTag(ad));
          return baloncuk(named(bolumEtiketiIpucu("\u0001", aciklama), ses).replaceAll("\u0001", ad), tag);
        }
        return undefined;
      }

      // ── Yorum İÇİ: yorum da belge bloğu gibi İNSAN METNİDİR — parametre ve tip
      //    kartları burada susar (HTR-IPUCU-YORUM-KORUMASI · Founder ekran görüntüsü
      //    2026-08-08). Ölçülen kusur şuydu: bir yorumda geçen sıradan Türkçe "her"
      //    sözcüğünün üstüne gelindiğinde motor onu Sarmal parametresi sanıp koleksiyon
      //    kartını açıyor ve okuyucuyu yanıltıyordu. KOD atıfları burada da İSTİSNADIR,
      //    çünkü belge bloğunda aynı istisna Founder isteğiyle tanınmıştır ve atıf
      //    görünümü yorum satırını zaten kapsar; iki yüzey aynı kuralı söylemelidir.
      if (yorumIcinde(doc, pos)) {
        return await insanMetniKodIpucu(doc, pos, ses);
      }

      // ── EMJ-A03: kanon emojisi — YAZIMDAKİ emojiye emoji↔ad baloncuğu.
      //    Dizgi/yorum içindeki emoji İÇERİKTİR (EMJ-A02: içerik korunur) — susulur.
      const emojiAralik = doc.getWordRangeAtPosition(pos, EMOJI_DESENI);
      if (emojiAralik) {
        const satirlar: string[] = [];
        for (let s = 0; s <= pos.line; s++) satirlar.push(doc.lineAt(s).text);
        if (!yazimDisiMi(satirlar, pos.line, emojiAralik.start.character + 1)) {
          const cozum = emojiSozceCoz(doc.getText(emojiAralik));
          if (cozum) {
            const bolumAd = emojiBolumAdi(cozum.bolum);
            const aciklama =
              cozum.bolum === "kademe" ? (() => {
                const tip = snf.widgetTipleri.find((t) => t.ad === cozum.ad);
                return tip ? sozlukDuzYazisi("widgetNe", tip.ad, tip.ne, etkinDil, adKipi) : undefined;
              })()
              : cozum.bolum === "parametre" ? ipucuParamMetni(cozum.ad)
              : undefined;
            const rol = cozum.bolum === "kademe" ? "type" : cozum.bolum === "parametre" ? "field" : "value";
            return baloncuk(named(emojiYazimiIpucu(
              doc.getText(emojiAralik), wordFor(cozum.ad, rol, ses.file, "durum"), bolumAd, aciklama,
            ), ses, cozum.ad), emojiAralik);
          }
        }
      }

      // HST-YUZ-A05 · NOKTALI MADDE ATFI: genel sözcük deseni noktada durur ve
      // `ORK-1.2` yazımından yalnız `ORK-1` kelimesini seçerek üst maddenin kartını
      // açardı. Kod sözcesi bu yüzden önce madde kuyruğuyla birlikte aranır ve
      // yalnız kuyruk taşıdığında kelime olur; kuyruksuz her sözceyi genel desen
      // eskisi gibi seçer, dolayısıyla noktasız kodun ipucusu değişmez.
      const kodSozcesi = doc.getWordRangeAtPosition(pos, IPUCU_KOD_SOZCESI);
      const aralik = kodSozcesi && doc.getText(kodSozcesi).includes(".")
        ? kodSozcesi
        : doc.getWordRangeAtPosition(pos, /[\p{L}_][\p{L}\p{N}_]*(-[\p{L}\p{N}_]+)*/u);
      if (aralik) {
        const kelime = doc.getText(aralik);

        // F5-A02: KOD atfı → hedef düğümün koni önizlemesi (kim, ne, nerede)
        if (ipucuKodBicimliMi(kelime)) {
          const kayit = (await kodIndeksle()).get(kelime);
          if (kayit) {
            const tipBilgi = snf.widgetTipleri.find((t) => t.ad === kayit.tip);
            const simge = tipBilgi ? simgeSec(snf, kayit.tip, tipBilgi.aile) : undefined;
            const goreli = vscode.workspace.asRelativePath(kayit.dosya);
            // ağaç-yüzü turu: Kitaplık/Raf hover'ında alt-ağaç (YUZ-1.1 — aynı agacYüz çekirdeği)
            let agacEk = "";
            if (kayit.tip === "Kitaplık" || kayit.tip === "Raf") {
              try {
                const kaynakDoc = await vscode.workspace.openTextDocument(kayit.dosya);
                agacEk = "\n\n```\n" + agacYüz(kaynakDoc.getText(), { altKok: kelime }).trimEnd() + "\n```";
              } catch { agacEk = ""; }   // çizilemiyorsa hover sade kalır
            }
            // EMJ-A05: Etmen düğümünün karne satırı — sicil yokken derece basılmaz (dürüstlük).
            const karneEk = kayit.tip === "Etmen" && karneSatiri(snf) ? `\n\n${karneSatiri(snf)}` : "";
            return baloncuk(
              `${simge ? `${simge} ` : ipucuIsareti("tip")}**${kelime}** — ${typeName(kayit.tip, ses)}` +
              (kayit.ne ? `\n\n${kayit.ne}` : "") +
              decisionPart(kayit, ses) +
              karneEk +
              agacEk +
              `\n\n${ipucuIsareti("konum")}[${goreli}:${kayit.satir + 1}](${kayit.dosya.toString()}#L${kayit.satir + 1})`,
              aralik);
          }
          // VIT-GRAF-A14: satır-regex kaçırdıysa AST yedeği konuşur (çok satırlı tanım) —
          // dekorun süslediği hiçbir sözce ipucusuz kalmaz, tanımsız sözceye ipucu uydurulmaz.
          const yedek = kimlikYedekIpucu(kelime, doc, aralik, ses);
          if (yedek) return yedek;
        }

        // ── ADIN ROLÜ: sözcüğün tip mi, alan mı, değer mi olduğunu ayrıştırıcı bilir. Türkçe
        //    okuyanın Türkçe dosyasında eski arama aynen sürer; dizgi içindeki sözcük de öyle.
        //    THE ROLE OF THE WORD comes from the parser. A Turkish reader of a Turkish file
        //    keeps the old lookup, and so does a word inside a string.
        const sozcuk = roleAt(doc, pos);
        const rolBelli = sozcuk && (sozcuk.written !== sozcuk.canonical || !turkishOnly(ses));
        if (sozcuk && rolBelli) {
          if (sozcuk.role === "value") {
            const degerler = closedValues(snf, doc, pos, sozcuk.field ?? "", sozcuk.canonical);
            return baloncuk(valueHover(kelime, sozcuk.canonical, sozcuk.field ?? "", degerler, etkinDil, ses.file), aralik);
          }
          if (sozcuk.role === "contract" || sozcuk.role === "mapKey") return baloncuk(wordHover(kelime, sozcuk.canonical, etkinDil), aralik);
        }
        const asil = !rolBelli ? kelime
          : sozcuk.role === "root" ? sozcuk.canonical.charAt(0).toLocaleUpperCase("tr") + sozcuk.canonical.slice(1)
          : sozcuk.canonical;
        const alanMi = rolBelli && sozcuk.role === "field";

        const tip = alanMi ? undefined : snf.widgetTipleri.find((t) => t.ad === asil);
        if (tip) {
          const rehber = rehberBul(doc);
          const zengin = etkinDil === "tr" ? rehber?.[tip.ad] : undefined;
          const simge = simgeSec(snf, tip.ad, tip.aile);
          const ne = sozlukDuzYazisi("widgetNe", tip.ad, tip.ne, etkinDil, adKipi);
          // doğuş-rehberi turu (CUE `*` ödüncü): kanon varsayılanları hover'da GÖRÜNÜR —
          // yazılmayan alan hangi değere düşüyor, geliştirici tipin üstünde okur.
          const vars = snf.semalar?.[tip.ad]?.varsayilan;
          const varsEk = vars && Object.keys(vars).length ? varsayilanlarIpucu(vars) : "";
          return baloncuk(named(
            tipIpucuMetni(
              kelime,
              tip.aile,
              ne,
              zengin,
              simge,
              etkinDil,
            ) + varsEk + emojiSatiri(tip.ad), ses),
            aralik,
          );
        }

        const kenar = snf.kenarTipleri.find((k) => k.ad === asil);
        if (kenar) {
          const ne = sozlukDuzYazisi("kenarNe", kenar.ad, kenar.ne, etkinDil, adKipi);
          return baloncuk(named(kenarIpucu(
            kelime, turkishOnly(ses) ? kenar.yon : codeInLanguage(kenar.yon, ses.file), ne, emojiSatiri(kenar.ad),
          ), ses, kenar.ad), aralik);
        }

        const anahtarMetni = alanMi ? undefined : ipucuAnahtarMetni(asil);
        if (anahtarMetni) return baloncuk(named(anahtarIpucu(kelime, anahtarMetni, emojiSatiri(asil)), ses), aralik);
        if (rolBelli && sozcuk.role === "keyword") return baloncuk(wordHover(kelime, asil, etkinDil), aralik);
        // EKL-F9-A10: yetki hover'ı KANONDAN beslenir (yetkiSozlugu tek kaynak) —
        // tamamlama L1-L6 kademelerini, ipucu erişim ilanını gösteriyordu; ikisi
        // aynı sözlüğe bağlandı (tutarsızlık kapandı).
        if (asil === "yetki" && snf.yetkiSozlugu) {
          const kademeler = Object.entries(snf.yetkiSozlugu)
            .map(([k, v]) => `- \`${k}\` — ${sozlukDuzYazisi("yetkiNe", k, v, etkinDil, adKipi)}`).join("\n");
          const metin = yetkiIpucu(ipucuParamMetni("yetki") ?? "", kademeler);
          // Katalog alanın adını kendi yazar; balonda dosyadaki yazım durur. / The catalogue spells the name itself; the hover shows the file's spelling.
          return baloncuk(turkishOnly(ses) ? metin : named(metin, ses, "yetki").replace(/\*\*[^*]+\*\*/u, () => `**${kelime}**`), aralik);
        }
        const parametreMetni = ipucuParamMetni(asil);
        if (parametreMetni) return baloncuk(named(parametreIpucu(
          kelime, parametreMetni, emojiSatiri(asil),
        ), ses, asil), aralik);
        if (alanMi) return baloncuk(fieldHover(kelime, asil, closedValues(snf, doc, pos, asil), etkinDil, ses.file) + named(emojiSatiri(asil), ses), aralik);
      }

      // ── kelime-dışı sözceler: --> · #anahtar · işleçler (DIL-1.3/1.4) ──────────
      const ok = doc.getWordRangeAtPosition(pos, /-->/);
      if (ok) {
        return baloncuk(named(IPUCU_SOZCE_METINLERI.akisOku, ses), ok);
      }

      const i18n = doc.getWordRangeAtPosition(pos, /#[\p{L}_][\p{L}\p{N}_]*(\.[\p{L}_][\p{L}\p{N}_]*)*/u);
      if (i18n) {
        const anahtar = doc.getText(i18n);
        return baloncuk(named(IPUCU_SOZCE_METINLERI.i18n(anahtar), ses), i18n);
      }

      const islec = doc.getWordRangeAtPosition(pos, /==|!=|<=|>=|(?<=\s)[-+*/%<>](?=\s)/);
      if (islec) {
        const im = doc.getText(islec);
        const islecMetni = ipucuIslecMetni(im);
        if (islecMetni) return baloncuk(named(IPUCU_SOZCE_METINLERI.islec(im, islecMetni), ses), islec);
      }

      return undefined;
    },
  };
}

/**
 * İmleçteki alanın kapalı değerleri; içinde durulan tipin şemasından okunur, çünkü aynı alan (`durum`) her tipte başka
 * değerler taşır. Listede olmayan bir değer sorulursa liste gösterilmez.
 * The closed values of the field at the cursor, read from the schema of the surrounding type: the same field (`status`)
 * has other values on another type. No list for a value that is not in it.
 */
function closedValues(snf: Siniflama, doc: vscode.TextDocument, pos: vscode.Position, field: string, value?: string): readonly string[] {
  const owner = kapsamCoz(doc.getText(new vscode.Range(new vscode.Position(0, 0), pos))).ebeveyn;
  const type = owner && (canonicalOf(owner, "type") ?? owner);
  const values = (type ? snf.semalar?.[type]?.enum?.[field] : undefined) ?? snf.ortakEnum?.[field] ?? [];
  return value === undefined || values.includes(value) ? values : [];
}

/**
 * İmleçteki sözcüğün rolü ayrıştırıcıdan gelir. Dosya ayrışmıyorsa rol, yazıldığı yerden okunur: önünde `(` olan tip, `:` olan alan,
 * alanın ardındaki sözcük onun değeridir. Dizgi içi insan metnidir ve rol taşımaz.
 * The role of the word at the cursor. In a file that does not parse it is read from its place: a type before `(`, a field
 * before `:`, a value after its field. A string is prose and has no role.
 */
function roleAt(doc: vscode.TextDocument, pos: vscode.Position): Word | undefined {
  const words = wordsOf(doc), known = wordAt(words, pos.line, pos.character);
  if (known) return known;
  const range = doc.getWordRangeAtPosition(pos, /[\p{L}_][\p{L}\p{N}_]*(-[\p{L}\p{N}_]+)*/u);
  if (!range || yazimDisiMi(satirlaraKadar(doc, pos), pos.line, range.start.character + 1)) return undefined;
  const line = doc.lineAt(pos.line).text, written = doc.getText(range);
  const word = (role: Word["role"], field?: string): Word | undefined => {
    const canonical = canonicalOf(written, role, field);
    // Ayrışan dosyada yalnız iki dilde aynı yazılan sözcük (`p0`, `logo`) buraya düşer. / In a parsed file only a word equal in both languages gets here.
    if (canonical === undefined || (words && wordFor(canonical, role, "en", field) !== canonical)) return undefined;
    return { line: pos.line + 1, column: range.start.character + 1, written, canonical, role, field };
  };
  const after = line.slice(range.end.character).trimStart();
  if (after.startsWith("(")) return word("type");
  if (after.startsWith(":")) return word("field");
  const owner = [...line.slice(0, range.start.character).matchAll(/([\p{L}_][\p{L}\p{N}_]*)\s*:/gu)].pop()?.[1];
  const field = owner && canonicalOf(owner, "field");
  return (field ? word("value", field) : undefined) ?? word("keyword");
}

function baloncuk(md: string, aralik: vscode.Range): vscode.Hover {
  return new vscode.Hover(new vscode.MarkdownString(md), aralik);
}
