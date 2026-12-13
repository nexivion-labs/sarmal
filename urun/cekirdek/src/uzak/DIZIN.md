# Sarmal uzak MCP sunucusu — Connectors dizini başvuru malzemesi

> 🚧 **Taslak.** Bu dosya Anthropic'in Connectors dizinine yapılacak başvurunun
> malzemesini toplar. Başvurunun kendisi kurucunundur: bu dosya hiçbir form
> göndermez, hiçbir şartı kabul etmez ve hesap açmaz. Uzak sunucu 2026-12-12
> tarihinde ilk kez yayımlandı, fakat aşağıdaki bütün ölçümler yerel denemede
> alındı. Yayımlanmış adres bu açık depoya yazılmaz.

Kurulum ve bağlanma adımları [OKU.md](OKU.md) dosyasındadır. Gizlilik metni kök
dizindeki `PRIVACY.md` dosyasının *Uzak MCP sunucusu* bölümündedir.

## Kısa tanım

Sarmal, bir projenin klasör yapısını, kurallarını ve iş planını bildirimsel
`.sar` dosyalarında tutan açık kaynak bir dildir. Uzak sunucu, Sarmal'ın tip
kanonunu, kurallarını ve açık `nexivion-labs/sarmal` deposunun önceden üretilmiş
indeksini salt okunur sunar. Ayrıca kullanıcının gönderdiği `.sar` metnini
denetler, biçimlendirir ve başka yüzlere yansıtır.

## Kullanmadan önce gerekenler

- Hesap gerekmez; yayındaki yapılandırma (`ERISIM_KIPI: acik`) anahtarsız istek kabul eder.
- Anahtarsız istekler iki sınırla tutulacak biçimde ayarlıdır:
  IP başına dakikada 10 istek ve bütün anahtarsız isteklere birlikte dakikada 50 istek.
  `wrangler.jsonc` açıklamasına göre ikisi de Cloudflare konumu başına sayılır;
  bu **doğrulanmadı**. Canlıdaki iki ölçüm birbirini tutmuyor: ilkinde 41
  isteğin hepsi 200 aldı, sonraki yayının duman sınamasında 23. ek istek 429
  aldı. Sınır işliyor, fakat dakikada 10 değerinden gevşek sayıyor.
- Sunucu yalnız açık depoyu okur. Kullanıcının kendi deposunu okumaz.

## Araçlar

`tools/list` cevabından okundu (yerel Node kabuğu, ölçüm aşağıda). 15 aracın
14'ü `readOnlyHint: true` taşır. `iskelet` aracı `readOnlyHint: false` ve
`destructiveHint: false` taşır; uzak kipte bu araç önceden üretilmiş cevaptan
döner ve diske yazmaz, bu yüzden açıklamasının uzak kipte `readOnlyHint: true`
olması gerekip gerekmediği **açık sorudur**.

| Araç | Başlık (`title`) | Salt okunur |
|---|---|---|
| `sef` | Adım brifingi üret | evet |
| `ogret` | Sarmal'ı öğret | evet |
| `kavram` | Kavram sorgula | evet |
| `karne` | Etmen karnesini oku | evet |
| `basla` | Doğuş rehberi ve şablon iste | evet |
| `graf` | Proje grafını oku | evet |
| `gezin` | Tanıma ve atıflara git | evet |
| `denetle` | Tek .sar kaynağını denetle | evet |
| `kurallar` | Kanon kurallarını oku | evet |
| `siniflama` | Tip kanonunu oku | evet |
| `iskelet` | İlan edilen iskeleti üret | hayır (açık soru) |
| `etki` | Etki analizini oku | evet |
| `bul` | Düğüm metninde ara | evet |
| `bicimle` | Kaynağı biçimlendir | evet |
| `prizma` | Kaynağı başka yüze yansıt | evet |

## Örnek komutlar

Üç komut da sunucuya gerçekten gönderildi; çıktılar uydurulmadı ve aşağıda
cevabın baş kısmı olduğu gibi duruyor. Her cevabın tamamının SHA-256 özeti
yanında yazılıdır.

**Nasıl ölçüldü.** Ölçüm 2026-12-12 tarihinde, yerel Node kabuğunda alındı.
Ölçülen ağaç, uzak sunucunun yayımlandığı `8fabdff` ana dal işlemesinin ağacıyla
birebir aynıdır. İndeks `node src/uzak/indeks-uret.ts --yerel-deneme` ile
üretildi (459 dosya, 173 saniye). Sunucu `ERISIM_KIPI=acik node
src/uzak/sunucu.ts` ile açıldı. Her komutun çağıracağı araç, `curl` ile tek bir
JSON-RPC `tools/call` isteği olarak gönderildi; 1., 2. ve 3. komutun `id`
değeri sırasıyla 1, 2 ve 3'tür. SHA-256 özeti bu `id` değerini de taşıyan
yanıtın tamamınındır, bu yüzden aynı özeti almak için çağrıyı aynı `id` ile
göndermek gerekir. Süreler `curl` aracının
`time_total` değeridir ve tek ölçümdür.

Şunlar **doğrulanmadı**: komutlar Claude üzerinden koşulmadı, bu yüzden Claude'un
her komut için tabloda yazan aracı seçeceği doğrulanmadı. Cloudflare Workers
üzerindeki davranış ve süre de ölçülmedi. `gezin` cevabındaki sayılar deponun o
anki hâline bağlıdır ve depo değiştikçe değişir.

### 1. Bir tipin alanlarını sormak

- **Komut (TR):** "Sarmal'da bir Adım düğümünün hangi alanları zorunlu, hangileri isteğe bağlı?"
- **Prompt (EN):** "In Sarmal, which fields of an Adım (step) node are required and which are optional?"
- **Gönderilen çağrı:** `siniflama { "tip": "Adım" }`
- **Ölçüm:** HTTP 200 · `isError: false` · 5481 bayt · 4,9 ms · SHA-256 `44226f822f27bbf1100df5c3ab01705497cacf4518e20dcc17ad7d2e138c9776`
- **Cevabın başı (71 satırın ilk 12 satırı):**

```text
── 🗂️ Adım (aile: plan) ──
ne: yaprak — en küçük iş birimidir ve koni alanlarını taşır (görev · referans · kabul · dokunulmaz · bağımlı · sınır); bağımlılık MEKANİKTİR, yalnız bağımlı: [KOD] kenarıyla yazılır
çapraz roller (TIP-1.16): plan — tip ana ailesinde kalır, bu rol sorgularında da bulunur
şema: {
  "zorunlu": [
    "kod"
  ],
  "birindenBiri": [
    [
      "ne",
      "ad"
    ]
  ],
```

### 2. Bir planı denetletmek

- **Komut (TR):** "Şu .sar planını denetle ve hataları nasıl düzelteceğimi söyle:" ve ardından aşağıdaki metin.
- **Prompt (EN):** "Check this .sar plan and tell me how to fix its errors:" followed by the text below.
- **Gönderilen çağrı:** `denetle { "kaynak": <aşağıdaki metin> }`
- **Ölçüm:** HTTP 200 · `isError: false` · 9025 bayt · 14,8 ms · SHA-256 `884939a4e412bf8cc85a089a26ba613809e6745bbcc3d42518e4849551ff5048`

Gönderilen metin, bağımlılığı yazılmamış bir Adım ile anlatı belgesi olmayan bir
Blok'u bilerek taşır:

```sar
Faz( kod: FAZ-DENEME, ad: "deneme", ne: "🌀 Deneme dönemi" ) {
  Blok( kod: BLK-DENEME, ad: "deneme", ne: "🪵 Deneme dilimi" ) {
    Katman( kod: KAT-DENEME, ad: "onyuz", ne: "🌿 Önyüz" ) {
      AltKatman( kod: ALT-DENEME, ad: "kodlama", departman: kodlama, ne: "☘️ Kodlama" ) {
        Adım( kod: ADM-DENEME-01, durum: geliştirmede,
          ne: "🍃 Giriş ekranını kurmak" ) {
          görev: "Giriş ekranını yaz"
        }
      }
    }
  }
}
```

Cevabın başı (14 satırın ilk 5 satırı):

```text
── DENETİM (1 hata · 2 uyarı) ──
⚠ 2:3 [eksik-alan] "Blok" (BLK-DENEME) zorunlu alan eksik: anlatı belgesi (-->| ## Amaç · ## Kapsam · ## Sonuç |<--).
   ↳ Blok için bu alanlar zorunludur.
✖ 5:9 [bağımlılık-beyansız] "Adım" (ADM-DENEME-01) Bu Adım geliştirmede ama neye bağımlı olduğu yazılmamış — bağımlılık bilinmezse iş yanlış sırada koşulabilir.
   ↳ bağımlı: [KOD] yaz. Bu iş gerçekten hiçbir şeye bağımlı değilse bunu da açıkça söyle: bağımlı: [] — sessiz bırakmak yasaktır, bilinçli bağımsızlık beyan edilir.
```

### 3. Bir düğümün tanımını ve atıflarını bulmak

- **Komut (TR):** "Sarmal deposunda PRJ-SARMAL düğümü nerede tanımlı ve ona kimler atıf veriyor?"
- **Prompt (EN):** "In the Sarmal repository, where is the PRJ-SARMAL node defined and what refers to it?"
- **Gönderilen çağrı:** `gezin { "kod": "PRJ-SARMAL" }`
- **Ölçüm:** HTTP 200 · `isError: false` · 2995 bayt · 2,5 ms · SHA-256 `124e0bfd2dae32f2688612414a88be171afc3926f844ac0e6631d5238e64726c`
- **Cevabın başı (45 satırın ilk 9 satırı):**

```text
── 🗂️ PRJ-SARMAL (523 dosya tarandı) ──

TANIM (1):
  nexivion-labs/sarmal/sarmal_anadizin.sar:39:13  [Proje · Sarmal] · 🧭 sarmal

BAĞLAM KARTI:
  çocuklar (7): Teknoloji TEK-SARMAL-TS · Kitaplık KTP-URUN · Kitaplık KTP-YASA · Kitaplık KTP-OZ · Kitaplık KTP-IS · Kitaplık KTP-OGRETI · Kitaplık KTP-KANCA
  ne: 🧭 Sarmal açık deposu — dil, motor ve eklentinin Nexivion Labs çatısındaki açık kaynak evi

ATIFLAR — gelen (35):
```

## Destek

> 📝 **YER TUTUCU — kurucu doldurur.** Dizin bir destek iletişimi ister. Açık
> depoya alan adı ya da e-posta adresi yazılmaz. Güvenlik bildirimleri için
> kanal `SECURITY.md` dosyasındaki GitHub özel bildirim kanalıdır.

## Sınama hesabı

Sunucu hesap kullanmadığı için sınama hesabı yoktur. İnceleyicinin sunucu
adresini anahtarsız özel bağlayıcı olarak eklemesi yeterlidir; adımlar
[OKU.md](OKU.md) dosyasının *Bağlanma rehberi* bölümündedir. Adres bu açık
depoya yazılmaz; kurucu onu başvuru formuna kendisi girer.

## Henüz eksik olanlar

- Canlı sunucudaki hız sınırının neden gevşek ve tutarsız saydığının anlaşılması.
- IP başına sınırın claude.ai kullanıcılarına etkisi. Anthropic'in belgesine
  göre claude.ai bağlayıcıları Anthropic'in altyapısından bağlanır; bu yüzden
  claude.ai üzerinden gelen bütün kullanıcılar aynı çıkış adreslerinden
  sayılabilir. Canlıda ölçülmedi.
- Simge (icon).
- Destek iletişimi (yukarıdaki yer tutucu).
- `PRIVACY.md` içindeki KVKK bölümlerinin hukuk incelemesi.
- `PRIVACY.md` içindeki **doğrulanmadı** işaretli ifadelerin yayından sonra
  canlı sunucuda ölçülmesi.
- `iskelet` aracının uzak kipteki `readOnlyHint` değeri (yukarıdaki açık soru).
