#!/bin/sh
# ═══════════════════════════════════════════════════════════════════════════
# uzak/duman.sh — yayın sonrası duman sınaması (yalnız POSIX sh ve curl)
#
#   Kullanım:  sh src/uzak/duman.sh [--yaklasik-sinir] <adres>
#              adres: https://sarmal-mcp.<hesap-alt-alanı>.workers.dev
#              (sonuna /mcp eklenmişse kendisi ayıklar)
#
#   --yaklasik-sinir: canlı Cloudflare yayını için. Workers'ın hız sınırı bağı
#   belgesine göre izinkârdır ve geç eşitlenir: sayaç önce isteği karşılayan
#   makinede tutulur, konumdaki ortak sayaca arka planda yazılır. Kısa bir
#   patlamada 429'un hiç gelmemesi bu yüzden kusur değildir. Bu kipte 429
#   gelmezse denetim düşmez, uyarı basılır; 429 gelirse Retry-After ve
#   WWW-Authenticate denetimleri yine kesindir. Kesin sayım her PR'da aynı
#   işleyiciyle Node kabuğuna karşı (bayraksız) ve birim sınamalarında yapılır.
#
#   Denetler:
#     1. initialize, tools/list ve bir araç çağrısı (karne) 200 ile döner;
#        11 mesajlı toplu istek 400 alır.
#     2. Hiçbir yanıt 401 değildir; 401 Claude'u OAuth akışına sokar.
#     3. /.well-known/oauth-protected-resource ve
#        /.well-known/oauth-authorization-server 404 döner.
#     4. IP başına sınırı aşan anahtarsız istek 429 ve Retry-After alır
#        (sınır dakikada 10; konum başına ortak sınır 50). --yaklasik-sinir
#        kipinde 429'un gelmemesi uyarıdır, düşüş değildir.
#
#   Son denetim sınayan adresi bir dakika sınırlar; başka bir şey değiştirmez.
#   Bir denetim düşerse çıkış kodu 1'dir.
# ═══════════════════════════════════════════════════════════════════════════

set -u

YAKLASIK=0
if [ "${1:-}" = "--yaklasik-sinir" ]; then
  YAKLASIK=1
  shift
fi

if [ $# -ne 1 ] || [ -z "$1" ]; then
  echo "Kullanım: sh duman.sh [--yaklasik-sinir] <adres>   (ör. https://sarmal-mcp.<hesap-alt-alanı>.workers.dev)" >&2
  exit 2
fi

KOK=${1%/}
KOK=${KOK%/mcp}
UC="$KOK/mcp"
SINIR=10
# Kesin kipte (Node kabuğu, yalıtım içi sayaç) 11. istekte 429 beklenir; 40 bol paydır.
# Yaklaşık kipte daha çok istek, onarlık gruplar arasında birer saniye arayla
# gönderilir ki makinedeki sayaç konumdaki ortak sayaçla eşitlenebilsin.
if [ "$YAKLASIK" -eq 1 ]; then EN_COK=60; else EN_COK=40; fi

GECICI=$(mktemp -d) || exit 2
trap 'rm -rf "$GECICI"' EXIT INT TERM

DUSEN=0
: > "$GECICI/kodlar"

basarili() { echo "✓ $1"; }
dustu() { echo "✖ $1"; DUSEN=$((DUSEN + 1)); }
uyari() {
  echo "⚠ $1"
  # GitHub Actions'ta koşunun özetinde de görünsün.
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::warning::$1"; fi
}

# istek <yöntem> <yol> [gövde] → durum kodunu yazar; gövde $GECICI/govde, başlıklar $GECICI/baslik.
istek() {
  if [ $# -ge 3 ]; then
    kod=$(curl -sS --max-time 20 -o "$GECICI/govde" -D "$GECICI/baslik" -w '%{http_code}' \
      -X "$1" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
      --data-binary "$3" "$KOK$2") || kod=000
  else
    kod=$(curl -sS --max-time 20 -o "$GECICI/govde" -D "$GECICI/baslik" -w '%{http_code}' \
      -X "$1" "$KOK$2") || kod=000
  fi
  # Alt kabukta çağrıldığı için sayaç değil dosya tutulur.
  echo "$kod" >> "$GECICI/kodlar"
  echo "$kod"
}

govde_icerir() { grep -q -- "$1" "$GECICI/govde"; }

echo "Duman sınaması: $UC"

# 1. MCP el sıkışması ve bir araç çağrısı
kod=$(istek POST /mcp '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"duman","version":"1"}}}')
if [ "$kod" = "200" ] && govde_icerir '"protocolVersion"'; then basarili "initialize 200"; else dustu "initialize: durum $kod"; fi

kod=$(istek POST /mcp '{"jsonrpc":"2.0","id":2,"method":"tools/list"}')
if [ "$kod" = "200" ] && govde_icerir '"name":"gezin"'; then basarili "tools/list 200, gezin listede"; else dustu "tools/list: durum $kod"; fi

kod=$(istek POST /mcp '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"karne","arguments":{}}}')
if [ "$kod" = "200" ] && govde_icerir '"content"' && ! govde_icerir '"isError":true'; then
  basarili "tools/call karne 200"
else
  dustu "tools/call karne: durum $kod"
fi

# Toplu istek en çok 10 mesaj taşır; fazlası işlenmeden 400 alır.
toplu='['
i=0
while [ "$i" -lt 11 ]; do
  i=$((i + 1))
  [ "$i" -gt 1 ] && toplu="$toplu,"
  toplu="$toplu{\"jsonrpc\":\"2.0\",\"id\":$i,\"method\":\"ping\"}"
done
toplu="$toplu]"
kod=$(istek POST /mcp "$toplu")
if [ "$kod" = "400" ]; then basarili "11 mesajlı toplu istek 400"; else dustu "11 mesajlı toplu istek: 400 beklendi, $kod geldi"; fi

# 3. OAuth keşif yolları yayımlanmaz
for yol in /.well-known/oauth-protected-resource /.well-known/oauth-protected-resource/mcp /.well-known/oauth-authorization-server; do
  kod=$(istek GET "$yol")
  if [ "$kod" = "404" ]; then basarili "$yol 404"; else dustu "$yol: 404 beklendi, $kod geldi"; fi
done

# 4. IP başına hız sınırı: önceki istekler de sayılır; en çok $EN_COK ek istek gönderilir.
sayac=0
sinir_kodu=""
while [ "$sayac" -lt "$EN_COK" ]; do
  sayac=$((sayac + 1))
  kod=$(istek POST /mcp '{"jsonrpc":"2.0","id":9,"method":"ping"}')
  if [ "$kod" = "429" ]; then sinir_kodu=429; break; fi
  if [ "$YAKLASIK" -eq 1 ] && [ $((sayac % 10)) -eq 0 ]; then sleep 1; fi
done
if [ "$sinir_kodu" = "429" ]; then
  if grep -qi '^retry-after:' "$GECICI/baslik"; then
    basarili "429 ve Retry-After geldi ($sayac. ek istekte; sınır dakikada $SINIR)"
  else
    dustu "429 geldi ama Retry-After başlığı yok"
  fi
  if grep -qi '^www-authenticate:' "$GECICI/baslik"; then dustu "429 yanıtı WWW-Authenticate taşıyor"; fi
elif [ "$YAKLASIK" -eq 1 ]; then
  uyari "$EN_COK ek istekte 429 gelmedi (son durum $kod); Cloudflare'in hız sınırı bağı geç eşitlendiği için düşüş sayılmadı"
else
  dustu "$EN_COK ek istekte 429 gelmedi (son durum $kod)"
fi

# 2. Hiçbir yanıt 401 değil
yetkisiz=$(grep -c '^401$' "$GECICI/kodlar")
toplam=$(wc -l < "$GECICI/kodlar" | tr -d ' ')
if [ "$yetkisiz" -eq 0 ]; then basarili "$toplam yanıtın hiçbiri 401 değil"; else dustu "$toplam yanıtın $yetkisiz tanesi 401 döndü"; fi

if [ "$DUSEN" -eq 0 ]; then
  echo "Duman sınaması geçti."
  exit 0
fi
echo "Duman sınaması düştü: $DUSEN denetim." >&2
exit 1
