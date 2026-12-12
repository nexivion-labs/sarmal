# Sarmal uzak MCP sunucusu

Bu klasör, Sarmal MCP sunucusunu yerel diske bağlı kalmadan çalıştırır. Sunucu
depoları GitHub API'sinden salt okunur bir anahtarla okur ve Claude'a özel
bağlayıcı (custom connector) olarak eklenir. Böylece web, mobil uygulama ve
terminaldeki Claude aynı Sarmal araçlarını kullanır.

## Nasıl çalışır

- `isleyici.ts` platformdan bağımsız çekirdektir: MCP isteğini alır, istenen
  çalışma deposunu GitHub'dan arşiv olarak indirip geçici dizine açar ve
  `mcp.ts` içindeki araç gövdesini çağırır. Araç gövdesi yerel sunucuyla aynıdır.
- `sunucu.ts` bu çekirdeği bir Node HTTP sunucusu olarak çalıştırır. Önerilen
  barındırma budur.
- `worker.ts` aynı çekirdeği Cloudflare Workers'ta çalıştırır. Workers'ın
  ücretsiz planındaki istek başına 10 ms CPU sınırı bu motora yetmediği için
  yalnız ücretli planda anlamlıdır (bkz. `urun/cekirdek/wrangler.jsonc`).
- Araçlarda `dizin` alanına yerel yol değil `sahip/depo` ya da
  `sahip/depo/alt/klasör` verilir. Verilmezse `VARSAYILAN_DEPO` kullanılır.
- Uzak kip salt okunurdur. `durum-guncelle` ve `dogus` dosya yazdığı için sunulmaz;
  `iskelet` yalnız önizleme verir. Node sunucusunda `denetle-proje` açıktır.

## Neden Render

Render'ın ücretsiz web hizmeti sürekli çalışan bir Node süreci verir: istek
başına CPU süresi sınırı yoktur, disk istekler arasında kalır ve alt süreç
açılabilir. Bu yüzden 16 aracın hepsi (`denetle-proje` dahil) çalışır. Render
ana dala yapılan her itmede hizmeti yeniden yayınladığı için kanon da depoyla
eş kalır. Ücretsiz planın iki bedeli vardır:

- Hizmet 15 dakika istek almazsa uykuya geçer; uyanması yaklaşık bir dakika
  sürer. Uzun bir aradan sonraki ilk çağrı zaman aşımına uğrayabilir; ikinci
  deneme çalışır.
- Ücretsiz hizmete 0,1 CPU ayrılır; depo tarayan araçlar birkaç saniye sürebilir.
  Her ay 750 ücretsiz çalışma saati vardır, uyuyan hizmet saat harcamaz.

## Kurulum adımları

1. **GitHub anahtarı:** GitHub'da *Settings → Developer settings → Fine-grained
   tokens* altında yeni bir anahtar oluştur. *Resource owner* olarak
   `nexivion-labs` seç, yalnız okunacak depoları işaretle ve *Repository
   permissions → Contents* iznini **Read-only** yap. Kuruluş ayarı gerektiriyorsa
   anahtarı kuruluşta onayla.
2. **Erişim anahtarı:** terminalde `openssl rand -hex 24` çalıştır ve çıktıyı
   sakla. Bu, sunucunun adresine eklenen paroladır.
3. **Render hesabı:** <https://render.com> adresinden hesap aç.
4. **Web hizmeti oluştur:** Render panelinde *New → Web Service* seç, depo olarak
   `https://github.com/nexivion-labs/sarmal` adresini gir ve şu ayarları yap:
   - **Branch:** `main` (bu PR birleşene kadar `ajan/uzak-mcp-workers`)
   - **Runtime:** Node
   - **Build Command:** `node --version`
   - **Start Command:** `node urun/cekirdek/src/uzak/sunucu.ts`
   - **Instance Type:** Free
5. **Ortam değişkenlerini gir** (*Environment* bölümü):

   | Ad | Değer |
   |---|---|
   | `NODE_VERSION` | `24` |
   | `GITHUB_TOKEN` | 1. adımdaki anahtar |
   | `ERISIM_ANAHTARI` | 2. adımdaki anahtar |
   | `CALISMA_DEPOLARI` | okunacak depolar, virgülle: `nexivion-labs/sarmal,nexivion-labs/nexivion` |
   | `VARSAYILAN_DEPO` | `dizin` verilmediğinde bakılacak depo, ör. `nexivion-labs/sarmal` |

   İsteğe bağlı: `SARMAL_DEPO` (varsayılan `nexivion-labs/sarmal`) ve
   `ONBELLEK_SANIYE` (çalışma deposunun diskte tutulduğu süre, varsayılan 60).
6. **Dene:** yayın bitince Render `https://<hizmet-adı>.onrender.com` biçiminde bir
   adres verir. Aşağıdaki komut araç listesini döndürmelidir.

   ```sh
   curl -s https://<hizmet-adı>.onrender.com/mcp/<ERISIM_ANAHTARI> \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

7. **Claude'a ekle:** claude.ai'de *Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle*
   yolunu izle ve adres olarak `https://<hizmet-adı>.onrender.com/mcp/<ERISIM_ANAHTARI>`
   gir. Web'de eklenen bağlayıcı mobil uygulamada da görünür. Terminaldeki Claude
   Code için:

   ```sh
   claude mcp add --transport http sarmal https://<hizmet-adı>.onrender.com/mcp/<ERISIM_ANAHTARI>
   ```

## Güvenlik notları

- Adresteki erişim anahtarı bir paroladır; adresi paylaşma. Anahtarı değiştirmek
  için Render'da `ERISIM_ANAHTARI` değerini yenile.
- Sunucu yalnız `CALISMA_DEPOLARI` ve `SARMAL_DEPO` listesindeki depoları okur;
  GitHub anahtarı da yalnız okuma iznine sahip olmalıdır.
- Başlık gönderebilen istemciler anahtarı adreste değil
  `Authorization: Bearer <ERISIM_ANAHTARI>` başlığında da taşıyabilir; adres o
  zaman `/mcp` olur.

## Yerelde deneme

```sh
PORT=8787 GITHUB_TOKEN=... ERISIM_ANAHTARI=... node urun/cekirdek/src/uzak/sunucu.ts
```

Sunucu `http://localhost:8787/mcp/<ERISIM_ANAHTARI>` adresinde açılır. Node 23.6
ya da daha yenisi gerekir.
