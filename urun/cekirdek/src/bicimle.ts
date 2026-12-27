// ═══════════════════════════════════════════════════════════════════════════
// bicimle.ts — Biçimlendirme ÇEKİRDEĞİ (saf metin — vscode'suz)
//
//   bicimlendir.ts'nin motoru. Ayrı dosyada: Node testinde koşulabilsin
//   (idempotenlik + anlam-koruma sınamaları · eklenti/sinama/bicimle.test.ts).
//   KORUMACI/güvenli:
//     • Girinti: süs/paren/köşe derinliğine göre 2 boşluk/kat (BÇ kuralı).
//     • Sağ boşluk kırpılır · ardışık boş satırlar 1'e iner · baş/son boş atılır.
//   DOKUNMADIĞI (bilerek — yoksa drift üretir):
//     • Yorumlar (// ve /* */) · string içi (çok satırlı "..." dâhil — KPS-SIR-A05)
//       · kullanıcının SÜTUN HİZALAMASI
//       (yalnız satır-başı girinti değişir; iç boşluk `kod:   ANA` korunur).
//   Belirteç (belirtec.ts) kurallarını birebir aynalar: string · // · /* */.
//
//   İKİ DİL (IKD-DIL-A04): 100 sütun sınırı asıl Türkçe sözcüklerle ölçülür; böylece bir
//   dosya ve öteki dildeki ikizi aynı yerden bölünür. Hizalama dosyadaki sözcükle yapılır.
//   TWO LANGUAGES: the 100-column limit is measured with the canonical Turkish words, so a
//   file and its twin in the other language break at the same places. Columns are aligned
//   with the words of the file.
// ═══════════════════════════════════════════════════════════════════════════

import { parseWithWords } from "./ayristirici.ts";
import type { Word } from "./ayristirici.ts";
import { belirtecle } from "./belirtec.ts";
import { sourceLanguage } from "./file-language.ts";

/** Sarmal .sar biçim standardı: 1 kat = 2 boşluk (BÇ · dile ait, sabit). */
const GIRINTI = "  ";

/** Satır-sığdırma sınırı: bunu aşan parametre listeleri alt alta kırılır. */
const SATIR_SINIRI = 100;

/** Satırlara böler; `\r` taşımayan metne düzenli ifade gerekmez ve bölme çok daha ucuzdur.
 *  Splits into lines; a text without `\r` needs no regular expression, and the split is much cheaper. */
export const splitLines = (text: string): string[] => (text.includes("\r") ? text.split(/\r?\n/) : text.split("\n"));

/** İskeletin BAŞINDAKİ kapatıcı sayısı (`) ] }`) — yalnız satır başı dedent eder.
 *  Satır ORTASINDAKİ `)` (ör. `ne: "..." ) {`) girintiyi bozmaz → params hizalı kalır. */
function basKapaticiSay(isk: string): number {
  let n = 0;
  for (const c of isk.trimStart()) {
    if (c === ")" || c === "]" || c === "}") n++;
    else break;
  }
  return n;
}

/**
 * Kaynağı satır-tabanlı, güvenli biçimlendir. Sözcükleri zaten okumuş olan çağıran onları verir, dosya ikinci kez okunmaz.
 * Formats the source line by line. A caller that has read the words already hands them over, so the file is not read twice.
 */
export function bicimle(kaynak: string, eol: string, words?: readonly Word[]): string {
  const satirlar = splitLines(kaynak);
  const cikti: string[] = [];
  // KPS-SIR-A05: birinci geçişin DEĞER İÇİ bulduğu satırlar (belge bloğu, """ ve
  // çok satırlı "..." devamı) sonraki geçişlere bu dizi ile taşınır. Sığdırma ve
  // iki-nokta hizalama durumu kendileri yeniden kestirmez; satır tabanlı bir
  // kestirim çok satırlı düz dizginin devam satırını parametre sanıp boşluğunu
  // değiştirir ve değer sessizce bozulur (DIL-2.2).
  const koru: boolean[] = [];
  const origin: number[] = [];   // çıktı satırının kaynaktaki satırı / source line of every output line
  let row = -1;
  const ekle = (s: string, k: boolean): void => { cikti.push(s); koru.push(k); origin.push(row); };
  let derinlik = 0;      // açık süs/paren/köşe sayısı
  let blokYorum = false; // /* ... */ içindeyiz
  let ucluDizgi = false; // """ ... """ içindeyiz (DIL-2.2 — içerik AYNEN korunur)
  let duzDizgi = false;  // çok satırlı "..." içindeyiz (KPS-SIR-A05 · DIL-2.2)
  let belgeBlok = false; // -->| ... |<-- içindeyiz (DIL-2 — şekil/MD AYNEN korunur, DIL-2.2)
  let bosKosusu = 0;     // ardışık boş satır sayacı

  for (const ham of satirlar) {
    row++;
    // -->| belge bloğu (DIL-2): içerik HİÇ dokunulmaz — şekillerdeki [ ] { }
    // derinliği bozmasın, girinti/boş-satır kuralları MD'yi ezmesin (DIL-2.2).
    if (belgeBlok) {
      ekle(ham, true);
      bosKosusu = 0;
      if (ham.includes("|<--")) {
        belgeBlok = false;
        ekle("", false);           // kapanış sonrası NEFES: blok ile kod ayrışır
        bosKosusu = 1;
      }
      continue;
    }

    const bastaUclu = ucluDizgi;
    const bastaDuz = duzDizgi;
    const { iskelet, sonBlok, sonUclu, sonDuz, bastaYorum } = iskeleCikar(ham, blokYorum, ucluDizgi, duzDizgi);

    // Belge bloğu açılışı İSKELETTE aranır (girintiYapiFarklari ile aynı kural):
    // dizgi, """ ya da yorum içindeki `-->|` bir açılış değildir; ham satırda
    // aranırsa değer içeriği belge sanılır ve sayaç dosyanın geri kalanında kayar.
    const belgeAc = iskelet.indexOf("-->|");
    if (belgeAc !== -1 && iskelet.indexOf("|<--", belgeAc + 4) === -1) {
      if (cikti.length && cikti[cikti.length - 1] !== "") ekle("", false); // açılış öncesi nefes
      ekle(ham.replace(/[ \t]+$/, ""), true);
      bosKosusu = 0;
      belgeBlok = true;
      continue;
    }
    ucluDizgi = sonUclu;
    duzDizgi = sonDuz;

    // """ ya da "..." İÇİNDE başlayan satır → satırın kendisine HİÇ dokunma
    // (girinti/kırpma DEĞERİ bozar — DIL-2.2). Ama satır AYNI ANDA değeri kapatıp
    // ardından yapısal karakter taşıyorsa (ör. `... """ ) {`), iskeleCikar bunu
    // iskelete zaten doğru koymuştur — derinlik burada da güncellenmezse sayaç
    // kalıcı kayar.
    if (bastaUclu || bastaDuz) {
      ekle(ham, true);
      bosKosusu = 0;
      blokYorum = sonBlok;
      const net = koseSay(iskelet);
      derinlik = Math.max(0, derinlik + net);
      continue;
    }
    // Satır açık bir "..." ile BİTİYORSA sağdaki boşluk değerin parçasıdır, kırpılmaz.
    const kirpik = sonDuz ? ham.trimStart() : ham.trim();
    const net = koseSay(iskelet);
    const basKapatici = basKapaticiSay(iskelet);

    // Blok yorum İÇİNDE başlayan satır → DOKUNMA (yalnız sağ boşluk kırp).
    // Yorum içi ASCII çizim/hizalama korunur. Derinlik yine de güncellenir.
    if (bastaYorum) {
      ekle(sonDuz ? ham : ham.replace(/[ \t]+$/, ""), false);
      bosKosusu = 0;
      derinlik = Math.max(0, derinlik + net);
      blokYorum = sonBlok;
      continue;
    }

    // Boş satır → en çok 1 ardışık.
    if (kirpik === "") {
      bosKosusu++;
      if (bosKosusu <= 1) ekle("", false);
      blokYorum = sonBlok;
      continue;
    }
    bosKosusu = 0;

    // Yalnız satır BAŞINDAKİ kapatıcılar dedent eder (ortadaki `)` girintiyi bozmaz).
    const gosterim = Math.max(0, derinlik - basKapatici);
    ekle(GIRINTI.repeat(gosterim) + kirpik, false);
    derinlik = Math.max(0, derinlik + net);
    blokYorum = sonBlok;
  }

  // Baş ve son boş satırları at.
  while (cikti.length && cikti[0] === "" && !koru[0]) { cikti.shift(); koru.shift(); origin.shift(); }
  while (cikti.length && cikti[cikti.length - 1] === "" && !koru[koru.length - 1]) { cikti.pop(); koru.pop(); origin.pop(); }

  // 2. geçiş: SATIR_SINIRI'nı aşan parametre listelerini alt alta kır.
  //    Sözcükler ancak bölünebilen bir satır varsa okunur; dosyaların çoğunda yoktur. / The words are read only when some line can be broken; most files have none.
  let extra: ((row: number) => number) | undefined;
  const sigdirilmis: string[] = [];
  const sigdirKoru: boolean[] = [];
  for (let i = 0; i < cikti.length; i++) {
    const satir = cikti[i];
    // Birinci geçiş belge ve değer içeriğini bayt-birebir korur. İkinci geçiş de
    // aynı sınırı taşımak zorundadır; aksi hâlde uzun bir PromQL ya da tablo
    // satırı Sarmal parametresi sanılıp virgülden parçalanır.
    if (koru[i]) { sigdirilmis.push(satir); sigdirKoru.push(true); continue; }
    const parts = brokenLine(satir);
    const fits = parts === undefined || satir.length + (extra ??= canonicalExtra(kaynak, words, satirlar, cikti, koru, origin))(i) <= SATIR_SINIRI;
    for (const p of fits ? [satir] : parts) { sigdirilmis.push(p); sigdirKoru.push(false); }
  }

  // 3. geçiş (YUZ-3 · VIT-K77-A04): iki-nokta hizalama — aynı girintideki ardışık
  // parametre satırlarında değerler tek hizada başlar.
  return ikiNoktaHizala(sigdirilmis, sigdirKoru).join(eol);
}

/**
 * Her çıktı satırının, asıl Türkçe sözcüklerle yazılsaydı kaç sütun uzun olacağı. Türkçe satırda sıfırdır.
 * Hizalı bir kümede ad kısalınca boşluk uzar; o fark da sayılır. Ayrıştırılamayan İngilizce dosyada ölçü yoktur ve
 * hiçbir satır bölünmez, çünkü bölünen satır geri birleşmez.
 * How many columns longer every output line would be with the canonical Turkish words; zero for a Turkish line. In an
 * aligned group the spaces grow when the name shrinks, and that counts too. An English file that does not parse cannot
 * be measured, so no line of it is broken: a broken line is never joined again.
 */
function canonicalExtra(source: string, words: readonly Word[] | undefined, lines: readonly string[], output: readonly string[], keep: readonly boolean[], origin: readonly number[]): (row: number) => number {
  const line = new Map<number, number>(), name = new Map<number, number>();
  try {
    for (const w of words ?? parseWithWords(belirtecle(source)).words) {
      const difference = w.canonical.length - w.written.length;
      if (difference === 0) continue;
      line.set(w.line - 1, (line.get(w.line - 1) ?? 0) + difference);
      const text = lines[w.line - 1]!;
      if (text.length - text.trimStart().length === w.column - 1) name.set(w.line - 1, difference);
    }
  } catch {
    return isEnglish(source) ? () => -Infinity : () => 0;
  }
  if (line.size === 0) return () => 0;
  const spaces = new Map<number, number>();
  for (const group of valueColumnGroups(output, keep)) {
    const cells = group.map((g) => ({ row: g.row, name: g.name, canonical: g.name + (name.get(origin[g.row]!) ?? 0), pad: g.pad.length }));
    if (!cells.every((c) => c.name + c.pad === cells[0]!.name + cells[0]!.pad)) continue;
    const widest = Math.max(...cells.map((c) => c.canonical)), gap = Math.min(...cells.map((c) => c.pad));
    for (const c of cells) spaces.set(c.row, widest - c.canonical + gap - c.pad);
  }
  return (row) => (line.get(origin[row]!) ?? 0) + (spaces.get(row) ?? 0);
}

function isEnglish(source: string): boolean {
  try { return sourceLanguage(source, "tr") === "en"; } catch { return false; }
}

// ── yapısal girinti farkı (KPS-SIR-A02 · girinti-yapı-uyumsuz) ─────────────────
//    Biçimlendiricinin birinci geçişiyle AYNI durum makinesini koşar ve yalnız
//    YAPISAL satırların girintisini karşılaştırır: satır başında hiçbir `(` ya da
//    `[` açık değilse satırın kademesi yalnız süslü gövdelerden gelir ve
//    biçimlendirici onu `GIRINTI × derinlik` yazar. Parantez ya da köşe içindeki
//    devam satırları (hizalı `kabul: [` listeleri, parametre sütunları), belge
//    blokları, çok satırlı değerler, yorumlar ve boş satırlar SAYILMAZ; oralarda
//    biçimlendiricinin görüşü hizalama tercihidir, yapı bilgisi değildir.

/** Yapısal girintisi biçim kuralından sapan bir satır (satır bir tabanlı). */
export interface GirintiFarki { satir: number; beklenen: number; bulunan: number }

/** Kaynağın yapısal satırlarında biçimlendiricinin yazacağı girinti ile kaynağın
 *  girintisi arasındaki farklar (saf). Sekme karakteri de sapmadır: BÇ iki boşluktur. */
export function girintiYapiFarklari(kaynak: string): GirintiFarki[] {
  const farklar: GirintiFarki[] = [];
  const yigin: string[] = [];   // açık süs/paren/köşe sırası
  let blokYorum = false;
  let ucluDizgi = false;
  let duzDizgi = false;         // çok satırlı "..." (KPS-SIR-A05)
  let belgeBlok = false;
  const satirlar = splitLines(kaynak);
  for (let i = 0; i < satirlar.length; i++) {
    const ham = satirlar[i];
    if (belgeBlok) { if (ham.includes("|<--")) belgeBlok = false; continue; }
    const bastaUclu = ucluDizgi;
    const bastaDuz = duzDizgi;
    const bastaYorum = blokYorum;
    const { iskelet, sonBlok, sonUclu, sonDuz } = iskeleCikar(ham, blokYorum, ucluDizgi, duzDizgi);
    // Belge bloğu açılışı İSKELETTE aranır (KPS-SIR-A02 · inceleme bulgusu): dizgi
    // ya da yorum içindeki `-->|` bir açılış değildir; ham satırda aranırsa gözlem
    // dosyanın geri kalanında susar.
    const belgeAc = iskelet.indexOf("-->|");
    if (belgeAc !== -1 && iskelet.indexOf("|<--", belgeAc + 4) === -1) { belgeBlok = true; continue; }
    ucluDizgi = sonUclu;
    duzDizgi = sonDuz;
    blokYorum = sonBlok;
    const kirpik = ham.trim();
    const yapisal = !bastaUclu && !bastaDuz && !bastaYorum && kirpik !== "" &&
      !kirpik.startsWith("//") && !kirpik.startsWith("/*") &&
      yigin.every((k) => k === "{");
    if (yapisal) {
      const beklenen = GIRINTI.length * Math.max(0, yigin.length - basKapaticiSay(iskelet));
      const girinti = ham.slice(0, ham.length - ham.trimStart().length);
      if (girinti !== " ".repeat(beklenen)) farklar.push({ satir: i + 1, beklenen, bulunan: girinti.length });
    }
    for (const c of iskelet) {
      if (c === "(" || c === "[" || c === "{") yigin.push(c);
      else if ((c === ")" || c === "]" || c === "}") && yigin.length) yigin.pop();
    }
  }
  return farklar;
}

// ── iki-nokta hizalama (YUZ-3 · VIT-K77-A04) ──────────────────────────────────
//    `anahtar: değer` satırları AYNI girintide ardışıksa, değerler en uzun
//    anahtara göre tek sütunda başlar (kanon okunabilirlik standardı). Yalnız
//    iki-nokta SONRASI boşluk değişir (anlam/AST birebir); """ içi, belge bloğu
//    (-->| |<--) ve // yorumlar DOKUNULMAZ. İdempotent: ikinci koşu aynı çıktı.
const PARAM_SATIRI = /^(\s*)([\p{L}_][\p{L}\p{N}_]*):(\s+)(\S.*)$/u;

/** Bir `ad: değer` satırı: girinti ve ad uzunluğu, iki noktadan sonraki boşluk. / A `name: value` line: indent and name length, the space after the colon. */
export interface ColumnRow { row: number; indent: number; name: number; pad: string }

/**
 * Değerleri tek sütunda başlaması gereken satır grupları (en az iki satır). Dönüştürücü de aynı kuralı
 * okur (translate-text.ts), böylece biçimli bir dosya çeviriden sonra da biçimli kalır.
 * Groups of lines whose values start in one column (two lines at least). The converter reads the same rule,
 * so a formatted file is still formatted after a translation.
 */
export function valueColumnGroups(lines: readonly string[], keep: readonly boolean[]): ColumnRow[][] {
  const groups: ColumnRow[][] = [];
  let group: ColumnRow[] = [];
  let indent = -1;
  const close = (): void => {
    if (group.length >= 2) groups.push(group);
    group = [];
    indent = -1;
  };
  for (let row = 0; row < lines.length; row++) {
    const s = lines[row];
    // Değer içi ya da belge satırı (birinci geçişin işareti) grubu keser.
    const m = keep[row] || !s.includes(":") ? null : PARAM_SATIRI.exec(s);
    if (!m || s.includes('"""')) { close(); continue; }
    if (indent !== -1 && indent !== m[1].length) close();
    indent = m[1].length;
    group.push({ row, indent, name: m[2].length, pad: m[3] });
  }
  close();
  return groups;
}

function ikiNoktaHizala(satirlar: string[], koru: boolean[]): string[] {
  const out = [...satirlar];
  for (const grup of valueColumnGroups(satirlar, koru)) {
    const enUzun = Math.max(...grup.map((g) => g.name));
    for (const { row, indent, name, pad } of grup) {
      const space = " ".repeat(enUzun - name + 1), value = indent + name + 1;
      if (pad !== space) out[row] = out[row].slice(0, value) + space + out[row].slice(value + pad.length);
    }
  }
  return out;
}

// ── satır-sığdırma (2026-07-02 · Founder: "sağa doğru uzamasın") ───────────────
// `Ad( a: x, b: y, … )` / `Ad( … ) {` kalıbındaki UZUN satırı parametre-başına-
// satır biçimine açar. GÜVENLİ sınırlar: yorum içeren, tek parametreli ya da
// kalıba uymayan satıra DOKUNULMAZ. String/parantez farkındalıklı tarama.
// Satırın bölünmüş biçimini verir; bölünemiyorsa tanımsız. Uzunluğu çağıran ölçer. / The broken form of a line, undefined when it cannot be broken. The caller measures the length.
function brokenLine(satir: string): string[] | undefined {
  if (!satir.includes("(")) return undefined;
  if (satir.includes('"""')) return undefined;   // çok-satırlı değer sınırı — dokunma (DIL-2.2)

  const es = /^(\s*)((?:[\p{L}_][\p{L}\p{N}_]*:\s+)?(?:cagir\s+)?[\p{L}_][\p{L}\p{N}_-]*)\(\s?(.*)$/u.exec(satir);
  if (!es) return undefined;
  const [, girinti, bas, kalan] = es;

  // Kapanış parantezini string-farkındalıklı bul (en dış seviye).
  let derinlik = 1;
  let i = 0;
  let dizgide = false;
  for (; i < kalan.length; i++) {
    const c = kalan[i];
    if (dizgide) { if (c === "\\") i++; else if (c === '"') dizgide = false; continue; }
    if (c === '"') { dizgide = true; continue; }
    if (c === "/" && kalan[i + 1] === "/") return undefined; // yorumlu satır — dokunma
    if (c === "(" || c === "[" || c === "{") derinlik++;
    else if (c === ")" || c === "]" || c === "}") { derinlik--; if (derinlik === 0) break; }
  }
  if (derinlik !== 0) return undefined;               // kapanış bu satırda değil — dokunma
  const ic = kalan.slice(0, i).trim();
  const kuyruk = kalan.slice(i + 1).trimEnd();      // ")" sonrası: "" · " {" · ","
  if (!/^( \{|,|)$/.test(kuyruk.trimStart() === "" ? kuyruk : " " + kuyruk.trim())) return undefined;

  // En dış virgüllerden parçala (string + iç parantez korumalı).
  const parcalar: string[] = [];
  let parca = "";
  derinlik = 0;
  dizgide = false;
  for (let k = 0; k < ic.length; k++) {
    const c = ic[k];
    if (dizgide) { parca += c; if (c === "\\") { parca += ic[++k] ?? ""; } else if (c === '"') dizgide = false; continue; }
    if (c === '"') { dizgide = true; parca += c; continue; }
    if (c === "(" || c === "[" || c === "{") derinlik++;
    else if (c === ")" || c === "]" || c === "}") derinlik--;
    if (c === "," && derinlik === 0) { parcalar.push(parca.trim()); parca = ""; continue; }
    parca += c;
  }
  if (parca.trim()) parcalar.push(parca.trim());
  if (parcalar.length < 2) return undefined;          // tek parametre — kırmak fayda etmez

  const alt = girinti + GIRINTI;
  return [
    `${girinti}${bas}(`,
    ...parcalar.map((p) => `${alt}${p},`),
    `${girinti})${kuyruk ? kuyruk : ""}`,
  ];
}

/**
 * Bir satırın "iskeletini" çıkarır: string ve yorumlar SİLİNİR, yalnız yapısal
 * parantezler kalır. Böylece "http://" ya da "{ }" içeren dizgiler köşe saymaz.
 * @param blokBaşta satır bir /* ... blok yorumunun İÇİNDE mi başlıyor
 */
function iskeleCikar(
  satir: string,
  blokBasta: boolean,
  ucluBasta = false,
  duzBasta = false,
): { iskelet: string; sonBlok: boolean; sonUclu: boolean; sonDuz: boolean; bastaYorum: boolean } {
  let out = "";
  let i = 0;
  let blok = blokBasta;
  let uclu = ucluBasta;
  let duz = duzBasta;
  const n = satir.length;

  while (i < n) {
    // "..." düz dizgi (KPS-SIR-A05 · DIL-2.2): belirteç düz dizgiyi satır sonunda
    // KESMEZ, kapanış tırnağına kadar okur. Tırnak bu satırda kapanmazsa durum
    // alt satıra taşınır; aksi hâlde devam satırı yapısal sanılır, girintisi
    // yeniden yazılır ve içindeki { [ ( derinlik sayacını kaydırır.
    // """ çok-satırlı değer (DIL-2.2): içerik iskelete GİRMEZ (köşe saymaz).
    if (duz || uclu || blok) {
      const kapanis = duz ? closingQuote(satir, i) : satir.indexOf(uclu ? '"""' : "*/", i);
      if (kapanis < 0) break;
      i = kapanis + (duz ? 1 : uclu ? 3 : 2);
      duz = uclu = blok = false;
      continue;
    }
    // yapısal parça bir dizgiye ya da yoruma kadar sürer / the structural part ends at a text or a comment
    let son = i;
    for (; son < n; son++) {
      const kod = satir.charCodeAt(son);
      if (kod === 34) break;                                                            // "
      if (kod === 47 && (satir[son + 1] === "/" || satir[son + 1] === "*")) break;      // // ya da /*
    }
    out += satir.slice(i, son);
    if (satir[son] === '"') { uclu = satir.startsWith('"""', son); duz = !uclu; i = son + (uclu ? 3 : 1); continue; }
    if (satir[son + 1] !== "*") break;   // satır sonu ya da satır yorumu // / the end of the line or a line comment
    blok = true;
    i = son + 2;
  }

  return { iskelet: out, sonBlok: blok, sonUclu: uclu, sonDuz: duz, bastaYorum: blokBasta };
}

/** Kaçışla yazılmamış ilk tırnak (`\"` metindir), yoksa -1. / The first quotation mark that is not escaped, else -1. */
function closingQuote(line: string, from: number): number {
  let quote = line.indexOf('"', from);
  for (; quote > from; quote = line.indexOf('"', quote + 1)) {
    let escapes = quote;
    while (escapes > from && line[escapes - 1] === "\\") escapes--;
    if ((quote - escapes) % 2 === 0) break;
  }
  return quote;
}

/** İskeletteki parantezlerin toplam değişimi. / The net change of depth in the skeleton. */
function koseSay(s: string): number {
  let net = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(" || ch === "[" || ch === "{") net++;
    else if (ch === ")" || ch === "]" || ch === "}") net--;
  }
  return net;
}
