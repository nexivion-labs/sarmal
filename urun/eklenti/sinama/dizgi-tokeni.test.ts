// ═══════════════════════════════════════════════════════════════════════════
// dizgi-tokeni.test.ts — 📝 NİYET METNİ ANLAMSAL TOKEN ALIR (Founder 2026-09-02)
//
//   Ölçülmüş kusur ve bir aylık ömrü: Sarmal kaynağındaki dizgi değerleri —
//   yani `ne`, `görev`, `kabul` ve `sınır` alanlarının niyet metinleri — hiçbir
//   anlamsal token almıyordu. Boyanmaları yalnız TextMate kapsamına
//   (string.quoted.double.sar) kalıyordu ve o kapsamın rengi paketin
//   configurationDefaults ilanından boyayıcıya HİÇ ulaşmaz; bu iki bağımsız
//   ölçümle saptanmış bir VS Code davranışıdır. Sonuç şuydu: kanonun beyazı
//   yalnız deponun kendi ayar dosyasını taşıyan pencerede görünüyor, doğuş
//   paketiyle doğan her projede niyet metinleri editörün kendi dizgi rengine
//   düşüyordu. Kusur bir ay yaşadı, çünkü token üretimini ölçen hiçbir nöbet
//   yoktu: `renkSaglayici` dışa açıktı fakat hiçbir sınama onu çağırmıyordu.
//
//   Nöbet metin avı değil DAVRANIŞ ölçer: renk.ts sahte bir yürütücüyle
//   paketlenip GERÇEKTEN koşturulur ve üretilen token akışı sayılır.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const yol = (u: string): string => fileURLToPath(new URL(u, import.meta.url));
const KOK = dirname(yol("../package.json"));
const gerek = createRequire(import.meta.url);

const PAKETLENMIS = (() => {
  const dizin = mkdtempSync(join(tmpdir(), "sarmal-dizgi-tokeni-"));
  const sahteYol = join(dizin, "sahte-vscode.cjs");
  writeFileSync(sahteYol, "module.exports = globalThis.__SARMAL_SAHTE_VSCODE__;\n");
  const giris = join(dizin, "giris.ts");
  writeFileSync(giris, `export { renkSaglayici, efsane } from ${JSON.stringify(join(KOK, "src", "renk.ts"))};\n`);
  const cikti = join(dizin, "dizgi-tokeni.cjs");
  esbuild.buildSync({
    entryPoints: [giris],
    bundle: true, format: "cjs", platform: "node", outfile: cikti,
    alias: { vscode: sahteYol }, logLevel: "silent",
  });
  return realpathSync(cikti);
})();

interface Itilen { satir: number; sutun: number; uzunluk: number; tip: number; light: boolean }

/** Sahte yürütücü: yalnız token akışını kaydeder, hesap yapmaz. */
function sahteVscode(kind: number, themeEvents: Array<() => void>): { itilenler: Itilen[]; vscode: unknown } {
  const itilenler: Itilen[] = [];
  const vscode = {
    SemanticTokensLegend: class {
      tipler: string[];
      degistiriciler: string[];
      constructor(tipler: string[], degistiriciler: string[]) { this.tipler = tipler; this.degistiriciler = degistiriciler; }
    },
    SemanticTokensBuilder: class {
      push(satir: number, sutun: number, uzunluk: number, tip: number, bits: number): void {
        itilenler.push({ satir, sutun, uzunluk, tip, light: bits === 1 });
      }
      build(): { veri: Itilen[] } { return { veri: itilenler }; }
    },
    workspace: { workspaceFolders: [] },
    EventEmitter: class {
      private readonly listeners: Array<() => void> = [];
      event = (run: () => void): void => { this.listeners.push(run); };
      fire(): void { for (const run of this.listeners) run(); }
    },
    ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
    window: { activeColorTheme: { kind }, onDidChangeActiveColorTheme: (run: () => void) => { themeEvents.push(run); } },
  };
  return { itilenler, vscode };
}

function tokenla(kaynak: string, kind = 2): { itilenler: Itilen[]; tipler: string[]; again(kind: number): number } {
  const themeEvents: Array<() => void> = [];
  const { itilenler, vscode } = sahteVscode(kind, themeEvents);
  (globalThis as Record<string, unknown>).__SARMAL_SAHTE_VSCODE__ = vscode;
  delete gerek.cache[PAKETLENMIS];
  const modul = gerek(PAKETLENMIS) as {
    renkSaglayici(): { provideDocumentSemanticTokens(d: unknown): unknown; onDidChangeSemanticTokens(run: () => void): void };
    efsane: { tipler: string[] };
  };
  const belge = { uri: { fsPath: join(tmpdir(), "deneme.sar") }, getText: () => kaynak, version: 1 };
  const provider = modul.renkSaglayici();
  let asked = 0;
  provider.onDidChangeSemanticTokens(() => { asked++; });
  provider.provideDocumentSemanticTokens(belge);
  const again = (next: number): number => {
    (vscode as { window: { activeColorTheme: { kind: number } } }).window.activeColorTheme.kind = next;
    itilenler.length = 0;
    for (const run of themeEvents) run();
    provider.provideDocumentSemanticTokens(belge);
    return asked;
  };
  return { itilenler, tipler: modul.efsane.tipler, again };
}

const KAYNAK = 'Adım( kod: ADM-01, durum: beklemede, ne: "Giriş ekranını kurmak" )\n';

test("dizgi değeri anlamsal token ALIR — niyet metni TextMate'e bırakılmaz", () => {
  const { itilenler, tipler } = tokenla(KAYNAK);
  const dizgiIndeks = tipler.indexOf("sarmalDizgi");
  assert.ok(dizgiIndeks >= 0, "sarmalDizgi efsanede yok — token tipi ilan edilmemiş");

  const dizgiler = itilenler.filter((t) => t.tip === dizgiIndeks);
  assert.equal(dizgiler.length, 1,
    "niyet metni token almadı. Bu kusur bir ay yaşadı: dizgiler yalnız TextMate kapsamıyla "
    + "boyanıyordu ve o kapsamın rengi paketin ilanından boyayıcıya ulaşmaz, dolayısıyla "
    + "doğan her projede niyet metinleri editörün kendi dizgi rengine düşüyordu.");
});

test("dizgi tokeni AÇAN ve KAPAYAN tırnağı da kapsar", () => {
  const { itilenler, tipler } = tokenla(KAYNAK);
  const dizgi = itilenler.find((t) => t.tip === tipler.indexOf("sarmalDizgi"))!;
  assert.equal(dizgi.uzunluk, "Giriş ekranını kurmak".length + 2,
    "token yalnız gövdeyi kapsıyor — tırnaklar dışarıda kalırsa iki uçta renk sıçraması görünür");
});

test("a text of several lines gets one token per row, quotes included and indent left out", () => {
  const source = 'Adım( kod: ADM-02,\n  ne: """satır bir\n\n    satır iki\r\n  üç""", not: "a\\nb",\n  sınır: "x" )\n';
  const { itilenler, tipler } = tokenla(source);
  const lines = source.split("\n");
  assert.deepEqual(itilenler.filter((t) => t.tip === tipler.indexOf("sarmalDizgi")).map((t) => lines[t.satir]!.slice(t.sutun, t.sutun + t.uzunluk)),
    ['"""satır bir', "satır iki", 'üç"""', '"a\\nb"', '"x"']);
});

test("a light theme is known by its kind, whatever its name; a switch asks for the colours again", () => {
  for (const [kind, light] of [[1, true], [2, false], [3, false], [4, true]] as const)
    assert.deepEqual([...new Set(tokenla(KAYNAK, kind).itilenler.map((t) => t.light))], [light], `kind ${kind}`);
  const { itilenler, again } = tokenla(KAYNAK, 2);
  assert.equal(again(1), 1, "VS Code was not asked to fetch the colours again");
  assert.ok(itilenler.length > 0 && itilenler.every((t) => t.light), "the tokens of the dark theme came back");
});

test("KOD değeri dizgi tokenine düşmez — iki rol ayrı kalır", () => {
  const { itilenler, tipler } = tokenla(KAYNAK);
  const kodTipleri = tipler.map((t, i) => [t, i] as const).filter(([t]) => t.startsWith("sarmalKod")).map(([, i]) => i);
  const kodlar = itilenler.filter((t) => kodTipleri.includes(t.tip));
  assert.ok(kodlar.length >= 1, "ADM-01 kod tokeni almadı — dizgi dalı kod dalını gölgelemiş olabilir");
});
