// translate-text.test.ts — kayıpsız dil dönüştürücüsü (IKD-DIL-A03) / the lossless converter
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { bicimle } from "../src/bicimle.ts";
import { applyEdits, translateText } from "../src/translate-text.ts";
import type { TranslateMode, Translation } from "../src/translate-text.ts";
import { everyWord, meaning } from "./bilingual-fixture.ts";

const tree = (source: string): string => meaning(ayristir(belirtecle(source)));
/** Çevirir ve her çeviride geçerli olan sözleri sınar. / Translates and checks what must hold for every translation. */
function translate(source: string, lang: "tr" | "en", mode: TranslateMode = "default", name = ""): Translation {
  const t = translateText(source, lang, mode);
  assert.equal(t.error, undefined, name);
  assert.equal(applyEdits(source, t.edits), t.text, `${name}: düzenlemeler metni verir / the edits give the text`);
  assert.equal(tree(t.text), tree(source), `${name}: ağaç aynı / same tree`);
  assert.equal(t.text.split("\n").length, source.split("\n").length, `${name}: satır sayısı / number of lines`);
  assert.equal(translateText(t.text, lang === "en" ? "tr" : "en", mode).text === source, t.exact, `${name}: exact doğru söyler / exact tells the truth`);
  assert.equal(translateText(t.text, lang, mode).changed, 0, `${name}: ikinci çeviri bir şey değiştirmez / nothing left to translate`);
  return t;
}
const english = (source: string, mode: TranslateMode = "default"): string => translate(source, "en", mode).text;

test("sözlükteki her sözcük çevrilir ve geri döner / every word is translated and comes back", () => {
  for (const mode of ["plain", "default"] as const) {
    const t = translate(everyWord("tr"), "en", mode);
    assert.equal(t.text, everyWord("en"));
    assert.ok(t.exact);
    assert.ok(t.changed > 500);
    assert.equal(translate(everyWord("en"), "tr", mode).text, everyWord("tr"));
  }
});

test("cümle, kod, yorum, belge ve kullanıcı anahtarı değişmez / text, codes, comments, documents and user keys stay", () => {
  const source = `// Adım( kod: X ) durum
/* Faz görev */
-->|
## Amaç
Adım durum: beklemede
|<--
Adım( kod: KOD-DURUM, ad: "durum: beklemede", alanlar: { durum: "x" }, ne: """
  görev: Adım( kod: Y )
  } // ── Adım Y kapanışı ──
  """ )
`;
  assert.equal(english(source), source.replace("\nAdım( kod: KOD-DURUM, ad:", "\nStep( id: KOD-DURUM, name:").replace(`alanlar: { durum: "x" }, ne:`, `fields: { durum: "x" }, what:`));
});

test("değer sütunu çeviriden sonra da hizalıdır / a value column stays aligned", () => {
  const source = `Adım(
  kod:     A,
  bağımlı: [ B ],
  durum:   beklemede,
)
`;
  assert.equal(english(source), `Step(
  id:        A,
  dependsOn: [ B ],
  status:    pending,
)
`);
  assert.equal(english(source, "plain"), `Step(
  id:     A,
  dependsOn: [ B ],
  status:   pending,
)
`);
});

test("tek boşlukla yazılmış alanlar hizalanmaz / fields written with one space are left alone", () => {
  const source = `Adım( kod: A,
      ne: "x",
      bağımlı: [ B ] )
`;
  assert.equal(english(source), `Step( id: A,
      what: "x",
      dependsOn: [ B ] )
`);
});

test("ayraca yaslanan satır onunla kayar / a line that hangs under a bracket moves with it", () => {
  const source = `Kitaplık( kod: K, ne: "x",
          ad: "y" ) {
  Adım( bağımlı: [ A,
                   B ] )
}
`;
  assert.equal(english(source), `Library( id: K, what: "x",
         name: "y" ) {
  Step( dependsOn: [ A,
                     B ] )
}
`);
});

test("satır sonu yorumları aynı sütunda kalır / trailing comments keep one column", () => {
  const source = `Adım( kod: A ) {
  görev: "x"         // bir
  sınır: "uzunca"    // iki
}
`;
  assert.equal(english(source), `Step( id: A ) {
  task:     "x"         // bir
  boundary: "uzunca"    // iki
}
`);
});

test("kapanış etiketi çevrilir / the closing label is translated", () => {
  assert.equal(english(`Faz( kod: F ) {\n} // ── Faz F kapanışı ──\n`), `Phase( id: F ) {\n} // ── Phase F end ──\n`);
  assert.equal(english(`Faz( kod: F ) {\n} // ── Faz F kapanışı ──\n`, "plain"), `Phase( id: F ) {\n} // ── Phase F end ──\n`);
});

test("tırnaklı değere ve emoji yazımına dokunulmaz / quoted values and emoji are left alone", () => {
  assert.equal(english(`Adım( kod: A, durum: "tamamlandı" )`), `Step( id: A, status: "tamamlandı" )`);
  assert.equal(english(`🍃( 🆔: A, durum: ⏳ )`), `🍃( 🆔: A, status: ⏳ )`);
  assert.equal(translate(`🍃( 🆔: A )`, "en").edits.length, 0);
});

test("CRLF ve son satır sonu korunur / CRLF and a missing final newline are kept", () => {
  const source = `Adım( kod: A,\r\n  durum: bloklu )\r\n} // ── x`.replace("\r\n} // ── x", "");
  assert.equal(english(source), `Step( id: A,\r\n  status: blocked )`);
  assert.equal(english(`Faz( kod: F ) {\r\n} // ── Faz F kapanışı ──\r\n`), `Phase( id: F ) {\r\n} // ── Phase F end ──\r\n`);
});

test("ayrık yazılmış Türkçe harf kaydırmaz / decomposed letters do not shift the edits", () => {
  const source = `Adım( ad: "güzel görev", görev: "ölçü", durum: bloklu ) // şu\n`.normalize("NFD");
  const t = translateText(source, "en");
  assert.equal(t.text, `Step( name: "güzel görev", task: "ölçü", status: blocked ) // şu\n`.normalize("NFD"));
  assert.equal(applyEdits(source, t.edits), t.text);
  assert.equal(t.exact, false, "görev bileşik harfle döner / the word comes back composed");
  assert.deepEqual(t.inexactLines, [1]);
});

test("ayrıştırılamayan dosya değişmez ve hatasını söyler / an unparsable file stays and tells its error", () => {
  const source = `Adım( kod: {{KOD}} )`;
  const t = translateText(source, "en");
  assert.equal(t.text, source);
  assert.equal(t.error?.satir, 1);
  assert.deepEqual([t.exact, t.changed, t.edits.length], [false, 0, 0]);
});

test("karışık dosya tek dile iner ve dönmeyecek satır bildirilir / a mixed file becomes one language and names the lines that change", () => {
  const source = `Adım( kod: A,\n  status: beklemede,\n  bağımlı: [ B ] )\n`;
  const t = translateText(source, "en");
  assert.equal(t.text, `Step( id: A,\n  status: pending,\n  dependsOn: [ B ] )\n`);
  assert.deepEqual(t.inexactLines, [2]);
  assert.equal(translateText(source, "tr").text, `Adım( kod: A,\n  durum: beklemede,\n  bağımlı: [ B ] )\n`);
});

test("hedef dildeki dosyada iş yoktur / a file that already speaks the language needs nothing", () => {
  const t = translateText(everyWord("tr"), "tr");
  assert.deepEqual([t.text, t.exact, t.changed, t.edits, t.inexactLines], [everyWord("tr"), true, 0, [], []]);
});

test("düzenlemeler küçüktür ve örtüşmez / the edits are small and disjoint", () => {
  const { edits } = translateText(`Adım( kod: A, ne: "çok uzun bir cümle", durum: bloklu )`, "en");
  assert.deepEqual(edits, [
    { line: 1, column: 1, length: 4, text: "Step" }, { line: 1, column: 7, length: 3, text: "id" }, { line: 1, column: 15, length: 2, text: "what" },
    { line: 1, column: 41, length: 5, text: "status" }, { line: 1, column: 48, length: 6, text: "blocked" },
  ]);
});

// ── DEPONUN KENDİ DOSYALARI / THE FILES OF THE REPOSITORY ────────────────────
test("deponun her .sar dosyası İngilizceye çevrilip geri döner / every .sar file of the repository goes to English and back", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const files = execFileSync("git", ["-C", root, "ls-files", "-z", "*.sar"], { encoding: "utf8" }).split("\0").filter(Boolean);
  const inexact: string[] = [];
  let read = 0;
  const normal = (text: string): boolean => bicimle(text, "\n").trimEnd() === text.trimEnd();
  for (const file of files) {
    const source = readFileSync(root + file, "utf8");
    const turkish = translateText(source, "tr", "plain");
    if (turkish.error || turkish.changed > 0) continue;          // yer tutuculu şablon ya da İngilizce dosya / a template or an English file
    read++;
    assert.ok(translate(source, "en", "plain", file).exact, `${file}: düz kip birebir döner / plain mode is exact`);
    const t = translate(source, "en", "default", file);
    if (!t.exact) inexact.push(file);
    const back = translateText(t.text, "tr").text;
    assert.equal(back.replace(/ +/gu, ""), source.replace(/ +/gu, ""), `${file}: fark yalnız boşluktur / only spaces differ`);
    const a = source.split("\n"), b = back.split("\n");
    assert.deepEqual(t.inexactLines, a.flatMap((line, i) => (line === b[i] ? [] : [i + 1])), file);
    if (normal(source) && t.text.split("\n").every((line) => line.length <= 100)) assert.ok(normal(t.text), `${file}: biçimli dosya biçimli kalır / still formatted`);
  }
  assert.ok(read > 100, `yalnız ${read} dosya okundu`);
  assert.ok(inexact.length <= read * 0.05, `boşluğu birebir dönmeyen dosya arttı / more inexact files: ${inexact.join(", ")}`);
});
