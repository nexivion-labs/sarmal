// ═══════════════════════════════════════════════════════════════════════════
// english-building.test.ts — 🏢 İngilizce bina Türkçe bina gibi görünür / an English building looks like a Turkish one (IKD-EDT-A07)
//
//   Çalışma alanının kendi öz kitaplığı bina görünümünde yer almaz. Klasörün adı Türkçe doğuşta `oz`, İngilizce doğuşta
//   `core` olur; ikisi de bina dışı satırına düşmemelidir.
//   The workspace's own core library is not part of the building view. Its folder is called `oz` in a Turkish birth and
//   `core` in an English one; neither may end up in the row "outside the building".
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { binaOku } from "../../cekirdek/src/bina.ts";
import { binaAgaci } from "../src/yolharitasi-cekirdek.ts";

/** Bina dışı satırındaki kitaplıkların adları. / The names of the libraries in the row outside the building. */
function outside(rootFile: string, source: string): string[] {
  const building = binaOku(ayristir(belirtecle(source)), rootFile);
  assert.ok(building, "the source has no workspace root");
  const tree = binaAgaci(building, [], []);
  assert.ok(tree, "the workspace has no floor");
  return tree.flatMap((node) => (node.tur === "disari" ? node.kitapliklar.map((library) => library.ad) : []));
}

const ENGLISH = `
Workspace( id: WSP-ACME, name: "Acme", what: "The single root of the company" ) {
  Library( id: LIB-MANAGEMENT, path: "management/", floor: 1, what: "The management floor" )
  Library( id: LIB-OFFICE-ALPHA, name: "Alpha", path: "alpha/", floor: 2, what: "The Alpha office" )
  Library( id: LIB-CORE, path: "core/", what: "The library of the core: the workspace's own identity and type records" ) {
    Shelf( id: SHF-TAXONOMY, path: "taxonomy/", what: "Pointer to the type system" )
  }
}
`;

const TURKISH = `
ÇalışmaAlanı( kod: CAL-ACME, ad: "Acme", ne: "Şirketin tek kökü" ) {
  Kitaplık( kod: KTP-KURUM, yol: "kurum/", kat: 1, ne: "Yönetim katı" )
  Kitaplık( kod: KTP-OFIS-ALFA, ad: "Alfa", yol: "alfa/", kat: 2, ne: "Alfa ofisi" )
  Kitaplık( kod: KTP-OZ, yol: "oz/", ne: "Özün kitaplığı — çatının kendi kimlik ve tip kayıtları" ) {
    Raf( kod: RAF-SINIFLAMA, yol: "siniflama/", ne: "Tip sistemi işaretçisi" )
  }
}
`;

test("the core library of an English building does not appear outside the building", () => {
  assert.deepEqual(outside("/work/acme/acme_main.sar", ENGLISH), []);
});

test("the core library of a Turkish building stays out of the building view as before", () => {
  assert.deepEqual(outside("/work/acme/acme_anadizin.sar", TURKISH), []);
});

test("a library without a floor that is not the core library still appears outside the building", () => {
  const withArchive = ENGLISH.replace("  Library( id: LIB-CORE", "  Library( id: LIB-ARCHIVE, name: \"Archive\", path: \"archive/\", what: \"Old work\" )\n  Library( id: LIB-CORE");
  assert.deepEqual(outside("/work/acme/acme_main.sar", withArchive), ["Archive"]);
});

test("a folder called core that does not hold the type pointer is an ordinary library, in both languages", () => {
  const turkish = TURKISH.replace("  Kitaplık( kod: KTP-OZ", "  Kitaplık( kod: KTP-CEKIRDEK, ad: \"Çekirdek\", yol: \"core/\", ne: \"Çekirdek kodu\" )\n  Kitaplık( kod: KTP-OZ");
  assert.deepEqual(outside("/work/acme/acme_anadizin.sar", turkish), ["Çekirdek"]);
  const english = ENGLISH.replace(/  Library\( id: LIB-CORE[\s\S]*?\n  \}\n/u, "  Library( id: LIB-ENGINE, name: \"Engine code\", path: \"core/\", what: \"The engine\" ) {\n    Library( id: LIB-SDK, path: \"sdk/\", what: \"The SDK\" )\n  }\n");
  assert.deepEqual(outside("/work/acme/acme_main.sar", english), ["Engine code"]);
});

test("the core library is recognised by what it declares, not by the name of the root file", () => {
  // Türkçe sözcüklerle yazılmış fakat adı `_main.sar` ile biten kök. / A root written with Turkish words whose name ends with `_main.sar`.
  assert.deepEqual(outside("/work/acme/acme_main.sar", TURKISH), []);
  assert.deepEqual(outside("/work/acme/acme_anadizin.sar", ENGLISH), []);
});
