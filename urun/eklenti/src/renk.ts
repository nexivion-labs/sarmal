  // ═══════════════════════════════════════════════════════════════════════════
// renk.ts — Anlamsal renklendirme (semantic tokens) · AĞAÇ METAFORU
//
//   Omurga (kök→yaprak) ağaç renkleriyle boyanır (Founder 2026-07-01):
//     🌱 kök (Proje) koyu kahve · 🪵 gövde (Blok) kahve · 🌿 dal (Faz) açık kahve
//     🍃 ufak dal (Katman) daha açık · 🍂 yaprak (Adım) yeşil · 🍎 meyve (urun) mor erik
//   Omurga dışı aileler → SNF-0 aile paleti.
//   Parametre adları + KOD'lar → SOLUK/nötr (ağaç renkleri yıldız kalsın, göz yorulmasın).
//   Renkler package.json'da. Ayrıştırılamayan belge → boyama yok.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { programAl } from "./onbellek.ts";   // EKL-F9-A06: paylaşımlı AST önbelleği
import type { Dugum, Deger } from "../../cekirdek/src/sozdizim.ts";
import { writtenForm } from "../../cekirdek/src/vocabulary.ts";
import { snfBul } from "./ortak.ts";
import { colorsServed, hasColors, onPinnedLinesStale } from "./first-paint.ts";

// Ağaç omurgası — TİP'e göre (kök koyu → yaprak yeşil).
const AGAC_TOKEN: Record<string, string> = {
  "ÇalışmaAlanı": "sarmalBahce",
  "Uygulama": "sarmalAgac",
  "Proje": "sarmalKok",
  "Blok": "sarmalGovde",
  "Faz": "sarmalDal",
  "Katman": "sarmalAltDal",
  "AltKatman": "sarmalAltDal",   // ufak dal — aynı renk ailesi, ayrışma girinti+ad
  "Adım": "sarmalYaprak",
};

// Omurga dışı → AİLE'ye göre (meyve dahil).
const AILE_TOKEN: Record<string, string> = {
  temel: "sarmalKok",
  plan: "sarmalGovde",
  bilgi: "sarmalBilgi",
  orkestrasyon: "sarmalOrkestrasyon",
  etmen: "sarmalEtmen",
  yuzey: "sarmalYuzey",
  yasa: "sarmalYasa",
  teknoloji: "sarmalTeknoloji",
  urun: "sarmalMeyve",
  surec: "sarmalSurec",
  nitelik: "sarmalNitelik",
  oz: "sarmalOz",
  davranis: "sarmalDavranis",
  arkayuz: "sarmalArkayuz",
};

// K2 imza renkleri (EKL-F3-A03): SNF renkPaleti.kodOnekleri anahtarı → token adı.
// Bu eşleme renk-uret.mjs ile BİREBİR aynı sırada tutulur (renk oradan üretilir).
// Her grup iki dilin öneklerini taşır: `AGT-LEAD`, `ETM-LEAD` ile aynı renktir. / Every group holds the prefixes of both languages.
const ONEK_TOKEN: Record<string, string> = {
  "ETM|ORK|ANY|AGT|ORC|CON": "sarmalKodEtmen",
  "BCR|YTN|SKL|CAP": "sarmalKodBeceri",
  "BLK|TTK|KNC|MEM|TRG|HOK": "sarmalKodBellek",
  "HTR|REM": "sarmalKodHatir",
  "K|SD|GK|FEL|DEC": "sarmalKodYasa",
  "EKR|TEM|KRT|SCR|THM|CRD": "sarmalKodYuzey",
  "PLN|ADM|FZ|KTM|EKL|STP": "sarmalKodPlan",
  "SNF|DRM|RAY|TAX|STA": "sarmalKodOz",
};

const TOKEN_LISTE = [
  "sarmalBahce", "sarmalAgac", "sarmalKok", "sarmalGovde", "sarmalDal", "sarmalAltDal", "sarmalYaprak", "sarmalMeyve",
  "sarmalBilgi", "sarmalOrkestrasyon", "sarmalEtmen", "sarmalYuzey", "sarmalYasa", "sarmalTeknoloji", "sarmalSurec", "sarmalNitelik", "sarmalOz", "sarmalDavranis", "sarmalArkayuz",
  "sarmalParam", "sarmalKod", "sarmalKenar", "sarmalDizgi",
  ...Object.values(ONEK_TOKEN),
];
const PARAM = TOKEN_LISTE.indexOf("sarmalParam");
const KOD = TOKEN_LISTE.indexOf("sarmalKod");
// 🔗 kenar alanları (bağımlı·besler) özgü renkte — bağımlılık iskeleti tek bakışta seçilir (ORK-1.2)
const KENAR = TOKEN_LISTE.indexOf("sarmalKenar");
const KENAR_ALANLARI = new Set(["bağımlı", "besler"]);

/** "ETM-PY-PYTEST" → sarmalKodEtmen dizini; eşleşme yoksa genel KOD. */
function kodDizini(metin: string): number {
  const onek = metin.split("-")[0];
  for (const [grup, token] of Object.entries(ONEK_TOKEN)) {
    if (grup.split("|").includes(onek)) return TOKEN_LISTE.indexOf(token);
  }
  return KOD;
}
// Açık temada her simge bu niteliği taşır; açık renkler tema ADINA değil temanın TÜRÜNE bağlanır. Adında `light` geçmeyen
// açık temada (Latte, Dawn, Day…) cümleler beyaz zeminde beyaz kalıyordu.
// On a light theme every token carries this modifier, so the light colours follow the KIND of the theme and not its name.
// On a light theme without `light` in its name (Latte, Dawn, Day…) the sentences stayed white on white.
export const LIGHT_MODIFIER = "sarmalLight";
export const efsane = new vscode.SemanticTokensLegend(TOKEN_LISTE, [LIGHT_MODIFIER]);

const onLightTheme = (): boolean => {
  const kind = vscode.window.activeColorTheme?.kind;
  return kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight;
};

/** Tırnaklı metnin satır satır parçaları; bir simge satır sınırını aşamaz. / A quoted text row by row; a token cannot cross a line end. */
const QUOTED = /"""[\s\S]*?"""|"(?:\\[\s\S]|[^"\\])*"/y;

export function renkSaglayici(): vscode.DocumentSemanticTokensProvider {
  // Renk, metin değişmeden de istenir (tema türü, sabit üst satırlar); aynı metin ikinci kez çözümlenmez.
  // Colours are also asked for without a new text (theme kind, pinned lines); the same text is not worked through twice.
  const answers = new WeakMap<vscode.TextDocument, { version: number; light: boolean; types: unknown; tokens: vscode.SemanticTokens }>();
  const changed = new vscode.EventEmitter<void>();
  vscode.window.onDidChangeActiveColorTheme?.(() => changed.fire());
  onPinnedLinesStale(() => changed.fire());
  return {
    onDidChangeSemanticTokens: changed.event,
    provideDocumentSemanticTokens(doc) {
      const snf = snfBul(doc);
      if (!snf) { colorsServed(doc, false); return null; }
      const light = onLightTheme(), known = answers.get(doc);
      if (known && known.version === doc.version && known.light === light && known.types === snf.widgetTipleri) {
        colorsServed(doc, true);
        return known.tokens;
      }
      const aile = new Map<string, string>(snf.widgetTipleri.map((t) => [t.ad, t.aile]));

      const bildirimler: Dugum[] | undefined = programAl(doc)?.bildirimler;   // EKL-F9-A06: tek parse
      if (!bildirimler) {
        // Yarım kalmış bir satırda `null` dönmek bütün renkleri siler; VS Code "busy" hatasında eldeki renkleri korur.
        // Returning `null` for a half-typed line wipes every colour; on a "busy" error VS Code keeps the ones it has.
        if (hasColors(doc)) throw new Error("busy: the file does not parse at the moment");
        colorsServed(doc, false);
        return null;
      }

      // Uzunluk dosyadaki yazımdan ölçülür: `bağımlı` 7, `dependsOn` 9 harftir.
      // Lengths come from the word in the file, never from the canonical name.
      const text = doc.getText();
      const lines = text.split("\n");
      const lineStarts: number[] = [];
      for (let i = 0, at = 0; i < lines.length; at += lines[i]!.length + 1, i++) lineStarts.push(at);
      const rest = (x: { satir: number; sutun: number }): string => (lines[x.satir - 1] ?? "").slice(x.sutun - 1);
      const nameLength = (x: { ad: string; written?: string; satir: number; sutun: number }): number =>
        rest(x).startsWith("-->") ? 3 : writtenForm(x).length + (rest(x).startsWith("@") ? 1 : 0);

      const tokenlar: Array<{ s: number; c: number; u: number; t: number }> = [];
      const ekle = (satir: number, sutun: number, uzunluk: number, idx: number): void => {
        if (idx >= 0 && uzunluk > 0) tokenlar.push({ s: satir - 1, c: sutun - 1, u: uzunluk, t: idx });
      };

      // `@mühür:…` değeri tırnaksızdır ve konumu `@` işaretidir; dizgi rengi almaz.
      // The value of `@seal:…` has no quotes and sits at the `@`; it gets no string colour.
      const DIZGI = TOKEN_LISTE.indexOf("sarmalDizgi");
      const colorQuoted = (v: Deger): void => {
        QUOTED.lastIndex = (lineStarts[v.satir - 1] ?? text.length) + v.sutun - 1;
        const rows = QUOTED.exec(text)?.[0].split("\n") ?? [];
        rows.forEach((row, i) => {
          const indent = i ? row.length - row.trimStart().length : 0;
          ekle(v.satir + i, (i ? 1 : v.sutun) + indent, row.trimEnd().length - indent, DIZGI);
        });
      };

      const degerTokenla = (v: Deger): void => {
        // DİZGİ (Founder 2026-09-02): niyet metinleri anlamsal token ALIR. Kusur
        // bir aydır açıktı ve yeri yanlış aranıyordu: dizgiler yalnız TextMate
        // kapsamıyla (string.quoted.double.sar) boyanıyordu, o kapsamın rengi ise
        // paketin configurationDefaults ilanından boyayıcıya HİÇ ulaşmaz (iki
        // bağımsız ölçüm). Dolayısıyla kanonun beyazı yalnız deponun kendi ayar
        // dosyasını taşıyan pencerede görünüyor, doğan her projede niyet metinleri
        // editörün kendi dizgi rengine (maviye) düşüyordu. Anlamsal token yolu ise
        // çalışmaktadır ve otuz tip bugün oradan gelmektedir; dizgi de o yola alındı.
        // Çok satırlı dizgi satır satır boyanır; eskiden temanın turuncusunda kalıyordu.
        // A text of several lines gets one token per row; it used to stay in the orange of the theme.
        if (v.tur === "metin" && v.metin !== undefined) colorQuoted(v);
        else if (v.tur === "kod" && v.metin) ekle(v.satir, v.sutun, writtenForm(v).length, kodDizini(v.metin));
        else if (v.tur === "widget" && v.dugum) gez(v.dugum);
        else if (v.tur === "liste") for (const o of v.ogeler ?? []) degerTokenla(o);
        else if (v.tur === "harita") for (const c of v.ciftler ?? []) { ekle(c.satir, c.sutun, nameLength(c), PARAM); degerTokenla(c.deger); }
      };

      const gez = (d: Dugum): void => {
        if (d.tur === "widget") {
          const tip = AGAC_TOKEN[d.ad] ?? (aile.has(d.ad) ? AILE_TOKEN[aile.get(d.ad)!] : undefined);
          if (tip) ekle(d.satir, d.sutun, writtenForm(d).length, TOKEN_LISTE.indexOf(tip));
        }
        for (const p of d.parametreler) { ekle(p.satir, p.sutun, nameLength(p), KENAR_ALANLARI.has(p.ad) ? KENAR : PARAM); degerTokenla(p.deger); }
        for (const o of d.ozellikler) { ekle(o.satir, o.sutun, nameLength(o), KENAR_ALANLARI.has(o.ad) ? KENAR : PARAM); degerTokenla(o.deger); }
        for (const c of d.cocuklar) gez(c);
      };
      for (const b of bildirimler) gez(b);

      tokenlar.sort((x, y) => x.s - y.s || x.c - y.c);
      const yapici = new vscode.SemanticTokensBuilder(efsane);
      for (const tk of tokenlar) yapici.push(tk.s, tk.c, tk.u, tk.t, light ? 1 : 0);
      colorsServed(doc, true);
      const tokens = yapici.build();
      answers.set(doc, { version: doc.version, light, types: snf.widgetTipleri, tokens });
      return tokens;
    },
  };
}
