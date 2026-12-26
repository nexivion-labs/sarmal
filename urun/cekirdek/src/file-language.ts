// ═══════════════════════════════════════════════════════════════════════════
// file-language.ts — bir dosyanın dili / the language of a file
//
//   Tanınan her sözcük bir oydur; iki dilde aynı yazılan sözcük oy vermez.
//   Çoğunluk kazanır. Eşitlikte ya da hiç oy yoksa çağıranın verdiği dil geçerlidir;
//   bu, projenin kök dosyasının dilidir. Karışık dosya geçerlidir ve bulgu almaz.
//   Every known word is a vote; a word equal in both languages does not vote. The
//   majority wins. On a tie, or without votes, the caller's language counts: the
//   language of the project's root file. A mixed file is legal.
// ═══════════════════════════════════════════════════════════════════════════

import { ayristir } from "./ayristirici.ts";
import { belirtecle, SozDizimHatasi } from "./belirtec.ts";
import type { Program } from "./sozdizim.ts";
import type { Lang } from "./vocabulary.ts";

/** Ayrıştırılmış dosyanın dili. / Language of a parsed file. */
export function fileLanguage(program: Pick<Program, "language">, fallback: Lang): Lang {
  return program.language ?? fallback;
}

/**
 * Kaynağın dili; dosya kırıksa hata yerine kadar sayılan oylar geçerlidir. Fırlatmaz.
 * Language of a source text. In a broken file the votes counted before the error decide. Never throws.
 */
export function sourceLanguage(source: string, fallback: Lang): Lang {
  return findSourceLanguage(source) ?? fallback;
}

/** `sourceLanguage` gibi, fakat dosya dilini söylemiyorsa tanımsız. / Like `sourceLanguage`, but undefined when the file does not tell. */
export function findSourceLanguage(source: string): Lang | undefined {
  const votes = countVotes(source);
  if (votes.tr === votes.en) return undefined;
  return votes.tr > votes.en ? "tr" : "en";
}

function countVotes(source: string): { tr: number; en: number } {
  const none = { tr: 0, en: 0 };
  const parse = (tokens: Parameters<typeof ayristir>[0]): { tr: number; en: number } => {
    try { return ayristir(tokens).votes ?? none; }
    catch (error) { if (error instanceof SozDizimHatasi) return error.votes ?? none; throw error; }
  };
  try { return parse(belirtecle(source)); }
  catch (error) {
    if (!(error instanceof SozDizimHatasi)) throw error;
    // Kapanmamış tırnak gibi bir hatada okunan belirteçler yeter. / After an unclosed quote the tokens read so far are enough.
    return parse([...(error.tokens ?? []), { tur: "dosyaSonu", deger: "", satir: error.satir, sutun: error.sutun }]);
  }
}
