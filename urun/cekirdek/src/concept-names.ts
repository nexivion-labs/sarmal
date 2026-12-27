// ═══════════════════════════════════════════════════════════════════════════
// concept-names.ts — kavram sözlüğünün İngilizce adları / the English names of the concept dictionary
//
//   Kavramın kimliği `ogreti/bilgi/tasarim_sozlugu/kayit.json` içindeki yoludur (`onyuz.bilesen.menü`). İngilizce yazımı
//   `frontend.component.menu` olur; iki yazım her yerde aynı kavramdır.
//   The identity of a concept is its path in the dictionary; the English spelling is the same concept everywhere.
//   Yeni kavramın adı buraya da yazılır; eksik ad sınamada görünür. / A new concept needs its name here; a test finds a missing one.
// ═══════════════════════════════════════════════════════════════════════════

import { folded } from "./nearest-name.ts";
import type { Lang } from "./vocabulary.ts";

type Names = Readonly<Record<string, string>>;

/** Bölüm adları. / Names of the sections. */
export const CONCEPT_SECTIONS: Names = { "onyuz": "frontend", "arkayuz": "backend", "parametreler": "properties", "efektler": "effects", "animasyonlar": "animations", "mantik": "logic", "matematik": "math", "yerlesim": "layout", "metin": "text", "girdi": "input", "düğme": "button", "bilesen": "component", "kaydirma": "scrolling", "varliklar": "media", "asenkron": "async", "etkilesim": "interaction", "boyama": "painting", "animasyon-widget": "animated-widget", "cupertino": "cupertino", "uc-tanimi": "endpoint", "veri": "data", "istek-yanit": "request-response", "altyapi": "infrastructure" };

/** Bölüm yolu → kavram → İngilizce adı. / Section path → concept → English name. */
export const CONCEPT_NAMES: Readonly<Record<string, Names>> = {
  "onyuz.yerlesim": { "kapsayıcı": "container", "satır": "row", "sütun": "column", "yığın": "stack", "konumlu": "positioned", "katmanlı-yığın": "indexed-stack", "ortala": "center", "hizala": "align", "temel-hiza": "baseline", "boşluk": "padding", "esnek": "expanded", "esne": "flexible", "aralık": "gap", "ayırıcı": "spacer", "sar": "wrap", "akış": "flow", "tablo": "table", "en-boy-oranı": "aspect-ratio", "sığdır": "fit", "kısıtla": "constrain", "limit-kutu": "limited-box", "kesirli-boyut": "fractional-size", "öz-yükseklik": "intrinsic-height", "öz-genişlik": "intrinsic-width", "taşma-kutu": "overflow-box", "gizli-yer": "offstage", "yerleşim-kurucu": "layout-builder", "kaydır-tek": "single-scroll", "güvenli-alan": "safe-area", "görünürlük": "visibility", "yapışkan": "sticky", "duyarlı": "responsive" },
  "onyuz.metin": { "metin": "text", "başlık": "heading", "zengin-metin": "rich-text", "seçilebilir-metin": "selectable-text", "varsayılan-stil": "default-style" },
  "onyuz.girdi": { "metin-alanı": "text-field", "çok-satır-alan": "multiline-field", "form": "form", "form-alanı": "form-field", "otomatik-tamamla": "autocomplete", "onay-kutusu": "checkbox", "radyo": "radio", "anahtar": "switch", "kaydırıcı": "slider", "aralık-kaydırıcı": "range-slider", "açılır-liste": "dropdown", "tarih-seçici": "date-picker", "saat-seçici": "time-picker" },
  "onyuz.düğme": { "düğme": "button", "dolu-düğme": "filled-button", "metin-düğme": "text-button", "çerçeve-düğme": "outlined-button", "ikon-düğme": "icon-button", "yüzen-düğme": "floating-button", "segment-düğme": "segmented-button", "menü-düğme": "menu-button" },
  "onyuz.bilesen": { "iskele": "scaffold", "üst-çubuk": "app-bar", "alt-uygulama-çubuğu": "bottom-app-bar", "çekmece": "drawer", "gezinme-çekmecesi": "navigation-drawer", "alt-gezinme": "bottom-navigation", "gezinme-rayı": "navigation-rail", "sekme-çubuğu": "tab-bar", "sekme-görünüm": "tab-view", "kart": "card", "liste-öğesi": "list-item", "bölücü": "divider", "rozet": "badge", "yonga": "chip", "ipucu": "tooltip", "adımlayıcı": "stepper", "veri-tablosu": "data-table", "genişleyen-öğe": "expandable-item", "menü": "menu", "menü-çubuğu": "menu-bar", "alt-menü": "submenu", "bağlam-menüsü": "context-menu", "mega-menü": "mega-menu", "kırıntı-yolu": "breadcrumb", "sayfalama": "pagination", "dairesel-ilerleme": "circular-progress", "çizgi-ilerleme": "progress-bar", "uyarı-diyaloğu": "alert-dialog", "diyalog": "dialog", "alt-sayfa": "bottom-sheet", "anlık-bildirim": "snackbar", "arama-çubuğu": "search-bar", "kenar-çubuğu": "sidebar", "araç-çubuğu": "toolbar", "durum-çubuğu": "status-bar", "bölünmüş-görünüm": "split-view", "açılır-kutu": "popover", "komut-paleti": "command-palette", "ağaç-görünümü": "tree-view", "afiş": "banner" },
  "onyuz.kaydirma": { "liste": "list", "ızgara": "grid", "sayfa-görünüm": "page-view", "kaydırılır": "scrollable", "özel-kaydırma": "custom-scroll", "iç-içe-kaydırma": "nested-scroll", "kaydırma-çubuğu": "scrollbar", "sıralanır-liste": "reorderable-list", "yenile": "refresh", "sürüklenir-alt-sayfa": "draggable-sheet", "kayan-liste": "sliver-list", "kayan-ızgara": "sliver-grid", "kayan-üst-çubuk": "collapsing-app-bar" },
  "onyuz.varliklar": { "görsel": "image", "ağ-görsel": "network-image", "varlık-görsel": "asset-image", "ikon": "icon", "daire-avatar": "avatar" },
  "onyuz.asenkron": { "gelecek-kur": "future-builder", "akış-kur": "stream-builder", "animasyonlu-liste": "animated-list" },
  "onyuz.etkilesim": { "dokunma": "tap", "tıklanır": "clickable", "sürükle": "drag", "uzun-bas-sürükle": "long-press-drag", "bırak-hedefi": "drop-target", "kaydır-sil": "swipe-to-dismiss", "yoksay-imleç": "ignore-pointer", "emici-imleç": "absorb-pointer", "etkileşimli-görüntü": "interactive-viewer", "fareyle-üzerinde": "hover", "gezgin": "navigator", "çift-tıklama": "double-tap", "uzun-basma": "long-press", "kaydırma-jesti": "swipe", "kısayol": "shortcut" },
  "onyuz.boyama": { "saydamlık": "opacity", "dönüştür": "transform", "döndürülmüş": "rotated", "kesirli-kaydır": "fractional-shift", "dekor": "decoration", "özel-boya": "custom-paint", "kırp-yuvarlak": "clip-rounded", "kırp-dikdörtgen": "clip-rectangle", "kırp-oval": "clip-oval", "kırp-yol": "clip-path", "arka-filtre": "backdrop-filter", "gölge-maske": "shader-mask", "renk-filtreli": "color-filter" },
  "onyuz.animasyon-widget": { "animasyonlu-kapsayıcı": "animated-container", "animasyonlu-saydamlık": "animated-opacity", "animasyonlu-konum": "animated-position", "animasyonlu-hiza": "animated-align", "animasyonlu-ölçek": "animated-scale", "animasyonlu-boyut": "animated-size", "çapraz-solma": "cross-fade", "animasyon-kurucu": "animation-builder", "solma-geçiş": "fade-transition", "ölçek-geçiş": "scale-transition", "döndürme-geçiş": "rotation-transition", "kayma-geçiş": "slide-transition", "boyut-geçiş": "size-transition", "kahraman": "hero" },
  "onyuz.cupertino": { "ios-iskele": "ios-scaffold", "ios-gezinme": "ios-navigation", "ios-düğme": "ios-button", "ios-anahtar": "ios-switch", "ios-seçici": "ios-picker", "ios-diyalog": "ios-dialog" },
  "parametreler": { "ortalı": "centered", "gizli": "hidden", "boşluk": "padding", "kenar-boşluk": "margin", "esnek": "flexible", "kalın": "bold", "italik": "italic", "renk": "color", "arka-renk": "background-color", "yuvarlak": "rounded", "genişlik": "width", "yükseklik": "height", "boyut": "size", "tıklanır": "on-press", "zorunlu": "required", "salt-okunur": "read-only", "ipucu-metni": "placeholder", "etkin-değil": "disabled", "katman-sırası": "z-index", "yazı-ailesi": "font-family", "harf-aralığı": "letter-spacing" },
  "efektler": { "cam-efekti": "glass", "bulanıklık": "blur", "gradyan": "gradient", "radyal-gradyan": "radial-gradient", "gölge": "shadow", "metin-gölge": "text-shadow", "yuvarlak-köşe": "rounded-corner", "saydamlık": "opacity", "ölçekle": "scale", "döndür": "rotate", "kaydır-konum": "shift", "parlaklık": "brightness", "doygunluk": "saturation", "kırp": "clip", "kenarlık": "border", "iç-gölge": "inner-shadow", "kaplama": "overlay" },
  "animasyonlar": { "süre": "duration", "gecikme": "delay", "eğri": "curve", "tekrar": "repeat", "ileri-geri": "alternate", "geçiş": "transition", "solma": "fade", "nabız": "pulse", "parıltı": "shimmer", "dönme": "spin", "zıplama": "bounce", "yanıp-sönme": "blink", "yazıyor-göstergesi": "typing-indicator", "kahraman-geçiş": "hero-transition", "yay": "spring", "dalga": "ripple" },
  "arkayuz.uc-tanimi": { "uç": "endpoint", "get": "get", "post": "post", "put": "put", "sil": "delete" },
  "arkayuz.veri": { "model": "model", "şema": "schema", "alan": "field", "doğrula": "validate", "isteğe-bağlı": "optional" },
  "arkayuz.istek-yanit": { "gövde": "body", "sorgu": "query", "yol-param": "path-parameter", "başlık": "header", "çerez": "cookie", "yanıt": "response", "durum-kodu": "status-code", "hata": "error" },
  "arkayuz.altyapi": { "asenkron": "async", "bağımlılık": "dependency", "yetki": "authorization", "ara-katman": "middleware", "arka-görev": "background-task", "veritabanı": "database", "şifrele": "encrypt", "ortam-değişkeni": "environment-variable" },
  "mantik": { "koşul": "condition", "değilse": "else", "değilse-koşul": "else-if", "eşle": "match", "üçlü": "ternary", "yinele": "loop", "say-döngüsü": "count-loop", "koşullu-döngü": "while", "kır": "break", "atla": "continue", "döndür": "return", "boş-denetim": "null-check", "dene-yakala": "try-catch", "süz": "filter", "dönüştür": "map", "indirge": "reduce", "sırala": "sort" },
  "matematik": { "topla-çıkar-çarp-böl": "arithmetic", "kalan": "remainder", "üs": "power", "kök": "root", "mutlak": "absolute", "yuvarla": "round", "taban": "floor", "tavan": "ceiling", "en-küçük": "minimum", "en-büyük": "maximum", "toplam": "sum", "ortalama": "average", "yüzde": "percent", "rastgele": "random", "karşılaştırma": "comparison", "ve": "and", "veya": "or", "değil": "not" },
};

/** Bir kavram yolunun okuyana ya da dosyaya uygun yazımı; bilinmeyen parça olduğu gibi kalır. / The path in the given language. */
export function conceptPath(path: string, lang: Lang): string {
  if (lang === "tr") return path;
  const parts = path.split("."), concept = parts.pop()!, section = parts.join(".");
  if (!Object.hasOwn(CONCEPT_NAMES, section)) return path.split(".").map((part) => CONCEPT_SECTIONS[part] ?? part).join(".");
  return [...parts.map((part) => CONCEPT_SECTIONS[part] ?? part), CONCEPT_NAMES[section]![concept] ?? concept].join(".");
}

/** Her yazımın asıl yolu. / The canonical path of every spelling. */
const PATHS = new Map(Object.entries(CONCEPT_NAMES).flatMap(([section, names]) => Object.keys(names).flatMap((name) => {
  const path = `${section}.${name}`;
  return [[folded(path), path], [folded(conceptPath(path, "en")), path]] as const;
})));

/** `frontend.component.menu` ya da `onyuz.bilesen.menü`: asıl yol; kavram yoksa tanımsız. / The canonical path, undefined when there is no such concept. */
export const canonicalConceptPath = (path: string): string | undefined => PATHS.get(folded(path));

/** Tek bir sözcüğün iki dildeki kavramları; `düğme`, `button` ve `tabs` gibi çoğullar da bulunur; `parts` adın bir parçasıyla da arar. / The concepts for one word in either language, also in the plural; `parts` also finds a part of a name. */
export function conceptsNamed(word: string, parts = false): string[] {
  const same = (text: string): string => folded(text).replace(/[\s_-]+/gu, ""), asked = same(word);
  const singular = /[^s]s$/u.test(asked) ? [asked, asked.slice(0, -1)] : [asked];
  const all = [...new Set(PATHS.values())], names = (path: string): string[] => [path.split(".").at(-1)!, conceptPath(path, "en").split(".").at(-1)!];
  const exact = all.filter((path) => names(path).some((name) => singular.includes(same(name))));
  return exact.length || !parts ? exact : all.filter((path) => names(path).some((name) => folded(name).split("-").some((part) => singular.includes(part))));
}
