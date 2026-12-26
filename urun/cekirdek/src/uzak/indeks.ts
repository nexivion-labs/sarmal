// ═══════════════════════════════════════════════════════════════════════════
// uzak/indeks.ts — uzak MCP sunucusunun ön-hesaplı indeksi: biçim ve okuyucu
//
//   Cloudflare Workers'ın ücretsiz planı istek başına 10 ms CPU verir; motoru
//   her istekte bütün depo üzerinde koşturmak buna sığmaz. Bu yüzden depoya
//   bağlı araçların cevapları `main`'e her itişte GitHub Actions'ta bir kez
//   üretilir (indeks-uret.ts) ve sunucu yalnız ilgili küçük parçayı okur.
//
//   Paket düzeni (kök: dist/uzak-paket/):
//     meta.json                  { surum, depo, islem, zaman, kova }
//     tek.json                   tek cevaplı araçlar: graf özeti · karne · iskelet · boş argüman cevapları
//     indeks/<arac>/<kova>.json  { anahtar: sonuç } — gezin · etki · sef · denetle
//     en/tek.json · indeks/en/<arac>/<kova>.json   aynı cevapların İngilizcesi / the same answers in English
//     indeks/graf/<kova>.json    { kök: [düğüm bit dizisi (base64), iskelet] }
//     sicak/graf-dugumler.json   graf düğüm parçaları (sıralı, hazır biçimlenmiş)
//     sicak/bul.json             { n, s: [[önek, alan, değer, küçükDeğer, ...], ...] }
//     kanon/…                    motorun canlı araçlar için okuduğu kanon dosyaları
//
//   Okuyucu platformdan bağımsızdır: dosyayı kabuk okur (Workers'ta /bundle,
//   Node'da disk). Çıktılar motorun bugünkü araç çıktısıyla bayt bayt aynıdır;
//   sınama (sinama/uzak-sunucu.test.ts) bunu her anahtar için denetler.
// ═══════════════════════════════════════════════════════════════════════════

import { toLower, type Lang } from "../vocabulary.ts";

/** Paket biçimi değişirse artar; okuyucu tanımadığı sürümü reddeder. */
export const INDEKS_SURUMU = 2;   // 2: iki dilli cevaplar / answers in both languages
/** Anahtarlı araçların parça (kova) sayısı. */
export const KOVA_SAYISI = 64;
/** graf iskeletinde düğüm listesinin yerini tutan işaret. */
export const DUGUM_ISARETI = "@@DUGUMLER@@";
/**
 * graf { kok } cevabının bir sayfasındaki düğüm metninin bayt bütçesi. Büyük
 * köklerin tam cevabı megabaytlara çıkar (PRJ-SARMAL ≈ 1,25 MB) ve ücretsiz
 * plandaki 10 ms CPU sınırını aşar; Connectors dizini de makul boyutlu cevap
 * ister. Bütçeye sığan kök motorla bayt bayt aynı döner, aşan kök sayfalanır.
 */
export const GRAF_SAYFA_BAYTI = 64 * 1024;
/** bul aracının gösterdiği en çok sonuç; motordaki SONUC_SINIRI ile aynı. */
export const BUL_SINIRI = 50;

export interface IndeksMeta {
  readonly surum: number;
  /** İndekslenen depo, "sahip/depo". */
  readonly depo: string;
  /** İndeksin üretildiği işleme kimliği. */
  readonly islem: string;
  /** Üretim zamanı (ISO 8601, UTC). */
  readonly zaman: string;
  readonly kova: number;
  /** Deponun dili; Türkçe depoda alan yoktur. / Language of the repository, absent when it is Turkish. */
  readonly names?: Lang;
}

/** Bir dilin cevaplarının klasör öneki; Türkçe cevaplar eski yerindedir. / Folder prefix of a language; the Turkish answers stay where they were. */
export const languageFolder = (lang: Lang): string => (lang === "tr" ? "" : `${lang}/`);

/** Bir araç cevabının `result` alanı. */
export interface AracSonucu {
  content: Array<{ type: "text"; text: string }>;
  isError: boolean;
  structuredContent?: unknown;
}

/** Dosyayı paket kökünden okur; yoksa undefined. */
export interface IndeksKaynagi {
  oku(yol: string): string | undefined;
}

/**
 * Anahtarın kovası: FNV-1a (32 bit), UTF-16 birimleri üzerinden. Üretici ve
 * okuyucu aynı işlevi kullanır; kripto gerekmez, Workers'ta da eşzamanlıdır.
 */
export function kovaAdi(anahtar: string, kova = KOVA_SAYISI): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < anahtar.length; i++) {
    h ^= anahtar.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % kova).toString(36);
}

/** Motorun bul aracındaki küçük harf çevirisi: deponun dilinin kuralıyla. / Lower case by the rule of the repository's language. */
export const kucuk = (s: string, names: Lang = "tr"): string => toLower(s, names);

/** Kovası tutulan en çok parça; aşılınca en eski parça bırakılır. */
const ONBELLEK_SINIRI = 48;

const metin = (text: string, isError: boolean): AracSonucu => ({ content: [{ type: "text", text }], isError });

/** İndeksten cevap veren araçlar. Geri kalanlar canlı koşar ya da kapalıdır. */
export const INDEKSLI_ARACLAR = new Set(["gezin", "etki", "sef", "graf", "karne", "iskelet", "bul", "denetle"]);

export class IndeksOkuyucu {
  readonly meta: IndeksMeta;
  private readonly kaynak: IndeksKaynagi;
  private readonly kovalar = new Map<string, Record<string, unknown>>();
  private readonly tekCevaplar = new Map<Lang, Record<string, AracSonucu>>();
  private grafDugumleri?: string[];
  private bulTablosu?: { n: number; s: string[][] };
  /** graf sayfa bütçesi; sınama küçük bir değerle sayfalamayı ölçer. */
  private readonly grafSayfaBayti: number;

  constructor(kaynak: IndeksKaynagi, secenek: { grafSayfaBayti?: number } = {}) {
    this.kaynak = kaynak;
    this.grafSayfaBayti = secenek.grafSayfaBayti ?? GRAF_SAYFA_BAYTI;
    const ham = kaynak.oku("meta.json");
    if (ham === undefined) throw new Error("✖ Uzak indeks bulunamadı (meta.json yok). Önce indeksi üret: node src/uzak/indeks-uret.ts");
    const meta = JSON.parse(ham) as IndeksMeta;
    if (meta.surum !== INDEKS_SURUMU) throw new Error(`✖ Uzak indeksin sürümü ${meta.surum}, bu sunucu ${INDEKS_SURUMU} bekliyor. İndeksi yeniden üret.`);
    this.meta = meta;
  }

  /** Ayrıştırması pahalı iki tabloyu şimdi yükler; Workers'ta global kapsamda bir kez çağrılır. */
  isit(): void {
    this.dugumler();
    this.bul0();
  }

  /** Cevabın sonuna eklenen indeks satırı: ajan verinin hangi işlemeden geldiğini görür. */
  notu(lang: Lang = "tr"): string {
    return `📇 ${lang === "en" ? "Remote index" : "Uzak indeks"}: ${this.meta.depo} @ ${this.meta.islem.slice(0, 7)} · ${this.meta.zaman}`;
  }

  private json<T>(yol: string): T | undefined {
    const ham = this.kaynak.oku(yol);
    return ham === undefined ? undefined : (JSON.parse(ham) as T);
  }

  private tek(lang: Lang): Record<string, AracSonucu> {
    let answers = this.tekCevaplar.get(lang);
    if (!answers) this.tekCevaplar.set(lang, answers = this.json<Record<string, AracSonucu>>(`${languageFolder(lang)}tek.json`) ?? {});
    return answers;
  }

  private dugumler(): string[] {
    this.grafDugumleri ??= this.json<string[]>("sicak/graf-dugumler.json") ?? [];
    return this.grafDugumleri;
  }

  private bul0(): { n: number; s: string[][] } {
    this.bulTablosu ??= this.json<{ n: number; s: string[][] }>("sicak/bul.json") ?? { n: 0, s: [] };
    return this.bulTablosu;
  }

  private kovadan<T>(arac: string, anahtar: string): T | undefined {
    const ad = `${arac}/${kovaAdi(anahtar, this.meta.kova)}`;
    let kova = this.kovalar.get(ad);
    if (!kova) {
      kova = this.json<Record<string, unknown>>(`indeks/${ad}.json`) ?? {};
      if (this.kovalar.size >= ONBELLEK_SINIRI) this.kovalar.delete(this.kovalar.keys().next().value!);
      this.kovalar.set(ad, kova);
    }
    return Object.prototype.hasOwnProperty.call(kova, anahtar) ? (kova[anahtar] as T) : undefined;
  }

  /** `dizin` yalnız deponun kökü olabilir: verilmez, "." ya da "sahip/depo". */
  private dizinGecerli(ham: unknown): boolean {
    if (ham === undefined || ham === null) return true;
    if (typeof ham !== "string") return false;
    const d = ham.trim().replace(/\/+$/, "");
    return d === "" || d === "." || d.toLowerCase() === this.meta.depo.toLowerCase();
  }

  private get commit(): string { return `${this.meta.depo} @ ${this.meta.islem.slice(0, 7)}`; }

  private yokMetni(arac: string, alan: string, deger: string, lang: Lang): AracSonucu {
    return metin(lang === "en"
      ? `✖ ${arac}: '${deger}' is not in the remote index (${this.commit}). Look up the ${alan} value with bul { metin }; the index knows only the nodes of this commit.`
      : `✖ ${arac}: '${deger}' uzak indekste yok (${this.commit}). ${alan} değerini bul { metin } ile ara; indeks yalnız bu işlemedeki düğümleri bilir.`, true);
  }

  /**
   * İndeksli bir aracı cevaplar. Araç indeksli değilse ya da canlı koşması
   * gerekiyorsa (denetle'ye kaynak verildiyse) undefined döner.
   */
  cagir(ad: string, arg: Record<string, unknown>, lang: Lang = "tr"): AracSonucu | undefined {
    const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
    if (!INDEKSLI_ARACLAR.has(ad)) return undefined;
    if (ad === "denetle") return typeof arg.kaynak === "string" || typeof arg.yol !== "string" ? undefined : this.denetle(arg.yol, arg.agac === true, lang);
    if (!this.dizinGecerli(arg.dizin)) {
      return metin(y(`✖ Uzak indeks yalnız ${this.meta.depo} deposunun kökünü sunar. dizin alanını verme ya da "${this.meta.depo}" ver.`,
        `✖ The remote index serves only the root of the ${this.meta.depo} repository. Leave dizin out or pass "${this.meta.depo}".`), true);
    }
    const anahtarli = (alan: string, arac: string): AracSonucu => {
      const deger = typeof arg[alan] === "string" ? (arg[alan] as string) : "";
      if (!deger) return this.tek(lang)[`bos/${arac}`] ?? metin(y(`✖ ${arac}: '${alan}' argümanı gerekli.`, `✖ ${arac}: the '${alan}' argument is required.`), true);
      return this.kovadan<AracSonucu>(`${languageFolder(lang)}${arac}`, deger) ?? this.yokMetni(arac, alan, deger, lang);
    };
    switch (ad) {
      case "gezin": return anahtarli("kod", "gezin");
      case "etki": return anahtarli("kod", "etki");
      case "sef": return anahtarli("adim", "sef");
      case "karne": return this.tek(lang).karne;
      case "iskelet": {
        const s = this.tek(lang).iskelet;
        // Eksik üretilmiş indeks çökme değil, anlaşılır bir hata verir.
        if (!s) return metin(y(`✖ iskelet: uzak indekste iskelet cevabı yok (${this.commit}). İndeks eksik üretilmiş; yeniden üretilmesi gerekir.`,
          `✖ iskelet: the remote index has no answer for it (${this.commit}). The index is incomplete and must be generated again.`), true);
        if (arg.uret !== true) return s;
        const ek = y("ℹ️ Uzak kip salt okunurdur; iskelet yalnız önizleme olarak gösterildi, hiçbir dosya yazılmadı.\n\n",
          "ℹ️ The remote mode is read-only; the skeleton is only a preview, no file was written.\n\n");
        const [ilk, ...kalan] = s.content;
        return { ...s, content: [{ type: "text", text: ek + (ilk?.text ?? "") }, ...kalan] };
      }
      case "graf": return typeof arg.kok === "string" ? this.graf(arg.kok, arg.sayfa, y, lang) : this.tek(lang).graf;
      case "bul": return this.bul(typeof arg.metin === "string" ? arg.metin : "", y, lang);
    }
    return undefined;
  }

  /** denetle { yol }: deponun bir .sar dosyasının ön-hesaplı denetimi. */
  private denetle(ham: string, agac: boolean, lang: Lang): AracSonucu {
    const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
    const onek = `${this.meta.depo}/`;
    let yol = ham.trim().replace(/^\.\//, "");
    if (yol.toLowerCase().startsWith(onek.toLowerCase())) yol = yol.slice(onek.length);
    if (yol.split("/").some((p) => p === "..")) return metin(y("✖ Yol depo dışına çıkamaz ('..' kullanılamaz).", "✖ A path cannot leave the repository ('..' is not allowed)."), true);
    const s = this.kovadan<AracSonucu>(`${languageFolder(lang)}denetle`, agac ? `${yol}#agac` : yol);
    return s ?? metin(y(`✖ denetle: '${ham}' uzak indekste yok. Yalnız ${this.meta.depo} deposundaki .sar dosyaları denetlenmiş olarak tutulur; `
      + "yol depo köküne göre verilir (ör. is/plan/faz/x.sar). Elindeki metni denetlemek için kaynak alanını kullan.",
    `✖ denetle: '${ham}' is not in the remote index. Only the .sar files of the ${this.meta.depo} repository are kept checked; `
      + "the path is relative to its root (for example, is/plan/faz/x.sar). To check your own text, use the kaynak field."), true);
  }

  /**
   * graf { kok, sayfa }: düğüm bit dizisinden alt-graf JSON'u kurar. Düğüm metni
   * sayfa bütçesine (GRAF_SAYFA_BAYTI) sığıyorsa ve sayfa istenmediyse cevap motorun çıktısıyla
   * bayt bayt aynıdır. Sığmıyorsa düğümler sıralarını koruyarak sayfalara bölünür:
   * birinci içerik geçerli JSON kalır (yalnız o sayfanın düğümleri), ikinci içerik
   * sayfa bilgisini ve sonraki çağrıyı söyler. İskelet (kopuk uçlar, özet) her
   * sayfada aynıdır.
   */
  private graf(kok: string, sayfaHam: unknown, y: (tr: string, en: string) => string, lang: Lang): AracSonucu {
    const g = this.kovadan<[string, string]>("graf", kok);
    if (!g) return this.yokMetni("graf", "kok", kok, lang);
    const parcalar = this.dugumler();
    const bit = Uint8Array.from(atob(g[0]), (c) => c.charCodeAt(0));
    const secilen: string[] = [];
    for (let i = 0; i < parcalar.length; i++) if (bit[i >> 3]! & (1 << (i & 7))) secilen.push(parcalar[i]!);
    const kur = (dugumler: readonly string[]): string =>
      g[1].replace(`"${DUGUM_ISARETI}"`, "[\n" + dugumler.join(",\n") + "\n  ]") + "\n";

    // Sayfa sınırları: her sayfa en az bir düğüm taşır, bütçe düğüm metni üzerinden sayılır.
    const sinirlar: number[] = [0];
    let boy = 0;
    for (let i = 0; i < secilen.length; i++) {
      const ek = secilen[i]!.length + 2;
      if (boy > 0 && boy + ek > this.grafSayfaBayti) { sinirlar.push(i); boy = 0; }
      boy += ek;
    }
    const toplamSayfa = sinirlar.length;
    if (sayfaHam !== undefined && !(Number.isInteger(sayfaHam) && (sayfaHam as number) >= 1 && (sayfaHam as number) <= toplamSayfa)) {
      return metin(y(`✖ graf: sayfa 1 ile ${toplamSayfa} arasında bir tam sayı olmalı ('${kok}' kökü ${toplamSayfa} sayfa).`,
        `✖ graf: sayfa must be a whole number from 1 to ${toplamSayfa} (the root '${kok}' has ${toplamSayfa} pages).`), true);
    }
    if (toplamSayfa === 1) return metin(kur(secilen), false);
    const s = (sayfaHam as number | undefined) ?? 1;
    const parca = secilen.slice(sinirlar[s - 1], sinirlar[s] ?? secilen.length);
    const sonraki = s < toplamSayfa ? y(" Sonraki sayfa", " Next page") + `: graf { kok: "${kok}", sayfa: ${s + 1} }.` : y(" Bu son sayfa.", " This is the last page.");
    return {
      content: [
        { type: "text", text: kur(parca) },
        { type: "text", text: y(`📄 graf ${kok}: ${secilen.length} düğüm, sayfa ${s}/${toplamSayfa} (bu sayfada ${parca.length} düğüm; kopuk uçlar ve özet her sayfada tamdır).`,
          `📄 graf ${kok}: ${secilen.length} nodes, page ${s}/${toplamSayfa} (${parca.length} nodes on this page; dangling ends and the summary are complete on every page).`) + sonraki },
      ],
      isError: false,
    };
  }

  /** bul { metin }: motorun arama anlamıyla (Türkçe küçük harf, alan önceliği, 50 sonuç) tablo taraması. */
  private bul(aranan: string, y: (tr: string, en: string) => string, lang: Lang): AracSonucu {
    if (!aranan) return this.tek(lang)["bos/bul"] ?? metin(y("✖ bul: 'metin' argümanı gerekli.", "✖ bul: the 'metin' argument is required."), true);
    const t = this.bul0();
    const names = this.meta.names ?? "tr", a = kucuk(aranan, names);
    const sonuc: string[] = [];
    let toplam = 0;
    for (const r of t.s) {
      for (let i = 1; i < r.length; i += 3) {
        if (!r[i + 2]!.includes(a)) continue;
        toplam++;
        if (sonuc.length < BUL_SINIRI) {
          const v = r[i + 1]!;
          const kisa = v.length > 100 ? v.slice(0, 97) + "…" : v;
          sonuc.push(`  ${lang === "en" ? r[0]!.replace(/^\[çatı\] /u, "[umbrella] ") : r[0]}${r[i]}: ${kisa.replace(/\n/g, " · ")}`);
        }
        break;
      }
    }
    if (!toplam) {
      return metin(y(`🔎 "${aranan}" hiçbir düğümün KOD/ad/görev/belge/geribildirim alanında geçmiyor (${t.n} .sar tarandı — boş ≠ hata).`,
        `🔎 "${aranan}" does not occur in the ${names === "en" ? "ID" : "KOD"}, name, ${names === "en" ? "task" : "görev"}, document or feedback field of any node (${t.n} .sar files scanned — empty ≠ error).`), false);
    }
    const kirp = toplam > BUL_SINIRI ? y(`\n… ilk ${BUL_SINIRI} gösterildi (toplam ${toplam} — aramayı daralt).`, `\n… the first ${BUL_SINIRI} are shown (${toplam} in total — narrow the search).`) : "";
    return metin(`🔎 "${aranan}" → ${toplam} ${y("düğüm", "nodes")}:\n${sonuc.join("\n")}${kirp}`
      + y("\n🧭 Bir sonucun tanımı/atıfları için: gezin { kod, dizin } (F12'nin ajan hâli).",
        "\n🧭 For a result's definition and references: gezin { kod, dizin } (the agent counterpart of F12)."), false);
  }
}
