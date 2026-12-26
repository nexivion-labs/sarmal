// textmate-mini.ts — dilbilgisini VS Code olmadan koşturan küçük okuyucu / a small reader that runs the grammar without VS Code
//
//   Yalnız sarmal.tmLanguage.json'ın kullandığı kadarını bilir: match, begin/end, captures, include, iç içe patterns.
//   Dış diller (source.python …) boş sayılır. 2026-12-26'da 835 dosyada VS Code'un kendi vscode-textmate paketiyle
//   karşılaştırıldı ve aynı sonucu verdi.
//   It knows only what sarmal.tmLanguage.json uses: match, begin/end, captures, include and nested patterns. Foreign
//   languages count as empty. On 2026-12-26 it was compared with VS Code's own vscode-textmate on 835 files: same result.

interface Rule {
  include?: string; match?: string; begin?: string; end?: string; name?: string; contentName?: string;
  captures?: Record<string, { name: string }>; beginCaptures?: Record<string, { name: string }>; endCaptures?: Record<string, { name: string }>;
  patterns?: Rule[];
}
interface Grammar { patterns: Rule[]; repository: Record<string, Rule> }
/** Bir parça ve taşıdığı renk sınıfları, dıştan içe. / A piece of text and its scopes, outside in. */
export interface Piece { line: number; text: string; scopes: string }

/** Oniguruma yazımını JavaScript'e çevirir: `\b` ve `\w` Unicode okunur. / Oniguruma spelling to JavaScript, Unicode-aware. */
function compile(source: string): RegExp {
  const word = "[\\p{L}\\p{N}_]";
  return new RegExp(source
    .replace(/\\b/g, `(?:(?<=${word})(?!${word})|(?<!${word})(?=${word}))`)
    .replace(/\[\\w-\]/g, "[\\p{L}\\p{N}_\\-]").replace(/[\\]"/g, '"').replace(/_-\]/g, "_\\-]"), "dgmu");
}

export function tokenize(grammarText: string, source: string): Piece[] {
  const grammar = JSON.parse(grammarText) as Grammar;
  const cache = new Map<string, RegExp>();
  const find = (pattern: string, line: string, from: number): RegExpExecArray | null => {
    let re = cache.get(pattern);
    if (!re) cache.set(pattern, re = compile(pattern));
    re.lastIndex = from;
    return re.exec(line);
  };
  const flat = (rules: readonly Rule[]): Rule[] => rules.flatMap((r) => {
    if (r.include) return r.include.startsWith("#") ? flat([grammar.repository[r.include.slice(1)]!]) : [];
    return r.match || r.begin ? [r] : flat(r.patterns ?? []);
  });
  const stack: { rule?: Rule; rules: Rule[]; scopes: string[] }[] = [{ rules: flat(grammar.patterns), scopes: [] }];
  const pieces: Piece[] = [];

  source.split("\n").forEach((text, line) => {
    const full = text + "\n";
    let at = 0;
    const put = (from: number, to: number, scopes: readonly string[]): void => {
      const part = text.slice(from, to);
      const joined = scopes.join(" ");
      const last = pieces.at(-1);
      if (!part) return;
      if (last && last.line === line && last.scopes === joined) last.text += part;
      else pieces.push({ line, text: part, scopes: joined });
    };
    const captured = (m: RegExpExecArray, scopes: readonly string[], names: Record<string, { name: string }> = {}): void => {
      const base = names["0"] ? [...scopes, names["0"].name] : scopes;
      let from = m.index;
      for (const [group, { name }] of Object.entries(names)) {
        const range = m.indices?.[Number(group)];
        if (group === "0" || !range) continue;
        put(from, range[0], base); put(range[0], range[1], [...base, name]); from = range[1];
      }
      put(from, m.index + m[0].length, base);
    };
    while (at < full.length) {
      const top = stack.at(-1)!;
      let best = top.rule ? find(top.rule.end!, full, at) : null, rule: Rule | undefined;
      for (const r of top.rules) {
        const m = find(r.match ?? r.begin!, full, at);
        if (m && (!best || m.index < best.index)) { best = m; rule = r; }
      }
      if (!best) { put(at, full.length, top.scopes); break; }
      put(at, best.index, top.scopes);
      const outer = top.rule?.contentName ? top.scopes.slice(0, -1) : top.scopes;
      if (!rule) { captured(best, outer, top.rule!.endCaptures); stack.pop(); }
      else {
        const scopes = rule.name ? [...top.scopes, rule.name] : top.scopes;
        captured(best, scopes, rule.match ? rule.captures : rule.beginCaptures);
        if (rule.begin) stack.push({ rule, rules: flat(rule.patterns ?? []), scopes: rule.contentName ? [...scopes, rule.contentName] : scopes });
      }
      const next = best.index + best[0].length;
      if (next === at && rule?.match) { put(at, at + 1, top.scopes); at += 1; } else at = next;
    }
  });
  return pieces;
}
