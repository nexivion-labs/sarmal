// setting-names.ts — ayar anahtarlarının ve değerlerinin eski adları (saf; vscode'suz).
// The older names of the setting keys and of their values (pure; without vscode).

interface Renamed {
  /** Eski anahtar. / The key of earlier versions. */
  readonly old: string;
  /** Yeni değer → kodun bildiği değer. / New value → the value the code knows. */
  readonly values?: Readonly<Record<string, string>>;
}

export const RENAMED_SETTINGS = {
  language: { old: "dil", values: { auto: "otomatik", tr: "tr", en: "en" } },
  validation: { old: "denetim" },
  inlineDiagnostics: { old: "satirIciTani" },
  activeProjectFocus: { old: "aktifVarlikOdagi" },
  indentColors: { old: "girintiRenkleri" },
  glassEffect: { old: "camEfekti" },
  treeGuides: { old: "agacCizgileri" },
  problemsPanel: { old: "sorunlarPaneli" },
  liveMap: { old: "canliHarita" },
  miniGraph: { old: "miniGraf" },
  miniGraphView: { old: "miniGrafGorunum", values: { classic: "klasik", tree: "agac", progress: "ilerleme" } },
  trainChartView: { old: "trenSemaGorunum", values: { lanes: "seritler", columns: "sutunlar", cards: "izgara" } },
  driverView: { old: "makinistGorunum", values: { compact: "sik", standard: "standart", comfortable: "genis" } },
  tabOrder: { old: "sekmeSirasi", values: { rail: "ray", train: "tren", driver: "makinist", signals: "sinyaller", settings: "ayarlar" } },
} as const satisfies Record<string, Renamed>;

export type SettingKey = keyof typeof RENAMED_SETTINGS;

const words = (key: SettingKey): Renamed["values"] => (RENAMED_SETTINGS[key] as Renamed).values;

/** Değerin sözcüklerini çevirir; bilinmeyen değer olduğu gibi geçer. / Translates the words of a value; an unknown one passes unchanged. */
function translate(value: unknown, words: Iterable<readonly [string, string]>): unknown {
  const table = new Map(words);
  const one = (v: unknown): unknown => (typeof v === "string" ? table.get(v) ?? v : v);
  return Array.isArray(value) ? value.map(one) : one(value);
}
/** Ayar dosyasındaki değer, kodun sözcükleriyle. / A value of the settings file in the words of the code. */
export const toCode = (key: SettingKey, value: unknown): unknown => translate(value, Object.entries(words(key) ?? {}));
/** Kodun değeri, ayar dosyasının sözcükleriyle. / A value of the code in the words of the settings file. */
export const toSetting = (key: SettingKey, value: unknown): unknown =>
  translate(value, Object.entries(words(key) ?? {}).map(([written, known]) => [known, written] as const));
