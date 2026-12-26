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
import { YOL_METINLERI, yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";
import { projeGrafiCikar } from "../src/minigraf-cekirdek.ts";
import { gorunumHtml, GORUNUMLER } from "../src/minigraf-gorunum.ts";
import { IkonDefteri, ayarlarGorunumHtml, rayBolumuHtml, satirlarHtml, satirlariUret, sinyallerBolumuHtml, trenBolumuHtml, type AgacKaynagi } from "../src/panel-cekirdek.ts";
import { kayitGorunumu, panoKaydi } from "../src/yuzey-cekirdek.ts";
import { trenSemaHtml, type KartVerisi } from "../src/tren-gorunum.ts";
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

test("İngilizce panelde Türkçe sözcük kalmaz / no Turkish word is left in an English panel", (t) => {
  // Kalan sözcükler metin kataloğundadır. Katalog b-texts ile çevrilince bu koşul kendiliğinden düşer ve sınama katılaşır.
  // The remaining words are in the text catalogue. Once b-texts has translated it, this condition turns itself off.
  yuzeyDiliniAyarla("en");
  if (YOL_METINLERI.genelYasa(1).includes("kapsam")) t.todo("yuzey-metinleri.ts is not translated on this branch yet");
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
