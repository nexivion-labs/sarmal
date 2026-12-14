# Gizlilik Politikası · Privacy Policy

**Yürürlük tarihi:** 2026-08-23 · **Effective date:** 2026-08-23

**Son değişiklik:** 2026-12-12, *Uzak MCP sunucusu* bölümü eklendi ve bu bölüm taslaktır · **Last changed:** 2026-12-12, the *Remote MCP server* section was added and is a draft

---

## Türkçe

### Kısa cevap

Sarmal hiçbir veri toplamaz. Motor sizin makinenizde koşar, planınız makinenizden
çıkmaz ve eklenti hiçbir sunucuya bağlanmaz. Hesap açmanız gerekmez, kimlik
vermeniz gerekmez ve kullanım istatistiği toplanmaz. Bu hüküm yerel kullanım
içindir. İnternete açık uzak MCP sunucusunun kodu IP adresinizi hız sınırı için
kullanır, sunucunun koştuğu Cloudflare de kendi günlüklerini tutar. Ayrıntısı
aşağıdaki *Uzak MCP sunucusu* bölümündedir.

### Hangi veri toplanır

Hiçbiri. Sarmal eklentisi ve makinenizde koşan yerel Sarmal MCP sunucusu
şunların hiçbirini toplamaz: kişisel bilgi, dosya içeriği, dosya adı, proje adı,
kaynak kod, kullanım istatistiği, hata raporu, cihaz kimliği ve ağ adresi. Uzak
MCP sunucusu bu listenin dışındadır; onu aşağıdaki *Uzak MCP sunucusu* bölümü
anlatır.

### Bu iddia nasıl ölçüldü

İddia beyan değil ölçümdür ve ölçüm 2026-08-23 tarihinde yayımlanan paket
üzerinde yapılmıştır. Paketlenmiş eklenti gövdesinde hiçbir ağ istemcisi
bulunmamaktadır; gövde bir tane bile süreç çağırma kaydı taşımaz ve içindeki tek
adresler, gömülü sözdizimi tablolarının içinde metin olarak duran belge
bağlantılarıdır. Eklentinin çalışma zamanı bağımlılığı listesi boştur, yani
kurulum sırasında paket bildirimine kayıtlı ayrı bir üçüncü taraf paketi
indirilmez; buna karşılık derlenmiş eklenti gövdesine esbuild tarafından yedi
açık kaynak kitaplığın (highlight.js, markdown-it, linkify-it, mdurl,
entities, punycode.js, uc.micro) kaynak kodu gömülüdür ve bu kod kurulumla
birlikte makinenize inmektedir. Bu kitaplıkların hiçbiri ağ istemcisi
içermez, süreç çağırmaz ve veri toplamaz; sürüm, telif sahibi ve lisans
bilgileri tam olarak `NOTICE.md` dosyasında ve paketle birlikte giden
`eklenti/LICENSE.md` dosyasında beyan edilmiştir. Aynı ölçümü siz de
yapabilirsiniz: paketin içindeki tek gövde dosyasında bir ağ istemcisi ya da
süreç çağrısı arayın; gömülü kitaplıkların izlerini de aynı dosyada
`node_modules/<paket>/` biçimindeki yol dizelerini arayarak görebilirsiniz.

### Verileriniz nerede işlenir

Yalnız kendi makinenizde. Sarmal, açık `.sar` dosyalarınızı okur, planınızı
diskinizle karşılaştırır ve sonucu editörünüzün panellerinde gösterir. Bu işlem
tamamen yereldir; ne bir sunucuya istek gider ne de bir sonuç dışarıya yazılır.

### Üçüncü taraflarla paylaşım

Yoktur. Paylaşılacak bir veri toplanmadığı için paylaşım da yoktur.

### Saklama süresi

Sarmal hiçbir veriyi saklamaz. Ürettiği tek çıktı sizin kendi deponuzdaki
dosyalardır ve onların sahibi sizsiniz.

### Dürüst açıklama: depodaki tek dış bağlantı

Sarmal'ın kaynak deposunda bir dış model sağlayıcısına giden bir köprü dosyası
bulunmaktadır. Bu köprü yalnız geliştiricilerin kendi değerlendirme komutuyla
çalışır, bir anahtar verilmediğinde hiçbir şey yapmaz ve **yayımlanan eklenti
paketine girmez**. Ölçüm bunu göstermektedir: paketin dosya listesinde köprü
dosyası yoktur ve paketlenmiş gövde köprüye ait tek bir satır taşımaz. Bu
paragraf, "hiçbir ağ çağrısı yok" cümlesinin arkasındaki tek nüansı gizlememek
için yazılmıştır.

### Uzak MCP sunucusu

> 🚧 **Taslak.** Uzak sunucu 2026-12-12 tarihinde ilk kez yayımlandı. Hız
> sınırıyla ilgili iki ölçüm dışında bu bölümdeki hiçbir ifade canlı sunucu
> üzerinde ölçülmedi. Kaynak kodu okunarak ya da yerel denemeyle
> doğrulanan ifadeler *(kodla doğrulandı)* diye, ölçülmeyen ifadeler ise
> **doğrulanmadı** diye işaretlidir.

> 📌 **Şerh: Cloudflare istek günlükleri açık tutulur.** Kurucu, bir sorun
> çıktığında izini sürebilmek için uzak sunucunun Cloudflare istek günlüklerini
> bilerek açık tutmaya karar verdi (2026-12-12). Bu günlükler ziyaretçinin IP
> adresini taşıyabilir ve en çok 7 gün saklanır. Günlükleri Cloudflare tutar;
> bu bilgiler Cloudflare'in belgesinden okundu, canlı hesapta ölçülmedi
> (kaynak aşağıdaki *Cloudflare'in kendi günlükleri vardır* paragrafında).

Yukarıdaki "hiçbir veri toplanmaz" hükmü yerel eklenti ve yerel MCP sunucusu
içindir. Sarmal'ın ayrıca internete açık, salt okunur bir uzak MCP sunucusu
vardır ve bu sunucu Cloudflare Workers üzerinde koşar. Sunucunun kaynak kodu
`urun/cekirdek/src/uzak/` dizinindedir. Bu bölüm o sunucunun gerçekte ne
yaptığını anlatır.

**Hesap yoktur.** Sunucu kullanıcı hesabı açmaz; ad, e-posta adresi ya da parola
istemez. Yayındaki yapılandırmada istek anahtarsız kabul edilir; bu,
`wrangler.jsonc` içindeki `ERISIM_KIPI: acik` ayarından gelir. Ayar verilmezse
kodun varsayılanı anahtarlı kiptir ve her istek geçerli bir anahtar ister *(kodla
doğrulandı: `isleyici.ts`)*.
Sunucuyu işletenin dağıtabileceği isteğe bağlı bir erişim anahtarı vardır. Bu
anahtar bir hesap değildir, yalnız hız sınırını kaldırır ve sunucu onu SHA-256
özeti üzerinden karşılaştırır *(kodla doğrulandı: `dogrulayici.ts`)*.

**Sarmal'ın kodu IP adresini yalnız hız sınırı için kullanır.** Bu hüküm
Sarmal'ın kendi kodu içindir. Sunucu Cloudflare üzerinde koştuğu ve gözlem açık
olduğu için IP adresi Cloudflare'in günlüklerine de geçebilir: Cloudflare'in
belgesine göre bu günlükler istemci IP adresini taşıyabilir (aşağıdaki
*Cloudflare'in kendi günlükleri vardır* paragrafı).
Sunucu, Cloudflare'in ilettiği `CF-Connecting-IP` başlığını yalnız hız
sınırının anahtarı olarak kullanır. IPv6 adreslerinde anahtar olarak adresin /64 öneki alınır. Kod, IP
adresini bunun dışında hiçbir yerde okumaz, yazmaz ve yanıta koymaz *(kodla
doğrulandı: `isleyici.ts` içinde `sinirAnahtari` ve `sinirla`)*. Sınır, IP başına
dakikada 10 istek olarak ayarlıdır ve sayaç Cloudflare'in hız sınırı bağında 60
saniyelik bir pencereyle tutulur. Canlı sunucuda iki ölçüm yapıldı ve sonuçları
birbirini tutmuyor. İlk yayından sonraki ölçümde ardışık 41 isteğin hepsi 200
aldı. 2026-12-12 tarihli sonraki yayının duman sınamasında ise sınırı aşan istek
23. ek istekte 429 ve `Retry-After` aldı. Yani sınır canlıda işliyor, fakat
dakikada 10 değerinden gevşek ve tutarsız sayıyor; bunun nedeni
**doğrulanmadı**. Cloudflare'in bu sayacı hangi biçimde ve ne kadar süre
tuttuğu da **doğrulanmadı**.

Cloudflare'in hız sınırı bağı tanımlı değilse, örneğin sunucu Node kabuğunda
çalışırken, sayaç sunucunun kendi belleğinde tutulur. Bu sayaç IP adresini
(IPv6'da /64 önekini) anahtar olarak bellekte saklar, 10.000 farklı anahtara
ulaşınca tümüyle boşaltılır ve süreç yeniden başlayınca silinir; diske yazılmaz
*(kodla doğrulandı: `isleyici.ts` içinde `bellekHizSiniri`)*. Yayındaki
yapılandırmada iki bağ da tanımlıdır.

Bundan ayrı olarak bütün anahtarsız isteklere birlikte uygulanan ortak bir sınır
vardır: dakikada 50 istek. Bu sınırın anahtarı IP adresi değil, tek bir sabit
değerdir *(kodla doğrulandı: `isleyici.ts` içinde `KURESEL_SINIR` ve
`wrangler.jsonc`)*. `wrangler.jsonc` içindeki açıklamaya göre iki sınır da her
Cloudflare konumunda ayrı sayılır; Cloudflare'in sayımı gerçekten konum başına
yaptığı **doğrulanmadı**.

**Claude üzerinden gelen isteklerde görülen IP sizin değil, Anthropic'indir.**
Anthropic'in belgesine göre claude.ai bağlayıcıları Anthropic'in altyapısında
koşar ve sunucuya yalnız IPv4 ile bağlanır; Claude Code ise kullanıcının kendi
makinesinden bağlanır. Bu yüzden sunucu, claude.ai üzerinden gelen bir isteğin
IP adresi olarak sizin adresinizi değil, Anthropic'in çıkış adresini görür
*(Anthropic belgesine göre; canlı sunucuda ölçülmedi)*. Kaynak:
<https://claude.com/docs/connectors/building/troubleshooting>

**Gönderdiğiniz araç girdileri yalnız o isteğin cevabı için işlenir.** Örneğin
denetlenmek üzere gönderdiğiniz `.sar` metni bellekte denetlenir ve cevap size
döner. Uzak kip dosya yazan ve alt süreç açan araçları kapatır *(kodla
doğrulandı: `isleyici.ts` içindeki `KAPALI_ARACLAR`; `iskelet` aracı önceden
üretilmiş indeksten cevap verir)*. Motorun öteki kod yollarının hiçbirinin diske
yazmadığı ayrıca **doğrulanmadı**. Sunucu çalışırken dışarıya istek atmaz *(kodla
doğrulandı: `src/uzak/` altında dış istek yalnız `dogrulayici.ts` ve `oturum.ts`
içindedir)*. İki istisna vardır. `DOGRULAMA_ADRESI` ayarı verildiğinde erişim
anahtarı o adrese sorulur. Oturumlu kip açıldığında ise `oturum.ts`, yetkilendirme
sunucusunun anahtar kümesini `OAUTH_JWKS_ADRESI` adresinden okur ya da belirteci
`OAUTH_IC_GOZLEM_ADRESI` ucuna sorar. Bu ayarların hiçbiri varsayılan
yapılandırmada yoktur *(kodla doğrulandı: `wrangler.jsonc`)*. Bir
araç hata verirse hata nesnesi Cloudflare günlüğüne yazılır. Bu nesnenin
girdinizden parça taşıyıp taşımadığı **doğrulanmadı**.

**Sunulan veri herkese açıktır.** Sunucu yalnız bu açık deponun önceden üretilmiş
indeksini sunar. Özel depo okumaz ve GitHub anahtarı taşımaz *(kodla doğrulandı:
`worker.ts`)*.

**Cloudflare'in kendi günlükleri vardır.** Sunucunun yapılandırmasında gözlem
açıktır (`"observability": { "enabled": true }`) ve Cloudflare kendi istek ve
çağrı günlüklerini tutar. Cloudflare'in Workers Logs belgesine göre bu
günlükler her çağrıda istek adresini, yöntemini ve başlıklarını tutar ve
`cf-connecting-ip` gibi başlıklardaki istemci IP adresini taşıyabilir; istek
gövdesini ve yanıtı tutmaz. Örnekleme oranının varsayılanı 1'dir, yani bütün
istekler kaydedilir; bu sunucunun yapılandırması oranı değiştirmez. Günlükler en
çok 7 gün saklanır. Bu bilgiler belgeden okundu (2026-12-12), canlı hesapta
ölçülmedi. Kaynak:
<https://developers.cloudflare.com/workers/observability/logs/workers-logs/> Cloudflare'in bu günlüklerdeki veri işleyişi Cloudflare'in
kendi gizlilik politikasına tabidir.

**Üçüncü taraflarla paylaşım.** Sarmal'ın kodu istek verisini, yukarıdaki
`DOGRULAMA_ADRESI` istisnası dışında, hiçbir üçüncü tarafa göndermez *(kodla
doğrulandı)*. Altyapı sağlayıcısı olarak Cloudflare istekleri
taşır ve işler; Cloudflare tarafındaki işleyiş **doğrulanmadı**.

**Saklama süresi.** Sarmal'ın kodu istek verisini kalıcı olarak saklamaz; bağ
tanımlı değilken kullanılan bellek sayacı yalnız IP anahtarını ve yalnız bellekte
tutar *(kodla doğrulandı)*. Cloudflare günlükleri, Cloudflare'in belgesine
göre en çok 7 gün saklanır. Hız sınırı sayacının saklama süresi
**doğrulanmadı**.

**Oturumlu kip bu bölümün kapsamı dışındadır.** Ayrı bir taslakta, varsayılan
olarak kapalı bir oturum açma kipi hazırlanmaktadır. O kip açılmadan önce bu
bölüm güncellenir.

### KVKK (6698 sayılı Kişisel Verilerin Korunması Kanunu)

> ⚖️ **HUKUK İNCELEMESİ BEKLİYOR.** Aşağıdaki üç başlık bilerek boş
> bırakılmıştır. Bir hukukçu doldurmadan bu bölüm geçerli sayılmaz.

#### Veri sorumlusu

⚖️ HUKUK İNCELEMESİ BEKLİYOR

#### VERBİS kaydı

⚖️ HUKUK İNCELEMESİ BEKLİYOR

#### Yurt dışına aktarım

⚖️ HUKUK İNCELEMESİ BEKLİYOR

### İletişim

Gizlilikle ilgili her soru, [`SECURITY.md` → İletişim](SECURITY.md#iletisim) bloğundaki GitHub özel bildirim kanalıyla iletilir: <https://github.com/nexivion-labs/sarmal/security/advisories/new>

### Bu politika değişirse

Değişiklik bu dosyanın kendisine yazılır ve deponun geçmişinde görünür. Sarmal
sizin veriniz hakkındaki hükmünü sessizce değiştiremez, çünkü bu dosya deponun
kök yüzeyleri arasında ilan edilmiştir ve bir nöbet onun yerinde durduğunu her
işlemede denetler.

---

## English

### Short answer

Sarmal collects no data. The engine runs on your machine, your plan never leaves
it, and the extension connects to no server. No account is required, no identity
is requested, and no usage statistics are gathered. This applies to local use:
the code of the internet-facing remote MCP server uses your IP address for rate
limiting, and Cloudflare, which runs the server, keeps its own logs. The details
are in the *Remote MCP server* section below.

### What data is collected

None. Neither the Sarmal extension nor the local Sarmal MCP server running on
your machine collects any of the following: personal information, file contents,
file names, project names, source code, usage statistics, crash reports, device
identifiers, or network addresses. The remote MCP server is outside this list; the
*Remote MCP server* section below describes it.

### How this claim was measured

The claim is a measurement, not an assertion, and it was taken on 2026-08-23
against the published package. The packaged extension bundle contains no network
client whatsoever; it carries not a single process-spawning call, and the only
addresses inside it are documentation links sitting as plain text within embedded
syntax tables. The extension's runtime dependency list is empty, so installing it
does not download any separate third-party package listed in the manifest;
however, the source code of seven open-source libraries (highlight.js,
markdown-it, linkify-it, mdurl, entities, punycode.js, uc.micro) is embedded by
esbuild into the compiled extension bundle, and that code does land on your
machine at install time. None of these libraries contains a network client,
spawns a process, or collects data; their versions, copyright holders, and
license terms are declared in full in `NOTICE.md` and in the shipped
`eklenti/LICENSE.md`. You can repeat this measurement yourself: search the
single bundle file inside the package for a network client or a process call;
you can also see the traces of the embedded libraries by searching the same
file for path strings shaped like `node_modules/<package>/`.

### Where your data is processed

Only on your own machine. Sarmal reads the `.sar` files you have open, compares
your plan against your disk, and shows the result in your editor's panels. The
whole operation is local; no request leaves and no result is written outward.

### Sharing with third parties

None. No data is collected, so there is nothing to share.

### Retention

Sarmal retains nothing. Its only output is the files in your own repository, and
you own those.

### Honest disclosure: the one outbound bridge in the repository

Sarmal's source repository contains a bridge file that talks to an external model
provider. That bridge runs only under the maintainers' own evaluation command,
does nothing without a key, and **is not included in the published extension
package**. The measurement shows this: the package file listing contains no
bridge file, and the packaged bundle carries not one line belonging to it. This
paragraph exists so that the single nuance behind "no network calls" is not
hidden.

### Remote MCP server

> 🚧 **Draft.** The remote server was first published on 2026-12-12. Apart
> from the two rate-limit measurements, no statement in this section was measured
> against the live server. Statements checked by reading
> the source code or by a local run are marked *(verified in code)*; statements
> that were not measured are marked **unverified**.

> 📌 **Note: Cloudflare request logs are kept on.** The founder decided on
> 2026-12-12 to keep the remote server's Cloudflare request logs on on purpose,
> so that any problem can be traced. These logs may hold the visitor's IP address
> and are kept for at most 7 days. Cloudflare keeps the logs; this was read from
> Cloudflare's documentation, not measured on the live account (source in the
> *Cloudflare keeps its own logs* paragraph below).

The "no data is collected" ruling above covers the local extension and the local
MCP server. Sarmal also has an internet-facing, read-only remote MCP server that
runs on Cloudflare Workers. Its source code lives in `urun/cekirdek/src/uzak/`.
This section describes what that server actually does.

**There are no accounts.** The server creates no user accounts and asks for no
name, email address or password. In the published configuration it accepts
requests without a key; this comes from the `ERISIM_KIPI: acik` setting in
`wrangler.jsonc`. Without that setting the code defaults to keyed mode, where
every request needs a valid key *(verified in code: `isleyici.ts`)*. The operator may hand out an optional access key. That key is
not an account; it only lifts the rate limit, and the server compares it through
its SHA-256 digest *(verified in code: `dogrulayici.ts`)*.

**Sarmal's code uses your IP address only for rate limiting.** This statement
covers Sarmal's own code. Because the server runs on Cloudflare with
observability enabled, the IP address can also reach Cloudflare's logs; according to
Cloudflare's documentation those logs can hold the client IP address (see the
*Cloudflare keeps its own logs* paragraph below). The
server uses the `CF-Connecting-IP` header passed on by Cloudflare only as the key
of its rate limit. For IPv6 addresses the key is the address's /64 prefix. The
code does not read, write or return the IP address anywhere else *(verified in
code: `sinirAnahtari` and `sinirla` in `isleyici.ts`)*. The limit is configured as
10 requests per minute per IP, and the counter is kept in Cloudflare's
rate-limit binding with a 60-second window. Two measurements were taken on the
live server and they disagree. After the first publication, all of 41
consecutive requests got 200. In the smoke test of the later publication on
2026-12-12, the over-limit request got 429 and `Retry-After` on the 23rd extra
request. So the limit does work on the live server, but it counts more loosely
than 10 per minute and not consistently; the reason is **unverified**. How and
for how long Cloudflare keeps that counter is also **unverified**.

If Cloudflare's rate-limit binding is not defined, for example when the server
runs in the Node shell, the counter is kept in the server's own memory. That
counter holds the IP address (for IPv6, its /64 prefix) as a key in memory, is
cleared entirely once it reaches 10,000 distinct keys, and is lost when the
process restarts; it is not written to disk *(verified in code: `bellekHizSiniri`
in `isleyici.ts`)*. In the published configuration both bindings are defined.

Separately, a shared limit applies to all keyless requests together: 50 requests
per minute. Its key is a single fixed value, not an IP address *(verified in
code: `KURESEL_SINIR` in `isleyici.ts` and `wrangler.jsonc`)*. According to the
comment in `wrangler.jsonc`, both limits are counted separately in each
Cloudflare location; whether Cloudflare really counts per location is
**unverified**.

**For requests made through Claude, the IP seen is Anthropic's, not yours.**
According to Anthropic's documentation, claude.ai connectors run on Anthropic's
infrastructure and reach the server over IPv4 only, while Claude Code connects
from the user's own machine. So for a request coming through claude.ai the server
sees Anthropic's outbound address rather than yours *(according to Anthropic's
documentation; not measured on the live server)*. Source:
<https://claude.com/docs/connectors/building/troubleshooting>

**Tool inputs you send are processed only to answer that request.** For example,
a `.sar` text you send for checking is checked in memory and the answer is
returned to you. Remote mode closes the tools that write files or spawn processes *(verified in
code: `KAPALI_ARACLAR` in `isleyici.ts`; the `iskelet` tool answers from the
prebuilt index)*. That no other engine code path writes to disk is
**unverified**. The server sends no outbound requests while running *(verified in
code: outbound requests under `src/uzak/` exist only in `dogrulayici.ts` and
`oturum.ts`)*. There are two exceptions. When the `DOGRULAMA_ADRESI` setting is
given, the access key is checked against that address. When session mode is
turned on, `oturum.ts` reads the authorization server's key set from
`OAUTH_JWKS_ADRESI` or checks the token at the `OAUTH_IC_GOZLEM_ADRESI`
endpoint. The default configuration sets none of these *(verified in code:
`wrangler.jsonc`)*. If a tool fails, the error
object is written to the Cloudflare log. Whether that object carries any part of
your input is **unverified**.

**The data it serves is public.** The server serves only a prebuilt index of
this public repository. It reads no private repositories and holds no GitHub key
*(verified in code: `worker.ts`)*.

**Cloudflare keeps its own logs.** Observability is enabled in the server's
configuration (`"observability": { "enabled": true }`), and Cloudflare keeps its
own request and invocation logs. According to Cloudflare's Workers Logs
documentation, these logs record each invocation's request URL, method and
headers, and can hold the client IP address in headers such as
`cf-connecting-ip`; they do not record the request body or the response. The
default sampling rate is 1, so every request is logged; this server's
configuration does not change the rate. Logs are kept for at most 7 days. This
was read from the documentation (2026-12-12), not measured on the live account.
Source: <https://developers.cloudflare.com/workers/observability/logs/workers-logs/> Cloudflare's handling of the data in those logs is governed by
Cloudflare's own privacy policy.

**Sharing with third parties.** Apart from the `DOGRULAMA_ADRESI` exception
above, Sarmal's code sends request data to no third party *(verified in code)*. As the infrastructure provider, Cloudflare carries
and processes the requests; the handling on Cloudflare's side is **unverified**.

**Retention.** Sarmal's code does not store request data permanently; the
in-memory counter used when no binding is defined holds only the IP key, and only
in memory *(verified in code)*. According to
Cloudflare's documentation, Cloudflare's logs are kept for at most 7 days. The
retention of the rate-limit counter is **unverified**.

**Sign-in mode is outside this section.** An optional sign-in mode, off by
default, is being prepared in a separate draft. This section will be updated
before that mode is turned on.

### KVKK (Turkish Personal Data Protection Law No. 6698)

> ⚖️ **AWAITING LEGAL REVIEW.** The three headings below are intentionally left
> empty. This section is not valid until a lawyer completes it.

#### Data controller

⚖️ AWAITING LEGAL REVIEW

#### VERBIS registration

⚖️ AWAITING LEGAL REVIEW

#### Cross-border transfer

⚖️ AWAITING LEGAL REVIEW

### Contact

Any privacy question is sent through the GitHub private reporting channel in [`SECURITY.md` → Contact](SECURITY.md#iletisim): <https://github.com/nexivion-labs/sarmal/security/advisories/new>

### If this policy changes

Any change is written into this file and becomes visible in the repository's
history. Sarmal cannot quietly change its ruling about your data, because this
file is declared among the repository's root surfaces and a guard verifies that
it is in place on every commit.
