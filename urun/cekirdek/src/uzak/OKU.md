# Sarmal uzak MCP sunucusu

Bu klasör, Sarmal MCP sunucusunu yerel diske bağlı kalmadan çalıştırır. Sunucu
depoları GitHub API'sinden salt okunur bir anahtarla okur ve Claude'a özel
bağlayıcı (custom connector) olarak eklenir. Böylece web, mobil uygulama ve
terminaldeki Claude aynı Sarmal araçlarını kullanır.

## Nasıl çalışır

- `isleyici.ts` platformdan bağımsız çekirdektir: MCP isteğini alır, istenen
  çalışma deposunu GitHub'dan arşiv olarak indirip geçici dizine açar ve
  `mcp.ts` içindeki araç gövdesini çağırır. Araç gövdesi yerel sunucuyla aynıdır.
- `sunucu.ts` bu çekirdeği sürekli çalışan bir Node HTTP sunucusu olarak
  çalıştırır. Önerilen barındırma budur.
- `worker.ts` aynı çekirdeği Cloudflare Workers'ta çalıştırır. Workers'ın
  ücretsiz planındaki istek başına 10 ms CPU sınırı bu motora yetmediği için
  yalnız ücretli planda anlamlıdır (bkz. `urun/cekirdek/wrangler.jsonc`).
- Araçlarda `dizin` alanına yerel yol değil `sahip/depo` ya da
  `sahip/depo/alt/klasör` verilir. Verilmezse `VARSAYILAN_DEPO` kullanılır.
- Uzak kip salt okunurdur. `durum-guncelle` ve `dogus` dosya yazdığı için sunulmaz;
  `iskelet` yalnız önizleme verir. Uzak sunucu hiçbir alt süreç açmadığı için
  `denetle-proje` da sunulmaz; tek dosya için `denetle` aracı çalışır. Böylece
  18 aracın 15'i uzakta açıktır.

## Neden Render

Render'ın ücretsiz web hizmeti sürekli çalışan bir Node süreci verir: istek
başına CPU süresi sınırı yoktur ve disk istekler arasında kalır. Render korumalı
ana dala yapılan her itmede hizmeti yeniden yayınladığı için kanon da depoyla
eş kalır. Barındırıcı değişirse kod aynı kalır; aşağıdaki güvenlik kuralları her
barındırıcı için geçerlidir. Ücretsiz planın iki bedeli vardır:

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
4. **Ana dalı koru:** GitHub'da depo ayarlarında *Branches → Branch protection*
   altında `main` için birleştirmeden önce inceleme isteyen bir kural kur.
   Sunucu yalnız bu dalın kodunu çalıştırır; başka bir daldan yayın yapılmaz.
5. **Web hizmeti oluştur:** Render panelinde *New → Web Service* seç, depo olarak
   `https://github.com/nexivion-labs/sarmal` adresini gir ve şu ayarları yap:
   - **Branch:** `main` (yalnız korumalı ana dal; otomatik yayın yalnız bu daldan)
   - **Runtime:** Node
   - **Build Command:** `node --version`
   - **Start Command:** `node urun/cekirdek/src/uzak/sunucu.ts`
   - **Instance Type:** Free
6. **Ortam değişkenlerini gir** (*Environment* bölümü):

   | Ad | Değer |
   |---|---|
   | `NODE_VERSION` | `24` |
   | `GITHUB_TOKEN` | 1. adımdaki anahtar |
   | `ERISIM_ANAHTARI` | 2. adımdaki anahtar |
   | `CALISMA_DEPOLARI` | okunacak depolar, virgülle ve `sahip/depo` biçiminde: `sahip/depo1,sahip/depo2` |
   | `VARSAYILAN_DEPO` | `dizin` verilmediğinde bakılacak depo, `sahip/depo` biçiminde |

   İsteğe bağlı: `SARMAL_DEPO` (varsayılan `nexivion-labs/sarmal`) ve
   `ONBELLEK_SANIYE` (çalışma deposunun diskte tutulduğu süre, varsayılan 60).
7. **Dene:** yayın bitince Render `https://<hizmet-adı>.onrender.com` biçiminde bir
   adres verir. Aşağıdaki komut araç listesini döndürmelidir. Anahtar adreste
   değil başlıkta gider, böylece kabuk geçmişine ve sunucu kayıtlarına düşmez.

   ```sh
   curl -s https://<hizmet-adı>.onrender.com/mcp \
     -H "Authorization: Bearer $ERISIM_ANAHTARI" \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

8. **Claude'a ekle:** terminaldeki Claude Code anahtarı başlıkta taşır:

   ```sh
   claude mcp add --transport http sarmal https://<hizmet-adı>.onrender.com/mcp \
     --header "Authorization: Bearer $ERISIM_ANAHTARI"
   ```

   claude.ai'deki *Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle* formu başlık
   almaz. Orada adres olarak `https://<hizmet-adı>.onrender.com/mcp/<ERISIM_ANAHTARI>`
   girilir; bu adres paroladır ve paylaşılmaz. Web'de eklenen bağlayıcı mobil
   uygulamada da görünür.

## Güvenlik notları

- Erişim anahtarı bir paroladır. Başlık gönderebilen her istemcide anahtarı
  `Authorization: Bearer` başlığında taşı; adres biçimini yalnız başlık almayan
  claude.ai formunda kullan. Anahtarı değiştirmek için barındırıcıda
  `ERISIM_ANAHTARI` değerini yenile.
- Sunucu anahtarı gövdeyi okumadan önce denetler; gövde en çok 256 KB olur, aynı
  anda en çok dört istek işlenir ve bir istek en çok 60 saniye sürer.
- Sunucu hiçbir alt süreç açmaz (git dahil) ve sırları okuduktan sonra süreç
  ortamından siler. GitHub API adresi kodda sabittir.
- Sunucu yalnız `CALISMA_DEPOLARI` ve `SARMAL_DEPO` listesindeki depoları okur;
  GitHub anahtarı da yalnız okuma iznine sahip olmalıdır.
- Özel depolar (müşteri depoları gibi) bu hizmete eklenmez. Gerekirse ayrı bir
  hizmet, ayrı bir GitHub anahtarı ve ayrı bir erişim anahtarıyla kurulur.

## Yerelde deneme

```sh
PORT=8787 GITHUB_TOKEN=... ERISIM_ANAHTARI=... node urun/cekirdek/src/uzak/sunucu.ts
```

Sunucu `http://localhost:8787/mcp` adresinde açılır; anahtar `Authorization: Bearer` başlığıyla gönderilir. Node 23.6
ya da daha yenisi gerekir.
