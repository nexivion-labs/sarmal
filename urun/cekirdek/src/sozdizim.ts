// ═══════════════════════════════════════════════════════════════════════════
// sozdizim.ts — Söz Dizim Ağacı (AST) tipleri
//
//   Ayrıştırıcının ürettiği ağacın biçimi. Yalnız tip tanımı içerir
//   (çalışma-zamanı kodu yok → import type ile çekilir, sıfır ayak izi).
//
//   Bir .sar dosyası = bildirimler dizisi. Her bildirim bir Düğüm:
//     • widget      → Tip(params){ gövde }         (DIL-1.3)
//     • çağır       → çağır KOD                     (DIL-1.4)
//     • tipTanım    → Tip Ad(params){ ne: ... }     (TIP-1)
//     • kuralTanım  → Kural ad(params){ ... }        (DIL-3)
//
//   İKİ DİL: ağaçtaki `ad` ve `metin` her zaman asıl Türkçe sözcüktür. Dosyada
//   başka bir yazım duruyorsa (İngilizce ya da emoji) o yazım `written` alanında
//   yaşar. Uzunluk ve aralık `writtenForm(x)` ile ölçülür (vocabulary.ts).
//   TWO LANGUAGES: `ad` and `metin` are always the canonical Turkish word. Another
//   spelling in the file is kept in `written`; measure with `writtenForm(x)`.
// ═══════════════════════════════════════════════════════════════════════════

export type DugumTuru = "widget" | "çağır" | "tipTanım" | "kuralTanım";

/** Harita (map) değerindeki bir anahtar→değer çifti. */
export interface HaritaCifti {
  ad: string;
  /** Dosyada yazan sözcük; yalnız `ad` ile farklıysa dolar. / The word in the file, only when it differs from `ad`. */
  written?: string;
  deger: Deger;
  satir: number;
  sutun: number;
}

/** Bir parametre değeri (DIL-1.3 ifade dili). */
export interface Deger {
  tur: "metin" | "kod" | "liste" | "sayı" | "widget" | "harita"
     | "anahtar"   // #küme.ad — i18n sözlük anahtarı (DIL-1.3)
     | "erişim"    // kullanıcı.ad — nokta-erişimi (DIL-1.3)
     | "ifade";    // sol İŞLEM sağ — aritmetik/karşılaştırma/mantık (DIL-1.3)
  /** metin/kod/sayı için ham içerik; anahtar/erişim için noktalı yol. */
  metin?: string;
  /** Dosyada yazan sözcük; yalnız `metin` ile farklıysa dolar. / The word in the file, only when it differs from `metin`. */
  written?: string;
  /** liste için öğeler. */
  ogeler?: Deger[];
  /** widget değeri için düğüm (örn. `yasa: Yasa(...)`). */
  dugum?: Dugum;
  /** harita değeri için çiftler (örn. `raflar: { ÖZ: "oz/" }`). */
  ciftler?: HaritaCifti[];
  /** ifade için: işlem (+ - * / % == != < <= > >= ve veya değil). */
  islem?: string;
  /** ifade için: sol işlenen (tekli `değil`de yok). */
  sol?: Deger;
  /** ifade için: sağ işlenen. */
  sag?: Deger;
  satir: number;
  sutun: number;
}

/** Adlandırılmış parametre: `ad: değer` (DIL-1.2). */
export interface Param {
  ad: string;
  /** Dosyada yazan sözcük; yalnız `ad` ile farklıysa dolar. / The word in the file, only when it differs from `ad`. */
  written?: string;
  deger: Deger;
  satir: number;
  sutun: number;
}

/** Ağaçtaki bir düğüm (widget bildirimi / çağır / tip-kural tanımı). */
export interface Dugum {
  tur: DugumTuru;
  /** widget tip adı · çağrılan KOD · tanımlanan tip/kural adı. */
  ad: string;
  /** Dosyada yazan sözcük; yalnız `ad` ile farklıysa dolar. / The word in the file, only when it differs from `ad`. */
  written?: string;
  /** `çağır` · `Tip` · `Kural` sözcüğünün dosyadaki yazımı, yalnız farklıysa. / The keyword as written, only when it differs. */
  writtenKeyword?: string;
  /** (...) içindeki adlandırılmış parametreler (kenarlar dahil). */
  parametreler: Param[];
  /** gövde {...} içindeki `ad: değer` özellikleri (örn. tipTanım'da ne:). */
  ozellikler: Param[];
  /** gövde {...} içindeki alt-widget'lar (containment). */
  cocuklar: Dugum[];
  /** /// belge-yorumu (DIL-2.2): düğümün insan/ajan anlatısı — markdown serbest. */
  belge?: string;
  satir: number;
  sutun: number;
}

/** Bir .sar dosyasının tümü. */
export interface Program {
  bildirimler: Dugum[];
  /** Altında widget olmayan /// blokları (DIL-2.1) — Denetçi `sahipsiz-belge` uyarır. */
  sahipsizBelgeler?: { satir: number; sutun: number }[];
  /** Dosyanın dili: tanınan sözcüklerin çoğunluğu; eşitlikte ya da oy yoksa tanımsız. / Language of the file: majority of the known words. */
  language?: "tr" | "en";
  /** Dile özgü yazılan sözcük sayısı; iki dilde aynı olan sayılmaz. / Words written in each language; a word equal in both is not counted. */
  votes?: { tr: number; en: number };
}
