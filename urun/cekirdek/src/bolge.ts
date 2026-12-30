// ═══════════════════════════════════════════════════════════════════════════
// bolge.ts — 🚧 YAZMA BÖLGELERİ / WRITE ZONES (IKD-BIN-A08 · saf çekirdek)
//
//   Founder kararı 2026-12-30: bir ajan yalnız kendi bölgesine yazar ve bölge tablosu yasanın içinde, var olan
//   tiplerle yazılır. Tablo üç düğümün zinciridir ve başka hiçbir yerde ikinci kez yazılmaz:
//     • KART: bir Etmen düğümü. Adı (`ad`) alt ajanın adıdır; `uygular` kenarı uyguladığı kuralları sayar.
//     • KURAL: bir Mekanizmanın içindeki Kural. `kapsam` alanı tek bir Kitaplığın ya da Rafın kodunu gösterir.
//     • BÖLGE: o Kitaplığın ya da Rafın diskteki klasörü.
//   Bir kuralın kapsam gösterdiği her klasör bir DUVARDIR: içine yalnız o kuralı uygulayan kart yazar. Hiçbir
//   kuralın göstermediği yol serbesttir. Ana oturum lider sayılır ve lider `tür: apex` taşıyan karttır.
//   Hiçbir klasör, proje ya da kod adı bu dosyada yazılmaz; okuma yalnız tiplerden ve alanlardan türer.
//
//   An agent writes only inside its own zone, and the zone table lives in the law, written with the existing types:
//   a card (an agent node whose name is the name of the subagent and whose `applies` edge lists its rules), a rule
//   inside a mechanism (its `scope` names one library or shelf) and the folder of that library. Every folder a rule
//   points at is a WALL: only a card that applies that rule writes inside it. A path no rule points at is free.
//   The main session counts as the lead, the card with the kind `apex`. This file reads no folder, project or id name.
// ═══════════════════════════════════════════════════════════════════════════
import { dirname, resolve } from "node:path";
import type { Dugum, Param, Program } from "./sozdizim.ts";
import { degerMetni } from "./yolcoz.ts";
import { dizinKapsar, yolDuzle } from "./bina.ts";

/** Bir rol kartı. / A role card. */
export interface BolgeKarti {
  kod: string;
  /** Alt ajanın adı; kanca çağrıyı yapan ajanı bu adla tanır. / The name of the subagent. */
  ad: string;
  tur: string;
  yetki: string;
  /** Kartın `uygular` kenarıyla saydığı kodlar. / The ids the card lists with its `applies` edge. */
  kurallar: string[];
  dosya: string;
  satir: number;
}

/** Bir bölge kuralı: bir Mekanizmanın içinde yaşar ve tek bir klasörü gösterir. / A zone rule. */
export interface BolgeKurali {
  kod: string;
  /** Kapsamın gösterdiği Kitaplığın ya da Rafın kodu ve çözülmüş klasörü. / The library or shelf the scope names, and its folder. */
  kitaplik: string;
  dizin: string;
  dosya: string;
  satir: number;
}

/** Bölge tablosu: kartlar ve duvarları kuran kurallar. / The zone table. */
export interface BolgeTablosu {
  kartlar: BolgeKarti[];
  kurallar: BolgeKurali[];
}

/** Bir yazımın hükmü. / The verdict on one write. */
export type BolgeKarari =
  /** Kökte bölge kuralı yoktur; kapı hiçbir yazımı tutmaz. / The root has no zone rule. */
  | { karar: "tablo-yok" }
  /** Yol hiçbir duvarın içinde değildir. / The path is inside no wall. */
  | { karar: "serbest" }
  /** Kart bu duvarın kurallarından birini uygular. / The card applies one of the rules of this wall. */
  | { karar: "izinli"; kart: string; kural: string; kitaplik: string }
  /** Kart bu duvarın hiçbir kuralını uygulamaz. / The card applies no rule of this wall. */
  | { karar: "yasak"; kart: string; kurallar: string[]; kitaplik: string; dizin: string }
  /** Çağıran tanınmıyor; kapı durdurmaz, söyler. / The caller is not known; the gate does not stop the call. */
  | { karar: "bilinmiyor"; neden: "ad-tanınmıyor" | "lider-kartı-yok"; ajan?: string; kurallar: string[]; kitaplik: string };

const alan = (d: Dugum, ad: string): Param | undefined =>
  d.parametreler.find((p) => p.ad === ad) ?? d.ozellikler.find((p) => p.ad === ad);
const metin = (d: Dugum, ad: string): string => { const p = alan(d, ad); return p ? degerMetni(p.deger).trim() : ""; };
/** Tek kod ya da liste olarak yazılmış bir kenarın kodları. / The ids of an edge written as one id or as a list. */
function kodlar(d: Dugum, ad: string): string[] {
  const p = alan(d, ad);
  if (!p) return [];
  const ogeler = p.deger.ogeler;
  return (ogeler ? ogeler.map((o) => degerMetni(o).trim()) : [degerMetni(p.deger).trim()]).filter(Boolean);
}
const kuralMi = (d: Dugum): boolean => d.tur === "kuralTanım" || (d.tur === "widget" && d.ad === "Kural");
const KOKLER = new Set(["ÇalışmaAlanı", "Proje", "Uygulama"]);

/**
 * Bölge tablosunu okur. `programlar` kökün dosyalarıdır (anahtar köke göreli ya da mutlak yol), `kok` kök dizindir.
 * Reads the zone table from the files of a root.
 */
export function bolgeTablosuOku(programlar: ReadonlyMap<string, Program>, kok: string): BolgeTablosu {
  const tam = (dosya: string): string => yolDuzle(resolve(kok, dosya));
  // ① Kitaplık ve Raf ilanlarının klasörleri: `yol` üst ilana göreli çözülür; aynı kod birden çok kökte ilan
  //    edilmiş olabilir, bu yüzden her aday kendi kök dosyasıyla saklanır.
  const yerler = new Map<string, Array<{ dizin: string; kokDosya: string; kokKod: string }>>();
  for (const [dosya, p] of programlar) {
    for (const b of p.bildirimler) {
      if (b.tur !== "widget" || !KOKLER.has(b.ad)) continue;
      const kokDosya = tam(dosya), kokKod = metin(b, "kod");
      const gez = (d: Dugum, taban: string): void => {
        for (const c of d.cocuklar) {
          if (c.tur !== "widget") continue;
          if (c.ad !== "Kitaplık" && c.ad !== "Raf") { if (!KOKLER.has(c.ad)) gez(c, taban); continue; }
          const yol = metin(c, "yol"), kod = metin(c, "kod");
          const dizin = yol ? yolDuzle(`${taban}/${yol}`) : taban;
          if (kod) yerler.set(kod, [...(yerler.get(kod) ?? []), { dizin, kokDosya, kokKod }]);
          gez(c, dizin);
        }
      };
      gez(b, dirname(kokDosya));
    }
  }
  /** Bir kodun klasörü: ad alanı yazılmışsa o kökte, yazılmamışsa kuralın dosyasına en yakın kökte aranır. */
  const yerBul = (hedef: string, kuralDosyasi: string): string | undefined => {
    const [onek, yerel] = hedef.includes("::") ? [hedef.slice(0, hedef.indexOf("::")), hedef.slice(hedef.indexOf("::") + 2)] : [undefined, hedef];
    let adaylar = yerler.get(yerel) ?? [];
    if (onek !== undefined) adaylar = adaylar.filter((a) => a.kokKod === onek);
    if (adaylar.length <= 1) return adaylar[0]?.dizin;
    const ortak = (a: string): number => (dizinKapsar(dirname(a), kuralDosyasi) ? dirname(a).length : -1);
    return [...adaylar].sort((a, b) => ortak(b.kokDosya) - ortak(a.kokDosya))[0]!.dizin;
  };
  // ② Kartlar ve Mekanizmaların içindeki kurallar.
  const kartlar: BolgeKarti[] = [], kurallar: BolgeKurali[] = [];
  for (const [dosya, p] of [...programlar].sort((a, b) => a[0].localeCompare(b[0]))) {
    const gez = (ds: readonly Dugum[], mekanizmada: boolean): void => {
      for (const d of ds) {
        if (d.tur === "widget" && d.ad === "Etmen") {
          kartlar.push({ kod: metin(d, "kod"), ad: metin(d, "ad"), tur: metin(d, "tür"), yetki: metin(d, "yetki"),
            kurallar: kodlar(d, "uygular"), dosya: tam(dosya), satir: d.satir });
        }
        if (mekanizmada && kuralMi(d)) {
          const kapsam = metin(d, "kapsam");
          const dizin = kapsam ? yerBul(kapsam, tam(dosya)) : undefined;
          if (dizin) kurallar.push({ kod: metin(d, "kod") || d.ad, kitaplik: kapsam, dizin, dosya: tam(dosya), satir: d.satir });
        }
        gez(d.cocuklar, mekanizmada || (d.tur === "widget" && d.ad === "Mekanizma"));
      }
    };
    gez(p.bildirimler, false);
  }
  return { kartlar, kurallar };
}

/**
 * Bir yazımın hükmü. `ajan` kancanın verdiği alt ajan adıdır; verilmemişse çağrı ana oturumdandır ve lider sayılır.
 * The verdict on one write. `ajan` is the subagent name the hook received; without it the call is the main session.
 */
export function bolgeKarari(tablo: BolgeTablosu, ajan: string | undefined, yol: string): BolgeKarari {
  if (!tablo.kurallar.length) return { karar: "tablo-yok" };
  const hedef = yolDuzle(resolve(yol));
  // En içteki duvar hükmü verir: bir rafın kendi kuralı varsa onu saran kitaplığın kuralı o rafa izin vermez.
  const icindekiler = tablo.kurallar.filter((k) => dizinKapsar(k.dizin, hedef));
  if (!icindekiler.length) return { karar: "serbest" };
  const enIc = icindekiler.reduce((a, b) => (b.dizin.length > a.dizin.length ? b : a)).dizin;
  const duvar = icindekiler.filter((k) => k.dizin === enIc);
  const kodListesi = duvar.map((k) => k.kod), kitaplik = duvar[0]!.kitaplik;
  const ad = ajan?.trim();
  const kart = ad
    ? tablo.kartlar.find((k) => k.ad.toLowerCase() === ad.toLowerCase() || k.kod === ad)
    : tablo.kartlar.find((k) => k.tur === "apex");
  if (!kart) {
    return ad ? { karar: "bilinmiyor", neden: "ad-tanınmıyor", ajan: ad, kurallar: kodListesi, kitaplik }
      : { karar: "bilinmiyor", neden: "lider-kartı-yok", kurallar: kodListesi, kitaplik };
  }
  // Kartın `uygular` kenarı ad alanlı yazılmış olabilir; yerel kod karşılaştırılır.
  const uygulanan = new Set(kart.kurallar.map((k) => (k.includes("::") ? k.slice(k.indexOf("::") + 2) : k)));
  const izin = duvar.find((k) => uygulanan.has(k.kod));
  return izin ? { karar: "izinli", kart: kart.kod, kural: izin.kod, kitaplik }
    : { karar: "yasak", kart: kart.kod, kurallar: kodListesi, kitaplik, dizin: enIc };
}

/** Hükmün okuyanın dilindeki tek cümlesi. / The verdict in one sentence, in the language of the reader. */
export function bolgeIletisi(k: BolgeKarari, yol: string, dil: "tr" | "en" = "tr"): string {
  const y = (tr: string, en: string): string => (dil === "en" ? en : tr);
  switch (k.karar) {
    case "tablo-yok": return y("Bu kökte bölge kuralı yok; yazma kapısı hiçbir yazımı tutmaz.", "This root has no zone rule; the zone gate stops no write.");
    case "serbest": return y(`${yol} hiçbir bölge kuralının içinde değil; yazım serbest.`, `${yol} is inside no zone rule; the write is free.`);
    case "izinli": return y(`${k.kart} kartı ${k.kural} kuralıyla ${k.kitaplik} bölgesine yazar.`, `Card ${k.kart} writes into zone ${k.kitaplik} by rule ${k.kural}.`);
    case "yasak": return y(
      `YAZIM DURDURULDU: ${yol} ${k.kitaplik} bölgesindedir ve ${k.kart} kartı bu bölgenin kurallarından hiçbirini uygulamıyor (${k.kurallar.join(", ")}). Bu bölgeye yazmak başka bir rolün işidir; işi o role bırak ya da liderine bildir.`,
      `WRITE STOPPED: ${yol} is in zone ${k.kitaplik}, and card ${k.kart} applies none of the rules of that zone (${k.kurallar.join(", ")}). Writing here is the work of another role; leave it to that role or tell your lead.`);
    case "bilinmiyor": return k.neden === "ad-tanınmıyor"
      ? y(`Yazma kapısı "${k.ajan}" adlı ajanın kartını bulamadı; ${yol} ${k.kitaplik} bölgesindedir (${k.kurallar.join(", ")}). Yazım durdurulmadı ve kayda geçti.`,
        `The zone gate found no card for the agent "${k.ajan}"; ${yol} is in zone ${k.kitaplik} (${k.kurallar.join(", ")}). The write was not stopped and was recorded.`)
      : y(`Yazma kapısı lider kartını bulamadı; ${yol} ${k.kitaplik} bölgesindedir (${k.kurallar.join(", ")}). Yazım durdurulmadı ve kayda geçti.`,
        `The zone gate found no lead card; ${yol} is in zone ${k.kitaplik} (${k.kurallar.join(", ")}). The write was not stopped and was recorded.`);
  }
}

/**
 * Hükmün makine yüzü: kancanın okuduğu tek satırlık kayıt. Anahtarlar ve hüküm sözcükleri dilden bağımsızdır ve
 * İngilizcedir, çünkü bu kayıt bir insana değil doğan kancaya gider; okuyanın dili yalnız `message` alanındadır.
 * The machine face of a verdict: the one-line record the hook reads. Its keys and verdict words do not follow the
 * language of the reader; only `message` does.
 */
export function bolgeTeli(k: BolgeKarari, ileti: string): Record<string, unknown> {
  const sozcuk = { "tablo-yok": "no-table", serbest: "free", izinli: "allowed", yasak: "forbidden", bilinmiyor: "unknown" } as const;
  return {
    verdict: sozcuk[k.karar],
    ...("kart" in k ? { card: k.kart } : {}),
    ...(k.karar === "izinli" ? { rules: [k.kural] } : "kurallar" in k ? { rules: k.kurallar } : {}),
    ...("kitaplik" in k ? { library: k.kitaplik } : {}),
    ...(k.karar === "bilinmiyor" ? { reason: k.neden === "ad-tanınmıyor" ? "no-card" : "no-lead-card" } : {}),
    message: ileti,
  };
}

