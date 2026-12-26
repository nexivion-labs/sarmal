// hostile-source.ts — zor ama geçerli .sar metinleri üretir / makes hard but valid .sar texts
//
//   Aynı tohum aynı metni verir. Sekme, CRLF, alanlar arası yorum, emoji, çok satırlı metin, belge bloğu, boşluksuz ve
//   çok boşluklu yazım rastgele karışır. Sözcükler elle seçilmiştir; metin her zaman ayrıştırılır.
//   The same seed gives the same text. Tabs, CRLF, comments between fields, emoji, multi-line strings, document blocks,
//   missing and doubled spaces are mixed at random. The text always parses.

export function hostileSource(seed: number): string {
  let state = seed * 2654435761 + 1;
  // Park-Miller benzeri küçük üreteç / a small generator
  const random = (n: number): number => { state = (Math.imul(state ^ (state >>> 15), 2246822507) + 3266489909) | 0; return ((state ^ (state >>> 13)) >>> 0) % n; };
  const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
  const style = random(4);                                       // 0 düzgün · 1 satırlara bölünmüş · 2 sekmeli · 3 karışık / tidy, broken, tabs, mixed
  const text = (): string => pick(['"x"', '"durum: beklemede 🍃"', '"👩‍💻 görev \\" // değil"', '"iki\n   satır: ( [ {"', '"""\n  Adım( kod: X )\n  } // ── Adım X kapanışı ──\n  """', '""', '"C:\\\\"']);
  const gap = (): string => {
    const tidy = [" ", " ", " ", ""], broken = ["\n", "\n  ", "\n      ", " ", "\n\n"], tabs = ["\t", "\t\t", "\n\t", " "];
    const odd = [" /* görev: Adım( */ ", " // durum: 🍃 beklemede\n", "\n// ), kod: A\n  ", "\r\n", "  ", "/**/"];
    return pick([tidy, broken, tabs, [...tidy, ...broken, ...tabs, ...odd]][style]!);
  };
  const colon = (): string => pick([":", ": ", ": ", ":  ", ":    ", style > 1 ? ":\t" : ": ", style > 2 ? " : " : ": ", style > 2 ? ":\n  " : ": "]);
  const code = (): string => pick(["A", "ADM-GIRIS", "STR-2.1", "PRJ-A::KOD-X", "durum_1"]);
  const field = (depth: number): string => {
    switch (random(depth > 2 ? 7 : 11)) {
      case 0: return `durum${colon()}${pick(["beklemede", "geliştirmede", "tamamlandı", "bloklu", "⏳"])}`;
      case 1: return `${pick(["ne", "görev", "sınır", "ad", "not"])}${colon()}${text()}`;
      case 2: return `${pick(["bağımlı", "referans", "besler"])}${colon()}[${gap()}${code()},${gap()}${code()}${gap()}]`;
      case 3: return `öncelik${colon()}${pick(["p0", "p1"])}`;
      case 4: return `alanlar${colon()}{${gap()}durum${colon()}metin,${gap()}görev${colon()}{ tür: sayı, zorunlu: evet }${gap()}}`;
      case 5: return `koşul${colon()}adım.durum == tamamlandı ${pick(["ve", "veya"])}${gap() || " "}değil adım.görev`;
      case 6: return `kişiler${colon()}[${gap()}{ rol${colon()}kurucu,${gap()}hitap${colon()}${text()} }${gap()}]`;
      default: return `koşu${colon()}${node("Koşum", depth + 1, false)}`;
    }
  };
  const list = (depth: number): string => {
    const n = 1 + random(5), fields = [`${pick(["kod", "kod", "🆔"])}${colon()}${code()}`];
    while (fields.length < n) fields.push(field(depth));
    return fields.map((f, i) => f + (i < fields.length - 1 ? "," + (gap() || " ") : random(4) ? "" : ",")).join("");
  };
  const node = (type: string, depth: number, body = random(2) === 0): string => {
    const head = `${type}${style > 2 ? pick(["", " "]) : ""}(${gap()}${list(depth)}${gap()})`;
    if (!body || depth > 2) return head;
    const inner = Array.from({ length: random(4) }, () => pick([() => `${field(depth)}`, () => `${node(pick(["Adım", "Katman", "🍃"]), depth + 1)}`, () => "--> ADM-SON"])());
    const label = random(3) ? "" : pick([" // ── Faz A kapanışı ──", " // ── Faz A kapanışı ──  ", "    // Faz bitti"]) + "\n";
    return `${head} {${gap()}${inner.join("\n" + gap())}\n${" ".repeat(random(5))}}${label}`;
  };
  const document = pick(["", "", "// 🍃 üst yorum\n", "-->|\n## Amaç\n\tAdım durum: beklemede [ {\n|<--\n", "/// Adım belgesi\n"]);
  const body = document + Array.from({ length: 1 + random(3) }, () => node(pick(["Faz", "Adım", "Blok", "Kural"]) === "Kural" ? "Kural sıra" : pick(["Faz", "Adım", "Blok"]), 0)).join("\n");
  const ending = pick(["", "\n", "\n\n\n", "  \t"]);
  return random(4) ? body + ending : (body + ending).replace(/\r?\n/gu, "\r\n");
}
