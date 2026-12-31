// ═══════════════════════════════════════════════════════════════════════════
// office-wrapper.test.ts — 🏢 Ofisleri toplayan klasör bina dışında anılmaz / the folder that gathers the offices is not named outside the building (IKD-EDT-A08)
//
//   Kat klasörün değil ilanın niteliğidir (MIM-3.2). Ofisler tek bir klasörde toplanabilir: sarmalayıcı Kitaplık katsız
//   kalır, içindeki her ofis kendi katını ilan eder. Ofisler kat bandında görünür; sarmalayıcının bina dışında gösterecek
//   başka bir şeyi yoksa bina dışı satırında anılmaz.
//   The floor belongs to the declaration, not to the folder (MIM-3.2). Offices may be gathered in one folder: the wrapping
//   library has no floor and every office inside declares its own. The offices stand in their floor band; a wrapper with
//   nothing else to show is not named in the row outside the building.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { binaOku, type KatKusuru } from "../../cekirdek/src/bina.ts";
import { binaAgaci, type BinaDugumu } from "../src/yolharitasi-cekirdek.ts";

interface Entity { kokDizin: string; ad: string }

/** Bina ağacının okunur özeti. / A readable summary of the building tree. */
function summary(rootFile: string, source: string, entities: readonly Entity[] = []): { floors: Record<string, string[]>; outside: string[]; defects: number } {
  const defects: KatKusuru[] = [];
  const building = binaOku(ayristir(belirtecle(source)), rootFile, defects);
  assert.ok(building, "the source has no workspace root");
  const tree = binaAgaci(building, [], entities);
  assert.ok(tree, "the workspace has no floor");
  const floors: Record<string, string[]> = {};
  let outside: string[] = [];
  for (const node of tree as BinaDugumu<Entity>[]) {
    if (node.tur === "kat") floors[String(node.kat)] = node.cocuklar.map((c) => (c.tur === "ofis" ? c.kitaplik.ad : c.tur === "varlik" ? c.varlik.ad : c.tur));
    if (node.tur === "disari") outside = node.kitapliklar.map((library) => library.ad);
  }
  return { floors, outside, defects: defects.length };
}

const ENGLISH = `
Workspace( id: WSP-ACME, name: "Acme", what: "The single root of the company" ) {
  Library( id: LIB-MANAGEMENT, path: "management/", floor: 2, what: "The management floor" )
  Library( id: LIB-OFFICES, name: "Offices", path: "offices/", what: "The offices of the companies" ) {
    Library( id: LIB-OFFICE-ALPHA, name: "Alpha", path: "00_alpha/", floor: 1, what: "The Alpha office" )
    Library( id: LIB-OFFICE-BETA, name: "Beta", path: "01_beta/", floor: 1, what: "The Beta office" )
  }
  Library( id: LIB-CORE, path: "core/", what: "The library of the core" ) {
    Shelf( id: SHF-TAXONOMY, path: "taxonomy/", what: "Pointer to the type system" )
  }
}
`;

const TURKISH = `
ÇalışmaAlanı( kod: CAL-ACME, ad: "Acme", ne: "Şirketin tek kökü" ) {
  Kitaplık( kod: KTP-KURUM, yol: "kurum/", kat: 2, ne: "Yönetim katı" )
  Kitaplık( kod: KTP-OFISLER, ad: "Ofisler", yol: "ofisler/", ne: "Şirketlerin ofisleri" ) {
    Kitaplık( kod: KTP-OFIS-ALFA, ad: "Alfa", yol: "00_alfa/", kat: 1, ne: "Alfa ofisi" )
    Kitaplık( kod: KTP-OFIS-BETA, ad: "Beta", yol: "01_beta/", kat: 1, ne: "Beta ofisi" )
  }
  Kitaplık( kod: KTP-OZ, yol: "oz/", ne: "Özün kitaplığı" ) {
    Raf( kod: RAF-SINIFLAMA, yol: "siniflama/", ne: "Tip sistemi işaretçisi" )
  }
}
`;

test("offices inside a wrapper without a floor stand on their floor, and the wrapper is not named outside the building", () => {
  const english = summary("/work/acme/acme_main.sar", ENGLISH);
  assert.deepEqual(english, { floors: { "1": ["Alpha", "Beta"], "2": [] }, outside: [], defects: 0 });
  const turkish = summary("/work/acme/acme_anadizin.sar", TURKISH);
  assert.deepEqual(turkish, { floors: { "1": ["Alfa", "Beta"], "2": [] }, outside: [], defects: 0 });
});

test("a project inside an office of the wrapper stays a project of that office", () => {
  const building = binaOku(ayristir(belirtecle(ENGLISH)), "/work/acme/acme_main.sar");
  assert.ok(building);
  const tree = binaAgaci(building, [], [{ kokDizin: "/work/acme/offices/00_alpha/wallet", ad: "wallet" }]) as BinaDugumu<Entity>[];
  const floor = tree.find((node) => node.tur === "kat" && node.kat === 1);   // ofislerin katı (IKD-BIN-A10) / the floor of the offices
  assert.ok(floor && floor.tur === "kat");
  const alpha = floor.cocuklar[0];
  assert.ok(alpha && alpha.tur === "ofis");
  assert.deepEqual(alpha.cocuklar.map((c) => (c.tur === "varlik" ? `${c.varlik.ad}:${c.rol}` : c.tur)), ["wallet:proje"]);
  assert.equal(tree.some((node) => node.tur === "disari"), false);
});

test("a wrapper that also holds work without a floor is still named outside the building", () => {
  const mixed = ENGLISH.replace("    Library( id: LIB-OFFICE-BETA", "    Library( id: LIB-LAB, name: \"Lab\", path: \"lab/\", what: \"Experiments\" )\n    Library( id: LIB-OFFICE-BETA");
  const result = summary("/work/acme/acme_main.sar", mixed, [{ kokDizin: "/work/acme/offices/lab/probe", ad: "probe" }]);
  assert.deepEqual(result.floors["1"], ["Alpha", "Beta"]);
  assert.deepEqual(result.outside, ["Offices"]);
});

test("a library without a floor that holds no office appears outside the building as before", () => {
  const withArchive = ENGLISH.replace("  Library( id: LIB-CORE", "  Library( id: LIB-ARCHIVE, name: \"Archive\", path: \"archive/\", what: \"Old work\" ) {\n    Library( id: LIB-OLD, path: \"old/\", what: \"Older work\" )\n  }\n  Library( id: LIB-CORE");
  assert.deepEqual(summary("/work/acme/acme_main.sar", withArchive).outside, ["Archive"]);
});
