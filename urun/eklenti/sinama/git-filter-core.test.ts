// git-filter-core.test.ts — git süzgecinin saf kuralları / the pure rules of the git filter
//   Git'siz, hızlı ölçüm: bu deponun bütün planları ve rastgele değişiklikler. / Fast, without git: all plans of this repository and random edits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "../../cekirdek/src/belirtec.ts";
import { matchLines, projectOf, toRepository, toWorking } from "../src/git-filter-core.ts";
import type { Base, FilterProject, View } from "../src/git-filter-core.ts";
import { cleanText, KnownPairs, Knowledge, smudgeText, SpellingMemory } from "../src/git-filter-program.ts";

const REPO = fileURLToPath(new URL("../../..", import.meta.url));
const FILES = readdirSync(REPO, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith(".sar")).map((e) => join(e.parentPath, e.name))
  .filter((f) => !/node_modules|dist|@(ARSIV|SONRA)@/u.test(relative(REPO, f))).sort();
const base = (stored: string, view: View = "en"): Base => ({ stored, seen: [toWorking(stored, view), stored] });

const folder = mkdtempSync(join(tmpdir(), "sarmal-filter-core-"));
process.on("exit", () => rmSync(folder, { recursive: true, force: true }));

const IGNORED = new Set(["written", "writtenKeyword", "language", "votes", "satir", "sutun"]);
function meaning(text: string): string | undefined {
  try { return JSON.stringify(ayristir(belirtecle(text)), (k, v: unknown) => (IGNORED.has(k) ? undefined : v)); }
  catch (e) { if (e instanceof SozDizimHatasi) return undefined; throw e; }
}

test("bu deponun her planı iki görünümden de deponun baytlarına döner", () => {
  assert.ok(FILES.length > 100, `${FILES.length}`);
  let translated = 0;
  for (const file of FILES) {
    const stored = readFileSync(file, "utf8");
    for (const view of ["en", "tr"] as const) {
      const shown = toWorking(stored, view);
      if (shown !== stored) translated++;
      assert.equal(toRepository(shown, "tr", [base(stored, view)]).text, stored, `${file} ${view}`);
      assert.equal(toRepository(stored, "tr", [base(stored, view)]).text, stored, `${file} ${view}`);
    }
  }
  assert.ok(translated > 100, `${translated}`);
});

test("rastgele değişiklikte anlam aynı kalır, depoya yabancı sözcük ve dokunulmamış satır farkı girmez, sonuç kararlıdır", () => {
  let seed = 7;
  const pick = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor((seed / 0x7fffffff) * n); };
  const project: FilterProject = { folder: "", view: "en", repository: "tr" }, known = new Knowledge(join(folder, "random"));
  let sound = 0, broken = 0;
  for (const file of FILES.filter((_, i) => i % 5 === 0)) {
    const stored = readFileSync(file, "utf8");
    if (stored.length > 60_000 || meaning(stored) === undefined) continue;
    const shown = smudgeText(stored, project, known), english = ayristir(belirtecle(stored)).votes?.en ?? 0;
    for (let round = 0; round < 3; round++) {
      const lines = shown.split("\n");
      for (let n = 1 + pick(3); n > 0; n--) {
        const i = pick(lines.length), line = lines[i]!, kind = pick(7);
        if (kind === 0) lines.splice(i, 1);
        else if (kind === 1) lines.splice(i, 0, line);
        else if (kind === 2) lines[i] = `${line} `;
        else if (kind === 3) lines[i] = line.replace(/pending|done|p1|p0/u, "blocked");
        else if (kind === 4) lines[i] = line.replace(/"([^"]*)"/u, '"değişti $1"');
        else if (kind === 5) lines[i] = line.replace(/\bstatus:/u, "durum:");
        else lines[i] = line.replace(/[)}\]]/u, "");
      }
      const working = lines.join("\n");
      if (working === shown) continue;
      const { text, left } = cleanText(working, project, [stored], known), expected = meaning(working), where = `${relative(REPO, file)} ${round}`;
      assert.equal(text.split("\n").length, lines.length, where);
      assert.equal(cleanText(working, project, [text], known).text, text, `${where}: not stable`);
      assert.equal(cleanText(smudgeText(text, project, known), project, [text], known).text, text, where);
      if (expected === undefined) { broken++; continue; }
      sound++;
      assert.equal(meaning(text), expected, where);
      assert.deepEqual(left, [], where);
      assert.ok((ayristir(belirtecle(text)).votes?.en ?? 0) <= english, `${where}: English words reached the repository`);
    }
  }
  assert.ok(sound > 20 && broken > 0, `${sound} ${broken}`);
});

test("satırın anlamı çevresine bağlıysa eski satır körlemesine geri konmaz", () => {
  // `public` yalnız görünürlük alanında `açık` demektir. / `public` means `açık` in the field görünürlük only.
  const stored = `Uç( kod: X,\n  görünürlük:\n    açık\n)\n`, shown = toWorking(stored, "en");
  assert.match(shown, /visibility:\n +public/u);
  const working = shown.replace("visibility:", "note:");
  const { text } = toRepository(working, "tr", [base(stored)]);
  assert.equal(meaning(text), meaning(working));
  assert.doesNotMatch(text, /açık/u);
});

test("bayt sırası işareti ve ayrık harfler yerinde kalır", () => {
  const stored = `\uFEFFAdım( kod: X, durum: beklemede, ne: "a" )\n`, shown = toWorking(stored, "en");
  assert.equal(shown, `\uFEFFStep( id: X, status: pending, what: "a" )\n`);
  assert.equal(toRepository(shown, "tr", [base(stored)]).text, stored);
  assert.equal(toRepository(shown.replace("pending", "done"), "tr", [base(stored)]).text, stored.replace("beklemede", "tamamlandı"));
  const apart = `Adım( kod: X, sınır: "ö", görev: "a" )\n`.normalize("NFD"), seen = toWorking(apart, "en");
  assert.equal(toRepository(seen, "tr", [base(apart)]).text, apart);
});

test("satır eşleme en kısa farkı bulur", () => {
  assert.deepEqual(matchLines(["a", "b", "c", "d"], ["a", "x", "c", "d", "e"]), [0, -1, 2, 3, -1]);
  assert.deepEqual(matchLines([], ["a"]), [-1]);
  assert.deepEqual(matchLines(["a", "b", "a", "b", "b", "a"], ["b", "a", "b", "a"]).filter((x) => x >= 0).length, 4);
  let seed = 3;
  const letters = (): string[] => Array.from({ length: 12 }, () => { seed = (seed * 16807) % 2147483647; return "abc"[seed % 3]!; });
  for (let n = 0; n < 300; n++) {
    const a = letters(), b = letters(), match = matchLines(a, b);
    // Ölçüt: en uzun ortak alt dizi. / The measure: the longest common subsequence.
    const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) best[i]![j] = a[i - 1] === b[j - 1] ? best[i - 1]![j - 1]! + 1 : Math.max(best[i - 1]![j]!, best[i]![j - 1]!);
    const found = match.filter((x) => x >= 0);
    assert.ok(match.every((from, j) => from < 0 || a[from] === b[j]) && found.every((x, i) => i === 0 || x > found[i - 1]!));
    assert.equal(found.length, best[a.length]![b.length]);
  }
});

test("en derindeki proje geçerlidir; mühürlü dosya her yerde olduğu gibi görünür", () => {
  const settings = { version: 1 as const, projects: [{ folder: "", view: "stored" as const, repository: "tr" as const }, { folder: "a", view: "en" as const, repository: "tr" as const }, { folder: "a/b", view: "tr" as const, repository: "en" as const }] };
  assert.equal(projectOf(settings, "a/x.sar").view, "en");
  assert.equal(projectOf(settings, "a/b/x.sar").repository, "en");
  assert.equal(projectOf(settings, "ab/x.sar").view, "stored");
  assert.equal(projectOf(settings, "a/@ARSIV@_x.sar").view, "stored");
  assert.equal(projectOf(settings, "a/@SONRA@_x/y.sar").view, "stored");
});

test("yarım kalmış kayıt kullanılmaz, bellek sınırsız büyümez", () => {
  const pairs = new KnownPairs(join(folder, "pairs"));
  pairs.add("bir\n", "one\n");
  appendFileSync(join(folder, "pairs"), "\n0123456789abcdef");
  new KnownPairs(join(folder, "pairs")).add("iki", "two");
  const again = new KnownPairs(join(folder, "pairs"));
  assert.ok(again.has("bir\r\n", "one\r\n") && again.has("iki", "two"));
  assert.equal(again.has("bir\n", "two"), false);

  const memory = new SpellingMemory(join(folder, "memory"));
  memory.add("depo", "dosya");
  assert.deepEqual(new SpellingMemory(join(folder, "memory")).of("depo"), ["dosya"]);
  const [name] = readdirSync(join(folder, "memory"));
  writeFileSync(join(folder, "memory", name!), "dos");
  assert.deepEqual(new SpellingMemory(join(folder, "memory")).of("depo"), []);
  for (let i = 0; i < 900; i++) memory.add(`depo ${i}`, "dosya");
  assert.ok(readdirSync(join(folder, "memory")).length <= 600);
  assert.deepEqual(memory.of("depo 899"), ["dosya"]);
});
