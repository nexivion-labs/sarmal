// project-translation.test.ts — projenin dosyalarını çeviren çekirdek / the core that translates the files of a project (IKD-EDT-A04)
//   VS Code yoktur; klasörler ve git gerçektir. / No VS Code here; the folders and git are real.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { gitContents, gitHolds, gitIndex, Originals, projectsAround, pruneOriginals, sarFiles, writeFileAtomic, type LanguageProject } from "../src/language-project.ts";
import { lineEdits, planTranslation, planUnification, translateProject, type GitFilter, type TranslationRequest } from "../src/project-translation.ts";

const temporary = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-translation-")));
after(() => { rmSync(temporary, { recursive: true, force: true }); });
const PLAN = `Faz( kod: F1, ad: "bir" ) {\n  Adım( kod: A1, durum: beklemede, ne: "görev cümlesi" )\n}\n`;
const storage = join(temporary, "storage");
let number = 0;
function project(git = false): { root: string; path: string; p: LanguageProject } {
  const root = join(temporary, `p${++number}`), path = join(root, "is/plan.sar");
  for (const [file, text] of [[join(root, "p_anadizin.sar"), `Proje( kod: P, ad: "Deneme", ne: "kök" )\n`], [path, PLAN], [join(root, ".gizli/x.sar"), PLAN], [join(root, "is/@SONRA@_y.sar"), PLAN], [join(root, "iç/.git/config"), ""], [join(root, "iç/z.sar"), PLAN]] as const) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  if (git) {
    rmSync(join(root, "iç"), { recursive: true });
    for (const args of [["init", "-q"], ["add", "-A", "-f"]]) execFileSync("git", args, { cwd: root });
  }
  return { root, path, p: projectsAround(path, [root])[0]! };
}
const none: GitFilter = { install: async (_p, _l, original) => original, refresh: async () => undefined, remove: async () => undefined, check: async () => "healthy", storeAs: async () => undefined };
const request = (p: LanguageProject, language: "tr" | "en"): TranslationRequest => ({ project: p, language, original: "tr", storage, filter: none, host: { openFile: () => undefined } });

test("the files of a project leave out sealed files, hidden folders and nested repositories", async () => {
  const { root, p } = project();
  assert.deepEqual((await sarFiles(p)).map((f) => f.slice(root.length + 1)), ["is/plan.sar", "p_anadizin.sar"]);
  assert.equal(p.name, "p");
  assert.deepEqual(projectsAround("/elsewhere/x.sar", [root]), []);
});

test("git answers which bytes it holds and gives them back", async () => {
  const { path, p } = project(true), index = await gitIndex(p), id = index.get(path);
  assert.ok(gitHolds(id, readFileSync(path)));
  assert.equal(gitHolds(id, Buffer.from(PLAN + " ")), false);
  assert.equal(String((await gitContents(p, [id!, "0".repeat(40)])).get(id!)), PLAN);
});

test("there and back without an editor: every byte returns, by the later switch and by undo", async () => {
  for (const git of [false, true]) {
    const { path, p } = project(git);
    const there = await translateProject(request(p, "en"));
    assert.equal(readFileSync(path, "utf8"), translateText(PLAN, "en").text);
    assert.ok(there.state === "done" && there.changed.length === 2 && there.left.length === 0);
    assert.equal((await translateProject(request(p, "en"))).state === "done" && existsSync(path), true);
    await translateProject({ ...request(p, "tr"), answer: git ? "follow" : "keep" });
    assert.equal(readFileSync(path, "utf8"), PLAN);
  }
});

test("a broken file that is repaired while it is being read is looked at again", async () => {
  const { path, p } = project(), broken = PLAN.replace('"', "");
  writeFileSync(path, broken);
  // Kullanıcı tam o anda onarır: dosya okunmuş, hâli henüz ölçülmemiştir. / The user repairs it at that very moment: the file is read, its state is not yet measured.
  const host = { openFile: (file: string) => { if (file === path && readFileSync(path, "utf8") === broken) writeFileSync(path, PLAN); return undefined; } };
  const result = await translateProject({ ...request(p, "en"), host });
  assert.ok(result.state === "done" && result.finished && result.left.length === 0, "the repaired file was left behind");
  assert.equal(readFileSync(path, "utf8"), translateText(PLAN, "en").text);
});

test("copies of originals: two of the same file live side by side and are removed after 30 days", () => {
  const { p, path } = project();
  const copies = new Originals(storage, p), day = new Date("2026-12-01T00:00:00Z");
  copies.keep(path, Buffer.from("one"), Buffer.from("1"), day);
  copies.keep(path, Buffer.from("two"), Buffer.from("2"), day);
  const again = new Originals(storage, p);
  assert.equal(String(again.of(path, Buffer.from("1"))), "one");
  assert.equal(String(again.of(path, Buffer.from("2"))), "two");
  assert.equal(again.of(path, Buffer.from("3")), undefined);
  pruneOriginals(storage, day.getTime() + 29 * 86_400_000);
  assert.equal(String(new Originals(storage, p).of(path, Buffer.from("1"))), "one");
  pruneOriginals(storage, day.getTime() + 31 * 86_400_000);
  assert.equal(new Originals(storage, p).of(path, Buffer.from("1")), undefined);
});

test("a file git does not store gets a copy; a stored one does not", async () => {
  const { path, p, root } = project(true), loose = join(root, "is/loose.sar");
  writeFileSync(loose, PLAN);
  await translateProject(request(p, "en"));
  const copies = new Originals(storage, p);
  assert.equal(String(copies.of(loose, readFileSync(loose))), PLAN);
  assert.equal(copies.of(path, readFileSync(path)), undefined);
});

test("a write that fails leaves the old file and no temporary one", { skip: process.getuid?.() === 0 }, () => {
  const { path } = project(), folder = dirname(path), names = readdirSync(folder);
  chmodSync(folder, 0o555);
  try { assert.throws(() => writeFileAtomic(path, Buffer.from("half"))); } finally { chmodSync(folder, 0o755); }
  assert.equal(readFileSync(path, "utf8"), PLAN);
  assert.equal(writeFileAtomic(path, Buffer.from("half"), () => false), false, "another program wrote the file meanwhile");
  assert.equal(readFileSync(path, "utf8"), PLAN);
  assert.deepEqual(readdirSync(folder), names);
});

test("line edits rebuild the target and touch only what differs", () => {
  assert.deepEqual(lineEdits("a\nxbz\n", "a\nxcccz\n"), [{ line: 2, column: 2, length: 1, text: "ccc" }]);
  assert.equal(lineEdits("a", "a\nb"), undefined);
});

test("a mixed file becomes one language, and the plan for a whole file refuses it", () => {
  const mixed = `Step( id: A1, status: tamamlandı, what: "durum tamamlandı", task: [ "görev" ] )\n`;
  assert.deepEqual(planTranslation(mixed, "tr", () => false), { kind: "leave", reason: "lossy" });
  const plan = planUnification(mixed, "en");
  assert.equal(plan.kind === "write" && plan.text, `Step( id: A1, status: done, what: "durum tamamlandı", task: [ "görev" ] )\n`);
});
