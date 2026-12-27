// ═══════════════════════════════════════════════════════════════════════════
// sablon.ts — 📐 ŞABLON KÜTÜPHANESİ (tek kaynak · SABLON-KUTUPHANE-TOPARLAMA)
//
//   Kanonik `.sar` şablonları `ogreti/sablon/` altında GERÇEK dosyalar olarak
//   yaşar (insan gözle açar, düzenler, dogfood). `başla` üreteci — hem MCP hem
//   CLI — buradan okur; şablon metni İKİ yerde tutulmaz (YUZ-1.2 tek-kaynak).
//   Metadata (başlık + bekçi notu) burada; ŞABLON METNİ dosyada. Dağınıklık
//   biter: dil öğrenen tek yere bakar (Founder 2026-07-10 "hepsi dağınık").
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CiktiDili } from "./cevir.ts";
import { translateText } from "./translate-text.ts";
import { toLower } from "./vocabulary.ts";

const SABLON_KOK = fileURLToPath(new URL("../../../ogreti/sablon/", import.meta.url));

/** Bir şablonun kimliği: dosya + başlık + doğrulayıcının o tipte yakaladığı bekçi. */
interface SablonKimlik {
  dosya: string;      // sablon/ altındaki dosya adı
  baslik: string;     // tek satır tanıtım
  bekci: string;      // yazınca `denetle`nin uyaracağı kapılar
}

/**
 * Şablonun İngilizce hâli (IKD-DIL-A06): tür adı, elle yazılmış dosyası, başlığı ve bekçi notu.
 * Dosyalar bilerek `.sar.txt` adını taşır: bu depo Türkçedir ve `.sar` adlı bir dosyayı git süzgeci ile dil geçişi
 * çevirirdi; panel de şablondaki örnek ajanı gerçek sanırdı.
 * The English side of a template: the name of its kind, its hand-written file, its title and the note about the audit.
 * The files are named `.sar.txt` on purpose: this repository is Turkish, so the git filter and the language switch would
 * convert a `.sar` file, and the panel would take the sample agent for a real one.
 */
interface EnglishTemplate extends SablonKimlik { kind: string }

const ENGLISH_TEMPLATES: Readonly<Record<string, EnglishTemplate>> = {
  "proje": { kind: "project", dosya: "en/project.sar.txt",
    baslik: "🌱 NEW PROJECT — <name>_main.sar (the ROOT file). ONE application. The technology comes first, then the plan.",
    bekci: "every project needs a root file · step-without-context (a step that is in-progress needs its full context). ⚖️ If several apps or a shared sign-in will come later, choose `workspace` (the garden)." },
  "çalışmaalanı": { kind: "workspace", dosya: "en/workspace.sar.txt",
    baslik: "🏡 NEW WORKSPACE (the garden) — several applications on one shared sign-in. Every App has its own technology and uses the shared base through call.",
    bekci: "every workspace needs a root file · root-without-shelves · plan-in-root-file. The long-term shape (the garden) decides the container; the single app of today goes INSIDE it as an App." },
  "blok": { kind: "block", dosya: "en/block.sar.txt",
    baslik: "🪵 NEW BLOCK — the body of a plan: Phase (time) → Block (work) → Layer (technology, tied to a Team) → Step. A block lives only in the body of a phase, and every phase has its own numbered file under work/plan/phase/.",
    bekci: "step-without-context — a step with status: in-progress needs its full context (task · acceptance · dependsOn)." },
  "adım": { kind: "step", dosya: "en/step.sar.txt",
    baslik: "🎯 NEW STEP — with its full context (a bare step makes whoever does it guess).",
    bekci: "step-without-context — once the status is in-progress, the context is REQUIRED (task · acceptance · produces · dependsOn · references)." },
  "sözleşme": { kind: "contract", dosya: "en/contract.sar.txt",
    baslik: "📜 NEW CONTRACT — the MEETING POINT (contract first). The Screen and the Endpoint follow from it.",
    bekci: "every Endpoint must name a Contract. Write the contract FIRST." },
  "arkayüz": { kind: "backend", dosya: "en/backend.sar.txt",
    baslik: "🔌 NEW BACKEND PART — the Endpoint IMPLEMENTS the contract and says where its code lives.",
    bekci: "every Endpoint must name a Contract · `file` says where the code will be written." },
  "ekran": { kind: "screen", dosya: "en/screen.sar.txt",
    baslik: "🖼️ NEW SCREEN — the CONTRACT comes first; the Screen and the Endpoint follow from it.",
    bekci: "orphan-button · screen-without-meeting-point · every Endpoint must name a Contract. Write the contract FIRST." },
  "beceri": { kind: "skill", dosya: "en/skill.sar.txt",
    baslik: "🎓 NEW SKILL — a lesson that became something the system can do again (a Capability and a Skill for one stack).",
    bekci: "missing-field — a Skill has 9 required fields: id · provides · stack · what · when · rules · example · antiPattern · applies. At most 300 lines; a step declares it with `uses`." },
  "etmen": { kind: "agent", dosya: "en/agent.sar.txt",
    baslik: "🤖 NEW AGENT — 7 required fields (identity, capability, separate memory, constitution).",
    bekci: "missing-field — an Agent has 7 required fields: id · kind · expertise · access · memory · what · applies. kind ∈ {apex, manager, specialist}." },
  "mekanizma": { kind: "mechanism", dosya: "en/mechanism.sar.txt",
    baslik: "🔩 NEW MECHANISM — shared infrastructure is declared ONCE; a step REFERS to it and does NOT CONTAIN it.",
    bekci: "`phase` is a free label here · the order between modules follows from `dependsOn` · a step that CONTAINS a mechanism breaks the single declaration." },
  "döngü": { kind: "loop", dosya: "en/loop.sar.txt",
    baslik: "🔁 NEW LOOP — the home of work that repeats: its trigger starts it, stopWhen or maxRounds STOPS it.",
    bekci: "missing-field — stopWhen, maxRounds or both are REQUIRED (a loop without an exit cannot be written); the runner ends a loop that makes no progress, and every round is recorded." },
};

// Doğuş sırasına göre (MIM-4 omurgası): kök → sözleşme → yüzey/arkayüz → etmen/mekanizma.
const SABLONLAR: Record<string, SablonKimlik> = {
  "proje": { dosya: "proje.sar",
    baslik: "🌱 PROJE DOĞUŞU — <varlık>_anadizin.sar (KÖK). TEK uygulama. Önce teknoloji, sonra eksenli plan.",
    bekci: "ana-yok (giriş dosyası şart) · konisiz-adım (geliştirmede Adım koni taşımalı). ⚖️ İleride çok-app/ortak-auth olacaksa → çalışmaalanı seç (bahçe)." },
  "çalışmaalanı": { dosya: "calisma_alani.sar",
    baslik: "🏡 ÇALIŞMAALANI (BAHÇE) DOĞUŞU — çok uygulamalı, tek kimlik tabanlı kurulum. Her Uygulama kendi Teknoloji'sini taşır; ortak tabana ve kimliğe çağır ile bağlanır.",
    bekci: "ana-yok · rafsız-anadizin · anadizin-plan-karışması. Uzun-vadeli şekil (bahçe) kapsayıcıyı belirler — bugünkü tek app onun İÇİNE Uygulama olarak girer." },
  "blok": { dosya: "blok.sar",
    baslik: "🪵 BLOK DOĞUŞU — plan gövdesi: Faz(zaman) → Blok(iş) → Katman(teknoloji, Takım bağlı; teknoloji kaçışı yalnız doğuş anında) → Adım; Blok yalnız Faz gövdesinde yaşar, Faz zorunludur ve her Faz is/plan/faz/ altında sıra önekli kendi dosyasındadır (MIM-1.2); mevsim alanı ve çağır listesi Blok bağı kurmaz.",
    bekci: "konisiz-adım — durum:geliştirmede Adım koni taşımalı (görev·kabul·bağımlı)." },
  "adım": { dosya: "adim.sar",
    baslik: "🎯 ADIM DOĞUŞU — KONİ-dolu (yalın Adım = kör drift; çalgıcı tahmin eder).",
    bekci: "konisiz-adım — durum:geliştirmede'ye alınca koni ŞART (görev/kabul/üretir/bağımlı/referans)." },
  "sözleşme": { dosya: "sozlesme.sar",
    baslik: "📜 SÖZLEŞME DOĞUŞU — KAVUŞUM NOKTASI (contract-first). Ekran+Uç ondan türer.",
    bekci: "sözleşmesiz-uç — her Uç bir sözleşmeye bağlanmalı. Sözleşme İLK yaz." },
  "arkayüz": { dosya: "arkayuz.sar",
    baslik: "🔌 ARKAYÜZ DOĞUŞU — backend ayağı: Uç sözleşmeyi UYGULAR + üretim-yeri beyan.",
    bekci: "sözleşmesiz-uç (Uç→sözleşme) · üretim-yeri (dosya: kodun düşeceği yer — artefakt yerini kendisi beyan eder)." },
  "ekran": { dosya: "ekran.sar",
    baslik: "🖼️ EKRAN DOĞUŞU — SÖZLEŞME ÖNCE gelir; Ekran ile Uç o sözleşmeden türer.",
    bekci: "öksüz-düğme · kavuşumsuz-ekran · sözleşmesiz-uç. Sözleşme İLK yaz (contract-first)." },
  "beceri": { dosya: "beceri.sar",
    baslik: "🎓 BECERİ DOĞUŞU — dersten terfi eden yapabilirlik (Yetenek + yığın-Becerisi çifti).",
    bekci: "eksik-alan — Beceri 9 zorunlu: kod·sağlar·yığın·ne·neZaman·kurallar·örnek·antiDesen·uygular. ≤300 satır; Adım 'kullanır:' ile bağlar." },
  "etmen": { dosya: "etmen.sar",
    baslik: "🤖 ETMEN DOĞUŞU — 7 zorunlu alan (kimlik+yetenek+izole hafıza+anayasa).",
    bekci: "eksik-alan — Etmen 7 zorunlu: kod·tür·uzmanlık·yetki·bellek·ne·uygular. tür∈{apex,yönetici,uzman}." },
  "mekanizma": { dosya: "mekanizma.sar",
    baslik: "🔩 MEKANİZMA DOĞUŞU — kesişen altyapı BİR KEZ ilan edilir; Adım REFERANS alır, İÇERMEZ.",
    bekci: "faz serbest etiket · modüller arası sıra bağımlı-DAG · Adım mekanizmayı İÇERİRSE tek-ilan kuralı çiğnenir." },
  "döngü": { dosya: "dongu.sar",
    baslik: "🔁 DÖNGÜ DOĞUŞU — tekrarlayan işin evidir: tetik ile döner, durunca ya da turLimiti ile DURUR.",
    bekci: "eksik-alan — durunca ve/veya turLimiti ŞART (çıkışsız döngü yazılamaz); koşucu ilerlemesiz-döngüyü erken durdurur; her tur trace'e yazılır." },
};

/** Şablon türleri (doğuş sırasında), istenen dilde. / The kinds of templates in birth order, in the given language. */
export function sablonTurleri(dil: CiktiDili = "tr"): string[] {
  return dil === "en" ? Object.values(ENGLISH_TEMPLATES).map((t) => t.kind) : Object.keys(SABLONLAR);
}

/**
 * 🏛️ MİMARİ DİYALOG (E1-A06 · Founder 2026-07-13 · EVRE-0 öğretimi): `başla`, plan-yazan
 * ajana yazmadan ÖNCE doğru sırayı ÖĞRETİR — kurulu ŞEF'in kod-ajanına yaptığı
 * beceri-enjeksiyonun EVRE-1 (plan) karşılığı. Üç mimari soru + ALTIN KURAL (anadizin=mimari).
 * Tek kaynak: hem MCP başla hem CLI başla buradan okur (YUZ-1.2). IDA dogfood dersinin özü.
 */
export function mimariDiyalog(dil: CiktiDili = "tr"): string {
  if (dil === "en") return MIMARI_DIYALOG_EN.join("\n");
  return [
    "🏛️ MİMARİ DİYALOG (EVRE-0 · yazmadan ÖNCE, bir kez — KAPSAYICI doğar):",
    "   Mimar SENSİN; makine ne yazarsan ONU takip eder. ÖNCE KAPSAYICIYI seç, SONRA içini doldur.",
    "",
    "   ⓪ 🧭 KAPSAYICI TİPİ — bu TEK uygulama mı, çok uygulamalı BAHÇE mi? (varlık ekseni ·",
    "      kanon: siniflama { tip: \"ÇalışmaAlanı\" | \"Uygulama\" | \"Proje\" }):",
    "        • 🌱 Proje       = tek app, tek ağaç (küçük iş) — auth kendi içinde.",
    "        • 🌳 Uygulama    = bir app; bir ÇalışmaAlanı İÇİNDE yaşar (bahçedeki ağaç).",
    "        • 🏡 ÇalışmaAlanı = BAHÇE: tek taban · TEK-AUTH · ortak yasa; İÇİNDE çok Uygulama paralel",
    "          (her app kendi Teknoloji'sini taşır — FARKLI stack serbest; hepsi ortak taban/kimlik'e çağır).",
    "      ⚖️ KARAR KURALI: \"ileride BAŞKA app/teknoloji gelecek mi? ortak auth?\" → EVET ise ÇalışmaAlanı",
    "      seç, bugünkü app'i onun İÇİNE Uygulama koy. ⚠️ UZUN-VADELİ ŞEKİL kapsayıcıyı belirler —",
    "      bugünkü tek teslimat DEĞİL (IDA dersi 2026-07-14: tek-app hedefi tüm mimariyi ÇÖKERTMESİN).",
    "      Şablon: başla { tür: \"proje\" | \"çalışmaalanı\" }. Emin değilsen siniflama'ya SOR (uydurma).",
    "",
    "   Kapsayıcıyı seçtikten SONRA:",
    "   ① 🌀 FAZLAR neler? — büyüme dönemleri; zaman eksenini kurar.",
    "   ② 🔑 TEK-AUTH tabanı nerede? — çok-uygulamada kimlik TEK noktada (taban/kimlik · SZL-AUTH);",
    "      tüm uygulamalar `çağır` ile bağlanır (Bahçe deseni motorda birinci-sınıf: ÇalışmaAlanı).",
    "   ③ 🌿 TEKNOLOJİ → KLASÖR mimarisi? — teknoloji hangi klasörleri doğurur (Kitaplık/Raf + yol:)?",
    "   ④ 🎨 TASARIM SİSTEMİ — projede bir ÖNYÜZ varsa bu soru atlanamaz. Tasarım sistemi BİR KEZ",
    "      ilan edilir ve her ekran ona bağlanır; ekranlar yazıldıktan sonra kurulan bir sistem,",
    "      yazılmış her ekranı ikinci kez elden geçirmeyi gerektirir. İlanı `Tema` düğümüdür ve rol",
    "      ADLARINI taşır (renkler · tipografi · boşluk · yuvarlaklık); renk ve ölçü DEĞERLERİ .sar'a",
    "      yazılmaz, `dosya:` beyanındaki teknoloji dosyasında yaşar. Sistemin kendisi bir iştir:",
    "      önyüz Blokunun ilk Adımı Temayı üretsin (üretir: [ TEM-… ]) ve ekran Adımları ona bağımlı",
    "      olsun — o Adım planda yoksa sistem unutulur ve her ekran kendi rengini uydurur.",
    "      Tasarım ELEMENTLERİ de plana iner: yeniden kullanılan parçalar `Bileşen`, hareket",
    "      `Canlandırma`, simge kümesi `İkon` düğümleriyle ilan edilir ve ekranlar onlara başvurur.",
    "      Kavramın adını uydurma; `kavram` aracına sor ve koniye kanonik yoluyla yaz.",
    "",
    "⚠️ ALTIN KURAL: Anadizin MİMARİ çizer (Kitaplık/Raf/yol = klasör ağacı). Plan",
    "   (Faz→Blok→Katman→Adım) anadizine GÖMÜLMEZ — is/plan/ altında AYRI .sar'da yaşar",
    "   (bekçi: anadizin-plan-karışması). Blok = DİKEY DİLİM: ön+arka+güvenlik BİRLİKTE,",
    "   silo değil; Blok bunları KAVUŞTURUR (bekçi: silo-blok · kavuşumsuz-paralellik).",
  ].join("\n");
}

/** Mimari diyaloğun İngilizcesi: aynı sorular aynı sırada, yalnız İngilizce adlarla. / The architecture dialogue in English: the same questions in the same order. */
const MIMARI_DIYALOG_EN: readonly string[] = [
  "🏛️ ARCHITECTURE DIALOGUE (once, BEFORE you write anything; the CONTAINER comes first):",
  "   YOU are the architect, and the engine follows whatever you write. Choose the CONTAINER FIRST, THEN fill it.",
  "",
  "   ⓪ 🧭 WHICH CONTAINER? One application, or a GARDEN with several?",
  "      (the definitions: siniflama { tip: \"Workspace\" | \"App\" | \"Project\" }):",
  "        • 🌱 Project   = one app, one tree (small work); it has its own sign-in.",
  "        • 🌳 App       = one app that lives INSIDE a Workspace (a tree in the garden).",
  "        • 🏡 Workspace = the GARDEN: one base · ONE SIGN-IN · shared rules; many apps grow side by side in it",
  "          (every app has its own technology, a DIFFERENT stack is fine; all of them use the shared base through call).",
  "      ⚖️ HOW TO DECIDE: will ANOTHER app or technology join later? Is a shared sign-in needed? If YES, choose the",
  "      Workspace and put the app of today INSIDE it as an App. ⚠️ The LONG-TERM SHAPE decides, NOT the one delivery",
  "      of today: a goal of a single app must not bring down the whole architecture later.",
  "      Template: basla { tur: \"project\" | \"workspace\" }. If you are not sure, ASK siniflama; do not guess.",
  "",
  "   When the container is chosen:",
  "   ① 🌀 WHICH PHASES are there? They are the periods of growth, and they build the time axis.",
  "   ② 🔑 WHERE does the ONE SIGN-IN live? With several apps, identity lives at ONE place (base/identity · CTR-AUTH),",
  "      and every app connects to it with `call`.",
  "   ③ 🌿 TECHNOLOGY → FOLDERS: which folders does the technology bring (Library and Shelf, each with a path)?",
  "   ④ 🎨 DESIGN SYSTEM: with a FRONTEND this question cannot be skipped. The design system is declared ONCE and every",
  "      screen uses it; if it comes after the screens, every finished screen has to be touched again. It is declared as",
  "      a `Theme`, which carries the NAMES of the roles (colors · typography · spacing · radius). The VALUES of colors",
  "      and sizes are not written into the .sar file; they live in the file of the technology that `file` points to.",
  "      The system is a piece of work of its own: let the first Step of the frontend Block produce the Theme",
  "      (produces: [ THM-… ]) and let the steps of the screens depend on it. Without that step in the plan the system is",
  "      forgotten, and every screen invents its own colors.",
  "      The parts of the design go into the plan as well: reusable parts as `Component`, motion as `Animation`, the set",
  "      of icons as `Icon`, and the screens refer to them. Do not invent names for concepts: ask the tool `kavram` and",
  "      write the path it gives you.",
  "",
  "⚠️ THE GOLDEN RULE: the root file draws the ARCHITECTURE (Library, Shelf, path = the folder tree). The plan",
  "   (Phase → Block → Layer → Step) does NOT go into it; it lives in SEPARATE .sar files under work/plan/",
  "   (Sarmal checks this: plan-in-root-file). A Block is a VERTICAL SLICE: frontend, backend and security TOGETHER,",
  "   not a silo; the block is where they MEET (silo-block · parallel-without-meeting-point).",
];

/** İstenen türün anahtarı: iki dilin tür adını da tanır. / The key of a kind; the names of both languages are accepted. */
function templateKey(tur: string): string | undefined {
  const turkish = tur.toLocaleLowerCase("tr");
  if (Object.hasOwn(SABLONLAR, turkish)) return turkish;
  const english = toLower(tur, "en");
  return Object.keys(ENGLISH_TEMPLATES).find((k) => ENGLISH_TEMPLATES[k].kind === english);
}

/**
 * Bir tür için başlık + şablon metni + bekçi notu döner (tek kaynak: sablon/*.sar, İngilizcesi sablon/en/*.sar.txt).
 * Bilinmeyen tür → undefined. Dosya okunamazsa fırlatmaz, açıklayıcı metin döner.
 * Kurulumun çalışma kopyası öteki dile çevrilmiş olsa bile şablon istenen dilde çıkar; doğru dildeki dosya hiç değişmez.
 * The template comes out in the requested language even when the working copy of the installation was converted to the
 * other one; a file that is already in the right language is returned as it is.
 */
export function sablonMetni(tur: string, dil: CiktiDili = "tr", files: CiktiDili = dil): { baslik: string; sablon: string; bekci: string } | undefined {
  const anahtar = templateKey(tur);
  if (anahtar === undefined) return undefined;
  const k = dil === "en" ? ENGLISH_TEMPLATES[anahtar] : SABLONLAR[anahtar];
  let sablon: string;
  try {
    sablon = translateText(readFileSync(SABLON_KOK + k.dosya, "utf8"), files).text.trimEnd();
  } catch (e) {
    sablon = dil === "en"
      ? `// ✖ The template file could not be read (${k.dosya}): ${(e as Error).message}`
      : `// ✖ Şablon dosyası okunamadı (${k.dosya}): ${(e as Error).message}`;
  }
  return { baslik: k.baslik, sablon, bekci: k.bekci };
}
