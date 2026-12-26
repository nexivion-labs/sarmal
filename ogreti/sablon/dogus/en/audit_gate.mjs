#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// audit-gate.mjs — 🚪 AUDIT GATE (PostToolUse · Write | Edit | Bash)
//   Created by Sarmal on {{DATE}} · root: {{NAME}}
//
//   THE RULE. After a `.sar` file has been touched, the audit runs because of
//   this HOOK and not because somebody remembers it. With errors the output is
//   FORCED back to the agent (exit code 2), and the agent does not write a second
//   source file while there are errors; warnings and a clean result come back as
//   information. A gate that can be skipped is skipped, however often the
//   instructions ask for it.
//
//   IT RUNS ON EVERY OPERATING SYSTEM. The hook uses only the built-in modules
//   of Node and needs no `jq`, `find` or `grep`. The hook settings call it without
//   a shell, so it also works on Windows without Git Bash.
//
//   THE ROOT. The audit runs in this root, which CLAUDE_PROJECT_DIR names, so the
//   current folder of the agent can never lead to the audit of a wrong tree. The
//   address of the engine is PORTABLE: it comes from the environment variable
//   {{ROOT_VARIABLE}} and has no default, because a default would hide the fault
//   and could silently connect you to the wrong installation.
//
//   IT FAILS SAFELY: when the input cannot be read, the gate steps aside without
//   a word. A missing ENGINE is different, because that link belongs to Sarmal
//   itself: the gate says so in one line and shows the repair.
// ═══════════════════════════════════════════════════════════════════════════
import { closeSync, lstatSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** The portable address of the engine; `${VARIABLE}` is resolved when the hook runs. */
const ENGINE_TEMPLATE = "{{ENGINE}}";
/** The environment variable that holds the root of the Sarmal installation. */
const ROOT_VARIABLE = "{{ROOT_VARIABLE}}";
/** The window of "just now": files younger than two minutes. */
const WINDOW_MS = 120_000;
/** How many levels of folders are searched. */
const DEPTH = 8;
/** The summary line of the audit, in whatever language the reader has chosen: two counts, or a clean result. */
const SUMMARY = /^(?:── [^·]*: \d+ \S+ · \d+ \S+ ──|🟡 |✅ )/u;
const COUNTS = /^── [^·]*: \d+ \S+ · \d+ \S+ ──/u;

/** Resolves the path of the engine; a variable that is not set becomes empty, as in a shell. */
export function enginePath(environment = process.env) {
  return ENGINE_TEMPLATE.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/gu, (_, name) => environment[name] ?? "");
}

/** The one line for a missing engine; the repair is written for the operating system. */
export function missingEngineText(root, engine, platform = process.platform) {
  const repair = platform === "win32"
    ? `(on Windows: setx ${ROOT_VARIABLE} "<root of the Sarmal installation>")`
    : `(in your shell profile: export ${ROOT_VARIABLE}=<root of the Sarmal installation>)`;
  return `🚪⚠️ Sarmal audit gate · ${root} · THE AUDIT DID NOT RUN: the engine was not found (${engine}). To repair this, set the environment variable ${ROOT_VARIABLE} to the root of the Sarmal installation ${repair} and open the session again.`;
}

/**
 * Finds the entries below the root whose name matches `pattern` and that pass `accept(state, now)`.
 * Folders named node_modules and .git are left out and symbolic links are not followed. The paths are
 * relative to the root and use forward slashes.
 */
export function findEntries(root, pattern, accept, now = Date.now()) {
  const found = [];
  const visit = (folder, relative, depth) => {
    let entries;
    try { entries = readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const path = relative ? `${relative}/${entry.name}` : entry.name;
      if (pattern.test(entry.name)) {
        try { if (accept(lstatSync(join(root, path)), now)) found.push(path); } catch { /* an unreadable entry does not count */ }
      }
      if (entry.isDirectory() && depth + 1 < DEPTH) visit(join(root, path), path, depth + 1);
    }
  };
  visit(root, "", 0);
  return found;
}

/** Was the content or the state of a `.sar` file changed just now? (for a touch through Bash) */
export function anyRecentChange(root, now = Date.now()) {
  return findEntries(root, /\.sar$/su, (s, t) => t - s.mtimeMs < WINDOW_MS || t - s.ctimeMs < WINDOW_MS, now).length > 0;
}

/** The files that received a seal in their name just now. */
export function newSeals(root, now = Date.now()) {
  return findEntries(root, /^@.*@_.*\.sar$/su, (s, t) => t - s.ctimeMs < WINDOW_MS, now).sort().slice(0, 8);
}

/** A field of the input as text; a missing field is empty. */
function asText(v) {
  if (v === undefined || v === null || v === false) return "";
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** The output that gives the agent a piece of information. */
function information(text) {
  return `${JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: text } }, null, 2)}\n`;
}

/** Runs the engine; its two output streams are joined in one file, in their real order. */
function runAudit(engine, root) {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-gate-"));
  try {
    const file = join(folder, "log");
    const fd = openSync(file, "w");
    let status;
    try {
      status = spawnSync(process.execPath, [engine, "check", root], { stdio: ["ignore", fd, fd] }).status;
    } finally {
      closeSync(fd);
    }
    return { passed: status === 0, text: readFileSync(file, "utf8") };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The decision of the gate: what the hook prints and its exit code. */
export function gate(input, root, environment = process.env, platform = process.platform) {
  const silent = { stdout: "", stderr: "", code: 0 };
  const g = input !== null && typeof input === "object" ? input : {};
  const tool = asText(g.tool_name);
  const toolInput = g.tool_input !== null && typeof g.tool_input === "object" ? g.tool_input : {};

  // The gate wakes up only when a source file was REALLY touched. Write and Edit
  // name their target. For Bash it looks for a `.sar` file that changed in the last
  // two minutes, because it does not matter which shell command did the writing.
  // The state time is read too: renaming a file leaves its modification time alone.
  if (tool === "Write" || tool === "Edit") {
    if (!asText(toolInput.file_path).trimEnd().endsWith(".sar")) return silent;
  } else if (tool === "Bash") {
    if (!asText(toolInput.command).includes(".sar")) return silent;
    if (!anyRecentChange(root)) return silent;
  } else {
    return silent;
  }

  // WITHOUT THE ENGINE THE GATE DOES NOT STAY SILENT. It does not block either
  // (exit code 0): there is no error in the source, only the audit could not run.
  const engine = enginePath(environment);
  let engineExists = false;
  try { engineExists = statSync(engine).isFile(); } catch { engineExists = false; }
  if (!engineExists) return { stdout: information(missingEngineText(root, engine, platform)), stderr: "", code: 0 };

  // A NEW SEAL IS A VISIBLE EVENT. A seal is legitimate and does not stop the
  // gate, but it never passes without being mentioned.
  const seals = newSeals(root);
  const sealed = seals.length > 0 ? ` · 📛 new seal: ${seals.join(" ")}` : "";

  const { passed, text } = runAudit(engine, root);
  const lines = text.split("\n");
  if (passed) {
    const summary = lines.find((s) => SUMMARY.test(s));
    return { stdout: information(`🚪✅ Sarmal audit gate · ${root} · ${summary || "the audit is clean"}${sealed}`), stderr: "", code: 0 };
  }
  let message = `✖ Sarmal audit gate · ${root} · THE AUDIT FOUND ERRORS. Do not write another source file, fix these first:${sealed}\n`;
  for (const s of lines.filter((x) => x.startsWith("✖")).slice(0, 12)) message += `${s}\n`;
  const counts = lines.find((s) => COUNTS.test(s));
  if (counts !== undefined) message += `${counts}\n`;
  return { stdout: "", stderr: message, code: 2 };
}

/**
 * The `$PWD` of the shell: the value in the environment when it points to this folder (a path with
 * symbolic links stays as it is), otherwise the physical working folder.
 */
function shellPwd() {
  const physical = process.cwd();
  const given = process.env.PWD;
  if (given && given.startsWith("/")) {
    try {
      const a = statSync(given);
      const b = statSync(physical);
      if (a.dev === b.dev && a.ino === b.ino) return given;
    } catch { /* PWD is not valid: use the physical folder */ }
  }
  return physical;
}

async function main() {
  const root = process.env.CLAUDE_PROJECT_DIR || shellPwd();
  let text = "";
  try {
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) text += chunk;
  } catch {
    return;
  }
  let input;
  try { input = JSON.parse(text); } catch { input = {}; }
  const result = gate(input, root);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

/** Does this script run as a hook, or was it loaded by a test? */
function isMainModule() {
  const arg = process.argv[1];
  if (arg === undefined) return false;
  return basename(arg).toLowerCase() === basename(fileURLToPath(import.meta.url)).toLowerCase();
}

if (isMainModule()) await main();
