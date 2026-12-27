// ═══════════════════════════════════════════════════════════════════════════
// language-switch-safety.test.ts — dil değişimi hiçbir anda takılmaz / the language switch never gets stuck
//
//   Bağımsız denetimin bulduğu her durum burada gerçek git ve gerçek süzgeçle yeniden kurulur: kesilen iş, ikinci
//   pencere, ikinci çalışma ağacı, kilit, bozuk dosya, başka araçlar. Ölçülen üç şey: dosyaların baytları,
//   git'in gördüğü durum ve kullanıcıya söylenen cümle.
//   Every case the independent review found is built here again with real git and the real filter: cut runs, a second
//   window, a second working tree, locks, broken files, other tools. Three things are measured: the bytes of the
//   files, what git sees, and the sentence the user reads.
// ═══════════════════════════════════════════════════════════════════════════
import { after, afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, chmodSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  agree, answers, changedFiles, closeWindows, editor, EN, FILES, filterIsThere, freshEditor, gitFilterWith, isEnglish, missingButtons, openWindow, PLAN,
  settle, show, shown, startWindow, switchTo, TR, traces, until,
} from "./language-switch-lab.ts";
import { assertTurkishHistory, CROOKED, english, executable, LAB, OPTIONS, plan, Repo, ROOT } from "./git-filter-lab.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";

const { languageOnSave, QUIET_MS } = await import("../src/language-on-save.ts");
const { LanguageChoices, projectsAround, writeFileAtomic } = await import("../src/language-project.ts");

beforeEach(() => { freshEditor(); });
afterEach(() => { assert.deepEqual(missingButtons, [], "a sentence names a button it does not have"); });
after(closeWindows);
const texts = (): string[] => shown.map((m) => m.text);
const commitEdit = (repo: Repo, file: string, from: string, to: string): string => { repo.edit(file, from, to); repo.git("commit", "-qam", "edit"); return repo.stored(`HEAD:${file}`); };
/** Bir ağaçta hiçbir iz ve hiçbir fark kalmadı. / Nothing is left in the tree and nothing differs. */
const assertAtHome = (repo: Repo, files: Readonly<Record<string, string>> = FILES): void => {
  assert.deepEqual(changedFiles(repo, files), []);
  assert.equal(repo.dirty(), "");
  assert.deepEqual(traces(repo), []);
};
const many = (count: number): Record<string, string> => ({ ...FILES, ...Object.fromEntries(Array.from({ length: count }, (_, i) => [`is/p${i}.sar`, plan(`Q${i}`, 1)])) });

// ── SÜZGEÇ HER DEPODA ÇALIŞIR / THE FILTER RUNS IN EVERY REPOSITORY ──────────

test("a package.json above the filter changes nothing, whether it was there or arrives later, sound or broken", async () => {
  const files = { ...FILES, "package.json": `{ "type": "module" }\n` }, repo = Repo.create(files), s = await agree(repo.root);
  assert.deepEqual(changedFiles(repo, files), Object.keys(FILES));
  assert.equal(repo.dirty(), "");
  repo.write({ "package.json": `<<<<<<< HEAD\n{ "type": "module" }\n` });
  assert.match(commitEdit(repo, PLAN, "status: pending", "status: done"), /durum: tamamlandı/u);
  rmSync(join(repo.root, PLAN));
  repo.git("checkout", "--", PLAN);
  assert.match(repo.read(PLAN), /status: done/u);
  await s.stopCommand();
  assert.equal(repo.dirty(), "");

  const late = Repo.create(FILES);
  await agree(late.root);
  late.write({ "package.json": `{ "type": "module" }\n` });
  late.edit(PLAN, "status: pending", "status: done");
  late.git("add", "-A");
  assert.match(late.stored(`:${PLAN}`), /durum: tamamlandı/u);
});

test("a node that is only a shim of a version manager is recorded by its real path", { skip: process.platform === "win32" }, async () => {
  // Böyle bir betik klasöre göre sürüm seçer ve bu depoda çalışmaz. / Such a script picks a version by folder and fails in this repository.
  const repo = Repo.create({ ...FILES, ".tool-versions": "node 1.2.3\n" });
  const shim = executable(join(LAB, "shims/node"), `#!/bin/sh\n[ -f .tool-versions ] && exit 126\nexec "${process.execPath}" "$@"\n`);
  shown.length = 0;
  show(repo.root, PLAN);
  answers.push(EN.translate);
  await openWindow([repo.root], gitFilterWith({ ...OPTIONS, runtimes: [shim] })).look(true);
  assert.equal(repo.dirty(), "");
  assert.match(repo.read(".git/sarmal/launch.sh"), new RegExp(`for node in '${process.execPath}'`, "u"));
});

// ── ÇALIŞMA AĞAÇLARI VE PENCERELER / WORKING TREES AND WINDOWS ───────────────

test("a working tree never takes the filter of another one away; the last one takes the installation along", async () => {
  const repo = Repo.create(FILES), side = new Repo(join(LAB, "ikinci ağaç"));
  rmSync(side.root, { recursive: true });
  repo.git("worktree", "add", "-q", side.root, "-b", "side");
  (await agree(repo.root)).dispose();
  show(side.root, PLAN);
  await openWindow([side.root]).start();
  assert.deepEqual([repo.dirty(), side.dirty(), isEnglish(side.read(PLAN))], ["", "", true]);

  show(repo.root, PLAN);
  await openWindow([repo.root]).stopCommand();
  assert.deepEqual([changedFiles(repo), repo.dirty(), side.dirty()], [[], "", ""]);
  assert.match(commitEdit(side, PLAN, "status: pending", "status: done"), /durum: tamamlandı/u);
  // Durdurulan ağaçta git artık süzgeçsiz gibi davranır. / In the stopped tree git behaves as if there were no filter.
  repo.git("merge", "-q", "side");
  assert.match(repo.read(PLAN), /durum: tamamlandı/u);
  repo.write({ "is/ingilizce.sar": english(plan("EN")) });
  repo.git("add", "-A");
  assert.equal(repo.stored(":is/ingilizce.sar"), english(plan("EN")));
  repo.git("reset", "-q", "--hard");
  assert.ok(filterIsThere(repo));

  show(side.root, PLAN);
  await openWindow([side.root]).stopCommand();
  assert.deepEqual([side.dirty(), isEnglish(side.read(PLAN)), traces(repo)], ["", false, []]);
});

test("a working tree that existed before the switch stays as it is; a new one is born like the main tree", async () => {
  const repo = Repo.create(FILES), old = new Repo(join(LAB, "eski ağaç")), young = new Repo(join(LAB, "yeni ağaç"));
  for (const tree of [old, young]) rmSync(tree.root, { recursive: true });
  repo.git("worktree", "add", "-q", old.root, "-b", "old");
  const s = await agree(repo.root);
  rmSync(join(old.root, PLAN));
  old.git("checkout", "--", PLAN);
  assert.equal(old.read(PLAN), FILES[PLAN], "no English file may appear in a tree nobody translated");
  repo.git("worktree", "add", "-q", young.root, "-b", "young");
  assert.ok(isEnglish(young.read(PLAN)));
  await s.stopCommand();
  assert.match(commitEdit(young, PLAN, "status: pending", "status: done"), /durum: tamamlandı/u);
  // Silinmiş bir ağaç süzgeci tutmaz; bunu sonraki açılış görür. / A deleted tree does not hold the filter; the next start sees that.
  assert.ok(filterIsThere(repo));
  rmSync(young.root, { recursive: true });
  show(repo.root, PLAN);
  await openWindow([repo.root]).start();
  assert.deepEqual([traces(repo), changedFiles(repo), repo.dirty()], [[], [], ""]);
});

test("two windows that see the change together or one after the other both finish their own tree", async () => {
  for (const pause of [0, 300]) {
    freshEditor();
    const files = many(25), repo = Repo.create(files), side = new Repo(join(LAB, `ağaç ${pause}`));
    rmSync(side.root, { recursive: true });
    repo.git("worktree", "add", "-q", side.root, "-b", "side");
    (await agree(repo.root)).dispose();
    show(side.root, PLAN);
    const second = openWindow([side.root]);
    await second.start();
    second.dispose();
    assert.equal(changedFiles(side, files).length, 28);
    const go = join(LAB, `go-${pause}`), children = [startWindow({ root: repo.root, action: "follow", language: "tr", go: `${go}-1` }), startWindow({ root: side.root, action: "follow", language: "tr", go: `${go}-2` })];
    for (const c of children) await c.ready();
    writeFileSync(`${go}-1`, "");
    await settle(pause);
    writeFileSync(`${go}-2`, "");
    const output = await Promise.all(children.map((c) => c.done));
    assert.ok(output.every((o) => o.startsWith("0\n") && !/Error/u.test(o)), output.join("\n---\n"));
    assert.deepEqual([changedFiles(repo, files), changedFiles(side, files), repo.dirty(), side.dirty(), traces(repo)], [[], [], "", "", []]);
  }
});

test("a window that finds the lock taken says so and does its work as soon as the lock is free", async () => {
  const repo = Repo.create(FILES), lock = join(repo.root, ".git/sarmal/translate.lock");
  mkdirSync(join(repo.root, ".git/sarmal"));
  writeFileSync(lock, JSON.stringify({ pid: process.ppid }));
  await agree(repo.root);
  assert.deepEqual([texts()[1], changedFiles(repo)], [EN.locked, []]);
  rmSync(lock);
  await until(() => shown.length > 2);
  assert.deepEqual([texts()[2], repo.dirty(), changedFiles(repo).length], ["The Sarmal words in 3 files are now English. Your sentences, comments and names stay as you wrote them.", "", 3]);
});

test("an answer given in another window is not overwritten by a question that is closed here", async () => {
  const repo = Repo.create(FILES), project = projectsAround(join(repo.root, PLAN), [repo.root])[0]!, choices = new LanguageChoices(editor.storage), s = openWindow([repo.root]);
  show(repo.root, PLAN);
  answers.push(() => { choices.setAnswer(project, "follow"); return undefined; });
  await s.look(false);
  assert.equal(choices.answer(project), "follow");
});

test("many processes write the answer of one project at the same time and none of them falls", async () => {
  const repo = Repo.create(FILES), code = `
    import { LanguageChoices, projectsAround } from ${JSON.stringify(new URL("../src/language-project.ts", import.meta.url).href)};
    const [root, storage] = process.argv.slice(1), choices = new LanguageChoices(storage), project = projectsAround(root + "/is/plan.sar", [root])[0];
    for (let i = 0; i < 60; i++) choices.write(project, { answer: i % 2 ? "keep" : "follow", original: "tr", places: {} });`;
  const { spawn } = await import("node:child_process"), run = (): Promise<string> => new Promise((done) => {
    const c = spawn(process.execPath, ["--input-type=module", "-e", code, repo.root, editor.storage], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    c.stderr.on("data", (d: Buffer) => { err += String(d); });
    c.on("close", (exit) => { done(exit === 0 ? "" : err); });
  });
  assert.deepEqual(await Promise.all([run(), run(), run(), run()]), ["", "", "", ""]);
  const project = projectsAround(join(repo.root, PLAN), [repo.root])[0]!;
  assert.equal(new LanguageChoices(editor.storage).read(project)?.answer, "keep");
  assert.deepEqual((readdirSync(editor.storage, { recursive: true }) as string[]).filter((n) => n.includes("tmp")), []);
});

// ── KESİLEN İŞ / A CUT RUN ───────────────────────────────────────────────────

test("kill -9 in the middle of every direction: the next start finishes it in the right direction and git sees nothing", async () => {
  const files = many(16);
  for (const action of ["agree", "undo", "stop", "follow"] as const) {
    freshEditor();
    const repo = Repo.create(files), home = action !== "agree";
    if (action === "stop" || action === "follow") (await agree(repo.root)).dispose();
    const language: Lang = action === "follow" ? "tr" : "en";
    const died = await startWindow({ root: repo.root, action, language, at: 9 }).done;
    assert.match(died, /^SIGKILL/u);
    const half = changedFiles(repo, files).length;
    assert.ok(half > 0 && half < 19, `${action}: ${half}`);
    // Yarım kalan hâlde bile işleme yalnız Türkçe saklar. / Even in the half-done state a commit stores only Turkish.
    repo.git("add", "-A");
    assert.equal(repo.git("diff", "--cached", "--stat"), "", action);

    editor.language = language;
    show(repo.root, PLAN);
    await openWindow([repo.root]).start();
    await settle(20);
    if (home) assertAtHome(repo, files);
    else { assert.equal(changedFiles(repo, files).length, 19); assert.equal(repo.dirty(), ""); assert.ok(filterIsThere(repo)); }
    // Sonuç bütün işi anlatır, yalnız ikinci yarısını değil. / The result tells of the whole work, not only of the second half.
    assert.match(texts().at(-1) ?? "", language === "tr" ? /^19 dosyadaki Sarmal sözcükleri artık Türkçe\. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı\.$/u : home ? /^The Sarmal words in 19 files are Turkish again\.$/u : /^The Sarmal words in 19 files are now English\. Your sentences, comments and names stay as you wrote them\.$/u, action);
    // Durdurulan proje bir daha kendiliğinden çevrilmez. / A stopped project is not translated again by itself.
    await openWindow([repo.root]).start();
    if (home) assertAtHome(repo, files);
  }
});

test("a run that dies after the last file, before git has measured, is finished too", async () => {
  // "waits": bir dosya yazılamadığı için beklerken de ötekilerin ölçümü eksik kalmaz. / "waits": also when a file waits because it cannot be written the others are measured.
  for (const how of ["agree", "stop", "undo", "waits"] as const) {
    freshEditor();
    const files = { ...FILES, "kapalı/plan.sar": plan("K") }, repo = Repo.create(files), action = how === "waits" ? "agree" : how, locked = join(repo.root, "kapalı");
    if (how === "stop") (await agree(repo.root)).dispose();
    if (how === "waits") chmodSync(locked, 0o555);
    try {
      assert.match(await startWindow({ root: repo.root, action, at: "measuring" }).done, /^SIGKILL/u);
      assert.notEqual(repo.dirty(), "", `${how}: the files are done and git has not measured them`);
      show(repo.root, PLAN);
      await openWindow([repo.root]).start();
      assert.equal(repo.dirty(), "", how);
      if (action === "agree") assert.equal(changedFiles(repo, files).length, how === "waits" ? 3 : 4); else assertAtHome(repo, files);
    } finally { chmodSync(locked, 0o755); }
  }
});

test("while the files change nothing of ours stands between them, so a cut run leaves nothing a commit could take along", async () => {
  const repo = Repo.create(many(12)), seen = new Set<string>(), watcher = watch(join(repo.root, "is"), (_, name) => { seen.add(String(name)); });
  try {
    const s = await agree(repo.root);
    await s.stopCommand();
    await until(() => seen.size > 5, 5_000);
  } finally { watcher.close(); }
  assert.deepEqual([...seen].filter((name) => !name.endsWith(".sar")), []);
  // Yarım bir yazma git'in klasöründe kalmışsa sonraki iş onu siler. / When half a write was left in the folder of git the next work removes it.
  mkdirSync(join(repo.root, ".git/sarmal"));
  writeFileSync(join(repo.root, `.git/sarmal/plan.sar.${2 ** 22 + 4321}-x.sarmal-tmp`), "half");
  show(repo.root, PLAN);
  answers.push(EN.translate);
  await openWindow([repo.root]).translateCommand();
  assert.deepEqual(readdirSync(join(repo.root, ".git/sarmal")).filter((name) => name.includes("tmp")), []);
});

test("Undo after a resumed switch brings every file back, not only those of the second half; also in a folder without git", async () => {
  const files = many(16);
  for (const git of [true, false]) {
    freshEditor();
    const repo = git ? Repo.create(files) : new Repo();
    if (!git) repo.write(files);
    assert.match(await startWindow({ root: repo.root, action: "agree", at: 9 }).done, /^SIGKILL/u);
    show(repo.root, PLAN);
    answers.push(EN.undo);
    await openWindow([repo.root]).start();
    await until(() => shown.length > 1);
    assert.deepEqual(texts(), ["The Sarmal words in 19 files are now English. Your sentences, comments and names stay as you wrote them.", "The Sarmal words in 19 files are Turkish again."]);
    if (git) assertAtHome(repo, files); else assert.deepEqual(changedFiles(repo, files), []);
  }
});

test("Undo of a translation that was no switch brings back exactly those files and leaves the project as it is", async () => {
  // Türkçe projede iki yabancı: elle İngilizce yazılmış kök ve git'in bilmediği yeni dosya. / Two strays in a Turkish project: a root rewritten in English by hand and a new file git does not know.
  const typed = english(ROOT).replace("name: ", "name:    "), fresh = english(plan("N")), repo = Repo.create(FILES);
  repo.write({ "a_anadizin.sar": typed, "is/new.sar": fresh });
  editor.language = "tr";
  await agree(repo.root, PLAN, TR.undo);
  await until(() => shown.length > 2);
  assert.deepEqual(texts().slice(1), ["2 dosyadaki Sarmal sözcükleri artık Türkçe. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı.", "2 dosyadaki Sarmal sözcükleri yeniden İngilizce."]);
  assert.deepEqual([repo.read("a_anadizin.sar"), repo.read("is/new.sar"), changedFiles(repo), traces(repo)], [typed, fresh, ["a_anadizin.sar"], []]);

  // İngilizce gösterilen projede sonradan gelen tek Türkçe dosya: geri alma bütün projeyi çevirmez. / One Turkish file that arrives in a project shown in English: Undo does not turn the whole project.
  freshEditor();
  const second = Repo.create(FILES), s = await agree(second.root);
  second.write({ "is/new.sar": plan("Y") });
  shown.length = 0;
  answers.push(EN.undo);
  await s.translateCommand();
  await until(() => shown.length > 1);
  assert.deepEqual(texts(), ["The Sarmal words in 1 file are now English. Your sentences, comments and names stay as you wrote them.", "The Sarmal words in 1 file are Turkish again."]);
  assert.deepEqual([second.read("is/new.sar"), changedFiles(second).length, second.dirty(), filterIsThere(second)], [plan("Y"), 3, "?? is/new.sar\n", true]);
  await switchTo(s, "tr");
  assert.equal(changedFiles(second).length, 0, "the project goes on following the language");
});

test("a language change while a cut run waits decides the direction", async () => {
  const files = many(16), repo = Repo.create(files);
  await startWindow({ root: repo.root, action: "agree", at: 9 }).done;
  editor.language = "tr";
  show(repo.root, PLAN);
  await openWindow([repo.root]).start();
  assertAtHome(repo, files);
});

test("a folder without git: a cut return is finished, and files that were always English stay", async () => {
  const files = { ...many(16), "ornek/en/example.sar": english(plan("EX")) }, repo = new Repo();
  repo.write(files);
  (await agree(repo.root)).dispose();
  assert.equal(changedFiles(repo, files).length, 19);
  assert.match(await startWindow({ root: repo.root, action: "stop", at: 9 }).done, /^SIGKILL/u);
  show(repo.root, PLAN);
  await openWindow([repo.root]).start();
  assert.deepEqual(changedFiles(repo, files), []);
});

// ── BİRLEŞTİRME VE SAHNE KİLİDİ / MERGE AND INDEX LOCK ───────────────────────

test("Stop and Undo during a merge change nothing, name the right way, and work after the merge", async () => {
  for (const how of ["stop", "undo"] as const) {
    freshEditor();
    const repo = Repo.create(FILES), merge = join(repo.root, ".git/MERGE_HEAD"), begin = (): void => { writeFileSync(merge, repo.git("rev-parse", "HEAD")); };
    const s = how === "undo" ? await agree(repo.root, PLAN, () => { begin(); return EN.undo; }) : await agree(repo.root);
    if (how === "stop") { begin(); await s.stopCommand(); }
    await until(() => shown.length > 2);
    assert.match(shown.at(-1)!.text, how === "stop" ? /Finish it, then run "Sarmal: Stop Translating This Project"\.$/u : /Finish it, then click “Undo” again\.$/u);
    assert.deepEqual(shown.at(-1)!.buttons, [how === "stop" ? EN.tryAgain : EN.undo]);
    assert.equal(changedFiles(repo).length, 3);
    rmSync(merge);
    show(repo.root, PLAN);
    await s.stopCommand();
    assert.equal(texts().at(-1), "The Sarmal words in 3 files are Turkish again.");
    assertAtHome(repo);
  }
});

test("a language change during a merge is carried out by itself when the merge is over", async () => {
  const repo = Repo.create(FILES), s = await agree(repo.root), merge = join(repo.root, ".git/MERGE_HEAD");
  writeFileSync(merge, repo.git("rev-parse", "HEAD"));
  await switchTo(s, "tr");
  assert.deepEqual([texts().at(-1), changedFiles(repo).length], [TR.gitBusyLater, 3]);
  rmSync(merge);
  await until(() => !filterIsThere(repo));
  assertAtHome(repo);
});

test("a conflict of 'git stash pop' or 'git merge --squash' waits like a merge: nothing changes, and no English reaches the history", async () => {
  for (const conflict of ["stash", "squash"] as const) for (const how of ["stop", "language"] as const) {
    freshEditor();
    const repo = Repo.create(FILES), s = await agree(repo.root), edit = (name: string): void => { repo.edit(PLAN, `"Faz P1"`, `"Faz ${name}"`); };
    if (conflict === "stash") { edit("A"); repo.git("stash"); edit("B"); repo.git("commit", "-qam", "b"); repo.try(["stash", "pop"]); }
    else { repo.git("checkout", "-qb", "x"); edit("A"); repo.git("commit", "-qam", "a"); repo.git("checkout", "-q", "main"); edit("B"); repo.git("commit", "-qam", "b"); repo.try(["merge", "--squash", "x"]); }
    assert.equal(repo.dirty(), `UU ${PLAN}\n`);
    const before = repo.read(PLAN), message = `${conflict} ${how}`;
    if (how === "stop") await s.stopCommand(); else await switchTo(s, "tr");
    await until(() => shown.length > 2);
    assert.equal(texts().at(-1), how === "stop" ? EN.gitBusyStop : TR.gitBusyLater, message);
    assert.deepEqual([repo.read(PLAN), changedFiles(repo).length, filterIsThere(repo)], [before, 3, true], message);

    repo.write({ [PLAN]: before.replace(/<{7}[^\n]*\n[^\n]*\n={7}\n([^\n]*\n)>{7}[^\n]*\n/u, "$1") });
    repo.git("add", "-A");
    if (how === "stop") { show(repo.root, PLAN); await s.stopCommand(); }
    await until(() => !filterIsThere(repo));
    repo.git("commit", "-qm", "resolved");
    assertAtHome(repo, { ...FILES, [PLAN]: FILES[PLAN]!.replace(`"Faz P1"`, `"Faz A"`) });
    assertTurkishHistory(repo);
  }
});

test("an index that another git holds: the user is told, and git shows nothing as soon as it is free, now or at the next start", async () => {
  for (const later of ["same window", "next start"] as const) {
    freshEditor();
    const repo = Repo.create(FILES), lock = join(repo.root, ".git/index.lock");
    editor.onProgress = () => { writeFileSync(lock, ""); };
    await agree(repo.root);
    editor.onProgress = undefined;
    assert.match(texts().at(-1)!, /^The Sarmal words in 3 files are now English\. Your sentences, comments and names stay as you wrote them\. Git is busy/u);
    if (later === "next start") { closeWindows(); rmSync(lock); show(repo.root, PLAN); await openWindow([repo.root]).start(); }
    else rmSync(lock);
    await until(() => repo.try(["--no-optional-locks", "status", "--short"]).out === "");
    assert.equal(repo.dirty(), "", later);
    assert.equal(changedFiles(repo).length, 3);
  }
});

// ── YABANCI VE BEKLEYEN DOSYALAR / FILES THAT ARE NOT PART OF IT, AND FILES THAT WAIT ──

test("files that were English all along stay as they are: there, back, edited, counted", async () => {
  const own = english(plan("EX")), files = { ...FILES, "ornek/en/example.sar": own, "alt/b_main.sar": english(ROOT), "alt/plan.sar": english(plan("ALT")) };
  for (const how of ["language", "stop", "undo"] as const) {
    freshEditor();
    const repo = Repo.create(files);
    repo.write({ "ornek/en/loose.sar": own });                     // git'in saklamadığı / not stored by git
    const s = await agree(repo.root, PLAN, ...(how === "undo" ? [EN.undo] : []));
    assert.equal(texts()[1], "The Sarmal words in 3 files are now English. Your sentences, comments and names stay as you wrote them.");
    if (how === "language") {
      repo.git("add", "ornek/en/loose.sar");
      assert.equal(repo.stored(":ornek/en/loose.sar"), own, "git stores it as it was written");
      repo.git("reset", "-q");
      assert.equal(commitEdit(repo, "ornek/en/example.sar", "status: pending", "status: done"), own.replace("status: pending", "status: done"));
      repo.git("reset", "-q", "--hard", "HEAD~1");
      await switchTo(s, "tr");
    }
    if (how === "stop") await s.stopCommand();
    await until(() => shown.length > 2);
    assert.equal(texts()[2], how === "language" ? "3 dosyadaki Sarmal sözcükleri artık Türkçe. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı." : "The Sarmal words in 3 files are Turkish again.");
    assert.deepEqual(changedFiles(repo, files), []);
    assert.equal(repo.read("ornek/en/loose.sar"), own);
    assert.equal(repo.dirty(), "?? ornek/en/loose.sar\n");
    assert.deepEqual(traces(repo), []);
  }
});

test("an English file of a Turkish project is not rewritten by opening or saving it after the return", async () => {
  const own = english(plan("EX")), repo = Repo.create({ ...FILES, "ornek/en/example.sar": own }), s = await agree(repo.root);
  await switchTo(s, "tr");
  const listener = languageOnSave(s, editor.storage), doc = show(repo.root, "ornek/en/example.sar");
  try {
    await settle(QUIET_MS + 500);
    assert.equal(repo.read("ornek/en/example.sar"), own);
    doc.isDirty = true;
    await doc.save();
    assert.equal(repo.read("ornek/en/example.sar"), own);
    assert.equal(repo.dirty(), "");
  } finally { listener.dispose(); }
});

test("a file with a syntax error waits in English behind the filter and comes home with the save that repairs it", async () => {
  for (const how of ["stop", "language"] as const) {
    freshEditor();
    const repo = Repo.create(FILES), s = await agree(repo.root, "a_anadizin.sar"), listener = languageOnSave(s, editor.storage);
    try {
      repo.edit(PLAN, `name: "Faz P1"`, `name: "Faz P1`);
      if (how === "stop") await s.stopCommand(); else await switchTo(s, "tr");
      assert.match(texts().at(-1)!, how === "stop" ? /^The Sarmal words in 2 files are Turkish again\. 1 file was left in English because it has a syntax error\. / : /^2 dosyadaki Sarmal sözcükleri artık Türkçe\. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı\. 1 dosya söz dizimi hatası yüzünden İngilizce kaldı\. /u);
      assert.deepEqual([changedFiles(repo), filterIsThere(repo)], [[PLAN], true]);
      // O sırada git'ten gelen dosya Türkçedir. / A file that comes from git meanwhile is Turkish.
      rmSync(join(repo.root, "is/crooked.sar"));
      repo.git("checkout", "--", "is/crooked.sar");
      assert.equal(repo.read("is/crooked.sar"), CROOKED);
      // Yeni pencere de bekler; onarılan dosya döner. / A new window waits too; the repaired file returns.
      const next = openWindow([repo.root]), again = languageOnSave(next, editor.storage);
      try {
        await next.start();
        assert.ok(filterIsThere(repo));
        const doc = show(repo.root, PLAN, { text: repo.read(PLAN).replace(`name: "Faz P1`, `name: "Faz P1"`), dirty: true });
        await doc.save();
        await next.saved();
        // Kaydetmenin kendi git ölçümü sürüyorsa iş bir saniye sonra biter. / While the save itself still measures in git the work ends a second later.
        await until(() => !filterIsThere(repo));
        assertAtHome(repo);
      } finally { again.dispose(); }
    } finally { listener.dispose(); }
  }
});

test("a commit made while a broken file waits holds no English, also when it was repaired by another program", async () => {
  const repo = Repo.create(FILES), s = await agree(repo.root, "a_anadizin.sar");
  repo.edit(PLAN, `name: "Faz P1"`, `name: "Faz P1`);
  await s.stopCommand();
  repo.edit(PLAN, `name: "Faz P1`, `name: "Faz bir"`);
  repo.git("commit", "-qam", "x");
  assertTurkishHistory(repo);
  await until(() => !filterIsThere(repo));
  assert.deepEqual([isEnglish(repo.read(PLAN)), repo.dirty(), traces(repo)], [false, "", []]);
});

test("Stop with an unsaved file, then a new window: the filter leaves with the save, and nothing English comes back", async () => {
  const repo = Repo.create(FILES), s = await agree(repo.root);
  const doc = show(repo.root, PLAN, { text: repo.read(PLAN).replace("İş 1", "İş bir"), dirty: true });
  await s.stopCommand();
  assert.match(texts().at(-1)!, /^The Sarmal words in 3 files are Turkish again\. 1 open file was translated in the editor and still has unsaved changes\.$/u);
  s.dispose();
  const next = openWindow([repo.root]);
  await next.start();
  assert.ok(filterIsThere(repo));
  await doc.save();
  await next.saved();
  assert.deepEqual(traces(repo), []);
  assert.deepEqual(repo.change(), [`-        görev: "İş 1"`, `+        görev: "İş bir"`]);
  repo.git("checkout", "--", PLAN);
  assertAtHome(repo);
});

test("unsaved changes that are thrown away do not hold the filter for ever", async () => {
  const repo = Repo.create(FILES), s = await agree(repo.root);
  show(repo.root, PLAN, { text: `${repo.read(PLAN)}// x\n`, dirty: true });
  await s.stopCommand();
  show(repo.root, "a_anadizin.sar");
  await until(() => !filterIsThere(repo));
  assertAtHome(repo);
});

test("Ctrl+Z after Stop followed by a save does not bring English into the history", async () => {
  const repo = Repo.create(FILES), s = await agree(repo.root), listener = languageOnSave(s, editor.storage), doc = show(repo.root, "is/crooked.sar");
  try {
    await s.stopCommand();
    assert.equal(doc.getText(), CROOKED);
    doc.undo();
    assert.ok(isEnglish(doc.getText()));
    await doc.save();
    repo.git("commit", "--allow-empty", "-qam", "x");
    assertTurkishHistory(repo);
    assert.ok(!isEnglish(repo.read("is/crooked.sar")));
  } finally { listener.dispose(); }
});

test("one edited word in a crooked file stays one changed line on the way home, and CRLF stays CRLF", async () => {
  const repo = Repo.create(FILES), s = await agree(repo.root);
  repo.edit("is/crooked.sar", `"üç"`, `"üç buçuk"`);
  await switchTo(s, "tr");
  assert.deepEqual(repo.change().map((l) => l.replace(/: +/u, ": ")), [`-  sonuç: "üç"`, `+  sonuç: "üç buçuk"`]);

  freshEditor();
  const windowsRepo = Repo.create(FILES);
  windowsRepo.git("config", "core.autocrlf", "true");
  for (const name of Object.keys(FILES)) rmSync(join(windowsRepo.root, name));
  windowsRepo.git("checkout", "--", ".");
  const before = Object.fromEntries(Object.keys(FILES).map((name) => [name, windowsRepo.read(name)]));
  assert.match(before[PLAN]!, /\r\n/u);
  const second = await agree(windowsRepo.root);
  await second.stopCommand();
  assert.deepEqual([changedFiles(windowsRepo, before), windowsRepo.dirty()], [[], ""]);
});

test("another save hook that trims the file while it is translated does not change what git holds", async () => {
  const files = { ...FILES, "is/trailing.sar": `Adım( kod: T-1, durum: beklemede,   \n  ne: "boşluklu" )   \n` }, repo = Repo.create(files);
  const { willSave } = await import("./editor-simulation.ts"), { Range, TextEdit } = await import("./vscode-sahtesi.ts");
  const trim = willSave.event((e: unknown) => {
    const { document, waitUntil } = e as { document: { getText(): string }; waitUntil(p: Promise<unknown>): void };
    waitUntil(Promise.resolve(document.getText().split("\n").flatMap((line, i) => (/ +$/u.test(line) ? [TextEdit.replace(new Range(i, line.trimEnd().length, i, line.length), "")] : []))));
  });
  try {
    const s = await agree(repo.root, "is/trailing.sar");
    assert.equal(repo.dirty(), "");
    show(repo.root, "is/trailing.sar");
    await s.stopCommand();
    assertAtHome(repo, files);
  } finally { trim.dispose(); }
});

// ── YOLLAR / PATHS ───────────────────────────────────────────────────────────

test("folder names in decomposed letters: git, the filter and the open editor all mean the same file", { skip: process.platform !== "darwin" }, async () => {
  const folder = "İş Çalışması ğü".normalize("NFD"), files = { "a_anadizin.sar": ROOT, [`${folder}/şema planı.sar`]: plan("P1"), [`${folder}/eğri.sar`.normalize("NFD")]: CROOKED };
  const repo = Repo.create(files), s = await agree(repo.root, "a_anadizin.sar");
  assert.deepEqual([repo.dirty(), changedFiles(repo, files).length], ["", 3]);
  await switchTo(s, "tr");
  assertAtHome(repo, files);

  // Projenin kendi klasörü de öyle olabilir. / The folder of the project itself can be like that too.
  freshEditor();
  const inner = "Çalışma".normalize("NFD"), project = { [`${inner}/a_anadizin.sar`]: ROOT, [`${inner}/plan.sar`]: plan("P1") }, second = Repo.create({ "readme.txt": "x", ...project });
  const t = await agree(second.root, `${inner}/plan.sar`);
  assert.equal(second.dirty(), "");
  rmSync(join(second.root, inner, "plan.sar"));
  second.git("checkout", "--", ".");
  assert.ok(isEnglish(second.read(`${inner}/plan.sar`)), "the filter knows the folder of the project");
  assert.match(commitEdit(second, `${inner}/plan.sar`, "status: pending", "status: done"), /durum: tamamlandı/u);
  second.git("reset", "-q", "--hard", "HEAD~1");
  await switchTo(t, "tr");
  assertAtHome(second, project);

  // Editör birleşik yazılmış adı bilir ve kaydedilmemiş metin taşır. / The editor knows the composed name and holds unsaved text.
  freshEditor();
  const third = Repo.create(project), typed = plan("P1").replace("İş 1", "İş bir"), composed = `${inner.normalize("NFC")}/plan.sar`;
  const u = openWindow([third.root]), doc = show(third.root, composed, { text: typed, dirty: true });
  answers.push(EN.translate);
  await u.look(true);
  assert.deepEqual([doc.getText(), third.read(`${inner}/plan.sar`)], [english(typed), plan("P1")]);
});

test("a folder opened in other letter case is the same project: asked, translated, found again by the next window and brought home", { skip: process.platform !== "darwin" }, async () => {
  const inner = { "readme.txt": "x", ...Object.fromEntries(Object.entries(FILES).map(([name, text]) => [`Proje/${name}`, text])) };
  for (const [files, name, typed] of [[FILES, "", ""], [inner, "Proje/", "pROJE"]] as const) {
    freshEditor();
    const repo = Repo.create(files), upper = join(repo.root.replace(/repo-(?=\d+$)/u, "REPO-"), typed), s = await agree(upper);
    assert.deepEqual([repo.dirty(), isEnglish(repo.read(`${name}${PLAN}`)), texts().length], ["", true, 2], texts().join("\n"));
    rmSync(join(repo.root, name, PLAN));
    repo.git("checkout", "--", ".");
    assert.ok(isEnglish(repo.read(`${name}${PLAN}`)), "the filter knows the folder of the project");
    s.dispose();
    const next = openWindow([join(repo.root, name)]);
    show(join(repo.root, name), PLAN);
    await next.start();
    assert.equal(texts().length, 2, "the answer counts for both spellings");
    await switchTo(openWindow([upper]), "tr");
    assert.equal(texts().at(-1), TR.result(3));
    assertAtHome(repo, files);
  }
});

// ── DOSYA İZİNLERİ / FILE PERMISSIONS ────────────────────────────────────────

test("a closed file keeps its tags, its access rules and its creation date, there and back", { skip: process.platform !== "darwin" }, async () => {
  const run = (command: string, ...args: string[]): string => execFileSync(command, args, { encoding: "utf8" });
  const repo = Repo.create(FILES), file = join(repo.root, "is/crooked.sar"), born = new Date("2020-01-01T10:00:00Z");
  run("xattr", "-w", "com.apple.metadata:_kMDItemUserTags", "red", file);
  run("chmod", "+a", "everyone allow read", file);
  utimesSync(file, born, born);
  const carried = (): unknown[] => [run("xattr", "-p", "com.apple.metadata:_kMDItemUserTags", file).trim(), /everyone allow read/u.test(run("ls", "-le", file)), statSync(file).birthtime.toISOString(), statSync(file).mode & 0o777];
  const before = carried(), s = await agree(repo.root);
  assert.deepEqual(before.slice(0, 3), ["red", true, born.toISOString()]);
  assert.ok(changedFiles(repo).includes("is/crooked.sar"));
  assert.deepEqual(carried(), before);
  await switchTo(s, "tr");
  assert.deepEqual(carried(), before);
  assertAtHome(repo);
});

test("a read-only file and a file with a second name on the disk stay as they are and are named", { skip: process.platform === "win32" }, async () => {
  const files = { ...FILES, "kilit.sar": plan("KL"), "sert.sar": plan("HL") }, repo = Repo.create(files), partner = join(LAB, "partner.sar");
  linkSync(join(repo.root, "sert.sar"), partner);
  chmodSync(join(repo.root, "kilit.sar"), 0o444);
  const s = await agree(repo.root, PLAN, EN.showFiles);
  assert.deepEqual(changedFiles(repo, files), Object.keys(FILES));
  assert.deepEqual([statSync(join(repo.root, "kilit.sar")).mode & 0o777, statSync(partner).nlink, readFileSync(partner, "utf8")], [0o444, 2, files["sert.sar"]]);
  assert.equal(texts()[1], "The Sarmal words in 3 files are now English. Your sentences, comments and names stay as you wrote them. 2 files were left in Turkish. “Show the files” tells why.");
  assert.deepEqual(editor.picked.slice(0, 2).map((p) => p.detail), ["left in Turkish: the file is read-only", "left in Turkish: the file has a second name on this disk (a hard link)"]);
  assert.equal(repo.dirty(), "");
  await s.stopCommand();
  assertAtHome(repo, files);
});

// ── SÖYLENEN CÜMLE / THE SENTENCE THE USER READS ─────────────────────────────

/** Cümlede ham hata, neden kodu ya da yol yoktur. / No raw error, reason code or path in a sentence. */
function assertPlain(text: string): void {
  assert.doesNotMatch(text, /E[A-Z]{4,}|error:|fatal:|node:|\bat \S+:\d+|(?:^|[\s(])\/\w|does-not-run|program-missing|not-a-repository|undefined/u, text);
}

test("every refusal says in plain words what is wrong and what helps, changes no file and leaves no trace", async () => {
  const path = process.env["PATH"]!, real = path.split(":").map((folder) => join(folder, "git")).find((file) => existsSync(file))!;
  /** Başka bir git ile: PATH'in başına konur ya da yalnız o kalır. / With another git: put first on the PATH, or the only one there. */
  const git = (body: string | undefined) => (): (() => void) => {
    const folder = join(LAB, `git-${readdirSync(LAB).length}`);
    mkdirSync(folder);
    if (body !== undefined) executable(join(folder, "git"), `#!/bin/sh\n${body}\n`);
    process.env["PATH"] = body === undefined ? folder : `${folder}:${path}`;
    return () => { process.env["PATH"] = path; };
  };
  const cases: { name: string; prepare?: (repo: Repo) => () => void; filter?: Parameters<typeof gitFilterWith>[0]; text: RegExp; buttons: string[] }[] = [
    { name: "git-crypt", prepare: (r) => { r.write({ ".gitattributes": "*.sar filter=git-crypt diff=git-crypt\n" }); return () => undefined; }, text: /^Another tool \(git-crypt\) already manages the \.sar files of this repository/u, buttons: [] },
    { name: "UTF-16", prepare: (r) => { r.write({ ".gitattributes": "*.sar working-tree-encoding=UTF-16\n" }); return () => undefined; }, text: /^This repository keeps its \.sar files in the encoding UTF-16/u, buttons: [] },
    { name: "config lock", prepare: (r) => { writeFileSync(join(r.root, ".git/config.lock"), ""); return () => { rmSync(join(r.root, ".git/config.lock")); }; }, text: /^Another program is using Git in this repository right now/u, buttons: [EN.tryAgain] },
    { name: ".git read-only", prepare: (r) => { chmodSync(join(r.root, ".git"), 0o555); return () => { chmodSync(join(r.root, ".git"), 0o755); }; }, text: /^Sarmal may not write into the \.git folder of this project/u, buttons: [EN.tryAgain] },
    { name: "program missing", filter: { ...OPTIONS, program: "/x/y.js" }, text: /^The Git helper of Sarmal could not be set up, so no file was changed\./u, buttons: [EN.showDetails, EN.tryAgain] },
    { name: "old git", prepare: git(`[ "$1" = version ] && { echo git version 2.9.1; exit; }\nexec "${real}" "$@"`), text: /^This needs Git 2\.11 or newer/u, buttons: [EN.tryAgain] },
    { name: "git missing", prepare: git(undefined), text: /^Git was not found\. /u, buttons: [EN.tryAgain] },
    { name: "git is only a stub", prepare: git("echo 'xcode-select: note: No developer tools were found' >&2; exit 1"), text: /^Git was not found\. /u, buttons: [EN.tryAgain] },
    { name: "git refuses the folder", prepare: git(`case "$*" in *rev-parse*) echo 'fatal: detected dubious ownership in repository' >&2; exit 128;; esac\nexec "${real}" "$@"`), text: /^The Git helper of Sarmal could not be set up, so no file was changed\./u, buttons: [EN.showDetails, EN.tryAgain] },
  ];
  for (const c of cases) {
    if (c.name === ".git read-only" && process.getuid?.() === 0) continue;
    freshEditor();
    const repo = Repo.create(FILES), done = c.prepare?.(repo);
    show(repo.root, PLAN);
    answers.push(EN.translate);
    const s = openWindow([repo.root], gitFilterWith({ ...OPTIONS, ...c.filter }));
    await s.translateCommand();
    await settle(20);
    const last = shown.at(-1)!;
    assert.match(last.text, c.text, c.name);
    assert.deepEqual(last.buttons, c.buttons, c.name);
    assertPlain(last.text);
    assert.deepEqual(changedFiles(repo), [], c.name);
    done?.();
    assert.deepEqual(traces(repo), [], `${c.name} left something behind`);
    assert.equal(shown.length, c.name.startsWith("git ") ? 1 : 2, `${c.name}: without git the question is not asked at all`);
  }
});

test("Try again carries on where the refusal stopped", async () => {
  const repo = Repo.create(FILES), lock = join(repo.root, ".git/config.lock");
  writeFileSync(lock, "");
  await agree(repo.root, PLAN, () => { rmSync(lock); return EN.tryAgain; });
  await until(() => shown.length > 2);
  assert.deepEqual([texts()[2], repo.dirty(), changedFiles(repo).length], ["The Sarmal words in 3 files are now English. Your sentences, comments and names stay as you wrote them.", "", 3]);
});

test("a storage folder that cannot be written is told after the click, and no file changes", { skip: process.getuid?.() === 0 }, async () => {
  const repo = Repo.create(FILES), loose = new Repo();
  loose.write(FILES);
  mkdirSync(editor.storage, { recursive: true });
  chmodSync(editor.storage, 0o555);
  try {
    for (const root of [repo.root, loose.root]) {
      shown.length = 0;
      await agree(root);
      assert.equal(shown.length, 2, root);
      assert.match(texts()[1]!, /so no file was changed/u);
      assertPlain(texts()[1]!);
      // "Kalsın" cevabı da yazılamaz; kullanıcı bunu öğrenir. / The answer "keep" cannot be written either, and the user is told.
      shown.length = 0;
      show(root, PLAN);
      answers.push(EN.keep);
      await openWindow([root]).look(true);
      assert.deepEqual([shown.length, shown[1]?.buttons], [2, [EN.showDetails, EN.tryAgain]], root);
    }
    assert.deepEqual([changedFiles(repo), changedFiles(loose), traces(repo)], [[], [], []]);
  } finally { chmodSync(editor.storage, 0o755); }
});

test("the result names the real reason for a file that was left", { skip: process.getuid?.() === 0 }, async () => {
  const left = async (prepare: (repo: Repo) => () => void): Promise<string> => {
    freshEditor();
    const repo = Repo.create(FILES), done = prepare(repo);
    try { await agree(repo.root, "a_anadizin.sar"); assert.equal(repo.dirty().replace(/^ M is\/plan\.sar\n$/u, ""), ""); return texts()[1]!; } finally { done(); }
  };
  const folder = (r: Repo): (() => void) => { chmodSync(join(r.root, "is"), 0o555); return () => { chmodSync(join(r.root, "is"), 0o755); }; };
  assert.equal(await left(folder), "The Sarmal words in 1 file are now English. Your sentences, comments and names stay as you wrote them. 2 files were left in Turkish because their folder cannot be written. Allow writing there, then click “Try again”.");
  const broken = (r: Repo): (() => void) => { r.edit(PLAN, `ad: "Faz P1"`, `ad: "Faz P1`); return () => undefined; };
  assert.equal(await left(broken), "The Sarmal words in 2 files are now English. Your sentences, comments and names stay as you wrote them. 1 file was left in Turkish because it has a syntax error. Sarmal translates it when you correct and save it.");
  assert.doesNotMatch(EN.leftOut(2, "tr", ["no-space"]) + TR.leftOut(2, "en", ["no-space"]), /without loss|kayıpsız/u);
});

test("a template with places to fill in is no broken file: it stays as it is, nobody is asked to correct it, and git takes it without a word", async () => {
  const template = `Karar( kod: {{KOD}}-1, ad: "{{AD}}", durum: kilitli ) {\n    gerekçe: "bir"\n}\n`, files = { ...FILES, "sablon/karar.sar": template };
  const repo = Repo.create(files), s = await agree(repo.root);
  assert.match(texts()[0]!, /\n3 \.sar files are written in Turkish\./u);
  assert.deepEqual(texts().slice(1), ["The Sarmal words in 3 files are now English. Your sentences, comments and names stay as you wrote them."]);
  assert.equal(shown[1]!.kind, "info");
  assert.deepEqual([repo.read("sablon/karar.sar"), repo.dirty()], [template, ""]);
  await s.translateCommand();
  assert.equal(texts().at(-1), EN.already("a"));

  const commit = (from: string, to: string): string => { repo.edit("sablon/karar.sar", from, to); return repo.try(["commit", "-qam", "template"]).err; };
  assert.equal(commit(`"bir"`, `"iki"`), "");
  // İngilizce yazılan sözcük ya da gerçek bir hata yine bildirilir. / A word typed in English, or a real error, is still reported.
  assert.match(commit("durum: kilitli", "status: kilitli"), /syntax error/u);
  assert.equal(commit("status: kilitli", "durum: kilitli"), "");
  assert.match(commit(`"iki"`, `"iki`), /syntax error/u);
  assert.equal(commit(`"iki`, `"iki"`), "");
  await switchTo(s, "tr");
  assert.equal(texts().at(-1), "3 dosyadaki Sarmal sözcükleri artık Türkçe. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı.");
  assertAtHome(repo, { ...files, "sablon/karar.sar": template.replace("bir", "iki") });

  // Yerleri doldurulsa da okunamayan dosya kırıktır. / A file that cannot be read even with its places filled is broken.
  freshEditor();
  const broken = Repo.create({ ...FILES, "sablon/karar.sar": template.replace(`"bir"`, `"bir`) });
  await agree(broken.root, PLAN, EN.showFiles);
  assert.match(texts()[1]!, /1 file was left in Turkish because it has a syntax error\./u);
  // Listede kökteki dosyanın adı iki kez yazılmaz. / In the list the name of a file at the root is not written twice.
  assert.deepEqual(editor.picked.map((p) => p.description), ["sablon/karar.sar", undefined, "is/crooked.sar", PLAN]);
});

test("a window that waits for an unsaved file stops its clock when it closes, also while git measures", async (t) => {
  const start = globalThis.setInterval, stop = globalThis.clearInterval, clocks = new Set<NodeJS.Timeout>();
  t.after(() => { globalThis.setInterval = start; globalThis.clearInterval = stop; });
  globalThis.setInterval = ((run: () => void, ms: number) => { const clock = start(run, ms); if (ms === 1_000) clocks.add(clock); return clock; }) as typeof setInterval;
  globalThis.clearInterval = ((clock: NodeJS.Timeout) => { clocks.delete(clock); stop(clock); }) as typeof clearInterval;

  const repo = Repo.create(FILES), s = openWindow([repo.root]);
  show(repo.root, PLAN, { text: plan("P1").replace("İş 1", "yeni"), dirty: true });
  answers.push(EN.translate);
  await s.look(true);
  await settle(20);
  assert.equal(clocks.size, 1);
  s.dispose();
  assert.equal(clocks.size, 0);

  // Pencere, git'in kilidi beklenirken kapanır. / The window closes while git's lock is waited for.
  let fail = (): void => {}, measuring = false;
  const next = openWindow([repo.root], { ...gitFilterWith(OPTIONS), refresh: () => new Promise((_, reject) => { measuring = true; fail = () => { reject(new Error("could not lock config file")); }; }) });
  const measured = next.measureAgain(join(repo.root, PLAN));
  assert.ok(measuring);
  next.dispose();
  fail();
  await measured;
  assert.equal(clocks.size, 0);
});

test("a new version of the program is put in place without a word; a lost one comes back; the sentence about commits is true", async () => {
  const repo = Repo.create(FILES), next = join(LAB, "next-program.js");
  (await agree(repo.root)).dispose();
  shown.length = 0;
  writeFileSync(next, `${readFileSync(OPTIONS.program!, "utf8")}\n// v2\n`);
  const start = async (options = {}): Promise<void> => { show(repo.root, PLAN); await openWindow([repo.root], gitFilterWith({ ...OPTIONS, program: next, ...options })).start(); await settle(20); };
  await start();
  assert.deepEqual(texts(), []);
  assert.match(repo.read(".git/sarmal/filter.js"), /\/\/ v2\n$/u);
  for (const lost of ["filter.js", "launch.sh", "package.json"]) {
    rmSync(join(repo.root, ".git/sarmal", lost));
    await start();
    assert.deepEqual([texts(), repo.dirty(), existsSync(join(repo.root, ".git/sarmal", lost))], [[], "", true], lost);
  }
  assert.match(commitEdit(repo, PLAN, "status: pending", "status: done"), /durum: tamamlandı/u);

  // Yardımcı gerçekten çalışamıyorsa git saklamayı reddeder ve cümle bunu söyler. / When the helper really cannot run git refuses to store, and the sentence says that.
  writeFileSync(join(LAB, "dead.js"), "process.exit(3)");
  await start({ program: join(LAB, "dead.js") });
  assert.equal(texts().at(-1), EN.filterStopped);
  assert.match(EN.filterStopped, /Git refuses to store changed \.sar files/u);
  repo.edit(PLAN, "status: pending", "status: blocked");
  assert.notEqual(repo.try(["commit", "-qam", "x"]).code, 0);
  await start();

  // Yalnız git ayarı silinmişse işleme gerçekten İngilizce saklar. / Only when the git setting is gone a commit really stores English.
  shown.length = 0;
  repo.git("config", "--remove-section", "filter.sarmal");
  answers.push(EN.repair);
  await start();
  assert.deepEqual(texts(), [EN.filterBroken("en")]);
  await until(() => repo.try(["config", "--get", "filter.sarmal.process"]).code === 0);
  assert.match(commitEdit(repo, PLAN, "status: blocked", "status: done"), /durum: tamamlandı/u);

  // Cümle dosyaların gerçekten durduğu dili söyler: Türkçe okuyan kullanıcının projesi İngilizce kalmış olabilir. / The sentence names the language the files really are in: the project of a Turkish reader may have stayed English.
  freshEditor();
  const kept = Repo.create(FILES), s = await agree(kept.root);
  answers.push(TR.undo);
  await switchTo(s, "tr");
  await until(() => shown.length > 3);
  shown.length = 0;
  kept.git("config", "--remove-section", "filter.sarmal");
  show(kept.root, PLAN);
  await openWindow([kept.root]).start();
  assert.deepEqual([texts(), isEnglish(kept.read(PLAN))], [[TR.filterBroken("en")], true]);
  assert.match(TR.filterBroken("en"), /işlemeler İngilizce dosya saklar/u);
});

test("a filter that another tool adds later is reported as what it is", async () => {
  const repo = Repo.create(FILES);
  (await agree(repo.root)).dispose();
  repo.write({ ".gitattributes": "*.sar filter=git-crypt\n" });
  shown.length = 0;
  show(repo.root, PLAN);
  answers.push(EN.stopTranslating);
  await openWindow([repo.root]).start();
  await until(() => shown.length > 1);
  assert.match(texts()[0]!, /^Another tool \(git-crypt\) also wants to manage the \.sar files of this repository/u);
  assert.deepEqual([changedFiles(repo), traces(repo)], [[], []]);
});

test("in an editor that knows nothing of the project the question tells the truth about git", async () => {
  const repo = Repo.create(FILES);
  (await agree(repo.root)).dispose();
  freshEditor("tr");
  const s = await agree(repo.root);
  assert.match(texts()[0]!, /projesinin Sarmal dosyaları Türkçe gösterilsin mi\?/u);
  assert.doesNotMatch(texts()[0]!, /İngilizce saklamaya devam/u);
  assertAtHome(repo);
  await s.stopCommand();
  // Süzgeç silinmişse de depo sorulur. / When the filter is gone the repository itself is asked.
  freshEditor("tr");
  repo.write({ "a_anadizin.sar": english(ROOT), [PLAN]: english(plan("P1")) });
  await agree(repo.root);
  assert.doesNotMatch(texts()[0]!, /İngilizce saklamaya devam/u);
  assert.deepEqual([repo.dirty(), changedFiles(repo)], ["", []]);
});

test("after a click there is always an answer: nothing to translate, nothing to stop, files that git stores in the other language", async () => {
  const files = { ...FILES, "ornek/en/example.sar": english(plan("EX")) }, repo = Repo.create(files), s = openWindow([repo.root]);
  editor.language = "tr";
  show(repo.root, PLAN);
  await s.translateCommand();
  await s.stopCommand();
  assert.deepEqual(texts(), [TR.asStored("a", 1), TR.notFollowing("a")]);
  assert.deepEqual(changedFiles(repo, files), []);
});

test("the settings of the clone survive a damaged record: the files come home from what git holds", async () => {
  const repo = Repo.create({ ...FILES, "ornek/en/example.sar": english(plan("EX")) });
  (await agree(repo.root)).dispose();
  rmSync(join(repo.root, ".git/sarmal"), { recursive: true });
  show(repo.root, PLAN);
  await openWindow([repo.root]).start();
  await settle(20);
  assert.deepEqual([repo.dirty(), isEnglish(repo.read(PLAN))], ["", true]);
  assert.match(commitEdit(repo, PLAN, "status: pending", "status: done"), /durum: tamamlandı/u);
  await openWindow([repo.root]).stopCommand();
  assert.deepEqual([repo.dirty(), traces(repo), isEnglish(repo.read(PLAN)), isEnglish(repo.read("ornek/en/example.sar"))], ["", [], false, true]);

  // Kök dosyası olmayan projede çoğunluk söyler; git ayarı da silinmiş olabilir. / In a project without a root file the majority tells; the git setting may be gone too.
  for (const everything of [false, true]) {
    freshEditor();
    const files = { [PLAN]: plan("P1"), "is/crooked.sar": CROOKED }, bare = Repo.create(files);
    (await agree(bare.root)).dispose();
    rmSync(join(bare.root, ".git/sarmal"), { recursive: true });
    if (everything) { rmSync(join(bare.root, ".git/info/attributes")); for (const section of ["filter.sarmal", "diff.sarmal"]) bare.git("config", "--remove-section", section); }
    show(bare.root, PLAN);
    await openWindow([bare.root]).start();
    assert.deepEqual([bare.dirty(), isEnglish(bare.read(PLAN)), filterIsThere(bare)], ["", true, true]);
    await openWindow([bare.root]).stopCommand();
    assertAtHome(bare, files);
  }
});

test("a write that is cut leaves the old file, and a temporary file of a dead process is cleaned up", { skip: process.getuid?.() === 0 }, async () => {
  const repo = new Repo();
  repo.write(FILES);
  chmodSync(join(repo.root, "is"), 0o555);
  try { assert.throws(() => writeFileAtomic(join(repo.root, PLAN), Buffer.from("half"))); } finally { chmodSync(join(repo.root, "is"), 0o755); }
  assert.equal(repo.read(PLAN), FILES[PLAN]);
  appendFileSync(join(repo.root, `${PLAN}.${2 ** 22 + 4321}-x.sarmal-tmp`), "half");
  await agree(repo.root);
  assert.deepEqual(readdirSync(join(repo.root, "is")).sort(), ["crooked.sar", "plan.sar"]);
});
