// language-switch-git.test.ts — dil değişimi gerçek git ve gerçek süzgeçle / the language switch with real git and the real filter (IKD-EDT-A04)
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import "./kabuk-kur.ts";
import { english, LAB, OPTIONS, plan, Repo, ROOT } from "./git-filter-lab.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";

const { gitFilterWith } = await import("../src/language-switch.ts");
const { projectsAround } = await import("../src/language-project.ts");
const { translateProject, undoTranslation } = await import("../src/project-translation.ts");

/** Hizası bozuk ve iki dilli satır: dönüştürücü tek başına geri getiremez. / Ragged and mixed: the converter alone could not bring it back. */
const MIXED = `Adım( kod: X-1, status: pending, ne: "bir", görev: [ "x" ] )\n`;
const filter = gitFilterWith(OPTIONS), storage = join(LAB, "storage");
function setup(): { repo: Repo; files: Record<string, string>; go: (language: Lang) => Parameters<typeof translateProject>[0] } {
  const files = { "a_anadizin.sar": ROOT, "is/plan.sar": plan("P1"), "is/mixed.sar": MIXED }, repo = Repo.create(files);
  const project = projectsAround(join(repo.root, "is/plan.sar"), [repo.root])[0]!;
  return { repo, files, go: (language) => ({ project, language, original: "tr", storage, filter, host: { openFile: () => undefined } }) };
}

test("there: git sees no change and stores one Turkish line for one edit; back: every byte and no trace of the filter", async () => {
  const { repo, files, go } = setup(), settings = repo.git("config", "--local", "--list");
  const there = await translateProject(go("en"));
  assert.ok(there.state === "done" && there.changed.length === 3 && there.left.length === 0);
  assert.equal(repo.read("is/plan.sar"), english(files["is/plan.sar"]!));
  assert.equal(repo.dirty(), "");
  assert.equal(await filter.check(go("en").project), "healthy");
  repo.edit("is/plan.sar", "pending", "done");
  assert.ok(repo.change().every((l) => !/\b(?:status|done)\b/u.test(l)) && repo.change().length === 2, repo.change().join("\n"));
  repo.edit("is/plan.sar", "done", "pending");
  const back = await translateProject(go("tr"));
  assert.ok(back.state === "done" && !back.filterStays);
  for (const [name, text] of Object.entries(files)) assert.equal(repo.read(name), text, name);
  assert.equal(repo.dirty(), "");
  assert.equal(repo.git("config", "--local", "--list"), settings);
});

test("Undo directly after the switch brings every byte back", async () => {
  const { repo, files, go } = setup(), there = await translateProject(go("en"));
  assert.ok(there.state === "done");
  await undoTranslation(go("tr"), there.changed);
  for (const [name, text] of Object.entries(files)) assert.equal(repo.read(name), text, name);
  assert.equal(repo.dirty(), "");
});

test("a root file stored in English for good is told apart from damage, and the answer settles it", async () => {
  const { repo, go } = setup(), { project } = go("en");
  await translateProject(go("en"));
  // Başkası kök dosyayı süzgeçsiz bir kopyadan İngilizce işlemiş olsun. / Somebody committed the root in English from a clone without the filter.
  const id = repo.try(["hash-object", "-w", "--stdin", "--no-filters"], english(ROOT)).out.trim();
  repo.git("update-index", "--cacheinfo", `100644,${id},a_anadizin.sar`);
  repo.git("commit", "-qm", "english root");
  assert.equal(await filter.check(project), "language-changed");
  await filter.storeAs(project, "en", "en");
  assert.equal(await filter.check(project), "healthy");
});
