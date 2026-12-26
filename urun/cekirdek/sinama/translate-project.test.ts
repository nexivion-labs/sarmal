// translate-project.test.ts — bir projeyi çevirme ve güvenlik ölçümü / translating a project and its safety check (IKD-DIL-A05)

import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { lineRanges, translateProject } from "../src/translate-project.ts";

/** Geçici klasörde dosyaları kurar ve sınamadan sonra siler. / Sets files up in a temporary folder and removes them afterwards. */
function inFolder(files: Readonly<Record<string, string | Buffer>>, body: (folder: string, read: (name: string) => string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "translate-project-"));
  try {
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(join(folder, name, ".."), { recursive: true });
      writeFileSync(join(folder, name), content);
    }
    body(folder, (name) => readFileSync(join(folder, name), "utf8"));
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
const STEP = 'Adım( kod: A, ad: "Tablo",  durum: beklemede )\n';

test("deneme koşusu hiçbir baytı değiştirmez, gerçek koşu aynı raporu yazarak verir", () => {
  inFolder({ "a.sar": STEP, "alt/b.sar": 'Blok( kod: B, ne: "Adım durum" )\n', "notlar.md": "Adım" }, (folder, read) => {
    const dry = translateProject(folder, "en", { dryRun: true })!;
    assert.equal(read("a.sar"), STEP);
    assert.deepEqual(dry.converted.map((f) => [f.file, f.words]), [["a.sar", 5], ["alt/b.sar", 3]]);
    assert.deepEqual(translateProject(folder, "en"), dry);
    assert.equal(read("alt/b.sar"), 'Block( id: B, what: "Adım durum" )\n');
    assert.deepEqual(translateProject(folder, "en")!.same, ["a.sar", "alt/b.sar"]);
  });
});

test("--plain kipinde geri çeviri her baytı getirir; satır sonu ve BOM korunur", () => {
  const files = { "a.sar": STEP, "crlf.sar": "\uFEFFAdım(\r\n  kod: A,\r\n  ad:  \"x\" )\r\n", "odd.sar": 'Kitaplık(\n  kod: X,\n  ad:  "a",\n  rejim: katı,\n  ne: "x" )\n' };
  inFolder(files, (folder, read) => {
    translateProject(folder, "en", { mode: "plain" });
    assert.notEqual(read("odd.sar"), files["odd.sar"]);
    translateProject(folder, "tr", { mode: "plain" });
    for (const [name, content] of Object.entries(files)) assert.equal(read(name), content, name);
  });
});

test("bayt bayt dönmeyecek satırlar bildirilir", () => {
  inFolder({ "odd.sar": 'Kitaplık(\n  kod: X,\n  ad:  "a",\n  rejim: katı,\n  ne: "x" )\n' }, (folder) => {
    assert.ok(translateProject(folder, "en")!.converted[0]!.inexactLines.length > 0);
  });
});

test("kırık, mühürlü, UTF-8 olmayan, gizli ve üretilmiş dosyalara dokunulmaz", () => {
  const latin = Buffer.from('Adım( kod: A, ne: "\xe7" )\n', "latin1");
  inFolder({ "broken.sar": 'Adım( kod: A, ne: "x"\n', "@ARSIV@_old.sar": STEP, "@SONRA@_raf/x.sar": STEP, "latin.sar": latin, "node_modules/x.sar": STEP, ".gizli/x.sar": STEP }, (folder, read) => {
    const result = translateProject(folder, "en")!;
    assert.deepEqual(result.converted, []);
    assert.deepEqual(result.unparsable.map((f) => f.file), ["broken.sar"]);
    assert.deepEqual(result.sealed, ["@ARSIV@_old.sar", "@SONRA@_raf/x.sar"]);
    assert.deepEqual(result.refused, [{ file: "latin.sar", reason: "encoding" }]);
    assert.deepEqual(readFileSync(join(folder, "latin.sar")), latin);
    for (const name of ["@ARSIV@_old.sar", "node_modules/x.sar", ".gizli/x.sar"]) assert.equal(read(name), STEP);
  });
});

test("yazılamayan dosya bildirilir, ötekiler çevrilir; sembolik bağ izlenmez", { skip: process.platform === "win32" || process.getuid?.() === 0 }, () => {
  inFolder({ "a.sar": STEP, "b.sar": STEP }, (folder, read) => {
    symlinkSync(join(folder, "b.sar"), join(folder, "link.sar"));
    chmodSync(join(folder, "a.sar"), 0o444);
    const result = translateProject(folder, "en")!;
    assert.deepEqual(result.refused, [{ file: "a.sar", reason: "write" }]);
    assert.deepEqual(result.converted.map((f) => f.file), ["b.sar"]);
    assert.equal(read("a.sar"), STEP);
  });
});

test("tek dosya çevrilir; olmayan yol ve başka uzantı reddedilir; git deposu bildirilir", () => {
  inFolder({ "a.sar": STEP, "b.sar": STEP, "c.md": "x" }, (folder, read) => {
    assert.equal(translateProject(join(folder, "a.sar"), "en")!.git, false);
    assert.equal(read("b.sar"), STEP);
    assert.equal(translateProject(join(folder, "yok"), "en"), undefined);
    assert.equal(translateProject(join(folder, "c.md"), "en"), undefined);
    mkdirSync(join(folder, ".git"));
    assert.equal(translateProject(folder, "en")!.git, true);
  });
  assert.equal(lineRanges([3, 4, 5, 9]), "3-5, 9");
});
