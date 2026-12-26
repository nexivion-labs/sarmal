// first-paint.test.ts — renkler ve çizgiler zamanında gelir ve yerinde kalır / colours and lines come in time and stay
//
//   Kusur: HTR-PLAN-DOSYASINDA-BAGLILIK-CIZGISI-VE-GEC-BOYAMA. Gerçek VS Code'da ölçüldü (2026-12-26): renk isteği denetim
//   turunun arkasında kaldığında renkler 4,5 saniye geç geliyordu; önünde kaldığında 1,2 saniyede geliyordu.
//   Measured in the real VS Code: colours came 4.5 seconds late when the request fell behind the audit round.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { etkinlestir, geciciAlan, kabukTemizle, type EtkinEklenti, type EtkinlesmeSecenegi } from "./etkinlesme-kabugu.ts";

const open: EtkinEklenti[] = [];
after(() => { for (const e of open.splice(0)) e.kapat(); kabukTemizle(); });

const PLAN = 'Faz( kod: FAZ-A, ad: "a" ) {\n\n  Blok( kod: BLK-A, ad: "b" ) {\n    Adım( kod: ADM-A, ad: "c" ) {\n      görev: "d"\n    }\n\n  }\n}\n';
function start(options: Partial<EtkinlesmeSecenegi> = {}): { e: EtkinEklenti; file: string; second: string } {
  const folder = geciciAlan("sarmal-first-paint-");
  writeFileSync(join(folder, "x_anadizin.sar"), 'Proje( kod: PRJ-X, ad: "x" )\n');
  const file = join(folder, "a.sar"), second = join(folder, "b.sar");
  writeFileSync(file, PLAN);
  writeFileSync(second, PLAN);
  const e = etkinlestir({ klasorler: [folder], etkinDosya: file, ...options, ...(options.otherVisibleFiles ? { otherVisibleFiles: [second] } : {}) });
  open.push(e);
  return { e, file, second };
}
const roundDone = (e: EtkinEklenti): boolean => e.yuz!.sonGoruntuOzeti!() !== undefined;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

test("the audit round waits until the visible file has its colours", async () => {
  const { e } = start({ colorRequest: 900 });
  const provider = e.kayit.colorProviders[0]!, answer = provider.provideDocumentSemanticTokens.bind(provider);
  let asked = false;
  provider.provideDocumentSemanticTokens = (doc) => { asked = true; return answer(doc); };
  for (let i = 0; i < 1000 && !roundDone(e); i++) await sleep(5);
  assert.equal(roundDone(e), true);
  assert.equal(asked, true, "the round ran before VS Code asked for the colours; on a big project they come seconds late");
});

test("a window that never asks for colours still gets its audit round", async () => {
  const { e } = start({ colorRequest: false });
  await e.turBekle(6000);
});

test("a file open beside the active one is painted without a click", async () => {
  const { e, second } = start({ otherVisibleFiles: [""] });
  await e.turBekle();
  const kinds = (m: ReadonlyMap<string, readonly unknown[]>): string[] => [...m].filter(([, list]) => list.length).map(([type]) => type);
  const painters = [...e.kayit.dekorTurleri].filter(([, o]) => /border-radius|rgba\(199,146,234|linear-gradient\(rgba/u.test(JSON.stringify(o))).map(([type]) => type);
  const active = kinds(e.kayit.dekorlar).filter((t) => painters.includes(t));
  assert.ok(active.length >= 5, "capsules, tint and lines of the active file");
  assert.deepEqual(kinds(e.kayit.otherDecorations.get(second)!).filter((t) => painters.includes(t)), active);
});

test("a half-typed line wipes neither the lines nor the icons nor the colours", async () => {
  const { e, file } = start();
  await e.turBekle();
  await sleep(300);
  const drawn = (): number[] => [/contentIconPath/u, /├|╰/u].map((what) => [...e.kayit.dekorlar.values()].filter((list) => what.test(JSON.stringify(list))).length);
  const before = drawn();
  assert.deepEqual(before.map((n) => n > 0), [true, true]);
  e.belgeDuzenle(file, PLAN.replace('ad: "c"', 'ad: "c'));
  await sleep(500);
  assert.deepEqual(drawn(), before);

  let text = PLAN, version = 1;
  const doc = { uri: { fsPath: file, scheme: "file", toString: () => "file:///half-typed.sar" }, languageId: "sarmal", getText: () => text, get version() { return version; } };
  const colours = e.kayit.colorProviders[0]!;
  assert.ok(colours.provideDocumentSemanticTokens(doc)!.words.length > 5);
  text = PLAN.replace('ad: "c"', 'ad: "c'); version = 2;
  assert.throws(() => colours.provideDocumentSemanticTokens(doc), /busy/u);   // VS Code "busy" sözünde eldeki renkleri korur
});
