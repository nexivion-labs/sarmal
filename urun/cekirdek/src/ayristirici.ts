// ═══════════════════════════════════════════════════════════════════════════
// ayristirici.ts — Ayrıştırıcı (parser)
//
//   Belirteç[] → Söz Dizim Ağacı (Program). Gramer DIL-1.3 · DIL-1.2 · TIP-1 kurallarına göre:
//     bildirim   := çağır | tipTanım | kuralTanım | widget
//     çağır      := "çağır" AD
//     tipTanım   := "Tip" AD paramListesi gövde?
//     kuralTanım := "Kural" AD paramListesi gövde?
//     widget     := AD paramListesi gövde?
//     paramListesi := "(" ( AD ":" değer ("," )? )* ")"
//     gövde        := "{" ( özellik | widget )* "}"
//     özellik      := AD ":" değer
//     değer        := metin | kod | sayı | "[" değer ("," değer)* "]"
//
//   İKİ DİL (IKD-DIL-A02): çeviri YALNIZ burada yapılır, çünkü bir sözcüğün rolünü
//   (tip, alan, belirli bir alanın değeri, kullanıcının kendi anahtarı) yalnız
//   ayrıştırıcı bilir. Ağaca asıl Türkçe ad yazılır, dosyadaki yazım farklıysa
//   `written` alanında kalır. Konum her zaman dosyadaki sözcüğü gösterir.
//   TWO LANGUAGES: translation happens ONLY here, because only the parser knows the
//   role of a word. The tree gets the canonical Turkish name; another spelling is
//   kept in `written`. Line and column always point at the word in the file.
// ═══════════════════════════════════════════════════════════════════════════

import type { Belirtec, BelirtecTuru } from "./belirtec.ts";
import { SozDizimHatasi } from "./belirtec.ts";
import type { Program, Dugum, Param, Deger, DugumTuru, HaritaCifti } from "./sozdizim.ts";
import { CONTRACT_WORDS, FIELDS, KEYWORDS, ROOTS, TYPES, mapKeyTable, valueTable } from "./vocabulary.ts";
import type { WordPair, WordRole } from "./vocabulary.ts";

/** Dosyadaki tek bir sözlük sözcüğü; dönüştürücü yalnız bunları değiştirir. / One vocabulary word of the file; the converter changes only these. */
export interface Word {
  /** 1 tabanlı konum / 1-based position */
  readonly line: number;
  readonly column: number;
  readonly written: string;
  readonly canonical: string;
  readonly role: WordRole;
  /** `value` ve `mapKey` rolünde sözlük çizelgesinin alanı / field of the table for `value` and `mapKey` */
  readonly field?: string;
}

const BOOLEANS: WordPair = { toTr: new Map([["yes", "evet"], ["no", "hayır"]]), toEn: new Map([["evet", "yes"], ["hayır", "no"]]) };
const CONDITION_WORDS: WordPair = { toTr: new Map([...BOOLEANS.toTr, ["empty", "boş"]]), toEn: new Map([...BOOLEANS.toEn, ["boş", "empty"]]) };

/** Belirteç dizisi üzerinde konumlu okuyucu. */
class Okuyucu {
  private bel: Belirtec[];
  private p = 0;
  /** Altında widget bulunmayan /// blokları (DIL-2.1 → sahipsiz-belge uyarısı). */
  sahipsiz: { satir: number; sutun: number }[] = [];
  votes = { tr: 0, en: 0 };
  /** Yalnız dönüştürücü istediğinde dolar. / Filled only when the converter asks. */
  words: Word[] | undefined;
  /** Noktalı yolun parçaları; koşul dili her parçayı ayrı çözer. / Tokens of a dotted path, used by conditions. */
  segments = new Map<Deger, Belirtec[]>();
  constructor(bel: Belirtec[]) {
    this.bel = bel;
  }
  simdi(): Belirtec { return this.bel[this.p]; }
  sonraki(): Belirtec | undefined { return this.bel[this.p + 1]; }
  ilerle(): Belirtec { return this.bel[this.p++]; }
  bitti(): boolean { return this.simdi().tur === "dosyaSonu"; }
  /** Ardışık /// satırlarını tek belgeye toplar (DIL-2.2). */
  belgeTopla(): { metin: string; satir: number; sutun: number } | undefined {
    if (this.simdi().tur !== "belge") return undefined;
    const ilk = this.simdi();
    const satirlar: string[] = [];
    while (this.simdi().tur === "belge") satirlar.push(this.ilerle().deger);
    return { metin: satirlar.join("\n"), satir: ilk.satir, sutun: ilk.sutun };
  }
  bekle(tur: BelirtecTuru, ne: string, ingilizceNe: string): Belirtec {
    if (this.simdi().tur !== tur) {
      const bulunan = this.simdi().deger || this.simdi().tur;
      const ingilizceBulunan = this.simdi().deger || (this.simdi().tur === "dosyaSonu" ? "end of file" : this.simdi().tur);
      throw new SozDizimHatasi(
        `${ne} bekleniyordu, "${bulunan}" bulundu.`,
        this.simdi().satir, this.simdi().sutun,
        `${ingilizceNe} was expected, "${ingilizceBulunan}" was found.`,
      );
    }
    return this.ilerle();
  }
  /**
   * Belirtecin asıl adı. Sözcük iki dilde ayrı yazılıyorsa oy verir. Emoji yazımı oy vermez.
   * The canonical name of a token. It votes when the two languages spell it differently; emoji never votes.
   */
  canonical(t: Belirtec, table: WordPair, role: WordRole, field?: string): string {
    if (t.written !== undefined) return t.deger;
    let name = table.toTr.get(t.deger);
    if (name !== undefined) {
      if (name === t.deger) return name;
      this.votes.en++;
    } else {
      const english = table.toEn.get(t.deger);
      if (english === undefined || english === t.deger) return t.deger;
      this.votes.tr++;
      name = t.deger;
    }
    this.words?.push({ line: t.satir, column: t.sutun, written: t.deger, canonical: name, role, ...(field !== undefined ? { field } : {}) });
    return name;
  }
  /** Adı çözer ve gerekirse yazımı taşır. / Resolves the name and carries the spelling when needed. */
  named<T extends { ad: string; written?: string }>(target: T, t: Belirtec, table: WordPair, role: WordRole, field?: string): T {
    target.ad = this.canonical(t, table, role, field);
    const written = t.written ?? t.deger;
    if (written !== target.ad) target.written = written;
    return target;
  }
}

/** .sar belirteçlerini söz dizim ağacına ayrıştırır. */
export function ayristir(belirtecler: Belirtec[]): Program {
  return parse(new Okuyucu(belirtecler));
}

/** Ağacı ve dosyadaki bütün sözlük sözcüklerini verir (dönüştürücü). / The tree plus every vocabulary word of the file (converter). */
export function parseWithWords(tokens: Belirtec[]): { program: Program; words: readonly Word[] } {
  const reader = new Okuyucu(tokens);
  reader.words = [];
  return { program: parse(reader), words: reader.words };
}

/** Kırık dosyada hata yerine kadar sayılan oylar hatayla birlikte taşınır. / A broken file carries the votes counted before the error. */
function parse(ok: Okuyucu): Program {
  try { return parseProgram(ok); }
  catch (error) {
    if (error instanceof SozDizimHatasi) error.votes = ok.votes;
    throw error;
  }
}

function parseProgram(ok: Okuyucu): Program {
  const bildirimler: Dugum[] = [];
  while (!ok.bitti()) {
    const belge = ok.belgeTopla();                    // /// bloğu (DIL-2.2)
    if (belge && ok.bitti()) {
      ok.sahipsiz.push({ satir: belge.satir, sutun: belge.sutun });
      break;
    }
    const d = ayristirBildirim(ok);
    if (belge) d.belge = belge.metin;
    bildirimler.push(d);
  }
  return {
    bildirimler,
    ...(ok.sahipsiz.length ? { sahipsizBelgeler: ok.sahipsiz } : {}),
    ...(ok.votes.tr !== ok.votes.en ? { language: ok.votes.tr > ok.votes.en ? "tr" as const : "en" as const } : {}),
    votes: ok.votes,
  };
}

function ayristirBildirim(ok: Okuyucu): Dugum {
  const t = ok.simdi();
  if (t.tur !== "ad") {
    const bulunan = t.deger || t.tur;
    throw new SozDizimHatasi(
      `Bildirim başında bir ad bekleniyordu (widget tipi · çağır · Tip · Kural), "${bulunan}" bulundu.`,
      t.satir, t.sutun,
      `A name was expected at the start of the declaration (widget type · çağır · Tip · Kural); "${bulunan}" was found.`,
    );
  }
  // `call (` bir anahtar sözcük değildir; `call` ancak bir KOD ile çağrı olur. / `call (` is not the keyword.
  if (t.deger === "çağır" || (t.deger === "call" && ok.sonraki()?.tur !== "parenAç")) return ayristirCagir(ok);
  if (t.deger === "Tip" || t.deger === "Type") return ayristirTanim(ok, "tipTanım");
  if (t.deger === "Kural" || t.deger === "Rule") return ayristirTanim(ok, "kuralTanım");
  return ayristirWidget(ok);
}

// çağır KOD [@mühür:<hash>]  (DIL-1.4 · doğuş-rehberi turu) — parametresiz, gövdesiz;
// opsiyonel mühür pini `mühür` parametresi olarak taşınır (hedef içerik-hash'i).
function ayristirCagir(ok: Okuyucu): Dugum {
  const anahtar = ok.ilerle(); // çağır | call
  ok.canonical(anahtar, KEYWORDS, "keyword");
  const kod = ok.bekle("ad", "çağrılacak KOD (örn. FLUTTER)", "the code to call (for example FLUTTER)");
  const parametreler: Param[] = [];
  if (ok.simdi().tur === "mühür") {
    const m = ok.ilerle();
    // Sözcük `@` iminden sonra başlar. / The word starts after the `@` sign.
    const word: Belirtec = { tur: "ad", deger: m.written ?? "mühür", satir: m.satir, sutun: m.sutun + 1 };
    parametreler.push(ok.named<Param>({
      ad: "mühür",
      deger: { tur: "metin", metin: m.deger, satir: m.satir, sutun: m.sutun },
      satir: m.satir, sutun: m.sutun,
    }, word, KEYWORDS, "keyword"));
  }
  return withKeyword(dugum("çağır", kod.deger, parametreler, [], [], anahtar), anahtar, "çağır");
}

// Tip Ad(...) {...}  /  Kural ad(...) {...}  (TIP-1 · DIL-3)
function ayristirTanim(ok: Okuyucu, tur: DugumTuru): Dugum {
  const anahtar = ok.ilerle(); // Tip | Kural | Type | Rule
  ok.canonical(anahtar, KEYWORDS, "keyword");
  const ad = ok.bekle(
    "ad", tur === "tipTanım" ? "tip adı" : "kural adı",
    tur === "tipTanım" ? "a type name" : "a rule name",
  );
  const parametreler = ayristirParamListesi(ok);
  const { ozellikler, cocuklar } = ayristirGovde(ok);
  const keyword = tur === "tipTanım" ? "Tip" : "Kural";
  settleValues(ok, keyword, parametreler, ozellikler);
  const node = withKeyword(dugum(tur, ad.deger, parametreler, ozellikler, cocuklar, anahtar), anahtar, keyword);
  // Yerleşik bir tipi yeniden tanımlayan ad iki dilde aynı tiptir; başka her ad kullanıcınındır.
  // A name that redefines a built-in type is that type in both languages; every other name belongs to the user.
  return tur === "tipTanım" ? ok.named(node, ad, TYPES, "type") : node;
}

/** `Rule` ya da `📞` gibi başka bir yazımı düğüme ekler. / Adds another spelling of the keyword to the node. */
function withKeyword(node: Dugum, t: Belirtec, canonical: string): Dugum {
  const written = t.written ?? t.deger;
  if (written !== canonical) node.writtenKeyword = written;
  return node;
}

// Tip(...) {...}  (DIL-1.3) — widget bildirimi.
function ayristirWidget(ok: Okuyucu): Dugum {
  const isim = ok.ilerle(); // tip adı
  const node = ok.named(dugum("widget", isim.deger, [], [], [], isim), isim, isim.deger === "Type" ? KEYWORDS : TYPES, "type");
  node.parametreler = ayristirParamListesi(ok);
  const { ozellikler, cocuklar } = ayristirGovde(ok);
  node.ozellikler = ozellikler;
  node.cocuklar = cocuklar;
  settleValues(ok, node.ad, node.parametreler, ozellikler);
  return node;
}

// ── DEĞER SÖZCÜKLERİ / VALUE WORDS ───────────────────────────────────────────
//   Bir değerin karşılığı tipe ve alana bağlıdır; ikisi de düğüm okununca bilinir.
//   The meaning of a value depends on the type and the field; both are known once
//   the node has been read.

function settleValues(ok: Okuyucu, type: string, params: Param[], props: Param[]): void {
  for (const list of [params, props]) for (const p of list) {
    // `koşul` ve `durunca` bir koşul dili taşır. / These two fields carry the condition language.
    if (p.ad === "koşul" || p.ad === "durunca") settleCondition(ok, p.deger, params);
    else settleValue(ok, type, p);
  }
}

/** Ağaçtaki değeri asıl adına çevirir. / Turns a value of the tree into its canonical name. */
function settleWord(ok: Okuyucu, d: Deger, table: WordPair, role: WordRole, field?: string): void {
  const word = d.metin!;
  if (d.written !== undefined) return;                                     // emoji
  // Tırnaklı değer de tanınır; fakat metindir: oy vermez ve dönüştürücü ona dokunmaz.
  // A quoted value is understood too, but it is text: no vote, and the converter leaves it alone.
  const name = d.tur === "metin" ? table.toTr.get(word) ?? word
    : ok.canonical({ tur: "ad", deger: word, satir: d.satir, sutun: d.sutun }, table, role, field);
  if (name !== word) { d.metin = name; d.written = word; }
}

function settleValue(ok: Okuyucu, type: string, p: Param): void {
  const field = p.ad, d = p.deger;
  const table = valueTable(field, type);
  if (d.tur === "kod" && !table?.toTr.has(d.metin!) && !table?.toEn.has(d.metin!)) {
    if (FIELDS.toEn.has(field)) settleWord(ok, d, BOOLEANS, "keyword");      // dayanaksız: evet
    return;
  }
  const own = mapKeyTable(field);
  const contract = field === "alanlar" || field === "istek" || field === "yanıt";
  if (!table && !own && !contract) return;
  walk(d, 0);

  function walk(v: Deger, depth: number): void {
    if (table && (v.tur === "kod" || (v.tur === "metin" && depth === 0))) settleWord(ok, v, table, "value", field);
    for (const item of v.ogeler ?? []) walk(item, depth);
    for (const c of v.ciftler ?? []) {
      // Harita anahtarı ancak dilin kendisininse çevrilir; `alanlar`, `terimler`, `raflar`,
      // `istek` ve `yanıt` anahtarları kullanıcınındır.
      // A map key is translated only when the language owns it; the others belong to the user.
      if (own && depth === 0) {
        rename(c, own, field);
        // `kişiler: [ { rol: kurucu } ]` — anahtarın kendi değerleri olabilir. / The key may have closed values of its own.
        const inner = c.deger.tur === "kod" || c.deger.tur === "metin" ? valueTable(c.ad, type) : undefined;
        if (inner) settleWord(ok, c.deger, inner, "value", c.ad);
      }
      if (contract && (field !== "alanlar" || depth === 0)) settleContract(c.deger, field === "alanlar" && depth === 0);
      walk(c.deger, depth + 1);
    }
  }
  function rename(c: HaritaCifti, keys: WordPair, keyField: string): void {
    if (c.written !== undefined) return;
    ok.named(c, { tur: "ad", deger: c.ad, satir: c.satir, sutun: c.sutun }, keys, "mapKey", keyField);
  }
  /** `eposta: metin` ve `eposta: { tür: metin, zorunlu: evet }` / contract words of a field, short and long form. */
  function settleContract(v: Deger, detailed: boolean): void {
    if (v.tur === "kod") settleWord(ok, v, CONTRACT_WORDS, "contract");
    if (!detailed) return;
    for (const c of v.ciftler ?? []) {
      rename(c, mapKeyTable("alanlar.*")!, "alanlar.*");
      if (c.deger.tur !== "kod") continue;
      if (c.ad === "tür") settleWord(ok, c.deger, CONTRACT_WORDS, "contract");
      else settleWord(ok, c.deger, BOOLEANS, "keyword");
    }
  }
}

/**
 * Koşul dili: `adım.durum == geliştirmede ve değil adım.görev`. Kök bir tipin küçük yazımı, parçalar alan
 * adıdır; karşı taraf alanın değer çizelgesini kullanır. Kuralın kendi parametresi bir alan gibi okunur.
 * Condition language: the root is a type in lower case, the segments are fields and the other side uses the
 * values of that field. A parameter of the rule itself reads like a field.
 */
function settleCondition(ok: Okuyucu, d: Deger, params: readonly Param[]): void {
  if (d.tur === "erişim") { settlePath(ok, d); return; }
  if (d.tur === "kod") { settleWord(ok, d, FIELDS, "field"); return; }
  if (d.tur !== "ifade") return;
  const { sol: left, sag: right } = d;
  if (!left || !right || !KARSILASTIRMA.has(d.islem!)) {
    if (left) settleCondition(ok, left, params);
    if (right) settleCondition(ok, right, params);
    return;
  }
  for (const side of [left, right]) if (side.tur === "erişim" || side.tur === "ifade") settleCondition(ok, side, params);
  // Çıplak ad düğümün kendi alanıdır: `güven >= 0.7`. / A bare name on the left is a field of the node itself.
  const bareField = left.tur === "kod" && right.tur !== "erişim";
  if (bareField) settleWord(ok, left, FIELDS, "field");
  settleOperand(right, left);
  if (!bareField) settleOperand(left, right);

  function settleOperand(value: Deger, other: Deger): void {
    if (value.tur !== "kod" && value.tur !== "metin") return;
    if (other.tur !== "erişim" && other.tur !== "kod") return;
    const path = other.metin!.split("."), field = path.at(-1)!;
    const type = path.length > 1 ? path[0]!.charAt(0).toLocaleUpperCase("tr") + path[0]!.slice(1) : undefined;
    const table = (type === undefined ? undefined : valueTable(field, type)) ?? valueTable(field);
    if (table && (table.toEn.has(value.metin!) || table.toTr.has(value.metin!))) settleWord(ok, value, table, "value", field);
    else if (value.tur === "kod" && params.some((p) => p.ad === (FIELDS.toTr.get(value.metin!) ?? value.metin))) settleWord(ok, value, FIELDS, "field");
    else if (value.tur === "kod") settleWord(ok, value, CONDITION_WORDS, "keyword");
  }
}

function settlePath(ok: Okuyucu, d: Deger): void {
  const tokens = ok.segments.get(d);
  if (!tokens) return;
  const last = tokens.length - 1;
  const isLength = (t: Belirtec): boolean => t.deger === "uzunluk" || t.deger === "length";
  const known = (t: Belirtec, table: WordPair): boolean => table.toEn.has(t.deger) || table.toTr.has(t.deger);
  const names = tokens.map((t, i) => {
    if (i === last && isLength(t)) return ok.canonical(t, KEYWORDS, "keyword");
    // `kod.uzunluk` alanın kendisidir; `adım.durum` içindeki `adım` köktür. / `id.length` names a field, `step.status` a root.
    if (i === 0 && !(last === 1 && isLength(tokens[1]!) && known(t, FIELDS)) && known(t, ROOTS)) return ok.canonical(t, ROOTS, "root");
    return ok.canonical(t, FIELDS, "field");
  });
  const name = names.join("."), written = d.metin!;
  if (name !== written) { d.metin = name; d.written = written; }
}

// "(" ( ad: değer , )* ")"
function ayristirParamListesi(ok: Okuyucu): Param[] {
  ok.bekle("parenAç", '"(" (parametre listesi başı)', '"(" (start of parameter list)');
  const params: Param[] = [];
  while (ok.simdi().tur !== "parenKapa" && !ok.bitti()) {
    const ad = ok.bekle("ad", "parametre adı", "a parameter name");
    ok.bekle("ikiNokta", '":" (parametre değeri için)', '":" (before the parameter value)');
    const deger = ayristirDeger(ok);
    params.push(ok.named({ ad: ad.deger, deger, satir: ad.satir, sutun: ad.sutun }, ad, FIELDS, "field"));
    if (ok.simdi().tur === "virgül") ok.ilerle();
    else break;
  }
  ok.bekle("parenKapa", '")" (parametre listesi sonu)', '")" (end of parameter list)');
  return params;
}

// "{" ( ad: değer  |  Tip(...)... )* "}"  — özellik ya da çocuk-widget
function ayristirGovde(ok: Okuyucu): { ozellikler: Param[]; cocuklar: Dugum[] } {
  const ozellikler: Param[] = [];
  const cocuklar: Dugum[] = [];
  if (ok.simdi().tur !== "süsAç") return { ozellikler, cocuklar };
  ok.ilerle(); // {
  while (ok.simdi().tur !== "süsKapa" && !ok.bitti()) {
    // /// belgesi (DIL-2.2): yalnız ÇOCUK-WIDGET'a bağlanır; özellik/ok/kapanış
    // altında kalırsa sahipsizdir (Denetçi uyarır).
    const belge = ok.belgeTopla();
    if (belge) {
      const cocukGeliyor = ok.simdi().tur === "ad" && ok.sonraki()?.tur !== "ikiNokta";
      if (!cocukGeliyor) {
        ok.sahipsiz.push({ satir: belge.satir, sutun: belge.sutun });
        continue; // özellik/ok/kapanış kendi turunda işlenir
      } else {
        const c = ayristirBildirim(ok);
        c.belge = belge.metin;
        cocuklar.push(c);
        if (ok.simdi().tur === "virgül") ok.ilerle();
        continue;
      }
    }
    // "--> KOD" akış şekeri (DIL-1.4): besler kenarının kısa yolu.
    if (ok.simdi().tur === "ok") {
      const okImi = ok.ilerle();
      const hedef = ok.bekle("ad", "akış hedefi KOD (örn. --> ADM-GIRIS)", "a flow target code (for example --> ADM-GIRIS)");
      ozellikler.push({
        ad: "besler",
        deger: { tur: "kod", metin: hedef.deger, satir: hedef.satir, sutun: hedef.sutun },
        satir: okImi.satir, sutun: okImi.sutun,
      });
    } else if (ok.simdi().tur === "ad" && ok.sonraki()?.tur === "ikiNokta") {
      // "ad :" ise özellik; değilse (örn. "Tip (") çocuk-widget bildirimi.
      const ad = ok.ilerle();
      ok.ilerle(); // :
      const deger = ayristirDeger(ok);
      ozellikler.push(ok.named({ ad: ad.deger, deger, satir: ad.satir, sutun: ad.sutun }, ad, FIELDS, "field"));
    } else {
      cocuklar.push(ayristirBildirim(ok));
    }
    if (ok.simdi().tur === "virgül") ok.ilerle();
  }
  ok.bekle("süsKapa", '"}" (gövde sonu)', '"}" (end of body)');
  return { ozellikler, cocuklar };
}

// değer := ifade zinciri (DIL-1.3) — atomlar DIL-1.3'ün mevcut değerleri.
// Öncelik (gevşekten sıkıya): veya < ve < karşılaştırma < +- < */% < değil < atom.
// Tek atomlu değer ESKİSİ GİBİ döner (geriye-uyum) — ifade yalnız işleç görülünce doğar.
function ayristirDeger(ok: Okuyucu): Deger {
  return ayristirVeya(ok);
}

function ikili(sol: Deger, islem: string, sag: Deger): Deger {
  return { tur: "ifade", islem, sol, sag, satir: sol.satir, sutun: sol.sutun };
}

/**
 * İmleç bu mantık işlecinde mi? İngilizce yazım ardından bir işlenen isterse işleçtir; `not: "…"` bir alandır
 * ve `x: not,` bir değerdir. Türkçe yazım bugünkü gibi her zaman işleçtir.
 * Is the cursor on this logical operator? The English spelling counts only when an operand follows; the Turkish
 * spelling is always the operator, as before.
 */
function atOperator(ok: Okuyucu, turkish: string, english: string): boolean {
  const t = ok.simdi();
  if (t.tur !== "ad") return false;
  if (t.deger === turkish) return true;
  return t.deger === english && OPERAND_START.has(ok.sonraki()?.tur ?? "dosyaSonu");
}
const OPERAND_START: ReadonlySet<BelirtecTuru> = new Set<BelirtecTuru>(["ad", "metin", "sayı", "anahtar", "parenAç", "köşeAç", "süsAç"]);

function ayristirVeya(ok: Okuyucu): Deger {
  let sol = ayristirVe(ok);
  while (atOperator(ok, "veya", "or")) {
    ok.canonical(ok.ilerle(), KEYWORDS, "keyword");
    sol = ikili(sol, "veya", ayristirVe(ok));
  }
  return sol;
}

function ayristirVe(ok: Okuyucu): Deger {
  let sol = ayristirKarsilastirma(ok);
  while (atOperator(ok, "ve", "and")) {
    ok.canonical(ok.ilerle(), KEYWORDS, "keyword");
    sol = ikili(sol, "ve", ayristirKarsilastirma(ok));
  }
  return sol;
}

const KARSILASTIRMA = new Set(["==", "!=", "<", "<=", ">", ">="]);

function ayristirKarsilastirma(ok: Okuyucu): Deger {
  const sol = ayristirToplama(ok);
  if (ok.simdi().tur === "işleç" && KARSILASTIRMA.has(ok.simdi().deger)) {
    const islem = ok.ilerle().deger;
    return ikili(sol, islem, ayristirToplama(ok));
  }
  return sol;
}

function ayristirToplama(ok: Okuyucu): Deger {
  let sol = ayristirCarpma(ok);
  while (ok.simdi().tur === "işleç" && (ok.simdi().deger === "+" || ok.simdi().deger === "-")) {
    const islem = ok.ilerle().deger;
    sol = ikili(sol, islem, ayristirCarpma(ok));
  }
  return sol;
}

function ayristirCarpma(ok: Okuyucu): Deger {
  let sol = ayristirBirim(ok);
  while (ok.simdi().tur === "işleç" && (ok.simdi().deger === "*" || ok.simdi().deger === "/" || ok.simdi().deger === "%")) {
    const islem = ok.ilerle().deger;
    sol = ikili(sol, islem, ayristirBirim(ok));
  }
  return sol;
}

function ayristirBirim(ok: Okuyucu): Deger {
  if (atOperator(ok, "değil", "not")) {
    const t = ok.ilerle();
    ok.canonical(t, KEYWORDS, "keyword");
    return { tur: "ifade", islem: "değil", sag: ayristirBirim(ok), satir: t.satir, sutun: t.sutun };
  }
  return ayristirAtom(ok);
}

// metin | kod | sayı | #anahtar | kullanıcı.ad | [ liste ] | Ad(...) widget | { harita }
function ayristirAtom(ok: Okuyucu): Deger {
  const t = ok.simdi();
  if (t.tur === "metin") { ok.ilerle(); return { tur: "metin", metin: t.deger, satir: t.satir, sutun: t.sutun }; }
  if (t.tur === "sayı") { ok.ilerle(); return { tur: "sayı", metin: t.deger, satir: t.satir, sutun: t.sutun }; }
  if (t.tur === "anahtar") { ok.ilerle(); return { tur: "anahtar", metin: t.deger, satir: t.satir, sutun: t.sutun }; }
  if (t.tur === "parenAç") {
    // ( ifade ) — gruplama (DIL-1.3)
    ok.ilerle();
    const ic = ayristirDeger(ok);
    ok.bekle("parenKapa", '")" (ifade grubu sonu)', '")" (end of expression group)');
    return ic;
  }
  if (t.tur === "ad") {
    // Ad'ı "(" izliyorsa değer bir WIDGET'tır (örn. yasa: Yasa(...)).
    if (ok.sonraki()?.tur === "parenAç") {
      const dugum = ayristirWidget(ok);
      return { tur: "widget", dugum, satir: t.satir, sutun: t.sutun };
    }
    ok.ilerle();
    // Ad'ı "." izliyorsa nokta-erişimidir: kullanıcı.ad (DIL-1.3).
    if (ok.simdi().tur === "nokta") {
      const parts = [t];
      while (ok.simdi().tur === "nokta") {
        ok.ilerle(); // .
        parts.push(ok.bekle("ad", "erişim alanı (örn. kullanıcı.ad)", "an access field (for example user.name)"));
      }
      const path: Deger = { tur: "erişim", metin: parts.map((x) => x.deger).join("."), satir: t.satir, sutun: t.sutun };
      ok.segments.set(path, parts);
      return path;
    }
    return { tur: "kod", metin: t.deger, ...(t.written !== undefined ? { written: t.written } : {}), satir: t.satir, sutun: t.sutun };
  }
  if (t.tur === "köşeAç") {
    ok.ilerle(); // [
    const ogeler: Deger[] = [];
    while (ok.simdi().tur !== "köşeKapa" && !ok.bitti()) {
      ogeler.push(ayristirDeger(ok));
      if (ok.simdi().tur === "virgül") ok.ilerle();
      else break;
    }
    ok.bekle("köşeKapa", '"]" (liste sonu)', '"]" (end of list)');
    return { tur: "liste", ogeler, satir: t.satir, sutun: t.sutun };
  }
  if (t.tur === "süsAç") {
    ok.ilerle(); // {
    const ciftler: HaritaCifti[] = [];
    while (ok.simdi().tur !== "süsKapa" && !ok.bitti()) {
      const ad = ok.bekle("ad", "harita anahtarı", "a map key");
      ok.bekle("ikiNokta", '":" (harita değeri için)', '":" (before the map value)');
      const deger = ayristirDeger(ok);
      ciftler.push({ ad: ad.deger, ...(ad.written !== undefined ? { written: ad.written } : {}), deger, satir: ad.satir, sutun: ad.sutun });
      if (ok.simdi().tur === "virgül") ok.ilerle();
      else break;
    }
    ok.bekle("süsKapa", '"}" (harita sonu)', '"}" (end of map)');
    return { tur: "harita", ciftler, satir: t.satir, sutun: t.sutun };
  }
  // A09/C6 (bug-avı): değer konumundaki '-' en sık negatif-sayı denemesidir —
  // genel "Değer bekleniyordu" yerine yol gösteren özel mesaj (DIL-1.3: negatif
  // literal v1 dışı — bilinçli sınır, yasada beyanlı).
  if (t.tur === "işleç" && t.deger === "-") {
    throw new SozDizimHatasi(
      'Negatif sayı literali henüz desteklenmiyor — değeri pozitif tasarla (örneğin ceza: 5 ile ayrı bir yön alanı) ya da metin olarak tırnakla ("-5").',
      t.satir, t.sutun,
      'Negative number literals are not supported yet — model the value as positive (for example, use penalty: 5 with a separate direction field) or quote it as text ("-5").',
    );
  }
  const bulunan = t.deger || t.tur;
  throw new SozDizimHatasi(
    `Değer bekleniyordu (metin · KOD · sayı · liste · widget · harita · #anahtar · ifade), "${bulunan}" bulundu.`,
    t.satir, t.sutun,
    `A value was expected (text · CODE · number · list · widget · map · #key · expression); "${bulunan}" was found.`,
  );
}

function dugum(
  tur: DugumTuru, ad: string,
  parametreler: Param[], ozellikler: Param[], cocuklar: Dugum[],
  konum: Belirtec,
): Dugum {
  return { tur, ad, parametreler, ozellikler, cocuklar, satir: konum.satir, sutun: konum.sutun };
}
