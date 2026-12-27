// ═══════════════════════════════════════════════════════════════════════════
// command-sentences.test.ts — komut satırı cümle kurar, program izi basmaz / the command line answers with a sentence
// ═══════════════════════════════════════════════════════════════════════════

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { foreignWords } from "../src/mixed-language.ts";

const CLI = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url));
let root: string;
before(() => { root = mkdtempSync(join(tmpdir(), "sarmal-sentences-")); });
after(() => { rmSync(root, { recursive: true, force: true }); });

function run(lang: "tr" | "en", ...args: string[]): { status: number | null; text: string } {
  const env: NodeJS.ProcessEnv = { ...process.env, SARMAL_DIL: lang };
  delete env["NVIDIA_API_KEY"];
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8", env });
  return { status, text: `${stdout}${stderr}` };
}

function write(folder: string, file: string, text: string): void {
  mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, folder, file), text);
}

test("a mistyped folder, a file instead of a folder and a missing key give one sentence", () => {
  write("shop", "shop_main.sar", 'Project( id: PRJ-SHOP, mode: strict, name: "shop" )\n');
  for (const command of ["next", "graph", "order", "impact"]) {
    const args = command === "impact" ? [command, "STP-1", "nope"] : [command, "nope"], missing = run("en", ...args);
    assert.equal(missing.text, "✖ 'nope' was not found.\n", command);
    assert.equal(missing.status, 1);
  }
  assert.equal(run("tr", "sonraki", "nope").text, "✖ 'nope' bulunamadı.\n");
  assert.match(run("en", "order", "shop/shop_main.sar").text, /^✖ 'shop\/shop_main\.sar' is a file; this command needs the folder of the project\.\n$/u);
  for (const command of ["generate-pages", "generate-canon-report"]) assert.equal(run("en", command, "shop").text, "✖ This command works only in the repository of Sarmal itself.\n");
  for (const [lang, sentence] of [["en", "✖ NVIDIA_API_KEY is not set. Get a free key at build.nvidia.com"], ["tr", "✖ NVIDIA_API_KEY tanımlı değil. build.nvidia.com adresinden"]] as const) {
    const league = run(lang, "league", "shop/shop_main.sar");
    assert.ok(league.text.includes(sentence), league.text);
    assert.doesNotMatch(league.text, /\n\s+at /u);
    assert.equal(league.status, 1);
  }
});

test("find: the sentence names no tool of the MCP server, and one file is one file", () => {
  write("shop", "shop_main.sar", 'Project( id: PRJ-SHOP, mode: strict, name: "shop" )\n');
  const { text } = run("en", "find", "NOPE", "shop");
  assert.match(text, /^✖ 'NOPE' was not found \(1 file scanned\)\. It does not look like an ID, so only Type and Rule names/u);
  assert.doesNotMatch(text, /gezin/u);
});

test("word: values and keywords of the language are found in any case", () => {
  for (const [word, kind, tr] of [["pending", "value of status", "beklemede"], ["in-progress", "value of status", "geliştirmede"], ["call", "keyword", "çağır"], ["step", "value of anchor", "adım"], ["STEP", "type", "Adım"], ["DependsOn", "field", "bağımlı"]] as const) {
    const { text } = run("en", "word", word);
    assert.ok(text.includes(`[language] ${kind}`) && text.includes(`tr: ${tr}`), `${word}: ${text}`);
  }
  assert.match(run("tr", "cevir", "beklemede").text, /\[dil\] değer · durum/u);
  assert.match(run("en", "word", "menu").text, /frontend\.component\.menu/u);
});

test("lock: an English project gets an English lock file, a Turkish lock stays valid", () => {
  const rule = (id: string, what: string): string => `Constitution( id: CON-A ) { Rule safe( id: ${id}, what: "${what}", authority: constitution, layer: intent, scope: global, immutable: yes ) }\n`;
  write("lock", "shop_main.sar", 'Project( id: PRJ-SHOP, mode: strict, name: "shop" )\n' + rule("RUL-A", "Data stays here"));
  assert.match(run("en", "lock", "lock").text, /🔏 1 immutable rule locked → lock\/rules\.lock\.json/u);
  const lock = readFileSync(join(root, "lock", "rules.lock.json"), "utf8");
  assert.deepEqual(Object.keys(JSON.parse(lock) as object), ["note", "sealedOn", "rules"]);
  assert.deepEqual(foreignWords(lock, "en"), []);
  assert.doesNotMatch(run("en", "check", "lock").text, /unsealed-immutable|immutable-violation/u);
  write("lock", "shop_main.sar", 'Project( id: PRJ-SHOP, mode: strict, name: "shop" )\n' + rule("RUL-A", "Data may leave"));
  assert.match(run("en", "check", "lock").text, /immutable-violation\] The immutable rule "RUL-A" was changed/u);
  // Türkçe adlı eski kilit okunur; yeni kilitleme onun yerini alır. / An old lock with the Turkish name is read; locking again replaces it.
  write("old", "shop_main.sar", 'Project( id: PRJ-SHOP, mode: strict, name: "shop" )\n' + rule("RUL-A", "Data stays here"));
  write("old", "ebedi.kilit.json", JSON.stringify({ not: "x", muhurlenme: "2026-01-01", kurallar: { "RUL-A": "başka", "RUL-GONE": "x" } }));
  assert.match(run("en", "check", "old").text, /"RUL-A" was changed[\s\S]*"RUL-GONE" was removed|"RUL-GONE" was removed[\s\S]*"RUL-A" was changed/u);
  run("en", "lock", "old");
  assert.ok(!existsSync(join(root, "old", "ebedi.kilit.json")) && existsSync(join(root, "old", "rules.lock.json")));
});
