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
//     durum-guncelle { dizin, kod, durum } → İLK YAZAN ARAÇ (dar sınır: yalnız Adım.durum,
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
import { siniflamaYukle, siniflamaOrtuMerge, siniflamaOrtuYukle, type Siniflama } from "./siniflama.ts";
import { ogretKarti, dogusAnlatisi } from "./ogret.ts";   // davranış-katmanı turu: öğretim kapısı — CLI ile aynı kaynak (YUZ-1.2)
import { beceriKartiBul } from "./beceri-karti.ts";   // BKM-DNT-A16: konu kartı araması tek gövdeden okunur
import { programHaritasi, baglamMontajla, promptUret, tokenSay, kavramVerisiYukle, referansDosyalariniDogrula } from "./sef.ts";
import { karneRaporu } from "./karne.ts";   // EMJ-A05: karne raporu yüzü
import { cevir, dilHanesi, etkinCiktiDili, sozlukDuzYazisi } from "./cevir.ts";
import { MCP_ARAC_ADI, MCP_KOK_DISI_NOTU, MCP_SUNUCU_TALIMATI, mcpAracSemalari } from "./mcp-metinleri.ts";
import { tazeKaynak } from "./taze-kaynak.ts";   // BKM-MCP-A02: çağrı anında mühür karşılaştırması
import { agacYüz } from "./agac.ts";   // ağaç-yüzü turu: MCP yüzü aynı ağaç üreticisini çağırır (YUZ-1.1)
import { dagKur, dugumYokMetni } from "./dag.ts";
import { grafCikar, grafOzetYuzu } from "./graf.ts";   // BKM-MCP-A03: özet kipi aynı çekirdekten türer  // VIT-GRAF-A02: MCP yüzü aynı kanonik serileştiriciyi çağırır (YUZ-1.2)
import { sablonMetni, sablonTurleri, mimariDiyalog } from "./sablon.ts";  // şablon kütüphanesi tek kaynak (YUZ-1.2)
import { iskeletPlani, iskeletYaz } from "./iskeletci.ts";  // GBR-A04/#7: iskelet aracı CLI --iskelet ile TEK çekirdek (YUZ-1.2)
import { dizindenIndeks, gezinRaporu, dosyaOkuGuvenli, GERIBILDIRIM_KANALLARI, projeKapsamlari, sahipProjeKapsami } from "./kimlik.ts"; // EKL-F11-A05: gezin aracı = eklentinin F12/⇧F12'siyle aynı çekirdek (YUZ-1.2)
import { etkiMetni } from "./etki.ts";        // BKM-MCP-A01: etki aracı = CLI etki yüzüyle aynı çekirdek (YUZ-1.2)
import { bicimle } from "./bicimle.ts";       // BKM-MCP-A01: biçim motoru çekirdekte — eklenti de buradan içe alır
import { yansıt, type Yüz } from "./prizma.ts";
import { prizmaMd } from "./prizma-md.ts";    // prizma md yüzü — okunur dönüşüm (KYN-KYN-A05 · YUZ-1)
import { adimDurumYaz } from "./koniYaz.ts";  // durum-guncelle: TEK yazım mekanizması (SENK-A05 kilit + guard)
import { adimEtiketiBul } from "./dongu.ts";  // Adım → dosya etiketi (YUZ-1.2: çözüm tek yerde)
import { dogusYaz, dogusRaporu, dogusTuruCoz, dogusSorusu } from "./dogus.ts";  // dogus: doğuş paketi yazıcısı (DPK-A02 · GOC-A10 tür sorusu)
import { sozDizimTanisi, taniDilineCevir } from "./tani-metinleri.ts";
import {
  YURUTUCU_ROLU, yurutucuAdi, yurutucuIziAcik, yurutucuIziDosyaAdi, yurutucuIziYaz,
} from "./kopru/iz.ts";   // HST-MTR-A04: yürütücü teması koşum izine düşer (açılabilir · yalnız çağrının kendisi)
import { uzakKipMi, uzakKokleri } from "./uzak/kip.ts";   // uzak kip: Workers yüzünde stdio döngüsü kurulmaz
import type { Dugum } from "./sozdizim.ts";
import type { Tani } from "./tani.ts";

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

// tools/list okuma yüzü tek katalogdan ve tek dil kapısından kurulur.
// Şema tipleri/enumlar/required alanları kanonik kaynaklarından aynı biçimde akar.
const MCP_DILI = etkinCiktiDili();
/**
 * MGZ-A11 · İngilizce yüzün tek ilkesi (Founder hükmü 2026-10-10 · 2026-10-16):
 * araç çıktısının düzyazısı seçilen dilde konuşur ve dosyadaki gerçek Türkçe
 * adları (tip, kenar, alan, enum değeri, araç adı) aynen anar. Türkçe hane
 * kanonik yüzdür ve bu yardımcıdan geçtiği için baytı değişmez.
 */
const y = (tr: string, en: string): string => dilHanesi({ tr, en }, MCP_DILI);
/** Tanının okuma yüzü — Türkçe kipte tanıya dokunulmaz, İngilizce kipte çekirdeğin İngilizce hanesi seçilir. */
const taniYuzu = (t: Tani): Tani => (MCP_DILI === "tr" ? t : taniDilineCevir(t, MCP_DILI));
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

const MCP_ARAC_SEMALARI = mcpAracSemalari(MCP_DILI, {
  kuralBolumleri: Object.keys(KURAL_DOSYALARI),
  sablonTurleri: sablonTurleri(),
  adimDurumlari: guncelSnf().semalar?.["Adım"]?.enum?.durum ?? [],
}).map((a) => YURUTUCU_IZI && a.name === MCP_ARAC_ADI.sef
  ? { ...a, annotations: { ...a.annotations, readOnlyHint: false, destructiveHint: false } }
  : a);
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

export function denetleAraci(kaynak: string, etkinSnf: Siniflama = guncelSnf(), dogusBaglami: "var" | "yok" = "var"): DenetimSonucu {
  let tanilar: Tani[];
  try {
    const program = ayristir(belirtecle(kaynak));
    // Ham kaynak DA geçilir: şekil nöbetleri (belge bloğu · çok satırlı değer)
    // kaynak ile türetilen yüzü karşılaştırır, ayrıştırılmış ağaçtan ölçülemez.
    // Geçilmezse bu iki hüküm YALNIZ bu yüzeyde susar ve yüzler arasında tanı
    // farkı doğar — bu hâl `tanı-yüzü-uyumsuz` hükmünün yasakladığı durumdur.
    // MGZ-A11: İngilizce kipte çekirdeğin İngilizce tanı metinleri kullanılır (eklentiyle aynı hane).
    tanilar = dogrula(program, etkinSnf, undefined, kaynak, MCP_DILI === "tr" ? undefined : { dil: MCP_DILI });
    // doğuş-rehberi turu: proje bağlamı YOKSA (anadizinsiz kaynak/dizin) doğuş-eksik
    // bekçisi de koşar — plan boş tarlaya yazılıyorsa tek-dosya yüzü artık susmaz.
    if (dogusBaglami === "yok") tanilar.push(...dogusEksikTanilari(program).map(taniYuzu));
  } catch (e) {
    if (e instanceof SozDizimHatasi) {
      // Söz dizim hatası da bir tanıdır — ajan aynı kanaldan görsün.
      tanilar = [taniDilineCevir(sozDizimTanisi(e), MCP_DILI)];
    } else throw e;
  }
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
const PROJE_UYARISI = y(
  "⚠️ TEK-DOSYA sınırı (A7): bu sonuç PROJE-yeşili DEĞİL — ana-yok · kayıp-yapı · " +
  "kırık-referans · DAG/döngü · disk-mutabakat BURADA KOŞMAZ. 'Bitti/temiz' demeden " +
  "ÖNCE MUTLAKA `denetle-proje { dizin }` koş; TAM hüküm yalnız oradan alınır.",
  "⚠️ SINGLE-FILE boundary (A7): this result is NOT a project-wide green — `ana-yok` · `kayıp-yapı` · " +
  "`kırık-referans` · DAG/cycle · disk agreement DO NOT RUN HERE. Before you say done or clean, " +
  "ALWAYS run `denetle-proje { dizin }`; the FULL verdict comes only from there.");

/** Tanıları ajanın okuyabileceği Türkçe metne çevirir (CLI raporla ile aynı ruh).
 *  projedeMi: kaynak bir PROJE'nin parçası mı (anadizin up-tree var mı) — öyleyse
 *  temiz sonuç bile proje-denetimine yükseltme uyarısı taşır (yanlış-yeşil ölür). */
export function taniMetni(s: DenetimSonucu, projedeMi = false): string {
  if (s.tanilar.length === 0) {
    return projedeMi
      ? y(`✅ Tek-dosya temiz — .sar Sınıflama'ya (SNF-0) uygun.\n${PROJE_UYARISI}`,
        `✅ Single file clean — the .sar source conforms to the SNF-0 type canon.\n${PROJE_UYARISI}`)
      : y("✅ Drift yok — .sar Sınıflama'ya (SNF-0) uygun.", "✅ No drift — the .sar source conforms to the SNF-0 type canon.");
  }
  const im = (d: string): string => (d === "hata" ? "✖" : d === "uyarı" ? "⚠" : "ℹ");
  const satirlar = s.tanilar.map((t) => {
    const konum = t.satir > 0 ? ` ${t.satir}:${t.sutun}` : "";
    const oneri = t.oneri ? `\n   ↳ ${t.oneri}` : "";
    return `${im(t.duzey)}${konum} [${t.kod}] ${t.mesaj}${oneri}`;
  });
  // YUZ-3.2 çapraz-yönlendirme: ajanın ⌘+tık'ı, az önce okuduğu çıktının içindeki
  // davettir — tanıda geçen bir KOD'a bakmanın kısa yolu burada söylenir.
  const govde = y(`── DENETİM (${s.ozet.hata} hata · ${s.ozet.uyari} uyarı) ──`,
    `── CHECK (${s.ozet.hata} errors · ${s.ozet.uyari} warnings) ──`) + `\n${satirlar.join("\n")}` +
    y(`\n🧭 Tanıda geçen bir KOD'un tanımına/atıflarına gitmek için: gezin { kod, dizin } (F12'nin ajan hâli).`,
      `\n🧭 To open the definition and references of a \`kod\` named in a diagnostic: gezin { kod, dizin } (the agent counterpart of F12).`);
  // Projede kısmi (tek-dosya) tanı listesi de tam-hüküm SANILMASIN.
  return projedeMi ? `${govde}\n${PROJE_UYARISI}` : govde;
}

// ── araç: kurallar (yasa/kanon külliyatı) ───────────────────────────────────
function kurallarAraci(kategori?: string): { metin: string; isError: boolean } {
  // Kategorisiz çağrı: bölüm listesi + kural↔kapı haritası (eski dizin.md
  // gövdesi arşive indi; kanonda bölümler kategoridir, özet sentezlenir).
  const anahtar = kategori ?? "";
  const dosya = anahtar ? KURAL_DOSYALARI[anahtar] : undefined;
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
    const govde = dosya ? readFileSync(YASA_KOK + dosya, "utf8") : "";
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
                if (kodlar.length) baglar.push(`  ${kod} → ${kodlar.join(" · ")}`);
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
        `Bound: ${baglar.length}/${toplam} Kural nodes (the \`tanı:\` edge — claims are verified in the registry; an unbound rule is an intention left on paper)\n`) +
        baglar.join("\n");
    }
    return { metin: baslik + govde + ek, isError: false };
  } catch (e) {
    return { metin: y(`✖ Kural dosyası okunamadı: ${(e as Error).message}`, `✖ The rule file could not be read: ${(e as Error).message}`), isError: true };
  }
}

// ── araç: siniflama (SNF-0 kanonu) ──────────────────────────────────────────
function siniflamaAraci(tip?: string): { metin: string; yapisal: unknown; isError: boolean } {
  // BKM-MCP-A02: ham kayıt çağrı başında BİR kez tazelenir ve o anlık görüntü
  // gövde boyunca paylaşılır; tek cevabın içinde iki farklı şema sürümü olamaz.
  const snfHam = guncelSnfHam();
  const tipler: Array<{ ad: string; aile: string; ne: string; caprazRoller?: string[] }> = snfHam.widgetTipleri ?? [];
  if (tip) {
    const t = tipler.find((x) => x.ad === tip);
    if (!t) {
      // en yakın adı öner (basit içerme — ajan yazım hatasını hızlı düzeltsin)
      const yakin = tipler.filter((x) => x.ad.toLocaleLowerCase("tr").includes(tip.toLocaleLowerCase("tr"))).map((x) => x.ad);
      return {
        metin: y(`✖ Bilinmeyen tip: "${tip}".${yakin.length ? ` Şunu mu demek istedin: ${yakin.join(" · ")}?` : ""}`,
          `✖ Unknown tip: "${tip}".${yakin.length ? ` Did you mean: ${yakin.join(" · ")}?` : ""}`),
        yapisal: null,
        isError: true,
      };
    }
    // doğuş-rehberi turu: şema NORMALİZE kanondan gider — enum'da `*` görünmez (ajan `durum: *beklemede`
    // kopyalamasın), varsayılan ayrı `varsayilan` alanı olarak zaten şemada görünür.
    const sema = guncelSnf().semalar?.[t.ad] ?? snfHam.semalar?.[t.ad] ?? null;
    const icerebilir = snfHam.izinliSarma?.[t.ad] ?? null;
    const konabilir = Object.entries(snfHam.izinliSarma ?? {})
      .filter(([, cocuklar]) => (cocuklar as string[]).includes(t.ad))
      .map(([e]) => e);
    const yuzey = (snfHam.yuzeyKurali?.duzen ?? []).includes(t.ad)
      ? y("düzen (yüzey ağacında çocuk sarar)", "`düzen` (wraps children in the surface tree)")
      : (snfHam.yuzeyKurali?.yaprak ?? []).includes(t.ad)
        ? y("yaprak (çocuk sarmaz)", "`yaprak` (wraps no children)")
        : null;
    // TIP-1.16 çapraz rol indeksi: tip ana ailesini korur, çapraz rol sorgusunda da
    // bulunur (örn. Sözleşme → yuzey+arkayuz). Kaynak: kayit.json widgetTipleri[].caprazRoller.
    const detay = { tip: t.ad, aile: t.aile, caprazRoller: t.caprazRoller ?? null, ne: t.ne, sema, icerebilir, konabilir, yuzeyKurali: yuzey, ortakEnum: snfHam.ortakEnum ?? null };
    const satirlar = [
      y(`── 🗂️ ${t.ad} (aile: ${t.aile}) ──`, `── 🗂️ ${t.ad} (family: ${t.aile}) ──`),
      // Tipin `ne` metni kanondadır; İngilizce kipte sözlüğün düzyazı hanesi okunur ve ad jetonları dosyadaki adla çözülür.
      `ne: ${sozlukDuzYazisi("widgetNe", t.ad, t.ne, MCP_DILI, "kaynak")}`,
      t.caprazRoller?.length ? y(`çapraz roller (TIP-1.16): ${t.caprazRoller.join(" · ")} — tip ana ailesinde kalır, bu rol sorgularında da bulunur`,
        `cross roles (TIP-1.16): ${t.caprazRoller.join(" · ")} — the type stays in its main family and is also found by these role queries`) : "",
      sema ? y(`şema: ${JSON.stringify(sema, null, 2)}`, `schema: ${JSON.stringify(sema, null, 2)}`) : y("şema: (yok — serbest alanlar)", "schema: (none — free fields)"),
      icerebilir ? y(`içerebilir: ${(icerebilir as string[]).join(" · ")}`, `can contain: ${(icerebilir as string[]).join(" · ")}`)
        : y("içerebilir: (izinliSarma'da konteyner değil)", "can contain: (not a container in izinliSarma)"),
      // hatırlatıcı-rayı turu (DOC-3): konabilir boşken aile-farkında dürüst mesaj — 'hiçbir yere
      // konamaz' yanılgısını bitir. oz-ailesi (DurumKaydı/Hatırlatıcı) DOSYA-KÖKÜ serbest
      // yerleşir (üst-seviye widget); temel-aile (Proje/Uygulama/ÇalışmaAlanı) proje köküdür.
      konabilir.length ? y(`şuraya konabilir: ${konabilir.join(" · ")}`, `can be placed in: ${konabilir.join(" · ")}`)
        : t.aile === "oz" ? y("şuraya konabilir: 🗂️ dosya kökünde SERBEST yerleşir (oz ailesi üst-seviye widget — DurumKaydı/Hatırlatıcı gibi; ebeveyn gerekmez)",
          "can be placed in: 🗂️ sits FREELY at the file root (a top-level widget of the oz family — like DurumKaydı/Hatırlatıcı; no parent needed)")
        : t.aile === "temel" ? y("şuraya konabilir: 🌱 proje/dosya KÖKÜ (kendisi kök widget — Proje/Uygulama/ÇalışmaAlanı)",
          "can be placed in: 🌱 the project or file ROOT (it is itself a root widget — Proje/Uygulama/ÇalışmaAlanı)")
        : y("şuraya konabilir: (izinliSarma değeri değil — üst-seviye/yüzey kuralına bakın)",
          "can be placed in: (no izinliSarma value — see the top-level and surface rules)"),
      yuzey ? y(`yüzey kuralı: ${yuzey}`, `surface rule: ${yuzey}`) : "",
    ].filter(Boolean);
    return { metin: satirlar.join("\n"), yapisal: detay, isError: false };
  }
  // genel bakış
  const aileGrup: Record<string, string[]> = {};
  for (const t of tipler) (aileGrup[t.aile] ??= []).push(t.ad);
  const kenarlar = (snfHam.kenarTipleri ?? []).map((e: { ad: string; ne?: string }) =>
    `${e.ad}: ${sozlukDuzYazisi("kenarNe", e.ad, e.ne ?? "", MCP_DILI, "kaynak")}`);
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
    y(`YÜZEY KURALI: düzen=${(snfHam.yuzeyKurali?.duzen ?? []).join(",")} · yaprak=${(snfHam.yuzeyKurali?.yaprak ?? []).join(",")}`,
      `SURFACE RULE: \`düzen\`=${(snfHam.yuzeyKurali?.duzen ?? []).join(",")} · \`yaprak\`=${(snfHam.yuzeyKurali?.yaprak ?? []).join(",")}`),
    "",
    y(`Detay için: siniflama { tip: "Adım" } — şema/sarma ilişkileri döner.`,
      `For detail: siniflama { tip: "Adım" } returns the schema and containment relations.`),
  ];
  const yapisal = { aileler: aileGrup, kenarTipleri: snfHam.kenarTipleri, yuzeyKurali: snfHam.yuzeyKurali, izinliSarma: snfHam.izinliSarma };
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
  "📋 ④ Plan — Faz(ZAMAN 🌀) → Blok(İŞ 🪵) → Katman(TEKNOLOJİ 🌿, Takım bağlı) → Adım(AKIŞ 🍃) (dört eksen · TAM-ZİNCİR zorunlu: her Blok bir zaman halkasına, her Adım bir Katman'a bağlanır; ters sarma yasaktır). Katman zeminini önce `takım:` ile onu yürüten Takıma, Takım yoksa `kullanır:` ile tek bir Teknolojiye bağlar; işin türü (karar, süreç, inceleme) zeminde değil AltKatmanın `departman:` alanında yazılır. `teknolojiBağımsız` kaçışı yalnız doğuş anında, projede henüz hiçbir Teknoloji ve Takım yokken Kuruluş Katmanında meşrudur ve geçicidir: zemin ilan edilince kuruluş Adımı kapanmadan silinir, aksi hâlde `yersiz-teknoloji-kaçışı` uyarısı doğar. Zaman bağı nazik rejimdedir: tarih GÜÇLÜ TAVSİYEDİR — hedefTarih verirsen (\"YYYY-AA-GG\" ya da ay hassasiyetiyle \"YYYY-AA\") vade nöbeti rötarı takip eder; vermezsen Faz yine açılır, motor yalnız hatırlatır (iş akışı kesilmez; erteleme meşru). Faz dosyası düzeni (MIM-1.2): her Faz is/plan/faz/ altında sıra önekli kendi dosyasında (1_dogus.sar, 2_surum.sar, …) yaşar, Faz ilanı dosyanın tepesinde durur ve Blok Faza YALNIZ Faz gövdesine sarılarak bağlanır; `mevsim:` alanı ve Faz'ın `çağır` listesi Blok bağı olarak emeklidir; Fazsız Blok için kaçış yoktur, önceliklendirme bekleyen iş de bir Faza bağlanır; aynı Projenin Fazları tarih ve dosya önekinin doğal sayı sırasıyla tek zincirdir, önceki Faz kapanmadan sonraki Fazda iş başlamaz. Blok kimliği TEKİL ve Blok yaşadığı Fazın gövdesindedir; Adım mekanizmalara `bağımlı:` verir. İhtiyaçları Gereksinim olarak İLAN et ve Adımlar ona bağlansın; böylece hangi Adımın hangi ihtiyacı karşıladığı İZLENEBİLİR kalır",
  "🎯 ⑤ Her Adım KONİ taşır — görev·kabul·üretir·bağımlı·referans·sınır (bekçi: konisiz-adım)",
  "🌉 ⑥ KAVUŞUM · SÖZLEŞME ÖNCE (contract-first) — farklı Takım'a bağlı Adımlar ORTAK Sözleşme köprüsüyle kavuşur, köprüsüz paralel koşulamaz (bekçi: kavuşumsuz-paralellik — F2); Adım üretir Ekran · Ekran çağırır Uç · Uç bağlanır Sözleşme (bekçi: öksüz-düğme·kavuşumsuz-ekran)",
  "🍎 ⑦ ÜRETİM-YERİ — üretilebilir artefakt (Ekran·Uç·Tablo·Servis·Kimlik) `dosya:` ile KODUNUN düşeceği yeri beyan eder; yoksa ağaçtan türetilir — üreten taraf klasör uydurmaz",
];
// MGZ-A11: omurganın İngilizce hanesi aynı yedi halkayı aynı sırayla taşır ve
// dosyadaki adları (tip, alan, tanı kimliği) aynen anar.
const DOGUS_OMURGASI_EN = [
  "🌱 ① <varlık>_anadizin.sar (the ROOT; formerly ana.sar) — the Proje or ÇalışmaAlanı, the Teknoloji in use and the Takım are declared THERE; a surface whose technology is undeclared is NOT BORN",
  "⚖️ ② Yasa/Anayasa — the upper ruling layer that bounds the plan; the plan is written beneath it",
  "🔩 ③ Mekanizma — cross-cutting infrastructure (oversight · RBAC · telemetry · audit trail) is declared ONCE; plan Adım nodes REFERENCE it and never copy it inside. It is the younger sibling of Yasa and the elder sibling of the plan — SCATTERING IT IS FORBIDDEN. Order between modules is the bağımlı DAG; activation is by Faz label",
  "📋 ④ Plan — Faz(TIME 🌀) → Blok(WORK 🪵) → Katman(TECHNOLOGY 🌿, bound to a Takım) → Adım(FLOW 🍃) (four axes · the FULL CHAIN is mandatory: every Blok binds to a time ring and every Adım to a Katman; reverse wrapping is forbidden). A Katman binds its ground first with `takım:` to the Takım that runs it, or, when there is no Takım, with `kullanır:` to a single Teknoloji; the kind of work (decision, process, review) is written not in the ground but in the AltKatman's `departman:` field. The `teknolojiBağımsız` escape is legitimate only at the moment of birth, in the founding Katman while the project has no Teknoloji and no Takım yet, and it is temporary: once the ground is declared it is deleted before the founding Adım closes, otherwise the `yersiz-teknoloji-kaçışı` warning appears. The time binding is in gentle mode: a date is STRONGLY RECOMMENDED — if you give `hedefTarih` (\"YYYY-AA-GG\" or, at month precision, \"YYYY-AA\") the deadline guard tracks delay; if you do not, the Faz still opens and the engine only reminds you (the flow is not cut; deferral is legitimate). Faz file layout (MIM-1.2): every Faz lives in its own prefix-numbered file under is/plan/faz/ (1_dogus.sar, 2_surum.sar, …), the Faz declaration stands at the top of the file and a Blok binds to a Faz ONLY by being wrapped in the Faz body; the `mevsim:` field and the Faz `çağır` list are retired as Blok bindings; there is no escape for a Blok without a Faz, and work awaiting prioritisation is bound to a Faz as well; the Faz nodes of one Proje form a single chain in the natural number order of their dates and file prefixes, and no work starts in a later Faz before the earlier one closes. The `kod` of a Blok is UNIQUE and the Blok lives in the body of its Faz; an Adım gives `bağımlı:` to mechanisms. DECLARE needs as Gereksinim nodes and bind the Adım nodes to them, so that which Adım satisfies which need stays TRACEABLE",
  "🎯 ⑤ Every Adım carries a CONE — görev·kabul·üretir·bağımlı·referans·sınır (guard: konisiz-adım)",
  "🌉 ⑥ MEETING POINT · CONTRACT FIRST — Adım nodes bound to different Takım nodes meet through a SHARED Sözleşme bridge and cannot run in parallel without one (guard: kavuşumsuz-paralellik — F2); an Adım `üretir` an Ekran · an Ekran `çağırır` an Uç · an Uç `bağlanır` a Sözleşme (guards: öksüz-düğme · kavuşumsuz-ekran)",
  "🍎 ⑦ PRODUCTION PLACE — a producible artefact (Ekran·Uç·Tablo·Servis·Kimlik) declares with `dosya:` where its CODE will land; otherwise the place is derived from the tree — the producer does not invent folders",
];
const DOGUS_OMURGASI = MCP_DILI === "tr" ? DOGUS_OMURGASI_TR : DOGUS_OMURGASI_EN;

// Şablonlar artık sablon/*.sar dosyalarında yaşar (tek kaynak) → sablon.ts okur.
// başla üreteci hem bu MCP aracından hem CLI'dan aynı kütüphaneyi çağırır (YUZ-1.2).

/** sef aracı: bir Adım'ın koni+beceri-dolu ŞEF prompt'unu üretir (dizin = .sar ağacı kökü). */
function sefAraci(dizin: string, adimKod: string): { metin: string; isError: boolean } {
  // ADM-STD-MCP-DIKSIYON (OGR-2.1 · YAS-3.4 ③): boş argüman ham hataya düşmesin —
  // aracın doğru kullanımı hata iletisinin kendisinden öğrenilir.
  if (!adimKod.trim()) {
    return { metin: y("✖ sef bir Adım kodu ister — kullanım: sef(dizin: \"<kök>\", adim: \"ADM-X\"). Açık Adımları görmek için denetle-proje (motor-susmaz listesi) ya da gezin(<ADIM-KOD>) kullan.",
      "✖ sef needs an Adım KOD — usage: sef(dizin: \"<root>\", adim: \"ADM-X\"). To see open Adım nodes use denetle-proje (the engine-does-not-fall-silent list) or gezin(<ADIM-KOD>)."), isError: true };
  }
  const programlar = programHaritasi(dizin);
  const paket = baglamMontajla(programlar, adimKod, undefined, undefined, kavramVerisiYukle());
  if (!paket) {
    return { metin: y(`✖ '${adimKod}' kodlu Adım bulunamadı (${programlar.size} .sar tarandı — dizin: ${dizin}). Kodu doğrula: gezin(${adimKod}) düğümü iki yönde gösterir; yanlış dizin verdiysen kökü düzelt.`,
      `✖ No Adım with KOD '${adimKod}' was found (${programlar.size} .sar files scanned — dizin: ${dizin}). Check the KOD: gezin(${adimKod}) shows the node in both directions; if you passed the wrong dizin, correct the root.`), isError: true };
  }
  // OSS-A12: referans dosyalarının mutlak yolu ve disk durumu CLI ile aynı çözümden gelir.
  const prompt = promptUret(referansDosyalariniDogrula(paket, dizin), MCP_DILI);
  return { metin: `${prompt}\n\n📊 ~${tokenSay(prompt)} ${y("token (yaklaşık)", "tokens (approximate)")}`, isError: false };
}

/** kavram aracı (KVR-A09): kelime → çeviri katmanının birleşik sonucu; bağlam → harita aileleri.
 *  YUZ-1.2 ②: veri her çağrıda DİSKTEN okunur, yanıtta gömülü kopya yoktur.
 *  STR-3: sorgu kapısıdır — öneri sunar, seçim yapmaz; bulunamama hata değil bulgudur. */
function kavramAraci(kelime?: string, baglam?: string): { metin: string; isError: boolean } {
  if (!kelime && !baglam) {
    return { metin: y("✖ kavram için `kelime` ya da `baglam` gerekli — kelime: serbest terim (ör. 'kapsayıcı', 'hover'); baglam: harita anahtarı (ör. 'Ekran', 'Adım.görev').",
      "✖ kavram needs `kelime` or `baglam` — kelime: a free term (for example, 'kapsayıcı' or 'hover'); baglam: a map key (for example, 'Ekran' or 'Adım.görev')."), isError: true };
  }
  const s: string[] = [];
  if (kelime) {
    const c = cevir(kelime);
    if (!c.bulundu) {
      s.push(y(`'${kelime}' dört sözlükte de bulunamadı — kanonda böyle bir kavram yaşamıyor.`,
        `'${kelime}' was not found in any of the four dictionaries — no such concept lives in the canon.`));
      s.push(y("↳ Kullanıcının tarifini kaydet ve kavramı BOŞLUK ADAYI olarak raporla; sözlüğe sessizce eklemek yasaktır. Aday aileleri görmek için `baglam` sorgusu kullanılabilir.",
        "↳ Record the user's description and report the concept as a GAP CANDIDATE; adding it silently to the dictionary is forbidden. A `baglam` query shows the candidate families."));
    } else {
      s.push(y(`🔍 '${kelime}' sorgusu:`, `🔍 Query '${kelime}':`));
      if (c.stack) s.push(y(`- Kanon kavramı '${c.stack.kavram}' → `, `- Canon concept '${c.stack.kavram}' → `) + Object.entries(c.stack.hedefler).map(([k, v]) => `${k}: ${v}`).join(" · "));
      if (c.sarmal) {
        s.push(y(`- 🌀 Sarmal kavramı '${c.sarmal.kavram}'`, `- 🌀 Sarmal concept '${c.sarmal.kavram}'`) +
          `${c.sarmal.en ? ` (${c.sarmal.en})` : ""}${c.sarmal.nerede ? ` — ${c.sarmal.nerede}` : ""}`);
        s.push(`  ${c.sarmal.tanim}`);
        s.push(y(`  ↳ Kanonik dayanak: ${c.sarmal.dayanak}`, `  ↳ Canonical basis: ${c.sarmal.dayanak}`));
      }
      if (c.i18n) s.push(y(`- Sarmal dili (${c.i18n.tur}): `, `- Sarmal language (${c.i18n.tur}): `) + Object.entries(c.i18n.diller).map(([d, v]) => `${d}=${v}`).join(" · "));
      if (c.terim) s.push(y(`- Terim: ${c.terim.tr} ↔ ${c.terim.en}`, `- Term: ${c.terim.tr} ↔ ${c.terim.en}`));
    }
  }
  if (baglam) {
    const veri = kavramVerisiYukle();
    if (!veri) return { metin: y("✖ kavram verisi yüklenemedi — ogreti/bilgi/tasarim_sozlugu altındaki harita ya da kanon okunamadı.",
      "✖ The kavram data could not be loaded — the map or canon under ogreti/bilgi/tasarim_sozlugu could not be read."), isError: true };
    const bağlamKaydı = veri.harita.bağlamlar?.[baglam];
    if (!bağlamKaydı) {
      s.push(y(`'${baglam}' haritada tanımlı bir bağlam değil. Tanımlı anahtarlar: `, `'${baglam}' is not a context defined in the map. Defined keys: `) +
        Object.keys(veri.harita.bağlamlar ?? {}).join(" · "));
    } else {
      s.push(y(`🗺️ '${baglam}' bağlamının aday aileleri (öneri — dayatma değil):`, `🗺️ Candidate families for the '${baglam}' context (suggestions, not mandates):`));
      for (const aileAd of bağlamKaydı.öner ?? []) {
        const aile = veri.harita.aileler?.[aileAd];
        if (!aile) continue;
        s.push(`### ${aileAd}${aile.soru ? ` — ${aile.soru}` : ""}`);
        for (const yol of aile.üyeler ?? []) {
          const dugum = yol.split(".").reduce<unknown>(
            (o, p) => (o && typeof o === "object" ? (o as Record<string, unknown>)[p] : undefined), veri.kanon);
          const eş = dugum && typeof dugum === "object"
            ? Object.entries(dugum as Record<string, string>).map(([k, v]) => `${k}: ${v}`).join(" · ")
            : y("⚠️ kanonda çözülmedi (nöbet: baglam-haritasi.test)", "⚠️ not resolved in the canon (guard: baglam-haritasi.test)");
          s.push(`- ${yol} → ${eş}`);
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
  if (!konu?.trim()) return { metin: ogretKarti(guncelSnf()) + tazelemeNotu(), isError: false };
  // BKM-DNT-A16: arama gövdesi beceri-karti.ts'e taşındı — CLI ikizi de oradan okur
  // (YUZ-1.2). Raf adresi kurulumun kendi konumundan çözülür, çağıranın çalışma
  // dizininden DEĞİL; bu yüzden konu kartı boş bir dizinde de yanıt verir.
  return beceriKartiBul(konu);
}

function karneAraci(dizin: string): { metin: string; isError: boolean } {
  const etkinSnf = siniflamaOrtuMerge(guncelSnf(), siniflamaOrtuYukle(dizin));
  const rapor = karneRaporu(etkinSnf, programHaritasi(dizin), MCP_DILI);
  return { metin: rapor, isError: rapor.startsWith("✖") };
}

function gezinAraci(dizin: string, kod: string): { metin: string; isError: boolean } {
  if (!kod) return { metin: y("✖ gezin: 'kod' argümanı gerekli (aranacak düğümün kimliği).", "✖ gezin: the 'kod' argument is required (the identity of the node to look up)."), isError: true };
  const indeks = dizindenIndeks(dizin);
  if (!indeks.dosyaSayisi()) {
    return { metin: bosDizinMetni(dizin), isError: true };
  }
  const rapor = gezinRaporu(indeks, kod, dosyaOkuGuvenli, undefined, undefined, MCP_DILI);   // NTK-A06: bağlam kartı MCP yüzünde de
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
      `✖ No node with KOD '${kok}' is in the graph — declare it first (kod: ${kok}).`), MCP_DILI), isError: true };
  }
  if (kok === undefined) {
    return { metin: grafOzetYuzu(g, `${MCP_ARAC_ADI.graf} { dizin, kok: "<KOD>" }`, MCP_DILI), isError: false };
  }
  return { metin: JSON.stringify(g, null, 2) + "\n", isError: false };
}

function baslaAraci(tur?: string): { metin: string; isError: boolean } {
  const omurga = y("🌳 DOĞUŞ OMURGASI (üstteki abi alttakini DOĞURUR, alttaki ona bağımlıdır):\n",
    "🌳 BIRTH BACKBONE (each elder GIVES BIRTH to the one below it, and the one below depends on it):\n") +
    DOGUS_OMURGASI.map((s) => "  " + s).join("\n");
  if (!tur) {
    return {
      metin: [
        y("🌱 SARMAL DOĞUŞ REHBERİ — yazmadan ÖNCE oku; motor yalnız denetlemez, yönlendirir de.",
          "🌱 Sarmal BIRTH GUIDE — read it BEFORE you write; the engine does not only check, it also guides."),
        "",
        // BKM-DNT-A16: rehber ile karşılama kartı AYNI anlatıyı taşır (tek üretici,
        // YUZ-1.2). Bu araç boş bir dizinde de koştuğu için doğuş anının öğretisi
        // ajana buradan da ulaşır; kart okunmamış olsa bile kanal kapanmaz.
        dogusAnlatisi(MCP_DILI),
        "",
        mimariDiyalog(MCP_DILI),
        "",
        omurga,
        "",
        y(`📐 Koni-dolu şablon iste: başla { tür: ${sablonTurleri().map((t) => `"${t}"`).join(" | ")} }`,
          `📐 Ask for a cone-filled template: ${MCP_ARAC_ADI.basla} { tur: ${sablonTurleri().map((t) => `"${t}"`).join(" | ")} }`),
        "",
        y("🖼️ DOLU vitrin örnekleri (kopyala ve uyarla; düğüm baştan dolu doğsun): ornek/vitrinler/dogus_proje.sar · dogus_ekran.sar · dogus_etmen.sar.",
          "🖼️ FILLED showcase examples (copy and adapt them so that the node is born full): ornek/vitrinler/dogus_proje.sar · dogus_ekran.sar · dogus_etmen.sar."),
        y("⚠️ Motor seni yönlendirir — yazınca denetle ile gör: anadizin-plan-karışması · ana-yok · konisiz-adım · öksüz-düğme · kavuşumsuz-ekran · sözleşmesiz-uç.",
          "⚠️ The engine guides you — after writing, see it with denetle: anadizin-plan-karışması · ana-yok · konisiz-adım · öksüz-düğme · kavuşumsuz-ekran · sözleşmesiz-uç."),
        y("📜 Kural: kurallar · 🗂️ Tip: siniflama · ✅ Doğrulama: denetle · 🧭 Gezinme: gezin { kod } (⌘+tık/F12'nin ajan hâli — KOD gördüğünde dosya tarama, gezin'e sor).",
          "📜 Canon rules: kurallar · 🗂️ Types: siniflama · ✅ Checking: denetle · 🧭 Navigation: gezin { kod } (the agent counterpart of ⌘+click/F12 — when you see a `kod`, do not scan files, ask gezin)."),
        y("GÖREV: bu araç REHBER ve şablon verir; dosyayı SEN yazarsın — burası yönetişim katmanıdır, derleyici değil.",
          "TASK: this tool gives a GUIDE and a template; YOU write the file — this is an oversight layer, not a compiler."),
      ].join("\n"),
      isError: false,
    };
  }
  const s = sablonMetni(tur, MCP_DILI);
  if (!s) {
    return {
      metin: y(`✖ Bilinmeyen tür: "${tur}". Geçerli: `, `✖ Unknown tur: "${tur}". Valid: `) + sablonTurleri().join(" · "),
      isError: true,
    };
  }
  return {
    metin: [
      s.baslik,
      "",
      // Kök türlerinde (yeni ağaç doğuyor) doğuş anlatısı da basılır: kademeli onay
      // ile diyalog disiplini tam da bu iki türde atlanmaktadır (BKM-DNT-A16).
      ...(["proje", "çalışmaalanı"].includes(tur.toLocaleLowerCase("tr")) ? [dogusAnlatisi(MCP_DILI), "", mimariDiyalog(MCP_DILI), ""] : []),
      omurga,
      "",
      y("📋 ŞABLON (kopyala, doldur — <...> yer-tutucuları gerçek değerle değiştir):",
        "📋 TEMPLATE (copy and fill it in — replace the <...> placeholders with real values; the file text stays Turkish):"),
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
      { encoding: "utf8", timeout: 120_000, maxBuffer: 32 * 1024 * 1024 });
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
        `✖ The path '${dizin}' was not found on disk; iskelet stopped because it cannot look for an entry file inside a path that does not exist. Correct the path or give birth to that root first: dogus { hedef: "${dizin}", tur: "proje" }.`),
      isError: true,
    };
  }
  if (tur === "dosya") {
    return {
      metin: y(`✖ '${dizin}' bir dosyadır, dizin değildir; iskelet ise ilanı bir DİZİNİN içindeki giriş dosyasından okur ve verilen yol dizin olmadığı için arama hiç başlayamadı. İskeleti dosyanın bulunduğu dizine koş: iskelet { dizin: "${dirname(dizin)}" }.`,
        `✖ '${dizin}' is a file, not a directory; iskelet reads the declaration from the entry file inside a DIRECTORY, and because the given path is not a directory the search never started. Run iskelet on the file's directory: iskelet { dizin: "${dirname(dizin)}" }.`),
      isError: true,
    };
  }
  const anaAdi = anadizinBul(dizin);
  if (!anaAdi || !existsSync(anaAdi)) {
    return { metin: y(`✖ '${dizin}' dizininde giriş dosyası yok (ana-yok) — önce giriş ilanını yaz (başla { tür }), sonra iskelet.`,
      `✖ The directory '${dizin}' has no entry file (ana-yok) — write the entry declaration first (basla { tur }), then iskelet.`), isError: true };
  }
  let program;
  try {
    program = ayristir(belirtecle(readFileSync(anaAdi, "utf8")));
  } catch (e) {
    return { metin: y(`✖ Giriş dosyası ayrıştırılamadı (${anaAdi}): ${(e as Error).message} — söz-dizimi düzelt, sonra iskelet.`,
      `✖ The entry file could not be parsed (${anaAdi}): ${(e as Error).message} — fix the syntax, then iskelet.`), isError: true };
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
    const liste = eksik.map((o) => `  + ${o.tur.padEnd(6)} ${o.yol}`).join("\n");
    return {
      metin: y(`🔍 İSKELET ÖNİZLEME → ${dizin} (giriş: ${giris})\n` +
        `Üretilecek ${eksik.length} EKSİK yapı (mevcutlara DOKUNULMAZ):\n${liste}\n\n` +
        `⚙️ Gerçekten üret: iskelet { dizin: "${dizin}", uret: true }`,
      `🔍 SKELETON PREVIEW → ${dizin} (entry: ${giris})\n` +
        `${eksik.length} MISSING structures would be generated (existing ones are NOT TOUCHED):\n${liste}\n\n` +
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
  const liste = olusan.length ? olusan.map((u) => `  + ${u.oge.tur.padEnd(6)} ${u.oge.yol}`).join("\n")
    : y("  (yeni üretilmedi — ilan-edilen her şey zaten diskte vardı)", "  (nothing new was generated — everything declared was already on disk)");
  return {
    metin: y(`✅ İSKELET ÜRETİLDİ → ${dizin} (giriş: ${giris})\n${liste}\n\n` +
      `📊 ${dz} dizin · ${ds} dosya oluşturuldu${atlanan ? ` · ${atlanan} atlandı (zaten vardı, EZİLMEDİ)` : ""}.\n` +
      `🧭 Sıradaki: denetle-proje { dizin: "${dizin}" } — kayıp-yapı temizlendi mi doğrula.`,
    `✅ SKELETON GENERATED → ${dizin} (entry: ${giris})\n${liste}\n\n` +
      `📊 ${dz} directories · ${ds} files created${atlanan ? ` · ${atlanan} skipped (already present, NOT OVERWRITTEN)` : ""}.\n` +
      `🧭 Next: denetle-proje { dizin: "${dizin}" } — verify that kayıp-yapı is cleared.`),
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
  const metin = etkiMetni(dagKur(programlar), kod, MCP_DILI);
  return {
    metin: metin + y("\n🧭 Listedeki bir KOD'un tanımına/atıflarına gitmek için: gezin { kod, dizin } (F12'nin ajan hâli).",
      "\n🧭 To open the definition and references of a `kod` in the list: gezin { kod, dizin } (the agent counterpart of F12)."),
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
  const norm = (s: string): string => s.toLocaleLowerCase("tr");
  const aranan = norm(metin);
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
    const gez = (d: Dugum): void => {
      const p = (ad: string): string | undefined => d.parametreler.find((x) => x.ad === ad)?.deger.metin;
      const kod = p("kod");
      const ad = p("ne") ?? p("ad");
      const gorev = d.ozellikler.find((x) => x.ad === "görev")?.deger.metin;
      // EKL-F10-A12: Founder'ın dört geribildirim kanalı da aranır; eşleşen kanal
      // raporda kendi adıyla görünür ki ajan takdiri MCP'den bulabilsin (STR-4).
      const kanal = GERIBILDIRIM_KANALLARI
        .map((k) => [k, p(k) ?? d.ozellikler.find((x) => x.ad === k)?.deger.metin] as const)
        .find(([, v]) => v && norm(v).includes(aranan));
      // eşleşen İLK alan raporlanır (kod > ad > görev > belge > kanal) — tek düğüm tek satır.
      const alan = kod && norm(kod).includes(aranan) ? ["kod", kod]
        : ad && norm(ad).includes(aranan) ? ["ad", ad]
        : gorev && norm(gorev).includes(aranan) ? ["görev", gorev]
        : d.belge && norm(d.belge).includes(aranan) ? ["belge", d.belge]
        : kanal ? [kanal[0], kanal[1] as string] : undefined;
      if (alan) {
        toplam++;
        if (sonuclar.length < SONUC_SINIRI) {
          const kisa = alan[1].length > 100 ? alan[1].slice(0, 97) + "…" : alan[1];
          sonuclar.push(`  ${projeEtiketi(etiket)}${etiket}:${d.satir}:${d.sutun}  [${d.ad}${kod ? ` ${kod}` : ""}] ${alan[0]}: ${kisa.replace(/\n/g, " · ")}`);
        }
      }
      for (const c of d.cocuklar) gez(c);
    };
    for (const b of program.bildirimler) gez(b);
  }
  if (!toplam) {
    return { metin: y(`🔎 "${metin}" hiçbir düğümün KOD/ad/görev/belge/geribildirim alanında geçmiyor (${programlar.size} .sar tarandı — boş ≠ hata).`,
      `🔎 "${metin}" does not occur in the KOD, name, görev, document or feedback field of any node (${programlar.size} .sar files scanned — empty ≠ error).`), isError: false };
  }
  const kirpNotu = toplam > SONUC_SINIRI ? y(`\n… ilk ${SONUC_SINIRI} gösterildi (toplam ${toplam} — aramayı daralt).`,
    `\n… the first ${SONUC_SINIRI} are shown (${toplam} in total — narrow the search).`) : "";
  return {
    metin: y(`🔎 "${metin}" → ${toplam} düğüm:\n`, `🔎 "${metin}" → ${toplam} nodes:\n`) + `${sonuclar.join("\n")}${kirpNotu}` +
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
    const metin = yuz === "md" ? prizmaMd(kaynak) : yansıt(kaynak, yuz as Yüz);
    return { metin, isError: false };
  } catch (e) {
    if (e instanceof SozDizimHatasi) {
      return { metin: y(`✖ prizma: kaynak ayrıştırılamadı — ${e.satir}:${e.sutun} ${e.message}`,
        `✖ prizma: the source could not be parsed — ${e.satir}:${e.sutun} ${taniYuzu(sozDizimTanisi(e)).mesaj}`), isError: true };
    }
    throw e;
  }
}

/** durum-guncelle: İLK yazan araç — DAR SINIR (yalnız Adım.durum · yalnız kanon enum ·
 *  adimDurumYaz: kilit + satirdaDegerDegistir + re-parse guard; şüphede DOKUNMAZ). */
function durumGuncelleAraci(dizin: string, kod: string, durum: string): { metin: string; isError: boolean } {
  const gecerli = guncelSnf().semalar?.["Adım"]?.enum?.durum ?? [];   // normalize kanon — `*` çözülmüş (doğuş-rehberi turu)
  if (!kod) return { metin: y("✖ durum-guncelle: 'kod' argümanı gerekli (Adım KOD'u).", "✖ durum-guncelle: the 'kod' argument is required (an Adım KOD)."), isError: true };
  if (!gecerli.includes(durum)) {
    return {
      metin: y(`✖ Geçersiz durum: "${durum}" — dosyaya DOKUNULMADI. Geçerli (kanondan): `,
        `✖ Invalid durum: "${durum}" — the file was NOT TOUCHED. Valid (from the canon): `) + gecerli.join(" · "),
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
      `✖ No Adım with KOD '${kod}' was found (${programlar.size} .sar files scanned) — the file was NOT TOUCHED.`), isError: true };
  }
  // TUR-2 DURUM MAKİNESİ: geçiş tablosu KANONDAN geçer — yasak geçiş (bloklu→
  // tamamlandı) adimDurumYaz içinde YAZ-ANINDA reddedilir (üç yazıcı tek mesaj).
  const s = adimDurumYaz(join(dizin, etiket), kod, durum, guncelSnf().durumGecisleri);
  if (!s.yazildi) {
    return { metin: y(`✖ durum yazılamadı (fail-safe — dosyaya dokunulmadı): ${s.sebep}`,
      `✖ durum could not be written (fail-safe — the file was not touched): ${s.sebep}`), isError: true };
  }
  return {
    metin: `✍️ ${etiket} → ${kod} durum: ${durum} ` +
      y(`(yalnız durum alanı — kilit+guard'lı tek-yazar, SENK-A05).\n🧭 TAM hüküm için değişiklikten sonra: denetle-proje { dizin } koş.`,
        `(only the durum field — single writer with lock and guard, SENK-A05).\n🧭 For the FULL verdict after the change: run denetle-proje { dizin }.`),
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
  if (!icinde) throw new Error("✖ Uzak kipte yol izinli depo kökünün dışında olamaz.");
}

/** Çağrının çalışacağı dizin ve cevabın başına eklenecek kök dışı notu (yoksa boş). */
function dizinSec(ham: unknown): { dizin: string; not: string } {
  // Uzak kipte oturum dizini yoktur: işleyici dizini depo anlık görüntüsüne çevirir
  // ve motor yalnız izinli kökün içindeki bir yolu kabul eder.
  if (uzakKipMi()) {
    if (typeof ham !== "string" || !ham.trim()) throw new Error("✖ Uzak kipte dizin verilmeden araç çalışmaz.");
    uzakYolKilidi(ham);
    return { dizin: ham, not: "" };
  }
  const oturum = process.cwd();
  if (typeof ham !== "string" || !ham.trim()) return { dizin: oturum, not: "" };
  const verilen = gercekYol(ham);
  const kok = gercekYol(oturum);
  const goreli = relative(kok, verilen);
  const disarida = goreli === ".." || goreli.startsWith(".." + sep) || isAbsolute(goreli);
  return { dizin: ham, not: disarida ? dilHanesi(MCP_KOK_DISI_NOTU, MCP_DILI)(verilen, kok) + "\n\n" : "" };
}

/** tools/call parametreleri: araç adı ve serbest argüman haritası. Alanlar tek tek daraltılır. */
type AracCagriParametreleri = { name?: string; arguments?: Record<string, unknown> };

function aracCagir(id: number | string | null, params: unknown): Cevap {
  const p = (params ?? {}) as AracCagriParametreleri;
  const ad = p.name;
  const arg0 = p.arguments ?? {};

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
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: y("✖ dogus için hedef dizin gerekli: { hedef: \"<dizin>\", tur: \"proje\" | \"calisma-alani\", ad?: \"<ad>\", proje?: \"<ilk-proje-adı>\" }",
        "✖ dogus needs a target directory: { hedef: \"<directory>\", tur: \"proje\" | \"calisma-alani\", ad?: \"<name>\", proje?: \"<first-project-name>\" }") }], isError: true } };
    }
    // GOC-A10 (Founder 2026-08-23): tür verilmemişse araç YAZMAZ, soruyu sorar — ajan aynı çağrıyı tur alanıyla yineler.
    const turHam = typeof arg0.tur === "string" ? arg0.tur : undefined;
    const tur = dogusTuruCoz(turHam);
    if (turHam === undefined) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: dogusSorusu(MCP_DILI) + y("\n\n🧭 Hiçbir dosya yazılmadı. Yazım için aynı çağrıyı tur alanıyla yinele: { hedef: \"",
        "\n\n🧭 No file was written. To write, repeat the same call with the tur field: { hedef: \"") + arg0.hedef + "\", tur: \"proje\" | \"calisma-alani\", ad?, proje? }" }], isError: false } };
    }
    if (!tur) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: y(`✖ tur yalnız "proje" ya da "calisma-alani" olabilir; verilen: "${turHam}".\n`,
        `✖ tur can only be "proje" or "calisma-alani"; given: "${turHam}".\n`) + dogusSorusu(MCP_DILI) }], isError: true } };
    }
    try {
      const s = dogusYaz(arg0.hedef, typeof arg0.ad === "string" ? arg0.ad : undefined, undefined, tur, typeof arg0.proje === "string" ? arg0.proje : undefined);
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: dogusRaporu(s, arg0.hedef, MCP_DILI) }], isError: false } };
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
    const s = durumGuncelleAraci(d.dizin, kod, durum);
    if (!s.isError) yurutucuTemasi(d.dizin, kod, "durum-guncelle", durum);   // HST-MTR-A04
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
          `✖ '${arg.yol}' is a DIRECTORY — denetle checks ONE file. For a directory or project check use the denetle-proje tool (dizin: "${arg.yol}").`)
        : y(`✖ Dosya okunamadı: ${(e as Error).message} — tek dosya için denetle (yol: dosya.sar), dizin için denetle-proje.`,
          `✖ The file could not be read: ${(e as Error).message} — use denetle for one file (yol: dosya.sar) and denetle-proje for a directory.`);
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
  const sonuc = denetleAraci(kaynak, etkinSnf, projedeMi ? "var" : "yok");
  // ağaç-yüzü turu: agac=true → yanıta ağaç yüzü de eklenir (CLI --agac ile AYNI
  // çekirdek agacYüz — dört yüzey tek üreticiyi çağırır, kopya render yasak).
  let agacMetni: string | undefined;
  if (arg.agac === true) {
    try { agacMetni = agacYüz(kaynak); }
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
      structuredContent: agacMetni ? { ...sonuc, agac: agacMetni } : sonuc,
      isError: false, // drift = aracın SONUCU, aracın hatası değil
    },
  };
}

/** Bir JSON-RPC isteğini işler. Bildirim (id yok) → null (cevap yazılmaz). */
export function isle(istek: Istek): Cevap | null {
  const { id, method, params } = istek;

  // Bildirimler (notifications/initialized vb.) id taşımaz → yanıtsız yut.
  if (id === undefined || id === null) return null;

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
          instructions: dilHanesi(MCP_SUNUCU_TALIMATI, MCP_DILI),
        },
      };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: MCP_ARAC_SEMALARI } };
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

  process.stderr.write(y(
    `sarmal MCP hazır (stdio · ${SUNUCU.version} · dil: ${MCP_DILI}) — ` +
    `araçlar: ${MCP_ARAC_SEMALARI.map((a) => a.name).join(" · ")} · SNF: ${SNF_YOL}\n`,
    `sarmal MCP ready (stdio · ${SUNUCU.version} · language: ${MCP_DILI}) — ` +
    `tools: ${MCP_ARAC_SEMALARI.map((a) => a.name).join(" · ")} · SNF: ${SNF_YOL}\n`,
  ));
}
