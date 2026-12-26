// ═══════════════════════════════════════════════════════════════════════════
// finding-subject.test.ts — bulgunun konusu cümlenin dilinden bağımsızdır / the subject of a finding does not depend on the language of its sentence
// ═══════════════════════════════════════════════════════════════════════════

import "./dil-kur.ts";
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { ayristir } from "../../cekirdek/src/ayristirici.ts";
import { belirtecle } from "../../cekirdek/src/belirtec.ts";
import { atesleyenHatirlaticiTanilari } from "../../cekirdek/src/denetci.ts";
import { eskiTani, taniDilineCevir } from "../../cekirdek/src/tani-metinleri.ts";
import { yuzeyDiliniAyarla } from "../src/yuzey-metinleri.ts";
import { bulguKonusu, satirKodu, yuzeyeAyir } from "../src/yuzey-cekirdek.ts";

afterEach(() => yuzeyDiliniAyarla("tr"));

const PLAN = "/example/plan.sar";
const SOURCE = `Step( id: STP-1, status: done, what: "The screen is drawn" )
Reminder( id: REM-1, status: open, what: "Look at the prices again", reminds: STP-1 )
`;

test("ateşlemiş hatırlatıcı iki dilde de bir kez sayılır / a fired reminder is counted once in both languages", () => {
  const program = ayristir(belirtecle(SOURCE));
  const reminder = program.bildirimler.find((d) => d.ad === "Hatırlatıcı")!;
  const open = eskiTani("açık-hatırlatıcı", "bilgi", { kimlik: "REM-1", ne: "Look at the prices again" }, { satir: reminder.satir, sutun: reminder.sutun });
  const fired = atesleyenHatirlaticiTanilari(new Map([[PLAN, program]])).map((x) => x.tani);
  assert.equal(fired.length, 1);
  for (const language of ["tr", "en"] as const) {
    yuzeyDiliniAyarla(language);
    const records = [open, ...fired].map((tani) => ({ proje: { kod: "PRJ-SHOP", ad: "Shop" }, dosya: PLAN, tani: taniDilineCevir(tani, language) }));
    const { hatırlatıcılar } = yuzeyeAyir(records);
    assert.deepEqual(hatırlatıcılar.map((r) => [r.tani.kod, satirKodu(r.tani)]), [["ateşlemiş-hatırlatıcı", "REM-1"]], language);
    assert.equal(bulguKonusu(records[1]!.tani), "REM-1");
  }
});
