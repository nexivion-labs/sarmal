// ═══════════════════════════════════════════════════════════════════════════
// templates-english.test.ts — 📐 İngilizce düğüm şablonları / the English node templates (IKD-DIL-A06)
//
//   Her şablonun elle yazılmış bir İngilizcesi vardır; Türkçe ikiziyle aynı ağaçtır ve tek bir Türkçe sözcük taşımaz.
//   Every template has an English version written by hand; it is the same tree as its Turkish twin, without a Turkish word.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { foreignWords } from "../src/mixed-language.ts";
import { mimariDiyalog, sablonMetni, sablonTurleri } from "../src/sablon.ts";
import { assertTwins, PRODUCT_NAMES, TEMPLATES } from "./birth-fixture.ts";

const NODE_TWINS: Readonly<Record<string, string>> = {
  project: "proje", workspace: "calisma_alani", block: "blok", step: "adim", contract: "sozlesme", backend: "arkayuz",
  screen: "ekran", skill: "beceri", agent: "etmen", mechanism: "mekanizma", loop: "dongu",
};

test("every English template is the same tree as its Turkish twin, and none is missing", () => assertTwins("", NODE_TWINS, ".sar.txt"));

test("the templates, their titles and the architecture dialogue speak only English to an English reader", () => {
  assert.deepEqual([...sablonTurleri("en")].sort(), Object.keys(NODE_TWINS).sort());
  sablonTurleri("en").forEach((kind, i) => {
    const t = sablonMetni(kind, "en")!;
    assert.deepEqual(foreignWords(`${t.baslik}\n${t.bekci}\n${t.sablon}`, "en", PRODUCT_NAMES), [], kind);
    // Tür iki dilde de istenebilir; dil ayrı bir seçimdir. / The kind may be asked for in either language.
    assert.deepEqual(sablonMetni(sablonTurleri()[i]!, "en"), t);
    assert.deepEqual(sablonMetni(kind, "tr"), sablonMetni(sablonTurleri()[i]!, "tr"));
  });
  assert.deepEqual(foreignWords(mimariDiyalog("en"), "en", PRODUCT_NAMES), []);
  assert.equal(sablonMetni("nothing", "en"), undefined);
});

test("a template file is returned byte for byte in its own language", () => {
  for (const [english, turkish] of Object.entries(NODE_TWINS)) {
    assert.equal(sablonMetni(english, "en")!.sablon, readFileSync(join(TEMPLATES, `en/${english}.sar.txt`), "utf8").trimEnd());
    assert.equal(sablonMetni(english, "tr")!.sablon, readFileSync(join(TEMPLATES, `${turkish}.sar`), "utf8").trimEnd());
  }
});
