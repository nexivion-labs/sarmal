// ═══════════════════════════════════════════════════════════════════════════
// run-texts.ts — koşu komutlarının iki dili / the two languages of the run commands
//
//   Bir Adımı, bir zinciri ya da bir döngüyü koşturan komutların (sef-dongu,
//   sef-akis, sef-paralel, sef-dogrula, dongu-kos, lig, sef-arac-kanit) bastığı
//   cümleler. Türkçe hane bugünkü metindir. Dil süreçte bir kez seçilmiştir
//   (sarmal.ts) ve burada ortam değişkeninden okunur.
//   The sentences of the commands that run a step, a chain or a loop. The Turkish
//   text is today's text. The language was chosen once for the process (sarmal.ts)
//   and is read here from the environment.
//
//   Veri değerleri çevrilmez: karar, mühür ve sözleşme alanları kayıtlara ve
//   ajanlara gider; yalnız ekrandaki karşılıkları iki dillidir.
//   Data values are not translated: decision, seal and contract fields go into
//   records and to agents; only what the screen shows has two languages.
// ═══════════════════════════════════════════════════════════════════════════

import { etkinCiktiDili } from "./cevir.ts";
import { wordFor } from "./vocabulary.ts";
import type { Lang } from "./vocabulary.ts";

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

const DECISION_EN: Readonly<Record<string, string>> = { kabul: "accepted", red: "rejected", eskalasyon: "needs a human", kurtarma: "recovery" };
const ACCEPTANCE_EN: Readonly<Record<string, string>> = { "GEÇTİ": "PASSED" };

export function runTexts(lang: Lang = etkinCiktiDili()) {
  const y = (tr: string, en: string): string => (lang === "en" ? en : tr);
  const decision = (value: string): string => y(value, DECISION_EN[value] ?? value);
  return {
    decision,
    // ── ortak hatalar / shared errors
    stepMissingLong: (id: string, files: number) => y(`✖ '${id}' kodlu Adım bulunamadı (${files} .sar tarandı). Kodu doğrula (sarmal gezin ${id}) ya da doğru çalışma dizinini ver — açık Adımlar denetle çıktısının motor-susmaz listesindedir.`,
      `✖ There is no step with the id '${id}' (${files} .sar files read). Check the id with "sarmal find ${id}" or give the right folder; "sarmal check" lists the open steps.`),
    contractsMissing: (a: string, b: string) => y(`✖ ŞEF sözleşmeleri bulunamadı (${a} / ${b}) — mek_sef.sar dizinde mi?`, `✖ The contracts of the run were not found (${a} / ${b}) — is mek_sef.sar in this folder? Use --contracts <folder> when it is somewhere else.`),

    // ── sef-dogrula / verify-output
    contractMissing: (id: string, files: number) => y(`✖ '${id}' kodlu Sözleşme bulunamadı (${files} .sar tarandı).`, `✖ There is no contract with the id '${id}' (${files} .sar files read).`),
    notJson: (path: string, reason: string) => y(`✖ '${path}' okunamadı/JSON değil: ${reason}`, `✖ '${path}' could not be read or is not JSON: ${reason}`),
    noFields: (id: string, field: string) => y(`✖ '${id}' sözleşmesinde 'alanlar' şeması yok — doğrulanacak alan bulunamadı (istek/yanıt biçimli uç-sözleşmesi olabilir). Doğrulama YAPILMADI.`,
      `✖ The contract '${id}' has no '${field}' map, so there is nothing to check (it may describe a request and a response). NOTHING was verified.`),
    outputValid: (id: string) => y(`✅ GEÇTİ — çıktı ${id} sözleşmesine uygun.`, `✅ PASSED — the output follows the contract ${id}.`),
    outputInvalid: (id: string, n: number) => y(`✖ KALDI — ${n} ihlal (${id}):`, `✖ FAILED — ${count(n, "violation")} (${id}):`),
    violationKind: (kind: string) => y(kind, ({ "eksik-alan": "missing-field", "tip-hatası": "wrong-type", "geçersiz-enum": "invalid-value", "aralık-hatası": "out-of-range" } as Record<string, string>)[kind] ?? kind),
    violation: {
      missing: (field: string) => y(`zorunlu alan eksik: ${field}`, `required field missing: ${field}`),
      type: (field: string, wanted: string, got: string) => y(`${field}: ${wanted} bekleniyordu (${got} geldi)`, `${field}: expected ${wordFor(wanted, "contract", "en")}, got ${got}`),
      value: (field: string, value: string, allowed: readonly string[]) => y(`${field}: "${value}" geçersiz — ${allowed.join("|")}`, `${field}: "${value}" is not valid — ${allowed.join("|")}`),
      range: (field: string, value: number, from: number, to: number) => y(`${field}: ${value} aralık dışı [${from}..${to}]`, `${field}: ${value} is outside [${from}..${to}]`),
    },

    // ── döngünün bulguları / findings of the run
    finding: {
      reference: (kind: string, id: string) => y(`AŞ-0 bağlam eksik: ${kind} '${id}' çözülmedi (eksik→DUR)`, `Stage 0, context incomplete: the ${kind === "bağımlılık" ? "dependency" : "reference"} '${id}' was not found (stopped)`),
      skill: (id: string) => y(`AŞ-0 bağlam eksik: beceri '${id}' yüklenemedi (eksik→DUR)`, `Stage 0, context incomplete: the skill '${id}' could not be loaded (stopped)`),
      fixedPoints: (n: number) => y(`AŞ-0 bağlam eksik: ≥2 değişmez kaynağı gerekli (dokunulmaz + sınır) — ${n} tanımlı (eksik→DUR)`, `Stage 0, context incomplete: the step must say what is protected and where its boundary is — ${n} of 2 given (stopped)`),
      hook: (id: string, message: string | undefined) => y(`önce-hook engeli (${id}): ${message ?? "kanca 'hata' döndü"}`, `Stopped by the hook ${id}: ${message ?? "the hook reported an error"}`),
      design: (n: number) => y(`AŞ-2 tasarım eksik: ≥2 değişmez gerekli (${n} verildi) — bağlam kilidi kanıtsız kapanamaz`, `Stage 2, design incomplete: at least 2 things that must not change are needed (${n} given)`),
      designContract: (field: string, message: string) => y(`AŞ-2 SZL-TASARIM ihlali (${field}): ${message}`, `Stage 2, violation of SZL-TASARIM (${field}): ${message}`),
      debate: (message: string) => y(`SZL-MÜZAKERE ihlali: ${message}`, `Violation of SZL-MÜZAKERE: ${message}`),
      producer: (message: string) => y(`sözleşme ihlali (üretici): ${message}`, `contract violation (producer): ${message}`),
      noProof: y("sahte-yeşil: denetçi davranışsal kanıt sunmadı ya da kanıt üretilen bir dosyayı göstermiyor (file:line ∈ üretilenDosyalar şart) — VARLIK≠DOĞRULUK",
        "no proof: the auditor showed no evidence of behaviour, or the evidence does not point at a produced file (file:line) — that something exists does not prove that it works"),
      auditorProduced: y("RBAC: denetçi çıktısı 'üretilenDosyalar' taşıyamaz — denetçi üretmez", "RBAC: an auditor must not hand in produced files"),
      serious: (category: string | undefined, message: string) => y(`🛡️ CİDDİ (${category}): ${message}`, `🛡️ SERIOUS (${category}): ${message}`),
      lastCheck: (message: string) => y(`✅ AŞ-10 son kontrol: ${message}`, `✅ Stage 10, last check: ${message}`),
      security: (category: string | undefined, message: string) => y(`🛡️ güvenlik (${category ?? "diğer"}): ${message}`, `🛡️ security (${category ?? "other"}): ${message}`),
    },

    // ── döngü raporu / report of a run
    skillMissing: (id: string) => y(`⚠️ kayıp beceri: '${id}' beyan edilmiş ama hiçbir .sar'da çözülemedi — koni eksik gidiyor (HALKA-ORK-A04).`, `⚠️ The skill '${id}' is declared but no .sar file defines it — the briefing goes out without it.`),
    manyAgents: (ids: readonly string[]) => y(`👥 çok-Etmen üretim (A32): ${ids.join(" → ")} — paylar sıralı, denetçi birleşik çıktıyı görür.`, `👥 Several agents share this step: ${ids.join(" → ")} — one after another; the auditor sees the joined output.`),
    runHeading: (id: string) => y(`── ŞEF DÖNGÜSÜ → ${id} ──`, `── RUN → ${id} ──`),
    iteration: (no: number, state: string, findings: number) => y(`  iter ${no}: üretici✎ → denetçi🕵️ · ${state}${findings ? ` · ${findings} bulgu` : ""}`, `  round ${no}: producer ✎ → auditor 🕵️ · ${state}${findings ? ` · ${count(findings, "finding")}` : ""}`),
    hooks: (n: number) => y(`🪝 Kanca ateşlemeleri (${n}):`, `🪝 Hooks (${n}):`),
    hookStage: (stage: string) => wordFor(stage, "value", lang, "evre"),
    security: (n: number, serious: number) => y(`🛡️ Güvenlik halkası: ${n} bulgu (${serious} CİDDİ)${serious ? " → BLOCKED" : " — temiz"}`, `🛡️ Security: ${count(n, "finding")} (${serious} serious)${serious ? " → BLOCKED" : " — clean"}`),
    category: (value: string | undefined) => value === undefined || value === "diğer" ? y("diğer", "other") : value,
    noEvidence: (bare: number, all: number) => y(`⚠️ kanıt disiplini: ${bare}/${all} denetçi bulgusu kanıtsız (file:line yok) — bulgular sayıldı, oran terfi verisi olarak ölçülüyor`, `⚠️ ${bare} of ${count(all, "finding")} of the auditor name no place (file:line). They were counted all the same.`),
    verdict: (mark: string, value: string, acceptance: string | undefined, seal: string, rounds: number) => y(`\n${mark} KARAR: ${value} · kabulDurumu: ${acceptance ?? "—"} · mühür: ${seal} · ${rounds} iterasyon`,
      `\n${mark} DECISION: ${decision(value)} · acceptance: ${acceptance === undefined ? "—" : ACCEPTANCE_EN[acceptance] ?? acceptance} · seal: ${seal} · ${count(rounds, "round")}`),
    postponed: (list: readonly string[]) => y(`⏭️  ertelenen (sahiplenmek için Hatırlatıcıya geçer): ${list.join(" · ")}`, `⏭️  postponed (write a reminder for each): ${list.join(" · ")}`),
    demoHook: (stage: string, what: string) => y(`${stage}-hook çalıştı (demo · ${what})`, `the hook ran (demo · ${what})`),
    demoNoProof: y("davranışsal test/kanıt yok (taslak.ts:1)", "no test and no evidence of behaviour (taslak.ts:1)"),

    // ── sef-akis · sef-paralel / run-chain · run-parallel
    chainEmpty: y("✖ sef-akis: en az bir Adım KOD'u gerekir.", "✖ run-chain needs the id of at least one step."),
    chainResumed: (n: number, path: string) => y(`↻ Kontrol noktası bulundu — ilk ${n} Adım atlanıyor (${path}).`, `↻ Resumed from a checkpoint — ${count(n, "step")} already done (${path}).`),
    chainHeading: (n: number) => y(`═══ ŞEF AKIŞI (${n} Adım) ═══`, `═══ CHAIN (${count(n, "step")}) ═══`),
    chainStepMissing: (id: string, at: number, all: number) => y(`✖ '${id}' kodlu Adım bulunamadı — akış durdu (Adım ${at}/${all}).`, `✖ There is no step with the id '${id}' — the chain stopped (step ${at} of ${all}).`),
    chainStopped: (id: string, at: number, all: number, value: string) => y(`\n⛔ Akış '${id}' (${at}/${all}) '${value}' ile durdu — kontrol noktası korunuyor, düzeltip yeniden koşun.`, `\n⛔ The chain stopped at '${id}' (${at} of ${all}): ${decision(value)}. The checkpoint is kept; fix it and run the command again.`),
    chainDone: (all: number, stops: string) => y(`\n✅ AKIŞ TAMAM — ${all}/${all} Adım kabul. Duraklar: ${stops}`, `\n✅ CHAIN COMPLETE — ${all} of ${count(all, "step")} accepted: ${stops}`),
    parallelHeading: (n: number, levels: number, limit: number) => y(`═══ ŞEF PARALEL (${n} Adım · ${levels} seviye · limit ${limit}) ═══`, `═══ PARALLEL (${count(n, "step")} · ${count(levels, "level")} · at most ${limit} at a time) ═══`),
    level: (i: number, list: string) => y(`  seviye ${i}: ${list}`, `  level ${i}: ${list}`),
    parallelStepMissing: (id: string) => y(`'${id}' kodlu Adım bulunamadı — verilen kod, taranan plan dosyalarındaki hiçbir Adım'la eşleşmiyor. Kodu doğrula (sarmal gezin ${id}) ya da doğru çalışma dizinini ver.`,
      `there is no step with the id '${id}' in the plan files of this folder. Check the id with "sarmal find ${id}" or give the right folder.`),
    parallelSummary: y("\n═══ PARALEL ÖZET ═══", "\n═══ SUMMARY ═══"),
    parallelRow: (mark: string, level: number, id: string, ms: number, error: string | undefined, seal: string | undefined) => y(`  ${mark} [sev ${level}] ${id} · ${ms}ms${error ? ` · HATA: ${error}` : seal ? ` · ${seal}` : ""}`,
      `  ${mark} [level ${level}] ${id} · ${ms} ms${error ? ` · ERROR: ${error}` : seal ? ` · ${seal}` : ""}`),
    parallelRejected: (bad: number, all: number) => y(`⛔ ${bad}/${all} Adım kabul edilmedi.`, `⛔ ${bad} of ${count(all, "step")} not accepted.`),
    parallelAccepted: (all: number) => y(`✅ ${all}/${all} Adım kabul.`, `✅ All ${count(all, "step")} accepted.`),

    // ── dongu-kos / run-loop
    loop: {
      skipped: (id: string, type: string | undefined) => y(`↷ ${id} atlandı (${type ? type + " — şimdilik yalnız Adım koşar" : "tanımsız"}).`, `↷ ${id} skipped (${type ? `${wordFor(type, "type", "en")} — only steps can run for now` : "not defined"}).`),
      missing: (id: string) => y(`'${id}' kodlu Döngü bulunamadı.`, `There is no loop with the id '${id}'.`),
      met: y("durunca sağlandı.", "The stop condition is met."),
      metAtOnce: y("durunca baştan sağlı — sıfır tur.", "The stop condition was met from the start, so no round was needed."),
      limit: (n: number) => y(`turLimiti (${n}) doldu.`, `The limit of ${count(n, "round")} is reached.`),
      limitWatch: (n: number) => y(`turLimiti (${n}) doldu — izle kipi kapandı.`, `The limit of ${count(n, "round")} is reached, so watching ended.`),
      stuck: y("ardışık iki tur ÖZDEŞ bitti — ilerleme yok, insan bakmalı.", "Two rounds in a row ended the same way: no progress, a human should look."),
      stuckWatch: y("ardışık iki tur özdeş — ilerleme yok.", "Two rounds in a row ended the same way: no progress."),
      noExit: y("çıkış beyanı yok — fail-safe tek tur.", "The loop declares no end, so it ran once."),
      watching: (id: string, trigger: string) => y(`👁️ izle: ${id} (${trigger}) — Ctrl+C ile çık; durunca/turLimiti kendiliğinden kapatır.`, `👁️ watching ${id} (${wordFor(trigger, "value", "en", "tetik")}) — Ctrl+C ends it; it also ends by itself at the stop condition or the round limit.`),
    },

    // ── iz / trace
    traceFailed: (reason: string) => y(`📜 iz: trace yazılamadı (koşu sürüyor): ${reason}`, `📜 The trace could not be written, the run goes on: ${reason}`),
    clientTraceFailed: (reason: string) => y(`📜 iz: yürütücü izi yazılamadı (çağrı sürüyor): ${reason}`, `📜 The trace of the client could not be written, the call goes on: ${reason}`),

    // ── lig / league
    league: {
      planMissing: (path: string) => y(`✖ plan bulunamadı: ${path}`, `✖ The plan was not found: ${path}`),
      starting: (models: readonly string[]) => y(`🎻 Lig toplanıyor — ${models.length} çalgıcı: ${models.join(" · ")}`, `🎻 Asking ${count(models.length, "model")}: ${models.join(" · ")}`),
      saved: (path: string) => y(`📁 Ham görüşler + sentez → ${path}`, `📁 Opinions and summary → ${path}`),
      title: y("# 🎻 Çalgıcı Ligi — Plan Görüş Sentezi", "# 🎻 League — opinions about the plan"),
      scores: y("## Puanlar", "## Scores"),
      failed: (model: string, reason: string) => y(`- **${model}**: ⛔ görüş alınamadı — ${reason}`, `- **${model}**: ⛔ no opinion — ${reason}`),
      agreement: (heading: string, n: number, all: number) => y(`## ${heading} — uzlaşı: ${n}/${all} model`, `## ${heading} — named by ${n} of ${count(all, "model")}`),
      nothing: y("- (hiçbir model bu kategoride bulgu vermedi)", "- (no model named anything here)"),
      headings: {
        eksikKabulKriterleri: y("🎯 Eksik/zayıf kabul kriterleri", "🎯 Missing or weak acceptance criteria"),
        kapsamBosluklari: y("🕳️ Kapsam boşlukları", "🕳️ Gaps in the scope"),
        riskler: y("⚠️ Riskler", "⚠️ Risks"),
        oneriler: y("💡 Öneriler", "💡 Suggestions"),
      },
    },

    // ── sef-arac-kanit / tool-proof
    proof: {
      heading: (model: string) => y(`🧪 canlı tool-round kanıtı — gerçek NVIDIA (model=${model})`, `🧪 Live proof of a tool call — real NVIDIA service (model=${model})`),
      setup: (root: string, file: string) => y(`   araç: dosya-oku · kök: ${root} · hedef: ${file}`, `   tool: dosya-oku (reads a file) · root: ${root} · file: ${file}`),
      failed: (reason: string) => y(`✖ kanıt koşusu başarısız: ${reason}`, `✖ The proof could not run: ${reason}`),
      allowed: y("① İZİNLİ senaryo", "① With permission"),
      refused: y("② İZİNSİZ senaryo (boş matris → fail-closed)", "② Without permission (nothing assigned, so everything is refused)"),
      rounds: (heading: string, n: number) => y(`\n▸ ${heading} — araç-turu: ${n}`, `\n▸ ${heading} — ${count(n, "tool call")}`),
      state: (value: string) => value === "izinli" ? y("✅ izinli", "✅ allowed") : value === "red" ? y("⛔ RED", "⛔ REFUSED") : y("⚠️ hata", "⚠️ error"),
      continued: (text: string) => y(`   ↳ model devam etti: "${text}"`, `   ↳ the model went on: "${text}"`),
      waiting: (seconds: number, at: number, all: number) => y(`   ⏳ hız-limiti — ${seconds}sn backoff, tekrar (${at}/${all})…`, `   ⏳ rate limit — waiting ${seconds} s, then try ${at} of ${all}…`),
      verdict: y("\n── Hüküm ──", "\n── Result ──"),
      chain: (ok: boolean) => y(`  ① izinli zincir (talep→gateway→sonuç→devam): ${ok ? "✅ KANITLANDI" : "⚠️ model aracı çağırmadı — tekrar dene"}`, `  ① call → gateway → result → answer: ${ok ? "✅ PROVED" : "⚠️ the model did not call the tool — try again"}`),
      refusal: (ok: boolean) => y(`  ② izinsiz RED (fail-closed, koşu sürdü): ${ok ? "✅ KANITLANDI" : "⚠️ model aracı çağırmadı — tekrar dene"}`, `  ② refused without permission, and the run went on: ${ok ? "✅ PROVED" : "⚠️ the model did not call the tool — try again"}`),
    },
  };
}
