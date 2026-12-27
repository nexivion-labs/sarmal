// ═══════════════════════════════════════════════════════════════════════════
// beceri-karti.ts — 📚 KONU KARTI ARAMASI (tek kaynak · BKM-DNT-A16)
//
//   `ogret { konu }` çağrısı bir Beceri kartının TAM metnini döndürür. Arama
//   mantığı bugüne dek yalnız MCP aracının gövdesinde yaşıyordu; CLI ikizi ise
//   konu verildiğinde "konu kartları henüz yolda" diyip karşılama kartını
//   basıyordu. İki yüz aynı soruya iki farklı cevap veriyordu ve CLI'nin cevabı
//   yanlıştı (YUZ-1.2 çift-kaynak yasağı). Arama buraya taşındı; iki yüz de
//   buradan okur.
//
//   ANAHTAR SIKIŞTIRMASI — ölçülmüş kusurun onarımı (2026-09-10): eski anahtar
//   yalnız küçük harfe indirip alfanümerik olmayanı alt çizgiye çeviriyordu.
//   Bu yüzden "çalışma alanı" anahtarı `çalışma_alanı` oluyor, dosya adı ise
//   ASCII yazıldığı için `calisma_alani` kalıyor ve kart HİÇ bulunamıyordu;
//   aynı biçimde "ÇalışmaAlanı" yazımı ayırıcı taşımadığı için hiçbir dosya
//   adına denk düşmüyordu. Anahtar artık Türkçe harfleri ASCII karşılığına
//   indirir ve BÜTÜN ayırıcıları düşürür; böylece "çalışma alanı",
//   "ÇalışmaAlanı", "calisma-alani" ve "BCR-CALISMA-ALANI" aynı karta varır.
//
//   Raf, ÜRÜNÜN kendi `ogreti/ogrenme/` rafıdır ve adresi çağıranın çalışma
//   dizinine değil kurulumun kendi konumuna bağlıdır; kartlar bu yüzden BOŞ bir
//   dizinde de okunur — doğuş anının öğretisi bu sözleşmeye dayanır.
// ═══════════════════════════════════════════════════════════════════════════

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "./ayristirici.ts";
import { belirtecle } from "./belirtec.ts";
import type { Dugum } from "./sozdizim.ts";
import { translateText } from "./translate-text.ts";
import type { Lang } from "./vocabulary.ts";

/** Ürünün kendi öğrenme rafı — kurulum köküne göre çözülür (çalışma dizininden bağımsız). */
export const OGRENME_RAFI = fileURLToPath(new URL("../../../ogreti/ogrenme/", import.meta.url));

/** Türkçe harfleri ASCII'ye indiren küçük-harf tablosu (arama anahtarı için). */
const ASCII_KARSILIK: Readonly<Record<string, string>> = {
  "ç": "c", "ğ": "g", "ı": "i", "i̇": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u",
};

/**
 * Bir konuyu ya da kodu karşılaştırılabilir anahtara indirger: Türkçe küçük harf →
 * ASCII karşılık → alfanümerik olmayan her şeyin düşürülmesi. Saf işlev.
 */
export function kartAnahtari(metin: string): string {
  return metin
    .toLocaleLowerCase("tr")
    .replace(/[çğıi̇öşüâîû]/gu, (h) => ASCII_KARSILIK[h] ?? h)
    .replace(/[^a-z0-9]+/gu, "");
}

/** Dosyadaki ilk Beceri kartının kodu; iki dilde de ayrıştırıcıdan okunur. / Id of the first skill card, read through the parser. */
function skillId(source: string): string | undefined {
  let id: string | undefined;
  const walk = (node: Dugum): void => {
    if (id !== undefined) return;
    if (node.ad === "Beceri") id = [...node.parametreler, ...node.ozellikler].find((p) => p.ad === "kod")?.deger.metin;
    node.cocuklar.forEach(walk);
  };
  try { ayristir(belirtecle(source)).bildirimler.forEach(walk); } catch { /* kırık kart dosya adıyla bulunur / a broken card is found by its file name */ }
  return id;
}

export interface KartSonucu {
  readonly metin: string;
  readonly isError: boolean;
}

/**
 * Konuya karşılık gelen Beceri kartının tam metnini döndürür. Eşleşme iki yoldan
 * kurulur: kartın kendi `Beceri( kod: … )` kimliği ya da dosya adı. Bulunamayan
 * konu ham hataya düşmez; mevcut kartları sayan bir koridor iletisi döner (YAS-3.4).
 */
export function beceriKartiBul(konu: string, rafi: string = OGRENME_RAFI, dil: Lang = "tr"): KartSonucu {
  const y = (tr: string, en: string): string => (dil === "en" ? en : tr);
  const anahtar = kartAnahtari(konu);
  if (!anahtar) {
    return { metin: y("✖ ogret bir konu ister — kullanım: ogret { konu: \"calisma-alani\" }. Karşılama kartı için konusuz çağır.",
      "✖ ogret needs a topic — usage: ogret { konu: \"calisma-alani\" }. Call it without a topic for the welcome card."), isError: true };
  }
  let adaylar: string[];
  try {
    adaylar = readdirSync(rafi).filter((a) => a.endsWith(".sar")).sort();
  } catch (e) {
    return { metin: y(`✖ ogrenme rafı okunamadı: ${(e as Error).message}`, `✖ The learning shelf could not be read: ${(e as Error).message}`), isError: true };
  }
  for (const dosya of adaylar) {
    let icerik: string;
    try {
      icerik = readFileSync(join(rafi, dosya), "utf8");
    } catch { continue; }
    const kod = skillId(icerik);
    const kodEs = kod !== undefined && kartAnahtari(kod) === anahtar;
    if (kodEs || kartAnahtari(dosya.replace(/\.sar$/u, "")).includes(anahtar)) {
      // Kartın cümleleri yazıldığı dilde kalır; dilin sözcükleri okuyanın diline çevrilir. / The sentences stay, the words of the language follow the reader.
      // Çevrilmiş kart `en/` altındadır; `.sar.txt` olduğu için denetim onu ikinci tanım saymaz. / A translated card lives in `en/`; as `.sar.txt` it is no second definition for the check.
      const english = join(rafi, "en", `${dosya}.txt`);
      if (dil === "en" && existsSync(english)) return { metin: `📚 ${readFileSync(english, "utf8")}`, isError: false };
      return { metin: y(`📚 ${dosya} (ogreti/ogrenme/ rafı — kartın tam metni):`, `📚 ${dosya} (from the learning shelf — the full card; its text is Turkish):`) +
        `\n\n${dil === "en" ? translateText(icerik, "en").text : icerik}`, isError: false };
    }
  }
  return {
    metin: y(`✖ '${konu}' ile eşleşen beceri kartı bulunamadı. Mevcut kartlar: ${adaylar.join(" · ")}\n\nKarşılama kartı için konusuz çağır.`,
      `✖ No skill card matches '${konu}'. Cards: ${adaylar.join(" · ")}\n\nCall it without a topic for the welcome card.`),
    isError: true,
  };
}
