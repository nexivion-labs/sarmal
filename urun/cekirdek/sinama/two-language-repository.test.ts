// ═══════════════════════════════════════════════════════════════════════════
// two-language-repository.test.ts — deponun İngilizce ikizi / the English twin of the repository
//
//   Bu deponun geçici bir kopyasında bütün .sar dosyaları İngilizceye çevrilir. ① Denetim iki kopyada aynı
//   dosyanın aynı satırında aynı bulguyu verir ve graf bayt bayt aynıdır. ② MCP ile yapılan durum değişikliği
//   İngilizce kopyada İngilizce yazılır; kopya geri çevrildiğinde Türkçe kopyadaki değişikliğin aynısı çıkar.
//   All .sar files of a temporary copy of this repository are translated. ① The audit of both copies gives the same
//   findings on the same lines, and the graph is identical. ② A status change made through MCP is written in English
//   in the English copy; translated back, it equals the same change in the Turkish copy.
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dagKur } from "../src/dag.ts";
import { programlariYukle } from "../src/denetci.ts";
import { denetimKos } from "../src/denetim.ts";
import { grafYuz } from "../src/graf.ts";
import { translateProject } from "../src/translate-project.ts";
import { translateText } from "../src/translate-text.ts";

const REPOSITORY = fileURLToPath(new URL("../../..", import.meta.url)), MCP = fileURLToPath(new URL("../src/mcp.ts", import.meta.url));
const SNF = join(REPOSITORY, "oz", "siniflama", "kayit.json");
const LEFT_OUT = new Set(["node_modules", ".git", ".sarmal", "dist", "dist-sinama", "uretilmis", ".vscode-test"]);
const home = mkdtempSync(join(tmpdir(), "sarmal-two-languages-"));
after(() => rmSync(home, { recursive: true, force: true }));

/** Klasörün adı iki kopyada aynıdır, çünkü bulgular kökü adıyla anar. / Both copies have the same folder name, because findings name the root. */
function copy(name: string): string {
  const target = join(home, name, "sarmal");
  cpSync(REPOSITORY, target, { recursive: true, filter: (path) => !LEFT_OUT.has(basename(path)) });
  return target;
}
const turkish = copy("tr"), english = copy("en");
const translated = translateProject(english, "en", { mode: "plain" })!;

test("deponun İngilizce ikizi aynı bulguları ve aynı grafı verir / the English twin gives the same findings and graph", { timeout: 600_000 }, () => {
  assert.ok(translated.converted.length > 100, `yalnız ${translated.converted.length} dosya çevrildi`);
  assert.deepEqual(translated.refused, []);
  const findings = (root: string): string[] => denetimKos(root, { snfYol: SNF, bugun: "2026-12-26", tamListe: true }).akis
    .flatMap((report) => report.tanilar.map((t) => `${report.dosya}:${t.satir} ${t.duzey} ${t.kod}`)).sort();
  const [tr, en] = [findings(turkish), findings(english)];
  assert.ok(tr.length > 50, "denetim çalışmadı / the audit did not run");
  assert.deepEqual(en, tr);
  const graph = (root: string): string | undefined => grafYuz(dagKur(programlariYukle(root).programlar));
  assert.ok(graph(turkish)!.length > 10_000);
  assert.ok(graph(english) === graph(turkish), "graf iki dilde ayrıştı / the graphs differ");
});

test("MCP ile değişen durum geri çevrildiğinde Türkçe kopyadaki değişikliktir / a status changed through MCP equals the Turkish change", { timeout: 300_000 }, () => {
  // Her plan dosyasından bir bekleyen Adım. / One pending Step from every plan file.
  const steps = new Map<string, string>();
  for (const node of dagKur(programlariYukle(turkish).programlar).dugumler.values()) if (node.tip === "Adım" && node.durum === "beklemede" && !steps.has(node.dosya)) steps.set(node.dosya, node.kod);
  assert.ok(steps.size >= 2, "bekleyen Adım bulunamadı / no pending Step found");
  const change = (root: string, status: string): void => {
    const calls = [...steps.values()].map((kod, i) => JSON.stringify({ jsonrpc: "2.0", id: i, method: "tools/call", params: { name: "durum-guncelle", arguments: { kod, durum: status, dizin: root } } }));
    const run = spawnSync(process.execPath, [MCP], { cwd: root, input: calls.join("\n") + "\n", encoding: "utf8", timeout: 240_000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, SARMAL_DIL: status === "in-progress" ? "en" : "tr" } });
    for (const line of run.stdout.trim().split("\n")) assert.ok(!(JSON.parse(line) as { result?: { isError?: boolean } }).result?.isError, line);
  };
  const before = new Map([...steps.keys()].map((file) => [file, readFileSync(join(english, file), "utf8")]));
  change(turkish, "geliştirmede");
  change(english, "in-progress");
  for (const file of steps.keys()) {
    const [tr, en] = [turkish, english].map((root) => readFileSync(join(root, file), "utf8"));
    assert.equal(en!.split("\n").filter((line, i) => line !== before.get(file)!.split("\n")[i]).length, 1, `${file}: tek satır değişmeliydi / one line should change`);
    assert.equal(translateText(en!, "tr", "plain").text, tr, file);
  }
});
