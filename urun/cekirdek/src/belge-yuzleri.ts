// ═══════════════════════════════════════════════════════════════════════════
// belge-yuzleri.ts — kalıcı README/indeks/Diátaxis yüzlerini tek kaynaktan üret
//
// Elle korunan giriş ile üretilen kanonik bölge ayrı işaretlenir. Üretici ilk
// göçte kısa bir giriş kurar; sonraki koşularda girişe dokunmaz ve yalnız kendi
// bölgesini değiştirir. Bütün diziler sıralı, bütün ölçümler canlı kaynaktandır.
// ═══════════════════════════════════════════════════════════════════════════

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ayristir } from "./ayristirici.ts";
import { belirtecle } from "./belirtec.ts";
import { dilHanesi, sarmalKavramSozlugu, sozlukDuzYazisi } from "./cevir.ts";
import {
  kanonSayimiBulgusu,
  sourceSeal,
  TANI_KUMESI_ARTIRMA_ADIMI,
  TANI_YONLENDIRME_MATRISI_KAYDI,
  taniKumesiniOlc,
  taniKumesiSayimiBulgusu,
  type OlculenKanonSayimi,
} from "./kanon-tutarlilik.ts";
import { MCP_ARAC_ADI, MCP_ARAC_METINLERI } from "./mcp-metinleri.ts";
import {
  siniflamaOrtuMerge,
  siniflamaOrtuYukle,
  siniflamaYukle,
  taksonomiBlokUygula,
  taksonomiMd,
  type Siniflama,
} from "./siniflama.ts";
import { ONCEKI_TANI_METINLERI, TANI_METINLERI } from "./tani-metinleri.ts";
import { YENI_TANI_KANONU } from "./tani-sicili.ts";
import { matrisKayitSapmalari, yuzeyUlasmaOzeti } from "./yuzey-ulasma.ts";
import type { Dugum } from "./sozdizim.ts";

export type BelgeAmaci = "README" | "indeks" | "Reference" | "Tutorial" | "How-To" | "Explanation";

export interface BelgeYuzuHedefi {
  readonly kimlik: string;
  readonly yol: string;
  readonly amac: BelgeAmaci;
}

export interface BelgeYuzuSonucu {
  readonly degisen: readonly string[];
  readonly degismeyen: readonly string[];
  readonly kanonMaddesi: number;
  readonly aracSayisi: number;
  /** Ölçülen kanon sayım kaydından ayrışmışsa bulgu; eşitse yok (HST-MTR-A02). */
  readonly kanonSayimiBulgusu: string | undefined;
  /** Tanı kümeleri sayım kaydından ya da küme değişmezlerinden ayrışmışsa bulgu; tutuyorsa yok (HST-MTR-A12). */
  readonly taniKumesiBulgusu: string | undefined;
  /** Yüzey sayılarının okunduğu yönlendirme matrisi kaydı canlı sicilden ayrışmışsa bulgu; taze ise yok (HST-MTR-A12). */
  readonly yonlendirmeBulgusu: string | undefined;
}

export const ELLE_BAS = "<!-- SARMAL:ELLE-KORUNAN:BAS -->";
export const ELLE_SON = "<!-- SARMAL:ELLE-KORUNAN:SON -->";
export const URETIM_BAS = (kimlik: string): string => `<!-- SARMAL:URETILEN:${kimlik}:BAS -->`;
export const URETIM_SON = (kimlik: string): string => `<!-- SARMAL:URETILEN:${kimlik}:SON -->`;

export const BELGE_YUZU_HEDEFLERI: readonly BelgeYuzuHedefi[] = [
  { kimlik: "KOK-README-TR", yol: "README.tr.md", amac: "README" },
  { kimlik: "KOK-README-EN", yol: "README.md", amac: "README" },
  { kimlik: "KOK-NEDIR", yol: "NEDIR.md", amac: "Explanation" },
  { kimlik: "KOK-KAVRAMLAR", yol: "KAVRAMLAR.md", amac: "indeks" },
  { kimlik: "KOK-ROLLER", yol: "ROL-HARITASI.md", amac: "Explanation" },
  // Kavram sayfalarının İngilizce karşılıkları: aynı ad, `.en.md` eki. / The English twins of the concept pages: same name, `.en.md`.
  { kimlik: "KOK-NEDIR-EN", yol: "NEDIR.en.md", amac: "Explanation" },
  { kimlik: "KOK-KAVRAMLAR-EN", yol: "KAVRAMLAR.en.md", amac: "indeks" },
  { kimlik: "KOK-ROLLER-EN", yol: "ROL-HARITASI.en.md", amac: "Explanation" },
  { kimlik: "CEKIRDEK-README", yol: "urun/cekirdek/README.md", amac: "README" },
  { kimlik: "EKLENTI-README", yol: "urun/eklenti/README.md", amac: "How-To" },
  // VS Code düz adı İngilizceye, `.nls.tr.md` adını Türkçeye açar. / VS Code opens the plain name in English and `.nls.tr.md` in Turkish.
  { kimlik: "REHBER-DIL", yol: "urun/eklenti/medya/rehber/01-dil.nls.tr.md", amac: "Tutorial" },
  { kimlik: "REHBER-DENETIM", yol: "urun/eklenti/medya/rehber/02-denetim.nls.tr.md", amac: "How-To" },
  { kimlik: "REHBER-OKUMA", yol: "urun/eklenti/medya/rehber/03-okuma.nls.tr.md", amac: "How-To" },
  { kimlik: "REHBER-OGRENIM", yol: "urun/eklenti/medya/rehber/04-ogrenim.nls.tr.md", amac: "Tutorial" },
  { kimlik: "REHBER-BICIM", yol: "urun/eklenti/medya/rehber/05-bicim.nls.tr.md", amac: "How-To" },
  { kimlik: "REHBER-GEZINME", yol: "urun/eklenti/medya/rehber/06-gezinme.nls.tr.md", amac: "How-To" },
  { kimlik: "REHBER-DIL-EN", yol: "urun/eklenti/medya/rehber/01-dil.md", amac: "Tutorial" },
  { kimlik: "REHBER-DENETIM-EN", yol: "urun/eklenti/medya/rehber/02-denetim.md", amac: "How-To" },
  { kimlik: "REHBER-OKUMA-EN", yol: "urun/eklenti/medya/rehber/03-okuma.md", amac: "How-To" },
  { kimlik: "REHBER-OGRENIM-EN", yol: "urun/eklenti/medya/rehber/04-ogrenim.md", amac: "Tutorial" },
  { kimlik: "REHBER-BICIM-EN", yol: "urun/eklenti/medya/rehber/05-bicim.md", amac: "How-To" },
  { kimlik: "REHBER-GEZINME-EN", yol: "urun/eklenti/medya/rehber/06-gezinme.md", amac: "How-To" },
  { kimlik: "SNF-REFERENCE", yol: "oz/siniflama/kayit.md", amac: "Reference" },
  { kimlik: "ORNEK-OKU", yol: "ogreti/ornek/OKU.md", amac: "indeks" },
  { kimlik: "SABLON-OKU", yol: "ogreti/sablon/OKU.md", amac: "How-To" },
] as const;

const markdownKacis = (metin: string): string => metin.replace(/\|/g, "\\|");

function dugumleriGez(dugumler: readonly Dugum[], ziyaret: (dugum: Dugum) => void): void {
  for (const dugum of dugumler) {
    ziyaret(dugum);
    dugumleriGez(dugum.cocuklar, ziyaret);
  }
}

export function kanonOlc(kok: string): {
  madde: number;
  karar: number;
  kural: number;
  kodlar: readonly string[];
  muhurler: readonly string[];
  sayim: OlculenKanonSayimi;
} {
  const dizin = join(kok, "yasa", "kanon");
  const dosyalar = readdirSync(dizin).filter((ad) => ad.endsWith(".sar")).sort();
  const kodlar: string[] = [];
  let karar = 0;
  let kural = 0;
  const muhurler: string[] = [];
  for (const dosya of dosyalar) {
    const kaynak = readFileSync(join(dizin, dosya), "utf8");
    muhurler.push(`${dosya}:${sourceSeal(kaynak)}`);
    const program = ayristir(belirtecle(kaynak));
    dugumleriGez(program.bildirimler, (dugum) => {
      const maddeMi = (dugum.tur === "widget" && dugum.ad === "Karar") || dugum.tur === "kuralTanım";
      if (!maddeMi) return;
      const kod = dugum.parametreler.find((p) => p.ad === "kod")?.deger.metin;
      if (!kod) throw new Error(`${dosya}:${dugum.satir} kanon maddesinde kod yok.`);
      kodlar.push(kod);
      if (dugum.tur === "kuralTanım") kural++;
      else karar++;
    });
  }
  // HST-MTR-A02: sayı burada dondurulmaz ve ayrışmada hata fırlatılmaz; kalıcı yüzler
  // kanonu diskten sayar, kayıttan ayrışma `belgeYuzleriniUret` sonucunda bulgu olur.
  const sayim: OlculenKanonSayimi = { dosya: dosyalar.length, karar, kural, tekil: new Set(kodlar).size };
  return { madde: kodlar.length, karar, kural, kodlar, muhurler, sayim };
}

export function belgeBolgesiUygula(mevcut: string | undefined, hedef: BelgeYuzuHedefi, baslik: string, giris: string, govde: string): string {
  const elleVarsayilan = [ELLE_BAS, `# ${baslik}`, "", giris, ELLE_SON].join("\n");
  const uretim = [URETIM_BAS(hedef.kimlik), `<!-- SARMAL:DIATAXIS ${hedef.amac} -->`, govde.trim(), URETIM_SON(hedef.kimlik)].join("\n");
  if (!mevcut || !mevcut.includes(ELLE_BAS) || !mevcut.includes(ELLE_SON)) return `${elleVarsayilan}\n\n${uretim}\n`;
  const elleBas = mevcut.indexOf(ELLE_BAS);
  const elleSon = mevcut.indexOf(ELLE_SON, elleBas) + ELLE_SON.length;
  const elle = mevcut.slice(elleBas, elleSon);
  const uBas = mevcut.indexOf(URETIM_BAS(hedef.kimlik));
  const uSon0 = mevcut.indexOf(URETIM_SON(hedef.kimlik), uBas);
  if (uBas >= 0 && uSon0 >= uBas) {
    const uSon = uSon0 + URETIM_SON(hedef.kimlik).length;
    return `${mevcut.slice(0, uBas)}${uretim}${mevcut.slice(uSon)}`;
  }
  return `${elle}\n\n${uretim}\n`;
}

interface BelgeOlgulari {
  readonly kok: string;
  readonly snf: Siniflama;
  readonly kanon: ReturnType<typeof kanonOlc>;
  readonly hata: number;
  readonly uyari: number;
  readonly bilgi: number;
  readonly problems: number;
  readonly hatirlaticilar: number;
  readonly bildirimler: number;
  readonly arac: number;
  /**
   * Statik `TANI_METINLERI` + `ONCEKI_TANI_METINLERI` kataloglarında Türkçe/
   * İngilizce metni hazır bulunan tanı kimliği sayısı — belge yüzlerindeki
   * "Tanı metinlerinin N'i ... iki dilli" cümlesinin canlı kaynağı.
   */
  readonly ikiDilliTani: number;
  /** Yönlendirme matrisi kaydının canlı sicile karşı sapmaları (BKM-DNT-A02 nöbetinin ölçümü); boşsa kayıt tazedir. */
  readonly matrisSapmalari: readonly string[];
}

/**
 * Yönlendirme matrisi kaydının sapmalarını insanın okuyacağı bir bulguya çevirir; kayıt
 * tazeyse `undefined` döner. Belge yüzleri yüzey sayılarını bu kayıttan okuduğu için bayat
 * bir kayıt eski sayıyı basar; üretici durmaz, sapmayı adıyla ve artırma adımıyla söyler.
 */
function yonlendirmeBulgusu(sapmalar: readonly string[]): string | undefined {
  if (sapmalar.length === 0) return undefined;
  return `Yönlendirme matrisi kaydı canlı sicilden ayrıştı (${TANI_YONLENDIRME_MATRISI_KAYDI}): ${sapmalar.join("; ")}. `
    + `Belge yüzleri yüzey sayılarını bu kayıttan okur ve kayıt tazelenene dek eski sayıyı basar; artırma adımı: ${TANI_KUMESI_ARTIRMA_ADIMI}.`;
}

/**
 * Sayıyı üçüncü tekil iyelik ekiyle yazar ("189'u", "185'i", "186'sı"). Ek, sayının
 * OKUNUŞUNDAKİ son sözcüğe göre seçilir: ünlüyle biten sözcükte kaynaştırma `s`
 * gelir ve ünlü, son hecenin ünlüsüne uyar. Sabit "'i" yazmak "189'i" gibi dil
 * bilgisine aykırı yüzler üretiyordu (KPS-SIR-A03 · inceleme bulgusu). Saf.
 */
export function sayiIyelik(n: number): string {
  // Okunuştaki son sözcük: sıfır olmayan en düşük basamak ve onun sözcüğü.
  const BIRLER = ["", "'i", "'si", "'ü", "'ü", "'i", "'sı", "'si", "'i", "'u"];          // bir iki üç dört beş altı yedi sekiz dokuz
  const ONLAR = ["", "'u", "'si", "'u", "'ı", "'si", "'ı", "'i", "'i", "'ı"];             // on yirmi otuz kırk elli altmış yetmiş seksen doksan
  const m = Math.abs(Math.trunc(n));
  if (m === 0) return "0'ı";
  if (m % 10) return `${n}${BIRLER[m % 10]}`;
  if (m % 100) return `${n}${ONLAR[(m / 10) % 10]}`;
  if (m % 1000) return `${n}'ü`;                                                          // yüz
  if (m % 1_000_000) return `${n}'i`;                                                     // bin
  return `${n}'u`;                                                                        // milyon
}

function olgulariOlc(kok: string): BelgeOlgulari {
  const say = (kademe: "hata" | "uyarı" | "bilgi"): number =>
    YENI_TANI_KANONU.filter((kayit) => kayit.kademe === kademe).length;
  const matris = readFileSync(join(kok, TANI_YONLENDIRME_MATRISI_KAYDI), "utf8");
  const rota = (ad: string): number => {
    const eslesme = matris.split("\n").find((satir) => satir.startsWith(`| ${ad} |`))?.match(/^\| [^|]+ \| (\d+) \|/);
    if (!eslesme) throw new Error(`${ad} yönlendirme sayısı matriste bulunamadı.`);
    return Number(eslesme[1]);
  };
  // Matrisin "Toplam" satırı kalın yazılır (`| **Toplam** | **N** |`); `rota()`nın
  // çıplak sayı deseni burada eşleşmez, ayrı bir desenle okunur.
  const sicilToplamiSatiri = matris.split("\n").find((satir) => satir.startsWith("| **Toplam** |"));
  const sicilToplamiEslesme = sicilToplamiSatiri?.match(/^\| \*\*Toplam\*\* \| \*\*(\d+)\*\* \|/);
  if (!sicilToplamiEslesme) throw new Error("Yönlendirme matrisinde Toplam satırı bulunamadı.");
  const sicilToplami = Number(sicilToplamiEslesme[1]);
  const olgular: BelgeOlgulari = {
    kok,
    snf: siniflamaOrtuMerge(
      siniflamaYukle(join(kok, "oz", "siniflama", "kayit.json")),
      siniflamaOrtuYukle(kok),
    ),
    kanon: kanonOlc(kok),
    hata: say("hata"),
    uyari: say("uyarı"),
    bilgi: say("bilgi"),
    problems: rota("Problems"),
    hatirlaticilar: rota("Hatırlatıcılar"),
    bildirimler: rota("Bildirimler"),
    arac: Object.values(MCP_ARAC_ADI).length,
    ikiDilliTani: Object.keys(TANI_METINLERI).length + Object.keys(ONCEKI_TANI_METINLERI).length,
    matrisSapmalari: matrisKayitSapmalari(matris, yuzeyUlasmaOzeti()),
  };
  // YÖNLENDİRME SAYILARI BURADA DONDURULMAZ (HST-MTR-A12). Belge yüzlerinin bastığı
  // Problems, Hatırlatıcılar ve Bildirimler haneleri yönlendirme matrisi kaydından okunur
  // ve tek kayıtları odur; kaydın canlı sicille tutarlılığını BKM-DNT-A02 nöbeti ölçer
  // (yuzey-ulasma.ts · matrisKayitSapmalari). Üretici aynı ölçümü yukarıda koşar: kayıt
  // sicilden ayrışmışsa durmaz, sapmayı `belgeYuzleriniUret` sonucunda adıyla ve artırma
  // adımıyla bildirir. Yeni kümenin düzey dağılımı da burada dondurulmaz; tek kaydı
  // kanon-tutarlilik.ts içindeki TANI_KUMESI_SAYIMI'dır ve dağılımın tarihçesi o kaydın
  // geçmiş satırlarında, bu üreticideki eski dondurmaların tarihçesi git geçmişindedir.
  const sapan = [
    ...(olgular.arac !== 18 ? [`MCP araç sayısı ${olgular.arac} (beklenen 18)`] : []),
  ];
  if (sapan.length > 0) {
    throw new Error(`Bağlayıcı belge ölçümleri beklenen canlı dağılımla uyuşmuyor: ${sapan.join("; ")}.`);
  }
  // İKİ DİLLİ KATALOG TAMLIK NÖBETİ. Matrisin Toplam satırı sabit sicilin tamamını
  // (ONCEKI_TANI_KODLARI ile YENI_TANI_KANONU) sayar; ikiDilliTani ise yalnız TANI_METINLERI
  // ile ONCEKI_TANI_METINLERI statik kataloglarında Türkçe ve İngilizce metni hazır duran
  // kimlikleri sayar. Aradaki fark tam bir kimliktir: "söz-dizim" de iki dillidir, fakat
  // metni statik katalogdan değil ayrıştırıcının o anki SozDizimHatasi nesnesinden üretilir
  // (tani-metinleri.ts · sozDizimTanisi), çünkü cümlesi hatanın konumuna ve içeriğine göre
  // değişir. Bu bir sayı dondurması değil gerçek bir tamlık nöbetidir ve gevşetilmez: fark
  // birden büyükse sicilde iki dilli metni yazılmamış bir tanı vardır, küçükse matris kaydı
  // kataloğun gerisinde kalmıştır. Belge yüzleri iki dilli tanı sayısını bastığı için üretici
  // iki durumda da durur ve eksik basamağı artırma adımıyla söyler.
  if (sicilToplami - olgular.ikiDilliTani !== 1) {
    throw new Error(
      `Sicil toplamı (${sicilToplami}) ile statik iki dilli tanı kataloğu (${olgular.ikiDilliTani}) arasındaki fark 1 değil; `
      + `yalnız söz-dizim kimliği katalog dışında kalabilir. Doğan tanının Türkçe ve İngilizce metni urun/cekirdek/src/tani-metinleri.ts `
      + `kataloglarına eklenmemiş ya da ${TANI_YONLENDIRME_MATRISI_KAYDI} kaydı kataloğun gerisinde kalmış olabilir; `
      + `artırma adımı: ${TANI_KUMESI_ARTIRMA_ADIMI}.`,
    );
  }
  return olgular;
}

// ── MCP kurulum ve erişim yönergesi (EKL-F6-A03) ─────────────────────────────
// Dizin başvurusu, gözden geçiren kişinin sunucuyu sıfırdan kurup her araca
// ulaşabileceği bir yönerge ister. Yönergedeki "beklenen çıktı" bloğu elle
// yazılmaz: sunucunun tools/list telini kuran aynı katalogdan türer. Araç
// eklenir, adı ya da okur/yazar beyanı değişirse README kendiliğinden tazelenir
// ve türetilmiş yüz nöbeti elle bırakılmış bayat bir satırı ilk koşuda yakalar.
// Komutların her biri yazılmadan önce geçici bir dizinde koşturulmuştur.
interface McpYonergeDili {
  readonly dil: "tr" | "en";
  readonly okur: string;
  readonly yazar: string;
  /** Liste komutunun önüne eklenen ortam değişkeni (Türkçe yüzde boş). */
  readonly ortam: string;
}

/** Liste komutunun basacağı satırlar: komuttaki biçimle birebir aynı dizilir. */
function mcpAracDokumu(y: McpYonergeDili): { satirlar: string; okur: number; yazar: number } {
  const kayitlar = Object.entries(MCP_ARAC_METINLERI);
  const satirlar = kayitlar
    .map(([ad, metin]) => [
      ad.padEnd(15),
      (metin.ekAciklama.readOnlyHint ? y.okur : y.yazar).padEnd(10),
      dilHanesi(metin.ekAciklama.title, y.dil),
    ].join(" "))
    .join("\n");
  const okur = kayitlar.filter(([, metin]) => metin.ekAciklama.readOnlyHint).length;
  return { satirlar, okur, yazar: kayitlar.length - okur };
}

function mcpListeKomutu(y: McpYonergeDili): string {
  return String.raw`printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | ${y.ortam}node urun/cekirdek/src/mcp.ts 2>/dev/null \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const t of JSON.parse(s).result.tools)console.log(t.name.padEnd(15),(t.annotations.readOnlyHint?"${y.okur}":"${y.yazar}").padEnd(10),t.title)})'`;
}

const MCP_INSPECTOR_COMMANDS_EN = [
  `npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name dogus --tool-arg hedef="$HOME/sarmal-demo" --tool-arg ad=Demo --tool-arg tur=project --tool-arg lang=en`,
  `npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name denetle-proje --tool-arg dizin="$HOME/sarmal-demo" --tool-arg lang=en`,
].join("\n");

const MCP_INSPECTOR_KOMUTLARI = [
  `npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name dogus --tool-arg hedef="$HOME/sarmal-demo" --tool-arg ad=Demo --tool-arg tur=proje`,
  `npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name denetle-proje --tool-arg dizin="$HOME/sarmal-demo"`,
].join("\n");

function mcpYonergesi(o: BelgeOlgulari): string {
  const y: McpYonergeDili = { dil: "tr", okur: "okur", yazar: "yazar", ortam: "" };
  const d = mcpAracDokumu(y);
  return [
    "## MCP sunucusu: kurulum ve erişim",
    "",
    "Bu bölüm, sunucuyu inceleyen kişinin onu sıfırdan kurmasını ve her araca ulaşmasını sağlar. Sunucu yerelde stdio üzerinden koşar, hesap, anahtar ya da oturum açma istemez ve hiçbir ağ çağrısı yapmaz. Gereksinimler yalnız Node.js 23.6 ya da üstü ile Git'tir: Node sunucunun TypeScript kaynağını doğrudan koşturur ve sunucu yalnız Node'un yerleşik modüllerini içe aldığı için `npm install` adımı yoktur.",
    "",
    "1. Kodu alın ve çalışma zamanını doğrulayın; `node --version` komutu v23.6.0 ya da üstünü basmalıdır.",
    "",
    "```sh",
    "git clone https://github.com/nexivion-labs/sarmal.git",
    "cd sarmal",
    "node --version",
    "```",
    "",
    "2. Sunucudan araç listesini hiçbir istemci olmadan isteyin. Sunucu Sarmal'da ya da VS Code'da seçtiğiniz dili, yoksa projenin dilini izler, hiçbiri yoksa Türkçe konuşur; komutun önüne `SARMAL_DIL=en` yazılırsa İngilizce döner.",
    "",
    "```sh",
    mcpListeKomutu(y),
    "```",
    "",
    `Beklenen çıktı her araç için bir satır olmak üzere ${o.arac} satırdır: ${d.okur} araç yalnız okur, ${d.yazar} araç diske yazar.`,
    "",
    "```text",
    d.satirlar,
    "```",
    "",
    "3. Sunucuyu bir istemciye bağlayın. Claude Code için aşağıdaki iki komutu çalışacağınız klasörde, klonunuzun mutlak yoluyla koşturun. Klonun kendi içinde bir şey eklemeye gerek yoktur, çünkü klonun `.mcp.json` dosyası sunucuyu zaten kaydeder ve `claude` ilk açılışta bir kez onay ister.",
    "",
    "```sh",
    "claude mcp add sarmal -- node /mutlak/yol/sarmal/urun/cekirdek/src/mcp.ts",
    "claude mcp list",
    "```",
    "",
    "Beklenen satır `sarmal: node /mutlak/yol/sarmal/urun/cekirdek/src/mcp.ts - ✔ Connected` biçimindedir.",
    "",
    "4. Örnek bir proje doğurun ve üzerinde bir araç çağırın. MCP Inspector her aracı komut satırından çağırır; iki komutu klonun içinde koşturun. İlki `dogus` aracıyla bir proje yazar ve doğan dosyaları listeler; ikincisi o projeyi `denetle-proje` aracıyla denetler ve hata olmadığını bildirir.",
    "",
    "```sh",
    MCP_INSPECTOR_KOMUTLARI,
    "```",
  ].join("\n");
}

function mcpYonergesiEn(o: BelgeOlgulari): string {
  const y: McpYonergeDili = { dil: "en", okur: "read-only", yazar: "writes", ortam: "SARMAL_DIL=en " };
  const d = mcpAracDokumu(y);
  return [
    "## MCP server: setup and access",
    "",
    "This section lets a reviewer set the server up from nothing and reach every tool. The server runs locally over stdio, asks for no account, key or sign-in, and makes no network calls. The only requirements are Node.js 23.6 or newer and Git: Node runs the server's TypeScript source directly, and because the server imports only Node's built-in modules there is no `npm install` step.",
    "",
    "1. Get the code and check the Node version; `node --version` must print v23.6.0 or newer.",
    "",
    "```sh",
    "git clone https://github.com/nexivion-labs/sarmal.git",
    "cd sarmal",
    "node --version",
    "```",
    "",
    "2. Ask the server for its tools without any client. `SARMAL_DIL=en` sets the language to English. Without it the server follows the language you chose in Sarmal or VS Code, then the language of the project, and otherwise speaks Turkish.",
    "",
    "```sh",
    mcpListeKomutu(y),
    "```",
    "",
    `The expected output has ${o.arac} lines, one per tool: ${d.okur} tools only read and ${d.yazar} tools write to disk.`,
    "",
    "```text",
    d.satirlar,
    "```",
    "",
    "3. Connect a client. For Claude Code, run the two commands below in the folder you want to work in, with the absolute path of your clone. The server name must come before `-e`, because `-e` takes every word after it as an environment variable. Nothing needs to be added inside the clone itself, because its `.mcp.json` already registers the server and `claude` asks once for approval on first start.",
    "",
    "```sh",
    "claude mcp add sarmal -e SARMAL_DIL=en -- node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts",
    "claude mcp list",
    "```",
    "",
    "The expected line is `sarmal: node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts - ✔ Connected`.",
    "",
    "4. Create a sample project and call a tool on it. MCP Inspector calls any tool from the command line; run the two commands below inside the clone. The first creates a project with the tool `dogus` and lists its files; the second checks that project with `denetle-proje` and reports no errors. `lang=en` chooses the language of the answer and, for a new project, of its files.",
    "",
    "```sh",
    MCP_INSPECTOR_COMMANDS_EN,
    "```",
  ].join("\n");
}

// ── Gizlilik Politikası bölümü (EKL-F6-A03) ──────────────────────────────────
// Dizinin gönderim belgesi, yerel bağlayıcıların giriş belgesinde "Privacy
// Policy" başlıklı bir bölüm ister ve eksikliği anında ret sebebi sayar. Bölüm
// PRIVACY.md dosyasını özetler; politikanın tek yetkili metni o dosyadır. Yerel
// parçalar veri toplamaz; uzak MCP sunucusunun IP adresini yalnız hız sınırı
// için kullandığı ve Cloudflare'in kendi kayıtlarını tuttuğu ayrıca söylenir.
// Kaynak: src/uzak/isleyici.ts (sinirAnahtari, sinirla) ve wrangler.jsonc
// (ERISIM_KIPI, ratelimits, observability). Ölçülmemiş her iddia
// "doğrulanmadı" / "not verified" diye işaretlenir. Bağlantı, dizinin şart
// koştuğu biçimde HTTPS adresidir. Politikaya bağlanan cümle README'de yalnız
// bu bölümde durur; MCP yönergesindeki eski bağlantı buraya taşınmıştır.
const GIZLILIK_POLITIKASI_ADRESI = "https://github.com/nexivion-labs/sarmal/blob/main/PRIVACY.md";

function gizlilikBolumu(): string {
  return [
    "## Gizlilik Politikası",
    "",
    `Sarmal'ın yerel parçaları hiçbir veri toplamaz: motor sizin makinenizde koşar, planınız makinenizden çıkmaz, eklenti hiçbir sunucuya bağlanmaz ve yerel MCP sunucusu kişisel bilgi, dosya içeriği ya da kullanım istatistiği toplamaz. İnternete açık ve salt okunur olan uzak MCP sunucusu Cloudflare Workers üzerinde koşar; hesap açtırmaz ve açık kipte oturum açmanızı istemez. Bu sunucu IP adresinizi (IPv6'da adresin /64 önekini) yalnız hız sınırının anahtarı olarak kullanır; sayaç sunucunun belleğinde ve Cloudflare'in hız sınırı altyapısında tutulur, Sarmal'ın kodu adresi kendi dosyalarına yazmaz ve başka hiçbir yere göndermez, sunucu da varsayılan yapılandırmada çalışırken ne GitHub'a ne de başka bir dış hizmete istek atar. Barındırıcı olarak Cloudflare her isteği taşır ve sunucunun yapılandırmasında gözlem açık olduğu için istek kayıtlarını ve sunucunun günlük çıktısını kendi tarafında tutar; Cloudflare'in Workers Logs belgesine göre (2026-12-12 okundu) bu kayıtlar istek adresini, yöntemini ve başlıklarını taşır, \`cf-connecting-ip\` gibi başlıklarda istemcinin IP adresini tutabilir, istek gövdesini tutmaz ve en çok 7 gün saklanır; bu bilgi belgeden okundu, canlı sunucuda ölçülmedi. Politikanın tam metni, iddiaların nasıl ölçüldüğü ve iletişim adresi [PRIVACY.md](${GIZLILIK_POLITIKASI_ADRESI}) dosyasındadır.`,
  ].join("\n");
}

function gizlilikBolumuEn(): string {
  return [
    "## Privacy Policy",
    "",
    `Sarmal's local parts collect no data: the engine runs on your machine, your plan never leaves it, the extension connects to no server, and the local MCP server collects no personal information, file contents or usage statistics. The internet-facing, read-only remote MCP server runs on Cloudflare Workers; it creates no accounts and requires no sign-in in its open mode. That server uses your IP address (for IPv6, the address's /64 prefix) only as the key of its rate limit; the counter is kept in the server's memory and in Cloudflare's rate-limiting infrastructure, Sarmal's code neither writes the address to its own files nor sends it anywhere else, and in its default configuration the server calls neither GitHub nor any other outside service while running. As the host, Cloudflare carries every request, and because observability is enabled in the server's configuration it keeps request logs and the server's log output on its side; according to Cloudflare's Workers Logs documentation (read 2026-12-12), these logs hold the request URL, method and headers, may retain the client's IP address in headers such as \`cf-connecting-ip\`, do not hold the request body and are kept for at most 7 days; this was read from the documentation and not measured on the live server. The full policy, how its claims were measured and the contact address are in [PRIVACY.md](${GIZLILIK_POLITIKASI_ADRESI}).`,
  ].join("\n");
}

function kokReadme(o: BelgeOlgulari): string {
  return `## Kurulum

Çekirdek Node 23.6 ya da üstünü ister: \`cd urun/cekirdek && npm link\` komutu \`sarmal\` komutunu kabuğa bağlar; sürüm şartının kaynağı \`urun/cekirdek/package.json\` dosyasıdır. Eklenti VS Code mağazasından ya da \`code --install-extension nexivion-labs.sarmal\` komutuyla kurulur; eklentinin kendisini geliştirmek için \`urun/eklenti\` içinde \`npm install && npm run build\` ile derlenir ve F5 ile geliştirme penceresinde koşar ([urun/eklenti/README.md](urun/eklenti/README.md)). MCP sunucusu \`node urun/cekirdek/src/mcp.ts\` komutuyla stdio üzerinden başlar; Claude Code için \`claude mcp add sarmal -- node <depo>/urun/cekirdek/src/mcp.ts\` yeterlidir.

${mcpYonergesi(o)}

${gizlilikBolumu()}

## İlk beş dakika

1. \`sarmal doğuş <klasör> --tur proje --ad <Ad>\` boş bir klasörde giriş dosyasını, ilk planı, durum kaydını ve ajan yönergesini doğurur. Birden çok ofisi olan bir şirket için \`--tur sirket --ofisler <a,b>\` bir şirket binası doğurur: en üst katta yasa raflarıyla yönetim katı, onun altındaki katta ofisler.
2. \`sarmal denetle <klasör>\` ilk hükmü verir; doğan proje sıfır hata ile başlar ve tek açık Adımı kuruluş diyaloğudur.
3. Kuruluş Adımı kod yazmaz: teknolojiyi ve takımı giriş dosyasına ilan eder, doğuş paketinin bıraktığı yönerge metinlerini kendi cümlelerinle doldurur.
4. \`sarmal sef <ADIM-KOD> <klasör>\` bir Adımın konisini ajana verilecek istem olarak basar; \`sarmal sonraki <klasör>\` koşulabilir Adımları listeler.
5. \`sarmal ogret\` karşılama kartını, \`sarmal başla\` şablon kütüphanesini, \`sarmal gezin <KOD> <klasör>\` bir kodun tanımı ile atıflarını gösterir.

## Raf haritası

[\`yasa/kanon/\`](yasa/kanon/) kanonun tek adresidir: sekiz bölüm dosyasında ${o.kanon.madde} tekil madde yaşar, ${o.kanon.karar} Karar ve ${o.kanon.kural} Kural. [\`oz/siniflama/\`](oz/siniflama/) tip sistemidir; [\`ogreti/\`](ogreti/) şablonları, örnekleri ve öğretim yüzlerini taşır; [\`is/\`](is/) Sarmal'ın kendi planı, durum kaydı ve hatırlatıcılarıdır; [\`urun/cekirdek/\`](urun/cekirdek/) motor, komut satırı ve MCP sunucusu, [\`urun/eklenti/\`](urun/eklenti/) VS Code eklentisidir. Kalıcı belgeler hüküm kopyası değil, bu kaynaklardan üretilen okuma yüzleridir.

## Öğren

[NEDIR.md](NEDIR.md) kavramsal açıklamayı, [KAVRAMLAR.md](KAVRAMLAR.md) başvuru indeksini, [ROL-HARITASI.md](ROL-HARITASI.md) açık/kapalı rol sınırını, [urun/eklenti/README.md](urun/eklenti/README.md) eklentiyi kullanma görevini ve [oz/siniflama/kayit.md](oz/siniflama/kayit.md) tam tip/alan Reference tablosunu verir. Kendi etmenini yazma yeteneği açık kapsamın parçasıdır: **Etmen · Beceri · Tetikleyici + sef**. \`Etmen\` kimliği ve yetkisi, \`Beceri\` uygulanabilir bilgisini, \`Tetikleyici\` ne zaman devreye gireceğini bildirir; \`sef\` ise Adım konisini bu bağlamla kurar.

## Katkı ve lisans

Katkı yolu [CONTRIBUTING.md](CONTRIBUTING.md), davranış kuralları [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), güvenlik bildirimi [SECURITY.md](SECURITY.md) dosyasındadır. Sarmal [Apache-2.0](LICENSE.md) lisansı ile açıktır; üçüncü taraf atıfları [NOTICE.md](NOTICE.md) dosyasında yaşar. Sarmal ile yönetilen ayrı bir kapalı ürün vardır; bu belge o ürünün içeriğini anlatmaz.

## Ölçülen yüzler

Yeni tanı kümesi ${o.hata} hata, ${o.uyari} uyarı ve ${o.bilgi} bilgi düzeyindedir. Sabit sicilin yönlendirme matrisi ${o.problems} Problems, ${o.hatirlaticilar} Hatırlatıcılar ve ${o.bildirimler} Bildirimler (Gözlemler) olarak ölçülür; bu adlar kanonun yüzey adlarıdır ve bugünkü panelde tanılar ile gözlemler Sinyaller sekmesinde, hatırlatıcılar Makinist sekmesinde görünür. Tanı metinlerinin ${sayiIyelik(o.ikiDilliTani)}, ${o.arac} MCP aracının açıklamaları, manifest, karşılama kartı ve bu belge yüzleri iki dillidir; sayılar kaynaktan ölçülür ve elle yazılmaz.`;
}

function kokReadmeEn(o: BelgeOlgulari): string {
  return `## Installation

**Command line.** Sarmal runs on Node.js 23.6 or newer. \`npm link\` in the folder \`urun/cekirdek\` makes the command \`sarmal\` available; nothing else is installed.

**VS Code extension.** Install it from the Visual Studio Marketplace, or run \`code --install-extension nexivion-labs.sarmal\`. To work on the extension itself, build it in \`urun/eklenti\` with \`npm install && npm run build\` and press F5 to run it in a development window. It follows the language of VS Code. What it shows is described in [its README](urun/eklenti/README.en.md).

**MCP server.** \`claude mcp add sarmal -- node <repo>/urun/cekirdek/src/mcp.ts\` connects Claude Code; every other client that starts a local server works as well. The next section shows it step by step.

${mcpYonergesiEn(o)}

${gizlilikBolumuEn()}

## Commands you will use most

| Command | What it does |
|---|---|
| \`sarmal new <folder> --kind project --lang en\` | Creates a project; \`--kind workspace\` creates a workspace with a first project in it; \`--kind company --offices <a,b>\` creates a company building with a management floor and offices |
| \`sarmal check <folder>\` | Checks the whole project and gives advice for every finding |
| \`sarmal next <folder>\` | Lists the steps that can be done now |
| \`sarmal brief <STEP-ID> <folder>\` | Prints everything an agent needs for one step |
| \`sarmal find <ID> <folder>\` | Shows where an id is defined and who refers to it |
| \`sarmal impact <ID> <folder>\` | Shows what a change would affect |
| \`sarmal start step\` | Prints a template; \`sarmal start\` lists all of them |
| \`sarmal teach\` | Prints the welcome card: the language on one page |

\`sarmal --help --lang en\` lists the rest. The Turkish names of the commands work as well.

## Learn more

- \`sarmal teach\` is the shortest way into the language, and every example on it can be run.
- [oz/siniflama/kayit.md](oz/siniflama/kayit.md) is the reference of all types and fields. [yasa/kanon/](yasa/kanon/) holds the canon: ${o.kanon.madde} articles, ${o.kanon.karar} decisions and ${o.kanon.kural} rules. Both are written in Turkish; the MCP tool \`siniflama\` explains every type in English.
- [What is Sarmal?](NEDIR.en.md) explains the idea, [Concepts](KAVRAMLAR.en.md) is the index of the terms and the [Role map](ROL-HARITASI.en.md) says what is open and what is not. The Turkish pages have the same names without \`.en\`.
- You can write agents of your own. \`Agent\` says who works and with which access, \`Skill\` holds what it knows, \`Trigger\` says when that knowledge applies, and the tool \`sef\` brings them together for a step.

## Contributing and license

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to contribute, [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) how we treat each other, and [SECURITY.md](SECURITY.md) how to report a security problem. Sarmal is open source under [Apache-2.0](LICENSE.md); the notices for third parties are in [NOTICE.md](NOTICE.md).

## Two languages, measured

Sarmal has ${o.ikiDilliTani} diagnostics and ${o.arac} MCP tools, and every one of them speaks English and Turkish. The numbers in the generated sections are counted in the source, not typed by hand.`;
}

function nedir(o: BelgeOlgulari): string {
  return `## Problem

Yapay zekâ ajanlarıyla yürüyen bir projede bilgi üç yerde dağılır: plan sohbet geçmişinde, karar bir önceki oturumun bağlamında, gerçek ise diskte. Üçü birbirinden habersiz ilerler. Kod plandan önde koşar, tamamlandı denen iş kanıt taşımaz, bir kararın neden verildiği unutulur ve ajan her oturuma sıfırdan başlar. Bu kusur ajanın yeteneğiyle değil, projenin hafızasının makinenin okuyamadığı biçimlerde durmasıyla ilgilidir. Markdown belgeleri de bunu çözmez, çünkü bir belgenin gerçekle çeliştiğini hiçbir şey ölçmez; belge yazıldığı gün doğrudur ve sessizce bayatlar.

## Yaklaşım

Sarmal niyeti kodun yerine değil kodun önüne koyar. Plan, kural, karar ve durum tek bir kaynak biçiminde, \`.sar\` dosyalarında yazılır; bu dosyalar bir dilin cümleleridir, serbest metin değildir. Motor kaynağı okur, bir graf kurar ve her kaydetmede grafı gerçekle karşılaştırır: ilan edilen dosya diskte var mı, kapanmış görünen iş kanıt taşıyor mu, atıf verilen kod tanımlı mı, açılan klasör ilan edilmiş mi, bir Adım öncülü bitmeden başlamış mı. Ayrışma bir tanı olarak görünür ve tanının ağırlığı kanonda yazılıdır. Editör eklentisi bu tanıları panellerde gösterir, komut satırı aynı hükmü verir, MCP sunucusu aynı grafı ajana açar. Üç yüz de aynı kaynaktan türediği için ikinci bir gerçek doğmaz.

Sarmal kaynak kodun yerine geçen bir programlama dili değildir ve kod üretmez. Sürüm denetimine rakip değildir: Git satırın tarihini tutar, Sarmal aynı değişikliğin plan düzeyindeki anlamını. İş takip aracına rakip değildir: iş listesi tutmaz, işin beyanla tutarlılığını ölçer.

## Dört eksen

Bir plan dört eksende yazılır ve katı üretim omurgası \`ÇalışmaAlanı → Proje → Faz → Blok → Katman → AltKatman → Adım → üretir → Meyve → dosya\` zinciridir. Faz zamandır ve bir mevsimi ya da halkayı adlandırır. Blok iştir; bir Blok tek bir kimlik taşır ve yaşadığı Fazın gövdesine sarılır, çünkü her Faz faz klasöründe sıra önekli kendi dosyasında yaşar. Katman teknolojidir ve bir Takıma ya da Teknolojiye bağlanır; AltKatman o teknolojinin içindeki konu modülüdür. Adım akıştır ve en küçük yürütme birimidir: görevini, kabul ölçütünü, sınırını, dayandığı kararı ve ürettiği Meyveyi beyan eder; bağımlılığı yalnız \`bağımlı\` kenarıyla ve yalnız Adımdan Adıma yazılır. Meyve teslimdir ve dosya-zorunlu türlerde diskte çözülen bir yol taşır. Bu zincir dışında kalan her şey (kararlar, kurallar, sözleşmeler, etmenler, hatırlatıcılar, durum kayıtları) aynı grafta düğümdür ve Adımlar onlara kenarla bağlanır. Esnek rejim bilinçli bir istisnadır; gerekçesi açık yazılır.

## Kapı

Sarmal'ın kendi disiplini iki ayrımdan doğar. Birincisi üretici ile denetçinin ayrılığıdır: bir Adımı yapan el onu kabul edemez, kabul ölçütü bağımsız ölçülür ve sayısal iddia ölçülmeden kabul edilmez. İkincisi kanıt şartıdır: bir Adım kapanırken koşu kaydı ve teslim kenarı ister; kanıt olmayan kapanış tanı olarak görünür. Kanon ${o.kanon.madde} maddeden oluşur ve yalnız \`yasa/kanon/\` altındaki sekiz bölümde yaşar; her maddenin bir zorlama paragrafı vardır ve o paragraf hangi tanının maddeyi makineye zorlattığını söyler. Tanı sicili ${o.hata} hata, ${o.uyari} uyarı ve ${o.bilgi} bilgi düzeyi taşır: hata bloklar, uyarı yerelde geçer fakat sürekli tümleştirmede kırmızıdır, bilgi yalnız gösterir. Kanonun iddia edip motorun zorlamadığı bir madde bir borçtur ve o borç da planda bir Adım olarak yaşar.

Ajan tarafında kapı ŞEF mekanizmasıdır. ŞEF bir Adımın konisini toplar, ajana verir, dönen çıktıyı sözleşmeye vurur ve mührü atar; ajan planı doğrudan değiştirmez, yalnız Adımın durumunu tek yazım kapısından ilerletir. Böylece bir ajanın yaptığı iş her zaman bir Adıma, o Adım bir Bloka ve Blok bir mevsime bağlı kalır.

## Sınır

Sarmal ${o.kanon.madde} maddelik bir kanonla ağır bir dildir ve bunu gizlemez; değeri üçüncü haftada, bir kararın gerekçesini ararken ya da drift yakalandığında hissedilir. Tatlı noktası uzun ömürlü, az kişiyle yürüyen, kararı yoğun ve işin çoğunu ajanların yaptığı projelerdir; büyük ekiplerin monorepolarında olgun araçlar vardır ve Sarmal ikinci bir gerçek kaynağı olur. Dil iki dillidir: bir \`.sar\` dosyası Türkçe ya da İngilizce yazılabilir, iki yazım aynı ağaca çıkar ve her dosya kendi dilini korur. Kanonun ve Sarmal deposunun kendi dili Türkçedir.

Sarmal Apache-2.0 ile açıktır. Sarmal ile yönetilen ayrı bir kapalı ürün vardır; açık dilin belgesi o ürünün içeriğini taşımaz. Bu ayrım, açık dilin kendi etmenini yazma yeteneğini kapsamasına engel değildir: Etmen, Beceri, Tetikleyici ve sef açık araç zinciridir.`;
}

function roller(): string {
  return `## Yetki ve ürün sınırı

Founder kanonik yönü ve açık/kapalı ürün sınırını karara bağlar. Üretici, verilmiş koni içindeki ürünü ve kanıtı üretir; Kontrolcü kabul ölçütünü bağımsız ölçer. ŞEF işi seçer, Adım konisini kurar ve Etmen · Beceri · Tetikleyici bağlamını \`sef\` yüzüne taşır. Hiçbir rol kanonik hükmü bir Markdown yüzünde değiştiremez.

Sarmal Apache-2.0 lisanslı açık dildir. Sarmal ile yönetilen ayrı bir kapalı ürün vardır; rol haritası onun içeriğini değil yalnız sınırını bildirir. Kullanıcı onayı gereken eylemler Sarmal panelinin Makinist sekmesinde, Onaylar başlığı altında görünür.`;
}

function kavramlar(o: BelgeOlgulari): string {
  const aileSatirlari = Object.entries(o.snf.aileler ?? {})
    .sort(([a], [b]) => a.localeCompare(b, "tr"))
    .map(([ad, ne]) => `| ${markdownKacis(ad)} | ${markdownKacis(ne)} |`);
  const sarmalKavramSatirlari = Object.entries(sarmalKavramSozlugu())
    .sort(([a], [b]) => a.localeCompare(b, "tr"))
    .map(([ad, g]) => `| \`${markdownKacis(ad)}\`${g.en ? ` · ${markdownKacis(g.en)}` : ""} | ${markdownKacis(g.nerede ?? "—")} | ${markdownKacis(g.dayanak)} |`);
  return `## Kaynak indeksi

| Aranan kavram | Tek kaynak | Okuma yüzü |
|---|---|---|
| Kanonik hüküm | \`yasa/kanon/\` içindeki sekiz dosya | \`${o.kanon.madde}\` madde; metin burada yinelenmez |
| Tip, alan, enum ve sarma | \`oz/siniflama/kayit.json\` | [tam Reference tablosu](oz/siniflama/kayit.md) |
| Tanı kimliği ve düzeyi | \`urun/cekirdek/src/tani-sicili.ts\` | ${o.hata} hata · ${o.uyari} uyarı · ${o.bilgi} bilgi |
| Araç metni | \`urun/cekirdek/src/mcp-metinleri.ts\` | ${o.arac} iki dilli MCP aracı |
| Karşılama kartı | \`urun/cekirdek/src/ogret.ts\` | \`sarmal ogret\` |
| Ajan çıktı dili | \`urun/cekirdek/src/dil-baglami.ts\` | Türkçe / İngilizce |

## Üretim omurgası

Katı rejimde zincir \`ÇalışmaAlanı → Auth → Proje[*] → Faz → Blok → Katman → AltKatman → Adım → üretir → Meyve → dosya\` biçimindedir. Faz zamanı, Blok işi, Katman teknolojiyi, AltKatman departmanı ve Adım akışı taşır. Esnek rejim yalnız gerekçeli istisnadır.

## Tip aileleri

| Aile | Canlı sınıflama açıklaması |
|---|---|
${aileSatirlari.join("\n")}

Alan ayrıntısı bu indekste kopyalanmaz; \`kayit.json\`dan üretilen Reference yüzüne gidilir.

## Sarmal'ın kendi kavramları

Aşağıdaki kavramlar Sarmal'ın kendi mimarisine aittir ve \`kavram\` aracıyla
sorgulanabilir. Tanımın kendisi burada değil, sözlüğün tek kaynağında yaşar;
bu bölüm o kaynaktan üretilir ve her kavramın kanonik dayanağını gösterir.

| Kavram | Nerede yaşar | Kanonik dayanak |
|---|---|---|
${sarmalKavramSatirlari.join("\n")}`;
}

function whatIs(o: BelgeOlgulari): string {
  return `## The problem

In a project that runs on AI agents, knowledge is scattered across three places: the plan is in the chat history, the decision is in the context of the previous session, and the truth is on the disk. The three move on without knowing of each other. The code runs ahead of the plan, work that is called done carries no evidence, the reason for a decision is forgotten, and the agent starts every session from zero. This flaw has nothing to do with the ability of the agent; the memory of the project is kept in forms that a machine cannot read. Markdown documents do not solve it either, because nothing measures whether a document contradicts reality; a document is right on the day it is written and goes stale in silence.

## The approach

Sarmal puts intent in front of the code, not in its place. Plan, rule, decision and status are written in one source format, in \`.sar\` files; these files are sentences of a language, not free text. The engine reads the source, builds a graph and compares the graph with reality on every save: does the declared file exist on the disk, does work that looks closed carry evidence, is the id that is referred to defined, is the folder that was created declared, did a step start before the step it depends on was finished. A difference appears as a diagnostic, and the weight of the diagnostic is written in the canon. The editor extension shows these diagnostics in its panel, the command line gives the same verdict, and the MCP server opens the same graph to the agent. All three faces are derived from the same source, so no second truth comes into being.

Sarmal is not a programming language that replaces source code, and it generates no code. It does not compete with version control: Git keeps the history of the line, Sarmal keeps the meaning of the same change at the level of the plan. It does not compete with an issue tracker: it keeps no list of tasks, it measures whether the work agrees with what was declared.

## Four axes

A plan is written on four axes, and the strict production backbone is the chain \`Workspace → Project → Phase → Block → Layer → Sublayer → Step → produces → Fruit → file\`. A Phase is time and names a season or a ring. A Block is work; a Block carries a single identity and is wrapped in the body of the Phase it lives in, because every Phase lives in its own numbered file in the phase folder. A Layer is technology and is tied to a Team or a Technology; a Sublayer is the subject module inside that technology. A Step is flow and the smallest unit of execution: it declares its task, its acceptance criteria, its boundary, the decision it rests on and the Fruit it produces; its dependency is written only with the \`dependsOn\` edge and only from Step to Step. A Fruit is a delivery and, for the kinds that require a file, carries a path that resolves on the disk. Everything outside this chain (decisions, rules, contracts, agents, reminders, status records) is a node in the same graph, and Steps are tied to them by edges. The flexible mode is a deliberate exception; its reason is written down.

## The gate

Sarmal's own discipline comes from two separations. The first is that the producer and the auditor are separate: the hand that does a Step cannot accept it, the acceptance criteria are measured independently, and a numerical claim is not accepted before it is measured. The second is the demand for evidence: when a Step closes it needs a run record and a delivery edge; a closing without evidence appears as a diagnostic. The canon has ${o.kanon.madde} articles and lives only in the eight sections under \`yasa/kanon/\`; every article has an enforcement paragraph, and that paragraph says which diagnostic makes the machine enforce the article. The diagnostic register carries ${o.hata} errors, ${o.uyari} warnings and ${o.bilgi} infos: an error blocks, a warning passes locally but is red in continuous integration, an info only shows. An article that the canon claims and the engine does not enforce is a debt, and that debt too lives in the plan as a Step.

On the side of the agent the gate is the mechanism called ŞEF, the conductor. It gathers the briefing of a Step, hands it to the agent, holds the returned output against the contract and sets the seal; the agent does not change the plan directly, it only moves the status of the Step forward through the single writing gate. So the work of an agent always stays tied to a Step, that Step to a Block and the Block to a season.

## The limits

With a canon of ${o.kanon.madde} articles Sarmal is a heavy language and does not hide it; its value is felt in the third week, when you look for the reason of a decision or when drift is caught. Its sweet spot is projects that live long, are run by few people, are dense with decisions and have most of the work done by agents; the monorepos of large teams have mature tools, and there Sarmal would be a second source of truth. The language has two spellings: a \`.sar\` file can be written in Turkish or in English, both spellings build the same tree, and every file keeps its own language. The language of the canon and of the Sarmal repository itself is Turkish.

Sarmal is open under Apache-2.0. There is a separate closed product that is managed with Sarmal; the documents of the open language do not carry the content of that product. This separation does not keep the open language from covering the ability to write your own agent: Agent, Skill, Trigger and \`sef\` are the open tool chain.`;
}

function roles(): string {
  return `## Authority and product boundary

The Founder decides the canonical direction and the boundary between the open and the closed product. The Producer produces the product and the evidence inside the briefing it was given; the Controller measures the acceptance criteria independently. ŞEF, the conductor, chooses the work, builds the briefing of the Step and carries the Agent · Skill · Trigger context to the \`sef\` face. No role can change a canonical provision on a Markdown face.

Sarmal is an open language under the Apache-2.0 license. There is a separate closed product that is managed with Sarmal; the role map states only its boundary, not its content. Actions that need the approval of the user appear in the Driver tab of the Sarmal panel, under the heading Approvals.`;
}

function concepts(o: BelgeOlgulari): string {
  const en = (bolum: "aileAdi" | "aileNe", anahtar: string, turkce: string): string => sozlukDuzYazisi(bolum, anahtar, turkce, "en", "ceviri");
  const familyRows = Object.keys(o.snf.aileler ?? {})
    .map((ad) => ({ ad: en("aileAdi", ad, ad), ne: en("aileNe", ad, o.snf.aileler?.[ad] ?? "") }))
    .sort((a, b) => a.ad.localeCompare(b.ad, "en"))
    .map(({ ad, ne }) => `| ${markdownKacis(ad)} | ${markdownKacis(ne)} |`);
  const conceptRows = Object.entries(sarmalKavramSozlugu())
    .sort(([a], [b]) => a.localeCompare(b, "tr"))
    .map(([ad, g]) => `| ${g.en ? `${markdownKacis(g.en)} · ` : ""}\`${markdownKacis(ad)}\` | ${markdownKacis(g.neredeEn ?? g.nerede ?? "—")} | ${markdownKacis(g.dayanakEn ?? g.dayanak)} |`);
  return `## Source index

| What you look for | Single source | Reading face |
|---|---|---|
| Canonical provision | the eight files in \`yasa/kanon/\` | \`${o.kanon.madde}\` articles; the text is not repeated here |
| Type, field, enum and wrapping | \`oz/siniflama/kayit.json\` | [the full reference table](oz/siniflama/kayit.md), in Turkish |
| Diagnostic id and level | \`urun/cekirdek/src/tani-sicili.ts\` | ${o.hata} errors · ${o.uyari} warnings · ${o.bilgi} infos |
| Tool text | \`urun/cekirdek/src/mcp-metinleri.ts\` | ${o.arac} MCP tools in two languages |
| Welcome card | \`urun/cekirdek/src/ogret.ts\` | \`sarmal teach\` |
| Output language for agents | \`urun/cekirdek/src/dil-baglami.ts\` | Turkish / English |

## Production backbone

In strict mode the chain is \`Workspace → Auth → Project[*] → Phase → Block → Layer → Sublayer → Step → produces → Fruit → file\`. A Phase carries time, a Block work, a Layer technology, a Sublayer the department and a Step the flow. The flexible mode is only an exception with a written reason.

## Type families

| Family | What it holds |
|---|---|
${familyRows.join("\n")}

The fields are not copied into this index; they are in the reference face generated from \`kayit.json\`, and the MCP tool \`siniflama\` explains every type in English.

## Sarmal's own concepts

The concepts below belong to Sarmal's own architecture and can be looked up with the
\`kavram\` tool. The definition itself does not live here but in the single source of the
dictionary; this section is generated from that source and shows the canonical basis of
every concept.

| Concept | Where it lives | Canonical basis |
|---|---|---|
${conceptRows.join("\n")}`;
}

function cekirdekReadme(o: BelgeOlgulari): string {
  return `## Geliştirme yüzü

Çekirdek; belirteçleme, ayrıştırma, doğrulama, proje denetimi, nötr graf, belge üretimi ve ${o.arac} MCP aracının çalışma mantığını taşır. Kanonik hükmün evi bu dizin değil, üst kökteki \`yasa/kanon/\` sekizlisidir.

\`npm run tip-denetle\` TypeScript kapısını, \`npm test\` çekirdek süitini çalıştırır. Üst kökü denetlemek için \`node src/sarmal.ts denetle ../..\`, kalıcı belge yüzlerini tazelemek için \`node src/sarmal.ts belge-yuzleri-uret ../..\` kullanılır.

Belge üretim yolu iki parçalıdır. \`belgele.ts\` tekil \`.sar\` kaynağını Markdown'a yansıtır; \`belge-yuzleri.ts\` README, indeks ve Diátaxis bölgelerini canlı kanon, sınıflama ve sicilden üretir. \`siniflama.ts\` ise ${o.snf.widgetTipleri.length} tipin tam alan tablosunu ayrı Reference yüzünde kurar.`;
}

function eklentiReadme(o: BelgeOlgulari): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Görev: eklentiyi çalıştırıp bir çalışma alanını denetlemek

1. \`cd urun/eklenti && npm install\` ile geliştirme bağımlılıklarını kurun.
2. \`npm run build\` ile eklenti tip kapısını çalıştırın.
3. Editörde depo kökünü (F5 yapılandırması \`.vscode/launch.json\` dosyasındadır) ya da \`urun/eklenti\` dizinini açıp geliştirme ana bilgisayarını başlatın.
4. Bir \`.sar\` dosyası açın; bulguları Sarmal panelinin Sinyaller sekmesinde, hatırlatıcıları Makinist sekmesinde izleyin.
5. Onay gerektiren bir eylemi Makinist sekmesindeki **Onaylar** başlığından değerlendirin.

Eklenti manifesti ve karşılama yüzü Türkçe/İngilizce haneler taşır. Tanı metinlerinin ${sayiIyelik(o.ikiDilliTani)} ve ${o.arac} MCP aracının açıklamaları da iki dillidir. Yeni tanı dağılımı ${o.hata} hata, ${o.uyari} uyarı ve ${o.bilgi} bilgidir; sabit yönlendirme matrisi ${o.problems}/${o.hatirlaticilar}/${o.bildirimler} olarak ölçülür.

Sarmal Apache-2.0 lisanslıdır. Lisans bildirimi [LICENSE.md](LICENSE.md) dosyasındadır.`;
}

function rehberDil(): string {
  return `<!-- SARMAL:ADIM-ZINCIRI:CALISTIRILABILIR -->
## Çalışan ilk zincir

1. \`ilk_proje_anadizin.sar\` dosyasını oluşturun ve \`sarmal ogret\` kartındaki anadizin örneğini kopyalayın.
2. \`is/plan/faz/1_ilk_surum.sar\` dosyasını oluşturup aynı karttaki katı zinciri kopyalayın; her Faz faz klasöründe sıra önekli kendi dosyasında yaşar.
3. Kökten \`sarmal denetle .\` komutunu çalıştırın.
4. Tanı varsa öneriyi kaynağa uygulayın ve aynı komutu yeniden çalıştırın.

\`sarmal ogret\` örneği, Faz → Blok → Katman → AltKatman → Adım zincirinin ayrıştırılıp denetlendiği tek kaynaklı çalıştırılabilir karttır. Katı rejimde hiçbir kademe atlanmaz.`;
}

function rehberDenetim(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Görev: tanıyı doğru okuma yüzünde kapatmak

1. Çalışma alanı kökünde \`sarmal denetle .\` çalıştırın.
2. Sarmal panelinin Sinyaller sekmesini açın: Dur, Dikkat ve Bilgi kayıtları orada listelenir. Sonraki işlere uzanan bağlar Makinist sekmesinde Hatırlatıcılar altındadır.
3. Tanının gösterdiği kaynak satırını ve öneriyi izleyerek \`.sar\` kaynağını düzeltin.
4. Aynı komutu yeniden çalıştırın; ilgili kimliğin kaybolduğunu ölçün.`;
}

function rehberOkuma(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Görev: bir kaynağın insan yüzünü üretmek

1. Geçerli bir \`.sar\` kaynak dosyası seçin.
2. \`sarmal belge kaynak.sar --yaz cikti.md\` komutunu çalıştırın.
3. Çıktının kaynak düğümlerini ve belge bloklarını taşıdığını okuyun.
4. Kaynağı değiştirmeden komutu yeniden çalıştırıp çıktının aynı kaldığını doğrulayın.

Markdown türevi hüküm kaynağı değildir. Değişikliği her zaman seçtiğiniz \`.sar\` dosyasında yapın ve çıktıyı yeniden üretin.`;
}

function rehberOgrenim(): string {
  return `<!-- SARMAL:ADIM-ZINCIRI:CALISTIRILABILIR -->
## Öğretim zincirini çalıştırmak

1. Terminalde \`sarmal ogret\` çalıştırın.
2. Karttaki iki dosyayı belirtilen konumlara kopyalayın.
3. \`sarmal denetle .\` ile örneği doğrulayın.
4. Bir tanının \`bkz\` işaretçisi varsa \`ogreti/ogrenme/\` rafındaki ilgili Beceri kaynağını okuyun ve yeniden denetleyin.

Karşılama kartı sınıflama, koni alanları ve zorunlu kenarlardan üretilir; Türkçe ve İngilizce aynı yapı kaynağını kullanır.`;
}

function rehberBicim(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Görev: kaynağı kanonik biçime getirmek

1. Biçimlenecek \`.sar\` dosyasını kaydedin.
2. Editörde “Belgeyi Biçimlendir” eylemini çalıştırın; araç kullanan etmen aynı çekirdeğe \`bicimle\` MCP aracıyla ulaşır.
3. \`sarmal dosya.sar\` ile tek dosya söz dizimini doğrulayın.
4. Kökten \`sarmal denetle .\` çalıştırıp biçim değişikliğinin anlam grafını bozmadığını ölçün.

Biçimleyici hüküm üretmez; DIL-2 şekil sözleşmesini uygular. Katı plan örnekleri Faz → Blok → Katman → AltKatman → Adım sırasını korur.`;
}

function rehberGezinme(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Görev: bir kimliğin tanımına ve etkisine gitmek

1. Aranan kanonik KOD'u seçin.
2. \`sarmal gezin KOD .\` ile tanımı ve başvuruları bulun.
3. \`sarmal etki KOD .\` ile aşağı akış etkisini okuyun.
4. Değişiklikten sonra \`sarmal denetle .\` çalıştırıp kırık başvuru kalmadığını doğrulayın.

Gezinme dosya adına değil çözülen KOD grafına dayanır. Plan omurgası Faz → Blok → Katman → AltKatman → Adım; teslim bağı ise Adım → üretir → Meyve → dosya yönündedir.`;
}

// ── Tanıtım sayfalarının İngilizcesi: aynı görev, aynı adımlar. / The English walkthrough pages: same tasks, same steps. ──

function guideLanguage(): string {
  return `<!-- SARMAL:ADIM-ZINCIRI:CALISTIRILABILIR -->
## Your first working chain

1. Create the file \`my_project_main.sar\` and copy the root file example from the \`sarmal teach\` card into it.
2. Create \`work/plan/phase/1_first_release.sar\` and copy the strict chain from the same card; every Phase lives in its own numbered file in the phase folder.
3. Run \`sarmal check .\` from the root.
4. If there is a diagnostic, apply its suggestion to the source and run the same command again.

The \`sarmal teach\` example is a card you can run: the chain Phase → Block → Layer → Sublayer → Step in it is parsed and checked. In strict mode no level is skipped.`;
}

function guideChecks(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Task: close a diagnostic in the right place

1. Run \`sarmal check .\` in the root of the workspace.
2. Open the Signals tab of the Sarmal panel: Stop, Caution and Info are listed there. Links to later work are under Reminders in the Driver tab.
3. Follow the source line and the suggestion of the diagnostic and correct the \`.sar\` source.
4. Run the same command again and see that the diagnostic is gone.`;
}

function guideReading(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Task: turn a source file into a page for people

1. Choose a valid \`.sar\` source file.
2. Run \`sarmal document source.sar --write output.md\`.
3. Read the output: it carries the nodes and the document blocks of the source.
4. Run the command again without changing the source and see that the output stays the same.

The Markdown page is derived; it never decides anything. Make every change in the \`.sar\` file you chose and produce the page again.`;
}

function guideLearning(): string {
  return `<!-- SARMAL:ADIM-ZINCIRI:CALISTIRILABILIR -->
## Run the learning chain

1. Run \`sarmal teach\` in the terminal.
2. Copy the two files on the card to the places it names.
3. Check the example with \`sarmal check .\`.
4. If a diagnostic points to a Skill, read that Skill on the learning shelf and check again.

The welcome card is built from the taxonomy, the cone fields and the required edges; Turkish and English use the same source.`;
}

function guideFormatting(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Task: bring a source into the canonical format

1. Save the \`.sar\` file you want to format.
2. Run “Format Document” in the editor; an agent with tools reaches the same formatter through the MCP tool \`bicimle\`.
3. Check the syntax of a single file with \`sarmal file.sar\`.
4. Run \`sarmal check .\` from the root and see that formatting did not change the meaning of the graph.

The formatter decides nothing about content; it only applies the shape defined in DIL-2. Strict plans keep the order Phase → Block → Layer → Sublayer → Step.`;
}

function guideNavigation(): string {
  return `<!-- SARMAL:GOREV:TAM -->
## Task: go to the definition of an id and see its impact

1. Choose the id you are looking for.
2. Find its definition and its references with \`sarmal find ID .\`.
3. Read what it affects with \`sarmal impact ID .\`.
4. After a change, run \`sarmal check .\` and see that no reference is broken.

Navigation rests on the graph of resolved ids, not on file names. The backbone of the plan is Phase → Block → Layer → Sublayer → Step; a delivery goes Step → produces → Fruit → file.`;
}

function dosyalariBul(kok: string, goreli = ""): string[] {
  const dizin = join(kok, goreli);
  const sonuc: string[] = [];
  for (const girdi of readdirSync(dizin, { withFileTypes: true })) {
    const yol = goreli ? `${goreli}/${girdi.name}` : girdi.name;
    if (girdi.isDirectory()) sonuc.push(...dosyalariBul(kok, yol));
    else sonuc.push(yol);
  }
  return sonuc.sort((a, b) => a.localeCompare(b, "tr"));
}

function ornekOku(kok: string): string {
  const dosyalar = dosyalariBul(join(kok, "ogreti", "ornek")).filter((ad) => ad !== "OKU.md");
  return `## Örnek dizini

Bu raf, doğru ve bilerek hatalı örnekleri birlikte taşır. Bilerek hatalı sekiz dosya öğretim fikstürüdür; üretici onları onarmaz. Her örneğin beklenen sonucu dosyanın kendi açıklamasından ve denetim süitinden okunur.

${dosyalar.map((ad) => `- [\`${ad}\`](${ad})`).join("\n")}

Bir örneği sınamak için kökten \`sarmal ogreti/ornek/dosya.sar\` kullanın; bütün çalışma alanı kapısı için \`sarmal denetle .\` çalıştırın.`;
}

function sablonOku(kok: string): string {
  const dosyalar = readdirSync(join(kok, "ogreti", "sablon"))
    .filter((ad) => ad.endsWith(".sar"))
    .sort((a, b) => a.localeCompare(b, "tr"));
  return `<!-- SARMAL:GOREV:TAM -->
## Görev: kanonik bir şablonla başlamak

1. \`sarmal başla\` komutuyla kullanılabilir türleri görün.
2. \`sarmal başla proje\` gibi bir çağrıyla seçilen şablonu alın.
3. Yer tutucuları gerçek niyet, kimlik ve sınırlarla doldurun.
4. Kaynağı uygun rafa kaydedip \`sarmal denetle .\` çalıştırın.

Şablon kaynakları (${dosyalar.length}):

${dosyalar.map((ad) => `- [\`${ad}\`](${ad})`).join("\n")}

Katı proje planı Faz → Blok → Katman → AltKatman → Adım zincirini izler. Kendi etmenini yazma yeteneği açıktır; \`etmen.sar\` Etmen · Beceri · Tetikleyici bağlamına, \`sef\` ise Adım konisine bağlanır.`;
}

function yuzIcerigi(hedef: BelgeYuzuHedefi, o: BelgeOlgulari): { baslik: string; giris: string; govde: string } {
  switch (hedef.kimlik) {
    case "KOK-README-TR": return { baslik: "Sarmal", giris: "Bu kısa giriş elle korunur; aşağıdaki ürün özeti kanonik kaynaklardan üretilir.", govde: kokReadme(o) };
    case "KOK-README-EN": return { baslik: "Sarmal", giris: "This short introduction is manually preserved; the product summary below is generated from canonical sources.", govde: kokReadmeEn(o) };
    case "KOK-NEDIR": return { baslik: "Sarmal nedir?", giris: "Bu giriş elle korunur; kavramsal açıklama kanonik omurgadan üretilir.", govde: nedir(o) };
    case "KOK-KAVRAMLAR": return { baslik: "Kavramlar", giris: "Bu giriş elle korunur; aşağıdaki gezinme indeksi canlı kaynaklardan üretilir.", govde: kavramlar(o) };
    case "KOK-ROLLER": return { baslik: "Rol haritası", giris: "Bu giriş elle korunur; rol ve ürün sınırı bağlayıcı karardan üretilir.", govde: roller() };
    case "KOK-NEDIR-EN": return { baslik: "What is Sarmal?", giris: "This introduction is kept by hand; the explanation below is generated from the canonical backbone.", govde: whatIs(o) };
    case "KOK-KAVRAMLAR-EN": return { baslik: "Concepts", giris: "This introduction is kept by hand; the index below is generated from the live sources.", govde: concepts(o) };
    case "KOK-ROLLER-EN": return { baslik: "Role map", giris: "This introduction is kept by hand; the roles and the product boundary are generated from the binding decision.", govde: roles() };
    case "CEKIRDEK-README": return { baslik: "Sarmal çekirdeği", giris: "Bu geliştirme girişi elle korunur; komut ve kaynak özeti canlı koddan üretilir.", govde: cekirdekReadme(o) };
    case "EKLENTI-README": return { baslik: "Sarmal eklentisi", giris: "Bu kullanım girişi elle korunur; görev adımları manifest ve canlı sicilden üretilir.", govde: eklentiReadme(o) };
    case "REHBER-DIL": return { baslik: "Dil — ilk çalışan zincir", giris: "Küçük bir plan yazın, denetimi çalıştırın ve Sarmal'ın cevabını görün. Birkaç dakika sürer.", govde: rehberDil() };
    case "REHBER-DENETIM": return { baslik: "Canlı denetim", giris: "Sarmal planınızı siz yazarken denetler. Bu sayfa her tür bulgunun nerede göründüğünü anlatır.", govde: rehberDenetim() };
    case "REHBER-OKUMA": return { baslik: "Okuma yüzü", giris: "Bir plan kitap gibi okunabilir. Bu sayfa bir kaynak dosyayı herkesin okuyabileceği bir sayfaya çevirir.", govde: rehberOkuma() };
    case "REHBER-OGRENIM": return { baslik: "Öğrenim", giris: "Sarmal kendini öğretir: karttaki her örnek çalıştırılıp denetlenebilir.", govde: rehberOgrenim() };
    case "REHBER-BICIM": return { baslik: "Biçimlendirici", giris: "Tek komut her dosyaya aynı düzeni verir; hiçbir şeyi elle hizalamanız gerekmez.", govde: rehberBicim() };
    case "REHBER-GEZINME": return { baslik: "Gezinme ve etki", giris: "Her düğümün bir kimliği vardır. Onunla herhangi bir tanıma atlar, bir değişikliğin nelere dokunacağını görürsünüz.", govde: rehberGezinme() };
    case "REHBER-DIL-EN": return { baslik: "The language: your first working chain", giris: "Write a small plan, run the check and see Sarmal answer. It takes a few minutes.", govde: guideLanguage() };
    case "REHBER-DENETIM-EN": return { baslik: "Live checks", giris: "Sarmal checks your plan while you write. This page shows where each kind of finding appears.", govde: guideChecks() };
    case "REHBER-OKUMA-EN": return { baslik: "Reading a plan", giris: "A plan can be read like a book. This page turns a source file into a page anyone can read.", govde: guideReading() };
    case "REHBER-OGRENIM-EN": return { baslik: "Learning", giris: "Sarmal teaches itself: every example on the card can be run and checked.", govde: guideLearning() };
    case "REHBER-BICIM-EN": return { baslik: "The formatter", giris: "One command gives every file the same layout, so you never have to align anything by hand.", govde: guideFormatting() };
    case "REHBER-GEZINME-EN": return { baslik: "Navigation and impact", giris: "Every node has an id. With it you can jump to any definition and see what a change would touch.", govde: guideNavigation() };
    case "ORNEK-OKU": return { baslik: "Örnekler", giris: "Bu giriş elle korunur; dosya indeksi çalışma ağacından üretilir.", govde: ornekOku(o.kok) };
    case "SABLON-OKU": return { baslik: "Şablonlar", giris: "Bu giriş elle korunur; tür indeksi şablon kaynaklarından üretilir.", govde: sablonOku(o.kok) };
    default: throw new Error(`Belge yüzü için üretici yok: ${hedef.kimlik}`);
  }
}

function siniflamaYuzuUygula(mevcut: string | undefined, snf: Siniflama): string {
  const blok = taksonomiMd(snf);
  if (mevcut?.includes(ELLE_BAS) && mevcut.includes(ELLE_SON)) return taksonomiBlokUygula(mevcut, blok);
  return [
    ELLE_BAS,
    "# Sınıflama — tip ve alan Reference yüzü",
    "",
    "Bu giriş elle korunur. Makine envanteri yalnız `oz/siniflama/kayit.json` kaynağından üretilir.",
    ELLE_SON,
    "",
    blok,
    "",
  ].join("\n");
}

export function belgeYuzleriniUret(kokYolu: string): BelgeYuzuSonucu {
  const kok = resolve(kokYolu);
  const o = olgulariOlc(kok);
  const degisen: string[] = [];
  const degismeyen: string[] = [];
  for (const hedef of BELGE_YUZU_HEDEFLERI) {
    const tamYol = join(kok, hedef.yol);
    const mevcut = existsSync(tamYol) ? readFileSync(tamYol, "utf8") : undefined;
    const yeni = hedef.kimlik === "SNF-REFERENCE"
      ? siniflamaYuzuUygula(mevcut, o.snf)
      : (() => {
          const icerik = yuzIcerigi(hedef, o);
          return belgeBolgesiUygula(mevcut, hedef, icerik.baslik, icerik.giris, icerik.govde);
        })();
    const liste = yeni === mevcut ? degismeyen : degisen;
    liste.push(hedef.yol);
    if (yeni !== mevcut) {
      mkdirSync(dirname(tamYol), { recursive: true });
      writeFileSync(tamYol, yeni, "utf8");
    }
  }
  return {
    degisen, degismeyen, kanonMaddesi: o.kanon.madde, aracSayisi: o.arac,
    kanonSayimiBulgusu: kanonSayimiBulgusu(o.kanon.sayim),
    taniKumesiBulgusu: taniKumesiSayimiBulgusu(taniKumesiniOlc(o.snf).sayim),
    yonlendirmeBulgusu: yonlendirmeBulgusu(o.matrisSapmalari),
  };
}
