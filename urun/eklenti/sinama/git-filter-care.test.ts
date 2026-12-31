// ═══════════════════════════════════════════════════════════════════════════
// git-filter-care.test.ts — süzgecin kurulması, arızası, onarımı ve kaldırılması / installing, breaking, repairing and removing the filter
//
//   Gerçek git ile koşar. Gündelik git işleri: git-filter.test.ts.
//   Runs real git. Everyday git work: git-filter.test.ts.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, copyFileSync, cpSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { install, misplacedFiles, refreshIndex, remove, repair, restoreRepositoryLanguage, status } from "../src/git-filter.ts";
import { objectName } from "../src/git-filter-program.ts";
import { assertTurkishHistory, CROOKED, english, executable, LAB, OPTIONS, plan, Repo, ROOT } from "./git-filter-lab.ts";

const PLAN = "is/plan/faz/1.sar";
const project = (extra: Record<string, string> = {}): Repo => Repo.create({ "deneme_anadizin.sar": ROOT, [PLAN]: plan("AAA"), "crooked.sar": CROOKED, ...extra });

const TURKISH = /\b(Adım|Faz|Karar)\( kod:/u;
const ENGLISH = /\b(Step|Phase|Decision)\( id:/u;

test("depo klasörü taşınınca süzgeç çalışmayı sürdürür", async () => {
  const repo = project();
  await repo.toEnglish();
  const moved = join(LAB, "moved 'yeni' klasör");
  renameSync(repo.root, moved);
  const next = new Repo(moved);
  next.edit(PLAN, "status: pending", "status: done");
  next.git("commit", "-qam", "edit");
  assertTurkishHistory(next);
  assert.equal((await status(moved, OPTIONS)).healthy, true);
});

test("çalıştıracak Node yoksa ya da program silinmişse git değişmiş dosyayı saklamaz, hiçbir şey yitmez, onarım düzeltir", async () => {
  // Node bulunmayan bir makine: başlatıcının denediği bütün yollar silinir. / A machine without Node: every path the launcher tries is taken away.
  for (const damage of ["runtime", "program"] as const) {
    const repo = project();
    await repo.toEnglish();
    repo.git("checkout", "-qb", "other");
    repo.edit(PLAN, `task: "İş 1"`, `task: "öteki"`);
    repo.git("commit", "-qam", "other");
    repo.git("checkout", "-q", "main");
    if (damage === "program") rmSync(join(repo.root, ".git/sarmal/filter.js"));
    else {
      const launcher = join(repo.root, ".git/sarmal/launch.sh");
      writeFileSync(launcher, readFileSync(launcher, "utf8").replaceAll(process.execPath, "/gone/node").replace("$(command -v node 2>/dev/null)", "").replaceAll(/ \/\S+\/bin\/node/gu, ""));
    }
    const head = repo.git("rev-parse", "HEAD");
    repo.edit(PLAN, `task: "İş 2"`, `task: "değişti"`);
    const mine = repo.read(PLAN);
    const refused = repo.try(["commit", "-qam", "must not pass"]);
    assert.notEqual(refused.code, 0, damage);
    assert.match(refused.err, /Sarmal: the Git helper of this repository cannot run/u);
    assert.equal(repo.git("rev-parse", "HEAD"), head);
    assert.equal(repo.read(PLAN), mine);
    // Depodan okumak yine olur: dosya deponun dilinde gelir. / Reading from the repository still works; the file comes in its language.
    repo.git("stash", "list");
    repo.write({ [PLAN]: "" });
    repo.git("checkout", "-f", "-q", "other");
    assert.equal(repo.read(PLAN), plan("AAA").replace("İş 1", "öteki"));
    assert.equal(repo.dirty(), "");
    repo.git("checkout", "-q", "main");
    repo.write({ [PLAN]: mine });

    const broken = await status(repo.root, OPTIONS);
    if (damage === "program") assert.deepEqual([broken.installed, broken.healthy, broken.problems], [true, false, ["program-missing"]]);
    else assert.deepEqual([broken.installed, broken.healthy, broken.problems], [true, false, ["does-not-run"]]);
    const repaired = await repair(repo.root, "en", OPTIONS);
    assert.ok(repaired.ok);
    assert.equal((await status(repo.root, OPTIONS)).healthy, true);
    repo.git("commit", "-qam", "edit");
    assert.equal(repo.stored(`HEAD:${PLAN}`), plan("AAA").replace("İş 2", "değişti"));
    assert.equal(repo.dirty(), "");
  }
});

test("git klasöründeki bütün kurulum silinse bile işleme durur ve onarım geri getirir", async () => {
  const repo = project();
  await repo.toEnglish();
  rmSync(join(repo.root, ".git/sarmal"), { recursive: true });
  repo.edit(PLAN, "status: pending", "status: done");
  assert.notEqual(repo.try(["commit", "-qam", "x"]).code, 0);
  assert.deepEqual((await status(repo.root, OPTIONS)).problems, ["program-missing"]);
  assert.ok((await repair(repo.root, "en", OPTIONS)).ok);
  repo.git("commit", "-qam", "x");
  assertTurkishHistory(repo);
  repo.git("config", "--remove-section", "filter.sarmal");
  assert.deepEqual((await status(repo.root, OPTIONS)).problems, ["configuration-missing"]);
  assert.ok((await repair(repo.root, "en", OPTIONS)).ok);
  assert.equal((await status(repo.root, OPTIONS)).healthy, true);
});

test("Node yokken betik büyük dosyayı ve garip yolu bozmadan yazar", async () => {
  const big = `// ${"ş".repeat(200)}\n`.repeat(400) + plan("BIG");
  const repo = project({ "klasör adı/büyük dosya.sar": big, "empty.sar": "" });
  await repo.toEnglish();
  rmSync(join(repo.root, ".git/sarmal/filter.js"));
  // Dokunulmamış çevrilmiş dosya programsız da tanınır. / An untouched translation is recognised without the program too.
  for (const path of [PLAN, "crooked.sar"]) writeFileSync(join(repo.root, path), readFileSync(join(repo.root, path)));
  assert.equal(repo.dirty(), "");
  for (const path of ["klasör adı/büyük dosya.sar", "empty.sar"]) rmSync(join(repo.root, path));
  repo.git("checkout", "--", ".");
  assert.equal(repo.read("klasör adı/büyük dosya.sar"), big);
  assert.equal(repo.read("empty.sar"), "");
});

test("süzgeç çalıştırmayan bir istemcinin bıraktığı İngilizce dosya bulunur ve istenince Türkçe sahnelenir", async () => {
  const repo = project();
  await repo.toEnglish();
  // Git, dizinle aynı anda yazılmış dosyayı yeniden ölçer ve süzgeçsiz istemci onu da İngilizce saklardı; dosyalar bu yüzden eski tarihlidir.
  // Git measures files again that are as young as the index, and the client without filters would store those in English too; so they get an old date.
  const old = new Date(Date.now() - 60_000);
  for (const path of repo.git("ls-files", "-z").split("\0").filter(Boolean)) utimesSync(join(repo.root, path), old, old);
  repo.git("update-index", "-q", "--refresh");
  // Süzgeç bilmeyen bir istemci dosyayı olduğu gibi işler. / A client that knows no filters commits the file as it is.
  const raw = { GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "filter.sarmal.process", GIT_CONFIG_VALUE_0: "", GIT_CONFIG_KEY_1: "filter.sarmal.required", GIT_CONFIG_VALUE_1: "false" };
  repo.edit(PLAN, "status: pending", "status: done");
  assert.equal(repo.try(["commit", "-qam", "foreign client"], "", raw).code, 0);
  assert.match(repo.stored(`HEAD:${PLAN}`), ENGLISH);
  assert.equal(repo.dirty(), "");
  assert.deepEqual(await misplacedFiles(repo.root, OPTIONS), [{ path: PLAN, kind: "whole" }]);
  repo.edit("crooked.sar", "bir", "kullanıcının işi");
  assert.deepEqual(await restoreRepositoryLanguage(repo.root, OPTIONS), { staged: [PLAN], skipped: [] });
  assert.equal(repo.stored(`:${PLAN}`), plan("AAA").replace("durum: beklemede", "durum: tamamlandı"));
  assert.equal(repo.dirty(), ` M crooked.sar\nM  ${PLAN}\n`);
  repo.git("commit", "-qm", "restored");
  assert.deepEqual(await misplacedFiles(repo.root, OPTIONS), []);
});

test("kurulum başka bir süzgecin ya da kodlamanın yönettiği dosyayı devralmaz", async () => {
  for (const [line, reason] of [["*.sar filter=git-crypt diff=git-crypt", "foreign-filter"], ["secret/** filter=lfs", "foreign-filter"], ["*.sar working-tree-encoding=UTF-16", "foreign-encoding"]] as const) {
    const repo = new Repo();
    repo.git("init", "-q");
    repo.write({ "deneme_anadizin.sar": ROOT, "secret/a.sar": plan("SEC", 1) });
    repo.git("add", "-A");
    repo.git("commit", "-qm", "base");
    repo.write({ ".gitattributes": `${line}\n` });
    const config = readFileSync(join(repo.root, ".git/config"), "utf8");
    const result = await install(repo.root, "en", OPTIONS);
    assert.deepEqual([result.ok, !result.ok && result.reason], [false, reason]);
    assert.equal(readFileSync(join(repo.root, ".git/config"), "utf8"), config);
    assert.equal(existsSync(join(repo.root, ".git/sarmal")), false);
  }
  const repo = project();
  await repo.toEnglish();
  repo.write({ ".gitattributes": "*.sar filter=git-crypt\n" });
  assert.deepEqual((await status(repo.root, OPTIONS)).problems, ["foreign-filter"]);
  assert.deepEqual(await install(LAB, "en", OPTIONS), { ok: false, reason: "not-a-repository", detail: LAB });
  assert.equal((await status(LAB, OPTIONS)).installed, false);
});

test("deneme çevirisi yanlışsa kurulum her şeyi geri alır", async () => {
  const repo = project();
  repo.git("config", "user.name", "Yerel");
  mkdirSync(join(repo.root, ".git/info"), { recursive: true });
  writeFileSync(join(repo.root, ".git/info/attributes"), "*.png binary");
  const before = [".git/config", ".git/info/attributes"].map((p) => repo.read(p));
  for (const [name, text] of [["dead", "process.exit(3)"], ["echo", `process.stdout.write("0000")`]] as const) {
    const program = join(LAB, `${name}.js`);
    writeFileSync(program, text);
    const result = await install(repo.root, "en", { ...OPTIONS, program });
    assert.deepEqual([result.ok, !result.ok && result.reason], [false, "does-not-run"]);
    assert.deepEqual([".git/config", ".git/info/attributes"].map((p) => repo.read(p)), before);
    assert.equal(existsSync(join(repo.root, ".git/sarmal")), false);
  }
  assert.deepEqual(await install(repo.root, "en", { ...OPTIONS, program: "/gone.js" }), { ok: false, reason: "program-missing", detail: "/gone.js" });
});

test("kaldırma dosyaları Türkçeye, kopyanın ayarlarını bayt bayt eski hâline döndürür", async () => {
  const repo = project();
  mkdirSync(join(repo.root, ".git/info"), { recursive: true });
  writeFileSync(join(repo.root, ".git/info/attributes"), "# benim satırım\n*.png binary");
  const before = [".git/config", ".git/info/attributes", PLAN, "crooked.sar", "deneme_anadizin.sar"].map((p) => repo.read(p));
  await repo.toEnglish();
  assert.match(repo.read(".git/info/attributes"), /^# benim satırım\n\*\.png binary\n# sarmal: begin/u);
  repo.write({ "untracked.sar": english(plan("NEW", 1)), "broken.sar": `Step( id: X, task: [ )\n` });
  const result = await remove(repo.root, OPTIONS);
  assert.equal(result.removed, true);
  assert.deepEqual(result.converted.sort(), ["crooked.sar", "deneme_anadizin.sar", PLAN, "untracked.sar"].sort());
  assert.deepEqual(result.left, ["broken.sar"]);
  assert.deepEqual([".git/config", ".git/info/attributes", PLAN, "crooked.sar", "deneme_anadizin.sar"].map((p) => repo.read(p)), before);
  assert.equal(repo.read("untracked.sar"), plan("NEW", 1));
  assert.equal(existsSync(join(repo.root, ".git/sarmal")), false);
  assert.equal(repo.dirty(), "?? broken.sar\n?? untracked.sar\n");
  assert.deepEqual(await status(repo.root, OPTIONS), { installed: false, healthy: false, problems: [], projects: [] });
  assert.equal((await remove(repo.root, OPTIONS)).removed, true);

  // Değiştirilmiş dosyada yalnız kullanıcının işi kalır; kayıt silinmiş olsa bile. / A modified file keeps only the user's work, even when the settings are lost.
  await repo.toEnglish();
  repo.edit(PLAN, "status: pending", "status: done");
  rmSync(join(repo.root, ".git/sarmal"), { recursive: true });
  await remove(repo.root, OPTIONS);
  assert.equal(repo.read(PLAN), plan("AAA").replace("durum: beklemede", "durum: tamamlandı"));
  assert.equal(repo.change().length, 2);
});

test("çok projeli depoda yalnız istenen proje çevrilir; taşınan dosya yine Türkçe saklanır", async () => {
  const repo = Repo.create({ "a/a_anadizin.sar": ROOT, "a/plan.sar": plan("AAA"), "b/b_anadizin.sar": ROOT, "b/plan.sar": plan("BBB"), "e/e_main.sar": english(ROOT), "e/plan.sar": english(plan("EEE")) });
  await repo.toEnglish({ folder: join(repo.root, "a") });
  assert.equal(repo.dirty(), "");
  assert.deepEqual((await status(repo.root, OPTIONS)).projects, [
    { folder: "", view: "stored", repository: "tr" }, { folder: "a", view: "en", repository: "tr" },
    { folder: "b", view: "stored", repository: "tr" }, { folder: "e", view: "stored", repository: "en" }]);
  for (const path of ["a/plan.sar", "b/plan.sar", "e/plan.sar"]) rmSync(join(repo.root, path));
  repo.git("checkout", "--", ".");
  assert.equal(repo.read("a/plan.sar"), english(plan("AAA")));
  assert.equal(repo.read("b/plan.sar"), plan("BBB"));
  assert.equal(repo.read("e/plan.sar"), english(plan("EEE")));
  repo.edit("e/plan.sar", "status: pending", "status: done");
  repo.git("mv", "a/plan.sar", "moved.sar");
  repo.git("mv", "a", "c");
  repo.edit("moved.sar", "status: pending", "status: done");
  repo.git("add", "-A");
  repo.git("commit", "-qm", "move");
  assert.equal(repo.stored("HEAD:moved.sar"), plan("AAA").replace("durum: beklemede", "durum: tamamlandı"));
  assert.equal(repo.stored("HEAD:c/a_anadizin.sar"), ROOT);
  assert.equal(repo.stored("HEAD:e/plan.sar"), english(plan("EEE").replace("durum: beklemede", "durum: tamamlandı")));
  assert.equal(repo.dirty(), "");

  // İkinci proje eklenir, birincisi bırakılır; son proje de bırakılınca kurulum silinir. / A second project joins, the first is released; with the last one the installation goes.
  assert.ok((await install(repo.root, "en", { ...OPTIONS, folder: "b" })).ok);
  assert.equal((await remove(repo.root, { ...OPTIONS, folder: "a" })).removed, false);
  assert.equal((await status(repo.root, OPTIONS)).healthy, true);
  assert.equal((await remove(repo.root, { ...OPTIONS, folder: "b" })).removed, true);
});

test("kök dosyanın saklandığı dil değişirse depo dili kendiliğinden dönmez, bildirilir", async () => {
  const repo = project();
  await repo.toEnglish();
  assert.equal((await status(repo.root, OPTIONS)).healthy, true);
  const other = join(LAB, "translator");
  repo.git("clone", "-q", repo.root, other);
  const clone = new Repo(other);
  clone.write({ "deneme_anadizin.sar": english(ROOT) });
  clone.git("commit", "-qam", "translated for good");
  repo.git("pull", "-q", other, "main");
  assert.equal(repo.dirty(), "");
  assert.deepEqual((await status(repo.root, OPTIONS)).problems, ["repository-language-changed"]);
  assert.ok((await repair(repo.root, "en", OPTIONS)).ok);
  assert.deepEqual((await status(repo.root, OPTIONS)).projects, [{ folder: "", view: "en", repository: "tr" }]);
  assert.ok((await install(repo.root, "en", { ...OPTIONS, repositoryLanguage: "en" })).ok);
  assert.equal((await status(repo.root, OPTIONS)).healthy, true);
});

test("program yenilenince eski kuralla yazılmış dokunulmamış dosya temiz kalır", async () => {
  const repo = project();
  await repo.toEnglish();
  // Eski sürümün yazdığı, bugünkü kuralla ayrışan görünüm. / A spelling written by an older version that today's rules would not give.
  rmSync(join(repo.root, PLAN));
  repo.git("checkout", "--", PLAN);
  const old = repo.read(PLAN).replaceAll("boundary:", "oldword:");
  appendFileSync(join(repo.root, ".git/sarmal/pairs"), `\n${objectName(plan("AAA"), "sha1")} ${objectName(old, "sha1")}`);
  repo.write({ [PLAN]: old });
  await refreshIndex(repo.root, [join(repo.root, PLAN), join(LAB, "elsewhere.sar")], OPTIONS);
  assert.equal(repo.dirty(), "");
  appendFileSync(join(repo.root, ".git/sarmal/filter.js"), "\n// old\n");
  assert.deepEqual((await status(repo.root, OPTIONS)).problems, ["program-outdated"]);
});

test("sahne tazelemesi sahnelenmiş içeriği ve git'in bakmadığı dosyaları değiştirmez", async () => {
  const repo = project({ "skip.sar": plan("SKP", 1), "lock.sar": plan("LCK", 1) });
  await repo.toEnglish();
  repo.git("update-index", "--skip-worktree", "skip.sar");
  repo.git("update-index", "--assume-unchanged", "lock.sar");
  repo.edit(PLAN, "status: pending", "status: done");
  repo.git("add", PLAN);
  repo.write({ "later.sar": english(plan("LAT", 1)) });
  repo.git("add", "-N", "later.sar");
  const before = repo.git("ls-files", "-s", "-v");
  const dirty = repo.dirty();
  await refreshIndex(repo.root, undefined, OPTIONS);
  assert.equal(repo.git("ls-files", "-s", "-v"), before);
  assert.equal(repo.dirty(), dirty);
});

test("sahneyi yerine koyarken ölen pencerenin kilidi tanınır ve kalkar; başka bir git'in kilidine dokunulmaz", async () => {
  const repo = project(), at = (name: string): string => join(repo.root, ".git", name), dead = `index.sarmal-${2 ** 22 + 4321}`;
  await repo.toEnglish();
  copyFileSync(at("index"), at(dead));
  linkSync(at(dead), at("index.lock"));
  await refreshIndex(repo.root, undefined, OPTIONS);
  assert.deepEqual([existsSync(at(dead)), existsSync(at("index.lock")), repo.dirty()], [false, false, ""]);

  copyFileSync(at("index"), at(dead));
  writeFileSync(at("index.lock"), "");
  await assert.rejects(refreshIndex(repo.root, undefined, OPTIONS), /index\.lock/u);
  assert.deepEqual([existsSync(at(dead)), existsSync(at("index.lock"))], [false, true]);
  assert.deepEqual(readdirSync(at("")).filter((name) => name.startsWith("index.sarmal")), []);
});

// Bir pencerede aynı deponun iki projesi ya da kaydetme ile dil geçişi aynı anda tazeleyebilir. Kopya adı yalnız süreç
// numarasını taşıdığında iki çağrı aynı dosyayı paylaşıyor, biri ötekinin kopyasını siliyor ve git boş bir sahne kurup
// yalnız istenen dosyaları içine yazıyordu: öteki dosyalar sahneden düşüyordu (uzak denetimde 2026-12-30 günü görüldü).
// Two projects of one repository in one window, or a save and a language switch, may refresh at the same moment. When the
// copy carried only the process number the calls shared one file; one removed the copy of the other, git built an empty
// index and wrote only the wanted files into it: every other file fell out of the index.
test("aynı süreçte eşzamanlı sahne tazelemeleri sahneyi eksiltmez / concurrent refreshes in one process keep the index whole", async () => {
  for (let round = 0; round < 12; round++) {
    const repo = project(), git = join(repo.root, ".git");
    await repo.toEnglish();
    const before = repo.git("ls-files", "-s"), dirty = repo.dirty();
    await Promise.all([
      refreshIndex(repo.root, [join(repo.root, PLAN)], OPTIONS),
      refreshIndex(repo.root, [join(repo.root, PLAN)], OPTIONS),
      refreshIndex(repo.root, [join(repo.root, "crooked.sar")], OPTIONS),
      refreshIndex(repo.root, undefined, OPTIONS),
    ]);
    assert.equal(repo.git("ls-files", "-s"), before, `round ${round}: the index lost or changed entries`);
    assert.equal(repo.dirty(), dirty, `round ${round}`);
    assert.deepEqual(readdirSync(git).filter((name) => name.startsWith("index.sarmal") || name === "index.lock"), [], `round ${round}: work was left behind`);
  }
});

test("boşluklu PATH ve NODE_OPTIONS süzgeci bozmaz", async () => {
  const repo = project();
  await repo.toEnglish();
  executable(join(LAB, "old bin/node"), "#!/bin/sh\nexit 1\n");
  repo.edit(PLAN, "status: pending", "status: done");
  const result = repo.try(["commit", "-qam", "x"], "", { PATH: `${join(LAB, "old bin")}:${process.env["PATH"]}`, NODE_OPTIONS: "--require /gone.js" });
  assert.equal(result.code, 0, result.err);
  assertTurkishHistory(repo);
});

test("kopyalanan depo klasörü kendi kurulumuyla çalışır", async () => {
  const repo = project();
  await repo.toEnglish();
  const copy = join(LAB, "copy");
  cpSync(repo.root, copy, { recursive: true });
  rmSync(repo.root, { recursive: true });
  const next = new Repo(copy);
  next.edit(PLAN, "status: pending", "status: done");
  next.git("commit", "-qam", "x");
  assert.match(next.stored(`HEAD:${PLAN}`), TURKISH);
  assert.equal(statSync(join(copy, ".git/sarmal/launch.sh")).isFile(), true);
});
