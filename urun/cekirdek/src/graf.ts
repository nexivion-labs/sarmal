// ═══════════════════════════════════════════════════════════════════════════
// graf.ts — 🕸️ KANONİK GRAF YÜZÜ (VIT-GRAF-A01 · KOD-GRAF-YUZ)
//
//   "Graph dosyalardan çizilmez — derleyicinin çıktısıdır." Dış mühendis
//   gözlemi ORK-3 mimarimizi bağımsız doğruladı: dagKur zaten AST'den kanonik
//   Dag kurar; bu yüz onu DIŞA AÇIK determinist JSON'a seriler — IDE · AI
//   (MCP) · araçlar AYNI grafı okur, dosya taramaz. İki kenar ailesi:
//   içerme (kapsayan — Blok▸Faz▸Katman▸Adım) + bağımlılık (öncekiler/
//   sonrakiler). etki.ts yüz-deseni: SAF üretici + CLI kabuğu sarmal.ts'te.
//   STR-3.1: graph-DB YOK — Map+JSON bu ölçeği karşılar (~700 düğüm).
// ═══════════════════════════════════════════════════════════════════════════

import type { Dag, DagDugum, KarneOzeti } from "./dag.ts";
import { karneOzeti } from "./dag.ts";
import { etkiCoz } from "./etki.ts";
import { wordFor, type Lang } from "./vocabulary.ts";
import { voice, type Voice } from "./voice.ts";
import { ilkDilParcasi } from "./baslik.ts";   // IKD-BIN-A11: iki dilli metnin adı ilk dilden türer
import { DERS_DUNYASI } from "./kimlik.ts";   // OGR-5: ders dünyasının örnek çatısı özet yüzüne inmez (KPS-CAT-A02)

/** Tek düğümün dışa açık hâli — alan sırası SABİT (determinist çıktı). */
export interface GrafDugum {
  kod: string;
  /** KPS-KOD-A01 · ORK-4: kod kardeş projelerde ortaksa `kod` alanı `PRJ::KOD`
   *  anahtarıdır ve ilan edilen çıplak kod burada durur; ortak değilse alan hiç
   *  yazılmaz (tek projeli deponun çıktısı bayt bayt aynı kalır). */
  yerelKod?: string;
  tip: string;            // Adım · Katman · Faz · Blok …
  dosya: string;
  satır: number;
  durum?: string;
  kapsayan?: string;      // içerme kenarı (en yakın KOD'lu ata — türetilir, ORK-1.2)
  mevsim?: string;        // VIT-GRAF-A12: Blok'un bağlı olduğu Faz (zaman-ekseni aidiyeti — Faz'ın gerçek/sanal `çağır` çocuğundan türetilir, MIM-1.2)
  öncekiler: string[];    // bağımlılık kenarı (yazılı beyan + mekanik genişleme)
  sonrakiler: string[];   // ters-türetilmiş ardıllar (ORK-1.2 — .sar'a yazılmaz)
  hatırlatanlar?: string[];   // hatırlatıcı-rayı turu: bu düğüme `hatırlat` eden Hatırlatıcılar (yumuşak-kenar gelen · ileri-bağlama)
  hatırlatıyor?: string[];    // hatırlatıcı-rayı turu: bu düğümün `hatırlat` hedefleri (yumuşak-kenar giden)
  dayanıyor?: string[];       // RF-T6-A02 + Sol ①: Kural'ın dayandığı Kararlar (yumuşak-kenar giden)
  dayananlar?: string[];      // RF-T6-A02 + Sol ①: bu Karar'a dayanan Kurallar (yumuşak-kenar gelen — türetilir)
  klasör?: string;            // IKD-BIN-A11: dosyasını taşıyan en derin ilanlı klasör (Raf ya da Kitaplık — türetilir)
  içeriyor?: string[];        // IKD-BIN-A11 · ORK-2.2: yazılı `içerir` kenarının hedefleri (giden)
  içerenler?: string[];       // IKD-BIN-A11 · ORK-2.2: bu düğümü içerdiğini yazan düğümler (gelen — türetilir)
}

/**
 * IKD-BIN-A11 · bir klasörün dökümü: içeriği dosya dosya, her dosyada taşıdığı düğümlerin kodu, tipi ve
 * adıyla. İçerik iki bağdan gelir: klasörün dosyalarında kök düzeyinde tanımlı düğümler ve yazılı içerme
 * kenarının hedefleri. İçi boş klasör dökümde yer almaz.
 * The listing of one folder: its contents file by file, with the id, the type and the name of each node.
 */
export interface GrafKlasoru {
  kod: string;
  tip: string;
  /** Klasörün çözülmüş yolu; yolu olmayan bir düğüm yalnız yazılı kenarla içeriyorsa alan yazılmaz. */
  yol?: string;
  dosyalar: Array<{ dosya: string; düğümler: Array<{ kod: string; tip: string; ad?: string }> }>;
}

export interface GrafYuzu {
  kök?: string;           // alt-graf istendiyse odak düğüm
  düğümler: GrafDugum[];
  /** çözülmeyen kenar uçları — kopuk varken graf "tam" gibi DAVRANMAZ (dürüst çıktı). */
  kopuk: Dag["kopuk"];
  /** MIM-1.1 (KPS-CAT-A01): çatının rafı altında yaşayıp çatıya bağlanamayan
   *  Proje kökleri. Boş olduğunda alan hiç yazılmaz — tek projeli bir deponun
   *  graf çıktısı bu alandan tek bayt bile etkilenmez. */
  çatısız?: Dag["catisiz"];
  /** ORK-4 (KPS-KOD-A01): kardeş projelerde ortak kodlar — BEKLENEN durum, tanı
   *  değil; hangi kodun hangi Projelerde `PRJ::KOD` anahtarına alındığını söyler.
   *  Boşsa alan hiç yazılmaz. */
  ortakKod?: Dag["ortakKod"];
  /** ORK-4 (KPS-KOD-A01): aynı Proje kodunu taşıyan birden çok kök — ad alanı
   *  çoğalmıştır ve çevrim ayıramaz; susma burada adıyla görünür. Boşsa yazılmaz. */
  ayrışamayan?: Dag["ayrisamayan"];
  /** IKD-BIN-A11: içeriği olan klasörlerin dökümü. Boşsa alan hiç yazılmaz; köksüz tam JSON dökümünde de
   *  yazılmaz, çünkü orada her düğüm kendi `klasör` alanını zaten taşır ve döküm çıktıyı ikiye katlar. */
  klasörler?: GrafKlasoru[];
  özet: KarneOzeti;
}

/** IKD-BIN-A11 · bir düğümün üstleri: iç içe yazımın kapsayanı, dosyasının klasörü ve onu içerdiğini yazanlar. */
function ustler(d: DagDugum): string[] {
  return [...(d.kapsayan ? [d.kapsayan] : []), ...(d.klasör ? [d.klasör] : []), ...(d.içerenler ?? [])];
}

/** Dökümde görünen ad: `ad` alanı, yoksa `ne` metninin baştaki simgesi atılmış ilk parçası. */
function dokumAdi(d: DagDugum): string | undefined {
  if (d.ad) return d.ad;
  const ne = ilkDilParcasi(d.ne ?? "").replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "").replace(/\s+/g, " ").trim();
  const ilk = ne.split(/:\s|\s—\s|\.\s/)[0]!.replace(/\.$/, "").trim();
  if (!ilk) return undefined;
  return ilk.length > 80 ? `${ilk.slice(0, 78).trimEnd()}…` : ilk;
}

/** IKD-BIN-A11 · `içinde` kümesindeki klasörlerin dökümü; sıra kod, dosya ve düğüm koduyla kararlıdır. */
function klasorDokumu(dag: Dag, içinde: (kod: string) => boolean): GrafKlasoru[] {
  const uyeler = new Map<string, DagDugum[]>();
  const ekle = (klasor: string, d: DagDugum): void => {
    const liste = uyeler.get(klasor) ?? uyeler.set(klasor, []).get(klasor)!;
    if (!liste.includes(d)) liste.push(d);
  };
  for (const d of dag.dugumler.values()) {
    if (!içinde(d.kod)) continue;
    if (d.klasör) ekle(d.klasör, d);
    for (const k of d.içerenler ?? []) ekle(k, d);
  }
  const sonuc: GrafKlasoru[] = [];
  for (const [kod, liste] of uyeler) {
    const k = dag.dugumler.get(kod);
    if (!k || !içinde(kod)) continue;
    const dosyalar = new Map<string, DagDugum[]>();
    for (const d of liste) (dosyalar.get(d.dosya) ?? dosyalar.set(d.dosya, []).get(d.dosya)!).push(d);
    sonuc.push({
      kod, tip: k.tip, ...(k.klasörYolu !== undefined ? { yol: k.klasörYolu } : {}),
      dosyalar: [...dosyalar.entries()].sort((a, b) => a[0].localeCompare(b[0], "tr")).map(([dosya, ds]) => ({
        dosya,
        düğümler: ds.sort((a, b) => a.kod.localeCompare(b.kod, "tr")).map((d) => {
          const ad = dokumAdi(d);
          return { kod: d.kod, tip: d.tip, ...(ad ? { ad } : {}) };
        }),
      })),
    });
  }
  return sonuc.sort((a, b) => a.kod.localeCompare(b.kod, "tr"));
}

/** Alt-graf düğüm kümesi: kök + kapsadıkları + kapsayan zinciri (atalar) + ileri kapanış. */
function altKume(dag: Dag, kök: string): Set<string> {
  const küme = new Set<string>([kök]);
  // IKD-BIN-A11: yürüyüş üç bağ üzerinden yapılır (kapsayan, klasör, yazılı içerme kenarı) ve her düğüm bir
  // kez ziyaret edilir; yazılı bir kenar kendi atasını gösterse de yürüyüş sonlanır.
  const altlar = new Map<string, string[]>();
  for (const d of dag.dugumler.values()) {
    for (const u of ustler(d)) (altlar.get(u) ?? altlar.set(u, []).get(u)!).push(d.kod);
  }
  const asagi = [kök];                                       // kökün kapsadıkları ve içeriği
  while (asagi.length) {
    for (const alt of altlar.get(asagi.pop()!) ?? []) if (!küme.has(alt)) { küme.add(alt); asagi.push(alt); }
  }
  const yukari = [kök];                                      // kökün ataları (bağlam)
  const atalar = new Set<string>([kök]);
  while (yukari.length) {
    const d = dag.dugumler.get(yukari.pop()!);
    for (const u of d ? ustler(d) : []) if (!atalar.has(u) && dag.dugumler.has(u)) { atalar.add(u); küme.add(u); yukari.push(u); }
  }
  for (const kod of [...küme]) {                            // ileri kapanış (etkilenenler)
    const e = etkiCoz(dag, kod);
    if (e) for (const k of [...e.dogrudan, ...e.gecisli]) küme.add(k);
  }
  for (const kod of [...küme]) {                            // hatırlatıcı-rayı turu: hatırlat komşuları (yumuşak-kenar — HTR alt-grafta görünsün)
    const d = dag.dugumler.get(kod);
    if (d?.hatırlatanlar) for (const h of d.hatırlatanlar) küme.add(h);
    if (d?.hatırlatıyor) for (const t of d.hatırlatıyor) if (dag.dugumler.has(t)) küme.add(t);
    if (d?.dayananlar) for (const h of d.dayananlar) küme.add(h);                       // RF-T6-A02 + Sol ①
    if (d?.dayanıyor) for (const t of d.dayanıyor) if (dag.dugumler.has(t)) küme.add(t);
  }
  return küme;
}

/**
 * Dag → dışa açık graf (saf): düğümler `kod`'a göre sıralı, kenar listeleri
 * sıralı, kopuklar kaynak+hedefe göre sıralı → aynı girdi = AYNI çıktı (kanonik).
 * `kök` verilirse alt-graf (altKume); bilinmeyen kök → undefined (dürüst hata).
 */
export function grafCikar(dag: Dag, kök?: string): GrafYuzu | undefined {
  if (kök && !dag.dugumler.has(kök)) return undefined;
  const küme = kök ? altKume(dag, kök) : undefined;
  const içinde = (k: string): boolean => !küme || küme.has(k);

  const düğümler: GrafDugum[] = [...dag.dugumler.values()]
    .filter((d) => içinde(d.kod))
    .sort((a, b) => a.kod.localeCompare(b.kod, "tr"))
    .map((d) => ({
      kod: d.kod,
      ...(d.yerelKod ? { yerelKod: d.yerelKod } : {}),
      tip: d.tip, dosya: d.dosya, satır: d.satir,
      ...(d.durum ? { durum: d.durum } : {}),
      ...(d.kapsayan ? { kapsayan: d.kapsayan } : {}),
      ...(d.mevsim ? { mevsim: d.mevsim } : {}),
      öncekiler: [...d.oncekiler].sort((a, b) => a.localeCompare(b, "tr")),
      sonrakiler: [...d.sonrakiler].sort((a, b) => a.localeCompare(b, "tr")),
      ...(d.hatırlatanlar?.length ? { hatırlatanlar: [...d.hatırlatanlar].sort((a, b) => a.localeCompare(b, "tr")) } : {}),
      ...(d.hatırlatıyor?.length ? { hatırlatıyor: [...d.hatırlatıyor].sort((a, b) => a.localeCompare(b, "tr")) } : {}),
      ...(d.dayanıyor?.length ? { dayanıyor: [...d.dayanıyor].sort((a, b) => a.localeCompare(b, "tr")) } : {}),
      ...(d.dayananlar?.length ? { dayananlar: [...d.dayananlar].sort((a, b) => a.localeCompare(b, "tr")) } : {}),
      ...(d.klasör ? { klasör: d.klasör } : {}),
      ...(d.içeriyor?.length ? { içeriyor: [...d.içeriyor].sort((a, b) => a.localeCompare(b, "tr")) } : {}),
      ...(d.içerenler?.length ? { içerenler: [...d.içerenler].sort((a, b) => a.localeCompare(b, "tr")) } : {}),
    }));

  const kopuk = dag.kopuk
    .filter((k) => içinde(k.kaynak))
    .sort((a, b) => `${a.kaynak}→${a.hedef}`.localeCompare(`${b.kaynak}→${b.hedef}`, "tr"));

  // özet alt-graf üzerinden (filtreli mini-Dag — karne mantığı TEK kaynak kalır)
  const çatısız = dag.catisiz.filter((c) => içinde(c.proje));
  // KPS-KOD-A01: ortak kod ölçümü alt-grafta yalnız kümedeki anahtarlara iner.
  const ortakKod = dag.ortakKod
    .map((o) => ({ kod: o.kod, projeler: o.projeler.filter((p) => içinde(`${p}::${o.kod}`)) }))
    .filter((o) => o.projeler.length);
  const özetDag: Dag = küme
    ? { dugumler: new Map([...dag.dugumler].filter(([k]) => küme.has(k))), kopuk, oz: dag.oz, disProje: dag.disProje, catisiz: çatısız, ortakKod, ayrisamayan: dag.ayrisamayan }
    : dag;

  const klasörler = klasorDokumu(dag, içinde);
  return {
    ...(kök ? { kök } : {}), düğümler, kopuk,
    ...(çatısız.length ? { çatısız } : {}),
    ...(ortakKod.length ? { ortakKod } : {}),
    ...(dag.ayrisamayan.length ? { ayrışamayan: dag.ayrisamayan } : {}),
    ...(klasörler.length ? { klasörler } : {}),
    özet: karneOzeti(özetDag),
  };
}

const UNBOUND_REASON = "it lives under a shelf declared by the umbrella, but several ⟦ÇalışmaAlanı⟧ ids at the same depth contain it; the link is not unique and was not made";

/** Karne satırının İngilizce okuma yüzü; JSON grafın kendisi değişmez. / The scorecard line for an English reader; the graph JSON itself does not change. */
function scorecardText(o: KarneOzeti, y: Voice): string {
  const statuses = Object.entries(o.durumlar).map(([s, n]) => `${y.value("durum", s)} ${n}`).join(" · ");
  return `${o.dugum} nodes · ${o.adim} ${o.adim === 1 ? y.type("Adım") : y("⟦Adım⟧", "⟦Adım|s⟧")}${statuses ? ` (${statuses})` : ""}`;
}

/**
 * ÖZET YÜZÜ (BKM-MCP-A03). Tam graf bu depoda 436.698 karakter ve 19.194 satır
 * ölçülmüştür (2026-09-10); ilk dış kullanıcı 2026-09-05 tarihinde 55.916
 * karakterlik bir çıktının istemci sınırını aşıp dosyaya düştüğünü ve yalnız
 * kuyruğunu okuyabildiğini bildirmiştir. Sınırı aşan bir cevap, cevap değildir.
 *
 * Bu yüz SERİLEŞTİRİCİYİ DEĞİŞTİRMEZ — `grafYuz` olduğu gibi durur ve ayrıntı
 * isteyen onu çağırmaya devam eder. Özet, aynı `grafCikar` çekirdeğinden türer;
 * ikinci bir graf mantığı doğmaz (YUZ-1.2). İçerik üç bölümdür: karne, kök
 * kademesi (kapsayanı olmayan düğümler) ve tip dökümü. Ayrıntı kök koduyla
 * istenir ve çıktının son satırı bunu açıkça söyler, çünkü kırpılmış bir cevabın
 * nasıl açılacağını söylememek kullanıcıyı tahmine bırakır.
 */
export function grafOzetYuzu(g: GrafYuzu, ayrintiIpucu = 'graf { dizin, kok: "<KOD>" }', dil: Lang = "tr", names: Lang = "tr", fileNames: (file: string) => Lang | undefined = () => undefined): string {
  // `dil` cümleyi, `names` sayımların adlarını seçer; tek bir düğümün tipi ve durumu dosyasının dilindedir (`fileNames`).
  // `dil` picks the sentence, `names` the names in the counts; type and status of a single node follow its file (`fileNames`).
  const y = voice(dil, names), about = { tr: voice(dil, "tr"), en: voice(dil, "en") };
  const KOK_SINIRI = 40;
  // IKD-BIN-A11: bir klasörün içeriği kök değildir; yeri klasör dökümüdür.
  const kokler = g.düğümler.filter((d) => d.kapsayan === undefined && d.klasör === undefined && !d.içerenler?.length);
  const tipSayisi = new Map<string, number>();
  for (const d of g.düğümler) tipSayisi.set(d.tip, (tipSayisi.get(d.tip) ?? 0) + 1);
  const tipDokumu = [...tipSayisi.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"))
    .map(([tip, n]) => `${y.type(tip)} ${n}`)
    .join(" · ");
  const gosterilen = kokler.slice(0, KOK_SINIRI);
  const satirlar = [
    y("🕸️ GRAF — ÖZET KİPİ (varsayılan). Tam düğüm listesi ayrıntı kipindedir.",
      "🕸️ GRAPH — SUMMARY MODE (default). The full node list is in detail mode."),
    "",
    y(`📋 Karne: ${JSON.stringify(g.özet)}`, `📋 Scorecard: ${scorecardText(g.özet, y)}`),
    y(`🔢 Düğüm ${g.düğümler.length} · kök kademesi ${kokler.length} · kopuk uç ${g.kopuk.length}`,
      `🔢 Nodes ${g.düğümler.length} · root tier ${kokler.length} · dangling ends ${g.kopuk.length}`),
    y(`🗂️ Tip dökümü: ${tipDokumu || "(düğüm yok)"}`, `🗂️ Type breakdown: ${tipDokumu || "(no nodes)"}`),
    "",
    y(`🌱 KÖK KADEMESİ${kokler.length > KOK_SINIRI ? ` (ilk ${KOK_SINIRI})` : ""}:`, `🌱 ROOT TIER${kokler.length > KOK_SINIRI ? ` (first ${KOK_SINIRI})` : ""}:`),
    ...gosterilen.map((d) => {
      const own = about[fileNames(d.dosya) ?? names];
      return `   ${d.kod} [${own.type(d.tip)}]${d.durum ? ` · ${own.value("durum", d.durum)}` : ""} — ${d.dosya}:${d.satır}`;
    }),
    ...(kokler.length > KOK_SINIRI ? [y(`   … ${kokler.length - KOK_SINIRI} kök daha var (ayrıntı için kök kodu ver).`,
      `   … ${kokler.length - KOK_SINIRI} more roots (pass a root ⟦KOD~ID⟧ for detail).`)] : []),
  ];
  // IKD-BIN-A11: klasörlerin dökümü. Her klasör yolu, dosya sayısı ve düğüm sayısıyla tek satırdır; içeriğin
  // kendisi klasörün koduyla ayrıntı kipinde istenir.
  if (g.klasörler?.length) {
    const KLASOR_SINIRI = 40;
    satirlar.push("", y(`🗄️ KLASÖRLER — İÇERİĞİ OLANLAR (${g.klasörler.length})${g.klasörler.length > KLASOR_SINIRI ? ` (ilk ${KLASOR_SINIRI})` : ""}:`,
      `🗄️ FOLDERS — THOSE WITH CONTENTS (${g.klasörler.length})${g.klasörler.length > KLASOR_SINIRI ? ` (first ${KLASOR_SINIRI})` : ""}:`));
    for (const k of g.klasörler.slice(0, KLASOR_SINIRI)) {
      const dosya = k.dosyalar.length, dugum = k.dosyalar.reduce((n, f) => n + f.düğümler.length, 0);
      const own = about[fileNames(g.düğümler.find((d) => d.kod === k.kod)?.dosya ?? "") ?? names];
      satirlar.push(`   ${k.kod} [${own.type(k.tip)}] — ${k.yol !== undefined ? `${k.yol || "./"} · ` : ""}${y(`${dosya} dosya · ${dugum} düğüm`, `${dosya} ${dosya === 1 ? "file" : "files"} · ${dugum} ${dugum === 1 ? "node" : "nodes"}`)}`);
    }
    if (g.klasörler.length > KLASOR_SINIRI) satirlar.push(y(`   … ${g.klasörler.length - KLASOR_SINIRI} klasör daha.`, `   … ${g.klasörler.length - KLASOR_SINIRI} more folders.`));
  }
  if (g.kopuk.length) {
    const ilk = g.kopuk.slice(0, 10);
    satirlar.push("", y(`🔌 KOPUK UÇLAR${g.kopuk.length > 10 ? " (ilk 10)" : ""}:`, `🔌 DANGLING ENDS${g.kopuk.length > 10 ? " (first 10)" : ""}:`));
    for (const k of ilk) satirlar.push(`   ${k.kaynak} → ${k.hedef}`);
    if (g.kopuk.length > 10) satirlar.push(y(`   … ${g.kopuk.length - 10} kopuk uç daha.`, `   … ${g.kopuk.length - 10} more dangling ends.`));
  }
  // MIM-1.1 (KPS-CAT-A02): çalışma alanı projelerini ÇOCUKLARI olarak gösterir.
  // Kök kademesi listesi çatıyı gösterir fakat altındaki Projeleri göstermez,
  // çünkü onlar artık kök değildir; bağ ancak ayrıntı kipinde okunabiliyordu.
  // Bölüm yalnız en az bir Proje bağlayan ürün çatısı için basılır; ders
  // dünyasının örnek çatıları (OGR-5) özet yüzünü değiştirmez.
  const catiProjeleri = new Map<string, string[]>();
  for (const d of g.düğümler) {
    if (d.tip !== "Proje" || !d.kapsayan || DERS_DUNYASI.test(d.dosya)) continue;
    const ust = g.düğümler.find((u) => u.kod === d.kapsayan);
    if (ust?.tip !== "ÇalışmaAlanı") continue;
    catiProjeleri.set(ust.kod, [...(catiProjeleri.get(ust.kod) ?? []), d.kod]);
  }
  for (const [cati, projeler] of catiProjeleri) {
    satirlar.push("", y(`🏛️ ÇALIŞMA ALANI ${cati} — PROJELERİ (${projeler.length}):`, `🏛️ ⟦ÇalışmaAlanı⟧ ${cati} — its ⟦Proje⟧ roots (${projeler.length}):`));
    for (const p of projeler) satirlar.push(`   ${p}`);
  }
  // MIM-1.1 (KPS-CAT-A01): bağın kurulamadığı hâl susmaz — çatının altında
  // yaşayıp çatıya bağlanamayan Proje kökü burada adıyla görünür.
  if (g.çatısız?.length) {
    satirlar.push("", y(`🏛️ ÇATIYA BAĞLANAMAYAN PROJE KÖKÜ (${g.çatısız.length}):`, `🏛️ ⟦Proje⟧ ROOTS THAT COULD NOT BIND TO THE UMBRELLA (${g.çatısız.length}):`));
    for (const c of g.çatısız) satirlar.push(`   ${c.proje} — ${c.dosya}:${c.satir} · ${y(c.sebep, UNBOUND_REASON)}`);
  }
  // ORK-4 (KPS-KOD-A01): ortak kod BEKLENEN durumdur ve tanı değildir; yüz onu
  // ölçüm olarak basar ki "yüz müşterinin Kitaplığı nereye gitti" sorusunun
  // cevabı okunsun. Ayrışamayan kök ise çevrimin sustuğu yerdir ve susmaz.
  if (g.ortakKod?.length) {
    satirlar.push("", y(`🔀 KARDEŞ PROJELERDE ORTAK KOD (${g.ortakKod.length} · beklenen durum, tanı değil — her biri kendi Projesi altında \`PRJ::KOD\` anahtarıyla ayrı düğümdür):`,
      `🔀 ⟦KOD~ID⟧ SHARED BY SIBLING ⟦Proje⟧ ROOTS (${g.ortakKod.length} · an expected state, not a diagnostic — each is a separate node under its own ⟦Proje⟧ with the \`PRJ::KOD\` key):`));
    for (const o of g.ortakKod) satirlar.push(`   ${o.kod} → ${o.projeler.join(" · ")}`);
  }
  if (g.ayrışamayan?.length) {
    satirlar.push("", y(`⚠️ AD ALANI OLMADAN AYRIŞAMAYAN PROJE KÖKÜ (${g.ayrışamayan.length} · aynı Proje kodu birden çok kökte ilanlı; \`PRJ::KOD\` iki kökü birden gösterdiği için çevrim bu kökleri AYIRAMADI ve ilk tanım kazandı):`,
      `⚠️ ⟦Proje⟧ ROOTS THAT CANNOT BE SEPARATED WITHOUT A NAMESPACE (${g.ayrışamayan.length} · the same ⟦Proje⟧ ⟦KOD~ID⟧ is declared in several roots; because \`PRJ::KOD\` points to both, the conversion COULD NOT SEPARATE them and the first definition won):`));
    for (const a of g.ayrışamayan) satirlar.push(`   ${a.kod} — ${a.dosyalar.join(" · ")}`);
  }
  satirlar.push("", y(`🔍 AYRINTI: bir düğümün tam alt-grafını (kapsadıkları · ataları · ileri kapanışı) almak için ${ayrintiIpucu} çağır.`,
    `🔍 DETAIL: to get a node's full subgraph (what it contains · its ancestors · its forward closure) call ${ayrintiIpucu}.`));
  return satirlar.join("\n") + "\n";
}

/** JSON yüzü (saf render): 2-boşluk girintili, determinist. */
export function grafYuz(dag: Dag, kök?: string, lang: Lang = "tr"): string | undefined {
  const g = grafCikar(dag, kök);
  return g ? grafJson(g, lang) : undefined;
}

/** Graf JSON'unun İngilizce anahtarları. / The English keys of the graph JSON. */
const GRAPH_KEYS: Readonly<Record<string, string>> = {
  kök: "root", düğümler: "nodes", kopuk: "broken", çatısız: "unbound", ortakKod: "sharedIds", ayrışamayan: "inseparable", özet: "summary",
  "kod": "id", yerelKod: "localId", tip: "type", dosya: "file", satır: "line", satir: "line", sutun: "column", durum: "status", kapsayan: "parent", mevsim: "phase",
  öncekiler: "before", sonrakiler: "after", hatırlatanlar: "remindedBy", hatırlatıyor: "reminds", dayanıyor: "basedOn", dayananlar: "basisFor",
  klasör: "folder", içeriyor: "contains", içerenler: "containedBy", klasörler: "folders", yol: "path", ad: "name",
  kaynak: "source", hedef: "target", kenar: "edge", proje: "project", sebep: "reason", projeler: "projects", dosyalar: "files", dugum: "nodes", adim: "steps", durumlar: "statuses",
};

/** Grafın JSON'u projenin sözcükleriyle; Türkçede bayt bayt bugünküdür. / The graph as JSON in the words of the project. */
export function grafJson(g: GrafYuzu, lang: Lang): string {
  // IKD-BIN-A11: köksüz tam dökümde klasör bölümü yazılmaz; her düğüm kendi `klasör` alanını taşır.
  if (!g.kök && g.klasörler) { const { klasörler: _klasorler, ...yalin } = g; g = yalin; }
  const english = (value: unknown, key = ""): unknown => {
    if (Array.isArray(value)) return value.map((one) => english(one));
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [key === "durumlar" ? wordFor(k, "value", "en", "durum") : GRAPH_KEYS[k] ?? k, english(v, k)]));
    }
    if (typeof value !== "string") return value;
    return key === "tip" ? voice("en").type(value) : key === "durum" ? wordFor(value, "value", "en", "durum") : key === "kenar" ? wordFor(value, "field", "en") : key === "sebep" ? voice("en")(value, UNBOUND_REASON) : value;
  };
  return JSON.stringify(lang === "en" ? english(g) : g, null, 2) + "\n";
}
