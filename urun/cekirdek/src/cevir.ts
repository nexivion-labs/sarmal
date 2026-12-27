// ═══════════════════════════════════════════════════════════════════════════
// cevir.ts — Sarmal çeviri katmanı (DÖRT sözlük, tek kapı)
//
//   ① dil-sozlugu.json → Sarmal keyword i18n (Ekran↔Screen) · view-layer (karar A)
//   ② ogreti/bilgi/tasarim_sozlugu/kayit.json → TR kavram → Flutter/React/SwiftUI + arkayüz
//      (kapsayıcı→Container; TEK KANON — TIP-3 ②: eski ikiz stack-eslemesi.json emekli)
//   ③ tasarim-terimleri.md → TR↔EN tasarım kavramı (hover↔üzerine gelme)
//   ④ sarmal-kavramlari.json → Sarmal'IN KENDİ kavramı (koni · kavuşum) + kanonik dayanağı
//
//   DÖRDÜNCÜ SÖZLÜK NEDEN AÇILDI (V1B-KAVRAM-A01 · 2026-08-22): ilk üç sözlük
//   başka soruların evidir ve Sarmal'ın kendi mimari kavramları hiçbirine ait
//   değildir. Ölçüm bunu gösterdi: `koni` dört belgede geçiyordu ve hiçbirinde
//   tanımlı değildi, `kavuşum` ise motorca zorlanıyor olmasına karşın kavram
//   aracında hiç bulunamıyordu. Aracın kendi metni de bunu "kanonda böyle bir
//   kavram yaşamıyor" diye bildiriyordu, oysa kavram kanonda yaşıyordu; sorgu
//   yüzeyi ile kanon ayrışmıştı. Bu sözlük o ayrışmayı kapatır ve tanım yerine
//   kanonun özetini artı kaynağını taşır — hüküm yalnız kaynağında yaşar.
//
//   Kanonik = TR (Türkçe-öncelik). Dosya iki dilde de yazılabilir: cümle okuyanın, adlar dosyanın
//   dilindedir (IKD-DIL-A05). / A file may be written in both languages: the sentence follows the
//   reader, the names follow the file.
//   İlk etap diller: tr, en (az/ar yapısı hazır — Founder doldurur). SIFIR bağımlılık (STR-3.1).
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { conceptsNamed } from "./concept-names.ts";
import { nameAsInFile } from "./message-names.ts";
import { readerLanguage } from "./reader-language.ts";
import { VOCABULARY_DATA as DATA } from "./vocabulary-data.ts";
import { canonicalOf, toLower, wordFor, type Lang } from "./vocabulary.ts";

// Eklenti gömülü sözlüğü `dilSozlugunuBagla` ile bağladığı için bu yol o
// çalışma zamanında hiç kurulmamalıdır. CLI/MCP disk yolunu yalnız ilk gerçek
// okumada çözer; böylece CJS bundle modül yüklenirken boş `import.meta.url`
// üzerinden URL kurmaya çalışmaz.
const oku = (ad: string): string => readFileSync(fileURLToPath(new URL(
  `../../../oz/ceviri/${ad}`,
  import.meta.url,
)), "utf8");

// ── ① dil sözlüğü (keyword i18n) ─────────────────────────────────────────────
export interface DilSozlugu {
  diller: string[];
  widget: Record<string, Record<string, string>>;
  kenar: Record<string, Record<string, string>>;
  parametre: Record<string, Record<string, string>>;
  deger: Record<string, Record<string, Record<string, string>>>;
  widgetNe: Record<string, Record<string, string>>;
  kenarNe: Record<string, Record<string, string>>;
  semaKural: Record<string, Record<string, string>>;
  aileNe: Record<string, Record<string, string>>;
  aileAdi: Record<string, Record<string, string>>;
  agacMetaforuNe: Record<string, Record<string, string>>;
  agacOrgani: Record<string, Record<string, string>>;
  karneDerece: Record<string, Record<string, string>>;
  karneBilesen: Record<string, Record<string, string>>;
  /** Kanonun `yetkiSozlugu` kademe tarifleri (L1–L6); kademe kodu çevrilmez. */
  yetkiNe: Record<string, Record<string, string>>;
  /**
   * Şema alan dizgelerinin tarifi (KOD-INGILIZCE-YUZ): anahtar kanondaki dizgenin kendisidir
   * ("etkiler (kenar: …)"), İngilizce hane alanın adını ve enum değerlerini aynen
   * taşır. Tamamlama ve imza yardımı İngilizce dilde bu haneyi gösterir.
   */
  semaAlani?: Record<string, Record<string, string>>;
  keywords?: Record<string, Record<string, string>>;
  docTags?: Record<string, Record<string, string>>;
  diagnosticIds?: Record<string, Record<string, string>>;
  /** `parametre` ve `deger` içinde kanon şemasında yaşamayan sözcükler ve kökenleri. / Words no canon schema lists, with their origin. */
  beyondCanon?: { parametre: Record<string, "engine" | "observed">; deger: Record<string, Record<string, "engine" | "observed">> };
}
let _dil: DilSozlugu | undefined;
function dilSozlugu(): DilSozlugu {
  return (_dil ??= JSON.parse(oku("dil-sozlugu.json")) as DilSozlugu);
}

/** Paketleyici sözlüğü gövdeye gömdüğünde disk okuması yerine aynı kanonu bağlar. */
export function dilSozlugunuBagla(sozluk: DilSozlugu): void {
  _dil = sozluk;
}

/**
 * Sözlüğün salt okunur bütünü. İngilizce yüz ölçeri (ingilizce-yuz.ts) dosyada
 * yazılabilen adların evrenini buradan kurar; ikinci bir ad çizelgesi doğmaz.
 */
export function dilSozluguAl(): Readonly<DilSozlugu> {
  return dilSozlugu();
}

export type DuzYaziBolumu =
  | "widgetNe"
  | "kenarNe"
  | "semaKural"
  | "aileNe"
  | "aileAdi"
  | "agacMetaforuNe"
  | "agacOrgani"
  | "karneDerece"
  | "karneBilesen"
  | "yetkiNe"
  | "semaAlani";

/**
 * Düzyazıdaki ad jetonlarının okunuş kipi (KOD-INGILIZCE-YUZ · Founder hükmü 2026-10-10).
 * Sözlüğün İngilizce düzyazısı dosyaya yazılan bir adı (tip, kenar, alan ya da
 * enum değeri) düz sözcük olarak değil `⟦…⟧` jetonuyla taşır ve jetonu okuma
 * yüzü çözer:
 *
 *   `kaynak` — jeton Türkçe adı anar; Türkçe dosyayı anlatan yüz bu kiple okur.
 *   `ceviri` — jeton İngilizce adı anar (`Step`, `dependsOn:`); İngilizce dosyayı
 *              anlatan yüz bu kiple okur.
 *
 * Kip yerine dosyanın dili de verilebilir: `tr` kaynak, `en` ceviri demektir. Adlar
 * dosyayı, cümle okuyanı izler (IKD-DIL-A05).
 * Instead of a mode the language of the FILE may be given: the names follow the file,
 * the sentence follows the reader.
 *
 * Jeton biçimleri: `⟦Adım⟧` ad · `⟦a:Adım⟧` ya da `⟦A:Adım⟧` belirsiz tanımlıkla
 * ad (tanımlık okunan ada göre seçilir: "an Adım" ama "a Step") · `⟦Adım|s⟧`
 * çoğul ("Adım nodes" ama "Steps") · `⟦durum=revize⟧` alan kapsamlı enum değeri.
 */
export type AdKipi = "kaynak" | "ceviri" | Lang;

const AD_JETONU = /⟦(?:([aA]):)?([^⟧|=]+)(?:=([^⟧|]+))?(\|s)?⟧/gu;
const UNLU_BASI = /^[AEIOUİÖÜaeiouıöü]/u;

function jetonKarsiligi(ad: string, dil: CiktiDili): string {
  const s = dilSozlugu();
  // Anahtar sözcük, belge etiketi ve tanı kimliği de jeton olabilir. / Keywords, document tags and diagnostic ids may be tokens too.
  for (const table of [s.widget, s.kenar, s.parametre, s.keywords, s.docTags, s.diagnosticIds]) {
    const word = table?.[ad]?.[dil];
    if (word !== undefined) return word;
  }
  return ad;
}

/** Alanın değeri ya da dile ait harita anahtarı (`kişiler=hitap`). / A value of the field or a map key the language owns. */
function valueTokenWord(field: string, value: string, lang: CiktiDili): string {
  return canonicalOf(value, "value", field) ? wordFor(value, "value", lang, field) : wordFor(value, "mapKey", lang, field);
}

function ingilizceCogul(ad: string): string {
  if (/[^aeiou]y$/u.test(ad)) return `${ad.slice(0, -1)}ies`;
  if (ad.endsWith("f")) return `${ad.slice(0, -1)}ves`;   // Shelf → Shelves
  return /(?:s|sh|ch|x)$/u.test(ad) ? `${ad}es` : `${ad}s`;
}

/** Bir düzyazıdaki ad jetonlarını seçilen kiple çözer; jetonsuz metin olduğu gibi döner. */
export function adJetonlariniCoz(metin: string, dil: CiktiDili, kip: AdKipi): string {
  if (!metin.includes("⟦")) return metin;
  const turkish = kip === "kaynak" || kip === "tr";
  return metin.replace(AD_JETONU, (_jeton, tanimlik: string | undefined, ad: string, deger: string | undefined, cogul: string | undefined) => {
    let yuz: string;
    if (deger !== undefined) yuz = turkish ? deger : valueTokenWord(ad, deger, dil);
    else if (canonicalOf(ad, "diagnostic") === ad) yuz = jetonKarsiligi(ad, dil);   // kimlik okuyanı izler / an id follows the reader
    else if (turkish) yuz = cogul ? `${ad} nodes` : ad;
    else yuz = cogul ? ingilizceCogul(jetonKarsiligi(ad, dil)) : jetonKarsiligi(ad, dil);
    if (!tanimlik) return yuz;
    const unlu = UNLU_BASI.test(yuz);
    return `${tanimlik === "A" ? (unlu ? "An" : "A") : (unlu ? "an" : "a")} ${yuz}`;
  });
}

/** Kanonik Türkçe düzyazının seçilen okuma yüzünü döndürür; ad jetonlarını `kip` çözer. */
export function sozlukDuzYazisi(
  bolum: DuzYaziBolumu,
  anahtar: string,
  turkce: string,
  dil: CiktiDili,
  kip: AdKipi = "ceviri",
): string {
  // Türkçe okur İngilizce dosyada İngilizce adları görür; kip adı verilmişse kanonun metni aynen döner.
  // A Turkish reader sees the English names of an English file; with a mode name the canon text comes back unchanged.
  if (dil === "tr") return kip === "en" ? nameAsInFile(turkce, "tr", "en") : turkce;
  const hane = dilSozlugu()[bolum]?.[anahtar]?.[dil];
  return hane === undefined ? turkce : adJetonlariniCoz(hane, dil, kip);
}

/** Widget, kenar ya da alan adının okuma yüzündeki karşılığı. */
export function sozlukAdi(
  bolum: "widget" | "kenar" | "parametre",
  anahtar: string,
  dil: CiktiDili,
): string {
  if (dil === "tr") return anahtar;
  return dilSozlugu()[bolum]?.[anahtar]?.[dil] ?? anahtar;
}

/** Alan-kapsamlı enum değerinin okuma yüzündeki karşılığı. `.sar` kaynağı yine Türkçedir. */
export function sozlukDegeri(
  alan: string,
  deger: string,
  dil: CiktiDili,
): string {
  if (dil === "tr") return deger;
  return dilSozlugu().deger?.[alan]?.[deger]?.[dil] ?? deger;
}

// ── ② stack sözlüğü (kavram → kod) — kanondan oku, iç içe ağacı düzleştir ────
let _stack: Record<string, Record<string, string>> | undefined;
function stackSozlugu(): Record<string, Record<string, string>> {
  if (_stack) return _stack;
  const kanonYol = fileURLToPath(new URL("../../../ogreti/bilgi/tasarim_sozlugu/kayit.json", import.meta.url));
  const ham = JSON.parse(readFileSync(kanonYol, "utf8")) as Record<string, unknown>;
  const duz: Record<string, Record<string, string>> = {};
  const daldan = (obj: Record<string, unknown>): void => {
    for (const k in obj) {
      const v = obj[k];
      if (v && typeof v === "object") {
        const o = v as Record<string, unknown>;
        // yaprak eşleme mi (flutter/python/react anahtarı taşıyor)?
        if ("flutter" in o || "python" in o || "react" in o) duz[k] = v as Record<string, string>;
        else daldan(o); // kategori → derine in
      }
    }
  };
  for (const dal of ["onyuz", "parametreler", "efektler", "animasyonlar", "arkayuz", "mantik", "matematik"]) {
    if (nesne(ham[dal])) daldan(ham[dal] as Record<string, unknown>);
  }
  return (_stack = duz);
}

// ── ③ terim sözlüğü (TR↔EN kavram, markdown tablo) ──────────────────────────
let _terim: Array<{ tr: string; en: string }> | undefined;
function terimSozlugu(): Array<{ tr: string; en: string }> {
  if (_terim) return _terim;
  const list: Array<{ tr: string; en: string }> = [];
  for (const satir of oku("tasarim-terimleri.md").split("\n")) {
    const s = satir.trim();
    if (!s.startsWith("|")) continue;
    const h = s.split("|").slice(1, -1).map((x) => x.trim());
    if (h.length < 2) continue;
    const [tr, en] = h;
    if (!tr || !en || tr === "Türkçe" || /^-+$/.test(tr)) continue;
    list.push({ tr, en });
  }
  return (_terim = list);
}

// ── ④ Sarmal'ın kendi kavramları ────────────────────────────────────────────
export interface SarmalKavrami {
  tanim: string;
  dayanak: string;
  nerede?: string;
  /** İngilizce okuyana gösterilen adı ve metinleri. / The name and the texts for an English reader. */
  en?: string; tanimEn?: string; dayanakEn?: string; neredeEn?: string;
  /** Kavramı bulduran başka sözcükler. / Other words that find the concept. */
  aranan?: string[];
}
let _sarmalKavram: Record<string, SarmalKavrami> | undefined;
export function sarmalKavramSozlugu(): Record<string, SarmalKavrami> {
  if (_sarmalKavram) return _sarmalKavram;
  const ham = JSON.parse(oku("sarmal-kavramlari.json")) as { kavramlar?: Record<string, SarmalKavrami> };
  return (_sarmalKavram = ham.kavramlar ?? {});
}

function nesne(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

// ── yayın dili kapısı ───────────────────────────────────────────────────────
// Kanonik yüz Türkçedir; paralel dil haneleri aynı anahtarın yanında yaşar.
// Bugün ürün yüzünde dolu olan iki hane bunlardır. az/ar haneleri sözlükte
// hazırdır, fakat içerikleri tamamlanmadan bu seçim kapısına alınmaz.
export const CIKTI_DILLERI = ["tr", "en"] as const;
export type CiktiDili = (typeof CIKTI_DILLERI)[number];
export type DilHaneleri<T> = Readonly<Record<CiktiDili, T>>;

/** Kanonik Türkçe hane varsayılandır; çağıran açıkça başka bir dil seçebilir. */
export function dilHanesi<T>(haneler: DilHaneleri<T>, dil: CiktiDili = "tr"): T {
  return haneler[dil];
}

/** Dili zorlayan ortam değişkeni; öteki kaynaklar ve sıraları reader-language.ts içindedir. / Forces the language; the other sources live there. */
export const CIKTI_DILI_ORTAM_DEGISKENI = "SARMAL_DIL";

/**
 * Okuyanın dili: `SARMAL_DIL`, eklentinin yazdığı seçim, VS Code'un görüntü dili, sonra Türkçe (reader-language.ts).
 * Projesini ya da dil seçeneğini bilen yüz `readerLanguage` işlevini kendisi çağırır. Boş, `auto` ve bilinmeyen değer
 * "devam et" demektir; ortamı veren sınama ev klasörünü okumaz.
 * The language of the reader. A surface that knows its project or a language argument calls `readerLanguage` itself.
 */
export function etkinCiktiDili(
  cevre: Readonly<Record<string, string | undefined>> = process.env,
): CiktiDili {
  return readerLanguage({ environment: cevre });
}

// ── birleşik çeviri ──────────────────────────────────────────────────────────
export interface Ceviri {
  kelime: string;
  bulundu: boolean;
  /** ① keyword i18n (Sarmal dili çok-dilli). */
  i18n?: { kanonik: string; tur: "widget" | "parametre"; diller: Record<string, string> };
  /** ② kavram → stack kodu. */
  stack?: { kavram: string; path?: string; hedefler: Record<string, string> };
  /** ③ TR↔EN tasarım kavramı. */
  terim?: { tr: string; en: string };
  /** Dilin sözcükleri: tip, alan, anahtar sözcük ve kapalı değer. / Words of the language: types, fields, keywords and closed values. */
  words: LanguageWord[];
  /** ④ Sarmal'ın kendi kavramı — tanım ve kanonik dayanak. */
  sarmal?: SarmalKavrami & { kavram: string };
}

/** Dilin bir sözcüğü; `fields` değerin kullanıldığı alanlardır. / A word of the language; `fields` are the fields that use the value. */
export interface LanguageWord { role: "type" | "field" | "keyword" | "value"; tr: string; en: string; fields?: string[] }

/** Sözcüğün dildeki bütün anlamları; büyük harf fark etmez. / Every meaning of a word in the language, in either spelling. */
export function languageWords(word: string): LanguageWord[] {
  const asked = [toLower(word, "tr"), toLower(word, "en")], hit = (name: string): boolean => asked.includes(toLower(name, "tr")) || asked.includes(toLower(name, "en"));
  const found: LanguageWord[] = [];
  for (const [role, table] of [["type", DATA.types], ["field", DATA.fields], ["keyword", DATA.keywords]] as const) for (const [tr, en] of Object.entries(table)) if (hit(tr) || hit(en)) found.push({ role, tr, en });
  for (const [field, table] of Object.entries(DATA.values)) for (const [tr, en] of Object.entries(table)) if (hit(tr) || hit(en)) {
    const same = found.find((one) => one.role === "value" && one.tr === tr && one.en === en);
    if (same) same.fields!.push(field); else found.push({ role: "value", tr, en, fields: [field] });
  }
  // `Katman` tipi, `katman` alanı sorar; tam yazım varsa yalnız o gösterilir. / `Layer` asks for the type and `layer` for the field; an exact spelling wins.
  const exact = found.filter((one) => one.tr === word || one.en === word);
  return exact.length ? exact : found;
}

/** Sözcüğün türü okuyanın dilinde. / The kind of the word for the reader. */
export function wordKind(word: LanguageWord, reader: Lang): string {
  if (reader === "tr") return { type: "widget", field: "parametre", keyword: "anahtar sözcük", value: `değer · ${word.fields?.join(" · ")}` }[word.role];
  return { type: "type", field: "field", keyword: "keyword", value: `value of ${word.fields?.map((field) => wordFor(field, "field", "en")).join(" · ")}` }[word.role];
}

/** Herhangi dildeki bir kelimeyi üç sözlükte arar; bulduğu her katmanı döndürür. */
export function cevir(kelime: string): Ceviri {
  const words = languageWords(kelime), sonuc: Ceviri = { kelime, bulundu: words.length > 0, words };
  const alt = kelime.toLocaleLowerCase("tr");

  // ① keyword i18n — iki yönlü (TR kanonik ↔ diğer diller)
  const d = dilSozlugu();
  for (const tur of ["widget", "parametre"] as const) {
    const tablo = d[tur];
    if (kelime in tablo) {
      sonuc.i18n = { kanonik: kelime, tur, diller: { tr: kelime, ...tablo[kelime] } };
      sonuc.bulundu = true;
    } else {
      for (const [kanonik, harita] of Object.entries(tablo)) {
        for (const dil in harita) {
          if (harita[dil] === kelime) {
            sonuc.i18n = { kanonik, tur, diller: { tr: kanonik, ...harita } };
            sonuc.bulundu = true;
          }
        }
      }
    }
  }

  // ② stack kodu (kavram küçük harf) — kapsayıcı → Container/<div>/ZStack
  const st = stackSozlugu(), path = conceptsNamed(kelime)[0], concept = Object.hasOwn(st, alt) ? alt : path?.split(".").at(-1);
  if (concept !== undefined && Object.hasOwn(st, concept)) {
    sonuc.stack = { kavram: concept, ...(path === undefined ? {} : { path }), hedefler: st[concept] };
    sonuc.bulundu = true;
  }

  // ③ TR↔EN terim
  for (const t of terimSozlugu()) {
    if (t.tr.toLocaleLowerCase("tr") === alt || t.en.toLocaleLowerCase("tr") === alt) {
      sonuc.terim = { tr: t.tr, en: t.en };
      sonuc.bulundu = true;
      break;
    }
  }

  // ④ Sarmal'ın kendi kavramı — koni · kavuşum (tanım + kanonik dayanak)
  const sk = sarmalKavramSozlugu();
  for (const [ad, girdi] of Object.entries(sk)) {
    if (ad.toLocaleLowerCase("tr") === alt || [girdi.en, ...girdi.aranan ?? []].some((word) => word?.toLocaleLowerCase("tr") === alt)) {
      sonuc.sarmal = { kavram: ad, ...girdi };
      sonuc.bulundu = true;
      break;
    }
  }

  return sonuc;
}
