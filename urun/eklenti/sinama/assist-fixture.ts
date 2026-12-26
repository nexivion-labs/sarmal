// ═══════════════════════════════════════════════════════════════════════════
// assist-fixture.ts — editör yardımı sınamalarının ortak düzeneği / shared rig of the editor helper tests
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import "./kabuk-kur.ts";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach } from "node:test";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { belgeKoy } from "./kabuk-kur.ts";
import { Position } from "./vscode-sahtesi.ts";
import type { CompletionItem, MarkdownString, SahteBelge } from "./vscode-sahtesi.ts";

const { ipucuSaglayici } = await import("../src/ipucu.ts");
const { tamamlamaSaglayici } = await import("../src/tamamlama.ts");
export const { yuzeyDiliniAyarla, ONIZLEME_METINLERI } = await import("../src/yuzey-metinleri.ts");

const FOLDER = mkdtempSync(join(tmpdir(), "sarmal-assist-"));
after(() => rmSync(FOLDER, { recursive: true, force: true }));
let count = 0;
export const open = (text: string): SahteBelge => {
  const path = join(FOLDER, `file-${count++}.sar`);
  writeFileSync(path, text);
  return belgeKoy(path, text);
};

export async function hover(doc: SahteBelge, line: number, character: number, reader: Lang): Promise<string> {
  yuzeyDiliniAyarla(reader);
  const h = await ipucuSaglayici(() => reader).provideHover(doc as never, new Position(line, character) as never, undefined as never) as { contents: MarkdownString[] } | undefined;
  return h?.contents[0]?.value ?? "";
}
export async function complete(text: string, reader: Lang, doc = open(text)): Promise<CompletionItem[]> {
  yuzeyDiliniAyarla(reader);
  const lines = text.split("\n");
  return (await tamamlamaSaglayici(() => reader).provideCompletionItems(doc as never, new Position(lines.length - 1, lines.at(-1)!.length) as never, undefined as never, undefined as never)) as never ?? [];
}
export const inserted = (it: CompletionItem): string => typeof it.insertText === "string" ? it.insertText : it.insertText?.value ?? it.label;
export const panel = (it: CompletionItem): string => typeof it.documentation === "string" ? it.documentation : it.documentation?.value ?? "";
afterEach(() => yuzeyDiliniAyarla("tr"));

/** Balonun adları: başlık ile kod aralıkları. / The names of a hover: title and code spans. */
export const names = (md: string): string => [md.split("\n")[0], ...(md.match(/`[^`\n]+`/gu) ?? [])].join(" ");
/** Sözlükte yaşamayan örnek sözcükler; kullanıcının verisidir. / Sample words the vocabulary does not hold. */
export const SAMPLE = ["sepet", "ürünler", "yaş", "kilitli", "yönetici", "giris", "hatırla", "eposta", "puan", "hızlıÇıkışYavaşGiriş", "5dk", "önyüz", "arkayüz", "yapay-zekâ", "altyapı", "yönetişim", "yetkiSozlugu", "her", "başka", "DEĞİL", "Ad"];

export const HEAD = "Step( id: STP-ONE, status: pending, task: [ \"x\" ] )\n";
