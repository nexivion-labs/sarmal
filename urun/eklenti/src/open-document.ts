// ═══════════════════════════════════════════════════════════════════════════
// open-document.ts — açık belgenin dili / the language of an open document
//
//   Editör yardımları adları DOSYANIN dilinde, cümleleri OKUYANIN dilinde yazar.
//   Dosya dilini söylemiyorsa sırayla son bilinen dil, projenin dili ve okuyanın
//   dili geçerlidir; boş bir dosyaya ilk sözcüğü yazarken cevap budur.
//   The editor helpers write names in the language of the FILE and sentences in the
//   language of the READER. When the file does not tell: the last known language,
//   then the project, then the reader. That is the answer for an empty file.
// ═══════════════════════════════════════════════════════════════════════════

import { dirname } from "node:path";
import { belirtecle, SozDizimHatasi } from "../../cekirdek/src/belirtec.ts";
import { parseWithWords, type Word } from "../../cekirdek/src/ayristirici.ts";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { findProjectLanguage } from "../../cekirdek/src/project-language.ts";
import { canonicalOf, wordFor, type Lang } from "../../cekirdek/src/vocabulary.ts";
import { yazimDisiMi } from "./emoji-yuz.ts";

/** Bu modülün belgeden istediği en az yüz. / The least this module needs from a document. */
export interface LanguageDocument {
  readonly uri: { readonly scheme: string; readonly fsPath: string };
  getText(): string;
}

interface Reading { readonly text: string; readonly own?: Lang; readonly words?: readonly Word[] }

const readings = new WeakMap<object, Reading>();

function read(doc: LanguageDocument): Reading {
  const text = doc.getText(), last = readings.get(doc);
  if (last?.text === text) return last;
  let words: readonly Word[] | undefined, own: Lang | undefined;
  try {
    const parsed = parseWithWords(belirtecle(text));
    words = parsed.words; own = parsed.program.language;
  } catch (error) {
    if (!(error instanceof SozDizimHatasi)) throw error;
    own = findSourceLanguage(text);
  }
  const reading = { text, own: own ?? firstTypeLanguage(text) ?? last?.own, words };
  readings.set(doc, reading);
  return reading;
}

/** Alanı henüz yazılmamış `Step( ` oy saydırmaz; ilk tip adı yine de dili söyler. / `Step( ` without a field casts no vote yet, but its type name tells. */
function firstTypeLanguage(text: string): Lang | undefined {
  for (const [, word] of text.matchAll(/([\p{L}_][\p{L}\p{N}_]*)[ \t]*\(/gu)) {
    const canonical = canonicalOf(word, "type");
    if (canonical !== undefined && wordFor(canonical, "type", "en") !== canonical) return word === canonical ? "tr" : "en";
  }
  return undefined;
}

/** Belgenin dili; `reader` son çaredir. / Language of the document; `reader` is the last resort. */
export function languageOf(doc: LanguageDocument, reader: Lang): Lang {
  return read(doc).own ?? (doc.uri.scheme === "file" ? findProjectLanguage(dirname(doc.uri.fsPath)) : undefined) ?? reader;
}

/** Belgenin sözlük sözcükleri; dosya ayrışmıyorsa tanımsız. / Vocabulary words of the document, undefined when it does not parse. */
export function wordsOf(doc: LanguageDocument): readonly Word[] | undefined {
  return read(doc).words;
}

/** Verilen konumdaki sözlük sözcüğü (0 tabanlı). / The vocabulary word at a 0-based position. */
export function wordAt(words: readonly Word[] | undefined, line: number, character: number): Word | undefined {
  return words?.find((w) => w.line === line + 1 && character >= w.column - 1 && character < w.column - 1 + w.written.length);
}

/**
 * İmleci saran tipin asıl adı. Dizgi, yorum ve belge bloğu içindeki `Cache(` insan metnidir ve tip sayılmaz.
 * Canonical name of the type around the cursor. `Cache(` inside a string, a comment or a document block is prose, no type.
 */
export function enclosingType(doc: LanguageDocument, written: string, line: number, character: number): string {
  const canonical = canonicalOf(written, "type");
  if (canonical === undefined || canonical === written) return written;
  return yazimDisiMi(doc.getText().split("\n").slice(0, line + 1), line, character) ? written : canonical;
}
