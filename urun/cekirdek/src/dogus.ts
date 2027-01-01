// ═══════════════════════════════════════════════════════════════════════════
// dogus.ts — 🎁 DOĞUŞ PAKETİ YAZICISI (DPK-A02 · Founder 2026-07-17 · GOC-A10 · Founder 2026-08-23)
//
//   "flutter create" paritesi: boş dizinde tek komutla ÇALIŞIR proje doğar —
//   anadizin (MIM-3) + durum devri + öğrenme rafı + ilk plan (MIM-1 tam-zincir).
//   Şablonlar TEK kaynaktan okunur: ogreti/sablon/dogus/ (insan gözle açar,
//   düzenler; burada metin tutulmaz — YUZ-1.2). Yer-tutucular: {{AD}} ad ·
//   {{KOD}} koddan türetilmiş BÜYÜK kısaltma · {{TARIH}} doğum günü ·
//   {{PROJE}} / {{PROJEKOD}} çalışma alanının ilk projesi.
//
//   İKİ TÜR (GOC-A10 · Founder 2026-08-23): doğuş komutu artık "tek proje mi,
//   çalışma alanı mı" diye sorar. `proje` türünde hedef dizin doğrudan Proje
//   kökü olur; `calisma-alani` türünde hedef dizin ÇalışmaAlanı kökü olur ve
//   ilk proje onun altında kendi köküyle doğar (MIM-1.1: çalışma alanı en az
//   bir bağımsız Proje kökünü sarar). Soru metni CLI ile MCP'de aynı sestir.
//
//   KÖKÜN KAPILARI (BKM-DNT-A15 · 2026-09-09): paket bir zamanlar yalnız altı
//   dosya yazıyordu ve doğan kökü KAPISIZ bırakıyordu. Ölçüm beş eksiği tek tek
//   göstermiştir: yok sayma istisnası olmadan küresel `*.sar` kuralı projenin
//   bütün hafızasını depodan uzak tutuyor, yürütücü ayarı olmadan ajan ürünün
//   araçlarına hiç erişemiyor, yönerge ikizinin tek kanadı doğduğu için ikiz
//   nöbeti kendi konusunu bulamıyor, kanca olmadan hiçbir yazımdan sonra denetim
//   koşmuyor ve kanon işaretçisi olmadan eklenti tip sistemi kaydını çözemiyordu.
//   Beş kapı artık her doğan kökle birlikte doğar ve hepsi o kökün KENDİ
//   dosyalarında yaşar; kullanıcının makinesindeki küresel ayarlara dokunulmaz.
//
//   KİTAPLIK KADEMESİ ZORUNLUDUR (Founder hükmü 2026-09-09): giriş ilanı artık
//   Kitaplık açar ve rafları Kitaplıkların içine koyar; kökün altına çıplak Raf
//   yazılmaz. Doğan proje ağacı bu yüzden `is/`, `ogreti/` ve `oz/` kitaplıklarını
//   taşır. Aynı hükmün ikinci yarısı zaman eksenidir: çalışma alanı doğrudan Faz
//   içeremez ve giriş ilanına hiçbir Faz yazılmaz; mevsim, projenin plan dosyasında yaşar.
//
//   Governance≠Compiler korunur: motor İSKELETİ yazar, NİYETİ insan/ajan
//   doldurur — doğan her dosya kendi doldurma öğretisini içinde taşır (YAS-3.4).
//   Dolu-dizin sözleşmesi (YUZ-1.3 ruhu): var olan dosya ASLA ezilmez, atlanır
//   ve rapor ne yapılmadığını açıkça söyler. Tek istisna yok sayma dosyasıdır ve
//   orada da silme yoktur: yalnız eksik satır, yani küresel kuralın istisnası ya
//   da motorun iz klasörü, sona eklenir.
//
//   İki katman AYRIK (iskeletci.ts deseni):
//     dogusManifesti()  → saf; diske dokunmaz (test edilebilir)
//     dogusYaz()        → etkili; manifesti diske yazar (ezmez → atlar)
// ═══════════════════════════════════════════════════════════════════════════

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ayristir } from "./ayristirici.ts";
import { belirtecle } from "./belirtec.ts";
import { LOGO_EN_BUYUK, svgSuzgeci, type LogoKusuru } from "./bina.ts";   // IKD-DIL-A09: logonun güvenlik kararı motorla aynı / the same decision about a logo as the engine
import { dilBaglami } from "./dil-baglami.ts";   // DPK-A03: ajan dil bağlamı — kanondan üretilir
import { dilHanesi, type CiktiDili } from "./cevir.ts";   // MGZ-A11: rapor ve sorunun İngilizce hanesi
import { girisSinifi } from "./kimlik.ts";
import { findProjectLanguage } from "./project-language.ts";
import { findSourceLanguage } from "./file-language.ts";
import { readerLanguage, type Environment } from "./reader-language.ts";
import { canonicalOf, toLower, wordFor, type Lang } from "./vocabulary.ts";
import { yokSaymaIstisnaSatirlari, yokSaymaIstisnasiEksikleri, izKlasoruSatiriEksigi, kapiKlasoruSatirlariEksigi, KAPI_KLASORU_ISTISNASI } from "./yonerge-ikizi.ts";   // BKM-DNT-A15: küresel yok sayma tuzağının desen listesi TEK kaynaktadır

const DOGUS_SABLON_KOK = fileURLToPath(new URL("../../../ogreti/sablon/dogus/", import.meta.url));

/**
 * DOĞURAN KURULUMUN KÖKÜ (BKM-DNT-A15). Doğan kökün kapıları, kendisini doğuran
 * Sarmal kurulumunun adresini bilmek zorundadır: yürütücü ayarı sunucuyu, kapı
 * kancası motoru, kanon işaretçisi ise tip sistemi kaydını o adresten çözer.
 * Adres tahmin edilmez, ÖLÇÜLÜR: bu modülün kendi dosya yolundan yukarı çıkılır,
 * dolayısıyla kurulum nereye kurulmuş olursa olsun doğan kök doğru yeri gösterir.
 *
 * Bu ölçüm bugün yalnız DOĞUM ANININ RAPORUNU besler: doğan kökün kayıtlarına
 * artık mutlak yol değil, aşağıdaki taşınabilir adres yazılır (EKL-F6-A08).
 */
export const SARMAL_KURULUM_KOKU = resolve(fileURLToPath(new URL("../../../", import.meta.url)));
/** Sunucunun giriş dosyası — doğuran kurulumdaki ölçülmüş yeri. */
export const SARMAL_MCP_YOLU = join(SARMAL_KURULUM_KOKU, "urun", "cekirdek", "src", "mcp.ts");
/** Komut satırı motoru — doğuran kurulumdaki ölçülmüş yeri. */
export const SARMAL_MOTOR_YOLU = join(SARMAL_KURULUM_KOKU, "urun", "cekirdek", "src", "sarmal.ts");

/**
 * TAŞINABİLİR ADRES (EKL-F6-A08 · Founder hükmü 2026-09-16). Doğan kökün sunucu
 * kaydı motorun yolunu bir ORTAM DEĞİŞKENİNDEN okur ve kayda VARSAYILAN DEĞER
 * KONMAZ. Gerekçe ölçülmüştür: mutlak yol yazan bir kayıt, doğduğu makinede
 * çalışır fakat ağaç bir depoya gönderilip başka bir makinede klonlandığında o
 * yol orada bulunmaz, sunucu hiç açılmaz ve ajan araçların var olmadığı sonucuna
 * varır. Değişkenli adres hiçbir paket yayını gerektirmez; değişken tanımsız
 * olduğunda istemci kaydı yine yükler ve eksik değişkeni ADIYLA bildirir,
 * dolayısıyla kullanıcı ne yapacağını görür. Varsayılan bilinçle konmaz, çünkü
 * bir varsayılan hatayı sessizleştirir ve kullanıcı yanlış bir kuruluma bağlanır.
 * Aynı değişken kapı kancasının motor yoluna ve kanon işaretçisine de hizmet eder.
 */
export const SARMAL_KOK_DEGISKENI = "SARMAL_KOK";
/** Kayıtlara yazılan önek — kabuk ile istemcinin ikisi de bu biçimi genişletir. */
export const SARMAL_KOK_ONEKI = `\${${SARMAL_KOK_DEGISKENI}}`;
/** Sunucunun giriş dosyasının kurulum köküne göreli yolu (POSIX — kayıtlar eğik çizgi yazar). */
export const MCP_GORELI_YOLU = "urun/cekirdek/src/mcp.ts";
/** Komut satırı motorunun kurulum köküne göreli yolu. */
export const MOTOR_GORELI_YOLU = "urun/cekirdek/src/sarmal.ts";
/** Doğan kökün yürütücü ayarına yazılan taşınabilir sunucu adresi. */
export const TASINABILIR_MCP_YOLU = `${SARMAL_KOK_ONEKI}/${MCP_GORELI_YOLU}`;
/** Doğan kökün kapı kancasına yazılan taşınabilir motor adresi. */
export const TASINABILIR_MOTOR_YOLU = `${SARMAL_KOK_ONEKI}/${MOTOR_GORELI_YOLU}`;

/**
 * Doğuş türü: hedef dizin doğrudan Proje kökü mü, ÇalışmaAlanı kökü mü, yoksa bir şirket binası mı olur. Şirket binası
 * katları olan bir çalışma alanıdır: en üst katta yönetim katı ve yasa rafları, onun altındaki katta ofisler (IKD-DIL-A09 · IKD-BIN-A10).
 * The kind of a birth: a project root, a workspace root or a company building. A company building is a workspace with
 * floors: the management floor with its law shelves on the top floor and the offices on the floor below it.
 */
export type DogusTuru = "proje" | "calisma-alani" | "sirket";
export const DOGUS_TURLERI: readonly DogusTuru[] = ["proje", "calisma-alani", "sirket"];
/** Şirket binasının çağrıda verilen parçaları. / What a call may give for a company building. */
export interface SirketSecenekleri {
  /** İkinci katın ofislerinin görünen adları. / The names of the offices on floor 2. */
  ofisler?: readonly string[];
  /** Logonun dosya yolu; yalnız süzgeçten geçen SVG yazılır. / The path of the logo; only an SVG that passes the filter is written. */
  logo?: string;
  /** Ofisleri toplayan klasörün adı; verilirse ofisler onun içinde doğar ve saran kitaplık katsız kalır (IKD-BIN-A07). / The folder that gathers the offices. */
  ofisKlasoru?: string;
  /** Ofis klasörlerinin adı sıra numarasıyla başlar (`01_`, `02_`). / Office folders start with their number. */
  numarali?: boolean;
  /** Zemin katının kitaplıklarının görünen adları (kat sıfır: ortak omurga). / The names of the libraries on the ground floor. */
  zemin?: readonly string[];
}
/** Manifestin okuduğu parçalar: logo burada çözülmüş hâliyle durur. / The parts the manifest reads: the logo is already resolved here. */
export interface SirketParcalari {
  ofisler?: readonly string[];
  logo?: { dosya: string; svg: string };
  ofisKlasoru?: string;
  numarali?: boolean;
  zemin?: readonly string[];
}
/** Çalışma alanı seçilip proje adı verilmediğinde ilk projenin adı. */
export const VARSAYILAN_ILK_PROJE = "ilk_proje";

// ── DOĞUŞUN DİLİ / THE LANGUAGE OF THE BIRTH (IKD-DIL-A06) ───────────────────
//   İki dilin farkı yalnız burada durur: dosya adları, klasörler, şablon klasörü ve eklenen başlıklar.
//   Şablonların İngilizcesi elle yazılmıştır (dogus/en/); Türkçe doğuş bir bayt değişmemiştir.
//   The difference between the two languages lives only here: file names, folders, the template folder and the headings
//   that are appended. The English templates are written by hand (dogus/en/); the Turkish birth did not change by a byte.
interface BirthLayout {
  /** Projenin .sar dosyaları: şablon → köke göreli yol. / The .sar files of a project: template → path from the root. */
  readonly project: ReadonlyArray<readonly [template: string, path: string]>;
  /** İlk Faz dosyası; rapor okuyanı buraya gönderir. / The first phase file; the report sends the reader here. */
  readonly plan: string;
  readonly rootTemplate: string;
  readonly workspaceTemplate: string;
  readonly rootEnding: string;
  readonly ignoreTemplate: string;
  /** Kökün kapıları, yok sayma dosyası dışında. / The gates of the root, without the ignore file. */
  readonly gates: ReadonlyArray<readonly [template: string, path: string]>;
  readonly auditHook: string;
  readonly pointer: string;
  readonly fallbackName: string;
  readonly firstProject: string;
  readonly traceHeading: string;
  /** Var olan yok sayma dosyasına eklenen kapı klasörü satırlarının başlığı (IKD-DIL-A10). / The heading of the gate lines added to an existing ignore file. */
  readonly gateHeading: string;
  readonly exceptionHeading: string;
  /** Şirket binasının düzeni (IKD-DIL-A09). / The layout of a company building. */
  readonly company: CompanyLayout;
}

/** Şirket binasında iki dilin farkı. / What differs between the two languages in a company building. */
interface CompanyLayout {
  readonly roofTemplate: string;
  /** Yönetim katının adı; klasörü de bu addan türer. / The name of the management floor; its folder comes from this name. */
  readonly management: string;
  readonly managementRoot: string;
  /** Projenin durum kaydı şablonu ve yönetim katında onun yerine geçen şablon. / The handover template of a project and the one that replaces it on the management floor. */
  readonly handover: string;
  readonly managementHandover: string;
  /** Yasa raflarının başlangıç dosyaları: şablon → yönetim katına göreli yol. / The starter files of the law shelves. */
  readonly law: ReadonlyArray<readonly [template: string, path: string]>;
  /** Marka rafı, köke göreli. / The brand shelf, from the root. */
  readonly brandShelf: string;
  /** Şablonda ofislerin ve marka rafının yerini tutan yorum satırları. / The comment lines that hold the place of the offices and of the brand shelf. */
  readonly officeMark: string;
  readonly brandMark: string;
  readonly office: (id: string, name: string, folder: string) => string;
  readonly brand: string;
  /** Zemin katının yeri, başlığı ve kitaplık ilanı (IKD-BIN-A07 · MIM-3.2). / The place, heading and declaration of the ground floor. */
  readonly groundMark: string;
  readonly groundHeading: string;
  readonly ground: (id: string, name: string, folder: string) => string;
  /** Ofisleri toplayan katsız kitaplık; `inner` içindeki ofis ilanlarıdır. / The library without a floor that gathers the offices. */
  readonly wrapper: (id: string, name: string, folder: string, inner: string) => string;
  /** Denetim kitaplığının boş rafları, yönetim katına göreli; her biri bir yer tutucuyla doğar. / The empty shelves of the audit library. */
  readonly audit: readonly string[];
  /** Binanın kanca ayarı ve yazma bölgesi kapısı: şablon ile doğduğu yol (IKD-BIN-A08). / The hook settings of a building and its zone gate. */
  readonly hookSettings: string;
  readonly zoneGate: readonly [template: string, path: string];
}

const TRACE_HEADING_EN = "# ── Sarmal: run traces of the engine (they contain the full prompt and never go into the repository) ──";
const EXCEPTION_HEADING_EN = "# ── Sarmal: exceptions to the global ignore file (do not delete) ──";
const GATE_HEADING_EN = "# ── Sarmal: the gates of the root travel with the repository; the personal settings file does not (do not delete) ──";

const birthLayout = (lang: Lang): BirthLayout => (lang === "en" ? {
  project: [
    ["en/handover.sar", "work/status/handover.sar"],
    ["en/lessons.sar", "learning/notes/lessons.sar"],
    ["en/feedback.sar", "learning/notes/feedback.sar"],
    ["en/1_foundation.sar", "work/plan/phase/1_foundation.sar"],
  ],
  plan: "work/plan/phase/1_foundation.sar",
  rootTemplate: "en/main.sar", workspaceTemplate: "en/workspace_main.sar", rootEnding: "_main.sar",
  ignoreTemplate: "en/gitignore.txt",
  gates: [
    ["en/server_settings.json", ".mcp.json"],
    ["en/hook_settings.json", ".claude/settings.json"],
    ["en/birth_lock.mjs", ".claude/hooks/birth-lock.mjs"],
    ["en/audit_gate.mjs", ".claude/hooks/audit-gate.mjs"],
    ["en/pointer.json", "core/taxonomy/pointer.json"],
  ],
  auditHook: ".claude/hooks/audit-gate.mjs", pointer: "core/taxonomy/pointer.json",
  fallbackName: "project", firstProject: "first_project",
  traceHeading: TRACE_HEADING_EN, gateHeading: GATE_HEADING_EN, exceptionHeading: EXCEPTION_HEADING_EN,
  company: {
    roofTemplate: "en/company_main.sar", management: "management",
    managementRoot: "en/management_main.sar",
    handover: "en/handover.sar", managementHandover: "en/management_handover.sar",
    law: [
      ["en/constitution.sar", "law/constitution/constitution.sar"],
      ["en/regulations.sar", "law/regulations/regulations.sar"],
      ["en/decisions.sar", "law/decisions/decisions.sar"],
      ["en/interface.sar", "law/interface/interface.sar"],
    ],
    brandShelf: "core/brand", officeMark: "{{OFFICES}}", brandMark: "{{BRAND}}",
    office: (id, name, folder) => `  Library( id: LIB-OFFICE-${id}, name: "${quoted(name)}", path: "${folder}/", floor: 1,\n`
      + `    what: "Office ${quoted(name)}: its projects live inside it, each in its own folder and with its own root file" )`,
    brand: `    Shelf( id: SHF-BRAND, path: "brand/", what: "The company logo: the SVG file that the panel shows at the top of the building" )`,
    groundMark: "{{GROUND}}",
    groundHeading: "  // ── 🧱 GROUND · SHARED BACKBONE ────────────────────────────────────────────\n"
      + "  // What every office stands on lives here, with `floor: 0`; it is neither management nor an office.",
    ground: (id, name, folder) => `  Library( id: LIB-GROUND-${id}, name: "${quoted(name)}", path: "${folder}/", floor: 0,\n`
      + `    what: "Ground floor: ${quoted(name)}, a part of the backbone that every office stands on" )`,
    wrapper: (id, name, folder, inner) => `  Library( id: LIB-${id}, name: "${quoted(name)}", path: "${folder}/",\n`
      + `    what: "The folder that gathers the offices: it has no floor of its own, and every office inside it declares its floor" ) {\n${inner}\n  }`,
    audit: ["audit/security/.gitkeep", "audit/verdicts/.gitkeep"],
    hookSettings: "en/hook_settings_company.json", zoneGate: ["en/zone_gate.mjs", ".claude/hooks/zone-gate.mjs"],
  },
} : {
  project: [
    ["durum_devir.sar", "is/durum/durum_devir.sar"],
    ["dersler.sar", "ogreti/ogrenme/dersler.sar"],
    ["geribildirim.sar", "ogreti/ogrenme/geribildirim.sar"],
    ["1_dogus.sar", "is/plan/faz/1_dogus.sar"],   // MIM-1.2 Faz dosyası düzeni (KPS-SIR-A03)
  ],
  plan: "is/plan/faz/1_dogus.sar",
  rootTemplate: "anadizin.sar", workspaceTemplate: "calisma_alani_anadizin.sar", rootEnding: "_anadizin.sar",
  ignoreTemplate: "yoksayma.txt",
  gates: [
    ["yurutucu_ayari.json", ".mcp.json"],
    ["kanca_ayari.json", ".claude/settings.json"],
    ["dogus_kilidi.mjs", ".claude/kanca/dogus-kilidi.mjs"],
    ["denetim_kapisi.mjs", ".claude/kanca/denetim-kapisi.mjs"],
    ["kanon_isaretcisi.json", "oz/siniflama/isaretci.json"],
  ],
  auditHook: ".claude/kanca/denetim-kapisi.mjs", pointer: "oz/siniflama/isaretci.json",
  fallbackName: "proje", firstProject: VARSAYILAN_ILK_PROJE,
  traceHeading: IZ_KLASORU_BASLIGI, gateHeading: KAPI_KLASORU_BASLIGI, exceptionHeading: YOKSAYMA_ISTISNA_BASLIGI,
  company: {
    roofTemplate: "sirket_anadizin.sar", management: "kurum",
    managementRoot: "yonetim_anadizin.sar",
    handover: "durum_devir.sar", managementHandover: "yonetim_durum_devir.sar",
    law: [
      ["anayasa.sar", "yasa/anayasa/anayasa.sar"],
      ["yonetmelik.sar", "yasa/yonetmelik/yonetmelik.sar"],
      ["kararlar.sar", "yasa/kararlar/kararlar.sar"],
      ["arayuz.sar", "yasa/arayuz/arayuz.sar"],
    ],
    brandShelf: "oz/marka", officeMark: "{{OFISLER}}", brandMark: "{{MARKA}}",
    office: (id, name, folder) => `  Kitaplık( kod: KTP-OFIS-${id}, ad: "${quoted(name)}", yol: "${folder}/", kat: 1,\n`
      + `    ne: "Ofis: ${quoted(name)} — projeleri bu ofisin içinde, her biri kendi klasöründe ve kendi anadiziniyle yaşar" )`,
    brand: `    Raf( kod: RAF-MARKA, yol: "marka/", ne: "Şirket logosu — panelin binanın tepesinde gösterdiği SVG dosyası" )`,
    groundMark: "{{ZEMIN}}",
    groundHeading: "  // ── 🧱 ZEMİN · ORTAK OMURGA ─────────────────────────────────────────────────\n"
      + "  // Bütün ofislerin dayandığı şeyler burada, `kat: 0` ile yaşar; ne yönetimdir ne de bir ofis.",
    ground: (id, name, folder) => `  Kitaplık( kod: KTP-ZEMIN-${id}, ad: "${quoted(name)}", yol: "${folder}/", kat: 0,\n`
      + `    ne: "Zemin katı: ${quoted(name)} — bütün ofislerin dayandığı ortak omurganın bir parçası" )`,
    wrapper: (id, name, folder, inner) => `  Kitaplık( kod: KTP-${id}, ad: "${quoted(name)}", yol: "${folder}/",\n`
      + `    ne: "Ofisleri toplayan klasör — kendi katı yoktur; içindeki her ofis kendi katını ilan eder" ) {\n${inner}\n  }`,
    audit: ["denetim/guvenlik/.gitkeep", "denetim/hukumler/.gitkeep"],
    hookSettings: "kanca_ayari_sirket.json", zoneGate: ["bolge_kapisi.mjs", ".claude/kanca/bolge-kapisi.mjs"],
  },
});

/**
 * Hedefte zaten bir kök dosya varsa onun dili: `_main.sar` adı ile İngilizce sözcükler ya da İngilizce klasörler İngilizce
 * doğuş demektir (çalışma kopyası Türkçeye çevrilmiş olabilir). Dil tercihi değişen bir kullanıcı ikinci bir ağaç doğuramaz.
 * The language of a root file that is already in the target: the name `_main.sar` with English words or English folders
 * means an English birth (the working copy may have been converted). A changed language never creates a second tree.
 */
function existingLanguage(target: string): Lang | undefined {
  let names: string[];
  try { names = readdirSync(target); } catch { return undefined; }
  const roots = names.filter((n) => girisSinifi(n) !== undefined);
  if (roots.length === 0) return undefined;
  const english = roots.every((n) => girisSinifi(n) === "main"
    && (existsSync(join(target, dirname(birthLayout("en").pointer))) || findSourceLanguage(readFileSync(join(target, n), "utf8")) === "en"));
  return english ? "en" : "tr";
}

/**
 * Doğacak projenin dili: önce açık seçim, sonra okuyanın dili. Çevreleyen çalışma alanının dili en sonda sorulur.
 * The language of a new project: the explicit choice first, then the reader. A surrounding workspace is asked last.
 */
export function birthLanguage(target: string, argument?: string, environment?: Environment): Lang {
  return readerLanguage({ argument, project: () => findProjectLanguage(resolve(target)), ...(environment ? { environment } : {}) });
}

export interface DogusDosya {
  /** hedef köke göreli yol (POSIX). */
  yol: string;
  icerik: string;
  /**
   * VAR OLAN DOSYAYI GENİŞLETME KURALI (BKM-DNT-A15). Dolu-dizin sözleşmesinin
   * normu atlamaktır: mevcut kayıt sahibinindir ve ezilmez. Yok sayma dosyası bu
   * normun tek istisnasıdır ve istisnanın gerekçesi ölçülmüştür: kullanıcının
   * kendi `.gitignore` dosyası varken paketin sessizce atlaması, küresel kuralın
   * `*.sar` desenini yok saydığı bir makinede projenin bütün hafızasını depodan
   * uzak tutar. Bu yüzden o dosya için ATLAMAK yerine GENİŞLETMEK yazılmıştır:
   * işlev var olan metni alır, yalnız EKSİK satırları (istisnalar ve motorun iz
   * klasörü) sona ekler ve hiçbir mevcut satırı silmez; eklenecek bir şey yoksa
   * `undefined` döner ve dosyaya hiç dokunulmaz.
   */
  genislet?: (mevcut: string) => string | undefined;
}

export interface DogusSonuc {
  tur: DogusTuru;
  /** Yazılan dosyaların dili. / The language of the files. */
  language: Lang;
  /** Hedefte başka dilde bir proje vardı ve onun dili korundu. / The target held a project in the other language, and its language was kept. */
  languageKept?: boolean;
  ad: string;
  kod: string;
  /** çalışma alanı türünde altında doğan ilk projenin, şirket binasında yönetim katının adı; proje türünde tanımsız. */
  proje?: string;
  /** Şirket binasında ikinci katın ofisleri. / The offices of floor 2 in a company building. */
  ofisler?: string[];
  /** Zemin katının kitaplıkları, yazılamayanlar ve ofisleri toplayan klasör (IKD-BIN-A07). / The ground libraries, the ones that could not be written and the folder that gathers the offices. */
  zemin?: string[];
  atlananZemin?: string[];
  ofisKlasoru?: string;
  /** Verildiği hâlde yazılmayan ofis adları: yinelenen, klasör adına çevrilemeyen ya da çok uzun ad. / Office names that were given and not written. */
  atlananOfisler?: string[];
  /** Yazılan logonun köke göreli yolu. / The path of the written logo, from the root. */
  logo?: string;
  /** Logo verildi fakat yazılmadı: çekirdeğin süzgecinin nedeni. / A logo was given and not written: the reason of the filter. */
  logoReddi?: LogoKusuru;
  yazilan: string[];
  atlanan: string[];
  /** var olduğu hâlde eksiği tamamlanan dosyalar (bugün yalnız yok sayma dosyası). */
  genisletilen: string[];
}

/** Proje adından BÜYÜK kod kısaltması türetir: "bahçe projem" → "BAHCE-PROJEM". */
export function dogusKodu(ad: string, lang: Lang = "tr"): string {
  const ascii = ad
    .toLocaleLowerCase("tr")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i")
    .replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (lang === "en" ? dogusDosyaAdi(ad, "en").replace(/_/g, "-") : ascii || "proje").toUpperCase();
}

/** Addan dosya/klasör adı türetir: "Bahçe Projem" → "bahçe_projem" (DIL-1.2 alt çizgi ayracı). */
export function dogusDosyaAdi(ad: string, lang: Lang = "tr"): string {
  // İngilizce projede ad İngilizce kuralla küçülür ve ASCII kalır: "INVOICE App" → "invoice_app", "Café" → "cafe".
  // In an English project the name is lowered by the English rule and stays ASCII.
  if (lang === "en") {
    return toLower(ad.normalize("NFD").replace(/\p{M}+/gu, "").replace(/ı/g, "i"), "en")
      .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "project";
  }
  return ad
    .toLocaleLowerCase("tr")
    .replace(/[^a-zçğıöşü0-9]+/gu, "_")
    .replace(/^_+|_+$/g, "") || "proje";
}

/**
 * Serbest yazılmış tür cevabını çözer: "1", "proje", "tek" → proje; "2", "alan",
 * "çalışma alanı", "calisma-alani", "çatı" → calisma-alani; tanınmayan cevap tanımsız döner.
 */
export function dogusTuruCoz(ham: string | undefined): DogusTuru | undefined {
  if (ham === undefined) return undefined;
  const t = ham.trim().toLocaleLowerCase("tr").replace(/\s+/g, " ");
  // İngilizce cevap: "project", "workspace" ve "one project" gibi yakın yazımlar. / The English answers and close spellings.
  const english = toLower(ham.trim(), "en").replace(/[\s_-]+/g, " ");
  if (["single", "one", "single project", "one project"].includes(english)) return "proje";
  const kind = canonicalOf(english.replace("work space", "workspace"), "callWord");
  if (kind === "proje" || kind === "calisma-alani") return kind;
  if (kind === "sirket" || ["company building", "building"].includes(english)) return "sirket";
  if (["proje", "1", "tek", "tek proje", "tek-proje"].includes(t)) return "proje";
  if (["calisma-alani", "calisma alani", "çalışma alanı", "çalışma-alanı", "alan", "2", "çatı", "cati"].includes(t)) return "calisma-alani";
  if (["sirket", "şirket", "sirket binasi", "şirket binası", "şirket-binası", "sirket-binasi", "bina", "3"].includes(t)) return "sirket";
  return undefined;
}

/** Tür sorusunun metni — CLI ile MCP aynı sesi verir (YUZ-1.2 tek kaynak). */
export function dogusSorusu(dil: CiktiDili = "tr"): string {
  if (dil === "en") {
    return [
      "❓ What do you want to create?",
      "   ① one project  — the target folder becomes the root of the project: root file, handover, learning shelf and first plan.",
      "   ② workspace    — the target folder becomes a roof for several projects; the first project is created inside it with its",
      "                    own root file. A workspace needs at least one project and never merges their identities.",
      "   ③ company      — the target folder becomes a company building: the top floor is the management floor with its law",
      "                    shelves (constitution, regulations, decisions, interface language), the floor below it holds the offices you name.",
      "   On the command line choose with --kind project | --kind workspace | --kind company, in the MCP call with",
      "   tur: \"project\" | \"workspace\" | \"company\".",
      "   In a workspace, --project <name> (MCP: proje) names the first project; without it the name is " + birthLayout("en").firstProject + ".",
      "   In a company, --offices <a,b,c> (MCP: ofisler) names the offices and --logo <file.svg> (MCP: logo) gives the logo.",
    "   --ground <a,b> (MCP: zemin) names the libraries of the ground floor, --office-folder <name> (MCP: ofisKlasoru) gathers",
    "   the offices in one folder, and --numbered (MCP: numarali) puts the number of every office in front of its folder.",
    ].join("\n");
  }
  return [
    "❓ Ne doğsun? Doğuş komutu üç tür bilir:",
    "   ① tek proje      — hedef dizin doğrudan Proje kökü olur: anadizin, durum devri, öğrenme rafı ve ilk plan.",
    "   ② çalışma alanı  — hedef dizin ÇalışmaAlanı kökü olur; ilk proje onun altında kendi köküyle doğar",
    "                      (MIM-1.1: çalışma alanı en az bir bağımsız Proje kökünü sarar, kimlikleri birleştirmez).",
    "   ③ şirket binası  — hedef dizin bir şirket binası olur: en üst kat yasa raflarıyla (anayasa, yönetmelikler,",
    "                      kararlar, arayüz dili) yönetim katıdır, onun altındaki katta adını verdiğin ofisler durur.",
    "   Seçim komut satırında --tur proje | --tur calisma-alani | --tur sirket, MCP çağrısında tur alanıyla verilir;",
    "   çalışma alanında ilk projenin adı --proje <ad> (MCP: proje) ile seçilir, verilmezse " + VARSAYILAN_ILK_PROJE + " olur;",
    "   şirket binasında ofisler --ofisler <a,b,c> (MCP: ofisler), logo --logo <dosya.svg> (MCP: logo) ile verilir.",
    "   zemin katının kitaplıkları --zemin <a,b> (MCP: zemin), ofisleri toplayan klasör --ofis-klasoru <ad> (MCP: ofisKlasoru)",
    "   ile verilir; --numarali (MCP: numarali) her ofis klasörünün başına sıra numarasını koyar.",
  ].join("\n");
}

/** İngilizce şablonların yer tutucuları. / The placeholders of the English templates. */
function englishNames(name: string, date: string): Record<string, string> {
  return {
    NAME: name, ID: dogusKodu(name, "en"), FILE: dogusDosyaAdi(name, "en"), DATE: date,
    ENGINE: TASINABILIR_MOTOR_YOLU, SERVER: TASINABILIR_MCP_YOLU, CANON_ROOT: SARMAL_KOK_ONEKI, ROOT_VARIABLE: SARMAL_KOK_DEGISKENI,
  };
}

/** Tırnak ve ters bölü, .sar ile JSON metinlerinde aynı kaçışla yazılır. / Both .sar and JSON texts escape these two in the same way. */
const quoted = (value: string): string => value.replace(/[\\"]/gu, "\\$&");
/** Yer tutucu bir metnin içinde mi: aynı satırda önündeki tırnaklar tek sayıdadır. / Is the placeholder inside a text: an odd number of quotes stands before it on its line. */
const insideText = (template: string, at: number): boolean =>
  (template.slice(template.lastIndexOf("\n", at - 1) + 1, at).match(/"/gu)?.length ?? 0) % 2 === 1;

/** Şablon dosyasını okuyup yer-tutucuları doldurur. Dosya yoksa fırlatır (kurulum kusuru). */
function sablonDoldur(dosya: string, degerler: Readonly<Record<string, string>>): string {
  const template = readFileSync(join(DOGUS_SABLON_KOK, dosya), "utf8");
  // Değer kullanıcının yazdığı bir ad olabilir; tırnaklı bir metnin içine girerken kaçışla yazılır, yoksa doğan dosya ayrıştırılamaz.
  // The value may be a name typed by a person; inside a quoted text it is escaped, otherwise the new file does not parse.
  return template.replace(/\{\{([A-Z_]+)\}\}/gu, (mark: string, key: string, at: number) => {
    const value = degerler[key];
    return value === undefined ? mark : insideText(template, at) ? quoted(value) : value;
  });
}

/**
 * DOĞAN KÖKÜN KAPILARI (BKM-DNT-A15 · saf). Bir kök, tek başına açıldığında
 * ürünün kendi kapılarının orada çalışmasıyla yaşayabilir; kapısız doğan kök,
 * ürünün bütün vaadini ilk turda kaybeder. Beş kapı buradan doğar ve beşi de
 * DOĞAN KÖKÜN KENDİ dosyalarında yaşar — kullanıcının makinesindeki küresel
 * ayarlara dokunulmaz (Adım sınırı).
 *
 *   ① yok sayma dosyası — küresel kural `*.sar` desenini yok sayıyorsa projenin
 *      bütün hafızası depoya hiç girmez; istisna bu dosyada yaşar. Motorun iz
 *      klasörü de burada yok sayılır, çünkü döngünün izi ham istem taşır.
 *   ② yürütücü ayarı — doğan kök Sarmal sunucusunu SARMAL_KOK ortam değişkeninden
 *      çözer ve ajan ilk turdan itibaren ürünün araçlarını kullanır.
 *   ③ kapı kancaları — ön kapı yeni bir giriş ilanının elle yazılmasını
 *      reddeder, arka kapı her kaynak yazımından sonra denetimi koşturur.
 *   ④ kanon işaretçisi — tip sistemi kaydının ADRESİ; kopya değildir.
 *   ⑤ yönerge ikizi — `CLAUDE.md` ile `AGENTS.md` bayt özdeş doğar (aşağıda,
 *      dil bağlamının yanında; ikizlik iki kanadın birlikte doğmasıyla kurulur).
 */
/**
 * `bina` verilirse kök bir şirket binasının parçasıdır: kanca ayarı yazma bölgesi kapısını da çağırır ve kapının
 * kendisi doğar (IKD-BIN-A08). Proje ile çalışma alanı kökleri bu kapıyı almaz ve bir bayt değişmez.
 * With `bina` the root belongs to a company building: its hook settings also call the zone gate, and the gate is created.
 */
function kokKapilari(ad: string, tarih: string, lang: Lang, bina = false): DogusDosya[] {
  const layout = birthLayout(lang);
  const d = {
    ...englishNames(ad, tarih),
    AD: ad,
    KOD: dogusKodu(ad),
    TARIH: tarih,
    MOTOR: TASINABILIR_MOTOR_YOLU,
    MOTORMCP: TASINABILIR_MCP_YOLU,
    KANONKOK: SARMAL_KOK_ONEKI,
    KOKDEGISKENI: SARMAL_KOK_DEGISKENI,
  };
  const yoksayma = sablonDoldur(layout.ignoreTemplate, d);
  // KANCALAR NODE İLE YAZILIR (HTR-DOGUS-WINDOWS-KANCALARI · 2026-10-22). Kabuk
  // betikleri Windows'ta Git Bash kurulu değilse hiç koşmuyor ve kök sessizce
  // kapısız kalıyordu. Kanca ayarı betikleri artık kabuksuz biçimde (`command:
  // node`, `args: [yol]`) çağırır; yolu yürütücü kendisi yerine koyar, dolayısıyla
  // ayar macOS'ta, Linux'ta ve Windows'ta aynı metindir. Kabuk sürümleri doğan
  // köke yazılmaz, çünkü bağlanmamış ikinci bir uygulama ilk düzenlemede
  // ayrışır; onlar şablon rafında POSIX başvuru sürümü olarak yaşar.
  return [
    {
      yol: ".gitignore",
      icerik: yoksayma,
      genislet: (mevcut) => {
        // Eksikler iki blokta eklenir ve istisna bloğu en sonda kalır: şablonda
        // olduğu gibi küresel kuralın istisnası dosyanın son sözüdür.
        const izKlasoru = izKlasoruSatiriEksigi(mevcut);
        const kapiKlasoru = kapiKlasoruSatirlariEksigi(mevcut);
        const istisnalar = yokSaymaIstisnasiEksikleri(mevcut);
        if (izKlasoru.length === 0 && kapiKlasoru.length === 0 && istisnalar.length === 0) return undefined;
        const ayrac = mevcut.endsWith("\n") || mevcut.length === 0 ? "" : "\n";
        const blok = (baslik: string, satirlar: readonly string[]): string =>
          satirlar.length === 0 ? "" : `\n${baslik}\n${satirlar.join("\n")}\n`;
        return `${mevcut}${ayrac}${blok(layout.traceHeading, izKlasoru)}${blok(layout.gateHeading, kapiKlasoru)}${blok(layout.exceptionHeading, istisnalar)}`;
      },
    },
    ...layout.gates.map(([sablon, yol]) => ({ yol, icerik: sablonDoldur(bina && yol.endsWith("settings.json") ? layout.company.hookSettings : sablon, d) })),
    ...(bina ? [{ yol: layout.company.zoneGate[1], icerik: sablonDoldur(layout.company.zoneGate[0], d) }] : []),
  ];
}

/**
 * KANCALARIN KABUK SÜRÜMLERİ (saf · doğuş paketine girmez). Node kancalarının
 * POSIX başvuru karşılıklarıdır: daha önce doğmuş ve kanca ayarı hâlâ `sh`
 * çağıran köklerin elle tazelenmesine ve iki sürümün eşlik nöbetine hizmet eder.
 * Yer tutucular doğan kökün kancalarıyla aynı değerlerle doldurulur.
 */
export function kabukKancalari(ad: string, tarih: string): DogusDosya[] {
  const d = { AD: ad, TARIH: tarih, MOTOR: TASINABILIR_MOTOR_YOLU, KOKDEGISKENI: SARMAL_KOK_DEGISKENI };
  return [
    { yol: ".claude/kanca/dogus-kilidi.sh",   icerik: sablonDoldur("dogus_kilidi.sh", d) },
    { yol: ".claude/kanca/denetim-kapisi.sh", icerik: sablonDoldur("denetim_kapisi.sh", d) },
  ];
}

/**
 * Var olan bir yok sayma dosyasına eklenen istisnaların başlığı. Başlık şart
 * değildir fakat gereklidir: eklenen üç satırı gören kişi altı ay sonra onların
 * neden orada olduğunu okuyabilmelidir, yoksa ilk temizlikte silinirler.
 */
const YOKSAYMA_ISTISNA_BASLIGI =
  "# ── Sarmal doğuş paketi: küresel yok sayma kuralının istisnası (silme) ──";

/**
 * Var olan bir yok sayma dosyasına eklenen iz klasörü satırının başlığı. Satır
 * kullanıcının dosyasına sonradan girdiği için gerekçesini yanında taşır;
 * gerekçesiz bir satır ilk temizlikte silinir ve ham istem yeniden açığa çıkar.
 */
const IZ_KLASORU_BASLIGI =
  "# ── Sarmal doğuş paketi: motorun koşu izleri (ham istem taşır, depoya girmez) ──";

/**
 * Var olan bir yok sayma dosyasına eklenen kapı klasörü satırlarının başlığı (IKD-DIL-A10). İki satır birlikte anlam
 * taşır: biri kapıları depoya alır, öteki kişiye özel ayarı dışarıda tutar; başlık ikisinin de silinmemesini söyler.
 */
const KAPI_KLASORU_BASLIGI =
  "# ── Sarmal doğuş paketi: kökün kapıları depoyla gider, kişiye özel ayar dosyası gitmez (silme) ──";

/** Tek projenin paketi (saf). Manifest DPK-A01 Founder onaylıdır. */
function projePaketi(ad: string, tarih: string, lang: Lang): DogusDosya[] {
  const layout = birthLayout(lang);
  const d = { ...englishNames(ad, tarih), AD: ad, KOD: dogusKodu(ad), TARIH: tarih };
  // DPK-A03: ajan dil bağlamı — AGENTS.md çok-ajan konvansiyonudur (Codex/Cursor/Claude
  // ailesi okur); içerik kanondan DERLENİR, projeye giren ajan dili ilk turdan öğrenir.
  // BKM-DNT-A15: aynı metin `CLAUDE.md` adıyla da doğar. İki dosya BAYT ÖZDEŞTİR ve
  // özdeşliği doğuş anında kurmak zorunludur, çünkü yönerge ikizi nöbeti ancak iki
  // kanat da varken kendi konusunu bulur; tek kanatla doğan bir kökte nöbet ölçtüğü
  // şeyi hiç göremez ve sessizce yeşil kalır.
  const yonerge = dilBaglami(tarih, lang);
  return [
    { yol: `${dogusDosyaAdi(ad, lang)}${layout.rootEnding}`, icerik: sablonDoldur(layout.rootTemplate, d) },
    ...layout.project.map(([sablon, yol]) => ({ yol, icerik: sablonDoldur(sablon, d) })),
    { yol: "AGENTS.md", icerik: yonerge },
    { yol: "CLAUDE.md", icerik: yonerge },
    ...kokKapilari(ad, tarih, lang),
  ];
}

/** Ad şablonun yorum satırlarına da girer; satır sonu ve denetim işareti orada satırı böler. / The name also stands in comment lines of the templates, where a line break would split them. */
const oneLine = (name: string): string => name.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();

/** Çalışma alanının ilk projesinin adı; verilmezse dilin varsayılanı. / The name of the first project of a workspace, or the default of the language. */
const firstProjectName = (name: string | undefined, lang: Lang): string => oneLine(name ?? "") || birthLayout(lang).firstProject;

/**
 * Doğuş paketinin dosya manifesti (saf — diske dokunmaz).
 * `proje` türü tek projenin paketidir; `calisma-alani` türü çatı ilanı + dil bağlamı +
 * ilk projenin kendi klasöründe doğan tam paketidir (her proje bağımsız kök · MIM-3).
 * `lang` klasör ve dosya adlarının, şablonların ve yönergenin dilidir. / the language of names, templates and instructions.
 */
export function dogusManifesti(ad: string, tarih: string, tur: DogusTuru = "proje", projeAdi?: string, lang: Lang = "tr", sirket?: SirketParcalari): DogusDosya[] {
  if (tur === "proje") return projePaketi(ad, tarih, lang);
  if (tur === "sirket") return sirketPaketi(ad, tarih, lang, sirket);
  const layout = birthLayout(lang);
  const proje = firstProjectName(projeAdi, lang);
  const projeDosya = dogusDosyaAdi(proje, lang);
  const alan = {
    ...englishNames(ad, tarih), PROJECT: projeDosya, PROJECT_ID: dogusKodu(proje, "en"),
    AD: ad, KOD: dogusKodu(ad), TARIH: tarih, PROJE: projeDosya, PROJEKOD: dogusKodu(proje),
  };
  const yonerge = dilBaglami(tarih, lang);
  return [
    { yol: `${dogusDosyaAdi(ad, lang)}${layout.rootEnding}`, icerik: sablonDoldur(layout.workspaceTemplate, alan) },
    { yol: "AGENTS.md", icerik: yonerge },
    { yol: "CLAUDE.md", icerik: yonerge },
    // Çatı da tek başına açılabilen bir köktür ve kendi kapılarını taşır. Kapılar
    // ayrıca ilk projenin kökünde de doğar, çünkü MIM-3 gereği her proje kendi
    // deposunda yaşayabilir ve o depo tek başına klonlandığında kapısız kalmamalıdır.
    ...kokKapilari(ad, tarih, lang),
    ...projePaketi(proje, tarih, lang).map((d) => ({ ...d, yol: `${projeDosya}/${d.yol}` })),
  ];
}

// ── ŞİRKET BİNASI / THE COMPANY BUILDING (IKD-DIL-A09) ───────────────────────

/** Bir ofis klasörünün adı bundan uzun olamaz; dosya sistemi daha uzun adı yazımın ortasında reddeder. / An office folder cannot be longer than this; the file system would refuse it in the middle of the writing. */
const OFIS_KLASORU_SINIRI = 80;

/**
 * Ofislerin adı, kodu ve klasörü. Boş ad sessizce geçilir. Yazılamayan adlar `dropped` listesine girer ve raporda söylenir:
 * klasörü ya da kodu daha önce gelen bir ofisle aynı olan ad (Türkçede "Satış" ile "Satis" aynı koda iner), harf ve rakam
 * taşımadığı için klasör adına çevrilemeyen ad ve klasörü sınırı aşan ad.
 * Name, id and folder of every office. An empty name is passed over. A name that cannot be written goes into `dropped`
 * and the report names it: one whose folder or id equals that of an earlier office, one without a letter or digit that
 * a folder name could be made of, and one whose folder would be too long.
 */
function officeList(names: readonly string[] | undefined, lang: Lang): { list: Array<{ ad: string; kod: string; klasor: string }>; dropped: string[] } {
  const folders = new Set<string>(), ids = new Set<string>();
  const list: Array<{ ad: string; kod: string; klasor: string }> = [];
  const dropped: string[] = [];
  for (const raw of names ?? []) {
    const ad = oneLine(raw);
    if (!ad) continue;
    const harfli = lang === "en"
      ? /[a-z0-9]/u.test(toLower(ad.normalize("NFD").replace(/\p{M}+/gu, "").replace(/ı/g, "i"), "en"))
      : /[a-zçğıöşü0-9]/u.test(ad.toLocaleLowerCase("tr"));
    const klasor = dogusDosyaAdi(ad, lang), kod = dogusKodu(ad, lang);
    if (!harfli || klasor.length > OFIS_KLASORU_SINIRI || folders.has(klasor) || ids.has(kod)) { dropped.push(ad); continue; }
    folders.add(klasor);
    ids.add(kod);
    list.push({ ad, kod, klasor });
  }
  return { list, dropped };
}

/** Yer tutucu yorum satırını verilen satırlarla değiştirir; satır yoksa yorum satırı silinir. / Replaces the comment line of a placeholder with the given lines, or removes it. */
function replaceMarkLine(text: string, mark: string, lines: string): string {
  const at = text.indexOf(`// ${mark}`);
  if (at < 0) throw new Error(`doğuş şablonunda ${mark} satırı yok / the birth template has no ${mark} line`);
  const start = text.lastIndexOf("\n", at) + 1, end = text.indexOf("\n", at) + 1;
  return text.slice(0, start) + (lines ? `${lines}\n` : "") + text.slice(end);
}

/** Yönetim katının paketi: yasa kitaplığı ve rafları ile kendi kökü olan proje. / The management floor: a project with its own root, its law library and its shelves. */
function yonetimPaketi(tarih: string, lang: Lang): DogusDosya[] {
  const layout = birthLayout(lang), c = layout.company;
  const d = { ...englishNames(c.management, tarih), AD: c.management, KOD: dogusKodu(c.management), TARIH: tarih };
  const yonerge = dilBaglami(tarih, lang);
  return [
    { yol: `${dogusDosyaAdi(c.management, lang)}${layout.rootEnding}`, icerik: sablonDoldur(c.managementRoot, d) },
    // Yönetim katı plan taşımaz (Founder kuralı 2027-01-01 · IKD-BIN-A13): hiçbir Faz ve hiçbir Blok burada doğmaz; plan
    // kendi projesinin klasöründe yaşar. Durum kaydının yönetim katına özgü şablonu vardır ve yasanın yazımını anlatır.
    // The management floor carries no plan: no phase and no block is born here. The handover has a template of its own.
    ...layout.project.filter(([, yol]) => yol !== layout.plan)
      .map(([sablon, yol]) => ({ yol, icerik: sablonDoldur(sablon === c.handover ? c.managementHandover : sablon, d) })),
    // Her yasa rafı bir dosyayla doğar: boş klasör depoya girmez ve depoyu indiren kişide kaybolur.
    // Every law shelf is born with a file: an empty folder does not enter a repository and is lost for whoever downloads it.
    ...c.law.map(([sablon, yol]) => ({ yol, icerik: sablonDoldur(sablon, d) })),
    // Denetim kitaplığının rafları boş doğar: hükmü ve bulguyu yalnız denetçi yazar. Yer tutucu klasörü depoda tutar.
    // The shelves of the audit library are born empty: only the auditor writes there. A placeholder keeps the folder.
    ...c.audit.map((yol) => ({ yol, icerik: "" })),
    { yol: "AGENTS.md", icerik: yonerge },
    { yol: "CLAUDE.md", icerik: yonerge },
    ...kokKapilari(c.management, tarih, lang, true),
  ];
}

/** Şirket binasının paketi (saf): bina planı, kökün kapıları, yönetim katı, ofislerin klasörleri ve verilmişse logo. / The package of a company building. */
function sirketPaketi(ad: string, tarih: string, lang: Lang, parcalar?: SirketParcalari): DogusDosya[] {
  const layout = birthLayout(lang), c = layout.company;
  const yonetim = dogusDosyaAdi(c.management, lang);
  const alan = {
    ...englishNames(ad, tarih), PROJECT: yonetim, PROJECT_ID: dogusKodu(c.management, "en"),
    AD: ad, KOD: dogusKodu(ad), TARIH: tarih, PROJE: yonetim, PROJEKOD: dogusKodu(c.management),
  };
  // Ofis klasörü sıra numarası taşıyabilir; numara ofisin çağrıdaki sırasıdır ve birden başlar (IKD-BIN-A07 · IKD-BIN-A09:
  // sıfır numarası çatının kendisine ayrılabilsin diye). / An office folder may carry its number: the place of the office in the
  // call, counted from one, so that number zero stays free for the roof itself.
  const ofisler = officeList(parcalar?.ofisler, lang).list
    .map((o, i) => (parcalar?.numarali ? { ...o, klasor: `${String(i + 1).padStart(2, "0")}_${o.klasor}` } : o));
  const saran = parcalar?.ofisKlasoru !== undefined ? officeList([parcalar.ofisKlasoru], lang).list[0] : undefined;
  if (parcalar?.ofisKlasoru !== undefined && !saran) {
    throw new Error(lang === "en"
      ? `the folder for the offices "${parcalar.ofisKlasoru}" has no letter or digit that a folder name could be made of`
      : `ofisleri toplayan klasörün adı "${parcalar.ofisKlasoru}" klasör adına çevrilemiyor`);
  }
  const zemin = officeList(parcalar?.zemin, lang).list;
  // Kökün klasörleri birbirine düşemez: yönetim katı, öz kitaplığı, zemin kitaplıkları, ofisleri toplayan klasör ve
  // (toplayan klasör yoksa) ofislerin kendisi. / The folders of the root cannot collide with each other.
  const kokKlasorleri: Array<{ ad: string; klasor: string }> = [
    ...zemin, ...(saran ? [saran] : ofisler),
  ];
  const ayrilmis = new Set([yonetim, layout.pointer.split("/")[0]!]);
  const gorulen = new Set<string>();
  for (const k of kokKlasorleri) {
    if (ayrilmis.has(k.klasor)) {
      throw new Error(lang === "en"
        ? `"${k.ad}" would use the folder ${k.klasor}/, which belongs to the building itself; choose another name`
        : `"${k.ad}" binanın kendi klasörü olan ${k.klasor}/ klasörüne düşer; başka bir ad seç`);
    }
    if (gorulen.has(k.klasor)) {
      throw new Error(lang === "en"
        ? `"${k.ad}" would use the folder ${k.klasor}/, which another library of the root already uses; choose another name`
        : `"${k.ad}" kökte başka bir kitaplığın kullandığı ${k.klasor}/ klasörüne düşer; başka bir ad seç`);
    }
    gorulen.add(k.klasor);
  }
  const logo = parcalar?.logo;
  let plan = sablonDoldur(c.roofTemplate, alan);
  const ofisIlanlari = ofisler.map((o) => c.office(o.kod, o.ad, o.klasor)).join("\n\n");
  plan = replaceMarkLine(plan, c.officeMark, saran
    ? c.wrapper(saran.kod, saran.ad, saran.klasor, ofisIlanlari.replace(/^(?=.)/gmu, "  "))
    : ofisIlanlari);
  plan = replaceMarkLine(plan, c.groundMark, zemin.length
    ? `${c.groundHeading}\n${zemin.map((z) => c.ground(z.kod, z.ad, z.klasor)).join("\n\n")}\n`
    : "");
  plan = replaceMarkLine(plan, c.brandMark, logo ? c.brand : "");
  // Logo alanı çalışma alanının ilk satırına, addan sonra yazılır. / The logo field goes on the first line of the workspace, after the name.
  if (logo) plan = plan.replace(/^((?:Workspace|ÇalışmaAlanı)\(.*,)$/mu, (line: string) => `${line} logo: "${c.brandShelf}/${logo.dosya}",`);
  const yonerge = dilBaglami(tarih, lang);
  return [
    { yol: `${dogusDosyaAdi(ad, lang)}${layout.rootEnding}`, icerik: plan },
    { yol: "AGENTS.md", icerik: yonerge },
    { yol: "CLAUDE.md", icerik: yonerge },
    ...kokKapilari(ad, tarih, lang, true),
    ...yonetimPaketi(tarih, lang).map((d) => ({ ...d, yol: `${yonetim}/${d.yol}` })),
    // Ofis boş doğar; klasörü depoda kalsın diye içinde tek bir boş dosya durur. / An office is born empty; one empty file keeps its folder in the repository.
    ...ofisler.map((o) => ({ yol: `${saran ? `${saran.klasor}/` : ""}${o.klasor}/.gitkeep`, icerik: "" })),
    // Ofissiz doğan toplayıcı klasör ve zemin kitaplıkları da birer yer tutucuyla depoda kalır.
    // A gathering folder without offices and the ground libraries also keep their folders with a placeholder.
    ...(saran && !ofisler.length ? [{ yol: `${saran.klasor}/.gitkeep`, icerik: "" }] : []),
    ...zemin.map((z) => ({ yol: `${z.klasor}/.gitkeep`, icerik: "" })),
    ...(logo ? [{ yol: `${c.brandShelf}/${logo.dosya}`, icerik: logo.svg }] : []),
  ];
}

/** Logonun yazılmama nedeninin okuyanın dilindeki cümlesi. / Why a logo was not written, in the language of the reader. */
export function logoRedMetni(neden: LogoKusuru, dil: CiktiDili = "tr"): string {
  const metin: Readonly<Record<LogoKusuru, { tr: string; en: string }>> = {
    "boş": { tr: "logo yolu boş", en: "the path of the logo is empty" },
    "kök-dışı": { tr: "logo kökün dışına çıkıyor", en: "the logo leaves the root" },
    "svg-değil": { tr: "dosya bir SVG değil", en: "the file is not an SVG" },
    "yok": { tr: "dosya bulunamadı ya da okunamadı", en: "the file was not found or could not be read" },
    "büyük": { tr: "dosya izin verilen boydan büyük", en: "the file is larger than allowed" },
    "betik": { tr: "dosya betik taşıyor", en: "the file carries a script" },
    "dış-kaynak": { tr: "dosya dış kaynak yüklüyor", en: "the file loads an outside resource" },
  };
  return dilHanesi(metin[neden], dil);
}

/** Verilen logoyu okur ve çekirdeğin süzgecinden geçirir; geçmeyen logo yazılmaz. / Reads the given logo and passes it through the filter of the engine. */
function logoCozumu(yol: string): { logo?: { dosya: string; svg: string }; red?: LogoKusuru } {
  if (!yol.trim()) return { red: "boş" };
  if (!/\.svg$/iu.test(yol)) return { red: "svg-değil" };
  let svg: string;
  try { svg = readFileSync(resolve(yol), "utf8"); } catch { return { red: "yok" }; }
  if (Buffer.byteLength(svg, "utf8") > LOGO_EN_BUYUK) return { red: "büyük" };
  const kusur = svgSuzgeci(svg);
  if (kusur) return { red: kusur };
  const ad = toLower(basename(yol).replace(/\.svg$/iu, "").normalize("NFD").replace(/\p{M}+/gu, "").replace(/ı/g, "i"), "en")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "logo";
  return { logo: { dosya: `${ad}.svg`, svg } };
}

/**
 * Paketi hedef dizine yazar. Var olan dosyayı EZMEZ — atlar ve raporlar
 * (dolu-dizin sözleşmesi: mevcut kayıt sahibinindir, komut ne yapmadığını söyler).
 *
 * `lang` doğacak dosyaların dilidir ve onu `birthLanguage` seçer; hedefte zaten bir proje varsa onun dili korunur.
 * `lang` is the language of the new files, chosen by `birthLanguage`; a project that is already in the target keeps its own.
 */
export function dogusYaz(hedefKok: string, ad?: string, tarih?: string, tur: DogusTuru = "proje", projeAdi?: string, lang: Lang = "tr",
  sirket?: SirketSecenekleri): DogusSonuc {
  const kok = resolve(hedefKok);
  const language = existingLanguage(kok) ?? lang;
  const isim = oneLine(ad ?? basename(kok)) || birthLayout(language).fallbackName;
  const gun = tarih ?? new Date().toISOString().slice(0, 10);
  const proje = tur === "calisma-alani" ? firstProjectName(projeAdi, language) : tur === "sirket" ? birthLayout(language).company.management : undefined;
  // Şirket binası yalnız kök dosyası olmayan bir klasörde doğar: var olan bir çalışma alanı, proje ya da bina dönüştürülmez
  // ve ikinci çağrı yazılmamış bir ofisi ya da logoyu yazılmış gibi bildiremez (IKD-DIL-A09 sınırı).
  // A company building is only created in a folder without a root file: an existing workspace, project or building is not
  // converted, and a second call can never report an office or a logo that it did not write.
  if (tur === "sirket") {
    let adlar: string[] = [];
    try { adlar = readdirSync(kok); } catch { /* klasör yok: doğuş açar / no folder yet: the birth creates it */ }
    const kokDosya = adlar.find((n) => girisSinifi(n) !== undefined);
    if (kokDosya) {
      throw new Error(language === "en"
        ? `this folder already has a root file (${kokDosya}). A company building is only created in a folder without one; an existing workspace, project or building is not turned into a new building`
        : `bu klasörde zaten bir kök dosya var (${kokDosya}). Şirket binası yalnız kök dosyası olmayan bir klasörde doğar; var olan bir çalışma alanı, proje ya da bina yeni bir binaya dönüştürülmez`);
    }
  }
  const liste = tur === "sirket" ? officeList(sirket?.ofisler, language) : undefined;
  // Logo yazılmadan önce çözülür: süzgeçten geçmeyen logo ne kopyalanır ne de bina planına yazılır (IKD-DIL-A09).
  // The logo is resolved before anything is written: one that does not pass the filter is neither copied nor declared.
  const cozum = tur === "sirket" && sirket?.logo !== undefined ? logoCozumu(sirket.logo) : {};
  const zeminListesi = tur === "sirket" ? officeList(sirket?.zemin, language) : undefined;
  const parcalar: SirketParcalari = {
    ...(sirket?.ofisler ? { ofisler: sirket.ofisler } : {}), ...(cozum.logo ? { logo: cozum.logo } : {}),
    ...(tur === "sirket" && sirket?.ofisKlasoru !== undefined ? { ofisKlasoru: sirket.ofisKlasoru } : {}),
    ...(tur === "sirket" && sirket?.numarali ? { numarali: true } : {}),
    ...(zeminListesi?.list.length ? { zemin: zeminListesi.list.map((z) => z.ad) } : {}),
  };
  const sonuc: DogusSonuc = {
    tur, language, ...(language === lang ? {} : { languageKept: true }), ad: isim, kod: dogusKodu(isim, language), ...(proje ? { proje } : {}),
    ...(liste ? { ofisler: liste.list.map((o) => o.ad) } : {}),
    ...(liste?.dropped.length ? { atlananOfisler: liste.dropped } : {}),
    ...(zeminListesi?.list.length ? { zemin: zeminListesi.list.map((z) => z.ad) } : {}),
    ...(zeminListesi?.dropped.length ? { atlananZemin: zeminListesi.dropped } : {}),
    ...(tur === "sirket" && sirket?.ofisKlasoru !== undefined ? { ofisKlasoru: oneLine(sirket.ofisKlasoru) } : {}),
    ...(cozum.logo ? { logo: `${birthLayout(language).company.brandShelf}/${cozum.logo.dosya}` } : {}),
    ...(cozum.red ? { logoReddi: cozum.red } : {}),
    yazilan: [], atlanan: [], genisletilen: [],
  };
  const files = dogusManifesti(isim, gun, tur, proje, language, parcalar);
  // Tek bir dosya yazılmadan önce hepsi okunur: ayrıştırılamayan bir kök dosyasıyla başlayan proje ilk dakikasında bozuktur.
  // Every file is read once before the first one is written: a root file that does not parse would break the project at once.
  for (const { yol, icerik } of files) {
    if (yol.endsWith(".sar")) ayristir(belirtecle(icerik));
    else if (yol.endsWith(".json")) JSON.parse(icerik);
  }
  for (const d of files) {
    const tam = join(kok, d.yol);
    if (existsSync(tam)) {
      // Var olan dosya kullanıcınındır. Tek istisna, kendi genişletme kuralını
      // taşıyan dosyadır: orada da hiçbir satır SİLİNMEZ, yalnız eksik olan eklenir.
      const genisletilmis = d.genislet?.(readFileSync(tam, "utf8"));
      if (genisletilmis === undefined) {
        sonuc.atlanan.push(d.yol);   // kullanıcının emeğini ezme (iskeletci ile aynı söz)
        continue;
      }
      writeFileSync(tam, genisletilmis, "utf8");
      sonuc.genisletilen.push(d.yol);
      continue;
    }
    mkdirSync(dirname(tam), { recursive: true });
    writeFileSync(tam, d.icerik, "utf8");
    sonuc.yazilan.push(d.yol);
  }
  return sonuc;
}

/** İnsan/ajan-yüzlü doğuş raporu — CLI ve MCP aynı sesi verir (YUZ-1.2 tek kaynak). */
export function dogusRaporu(s: DogusSonuc, hedef: string, dil: CiktiDili = "tr"): string {
  // Cümle okuyanın dilindedir (`dil`), adlar doğan dosyaların dilinde (`s.language`); yollar ve kodlar dosyadaki gibidir.
  // The sentence is in the reader's language (`dil`), the names are in the language of the new files (`s.language`).
  const layout = birthLayout(s.language);
  const type = (name: string): string => wordFor(name, "type", s.language);
  const field = (name: string): string => wordFor(name, "field", s.language);
  const t = (tr: string, en: string): string => dilHanesi({ tr, en }, dil);
  const satirlar: string[] = [];
  // Seçilen dil ilk satırda söylenir; yanlışsa hemen görülür. / The chosen language stands in the first line, so a wrong one is seen at once.
  const files = t(`dosyaların dili: ${s.language === "en" ? "İngilizce" : "Türkçe"}`, `language of the files: ${s.language === "en" ? "English" : "Turkish"}`);
  if (s.tur === "sirket") {
    const offices = s.ofisler?.length ? s.ofisler.join(", ") : t("yok", "none");
    satirlar.push(t(`🎁 DOĞUŞ PAKETİ — şirket binası "${s.ad}" (${field("kod")} kısaltması: ${s.language === "en" ? "WSP" : "CAL"}-${s.kod}) · ikinci kat: yönetim katı "${s.proje}" · birinci kat ofisleri: ${offices} → ${hedef} · ${files}`,
      `🎁 NEW COMPANY BUILDING — "${s.ad}" (${field("kod")}: ${s.language === "en" ? "WSP" : "CAL"}-${s.kod}) · floor 2: the management floor "${s.proje}" · offices on floor 1: ${offices} → ${hedef} · ${files}`));
    if (s.atlananOfisler?.length) {
      const names = s.atlananOfisler.map((n) => `"${n}"`).join(", ");
      satirlar.push(t(`⚠️ Şu ofis adları yazılmadı: ${names}. Ad daha önce gelen bir ofisle aynı klasöre ya da koda iniyor, harf ve rakam taşımıyor ya da çok uzun.`,
        `⚠️ These office names were not written: ${names}. The name gives the same folder or id as an earlier office, has no letter or digit, or is too long.`));
    }
    if (s.zemin?.length) {
      satirlar.push(t(`🧱 Zemin katı (kat 0): ${s.zemin.join(", ")}. Bütün ofislerin dayandığı ortak omurga burada yaşar.`,
        `🧱 Ground floor (floor 0): ${s.zemin.join(", ")}. The backbone that every office stands on lives here.`));
    }
    if (s.atlananZemin?.length) {
      const names = s.atlananZemin.map((n) => `"${n}"`).join(", ");
      satirlar.push(t(`⚠️ Şu zemin kitaplıkları yazılmadı: ${names}. Ad daha önce gelen bir adla aynı klasöre ya da koda iniyor, harf ve rakam taşımıyor ya da çok uzun.`,
        `⚠️ These ground libraries were not written: ${names}. The name gives the same folder or id as an earlier one, has no letter or digit, or is too long.`));
    }
    if (s.ofisKlasoru) {
      satirlar.push(t(`📁 Ofisler "${s.ofisKlasoru}" klasöründe toplandı: klasörün kendi katı yoktur, içindeki her ofis kendi katını ilan eder.`,
        `📁 The offices are gathered in the folder "${s.ofisKlasoru}": the folder has no floor of its own, and every office inside it declares its floor.`));
    }
    satirlar.push(t(`🚧 Yazma bölgesi kapısı kuruldu (${layout.company.zoneGate[1]}): bölge tablosu yasada yazıldığında bir ajan yalnız kendi bölgesine yazar. Tablo bir Mekanizmanın içindeki kurallardır: kural kapsamıyla bir kitaplığı gösterir, kart uyguladığı kuralı sayar. Tablo yazılana kadar kapı hiçbir yazımı tutmaz.`,
      `🚧 The zone gate is in place (${layout.company.zoneGate[1]}): once the zone table is written in the law, an agent writes only inside its own zone. The table is the rules inside a mechanism: a rule names a library with its scope, and a card lists the rule it applies. Until the table is written the gate holds no write.`));
    if (s.logo) satirlar.push(t(`🖼️ Logo ${s.logo} dosyasına kopyalandı ve bina planına yazıldı.`, `🖼️ The logo was copied to ${s.logo} and written into the building plan.`));
    if (s.logoReddi) {
      satirlar.push(t(`⚠️ Logo yazılmadı: ${logoRedMetni(s.logoReddi, "tr")}. Bina logosuz doğdu; panelde yalnız adı görünür.`,
        `⚠️ The logo was not written: ${logoRedMetni(s.logoReddi, "en")}. The building was created without a logo; the panel shows only its name.`));
    }
  } else if (s.tur === "calisma-alani") {
    satirlar.push(t(`🎁 DOĞUŞ PAKETİ — çalışma alanı "${s.ad}" (${field("kod")} kısaltması: ${s.language === "en" ? "WSP" : "CAL"}-${s.kod}) ve altında ilk proje "${s.proje}" → ${hedef} · ${files}`,
      `🎁 NEW WORKSPACE — "${s.ad}" (${field("kod")}: ${s.language === "en" ? "WSP" : "CAL"}-${s.kod}) with the first project "${s.proje}" → ${hedef} · ${files}`));
  } else {
    satirlar.push(t(`🎁 DOĞUŞ PAKETİ — "${s.ad}" (${field("kod")} kısaltması: ${s.kod}) → ${hedef} · ${files}`, `🎁 NEW PROJECT — "${s.ad}" (${field("kod")}: PRJ-${s.kod}) → ${hedef} · ${files}`));
  }
  if (s.languageKept) {
    satirlar.push(t(`🌐 Bu klasörde zaten ${s.language === "en" ? "İngilizce" : "Türkçe"} bir proje var; onun dili ve klasör düzeni korundu.`,
      `🌐 This folder already holds a project in ${s.language === "en" ? "English" : "Turkish"}; its language and its folders were kept.`));
  }
  if (s.yazilan.length) {
    satirlar.push("", t("🌱 Doğan dosyalar:", "🌱 New files:"));
    for (const y of s.yazilan) satirlar.push(`   + ${y}`);
  }
  if (s.genisletilen.length) {
    satirlar.push("", t("🛡️ Genişletilenler (vardı — hiçbir satır silinmedi, yalnız eksik satır eklendi):",
      "🛡️ Extended (these files were already here; nothing was deleted, only missing lines were added):"));
    for (const y of s.genisletilen) satirlar.push(`   ~ ${y}`);
  }
  if (s.atlanan.length) {
    satirlar.push("", t("🛡️ Dokunulmayanlar (zaten vardı — mevcut kayıt sahibinindir, ezilmez):",
      "🛡️ Left as they are (these files were already here and belong to you):"));
    for (const y of s.atlanan) satirlar.push(`   = ${y}`);
  }
  const planYolu = s.tur === "calisma-alani" || s.tur === "sirket"
    ? `${dogusDosyaAdi(s.proje ?? layout.firstProject, s.language)}/${layout.plan}` : layout.plan;
  satirlar.push(
    "",
    s.yazilan.length || s.genisletilen.length
      ? s.tur === "sirket"
        ? t(`🧭 Sıradaki iş: ${planYolu} içindeki kuruluş Adımı (şirketin yasasının yazımı). Doğrulama: sarmal denetle <dizin> — sıfır hata beklenir.`,
          `🧭 Next: the foundation ${type("Adım")} in ${planYolu} (writing the law of the company). To check the result run \`sarmal check <folder>\`; it should report zero errors.`)
        : t(`🧭 Sıradaki iş: ${planYolu} içindeki kuruluş Adımı (mimari diyalog). Doğrulama: sarmal denetle <dizin> — sıfır hata beklenir.`,
        `🧭 Next: the foundation ${type("Adım")} in ${planYolu} (the architecture dialogue). To check the result run \`sarmal check <folder>\`; it should report zero errors.`)
      : t("📪 Yazılacak yeni dosya yoktu — paket daha önce kurulmuş görünüyor.", "📪 There was nothing new to write; everything is already here."));
  // BKM-OLG-A11 (MIM-1.4): Kuruluş Katmanının teknoloji kaçışı yalnız doğuş anı içindir;
  // rapor bunu açıkça söyler ki ajan kaçışı kalıcı bir üçüncü yol gibi kopyalamasın.
  // Şirket binasında yönetim katının yığını ilanlıdır ve kuruluş Katmanı kaçış taşımaz. / In a company building the stack of the management floor is declared, so there is no escape to explain.
  if (s.tur !== "sirket" && s.yazilan.some((y) => y.endsWith(layout.plan))) {
    satirlar.push(
      t(`⏳ Kuruluş Katmanındaki ${field("teknolojiBağımsız")} satırı GEÇİCİDİR: yalnız projede henüz hiçbir Teknoloji ve Takım yokken meşrudur.`,
        `⏳ The \`${field("teknolojiBağımsız")}\` line in the foundation ${type("Katman")} is TEMPORARY: it is only for the start, while the project has no ${type("Teknoloji")} and no ${type("Takım")} yet.`),
      t(`   İlk Teknoloji ya da Takım ilan edilince motor onu yersiz-teknoloji-kaçışı uyarısıyla bildirir; kuruluş Adımı kapanmadan satır silinir ve Katman ${field("takım")}: kenarıyla bağlanır. Yeni Katmanlara kaçış kopyalanmaz; işin türü AltKatmanın ${field("departman")}: alanında yazılır.`,
        `   As soon as the first ${type("Teknoloji")} or ${type("Takım")} is declared, the check reports it (\`${wordFor("yersiz-teknoloji-kaçışı", "diagnostic", "en")}\`). Delete the line before the foundation ${type("Adım")} is finished and tie the ${type("Katman")} to its ${type("Takım")} with \`${field("takım")}\`. Do not copy it into new layers; the kind of work belongs in the \`${field("departman")}\` field of the ${type("AltKatman")}.`));
  }
  if (s.yazilan.length) {
    const exceptions = [...yokSaymaIstisnaSatirlari(), KAPI_KLASORU_ISTISNASI].join(" · ");
    satirlar.push(
      t(`🚪 Kökün kapıları kuruldu: yok sayma istisnası (${exceptions}), yürütücü ayarı, yönerge ikizi, doğuş kilidi ile denetim kancası ve kanon işaretçisi.`,
        `🚪 The gates of the root are in place: the exceptions in .gitignore (${exceptions}), the MCP settings, two identical instruction files, the birth lock, the audit gate and the pointer to the types.`),
      t(`   Kapıların adresi TAŞINABİLİR yazıldı: .mcp.json, ${layout.auditHook} ve ${layout.pointer} motorun yolunu ${SARMAL_KOK_ONEKI} ortam değişkeninden okur ve varsayılan taşımaz.`,
        `   Their addresses are PORTABLE: .mcp.json, ${layout.auditHook} and ${layout.pointer} read the path of the engine from the environment variable \`${SARMAL_KOK_ONEKI}\` and have no default.`),
      t(`   Bu yüzden ağaç başka bir makineye taşındığında hiçbir yol elle güncellenmez; yapılacak tek şey o makinede değişkeni tanımlamaktır: export ${SARMAL_KOK_DEGISKENI}=${SARMAL_KURULUM_KOKU}`,
        `   On another machine no path has to be changed; only define the variable there: \`export ${SARMAL_KOK_DEGISKENI}=${SARMAL_KURULUM_KOKU}\``),
      t(`   Değişken tanımsızken istemci kaydı yine yükler ve eksik değişkeni adıyla bildirir; denetim kancası da sessizce çekilmez, motoru bulamadığını ve onarımı söyler.`,
        `   While the variable is not set, the client names it as missing, and the audit gate says that it cannot find the engine and how to repair this.`));
  }
  return satirlar.join("\n");
}
