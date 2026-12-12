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
- **Kabuklar:** `isleyici.ts` platformdan bağımsız çekirdektir. `worker.ts`
  onu Workers'ta, `sunucu.ts` aynı paketle Node'da çalıştırır (yerel deneme ve
  sınama için).
- **Salt okunur:** `durum-guncelle` ve `dogus` dosya yazdığı, `denetle-proje`
  alt süreç açtığı için sunulmaz. 18 aracın 15'i uzakta açıktır. `dizin` alanı
  verilmez ya da `nexivion-labs/sarmal` verilir.
- **Kimlik:** ilk sürüm anahtarsızdır (`ERISIM_KIPI: "acik"`, `wrangler.jsonc`).
  Anahtarsız istek kabul edilir ve IP başına sınırlanır: her Cloudflare
  konumunda dakikada 60 istek, aşan **429** alır. Anahtar isteğe bağlıdır;
  `Authorization: Bearer <anahtar>` başlığıyla gelen geçerli anahtar sınıra
  takılmaz, yanlış anahtar **403** alır. `ERISIM_KIPI: "anahtarli"` her isteği
  anahtara bağlar. Sunucu hiçbir zaman 401 dönmez ve
  `/.well-known/oauth-protected-resource` yayımlamaz, çünkü 401 Claude'u OAuth
  akışına sokar. Doğrulama `dogrulayici.ts` arayüzündedir: bugün tek bir sabit
  anahtar (`ERISIM_ANAHTARI`), ileride `DOGRULAMA_ADRESI` ayarıyla verilen bir dış
  doğrulama ucu (RFC 7662 biçiminde, yalnız https).

## Sınırlar

| Sınır | Ücretsiz plan | Bu sunucu |
|---|---|---|
| CPU | istek başına 10 ms | kova araması ~0,1 ms; `graf { kok }` ve `bul` ilk istekte 6–20 ms, sonra 2 ms altı |
| Günlük istek | 100.000 | — |
| Paket boyutu | 64 MiB | ~24 MB, 459 dosya |
| İstek gövdesi | — | 256 KB; aşan 413 alır |
| Anahtarsız istek | — | IP başına dakikada 60; aşan 429 alır |

Dışarıya istek atılmaz; GitHub anahtarı gerekmez. İndeks son yayının
işlemesini gösterir; depo değişince yeniden yayınlanmalıdır.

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
   Her yayını ayrıca onaylamak istersen *Required reviewers* altına kendini ekle.
4. **Yayınla:** `main` dalına her birleştirmede `uzak-mcp` akışı indeksi üretir
   ve `wrangler deploy` çalıştırır; elle yayın için *Actions → uzak-mcp → Run
   workflow* ile `main` dalını seç. Sırlar kurulu değilse yayın adımı atlanır.
   Adres `https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp` biçimindedir.
5. **Dene:** aşağıdaki komut araç listesini döndürmelidir.

   ```sh
   curl -s https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

6. **Claude'a ekle:**
   - claude.ai: *Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle* formuna adres
     olarak `https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp` girilir.
     Gelişmiş ayarlardaki OAuth alanları boş bırakılır. Web'de eklenen bağlayıcı
     mobil uygulamada da görünür.
   - Terminaldeki Claude Code:

     ```sh
     claude mcp add --transport http sarmal https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp
     ```

7. **İsteğe bağlı anahtar:** sınırsız erişim için terminalde
   `openssl rand -hex 24` çalıştır ve çıktıyı Cloudflare'e sır olarak gir:

   ```sh
   cd urun/cekirdek
   npx wrangler secret put ERISIM_ANAHTARI
   ```

   Anahtar yalnız `Authorization: Bearer` başlığında taşınır; adrese yazılmaz.
   Claude Code'da `--header "Authorization: Bearer $ERISIM_ANAHTARI"` eklenir.
   claude.ai formunda istek başlığı (Request headers) bölümü yalnız bazı
   kuruluşlarda görünür.

## Güvenlik notları

- Sunucu yalnız açık depodaki bilgiyi sunar; bu yüzden ilk sürüm anahtarsızdır.
  Özel veri gelecekse `ERISIM_KIPI` önce `"anahtarli"` yapılır.
- Erişim anahtarı bir paroladır; değiştirmek için `wrangler secret put
  ERISIM_ANAHTARI` komutunu yeniden çalıştır.
- Kimlik gövde okunmadan önce denetlenir; gövde 256 KB'ta kesilir.
- Worker dışarıya istek atmaz, diske yazmaz ve alt süreç açmaz. Node kabuğu da
  alt süreçleri süreç başında kapatır ve sırları okuduktan sonra süreç
  ortamından siler.
- Özel depolar (müşteri depoları gibi) bu hizmete eklenmez. Gerekirse ayrı bir
  hizmet ve ayrı bir anahtarla kurulur. Kişi başı anahtar ve üyelik ayrı bir
  işin konusudur; bu sunucuda yalnız doğrulayıcı arayüzü vardır.

## Yerelde deneme

```sh
cd urun/cekirdek
node src/uzak/indeks-uret.ts                         # dist/uzak-paket/ üretir (birkaç dakika)
ERISIM_KIPI=acik node src/uzak/sunucu.ts             # http://127.0.0.1:8787/mcp
```

Workers çalışma ortamıyla denemek için `npx wrangler dev` çalıştır; anahtarı
denemek için `.dev.vars` dosyasına `ERISIM_ANAHTARI=deneme` yaz. Node 23.6 ya da daha
yenisi gerekir.
