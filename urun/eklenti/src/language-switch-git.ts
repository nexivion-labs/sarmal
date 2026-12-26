// ═══════════════════════════════════════════════════════════════════════════
// language-switch-git.ts — dil değişiminin git tarafı / the git side of the language switch
//
//   Git süzgecini (git-filter.ts) proje klasörüne bağlar ve VS Code'un kullandığı git'i bulur.
//   Binds the git filter (git-filter.ts) to the folder of the project and finds the git VS Code uses.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { statSync } from "node:fs";
import * as gitFilter from "./git-filter.ts";
import { inTree, type LanguageProject } from "./language-project.ts";
import type { GitFilter } from "./project-translation.ts";

/** VS Code'un git'i: önce `git.path` ayarı, sonra Git eklentisinin bulduğu. Tanımsızsa PATH üzerindeki geçerlidir. / The git of VS Code: the setting `git.path` first, then the one its Git extension found. When undefined the one on the PATH counts. */
export function gitProgram(): string | undefined {
  const isFile = (path: unknown): path is string => { try { return typeof path === "string" && statSync(path).isFile(); } catch { return false; } };
  try {
    const wanted = [vscode.workspace.getConfiguration("git").get<string | string[] | null>("path")].flat().find(isFile);
    if (wanted !== undefined) return wanted;
    const extension = vscode.extensions.getExtension<{ getAPI(version: 1): { git: { path: string } } }>("vscode.git");
    const found = extension?.isActive ? extension.exports.getAPI(1).git.path : undefined;
    return isFile(found) ? found : undefined;
  } catch { return undefined; }                                  // Git eklentisi kapalı / the Git extension is switched off
}

/** Yardımcı bu depoda kurulamıyor; `reason` cümleyi, `detail` içindeki adı seçer. / The helper cannot be set up in this repository; `reason` picks the sentence, `detail` the name in it. */
export class Refusal extends Error {
  readonly reason: gitFilter.RefusalReason;
  readonly detail: string;
  constructor(reason: gitFilter.RefusalReason, detail: string) { super(`${reason}: ${detail}`); this.reason = reason; this.detail = detail; }
}

/** Projenin klasörüne bağlanmış git süzgeci. `given` sınamalar içindir. / The git filter bound to the folder of the project. `given` is for tests. */
export function gitFilterWith(given: gitFilter.FilterOptions = {}): GitFilter {
  const common = (): gitFilter.FilterOptions => { const git = gitProgram(); return { ...(git ? { git } : {}), ...given }; };
  const root = (project: LanguageProject): string => project.git!.worktree;
  return {
    async install(project, language, original, except) {
      const options = { ...common(), folder: project.root, except };
      let result = await gitFilter.install(root(project), language, options);
      // Kök dosya dilini söylemiyorsa dosyaların bugünkü dili geçerlidir. / When the root file does not tell, today's language of the files counts.
      if (!result.ok && result.reason === "language-unknown") result = await gitFilter.install(root(project), language, { ...options, repositoryLanguage: original });
      if (!result.ok) throw new Refusal(result.reason, result.detail);
      const folder = inTree(project, project.root);
      return result.projects.find((p) => p.folder === folder)?.repository ?? original;
    },
    refresh: (project, paths) => gitFilter.refreshIndex(root(project), paths, common()),
    async remove(project, except) { await gitFilter.release(root(project), { ...common(), folder: project.root, except }); },
    async check(project) {
      let state = await gitFilter.status(root(project), common());
      const has = (...names: gitFilter.FilterProblem[]): boolean => names.some((name) => state.problems.includes(name));
      if (state.lost) return "lost";
      if (state.idle) return "idle";
      if (!state.installed || state.healthy) return "healthy";
      if (state.foreign !== undefined) return { otherTool: state.foreign };
      // Yalnız program eskimiş ya da eksikse kullanıcıya soracak bir şey yoktur; onarılamazsa ikinci bakış bunu görür.
      // When only the program is old or missing there is nothing to ask the user; if it cannot be repaired the second look sees that.
      if (!has("configuration-missing") && has("program-missing", "program-outdated", "does-not-run")) {
        await gitFilter.renew(root(project), common()).catch(() => undefined);
        state = await gitFilter.status(root(project), common());
      }
      if (has("configuration-missing")) return "broken";
      if (state.changed?.includes(inTree(project, project.root))) return "language-changed";
      return has("program-missing", "does-not-run") ? "stopped" : "healthy";
    },
    async storeAs(project, language, repository) {
      const result = await gitFilter.install(root(project), language, { ...common(), folder: project.root, repositoryLanguage: repository });
      if (!result.ok) throw new Refusal(result.reason, result.detail);
    },
  };
}
export const REAL_GIT_FILTER: GitFilter = gitFilterWith();
