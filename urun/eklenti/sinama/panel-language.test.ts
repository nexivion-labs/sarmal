// ═══════════════════════════════════════════════════════════════════════════
// panel-language.test.ts — paneller seçilen dilde konuşur / the panels speak the chosen language (IKD-EDT-A03)
//
//   Tür, durum, değer, tarih ve sayaç okuyanın dilindedir; dosyanın dili sonucu değiştirmez.
//   Types, states, values, dates and counters are in the reader's language; the language of
//   the file does not change the result.
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import { Uri, kabukSifirla } from "./kabuk-kur.ts";
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { mevsimNormalize } from "../../cekirdek/src/denetci.ts";
import type { Program } from "../../cekirdek/src/sozdizim.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import type { Tani } from "../../cekirdek/src/tani.ts";
import { foreignWords } from "../../cekirdek/src/mixed-language.ts";
import { DURUM_CUBUGU_METINLERI, PANEL_METINLERI, fikirProjeIpucu, ipucuIsaretCiziciniKur, onayKapiIpucu, onayKararIpucu, onayKopyaIpucu, yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";
import { projeGrafiCikar } from "../src/minigraf-cekirdek.ts";
import { gorunumHtml, GORUNUMLER } from "../src/minigraf-gorunum.ts";
import { IkonDefteri, ayarlarGorunumHtml, rayBolumuHtml, satirlarHtml, satirlariUret, sekmeSeridiHtml, sinyallerBolumuHtml, trenBolumuHtml, type AgacKaynagi } from "../src/panel-cekirdek.ts";
import { DURUM_CUBUGU_GIRDILERI, kayitGorunumu, panoKaydi } from "../src/yuzey-cekirdek.ts";
import { trenSemaHtml, type KartVerisi } from "../src/tren-gorunum.ts";
import { TREN_STILI } from "../src/tren-betik.ts";
import { statusWord } from "../src/panel-words.ts";
import { anadizinHaritasi } from "../src/yolharitasi-cekirdek.ts";
import { ENGLISH_COMPANY, PLAN, ROOT, TURKISH_COMPANY, type Files } from "./panel-language-fixture.ts";

const { YolHaritasi } = await import("../src/yolharitasi.ts");
const { Tren } = await import("../src/tren.ts");
const { SinyallerAgaci } = await import("../src/sinyaller.ts");
const { turGoruntusunuYayinla } = await import("../src/tur-goruntusu.ts");
const EXTENSION = Uri.file(fileURLToPath(new URL("..", import.meta.url)));

beforeEach(() => kabukSifirla());
afterEach(() => yuzeyDiliniAyarla("tr"));

const parse = (source: string): Program => ayristir(belirtecle(source));

function view(files: Files, language: Lang) {
  yuzeyDiliniAyarla(language);
  const programs = new Map(Object.entries(files).map(([path, source]) => [path, parse(source)]));
  mevsimNormalize(programs);
  const image = { programlar: programs, yollar: [...programs.keys()], kirik: [], okunamayan: 0, dilDışı: [], tetik: "sinama", kapsam: undefined, belgeler: new Map(), sıra: 1 } as never;
  const roadmap = new YolHaritasi();
  roadmap.eklentiKoku = EXTENSION as never;
  roadmap.yenile(image);
  const train = new Tren();
  train.eklentiKoku = EXTENSION as never;
  train.goruntudenYerlestir(image);
  turGoruntusunuYayinla(image);
  return { programs, roadmap, train };
}

/** Ağacın bütün satırları, her dal açık. / Every row of a tree, with every branch open. */
const rows = (source: unknown, prefix: string): string => satirlarHtml(satirlariUret(source as AgacKaynagi, {
  acikMi: () => true, ikonCoz: () => undefined, dekor: () => undefined, eylemler: () => [], defter: new IkonDefteri(), onek: prefix,
}).map((u) => u.satir));

function cardTexts(data: { m: Record<string, unknown>; a: KartVerisi[] }): string[] {
  return [...Object.values(data.m).flat().map(String), ...data.a.flatMap((c) =>
    [c.a, c.t, ...c.f.map((field) => field?.[1] ?? ""), ...c.u.map(([name]) => name), ...c.y.map(([name]) => name), ...c.c.map(([, , name]) => name), c.d ?? "", c.e ?? "", c.l ?? ""])];
}

/** İnsanın ya da ekran okuyucunun okuduğu her metin. / Every text a person or a screen reader reads. */
function readable(html: string): string {
  // Profil kartının verisi gizli bir öğede JSON olarak durur; ekrana anahtarları değil değerleri çıkar.
  // The data of the profile cards is JSON in a hidden element; its values reach the screen, its keys do not.
  const cards = /<div id="tren-veri" hidden>([\s\S]*?)<\/div>/.exec(html);
  const shown = cards ? cardTexts(JSON.parse(cards[1]!.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))) : [];
  const body = html.replace(cards?.[0] ?? "\u0000", " ").replace(/<(style|script)\b[\s\S]*?<\/\1>/g, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const attributes = [...body.matchAll(/\s(?:title|aria-label|alt|data-[a-z-]*met(?:ni|in))="([^"]*)"/g)].map((m) => m[1]!);
  return [...shown, ...attributes, body.replace(/<[^>]*>/g, " ")].join("\n")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

const ENGLISH_FINDINGS: readonly Tani[] = [
  { duzey: "hata", kod: "bilinmeyen-tip", mesaj: "This type is not in the taxonomy.", oneri: "Use a known type.", satir: 3, sutun: 5 },
  { duzey: "uyarı", kod: "kırık-referans", mesaj: "This id is not defined.", satir: 4, sutun: 5 },
  { duzey: "bilgi", kod: "beceri-kartı-eksik", mesaj: "A card is missing.", satir: 5, sutun: 5 },
  { duzey: "bilgi", kod: "beceri-kartı-eksik", mesaj: "A second card is missing.", satir: 6, sutun: 5 },
];

/** Panelin bütün yüzleri, adıyla. / Every face of the panel, by name. */
function faces(files: Files, language: Lang): Map<string, string> {
  const { programs, roadmap, train } = view(files, language);
  const dag = roadmap.dagAl()!;
  const signals = new SinyallerAgaci(EXTENSION as never);
  const project = { kod: "PRJ-SHOP", ad: "Shop" };
  const records = ENGLISH_FINDINGS.map((tani) => ({ proje: project, dosya: PLAN, tani }));
  signals.yerlestir(records, project.kod);
  const chart = trenSemaHtml(train.ozetAl());
  const step = roadmap.kodlaBul("STP-2")!;
  const out = new Map<string, string>([
    ["roadmap", rayBolumuHtml({ agac: rows(roadmap, "ray"), kapali: {} })],
    ["cone card", roadmap.koniKartHtml(step)],
    ["train", trenBolumuHtml(chart, rows(train, "tren"), false, true)],
    ["signals", sinyallerBolumuHtml(rows(signals, "sinyaller"), false)],
    ["settings", ayarlarGorunumHtml({ miniGraf: "agac", tren: "seritler", makinist: "standart" })],
    ["clipboard", [signals.tumPanoMetni()!.metin, ...records.map(panoKaydi), ...records.map((r) => kayitGorunumu(r).ipucu)].join("\n")],
  ]);
  for (const name of GORUNUMLER) out.set(`mini graph ${name}`, gorunumHtml(projeGrafiCikar(dag, "STP-2", () => true, () => false), name));
  assert.ok(programs.size > 5);
  return out;
}

test("panelin dili dosyanın diline bağlı değildir / the language of the panel does not depend on the language of the file", () => {
  for (const language of ["tr", "en"] as const) {
    const fromEnglish = faces(ENGLISH_COMPANY, language), fromTurkish = faces(TURKISH_COMPANY, language);
    for (const [face, html] of fromEnglish) {
      if (face === "roadmap") continue;   // adın başlığı dosyanın dilini izler / the title of a name follows the file
      assert.equal(readable(html), readable(fromTurkish.get(face)!), `${face} (${language})`);
    }
  }
});

test("İngilizce panelde Türkçe sözcük kalmaz / no Turkish word is left in an English panel", () => {
  for (const [face, html] of faces(ENGLISH_COMPANY, "en")) assert.deepEqual([...new Set(foreignWords(readable(html), "en"))], [], face);
});

type Roadmap = InstanceType<typeof YolHaritasi>;
/** Ağacın satırları: etiket — açıklama. / The rows of the tree: label — description. */
function lines(roadmap: Roadmap): string[] {
  return satirlariUret(roadmap as unknown as AgacKaynagi, {
    acikMi: () => true, ikonCoz: () => undefined, dekor: () => undefined, eylemler: () => [], defter: new IkonDefteri(), onek: "ray",
  }).map((u) => `${u.satir.etiket} — ${u.satir.aciklama}`);
}

test("yol haritasının tarihi, karar durumu ve adı doğru dildedir / date, decision state and name are in the right language", () => {
  const english = lines(view(ENGLISH_COMPANY, "en").roadmap);
  assert.ok(english.some((l) => l.startsWith("First Release — 31 Jul ")), english.join("\n"));
  assert.ok(english.some((l) => l.includes("2 locked") && l.includes("1 superseded") && l.includes("1 archived")), english.join("\n"));
  assert.ok(english.some((l) => l.startsWith("Invoice Shop — ")), "Invoice keeps its plain I");
  assert.ok(english.some((l) => l.startsWith("Connect the API — ")), "API keeps its capitals");
  const turkish = lines(view(TURKISH_COMPANY, "tr").roadmap);
  assert.ok(turkish.some((l) => l.startsWith("First Release — 31 Temmuz ")), turkish.join("\n"));
  assert.ok(turkish.some((l) => l.includes("2 kilitli") && l.includes("1 revize")), turkish.join("\n"));
});

test("Mini Graf'ın tür sütunu ve ilerleme sayacı çevrilir / type column and counter of the Mini Graph are translated", () => {
  const face = (language: Lang, name: string): string => readable(faces(ENGLISH_COMPANY, language).get(`mini graph ${name}`)!);
  assert.match(face("en", "agac"), /Sublayer/);
  assert.match(face("en", "ilerleme"), /1\/5 Steps/);
  assert.match(face("tr", "agac"), /Alt katman/);
  assert.match(face("tr", "ilerleme"), /1\/5 Adım/);
});

test("İngilizce kök dosya da panelde köktür / an English root file is a root in the panel", () => {
  assert.deepEqual([...anadizinHaritasi([`${ROOT}/company_main.sar`, `${ROOT}/a.sar`])], [[ROOT, `${ROOT}/company_main.sar`]]);
  assert.equal(anadizinHaritasi(["/x/b_main.sar", "/x/a_anadizin.sar", "/x/ana.sar"]).get("/x"), "/x/a_anadizin.sar");
});

test("dar Mini Graf'ta tür adı kesilmez, yol ve eksik yazısı kısalır / a narrow Mini Graph never cuts a type name", () => {
  const html = faces(ENGLISH_COMPANY, "en").get("mini graph agac")!;
  const shrink = (selector: string): string => new RegExp(`(?:^|\\n)\\${selector}\\{([^}]*)\\}`).exec(html)![1]!;
  assert.match(shrink(".tip"), /flex:0 0 auto/);
  assert.match(shrink(".rozet.eksik"), /flex-shrink:1;min-width:3ch;overflow:hidden;text-overflow:ellipsis/);
  assert.match(html, /<span class=tip>Step<\/span>/);
  assert.match(html, /<span class="tip yol">Code · src\/checkout\.ts<\/span>/);
});

// ── İpucu, sayı ve ekran okuyucu adları / hovers, numbers and names for screen readers ──

/** Yol haritasının bütün satırları, ipuçlarıyla / every roadmap row with its hover. */
const roadmapRows = (roadmap: Roadmap) => satirlariUret(roadmap as unknown as AgacKaynagi, {
  acikMi: () => true, ikonCoz: () => undefined, dekor: () => undefined, eylemler: () => [], defter: new IkonDefteri(), onek: "ray",
}).map((u) => u.satir);

test("yol haritasının ipucu düz metindir, kullanıcının metni aynen kalır / a roadmap hover is plain text and keeps the user's text", () => {
  // Editörde işaret çizicisi kuruludur; ipucuna resim yazımı da girmemelidir. / The editor installs the sign drawer.
  ipucuIsaretCiziciniKur(() => "![](file:///sign.svg)");
  try {
    for (const [language, files] of [["en", ENGLISH_COMPANY], ["tr", TURKISH_COMPANY]] as const) {
      const hovers = roadmapRows(view(files, language).roadmap).map((r) => r.ipucu);
      const marked = [...hovers, fikirProjeIpucu("Shop", "PRJ-1", 2), onayKopyaIpucu("A1"),
        onayKapiIpucu({ kod: "A1", ne: "x", olcut: "y", dosya: "/a.sar", satir: 1 }), onayKararIpucu({ kod: "A1", damga: "onaylandı", notIster: false }),
      ].filter((t) => /\*\*|`|!\[|^_.*_$/mu.test(t));
      assert.deepEqual(marked, [], `${language}: Markdown signs in a plain title`);
      assert.ok(hovers.some((t) => /20\d\d-\d\d-\d\d/u.test(t)), "the target date is in a hover");
    }
    const own = "Reads `_main.sar` and **never** writes __init__";
    const files = { ...ENGLISH_COMPANY, [PLAN]: ENGLISH_COMPANY[PLAN]!.replace("The screen is drawn", own) };
    assert.ok(roadmapRows(view(files, "en").roadmap).some((r) => r.ipucu.includes(own)), "the user's own signs stay");
  } finally { ipucuIsaretCiziciniKur(undefined); }
});

test("kapsayıcının ipucu Mini Graf'ın durumunu söyler / the hover of a container tells the state of the Mini Graph", () => {
  const finished = { ...ENGLISH_COMPANY, [PLAN]: ENGLISH_COMPANY[PLAN]!.replace(/status: (?:in-progress|pending|unverified|blocked)/g, "status: done") };
  for (const [files, phase] of [[ENGLISH_COMPANY, "in-progress"], [finished, "done"]] as const) {
    const { roadmap } = view(files, "en");
    const graph = new Map(projeGrafiCikar(roadmap.dagAl()!).dugumler.map((d) => [d.kod, d]));
    let compared = 0;
    for (const { ipucu } of roadmapRows(roadmap)) {
      const node = graph.get(/^(?:Phase|Block|Layer|Sublayer) · (\S+)/u.exec(ipucu)?.[1] ?? "");
      if (!node?.durum) continue;
      compared++;
      assert.equal(ipucu.split("\n").at(-1)!.split(" · ")[0], statusWord(node.durum), `${node.kod}: ${ipucu} ≠ ${node.durum}`);
      if (node.tip === "Faz") assert.equal(statusWord(node.durum), phase);
    }
    assert.ok(compared >= 4, `only ${compared} containers were compared`);
  }
});

test("Ray ve Tren aynı kural sayısını söyler / Rail and Train tell the same number of rules", () => {
  const shown = faces(ENGLISH_COMPANY, "en");
  const rail = /Management.*?(\d+) rules?/su.exec(readable(shown.get("roadmap")!))?.[1];
  const train = /Canon.*?(\d+) rules?/su.exec(readable(shown.get("train")!))?.[1];
  assert.ok(rail && train, "both numbers are on the page");
  assert.equal(train, rail);
});

test("ajan kutusunda kod rozetlerin altında ezilmez / the code on an agent card is not squeezed by the badges", () => {
  const page = faces(ENGLISH_COMPANY, "en").get("train")!;
  assert.match(page, /<span class="aj-alt"><span class="aj-id"><span class="aj-alt-m">[^<]+<\/span>/u, "code and signs are one unit");
  assert.match(TREN_STILI, /\.aj-alt\{[^}]*flex-wrap:wrap/u);
  assert.match(TREN_STILI, /\.aj-id\{[^}]*flex:1 1 auto/u);
});

test("Türkçe panelde tür adları okunur yazılır / type names are readable in the Turkish panel", () => {
  const turkish = faces(TURKISH_COMPANY, "tr");
  const page = [...turkish.values()].join("\n");
  assert.ok(page.includes("Çalışma alanı"));
  assert.doesNotMatch(readable(page), /ÇalışmaAlanı|AltKatman/u);
  assert.match(turkish.get("train")!, /<i class="t-a"><\/i>tepe</u);
});

test("sayaç bütün kalır, uzun dökümde ad kalır / a counter stays whole; before a long note the name stays", () => {
  const row = (aciklama: string, step?: boolean): string => satirlarHtml([{ id: "ray/x", derinlik: 0, etiket: "Name", aciklama, ipucu: "", durum: "yaprak", komutlu: false, eylemler: [], step }]);
  assert.match(row("30 Kasım  ·  [318/389]"), /data-note="short"/u);
  assert.match(row("92 · 78 locked · 10 archived · 3 superseded"), /data-note="long"/u);
  assert.doesNotMatch(row("why this Step is on the rail now", true), /data-note/u);
  assert.ok(faces(ENGLISH_COMPANY, "en").get("roadmap")!.includes('data-note="short"'));
});

test("durum çubuğu açılan sekmenin adını söyler / the status bar names the tab it opens", () => {
  for (const language of ["tr", "en"] as const) {
    yuzeyDiliniAyarla(language);
    for (const g of DURUM_CUBUGU_GIRDILERI) {
      const tab = PANEL_METINLERI.sekmeAdi(/makinist/iu.test(g.komut) ? "makinist" : "sinyaller");
      assert.ok(DURUM_CUBUGU_METINLERI[g.metin].eylem.includes(tab), `${language} ${g.metin}: ${DURUM_CUBUGU_METINLERI[g.metin].eylem}`);
    }
  }
});

test("sekme ve seçenek grubunun ekran okuyucu adı vardır / tabs and option groups have a name for screen readers", () => {
  const icons = { ray: "<svg/>", tren: "<svg/>", makinist: "<svg/>", sinyaller: "<svg/>", ayarlar: "<svg/>" };
  const names = (language: Lang, driver: number, stop: number, caution: number): string[] => {
    yuzeyDiliniAyarla(language);
    return [...sekmeSeridiHtml("ray", icons, driver, { dur: stop, dikkat: caution }).matchAll(/role="tab"[^>]* aria-label="([^"]*)"/g)].map((m) => m[1]!);
  };
  assert.deepEqual(names("en", 3, 2, 5), ["Rail", "Train", "Driver, 3 waiting", "Signals, 2 Stop, 5 Caution", "Settings"]);
  assert.deepEqual(names("tr", 3, 0, 7), ["Ray", "Tren", "Makinist, 3 bekleyen", "Sinyaller, 7 Dikkat", "Ayarlar"]);
  assert.deepEqual(names("en", 0, 0, 0), ["Rail", "Train", "Driver", "Signals", "Settings"]);
  const settings = ayarlarGorunumHtml({ miniGraf: "agac", tren: "seritler", makinist: "standart" });
  assert.doesNotMatch(settings, /radiogroup/u);
  for (const [, id] of settings.matchAll(/role="group" aria-labelledby="([^"]+)"/g)) assert.ok(settings.includes(`<h3 id="${id}">`), id);
  assert.equal(settings.match(/role="group"/g)?.length, 3);
});
