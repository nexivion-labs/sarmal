// bilingual-fixture.ts — iki dilde aynı içerik / the same content in both languages
//
//   Sözlükteki her tipi, alanı, kapalı değeri, harita anahtarını ve anahtar sözcüğü taşıyan bir .sar metni. Ayrıştırıcıyı
//   kullanmadan, doğrudan sözlükten yazılır; böylece onu sınayabilir.
//   A .sar text with every type, field, closed value, map key and keyword. It is written from the vocabulary itself,
//   without the parser, so it can test the parser.
import { VOCABULARY_DATA as DATA } from "../src/vocabulary-data.ts";
import type { Lang } from "../src/vocabulary.ts";

export function everyWord(lang: Lang): string {
  const say = ([tr, en]: [string, string]): string => (lang === "tr" ? tr : en);
  const type = (name: string): string => say([name, DATA.types[name]!]);
  const field = (name: string): string => say([name, DATA.fields[name]!]);
  const key = (name: string): string => say([name, DATA.keywords[name]!]);
  const lines: string[] = [`${key("çağır")} ANA @${key("mühür")}:3f2a9c1b04de`, ""];
  let n = 0;
  // `Kural` bir ad ister: Kural ad( … ). / A rule needs a name.
  const open = (name: string): string => (name === "Kural" ? `${key("Kural")} rule_${++n}(` : `${type(name)}(`);
  const node = (name: string, body: string): void => { lines.push(`${open(name)} ${field("kod")}: NODE-${++n}, ${body} )`); };

  for (const name of Object.keys(DATA.types)) node(name, `${field("ad")}: "Ad durum Step"`);
  const closed = new Set([...Object.keys(DATA.values), "koşul", "durunca", "kod"]);
  for (const name of Object.keys(DATA.fields)) if (!closed.has(name)) node("Adım", `${field(name)}: [ FREE-1, "${name}" ]`);
  for (const [name, table] of Object.entries(DATA.values)) {
    const owner = DATA.valueScope[name]?.find((t) => t !== "*") ?? "Adım";
    for (const pair of Object.entries(table)) node(owner, `${field(name)}: ${say(pair)}`);
  }
  for (const [name, table] of Object.entries(DATA.mapKeys)) {
    const pairs = Object.entries(table).map((pair) => `${say(pair)}: "x"`).join(", ");
    node(name === "tipografi" || name === "renkler" ? "Tema" : "Proje", name === "alanlar.*" ? `${field("alanlar")}: { ad: { ${pairs} } }` : `${field(name)}: { ${pairs} }`);
  }
  node("Sözleşme", `${field("istek")}: { ${Object.entries(DATA.contractWords).map((pair, i) => `ad${i}: ${say(pair)}`).join(", ")} }`);
  lines.push(`${key("Tip")} Müşteri( ${field("ne")}: "x" )`);
  const root = lang === "tr" ? "adım" : "step", state = say(["tamamlandı", DATA.values["durum"]!["tamamlandı"]!]);
  lines.push(`${key("Kural")} order( ${field("koşul")}: ${root}.${field("durum")} == ${state} ${key("ve")} ${key("değil")} ${root}.${field("görev")} ${key("veya")} ${field("ad")}.${key("uzunluk")} > 3 )`);
  return lines.join("\n") + "\n";
}

/** Ağacın dilden ve konumdan bağımsız yüzü. / The tree without language and position. */
export function meaning(tree: unknown): string {
  const ignored = new Set(["written", "writtenKeyword", "language", "votes", "satir", "sutun"]);
  return JSON.stringify(tree, (k, v: unknown) => (ignored.has(k) ? undefined : v));
}
