// ═══════════════════════════════════════════════════════════════════════════
// command-language.test.ts — komut satırı iki dilde / the command line in two languages (IKD-DIL-A05)
//
//   Cümle okuyanın dilinde, ad dosyanın dilindedir. Buradaki sınamalar ev klasörünü
//   okumaz: her alt süreç kendi ortamını alır.
//   The sentence follows the reader, the name follows the file. No test reads the home
//   folder: every child process gets its own environment.
// ═══════════════════════════════════════════════════════════════════════════

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { backboneTexts, canonicalArguments, COMMAND_ALIASES, commandTexts, FLAG_ALIASES, kindName, kindOf } from "../src/command-texts.ts";
import { beyanÇöz } from "../src/gateway.ts";
import { MCP_ARAC_ADI } from "../src/mcp-metinleri.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { runTexts } from "../src/run-texts.ts";
import { sablonTurleri } from "../src/sablon.ts";
import { translateText } from "../src/translate-text.ts";
import type { Lang } from "../src/vocabulary.ts";
import { agaciYaz } from "../src/yazdir.ts";

const CLI = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url));
const home = mkdtempSync(join(tmpdir(), "command-language-"));
after(() => rmSync(home, { recursive: true, force: true }));

interface Run { out: string; code: number | null }
/** Komutu yalıtılmış bir ortamda koşturur. / Runs a command in an isolated environment. */
function sarmal(args: readonly string[], options: { lang?: Lang; env?: Record<string, string>; cwd?: string } = {}): Run {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, SARMAL_DIL: options.lang ?? "", VSCODE_NLS_CONFIG: "", ...options.env };
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env, cwd: options.cwd ?? home, timeout: 120_000 });
  return { out: `${r.stdout}${r.stderr}`, code: r.status };
}

const ROOT_TR = 'Proje( kod: PRJ-SHOP, ad: "Shop", ne: "A small shop" ) {\n  Kitaplık( kod: LIB-WORK, yol: "is/", ne: "work" )\n}\n';
const PLAN_TR = `Faz( kod: PHS-1, ad: "One", ne: "First phase" ) {
  Blok( kod: BLK-1, ad: "Cart", ne: "The cart" ) {
    Katman( kod: LYR-1, ad: "Data", ne: "Data layer" ) {
      AltKatman( kod: SUB-1, ad: "Tables", ne: "Tables" ) {
        Adım( kod: STP-1, ad: "Table",  durum: tamamlandı,  ne: "Create the table" )
        Adım( kod: STP-2, ad: "Import", durum: geliştirmede, bağımlı: [ STP-1 ], ne: "Import the goods" )
        Adım( kod: STP-3, ad: "Export", durum: beklemede,   bağımlı: [ STP-2 ], ne: "Export the goods" )
      }
    }
  }
}
Kural orderRule( kod: RUL-1, ne: "invoice first: always", ebedi: evet, koşul: ad.uzunluk > 3 ve ad != boş veya değil ne )
Etmen( kod: AGT-1, tür: uzman, yetki: L6, bellek: izole, ne: "Builds", mcpİzinleri: [ "MCP-X:remove" ] )
Hatırlatıcı( kod: RMD-1, ne: "Look again", hatırlat: [ STP-1 ] )
`;
function project(name: string, lang: Lang): string {
  const folder = join(home, name);
  mkdirSync(join(folder, "is"), { recursive: true });
  writeFileSync(join(folder, lang === "en" ? "shop_main.sar" : "shop_anadizin.sar"), translateText(ROOT_TR, lang).text);
  writeFileSync(join(folder, "is", "plan.sar"), translateText(PLAN_TR, lang).text);
  return folder;
}
const english = project("english", "en"), turkish = project("turkish", "tr");

// Kullanıcının içeriği ve değişmeyen araç adları. / Content of the user and tool names that never change.
const CONTENT = [...Object.values(MCP_ARAC_ADI), home, "is/", "is/plan.sar", "shop_anadizin.sar", "ebedi.kilit.json"];

// ── ① adlar / names ─────────────────────────────────────────────────────────

test("her dağıtıcı kolunun bir İngilizce adı vardır ve hiçbir takma ad çakışmaz", () => {
  const source = readFileSync(CLI, "utf8");
  const branches = [...source.matchAll(/if \(yol === "([^"]+)"(?: \|\| yol === "([^"]+)")?/gu)].map((m) => [m[1]!, m[2]].filter((x): x is string => x !== undefined)).filter((b) => b[0] !== "--help");
  const targets = new Set(Object.values(COMMAND_ALIASES));
  const same = new Set(["rbac", "gateway"]);                       // iki dilde aynı ad / one name in both languages
  assert.deepEqual(branches.filter((b) => !b.some((name) => targets.has(name) || same.has(name))), [], "İngilizce adı olmayan komut");
  const turkishNames = new Set(branches.flat()), tools = new Set<string>(Object.values(MCP_ARAC_ADI));
  for (const [alias, target] of Object.entries(COMMAND_ALIASES)) {
    assert.ok(turkishNames.has(target), `${alias} → ${target}: böyle bir komut yok`);
    assert.ok(!turkishNames.has(alias) && !tools.has(alias), `${alias} başka bir ada düşüyor`);
  }
  assert.equal(new Set(Object.values(FLAG_ALIASES)).size, Object.keys(FLAG_ALIASES).length);
  for (const flag of Object.values(FLAG_ALIASES)) assert.ok(source.includes(`"${flag}"`), `${flag} dağıtıcıda okunmuyor`);
});

test("takma ad yalnız komutu ve bayrakları çevirir, değerlere dokunmaz", () => {
  assert.deepEqual(canonicalArguments(["find", "check", "next", "--root", "--name"]), ["gezin", "check", "next", "--kok", "--ad"]);
  assert.deepEqual(canonicalArguments(["gezin", "X", "--kok"]), ["gezin", "X", "--kok"]);
  assert.deepEqual(canonicalArguments(["constructor", "--toString"]), ["constructor", "--toString"]);
});

test("şablon türü iki dilde de tanınır ve İngilizce listede Türkçe ad kalmaz", () => {
  for (const kind of sablonTurleri()) {
    assert.equal(kindOf(kindName(kind, "en")), kind);
    assert.equal(kindOf(kind), kind);
    assert.deepEqual(foreignWords(kindName(kind, "en"), "en"), [], kind);
  }
});

// ── ② metinler / texts ──────────────────────────────────────────────────────

/** Çizelgedeki her cümleyi örnek değerlerle kurar. / Builds every sentence of a catalogue with sample values. */
function sentences(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node === "function") {
    for (const sample of [["X-1", "X-2"], "X-1", 2]) {
      try { return sentences((node as (...a: unknown[]) => unknown)(...Array.from({ length: 6 }, () => sample)), path); } catch { /* sonraki örnek / next sample */ }
    }
    assert.fail(`${path}: örnek değerle kurulamadı`);
  }
  return node && typeof node === "object" ? Object.entries(node).flatMap(([key, value]) => sentences(value, path ? `${path}.${key}` : key)) : [];
}

test("komut metinlerinin İngilizce hanesinde Türkçe sözcük yoktur ve iki hane ayrıdır", () => {
  // Bu ikisi gerçek dosya adı ve sözleşme kodudur. / These are a file name and the id of a contract.
  const allowed = [...CONTENT, "kayit.json", "kayit.md", "is/nitelik/goc/kanon_tutarlilik.sar", "mek_sef.sar", "SZL-MÜZAKERE", "taslak.ts:1"];
  for (const [name, build] of [["command", (l: Lang) => commandTexts(l, l)], ["backbone", backboneTexts], ["run", runTexts]] as const) {
    const en = sentences(build("en")), tr = new Map(sentences(build("tr")));
    assert.ok(en.length > 20, `${name}: çizelge gezilemedi`);
    const mixed = en.map(([path, text]) => [path, foreignWords(text, "en", allowed)] as const).filter(([, words]) => words.length);
    assert.deepEqual(mixed, [], `${name}: İngilizce metinde Türkçe sözcük`);
    const untranslated = en.filter(([path, text]) => /\p{L}{4}/u.test(text.replace(/X-\d/gu, "")) && tr.get(path) === text).map(([path]) => path);
    assert.deepEqual(untranslated, [], `${name}: iki dilde aynı kalan cümle`);
  }
});

test("yardım metni her komutu iki dilde anar", () => {
  const tools = Object.values(MCP_ARAC_ADI), tr = commandTexts("tr").help(tools), en = commandTexts("en").help(tools);
  for (const alias of Object.keys(COMMAND_ALIASES)) assert.match(en, new RegExp(`^  ${alias}(?= |$)`, "mu"), `İngilizce yardımda yok: ${alias}`);
  const rows = [...tr.matchAll(/^ {2}([\p{L}-]+)(?= )/gmu)].map((m) => m[1]!);
  assert.equal(new Set(rows).size, 36, `Türkçe yardım 36 komut anmalı: ${rows.join(" ")}`);   // IKD-BIN-A08: bolge komutu
  assert.deepEqual(foreignWords(en, "en", [...tools, "kayit.json", "kayit.md"]), []);
});

test("kullanıcının yazacağı sözcük projenin dilindedir, cümle okuyanın", () => {
  assert.match(commandTexts("en", "tr").check.basisOpen(1, 0), /write dayanak: KRR-… or dayanaksız: "reason"/u);
  assert.match(commandTexts("en", "en").check.basisOpen(1, 0), /write basedOn: DEC-… or noBasis: "reason"/u);
  assert.match(commandTexts("tr", "en").planUpdated("a.sar", "tamamlandı"), /durum: tamamlandı/u);
});

// ── ③ gerçek çıktılar / real output ─────────────────────────────────────────

test("İngilizce projede komutlar tek bir Türkçe sözcük basmaz", { timeout: 600_000 }, () => {
  writeFileSync(join(home, "empty.sar"), "");
  const calls: string[][] = [
    [], ["help"], ["next", english], ["order", english], ["rail", english], ["backbone", english], ["impact", "STP-1", english], ["impact", "NONE", english],
    ["tree", join(english, "is/plan.sar"), "--root", "NONE"], ["tree", join(english, "is/plan.sar"), "--id"], ["document", "empty.sar"], ["nonsense"], ["missing.sar"], [english],
    ["check"], ["new"], ["start", "nonsense"], ["run-step", "STP-2", english], ["league"], ["word", "zzz"], ["lock", english], ["contents"],
    ["translate"], ["translate", english, "--lang", "en"], ["root-surface", english], ["instruction-twins", english],
  ];
  for (const call of calls) {
    const { out } = sarmal(call, { lang: "en" });
    assert.deepEqual(foreignWords(out, "en", [...CONTENT, "kayit.json", "kayit.md"]), [], `sarmal ${call.join(" ")}\n${out}`);
    assert.ok(out.trim().length > 0, `sarmal ${call.join(" ")} hiçbir şey basmadı`);
  }
});

/** Sarmal kurulumunun kendi yolları ve kimlikleri: metinde ad olarak geçer. / Paths and ids of the Sarmal installation; they stand in the text as names. */
const INSTALLATION = ["kayit.json", "kayit.md", "kurallar", "oz/kayit/asistan_kontrolcu.sar"];

// Metni başka modüllerde yaşayan komutlar (öğretim, brifing, şablon, denetim, prizma). / Commands whose text lives in other modules.
test("başka modüllerin metnini basan komutlar da tek bir Türkçe sözcük basmaz", { timeout: 600_000 }, () => {
  const kinds = sablonTurleri().map((kind) => ["start", kindName(kind, "en")]), faults: string[] = [];
  for (const call of [["check", english], ["find", "STP-1", english], ["scorecard", english], ["start"], ["rbac", english], ["gateway", english], [join(english, "is/plan.sar")],
    ["teach"], ["teach", "broken-reference"], ["brief", "STP-1", english], ["render", join(english, "is/plan.sar"), "--md"], ...kinds]) {
    const { out } = sarmal(call, { lang: "en" }), left = foreignWords(out, "en", [...CONTENT, ...INSTALLATION]);
    if (left.length || !out.trim()) faults.push(`sarmal ${call.join(" ")}: ${[...new Set(left)].join(" ")}`);
  }
  assert.deepEqual(faults, []);
});

test("Türkçe ve İngilizce komut adı aynı cevabı verir", { timeout: 300_000 }, () => {
  for (const [tr, en] of [[["sonraki", turkish], ["next", turkish]], [["etki", "STP-1", turkish], ["impact", "STP-1", turkish]], [["graf", turkish, "--kok", "BLK-1"], ["graph", turkish, "--root", "BLK-1"]],
    [["denetle", turkish, "--tanı", "açık-adım"], ["check", turkish, "--diagnostic", "açık-adım"]]] as const) assert.deepEqual(sarmal(tr, { lang: "tr" }), sarmal(en, { lang: "tr" }));
  // Süzgeç iki kimliği de kabul eder. / The filter takes both ids.
  const face = sarmal(["check", turkish, "--diagnostic", "open-step"], { lang: "en" });
  assert.match(face.out, /\[open-step\]/u);
  assert.doesNotMatch(face.out, /you typed/u);
});

test("Türkçe okuyan İngilizce dosyanın adlarını dosyada yazdığı gibi görür", { timeout: 300_000 }, () => {
  assert.match(sarmal(["etki", "STP-1", english], { lang: "tr" }).out, /🟡 STP-2 {2}\(Step · is\/plan\.sar\)/u);
  assert.match(sarmal(["impact", "STP-1", turkish], { lang: "en" }).out, /🟡 STP-2 {2}\(Adım · is\/plan\.sar\)/u);
  const tree = agaciYaz(ayristir(belirtecle(translateText(PLAN_TR, "en").text)), "tr");
  assert.match(tree, /^🌀 Program — 4 bildirim/u);
  assert.match(tree, /Step {2}\(id: STP-2 {2}name: "Import" {2}status: in-progress {2}dependsOn: \[STP-1\]/u);
  assert.match(tree, /Rule orderRule {2}\(.*immutable: yes {2}condition: .*name\.length > 3.* and .*name != empty.* or .*not what/u);
});

test("cevabın dili: --lang, SARMAL_DIL, VS Code, projenin dili", { timeout: 300_000 }, () => {
  const heading = (args: string[], env: Record<string, string>): string => sarmal(args, { env }).out.split("\n")[0]!;
  const vscode = (userLocale: string): string => JSON.stringify({ userLocale });
  assert.match(heading(["sonraki", english], {}), /^🎯 What/u, "projenin dili");
  assert.match(heading(["sonraki", turkish], {}), /^🎯 Adım-seçici/u, "projenin dili");
  assert.match(heading(["sonraki", turkish], { VSCODE_NLS_CONFIG: vscode("de") }), /^🎯 What/u, "VS Code");
  assert.match(heading(["sonraki", turkish], { VSCODE_NLS_CONFIG: vscode("en"), SARMAL_DIL: "tr" }), /^🎯 Adım-seçici/u, "SARMAL_DIL");
  assert.match(heading(["--lang", "en", "sonraki", turkish], { SARMAL_DIL: "tr" }), /^🎯 What/u, "--lang, komuttan önce");
  assert.equal(sarmal(["next", "--lang", "de"]).code, 1);
  // Doğacak klasör çevresindeki projenin dilini konuşur. / A project born inside another one speaks its language.
  assert.match(sarmal(["new", join(english, "inner", "born"), "--kind", "project"]).out.split("\n")[0]!, /^🎁 (?:BIRTH|NEW)/u);
});

// ── ④ çeviri / translate ────────────────────────────────────────────────────

test("translate: deneme koşusu yazmaz, gerçek koşu yazar ve --plain bayt bayt geri gelir", { timeout: 300_000 }, () => {
  const folder = project("round", "tr"), plan = join(folder, "is/plan.sar"), before = readFileSync(plan, "utf8");
  const dry = sarmal(["translate", folder, "--lang", "en", "--dry-run"], { lang: "en" });
  assert.equal(dry.code, 0);
  assert.match(dry.out, /^\+ is\/plan\.sar \(\d+ words\)$/mu);
  assert.match(dry.out, /2 files would be translated .*Nothing was written/u);
  assert.equal(readFileSync(plan, "utf8"), before);

  assert.match(sarmal(["cevir-proje", folder, "--lang", "en", "--plain"], { lang: "tr" }).out, /✅ 2 dosyadaki \d+ Sarmal sözcüğü çevrildi\.\n[^]*ℹ Çevrilmeyenler: cümleler, yorumlar, başlıklar ve kodlar; klasör ve dosya adları; AGENTS\.md, CLAUDE\.md ve kancalar\. Proje Türkçe bilmeyen birine/u);
  assert.match(readFileSync(plan, "utf8"), /Step\( id: STP-1, name: "Table", {2}status: done/u);
  assert.match(sarmal(["translate", folder, "--lang", "en"], { lang: "en" }).out, /Nothing to translate\. The Sarmal words are already English\.\nℹ Not translated: sentences, comments, headings, ids, folder and file names, AGENTS\.md, CLAUDE\.md and the hooks\. .* reads no Turkish\./u);
  assert.equal(sarmal(["translate", folder, "--lang", "tr", "--plain"], { lang: "en" }).code, 0);
  assert.equal(readFileSync(plan, "utf8"), before);
});

test("translate: çevrilen projenin denetimi ve grafı aynıdır", { timeout: 300_000 }, () => {
  const folder = project("same", "tr"), read = (): string[] => [sarmal(["graf", folder, "--canonical"]).out, sarmal(["denetle", folder], { lang: "en" }).out.split("BREAKDOWN")[1]!];
  const before = read();
  sarmal(["translate", folder, "--lang", "en"]);
  assert.deepEqual(read(), before);
});

test("translate: çevrilmeyen dosyaları ve geri dönmeyecek satırları adıyla bildirir", { timeout: 300_000 }, () => {
  const folder = project("doubt", "tr"), put = (name: string, text: string | Buffer): void => writeFileSync(join(folder, name), text);
  put("broken.sar", 'Adım( kod: A, ne: "x"\n');
  put("@ARSIV@_old.sar", "Adım( kod: A )\n");
  put("latin.sar", Buffer.from('Adım( kod: A, ne: "\xe7" )\n', "latin1"));
  put("odd.sar", 'Kitaplık(\n  kod: X,\n  ad:  "a",\n  rejim: katı,\n  ne: "x" )\n');
  const { out, code } = sarmal(["translate", folder, "--lang", "en"], { lang: "en" });
  assert.equal(code, 4, out);
  assert.match(out, /1 file could not be read and was left as it is:\n✖ broken\.sar:\d+:\d+ \[syntax/u);
  assert.match(out, /✖ latin\.sar — the file is not UTF-8/u);
  assert.match(out, /1 sealed file/u);
  assert.match(out, /would not come back byte for byte[\s\S]*\n {3}odd\.sar · lines? \d/u);
  assert.equal(sarmal(["translate", folder]).code, 1);
  assert.equal(sarmal(["translate", join(home, "nowhere"), "--lang", "en"]).code, 1);
});

// ── ⑤ küçük yüzler / small surfaces ─────────────────────────────────────────

test("agac --kok bulunamayan kodu yığın izi olmadan bildirir", { timeout: 60_000 }, () => {
  const { out, code } = sarmal(["agac", join(turkish, "is/plan.sar"), "--kok", "YOK"], { lang: "tr" });
  assert.equal(out, "✖ 'YOK' kodlu düğüm bu kaynakta yok — alt ağacın kökü çözülemediği için ağaç üretilemedi.\n");
  assert.equal(code, 1);
});

test("araç izni iki dilde okunur", () => {
  assert.deepEqual(beyanÇöz(["MCP-X:read", "MCP-X:yaz", "MCP-X:remove"]), [{ araç: "MCP-X", mod: "oku" }, { araç: "MCP-X", mod: "yaz" }]);
});
