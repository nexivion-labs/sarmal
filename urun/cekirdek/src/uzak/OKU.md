# Sarmal uzak MCP sunucusu

Bu klasör Sarmal MCP sunucusunu yerel diske bağlı kalmadan sunar. Sunucu
Cloudflare Workers'ın ücretsiz planında çalışır ve Claude'a özel bağlayıcı
(custom connector) olarak eklenir. Böylece web, mobil uygulama ve terminaldeki
Claude aynı Sarmal araçlarını kullanır. Yalnız açık `nexivion-labs/sarmal`
deposunu salt okunur sunar.

## Nasıl çalışır

- **İndeks:** Workers ücretsiz planı istek başına 10 ms CPU tanır; motoru her
  istekte tüm depo üzerinde koşturmak buna sığmaz. Bu yüzden depoya bağlı
  araçların (`gezin` · `etki` · `sef` · `graf` · `karne` · `iskelet` · `bul` ·
  `denetle { yol }`) cevapları GitHub Actions'ta önceden üretilir
  (`indeks-uret.ts`). Cevaplar motorun yerelde vereceği metnin birebir aynısıdır
  ve 64 kovaya bölünmüş JSON dosyalarında durur; bir istek yalnız ilgili kovayı
  açar. Her cevabın sonunda indeksin hangi işlemeden üretildiği yazar.
- **Canlı araçlar:** depoya bakmayan araçlar (`kurallar` · `siniflama` · `ogret`
  · `kavram` · `basla` · `bicimle` · `prizma` · `denetle { kaynak }`) motorla
  canlı koşar ve paketteki kanon kopyasını okur.
- **Dil:** cevabın dili sırayla çağrının `lang` girdisinden (`tr` ya da `en`),
  isteğin `Accept-Language` başlığından ve sunucunun `SARMAL_DIL` ayarından
  okunur; hiçbiri yoksa Türkçedir. İndeks her cevabı iki dilde taşır: Türkçesi
  eski yerinde, İngilizcesi `en/` altındadır. `graf { kok }` ile arama tablosu
  cümle taşımadığı için bir kez yazılır. Dosyadaki adlar ve cümleler çevrilmez.
- **Kabuklar:** `isleyici.ts` platformdan bağımsız çekirdektir. `worker.ts`
  onu Workers'ta, `sunucu.ts` aynı paketle Node'da çalıştırır (yerel deneme ve
  sınama için).
- **Salt okunur:** `durum-guncelle` ve `dogus` dosya yazdığı, `denetle-proje`
  alt süreç açtığı için sunulmaz. 18 aracın 15'i uzakta açıktır. `dizin` alanı
  verilmez ya da `nexivion-labs/sarmal` verilir.
- **Kimlik:** ilk sürüm anahtarsızdır (`ERISIM_KIPI: "acik"`, `wrangler.jsonc`).
  Anahtarsız istek kabul edilir ve iki sınırla tutulur: her Cloudflare
  konumunda IP başına (IPv6'da /64 bloğu başına) dakikada 10 istek ve bütün
  anahtarsız isteklere birlikte dakikada 50 istek. Aşan istek gövdesi okunmadan
  **429** alır. Anahtar isteğe bağlıdır; `Authorization: Bearer <anahtar>`
  başlığıyla gelen geçerli anahtar sınırlara takılmaz. Yanlış anahtar da sınıra
  sayılır ve **403** alır. Toplu JSON-RPC isteği en çok 10 mesaj taşır. `ERISIM_KIPI: "anahtarli"` her isteği
  anahtara bağlar. Bu iki kipte sunucu hiçbir zaman 401 dönmez ve
  `/.well-known/oauth-protected-resource` yayımlamaz, çünkü 401 Claude'u OAuth
  akışına sokar. Üçüncü kip `"oturumlu"` ileride hesabıyla giriş için hazırdır
  (aşağıda "Oturumlu kip"). Doğrulama `dogrulayici.ts` arayüzündedir: bugün tek bir sabit
  anahtar (`ERISIM_ANAHTARI`), ileride `DOGRULAMA_ADRESI` ayarıyla verilen bir dış
  doğrulama ucu (RFC 7662 biçiminde, yalnız https).

## Sınırlar

| Sınır | Ücretsiz plan | Bu sunucu |
|---|---|---|
| CPU | istek başına 10 ms | çoğu sorgu 2 ms altı; aşanlar aşağıdaki CPU ölçümünde |
| Başlangıç | 1 sn | ~40 ms (`wrangler check startup`) |
| Günlük istek | 100.000 | — |
| Paket boyutu | 64 MiB | ~39 MB, 716 dosya |
| İstek gövdesi | — | 256 KB; aşan 413 alır |
| Anahtarsız istek | — | IP (IPv6'da /64) başına dakikada 10, konum başına toplam 50; aşan 429 alır |
| Toplu istek | — | en çok 10 mesaj; fazlası 400 alır |

### Hız sınırı nasıl sayılır

Sınır iki temel katmandan oluşur. `SINIR_SAYACI` bağı açılırsa iki katman daha
eklenir; bu bağ bugün kapalıdır. İstek kurulu katmanların hepsini birlikte
geçmelidir:

1. **Yalıtım sayacı:** her worker yalıtımı kendi belleğinde kesin sayar. Aynı
   yalıtıma düşen ani istek yığını 11. istekte 429 alır. Pencere kayandır:
   herhangi bir 60 saniyede en çok 10 istek geçer, reddedilen istek sayılmaz ve
   sınırı dolmuş sayaç bellek dolsa da pencere bitmeden silinmez.
2. **Cloudflare bağı** (`HIZ_SINIRI`, `KURESEL_SINIR`): yalıtımlar ve
   makineler arasında, konum başına sayar. Cloudflare bu sayacı her makinede
   yerel önbellekte tutar ve arka planda gecikmeli eşler; belgesi bağı
   "izin verici, sonunda tutarlı, kesin sayım için değil" diye tanımlar.

Bağın kendisi hata verirse istek 500 almaz: karar yalıtım sayacına kalır ve
hata yalıtım başına bir kez günlüğe yazılır. Doğrulama dış uca gidiyorsa
(`DOGRULAMA_ADRESI`), IP sınırını aşan adres bir dakika boyunca doğrulamaya
sokulmadan 429 alır (yalıtım sayacı doluysa da doğrulamaya gidilmez); böylece sınıra takılan kaynak dış uca istek attıramaz.

**claude.ai adresleri:** claude.ai bağlayıcıları Anthropic'in paylaşılan
çıkış adreslerinden gelir (`ANTHROPIC_CIKIS_ARALIKLARI`, kaynak:
https://platform.claude.com/docs/en/api/ip-addresses). Bu adreslerden gelen
istek IP sınırına ve genel ortak sınıra sayılmaz; kendi ortak kovasına sayılır
(**claude.ai kovası**, dakikada `ANTHROPIC_SINIRI` = 200). IP sınırında tek bir
yoğun sohbet o konumdaki bütün claude.ai kullanıcılarını 429'a kilitlerdi; genel
kovada ise Anthropic hesabı olan tek bir kullanıcı claude.ai dışındaki herkesi de
düşürebilirdi. Ayrı kova bu iki trafiği birbirinden yalıtır. Kova bütün claude.ai
kullanıcılarınca paylaşılır, bu yüzden genel kovadan büyüktür. Bu bir erişim
denetimi değildir: adresler bütün Anthropic müşterilerince paylaşılır, kimliği
`ERISIM_KIPI` denetler. Anthropic aralıkları değiştirirse sabit güncellenmelidir.

claude.ai kovası iki katmanda sayılır: yalıtım sayacı (dakikada 200) ve bağ.
Kendi bağı (`ANTHROPIC_SINIRI`, dakikada 200) `wrangler.jsonc`'de **bugün
yoktur**; yeni bir bağdır ve Founder kararıyla eklenir. O bağ yokken kova
`KURESEL_SINIR` bağına `anthropic` anahtarıyla sorulur: genel kovadan yine
ayrıdır, fakat yalıtımlar arası tavanı o bağın sınırıdır (dakikada 50).

Günlük tavan açılırsa claude.ai trafiği de sayılır ve kendi günlük kovasını
kullanır (`GUNLUK_TAVAN_ANTHROPIC`, aşağıda "Günlük tavan").

**Ortak sınır kota koruması değildir, CPU korumasıdır.** Yalıtım sayacı yalıtım
başına, bağ konum başına ve gecikmeli sayar; 429 alan istek de worker'a ulaştığı
için Cloudflare'in günlük istek kotasından düşer. Günlük kotayı korumanın kalıcı
yolu aşağıdaki WAF kuralıdır: kurala takılan istek worker'a hiç ulaşmaz.

İlk yayının duman sınamasında (2026-12-12) bağlar takılıyken tek adresten
art arda 40 ek istek on saniyede geçti: her `curl` yeni bağlantı açtığı için
istekler konumdaki farklı makinelere dağıldı ve bağ henüz eşlenmemişti.
Yalıtım sayacı bağlantısını açık tutan istemcileri (MCP istemcileri böyledir)
keser, fakat her isteğe yeni bağlantı açan bir istemci farklı yalıtımlara
dağılabilir. Bu açığı, bugün kapalı duran üçüncü katman kapatır:

3. **Kesin sayaç** (`SINIR_SAYACI`, `sayac-nesnesi.ts`): her IP ya da IPv6 /64
   bloğu için tek bir Durable Object sayar. Cloudflare ada bağlı nesneyi tek bir
   yerde çalıştırır ve ona gelen istekleri sırayla işler; bu yüzden sayım
   yalıtımlardan ve konumlardan bağımsız olarak kesindir ve her isteğe yeni
   bağlantı açan istemci de 11. istekte 429 alır. Pencere kayan penceredir ve
   `Retry-After` gerçek bekleme süresini söyler. Yalnız kabul edilen istek
   nesnenin deposuna yazılır.

Sıra şudur: IP yalıtım sayacı → `HIZ_SINIRI` bağı → ortak yalıtım sayacı →
`KURESEL_SINIR` bağı → kesin sayaç → günlük tavan. Kesin sayaç dakikalık
sınırlardan sonra sorulur: dakikalık sınıra takılan istek nesneye hiç gitmez, bu
yüzden nesne kullanımı geçen trafikle sınırlıdır. Dakikalık ortak sınır nesneye
sorulmaz, çünkü onu yalıtım sayacı ve bağ zaten sayar. Günlük tavan ise tek bir
ortak nesnedir ve açık kipte bütün sınırları geçen her anahtarsız istek ona
sorulur: bu nesne o trafik için tek sıradır. Belgedeki nesne başına saniyede
1.000 isteklik yumuşak sınır, ortak sınırın izin verdiği hızın çok üstündedir;
gecikme ölçülmedi (doğrulanmadı). İki nesne sorgusu sırayla yapılır ve birlikte en çok
`SAYAC_ZAMAN_ASIMI_MS` (2 saniye) bekletir: süre biterse kalan sorgu atlanır.

4. **Günlük tavan** (aynı `SINIR_SAYACI` bağı, tek nesne, yalnız açık kip):
   bütün sınırları geçen anahtarsız istek UTC günü başına kendi kovasında
   sayılır. Tek bir istemci claude.ai kovasını gün boyu dolu tutsa bile ücretsiz
   planın günlük 100.000 worker isteğini kabul edilen isteklerle bitiremez; 429
   alan istekler için aşağıdaki "Sınırı" maddesi geçerlidir.

#### Günlük tavan

- **Neden:** dakikalık sınırlar günü korumaz. claude.ai kovası dakikada 200
  istek kabul eder; gün boyu dolu tutulursa bu günde 288.000 istektir ve
  ücretsiz planın günlük 100.000 isteğini tek bir kullanıcı bitirebilir.
- **Varsayılanlar:** genel kova günde 20.000 (`GUNLUK_TAVAN`), claude.ai kovası
  günde 20.000 (`GUNLUK_TAVAN_ANTHROPIC`) kabul eder; ikisi birlikte günlük
  payın %40'ıdır. Kalan pay anahtarlı istekler, 429 yanıtları ve duman sınaması
  içindir. İkisi `wrangler.jsonc` `vars` içinden değiştirilir; `"0"` o kovanın
  tavanını kapatır, geçersiz değer varsayılana düşer, üst sınır 1.000.000'dur.
- **Yalnız açık kipte sayılır:** anahtarlı ve oturumlu kipte anahtarsız istek
  zaten hizmet almaz; oturumlu kipte tavanın 429'u girişi başlatan 401'in yerine
  geçer ve kimse oturum açamazdı. Kesin IP sayacı ise üç kipte de çalışır
  (sınamalı).
- **Kovalar ayrıdır:** biri dolunca öteki etkilenmez; claude.ai kovası dolsa da
  genel trafik, genel kova dolsa da claude.ai trafiği geçer. Geçerli anahtarlı
  istek hiçbir kovaya ve IP payına sayılmaz (sınamalı).
- **IP başına günlük pay:** genel kovada tek bir IP (IPv6'da /64 bloğu) günde en
  çok 2.000 istek kabul alır (`GUNLUK_IP_PAYI`, `"0"` kapatır). Böylece tek bir
  adres genel kovanın onda birinden fazlasını alamaz. Pay IP nesnesinde tutulur;
  pay açıkken nesnenin temizlik alarmı ertesi 00:00 UTC'ye kurulur, bu yüzden
  adres başına yine tek alarm ve tek temizlik ödenir, depo da o gün sonuna kadar
  kalır (adres başına yaklaşık 12 KB). Payı dolan adres o gün yalıtımda bellekte
  tutulur ve nesneye yeniden sorulmaz.
- **Bilinen açıklar:** claude.ai kovasına IP payı uygulanamaz, çünkü o adresler
  bütün claude.ai kullanıcılarınca paylaşılır ve kimlik olmadan kullanıcılar
  ayırt edilemez: tek bir claude.ai kullanıcısı kovayı birkaç saatte doldurup
  bütün claude.ai kullanıcılarını 00:00 UTC'ye kadar 429'a düşürebilir. Bunu
  kapatan yol kullanıcı başına kimliktir: anahtar ya da bugün kapalı duran
  oturumlu kip. Ayrıca /64 bloklarını çeviren bir IPv6 istemcisi her blok için ayrı
  pay alır ve genel kovayı yine doldurabilir; o durumda kova günü kilitler,
  ücretsiz planın payını değil.
- **Yanıt:** kova dolunca istek 429 alır; `Retry-After` 00:00 UTC'ye kalan
  saniyedir. Yalıtım dolu kovayı o gün için bellekte tutar ve nesneye bir daha
  sormaz; böylece dolu günde 429'lar nesne payını tüketmez.
- **Sayım:** nesne kovaları bellekte sayar ve depoya her 50 kabulde bir, gün
  dönünce ve tavan dolunca yazar. Nesne bellekten atılırsa en çok 49 kabul
  eksik sayılabilir; bu, tavanı biraz aşmaya izin verir ama kilitlemez.
- **Bağ gerekir:** günlük tavan `SINIR_SAYACI` açıkken çalışır; bağ yorumdayken
  hiçbir şey değişmez. Nesne hata verirse ya da cevap vermezse istek geçer
  (sunucu kapanmaz) ve uyarı kesin sayaçla aynı satıra yazılır.
- **Sınırı:** 429 alan istek de worker'a ulaştığı için worker'ın günlük istek
  sayısından düşer; günlük tavan bir kullanıcının kabul edilen istekle günü
  bitirmesini engeller, fakat saldırgan bir istemcinin 429 alarak günü
  doldurmasını engellemez. Onu yalnız alan adındaki WAF kuralı durdurur (adım 8).

#### Kesin sayaç

- **Varsayılan olarak kapalıdır:** `wrangler.jsonc`'deki bağ ve göç satırları
  yorumdadır ve yayın hesapta yeni bir şey açmaz. Cloudflare ad alanını yalnız
  yapılandırmada ilan edilen sınıf için açar; koddaki dışa aktarım tek başına yok
  sayılır (belgeden 2026-12-26 okundu). Açmak için iki satırın yorumu kaldırılır
  ve bu, kurucunun kararıyla ayrı bir işlemede yapılır.
- **Ücretsiz planda:** Cloudflare'in fiyat ve sınır sayfaları (2026-12-12 okundu)
  Workers Free planı için SQLite tabanlı Durable Object paylarını listeler; bu
  yüzden göç `new_sqlite_classes` ile yazılmıştır. Günlük pay 100.000 nesne
  isteği, 13.000 GB-s süre, 5 milyon satır okuması, 100.000 satır yazımı ve
  toplam 5 GB depodur. Pay 00:00 UTC'de sıfırlanır; aşılınca nesne işlemleri hata
  verebilir. Planın canlı hesapta gerçekten açıldığı denenmedi (doğrulanmadı).
- **Bedel hesabı (varsayılan tavanlarla, en kötü gün):** dakikalık sınırları
  geçen her anahtarsız istek günlük nesneye bir istek atar; genel kovadakiler
  buna ek olarak kendi IP nesnesine bir istek atar. Kabul edilen IP isteği bir
  satır yazar; bir dakikalık pencerede istek atan her adres ayrıca bir alarm
  çağrısı (nesne isteği), bir `setAlarm` ve bir `deleteAll` yazımı ödetir.
  Günlük nesne her 50 kabulde bir yazar. İki kova da dolu bir günde bu en çok
  şöyledir: günlük nesneye yaklaşık 40.000 istek, IP nesnelerine 20.000 istek ve
  en çok 20.000 alarm çağrısı, yani **yaklaşık 80.000 nesne isteği** (pay
  100.000); yaklaşık 20.000 kayıt, 40.000 alarm ve temizlik yazımı ve 800 günlük
  yazım, yani **yaklaşık 61.000 satır yazımı** (pay 100.000). Tavan dolduktan sonra
  her yalıtım nesneye en çok bir kez daha sorar. Süre bedeli küçüktür, çünkü
  boşta bekleyen nesne süre ödemez; depo birkaç KB'dir. Bu bir hesaptır, canlı
  hesapta ölçülmedi (doğrulanmadı). Hesap açık kip içindir: öteki iki kipte
  günlük tavan sayılmadığı için nesne payını yalnız dakikalık sınırlar tutar.
  Tavan yükseltilirse nesne payı da aynı
  oranda artar: öteki kova 20.000'de kalırken genel kovayı yaklaşık 26.000'in üstüne
  çıkarmak istek payını aşabilir. Pay dolarsa
  kesin katman ve günlük tavan kendiliğinden devreden çıkar ve istek öteki
  katmanlarla sayılır; asıl kota koruması alan adındaki WAF kuralıdır (aşağıda
  adım 8).
- **Depo temizliği:** nesne ilk kabulde penceresi kapanınca çalışacak tek bir
  alarm kurar. Alarm çalıştığında pencerede kabul kalmamışsa nesnenin bütün
  deposu `deleteAll` ile silinir; kalmışsa alarm en yeni kabulün penceresinin
  sonuna kurulur. Belgeye göre boş bir SQLite nesnesi bile yaklaşık 12 KB
  depo tutar ve bu, `deleteAll` çağrılana kadar kalır; temizlik olmasa depo
  sunucuya gelen farklı adres sayısıyla büyürdü. Bedeli, son pencerede istek
  atan her adres için bir alarm çağrısı (nesne isteği sayılır) ve birkaç satır
  yazımıdır (`setAlarm` bir satır yazımı sayılır). Alarmın eski tarz `fetch`
  sınıfında çalıştığı Cloudflare'de denenmedi (doğrulanmadı).
- **Açılınca ne değişir:** yorumu kaldırılmış bağla `wrangler deploy` hesapta
  yeni bir Durable Object ad alanı açar. Bu, Founder'ın onayını bekleyen bir
  karardır. Açmadan önce `PRIVACY.md`'nin saklama süresi cümlesi düzeltilir:
  sayaç her adresin kabul zamanlarını ve günlük sayısını nesnenin deposunda
  tutar. Cloudflare göç listesinin yerine `exports` alanını öneriyor; iki yol da
  destekleniyor, fakat `exports` ile yayımlanan worker göç listesine dönemez
  (belgeden 2026-12-26 okundu).
- **Gecikme:** nesne dünyada tek bir yerde durduğu için her anahtarsız istek
  oraya bir gidiş dönüş ekler; süresi ölçülmedi (doğrulanmadı).
- **Güvenli geri düşme:** bağ yoksa, nesne hata verirse, 2 saniyede cevap
  vermezse ya da günlük pay dolarsa istek yalıtım sayacı ve Cloudflare bağıyla
  karara bağlanır; sunucu kapanmaz. Bu durum yalıtım başına en çok on dakikada
  bir, aradaki cevapsız istek sayısıyla `kesin sayaç cevap vermedi` diye
  günlüğe yazılır; pay dolduğunda uyarı gün boyu görünür kalır.
- **Kaldırmak:** `durable_objects` bağını silip `migrations` listesine
  `{ "tag": "v2-sinir-sayaci-kaldir", "deleted_classes": ["SayacNesnesi"] }`
  eklemek gerekir; sınıfın dışa aktarımı bu göçten sonra kaldırılır. Nesnelerin
  deposu bu göçle silinir.

Konum genelinde kesin sınır için öteki yol **WAF hız sınırı kuralıdır**: sunucu
kendi alan adına bağlanınca kurulur (aşağıda adım 8) ve kurala takılan istek
worker'a hiç ulaşmaz. İki yol birbirini dışlamaz.

Worker açık ya da oturumlu kipte `HIZ_SINIRI` ya da `KURESEL_SINIR` bağını
bulamazsa günlüğe bir kez `hız sınırı bağı yok` yazar; isteğe bağlı
`SINIR_SAYACI` bu uyarıya girmez. Yayının bağları taşıyıp taşımadığı
Cloudflare gözleminden okunur. `wrangler deploy` çıktısı da bağları listeler.

Dışarıya istek atılmaz; GitHub anahtarı gerekmez. İndeks son yayının
işlemesini gösterir; depo değişince yeniden yayınlanmalıdır.

## CPU ölçümü

Her uzak araç için en ağır gerçekçi sorgu ölçüldü. **İlk** sütunu sorgunun
yeni bir yalıtımda ilk kez koştuğu istektir: o sorgunun kovası ilk kez
ayrıştırılır ve kod yolu ilk kez derlenir. **Sonra** sütunu aynı sorgunun
tekrarıdır. Değerler 5 taze sürecin ortancasıdır; aralık verilen yerde koşular
çöp toplamaya göre değişti.

| Araç | En ağır gerçekçi sorgu | İlk (ms) | Sonra (ms) | 10 ms |
|---|---|---|---|---|
| `gezin` | `kod: PNL-A31` (en büyük kova) | 1–7 | 0,2 | ✓ |
| `etki` | `kod: GOC-PROJEKOD-A02` (29 KB cevap) | 2–8 | 0,3 | ✓ |
| `sef` | `adim: PNL-A31` (18 KB cevap) | 2–9 | 0,3 | ✓ |
| `graf` | `kok` yok (özet) | 1 | 0,1 | ✓ |
| `graf` | `kok: PRJ-SARMAL` (973 düğüm, 1,25 MB cevap) | 20–47 | 15 | ✖ |
| `bul` | `metin: "a"` ve eşleşmeyen metin (tam tarama) | 2–9 | 1 | ✓ |
| `karne` · `iskelet` | argümansız | 1 | 0,1 | ✓ |
| `denetle` | `yol: is/plan/faz/5_eylul_lansman.sar` | 8–12 | 0,4 | sınırda |
| `denetle` | `yol: oz/kayit/hatirlaticilar.sar, agac: true` (530 KB cevap) | 15–33 | 7 | ✖ |
| `denetle` | `kaynak` 32 KB · 64 KB · 234 KB | 9–11 · 13–28 · 91–124 | 3 · 4–9 · 37 | 32 KB ✓, üstü ✖ |
| `bicimle` | `kaynak` 32 KB · 234 KB | 13–17 · 42–68 | 2–4 · 13 | ilk istekte ✖ |
| `prizma` | `kaynak` 234 KB, `yuz: md` / `json` | 60–90 | 15–28 | ✖ |
| `kurallar` | `kategori` yok (bölüm listesi) | 15–30 | 5 | ilk istekte ✖ |
| `kurallar` | `kategori: yas` | 1 | 0,6 | ✓ |
| `siniflama` · `ogret` | argümansız | 1 | 0,3 | ✓ |
| `kavram` | `kelime: kapsayıcı` | 7–11 | 0,2 | sınırda |
| `basla` | `tur: proje` | 1–9 | 0,4 | ✓ |

Ölçüm yerel makinede yapıldı (Node 22, wrangler'ın kullandığı esbuild
paketiyle, `process.cpuUsage`); Cloudflare'in işlemcisi farklıdır, gerçek
sayılar yayından sonra Workers gözleminde (observability) okunmalıdır.
Cloudflare her yalıtıma ara sıra sınırı aşma payı tanır; sınırı sürekli aşan
istek sonlandırılır.

Ölçüm sonrası yapılan: motor (`mcp.ts`) artık ilk istekte değil başlangıçta
yüklenir (`kip-ac.ts` + `worker.ts`) ve canlı araçlar küçük bir örnekle
başlangıçta bir kez ısıtılır. Bu değişiklikten önce her yalıtımın ilk isteği
motor yüklemesi için 45–50 ms ödüyordu. Başlangıç 28 ms'den 40 ms'ye çıktı; sınır
1 sn.

Aşan sorgular ve açık seçenekler:

- **Büyük `kaynak` ile canlı araçlar:** gövde sınırı 256 KB olduğu için bu
  sorgular mümkündür. Uzak kipte canlı araçların kaynağını 32 KB ile sınırlamak
  bunları sınıra sokar.
- **`graf { kok: PRJ-SARMAL }`:** cevabın kendisi 1,25 MB olduğu için tekrarı da
  15 ms sürüyordu. Uzak kipte `graf { kok }` artık sayfalanır: bir sayfanın düğüm
  metni en çok 64 KB'tır (`GRAF_SAYFA_BAYTI`, `indeks.ts`), kopuk uçlar ve özet her
  sayfada tamdır, ikinci içerik toplam sayfayı ve sonraki çağrıyı (`sayfa`) söyler.
  Bütçeye sığan kök motorla bayt bayt aynı döner. Yerel ölçüm (2026-12-14, bütün
  depo indeksi): 2351 kökün 811'i sayfalanır, en büyük sayfa 66 KB, `PRJ-SARMAL`
  18 sayfa ve sayfa başına yaklaşık 0,4 ms. Cloudflare'deki süre **doğrulanmadı**.
- **`denetle { yol: …hatirlaticilar.sar, agac: true }` ve `kurallar`:** yalnız
  ilk istekte aşar; tekrarları sınırın altındadır.

## Kurulum adımları (kurucu)

Bu adımları yalnız kurucu yapar; ajanlar hesap, anahtar ya da yayın oluşturmaz.
Akış, sırlar kurulana kadar yalnız indeksi doğrular ve hiçbir şey yayımlamaz.

1. **Cloudflare hesabı:** <https://dash.cloudflare.com> adresinde ücretsiz hesap
   aç. *Workers & Pages* sayfasında hesap kimliğini (Account ID) not et.
2. **Cloudflare API anahtarı:** *My Profile → API Tokens → Create Token* altında
   *Edit Cloudflare Workers* şablonunu seç ve yalnız bu hesapla sınırla.
3. **GitHub ortamı:** depo ayarlarında *Environments → New environment* ile
   `uzak-mcp` ortamını kur, *Required reviewers* altına kendini ekle ve
   *Deployment branches* ayarını `main` ile sınırla. Ortamın sırlarına
   `CLOUDFLARE_API_TOKEN` (2. adım) ve `CLOUDFLARE_ACCOUNT_ID` (1. adım) gir.
4. **Yayınla:** `main` dalına her birleştirmede `uzak-mcp` akışı indeksi üretir
   ve `wrangler deploy` çalıştırır; elle yayın için *Actions → uzak-mcp → Run
   workflow* ile `main` dalını seç. Sırlar kurulu değilse yayın adımı atlanır.
   Adres `https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp` biçimindedir.
5. **Dene:** akış her yayından sonra `duman.sh` duman sınamasını kendisi koşar
   ve adresi yayın çıktısından alır. Özel alan adı kullanılıyorsa adres depo
   değişkeni `UZAK_MCP_ADRESI` olarak verilir. Aynı sınama elle de koşar:

   ```sh
   sh urun/cekirdek/src/uzak/duman.sh https://sarmal-mcp.<hesap-alt-alanı>.workers.dev
   ```

   Sınama `initialize`, `tools/list` ve bir araç çağrısının döndüğünü, hiçbir
   yanıtın 401 olmadığını, 11 mesajlı toplu isteğin 400 aldığını, OAuth keşif
   yollarının 404 döndüğünü ve IP sınırını aşan isteğin 429 ile `Retry-After`
   aldığını denetler. Son denetim
   sınayan adresi bir dakika sınırlar. Yalnız araç listesine bakmak için:

   ```sh
   curl -s https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

6. **Claude'a ekle:** istemciye göre adımlar aşağıdaki *Bağlanma rehberi*
   bölümündedir.

7. **İsteğe bağlı anahtar:** sınırsız erişim için terminalde
   `openssl rand -hex 24` çalıştır ve çıktıyı Cloudflare'e sır olarak gir:

   ```sh
   cd urun/cekirdek/uzak-yayin && npm ci && cd ..
   uzak-yayin/node_modules/.bin/wrangler secret put ERISIM_ANAHTARI
   ```

   Anahtar yalnız `Authorization: Bearer` başlığında taşınır; adrese yazılmaz.

8. **Yayından sonra (kalıcı koruma):** worker'daki sınırlar işi sınırlar, ama
   429 alan istek de Cloudflare'in günlük 100.000 isteğinden düşer; bu yüzden
   birkaç kaynak sunucuyu o gün herkese kapatabilir. Kalıcı çözüm, sunucuyu
   kendi alan adına bağlayıp *Security → WAF → Rate limiting rules* altında
   `/mcp` yoluna IP başına bir hız sınırı kuralı kurmaktır: kurala takılan
   istek worker'a ulaşmaz ve sayıdan düşmez. Alan adı kesinleşince bu kural
   kurulur ve adres `UZAK_MCP_ADRESI` depo değişkenine yazılır.
   İstemcide nasıl girileceği *Bağlanma rehberi* bölümündedir.

## Bağlanma rehberi

Adres alan adı kesinleşene kadar yer tutucudur:
`https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp`. Sunucu kimlik doğrulaması
istemez; isteğe bağlı anahtar (Kurulum 7. adım) varsa her istemcide
`Authorization: Bearer <anahtar>` başlığı olarak girilir, adrese yazılmaz.

### claude.ai (web, masaüstü, mobil)

1. *Customize → Connectors* sayfasında **+ Add → Add custom connector** seç.
2. Adresi `/mcp` yoluyla birlikte gir ve **Continue**'ya bas.
3. Önerilen adı denetle. **Sign-in method** altında **No sign-in** seç.
   Anahtar kullanılıyorsa **API key** seç, anahtarı yapıştır ve *Send as*
   olarak **Authorization: Bearer** seç.
4. **Add**'e bas. Sohbette sol alttaki **+ → Connectors** altından Sarmal'ı aç.

Ücretsiz planda tek özel bağlayıcı eklenebilir. Team ve Enterprise planlarında
bağlayıcıyı *Organization settings → Connectors → Add → Custom → Web* yolundan
sahip ekler; üyeler *Customize → Connectors* sayfasında **Connect**'e basar.
Web'de eklenen bağlayıcı mobil uygulamada da çalışır.

### Claude Code (terminal)

```sh
claude mcp add --transport http --scope user sarmal https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp
```

`--scope user` bağlayıcıyı tüm projelerde açar; verilmezse yalnız o projede
açılır. Anahtar kullanılıyorsa komutun sonuna
`--header "Authorization: Bearer $ERISIM_ANAHTARI"` eklenir. `claude mcp list`
bağlantıyı gösterir; Claude Code içinde `/mcp` aynı bilgiyi verir.

### Öteki MCP istemcileri

Sunucu MCP'nin Streamable HTTP aktarımını konuşur: istekler `POST /mcp`
ile gelir ve cevap JSON'dur. `GET /mcp` akış açmaz, 405 döner; eski SSE
aktarımı yoktur. Uzak HTTP sunucusu kabul eden istemcilerde ayar çoğunlukla
şöyledir (alan adları istemciden istemciye değişir):

```json
{
  "mcpServers": {
    "sarmal": {
      "type": "http",
      "url": "https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp"
    }
  }
}
```

Yalnız stdio konuşan bir istemci için `npx mcp-remote <adres>` gibi bir köprü
komutu kullanılabilir. 15 aracın hepsi salt okunurdur ve `dizin` alanı
verilmeden çalışır.

## Connecting (English)

The address is a placeholder until the domain is settled:
`https://sarmal-mcp.<account-subdomain>.workers.dev/mcp`. The server needs no
authentication. If the optional key is set (setup step 7), every client sends
it as an `Authorization: Bearer <key>` header, never in the address.

Answers come in Turkish or English. The server takes the `lang` input of a call
(`tr` or `en`) first, then the `Accept-Language` header; without either it answers
in Turkish.

### claude.ai (web, desktop, mobile)

1. Open *Customize → Connectors* and choose **+ Add → Add custom connector**.
2. Enter the address including the `/mcp` path and press **Continue**.
3. Check the suggested name. Under **Sign-in method** choose **No sign-in**.
   With a key, choose **API key**, paste it and set *Send as* to
   **Authorization: Bearer**.
4. Press **Add**. In a chat, turn Sarmal on under **+ → Connectors** at the
   lower left.

The Free plan allows one custom connector. On Team and Enterprise plans an
owner adds it under *Organization settings → Connectors → Add → Custom → Web*,
and members press **Connect** on *Customize → Connectors*. A connector added on
the web also works in the mobile apps.

### Claude Code (terminal)

```sh
claude mcp add --transport http --scope user sarmal https://sarmal-mcp.<account-subdomain>.workers.dev/mcp
```

`--scope user` makes it available in every project; without it the server is
added to the current project only. With a key, append
`--header "Authorization: Bearer $ERISIM_ANAHTARI"`. `claude mcp list` shows the
connection; `/mcp` inside Claude Code shows the same.

### Other MCP clients

The server speaks MCP's Streamable HTTP transport: requests are `POST /mcp`
and answers are JSON. `GET /mcp` opens no stream and returns 405; the legacy
SSE transport is not offered. Clients that accept a remote HTTP server usually
take a setting like this (field names vary by client):

```json
{
  "mcpServers": {
    "sarmal": {
      "type": "http",
      "url": "https://sarmal-mcp.<account-subdomain>.workers.dev/mcp"
    }
  }
}
```

A stdio-only client can use a bridge command such as `npx mcp-remote <address>`.
All 15 tools are read-only and work without the `dizin` field.

A third access mode, `ERISIM_KIPI: "oturumlu"`, is built but off. In it Sarmal
is an OAuth 2.0 resource server: requests without a token get 401 with
`WWW-Authenticate` pointing to the RFC 9728 metadata at
`/.well-known/oauth-protected-resource/mcp`, and tokens are checked against a
configured issuer, either as JWTs with a JWKS endpoint (RS256, ES256) or as
opaque tokens through RFC 7662 introspection. The open and keyed modes are
unchanged. Settings are listed under "Oturumlu kip".

## Oturumlu kip (hazır, kapalı)

`ERISIM_KIPI: "oturumlu"` seçildiğinde Sarmal bir OAuth 2.0 **kaynak
sunucusu** olur: belirteci kendisi vermez, yalnız bir yetkilendirme sunucusunun
verdiği belirteci denetler (`src/uzak/oturum.ts`). Bugün kapalıdır; açık ve
anahtarlı kip bundan etkilenmez.

- Belirteçsiz istek **401** alır. `WWW-Authenticate` başlığı RFC 9728 bilgi
  adresini (`resource_metadata`) ve gereken kapsamı (`scope`) taşır; Claude bu
  başlıkla giriş akışını başlatır.
- Bilgi adresi `/.well-known/oauth-protected-resource/mcp` (ve kök yolu)
  yalnız bu kipte yayımlanır: `resource`, `authorization_servers`,
  `scopes_supported`, `bearer_methods_supported`.
- Geçersiz belirteç **401** `error="invalid_token"`, kapsamı eksik belirteç
  **403** `error="insufficient_scope"` alır. Belirteçsiz ve geçersiz istekler
  IP sınırına sayılır.
- Belirteç biçimi ayardan seçilir, tek biçim varsayılmaz:
  - `jwt` (varsayılan): RFC 9068 erişim belirteci, `OAUTH_JWKS_ADRESI`
    ucundaki anahtarlarla Web Crypto üzerinden doğrulanır. Yalnız RS256 ve
    ES256 kabul edilir (`none` ve HS kapalı). `iss`, `aud`, `exp`, `nbf` ve
    kapsam denetlenir; saat payı 60 saniyedir. Anahtarlar 10 dakika saklanır,
    bilinmeyen `kid` gelince en çok dakikada bir yeniden okunur. Okunamayan
    JWKS de en çok dakikada bir yeniden istenir; aynı anda gelen istekler tek
    okumayı paylaşır.
  - `ic-gozlem`: opak belirteç (ör. önekli bir anahtar) RFC 7662 iç gözlem
    ucuna sorulur; `active`, `iss`, `aud` ve kapsam aynı kurallarla denetlenir.
    Uç ulaşılamazsa ya da 5xx dönerse 10 saniye uca gidilmez ve belirteçler
    geçersiz sayılır.
- Her istekte dışarıya giden doğrulamada (iç gözlem, `DOGRULAMA_ADRESI`) IP
  sınırını aşmış adres bir dakika doğrulamaya sokulmaz ve doğrudan 429 alır;
  böylece sınırı aşan bir kaynak dış uca istek attıramaz.
- İç gözlem cevabında `token_type` varsa erişim belirteci türü (`Bearer`,
  `access_token`) olmalıdır; yenileme belirteci erişim belirteci yerine geçmez.
- Kaynak adresi eğik çizgiyle bitiyorsa bilgi adresi de eğik çizgiyle biter
  (RFC 9728 §3.1).
- Ayarlar (adresler yalnız https):

  | Ayar | Ne |
  |---|---|
  | `OAUTH_YAYINCI` | yetkilendirme sunucusunun `iss` değeri |
  | `OAUTH_KAYNAK` | bu sunucunun kaynak adresi, belirteçteki `aud` (ör. `https://<alan>/mcp`) |
  | `OAUTH_KAPSAM` | gereken kapsam, varsayılan `sarmal:read`; boşlukla ayrılmış birden çok kapsamın hepsi istenir |
  | `OAUTH_BICIM` | `jwt` ya da `ic-gozlem` |
  | `OAUTH_JWKS_ADRESI` | `jwt` biçiminde anahtar ucu |
  | `OAUTH_ALGORITMALAR` | izinli imza algoritmaları, varsayılan `RS256,ES256` |
  | `OAUTH_JWT_TURLERI` | `jwt` biçiminde kabul edilen başlık türü (`typ`), varsayılan `at+jwt` (RFC 9068); erişim belirtecini `JWT` türüyle veren sunucu için `at+jwt,JWT`. `typ`'sız belirteç hiç kabul edilmez |
  | `OAUTH_IC_GOZLEM_ADRESI` | `ic-gozlem` biçiminde iç gözlem ucu |
  | `OAUTH_IC_GOZLEM_AUD` | iç gözlem cevabında `aud`: `zorunlu` (varsayılan) ya da `varsa`; cevabına `aud` koymayan yetkilendirme sunucusu için `varsa` |
  | `OAUTH_KULLANICI_SINIRI` | geçerli belirteç sahibi (`iss` + `sub`; `sub` yoksa `iss` + `client_id`; o da yoksa son çare olarak belirtecin özeti, bu durumda yenilenen belirteç yeni sayaç açar) başına dakikada en çok istek; varsayılan `60`, `0` kapatır. Sayaç yalıtım içidir, bu yüzden yaklaşıktır |
  | `OAUTH_IC_GOZLEM_ANAHTARI` | iç gözlem ucuna giden istemci anahtarı; **sırdır**, `wrangler secret put` ile girilir |

  Eksik ya da yanlış ayar istekte genel bir **503** alır; neyin eksik olduğu
  istemciye söylenmez, yalnız sunucu günlüğüne (`wrangler tail`) yazılır. Kip
  sessizce açılmaz.
- Açmadan önce gerekenler (hesap tarafı): belirteç veren bir yetkilendirme
  sunucusu (PKCE, istemci kaydı ve Claude'un dönüş adresi), yayıncı adresi,
  anahtar ya da iç gözlem ucu, belirteç biçimi, `aud` değeri ve kapsam adı.

## Güvenlik notları

- Sunucu yalnız açık depodaki bilgiyi sunar; bu yüzden ilk sürüm anahtarsızdır.
  Özel veri gelecekse `ERISIM_KIPI` önce `"anahtarli"` yapılır.
- Erişim anahtarı bir paroladır; değiştirmek için `wrangler secret put
  ERISIM_ANAHTARI` komutunu yeniden çalıştır.
- Kimlik gövde okunmadan önce denetlenir; gövde 256 KB'ta kesilir.
- Sabit anahtar iki tarafın SHA-256 özeti üzerinden sabit sürede karşılaştırılır.
- Motorun hata iletisi istemciye dönmez; istemci genel bir ileti alır, ayrıntı
  günlüğe yazılır. Her yanıt `X-Content-Type-Options: nosniff` taşır.
- Yayın akışında Cloudflare anahtarı yalnız yayın adımının ortamında durur;
  wrangler `uzak-yayin/package-lock.json` ile sabitlenir, eylemler işleme
  özetiyle sabitlenir.
- Yayın paketi yalnız GitHub Actions'ta üretilir. Üretici kökün üstünde ya da
  yanında başka bir varlık girişi (`*_anadizin.sar`) bulursa durur, çünkü motor
  bir çatı içinde kardeş kökleri de çözebilir.
- Worker açık ve anahtarlı kipte dışarıya istek atmaz; oturumlu kipte yalnız
  ayardaki anahtar ya da iç gözlem ucuna gider. Hiçbir kipte diske yazmaz ve
  alt süreç açmaz. Uzak kipte her araç `readOnlyHint: true` ilan edilir. Node kabuğu da
  alt süreçleri süreç başında kapatır ve sırları okuduktan sonra süreç
  ortamından siler.
- Özel depolar (müşteri depoları gibi) bu hizmete eklenmez. Gerekirse ayrı bir
  hizmet ve ayrı bir anahtarla kurulur. Kişi başı anahtar ve üyelik ayrı bir
  işin konusudur; bu sunucuda yalnız doğrulayıcı arayüzü vardır.

## Yerelde deneme

```sh
cd urun/cekirdek
node src/uzak/indeks-uret.ts --yerel-deneme          # dist/uzak-paket/ üretir (birkaç dakika; yayımlanmaz)
ERISIM_KIPI=acik node src/uzak/sunucu.ts             # http://127.0.0.1:8787/mcp
```

Node kabuğu yalnız yerel Host adlarını kabul eder; başka bir adla açılacaksa
`IZINLI_HOSTLAR` (ör. `sarmal.local:8787`) verilir. Workers çalışma ortamıyla
denemek için `uzak-yayin/node_modules/.bin/wrangler dev` çalıştır; anahtarı
denemek için `.dev.vars` dosyasına `ERISIM_ANAHTARI=deneme` yaz. Node 23.6 ya da daha
yenisi gerekir.
