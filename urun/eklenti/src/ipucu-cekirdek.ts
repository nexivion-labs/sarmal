// ═══════════════════════════════════════════════════════════════════════════

import { kararMetniIpucuEki } from "./yuzey-metinleri.ts";
import { MADDE_KUYRUGU } from "../../cekirdek/src/kimlik.ts";
import { canonicalOf } from "../../cekirdek/src/vocabulary.ts";
import { spellings } from "./file-words.ts";
import type { DugumTuru } from "../../cekirdek/src/sozdizim.ts";
// ipucu-cekirdek.ts — 💡 İpucu SAF çekirdeği (NTK-A01 kapanış kalemi)
//
//   Hover penceresinin veri mantığı vscode'suz tek yerde yaşar:
//   ① kodTanimlariTara — bir .sar metnindeki `kod: X` bildirimlerini bulur;
//     Karar düğümlerinde HÜKMÜ de yakalar (K-XX atfına gelen kullanıcı, hükmü
//     dosya açmadan ipucu penceresinde okur — Founder isteği).
//   ② kararMetniEki — hüküm ipucu metnine iner: etiket kendini açıklar,
//     başlıkla aynıysa yinelenmez, okunur uzunlukta kesilir.
//   ③ blokIcindeMi — imleç -->| |<-- belge bloğunun içinde mi (karakter
//     hassas): blok içinde parametre/tip ipuçları susar, KOD atfı istisnadır.
//   ④ yorumIcindeMi — imleç bir yorumun içinde mi (satır yorumu ya da çok
//     satırlı blok yorumu). Yorum da belge bloğu gibi insan metnidir ve aynı
//     susma kuralına bağlıdır; KOD atfı orada da istisnadır.
//   Fikstürlü sınama: sinama/atif-ipucu.test.ts.
// ═══════════════════════════════════════════════════════════════════════════

export interface KodTanimi { kod: string; satir: number; tip: string; ne: string; hukum?: string; ozet?: string }

// ── HST-YUZ-A05 · Noktalı madde kodu ipucuda da TEK sözcedir ─────────────────
//   İpucu KOD atfını üç yerde tanır: insan metninde (belge bloğu, yorum) sözce bu
//   desenle seçilir, kod bölgesinde genel sözcük deseninin bulduğu kelime bu
//   biçimle sınanır ve kart, aşağıdaki tanım taramasının kaydından okunur. Üçü de
//   madde kuyruğunu çekirdeğin kimlik deseninden alır (kimlik.ts MADDE_KUYRUGU).
//   Kuyruksuz hâlde `ORK-1.2` üzerine gelen okuyucu üst maddenin kartını görüyor,
//   `kod: ORK-1.2` satırı da ORK-1 adıyla kaydediliyordu. Ad alanı (`::`) bu
//   desenlere bilinçle eklenmemiştir; ipucunun ad alanı davranışı bu Adımın dışındadır.
const IPUCU_KOD_GOVDESI = String.raw`[\p{Lu}][\p{Lu}\p{N}]*(-[\p{Lu}\p{N}]+)+`;

/** İpucunun KOD sözcesi (getWordRangeAtPosition deseni): tireli BÜYÜK-harf kimlik + madde kuyruğu. */
export const IPUCU_KOD_SOZCESI = new RegExp(`${IPUCU_KOD_GOVDESI}${MADDE_KUYRUGU}`, "u");

const IPUCU_KOD_BICIMI = new RegExp(`^(?:${IPUCU_KOD_SOZCESI.source})$`, "u");

/** Kelimenin tamamı ipucunun tanıdığı KOD biçiminde mi (madde kuyruğu dâhil)? */
export function ipucuKodBicimliMi(kelime: string): boolean {
  return IPUCU_KOD_BICIMI.test(kelime);
}

// ── HST-YUZ-A06 · Adlı tanımın tipi anahtar sözcüktür ────────────────────────
//   Ayrıştırıcı iki bildirimi ADLI okur: `Kural ad( … )` ile `Tip Ad( … )`
//   (ayristirici.ts ayristirTanim). Bu iki biçimde paranteze bitişik sözcük
//   tanımın adıdır ve tip, önündeki anahtar sözcüktür. Satır taraması da
//   sözdizimi ağacı yedeği de adı tip sayıyordu ve kart başlığı Kuralın tipi
//   yerine adını gösteriyordu. Eşleme tek yerde durur ve iki yol da ondan okur.
const TANIM_TIPLERI: Readonly<Partial<Record<DugumTuru, string>>> = { kuralTanım: "Kural", tipTanım: "Tip" };

// Alan ve tip adları iki dilde yazılabilir; desenler sözlükten kurulur, kayda asıl ad girer.
// Field and type names are read in both languages; the record keeps the canonical name.
const NE_ALANI = new RegExp(String.raw`\b${spellings("field", ["ne"])}:\s*"([^"]*)"`, "u");
const KARAR_ALANI = new RegExp(String.raw`\b${spellings("field", ["karar"])}:\s*"([^"]*)"`, "u");
// \b Türkçe harfte çalışmaz (ö kelime-dışı sayılır) — harf-öncesi lookbehind kullanılır
const OZET_ALANI = new RegExp(String.raw`(?<![\p{L}\p{N}_])${spellings("field", ["özet"])}:\s*"([^"]*)"`, "u");

const KOD_TANIMI = new RegExp(
  String.raw`(?:(?<anahtar>${spellings("keyword", Object.values(TANIM_TIPLERI))})\s+)?(?<ad>[\p{L}][\p{L}\p{N}_]*)\(\s*(?:[^)]*?\s)?${spellings("field", ["kod"])}:\s*(?<kod>[\p{Lu}][\p{Lu}\p{N}-]*${MADDE_KUYRUGU})`, "u");

/** Bir .sar metnindeki `kod: X` bildirimlerini satır satır tarar (ilk kazanan — dedup çağırandadır). */
export function kodTanimlariTara(metin: string): KodTanimi[] {
  const tanimlar: KodTanimi[] = [];
  const satirlar = metin.split("\n");
  for (let i = 0; i < satirlar.length; i++) {
    const es = KOD_TANIMI.exec(satirlar[i]);
    if (!es?.groups) continue;
    const yazilan = es.groups.anahtar ?? es.groups.ad;
    const tip = canonicalOf(yazilan, es.groups.anahtar ? "keyword" : "type") ?? yazilan;
    let ne = NE_ALANI.exec(satirlar[i])?.[1] ?? "";
    for (let j = i + 1; !ne && j < Math.min(i + 8, satirlar.length); j++)
      ne = NE_ALANI.exec(satirlar[j])?.[1] ?? "";
    // NTK-A01: Karar düğümünün HÜKMÜ de yakalanır — ipucu penceresi hükmü dosya açmadan gösterir.
    // NTK-A09: ÖZET de yakalanır — özet taşıyan kararın ipucusu ÖNCE özeti gösterir
    // (bağlamsız-okunur tek paragraf; ham hüküm tarihçe olarak altta kalır).
    let hukum: string | undefined;
    let ozet: string | undefined;
    if (tip === "Karar") {
      for (let j = i; j < Math.min(i + 16, satirlar.length); j++) {
        if (!hukum) hukum = KARAR_ALANI.exec(satirlar[j])?.[1];
        if (!ozet) ozet = OZET_ALANI.exec(satirlar[j])?.[1];
        if (hukum && ozet) break;
      }
    }
    tanimlar.push({ kod: es.groups.kod, satir: i, tip, ne, hukum, ozet });
  }
  return tanimlar;
}

/** Kararın hüküm metni ipucu penceresine iner — başlıkla aynıysa yinelenmez, 420 karakterde
 *  kesilir. NTK-A09: özet varsa ÖNCE özet gösterilir (bağlamsız-okunur paragraf); ham hüküm
 *  tarihçe olarak altında kalır. */
export function kararMetniEki(kayit: { ne: string; hukum?: string; ozet?: string }): string {
  const kes = (m: string): string => (m.length > 420 ? m.slice(0, 420) + "…" : m);
  return kararMetniIpucuEki(
    kayit.ozet ? kes(kayit.ozet) : undefined,
    kayit.hukum && kayit.hukum !== kayit.ne ? kes(kayit.hukum) : undefined,
  );
}

// ── VIT-GRAF-A14 · AST yedeği ────────────────────────────────────────────────
//   Ölçülmüş kusur: satır-regex'li kodTanimlariTara, widget açılışıyla `kod:`
//   AYRI satırlarda yazılmış 297 tanımı (2353 AST tanımının %13'ü) kaçırıyor —
//   Founder o kodların üstüne gelince ipucu penceresi BOŞ kalıyordu. Yedek,
//   ayrıştırıcının gördüğünü kullanır (dugumBaglami — kimlik.ts, DIL-2 tek
//   çekirdek); yalnız regex kaçırdığında devreye girer, davranış eklemesi
//   dışında hiçbir mevcut ipucu değişmez.

import { dugumBaglami } from "../../cekirdek/src/kimlik.ts";

/** Bir kaynak metinde kodun AST-tabanlı özeti: tip + ad + ne (kırıkta undefined). SAF. */
export function tanimOzetiCikar(metin: string, kod: string): { tip: string; ad?: string; ne?: string } | undefined {
  const baglam = dugumBaglami(metin, kod);
  if (!baglam) return undefined;
  const ne = baglam.alanlar.find(([alan]) => alan === "ne")?.[1];
  // HST-YUZ-A06: adlı tanımda düğümün adı tip değildir; tip, tanım türünün anahtar sözcüğüdür.
  return { tip: TANIM_TIPLERI[baglam.tur] ?? baglam.dugum.tip, ad: baglam.dugum.ad, ne };
}

/**
 * İmleç bir YORUMUN içinde mi? Hem eğik çizgi çiftiyle açılan satır yorumu,
 * yani imden satır sonuna kadarki bölge, hem de yıldızlı imlerle açılıp
 * kapanan çok satırlı blok yorumu bu soruya evet cevabı verir.
 *
 * HÜKMÜN DOĞUŞU. İpucu sağlayıcısı belge bloklarını susturuyor fakat yorumları
 * susturmuyordu; Founder bu boşluğu ekran görüntüsüyle sahada gösterdi
 * (HTR-IPUCU-YORUM-KORUMASI · 2026-08-08). Yorumdaki sıradan Türkçe "her"
 * sözcüğünün üstüne gelen okuyucuya motor Sarmal koleksiyon kartını açıyor ve
 * okuru yanıltıyordu. Yorum satırı da belge bloğu gibi insan metnidir,
 * dolayısıyla aynı korumayı hak eder.
 *
 * TARAMA BELİRTEÇLEYİCİNİN KURALLARINI AYNALAR ve konuma dek yürür: bir dizgi
 * içindeki eğik çizgi çifti yorum sayılmaz, belge bloğunun içindeki yorum imi de
 * yorum sayılmaz, çünkü orayı `blokIcindeMi` kendi kuralıyla karşılar. Gerekçesi
 * şudur: bir imi bağlamından koparıp aramak, kaynağın söz dizimini bilmeyen bir
 * tahmine döner ve yanlış yerde susarak gerçek ipucunu öldürür.
 */
export function yorumIcindeMi(satirlar: readonly string[], satir: number, sutun: number): boolean {
  let blokYorum = false, ucluDizgi = false, belgeBlok = false;
  for (let s = 0; s <= satir && s < satirlar.length; s++) {
    const metin = satirlar[s];
    const sinir = s === satir ? sutun : metin.length;
    let j = 0;
    while (j < sinir) {
      if (belgeBlok) {
        const kapa = metin.indexOf("|<--", j);
        if (kapa === -1 || kapa >= sinir) { j = sinir; break; }
        belgeBlok = false; j = kapa + 4; continue;
      }
      if (blokYorum) {
        const kapa = metin.indexOf("*/", j);
        if (kapa === -1 || kapa >= sinir) { j = sinir; break; }
        blokYorum = false; j = kapa + 2; continue;
      }
      if (ucluDizgi) {
        const kapa = metin.indexOf('"""', j);
        if (kapa === -1 || kapa >= sinir) { j = sinir; break; }
        ucluDizgi = false; j = kapa + 3; continue;
      }
      if (metin.startsWith("-->|", j)) { belgeBlok = true; j += 4; continue; }
      if (metin.startsWith("/*", j)) { blokYorum = true; j += 2; continue; }
      if (metin.startsWith("//", j)) {
        if (s === satir) return true;   // imleç satır yorumunun içindedir
        break;                          // satır yorumu satır sonunda biter
      }
      if (metin.startsWith('"""', j)) { ucluDizgi = true; j += 3; continue; }
      if (metin[j] === '"') {           // tek satır dizgi (kaçış destekli)
        let k = j + 1;
        while (k < metin.length && metin[k] !== '"') { if (metin[k] === "\\") k++; k++; }
        j = k + 1; continue;
      }
      j++;
    }
    // Kapanmamış blok yorumu imleç satırına taşmışsa imleç o yorumun içindedir.
    if (s === satir && blokYorum) return true;
  }
  return false;
}

/** İmleç bir -->| ... |<-- belge bloğunun İÇİNDE mi? (karakter hassas) */
export function blokIcindeMi(satirlar: readonly string[], satir: number, sutun: number): boolean {
  let icerde = false;
  for (let s = 0; s <= satir && s < satirlar.length; s++) {
    const metin = satirlar[s];
    const sinir = s === satir ? sutun : metin.length;
    let j = 0;
    while (j < sinir) {
      if (!icerde) {
        const ac = metin.indexOf("-->|", j);
        if (ac === -1 || ac >= sinir) break;
        icerde = true; j = ac + 4;
      } else {
        const kapa = metin.indexOf("|<--", j);
        if (kapa === -1 || kapa >= sinir) break;
        icerde = false; j = kapa + 4;
      }
    }
  }
  return icerde;
}
