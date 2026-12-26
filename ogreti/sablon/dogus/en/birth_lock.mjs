#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// birth-lock.mjs — 🚪 BIRTH LOCK (PreToolUse · Write | Edit | Bash)
//   Created by Sarmal on {{DATE}} · root: {{NAME}}
//
//   THE RULE. A new root file (`*_main.sar`) is NOT WRITTEN BY HAND; Sarmal
//   creates it. Editing an existing root file is allowed, because the lock does
//   not protect the content of the file, it protects the ORDER in which a tree
//   is born.
//
//   IT RUNS ON EVERY OPERATING SYSTEM. The hook uses only the built-in modules
//   of Node, and the hook settings call it without a shell (`node <script>`), so
//   it also works on Windows without Git Bash.
//
//   ONLY REAL WRITES COUNT. A command that merely MENTIONS the name of a root
//   file, for example in a sentence that it appends to a document, is not
//   rejected. The lock splits the command into words by the rules of the shell:
//     ① Quoted text is one word and it is DATA; a `>`, a `;`, a `|` or a `touch`
//        inside it writes nothing. An unquoted `->`, however, is the word `-`
//        and a real `>` redirection for the shell, and it writes the file.
//     ② The body of a here-document (the lines after `<<LABEL`) is not a command
//        and is skipped.
//     ③ A write target comes only from a redirection OUTSIDE quotes (`>`, `>>`,
//        `>|`, `&>`, `2>` and the like) and from the file arguments of `tee`,
//        `touch`, `cp`, `mv` and `install`.
//     ④ Regions that carry code are read as commands of their own: `$( )`,
//        backticks, `<( )`, the scripts of `sh -c` and `bash -c` and the
//        arguments of `eval`. A real write cannot hide there.
//     ⑤ An address that cannot be resolved is not guessed: a path with a shell
//        variable or a wildcard PASSES, and so does a relative path whose parent
//        folder does not exist. The lock rejects what it has measured.
//
//   WINDOWS PATHS. On Windows a path with a drive letter (`C:\…`, `C:/…`), a UNC
//   path (`\\server\…`) and the form of Git Bash (`/c/…`) are absolute; a
//   relative path is added to the working folder. On other systems only a path
//   that starts with `/` is absolute.
//
//   IT FAILS SAFELY: when the input cannot be read, the lock steps aside without
//   a word. A gate never stops a tool because of its own fault.
// ═══════════════════════════════════════════════════════════════════════════
import { statSync } from "node:fs";
import { basename, posix, win32 } from "node:path";
import { fileURLToPath } from "node:url";

/** The ending of the name of a root file. */
export const ROOT_SUFFIX = "_main.sar";

/** How many levels of nested code are read at most. */
const DEPTH_LIMIT = 8;

/** Characters that can start an operator. */
const OPERATOR_START = ";&|<>()";
/** Characters that end a plain run of a word. */
const SPECIAL = " \t\n;&|()<>\\'\"$`";
/** Operators from long to short; the first match wins. */
const OPERATORS_3 = ["<<<", "<<-", "&>>"];
const OPERATORS_2 = ["<<", ">>", ">|", ">&", "<&", "<>", "&>", "&&", "||", "|&", ";;"];
/** Redirections that make the next word a WRITE TARGET. */
const OUTPUT = new Set([">", ">>", ">|", "&>", "&>>", ">&", "<>"]);
/** Redirections that take the next word but do not write. */
const INPUT = new Set(["<", "<&", "<<", "<<-", "<<<"]);
/** Reserved words that are skipped before the name of a command. */
const RESERVED = new Set(["!", "{", "}", "if", "then", "else", "elif", "fi", "do", "done", "while", "until"]);
/** Wrappers that carry the real command as an argument. */
const WRAPPERS = new Set(["sudo", "env", "command", "builtin", "exec", "nohup", "time"]);
/** Shells that take a script with `-c`. */
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

/**
 * Finds the WRITE TARGETS of a shell command (pure). The result holds only targets that end like a
 * root file, in the order of their first appearance and without repeats.
 */
export function writeTargets(command) {
  const targets = [];
  const seen = new Set();
  const addTarget = (w) => {
    if (!w.endsWith(ROOT_SUFFIX) || w.includes("\n") || seen.has(w)) return;
    seen.add(w);
    targets.push(w);
  };
  const queue = [[command, 0]];
  for (let q = 0; q < queue.length; q++) {
    const [text, depth] = queue[q];
    if (depth <= DEPTH_LIMIT) readScript(text, depth, queue, addTarget);
  }
  return targets;
}

/** Splits one script into words, walks its commands and puts nested code into the queue. */
function readScript(S, depth, queue, addTarget) {
  const n = S.length;
  const tokens = [];
  const heredocs = [];
  let word = "";
  let isDescriptor = false;

  const slice = (a, b) => (b >= a ? S.slice(a, b + 1) : "");
  const enqueue = (a, b) => { queue.push([slice(a, b), depth + 1]); };
  const nextOf = (k, x) => { while (k < n && S[k] !== x) k++; return k; };
  const backtickEnd = (k) => {
    let j = k;
    while (j < n) {
      if (S[j] === "\\") { j += 2; continue; }
      if (S[j] === "`") return j;
      j++;
    }
    return n;
  };
  const skipDoubleQuotes = (j) => {
    j++;
    while (j < n && S[j] !== "\"") j += S[j] === "\\" ? 2 : 1;
    return j + 1;
  };
  const findClosing = (k, open, close) => {
    let d = 0;
    let j = k;
    while (j < n) {
      const c = S[j];
      if (c === "\\") { j += 2; continue; }
      if (c === "'") { j = nextOf(j + 1, "'") + 1; continue; }
      if (c === "\"") { j = skipDoubleQuotes(j); continue; }
      if (c === "`") { j = backtickEnd(j + 1) + 1; continue; }
      if (c === open) d++;
      else if (c === close) { d--; if (d === 0) return j; }
      j++;
    }
    return n;
  };
  const readOperator = (i) => {
    const u3 = S.slice(i, i + 3);
    if (OPERATORS_3.includes(u3)) return u3;
    const u2 = S.slice(i, i + 2);
    if (OPERATORS_2.includes(u2)) return u2;
    return S[i];
  };
  /** Adds a region that starts with `$(`, `${` or a backtick to the word; nested commands go into the queue. */
  const readExpansion = (k) => {
    if (S[k] === "`") {
      const j = backtickEnd(k + 1);
      enqueue(k + 1, j - 1);
      word += slice(k, j);
      return j + 1;
    }
    if (S[k + 1] === "{") {
      const j = findClosing(k + 1, "{", "}");
      word += slice(k, j);
      return j + 1;
    }
    const j = findClosing(k + 1, "(", ")");
    if (!(k + 2 < n && S[k + 2] === "(")) enqueue(k + 2, j - 1);   // $(( )) is arithmetic, not a command
    word += slice(k, j);
    return j + 1;
  };
  const startsExpansion = (k) => S[k] === "`" || (S[k] === "$" && k + 1 < n && (S[k + 1] === "(" || S[k + 1] === "{"));

  const readDoubleQuotes = (k) => {
    while (k < n) {
      const c = S[k];
      if (c === "\"") return k + 1;
      if (c === "\\") {
        if (k + 1 < n) {
          const d = S[k + 1];
          if (d === "$" || d === "`" || d === "\"" || d === "\\") { word += d; k += 2; continue; }
          if (d === "\n") { k += 2; continue; }
        }
        word += "\\"; k++; continue;
      }
      if (startsExpansion(k)) { k = readExpansion(k); continue; }
      let j = k;
      while (j < n && S[j] !== "\"" && S[j] !== "\\" && S[j] !== "$" && S[j] !== "`") j++;
      if (j === k) { word += c; k++; continue; }
      word += slice(k, j - 1);
      k = j;
    }
    return k;
  };

  const readWord = (i) => {
    word = "";
    isDescriptor = false;
    let digitsOnly = true;   // has the word only unquoted digits so far (as in 2>)?
    while (i < n) {
      const c = S[i];
      if (c === " " || c === "\t" || c === "\n") break;
      if (c === ";" || c === "&" || c === "|" || c === "(" || c === ")") break;
      if (c === "<" || c === ">") {
        if (i + 1 < n && S[i + 1] === "(") {
          const j = findClosing(i + 1, "(", ")");
          enqueue(i + 2, j - 1);
          word += slice(i, j);
          i = j + 1; digitsOnly = false; continue;
        }
        isDescriptor = digitsOnly && word.length > 0;
        break;
      }
      if (c === "\\") {
        if (i + 1 < n) {
          if (S[i + 1] === "\n") { i += 2; continue; }
          word += S[i + 1]; i += 2; digitsOnly = false; continue;
        }
        word += "\\"; i++; digitsOnly = false; continue;
      }
      if (c === "'") {
        const j = nextOf(i + 1, "'");
        word += slice(i + 1, j - 1);
        i = j + 1; digitsOnly = false; continue;
      }
      if (c === "\"") { i = readDoubleQuotes(i + 1); digitsOnly = false; continue; }
      if (startsExpansion(i)) { i = readExpansion(i); digitsOnly = false; continue; }
      if (c === "$") { word += "$"; i++; digitsOnly = false; continue; }
      let j = i;
      while (j < n && !SPECIAL.includes(S[j])) j++;
      const run = slice(i, j - 1);
      if (/[^0-9]/.test(run)) digitsOnly = false;
      word += run;
      i = j;
    }
    return i;
  };

  const skipHeredocs = (i) => {
    for (const [label, stripTabs] of heredocs) {
      while (i < n) {
        let e = i;
        while (e < n && S[e] !== "\n") e++;
        let line = slice(i, e - 1);
        i = e + 1;
        if (stripTabs) line = line.replace(/^\t+/, "");
        if (line === label) break;
      }
    }
    heredocs.length = 0;
    return i;
  };

  // ── split into words ──
  let i = 0;
  while (i < n) {
    const c = S[i];
    if (c === " " || c === "\t") { i++; continue; }
    if (c === "\\" && i + 1 < n && S[i + 1] === "\n") { i += 2; continue; }
    if (c === "\n") {
      tokens.push(["operator", "\n"]);
      i++;
      if (heredocs.length > 0) i = skipHeredocs(i);
      continue;
    }
    if (c === "#") { while (i < n && S[i] !== "\n") i++; continue; }
    if (OPERATOR_START.includes(c) && !((c === "<" || c === ">") && i + 1 < n && S[i + 1] === "(")) {
      const op = readOperator(i);
      i += op.length;
      tokens.push(["operator", op]);
      if (op === "<<" || op === "<<-") {
        while (i < n && (S[i] === " " || S[i] === "\t")) i++;
        if (i < n && S[i] !== "\n" && !OPERATOR_START.includes(S[i])) {
          i = readWord(i);
          heredocs.push([word, op === "<<-"]);
          tokens.push(["word", word]);
        }
      }
      continue;
    }
    i = readWord(i);
    if (!isDescriptor) tokens.push(["word", word]);
  }

  // ── walk the commands ──
  let argv = [];
  const endCommand = () => {
    let b = 0;
    while (b < argv.length) {
      const w = argv[b];
      if (ASSIGNMENT.test(w) || RESERVED.has(w)) { b++; continue; }
      if (WRAPPERS.has(baseName(w))) {
        b++;
        while (b < argv.length && (argv[b].startsWith("-") || ASSIGNMENT.test(argv[b]))) b++;
        continue;
      }
      break;
    }
    if (b >= argv.length) return;
    const name = baseName(argv[b]);
    const args = argv.slice(b + 1);
    if (name === "tee" || name === "touch") {
      for (const w of operands(args)) addTarget(w);
    } else if (name === "cp" || name === "mv" || name === "install") {
      const o = operands(args);
      if (o.length >= 2) addTarget(o[o.length - 1]);
    } else if (SHELLS.has(name)) {
      const j = args.findIndex((w) => /^-[^-]/.test(w) && w.includes("c"));
      if (j >= 0) {
        const script = args.slice(j + 1).find((w) => !w.startsWith("-"));
        if (script !== undefined) queue.push([script, depth + 1]);
      }
    } else if (name === "eval") {
      if (args.length > 0) queue.push([args.join(" "), depth + 1]);
    }
  };
  for (let k = 0; k < tokens.length; k++) {
    const [kind, value] = tokens[k];
    if (kind === "operator") {
      if (OUTPUT.has(value)) {
        if (k + 1 < tokens.length && tokens[k + 1][0] === "word") { addTarget(tokens[k + 1][1]); k++; }
        continue;
      }
      if (INPUT.has(value)) {
        if (k + 1 < tokens.length && tokens[k + 1][0] === "word") k++;
        continue;
      }
      endCommand();
      argv = [];
      continue;
    }
    argv.push(value);
  }
  endCommand();
}

/** The part of a command name after the last slash (`/bin/cp` → `cp`). */
function baseName(w) {
  return w.slice(w.lastIndexOf("/") + 1);
}

/** The arguments that are not options; after `--` everything is an argument. */
function operands(args) {
  const o = [];
  let afterDashes = false;
  for (const w of args) {
    if (!afterDashes && w === "--") { afterDashes = true; continue; }
    if (!afterDashes && w.startsWith("-")) continue;
    o.push(w);
  }
  return o;
}

/** The real disk; tests measure Windows paths with a fake one. */
export const REAL_DISK = {
  isFile: (path) => { try { return statSync(path).isFile(); } catch { return false; } },
  isFolder: (path) => { try { return statSync(path).isDirectory(); } catch { return false; } },
};

/**
 * Finds the first target that must be REJECTED (pure; `disk` gives access to the files). Returns the
 * path for the message, or `undefined` when nothing has to be rejected.
 */
export function pathToReject(targets, cwd, platform = process.platform, disk = REAL_DISK) {
  const windows = platform === "win32";
  for (const raw of targets) {
    if (/[$*?]/.test(raw)) continue;   // ⑤ an address that cannot be resolved is not measured
    let h = raw;
    if (windows) {
      const g = /^\/([A-Za-z])(\/|$)/.exec(h);   // the form of Git Bash: /c/… → C:/…
      if (g) h = `${g[1].toUpperCase()}:/${h.slice(3)}`;
    }
    let t;
    if (windows ? win32.isAbsolute(h) : h.startsWith("/")) {
      t = h;
    } else {
      t = `${cwd}/${h}`;
      if (!disk.isFolder((windows ? win32 : posix).dirname(t))) continue;
    }
    if (disk.isFile(t)) continue;   // editing an existing root file is allowed
    return t;
  }
  return undefined;
}

/** A field of the input as text; a missing field is empty. */
function asText(v) {
  if (v === undefined || v === null || v === false) return "";
  const s = typeof v === "string" ? v : JSON.stringify(v, null, 2);
  return s.replace(/\n+$/u, "");
}

/** Finds the path to reject in the input of the hook; returns `undefined` when the input may pass. */
export function decide(input, defaultCwd, platform = process.platform, disk = REAL_DISK) {
  const g = input !== null && typeof input === "object" ? input : {};
  const tool = asText(g.tool_name);
  const cwd = asText(g.cwd) || defaultCwd;
  const toolInput = g.tool_input !== null && typeof g.tool_input === "object" ? g.tool_input : {};
  let targets;
  if (tool === "Write" || tool === "Edit") {
    // The tool names its path itself, so there is nothing to guess.
    const h = asText(toolInput.file_path);
    if (!h.endsWith(ROOT_SUFFIX) || h.includes("\n")) return undefined;
    targets = [h];
  } else if (tool === "Bash") {
    const command = asText(toolInput.command);
    if (!command.includes(ROOT_SUFFIX)) return undefined;
    targets = writeTargets(command);
  } else {
    return undefined;
  }
  return pathToReject(targets, cwd, platform, disk);
}

/** The output of the hook for a rejection. */
export function denial(path) {
  const output = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: `🚪 Sarmal birth lock: a new root file is not written by hand (${path} does not exist yet). Sarmal creates it together with the rest of the tree. First read the guide with mcp__sarmal__basla{tur}, then call mcp__sarmal__dogus{hedef, tur: project|workspace, proje, lang: en}, then check the result with mcp__sarmal__denetle-proje. Editing an existing root file is allowed.`,
    },
  };
  return `${JSON.stringify(output, null, 2).replace(/\u007f/gu, "\\u007f")}\n`;
}

/**
 * The `$PWD` of the shell: the value in the environment when it points to this folder (a path with
 * symbolic links stays as it is), otherwise the physical working folder.
 */
export function shellPwd() {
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
  let text = "";
  try {
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) text += chunk;
  } catch {
    return;
  }
  let input;
  try { input = JSON.parse(text); } catch { return; }
  const path = decide(input, shellPwd());
  if (path !== undefined) process.stdout.write(denial(path));
}

/** Does this script run as a hook, or was it loaded by a test? */
function isMainModule() {
  const arg = process.argv[1];
  if (arg === undefined) return false;
  return basename(arg).toLowerCase() === basename(fileURLToPath(import.meta.url)).toLowerCase();
}

if (isMainModule()) await main();
