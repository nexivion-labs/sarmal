// ═══════════════════════════════════════════════════════════════════════════
// step-closing-panel.ts: Adımı editörden kapatma yolu / closing a Step from the editor
//
//   Panelin kutucuğu ile editör ampulü aynı yoldan geçer. Hükmü çekirdeğin kapısı verir
//   (step-closing.ts): sınamalar geçer ya da yazılı gerekçe alınır. Bu dosya yalnız sorar,
//   gösterir ve kapının kaydını açık belgeye uygular; `tamamlandı` sözcüğünü kendisi yazmaz.
//   The checkbox of the panel and the bulb of the editor share this path. The gate of the
//   engine decides (step-closing.ts): the tests pass or a written reason is given. This file
//   asks, shows, and applies the record of the gate to the open document; it never writes
//   `done` on its own.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { existsSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { anadizinBul } from "../../cekirdek/src/denetci.ts";
import { hasWords } from "../../cekirdek/src/durum.ts";
import { closedSource } from "../../cekirdek/src/koniYaz.ts";
import type { Dugum, Program } from "../../cekirdek/src/sozdizim.ts";
import { checkClosingAsync, type ClosingResult, type RunnerOptions } from "../../cekirdek/src/step-closing.ts";
import { nodesOnPath, workingRuntimes } from "./git-filter.ts";
import { panelLanguage } from "./panel-words.ts";
import { sonTurGoruntusu } from "./tur-goruntusu.ts";
import { CLOSING_TEXTS } from "./yuzey-metinleri.ts";

/** Ampulün çağırdığı iç komut. / The internal command behind the bulb. */
export const CLOSE_STEP_COMMAND = "sarmal.closeStep";

/** Dışarıdan verilebilen parçalar; sınama sahte kapı verir. / The parts that can be given from outside; a test gives a fake gate. */
export interface ClosingParts {
  gate: typeof checkClosingAsync;
  write: typeof closedSource;
  runner: () => Promise<RunnerOptions>;
  programs: () => ReadonlyMap<string, Program>;
  /** Yazılmayan her kapanıştan sonra: kutucuk eski hâline döner. / After every closing that wrote nothing: the checkbox returns. */
  restore: () => void;
}

/**
 * Sınamaları koşturacak Node: PATH üzerindeki; yoksa VS Code'un kendi çalıştırıcısı Node kipinde.
 * The Node that runs the tests: the one on the PATH, else the runtime of VS Code in its Node mode.
 */
export async function testRunner(onPath: readonly string[] = nodesOnPath()): Promise<RunnerOptions> {
  const [node] = await workingRuntimes(onPath);
  return node !== undefined ? { executable: node } : { executable: process.execPath, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } };
}

/**
 * Planın `dosya:` yollarının kökü: en yakın giriş dosyasının klasörü. Arama, plan dosyasını kapsayan çalışma alanı klasörünün üstüne ÇIKMAZ;
 * orada giriş dosyası yoksa kök o klasörün kendisidir ve `found` yanlıştır. Açılan klasörün dışındaki bir dosya böylece hiç koşmaz.
 * Root of the `file:` paths: the folder of the nearest entry file. The search never leaves the workspace folder that holds the plan;
 * without an entry file the root is that folder itself and `found` is false. So a file outside the opened folder never runs.
 */
export function projectRoot(file: string): { root: string; found: boolean } {
  const inside = (folder: string, path: string): boolean => { const rest = relative(folder, path); return rest !== ".." && !rest.startsWith(`..${sep}`) && !isAbsolute(rest); };
  // Çok köklü çalışma alanında en içteki klasör. / In a workspace with several roots, the innermost folder.
  const limit = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath).filter((folder) => inside(folder, file)).sort((a, b) => b.length - a.length)[0] ?? dirname(file);
  for (let at = dirname(file); inside(limit, at); at = dirname(at)) {
    if (anadizinBul(at)) return { root: at, found: true };
    if (dirname(at) === at) break;
  }
  return { root: limit, found: false };
}

const parse = (source: string): Program | undefined => { try { return ayristir(belirtecle(source)); } catch { return undefined; } };

function findStep(nodes: readonly Dugum[], fits: (step: Dugum) => boolean): Dugum | undefined {
  for (const node of nodes) {
    const found = node.ad === "Adım" && fits(node) ? node : findStep(node.cocuklar, fits);
    if (found) return found;
  }
  return undefined;
}
const field = (step: Dugum, name: string) => [...step.parametreler, ...step.ozellikler].find((p) => p.ad === name)?.deger;

/** Durumu verilen satırda (1 tabanlı) duran Adımın kodu. / The id of the Step whose status stands on this 1-based line. */
export function stepWithStatusAt(source: string, line: number): string | undefined {
  const step = findStep(parse(source)?.bildirimler ?? [], (s) => field(s, "durum")?.satir === line);
  return step && field(step, "kod")?.metin;
}

/**
 * İki metin arasında değişen satırlar tek düzenleme olarak. Bütün belge değişmez; imleç ve geri alma yerinde kalır.
 * The lines that differ, as one edit. The rest of the document is not touched, so the cursor and undo stay in place.
 */
export function changedLines(before: string, after: string): { from: number; to: number; endCharacter: number; text: string } {
  const a = before.split("\n"), b = after.split("\n"), least = Math.min(a.length, b.length) - 1;
  let head = 0, tail = 0;
  while (head < least && a[head] === b[head]) head++;
  while (tail < least - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const to = a.length - 1 - tail, bare = (line: string): string => line.replace(/\r$/u, "");
  return { from: head, to, endCharacter: bare(a[to]!).length, text: bare(b.slice(head, b.length - tail).join("\n")) };
}

/** Kullanıcıyla konuşur; gerekçe istenecekse kutunun sorusunu, istenmeyecekse tanımsız döndürür. / Talks to the user; gives the question of the input box, or undefined when no reason is asked for. */
type Talk = () => Promise<string | undefined>;

export class StepClosingPanel {
  /** Sınama dosyası sahte kapıyı buraya yazar. / A test puts its fake gate here. */
  readonly parts: ClosingParts;
  private readonly running = new Set<string>();

  constructor(parts: Partial<ClosingParts> = {}) {
    this.parts = {
      gate: checkClosingAsync, write: closedSource, runner: testRunner, restore: () => { /* ağaç yok / no tree */ },
      programs: () => sonTurGoruntusu()?.programlar ?? new Map(), ...parts,
    };
  }

  private key(uri: vscode.Uri, step: string): string { return `${uri.fsPath}\n${step}`; }
  isRunning(uri: vscode.Uri, step: string): boolean { return this.running.has(this.key(uri, step)); }

  /** Adımı kapatır; yazıldıysa true. Gerekçe istenirse sorar ve kapıdan yeniden geçer. / Closes the Step; true when it was written. When a reason is needed it asks and passes the gate again. */
  async close(uri: vscode.Uri, step: string): Promise<boolean> {
    for (let reason: string | undefined; ;) {
      // Kilit yalnız koşu ile yazımı sarar; cevaplanmayan bir bildirim Adımı kilitli bırakmaz. / The lock covers the run and the write only; an unanswered message does not keep the Step locked.
      if (this.isRunning(uri, step)) { this.parts.restore(); return false; }
      this.running.add(this.key(uri, step));
      let answer: true | Talk;
      try { answer = await this.attempt(uri, step, reason); }
      catch (error) { answer = this.warn(CLOSING_TEXTS.notWritten(error instanceof Error ? error.message : String(error))); }
      finally { this.running.delete(this.key(uri, step)); }
      if (answer === true) return true;
      this.parts.restore();
      const prompt = await answer();
      if (prompt === undefined) return false;
      reason = await vscode.window.showInputBox({
        title: CLOSING_TEXTS.reasonTitle(step), prompt, ignoreFocusOut: true,
        validateInput: (text) => hasWords(text) ? undefined : CLOSING_TEXTS.reasonBlank,
      });
      if (reason === undefined) return false;   // Esc
    }
  }

  /** Yalnız bildirir; gerekçe sorulmaz. / Tells only; no reason is asked for. */
  private warn(message: string): Talk {
    return async () => { void vscode.window.showWarningMessage(message); return undefined; };
  }

  /** Bir kez kapıdan geçer: yazıldıysa true, değilse kullanıcıyla konuşacak işlev. / One pass through the gate: true when written, else the function that talks to the user. */
  private async attempt(uri: vscode.Uri, step: string, reason: string | undefined): Promise<true | Talk> {
    const doc = await vscode.workspace.openTextDocument(uri), source = doc.getText(), file = uri.fsPath, { root, found } = projectRoot(file), program = parse(source);
    const node = program && findStep(program.bildirimler, (s) => field(s, "kod")?.metin === step);
    if (node && field(node, "durum")?.metin === "tamamlandı") return async () => undefined;   // zaten kapalı; kayıt değişmez / closed already; the record stays
    // Açık belge diskteki ağaçtan yenidir. / The open document is newer than the tree of the last check.
    const programs = new Map(this.parts.programs());
    if (program) programs.set(file, program);
    const reader = panelLanguage();
    let cancelled = false;
    const ask = async (options?: RunnerOptions): Promise<ClosingResult> => this.parts.gate(
      { file, source, step, programs, root, ...(found ? {} : { rootIsLimit: true }), date: new Date().toISOString().slice(0, 10), reader, ...(reason === undefined ? {} : { reason }) }, options);
    const result = reason !== undefined ? await ask() : await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: CLOSING_TEXTS.running(step), cancellable: true },
      async (_progress, token) => {
        const stop = new AbortController(), link = token.onCancellationRequested(() => { cancelled = true; stop.abort(); });
        try { return await ask({ ...await this.parts.runner(), signal: stop.signal }); } finally { link.dispose(); }
      });
    if (cancelled) return async () => { void vscode.window.setStatusBarMessage(CLOSING_TEXTS.cancelled(step), 5000); return undefined; };
    switch (result.kind) {
      case "ready": break;
      case "reason-required": return async () => result.message;
      case "tests-failed": return () => this.offer(result.message, resolve(root, result.runs.find((r) => r.outcome === "failed")?.file ?? ""));
      case "tests-not-run": return () => this.offer(result.message);
      default: return this.warn(result.message);
    }
    const written = this.parts.write(source, file, step, result.record, reader);
    if ("sebep" in written) return this.warn(CLOSING_TEXTS.notWritten(written.sebep));
    if (doc.getText() !== source) return this.warn(CLOSING_TEXTS.changedMeanwhile(step));
    const change = changedLines(source, written.text), edit = new vscode.WorkspaceEdit();
    edit.replace(uri, new vscode.Range(change.from, 0, change.to, change.endCharacter), change.text);
    if (!await vscode.workspace.applyEdit(edit)) return this.warn(CLOSING_TEXTS.changedMeanwhile(step));
    void vscode.window.setStatusBarMessage(result.record.kind === "reason" ? CLOSING_TEXTS.closedWithReason(step)
      : CLOSING_TEXTS.closedWithTests(step, result.record.runs.reduce((sum, r) => sum + r.passed, 0)), 5000);
    return true;
  }

  /** Nedeni söyler; kullanıcı "Gerekçeyle kapat" derse gerekçe kutusunun sorusu döner. / Says why; gives the question of the input box when the user picks "Close with a reason". */
  private async offer(message: string, test?: string): Promise<string | undefined> {
    const open = CLOSING_TEXTS.openTest, close = CLOSING_TEXTS.closeWithReason;
    const choice = await vscode.window.showWarningMessage(message, ...(test !== undefined && existsSync(test) ? [open] : []), close);
    if (choice === open) await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(test!));
    return choice === close ? CLOSING_TEXTS.reasonPrompt : undefined;
  }
}
