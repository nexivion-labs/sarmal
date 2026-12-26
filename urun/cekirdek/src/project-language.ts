// ═══════════════════════════════════════════════════════════════════════════
// project-language.ts — bir projenin dili / the language of a project
//
//   Projenin dili kök dosyasının dilidir; ayrı bir alan yazılmaz.
//   The language of a project is the language of its root file; no extra field.
// ═══════════════════════════════════════════════════════════════════════════

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { findSourceLanguage } from "./file-language.ts";
import { canliGirisSec } from "./kimlik.ts";
import type { Lang } from "./vocabulary.ts";

/**
 * Verilen klasörü ya da üstündeki ilk projeyi okur; kök dosya yoksa ya da dilini söylemiyorsa `fallback` döner.
 * Reads the project at this folder or the first one above it. Without a root file, or when it does not tell, returns `fallback`.
 */
export function projectLanguage(folder: string, fallback: Lang = "tr"): Lang {
  return findProjectLanguage(folder) ?? fallback;
}

/** `projectLanguage` gibi, fakat bilinmiyorsa tanımsız. / Like `projectLanguage`, but undefined when it is not known. */
export function findProjectLanguage(folder: string): Lang | undefined {
  for (let at = resolve(folder); ; at = dirname(at)) {
    let root: string | undefined;
    try { root = canliGirisSec(readdirSync(at)); } catch { /* okunamayan klasör / unreadable folder */ }
    if (root !== undefined) {
      try { return findSourceLanguage(readFileSync(join(at, root), "utf8")); } catch { return undefined; }
    }
    if (dirname(at) === at) return undefined;
  }
}
