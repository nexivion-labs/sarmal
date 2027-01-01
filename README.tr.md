<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Sarmal

🇬🇧 [**Read in English**](README.md) · 🇹🇷 Türkçe

[![kapı](https://github.com/nexivion-labs/sarmal/actions/workflows/kapi.yml/badge.svg)](https://github.com/nexivion-labs/sarmal/actions/workflows/kapi.yml)

## İNSAN MAKİNİST, AI HIZLI TREN, SARMAL HEDEFE SAPMADAN GÖTÜREN RAY

Sarmal, bir yazılım projesinin planını, kurallarını ve kararlarını `.sar` dosyalarında tutan açık kaynak bir spesifikasyon (spec) dilidir. Bu dosyalar insan için okunur, makine için denetlenebilir: motor her kaydetmede planı diskle karşılaştırır, VS Code eklentisi sonucu siz yazarken gösterir, MCP sunucusu aynı bilgiyi yapay zekâ ajanlarına verir. Sarmal kod üretmez; kodun neden ve hangi sırayla yazıldığını kaybolmaz hâle getirir.

Eklenti [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=nexivion-labs.sarmal) üzerindedir ve `code --install-extension nexivion-labs.sarmal` komutuyla kurulur. Komut satırı ile MCP sunucusu bu deponun klonuyla gelir.

## Neden Sarmal

Her programlama dili, bir avuç karardan ve kuraldan, yani bir spesifikasyondan doğar. Flutter bunun en çarpıcı örneğidir: Google'ın mühendisleri aynı işi aynı anda birçok platform için yapmak zorundaydı; platformlar arasındaki bağımlılıkları kurallara bağladılar, kuralları otomatikleştirdiler ve tek koddan birçok platforma yazan bir spesifikasyon doğdu. Sarmal aynı yoldan geldi, ama tek bir insan için: bir kurumun yüzlerce mühendisinin değil, tek bir geliştiricinin kendi kararlarını ve kurallarını kendi dilinde düzenleyebilmesi için.

Her işin planında bir ağaç vardır. Tohum niyettir; kök salar, gövde büyür, dallar açılır, yapraklar çıkar ve iş meyve verir. Sarmal'da Bloklar gövde, Katmanlar dal, AltKatmanlar ince dal, Adımlar yaprak, Meyveler ise işin sonunda ortaya çıkan ürünlerdir. Flutter Widget ağacıyla arayüzü nasıl düzene koyduysa, Sarmal da işin ağacını öyle düzene koyar: Flutter'ın arayüze yaptığını Sarmal projenin kendisine yapıyor.

Kuralları uzun süre basit Markdown dosyalarında yazdık ve yapay zekâ ajanlarının onlara uymadığını gördük, çünkü kuralları denetleyen kimse yoktu. Bu denetimi en iyi yapacak olan makinedir: deterministiktir, aynı soruya her seferinde aynı cevabı verir, yorulmaz, unutmaz, göz yummaz.

Sarmal'ı en iyi anlatan cümle şudur: yapay zekâ hızlı tren, insan makinist, Sarmal ray. Tren ne kadar hızlı giderse gitsin raydan çıkmamalıdır; makinist yönü belirler, ray treni ve içindeki insanları güvende tutar. Ray Git ile birleştiğinde her karar ve her adım iz bırakır.

## Hangi derdi çözüyor

Yapay zekâ ajanlarıyla çalışan bir projede plan sohbette kalır, karar bir önceki oturumun bağlamında kalır, kod plandan önde koşar ve üç hafta sonra kimse hangi işin neden yapıldığını söyleyemez. Ajan her oturuma sıfırdan başlar, insan bağlamı yeniden anlatır ve anlatılan şey her seferinde biraz değişir. Sorun ajanın zekâsı değil, projenin hafızasının makinenin okuyamadığı yerlerde durmasıdır.

Sarmal bu hafızayı tek bir kaynağa indirir. Plan dört eksende yazılır: zaman (Faz), iş (Blok), teknoloji (Katman) ve akış (Adım). Her Adım görevini, kabul ölçütünü, sınırını, dayandığı kararı ve ürettiği dosyayı beyan eder. Kararlar gerekçesiyle kaydedilir, kurallar tek bir kanonda toplanır ve motor bütün bu beyanları gerçekle karşılaştırır: ilan edilen dosya diskte var mı, tamamlandı denen iş kanıt taşıyor mu, atıf verilen karar gerçekten tanımlı mı, açılan klasör ilan edilmiş mi.

## Nasıl çalışıyor: gerçek bir örnek

Doğuş paketiyle doğan küçük bir proje teknolojisini ve takımını ilan etmiş olsun. İkinci Faz kendi dosyasında açılır ve ilk gerçek iş o Fazın gövdesine yazılır (`is/plan/faz/2_randevu.sar`):

```sar
Faz( kod: FAZ-RANDEVU-UC, ad: "Randevu Ucu Mevsimi" ) {
  -->|
    ## Amaç
    Müşteri telefon açmadan randevu alır.
    ## Kapsam
    Randevu oluşturan ucu kapsar. Ödemeyi kapsamaz.
    ## Sonuç
    Geçerli bir istek randevu oluşturur ve bir sınama bunu kanıtlar.
  |<--
  Blok( kod: BLK-RANDEVU-API, ad: "Randevu Ucu", ne: "Randevu oluşturma ucunun yazımı" ) {
    Katman( kod: KAT-RANDEVU-ARKAYUZ, ad: "Arka Yüz", takım: TAKIM-ARKAYUZ ) {
      AltKatman( kod: ALT-RANDEVU-UC, ad: "Uç", departman: kodlama ) {

        Adım( kod: ADM-RANDEVU-01, ad: "Randevu ucu", durum: tamamlandı,
          görev: "POST /randevu ucunu yaz",
          kabul: [ "uç 201 döner" ],
          üretir: [ Meyve( kod: MYV-RANDEVU-UC, tür: Kod, dosya: "src/randevu.ts" ) ] )

        Adım( kod: ADM-RANDEVU-02, ad: "Randevu sınaması", durum: geliştirmede,
          bağımlı: [ ADM-RANDEVU-01 ], referans: [ KRR-RANDEVU-03 ],
          görev: "Ucun sınamasını yaz",
          kabul: [ "sınama yeşil" ] )
      }
    }
  }
}
```

Birinci Adım tamamlandı diyor ama `src/randevu.ts` diskte yok; ikinci Adım hiç yazılmamış bir karara atıf veriyor. `sarmal denetle .` bunu şöyle bildirir (çıktı gerçektir, yalnız iki hata gösterilmiş ve satırlar kırılmıştır):

```
✖ is/plan/faz/2_randevu.sar:20:52 [kırık-referans] 'referans: KRR-RANDEVU-03' hedefi çözülmüyor —
  bu KOD hiçbir .sar'da tanımlı değil.
✖ is/plan/faz/2_randevu.sar:17:21 [meyve-dosyası-eksik] Meyve "MYV-RANDEVU-UC" (tür: Kod) dosya-zorunlu
  bir teslim ama beyan edilen yol diskte çözülmüyor ("src/randevu.ts"). Bu türlerde proje kökü içinde
  çözülen somut bir yol beyan edilmek zorundadır.
```

Dosya yazılıp atıf düzeltildiğinde motor bu kez başka bir şeyi fark eder: `src/` klasörü diskte var ama projenin giriş dosyasında ilan edilmemiştir.

```
✖ src/ [beyansız-yapı] 'src/' diskte var ama randevu_anadizin.sar'da ilan edilmemiş — açılan her
  klasör giriş dosyasında bildirilmelidir; ilansız yapı zamanla plandan kopar.
   ↳ randevu_anadizin.sar'a ekle: Kitaplık( kod: KTP-…, yol: "src/", ne: "…" ) — ya da klasörü kaldır.
```

Klasör ilan edilince karne temizdir: yirmi üç düğüm, üç Adım, sıfır hata ve sıfır uyarı. Plan yalan söyleyemez, disk de; ikisi ayrıştığında bunu bir insanın fark etmesi gerekmez.

Aynı plan editörde de yaşar: Yol Haritası ağacı, Mini Graf ve Sinyaller sekmesi aynı kaynağı okur, dosya kaydedildiği anda tanı düşer.

![Örnek Visual Studio Code'da: solda Yol Haritası ile Mini Graf, sağda iki hatası kendi satırında işaretlenmiş plan](urun/eklenti/medya/ekran/editor.png)

Aynı pencerenin uçbiriminde `sarmal denetle .` komutu. Görüntü koşunun tamamıdır:

![Örnek için sarmal denetle komutunun tam çıktısı: iki hata, karne ve açık kalan Adım](urun/eklenti/medya/ekran/denetle.png)

## Editörde

Eklenti planı kodun yanına çizer. Panelinde beş sekme vardır. **Ray** sekmesinde Yol Haritası fazları, blokları ve adımları durumlarıyla listeler, Mini Graf bunların birbirine nasıl bağlandığını çizer. **Tren** yapay zekâ ajanlarını ve sürmekte olan adımları gösterir. **Makinist** sizi bekleyenleri toplar: onaylar, hatırlatıcılar ve fikirler. **Sinyaller** bulguları Dur, Dikkat ve Bilgi bantlarında listeler; bir bulguya tıklandığında editör o satırı açar. **Ayarlar** panelin kendi ayarlarını taşır. Gerisini [eklentinin beniokusu](urun/eklenti/README.md) anlatır.

## Tek çatı altında bir şirket

Birden çok proje tek bir çalışma alanında yaşayabilir ve çalışma alanı bir şirket olarak doğurulabilir:

```sh
sarmal doğuş liman --tur sirket --ad "Liman Yazılım" --ofisler randevu,fatura --zemin platform,ortak --ofis-klasoru ofisler --numarali
```

Komut bir bina doğurur. En üst kat yönetimdir: şirketin yasası, işi ve denetimi oradadır. Onun altındaki katta ofisler durur ve her proje bir ofisin içinde, kendi klasöründe ve kendi giriş dosyasıyla yaşar. Zemin katı bütün ofislerin dayandığı ortak omurgayı taşır. Yol Haritası katları bu sırayla gösterir ve her ofisin projelerini ve açık işini sayar.

![Yol Haritasında bir şirket binası: üstte üç kuvvetiyle yönetim katı, altında projeleriyle iki ofis ve ortak zemin katı](urun/eklenti/medya/ekran/building.png)

## Çalışma ağacı

Sarmal'da her şey bir ağaçtır ve ağacın kökü projenin giriş dosyasıdır. Doğuş paketiyle doğan bir proje diskte şöyle durur:

```
randevu/
├── randevu_anadizin.sar        giriş: Proje → Kitaplık → Raf, Teknoloji ve Takım burada ilan edilir
├── is/                         işin kitaplığı
│   ├── plan/faz/               her Faz sıra önekli kendi dosyasında: Faz → Blok → Katman → AltKatman → Adım
│   │   ├── 1_dogus.sar
│   │   └── 2_randevu.sar
│   └── durum/durum_devir.sar   nerede kaldık: oturum sonu devir kaydı
├── ogreti/ogrenme/             dersler ve geribildirim; Bellek buradan Beceriye yükselir
├── oz/siniflama/isaretci.json  tip kanonu işaretçisi; eklenti kanon kaydını bu raftan çözer
├── CLAUDE.md · AGENTS.md       ajan yönergesi (ikisi bayt özdeş ikizdir)
├── .mcp.json                   Sarmal MCP sunucusunun kaydı — ajan araçlara buradan bağlanır
├── .claude/                    settings.json ve kanca/: denetim kapısı ile doğuş kilidi
├── .gitignore                  "!*.sar" istisnası; küresel yok sayma plan hafızasını yutamaz
└── src/                        kod; diskte açılan her klasör giriş dosyasında ilan edilmek zorundadır
```

Çizimdeki `2_randevu.sar` ile `src/` klasörü işin kendisine aittir; geri kalan on üç dosyanın
tamamını `dogus` aracı yazar ve hiçbiri elle kurulmaz. Çalışma alanı türü seçilirse
aynı paket iki kere doğar: bir kere çatı için, bir kere de çatının altındaki ilk proje için.

Mantık dört cümledir. Birincisi, yapı önce ilan edilir: giriş dosyası dallanan her klasörü Kitaplık, bir Kitaplığın içindeki her yaprak klasörü Raf olarak yazar ve ilansız klasör motor için drifttir. Kitaplık kademesi atlanamaz; kökün altına çıplak Raf dizilirse ağaç büyüdükçe giriş dosyası okunamaz bir liste hâline gelir. İkincisi, plan zamandan işe, işten teknolojiye, teknolojiden akışa iner: Faz bir mevsimdir, Blok tek kimlikli bir iş gövdesidir ve yaşadığı Fazın gövdesine sarılır, Katman bir Takıma ya da Teknolojiye bağlanır, AltKatman o teknolojinin içindeki konudur, Adım en küçük yürütme birimidir ve ürettiği Meyve diskte bir dosyaya çözülür. Üçüncüsü, her düğümün tekil bir kodu vardır ve düğümler yalnız kenarla bağlanır: `bağımlı` sırayı, `üretir` teslimi, `referans` dayanağı, `uygular` kuralı taşır; bir bağ tek yerde yazılır. Dördüncüsü, çalışma alanı birden çok projeyi kapsayabilir ve her proje kimliğini kendi kökünden türetir; bu depo da tam böyle yaşar: `is/` altındaki plan Sarmal'ın kendi ağacıdır.

## Ajanlar için ne değişiyor

Aynı dosyaları MCP sunucusu ajana on sekiz araçla açar. `sef` bir Adımın konisini, yani görevini, kabul ölçütünü, sınırını, dayanağını ve son koşu özetini tek istemde toplar; `gezin` bir kodun tanımını ve bütün atıflarını verir; `etki` bir düğüme dokununca hangi Adımların etkileneceğini söyler; `denetle-proje` bütün projenin hükmünü döndürür. Ajan dosya taramak yerine grafı sorar ve oturum değişince bağlam kaybolmaz, çünkü bağlam sohbette değil kaynaktadır. Üretici ile denetçi ayrıdır; bir Adımın kapanışı kanıt ister ve kanıt olmayan kapanışı motor gösterir.

## TEK TEKNOLOJİYLE, TEK AJANLA KÜÇÜK BİR PROJE YAPACAKSANIZ SARMAL SİZE TAVSİYE EDİLMEZ

Dürüst olalım: tek dilli, tek teknolojili, birkaç haftalık bir iş için Sarmal ağırdır. Yüz altmıştan çok maddelik bir kanon, iki yüze yakın tanı ve altı kademeli bir plan ağacı, üç ekranlık bir uygulamanın taşıyamayacağı bir törendir; o işte iyi bir README ve Git yeter. Sarmal'ın değeri üçüncü haftada, bir kararın gerekçesini ararken ya da kod plandan koptuğunda hissedilir; ondan önce yalnız bedelini ödersiniz.

## BİRDEN ÇOK YAPAY ZEKÂ AJANIYLA ON CİVARI TEKNOLOJİYİ BİR ARAYA GETİRİYORSANIZ YA DA SEKTÖREL VEYA KİŞİSEL BİR İŞLETİM SİSTEMİ KURUYORSANIZ SARMAL BUNUN İÇİN YAPILDI

Birden çok ajanın aynı planda çalıştığı, arka yüzden mobil uygulamaya, veritabanından altyapıya on civarı teknolojinin tek ürün içinde buluştuğu, kararların aylarca geçerli kalması gereken ve işin çoğunu ajanların yaptığı projelerde Sarmal tam yerindedir. Ajanlar dosya taramak yerine aynı grafı sorar, her teknoloji kendi Katmanında kendi Takımına bağlanır, kararlar gerekçesiyle kalır ve plan ile disk ayrıştığında motor bunu insana taşır. Bir işletmenin ya da bir kişinin bütün işini ajan kadrosuyla yürüten bir işletim sistemi kurmak isteyen için Sarmal o kadronun ortak dili ve denetçisidir; bu deponun kendisi o düzenin ilk örneğidir.

Beş yüz kişilik bir monorepo için yine değildir; orada olgun araçlar vardır ve Sarmal ikinci bir gerçek kaynağı olur. Git'e rakip değildir: Git satırın tarihini tutar, Sarmal aynı değişikliğin plan düzeyindeki anlamını. İş takip aracına da rakip değildir: iş listesi tutmaz, işin gerçekle tutarlılığını ölçer.

## Türkçe adların İngilizce karşılıkları

Sarmal iki dilli bir dildir: bir `.sar` dosyası Türkçe ya da İngilizce yazılabilir, iki yazım aynı ağaca çıkar ve Git her dosyayı yazıldığı dilde saklar. VS Code eklentisi bir projenin dosyalarını sizin dilinizde de gösterebilir; önce sorar, nelerin değiştiğini ve nasıl kapatılacağını [kendi beniokusu](urun/eklenti/README.md) anlatır. Bu depo kendi dosyalarını Türkçe tutar: plan, kanon, klasör adları ve kod kimliklerinin çoğu Türkçedir. Türkçe bilmeyen bir okur onları aşağıdaki iki tabloyla okur; İngilizce tanıtımda aynı tablolar yer alır.

| Türkçe | İngilizce | Anlamı |
|---|---|---|
| `Faz` | Phase | Zaman ekseni: büyüme dönemi; kardeş fazlar sırayla koşar |
| `Blok` | Block | İş ekseni: uçtan uca tek iş dilimi; bir Fazın gövdesinde yaşar |
| `Katman` | Layer | Teknoloji ekseni: bir Takıma ya da Teknolojiye bağlanır |
| `AltKatman` | Sublayer | Departman ekseni: planlama, kodlama, sınama, inceleme ya da güvenlik |
| `Adım` | Step | Akış: en küçük iş birimi, bir ajan oturumu |
| `Meyve` | Fruit | Adımın ürettiği teslim; diskte bir dosyaya çözülür |
| `Kitaplık` · `Raf` | Library · Shelf | Var olmadan önce ilan edilen dallanan klasör ve yaprak klasör |
| `Karar` · `Kural` · `Kapı` | Decision · Rule · Gate | Kayda geçmiş karar, kural düğümü ve kabul kapısı |
| `Etmen` · `Beceri` · `Tetikleyici` | Agent · Skill · Trigger | Kimin çalıştığı, ne bildiği ve o bilginin ne zaman devreye girdiği |
| `görev` · `kabul` · `sınır` | task · acceptance · boundary | Ne yapılacağı, nasıl sınanacağı ve neyin kapsam dışında kaldığı |
| `bağımlı` · `referans` · `üretir` | dependsOn · references · produces | Sırayı, dayanağı ve teslimi taşıyan kenarlar |
| `durum` | status | `beklemede` pending → `geliştirmede` in-progress → `tamamlandı` done; ayrıca `bloklu` blocked |
| `hata` · `uyarı` · `bilgi` | error · warning · info | Bir tanının üç düzeyi |

| Klasör | İngilizce | İçinde ne yaşar |
|---|---|---|
| `yasa/` | law | Kanon ve yönetişim kuralları |
| `oz/` | core identity | Tip sistemi, kayıtlar ve çeviriler |
| `ogreti/` | teaching | Şablonlar, örnekler, beceriler ve felsefe |
| `is/` | work | Sarmal'ın kendi planı, durum kaydı ve hatırlatıcıları |
| `urun/cekirdek/` | product / core | Motor, komut satırı ve MCP sunucusu |
| `urun/eklenti/` | product / extension | VS Code eklentisi |
| `kanca/` | hooks | Sürekli tümleştirmeyle aynı denetimleri koşan yerel Git kancaları |
| `sinama/` | tests | Her paketin içindeki sınama süitleri |

Bu depo Sarmal'ın kendisiyle yönetilir: `is/` altındaki plan, durum kaydı ve hatırlatıcılar dilin kendi üstünde koştuğunun kanıtıdır ve olduğu gibi açıktır.

Aşağıdaki bölümler kanonik kaynaklardan üretilir; yalnız bu giriş elle yazılır.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:KOK-README-TR:BAS -->
<!-- SARMAL:DIATAXIS README -->
## Kurulum

Çekirdek Node 23.6 ya da üstünü ister: `cd urun/cekirdek && npm link` komutu `sarmal` komutunu kabuğa bağlar; sürüm şartının kaynağı `urun/cekirdek/package.json` dosyasıdır. Eklenti VS Code mağazasından ya da `code --install-extension nexivion-labs.sarmal` komutuyla kurulur; eklentinin kendisini geliştirmek için `urun/eklenti` içinde `npm install && npm run build` ile derlenir ve F5 ile geliştirme penceresinde koşar ([urun/eklenti/README.md](urun/eklenti/README.md)). MCP sunucusu `node urun/cekirdek/src/mcp.ts` komutuyla stdio üzerinden başlar; Claude Code için `claude mcp add sarmal -- node <depo>/urun/cekirdek/src/mcp.ts` yeterlidir.

## MCP sunucusu: kurulum ve erişim

Bu bölüm, sunucuyu inceleyen kişinin onu sıfırdan kurmasını ve her araca ulaşmasını sağlar. Sunucu yerelde stdio üzerinden koşar, hesap, anahtar ya da oturum açma istemez ve hiçbir ağ çağrısı yapmaz. Gereksinimler yalnız Node.js 23.6 ya da üstü ile Git'tir: Node sunucunun TypeScript kaynağını doğrudan koşturur ve sunucu yalnız Node'un yerleşik modüllerini içe aldığı için `npm install` adımı yoktur.

1. Kodu alın ve çalışma zamanını doğrulayın; `node --version` komutu v23.6.0 ya da üstünü basmalıdır.

```sh
git clone https://github.com/nexivion-labs/sarmal.git
cd sarmal
node --version
```

2. Sunucudan araç listesini hiçbir istemci olmadan isteyin. Sunucu Sarmal'da ya da VS Code'da seçtiğiniz dili, yoksa projenin dilini izler, hiçbiri yoksa Türkçe konuşur; komutun önüne `SARMAL_DIL=en` yazılırsa İngilizce döner.

```sh
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | node urun/cekirdek/src/mcp.ts 2>/dev/null \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const t of JSON.parse(s).result.tools)console.log(t.name.padEnd(15),(t.annotations.readOnlyHint?"okur":"yazar").padEnd(10),t.title)})'
```

Beklenen çıktı her araç için bir satır olmak üzere 18 satırdır: 15 araç yalnız okur, 3 araç diske yazar.

```text
sef             okur       Adım brifingi üret
ogret           okur       Sarmal'ı öğret
kavram          okur       Kavram sorgula
karne           okur       Etmen karnesini oku
basla           okur       Doğuş rehberi ve şablon iste
dogus           yazar      Doğuş paketini diske yaz
graf            okur       Proje grafını oku
gezin           okur       Tanıma ve atıflara git
denetle         okur       Tek .sar kaynağını denetle
kurallar        okur       Kanon kurallarını oku
siniflama       okur       Tip kanonunu oku
denetle-proje   okur       Projeyi baştan sona denetle
iskelet         yazar      İlan edilen iskeleti üret
etki            okur       Etki analizini oku
bul             okur       Düğüm metninde ara
bicimle         okur       Kaynağı biçimlendir
prizma          okur       Kaynağı başka yüze yansıt
durum-guncelle  yazar      Adım durumunu yaz
```

3. Sunucuyu bir istemciye bağlayın. Claude Code için aşağıdaki iki komutu çalışacağınız klasörde, klonunuzun mutlak yoluyla koşturun. Klonun kendi içinde bir şey eklemeye gerek yoktur, çünkü klonun `.mcp.json` dosyası sunucuyu zaten kaydeder ve `claude` ilk açılışta bir kez onay ister.

```sh
claude mcp add sarmal -- node /mutlak/yol/sarmal/urun/cekirdek/src/mcp.ts
claude mcp list
```

Beklenen satır `sarmal: node /mutlak/yol/sarmal/urun/cekirdek/src/mcp.ts - ✔ Connected` biçimindedir.

4. Örnek bir proje doğurun ve üzerinde bir araç çağırın. MCP Inspector her aracı komut satırından çağırır; iki komutu klonun içinde koşturun. İlki `dogus` aracıyla bir proje yazar ve doğan dosyaları listeler; ikincisi o projeyi `denetle-proje` aracıyla denetler ve hata olmadığını bildirir.

```sh
npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name dogus --tool-arg hedef="$HOME/sarmal-demo" --tool-arg ad=Demo --tool-arg tur=proje
npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name denetle-proje --tool-arg dizin="$HOME/sarmal-demo"
```

## Gizlilik Politikası

Sarmal'ın yerel parçaları hiçbir veri toplamaz: motor sizin makinenizde koşar, planınız makinenizden çıkmaz, eklenti hiçbir sunucuya bağlanmaz ve yerel MCP sunucusu kişisel bilgi, dosya içeriği ya da kullanım istatistiği toplamaz. İnternete açık ve salt okunur olan uzak MCP sunucusu Cloudflare Workers üzerinde koşar; hesap açtırmaz ve açık kipte oturum açmanızı istemez. Bu sunucu IP adresinizi (IPv6'da adresin /64 önekini) yalnız hız sınırının anahtarı olarak kullanır; sayaç sunucunun belleğinde ve Cloudflare'in hız sınırı altyapısında tutulur, Sarmal'ın kodu adresi kendi dosyalarına yazmaz ve başka hiçbir yere göndermez, sunucu da varsayılan yapılandırmada çalışırken ne GitHub'a ne de başka bir dış hizmete istek atar. Barındırıcı olarak Cloudflare her isteği taşır ve sunucunun yapılandırmasında gözlem açık olduğu için istek kayıtlarını ve sunucunun günlük çıktısını kendi tarafında tutar; Cloudflare'in Workers Logs belgesine göre (2026-12-12 okundu) bu kayıtlar istek adresini, yöntemini ve başlıklarını taşır, `cf-connecting-ip` gibi başlıklarda istemcinin IP adresini tutabilir, istek gövdesini tutmaz ve en çok 7 gün saklanır; bu bilgi belgeden okundu, canlı sunucuda ölçülmedi. Politikanın tam metni, iddiaların nasıl ölçüldüğü ve iletişim adresi [PRIVACY.md](https://github.com/nexivion-labs/sarmal/blob/main/PRIVACY.md) dosyasındadır.

## İlk beş dakika

1. `sarmal doğuş <klasör> --tur proje --ad <Ad>` boş bir klasörde giriş dosyasını, ilk planı, durum kaydını ve ajan yönergesini doğurur. Birden çok ofisi olan bir şirket için `--tur sirket --ofisler <a,b>` bir şirket binası doğurur: en üst katta yasa raflarıyla yönetim katı, onun altındaki katta ofisler.
2. `sarmal denetle <klasör>` ilk hükmü verir; doğan proje sıfır hata ile başlar ve tek açık Adımı kuruluş diyaloğudur.
3. Kuruluş Adımı kod yazmaz: teknolojiyi ve takımı giriş dosyasına ilan eder, doğuş paketinin bıraktığı yönerge metinlerini kendi cümlelerinle doldurur.
4. `sarmal sef <ADIM-KOD> <klasör>` bir Adımın konisini ajana verilecek istem olarak basar; `sarmal sonraki <klasör>` koşulabilir Adımları listeler.
5. `sarmal ogret` karşılama kartını, `sarmal başla` şablon kütüphanesini, `sarmal gezin <KOD> <klasör>` bir kodun tanımı ile atıflarını gösterir.

## Raf haritası

[`yasa/kanon/`](yasa/kanon/) kanonun tek adresidir: sekiz bölüm dosyasında 165 tekil madde yaşar, 38 Karar ve 127 Kural. [`oz/siniflama/`](oz/siniflama/) tip sistemidir; [`ogreti/`](ogreti/) şablonları, örnekleri ve öğretim yüzlerini taşır; [`is/`](is/) Sarmal'ın kendi planı, durum kaydı ve hatırlatıcılarıdır; [`urun/cekirdek/`](urun/cekirdek/) motor, komut satırı ve MCP sunucusu, [`urun/eklenti/`](urun/eklenti/) VS Code eklentisidir. Kalıcı belgeler hüküm kopyası değil, bu kaynaklardan üretilen okuma yüzleridir.

## Öğren

[NEDIR.md](NEDIR.md) kavramsal açıklamayı, [KAVRAMLAR.md](KAVRAMLAR.md) başvuru indeksini, [ROL-HARITASI.md](ROL-HARITASI.md) açık/kapalı rol sınırını, [urun/eklenti/README.md](urun/eklenti/README.md) eklentiyi kullanma görevini ve [oz/siniflama/kayit.md](oz/siniflama/kayit.md) tam tip/alan Reference tablosunu verir. Kendi etmenini yazma yeteneği açık kapsamın parçasıdır: **Etmen · Beceri · Tetikleyici + sef**. `Etmen` kimliği ve yetkisi, `Beceri` uygulanabilir bilgisini, `Tetikleyici` ne zaman devreye gireceğini bildirir; `sef` ise Adım konisini bu bağlamla kurar.

## Katkı ve lisans

Katkı yolu [CONTRIBUTING.md](CONTRIBUTING.md), davranış kuralları [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), güvenlik bildirimi [SECURITY.md](SECURITY.md) dosyasındadır. Sarmal [Apache-2.0](LICENSE.md) lisansı ile açıktır; üçüncü taraf atıfları [NOTICE.md](NOTICE.md) dosyasında yaşar. Sarmal ile yönetilen ayrı bir kapalı ürün vardır; bu belge o ürünün içeriğini anlatmaz.

## Ölçülen yüzler

Yeni tanı kümesi 50 hata, 28 uyarı ve 21 bilgi düzeyindedir. Sabit sicilin yönlendirme matrisi 159 Problems, 3 Hatırlatıcılar ve 38 Bildirimler (Gözlemler) olarak ölçülür; bu adlar kanonun yüzey adlarıdır ve bugünkü panelde tanılar ile gözlemler Sinyaller sekmesinde, hatırlatıcılar Makinist sekmesinde görünür. Tanı metinlerinin 199'u, 18 MCP aracının açıklamaları, manifest, karşılama kartı ve bu belge yüzleri iki dillidir; sayılar kaynaktan ölçülür ve elle yazılmaz.
<!-- SARMAL:URETILEN:KOK-README-TR:SON -->
