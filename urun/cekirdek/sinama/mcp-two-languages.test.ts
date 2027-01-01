// ═══════════════════════════════════════════════════════════════════════════
// mcp-two-languages.test.ts — MCP cevapları iki dilde / MCP answers in both languages (IKD-DIL-A05)
//
//   ① Türkçe ve İngilizce değerle yapılan çağrı aynı sonucu verir.
//   ② Dil her çağrıda okunur; sunucu yeniden başlamaz.
//   ③ İngilizce okuyan, İngilizce projede tek bir Türkçe sözcük görmez; kullanıcının kendi yazdıkları bunun dışındadır.
//   ④ İngilizce okuyan, Türkçe projede adları dosyada durduğu gibi görür.
//   ⑤ Araç adları, girdi adları ve grafın JSON'u değişmez; ağacın `written` alanı hiçbir yüze sızmaz.
//   ① A Turkish and an English argument give the same result. ② The language is read per call. ③ An English reader sees no
//   Turkish word in an English project, except what the user wrote. ④ In a Turkish project names read as in the files.
//   ⑤ Tool names, argument names and the graph JSON do not change; `written` never leaks.
//
//   Metni motorun başka dosyalarında yaşayan çağrılar (`FROM_OTHER_FILES`) ayrı bir sınamada aynı ölçerle ölçülür.
//   Calls whose text lives in other files of the engine are measured in a test of their own, with the same meter.
// ═══════════════════════════════════════════════════════════════════════════
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MCP_ARAC_ADI, MCP_ARAC_METINLERI } from "../src/mcp-metinleri.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { prizmaMd } from "../src/prizma-md.ts";
import { canonicalConceptPath, conceptPath } from "../src/concept-names.ts";
import { jsonYüz, yansıt } from "../src/prizma.ts";
import { conceptFamily, kavramVerisiYukle } from "../src/sef.ts";
import { voice } from "../src/voice.ts";
import { translateText } from "../src/translate-text.ts";
import type { Lang } from "../src/vocabulary.ts";

const MCP = fileURLToPath(new URL("../src/mcp.ts", import.meta.url));
interface Answer { content?: Array<{ text: string }>; isError?: boolean; structuredContent?: unknown; tools?: Array<{ name: string; title: string; description: string; inputSchema: { properties: Record<string, { description: string; enum?: string[] }> } }>; instructions?: string }

/** Açık kalan bir sunucu; çağrılar arasında dil değişebilir. / A server that stays open, so the language can change between calls. */
class Server {
  private readonly child: ChildProcess;
  private readonly waiting = new Map<number, (a: Answer) => void>();
  private next = 0;
  constructor(cwd: string, environment: Record<string, string>) {
    this.child = spawn(process.execPath, [MCP], { cwd, env: { PATH: process.env["PATH"] ?? "", ...environment }, stdio: ["pipe", "pipe", "ignore"] });
    createInterface({ input: this.child.stdout! }).on("line", (line) => {
      const answer = JSON.parse(line) as { id: number; result?: Answer; error?: { message: string } };
      this.waiting.get(answer.id)?.(answer.result ?? { content: [{ text: answer.error!.message }], isError: true });
    });
  }
  send(method: string, params: unknown): Promise<Answer> {
    const id = ++this.next;
    return new Promise((done) => { this.waiting.set(id, done); this.child.stdin!.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  }
  call(name: string, args: Record<string, unknown> = {}): Promise<Answer> { return this.send("tools/call", { name, arguments: args }); }
  async text(name: string, args: Record<string, unknown> = {}): Promise<string> { return ((await this.call(name, args)).content ?? []).map((c) => c.text).join("\n"); }
  raw(line: string): void { this.child.stdin!.write(line + "\n"); }
  stop(): void { this.child.kill(); }
}

// Kullanıcının cümleleri İngilizcedir; böylece kalan her Türkçe sözcük sunucunun sözüdür.
// The user's sentences are English, so every Turkish word that is left was said by the server.
const FILES: Readonly<Record<string, string>> = {
  "shop_anadizin.sar": `-->|
## Purpose
A small shop.
## Scope
One screen.
## Outcome
Orders arrive.
|<--
Proje( kod: PRJ-SHOP, ad: "shop", rejim: katı, ne: "A small shop" ) {
  Teknoloji( kod: TEK-TS, ne: "TypeScript" )
  Takım( kod: TKM-WEB, ad: "Web team", ne: "Builds the screens", bağımlı: [ TEK-TS ] )
  Etmen( kod: ETM-WEB, ad: "Builder", tür: uzman, uzmanlık: kodlama, yetki: L3, bellek: izole, ne: "Writes the screens", uygular: YAS-1 )
  Kitaplık( kod: KTP-WORK, yol: "work/", ne: "The work" ) { Raf( kod: RAF-PLAN, yol: "plan/", ne: "The plan" ) }
}
`,
  "work/plan/1_first.sar": `Faz( kod: FAZ-MVP, ad: "First", ne: "First release" ) {
  Blok( kod: BLK-CORE, ad: "Core", ne: "The core" ) {
    Katman( kod: KAT-WEB, ad: "Web", ne: "The web layer", takım: [ TKM-WEB ] ) {
      AltKatman( kod: ALT-CODE, ad: "Coding", departman: kodlama, ne: "The coding work" ) {
        Adım( kod: ADM-SHOP-A01, durum: beklemede, öncelik: p1, ne: "Build the order form",
              görev: [ "Write the form", "Send the order" ], kabul: [ "An order arrives" ], sınır: "No payment", dokunulmaz: [ KRR-ONE ],
              referans: [ KRR-ONE, MOK-FORM ], üretir: [ Meyve( kod: MYV-FORM, tür: Kod, dosya: "src/form.ts", ne: "The form" ), Karar( kod: KRR-NEW, ne: "The new choice" ) ] )
        Adım( kod: ADM-SHOP-A02, durum: beklemede, bağımlı: [ ADM-SHOP-A01 ], ne: "Test the order form",
              görev: "Test it", kabul: [ "The test is green" ], takdir: "Good shape" )
      }
    }
  }
}
Karar( kod: KRR-ONE, durum: kilitli, karar: "One form only", gerekçe: "Two forms confuse people", ne: "One form" )
Mockup( kod: MOK-FORM, ne: "The drawing" )
Hatırlatıcı( kod: HTR-TAX, durum: açık, çapa: adım, hatırlat: [ ADM-SHOP-A01 ], ne: "Remember the tax line" )
`,
};

let root: string;
const project = (lang: Lang): string => join(root, lang, "shop");

function write(folder: string, lang: Lang): void {
  for (const [path, source] of Object.entries(FILES)) {
    const file = join(folder, lang === "en" ? path.replace("_anadizin", "_main") : path);
    mkdirSync(dirname(file), { recursive: true });
    const translated = translateText(source, lang);
    assert.equal(translated.error, undefined, `${path} ${String(translated.error?.message)}`);
    writeFileSync(file, translated.text);
  }
}

before(() => {
  root = mkdtempSync(join(tmpdir(), "sarmal-mcp-two-"));
  for (const lang of ["tr", "en"] as const) write(project(lang), lang);
});
after(() => { rmSync(root, { recursive: true, force: true }); });

async function withServer<T>(lang: Lang, environment: Record<string, string>, work: (s: Server) => Promise<T>): Promise<T> {
  const server = new Server(project(lang), environment);
  try { return await work(server); } finally { server.stop(); }
}

/** Metne bilerek giren adlar: protokol kimlikleri, kodlar ve yollar. / Names that belong in the text: protocol names, ids and paths. */
const ALLOWED = [...Object.values(MCP_ARAC_ADI), ...Object.values(MCP_ARAC_METINLERI).flatMap((t) => Object.keys(t.inputSchema.properties)), "yasa/kanon", "oz/kayit/asistan_kontrolcu.sar"];

test("① a value in either language gives the same result", async () => {
  await withServer("tr", { SARMAL_DIL: "tr" }, async (s) => {
    const pairs: Array<[string, Record<string, unknown>, Record<string, unknown>]> = [
      ["siniflama", { tip: "Adım" }, { tip: "Step" }],
      ["siniflama", { tip: "ÇalışmaAlanı" }, { tip: "Workspace" }],
      ["kavram", { baglam: "Adım.görev" }, { baglam: "Step.task" }],
      ["basla", { tur: "çalışmaalanı" }, { tur: "workspace" }],
      ["basla", { tur: "arkayüz" }, { tur: "backend" }],
      ["basla", { tur: "ekran" }, { tur: "screen" }],
    ];
    for (const [tool, tr, en] of pairs) {
      const expected = await s.call(tool, tr);
      assert.equal(expected.isError, false, `${tool} ${JSON.stringify(tr)}`);
      assert.deepEqual(await s.call(tool, en), expected, `${tool} ${JSON.stringify(en)}`);
    }
    // Durum yazımı: iki kopyada iki yazım aynı dosyayı verir. / A status in both spellings gives the same file.
    const files: string[] = [];
    for (const [name, status] of [["a", "tamamlandı"], ["b", "done"]] as const) {
      const copy = join(root, `status-${name}`);
      cpSync(project("tr"), copy, { recursive: true });
      const answer = await s.call("durum-guncelle", { dizin: copy, kod: "ADM-SHOP-A01", durum: status, gerekce: "Only the form changed" });
      assert.equal(answer.isError, false, String(answer.content?.[0]?.text));
      files.push(readFileSync(join(copy, "work/plan/1_first.sar"), "utf8"));
    }
    assert.equal(files[0], files[1]);
    assert.match(files[0]!, /durum: tamamlandı/u);
    assert.match(files[0]!, /gerekçe: "Only the form changed"/u);
    // Doğuş: iki yazım aynı dosyaları doğurur. / Birth: both spellings give the same files.
    const born: string[][] = [];
    for (const kind of ["calisma-alani", "workspace"]) {
      const target = join(root, `born-${kind}`, "yard");
      const answer = await s.call("dogus", { hedef: target, tur: kind, ad: "yard", proje: "one" });
      assert.equal(answer.isError, false, String(answer.content?.[0]?.text));
      born.push((readdirSync(target, { recursive: true }) as string[]).sort());
    }
    assert.deepEqual(born[0], born[1]);
  });
});

test("① the values offered to a client are the reader's", async () => {
  await withServer("tr", { SARMAL_DIL: "en" }, async (s) => {
    const tools = (await s.send("tools/list", {})).tools!;
    const values = (tool: string, input: string): string[] | undefined => tools.find((t) => t.name === tool)!.inputSchema.properties[input]!.enum;
    assert.deepEqual(values("durum-guncelle", "durum"), ["pending", "in-progress", "done", "unverified", "blocked"]);
    assert.deepEqual(values("dogus", "tur"), ["project", "workspace", "company"]);   // IKD-DIL-A09
    assert.ok(values("basla", "tur")!.includes("step"));
    assert.ok(tools.every((t) => t.inputSchema.properties["lang"]), "her araç dil girdisi taşır / every tool takes a language");
  });
});

test("② the language is read per call: a new setting needs no restart", async () => {
  const home = join(root, "home");
  mkdirSync(join(home, ".config", "sarmal"), { recursive: true });
  const setting = join(home, ".config", "sarmal", "language.json");
  await withServer("tr", { HOME: home }, async (s) => {
    assert.match(await s.text("karne"), /ETMEN KARNESİ/u);          // proje Türkçe / the project is Turkish
    writeFileSync(setting, '{ "language": "en" }');
    assert.match(await s.text("karne"), /SCORECARD/u);
    assert.match((await s.send("tools/list", {})).tools![0]!.title, /briefing/u);
    assert.match(await s.text("karne", { lang: "tr" }), /ETMEN KARNESİ/u);  // çağrının dili önce gelir / the input of the call wins
    writeFileSync(setting, '{ "language": "tr" }');
    assert.match(await s.text("karne"), /ETMEN KARNESİ/u);
  });
  await withServer("en", {}, async (s) => assert.match(await s.text("karne"), /SCORECARD/u, "ayar yoksa projenin dili / without a setting the project decides"));
});

/** Bütün araçlar en az bir kez, başarı ve hata yüzleriyle. / Every tool at least once, with its good and its error answers. */
const CALLS: ReadonlyArray<[string, Record<string, unknown>]> = [
  ["sef", { adim: "ADM-SHOP-A01" }], ["sef", { adim: "ADM-SHOP-A02" }], ["sef", { adim: "" }], ["sef", { adim: "NONE-1" }],
  ["karne", {}], ["graf", {}], ["graf", { kok: "NONE-1" }], ["etki", { kod: "ADM-SHOP-A01" }], ["etki", { kod: "" }], ["bul", { metin: "order" }], ["bul", { metin: "zzzz" }], ["bul", {}],
  ["iskelet", {}], ["iskelet", { dizin: "nowhere" }], ["kurallar", {}], ["kurallar", { kategori: "zzz" }],
  ["siniflama", {}], ["siniflama", { tip: "Step" }], ["siniflama", { tip: "Decision" }], ["siniflama", { tip: "Profile" }], ["siniflama", { tip: "Zzz" }],
  ["kavram", {}], ["kavram", { baglam: "Zzz" }], ["ogret", { konu: "zzz" }], ["dogus", {}], ["basla", { tur: "zzz" }], ["denetle", {}], ["denetle", { yol: "." }], ["denetle", { yol: "nowhere.sar" }],
  ["durum-guncelle", { kod: "ADM-SHOP-A01", durum: "zzz" }], ["durum-guncelle", { kod: "NONE-1", durum: "done" }], ["durum-guncelle", {}],
  ["durum-guncelle", { kod: "ADM-SHOP-A01", durum: "done" }], ["durum-guncelle", { kod: "ADM-SHOP-A01", durum: "done", gerekce: " " }], ["durum-guncelle", { kod: "ADM-SHOP-A01", durum: "pending", gerekce: "why" }],
  ["prizma", { kaynak: "Step( id: A-1, status: done, what: \"Do it\" )", yuz: "md" }], ["prizma", { kaynak: "", yuz: "zzz" }], ["bicimle", {}], ["bicimle", { kaynak: "Step( id: A-1 )" }],
];
/** Metni bu dosyalarda yaşamayan çağrılar. / Calls whose text lives in other files of the engine. */
const FROM_OTHER_FILES: ReadonlyArray<[string, Record<string, unknown>]> = [
  ["denetle", { kaynak: "Step( id: A-1, status: wrong, what: \"Do it\" )" }], ["denetle", { kaynak: "Step( id: A-1, status: done, what: \"Do it\" )", agac: true }], ["denetle", { kaynak: "Step( id: " }],
  ["denetle-proje", {}], ["gezin", { kod: "ADM-SHOP-A01" }], ["gezin", { kod: "NONE-1" }], ["gezin", {}],
  ["dogus", { hedef: "new" }], ["ogret", {}], ["basla", {}], ["basla", { tur: "step" }], ["basla", { tur: "screen" }],
];
const label = ([tool, args]: [string, Record<string, unknown>]): string => `${tool} ${JSON.stringify(args)}`;

async function turkishLeft(calls: typeof CALLS): Promise<string[]> {
  return withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    const found: string[] = [];
    for (const [tool, args] of calls) {
      const text = await s.text(tool, args);
      assert.doesNotMatch(text, /[⟦⟧]/u, `${label([tool, args])}: çözülmemiş jeton / unsolved token`);
      // Geçici klasörün yolu ile tasarım sözlüğünün kavram yolları (`mantik.koşul`) kimliktir. / Paths and concept ids are identities.
      const words = foreignWords(text.replaceAll(/\S*sarmal-mcp-two-\S*/gu, " ").replace(/(?<![\p{L}\d])\p{Ll}+(?:\.[\p{L}-]+)+(?= (?:→|\())/gu, " "), "en", ALLOWED);
      if (words.length) found.push(`${label([tool, args])}: ${[...new Set(words)].join(" ")}`);
    }
    return found;
  });
}

test("③ an English reader sees no Turkish word in an English project", async () => {
  // `kurallar` bölüm kodlarını (dil, yasa …) ad olarak verir. / `kurallar` names the sections of the canon by their ids.
  const sections = /^kurallar /u;
  assert.deepEqual((await turkishLeft(CALLS)).filter((line) => !sections.test(line)), []);
});

test("③ the same for the texts that live in other files", async () => {
  assert.deepEqual(await turkishLeft(FROM_OTHER_FILES), []);
});

/** Her kavram ailesinin İngilizcesi vardır. / Every concept family has an English face. */
test("③ every concept family speaks English", () => {
  const map = kavramVerisiYukle()!.harita;
  for (const [name, family] of Object.entries(map.aileler ?? {})) {
    const { ad, soru } = conceptFamily(name, family, voice("en"));
    assert.deepEqual(foreignWords(`${ad} ${soru}`, "en"), [], name);
  }
});

test("③ instructions and tool list are English through and through", async () => {
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    assert.deepEqual(foreignWords((await s.send("initialize", {})).instructions!, "en", ALLOWED), []);
    for (const t of (await s.send("tools/list", {})).tools!) {
      const text = [t.title, t.description, ...Object.entries(t.inputSchema.properties).flatMap(([name, p]) => [p.description, ...(name === "kategori" ? [] : p.enum ?? [])])].join("\n");
      // Yapısal çıktının Türkçe anahtarları karşılığıyla anlatılır. / The Turkish keys of the structured output are explained one by one.
      const left = foreignWords(text.replace(/Sections: [^.]*\./u, "").replace(/(?:JSON|names) are (?:always )?Turkish[^.]*\./u, ""), "en", ALLOWED);
      assert.deepEqual(left, [], t.name);
      assert.doesNotMatch(text, /[⟦⟧]/u, t.name);
    }
  });
});

test("④ in a Turkish project the English sentence names the fields as they stand in the file", async () => {
  await withServer("tr", { SARMAL_DIL: "en" }, async (s) => {
    const briefing = await s.text("sef", { adim: "ADM-SHOP-A01" });
    assert.match(briefing, /# 🍂 Adım: ADM-SHOP-A01/u);
    assert.match(briefing, /Acceptance Criteria \(`kabul`\)/u);
    assert.doesNotMatch(briefing, /`acceptance`|# 🍂 Step/u);
    const wrong = await s.text("denetle", { kaynak: "Adım( kod: A-1, durum: yanlis, ne: \"Do it\" )" });
    assert.match(wrong, /\[invalid-status\]/u, "tanı kimliği okuyanın dilinde / the id is the reader's");
    assert.match(wrong, /unknown durum/u, "alan adı dosyadaki gibi / the field as in the file");
    assert.match(await s.text("graf"), /ADM-|Faz 1/u);
    assert.match(await s.text("siniflama", { tip: "Adım" }), /"görev": "metin\|liste"/u);
  });
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    const briefing = await s.text("sef", { adim: "ADM-SHOP-A01" });
    assert.match(briefing, /# 🍂 Step: ADM-SHOP-A01/u);
    assert.match(briefing, /Acceptance Criteria \(`acceptance`\)/u);
  });
});

test("⑤ the graph JSON is the same for a project and its English twin", async () => {
  const graph = (lang: Lang): Promise<string> => withServer(lang, { SARMAL_DIL: lang }, (s) => s.text("graf", { kok: "PRJ-SHOP" }));
  const [tr, en] = [await graph("tr"), await graph("en")];
  // Aynı graf, her biri kendi sözcükleriyle. / The same graph, each with its own words.
  const shape = (text: string): unknown => JSON.parse(text, (_key, value: unknown) => (value !== null && typeof value === "object" && !Array.isArray(value) ? Object.values(value) : typeof value === "string" ? typeof value : value));
  assert.deepEqual(shape(en), shape(tr));
  assert.match(tr, /"tip": "Adım"/u);
  assert.match(en, /"type": "Step"/u);
  assert.deepEqual(foreignWords(en, "en", ["PRJ", "KTP", "RAF", "FAZ", "BLK", "KAT", "ALT", "ADM", "KRL", "KRR", "HTR", "TAKIM", "TEK", "ETM"]), []);
});

test("⑤ prizma: labels follow the reader, names follow the file, `written` stays inside", () => {
  const tr = `Adım( kod: A-1, durum: tamamlandı, öncelik: p1, koşul: adım.durum == tamamlandı ve değil adım.görev ){\n  çağır PRJ-B\n  Kural r( kod: R-1, açıklama: "x" )\n}\n`;
  const en = translateText(tr, "en").text;
  assert.match(prizmaMd(en, "en"), /# Step · A-1[\s\S]*\| Field \| Value \|[\s\S]*\| status \| done \|[\s\S]*\| condition \| step\.status == done and not step\.task \|[\s\S]*\*\*call\*\*[\s\S]*Rule · R-1/u);
  assert.match(prizmaMd(tr, "en"), /# Adım · A-1[\s\S]*\| Field \| Value \|[\s\S]*\| durum \| tamamlandı \|/u);
  assert.match(prizmaMd(en, "tr"), /# Step · A-1[\s\S]*\| Alan \| Değer \|[\s\S]*\| status \| done \|/u);
  assert.equal(prizmaMd("🍃( kod: A-1 )\n"), prizmaMd("Adım( kod: A-1 )\n"), "emoji bir dil değildir / an emoji is not a language");
  // Serbest metin bir değer sözcüğüne benzese de çevrilmez. / Free text that looks like a value stays.
  assert.match(prizmaMd(`Decision( id: D-1, decision: "accept" )`, "en"), /\| decision \| accept \|/u);
  assert.equal(jsonYüz(en, true), jsonYüz(tr), "asıl ağaç iki dilde aynıdır / the canonical tree is the same");
  assert.doesNotMatch(jsonYüz(en), /written/u);
  for (const face of ["json", "yaml", "xml"] as const) {
    const text = yansıt(en, face);
    assert.deepEqual(foreignWords(text, "en"), [], text);
    assert.match(text, /in-progress|done/u);
    assert.equal(yansıt(en, face, true), yansıt(tr, face));
  }
  assert.match(jsonYüz(en), /"type": "Step"[\s\S]*"condition": "step\.status == done and not step\.task"[\s\S]*"type": "Rule"/u);
  const rules = `Constitution( id: CON-1 ) { ${["a", "b", "c", "d"].map((name, i) => `Rule ${name}( id: RUL-${i}, what: "x" )`).join(" ")} }`;
  assert.match(prizmaMd(rules, "en"), /\| Rule \| a \|/u);
  assert.match(prizmaMd(translateText(rules, "tr").text, "tr"), /\| Kural \| a \|/u);
});

/** Aynı klasörde bir Türkçe ve bir İngilizce proje. / A Turkish and an English project in one folder. */
function mixedWorkspace(name: string): string {
  const folder = join(root, name);
  for (const lang of ["tr", "en"] as const) write(join(folder, lang), lang);
  return folder;
}

test("⑥ no call ends the server: a wrong path, a broken overlay and an odd request are answered", async () => {
  const broken = mixedWorkspace("broken");
  mkdirSync(join(broken, "en", "core", "taxonomy"), { recursive: true });
  const file = join(broken, "en", "work/plan/1_first.sar"), overlay = join(broken, "en", "core", "taxonomy", "overlay.json");
  for (const lang of ["tr", "en"] as const) await withServer(lang, { SARMAL_DIL: lang }, async (s) => {
    const missing = join(root, "typo");
    for (const [tool, args] of [["graf", {}], ["bul", { metin: "x" }], ["etki", { kod: "A" }], ["karne", {}], ["gezin", { kod: "A" }], ["sef", { adim: "A" }], ["durum-guncelle", { kod: "A", durum: "done" }],
      ["iskelet", {}], ["denetle-proje", {}]] as Array<[string, Record<string, unknown>]>) {
      const answer = await s.call(tool, { ...args, dizin: missing });
      const text = answer.content!.map((c) => c.text).join("\n");
      assert.ok(text.includes(missing), `${tool}: ${text}`);
      if (tool === "denetle-proje") continue;   // denetimin kendi cevabı / the answer of the audit itself
      assert.equal(answer.isError, true, tool);
      if (tool !== "iskelet") assert.match(text, lang === "tr" ? /Dizin bulunamadı/u : /Folder not found/u, tool);
    }
    assert.match(await s.text("graf", { dizin: file }), lang === "tr" ? /bir dosyadır/u : /is a file, not a folder/u);
    for (const content of ['{ "semalar": ', "null", '{"schemas":{"Sublayer":{"enum":{"department":"design"}}}}']) {
      writeFileSync(overlay, content);
      const text = await s.text("denetle", { yol: file });
      assert.match(text, lang === "tr" ? /\[örtü-ihlali\]/u : /\[overlay-violation\]/u, content);
      assert.ok(text.includes("core/taxonomy/overlay.json"), content);
      for (const tool of ["karne", "iskelet"]) assert.ok((await s.text(tool, { dizin: join(broken, "en") })).length > 0, tool);
      assert.ok((await s.text("denetle-proje", { dizin: join(broken, "en") })).includes(lang === "tr" ? "örtü-ihlali" : "overlay-violation"), content);
    }
    for (const params of [5, null, { name: "bul", arguments: 7 }, { name: "bul", arguments: null }, { name: {} }]) assert.ok(await s.send("tools/call", params), JSON.stringify(params));
    s.raw("null"); s.raw("[]"); s.raw("7");
    assert.match(await s.text("siniflama", { tip: "Step" }), /🗂️/u, "sunucu yaşıyor / the server is alive");
  });
});

test("⑥ in a folder with both languages each answer uses the words of its file", async () => {
  const folder = mixedWorkspace("both");
  for (const lang of ["tr", "en"] as const) await withServer(lang, { SARMAL_DIL: lang }, async (s) => {
    const hits = (text: string, part: string): string[] => text.split("\n").filter((l) => l.includes(`  ${part}/`));
    const found = await s.text("bul", { dizin: folder, metin: "ORDER FORM" });
    assert.ok(hits(found, "tr").length > 0 && hits(found, "en").length === hits(found, "tr").length, found);
    assert.ok(hits(found, "tr").every((l) => /\[Adım .*\] (?:ad|görev): /u.test(l)), found);
    assert.ok(hits(found, "en").every((l) => /\[Step .*\] (?:name|task): /u.test(l)), found);
    for (const query of ["TYPESCRIPT", "typescript"]) assert.equal(hits(await s.text("bul", { dizin: folder, metin: query }), "tr").length, 1, query);
    assert.match(await s.text("bul", { dizin: join(folder, "en"), metin: "Orders arrive" }), lang === "tr" ? /\] belge: / : /1 node:[\s\S]*\] document: /u);
    for (const [part, line] of [["tr", "durum: geliştirmede"], ["en", "status: in-progress"]] as const) {
      const copy = join(root, `both-${lang}-${part}`);
      cpSync(folder, copy, { recursive: true });
      rmSync(join(copy, part === "tr" ? "en" : "tr", "work"), { recursive: true });
      const answer = await s.text("durum-guncelle", { dizin: copy, kod: "ADM-SHOP-A01", durum: "in-progress" });
      assert.ok(answer.includes(`ADM-SHOP-A01 ${line} `), answer);
      assert.ok(readFileSync(join(copy, part, "work/plan/1_first.sar"), "utf8").includes(line));
    }
  });
});

test("⑥ iskelet speaks the reader's language about missing structure", async () => {
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    const folder = join(root, "bare");
    mkdirSync(folder);
    writeFileSync(join(folder, "shop_main.sar"), translateText(FILES["shop_anadizin.sar"]!, "en").text);
    for (const uret of [false, true]) {
      const text = await s.text("iskelet", { dizin: folder, uret });
      assert.match(text, /\+ folder +work/u);
      assert.deepEqual(foreignWords(text.replaceAll(/\S*sarmal-mcp-two-\S*/gu, " "), "en", ALLOWED), []);
    }
  });
});

test("⑥ a Turkish reader sees the names of an English project in English, also in the description of a type", async () => {
  await withServer("en", { SARMAL_DIL: "tr" }, async (s) => {
    const step = await s.text("siniflama", { tip: "Adım" });
    assert.match(step, /🗂️ Step \(aile: plan\)/u);
    assert.match(step, /\(task · references · acceptance · protected · dependsOn · boundary\).*dependsOn: \[/u);
    assert.doesNotMatch(step.replace(/kuralı?|"[^"]*":/gu, ""), /(?<!\p{L})(?:Adım|görev|bağımlı)(?!\p{L})/u);
    assert.match(await s.text("siniflama", { tip: "Stp" }), /Şunu mu demek istedin: Step\?/u);
  });
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => assert.match(await s.text("siniflama", { tip: "Stp" }), /Did you mean: Step\?/u));
});

test("⑥ a refused status change is explained to the reader, and the structured result has no inner field", async () => {
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    const folder = join(root, "refused"), plan = join(folder, "work/plan/1_first.sar");
    mkdirSync(dirname(plan), { recursive: true });
    writeFileSync(join(folder, "shop_main.sar"), translateText(FILES["shop_anadizin.sar"]!, "en").text);
    writeFileSync(plan, translateText(FILES["work/plan/1_first.sar"]!, "en").text.replace("status: pending", "status: blocked"));
    const refused = await s.call("durum-guncelle", { dizin: folder, kod: "ADM-SHOP-A01", durum: "done" });
    assert.equal(refused.isError, true);
    assert.match(refused.content![0]!.text, /blocked → done is NOT ALLOWED — blocked work cannot be declared finished/u);
  });
  for (const lang of ["tr", "en"] as const) await withServer("en", { SARMAL_DIL: lang }, async (s) => {
    for (const kaynak of ['Step( id: STP-1, what: "x", status: finished )\n', "Step( id: STP-1 what: x )\n"]) {
      const answer = JSON.stringify(await s.call("denetle", { kaynak }));
      assert.doesNotMatch(answer, /fileWords|fileNames|dosyaSonu/u);
    }
    assert.match(JSON.stringify(await s.call("denetle", { kaynak: 'Step( id: STP-1, what: "x", status: finished )\n' })), /finished/u, "the value is shown as it is written");
    assert.match(await s.text("denetle", { kaynak: "Step( id: " }), lang === "tr" ? /dosya sonu/u : /end of file/u);
  });
});

test("⑥ the rule of a type keeps the names of findings in a Turkish project", async () => {
  await withServer("tr", { SARMAL_DIL: "en" }, async (s) => {
    const block = await s.text("siniflama", { tip: "Blok" });
    assert.match(block, /block-outside-phase/u);
    assert.doesNotMatch(block, /block-(?:outside|without)-faz/u);
  });
});

// ── İkinci inceleme / second review ─────────────────────────────────────────
test("⑦ etki and the summary of graf name every node in the language of its own file", async () => {
  const folder = mixedWorkspace("impact");
  // İki proje ayrı kodlar taşır; yoksa aynı kod tek düğüm sayılır. / The two projects need different ids, otherwise one node hides the other.
  for (const file of ["shop_anadizin.sar", "work/plan/1_first.sar"]) { const path = join(folder, "tr", file); writeFileSync(path, readFileSync(path, "utf8").replaceAll(/\b(PRJ-SHOP|KRR-ONE|ADM-SHOP-A0[12])\b/gu, "$1-TR")); }
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    for (const [part, step] of [["tr", "Adım"], ["en", "Step"]] as const) {
      const text = await s.text("etki", { dizin: folder, kod: part === "tr" ? "ADM-SHOP-A01-TR" : "ADM-SHOP-A01" });
      for (const line of text.split("\n").filter((l) => l.includes(`${part}/work/plan`) && l.includes("ADM-"))) assert.ok(line.includes(`(${step} · `), line);
    }
    // IKD-BIN-A11: rafın klasöründe yaşayan karar artık kök değildir, rafın içeriğidir; kök kademesinde kalan karar
    // rafların dışındaki dosyada yaşar. / A decision in the folder of a shelf is its content; one outside stays a root.
    writeFileSync(join(folder, "tr", "kok_karar.sar"), `Karar( kod: KRR-KOK-TR, durum: kilitli, karar: "k", gerekçe: "g", ne: "Kökte yaşayan karar" )\n`);
    writeFileSync(join(folder, "en", "root_decision.sar"), `Decision( id: KRR-ROOT, status: locked, what: "A decision that lives at the root" )\n`);
    const summary = await s.text("graf", { dizin: folder });
    assert.match(summary, /\[Karar\] · kilitli — tr\//u);
    assert.match(summary, /\[Decision\] · locked — en\//u);
    assert.match(summary, /RAF-PLAN \[Raf\] — tr\/work\/plan\/ · 1 file/u);
    assert.match(summary, /RAF-PLAN \[Shelf\] — en\/work\/plan\/ · 1 file/u);
  });
});

test("⑦ basla: the template follows the project of the session, the prose the reader", async () => {
  await withServer("tr", { SARMAL_DIL: "en" }, async (s) => {
    const own = await s.text("basla", { tur: "step" }), other = await s.text("basla", { tur: "step", lang: "en" });
    const template = (text: string): string => /```sar\n([\s\S]*?)```/u.exec(text)![1]!;
    assert.match(template(own), /Adım\(/u);
    assert.doesNotMatch(template(own), /\bStep\(/u);
    assert.match(own, /The files of this project use the Turkish words/u);
    assert.match(template(other), /\bStep\(/u);
    assert.match(other, /📋 TEMPLATE/u);
  });
});

test("⑦ dogus: `lang` is the language of the files, the report speaks to the reader", async () => {
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    const target = join(root, "kafe"), text = await s.text("dogus", { hedef: target, tur: "project", ad: "Kafe", lang: "tr" });
    assert.match(text, /🎁 NEW PROJECT/u);
    assert.doesNotMatch(text, /DOĞUŞ PAKETİ|Kökün kapıları/u);
    assert.ok(existsSync(join(target, "is", "plan")), "Türkçe klasörler / Turkish folders");
  });
});

test("⑦ kavram: every concept has an English path, and both spellings find it", async () => {
  const canon = JSON.parse(readFileSync(new URL("../../../ogreti/bilgi/tasarim_sozlugu/kayit.json", import.meta.url), "utf8")) as Record<string, unknown>;
  const paths: string[] = [], walk = (node: Record<string, unknown>, at: string[]): void => {
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith("_") || value === null || typeof value !== "object") continue;
      const inner = Object.values(value);
      if (inner.some((x) => typeof x === "string") && !inner.some((x) => x !== null && typeof x === "object")) paths.push([...at, key].join("."));
      else walk(value as Record<string, unknown>, [...at, key]);
    }
  };
  walk(canon, []);
  assert.ok(paths.length > 250);
  for (const path of paths) {
    const english = conceptPath(path, "en");
    assert.match(english, /^[a-z]+(?:\.[a-z-]+)+$/u, path);
    assert.equal(canonicalConceptPath(english), path);
    assert.equal(canonicalConceptPath(path), path);
  }
  assert.equal(new Set(paths.map((path) => conceptPath(path, "en"))).size, paths.length);
  await withServer("en", { SARMAL_DIL: "en" }, async (s) => {
    for (const [word, path, counterpart] of [["menu", "frontend.component.menu", "MenuAnchor"], ["filter", "logic.filter", ".where()"], ["sort", "logic.sort", ".sort("], ["table", "frontend.layout.table", "Table"],
      ["tabs", "frontend.component.tab-bar", "TabBar"], ["checkbox", "frontend.input.checkbox", "Checkbox"], ["button", "frontend.button.button", "ElevatedButton"], ["container", "frontend.layout.container", "<div>"],
      ["hover", "frontend.interaction.hover", "MouseRegion"], ["süz", "logic.filter", ".where()"], ["frontend.component.menu", "frontend.component.menu", "MenuAnchor"]] as const) {
      const text = await s.text("kavram", { kelime: word });
      assert.ok(text.includes(`${path} → `) && text.includes(counterpart), `${word}: ${text}`);
      if (word !== "süz") assert.doesNotMatch(text, /[çğıöşü]/u, word);
    }
    assert.match(await s.text("kavram", { kelime: "zzz" }), /^No entry for "zzz"\. Try a more general word/u);
    assert.doesNotMatch(await s.text("kavram", { baglam: "Step.task" }), /mantik|koşul/u);
    for (const kategori of ["__proto__", "constructor", "toString"]) assert.match(await s.text("kurallar", { kategori }), /Unknown kategori.*Valid: /u);
  });
});
