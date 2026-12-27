// ═══════════════════════════════════════════════════════════════════════════
// reader-language.ts — cevabın dili / the language of an answer
//
//   İletiler, MCP cevapları ve komut satırı OKUYANIN dilinde konuşur. İlk eşleşen
//   kazanır / messages, MCP answers and the command line speak the READER's
//   language. The first match wins:
//     1. çağrının dil seçeneği / the language argument of the call
//     2. SARMAL_DIL (tr, en; boş ya da auto "devam et" demektir / empty or auto means continue)
//     3. eklentinin yazdığı seçim / the choice stored by the extension: ~/.config/sarmal/language.json
//     4. VS Code'un görüntü dili / the display language of VS Code (VSCODE_NLS_CONFIG)
//     5. projenin dili / the language of the project
//     6. sistemin dili / the language of the system (LC_ALL, LC_MESSAGES, LANG)
//     7. Türkçe / Turkish
//
//   Ortam dışarıdan verilebilir; HOME taşımayan bir ortamda ev klasörü okunmaz.
//   The environment can be injected; without HOME in it the home folder is never read.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Lang } from "./vocabulary.ts";

export type Environment = Readonly<Record<string, string | undefined>>;

export interface ReaderSources {
  argument?: string | undefined;
  /** Varsayılan sürecin ortamıdır. / The process environment by default. */
  environment?: Environment;
  /** Projenin dili; pahalıysa işlev olarak verilir ve ancak gerekince çağrılır. / A function is called only when it is needed. */
  project?: Lang | undefined | (() => Lang | undefined);
}

export function readerLanguage(sources: ReaderSources = {}): Lang {
  const environment = sources.environment ?? process.env;
  return chosen(sources.argument)
    ?? chosen(environment["SARMAL_DIL"])
    ?? storedLanguage(environment)
    ?? displayLanguage(environment)
    ?? (typeof sources.project === "function" ? sources.project() : sources.project)
    ?? systemLanguage(environment)
    ?? "tr";
}

/** `lang` girdisinin seçtiği dil; bilinmeyen yazımda tanımsız. / The language a `lang` argument asks for; undefined for anything else. */
export const asLanguage = (value: string): Lang | undefined => chosen(value);

/** Sistemin dili (`LC_ALL`, `LC_MESSAGES`, `LANG`): Türkçeyse Türkçe, başka her dilde İngilizce; `C` ve `POSIX` bir dil değildir. / The language of the system; `C` and `POSIX` are not a language. */
function systemLanguage(environment: Environment): Lang | undefined {
  const locale = ["LC_ALL", "LC_MESSAGES", "LANG"].map((name) => environment[name]?.trim()).find(Boolean);
  if (locale === undefined || /^(?:C|POSIX)(?:\.|$)/iu.test(locale)) return undefined;
  return chosen(locale) ?? (/^[a-z]{2,3}(?:[-_.@]|$)/iu.test(locale) ? "en" : undefined);
}

/** Açık bir seçim: `tr`, `en`, `en-US`; başka her şey "devam et" demektir. / An explicit choice; anything else means continue. */
function chosen(value: unknown): Lang | undefined {
  if (typeof value !== "string") return undefined;
  return /^(tr|en)(?:[-_]|$)/u.exec(value.trim().toLowerCase())?.[1] as Lang | undefined;
}

/** Eklentinin zorlanan dili yazdığı dosya: `{ "language": "en" }`; ev klasörü bilinmiyorsa tanımsız. / The file in which the extension stores a forced language. */
export function languageFile(environment: Environment = process.env): string | undefined {
  const home = environment["HOME"] ?? environment["USERPROFILE"];
  return home ? join(home, ".config", "sarmal", "language.json") : undefined;
}

function storedLanguage(environment: Environment): Lang | undefined {
  const file = languageFile(environment);
  if (file === undefined) return undefined;
  try { return chosen((JSON.parse(readFileSync(file, "utf8")) as { language?: unknown } | null)?.language); }
  catch { return undefined; }                                    // dosya yok ya da bozuk / missing or broken file
}

/** VS Code Türkçeyse Türkçe, başka her görüntü dilinde İngilizce. / Turkish when VS Code is Turkish, English for every other display language. */
function displayLanguage(environment: Environment): Lang | undefined {
  try {
    const locale = (JSON.parse(environment["VSCODE_NLS_CONFIG"] ?? "null") as { userLocale?: unknown } | null)?.userLocale;
    return typeof locale === "string" && locale !== "" ? chosen(locale) ?? "en" : undefined;
  } catch { return undefined; }
}
