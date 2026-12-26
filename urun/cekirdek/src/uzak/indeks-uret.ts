// ═══════════════════════════════════════════════════════════════════════════
// uzak/indeks-uret.ts — uzak MCP sunucusunun ön-hesaplı indeksini üretir
//
//   Kullanım (urun/cekirdek dizininde):
//     node src/uzak/indeks-uret.ts [--kok ../..] [--cikti dist/uzak-paket]
//                                   [--depo nexivion-labs/sarmal] [--islem <sha>] [--zaman <iso>]
//
//   Motor bir kez yüklenir; depoya bağlı her araç için her anahtarın cevabı
//   motorun kendi çekirdek işlevleriyle (ya da `isle` ile) üretilir ve yerel
//   yollar "sahip/depo/..." biçimine çevrilir. Paket düzeni indeks.ts'tedir.
//   GitHub Actions bunu `main`'e her itişte koşturur; çalışma zamanında
//   sunucu GitHub'a hiç gitmez ve hiçbir sır taşımaz.
// ═══════════════════════════════════════════════════════════════════════════

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc, uzakKokleriniAyarla } from "./kip.ts";
import type { Dugum } from "../sozdizim.ts";
import { DUGUM_ISARETI, INDEKS_SURUMU, KOVA_SAYISI, kovaAdi, kucuk, languageFolder, type AracSonucu, type IndeksMeta } from "./indeks.ts";
// Giriş adı ölçütü (MIM-3) tek çözücüden okunur. Durağan ithalat uzak kip
// açılmadan önce değerlendirilir; kimlik.ts ve ithal ettikleri (belirteçleyici,
// ayrıştırıcı) kip bayrağını okumadığı için bu sıra motorun davranışını değiştirmez.
import { girisSinifi } from "../kimlik.ts";

// mcp.ts içe alınmadan ÖNCE: stdio döngüsü kurulmaz, motor uzak kip kurallarıyla çalışır.
uzakKipiAc();

/** Motorun canlı araçlar için okuduğu kanon klasörleri (depo köküne göre). */
export const KANON_KLASORLERI = ["yasa", "oz", "ogreti"];
/** Kanon kopyasına alınan uzantılar; Workers paketi bunları metin modülü olarak taşır. */
const KANON_UZANTILARI = /\.(sar|md|json|txt)$/;

export interface UretimAyari {
  /** İndekslenen deponun diskteki kökü. */
  readonly kok: string;
  /** Paketin yazılacağı dizin (önce silinir). */
  readonly cikti: string;
  readonly depo: string;
  readonly islem: string;
  readonly zaman: string;
  /** Kanonun kopyalanacağı kök; verilmezse motorun bulunduğu depo. */
  readonly kanonKoku?: string;
}

export interface UretimOzeti {
  readonly anahtar: Record<string, number>;
  readonly dosya: number;
  readonly bayt: number;
}

const MOTOR_DEPOSU = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

export async function indeksUret(ayar: UretimAyari): Promise<UretimOzeti> {
  const kok = resolve(ayar.kok);
  uzakKokleriniAyarla([kok]);
  const { isle, prepareTree } = await import("../mcp.ts");
  const { programHaritasi } = await import("../sef.ts");
  const { dagKur } = await import("../dag.ts");
  const { adAlaniKapisi } = await import("../denetci.ts");
  const { grafCikar } = await import("../graf.ts");
  const { etkiMetni } = await import("../etki.ts");
  const { dizindenIndeks, gezinRaporu, dosyaOkuGuvenli, GERIBILDIRIM_KANALLARI, projeKapsamlari, sahipProjeKapsami } = await import("../kimlik.ts");
  const { CIKTI_DILLERI } = await import("../cevir.ts");
  const { belirtecMemosuyla } = await import("../belirtec.ts");
  const { findProjectLanguage } = await import("../project-language.ts");
  const { programsLanguage, voice } = await import("../voice.ts");

  // Yerel kök yolu → "sahip/depo". Motorun çıktısındaki her mutlak yol bu kökten başlar.
  const sade = (t: string): string => t.split(`${kok}/`).join(`${ayar.depo}/`).split(kok).join(ayar.depo);
  const sadeSonuc = (s: AracSonucu): AracSonucu => JSON.parse(sade(JSON.stringify(s))) as AracSonucu;
  let no = 0;
  const cagirDilde = (lang: string) => (name: string, args: Record<string, unknown>): AracSonucu => {
    const c = isle({ jsonrpc: "2.0", id: ++no, method: "tools/call", params: { name, arguments: { ...args, lang } } }) as { result?: AracSonucu; error?: { message: string } } | null;
    if (!c?.result) throw new Error(`✖ ${name} cevap vermedi: ${c?.error?.message ?? "boş"}`);
    return sadeSonuc(c.result);
  };
  const metin = (text: string, isError: boolean): AracSonucu => ({ content: [{ type: "text", text: sade(text) }], isError });

  // Yalnız boş bir klasör ya da önceki bir paket silinir; yanlış verilen --cikti başka bir klasörü yok etmez.
  if (existsSync(ayar.cikti) && readdirSync(ayar.cikti).length && !existsSync(join(ayar.cikti, "meta.json"))) {
    throw new Error(`✖ '${ayar.cikti}' boş değil ve bir uzak indeks paketi değil (meta.json yok); silinmedi.`);
  }
  rmSync(ayar.cikti, { recursive: true, force: true });
  mkdirSync(ayar.cikti, { recursive: true });
  let dosya = 0;
  let bayt = 0;
  const yaz = (yol: string, icerik: string): void => {
    const tam = join(ayar.cikti, yol);
    mkdirSync(dirname(tam), { recursive: true });
    writeFileSync(tam, icerik);
    dosya++;
    bayt += Buffer.byteLength(icerik);
  };
  const anahtar: Record<string, number> = {};
  const kovala = (arac: string, girdiler: Iterable<[string, unknown]>): void => {
    const kovalar = new Map<string, Record<string, unknown>>();
    let n = 0;
    for (const [k, v] of girdiler) {
      const ad = kovaAdi(k);
      let kova = kovalar.get(ad);
      if (!kova) kovalar.set(ad, (kova = {}));
      kova[k] = v;
      n++;
    }
    for (const [ad, kova] of kovalar) yaz(`indeks/${arac}/${ad}.json`, JSON.stringify(kova));
    anahtar[arac] = n;
  };

  const programlar = programHaritasi(kok);
  if (!programlar.size) throw new Error(`✖ '${kok}' altında .sar dosyası yok.`);
  prepareTree(kok, programlar);
  const kapi = adAlaniKapisi(programlar, kok);
  const dagGraf = dagKur(programlar, { adAlaniCozulur: (h: string, d: string) => kapi.cozulur(h, d) });   // grafAraci ile aynı
  const dag = dagKur(programlar);                                                                          // etkiAraci ile aynı
  const kimlik = dizindenIndeks(kok);

  // ── gezin · etki: KOD anahtarlı (mcp.ts gezinAraci · etkiAraci ile aynı gövde)
  const kodlar = new Set<string>([...dag.dugumler.keys()]);
  for (const t of kimlik.tumTanimlar()) kodlar.add(t.kod);
  for (const a of kimlik.tumAdaylar()) kodlar.add(a.kod);
  const sirali = [...kodlar].sort();
  const adimlar = [...dag.dugumler.values()].filter((d: { tip?: string }) => d.tip === "Adım").map((d: { kod: string }) => d.kod).sort();
  const sarlar = [...programlar.keys()].map((e) => relative(kok, resolve(kok, e))).sort();
  const names = findProjectLanguage(kok) ?? programsLanguage(programlar.values());
  // Cümle taşıyan cevaplar iki dilde üretilir; graf ile arama tablosu cümle taşımaz ve bir kez yazılır.
  // Answers with sentences are made in both languages; the graph and the search table hold none and are written once.
  // Aynı dosya binlerce anahtar için yeniden okunur; belirteçleri bu bölüm boyunca saklanır. / The same file is read for thousands of
  // keys, so its tokens are kept during this part.
  belirtecMemosuyla(() => { for (const lang of CIKTI_DILLERI) {
    const cagir = cagirDilde(lang), y = voice(lang, names), klasor = languageFolder(lang);
    kovala(`${klasor}gezin`, sirali.map((k) => {
      const r = gezinRaporu(kimlik, k, dosyaOkuGuvenli, undefined, undefined, lang);
      return [k, metin(r, r.startsWith("✖"))];
    }));
    const ETKI_EKI = y("\n🧭 Listedeki bir KOD'un tanımına/atıflarına gitmek için: gezin { kod, dizin } (F12'nin ajan hâli).",
      "\n🧭 To open the definition and references of a node in the list: gezin { kod, dizin } (the agent counterpart of F12).");
    kovala(`${klasor}etki`, sirali.map((k) => {
      const m = etkiMetni(dag, k, lang, names);
      return [k, metin(m + ETKI_EKI, m.startsWith("✖"))];
    }));

    // ── sef: Adım anahtarlı (bağlam montajı referans dosyalarını diskte doğrular; isle ile üretilir)
    kovala(`${klasor}sef`, adimlar.map((k) => [k, cagir("sef", { dizin: kok, adim: k })]));

    // ── denetle { yol }: deponun her .sar dosyası, ağaçlı ve ağaçsız
    kovala(`${klasor}denetle`, sarlar.flatMap((f) => [
      [f, cagir("denetle", { yol: join(kok, f) })] as [string, unknown],
      [`${f}#agac`, cagir("denetle", { yol: join(kok, f), agac: true })] as [string, unknown],
    ]));

    // ── tek cevaplı araçlar ve boş argüman cevapları
    yaz(`${klasor}tek.json`, JSON.stringify({
      graf: cagir("graf", { dizin: kok }),
      karne: cagir("karne", { dizin: kok }),
      iskelet: cagir("iskelet", { dizin: kok }),
      "bos/gezin": cagir("gezin", { dizin: kok, kod: "" }),
      "bos/etki": cagir("etki", { dizin: kok, kod: "" }),
      "bos/sef": cagir("sef", { dizin: kok, adim: "" }),
      "bos/bul": cagir("bul", { dizin: kok, metin: "" }),
    }));
  } });

  // ── graf: düğüm tablosu bir kez, kök başına yalnız bit dizisi ve iskelet
  const tam = grafCikar(dagGraf)!;
  const sira = tam.düğümler.map((d: { kod: string }) => d.kod);
  const yer = new Map<string, number>(sira.map((k: string, i: number) => [k, i]));
  const girinti = (o: unknown): string => JSON.stringify(o, null, 2).split("\n").map((l) => "    " + l).join("\n");
  yaz("sicak/graf-dugumler.json", JSON.stringify(tam.düğümler.map((d: unknown) => sade(girinti(d)))));
  kovala("graf", (sira as string[]).map((k) => {
    const g = grafCikar(dagGraf, k)!;
    const bit = new Uint8Array(Math.ceil(sira.length / 8));
    for (const d of g.düğümler) { const i = yer.get(d.kod)!; bit[i >> 3]! |= 1 << (i & 7); }
    return [k, [Buffer.from(bit).toString("base64"), sade(JSON.stringify({ ...g, düğümler: DUGUM_ISARETI }, null, 2))]];
  }));

  // ── bul: tarama tablosu (mcp.ts bulAraci ile aynı alanlar ve öncelik)
  const kapsamlar = projeKapsamlari(programlar);
  const cokProjeli = new Set(kapsamlar.map((k: { kod: string }) => k.kod)).size > 1;
  const satirlar: string[][] = [];
  const bulY = voice("tr", names);   // dosyadaki adlar / names as in the files
  for (const [etiket, program] of programlar) {
    const projeEtiketi = cokProjeli ? (() => { const p = sahipProjeKapsami(etiket, kapsamlar)?.kod; return p ? `[${p}] ` : "[çatı] "; })() : "";
    const gez = (d: Dugum): void => {
      const p = (ad: string): string | undefined => d.parametreler.find((x) => x.ad === ad)?.deger.metin;
      const kod = p("kod");
      const r = [sade(`${projeEtiketi}${etiket}:${d.satir}:${d.sutun}  [${bulY.type(d.ad)}${kod ? ` ${kod}` : ""}] `)];
      const ekle = (alan: string, v: string | undefined): void => { if (v) r.push(bulY.field(alan), v, kucuk(v, names)); };
      ekle("kod", kod);
      ekle("ad", p("ne") ?? p("ad"));
      ekle("görev", d.ozellikler.find((x) => x.ad === "görev")?.deger.metin);
      ekle("belge", d.belge);
      for (const k of GERIBILDIRIM_KANALLARI) ekle(k, p(k) ?? d.ozellikler.find((x) => x.ad === k)?.deger.metin);
      satirlar.push(r);
      for (const c of d.cocuklar) gez(c);
    };
    for (const b of program.bildirimler) gez(b);
  }
  yaz("sicak/bul.json", JSON.stringify({ n: programlar.size, s: satirlar }));
  anahtar.bul = satirlar.length;

  // ── kanon kopyası: canlı araçlar (ogret · kavram · kurallar · siniflama · basla · bicimle · prizma · denetle { kaynak })
  const kanonKoku = resolve(ayar.kanonKoku ?? MOTOR_DEPOSU);
  const kopyala = (d: string): void => {
    for (const g of readdirSync(d, { withFileTypes: true })) {
      if (g.name.startsWith(".")) continue;
      const yol = join(d, g.name);
      if (g.isDirectory()) kopyala(yol);
      else if (KANON_UZANTILARI.test(g.name)) {
        const hedef = join(ayar.cikti, "kanon", relative(kanonKoku, yol));
        mkdirSync(dirname(hedef), { recursive: true });
        copyFileSync(yol, hedef);
        dosya++;
        bayt += statSync(yol).size;
      }
    }
  };
  for (const k of KANON_KLASORLERI) kopyala(join(kanonKoku, k));

  const meta: IndeksMeta = { surum: INDEKS_SURUMU, depo: ayar.depo, islem: ayar.islem, zaman: ayar.zaman, kova: KOVA_SAYISI, ...(names === "en" ? { names } : {}) };
  yaz("meta.json", JSON.stringify(meta, null, 2) + "\n");
  return { anahtar, dosya, bayt };
}

/** Varlık girişi (MIM-3): ölçüt tek çözücüdedir (kimlik.ts girisSinifi). */
const girisMi = (ad: string): boolean => girisSinifi(ad) !== undefined;

/**
 * Kökün dışındaki varlık girişleri: üst dizinlerde ve kardeş dizinlerde. Motor bir
 * çatı (birden çok kök) içinde koşarsa kardeş kökleri de çözebilir; yayın paketine
 * başka bir deponun içeriği girmesin diye üretici bunları bulursa durur.
 */
export function disGirisler(kok: string): string[] {
  const bulunan: string[] = [];
  const oku = (d: string): string[] => { try { return readdirSync(d); } catch { return []; } };
  const k = resolve(kok);
  let d = dirname(k);
  for (let i = 0; i < 12; i++) {
    for (const g of oku(d)) if (girisMi(g)) bulunan.push(join(d, g));
    const ust = dirname(d);
    if (ust === d) break;
    d = ust;
  }
  const ust = dirname(k);
  for (const kardes of oku(ust)) {
    const yol = join(ust, kardes);
    if (yol === k) continue;
    try { if (!statSync(yol).isDirectory()) continue; } catch { continue; }
    for (const g of oku(yol)) if (girisMi(g)) bulunan.push(join(yol, g));
  }
  return bulunan;
}

// ── komut satırı
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (ad: string): string | undefined => {
    const i = process.argv.indexOf(`--${ad}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  // Yayın paketi yalnız GitHub Actions'ta üretilir; yerelde deneme açıkça istenir.
  if (process.env.GITHUB_ACTIONS !== "true" && !process.argv.includes("--yerel-deneme")) {
    console.error("✖ Yayın paketi yalnız GitHub Actions'ta üretilir. Yerelde denemek için --yerel-deneme ver; o paket yayımlanmamalıdır.");
    process.exit(1);
  }
  const kok = arg("kok") ?? MOTOR_DEPOSU;
  const dis = disGirisler(kok);
  if (dis.length) {
    console.error(`✖ Kökün dışında varlık girişi var; motor kardeş kökleri çözebilir, paket üretilmedi:\n${dis.map((y) => `  ${y}`).join("\n")}`);
    process.exit(1);
  }
  const basla = Date.now();
  const ozet = await indeksUret({
    kok,
    cikti: arg("cikti") ?? "dist/uzak-paket",
    depo: arg("depo") ?? "nexivion-labs/sarmal",
    islem: arg("islem") ?? process.env.GITHUB_SHA ?? "yerel",
    zaman: arg("zaman") ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  });
  console.log(`✔ Uzak indeks üretildi: ${ozet.dosya} dosya · ${Math.round(ozet.bayt / 1024)} KB · ${Math.round((Date.now() - basla) / 1000)} sn`);
  for (const [a, n] of Object.entries(ozet.anahtar)) console.log(`  ${a}: ${n}`);
}
