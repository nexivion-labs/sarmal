#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// bolge-kapisi.mjs — 🚧 YAZMA BÖLGESİ KAPISI (PreToolUse · Write | Edit)
//   Doğuş paketi üretti: {{TARIH}} · kök: {{AD}}
//
//   KURAL. Bir ajan yalnız kendi bölgesine yazar. Bölge tablosu bu binanın
//   yasasında yaşar ve başka hiçbir yerde yazılmaz: kart (bir Etmen düğümü)
//   uyguladığı kuralları sayar, bir Mekanizmanın içindeki kural `kapsam`
//   alanıyla tek bir kitaplığı gösterir ve o kitaplığın klasörü duvardır. Bu
//   kanca klasör listesi taşımaz; motora sorar, tabloyu motor okur.
//
//   KİM YAZIYOR. Yürütücü, çağrıyı yapan alt ajanın adını kancaya verir. Adı
//   olmayan çağrı ana oturumdur ve ana oturum lider sayılır: türü `apex` olan kart.
//
//   YALNIZ EMİN OLDUĞUNDA DURDURUR. Kartı bilinen bir ajan başka bir rolün
//   bölgesine yazarsa yazım durdurulur (çıkış kodu 2) ve ileti tutan kuralı
//   adıyla söyler. Ajanın kartı yoksa, binada lider kartı yoksa ya da girdi
//   okunamıyorsa yazım sürer: kapı bunu söyler ve .sarmal/bolge-kapisi.log
//   dosyasına bir satır yazar. Bölge kuralı olmayan kök hiç tutulmaz.
//
//   NEYİ TUTMAZ. Bir insanın elle yaptığı değişikliği, kabuk komutuyla yazılan
//   dosyayı ve bir görev emrinin dosya listesini. Bunlar denetimin işidir.
//
//   MOTOR. Adresi TAŞINABİLİRDİR: {{KOKDEGISKENI}} ortam değişkeninden okunur ve
//   varsayılanı yoktur. Motor bulunamazsa yazım durdurulmaz; kapı koşamadığını
//   tek satırla söyler ve onarımı gösterir.
// ═══════════════════════════════════════════════════════════════════════════
import { appendFileSync, mkdirSync, statSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Motorun taşınabilir adresi; `${DEĞİŞKEN}` kanca koşarken çözülür. */
const ENGINE_TEMPLATE = "{{MOTOR}}";
/** Sarmal kurulumunun kökünü taşıyan ortam değişkeni. */
const ROOT_VARIABLE = "{{KOKDEGISKENI}}";
/** Kapının yazanı tanımadan geçirdiği yazımların kaydı. */
const LOG = ".sarmal/bolge-kapisi.log";

/** Motorun yolunu çözer; tanımsız değişken kabuktaki gibi boşa açılır. */
export function enginePath(environment = process.env) {
  return ENGINE_TEMPLATE.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/gu, (_, name) => environment[name] ?? "");
}

/** Motor bulunamadığında söylenen tek satır; onarım işletim sistemine göre yazılır. */
export function missingEngineText(root, engine, platform = process.platform) {
  const repair = platform === "win32"
    ? `(Windows'ta: setx ${ROOT_VARIABLE} "<Sarmal kurulumunun kökü>")`
    : `(kabuk açılış dosyanda: export ${ROOT_VARIABLE}=<Sarmal kurulumunun kökü>)`;
  return `🚧⚠️ sarmal yazma kapısı · ${root} · KAPI KOŞMADI: motor bulunamadı (${engine}). Onarım: ${ROOT_VARIABLE} ortam değişkenini Sarmal kurulumunun köküne ayarla ${repair} ve oturumu yeniden aç.`;
}

/** Girdinin bir alanı, metin olarak; olmayan alan boştur. */
function asText(v) {
  if (v === undefined || v === null || v === false) return "";
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** Çağrıyı durdurmadan ajana bilgi veren çıktı. */
function information(text) {
  return `${JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: text } }, null, 2)}\n`;
}

/** Bir yazımın hükmünü motora sorar; okunamayan cevap tanımsızdır. */
function askEngine(engine, root, path, agent) {
  const args = [engine, "bolge", root, "--yol", path, ...(agent ? ["--ajan", agent] : []), "--lang", "tr"];
  const run = spawnSync(process.execPath, args, { encoding: "utf8", env: { ...process.env, SARMAL_DIL: "tr" } });
  if (run.status !== 0) return undefined;
  const line = run.stdout.trim().split("\n").filter((s) => s.startsWith("{")).pop();
  if (line === undefined) return undefined;
  try { return JSON.parse(line); } catch { return undefined; }
}

/** Kayda bir satır ekler; yazılamayan kayıt kapıyı asla durdurmaz. */
function record(root, line) {
  try {
    mkdirSync(join(root, ".sarmal"), { recursive: true });
    appendFileSync(join(root, LOG), `${line}\n`, "utf8");
  } catch { /* kayıt bir yardımdır, şart değildir */ }
}

/** Kapının kararı: kancanın bastığı çıktı ve çıkış kodu. */
export function gate(input, root, environment = process.env, platform = process.platform, ask = askEngine, now = new Date()) {
  const silent = { stdout: "", stderr: "", code: 0 };
  const g = input !== null && typeof input === "object" ? input : {};
  const tool = asText(g.tool_name);
  if (tool !== "Write" && tool !== "Edit") return silent;
  const toolInput = g.tool_input !== null && typeof g.tool_input === "object" ? g.tool_input : {};
  const written = asText(toolInput.file_path).trim();
  if (!written) return silent;
  const path = isAbsolute(written) ? written : resolve(asText(g.cwd) || root, written);
  // Bu kökün dışına yapılan yazım bu kapının işi değildir.
  const inside = relative(root, path);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return silent;

  const engine = enginePath(environment);
  let engineExists = false;
  try { engineExists = statSync(engine).isFile(); } catch { engineExists = false; }
  if (!engineExists) return { stdout: information(missingEngineText(root, engine, platform)), stderr: "", code: 0 };

  const agent = asText(g.agent_type).trim();
  const verdict = ask(engine, root, path, agent);
  if (verdict === undefined || typeof verdict.verdict !== "string") {
    return { stdout: information(`🚧⚠️ sarmal yazma kapısı · ${root} · motor ${inside} için hüküm vermedi; yazım durdurulmadı.`), stderr: "", code: 0 };
  }
  if (verdict.verdict === "forbidden") {
    return { stdout: "", stderr: `✖ sarmal yazma kapısı · ${root} · ${asText(verdict.message)}\n`, code: 2 };
  }
  if (verdict.verdict === "unknown") {
    record(root, `${now.toISOString()} · ${agent || "ana oturum"} · ${inside} · ${asText(verdict.library)} · ${(Array.isArray(verdict.rules) ? verdict.rules : []).join(", ")}`);
    return { stdout: information(`🚧⚠️ sarmal yazma kapısı · ${root} · ${asText(verdict.message)} (${LOG})`), stderr: "", code: 0 };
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

/** Betik kanca olarak mı koşuyor, yoksa bir sınama mı yükledi? */
function isMainModule() {
  const arg = process.argv[1];
  if (arg === undefined) return false;
  return basename(arg).toLowerCase() === basename(fileURLToPath(import.meta.url)).toLowerCase();
}

if (isMainModule()) await main();
