// reminder-subject.test.ts — bir hatırlatıcı bir satırdır (IKD-DIL-A05) / one reminder is one row
//
//   Panel satırın konusunu cümlenin ilk kodundan okur. İngilizce cümle hatırlatıcı yerine beklenen Adımın koduyla
//   başlıyordu; aynı hatırlatıcının iki tanısı iki satır oluyor ve iki kez sayılıyordu.
//   The panel takes the first code of the sentence as its subject. The English sentence named the awaited step first, so
//   the two findings of one reminder became two rows and were counted twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { eskiTani, taniDilineCevir, yeniTani } from "../../cekirdek/src/tani-metinleri.ts";
import { kayitGorunumu, yuzeyeAyir, type YuzeyKaydi } from "../src/yuzey-cekirdek.ts";

test("one reminder with two findings is one row, for every reader and every file", () => {
  const open = eskiTani("açık-hatırlatıcı", "bilgi", { kimlik: "HTR-ONE", ne: "Ask about refunds" }, { satir: 4, sutun: 1 });
  const fired = yeniTani("ateşlemiş-hatırlatıcı", { kimlik: "HTR-ONE", hedef: "ADM-API-A01", durum: "kararlaştı" }, { satir: 4, sutun: 1 });
  for (const reader of ["tr", "en"] as const) for (const file of ["tr", "en"] as const) {
    const rows = yuzeyeAyir([open, fired].map((tani): YuzeyKaydi => ({ proje: { kod: "PRJ-A", ad: "A" }, dosya: "/a/b.sar", tani: taniDilineCevir(tani, reader, file) }))).hatırlatıcılar;
    assert.deepEqual(rows.map((row) => row.tani.kod), ["ateşlemiş-hatırlatıcı"], `${reader} reader, ${file} file`);
    assert.equal(kayitGorunumu(rows[0]!).satirKodu, "HTR-ONE");
  }
});
