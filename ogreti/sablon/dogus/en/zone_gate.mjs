#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// zone-gate.mjs — 🚧 ZONE GATE (PreToolUse · Write | Edit)
//   Created by Sarmal on {{DATE}} · root: {{NAME}}
//
//   THE RULE. An agent writes only inside its own zone. The zone table lives in
//   the law of this building and nowhere else: a card (an Agent node) lists the
//   rules it applies, a rule inside a Mechanism names one library with its
//   `scope`, and the folder of that library is the wall. This hook holds no
//   list of folders. It asks the engine, and the engine reads the table.
//
//   WHO IS WRITING. The runner tells the hook the name of the subagent that
//   makes the call. A call without a name is the main session, and the main
//   session counts as the lead: the card with the kind `apex`.
//
//   IT STOPS ONLY WHEN IT IS SURE. A card that is known and writes into the
//   zone of another role is stopped (exit code 2), and the message names the
//   rule that holds. When the agent has no card, when the building has no lead
//   card or when the input cannot be read, the write goes on: the gate says so
//   and adds one line to .sarmal/zone-gate.log. A root without zone rules is
//   never held.
//
//   WHAT IT DOES NOT HOLD. A change made by a person, a file written by a shell
//   command, and the list of files of one task order. Those belong to the audit.
//
//   THE ENGINE. Its address is PORTABLE: it comes from the environment variable
//   {{ROOT_VARIABLE}} and has no default. A missing engine does not stop the write;
//   the gate says in one line that it could not run and shows the repair.
// ═══════════════════════════════════════════════════════════════════════════
import { appendFileSync, mkdirSync, statSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** The portable address of the engine; `${VARIABLE}` is resolved when the hook runs. */
const ENGINE_TEMPLATE = "{{ENGINE}}";
/** The environment variable that holds the root of the Sarmal installation. */
const ROOT_VARIABLE = "{{ROOT_VARIABLE}}";
/** The record of the writes that the gate let through without knowing the writer. */
const LOG = ".sarmal/zone-gate.log";

/** Resolves the path of the engine; a variable that is not set becomes empty, as in a shell. */
export function enginePath(environment = process.env) {
  return ENGINE_TEMPLATE.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/gu, (_, name) => environment[name] ?? "");
}

/** The one line for a missing engine; the repair is written for the operating system. */
export function missingEngineText(root, engine, platform = process.platform) {
  const repair = platform === "win32"
    ? `(on Windows: setx ${ROOT_VARIABLE} "<root of the Sarmal installation>")`
    : `(in your shell profile: export ${ROOT_VARIABLE}=<root of the Sarmal installation>)`;
  return `🚧⚠️ Sarmal zone gate · ${root} · THE GATE DID NOT RUN: the engine was not found (${engine}). To repair this, set the environment variable ${ROOT_VARIABLE} to the root of the Sarmal installation ${repair} and open the session again.`;
}

/** A field of the input as text; a missing field is empty. */
function asText(v) {
  if (v === undefined || v === null || v === false) return "";
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** The output that gives the agent a piece of information without stopping the call. */
function information(text) {
  return `${JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: text } }, null, 2)}\n`;
}

/** Asks the engine for the verdict on one write; an answer that cannot be read is undefined. */
function askEngine(engine, root, path, agent) {
  const args = [engine, "zone", root, "--path", path, ...(agent ? ["--agent", agent] : []), "--lang", "en"];
  const run = spawnSync(process.execPath, args, { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "en" } });
  if (run.status !== 0) return undefined;
  const line = run.stdout.trim().split("\n").filter((s) => s.startsWith("{")).pop();
  if (line === undefined) return undefined;
  try { return JSON.parse(line); } catch { return undefined; }
}

/** Adds one line to the record; a record that cannot be written never stops the gate. */
function record(root, line) {
  try {
    mkdirSync(join(root, ".sarmal"), { recursive: true });
    appendFileSync(join(root, LOG), `${line}\n`, "utf8");
  } catch { /* the record is a help, not a condition */ }
}

/** The decision of the gate: what the hook prints and its exit code. */
export function gate(input, root, environment = process.env, platform = process.platform, ask = askEngine, now = new Date()) {
  const silent = { stdout: "", stderr: "", code: 0 };
  const g = input !== null && typeof input === "object" ? input : {};
  const tool = asText(g.tool_name);
  if (tool !== "Write" && tool !== "Edit") return silent;
  const toolInput = g.tool_input !== null && typeof g.tool_input === "object" ? g.tool_input : {};
  const written = asText(toolInput.file_path).trim();
  if (!written) return silent;
  const path = isAbsolute(written) ? written : resolve(asText(g.cwd) || root, written);
  // A write outside this root is not the business of this gate.
  const inside = relative(root, path);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return silent;

  const engine = enginePath(environment);
  let engineExists = false;
  try { engineExists = statSync(engine).isFile(); } catch { engineExists = false; }
  if (!engineExists) return { stdout: information(missingEngineText(root, engine, platform)), stderr: "", code: 0 };

  const agent = asText(g.agent_type).trim();
  const verdict = ask(engine, root, path, agent);
  if (verdict === undefined || typeof verdict.verdict !== "string") {
    return { stdout: information(`🚧⚠️ Sarmal zone gate · ${root} · the engine gave no verdict for ${inside}; the write was not stopped.`), stderr: "", code: 0 };
  }
  if (verdict.verdict === "forbidden") {
    return { stdout: "", stderr: `✖ Sarmal zone gate · ${root} · ${asText(verdict.message)}\n`, code: 2 };
  }
  if (verdict.verdict === "unknown") {
    record(root, `${now.toISOString()} · ${agent || "main session"} · ${inside} · ${asText(verdict.library)} · ${(Array.isArray(verdict.rules) ? verdict.rules : []).join(", ")}`);
    return { stdout: information(`🚧⚠️ Sarmal zone gate · ${root} · ${asText(verdict.message)} (${LOG})`), stderr: "", code: 0 };
  }
  return silent;
}

async function main() {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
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
