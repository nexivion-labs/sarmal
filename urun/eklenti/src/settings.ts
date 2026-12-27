// ═══════════════════════════════════════════════════════════════════════════
// settings.ts — ayarların tek okuma ve yazma kapısı / the one door to the settings
//
//   VS Code ayar sayfasındaki başlığı anahtardan kurar ve çeviremez; bu yüzden
//   anahtarlar İngilizcedir. 0.9.208 ve öncesinin Türkçe anahtarları okunmaya
//   devam eder: kullanıcı ayarındaki değer bir kez yeni ada taşınır, çalışma
//   alanı dosyasındaki değere dokunulmaz (o dosya ekibindir).
//   VS Code builds the title on the settings page from the key and cannot
//   translate it, so the keys are English. The Turkish keys of 0.9.208 and
//   earlier are still read: a value in the user settings moves to the new name
//   once; a value in a workspace file is left alone (that file is the team's).
//
//   Kod görünümleri ve sekmeleri eski sözcükleriyle bilir; çeviri setting-names.ts'te.
//   The code knows views and tabs by their older words; setting-names.ts translates.
// ═══════════════════════════════════════════════════════════════════════════

import * as vscode from "vscode";
import { RENAMED_SETTINGS, toCode, toSetting, type SettingKey } from "./setting-names.ts";

const section = (): vscode.WorkspaceConfiguration => vscode.workspace.getConfiguration("sarmal");
const oldName = (key: SettingKey): string => RENAMED_SETTINGS[key].old;

/**
 * Ayarın değeri, kodun sözcükleriyle. En dar kapsam kazanır; aynı kapsamda yeni ad eskisinden önce gelir.
 * The value in the words of the code. The narrowest scope wins; in one scope the new name goes before the old one.
 */
export function readSetting(key: SettingKey): unknown {
  const config = section(), now = config.inspect<unknown>(key), old = config.inspect<unknown>(oldName(key));
  const set = now?.workspaceFolderValue ?? old?.workspaceFolderValue ?? now?.workspaceValue ?? old?.workspaceValue
    ?? now?.globalValue ?? old?.globalValue;
  return toCode(key, set ?? config.get<unknown>(key));
}

/** Açık/kapalı ayarı; boolean olmayan değer varsayılana düşer. / An on/off setting; a value that is not a boolean gives the fallback. */
export function readSwitch(key: SettingKey, fallback: boolean): boolean {
  const value = readSetting(key);
  return typeof value === "boolean" ? value : fallback;
}

/** Yalnız kullanıcı ayarı ve paketin varsayılanı. / Only the user setting and the default of the package. */
export function readUserSetting(key: SettingKey): { user: unknown; fallback: unknown } {
  const config = section(), now = config.inspect<unknown>(key);
  return { user: toCode(key, now?.globalValue ?? config.inspect<unknown>(oldName(key))?.globalValue), fallback: toCode(key, now?.defaultValue) };
}

/** Kullanıcı ayarını yeni adla yazar; eski addaki değer kalmaz. / Writes the user setting under the new name; no value stays under the old one. */
export async function writeSetting(key: SettingKey, value: unknown): Promise<void> {
  const config = section(), old = oldName(key);
  await config.update(key, toSetting(key, value), vscode.ConfigurationTarget.Global);
  if (config.inspect(old)?.globalValue !== undefined) await config.update(old, undefined, vscode.ConfigurationTarget.Global);
}

/** Değişiklik bu ayara, yeni ya da eski adıyla, dokunuyor mu? / Does the change touch this setting, under its new or old name? */
export function settingChanged(event: vscode.ConfigurationChangeEvent, key: SettingKey): boolean {
  return event.affectsConfiguration(`sarmal.${key}`) || event.affectsConfiguration(`sarmal.${oldName(key)}`);
}

/** Eski adla duran kullanıcı ayarlarını yeni adlarına taşır; yeni adda değer varsa ona dokunmaz. / Moves user settings from the old names; a value under the new name is never replaced. */
export async function moveOldSettings(): Promise<void> {
  for (const key of Object.keys(RENAMED_SETTINGS) as SettingKey[]) {
    try {
      const config = section(), old = config.inspect<unknown>(oldName(key))?.globalValue;
      if (old !== undefined) await writeSetting(key, toCode(key, config.inspect<unknown>(key)?.globalValue ?? old));
    } catch { /* ayar dosyası yazılamıyor; eski ad okunmaya devam eder / the settings file cannot be written; the old name is still read */ }
  }
}
