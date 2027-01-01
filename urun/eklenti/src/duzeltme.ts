// ═══════════════════════════════════════════════════════════════════════════
// duzeltme.ts — Hızlı Düzeltme (CodeActionProvider · 💡 ampul)
//
//   Ampul, imlecin durduğu satırda çıkar: ya o satırda bir tanı vardır ve
//   ampul onun düzeltmesini taşır, ya da satırın biçimi elle uğraşılacak bir
//   iş içerir ve ampul o işi tek tıka indirir. Sağ tık > Quick Fix ile de açılır.
//
//   BUGÜN SUNDUĞU YEDİ EYLEM:
//     🔧 bilinmeyen-tip → "<öneri> olarak düzelt" (tanı güdümlü · QuickFix)
//     🎓 beceri-terfisi → bekleyen Bellek'ten Beceri iskeleti üret ve kaydı ona bağla
//     💡 Karar düğümüne özet alanı ekle — bağlamı bilmeyen de okuyabilsin
//     📝 noktalı virgülle sıkışmış alanı madde listesine çevir
//     📏 uzun niyeti üç tırnaklı çok satırlı biçime katla (DIL-2.2)
//     📊 tablo satırlarını hizala (sütunlar nizami)
//     🔨🏁 durumu bir kademe ilerlet (ORK-3.2 akışı · Adım açılış satırında); tamamlama metni kendisi
//          yazmaz, panelin kapanış kapısını çağırır (sınamalar geçer ya da gerekçe yazılır)
//
//   NEDEN BİÇİM İŞLERİ AMPULDE, BİÇİMLENDİRİCİDE DEĞİL: katlama ve maddeleme
//   değere satır sonu sokar; biçimlendiricinin anlam-koruma güvencesi bunu
//   yasaklar. Bu yüzden bunlar otomatik değil, bilinçli tek-tık kararıdır.
//   (izinsiz-sarma yapısal taşıma gerektirir → hâlâ sonraki faz.)
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { uzunNiyetiKatla, tabloHizala, noktaliVirgulMaddele } from "./katla.ts";
// PNL-A22: tanılar koleksiyondan değil editörün tanı kaynağından okunur; Sorunlar paneli kapalıyken de ampul çıkar.
import { sorunTanilari } from "./sorun-tanilari.ts";
import { sarmalKaynakli } from "./satirici.ts";
import { canonicalOf, wordFor, wordTable, type Lang } from "../../cekirdek/src/vocabulary.ts";
import { namesInLanguage, spellings } from "./file-words.ts";
import { languageOf } from "./open-document.ts";
import { CLOSE_STEP_COMMAND, stepWithStatusAt } from "./step-closing-panel.ts";
import {
  DUZELTME_METINLERI,
  alaniMaddeleBasligi,
  onerilenYazimaDuzelt,
  surfaceLanguage,
} from "./yuzey-metinleri.ts";

// ── İKİ DİL (IKD-EDT-A02) ────────────────────────────────────────────────────
//   Ampul satırı iki dilde de tanır ve dosyaya dosyanın dilinde yazar; başlık okuyanın
//   dilindedir. Desenler sözlükten kurulur, elle yazılmış alan adı yoktur.
//   The bulb reads a line in both languages and writes the language of the file; its title
//   speaks to the reader. The patterns are built from the vocabulary.
const TYPE_OPENING = (type: string): RegExp => new RegExp(String.raw`(?<![\p{L}\p{N}_])${spellings("type", [type])}\s*\(`, "u");
const STEP_OPENING = TYPE_OPENING("Adım"), DECISION_OPENING = TYPE_OPENING("Karar");
const MEMORY_ID = new RegExp(String.raw`${spellings("type", ["Bellek"])}\([^)]*?${spellings("field", ["kod"])}:\s*([\p{Lu}][\p{Lu}\p{N}-]*)`, "u");
const OPEN_STATUS = new RegExp(String.raw`(${spellings("field", ["durum"])}:\s*)(${spellings("value", ["beklemede", "geliştirmede"], "durum")})(?![\p{L}-])`, "u");
const SUMMARY_FIELD = new RegExp(String.raw`(?<![\p{L}\p{N}_])${spellings("field", ["özet"])}:`, "u");

/** Beceri iskeleti; cümleler elle yazılmıştır, çünkü niyet çevrilmez. / Scaffold of a skill; the sentences are written by hand. */
function skillScaffold(id: string, source: string, lang: Lang): string {
  return lang === "en"
    ? `\nSkill( id: ${id}, provides: YTN-TODO, stack: universal,\n` +
      `       when: "TODO: when should an agent use this skill",\n` +
      `       rules: "TODO: how to do the work",\n` +
      `       antiPattern: "TODO: what to avoid",\n` +
      `       what: "Skill promoted from the memory ${source}" )\n`
    : `\nBeceri( kod: ${id}, sağlar: YTN-TODO, yığın: evrensel,\n` +
      `        neZaman: "TODO: bu beceri hangi durumda devreye girer",\n` +
      `        kurallar: "TODO: uygulama kuralları",\n` +
      `        antiDesen: "TODO: kaçınılacaklar",\n` +
      `        ne: "🎓 ${source} belleğinden terfi eden beceri" )\n`;
}

/** Yanlış yazılmış tip adına İngilizcede en yakın ad; motor yalnız Türkçe adları önerir. / Nearest English type name; the engine suggests Turkish names only. */
function nearestEnglishType(word: string): string | undefined {
  const lower = word.toLowerCase();
  let best: string | undefined, least = 3;   // iki harften uzak ad öneri değildir / a name more than two letters away is no suggestion
  for (const name of wordTable("type")?.toTr.keys() ?? []) {
    const distance = editDistance(lower, name.toLowerCase());
    if (distance < Math.min(least, word.length)) { least = distance; best = name; }
  }
  return best;
}
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Tanının asıl kimliği; İngilizce okuyana `unknown-type` diye görünebilir. / Canonical id of a diagnostic, which may be shown in English. */
function diagnosticId(tani: vscode.Diagnostic): string {
  const code = String(typeof tani.code === "object" ? tani.code.value : tani.code);
  return canonicalOf(code, "diagnostic") ?? code;
}

export function duzeltmeSaglayici(okur: () => Lang = surfaceLanguage): vscode.CodeActionProvider {
  return {
    provideCodeActions(doc, aralik, _baglam) {
      const eylemler: vscode.CodeAction[] = [];
      const okuyan = okur(), dosya = languageOf(doc, okuyan);
      const baslikYaz = (metin: string): string => okuyan === "tr" && dosya === "tr" ? metin : namesInLanguage(metin, dosya);

      // EKL-F4-A01 · uzun niyet → DIL-2.2 üç-tırnak katlaması (ÖNERİ — imleç satırında)
      // Biçimlendirici bunu otomatik YAPAMAZ: değere satır sonu girer, anlam-koruma
      // güvencesi bozulur; katlama bilinçli tek-tık kararıdır.
      const satirNo = aralik.start.line;
      const satir = doc.lineAt(satirNo).text;
      const katli = uzunNiyetiKatla(satir);
      // EKL-F5-A03 · 🟡→🎓 terfi ampulü: bekleyen Bellek'ten Beceri iskeleti
      for (const tani of sorunTanilari(doc.uri)) {
        if (diagnosticId(tani) !== "beceri-terfisi" || tani.range.start.line !== satirNo) continue;
        const belge = doc.getText();
        const kodEs = MEMORY_ID.exec(
          belge.slice(doc.offsetAt(tani.range.start)));
        const kaynakKod = kodEs?.[1] ?? "BLK-KAYNAK";
        const yeniKod = "BCR-" + kaynakKod.replace(/^(BLK|DRS)-/u, "");
        const eylem = new vscode.CodeAction(DUZELTME_METINLERI.beceriTerfisi, vscode.CodeActionKind.QuickFix);
        eylem.diagnostics = [tani];
        eylem.edit = new vscode.WorkspaceEdit();
        // Bellek düğümünün kapanışından sonra iskelet — zorunlu alanlar TODO'lu
        let son = tani.range.start.line;
        for (let i = son; i < Math.min(son + 30, doc.lineCount); i++)
          if (/\)\s*$/.test(doc.lineAt(i).text) || /\}\s*$/.test(doc.lineAt(i).text)) { son = i; break; }
        eylem.edit.insert(doc.uri, new vscode.Position(son + 1, 0),
          skillScaffold(yeniKod, kaynakKod, dosya));
        eylemler.push(eylem);
      }

      // EKL-F4-A05 · 📊 tablo hizalama (belge bloğu tabloları — kullanıcı kararıyla)
      if (/^\s*\|.*\|\s*$/.test(satir)) {
        let bas = satirNo, son = satirNo;
        while (bas > 0 && /^\s*\|.*\|\s*$/.test(doc.lineAt(bas - 1).text)) bas--;
        while (son + 1 < doc.lineCount && /^\s*\|.*\|\s*$/.test(doc.lineAt(son + 1).text)) son++;
        const blok = Array.from({ length: son - bas + 1 }, (_, i) => doc.lineAt(bas + i).text);
        const hizali = tabloHizala(blok);
        if (hizali) {
          const eylem = new vscode.CodeAction(DUZELTME_METINLERI.tabloyuHizala, vscode.CodeActionKind.RefactorRewrite);
          eylem.edit = new vscode.WorkspaceEdit();
          eylem.edit.replace(doc.uri,
            new vscode.Range(bas, 0, son, doc.lineAt(son).text.length), hizali.join("\n"));
          eylemler.push(eylem);
        }
      }

      if (katli) {
        const eylem = new vscode.CodeAction(
          DUZELTME_METINLERI.uzunNiyetiKatla, vscode.CodeActionKind.RefactorRewrite);
        eylem.edit = new vscode.WorkspaceEdit();
        eylem.edit.replace(doc.uri, doc.lineAt(satirNo).range, katli.join("\n"));
        eylemler.push(eylem);
      }

      // ── ZRF-A05 · yıldız hünerleri (Founder 2026-07-18: "sadece biçimlendirme
      //    değil başka şeyler de olsa") — dört tek-tık iş akışı hüneri ──────────

      // ① ORK-3.2 durum akışı: Adım açılış satırında durumu tek tıkla ilerlet
      //    (meşru geçişler: beklemede→geliştirmede · geliştirmede→tamamlandı).
      const durumEs = OPEN_STATUS.exec(satir);
      if (durumEs && STEP_OPENING.test(satir)) {
        const bekliyor = canonicalOf(durumEs[2], "value", "durum") === "beklemede";
        const bas = durumEs.index + durumEs[1].length;
        const baslik = baslikYaz(bekliyor ? DUZELTME_METINLERI.kosuyaBasla : DUZELTME_METINLERI.adimiTamamla);
        const eylem = new vscode.CodeAction(baslik, vscode.CodeActionKind.QuickFix);
        if (bekliyor) {
          eylem.edit = new vscode.WorkspaceEdit();
          eylem.edit.replace(doc.uri, new vscode.Range(satirNo, bas, satirNo, bas + durumEs[2].length), wordFor("geliştirmede", "value", dosya, "durum"));
          eylemler.push(eylem);
        } else {
          // Kodu okunamayan Adım kapıdan geçemez; eylem sunulmaz. / A Step without a readable id cannot pass the gate, so nothing is offered.
          const kod = stepWithStatusAt(doc.getText(), satirNo + 1);
          if (kod !== undefined) {
            eylem.command = { command: CLOSE_STEP_COMMAND, title: baslik, arguments: [doc.uri, kod] };
            eylemler.push(eylem);
          }
        }
      }

      // ② NTK-A09 özet katmanı: özetsiz Karar'a bağlamsız-okunur özet iskeleti
      if (DECISION_OPENING.test(satir)) {
        let ozetVar = false;
        for (let i = satirNo; i < Math.min(satirNo + 16, doc.lineCount); i++) {
          if (SUMMARY_FIELD.test(doc.lineAt(i).text)) { ozetVar = true; break; }
          if (i > satirNo && DECISION_OPENING.test(doc.lineAt(i).text)) break;
        }
        if (!ozetVar) {
          const girinti = " ".repeat(satir.indexOf("(") + 2);
          const eylem = new vscode.CodeAction(DUZELTME_METINLERI.kararOzetiEkle, vscode.CodeActionKind.RefactorRewrite);
          eylem.edit = new vscode.WorkspaceEdit();
          eylem.edit.insert(doc.uri, new vscode.Position(satirNo + 1, 0),
            girinti + (dosya === "en"
              ? `summary: "TODO: explain the decision in one paragraph to a reader without any context",\n`
              : `özet: "TODO: kararı, bağlamı hiç bilmeyen bir okuyucuya tek paragrafta anlat",\n`));
          eylemler.push(eylem);
        }
      }

      // ③ MIM-1.6 ② madde desteği: noktalı-virgüllü tek-satır görev/sınır'ı madde
      //    listesine çevir (mantık SAF yardımcıda — katla.ts, davranış-testli)
      const maddeli = noktaliVirgulMaddele(satir);
      if (maddeli) {
        const alanAdi = maddeli.trimStart().split(":")[0];   // dosyada yazan ad / the name as the file writes it
        const eylem = new vscode.CodeAction(alaniMaddeleBasligi(alanAdi), vscode.CodeActionKind.RefactorRewrite);
        eylem.edit = new vscode.WorkspaceEdit();
        eylem.edit.replace(doc.uri, doc.lineAt(satirNo).range, maddeli);
        eylemler.push(eylem);
      }
      for (const tani of sorunTanilari(doc.uri)) {
        // Kaynak varlık etiketi taşır ("Sarmal · <varlık>"); eskiden yalnız çıplak "Sarmal" kabul ediliyor ve
        // bir anadizin altındaki dosyada ampul hiç çıkmıyordu (PNL-A22 nöbetinde ölçüldü).
        if (!sarmalKaynakli(tani.source) || tani.range.start.line !== satirNo) continue;

        if (diagnosticId(tani) === "bilinmeyen-tip") {
          // Öneri iki dilde de okunur (TR "Bunu mu demek istedin", EN "Did you mean").
          const m = /(?:Bunu mu demek istedin:|Did you mean) "([^"]+)"/.exec(tani.message);
          const yazilan = doc.getText(tani.range).match(/^[\p{L}\p{N}_]+/u)?.[0] ?? "";
          const oneri = (dosya === "en" ? nearestEnglishType(yazilan) : undefined)
            ?? (m ? wordFor(canonicalOf(m[1], "type") ?? m[1], "type", dosya) : undefined);
          if (oneri) {
            const eylem = new vscode.CodeAction(onerilenYazimaDuzelt(oneri), vscode.CodeActionKind.QuickFix);
            eylem.edit = new vscode.WorkspaceEdit();
            // Tanının aralığı sözcüğe bitişik `(` işaretini de kapsar; yalnız sözcük değişir. / The range also covers the `(` next to the word; only the word is replaced.
            const { line, character } = tani.range.start;
            eylem.edit.replace(doc.uri, yazilan ? new vscode.Range(line, character, line, character + yazilan.length) : tani.range, oneri);
            eylem.diagnostics = [tani];
            eylem.isPreferred = true;
            eylemler.push(eylem);
          }
        }
      }
      return eylemler;
    },
  };
}
