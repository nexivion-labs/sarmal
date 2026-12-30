#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// sarmal.ts — Komut girişi (CLI · #6 IDA dogfood: gerçek `sarmal` bin'i — tanı
//   mesajlarındaki "sarmal denetle/başla/--iskelet" artık GERÇEK komut. Kurulum:
//   cd cekirdek && npm link  →  `sarmal` global. node 22.6+ .ts'i native strip eder.)
//
//   Kullanım:
//     node src/sarmal.ts <dosya.sar>                    → ağaç + drift denetimi
//     node src/sarmal.ts <dosya.sar> --iskelet <hedef>  → klasör/dosya üret
//     node src/sarmal.ts denetle <dizin>                → proje dizinini denetle (Kapı 2)
//
//   Çıkış kodu (TEK sözleşme — RPR-1 bulgusu ile birleştirildi):
//     0 temiz/yalnız-uyarı · 1 kullanım hatası · 2 söz dizim hatası · 4 drift (hata).
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { join, dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { belirtecle, SozDizimHatasi } from "./belirtec.ts";
import { ayristir } from "./ayristirici.ts";
import { agaciYaz } from "./yazdir.ts";
import { dogrula } from "./dogrulayici.ts";
import { siniflamaYukle, siniflamaOrtuMerge, siniflamaOrtuYukle, taksonomiMd, taksonomiBlokUygula } from "./siniflama.ts";
import { iskeletPlani, iskeletYaz } from "./iskeletci.ts";
import { adAlaniKapisi, programlariYukle, anadizinBul } from "./denetci.ts";
import { sefKomutu, programHaritasi } from "./sef.ts";
import { karneRaporu } from "./karne.ts";   // EMJ-A05: karne raporu yüzü (CLI ve MCP aynı çekirdek)
import { gezinKomutu } from "./kimlik.ts";   // EKL-F11-A05: F12/⇧F12'nin CLI ikizi · kanıt-ekseni turu: denetim metin-atıf gözü
import { donguKos, donguIzle } from "./makro-dongu.ts";   // ORK-3.3: makro-döngü koşucusu
import { sefDogrulaKomutu } from "./sozlesme.ts";
import { sefDonguKomutu, sefAkisKomutu, sefParalelKomutu, demoEtmenYap, adimEtiketiBul, programlariTopla } from "./dongu.ts";
import type { DonguSonuç, SonYaz, KomutEk } from "./dongu.ts";
import { adimGeriYaz, adimDurumYaz, muhurDurum } from "./koniYaz.ts";
import { izliEtmenYap } from "./kopru/iz.ts";
import { sefRbacKomutu } from "./rbac.ts";
import { taniKodCoz } from "./tani-sicili.ts";   // göç motor turu A02 kapanışı · Karar A: katlanmış arama adı girdide çözülür
import { sefGatewayKomutu } from "./gateway.ts";
import { nvidiaEtmenYap, sefAracKanitKomutu, üretimKöprüsüYap } from "./kopru/nvidia.ts";
import { ligKomutu, LIG_MODELLER } from "./kopru/lig.ts";
import { dagKur, dagTanilari, motorSirala, topolojikSira, blokRayi, secilebilirAdimlar, dugumYokMetni } from "./dag.ts";
import { denetimKos } from "./denetim.ts";   // saf denetim çekirdeği — bu kabuk yalnız sunum yapar
import { icindekilerBloku } from "./icindekiler.ts";   // MD içindekiler çekirdeği (eski defter üreticisinden devralındı)
// ⚡ Tek komutun kullandığı büyük modüller (belge-yuzleri, kanon-tutarlilik, translate-project, mcp-metinleri) o komutun
// kendi dalında yüklenir; denetim onları okumadan başlar.
// ⚡ Large modules that serve a single command are loaded in the branch of that command, so the check starts without them.

// `--gercek` bayrağı → demo-stub yerine GERÇEK NVIDIA etmeni enjekte (STR-3 köprü).
// `--iz` bayrağı → EtmenÇağır izleme-sarmalayıcıyla sarılır (HALKA-IZLE-A01):
// her çağrı .sarmal/trace/<koşu>.jsonl'e HAM kaydedilir (tam şeffaflık).
//
// 🔌 kanıt-ekseni turu: köprü ÜRETİM YOLUNA bağlandı. Eskiden `nvidiaEtmenYap()` ARGÜMANSIZ
// çağrılıyordu → köprü undefined → `tools` API'ye HİÇ gitmiyordu → tek tur, tek JSON,
// SIFIR araç. Araçlar (dosya-oku · dosya-yaz · test-koş) vardı ama üretim yolunda
// kimse onlara ulaşamıyordu; köprü yalnız `sef-arac-kanit` demo komutunda veriliyordu.
// Artık üretimKöprüsüYap(dizin) enjekte edilir: katalog + FAIL-CLOSED izin matrisi
// (üretici yazar/sınar · denetçi YAZAMAZ) + kök-sınırlı yürütücüler.
// ⚠️ `dizin` = araçların diske dokunabileceği TEK alan. Repo kökünde --gercek koşmak,
// üreticiye repo üzerinde yazma izni vermektir — gerçek koşular tek-kullanımlık
// fikstür dizininde yapılır (kanıt-ekseni turu).
function etmenSeç(dizin = ".") {
  const gercek = args.includes("--gercek");
  const taban = gercek ? nvidiaEtmenYap(üretimKöprüsüYap(dizin)) : demoEtmenYap();
  if (!args.includes("--iz")) return taban;
  const dosya = join(dizin, ".sarmal", "trace", `kosu-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
  console.log(T.traceOn(dosya));
  return izliEtmenYap(taban, {
    dosya,
    model: gercek ? (process.env.NVIDIA_MODEL ?? "meta/llama-3.3-70b-instruct") : "demo-stub",
  });
}

// Dalga 3 kabuk ekleri: --guvenlik (üçüncü halka · GUV-A03) + --yaz başlangıç
// durum-yayını (IZLE-A02: koşu başlarken durum: geliştirmede — panel anlık görür).
function komutEkSeç(dizin: string, sozlesmeDizin?: string): KomutEk {
  const guvenlikAktif = args.includes("--guvenlik") ? true : undefined;
  let onBasla: KomutEk["onBasla"];
  if (args.includes("--yaz")) {
    onBasla = (adimKod: string): void => {
      const etiket = adimEtiketiBul(programlariTopla(dizin, sozlesmeDizin), adimKod);
      if (!etiket) return;
      const s = adimDurumYaz(join(dizin, etiket), adimKod, "geliştirmede", undefined, LANG);
      console.log(s.yazildi ? T.statusPublished(etiket, adimKod, "geliştirmede") : T.statusSkipped(s.sebep));
    };
  }
  // kanıt-ekseni turu: kontrol-noktası disk I/O'su KABUKTA yaşar — dongu.ts `node:fs`siz
  // kalır (döngü diske bakmaz; köprü sicili diske bakar, döngü sicili okur).
  const knDeposu: KomutEk["knDeposu"] = {
    oku: (yol) => (existsSync(yol) ? readFileSync(yol, "utf8") : undefined),
    yaz: (yol, içerik) => { mkdirSync(dirname(yol), { recursive: true }); writeFileSync(yol, içerik, "utf8"); },
  };
  return { guvenlikAktif, onBasla, knDeposu };
}

// `--yaz` bayrağı → koşu kararı plana geri yazılır (STR-4 · sonYaz enjeksiyonu —
// dongu koniYaz'ı BİLMEZ, döngüsel-import yok; kabuk bağlar).
function geriYaziciSeç(dizin: string, sozlesmeDizin?: string): SonYaz | undefined {
  if (!args.includes("--yaz")) return undefined;
  return (adimKod: string, sonuç: DonguSonuç): void => {
    const etiket = adimEtiketiBul(programlariTopla(dizin, sozlesmeDizin), adimKod);
    if (!etiket) { console.error(T.writeStepMissing(adimKod)); return; }
    const gy = adimGeriYaz(join(dizin, etiket), adimKod, sonuç, {
      tarih: new Date().toISOString().slice(0, 10),
      model: process.env.NVIDIA_MODEL ?? (args.includes("--gercek") ? "meta/llama-3.3-70b-instruct" : "demo-stub"),
    }, LANG);
    console.log(gy.yazildi ? T.planUpdated(etiket, muhurDurum(sonuç.mühür)) : T.planNotUpdated(gy.sebep));
  };
}
import { ebediEnvanter, RULE_LOCK_FILES, ruleLockText } from "./kuralci.ts";
import { belgeMd } from "./belgele.ts";
import { yansıt, type Yüz } from "./prizma.ts";
import { prizmaMd } from "./prizma-md.ts";
import { agacYüz, agacBlokUygula, MissingTreeRootError } from "./agac.ts";
import { etkiMetni } from "./etki.ts";
import { grafYuz } from "./graf.ts";
import { programsLanguage } from "./voice.ts";
import { sablonMetni, sablonTurleri, mimariDiyalog } from "./sablon.ts";
import { designmdTema, temaDesignmd } from "./tema-designmd.ts";
import { conceptPath } from "./concept-names.ts";
import { cevir, CIKTI_DILI_ORTAM_DEGISKENI, wordKind } from "./cevir.ts";
import { yonergeIkiziDenetle, ikizRaporu, YONERGE_IKIZLERI, yokSaymaRaporu } from "./yonerge-ikizi.ts";   // KYN-MTR-A02: yönerge ikizi nöbeti kök kapısıdır, varlık denetiminden ayrıdır
import { kokYuzeyiDenetle, kokYuzeyiRaporu } from "./kok-yuzeyi.ts";   // KYN-MTR-A04: kök yüzeyi nöbeti de kök kapısıdır ve varlık karnesine yazmaz
import type { Dugum } from "./sozdizim.ts";
import type { Tani } from "./tani.ts";
import { sozDizimTanisi, taniDilineCevir } from "./tani-metinleri.ts";
import { backboneTexts, canonicalArguments, commandName, commandTexts, COMMAND_ALIASES, diagnosticName, kindOf, syntaxMessage } from "./command-texts.ts";
import { canonicalOf } from "./vocabulary.ts";
import type { Lang } from "./vocabulary.ts";
import { readerLanguage } from "./reader-language.ts";
import { SentenceError } from "./sentence-error.ts";
import { findProjectLanguage, projectLanguage } from "./project-language.ts";
import { sourceLanguage } from "./file-language.ts";

/**
 * MGZ-A03 · Sözdizimi hatasının satırı. Ayrıştırılamayan dosya öteki tanılarla
 * aynı biçimde, kimliğiyle basılır (`✖ dosya:satır:sütun [söz-dizim] ileti`);
 * böylece komut satırı Sorunlar panelindeki kaydın aynısını anlatır. Satır
 * standart hata akışına gider ve çıkış kodu değişmez (davranış korunur).
 */
function sozDizimSatiri(dosya: string, tani: Tani, folder = "."): string {
  // Adlar bozuk dosyanın dilinde yazılır; dosya dilini söylemiyorsa okuyanın dilinde. / Names follow the broken file, or the reader when the file does not tell.
  let names: Lang = LANG;
  try { names = sourceLanguage(readFileSync(resolve(folder, dosya), "utf8"), findProjectLanguage(folder) ?? LANG); } catch { /* okunamayan dosya / unreadable file */ }
  const { mesaj, oneri } = taniDilineCevir(tani, LANG, names);
  return `✖ ${dosya}:${tani.satir}:${tani.sutun} [${diagnosticName(tani.kod, LANG)}] ${mesaj}${oneri ? `\n   ↳ ${oneri}` : ""}`;
}

/** Yazım hatası olan bir yol ham program izi değil tek cümle verir. / A mistyped path gets one sentence, not the trace of the program. */
process.on("uncaughtException", (error: NodeJS.ErrnoException) => {
  if (error instanceof SentenceError) console.error(`✖ ${error.message}`);
  else if (error.path !== undefined && error.code === "ENOENT") console.error(T.pathMissing(error.path));
  else if (error.path !== undefined && error.code === "ENOTDIR") console.error(T.folderNeeded(error.path));
  else if (error.code === "EISDIR" && error.path === undefined) console.error(T.fileNeeded(args.slice(1).find((a) => existsSync(a) && statSync(a).isDirectory()) ?? "."));   // okunan klasörün yolu hatada yoktur / the error does not carry the path
  else if (error.path !== undefined && error.code !== undefined) console.error(T.pathProblem(error.path, error.code));
  else console.error(error);
  process.exit(1);
});

/** Sarmal'ın kendi sayfalarını üreten komutlar başka projede çalışmaz. / The commands that write Sarmal's own pages. */
function requireSarmalRepository(folder: string): void {
  if (existsSync(join(folder, "yasa", "kanon")) && existsSync(join(folder, "oz", "siniflama", "kayit.json"))) return;
  console.error(T.onlyInSarmal);
  process.exit(1);
}

// ── Çıkış kapısı: makine yüzü boruya EKSİKSİZ teslim edilir ─────────────────
//   ÖLÇÜLMÜŞ KUSUR (HTR-YANSIT-JSON-BORUDA-KIRPILIYOR · 2026-08-31). POSIX'te
//   `process.stdout` bir BORUYA bağlıyken yazma ASENKRONDUR: tek bir büyük
//   `write()` çağrısında çekirdek boru tamponunun aldığı kadarı (64 KiB)
//   eşzamanlı gider, geri kalanı kullanıcı alanı kuyruğuna girer. Bu dosyanın
//   her dağıtım kolu çıktısını bastıktan hemen sonra `process.exit()` çağırır
//   ve `process.exit()` kuyruğu boşaltmadan süreci kapatır; kuyrukta bekleyen
//   bayt SESSİZCE kaybolur, hiçbir hata basılmaz ve çıkış kodu sıfır kalır.
//   Ölçüm şudur: `yansıt <büyük>.sar --json | wc -c` tam 65.536 bayt (geçersiz
//   JSON) verir, aynı çağrı bir dosyaya yönlendirilince 212.389 bayt (geçerli
//   JSON) verir. Dosya ve uçbirim etkilenmez, çünkü POSIX'te ikisine yazma
//   zaten eşzamanlıdır; kusur yalnız boruda, yani ajanların ve alt-süreç
//   köprülerinin tükettiği yolda yaşar.
//
//   ONARIM TEK KAPIDIR. Altmış küsur `process.exit()` çağrısını tek tek
//   sarmalamak yerine, standart akışların tanıtıcısı DAĞITICI HİÇ ÇALIŞMADAN
//   ÖNCE bloklamaya alınır. Bloklu tanıtıcıda her `write()` baytları teslim
//   etmeden dönmez, dolayısıyla `process.exit()` çağrıldığı anda kuyrukta
//   hiçbir şey kalmaz. Komutların ÜRETTİĞİ İÇERİK bir bayt değişmez; değişen
//   tek şey çıktının eksiksiz teslim edilmesidir.
//
//   FAIL-SAFE. `_handle` Node'un belgelenmemiş iç yüzeyidir (yargs'ın uzun
//   yıllardır taşıdığı `set-blocking` bağımlılığının kullandığı desenin ta
//   kendisi). Tanıtıcının bulunmadığı ya da `setBlocking` taşımadığı bir
//   ortamda kapı sessizce hiçbir şey yapmaz ve davranış bugünküyle aynı kalır;
//   kapının kendisi hiçbir koşulda çökmez.
function ciktiKapisiniEsZamanliyaAl(): void {
  for (const akis of [process.stdout, process.stderr]) {
    const tanitici = (akis as unknown as { _handle?: { setBlocking?: (blokla: boolean) => void } })._handle;
    if (typeof tanitici?.setBlocking === "function") tanitici.setBlocking(true);
  }
}
ciktiKapisiniEsZamanliyaAl();

// ── DİL / LANGUAGE ──────────────────────────────────────────────────────────
//   `--lang` her komutta cevabın dilini seçer; `doğuş` ve `cevir-proje` onu doğan
//   ya da çevrilen dosyaların dili olarak da okur. Seçenek burada ayıklanır, böylece
//   hiçbir dal onun değerini dizin ya da kod sanmaz. Okuyanın dili bir kez bulunur ve
//   ortam değişkenine yazılır: derindeki her üretici aynı cevabı okur.
//   `--lang` chooses the language of the answer in every command; `new` and `translate`
//   also read it as the language of the files. It is taken out here, so no branch reads
//   its value as a folder or an id. The reader's language is found once and pinned to the
//   environment, so every deeper producer reads the same answer.
const rawArgs = process.argv.slice(2);
const langIdx = rawArgs.indexOf("--lang");
const langArgument: string | undefined = langIdx >= 0 ? rawArgs[langIdx + 1] : undefined;
const args = canonicalArguments(langIdx >= 0 ? rawArgs.filter((_, i) => i !== langIdx && i !== langIdx + 1) : rawArgs);
const yol = args[0];
const isTranslate = yol === "cevir-proje" || yol === "çevir-proje";

/** Komutun baktığı proje: argümanlarda var olan ilk yol, yoksa çalışılan dizin. / The project a command looks at: the first argument that exists on disk, or the current folder. */
function commandFolder(): string {
  const path = args.slice(yol !== undefined && KNOWN_COMMANDS.has(yol) ? 1 : 0).find((a) => !a.startsWith("--") && existsSync(a));
  // Doğacak klasör henüz yoktur; dili çevresindeki projeden okunur. / A folder to be born does not exist yet; its surroundings tell the language.
  if (path === undefined) return (yol === "dogus" || yol === "doğuş") && args[1] && !args[1].startsWith("--") ? args[1] : ".";
  return statSync(path).isDirectory() ? path : dirname(path);
}

// ── Yardım-yüzeyi sabitleri (CLI kapısı turu · ölçülmüş kusur onarımı) ───────
//   Bilinmeyen-komut önerisi ve MCP-yalnız araç yönlendirmesi bu iki listeden
//   beslenir. `yol` daha atanır atanmaz, her iki dispatch noktasından (aşağıdaki
//   erken --help ve satır ~776'daki geç bilinmeyen-komut yakalayıcısı) ÖNCE
//   burada tanımlanır — geç tanımlansaydı erken --help çağrısı kendisi TDZ'de
//   çökerdi (tam da onarmaya çalıştığımız ham-çökme sınıfından biri).
const BILINEN_KOMUTLAR: readonly string[] = [
  "başla", "basla", "doğuş", "dogus", "belge", "yansıt", "yansit", "agac", "ağaç", "tema-md",
  "denetle", "kilitle", "yonerge-ikizi", "kok-yuzeyi", "bolge", "graf", "gezin", "etki", "sira", "ray",
  "sonraki", "omurga", "sef", "sef-dogrula", "sef-dongu", "sef-akis", "sef-paralel",
  "sef-arac-kanit", "dongu-kos", "rbac", "gateway", "lig", "belge-yuzleri-uret",
  "kanon-tutarlilik-uret", "taksonomi-uret", "icindekiler", "ogret", "karne", "cevir", "cevir-proje", "çevir-proje", "help",
];
// CLI kapısı turu (Şart 2 kapanışı — ölçülmüş kusur onarımı): elle yazılmış
// sekizli kopya emekli edildi. Bu liste artık mcp-metinleri.ts'teki TEK KAYNAK
// MCP_ARAC_ADI'dan türetilir: CLI'da zaten kendi adıyla yaşayan araçlar
// (BILINEN_KOMUTLAR'da aynı adla geçen sef/ogret/karne/basla/dogus/graf/gezin/
// denetle/etki) burada TEKRAR anılmaz — yalnız komut satırında karşılığı
// olmayan, GERÇEKTEN MCP-yalnız araçlar kalır (ör. kurallar, siniflama, kavram).
// Kaynak büyüdükçe (yeni bir MCP aracı eklendikçe) bu liste kendiliğinden büyür.
const mcpOnlyTools = async (): Promise<readonly string[]> => Object.values((await import("./mcp-metinleri.ts")).MCP_ARAC_ADI).filter(
  (ad) => !BILINEN_KOMUTLAR.includes(ad),
);

const KNOWN_COMMANDS: ReadonlySet<string> = new Set(BILINEN_KOMUTLAR);

// Projenin dili bir kez okunur; okuyanın dili de ona bakabilir. / The language of the project is read once; the reader's language may ask for it too.
const projectLang = findProjectLanguage(commandFolder());
const LANG: Lang = readerLanguage({ argument: isTranslate ? undefined : langArgument, project: () => projectLang });
process.env[CIKTI_DILI_ORTAM_DEGISKENI] = LANG;
/** Kullanıcının dosyasına yazacağı sözcüklerin dili. / The language of the words a user writes into a file. */
const PROJECT_LANG: Lang = projectLang ?? "tr";
const T = commandTexts(LANG, PROJECT_LANG);
/** Söz dizimi iletisi dosyanın sözcüklerini anar; bozuk dosyanın dili okunabilen sözcüklerinden gelir. / A syntax message names the words of the file. */
const syntaxOf = (e: SozDizimHatasi, file: string): string => syntaxMessage(e, LANG, sourceLanguage(readFileSync(file, "utf8"), PROJECT_LANG));

if (langIdx >= 0 && langArgument !== "tr" && langArgument !== "en") {
  console.error(T.badLanguage(langArgument));
  process.exit(1);
}

if (yol === "--help" || yol === "-h" || yol === "help") {
  console.log(T.help(await mcpOnlyTools()));
  process.exit(0);
}

if (!yol) {
  console.error(T.usage);
  process.exit(1);
}

const bayrakIdx = args.indexOf("--iskelet");
const hedef = bayrakIdx >= 0 ? args[bayrakIdx + 1] : undefined;
if (bayrakIdx >= 0 && !hedef) {
  console.error(T.skeletonTarget);
  process.exit(1);
}

// SNF-0 kayıt dosyası (repo kökündeki oz/siniflama/kayit.json).
const SNF_YOL = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));

/** `--sozlesme <dizin>` bayrağını ayrıştırır (A26 · cross-entity ŞEF sözleşme kaynağı):
 *  graf/Adım bir varlıkta (ör. _KapaliUrun), SZL-* sözleşmeleri başka varlıkta (ör. _Sarmal).
 *  Yoksa undefined (mevcut davranış). Değer eksik/bozuksa kullanım hatası (çıkış 1). */
function sozlesmeDizinAyristir(): string | undefined {
  const i = args.indexOf("--sozlesme");
  if (i < 0) return undefined;
  const d = args[i + 1];
  if (!d || d.startsWith("--")) {
    console.error(T.contractsFolder);
    process.exit(1);
  }
  return d;
}

// ── `yonerge-ikizi [kök] [--sahnelenmiş]` alt komutu (KYN-MTR-A02 · YUZ-1.2) ──
//    Çalışma alanı kökündeki yönerge ikizlerinin (CLAUDE.md ≡ AGENTS.md) bayt
//    özdeşliğini denetler. Ayrışma varsa ayrışan satırları adresiyle basar ve 4
//    ile çıkar; kapı bu çıkış koduyla işlemeyi reddeder. Sınır gereği motor
//    dosyaları EŞİTLEMEZ, çünkü hangi yüzün doğru olduğuna insan karar verir.
//
//    KİP SEÇİMİ. Bayraksız çağrı ÇALIŞMA AĞACINI ölçer; komutu elle koşturan insan
//    elindeki dosyaları sorar ve henüz sahnelenmemiş bir ayrışmayı da görmelidir.
//    `--sahnelenmiş` bayrağı deponun index yüzünü ölçer ve "bu işleme depoya
//    ayrışmış bir ikiz yazar mı?" sorusunu sorar; kanca yalnız bu kipi kullanır.
//    İki kip birbirinin yerine geçmez ve rapor hangi yüzü ölçtüğünü söyler.
if (yol === "yonerge-ikizi") {
  const kok = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  const kip = args.includes("--sahnelenmiş") ? "sahnelenmiş" : "çalışma-ağacı";
  const tanilar = yonergeIkiziDenetle(kok, YONERGE_IKIZLERI, kip);
  console.log(ikizRaporu(tanilar, YONERGE_IKIZLERI, kip, LANG));
  // Aynı kurulum tuzağının ikinci yüzü: ikizler bayt özdeş olsa bile küresel yok
  // sayma kuralı onları (ve bütün `.sar` kaynağını) depodan uzak tutuyor olabilir.
  // Ölçüm bilgi düzeyindedir ve çıkış kodunu DOLDURMAZ, çünkü istisnanın yokluğu
  // bir ayrışma değil bir kurulum eksiğidir ve işlemeyi durdurmak onun karşılığı
  // olmaz; görünmez kalması ise tam olarak ölçülmüş kusurdur (BKM-DNT-A15).
  console.log(yokSaymaRaporu(kok, undefined, LANG));
  process.exit(tanilar.some((t) => t.duzey === "hata") ? 4 : 0);
}

// ── `kok-yuzeyi [kök]` alt komutu (KYN-MTR-A04 · MIM-3 · STR-3) ──────────────
//    Çalışma alanı kökündeki yüzey dosyalarının (tanıtım, katkı rehberi, güvenlik,
//    davranış kuralı, yürütücü yönergesi) metnindeki kod atıflarını açık aracın
//    kimlik evrenine vurur ve karşılıksız kalanları adresiyle bildirir.
//
//    NEDEN AYRI KAPI. Kök yüzeyleri iki varlığın da ÜSTÜNDE yaşar. Bu ölçüm varlık
//    denetimine katılsaydı kök bulgusu tek bir varlığın karnesine yazılır ve iki
//    varlığın sonucu birbirine karışırdı; ayrı kapı, kapsamın çalışma alanı kökü
//    olduğunu yapısal olarak beyan eder.
//
//    ÇIKIŞ KODU. Yalnız HATA düzeyindeki bulgu kapıyı kapatır: ilan edilmiş bir
//    yüzeyin diskte bulunamaması ya da atıf evreninin okunamaması. Karşılıksız
//    atıf UYARI konuşur, çünkü bulgunun onarımı metni yazan insanın kararıdır ve
//    motor kök yüzeyinin içeriğini kendiliğinden tazelemez.
// ── `bolge <kök> --yol <dosya> [--ajan <ad>]` alt komutu (IKD-BIN-A08) ──
//    Bir yazımın bölge hükmünü tek satır JSON olarak basar: kökün bölge tablosu yasanın içindeki düğümlerden okunur
//    (kart → kural → kitaplık) ve yazılan yol o tabloya vurulur. Komut hiçbir yazımı kendisi durdurmaz ve her zaman
//    sıfırla çıkar; hükmü okuyup yazımı durduran, doğan kökün yazma kapısıdır. `--ajan` verilmezse çağrı ana oturum
//    sayılır. / Prints the zone verdict on one write as one line of JSON. The command stops nothing itself.
if (yol === "bolge") {
  const kok = resolve(args[1] && !args[1].startsWith("--") ? args[1] : ".");
  const deger = (bayrak: string): string | undefined => { const i = args.indexOf(bayrak); return i >= 0 && args[i + 1] && !args[i + 1]!.startsWith("--") ? args[i + 1] : undefined; };
  const hedef = deger("--yol");
  if (!hedef) { console.error(T.needs.bolge); process.exit(1); }
  const { bolgeTablosuOku, bolgeKarari, bolgeIletisi, bolgeTeli } = await import("./bolge.ts");
  const karar = bolgeKarari(bolgeTablosuOku(programlariYukle(kok).programlar, kok), deger("--ajan"), resolve(hedef));
  console.log(JSON.stringify(bolgeTeli(karar, bolgeIletisi(karar, hedef, LANG))));
  process.exit(0);
}

if (yol === "kok-yuzeyi") {
  const kok = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  const bulgular = kokYuzeyiDenetle(kok);
  console.log(kokYuzeyiRaporu(bulgular, undefined, LANG));
  process.exit(bulgular.some((b) => b.tani.duzey === "hata") ? 4 : 0);
}

// ── `denetle <dizin> [--ana <spec.sar>]` alt komutu (Kapı 2 · PLN-1) ─────────
//    --ana: dizin İÇİNDEKİ ana.sar yerine dış spec kullan (3-repo senaryosu:
//    spec bir repoda, gerçeklik başka repoda — hedefe dokunmadan denetle).
//    --tam-liste: gösterim özetlemesini kapatır (her bulgu kendi satırında).
if (yol === "denetle") {
  const dizin = args[1];
  if (!dizin || dizin.startsWith("--")) {
    console.error(T.needs.denetle);
    process.exit(1);
  }
  const anaIdx = args.indexOf("--ana");
  const anaYolu = anaIdx >= 0 ? args[anaIdx + 1] : undefined;
  if (anaIdx >= 0 && !anaYolu) {
    console.error(T.needs.ana);
    process.exit(1);
  }
  process.exit(denetleKomutu(dizin, anaYolu));
}

// ── `doğuş <hedef> [--tur proje|calisma-alani|sirket] [--ad <ad>] [--proje <ilk-proje>] [--ofisler <a,b>] [--logo <dosya.svg>] [--zemin <a,b>] [--ofis-klasoru <ad>] [--numarali]` (DPK-A02 · GOC-A10 · IKD-DIL-A09 · IKD-BIN-A07) ──
//    Boş dizinde çalışır proje doğurur: anadizin + durum devri + öğrenme rafı +
//    ilk plan (MIM-1). Tür sorusu (Founder 2026-08-23): tek proje mi, çalışma alanı mı?
//    --tur verilmezse etkileşimli uçbirimde sorulur; uçbirim yoksa tek proje varsayılır
//    ve ipucu basılır. Var olan dosya EZİLMEZ (dolu-dizin sözleşmesi). ASCII eşi: dogus.
if (yol === "doğuş" || yol === "dogus") {
  const hedef = args[1];
  if (!hedef || hedef.startsWith("--")) {
    console.error(T.needs.dogus);
    process.exit(1);
  }
  const secenek = (bayrak: string, acik: string): string | undefined => {
    const idx = args.indexOf(bayrak);
    if (idx < 0) return undefined;
    const deger = args[idx + 1];
    if (!deger || deger.startsWith("--")) {
      console.error(T.optionNeeds(bayrak, acik));
      process.exit(1);
    }
    return deger;
  };
  const ad = secenek("--ad", "ad");
  const proje = secenek("--proje", "ilk-proje-adı");
  const turHam = secenek("--tur", "tür");
  const ofisler = secenek("--ofisler", "ofis-adları");   // IKD-DIL-A09
  const logo = secenek("--logo", "dosya.svg");
  // IKD-BIN-A07: zemin katı, ofisleri toplayan klasör ve numaralı ofis klasörleri. / The ground floor, the folder that gathers the offices and numbered office folders.
  const zemin = secenek("--zemin", "kitaplık-adları");
  const ofisKlasoru = secenek("--ofis-klasoru", "klasör-adı");
  const numarali = args.includes("--numarali");
  const { dogusYaz, dogusRaporu, dogusTuruCoz, dogusSorusu, birthLanguage } = await import("./dogus.ts");
  const birthLang = birthLanguage(hedef, langArgument);   // IKD-DIL-A06
  let tur = dogusTuruCoz(turHam === undefined ? undefined : canonicalOf(turHam, "callWord") ?? turHam);
  if (turHam !== undefined && !tur) {
    console.error(T.badKind(turHam, dogusSorusu(LANG)));
    process.exit(1);
  }
  if (!tur) {
    if (process.stdin.isTTY && process.stdout.isTTY) {
      const { createInterface } = await import("node:readline/promises");
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      console.log(dogusSorusu(LANG));
      const cevap = await rl.question(T.kindPrompt);
      rl.close();
      tur = dogusTuruCoz(canonicalOf(cevap.trim(), "callWord") ?? cevap);
      if (!tur) {
        console.error(T.kindUnclear(cevap));
        process.exit(1);
      }
    } else {
      tur = "proje";
      console.error(T.kindAssumed);
    }
  }
  // Ofis ve logo yalnız şirket binasında anlamlıdır; başka türde verilirse yok sayıldığı söylenir. / Offices and a logo only mean something for a company building; with another kind the command says that it ignored them.
  if (tur !== "sirket" && (ofisler !== undefined || logo !== undefined || zemin !== undefined || ofisKlasoru !== undefined || numarali)) console.error(T.companyOnly);
  let sonuc;
  try {
    sonuc = dogusYaz(hedef, ad, undefined, tur, proje, birthLang,
      { ...(ofisler !== undefined ? { ofisler: ofisler.split(",") } : {}), ...(logo !== undefined ? { logo } : {}),
        ...(zemin !== undefined ? { zemin: zemin.split(",") } : {}), ...(ofisKlasoru !== undefined ? { ofisKlasoru } : {}), ...(numarali ? { numarali: true } : {}) });
  } catch (e) {
    console.error(T.birthFailed((e as Error).message));
    process.exit(1);
  }
  console.log(dogusRaporu(sonuc, hedef, LANG));
  process.exit(0);
}

// ── `dongu-kos <DNG-KOD> [dizin] [--izle] [--aralik <ms>]` (ORK-3.3 · DNG-KOS) ──
//    Makro-döngü koşucusu: el/koşul anında; olay/zaman --izle kipiyle.
//    Çıkış: 0 sağlıklı durdu · 4 tanım yok · 5 ilerlemesiz (insan baksın).
if (yol === "dongu-kos") {
  const kod = args[1];
  if (!kod || kod.startsWith("--")) {
    console.error(T.needs.donguKos);
    process.exit(1);
  }
  const dizin = args[2] && !args[2].startsWith("--") ? args[2] : ".";
  const aralikIdx = args.indexOf("--aralik");
  const aralikMs = aralikIdx >= 0 ? Number(args[aralikIdx + 1]) : undefined;
  const raporla = (s: import("./makro-dongu.ts").KosumSonucu): never => {
    for (const t of s.turlar) {
      console.log(T.loopRound(t.tur, t.kosulan, t.hata, t.uyari, t.karar));
    }
    console.log(T.loopEnd(s.cikis === 0 ? "✅" : s.cikis === 5 ? "🛑" : "✖", s.gerekce, s.turlar.length));
    process.exit(s.cikis);
  };
  if (args.includes("--izle")) {
    // top-level await: süreç izleme boyunca yaşar; bitince raporla process.exit eder
    // (await'siz bırakılırsa akış alttaki dosya-açma varsayılanına DÜŞER — duman dersi).
    raporla(await donguIzle(dizin, kod, etmenSeç(dizin), { aralikMs }));
  } else {
    raporla(donguKos(dizin, kod, etmenSeç(dizin)));
  }
}

// ── `gezin <KOD> [dizin]` alt komutu (EKL-F11-A05 · salt-okuma) ──────────────
//    Bir KOD'un tanımı + tüm atıfları (dosya:satır:sütun) — eklentinin
//    F12/⇧F12'si ve MCP `gezin` aracıyla AYNI çekirdek (kimlik.ts · YUZ-1.2).
if (yol === "gezin") {
  const kod = args[1];
  if (!kod || kod.startsWith("--")) {
    console.error(T.needs.gezin);
    process.exit(1);
  }
  const dizin = args[2] && !args[2].startsWith("--") ? args[2] : ".";
  if (!existsSync(dizin)) { console.error(T.pathMissing(dizin)); process.exit(1); }
  process.exit(gezinKomutu(dizin, kod, LANG));
}

// ── `sef <ADIM-KOD> [dizin]` alt komutu (RAY-3 · salt-okuma) ─────────────────
//    Bir Adım'ın koni'sinden bağlam-montajlı prompt + token raporu üretir.
//    Etmen çağırmaz, dosya yazmaz (ilk nefes). STR-3: açık jenerik mekanizma.
if (yol === "sef") {
  const adimKod = args[1];
  if (!adimKod || adimKod.startsWith("--")) {
    console.error(T.needs.sef);
    process.exit(1);
  }
  const dizin = args[2] && !args[2].startsWith("--") ? args[2] : ".";
  process.exit(sefKomutu(dizin, adimKod));
}

// ── `sef-dogrula <SOZLESME-KOD> <cikti.json> [dizin]` (RAY-3 · Aşama 2 · B.1/B.2) ─
//    Etmen çıktısını / ŞEF kararını Sarmal'ın kendi sözleşmesine (mek_sef.sar) vurur.
if (yol === "sef-dogrula") {
  const sozlesmeKod = args[1];
  const ciktiYolu = args[2];
  if (!sozlesmeKod || !ciktiYolu || sozlesmeKod.startsWith("--") || ciktiYolu.startsWith("--")) {
    console.error(T.needs.sefDogrula);
    process.exit(1);
  }
  const dizin = args[3] && !args[3].startsWith("--") ? args[3] : ".";
  process.exit(sefDogrulaKomutu(dizin, sozlesmeKod, ciktiYolu));
}

// ── `sef-dongu <ADIM-KOD> [dizin]` (RAY-3 · Aşama 3) ─────────────────────────
//    İzole üret→denetle→yama döngüsü + karar/mühür. Gerçek Etmen politikası GİZLİ
//    (STR-3) → CLI demo-stub etmen enjekte eder (kuru-çalıştırma, mekanizmayı gösterir).
if (yol === "sef-dongu") {
  const adimKod = args[1];
  if (!adimKod || adimKod.startsWith("--")) {
    console.error(T.needs.sefDongu);
    process.exit(1);
  }
  const dizin = args[2] && !args[2].startsWith("--") ? args[2] : ".";
  const sozlesmeDizin = sozlesmeDizinAyristir();
  process.exit(sefDonguKomutu(dizin, adimKod, etmenSeç(dizin), sozlesmeDizin, geriYaziciSeç(dizin, sozlesmeDizin), komutEkSeç(dizin, sozlesmeDizin)));
}

// ── `sef-arac-kanit [dizin]` — CANLI tool-round kanıtı ─────────────────────────
//    Gerçek NVIDIA LLM'e dosya-oku aracı sun; model ister → gateway keser/izin verir →
//    sonuç geri beslenir → model DEVAM eder. İki senaryo (izinli · izinsiz-RED). GERÇEK
//    API çağrısı yapar (token harcar) → --gercek ZORUNLU (kazara koşu güvenliği).
if (yol === "sef-arac-kanit") {
  if (!args.includes("--gercek")) {
    console.error(T.needs.sefAracKanit);
    process.exit(1);
  }
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  const dosyaIdx = args.indexOf("--dosya");
  const okunacak = dosyaIdx >= 0 && args[dosyaIdx + 1] ? args[dosyaIdx + 1] : "README.md";
  process.exit(sefAracKanitKomutu(dizin, okunacak));
}

// ── `sef-akis <ADIM1> <ADIM2> ... [dizin]` (RAY-3 · Aşama 4 · D.3) ─────────────
//    Çok-adımlı ŞEF zinciri: her Adım'ın kararı sonrakine handoff olur + kontrol noktası.
//    Yol-göstergesi (. veya / içeren) argüman dizindir; kalanı Adım kodları.
if (yol === "sef-akis") {
  const sozlesmeDizin = sozlesmeDizinAyristir();
  const sozIdx = args.indexOf("--sozlesme");
  // --sozlesme <dizin> ikilisini (bayrak + değer) dışla — değer dizin sanılmasın.
  const rest = args.filter((a, i) => i >= 1 && !a.startsWith("--") && i !== sozIdx + 1);
  const dizinArg = rest.find((a) => a === "." || a.includes("/") || a.startsWith(".."));
  const adımlar = rest.filter((a) => a !== dizinArg);
  if (adımlar.length === 0) {
    console.error(T.needs.sefAkis);
    process.exit(1);
  }
  // ── ORK-3 (ZINCIR-A03): --sirali → elle sıra yerine MOTOR sırası (Kahn rütbesi).
  let akisAdimlari = adımlar;
  if (args.includes("--sirali")) {
    const { programlar } = programlariYukle(dizinArg ?? ".");
    akisAdimlari = motorSirala(adımlar, dagKur(programlar));
    console.log(T.ordered(akisAdimlari));
  }
  process.exit(sefAkisKomutu(dizinArg ?? ".", akisAdimlari, etmenSeç(dizinArg ?? "."), sozlesmeDizin, geriYaziciSeç(dizinArg ?? ".", sozlesmeDizin), komutEkSeç(dizinArg ?? ".", sozlesmeDizin)));
}

// ── `sef-paralel <ADIM...> [dizin]` (HALKA-ORK-A02) — bağımsız Adımlar eşzamanlı ──
//    Paralel kümeler DAG'dan (Kahn seviyeleri); seviye içi eşzamanlı (--cap N),
//    seviyeler arası bariyer. Çekirdek döngü SAF/senkron kalır (orkestra katmanı).
if (yol === "sef-paralel") {
  const sozlesmeDizin = sozlesmeDizinAyristir();
  const sozIdx = args.indexOf("--sozlesme");
  const capIdx = args.indexOf("--cap");
  const rest = args.filter((a, i) => i >= 1 && !a.startsWith("--") && i !== sozIdx + 1 && i !== capIdx + 1);
  const dizinArg = rest.find((a) => a === "." || a.includes("/") || a.startsWith(".."));
  const adımlar = rest.filter((a) => a !== dizinArg);
  if (adımlar.length === 0) {
    console.error(T.needs.sefParalel);
    process.exit(1);
  }
  const cap = capIdx >= 0 ? Number(args[capIdx + 1]) || 4 : undefined;
  const d = dizinArg ?? ".";
  process.exit(await sefParalelKomutu(d, adımlar, etmenSeç(d), sozlesmeDizin, geriYaziciSeç(d, sozlesmeDizin),
    { ...(komutEkSeç(d, sozlesmeDizin) ?? {}), esZamanLimit: cap }));
}

// ── `rbac [dizin]` (RAY-3 · Aşama 4 · D.1) — Etmen kadrosunu yetki kurallarına vurur ──
if (yol === "rbac") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  process.exit(sefRbacKomutu(dizin, LANG));
}

// ── `gateway [dizin]` (RAY-3 · Aşama 4 · Gateway-RAY) — Etmen mcpİzinleri beyanlarını denetler ──
if (yol === "gateway") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  process.exit(sefGatewayKomutu(dizin, LANG));
}

// ── `sira [dizin]` (ORK-3) — bağımlılık-güdümlü topolojik sıra + türetilmiş ardıllar ──
if (yol === "sira") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  process.exit(siraKomutu(dizin));
}

// ── `ray [dizin]` (E1-A07) — Blok→ray OTOMATİK iniş: tüm Blok'lar elle-wire'sız topolojik rayda ──
if (yol === "ray") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  process.exit(rayKomutu(dizin));
}

// ── `sonraki [dizin]` — Adım-seçici: şimdi koşulabilir Adımlar (ŞEF'in girdisi) ──
if (yol === "sonraki") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  process.exit(sonrakiKomutu(dizin));
}

// ── `omurga [dizin]` — akış omurgası CANLI: proje hangi durakta + hangi bekçi aktif ──
if (yol === "omurga") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  process.exit(omurgaKomutu(dizin));
}

// ── `lig <plan.sar> [--karar <k.md>] [--modeller a,b,c]` (STR-3.2 çalgıcı-ligi) ──
//    Planı lig modellerine sunar, yapılandırılmış görüş + uzlaşı sentezi döner.
if (yol === "lig") {
  const planYolu = args[1];
  if (!planYolu || planYolu.startsWith("--")) {
    console.error(T.needs.lig);
    process.exit(1);
  }
  const kararIdx = args.indexOf("--karar");
  const kararYolu = kararIdx >= 0 ? args[kararIdx + 1] : undefined;
  const modelIdx = args.indexOf("--modeller");
  const modeller = modelIdx >= 0 && args[modelIdx + 1] ? args[modelIdx + 1].split(",") : LIG_MODELLER;
  process.exit(ligKomutu(planYolu, kararYolu, modeller));
}

// ── `belge <dosya.sar> [--yaz <hedef.md>]` alt komutu (DIL-2 ⑥) ──────────────
//    Tek kaynak .sar → MD ÜRETİLİR (elle MD-ikiz yasak). stdout ya da dosya.
if (yol === "belge") {
  const dosya = args[1];
  if (!dosya || dosya.startsWith("--")) {
    console.error(T.needs.belge);
    process.exit(1);
  }
  const yazIdx = args.indexOf("--yaz");
  const mdHedef = yazIdx >= 0 ? args[yazIdx + 1] : undefined;
  if (yazIdx >= 0 && !mdHedef) {
    console.error(T.targetFor("--yaz", "hedef.md"));
    process.exit(1);
  }
  try {
    const md = belgeMd(readFileSync(dosya, "utf8"), { lang: LANG });
    if (mdHedef) { writeFileSync(mdHedef, md, "utf8"); console.log(T.documentWritten(mdHedef)); }
    else console.log(md);
    process.exit(0);
  } catch (e) {
    if (e instanceof SozDizimHatasi) { console.error(T.syntaxError(e.satir, e.sutun, syntaxOf(e, dosya))); process.exit(2); }
    throw e;
  }
}

// ── `belge-yuzleri-uret [dizin]` (göç belge turu A02 kapanışı) ─────────────────────────────
//    Kalıcı README/indeks/Diátaxis yüzlerinin yalnız işaretli üretim bölgelerini
//    canlı kanon, sınıflama ve tanı sicilinden tazeler; elle girişleri korur.
if (yol === "belge-yuzleri-uret") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : "..";
  requireSarmalRepository(dizin);
  const { belgeYuzleriniUret } = await import("./belge-yuzleri.ts");
  const sonuc = belgeYuzleriniUret(dizin);
  console.log(T.pagesGenerated(sonuc.degisen.length, sonuc.degismeyen.length, sonuc.kanonMaddesi, sonuc.aracSayisi));
  // HST-MTR-A02: sayı ayrışması üretimi durdurmaz; bulgu yüzü tazeleyen kişiye söylenir.
  if (sonuc.kanonSayimiBulgusu) console.log(`⚠️ ${sonuc.kanonSayimiBulgusu}`);
  // HST-MTR-A12: tanı kümesi ayrışması da üretimi durdurmaz; ayrışan küme adıyla söylenir.
  if (sonuc.taniKumesiBulgusu) console.log(`⚠️ ${sonuc.taniKumesiBulgusu}`);
  // HST-MTR-A12: yüzey sayılarının okunduğu matris kaydı canlı sicilden ayrışınca üretim durmaz; sapma adıyla söylenir.
  if (sonuc.yonlendirmeBulgusu) console.log(`⚠️ ${sonuc.yonlendirmeBulgusu}`);
  process.exit(0);
}

// ── `kanon-tutarlilik-uret [dizin]` (göç belge turu A03 kapanışı) ─────────────────────────
//    Resmi kanon sekizlisinden örnek, tanı eşlemesi, değişmez ve kaynak mührü
//    üretir. Çıktı türevdir; kanon dosyalarına yazmaz.
if (yol === "kanon-tutarlilik-uret") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : "..";
  requireSarmalRepository(dizin);
  const { kanonTutarlilikUret } = await import("./kanon-tutarlilik.ts");
  const sonuc = kanonTutarlilikUret(dizin);
  console.log(T.canonReport(sonuc.degisti, sonuc.madde, sonuc.yeni, sonuc.onceki, sonuc.emekli, sonuc.emeklilikBorcu));
  // HST-MTR-A01: taşıyıcısı belge metninden ayrışan madde, yüzü tazeleyen kişiye adıyla söylenir.
  if (sonuc.tasiyiciAyrisan.length > 0) console.log(T.canonCarrier(sonuc.tasiyiciAyrisan));
  // HST-MTR-A02: sayı ayrışması üretimi durdurmaz; bulgu yüzü tazeleyen kişiye söylenir.
  if (sonuc.kanonSayimiBulgusu) console.log(`⚠️ ${sonuc.kanonSayimiBulgusu}`);
  // HST-MTR-A12: tanı kümesi ayrışması da üretimi durdurmaz; ayrışan küme adıyla söylenir.
  if (sonuc.taniKumesiBulgusu) console.log(`⚠️ ${sonuc.taniKumesiBulgusu}`);
  process.exit(0);
}

// ── `yansıt <dosya.sar> --json|--yaml|--xml|--md [--yaz <hedef>]` (FEL-5 Prizma) ──
//    Tek kaynak .sar → seçilen YÜZ: JSON ⚙️makine · YAML 🔧config · XML 🤖ajan ·
//    MD 👤insan (prizma-md.ts — okunur dönüşüm, KYN-KYN-A05). Dört yüz de TEK
//    parse'tan → drift imkânsız. `belge` komutu önizleme yüzüdür (kaynak kodu
//    kendi hâliyle gösterir) ve ayrı kalır.
if (yol === "yansıt" || yol === "yansit") {
  const dosya = args[1];
  if (!dosya || dosya.startsWith("--")) {
    console.error(T.needs.yansit);
    process.exit(1);
  }
  const yüz: Yüz | "md" | undefined = args.includes("--json") ? "json" : args.includes("--yaml") ? "yaml"
    : args.includes("--xml") ? "xml" : args.includes("--md") ? "md" : undefined;
  if (!yüz) {
    console.error(T.needs.yuz);
    process.exit(1);
  }
  const yazIdx = args.indexOf("--yaz");
  const hedef = yazIdx >= 0 ? args[yazIdx + 1] : undefined;
  if (yazIdx >= 0 && !hedef) {
    console.error(T.targetFor("--yaz", "hedef"));
    process.exit(1);
  }
  try {
    const kaynak = readFileSync(dosya, "utf8");
    const çıktı = yüz === "md" ? prizmaMd(kaynak, LANG) : yansıt(kaynak, yüz, args.includes("--canonical"));
    if (hedef) { writeFileSync(hedef, çıktı, "utf8"); console.log(T.faceWritten(yüz.toUpperCase(), hedef)); }
    else process.stdout.write(çıktı);
    process.exit(0);
  } catch (e) {
    if (e instanceof SozDizimHatasi) { console.error(T.syntaxError(e.satir, e.sutun, syntaxOf(e, dosya))); process.exit(2); }
    throw e;
  }
}

// ── `agac <dosya.sar> [--kod] [--yaz <hedef>]` (FEL-5 Prizma · 5. yüz · YUZ-1.1) ─
//    Tek kaynak .sar → 🌳 AĞAÇ yüzü: ├──/└── klasör-ağacı çizimi (insan, bir
//    bakışta). --kod: her satıra [KOD] kimlik etiketi. Kaynak ASLA değişmez.
// ── `etki <KOD> [dizin]` (YUZ-3 · VIT-K77-A03) — bu düğüme dokunursam ne etkilenir? ──
//    DAG ters-türetmesinden ileri kapanış: doğrudan + geçişli bekleyenler,
//    topolojik sırada, durum rozetli (deterministik — STR-3.1 AÇIK).
if (yol === "etki") {
  const kod = args[1];
  if (!kod || kod.startsWith("--")) {
    console.error(T.needs.etki);
    process.exit(1);
  }
  const dizin = args[2] && !args[2].startsWith("--") ? args[2] : ".";
  const { programlar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    console.error(T.syntaxErrors(hatalar.length));
    process.exit(2);
  }
  console.log(etkiMetni(dagKur(programlar), kod, LANG, (dosya) => programlar.get(dosya)?.language));
  process.exit(0);
}

// ── `başla [tür]` (SABLON-KUTUPHANE) — doğuş rehberi + kanonik şablon ─────────
//    Şablon kütüphanesi (sablon/*.sar) tek kaynaktan okunur; MCP başla aracıyla
//    aynı sablon.ts'i çağırır (YUZ-1.2). Tür yoksa liste, tür varsa dolu şablon.
if (yol === "başla" || yol === "basla") {
  // Doğuş anlatısı öğretim kapısının gövdesinde yaşar ve rehberin iki yüzü onu
  // oradan okur (YUZ-1.2); tembel yükleme öteki komutların açılışını yavaşlatmaz.
  const { dogusAnlatisi } = await import("./ogret.ts");
  const tur = args[1] === undefined ? undefined : kindOf(args[1]);
  if (!tur || tur.startsWith("--")) {
    console.log([
      T.startIntro,
      "",
      // BKM-DNT-A16: rehberin iki yüzü (CLI · MCP) aynı doğuş anlatısını taşır.
      dogusAnlatisi(LANG),
      "",
      mimariDiyalog(LANG),
      "",
      T.startUsage(sablonTurleri()),
      "",
      ...T.startAdvice,
    ].join("\n"));
    process.exit(0);
  }
  const s = sablonMetni(tur, LANG);
  if (!s) {
    console.error(T.unknownKind(args[1]!, sablonTurleri()));
    process.exit(1);
  }
  // DIL-1.2 önek (GBR-A05 · IDA #3): anadizin kökü (proje/çalışmaalanı) için beklenen
  // KAYIT adını AÇIKÇA yaz — öneksiz `anadizin.sar` proje-düzeyinde 'ana-yok' olarak
  // patlıyordu; ajan/kullanıcı doğru dosya adını baştan bilsin.
  const turKucuk = tur.toLocaleLowerCase("tr");
  const anadizinKok = turKucuk === "proje" || turKucuk === "çalışmaalanı" || turKucuk === "calismaalani";
  console.log([
    s.baslik, "",
    ...(anadizinKok ? [dogusAnlatisi(LANG), ""] : []),
    ...(turKucuk === "proje" ? [mimariDiyalog(LANG), ""] : []),
    T.templateHeading,
    "", s.sablon, "",
    ...(anadizinKok ? [...T.saveAs, ""] : []),
    T.guard + s.bekci,
  ].join("\n"));
  process.exit(0);
}

// ── `graf [dizin] [--kok KOD]` (VIT-GRAF-A01) — kanonik graf yüzü ─────────────
//    Derleyicinin Dag çıktısı DIŞA AÇIK determinist JSON: düğümler (içerme +
//    bağımlılık kenarlı) + kopuk uçlar + karne. IDE·AI·araçlar aynı grafı okur.
if (yol === "graf") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  const kokIdx = args.indexOf("--kok");
  const kok = kokIdx >= 0 ? args[kokIdx + 1] : undefined;
  if (kokIdx >= 0 && (!kok || kok.startsWith("--"))) {
    console.error(T.needs.grafKok);
    process.exit(1);
  }
  const { programlar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    console.error(T.syntaxErrors(hatalar.length));
    process.exit(2);
  }
  // ORK-4 (KPS-ADA-A01): graf yüzü de ad alanı kapısını taşır — aynı hedef
  // denetimde çözülüp grafta kopuk görünemez (tek kurucu: adAlaniKapisi).
  const kapi = adAlaniKapisi(programlar, dizin);
  const dag = dagKur(programlar, { adAlaniCozulur: (h, d) => kapi.cozulur(h, d) });
  const çıktı = grafYuz(dag, kok, args.includes("--canonical") ? "tr" : programsLanguage(programlar.values()));
  if (çıktı === undefined) {
    // KPS-KOD-A01: kardeş projelerde ortak kod "yok" değildir — seçenekler projesiyle sorulur.
    console.error(dugumYokMetni(dag, kok!, T.nodeMissing(kok!), LANG));
    process.exit(1);
  }
  process.stdout.write(çıktı);
  process.exit(0);
}

// ── `icindekiler <dosya.md>` (EKL-F9-A12) — ### başlıklardan içindekiler bloğu ──
//    KARARLAR.md gibi uzun defterlerde tarama derdi biter: işaretli blok idempotent
//    yazılır (taksonomi-uret deseni), elle bölgeler korunur.
if (yol === "icindekiler") {
  const dosyaYolu = args[1];
  if (!dosyaYolu || dosyaYolu.startsWith("--")) {
    console.error(T.needs.icindekiler);
    process.exit(1);
  }
  const BAS = "<!-- SARMAL:ICINDEKILER -->";
  const SON = "<!-- /SARMAL:ICINDEKILER -->";
  const eski = readFileSync(dosyaYolu, "utf8");
  // Tek kaynak: icindekiler.ts icindekilerBloku — her tüketici AYNI
  // algoritmayı paylaşır (iki yüz ayrışamaz).
  const blok = icindekilerBloku(eski);
  const basliklar = eski.split("\n").filter((s) => s.startsWith("### "));
  let yeni: string;
  const b0 = eski.indexOf(BAS);
  const s0 = eski.indexOf(SON);
  if (b0 >= 0 && s0 > b0) {
    yeni = eski.slice(0, b0) + blok + eski.slice(s0 + SON.length);
  } else {
    const satirlar = eski.split("\n");
    const ilkBolum = satirlar.findIndex((s) => s.startsWith("## "));
    const ek = blok.split("\n").concat("");
    if (ilkBolum >= 0) satirlar.splice(ilkBolum, 0, ...ek);
    else satirlar.push("", ...blok.split("\n"));
    yeni = satirlar.join("\n");
  }
  if (yeni === eski) console.log(T.contentsCurrent(dosyaYolu));
  else { writeFileSync(dosyaYolu, yeni); console.log(T.contentsWritten(dosyaYolu, basliklar.length)); }
  process.exit(0);
}

// ── `ogret [konu]` (davranış-katmanı turu · OGR-2.2) — karşılama kartı: ilk temas tek ekranda ──
//    Kart KANONDAN üretilir (ogret.ts — YUZ-1.2: bayatlamaz). Konu kartları (beceri
//    dağıtımı) davranış-katmanı turu'ün işi; konulu çağrı dürüstçe karşılama kartına yönlendirir.
if (yol === "ogret") {
  // BKM-DNT-A16: CLI ikizi konu kartını artık GERÇEKTEN döndürür. Eski gövde
  // "konu kartları henüz yolda" diyip karşılama kartını basıyordu; oysa kartlar
  // MCP yüzünde çalışıyordu ve iki yüz aynı soruya iki cevap veriyordu (YUZ-1.2).
  const { ogretKarti } = await import("./ogret.ts");
  const konu = args[1] && !args[1].startsWith("--") ? args[1] : undefined;
  if (konu) {
    const { beceriKartiBul } = await import("./beceri-karti.ts");
    const kart = beceriKartiBul(konu, undefined, LANG);
    console.log(kart.metin);
    process.exit(kart.isError ? 1 : 0);
  }
  const snf = siniflamaYukle(SNF_YOL);
  console.log(ogretKarti(snf, LANG));
  process.exit(0);
}

// ── `taksonomi-uret [dizin]` (BKM-OLG-A01) — kayit.json → kayit.md makine-envanteri ──
//    Şema↔doküman drifti imkânsızlaşır: tablo elle değil kanondan üretilir; işaretli
//    bölge idempotent yazılır, elle anlatı blokları korunur.
if (yol === "taksonomi-uret") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : "..";
  const mdYolu = join(dizin, "oz", "siniflama", "kayit.md");
  if (!existsSync(mdYolu)) {
    console.error(T.taxonomyMissing(mdYolu));
    process.exit(1);
  }
  const snf = siniflamaOrtuMerge(siniflamaYukle(SNF_YOL), siniflamaOrtuYukle(dizin));
  const eski = readFileSync(mdYolu, "utf8");
  const yeni = taksonomiBlokUygula(eski, taksonomiMd(snf));
  if (yeni === eski) {
    console.log(T.taxonomyCurrent(mdYolu));
  } else {
    writeFileSync(mdYolu, yeni);
    console.log(T.taxonomyWritten(mdYolu));
  }
  process.exit(0);
}

if (yol === "agac" || yol === "ağaç") {
  const dosya = args[1];
  if (!dosya || dosya.startsWith("--")) {
    console.error(T.needs.agac);
    process.exit(1);
  }
  const kodVar = args.includes("--kod");
  const yazIdx = args.indexOf("--yaz");
  const hedef = yazIdx >= 0 ? args[yazIdx + 1] : undefined;
  if (yazIdx >= 0 && !hedef) {
    console.error(T.targetFor("--yaz", "hedef.txt"));
    process.exit(1);
  }
  // ağaç-yüzü turu: --kok <KOD> → yalnız o düğümün alt-ağacı basılır.
  const kokIdx = args.indexOf("--kok");
  const altKok = kokIdx >= 0 ? args[kokIdx + 1] : undefined;
  if (kokIdx >= 0 && (!altKok || altKok.startsWith("--"))) {
    console.error(T.needs.agacKok);
    process.exit(1);
  }
  // ağaç-yüzü turu: --readme <md> → işaretli SARMAL:AGAC bloğu idempotent yenilenir.
  const rIdx = args.indexOf("--readme");
  const readmeHedef = rIdx >= 0 ? args[rIdx + 1] : undefined;
  if (rIdx >= 0 && (!readmeHedef || readmeHedef.startsWith("--"))) {
    console.error(T.needs.agacReadme);
    process.exit(1);
  }
  try {
    const kaynak = readFileSync(dosya, "utf8");
    const dosyaDili = sourceLanguage(kaynak, PROJECT_LANG);
    const çıktı = agacYüz(kaynak, { kod: kodVar, altKok, lang: dosyaDili });
    if (readmeHedef) {
      const eski = existsSync(readmeHedef) ? readFileSync(readmeHedef, "utf8") : "";
      const yeni = agacBlokUygula(eski, çıktı, dosyaDili);
      if (yeni === eski) console.log(T.readmeTreeCurrent(readmeHedef));
      else { writeFileSync(readmeHedef, yeni, "utf8"); console.log(T.readmeTreeWritten(readmeHedef, dosya)); }
    } else if (hedef) {
      writeFileSync(hedef, çıktı, "utf8");
      console.log(T.treeWritten(hedef));
    } else process.stdout.write(çıktı);
    process.exit(0);
  } catch (e) {
    if (e instanceof SozDizimHatasi) { console.error(T.syntaxError(e.satir, e.sutun, syntaxOf(e, dosya))); process.exit(2); }
    if (e instanceof MissingTreeRootError) { console.error(T.treeRootMissing(e.id)); process.exit(1); }
    throw e;
  }
}

// ── `tema-md <dosya>` alt komutu (D3/D4): DESIGN.md ↔ Tema dönüştürücü ───────
//    Varsayılan: DESIGN.md → Tema.sar (import). --dışa: Tema.sar → DESIGN.md.
//    DESIGN.md = Google Labs AÇIK standart (Apache-2.0); Stitch ARACINA değil
//    STANDARDA bağlan (YUZ-1.1) — tüm DESIGN.md araçlarıyla konuş.
if (yol === "tema-md") {
  const dosya = args[1];
  if (!dosya || dosya.startsWith("--")) {
    console.error(T.needs.temaMd);
    process.exit(1);
  }
  const disa = args.includes("--dışa");
  try {
    const icerik = readFileSync(dosya, "utf8");
    console.log(disa ? temaDesignmd(ayristir(belirtecle(icerik))) : designmdTema(icerik, projectLanguage(dirname(dosya))));   // yeni metin projenin dilinde / new text speaks the project's language
    process.exit(0);
  } catch (e) {
    if (e instanceof SozDizimHatasi) { console.error(`✖ ${dosya}:${e.satir}:${e.sutun} — ${syntaxOf(e, dosya)}`); process.exit(2); }
    throw e;
  }
}

// ── `karne [dizin]` alt komutu (EMJ-A05): etmen karne raporu ─────────────────
//    Onaylı ⭐ skalasını KANONDAN basar + kadrodaki Etmen'leri listeler; sicil
//    verisi henüz toplanmadığından derece BASILMAZ (dürüstlük sözleşmesi).
if (yol === "karne") {
  const dizin = args[1] && !args[1].startsWith("--") ? args[1] : ".";
  const snf = siniflamaOrtuMerge(siniflamaYukle(SNF_YOL), siniflamaOrtuYukle(dizin));
  console.log(karneRaporu(snf, programHaritasi(dizin), LANG));
  process.exit(0);
}

// ── `cevir <kelime>` alt komutu: çeviri katmanı (3 sözlük tek kapı) ─────────
//    ① keyword i18n (Ekran→Screen) ② stack kod (kutu→Container) ③ TR↔EN terim.
//    View-layer (karar A): kanonik TR; ilk tr/en, az/ar sonra.
if (yol === "cevir") {
  const kelime = args[1];
  if (!kelime || kelime.startsWith("--")) {
    console.error(T.needs.cevir);
    process.exit(1);
  }
  const c = cevir(kelime);
  if (!c.bulundu) {
    console.log(T.wordUnknown(kelime));
    process.exit(0);
  }
  console.log(`🔤 "${kelime}"`);
  if (c.i18n) {
    console.log(T.wordLanguage(c.i18n.tur, c.i18n.kanonik));
    for (const [dl, kr] of Object.entries(c.i18n.diller)) console.log(`     ${dl}: ${kr}`);
  }
  for (const word of c.words) {
    if (c.i18n?.kanonik === word.tr) continue;
    console.log(T.wordOfLanguage(wordKind(word, LANG)));
    for (const lang of ["tr", "en"] as const) console.log(`     ${lang}: ${word[lang]}`);
  }
  if (c.stack) {
    console.log(T.wordStack(LANG === "en" && c.stack.path ? conceptPath(c.stack.path, "en") : c.stack.kavram));
    for (const [dl, kr] of Object.entries(c.stack.hedefler)) if (!dl.startsWith("_")) console.log(`     ${dl}: ${kr}`);
  }
  if (c.terim) console.log(T.wordTerm(c.terim.tr, c.terim.en));
  if (c.sarmal) console.log(LANG === "en" ? T.wordConcept(c.sarmal.en ?? c.sarmal.kavram, c.sarmal.tanimEn ?? c.sarmal.tanim) : T.wordConcept(c.sarmal.kavram, c.sarmal.tanim));
  process.exit(0);
}

// ── `cevir-proje <dizin | dosya.sar> --lang en|tr [--plain] [--dry-run]` · `translate` (IKD-DIL-A05) ──
//    Bir projenin .sar dosyalarını öteki dilin sözcükleriyle yazar. Kararlar ve
//    güvenlik ölçümü translate-project.ts içindedir; bu kol yalnız sonucu basar.
//    Writes the .sar files of a project with the words of the other language. The
//    safety check lives in translate-project.ts; this branch only prints the result.
if (yol === "cevir-proje" || yol === "çevir-proje") {
  const target = args[1];
  if (!target || target.startsWith("--") || langArgument === undefined) {
    console.error(T.needs.cevirProje);
    process.exit(1);
  }
  process.exit(await translateCommand(target, langArgument as Lang, args.includes("--plain"), args.includes("--dry-run")));
}

// ── `kilitle <dizin>` alt komutu (M-2 · PLN-6): EBEDİ kuralları mühürler ─────
//    Bilinçli + loglu işlem (FEL-4): mühür sonrası ebedi kurala her dokunuş
//    `ebedi-ihlal` HATASI verir; yeniden mühürleme yalnız bu komutla.
if (yol === "kilitle") {
  const dizin = args[1];
  if (!dizin || dizin.startsWith("--")) {
    console.error(T.needs.kilitle);
    process.exit(1);
  }
  process.exit(kilitleKomutu(dizin));
}

// ── Bilinmeyen komut / MCP-yalnız araç / bulunamayan dosya (CLI kapısı turu) ──
//   Buraya kadar hiçbir `yol === "..."` dalı eşleşmedi: `yol` ya tanınmayan bir
//   alt komut ya da (var olması gereken) bir .sar dosya yolu. Eskiden üçü de aynı
//   ham `readFileSync` çağrısına düşüyordu ve Node'un kendi yığın izini basıyordu
//   (kök sebep: dağıtıcı tanımadığı her dizeyi dosya adı sayıyordu). Üç durum
//   burada ayrı ayrı ayıklanır ki kullanıcı hiçbir zaman ham yığın izi görmesin.
// MCP-yalnız araç adı HER ZAMAN MCP yönlendirmesi alır — bu denetim existsSync'ten
// ÖNCE gelir. Aksi hâlde çalışma dizininde araç adıyla AYNI adlı bir klasör
// (ör. "siniflama") bulunduğunda existsSync(yol) true döner ve aşağıdaki
// var-olan-ama-dosya-değil bekçisi MCP yönlendirmesini gölgelerdi (Şart 1/Şart 2
// birbirini örterdi — ölçülmüş kusurun üçüncü somut hâli).
if ((await mcpOnlyTools()).includes(yol)) {
  console.error(T.mcpOnly(yol));
  process.exit(1);
}

if (!existsSync(yol)) {
  const dosyaGibiMi = yol.includes(".") || yol.includes("/") || yol.includes("\\");
  if (dosyaGibiMi) {
    console.error(T.fileNotFound(yol));
    process.exit(1);
  }
  const benzer = enYakinKomut(yol, LANG === "en" ? [...Object.keys(COMMAND_ALIASES), ...BILINEN_KOMUTLAR] : BILINEN_KOMUTLAR);
  console.error(T.unknownCommand(yol, benzer === undefined ? undefined : commandName(benzer, LANG)));
  process.exit(1);
}

// Var olan ama DOSYA olmayan bir yol (Şart 1 kapanışı — ölçülmüş kusur): eskiden
// yalnız `!existsSync(yol)` ayıklanıyordu, bu yüzden var olan bir dizin (ör. "."
// ya da "./src") aşağıdaki readFileSync çağrısına düşüp Node'un ham `node:fs:435`
// yığın izini basıyordu. Burada gerçekten DOSYA mı ölçülür; değilse tek satırlık
// dürüst bir hata basılır. Dizin özel olarak ele alınır çünkü bir dizin verildiğinde
// kullanıcının en olası niyeti proje geneli denetimdir (ör. yeni kullanıcının
// yazacağı ilk komut olan "sarmal .").
const yolDurumu = statSync(yol);
if (!yolDurumu.isFile()) {
  if (yolDurumu.isDirectory()) {
    console.error(T.isFolder(yol));
  } else {
    console.error(T.notAFile(yol));
  }
  process.exit(1);
}

// ── YÜZEY:tekil · BAŞLANGIÇ ── (BKM-DNT-A06) Tek-dosya yüzeyinin üretici çağrı
//   bölgesi. Kapı kapsamı nöbeti (`yuzeyGercekUreticileri`) bu iki işaret
//   arasını tarar ve ilanın `tekil` sütunuyla karşılaştırır; işaretler
//   silinirse nöbet susmaz, bölgenin yokluğunu bildirir. Bölgeye yeni bir
//   üretici çağrısı girerse ilana da `tekil` yüzeyi yazılmak zorundadır.
try {
  const kaynak = readFileSync(yol, "utf8");
  const program = ayristir(belirtecle(kaynak));
  console.log(agaciYaz(program, LANG));

  // Tekil dosya da örtü-farkındadır: dosyanın bulunduğu dizinin
  // oz/siniflama/ortu.json'u varsa enum genişler; yoksa taban (find-up sonraki tur).
  const snf = siniflamaOrtuMerge(siniflamaYukle(SNF_YOL), siniflamaOrtuYukle(dirname(yol)));
  const tanilar = dogrula(program, snf, yol, kaynak, { dil: LANG });   // RF-T6-A04: ÖzelKural hedef-süzgeci · ham metin: şekil nöbeti
  // göç motor turu A10 kapanışı (2026-07-27): tek-dosya önek bekçisi emekli edildi
  // (`öneksiz-anadizin` · `eski-giriş-adı`); giriş dosyasının kanonik adı artık
  // MIM-3 disk mutabakatı ile DIL-1.2 ad sözleşmesinin işidir.

  if (hedef) {
    // Drift'li ağaç iskeletlenmez — sağlam kök → düzenli dal.
    if (tanilar.some((t) => t.duzey === "hata")) {
      tanilariYaz(yol, tanilar);
      console.error(T.skeletonRefused);
      process.exit(4);
    }
    iskeletiUret(program, snf, hedef);
  } else {
    tanilariYaz(yol, tanilar);
    // C9 (bug-avı · sinav2-A7 akrabası): tek-dosya "temiz"i bütün-temiz sanılmasın.
    console.log(T.singleFileNote);
    if (tanilar.some((t) => t.duzey === "hata")) process.exit(4);
  }
} catch (e) {
  if (e instanceof SozDizimHatasi) {
    console.error(sozDizimSatiri(yol, sozDizimTanisi(e)));
    process.exit(2);
  }
  throw e;
}
// ── YÜZEY:tekil · BİTİŞ ──

function iskeletiUret(
  program: Parameters<typeof iskeletPlani>[0],
  snf: Parameters<typeof iskeletPlani>[1],
  hedef: string,
): void {
  const uygulamalar = iskeletYaz(iskeletPlani(program, snf), hedef);
  console.log(T.skeleton(hedef));
  let dizin = 0;
  let dosya = 0;
  let atlandi = 0;
  for (const u of uygulamalar) {
    const im = u.durum === "atlandı" ? "·" : "+";
    const et = u.durum === "atlandı" ? "atlandı" : u.oge.tur;
    console.log(`${im} ${T.skeletonKind(et).padEnd(7)} ${u.oge.yol}${u.durum === "atlandı" ? T.exists : ""}`);
    if (u.durum === "atlandı") atlandi++;
    else if (u.oge.tur === "dizin") dizin++;
    else dosya++;
  }
  console.log(T.skeletonDone(dizin, dosya, atlandi));
}

/**
 * Proje dizinini denetler (Kapı 2): ana.sar → beklenen · disk → gerçek.
 *   1. MIM-3: ana.sar var mı?           → yoksa ana-yok (hata) + çık
 *   2. tüm .sar'lar ayrışır            → KOD indeksi (çok-dosya dar kapsam)
 *   3. denetle: kayıp-yapı · bildirilmemiş-dosya · yer-uyuşmazlığı
 *   4. referansTanıları: kırık-referans (dosya başına)
 *   5. kuralTanıları: kural-ihlali (ASCII-kebap ad zorlaması)
 *  Çıkış: 0 temiz/yalnız-uyarı · 2 söz dizim hatası · 4 denetim drift'i (hata).
 */
function denetleKomutu(dizin: string, anaYolu?: string): number {
  // IKD-DIL-A05: kabuğun cümleleri command-texts.ts içinde iki dilde durur; MCP
  // `denetle-proje` köprüsü bu çıktıyı aynen döndürdüğü için iki yüz aynı sesi verir.
  // The sentences live in command-texts.ts; the MCP bridge returns this output as it is.
  const C = T.check;
  console.log(C.heading(dizin, anaYolu));
  // BKM-OLG-A07: vade nöbetlerinin "bugün"ü CLI bayrağından enjekte edilir (determinizm).
  const tarihIdx = args.indexOf("--tarih");
  const bugun = tarihIdx >= 0 && args[tarihIdx + 1] && !args[tarihIdx + 1].startsWith("--")
    ? args[tarihIdx + 1]
    : undefined;
  // KARAR mantığı saf çekirdekte yaşar (denetim.ts denetimKos — programatik yüz);
  // bu kabuk yalnız SUNUMDUR: akışı raporla ile basar, özet metnini kurar, çıkış kodunu döner.
  // ÖZETLEME KAPALI KİPİ: `--tam-liste` gösterim katlamasını tamamen kapatır.
  // Üç-satır kısıtı insan okuyucu içindir; ölçüm yapan ajan tam dökümü ister ve
  // tür dökümündeki sayılar iki kipte de aynıdır (değişen yalnız sunumdur).
  const tamListe = args.includes("--tam-liste");
  const s = denetimKos(dizin, { anaYolu, bugun, snfYol: SNF_YOL, tamListe });
  if (s.sozdizimHata) {
    const h = s.sozdizimHata;
    console.error(sozDizimSatiri(h.etiket, h.tani, dizin));
    return s.cikis;
  }
  // göç motor turu A02 kapanışı (Karar A · ikinci parça): `--tanı <kod>` süzgeci hem kanonik
  // hem katlanmış (diakritiksiz) yazımı KABUL eder; başlıkta ve raporda basılan
  // kimlik HER ZAMAN kanoniktir. Bayrak verilmezse çıktı bayt-bayt değişmez.
  const taniIdx = args.findIndex((a) => a === "--tanı" || a === "--tani");
  const taniGirdi = taniIdx >= 0 && args[taniIdx + 1] && !args[taniIdx + 1].startsWith("--")
    ? args[taniIdx + 1]
    : undefined;
  let suzgec: string | undefined;
  if (taniIdx >= 0) {
    if (!taniGirdi) {
      console.error(C.filterNeeds);
      return 1;
    }
    suzgec = taniKodCoz(canonicalOf(taniGirdi, "diagnostic") ?? taniGirdi, siniflamaOrtuMerge(siniflamaYukle(SNF_YOL), siniflamaOrtuYukle(dizin)));
    if (!suzgec) {
      console.error(C.filterUnknown(taniGirdi));
      return 1;
    }
    console.log(C.filter(suzgec, taniGirdi));
  }
  if (tamListe) console.log(C.fullList);
  for (const r of s.akis) {
    const tanilar = suzgec ? r.tanilar.filter((t) => t.kod === suzgec) : r.tanilar;
    if (tanilar.length) raporla(r.dosya, LANG === "tr" ? tanilar : tanilar.map((t) => taniDilineCevir(t, LANG)));
  }
  if (!s.tamKosum) return s.cikis;

  const muafNotu = s.muaflar.size ? C.exempt(s.muaflar.size) + [...s.muaflar].join(" · ") : "";
  // ── YUZ-3 (VIT-K77-A02): build-sonu karnesi — tek bakışta plan sağlığı.
  const krn = s.karne!;
  const kd = krn.durumlar;
  // OGR-5: karne ürün kapsamındadır; örnek dünyasının açık Adımları ayrı satırla görünür.
  const dersNotu = s.dersAcik > 0 ? C.lessons(s.dersAcik) : "";
  // RF-T6-A02 · SOL HÜKMÜ (b): dayanak eşleme borcu KARNEDE yaşar (tek satır, ürün/örnek ayrık).
  const dy = s.dayanak;
  const dayanakNotu = dy.urun > 0 ? C.basisOpen(dy.urun, dy.kuralsizKarar) : C.basisFull(dy.beyanli, dy.ornek, dy.kuralsizKarar);
  // ── PROJE AYRIMI (KPS-AYR-A01 · YAS-3.3) ────────────────────────────────────
  //   Çatı kökünden koşulan denetim, bulguları hangi Projenin taşıdığını ADIYLA
  //   söyler. Bugüne kadar doğru kullanım "her projeyi kendi kökünden denetle"
  //   idi ve bu sınır belgede yazılıydı; o cümle bu blokla emekli olur, çünkü
  //   çatı kökünden okunan tablo artık her projenin kendi haneleriyle gelir.
  //   Tek projeli bir depoda liste BOŞTUR ve bu blok tek bayt basmaz.
  const projeBloku = (): string => {
    const projeSayisi = s.projeGruplari.filter((p) => !p.catininKendisi).length;
    if (projeSayisi < 2) return "";
    const satirlar = s.projeGruplari.map((p) => {
      const ad = p.catininKendisi ? C.umbrella : p.ad ? `${p.ad} (${p.kod})` : p.kod;
      const k = p.karne;
      const kd2 = k?.durumlar ?? {};
      const karne = k ? C.projectCard(k.dugum, k.adim) +
        `🟢 ${kd2["tamamlandı"] ?? 0} · 🟡 ${kd2["geliştirmede"] ?? 0} · 🔵 ${kd2["beklemede"] ?? 0}` : "";
      return `   ${ad} — ` + C.projectCounts(p.hata, p.uyari, p.bilgi, p.dosyaSayisi) + karne;
    }).join("\n");
    // KPS-KOD-A01 · ORK-4: kardeş projelerin ortak kodları BEKLENEN durumdur ve
    // tanı üretmez; sayı burada okunur ki "ikinci projenin sekiz düğümü nereye
    // gitti" sorusu bir daha sorulmasın. Ayrışamayan kök ise çevrimin sustuğu
    // yerdir: aynı Proje kodu iki kökte ilanlıysa ad alanı ayıramaz ve bunu söyler.
    const ak = s.adAlani;
    const ortak = ak.ortakKod.length ? C.sharedIds(ak.ortakKod.length) + ak.ortakKod.map((o) => o.kod).join(" · ") : "";
    const ayrisamayan = ak.ayrisamayan.length
      ? C.inseparable(ak.ayrisamayan.map((a) => `${a.kod} (${a.dosyalar.join(" · ")})`).join("; "))
      : "";
    return C.projects(projeSayisi) + `${satirlar}${ortak}${ayrisamayan}`;
  };
  const karneSatiri = C.card(krn.dugum, krn.adim) +
    `🟢 ${kd["tamamlandı"] ?? 0} · 🟡 ${kd["geliştirmede"] ?? 0} · 🔵 ${kd["beklemede"] ?? 0} · ⛔ ${kd["bloklu"] ?? 0}${dayanakNotu}${dersNotu}`;
  // MOTOR SUSMAZ (Founder 2026-07-14): açık adım varken motor "bitti/TAM-yeşil" DEMEZ.
  const acikSayi = s.acikAdimlar.length;
  const acikBlok = (): string => {
    if (acikSayi === 0) return "";
    const gelistirmede = s.acikAdimlar.filter((a) => (a.step ? !a.step.waiting : /geliştirmede/.test(a.tani.mesaj))).length;
    // İngilizce kipte satır tanının İngilizce hanesinden kurulur; sayım yukarıda kanonik metinden yapıldı.
    const liste = s.acikAdimlar.slice(0, 8).map((a) => LANG === "en"
      ? `   • ${(a.tani.dilMetinleri?.en.mesaj ?? a.tani.mesaj).replace(/(?:Adım|Step) ("[^"]+") is still open \([^)]*\)\.(?: Task(?=:))?/u, "$1")}`
      : `   • ${a.tani.mesaj.replace(/^.. AÇIK (?:ADIM|STEP) \([^)]*\) /, "").replace(/\. Motor bunu.*$/, "")}`).join("\n");
    const artan = acikSayi > 8 ? C.moreOpen(acikSayi - 8) : "";
    return C.open(acikSayi, gelistirmede, acikSayi - gelistirmede) + `${liste}${artan}`;
  };
  // ── TÜR DÖKÜMÜ — kapının kendi sayısını dürüstçe söylediği yer ──────────────
  //   Dosya başına basılan özet satırı yalnız O DOSYANIN kalanını anlatır; bir
  //   tanının gerçek ağırlığı ancak burada görünür. Sayı ayrı bir sayaçtan değil,
  //   hata/uyarı toplamını da üreten tek sayım noktasından gelir (denetimKos),
  //   bu yüzden çıktıyı metin olarak ayrıştırmaya gerek yoktur.
  const turBloku = (): string => {
    if (!s.turDokumu.length) return "";
    const gercekToplam = s.turDokumu.reduce((t, r) => t + r.toplam, 0);
    const basilanSatir = s.akis.reduce((t, r) => t + r.tanilar.length, 0);
    const genislik = Math.max(...s.turDokumu.map((r) => String(r.toplam).length));
    const satirlar = s.turDokumu.map((r) =>
      `   ${String(r.toplam).padStart(genislik)} × ${diagnosticName(r.kod, LANG)} — ${C.files(r.dosyaSayisi)} · ${r.duzeyler.map(C.badge).join(" + ")}`).join("\n");
    return C.kinds(s.turDokumu.length, gercekToplam, basilanSatir) + satirlar + C.kindsNote;
  };
  if (s.toplamHata + s.toplamUyari === 0) {
    if (acikSayi === 0) {
      console.log(`${C.allGreen(s.anaEtiket)}${muafNotu}\n${karneSatiri}${projeBloku()}${turBloku()}`);
      return 0;
    }
    console.log(`${C.cleanButOpen}${muafNotu}\n${karneSatiri}${projeBloku()}${acikBlok()}${turBloku()}`);
    return 0;
  }
  const riskli = [...s.dosyaTanilari.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([d, n]) => `${d} (${n})`).join(" · ");
  console.log(`${C.summary(s.toplamHata, s.toplamUyari)}${muafNotu}\n${karneSatiri}${projeBloku()}${riskli ? C.most(riskli) : ""}${acikBlok()}${turBloku()}`);
  return s.cikis;
}

/** İki dize arasındaki Levenshtein düzenleme uzaklığı — bilinmeyen komut için en
 *  yakın öneriyi bulmakta kullanılır (CLI kapısı turu). */
function duzenlemeUzakligi(a: string, b: string): number {
  const satirlar = a.length + 1;
  const sutunlar = b.length + 1;
  const dp: number[][] = Array.from({ length: satirlar }, () => new Array<number>(sutunlar).fill(0));
  for (let i = 0; i < satirlar; i++) dp[i][0] = i;
  for (let j = 0; j < sutunlar; j++) dp[0][j] = j;
  for (let i = 1; i < satirlar; i++) {
    for (let j = 1; j < sutunlar; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

/** Bilinmeyen bir komuta en yakın tanınan komutu önerir; uzaklık makul değilse
 *  (yazım hatası gibi görünmüyorsa) undefined döner — uydurma öneri basılmaz. */
function enYakinKomut(girdi: string, adaylar: readonly string[]): string | undefined {
  let enIyi: string | undefined;
  let enKisaMesafe = Infinity;
  for (const aday of adaylar) {
    const mesafe = duzenlemeUzakligi(girdi, aday);
    if (mesafe < enKisaMesafe) { enKisaMesafe = mesafe; enIyi = aday; }
  }
  return enKisaMesafe <= Math.max(2, Math.ceil(girdi.length / 2)) ? enIyi : undefined;
}

// `--help` metni command-texts.ts içinde yaşar; komut eklendiğinde orada da bir satır
// alır (nöbet: cli-kapisi.test.ts otuz beş alt komutu sayar).
// The help text lives in command-texts.ts; a new command gets a row there.

// ── `sira <dizin>` (ORK-3) — DAG'dan türetilmiş yürütme sırası ────────────────
//    Bağımlılık zinciri olan Adım'ları topolojik sırada + türetilmiş ardıllarıyla
//    listeler. Döngü varsa sıra üretilemez (döngüsel-bağımlılık → çıkış 4).
function siraKomutu(dizin: string): number {
  const { programlar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    console.error(T.syntaxErrors(hatalar.length));
    return 2;
  }
  const dag = dagKur(programlar);
  const donguTani = dagTanilari(dag);
  if (donguTani.length) {
    console.error(T.cycle(donguTani.length, "order"));
    for (const { dosya, tani } of donguTani) console.error(`  • ${taniDilineCevir(tani, LANG, programlar.get(dosya)?.language).mesaj} (${dosya}:${tani.satir})`);
    return 4;
  }
  const { sira } = topolojikSira(dag);
  const zincirli = sira.filter((k) => {
    const d = dag.dugumler.get(k)!;
    return d.tip === "Adım" && (d.oncekiler.length > 0 || d.sonrakiler.length > 0);
  });
  console.log(T.orderHeading(dag.dugumler.size, zincirli.length));
  let no = 1;
  for (const kod of zincirli) {
    const d = dag.dugumler.get(kod)!;
    const onc = d.oncekiler.length ? T.before(d.oncekiler) : "";
    const ard = d.sonrakiler.length ? T.after(d.sonrakiler) : "";
    console.log(`${String(no++).padStart(3)}. ${kod}${onc}${ard}`);
  }
  if (!zincirli.length) console.log(T.orderEmpty);
  return 0;
}

// ── `sonraki <dizin>` — Adım-seçici CANLI ────────────────────────────────────
//    "Şimdi ne koşulabilir?" — bütün öncülleri tamamlanmış, açık (beklemede/
//    geliştirmede) Adımları topolojik sırada gösterir; geliştirmede olan (aktif
//    cephe · ORK-3.2) öne alınır. Deterministik MEKANİZMA (STR-3 AÇIK); HANGİSİNİN
//    seçileceği/kime atanacağı ZEKÂ'nın işidir (Apex, gizli). ŞEF bir sonraki
//    işi bu listenin başından alır.
function sonrakiKomutu(dizin: string): number {
  const { programlar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    console.error(T.syntaxErrors(hatalar.length));
    return 2;
  }
  const dag = dagKur(programlar);
  const donguTani = dagTanilari(dag);
  if (donguTani.length) {
    console.error(T.cycle(donguTani.length, "next"));
    for (const { dosya, tani } of donguTani) console.error(`  • ${taniDilineCevir(tani, LANG, programlar.get(dosya)?.language).mesaj} (${dosya}:${tani.satir})`);
    return 4;
  }
  const hazir = secilebilirAdimlar(dag);
  if (!hazir.length) {
    console.log(T.nextEmpty);
    return 0;
  }
  const aktif = hazir.filter((a) => a.aktif).length;
  console.log(T.nextHeading(hazir.length, aktif));
  let no = 1;
  for (const a of hazir) {
    const im = a.aktif ? "🚧" : "🔵";
    console.log(`${String(no++).padStart(3)}. ${im} ${a.kod} — ${a.ne || T.noIntent}`);
    console.log(`      ${a.dosya}:${a.satir}`);
  }
  console.log(T.nextFirst(hazir[0].kod, hazir[0].aktif));
  return 0;
}

// ── `ray <dizin>` (E1-A07) — Blok→ray OTOMATİK iniş ──────────────────────────
//    İlan edilen HER Blok, bağımlı DAG'ının topolojik sırasına elle-wire OLMADAN
//    iner; durumu Adımlardan türetilir. "Makine takip eder, insan wire etmez"
//    (Founder 2026-07-13 · anadizin-takip mekanizması · STR-3 AÇIK mekanizma).
function rayKomutu(dizin: string): number {
  const { programlar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    console.error(T.syntaxErrors(hatalar.length));
    return 2;
  }
  const dag = dagKur(programlar);
  const donguTani = dagTanilari(dag);
  if (donguTani.length) {
    console.error(T.cycle(donguTani.length, "rail"));
    for (const { dosya, tani } of donguTani) console.error(`  • ${taniDilineCevir(tani, LANG, programlar.get(dosya)?.language).mesaj} (${dosya}:${tani.satir})`);
    return 4;
  }
  const ray = blokRayi(programlar, dag);
  if (!ray.length) {
    console.log(T.railEmpty);
    return 0;
  }
  const ikon = (d: string) => d === "tamamlandı" ? "🟢" : d === "geliştirmede" ? "🚧" : "🔵";
  const kalan = ray.filter((b) => b.durum !== "tamamlandı").length;
  console.log(T.railHeading(ray.length, kalan));
  for (const b of ray) {
    const onc = b.oncekiler.length ? T.before(b.oncekiler) : "";
    console.log(`${String(b.sira).padStart(3)}. ${ikon(b.durum)} ${b.kod} — ${b.ad}${onc}`);
    console.log(`      ${b.dosya}:${b.satir}`);
  }
  console.log(kalan ? T.railOpen(kalan) : T.railDone);
  return 0;
}

// ── `omurga <dizin>` — Akış omurgası CANLI (akis_omurgasi.sar'ın çalışan yüzü) ──
//    Projenin hangi durakta olduğunu DURUMDAN hesaplar + her durağın motora İŞLİ
//    bekçilerini gösterir. Harita (is/plan/akis_omurgasi.sar) betimler; bu komut YÜRÜTÜR.
function omurgaKomutu(dizin: string): number {
  const { programlar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    console.error(T.syntaxErrors(hatalar.length));
    return 2;
  }
  // Proje geneli düğüm-tipi varlığı (durak sinyalleri) + Adım durum sayımı.
  const tipVar = new Set<string>();
  const durumSay = new Map<string, number>();
  let koniDolu = 0, adimTop = 0;
  const gez = (n: Dugum): void => {
    if (n.tur === "widget") {
      tipVar.add(n.ad);
      if (n.ad === "Adım") {
        adimTop++;
        const al = (a: string) => [...n.parametreler, ...n.ozellikler].find((x) => x.ad === a)?.deger?.metin;
        const d = al("durum"); if (d) durumSay.set(d, (durumSay.get(d) ?? 0) + 1);
        if (al("görev") || al("kabul") || al("referans") || al("üretir")) koniDolu++;   // koni sinyali (herhangi koni alanı)
      }
    }
    for (const c of n.cocuklar) gez(c);
  };
  for (const p of programlar.values()) for (const b of p.bildirimler) gez(b);

  const has = (...t: string[]) => t.some((x) => tipVar.has(x));
  const anadizinVar = !!anadizinBul(dizin);
  const kodlanan = (durumSay.get("geliştirmede") ?? 0) + (durumSay.get("tamamlandı") ?? 0);
  const hepsiBitti = adimTop > 0 && durumSay.get("tamamlandı") === adimTop;

  // Durak durumları: ✅ geçildi · 🔄 aktif · ⬜ henüz · 👤 insan
  interface D { ikon: string; ad: string; durum: string; bekci: string }
  const dur = (kosul: boolean, aktif: boolean) => kosul ? "✅" : aktif ? "🔄" : "⬜";
  const dogus = anadizinVar && has("Teknoloji", "Takım");
  const yasa = has("Anayasa", "Kural", "GenelKural", "ÖzelKural", "Mekanizma");
  const iskelet = has("Blok") && has("Katman", "AltKatman") && has("Adım");
  const koni = adimTop > 0 && koniDolu === adimTop;
  const B = backboneTexts(LANG);
  const say = (d: string): number => durumSay.get(d) ?? 0;
  const duraklar: D[] = [
    { ikon: dur(dogus, anadizinVar), ad: B.birth.name, durum: dogus ? B.birth.done : anadizinVar ? B.birth.partial : B.birth.none, bekci: B.birth.guard },
    { ikon: dur(yasa, dogus), ad: B.law.name, durum: yasa ? B.law.done : B.law.none, bekci: B.law.guard },
    { ikon: dur(iskelet, yasa || dogus), ad: B.frame.name, durum: iskelet ? B.frame.done : B.frame.none, bekci: B.frame.guard },
    { ikon: dur(koni, iskelet), ad: B.cone.name, durum: adimTop ? B.cone.done(koniDolu, adimTop) : B.cone.none, bekci: B.cone.guard },
    { ikon: "👤", ad: B.maturity.name, durum: B.maturity.state, bekci: B.maturity.guard },
    { ikon: dur(hepsiBitti, kodlanan > 0), ad: B.build.name, durum: kodlanan ? B.build.some(kodlanan) : B.build.none, bekci: B.build.guard },
    { ikon: dur(hepsiBitti, kodlanan > 0), ad: B.status.name, durum: `🟢 ${say("tamamlandı")} · 🚧 ${say("geliştirmede")} · 🔵 ${say("beklemede")}${say("doğrulanmamış") > 0 ? ` · 🟠 ${say("doğrulanmamış")}` : ""}`, bekci: B.status.guard },
  ];

  console.log(B.heading(dizin));
  console.log(B.plan);
  for (let i = 0; i < 5; i++) { const d = duraklar[i]; console.log(`  ${d.ikon} ${d.ad} — ${d.durum}\n      🛡️ ${d.bekci}`); }
  console.log(B.code);
  for (let i = 5; i < 7; i++) { const d = duraklar[i]; console.log(`  ${d.ikon} ${d.ad} — ${d.durum}\n      🛡️ ${d.bekci}`); }
  // Odak = sırayla ilk "✅ değil ve 👤 değil" durak (henüz geçilmemiş ilk kapı).
  const odak = duraklar.find((d) => d.ikon !== "✅" && d.ikon !== "👤");
  if (!anadizinVar) console.log(B.notBorn);
  else if (hepsiBitti && !odak) console.log(B.finished);
  else if (odak) console.log(B.focus(odak.ad.replace(/^\S+ /, "")));
  else console.log(B.mature);
  return 0;
}

/** Çeviri komutunun sunumu. / The presentation of the translate command. */
async function translateCommand(target: string, lang: Lang, plain: boolean, dryRun: boolean): Promise<number> {
  const { lineRanges, translateProject } = await import("./translate-project.ts");
  const M = T.translate;
  const result = translateProject(target, lang, { mode: plain ? "plain" : "default", dryRun });
  if (result === undefined) {
    console.error(M.notFound(target));
    return 1;
  }
  console.log(M.heading(target, lang, plain));
  for (const f of result.converted) console.log(M.row(f.file, f.words));
  if (result.converted.length) console.log("");
  if (result.converted.length + result.unparsable.length + result.refused.length === 0) console.log(M.nothing(lang));
  else console.log(M.converted(result.converted.length, result.converted.reduce((n, f) => n + f.words, 0), dryRun));
  if (result.converted.length && result.same.length) console.log(M.same(result.same.length, lang));
  if (result.sealed.length) console.log(M.sealed(result.sealed.length));
  const inexact = result.converted.filter((f) => f.inexactLines.length > 0);
  if (inexact.length) {
    console.log(M.inexact(inexact.length, inexact.reduce((n, f) => n + f.inexactLines.length, 0)));
    for (const f of inexact) console.log(M.lines(f.file, lineRanges(f.inexactLines)));
  }
  if (result.unparsable.length) {
    console.error(M.unparsable(result.unparsable.length));
    for (const f of result.unparsable) console.error(sozDizimSatiri(f.file, sozDizimTanisi(f.error), statSync(target).isDirectory() ? target : dirname(target)));
  }
  if (result.refused.length) {
    console.error(M.refused(result.refused.length));
    for (const f of result.refused) console.error(`✖ ${f.file} — ${M.reason[f.reason]}`);
  }
  if (result.git && result.converted.length) console.log(M.git);
  if (result.converted.length + result.same.length > 0) console.log(M.notTranslated(lang, statSync(target).isDirectory()));
  return result.refused.length ? 4 : result.unparsable.length ? 2 : 0;
}

/** Proje kökündeki ebedi mührü okur (yoksa undefined — tüm ebediler mühürsüz sayılır). */

/**
 * EBEDİ kuralları mühürler (M-2 · PLN-6). Bilinçli + loglu işlem (FEL-4):
 * mühür sonrası ebedi kurala her dokunuş `ebedi-ihlal` HATASI verir;
 * yeniden mühürleme yalnız bu komutla (karar KARARLAR'a yazılmalı).
 */
function kilitleKomutu(dizin: string): number {
  // A08 (bug-avı C1): TEK ortak yükleyici (denetle ile DRY) — bilerek-hatalı
  // pragması artık tanınır: muaf+bozuk dosya mühürlemeyi KESMEZ (eskiden kendi
  // yükleyicisi pragmayı bilmiyordu, tek bozuk fikstür tüm kilitlemeyi çıkış-2
  // ile durduruyordu). Muaf-OLMAYAN sözdizim hatası kapıyı kapatmaya devam eder.
  const { programlar, muaflar, hatalar } = programlariYukle(dizin);
  if (hatalar.length) {
    const h = hatalar[0];
    console.error(sozDizimSatiri(h.etiket, h.tani, dizin));   // MGZ-A03: denetimle aynı biçim ve kimlik
    return 2;
  }
  if (muaflar.size) console.log(T.lockExempt(muaflar.size));
  const env = ebediEnvanter(programlar);
  if (env.size === 0) {
    console.log(T.lockEmpty);
    return 0;
  }
  const lang = projectLanguage(dizin), file = join(dizin, RULE_LOCK_FILES[lang]), other = join(dizin, RULE_LOCK_FILES[lang === "tr" ? "en" : "tr"]);
  writeFileSync(file, ruleLockText(lang, T.lockNote, new Date().toISOString().slice(0, 10), env), "utf8");
  rmSync(other, { force: true });   // iki kilit birbirini yalanlar / two locks would contradict each other
  console.log(T.locked(env.size, file));
  for (const [kod, e] of env) console.log(`   · ${kod}  (${e.dosya}:${e.satir})`);
  return 0;
}

/** Denetim tanılarını yazar (konumsuzlarda kaynak gösterilmez — mesaj yolu içerir).
 *  MGZ-A06: konumsuz tanı anlattığı dosyayı ya da klasörü `hedefDosya` alanında
 *  taşıyorsa konum sütununa o hedef, denetlenen köke göreli olarak basılır; kayıt
 *  yine giriş dosyasının bulgusudur, okuyucu ise bulgunun anlattığı yeri görür. */
function raporla(kaynak: string, tanilar: Tani[]): void {
  if (tanilar.length === 0) return;
  const im = (d: string): string => (d === "hata" ? "✖" : d === "uyarı" ? "⚠" : "ℹ");
  for (const t of tanilar) {
    const konum = t.satir > 0 ? ` ${kaynak}:${t.satir}:${t.sutun}`
      : t.hedefDosya ? ` ${posix.join(posix.dirname(kaynak), t.hedefDosya)}` : "";
    console.log(`${im(t.duzey)}${konum} [${diagnosticName(t.kod, LANG)}] ${t.mesaj}`);
    if (t.oneri) console.log(`   ↳ ${t.oneri}`);
  }
}

function tanilariYaz(yol: string, tanilar: Tani[]): void {
  if (tanilar.length === 0) {
    console.log(T.noDrift);
    return;
  }
  const im = (d: string): string => (d === "hata" ? "✖" : d === "uyarı" ? "⚠" : "ℹ");
  console.log(T.drift(tanilar.length));
  for (const t of tanilar.map((x) => taniDilineCevir(x, LANG))) {
    console.log(`${im(t.duzey)} ${yol}:${t.satir}:${t.sutun} [${diagnosticName(t.kod, LANG)}] ${t.mesaj}`);
    if (t.oneri) console.log(`   ↳ ${t.oneri}`);
  }
}
