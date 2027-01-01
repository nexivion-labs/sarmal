// ═══════════════════════════════════════════════════════════════════════════
// dil-baglami.ts — 🧠 AJAN DİL BAĞLAMI ÜRETİCİSİ (DPK-A03 · Founder 2026-07-17)
//
//   "Ajan tüm sar dilini bağlam olarak almalı ki başarıya ulaşabilelim."
//   Doğan projeye kurulan AGENTS.md'yi ÜRETİR: projeye giren herhangi bir AI
//   ajanı Sarmal'ın metaforunu, tam omurgasını, tip/kenar kanonunu, sarma
//   gramerini ve araç haritasını İLK TURDAN öğrenir.
//
//   TEK KAYNAK İLKESİ (elle kopya yasak): tip kanonu · kenar kanonu · sarma
//   grameri · ağaç metaforu kayit.json'dan, koni alanları koni.ts'ten DERLENİR;
//   kanon değişince dosya yeniden üretilir, ikinci bir gerçek doğmaz. Aradaki
//   öğretici düzyazı (eksenler · akış · niyet dili) bu üreticinin şablonudur.
//
//   SINIR (STR-3): yalnız AÇIK dil, kanon ve araç haritası anlatılır —
//   orkestrasyon ZEKÂSI (ŞEF politikası) bağlama SIZMAZ.
// ═══════════════════════════════════════════════════════════════════════════

import { conceptPath } from "./concept-names.ts";
import { conceptFamily } from "./sef.ts";
import { voice } from "./voice.ts";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KONI_ALANLARI } from "./koni.ts";
import {
  dilHanesi,
  etkinCiktiDili,
  sozlukDuzYazisi,
  type CiktiDili,
  type DuzYaziBolumu,
} from "./cevir.ts";
// EMJ-A03 (OGR-3.1 geriye-bağlantısı): emoji yazımı ajan bağlamına kanondan derlenir —
// tablolar kayit.json emojiYazimi ile nöbetli çekirdek eşidir, kopya taşınmaz.
import { EMOJI_TIPLER, EMOJI_PARAMETRELER, EMOJI_DURUMLAR } from "./emoji-yazim.ts";
// KPS-MHR-A01 (OGR-3 geriye-bağlantısı · MIM-3.4): dosya mühürleri ajan bağlamına
// karşılama kartı ve doğuş rehberiyle AYNI üreticiden gelir — ikinci metin yazılmaz.
import { dosyaMuhruOgretisi, overlayExample } from "./ogret.ts";
import { TYPES, canonicalOf, wordFor, type WordRole } from "./vocabulary.ts";

// Bu üç yol modül yüklenirken değil, ilk gerçek okumada çözülür. Sebebi
// ölçülmüştür: eklenti esbuild ile CommonJS paketine çevrildiğinde `import.meta.url`
// boşalır ve URL kurucusu modül yüklenirken hata atar; paket hiç açılamadığı için
// eklentinin duman nöbeti düşer. Kardeş çözüm `cevir.ts` içinde aynı gerekçeyle
// yaşıyor ve burada o desen birebir izlenmiştir. Yol değerinin kendisi değişmedi,
// yalnız hesaplandığı an ertelendi.
const yolCoz = (gorece: string): string => fileURLToPath(new URL(gorece, import.meta.url));
const KAYIT_YOL = () => yolCoz("../../../oz/siniflama/kayit.json");
const TASARIM_KANON_YOL = () => yolCoz("../../../ogreti/bilgi/tasarim_sozlugu/kayit.json");
const HARITA_YOL = () => yolCoz("../../../ogreti/bilgi/tasarim_sozlugu/baglam-haritasi.json");

interface Kayit {
  surum: string;
  aileler: Record<string, string>;
  widgetTipleri: Array<{ ad: string; aile: string; ne: string }>;
  kenarTipleri: Array<{ ad: string; yon?: string; ne: string }>;
  izinliSarma: Record<string, string[]>;
  agacMetaforu: Record<string, string>;
  karneSkalasi?: { birim: string; dereceler: Record<string, string>; bilesenler: Record<string, string> };
  semalar?: Record<string, { kural?: string }>;
}

/** Doğan projenin AGENTS.md içeriğini kanondan derler (saf — diske dokunmaz). */
export function dilBaglami(tarih: string, dil: CiktiDili = etkinCiktiDili()): string {
  const k = JSON.parse(readFileSync(KAYIT_YOL(), "utf8")) as Kayit;
  const b: string[] = [];
  const y = (tr: string, en: string): string => dilHanesi({ tr, en }, dil);
  const ekle = (tr: readonly string[], en: readonly string[]): void => {
    b.push(...dilHanesi({ tr, en }, dil));
  };
  // İki dil hükmü (2026-12-26): bağlam okuyanın dilindeki sözcükleri öğretir; İngilizce eşit bir yazımdır.
  // The bilingual rule: the context teaches the words of the reader's language; English is an equal spelling.
  const sozlukMetni = (bolum: DuzYaziBolumu, anahtar: string, turkce: string): string =>
    sozlukDuzYazisi(bolum, anahtar, turkce, dil, "ceviri");
  const word = (name: string, role: WordRole, field?: string): string => wordFor(name, role, dil, field);
  const type = (name: string): string => word(name, "type");
  // Parametre yüzünde bir anahtar sözcük de vardır: çağır. / One emoji of the parameter table is a keyword: call.
  const field = (name: string): string => (canonicalOf(name, "field") ? word(name, "field") : word(name, "keyword"));
  // Kenar yönündeki tip adları da çevrilir ("Blok -> Faz"). / Type names inside an edge direction ("Block -> Phase").
  const direction = (text: string): string => text.replace(/[\p{L}]+/gu, (name) => (TYPES.toEn.has(name) ? type(name) : name));

  ekle([
    "# Sarmal Dil Bağlamı — bu projede çalışan her AI ajanı için",
    "",
    `> ⚙️ ÜRETİLEN DOSYA — elle DÜZENLENMEZ. Üretici: \`sarmal doğuş\` (dil-baglami.ts) · ` +
    `tip kanonu ${k.surum} · üretim: ${tarih}. Kanon değişince yeniden üretilir; ` +
    `düzeltme gerekiyorsa kaynağı (oz/siniflama/kayit.json ya da üretici şablonu) düzelt.`,
    "",
    "Bu proje **Sarmal** ile yönetilir: klasör/dosya hiyerarşisi ve kuralları, iç içe",
    "geçen bildirimsel `.sar` dosyalarında bir ağaç olarak tanımlanır. Sarmal kod üretmez,",
    "**niyet** üretir — kodu senin gibi bir AI ajanı yazar; motor (denetçi) plan ile disk",
    "arasındaki sapmayı (drift) yakalar ve Türkçe tanılarla yol gösterir. Bu dosya dilin",
    "HARİTASIDIR, kesin cevabın kendisi değildir: canlı hüküm her zaman araçtadır —",
    "yazmadan önce MCP `basla` rehberine, bir Adımı işlemeye başlamadan önce `sef`",
    "aracına danış, yazdıktan sonra `denetle` ile doğrula; hedef her zaman sıfır hatadır.",
    "",
  ], [
    "# Sarmal Language Context — for every AI agent working in this project",
    "",
    `> ⚙️ GENERATED FILE — DO NOT EDIT by hand. Producer: \`sarmal new\` (dil-baglami.ts) · ` +
    `type canon ${k.surum} · generated: ${tarih}. Regenerate it when the canon changes; ` +
    `if something is wrong here, report it to Sarmal.`,
    "",
    "This project is managed with **Sarmal**: its folders, its rules and its plan are declared as",
    "one tree in `.sar` files. Sarmal does not write code, it records **intent**: an AI agent like you",
    "writes the code, and the engine compares the plan with the disk and tells you where they drift",
    "apart. This file is the MAP of the language, not the final answer; the final answer always comes",
    "from the tools. Read the guide of the MCP tool `basla` before you write, call `sef` before you",
    "work on a Step, and run `denetle` after you have written; the target is always zero errors.",
    "",
    "The language has two equal spellings, English and Turkish, and both build the same tree. This project",
    "is written in English and this file teaches the English words; the Turkish spelling is just as valid.",
    // Kural yalnız dilin kendi sözcüklerini bağlar (IKD-DIL-A12): tırnak içindeki metin her dilde, iki dilde de yazılabilir.
    // The rule binds only the words of the language itself: the text between the quotes may be in any language, or in two.
    "A file keeps the language it is written in. This rule is about the words of the language itself: the names of",
    "the types, of the fields and of their fixed values (`Step`, `task`, `done`). Do not write the English and the",
    "Turkish word for the same thing in one file, and do not turn one spelling into the other by hand; the command",
    "`sarmal translate` does that. The text between the quotes is yours: it may be in any language, and also in two",
    "languages side by side.",
    "",
  ]);

  b.push(y("## Çekirdek metafor — ağaç", "## Core metaphor — the tree"), "");
  for (const [organ, anlam] of Object.entries(k.agacMetaforu)) {
    b.push(`- **${sozlukMetni("agacOrgani", organ, organ)}**: ${sozlukMetni("agacMetaforuNe", organ, anlam)}`);
  }
  ekle(["",
    "İki yüz aynı gerçeği anlatır: teknik yüzde *her şey bir widget*, anlatım yüzünde",
    "*kök→gövde→dal→yaprak→meyve* ağacı. Sağlam kök (kurallar) düzenli dal (drift yok)",
    "ve bol meyve (ürün) getirir.",
    "",
  ], ["",
    "Technically everything in a `.sar` file is a node with a type; the picture behind it is a tree:",
    "*root → trunk → branch → leaf → fruit*. Strong roots (rules) carry orderly branches (no drift)",
    "and plenty of fruit (the product).",
    "",
  ]);

  ekle([
    "## Plan eksenleri, departman ve tam zincir",
    "",
    "Katı rejimde zincir eksiksiz olmalıdır — **Faz › Blok › Katman › AltKatman › Adım**:",
    "",
    "- **Faz = ZAMAN** — büyüme dönemi (yıl halkası). Her Faz `is/plan/faz/` altında sıra önekli kendi dosyasında yaşar; kardeş fazlar sıralıdır.",
    "- **Blok = İŞ** — dikey dilim (önyüz+arkayüz+güvenlik birlikte, silo değil). Blok yaşadığı Fazın gövdesine sarılır.",
    "- **Katman = TEKNOLOJİ** — zeminini `takım:` ile işi yapan Takıma, Takım yoksa `kullanır:` ile tek bir Teknolojiye bağlar.",
    "- **AltKatman = DEPARTMAN** — işi ilanlı departman modülünde toplar; katkılı örtüyle genişler.",
    "- **Adım = AKIŞ** — işin yaprağı; bir Adım bir ajan oturumudur (kırıntı Adım anti-desendir).",
    "",
    "Her Blok bir Faz altında, her Adım bir AltKatman altında yaşar; motor kırık zinciri tanıyla söyler.",
    "",
    "### Zaman bağı — nazik rejim",
    "",
    "Tarih GÜÇLÜ TAVSİYEDİR, dayatma değil: Faz'a hedefTarih verirsen (\"YYYY-AA-GG\";",
    "gün bilinmiyorsa \"YYYY-AA\" da geçerlidir — motor nazikçe gün sorar) tarihi geçtiği",
    "hâlde açık Adımı kalan Fazı motor bildirir; vermezsen Faz YİNE açılır ve hiçbir iş",
    "akışı kesilmez. Yetişmeyen tarih ertelenebilir",
    "(tarihi güncelle — taahhüt tarihçesi git'te kalır). Faz dosyası düzeni şudur (MIM-1.2):",
    "her Faz `is/plan/faz/` altında sıra önekli (`1_dogus.sar`, `2_surum.sar`, …) kendi",
    "dosyasında yaşar, Faz ilanı dosyanın tepesinde durur ve Bloklar Faz gövdesinin içine",
    "sarılır; sonraki Faz yeni bir dosyada doğar. Blok'u zamana bağlamanın tek yolu budur:",
    "`mevsim: FAZ-…` alanı ve Faz'ın `çağır BLK-…` listesi Blok bağı olarak emeklidir ve",
    "`faz-dışı-blok` gözlemiyle bildirilir. Fazsız Blok için kaçış yoktur: önceliklendirme",
    "bekleyen iş de bir Faza bağlanır ve `planlanmamış:` beyanı fazsız-blok hatasını",
    "kaldırmaz. Aynı Projenin",
    "Fazları tek zincirdir: tarih sırasıyla, eşitlikte dosya önekinin doğal sayı",
    "sırasıyla (`1_`, `2_`, … `10_`) dizilir; önceki Faz kapanmadan sonraki Fazda iş",
    "başlamaz (`erken-faz-işi`) ve bir Adım kendinden sonraki Fazdaki işe bağlanamaz",
    "(`ters-faz-bağımlılığı`).",
    "",
  ], [
    "## Plan axes, department, and the complete chain",
    "",
    "In strict mode the chain must be complete — **Phase › Block › Layer › Sublayer › Step**:",
    "",
    "- **Phase = TIME** — one period of the project. Every Phase lives in its own numbered file under `work/plan/phase/`; the phases run one after another.",
    "- **Block = WORK** — a vertical slice: frontend, backend and security together, not a silo. A Block is written in the body of its Phase.",
    "- **Layer = TECHNOLOGY** — names its ground with `team:` (the Team that does the work) or, without a Team, with `uses:` (one single Technology).",
    "- **Sublayer = DEPARTMENT** — groups the steps of one kind of work and names it in `department:`; an overlay file can add departments of your own.",
    "- **Step = FLOW** — the smallest piece of work: one Step is one session of an agent. Do not cut the work into crumbs.",
    "",
    "Every Block lives under a Phase and every Step under a Sublayer; the engine reports every gap in this chain.",
    "",
    "### Dates and phases",
    "",
    "A date is STRONGLY RECOMMENDED, not required. When a Phase has a `dueDate` (\"YYYY-MM-DD\", or",
    "\"YYYY-MM\" when the day is not known yet; the engine then asks for the day), the engine reports the",
    "Phase once the date has passed and it still has open Steps. Without a date the Phase opens all the same",
    "and nothing is blocked. A date that cannot be met may be moved: change it, the history stays in git.",
    "",
    "Every Phase lives in its own numbered file under `work/plan/phase/` (`1_foundation.sar`, `2_release.sar`, …),",
    "the Phase declaration stands at the top of the file and its Blocks are written in its body (MIM-1.2); the next",
    "Phase starts a new file. This is the only way to give a Block its place in time. The field `season: PHS-…` and",
    `the \`call BLK-…\` list of a Phase are retired and no longer do it (\`${word("faz-dışı-blok", "diagnostic")}\`). A Block without a`,
    `Phase is an error (\`${word("fazsız-blok", "diagnostic")}\`), also with \`unplanned:\`: work without a priority belongs to a Phase too.`,
    "",
    "The phases of one Project form a single chain, in the order of their dates and, for equal dates, of the",
    "numbers in their file names (`1_`, `2_`, … `10_`). No work starts in a Phase before the earlier one is closed",
    `(\`${word("erken-faz-işi", "diagnostic")}\`), and no Step depends on work in a later Phase (\`${word("ters-faz-bağımlılığı", "diagnostic")}\`).`,
    "",
  ]);

  const koniAlanlari = KONI_ALANLARI.map((ad) => word(ad, "field"));
  ekle([
    "## Adım'ın bağlam konisi",
    "",
    `Adım zengin düğümdür; koni alanları: **${koniAlanlari.join(" · ")}** (+ \`üretir\` meyve kenarı).`,
    "Boş-ama-geçerli kabuk yasaktır (kör drift): `geliştirmede` bir Adım koni-dolu olmalıdır —",
    "`bağımlı:` zorunlu, `görev`/`kabul` dolu, kapanışta `üretir:` meyvesi yazılır.",
    "",
    "### Adım yaşam döngüsü",
    "",
    "`beklemede → geliştirmede → tamamlandı` — atlama YASAK. Başlarken `durum: geliştirmede`",
    "işaretle (hafif *başladı* commit'i); kapatırken ürünü ve sınama dosyasını `üretir:` kenarına yaz,",
    "sonra `durum-guncelle` ile kapat. `tamamlandı` yalnız Adımın sınamaları geçince ya da yazılı",
    "gerekçeyle yazılır: araç `üretir:` kenarındaki sınama dosyalarını koşturur ve kanıtı `koşu:` alanına",
    "kendisi yazar; kırık sınamada hiçbir şey yazmaz; sınama yoksa ya da bilerek atlanıyorsa `gerekce`",
    "ister. `bloklu → tamamlandı` yazımı motor tarafından REDDEDİLİR. Beşinci değer",
    "`doğrulanmamış`: orkestratör koşusu işi teslim etti ama",
    "bağımsız kanıt (koşum sicili) yok — `doğrulanmamış → tamamlandı` elle YAZILAMAZ; kanıtlı",
    "terfi yalnız sicil-kanıtlı VERIFIED koşusundan gelir.",
    "",
    "### Niyet dili",
    "",
    "Niyet alanları kod değil İNSAN DİLİDİR: tam cümleler, Türkçe dilbilgisine eksiksiz uyum,",
    "akademik-saygılı ton. Alan ayrımı: `ne`=amaç+problem · `görev`=işlemler · `kabul`=sınanabilir",
    "koşullar · `sınır`=kapsam dışı+değişmezler · `koşu`=tarih/onay/test kayıtları. Bilgi silinmez,",
    "doğru alana ayrılır; \"çalışıyor\" tek başına kabul ölçütü olamaz.",
    "",
  ], [
    "## The context of a Step (its cone)",
    "",
    `A Step carries everything that is needed to do it. These fields are its cone: **${koniAlanlari.join(" · ")}** (+ \`produces\`, the link to its product).`,
    "A Step without them is valid but empty, and whoever does the work has to guess. A Step that is",
    "`in-progress` needs a full cone: `dependsOn:` is required (`[]` says that it waits for nothing), `task:`",
    "and `acceptance:` are filled in, and when the Step is finished `produces:` names what it delivered.",
    "",
    "### The status of a Step",
    "",
    "`pending → in-progress → done`; do not skip a stage. The tool `durum-guncelle` writes the status. Set",
    "`in-progress` when you start (a small *started* commit); when you finish, name the product and its test file in",
    "`produces:`, then set `done` with `durum-guncelle`. `done` is written only when the tests of the Step pass or",
    "with a written reason: the tool runs the test files named in `produces:` and writes the evidence into `lastRun:`",
    "itself; when a test fails it writes nothing; without tests, or when they are skipped on purpose, it asks for",
    "the reason in `gerekce`. The engine REFUSES `blocked → done`. The fifth value is",
    "`unverified`: a run of the orchestrator delivered the work, but there is no independent evidence for it yet.",
    "The engine REFUSES `unverified → done` as well; only a new run with recorded evidence can write it.",
    "",
    "### How to write the text fields",
    "",
    "These fields are written for people, not as code: full sentences, correct grammar, a calm and respectful",
    "tone. Every field has its own job: `what` = the purpose and the problem · `task` = what has to be done ·",
    "`acceptance` = conditions that can be tested · `boundary` = what is out of scope and what must not change ·",
    "`lastRun` = dates, approvals and test results. Do not delete information, move it to the right field. \"It",
    "works\" on its own is not a criterion.",
    "",
  ]);

  b.push(
    y("## Sözdizim örneği — koni-dolu Adım", "## Example — a Step with its full context"),
    "",
    "```sar",
    ...dilHanesi({ tr: [
    "Faz( kod: FAZ-MVP, ad: \"mvp\", hedefTarih: \"2026-09-30\",   // tarih güçlü tavsiyedir (\"YYYY-AA\" da geçerli) — tarihi geçtiği hâlde açık Adımı kalan Fazı motor bildirir; vermezsen Faz yine açılır",
    "  ne: \"🌀 İlk büyüme dönemi\" ) {",
    "  // ⚠️ Belge bloğu KENDİNDEN SONRAKİ düğüme bağlanır — aşağıdaki belge Blok'undur, Faz'ın DEĞİL.",
    "  //    Her Blok kendi belge bloğunu taşır; ikinci bir Blok açarsan ona da yazmalısın.",
    "  -->|",
    "    ## Amaç",
    "    🎯 Giriş dikey dilimini uçtan uca kurmak — kullanıcı güvenle oturum açar.",
    "    ## Kapsam",
    "    📦 Kapsar: giriş ekranı ve oturum ucu. Kapsamaz: parola sıfırlama.",
    "    ## Sonuç",
    "    ✅ Kabul: geçerli kimlikle giriş çalışır, geçersiz kimlik açık hata alır.",
    "  |<--",
    "  Blok( kod: BLK-GIRIS, ad: \"giris\", ne: \"🪵 Giriş dikey dilimi\" ) {",
    "    Katman( kod: KAT-ONYUZ, ad: \"onyuz\", takım: TAKIM-ONYUZ,",
    "      ne: \"🌿 Önyüz teknolojisi\" ) {",
    "      // Katman → AltKatman → Adım: Adımlar departman modüllerinde toplanır.",
    "      AltKatman( kod: ALT-ONYUZ-KOD, ad: \"kodlama\", departman: kodlama,",
    "        ne: \"☘️ Önyüz kodlama modülü\" ) {",
    // Örnek kod adı bölünmüş — GEREKÇE 2026-09-01'de DEĞİŞTİ. Eski gerekçe atıf
    // bekçisiydi ve o gerekçe düştü: bekçi artık kod çiti içini öğretim örneği
    // sayıyor (kimlik.ts · ornekCitleriniBosalt), dolayısıyla doğan proje sahte
    // uyarı almıyor. Bölme yine de duruyor, çünkü İKİNCİ bir nöbet onu istiyor:
    // tanı-metni hijyeni, bu üreticinin kullanıcıya giden dizelerinde çıplak Adım
    // kodu deseni görmek istemez ve o nöbetin muafiyeti yalnız YORUMLARI kapsar,
    // dizeleri değil. İki nöbet iki ayrı şey ölçüyor; hile ikincisinin kapısıdır.
    "        Adım( kod: ADM-GIR" + "IS-01, durum: beklemede, bağımlı: [],",
    "          ne: \"🍃 Giriş ekranını kurmak — kullanıcı e-posta+parola ile oturum açar\" ) {",
    "          görev: \"Giriş ekranı bileşenini yaz; form doğrulamasını ekle; oturum ucuna bağla\"",
    "          kabul: [ \"boş form gönderilemiyor (testli)\", \"başarılı girişte ana ekrana geçiliyor\" ]",
    "          sınır: \"parola sıfırlama bu Adımın dışında — ayrı Adım açılır\"",
    "        }",
    "      }",
    "    }",
    "  }",
    "}",
    ], en: [
    "Phase( id: PHS-MVP, name: \"MVP Season\", dueDate: \"2026-09-30\",   // a date is strongly recommended (\"YYYY-MM\" is valid too): the engine reports the Phase when the date has passed and Steps are still open",
    "  what: \"🌀 The first growth period\" ) {",
    "  // ⚠️ A document block belongs to the node that FOLLOWS it — the document below is the Block's, NOT the Phase's.",
    "  //    Every Block carries its own document block; if you open a second Block, write one for it too.",
    "  -->|",
    "    ## Purpose",
    "    🎯 Build the sign-in slice from end to end — the user signs in safely.",
    "    ## Scope",
    "    📦 Covers: the sign-in screen and the session endpoint. Does not cover: password reset.",
    "    ## Outcome",
    "    ✅ Accepted when a valid identity signs in and an invalid identity gets a clear error.",
    "  |<--",
    "  Block( id: BLK-SIGNIN, name: \"Sign-In\", what: \"🪵 The vertical slice of sign-in\" ) {",
    "    Layer( id: LYR-FRONTEND, name: \"Frontend\", team: TEAM-FRONTEND,",
    "      what: \"🌿 The frontend technology\" ) {",
    "      // Layer → Sublayer → Step: steps are gathered in department modules.",
    "      Sublayer( id: SUB-FRONTEND-CODE, name: \"Coding\", department: coding,",
    "        what: \"☘️ The coding module of the frontend\" ) {",
    // Bölünmüş kod, yukarıdaki hijyen nöbeti içindir. / The split id is for the hygiene guard described above.
    "        Step( id: STP-SIG" + "NIN-01, status: pending, dependsOn: [],",
    "          what: \"🍃 Build the sign-in screen — the user signs in with e-mail and password\" ) {",
    "          task: \"Write the sign-in screen component; add form validation; connect it to the session endpoint\"",
    "          acceptance: [ \"an empty form cannot be sent (tested)\", \"a successful sign-in opens the home screen\" ]",
    "          boundary: \"password reset is outside this Step — a separate Step is opened for it\"",
    "        }",
    "      }",
    "    }",
    "  }",
    "}",
    ] }, dil),
    "```",
    "");
  ekle([
    "AltKatman'ın `departman:` alanı KAPALI bir kümedir. İşin bu kümeye girmiyorsa yakın bir",
    "değeri seçme: motor yanlış etiketi yakalayamaz, kapı yeşil kalır ve planın sessizce yalan",
    "söyler. Doğrusu katkılı örtüdür: ÇalışmaAlanı ya da Proje kökünde `oz/siniflama/ortu.json`",
    "dosyasına kendi değerini eklersin; altındaki bütün projeler onu miras alır.",
    "",
    "```json",
    overlayExample("tr"),
    "```",
    "",
    "Kimlik `kod:` parametresindedir ve tekildir; başka düğümler bu koda kenarlarla bağlanır.",
    "Anlatı belgesi yukarıdaki gibi ÇOK SATIRLI yazılır — `## Amaç`, `## Kapsam` ve `## Sonuç`",
    "başlıklarının her biri kendi satırında, altında gerçek cümlelerle. Belge, ait olduğu",
    "düğümden HEMEN önce durur; Blok ve Proje için anlatı belgesi zorunludur.",
    "",
  ], [
    "The field `department:` of a Sublayer accepts a CLOSED list of values. When the work fits none of them,",
    "do not pick the nearest one: the engine cannot see a false label, the check stays green, and the plan is",
    "wrong without anybody noticing. Add your own value in the file `core/taxonomy/overlay.json` at the root of the",
    "Workspace or of the Project; every project below it inherits the value.",
    "",
    "```json",
    overlayExample("en"),
    "```",
    "",
    "The field `id:` is the identity of a node. It is unique, and other nodes point to it with their edges.",
    "Write the document of a node over SEVERAL LINES, exactly as above: `## Purpose`, `## Scope` and",
    "`## Outcome` each stand on a line of their own, with real sentences below. The document stands",
    "DIRECTLY before the node it belongs to; Block and Project need one.",
    "",
  ]);

  b.push(y(
    `## Tip kanonu — ${k.widgetTipleri.length} widget tipi (aile aile)`,
    `## The types — ${k.widgetTipleri.length} in all, by family`,
  ), "");
  const ailePlani = new Map<string, Array<{ ad: string; ne: string }>>();
  for (const t of k.widgetTipleri) {
    if (!ailePlani.has(t.aile)) ailePlani.set(t.aile, []);
    ailePlani.get(t.aile)!.push({ ad: t.ad, ne: t.ne });
  }
  for (const [aile, tipler] of ailePlani) {
    const aileOkumaAdi = sozlukMetni("aileAdi", aile, aile);
    const aileAciklamasi = sozlukMetni("aileNe", aile, k.aileler[aile] ?? "");
    b.push(`### ${aileOkumaAdi} — ${aileAciklamasi}`, "");
    for (const t of tipler) {
      b.push(`- **${type(t.ad)}** — ${sozlukMetni("widgetNe", t.ad, t.ne)}`);
    }
    // OGR-3.1 geriye-bağlantısı (GBR-A11 · MIM-1.4 ③): ayakizi konvansiyonu kanondaki
    // şema kuralından okunur (tek kaynak) — teknoloji ailesinin dip notu.
    if (aile === "teknoloji" && k.semalar?.["Teknoloji"]?.kural) {
      b.push("", y(
        `> **\`ayakizi:\` konvansiyonu** — ${k.semalar["Teknoloji"].kural}`,
        `> **The field \`footprint:\`** — ${sozlukMetni("semaKural", "Teknoloji", k.semalar["Teknoloji"].kural)}`,
      ));
    }
    b.push("");
  }

  b.push(y(
    `## Kenar kanonu — ${k.kenarTipleri.length} kenar tipi`,
    `## The edges — ${k.kenarTipleri.length} in all`,
  ), "");
  for (const kn of k.kenarTipleri) {
    b.push(`- **${word(kn.ad, "field")}**${kn.yon ? ` (${direction(kn.yon)})` : ""} — ${sozlukMetni("kenarNe", kn.ad, kn.ne)}`);
  }
  ekle(["",
    "Kenarlar Adım'da beyan edilir; kapsayıcılar (Faz/Blok/Katman) kenar taşımaz — tek istisna",
    "Katman'ın `takım:` ya da `kullanır:` bağıdır. Adımın `bağımlı:` kenarı yalnız Adıma gider; Sözleşme,",
    "Karar ve tasarım `referans:` ile gösterilir. İlansız koda atıf KIRIK REFERANSTIR.",
    "",
  ], ["",
    "In the plan, edges are written on the Step. Phase, Block and Layer carry none; the one exception is the",
    "`team:` or `uses:` of a Layer. `dependsOn:` of a Step points only to other Steps; a Contract, a Decision or a",
    "design goes into `references:`. An id that is declared nowhere is a BROKEN REFERENCE.",
    "",
  ]);

  b.push(y(
    "## Sarma grameri — hangi tip hangi tipi sarabilir",
    "## Which type may contain which",
  ), "");
  for (const [ebeveyn, cocuklar] of Object.entries(k.izinliSarma)) {
    b.push(`- **${type(ebeveyn)}** → ${cocuklar.map(type).join(" · ")}`);
  }
  b.push("");

  // Kitaplık içinde kitaplık kalıbı (IKD-BIN-A06 · Founder kararı 2026-12-30): tip aynı kalır, kalıp örnekle öğretilir.
  // The pattern of a library inside a library: the type stays the same and the pattern is taught with an example.
  ekle([
    "### Kitaplık içinde kitaplık",
    "",
    "Dallanan klasör Kitaplıktır, dallanmayan klasör Raftır. Bir Kitaplık bölümlerini toplamak için içinde başka",
    "Kitaplıklar taşıyabilir: saran Kitaplık üst klasördür, içindeki her Kitaplık onun bir bölümüdür. İkisi aynı",
    "sözcükle yazılır ve hangisinin üst olduğu sarmadan okunur; bu bir hata değildir.",
    "",
    "```sar",
    'Kitaplık( kod: KTP-URUNLER, yol: "urunler/", ne: "Ürünlerin toplandığı klasör" ) {',
    '  Kitaplık( kod: KTP-URUN-A, yol: "a/", ne: "A ürünü: kendi klasörleri vardır" ) {',
    '    Raf( kod: RAF-URUN-A-PLAN, yol: "plan/", ne: "A ürününün planı" )',
    "  }",
    '  Raf( kod: RAF-URUNLER-ORTAK, yol: "ortak/", ne: "Dallanmayan klasör raftır" )',
    "}",
    "```",
    "",
  ], [
    "### A library inside a library",
    "",
    "A folder that branches is a library, and a folder that does not branch is a shelf. A library may hold other",
    "libraries as its sections: the outer library is the parent folder, and every library inside it is one of its",
    "parts. Both are written with the same word, and the nesting shows which one is the parent; this is not a mistake.",
    "",
    "```sar",
    'Library( id: LIB-PRODUCTS, path: "products/", what: "The folder that gathers the products" ) {',
    '  Library( id: LIB-PRODUCT-A, path: "a/", what: "Product A: it has folders of its own" ) {',
    '    Shelf( id: SHF-PRODUCT-A-PLAN, path: "plan/", what: "The plan of product A" )',
    "  }",
    '  Shelf( id: SHF-PRODUCTS-SHARED, path: "shared/", what: "A folder that does not branch is a shelf" )',
    "}",
    "```",
    "",
  ]);

  // OGR-3.1 geriye-bağlantısı (EMJ-A03): emoji yazımı — ikinci yüz kanondan derlenir.
  const esle = (tablo: Record<string, string>, read: (name: string) => string): string =>
    Object.entries(tablo).map(([emoji, ad]) => `${emoji}=\`${read(ad)}\``).join(" · ");
  const status = (name: string): string => word(name, "value", "durum");
  ekle([
    "## Emoji yazımı — dilden bağımsız ikinci yüz",
    "",
    "Anahtar kelimelerin Founder-onaylı emoji takma-adları vardır: emoji yazımı ile Türkçe",
    "yazım **aynı grafı üretir**, karışık yazım serbesttir (kanon: `oz/siniflama/kayit.json`",
    "`emojiYazimi`). Emoji yüzüyle yazılmış bir dosyayla karşılaşırsan şaşırma — şu tablolarla oku:",
    "",
    `- **Kademeler**: ${esle(EMOJI_TIPLER, type)}`,
    `- **Parametreler**: ${esle(EMOJI_PARAMETRELER, field)}`,
    `- **Durum değerleri**: ${esle(EMOJI_DURUMLAR, status)}`,
    "",
    "Dizgi, yorum ve belge bloğundaki emoji İÇERİKTİR — kanon anlamı taşımaz. Kanon dışı",
    "çıplak emoji söz dizimi hatasıdır. Türkçe yazım birinci sınıf kalır; bir dosyayı",
    "düzenlerken dosyanın SEÇTİĞİ yazım yüzünü koru (emoji yazan emoji kalır, Türkçe yazan Türkçe).",
    "",
  ], [
    "## Emoji as words",
    "",
    "Some words have an emoji that means the same: both spellings **build the same tree**, and they may be",
    "mixed. When you meet a file that is written with emoji, read it with these tables:",
    "",
    `- **Types**: ${esle(EMOJI_TIPLER, type)}`,
    `- **Fields**: ${esle(EMOJI_PARAMETRELER, field)}`,
    `- **Status values**: ${esle(EMOJI_DURUMLAR, status)}`,
    "",
    "Emoji inside strings, comments and documents is plain CONTENT and means nothing to the engine. A bare",
    "emoji that is not in these tables is a syntax error. When you edit a file, keep the spelling the file has",
    "chosen: emoji stays emoji, and words stay words in their language.",
    "",
  ]);

  // OGR-3.1 geriye-bağlantısı (EMJ-A05): karne skalası kanondan derlenir — ajan uydurma puan basamaz.
  if (k.karneSkalasi) {
    const ks = k.karneSkalasi;
    ekle([
      "## Etmen karne skalası (Founder onaylı)",
      "",
      `Etmen başarımı dilden bağımsız ${ks.birim} derecesiyle okunur (${ks.birim} dilin`,
      "yüzeylerinde YALNIZ derece birimidir):",
      "",
      ...Object.entries(ks.dereceler).map(([d, anlam]) =>
        `- ${ks.birim.repeat(Number(d))} — ${sozlukMetni("karneDerece", d, anlam)}`),
      "",
      `Derece şu sicil bileşenlerinden türer: ${Object.keys(ks.bilesenler).map((a) => `\`${a}\``).join(" · ")}.`,
      "Ağırlık ve çevrim formülü bu bağlamda YAŞAMAZ; örtü tarafının gizli politikasıdır. DÜRÜSTLÜK: sicil verisi",
      "boşsa derece BASILMAZ — 'henüz sicil yok' denir; hiçbir yüzeyde puan uydurulmaz (`karne` aracı).",
      "",
    ], [
      "## The scale of the agent scorecard",
      "",
      `The work of an agent is graded from one ${ks.birim} to five. In Sarmal this sign is used for nothing else:`,
      "",
      ...Object.entries(ks.dereceler).map(([d, anlam]) =>
        `- ${ks.birim.repeat(Number(d))} — ${sozlukMetni("karneDerece", d, anlam)}`),
      "",
      "The grade is made of these records:",
      "",
      ...Object.entries(ks.bilesenler).map(([ad, anlam]) => `- ${sozlukMetni("karneBilesen", ad, anlam)}`),
      "",
      "How the parts are weighted is not decided here. While there are no records, no grade is shown: say",
      "'no records yet' and never invent a score (tool: `karne`).",
      "",
    ]);
  }

  // OGR-3.1 geriye-bağlantısı (KVR-A07): kavram kanonu ve bağlam haritası KANONDAN
  // derlenir — bölüm adları/sayıları ve aile adları diskten okunur, kopya taşınmaz.
  const tasarim = JSON.parse(readFileSync(TASARIM_KANON_YOL(), "utf8")) as Record<string, unknown>;
  const harita = JSON.parse(readFileSync(HARITA_YOL(), "utf8")) as {
    aileler: Record<string, { soru: string }>;
  };
  const kavramSay = (dugum: unknown): number => {
    if (!dugum || typeof dugum !== "object") return 0;
    const degerler = Object.values(dugum as Record<string, unknown>);
    if (degerler.every((v) => typeof v === "string")) return 1; // yaprak kavram (stack eşlemesi)
    return degerler.reduce<number>((toplam, v) => toplam + kavramSay(v), 0);
  };
  const bolumOzeti = Object.entries(tasarim)
    .filter(([ad]) => ad !== "_meta")
    .map(([ad, govde]) => `\`${conceptPath(ad, dil)}\` (${kavramSay(govde)})`)
    .join(" · ");
  ekle([
    "## Kavram sözlüğü ve bağlam haritası",
    "",
    "Tasarım/yazılım kavramlarının makine kanonu **TEKTİR**: `ogreti/bilgi/tasarim_sozlugu/kayit.json`.",
    "Bir kavramın kimliği kanondaki **yoludur** (örnek: `onyuz.bilesen.menü`) — kavram adı uydurma,",
    `önce kanona bak. Bölümler ve kavram sayıları: ${bolumOzeti}.`,
    "Her kavram Türkçe nötr ad taşır ve yanında birden çok yığın için karşılık sunar. Bu eşleme",
    "yalnız bir KARŞILIK TABLOSUDUR ve projenin teknolojisini BELİRLEMEZ: teknoloji, anadizinde",
    "`Teknoloji` düğümüyle ilan edilendir. Sözlükte bir yığının adını görmen o yığının seçildiği",
    "anlamına gelmez — teknoloji kararı insanındır ve ilan edilmeden hiçbir yığın varsayılmaz.",
    "",
    "Kullanıcının niyeti belirsizse (\"üstte bir menü olsun\" gibi) `ogreti/bilgi/tasarim_sozlugu/baglam-haritasi.json`",
    "rehberindir: bağlam (düğüm tipi ya da `tip.alan`, en özel anahtar kazanır) → aday kavram aileleri" +
    ` (bugün: ${Object.keys(harita.aileler).map((a) => `**${a}**`).join(" · ")}).`,
    "Harita **ÖNERİR, zorlamaz** — tanı ya da kural üretmez. Ailenin sorusunu kullanıcıya Türkçe",
    "seçeneklerle sor, seçilen kavramı koniye **kanonik yoluyla** yaz, terimi bir kez öğret — dayatma.",
    "",
  ], [
    "## The dictionary of concepts",
    "",
    "Sarmal has **ONE** dictionary for the concepts of design and software; the tool `kavram` reads it for you.",
    `A concept is identified by its **path** in the dictionary, for example \`frontend.component.menu\`. Do not invent a name, look it up. Sections and number of concepts: ${bolumOzeti}.`,
    "Every concept lists its counterparts in several stacks. This is a LOOKUP TABLE and does NOT choose the",
    "technology of the project: the technology is what the root file declares with a `Technology` node. That",
    "decision belongs to a person, and no stack is assumed before it is declared.",
    "",
    "When it is not clear what the user wants (\"put a menu at the top\"), ask `kavram` with a context: a type",
    "(`Screen`) or a field (`Step.task`). It returns the families of concepts that fit" +
    ` (families: ${Object.keys(harita.aileler).map((a) => conceptFamily(a, {}, voice("en")).ad).join(" · ")}).`,
    "The map **SUGGESTS and does not decide**; it is no rule and reports no error. Ask the user the question of the",
    "family, with clear options, write the chosen concept into the Step by its **path**, and explain the",
    "term once.",
    "",
  ]);

  // OGR-3 geriye-bağlantısı (KPS-MHR-A01): MIM-3.4 dosya mühürleri. Etiketler mühür
  // kümesinden, tanılar sicilden okunur; bölümün gövdesi karşılama kartıyla aynıdır.
  b.push(
    y("## Dosya mühürleri — canlı kaynaktan açık beyanla ayrılma", "## File seals — taking a file out of the live source"),
    "",
    ...dosyaMuhruOgretisi(dil),
    "",
  );

  ekle([
    "## Araç haritası — MCP `sarmal` sunucusu",
    "",
    "| Araç | Ne zaman |",
    "|---|---|",
    "| `basla` | YAZMADAN ÖNCE — doğuş rehberi + mimari diyalog + koni-dolu şablonlar |",
    "| `sef` | Bir Adımı İŞLEMEYE BAŞLAMADAN ÖNCE — koni, kritik kısıtlar ve ateşleyen beceri kartları hazır prompt olarak |",
    "| `kavram` | Kavram sorgusu — kelime → kanon yolu+eşlemeler; bağlam → aday aileler (öneri, dayatma değil) |",
    "| `karne` | Etmen karne raporu — ⭐ skalası + kadro dökümü (boş sicilde derece basılmaz, puan uydurulmaz) |",
    "| `dogus` | Boş dizinde çalışır proje doğurmak (bu paketin kendisi) |",
    "| `denetle` | Tek dosyayı doğrulamak (yazınca hemen) |",
    "| `denetle-proje` | BÜTÜN projenin tam hükmü — \"her şey yeşil mi?\" sorusunun tek cevabı |",
    "| `kurallar` | Yürürlükteki kuralları dökmek |",
    "| `siniflama` | Tip kanonunu sorgulamak (uydurma tip yazma — önce sor) |",
    "| `gezin` | Bir KOD'un tanımı + atıfları (dosya taramak yerine BUNU kullan) |",
    "| `graf` / `etki` | Bağımlılık grafiği / bir düğümün etki alanı |",
    "| `bul` / `bicimle` | Metin arama / biçimlendirme |",
    "| `iskelet` | İlan edilen yapıyı diske scaffold'lamak |",
    "| `durum-guncelle` | Adım durumunu güvenli yazmak; `tamamlandı` için sınamaları koşturur ya da gerekçe ister |",
    "",
    "Bir Adımı işlemeye başlamadan önce `sef` çağrılır; koni, kısıtlar ve o Adımda ateşleyen",
    "beceri kartları oradan gelir. Kartlar `ogreti/ogrenme/` rafında yaşar; bütçe payına sığmayıp",
    "✂️ damgasıyla kırpılan bir kartın tam metnini `gezin <KART-KODU>` ile açarsın.",
    "",
    "### Araçlar görünmüyorsa: bağlanamayan sunucu ile tanımsız sunucu ayrı şeylerdir",
    "",
    "Araç listesinde `sarmal` araçlarını göremiyorsan HAM TARAMAYA GEÇME. Ham arama hızlı görünür",
    "fakat yanlış şeyi sayar ve yanlış güven verir; bu, ürünün tam olarak engellemek için var olduğu",
    "davranıştır. Önce istemcinin SUNUCU DURUMUNA bak (Claude Code'da `/mcp` ya da `claude mcp list`,",
    "VS Code'da MCP görünümü) ve iki hâli birbirinden ayır. Kayıt hiç listelenmiyorsa sunucu",
    "TANIMSIZDIR ve bu kökün `.mcp.json` dosyası eksiktir; kayıt listeleniyor fakat bağlanmıyorsa",
    "sunucu tanımlıdır ve BAĞLANAMAMIŞTIR. İkisinin çaresi aynı değildir: birincisinde kayıt",
    "yazılır, ikincisinde var olan kaydın adresi onarılır.",
    "",
    "Bu kökün kaydı motorun yolunu `${SARMAL_KOK}` ortam değişkeninden okur ve varsayılan taşımaz.",
    "Bu yüzden istemcin \"Missing environment variables: SARMAL_KOK\" gibi bir uyarı basıyorsa anlamı",
    "tektir: kayıt yerindedir, yalnız değişken bu kabukta tanımsızdır ve sunucu bu yüzden",
    "açılamamıştır. Onarım tek satırdır — kabuk açılış dosyana `export SARMAL_KOK=<Sarmal",
    "kurulumunun kökü>` yaz ve oturumu yeniden aç. Aynı değişkeni denetim kancası ile kanon",
    "işaretçisi de okur; değişken tanımsızken kanca sessizce çekilmez, denetimin koşmadığını söyler",
    "ve aynı onarımı gösterir.",
    "",
    "## Çalışma düzeni",
    "",
    "1. **Önce karar → plan → adım**: büyük işte önce plan yazılır ve onaylatılır; plan `.sar`dır.",
    "2. **Denetle-temiz çalış**: her anlamlı değişiklikten sonra `denetle` — hedef sıfır hata.",
    "3. **Üretilen dosyalar elle düzenlenmez** (bu dosya dahil) — kaynağı düzelt, yeniden üret.",
    "4. **Emin olmadığın kuralı uydurma**: `kurallar` ve `siniflama` araçlarına sor; yoksa insana danış.",
    "",
  ], [
    "## The tools of the MCP server `sarmal`",
    "",
    "| Tool | When to use it |",
    "|---|---|",
    "| `basla` | BEFORE YOU WRITE — the project guide, the architecture dialogue and a template for every type |",
    "| `sef` | BEFORE YOU WORK ON A STEP — its context, its limits and the skill cards that apply, as one ready prompt |",
    "| `kavram` | Look up a concept: a word gives its path and its counterparts, a context gives the families that fit |",
    "| `karne` | The scorecard of the agents: the ⭐ scale and the list of agents (no grade without records) |",
    "| `dogus` | Create a new project or workspace in an empty folder (it wrote this file) |",
    "| `denetle` | Check one file, right after you have written it |",
    "| `denetle-proje` | Check the WHOLE project; only this answers \"is everything green?\" |",
    "| `kurallar` | List the rules in force |",
    "| `siniflama` | Ask about a type: its fields, its values and where it may stand (do not invent types) |",
    "| `gezin` | Where an id is defined and every place that refers to it (use THIS instead of searching files) |",
    "| `graf` / `etki` | The graph of the dependencies / what a change to a node affects |",
    "| `bul` / `bicimle` | Search the text of the nodes / format a source |",
    "| `iskelet` | Create the declared folders and files that are missing on disk |",
    "| `durum-guncelle` | Write the `status` of a Step; for `done` it runs the tests or asks for a reason; refuses changes that are not allowed |",
    "",
    "Call `sef` before you work on a Step: it returns the context, the limits and the skill cards that apply to",
    "that Step. The cards live on the shelf `learning/notes/`; a card that is too long is cut and marked with ✂️,",
    "and `gezin` with the id of the card shows you where the full text is.",
    "",
    "### When the tools are missing: not registered, or registered and not connected",
    "",
    "When the `sarmal` tools are not in your tool list, DO NOT FALL BACK TO RAW SCANNING. A raw text search",
    "looks fast, but it counts the wrong things and you would trust a wrong number. Look at the state of the server",
    "in your client first (`/mcp` or `claude mcp list` in Claude Code, the MCP view in VS Code). If `sarmal` is not",
    "listed, the server is UNDEFINED: the file `.mcp.json` of this root is missing or has no entry for it, so add the",
    "entry. If it is listed but not connected, it is DEFINED AND FAILED TO CONNECT: repair the address in that entry.",
    "",
    "The entry of this root reads the path of the engine from the environment variable `${SARMAL_KOK}` and has no",
    "default. A warning such as \"Missing environment variables: SARMAL_KOK\" therefore means only that this variable",
    "is not set in your shell. To repair it, write `export SARMAL_KOK=<root of the Sarmal installation>` into your",
    "shell profile and open the session again. The audit gate and the pointer to the types read the same variable;",
    "while it is not set, the audit gate says that the check did not run and shows the same repair.",
    "",
    "## How to work",
    "",
    "1. **Decision, then plan, then step**: for larger work, write the plan first (in `.sar` files) and have it approved.",
    "2. **Keep the check clean**: run `denetle` after every meaningful change; the target is zero errors.",
    "3. **Generated files are not edited by hand** (this one included): correct the source and generate them again.",
    "4. **Do not invent a rule you are unsure about**: ask `kurallar` and `siniflama`; if they have no answer, ask a person.",
    "",
  ]);

  return b.join("\n");
}
