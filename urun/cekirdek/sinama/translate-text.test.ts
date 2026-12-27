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
import { hostileSource } from "./hostile-source.ts";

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

test("gövde parametrelerin sütununda sürüyorsa sütun bölünmez / a column goes on from the parameters into the body", () => {
  // Son satır dosyayı biçimleyicinin biçiminden çıkarır. / The last line keeps the file out of the form of the formatter.
  const source = `Adım( kod: A,
  üretir: [ X ],
  ne:     "b" ) {
  görev:  "c"
  kabul:  "d"
}
   Adım( kod: B, ne: "x" )
`;
  assert.equal(english(source), `Step( id: A,
  produces:   [ X ],
  what:       "b" ) {
  task:       "c"
  acceptance: "d"
}
   Step( id: B, what: "x" )
`);
  assert.equal(english('Adım( kod: A,\n  ne:    "b" ) {\n  görev: "c"\n}\n   Adım( kod: B, ne: "x" )\n'), 'Step( id: A,\n  what: "b" ) {\n  task: "c"\n}\n   Step( id: B, what: "x" )\n');
});

test("serbest alanın yaygın değerleri çevrilir, benzer yazım karışmaz / common values of free fields are translated and look-alikes stay apart", () => {
  const source = `Beceri( kod: B, yığın: guvenlik )
Beceri( kod: C, yığın: güvenlik )
AltKatman( kod: D, departman: güvenlik )
AltKatman( kod: E, departman: içerik )
İşAkışı( kod: F, durak: uretim )
İşAkışı( kod: G, durak: üretim )
Şablon( kod: H, doldurur: orkestratör, girdiler: [ adım ] )
Görev( kod: I, sonuç: bekliyor )
Tip Kutu( içerir: [ Metin, Düğme ] )
`;
  const t = translate(source, "en");
  assert.ok(t.exact);
  assert.equal(t.text, `Skill( id: B, stack: security )
Skill( id: C, stack: güvenlik )
Sublayer( id: D, department: security )
Sublayer( id: E, department: content )
Workflow( id: F, stop: production )
Workflow( id: G, stop: üretim )
Template( id: H, filledBy: orchestrator, inputs: [ adım ] )
Task( id: I, result: waiting )
Type Kutu( contains: [ Text, Button ] )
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

// ── ZOR GİRDİLER / HOSTILE INPUTS ────────────────────────────────────────────

test("boşluksuz yazılmış değer bozulmaz / a value written without a space survives", () => {
  // Hizada hiç boşluğu olmayan değer ile onun önüne eklenen boşluk aynı sütundadır.
  // The value and the space added before it start in the same column.
  assert.equal(english(`Model( kademe:usta,\n       durum: bloklu )`), `Model( tier:  expert,\n       status:blocked )`);
  assert.equal(english(`Adım( görev:"x",\n      kabul:"y" )`), `Step( task:"x",\n      acceptance:"y" )`);
});

test("sekmeyle hizalanmış satırda boşluk değişmez / lines aligned with tabs keep their white space", () => {
  assert.equal(english(`Adım( kod: A ) {\n\tgörev:\t"x" // bir\n\tkabul:\t"y"\t// iki\n}`), `Step( id: A ) {\n\ttask:\t"x" // bir\n\tacceptance:\t"y"\t// iki\n}`);
});

test("alanlar arasındaki yorum yerinde kalır / comments between fields stay where they are", () => {
  assert.equal(english(`Adım /* tip */ ( /* görev: */ kod /* kod */ : /* A */ A, // durum: bloklu\n  /* ad: "x"\n  durum: */ durum: /* → */ bloklu )`),
    `Step /* tip */ ( /* görev: */ id /* kod */ : /* A */ A, // durum: bloklu\n  /* ad: "x"\n  durum: */ status: /* → */ blocked )`);
});

test("alandan önceki emoji sütunu kaydırmaz / emoji before a field do not shift the columns", () => {
  assert.equal(english(`Adım( kod: A, ad: "👩‍👩‍👧 🇹🇷 é", durum: bloklu ) // 🍃`), `Step( id: A, name: "👩‍👩‍👧 🇹🇷 é", status: blocked ) // 🍃`);
  assert.equal(english(`🍃( 🆔: A, ne: "🍃", durum: bloklu )`), `🍃( 🆔: A, what: "🍃", status: blocked )`);
});

test("kapanış etiketi sonundaki boşluk ve birden çok ayraçla da çevrilir / the closing label is found with trailing spaces and several brackets", () => {
  assert.equal(english(`Faz( kod: F ) { Blok( kod: B ) {\n} } // ── Faz F kapanışı ──  \n`), `Phase( id: F ) { Block( id: B ) {\n} } // ── Phase F end ──  \n`);
  assert.equal(english(`Faz( kod: F ) { // ── Faz F kapanışı ──\n}`), `Phase( id: F ) { // ── Faz F kapanışı ──\n}`, "ayraçtan sonra değilse etiket değildir / no label without a closing bracket");
});

test("CRLF dosyanın yerleşimi LF dosyanınki gibidir / a CRLF file gets the layout of the LF file", () => {
  // Biçimlendirici parametre satırını gövdeyle aynı kümede hizalar. / The formatter aligns the parameter line with the body.
  const source = `Adım( kod: A,\n  ne:    "x" ) {\n  görev: "y"\n  kabul: "z"\n}\n`;
  assert.equal(english(source), `Step( id: A,\n  what:       "x" ) {\n  task:       "y"\n  acceptance: "z"\n}\n`);
  for (const mode of ["plain", "default"] as const) assert.equal(english(source.replaceAll("\n", "\r\n"), mode), english(source, mode).replaceAll("\n", "\r\n"));
});

test("boş ve sözcüksüz dosya olduğu gibi döner / an empty file and a file without words come back as they are", () => {
  for (const source of ["", " ", "\n", "\r\n\t", "// durum: bloklu", "/// Adım\n", "/* Faz */"]) assert.deepEqual(translateText(source, "en"), { text: source, exact: true, inexactLines: [], changed: 0, edits: [] });
});

test("yarım kalmış dosya hatasını söyler ve değişmez / a half-written file tells its error and stays", () => {
  const whole = `Adım( kod: A, ne: "bir", bağımlı: [ B ] ) { görev: """x""" /* y */ }`;
  let errors = 0;
  for (let end = 1; end < whole.length; end++) for (const mode of ["plain", "default"] as const) {
    const source = whole.slice(0, end), t = translateText(source, "en", mode);
    if (!t.error) continue;
    errors++;
    assert.deepEqual([t.text, t.exact, t.changed, t.edits.length], [source, false, 0, 0], source);
  }
  assert.ok(errors > 100);
});

test("çok uzun satır ve çok derin iç içelik dönüştürücüyü düşürmez / very long lines and very deep nesting do not break the converter", () => {
  const steps = `Adım( kod: A, durum: bloklu ) `.repeat(20_000), started = performance.now();
  const t = translateText(steps, "en");
  assert.equal(t.text, `Step( id: A, status: blocked ) `.repeat(20_000));
  assert.ok(t.exact);
  assert.ok(performance.now() - started < 30_000, "süre satır uzunluğunun karesiyle büyümez / time does not grow with the square of the length");
  const deep = translateText(`Adım( kod: ${"[".repeat(100_000)}${"]".repeat(100_000)} )`, "en");
  assert.match(deep.error!.ingilizceMesaj, /nested too deeply/u);
});

test("rastgele zor dosyalar iki kipte de sağlam döner / random hard files come back sound in both modes", () => {
  const solid = (text: string): string => text.replace(/[ \r]+/gu, "");
  for (let seed = 0; seed < 150; seed++) {
    const source = hostileSource(seed);
    assert.ok(translate(source, "en", "plain", `${seed}`).exact, `${seed}`);
    const t = translate(source, "en", "default", `${seed}`);
    assert.equal(solid(translateText(t.text, "tr").text), solid(source), `${seed}: fark yalnız boşluktur / only spaces differ`);
    assert.equal(solid(t.text), solid(translateText(source, "en", "plain").text), `${seed}: iki kip aynı sözcükleri yazar / both modes write the same words`);
    assert.equal(t.text.split("\t").length, source.split("\t").length, `${seed}: sekme sekme kalır / a tab stays a tab`);
  }
});

// ── DEPONUN KENDİ DOSYALARI / THE FILES OF THE REPOSITORY ────────────────────
test("deponun her .sar dosyası İngilizceye çevrilip geri döner / every .sar file of the repository goes to English and back", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const files = execFileSync("git", ["-C", root, "ls-files", "-z", "*.sar"], { encoding: "utf8" }).split("\0").filter(Boolean);
  const inexact: string[] = [];
  let read = 0, columns = 0;
  const broken: string[] = [];
  // Alt alta aynı girintide ve aynı değer sütununda duran iki alan, biri birden çok boşlukla. / Two neighbouring fields that share a value column on purpose.
  const cell = (line: string): { indent: number; pad: number; column: number } | undefined => {
    const m = /^(\s*)[\p{L}_][\p{L}\p{N}_]*:( *)\S/u.exec(line);
    return m ? { indent: m[1]!.length, pad: m[2]!.length, column: m[0].length } : undefined;
  };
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
    const cells = a.map(cell), next = t.text.split("\n").map(cell);
    for (let i = 1; i < cells.length; i++) {
      const [x, y] = [cells[i - 1], cells[i]];
      if (!x || !y || x.indent !== y.indent || x.column !== y.column || (x.pad === 1 && y.pad === 1)) continue;
      columns++;
      if (next[i - 1]?.column !== next[i]?.column) broken.push(`${file}:${i + 1}`);
    }
    if (normal(source)) assert.ok(normal(t.text), `${file}: biçimli dosya biçimli kalır / still formatted`);
  }
  assert.ok(read > 100, `yalnız ${read} dosya okundu`);
  assert.ok(columns > 500, `yalnız ${columns} sütun çifti ölçüldü`);
  assert.deepEqual(broken, [], "değer sütunu bozuldu / a value column broke");
  assert.ok(inexact.length <= read * 0.05, `boşluğu birebir dönmeyen dosya arttı / more inexact files: ${inexact.join(", ")}`);
});

test("columns: fields that share a column share it after the translation, also around a list or a longer field", () => {
  for (const source of [
    'Fikir( kod:    FKR-1,\n  durum:         park,\n  ne:            "x",\n  tekrarBakmaKoşulu: "later",\n  not:           "y" )\n',
    'Adım( kod: ADM-1 ) {\n  ad:         "a"\n  görev: [\n    "one"\n  ]\n  ne:         "b"\n  bağımlı:    [ ADM-2 ]\n}\n',
  ]) {
    const { text } = translateText(source, "en"), at = (line: string): number | undefined => { const m = /^(?:\s*|\w+\( )[\p{L}]+:\s*/u.exec(line); return m?.[0].length; };
    const before = source.split("\n"), after = text.split("\n");
    before.forEach((line, i) => before.forEach((other, j) => {
      if (j <= i || /^\w/u.test(line) || at(line) === undefined || at(line) !== at(other) || !/:\s{2,}/u.test(line)) return;
      assert.equal(at(after[i]!), at(after[j]!), `${after[i]}\n${after[j]}`);
    }));
  }
});

test("columns: names of equal length are no column, and a list or another field ends one", () => {
  // `dimensions` ile `thresholds` aynı boydadır; dosya bu yüzden birebir dönmez ve bütün sütunlar korunur. / Equal names make the way back inexact, so every column is kept.
  const inexact = '    Adım( boyutlar: "x",\n          eşikler:  "y" )\n';
  const same = (turkish: string, expected: string): void => {
    assert.equal(english(turkish), expected);
    const t = translateText(turkish + inexact, "en");
    assert.ok(!t.exact);
    assert.equal(t.text.slice(0, expected.length), expected);
  };
  // `görev`, `kabul` ve `sınır` yalnız aynı boydadır; sütun `sınır` ile `koşu` arasındadır. / Only `sınır` and `koşu` were put in a column.
  const step = `    Adım( kod: ADM-A, ad: "a",
      referans: [ ADM-B ],
      ne: "b" ) {
      görev: "c"
      kabul: [
        "d"
      ]
      sınır: "e"
      koşu:  Koşum( kod: KSM-A, mühür: COMPLETED )
    }
`;
  same(step, `    Step( id: ADM-A, name: "a",
      references: [ ADM-B ],
      what: "b" ) {
      task: "c"
      acceptance: [
        "d"
      ]
      boundary: "e"
      lastRun:  Run( id: KSM-A, seal: COMPLETED )
    }
`);
  // Sütun ilk listede biter; altındaki tek boşluklu alanlar ona girmez. / The column ends with the first list; the fields below it have one space.
  same(`    Adım( kod: ADM-A,
      referans: [ ADM-B ],
      üretir:   [ KOD-A ],
      ne:       "b",
      görev:    [
        "c"
      ],
      kabul: [
        "d"
      ],
      sınır: "e" )
`, `    Step( id: ADM-A,
      references: [ ADM-B ],
      produces:   [ KOD-A ],
      what:       "b",
      task:       [
        "c"
      ],
      acceptance: [
        "d"
      ],
      boundary: "e" )
`);
  // Kök dosya: `dil` uzayınca yalnız yanındaki alan onu izler. / The root file: when `dil` grows, only its neighbour follows.
  same(`   Proje(
  kod: PRJ-A,
  ad:  "A",
  rejim: katı,
  görünürlük: gizli,
  dil: tr,
  ne:  "a",
  uygular: ANY-A,
)
`, `   Project(
  id:   PRJ-A,
  name: "A",
  mode: strict,
  visibility: private,
  language: tr,
  what:     "a",
  applies: ANY-A,
)
`);
});
