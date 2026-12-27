// ═══════════════════════════════════════════════════════════════════════════
// ingilizce-yuz.test.ts — 🌐 İNGİLİZCE YÜZ / THE ENGLISH FACE (IKD-EDT-A03)
//
//   KURAL DEĞİŞTİ (Founder hükmü 2026-12-26 · OZK-20). Bu dosya 2026-10-10 tarihli
//   eski kuralı koruyordu: "dosya her dilde Türkçe görünür, İngilizce metin de
//   dosyadaki Türkçe adı anar." O kural kalktı ve bu nöbetler açıkça yenisiyle
//   değiştirildi: Sarmal iki dilde de yazılır; cümle okuyanın dilindedir, ad ise
//   panelde arayüzün, editör yüzünde dosyanın dilindedir. İkisi de İngilizceyse
//   metinde tek bir Türkçe dil sözcüğü kalmaz.
//   THE RULE CHANGED. This file used to guard the old rule, "the file looks Turkish in
//   every language and English texts name the Turkish words". That rule is gone and
//   these guards were replaced openly: Sarmal is written in both languages; the
//   sentence follows the reader, the name follows the interface in a panel and the
//   file in the editor. When both are English, no Turkish word of the language is left.
//
//   ① BİNDİRME. İngilizce dosyada gerçek metindir, boya değildir: kaynak metni
//     saydamlaştıran ya da satırın içine harf boyayan bir dekor yasak kalır.
//     English is real text in the file and never paint.
//   ② TÜRKÇE YÜZ. Türkçe dosyanın üstüne boyanan her şey arayüzün dilinden bağımsızdır.
//   ③ İPUCU BALONLARI. Her tipin İngilizce balonu Türkçesiyle aynı bölümleri taşır;
//     İngilizce dosyada Türkçe sözcük, Türkçe dosyada çözülmemiş jeton kalmaz.
//     The English hover of every type has the same sections as the Turkish one.
//   ④ ARAYÜZ METİNLERİ. Katalog, paket metinleri, tanıtım sayfaları ve sözlük
//     düzyazısı yeni ölçerden geçer (cekirdek/src/mixed-language.ts); adlar sözlükten gelir.
//     Catalogue, package texts, walkthrough and dictionary prose pass the new meter.
//   ⑤ ŞEMA ALANLARININ TARİFİ iki dilin adlarıyla da okunur.
//   ⑥ DOSYAYA YAZILAN ÖNERİ. Türkçe dosyaya Türkçe ad yazılır, arayüz hangi dilde olursa olsun.
// ═══════════════════════════════════════════════════════════════════════════

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dogusYaz } from "../../cekirdek/src/dogus.ts";
import { COMMAND_ALIASES, FLAG_ALIASES } from "../../cekirdek/src/command-texts.ts";
import { foreignWords } from "../../cekirdek/src/mixed-language.ts";
import { adJetonlariniCoz, sozlukDuzYazisi } from "../../cekirdek/src/cevir.ts";
import { canonicalOf, wordFor, wordTable } from "../../cekirdek/src/vocabulary.ts";
import { SABIT_TANI_KODLARI } from "../../cekirdek/src/tani-sicili.ts";
import { siniflamaYukle } from "../../cekirdek/src/siniflama.ts";
import { etkinlestir, geciciAlan, kabukTemizle, type EtkinEklenti, type KabukKaydi } from "./etkinlesme-kabugu.ts";
import { belgeKoy } from "./kabuk-kur.ts";
import { Position, Uri, workspace } from "./vscode-sahtesi.ts";
import { yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";
import { DURUM_CUBUGU_GIRDILERI, MAKINIST_ODAK_KOMUTU, SINYALLER_ODAK_KOMUTU } from "../src/yuzey-cekirdek.ts";

// Kabuğu içeri alan modüller kanca kurulduktan SONRA yüklenir (kabuk-kur.ts).
const { ipucuSaglayici } = await import("../src/ipucu.ts");
const { tamamlamaSaglayici } = await import("../src/tamamlama.ts");
const { imzaSaglayici } = await import("../src/imza.ts");
const yuzey = await import("../src/yuzey-metinleri.ts");

const BUGUN = "2026-10-10";
const acik: EtkinEklenti[] = [];
after(() => { for (const e of acik.splice(0)) e.kapat(); kabukTemizle(); });

/** Doğuş paketinin ürettiği gerçek ağaç; etkin dosya planın Faz dosyasıdır. */
function agacKur(): { alan: string; plan: string } {
  const alan = geciciAlan("sarmal-ingilizce-yuz-");
  dogusYaz(alan, "deneme", BUGUN, "proje");
  return { alan, plan: join(alan, "is", "plan", "faz", "1_dogus.sar") };
}

type Konum = { line: number; character: number };
type Ek = { contentText?: string; contentIconPath?: unknown };
type CizimSecenegi = { before?: Ek; after?: Ek; light?: { before?: Ek; after?: Ek }; dark?: { before?: Ek; after?: Ek } };
type Aralik = { start: Konum; end: Konum };
/** `setDecorations` iki biçim kabul eder: çıplak aralık ya da seçenekli dekor. */
type Dekor = Aralik | { range: Aralik; renderOptions?: CizimSecenegi };

/** Bir dekorun ya da dekor türünün boyadığı bütün metinler. */
function ekMetinleri(s: CizimSecenegi | undefined): string[] {
  if (!s) return [];
  return [s.before, s.after, s.light?.before, s.light?.after, s.dark?.before, s.dark?.after]
    .map((e) => e?.contentText)
    .filter((m): m is string => typeof m === "string" && m.length > 0);
}

interface Boyama { readonly satir: number; readonly sutun: number; readonly bos: boolean; readonly satirSonu: boolean; readonly metin: string }

/** Etkin editöre basılan her metin, konumu ve satır sonunda olup olmadığıyla. */
function boyananlar(kayit: KabukKaydi, kaynak: string): Boyama[] {
  const satirlar = kaynak.split("\n");
  const sonuc: Boyama[] = [];
  for (const [tur, dekorlar] of kayit.dekorlar) {
    const turMetni = ekMetinleri(kayit.dekorTurleri.get(tur) as CizimSecenegi | undefined);
    for (const d of dekorlar as Dekor[]) {
      const { start, end } = "range" in d ? d.range : d;
      const secenek = "range" in d ? d.renderOptions : undefined;
      for (const metin of [...turMetni, ...ekMetinleri(secenek)]) {
        sonuc.push({
          satir: start.line, sutun: start.character,
          bos: start.line === end.line && start.character === end.character,
          satirSonu: start.character >= (satirlar[start.line] ?? "").length,
          metin,
        });
      }
    }
  }
  return sonuc;
}

/** Kaynak metni görünmez kılan dekor türleri — bindirmenin mekanizması budur. */
function saydamlastiranTurler(kayit: KabukKaydi): string[] {
  return [...kayit.dekorTurleri].filter(([, s]) => {
    const secenek = s as { color?: unknown; opacity?: unknown } | undefined;
    return secenek?.color === "transparent" || secenek?.opacity === "0";
  }).map(([anahtar]) => anahtar);
}

/** Bir dilde etkinleşir, ilk tur yayınını bekler ve editöre basılanı okur. */
async function dildeBoyananlar(dil: "tr" | "en"): Promise<{ kayit: KabukKaydi; boyama: Boyama[]; kaynak: string }> {
  const { alan, plan } = agacKur();
  const e = etkinlestir({ klasorler: [alan], etkinDosya: plan, dil });
  acik.push(e);
  await e.turBekle();
  const kaynak = readFileSync(plan, "utf8");
  return { kayit: e.kayit, boyama: boyananlar(e.kayit, kaynak), kaynak };
}

/** Kapanış etiketleri: `}` satırının sonuna basılan `‹ Tip KOD` notları. */
const kapanisEtiketleri = (boyama: readonly Boyama[]): string[] =>
  boyama.filter((b) => b.satirSonu && /^\s*‹ /u.test(b.metin)).map((b) => `${b.satir}: ${b.metin.trim()}`);

/** Satırın içine (satır sonundan önce) ya da kaynak sözcesinin üstüne harf boyayan dekorlar. */
const satirIciBoyama = (boyama: readonly Boyama[]): string[] =>
  boyama.filter((b) => (!b.satirSonu || !b.bos) && /\p{L}/u.test(b.metin)).map((b) => `${b.satir}:${b.sutun} "${b.metin}"`);

// ── ① BİNDİRME ──────────────────────────────────────────────────────────────

test("IKD-EDT-A03 ① İngilizce dilde dosyanın üzerine hiçbir sözcük boyanmaz ve kaynak metin saydamlaşmaz", async () => {
  const { kayit, boyama } = await dildeBoyananlar("en");
  assert.ok(boyama.length > 0, "editöre hiç dekor basılmadı — nöbet boş küme üstünde koşuyor");
  assert.deepEqual(saydamlastiranTurler(kayit), [],
    "İngilizce dilde kaynak metni saydamlaştıran bir dekor türü kuruldu — bindirme geri gelmiş");
  assert.deepEqual(satirIciBoyama(boyama), [],
    "İngilizce dilde satırın içine sözcük boyandı — İngilizce dosyada gerçek metindir, boya değildir");
});

test("IKD-EDT-A03 ① Türkçe dosyanın kapanış etiketi iki arayüz dilinde aynıdır ve dosyadaki tip adını anar", async () => {
  const en = kapanisEtiketleri((await dildeBoyananlar("en")).boyama);
  const { boyama, kaynak } = await dildeBoyananlar("tr");
  const tr = kapanisEtiketleri(boyama);
  assert.ok(tr.length >= 5, `doğuş planında en az beş kapanış etiketi beklenir, bulunan: ${tr.join(" | ")}`);
  assert.deepEqual(en, tr, "İngilizce dildeki kapanış etiketi Türkçedekinden ayrışıyor — etiket dosyadaki adı anmalı");
  for (const tip of ["Faz", "Blok", "Katman", "AltKatman", "Adım"]) {
    assert.ok(tr.some((e) => new RegExp(`‹ ${tip}(?: |$)`, "u").test(e)), `"${tip}" kapanışının etiketi yok: ${tr.join(" | ")}`);
    assert.ok(kaynak.includes(`${tip}( kod:`), `fikstür "${tip}" ilanı taşımıyor`);
  }
});

// ── ② TÜRKÇE YÜZ ────────────────────────────────────────────────────────────

test("IKD-EDT-A03 ② Türkçe dilde görünüş değişmez: boyanan her şey İngilizce dildekiyle aynıdır, satır içi boya yoktur", async () => {
  const tr = await dildeBoyananlar("tr");
  const en = await dildeBoyananlar("en");
  assert.deepEqual(saydamlastiranTurler(tr.kayit), [], "Türkçe dilde kaynak metni saydamlaştıran bir dekor türü kuruldu");
  assert.deepEqual(satirIciBoyama(tr.boyama), [], "Türkçe dilde satırın içine sözcük boyandı");
  // Satır sonundaki arayüz notları dilde konuşur; satırın içindeki ve kaynağın
  // üstündeki her şey (dal çizgileri, simgeler) iki dilde birebir aynıdır.
  const dilsiz = (b: readonly Boyama[]): string[] =>
    b.filter((x) => !x.satirSonu || /^\s*‹ /u.test(x.metin)).map((x) => `${x.satir}:${x.sutun} ${x.metin}`).sort();
  assert.deepEqual(dilsiz(en.boyama), dilsiz(tr.boyama), "dosyanın üstüne boyanan bir şey dile göre değişiyor");
});

// ── ③ İPUCU BALONLARI ───────────────────────────────────────────────────────

const EKLENTI_KOKU = fileURLToPath(new URL("..", import.meta.url));
const DEPO_KOKU = fileURLToPath(new URL("../../..", import.meta.url));
const SOZLUK = JSON.parse(readFileSync(join(DEPO_KOKU, "oz", "ceviri", "dil-sozlugu.json"), "utf8")) as Record<string, Record<string, unknown>>;

/** Dosyanın kendi Türkçe içeriği — balon onu aynen gösterir ve ölçüm dışıdır. */
const ICERIK = "Türkçe içerik cümlesi kaynakta olduğu gibi durur";

interface Hedef { readonly ad: string; readonly sozce: string; readonly satir: number; readonly sutun: number }

/** Kanonun bütün adlarını taşıyan tek belge ve her adın imleç konumu. */
function ipucuBelgesi(): { yol: string; hedefler: Hedef[] } {
  const satirlar: string[] = [];
  const hedefler: Hedef[] = [];
  const ekle = (ad: string, sozce: string, satir: string, sutun: number): void => {
    hedefler.push({ ad, sozce, satir: satirlar.length, sutun });
    satirlar.push(satir);
  };
  satirlar.push(`Adım( kod: ORN-ICERIK, ne: "${ICERIK}" )`);
  for (const tip of Object.keys(SOZLUK.widget)) ekle(`tip:${tip}`, tip, `${tip}( kod: ORN-${satirlar.length} )`, 0);
  for (const k of Object.keys(SOZLUK.kenar)) ekle(`kenar:${k}`, k, `  ${k}: [ ORN-ICERIK ]`, 2);
  for (const p of Object.keys(SOZLUK.parametre)) ekle(`alan:${p}`, p, `  ${p}: "x"`, 2);
  for (const a of ["çağır", "Tip", "Kural", "ve", "veya", "değil"]) ekle(`anahtar:${a}`, a, `${a} x`, 0);
  ekle("kod:ORN-ICERIK", "ORN-ICERIK", "  referans: [ ORN-ICERIK ]", 15);
  ekle("işleç:==", "==", "  görünür: a == b", 14);
  ekle("işleç:>=", ">=", "  görünür: yaş >= 18", 16);
  ekle("akış:-->", "-->", "  --> ORN-ICERIK", 2);
  ekle("i18n:#giris", "#giris.baslik", "  metin: #giris.baslik", 9);
  const belge = satirlar.length;
  satirlar.push("-->|", "|<--");
  hedefler.push({ ad: "belge:açılış", sozce: "-->|", satir: belge, sutun: 1 }, { ad: "belge:kapanış", sozce: "|<--", satir: belge + 1, sutun: 1 });
  const yol = join(geciciAlan("sarmal-ingilizce-ipucu-"), "ornek.sar");
  const metin = satirlar.join("\n");
  writeFileSync(yol, metin, "utf8");
  belgeKoy(yol, metin);
  workspace.findFiles = async () => [Uri.file(yol)];
  return { yol, hedefler };
}

/** Her hedefte gerçek ipucu sağlayıcısının açtığı balonun Markdown metni; bir dil bir kez ölçülür. / Each language is measured once. */
const olculen = new Map<string, ReturnType<typeof balonlariOlc>>();
const balonlar = (dil: "tr" | "en"): ReturnType<typeof balonlariOlc> => {
  if (!olculen.has(dil)) olculen.set(dil, balonlariOlc(dil));
  return olculen.get(dil)!;
};
async function balonlariOlc(dil: "tr" | "en"): Promise<Map<string, { hedef: Hedef; md: string }>> {
  const { yol, hedefler } = ipucuBelgesi();
  const belge = belgeKoy(yol, readFileSync(yol, "utf8"));
  yuzeyDiliniAyarla(dil);
  try {
    const saglayici = ipucuSaglayici(() => dil);
    const sonuc = new Map<string, { hedef: Hedef; md: string }>();
    for (const h of hedefler) {
      const balon = await saglayici.provideHover(belge as never, new Position(h.satir, h.sutun) as never, undefined as never);
      const icerik = balon ? (Array.isArray(balon.contents) ? balon.contents : [balon.contents]) : [];
      sonuc.set(h.ad, { hedef: h, md: icerik.map((c) => (typeof c === "string" ? c : (c as { value: string }).value)).join("\n") });
    }
    return sonuc;
  } finally {
    yuzeyDiliniAyarla("tr");
  }
}

/** Tip rehberinin bölümleri ve iki dildeki başlıkları. / The sections of the type guide and their titles. */
const GUIDE_SECTIONS = [["yeri", "Ağaçtaki yeri", "Place in the tree"], ["gorev", "Görevi", "Task"],
  ["ajan", "Ajana faydası", "Use for agents"], ["insan", "İnsana faydası", "Use for people"]] as const;
type GuideEntry = Record<"tanim" | "yeri" | "gorev" | "ajan" | "insan", string | undefined>;
const readGuide = (file: string): Record<string, GuideEntry> =>
  (JSON.parse(readFileSync(join(DEPO_KOKU, "oz", "siniflama", file), "utf8")) as { girisler: Record<string, GuideEntry> }).girisler;
const GUIDE_TR = readGuide("rehber.json"), GUIDE_EN = readGuide("guide.en.json");

test("IKD-EDT-A03 ③ her tipin İngilizce balonu Türkçesiyle aynı bölümleri taşır / the English hover of a type is as full as the Turkish one", async () => {
  const tr = await balonlar("tr"), en = await balonlar("en");
  const eksik: string[] = [];
  let full = 0;
  for (const tip of Object.keys(SOZLUK.widget)) {
    const [a, b] = [tr.get(`tip:${tip}`)?.md ?? "", en.get(`tip:${tip}`)?.md ?? ""];
    for (const [key, trTitle, enTitle] of GUIDE_SECTIONS) {
      if (a.includes(`${trTitle}**`) !== b.includes(`${enTitle}**`)) eksik.push(`${tip}.${key}`);
    }
    if (!b.includes(`**${tip}**`)) eksik.push(`${tip}: başlık dosyadaki adı taşımıyor`);
    if (/[⟦⟧]/u.test(b)) eksik.push(`${tip}: çözülmemiş jeton`);
    if (b.includes("Place in the tree**")) full++;
  }
  assert.deepEqual(eksik, [], "İngilizce balonda eksik bölüm var / a section is missing in the English hover");
  assert.ok(full >= 96, `yalnız ${full} tip rehberli balon açtı`);
});

test("IKD-EDT-A03 ③ iki rehber aynı girişleri ve bölümleri taşır, uzunlukları ayrışmaz / both guides have the same entries and depth", () => {
  assert.deepEqual(Object.keys(GUIDE_EN), Object.keys(GUIDE_TR), "rehber girişleri ayrıştı");
  const thin: string[] = [];
  for (const [type, entry] of Object.entries(GUIDE_TR)) {
    assert.deepEqual(Object.keys(GUIDE_EN[type]!), Object.keys(entry), `${type} bölümleri ayrıştı`);
    for (const key of ["tanim", "yeri", "gorev", "ajan", "insan"] as const) {
      const [a, b] = [entry[key], GUIDE_EN[type]![key]];
      if (a && b && b.length < a.length * 0.6) thin.push(`${type}.${key}: ${b.length} / ${a.length}`);
      if (a && b && (a.match(/\*\*/gu) ?? []).length !== (b.match(/\*\*/gu) ?? []).length) thin.push(`${type}.${key}: vurgu / emphasis`);
    }
  }
  assert.deepEqual(thin, [], "İngilizce rehber Türkçesinden sığ / the English guide is thinner");
});

/** Katalogdaki bütün ipucu metinleri, verilen ad diliyle. / Every hover text of the catalogue with names in the given language. */
function catalogueHovers(names: "tr" | "en"): Map<string, string> {
  const all = new Map<string, string>();
  const put = (key: string, text: string | undefined): void => { if (text) all.set(key, text); };
  yuzeyDiliniAyarla("en");
  try {
    for (const t of SEMA.widgetTipleri) {
      const ne = sozlukDuzYazisi("widgetNe", t.ad, t.ne, "en", names === "en" ? "ceviri" : "kaynak");
      put(`type:${t.ad}`, yuzey.tipIpucuMetni(wordFor(t.ad, "type", names), t.aile, ne, GUIDE_EN[t.ad] as never, undefined, "en", names));
    }
    for (const f of [...Object.keys(SOZLUK.parametre), ...Object.keys(SOZLUK.kenar)]) put(`field:${f}`, yuzey.ipucuParamMetni(f, names));
    for (const k of Object.keys(SOZLUK.keywords)) put(`keyword:${k}`, yuzey.ipucuAnahtarMetni(k, names));
    for (const o of ["==", "!=", "<=", ">=", "<", ">", "+", "-", "*", "/", "%"]) put(`operator:${o}`, yuzey.ipucuIslecMetni(o, names));
    for (const tag of [...Object.keys(SOZLUK.docTags), "neden"]) put(`tag:${tag}`, yuzey.ipucuBolumMetni(tag, names));
    put("tag:free", yuzey.bolumEtiketiIpucu("free", undefined, names));
    put("mark:open", yuzey.documentOpenHover(names));
    put("mark:close", yuzey.documentCloseHover());
    put("mark:arrow", yuzey.flowArrowHover(names));
    for (const [key, text] of Object.entries(yuzey.TAMAMLAMA_ORTAK_PARAMETRELERI)) put(`common:${key}`, text(names));
    put("completion:id", yuzey.documentIdDetail(names));
    put("completion:typography", yuzey.typographyRoleDetail(names));
  } finally { yuzeyDiliniAyarla("tr"); }
  return all;
}

test("IKD-EDT-A03 ③ İngilizce dosyanın balonunda Türkçe sözcük yoktur / no Turkish word in the hover of an English file", () => {
  const all = catalogueHovers("en");
  assert.ok(all.size >= 190, `yalnız ${all.size} balon ölçüldü — nöbet kör`);
  const faults = [...all].flatMap(([key, text]) => {
    const found = [...foreignWords(text, "en", ["kayit.json", "kayit.md"]), ...(/[⟦⟧]/u.test(text) ? ["⟦"] : [])];
    return found.length ? [`${key}: ${found.join(", ")}`] : [];
  });
  assert.deepEqual(faults, []);
});

test("IKD-EDT-A03 ③ Türkçe dosyayı İngilizce okuyan, balonda dosyadaki adları görür / names in the hover follow the file", () => {
  const all = catalogueHovers("tr");
  assert.deepEqual([...all].filter(([, t]) => /[⟦⟧]/u.test(t)).map(([k]) => k), [], "çözülmemiş ad jetonu kaldı");
  assert.match(all.get("type:Adım")!, /\*\*Adım\*\*.*\n\nAn Adım \(leaf 🍃\).*\(görev · referans · kabul · dokunulmaz · bağımlı · sınır\)/u);
  assert.match(all.get("field:görünür")!, /`görünür: age >= 18 ve değil locked`/u);
  assert.match(all.get("mark:open")!, /‹ne-zaman›/u);
  const en = catalogueHovers("en");
  assert.match(en.get("field:görünür")!, /`visible: age >= 18 and not locked`/u);
  assert.match(en.get("mark:open")!, /‹when-to-use›/u);
  assert.match(en.get("tag:neden")!, /Why this knowledge exists/u);
});

test("IKD-EDT-A03 ③ Türkçe ipucu balonu değişmez", async () => {
  const tr = await balonlar("tr");
  assert.equal(tr.get("kenar:bağımlı")?.md,
    "**bağımlı** — kenar (A->B)\n\nA, B'ye bağımlıdır; çağrı bağının tabanını kurar\n\n🌍 Emoji eşdeğeri: `🔗` — iki yazım aynı grafı üretir");
  assert.equal(tr.get("alan:görev")?.md,
    "**görev** — parametre\n\nAdım'ın yapacağı iş — bağlam-konisi (orkestratör prompt üretir)\n\n🌍 Emoji eşdeğeri: `🛠️` — iki yazım aynı grafı üretir");
  assert.equal(tr.get("anahtar:çağır")?.md,
    "**çağır**\n\nKod-tabanlı içe-aktarma: `çağır KOD` — yol değil, drift-bağışık\n\n🌍 Emoji eşdeğeri: `📞` — iki yazım aynı grafı üretir");
  assert.equal(tr.get("işleç:==")?.md, "**`==`** — ifade işleci\n\nEşitlik — tek `=` geçersizdir, ayrıştırıcı uyarır");
  assert.match(tr.get("tip:Faz")?.md ?? "", /^🌀 \*\*Faz\*\* — _plan_ ailesi\n\nFaz \(mevsim\/yıl halkası 🌀\), ZAMAN eksenidir/u);
  assert.match(tr.get("kod:ORN-ICERIK")?.md ?? "", /\*\*ORN-ICERIK\*\* — Adım\n\nTürkçe içerik cümlesi/u);
});

// ── ④ ARAYÜZ METİNLERİ ──────────────────────────────────────────────────────

const ts = createRequire(join(EKLENTI_KOKU, "package.json"))("typescript") as typeof import("typescript");

/** Bir ifadenin metin iskeleti: dizgi parçaları birleşir, ara değerler yer tutucuya iner. */
function iskelet(d: import("typescript").Node): string {
  if (ts.isStringLiteral(d) || ts.isNoSubstitutionTemplateLiteral(d)) return d.text;
  if (ts.isTemplateExpression(d)) return d.head.text + d.templateSpans.map((s) => `⟨⟩${s.literal.text}`).join("");
  if (ts.isParenthesizedExpression(d)) return iskelet(d.expression);
  if (ts.isBinaryExpression(d) && d.operatorToken.kind === ts.SyntaxKind.PlusToken) return iskelet(d.left) + iskelet(d.right);
  return "⟨⟩";
}

/**
 * Yüzey kataloğunun BÜTÜN İngilizce haneleri, kaynaktan okunur: `yuzeyMetni`
 * çağrısının ikinci değişkeni, adı `_EN` ile biten çizelgeler ve `=== "en"`
 * dalları. Elle seçilmiş bir liste ertesi gün eklenen metni yeşilden geçirirdi.
 */
function katalogIngilizceHaneleri(): Array<{ yer: string; metin: string }> {
  const yol = join(EKLENTI_KOKU, "src", "yuzey-metinleri.ts");
  const kaynak = ts.createSourceFile(yol, readFileSync(yol, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const sonuc: Array<{ yer: string; metin: string }> = [];
  const parcalar = (d: import("typescript").Node, yer: string): void => {
    const ic = (n: import("typescript").Node): void => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)
        || (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken)) {
        sonuc.push({ yer, metin: iskelet(n) });
        if (ts.isTemplateExpression(n)) for (const s of n.templateSpans) ic(s.expression);
        return;
      }
      if (ts.isCallExpression(n) && n.expression.getText() === "yuzeyMetni") return;
      // Bu yardımcıların değişkeni sözlük anahtarıdır, ekrana karşılığı basılır. / Their argument is a dictionary key; its translation is printed.
      if (ts.isCallExpression(n) && /^(?:ipucuIsareti|typeName|fieldName|valueName|stateName|tag)$/u.test(n.expression.getText())) return;
      if (ts.isBinaryExpression(n) && /^(?:===|!==)$/u.test(n.operatorToken.getText())) return;
      // Çizelgenin anahtarı ad değil adrestir. / The key of a table is an address, not a text.
      if (ts.isPropertyAssignment(n)) { ic(n.initializer); return; }
      ts.forEachChild(n, ic);
    };
    ic(d);
  };
  const ziyaret = (d: import("typescript").Node): void => {
    const yer = `yuzey-metinleri.ts:${kaynak.getLineAndCharacterOfPosition(d.getStart()).line + 1}`;
    if (ts.isCallExpression(d) && d.expression.getText() === "yuzeyMetni" && d.arguments.length >= 2) parcalar(d.arguments[1]!, yer);
    if (ts.isVariableDeclaration(d) && d.initializer && /_EN$/u.test(d.name.getText())) { parcalar(d.initializer, yer); return; }
    if (ts.isConditionalExpression(d) && ts.isBinaryExpression(d.condition)) {
      const kosul = d.condition.getText();
      const enDali = /===\s*"en"/u.test(kosul) ? d.whenTrue : /===\s*"tr"/u.test(kosul) ? d.whenFalse : undefined;
      if (enDali) parcalar(enDali, yer);
    }
    ts.forEachChild(d, ziyaret);
  };
  ziyaret(kaynak);
  return sonuc.filter((p) => p.metin.trim() && p.metin !== "⟨⟩");
}

/** Üründe adıyla geçen yollar ve çağrılar; bunlar çevrilmez. / Paths and calls the product really has; they are not translated. */
const REAL_PATHS = ["urun/eklenti/arac/kur.mjs", "yuva.bolumKaydet", "bolumKaydet",
  "oz/siniflama/isaretci.json", "oz/siniflama"];

const kusurDokumu = (liste: ReadonlyArray<{ yer: string; metin: string; izin?: readonly string[] }>): string[] =>
  liste.flatMap(({ yer, metin, izin }) => {
    const text = adJetonlariniCoz(metin, "en", "ceviri");
    const k = foreignWords(text, "en", [...REAL_PATHS, ...(izin ?? [])]);
    return k.length ? [`${yer} [${k.join(", ")}] ${text.replace(/\s+/gu, " ").slice(0, 90)}`] : [];
  });

test("IKD-EDT-A03 ④ kataloğun hiçbir İngilizce hanesinde Türkçe sözcük yoktur / no Turkish word in the English catalogue", () => {
  const haneler = katalogIngilizceHaneleri();
  assert.ok(haneler.length > 400, `katalogda yalnız ${haneler.length} İngilizce hane okundu — tarama kör`);
  assert.deepEqual(kusurDokumu(haneler), []);
});

test("IKD-EDT-A03 ④ paket metinleri iki dilde aynı anahtarları taşır ve İngilizcesi İngilizcedir / the package texts", () => {
  const nls = (file: string): Record<string, string> => {
    const text = readFileSync(join(EKLENTI_KOKU, file), "utf8"), keys = [...text.matchAll(/^ {2}"([^"]+)":/gmu)].map((m) => m[1]!);
    // İki kez yazılan anahtarı JSON sessizce yutar. / JSON silently swallows a key that is written twice.
    assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), [], `${file} bir anahtarı iki kez yazıyor`);
    return JSON.parse(text) as Record<string, string>;
  };
  const en = nls("package.nls.json"), tr = nls("package.nls.tr.json");
  assert.deepEqual(Object.keys(en).sort(), Object.keys(tr).sort(), "iki paket metni dosyasının anahtarları ayrıştı");
  assert.deepEqual(kusurDokumu(Object.entries(en).map(([k, v]) => ({ yer: `package.nls.json:${k}`, metin: v,
    // MCP araç adı, ayar kimliği, ayarın saklanan değeri ve dilin kendi adı çevrilmez.
    // An MCP tool name, a setting id, a stored setting value and a language's own name stay.
    izin: ["gezin", "sarmal.denetim", "sarmal.onizleme", "tren", "makinist", "sinyaller", "ayarlar", "Türkçe"] }))), []);
  for (const key of ["config.language", "command.translateProjectFiles", "command.stopTranslatingProject"]) assert.ok(en[key] && tr[key], `${key} metni yok`);
  assert.doesNotMatch(`${en["config.language"]} ${tr["config.language"]}`, /remain Turkish|Türkçe kalır/u, "dil ayarı kaynakların Türkçe kaldığını söylüyor");
});

test("IKD-EDT-A03 ④ her tanıtım sayfasının iki dili vardır ve düz adlısı İngilizcedir / every walkthrough page exists in both languages", () => {
  const dizin = join(EKLENTI_KOKU, "medya", "rehber");
  const files = readdirSync(dizin).filter((f) => f.endsWith(".md"));
  const pages = [...readFileSync(join(EKLENTI_KOKU, "package.json"), "utf8").matchAll(/"markdown": "medya\/rehber\/([^"]+)"/gu)].map((m) => m[1]!);
  assert.equal(pages.length, 6);
  for (const page of pages) {
    // VS Code Türkçe görüntü dilinde önce `<ad>.nls.tr.md` dosyasını açar. / In Turkish VS Code opens `<name>.nls.tr.md` first.
    const turkish = page.replace(/\.md$/u, ".nls.tr.md");
    assert.ok(files.includes(page) && files.includes(turkish), `${page} iki dilde yok`);
    const body = (f: string): string => readFileSync(join(dizin, f), "utf8").replace(/<!--[\s\S]*?-->/gu, "");
    assert.deepEqual(foreignWords(body(page), "en", []), [], `${page} İngilizce değil`);
    assert.match(body(turkish), /[ğışİ]/u, `${turkish} Türkçe değil`);
    // Giriş okura seslenir, dosyanın nasıl üretildiğini anlatmaz. / The opening speaks to the reader, not about how the file is made.
    assert.doesNotMatch(body(turkish), /elle korunur|üretilir\./u, `${turkish} iç not taşıyor`);
    assert.equal((body(page).match(/^\d\. /gmu) ?? []).length, (body(turkish).match(/^\d\. /gmu) ?? []).length, `${page} adım sayısı ayrıştı`);
  }
});

test("IKD-EDT-A03 ④ İngilizce metin komutu İngilizce adıyla söyler / English texts call a command by its English name", () => {
  const pages = readdirSync(join(EKLENTI_KOKU, "medya", "rehber")).filter((f) => f.endsWith(".md") && !f.endsWith(".nls.tr.md")).map((f) => join("medya", "rehber", f));
  const texts = [...katalogIngilizceHaneleri(), ...[...pages, "package.nls.json", "README.en.md"].map((f) => ({ yer: f, metin: readFileSync(join(EKLENTI_KOKU, f), "utf8") }))];
  const turkish = new Set(Object.values(COMMAND_ALIASES)), known = new Set(Object.keys(COMMAND_ALIASES));
  const fold = (name: string): string => name.replace(/[ışğ]/gu, (c) => ({ "ı": "i", "ş": "s", "ğ": "g" })[c]!);
  const commands = texts.flatMap(({ yer, metin }) => [...metin.matchAll(/\bsarmal ([\p{L}-]+)([^`\n]*)/gu)].map((m) => ({ yer, name: m[1]!, flags: m[2]!.match(/--[\p{L}-]+/gu) ?? [] })));
  assert.ok(commands.filter((c) => known.has(c.name)).length > 8, "hiç komut okunmadı / no command was read");
  assert.deepEqual(commands.filter((c) => turkish.has(fold(c.name)) || c.flags.some((f) => Object.values(FLAG_ALIASES).includes(f))).map((c) => `${c.yer}: sarmal ${c.name} ${c.flags.join(" ")}`), []);
});

/** Paletteki komut adları; tire ve ayraçtan sonrası açıklamadır. / The command titles; the part after a dash or bracket explains. */
const commandTitles = (): Array<{ yer: string; metin: string }> =>
  Object.entries(JSON.parse(readFileSync(join(EKLENTI_KOKU, "package.nls.json"), "utf8")) as Record<string, string>)
    .filter(([key]) => key.startsWith("command.")).map(([yer, metin]) => ({ yer, metin }));

test("IKD-EDT-A03 ④ bir şeyin tek adı vardır ve iç sözcük kullanıcıya çıkmaz / one name for each thing, no inner words", () => {
  // Eski ad → bugünkü: takdir praise, yetki access, anadizin root file, onaylar bir panel değil Driver sekmesinin grubudur.
  // The old name of a thing, or a word only this project knows.
  const retired = /appreciation|clearance|\bauthority (?:L\d|not)|"Authority"|entry file|\bdress|sibling|\bharvest|other entity|focus entity|active entity|full green|track laid|canon copy|\bD5\b|STR-4|SNF-0|noted.approval|(?:Approvals|Observations|Reminders|Ideas) panel/iu;
  const found = [...katalogIngilizceHaneleri(), ...commandTitles()].filter((t) => retired.test(t.metin) || t.metin === "Authority");
  assert.deepEqual(found.map((t) => `${t.yer}: ${t.metin.slice(0, 90)}`), []);
});

test("IKD-EDT-A03 ④ İngilizce komut adları başlık düzenindedir / English command titles use Title Case", () => {
  const small = new Set(["a", "an", "the", "for", "in", "into", "of", "to", "with", "this"]);
  const titles = commandTitles();
  assert.ok(titles.length > 30, "komut adı okunmadı / no title was read");
  assert.deepEqual(titles.filter(({ metin }) => (metin.split(/ — | \(/u)[0]!.match(/[A-Za-z']+/gu) ?? []).some((w) => /^[a-z]/u.test(w) && !small.has(w))).map((t) => t.metin), []);
});

test("IKD-EDT-A03 ④ bir ile çok ayrı yazılır / singular for one, plural for many", () => {
  yuzeyDiliniAyarla("en");
  try {
    const { MAKINIST_METINLERI: driver, TREN_METINLERI: train, SINYAL_METINLERI: signals, MINI_GRAF_METINLERI: graph, TAKDIR_METINLERI: praise, IZ_METINLERI: trace, YOL_METINLERI: rail } = yuzey;
    const urgent = (n: number): string => driver.acilRozetIpucu(undefined, { onay: n, dur: n, atesmis: n }, []);
    for (const [write, one, many] of [
      [driver.rozetIpucu, "1 item waiting for you: approval gates and reminders", "2 items waiting for you: approval gates and reminders"],
      [urgent, "Sarmal: 3 urgent items\n1 gate awaiting approval · 1 Stop signal · 1 fired reminder", "Sarmal: 6 urgent items\n2 gates awaiting approval · 2 Stop signals · 2 fired reminders"],
      [(n: number) => train.semaSayaci(n, n, n), "1 agent · 1 manager · 1 specialist", "2 agents · 2 managers · 2 specialists"],
      [(n: number) => signals.rozetIpucu(n, n), "1 Stop signal · 1 Caution signal", "2 Stop signals · 2 Caution signals"],
      [(n: number) => signals.rayIsaretIpucu(n, n), "1 Stop signal · 1 Caution signal. Select to highlight this node's rows in the Signals tab.", "2 Stop signals · 2 Caution signals. Select to highlight this node's rows in the Signals tab."],
      [graph.gizliSatirIpucu, "+1 completed row hidden", "+2 completed rows hidden"],
      [graph.gizliSatir, "+1 hidden", "+2 hidden"],
      [(n: number) => praise.hasat(n, "notes.sar"), "🌾 Feedback collected: 1 feedback record → notes.sar", "🌾 Feedback collected: 2 feedback records → notes.sar"],
      [(n: number) => trace.kapiAraniyor("STP-1", n), "searching for gate · STP-1 · document contains 1 gate", "searching for gate · STP-1 · document contains 2 gates"],
      [(n: number) => rail.yavasGenisletme(5, "STP-1", n), "5 ms · STP-1 · 1 child", "5 ms · STP-1 · 2 children"],
    ] as ReadonlyArray<readonly [(n: number) => string, string, string]>) assert.deepEqual([write(1), write(2)], [one, many]);
  } finally { yuzeyDiliniAyarla("tr"); }
});

test("IKD-EDT-A03 ④ metin var olmayan yüzey, denetim ve hata vaat etmez / no text promises a panel, a check or an error that does not exist", () => {
  const tabOf: Readonly<Record<string, "sinyaller" | "makinist">> = { [SINYALLER_ODAK_KOMUTU]: "sinyaller", [MAKINIST_ODAK_KOMUTU]: "makinist" };
  const known = new Set(SABIT_TANI_KODLARI);
  for (const lang of ["tr", "en"] as const) {
    yuzeyDiliniAyarla(lang);
    try {
      // Durum çubuğu tıklayınca gerçekten açılan sekmeyi söyler. / The status bar names the tab that really opens.
      for (const entry of DURUM_CUBUGU_GIRDILERI) {
        const tab = yuzey.PANEL_METINLERI.sekmeAdi(tabOf[entry.komut]!);
        assert.ok(yuzey.DURUM_CUBUGU_METINLERI[entry.metin].eylem.includes(tab), `${lang} ${entry.metin}: ${yuzey.DURUM_CUBUGU_METINLERI[entry.metin].eylem}`);
      }
      // Yaklaşan tarih denetimi emeklidir; motor yalnız geçmiş tarihi bildirir. / Only a date that has passed is reported.
      assert.doesNotMatch(yuzey.YOL_METINLERI.tarife("2027-01-05"), /approaching|yaklaş/u);
      // Hatırlatıcının ipucu gerçek tanıyı anar. / The hover of a reminder names the real diagnostic.
      const reminder = yuzey.ipucuParamMetni("hatırlat", lang) ?? "";
      const id = /`([^`]+)`/u.exec(reminder)?.[1] ?? "";
      assert.ok(known.has(canonicalOf(id, "diagnostic") ?? id), `${lang}: ${reminder}`);
      assert.doesNotMatch(reminder, /is an error|kaçırılmış/u);
      assert.match(yuzey.YUZEY_BOS_DURUM.bildirimler, lang === "tr" ? /Sinyaller/u : /Signals/u);
    } finally { yuzeyDiliniAyarla("tr"); }
  }
});

test("IKD-EDT-A03 ④ editörün okuduğu sözlük düzyazısı iki ad diliyle de çözülür / the dictionary prose of the editor", () => {
  const bolumler = ["widgetNe", "kenarNe", "yetkiNe", "semaAlani"] as const;
  const hepsi = bolumler.flatMap((b) => Object.keys((SOZLUK[b] ?? {}) as Record<string, unknown>).map((k) => ({ b, k })));
  assert.ok(hepsi.length > 160, "sözlüğün düzyazı haneleri okunamadı");
  const coz = (kip: "kaynak" | "ceviri") => hepsi.map(({ b, k }) => ({ yer: `dil-sozlugu.json:${b}.${k}`, metin: sozlukDuzYazisi(b, k, "", "en", kip) }));
  assert.deepEqual([...coz("kaynak"), ...coz("ceviri")].filter((d) => /[⟦⟧]/u.test(d.metin)).map((d) => d.yer), [], "çözülmemiş ad jetonu kaldı");
  assert.deepEqual(kusurDokumu(coz("ceviri")), []);
});

test("IKD-EDT-A03 ④ tür, aile, durum ve alan adları sözlükten gelir / names of types, families, states and fields come from the vocabulary", () => {
  yuzeyDiliniAyarla("en");
  try {
    for (const [tip, { en }] of Object.entries(SOZLUK.widget as Record<string, { en: string }>)) assert.equal(yuzey.kanonikWidgetAdi(tip, tip), en);
    for (const [aile, { en }] of Object.entries(SOZLUK.aileAdi as Record<string, { en: string }>)) assert.equal(yuzey.aileAdi(aile), en);
    for (const [tr, en] of wordTable("value", "durum")!.toEn) {
      assert.equal(yuzey.MINI_GRAF_METINLERI.durum(tr), en);
      assert.equal(yuzey.stateName(en), en, "İngilizce yazılmış durum olduğu gibi kalmalı");
    }
    for (const alan of ["görev", "kabul", "sınır", "dokunulmaz", "referans", "rapor", "yama"] as const)
      assert.ok(yuzey.YOL_METINLERI.alan(alan).endsWith(` ${wordFor(alan, "field", "en")}`), yuzey.YOL_METINLERI.alan(alan));
    // Founder'ın bulduğu sızıntı: ham değer olduğu gibi basılıyordu. / The leak the owner found: raw values were printed.
    assert.equal(yuzey.BINA_METINLERI.kararDagilimi(5, [["kilitli", 3], ["revize", 2]]), "5 · 3 locked · 2 superseded");
    assert.equal(yuzey.BINA_METINLERI.yasaSatiriIpucu("Karar", "OZK-20", "bekliyor"), "Decision · OZK-20 · proposed");
    assert.equal(yuzey.YOL_METINLERI.kuralKapsami("yapısal", "tümü"), " · structural · scope: all");
    assert.equal(yuzey.YOL_METINLERI.geriAlma("STP-1", "tamamlandı", "geliştirmede"), "STP-1: done → in-progress (rollback — an audit note will be recorded)");
    assert.equal(yuzey.TREN_METINLERI.zincirIpucu("STP-1", "a", "z", "d", "LYR-1", "SUB-1"), "Step: STP-1\nAgent: a\nTeam or technology: z (Layer LYR-1)\nDepartment: d (Sublayer SUB-1)");
    assert.equal(yuzey.kararBasarili("STP-1", "şerhle onaylandı — 2026-12-26"), "Decision applied and verified on disk — STP-1: approved with notes — 2026-12-26");
    assert.equal(yuzey.taniKisaAdi("kırık-referans"), "broken reference");
    // Proje satırı makine adı değil sözcük taşır ve sayıya uyar. / The project row carries words, not a machine name, and agrees with the number.
    assert.equal(yuzey.projeSatiriEtiketi("web", [{ kod: "açık-hatırlatıcı", adet: 3 }, { kod: "ateşlemiş-hatırlatıcı", adet: 1 }]), "web — 3 × open reminders · 1 × fired reminder");
    assert.equal(yuzey.countedDiagnostic({ kod: "katmansız-adım", adet: 2 }), "2 × steps without layer");
    assert.match(yuzey.kayitIpucu({ kod: "kırık-referans", duzey: "uyarı", mesaj: "m", dosya: "a.sar", satir: 1, sutun: 1 }), /^\*\*broken-reference\*\* · warning severity/u);
  } finally { yuzeyDiliniAyarla("tr"); }
  // Türkçe yüz aynı çağrılarda bugünkü metni basar. / The Turkish face prints today's text for the same calls.
  assert.equal(yuzey.kanonikWidgetAdi("AltKatman", "Alt katman"), "Alt katman");
  assert.equal(yuzey.BINA_METINLERI.kararDagilimi(5, [["kilitli", 3], ["revize", 2]]), "5 · 3 kilitli · 2 revize");
  assert.equal(yuzey.YOL_METINLERI.alan("sınır"), "🚧 sınır");
  assert.equal(yuzey.taniKisaAdi("kırık-referans"), "kırık referans");
  assert.equal(yuzey.projeSatiriEtiketi("web", [{ kod: "açık-hatırlatıcı", adet: 3 }]), "web — 3 × açık hatırlatıcı");
  assert.equal(yuzey.kararBasarili("ADM-1", "onaylandı — 2026-12-26"), "Karar işlendi ve diskte doğrulandı — ADM-1: onaylandı — 2026-12-26");
});

test("IKD-EDT-A03 ④ teknoloji yığını tek sözcüktür, Takım Team'dir / no TechStack anywhere", () => {
  for (const file of ["src/yuzey-metinleri.ts", "package.nls.json", "../../oz/siniflama/guide.en.json", "../../oz/ceviri/dil-sozlugu.json"])
    assert.doesNotMatch(readFileSync(join(EKLENTI_KOKU, file), "utf8"), /tech-?stack/iu, file);
});

// ── ⑤ ŞEMA ALANLARININ TARİFİ ───────────────────────────────────────────────
//   Tarif sözlüğün `semaAlani` bölümünden gelir. Türkçe yüz kanondaki dizgeyi aynen gösterir.
//   The description comes from `semaAlani`; the Turkish face shows the string of the canon.

const SEMA = siniflamaYukle(join(DEPO_KOKU, "oz", "siniflama", "kayit.json"));
const alanAdi = (ham: string): string => ham.split(" ")[0]!.split("(")[0]!;
interface SemaOneri { readonly tip: string; readonly ham: string; readonly rozet: string; readonly etiket?: string; readonly ayrinti?: string }
/** Ayrıntının alan tarifi; emoji eşdeğeri olan alanın sonundaki `· 🌍 …` eki ayrılır. */
const tarifKismi = (ayrinti: string | undefined): string | undefined => ayrinti?.replace(/ · 🌍 \S+$/u, "");

/** Her şema tipinin `Tip( ` satırında gerçek tamamlama ve imza sağlayıcılarının verdiği. */
async function semaYuzu(dil: "tr" | "en"): Promise<{ oneriler: SemaOneri[]; imzalar: Map<string, string[]> }> {
  const yol = join(geciciAlan("sarmal-ingilizce-tamamlama-"), "ornek.sar");
  yuzeyDiliniAyarla(dil);
  try {
    const tamamlama = tamamlamaSaglayici(() => dil);
    const imza = imzaSaglayici();
    const oneriler: SemaOneri[] = [];
    const imzalar = new Map<string, string[]>();
    for (const [tip, sema] of Object.entries(SEMA.semalar ?? {})) {
      const satir = `${tip}( `;
      writeFileSync(yol, satir, "utf8");
      const belge = belgeKoy(yol, satir);
      const konum = new Position(0, satir.length);
      const ogeler = (await tamamlama.provideCompletionItems(belge as never, konum as never, undefined as never, undefined as never)) as
        Array<{ label: string; detail?: string }> | undefined ?? [];
      const hamlar: Array<[string, string]> = [
        ...(sema.zorunlu ?? []).map((h): [string, string] => [h, "★"]),
        ...(sema.birindenBiri ?? []).flat().map((h): [string, string] => [h, "◇"]),
        ...(sema.opsiyonel ?? []).map((h): [string, string] => [h, "·"]),
      ];
      const gorulen = new Set<string>();
      for (const [ham, rozet] of hamlar) {
        if (gorulen.has(alanAdi(ham))) continue;
        gorulen.add(alanAdi(ham));
        const oge = ogeler.find((o) => o.label === alanAdi(ham) && (o.detail ?? "").startsWith(`${rozet} ${tip} `));
        oneriler.push({ tip, ham, rozet, etiket: oge?.label, ayrinti: oge?.detail });
      }
      const yardim = (await imza.provideSignatureHelp(belge as never, konum as never, undefined as never, undefined as never)) as
        { signatures: Array<{ label: string; parameters: Array<{ label: string }> }> } | undefined;
      const imzaBilgisi = yardim?.signatures[0];
      if (imzaBilgisi) imzalar.set(tip, [imzaBilgisi.label, ...imzaBilgisi.parameters.map((x) => x.label)]);
    }
    return { oneriler, imzalar };
  } finally {
    yuzeyDiliniAyarla("tr");
  }
}

test("IKD-EDT-A03 ⑤ şema alanının İngilizce tarifi dosyanın adını taşır ve Türkçe sözcük bırakmaz / the English description of every schema field", () => {
  const hamlar = [...new Set(Object.values(SEMA.semalar ?? {}).flatMap((x) => [...(x.zorunlu ?? []), ...(x.birindenBiri ?? []).flat(), ...(x.opsiyonel ?? [])]))];
  assert.ok(hamlar.length > 100, `yalnız ${hamlar.length} şema alanı ölçüldü — nöbet kör`);
  yuzeyDiliniAyarla("en");
  try {
    const kusurlu: string[] = [];
    for (const ham of hamlar) {
      const en = yuzey.semaAlaniDetayi("★", "Step", ham, "en"), tr = yuzey.semaAlaniDetayi("★", "Adım", ham, "tr");
      const yabanci = foreignWords(en, "en");
      if (yabanci.length) kusurlu.push(`${ham} [${yabanci.join(", ")}] ${en}`);
      if (!en.startsWith(`★ Step schema — ${wordFor(alanAdi(ham), "field", "en")}`)) kusurlu.push(`${ham}: ${en}`);
      if (!tr.startsWith(`★ Adım schema — ${alanAdi(ham)}`)) kusurlu.push(`${ham}: ${tr}`);
    }
    assert.deepEqual(kusurlu, []);
  } finally { yuzeyDiliniAyarla("tr"); }
});

test("IKD-EDT-A03 ⑤ Türkçe tamamlama kanondaki dizgeyi aynen gösterir, imza yalnız adları sayar", async () => {
  const { oneriler, imzalar } = await semaYuzu("tr");
  for (const o of oneriler) {
    assert.equal(o.etiket, alanAdi(o.ham), `${o.tip}.${alanAdi(o.ham)} önerisi Türkçe yüzde kayboldu`);
    assert.equal(tarifKismi(o.ayrinti), `${o.rozet} ${o.tip} şeması — ${o.ham}`, `${o.tip}.${o.etiket} ayrıntısı Türkçe yüzde değişti`);
  }
  for (const [tip, [imza]] of imzalar) {
    const sema = SEMA.semalar![tip]!;
    const alanlar = [...sema.zorunlu, ...(sema.opsiyonel ?? [])];
    assert.equal(imza, `${tip}( ${alanlar.map((a) => (sema.zorunlu.includes(a) ? alanAdi(a) : `[${alanAdi(a)}]`)).join(", ")} )`, `${tip} imza yardımı Türkçe yüzde değişti`);
  }
});

// ── ⑥ DOSYAYA YAZILAN ÖNERİ ─────────────────────────────────────────────────
//   Öneri dosyanın dilindedir. Türkçe bir dosyada arayüz İngilizce olsa da öneri
//   `Adım` ve `bağımlı` yazar; İngilizce dosya IKD-EDT-A02 nöbetlerindedir.
//   A suggestion is written in the language of the file. In a Turkish file it writes
//   Turkish names even when the interface is English.

const KANON_ADLARI = new Set<string>([
  ...SEMA.widgetTipleri.map((t) => t.ad), ...SEMA.kenarTipleri.map((k) => k.ad),
  ...Object.values(SEMA.semalar ?? {}).flatMap((s) => [...s.zorunlu, ...(s.birindenBiri ?? []).flat(), ...(s.opsiyonel ?? [])].map(alanAdi)),
  "kod", "ad", "ne", "aile", "içerir", "renk", "her", "görünür", "boşsa", "rota", "yetki", "yol", "metod", "çağır", "Tip", "Kural",
]);
/** Sözlüğün tip, kenar ve alan adlarının dosyada bulunmayan İngilizce karşılıkları. */
const INGILIZCE_AD_KARSILIKLARI = new Set<string>(["widget", "kenar", "parametre"].flatMap((b) =>
  Object.entries(SOZLUK[b] as Record<string, { en?: string }>).map(([, h]) => h.en ?? "").filter((en) => en && !KANON_ADLARI.has(en))));

interface YazilanOneri { readonly etiket: string; readonly yazilan: string }

/** Bir satırın sonunda gerçek tamamlama sağlayıcısının önerdiği etiket ve eklenen metin. */
async function yazilanOneriler(dil: "tr" | "en", metin: string): Promise<YazilanOneri[]> {
  const yol = join(geciciAlan("sarmal-ingilizce-yazilan-"), "ornek.sar");
  writeFileSync(yol, metin, "utf8");
  const belge = belgeKoy(yol, metin);
  const satirlar = metin.split("\n");
  const konum = new Position(satirlar.length - 1, satirlar[satirlar.length - 1]!.length);
  yuzeyDiliniAyarla(dil);
  try {
    const ogeler = (await tamamlamaSaglayici(() => dil).provideCompletionItems(belge as never, konum as never, undefined as never, undefined as never)) as
      Array<{ label: string; insertText?: string | { value: string } }> | undefined ?? [];
    return ogeler.map((o) => ({
      etiket: o.label,
      yazilan: typeof o.insertText === "string" ? o.insertText : (o.insertText?.value ?? o.label),
    }));
  } finally {
    yuzeyDiliniAyarla("tr");
  }
}

/** Önerinin dosyaya giren adları: etiketin ve eklenen metnin tanımlayıcıları (yer tutucu `KOD` hariç). */
const yazilanAdlar = (o: YazilanOneri): string[] =>
  [o.etiket, ...(o.yazilan.replace(/\$\{\d+:[^}]*\}/gu, " ").match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? [])];

const SATIRLAR: ReadonlyArray<readonly [string, string]> = [
  ["gövde içinde satır başı", "Faz( kod: FAZ-ORNEK ) {\n  "],
  ["Adım parantezi", "Adım( "],
  ["Katman parantezi", "Katman( kod: KAT-ORNEK, "],
];

test("IKD-EDT-A03 ⑥ Türkçe dosyaya her arayüz dilinde Türkçe ad önerilir / a Turkish file gets Turkish names", async () => {
  const kusurlu: string[] = [];
  for (const [ad, metin] of SATIRLAR) {
    const tr = await yazilanOneriler("tr", metin);
    const en = await yazilanOneriler("en", metin);
    assert.ok(tr.length > 10, `${ad}: yalnız ${tr.length} öneri geldi — nöbet kör`);
    const dizi = (l: YazilanOneri[]): string[] => l.map((o) => `${o.etiket} → ${o.yazilan}`).sort();
    assert.deepEqual(dizi(en), dizi(tr), `${ad}: İngilizce dilde dosyaya yazılan öneri Türkçe dildekinden ayrışıyor`);
    for (const o of en) {
      const yabanci = yazilanAdlar(o).filter((x) => INGILIZCE_AD_KARSILIKLARI.has(x));
      if (yabanci.length) kusurlu.push(`${ad}: "${o.etiket}" önerisi dosyaya ${yabanci.join(", ")} yazıyor (${o.yazilan})`);
    }
  }
  assert.deepEqual(kusurlu, [], "öneri dosyaya kanonda bulunmayan bir İngilizce ad yazıyor");

  // Türkçe gövdede kanonun her tipi kendi Türkçe adıyla önerilir ve o adı yazar.
  const tipler = await yazilanOneriler("en", "Faz( kod: FAZ-ORNEK ) {\n  ");
  for (const t of SEMA.widgetTipleri) {
    const o = tipler.find((x) => x.etiket === t.ad);
    assert.ok(o, `${t.ad} tipi satır başında önerilmiyor`);
    assert.ok(o.yazilan.startsWith(`${t.ad}(`), `${t.ad} önerisi dosyaya başka bir ad yazıyor: ${o.yazilan}`);
  }
  // Parantezde kanonun her kenarı kendi Türkçe adıyla önerilir ve `ad: ` yazar.
  const kenarlar = await yazilanOneriler("en", "Adım( ");
  for (const k of SEMA.kenarTipleri) {
    const o = kenarlar.find((x) => x.etiket === k.ad);
    assert.ok(o, `${k.ad} kenarı Adım parantezinde önerilmiyor`);
    assert.equal(o.yazilan, `${k.ad}: `, `${k.ad} önerisi dosyaya başka bir ad yazıyor`);
  }
});
