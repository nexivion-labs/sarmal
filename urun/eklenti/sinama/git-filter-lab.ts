// git-filter-lab.ts — git süzgeci sınamalarının ortak zemini / shared ground of the git filter tests
//   Her sınama geçici bir klasörde gerçek git ile koşar. / Every test runs real git in a temporary folder.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { install, refreshIndex } from "../src/git-filter.ts";
import type { FilterOptions } from "../src/git-filter.ts";

export const LAB = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-git-filter-")));
process.on("exit", () => rmSync(LAB, { recursive: true, force: true }));

const PROGRAM = join(LAB, "git-filter-program.js");
await esbuild.build({
  entryPoints: [fileURLToPath(new URL("../src/git-filter-program.ts", import.meta.url))], outfile: PROGRAM,
  bundle: true, format: "cjs", platform: "node", target: "node18", logLevel: "error", define: { SARMAL_FILTER_PROGRAM: "true" },
});
export const OPTIONS: FilterOptions = { program: PROGRAM, runtimes: [process.execPath] };

// Makinenin kendi git ayarı ölçümü değiştirmesin. / The git settings of this machine must not change the measurement.
const HOME = join(LAB, "home");
mkdirSync(HOME);
writeFileSync(join(HOME, ".gitconfig"), "[user]\n\tname = Tester\n\temail = tester@example.invalid\n[init]\n\tdefaultBranch = main\n[core]\n\teditor = true\n[advice]\n\tdetachedHead = false\n");
for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];
Object.assign(process.env, { HOME, XDG_CONFIG_HOME: join(HOME, ".config"), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(HOME, ".gitconfig") });

export interface Outcome { code: number; out: string; err: string }

let count = 0;
export class Repo {
  readonly root: string;
  constructor(root = join(LAB, `repo-${++count}`)) { this.root = root; mkdirSync(root, { recursive: true }); }
  static create(files: Record<string, string>): Repo {
    const repo = new Repo();
    repo.git("init", "-q");
    repo.write(files);
    repo.git("add", "-A");
    repo.git("commit", "-qm", "base");
    return repo;
  }
  write(files: Record<string, string>): void {
    for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(this.root, path)), { recursive: true }); writeFileSync(join(this.root, path), text); }
  }
  read(path: string): string { return readFileSync(join(this.root, path), "utf8"); }
  /** Dosyada bir metni değiştirir; metin yoksa sınama durur. / Replaces a text in a file; the test stops when it is not there. */
  edit(path: string, from: string, to: string): void {
    const text = this.read(path);
    if (!text.includes(from)) throw new Error(`"${from}" is not in ${path}:\n${text}`);
    this.write({ [path]: text.replace(from, () => to) });
  }
  try(args: string[], input = "", env: Record<string, string> = {}): Outcome {
    const r = spawnSync("git", args, { cwd: this.root, input, encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, ...env } });
    return { code: r.status ?? -1, out: r.stdout, err: r.stderr };
  }
  git(...args: string[]): string {
    const r = this.try(args);
    if (r.code !== 0) throw new Error(`git ${args.join(" ")} (${r.code})\n${r.out}\n${r.err}`);
    return r.out;
  }
  stored(name: string): string { return execFileSync("git", ["cat-file", "blob", name], { cwd: this.root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  /** `git status` boş mu; değilse gösterir. / The output of `git status`. */
  dirty(): string { return this.git("status", "--short"); }
  /** Depo dilindeki farkın eklenen ve silinen satırları. / Added and removed lines of the diff in the repository language. */
  change(...args: string[]): string[] {
    return this.git("diff", "--no-textconv", "-U0", ...args).split("\n").filter((l) => /^[-+](?![-+]{2} )/u.test(l));
  }
  /** Eklentinin geçişte yaptığı: süzgeci kur, dosyaları çevir, sahneyi tazele. / What the extension does: install, convert the files, refresh the index. */
  async toEnglish(options: FilterOptions = {}): Promise<void> {
    const result = await install(this.root, "en", { ...OPTIONS, ...options });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    const inside = options.folder ? `${options.folder}/` : "";
    for (const path of this.git("ls-files", "-z").split("\0")) {
      if (!path.endsWith(".sar") || !path.startsWith(inside) || /@(ARSIV|SONRA)@/u.test(path)) continue;
      const result = translateText(this.read(path), "en");
      if (!result.error) this.write({ [path]: result.text });
    }
    await refreshIndex(this.root, undefined, OPTIONS);
  }
}

export const english = (text: string): string => { const r = translateText(text, "en"); if (r.error) throw r.error; return r.text; };

export const ROOT = `Proje( kod: PRJ-DENEME, ad: "Deneme", ne: "Süzgeç sınaması", durum: geliştirmede )\n`;

/** Bir plan dosyası; hizalı alanlar, yorumlar, belge ve metin içinde anahtar sözcük taşır. / A plan with aligned fields, comments, a document and keywords inside texts. */
export function plan(id: string, steps = 4): string {
  const step = (n: number): string => `      Adım( kod: ${id}-A0${n}, ad: "Adım ${n}", durum: beklemede, öncelik: p1,${n > 1 ? ` bağımlı: [ ${id}-A0${n - 1} ],` : ""}
        ne: "Metin içindeki durum: ve Step( sözcükleri değişmez" ) {   // yorumdaki Adım değişmez
        görev: "İş ${n}"
        kabul: [
          "Ölçüt ${n}"
        ]
        sınır: "Dokunma ${n}"
      }
`;
  return `-->|
# Belge
Adım( kod: ÖRNEK, durum: tamamlandı )
|<--
Faz( kod: FAZ-${id}, ad: "Faz ${id}", ne: "Deneme" ) {
  Blok( kod: BLK-${id}, ad: "Blok", ne: "Deneme" ) {
    Katman( kod: KTM-${id}, ad: "Katman", ne: "Deneme" ) {
${Array.from({ length: steps }, (_, i) => step(i + 1)).join("\n")}    }
  }
}
`;
}

/** Çeviriden birebir dönmeyen dosya: iki dilde farklı uzunlukta adlar elle, eğri hizalanmış. / A file whose translation does not return exactly: columns aligned by hand and crooked. */
export const CROOKED = `Karar( kod: KRR-1, ad: "Eğri", durum: kilitli ) {
  ne:       "bir"
  neden:    "iki"
  sonuç:  "üç"
  kapsam:   "dört"
  özet:       "beş"
}
`;

export function executable(path: string, text: string): string { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); chmodSync(path, 0o755); return path; }

/** Depodaki `.sar` metinlerinin hiçbiri İngilizce değil. / No stored `.sar` text is English. */
export function assertTurkishHistory(repo: Repo, revision = "HEAD"): void {
  for (const path of repo.git("ls-tree", "-r", "--name-only", "-z", revision).split("\0").filter((p) => p.endsWith(".sar"))) {
    assert.doesNotMatch(repo.stored(`${revision}:${path}`), /\b(Step|Phase|Decision|Project)\( id:|\bstatus: (pending|done)/u, `${revision}:${path}`);
  }
}
