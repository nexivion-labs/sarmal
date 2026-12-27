// ═══════════════════════════════════════════════════════════════════════════
// language-switch.ts — proje dosyalarının dil değişimi / the language switch of project files
//
//   Eklentinin dili değişince paneller hemen değişir (dil.ts). Dosyalar ise ancak
//   kullanıcı kabul edince çevrilir: proje başına tek soru, hatırlanan cevap,
//   sonucun yanında "Geri al". Kabul edilmiş proje sonraki değişimleri sormadan izler.
//   When the language changes the panels follow at once (dil.ts). Files are translated
//   only after the user agrees: one question per project, a remembered answer and
//   "Undo" next to the result. A project that agreed follows later switches unasked.
//
//   Bu dosya kararı verir ve konuşur; dosyaları project-translation.ts değiştirir. Biten
//   işin cevabını ve yarım kalan işin kaydını yalnız o yazar. Engele takılan iş burada
//   bekler ve engel kalkınca sürer: kilit, birleştirme, kaydedilmemiş ya da kırık dosya.
//   This file decides and speaks; project-translation.ts changes the files, and only that
//   module writes the answer of finished and the record of unfinished work. Work that meets
//   an obstacle waits here and goes on when it is gone: a lock, a merge, an unsaved or
//   broken file.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import type { TextEdit } from "../../cekirdek/src/translate-text.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { bicimAskisi } from "./bicimlendir.ts";
import { documentLanguage } from "./document-language.ts";
import { clearDeadIndexWork } from "./git-filter.ts";
import {
  dropDeadLock, gitIsBusy, isInside, LanguageChoices, lockIsHeld, lockProject, otherLanguage, pathKey, projectsAround, pruneOriginals, rootLanguage, standsInProject,
  type Answer, type LanguageChoice, type LanguageProject, type SwitchRecord,
} from "./language-project.ts";
import { gitProgram, Refusal } from "./language-switch-git.ts";
import { SWITCH_TEXTS, type SwitchTexts } from "./language-switch-texts.ts";
import {
  isStray, restoreFiles, stateOf, strandedHome, surveyProject, translateProject, troubleOf, UNSAVED,
  type GitFilter, type GitHealth, type LeftReason, type OpenFile, type Survey, type TranslationRequest, type TranslationResult,
} from "./project-translation.ts";

export { gitFilterWith, REAL_GIT_FILTER } from "./language-switch-git.ts";

export const TRANSLATE_COMMAND = "sarmal.translateProjectFiles";
export const STOP_COMMAND = "sarmal.stopTranslatingProject";

// ── EDİTÖR / THE EDITOR ──────────────────────────────────────────────────────

/** Belgeyi biçimlendirmeden kaydeder: çeviri ve onay biçim işi değildir. / Saves without formatting: a translation is not a formatting job. */
export async function saveUnformatted(doc: vscode.TextDocument): Promise<boolean> {
  bicimAskisi.askiyaAl(doc.uri.fsPath);
  try { return await doc.save(); } finally { bicimAskisi.serbestBirak(doc.uri.fsPath); }
}

/** Satır içi düzenlemelerden sonra bir konumun yeni yeri. / Where a position is after edits inside the lines. */
export function movedPosition(at: vscode.Position, edits: readonly TextEdit[]): vscode.Position {
  let shift = 0;
  for (const e of edits) {
    const inside = at.character - (e.column - 1);
    if (e.line - 1 === at.line && inside > 0) shift += inside >= e.length ? e.text.length - e.length : Math.min(0, e.text.length - inside);
  }
  return shift === 0 ? at : new vscode.Position(at.line, at.character + shift);
}

/** Küçük düzenlemeleri tek geri alma adımı olarak uygular; imleç ve kaydırma yeri durur. / Applies small edits as one undo step; cursor and scroll position stay. */
export async function applyToDocument(doc: vscode.TextDocument, edits: readonly TextEdit[]): Promise<boolean> {
  const edit = new vscode.WorkspaceEdit();
  for (const e of edits) edit.replace(doc.uri, new vscode.Range(e.line - 1, e.column - 1, e.line - 1, e.column - 1 + e.length), e.text);
  // VS Code imleci son düzenlemenin sonuna götürür; seçim kendi sözcüğünün yanına geri konur.
  // VS Code moves the cursor to the end of the last edit, so the selection is put back beside its own word.
  const kept = vscode.window.visibleTextEditors.filter((e) => e.document === doc).map((editor) => ({ editor,
    selections: editor.selections.map((s) => new vscode.Selection(movedPosition(s.anchor, edits), movedPosition(s.active, edits))) }));
  const done = await vscode.workspace.applyEdit(edit);
  if (done) for (const { editor, selections } of kept) if (vscode.window.visibleTextEditors.includes(editor)) editor.selections = selections;
  return done;
}

export const isSarmalFile = (doc: vscode.TextDocument): boolean => doc.languageId === "sarmal" && doc.uri.scheme === "file" && !doc.isClosed;
const workspaceFolders = (): string[] => (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === "file").map((f) => f.uri.fsPath);

/** Bellekte duran ama sekmesi olmayan temiz belge açık sayılmaz; VS Code onu her an kapatabilir. / A clean document without a tab does not count as open: VS Code may close it at any moment. */
function isInEditor(doc: vscode.TextDocument): boolean {
  if (doc.isDirty || vscode.window.visibleTextEditors.some((e) => e.document === doc)) return true;
  const key = doc.uri.toString();
  return vscode.window.tabGroups.all.some((g) => g.tabs.some((t) => {
    const input = t.input as { uri?: vscode.Uri; modified?: vscode.Uri } | undefined;
    return input?.uri?.toString() === key || input?.modified?.toString() === key;
  }));
}

/** Editör adı birleşik, macOS klasörü ayrık harflerle söyler; ikisi aynı dosyadır. / The editor writes a name composed, a macOS folder decomposed; both are the same file. */
function documentOf(path: string): vscode.TextDocument | undefined {
  const key = pathKey(path);
  return vscode.workspace.textDocuments.find((d) => isSarmalFile(d) && pathKey(d.uri.fsPath) === key && isInEditor(d));
}
function openFile(path: string): OpenFile | undefined {
  const doc = documentOf(path);
  return doc && { text: () => doc.getText(), isDirty: () => doc.isDirty, edit: (edits) => applyToDocument(doc, edits), save: () => saveUnformatted(doc) };
}

// ── İŞ / THE WORK ────────────────────────────────────────────────────────────

/** Projenin götürüleceği dil ve iş bitince hatırlanacak cevap. / The language a project is taken to and the answer to remember at the end. */
interface Goal { language: Lang; answer: Answer }

/** İşi kim istedi? Cümle ve düğmeler ona bağlıdır; kendiliğinden başlayan iş ancak söyleyeceği varsa konuşur. / Who asked for the work? The sentence and the buttons depend on it; work that started by itself speaks only when it has something to tell. */
type Occasion = "by itself" | "translate" | "stop" | "undo";

type DoneResult = Extract<TranslationResult, { state: "done" }>;
/** İlk dosyadan önce düşen iş. / Work that broke off before the first file. */
type Unfinished = Exclude<TranslationResult, DoneResult> | { state: "failed"; error: unknown };
/** `before`: işten önceki cevap. / The answer before the work. */
type Done = DoneResult & { project: LanguageProject; before: Answer | undefined };

/** Engelin kalkmasını bekleyen iş. / Work that waits for an obstacle to go. */
interface Waiting {
  project: LanguageProject;
  /** Henüz kayda geçmemiş istek; yoksa kayıttaki iş sürer. / A wish that is not in the record yet; without it the work in the record goes on. */
  wish?: { goal: Goal; occasion: Occasion };
  /** İşi açık tutan dosyaların son görülen hâli. / The last seen state of the files that keep the work open. */
  files: ReadonlyMap<string, string>;
  tries: number;
  /** İş hiç başlayamadı; bitince sonucu söylenir. / The work could not even start; its result is told when it is done. */
  untold: boolean;
  /** Engel dosyadan anlaşılmıyorsa sonraki deneme. / The next try when the obstacle cannot be seen from the file. */
  next?: number;
}

/** Dosyanın kendisinden okunamayan, geçebilecek engeller. / Obstacles that may pass and cannot be read from the file itself. */
const PASSING: ReadonlySet<LeftReason> = new Set(["no-space", "no-permission", "changed", "failed"]);
/** Kullanıcının giderip yeniden denemek isteyeceği engeller. / Obstacles the user removes and then tries again. */
const WORTH_RETRYING: ReadonlySet<LeftReason> = new Set(["no-space", "no-permission", "failed", "read-only"]);
/** Beklemekle geçmeyen redler; her açılışta yeniden denenmez. / Refusals that do not pass by waiting; they are not tried at every start. */
const LASTING_REFUSALS: ReadonlySet<string> = new Set(["foreign-filter", "foreign-encoding", "git-too-old"]);

interface Action { title: string; run: () => unknown; /** Cümle sonra yeniden sunulur. / The sentence is offered again afterwards. */ stays?: boolean }

export interface SwitchOptions {
  language: () => Lang;
  storage: string;
  filter: GitFilter;
  /** Dosyalar değişti; denetim bir kez koşsun. / The files changed; let the audit run once. */
  onFinished?: () => void;
  /** Çıktı kanalı: ham hatalar oraya yazılır, "Ayrıntıları göster" onu açar. / The output channel: raw errors are written there, "Show details" opens it. */
  log?: (text: string) => void;
  showLog?: () => void;
}

/** Bir dosyanın dili için geçerli karar. / The decision that counts for a file. */
export interface FileDecision {
  project: LanguageProject; choice: LanguageChoice | undefined; record: SwitchRecord | undefined;
  /** Projenin gösterildiği ya da izlediği dil. / The language the project is shown in or follows. */
  language: Lang | undefined;
}

export class LanguageSwitch implements vscode.Disposable {
  private readonly options: SwitchOptions;
  readonly choices: LanguageChoices;
  private readonly status: vscode.StatusBarItem;
  /** Bu pencerede sorulan ya da bakılan projeler: anahtar ve dil. / Projects asked or checked in this window: key and language. */
  private readonly settled = new Set<string>();
  /** Bu pencerenin eve döndürdüğü açık dosyalar ve dilleri: Ctrl+Z öteki dili geri getirebilir. / Open files this window brought home, with their language: Ctrl+Z may bring the other language back. */
  private readonly broughtHome = new Map<string, Lang>();
  private known: LanguageProject[] = [];
  private closed = false;

  constructor(options: SwitchOptions) {
    this.options = options;
    this.choices = new LanguageChoices(options.storage);
    this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.status.command = TRANSLATE_COMMAND;
  }
  dispose(): void { this.closed = true; this.waiting.clear(); this.unmeasured.clear(); this.keepTime(); this.status.dispose(); }

  private get texts(): SwitchTexts { return SWITCH_TEXTS[this.options.language()]; }
  private log(error: unknown, where?: string): void {
    this.options.log?.(`${where === undefined ? "" : `${where}: `}${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  }

  // ── DOSYANIN DİLİ / THE LANGUAGE OF A FILE ─────────────────────────────────

  decisionFor(file: string): FileDecision | undefined {
    const around = projectsAround(file, workspaceFolders()), project = around.find((p) => this.hasOwnAnswer(p)) ?? around[0];
    if (!project) return undefined;
    const choice = this.choices.read(project), record = this.choices.record(project), shown = record && record.view !== "stored" ? record.view : undefined;
    return { project, choice, record, language: record?.open?.language ?? shown ?? (choice?.answer === "follow" ? rootLanguage(project) : undefined) };
  }
  /** Kendi cevabı var mı, ya da ilk işi yarıda mı kaldı? / Does it have an answer of its own, or was its first work cut? */
  private hasOwnAnswer(project: LanguageProject): boolean { return this.choices.answer(project) !== undefined || this.choices.record(project)?.open?.answer !== undefined; }

  /**
   * Kaydetmenin götüreceği dil. Bütünüyle öteki dilde olan dosya ancak bu projede yabancıysa çevrilir; git'in o dilde sakladığı dosya öyle kalır.
   * The language a save goes to. A file wholly in the other language is translated only when it is a stray in this project; one that git
   * stores in that language stays so.
   */
  async languageFor(path: string, own: Lang, onlyFollowed = false): Promise<Lang | undefined> {
    const decision = this.closed || okunmazMuhurlu(path) ? undefined : this.decisionFor(path);
    if (!decision || gitIsBusy(decision.project.git, gitProgram()) || (onlyFollowed && !decision.language)) return undefined;
    // Başka bir projenin dosyası orada geçerli olan dilde kalır. / A file of another project stays in the language that counts there.
    if (!standsInProject(decision.project, path)) return onlyFollowed ? undefined : own;
    const home = this.broughtHome.get(pathKey(path)), language = decision.language ?? home ?? own;
    return language === own || language === home || await isStray(decision.project, path, own, this.options.storage, gitProgram()) ? language : own;
  }

  // ── NE ZAMAN / WHEN ────────────────────────────────────────────────────────

  /** Açılış: yarım kalan ve dili değişmiş projeler tamamlanır, git yardımcısı yoklanır, görünen dosya için sorulur. / Start: finish what is open, check the git helper, ask for the visible file. */
  async start(): Promise<void> {
    try { pruneOriginals(this.options.storage); } catch (error) { this.log(error); }
    await this.followAll(true);
    await this.look(false);
  }

  /** Dil ayarı değişti: kabul etmiş projeler izler, görünen proje sorulur. / The setting changed: projects that agreed follow, the visible one is asked. */
  async languageChanged(): Promise<void> {
    await this.followAll(false);
    await this.look(true);
  }

  /** Görünen dosyaların projelerine bakar; proje başına en çok bir soru çıkar. / Looks at the projects of the visible files; at most one question per project. */
  async look(dialog: boolean): Promise<void> {
    this.showStatus();
    for (const { document } of vscode.window.visibleTextEditors) {
      if (this.closed || !isSarmalFile(document) || okunmazMuhurlu(document.uri.fsPath)) continue;
      const language = this.options.language(), decision = this.decisionFor(document.uri.fsPath);
      if (!decision) continue;
      const { project, choice, record } = decision;
      // Kapanan bir pencerenin yarım bıraktığı iş, aynı yöne gidiyorsa burada sürer. / Work a closed window left behind goes on here when it has the same direction.
      if (record?.open) { if (record.open.language === (await this.goalOf(project))?.language && !this.waiting.has(project.root) && !this.isBlocked(project)) await this.goOn(project); continue; }
      const key = `${this.choices.key(project)}|${language}`;
      if (choice || this.settled.has(key) || gitIsBusy(project.git, gitProgram())) continue;
      this.settled.add(key);
      const survey = await this.foreign(project, language);
      if (survey && !this.closed) await this.ask(project, survey, dialog);
    }
  }

  /** Dosyaları öteki dildeyse ölçümü; değilse tanımsız. / The survey when its files are in the other language, otherwise undefined. */
  private async foreign(project: LanguageProject, language: Lang): Promise<Survey | undefined> {
    const own = rootLanguage(project);
    if (own === language) return undefined;
    const survey = await this.survey(project, language);
    if (survey.trouble) this.log(survey.trouble, project.root);
    return survey.files > (own === undefined ? survey.already : 0) ? survey : undefined;
  }
  private survey(project: LanguageProject, language: Lang): Promise<Survey> { return surveyProject(project, language, this.options.storage, this.answeredInside(project), gitProgram()); }

  /** Bu projenin içinde kendi yolunda giden projeler. / Projects inside this one that go their own way. */
  private answeredInside(project: LanguageProject): string[] {
    return this.known.filter((p) => p.root !== project.root && isInside(project.root, p.root) && this.hasOwnAnswer(p)).map((p) => p.root);
  }

  /** Çalışma alanındaki projeler; iç içe olanların yalnız en dıştakisi. / The projects of the workspace; of nested ones only the outermost. */
  private async workspaceProjects(): Promise<LanguageProject[]> {
    const roots = await vscode.workspace.findFiles("**/{*_anadizin.sar,*_main.sar,ana.sar}", "**/{node_modules,.*,dist,out}/**");
    const found = new Map<string, LanguageProject>();
    for (const uri of roots) { const p = projectsAround(uri.fsPath, workspaceFolders())[0]; if (p) found.set(p.root, p); }
    this.known = [...found.values()];
    return this.known.filter((p) => !this.known.some((q) => q !== p && isInside(q.root, p.root) && p.git?.worktree === q.git?.worktree));
  }

  private async followAll(start: boolean): Promise<void> {
    await this.workspaceProjects();
    // Dıştaki proje çalışma alanının üstünde de olabilir. / An outer project may also be above the workspace.
    const files = [...this.known.map((p) => join(p.root, "x.sar")), ...vscode.window.visibleTextEditors.filter((e) => isSarmalFile(e.document)).map((e) => e.document.uri.fsPath)];
    const projects = new Map(files.flatMap((file) => projectsAround(file, workspaceFolders())).map((p) => [p.root, p])), told = new Set<string>();
    const late = new Map<string, { goal: Goal; projects: LanguageProject[] }>();
    for (const project of [...projects.values()].sort((a, b) => a.root.length - b.root.length)) {
      if (this.closed) return;
      const goal = await this.goalOf(project);
      if (!goal) { if (start) { await this.checkGit(project, told); await dropDeadLock(project, this.options.storage); } continue; }
      if (this.choices.record(project)?.open?.left?.length) { await this.goOn(project); continue; }
      const key = `${goal.language} ${goal.answer}`, group = late.get(key) ?? { goal, projects: [] };
      late.set(key, group);
      group.projects.push(project);
    }
    for (const { goal, projects: group } of late.values()) await this.carry(group, goal, "by itself");
  }

  /** Projenin şimdi gitmesi gereken yer; yerindeyse tanımsız. / Where the project has to go now; undefined when it is there. */
  private async goalOf(project: LanguageProject): Promise<Goal | undefined> {
    const now = this.options.language(), record = this.choices.record(project), own = this.choices.answer(project), open = record?.open, answer = open?.answer ?? own;
    // Durdurma ve geri alma yönünü korur; olağan değişim bugünkü dile gider. / Stop and Undo keep their direction; an ordinary switch goes to the language of now.
    if (open) return answer && { language: answer === "keep" ? open.language : now, answer };
    if (own !== "follow") return undefined;
    let shown = record && record.view !== "stored" ? record.view : rootLanguage(project);
    if (!shown) { const { files, already } = await this.survey(project, now); shown = files > already ? otherLanguage(now) : now; }
    return shown === now ? undefined : { language: now, answer: "follow" };
  }

  // ── SORU / THE QUESTION ────────────────────────────────────────────────────

  private async ask(project: LanguageProject, survey: Survey, dialog: boolean): Promise<void> {
    const language = this.options.language(), t = this.texts, before = this.choices.answer(project), others: LanguageProject[] = [];
    for (const p of await this.workspaceProjects()) {
      if (p.root !== project.root && !this.hasOwnAnswer(p) && !gitIsBusy(p.git, gitProgram()) && await this.foreign(p, language)) others.push(p);
    }
    const storage = !project.git ? t.detailNoGit : !survey.stored ? t.detailNotStored : survey.home !== language ? t.detailGit : "";
    const detail = [t.detail(survey.files), storage].filter(Boolean);
    const one: vscode.MessageItem = { title: t.translate }, all: vscode.MessageItem = { title: t.translateAll(others.length + 1) }, keep: vscode.MessageItem = { title: t.keep, isCloseAffordance: true };
    const buttons = others.length > 0 ? [one, all, keep] : [one, keep];
    // Bildirim ayrıntı satırı göstermez; orada her şey tek metindir. / A notification has no detail line, so everything is one text there.
    const answer = dialog
      ? await vscode.window.showInformationMessage(t.question(project.name), { modal: true, detail: detail.join("\n\n") }, ...buttons)
      : await vscode.window.showInformationMessage([t.question(project.name), ...detail].join(" "), ...buttons);
    if (this.closed) return;                                     // pencere kapanırken cevap sayılmaz / closing the window is no answer
    if (answer === one || answer === all) { await this.carry(answer === all ? [project, ...others] : [project], { language, answer: "follow" }, "translate"); return; }
    // Soru dururken başka bir pencere cevaplamış olabilir. / Another window may have answered while the question stood here.
    if (this.choices.answer(project) === before && !this.choices.record(project)?.open) this.remember(project, "keep");
    this.showStatus();
  }

  private remember(project: LanguageProject, answer: Answer): boolean {
    try { this.choices.setAnswer(project, answer); return true; }
    catch (error) { this.log(error, project.root); this.explain(project, { state: "failed", error }, "translate", async () => { if (this.remember(project, answer)) this.showStatus(); }); return false; }
  }

  // ── ÇEVİRİ / THE TRANSLATION ───────────────────────────────────────────────

  private request(project: LanguageProject, { language, answer }: Goal, progress?: (done: number, total: number) => void): TranslationRequest {
    const git = gitProgram();
    return {
      project, language, answer, original: rootLanguage(project) ?? otherLanguage(language), storage: this.options.storage, filter: this.options.filter,
      except: this.answeredInside(project), ...(git ? { git } : {}), host: { openFile, log: (error, path) => { this.log(error, path ?? project.root); }, ...(progress ? { progress } : {}) },
    };
  }

  private queue: Promise<unknown> = Promise.resolve();
  /** Pencerenin dosya işleri sırayla yürür. / The file work of this window runs one by one. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.queue.then(work);
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  /** Dosyaları değiştiren tek yol; hiç fırlatmaz. / The only way files are changed; it never throws. */
  private bring(project: LanguageProject, goal: Goal, occasion: Occasion, quiet = false): Promise<DoneResult | Unfinished> {
    return this.inTurn(async () => {
      let outcome: DoneResult | Unfinished;
      try {
        await this.workspaceProjects();                          // iç projelerin cevapları bu arada değişmiş olabilir / answers of inner projects may have changed
        outcome = quiet ? await translateProject(this.request(project, goal)) : await this.withProgress((progress) => translateProject(this.request(project, goal, progress)));
      } catch (error) { outcome = { state: "failed", error }; }
      if ("error" in outcome) this.log(outcome.error, project.root);
      if (outcome.state !== "locked" && outcome.state !== "git-busy") this.options.onFinished?.();
      if (outcome.state === "done" && goal.language === outcome.original) {
        for (const { path } of outcome.changed) { const doc = documentOf(path); if (doc) this.broughtHome.set(pathKey(path), documentLanguage(doc)); }
      }
      this.waitFor(project, outcome, { goal, occasion });
      return outcome;
    });
  }

  private withProgress<T>(work: (progress: (done: number, total: number) => void) => Promise<T>): Promise<T> {
    const t = this.texts;
    return Promise.resolve(vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "" }, (report) => {
      let last = 0;
      return work((i, n) => {
        const now = Math.floor((i / n) * 100);
        if (i !== 1 && i !== n && now === last) return;
        report.report({ message: t.progress(i, n), increment: Math.max(0, now - last) });
        last = now;
      });
    }));
  }

  /** Her projeyi hedefine götürür ve tek sonuç gösterir. / Takes every project to its goal and shows one result. */
  private async carry(projects: readonly LanguageProject[], goal: Goal, occasion: Occasion): Promise<void> {
    const done: Done[] = [];
    for (const project of projects) {
      this.settled.add(`${this.choices.key(project)}|${this.options.language()}`);
      const before = this.choices.answer(project), outcome = await this.bring(project, goal, occasion);
      if (outcome.state === "done") done.push({ ...outcome, project, before });
      else this.explain(project, outcome, occasion, () => this.carry([project], goal, occasion));
    }
    this.showStatus();
    if (done.length > 0) this.tell(done, goal, occasion);
  }

  /** "Geri al": geçiş bütünüyle geri yürür. Proje dilini değiştirmediyse yalnız çevrilen dosyalar özgün hâline döner. / "Undo": the switch goes back as a whole. When the project did not change its language only the translated files return to their originals. */
  private async takeBack(done: readonly Done[], { language }: Goal): Promise<void> {
    const back: Goal = { language: otherLanguage(language), answer: "keep" }, switched = done.filter((d) => d.switched).map((d) => d.project);
    if (switched.length > 0) await this.carry(switched, back, "undo");
    for (const d of done) if (!d.switched) await this.restore(d, back);
  }
  private restore(done: Done, back: Goal): Promise<void> {
    const { project, before, translated } = done, again = (): Promise<void> => this.restore(done, back);
    return this.alone(project, "failed", again, async () => {
      const outcome = await this.withProgress((progress) => restoreFiles(this.request(project, back, progress), translated));
      if (outcome.state !== "done") { this.explain(project, outcome, "undo", again); return; }
      this.options.onFinished?.();
      if (!this.remember(project, before ?? "keep")) return;
      this.showStatus();
      this.tell([{ ...outcome, project, before }], back, "undo");
    });
  }

  // ── BEKLEYEN İŞ / WORK THAT WAITS ──────────────────────────────────────────

  private readonly waiting = new Map<string, Waiting>();
  /** Git meşgul olduğu için yeniden ölçülemeyen dosyalar. / Files that could not be measured again because git was busy. */
  private readonly unmeasured = new Set<string>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private visit: Promise<void> | undefined;

  private waitFor(project: LanguageProject, outcome: DoneResult | Unfinished, wish: NonNullable<Waiting["wish"]>): void {
    const old = this.waiting.get(project.root), byHand = wish.occasion !== "by itself", tries = (old?.tries ?? 0) + 1, later = Date.now() + 1_000 * 2 ** Math.min(tries, 6);
    // Birleştirme sırasında elle istenen iş kendiliğinden sürmez: cümle kullanıcıya düğmeyi gösterir. Kayıttaki iş ise beklemeyi sürdürür.
    // Work asked for by hand during a merge does not go on by itself: the sentence shows the button. Work in the record goes on waiting.
    if (outcome.state === "git-busy" && byHand && old && !old.wish) return;
    this.waiting.delete(project.root);
    const keep = (entry: Pick<Waiting, "wish" | "next"> & { files?: ReadonlyMap<string, string>; untold: boolean }): void => { if (!this.closed) this.waiting.set(project.root, { project, tries, files: new Map(), ...entry }); };
    if (outcome.state === "done") {
      const passing = outcome.trouble !== undefined || outcome.left.some((f) => PASSING.has(f.reason));
      if (!outcome.finished) keep({ files: outcome.waits, untold: false, ...(passing ? { next: later } : {}) });
    } else if (outcome.state === "locked" || (outcome.state === "git-busy" && !byHand)) keep({ wish, untold: true });
    else if (outcome.state !== "git-busy" && this.choices.record(project)?.open) keep({ next: later, untold: true });
    this.keepTime();
  }

  private keepTime(): void {
    if (this.closed || (this.waiting.size === 0 && this.unmeasured.size === 0)) { clearInterval(this.timer); this.timer = undefined; return; }
    this.timer ??= setInterval(() => { if (!this.visit) void this.revisit(); }, 1_000);
  }

  private isBlocked(project: LanguageProject): boolean {
    const { git } = project, indexIsLocked = (): boolean => git !== undefined && existsSync(join(git.directory, "index.lock"));
    if (git && indexIsLocked()) clearDeadIndexWork(git.directory);
    return indexIsLocked() || gitIsBusy(git, gitProgram()) || lockIsHeld(project, this.options.storage);
  }
  private isDue({ project, wish, files, next }: Waiting): boolean {
    if (this.isBlocked(project)) return false;
    // Yazılmakta olan dosya kaydedilmesini bekler. / A file that is being typed waits for its save.
    return wish !== undefined || (next !== undefined && Date.now() >= next) || [...files].some(([path, then]) => { const now = stateOf(path, { openFile }); return now !== then && !now.endsWith(UNSAVED); });
  }

  /** Engeli kalkan işler sürer. / Work whose obstacle is gone goes on. */
  private async revisit(): Promise<void> {
    while (this.visit) await this.visit;
    this.visit = (async () => {
      for (const entry of [...this.waiting.values()]) {
        if (this.closed || this.waiting.get(entry.project.root) !== entry || !this.isDue(entry)) continue;
        await this.tryAgain(entry);
      }
      for (const path of [...this.unmeasured]) { this.unmeasured.delete(path); await this.measureAgain(path); }
    })().catch((error: unknown) => { this.log(error); });
    await this.visit;
    this.visit = undefined;
    this.keepTime();
  }

  private async tryAgain({ project, wish, untold }: Waiting): Promise<void> {
    if (wish && wish.occasion !== "by itself") {
      // Çevirme isteği bugünkü dile gider. / The wish to translate goes to the language of now.
      await this.carry([project], wish.goal.answer === "follow" ? { ...wish.goal, language: this.options.language() } : wish.goal, wish.occasion);
      return;
    }
    const goal = wish || this.choices.record(project)?.open ? await this.goalOf(project) : undefined;
    if (!goal) { this.waiting.delete(project.root); return; }    // başka bir pencere bitirmiş / another window has finished it
    if (wish) { await this.carry([project], goal, "by itself"); return; }
    const before = this.choices.answer(project), outcome = await this.bring(project, goal, "by itself", true);
    if (untold && outcome.state === "done") this.tell([{ ...outcome, project, before }], goal, "by itself");
    this.showStatus();
  }

  /** Kayıttaki yarım işi sürdürür; yalnız bekleyen dosyalar kaldıysa sessizce. / Goes on with unfinished work in the record; in silence when only waiting files are left. */
  private async goOn(project: LanguageProject): Promise<void> {
    const goal = await this.goalOf(project);
    if (!goal) return;
    if (!this.choices.record(project)?.open?.left?.length) { await this.carry([project], goal, "by itself"); return; }
    await this.bring(project, goal, "by itself", true);
    this.showStatus();
  }

  /** Kaydetmeden sonra: bekleyen iş artık yapılabilir mi? / After a save: can waiting work be done now? */
  async saved(): Promise<void> { if (this.waiting.size > 0) await this.revisit(); }

  /** Kaydetme dosyanın yalnız dilini değiştirdiyse git onu yeniden ölçer. / When a save changed only the language of a file, git measures it again. */
  async measureAgain(path: string): Promise<void> {
    const project = this.closed ? undefined : this.decisionFor(path)?.project;
    if (!project?.git || !this.choices.record(project)) return;
    try { await this.options.filter.refresh(project, [path]); }
    catch (error) {
      this.log(error, path);
      if (troubleOf(error) === "git-locked") { this.unmeasured.add(path); this.keepTime(); }
    }
  }

  // ── GİT YARDIMCISI / THE GIT HELPER ────────────────────────────────────────

  /** Kaydı yitmiş, fakat dosyaları hâlâ öteki dilde duran projenin evi. / The home of a project whose record is lost while its files are still in the other language. */
  private async lostHome(project: LanguageProject): Promise<Lang | undefined> {
    return project.git && !this.choices.record(project) ? await strandedHome(project, gitProgram()) : undefined;
  }

  private async checkGit(project: LanguageProject, told: Set<string>): Promise<void> {
    const { git } = project, record = this.choices.record(project), answer = this.choices.answer(project);
    if (!git || gitIsBusy(git, gitProgram()) || answer === undefined && (!record || projectsAround(project.root, workspaceFolders()).some((p) => p.root !== project.root && this.choices.record(p)))) return;
    let state: GitHealth;
    try { state = await this.options.filter.check(project); } catch (error) { this.log(error, project.root); return; }
    if (state === "lost" || (answer === "follow" && await this.lostHome(project) !== undefined)) {
      await this.bring(project, { language: rootLanguage(project) ?? this.options.language(), answer: answer ?? "keep" }, "by itself", true);
      return;
    }
    if (state === "idle") {
      // Süzgeci isteyen son ağaç silinmiş. Kilit başkasındaysa sonraki açılış kaldırır. / The last tree that wanted the filter was deleted. When another window has the lock the next start removes it.
      const unlock = await lockProject(project, this.options.storage);
      try { if (unlock) await this.options.filter.remove(project, this.answeredInside(project)); } catch (error) { this.log(error, project.root); } finally { unlock?.(); }
      return;
    }
    if (state === "healthy" || !record || record.view === "stored") return;
    const t = this.texts, now = otherLanguage(record.repository);
    if (state === "language-changed") { this.offer("warning", t.repositoryChanged(project.name, now), [{ title: t.storeAs(now), run: () => this.storeAs(project, now) }]); return; }
    if (told.has(git.worktree)) return;                          // bütün depoyu bir kez anlatmak yeter / telling it once for the repository is enough
    told.add(git.worktree);
    if (typeof state === "object") this.offer("warning", t.otherTool(state.otherTool), [{ title: t.stopTranslating, run: () => this.stop(project) }]);
    else this.offer("warning", state === "stopped" ? t.filterStopped : t.filterBroken(record.view), [{ title: t.repair, run: () => this.repair(project) }]);
  }

  private repair(project: LanguageProject): Promise<void> {
    return this.alone(project, "filter-failed", () => this.repair(project), async () => {
      const record = this.choices.record(project);
      if (record && record.view !== "stored") await this.options.filter.install(project, record.view, record.repository, this.answeredInside(project));
    });
  }
  private storeAs(project: LanguageProject, repository: Lang): Promise<void> {
    return this.alone(project, "filter-failed", () => this.storeAs(project, repository), async () => {
      const record = this.choices.record(project);
      if (!record || record.view === "stored") return;
      await this.options.filter.storeAs(project, record.view, repository);
      this.choices.setRecord(project, { ...record, repository }, this.answeredInside(project));
    });
  }
  /** Çeviri olmayan iş de kilidi alır; kilit başkasındaysa bekler. / Work that is no translation takes the lock too, and waits when another window has it. */
  private async alone(project: LanguageProject, failure: "failed" | "filter-failed", again: () => Promise<void>, work: () => Promise<void>): Promise<void> {
    try {
      let unlock: (() => void) | undefined;
      for (let told = false; !(unlock = await lockProject(project, this.options.storage)); told = true) {
        if (this.closed) return;
        if (!told) this.offer("info", this.texts.locked);
        await new Promise((done) => { setTimeout(done, 500); });
      }
      try { await work(); } finally { unlock(); }
    } catch (error) { this.log(error, project.root); this.explain(project, { state: failure, error }, "translate", again); }
  }

  // ── CÜMLELER / WHAT THE USER READS ─────────────────────────────────────────

  /** Bir cümleyi düğmeleriyle sunar; cevap başka işi bekletmez. / Offers a sentence with its buttons; the answer holds no other work up. */
  private offer(kind: "info" | "warning", text: string, actions: readonly Action[] = []): void {
    const ask = async (): Promise<void> => {
      for (;;) {
        const titles = actions.map((a) => a.title), title = kind === "info" ? await vscode.window.showInformationMessage(text, ...titles) : await vscode.window.showWarningMessage(text, ...titles);
        const action = actions.find((a) => a.title === title);
        if (!action || this.closed) return;
        await action.run();
        if (!action.stays) return;
      }
    };
    void ask().catch((error: unknown) => { this.log(error); });
  }
  private details(): Action { return { title: this.texts.showDetails, run: () => { this.options.showLog?.(); }, stays: true }; }

  private tell(done: readonly Done[], goal: Goal, occasion: Occasion): void {
    const t = this.texts, stays = otherLanguage(goal.language), left = done.flatMap((d) => d.left), unsaved = done.flatMap((d) => d.changed).filter((f) => f.unsaved);
    const count = done.reduce((sum, d) => sum + d.translated.length, 0), trouble = done.find((d) => d.trouble)?.trouble;
    // Cümle okuyanın dilindedir; dosyalar okuyanın dilindeyse olağan sonuç cümlesi doğrudur. / The sentence is in the reader's language; when the files are too, the ordinary result is the true one.
    const result = goal.language === this.options.language() ? t.result(count) : t.undone(count);
    if (count === 0 && left.length === 0 && !trouble) {
      if (occasion !== "by itself") this.offer("info", goal.answer === "follow" ? t.already(done[0]!.project.name) : this.choices.answer(done[0]!.project) === "keep" ? t.stopped(done[0]!.project.name) : result);
      return;
    }
    const text = [
      count > 0 ? result : "",
      left.length > 0 ? t.leftOut(left.length, stays, [...new Set(left.map((f) => f.reason))]) : "",
      unsaved.length > 0 ? t.unsaved(unsaved.length) : "",
      !trouble ? "" : trouble === "git-locked" ? t.indexBusy : t.unfinished(trouble),
    ].filter(Boolean).join(" ");
    const again = done.filter((d) => (d.trouble && d.trouble !== "git-locked") || d.left.some((f) => WORTH_RETRYING.has(f.reason))).map((d) => d.project);
    const unsavedPaths = new Set(unsaved.map((f) => f.path));
    const files = [
      ...left.map((f) => ({ path: f.path, note: t.leftReason(f.reason, stays) })),
      ...unsaved.map((f) => ({ path: f.path, note: t.unsavedFile })),
      ...done.flatMap((d) => d.translated).filter((path) => !unsavedPaths.has(path)).map((path) => ({ path, note: "" })),
    ];
    this.offer(left.length > 0 || again.length > 0 ? "warning" : "info", text, [
      ...(again.length > 0 ? [{ title: t.tryAgain, run: () => this.carry(again, goal, occasion) }] : []),
      ...(goal.answer === "follow" && count > 0 ? [{ title: t.undo, run: () => this.takeBack(done, goal) }] : []),
      ...(goal.answer === "follow" || left.length > 0 || unsaved.length > 0 ? [{ title: t.showFiles, run: () => this.showFiles(files), stays: true }] : []),   // "Geri al" sonra da sunulur / "Undo" is offered afterwards too
      ...(text.includes(t.showDetails) ? [this.details()] : []),
    ]);
  }

  private async showFiles(files: readonly { path: string; note: string }[]): Promise<void> {
    const picked = await vscode.window.showQuickPick(
      files.map((f) => {
        const label = basename(f.path), where = vscode.workspace.asRelativePath(f.path);
        return { label, description: where === label ? undefined : where, detail: f.note || undefined, path: f.path };   // kökteki dosyanın adı bir kez yazılır / the name of a file at the root is written once
      }),
      { title: this.texts.filesTitle, matchOnDescription: true });
    if (picked) await vscode.window.showTextDocument(vscode.Uri.file(picked.path), { preview: true });
  }

  /** İlk dosyadan önce duran iş: ne olduğu, ne yapılabileceği ve ona yarayan düğme. / Work that stopped before the first file: what happened, what can be done, and the button for it. */
  private explain(project: LanguageProject, outcome: Unfinished, occasion: Occasion, again: () => Promise<void>): void {
    const t = this.texts, record = this.choices.record(project), retry: Action = { title: t.tryAgain, run: again };
    // Beklediği bir kez söylenir. / That it waits is told once.
    if (outcome.state === "locked") { if (occasion !== "by itself" && this.waiting.get(project.root)?.tries === 1) this.offer("info", t.locked); return; }
    if (!("error" in outcome)) {
      if (occasion === "by itself") this.offer("warning", t.gitBusyLater);
      else if (occasion === "undo") this.offer("warning", t.gitBusyUndo, [{ ...retry, title: t.undo }]);
      else this.offer("warning", occasion === "stop" ? t.gitBusyStop : t.gitBusy, [retry]);
      return;
    }
    const { error } = outcome, trouble = troubleOf(error), refusal = error instanceof Refusal ? error : undefined, foreign = refusal?.reason.startsWith("foreign-") ?? false;
    const path = (error as NodeJS.ErrnoException).path, inGit = project.git !== undefined && path !== undefined && isInside(project.git.common, path);
    if (refusal && LASTING_REFUSALS.has(refusal.reason) && !record) { try { this.choices.setAnswer(project, "keep"); } catch (e) { this.log(e, project.root); } this.showStatus(); }
    const text = refusal?.reason === "foreign-filter" && record ? t.otherTool(refusal.detail)
      : !refusal && record?.open && ["no-space", "no-permission", "unknown"].includes(trouble) ? t.unfinished(trouble)
      : outcome.state === "filter-failed" || inGit || trouble === "git-missing" || trouble === "git-locked" ? t.filterRefused(refusal?.reason ?? trouble, refusal?.detail)
      : t.failed(trouble);
    this.offer("warning", text, [
      ...(text.includes(t.showDetails) ? [this.details()] : []),
      ...(!foreign ? [retry] : record ? [{ title: t.stopTranslating, run: () => this.stop(project) }] : []),
    ]);
  }

  // ── KOMUTLAR VE DURUM ÇUBUĞU / COMMANDS AND STATUS BAR ─────────────────────

  /** Etkin dosyanın projesi; yoksa kullanıcı seçer. / The project of the active file, otherwise the user chooses. */
  private async pickProject(): Promise<LanguageProject | undefined> {
    const doc = vscode.window.activeTextEditor?.document;
    const active = doc && isSarmalFile(doc) ? this.decisionFor(doc.uri.fsPath)?.project : undefined, projects = await this.workspaceProjects();
    if (active) return active;
    if (projects.length === 0) { this.offer("info", this.texts.noProject); return undefined; }
    if (projects.length === 1) return projects[0];
    return (await vscode.window.showQuickPick(projects.map((project) => ({ label: project.name, description: project.root, project })), { title: this.texts.chooseProject }))?.project;
  }

  /** Çevirme komutu ve durum çubuğu. / The command and the status bar. */
  async translateCommand(): Promise<void> {
    const project = await this.pickProject();
    if (project) await this.translateByHand(project);
  }
  private async translateByHand(project: LanguageProject): Promise<void> {
    const language = this.options.language(), t = this.texts, again = (): Promise<void> => this.translateByHand(project);
    if (gitIsBusy(project.git, gitProgram())) { this.explain(project, { state: "git-busy" }, "translate", again); return; }
    const survey = await this.survey(project, language), record = this.choices.record(project);
    if (survey.trouble) { this.log(survey.trouble, project.root); this.explain(project, { state: "filter-failed", error: survey.trouble }, "translate", again); return; }
    if (survey.files === 0 && !record?.open) { this.offer("info", survey.others > 0 ? t.asStored(project.name, survey.others) : t.already(project.name)); return; }
    // Kilidi bekleyen proje de kabul edilmiştir. / A project that waits for the lock was agreed to as well.
    if (record?.open || this.choices.answer(project) === "follow" || this.waiting.get(project.root)?.wish?.goal.answer === "follow") await this.carry([project], { language, answer: "follow" }, "translate");
    else await this.ask(project, survey, true);
  }

  /** Çeviriyi kapatma komutu: dosyalar ilk diline döner ve git yardımcısı kalkar. / Stops translating: the files get their first language back and the git helper goes. */
  async stopCommand(): Promise<void> {
    const project = await this.pickProject();
    if (!project) return;
    if (this.choices.answer(project) !== "follow" && !this.choices.record(project)) this.offer("info", this.texts.notFollowing(project.name));
    else await this.stop(project);
  }
  private async stop(project: LanguageProject): Promise<void> {
    const home = this.choices.record(project)?.repository ?? await this.lostHome(project);
    if (home !== undefined) { await this.carry([project], { language: home, answer: "keep" }, "stop"); return; }
    if (this.remember(project, "keep")) this.offer("info", this.texts.stopped(project.name));   // dosyalar zaten evinde / the files are at home already
    this.showStatus();
  }

  /** Görünen dosya öteki dilde kalmışsa durum çubuğu söyler. / The status bar tells when the visible file stays in the other language. */
  showStatus(): void {
    if (this.closed) return;
    const doc = vscode.window.activeTextEditor?.document, language = this.options.language(), t = this.texts;
    const decision = doc && isSarmalFile(doc) ? this.decisionFor(doc.uri.fsPath) : undefined;
    if (decision?.choice?.answer === "keep" && (decision.language ?? rootLanguage(decision.project)) === otherLanguage(language)) {
      this.status.text = t.statusBar;
      this.status.tooltip = t.statusBarTip(decision.project.name);
      this.status.show();
    } else this.status.hide();
  }
}
