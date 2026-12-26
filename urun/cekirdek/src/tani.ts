// ═══════════════════════════════════════════════════════════════════════════
// tani.ts — Tanı (drift diagnostic)
//
//   Doğrulayıcının ürettiği bulgu. Türkçe, konumlu, öneri taşıyabilir.
//   Düzey renkleri (SNF-0 driftRozetleri): hata #EF4444 · uyarı #FF8C42 · bilgi #4D9FFF
// ═══════════════════════════════════════════════════════════════════════════

export type Duzey = "hata" | "uyarı" | "bilgi";

/** Tanının okuma yüzünde seçilebilen metin çifti; kimlik ve konum çevrilmez. */
export interface TaniDilMetni {
  mesaj: string;
  oneri?: string;
  /** Kırpılmamış gövdeyle kurulmuş ikiz cümle — açıklaması `Tani.tamMesaj` alanındadır. */
  tamMesaj?: string;
}

export interface Tani {
  duzey: Duzey;
  /** drift kodu — örn. "bilinmeyen-tip" · "izinsiz-sarma". */
  kod: string;
  /** Türkçe, sade açıklama. */
  mesaj: string;
  satir: number;
  sutun: number;
  /** düzeltme önerisi (öneri motoru). */
  oneri?: string;
  /**
   * Aynı olgunun paralel okuma yüzleri. Motor varsayılan Türkçe yüzü üretse de
   * eklenti bu hanelerden etkin dili seçebilir; .sar kaynağına dokunulmaz.
   */
  dilMetinleri?: Readonly<{ tr: TaniDilMetni; en: TaniDilMetni }>;
  /**
   * ÖZET SATIRININ DÜRÜSTLÜK ALANI — bu satırın KAÇ bulguyu temsil ettiği.
   * Gösterim katmanı bir tanı selini tek satıra indirdiğinde saklanan bulgular
   * yok olmaz; satır onların YERİNE geçer ve kaçının yerine geçtiğini burada
   * söyler. Böylece akışı okuyan tek bir sayaç, satırları değil GERÇEK bulguları
   * toplayabilir: bir satırın ağırlığı `ozetlenen ?? 1` kadardır. Alan yoksa
   * satır yalnız kendini temsil eder.
   */
  ozetlenen?: number;
  /**
   * AYNI OLGUNUN KIRPILMAMIŞ CÜMLESİ (VIT-GRAF-A18).
   *
   * Bir tanı, düğümün gövdesini mesajına gömerken onu kısaltmak zorundadır:
   * komut satırının bir satırı ve ağacın bir etiketi sınırlıdır ve oraya sığmayan
   * cümle okunmaz hâle gelir. Buna karşılık ipucu penceresi kaydın TAMAMINI
   * taşımak üzere açılır; pencere de kısaltılmışı gösterirse fareyi getirmenin
   * hiçbir kazancı kalmaz (Founder canlı bulgusu · 2026-08-16).
   *
   * Bu alan bu yüzden vardır ve `mesaj` alanına DOKUNMAZ: `mesaj` kırpılmış hâlini
   * korur, dolayısıyla komut satırı çıktısının bilgi içeriği değişmez; `tamMesaj`
   * ise aynı cümlenin kırpılmamış gövdeyle kurulmuş ikizidir ve yalnız pencere
   * gibi yeri geniş olan yüzeyler onu okur. Alan isteğe bağlıdır: taşımayan tanı
   * eskisi gibi çalışır ve yüzey kısa cümleye düşer.
   */
  tamMesaj?: string;
  /**
   * BULGUNUN ANLATTIĞI DOSYA (EKL-F6-A10). Kaydın yazıldığı dosyadan başka bir
   * dosyayı konu alan bulgunun hedefidir ve kaydın yazıldığı dosyanın klasörüne
   * göreli, eğik çizgili bir yol olarak taşınır.
   *
   * Bazı bulgular okunmayan bir dosyayı anlatır ve bu yüzden o dosyaya değil giriş
   * dosyasına yazılır: mühürlü dosya hiçbir yüzeyin tarama evrenine girmez, bulgu
   * oraya yazılsaydı panel onu hiç yayımlayamazdı. Kayıt giriş dosyasında kalır ve
   * sayım değişmez; bu alan yalnız kullanıcının kayda tıkladığında hangi dosyaya
   * gideceğini söyler. Founder 2026-09-12 tarihinde sonra mühürlü bir bulguya
   * tıkladığında mühürlü dosyanın değil anadizinin açıldığını göstermiştir, çünkü
   * bu alan yoktu ve yüzey kaydı yazıldığı dosyaya bağlıyordu. Alan isteğe
   * bağlıdır: taşımayan tanı eskisi gibi kendi konumuna gider.
   *
   * MGZ-A06 alanı giriş dosyasına sıfır konumla yazılan iki bulguya daha verdi:
   * geçersiz-dosya-adı adı kusurlu dosyayı, beyansız-yapı ise ilansız klasörü
   * anlatır. Klasör hedefi eğik çizgiyle biter ve yüzeyler hedefin cinsini bu
   * işaretten okur. Komut satırı konumsuz bulguda konum yerine bu hedefi basar.
   */
  hedefDosya?: string;
  /**
   * İletide geçen ve ad olmayan kullanıcı sözleri: bir `ne` cümlesi, bir yol. Adlar dosyanın diline çevrilirken bu
   * parçalara dokunulmaz (message-names.ts). Yalnız içinde dilin bir adı geçiyorsa yazılır; bağlanan tanıda yoktur.
   * Words of the user inside the message, not names: a sentence, a path. They stay untouched when the names get the
   * file's language. Present only when they contain a name of the language, and gone once the finding is attached.
   */
  fileWords?: readonly string[];
  /**
   * İletide yan yana sayılan adlar: asıl yazımları ve İngilizceleri. Aynı değerin karşılığı alanına göre değişir
   * (`görünürlük: açık` = `public`, `durum: açık` = `open`), bu yüzden karşılık alanı bilen üreticide seçilir.
   * Names listed in the message, canonical and English. A value depends on its field, so the pair is made where the field is known.
   */
  fileNames?: ReadonlyArray<readonly [string, string]>;
}
