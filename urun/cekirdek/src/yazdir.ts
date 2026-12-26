// ═══════════════════════════════════════════════════════════════════════════
// yazdir.ts — Ağacı yazdır / print the tree
//
//   Söz dizim ağacını okunur bir ağaç-çizimine döker. "Çalışıyor mu?"
//   kapısını gözle görmek için. (Doğrulama/tanı sonraki fazlarda.)
//   Adlar dosyada yazdığı gibi basılır; yalnız iki etiket okuyanın dilindedir.
//   Names are printed as the file spells them; only two labels follow the reader.
// ═══════════════════════════════════════════════════════════════════════════

import type { Program, Dugum, Deger } from "./sozdizim.ts";
import { wordFor } from "./vocabulary.ts";
import type { Lang } from "./vocabulary.ts";

/** Dosyadaki sözcük; emoji yazımı bugünkü gibi asıl adıyla basılır. / The word of the file; an emoji spelling is printed with its canonical name, as before. */
const inFile = (x: { ad?: string; metin?: string; written?: string }): string =>
  (x.written !== undefined && /^[\p{L}_]/u.test(x.written) ? x.written : x.ad ?? x.metin ?? "");

/** Bir Program'ı ağaç-çizimi metnine çevirir. */
export function agaciYaz(program: Program, lang: Lang = "tr"): string {
  const isareti: Isaret = { file: program.language ?? "tr", belge: lang === "en" ? "document" : "belge" };
  const satirlar: string[] = [];
  const n = program.bildirimler.length;
  satirlar.push(lang === "en" ? `🌀 Program — ${n} ${n === 1 ? "declaration" : "declarations"}` : `🌀 Program — ${n} bildirim`);
  program.bildirimler.forEach((d, idx) => yazDugum(d, "", idx === n - 1, satirlar, isareti));
  return satirlar.join("\n");
}

/** Dosyanın dili ve belge satırının etiketi. / The language of the file and the label of a document line. */
interface Isaret { file: Lang; belge: string }

function degerYazi(d: Deger, i: Isaret): string {
  switch (d.tur) {
    case "metin": return `"${d.written ?? d.metin}"`;
    case "kod": return inFile(d);
    case "sayı": return d.metin ?? "";
    case "liste": return "[" + (d.ogeler ?? []).map((o) => degerYazi(o, i)).join(", ") + "]";
    case "widget": return d.dugum ? `${inFile(d.dugum)}(…)` : "widget";
    case "harita": return "{ " + (d.ciftler ?? []).map((c) => `${inFile(c)}: ${degerYazi(c.deger, i)}`).join(", ") + " }";
    case "anahtar": return "#" + (d.metin ?? "");
    case "erişim": return inFile(d);
    case "ifade":
      if (d.islem === "değil") return `${wordFor("değil", "keyword", i.file)} ${sarmali(d.sag, i)}`;
      return `${sarmali(d.sol, i)} ${wordFor(d.islem ?? "", "keyword", i.file)} ${sarmali(d.sag, i)}`;
  }
}

/** İç içe ifadeleri parantezler (okunur öncelik); atomlar çıplak kalır. */
function sarmali(d: Deger | undefined, i: Isaret): string {
  if (!d) return "";
  const y = degerYazi(d, i);
  return d.tur === "ifade" ? `(${y})` : y;
}

function dugumBaslik(d: Dugum, i: Isaret): string {
  // Emoji yazımı burada da asıl sözcüğe iner. / An emoji spelling becomes the canonical word here too.
  const keyword = (canonical: string): string => inFile({ ad: canonical, written: d.writtenKeyword });
  const etiket =
    d.tur === "çağır" ? `${keyword("çağır")} ${d.ad}` :
    d.tur === "tipTanım" ? `${keyword("Tip")} ${inFile(d)}` :
    d.tur === "kuralTanım" ? `${keyword("Kural")} ${inFile(d)}` :
    inFile(d);
  const p = d.parametreler.map((x) => `${inFile(x)}: ${degerYazi(x.deger, i)}`).join("  ");
  return p ? `${etiket}  (${p})` : etiket;
}

function yazDugum(d: Dugum, on: string, son: boolean, out: string[], i: Isaret): void {
  out.push(on + (son ? "└─ " : "├─ ") + dugumBaslik(d, i));
  const altOn = on + (son ? "   " : "│  ");
  if (d.belge !== undefined) out.push(altOn + `· ${i.belge}: ` + d.belge.replace(/\n/g, " ⏎ "));
  d.ozellikler.forEach((o) => out.push(altOn + `· ${inFile(o)}: ${degerYazi(o.deger, i)}`));
  const n = d.cocuklar.length;
  d.cocuklar.forEach((c, sira) => yazDugum(c, altOn, sira === n - 1, out, i));
}
