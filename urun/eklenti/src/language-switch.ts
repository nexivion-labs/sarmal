// ═══════════════════════════════════════════════════════════════════════════
// language-switch.ts — proje dosyalarının dil değişimi / the language switch of project files
//
//   Eklentinin dili değişince paneller hemen değişir (dil.ts). Dosyalar ise ancak
//   kullanıcı kabul edince çevrilir: proje başına tek soru, hatırlanan cevap,
//   sonucun yanında "Geri al". Kabul edilmiş proje sonraki değişimleri sormadan izler.
//   When the language changes the panels follow at once (dil.ts). Files are translated
//   only after the user agrees: one question per project, a remembered answer and
//   "Undo" next to the result. A project that agreed follows later switches unasked.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { basename, join } from "node:path";
import { okunmazMuhurlu } from "../../cekirdek/src/kimlik.ts";
import { findProjectLanguage } from "../../cekirdek/src/project-language.ts";
import type { TextEdit } from "../../cekirdek/src/translate-text.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { bicimAskisi } from "./bicimlendir.ts";
import * as gitFilter from "./git-filter.ts";
import { gitIndex, gitIsBusy, LanguageChoices, otherLanguage, projectsAround, pruneOriginals, type LanguageChoice, type LanguageProject } from "./language-project.ts";
import {
  countFiles, translateProject, undoTranslation,
  type ChangedFile, type GitFilter, type OpenFile, type TranslationRequest, type TranslationResult,
} from "./project-translation.ts";
import { SWITCH_TEXTS, type SwitchTexts } from "./language-switch-texts.ts";

export const TRANSLATE_COMMAND = "sarmal.translateProjectFiles";
export const STOP_COMMAND = "sarmal.stopTranslatingProject";

/** Git süzgecinin proje klasörüne bağlanmış yüzü. / The git filter, bound to the folder of the project. */
export const gitFilterWith = (options: gitFilter.FilterOptions = {}): GitFilter => ({
  async install(project, language, original, kept) {
    const root = project.git!.worktree;
    let result = await gitFilter.install(root, language, { ...options, folder: project.root });
    // Kök dosya dilini söylemiyorsa dosyaların bugünkü dili geçerlidir. / When the root file does not tell, today's language of the files counts.
    if (!result.ok && result.reason === "language-unknown") result = await gitFilter.install(root, language, { ...options, folder: project.root, repositoryLanguage: original });
    if (!result.ok) throw new Error(result.detail || result.reason);
    // Kendi cevabı "kalsın" olan iç proje depodaki hâliyle görünmeyi sürdürür. / An inner project that said keep goes on being shown as stored.
    for (const folder of kept) await gitFilter.remove(root, { ...options, folder });
    const covering = result.projects.filter((p) => p.view === language).sort((a, b) => b.folder.length - a.folder.length);
    const folder = project.root === root ? "" : project.root.slice(root.length + 1).replaceAll("\\", "/");
    return (covering.find((p) => p.folder === folder) ?? covering[0])?.repository ?? original;
  },
  refresh: (project, paths) => gitFilter.refreshIndex(project.git!.worktree, paths, options),
  async remove(project, except) {
    const root = project.git!.worktree;
    if (project.root !== root) { await gitFilter.remove(root, { ...options, folder: project.root }); return; }
    if (except.length === 0) { await gitFilter.remove(root, options); return; }
    // Deponun tamamı bırakılır, kendi cevabı olan iç projeler kalır. / The whole repository is released except the inner projects with their own answer.
    for (const p of (await gitFilter.status(root, options)).projects) {
      const folder = join(root, p.folder);
      if (p.view !== "stored" && !except.some((e) => folder === e || folder.startsWith(`${e}/`))) await gitFilter.remove(root, { ...options, folder });
    }
  },
  async check(project) {
    const { healthy, problems } = await gitFilter.status(project.git!.worktree, options);
    // Bozuk kurulum önce onarılır; dil sorusu ancak ondan sonra güvenilirdir. / A damaged installation is repaired first; only then the language can be trusted.
    return healthy ? "healthy" : problems.length === 1 && problems[0] === "repository-language-changed" ? "language-changed" : "broken";
  },
  async storeAs(project, language, repository) {
    const result = await gitFilter.install(project.git!.worktree, language, { ...options, folder: project.root, repositoryLanguage: repository });
    if (!result.ok) throw new Error(result.detail || result.reason);
  },
});
export const REAL_GIT_FILTER: GitFilter = gitFilterWith();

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

function openFile(path: string): OpenFile | undefined {
  const doc = vscode.workspace.textDocuments.find((d) => isSarmalFile(d) && d.uri.fsPath === path && isInEditor(d));
  return doc && { text: () => doc.getText(), isDirty: () => doc.isDirty, edit: (edits) => applyToDocument(doc, edits), save: () => saveUnformatted(doc) };
}

export interface SwitchOptions {
  language: () => Lang;
  storage: string;
  filter: GitFilter;
  /** Dosyalar değişti; denetim bir kez koşsun. / The files changed; let the audit run once. */
  onFinished?: () => void;
}

/** Bir dosyanın dili için geçerli karar. / The decision that counts for a file. */
export interface FileDecision { project: LanguageProject; choice: LanguageChoice | undefined; /** Projenin izlediği dil. / The language the project follows. */ language: Lang | undefined }

export class LanguageSwitch implements vscode.Disposable {
  private readonly options: SwitchOptions;
  readonly choices: LanguageChoices;
  private readonly status: vscode.StatusBarItem;
  /** Bu pencerede sorulan ya da bakılan projeler: anahtar ve dil. / Projects asked or checked in this window: key and language. */
  private readonly settled = new Set<string>();
  private closed = false;

  constructor(options: SwitchOptions) {
    this.options = options;
    this.choices = new LanguageChoices(options.storage);
    this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.status.command = TRANSLATE_COMMAND;
  }
  dispose(): void { this.closed = true; this.status.dispose(); }

  private get texts(): SwitchTexts { return SWITCH_TEXTS[this.options.language()]; }

  decisionFor(file: string): FileDecision | undefined {
    const around = projectsAround(file, workspaceFolders());
    if (around.length === 0) return undefined;
    const answered = this.choices.nearest(around), project = answered?.project ?? around[0]!, choice = answered?.choice;
    const place = choice?.places[project.root];
    return { project, choice, language: choice?.answer === "follow" && place && place.pending === undefined ? place.language : undefined };
  }

  // ── NE ZAMAN / WHEN ────────────────────────────────────────────────────────

  /** Açılış: yarım kalan ve dili değişmiş projeler tamamlanır, git yardımcısı yoklanır, görünen dosya için sorulur. / Start: finish what is pending, check the git helper, ask for the visible file. */
  async start(): Promise<void> {
    pruneOriginals(this.options.storage);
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
    for (const editor of vscode.window.visibleTextEditors) {
      if (this.closed || !isSarmalFile(editor.document) || okunmazMuhurlu(editor.document.uri.fsPath)) continue;
      const language = this.options.language(), decision = this.decisionFor(editor.document.uri.fsPath);
      if (!decision || decision.choice) continue;
      const key = `${this.choices.key(decision.project)}|${language}`;
      if (this.settled.has(key) || gitIsBusy(decision.project.git)) continue;
      this.settled.add(key);
      const files = await this.foreignFiles(decision.project, language);
      if (files > 0 && !this.closed) await this.ask(decision.project, files, dialog);
    }
  }

  /** Projenin dili öteki dilse öteki dildeki dosya sayısı, değilse sıfır. / Number of files in the other language when that is the language of the project, otherwise zero. */
  private async foreignFiles(project: LanguageProject, language: Lang): Promise<number> {
    const own = findProjectLanguage(project.root);
    if (own === language) return 0;
    const count = await countFiles(project, this.answeredInside(project)), other = count[otherLanguage(language)];
    return own !== undefined || other > count[language] ? other : 0;
  }

  /** Bu projenin içinde kendi cevabı olan projeler. / Projects inside this one that have their own answer. */
  private answeredInside(project: LanguageProject): string[] {
    return this.known.filter((p) => p.root !== project.root && p.root.startsWith(`${project.root}/`) && this.choices.read(p) !== undefined).map((p) => p.root);
  }
  private keptInside(project: LanguageProject): string[] {
    return this.answeredInside(project).filter((root) => this.known.some((p) => p.root === root && this.choices.read(p)?.answer === "keep"));
  }
  private known: LanguageProject[] = [];

  /** Çalışma alanındaki projeler; iç içe olanların yalnız en dıştakisi. / The projects of the workspace; of nested ones only the outermost. */
  private async workspaceProjects(): Promise<LanguageProject[]> {
    const roots = await vscode.workspace.findFiles("**/{*_anadizin.sar,*_main.sar,ana.sar}", "**/{node_modules,.*,dist,out}/**");
    const found = new Map<string, LanguageProject>();
    for (const uri of roots) { const p = projectsAround(uri.fsPath, workspaceFolders())[0]; if (p) found.set(p.root, p); }
    this.known = [...found.values()];
    return this.known.filter((p) => !this.known.some((q) => q !== p && p.root.startsWith(`${q.root}/`) && p.git?.worktree === q.git?.worktree));
  }

  private async followAll(start: boolean): Promise<void> {
    const language = this.options.language();
    await this.workspaceProjects();
    const visible = vscode.window.visibleTextEditors.flatMap((e) => (isSarmalFile(e.document) ? projectsAround(e.document.uri.fsPath, workspaceFolders()) : []));
    const projects = new Map([...this.known, ...visible].map((p) => [p.root, p]));
    const late: LanguageProject[] = [];
    for (const project of projects.values()) {
      const choice = this.choices.read(project), place = choice?.places[project.root];
      if (!choice) continue;
      if (choice.answer === "keep") {
        // Geri alınmış değişim dosyaları deponunkinden başka bir dilde bırakabilir; git yardımcısı o zaman da gereklidir.
        // An undone switch can leave the files in another language than the repository; then the git helper is still needed.
        if (start && project.git && place && place.language !== choice.original) await this.checkGit(project, choice, place.language);
        continue;
      }
      if (place?.language !== language || place.pending !== undefined) late.push(project);
      else if (start && project.git) await this.checkGit(project, choice, language);
    }
    if (late.length > 0) await this.translate(late, language);
  }

  // ── SORU / THE QUESTION ────────────────────────────────────────────────────

  private async ask(project: LanguageProject, files: number, dialog: boolean): Promise<void> {
    const language = this.options.language(), t = this.texts;
    const others: LanguageProject[] = [];
    for (const p of await this.workspaceProjects()) {
      if (p.root !== project.root && !this.choices.read(p) && !gitIsBusy(p.git) && await this.foreignFiles(p, language) > 0) others.push(p);
    }
    const storage = !project.git ? t.detailNoGit : (await gitIndex(project)).size === 0 ? t.detailNotStored : this.repositoryIsOther(project, language) ? t.detailGit : "";
    const detail = [t.detail(files), storage].filter(Boolean);
    const one: vscode.MessageItem = { title: t.translate }, all: vscode.MessageItem = { title: t.translateAll(others.length + 1) }, keep: vscode.MessageItem = { title: t.keep, isCloseAffordance: true };
    const buttons = others.length > 0 ? [one, all, keep] : [one, keep];
    // Bildirim ayrıntı satırı göstermez; orada her şey tek metindir. / A notification has no detail line, so everything is one text there.
    const answer = dialog
      ? await vscode.window.showInformationMessage(t.question(project.name), { modal: true, detail: detail.join("\n\n") }, ...buttons)
      : await vscode.window.showInformationMessage([t.question(project.name), ...detail].join(" "), ...buttons);
    if (this.closed) return;                                     // pencere kapanırken cevap sayılmaz / closing the window is no answer
    if (answer === one || answer === all) { await this.translate(answer === all ? [project, ...others] : [project], language); return; }
    this.remember(project, { answer: "keep" }, otherLanguage(language));
    this.showStatus();
  }

  private repositoryIsOther(project: LanguageProject, language: Lang): boolean {
    return (this.choices.read(project)?.original ?? otherLanguage(language)) !== language;
  }

  private remember(project: LanguageProject, change: Partial<Pick<LanguageChoice, "answer" | "original">>, language: Lang, pending?: Lang): void {
    const old = this.choices.read(project);
    this.choices.write(project, {
      answer: change.answer ?? old?.answer ?? "keep",
      original: change.original ?? old?.original ?? language,
      places: { ...old?.places, [project.root]: { language, ...(pending ? { pending } : {}) } },
    });
  }

  // ── ÇEVİRİ / THE TRANSLATION ───────────────────────────────────────────────

  private request(project: LanguageProject, language: Lang, original: Lang, progress: (done: number, total: number) => void): TranslationRequest {
    return { project, language, original, storage: this.options.storage, filter: this.options.filter, except: this.answeredInside(project), kept: this.keptInside(project), host: { openFile, progress } };
  }

  /** Her projeyi çevirir ve tek sonuç gösterir. / Translates every project and shows one result. */
  async translate(projects: readonly LanguageProject[], language: Lang): Promise<void> {
    const before = new Map<LanguageProject, Lang>(), done: { project: LanguageProject; result: Extract<TranslationResult, { state: "done" }> }[] = [];
    for (const project of projects) {
      const old = this.choices.read(project), from = old?.places[project.root]?.language ?? findProjectLanguage(project.root) ?? otherLanguage(language);
      before.set(project, from === language ? otherLanguage(language) : from);
      this.settled.add(`${this.choices.key(project)}|${language}`);
      this.remember(project, { answer: "follow" }, from, language);
      const result = await this.run((progress) => translateProject(this.request(project, language, this.choices.read(project)!.original, progress)));
      if (result.state !== "done") {
        // Kurulamayan yardımcı her açılışta yeniden denenmez. / A helper that cannot be installed is not tried at every start.
        if (result.state === "filter-failed") this.remember(project, { answer: "keep" }, from);
        this.explain(result, project, language);
        continue;
      }
      this.remember(project, { answer: "follow", original: result.original }, language);
      if (result.filterStays) this.waiting.set(project, result.changed.filter((f) => f.unsaved).map((f) => f.path));
      done.push({ project, result });
    }
    this.showStatus();
    if (done.length > 0) void this.showResult(done, language, before);
  }

  private async run<T>(work: (progress: (done: number, total: number) => void) => Promise<T>): Promise<T> {
    const t = this.texts;
    try {
      return await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "" }, (report) => {
        let last = 0;
        return work((i, n) => {
          const now = Math.floor((i / n) * 100);
          if (i !== 1 && i !== n && now === last) return;
          report.report({ message: t.progress(i, n), increment: now - last });
          last = now;
        });
      });
    } finally { this.options.onFinished?.(); }
  }

  private explain(result: Exclude<TranslationResult, { state: "done" }>, project: LanguageProject, language: Lang): void {
    const t = this.texts;
    if (result.state === "git-busy") void vscode.window.showWarningMessage(t.gitBusy);
    else if (result.state === "locked") void vscode.window.showInformationMessage(t.locked);
    else if (result.state === "filter-failed") {
      const why = result.error instanceof Error ? result.error.message : String(result.error);
      void vscode.window.showWarningMessage(t.filterRefused(why), t.repair).then((answer) => { if (answer === t.repair) return this.translate([project], language); });
    }
  }

  private async showResult(done: readonly { project: LanguageProject; result: Extract<TranslationResult, { state: "done" }> }[], language: Lang, before: ReadonlyMap<LanguageProject, Lang>): Promise<void> {
    const t = this.texts, changed = done.flatMap((d) => d.result.changed), left = done.flatMap((d) => d.result.left), unsaved = changed.filter((f) => f.unsaved);
    if (changed.length === 0 && left.length === 0) return;
    const text = [
      t.result(changed.length),
      left.length > 0 ? t.leftOut(left.length, otherLanguage(language)) : "",
      unsaved.length > 0 ? t.unsaved(unsaved.length) : "",
    ].filter(Boolean).join(" ");
    const buttons = changed.length > 0 ? [t.undo, t.showFiles] : [t.showFiles];
    for (;;) {
      const answer = left.length > 0
        ? await vscode.window.showWarningMessage(text, ...buttons)
        : await vscode.window.showInformationMessage(text, ...buttons);
      if (answer === t.showFiles) {
        await this.showFiles([
          ...left.map((f) => ({ path: f.path, note: t.leftReason(f.reason, otherLanguage(language)) })),
          ...unsaved.map((f) => ({ path: f.path, note: t.unsavedFile })),
          ...changed.filter((f) => !f.unsaved).map((f) => ({ path: f.path, note: "" })),
        ]);
        continue;                                                // liste kapandı; "Geri al" hâlâ sunulur / the list closed; "Undo" is still offered
      }
      if (answer === t.undo) for (const { project, result } of done) await this.takeBack(project, before.get(project)!, result.changed);
      return;
    }
  }

  private async showFiles(files: readonly { path: string; note: string }[]): Promise<void> {
    const picked = await vscode.window.showQuickPick(
      files.map((f) => ({ label: basename(f.path), description: vscode.workspace.asRelativePath(f.path), detail: f.note || undefined, path: f.path })),
      { title: this.texts.filesTitle, matchOnDescription: true });
    if (picked) await vscode.window.showTextDocument(vscode.Uri.file(picked.path), { preview: true });
  }

  /** "Geri al": dosyalar önceki diline döner ve proje orada kalır. / "Undo": the files return to their language and the project stays there. */
  private async takeBack(project: LanguageProject, language: Lang, changed: readonly ChangedFile[]): Promise<void> {
    const original = this.choices.read(project)?.original ?? language;
    this.remember(project, { answer: "keep" }, language);
    const result = await this.run((progress) => undoTranslation(this.request(project, language, original, progress), changed));
    this.reportReturn(project, language, result);
  }

  private reportReturn(project: LanguageProject, language: Lang, result: TranslationResult): void {
    const t = this.texts;
    this.showStatus();
    if (result.state !== "done") { this.explain(result, project, language); return; }
    if (result.filterStays) this.waiting.set(project, result.changed.filter((f) => f.unsaved).map((f) => f.path));
    // Cümle okuyanın dilindedir; dosyalar okuyanın dilindeyse olağan sonuç cümlesi doğrudur. / The sentence is in the reader's language.
    const count = language === this.options.language() ? t.result(result.changed.length) : t.undone(result.changed.length);
    void vscode.window.showInformationMessage([count, result.left.length > 0 ? t.leftOut(result.left.length, otherLanguage(language)) : ""].filter(Boolean).join(" "));
  }

  // ── GİT YARDIMCISI / THE GIT HELPER ────────────────────────────────────────

  /** Kaydedilmemiş dosyaları bekleyen kaldırmalar. / Removals that wait for unsaved files. */
  private readonly waiting = new Map<LanguageProject, readonly string[]>();

  /** Kaydetmeden sonra: bekleyen kaldırma artık yapılabilir mi? / After a save: can a waiting removal be done now? */
  async saved(): Promise<void> {
    for (const [project, paths] of [...this.waiting]) {
      if (vscode.workspace.textDocuments.some((d) => isSarmalFile(d) && d.isDirty && d.uri.fsPath.startsWith(`${project.root}/`))) continue;
      this.waiting.delete(project);
      try { await this.options.filter.remove(project, this.answeredInside(project)); await this.options.filter.refresh(project, paths); }
      catch { this.waiting.set(project, paths); }
    }
  }

  /** Kaydetme dosyanın yalnız dilini değiştirdiyse git onu yeniden ölçer. / When a save changed only the language of a file, git measures it again. */
  async measureAgain(path: string): Promise<void> {
    const decision = this.decisionFor(path);
    if (decision?.project.git && decision.language !== undefined && decision.language !== decision.choice!.original) await this.options.filter.refresh(decision.project, [path]);
  }

  private async checkGit(project: LanguageProject, choice: LanguageChoice, language: Lang): Promise<void> {
    if (language === choice.original) { this.waiting.set(project, []); await this.saved(); return; }
    let state: Awaited<ReturnType<GitFilter["check"]>> = "broken";
    try { state = await this.options.filter.check(project); } catch { /* bozuk sayılır / counts as broken */ }
    if (state === "healthy") return;
    const t = this.texts, failed = (error: unknown): void => { void vscode.window.showErrorMessage(t.filterRefused(error instanceof Error ? error.message : String(error))); };
    if (state === "language-changed") {
      const now = otherLanguage(choice.original), yes = t.storeAs(now);
      void vscode.window.showWarningMessage(t.repositoryChanged(project.name, now), yes).then(async (answer) => {
        if (answer !== yes) return;
        try { await this.options.filter.storeAs(project, language, now); this.remember(project, { original: now }, language); } catch (error) { failed(error); }
      });
      return;
    }
    void vscode.window.showWarningMessage(t.filterBroken, t.repair).then(async (answer) => {
      if (answer !== t.repair) return;
      try { await this.options.filter.install(project, language, choice.original, this.keptInside(project)); }
      catch (error) { failed(error); }
    });
  }

  // ── KOMUTLAR VE DURUM ÇUBUĞU / COMMANDS AND STATUS BAR ─────────────────────

  /** Etkin dosyanın projesi; yoksa kullanıcı seçer. / The project of the active file, otherwise the user chooses. */
  private async pickProject(): Promise<LanguageProject | undefined> {
    const doc = vscode.window.activeTextEditor?.document;
    const active = doc && isSarmalFile(doc) ? this.decisionFor(doc.uri.fsPath)?.project : undefined;
    if (active) return active;
    const projects = await this.workspaceProjects();
    if (projects.length === 0) { void vscode.window.showInformationMessage(this.texts.noProject); return undefined; }
    if (projects.length === 1) return projects[0];
    return (await vscode.window.showQuickPick(projects.map((project) => ({ label: project.name, description: project.root, project })), { title: this.texts.chooseProject }))?.project;
  }

  /** Çevirme komutu ve durum çubuğu. / The command and the status bar. */
  async translateCommand(): Promise<void> {
    const project = await this.pickProject(), language = this.options.language();
    if (!project) return;
    if (gitIsBusy(project.git)) { void vscode.window.showWarningMessage(this.texts.gitBusy); return; }
    const files = (await countFiles(project, this.answeredInside(project)))[otherLanguage(language)];
    if (files === 0) { void vscode.window.showInformationMessage(this.texts.already(project.name)); return; }
    if (this.choices.read(project)?.answer === "follow") await this.translate([project], language);
    else await this.ask(project, files, true);
  }

  /** Çeviriyi kapatma komutu: dosyalar ilk diline döner ve git yardımcısı kalkar. / Stops translating: the files get their first language back and the git helper goes. */
  async stopCommand(): Promise<void> {
    const project = await this.pickProject(), choice = project && this.choices.read(project);
    if (!project) return;
    if (choice?.answer !== "follow") { void vscode.window.showInformationMessage(this.texts.notFollowing(project.name)); return; }
    this.remember(project, { answer: "keep" }, choice.original);
    const result = await this.run((progress) => translateProject(this.request(project, choice.original, choice.original, progress)));
    this.reportReturn(project, choice.original, result);
  }

  /** Görünen dosya öteki dilde kalmışsa durum çubuğu söyler. / The status bar tells when the visible file stays in the other language. */
  showStatus(): void {
    const doc = vscode.window.activeTextEditor?.document, language = this.options.language(), t = this.texts;
    const decision = doc && isSarmalFile(doc) ? this.decisionFor(doc.uri.fsPath) : undefined;
    if (decision?.choice?.answer === "keep" && findProjectLanguage(decision.project.root) === otherLanguage(language)) {
      this.status.text = t.statusBar;
      this.status.tooltip = t.statusBarTip(decision.project.name);
      this.status.show();
    } else this.status.hide();
  }
}
