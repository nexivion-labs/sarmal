# Sarmal uzak MCP sunucusu (Cloudflare Workers)

Bu klasör, Sarmal MCP sunucusunu yerel diske bağlı kalmadan çalıştırır. Sunucu
Cloudflare Workers üzerinde yaşar, depoları GitHub API'sinden salt okunur bir
anahtarla okur ve Claude'a özel bağlayıcı (custom connector) olarak eklenir.
Böylece web, mobil uygulama ve terminaldeki Claude aynı Sarmal araçlarını kullanır.

## Nasıl çalışır

- Her istekte kanon deposu (`SARMAL_DEPO`) ve çağrının istediği çalışma deposu
  GitHub'dan arşiv olarak indirilir ve isteğe özel geçici dizine açılır. Motor bu
  dizini yerel bir çalışma alanı gibi okur; araç gövdesi yerel sunucuyla aynıdır.
- Araçlarda `dizin` alanına yerel yol değil `sahip/depo` ya da
  `sahip/depo/alt/klasör` verilir. Verilmezse `VARSAYILAN_DEPO` kullanılır.
- Uzak kip salt okunurdur. `durum-guncelle` ve `dogus` dosya yazdığı için,
  `denetle-proje` de alt süreç istediği için burada sunulmaz; `iskelet` yalnız
  önizleme verir. Bu işler için yerel sunucu kullanılmaya devam eder.

## CPU sınırı (önemli)

Workers'ın ücretsiz planında istek başına 10 ms CPU sınırı vardır. Yerel ölçümde
hafif araçlar (`kurallar`, `siniflama`, `ogret`, `basla`, `bicimle`, `prizma`,
tek dosya `denetle`) istek başına yaklaşık 20–30 ms, depo tarayan araçlar (`graf`,
`gezin`, `etki`, `bul`, `sef`, `karne`) ise 150–400 ms CPU harcamaktadır. Bu
yüzden ücretsiz planda çağrıların çoğu sınırı aşıp kesilebilir. Ücretli Workers
planında (aylık 5 dolar, istek başına 30 saniyeye kadar CPU) bütün araçlar sığar.

## Kurulum adımları

1. **Cloudflare hesabı:** <https://dash.cloudflare.com/sign-up> adresinden hesap aç.
2. **GitHub anahtarı:** GitHub'da *Settings → Developer settings → Fine-grained
   tokens* altında yeni bir anahtar oluştur. *Resource owner* olarak
   `nexivion-labs` seç, yalnız okunacak depoları işaretle ve *Repository
   permissions → Contents* iznini **Read-only** yap. Kuruluş ayarı gerektiriyorsa
   anahtarı kuruluşta onayla.
3. **Okunacak depoları yaz:** `urun/cekirdek/wrangler.jsonc` içindeki
   `CALISMA_DEPOLARI` alanına depoları virgülle ekle (örnek:
   `"nexivion-labs/sarmal,nexivion-labs/nexivion"`). Gerekirse `VARSAYILAN_DEPO`
   alanını da değiştir.
4. **Yayınla:** terminalde şu komutları çalıştır.

   ```sh
   cd urun/cekirdek
   npx wrangler login
   npx wrangler deploy
   ```

   Komut sonunda `https://sarmal-mcp.<hesap-adın>.workers.dev` biçiminde bir adres verir.
5. **Sırları gir:** önce bir erişim anahtarı üret, sonra iki sırrı Cloudflare'e gir.

   ```sh
   openssl rand -hex 24
   npx wrangler secret put ERISIM_ANAHTARI
   npx wrangler secret put GITHUB_TOKEN
   ```

   İlk komutun çıktısını `ERISIM_ANAHTARI` için, 2. adımdaki anahtarı
   `GITHUB_TOKEN` için yapıştır. Sırlar koda ve depoya hiçbir zaman yazılmaz.
6. **Dene:** aşağıdaki komut araç listesini döndürmelidir.

   ```sh
   curl -s https://sarmal-mcp.<hesap-adın>.workers.dev/mcp/<ERISIM_ANAHTARI> \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

7. **Claude'a ekle:** claude.ai'de *Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle*
   yolunu izle ve adres olarak `https://sarmal-mcp.<hesap-adın>.workers.dev/mcp/<ERISIM_ANAHTARI>`
   gir. Web'de eklenen bağlayıcı mobil uygulamada da görünür. Terminaldeki Claude
   Code için:

   ```sh
   claude mcp add --transport http sarmal https://sarmal-mcp.<hesap-adın>.workers.dev/mcp/<ERISIM_ANAHTARI>
   ```

## Güvenlik notları

- Adresteki erişim anahtarı bir paroladır; adresi paylaşma. Anahtarı değiştirmek
  için 5. adımdaki `ERISIM_ANAHTARI` komutunu yeniden çalıştırman yeterlidir.
- Sunucu yalnız `CALISMA_DEPOLARI` ve `SARMAL_DEPO` listesindeki depoları okur;
  GitHub anahtarı da yalnız okuma iznine sahip olmalıdır.
- Claude Code gibi başlık gönderebilen istemciler anahtarı adreste değil
  `Authorization: Bearer <ERISIM_ANAHTARI>` başlığında da taşıyabilir; adres o
  zaman `/mcp` olur.

## Yerelde deneme

`urun/cekirdek/.dev.vars` dosyasına `GITHUB_TOKEN=...` ve `ERISIM_ANAHTARI=...`
satırlarını yazıp `npx wrangler dev` çalıştır; sunucu `http://localhost:8787/mcp/<anahtar>`
adresinde açılır. `.dev.vars` dosyası depoya eklenmemelidir.
