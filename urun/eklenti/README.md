<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Sarmal

Sarmal, bir projenin klasör hiyerarşisini, planını ve kurallarını bildirimsel .sar dosyalarıyla tanımlayan bir dildir. Kod üretmez, niyet üretir. Siz mimariyi ve işi ilan edersiniz; motor, ilan ile diskin birbirinden sapıp sapmadığını her kayıtta denetler ve sapmayı gerekçeli tanılarla önünüze koyar. Böylece plan bir sunum belgesi olmaktan çıkar ve projenin yaşayan, denetlenen tek gerçeği hâline gelir.

![Sarmal paneli ve bir plan Visual Studio Code'da: solda Yol Haritası ile Mini Graf, sağda iki hatası kendi satırında işaretlenmiş plan](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/editor.png)

Bu eklenti, Sarmal dilini Visual Studio Code içinde eksiksiz bir dil deneyimine dönüştürür. Sözdizimi renklendirmesi ve anlamsal vurgu, belge anahattı, katlama, imza yardımı, kanondan beslenen tamamlama, kaydette biçimleme ve tıklanarak açılan referans yolları kurulumla birlikte gelir. Simgeler ve kılavuz çizgileri planın kademelerini gösterir, her bulgu ait olduğu satırda görünür. Tanıların her biri Türkçe ve İngilizce gövde taşır, yalnız kusuru söylemekle kalmaz, çözüm yolunu da tam cümlelerle anlatır.

Sarmal paneli planı görünür kılar ve beş sekme taşır. Ray sekmesinde Yol Haritası fazları, blokları ve adımları durumlarıyla listeler, Mini Graf bunların birbirine nasıl bağlandığını çizer; Yol Haritasındaki kutucuk bir adımı kapatır. Tren sekmesi projenin yapay zekâ ajanlarını ve sürmekte olan adımları gösterir. Makinist sekmesi sizi bekleyenleri toplar: onaylar, hatırlatıcılar ve fikirler. Sinyaller sekmesi tanıları ve gözlemleri Dur, Dikkat ve Bilgi bantlarında listeler; bir sinyale tıklandığında editör o satırı açar. Ayarlar sekmesi panelin kendi ayarlarını taşır. Tek bir ayar tanıları VS Code'un kendi Sorunlar paneline de gönderir; bu ayar varsayılan olarak kapalıdır. Durum çubuğu sayaçları taşır ve tip sistemi kaydı bulunamadığında gömülü taban kanonla çalışıldığını açıkça söyler; hiçbir düşüş sessiz değildir.

Birden çok proje tek bir çalışma alanında yaşayabilir ve çalışma alanı bir bina olarak çizilebilir. En üst kat yönetimdir: şirketin yasası, işi ve denetimi oradadır. Onun altındaki katlarda ofisler durur ve her proje bir ofisin içinde, kendi kök dosyası ve kendi deposuyla yaşar. Zemin katı bütün ofislerin dayandığı ortak omurgayı taşır. Yol Haritası katları bu sırayla gösterir ve her ofisin projelerini ve açık işini sayar.

![Yol Haritasında bir şirket binası: üstte üç kuvvetiyle yönetim katı, altında projeleriyle iki ofis ve ortak zemin katı](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/building.png)

Editörü besleyen motor aynı zamanda bir komuttur. `sarmal denetle .` bütün projeyi diskle karşılaştırır ve tek bir rapor basar: dosyası, satırı ve çözümüyle her bulgu, karne ve açık kalan adımlar. Görüntü yukarıdaki örneğin tam koşusudur.

![Editörün uçbiriminde sarmal denetle komutunun tam çıktısı: iki hata, karne ve açık adımlar](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/denetle.png)

Sarmal'ın iki eşit yazımı vardır: bir `.sar` dosyası Türkçe ya da İngilizce yazılabilir ve ikisi aynı ağaca çıkar. Paneller ve iletiler VS Code'un görüntü dilini izler, tek bir ayar onları Türkçeye ya da İngilizceye sabitler. Bir proje öteki dilde yazılmışsa eklenti, dosyalarını sizin dilinizde göstermek isteyip istemediğinizi bir kez sorar. Kabul ederseniz çalışma klasörünüzdeki `.sar` dosyalarında yalnız Sarmal'ın kendi sözcükleri değişir, örneğin `boundary` yerine `sınır` yazılır; cümleleriniz, kodlarınız ve yorumlarınız yerinde kalır. Git dosyaları yazıldıkları dilde saklamayı sürdürür, bu yüzden geçmişiniz temiz kalır ve öteki dili kullananlar bir değişiklik görmez. Sarmal bunun için kopyanızın `.git` klasörüne küçük bir yardımcı ekler: `sarmal` adlı bir klasör, `config` içinde bir kayıt ve `info/attributes` içinde bir satır. İzlenen hiçbir dosyaya, kancaya ya da uzak depoya dokunulmaz. Git'i olmayan bir klasörde dosyaların kendisi değişir ve Sarmal asıllarını 30 gün saklar.

Çeviriyi bırakmak için komut paletinden **Sarmal: Bu Projede Çeviriyi Kapat** komutunu çalıştırın. Komut dosyaları Git'in sakladığı dile döndürür ve yardımcıyı kaldırır. Bunu eklentiyi kaldırmadan önce yapın, çünkü eklentiyi kaldırmak ikisini de yapmaz: dosyalar çevrilmiş, yardımcı da `.git` içinde kalır.

Renk konusunda ilkemiz nettir: eklenti size hiçbir renk dayatmaz. Dilbilgisi yerleşik kapsam adları ürettiği için kurulum anında sizin kendi temanız Sarmal kaynağını boyar. Kanonun kendi paletini isteyenler için Sarmal Koyu ve Sarmal Açık temaları pakette hazırdır ve tema seçicisinden tek tıkla gelir; Kuzey Yıldızı ürün simgesi teması da aynı ailenin parçasıdır.

Sarmal tamamen yereldir. Eklentinin çalışma zamanı bağımlılığı sıfırdır, hiçbir ağ çağrısı yapmaz ve hiçbir veriyi dışarı taşımaz; bu iddia beyan değil ölçümdür ve gizlilik politikasında okuyucunun kendisinin tekrarlayabileceği bir yöntemle anlatılır. Yapay zekâ ajanlarıyla çalışanlar için Sarmal çekirdeği on sekiz araçlık bir MCP sunucusu taşır; ajanlar planı bu araçlarla okur, adımların bağlamını şeften alır ve durumu tek yetkili kapıdan ilerletir. Sarmal, Apache 2.0 lisansıyla yayımlanır ve Nexivion Labs tarafından geliştirilmektedir.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:EKLENTI-README:BAS -->
<!-- SARMAL:DIATAXIS How-To -->
<!-- SARMAL:GOREV:TAM -->
## Görev: eklentiyi çalıştırıp bir çalışma alanını denetlemek

1. `cd urun/eklenti && npm install` ile geliştirme bağımlılıklarını kurun.
2. `npm run build` ile eklenti tip kapısını çalıştırın.
3. Editörde depo kökünü (F5 yapılandırması `.vscode/launch.json` dosyasındadır) ya da `urun/eklenti` dizinini açıp geliştirme ana bilgisayarını başlatın.
4. Bir `.sar` dosyası açın; bulguları Sarmal panelinin Sinyaller sekmesinde, hatırlatıcıları Makinist sekmesinde izleyin.
5. Onay gerektiren bir eylemi Makinist sekmesindeki **Onaylar** başlığından değerlendirin.

Eklenti manifesti ve karşılama yüzü Türkçe/İngilizce haneler taşır. Tanı metinlerinin 199'u ve 18 MCP aracının açıklamaları da iki dillidir. Yeni tanı dağılımı 50 hata, 28 uyarı ve 21 bilgidir; sabit yönlendirme matrisi 159/3/38 olarak ölçülür.

Sarmal Apache-2.0 lisanslıdır. Lisans bildirimi [LICENSE.md](LICENSE.md) dosyasındadır.
<!-- SARMAL:URETILEN:EKLENTI-README:SON -->
