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
import type { ProjectWords, WordPair, WordRole } from "./vocabulary.ts";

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

/** Bir sözcüğün çizelgedeki karşılığı: asıl adı ve oy verdiği dil. / What a table says about a word: its canonical name and the language it votes for. */
interface Known { readonly canonical: string; readonly vote?: "tr" | "en" }

/**
 * İki yön tek aramada birleşir. Asıl ad çizelgenin KENDİ dizgisidir: motor adları sonra binlerce kez karşılaştırır ve
 * aynı dizgiyi karşılaştırmak, dosyadan kesilmiş eşit bir dizgiyi karşılaştırmaktan çok daha ucuzdur.
 * Both directions in one lookup. The canonical name is the table's OWN string: the engine compares names thousands of
 * times later, and comparing the same string is much cheaper than comparing an equal one cut from the file.
 */
function indexed(table: WordPair): ReadonlyMap<string, Known> {
  const words = new Map<string, Known>();
  for (const [english, canonical] of table.toTr) words.set(english, english === canonical ? { canonical } : { canonical, vote: "en" });
  for (const [canonical, english] of table.toEn) if (!words.has(canonical)) words.set(canonical, english === canonical ? { canonical } : { canonical, vote: "tr" });
  return words;
}
const INDEXES = new WeakMap<WordPair, ReadonlyMap<string, Known>>();
function indexOf(table: WordPair): ReadonlyMap<string, Known> {
  let index = INDEXES.get(table);
  if (!index) INDEXES.set(table, index = indexed(table));
  return index;
}
const FIELD_INDEX = indexOf(FIELDS);

/** Belirteç dizisi üzerinde konumlu okuyucu. */
class Okuyucu {
  private bel: Belirtec[];
  private p = 0;
  /** Altında widget bulunmayan /// blokları (DIL-2.1 → sahipsiz-belge uyarısı). */
  sahipsiz: { satir: number; sutun: number }[] = [];
  votes = { tr: 0, en: 0 };
  /** Yalnız dönüştürücü istediğinde dolar. / Filled only when the converter asks. */
  words: Word[] | undefined;
  /** Projenin kendi değer sözcükleri; okuyucu dosya açmaz, çağıran verir. / Value words of the project, given by the caller. */
  project: ProjectWords | undefined;
  /** Noktalı yolun parçaları; koşul dili her parçayı ayrı çözer. / Tokens of a dotted path, used by conditions. */
  segments = new Map<Deger, Belirtec[]>();
  constructor(bel: Belirtec[]) {
    this.bel = bel;
  }
  simdi(): Belirtec { return this.bel[this.p]; }
  sonraki(): Belirtec | undefined { return this.bel[this.p + 1]; }
  peek(distance: number): Belirtec | undefined { return this.bel[this.p + distance]; }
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
      const bulunan = shown(this.simdi(), "tr"), ingilizceBulunan = shown(this.simdi(), "en");
      throw new SozDizimHatasi(
        `${ne} bekleniyordu, "${bulunan}" bulundu.`,
        this.simdi().satir, this.simdi().sutun,
        `${ingilizceNe.charAt(0).toUpperCase()}${ingilizceNe.slice(1)} was expected, "${ingilizceBulunan}" was found.`,
        usersWord(this.simdi()),
      );
    }
    return this.ilerle();
  }
  /**
   * Belirtecin asıl adı. Sözcük iki dilde ayrı yazılıyorsa oy verir. Emoji yazımı oy vermez.
   * The canonical name of a token. It votes when the two languages spell it differently; emoji never votes.
   */
  canonical(t: Belirtec, table: WordPair, role: WordRole, field?: string): string {
    return t.written !== undefined ? t.deger : this.resolve(t.deger, t, table, role, field);
  }
  /** `canonical` gibi; sözcük ağaçtaki bir değerden de gelebilir. / Like `canonical`; the word may also come from a value of the tree. */
  resolve(word: string, at: { satir: number; sutun: number }, table: WordPair, role: WordRole, field?: string): string {
    const known = (table === FIELDS ? FIELD_INDEX : indexOf(table)).get(word);
    if (known === undefined) return word;
    if (known.vote === undefined) return known.canonical;
    this.votes[known.vote]++;
    this.words?.push({ line: at.satir, column: at.sutun, written: word, canonical: known.canonical, role, ...(field !== undefined ? { field } : {}) });
    return known.canonical;
  }
  /** Adı çözer ve gerekirse yazımı taşır. / Resolves the name and carries the spelling when needed. */
  named<T extends { ad: string; written?: string }>(target: T, t: Belirtec, table: WordPair, role: WordRole, field?: string): T {
    target.ad = this.canonical(t, table, role, field);
    const written = t.written ?? t.deger;
    if (written !== target.ad) target.written = written;
    return target;
  }
}

/** Metni olmayan belirtecin okunan adı. / The readable name of a token without text. */
const WITHOUT_TEXT: Partial<Record<BelirtecTuru, readonly [string, string]>> = { dosyaSonu: ["dosya sonu", "end of file"], metin: ["metin", "text"], belge: ["belge", "document"] };
/** Bulunan belirteç; uzun ya da çok satırlı metnin yalnız başı. / The token that was found; only the start of a long text. */
function shown(t: Belirtec, lang: "tr" | "en"): string {
  if (t.deger === "") return WITHOUT_TEXT[t.tur]?.[lang === "tr" ? 0 : 1] ?? t.tur;
  const line = t.deger.trimStart().split("\n", 1)[0]!.trimEnd(), start = line.length > 60 ? line.slice(0, 57).trimEnd() : line;
  return start.length < t.deger.trim().length ? `${start} …` : t.deger;
}

/** Belirteç kullanıcının yazdığı bir sözse gösterilen hâli; adsız belirteç ve emoji dilindir. / The shown form of a word the user wrote; a token without text and an emoji belong to the language. */
const usersWord = (t: Belirtec): string | undefined => (t.deger === "" || (t.tur === "ad" && t.written !== undefined) ? undefined : shown(t, "tr"));

/** .sar belirteçlerini söz dizim ağacına ayrıştırır. */
export function ayristir(belirtecler: Belirtec[], project?: ProjectWords): Program {
  const reader = new Okuyucu(belirtecler);
  reader.project = project;
  return parse(reader);
}

/** Ağacı ve dosyadaki bütün sözlük sözcüklerini verir (dönüştürücü). / The tree plus every vocabulary word of the file (converter). */
export function parseWithWords(tokens: Belirtec[], project?: ProjectWords): { program: Program; words: readonly Word[] } {
  const reader = new Okuyucu(tokens);
  reader.words = [];
  reader.project = project;
  return { program: parse(reader), words: reader.words };
}

/** Kırık dosyada hata yerine kadar sayılan oylar hatayla birlikte taşınır. / A broken file carries the votes counted before the error. */
function parse(ok: Okuyucu): Program {
  try { return parseProgram(ok); }
  catch (thrown) {
    const error = nestingError(ok, thrown);
    if (error instanceof SozDizimHatasi) error.votes = ok.votes;
    throw error;
  }
}

/**
 * Yığını taşıran iç içelik de bir dosya hatasıdır; motor onunla düşmez, yerini söyler.
 * Nesting that overflows the stack is an error of the file too; the engine names the place instead of crashing.
 */
function nestingError(ok: Okuyucu, error: unknown): unknown {
  if (!(error instanceof RangeError)) return error;
  const { satir, sutun } = ok.simdi();
  return new SozDizimHatasi("Dosyadaki ayraçlar okunamayacak kadar iç içe.", satir, sutun, "The brackets of the file are nested too deeply to be read.");
}

/** Nöbet için: kaç ağaç kuruldu, kaçında sözcükler de toplandı? / For the guard: how many trees were built, and how many collected the words too? */
const counted = { trees: 0, withWords: 0 };
export function parseCounter(): { trees: number; withWords: number } { return { ...counted }; }
export function resetParseCounter(): void { counted.trees = 0; counted.withWords = 0; }

function parseProgram(ok: Okuyucu): Program {
  counted.trees++;
  if (ok.words) counted.withWords++;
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
    const bulunan = shown(t, "tr"), found = shown(t, "en");
    throw new SozDizimHatasi(
      `Bildirim başında bir ad bekleniyordu (widget tipi · çağır · Tip · Kural), "${bulunan}" bulundu.`,
      t.satir, t.sutun,
      `A name was expected at the start of the declaration (a type · çağır · Tip · Kural); "${found}" was found.`,
      usersWord(t),
    );
  }
  // `call (` bir anahtar sözcük değildir; `call` ancak bir KOD ile çağrı olur. / `call (` is not the keyword.
  if (t.deger === "çağır" || (t.deger === "call" && ok.sonraki()?.tur !== "parenAç")) return ayristirCagir(ok);
  // `Type (` ve `Rule (` de öyledir: bildirim yerinde bu ad kullanıcının kendi tipidir ve çevrilmez.
  // The same for `Type (` and `Rule (`: in the place of a declaration the name is a type of the user and is never translated.
  const ownType = ok.sonraki()?.tur === "parenAç" && OWN_TYPES.has(t.deger);
  if (t.deger === "Tip" || (t.deger === "Type" && !ownType)) return ayristirTanim(ok, "tipTanım");
  if (t.deger === "Kural" || (t.deger === "Rule" && !ownType)) return ayristirTanim(ok, "kuralTanım");
  return ayristirWidget(ok, ownType);
}

/** Türkçesi bildirim başında anahtar sözcük olan İngilizce adlar. / English names whose Turkish twin is a keyword at the start of a declaration. */
const OWN_TYPES: ReadonlySet<string> = new Set(["Type", "Rule"]);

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
  // `Rule(` ve `Type(` düğümleri kullanıcınındır; tanımları da adını korur. / Nodes `Rule(` and `Type(` belong to the user, and so does their definition.
  return tur === "tipTanım" && !OWN_TYPES.has(ad.deger) ? ok.named(node, ad, TYPES, "type") : node;
}

/** `Rule` ya da `📞` gibi başka bir yazımı düğüme ekler. / Adds another spelling of the keyword to the node. */
function withKeyword(node: Dugum, t: Belirtec, canonical: string): Dugum {
  const written = t.written ?? t.deger;
  if (written !== canonical) node.writtenKeyword = written;
  return node;
}

// Tip(...) {...}  (DIL-1.3) — widget bildirimi.
function ayristirWidget(ok: Okuyucu, ownType = false): Dugum {
  const isim = ok.ilerle(); // tip adı
  const node = dugum("widget", isim.deger, [], [], [], isim);
  if (!ownType) ok.named(node, isim, isim.deger === "Type" ? KEYWORDS : TYPES, "type");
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
  for (const p of params) settleField(ok, type, p, params);
  for (const p of props) settleField(ok, type, p, params);
}

function settleField(ok: Okuyucu, type: string, p: Param, params: readonly Param[]): void {
  if (CONDITION_FIELDS.has(p.ad)) settleCondition(ok, p.deger, params);
  else settleValue(ok, type, p);
}

/** Koşul dili taşıyan alanlar. / The fields that carry the condition language. */
const CONDITION_FIELDS: ReadonlySet<string> = new Set(["koşul", "durunca", "açılmaKoşulu"]);

/** Ağaçtaki değeri asıl adına çevirir. / Turns a value of the tree into its canonical name. */
function settleWord(ok: Okuyucu, d: Deger, table: WordPair, role: WordRole, field?: string): void {
  const word = d.metin!;
  if (d.written !== undefined) return;                                     // emoji
  // Tırnaklı değer de tanınır; fakat metindir: oy vermez ve dönüştürücü ona dokunmaz.
  // A quoted value is understood too, but it is text: no vote, and the converter leaves it alone.
  const name = d.tur === "metin" ? table.toTr.get(word) ?? word
    : ok.resolve(word, d, table, role, field);
  if (name !== word) { d.metin = name; d.written = word; }
}

function settleValue(ok: Okuyucu, type: string, p: Param): void {
  const field = p.ad, d = p.deger, added = ok.project?.get(field);
  const words = valueTable(field, type);
  // İki çizelgenin ortak sözcüğü yoktur (projectWords). / The two tables share no word.
  const table = words && added ? { toTr: new Map([...words.toTr, ...added.toTr]), toEn: new Map([...words.toEn, ...added.toEn]) } : words ?? added;
  // Alanların çoğu tek bir metin ya da kod taşır; onlar için aşağıdaki gezinti kurulmaz.
  // Most fields hold a single text or code; the walk below is not set up for them.
  if (d.tur === "kod" || d.tur === "metin") {
    if (inTable(table, d.metin!)) settleWord(ok, d, table, "value", field);
    else if (d.tur === "kod" && FIELDS.toEn.has(field)) settleWord(ok, d, BOOLEANS, "keyword");      // dayanaksız: evet
    return;
  }
  const own = mapKeyTable(field);
  const contract = field === "alanlar" || field === "istek" || field === "yanıt";
  if (table || own || contract) settleNested(ok, type, field, d, table, own, contract);
}

/** Liste ya da harita taşıyan alan. / A field that holds a list or a map. */
function settleNested(ok: Okuyucu, type: string, field: string, d: Deger, table: WordPair | undefined, own: WordPair | undefined, contract: boolean): void {
  walk(d, 0, false);

  /** `insideField`: uzun yazılmış bir alanın içi; anahtarları bir kez okunmuştur. / Inside the long form of a field; its keys are already read. */
  function walk(v: Deger, depth: number, insideField: boolean): void {
    if (table && (v.tur === "kod" || (v.tur === "metin" && depth === 0))) settleWord(ok, v, table, "value", field);
    for (const item of v.ogeler ?? []) walk(item, depth, insideField);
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
      const detailed = contract && !insideField && (field === "alanlar" || isLongForm(c.deger));
      if (contract && !insideField) settleContract(c.deger, detailed);
      walk(c.deger, depth + 1, insideField || detailed);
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
 * `istek` ve `yanıt` iç içe nesne de taşır: `{ tür: metin, zorunlu: evet }` bir alanın uzun yazımıdır,
 * `{ tür: metin, ad: metin }` ise `tür` adlı alanı olan bir nesnedir.
 * `istek` and `yanıt` also hold nested objects: the first is the long form of one field, the second an object with a field `tür`.
 */
function isLongForm(v: Deger): boolean {
  const pairs = v.ciftler ?? [], keys = mapKeyTable("alanlar.*")!;
  const known = (table: WordPair, word: string): boolean => table.toEn.has(word) || table.toTr.has(word);
  const contractWord = (c: HaritaCifti): boolean => c.deger.tur === "kod" && known(CONTRACT_WORDS, c.deger.metin!);
  return pairs.some((c) => (keys.toTr.get(c.ad) ?? c.ad) === "tür" && contractWord(c))
    && pairs.every((c) => known(keys, c.ad) || !contractWord(c));
}

/**
 * Koşul dili: `adım.durum == geliştirmede ve değil adım.görev`. Kök bir tipin küçük yazımı, parçalar alan
 * adıdır; karşı taraf alanın değer çizelgesini kullanır. Kuralın kendi parametresi bir alan gibi okunur.
 * Condition language: the root is a type in lower case, the segments are fields and the other side uses the
 * values of that field. A parameter of the rule itself reads like a field.
 */
function settleCondition(ok: Okuyucu, d: Deger, params: readonly Param[], seen: { compared?: Compared } = {}): void {
  for (const part of operands(d)) {
    if (part.tur === "erişim") settlePath(ok, part);
    // `durum == beklemede veya geliştirmede`: çıplak ad önce son karşılaştırmanın değeridir, sonra bir alandır.
    // A bare name is first a value of the last comparison, then a field.
    else if (part.tur === "kod") settleBare(ok, part, seen.compared);
    else if (part.tur !== "ifade") continue;
    else if (part.sol && part.sag && KARSILASTIRMA.has(part.islem!)) seen.compared = settleComparison(ok, part.sol, part.sag, params);
    // Sağdaki ayraçlı zincir ya da `değil` / a chain on the right side, or `değil`
    else if (part.sag) settleCondition(ok, part.sol ? part : part.sag, params, seen);
  }
}

/** Son karşılaştırmanın alanı ve kapalı değerleri. / The field of the last comparison and its closed values. */
interface Compared { field: string; table: WordPair }

/**
 * `a ve b ve c` zincirinin işlenenleri, soldan sağa. Zincir sola yaslanır ve binlerce parça taşıyabilir; bu yüzden özyineleme yoktur.
 * The operands of a chain, left to right. It leans to the left and may be thousands of parts long, so there is no recursion.
 */
function operands(d: Deger): Deger[] {
  const parts: Deger[] = [];
  let at = d;
  while (at.tur === "ifade" && at.sol && at.sag && !KARSILASTIRMA.has(at.islem!)) { parts.push(at.sag); at = at.sol; }
  return [...parts, at].reverse();
}

/** `değil adım.durum` içindeki `adım.durum`. / The operand below any `değil`. */
function withoutNot(d: Deger): Deger {
  let at = d;
  while (at.tur === "ifade" && at.islem === "değil" && at.sag) at = at.sag;
  return at;
}

const inTable = (table: WordPair | undefined, word: string): table is WordPair => table !== undefined && (table.toEn.has(word) || table.toTr.has(word));

function settleBare(ok: Okuyucu, d: Deger, compared: Compared | undefined): void {
  if (inTable(compared?.table, d.metin!)) settleWord(ok, d, compared!.table, "value", compared!.field);
  else if (inTable(CONDITION_WORDS, d.metin!)) settleWord(ok, d, CONDITION_WORDS, "keyword");
  else settleWord(ok, d, FIELDS, "field");
}

/** Bir karşılaştırmanın iki yanı: biri alanı, öteki değeri söyler. / One side of a comparison names the field, the other the value. */
function settleComparison(ok: Okuyucu, left: Deger, right: Deger, params: readonly Param[]): Compared | undefined {
  const l = withoutNot(left), r = withoutNot(right);
  // Çıplak ad düğümün kendi alanıdır: `güven >= 0.7`. / A bare name is a field of the node itself.
  const subject = [l, r].find((side) => side.tur === "erişim") ?? [l, r].find((side) => side.tur === "kod");
  let compared: Compared | undefined;
  if (subject) {
    if (subject.tur === "erişim") settlePath(ok, subject); else settleWord(ok, subject, FIELDS, "field");
    const path = subject.metin!.split("."), field = path.at(-1)!;
    const type = path.length > 1 ? path[0]!.charAt(0).toLocaleUpperCase("tr") + path[0]!.slice(1) : undefined;
    const table = (type === undefined ? undefined : valueTable(field, type)) ?? valueTable(field);
    if (table) compared = { field, table };
  }
  if (l !== subject) settleOperand(l);
  if (r !== subject) settleOperand(r);
  return compared;

  function settleOperand(value: Deger): void {
    if (value.tur === "erişim") { settlePath(ok, value); return; }
    if (value.tur === "liste") { value.ogeler?.forEach(settleOperand); return; }
    if (value.tur === "ifade") {
      // `durum == (beklemede veya bloklu)` değer taşır; `a * 2` ve iç içe karşılaştırma koşul gibi okunur.
      // The group holds values; arithmetic and a nested comparison are read like a condition.
      if (value.islem === "ve" || value.islem === "veya") operands(value).forEach(settleOperand);
      else if (value.islem === "değil") settleOperand(withoutNot(value));
      else settleCondition(ok, value, params);
      return;
    }
    if (value.tur !== "kod" && value.tur !== "metin") return;
    const word = value.metin!;
    if (inTable(compared?.table, word)) settleWord(ok, value, compared!.table, "value", compared!.field);
    else if (value.tur !== "kod") return;
    else if (params.some((p) => p.ad === (FIELDS.toTr.get(word) ?? word))) settleWord(ok, value, FIELDS, "field");
    else settleWord(ok, value, CONDITION_WORDS, "keyword");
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
    // `düğüm.durum` kapsamdaki her düğümdür. / `node.status` is any node of the scope.
    if (i === 0 && (t.deger === "düğüm" || t.deger === "node")) return ok.canonical(t, KEYWORDS, "keyword");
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
  // Değerlerin çoğu tek belirteçtir; ardından virgül ya da kapanış geliyorsa işleç aranmaz.
  // Most values are one token; with a comma or a closing bracket behind it there is no operator to look for.
  const next = ok.sonraki();
  if (next !== undefined && ENDS_VALUE.has(next.tur)) {
    const t = ok.simdi();
    if (t.tur === "metin" || t.tur === "sayı" || (t.tur === "ad" && t.deger !== "değil")) return ayristirAtom(ok);
  }
  return ayristirVeya(ok);
}
const ENDS_VALUE: ReadonlySet<BelirtecTuru> = new Set<BelirtecTuru>(["virgül", "parenKapa", "köşeKapa", "süsKapa"]);

function ikili(sol: Deger, islem: string, sag: Deger): Deger {
  return { tur: "ifade", islem, sol, sag, satir: sol.satir, sutun: sol.sutun };
}

/**
 * İmleç bu mantık işlecinde mi? İngilizce yazım ardından bir işlenen isterse işleçtir; `not: "…"` bir alandır,
 * `x: not,` bir değerdir ve virgülsüz gövdede `or( kod: B )` bir çocuk düğümdür. Türkçe yazım her zaman işleçtir.
 * Is the cursor on this logical operator? The English spelling counts only when an operand follows: `not: "…"` is a
 * field, `x: not,` a value, and in a body without commas `or( id: B )` is a child node. Turkish is always the operator.
 */
function atOperator(ok: Okuyucu, turkish: string, english: string): boolean {
  const t = ok.simdi();
  if (t.tur !== "ad") return false;
  if (t.deger === turkish) return true;
  const next = ok.sonraki();
  if (t.deger !== english || !next || !OPERAND_START.has(next.tur)) return false;
  if (next.tur === "parenAç") return holdsExpression(ok, 1);
  if (english !== "not" || next.tur !== "ad") return true;
  // `etiket: not` satırından sonra gelen alan ya da düğüm işlenen değildir. / A field or a node after the line `label: not` is no operand.
  const after = ok.peek(2);
  if (after?.tur === "ikiNokta") return false;
  if (next.satir === t.satir) return true;
  return after?.tur === "parenAç" ? (next.deger === "not" || next.deger === "değil") && holdsExpression(ok, 2)
    : !(after?.tur === "ad" && DECLARATION_WORDS.has(next.deger));
}

/** Açılan ayraçta ifade mi var, yoksa bir düğümün parametreleri mi? / Does the bracket hold an expression, or the parameters of a node? */
function holdsExpression(ok: Okuyucu, distance: number): boolean {
  const first = ok.peek(distance + 1);
  return first?.tur !== "parenKapa" && !(first?.tur === "ad" && ok.peek(distance + 2)?.tur === "ikiNokta");
}
const DECLARATION_WORDS: ReadonlySet<string> = new Set(["çağır", "call", "Tip", "Type", "Kural", "Rule"]);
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
    return t.written === undefined ? { tur: "kod", metin: t.deger, satir: t.satir, sutun: t.sutun }
      : { tur: "kod", metin: t.deger, written: t.written, satir: t.satir, sutun: t.sutun };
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
      ciftler.push(ad.written === undefined ? { ad: ad.deger, deger, satir: ad.satir, sutun: ad.sutun }
        : { ad: ad.deger, written: ad.written, deger, satir: ad.satir, sutun: ad.sutun });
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
  const bulunan = shown(t, "tr"), found = shown(t, "en");
  throw new SozDizimHatasi(
    `Değer bekleniyordu (metin · KOD · sayı · liste · widget · harita · #anahtar · ifade), "${bulunan}" bulundu.`,
    t.satir, t.sutun,
    `A value was expected (text · CODE · number · list · widget · map · #key · expression); "${found}" was found.`,
    usersWord(t),
  );
}

function dugum(
  tur: DugumTuru, ad: string,
  parametreler: Param[], ozellikler: Param[], cocuklar: Dugum[],
  konum: Belirtec,
): Dugum {
  return { tur, ad, parametreler, ozellikler, cocuklar, satir: konum.satir, sutun: konum.sutun };
}
