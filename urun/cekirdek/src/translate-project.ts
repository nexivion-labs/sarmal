// ═══════════════════════════════════════════════════════════════════════════
// translate-project.ts — bir projeyi öteki dile çevirme / translating a project
//
//   Klasördeki .sar dosyalarını translate-text.ts ile çevirir. Her dosya yazılmadan
//   önce ölçülür ve şüpheli dosyaya dokunulmaz:
//     1. Dosya UTF-8'dir ve ayrıştırılır.
//     2. Çevrilen metin aynı ağacı verir: anlam değişmez.
//     3. Metin bellekte geri çevrilir; bayt bayt dönmeyen satırlar bildirilir.
//     4. Dosya, okunduğu andan beri değişmemiştir.
//   Converts the .sar files of a folder with translate-text.ts. Every file is measured
//   before it is written, and a doubtful file is not touched:
//     1. The file is UTF-8 and it parses.
//     2. The translated text gives the same tree: the meaning is unchanged.
//     3. The text is translated back in memory; lines that differ are reported.
//     4. The file is still what was read.
//
//   Arşiv ve sonra mühürlü dosyalar çevrilmez. Yazım dosyanın yerinde yapılır;
//   böylece izinleri ve bağları korunur.
//   Files sealed as archive or later are left alone. A file is written in place, so its
//   permissions and links stay.
// ═══════════════════════════════════════════════════════════════════════════

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { ayristir } from "./ayristirici.ts";
import { belirtecle } from "./belirtec.ts";
import type { SozDizimHatasi } from "./belirtec.ts";
import { okunmazMuhurlu, URETILMIS_GOVDE } from "./kimlik.ts";
import { loadProjectWords } from "./siniflama.ts";
import { translateText } from "./translate-text.ts";
import type { TranslateMode } from "./translate-text.ts";
import type { Lang, ProjectWords } from "./vocabulary.ts";

export interface TranslatedFile { file: string; words: number; inexactLines: number[] }
export type RefusalReason = "meaning" | "encoding" | "changed" | "write";

export interface ProjectTranslation {
  /** Çevrilen (deneme koşusunda: çevrilecek) dosyalar. / Files that were translated, or would be in a dry run. */
  converted: TranslatedFile[];
  /** Çevrilecek sözcüğü olmayan dosyalar. / Files without a word to change. */
  same: string[];
  sealed: string[];
  unparsable: { file: string; error: SozDizimHatasi }[];
  /** Güvenlik ölçümünü geçmeyen ve dokunulmayan dosyalar. / Files that failed the safety check and were not touched. */
  refused: { file: string; reason: RefusalReason }[];
  /** Klasör bir git deposunun içinde mi? / Is the folder inside a git repository? */
  git: boolean;
}

/** Klasörü ya da tek dosyayı çevirir; yol yoksa ya da .sar değilse tanımsız döner. / Translates a folder or one file; undefined when the path is neither. */
export function translateProject(target: string, lang: Lang, options: { mode?: TranslateMode; dryRun?: boolean } = {}): ProjectTranslation | undefined {
  if (!existsSync(target)) return undefined;
  const isFolder = statSync(target).isDirectory();
  if (!isFolder && !target.endsWith(".sar")) return undefined;
  const root = isFolder ? target : dirname(target);
  const result: ProjectTranslation = { converted: [], same: [], sealed: [], unparsable: [], refused: [], git: insideGit(root) };
  const project = loadProjectWords(root);
  for (const path of isFolder ? sarFiles(target) : [target]) {
    const file = relative(root, path).replaceAll("\\", "/") || basename(path);
    if (okunmazMuhurlu(file)) { result.sealed.push(file); continue; }
    const bytes = readFileSync(path), source = bytes.toString("utf8");
    if (!Buffer.from(source, "utf8").equals(bytes)) { result.refused.push({ file, reason: "encoding" }); continue; }
    const translation = translateText(source, lang, options.mode ?? "default", project);
    if (translation.error) { result.unparsable.push({ file, error: translation.error }); continue; }
    if (translation.edits.length === 0) { result.same.push(file); continue; }
    if (meaningOf(source, project) !== meaningOf(translation.text, project)) { result.refused.push({ file, reason: "meaning" }); continue; }
    if (!options.dryRun) {
      // Ajanlar aynı anda yazabilir: okunan bayt hâlâ yerinde değilse dokunulmaz. / An agent may write at the same time.
      if (!readFileSync(path).equals(bytes)) { result.refused.push({ file, reason: "changed" }); continue; }
      try { writeFileSync(path, translation.text, "utf8"); }
      catch { result.refused.push({ file, reason: "write" }); continue; }
    }
    result.converted.push({ file, words: translation.changed, inexactLines: translation.inexactLines });
  }
  return result;
}

/** Ağacın dilden ve konumdan bağımsız yüzü. / The tree without language and position. */
function meaningOf(source: string, project: ProjectWords | undefined): string | undefined {
  try { return JSON.stringify(ayristir(belirtecle(source), project), (key, value: unknown) => (LANGUAGE_AND_PLACE.has(key) ? undefined : value)); }
  catch { return undefined; }
}
const LANGUAGE_AND_PLACE: ReadonlySet<string> = new Set(["written", "writtenKeyword", "language", "votes", "satir", "sutun"]);

/** Gizli klasörler, derleme çıktısı ve sembolik bağlar gezilmez. / Hidden folders, build output and symbolic links are not followed. */
function sarFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((entry) => {
    if (entry.name.startsWith(".") || URETILMIS_GOVDE.test(entry.name)) return [];
    const path = join(folder, entry.name);
    return entry.isDirectory() ? sarFiles(path) : entry.isFile() && entry.name.endsWith(".sar") ? [path] : [];
  });
}

function insideGit(folder: string): boolean {
  for (let at = resolve(folder); ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return true;
    if (dirname(at) === at) return false;
  }
}

/** `[3, 4, 5, 9]` → `3-5, 9`. */
export function lineRanges(lines: readonly number[]): string {
  const ranges: [number, number][] = [];
  for (const n of lines) {
    const last = ranges.at(-1);
    if (last && n === last[1] + 1) last[1] = n; else ranges.push([n, n]);
  }
  return ranges.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(", ");
}
