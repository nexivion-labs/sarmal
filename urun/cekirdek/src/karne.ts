// ═══════════════════════════════════════════════════════════════════════════
// karne.ts — 🏅 KARNE RAPORU saf çekirdeği (EMJ-A05)
//
//   Founder-onaylı ⭐ beş-derece skalasının (EMJ-A04 · nitelik/
//   karne_skalasi_taslagi.sar) yüzey çekirdeği. Kanonu İCAT ETMEZ — kayit.json
//   `karneSkalasi` bölümünden (Siniflama.karneSkalasi) okur; CLI ve MCP aynı
//   çekirdeği çağırır (YUZ-1.2 tek ses).
//
//   DÜRÜSTLÜK SÖZLEŞMESİ (EMJ-A05 kabulü): sicil verisi henüz üretilmediğinden
//   hiçbir etmene derece BASILMAZ — her etmen "henüz sicil yok" ile listelenir.
//   Sicil MADENCİLİĞİ (geçmiş kapanışlardan veri çıkarma) ayrı raydır; bileşen
//   AĞIRLIKLARI ve dereceye çevrim formülü STR-3 gereği gizli politikadadır.
// ═══════════════════════════════════════════════════════════════════════════

import type { Program, Dugum } from "./sozdizim.ts";
import type { Siniflama } from "./siniflama.ts";
import type { Lang } from "./vocabulary.ts";
import { programsLanguage, voice } from "./voice.ts";

export interface EtmenKaydi {
  kod: string;
  ad?: string;
  ne?: string;
  dosya: string;
}

/** Düğüm ağacını derin gezip Etmen bildirimlerini toplar (parametre metinleriyle). */
export function etmenleriTopla(programlar: ReadonlyMap<string, Program>): EtmenKaydi[] {
  const kayitlar: EtmenKaydi[] = [];
  const paramMetni = (d: Dugum, ad: string): string | undefined => {
    const p = d.parametreler.find((x) => x.ad === ad) ?? d.ozellikler.find((x) => x.ad === ad);
    return p?.deger.metin;
  };
  const gez = (d: Dugum, dosya: string): void => {
    if (d.tur === "widget" && d.ad === "Etmen") {
      kayitlar.push({
        kod: paramMetni(d, "kod") ?? "(kodsuz)",
        ad: paramMetni(d, "ad"),
        ne: paramMetni(d, "ne"),
        dosya,
      });
    }
    for (const c of d.cocuklar) gez(c, dosya);
    for (const p of [...d.parametreler, ...d.ozellikler]) {
      if (p.deger.dugum) gez(p.deger.dugum, dosya);
    }
  };
  for (const [dosya, prg] of programlar) for (const b of prg.bildirimler) gez(b, dosya);
  return kayitlar.sort((a, b) => a.kod.localeCompare(b.kod, "tr"));
}

/** Etmen ipucu/panel satırı: sicil yokken dürüst tek cümle (eklenti hover buradan okur). */
export function karneSatiri(snf: Siniflama, dil: Lang = "tr"): string | undefined {
  const k = snf.karneSkalasi;
  if (!k) return undefined;
  const scale = `${k.birim} 1–${Object.keys(k.dereceler).length}, kayit.json karneSkalasi`;
  return dil === "en" ? `🏅 Scorecard: no registry yet — no grade is shown (canon of the scale: ${scale})`
    : `🏅 Karne: henüz sicil yok — derece basılmaz (skala kanonu: ${scale})`;
}

/** Sicil bileşenlerinin adı kayit.json içindedir ve dosyaya yazılmaz; İngilizce okuyan karşılığını görür. / Component names live in the canon only. */
const COMPONENT_NAMES: Readonly<Record<string, string>> = {
  kabulIsabeti: "acceptance accuracy", denetimTemizligi: "check cleanliness", sinamaYesilligi: "suite greenness", founderSinyalleri: "Founder signals",
};

/** Kadro karne raporu — insan/ajan yüzü (CLI `sarmal karne` ve MCP `karne` aynı sesi verir). */
export function karneRaporu(snf: Siniflama, programlar: ReadonlyMap<string, Program>, dil: Lang = "tr"): string {
  // MGZ-A11: `dil` yalnız düzyazıyı seçer; skala ve bileşen anlamı kanondan, İngilizce
  // hanesi dil sözlüğünden okunur; Etmen kodları ve `ne` metinleri dosyadaki gibidir.
  const y = voice(dil, programsLanguage(programlar.values()));
  const k = snf.karneSkalasi;
  if (!k) {
    return y("✖ Karne skalası kanonu bulunamadı — kayit.json 'karneSkalasi' bölümü bekleniyor; skala kanondan okunur, rapordan uydurulmaz.",
      "✖ The scorecard scale canon was not found — the 'karneSkalasi' section of kayit.json is expected; the scale is read from the canon, never invented by the report.");
  }
  const s: string[] = [];
  s.push(y("🏅 ETMEN KARNESİ — dilden bağımsız derece dili (Founder onayı 2026-07-18)",
    "🏅 ⟦Etmen⟧ SCORECARD — a language-independent grade notation (Founder approval 2026-07-18)"));
  s.push("");
  s.push(y(`Skala (${k.birim} — bu işaret dilin yüzeylerinde YALNIZ derece birimidir):`,
    `Scale (${k.birim} — on the language's surfaces this mark is ONLY the grade unit):`));
  for (const [derece, anlam] of Object.entries(k.dereceler)) {
    s.push(`  ${k.birim.repeat(Number(derece))} — ${y.prose("karneDerece", derece, anlam)}`);
  }
  s.push("");
  s.push(y("Derecenin türediği sicil bileşenleri (ağırlık ve formül örtü tarafının gizli politikasındadır):",
    "Registry components the grade derives from (weighting and formula are the overlay side's private policy):"));
  for (const [ad, anlam] of Object.entries(k.bilesenler)) s.push(`  • ${y.lang === "en" ? COMPONENT_NAMES[ad] ?? ad : ad}: ${y.prose("karneBilesen", ad, anlam)}`);
  s.push("");

  const etmenler = etmenleriTopla(programlar);
  if (!etmenler.length) {
    s.push(y("📪 Bu çalışma alanında ilan edilmiş Etmen yok — karne listesi boş.", "📪 No ⟦Etmen⟧ is declared in this workspace — the scorecard list is empty."));
    return s.join("\n");
  }
  s.push(y(`Kadro (${etmenler.length} etmen):`, `Roster (${etmenler.length} ⟦Etmen|s⟧):`));
  for (const e of etmenler) {
    s.push(`  🤖 ${e.kod}${e.ad ? ` (${e.ad})` : ""} — ` + y("henüz sicil yok, derece basılmaz", "no registry yet, no grade is printed"));
    if (e.ne) s.push(`     ${e.ne}`);
    s.push(`     📍 ${e.dosya}`);
  }
  s.push("");
  s.push(y("ℹ Sicil verisi (kabul isabeti · denetim temizliği · sınama yeşilliği · Founder sinyalleri) henüz toplanmıyor — toplama ayrı rayda açılır; bu yüzey uydurma puan basmaz.",
    "ℹ Registry data (acceptance accuracy · check cleanliness · suite greenness · Founder signals) is not collected yet — collection opens on a separate track; this surface never prints an invented score."));
  return s.join("\n");
}
