// ═══════════════════════════════════════════════════════════════════════════
// language-switch-texts.ts — dil değişiminin cümleleri / the sentences of the language switch
//
//   Her cümle DEĞİŞİMİN GİTTİĞİ dilde yazılır ve o yönü anlatır: İngilizce sütun
//   Türkçeden İngilizceye, Türkçe sütun İngilizceden Türkçeye geçişi söyler.
//   Every sentence is written in the language the switch goes TO and tells that
//   direction: the two columns are not translations of each other.
// ═══════════════════════════════════════════════════════════════════════════

import type { Lang } from "../../cekirdek/src/vocabulary.ts";
import type { LeftReason } from "./project-translation.ts";

export interface SwitchTexts {
  question(project: string): string;
  detail(files: number): string;
  detailGit: string;
  detailNoGit: string;
  /** Depo var ama dosyaları saklamıyor (yok sayılan ya da hiç eklenmemiş dosyalar). / There is a repository, but it does not store the files. */
  detailNotStored: string;
  translate: string;
  translateAll(projects: number): string;
  keep: string;
  progress(done: number, total: number): string;
  result(files: number): string;
  /** `stays`: dosyaların kaldığı dil. / The language the files stay in. */
  leftOut(files: number, stays: Lang): string;
  unsaved(files: number): string;
  undo: string;
  undone(files: number): string;
  showFiles: string;
  filesTitle: string;
  leftReason(reason: LeftReason, stays: Lang): string;
  unsavedFile: string;
  gitBusy: string;
  locked: string;
  filterBroken: string;
  filterRefused(why: string): string;
  /** Depodaki kök dosya artık `now` dilinde. / The stored root file is in `now` by now. */
  repositoryChanged(project: string, now: Lang): string;
  storeAs(now: Lang): string;
  repair: string;
  statusBar: string;
  statusBarTip(project: string): string;
  already(project: string): string;
  notFollowing(project: string): string;
  noProject: string;
  chooseProject: string;
}

const ENGLISH: Record<Lang, string> = { tr: "Turkish", en: "English" };
const TURKISH: Record<Lang, string> = { tr: "Türkçe", en: "İngilizce" };

const en: SwitchTexts = {
  question: (project) => `Show the Sarmal files of "${project}" in English?`,
  detail: (n) => `${n} .sar file${n === 1 ? " is" : "s are"} written in Turkish. Sarmal will rewrite only its own words, for example Adım becomes Step and sınır becomes boundary. Your sentences, codes, comments and layout stay the same. You can switch back at any time.`,
  detailGit: "Git will keep storing the files in Turkish. Your history stays clean and people who use Turkish see no change.",
  detailNoGit: "This folder is not in a Git repository, so the files themselves change. Sarmal keeps a copy of the originals for 30 days.",
  detailNotStored: "Git does not store these files, so the files themselves change. Sarmal keeps a copy of the originals for 30 days.",
  translate: "Translate this project",
  translateAll: (m) => `Translate all ${m} projects`,
  keep: "Keep them in Turkish",
  progress: (i, n) => `Sarmal: translating ${i} of ${n} files`,
  result: (n) => `${n} file${n === 1 ? " is" : "s are"} now in English.`,
  leftOut: (k, stays) => `${k} file${k === 1 ? " was" : "s were"} left in ${ENGLISH[stays]} because ${k === 1 ? "it" : "they"} could not be translated without loss.`,
  unsaved: (u) => (u === 1 ? "1 open file was translated in the editor and still has unsaved changes." : `${u} open files were translated in the editor and still have unsaved changes.`),
  undo: "Undo",
  undone: (n) => `${n} file${n === 1 ? " is" : "s are"} in Turkish again.`,
  showFiles: "Show the files",
  filesTitle: "Sarmal files",
  leftReason: (reason, stays) => ({
    syntax: `left in ${ENGLISH[stays]}: the file has a syntax error`,
    lossy: `left in ${ENGLISH[stays]}: it could not be translated without loss`,
    encoding: "left as it is: the file is not UTF-8",
    failed: `left in ${ENGLISH[stays]}: the file could not be written or changed meanwhile`,
  })[reason],
  unsavedFile: "translated in the editor, not saved yet",
  gitBusy: 'Git is in the middle of a merge or rebase. Finish it, then run "Sarmal: Translate Project Files".',
  locked: "Another VS Code window is translating this project.",
  filterBroken: "The Git helper of Sarmal does not run, so commits would store English files.",
  filterRefused: (why) => `The Git helper of Sarmal could not be installed, so no file was changed (${why}).`,
  repositoryChanged: (project, now) => `The Git repository of "${project}" now holds its root file in ${ENGLISH[now]}. Should Git store all Sarmal files of this project in ${ENGLISH[now]} from now on?`,
  storeAs: (now) => `Store them in ${ENGLISH[now]}`,
  repair: "Repair",
  statusBar: "Turkish files",
  statusBarTip: (project) => `The Sarmal files of "${project}" are written in Turkish. Click to show them in English.`,
  already: (project) => `The Sarmal files of "${project}" are already in English.`,
  notFollowing: (project) => `Sarmal does not translate the files of "${project}".`,
  noProject: "Open a .sar file of the project first.",
  chooseProject: "Which project?",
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
  result: (n) => `${n} dosya artık Türkçe.`,
  leftOut: (k, stays) => `${k} dosya kayıpsız çevrilemediği için ${TURKISH[stays]} kaldı.`,
  unsaved: (u) => `${u} açık dosya editörde çevrildi; ${u === 1 ? "bu dosyada" : "bu dosyalarda"} kaydedilmemiş değişiklikler duruyor.`,
  undo: "Geri al",
  undone: (n) => `${n} dosya yeniden İngilizce.`,
  showFiles: "Dosyaları göster",
  filesTitle: "Sarmal dosyaları",
  leftReason: (reason, stays) => ({
    syntax: `${TURKISH[stays]} kaldı: dosyada söz dizimi hatası var`,
    lossy: `${TURKISH[stays]} kaldı: kayıpsız çevrilemedi`,
    encoding: "olduğu gibi kaldı: dosya UTF-8 değil",
    failed: `${TURKISH[stays]} kaldı: dosya yazılamadı ya da bu arada değişti`,
  })[reason],
  unsavedFile: "editörde çevrildi, henüz kaydedilmedi",
  gitBusy: 'Git\'te bitmemiş bir birleştirme var. Onu tamamlayın, sonra "Sarmal: Proje Dosyalarını Çevir" komutunu çalıştırın.',
  locked: "Bu projeyi şu anda başka bir VS Code penceresi çeviriyor.",
  filterBroken: "Sarmal'ın Git yardımcısı çalışmıyor; bu yüzden işlemeler Türkçe dosya saklar.",
  filterRefused: (why) => `Sarmal'ın Git yardımcısı kurulamadı; bu yüzden hiçbir dosya değişmedi (${why}).`,
  repositoryChanged: (project, now) => `"${project}" projesinin kök dosyası Git deposunda artık ${TURKISH[now]}. Git bu projenin bütün Sarmal dosyalarını bundan sonra ${TURKISH[now]} saklasın mı?`,
  storeAs: (now) => `${TURKISH[now]} saklansın`,
  repair: "Onar",
  statusBar: "İngilizce dosyalar",
  statusBarTip: (project) => `"${project}" projesinin Sarmal dosyaları İngilizce yazılmış. Türkçe göstermek için tıklayın.`,
  already: (project) => `"${project}" projesinin Sarmal dosyaları zaten Türkçe.`,
  notFollowing: (project) => `Sarmal "${project}" projesinin dosyalarını çevirmiyor.`,
  noProject: "Önce projenin bir .sar dosyasını açın.",
  chooseProject: "Hangi proje?",
};

export const SWITCH_TEXTS: Readonly<Record<Lang, SwitchTexts>> = { en, tr };
