// grammar-generate.mjs — dilbilgisinin sözcük kuralları tek sözlükten üretilir (IKD-EDT-A01)
//                        the word rules of the grammar come from the one vocabulary
//
//   Kısıtlı Modda ve ağaç hazır olmadan önce renkleri yalnız TextMate dilbilgisi verir. Sözcük taşıyan üç kuralı
//   elle yazılsaydı İngilizce dosya anahtar sözcük rengini sessizce yitirirdi.
//   In Restricted Mode, and before the tree is ready, colours come from the TextMate grammar only. If its three rules
//   with words were written by hand, an English file could silently lose its keyword colours.
//
//   Kaynak / source: oz/ceviri/dil-sozlugu.json → keywords. Çalıştıran / run by: npm run build.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DEFAULTS = {
  dictionary: fileURLToPath(new URL("../../../oz/ceviri/dil-sozlugu.json", import.meta.url)),
  grammar: fileURLToPath(new URL("../syntaxes/sarmal.tmLanguage.json", import.meta.url)),
};

/** Kural ailesi → asıl Türkçe sözcükler. / Rule family → canonical Turkish words. */
export const WORD_RULES = {
  control: ["çağır", "Tip", "Kural"],
  naming: ["Kural", "Tip"],
  logical: ["ve", "veya", "değil"],
};

/** Üretilmiş dilbilgisinin metni; diske dokunmaz. / Text of the generated grammar; writes nothing. */
export function generateGrammar(dictionaryText, grammarText) {
  const { keywords } = JSON.parse(dictionaryText);
  const both = (canonical) => {
    const english = canonical.map((word) => keywords[word]?.en);
    if (english.some((word) => !word)) throw new Error(`dil-sozlugu.json: keywords has no English word for ${canonical.join(", ")}`);
    return [...canonical, ...english].join("|");
  };
  // `not: "…"` bir alandır, işleç değildir: iki noktadan önceki sözcük alan renginde kalır.
  // `not: "…"` is a field, not an operator: a word before a colon keeps the colour of a field.
  // Kısa çizgi de sözcüğün parçasıdır: `dependency-not-mechanical` içindeki `not` işleç değildir.
  // A hyphen belongs to the word: the `not` in `dependency-not-mechanical` is no operator.
  const word = (canonical) => `(?<![\\p{L}\\p{N}_-])(${both(canonical)})(?![\\p{L}\\p{N}_-])(?!\\s*:)`;
  const grammar = JSON.parse(grammarText);
  grammar.repository["anahtarlar"].match = word(WORD_RULES.control);
  grammar.repository["mantik-islecleri"].match = word(WORD_RULES.logical);
  grammar.repository["kuralAdi"].match = `\\b(${both(WORD_RULES.naming)})\\s+([\\p{L}_][\\p{L}\\p{N}_]*)(?=\\s*\\()`;
  return JSON.stringify(grammar, null, 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const before = readFileSync(DEFAULTS.grammar, "utf8");
  const after = generateGrammar(readFileSync(DEFAULTS.dictionary, "utf8"), before);
  if (after !== before) writeFileSync(DEFAULTS.grammar, after);
  console.log(after === before ? "grammar is fresh" : "grammar written");
}
