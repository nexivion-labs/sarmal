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
- **Kimlik:** istek `Authorization: Bearer <anahtar>` başlığını taşır. Anahtar
  yoksa ya da yanlışsa yanıt **403**'tür; sunucu hiçbir zaman 401 dönmez ve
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

Dışarıya istek atılmaz; GitHub anahtarı gerekmez. İndeks son yayının
işlemesini gösterir; depo değişince yeniden yayınlanmalıdır.

## Kurulum adımları (kurucu)

Bu adımları yalnız kurucu yapar; ajanlar hesap, anahtar ya da yayın oluşturmaz.

1. **Cloudflare hesabı:** <https://dash.cloudflare.com> adresinde ücretsiz hesap
   aç. *Workers & Pages* sayfasında hesap kimliğini (Account ID) not et.
2. **Cloudflare API anahtarı:** *My Profile → API Tokens → Create Token* altında
   *Edit Cloudflare Workers* şablonunu seç ve yalnız bu hesapla sınırla.
3. **GitHub ortamı:** depo ayarlarında *Environments → New environment* ile
   `uzak-mcp` ortamını kur, *Required reviewers* altına kendini ekle ve
   *Deployment branches* ayarını `main` ile sınırla. Ortamın sırlarına
   `CLOUDFLARE_API_TOKEN` (2. adım) ve `CLOUDFLARE_ACCOUNT_ID` (1. adım) gir.
4. **Erişim anahtarı:** terminalde `openssl rand -hex 24` çalıştır ve çıktıyı
   sakla. Bu bağlayıcının parolasıdır. Cloudflare'e yalnız bir kez girilir:

   ```sh
   cd urun/cekirdek
   npx wrangler secret put ERISIM_ANAHTARI
   ```

   (İlk yayından önce worker yoksa wrangler onu boş olarak oluşturmayı sorar.)
5. **Yayınla:** GitHub'da *Actions → uzak-mcp → Run workflow* ile `main` dalını
   seç. `indeks` işi paketi üretir; `yayin` işi senin onayını bekler ve onaydan
   sonra `wrangler deploy` çalıştırır. Adres
   `https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp` biçimindedir.
6. **Dene:** aşağıdaki komut araç listesini döndürmelidir. Anahtar adreste değil
   başlıkta gider.

   ```sh
   curl -s https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp \
     -H "Authorization: Bearer $ERISIM_ANAHTARI" \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

7. **Claude'a ekle:**
   - Terminaldeki Claude Code:

     ```sh
     claude mcp add --transport http sarmal https://sarmal-mcp.<hesap-alt-alanı>.workers.dev/mcp \
       --header "Authorization: Bearer $ERISIM_ANAHTARI"
     ```

   - claude.ai: *Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle* formunda istek
     başlığı (Request headers) bölümü varsa `Authorization` adıyla
     `Bearer <ERISIM_ANAHTARI>` değeri girilir. Gelişmiş ayarlardaki OAuth
     alanları boş bırakılır. Web'de eklenen bağlayıcı mobil uygulamada da
     görünür. Anahtar adrese yazılmaz; sunucu adresteki anahtarı kabul etmez.

## Güvenlik notları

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
ERISIM_ANAHTARI=deneme node src/uzak/sunucu.ts       # http://127.0.0.1:8787/mcp
```

Workers çalışma ortamıyla denemek için `.dev.vars` dosyasına
`ERISIM_ANAHTARI=deneme` yazıp `npx wrangler dev` çalıştır. Node 23.6 ya da daha
yenisi gerekir.
