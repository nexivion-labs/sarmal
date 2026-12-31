// ═══════════════════════════════════════════════════════════════════════════
// bina.test.ts — 🏢 ÇALIŞMA ALANININ KATLARI VE LOGOSU NÖBETİ (PNL-A31)
//
//   Kat okumasının ve logo güvenlik kararının saf çekirdeğini (bina.ts) ölçer.
//   Kabul ölçütü: kök dışına çıkan, SVG olmayan ya da betik taşıyan bir logo
//   gösterilmez ve tanı alır. Tanının kendisi yeni-kanon-tanilari.test.ts
//   nöbetinde, gösterilmeme kararı burada ölçülür. Fikstür adları uydurmadır.
// ═══════════════════════════════════════════════════════════════════════════
import { test } from "node:test";
import assert from "node:assert/strict";
import { binaIlanAdi, binaOku, binalariBul, katBul, katDegeri, ucKuvvetOku, yasaOku, DENETCI_YETKISI, ZEMIN_KATI, yonetimKatiBul, logoCoz, OWN_CORE, svgSuzgeci, logoVeriAdresi, LOGO_EN_BUYUK, projeProfili } from "../src/bina.ts";
import { ayristir } from "../src/ayristirici.ts";
import { belirtecle } from "../src/belirtec.ts";

const p = (s: string) => ayristir(belirtecle(s));
const BINA = `ÇalışmaAlanı( kod: CAL-ORNEK, ad: "Örnek Atölye", logo: "oz/logo.svg" ) {
  Kitaplık( kod: KTP-YONETIM, yol: "yonetim/", ne: "Yönetim — kurallar", kat: 1 )
  Kitaplık( kod: KTP-OFISLER, yol: "ofisler/", ne: "Ofisler", kat: 2 ) {
    Kitaplık( kod: KTP-OFIS-A, yol: "a/", ne: "A ofisi" )
  }
  Kitaplık( kod: KTP-DEPO, yol: "depo/", ne: "Depo" )
}
`;

test("bina okuması: etkin kat atadan devralınır, katsız Kitaplık katsız kalır, katlar artan sırada", () => {
  const b = binaOku(p(BINA), "/ev/w_anadizin.sar")!;
  assert.equal(b.ad, "Örnek Atölye");
  assert.equal(b.kokDizin, "/ev");
  assert.deepEqual(b.katlar, [1, 2]);
  assert.deepEqual(b.kitapliklar.map((k) => [k.kod, k.dizin, k.kat ?? null, k.sira]), [
    ["KTP-YONETIM", "/ev/yonetim", 1, 0], ["KTP-OFISLER", "/ev/ofisler", 2, 1],
    ["KTP-OFIS-A", "/ev/ofisler/a", 2, 2], ["KTP-DEPO", "/ev/depo", null, 3],
  ]);
  assert.equal(b.kitapliklar[0]!.ad, "Yönetim");
  assert.equal(katBul(b, "/ev/ofisler/a/proje/x.sar").kat, 2);
  assert.equal(katBul(b, "/ev/ofisler/a/proje/x.sar").kitaplik?.kod, "KTP-OFIS-A");
  assert.equal(katBul(b, "/ev/depo/y.sar").kat, undefined);
  assert.equal(katBul(b, "/ev/yonetim-eski/z.sar").kitaplik, undefined, "ad benzerliği kapsama sayılmaz");
  assert.deepEqual(binalariBul([["/ev/w_anadizin.sar", p(BINA)], ["/ev/p.sar", p('Proje( kod: PRJ-X, rejim: esnek )')]]).map((x) => x.kod), ["CAL-ORNEK"]);
  // Kat alanı hiç yazılmamış binanın katı yoktur; panel bugünkü görünümü korur.
  assert.deepEqual(binaOku(p('ÇalışmaAlanı( kod: CAL-D ) { Kitaplık( kod: KTP-A, yol: "a/", ne: "a" ) }'), "/d/d_anadizin.sar")!.katlar, []);
});

test("kat kusurları: iç içe kat ve sıfırdan küçük kat ayrı ayrı bildirilir", () => {
  const k: Parameters<typeof binaOku>[2] = [];
  binaOku(p(`ÇalışmaAlanı( kod: CAL-K ) {
  Kitaplık( kod: KTP-A, yol: "a/", ne: "a", kat: 1 ) { Kitaplık( kod: KTP-B, yol: "b/", ne: "b", kat: 2 ) }
  Kitaplık( kod: KTP-C, yol: "c/", ne: "c", kat: "-1" )
}`), "/k/k_anadizin.sar", k);
  assert.deepEqual(k!.map((x) => [x.kimlik, x.neden, x.ust ?? null]), [["KTP-B", "iç-içe", "KTP-A"], ["KTP-C", "negatif", null]]);
});

// 🇹🇷 Zemin katı (IKD-BIN-A04 · MIM-3.2): kat sıfır geçerlidir ve ortak omurgayı taşır.
// 🇬🇧 The ground floor: floor zero is valid and holds the shared backbone.
test("zemin katı: kat sıfır geçerlidir, kusur doğurmaz ve kat listesinin başında durur", () => {
  assert.equal(katDegeri("0"), ZEMIN_KATI);
  assert.equal(katDegeri("-1"), undefined);
  for (const [dosya, kaynak] of [
    ["/z/z_anadizin.sar", `ÇalışmaAlanı( kod: CAL-Z ) {
  Kitaplık( kod: KTP-YONETIM, yol: "kurum/", ne: "y", kat: 2 )
  Kitaplık( kod: KTP-OMURGA, ad: "Omurga", yol: "omurga/", ne: "o", kat: 0 ) { Kitaplık( kod: KTP-KIMLIK, yol: "kimlik/", ne: "k" ) }
  Kitaplık( kod: KTP-OFIS, yol: "ofis/", ne: "f", kat: 1 )
}`],
    ["/z/z_main.sar", `Workspace( id: WSP-Z ) {
  Library( id: KTP-YONETIM, path: "kurum/", what: "y", floor: 2 )
  Library( id: KTP-OMURGA, name: "Omurga", path: "omurga/", what: "o", floor: 0 ) { Library( id: KTP-KIMLIK, path: "kimlik/", what: "k" ) }
  Library( id: KTP-OFIS, path: "ofis/", what: "f", floor: 1 )
}`],
  ] as const) {
    const k: Parameters<typeof binaOku>[2] = [];
    const b = binaOku(p(kaynak), dosya, k)!;
    assert.deepEqual(k, [], `${dosya}: zemin katı kusur doğurdu`);
    assert.deepEqual(b.katlar, [ZEMIN_KATI, 1, 2]);
    // Yönetim katı ilan edilen en üst kattır (IKD-BIN-A10). / The management floor is the highest declared floor.
    assert.equal(b.yonetimKati, 2);
    assert.equal(b.kitapliklar.find((x) => x.kod === "KTP-OMURGA")!.kendiKati, 0);
    // İç içe kat hükmü zemin için de geçerlidir: içteki kitaplık zeminin katını taşır.
    assert.equal(b.kitapliklar.find((x) => x.kod === "KTP-KIMLIK")!.kat, 0);
    assert.equal(katBul(b, "/z/omurga/kimlik/x.sar").kat, 0);
  }
  // Zemin katının içindeki kitaplık kendi katını ilan edemez.
  const ic: Parameters<typeof binaOku>[2] = [];
  binaOku(p('ÇalışmaAlanı( kod: CAL-I ) { Kitaplık( kod: KTP-A, yol: "a/", ne: "a", kat: 0 ) { Kitaplık( kod: KTP-B, yol: "b/", ne: "b", kat: 2 ) } }'), "/i/i_anadizin.sar", ic);
  assert.deepEqual(ic!.map((x) => [x.kimlik, x.neden, x.ustKat]), [["KTP-B", "iç-içe", 0]]);
});

test("SVG süzgeci: betik, olay niteliği, javascript adresi, foreignObject ve dış kaynak reddedilir", () => {
  assert.equal(svgSuzgeci('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/><use href="#a"/></svg>'), undefined);
  assert.equal(svgSuzgeci('<?xml version="1.0"?>\n<!-- yorum --><svg><circle r="1" fill="url(#g)"/></svg>'), undefined);
  assert.equal(svgSuzgeci("<svg><script>alert(1)</script></svg>"), "betik");
  assert.equal(svgSuzgeci('<svg onload="x()"></svg>'), "betik");
  assert.equal(svgSuzgeci('<svg><a href="javascript:x()"/></svg>'), "betik");
  assert.equal(svgSuzgeci("<svg><foreignObject><div/></foreignObject></svg>"), "betik");
  assert.equal(svgSuzgeci('<svg><image href="https://ornek.example/a.png"/></svg>'), "dış-kaynak");
  assert.equal(svgSuzgeci('<svg><rect fill="url(https://ornek.example/x)"/></svg>'), "dış-kaynak");
  assert.equal(svgSuzgeci('<svg><style>@import "x.css";</style></svg>'), "dış-kaynak");
  assert.equal(svgSuzgeci('<!DOCTYPE svg [<!ENTITY x "y">]><svg/>'), "svg-değil");
  assert.equal(svgSuzgeci('<?xml version="1.0"?><!DOCTYPE svg><svg></svg>'), "svg-değil");
  assert.equal(svgSuzgeci("<html><body/></html>"), "svg-değil");
  assert.equal(svgSuzgeci(`<svg>${" ".repeat(LOGO_EN_BUYUK)}</svg>`), "büyük");
});

test("logo çözümü: kök dışı, SVG olmayan, olmayan ve betikli logo gösterilmez; geçerli logo veri adresine çevrilir", () => {
  const disk = new Map([
    ["/ev/oz/logo.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>'],
    ["/ev/oz/kotu.svg", "<svg><script>x()</script></svg>"],
    ["/ev/oz/logo.png", "png"],
    ["/ev/oz/bag.svg", "<svg/>"],
  ]);
  const oku = (y: string) => disk.get(y);
  const gercek = (y: string) => (y === "/ev/oz/bag.svg" ? "/baska/bag.svg" : y);
  const ozet = (yol: string) => { const s = logoCoz("/ev", yol, oku, gercek); return s.tur === "svg" ? "svg" : s.neden; };
  assert.equal(ozet("oz/logo.svg"), "svg");
  assert.equal(ozet("./oz/../oz/logo.svg"), "svg");
  assert.equal(ozet("../disari.svg"), "kök-dışı");
  assert.equal(ozet("oz/../../ev/oz/logo.svg"), "svg", "kökün içine dönen yol kökün içindedir");
  assert.equal(ozet("/ev/oz/logo.svg"), "kök-dışı", "mutlak yol kabul edilmez");
  assert.equal(ozet("oz/bag.svg"), "kök-dışı", "kökün dışına giden sembolik bağ kabul edilmez");
  assert.equal(ozet("oz/logo.png"), "svg-değil");
  assert.equal(ozet("oz/yok.svg"), "yok");
  assert.equal(ozet("oz/kotu.svg"), "betik");
  assert.equal(ozet(""), "boş");
  const s = logoCoz("/ev", "oz/logo.svg", oku);
  assert.ok(s.tur === "svg" && logoVeriAdresi(s.svg).startsWith("data:image/svg+xml;base64,"));
});

// 🪪 PNL-A31 (Founder onayı 2026-11-04 gecesi): müşteri satırının adı Profilden okunur. Adlar uydurmadır.
test("Profil okuması: Kitaplığın içindeki Profil ilana bağlanır, proje kökünün Profili bulunur, ilk kişinin hitabı okunur", () => {
  const b = binaOku(p(`ÇalışmaAlanı( kod: CAL-X, ad: "x" ) {
  Kitaplık( kod: KTP-M, yol: "m/", ne: "M" ) {
    Profil( kod: PFL-M, ad: "Örnek Ortaklık", ne: "n", sektör: "s", şehir: "ş",
      kişiler: [ { rol: "muhatap" }, { hitap: "Ayla Hanım", rol: "muhatap" }, { hitap: "Can Bey" } ] )
    Kitaplık( kod: KTP-M-A, yol: "a/", ne: "A" )
  }
  Kitaplık( kod: KTP-N, yol: "n/", ne: "N" )
}`), "/k/x_anadizin.sar")!;
  assert.deepEqual(b.kitapliklar.find((k) => k.kod === "KTP-M")?.profil, { kod: "PFL-M", ad: "Örnek Ortaklık", kisi: "Ayla Hanım" });
  assert.equal(b.kitapliklar.find((k) => k.kod === "KTP-M-A")?.profil, undefined, "Profil yalnız doğrudan sahibinin ilanına bağlanır");
  assert.equal(b.kitapliklar.find((k) => k.kod === "KTP-N")?.profil, undefined);
  assert.deepEqual(projeProfili(p(`Proje( kod: PRJ-X, ad: "x" ) {\n  Profil( kod: PFL-X, ad: "Örnek Fırın", ne: "n", sektör: "s", şehir: "ş" )\n}`)),
    { kod: "PFL-X", ad: "Örnek Fırın" }, "kişi yazılmamışsa yalnız ad okunur");
  assert.equal(projeProfili(p(`Proje( kod: PRJ-Y, ad: "y" )`)), undefined);
});

// ── IKD-EDT-A07 · görünen ad ve öz kitaplığı / the shown name and the core library ──
test("Görünen adı yazılmamış ilanın adı bayrak taşımaz ve ilk satırı aşmaz; uzun satır iki noktada biter", () => {
  const ilan = (ne: string) => p(`Kitaplık( kod: KTP-X, yol: "x/", ne: ${ne} )`).bildirimler[0]!;
  assert.equal(binaIlanAdi(ilan('"""\n🇺🇸 The library of the core: the own records of the building.\n🇹🇷 Özün kitaplığı\n"""'), "KTP-X"), "The library of the core");
  assert.equal(binaIlanAdi(ilan('"🇹🇷 Özün kitaplığı"'), "KTP-X"), "Özün kitaplığı");
  // Bugünkü yazım değişmez: ad uzun çizgide biter ve kısaltmalar adı bölmez. / Today's spelling is unchanged: the name ends at the long dash, and abbreviations do not split it.
  for (const [ne, ad] of [
    ["📦 Depo kitaplığı — eski işler burada durur", "Depo kitaplığı"],
    ["Dr. Ayşe Kliniği — randevu ve hasta kayıtları burada yaşar", "Dr. Ayşe Kliniği"],
    ["A.Ş. ortak işleri — iki şirketin birlikte yürüttüğü projeler", "A.Ş. ortak işleri"],
    ["Atölye 2. kat ekibi — üretim planları ve günlük kayıtlar", "Atölye 2. kat ekibi"],
    ["Müşteri: Atılım — şantiye kayıtları ve hakediş dosyaları burada", "Müşteri: Atılım"],
    ["Müşteri: Atılım", "Müşteri: Atılım"],
  ] as const) assert.equal(binaIlanAdi(ilan(JSON.stringify(ne)), "KTP-X"), ad, ne);
  assert.equal(binaIlanAdi(p(`Kitaplık( kod: KTP-X, ad: "Depo", yol: "x/", ne: "Uzun bir açıklama: ayrıntı" )`).bildirimler[0]!, "KTP-X"), "Depo");
});

test("Öz kitaplığı yapıdan tanınır: Türkçe klasör her zaman, İngilizce klasör tip işaretçisinin rafını ilan ediyorsa", () => {
  assert.deepEqual(OWN_CORE, { tr: { folder: "oz", shelf: "siniflama" }, en: { folder: "core", shelf: "taxonomy" } });
  const ingilizce = (govde: string) => p(`ÇalışmaAlanı( kod: CAL-X, ad: "X" ) {\n  Kitaplık( kod: KTP-KAT, yol: "kat/", kat: 1, ne: "Kat" )\n${govde}\n}`);
  const dizinler = (program: ReturnType<typeof p>, dosya: string) => binaOku(program, dosya)?.ozDizinleri;
  assert.deepEqual(dizinler(p(BINA), "/is/ornek/ornek_anadizin.sar"), ["/is/ornek/oz"]);
  // İşaretçi rafını ilan eden `core` öz kitaplığıdır; kökün adı ne olursa olsun. / A `core` that declares the pointer shelf is the core library, whatever the root is called.
  const oz = ingilizce(`  Kitaplık( kod: KTP-CORE, yol: "core/", ne: "Core" ) {\n    Raf( kod: RAF-T, yol: "taxonomy/", ne: "Pointer" )\n  }`);
  assert.deepEqual(dizinler(oz, "/work/x/x_main.sar"), ["/work/x/oz", "/work/x/core"]);
  assert.deepEqual(dizinler(oz, "/is/x/x_anadizin.sar"), ["/is/x/oz", "/is/x/core"]);
  // Aynı adı taşıyan sıradan bir kitaplık öz kitaplığı sayılmaz. / An ordinary library with the same name is not the core library.
  const kod = ingilizce(`  Kitaplık( kod: KTP-ENGINE, ad: "Engine code", yol: "core/", ne: "Engine" ) {\n    Kitaplık( kod: KTP-SDK, yol: "sdk/", ne: "SDK" )\n  }`);
  assert.deepEqual(dizinler(kod, "/work/x/x_main.sar"), ["/work/x/oz"]);
});

// ── 🏛️ IKD-BIN-A05: YÖNETİM KATININ ÜÇ KUVVETİ (Founder kararı 2026-12-30) ─────────────────────
//   Yasama, yürütme ve yargı yalnız düğüm tiplerinden okunur; klasör ve proje adı okunmaz.
//   Legislature, executive and judiciary are read from node types alone.
const UC_KUVVET_TR: Array<readonly [string, string]> = [
  ["/y/yasa/anayasa.sar", 'Anayasa( kod: ANY-O, ad: "Örnek Anayasa", ne: "x" ) { Kural ilk( kod: KRL-1, ne: "İlk ilke" ) }'],
  ["/y/yasa/kararlar.sar", 'Karar( kod: KRR-1, ne: "Bir karar", karar: "k", gerekçe: "g", durum: kilitli )'],
  ["/y/is/plan/faz/1_dogus.sar", 'Faz( kod: FAZ-1, ad: "Doğuş", ne: "x" ) { Blok( kod: BLK-1, ad: "b", ne: "x" ) }'],
  ["/y/is/durum/durum_devir.sar", 'DurumKaydı( kod: DRM-Y, tarih: "2026-12-30", oturum: 1 ) { özet: "x" }'],
  ["/y/is/kadro/kartlar.sar", `Orkestrasyon( kod: ORK-Y, ne: "x" ) {
  Etmen( kod: ETM-LIDER, ad: "lider", tür: apex, uzmanlık: "yönetim", yetki: L4, bellek: paylaşık, ne: "Lider", uygular: KRL-1 )
}`],
  ["/y/denetim/kart.sar", 'Raf( kod: RAF-D, yol: "x/", ne: "x" ) { Etmen( kod: ETM-DENETCI, ad: "denetçi", tür: uzman, uzmanlık: "denetim", yetki: L5, bellek: izole, ne: "Bağımsız denetçi", uygular: KRL-1 ) }'],
  ["/y/denetim/hukumler/vitrin/hukumler.sar", `Hüküm( kod: HKM-1, ne: "Giriş formunun teslimi", sonuç: kabul, gerekçe: "g" )
Hüküm( kod: HKM-2, ne: "Ödeme ucunun teslimi", sonuç: ret, gerekçe: "g" )
Hüküm( kod: HKM-3, ne: "Kayıt formunun teslimi", sonuç: kabul, gerekçe: "g" )`],
  ["/y/denetim/guvenlik/bulgular.sar", 'Mekanizma( kod: MEK-G, ne: "x" ) { Güvenlik( kod: GVN-1, ne: "Oturum çerezi güvenli değil" ) }'],
];
const UC_KUVVET_EN: Array<readonly [string, string]> = [
  ["/y/law/constitution.sar", 'Constitution( id: ANY-O, name: "Sample Constitution", what: "x" ) { Rule first( id: KRL-1, what: "First principle" ) }'],
  ["/y/law/decisions.sar", 'Decision( id: KRR-1, what: "A decision", decision: "k", rationale: "g", status: locked )'],
  ["/y/work/plan/phase/1_foundation.sar", 'Phase( id: FAZ-1, name: "Foundation", what: "x" ) { Block( id: BLK-1, name: "b", what: "x" ) }'],
  ["/y/work/status/handover.sar", 'StatusRecord( id: DRM-Y, date: "2026-12-30", session: 1 ) { summary: "x" }'],
  ["/y/work/staff/cards.sar", `Orchestration( id: ORK-Y, what: "x" ) {
  Agent( id: ETM-LIDER, name: "lead", kind: apex, expertise: "management", access: L4, memory: shared, what: "Lead", applies: KRL-1 )
}`],
  ["/y/audit/card.sar", 'Shelf( id: RAF-D, path: "x/", what: "x" ) { Agent( id: ETM-DENETCI, name: "auditor", kind: specialist, expertise: "audit", access: L5, memory: isolated, what: "Independent auditor", applies: KRL-1 ) }'],
  ["/y/audit/verdicts/storefront/verdicts.sar", `Verdict( id: HKM-1, what: "Delivery of the sign-in form", result: accepted, rationale: "g" )
Verdict( id: HKM-2, what: "Delivery of the payment endpoint", result: rejected, rationale: "g" )
Verdict( id: HKM-3, what: "Delivery of the sign-up form", result: accepted, rationale: "g" )`],
  ["/y/audit/security/findings.sar", 'Mechanism( id: MEK-G, what: "x" ) { Security( id: GVN-1, what: "The session cookie is not secure" ) }'],
];

test("üç kuvvet: yasama yasa okumasının kendisidir; yürütme ve yargı yalnız tiplerden okunur, iki dilde aynı", () => {
  const oku = (ds: ReadonlyArray<readonly [string, string]>) => ucKuvvetOku(ds.map(([y, m]) => [y, p(m)] as const));
  const tr = oku(UC_KUVVET_TR), en = oku(UC_KUVVET_EN);
  // Yasama: yasa okumasıyla bayt bayt aynı.
  assert.deepEqual(tr.yasama, yasaOku(UC_KUVVET_TR.map(([y, m]) => [y, p(m)] as const)));
  assert.deepEqual(tr.yasama.karar.map((k) => k.kod), ["KRR-1"]);
  for (const [ad, k] of [["tr", tr], ["en", en]] as const) {
    assert.equal(k.yurutme.fazSayisi, 1, ad);
    assert.deepEqual(k.yurutme.durumlar.map((d) => d.kod), ["DRM-Y"], ad);
    assert.deepEqual(k.yurutme.kartlar.map((d) => d.kod), ["ETM-LIDER"], `${ad}: lider yürütmenin kartıdır`);
    assert.deepEqual(k.yargi.kartlar.map((d) => d.kod), ["ETM-DENETCI"], `${ad}: ${DENETCI_YETKISI} yetkili kart yargınındır`);
    assert.deepEqual(k.yargi.hukumler.map((d) => [d.kod, d.sonuc, d.klasor]), [["HKM-1", "kabul", ad === "tr" ? "vitrin" : "storefront"], ["HKM-2", "ret", ad === "tr" ? "vitrin" : "storefront"], ["HKM-3", "kabul", ad === "tr" ? "vitrin" : "storefront"]], ad);
    assert.deepEqual(k.yargi.sonuclar, [["kabul", 2], ["ret", 1]], ad);
    assert.deepEqual(k.yargi.bulgular.map((d) => d.kod), ["GVN-1"], `${ad}: Mekanizmanın sardığı bulgu da okunur`);
  }
  // Hüküm bir yasa kararı değildir: Kararlar grubuna karışmaz.
  assert.equal(tr.yasama.karar.some((k) => k.kod.startsWith("HKM-")), false);
});

test("üç kuvvet: boş proje üç kuvveti de boş taşır ve hiçbir klasör adı kuvveti belirlemez", () => {
  const bos = ucKuvvetOku([]);
  assert.deepEqual([bos.yurutme.fazSayisi, bos.yurutme.kartlar, bos.yargi.hukumler, bos.yargi.sonuclar, bos.yasama.karar], [0, [], [], [], []]);
  // Adı "denetim" olan klasördeki sıradan kart yürütmededir; adı "is" olan klasördeki L5 kart yargıdadır.
  const k = ucKuvvetOku([
    ["/y/denetim/kart.sar", p('Raf( kod: RAF-A, yol: "x/", ne: "x" ) { Etmen( kod: ETM-A, ad: "a", tür: uzman, uzmanlık: "x", yetki: L3, bellek: izole, ne: "A", uygular: KRL-1 ) }')] as const,
    ["/y/is/kart.sar", p('Raf( kod: RAF-B, yol: "x/", ne: "x" ) { Etmen( kod: ETM-B, ad: "b", tür: uzman, uzmanlık: "x", yetki: L5, bellek: izole, ne: "B", uygular: KRL-1 ) }')] as const,
  ]);
  assert.deepEqual([k.yurutme.kartlar.map((d) => d.kod), k.yargi.kartlar.map((d) => d.kod)], [["ETM-A"], ["ETM-B"]]);
});


test("IKD-BIN-A10 · yönetim katı ilan edilen en üst kattır; zemin yönetim katı sayılmaz", () => {
  assert.equal(yonetimKatiBul([0, 1, 2]), 2);
  assert.equal(yonetimKatiBul([1, 2, 3]), 3, "kat sayısı artınca yönetim yine en üsttedir");
  assert.equal(yonetimKatiBul([2]), 2, "ofisi olmayan binada tek kat yönetim katıdır");
  assert.equal(yonetimKatiBul([0]), undefined, "yalnız zemini olan binanın yönetim katı yoktur");
  assert.equal(yonetimKatiBul([]), undefined);
});
