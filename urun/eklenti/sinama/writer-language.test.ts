// writer-language.test.ts — editörden yazan düğmeler dosyanın dilinde yazar (IKD-EDT-A06)
//   Buttons that write into a file use the language of the file.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { kabukSifirla, kabuk } from "./kabuk-kur.ts";
import { languages, window } from "./vscode-sahtesi.ts";
import { closeEditors, configurationChanged, openDocument, refuse } from "./editor-simulation.ts";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { findSourceLanguage } from "../../cekirdek/src/file-language.ts";
import { translateText } from "../../cekirdek/src/translate-text.ts";
import { onayKapilariTopla, kararIsle, UcusDefteri, adimOnayDegeri, adimBeklerDegeri, type YazimKabugu } from "../src/onay-cekirdek.ts";
import { ATESLEMIS_TANI } from "../src/yuzey-cekirdek.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import { yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";

let lens: { provideCodeLenses(d: unknown): { command: { arguments: unknown[] } }[] } | undefined;
(languages as Record<string, unknown>)["registerCodeLensProvider"] = (_: unknown, p: typeof lens) => { lens = p; return { dispose() {} }; };
const { takdirKaydi, harvestText } = await import("../src/takdir.ts");
const { Hatirlaticilar } = await import("../src/hatirlaticilar.ts");

const FILE = "/sahte/proje/plan.sar";
const read = (text: string) => ayristir(belirtecle(text)).bildirimler;
const english = (text: string): string => translateText(text, "en", "plain").text;
/** Dosyanın iki dildeki hâli aynı metinden doğar. / Both languages come from one text. */
const inBoth = (tr: string): [Lang, string][] => [["tr", tr], ["en", english(tr)]];
const contexts: { subscriptions: { dispose(): unknown }[] }[] = [];
beforeEach(() => { kabukSifirla(); closeEditors(); refuse.edits = false; });
afterEach(() => { for (const c of contexts.splice(0)) for (const d of c.subscriptions) d.dispose(); });

const GATE = `Faz( kod: F1, ad: "bir" ) {\n  Adım( kod: A1, durum: geliştirmede, onayBekler: founder, ne: "durum ve onay cümlesi", kabul: [ "Founder onayı alınır" ] )\n}\n`;

async function approve(source: string, language: Lang): Promise<string> {
  let text = source;
  const shell: YazimKabugu = {
    kirliMi: () => false, catismaSor: async () => "iptal", language: () => language,
    kapilar: () => onayKapilariTopla(read(text)), kodluAdimSayisi: () => 1, satirMetni: (n) => text.split("\n")[n],
    async ekle(gate, addition, removal) {
      const lines = text.split("\n");
      const line = lines[gate.durumSatir]!;
      let next = line.slice(0, gate.durumSutun) + addition + line.slice(gate.durumSutun);
      if (removal) {
        const shift = removal.baslangic >= gate.durumSutun ? addition.length : 0;
        next = next.slice(0, removal.baslangic + shift) + next.slice(removal.bitis + shift);
      }
      lines[gate.durumSatir] = next;
      text = lines.join("\n");
      return true;
    },
    kaydet: async () => true, ekiGeriAl: async () => false,
    bellektekiOnay: (code) => ({ tur: "değer", onay: adimOnayDegeri(read(text), code), bekler: adimBeklerDegeri(read(text), code) }),
    disktekiOnay: async (code) => ({ tur: "değer", onay: adimOnayDegeri(read(text), code), bekler: adimBeklerDegeri(read(text), code) }),
  };
  const result = await kararIsle(new UcusDefteri(), shell, { dosya: FILE, kod: "A1", satir: 1, damga: "şerhle onaylandı", gun: "2026-12-26", not: "sınır dar" });
  assert.equal(result.tur, "başarı", JSON.stringify(result));
  return text;
}

test("an approval writes its field and its stamp in the language of the file", async () => {
  const tr = await approve(GATE, "tr");
  assert.equal(tr.split("\n")[1], `  Adım( kod: A1, durum: geliştirmede, onay: "şerhle onaylandı — 2026-12-26 · sınır dar", ne: "durum ve onay cümlesi", kabul: [ "Founder onayı alınır" ] )`);
  const en = await approve(english(GATE), "en");
  assert.equal(en.split("\n")[1], `  Step( id: A1, status: in-progress, approval: "approved with notes — 2026-12-26 · sınır dar", what: "durum ve onay cümlesi", acceptance: [ "Founder onayı alınır" ] )`);
});

test("an approval written in English closes the gate in the queue", () => {
  const open = `Step( id: A1, status: pending, needsApproval: founder, acceptance: [ "Founder approval is given" ] )`;
  const [gate] = onayKapilariTopla(read(open));
  assert.equal(gate?.durumMetin, "beklemede");
  assert.equal(gate?.olcut, "Founder approval is given");
  assert.equal(onayKapilariTopla(read(open.replace("pending,", `pending, approval: "approved — 2026-12-26",`))).length, 0);
});

const DONE = `Faz( kod: F1, ad: "bir" ) {\n  Adım( kod: A1, durum: tamamlandı, ne: "durum bitti" )\n  Adım( kod: A2, durum: tamamlandı, takdir: "eski not", ne: "ikinci" )\n}\n`;

async function feedback(source: string, step: number, param: string, note: string) {
  const doc = openDocument(FILE, { text: source, show: true });
  const context = { subscriptions: [] as { dispose(): unknown }[] };
  contexts.push(context);
  takdirKaydi(context as never);
  const w = window as unknown as Record<string, unknown>;
  w["showQuickPick"] = async (items: { k: { param: string } }[]) => items.find((i) => i.k.param === param);
  w["showInputBox"] = async () => note;
  await kabuk.komutlar.get("sarmal.geribildirimYaz")!(lens!.provideCodeLenses(doc)[step]!.command.arguments[0]);
  return doc;
}

test("feedback adds one field in the language of the file and keeps the sentence of the user", async () => {
  const expected: Record<Lang, string> = {
    tr: `  Adım( kod: A1, durum: tamamlandı, teşekkür: "görev güzel", ne: "durum bitti" )`,
    en: `  Step( id: A1, status: done, thanks: "görev güzel", what: "durum bitti" )`,
  };
  for (const [language, source] of inBoth(DONE)) {
    const doc = await feedback(source, 0, "teşekkür", "görev güzel");
    assert.equal(doc.getText().split("\n")[1], expected[language]);
    assert.equal(findSourceLanguage(doc.getText()), language);
    closeEditors();
  }
});

test("existing feedback is replaced in both languages", async () => {
  for (const [, source] of inBoth(DONE)) {
    const doc = await feedback(source, 1, "takdir", "yeni not");
    assert.equal(doc.getText(), source.replace("eski not", "yeni not"));
    closeEditors();
  }
});

test("the waiting note at the end of the line changes its language with the setting", async () => {
  const w = window as unknown as Record<string, unknown>, notes: string[] = [];
  w["createTextEditorDecorationType"] = (o: { after?: { contentText?: string } }) => { if (/[a-zç]/u.test(o.after?.contentText ?? "")) notes.push(o.after!.contentText!.trim()); return { key: "x", dispose() {} }; };
  openDocument(FILE, { text: DONE, show: true });
  const context = { subscriptions: [] as { dispose(): unknown }[] };
  contexts.push(context);
  takdirKaydi(context as never);
  try {
    yuzeyDiliniAyarla("en");
    configurationChanged.fire({ affectsConfiguration: (k: string) => k === "sarmal.language" });
    assert.deepEqual(notes.map((n) => n.replace(/^\P{L}+/u, "")), ["geribildirimini bekliyor", "awaiting your feedback"]);
  } finally { yuzeyDiliniAyarla("tr"); }
});

test("a refused feedback edit leaves the file alone and says so", async () => {
  refuse.edits = true;
  const doc = await feedback(DONE, 0, "takdir", "x");
  assert.equal(doc.getText(), DONE);
  assert.equal(doc.saves, 0);
  assert.equal(kabuk.hatalar.length, 1);
});

test("the harvest is byte for byte the old text in Turkish and pure English in an English project", () => {
  const records = [{ kanal: "takdir", emoji: "❤️", kod: "A1", not: `iyi "iş"`, dosya: "is/plan.sar" }];
  assert.equal(harvestText(records, "ogreti/geribildirim.sar", "2026-12-26", "tr"), `// ═══════════════════════════════════════════════════════════════════════════
// ogreti/geribildirim.sar — 🌾 GERİBİLDİRİM HASADI (STR-4 · ÜRETİLEN dosya)
//
//   sarmal.geribildirimHasadi komutu yazar (son hasat: 2026-12-26) — elle
//   DÜZENLENMEZ, kaynak notlar Adım parametrelerinde yaşar.
// ═══════════════════════════════════════════════════════════════════════════

Bellek( kod: GBK-001, tür: kullanıcı,
        ne: "❤️ [takdir] iyi 'iş' — hedef: A1 (is/plan.sar)" )
`);
  const en = harvestText(records, "learning/geribildirim.sar", "2026-12-26", "en");
  assert.match(en, /^Memory\( id: GBK-001, kind: user,\n {8}what: "❤️ \[praise\] iyi 'iş' — target: A1/mu);
  assert.equal(translateText(en, "en").changed, 0);
});

test("closing a reminder writes the closed value of the file's language, and undo returns the line", async () => {
  const source = `Hatırlatıcı( kod: HTR-H1, durum: açık, ne: "durum açık kalmasın" )\n`;
  const expected: Record<Lang, string> = {
    tr: `Hatırlatıcı( kod: HTR-H1, durum: tamamlandı, ne: "durum açık kalmasın" )\n`,
    en: `Reminder( id: HTR-H1, status: done, what: "durum açık kalmasın" )\n`,
  };
  for (const [language, text] of inBoth(source)) {
    const doc = openDocument(FILE, { text });
    const list = new Hatirlaticilar();
    const row = { tur: "kayıt", kayit: { dosya: FILE, proje: { ad: "P", kod: "P" }, tani: { kod: ATESLEMIS_TANI, duzey: "uyarı", satir: 1, sutun: 1, mesaj: 'Hatırlatıcı "HTR-H1" ateşledi', dugumKod: "HTR-H1" } } };
    assert.equal(await list.kapat(row), true, kabuk.hatalar.join());
    assert.equal(doc.getText(), expected[language]);
    assert.equal(await list.geriAl(row), true, kabuk.hatalar.join());
    assert.equal(doc.getText(), text);
    closeEditors();
  }
});
