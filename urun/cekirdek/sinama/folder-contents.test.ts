// ═══════════════════════════════════════════════════════════════════════════
// folder-contents.test.ts — 🗄️ IKD-BIN-A11 · Klasörün İçeriğinin Grafta Kenar Olması (ORK-2.2)
//
//   🇹🇷 Ölçülmüş kusur (2027-01-01): on üç kararı sekiz dosyada taşıyan bir karar
//      rafı kök olarak sorulduğunda alt graf yalnız rafı ve atalarını döndürüyordu.
//      Rafa yazılan içerme kenarı denetleniyor fakat grafa inmiyordu; rafın
//      klasöründeki dosyalar da rafa kendiliğinden bağlanmıyordu.
//      Nöbetler bağın KURULDUĞU yeri (klasörün dosyaları, yazılı kenarın hedefi) ve
//      KURULMADIĞI yeri (başka projenin dosyaları, ilan dosyasının kendi düğümleri,
//      iç içe yazılmış düğüm) birlikte ölçer.
//   🇬🇧 A measured defect (2027-01-01): a decision shelf that keeps thirteen decisions
//      in eight files returned only itself and its ancestors as a subgraph. These
//      guards measure where the link IS made and where it is NOT.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from "node:test";
import assert from "node:assert/strict";
import { belirtecle } from "../src/belirtec.ts";
import { ayristir } from "../src/ayristirici.ts";
import type { Program } from "../src/sozdizim.ts";
import { dagKur, karneOzeti } from "../src/dag.ts";
import { grafCikar, grafJson, grafOzetYuzu, grafYuz } from "../src/graf.ts";

function parse(sources: Record<string, string>): Map<string, Program> {
  return new Map(Object.entries(sources).map(([file, source]) => [file, ayristir(belirtecle(source))]));
}

const ROOT_FILE = `
Proje( kod: PRJ-YON, ad: "Yönetim", rejim: katı ) {
  Teknoloji( kod: TEK-YON, ad: "Yönetim tekniği" )
  Kitaplık( kod: KTP-YASA, yol: "yasa/", ne: "Yasanın kitaplığı." ) {
    Raf( kod: RAF-KARAR, yol: "kararlar/", içerir: [ KRR-DIS ], ne: "Kararlar." )
    Raf( kod: RAF-BOS, yol: "bos/", ne: "Boş raf." )
  }
}`;

/** 🇹🇷 Bir yönetim projesi: karar rafı üç dosya taşır, bir karar rafın dışında yaşar. / 🇬🇧 A management project. */
function building(extra: Record<string, string> = {}): Map<string, Program> {
  return parse({
    "yonetim/yonetim_anadizin.sar": ROOT_FILE,
    "yonetim/yasa/kararlar/git.sar": `Karar( kod: KRR-GIT, ad: "Git Düzeni", ne: "Git'in kullanımı." )`,
    "yonetim/yasa/kararlar/teknoloji.sar": `
Karar( kod: KRR-MIMARI, ad: "Mimarinin İlkeleri", ne: "Mimari." )
Karar( kod: KRR-VERITABANI, ne: "🗃️ Veritabanı seçimi: ilişkisel bir veritabanı kullanılır." )`,
    "yonetim/yasa/kararlar/kadro.sar": `Mekanizma( kod: MEK-KADRO, ad: "Kadro Düzeni", ne: "Kadro." ) { Karar( kod: KRR-KADRO, ad: "Rollerin Modelleri", ne: "Roller." ) }`,
    "yonetim/notlar/dis.sar": `Karar( kod: KRR-DIS, ad: "Rafın Dışındaki Karar", ne: "Dışarıda yaşar." )`,
    ...extra,
  });
}

const codes = (g: { düğümler: Array<{ kod: string }> }): string[] => g.düğümler.map((d) => d.kod);

// ── ① Bağın KURULDUĞU yer ────────────────────────────────────────────────────

test("IKD-BIN-A11 · klasörün dosyasında kök düzeyinde tanımlı düğüm o klasöre bağlanır", () => {
  const dag = dagKur(building());
  assert.equal(dag.dugumler.get("KRR-GIT")!.klasör, "RAF-KARAR");
  assert.equal(dag.dugumler.get("KRR-MIMARI")!.klasör, "RAF-KARAR");
  assert.equal(dag.dugumler.get("MEK-KADRO")!.klasör, "RAF-KARAR");
  assert.equal(dag.dugumler.get("RAF-KARAR")!.klasörYolu, "yonetim/yasa/kararlar/");
});

test("IKD-BIN-A11 · yazılı içerme kenarı grafa iner ve yürütme sırası kurmaz", () => {
  const dag = dagKur(building());
  assert.deepEqual(dag.dugumler.get("RAF-KARAR")!.içeriyor, ["KRR-DIS"]);
  assert.deepEqual(dag.dugumler.get("KRR-DIS")!.içerenler, ["RAF-KARAR"]);
  assert.equal(dag.dugumler.get("KRR-DIS")!.klasör, undefined, "ilan edilmemiş klasördeki dosya klasöre bağlanmaz");
  for (const d of dag.dugumler.values()) {
    assert.deepEqual(d.oncekiler, [], `${d.kod} öncül kazanmamalı`);
    assert.deepEqual(d.sonrakiler, [], `${d.kod} ardıl kazanmamalı`);
  }
  assert.deepEqual(dag.kopuk, []);
});

test("IKD-BIN-A11 · kökü raf olan alt graf içeriğini, kökü karar olan alt graf rafını taşır", () => {
  const dag = dagKur(building());
  const shelf = codes(grafCikar(dag, "RAF-KARAR")!);
  for (const kod of ["KRR-GIT", "KRR-MIMARI", "KRR-VERITABANI", "MEK-KADRO", "KRR-KADRO", "KRR-DIS", "KTP-YASA", "PRJ-YON"]) {
    assert.ok(shelf.includes(kod), `${kod} raf kökünün alt grafında olmalı`);
  }
  assert.ok(!shelf.includes("RAF-BOS"), "kardeş raf içerik değildir");
  const decision = codes(grafCikar(dag, "KRR-GIT")!);
  assert.deepEqual(decision, ["KRR-GIT", "KTP-YASA", "PRJ-YON", "RAF-KARAR"]);
  const library = codes(grafCikar(dag, "KTP-YASA")!);
  assert.ok(library.includes("KRR-VERITABANI"), "kitaplık kökü raflarının içeriğini de taşır");
});

test("IKD-BIN-A11 · alt grafın dökümü klasörü dosya dosya ve düğümleri adıyla verir", () => {
  const g = grafCikar(dagKur(building()), "RAF-KARAR")!;
  assert.deepEqual(g.klasörler, [{
    kod: "RAF-KARAR", tip: "Raf", yol: "yonetim/yasa/kararlar/",
    dosyalar: [
      { dosya: "yonetim/notlar/dis.sar", düğümler: [{ kod: "KRR-DIS", tip: "Karar", ad: "Rafın Dışındaki Karar" }] },
      { dosya: "yonetim/yasa/kararlar/git.sar", düğümler: [{ kod: "KRR-GIT", tip: "Karar", ad: "Git Düzeni" }] },
      { dosya: "yonetim/yasa/kararlar/kadro.sar", düğümler: [{ kod: "MEK-KADRO", tip: "Mekanizma", ad: "Kadro Düzeni" }] },
      { dosya: "yonetim/yasa/kararlar/teknoloji.sar", düğümler: [
        { kod: "KRR-MIMARI", tip: "Karar", ad: "Mimarinin İlkeleri" },
        { kod: "KRR-VERITABANI", tip: "Karar", ad: "Veritabanı seçimi" },
      ] },
    ],
  }]);
  const g2 = grafCikar(dagKur(building()), "KRR-GIT")!;
  assert.equal(g2.düğümler.find((d) => d.kod === "KRR-GIT")!.klasör, "RAF-KARAR");
});

test("IKD-BIN-A11 · özet klasöre bağlı düğümü kök kademesinde saymaz ve klasörü sayılarıyla gösterir", () => {
  const summary = grafOzetYuzu(grafCikar(dagKur(building()))!);
  const rootTier = summary.slice(summary.indexOf("🌱"), summary.indexOf("🗄️"));
  assert.match(rootTier, /PRJ-YON \[Proje\]/);
  assert.doesNotMatch(rootTier, /KRR-GIT|KRR-DIS|MEK-KADRO/);
  assert.match(summary, /🗄️ KLASÖRLER/);
  assert.match(summary, /RAF-KARAR \[Raf\] — yonetim\/yasa\/kararlar\/ · 4 dosya · 5 düğüm/);
  assert.doesNotMatch(summary, /RAF-BOS \[Raf\] —/, "boş klasör dökümde anılmaz");
  const english = grafOzetYuzu(grafCikar(dagKur(building()))!, undefined, "en", "en");
  assert.match(english, /🗄️ FOLDERS/);
  assert.match(english, /RAF-KARAR \[Shelf\] — yonetim\/yasa\/kararlar\/ · 4 files · 5 nodes/);
});

test("IKD-BIN-A11 · İngilizce graf yeni alanları İngilizce anahtarla verir; köksüz tam döküm klasör bölümünü taşımaz", () => {
  const dag = dagKur(building());
  const english = grafJson(grafCikar(dag, "RAF-KARAR")!, "en");
  assert.match(english, /"folder": "RAF-KARAR"/);
  assert.match(english, /"folders": \[/);
  assert.match(english, /"contains": \[\s*"KRR-DIS"/);
  assert.match(english, /"containedBy": \[\s*"RAF-KARAR"/);
  assert.match(english, /"path": "yonetim\/yasa\/kararlar\/"/);
  assert.match(english, /"name": "Git Düzeni"/);
  const full = grafYuz(dag)!;
  assert.doesNotMatch(full, /"klasörler"/);
  assert.match(full, /"klasör": "RAF-KARAR"/);
});

// ── ② Bağın KURULMADIĞI yer ──────────────────────────────────────────────────

test("IKD-BIN-A11 · iç içe yazılmış düğümün bağı kapsayanıdır, klasör almaz", () => {
  const d = dagKur(building()).dugumler.get("KRR-KADRO")!;
  assert.equal(d.kapsayan, "MEK-KADRO");
  assert.equal(d.klasör, undefined);
});

test("IKD-BIN-A11 · klasörü ilan eden dosyanın kendi düğümleri klasörün içeriği sayılmaz", () => {
  const dag = dagKur(parse({
    "p/p_anadizin.sar": `Proje( kod: PRJ-P, ad: "P", rejim: katı ) { Teknoloji( kod: TEK-P, ad: "t" ) Raf( kod: RAF-KENDI, yol: "./", ne: "Projenin kendi dizini." ) }`,
    "p/kayit.sar": `Karar( kod: KRR-P, ad: "Kayıt", ne: "k" )`,
  }));
  assert.equal(dag.dugumler.get("PRJ-P")!.klasör, undefined);
  assert.equal(dag.dugumler.get("KRR-P")!.klasör, "RAF-KENDI");
  assert.ok(codes(grafCikar(dag, "RAF-KENDI")!).includes("KRR-P"));
});

test("IKD-BIN-A11 · rafın klasöründe yaşayan başka bir projenin düğümleri rafa bağlanmaz", () => {
  const dag = dagKur(building({
    "yonetim/yasa/kararlar/alt/alt_anadizin.sar": `Proje( kod: PRJ-ALT, ad: "Alt", rejim: katı ) { Teknoloji( kod: TEK-ALT, ad: "t" ) }`,
    "yonetim/yasa/kararlar/alt/kayit.sar": `Karar( kod: KRR-ALT, ad: "Alt Projenin Kararı", ne: "k" )`,
  }));
  assert.equal(dag.dugumler.get("PRJ-ALT")!.klasör, undefined);
  assert.equal(dag.dugumler.get("KRR-ALT")!.klasör, undefined);
  assert.ok(!codes(grafCikar(dag, "RAF-KARAR")!).includes("KRR-ALT"));
  assert.equal(dag.dugumler.get("KRR-GIT")!.klasör, "RAF-KARAR", "rafın kendi içeriği yerinde kalır");
});

test("IKD-BIN-A11 · iç içe klasörde en derin ilan kazanır", () => {
  const dag = dagKur(parse({
    "p/p_anadizin.sar": `Proje( kod: PRJ-P, ad: "P", rejim: katı ) { Teknoloji( kod: TEK-P, ad: "t" )
      Kitaplık( kod: KTP-IS, yol: "is/", ne: "İş." ) { Raf( kod: RAF-DURUM, yol: "durum/", ne: "Durum." ) } }`,
    "p/is/not.sar": `Karar( kod: KRR-NOT, ad: "Not", ne: "n" )`,
    "p/is/durum/kayit.sar": `Karar( kod: KRR-KAYIT, ad: "Kayıt", ne: "k" )`,
    "p/is/durum-eski/kayit.sar": `Karar( kod: KRR-ESKI, ad: "Eski", ne: "e" )`,
  }));
  assert.equal(dag.dugumler.get("KRR-NOT")!.klasör, "KTP-IS");
  assert.equal(dag.dugumler.get("KRR-KAYIT")!.klasör, "RAF-DURUM");
  assert.equal(dag.dugumler.get("KRR-ESKI")!.klasör, "KTP-IS", "ad benzerliği taşıyan kardeş klasör rafa düşmez");
});

// ── ③ Değişmeyenler ──────────────────────────────────────────────────────────

test("IKD-BIN-A11 · kendi atasını içerdiğini yazan klasörde alt graf yürüyüşü sonlanır", () => {
  const dag = dagKur(parse({
    "p/p_anadizin.sar": `Proje( kod: PRJ-P, ad: "P", rejim: katı ) { Teknoloji( kod: TEK-P, ad: "t" ) Raf( kod: RAF-A, yol: "a/", içerir: [ PRJ-P, RAF-A ], ne: "a" ) }`,
    "p/a/k.sar": `Karar( kod: KRR-A, ad: "A", ne: "a" )`,
  }));
  assert.deepEqual(dag.dugumler.get("RAF-A")!.içeriyor, ["PRJ-P"], "kendine kenar yazılmaz");
  assert.deepEqual(codes(grafCikar(dag, "RAF-A")!), ["KRR-A", "PRJ-P", "RAF-A", "TEK-P"]);
  assert.deepEqual(codes(grafCikar(dag, "KRR-A")!), ["KRR-A", "PRJ-P", "RAF-A"]);
});

test("IKD-BIN-A11 · klasör ilanı olmayan depoda graf bir bayt değişmez ve karne aynı kalır", () => {
  const sources = { "a.sar": `Faz( kod: FZ1, ad: "F" ) { Blok( kod: BLK-1, ad: "B" ) { Adım( kod: ADM-1, ad: "A", durum: beklemede ) } }` };
  const full = grafYuz(dagKur(parse(sources)))!;
  assert.doesNotMatch(full, /klasör|içeriyor|içerenler/);
  const withFolder = dagKur(building());
  assert.equal(karneOzeti(withFolder).dugum, withFolder.dugumler.size);
});
