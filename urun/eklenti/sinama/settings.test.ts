// settings.test.ts — ayarların İngilizce adları ve eski Türkçe adların okunması
// The English names of the settings, and that the old Turkish names are still read
import "./dil-kur.ts";
import "./kabuk-kur.ts";
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import * as sahte from "./vscode-sahtesi.ts";
import { RENAMED_SETTINGS, type SettingKey } from "../src/setting-names.ts";

const { moveOldSettings, readSetting, readSwitch, readUserSetting, settingChanged, writeSetting } = await import("../src/settings.ts");

type Scope = "globalValue" | "workspaceValue" | "workspaceFolderValue";
interface Declared { type: string; default?: unknown; enum?: string[]; items?: { enum: string[] }; deprecationMessage?: string; description: string }
const read = (file: string): Record<string, never> => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const PACKAGE = read("package.json") as unknown as { contributes: { configuration: { properties: Record<string, Declared> } } };
const DECLARED = PACKAGE.contributes.configuration.properties;
const KEYS = Object.keys(RENAMED_SETTINGS) as SettingKey[];

const original = sahte.workspace.getConfiguration;
afterEach(() => { sahte.workspace.getConfiguration = original; });

/** Ayar dosyaları ve paketin ilanı; bir yazım değeri siler ya da koyar. / Settings files and the declared defaults; a write sets or removes. */
function settings(values: Partial<Record<Scope, Record<string, unknown>>>, broken = false): Record<Scope, Record<string, unknown>> {
  const files: Record<Scope, Record<string, unknown>> = { globalValue: { ...values.globalValue }, workspaceValue: { ...values.workspaceValue }, workspaceFolderValue: { ...values.workspaceFolderValue } };
  sahte.workspace.getConfiguration = (() => ({
    get: (key: string, fallback?: unknown) => files.workspaceFolderValue[key] ?? files.workspaceValue[key] ?? files.globalValue[key] ?? DECLARED[`sarmal.${key}`]?.default ?? fallback,
    has: () => true,
    inspect: (key: string) => ({ key, defaultValue: DECLARED[`sarmal.${key}`]?.default, globalValue: files.globalValue[key], workspaceValue: files.workspaceValue[key], workspaceFolderValue: files.workspaceFolderValue[key] }),
    update: async (key: string, value: unknown, target: unknown) => {
      if (broken) throw new Error("settings.json");
      assert.equal(target, sahte.ConfigurationTarget.Global, "yalnız kullanıcı ayarı yazılır");
      if (value === undefined) delete files.globalValue[key]; else files.globalValue[key] = value;
    },
  })) as never;
  return files;
}

test("ayar sayfasında Türkçe addan kurulan başlık kalmaz ve kod her ayarı bu kapıdan okur / no title on the settings page comes from a Turkish name", () => {
  const old = new Set(KEYS.map((key) => `sarmal.${RENAMED_SETTINGS[key].old}`));
  for (const [name, setting] of Object.entries(DECLARED)) assert.equal(old.has(name), setting.deprecationMessage !== undefined, name);
  assert.equal(Object.values(DECLARED).filter((s) => !s.deprecationMessage).length, KEYS.length);
  const folder = new URL("../src/", import.meta.url);
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".ts") && f !== "settings.ts"))
    assert.doesNotMatch(readFileSync(new URL(file, folder), "utf8"), /getConfiguration\("sarmal"\)|affectsConfiguration\([`"]sarmal\./u, file);
});

test("yeni kurulumda her ayar paketin varsayılanını verir / a new installation gives the defaults of the package", () => {
  settings({});
  assert.equal(readSetting("miniGraphView"), "agac");
  assert.equal(readSetting("trainChartView"), "seritler");
  assert.equal(readSetting("driverView"), "standart");
  assert.deepEqual(readUserSetting("tabOrder"), { user: undefined, fallback: ["ray", "tren", "makinist", "sinyaller", "ayarlar"] });
  assert.equal(readSwitch("problemsPanel", true), false);
  assert.equal(readSwitch("liveMap", false), true);
});

test("eski adla ve eski sözcükle yazılmış değer okunur; dar kapsam ve yeni ad önce gelir / old names and words are read", () => {
  settings({ globalValue: { miniGrafGorunum: "klasik", sekmeSirasi: ["makinist", "ray"], canliHarita: false } });
  assert.equal(readSetting("miniGraphView"), "klasik");
  assert.deepEqual(readUserSetting("tabOrder").user, ["makinist", "ray"]);
  assert.equal(readSwitch("liveMap", true), false);
  settings({ globalValue: { miniGraphView: "progress", miniGrafGorunum: "klasik" } });
  assert.equal(readSetting("miniGraphView"), "ilerleme", "aynı kapsamda yeni ad kazanmalı");
  settings({ globalValue: { miniGraphView: "progress" }, workspaceValue: { miniGrafGorunum: "klasik" } });
  assert.equal(readSetting("miniGraphView"), "klasik", "çalışma alanının değeri kullanıcınınkini ezmeli");
});

test("eski kullanıcı ayarları bir kez taşınır; çalışma alanı dosyasına dokunulmaz / user settings move once, workspace files stay", async () => {
  const files = settings({ globalValue: { miniGrafGorunum: "klasik", sekmeSirasi: ["makinist", "ray"], canliHarita: false, driverView: "compact", makinistGorunum: "genis" }, workspaceValue: { trenSemaGorunum: "izgara" } });
  await moveOldSettings();
  const moved = { miniGraphView: "classic", tabOrder: ["driver", "rail"], liveMap: false, driverView: "compact" };
  assert.deepEqual(files.globalValue, moved);
  assert.deepEqual(files.workspaceValue, { trenSemaGorunum: "izgara" });
  await moveOldSettings();
  assert.deepEqual(files.globalValue, moved, "ikinci koşum bir şey değiştirmemeli");
  // Yazılamayan ayar dosyası etkinleşmeyi düşürmez, eski ad okunmaya devam eder. / A file that cannot be written does not break the start.
  settings({ globalValue: { canliHarita: false } }, true);
  await moveOldSettings();
  assert.equal(readSwitch("liveMap", true), false);
});

test("yazım yeni adla ve İngilizce sözcükle yapılır, eski ad geride kalmaz / a write uses the new name and the English word", async () => {
  const files = settings({ globalValue: { sekmeSirasi: ["makinist"] } });
  await writeSetting("tabOrder", ["tren", "ray"]);
  assert.deepEqual({ ...files.globalValue }, { tabOrder: ["train", "rail"] });
  files.globalValue["sekmeSirasi"] = ["makinist"];
  await writeSetting("tabOrder", undefined);
  assert.deepEqual(files.globalValue, {}, "varsayılana dönüşte eski adın değeri geri gelmemeli");
  const event = (name: string) => ({ affectsConfiguration: (s: string) => s === name }) as never;
  assert.ok(settingChanged(event("sarmal.tabOrder"), "tabOrder") && settingChanged(event("sarmal.sekmeSirasi"), "tabOrder"));
  assert.ok(!settingChanged(event("sarmal.miniGraph"), "tabOrder"));
});

test("paket: her eski ad yeni adını söyleyen bir uyarıyla ilanlıdır ve sözcükleri bire bir karşılanır / every old name is declared with a note", () => {
  const texts = { tr: read("package.nls.tr.json"), en: read("package.nls.json") } as unknown as Record<string, Record<string, string>>;
  for (const key of KEYS) {
    const now = DECLARED[`sarmal.${key}`], { old, values } = RENAMED_SETTINGS[key] as { old: string; values?: Record<string, string> };
    const before = DECLARED[`sarmal.${old}`];
    assert.ok(now && !now.deprecationMessage, `sarmal.${key}`);
    assert.ok(before, `sarmal.${old}`);
    for (const lang of ["tr", "en"]) assert.ok(texts[lang]![/^%(.+)%$/u.exec(before.deprecationMessage ?? "")?.[1] ?? ""]?.includes(`sarmal.${key}`), `${lang} ${old}`);
    const words = now.enum ?? now.items?.enum;
    assert.deepEqual(Object.keys(values ?? {}), words ?? [], key);
    assert.deepEqual(Object.values(values ?? {}), before.enum ?? before.items?.enum ?? [], old);
  }
});
