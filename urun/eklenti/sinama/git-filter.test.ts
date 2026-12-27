// ═══════════════════════════════════════════════════════════════════════════
// git-filter.test.ts — çevrilmiş kopyada gündelik git işleri / everyday git work in a translated clone
//
//   Depo Türkçe, kullanıcı İngilizce çalışır (iki dil yer değiştirdiğinde de aynısı ölçülür).
//   Her sınama gerçek git ile koşar ve iki şeyi arar: içerik yitti mi, yanlış dil bir
//   işlemeye sessizce girdi mi? Kurulum, arıza ve kaldırma: git-filter-care.test.ts.
//   The repository is Turkish and the user works in English (the opposite is measured too).
//   Every test runs real git and looks for two things: was content lost, and did the wrong
//   language reach a commit in silence? Installation, damage and removal: git-filter-care.test.ts.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { install, misplacedFiles, status } from "../src/git-filter.ts";
import { assertTurkishHistory, CROOKED, english, LAB, OPTIONS, plan, Repo, ROOT } from "./git-filter-lab.ts";

const PLAN = "is/plan/faz/1.sar";
const project = (extra: Record<string, string> = {}): Repo => Repo.create({ "deneme_anadizin.sar": ROOT, [PLAN]: plan("AAA"), "crooked.sar": CROOKED, ...extra });

const ENGLISH = /\b(Step|Phase|Decision)\( id:/u;

test("520 dosya çevrilince git status boş kalır; izlenen dosya, kanca ve uzak depo değişmez", async () => {
  const files: Record<string, string> = { "deneme_anadizin.sar": ROOT, "not.md": "# Not\n", ".gitattributes": "*.sar linguist-documentation=true\n" };
  for (let i = 0; i < 517; i++) files[`is/plan/faz/${i}.sar`] = i % 40 === 0 ? CROOKED : plan(`P${i}`, 1 + (i % 3));
  const repo = Repo.create(files);
  repo.git("remote", "add", "origin", "https://example.invalid/x.git");
  const tree = repo.git("rev-parse", "HEAD^{tree}"), hooks = readdirSync(join(repo.root, ".git/hooks")), remotes = repo.git("remote", "-v");
  await repo.toEnglish();
  assert.match(repo.read("is/plan/faz/1.sar"), ENGLISH);
  assert.equal(repo.dirty(), "");
  assert.equal(repo.git("diff"), "");
  assert.equal(repo.git("write-tree"), tree);
  assert.deepEqual(readdirSync(join(repo.root, ".git/hooks")), hooks);
  assert.equal(repo.git("remote", "-v"), remotes);
  assert.equal(repo.read(".gitattributes"), files[".gitattributes"]);
  // Dosyaların zamanı değişince git hepsini yeniden ölçer. / With new times git measures all of them again.
  repo.git("ls-files", "-z");
  for (const path of Object.keys(files)) writeFileSync(join(repo.root, path), readFileSync(join(repo.root, path)));
  assert.equal(repo.dirty(), "");
});

test("tek sözcük değişince depoda tek Türkçe satır değişir; istenince fark görünümünün iki yanı İngilizcedir", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.edit(PLAN, "status: pending", "status: done");
  assert.deepEqual(repo.change().map((l) => l.trim().slice(0, 70)), [
    `-      Adım( kod: AAA-A01, ad: "Adım 1", durum: beklemede, öncelik: p1,`.slice(0, 70), `+      Adım( kod: AAA-A01, ad: "Adım 1", durum: tamamlandı, öncelik: p1,`.slice(0, 70)]);
  const shown = repo.git("diff", "--textconv", "-U0").split("\n").filter((l) => /^[-+] /u.test(l));
  assert.equal(shown.length, 2);
  for (const line of shown) assert.match(line, /Step\( id: AAA-A01/u);
  repo.git("commit", "-qam", "edit");
  assert.equal(repo.dirty(), "");
  assertTurkishHistory(repo);
  // VS Code farkın sol yanını böyle okur. / VS Code reads the left side of a diff like this.
  assert.equal(repo.git("show", "--textconv", `HEAD:${PLAN}`), repo.read(PLAN));
  repo.edit(PLAN, `task: "İş 2"`, `task: "İş iki"`);
  repo.git("commit", "-qa", "--amend", "--no-edit");
  assert.equal(repo.dirty(), "");
  assert.equal(repo.change("HEAD~1", "HEAD").length, 4);
  assertTurkishHistory(repo);
});

test("eğri hizalanmış dosyada dokunulmayan satırlar deponun baytlarıyla kalır", async () => {
  const repo = project();
  await repo.toEnglish();
  assert.equal(repo.dirty(), "");
  repo.edit("crooked.sar", `"dört"`, `"dört buçuk"`);
  const [before, after, ...more] = repo.change();
  assert.equal(before, `-  kapsam:   "dört"`);
  assert.match(after!, /^\+ {2}kapsam: +"dört buçuk"$/u);
  assert.deepEqual(more, []);
  repo.git("commit", "-qam", "edit");
  assert.equal(repo.dirty(), "");
  // Baştan sona silinip geri yazılınca da temiz. / Clean as well when git writes the file again.
  rmSync(join(repo.root, "crooked.sar"));
  repo.git("checkout", "--", "crooked.sar");
  assert.equal(repo.dirty(), "");
});

test("İngilizce depoda Türkçe çalışan kullanıcı da aynı güvenceleri alır", async () => {
  const repo = Repo.create({ "trial_main.sar": english(ROOT), [PLAN]: english(plan("AAA")) });
  const result = await install(repo.root, "tr", OPTIONS);
  assert.ok(result.ok);
  assert.deepEqual(result.projects, [{ folder: "", view: "tr", repository: "en" }]);
  rmSync(join(repo.root, PLAN));
  repo.git("checkout", "--", PLAN);
  assert.equal(repo.read(PLAN), plan("AAA"));
  repo.edit(PLAN, "durum: beklemede", "durum: tamamlandı");
  repo.git("commit", "-qam", "edit");
  assert.equal(repo.stored(`HEAD:${PLAN}`), english(plan("AAA").replace("durum: beklemede", "durum: tamamlandı")));
  assert.equal(repo.dirty(), "");
});

test("dal değiştirme ve zula içeriği korur", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.git("checkout", "-qb", "other");
  repo.edit(PLAN, `task: "İş 1"`, `task: "Başka dal"`);
  repo.write({ "new.sar": english(plan("NEW", 1)) });
  repo.git("add", "-A");
  repo.git("commit", "-qm", "other");
  const other = repo.read(PLAN);
  repo.git("checkout", "-q", "main");
  assert.equal(repo.dirty(), "");
  assert.match(repo.read(PLAN), /Step\( id/u);
  repo.git("checkout", "-q", "other");
  assert.equal(repo.read(PLAN), other);
  assert.equal(repo.read("new.sar"), english(plan("NEW", 1)));
  assert.equal(repo.stored("HEAD:new.sar"), plan("NEW", 1));

  // Zula: sahnelenmiş, sahnelenmemiş, izlenmeyen, elle aralıklı ve söz dizimi kırık dosyalar birebir döner.
  // Stash: staged, unstaged, untracked, hand-spaced and broken files come back exactly.
  repo.edit(PLAN, `task: "İş 2"`, `task: "sahnede"`);
  repo.git("add", PLAN);
  repo.edit(PLAN, `task: "İş 3"`, `task:     "elle aralıklı"`);
  repo.edit("new.sar", `status: pending,`, `status: pending, name: "kapanmayan`);
  repo.write({ "untracked.sar": english(CROOKED).replace(`"üç"`, `"yeni"`) });
  const before = [PLAN, "new.sar", "untracked.sar"].map((p) => repo.read(p));
  repo.git("stash", "-u");
  assert.equal(repo.dirty(), "");
  assertTurkishHistory(repo, "stash@{0}^2");
  repo.git("stash", "pop", "--index");
  assert.deepEqual([PLAN, "new.sar", "untracked.sar"].map((p) => repo.read(p)), before);
  assert.match(repo.change("--cached").join("\n"), /görev: "sahnede"/u);
  assert.doesNotMatch(repo.change("--cached").join("\n"), /elle aralıklı/u);
  repo.git("stash", "--keep-index");
  repo.git("reset", "-q", "--hard");
  assert.equal(repo.dirty(), "?? untracked.sar\n");
});

test("çakışan birleştirme İngilizce gösterilir, çözülünce Türkçe saklanır", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.git("checkout", "-qb", "other");
  repo.edit(PLAN, `status: pending, priority: p1,\n`, `status: done, priority: p1,\n`);
  repo.edit(PLAN, `boundary: "Dokunma 4"`, `boundary: "Diğer dalın sınırı"`);
  repo.git("commit", "-qam", "theirs");
  repo.git("checkout", "-q", "main");
  repo.edit(PLAN, `status: pending, priority: p1,\n`, `status: blocked, priority: p1,\n`);
  repo.git("commit", "-qam", "ours");
  const ours = repo.read(PLAN);
  assert.equal(repo.try(["merge", "other"]).code, 1);
  const conflicted = repo.read(PLAN);
  assert.match(conflicted, /<{7} HEAD\n.*Step\( id: AAA-A01.*status: blocked.*\n={7}\n.*Step\( id: AAA-A01.*status: done.*\n>{7} other/u);
  assert.match(conflicted, /boundary: "Diğer dalın sınırı"/u);
  assert.doesNotMatch(conflicted, /^\s*(görev|kabul|sınır):/mu);
  repo.git("diff");                                              // birleşik fark da süzgeci çalıştırır / the combined diff runs the filter too
  repo.git("merge", "--abort");
  assert.equal(repo.read(PLAN), ours);
  assert.equal(repo.dirty(), "");

  repo.try(["merge", "other"]);
  repo.write({ [PLAN]: repo.read(PLAN).replace(/<{7} HEAD\n(?:.*\n)*?={7}\n((?:.*\n)*?)>{7} other\n/u, "$1") });
  repo.git("add", PLAN);
  repo.git("commit", "-qm", "merged");
  assert.equal(repo.dirty(), "");
  assertTurkishHistory(repo);
  assert.deepEqual(repo.change("HEAD^1", "HEAD").map((l) => l.trim().slice(0, 12)), ["-      Adım(", "+      Adım(", "-        sın", "+        sın"]);
  assert.equal(repo.git("rev-parse", "HEAD:crooked.sar"), repo.git("rev-parse", "HEAD~1:crooked.sar"));

  // İşaretlerle birlikte sahnelenirse de depo dili Türkçedir. / Even when it is added with its markers the stored language is Turkish.
  repo.git("reset", "-q", "--hard", "HEAD~1");
  repo.try(["merge", "other"]);
  repo.git("add", PLAN);
  assert.match(repo.stored(`:${PLAN}`), /<{7} HEAD\n.*Adım\( kod: AAA-A01.*durum: bloklu.*\n={7}\n.*Adım\( kod.*durum: tamamlandı/u);
  assert.doesNotMatch(repo.stored(`:${PLAN}`), /Step\( id: AAA|^\s*task:/mu);
});

test("yeniden temellendirme, seçerek alma, geri alma ve yama aynı Türkçe geçmişi verir", async () => {
  // Aynı işlemler süzgeçsiz bir kopyada da koşar; iki geçmiş bayt bayt eşit olmalı.
  // The same steps run in a clone without the filter; both histories must be equal byte for byte.
  const run = async (filtered: boolean): Promise<string[]> => {
    const repo = project();
    if (filtered) await repo.toEnglish();
    const word = (tr: string, en: string): string => (filtered ? en : tr);
    const commit = (n: number): void => {
      repo.edit(PLAN, word(`görev: "İş ${n}`, `task: "İş ${n}`), word(`görev: "Yeni ${n}`, `task: "Yeni ${n}`));
      if (n === 1 || n === 3) repo.edit("crooked.sar", n === 1 ? `"bir` : `"üç`, `"${n}. değişiklik`);
      repo.git("commit", "-qam", `c${n}`);
    };
    repo.git("checkout", "-qb", "topic");
    for (const n of [1, 2, 3]) commit(n);
    repo.git("checkout", "-q", "main");
    commit(4);
    repo.write({ "second.sar": filtered ? english(plan("SEC", 2)) : plan("SEC", 2) });
    repo.git("add", "-A");
    repo.git("commit", "-qm", "second");
    repo.git("checkout", "-q", "topic");
    repo.git("rebase", "-q", "main");
    assert.equal(repo.dirty(), "");
    repo.git("checkout", "-q", "main");
    repo.git("cherry-pick", "topic~2", "topic~1");
    const applied = repo.try(["am"], repo.git("format-patch", "--stdout", "-1", "topic"));
    assert.equal(applied.code, 0, applied.out + applied.err);
    repo.git("revert", "--no-edit", "HEAD~2");
    assert.equal(repo.dirty(), "");
    if (filtered) { assert.match(repo.read(PLAN), ENGLISH); assert.doesNotMatch(repo.read(PLAN), /^\s*görev:/mu); }
    // Değişen satırın değer aralığı yeniden kurulur; gerisi bayt bayt aynıdır. / A changed line gets new value spacing; everything else is equal byte for byte.
    return ["topic", "main"].flatMap((b) => [PLAN, "crooked.sar", "second.sar"].map((p) => repo.stored(`${b}:${p}`).replace(/: +("\d\. değişiklik)/gu, ": $1")));
  };
  assert.deepEqual(await run(true), await run(false));
});

test("çakışmada duran yeniden temellendirme çözülüp sürer", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.git("checkout", "-qb", "topic");
  repo.edit(PLAN, `task: "İş 2"`, `task: "konu dalı"`);
  repo.git("commit", "-qam", "topic 1");
  repo.edit(PLAN, `task: "İş 3"`, `task: "konu dalı üç"`);
  repo.git("commit", "-qam", "topic 2");
  repo.git("checkout", "-q", "main");
  repo.edit(PLAN, `task: "İş 2"`, `task: "ana dal"`);
  repo.git("commit", "-qam", "main");
  repo.git("checkout", "-q", "topic");
  assert.notEqual(repo.try(["rebase", "main"]).code, 0);
  assert.match(repo.read(PLAN), /<{7} .*\n\s*task: "ana dal"\n={7}\n\s*task: "konu dalı"\n>{7} /u);
  repo.write({ [PLAN]: repo.read(PLAN).replace(/<{7} .*\n(?:.*\n)*?={7}\n((?:.*\n)*?)>{7} .*\n/u, "$1") });
  repo.git("add", PLAN);
  repo.git("rebase", "--continue");
  assert.equal(repo.dirty(), "");
  assert.equal(repo.stored(`HEAD:${PLAN}`), plan("AAA").replace("İş 2", "konu dalı").replace("İş 3", "konu dalı üç"));
});

test("parça parça sahneleme yalnız seçilen parçayı Türkçe saklar", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.edit(PLAN, `task: "İş 1"`, `task: "birinci"`);
  repo.edit(PLAN, `task: "İş 4"`, `task: "dördüncü"`);
  assert.equal(repo.try(["add", "-p", PLAN], "n\ny\n").code, 0);
  assert.deepEqual(repo.change("--cached"), [`-        görev: "İş 4"`, `+        görev: "dördüncü"`]);
  assert.deepEqual(repo.change(), [`-        görev: "İş 1"`, `+        görev: "birinci"`]);
  repo.git("commit", "-qm", "partial");
  assert.match(repo.read(PLAN), /task: "birinci"/u);
  assert.equal(repo.try(["checkout", "-p", "--", PLAN], "y\n").code, 0);
  assert.equal(repo.dirty(), "");
  assert.equal(repo.read(PLAN), english(plan("AAA").replace("İş 4", "dördüncü")));
});

test("ek çalışma ağacı İngilizce doğar; başkasının klonu Türkçe ve temizdir", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.git("worktree", "add", "-q", join(LAB, "side"), "-b", "side");
  const side = new Repo(join(LAB, "side"));
  assert.match(side.read(PLAN), ENGLISH);
  assert.equal(side.dirty(), "");
  side.edit(PLAN, "status: pending", "status: done");
  side.git("commit", "-qam", "side");
  assertTurkishHistory(side);
  assert.equal((await status(side.root, OPTIONS)).healthy, true);
  assert.equal(repo.dirty(), "");

  const colleague = join(LAB, "colleague");
  repo.git("clone", "-q", repo.root, colleague);
  const clone = new Repo(colleague);
  assert.equal(clone.read(PLAN), plan("AAA"));
  assert.equal(clone.dirty(), "");
  assert.equal((await status(colleague, OPTIONS)).installed, false);
  clone.edit(PLAN, "durum: beklemede", "durum: tamamlandı");
  clone.git("commit", "-qam", "colleague");
  repo.git("pull", "-q", colleague, "main");
  assert.match(repo.read(PLAN), /status: done/u);
  assert.equal(repo.dirty(), "");
});

test("geçmişte iki dil bir arada: her sürüm temiz açılır, düzenlenen dosya deponun diline döner", async () => {
  const repo = Repo.create({ "deneme_anadizin.sar": ROOT, [PLAN]: english(plan("AAA")), "crooked.sar": english(CROOKED) });
  repo.git("tag", "english");
  repo.write({ [PLAN]: plan("AAA"), "crooked.sar": CROOKED });
  repo.git("commit", "-qam", "turkish");
  for (const view of ["en", "tr"] as const) {
    assert.ok((await install(repo.root, view, OPTIONS)).ok);
    for (const revision of ["english", "main", "english", "main"]) {
      repo.git("checkout", "-q", revision);
      for (const path of [PLAN, "crooked.sar"]) writeFileSync(join(repo.root, path), readFileSync(join(repo.root, path)));
      assert.equal(repo.dirty(), "", `${view} ${revision}`);
    }
    rmSync(join(repo.root, PLAN));
    repo.git("checkout", "--", PLAN);
    assert.equal(repo.read(PLAN), view === "en" ? english(plan("AAA")) : plan("AAA"));
  }
  assert.ok((await install(repo.root, "en", OPTIONS)).ok);
  repo.git("checkout", "-qb", "old", "english");
  repo.edit(PLAN, "status: pending", "status: done");
  repo.git("commit", "-qam", "edit");
  assert.equal(repo.stored(`HEAD:${PLAN}`), plan("AAA").replace("durum: beklemede", "durum: tamamlandı"));
  assert.equal(repo.dirty(), "");
});

test("söz dizimi kırık dosya: dokunulmayan ve okunabilen satırlar Türkçe saklanır, kalan bildirilir, düzelince bütünü döner", async () => {
  const repo = project();
  await repo.toEnglish();
  repo.edit(PLAN, `status: pending, priority: p1, dependsOn: [ AAA-A02 ],`, `status: pending, priority: p1, dependsOn: [ AAA-A02 ,,`);
  repo.edit(PLAN, `task: "İş 1"`, `task: "sağlam değişiklik"`);
  const mine = repo.read(PLAN);
  const commit = repo.try(["commit", "-qam", "broken"]);
  assert.equal(commit.code, 0);
  assert.match(commit.err, /sarmal: is\/plan\/faz\/1\.sar: syntax error/u);
  const stored = repo.stored(`HEAD:${PLAN}`);
  assert.match(stored, /görev: "sağlam değişiklik"/u);
  assert.match(stored, /Adım\( kod: AAA-A03, ad: "Adım 3", durum: beklemede/u);
  assert.equal(repo.change("HEAD~1", "HEAD").length, 4);
  assert.equal(repo.dirty(), "");
  assert.equal(repo.read(PLAN), mine);
  repo.git("checkout", "-q", "HEAD~1");
  repo.git("checkout", "-q", "main");
  assert.equal(repo.read(PLAN), mine);
  repo.edit(PLAN, "AAA-A02 ,,", "AAA-A02 ],");
  repo.git("commit", "-qam", "fixed");
  assert.equal(repo.stored(`HEAD:${PLAN}`), plan("AAA").replace("İş 1", "sağlam değişiklik"));

  // Yeni ve kırık bir dosya: hatadan önceki sözcükler Türkçedir. / A new and broken file: the words before the error are Turkish.
  repo.write({ "new.sar": `Step( id: X, status: done ) {\n  task: "a"\n  acceptance: [ "x" )\n  boundary: "b"\n}\n` });
  repo.git("add", "new.sar");
  assert.equal(repo.stored(":new.sar"), `Adım( kod: X, durum: tamamlandı ) {\n  görev: "a"\n  kabul: [ "x" )\n  boundary: "b"\n}\n`);
  assert.deepEqual(await misplacedFiles(repo.root, OPTIONS), [{ path: "new.sar", kind: "mixed" }]);
});

test("okunamayan şablon ve UTF-8 olmayan dosya olduğu gibi kalır", async () => {
  const template = `Proje( kod: {{KOD}}, ad: "{{AD}}" )\nFaz( kod: X )\n`, latin = Buffer.from([0x41, 0x64, 0xfd, 0x6d, 0x28, 0x29, 0x0a]);
  const repo = project({ "template.sar": template });
  writeFileSync(join(repo.root, "latin.sar"), latin);
  repo.git("add", "-A");
  repo.git("commit", "-qm", "latin");
  await repo.toEnglish();
  for (const path of ["template.sar", "latin.sar"]) rmSync(join(repo.root, path));
  repo.git("checkout", "--", ".");
  assert.equal(repo.read("template.sar"), template);
  assert.deepEqual(readFileSync(join(repo.root, "latin.sar")), latin);
  repo.edit("template.sar", "Faz( kod: X )", "Faz( kod: Y )");
  assert.deepEqual(repo.change(), ["-Faz( kod: X )", "+Faz( kod: Y )"]);
  repo.git("commit", "-qam", "edit");
  assert.equal(repo.dirty(), "");
});

test("mühürlü dosya depodaki hâliyle görünür; mühürlenen İngilizce çalışma dosyası Türkçe saklanır", async () => {
  const repo = project({ "is/@ARSIV@_eski.sar": plan("OLD", 1), "is/@ARSIV@_english.sar": english(plan("ENG", 1)), "is/@SONRA@_x/y.sar": plan("LAT", 1) });
  await repo.toEnglish();
  for (const path of ["is/@ARSIV@_eski.sar", "is/@ARSIV@_english.sar", "is/@SONRA@_x/y.sar"]) rmSync(join(repo.root, path));
  repo.git("checkout", "--", ".");
  assert.equal(repo.read("is/@ARSIV@_eski.sar"), plan("OLD", 1));
  assert.equal(repo.read("is/@ARSIV@_english.sar"), english(plan("ENG", 1)));
  assert.equal(repo.read("is/@SONRA@_x/y.sar"), plan("LAT", 1));
  assert.equal(repo.dirty(), "");
  repo.edit("is/@ARSIV@_english.sar", "status: pending", "status: done");
  repo.git("mv", PLAN, "is/@ARSIV@_1.sar");
  repo.git("mv", "is/@ARSIV@_english.sar", "@ARSIV@_moved.sar");
  repo.edit("is/@ARSIV@_1.sar", "status: pending", "status: done");
  repo.git("add", "-A");
  assert.equal(repo.stored(":is/@ARSIV@_1.sar"), plan("AAA").replace("durum: beklemede", "durum: tamamlandı"));
  repo.git("commit", "-qm", "sealed");
  assert.equal(repo.dirty(), "");
});

test("CRLF satır sonları iki yönde de korunur", async () => {
  const crlf = (text: string): string => text.replaceAll("\n", "\r\n");
  // 1. Depo CRLF saklar. / The repository stores CRLF.
  const first = project({ "win.sar": crlf(plan("WIN")) });
  await first.toEnglish();
  assert.equal(first.read("win.sar"), crlf(english(plan("WIN"))));
  assert.equal(first.dirty(), "");
  first.edit("win.sar", "status: pending", "status: done");
  first.git("commit", "-qam", "edit");
  assert.equal(first.stored("HEAD:win.sar"), crlf(plan("WIN").replace("durum: beklemede", "durum: tamamlandı")));
  // 2. Depo LF saklar, çalışma klasörü CRLF'dir. / The repository stores LF, the working folder is CRLF.
  const second = project();
  second.git("config", "core.autocrlf", "true");
  await second.toEnglish();
  for (const path of [PLAN, "crooked.sar"]) rmSync(join(second.root, path));
  second.git("checkout", "--", ".");
  assert.equal(second.read("crooked.sar"), crlf(english(CROOKED)));
  assert.equal(second.dirty(), "");
  second.edit("crooked.sar", `"üç"`, `"üç buçuk"`);
  second.edit(PLAN, "status: pending", "status: done");
  second.git("commit", "-qam", "edit");
  const spaces = (text: string): string => text.replace(/^( {2}sonuç:) +/mu, "$1 ");   // değişen satırın aralığı yeniden kurulur / the changed line gets new spacing
  assert.equal(spaces(second.stored("HEAD:crooked.sar")), spaces(CROOKED.replace("üç", "üç buçuk")));
  assert.equal(second.stored(`HEAD:${PLAN}`), plan("AAA").replace("durum: beklemede", "durum: tamamlandı"));
  assert.equal(second.dirty(), "");
});
