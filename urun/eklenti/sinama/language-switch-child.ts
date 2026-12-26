// language-switch-child.ts — ayrı süreçte koşan bir pencere / a window that runs in a process of its own
//   language-switch-lab.ts başlatır; istenen dosyada kendini kill -9 ile öldürür. / Started by language-switch-lab.ts; kills itself by kill -9 at the wanted file.
import { existsSync } from "node:fs";
import { agree, answers, editor, EN, openWindow, PLAN, realFilter, settle, show, shown } from "./language-switch-lab.ts";
import type { Lang } from "../../cekirdek/src/vocabulary.ts";

const { root, storage, action, language, at, go } = JSON.parse(process.argv[2]!) as { root: string; storage: string; action: string; language: Lang; at?: number | "measuring"; go?: string };
let counting = action !== "undo";
editor.storage = storage;
editor.language = action === "follow" ? (language === "en" ? "tr" : "en") : language;
const measure = realFilter.refresh;
if (at === "measuring") realFilter.refresh = async (...of) => { if (counting) process.kill(process.pid, "SIGKILL"); await measure(...of); };
else if (at !== undefined) editor.onProgress = (text) => {
  const done = Number(/(\d+)\. dosya/u.exec(text)?.[1] ?? /translating (\d+)/u.exec(text)?.[1]);
  if (counting && done >= at) process.kill(process.pid, "SIGKILL");
};
if (action === "agree") await agree(root);
else if (action === "undo") { answers.push(EN.translate, () => { counting = true; return EN.undo; }); show(root, PLAN); await openWindow([root]).look(true); await settle(3000); }
else {
  show(root, PLAN);
  const s = openWindow([root]);
  console.log("ready");
  while (go && !existsSync(go)) await settle(5);
  if (action === "stop") await s.stopCommand();
  if (action === "start") await s.start();
  if (action === "follow") { editor.language = language; await s.languageChanged(); }
}
await settle(100);
console.log(JSON.stringify(shown));
