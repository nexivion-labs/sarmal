// ═══════════════════════════════════════════════════════════════════════════
// ogret.ts — 🚪 KARŞILAMA KARTI (davranış-katmanı turu · OGR-2.2 davranış katmanı)
//
//   Sarmal'la İLK KEZ karşılaşan bir ajanın/geliştiricinin tek ekranda yönünü
//   bulması: kopyalanabilir minimal geçerli dosya + tam omurga + koni alanları
//   + yaz→denetle→düzelt döngüsü. Kart KANONDAN ÜRETİLİR (YUZ-1.2: elle yazılmaz,
//   kanon değişince kart kendiliğinden değişir — bayatlamaz): plan eksenlerinin
//   anlatısı widgetTipleri.ne'den, koni alanları KONI_ALANLARI'ndan, zorunlu
//   kenar kuralları snf.zorunluKenarlar'dan gelir. SAF — diske/konsola dokunmaz;
//   CLI kabuğu (sarmal.ts `ogret`) yalnız basar.
// ═══════════════════════════════════════════════════════════════════════════

import { existsSync } from "node:fs";
import { join } from "node:path";
import { OVERLAY_EXAMPLE, type Siniflama } from "./siniflama.ts";
import { KONI_ALANLARI } from "./koni.ts";
import { MCP_ARAC_ADI } from "./mcp-metinleri.ts";   // araç adları protokol kimliğidir — anlatı onları sicilden okur
import { DOSYA_MUHRU_KUMESI, type MuhurTuru } from "./kimlik.ts";   // KPS-MHR-A01: mühür kümesi tek çözücünün yanından okunur
import { YENI_TANI_KANONU } from "./tani-sicili.ts";   // KPS-MHR-A01: MIM-3.4 tanıları sicilden okunur
import {
  dilHanesi,
  etkinCiktiDili,
  sozlukDuzYazisi,
  type CiktiDili,
} from "./cevir.ts";
import { wordFor } from "./vocabulary.ts";

/** Kopyalanabilir MİNİMAL GEÇERLİ proje — kartın kendi kendini kanıtlayan çekirdeği:
 *  test iki dosyayı diske yazar ve `denetle` ⛔0 bekler (kart yalan söyleyemez).
 *  İKİ dosya bilinçlidir (MIM-1.3 kuruluş kuralı): anadizin MİMARİYİ çizer, plan
 *  AYRI dosyada (is/plan/ rafında) büyür — tek-dosya örneği bu kuralı ihlal ederdi. */
export const MINIMAL_ANADIZIN = `-->|
## Amaç
Sarmal ile ilk proje — bu dosya mimariyi çizer, plan ayrı dosyada büyür.
## Kapsam
Bir teknoloji ilanı ve işin kitaplığı; ilk iş is/plan/faz/1_ilk_surum.sar dosyasındadır.
## Sonuç
denetle ⛔0 — kart örneği kendini kanıtlar.
|<--
Proje( kod: PRJ-ILK, ad: "ilk_proje", rejim: katı, ne: "Sarmal ile ilk proje" ) {
  Teknoloji( kod: TEK-TS, ne: "TypeScript çalışma dili" )
  // ⚠️ KİTAPLIK KADEMESİ ZORUNLUDUR (Founder hükmü 2026-09-09): dallanan her klasör
  //    bir Kitaplıktır ve raflar Kitaplıkların İÇİNDE yaşar; kökün altına çıplak Raf
  //    yazılmaz, çünkü kök ağaç büyüdükçe okunamaz bir raf listesine döner.
  //    Bir Kitaplık bölümlerini toplamak için içinde başka Kitaplıklar taşıyabilir:
  //    saran Kitaplık üst klasördür, içindeki her Kitaplık onun bir bölümüdür.
  Kitaplık( kod: KTP-IS, yol: "is/", ne: "İşin kitaplığı — planın rafı burada yaşar" ) {
    Raf( kod: RAF-PLAN, yol: "plan/", ne: "plan dosyaları rafı" )
  }
}`;

export const MINIMAL_PLAN = `Faz( kod: FAZ-MVP, ad: "İlk Sürüm Mevsimi", ne: "ilk sürüm dönemi", hedefTarih: "2026-12-31" ) {
  // ⚠️ Belge bloğu KENDİNDEN SONRAKİ düğüme bağlanır — bu belge Blok'undur, Faz'ın değil.
  //    Her Blok kendi belge bloğunu taşır (Amaç · Kapsam · Sonuç zorunludur).
  -->|
  ## Amaç
  İlk işi taşıyan çekirdek gövde — Blok, Fazın gövdesinde büyüyen işin evidir.
  ## Kapsam
  Bir teknoloji katmanı, bir departman modülü ve iki iş adımı.
  ## Sonuç
  Adımlar kapanınca gövde biter; kapanış kanıtı koşu alanına yazılır.
  |<--
  Blok( kod: BLK-CEKIRDEK, ad: "Çekirdek Gövde", ne: "çekirdek iş" ) {
    Katman( kod: KAT-ARKAYUZ, ad: "Arka Yüz", ne: "arka yüz teknolojisi", kullanır: TEK-TS ) {
      // Katman → AltKatman → Adım: Adımlar departman modüllerinde toplanır.
      AltKatman( kod: ALT-KODLAMA, ad: "Kodlama", departman: kodlama, ne: "kod yazım modülü" ) {
        Adım( kod: ADM-ILK, durum: beklemede, ne: "ilk işin amacı ve çözdüğü problem",
              görev: "yapılacak işlemler burada tam cümlelerle anlatılır",
              kabul: [ "sınanabilir bitiş koşulu burada yazılır" ] )
        Adım( kod: ADM-IKINCI, durum: beklemede, ne: "ikinci işin amacı",
              görev: "işlemler", kabul: [ "bitiş koşulu" ] )
      }
    }
  }
}`;

/** Örneğin İngilizce ikizi; aynı ağacı kurar, cümleleri de İngilizcedir. / The English twin: the same tree, English sentences. */
export const MINIMAL_ROOT_EN = `-->|
## Purpose
A first project with Sarmal: this file draws the architecture, the plan grows in its own file.
## Scope
One technology and the library of the work; the first work is in work/plan/phase/1_first_release.sar.
## Outcome
The check reports zero errors, so the example proves itself.
|<--
Project( id: PRJ-FIRST, name: "first_project", mode: strict, what: "First project with Sarmal" ) {
  Technology( id: TEC-TS, what: "TypeScript as the working language" )
  // ⚠️ THE LIBRARY LEVEL IS MANDATORY: every folder that branches is a Library and the
  //    shelves live INSIDE libraries. A bare Shelf is never written under the root, because
  //    the root would turn into an unreadable list of shelves as the tree grows.
  //    A Library may hold other Libraries as its sections: the outer Library is the
  //    parent folder, and every Library inside it is one of its parts.
  Library( id: LIB-WORK, path: "work/", what: "The library of the work; the shelf of the plan lives here" ) {
    Shelf( id: SHF-PLAN, path: "plan/", what: "shelf of the plan files" )
  }
}`;

export const MINIMAL_PLAN_EN = `Phase( id: PHS-MVP, name: "First Release Season", what: "the period of the first release", dueDate: "2026-12-31" ) {
  // ⚠️ A document block belongs to the node that FOLLOWS it: this one documents the Block, not the Phase.
  //    Every Block carries its own document (Purpose · Scope · Outcome are required).
  -->|
  ## Purpose
  The core trunk that carries the first work; a Block is the home of work that grows inside its Phase.
  ## Scope
  One technology layer, one department module and two steps of work.
  ## Outcome
  The trunk is finished when its steps are closed; the evidence is written into the last run.
  |<--
  Block( id: BLK-CORE, name: "Core Trunk", what: "core work" ) {
    Layer( id: LYR-BACKEND, name: "Backend", what: "backend technology", uses: TEC-TS ) {
      // Layer → Sublayer → Step: steps are gathered in department modules.
      Sublayer( id: SUB-CODING, name: "Coding", department: coding, what: "module for writing code" ) {
        Step( id: STP-FIRST, status: pending, what: "purpose of the first work and the problem it solves",
              task: "the operations are described here in full sentences",
              acceptance: [ "a testable end condition is written here" ] )
        Step( id: STP-SECOND, status: pending, what: "purpose of the second work",
              task: "operations", acceptance: [ "end condition" ] )
      }
    }
  }
}`;

/** Kartın iki örnek dosyası, okuyanın dilinde. / The two example files of the card, in the reader's language. */
export function minimalExample(lang: CiktiDili): ReadonlyArray<{ readonly path: string; readonly content: string }> {
  return lang === "en"
    ? [{ path: "first_project_main.sar", content: MINIMAL_ROOT_EN }, { path: "work/plan/phase/1_first_release.sar", content: MINIMAL_PLAN_EN }]
    : [{ path: "ilk_proje_anadizin.sar", content: MINIMAL_ANADIZIN }, { path: "is/plan/faz/1_ilk_surum.sar", content: MINIMAL_PLAN }];
}

// ═══════════════════════════════════════════════════════════════════════════
// 🌱 DOĞUŞ ANLATISI — BKM-DNT-A16 · Founder hükmü 2026-09-09
//
//   Ölçülmüş kök sebep şudur: beceri kartları yalnız bir Adım `geliştirmede`
//   durumundayken ateşler, dolayısıyla henüz hiçbir Adımı bulunmayan BOŞ bir
//   ağaçta hiçbir kart ateşleyemez. Doğuş anı, öğretinin ulaşamadığı tek andır
//   ve yanlış ağacın kurulduğu an tam olarak o andır. Bu yüzden öğreti burada,
//   ajanın atlayamayacağı iki kanaldan verilir: boş dizinde de koşan rehber
//   (`basla`) ve oturum açılışında kendiliğinden basılan karşılama kartı
//   (`ogret`). Metin TEK yerde yaşar ve üç çağrı yerinden okunur (YUZ-1.2);
//   elle ikizlenirse kanallardan biri sessizce bayatlar.
//
//   Araç adları kanonik sicilden (MCP_ARAC_ADI) okunur: bir araç yeniden
//   adlandırıldığında anlatı kendiliğinden tazelenir, elle bakım gerekmez.
// ═══════════════════════════════════════════════════════════════════════════
export function dogusAnlatisi(dil: CiktiDili = etkinCiktiDili()): string {
  const y = (tr: string, en: string): string => dilHanesi({ tr, en }, dil);
  const A = MCP_ARAC_ADI;
  const b: string[] = [];

  // ① NE İÇİN VARIZ — ürünün hedefi (FEL-1 · FEL-2 tezlerinin ajan yüzü).
  b.push(y(
    "🌍 NE İÇİN VARIZ — bir ağaç kurmadan önce bunu oku.",
    "🌍 WHAT IT IS FOR — read this before you build a tree.",
  ));
  b.push(y(
    "   Sarmal kod üretmez, NİYET üretir: klasör düzenini, teknoloji bağını ve işin",
    "   Sarmal does not write code, it records INTENT: the folders, the technologies and the order of",
  ));
  b.push(y(
    "   sırasını bildirimsel `.sar` dosyalarına yazar, sonra planla disk arasındaki",
    "   the work are declared in `.sar` files, and the engine measures where the plan and the disk",
  ));
  b.push(y(
    "   ayrışmayı ölçer. Hedef şudur: uzun ömürlü, az kişili, karar yoğun ve ajan",
    "   drift apart. It is made for work that lives long, with few people, many decisions and",
  ));
  b.push(y(
    "   ağırlıklı işi insan ile ajan BİRLİKTE yürütebilsin. İnsan niyeti ve onayı",
    "   a large share done by agents, so that people and agents can do it TOGETHER. The person",
  ));
  b.push(y(
    "   verir, ajan üretir, motor ikisi arasındaki farkı görünür kılar. Bu yüzden bir",
    "   gives the intent and the approval, the agent does the work, and the engine shows every gap",
  ));
  b.push(y(
    "   ağaç kurmak klasör açmak değil, bir işin kalıcı hafızasını yazmaktır.",
    "   between the two. A tree is therefore more than folders: it is the lasting memory of the work.",
  ));
  b.push("");

  // ② KADEMELİ DOĞUŞ — araç sırası kanonik sicilden okunur.
  b.push(y(
    "🪜 AĞAÇ TEK HAMLEDE DEĞİL, KADEME KADEME KURULUR — her kademe insan onayından geçer.",
    "🪜 A TREE IS BUILT LEVEL BY LEVEL, NEVER ALL AT ONCE — a person approves every level.",
  ));
  b.push(y(
    `   Sıra zorunludur ve elle yazımın yerine geçer: ① \`${A.basla}\` yazmadan önce rehberi`,
    `   Keep this order; nothing is written by hand: ① \`${A.basla}\` gives you the guide and the`,
  ));
  b.push(y(
    `   ve kademe şablonunu verir (BOŞ dizinde de koşar) · ② \`${A.dogus}\` çalışır ağacı ARAÇ`,
    `   template of a level before you write (it works in an EMPTY folder too) · ② \`${A.dogus}\` lets the`,
  ));
  b.push(y(
    `   olarak doğurur · ③ \`${A.iskelet}\` ilandaki eksik yapıyı diske indirir · ④ her \`.sar\``,
    `   TOOL create a working tree · ③ \`${A.iskelet}\` creates what is declared but still missing on the`,
  ));
  b.push(y(
    `   yazımından sonra \`${A.denetleProje}\` koşar ve çıktısı OKUNMADAN sonraki kademeye geçilmez.`,
    `   disk · ④ run \`${A.denetleProje}\` after every change to a \`.sar\` file, and READ its answer before you go on.`,
  ));
  b.push(y(
    "   Kademeler ayrı onay duraklarıdır ve şu sırayla açılır: kapsayıcı tipi seçimi →",
    "   The levels are approved one by one, in this order: the kind of container →",
  ));
  b.push(y(
    "   Teknoloji ile Takım ilanı → Kitaplık ve Raf mimarisi → plan ekseni (② bölümündeki",
    "   Technology and Team → the architecture of Library and Shelf → the plan (the chain in",
  ));
  b.push(y(
    "   zincir). Üst kademe onaylanmadan alt kademe yazılmaz; bir kademe atlanıp doğrudan",
    "   section ②). No level is written before the one above it is approved, and no level is",
  ));
  b.push(y(
    "   altındaki açılmaz. Giriş ilanı MİMARİYİ çizer, plan AYRI dosyada büyür ve zaman",
    "   skipped. The root file draws the ARCHITECTURE, the plan grows in SEPARATE files, and the",
  ));
  b.push(y(
    "   ekseni (Faz) giriş ilanına HİÇ yazılmaz (bekçi: anadizin-plan-karışması).",
    "   time axis (Phase) is NEVER written into the root file.",
  ));
  b.push("");

  // ③ DİYALOG DİSİPLİNİ — planlama yavaştır.
  b.push(y(
    "💬 PLANLAMA YAVAŞTIR: ÖNCE KONUŞ, SONRA YAZ.",
    "💬 PLANNING IS SLOW: TALK FIRST, WRITE AFTERWARDS.",
  ));
  b.push(y(
    "   Bir ağaç kurmadan önce mimariyi KONUŞ. Önce yalnız giriş ilanını çıkar ve",
    "   Discuss the architecture before you build a tree. Write only the root file first",
  ));
  b.push(y(
    "   onaylat; plan dosyasını ancak ilan onaylandıktan sonra aç. Her kademede somut",
    "   and have it approved; open the plan file only after that. At every level offer",
  ));
  b.push(y(
    "   seçenekler sun, her seçeneği tek cümleyle tanımla ve seçimi kullanıcıya bırak —",
    "   concrete options, explain each of them in one sentence and leave the choice to the user; do",
  ));
  b.push(y(
    `   kendi başına tahmin etme. Belirsizlik gördüğünde varsayım değil SORU üret; bu`,
    `   not guess. When something is unclear, ask a QUESTION instead of making an assumption; the`,
  ));
  b.push(y(
    `   disiplinin ayrıntılı yüzü \`${A.ogret} { konu: "niyet-diyalogu" }\` kartındadır.`,
    `   details are in the card \`${A.ogret} { konu: "niyet-diyalogu" }\`.`,
  ));
  b.push(y(
    "   🚫 ÖLÇÜLMÜŞ ANTİ-DESENLER — beşi de gerçek koşumlarda kaydedildi:",
    "   🚫 FIVE MISTAKES — all of them happened in real runs:",
  ));
  b.push(y(
    "     • boş dizinde ağacı ELLE yazmak ve doğuş araçlarını hiç çağırmamak;",
    `     • writing the tree by hand in an empty folder without ever calling \`${A.basla}\` and \`${A.dogus}\`;`,
  ));
  b.push(y(
    `     • şema aracını rehber yerine kullanmak — \`${A.siniflama}\` neyin İZİNLİ olduğunu`,
    `     • using the tool for types as a guide — \`${A.siniflama}\` says what is ALLOWED, the guide of`,
  ));
  b.push(y(
    `       söyler, düzen ise neyin DOĞRU olduğunu; düzen ÖNCE okunur;`,
    `       \`${A.basla}\` says what is RIGHT; read the guide FIRST;`,
  ));
  b.push(y(
    "     • bir kademeyi atlayıp doğrudan alt kademeyi açmak;",
    "     • skipping a level;",
  ));
  b.push(y(
    "     • zaman eksenini (Faz) giriş ilanına yazmak;",
    "     • writing the time axis (Phase) into the root file;",
  ));
  b.push(y(
    "     • üretilen dosyayı denetlemeden teslim etmek.",
    "     • handing over a file without checking it.",
  ));
  b.push("");
  // ④ DOSYA MÜHÜRLERİ (KPS-MHR-A01 · MIM-3.4 · OGR-3): doğuş anı, ajanın bir
  //    dosyayı "eski" diye yeniden adlandırmaya ya da silmeye en yatkın olduğu
  //    andır; canlı kaynaktan ayırmanın tek meşru yolu burada öğretilir.
  b.push(...dosyaMuhruOgretisi(dil));
  return b.join("\n");
}

/** Mühür türünün davranış cümlesi — iki dilde tek yerde yazılır. */
const MUHUR_DAVRANISI: Readonly<Record<MuhurTuru, { tr: string; en: string }>> = {
  "arşiv": {
    tr: "işi bitmiş, dondurulmuş tarih; motor okumaz, dosya graf, kod dizini, karne ve açık iş gündemi dışında kalır",
    en: "finished work, frozen; the engine does not read the file, and it stays out of the graph, the id index, the scorecard and the list of open work",
  },
  "eğitim": {
    tr: "öğretim malzemesi; okunur ve sözleşmelerine göre doğrulanır, fakat karneye ve yürütme gündemine sayılmaz",
    en: "teaching material; the file is read and checked, but it does not count in the scorecard or in the list of open work",
  },
  "sonra": {
    tr: "sonraya bırakılmış iş; içerik okunmaz, dosya bekleme süresiyle birlikte Hatırlatıcılar yüzeyinde görünür kalır",
    en: "work for later; the content is not read, and the file stays visible in the Reminders view together with the time it has been waiting",
  },
};

/**
 * 📛 DOSYA MÜHRÜ ÖĞRETİSİ (KPS-MHR-A01 · OGR-3). Karşılama kartı, doğuş rehberi
 * ve doğan projenin ajan bağlamı bu tek üreticiden okur (YUZ-1.2). Etiketler
 * mühür kümesinden, tanı kimlikleri ve düzeyleri tanı sicilinden gelir; bağlayıcı
 * metin kanonda kalır ve kart onu yinelemez, adresini verir (`kurallar mim`).
 */
export function dosyaMuhruOgretisi(dil: CiktiDili = etkinCiktiDili()): string[] {
  const y = (tr: string, en: string): string => dilHanesi({ tr, en }, dil);
  const b: string[] = [];
  b.push(y(
    "📛 DOSYA MÜHÜRLERİ — bir `.sar` dosyasını canlı kaynaktan ayırmanın tek meşru yolu (kanon: MIM-3.4 · `kurallar mim`).",
    "📛 FILE SEALS — the only allowed way to take a `.sar` file out of the live source (rule MIM-3.4).",
  ));
  b.push(y(
    "   Mühür dosya ADININ başına yazılır: `@ETİKET@_ad.sar`. Etiket büyük ASCII harfleriyle yazılır ve mührü izleyen ad küçük harfle sürer. Dosyayı silme, taşıma ya da adına \"eski\" ekleme; mühürle.",
    "   The seal stands at the START of the file NAME: `@TAG@_name.sar`. The tag is written in capital letters (A to Z), and the name after it goes on in small letters. Do not delete or move the file and do not call it \"old\"; seal it.",
  ));
  for (const [etiket, tur] of DOSYA_MUHRU_KUMESI) {
    // İm `▸` seçildi: `•` imi bu anlatıda ölçülmüş anti-desenlere ayrılmıştır ve nöbet onları sayar.
    b.push(`     ▸ \`@${wordFor(etiket, "fileSeal", dil)}@_\` — ${dil === "tr" ? MUHUR_DAVRANISI[tur].tr : MUHUR_DAVRANISI[tur].en}`);
  }
  // KPS-MHR-A02 (OGR-3): klasör mührü aynı üreticiden öğretilir; karşılama kartı,
  // doğuş rehberi ve ajan bağlam paketi bu cümleyi tek kaynaktan alır.
  b.push(y(
    "   Aynı mühür bir KLASÖRÜN adının başına da yazılabilir ve klasörün bütün içeriğini kapsar: `arsiv/@ARSIV@_eski/`. Arşiv ya da sonra mühürlü klasörün içine motor inmez ve içindeki Proje kökü kardeş kök sayılmaz; eğitim mühürlü klasör okunur fakat karneye sayılmaz. Bitmiş bir projeyi arşive almak için içindeki dosyaları tek tek yeniden adlandırma, klasörünü mühürle.",
    "   The same seal can stand at the start of a FOLDER name and then covers everything in it: `archive/@ARCHIVE@_old/`. The engine does not look into a folder that is sealed as archive or for later, and a Project in there does not count as another root; a folder sealed as teaching material is read but does not count in the scorecard. To archive a finished project, seal its folder instead of renaming its files one by one.",
  ));
  const tanilar = YENI_TANI_KANONU.filter((t) => t.madde === "MIM-3.4").map((t) => `\`${wordFor(t.kod, "diagnostic", dil)}\` (${wordFor(t.kademe, "value", dil, "düzey")})`).join(" · ");
  b.push(y(
    `   Küme kapalıdır. Mühür sessiz değildir: her denetim mühürlü dosyayı türüyle ve adıyla listeler ve biçime uymayan adı uyarır — ${tanilar}.`,
    `   There are no other seals. A seal is never silent: every check lists the sealed files by kind and name and warns about a seal with a wrong form — ${tanilar}.`,
  ));
  b.push(y(
    "   Mühür bir bulguyu susturmak için kullanılamaz ve ebedî kural taşıyan dosya arşiv mührü alamaz (`ebedi-ihlal`).",
    `   A seal is no way to silence a finding, and a file with an immutable rule cannot be sealed as archive (\`${wordFor("ebedi-ihlal", "diagnostic", "en")}\`).`,
  ));
  return b;
}

/** Örtü dosyasının tam ve çalışan örneği. / A complete overlay file that works as it is. */
export const overlayExample = (lang: CiktiDili): string => OVERLAY_EXAMPLE[lang];

/** Karşılama kartını kanondan derler (saf). Tek iskelet, iki düzyazı hanesi. */
export function ogretKarti(snf: Siniflama, dil: CiktiDili = etkinCiktiDili()): string {
  const y = (tr: string, en: string): string => dilHanesi({ tr, en }, dil);
  // İki dil hükmü (2026-12-26): kart okuyanın dilindeki sözcükleri öğretir; İngilizce eşit bir yazımdır.
  // The bilingual rule: the card teaches the words of the reader's language; English is an equal spelling.
  const ne = new Map(snf.widgetTipleri.map((t) => [t.ad, t.ne]));
  const tipNe = (ad: string, yedek: string): string =>
    sozlukDuzYazisi("widgetNe", ad, ne.get(ad) ?? yedek, dil, "ceviri");
  const type = (name: string): string => wordFor(name, "type", dil);
  const b: string[] = [];

  b.push(y(
    "🚪 SARMAL KARŞILAMA KARTI — bu kart kanondan üretilir, bu yüzden bayatlamaz",
    "🚪 WELCOME — this card is generated from the canon, so it is always up to date",
  ));
  b.push("");
  b.push(y(
    "Sarmal, klasör/dosya hiyerarşisini ve kurallarını bildirimsel `.sar` dosyalarıyla",
    "Sarmal keeps the folders, the rules and the plan of a project in `.sar` files. It does not",
  ));
  b.push(y(
    "tanımlar; kod üretmez, NİYET üretir — motor plan↔disk driftini denetler.",
    "write code, it records INTENT, and the engine checks whether the plan and the disk still agree.",
  ));
  // Eşit yazım bir kez söylenir. / The equal spelling is said once.
  if (dil === "en") b.push(
    "The language has two equal spellings, English and Turkish; both build the same tree. This card teaches",
    "the English one. A file keeps its own language and a project keeps its folder names: where the words and",
    "folders are Turkish, go on with the Turkish ones.",
  );
  b.push("");
  // 🌱 DOĞUŞ ANLATISI (BKM-DNT-A16): kartın en ağır bölümü buradadır, çünkü boş bir
  //    dizinde ajanın GÖRDÜĞÜ İLK ŞEY bu karttır ve hiçbir beceri kartı o anda
  //    ateşleyemez. Metin `basla` rehberiyle AYNI üreticiden gelir (YUZ-1.2).
  b.push(dogusAnlatisi(dil));
  b.push("");
  b.push(y(
    "① KOPYALA-BAŞLA — iki dosya: anadizin MİMARİYİ çizer, plan AYRI dosyada büyür;",
    "① COPY AND START — two files: the root file draws the ARCHITECTURE; the plan grows in a SEPARATE file;",
  ));
  b.push(y(
    "   kaydedilip `sarmal denetle .` koşulunca ⛔0 geçer:",
    "   save them, run `sarmal check .`, and the check reports zero errors:",
  ));
  b.push("");
  for (const file of minimalExample(dil)) b.push(`─── ${file.path} ───`, file.content, "");
  b.push(y(
    "② PLAN EKSENLERİ VE DEPARTMAN (katı rejimde Faz → Blok → Katman → AltKatman → Adım):",
    "② THE FOUR AXES AND THE DEPARTMENT (in strict mode: Phase → Block → Layer → Sublayer → Step):",
  ));
  b.push(`   🌀 ${type("Faz")} — ${tipNe("Faz", "ZAMAN")}`);
  b.push(`   🪵 ${type("Blok")} — ${tipNe("Blok", "İŞ")}`);
  b.push(`   🌿 ${type("Katman")} — ${tipNe("Katman", "TEKNOLOJİ")}`);
  b.push(`   🍃 ${type("Adım")} — ${tipNe("Adım", "AKIŞ")}`);
  // DEPARTMAN EKSENİ — kapalı küme + kaçış kapısı (TIP-2.5 katkılı örtü).
  // Ölçülmüş boşluk (2026-07-28): bu mekanizma iki öğretim yüzeyinde de SIFIR kez
  // geçiyordu ve depoda tek bir ortu.json yoktu. Sonucu sessiz yalan beyandı: işi
  // beşliye girmeyen bir kullanıcı `departman: kodlama` yazıyor, motor bunu
  // yakalayamıyor ve kapı ⛔0/⚠0 dönüyor. Kapı yeşil, veri yalan.
  const departmanlar = snf.semalar?.["AltKatman"]?.enum?.["departman"] ?? [];
  if (departmanlar.length) {
    const altSimge = snf.tipSimgeleri?.["AltKatman"] ?? "🌾";
    const degerler = departmanlar.map((value) => wordFor(value, "value", dil, "departman"));
    b.push(y(
      `   ${altSimge} AltKatman — DEPARTMAN ekseni: her AltKatman çekirdek kümeden tam olarak`,
      `   ${altSimge} Sublayer — the DEPARTMENT: every Sublayer names exactly one`,
    ));
    b.push(y(
      `   birini \`departman:\` alanıyla taşır (${degerler.join(" · ")}).`,
      `   of these values in its field \`department:\` (${degerler.join(" · ")}).`,
    ));
    b.push(y(
      "   İşin bu kümeye GİRMİYORSA yanlış etiket yazma: motor yanlış etiketi yakalayamaz,",
      "   If the work fits NONE of them, do not write a false label: the engine cannot see that it is false,",
    ));
    b.push(y(
      "   kapı yeşil kalır ve planın sessizce yalan söyler. Doğru yol KATKILI ÖRTÜDÜR",
      "   the check stays green, and the plan is wrong without anybody noticing. ADD YOUR OWN VALUE in an",
    ));
    b.push(y(
      "   (TIP-2.5): ÇalışmaAlanı kökünde `oz/siniflama/ortu.json` dosyasına kendi",
      "   overlay file, `core/taxonomy/overlay.json` at the root of the Workspace or of the Project (rule TIP-2.5):",
    ));
    // Dosyanın şekli yazılmadığında ajan tahmin ediyordu. / Without the shape of the file an agent had to guess it.
    if (dil === "en") b.push(`      ${overlayExample("en")}`);
    b.push(y(
      "   değerini EKLERSİN; taban küme silinmez ya da yeniden adlandırılmaz, örtü",
      "   The built-in values stay as they are; the overlay only adds to them.",
    ));
    b.push(y(
      "   yalnız birleşim yapar. Örtü yukarı doğru aranır — kökte bir kez yazarsan",
      "   The engine looks for the file upwards from every project: written once at the root, all projects",
    ));
    b.push(y(
      "   altındaki bütün projeler miras alır.",
      "   below it inherit the value.",
    ));
    if (dil === "tr") b.push(`      ${overlayExample("tr")}`);
    b.push(y(
      "   Kendi değerine İngilizce yazım vermek için aynı dosyaya bir `en` haritası yaz: `\"en\": { \"departman\": { \"saha\": \"fieldwork\" } }`.",
      "   To give your own value a spelling in both languages, add an `en` map to the same file: `\"en\": { \"department\": { \"saha\": \"fieldwork\" } }`.",
    ));
  }
  b.push(y(
    "   🕰️ Zaman bağı: tarih GÜÇLÜ TAVSİYEDİR — hedefTarih verirsen",
    "   🕰️ Dates: a date is STRONGLY RECOMMENDED. When a Phase has a `dueDate` (`\"YYYY-MM-DD\"`, or",
  ));
  b.push(y(
    "   (\"YYYY-AA-GG\" ya da ay hassasiyetiyle \"YYYY-AA\") tarihi geçtiği hâlde açık Adımı",
    "   `\"YYYY-MM\"` when the day is not known), the engine reports it once the date has passed and",
  ));
  b.push(y(
    "   kalan Fazı motor bildirir; vermezsen Faz yine açılır ve hiçbir iş kesilmez.",
    "   Steps are still open. Without a date the Phase opens all the same.",
  ));
  b.push(y(
    "   Her Faz is/plan/faz/ altında sıra önekli kendi dosyasında yaşar ve Bloklar Faz",
    "   Every Phase lives in its own numbered file under work/plan/phase/, and its Blocks are written in",
  ));
  b.push(y(
    "   gövdesine sarılır (MIM-1.2); Fazsız Blok hatadır, bekleyen iş de bir Faza bağlanır.",
    "   its body (MIM-1.2). A Block without a Phase is an error; work that is still waiting belongs to a Phase too.",
  ));
  b.push("");
  b.push(y(
    "③ KONİ ALANLARI (Adım'ın zengin alanları — orkestratör buradan prompt üretir):",
    "③ THE CONTEXT OF A STEP (its cone — the briefing for an agent is built from these fields):",
  ));
  const koniAlanlari = KONI_ALANLARI.map((name) => wordFor(name, "field", dil));
  b.push(y(
    `   ${koniAlanlari.join(" · ")} (+ kapanışta \`üretir:\` meyve kenarı)`,
    `   ${koniAlanlari.join(" · ")} (+ \`produces:\` when the Step is finished)`,
  ));
  b.push(y(
    "   `geliştirmede` Adım koni-dolu olmalı ve `bağımlı:` alanı zorunludur; kademe atlamak yasaktır:",
    "   A Step that is `in-progress` needs its context, and `dependsOn:` is required. Do not skip a stage:",
  ));
  b.push(y(
    "   beklemede → geliştirmede → tamamlandı.",
    "   pending → in-progress → done.",
  ));
  b.push("");

  // ④ Zorunlu kenarlar — KANONDAN (yeni kural eklenince kart kendiliğinden güncellenir).
  const zk = Object.entries(snf.zorunluKenarlar ?? {});
  if (zk.length) {
    b.push(y(
      "④ ZORUNLU KENARLAR (kanon zorunluKenarlar — motor bu tanılarla denetler):",
      "④ REQUIRED FIELDS (from the canon — the engine reports a missing one with this diagnostic):",
    ));
    for (const [tip, kurallar] of zk) {
      const gorunenTip = type(tip);
      for (const k of kurallar) {
        const grup = k.grup.map((name) => wordFor(name, "field", dil));
        b.push(`   ${gorunenTip} → ${grup.join("|")} (${y("tanı", "diagnostic")}: ${wordFor(k.tanı, "diagnostic", dil)})`);
      }
    }
    b.push("");
  }

  b.push(y(
    "⚖️ DAYANAK KENARI: bir Kural hangi karardan doğduğunu `dayanak: [ YAS-2 ]`",
    "⚖️ THE BASIS OF A RULE: a Rule names the decision it comes from with `basedOn: [ DEC-… ]`. The",
  ));
  b.push(y(
    "   ile söyler — hedef KARAR düğümüdür (başka tip uyarılır), revize/tarihçe karara",
    "   target is a Decision (the engine warns about any other type). Do not name a decision that has",
  ));
  b.push(y(
    "   yaslanılmaz (yürürlük halefte); graf/gezin bu kenarı iki yönde izler.",
    "   been replaced; name the one in force. `graf` and `gezin` follow this edge in both directions.",
  ));
  b.push("");
  b.push(y(
    "⑤ DÖNGÜ: yaz → `sarmal denetle .` → tanıların önerisini uygula → yeniden denetle.",
    "⑤ THE LOOP: write → `sarmal check .` → follow the advice of the diagnostics → check again.",
  ));
  b.push(y(
    "   Hedef ⛔0. Derinlik: MCP araçları `kurallar` ve `siniflama { tip: \"Adım\" }`.",
    "   The target is zero errors. Go deeper with the MCP tools `kurallar` and `siniflama { tip: \"Step\" }`.",
  ));
  b.push("");
  // 🚦 Koni kapısı (davranış-katmanı turu): karşılama kartı bugüne kadar `sef` aracını hiç
  // tanıtmıyordu; mekanizma çalışıyor fakat ajana varlığı söylenmiyordu. Tanıtım
  // liste maddesi değildir — aracın NE ZAMAN çağrılacağını söyler.
  b.push(y(
    "🚦 BİR ADIMI İŞLEMEYE BAŞLAMADAN ÖNCE `sef` ARACINI ÇAĞIR. Adımın konisini, kritik",
    "🚦 BEFORE YOU WORK ON A STEP, CALL THE TOOL `sef`. It gives you the context of the Step,",
  ));
  b.push(y(
    "   kısıtlarını ve o Adımda ateşleyen beceri kartlarını hazır bir prompt olarak sana",
    "   its limits and the skill cards that apply to it, as one ready prompt;",
  ));
  b.push(y(
    "   bu araç verir; bağlamı elle toplamaya çalışma. Beceri kartları `ogreti/ogrenme/` rafında",
    "   do not collect the context by hand. Skill cards live on the shelf `learning/notes/`, and `sef`",
  ));
  b.push(y(
    "   yaşar ve `sef` bunları kendiliğinden enjekte eder; bir kart bütçe payına sığmayıp",
    "   adds them by itself. When a card is too long, it is cut and marked",
  ));
  b.push(y(
    "   ✂️ damgasıyla kırpıldıysa tam metnini `sarmal gezin <KART-KODU>` ile açarsın.",
    "   with ✂️; `sarmal find <CARD-ID>` shows you the file with the full text.",
  ));
  // Bu ipucu yalnız Sarmal'ın kendi deposunda işe yarar. / This hint is only of use in Sarmal's own repository.
  if (["", "..", "../.."].some((up) => existsSync(join(process.cwd(), up, "oz", "kayit", "asistan_kontrolcu.sar")))) {
  b.push(y(
    "   Kontrolcü asistanın anayasası, kuralları ve Etmen tanımı `oz/kayit/asistan_kontrolcu.sar`",
    "   Only when you work in Sarmal's own repository: the rules of the assistant there are in",
  ));
  b.push(y(
    "   dosyasındadır; bu depoda çalışıyorsan işe oradan başlarsın.",
    "   `oz/kayit/asistan_kontrolcu.sar`; start with that file.",
  ));
  }
  b.push("");
  // 🤖 Asistan Protokolü (ADM-STD-OGRET-PROTOKOL · STR-3.2 ④): her yürütücü
  // oturumu aynı beş yönergeyle açar. Beş maddeyi aşma; kart kanondan üretilir.
  b.push(y(
    "🤖 ASİSTAN PROTOKOLÜ (yürütücüden bağımsız açılış):",
    "🤖 HOW EVERY ASSISTANT STARTS (whichever program it runs in):",
  ));
  b.push(y(
    "   ① İKİ VARLIK: önce hangi varlıkta çalıştığını söyle; denetimi O varlığa",
    "   ① ONE PROJECT AT A TIME: say which project you are working in, run the check against THAT",
  ));
  b.push(y(
    "     koş ve raporda varlığı adıyla an — tek varlığın sonucunu toplam gibi sunma.",
    "     project and name it in your report; never present the result of one project as the total.",
  ));
  b.push(y(
    "   ② MCP-ÖNCE: şema/tip/desen öğrenimi siniflama · kavram · gezin araçlarından;",
    "   ② ASK THE TOOLS FIRST: learn types, concepts and ids from `siniflama` · `kavram` · `gezin`,",
  ));
  b.push(y(
    "     örnek dosyayı ham okuma (bayat olabilir — kanon canlı kaynaktır).",
    "     not from an example file; it may be out of date, the canon never is.",
  ));
  b.push(y(
    "   ③ KARAR→PLAN: kilitli karar plana iner — uygulama isteyen kararı",
    "   ③ FIRST THE DECISION, THEN THE WORK: an approved decision goes into the plan. Do not leave one that",
  ));
  b.push(y(
    "     plansız bırakma; bekliyor kararı UYGULAMA (önce Founder kilidi).",
    "     needs work without a plan, and DO NOT carry out a decision that is still only proposed.",
  ));
  b.push(y(
    "   ④ DURUM AKIŞI: beklemede → geliştirmede → tamamlandı; kademe atlamak yasaktır,",
    "   ④ STATUS FLOW: pending → in-progress → done;",
  ));
  b.push(y(
    "     kapanış koşu kanıtı + üretir meyvesi ister.",
    "     skip no stage, and finish only with the evidence of the run and with what the Step `produces`.",
  ));
  b.push(y(
    "   ⑤ TEK FORMAT: içerik yalnız .sar'da yaşar, .md yalnız işaretçidir —",
    "   ⑤ ONE FORMAT: content lives only in `.sar` files; a `.md` file only points to it.",
  ));
  b.push(y(
    "     içerik biriktirme, kaynağı güncelle.",
    "     Do not collect content there; change the source.",
  ));
  return b.join("\n");
}
