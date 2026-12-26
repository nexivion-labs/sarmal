// ═══════════════════════════════════════════════════════════════════════════
// birth-english.test.ts — 🎁 İngilizce doğan proje ve çalışma alanı / projects and workspaces born in English
//   (IKD-DIL-A06)
//
//   Doğan ağaçta tek bir Türkçe sözcük yoktur; her İngilizce şablon Türkçe ikiziyle aynı ağaçtır; kancalar Türkçe
//   ikizleriyle aynı kararı verir; dil önce açık seçimden, sonra okuyandan gelir ve var olan bir projenin dilini değiştirmez.
//   The new tree has no Turkish word; every English template is the same tree as its Turkish twin; the hooks decide like
//   their twins; the language is the explicit choice, then the reader, and it never changes a project that already exists.
// ═══════════════════════════════════════════════════════════════════════════
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FOUNDATION_STEP } from "../src/denetci.ts";
import { dilBaglami } from "../src/dil-baglami.ts";
import {
  birthLanguage, dogusDosyaAdi, dogusKodu, dogusManifesti, dogusRaporu, dogusSorusu, dogusTuruCoz, dogusYaz,
  SARMAL_KOK_DEGISKENI, SARMAL_KURULUM_KOKU, type DogusTuru,
} from "../src/dogus.ts";
import { foreignWords } from "../src/mixed-language.ts";
import { translateText } from "../src/translate-text.ts";
import { assertTwins, DATE, findings, PRODUCT_NAMES, TEMPLATES } from "./birth-fixture.ts";

const ENGINE = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url));
const SERVER = fileURLToPath(new URL("../src/mcp.ts", import.meta.url));
const KINDS: readonly DogusTuru[] = ["proje", "calisma-alani"];

const base = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-birth-")));
after(() => rmSync(base, { recursive: true, force: true }));
let count = 0;
const newFolder = (): string => { const d = join(base, `t${++count}`); mkdirSync(d); return d; };
const isInstruction = (path: string): boolean => /(?:^|\/)(?:AGENTS|CLAUDE)\.md$/u.test(path);

test("an English project and an English workspace have English folders, files and texts, and no Turkish word", () => {
  assert.deepEqual(dogusManifesti("INVOICE App", DATE, "proje", undefined, "en").map((f) => f.yol), [
    "invoice_app_main.sar", "work/status/handover.sar", "learning/notes/lessons.sar", "learning/notes/feedback.sar",
    "work/plan/phase/1_foundation.sar", "AGENTS.md", "CLAUDE.md", ".gitignore", ".mcp.json", ".claude/settings.json",
    ".claude/hooks/birth-lock.mjs", ".claude/hooks/audit-gate.mjs", "core/taxonomy/pointer.json",
  ]);
  for (const kind of KINDS) {
    for (const file of dogusManifesti("INVOICE App", DATE, kind, undefined, "en")) {
      assert.deepEqual(foreignWords(file.yol.replace(/[/_.-]/gu, " "), "en"), [], `folder or file name: ${file.yol}`);
      assert.ok(!file.icerik.includes("{{"), `${file.yol} still has a placeholder`);
      // Yönerge metni kendi üreticisinin sınamasında ölçülür. / The instructions are measured in the test of their own producer.
      if (isInstruction(file.yol)) assert.equal(file.icerik, dilBaglami(DATE, "en"), file.yol);
      else assert.deepEqual(foreignWords(file.icerik, "en", PRODUCT_NAMES), [], file.yol);
      if (file.yol.endsWith(".json")) JSON.parse(file.icerik);
    }
  }
});

test("the silence about the missing technology ends when the plan grows beyond the foundation phase", () => {
  const root = newFolder();
  dogusYaz(root, "app", DATE, "proje", undefined, "en");
  const foundation = readFileSync(join(root, "work/plan/phase/1_foundation.sar"), "utf8");
  assert.ok(foundation.includes(`id: ${FOUNDATION_STEP},`), "the template no longer has the step that the audit knows");
  writeFileSync(join(root, "work/plan/phase/2_release.sar"), foundation.replaceAll("FOUNDATION", "RELEASE"));
  assert.ok(findings(root).includes("uyarı doğuş-sırası"));
});

const BIRTH_TWINS: Readonly<Record<string, string>> = {
  main: "anadizin", workspace_main: "calisma_alani_anadizin", "1_foundation": "1_dogus", handover: "durum_devir", lessons: "dersler", feedback: "geribildirim",
};

test("every English birth template is the same tree as its Turkish twin, and none is missing", () => assertTwins("dogus/", BIRTH_TWINS, ".sar"));

// ── adlar ve dil / names and language ───────────────────────────────────────
test("names of an English project follow the English rule; the Turkish rule is unchanged", () => {
  assert.equal(dogusDosyaAdi("INVOICE App", "en"), "invoice_app");
  assert.equal(dogusDosyaAdi("Café İstanbul Işık", "en"), "cafe_istanbul_isik");
  assert.equal(dogusDosyaAdi("  ", "en"), "project");
  assert.equal(dogusKodu("INVOICE App", "en"), "INVOICE-APP");
  assert.equal(dogusKodu("日本", "en"), "PROJECT");
  assert.equal(dogusDosyaAdi("Bahçe IŞIK"), "bahçe_ışık");
  for (const answer of ["project", "Project", "one project", "single", "1"]) assert.equal(dogusTuruCoz(answer), "proje", answer);
  for (const answer of ["workspace", "WORKSPACE", "work-space", "2"]) assert.equal(dogusTuruCoz(answer), "calisma-alani", answer);
  assert.equal(dogusTuruCoz("garden"), undefined);
});

test("the language is the argument, then the reader, then the workspace around it", () => {
  const root = newFolder(), inside = join(root, "second");
  assert.equal(birthLanguage(root, "en", { SARMAL_DIL: "tr" }), "en");
  assert.equal(birthLanguage(root, undefined, { SARMAL_DIL: "en" }), "en");
  assert.equal(birthLanguage(root, undefined, {}), "tr");
  dogusYaz(root, "garden", DATE, "calisma-alani", undefined, "en");
  assert.equal(birthLanguage(inside, undefined, {}), "en");
  assert.equal(birthLanguage(inside, "tr", {}), "tr");
});

test("a second birth in another language never puts a second tree into a project", () => {
  for (const [first, second] of [["tr", "en"], ["en", "tr"]] as const) {
    const root = newFolder();
    const born = dogusYaz(root, "app", DATE, "proje", undefined, first);
    const again = dogusYaz(root, "app", DATE, "proje", undefined, second);
    assert.deepEqual([again.yazilan, again.genisletilen, again.language, again.languageKept], [[], [], first, true]);
    assert.equal(again.atlanan.length, born.yazilan.length);
    assert.match(dogusRaporu(again, root, "en"), /its language and its folders were kept/u);
  }
  // Çalışma kopyası Türkçeye çevrilmiş bir İngilizce proje / an English project whose working copy was converted to Turkish
  const root = newFolder(), main = join(root, "app_main.sar");
  dogusYaz(root, "app", DATE, "proje", undefined, "en");
  writeFileSync(main, translateText(readFileSync(main, "utf8"), "tr").text);
  assert.deepEqual(dogusYaz(root, "app", DATE, "proje", undefined, "tr").yazilan, []);
});

test("an existing ignore file is extended with English headings, once", () => {
  const root = newFolder(), path = join(root, ".gitignore");
  writeFileSync(path, "secret.txt\n");
  assert.deepEqual(dogusYaz(root, "app", DATE, "proje", undefined, "en").genisletilen, [".gitignore"]);
  const text = readFileSync(path, "utf8");
  assert.ok(text.startsWith("secret.txt\n") && text.includes("\n.sarmal/\n") && text.trimEnd().endsWith("!AGENTS.md"));
  assert.deepEqual(foreignWords(text, "en"), []);
  assert.deepEqual(dogusYaz(root, "app", DATE, "proje", undefined, "en").genisletilen, []);
});

test("the question and the report speak English; about a Turkish project they name what is in its files", () => {
  assert.deepEqual(foreignWords(dogusSorusu("en"), "en", PRODUCT_NAMES), []);
  for (const kind of KINDS) {
    const root = newFolder();
    const report = dogusRaporu(dogusYaz(root, "app", DATE, kind, undefined, "en"), root, "en");
    assert.deepEqual(foreignWords(report.replaceAll(SARMAL_KURULUM_KOKU, "").replaceAll(root, ""), "en", PRODUCT_NAMES), []);
    assert.ok(report.includes("work/plan/phase/1_foundation.sar"));
  }
  const turkish = newFolder();
  const report = dogusRaporu(dogusYaz(turkish, "app", DATE), turkish, "en");
  assert.ok(report.includes("`teknolojiBağımsız`") && report.includes("is/plan/faz/1_dogus.sar"));
});

test("command line and MCP: the language option gives an English project, and the reader decides without it", () => {
  const byOption = newFolder(), byReader = newFolder(), byTool = newFolder();
  const run = (lang: string, ...args: string[]): string => {
    const s = spawnSync(process.execPath, [ENGINE, "dogus", ...args], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: lang } });
    assert.equal(s.status, 0, s.stderr);
    return s.stdout;
  };
  run("tr", byOption, "--tur", "project", "--ad", "app", "--lang", "en");
  assert.ok(existsSync(join(byOption, "app_main.sar")));
  assert.match(run("en", byReader, "--tur", "workspace", "--ad", "garden"), /^🎁 NEW WORKSPACE/u);
  assert.ok(existsSync(join(byReader, "first_project", "first_project_main.sar")));
  const call = (id: number, args: object): string => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "dogus", arguments: args } });
  const s = spawnSync(process.execPath, [SERVER], {
    input: [JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }), call(2, { hedef: byTool, tur: "project", ad: "app", lang: "en" })].join("\n") + "\n",
    encoding: "utf8", env: { ...process.env, SARMAL_DIL: "tr" },
  });
  assert.ok(existsSync(join(byTool, "app_main.sar")), s.stdout + s.stderr);
});

// ── kancalar / hooks ────────────────────────────────────────────────────────
interface Lock { writeTargets(command: string): string[]; decide(input: unknown, cwd: string, platform?: string, disk?: object): string | undefined }
interface TurkishLock { hedefleriCikar(command: string): string[] }

test("the English birth lock finds the same write targets as the Turkish one, for the file name of its own language", async () => {
  const load = async (file: string): Promise<unknown> => import(pathToFileURL(join(TEMPLATES, "dogus", file)).href);
  const english = await load("en/birth_lock.mjs") as Lock, turkish = await load("dogus_kilidi.mjs") as TurkishLock;
  const PIECES = ["echo x", ">", ">>", ">|", "&>", "2>", "->", "|", ";", "&&", "\n", "tee", "tee -a", "touch", "cp a", "mv a", "install -m 644 a", "sudo", "env A=1", "eval",
    "sh -c", "bash -lc", "'", "\"", "`", "$(", ")", "<(", "\\", "#", "<<END", "<<-END", "END", "$HOME/", "*", "a b", "ROOT", "x/ROOT", "'ROOT'", "\"a ROOT\"", "{", "}", "if", "then", "${A}"];
  let seed = 20261226;
  const next = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let hits = 0;
  for (let i = 0; i < 3000; i++) {
    const command = Array.from({ length: 1 + next(9) }, () => PIECES[next(PIECES.length)]).join(next(5) === 0 ? "" : " ");
    const targets = english.writeTargets(command.replaceAll("ROOT", "new_main.sar"));
    assert.deepEqual(targets, turkish.hedefleriCikar(command.replaceAll("ROOT", "new" + "_anadizin.sar")).map((t) => t.replaceAll("_anadizin.sar", "_main.sar")), command);
    if (targets.length > 0) hits++;
  }
  assert.ok(hits > 200, `only ${hits} commands had a target; the comparison says nothing`);
});

/** Bir kancayı yürütücü gibi, ayar dosyasından okuyup çağırır. / Calls a hook the way the client does, from the settings file. */
function callHook(root: string, event: "PreToolUse" | "PostToolUse", input: object, extra: Record<string, string | undefined> = {}): { code: number | null; out: string; err: string } {
  const settings = JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8")) as { hooks: Record<string, Array<{ hooks: Array<{ command: string; args: string[] }> }>> };
  const hook = settings.hooks[event]![0]!.hooks[0]!;
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ""}`, CLAUDE_PROJECT_DIR: root, SARMAL_DIL: "en", [SARMAL_KOK_DEGISKENI]: SARMAL_KURULUM_KOKU, ...extra };
  for (const [k, v] of Object.entries(extra)) if (v === undefined) delete env[k];
  const s = spawnSync(hook.command, hook.args.map((a) => a.replaceAll("${CLAUDE_PROJECT_DIR}", root)), { input: JSON.stringify(input), encoding: "utf8", env });
  return { code: s.status, out: s.stdout, err: s.stderr };
}

test("the birth lock refuses a new root file that is written by hand and lets everything else pass", () => {
  const root = newFolder();
  dogusYaz(root, "app", DATE, "proje", undefined, "en");
  const write = (path: string) => callHook(root, "PreToolUse", { tool_name: "Write", cwd: root, tool_input: { file_path: path } });
  const bash = (command: string) => callHook(root, "PreToolUse", { tool_name: "Bash", cwd: root, tool_input: { command } });
  for (const refused of [write(join(root, "new_main.sar")), bash("echo x > new_main.sar"), bash("cp app_main.sar new_main.sar")]) {
    assert.match(refused.out, /"permissionDecision": "deny"/u);
    assert.deepEqual(foreignWords(refused.out.replaceAll(root, ""), "en", PRODUCT_NAMES), []);
  }
  for (const passed of [write(join(root, "app_main.sar")), write(join(root, "work/plan/x.sar")), bash("echo 'write to new_main.sar' >> notes.md"), bash("echo x > $D/new_main.sar")]) {
    assert.deepEqual(passed, { code: 0, out: "", err: "" });
  }
});

test("the audit gate runs after a write, blocks on errors, names a new seal and never hides a missing engine", () => {
  const root = newFolder();
  dogusYaz(root, "app", DATE, "proje", undefined, "en");
  const record = join(root, "work/status/handover.sar");
  const touch = (extra: Record<string, string | undefined> = {}) => callHook(root, "PostToolUse", { tool_name: "Write", cwd: root, tool_input: { file_path: record } }, extra);
  const context = (s: { out: string }): string => (JSON.parse(s.out) as { hookSpecificOutput: { additionalContext: string } }).hookSpecificOutput.additionalContext;
  assert.match(context(touch()), /^🚪✅ Sarmal audit gate · .+ · (?:🟡 |── [^·]+: \d+ \S+ · \d+ \S+ ──$)/u, "the gate quotes the engine");
  assert.match(context(touch({ SARMAL_DIL: "tr" })), /^🚪✅ Sarmal audit gate · .+ · (?:🟡 |── [^·]+: \d+ \S+ · \d+ \S+ ──$)/u, "the summary is found in the language of a Turkish reader too");
  assert.match(context(callHook(root, "PostToolUse", { tool_name: "Bash", cwd: root, tool_input: { command: `touch ${record}` } })), /🚪✅/u);
  assert.deepEqual(callHook(root, "PostToolUse", { tool_name: "Write", cwd: root, tool_input: { file_path: join(root, "notes.md") } }), { code: 0, out: "", err: "" });

  const missing = context(touch({ [SARMAL_KOK_DEGISKENI]: undefined }));
  assert.match(missing, /THE CHECK DID NOT RUN/u);
  assert.deepEqual(foreignWords(missing.replaceAll(root, ""), "en", PRODUCT_NAMES), []);

  const text = readFileSync(record, "utf8");
  writeFileSync(record, `${text}\nInventedType( id: INV-1, what: "x" )\n`);
  writeFileSync(join(root, "work", "@ARCHIVE@_old.sar"), "// an old record\n");
  for (const lang of ["en", "tr"]) {
    const s = touch({ SARMAL_DIL: lang });
    assert.equal(s.code, 2, s.out);
    assert.match(s.err, /^✖ Sarmal audit gate · .+ THE CHECK FOUND ERRORS\. Fix these before.+📛 new seal: work\/@ARCHIVE@_old\.sar\n✖ .+handover\.sar:/su);
    assert.match(s.err, /\n── [^·]+: \d+ \S+ · \d+ \S+ ──\n$/u, "the counts are missing");
  }
});
