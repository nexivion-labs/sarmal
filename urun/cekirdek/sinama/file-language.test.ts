// file-language.test.ts — dosyanın, projenin ve okuyanın dili (IKD-DIL-A02) / language of a file, a project and a reader
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { fileLanguage, findSourceLanguage, sourceLanguage } from "../src/file-language.ts";
import { findProjectLanguage, projectLanguage } from "../src/project-language.ts";
import { languageFile, readerLanguage } from "../src/reader-language.ts";

function inFolder(work: (folder: string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-language-"));
  try { work(folder); } finally { rmSync(folder, { recursive: true, force: true }); }
}

test("çoğunluk dosyanın dilini söyler, eşitlikte proje / the majority decides, the project on a tie", () => {
  const program = (source: string) => ayristir(belirtecle(source));
  assert.equal(fileLanguage(program(`Step( id: A, durum: done )`), "tr"), "en");
  assert.equal(fileLanguage(program(`Adım( kod: A, status: beklemede )`), "en"), "tr");
  assert.equal(fileLanguage(program(`Step( kod: A )`), "tr"), "tr");
  assert.equal(fileLanguage(program(`Step( kod: A )`), "en"), "en");
  assert.equal(fileLanguage(program(`Model( X: p1 )`), "en"), "en", "iki dilde aynı sözcük oy vermez / equal words do not vote");
  assert.equal(fileLanguage(program(``), "en"), "en");
});

test("kırık dosyada hata yerine kadarki oylar geçerlidir / a broken file uses the votes before the error", () => {
  assert.equal(findSourceLanguage(`Step( id: A, status: done ) {\n  task: `), "en");
  assert.equal(findSourceLanguage(`Adım( kod: A, ne: "kapanmamış`), "tr", "kapanmamış tırnak / an unclosed quote");
  assert.equal(findSourceLanguage(`Step( id: A, what: "unclosed`), "en");
  assert.equal(findSourceLanguage(`= = =`), undefined);
  assert.equal(sourceLanguage(`= = =`, "en"), "en");
});

test("projenin dili kök dosyasının dilidir / the language of a project is that of its root file", () => {
  inFolder((folder) => {
    const deep = join(folder, "work", "plan");
    mkdirSync(deep, { recursive: true });
    writeFileSync(join(deep, "1_x.sar"), `Adım( kod: A )\n`);
    writeFileSync(join(folder, "shop_main.sar"), `Project( id: P, name: "Shop" )\n`);
    assert.equal(projectLanguage(folder), "en");
    assert.equal(projectLanguage(deep), "en", "alttan da bulunur / found from below");
    writeFileSync(join(folder, "shop_main.sar"), `Proje( kod: P, ad: "Dükkân" )\n`);
    assert.equal(projectLanguage(folder, "en"), "tr");
    writeFileSync(join(folder, "shop_main.sar"), `// boş\n`);
    assert.equal(findProjectLanguage(folder), undefined);
    assert.equal(projectLanguage(folder, "en"), "en");
  });
});

test("okuyanın dili: sıra / the reader's language: the order", () => {
  inFolder((home) => {
    const vscode = (locale: string): string => JSON.stringify({ userLocale: locale });
    const stored = languageFile({ HOME: home })!;
    mkdirSync(join(stored, ".."), { recursive: true });
    writeFileSync(stored, `{"language":"en"}`);
    const all = { HOME: home, SARMAL_DIL: "tr", VSCODE_NLS_CONFIG: vscode("tr") };
    assert.equal(readerLanguage({ argument: "en", environment: all, project: "tr" }), "en", "1 · seçenek / argument");
    assert.equal(readerLanguage({ environment: all, project: "en" }), "tr", "2 · SARMAL_DIL");
    assert.equal(readerLanguage({ environment: { ...all, SARMAL_DIL: "" }, project: "tr" }), "en", "3 · saklanan seçim / stored choice");
    writeFileSync(stored, `{"language":"auto"}`);
    assert.equal(readerLanguage({ environment: { ...all, SARMAL_DIL: undefined }, project: "en" }), "tr", "4 · VS Code");
    assert.equal(readerLanguage({ environment: { HOME: home }, project: "en" }), "en", "5 · proje / project");
    assert.equal(readerLanguage({ environment: { HOME: home }, project: () => undefined }), "tr", "6 · Türkçe / Turkish");
  });
});

test("boş, auto ve bozuk kaynak atlanır / empty, auto and broken sources are skipped", () => {
  for (const SARMAL_DIL of ["", "auto", "otomatik", "de", undefined]) assert.equal(readerLanguage({ environment: { SARMAL_DIL }, project: "en" }), "en", String(SARMAL_DIL));
  assert.equal(readerLanguage({ argument: "auto", environment: { SARMAL_DIL: "en" } }), "en");
  assert.equal(readerLanguage({ environment: { SARMAL_DIL: " EN " } }), "en");
  assert.equal(readerLanguage({ environment: { VSCODE_NLS_CONFIG: "{bozuk" }, project: "en" }), "en");
  assert.equal(readerLanguage({ environment: { VSCODE_NLS_CONFIG: "{}" }, project: "tr" }), "tr");
  assert.equal(readerLanguage({ environment: { VSCODE_NLS_CONFIG: `{"userLocale":"de"}` }, project: "tr" }), "en", "Türkçe olmayan arayüz İngilizce okur");
  assert.equal(readerLanguage({ environment: { VSCODE_NLS_CONFIG: `{"userLocale":"tr-tr"}` }, project: "en" }), "tr");
  assert.equal(languageFile({}), undefined, "HOME yoksa ev klasörü okunmaz / no HOME, no home folder");
});

test("projenin dili ancak gerekince sorulur / the project is asked only when needed", () => {
  readerLanguage({ argument: "tr", environment: {}, project: () => { throw new Error("gereksiz soru / needless question"); } });
});
