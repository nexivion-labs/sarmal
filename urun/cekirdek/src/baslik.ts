// ═══════════════════════════════════════════════════════════════════════════
// baslik.ts — 🔤 TÜRKÇE BAŞLIK DÜZENİ (Founder hükmü 2026-08-26 · YUZ)
//
//   NEDEN VAR: yüzeyler insan içindir. Bir düğümün KODU makinenin kimliğidir ve
//   yüzeyde yer kaplamaktan başka iş görmez; tip zaten ikonun kendisiyle
//   söylenir. Geliştiricinin panelde okuması gereken tek şey ADdır ve o ad
//   düzgün bir başlık gibi yazılmalıdır.
//
//   NEDEN ÇEKİRDEKTE: kural tek bir yüzeyin değil BÜTÜN yüzeylerin kuralıdır —
//   yol haritası paneli, komut satırı çıktısı, üretilen belge yüzleri ve graf
//   raporu aynı işlevi çağırır. İki yerde iki yazım olursa aynı ad iki yüzeyde
//   farklı görünür ve kural sessizce çürür.
//
//   TÜRKÇE TUZAĞI: JavaScript'in varsayılan büyütmesi Türkçe'yi bozar —
//   "istanbul".toUpperCase() "ISTANBUL" verir, oysa doğrusu "İSTANBUL"dur; aynı
//   şekilde "IĞDIR".toLowerCase() "iğdir" verir, doğrusu "ığdır"dır. Bu yüzden
//   her dönüşüm yerel duyarlı biçimiyle ("tr") yapılır.
// ═══════════════════════════════════════════════════════════════════════════

import type { Lang } from "./vocabulary.ts";

/** Başlıkta küçük kalan bağlaç ve edatlar — Türkçe yazım kuralı: başlıkta her
 *  sözcüğün ilk harfi büyük yazılır, FAKAT bağlaçlar ile edatlar küçük kalır.
 *  Bir istisna: bağlaç başlığın İLK sözcüğüyse büyük yazılır. */
const KUCUK_KALANLAR = new Set([
  "ve", "ile", "ya", "veya", "ki", "de", "da", "ama", "fakat", "çünkü",
  "için", "göre", "gibi", "kadar", "ise", "hem", "ne", "yahut",
]);

/** Sözcük ayracı sayılan işaretler — kimlik yazımından (nexivion-labs) insan
 *  yazımına (Nexivion Labs) geçişi bunlar sağlar. */
const AYRAC = /[-_]+/g;

/**
 * İki dilli bir metnin ilk dil parçası. İki dilde yazılan alan her dili kendi bayrağıyla başlatır; ad yalnız
 * ilk dilden türer, yoksa iki dil tek bir ada yapışır (IKD-BIN-A11 ölçümü: "The Git order 🇹🇷 Git düzeni").
 * Bayrakla başlamayan metin olduğu gibi döner.
 * The first language part of a two-language text: each language starts with its flag, and a name comes from the
 * first one only. A text that does not start with a flag is returned as it is.
 */
export function ilkDilParcasi(metin: string): string {
  const bas = metin.replace(/^\s+/u, "");
  if (!/^\p{Regional_Indicator}{2}/u.test(bas)) return metin;
  const govde = bas.replace(/^\p{Regional_Indicator}{2}\s*/u, "");
  const sonraki = govde.search(/\p{Regional_Indicator}{2}/u);
  return sonraki < 0 ? govde : govde.slice(0, sonraki);
}

/** Türkçe duyarlı büyütme: i→İ ve ı→I ayrımı korunur. */
export function buyukTr(s: string): string {
  return s.toLocaleUpperCase("tr");
}

/** Türkçe duyarlı küçültme: I→ı ve İ→i ayrımı korunur. */
export function kucukTr(s: string): string {
  return s.toLocaleLowerCase("tr");
}

/** İlk harfinden sonra büyük harf taşıyan sözcük: MCP · TypeScript · FastAPI. / A word with a capital after its first letter. */
const WRITTEN_CAPITALS = /\p{L}.*\p{Lu}/u;

/**
 * Ad bütünüyle büyük harfle mi yazılmış? Yalnız böyle bir adda büyük harf ayırt edici değildir ve küçülür. Dört harfe
 * kadar tek sözcük (MCP) kısaltmadır, bağırma sayılmaz.
 * Is the whole name in capitals? Only then do capitals tell nothing and are lowered. A single word of up to four
 * letters (MCP) is an abbreviation, not a shout.
 */
function isShouted(words: readonly string[]): boolean {
  if (words.some((word) => /\p{Ll}/u.test(word))) return false;
  return words.length > 1 || (words[0]!.match(/\p{L}/gu) ?? []).length > 4;
}

/** Tek sözcüğü başlık biçimine çevirir: ilk harf büyük, kalanı küçük.
 *  Sözcüğün başındaki noktalama ve emoji atlanır — ilk HARF büyütülür. */
function sozcukBaslik(sozcuk: string): string {
  const kucuk = kucukTr(sozcuk);
  const i = [...kucuk].findIndex((c) => /\p{L}/u.test(c));
  if (i < 0) return sozcuk;                      // harf yok (emoji, sayı, işaret)
  const dizi = [...kucuk];
  dizi[i] = buyukTr(dizi[i]);
  return dizi.join("");
}

/**
 * Bir adı Türkçe başlık düzenine çevirir.
 *
 * Kural: her sözcüğün ilk harfi büyük, kalan harfleri küçüktür; bağlaç ve
 * edatlar küçük kalır, ancak ilk sözcük her hâlde büyük yazılır. Kimlik
 * yazımındaki tire ve alt çizgi sözcük ayracı sayılır.
 *
 * Yazarın büyük harfi korunur: kısaltma ve ürün adı (MCP, TypeScript) yazıldığı gibi kalır.
 * The author's capitals stay: an abbreviation or a product name is kept as written.
 *
 * Örnek: `"nexivion-labs"` → `"Nexivion Labs"`,
 *        `"kimlik ve zemin"` → `"Kimlik ve Zemin"`,
 *        `"v1 omurga göçü"` → `"V1 Omurga Göçü"`.
 */
export function baslikDuzeni(ad: string, lang: Lang = "tr"): string {
  if (lang === "en") return englishTitle(ad);
  const duz = ad.replace(AYRAC, " ").replace(/\s+/g, " ").trim();
  if (!duz) return ad;
  const sozcukler = duz.split(" ");
  const shouted = isShouted(sozcukler);
  return sozcukler
    .map((s, i) => {
      const yalin = kucukTr(s.replace(/[^\p{L}]/gu, ""));
      if (i > 0 && KUCUK_KALANLAR.has(yalin)) return kucukTr(s);
      return !shouted && WRITTEN_CAPITALS.test(s) ? s : sozcukBaslik(s);
    })
    .join(" ");
}

/** Başlıkta küçük kalan İngilizce sözcükler. / English words that stay small in a title. */
const SMALL_WORDS = new Set([
  "a", "an", "the", "and", "or", "nor", "but", "of", "to", "in", "on", "at", "by", "for", "from", "with", "as", "is", "vs", "via", "per",
]);
const TURKISH_LETTER = /[çğışöüÇĞİŞÖÜ]/;

/**
 * İngilizce yazılmış dosyadaki adın başlığı: yazılan büyük harf korunur ("API Gateway"), yalnız küçük harfle
 * başlayan sözcük büyür. Ad Türkçe harf taşıyorsa baştaki "i" yine "İ" olur, çünkü adı kullanıcı yazmıştır.
 * The title of a name in an English file: written capitals stay ("API Gateway"), only words that start small
 * grow. A name with Turkish letters keeps the Turkish "İ", because the name is the author's own text.
 */
function englishTitle(ad: string): string {
  const trimmed = ad.trim().replace(/\s+/g, " ");
  // Boşluksuz ad kimlik yazımıdır (nexivion-labs); boşluklu adda tire sözcüğün parçasıdır (real-time).
  // A name without a space is an identifier; with spaces the hyphen belongs to the word.
  const words = (/\s/.test(trimmed) ? trimmed.replace(/_+/g, " ") : trimmed.replace(AYRAC, " ")).trim().split(/\s+/);
  if (!words[0]) return ad;
  const upper = (letter: string): string => (TURKISH_LETTER.test(ad) ? buyukTr(letter) : letter.toUpperCase());
  return words.map((word, i) => {
    if (/\p{Lu}/u.test(word) || (i > 0 && SMALL_WORDS.has(word))) return word;   // API · iPhone
    if (i > 0 && TURKISH_LETTER.test(ad) && KUCUK_KALANLAR.has(word)) return word;
    return word.replace(/\p{L}/u, upper);
  }).join(" ");
}

/** Ad başlık düzeninde mi? Tanı bu yüklemi kullanır; dönüşüm sonucu kendisiyle
 *  aynıysa ad zaten düzgündür. */
export function baslikDuzenindeMi(ad: string): boolean {
  return ad === baslikDuzeni(ad);
}

/**
 * Bir düğümün yüzeyde okunacak adı.
 *
 * Ad varsa başlık düzenine çevrilir; ad yoksa KOD olduğu gibi yazılır. Kod bir
 * kimliktir, başlık değildir: `YTK-A01` yüzeyde `Ytk A01` olamaz, çünkü o
 * yazım artık hiçbir düğümü adlandırmaz ve gezinmeyi kırar. Dönüşüm yalnız
 * ada uygulanır; bütün yüzeyler adı bu tek kapıdan alır (Founder turu
 * 2026-08-27 · bulgu ①: `baslikDuzeni(ad ?? kod)` kodu da başlık düzenine
 * sokuyordu).
 *
 * `lang` adın yazıldığı dosyanın dilidir; Türkçe kural İngilizce adı bozar ("Invoice" → "İnvoice").
 * `lang` is the language of the file that carries the name; the Turkish rule breaks an English name.
 */
export function yuzeyAdi(ad: string | undefined, kod: string, lang: Lang = "tr"): string {
  return ad ? baslikDuzeni(ad, lang) : kod;
}

/** `hedefTarih` alanından yüzeyde gösterilecek kısa tarih rozeti üretir.
 *  Faz adları ay bilgisini metinde taşımaz (Founder hükmü 2026-08-26); zaman
 *  bilgisi ADIN İÇİNDE değil, satırın kenarında yaşar ve kaynağı `hedefTarih`
 *  alanıdır — böylece tek yerde durur ve elle yazılmış ay adıyla çelişemez. */
const AYLAR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

/** Satır dardır: ay üç harfle yazılır ("2 Sep"), yoksa sayaç kırpılır. / The row is narrow, so the month has three letters. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

export function tarihRozeti(hedefTarih: string | undefined): string {
  if (!hedefTarih) return "";
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(hedefTarih.trim());
  if (!m) return "";
  const yil = Number(m[1]); const ay = Number(m[2]);
  if (ay < 1 || ay > 12) return "";
  if (m[3] === undefined) return `${AYLAR[ay - 1]} ${yil}`;
  const gun = Number(m[3]);
  if (gun < 1 || gun > 31) return `${AYLAR[ay - 1]} ${yil}`;
  // Gün adı UTC'den okunur: yerel saat dilimi tarihi bir gün kaydırabilir ve
  // aynı plan iki makinede iki farklı gün adı gösterir; bu sapma sessizdir.
  const d = new Date(Date.UTC(yil, ay - 1, gun));
  return `${gun} ${AYLAR[ay - 1]} ${yil} ${GUNLER[d.getUTCDay()]}`;
}

/** Satırda duran KISA tarih: gün ve ay. Yıl yalnız içinde bulunulan yıldan
 *  farklıysa yazılır ve gün adı hiç yazılmaz — ikisi de satırı uzatır ve ağaç
 *  görünümünde uzun satır sayacı kırptırır. Tam tarih hover'da yaşar; yüzey
 *  kısalığı bilgiyi silmez, yerini değiştirir. */
export function tarihRozetiKisa(hedefTarih: string | undefined, buYil?: number, lang: Lang = "tr"): string {
  if (!hedefTarih) return "";
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(hedefTarih.trim());
  if (!m) return "";
  const yil = Number(m[1]); const ay = Number(m[2]);
  if (ay < 1 || ay > 12) return "";
  const month = (lang === "en" ? MONTHS : AYLAR)[ay - 1]!;   // okuyanın dili / the language of the reader
  const simdi = buYil ?? new Date().getFullYear();
  const yilEki = yil === simdi ? "" : ` ${yil}`;
  if (m[3] === undefined) return `${month}${yilEki}`;
  const gun = Number(m[3]);
  if (gun < 1 || gun > 31) return `${month}${yilEki}`;
  return `${gun} ${month}${yilEki}`;
}
