// ═══════════════════════════════════════════════════════════════════════════
// birth-english-audit.test.ts — ✅ İngilizce doğan ağaç temizdir / a tree born in English is clean (IKD-DIL-A06)
//
//   Doğan proje, doğan çalışma alanı ve kopyalanan kök şablonları denetimden sıfır hata ve sıfır uyarıyla geçer.
//   A new project, a new workspace and the copied root templates pass the audit with zero errors and zero warnings.
// ═══════════════════════════════════════════════════════════════════════════
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dogusYaz } from "../src/dogus.ts";
import { sablonMetni } from "../src/sablon.ts";
import { DATE, findings } from "./birth-fixture.ts";

const ENGINE = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url));
const base = realpathSync(mkdtempSync(join(tmpdir(), "sarmal-birth-audit-")));
after(() => rmSync(base, { recursive: true, force: true }));
let count = 0;
const newFolder = (): string => { const d = join(base, `t${++count}`); mkdirSync(d); return d; };

test("an English project and an English workspace pass the audit with zero errors and zero warnings", () => {
  for (const kind of ["proje", "calisma-alani"] as const) {
    const root = newFolder();
    dogusYaz(root, "INVOICE App", DATE, kind, undefined, "en");
    assert.deepEqual(findings(root), [], kind);
  }
});

test("the project and workspace templates pass the audit when they are copied and their folders are created", () => {
  for (const kind of ["project", "workspace"]) {
    const root = newFolder(), main = join(root, "example_main.sar");
    writeFileSync(main, sablonMetni(kind, "en")!.sablon);
    const s = spawnSync(process.execPath, [ENGINE, main, "--iskelet", root], { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "en" } });
    assert.equal(s.status, 0, s.stderr);
    assert.deepEqual(findings(root), [], kind);
  }
});
