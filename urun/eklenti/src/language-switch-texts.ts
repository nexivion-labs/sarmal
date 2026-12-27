// ═══════════════════════════════════════════════════════════════════════════
// language-switch-texts.ts — dil değişiminin cümleleri / the sentences of the language switch
//
//   Her cümle DEĞİŞİMİN GİTTİĞİ dilde yazılır ve o yönü anlatır: İngilizce sütun
//   Türkçeden İngilizceye, Türkçe sütun İngilizceden Türkçeye geçişi söyler.
//   Every sentence is written in the language the switch goes TO and tells that
//   direction: the two columns are not translations of each other.
//
//   Bir aksaklık ne olduğunu ve ne yapılabileceğini düz sözle söyler. Ham hata, neden
//   kodu ve yol cümleye girmez; onlar çıktı kanalındadır.
//   A trouble says in plain words what happened and what can be done. Raw errors, reason
//   codes and paths stay out of the sentence; they are in the output channel.
// ═══════════════════════════════════════════════════════════════════════════

import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import type { LeftReason, Trouble } from "./project-translation.ts";

export interface SwitchTexts {
  question(project: string): string;
  detail(files: number): string;
  detailGit: string;
  detailNoGit: string;
  /** Depo var ama dosyaları saklamıyor. / There is a repository, but it does not store the files. */
  detailNotStored: string;
  /** Üç düğme birlikte 450 noktalık bildirime sığar; uzayan düğmeyi VS Code keser. / The three buttons fit together into a notification of 450 pixels; VS Code cuts a longer one. */
  translate: string;
  translateAll(projects: number): string;
  keep: string;
  progress(done: number, total: number): string;
  result(files: number): string;
  /** `stays`: dosyaların kaldığı dil. / The language the files stay in. */
  leftOut(files: number, stays: Lang, reasons: readonly LeftReason[]): string;
  unsaved(files: number): string;
  /** Git'in sahnesi meşgul olduğu için ölçüm bekliyor. / The measuring waits because the index of git is busy. */
  indexBusy: string;
  /** İş yarıda kaldı ve kaydı açık. / The work broke off and its record is open. */
  unfinished(trouble: Trouble): string;
  undo: string;
  undone(files: number): string;
  showFiles: string;
  filesTitle: string;
  leftReason(reason: LeftReason, stays: Lang): string;
  unsavedFile: string;
  gitBusy: string;
  /** Kendiliğinden başlayan iş kendiliğinden sürer. / Work that started by itself goes on by itself. */
  gitBusyLater: string;
  gitBusyStop: string;
  gitBusyUndo: string;
  locked: string;
  /** Git ayarı eksik: git süzgeci tanımıyor ve dosyaları `shown` dilinde saklar. / The git setting is missing: git does not know the filter and stores the files in `shown`. */
  filterBroken(shown: Lang): string;
  /** Program çalışmıyor: git durur. / The program does not run: git stops. */
  filterStopped: string;
  otherTool(tool: string): string;
  /** Bilinmeyen nedende genel cümle geçerlidir. / The general sentence counts for an unknown reason. */
  filterRefused(reason: string, detail?: string): string;
  /** İlk dosyadan önce düştü. / It broke off before the first file. */
  failed(trouble: Trouble): string;
  /** Depodaki kök dosya artık `now` dilinde. / The stored root file is in `now` by now. */
  repositoryChanged(project: string, now: Lang): string;
  storeAs(now: Lang): string;
  repair: string;
  tryAgain: string;
  showDetails: string;
  stopTranslating: string;
  statusBar: string;
  statusBarTip(project: string): string;
  already(project: string): string;
  /** Çevrilecek dosya yok, fakat git bazılarını öteki dilde saklıyor. / Nothing to translate, but git stores some files in the other language. */
  asStored(project: string, others: number): string;
  /** Geri alınacak dosya yok. / There was nothing to take back. */
  stopped(project: string): string;
  notFollowing(project: string): string;
  noProject: string;
  chooseProject: string;
}

const ENGLISH: Record<Lang, string> = { tr: "Turkish", en: "English" };
const TURKISH: Record<Lang, string> = { tr: "Türkçe", en: "İngilizce" };

const EN_AGAIN = "then click “Try again”.";
const EN_WHY: Record<LeftReason, (one: boolean) => string> = {
  syntax: (one) => (one ? "it has a syntax error" : "they have syntax errors"),
  lossy: (one) => `${one ? "it" : "they"} could not be translated without loss`,
  encoding: (one) => `${one ? "it is" : "they are"} not saved as UTF-8`,
  "read-only": (one) => `${one ? "it is" : "they are"} read-only`,
  linked: (one) => `${one ? "it has" : "they have"} a second name on this disk (a hard link)`,
  changed: (one) => `${one ? "it was" : "they were"} being changed at the same time`,
  "no-space": () => "the disk is full",
  "no-permission": (one) => `${one ? "its" : "their"} folder cannot be written`,
  failed: (one) => `${one ? "it" : "they"} could not be written`,
};
const EN_NEXT: Partial<Record<LeftReason, (one: boolean) => string>> = {
  syntax: (one) => (one ? "Sarmal translates it when you correct and save it." : "Sarmal translates them when you correct and save them."),
  "read-only": (one) => `Allow changes to ${one ? "it" : "them"}, ${EN_AGAIN}`,
  linked: (one) => (one ? "To translate it, open it and save it." : "To translate them, open and save them."),
  changed: () => "Sarmal tries again in a moment.",
  "no-space": () => `Free some space, ${EN_AGAIN}`,
  "no-permission": () => `Allow writing there, ${EN_AGAIN}`,
};
const EN_REFUSED: Record<string, (detail: string) => string> = {
  "git-missing": () => `Git was not found. Without it Sarmal cannot keep your history in one language, so no file was changed. Install Git, ${EN_AGAIN}`,
  "git-too-old": () => `This needs Git 2.11 or newer, so no file was changed. Update Git, ${EN_AGAIN}`,
  "foreign-filter": (tool) => `Another tool (${tool}) already manages the .sar files of this repository, so Sarmal cannot translate them here. No file was changed.`,
  "foreign-encoding": (name) => `This repository keeps its .sar files in the encoding ${name}, and Sarmal can translate only UTF-8. No file was changed.`,
  "git-locked": () => `Another program is using Git in this repository right now, so no file was changed. Wait a moment, ${EN_AGAIN}`,
  "no-space": () => `The disk is full, so no file was changed. Free some space, ${EN_AGAIN}`,
  "no-permission": () => `Sarmal may not write into the .git folder of this project, so no file was changed. Allow writing there, ${EN_AGAIN}`,
};
const EN_UNFINISHED: Partial<Record<Trouble, string>> = {
  "no-space": `The disk is full, so the translation is not finished yet. Free some space, ${EN_AGAIN}`,
  "no-permission": `The translation is not finished yet, because Sarmal may not write into a folder it needs. “Show details” names the folder. Allow writing there, ${EN_AGAIN}`,
};
const EN_FAILED: Partial<Record<Trouble, string>> = {
  "no-space": `The disk is full, so no file was changed. Free some space, ${EN_AGAIN}`,
  "no-permission": "Sarmal may not write into its own settings folder, so no file was changed. “Show details” names the folder.",
};

const en: SwitchTexts = {
  question: (project) => `Show the Sarmal files of "${project}" in English?`,
  detail: (n) => `${n} .sar file${n === 1 ? " is" : "s are"} written in Turkish. Sarmal will rewrite only its own words, for example Adım becomes Step and sınır becomes boundary. Your sentences, ids, comments and layout stay the same. You can switch back at any time.`,
  detailGit: "Git will keep storing the files in Turkish. Your history stays clean and people who use Turkish see no change.",
  detailNoGit: "This folder is not in a Git repository, so the files themselves change. Sarmal keeps a copy of the originals for 30 days.",
  detailNotStored: "Git does not store these files, so the files themselves change. Sarmal keeps a copy of the originals for 30 days.",
  translate: "Translate this project",
  translateAll: (m) => `All ${m} projects`,
  keep: "Keep Turkish",
  progress: (i, n) => `Sarmal: translating ${i} of ${n} files`,
  result: (n) => `The Sarmal words in ${n} file${n === 1 ? "" : "s"} are now English. Your sentences, comments and names stay as you wrote them.`,
  leftOut: (k, stays, reasons) => {
    const [reason, ...more] = reasons, left = `${k} file${k === 1 ? " was" : "s were"} left in ${ENGLISH[stays]}`;
    return reason === undefined || more.length > 0 ? `${left}. “Show the files” tells why.` : [`${left} because ${EN_WHY[reason](k === 1)}.`, EN_NEXT[reason]?.(k === 1)].filter(Boolean).join(" ");
  },
  unsaved: (u) => (u === 1 ? "1 open file was translated in the editor and still has unsaved changes." : `${u} open files were translated in the editor and still have unsaved changes.`),
  indexBusy: "Git is busy and still lists these files as changed; Sarmal corrects that as soon as Git is free.",
  unfinished: (trouble) => EN_UNFINISHED[trouble] ?? "The translation is not finished yet. Sarmal tries again by itself; “Show details” tells what went wrong.",
  undo: "Undo",
  undone: (n) => `The Sarmal words in ${n} file${n === 1 ? "" : "s"} are Turkish again.`,
  showFiles: "Show the files",
  filesTitle: "Sarmal files",
  leftReason: (reason, stays) => ({
    syntax: `left in ${ENGLISH[stays]}: the file has a syntax error`,
    lossy: `left in ${ENGLISH[stays]}: it could not be translated without loss`,
    encoding: "left as it is: the file is not UTF-8",
    "read-only": `left in ${ENGLISH[stays]}: the file is read-only`,
    linked: `left in ${ENGLISH[stays]}: the file has a second name on this disk (a hard link)`,
    changed: `left in ${ENGLISH[stays]}: the file was being changed at the same time`,
    "no-space": `left in ${ENGLISH[stays]}: the disk is full`,
    "no-permission": `left in ${ENGLISH[stays]}: its folder cannot be written`,
    failed: `left in ${ENGLISH[stays]}: the file could not be written`,
  })[reason],
  unsavedFile: "translated in the editor, not saved yet",
  gitBusy: 'Git is in the middle of a merge or rebase. Finish it, then run "Sarmal: Translate Project Files".',
  gitBusyLater: "Git is in the middle of a merge or rebase. Sarmal translates the files as soon as it is finished.",
  gitBusyStop: 'Git is in the middle of a merge or rebase. Finish it, then run "Sarmal: Stop Translating This Project".',
  gitBusyUndo: "Git is in the middle of a merge or rebase. Finish it, then click “Undo” again.",
  locked: "Another VS Code window is working on these Sarmal files. This window continues as soon as it is done.",
  filterBroken: (shown) => `The Git helper of Sarmal does not run, so commits would store ${ENGLISH[shown]} files.`,
  filterStopped: "The Git helper of Sarmal does not run, so Git refuses to store changed .sar files. Your files are unchanged.",
  otherTool: (tool) => `Another tool (${tool}) also wants to manage the .sar files of this repository. While Sarmal translates them, that tool does not run for them.`,
  filterRefused: (reason, detail = "") => EN_REFUSED[reason]?.(detail) ?? "The Git helper of Sarmal could not be set up, so no file was changed. “Show details” tells what went wrong.",
  failed: (trouble) => EN_FAILED[trouble] ?? "Something went wrong before the first file, so no file was changed. “Show details” tells what.",
  repositoryChanged: (project, now) => `The Git repository of "${project}" now holds its root file in ${ENGLISH[now]}. Should Git store all Sarmal files of this project in ${ENGLISH[now]} from now on?`,
  storeAs: (now) => `Store them in ${ENGLISH[now]}`,
  repair: "Repair",
  tryAgain: "Try again",
  showDetails: "Show details",
  stopTranslating: "Stop translating",
  statusBar: "Turkish files",
  statusBarTip: (project) => `The Sarmal files of "${project}" are written in Turkish. Click to show them in English.`,
  already: (project) => `The Sarmal words in "${project}" are already English.`,
  asStored: (project, k) => `The Sarmal files of "${project}" are as Git stores them; ${k} of them ${k === 1 ? "is" : "are"} in Turkish and ${k === 1 ? "stays" : "stay"} so.`,
  stopped: (project) => `Sarmal no longer translates the files of "${project}".`,
  notFollowing: (project) => `Sarmal does not translate the files of "${project}".`,
  noProject: "Open a .sar file of the project first.",
  chooseProject: "Which project?",
};

const TR_AGAIN = "sonra “Yeniden dene” düğmesine basın.";
const TR_WHY: Record<LeftReason, string> = {
  syntax: "söz dizimi hatası yüzünden",
  lossy: "kayıpsız çevrilemediği için",
  encoding: "UTF-8 olarak kaydedilmediği için",
  "read-only": "salt okunur olduğu için",
  linked: "diskte ikinci bir adı (sabit bağı) olduğu için",
  changed: "o sırada değiştirildiği için",
  "no-space": "disk dolu olduğu için",
  "no-permission": "klasörüne yazılamadığı için",
  failed: "yazılamadığı için",
};
const TR_NEXT: Partial<Record<LeftReason, (one: boolean) => string>> = {
  syntax: (one) => `Düzeltip kaydettiğinizde Sarmal ${one ? "onu" : "onları"} da çevirir.`,
  "read-only": () => `Değiştirilmesine izin verin, ${TR_AGAIN}`,
  linked: (one) => (one ? "Çevirmek için dosyayı açıp kaydedin." : "Çevirmek için dosyaları açıp kaydedin."),
  changed: () => "Sarmal birazdan yeniden dener.",
  "no-space": () => `Yer açın, ${TR_AGAIN}`,
  "no-permission": () => `Klasöre yazma izni verin, ${TR_AGAIN}`,
};
const TR_REFUSED: Record<string, (detail: string) => string> = {
  "git-missing": () => `Git bulunamadı. Sarmal, Git olmadan geçmişinizi tek dilde tutamaz; bu yüzden hiçbir dosya değişmedi. Git'i kurun, ${TR_AGAIN}`,
  "git-too-old": () => `Bunun için Git 2.11 ya da daha yeni bir sürüm gerekir; hiçbir dosya değişmedi. Git'i güncelleyin, ${TR_AGAIN}`,
  "foreign-filter": (tool) => `Bu deponun .sar dosyalarını zaten başka bir araç (${tool}) yönetiyor; Sarmal onları burada çeviremez. Hiçbir dosya değişmedi.`,
  "foreign-encoding": (name) => `Bu depo .sar dosyalarını ${name} kodlamasıyla tutuyor; Sarmal ise yalnız UTF-8 dosyaları çevirebilir. Hiçbir dosya değişmedi.`,
  "git-locked": () => `Şu anda başka bir program bu depoda Git kullanıyor; hiçbir dosya değişmedi. Biraz bekleyin, ${TR_AGAIN}`,
  "no-space": () => `Disk dolu; hiçbir dosya değişmedi. Yer açın, ${TR_AGAIN}`,
  "no-permission": () => `Sarmal bu projenin .git klasörüne yazamıyor; hiçbir dosya değişmedi. Klasöre yazma izni verin, ${TR_AGAIN}`,
};
const TR_UNFINISHED: Partial<Record<Trouble, string>> = {
  "no-space": `Disk dolu olduğu için çeviri henüz tamamlanmadı. Yer açın, ${TR_AGAIN}`,
  "no-permission": `Sarmal gereken bir klasöre yazamadığı için çeviri henüz tamamlanmadı. Hangi klasör olduğunu “Ayrıntıları göster” söyler. Yazma izni verin, ${TR_AGAIN}`,
};
const TR_FAILED: Partial<Record<Trouble, string>> = {
  "no-space": `Disk dolu; hiçbir dosya değişmedi. Yer açın, ${TR_AGAIN}`,
  "no-permission": "Sarmal kendi ayar klasörüne yazamıyor; hiçbir dosya değişmedi. Hangi klasör olduğunu “Ayrıntıları göster” söyler.",
};

const tr: SwitchTexts = {
  question: (project) => `"${project}" projesinin Sarmal dosyaları Türkçe gösterilsin mi?`,
  detail: (n) => `${n} .sar dosyası İngilizce yazılmış. Sarmal yalnız kendi sözcüklerini değiştirir; örneğin Step yerine Adım, boundary yerine sınır yazar. Cümleleriniz, kodlarınız, yorumlarınız ve düzeniniz aynı kalır. İstediğiniz zaman geri dönebilirsiniz.`,
  detailGit: "Git dosyaları İngilizce saklamaya devam eder. Geçmişiniz temiz kalır ve İngilizce kullananlar bir değişiklik görmez.",
  detailNoGit: "Bu klasör bir Git deposunda değil; bu yüzden dosyaların kendisi değişir. Sarmal özgün hâllerin bir kopyasını 30 gün saklar.",
  detailNotStored: "Git bu dosyaları saklamıyor; bu yüzden dosyaların kendisi değişir. Sarmal özgün hâllerin bir kopyasını 30 gün saklar.",
  translate: "Bu projeyi çevir",
  translateAll: (m) => `${m} projenin tamamını çevir`,
  keep: "İngilizce kalsın",
  progress: (i, n) => `Sarmal: ${n} dosyadan ${i}. dosya çevriliyor`,
  result: (n) => `${n} dosyadaki Sarmal sözcükleri artık Türkçe. Cümleleriniz, yorumlarınız ve adlarınız yazdığınız gibi kaldı.`,
  leftOut: (k, stays, reasons) => {
    const [reason, ...more] = reasons;
    return reason === undefined || more.length > 0 ? `${k} dosya ${TURKISH[stays]} kaldı. Nedenlerini “Dosyaları göster” söyler.` : [`${k} dosya ${TR_WHY[reason]} ${TURKISH[stays]} kaldı.`, TR_NEXT[reason]?.(k === 1)].filter(Boolean).join(" ");
  },
  unsaved: (u) => `${u} açık dosya editörde çevrildi; ${u === 1 ? "bu dosyada" : "bu dosyalarda"} kaydedilmemiş değişiklikler duruyor.`,
  indexBusy: "Git şu anda meşgul ve bu dosyaları değişmiş gösteriyor; boşalınca Sarmal bunu düzeltir.",
  unfinished: (trouble) => TR_UNFINISHED[trouble] ?? "Çeviri henüz tamamlanmadı. Sarmal kendiliğinden yeniden dener; neyin ters gittiğini “Ayrıntıları göster” söyler.",
  undo: "Geri al",
  undone: (n) => `${n} dosyadaki Sarmal sözcükleri yeniden İngilizce.`,
  showFiles: "Dosyaları göster",
  filesTitle: "Sarmal dosyaları",
  leftReason: (reason, stays) => ({
    syntax: `${TURKISH[stays]} kaldı: dosyada söz dizimi hatası var`,
    lossy: `${TURKISH[stays]} kaldı: kayıpsız çevrilemedi`,
    encoding: "olduğu gibi kaldı: dosya UTF-8 değil",
    "read-only": `${TURKISH[stays]} kaldı: dosya salt okunur`,
    linked: `${TURKISH[stays]} kaldı: dosyanın diskte ikinci bir adı var (sabit bağ)`,
    changed: `${TURKISH[stays]} kaldı: dosya o sırada değiştiriliyordu`,
    "no-space": `${TURKISH[stays]} kaldı: disk dolu`,
    "no-permission": `${TURKISH[stays]} kaldı: klasörüne yazılamıyor`,
    failed: `${TURKISH[stays]} kaldı: dosya yazılamadı`,
  })[reason],
  unsavedFile: "editörde çevrildi, henüz kaydedilmedi",
  gitBusy: 'Git\'te bitmemiş bir birleştirme var. Onu tamamlayın, sonra "Sarmal: Proje Dosyalarını Çevir" komutunu çalıştırın.',
  gitBusyLater: "Git'te bitmemiş bir birleştirme var. Tamamlandığı anda Sarmal dosyaları kendiliğinden çevirir.",
  gitBusyStop: 'Git\'te bitmemiş bir birleştirme var. Onu tamamlayın, sonra "Sarmal: Bu Projede Çeviriyi Kapat" komutunu çalıştırın.',
  gitBusyUndo: "Git'te bitmemiş bir birleştirme var. Onu tamamlayın, sonra yeniden “Geri al” düğmesine basın.",
  locked: "Bu Sarmal dosyalarıyla şu anda başka bir VS Code penceresi çalışıyor. İşi bitince bu pencere sürdürür.",
  filterBroken: (shown) => `Sarmal'ın Git yardımcısı çalışmıyor; bu yüzden işlemeler ${TURKISH[shown]} dosya saklar.`,
  filterStopped: "Sarmal'ın Git yardımcısı çalışmıyor; bu yüzden Git değişen .sar dosyalarını saklamayı reddediyor. Dosyalarınız olduğu gibi duruyor.",
  otherTool: (tool) => `Bu deponun .sar dosyalarını başka bir araç da (${tool}) yönetmek istiyor. Sarmal dosyaları çevirdiği sürece o araç bu dosyalarda çalışmaz.`,
  filterRefused: (reason, detail = "") => TR_REFUSED[reason]?.(detail) ?? "Sarmal'ın Git yardımcısı kurulamadı; hiçbir dosya değişmedi. Neyin ters gittiğini “Ayrıntıları göster” söyler.",
  failed: (trouble) => TR_FAILED[trouble] ?? "Daha ilk dosyaya geçmeden bir şey ters gitti; hiçbir dosya değişmedi. Ne olduğunu “Ayrıntıları göster” söyler.",
  repositoryChanged: (project, now) => `"${project}" projesinin kök dosyası Git deposunda artık ${TURKISH[now]}. Git bu projenin bütün Sarmal dosyalarını bundan sonra ${TURKISH[now]} saklasın mı?`,
  storeAs: (now) => `${TURKISH[now]} saklansın`,
  repair: "Onar",
  tryAgain: "Yeniden dene",
  showDetails: "Ayrıntıları göster",
  stopTranslating: "Çeviriyi kapat",
  statusBar: "İngilizce dosyalar",
  statusBarTip: (project) => `"${project}" projesinin Sarmal dosyaları İngilizce yazılmış. Türkçe göstermek için tıklayın.`,
  already: (project) => `"${project}" projesindeki Sarmal sözcükleri zaten Türkçe.`,
  asStored: (project, k) => `"${project}" projesinin Sarmal dosyaları Git'te saklandığı gibi duruyor; ${k} tanesi İngilizce ve öyle kalır.`,
  stopped: (project) => `Sarmal artık "${project}" projesinin dosyalarını çevirmiyor.`,
  notFollowing: (project) => `Sarmal "${project}" projesinin dosyalarını çevirmiyor.`,
  noProject: "Önce projenin bir .sar dosyasını açın.",
  chooseProject: "Hangi proje?",
};

export const SWITCH_TEXTS: Readonly<Record<Lang, SwitchTexts>> = { en, tr };
