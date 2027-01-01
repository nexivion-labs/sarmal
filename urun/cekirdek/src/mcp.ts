// ═══════════════════════════════════════════════════════════════════════════
// mcp.ts — Sarmal MCP sunucusu (ajanın Sarmal-gözü · RAY-3a)
//
//   ELLE stdio JSON-RPC 2.0 — SIFIR bağımlılık (STR-3.1). MCP protokolü basit:
//   stdin'den newline-delimited JSON istekleri gelir, stdout'a JSON cevaplar
//   gider. SDK yok — Sarmal drift'ten korur, kendisi bağımlılık-drift'ine
//   düşmez; kendi MCP'mizi elle örmek = kara-kutu değil, tam anladığımız dogfood.
//
//   Araçlar (dikey dilim — motor İŞLEVİ hazır, MCP yalnız sarar; ORK-6.3):
//     basla     { tur? }         → DOĞUŞ REHBERİ (OGR-2): omurga sırası + koni-dolu şablon (dosya YAZMAZ).
//                                   NOT: araç adı + property ASCII olmalı (API kuralı: ^[a-zA-Z0-9_.-]$).
//     denetle   { kaynak | yol } → Türkçe, konumlu drift tanıları (SNF-0 şema+sarma).
//     kurallar  { kategori? }    → dil kuralları külliyatı (yasa/genel_kurallar, .sar kaynağıyla).
//     siniflama { tip? }         → SNF-0 kanonu: aileler·tipler·kenarlar·şema (tip verilirse detay).
//   BKM-MCP-A01 ekleri (6 araç · Founder "hepsini yap" 2026-07-12):
//     denetle-proje { dizin }    → CLI TAM-denetimi alt-süreç köprüsüyle (çıktı birebir · tek-kaynak).
//     etki    { kod, dizin }     → etkiCoz ileri kapanışı: doğrudan+geçişli bekleyenler.
//     bul     { metin, dizin }   → düğüm KOD/ad/niyetinde metin arama (⌘T'nin ajan hâli).
//     bicimle { kaynak }         → BÇ-standart biçim (çekirdek bicimle.ts · dosya YAZMAZ).
//     prizma  { kaynak, yuz }    → json/yaml/xml/md yüzleri (CLI ile aynı çekirdek · YUZ-1.2).
//     durum-guncelle { dizin, kod, durum, gerekce? } → İLK YAZAN ARAÇ (dar sınır: Adım.durum, kapanışta ayrıca koşu kaydı,
//                                   yalnız geçerli enum, satirdaDegerDegistir + kilit + guard).
//
//   EKL-F6-A07: `dizin` isteyen araçlarda alan zorunlu değildir; verilmezse
//     oturumun çalışma dizini (process.cwd()) kullanılır. Verilen dizin o dizinin
//     dışındaysa iş yine yapılır ve cevabın ilk cümlesi bunu söyler (dizinSec).
//
//   HST-MTR-A04: `SARMAL_YURUTUCU_IZI=1` ile açılan yürütücü izi, başarılı sef ve
//     durum-guncelle temaslarını `<dizin>/.sarmal/trace/` altına birer satır olarak
//     yazar; satır yalnız çağrının kendisidir. Varsayılan kapalıdır.
//
//   KRİTİK: stdout YALNIZ JSON-RPC taşır. Kayıt/uyarı için stderr kullan
//   (console.log stdout'u kirletir → protokol bozulur).
//
//   Kullanım:  node src/mcp.ts   (stdio; bir MCP istemcisi sarar)
//
//   UZAK KİP: aynı modül `src/uzak/worker.ts` tarafından Cloudflare Workers
//     üzerinde içe alınır. Orada stdio döngüsü kurulmaz; istekler HTTP gövdesiyle
//     gelir ve `isle` işlevi doğrudan çağrılır (bkz. src/uzak/OKU.md).
// ═══════════════════════════════════════════════════════════════════════════

import { createInterface } from "node:readline";
import { readFileSync, readdirSync, existsSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve, join, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { belirtecle, SozDizimHatasi } from "./belirtec.ts";
import { ayristir } from "./ayristirici.ts";
import { dogrula } from "./dogrulayici.ts";
import { dogusEksikTanilari, anadizinBul, adAlaniKapisi, yolTuru } from "./denetci.ts";  // doğuş-rehberi turu: MIM-3'ün tek-dosya yüzü
import { siniflamaYukle, siniflamaOrtuMerge, siniflamaOrtuYukle, overlayFindings, type Siniflama } from "./siniflama.ts";
import { ogretKarti, dogusAnlatisi } from "./ogret.ts";   // davranış-katmanı turu: öğretim kapısı — CLI ile aynı kaynak (YUZ-1.2)
import { beceriKartiBul } from "./beceri-karti.ts";   // BKM-DNT-A16: konu kartı araması tek gövdeden okunur
import { programHaritasi, baglamAdi, baglamMontajla, conceptFamily, promptUret, tokenSay, kavramVerisiYukle, referansDosyalariniDogrula, kardesKaynagiKur } from "./sef.ts";
import { karneRaporu } from "./karne.ts";   // EMJ-A05: karne raporu yüzü
import { canonicalConceptPath, conceptPath, conceptsNamed } from "./concept-names.ts";
import { cevir, wordKind } from "./cevir.ts";
import { canonicalTemplateKind, MCP_ARAC_ADI, MCP_KOK_DISI_NOTU, MCP_SUNUCU_TALIMATI, mcpAracSemalari, templateKind, type McpAracSemasi } from "./mcp-metinleri.ts";
import { tazeKaynak } from "./taze-kaynak.ts";   // BKM-MCP-A02: çağrı anında mühür karşılaştırması
import { agacYüz } from "./agac.ts";   // ağaç-yüzü turu: MCP yüzü aynı ağaç üreticisini çağırır (YUZ-1.1)
import { dagKur, dugumYokMetni } from "./dag.ts";
import { grafCikar, grafJson, grafOzetYuzu } from "./graf.ts";   // BKM-MCP-A03: özet kipi aynı çekirdekten türer  // VIT-GRAF-A02: MCP yüzü aynı kanonik serileştiriciyi çağırır (YUZ-1.2)
import { sablonMetni, sablonTurleri, mimariDiyalog } from "./sablon.ts";  // şablon kütüphanesi tek kaynak (YUZ-1.2)
import { iskeletPlani, iskeletYaz } from "./iskeletci.ts";  // GBR-A04/#7: iskelet aracı CLI --iskelet ile TEK çekirdek (YUZ-1.2)
import { dizindenIndeks, gezinRaporu, dosyaOkuGuvenli, GERIBILDIRIM_KANALLARI, projeKapsamlari, sahipProjeKapsami } from "./kimlik.ts"; // EKL-F11-A05: gezin aracı = eklentinin F12/⇧F12'siyle aynı çekirdek (YUZ-1.2)
import { etkiMetni } from "./etki.ts";        // BKM-MCP-A01: etki aracı = CLI etki yüzüyle aynı çekirdek (YUZ-1.2)
import { bicimle } from "./bicimle.ts";       // BKM-MCP-A01: biçim motoru çekirdekte — eklenti de buradan içe alır
import { yansıt, type Yüz } from "./prizma.ts";
import { prizmaMd } from "./prizma-md.ts";    // prizma md yüzü — okunur dönüşüm (KYN-KYN-A05 · YUZ-1)
import { adimDurumYaz } from "./koniYaz.ts";  // durum-guncelle: TEK yazım mekanizması (SENK-A05 kilit + guard)
import { checkClosing, type ClosingRecord } from "./step-closing.ts";   // kapanış kapısı: sınama geçer ya da gerekçe yazılır / the closing gate
import { adimEtiketiBul } from "./dongu.ts";  // Adım → dosya etiketi (YUZ-1.2: çözüm tek yerde)
import { dogusYaz, dogusRaporu, dogusTuruCoz, dogusSorusu, birthLanguage } from "./dogus.ts";  // dogus: doğuş paketi yazıcısı (DPK-A02 · GOC-A10 tür sorusu)
import { sozDizimTanisi, taniDilineCevir } from "./tani-metinleri.ts";
import {
  YURUTUCU_ROLU, yurutucuAdi, yurutucuIziAcik, yurutucuIziDosyaAdi, yurutucuIziYaz,
} from "./kopru/iz.ts";   // HST-MTR-A04: yürütücü teması koşum izine düşer (açılabilir · yalnız çağrının kendisi)
import { uzakKipMi, uzakKokleri } from "./uzak/kip.ts";   // uzak kip: Workers yüzünde stdio döngüsü kurulmaz
import type { Dugum } from "./sozdizim.ts";
import type { Tani } from "./tani.ts";
import { fileLanguage, sourceLanguage } from "./file-language.ts";
import { findProjectLanguage } from "./project-language.ts";
import { asLanguage, readerLanguage, type Environment } from "./reader-language.ts";
import { familyName, namesInProse, nearestType, schemaText, schemaView } from "./schema-view.ts";
import { translateText } from "./translate-text.ts";
import { canonicalOf, toLower, wordFor } from "./vocabulary.ts";
import { programsLanguage, voice, type Voice } from "./voice.ts";

// ── sabitler ─────────────────────────────────────────────────────────────────
const SUNUCU = { name: "sarmal", version: "0.16.0" };  // 0.16.0: EKL-F6-A07 dizin oturumdan türer (dizin isteyen araçlarda alan zorunlu değil; verilmezse oturumun çalışma dizini kullanılır, kök dışı dizin cevabın ilk cümlesinde bildirilir). 0.15.0: initialize yanıtı sunucu talimatı taşıyor (instructions — ajan araçları ÖNCE kullansın, Founder 2026-09-02). 0.14.0: GOC-A10 dogus aracı tür sorusu (tur · proje alanları, tur yoksa yazmadan sorar). 0.13.0: MIM-1.2 nazik rejim (tarih güçlü tavsiye — doğuş rehberi ④ + ogret kartı; sahte-faz kalktı). 0.12.0: zaman-ekseni turu zaman bağı öğretimi (mevsim:/planlanmamış: — ogret kartı + doğuş rehberi ④ tam-zincir düzeltmesi: bayat 'rütbe-atlama serbest' kalktı). 0.11.0: davranış-katmanı turu ogret beceri-dağıtımı + 17 araca NE ZAMAN cümlesi (18 araç). 0.10.0: EMJ-A05 karne aracı (17 araç) — onaylı ⭐ skalası + kadro dökümü. 0.9.0: KVR-A09 kavram (16). 0.8.0: DPK-A02 dogus (15). 0.7.0: GBR-A04/#7 iskelet (14). 0.6.0: BKM-MCP-A01 (6)
const PROTOKOL = "2024-11-05"; // istemci başka sürüm isterse onunkini yansıtırız
const SNF_YOL = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));
const YASA_KOK = fileURLToPath(new URL("../../../yasa/kanon/", import.meta.url));

// SNF-0 kaydı bir kez yüklenir (siniflamaYukle saf: JSON.parse, stdout'a yazmaz).
// KANON-CACHE BEYANI (A11/E2): taban kanon SÜREÇ-BAŞI yüklenir ve süreç ömrünce
// tazedir varsayılır — kanon değişimi MCP yeniden başlatma ister (bilinçli:
// kanon nadiren değişir; gezin'in dosya-indeksi ise her çağrıda taze taranır,
// çünkü .sar dosyaları SÜREKLİ değişir — iki karar farklı değişim-hızına göre).
// ÇalışmaAlanı ÖRTÜSÜ ise çağrı-anında çözülür (aşağıda etkinSnf — bayat örtü yok).
// BKM-MCP-A02: kanon artık SÜREÇ-BAŞI değil ÇAĞRI-ANI tazedir. Yukarıdaki
// "kanon değişimi MCP yeniden başlatma ister" beyanı 2026-09-10 tarihinde
// emekli oldu: sınıflama kaydı çalışan sunucunun altında değiştiğinde bir
// sonraki araç çağrısı yeni şemayı döndürür. Bedel değişmeyen kaynakta tek bir
// `statSync` çağrısıdır; içerik ancak mühür değiştiğinde okunur.
const snfKaynagi = tazeKaynak(SNF_YOL, siniflamaYukle);
// Ham kayıt JSON.parse çıktısıdır ve tipi bilinçli olarak gevşektir: siniflama
// aracı Sema tipinin DIŞINDAKİ alanları (enum · opsiyonel · kural · tür) da
// ajana aynen taşır, dolayısıyla burada dar bir tip kaydın yarısını gizlerdi.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const snfHamKaynagi = tazeKaynak<any>(SNF_YOL, (y) => JSON.parse(readFileSync(y, "utf8")));
/** Güncel sınıflama — her okuma mührü karşılaştırır (bayat şema yasağı). */
function guncelSnf(): Siniflama { return snfKaynagi.deger(); }
/** Güncel HAM kayıt — siniflama aracının detay görünümü buradan okur. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function guncelSnfHam(): any { return snfHamKaynagi.deger(); }
/** Bir araç çağrısında kanon tazelendiyse cevaba eklenecek tek satır. */
function tazelemeNotu(): string {
  return snfKaynagi.sonCagridaTazelendi() || snfHamKaynagi.sonCagridaTazelendi()
    ? y("\n\n🔄 Kanon kaynağı diskte değişmişti; bu cevap tazelenmiş şemadan üretildi.",
      "\n\n🔄 The canon source had changed on disk; this response was produced from the refreshed schema.")
    : "";
}

// Kanon bölümleri → dosya: raf DİNAMİK okunur (elle liste = drift fabrikası —
// yeni bölüm dosyası eklenince MCP kendiliğinden görür; kategori = dosya kökü).
// Eski genel_kurallar rafı 2026-07-31 tarihinde arşive indi; kaynak artık kanon.
const KURAL_DOSYALARI: Record<string, string> = {};
for (const dosya of readdirSync(YASA_KOK)) {
  if (dosya.endsWith(".sar") || dosya.endsWith(".md")) {
    KURAL_DOSYALARI[dosya.replace(/\.(sar|md)$/, "")] = dosya;
  }
}

// ── CEVABIN DİLİ / THE LANGUAGE OF AN ANSWER ─────────────────────────────────
//   Dil sunucu açılırken değil, HER ÇAĞRIDA okunur; ayar değişince yeniden başlatmak gerekmez. Cümle okuyanın
//   (reader-language.ts), adlar sözü edilen projenin dilindedir. `isle` baştan sona eşzamanlıdır, bu yüzden o anki
//   çağrının sesi modülde durabilir; iki çağrı birbirine karışmaz.
//   The language is read for EVERY CALL, not when the server starts, so a change needs no restart. The sentence is in the
//   reader's language and the names are in the project's. `isle` is synchronous from start to end, so the voice of the
//   current call can live in the module; two calls never mix.
let current: Voice = voice("tr");
const y = (tr: string, en: string): string => current(tr, en);

/** Uzak sunucuda kendi makinesinin ev klasörü ve VS Code ayarı okuyana ait değildir. / On a remote server the machine's own settings are not the reader's. */
const readerEnvironment = (): Environment => (uzakKipMi() ? { SARMAL_DIL: process.env["SARMAL_DIL"] } : process.env);

/**
 * Çağrının sesi: `folder` sözü edilen klasör, `requested` çağrının `lang` girdisidir. Doğuran araçlarda (`teaches`) dosya
 * henüz yoktur; okuyan hangi dildeyse adlar da o dildedir.
 * The voice of a call. For the tools that teach or write new files (`teaches`) no file exists yet, so the names are in the reader's language too.
 */
function voiceFor(folder: string | undefined, requested: unknown, teaches = false): Voice {
  const project = folder === undefined ? undefined : findProjectLanguage(folder);
  const lang = readerLanguage({ argument: typeof requested === "string" ? requested : undefined, environment: readerEnvironment(), project });
  return voice(lang, teaches ? lang : project ?? lang);
}
const TEACHING_TOOLS: ReadonlySet<unknown> = new Set([MCP_ARAC_ADI.dogus, MCP_ARAC_ADI.ogret]);
/** Burada `lang` cevabın değil yazılacak dosyaların dilidir. / Here `lang` is the language of the files to write, not of the answer. */
const FILE_LANGUAGE_TOOLS: ReadonlySet<unknown> = new Set([MCP_ARAC_ADI.basla, MCP_ARAC_ADI.dogus]);

/** Dosya yazdıran araçların sesi: cümle okuyanın, adlar `lang` ile istenen dildedir; okuyan bilinmiyorsa `lang` onu da seçer. / The voice of the tools that lead to new files. */
function voiceForFiles(folder: string | undefined, requested: string | undefined, client: string | undefined, teaches: boolean): Voice {
  const files = requested === undefined ? undefined : asLanguage(requested), project = folder === undefined ? undefined : findProjectLanguage(folder);
  const lang = readerLanguage({ argument: client, environment: readerEnvironment(), project: project ?? files });
  return voice(lang, files ?? (teaches ? lang : project ?? lang));
}
/** Yalnız adların dili değişir: tek bir kaynağa bakan araçlarda ad o kaynağın dilindedir. / Names follow the given source. */
function speakAbout(source: string): void {
  current = voice(current.lang, sourceLanguage(source, current.names));
}

/** İngilizce sayım: 1 node, 2 nodes. / An English count. */
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Tanının okuma yüzü: cümle okuyanı, adlar dosyayı izler. / The face of a finding: the sentence follows the reader, the names follow the file. */
const taniYuzu = (t: Tani): Tani => (current.lang === "tr" && current.names === "tr" ? t : taniDilineCevir(t, current.lang, current.names));
/** Altında .sar bulunmayan dizinin iletisi — beş araç aynı cümleyi kurar. */
const bosDizinMetni = (dizin: string): string => y(`✖ '${dizin}' altında .sar bulunamadı — dizin bir çalışma-alanı kökü olmalı.`,
  `✖ No .sar file was found under '${dizin}' — dizin must be a workspace root.`);

// ── HST-MTR-A04 · YÜRÜTÜCÜ İZİ ───────────────────────────────────────────────
//   İz açıksa sef ve durum-guncelle temasları koşum izi klasörüne birer satır
//   ekler; böylece Claude Code gibi bir yürütücünün işi panelde Adımın altında
//   görünür. Açık hâlde sef çalışma alanına yazdığı için salt okunur ilan
//   edilmez, ek yazımı yıkıcı değildir (beyan davranışla aynı kalır · EKL-F6-A03).
//   Kapalı hâlde, yani varsayılanda, hiçbir şey yazılmaz ve beyan değişmez.
const YURUTUCU_IZI = yurutucuIziAcik();
const YURUTUCU_IZI_DOSYASI = yurutucuIziDosyaAdi();
/** initialize'da istemcinin kendini tanıttığı yazılım adı (sade değilse kayda girmez). */
let yurutucu: string | undefined;

/** Başarılı bir temasın satırı — yalnız çağrının kendisi; ham istem ve yanıt yazılmaz. */
function yurutucuTemasi(dizin: string, adim: string, arac: "sef" | "durum-guncelle", durum?: string): void {
  if (!YURUTUCU_IZI) return;
  yurutucuIziYaz(dizin, YURUTUCU_IZI_DOSYASI, {
    zaman: new Date().toISOString(), adım: adim, rol: YURUTUCU_ROLU, arac,
    ...(durum ? { durum } : {}), ...(yurutucu ? { yurutucu } : {}),
  });
}

/** tools/list yüzü: okuyanın diliyle ve güncel kanonla her istekte kurulur. / Built for every request, for the reader. */
function toolSchemas(): readonly McpAracSemasi[] {
  return mcpAracSemalari(current.lang, {
    kuralBolumleri: Object.keys(KURAL_DOSYALARI),
    sablonTurleri: sablonTurleri(),
    adimDurumlari: guncelSnf().semalar?.["Adım"]?.enum?.durum ?? [],
  }, current.names).map((a) => YURUTUCU_IZI && a.name === MCP_ARAC_ADI.sef
    ? { ...a, annotations: { ...a.annotations, readOnlyHint: false, destructiveHint: false } }
    : a);
}
// ── JSON-RPC tipleri (yalın) ────────────────────────────────────────────────
export interface Istek {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: unknown;
}
export type Cevap = { jsonrpc: "2.0"; id: number | string | null } & (
  | { result: unknown }
  | { error: { code: number; message: string } }
);

// ── araç: denetle ───────────────────────────────────────────────────────────
interface DenetimSonucu {
  tanilar: Tani[];
  ozet: { hata: number; uyari: number };
}

/** `overlayFolder` verilirse o klasörün bozuk örtüsü de bulgu olur. / With `overlayFolder` a broken overlay of that folder is a finding too. */
export function denetleAraci(kaynak: string, etkinSnf: Siniflama = guncelSnf(), dogusBaglami: "var" | "yok" = "var", overlayFolder?: string): DenetimSonucu {
  let tanilar: Tani[];
  try {
    const read = ayristir(belirtecle(kaynak));
    // Dilini belli etmeyen bir kaynak projenin dilindedir. / A source that does not tell its language is in the language of the project.
    const program = read.language ? read : { ...read, language: current.names };
    // Ham kaynak DA geçilir: şekil nöbetleri (belge bloğu · çok satırlı değer)
    // kaynak ile türetilen yüzü karşılaştırır, ayrıştırılmış ağaçtan ölçülemez.
    // Geçilmezse bu iki hüküm YALNIZ bu yüzeyde susar ve yüzler arasında tanı
    // farkı doğar — bu hâl `tanı-yüzü-uyumsuz` hükmünün yasakladığı durumdur.
    // MGZ-A11: İngilizce kipte çekirdeğin İngilizce tanı metinleri kullanılır (eklentiyle aynı hane).
    tanilar = dogrula(program, etkinSnf, undefined, kaynak, current.lang === "tr" && current.names === "tr" ? undefined : { dil: current.lang });
    // doğuş-rehberi turu: proje bağlamı YOKSA (anadizinsiz kaynak/dizin) doğuş-eksik
    // bekçisi de koşar — plan boş tarlaya yazılıyorsa tek-dosya yüzü artık susmaz.
    if (dogusBaglami === "yok") tanilar.push(...dogusEksikTanilari(program).map(taniYuzu));
  } catch (e) {
    if (e instanceof SozDizimHatasi) {
      // Söz dizim hatası da bir tanıdır — ajan aynı kanaldan görsün.
      tanilar = [taniYuzu(sozDizimTanisi(e))];
    } else throw e;
  }
  if (overlayFolder !== undefined) tanilar.push(...overlayFindings(overlayFolder).map(({ tani }) => taniYuzu(tani)));
  const hata = tanilar.filter((t) => t.duzey === "hata").length;
  const uyari = tanilar.filter((t) => t.duzey === "uyarı").length;
  return { tanilar, ozet: { hata, uyari } };
}

/** Doğuş bağlamı var mı? — verilen kökten YUKARI yürüyerek anadizin arar
 *  (siniflamaOrtuYukle find-up deseninin ikizi; kök verilmemişse bağlam yok). */
function anadizinVarMi(kok?: string): boolean {
  if (!kok) return false;
  let d = resolve(kok);
  for (let seviye = 0; seviye < 12; seviye++) {
    if (anadizinBul(d)) return true;
    const ust = dirname(d);
    if (ust === d) break;
    d = ust;
  }
  return false;
}

/** TEK-DOSYA sonucunun YANLIŞ-YEŞİL olmasını engelleyen zorlayıcı kayıt (IDA dersi
 *  2026-07-14: ajan tek-dosya `denetle` "temiz"ini PROJE-yeşili sandı → ana-yok +
 *  17 kayıp-yapı kaçtı, "bitti" dedi). Kaynak bir projenin parçasıysa (anadizin
 *  up-tree bulundu) sonuç MUTLAKA proje denetimine yükseltmeyi dayatır. */
const projectWarning = (): string => y(
  "⚠️ TEK-DOSYA sınırı (A7): bu sonuç PROJE-yeşili DEĞİL — ana-yok · kayıp-yapı · " +
  "kırık-referans · DAG/döngü · disk-mutabakat BURADA KOŞMAZ. 'Bitti/temiz' demeden " +
  "ÖNCE MUTLAKA `denetle-proje { dizin }` koş; TAM hüküm yalnız oradan alınır.",
  "⚠️ This checks only the one source. A missing root file, broken references between files, circles in the order of the work " +
  "and differences between the plan and the disk are NOT found here. Run `denetle-proje { dizin }` before you say that the work is done.");

/** Tanıları ajanın okuyabileceği Türkçe metne çevirir (CLI raporla ile aynı ruh).
 *  projedeMi: kaynak bir PROJE'nin parçası mı (anadizin up-tree var mı) — öyleyse
 *  temiz sonuç bile proje-denetimine yükseltme uyarısı taşır (yanlış-yeşil ölür). */
export function taniMetni(s: DenetimSonucu, projedeMi = false): string {
  if (s.tanilar.length === 0) {
    return projedeMi
      ? y(`✅ Tek-dosya temiz — .sar Sınıflama'ya (SNF-0) uygun.\n${projectWarning()}`,
        `✅ No findings in this source.\n${projectWarning()}`)
      : y("✅ Drift yok — .sar Sınıflama'ya (SNF-0) uygun.", "✅ No findings in this source.");
  }
  const im = (d: string): string => (d === "hata" ? "✖" : d === "uyarı" ? "⚠" : "ℹ");
  const satirlar = s.tanilar.map((t) => {
    const konum = t.satir > 0 ? ` ${t.satir}:${t.sutun}` : "";
    const oneri = t.oneri ? `\n   ↳ ${t.oneri}` : "";
    return `${im(t.duzey)}${konum} [${current.diagnostic(t.kod)}] ${t.mesaj}${oneri}`;
  });
  // YUZ-3.2 çapraz-yönlendirme: ajanın ⌘+tık'ı, az önce okuduğu çıktının içindeki
  // davettir — tanıda geçen bir KOD'a bakmanın kısa yolu burada söylenir.
  const govde = y(`── DENETİM (${s.ozet.hata} hata · ${s.ozet.uyari} uyarı) ──`,
    `── CHECK (${count(s.ozet.hata, "error")} · ${count(s.ozet.uyari, "warning")}) ──`) + `\n${satirlar.join("\n")}` +
    y(`\n🧭 Tanıda geçen bir KOD'un tanımına/atıflarına gitmek için: gezin { kod, dizin } (F12'nin ajan hâli).`,
      `\n🧭 To open the definition and references of a node named in a diagnostic: gezin { kod, dizin } (the agent counterpart of F12).`);
  // Projede kısmi (tek-dosya) tanı listesi de tam-hüküm SANILMASIN.
  return projedeMi ? `${govde}\n${projectWarning()}` : govde;
}

// ── araç: kurallar (yasa/kanon külliyatı) ───────────────────────────────────
function kurallarAraci(kategori?: string): { metin: string; isError: boolean } {
  // Kategorisiz çağrı: bölüm listesi + kural↔kapı haritası (eski dizin.md
  // gövdesi arşive indi; kanonda bölümler kategoridir, özet sentezlenir).
  const anahtar = kategori ?? "";
  const dosya = Object.hasOwn(KURAL_DOSYALARI, anahtar) ? KURAL_DOSYALARI[anahtar] : undefined;
  if (anahtar && !dosya) {
    // SNV3 bulgusu (DIL-1.2): ajan tire-ayraçlı varyant denedi (dogus-omurgasi) —
    // ayraç/harf farkını normalize edip yakın adayı ÖNER (siniflama deseni).
    const norm = (s: string): string => s.toLocaleLowerCase("tr").replace(/[-_]/g, "");
    const yakin = Object.keys(KURAL_DOSYALARI).filter((k) => norm(k) === norm(anahtar) || norm(k).includes(norm(anahtar)));
    return {
      metin: y(
        `✖ Bilinmeyen kategori: "${anahtar}".${yakin.length ? ` Şunu mu demek istedin: ${yakin.join(" · ")}?` : ""} Geçerli: ${Object.keys(KURAL_DOSYALARI).join(" · ")}`,
        `✖ Unknown kategori: "${anahtar}".${yakin.length ? ` Did you mean: ${yakin.join(" · ")}?` : ""} Valid: ${Object.keys(KURAL_DOSYALARI).join(" · ")}`),
      isError: true,
    };
  }
  try {
    // Kanon Türkçe yaşar; İngilizce projede dilin sözcükleri çevrilir, hüküm cümleleri yazıldığı gibi kalır.
    // The canon lives in Turkish; for an English project the words of the language are converted, its sentences are not.
    const ham = dosya ? readFileSync(YASA_KOK + dosya, "utf8") : "";
    const govde = dosya?.endsWith(".sar") && current.names === "en" ? translateText(ham, "en").text : ham;
    const baslik = dosya
      ? `── 📜 yasa/kanon/${dosya} ──\n\n`
      : y(`── 📜 yasa/kanon — kanon bölümleri (bölüm adına "kategori" ver) ──\n`,
        `── 📜 yasa/kanon — canon sections (pass a section name as "kategori") ──\n`);
    let ek = !dosya
      ? y(`\n── Bölümler (kurallar aracına "kategori" ver) ──\n`, `\n── Sections (pass "kategori" to the kurallar tool) ──\n`) +
        Object.keys(KURAL_DOSYALARI).join(" · ")
      : "";
    // ── RF-T6-A03: kural↔kapı haritası MOTORDAN türetilir (elle enforcement
    //    raporu emekli): her Kural'ın tanı: beyanı taranır; bağlı/bağsız sayımı
    //    dürüst karnedir — bağsız kural "kâğıtta" demektir (YAS-2.3 katman beyanıyla).
    if (!dosya) {
      const baglar: string[] = [];
      let toplam = 0;
      for (const [, d] of Object.entries(KURAL_DOSYALARI)) {
        try {
          const p = ayristir(belirtecle(readFileSync(YASA_KOK + d, "utf8")));
          const gez = (n: import("./sozdizim.ts").Dugum): void => {
            if (n.tur === "kuralTanım") {
              toplam++;
              const alan = (ad: string) => [...n.parametreler, ...n.ozellikler].find((x) => x.ad === ad)?.deger;
              const kod = alan("kod")?.metin ?? n.ad;
              const tani = alan("tanı");
              if (tani) {
                const kodlar = (tani.tur === "liste" ? (tani.ogeler ?? []) : [tani])
                  .map((x) => x.metin).filter(Boolean);
                if (kodlar.length) baglar.push(`  ${kod} → ${kodlar.map((k) => current.diagnostic(k!)).join(" · ")}`);
              }
            }
            for (const c of n.cocuklar) gez(c);
          };
          for (const b of p.bildirimler) gez(b);
        } catch { /* kırık yasa dosyası haritayı düşürmez — kendi denetiminde yakalanır */ }
      }
      ek += y(`\n\n── 🔗 KURAL↔KAPI HARİTASI (motordan türetildi) ──\n` +
        `Bağlı: ${baglar.length}/${toplam} kural (tanı: kenarı — iddialar sicilde doğrulanır; bağsız kural kâğıtta kalmış niyettir)\n`,
      `\n\n── 🔗 RULE↔GATE MAP (derived from the engine) ──\n` +
        `Bound: ${baglar.length}/${toplam} ⟦Kural|s⟧ (the \`⟦tanı⟧:\` edge — claims are verified in the registry; an unbound rule is an intention left on paper)\n`) +
        baglar.join("\n");
    }
    return { metin: baslik + govde + ek, isError: false };
  } catch (e) {
    return { metin: y(`✖ Kural dosyası okunamadı: ${(e as Error).message}`, `✖ The rule file could not be read: ${(e as Error).message}`), isError: true };
  }
}

// ── araç: siniflama (SNF-0 kanonu) ──────────────────────────────────────────
function siniflamaAraci(tipHam?: string): { metin: string; yapisal: unknown; isError: boolean } {
  // BKM-MCP-A02: ham kayıt çağrı başında BİR kez tazelenir ve o anlık görüntü
  // gövde boyunca paylaşılır; tek cevabın içinde iki farklı şema sürümü olamaz.
  const snfHam = guncelSnfHam();
  const v = current;
  const names = (list: readonly string[]): string => list.map(v.type).join(" · ");
  const tip = tipHam === undefined ? undefined : canonicalOf(tipHam, "type") ?? tipHam;
  const tipler: Array<{ ad: string; aile: string; ne: string; caprazRoller?: string[] }> = snfHam.widgetTipleri ?? [];
  if (tip) {
    const t = tipler.find((x) => x.ad === tip);
    if (!t) {
      // en yakın adı öner (içerme, yoksa denetimin yazım hatası araması) / suggest names that contain the word, else the nearest spelling, as the check does
      const contained = tip.trim().length > 2 ? tipler.map((x) => v.type(x.ad)).filter((ad) => toLower(ad, v.names).includes(toLower(tip, v.names))) : [];
      const nearest = nearestType(tip, tipler.map((x) => x.ad));
      const yakin = contained.length ? contained : nearest === undefined ? [] : [v.type(nearest)];
      return {
        metin: y(`✖ Bilinmeyen tip: "${tipHam}".${yakin.length ? ` Şunu mu demek istedin: ${yakin.join(" · ")}?` : ""} Bütün tipler için tip vermeden çağır: siniflama { }.`,
          `✖ Unknown tip: "${tipHam}".${yakin.length ? ` Did you mean: ${yakin.join(" · ")}?` : ""} For all types call it without tip: siniflama { }.`),
        yapisal: null,
        isError: true,
      };
    }
    // doğuş-rehberi turu: şema NORMALİZE kanondan gider — enum'da `*` görünmez (ajan `durum: *beklemede`
    // kopyalamasın), varsayılan ayrı `varsayilan` alanı olarak zaten şemada görünür.
    const sema = schemaView(t.ad, guncelSnf().semalar?.[t.ad] ?? snfHam.semalar?.[t.ad] ?? null, v);
    const icerebilir = (snfHam.izinliSarma?.[t.ad] as string[] | undefined) ?? null;
    const konabilir = Object.entries(snfHam.izinliSarma ?? {})
      .filter(([, cocuklar]) => (cocuklar as string[]).includes(t.ad))
      .map(([e]) => e);
    const yuzey = (snfHam.yuzeyKurali?.duzen ?? []).includes(t.ad)
      ? y("düzen (yüzey ağacında çocuk sarar)", "a layout (it wraps children in the surface tree)")
      : (snfHam.yuzeyKurali?.yaprak ?? []).includes(t.ad)
        ? y("yaprak (çocuk sarmaz)", "a leaf (it wraps no children)")
        : null;
    // TIP-1.16 çapraz rol indeksi: tip ana ailesini korur, çapraz rol sorgusunda da
    // bulunur (örn. Sözleşme → yuzey+arkayuz). Kaynak: kayit.json widgetTipleri[].caprazRoller.
    const family = familyName(t.aile, v);
    const ne = namesInProse(v.prose("widgetNe", t.ad, t.ne), v);
    const detay = {
      tip: v.type(t.ad), aile: family, caprazRoller: t.caprazRoller?.map((r) => familyName(r, v)) ?? null, ne, sema,
      icerebilir: icerebilir?.map(v.type) ?? null, konabilir: konabilir.map(v.type), yuzeyKurali: yuzey,
      ortakEnum: snfHam.ortakEnum ? (schemaView(t.ad, { enum: snfHam.ortakEnum }, v) as { enum: unknown }).enum : null,
    };
    const satirlar = [
      y(`── 🗂️ ${v.type(t.ad)} (aile: ${family}) ──`, `── 🗂️ ${v.type(t.ad)} (family: ${family}) ──`),
      // Tipin `ne` metni kanondadır; İngilizce kipte sözlüğün düzyazı hanesi okunur ve ad jetonları dosyadaki adla çözülür.
      `${v.field("ne")}: ${ne}`,
      t.caprazRoller?.length ? y(`çapraz roller (TIP-1.16): ${detay.caprazRoller!.join(" · ")} — tip ana ailesinde kalır, bu rol sorgularında da bulunur`,
        `cross roles (TIP-1.16): ${detay.caprazRoller!.join(" · ")} — the type stays in its main family and is also found by these role queries`) : "",
      sema ? y(`şema: ${JSON.stringify(sema, null, 2)}`, `schema: ${schemaText(sema, v)}`) : y("şema: (yok — serbest alanlar)", "schema: (none — free fields)"),
      icerebilir ? y(`içerebilir: ${names(icerebilir)}`, `can contain: ${names(icerebilir)}`)
        : y("içerebilir: (izinliSarma'da konteyner değil)", "can contain: (it is not a container)"),
      // hatırlatıcı-rayı turu (DOC-3): konabilir boşken aile-farkında dürüst mesaj — 'hiçbir yere
      // konamaz' yanılgısını bitir. oz-ailesi (DurumKaydı/Hatırlatıcı) DOSYA-KÖKÜ serbest
      // yerleşir (üst-seviye widget); temel-aile (Proje/Uygulama/ÇalışmaAlanı) proje köküdür.
      konabilir.length ? y(`şuraya konabilir: ${names(konabilir)}`, `can be placed in: ${names(konabilir)}`)
        : t.aile === "oz" ? y("şuraya konabilir: 🗂️ dosya kökünde SERBEST yerleşir (⟦oz~meta⟧ ailesi üst-seviye widget — ⟦DurumKaydı⟧/⟦Hatırlatıcı⟧ gibi; ebeveyn gerekmez)",
          "can be placed in: 🗂️ sits FREELY at the file root (a top-level widget of the ⟦oz~meta⟧ family — like ⟦DurumKaydı⟧/⟦Hatırlatıcı⟧; no parent needed)")
        : t.aile === "temel" ? y("şuraya konabilir: 🌱 proje/dosya KÖKÜ (kendisi kök widget — ⟦Proje⟧/⟦Uygulama⟧/⟦ÇalışmaAlanı⟧)",
          "can be placed in: 🌱 the project or file ROOT (it is itself a root widget — ⟦Proje⟧/⟦Uygulama⟧/⟦ÇalışmaAlanı⟧)")
        : y("şuraya konabilir: (izinliSarma değeri değil — üst-seviye/yüzey kuralına bakın)",
          "can be placed in: (in no container — see the top-level and surface rules)"),
      yuzey ? y(`yüzey kuralı: ${yuzey}`, `surface rule: ${yuzey}`) : "",
    ].filter(Boolean);
    return { metin: satirlar.join("\n"), yapisal: detay, isError: false };
  }
  // genel bakış
  const aileGrup: Record<string, string[]> = {};
  for (const t of tipler) (aileGrup[familyName(t.aile, v)] ??= []).push(v.type(t.ad));
  const kenarTipleri = (snfHam.kenarTipleri ?? []).map((e: { ad: string; ne?: string }) =>
    ({ ...e, ad: v.field(e.ad), ...(e.ne === undefined ? {} : { ne: namesInProse(v.prose("kenarNe", e.ad, e.ne), v) }) }));
  const kenarlar = kenarTipleri.map((e: { ad: string; ne?: string }) => `${e.ad}: ${e.ne ?? ""}`);
  const surface = (key: "duzen" | "yaprak"): string => ((snfHam.yuzeyKurali?.[key] ?? []) as string[]).map(v.type).join(",");
  const satirlar = [
    y(`── 🗂️ SNF-0 kanonu — ${tipler.length} tip · ${(snfHam.kenarTipleri ?? []).length} kenar ──`,
      `── 🗂️ SNF-0 canon — ${tipler.length} types · ${(snfHam.kenarTipleri ?? []).length} edges ──`),
    "",
    y("AİLELER VE TİPLER:", "FAMILIES AND TYPES:"),
    ...Object.entries(aileGrup).map(([a, ts]) => `  ${a}: ${ts.join(" · ")}`),
    "",
    y("KENARLAR (tipli ilişkiler):", "EDGES (typed relations):"),
    ...kenarlar.map((k: string) => `  • ${k}`),
    "",
    y(`YÜZEY KURALI: düzen=${surface("duzen")} · yaprak=${surface("yaprak")}`, `SURFACE RULE: layout=${surface("duzen")} · leaf=${surface("yaprak")}`),
    "",
    y(`Detay için: siniflama { tip: "⟦Adım⟧" } — şema/sarma ilişkileri döner.`,
      `For detail: siniflama { tip: "⟦Adım⟧" } returns the schema and containment relations.`),
  ];
  const yapisal = {
    aileler: aileGrup, kenarTipleri,
    yuzeyKurali: { ...snfHam.yuzeyKurali, duzen: snfHam.yuzeyKurali?.duzen?.map(v.type), yaprak: snfHam.yuzeyKurali?.yaprak?.map(v.type),
      kural: y(snfHam.yuzeyKurali?.kural ?? "", "a layout widget wraps every surface widget; a leaf wraps none") },
    izinliSarma: Object.fromEntries(Object.entries(snfHam.izinliSarma ?? {}).map(([e, c]) => [v.type(e), (c as string[]).map(v.type)])),
  };
  return { metin: satirlar.join("\n"), yapisal, isError: false };
}

// ── araç: başla (DOĞUŞ REHBERİ — OGR-2/doğuş-rehberi turu) ───────────────────────────
// Motor DENETLER ama YÖNLENDİRMEZDİ (kör drift): ajan boş tarlaya düşüp ana.sar/
// teknoloji/plan-ekseni/koni atlıyordu. başla, MIM-4 doğuş omurgasını + koni-dolu şablonu ELE
// verir — Flutter'ın scaffold'u gibi doğuş sırasını öğretir. Dosya YAZMAZ.
const DOGUS_OMURGASI_TR = [
  "🌱 ① <varlık>_anadizin.sar (KÖK; eski adı ana.sar) — Proje ya da ÇalışmaAlanı, kullanılan Teknoloji ve Takım ORADA ilan edilir; teknolojisi ilan edilmemiş yüzey DOĞMAZ",
  "⚖️ ② Yasa/Anayasa — planı sınırlayan üst hüküm katmanıdır; plan onun altında yazılır",
  "🔩 ③ Mekanizma — kesişen altyapı (yönetişim · RBAC · telemetri · denetim izi) BİR KEZ ilan edilir; plan Adımları ona REFERANS verir, içine kopyalamaz. Yasa'nın küçük kardeşi, Plan'ın abisidir — DAĞITMAK YASAKTIR. Modüller arası sıra bağımlı-DAG, aktivasyon faz etiketiyle",
  "📋 ④ Plan — Faz(ZAMAN 🌀) → Blok(İŞ 🪵) → Katman(TEKNOLOJİ 🌿, Takım bağlı) → Adım(AKIŞ 🍃) (dört eksen · TAM-ZİNCİR zorunlu: her Blok bir zaman halkasına, her Adım bir Katman'a bağlanır; ters sarma yasaktır). Katman zeminini önce `takım:` ile onu yürüten Takıma, Takım yoksa `kullanır:` ile tek bir Teknolojiye bağlar; işin türü (karar, süreç, inceleme) zeminde değil AltKatmanın `departman:` alanında yazılır. `teknolojiBağımsız` kaçışı yalnız doğuş anında, projede henüz hiçbir Teknoloji ve Takım yokken Kuruluş Katmanında meşrudur ve geçicidir: zemin ilan edilince kuruluş Adımı kapanmadan silinir, aksi hâlde `yersiz-teknoloji-kaçışı` uyarısı doğar. Zaman bağı nazik rejimdedir: tarih GÜÇLÜ TAVSİYEDİR — hedefTarih verirsen (\"YYYY-AA-GG\" ya da ay hassasiyetiyle \"YYYY-AA\") tarihi geçtiği hâlde açık Adımı kalan Fazı motor bildirir; tarih verilmezse Faz yine açılır (iş akışı kesilmez; erteleme meşru). Faz dosyası düzeni (MIM-1.2): her Faz is/plan/faz/ altında sıra önekli kendi dosyasında (1_dogus.sar, 2_surum.sar, …) yaşar, Faz ilanı dosyanın tepesinde durur ve Blok Faza YALNIZ Faz gövdesine sarılarak bağlanır; `mevsim:` alanı ve Faz'ın `çağır` listesi Blok bağı olarak emeklidir; Fazsız Blok için kaçış yoktur, önceliklendirme bekleyen iş de bir Faza bağlanır; aynı Projenin Fazları tarih ve dosya önekinin doğal sayı sırasıyla tek zincirdir, önceki Faz kapanmadan sonraki Fazda iş başlamaz. Blok kimliği TEKİL ve Blok yaşadığı Fazın gövdesindedir; Adım mekanizmalara `bağımlı:` verir. İhtiyaçları Gereksinim olarak İLAN et ve Adımlar ona bağlansın; böylece hangi Adımın hangi ihtiyacı karşıladığı İZLENEBİLİR kalır",
  "🎯 ⑤ Her Adım KONİ taşır — görev·kabul·üretir·bağımlı·referans·sınır (bekçi: konisiz-adım)",
  "🌉 ⑥ KAVUŞUM · SÖZLEŞME ÖNCE (contract-first) — farklı Takım'a bağlı Adımlar ORTAK Sözleşme köprüsüyle kavuşur, köprüsüz paralel koşulamaz (bekçi: kavuşumsuz-paralellik — F2); Adım üretir Ekran · Ekran çağırır Uç · Uç bağlanır Sözleşme (bekçi: öksüz-düğme·kavuşumsuz-ekran)",
  "🍎 ⑦ ÜRETİM-YERİ — üretilebilir artefakt (Ekran·Uç·Tablo·Servis·Kimlik) `dosya:` ile KODUNUN düşeceği yeri beyan eder; yoksa ağaçtan türetilir — üreten taraf klasör uydurmaz",
];
// MGZ-A11: omurganın İngilizce hanesi aynı yedi halkayı aynı sırayla taşır ve
// dosyadaki adları (tip, alan, tanı kimliği) aynen anar.
const DOGUS_OMURGASI_EN = [
  "🌱 ① ⟦<varlık>_anadizin.sar~<name>_main.sar⟧ (the ROOT) — the ⟦Proje⟧ or ⟦ÇalışmaAlanı⟧, the ⟦Teknoloji⟧ in use and the ⟦Takım⟧ are declared THERE; no surface is written before its technology is declared",
  "⚖️ ② ⟦Yasa⟧/⟦Anayasa⟧ — the upper ruling layer that bounds the plan; the plan is written beneath it",
  "🔩 ③ ⟦Mekanizma⟧ — cross-cutting infrastructure (oversight · RBAC · telemetry · audit trail) is declared ONCE; plan ⟦Adım|s⟧ REFERENCE it and never copy it inside. It comes after the ⟦Yasa⟧ and before the plan, and it is never spread over several places. The order between mechanisms follows from `⟦bağımlı⟧`",
  "📋 ④ Plan — ⟦Faz⟧(TIME 🌀) → ⟦Blok⟧(WORK 🪵) → ⟦Katman⟧(TECHNOLOGY 🌿, bound to ⟦a:Takım⟧) → ⟦AltKatman⟧(DEPARTMENT ☘️) → ⟦Adım⟧(FLOW 🍃) (in strict mode the FULL CHAIN is required: every ⟦Blok⟧ lives in ⟦a:Faz⟧ and every ⟦Adım⟧ in ⟦a:AltKatman⟧). ⟦A:Katman⟧ binds its ground first with `⟦takım⟧:` to the ⟦Takım⟧ that runs it, or, when there is no ⟦Takım⟧, with `⟦kullanır⟧:` to a single ⟦Teknoloji⟧; the kind of work (decision, process, review) is written not in the ground but in the ⟦AltKatman⟧'s `⟦departman⟧:` field. The `⟦teknolojiBağımsız⟧` escape is legitimate only at the start of a project, in the founding ⟦Katman⟧ while the project has no ⟦Teknoloji⟧ and no ⟦Takım⟧ yet, and it is temporary: once the ground is declared it is deleted before the founding ⟦Adım⟧ closes, otherwise the `misplaced-technology-escape` warning appears. A date is STRONGLY RECOMMENDED — if you give `⟦hedefTarih⟧` (\"YYYY-MM-DD\" or, at month precision, \"YYYY-MM\") the engine reports ⟦a:Faz⟧ whose date has passed while ⟦Adım|s⟧ are still open; if you do not, the ⟦Faz⟧ still opens and no work is stopped. ⟦Faz⟧ file layout (MIM-1.2): every ⟦Faz⟧ lives in its own prefix-numbered file under ⟦is/plan/faz/~work/plan/phase/⟧ (⟦1_dogus.sar~1_foundation.sar⟧, ⟦2_surum.sar~2_release.sar⟧, …), the ⟦Faz⟧ declaration stands at the top of the file and ⟦a:Blok⟧ binds to ⟦a:Faz⟧ ONLY by being wrapped in the ⟦Faz⟧ body; the `⟦mevsim⟧:` field and the ⟦Faz⟧ `⟦çağır~call⟧` list are retired as ⟦Blok⟧ bindings; there is no escape for ⟦a:Blok⟧ without ⟦a:Faz⟧, and work awaiting prioritisation is bound to ⟦a:Faz⟧ as well; the ⟦Faz|s⟧ of one ⟦Proje⟧ form a single chain in the natural number order of their dates and file prefixes, and no work starts in a later ⟦Faz⟧ before the earlier one closes. The `⟦kod⟧` of ⟦a:Blok⟧ is UNIQUE and the ⟦Blok⟧ lives in the body of its ⟦Faz⟧; ⟦a:Adım⟧ gives `⟦bağımlı⟧:` to mechanisms. DECLARE needs as ⟦Gereksinim|s⟧ and bind the ⟦Adım|s⟧ to them, so that which ⟦Adım⟧ satisfies which need stays TRACEABLE",
  "🎯 ⑤ Every ⟦Adım⟧ carries a CONE — ⟦görev⟧·⟦kabul⟧·⟦üretir⟧·⟦bağımlı⟧·⟦referans⟧·⟦sınır⟧ (guard: step-without-context)",
  "🌉 ⑥ MEETING POINT · CONTRACT FIRST — ⟦Adım|s⟧ bound to different ⟦Takım|s⟧ meet through a SHARED ⟦Sözleşme⟧ bridge and cannot run in parallel without one (guard: parallel-without-meeting-point — F2); ⟦a:Adım⟧ `⟦üretir⟧` ⟦a:Ekran⟧ · ⟦a:Ekran⟧ `⟦çağırır⟧` ⟦a:Uç⟧ · ⟦a:Uç⟧ binds to ⟦a:Sözleşme⟧ (guards: orphan-button · screen-without-meeting-point)",
  "🍎 ⑦ PRODUCTION PLACE — everything that becomes code (⟦Ekran⟧·⟦Uç⟧·⟦Tablo⟧·⟦Servis⟧·identity) declares with `⟦dosya⟧:` where its CODE will land; otherwise the place is derived from the tree — never invent folders",
];

// Şablonlar artık sablon/*.sar dosyalarında yaşar (tek kaynak) → sablon.ts okur.
// başla üreteci hem bu MCP aracından hem CLI'dan aynı kütüphaneyi çağırır (YUZ-1.2).

/**
 * Uzak indeks üreticisi aynı değişmeyen ağaç için binlerce soru sorar; ağacı bir kez okuyup burada verir. Yaşayan sunucu bunu
 * kullanmaz ve ağacı her çağrıda okur.
 * The generator of the remote index asks thousands of questions about one tree that does not change; it reads the tree once and
 * hands it over here. A live server never does this and reads the tree on every call.
 */
let prepared: { readonly folder: string; readonly programs: ReturnType<typeof programHaritasi> } | undefined;
export function prepareTree(folder: string, programs: ReturnType<typeof programHaritasi>): void { prepared = { folder, programs }; }

/** sef aracı: bir Adım'ın koni+beceri-dolu ŞEF prompt'unu üretir (dizin = .sar ağacı kökü). */
function sefAraci(dizin: string, adimKod: string): { metin: string; isError: boolean } {
  // ADM-STD-MCP-DIKSIYON (OGR-2.1 · YAS-3.4 ③): boş argüman ham hataya düşmesin —
  // aracın doğru kullanımı hata iletisinin kendisinden öğrenilir.
  if (!adimKod.trim()) {
    return { metin: y("✖ sef bir Adım kodu ister — kullanım: sef(dizin: \"<kök>\", adim: \"ADM-X\"). Açık Adımları görmek için denetle-proje (motor-susmaz listesi) ya da gezin(<ADIM-KOD>) kullan.",
      "✖ sef needs ⟦a:Adım⟧ ⟦KOD~ID⟧ — usage: sef(dizin: \"<root>\", adim: \"⟦ADM-X~STP-X⟧\"). To see open ⟦Adım|s⟧ use denetle-proje or gezin(<ID>)."), isError: true };
  }
  const programlar = prepared?.folder === dizin ? prepared.programs : programHaritasi(dizin);
  const paket = baglamMontajla(programlar, adimKod, undefined, undefined, kavramVerisiYukle(), kardesKaynagiKur(programlar, dizin));
  if (!paket) {
    return { metin: y(`✖ '${adimKod}' kodlu Adım bulunamadı (${programlar.size} .sar tarandı — dizin: ${dizin}). Kodu doğrula: gezin(${adimKod}) düğümü iki yönde gösterir; yanlış dizin verdiysen kökü düzelt.`,
      `✖ No ⟦Adım⟧ with ⟦KOD~ID⟧ '${adimKod}' was found (${programlar.size} .sar files scanned — dizin: ${dizin}). Check the ⟦KOD~ID⟧: gezin(${adimKod}) shows the node in both directions; if you passed the wrong dizin, correct the root.`), isError: true };
  }
  // OSS-A12: referans dosyalarının mutlak yolu ve disk durumu CLI ile aynı çözümden gelir.
  const prompt = promptUret(referansDosyalariniDogrula(paket, dizin), current.lang);
  return { metin: `${prompt}\n\n📊 ~${tokenSay(prompt)} ${y("token (yaklaşık)", "tokens (approximate)")}`, isError: false };
}

/** `Step.task` ve `Adım.görev` aynı anahtardır. / Both spellings are the same key of the map. */
function canonicalContext(key: string): string {
  const [type, ...fields] = key.split(".");
  return [canonicalOf(type!, "type") ?? type, ...fields.map((f) => canonicalOf(f, "field") ?? f)].join(".");
}

/** Bir kavramın her yığındaki karşılığı. / The counterparts of a concept in every stack. */
function counterparts(canon: Record<string, unknown>, path: string): string {
  const found = path.split(".").reduce<unknown>((o, p) => (o && typeof o === "object" ? (o as Record<string, unknown>)[p] : undefined), canon);
  return found && typeof found === "object" ? Object.entries(found as Record<string, string>).filter(([k]) => !k.startsWith("_")).map(([k, v]) => `${k}: ${v}`).join(" · ")
    : y("⚠️ kanonda çözülmedi (nöbet: baglam-haritasi.test)", "⚠️ not in the dictionary");
}

/** kavram aracı (KVR-A09): kelime → çeviri katmanının birleşik sonucu; bağlam → harita aileleri.
 *  YUZ-1.2 ②: veri her çağrıda DİSKTEN okunur, yanıtta gömülü kopya yoktur.
 *  STR-3: sorgu kapısıdır — öneri sunar, seçim yapmaz; bulunamama hata değil bulgudur. */
function kavramAraci(kelime?: string, baglam?: string): { metin: string; isError: boolean } {
  if (!kelime && !baglam) {
    return { metin: y("✖ kavram için `kelime` ya da `baglam` gerekli — kelime: serbest terim (ör. 'kapsayıcı', 'hover'); baglam: harita anahtarı (ör. 'Ekran', 'Adım.görev').",
      "✖ kavram needs `kelime` or `baglam` — kelime: a free term (for example, 'container' or 'hover'); baglam: a map key (for example, '⟦Ekran⟧' or '⟦Adım⟧.⟦görev⟧')."), isError: true };
  }
  const s: string[] = [], v = current;
  if (kelime) {
    const c = cevir(kelime), path = canonicalConceptPath(kelime), paths = path === undefined ? conceptsNamed(kelime, c.words.length === 0) : [path], data = kavramVerisiYukle();
    // Yol dosyanın dilinde yazılır; karşılıklar yığınların kendi adlarıdır. / The path in the language of the file, the counterparts in the words of the stacks.
    const lines = paths.map((one) => `- ${y(`Kanon kavramı '${conceptPath(one, v.names)}'`, conceptPath(one, v.names))} → ${data === undefined ? "" : counterparts(data.kanon, one)}`);
    if (c.sarmal) {
      lines.push(y(`- 🌀 Sarmal kavramı '${c.sarmal.kavram}'`, `- 🌀 A concept of Sarmal: '${c.sarmal.en ?? c.sarmal.kavram}'`) +
        `${c.sarmal.en && v.lang === "tr" ? ` (${c.sarmal.en})` : ""}${c.sarmal.nerede ? ` — ${y(c.sarmal.nerede, c.sarmal.neredeEn ?? c.sarmal.nerede)}` : ""}`);
      lines.push(`  ${y(c.sarmal.tanim, c.sarmal.tanimEn ?? c.sarmal.tanim)}`, y(`  ↳ Kanonik dayanak: ${c.sarmal.dayanak}`, `  ↳ It is based on ${c.sarmal.dayanakEn ?? c.sarmal.dayanak}.`));
    }
    for (const word of c.words) lines.push(y(`- Sarmal dili (${wordKind(word, "tr")}): tr=${word.tr} · en=${word.en}`, `- A word of Sarmal (${wordKind(word, "en")}): ${word.en}${v.names === "tr" ? `, written ${word.tr} in this project` : ""}`));
    if (c.terim && (v.lang === "tr" || !paths.length)) lines.push(y(`- Terim: ${c.terim.tr} ↔ ${c.terim.en}`, `- Term: ${c.terim.en}`));
    if (lines.length) s.push(y(`🔍 '${kelime}' sorgusu:`, `🔍 '${kelime}':`), ...lines);
    else s.push(y(`'${kelime}' için kayıt yok. Daha genel bir sözcük dene ya da \`baglam\` ile sor (örneğin '⟦Ekran⟧').`,
      `No entry for "${kelime}". Try a more general word, or ask with \`baglam\`, for example '⟦Ekran⟧'.`));
  }
  if (baglam) {
    const veri = kavramVerisiYukle();
    if (!veri) return { metin: y("✖ kavram verisi yüklenemedi — ogreti/bilgi/tasarim_sozlugu altındaki harita ya da kanon okunamadı.",
      "✖ The kavram data could not be loaded — the map or canon under ogreti/bilgi/tasarim_sozlugu could not be read."), isError: true };
    const shown = baglamAdi(canonicalContext(baglam), current);
    const bağlamKaydı = veri.harita.bağlamlar?.[canonicalContext(baglam)];
    if (!bağlamKaydı) {
      s.push(y(`'${baglam}' haritada tanımlı bir bağlam değil. Tanımlı anahtarlar: `, `'${baglam}' is not a context defined in the map. Defined keys: `) +
        Object.keys(veri.harita.bağlamlar ?? {}).map((k) => baglamAdi(k, current)).join(" · "));
    } else {
      s.push(y(`🗺️ '${shown}' bağlamının aday aileleri (öneri — dayatma değil):`, `🗺️ Candidate families for the '${shown}' context (suggestions, not mandates):`));
      for (const aileAd of bağlamKaydı.öner ?? []) {
        const aile = veri.harita.aileler?.[aileAd];
        if (!aile) continue;
        const { ad, soru } = conceptFamily(aileAd, aile, current);
        s.push(`### ${ad}${soru ? ` — ${soru}` : ""}`);
        for (const yol of aile.üyeler ?? []) {
          s.push(`- ${conceptPath(yol, current.names)} → ${counterparts(veri.kanon, yol)}`);
        }
      }
    }
  }
  return { metin: s.join("\n"), isError: false };
}

/** gezin aracı: kod → tanım + atıflar (eklenti F12/⇧F12 ile aynı çekirdek — kimlik.ts · YUZ-1.2).
 *  Her çağrıda dizin taze taranır (~200ms/155 dosya) — MCP süreci uzun yaşar,
 *  bayat indeks riskine karşı doğruluk tercih edildi (önbellek gerekirse sonra). */
// EMJ-A05: CLI `sarmal karne` ile BİREBİR aynı çekirdek (karneRaporu) — çift mantık yok (YUZ-1.2).
/** davranış-katmanı turu (OGR-2.2): öğretim kapısı — konusuz: kanondan karşılama kartı (CLI ile
 *  AYNI üretici — YUZ-1.2 çift-kaynak yasak); konulu: ogreti/ogrenme/ rafındaki eşleşen
 *  Beceri kartının TAM metni (tek kaynak: kartın kendisi — özet türetilmez). */
function ogretAraci(konu?: string): { metin: string; isError: boolean } {
  if (!konu?.trim()) return { metin: ogretKarti(guncelSnf(), current.lang) + tazelemeNotu(), isError: false };
  // BKM-DNT-A16: arama gövdesi beceri-karti.ts'e taşındı — CLI ikizi de oradan okur
  // (YUZ-1.2). Raf adresi kurulumun kendi konumundan çözülür, çağıranın çalışma
  // dizininden DEĞİL; bu yüzden konu kartı boş bir dizinde de yanıt verir.
  return beceriKartiBul(konu, undefined, current.lang);
}

function karneAraci(dizin: string): { metin: string; isError: boolean } {
  const etkinSnf = siniflamaOrtuMerge(guncelSnf(), siniflamaOrtuYukle(dizin));
  const rapor = karneRaporu(etkinSnf, programHaritasi(dizin), current.lang);
  return { metin: rapor, isError: rapor.startsWith("✖") };
}

function gezinAraci(dizin: string, kod: string): { metin: string; isError: boolean } {
  if (!kod) return { metin: y("✖ gezin: 'kod' argümanı gerekli (aranacak düğümün kimliği).", "✖ gezin: the 'kod' argument is required (the identity of the node to look up)."), isError: true };
  const indeks = dizindenIndeks(dizin);
  if (!indeks.dosyaSayisi()) {
    return { metin: bosDizinMetni(dizin), isError: true };
  }
  const rapor = gezinRaporu(indeks, kod, dosyaOkuGuvenli, undefined, undefined, current.lang);   // NTK-A06: bağlam kartı MCP yüzünde de
  return { metin: rapor, isError: rapor.startsWith("✖") };
}

// VIT-GRAF-A02: CLI `sarmal graf` ile BİREBİR aynı serileştirici (grafYuz) — çift mantık yok (YUZ-1.2).
function grafAraci(dizin: string, kok?: string): { metin: string; isError: boolean } {
  const programlar = programHaritasi(dizin);
  if (!programlar.size) {
    return { metin: bosDizinMetni(dizin), isError: true };
  }
  // ORK-4 (KPS-ADA-A01): CLI ikizinin taşıdığı ad alanı kapısı burada da taşınır.
  const kapi = adAlaniKapisi(programlar, dizin);
  const dag = dagKur(programlar, { adAlaniCozulur: (h, d) => kapi.cozulur(h, d) });
  // BKM-MCP-A03: VARSAYILAN ÖZETTİR. Tam graf bu depoda 436.698 karakter ölçüldü
  // ve ilk dış kullanıcının istemcisinde 55.916 karakterlik bir çıktı sınırı aşıp
  // dosyaya düşmüştü; ajan yalnız kuyruğunu okuyabiliyordu. Ayrıntı kök koduyla
  // istenir ve o yol tam JSON'u olduğu gibi döndürür (serileştirici değişmedi).
  const g = grafCikar(dag, kok);
  if (g === undefined) {
    // KPS-KOD-A01: kardeş projelerde ortak kod "yok" değildir — seçenekler projesiyle sorulur.
    return { metin: dugumYokMetni(dag, kok!, y(`✖ '${kok}' kodlu düğüm grafikte yok — önce ilan et (kod: ${kok}).`,
      `✖ No node with ⟦KOD~ID⟧ '${kok}' is in the graph — declare it first (⟦kod⟧: ${kok}).`), current.lang, current.names), isError: true };
  }
  if (kok === undefined) {
    return { metin: grafOzetYuzu(g, `${MCP_ARAC_ADI.graf} { dizin, kok: "${y("<KOD>", "<⟦KOD~ID⟧>")}" }`, current.lang, programsLanguage(programlar.values(), current.names), (file) => programlar.get(file)?.language), isError: false };
  }
  return { metin: grafJson(g, programsLanguage(programlar.values(), current.names)), isError: false };
}

/** Şablon türleri okuyanın dilinde. / The template kinds for the reader. */
const templateKinds = (): string[] => sablonTurleri().map((t) => templateKind(t, current.lang));

function baslaAraci(turHam?: string): { metin: string; isError: boolean } {
  const tur = turHam === undefined ? undefined : canonicalTemplateKind(turHam);
  const omurga = y("🌳 DOĞUŞ OMURGASI (üstteki abi alttakini DOĞURUR, alttaki ona bağımlıdır):\n",
    "🌳 THE ORDER OF A PROJECT (every level prepares the next one, and the next one depends on it):\n") +
    DOGUS_OMURGASI_TR.map((tr, i) => "  " + y(tr, DOGUS_OMURGASI_EN[i]!)).join("\n");
  if (!tur) {
    return {
      metin: [
        y("🌱 SARMAL DOĞUŞ REHBERİ — yazmadan ÖNCE oku; motor yalnız denetlemez, yönlendirir de.",
          "🌱 Sarmal PROJECT GUIDE — read it BEFORE you write; the engine does not only check, it also guides."),
        "",
        // BKM-DNT-A16: rehber ile karşılama kartı AYNI anlatıyı taşır (tek üretici,
        // YUZ-1.2). Bu araç boş bir dizinde de koştuğu için doğuş anının öğretisi
        // ajana buradan da ulaşır; kart okunmamış olsa bile kanal kapanmaz.
        dogusAnlatisi(current.lang),
        "",
        mimariDiyalog(current.lang),
        "",
        omurga,
        "",
        y(`📐 Koni-dolu şablon iste: başla { tür: ${sablonTurleri().map((t) => `"${t}"`).join(" | ")} }`,
          `📐 Ask for a complete template: ${MCP_ARAC_ADI.basla} { tur: ${templateKinds().map((t) => `"${t}"`).join(" | ")} }`),
        "",
        // Vitrinlerin metni Türkçedir; İngilizce okuyana aynı işi yukarıdaki dolu şablonlar görür. / The showcase files are Turkish; for an English reader the complete templates above do the same.
        ...(current.lang === "tr" ? ["🖼️ DOLU vitrin örnekleri (kopyala ve uyarla; düğüm baştan dolu doğsun): ornek/vitrinler/dogus_proje.sar · dogus_ekran.sar · dogus_etmen.sar."] : []),
        y("⚠️ Motor seni yönlendirir — yazınca denetle ile gör: anadizin-plan-karışması · ana-yok · konisiz-adım · öksüz-düğme · kavuşumsuz-ekran · sözleşmesiz-uç.",
          "⚠️ The engine guides you — after writing, see it with denetle: plan-in-root-file · step-without-context · orphan-button · screen-without-meeting-point."),
        y("📜 Kural: kurallar · 🗂️ Tip: siniflama · ✅ Doğrulama: denetle · 🧭 Gezinme: gezin { kod } (⌘+tık/F12'nin ajan hâli — KOD gördüğünde dosya tarama, gezin'e sor).",
          "📜 Canon rules: kurallar · 🗂️ Types: siniflama · ✅ Checking: denetle · 🧭 Navigation: gezin { kod } (the agent counterpart of ⌘+click/F12 — when you see ⟦a `kod`~an `id`⟧, do not scan files, ask gezin)."),
        y("GÖREV: bu araç REHBER ve şablon verir; dosyayı SEN yazarsın — burası yönetişim katmanıdır, derleyici değil.",
          "TASK: this tool gives a GUIDE and a template; YOU write the file — this is an oversight layer, not a compiler."),
      ].join("\n"),
      isError: false,
    };
  }
  const s = sablonMetni(tur, current.lang, current.names);
  if (!s) {
    return {
      metin: y(`✖ Bilinmeyen tür: "${turHam}". Geçerli: `, `✖ Unknown tur: "${turHam}". Valid: `) + templateKinds().join(" · "),
      isError: true,
    };
  }
  return {
    metin: [
      s.baslik,
      // Şablon dosyaların dilinde yazılır; okuyan başka dildeyse nedeni söylenir. / The template follows the files; a reader of the other language is told why.
      ...(current.lang === current.names ? [] : [y("ℹ️ Bu projenin dosyaları İngilizce yazıldığı için şablon da İngilizce sözcüklerledir. Türkçe şablon: { tur, lang: \"tr\" }.",
        "ℹ️ The files of this project use the Turkish words, so the template does too. For the English words: { tur, lang: \"en\" }.")]),
      "",
      // Kök türlerinde (yeni ağaç doğuyor) doğuş anlatısı da basılır: kademeli onay
      // ile diyalog disiplini tam da bu iki türde atlanmaktadır (BKM-DNT-A16).
      ...(["proje", "çalışmaalanı"].includes(tur.toLocaleLowerCase("tr")) ? [dogusAnlatisi(current.lang), "", mimariDiyalog(current.lang), ""] : []),
      omurga,
      "",
      y("📋 ŞABLON (kopyala, doldur — <...> yer-tutucuları gerçek değerle değiştir):",
        "📋 TEMPLATE (copy and fill it in — replace the <...> placeholders with real values):"),
      "```sar",
      s.sablon,
      "```",
      "",
      y("🛡️ BEKÇİ (bu şablonu boş bırakırsan motor uyarır): ", "🛡️ GUARD (the engine warns if you leave this template empty): ") + s.bekci,
      "",
      y("✍️ Yazınca denetle { kaynak } ile doğrula — motor eksik niyeti SÖYLER.",
        "✍️ After writing, verify it with denetle { kaynak } — the engine TELLS you the missing intent."),
    ].join("\n"),
    isError: false,
  };
}

// ── BKM-MCP-A01 araçları ─────────────────────────────────────────────────────

const SARMAL_CLI = fileURLToPath(new URL("./sarmal.ts", import.meta.url));

/** denetle-proje: CLI TAM-denetimi alt-süreç köprüsüyle — çıktı AYNEN döner.
 *  BİLİNÇLİ ARA-ÇÖZÜM (kapi_kapsami.sar'da beyanlı): denetleKomutu'nun saf
 *  kütüphaneleştirilmesi RAY-3'ün işi; o güne dek tek-kaynak alt-süreçle korunur. */
function denetleProjeAraci(dizin: string): { metin: string; isError: boolean } {
  try {
    const cikti = execFileSync(process.execPath, [SARMAL_CLI, "denetle", dizin],
      { encoding: "utf8", timeout: 120_000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, SARMAL_DIL: current.lang } });
    return { metin: cikti.trimEnd(), isError: false };
  } catch (e) {
    const h = e as { stdout?: string; stderr?: string; status?: number | null; message?: string };
    const metin = [h.stdout, h.stderr].filter(Boolean).join("\n").trimEnd();
    // çıkış 4 = drift bulundu — denetim deseniyle tutarlı: drift aracın SONUCU, hatası değil.
    if (h.status === 4 && metin) return { metin, isError: false };
    return { metin: metin || y(`✖ denetle-proje koşulamadı: ${h.message ?? "bilinmeyen hata"}`,
      `✖ denetle-proje could not run: ${h.message ?? "unknown error"}`), isError: true };
  }
}

/** Üretilen yapının okuyana görünen türü, hizalı. / The kind of a structure for the reader, padded. */
const structureKind = (kind: "dizin" | "dosya"): string => y(kind.padEnd(6), (kind === "dizin" ? "folder" : "file").padEnd(6));

/** iskelet: giriş dosyasında İLAN EDİLEN ama diskte OLMAYAN yapıyı üretir (GBR-A04/#7).
 *  Çekirdek CLI --iskelet ile TEK kaynak (iskeletPlani + iskeletYaz · YUZ-1.2). Güvenli
 *  varsayılan ÖNİZLEME (uret=false diske dokunmaz); mevcut yapı EZİLMEZ. */
function iskeletAraci(dizin: string, uret: boolean): { metin: string; isError: boolean } {
  // BKM-DNT-A13 · ÖLÇMEDEN KAP İDDİASI YASAĞI. Bu yüzey, denetim komutunda
  // V1B-TANI-A01 ile kapatılan kusurun ikizini taşıyordu: hem diskte hiç
  // bulunmayan bir yol hem de bir DOSYA yolu verildiğinde "içinde giriş dosyası
  // yok" cümlesini basıyor, yani verilen yolun bir KAP olduğunu hiç ölçmeden
  // iddia ediyordu (bağımsız denetçi ölçümü · 2026-08-09). Ölçüm artık ÖNCE
  // yapılır ve üç durumun her biri kendi doğru cümlesini alır.
  const tur = yolTuru(dizin);
  if (tur === "yok") {
    return {
      metin: y(`✖ '${dizin}' yolu diskte bulunamadı; iskelet, var olmayan bir yolun içinde giriş dosyası arayamadığı için durdu. Yolu düzelt ya da o kökü önce doğur: dogus { hedef: "${dizin}", tur: "proje" }.`,
        `✖ The path '${dizin}' was not found on disk; iskelet stopped because it cannot look for a root file inside a path that does not exist. Correct the path or create that root first: dogus { hedef: "${dizin}", tur: "project" }.`),
      isError: true,
    };
  }
  if (tur === "dosya") {
    return {
      metin: y(`✖ '${dizin}' bir dosyadır, dizin değildir; iskelet ise ilanı bir DİZİNİN içindeki giriş dosyasından okur ve verilen yol dizin olmadığı için arama hiç başlayamadı. İskeleti dosyanın bulunduğu dizine koş: iskelet { dizin: "${dirname(dizin)}" }.`,
        `✖ '${dizin}' is a file, not a folder; iskelet reads the declaration from the root file inside a FOLDER, and because the given path is not a folder the search never started. Run iskelet on the folder of the file: iskelet { dizin: "${dirname(dizin)}" }.`),
      isError: true,
    };
  }
  const anaAdi = anadizinBul(dizin);
  if (!anaAdi || !existsSync(anaAdi)) {
    return { metin: y(`✖ '${dizin}' dizininde giriş dosyası yok (ana-yok) — önce giriş ilanını yaz (başla { tür }), sonra iskelet.`,
      `✖ The folder '${dizin}' has no root file — write it first (basla { tur }), then iskelet.`), isError: true };
  }
  let program;
  try {
    program = ayristir(belirtecle(readFileSync(anaAdi, "utf8")));
  } catch (e) {
    return { metin: y(`✖ Giriş dosyası ayrıştırılamadı (${anaAdi}): ${(e as Error).message} — söz-dizimi düzelt, sonra iskelet.`,
      `✖ The root file could not be parsed (${anaAdi}): ${(e as Error).message} — fix the syntax, then iskelet.`), isError: true };
  }
  const etkinSnf = siniflamaOrtuMerge(guncelSnf(), siniflamaOrtuYukle(dizin));
  const plan = iskeletPlani(program, etkinSnf);
  const giris = anaAdi.slice(anaAdi.lastIndexOf("/") + 1);

  if (!uret) {
    // ── ÖNİZLEME (güvenli varsayılan · diske DOKUNMAZ) ──
    const eksik = plan.ogeler.filter((o) => !existsSync(join(dizin, o.yol)));
    if (!eksik.length) {
      return { metin: y(`✅ İskelet ZATEN TAM → ${dizin} (giriş: ${giris})\nİlan-edilen ${plan.ogeler.length} yapının hepsi diskte var — üretilecek yeni yok.`,
        `✅ The skeleton is ALREADY COMPLETE → ${dizin} (entry: ${giris})\nAll ${plan.ogeler.length} declared structures exist on disk — nothing new to generate.`), isError: false };
    }
    const liste = eksik.map((o) => `  + ${structureKind(o.tur)} ${o.yol}`).join("\n");
    return {
      metin: y(`🔍 İSKELET ÖNİZLEME → ${dizin} (giriş: ${giris})\n` +
        `Üretilecek ${eksik.length} EKSİK yapı (mevcutlara DOKUNULMAZ):\n${liste}\n\n` +
        `⚙️ Gerçekten üret: iskelet { dizin: "${dizin}", uret: true }`,
      `🔍 SKELETON PREVIEW → ${dizin} (entry: ${giris})\n` +
        `${count(eksik.length, "MISSING structure")} would be generated (existing ones are NOT TOUCHED):\n${liste}\n\n` +
        `⚙️ Generate for real: iskelet { dizin: "${dizin}", uret: true }`),
      isError: false,
    };
  }

  // ── GERÇEK ÜRETİM (iskeletYaz — CLI --iskelet ile aynı çekirdek) ──
  const sonuc = iskeletYaz(plan, dizin);
  const olusan = sonuc.filter((u) => u.durum === "oluşturuldu");
  const dz = olusan.filter((u) => u.oge.tur === "dizin").length;
  const ds = olusan.filter((u) => u.oge.tur === "dosya").length;
  const atlanan = sonuc.length - olusan.length;
  const liste = olusan.length ? olusan.map((u) => `  + ${structureKind(u.oge.tur)} ${u.oge.yol}`).join("\n")
    : y("  (yeni üretilmedi — ilan-edilen her şey zaten diskte vardı)", "  (nothing new was generated — everything declared was already on disk)");
  return {
    metin: y(`✅ İSKELET ÜRETİLDİ → ${dizin} (giriş: ${giris})\n${liste}\n\n` +
      `📊 ${dz} dizin · ${ds} dosya oluşturuldu${atlanan ? ` · ${atlanan} atlandı (zaten vardı, EZİLMEDİ)` : ""}.\n` +
      `🧭 Sıradaki: denetle-proje { dizin: "${dizin}" } — kayıp-yapı temizlendi mi doğrula.`,
    `✅ SKELETON GENERATED → ${dizin} (entry: ${giris})\n${liste}\n\n` +
      `📊 ${count(dz, "folder", "folders")} · ${count(ds, "file")} created${atlanan ? ` · ${atlanan} skipped (already present, NOT OVERWRITTEN)` : ""}.\n` +
      `🧭 Next: denetle-proje { dizin: "${dizin}" } — verify that missing-structure is cleared.`),
    isError: false,
  };
}

/** etki: ileri kapanış — CLI etki yüzüyle aynı çekirdek (etkiMetni · YUZ-1.2). */
function etkiAraci(dizin: string, kod: string): { metin: string; isError: boolean } {
  if (!kod) return { metin: y("✖ etki: 'kod' argümanı gerekli (biçim: Adım için <ONEK>-<KONU>-A<NN>, öteki düğümler için <ONEK>-<KONU>).", "✖ etki: the 'kod' argument is required (format: <PREFIX>-<TOPIC>-A<NN> for a Step, <PREFIX>-<TOPIC> for other nodes)."), isError: true };
  const programlar = programHaritasi(dizin);
  if (!programlar.size) {
    return { metin: bosDizinMetni(dizin), isError: true };
  }
  const metin = etkiMetni(dagKur(programlar), kod, current.lang, (file) => programlar.get(file)?.language ?? current.names);
  return {
    metin: metin + y("\n🧭 Listedeki bir KOD'un tanımına/atıflarına gitmek için: gezin { kod, dizin } (F12'nin ajan hâli).",
      "\n🧭 To open the definition and references of a node in the list: gezin { kod, dizin } (the agent counterpart of F12)."),
    isError: metin.startsWith("✖"),
  };
}

/** bul: düğüm KOD/ad/niyet metin araması (⌘T'nin ajan hâli) — programHaritasi üstünde saf gezinti. */
function bulAraci(dizin: string, metin: string): { metin: string; isError: boolean } {
  if (!metin) return { metin: y("✖ bul: 'metin' argümanı gerekli.", "✖ bul: the 'metin' argument is required."), isError: true };
  const programlar = programHaritasi(dizin);
  if (!programlar.size) {
    return { metin: bosDizinMetni(dizin), isError: true };
  }
  const SONUC_SINIRI = 50;
  // Büyük harf iki dilde başka küçülür (I → ı ya da i); arama ikisini de dener, çünkü bir metnin dili dosyanınkinden ayrı olabilir.
  // A capital letter is lowered differently in each language, and a text may be in another language than its file; the search tries both.
  const has = (text: string | undefined): boolean =>
    text !== undefined && (["tr", "en"] as const).some((lang) => toLower(text, lang).includes(toLower(metin, lang)));
  const sonuclar: string[] = [];
  let toplam = 0;
  // KPS-KOD-A01 · ORK-4: çatı penceresinde (birden çok Proje kökü) her sonuç
  // kendi Projesiyle etiketlenir — aynı kod iki projede çıktığında hangisinin
  // hangisi olduğu yol tahminine bırakılmaz. Tek projeli depoda etiket basılmaz.
  const kapsamlar = projeKapsamlari(programlar);
  const cokProjeli = new Set(kapsamlar.map((k) => k.kod)).size > 1;
  const projeEtiketi = (etiket: string): string => {
    if (!cokProjeli) return "";
    const p = sahipProjeKapsami(etiket, kapsamlar)?.kod;
    return p ? `[${p}] ` : y("[çatı] ", "[umbrella] ");
  };
  for (const [etiket, program] of programlar) {
    const file = voice(current.lang, fileLanguage(program, current.names));   // tip ve alan bu dosyadaki gibi / type and field as in this file
    const gez = (d: Dugum): void => {
      const p = (ad: string): string | undefined => d.parametreler.find((x) => x.ad === ad)?.deger.metin;
      const kod = p("kod");
      const ad = p("ne") ?? p("ad");
      const gorev = d.ozellikler.find((x) => x.ad === "görev")?.deger.metin;
      // EKL-F10-A12: Founder'ın dört geribildirim kanalı da aranır; eşleşen kanal
      // raporda kendi adıyla görünür ki ajan takdiri MCP'den bulabilsin (STR-4).
      const kanal = GERIBILDIRIM_KANALLARI
        .map((k) => [k, p(k) ?? d.ozellikler.find((x) => x.ad === k)?.deger.metin] as const)
        .find(([, v]) => has(v));
      // eşleşen İLK alan raporlanır (kod > ad > görev > belge > kanal) — tek düğüm tek satır.
      const alan = kod && has(kod) ? ["kod", kod]
        : ad && has(ad) ? ["ad", ad]
        : gorev && has(gorev) ? ["görev", gorev]
        : d.belge && has(d.belge) ? ["belge", d.belge]
        : kanal ? [kanal[0], kanal[1] as string] : undefined;
      if (alan) {
        toplam++;
        if (sonuclar.length < SONUC_SINIRI) {
          const kisa = alan[1].length > 100 ? alan[1].slice(0, 97) + "…" : alan[1];
          sonuclar.push(`  ${projeEtiketi(etiket)}${etiket}:${d.satir}:${d.sutun}  [${file.type(d.ad)}${kod ? ` ${kod}` : ""}] ${alan[0] === "belge" ? y("belge", "document") : file.field(alan[0]!)}: ${kisa.replace(/\n/g, " · ")}`);
        }
      }
      for (const c of d.cocuklar) gez(c);
    };
    for (const b of program.bildirimler) gez(b);
  }
  if (!toplam) {
    return { metin: y(`🔎 "${metin}" hiçbir düğümün KOD/ad/görev/belge/geribildirim alanında geçmiyor (${programlar.size} .sar tarandı — boş ≠ hata).`,
      `🔎 "${metin}" does not occur in the ⟦KOD~ID⟧, name, ⟦görev⟧, document or feedback field of any node (${programlar.size} .sar files scanned — empty ≠ error).`), isError: false };
  }
  const kirpNotu = toplam > SONUC_SINIRI ? y(`\n… ilk ${SONUC_SINIRI} gösterildi (toplam ${toplam} — aramayı daralt).`,
    `\n… the first ${SONUC_SINIRI} are shown (${toplam} in total — narrow the search).`) : "";
  return {
    metin: y(`🔎 "${metin}" → ${toplam} düğüm:\n`, `🔎 "${metin}" → ${count(toplam, "node")}:\n`) + `${sonuclar.join("\n")}${kirpNotu}` +
      y("\n🧭 Bir sonucun tanımı/atıfları için: gezin { kod, dizin } (F12'nin ajan hâli).",
        "\n🧭 For a result's definition and references: gezin { kod, dizin } (the agent counterpart of F12)."),
    isError: false,
  };
}

/** bicimle: BÇ-standart metin döndürür — dosya YAZMAZ (yazmak çağıranın işi). */
function bicimleAraci(kaynak: string): { metin: string; isError: boolean } {
  if (typeof kaynak !== "string" || !kaynak.trim()) {
    return { metin: y("✖ bicimle: 'kaynak' argümanı gerekli (.sar kaynak metni).", "✖ bicimle: the 'kaynak' argument is required (.sar source text)."), isError: true };
  }
  return { metin: bicimle(kaynak, "\n"), isError: false };
}

/** prizma: json/yaml/xml yansıt + md okuma yüzü (prizmaMd) — CLI `yansıt` ile aynı çekirdek (YUZ-1.2). */
function prizmaAraci(kaynak: string, yuz: string): { metin: string; isError: boolean } {
  const YUZLER = ["json", "yaml", "xml", "md"];
  if (!YUZLER.includes(yuz)) {
    return { metin: y(`✖ prizma: bilinmeyen yüz "${yuz}". Geçerli: `, `✖ prizma: unknown yuz "${yuz}". Valid: `) + YUZLER.join(" · "), isError: true };
  }
  try {
    const metin = yuz === "md" ? prizmaMd(kaynak, current.lang) : yansıt(kaynak, yuz as Yüz);
    return { metin, isError: false };
  } catch (e) {
    if (e instanceof SozDizimHatasi) {
      return { metin: y(`✖ prizma: kaynak ayrıştırılamadı — ${e.satir}:${e.sutun} ${e.message}`,
        `✖ prizma: the source could not be parsed — ${e.satir}:${e.sutun} ${taniYuzu(sozDizimTanisi(e)).mesaj}`), isError: true };
    }
    throw e;
  }
}

/** İki dildeki durum sözcüğünün asıl adı; tanınmıyorsa olduğu gibi. / The canonical status for a word in either language. */
const canonicalStatus = (word: string): string => canonicalOf(word, "value", "durum", "Adım") ?? word;

/**
 * Planın `dosya:` yollarının kökü: dosyanın üstündeki en yakın giriş dosyasının klasörü. Arama verilen klasörün (`limit`) üstüne ÇIKMAZ;
 * orada da giriş dosyası yoksa kök verilen klasörün kendisidir ve `found` yanlıştır. Sınır, araca verilen klasörün dışındaki bir dosyanın koşmasını önler.
 * Root of the `file:` paths: the nearest folder above the plan with an entry file. The search never leaves the given folder (`limit`);
 * without an entry file the root is that folder itself and `found` is false. The limit keeps a file outside the given folder from running.
 */
function projectRootOf(file: string, limit: string): { root: string; found: boolean } {
  const top = resolve(limit), inside = top.endsWith(sep) ? top : top + sep;
  for (let at = dirname(resolve(file)); at === top || at.startsWith(inside); at = dirname(at)) {
    if (anadizinBul(at)) return { root: at, found: true };
    if (at === top) break;
  }
  return { root: top, found: false };
}

/** Adımın ağaçtaki durumu; yazılmamışsa tanımsız. / The status of the step in the tree, undefined when it is not written. */
function statusInPlan(nodes: readonly Dugum[], kod: string): string | undefined {
  for (const node of nodes) {
    if (node.ad === "Adım" && node.parametreler.some((p) => p.ad === "kod" && p.deger.metin === kod))
      return [...node.parametreler, ...node.ozellikler].find((p) => p.ad === "durum")?.deger.metin;
    const found = statusInPlan(node.cocuklar, kod);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Kapanışın başarı cümlesi: kaç sınama geçti ya da gerekçe yazıldı. / What closed the step: the tests that passed, or the reason. */
function closingNote(record: ClosingRecord): string {
  if (record.kind === "reason") {
    const n = record.skipped.length;
    return y(`(sınama koşmadı; gerekçe ⟦koşu⟧ alanına yazıldı${n ? `, atlanan sınama: ${n}` : ""}).`,
      `(no test ran; the reason was written to ⟦koşu⟧${n ? `, skipped ${n === 1 ? "test" : "tests"}: ${n}` : ""}).`);
  }
  const files = record.runs.length, tests = record.runs.reduce((sum, r) => sum + r.passed, 0);
  return y(`(${files} sınama dosyası koştu, ${tests} sınama geçti; kanıt ⟦koşu⟧ alanına yazıldı).`,
    `(${files} test file${files === 1 ? "" : "s"} ran, ${tests} test${tests === 1 ? "" : "s"} passed; the evidence was written to ⟦koşu⟧).`);
}

/** durum-guncelle: İLK yazan araç — DAR SINIR (Adım.durum, kapanışta ayrıca koşu kaydı · yalnız kanon enum ·
 *  adimDurumYaz: kilit + satirdaDegerDegistir + re-parse guard; şüphede DOKUNMAZ).
 *  `tamamlandı` önce kapanış kapısından geçer: sınamalar koşar ya da yazılı gerekçe alınır. */
function durumGuncelleAraci(dizin: string, kod: string, durumHam: string, gerekce?: string): { metin: string; isError: boolean } {
  const durum = canonicalStatus(durumHam);
  const gecerli = guncelSnf().semalar?.["Adım"]?.enum?.durum ?? [];   // normalize kanon — `*` çözülmüş (doğuş-rehberi turu)
  if (!kod) return { metin: y("✖ durum-guncelle: 'kod' argümanı gerekli (Adım KOD'u).", "✖ durum-guncelle: the 'kod' argument is required (⟦a:Adım⟧ ⟦KOD~ID⟧)."), isError: true };
  if (!gecerli.includes(durum)) {
    return {
      metin: y(`✖ Geçersiz durum: "${durumHam}" — dosyaya DOKUNULMADI. Geçerli (kanondan): `,
        `✖ Invalid ⟦durum⟧: "${durumHam}" — the file was NOT TOUCHED. Valid (from the canon): `) + gecerli.map((d) => wordFor(d, "value", current.lang, "durum")).join(" · "),
      isError: true,
    };
  }
  const programlar = programHaritasi(dizin);
  if (!programlar.size) {
    return { metin: bosDizinMetni(dizin), isError: true };
  }
  const etiket = adimEtiketiBul(programlar, kod);
  if (!etiket) {
    return { metin: y(`✖ '${kod}' kodlu Adım bulunamadı (${programlar.size} .sar tarandı) — dosyaya DOKUNULMADI.`,
      `✖ No ⟦Adım⟧ with ⟦KOD~ID⟧ '${kod}' was found (${programlar.size} .sar files scanned) — the file was NOT TOUCHED.`), isError: true };
  }
  // Yazılan dosyanın sözcükleri: çatıda her projenin dili başka olabilir. / The words of the file that is written; in a workspace each project may have its own language.
  current = voice(current.lang, fileLanguage(programlar.get(etiket)!, current.names));
  // TUR-2 DURUM MAKİNESİ: geçiş tablosu KANONDAN geçer — yasak geçiş (bloklu→
  // tamamlandı) adimDurumYaz içinde YAZ-ANINDA reddedilir (üç yazıcı tek mesaj).
  const file = join(dizin, etiket);
  const closes = durum === "tamamlandı" && statusInPlan(programlar.get(etiket)!.bildirimler, kod) !== "tamamlandı";
  let closing: ClosingRecord | undefined;
  if (closes) {
    const home = projectRootOf(file, dizin);
    const verdict = checkClosing({
      file, step: kod, programs: programlar, root: home.root, ...(home.found ? {} : { rootIsLimit: true }), date: new Date().toISOString().slice(0, 10), reader: current.lang,
      ...(gerekce === undefined ? {} : { reason: gerekce }),
    });
    if (verdict.kind !== "ready") {
      const next = verdict.kind === "tests-failed"
        ? y("\n🧭 Sınamayı onar ve aracı yeniden çağır. Sınama bilerek atlanıyorsa nedenini gerekce alanına yaz.",
          "\n🧭 Repair the test and call the tool again. If the test is skipped on purpose, write why in the gerekce field.")
        : verdict.kind === "reason-required" || verdict.kind === "tests-not-run"
          ? y("\n🧭 Gerekçeyle kapatmak için aynı çağrıyı gerekce alanıyla yinele: { kod, durum, gerekce: \"<neden>\" }.",
            "\n🧭 To close it with a reason, repeat the call with the gerekce field: { kod, durum, gerekce: \"<why>\" }.")
          : "";
      return { metin: y("✖ Durum yazılmadı: ", "✖ The ⟦durum⟧ was not written: ") + verdict.message + next, isError: true };
    }
    closing = verdict.record;
  }
  const s = adimDurumYaz(file, kod, durum, guncelSnf().durumGecisleri, current.lang, closing);
  if (!s.yazildi) {
    return { metin: y(`✖ durum yazılamadı (fail-safe — dosyaya dokunulmadı): ${s.sebep}`,
      `✖ ⟦durum⟧ could not be written (fail-safe — the file was not touched): ${s.sebep}`), isError: true };
  }
  // Kullanılmayan gerekçe sessizce yutulmaz. / A reason that is not used is never dropped silently.
  const unused = gerekce === undefined || closes ? "" : durum === "tamamlandı"
    ? y("\nℹ️ gerekce yazılmadı: ⟦Adım⟧ zaten ⟦durum=tamamlandı⟧ durumundaydı.", "\nℹ️ gerekce was not written: the ⟦Adım⟧ was ⟦durum=tamamlandı⟧ already.")
    : y("\nℹ️ gerekce yazılmadı: yalnız ⟦durum=tamamlandı⟧ istenirken kullanılır.", "\nℹ️ gerekce was not written: it is used only when ⟦durum=tamamlandı⟧ is requested.");
  return {
    metin: `✍️ ${etiket} → ${kod} ${current.field("durum")}: ${current.value("durum", durum)} ` +
      (closing ? closingNote(closing) : y("(yalnız durum alanı — kilit+guard'lı tek-yazar, SENK-A05).", "(only the ⟦durum⟧ field — single writer with lock and guard, SENK-A05).")) + unused +
      y(`\n🧭 TAM hüküm için değişiklikten sonra: denetle-proje { dizin } koş.`,
        `\n🧭 For the FULL verdict after the change: run denetle-proje { dizin }.`),
    isError: false,
  };
}

// ── istek işleyici ──────────────────────────────────────────────────────────
function hata(id: number | string | null, code: number, mesaj: string): Cevap {
  return { jsonrpc: "2.0", id, error: { code, message: mesaj } };
}

// ── EKL-F6-A07 · dizin oturumdan türer (HTR-MCP-DIZINI-OTURUMDAN-TUREMIYOR) ──
//   Sunucu kullanıcı düzeyinde kayıtlı olduğu için her klasörde açılır ve istemci
//   onu oturumun çalışma dizininde başlatır. Ajan dizin vermezse araç bu dizinde
//   çalışır; verdiği dizin bu dizinin dışındaysa iş yine yapılır, fakat cevabın ilk
//   cümlesi bunu söyler, çünkü ajan Sarmal'ın kendi deposundan söz eden metinleri
//   okuyup başka bir ağaca bakıyor olabilir. Karşılaştırma sembolik bağları
//   çözülmüş gerçek yollarla yapılır (macOS'ta /var ile /private/var aynı yerdir).

/** Yolun sembolik bağları çözülmüş mutlak hâli; yol diskte yoksa yalnız mutlak hâli. */
function gercekYol(yol: string): string {
  const mutlak = resolve(yol);
  try { return realpathSync(mutlak); } catch { return mutlak; }
}

/**
 * Uzak kipte yol kilidi: verilen yolun gerçek hâli izinli köklerden birinin
 * içinde olmalıdır. Uzak işleyici yolu zaten depo köküne çevirir; bu kilit,
 * çeviriden kaçan ya da sembolik bağla dışarı uzanan bir yolu motorun kapısında
 * ikinci kez durdurur. Yerel kipte hiçbir şey yapmaz.
 */
function uzakYolKilidi(yol: string): void {
  if (!uzakKipMi()) return;
  const gercek = gercekYol(yol);
  const icinde = uzakKokleri().some((k) => {
    const goreli = relative(gercekYol(k), gercek);
    return goreli === "" || !(goreli === ".." || goreli.startsWith(".." + sep) || isAbsolute(goreli));
  });
  if (!icinde) throw new SpokenError("✖ Uzak kipte yol izinli depo kökünün dışında olamaz.");
}

/** İletisi okuyana hazır bir hata; `isle` onu olduğu gibi gösterir. / An error whose message is ready for the reader. */
class SpokenError extends Error {}

/** Taramadan önce klasör ölçülür: yanlış yazılmış yol en sık hatadır. / The folder is measured before it is scanned: a mistyped path is the most common mistake. */
function requireFolder(folder: string): void {
  const kind = yolTuru(folder);
  if (kind === "yok") throw new SpokenError(y(`✖ Dizin bulunamadı: '${folder}'. Yolu düzelt ya da oturumun dizini için dizin alanını hiç verme.`,
    `✖ Folder not found: '${folder}'. Correct the path, or leave out dizin to use the folder of the session.`));
  if (kind === "dosya") throw new SpokenError(y(`✖ '${folder}' bir dosyadır, dizin değildir. Dosyanın bulunduğu projenin kök dizinini ver.`,
    `✖ '${folder}' is a file, not a folder. Pass the root folder of the project that holds it.`));
}
/** Kendi yol iletisi olan araçlar. / Tools that have their own message about the path. */
const CHECKS_PATH_ITSELF: ReadonlySet<unknown> = new Set([MCP_ARAC_ADI.iskelet, MCP_ARAC_ADI.denetleProje, MCP_ARAC_ADI.denetle]);

/** Çağrının çalışacağı dizin ve cevabın başına eklenecek kök dışı notu (yoksa boş). */
function dizinSec(ham: unknown): { dizin: string; not: string } {
  // Uzak kipte oturum dizini yoktur: işleyici dizini depo anlık görüntüsüne çevirir
  // ve motor yalnız izinli kökün içindeki bir yolu kabul eder.
  if (uzakKipMi()) {
    if (typeof ham !== "string" || !ham.trim()) throw new SpokenError("✖ Uzak kipte dizin verilmeden araç çalışmaz.");
    uzakYolKilidi(ham);
    return { dizin: ham, not: "" };
  }
  const oturum = process.cwd();
  if (typeof ham !== "string" || !ham.trim()) return { dizin: oturum, not: "" };
  const verilen = gercekYol(ham);
  const kok = gercekYol(oturum);
  const goreli = relative(kok, verilen);
  const disarida = goreli === ".." || goreli.startsWith(".." + sep) || isAbsolute(goreli);
  return { dizin: ham, not: disarida ? MCP_KOK_DISI_NOTU[current.lang](verilen, kok) + "\n\n" : "" };
}

/** tools/call parametreleri: araç adı ve serbest argüman haritası. Alanlar tek tek daraltılır. */
type AracCagriParametreleri = { name?: string; arguments?: Record<string, unknown> };

/** Yapısal sonuç: anahtarlar aynıdır, tanı kimliği ve düzeyi okuyanın dilindedir. / The structured result: same keys, id and level for the reader. */
function structuredFindings(s: DenetimSonucu): object {
  if (current.lang === "tr") return { ...s, tanilar: s.tanilar.map(({ fileWords: _words, fileNames: _names, ...t }) => t) };
  return { ...s, tanilar: s.tanilar.map(({ dilMetinleri: _both, fileWords: _words, fileNames: _names, ...t }) => ({ ...t, kod: current.diagnostic(t.kod), duzey: wordFor(t.duzey, "value", current.lang, "düzey") })) };
}

/** Çağrının sözünü ettiği klasör: verilen dizin, dosyanın dizini ya da oturumun dizini; uzakta verilmemişse yoktur. / The folder a call speaks about. */
function subjectFolder(args: Record<string, unknown>): string | undefined {
  if (typeof args["dizin"] === "string" && args["dizin"].trim()) return args["dizin"];
  if (typeof args["yol"] === "string" && args["yol"].trim()) return dirname(args["yol"]);
  if (uzakKipMi()) return undefined;
  return typeof args["hedef"] === "string" && args["hedef"].trim() ? args["hedef"] : process.cwd();
}

function aracCagir(id: number | string | null, params: unknown): Cevap {
  const p = (params ?? {}) as AracCagriParametreleri;
  const ad = p.name;
  const arg0 = p.arguments ?? {};
  if (typeof arg0.dizin === "string" && arg0.dizin.trim() && !CHECKS_PATH_ITSELF.has(ad)) {
    if (uzakKipMi()) uzakYolKilidi(arg0.dizin);   // uzakta izinsiz bir yolun var olup olmadığı da söylenmez / remotely, a locked path does not even reveal whether it exists
    requireFolder(arg0.dizin);
  }

  if (ad === MCP_ARAC_ADI.sef) {
    const d = dizinSec(arg0.dizin);
    const adim = typeof arg0.adim === "string" ? arg0.adim : "";
    const s = sefAraci(d.dizin, adim);
    if (!s.isError) yurutucuTemasi(d.dizin, adim, "sef");   // HST-MTR-A04
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.ogret) {
    const s = ogretAraci(typeof arg0.konu === "string" ? arg0.konu : undefined);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.kavram) {
    const s = kavramAraci(
      typeof arg0.kelime === "string" ? arg0.kelime : undefined,
      typeof arg0.baglam === "string" ? arg0.baglam : undefined);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.basla) {
    const s = baslaAraci(typeof arg0.tur === "string" ? arg0.tur : undefined);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.karne) {
    const d = dizinSec(arg0.dizin);
    const s = karneAraci(d.dizin);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.dogus) {
    if (typeof arg0.hedef !== "string" || !arg0.hedef.trim()) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: y("✖ dogus için hedef dizin gerekli: { hedef: \"<dizin>\", tur: \"proje\" | \"calisma-alani\" | \"sirket\", ad?: \"<ad>\", proje?: \"<ilk-proje-adı>\", ofisler?: \"<a, b>\", logo?: \"<dosya.svg>\", zemin?: \"<a, b>\", ofisKlasoru?: \"<ad>\", numarali?: true }",
        "✖ dogus needs a target folder: { hedef: \"<folder>\", tur: \"project\" | \"workspace\" | \"company\", ad?: \"<name>\", proje?: \"<first-project-name>\", ofisler?: \"<a, b>\", logo?: \"<file.svg>\", zemin?: \"<a, b>\", ofisKlasoru?: \"<name>\", numarali?: true }") }], isError: true } };
    }
    // GOC-A10 (Founder 2026-08-23): tür verilmemişse araç YAZMAZ, soruyu sorar — ajan aynı çağrıyı tur alanıyla yineler.
    const turHam = typeof arg0.tur === "string" ? arg0.tur : undefined;
    const tur = dogusTuruCoz(turHam === undefined ? undefined : canonicalOf(turHam.trim().toLowerCase(), "callWord") ?? turHam);
    if (turHam === undefined) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: dogusSorusu(current.lang) + y("\n\n🧭 Hiçbir dosya yazılmadı. Yazım için aynı çağrıyı tur alanıyla yinele: { hedef: \"",
        "\n\n🧭 No file was written. To write, repeat the same call with the tur field: { hedef: \"") + arg0.hedef + y("\", tur: \"proje\" | \"calisma-alani\" | \"sirket\", ad?, proje?, ofisler?, logo?, zemin?, ofisKlasoru?, numarali? }", "\", tur: \"project\" | \"workspace\" | \"company\", ad?, proje?, ofisler?, logo?, zemin?, ofisKlasoru?, numarali? }") }], isError: false } };
    }
    if (!tur) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: y(`✖ tur yalnız "proje", "calisma-alani" ya da "sirket" olabilir; verilen: "${turHam}".\n`,
        `✖ tur can only be "project", "workspace" or "company"; given: "${turHam}".\n`) + dogusSorusu(current.lang) }], isError: true } };
    }
    try {
      // IKD-DIL-A09: ofis adları virgüllü metin ya da liste olarak gelir. / The office names come as a text with commas or as a list.
      const ofisler = typeof arg0.ofisler === "string" ? arg0.ofisler.split(",")
        : Array.isArray(arg0.ofisler) ? arg0.ofisler.filter((o: unknown): o is string => typeof o === "string") : undefined;
      const zemin = typeof arg0.zemin === "string" ? arg0.zemin.split(",")
        : Array.isArray(arg0.zemin) ? arg0.zemin.filter((o: unknown): o is string => typeof o === "string") : undefined;
      const s = dogusYaz(arg0.hedef, typeof arg0.ad === "string" ? arg0.ad : undefined, undefined, tur, typeof arg0.proje === "string" ? arg0.proje : undefined,
        birthLanguage(arg0.hedef, typeof arg0.lang === "string" ? arg0.lang : undefined),   // IKD-DIL-A06
        { ...(ofisler ? { ofisler } : {}), ...(typeof arg0.logo === "string" ? { logo: arg0.logo } : {}),
          // IKD-BIN-A07: zemin katı, ofisleri toplayan klasör ve numaralı ofis klasörleri. / The ground floor, the gathering folder and numbered folders.
          ...(zemin ? { zemin } : {}), ...(typeof arg0.ofisKlasoru === "string" && arg0.ofisKlasoru.trim() ? { ofisKlasoru: arg0.ofisKlasoru } : {}),
          ...(arg0.numarali === true || arg0.numarali === "true" ? { numarali: true } : {}) });
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: dogusRaporu(s, arg0.hedef, current.lang) }], isError: false } };
    } catch (e) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: y("✖ Doğuş paketi yazılamadı: ", "✖ The birth package could not be written: ") + (e as Error).message }], isError: true } };
    }
  }
  if (ad === MCP_ARAC_ADI.graf) {
    const d = dizinSec(arg0.dizin);
    const s = grafAraci(d.dizin, typeof arg0.kok === "string" ? arg0.kok : undefined);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.gezin) {
    const d = dizinSec(arg0.dizin);
    const s = gezinAraci(d.dizin, typeof arg0.kod === "string" ? arg0.kod : "");
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.kurallar) {
    const s = kurallarAraci(typeof arg0.kategori === "string" ? arg0.kategori : undefined);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.denetleProje) {
    const d = dizinSec(arg0.dizin);
    const s = denetleProjeAraci(d.dizin);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.iskelet) {
    const d = dizinSec(arg0.dizin);
    const s = iskeletAraci(d.dizin, arg0.uret === true);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.etki) {
    const d = dizinSec(arg0.dizin);
    const s = etkiAraci(d.dizin, typeof arg0.kod === "string" ? arg0.kod : "");
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.bul) {
    const d = dizinSec(arg0.dizin);
    const s = bulAraci(d.dizin, typeof arg0.metin === "string" ? arg0.metin : "");
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.bicimle) {
    const s = bicimleAraci(typeof arg0.kaynak === "string" ? arg0.kaynak : "");
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.prizma) {
    if (typeof arg0.kaynak !== "string") return hata(id, -32602, y("prizma: 'kaynak' argümanı gerekli.", "prizma: the 'kaynak' argument is required."));
    const s = prizmaAraci(arg0.kaynak, typeof arg0.yuz === "string" ? arg0.yuz : "");
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.durumGuncelle) {
    const d = dizinSec(arg0.dizin);
    const kod = typeof arg0.kod === "string" ? arg0.kod : "";
    const durum = typeof arg0.durum === "string" ? arg0.durum : "";
    // Metin olmayan bir gerekçe boş sayılır ve reddedilir. / A reason that is not a text counts as blank and is refused.
    const gerekce = arg0.gerekce === undefined || arg0.gerekce === null ? undefined : typeof arg0.gerekce === "string" ? arg0.gerekce : "";
    const s = durumGuncelleAraci(d.dizin, kod, durum, gerekce);
    if (!s.isError) yurutucuTemasi(d.dizin, kod, "durum-guncelle", canonicalStatus(durum));   // HST-MTR-A04
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: d.not + s.metin }], isError: s.isError } };
  }
  if (ad === MCP_ARAC_ADI.siniflama) {
    const s = siniflamaAraci(typeof arg0.tip === "string" ? arg0.tip : undefined);
    return {
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: s.metin }], structuredContent: s.yapisal ?? undefined, isError: s.isError },
    };
  }
  if (ad !== MCP_ARAC_ADI.denetle) return hata(id, -32602, y(`Bilinmeyen araç: ${ad}`, `Unknown tool: ${ad}`));

  const arg = p.arguments ?? {};
  // EKL-F6-A07: denetle dizinsiz çağrıda taban kanonla kalır (A11/E2); açıkça
  // verilen dizin oturumun dışındaysa cevabın ilk cümlesi bunu söyler.
  const dizinNotu = typeof arg.dizin === "string" && arg.dizin.trim() ? dizinSec(arg.dizin).not : "";
  let kaynak: string;
  if (typeof arg.kaynak === "string") {
    kaynak = arg.kaynak;
  } else if (typeof arg.yol === "string") {
    uzakYolKilidi(arg.yol);
    try {
      kaynak = readFileSync(arg.yol, "utf8");
    } catch (e) {
      // Araç çalıştı ama girdi okunamadı → isError'lı içerik (protokol hatası değil).
      // ADM-STD-MCP-DIKSIYON (OGR-2.1 · YAS-3.4 ③): ham hata yerine doğru yolu öğret —
      // en sık yanlış kullanım, denetle'ye DİZİN verilmesidir (EISDIR).
      const kodu = (e as NodeJS.ErrnoException).code;
      const metin = kodu === "EISDIR"
        ? y(`✖ '${arg.yol}' bir DİZİN — denetle TEK dosya denetler. Dizin/proje denetimi için denetle-proje aracını kullan (dizin: "${arg.yol}").`,
          `✖ '${arg.yol}' is a FOLDER — denetle checks ONE file. For a folder or project check use the denetle-proje tool (dizin: "${arg.yol}").`)
        : y(`✖ Dosya okunamadı: ${(e as Error).message} — tek dosya için denetle (yol: dosya.sar), dizin için denetle-proje.`,
          `✖ The file could not be read: ${(e as Error).message} — use denetle for one file (yol: file.sar) and denetle-proje for a folder.`);
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: metin }], isError: true },
      };
    }
  } else {
    return hata(id, -32602, y("denetle: 'kaynak' ya da 'yol' argümanı gerekli.", "denetle: the 'kaynak' or 'yol' argument is required."));
  }

  // A11/E2: örtü çağrı-anında çözülür — yol'dan (dosyanın dizini) ya da dizin
  // argümanından find-up; ikisi de yoksa taban kanon (dış/kör ajan = taban davranışı).
  const ortuKoku = typeof arg.yol === "string" ? dirname(arg.yol)
    : typeof arg.dizin === "string" ? arg.dizin : undefined;
  const etkinSnf = ortuKoku ? siniflamaOrtuMerge(guncelSnf(), siniflamaOrtuYukle(ortuKoku)) : guncelSnf();
  const projedeMi = anadizinVarMi(ortuKoku);   // IDA dersi: projede tek-dosya temizi yanlış-yeşildir
  speakAbout(kaynak);
  const sonuc = denetleAraci(kaynak, etkinSnf, projedeMi ? "var" : "yok", ortuKoku);
  // ağaç-yüzü turu: agac=true → yanıta ağaç yüzü de eklenir (CLI --agac ile AYNI
  // çekirdek agacYüz — dört yüzey tek üreticiyi çağırır, kopya render yasak).
  let agacMetni: string | undefined;
  if (arg.agac === true) {
    try { agacMetni = agacYüz(kaynak, { kokAd: undefined, ...{ lang: current.names } }); }   // dosyanın dili / the language of the file
    catch { agacMetni = undefined; }   // ağaç çizilemiyorsa denetim sonucu yine döner
  }
  return {
    jsonrpc: "2.0",
    id,
    result: {
      content: [
        { type: "text", text: dizinNotu + taniMetni(sonuc, projedeMi) },
        ...(agacMetni ? [{ type: "text", text: y("🌳 Yapı ağacı:\n```\n", "🌳 Structure tree:\n```\n") + agacMetni.trimEnd() + "\n```" }] : []),
      ],
      structuredContent: { ...structuredFindings(sonuc), ...(agacMetni ? { agac: agacMetni } : {}) },
      isError: false, // drift = aracın SONUCU, aracın hatası değil
    },
  };
}

/**
 * Bir JSON-RPC isteğini işler. Bildirim (id yok) → null (cevap yazılmaz). `requested` taşımanın bildiği dildir (uzakta
 * Accept-Language); çağrının kendi `lang` girdisi önce gelir.
 * Handles one JSON-RPC request. `requested` is the language the transport knows; the `lang` input of the call wins.
 */
export function isle(istek: Istek, requested?: string): Cevap | null {
  if (istek === null || typeof istek !== "object" || Array.isArray(istek)) return hata(null, -32600, y("Geçersiz istek: tek bir JSON-RPC nesnesi beklenir.", "Invalid request: one JSON-RPC object is expected."));
  try {
    return answer(istek, requested);
  } catch (e) {
    // Tek bir çağrının hatası sunucuyu bitirmez; ajan ne olduğunu ve öteki araçların çalıştığını öğrenir.
    // A failed call does not end the server; the agent reads what happened, and the other tools keep working.
    const id = istek.id ?? null;
    const cause = e instanceof SozDizimHatasi ? `${e.satir}:${e.sutun} ${taniYuzu(sozDizimTanisi(e)).mesaj}` : (e as Error)?.message ?? String(e);
    const reason = e instanceof SpokenError ? e.message
      : y(`✖ Araç bu çağrıyı bitiremedi (${cause}). Sunucu çalışıyor; girdiyi düzeltip yeniden çağır.`,
        `✖ The tool could not finish this call (${cause}). The server is still running; correct the input and call it again.`);
    return istek.method === "tools/call"
      ? { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: reason }], isError: true } }
      : hata(id, -32603, reason);
  }
}

function answer(istek: Istek, requested?: string): Cevap | null {
  const { id, method, params } = istek;

  // Bildirimler (notifications/initialized vb.) id taşımaz → yanıtsız yut.
  if (id === undefined || id === null) return null;

  const call = method === "tools/call" ? (params ?? {}) as AracCagriParametreleri : {}, args = call.arguments ?? {};
  const folder = subjectFolder(args), teaches = TEACHING_TOOLS.has(call.name);
  current = FILE_LANGUAGE_TOOLS.has(call.name) ? voiceForFiles(folder, typeof args["lang"] === "string" ? args["lang"] : undefined, requested, teaches)
    : voiceFor(folder, args["lang"] ?? requested, teaches);

  switch (method) {
    case "initialize":
      // HST-MTR-A04: yürütücü izinin `yurutucu` alanı istemcinin kendini tanıttığı addır.
      yurutucu = yurutucuAdi((params as { clientInfo?: { name?: unknown } } | undefined)?.clientInfo?.name);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: typeof (params as { protocolVersion?: unknown } | undefined)?.protocolVersion === "string" ? (params as { protocolVersion: string }).protocolVersion : PROTOKOL,
          capabilities: { tools: {} },
          serverInfo: SUNUCU,
          // Sunucu talimatı: istemci bunu ajanın sistem bağlamına ekler. Ürünün
          // kendi "önce beni kullan" cümlesidir; kullanıcı ayarına muhtaç değildir.
          instructions: y(MCP_SUNUCU_TALIMATI.tr, MCP_SUNUCU_TALIMATI.en),
        },
      };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: toolSchemas() } };
    case "tools/call":
      return aracCagir(id, params);
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    default:
      return hata(id, -32601, y(`Bilinmeyen metod: ${method}`, `Unknown method: ${method}`));
  }
}

// ── stdio döngüsü (newline-delimited JSON-RPC) ──────────────────────────────
//   Uzak kipte (Workers) stdin yoktur; istekler HTTP gövdesiyle gelir ve worker
//   `isle` işlevini doğrudan çağırır. Döngü yalnız yerel kipte kurulur.
if (!uzakKipMi()) {
  const rl = createInterface({ input: process.stdin });
  rl.on("line", (satir) => {
    const s = satir.trim();
    if (!s) return;
    let istek: Istek;
    try {
      istek = JSON.parse(s);
    } catch {
      // Ayrıştırılamayan satır: id bilinmediği için sessiz geç (JSON-RPC gereği).
      return;
    }
    const cevap = isle(istek);
    if (cevap) process.stdout.write(JSON.stringify(cevap) + "\n");
  });

  current = voiceFor(process.cwd(), undefined);
  process.stderr.write(y(
    `sarmal MCP hazır (stdio · ${SUNUCU.version} · dil: ${current.lang}) — ` +
    `araçlar: ${Object.values(MCP_ARAC_ADI).join(" · ")} · SNF: ${SNF_YOL}\n`,
    `sarmal MCP ready (stdio · ${SUNUCU.version} · language: ${current.lang}) — ` +
    `tools: ${Object.values(MCP_ARAC_ADI).join(" · ")} · SNF: ${SNF_YOL}\n`,
  ));
}
