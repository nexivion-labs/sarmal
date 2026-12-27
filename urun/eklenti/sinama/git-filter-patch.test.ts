// ═══════════════════════════════════════════════════════════════════════════
// git-filter-patch.test.ts — yama ve arşiv deponun metnini taşır / patches and archives hold the text of the repository
//
//   Git yamayı saklanan metne uygular; bu yüzden `git diff` çıktısı deponun dilindedir. Eski sürümü okuyup gösteren
//   editör ise kullanıcının dilini görür. Gerçek git ile koşar.
//   Git applies a patch to the stored text, so the output of `git diff` is in the language of the repository. An editor
//   that reads an old version to show it gets the language of the user. Runs real git.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isArchive } from "../src/git-filter-program.ts";
import { CROOKED, LAB, plan, Repo, ROOT } from "./git-filter-lab.ts";

const PLAN = "is/plan.sar", CROOKED_FILE = "is/crooked.sar";
/** Aynı görünen iki sürüm: yalnız Türkçe metnin boşlukları ya da sözcük dili ayrışır. / Two versions that look the same in English: they differ only in spaces or in the language of a word. */
const MIXED = `Adım( kod: X-1, status: pending, ne: "bir" )\n`, PURE = `Adım( kod: X-1, durum: beklemede, ne: "bir" )\n`;

async function translated(extra: Record<string, string> = {}): Promise<Repo> {
  const repo = Repo.create({ "a_anadizin.sar": ROOT, [PLAN]: plan("P1"), [CROOKED_FILE]: CROOKED, "is/mixed.sar": MIXED, "is/broken.sar": `Adım( kod: B-1, durum: beklemede\n`, "notes.txt": "x\n", ...extra });
  repo.edit(PLAN, `"Faz P1"`, `"Faz iki"`);
  repo.write({ "is/mixed.sar": PURE });
  repo.git("commit", "-qam", "second");
  await repo.toEnglish();
  assert.equal(repo.dirty(), "");
  return repo;
}
/** Her komutun çıktısı, dönüştürme kapalıyken verdiğiyle aynıdır. / Every command gives what it gives with the conversion switched off. */
function assertStored(repo: Repo, commands: readonly (readonly string[])[]): void {
  for (const [command, ...rest] of commands) {
    const shown = repo.git(command!, ...rest);
    assert.equal(shown, repo.git(command!, "--no-textconv", ...rest), [command, ...rest].join(" "));
    assert.match(shown, /^\+/mu, `${command} ${rest.join(" ")}: a patch without a change proves nothing`);
  }
  assert.ok(!existsSync(join(repo.root, ".git/sarmal/shown")), "the notes of a command go with it");
}

test("yamalar her yolda deponun metnidir: çalışma dosyası, sahne, geçmiş, yeni, silinmiş, kırık ve karışık dosya", async () => {
  const repo = await translated();
  assertStored(repo, [["show"], ["log", "-p"], ["diff", "HEAD~1", "HEAD"], ["diff", "HEAD~1"]]);
  repo.edit(PLAN, "status: pending", "status: done");
  repo.edit(CROOKED_FILE, `"dört"`, `"beş"`);
  repo.edit("is/broken.sar", "B-1", "B-2");
  assertStored(repo, [["diff"], ["diff", "HEAD"], ["diff", "HEAD~1"], ["diff", "-U0", "--", PLAN]]);
  repo.write({ "is/new.sar": `Step( id: N-1, status: pending, what: "yeni" )\n` });
  repo.git("rm", "-q", "is/mixed.sar");
  repo.git("add", "-A");
  repo.edit(PLAN, `"İş 2"`, `"İş iki"`);
  assertStored(repo, [["diff", "--cached"], ["diff"], ["diff", "HEAD"], ["diff", "HEAD~1"]]);
  repo.git("commit", "-qam", "third");
  assertStored(repo, [["show"], ["log", "-p"], ["log", "-p", "--reverse"]]);
});

test("satır sonlarını git'in çevirdiği depoda ve ek çalışma ağacında da yama deponun metnidir", async () => {
  const repo = await translated();
  repo.git("config", "core.autocrlf", "true");
  repo.git("rm", "-rq", "--cached", ".");
  repo.git("reset", "-q", "--hard");
  assert.match(repo.read(PLAN), /\r\n/u);
  repo.edit(PLAN, "status: pending", "status: done");
  assertStored(repo, [["diff"], ["show"], ["diff", "HEAD~1"]]);
  repo.git("config", "core.autocrlf", "false");
  repo.git("worktree", "add", "-q", `${repo.root}-tree`);
  const tree = new Repo(`${repo.root}-tree`);
  tree.edit(PLAN, "status: pending", "status: done");
  assert.equal(tree.git("diff"), tree.git("diff", "--no-textconv"));
  assert.match(tree.git("diff"), /^\+ +Adım\(.*durum: tamamlandı/mu);
});

test("'git diff' yaması kullanıcının kendi klasörüne ve başkasının kopyasına uygulanır", async () => {
  const repo = await translated(), patch = `${repo.root}.patch`;
  repo.edit(PLAN, "status: pending", "status: done");
  const edited = repo.read(PLAN);
  repo.git("diff", `--output=${patch}`);
  repo.git("checkout", "--", ".");
  repo.git("apply", patch);
  assert.equal(repo.read(PLAN), edited);
  const other = `${repo.root}-colleague`;
  repo.git("clone", "-q", repo.root, other);
  const colleague = new Repo(other);
  colleague.git("apply", patch);
  assert.match(colleague.read(PLAN), /durum: tamamlandı/u);
});

test("bir bölümü sahnelenmiş dosyada lint-staged'in adımları geçer ve düzenleme yerinde kalır", async () => {
  const repo = await translated(), patch = `${repo.root}.patch`;
  repo.edit(PLAN, `"Faz iki"`, `"Faz üç"`);
  repo.git("add", "-A");
  repo.edit(PLAN, `"Adım 4"`, `"Adım dört"`);
  const edited = repo.read(PLAN);
  // lint-staged 16: gitWorkflow.js
  repo.git("diff", "--binary", "--unified=0", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/", "--patch", "--submodule=short", `--output=${patch}`, "--", PLAN);
  repo.git("checkout", "--force", "--", PLAN);
  assert.ok(!repo.read(PLAN).includes("Adım dört"));
  repo.git("apply", "-v", "--whitespace=nowarn", "--recount", "--unidiff-zero", patch);
  assert.equal(repo.read(PLAN), edited);
  assert.equal(repo.dirty(), `MM ${PLAN}\n`);
});

test("eski sürümü isteyen editör kullanıcının dilini okur; farkı isteyen VS Code ise deponunkini", async () => {
  const repo = await translated();
  const asEditor = (...args: string[]): string => repo.try(args, "", { VSCODE_GIT_COMMAND: args[0]! }).out;
  assert.equal(asEditor("show", "--textconv", `HEAD:${PLAN}`), repo.read(PLAN));
  assert.equal(repo.git("show", "--textconv", `HEAD:${PLAN}`), repo.read(PLAN));
  repo.edit(PLAN, "status: pending", "status: done");
  repo.write({ "is/new.sar": `Step( id: N-1, status: pending, what: "yeni" )\n` });
  repo.git("add", "-N", "is/new.sar");
  assert.equal(asEditor("diff"), repo.git("diff", "--no-textconv"));
  // Açıkça istenen görünümün iki yanı da kullanıcının dilindedir. / A view asked for by name is in the user's language on both sides.
  const lines = repo.git("diff", "--textconv", "-U0").split("\n").filter((l) => /^[-+] *\S+\(/u.test(l));
  assert.equal(lines.length, 3);
  for (const line of lines) assert.match(line, /Step\( id:/u);
});

test("'git archive' deponun metnini verir; aynı süzgeç geri yazılan dosyayı kullanıcının dilinde bırakır", { skip: process.platform === "win32" }, async () => {
  const repo = await translated(), shown = repo.read(PLAN), out = join(LAB, "archive");
  new Repo(out);
  for (const args of [["archive", "--format=tar", "HEAD"], ["-c", "core.quotepath=false", "archive", "HEAD", "is"]]) {
    repo.git(...args.slice(0, args.indexOf("archive") + 1), `--output=${out}/a.tar`, ...args.slice(args.indexOf("archive") + 1));
    repo.git("-C", out, "-c", "alias.untar=!tar -xf a.tar", "untar");
    assert.equal(new Repo(out).read(PLAN), repo.stored(`HEAD:${PLAN}`));
  }
  assert.ok(readdirSync(out).includes("is"));
  repo.write({ [PLAN]: "" });
  repo.git("checkout", "--", ".");
  assert.equal(repo.read(PLAN), shown);
});

test("yalnız gerçek arşiv komutu arşiv sayılır", () => {
  const is = (line: string): boolean => isArchive(line.split(" "));
  for (const line of ["git archive HEAD", "/usr/bin/git -C /a/b archive --format=zip main", "git --git-dir=/x/.git -c a.b=c archive v1", "git-upload-archive /x", "git upload-archive--writer /x"]) assert.ok(is(line), line);
  for (const line of ["git checkout archive", "git -C /x/archive log", "git -C /my archive checkout main", "git log archive", "git -C archive status", "git", ""]) assert.ok(!is(line), line);
});
