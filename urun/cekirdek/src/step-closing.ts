// ═══════════════════════════════════════════════════════════════════════════
// step-closing.ts: bir Adımın elle kapatılmasının TEK KAPISI
//   the ONE GATE for closing a step by hand
//
//   `tamamlandı`, Adımın sınamaları gerçekten koşup geçtiğinde ya da yazılı gerekçeyle yazılır.
//   Kapı dosyaya yazmaz; hükmü ve yazılacak kaydı verir, yazımı koniYaz.ts yapar.
//   `done` is written only when the tests of the step really ran and passed, or with a written reason.
//   The gate does not write: it gives the verdict and the record; koniYaz.ts writes.
// ═══════════════════════════════════════════════════════════════════════════
import { spawn } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { ayristir } from "./ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "./belirtec.ts";
import { adimDurumu, gecisSinifla, hasWords, yasakGecisMesaji } from "./durum.ts";
import { sourceLanguage } from "./file-language.ts";
import { kökİçindeÇöz, temizKoşumOrtamı, testSüreciKoş, type KoşumKusuru, type TestKoşumSonucu } from "./kopru/nvidia.ts";
import { adAlaniAyir, projeKapsamlari, sahipProjeKapsami } from "./kimlik.ts";
import { nameAsInFile } from "./message-names.ts";
import { projectLanguage } from "./project-language.ts";
import type { Deger, Dugum, Program } from "./sozdizim.ts";
import { wordFor, type Lang } from "./vocabulary.ts";

export { closingEvidence, type ClosingEvidence } from "./durum.ts";

export interface ClosingRequest {
  /** Plan dosyasının mutlak yolu. / Absolute path of the plan file. */
  file: string;
  /** Kaynak; verilmezse diskten okunur (panel açık belgeyi verir). / The source; read from disk when missing (the panel gives its open document). */
  source?: string;
  step: string;
  /** Kodların çözüleceği ağaç; anahtar plan yolu. / The trees in which ids are resolved, by plan path. */
  programs: ReadonlyMap<string, Program>;
  /** `dosya:` yollarının kökü ve testlerin çalışma dizini: Adımın PROJE kökü. / Root of the `file:` paths and working directory of the tests: the PROJECT root of the step. */
  root: string;
  /** Kök, yukarıda giriş dosyası aranmadan verilen ya da açılan klasörün kendisidir; eksik sınama dosyasının iletisi bunu söyler. / The root is the given or opened folder itself, not a found project root; the message for a missing test file says so. */
  rootIsLimit?: boolean;
  reason?: string;
  /** YYYY-AA-GG; çekirdek saat okumaz. / YYYY-MM-DD; the core reads no clock. */
  date: string;
  reader: Lang;
}

export interface TestRun {
  file: string;
  outcome: "passed" | "failed" | "empty" | "not-run";
  exitCode?: number;
  passed: number;
  /** Yaprak testlerin adları, en çok 20. / Names of the leaf tests, at most 20. */
  failedTests: string[];
  /** not-run nedeni: zaman aşımı, sinyal, çıktı tavanı, koşucu yok. / Why it did not run: timeout, signal, output limit, no runner. */
  detail?: string;
}

/** Plana yazılacak kayıt. Yalnız bu kapı üretir. / The record for the plan. Only this gate makes one. */
export type ClosingRecord =
  | { kind: "evidence"; runs: TestRun[]; date: string }
  | { kind: "reason"; reason: string; skipped: string[]; date: string };

export type ClosingResult =
  | { kind: "ready"; record: ClosingRecord }
  | { kind: "forbidden"; message: string }
  | { kind: "tests-failed"; runs: TestRun[]; message: string }
  | { kind: "reason-required"; why: "no-tests" | "no-runner" | "other-project" | "unknown-target" | "empty-tests" | "blank-reason"; message: string }
  | { kind: "tests-not-run"; runs: TestRun[]; message: string }
  | { kind: "not-found"; message: string };

export interface RunnerOptions {
  /** Node çalıştırıcısı; verilmezse process.execPath. / The Node executable; process.execPath when missing. */
  executable?: string;
  /** Sürecin BÜTÜN ortamı; verilmezse process.env. / The WHOLE environment of the process; process.env when missing. */
  env?: NodeJS.ProcessEnv;
  /** Dosya başına süre; verilmezse 180 sn. / Time for each file; 180 s when missing. */
  timeoutMs?: number;
  /** Yalnız eşzamansız kapıda. / Only in the asynchronous gate. */
  signal?: AbortSignal;
}

const TIMEOUT_MS = 180_000;
const OUTPUT_LIMIT = 4 * 1024 * 1024;
const MOST_NAMES = 20;
/** Node'un test koşucusunun koştuğu dosyalar. / The files the test runner of Node can run. */
const RUNNABLE = /\.(?:js|mjs|cjs|ts|mts|cts)$/iu;
/** Adından test olduğu belli dosya; `_test.dart` ve `test_x.py` de testtir, fakat burada koşmaz. / A file whose name says test; the last two cannot run here. */
const TEST_NAME = /\.(?:test|spec)\.[^./\\]+$/iu, FOREIGN_TEST = /(?:_test\.(?:dart|py|go|exs|rb)|_spec\.rb|(?:^|[\\/])test_[^\\/]*\.py)$/iu;

// ── plan: hangi testler koşacak / which tests will run ──────────────────────

interface Plan {
  say: Say;
  request: ClosingRequest;
  /** Koşulacak testler; `path` yoksa dosya diskte yoktur. / The tests to run; without `path` the file is not on disk. */
  tests: { file: string; path?: string }[];
}
type Say = (tr: string, en: string, ...words: string[]) => string;

/** Cümle okuyanın, Sarmal'ın sözcükleri dosyanın dilinde; `{}` kullanıcının sözüdür ve çevrilmez. / The sentence follows the reader, the words of Sarmal the file; `{}` holds words of the user. */
function speaker(reader: Lang, file: Lang): Say {
  return (tr, en, ...words) => {
    let i = 0;
    return nameAsInFile(reader === "en" ? en : tr, reader, file).replace(/\{\}/gu, () => words[i++] ?? "");
  };
}

/** Düğüm ve içindeki her düğüm, değer olarak yazılanlar dâhil. / The node and every node in it, also those written as values. */
function* nodesIn(node: Dugum): Generator<Dugum> {
  yield node;
  for (const p of [...node.parametreler, ...node.ozellikler]) yield* nodesOf(p.deger);
  for (const child of node.cocuklar) yield* nodesIn(child);
}
function* nodesOf(value: Deger): Generator<Dugum> {
  if (value.dugum) yield* nodesIn(value.dugum);
  for (const item of value.ogeler ?? []) yield* nodesOf(item);
}
const nodesInProgram = (program: Program): Dugum[] => program.bildirimler.flatMap((node) => [...nodesIn(node)]);
const fieldOf = (node: Dugum, name: string): Deger | undefined => [...node.parametreler, ...node.ozellikler].find((p) => p.ad === name)?.deger;
const itemsOf = (value: Deger | undefined): Deger[] => value?.ogeler ? value.ogeler.flatMap(itemsOf) : value ? [value] : [];

/** Plan dosyasının `programs` içindeki anahtarı; anahtar göreli olabilir. / The key of the plan file in `programs`; a key may be relative. */
function ownKey({ file, programs }: ClosingRequest): string | undefined {
  const plan = resolve(file);
  return [...programs.keys()].filter((key) => isAbsolute(key) ? plan === resolve(key) : plan.endsWith(sep + key.replaceAll("/", sep)) || plan === resolve(key))
    .sort((a, b) => b.length - a.length)[0];
}

interface Others {
  /** Adımın kendi projesinin öteki planları. / The other plans of the step's own project. */
  near: Program[];
  /** Başka projelerin planları; `project` o projenin kodudur, bilinmiyorsa tanımsız. / The plans of other projects, with the id of the project when it is known. */
  far: { program: Program; project?: string }[];
  /** Adımın projesinin kodu; plan hiçbir Projeye bağlı değilse tanımsız. / The id of the step's project, undefined when the plan belongs to none. */
  project?: string;
  /** Yüklü ağaçta Proje kökü var mı? Varsa sahibi bilinmeyen plan hiçbir projenin adına konuşamaz. / Does the loaded tree hold Project roots? Then a plan without an owner speaks for no project. */
  scoped: boolean;
}

/**
 * Öteki planları Adımın projesine göre ayırır. Ölçüt motorun proje kapsamıdır: her dosyanın sahibi, onu kapsayan en derin Proje köküdür.
 * Yüklü ağaçta hiç Proje kökü yoksa ayrım klasöre göre yapılır: Adımın kökünün altındaki plan yakındır.
 * Splits the other plans by the project of the step. The measure is the project scope of the engine: a file belongs to the deepest
 * Project root above it. Without any Project root in the loaded tree the folder decides: a plan under the root of the step is near.
 */
function otherPrograms(request: ClosingRequest): Others {
  const { root, programs } = request, own = ownKey(request), scopes = projeKapsamlari(programs);
  const near: Program[] = [], far: Others["far"] = [];
  if (scopes.length && own !== undefined) {
    const mine = sahipProjeKapsami(own, scopes);
    for (const [key, program] of programs) {
      if (key === own) continue;
      const owner = sahipProjeKapsami(key, scopes);
      if (owner?.kod === mine?.kod && owner?.onek === mine?.onek) near.push(program);
      else far.push({ program, ...(owner ? { project: owner.kod } : {}) });
    }
    return { near, far, scoped: true, ...(mine ? { project: mine.kod } : {}) };
  }
  const plan = resolve(request.file), home = resolve(root), inside = home.endsWith(sep) ? home : home + sep;
  // Göreli anahtarın tabanı plan dosyasının kendi anahtarından çıkar; çalışma dizinine güvenilmez. / The base of a relative key comes from the key of the plan itself, never from the working directory.
  const base = own === undefined || isAbsolute(own) ? home : plan.slice(0, plan.length - own.replaceAll("/", sep).length);
  for (const [key, program] of programs) if (key !== own) {
    if (resolve(base, key).startsWith(inside)) near.push(program); else far.push({ program });
  }
  return { near, far, scoped: false };
}

/** Sınama dosyası gösteren düğüm mü? / Does the node name a test file? */
const namesTest = (node: Dugum): boolean => itemsOf(fieldOf(node, "dosya")).some(({ metin }) => {
  const path = metin?.trim();
  return !!path && (node.ad === "Sınama" || TEST_NAME.test(path) || FOREIGN_TEST.test(path));
});

const nodeWithId = (programs: readonly Program[], id: string): Dugum | undefined => {
  for (const program of programs) for (const node of nodesInProgram(program)) if (fieldOf(node, "kod")?.metin === id) return node;
  return undefined;
};

interface Products {
  nodes: Dugum[];
  /** Başka projede duran sınamalar, yazıldıkları adla. / Tests that live in another project, as they are written. */
  abroad: string[];
  /** Hiçbir planda tanımı bulunamayan hedefler. / Targets that no plan defines. */
  unknown: string[];
}

/**
 * Adımın ürettiği düğümler: `üretir` hedefleri ve gövdesindeki meyveler. Kod yalnız Adımın KENDİ projesinde çözülür; başka projedeki aynı kodlu
 * düğüm onun yerine geçmez. Ad alanlı hedef (`PRJ-X::KOD`) yalnız adı geçen projede aranır ve hiçbir zaman yerel düğüme düşmez.
 * Başka projede duran sınama ile hiçbir yerde bulunamayan hedef burada koşturulmaz; kapı onları adıyla söyler.
 * The nodes a step produces. An id is resolved in the step's OWN project only; a node with the same id in another project never stands in for it.
 * A namespaced target (`PRJ-X::ID`) is looked for in the named project only and never falls back to a local node.
 * A test of another project and a target found nowhere are not run here; the gate names them.
 */
function productsOf(step: Dugum, own: Program, request: ClosingRequest): Products {
  const nodes = [...step.cocuklar], abroad: string[] = [], unknown: string[] = [], seen = new Set<string>();
  let others: Others | undefined;
  for (const target of itemsOf(fieldOf(step, "üretir"))) {
    if (target.dugum) { nodes.push(target.dugum); continue; }
    const written = target.metin?.trim();
    if (!written || seen.has(written)) continue;
    seen.add(written);
    others ??= otherPrograms(request);
    const { adAlani: project, yerel: id } = adAlaniAyir(written);
    const mine = project !== undefined && others.project !== undefined && project === others.project;
    if (project === undefined || mine) {
      const local = nodeWithId([own, ...others.near], id);
      if (local) { nodes.push(local); continue; }
    }
    // Kendi projesinin adıyla yazılan hedef başka yerde aranmaz: orada yoksa tanımsızdır. / A target under the name of its own project is looked for nowhere else: missing there, it is unknown.
    // Niteliksiz kod başka projelerde, ad alanlı kod yalnız adı geçen projede aranır; proje kökleri yüklü değilken proje bilinmez ve bütün öteki planlar adaydır.
    // A plain id is looked for in the other projects, a namespaced one in the named project only; without project roots no project is known and every other plan may hold it.
    const elsewhere = mine ? undefined
      : nodeWithId(others.far.filter((f) => project === undefined || f.project === project || !others!.scoped).map((f) => f.program), id);
    if (!elsewhere) unknown.push(written);
    else if (namesTest(elsewhere)) abroad.push(written);
  }
  return { nodes, abroad, unknown };
}

/** Testten önceki hüküm ya da koşulacak testler. / The verdict that needs no test, or the tests to run. */
function prepare(request: ClosingRequest): ClosingResult | Plan {
  const { file, step: code, reader, reason } = request;
  const fallback = (): Lang => projectLanguage(dirname(file));
  let source: string;
  try { source = request.source ?? readFileSync(file, "utf8"); }
  catch (e) { return { kind: "not-found", message: speaker(reader, "tr")("Plan dosyası okunamadı: {}", "The plan file could not be read: {}", (e as Error).message) }; }
  let program: Program;
  try { program = ayristir(belirtecle(source)); }
  catch (e) {
    const why = e instanceof SozDizimHatasi && reader === "en" ? e.ingilizceMesaj : (e as Error).message;
    return { kind: "not-found", message: speaker(reader, sourceLanguage(source, fallback()))("Plan dosyası ayrıştırılamadı: {}", "The plan file does not parse: {}", why) };
  }
  const lang = program.language ?? fallback(), say = speaker(reader, lang);
  const step = nodesInProgram(program).find((node) => node.ad === "Adım" && fieldOf(node, "kod")?.metin === code);
  if (!step) return { kind: "not-found", message: say("'{}' kodlu Adım dosyada yok.", "The file has no Adım with the KOD '{}'.", code) };

  const before = adimDurumu(step), done = wordFor("tamamlandı", "value", lang, "durum");
  if (before === "tamamlandı") return { kind: "forbidden", message: say("'{}' zaten {}; yeni bir kapanış kaydı yazılmaz.", "'{}' is already {}; no new closing record is written.", code, done) };
  if (gecisSinifla(before, "tamamlandı") === "yasak") return { kind: "forbidden", message: yasakGecisMesaji(before!, "tamamlandı", code, reader, lang) };
  if (reason !== undefined && !hasWords(reason)) {
    return { kind: "reason-required", why: "blank-reason", message: say("'{}' kapatılmadı: gerekçe boş. Neden sınamasız kapandığını bir cümleyle yaz.", "'{}' was not closed: the reason is empty. Say in one sentence why it is closed without tests.", code) };
  }

  const tests: Plan["tests"] = [], foreign: string[] = [], outside: string[] = [], seen = new Set<string>();
  const products = productsOf(step, program, request), { abroad, unknown } = products;
  const isFile = (path: string): boolean => { try { return statSync(path).isFile(); } catch { return false; } };
  for (const product of products.nodes) for (const { metin } of itemsOf(fieldOf(product, "dosya"))) {
    const path = metin?.trim();
    if (!path || !(product.ad === "Sınama" || TEST_NAME.test(path) || FOREIGN_TEST.test(path))) continue;
    const place = kökİçindeÇöz(resolve(request.root), path);
    const key = place.geçti ? place.hedef : path;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!place.geçti) outside.push(path);
    else if (!RUNNABLE.test(path)) foreign.push(path);
    else tests.push(isFile(place.hedef) ? { file: path, path: place.hedef } : { file: path });
  }
  if (reason !== undefined) return { kind: "ready", record: { kind: "reason", reason: reason.trim(), skipped: [...tests.map((t) => t.file), ...foreign, ...outside, ...abroad, ...unknown], date: request.date } };
  if (outside.length) {
    const detail = say("proje klasörünün dışında; koşturulmaz", "outside the project folder; it is not run");
    return notRun({ say, request, tests }, outside.map((path) => ({ file: path, outcome: "not-run", passed: 0, failedTests: [], detail })));
  }
  if (unknown.length) {
    const many = unknown.length > 1;
    return { kind: "reason-required", why: "unknown-target", message: say(many ? "'{}' kapatılmadı: `üretir:` alanındaki şu hedefler hiçbir planda tanımlı değil: {}. Hedefleri tanımla ya da yazılı gerekçe ver." : "'{}' kapatılmadı: `üretir:` alanındaki şu hedef hiçbir planda tanımlı değil: {}. Hedefi tanımla ya da yazılı gerekçe ver.",
      many ? "'{}' was not closed: no plan defines these targets of its `üretir:` field: {}. Define them or give a written reason." : "'{}' was not closed: no plan defines this target of its `üretir:` field: {}. Define it or give a written reason.", code, unknown.join(", ")) };
  }
  if (abroad.length) {
    const many = abroad.length > 1;
    return { kind: "reason-required", why: "other-project", message: say(many ? "'{}' kapatılmadı: `üretir:` alanındaki şu sınamalar başka bir projede duruyor: {}. Başka projedeki sınama burada koşturulmaz; sınamaları kendin koştur ve sonucu gerekçe olarak yaz." : "'{}' kapatılmadı: `üretir:` alanındaki şu sınama başka bir projede duruyor: {}. Başka projedeki sınama burada koşturulmaz; sınamayı kendin koştur ve sonucu gerekçe olarak yaz.",
      many ? "'{}' was not closed: these tests of its `üretir:` field live in another project: {}. A test of another project is not run here; run them yourself and write the result as the reason." : "'{}' was not closed: this test of its `üretir:` field lives in another project: {}. A test of another project is not run here; run it yourself and write the result as the reason.", code, abroad.join(", ")) };
  }
  if (foreign.length) {
    const many = foreign.length > 1;
    return { kind: "reason-required", why: "no-runner", message: say(many ? "'{}' kapatılmadı: Sarmal şu sınama dosyalarını koşturamaz: {}. Sınamaları kendin koştur ve sonucu gerekçe olarak yaz." : "'{}' kapatılmadı: Sarmal şu sınama dosyasını koşturamaz: {}. Sınamayı kendin koştur ve sonucu gerekçe olarak yaz.",
      many ? "'{}' was not closed: Sarmal cannot run these test files: {}. Run the tests yourself and write the result as the reason." : "'{}' was not closed: Sarmal cannot run this test file: {}. Run the test yourself and write the result as the reason.", code, foreign.join(", ")) };
  }
  if (!tests.length) {
    return { kind: "reason-required", why: "no-tests", message: say("'{}' kapatılmadı: Adıma bağlı sınama dosyası yok. Sınama dosyasını `üretir:` alanına bağla ya da yazılı gerekçe ver.",
      "'{}' was not closed: no test file is linked to the Adım. Link one in its `üretir:` field or give a written reason.", code) };
  }
  return { say, request, tests };
}

// ── koşu / run ──────────────────────────────────────────────────────────────

type Fault = KoşumKusuru | { tür: "durduruldu"; ayrıntı: string };
type Process = { kusur: Fault } | { sonuç: TestKoşumSonucu };
const OPTIONS = ["--test-reporter=tap"];
/** Koşucu dosya adını kalıp diye okur; `[slug]` gibi bir klasör ancak ayraç içinde bulunur. / The runner reads the file name as a pattern; a folder such as `[slug]` is found only in brackets. */
const literal = (path: string): string => path.replace(/[*?[{(]/gu, "[$&]");

/** `testSüreciKoş`un eşzamansız ikizi. / The asynchronous twin of `testSüreciKoş`. */
function runAsync(root: string, path: string, options: RunnerOptions): Promise<Process> {
  return new Promise((done) => {
    const { signal } = options, group = process.platform !== "win32";
    if (signal?.aborted) { done({ kusur: { tür: "durduruldu", ayrıntı: "" } }); return; }
    const child = spawn(options.executable ?? process.execPath, ["--test", ...OPTIONS, path], { cwd: root, env: temizKoşumOrtamı(options.env), stdio: ["ignore", "pipe", "pipe"], detached: group });
    const out: Buffer[] = [], err: Buffer[] = [];
    let size = 0, settled = false;
    const finish = (result: Process): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      done(result);
    };
    const cut = (kusur: Fault): void => {
      try { if (group && child.pid) process.kill(-child.pid, "SIGKILL"); else child.kill("SIGKILL"); } catch { /* süreç zaten bitmiş / it has ended */ }
      finish({ kusur });
    };
    const stop = (): void => cut({ tür: "durduruldu", ayrıntı: "" });
    const timer = setTimeout(() => cut({ tür: "zaman", ayrıntı: "" }), options.timeoutMs ?? TIMEOUT_MS);
    signal?.addEventListener("abort", stop, { once: true });
    const collect = (into: Buffer[]) => (chunk: Buffer): void => {
      size += chunk.length;
      if (size > OUTPUT_LIMIT) cut({ tür: "tavan", ayrıntı: "" }); else into.push(chunk);
    };
    child.stdout.on("data", collect(out));
    child.stderr.on("data", collect(err));
    child.on("error", (e) => finish({ kusur: { tür: "koşulamadı", ayrıntı: e.message } }));
    child.on("close", (code, killed) => finish(code === null ? { kusur: { tür: "sinyal", ayrıntı: killed ?? "?" } }
      : { sonuç: { çıkışKodu: code, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8") } }));
  });
}

interface Tap { points: number; passed: number; failed: string[]; /** Kırılan tek şey dosyanın kendisi. / Only the file itself failed. */ fileFailed: boolean }

/**
 * TAP çıktısından yaprak testler okunur. Hiç test taşımayan dosya kendi adıyla "geçti" görünür; o ve boş öbekler sayılmaz.
 * Reads the leaf tests from the TAP output. A file without tests "passes" under its own name; that and empty suites do not count.
 */
export function readTap(output: string, file: string, path: string = file): Tap {
  const result: Tap = { points: 0, passed: 0, failed: [], fileFailed: false };
  const names = new Set([file, path, path.replaceAll("\\", "/")].flatMap((name) => [name, name.replace(/^\.\//u, "")]));
  /** Üst testi henüz okunmamış çocuklar, derinliğe göre: kırık var mı? / Children whose parent is still to come, by depth: did one fail? */
  const open: boolean[][] = [];
  const lines = output.split(/\r?\n/u);
  for (let i = 0; i < lines.length; i++) {
    const point = /^((?: {4})*)(not )?ok \d+(?: - (.*))?$/u.exec(lines[i]!);
    if (!point) continue;
    const depth = point[1]!.length / 4, text = point[3] ?? "";
    let suite = false;
    if (lines[i + 1] === `${point[1]}  ---`) {
      for (i += 2; i < lines.length && lines[i] !== `${point[1]}  ...`; i++) if (lines[i] === `${point[1]}  type: 'suite'`) suite = true;
    }
    result.points++;
    const note = / # (SKIP|TODO)\b.*$/u.exec(text), name = (note ? text.slice(0, note.index) : text).replace(/\\([\\#])/gu, "$1");
    const children = open[depth + 1] ?? [], failed = point[2] !== undefined && !note;
    open.length = Math.min(open.length, depth + 1);
    (open[depth] ??= []).push(failed);
    const isFile = depth === 0 && children.length === 0 && (names.has(name) || path.endsWith(`/${name}`) || path.endsWith(`\\${name}`));
    if (failed && isFile) result.fileFailed = true;
    else if (failed && !children.includes(true)) result.failed.push(name);
    else if (!failed && !note && !suite && !isFile && children.length === 0) result.passed++;
  }
  return result;
}

const seconds = (options: RunnerOptions): string => String((options.timeoutMs ?? TIMEOUT_MS) / 1000);

function judge(file: string, path: string, run: Process, options: RunnerOptions, say: Say): TestRun {
  const stopped = (detail: string): TestRun => ({ file, outcome: "not-run", passed: 0, failedTests: [], detail });
  if ("kusur" in run) {
    const { tür, ayrıntı } = run.kusur;
    return stopped(tür === "zaman" ? say("{} saniyede bitmedi", "it did not finish within {} s", seconds(options))
      : tür === "tavan" ? say("çıktısı {} MB sınırını aştı", "its output is larger than {} MB", String(OUTPUT_LIMIT / 1024 / 1024))
      : tür === "durduruldu" ? say("koşu durduruldu", "the run was stopped")
      : tür === "sinyal" ? say("süreç {} sinyaliyle sonlandı", "the process was ended by the signal {}", ayrıntı)
      : say("Node başlatılamadı: {}", "Node could not be started: {}", ayrıntı));
  }
  const { çıkışKodu: exitCode, stdout, stderr } = run.sonuç, tap = readTap(stdout, file, path);
  // Çıkış kodu sıfır olsa da kırık bildiren koşu kanıt değildir. / A run that reports a failure is no evidence, whatever its exit code.
  if (exitCode === 0 && (tap.failed.length > 0 || tap.fileFailed)) return { file, outcome: "failed", exitCode, passed: tap.passed, failedTests: tap.failed.slice(0, MOST_NAMES) };
  if (exitCode === 0) return { file, outcome: tap.passed > 0 ? "passed" : "empty", exitCode, passed: tap.passed, failedTests: [] };
  // Hiç sonuç satırı yoksa koşucu başlamamıştır; eski Node TypeScript dosyasını açamaz. İkisi de kırık sınama değildir.
  // Without a result line the runner never started; an old Node cannot open a TypeScript file. Neither is a failing test.
  if (tap.points === 0) return { ...stopped(say("Node'un test koşucusu başlamadı: {}", "the test runner of Node did not start: {}", stderr.trim().split("\n")[0]?.slice(0, 200) || `exit ${exitCode}`)), exitCode };
  if (tap.fileFailed && /ERR_UNKNOWN_FILE_EXTENSION|Unknown file extension "\.[mc]?ts"/u.test(stdout + stderr)) {
    return { ...stopped(say("bu Node sürümü TypeScript dosyasını koşturamıyor", "this version of Node cannot run a TypeScript file")), exitCode };
  }
  return { file, outcome: "failed", exitCode, passed: tap.passed, failedTests: tap.failed.slice(0, MOST_NAMES) };
}

/** Diskte olmayan sınama kırık sayılır. Kök verilen klasörün kendisiyse ileti nedenini de söyler: sınama o klasörün dışında aranmaz. / A test that is not on disk counts as failed. When the root is the given folder itself the message says why: no test is looked for outside it. */
const missing = (file: string, { say, request }: Plan): TestRun => ({ file, outcome: "failed", passed: 0, failedTests: [], detail: request.rootIsLimit
  ? say("dosya bu klasörde yok: {}. Sınama, verilen ya da açılan klasörün dışında aranmaz; projenin kök klasörünü ver ya da aç, ya da gerekçeyle kapat",
    "the file is not in this folder: {}. A test is not looked for outside the folder that was given or opened; give or open the root folder of the project, or close with a reason", resolve(request.root))
  : say("dosya diskte yok", "the file is not on disk") });

// ── hüküm / verdict ─────────────────────────────────────────────────────────

function notRun({ say, request }: Plan, runs: TestRun[]): ClosingResult {
  const list = runs.filter((r) => r.outcome === "not-run").map((r) => `${r.file} (${r.detail})`).join("; ");
  return { kind: "tests-not-run", runs, message: say("'{}' kapatılmadı: sınama koşulamadı. {}", "'{}' was not closed: the tests could not run. {}", request.step, list) };
}

function verdict(plan: Plan, runs: TestRun[]): ClosingResult {
  const { say, request } = plan, failed = runs.filter((r) => r.outcome === "failed");
  if (failed.length) {
    const count = failed.reduce((sum, r) => sum + Math.max(1, r.failedTests.length), 0);
    const list = failed.map((r) => r.failedTests.length ? `${r.file} › ${r.failedTests.join(" · ")}` : r.detail ? `${r.file} (${r.detail})` : r.file).join("; ");
    return { kind: "tests-failed", runs, message: say("'{}' kapatılmadı: {} sınama kırık. {}", count === 1 ? "'{}' was not closed: {} test fails. {}" : "'{}' was not closed: {} tests fail. {}", request.step, String(count), list) };
  }
  if (runs.some((r) => r.outcome === "not-run")) return notRun(plan, runs);
  const empty = runs.filter((r) => r.outcome === "empty");
  if (empty.length) {
    const many = empty.length > 1;
    return { kind: "reason-required", why: "empty-tests", message: say(many ? "'{}' kapatılmadı: şu dosyalarda geçen hiçbir sınama yok: {}. Sınamaları yaz ya da yazılı gerekçe ver." : "'{}' kapatılmadı: şu dosyada geçen hiçbir sınama yok: {}. Sınamayı yaz ya da yazılı gerekçe ver.",
      many ? "'{}' was not closed: no test passed in these files: {}. Write the tests or give a written reason." : "'{}' was not closed: no test passed in this file: {}. Write the test or give a written reason.", request.step, empty.map((r) => r.file).join(", ")) };
  }
  return { kind: "ready", record: { kind: "evidence", runs, date: request.date } };
}

/** Eşzamanlı kapı (MCP). Kullanıcı kapatmak istediğinde ve geçiş `kanıtlı` sınıfındaysa sorulur. / The synchronous gate (MCP). Ask it when the user wants to close and the change is of the class `kanıtlı`. */
export function checkClosing(request: ClosingRequest, options: RunnerOptions = {}): ClosingResult {
  const plan = prepare(request);
  if ("kind" in plan) return plan;
  const root = resolve(request.root);
  return verdict(plan, plan.tests.map(({ file, path }) => path === undefined ? missing(file, plan)
    : judge(file, path, testSüreciKoş(root, literal(path), { çalıştırıcı: options.executable, ortam: options.env, zamanAşımıMs: options.timeoutMs ?? TIMEOUT_MS,
      çıktıTavanıBayt: OUTPUT_LIMIT, seçenekler: OPTIONS, kendiGrubu: true }), options, plan.say)));
}

/** Eşzamansız kapı (panel); editörü dondurmaz ve `signal` ile durur. / The asynchronous gate (panel); it does not freeze the editor and stops with `signal`. */
export async function checkClosingAsync(request: ClosingRequest, options: RunnerOptions = {}): Promise<ClosingResult> {
  const plan = prepare(request);
  if ("kind" in plan) return plan;
  const root = resolve(request.root), runs: TestRun[] = [];
  for (const { file, path } of plan.tests) runs.push(path === undefined ? missing(file, plan) : judge(file, path, await runAsync(root, literal(path), options), options, plan.say));
  return verdict(plan, runs);
}
