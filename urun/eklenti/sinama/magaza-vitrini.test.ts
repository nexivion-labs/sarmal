// magaza-vitrini.test.ts — MGZ-A10 mağaza vitrini nöbeti
//
//   NEYİ ÖLÇER. Founder'ın 2026-10-10 hükmüyle mağaza vitrini iki dilde seçilmiş
//   adı ve kısa açıklamayı taşır, mağaza beniokusu eklentiye odaklanan ayrı bir
//   İngilizce dosyadır ve paket o dosyayla üretilir; depodaki Türkçe benioku
//   olduğu gibi kalır. Bu dosya bildirimi, beniokuyu ve paketleme komutlarını
//   birlikte ölçer.
//
//   ANAHTAR SÖZCÜKLER. Founder 2026-10-10 tarihinde karar sayfasının "Vitrin
//   taslağı 3: anahtar sözcükler" kaleminde önerilen otuz sözcüğün girmesine
//   hükmetmiştir. Founder 2026-12-31 tarihinde listenin spec aramalarını da
//   karşılamasını istemiş ve seçimi lider ajana bırakmıştır: on sözcük çıkmış
//   (sar, drift, diagnostics, declarative, intent, governance, dependency graph,
//   workflow, documentation, türkçe), on sözcük girmiştir (spec-driven
//   development, spec, specs, spec kit, ai spec, sdd, requirements, context
//   engineering, ai coding, coding agents). Kısa açıklamanın başına aynı gün
//   "spec" vurgusu eklenmiştir. Liste aşağıda sabitlenir ve bildirim onunla
//   sırasıyla, bire bir karşılaştırılır; mağaza otuzdan fazlasına izin vermediği
//   için bir sözcük eklemek ancak bir başkasını çıkararak ve bu listeyi bilerek
//   değiştirerek mümkündür. Liste yapay zekâ asistanlarının markalarını taşımaz;
//   "spec kit" Founder'ın adıyla istediği arama sözüdür. Eklenti ayrıca
//   mağazanın yapay zekâ kategorisinde durur (HTR-MAGAZA-VITRININDE-YAPAY-ZEKA-
//   VURGUSU-YOK); kategori adı VS Code'un kabul ettiği sabit kümeden okunmuştur.
//
//   🇬🇧 The thirty keywords and the short description are the Founder's choice
//   (2026-10-10, revised on 2026-12-31 to cover searches for "spec"). The list is
//   pinned below, because the Marketplace allows no more than thirty.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { toCode, type SettingKey } from "../src/setting-names.ts";
import { AYAR_METINLERI, PANEL_METINLERI, yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";

const KOK = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const oku = (ad: string): string => readFileSync(join(KOK, ad), "utf8");
const json = (ad: string): Record<string, string> => JSON.parse(oku(ad));
const paket = JSON.parse(oku("package.json")) as {
  displayName: string;
  description: string;
  keywords: string[];
  categories: string[];
  scripts: Record<string, string>;
};

test("MGZ: manifest ad ve açıklamayı yerelleştirme anahtarlarından alır", () => {
  assert.equal(paket.displayName, "%sarmal.displayName%");
  assert.equal(paket.description, "%sarmal.description%");
});

test("MGZ: İngilizce ad ve kısa açıklama Founder'ın seçtiği metindir", () => {
  const en = json("package.nls.json");
  assert.equal(en["sarmal.displayName"], "Sarmal: Plan & Guardrails for AI Agents");
  assert.equal(
    en["sarmal.description"],
    "Spec-driven planning for AI coding agents. Write your project's plan, structure and rules in .sar files; Sarmal checks them against the disk on every save and serves the same truth to your agents over MCP.",
  );
});

test("MGZ: Türkçe ad ve kısa açıklama Founder'ın seçtiği metindir", () => {
  const tr = json("package.nls.tr.json");
  assert.equal(tr["sarmal.displayName"], "Sarmal: Yapay Zekâ Ajanları için Plan ve Ray");
  assert.equal(
    tr["sarmal.description"],
    "Yapay zekâ kodlama ajanları için spec güdümlü planlama. Projenizin planını, yapısını ve kurallarını .sar dosyalarına yazın; Sarmal her kayıtta bunları diskle karşılaştırır ve aynı gerçeği MCP üzerinden ajanlarınıza sunar.",
  );
});

/** Otuz sözcük: 2026-10-10 karar sayfası, 2026-12-31 düzeltmesiyle. / The thirty keywords, as revised on 2026-12-31. */
const KARAR_SOZCUKLERI = [
  "sarmal", "ai agents", "ai", "llm", "mcp", "model context protocol", "agentic", "guardrails",
  "planning", "project plan", "roadmap", "architecture", "drift detection", "linter", "dsl",
  "specification", "spec driven", "spec-driven development", "spec", "specs", "spec kit", "ai spec",
  "sdd", "requirements", "context engineering", "ai coding", "coding agents", "folder structure",
  "knowledge graph", "turkish",
];

/** VS Code'un kabul ettiği mağaza kategorileri (EXTENSION_CATEGORIES · VS Code 1.145). */
const GECERLI_KATEGORILER = new Set([
  "AI", "Azure", "Chat", "Data Science", "Debuggers", "Extension Packs", "Education", "Formatters",
  "Keymaps", "Language Packs", "Linters", "Machine Learning", "Notebooks", "Programming Languages",
  "SCM Providers", "Snippets", "Testing", "Themes", "Visualization", "Other",
]);

test("MGZ: anahtar sözcük alanı karar sayfasındaki otuz sözcüğü bire bir taşır", () => {
  const liste = paket.keywords;
  assert.equal(KARAR_SOZCUKLERI.length, 30, "karar listesi otuz sözcüktür");
  assert.equal(liste.length, 30, `anahtar sözcük sayısı ${liste.length}; karar otuz sözcüktür`);
  assert.deepEqual(liste, KARAR_SOZCUKLERI);
  assert.equal(new Set(liste.map((s) => s.toLowerCase())).size, liste.length, "yinelenen anahtar sözcük var");
  assert.ok(!liste.some((s) => /orkestrasyon/i.test(s)), "kapalı ürün adı anahtar sözcükte bulunamaz");
});

test("MGZ: anahtar sözcükler yapay zekâ, ajan ve MCP aramasını karşılar; başka ürünün markasını taşımaz", () => {
  const liste = paket.keywords;
  for (const temel of ["ai", "ai agents", "mcp", "llm", "guardrails", "spec", "spec-driven development", "ai spec"])
    assert.ok(liste.includes(temel), `temel sözcük eksik: ${temel}`);
  for (const marka of [/claude/i, /copilot/i, /cursor/i, /codex/i, /gemini/i, /chatgpt/i, /openai/i])
    assert.ok(!liste.some((s) => marka.test(s)), `başka ürünün markası anahtar sözcükte bulunamaz: ${marka}`);
});

test("MGZ: eklenti mağazanın yapay zekâ kategorisindedir ve her kategori geçerlidir", () => {
  const kategoriler = paket.categories;
  assert.ok(kategoriler.includes("AI"), "AI kategorisi eksik");
  assert.ok(kategoriler.includes("Programming Languages"), "dil kategorisi eksik");
  assert.equal(new Set(kategoriler).size, kategoriler.length, "yinelenen kategori var");
  for (const k of kategoriler) assert.ok(GECERLI_KATEGORILER.has(k), `mağazanın tanımadığı kategori: ${k}`);
});

test("MGZ: mağaza beniokusu ilk bakışta kurulumu, MCP bağlantısını ve depoyu gösterir; göreli yol taşımaz", () => {
  const en = oku("README.en.md");
  assert.match(en, /^## Getting started$/m, "kurulum bölümü yok");
  assert.ok(en.includes("code --install-extension nexivion-labs.sarmal"), "kurulum komutu yok");
  assert.ok(en.includes("urun/cekirdek/src/mcp.ts"), "MCP sunucusunun bağlantı komutu yok");
  assert.ok(en.includes("https://github.com/nexivion-labs/sarmal"), "depo bağlantısı yok");
  // Mağaza göreli yolları kendi kurallarıyla çözer; görsel ve bağlantılar tam adres taşır.
  const hedefler = [...en.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? "");
  assert.ok(hedefler.length > 0, "beniokuda hiç bağlantı yok");
  for (const h of hedefler) assert.match(h, /^https:\/\//, `göreli ya da güvensiz bağlantı: ${h}`);
  // Tanı sayısı Türkçe beniokunun ölçülmüş sayısıyla aynıdır; iki yüz ayrı sayı söyleyemez.
  // Sayının eki sayıya göre değişir (198'i, 199'u); nöbet eke değil sayıya bakar.
  const trSayi = /Tanı metinlerinin (\d+)'[ıiuü]/.exec(oku("README.md"))?.[1];
  const enSayi = /Each of the (\d+) diagnostics/.exec(en)?.[1];
  assert.ok(trSayi && enSayi, "tanı sayısı iki beniokudan okunamadı");
  assert.equal(enSayi, trSayi);
});

test("MGZ: mağaza beniokusu ayrı bir İngilizce dosyadır ve Türkçe benioku ondan farklıdır", () => {
  assert.ok(existsSync(join(KOK, "README.en.md")), "README.en.md yok");
  const en = oku("README.en.md");
  const tr = oku("README.md");
  assert.notEqual(en, tr);
  assert.ok(en.startsWith("# Sarmal: Plan & Guardrails for AI Agents"));
  assert.ok(!/[ğĞşŞıİ]/.test(en), "İngilizce beniokuda Türkçe harf kalmış");
  assert.ok(!/orkestrasyon/i.test(en), "kapalı ürün adı beniokuda bulunamaz");
});

test("pakete İngilizce günlük girer, Türkçesi depoda kalır / the package carries the English changelog", () => {
  const changelog = oku("CHANGELOG.md");
  const own = [...changelog.matchAll(/`(?:[^`]*[ğĞşŞıİ][^`]*)`/gu)].map((m) => m[0]);
  assert.deepEqual(own, ["`Adım`", "`sınır`"], "yalnız iki yazımı anlatan örnek Türkçe olabilir");
  assert.doesNotMatch(changelog.replace(/`[^`]*`/gu, ""), /[ğĞşŞıİ]/u);
  assert.match(oku(".vscodeignore"), /^CHANGELOG\.tr\.md$/mu);
  // Kapatma yolu iki dilde de yazılıdır. / How to stop is written in both languages.
  assert.ok(oku("README.en.md").includes(`Sarmal: ${TEXTS.en["command.stopTranslatingProject"]}`) && oku("README.md").includes(`Sarmal: ${TEXTS.tr["command.stopTranslatingProject"]}`));
});

test("MGZ: paketleme komutları mağaza beniokusunu açıkça seçer", () => {
  assert.match(paket.scripts["package"] ?? "", /--readme-path README\.en\.md/);
  assert.match(oku("arac/kur.mjs"), /"--readme-path", "README\.en\.md"/);
});

// ── Ayar sayfası ve tanıtım metinleri: okunur seçenek adı, var olan yer, doğru işaret ──
//    The settings page and the walkthrough texts: readable names, real places, right marks

type Texts = Record<string, string>;
interface Setting { type?: string; enum?: string[]; enumItemLabels?: string[]; enumDescriptions?: string[]; items?: Setting; deprecationMessage?: string }
const PACKAGE = JSON.parse(oku("package.json")) as { contributes: { configuration: { properties: Record<string, Setting> }; walkthroughs: Array<{ steps: unknown[] }>; commands: Array<{ title: string }> } };
const TEXTS: Record<"tr" | "en", Texts> = { tr: json("package.nls.tr.json"), en: json("package.nls.json") };
const LANGUAGES = ["tr", "en"] as const;
const resolve = (text: string, lang: "tr" | "en"): string | undefined => TEXTS[lang][/^%(.+)%$/u.exec(text)?.[1] ?? ""];
const SETTINGS = PACKAGE.contributes.configuration.properties;
/** Panel görünümleri ve sekmeleri kendi kimlikleriyle bilir. / The panel knows views and tabs by its own ids. */
const codeWord = (id: string, value: string): string => toCode(id.replace("sarmal.", "") as SettingKey, value) as string;

test("her açılır liste iki dilde okunur ad gösterir, saklanan değer değişmez / every list shows readable names in both languages", () => {
  const lists = Object.entries(SETTINGS).filter(([, s]) => s.enum && !s.deprecationMessage);
  assert.deepEqual(lists.map(([id]) => id), ["sarmal.language", "sarmal.miniGraphView", "sarmal.trainChartView", "sarmal.driverView"]);
  for (const [id, setting] of lists) {
    assert.equal(setting.enumItemLabels?.length, setting.enum!.length, `${id}: değer sayısı kadar ad yok`);
    for (const lang of LANGUAGES) for (const label of setting.enumItemLabels!) assert.ok(resolve(label, lang), `${id}: ${label} ${lang} metni yok`);
  }
  const names = (id: string, lang: "tr" | "en"): unknown[] => SETTINGS[id]!.enumItemLabels!.map((l) => resolve(l, lang));
  assert.deepEqual(names("sarmal.language", "en"), ["Automatic", "Türkçe", "English"]);
  assert.deepEqual(names("sarmal.language", "tr"), ["Otomatik", "Türkçe", "English"]);
  assert.deepEqual(SETTINGS["sarmal.language"]!.enum, ["auto", "tr", "en"]);
});

test("ayar sayfası ile panel aynı adı söyler / the settings page and the panel use one name", () => {
  try {
    for (const lang of LANGUAGES) {
      yuzeyDiliniAyarla(lang);
      for (const [id, surface] of [["sarmal.miniGraphView", "miniGraf"], ["sarmal.trainChartView", "tren"], ["sarmal.driverView", "makinist"]] as const)
        assert.deepEqual(SETTINGS[id]!.enumItemLabels!.map((l) => resolve(l, lang)), SETTINGS[id]!.enum!.map((v) => AYAR_METINLERI.secenek(surface, codeWord(id, v))), `${lang} ${id}`);
      // VS Code dizi öğelerinde yalnız açıklama gösterir, ad gösteremez. / For array items VS Code can show a description only.
      const tabs = SETTINGS["sarmal.tabOrder"]!.items!;
      assert.deepEqual(tabs.enumDescriptions!.map((l) => resolve(l, lang)), tabs.enum!.map((v) => PANEL_METINLERI.sekmeAdi(codeWord("sarmal.tabOrder", v) as never)), `${lang} sekmeler`);
    }
  } finally { yuzeyDiliniAyarla("tr"); }
});

test("satır içi tanı ayarı varsayılan olarak boş duran panele göndermez / the text does not send the reader to a panel that is empty by default", () => {
  assert.doesNotMatch(TEXTS.en["config.inlineDiagnostics"]!, /Problems/u);
  assert.doesNotMatch(TEXTS.tr["config.inlineDiagnostics"]!, /Problems|Sorunlar/u);
  assert.match(TEXTS.en["config.inlineDiagnostics"]!, /Signals tab/u);
  assert.match(TEXTS.tr["config.inlineDiagnostics"]!, /Sinyaller sekmesi/u);
});

test("tanıtımda kod çift ters tırnakla yazılır ve adım sayısı doğrudur / the walkthrough marks code with double backticks", () => {
  for (const lang of LANGUAGES) for (const [key, text] of Object.entries(TEXTS[lang]).filter(([k]) => k.startsWith("walkthrough.")))
    assert.doesNotMatch(text, /(?<!`)`(?!`)/u, `${lang} ${key}: tek ters tırnak ekranda görünür`);
  assert.match(TEXTS.tr["walkthrough.description"]!, new RegExp(`${PACKAGE.contributes.walkthroughs[0]!.steps.length} adımda`, "u"));
});

test("İngilizce komut adları başlık yazımındadır / English command titles use title case", () => {
  const SMALL = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "this"]);
  // Parantez ve uzun çizgiden sonrası açıklamadır. / What follows a bracket or a dash is an explanation.
  for (const { title } of PACKAGE.contributes.commands) {
    const name = resolve(title, "en")!.split(/ [(—]/u)[0]!;
    if (/^Approve with note$/u.test(name)) continue;   // emekli komut, palette görünmez / retired, not in the palette
    for (const word of name.split(" ")) assert.ok(SMALL.has(word) || !/^\p{Ll}/u.test(word), `${title}: ${name}`);
  }
});
