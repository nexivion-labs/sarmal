// ═══════════════════════════════════════════════════════════════════════════
// zone.test.ts — 🚧 Yazma bölgeleri / write zones (IKD-BIN-A08)
//
//   Bölge tablosu yasanın içinde, var olan tiplerle yazılır: kart (Etmen) uyguladığı kuralı sayar, kural kapsamıyla
//   bir kitaplığı gösterir ve o kitaplığın klasörü duvardır. Okuma yalnız tiplerden ve alanlardan türer.
//   The zone table lives in the law and is written with the existing types: a card lists the rule it applies, the
//   rule names a library with its scope, and the folder of that library is the wall.
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";
import { bolgeIletisi, bolgeKarari, bolgeTablosuOku, bolgeTeli } from "../src/bolge.ts";

const programs = (files: Readonly<Record<string, string>>) => new Map(Object.entries(files).map(([path, source]) => [path, ayristir(belirtecle(source))] as const));

const TURKISH = {
  "kurum_anadizin.sar": `Proje( kod: PRJ-KURUM, ad: "kurum", rejim: esnek ) {
  Kitaplık( kod: KTP-YASA, yol: "yasa/", ne: "Yasa" ) { Raf( kod: RAF-YONETMELIK, yol: "yonetmelik/", ne: "Yönetmelikler" ) }
  Kitaplık( kod: KTP-IS, yol: "is/", ne: "İş" ) { Raf( kod: RAF-EMIR, yol: "emirler/", ne: "Görev emirleri" ) }
  Kitaplık( kod: KTP-DENETIM, yol: "denetim/", ne: "Denetim" )
}`,
  "yasa/yonetmelik/bolgeler.sar": `Mekanizma( kod: MEK-BOLGE, ne: "Kim nereye yazar" ) {
  Politika( kod: POL-YAZMA, ne: "Yazma bölgeleri" ) {
    Kural yasaBolgesi( kod: KRL-BOLGE-YASA, ne: "Yasayı lider yazar", otorite: politika, katman: niyet, kapsam: KTP-YASA )
    Kural isBolgesi( kod: KRL-BOLGE-IS, ne: "İşi lider ve orkestratör yazar", otorite: politika, katman: niyet, kapsam: KTP-IS )
    Kural emirBolgesi( kod: KRL-BOLGE-EMIR, ne: "Görev emrini yalnız orkestratör yazar", otorite: politika, katman: niyet, kapsam: RAF-EMIR )
    Kural denetimBolgesi( kod: KRL-BOLGE-DENETIM, ne: "Denetimi yalnız denetçi yazar", otorite: politika, katman: niyet, kapsam: KTP-DENETIM )
  }
}`,
  "is/kadro/kartlar.sar": `Raf( kod: RAF-KADRO, yol: "x/", ne: "Kadro" ) {
  Etmen( kod: ETM-LIDER, ad: "lider", tür: apex, uzmanlık: "yönetim", yetki: L4, bellek: paylaşık, ne: "Lider", uygular: [ KRL-BOLGE-YASA, KRL-BOLGE-IS ] )
  Etmen( kod: ETM-ORKESTRATOR, ad: "orkestrator", tür: yönetici, uzmanlık: "akış", yetki: L3, bellek: izole, ne: "Orkestratör", uygular: [ KRL-BOLGE-IS, KRL-BOLGE-EMIR ] )
  Etmen( kod: ETM-DENETCI, ad: "denetci", tür: uzman, uzmanlık: "denetim", yetki: L5, bellek: izole, ne: "Denetçi", uygular: KRL-BOLGE-DENETIM )
  Etmen( kod: ETM-UZMAN, ad: "uzman", tür: uzman, uzmanlık: "kod", yetki: L2, bellek: izole, ne: "Uzman", uygular: KRL-BASKA )
}`,
};

const ENGLISH = {
  "management_main.sar": `Project( id: PRJ-KURUM, name: "management", mode: flexible ) {
  Library( id: KTP-YASA, path: "yasa/", what: "Law" ) { Shelf( id: RAF-YONETMELIK, path: "yonetmelik/", what: "Regulations" ) }
  Library( id: KTP-IS, path: "is/", what: "Work" ) { Shelf( id: RAF-EMIR, path: "emirler/", what: "Task orders" ) }
  Library( id: KTP-DENETIM, path: "denetim/", what: "Audit" )
}`,
  "yasa/yonetmelik/zones.sar": `Mechanism( id: MEK-BOLGE, what: "Who writes where" ) {
  Policy( id: POL-YAZMA, what: "Write zones" ) {
    Rule lawZone( id: KRL-BOLGE-YASA, what: "The lead writes the law", authority: policy, layer: intent, scope: KTP-YASA )
    Rule workZone( id: KRL-BOLGE-IS, what: "The lead and the orchestrator write the work", authority: policy, layer: intent, scope: KTP-IS )
    Rule orderZone( id: KRL-BOLGE-EMIR, what: "Only the orchestrator writes task orders", authority: policy, layer: intent, scope: RAF-EMIR )
    Rule auditZone( id: KRL-BOLGE-DENETIM, what: "Only the auditor writes the audit", authority: policy, layer: intent, scope: KTP-DENETIM )
  }
}`,
  "is/kadro/cards.sar": `Shelf( id: RAF-KADRO, path: "x/", what: "Staff" ) {
  Agent( id: ETM-LIDER, name: "lider", kind: apex, expertise: "management", access: L4, memory: shared, what: "Lead", applies: [ KRL-BOLGE-YASA, KRL-BOLGE-IS ] )
  Agent( id: ETM-ORKESTRATOR, name: "orkestrator", kind: manager, expertise: "flow", access: L3, memory: isolated, what: "Orchestrator", applies: [ KRL-BOLGE-IS, KRL-BOLGE-EMIR ] )
  Agent( id: ETM-DENETCI, name: "denetci", kind: specialist, expertise: "audit", access: L5, memory: isolated, what: "Auditor", applies: KRL-BOLGE-DENETIM )
  Agent( id: ETM-UZMAN, name: "uzman", kind: specialist, expertise: "code", access: L2, memory: isolated, what: "Specialist", applies: KRL-BASKA )
}`,
};

for (const [lang, files] of [["tr", TURKISH], ["en", ENGLISH]] as const) {
  const table = bolgeTablosuOku(programs(files), "/b");
  const verdict = (agent: string | undefined, path: string) => bolgeKarari(table, agent, path);

  test(`${lang}: the table is read from the cards, the rules of a mechanism and the folders of the libraries`, () => {
    assert.deepEqual(table.kurallar.map((k) => [k.kod, k.kitaplik, k.dizin]), [
      ["KRL-BOLGE-YASA", "KTP-YASA", "/b/yasa"], ["KRL-BOLGE-IS", "KTP-IS", "/b/is"],
      ["KRL-BOLGE-EMIR", "RAF-EMIR", "/b/is/emirler"], ["KRL-BOLGE-DENETIM", "KTP-DENETIM", "/b/denetim"],
    ]);
    assert.deepEqual(table.kartlar.map((k) => [k.kod, k.ad, k.tur]), [
      ["ETM-LIDER", "lider", "apex"], ["ETM-ORKESTRATOR", "orkestrator", "yönetici"], ["ETM-DENETCI", "denetci", "uzman"], ["ETM-UZMAN", "uzman", "uzman"],
    ]);
  });

  test(`${lang}: a card writes inside the zone of a rule it applies and is stopped at the wall of another role`, () => {
    assert.deepEqual(verdict("denetci", "/b/denetim/hukumler/a/hukum.sar"), { karar: "izinli", kart: "ETM-DENETCI", kural: "KRL-BOLGE-DENETIM", kitaplik: "KTP-DENETIM" });
    assert.deepEqual(verdict("uzman", "/b/denetim/hukumler/a/hukum.sar"), { karar: "yasak", kart: "ETM-UZMAN", kurallar: ["KRL-BOLGE-DENETIM"], kitaplik: "KTP-DENETIM", dizin: "/b/denetim" });
    assert.equal(verdict("orkestrator", "/b/yasa/anayasa/anayasa.sar").karar, "yasak");
    assert.equal(verdict("Orkestrator", "/b/is/plan/faz/1.sar").karar, "izinli", "the name of the agent is compared without case");
    assert.equal(verdict("ETM-DENETCI", "/b/denetim/x.sar").karar, "izinli", "the id of the card is accepted as well");
  });

  test(`${lang}: the innermost wall decides, so a shelf with a rule of its own is closed to the role of the library around it`, () => {
    assert.equal(verdict(undefined, "/b/is/plan/faz/1.sar").karar, "izinli");
    assert.deepEqual(verdict(undefined, "/b/is/emirler/emir.sar"), { karar: "yasak", kart: "ETM-LIDER", kurallar: ["KRL-BOLGE-EMIR"], kitaplik: "RAF-EMIR", dizin: "/b/is/emirler" });
    assert.equal(verdict("orkestrator", "/b/is/emirler/emir.sar").karar, "izinli");
  });

  test(`${lang}: the main session is the lead, and the lead cannot write into the zone of the auditor`, () => {
    assert.equal(verdict(undefined, "/b/yasa/kararlar/kararlar.sar").karar, "izinli");
    assert.equal(verdict(undefined, "/b/denetim/guvenlik/bulgu.sar").karar, "yasak");
    assert.equal(verdict("", "/b/denetim/guvenlik/bulgu.sar").karar, "yasak", "an empty name is the main session");
  });

  test(`${lang}: a path inside no wall is free, and an unknown agent is not stopped`, () => {
    assert.deepEqual(verdict("uzman", "/b/ogreti/dersler.sar"), { karar: "serbest" });
    assert.deepEqual(verdict("uzman", "/b/yasa-eski/x.sar"), { karar: "serbest" }, "a folder with a similar name is not inside the wall");
    assert.deepEqual(verdict("yabanci", "/b/yasa/x.sar"), { karar: "bilinmiyor", neden: "ad-tanınmıyor", ajan: "yabanci", kurallar: ["KRL-BOLGE-YASA"], kitaplik: "KTP-YASA" });
    assert.deepEqual(verdict("yabanci", "/b/ogreti/x.sar"), { karar: "serbest" });
  });
}

test("a root without zone rules has no table, and a root without a lead card cannot name the main session", () => {
  const none = bolgeTablosuOku(programs({ "p_anadizin.sar": 'Proje( kod: PRJ-P, ad: "p", rejim: esnek ) { Kitaplık( kod: KTP-A, yol: "a/", ne: "a" ) }' }), "/p");
  assert.deepEqual(bolgeKarari(none, undefined, "/p/a/x.sar"), { karar: "tablo-yok" });
  const withoutLead = bolgeTablosuOku(programs({ ...TURKISH, "is/kadro/kartlar.sar": TURKISH["is/kadro/kartlar.sar"].replace("tür: apex", "tür: yönetici") }), "/b");
  assert.deepEqual(bolgeKarari(withoutLead, undefined, "/b/denetim/x.sar"), { karar: "bilinmiyor", neden: "lider-kartı-yok", kurallar: ["KRL-BOLGE-DENETIM"], kitaplik: "KTP-DENETIM" });
});

test("only a rule inside a mechanism that points at a library builds a wall", () => {
  // Kapsamı bir kitaplığı gösteren fakat bir Anayasanın içinde duran kural duvar kurmaz; kapsamı `genel` olan da kurmaz.
  // A rule inside a constitution builds no wall even when its scope names a library, and neither does a general scope.
  const table = bolgeTablosuOku(programs({
    "p_anadizin.sar": 'Proje( kod: PRJ-P, ad: "p", rejim: esnek ) { Kitaplık( kod: KTP-A, yol: "a/", ne: "a" ) }',
    "a/yasa.sar": `Anayasa( kod: ANY-P, ne: "x" ) { Kural adlar( kod: KRL-AD, ne: "x", otorite: anayasa, katman: niyet, kapsam: KTP-A ) }
Mekanizma( kod: MEK-P, ne: "x" ) { Kural genel( kod: KRL-GENEL, ne: "x", otorite: politika, katman: niyet, kapsam: genel ) }`,
  }), "/p");
  assert.deepEqual(table.kurallar, []);
});

test("a rule may name a library of another root with its project, and the message names the rule that holds", () => {
  const table = bolgeTablosuOku(programs({
    "bina_anadizin.sar": 'ÇalışmaAlanı( kod: CAL-B, ad: "b" ) { Kitaplık( kod: KTP-ORTAK, yol: "ortak/", ne: "o", kat: 0 ) Kitaplık( kod: KTP-KURUM, yol: "kurum/", ne: "k", kat: 1 ) }',
    "kurum/kurum_anadizin.sar": 'Proje( kod: PRJ-KURUM, ad: "kurum", rejim: esnek ) { Kitaplık( kod: KTP-ORTAK, yol: "ortak/", ne: "kurumun kendi ortak klasörü" ) }',
    "kurum/bolgeler.sar": `Mekanizma( kod: MEK-B, ne: "x" ) {
  Kural cati( kod: KRL-CATI-ORTAK, ne: "x", otorite: politika, katman: niyet, kapsam: CAL-B::KTP-ORTAK )
  Kural yerel( kod: KRL-YEREL-ORTAK, ne: "x", otorite: politika, katman: niyet, kapsam: KTP-ORTAK )
}`,
  }), "/b");
  assert.deepEqual(table.kurallar.map((k) => [k.kod, k.dizin]), [["KRL-CATI-ORTAK", "/b/ortak"], ["KRL-YEREL-ORTAK", "/b/kurum/ortak"]]);
  const stopped = bolgeKarari(bolgeTablosuOku(programs(TURKISH), "/b"), "uzman", "/b/denetim/x.sar");
  for (const lang of ["tr", "en"] as const) {
    const message = bolgeIletisi(stopped, "/b/denetim/x.sar", lang);
    assert.ok(message.includes("KRL-BOLGE-DENETIM") && message.includes("ETM-UZMAN") && message.includes("KTP-DENETIM"), message);
  }
});

test("the machine record of a verdict uses the same keys and verdict words in both languages", () => {
  const table = bolgeTablosuOku(programs(TURKISH), "/b");
  const record = (agent: string | undefined, path: string) => bolgeTeli(bolgeKarari(table, agent, path), "m");
  assert.deepEqual(record("uzman", "/b/denetim/x.sar"), { verdict: "forbidden", card: "ETM-UZMAN", rules: ["KRL-BOLGE-DENETIM"], library: "KTP-DENETIM", message: "m" });
  assert.deepEqual(record("denetci", "/b/denetim/x.sar"), { verdict: "allowed", card: "ETM-DENETCI", rules: ["KRL-BOLGE-DENETIM"], library: "KTP-DENETIM", message: "m" });
  assert.deepEqual(record("yabanci", "/b/denetim/x.sar"), { verdict: "unknown", rules: ["KRL-BOLGE-DENETIM"], library: "KTP-DENETIM", reason: "no-card", message: "m" });
  assert.deepEqual(record("uzman", "/b/ogreti/x.sar"), { verdict: "free", message: "m" });
  assert.deepEqual(bolgeTeli({ karar: "tablo-yok" }, "m"), { verdict: "no-table", message: "m" });
});

