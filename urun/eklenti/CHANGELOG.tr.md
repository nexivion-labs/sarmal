# Değişiklik Günlüğü — Sarmal

Bu eklentinin kayda değer değişiklikleri burada tutulur. Pakette ve mağazada görünen İngilizce günlük `CHANGELOG.md` dosyasıdır.

## 0.9.219 — 2027-01-01 (Tamamlandı kanıt ister)

- **Elle kapanış sınamaları koşturur.** Bir Adım panelden, editördeki ampulden ya da `durum-guncelle` aracıyla tamamlandı yapılmak istendiğinde, planın o Adıma `üretir:` kenarıyla bağladığı sınama dosyaları bu bilgisayarda koşar (`node --test`, dosya başına en çok 180 saniye). Hepsi geçerse durum ile `koşu:` kaydı birlikte yazılır: çıkış kodu, geçen sınama sayısı ve dosyalar. Biri kırılırsa hiçbir şey yazılmaz ve kırılan sınama adıyla söylenir.
- **Sınamasız kapanış yazılı gerekçe ister.** Sınaması olmayan ya da sınaması bilerek atlanan Adım yalnız gerekçeyle kapanır; panel gerekçeyi bir kutuyla sorar, `durum-guncelle` aracı yeni `gerekce` parametresini alır. Gerekçe kayda yazılır, atlanan sınamalar kayıtta adıyla durur. Boş gerekçe kabul edilmez.
- **Denetim kanıtsız kapanışı gösterir.** Yeni `kanıtsız-kapanış` bulgusu bilgi düzeyindedir ve sınama koşturmaz: gerekçeyle kapanan Adımı gerekçesiyle, kaydı hiç olmayan tamamlanmış Adımları dosya başına tek satırda gösterir. Eskiden tamamlanmış Adımlar hata ya da uyarı vermez; onlara geriye dönük kanıt yazılmaz.
- **Yalnız kendi projenizin, açtığınız klasördeki sınaması koşar.** Başka projede duran sınama ile araca verilen ya da editörde açılan klasörün dışındaki dosya koşturulmaz; Adım o durumda nedeni söyleyerek gerekçe ister. Sarmal yalnız Node'un kendi sınama koşucusunu tanır; başka koşucu kullanan projelerde kapanış gerekçeyle yapılır.
- **Geri açılan Adımın eski mührü taşınmaz.** Yeniden kapatılan Adımın kaydındaki eski mühür alan olarak kalkar ve kaydın metninde tarihçe olarak durur; elle kapanış yeni bir mühür yazmaz.

## 0.9.218 — 2027-01-01 (Klasör içindekini gösterir)

- **Grup dosya dosya açılır.** Yönetim katında Kararlar gibi bir grup birden çok dosyaya yayılmışsa artık her dosya için bir satır görünür ve satır taşıdığı düğüm sayısını söyler; kararlar kendi dosyasının altında durur. Dosya satırına tıklanınca dosya, karar satırına tıklanınca kararın tanımı açılır. Tek dosyada duran grup ile her dosyası tek düğüm taşıyan grup eskisi gibi görünür.
- **Graf rafın içindekini bilir.** Bir rafın ya da kitaplığın klasöründeki dosyalarda yazılı düğümler grafta o klasöre bağlanır; bunun için elle liste yazmak gerekmez. `graf` aracına bir raf sorulduğunda içeriği dosya dosya, her düğümün kodu, tipi ve adıyla gelir; özet de klasörleri dosya ve düğüm sayılarıyla sayar. Elle yazılmış `içerir:` listesi de okunur.
- **Yönetim katı plan taşımaz.** Yönetim katında artık hiçbir Faz, Blok ya da Adım çizilmez: Yürütme başlığı yalnız durum kayıtlarını, kartları, görev emirlerini ve biçimleri gösterir ve bina kökü yönetim projesinin Adımlarını saymaz. Yeni doğan şirket binasının yönetim katında plan yoktur. Bir yönetim projesinde hâlâ Faz duruyorsa denetim binanın kök dosyasında uyarır ve planın hangi dosyada yaşadığını söyler; planı işin yapıldığı projeye taşıyın ya da klasörünü arşiv mührüyle mühürleyin.
- **Görev metni başka projedeki hükmü getirir.** Bir Adım başka projedeki bir karara ya da sözleşmeye atıf verdiğinde (`PRJ-X::KOD`) `sef` aracı atfı artık hem bina kökünden hem proje kökünden çözer ve kararın metni görev metnine girer. Önceden görev metni atfın çözülmediğini söylüyordu.
- **İki dilde yazılmış ad tek dilde görünür.** Bir metin her dili kendi bayrağıyla başlatıyorsa paneldeki ad yalnız ilk dilden alınır; önceden iki dil tek bir ada yapışıyordu.

## 0.9.217 — 2026-12-31 (Mağaza sayfası ürünü gösterir)

- **Mağaza sayfasında yeni görüntüler.** Sayfa artık Sarmal panelini bir planın yanında, Sinyaller sekmesini, Yol Haritasındaki şirket binasını, `sarmal check` komutunun tam çıktısını ve bir projeyi sizin dilinizde göstermeyi öneren soruyu gösterir. Her görüntü İngilizce arayüzlü gerçek bir penceredir; depodaki Türkçe beniokular Türkçe pencerenin görüntülerini taşır.
- **Tanıtım metni panelin bugünkü halini anlatır.** Metin panelin beş sekmesini ve bina görünümünü adıyla söyler; bu sekmelerde birleşmiş eski panelleri artık anlatmaz. Kök README'lerdeki örnek çıktı motorun bugünkü çıktısıyla yenilenmiş, eklentinin mağazadan kurulduğu yazılmıştır.
- **Bulunması kolaylaştı.** Kısa açıklama ve anahtar sözcükler spec güdümlü geliştirme aramalarını da karşılar.

## 0.9.216 — 2026-12-31 (Sahne eksilmez)

- **Aynı anda çalışan iki tazeleme artık git sahnesinden dosya düşürmez.** Projenin dili değiştiğinde eklenti sahneyi bir kopyada tazeliyordu; aynı pencerede iki tazeleme o kopyayı paylaşıyor ve sahnede yalnız birinin dosyaları kalabiliyordu. O anda yapılan bir işleme öteki dosyaları silinmiş olarak kaydedebilirdi. Aynı sahnenin tazelemeleri artık sırayla yürür ve her tazelemenin kendi kopyası vardır.
- **Depo her işletim sisteminde LF satır sonu tutar.** Windows'ta üretilen dosyalar yeniden yazıldıktan sonra değişmiş görünmez.

## 0.9.215 — 2026-12-31 (Yönetim en üst katta)

- **En üst kat yönetim katıdır.** Bina artık gerçek bir bina gibi okunur: ilan edilen en yüksek kat yönetimi, onun altındaki katlar ofisleri taşır ve zemin en altta durur. İki katlı binada yönetim ikinci katta, ofisler birinci kattadır.
- **Var olan binalarda tek değişiklik gerekir.** Kök dosyada yönetim kitaplığına en yüksek kat numarası, ofislere onun altındaki numara yazılır. Yeni şirket binası bu düzenle doğar.

## 0.9.214 — 2026-12-31 (Katlar bina gibi okunur)

- **En yüksek kat en üsttedir.** Bantlar artık azalan sırayla gelir: ofisler, yönetim katı ve zemin katı; bina dışı satırı en sonda kalır.
- **Zemin katına yeni simge.** Ortak omurganın kitaplığı üst üste katmanlar yerine bağlantı düğümü simgesini taşır.
- **Bina kökü yönetim katının işini sayar.** Yönetim katında bir Adım beklerken kök satırı artık burada iş olmadığını söylemez.

## 0.9.213 — 2026-12-31 (Zemin altta)

- **Zemin katı binanın altındadır.** "Zemin · Ortak Omurga" bandı artık yönetim katı ile ofislerden sonra, bina dışı satırından önce gelir.

## 0.9.212 — 2026-12-31 (Ofis simgesi)

- **Ofis ofis gibi görünür.** Bina ağacında ofis satırı çanta yerine ofis binası simgesi taşır.

## 0.9.211 — 2026-12-30 (Zemin katı ve üç kuvvet)

- **Binanın zemin katı vardır.** `kat: 0` yazılan kitaplık, yönetim katının önünde "Zemin · Ortak Omurga" bandında durur. Ortak hesap ya da ortak motor gibi bütün ofislerin dayandığı şeylerin yeridir.
- **Yönetim katı üç kuvvetiyle görünür.** Yasama bugünkü dört yasa grubunu taşır. Yürütme yönetim projesinin planını, durum kayıtlarını ve kartlarını gösterir. Yargı hükümleri, güvenlik bulgularını ve denetçinin kartını gösterir.
- **Hükmün kendi tipi vardır.** `Hüküm`, bağımsız bir incelemenin sonucunu (`kabul`, `ret` ya da `şartlı-kabul`) ve gerekçesini taşır. Bir rafın içinde yaşar ve artık yasa kararlarına karışmaz.

## 0.9.210 — 2026-12-30 (Şirket binası)

- **İngilizce bina Türkçe bina gibi görünür.** Çalışma alanının kendi `core/` kitaplığı artık "Bina dışı" satırında görünmez; adı yazılmamış kitaplık açıklamasının tamamıyla değil kısa bir adla gösterilir.
- **Ofisler tek klasörde toplanabilir.** Katı olmayan bir kitaplık ofisleri toplayabilir: içindeki her ofis kendi katını ilan eder ve kat bandında görünür. Saran kitaplığın bina dışında gösterecek başka bir şeyi yoksa bina dışı satırında anılmaz.
- **Başka bir deponun klonunu taşıyan klasör temiz denetlenir.** Klasör bir teknolojinin `ayakizi` olarak yazılır. Denetim klon varken ilansız klasör, klon yokken kayıp klasör bildirmez.

## 0.9.209 — 2026-12-28 (İki dil)

- **Sarmal Türkçeyi ve İngilizceyi eşit konuşur.** Dilin her sözcüğünün iki yazımı vardır: `Adım` ve `Step`, `sınır` ve `boundary`. İki yazım aynı ağaca çıkar. Tanılar, ipuçları, tamamlama, paneller, komutlar ve karşılama rehberi iki dilde gelir.
- **Eklenti VS Code'un dilini izler.** VS Code Türkçeyse Sarmal Türkçe, değilse İngilizce konuşur. `sarmal.language` ayarı ikisinden birini sabitler.
- **Dosyalarınız da dilinize geçebilir.** Bir proje öteki dilde yazılmışsa Sarmal, `.sar` dosyalarını sizin dilinizde göstermek isteyip istemediğinizi bir kez sorar. Yalnız Sarmal'ın kendi sözcükleri değişir; cümleleriniz, kodlarınız ve yorumlarınız yerinde kalır. Git dosyaları yazıldıkları dilde saklamayı sürdürür. "Sarmal: Bu Projede Çeviriyi Kapat" komutu her şeyi geri koyar; eklentiyi kaldırmadan önce onu çalıştırın.
- **Ayarların adları İngilizce oldu.** VS Code bir ayarın başlığını adından kurar ve çeviremez; bu yüzden `sarmal.dil` artık `sarmal.language` adını taşır, öteki ayarlar da böyledir. Kullanıcı ayarınızdaki değer yeni ada kendiliğinden taşınır, eski adlar okunmaya devam eder.
- **Plan dosyası ilk andan doğru görünür.** Renkler, simgeler ve çizgiler bütün projenin denetimini beklemez; çizgiler boş satırlardan kesilmeden geçer, siz yazarken yerinde kalır ve metin her açık temada okunur.
- **Pakete İngilizce değişiklik günlüğü girdi.** Bu Türkçe günlük depoda kalır.

## 0.9.208 — 2026-12-26 (Panel editör sekmesinde)

- **Panel editör sekmesinde de açılır.** Komut paletindeki "Paneli Sekmede Aç" komutu Sarmal panelinin tamamını (Ray, Mini Graf, Tren, Makinist, Sinyaller ve Ayarlar) bir editör sekmesinde açar. VS Code'un Aracılar penceresi eklentilerin yan panelini göstermediği için panel orada bu yolla kullanılır; o pencerede sekme şeridinin sağında duran Sarmal simgesi aynı komutu tek tıkla çalıştırır. Sekme açıkken komut yeni sekme açmaz, açık olanı öne getirir; pencere yeniden yüklenince sekme geri gelir. Klasörünü açılıştan sonra alan pencerede harita, klasör gelince kendiliğinden dolar. Sekmede seçilen bölüm soldaki panelin seçimini değiştirmez. Soldaki panel görünmüyorken bölüm ve onay istekleri açık sekmeye gider.

## 0.9.207 — 2026-12-20 (Sinyallerin okunurluğu)

- **Satır sonundaki uyarı altmış harfte kesilir.** Motorun bir dosyada yakaladığı sorunun iletisi satır sonuna en çok altmış harfle yazılır ve kesildiğini üç nokta imiyle söyler; tamamı satırın üzerine gelince ve Sinyaller'de okunur. Altmış harfe sığan ileti olduğu gibi kalır.
- **Sinyallerin tümü tek tıkla kopyalanır.** Sinyaller'in yan paneldeki sekmesinin ve alt paneldeki görünümünün başlığında bir kopyalama düğmesi durur. Düğme Dur, Dikkat ve Bilgi bantlarının bütün kayıtlarını satır kopyalamanın biçimiyle panoya yazar: düzey, tanı kimliği, dosya ve satır, ileti, öneri ve kanon maddesi. Aynı iş komut paletinde "Sinyallerin tümünü kopyala" adıyla bulunur.
- **Sayacın balonu sinyalleri gösterir.** Durum çubuğundaki Dur ve Dikkat sayacının üzerine gelince ilk on sinyal tam metniyle okunur; daha çok sinyal varsa balon kalanın sayısını söyler.
- **Değişmeyenler.** Tanıların düzeyi, sayısı ve metni, satır kopyalama düğmeleri ve VS Code'un Sorunlar paneline gönderim önceki gibidir (PNL-A33).

## 0.9.206 — 2026-12-19 (Durumlar ve alt paneldeki bölümler)

- **Durumlar Makinist'in en altındadır.** Makinist ağacına Onaylar, Hatırlatıcılar ve Fikirler'den sonra dördüncü bir üst düğüm gelir: kapsamdaki her projenin durum kaydı bir satırdır. Satır projenin adını, yanında kaydın tarihini ve sıradaki işi kaynakta yazıldığı biçimde taşır; kayıtlar en yeniden eskiye doğru dizilir ve satıra tıklanınca kayıt kaynağındaki satırda açılır. İpucu tarihi, oturum numarasını, neredeyiz ve sıradaki alanlarını ve dosyanın tam konumunu verir. Dar panelde projenin adı kesilmez, kısalan yanındaki metindir. Yüzey yalnız gösterir: kaydı değiştiren bir eylemi yoktur, bekleyen iş rozetine sayılmaz ve kapsam süzgeci komşu bölümlerle aynıdır. Düğüm, Makinist'in alt paneldeki görünümünde de aynı çizimle durur (YUZ-3.5).
- **Sinyaller ve Makinist alt panelde de açılır.** İki bölüm, soldaki çizimin aynısıyla alt panelde birer görünüm olarak da açılır. Alttaki görünümde uzun satır kesilmez, alt satıra sarılır ve satır düğmeleri üzerine gelmeden görünür; sinyal satırları kopyalama düğmesi taşır. Soldaki şeritte Sinyaller ya da Makinist seçilince ve durum çubuğundaki Dur ve Dikkat sayacına basılınca alttaki görünüm açılır.

## 0.9.205 — 2026-11-05 (Yönetim katının yasası, bina dışı klasörler ve dibe yapışık Mini Graf)

- **Yönetim katı proje çağırmaz.** Birinci katta proje satırı, roket, plan sayacı ya da plan ağacı görünmez; yasa grupları doğrudan kat başlığının altında durur: Anayasa ve onun kuralları, Yönetmelikler, Kararlar ve Arayüz Dili. Gruplar yalnız düğüm tiplerinden türer: Anayasa düğümü ve sardığı Kurallar; Politika ve Mevzuat düğümleri ile Kural ya da Politika saran ya da yasa taşıyan bir Kitaplıkta duran Mekanizmalar; Karar düğümleri; Tema düğümleri. Boş grup yerini korur ve boş diye yazılır. Kat başlığı kural, yönetmelik ve karar sayılarını taşır ve tıklanınca anayasa açılır; her grup ve satır tıklanınca düğümün tanımına gider. Kararlar grubu durum dağılımını sayılarla verir. Katta birden çok yönetim projesi varsa her biri roketsiz bir yasa başlığı alır. Yönetim projesi şirketin proje sayısına girmez; yönetim projelerinin planı Ray ağacında görünmez, öteki yüzeylerde değişmez.
- **Bina dışı klasörler.** Bina dışındaki projesiz bir Kitaplık açılabilir bir satır olarak görünür ve klasör sayısını verir; arşiv ya da sonra mührü taşıyan klasörler mühürlü klasör olarak ayrıca sayılır. Klasörlerin yalnız adları okunur, mühürlü klasörlerin içine inilmez. Satıra tıklanınca klasör gezginde gösterilir; ipucu Kitaplığın kendi ilanındaki açıklamayı taşır.
- **Mini Graf dar panelde dibe yapışıktır.** Kenar çubuğunda Yol Haritası kalan yüksekliği alır ve kendi içinde kayar; Mini Graf açıkken kendi içerik yüksekliğini alır fakat panelin yarısını geçmez, katlıyken yalnız başlık satırı kalır. Ağaç uzasa da Mini Graf başlığı görünür kalır.

## 0.9.204 — 2026-11-04 (Binanın tepesi ve müşteri kademesi)

- **Şirket yalnız bir kez görünür.** Kat ilan eden bir çalışma alanında Ray sekmesinin en üstünde logo, çalışma alanının adı, etkinlik ve proje sayısı ile Dur ve Dikkat toplamı tek bir başlıkta durur; "Yol Haritası" başlığı onun altına iner ve katlar doğrudan bu başlığın altında açılır. Ağaçtaki ikinci kök satırı kalkmıştır. Kat ilan etmeyen çalışma alanında ve tek proje kökünde görünüm değişmez.
- **Müşteriler Kişi › Proje › Faz düzenindedir.** Ofisin müşteriler grubunda her müşteri kendi satırını alır ve projeleri onun altında, her projenin fazları da projenin altında durur; tek projeli müşteri de aynı biçimde görünür. Müşteri satırının adı müşterinin Profil düğümünden okunur: müşteri Kitaplığının içindeki Profil, o yoksa müşterinin kendi proje kökünün Profili kullanılır. Satırda Profildeki ilk kişinin hitabı yazar; kişi yazılmamışsa Profilin adı, Profil yoksa Kitaplığın adı yazar. Müşteri, üst satırın proje sayısında bir sayılır.

## 0.9.203 — 2026-11-04 (Binanın ağacı)

- **Kat, ofis ve proje kademeleri.** Kat ilan eden bir çalışma alanında yol haritası Kitaplık düzeninden türeyen bir bina ağacı çizer: kökün altında "1. Kat · Yönetim" ve "2. Kat · Ofisler" gibi kat satırları, üst katlarda her ofisin kendi satırı ve proje sayısı, ofislerin altında projeler durur. Ofisin içinde proje taşıyan bir grup Kitaplık kendi satırıyla görünür ve bu grubun çocukları ofisin müşterileri sayılır; katı olmayan kitaplıklar en altta tek bir "Bina dışı" satırında anılır. Ağaç hiçbir adı elle tutmaz; adlar ve sıra anadizinlerden okunur.
- **Türe göre tek simge.** Şirket kökü logosunu ya da logo gösterilemiyorsa kurum simgesini, yönetim katının projeleri terazi, ofisler çanta, projeler roket, müşteriler kişi, bina dışı arşiv simgesi taşır; proje simgesi durum rengini korur. Tek istisna eklentinin kendi deposudur: git uzak adresi eklentinin depo adresiyle aynı olan proje Sarmal'ın marka simgesini taşır.
- **Değişmeyenler.** Kat ilan etmeyen çalışma alanının, kendi kökünden açılan bir ofisin ve tek proje kökünün görünümü önceki gibidir.

## 0.9.202 — 2026-11-04 (Çalışma alanının katları ve logosu)

- **Bina görünümü.** Kitaplık düğümü isteğe bağlı `kat:` alanını, ÇalışmaAlanı düğümü isteğe bağlı `logo:` alanını taşıyabilir. Kat ilan eden bir çalışma alanında yol haritası projeleri kat bantlarında, katsız kitaplıkları bina dışı şeridinde gösterir ve tepede logoyu çizer; Tren sekmesindeki şirket şeması aynı katlara bölünür, en üst katta kanon kutusu, lider koltuğu ve iş akışı ajanları için yuvalar durur. Kat ilan etmeyen çalışma alanlarının görünümü değişmez.
- **İki yeni uyarı.** `geçersiz-kat` iç içe ya da pozitif olmayan kat değerini, `geçersiz-logo` kök dışına çıkan, SVG olmayan, bulunmayan ya da betik taşıyan logoyu bildirir (PNL-A31).

## 0.9.201 — 2026-11-04 (Paket tazeleme)

- **Klasör mührü kurulu eklentiye ulaşır.** 0.9.200 numarası daha önce eski bir derlemeyle kurulmuş olduğu için düzenleyici yeni paketi tazelemiyordu; sürüm ilerletilerek klasör mührünü taşıyan derleme kurulabilir hâle getirildi. Kullanıcıya görünen davranış 0.9.200 notlarında anlatıldığı gibidir.

## 0.9.200 — 2026-11-03 (Klasör mührü)

- **Mühür artık bir klasörün adına da basılabilir.** `@ARSIV@_`, `@EGITIM@_` ve `@SONRA@_` mühürleri dosya adında olduğu gibi bir klasörün adının başında da yazılabilir ve o klasörün bütün içeriğini kapsar. Bitmiş bir projeyi ya da eski bir çalışma alanını arşive almak için içindeki dosyaları tek tek yeniden adlandırmak gerekmez; klasörün adına mühür basmak yeterlidir.
- **Arşivdeki eski kopya canlı projeyle çakışmaz.** Arşiv ya da sonra mühürlü bir klasörün içine motor inmez; içindeki dosyalar graf, kod dizini, karne ve açık iş gündemine girmez ve içindeki Proje kökü kardeş kök sayılmaz. Canlı projeyle aynı Proje kodunu taşıyan bir arşiv kopyası bu yüzden artık "ad alanı olmadan ayrışamayan Proje kökü" uyarısı üretmez.
- **Eğitim mühürlü klasör doğrulanır fakat sayılmaz.** Böyle bir klasörün içeriği okunur ve sözleşmelerine göre denetlenir, fakat ürün karnesine ve gündeme girmez.
- **Mühür sessiz değildir.** Mühürlü klasör her denetimde türüyle ve adıyla listelenir, içinde ebedî kural taşıyan bir klasöre arşiv mührü basılması hata verir ve mühre benzeyen fakat geçersiz bir klasör adı uyarı alır. Panelin yol haritası ve sayımları mühürlü klasörü motorla birebir aynı biçimde dışarıda bırakır.

## 0.9.199 — 2026-10-28 (Tren şirket şeması, gerçek sayılar ve hızlı panel)

- **Tren sekmesi ajanların şirket şemasını gösterir.** Ajanlar departmanlarına göre şeritlerde durur; her şeridin başında yönetici, ardından ona bağlı ajanlar gelir ve büyük ekipler tek bir özet kutusunda toplanır. Bir ajana tıklayınca profil kartı açılır: uzmanlık, yetki, bellek, sınır, uyguladığı yasa ve kime bağlı olduğu, her satır tanımına gider. Şema yalnız planda ilan edilmiş olanı çizer; ilan edilmemiş yerde "tanımlı değil" yazar ve insanlar Tren'de değil Makinist'te durur.
- **Geliştirmedeki iş tek satırda.** Tren'in altında her açık Adım, ona atanan ajan, Katmanın teknolojisi ve AltKatmanın departmanıyla birlikte görünür.
- **Kardeş eklenti yuvası.** Tren sekmesi, canlı ajan akışını gösterecek kapalı kardeş eklentinin takılabileceği belgelenmiş bir yuva taşır; Canlı görünüm kendiliğinden seçilmez.
- **Sayılar gerçeği söyler.** Onay sayacı yalnız kararı bugün verilebilecek işleri sayar; beklemedeki işler Makinist'te ayrı bir "İleride onay isteyecek" grubunda durur. Dış Sarmal rozeti yalnız acil olanları toplar ve sıfırsa görünmez; her sayı neyi saydığını adıyla söyler.
- **Ray'da Dur ve Dikkat işareti.** Tanı taşıyan düğümün satırında işaret görünür; tıklayınca Sinyaller açılır ve o düğümün tanıları seçili gelir.
- **Sinyaller türe göre toplanır.** Aynı türden yüzlerce kayıt tek satırda, sayısı, anlamı ve ortak önerisiyle durur; satır açılınca kayıtlar dosyaya göre dizilir.
- **Proje satırları doğru simgeyle.** Çatıdaki her proje Proje simgesini taşır; çatı simgesi yalnız çatının kendi satırındadır.
- **Sorunlar paneli isteğe bağlı.** Sarmal tanıları varsayılan olarak VS Code'un Sorunlar paneline yazılmaz; Sinyaller sekmesinde, editördeki dalgalı çizgide ve ipucunda görünür. `sarmal.sorunlarPaneli` açılınca Sorunlar paneline kayıpsız döner. Ayar kapalıyken durum çubuğunda Dur ve Dikkat sayısı görünür.
- **Panel donmaz.** Dosya değiştirince başlayan tam denetim turu kalktı ve Yol Haritasında bir dalı açmak eklentiyi beklemez.

## 0.9.198 — 2026-10-28 (Sinyaller sekmesi, sürüklenen sekmeler ve mor tül)

- **Dördüncü sekme Sinyaller oldu.** Sarmal'ın tanıları üç bantta durur: Dur, Sarmal'ın kabul etmediği ve kapıyı kapatan ihlalleri; Dikkat, tam yeşilden önce giderilmesi gereken drift risklerini; Bilgi, kapıyı kapatmayan ölçüm ve durum işaretlerini taşır. Tanılar projeye göre gruplanır, her satır öneriyi ve dayandığı kanon maddesini gösterir, tıklanınca dosyayı ilgili satırda açar. Bant simgeleri düzeyin rengini taşır ve şeritte Dur ile Dikkat sayıları rozet olarak görünür.
- **Her kayıt bir kez görünür.** Bilgi bandı eski Gözlemler grubunun yerini aldı; hatırlatıcılar yalnız Makinist'te kalır. Makinist kullanıcının defteridir ve Onaylar, Hatırlatıcılar ile Fikirleri taşır.
- **Sekmeler sürüklenerek sıralanır.** Beş sekme fareyle ya da odaktayken Alt ile ok tuşlarıyla yer değiştirir; sıra kullanıcı ayarında (`sarmal.sekmeSirasi`) saklanır ve panel sıranın ilk sekmesiyle açılır. "Panel Sekme Sırasını Sıfırla" komutu varsayılana döndürür.
- **Girinti boyasının varsayılanı yeniden mor tül.** Editör her kademeyi içeri girdikçe hafifçe koyulaşan mor bir tülle boyar; gökkuşağı bantları `sarmal.girintiRenkleri` açılınca çizilir.
- **Kanon bu düzeni yazar.** YUZ-3.1 ve YUZ-3.3 maddeleri tanıların asıl yüzünü Sinyaller, kullanıcının defterini Makinist olarak tanımlar.

## 0.9.197 — 2026-10-28 (sekme geçişi eklentiyi beklemiyor)

- **Sekmeler anında değişir.** Panel beş sekmenin içeriğini hazır tutar; sekmeye tıklayınca içerik eklentiye gidip gelen bir yanıt beklemeden değişir. Eklenti uzun bir denetim turundayken de sekme geçişi donmaz.
- **Bir sekmenin içeriği başka sekmenin yerine çizilmez.** Eklentiden geç gelen bir güncelleme yalnız kendi sekmesine yazılır ve seçili sekmeyi değiştirmez. Önceki sürümde Makinist seçiliyken Yol Haritası ya da Mini Graf satırları görünebiliyordu.
- **Seçili sekmenin tek kaynağı panel.** Bölüm komutları ile paneldeki tıklama aynı seçimi yazar ve ikisi ayrışmaz. Gizli sekmeler de güncel tutulur.
- **Davranışı nöbetler koruyor.** Gerçek VS Code'da eklenti üç saniye kilitliyken yapılan altı sekme tıklamasının her birinde seçili sekme ile görünen içerik aynıdır; eski kusur geri konunca nöbet düşer.

## 0.9.196 — 2026-10-28 (panel Founder'ın çalışma düzenine döndü)

- **Panelde beş sekme ve geniş, alçak yerleşim.** Sekmeler Ray, Tren, Makinist, Gözlemler ve Ayarlar sırasıyla durur; Gözlemler ile Ayarlar şimdilik boş bölümdür. Sekme şeridi ve başlıklar küçüldü. Editörün altındaki geniş panelde Yol Haritası ile Mini Graf yan yana iki sütundur, dar panelde alt alta durur. Panel pencere boyuna göre sıkışıp küçük bir kutuya dönmez ve her açılış Ray sekmesiyle başlar.
- **Ağaç çizgileri hep görünür.** Ray, Tren ve Makinist ağaçlarında girinti çizgisi her zaman ince ve tül morunda çizilir; fare bir satırın üzerine gelince o dalın çizgisi, gri açıklaması ve simgesi renklenir.
- **Mini Grafta düğüme tıklamak dosyayı açar.** Klasik görünümdeki SVG bağları da yakalanır ve üç görünümün tıklaması dosyayı ilgili satırda açar, odak panelde kalır. Ray satırına tıklamak Mini Grafı baştan çizdirmez.
- **Editördeki renkli girinti bantları yeniden varsayılan.** Yedi renkli bantlar 0.9.193'teki renk ve genişlikleriyle döndü; `sarmal.girintiRenkleri` kapatılınca tül derinlik çizilir.
- **Onay kararı panelin içinde verilir.** Onaya tıklayınca dosya editörde Adımın satırında açılır; gerekçe kutusu ve onayla, şerhle onayla, reddet düğmeleri satırın altında, panelde belirir. Editörde kart açılmaz ve dosyanın üstü örtülmez.
- **Açılış hızlandı.** Denetim turu dosyaları sırayla değil sınırlı eşzamanlılıkla okur ve tek dosya tanısı turun kendi ağacından üretilir; gerçek VS Code ölçümünde başlangıç turu 1178 ms'den 739 ms'ye indi. Performans kanalı turu okuma, ayrıştırma, denetim, yayın ve bölünmez blok aşamalarına böler.
- **Bilinen açık.** Eklenti uzun bir denetim turundayken sekme geçişi gecikebilir; bu düzeltme bir sonraki sürümde gelir.

## 0.9.195 — 2026-10-24 (panel dışarıdan değişen dosyada bayat kalmıyor)

- **Editörün dışında değişen dosya panelde tazelenir.** Başka bir pencerede çalışan bir ajan, git ya da komut satırı bir `.sar` dosyasını değiştirdiğinde yol haritası eski Adım sayısını pencere yeniden yüklenene kadar gösterebiliyordu, çünkü tur açık belgeyi her zaman diskten önce okuyordu. Artık yalnız kaydedilmemiş değişiklik taşıyan açık belge bellekten okunur; öteki her dosyanın gerçeği disktir.
- **Değişen proje de denetlenir.** Bir dosya olayından sonra koşan dar tur yalnız odaktaki projeye daralıyordu ve dosyası değişen kardeş projenin çapraz tanıları yeniden hesaplanmıyordu. Tur artık odağın yanında değişen dosyaların projelerini de denetler; hangi projenin değiştiği bilinmiyorsa tam koşar. Performans kanalı denetlenen bütün projeleri adlarıyla gösterir.
- **Davranışı nöbetler koruyor.** İki kardeş kökü olan gerçek bir geçici dizinde koşan yeni sınama, onarımsız eklentide on testin yedisinde düşer ve onarımla onunu da geçer; her koruma mutasyonla kanıtlanmıştır.

## 0.9.194 — 2026-10-23 (Sarmal kabı tek panel oldu, vitrin mağazaya hazırlandı)

- **Sarmal kabı Ray, Tren ve Makinist sekmeli tek panel oldu.** Etkinlik çubuğundaki kap artık tek bir görünüm taşır. Ray sekmesi Yol Haritasını ve Mini Grafı, Tren sekmesi projede ilan edilmiş ajanları, geliştirmedeki Adımları ve son Koşum mührünü, Makinist sekmesi ise Onaylar, Hatırlatıcılar, Gözlemler ve Fikirleri tek ağaçta gösterir. Onay kartı yan sekmede açılır ve durum çubuğundaki sayaçlar Makinist sekmesine götürür.
- **Mini Grafın üç görünümü var.** Klasik görünüm cam mercekli rayları, varsayılan Ağaç görünümü her düğümü kendi satırında, İlerleme görünümü ise her Katmanı tamamlanan ve toplam Adım sayısıyla bir kart olarak gösterir; seçim `sarmal.miniGrafGorunum` ayarında saklanır.
- **Girinti boyasının varsayılanı tül derinlik oldu.** Her kademe tek renkte, içeri girdikçe hafifçe koyulaşan bir tül taşır; eski gökkuşağı bantları `sarmal.girintiRenkleri` ayarı açıldığında çizilir.
- **Gömülü kanona düşüş sakin bir bilgi olarak görünür.** Durum çubuğundaki işaret uyarı simgesi ve sarı zemin taşımaz; sarı zemin yalnız tam denetimin atlandığı, çöktüğü ya da eksik koştuğu gerçek sorun hâlinde verilir.
- **Mağaza vitrini seçilmiş adı ve açıklamayı taşır.** Görünen ad İngilizcede "Sarmal: Plan & Guardrails for AI Agents", Türkçede "Sarmal: Yapay Zekâ Ajanları için Plan ve Ray" olur ve paket mağaza için yazılmış ayrı bir İngilizce beniokuyla üretilir.
- **İngilizce pencerede arayüz İngilizce konuşur ve dosyadaki Türkçe adları anar.** Bindirme söküldü ve dosya her dilde olduğu gibi Türkçe görünür; tanılar, balonlar, tamamlama ve MCP araçlarının çıktıları İngilizce kipte İngilizcedir.
- **Kısıtlı modda simge kaybolmaz.** Güvenilmeyen klasörde Sarmal simgesi yerinde kalır, bir karşılama görünümü eklentinin neden sustuğunu söyler ve dil tanıma çalışmayı sürdürür.
- **Kırık bir dosya denetim turunu susturmaz.** Söz dizimi kırık bir dosya varken öteki dosyaların tanıları korunur ve eksik koşan tur durum çubuğunda kırık dosyanın adı ve satırıyla bildirilir.
- **Paketlenen motorun yeni tanıları geldi.** Profil tipi kişisel veri tanılarıyla birlikte doğdu; önek sicili ile düğüm kodu biçim tanısı, girinti ile yapının uyumunu ölçen gözlem ve yersiz teknoloji kaçışı uyarısı eklendi. Doğuşun kurduğu iki kanca artık kabuk gerektirmeyen Node betikleridir.

## 0.9.193 — 2026-09-20 (panel hiçbir Adımı düşürmüyor, Katman zemini iki kenarla yazılıyor)

- **Yol haritası Blok dışında doğmuş plan düğümünü artık gösteriyor.** Panel kökleri yalnız Blok ile Fazdan seçiyordu; Blokunun kapanış parantezi dışına doğmuş bir Katmanın Adımı bu yüzden ne görünüyor ne sayılıyordu ve panelin sayacı komut satırı karnesinden bir eksik kalıyordu. Artık bir Blokun ve bir Fazın dışında karşılaşılan her plan düğümü kendi başına köktür. Yerleşimin doğru olup olmadığına motor hükmeder; panelin işi var olanı göstermektir.
- **Aynı kodu taşıyan kardeş projelerde panel doğru düğümü seçiyor.** Bir çatının altındaki iki proje aynı kodu taşıdığında panel grafta ilk bulduğu düğümü alıyor ve bir projenin Adımını ötekinin durumuyla gösterebiliyordu. Panel artık düğümü satırın kendi dosyasından çözüyor; dosya eşleşmesi yoksa tahmin etmiyor ve düğümü çözülmemiş sayıyor.
- **Hiçbir Projeye bağlanamayan Faz bildiriliyor ve panel onu karneyle aynı sayıyor.** Motor, bir Projeye çözülemeyen Fazı bilgi düzeyinde bildiriyor; ders dünyası bu gözlemden muaftır. Kökü bulunmayan varlıklarda panelin toplamı ile komut satırının toplamı eşitlendi.
- **Ad alanlı atıf muaf tutulmuyor, doğrulanıyor.** Başka bir projenin kodunu ad alanıyla anan atıf bugüne kadar hiç ölçülmüyordu. Motor artık üç durumu ayırıyor: kardeş kök çözülebiliyor ve kod orada yaşıyorsa atıf geçerlidir, kök çözülüyor fakat kod yoksa atıf kırıktır, kök hiç çözülemiyorsa motor ölçemediğini açıkça söylüyor.
- **Kanon maddesinin `ilgili` listesinden tanıma gidiliyor.** Listenin tek doğru yazımı bölümün kök kimliğidir; editörde kimliğin üstüne gelindiğinde bölümün tanımına gidilebiliyor ve çıplak bölüm adı tanıyla bildiriliyor.
- **Katman zemini iki ayrı kenarla yazılıyor.** `kullanır` kenarı yalnız Teknolojiye, yeni `takım` kenarı yalnız Takıma yöneliyor; iki kenardan en az biri Katmanın zeminini beyan ediyor. Yanlış tipe yönelen kenar hedefin tipiyle birlikte bildiriliyor ve graf iki kenarı da zemin kaydına indiriyor. Eski yazımı taşıyan bir ağaçta Takıma yönelen `kullanır` satırları `takım` olarak yeniden yazılmalıdır.
- **Kitaplık kademesi zorunlu oldu ve anadizin ile plan ayrılığı kanona indi.** Kökün altına çıplak Raf yazıldığında motor kademe atlamasını uyarı düzeyinde bildiriyor ve öneri yapıştırılabilir bir iskelet taşıyor. Giriş ilanına Faz yazımı sarma sözleşmesinden düştü; zaman ekseni yalnız Proje içinde yaşıyor.
- **Davranışı nöbetler koruyor.** Her değişiklik kendi sınama dosyasıyla geldi ve her nöbet mutasyonla kanıtlandı: koruma bozulduğunda ilgili sınamalar kırmızıya düştü ve kaynak birebir geri konduğunda süit yeşile döndü.

## 0.9.192 — 2026-09-16 (yapı ağacının satırında açıklama kodun altına indi)

- **Ağaç satırında kod üstte, açıklama altta.** Okuma kipinin yapı ağacı her satırda kodu ve açıklamayı aynı satıra diziyordu; dar kenar sütununda açıklama dört satıra kırılıyor ve satır numarası uzakta kalıyordu. Founder gerçek bir plan dosyasında canlı inceleyip hükmünü verdi: kod kendi satırında durur, satır numarası kodun yanında yazılır ve açıklama kodun altında girintili bir gövde olarak akar. Tip simgesi, sarma girintisi, bağ çizgisi, satıra tıklayınca kaynağa gitme ve künye değişmedi; iki bölmenin yan yana duruşu Masa düzeninin parçasıdır ve korundu.
- **Düzeni nöbet koruyor.** İki yeni ölçüm üretilen sayfada kod ile açıklamanın aynı satır kutusunda dizilmediğini ve stilin ikisini alt alta dizdiğini denetliyor. Üç ayrı mutasyon — eski tek satırlı dizilişin geri konması, açıklamanın kod hanesinin içine taşınması ve stildeki sütun yönünün satıra çevrilmesi — nöbeti kırmızıya düşürdü ve geri alınınca yeşile döndü.
- **Paket kilidi sürümle hizalandı.** Eklentinin paket kilidi on üç sürüm boyunca eski numarada kalmıştı; sürüm artırımı bu kez kilidi de birlikte ilerletti.

## 0.9.191 — 2026-09-16 (doğan ağaç başka makinede de kuruluyor, okuma kipi Masa düzenine geçti)

- **Doğan ağacın kurulumu artık taşınabilir.** Doğuş paketinin yazdığı sunucu kaydı, denetim kancası ve kanon işaretçisi motorun yolunu bugüne kadar doğduğu makinenin mutlak adresiyle yazıyordu. Böyle bir ağaç bir depoya gönderilip başka bir makinede klonlandığında o adres orada bulunmuyor, sunucu hiç açılmıyor ve ajan hiçbir Sarmal aracı göremiyordu. Üç kayıt da yolu artık `${SARMAL_KOK}` ortam değişkeninden çözüyor ve hiçbiri varsayılan bir adres taşımıyor; varsayılan bilinçle konmamıştır, çünkü varsayılan bir değer arızayı susturur ve kullanıcıyı yanlış bir kuruluma sessizce bağlar.
- **Motor bulunamadığında kapı sessizce çekilmiyor.** Denetim kancası değişkeni okuyamadığında tek satırla denetimin koşmadığını söylüyor ve onarımı değişkenin adıyla gösteriyor. Eklentinin kanon işaretçisi okuyucusu da adresi değerlendirmeden önce ortam değişkenlerini genişletiyor; tanımsız ya da boş bir değişken adresi çözülemez yapıyor ve işaretçi yok sayılıyor, çünkü yarım genişletilmiş bir yol var olmayan bir dosyayı gösteren kayıttan farksızdır ve sonraki her aramayı yanıltır. Yazım yolu değişmedi: göreli adres ile sürüme göre adı değişen eklenti klasörü hâlâ reddediliyor.
- **Bağlanamayan sunucu ile tanımsız sunucu ayrıldı.** Doğan ağacın Türkçe ve İngilizce yönergesine birer hane indi. Hane, araç listesinde Sarmal araçları görünmediğinde ham taramaya geçilmemesini, önce istemcinin sunucu durumuna bakılmasını ve hiç listelenmeyen bir kaydın tanımsız sunucu, listelenip bağlanmayan bir kaydın ise bağlanamamış sunucu olduğunu öğretiyor; eksik ortam değişkeni uyarısının anlamı ile tek satırlık onarımı da yazılıyor. Bu cümle bugüne kadar yalnız doğum anında ve yalnız ağacı doğuran kişiye görünüyordu, oysa ağacı başka bir makinede klonlayan kişi onu hiç görmez.
- **Okuma kipi Masa düzeniyle yeniden kuruldu.** Sol bölmede gerçek bir yapı ağacı ile en altta katlanmış künye duruyor: ağaç iç içe bir listedir, her satır tipini simgesiyle söyler, satır numarası taşır ve tıklandığında kaynağın o satırı açılır. Sağ bölmede belge biçimli metin ile satır numaralı kaynak akıyor ve belgede zaten basılmış dizgilerin yerinde artık atıf görünüyor. Bu düzen, belge dışındaki her şeyin kaynaktaki hâliyle kod olarak durmasını isteyen kuralı korur.
- **Madde metnindeki atıflar tıklanabilir ve yazım türleri kendi başlığını aldı.** Bir atıfın hedefi aynı dosyadaysa o satırın çapasına, başka dosyadaysa o dosyanın satırına gidiliyor; çözülemeyen bir atıf bağlantı gibi görünmüyor ve düz metin kalıyor. Hüküm, Gerekçe, Örnek ve Zorlama tek paragrafta akmıyor, her biri kendi başlığıyla çıkıyor ve açıklaması başlığın altında girintili bir hanede duruyor.
- **Elle yazılmış renk kalmadı.** Önizleme yüzeyinde duran kırk iki renk değeri sıfıra indi ve renk kanonun kendi palet alanından dökülüyor; açık eşi olmayan renkler editörün ön plan rengiyle karıştırılıyor, dolayısıyla yüzey kullanıcının temasına uyuyor.
- **Yüzeyin gövdesi düzenleyici kabuğunu tanımıyor ve nöbetler onu koruyor.** Okuma kipi, VS Code'u hiç bilmeyen ayrı bir çekirdek gövdesine taşındı ve davranışı gerçek bir düzenleyici indirilmeden ölçülebiliyor. Belge bloklarını satır numaralarıyla döndüren ve boyanmış kodu satırlara bölen kapı tektir; belge yüzü aynı bölmenin üstünde yaşıyor ve çıktısı birebir aynı kalıyor, çünkü ikinci bir tarayıcı yazılsaydı iki yüzey er geç ayrışırdı. Renk değeri sıfırlığı, palet değişkeni ile tema belirtecinin gerçekliği, alan metinlerinin içerikte tek kez basılması ve yazım türü başlıklarıyla atıf bağlarının üretilmesi ayrı ölçümlerle korunuyor; dört mutasyonun her biri kendi nöbetini kırmızıya düşürdü.

## 0.9.190 — 2026-09-15 (mağazadan kurulan eklenti tam denetimi koşuyor, kanon işaretçisi komutla yazılıyor)

- **Kanonu bulunmayan projede tam denetim artık atlanmıyor.** Mağazadan kurulan paket diskte hiçbir kanon dosyası taşımadığı için eklenti, kanon işaretçisinden önce doğmuş ve diskinde kanon kopyası bulunmayan bir projede tam proje denetimini sessizce atlıyordu. O projede kırık atıf, disk mutabakatı ve bağımlılık grafı tanıları hiç doğmuyor ve boş panel temiz ağaç sanılıyordu. Derleme artık tip sistemi kaydını ve rehberi paketin içine kopyalıyor ve eklenti hiçbir gerçek kanon ya da işaretçi bulamadığında denetimi bu kopyayla koşuyor. Paketin kopyasıyla koşan panel komut satırıyla aynı hata bulgularını veriyor.
- **Kopya hiçbir kanonu gölgelemiyor.** Paketin kopyası keşif zincirinin son halkasıdır: projenin kendi kaydı, çalışma alanındaki ilanlı varlıkların kaydı ve kanon işaretçisinin adresi her zaman önce geliyor. Kopya her derlemede aynı kaynaktan yeniden üretiliyor, dolayısıyla elle yazılan ikinci bir kaynak doğmuyor.
- **Tam denetim koşmazsa bu söyleniyor.** Paketin kopyası da okunamazsa durum çubuğunda "Sarmal: tam denetim koşmadı" işareti beliriyor. İpucu atlanan kökü adıyla söylüyor, boş panelin temiz ağaç anlamına gelmediğini yazıyor ve eklentiyi yeniden kurmayı ya da kanon işaretçisini yazmayı öneriyor.
- **Taban kanon işareti yeni gerçeği söylüyor.** İşaretin metni "Sarmal: eklentinin kanonu" oldu ve ipucu eklentinin kendi kanon kopyasıyla çalışıldığını söylüyor. Kanon kaydını projeye kopyalama önerisi kalktı, çünkü kopya ilk kanon güncellemesinde bayatlar. İpucu bunun yerine kanon işaretçisini öneriyor ve işarete tıklamak işaretçi komutunu çalıştırıyor.
- **Kanon işaretçisini yazan komut eklendi.** Komut paletindeki "Sarmal: Kanon İşaretçisini Yaz" komutu, çalışma alanında bir Sarmal kanon kökü bulursa açık projenin `oz/siniflama/isaretci.json` dosyasına o kökün adresini yazıyor. İşaretçi sürüme göre adı değişen eklenti klasörünü asla göstermiyor, çünkü o adres eklenti güncellendiğinde kırılır; bu durumda komut eklentinin kendi kanonuyla zaten çalışıldığını ve işaretçiye gerek olmadığını söylüyor. Projede `oz/siniflama` klasörü yoksa komut ilan edilmemiş bir klasör doğurmuyor ve sebebini söylüyor.
- **Davranışı nöbetler koruyor.** Kanonsuz kökte paketin kopyasına düşülmesi, gerçek kanon ya da işaretçi varken kopyanın devreye girmemesi ve işaretçinin sürüme bağlı klasöre yazılmaması ayrı nöbetlerle ölçülüyor. Her korumanın mutasyonu kendi nöbetini kırmızıya düşürdü ve değişiklik geri alınınca nöbetler yeşile döndü.

## 0.9.189 — 2026-09-15 (kurulu paket depodaki derlemeden eskiyse bu artık görünüyor)

- **Kurulu paket bayatsa durum çubuğu bunu söylüyor.** Founder iki kez, 2026-08-28 ve 2026-09-11 tarihlerinde, panelde kaynağın hiç üretmediği bir uyarı gördü; sebep her seferinde kurulu eklentinin depodaki paketten eski bir motoru çalıştırmasıydı. Sarmal deposu çalışma alanında açıkken kurulu eklentinin sürümü depodaki paket bildiriminin sürümünden gerideyse durum çubuğunun sağında bir uyarı beliriyor. İpucu iki sürümü de adıyla söylüyor ve paketi yeniden kurmanın yolunu tam cümleyle veriyor. Uyarı pencere açıkken de güncel kalıyor, çünkü depodaki tek paket bildirimi izleniyor ve sürüm ilerlediği anda uyarı beliriyor.
- **Mağaza kullanıcısı hiçbir şey görmüyor ve açılış yavaşlamıyor.** Depo yalnız çalışma alanının kökünde ve bir kat altında aranıyor; mağazadan kurulan eklentinin çalışma alanında depo bulunmadığı için nöbet susuyor ve izleyici kurulmuyor. Keşif eşzamansız koşuyor ve açılışı bekletmiyor.
- **Kurulum betiği paketi işleme kimliğiyle damgalıyor ve kurulumu doğruluyor.** `arac/kur.mjs` geçici çalışma ağacındaki paket bildirimine paketin üretildiği işlemenin kimliğini yazıyor; ana ağaçtaki bildirim değişmiyor. Kurulumun hemen ardından VS Code'un kendi kayıt dosyasından kurulu paketi okuyor ve az önce üretilen paketle sürüm ile damga üzerinden karşılaştırıyor. Aynı numarayla yeniden paketlenen eklentinin düzenleyicide tazelenmediği 2026-08-08 tuzağı bu karşılaştırmayla kurulum anında adıyla söyleniyor ve betik sıfırdan farklı kodla çıkıyor. Sürüm numarasını her paketlemede ilerletme kuralı değişmedi.
- **Nöbetler sahte uzantı klasörüyle ölçülüyor.** Kurulu paketin eski olduğu, aynı olduğu ve aynı numarada başka bir derlemenin kurulu kaldığı hâller bellekte kurulan bir uzantı klasörüyle sınanıyor ve gerçek kuruluma dokunulmuyor. Keşfin tek katta kaldığı okuma sayısıyla ölçülüyor.

## 0.9.188 — 2026-09-15 (mühür bulgusu tıklanınca mühürlü dosyayı açıyor, geribildirim hasadı ilan edilen rafa yazıyor)

- **Sonraya bırakılmış dosya bulgusuna tıklamak artık o dosyayı açıyor.** Founder Hatırlatıcılar panelinde sonra mühürlü bir bulguya tıkladığında mühürlü dosyanın değil projenin anadizininin açıldığını gösterdi. Sebep bulgunun giriş dosyasına yazılması ve hangi dosyayı anlattığını taşımamasıydı. Bulgu artık anlattığı dosyanın konumunu taşıyor ve tıklama o dosyanın başına gidiyor. Kayıt giriş dosyasının altında durmaya devam ettiği için paneldeki ve komut satırındaki sayılar değişmedi. Gözlemler panelindeki arşiv ve eğitim mührü bulguları aynı kusuru taşıyordu ve aynı biçimde onarıldı.
- **Yüzeydeki yol komut satırındaki yolla aynı görünüyor.** Komut satırında `is/plan/blok/@SONRA@_prf_isci.sar` yazan yol panelde klasör parçası kaybolmuş olarak `is@SONRA@_prf_isci.sar` görünüyordu. Panel etiketindeki mutlak yol kısaltması eşleşmenin nerede başladığına bakmıyor ve göreli bir yolun kuyruğunu mutlak yol sanıyordu. Kısaltma artık yalnız gerçekten mutlak olan yolu dosya adına indiriyor; göreli yol olduğu gibi kalıyor.
- **Geribildirim hasadı ağacın ilan ettiği öğrenme rafına yazıyor.** Hasat komutu öğrenme rafını kökün hemen altında arıyordu, oysa doğuş paketi öğrenme kartlarını öğreti kitaplığının içindeki rafa yazıyor. Bu ayrışma ya komutun hiçbir şey yazmadan sessizce dönmesine ya da kökte ilan edilmemiş bir klasörün doğmasına yol açıyordu. Komut artık yazacağı yolu kökün giriş dosyasındaki Kitaplık ve Raf beyanından çözüyor; doğuşla açılan bir projede dosya `ogreti/ogrenme/geribildirim.sar` yoluna iniyor. Giriş dosyası bir öğrenme rafı ilan etmiyorsa komut klasör uydurmuyor ve rafın ilan edilmesi gerektiğini bir uyarıyla söylüyor.
- **Komutun adı ve bitiş iletisi gerçek yolu söylüyor.** Komutun Türkçe ve İngilizce adı doğuşun ürettiği `ogreti/ogrenme/geribildirim.sar` yolunu gösteriyor. Hasat bittiğinde çıkan ileti ise dosyanın gerçekten yazıldığı yolu iki dilde de adıyla söylüyor.
- **Onarımları nöbetler koruyor.** Tıklama hedefi, etiketteki yol ve hasadın hedefi ayrı nöbetlerle ölçülüyor. Dört ayrı mutasyonun her biri kendi nöbetini kırmızıya düşürdü ve değişiklik geri alınınca nöbetler yeşile döndü.

## 0.9.187 — 2026-09-15 (taze klonda ilk denetim hatasız, Sarmal araçları oturumun klasöründe çalışıyor)

- **Taze klonda ilk denetim artık hata vermiyor.** Sarmal'ı GitHub'dan indiren geliştirici hiçbir şey derlemeden denetim koşturduğunda, derleme sırasında üretilen ve depoya girmeyen gömülü kanon dosyası için bir hata görüyordu. Denetim artık deponun yok sayma dosyasında tam yoluyla ve joker kullanılmadan adlandırılmış bir dosyanın diskte bulunmasını beklemiyor, çünkü böyle bir dosya tanımı gereği derleme çıktısıdır. Panel aynı denetim çekirdeğini kullandığı için eklenti de bu dosya için hata göstermiyor.
- **Muafiyet dar tutuldu.** Joker taşıyan, bir dizine yönelen ya da her derinlikte eşleşen yok sayma satırları muafiyet doğurmuyor ve olumsuzlama satırıyla geri alınan yol da muaf sayılmıyor. Yok sayılmayan ve diskte bulunmayan bir dosya beyanı eskisi gibi hata olarak raporlanıyor.
- **Çekirdek yanı: Sarmal sunucusunun araçları oturumun açıldığı klasörde kendiliğinden çalışıyor.** Çalışma alanı kökü isteyen dokuz araçta dizin alanı artık zorunlu değil; ajan dizin vermezse araç oturumun çalışma dizininde çalışıyor. Verilen dizin bu dizinin dışındaysa araç işi yine yapıyor, fakat cevabının ilk cümlesinde bunu açıkça söylüyor. Araç adları ile parametre adları değişmedi.

## 0.9.186 — 2026-09-15 (bildirimler kelimeyle, satır sonu notları Sarmal simgesiyle konuşuyor)

- **Bildirim kutusunda ve durum çubuğu iletilerinde emoji kalmadı.** Founder sade hâli seçti: eldeki Sarmal simgeleriyle çizilebilen yerde işaret simge ailesinden gelir, çizilemeyen yerde yalnız kelime kalır. VS Code bu iki yüzeyde eklentinin kendi görselini göstermediği için giydirme, eski kopya, iskelet ve yasak geçiş bildirimleri ile panel odağı ve geri alma iletileri artık yalnız kelimeyle görünüyor. Durum çubuğu sayaçlarının VS Code simgeleri değişmedi.
- **Satır sonu notları simgesini Sarmal ailesinden alıyor.** Editörde Founder onayı bekleyen kapının, terfi bekleyen dersin ve uyarının satır sonundaki notu emoji yerine ailenin kapı, terfi ve uyarı simgesini taşıyor ve kelimesi yanında duruyor. Yeni simge çizilmedi; notlar raftaki mevcut simgelerin zaten üretilen renkli çizimleriyle basılıyor. Yanıp sönme korunuyor: parlak evrede renkli simge ile kelime, sönük evrede aynı simgenin mat hâli görünüyor.
- **Yol Haritası'nda planlanmamış Blok kelimeyle söyleniyor.** Sayacın önündeki buz işareti kalktı ve sayaç Türkçe yüzeyde "planlanmamış [2/5]", İngilizce yüzeyde "unscheduled [2/5]" biçiminde yazılıyor.
- **Gerilemeyi nöbetler durduruyor.** Arayüz işareti envanterinde açık borç ve borç tavanı sıfıra indi. Bir satır sonu notuna ve bir durum çubuğu iletisine emoji bilerek geri kondu, iki nöbet de kırmızıya düştü ve değişiklik geri alınınca yeşile döndü.

## 0.9.185 — 2026-09-13 (gidilemeyen kodun bildirimi sonucu başta söylüyor)

- **Ret bildirimi artık ne olduğunu ilk sözcükte söylüyor.** Founder canlı pencerede tanımı olmayan bir koda tıkladığında bildirimin çıktığını, fakat ne dediğinin anlaşılmadığını bildirdi. İki sebep vardı: cümle iç terimlerle yazılmıştı ve bildirim kutusu cümlenin sonunu kestiği için asıl sonuç olan gidilemediği bilgisi hiç görünmüyordu.
- **Üç cümle kısa ve sade yazıldı.** Her ret cümlesi "Gidilemez:" ile başlıyor ve sebebi gündelik dille söylüyor: tanımı olmayan kod için hiçbir yerde tanımlı olmadığı, başka projedeki kod için başka bir projenin kodu olduğu, öğretim örneğindeki kod için yalnız öğretim örneklerinde bulunduğu söyleniyor. Cümleler artık kanon maddesi anmıyor. İngilizce yüzeyde aynı cümleler "Cannot navigate:" ile başlıyor.
- **Ret kuralları ve gezinme davranışı değişmedi.** Değişen yalnız bildirimin metnidir; tanımlı kodda gezinme eskisi gibi çalışıyor ve bildirim doğmuyor. Nöbet üç sebebin iki dilde de ayrı cümle ürettiğini, her cümlenin sonuçla başladığını ve kanon maddesi anmadığını ölçüyor; baş ölçümü iki ayrı mutasyonla, önce Türkçe sonra İngilizce cümlenin başı bozularak kırmızıya düşürüldü.

## 0.9.184 — 2026-09-13 (başka projenin Fazına bağlanan Blok kendi projesinde duruyor)

- **Çapraz proje Bloku artık kendi projesinin altında görünüyor.** Founder çatı penceresinde laboratuvarın Bulgu Kapatma Blokunun Yol Haritası panelinde laboratuvarın altında değil, Sarmal projesinin Çatı Mevsimi Fazının altında durduğunu ve iki açık Adımının o Fazın sayacına eklendiğini gördü. Aynı desen kapalı üründeki üç Blokta da vardı. Sebep panelin çağır çevrimiydi: motorun mevsim çevrimi ad alanlı beyanı doğru biçimde gerçek bir Faz bağı sayıyor ve Faza sanal bir çağır kenarı kuruyordu, panel ise her çağır kenarını Bloku o Fazın altına taşıma emri olarak okuyordu.
- **Bağ silinmedi, yalnız yeri değişti.** Başka bir projenin Fazına ad alanıyla bağlanan Blok artık kendi projesinin altında duruyor ve satırının yanında "Sarmal projesinin Çatı Mevsimi Fazına bağlı" notunu taşıyor; ipucu balonu Blokun o Fazın sayacına katılmadığını da söylüyor. Yabancı Fazın sayacı bu Bloku saymıyor, çünkü her projenin işi kendi ağacında sayılır. Motorun Faz bağına dokunulmadı: ad alanlı beyan gerçek bir Faz bağı sayılmaya devam ediyor ve fazsız Blok tanısı ateşlenmiyor.
- **Aynı proje içindeki davranış değişmedi.** Niteliksiz `mevsim:` beyanı, gerçek `çağır` kenarı ve kendi projesini ad alanıyla yazan Blok eskisi gibi Fazın altına taşınıyor ve sayaçlar Faza kabarcıklanıyor. Karar vscode'suz panel çekirdeğine indi ve iki yönü ayrı ayrı ölçen nöbetlerle korunuyor; üç ayrı mutasyonun her biri yalnız kendi yönünün nöbetini kırmızıya düşürdü. Panel turu yeni bir dosya araması ya da belge açma eklemedi.

## 0.9.183 — 2026-09-13 (arayüz işaretleri Sarmal'ın kendi simge ailesinden geliyor)

- **Kullanıcıya görünen yüzeylerde emoji kalmadı.** Komut adları, ayar açıklamaları, rehber sayfaları, ipucu metinleri ve ağaç açıklamaları emojisiz basılıyor ve kelimeler yerinde duruyor. YUZ-4.2 hükmü gereği emoji yalnız kaynak anlatımında ve takdir yüzeyinde meşru kalıyor.
- **İpucu balonunun işaretleri simge ailesinden çiziliyor.** Balondaki işaretler artık platforma göre başka çizilen emojiler değil, ailenin ölçüleriyle çizilmiş vektörel simgeler. Aileye belge, etiket, ajan, varsayılan, kenar, anahtar, dil, işleç ve yıldız olmak üzere dokuz yeni simge eklendi.
- **Gerilemeyi nöbet durduruyor.** Arayüz işareti nöbeti artık bütün kaynak dosyalarını, manifesti, rehber sayfalarını ve parçacıkları kapsıyor; bir yüzeye emoji geri konduğunda süit kırmızıya dönüyor.

## 0.9.182 — 2026-09-11 (koni taşması kanonun kendi maddelerinde sahte bulgu üretmiyor)

- **Kanonun maddeleri artık birbirinin konisine yığılmıyor.** Koni taşması tanısı, bir düğüme kapsam yoluyla yirmiden fazla kural düştüğünde bağlam boğulmasını bildirir. Motor genel kapsamlı kuralları aynı dosyadaki bütün düğümlere düşürdüğü için kanonun ORK bölümündeki sekiz Karar maddesi aynı dosyadaki yirmi iki genel kuralı kendi yükü sayıyor ve Sarmal'ın kendi deposunda sekiz uyarı üretiyordu. Oysa bir kanon maddesi, ajanın üzerinde çalıştığı bir iş düğümü değil, bir hükmün kendisidir.
- **Ölçüt dosya yolundan değil, iki beyandan türüyor.** Genel ya da tümü kapsamlı bir kural hiçbir tipi adıyla anmaz ve anlamı yönettiği iş düğümleridir; tipi şemada Yasa rolünde olan bir düğüm ise, yani Karar, Politika, Kural, Anayasa, Mevzuat ve kural tipleri, yükün kaynağıdır. Bu yüzden joker kapsamlı bir kural Yasa rolündeki düğüme yük olarak düşmüyor. Bir Kararı adıyla, ailesiyle ya da koduyla açıkça hedefleyen kural ise düşmeye ve sayılmaya devam ediyor. Kanonun metnine, madde sayısına, dosyalara bölünüşüne ve yirmilik eşiğe dokunulmadı.
- **Kullanıcı projesindeki gerçek taşma görünür kalıyor.** Yirmi bir genel kural taşıyan bir dosyada Blok ve Adım düğümleri uyarı almaya devam ediyor, yanlarındaki Karar susuyor ve yirmi kuralda kalan düğüm sessiz kalıyor. Mevcut eşik nöbetleri değiştirilmeden yeşildir.
- **Panel kartı ile uyarı aynı hükmü veriyor.** Yol Haritası kartındaki bağlı kurallar listesi ile koni taşması sayımı artık aynı yük predikatından ve aynı şema evreninden besleniyor; bir Karar düğümünün kartı da ona düşmeyen genel yasayı saymıyor. Yapısal koşulların değerlendirilmesi eski kapsam çözümünü kullanmayı sürdürüyor, çünkü bu değişiklik yalnız bağlam yükünün sayıldığı evreni düzeltir.
- **Ölçüm ve kanıt.** Sarmal'ın kendi kökünden koşan denetim sekiz uyarıdan sıfır hata ve sıfır uyarıya indi. Beş yeni nöbet kuruldu ve dört ayrı mutasyonun dördü de beklenen nöbetleri kırmızıya düşürdü: düzeltmenin sökülmesi, joker yükün her yerde susturulması, panel listesinin eski predikata döndürülmesi ve çapraz rol beyanının okunmaması.

## 0.9.181 — 2026-09-11 (dosya mühürleri: arşiv, eğitim ve sonraya bırakılan iş adıyla ayrılıyor)

- **Bir dosyanın canlı kaynak olmadığını artık adı söylüyor.** Dosya adının başına yazılan bir mühür, `@ARSIV@_`, `@EGITIM@_` ya da `@SONRA@_`, dosyanın işi bitmiş tarih mi, ders örneği mi, sonraya bırakılmış iş mi olduğunu bildiriyor. Arşiv ve sonra mühürlü dosyalar graf, karne ve tanı sayımının dışında kalıyor; eğitim mühürlü dosya okunup doğrulanıyor, fakat karneye girmiyor. Kural kanonda MIM-3.4 maddesi olarak yaşıyor ve eskiden klasör adından tahmin yürüten örtük muafiyetin yerine dosyanın sahibinin açık beyanını koyuyor.
- **Mühür hiçbir zaman sessiz değil.** Her denetim mühürlü dosyaları türüyle ve adıyla listeliyor, sonraya bırakılmış dosya kaç gündür beklediğiyle Hatırlatıcılar panelinde görünüyor ve yeni mühürlenen dosya kancada o anda bildiriliyor. Ebedî kural taşıyan bir dosya arşiv mührü alamıyor, çünkü ebedî kuralı graftan çıkarmak onu silmek demek; mühürsüz bir dosya adında büyük harf ya da tanınmayan bir mühür uyarı üretiyor.
- **Biçim ölçümle seçildi.** Köşeli parantez kabukta desen hatası verdi, diyez işareti kabukta yorum sayılıp komutun anlamını sessizce değiştirdi; `@` işareti ise zsh ve bash kabuklarında ve git ile `.gitignore` deseninde tırnaksız çalıştı.

## 0.9.180 — 2026-09-11 (çatı kökünden tek denetim, her proje kendi hanesinde)

- **Çatı artık altındaki projeleri sahipleniyor.** Bir çalışma alanının ilan ettiği kitaplığın altında yaşayan her Proje kökü grafta o çalışma alanının altına bağlanıyor; bugüne kadar projeler çatının altında değil yanında öksüz duruyordu. Gerçek çatıda üç proje kökü de çalışma alanı düğümüne bağlandı ve tek projeli bir deponun grafı bayt bayt aynı kaldı.
- **Aynı şablondan doğan projeler birbirini yutmuyor.** Kardeş projeler aynı kitaplık ve raf kodlarını taşıdığında her kod kendi Projesinin altında ayrı bir düğüm olarak yaşıyor; kodlara önek eklenmiyor, ayrım yalnız birleştirme anında yapılıyor. Gezinme, etki ve arama araçları aynı adı birden çok projede bulduğunda hepsini projesiyle birlikte gösteriyor ve sessizce birini seçmiyor.
- **Çatı kökünden koşan denetim her projeyi kendi kökünden ölçüyor.** Meyve yolu, ebedî kilit ve disk mutabakatı artık bulgunun sahibi olan projenin kökünden çözülüyor ve bulgular Proje koduyla ayrı hanelerde toplanıyor. Ölçüm: Sarmal'ın hanesi çatı kökünden üç yüz altmış beş hatadan sıfıra indi ve kendi kökünden okunan tabloyla birebir aynı hâle geldi. Bedeli, çatı kökünden koşumun yaklaşık yüzde yetmiş uzamasıdır.
- **Mühürlü mevsimin açık iş taşıması artık görünüyor.** Metninde mühürlendiğini ya da işini devrettiğini yazan bir mevsim hâlâ açık Adım sarıyorsa yeni bir gözlem bunu bildiriyor; ölçüt metnin iddiası değil grafın sayısıdır ve gözlem hiçbir kapıyı kırmızıya düşürmüyor.

## 0.9.179 — 2026-09-10 (yeni ağaç kademe kademe doğuyor, tanı panele ulaşıyor)

- **Doğuş paketi artık kapısız bir kök bırakmıyor.** Founder yeni bir Sarmal ağacını kurarken ajanın acele edip yanıldığını bildirdi ve aynı çatı iki kez kurulup iki kez silindi. Ölçüm kusurun yerini gösterdi: paket bir proje için altı, bir çalışma alanı için sekiz dosya yazıyordu ve doğan kökte ne yürütücü ayarı, ne kanca, ne MCP kaydı, ne de yok sayma istisnası vardı; yani ağaç doğduğu anda hiçbir kapının arkasında değildi ve ilk yanlış hamleyi hiçbir şey durdurmuyordu. Paket bugün proje için on üç, çalışma alanı için yirmi iki dosya yazıyor. Yeni gelenler şunlardır: yok sayma istisnası, MCP sunucu kaydı, yürütücü yönergesinin bayt özdeş ikizi, yürütücü ayarı ile iki kanca betiği ve tip kanonu işaretçisi.
- **Doğan ağacın hafızası artık depoya giriyor.** Kullanıcı düzeyindeki küresel yok sayma kuralı `*.sar` desenini taşıyabilir ve o makinede doğan bir projenin bütün planı sessizce izlenmeden kalır. Doğuş paketi bu yüzden depo kuralına üç satırlık istisna yazıyor. Gerçek bir git deposunda ölçüldü: doğan beş `.sar` dosyasının beşi de izleniyor, hiçbiri yok sayılmıyor; var olan bir yok sayma dosyasının kendi satırları olduğu gibi korunuyor ve istisna tam bir kez yazılıyor. Ölçümün yapıldığı makinenin küresel yok sayma dosyası `.sar` desenini gerçekten taşımaktadır, yani istisna kuramsal bir önlem değildir.
- **Kitaplık kademesi doğuşta da, öğretimde de zorunlu.** Dallanan her klasör bir Kitaplıktır ve raflar Kitaplıkların içinde yaşar; kökün altına çıplak raf dizilmez, çünkü ağaç büyüdükçe giriş dosyası okunamaz bir raf listesine döner. Paket bu kademeyi kendi ürettiği ilanda uyguluyor, karşılama kartı örneğinde gösteriyor ve beyansız yapı tanısının çözüm satırı artık Raf değil Kitaplık öneriyor.
- **Planlama artık yavaş olduğunu kendi ağzıyla söylüyor.** Doğuş rehberi üç yeni bölüm kazandı. Birincisi Sarmal'ın ne için var olduğunu anlatır: motor kod değil niyet üretir ve hedef, uzun ömürlü ve karar yoğun bir işi insan ile ajanın birlikte yürütebilmesidir. İkincisi ağacın tek hamlede değil kademe kademe kurulduğunu, her kademenin ayrı bir insan onayı durağı olduğunu ve üst kademe onaylanmadan alt kademenin yazılmadığını bildirir. Üçüncüsü planlamanın yavaş olduğunu söyler: mimari önce konuşulur, her kademede somut seçenekler sunulur ve belirsizlik görüldüğünde varsayım değil soru üretilir. Rehbere ayrıca gerçek koşumlarda kaydedilmiş beş anti-desen indi; hiçbiri varsayım değildir, her biri ölçülmüş bir yanılgıdır.
- **Öğretim kapısı boş dizinde de cevap veriyor.** Bir ağaç henüz doğmadan sorulan "çalışma alanı nedir" ya da "teknoloji nasıl ilan edilir" sorusu eskiden cevapsız kalıyordu, oysa asıl yardıma o anda ihtiyaç vardır. Öğretim kapısı artık boş dizinde de koşuyor ve konu kartının tam metnini döndürüyor; beş ayrı yazım denendi ve beşi de aynı kartı getirdi.
- **Zaman ekseni projeye bağlandı.** Bir Faz hangi Projenin mevsimi olduğunu bugüne kadar grafta söylemiyordu; kimlik normalleştirmesi tek eve alındı ve graf bu kenarı gördü. Ölçüm: proje kökünden çözülen graf otuz üç düğümden yedi yüzün üzerine çıktı. Düzeltmeden önce gelen otuz üç düğümün tamamı Kitaplık, Raf, Teknoloji ve Sınıflama idi; ne bir Faz, ne bir Blok, ne bir Adım geliyordu. Bugün aynı kök yedi yüz dört düğüm döndürmekte ve içinde beş Faz, yirmi sekiz Blok ile dört yüz on üç Adım görünmektedir. Aynı düzeltme çalışma alanı çatısının Faz içeremeyeceği hükmünü de zorlar hâle getirdi.
- **Panelin körlüğü kapandı: tanı üreten hiçbir yol artık insandan gizli değil.** Founder bir uyarının panelde görünmediğini bildirdi ve kusur ölçüldü: motorun tanı üreticilerinden yalnız yirmi ikisi panele ulaşıyordu, hata ya da uyarı üretip panele hiç ulaşamayan otuz üretici vardı. Panel bugün elli iki üreticiden besleniyor ve panele ulaşamayan hata/uyarı üreticisi sayısı sıfırdır. Bu depoda panele düşen tanı sayısı birden elli ikiye çıktı. Maliyet değişmedi, çünkü denetim o üreticileri iki hâlde de zaten koşturuyordu; panele taşınan şey yeni bir hesap değil, var olan hesabın görünür kılınmasıdır. Yalnız komut satırında kalan dokuz girdinin dokuzu da bilgi düzeyinde konuşmakta ve her biri neden orada kaldığını yazılı gerekçesiyle bildirmektedir. Mutasyonla kanıtlandı: panelin atıf kaynağı söküldüğünde on beş nöbetin altısı kırmızı yandı, geri alındığında on beşi de yeşile döndü.
- **Çapraz proje atıfları artık kardeş kökleri gerçekten görüyor.** Kardeş kök okuyucusu yalnız Raf kademesini tarıyordu, dolayısıyla Kitaplık hükmünden sonra doğan her çatıya yapısal olarak kördü. Gezinme aracı üç durumlu hâle geldi ve kapalı depoda ölçülen çapraz atıf hatası on birden üçe indi.
- **Terfi kapısı ölçümü üretim yoluna bağlandı ve hiçbir tanının düzeyi yükseltilmedi.** Sekiz ayrışan tanı kimliklendirildi ve üç sütun yan yana kayda indi: kanonun öngördüğü düzey, bugünkü kademe ve canlı bulgu sayısı. Sayılar motorun kendi tür dökümünden bağımsız olarak doğrulandı ve birebir tuttu. Terfi yapılmadı, çünkü kanıtsız terfi yasaktır ve üç tanı hâlâ canlı bulgu taşımaktadır; kararı bulgu sayısı verir, iddia değil.
- **Öğretim yüzeyleri artık var olmayan bir rafı adres göstermiyor.** Doğuş paketi öğrenme kartlarını öğreti kitaplığının içindeki öğrenme rafına yazmaktadır, buna karşılık karşılama kartı, yönerge ikizi, rehber üreteci, beceri kartı başlığı ile öğretim aracının açıklaması kartların kökün hemen altındaki çıplak bir rafta yaşadığını söylüyordu; yani kartı okuyan ajan var olmayan bir yol öğreniyordu. Aynı kusurun ikizi tasarım sözlüğünde bulundu ve o da kitaplık önekiyle tazelendi. Bir üçüncü kalem, prizma aracının Türkçe hanesinin dört yüzden yalnız üçünü sayması, İngilizce haneyle eşitlendi. Sızıntının bugüne kadar yaşamasının sebebi de kapandı: bayat adresi ölçen nöbet yalnız tek bir yolu arıyordu ve üç satırlık bir nöbet ailesine çevrildi. Aile kendi doğruluğunu da ölçmektedir, çünkü hiçbir şey yakalamayan bir desen de yeşil kalırdı; altı mutasyonun altısı da beklenen nöbeti kırmızıya düşürdü.

- **Belge yüzleri doğan ağacın gerçek adresini gösteriyor.** İki kök belgesindeki çalışma ağacı çizimi bugünkü on üç dosyalık pakete göre yeniden yazıldı, Kitaplık kademesi anlatıya girdi ve örnekteki plan dosyası artık gerçekte doğduğu yerde gösteriliyor. Belgedeki sayısal iddialar da yeniden ölçüldü: tanı sayısı yüz yetmiş beş, kanon madde sayısı yüz on dokuz, örnek projenin karnesi yirmi düğüm ile üç Adımdır. Bir tanı alıntısının satır ve sütun numarası gerçek koşumla düzeltildi.

## 0.9.178 — 2026-09-02 (niyet metinleri her projede beyaz)

- **Dizgi değerleri artık anlamsal token alıyor.** Founder bir aydır süren kusuru bildirdi: niyet metinleri (`ne`, `görev`, `kabul`, `sınır`) doğan projelerde editörün kendi dizgi rengine düşüyor ve mavi görünüyordu. Kusurun yeri bir aydır yanlış aranmıştı. Dizgiler yalnız TextMate kapsamıyla boyanıyordu ve o kapsamın rengi paketin ilanından boyayıcıya hiç ulaşmaz; bu iki bağımsız ölçümle saptanmış bir VS Code davranışıdır. Dolayısıyla kanonun beyazı yalnız deponun kendi ayar dosyasını taşıyan pencerede görünüyordu. Dizgi bugün çalışan yola alındı: otuz birinci anlamsal tip olarak ilan edildi, rengini kanonun kendi dizgi değerinden alıyor ve kapsam köprüsüyle kullanıcının kendi teması da onu boyayabiliyor.
- **Kusurun bir ay yaşamasının sebebi de kapandı.** Token üretimini ölçen hiçbir nöbet yoktu; renk sağlayıcısı dışa açıktı fakat hiçbir sınama onu çağırmıyordu. Sağlayıcı artık sahte bir yürütücüyle gerçekten koşturuluyor ve üretilen token akışı sayılıyor. Dört nöbet eklendi: dizginin token aldığı, tokenin tırnakları da kapsadığı, çok satırlı dizginin bilinçle atlandığı (bir anlamsal token satır sınırını aşamaz) ve kod değerinin dizgi tokenine düşmediği ölçülüyor. Mutasyonda dizgi dalı söküldüğünde iki nöbet birden kırmızı yandı.

## 0.9.177 — 2026-09-02 (taban kanon işareti yalnız gerçek kusurda yanıyor)

- **Durum çubuğundaki "taban kanon" işareti artık her projede yanmıyor.** Ölçüm gürültünün kaynağını gösterdi: kanon araması dosyadan yukarı yürüdüğü için Sarmal deposunun kendi kökü dışında çalışan herkes bu işareti alıyordu ve doğuş paketiyle doğan her yeni proje ilk gününde onunla karşılanıyordu, oysa hiçbirinin tip sistemi eksik değildi. İşaretin kendi gerekçesi kullanıcının gördüğünü projesinin kendi tip sistemi sanmamasıdır; bu gerekçeye göre iki hâl ayrıldı. Örtü dosyası yoksa proje kendi tipini hiç eklememiştir ve gömülü kanon eksik bir kanon değil Sarmal kanonunun ta kendisidir, işaret basılmaz. Örtü varsa fakat taban bulunamıyorsa gerçek kusur budur ve işaret basılır, çünkü örtü tabana eklenerek yüklenir; tabansız örtü sessizce düşer ve kullanıcı kendi ilan ettiği tipleri göremezken sebebini hiçbir yerden okuyamaz.
- **İki hâl de nöbete bağlandı ve mutasyonla kanıtlandı.** Koşul söküldüğünde örtüsüz nöbet kırmızı yandı, geri alındığında dosya sağlaması birebir döndü.

## 0.9.176 — 2026-09-02 (renk varsayılan olarak geliyor, kullanıcı ayarından değiştirilebiliyor)

- **Kanon paleti artık kurulur kurulmaz her projede görünüyor.** Founder, eklentinin renk hükmünün yanlış uygulandığını bildirdi: hüküm rengin kullanıcı tarafından ayarlardan değiştirilebilmesini istiyordu, rengin hiç gelmemesini değil. Paket bugüne kadar hiçbir anlamsal renk ilan etmiyordu ve kanon paletini yalnız Sarmal temasını seçen kullanıcı görüyordu; doğan her yeni projede otuz anlamsal tip kullanıcının kendi temasının tek rengine düşüyor ve ayrım kayboluyordu. Ölçüm bunu doğruladı: kapsam köprüsü otuz simgeyi yalnız dört TextMate kümesine bağlıyor ve on dokuzu tek kümede topluyor. Artık paket otuz anlamsal renk kuralını açık tema eşleriyle birlikte varsayılan olarak ilan ediyor. Bu bir dayatma değildir: kullanıcının kendi ayarı her koşulda varsayılanın üstündedir.
- **Anlamsal vurgu küresel değil, yalnız Sarmal dilinde açılıyor.** Vurgu tercihi bütün diller için zorlanırsa başka dillerin ve temaların kararı ezilir; tercih bu yüzden `[sarmal]` dil bloğunda yaşıyor.
- **Dizgi rengi ilanı hâlâ yok ve bu bilinçli.** O ilanın boyayıcıya ulaşmadığı iki bağımsız ölçümle saptanmıştır; çalışmadığı hâlde duran bir beyan kapıya yalan söyletir. İki anahtarın gerekçesi ayrıdır ve nöbetleri de ayrıdır.

## 0.9.175 — 2026-08-31 (tek ağaç gerçek kabukta nöbete bağlandı)

- **Panelin turun yayınına bağlanması artık gerçek VS Code kabuğunda altı nöbetle korunuyor.** Bir panel turunda dosya araması ile belge açma sayacının kıpırdamadığı, daraltılmış turun görüntü boyutunun tam turla aynı olduğu, kırık ile okunamayan kümelerinin kesişmediği ve dört kümenin taranan yolu bölüştüğü, turun panelde tek değişim olayı ürettiği, turun diskten okuduğu hiçbir dosyayı paylaşılan belleğe yazmadığı ve görüntüden kurulan panel ağacının eski taramayla aynı kod kümesini verdiği ölçülüyor. Üç mutasyon her birinin kendi nöbetini kırdığını kanıtladı.
- **Nöbetler ölçümü eklentinin dış yüzünden okuyor, kendi ithalinden değil.** Gerçek kabuk testleri paketlendiğinde ithal edilen üretim modülünün ikinci bir örneği test paketine girer ve o örneğin sayaçları daima sıfır kalır; sayacı kendi ithalinden okuyan bir nöbet, canlı panel yüz kere dosya arasa bile sahte yeşil yanardı. Bu yüzden eklentinin dışa açık yüzüne beş salt okur ölçüm kapısı ile bir tur sayacı eklendi. Hiçbiri hesap yapmaz, yazmaz ve üretim yolunda okunmaz; davranış değişmedi.
- **Gerçek kabuk süitinin gövdesi ilk kez plana bağlandı.** Dizin deponun doğduğu geceden beri plana bağlı değildi; yedi dosyanın tamamı meyve olarak ilan edildi, çünkü tek dosyayı ilan etmek kardeşlerini yetim bırakır ve süitin plandaki izi yine okunamaz kalırdı.

## 0.9.174 — 2026-08-31 (panel turun tek yayınından beslenir)

- **Yol Haritası ile Onaylar artık kendi taramalarını koşturmuyor; turun TEK yayınına abone.** Denetim turu ağacını tek noktadan yayınlar ve iki yüzey o yayından beslenir; panelin kendi dosya araması, belge açması, dosya izleyicisi, üç yüz elli milisaniyelik olay hattı ve açılış tetiği kalktı. Ölçüm şuydu: aynı evren her turda iki kez taranıyor ve iki yüzey aynı dosyayı farklı gösterebiliyordu. Eşdeğerlik, panelin bu sürümden önceki gövdesi sınamaya kopyalanarak ölçüldü; iki yüz seksen dosyalık çatı ölçümünde sekiz yüz yirmi yedi düğüm ile dört varlık kökü birebir çıktı.
- **Denetim ayarı kapalıyken paneller artık boş kalmıyor.** Eski davranışta ayar kapatıldığında tur erken dönüyor ve Yol Haritası ile Onaylar beslenmesiz kalıyordu; oysa ayarın sözleşmesi kapatınca yalnız TANININ susacağını söyler. Tur artık her iki hâlde de koşar ve görüntüsünü yayınlar, yalnız tanı üretimi ayara bağlıdır. "Hat sustu" bildirimi diye bir olay kalmadı.
- **Bir dosyanın hangi Projeye ait olduğu tek kuraldan okunuyor.** Aidiyet sorusu önce turun görüntüsüne sorulur ve panelle aynı çözücüyle cevaplanır; üyelik görüntünün yol kümesiyle ölçülür, evren dışı dosya ise disk yürüyüşüne düşer. Eski çözümde iki ayrı kök bulma kuralı vardı ve dışlanmış iç içe bir kök yanlış projeye bağlanabiliyordu.
- **Varlık kimliği ham metinde düzenli ifadeyle değil giriş dosyasının ağacından okunuyor.** Eski okuma, kökün kendi `kod` alanı eksikken başka bir düğümün kodunu varlığa yazabiliyordu; yeni okuma yalnız kökün kendi alanlarını okur ve alan yoksa klasör adına düşer.
- **Çekirdek motorun altı ölçülmüş sıcak noktası davranış korunarak onarıldı.** Kimlik taramasında tire ön süzgeci, eşik izinin bütün-dosya ön denetimi, gizli yol içerme ön denetimi, ad biçiminin ilk karakter memosu, tur ömürlü belirteç memosu ile tek disk taraması, blok dilimlemede toplu ilerleme ve emoji eşlemesinin ASCII kısa devresi. Bağımsız denetçi ölçümünde bir ısınmadan sonraki üç sıcak turun medyanı bu depoda 666,8 milisaniye, çatıda 1.077,1 milisaniyedir.
- **Founder geribildirimi ŞEF brifingine ve aramaya iniyor.** Dört kanal (teşekkür, takdir, onur, öneri) kart alanlarına girdi; ŞEF brifingi hedef ve bağımlı Adımlardan geribildirim toplayıp kendi bölmesinde basar, `bul` aracı da bu kanalların metnini arar. Kanal metni kaynakta yaşadığı hâlde yalnız insan gözüne görünüyorsa kayıt değil süs olur.

## 0.9.173 — 2026-08-30 (belge turu kapıdan geçiyor)

- **Denetim turu kanal satırı artık belgelerin nereden geldiğini sayıyla yazıyor.** Satırın sonuna dikey çizgiyle ayrılmış bir belge bölümü eklendi: açıktan, diskten, atlanan, açma ve okunan ham bayt. Açma sayısı sabit sıfırdır ve açıkça yazılır, çünkü turun belge açmadığı iddiası ancak gözle okunur bir sayıyla doğrulanır; ilk üç sayının toplamı taranan dosya sayısına eşittir. Bayt sayısı diskten okunan ham baytın toplamıdır, çözülmüş metnin uzunluğu değildir ve yuvarlanmaz.
- **Diskten okunan kaydın satırları VS Code belge modeliyle aynı sözleşmede bölünüyor.** Eski sözleşme yalnız yeni satırda bölüyor ve CRLF dosyada her satırın sonunda taşıyıcı dönüş bırakıyordu; tanı aralığı rastlantıyla doğru çıkıyordu. Yalnız taşıyıcı dönüşle biten dosya bilinçle kapsam dışıdır: VS Code onu üç satır, disk kaydı tek satır sayar ve sözcükleyici yeni satırı saydığı için disk kaydı motorla uyumludur.
- **Kapalı bir dosyanın dil eşlemesi tur kapsamını değiştirmez ve bu bir davranış farkıdır.** Turun kapsamı dosya araması evreniyle, yani `.sar` uzantısıyla belirlenir; kapalı dosyanın dil kimliği yoktur ve onu öğrenmenin tek yolu belgeyi açmaktır, oysa açmak 0.9.170 ile sökülen kusurun kendisidir. Eski tur `files.associations` ile başka bir dile eşlenmiş kapalı `.sar` dosyalarını sessizce eliyordu; yeni tur onları denetler. Açık belgede dil süzgeci korunur, çünkü kullanıcı o belgeyi bilinçle başka dile almıştır.
- **Editörün açmayı reddettiği büyüklükteki dosya artık turdan düşmüyor.** Eski tur onu sessizce eliyordu; yeni tur diskten okur ve boyut sınırı koymaz. Okunan toplam ham bayt kanal satırına düşer ki anormal büyüme görünür olsun.
- **Program haritasının kurulumu editör kabuğundan saf modüle indi.** Açık belge paylaşılan sürüm anahtarlı önbellekten, disk kaydı doğrudan ayrıştırmadan gelir ve disk kaydı önbelleğe yazılmaz; söz dizimi kırık belge haritaya girmez. Kurulum artık editör kabuğu olmadan sınanabilir.
- **Topolojik sıra koşulsuz eşdeğer hâle geldi.** Yığından çıkarılan her düğümün in-derecesi çıkarma anında yeniden doğrulanır; simetrik olmayan bir grafta geçici sıfırda kuyruğa alınıp sonradan negatife düşen düğüm artık yerleşemez ve eski gövdeyle aynı döngü kümesine düşer. Bağımsız denetçi 250.047 girdilik taramada sıfır fark ölçtü.

## 0.9.172 — 2026-08-29 (Fikir programı çağırandan gelir · tip denetimi sıfırlandı)

- **Tanı dağıtım noktası artık kendi ayrıştırma önbelleğini çağırmıyor; programı çağıran veriyor.** Kusur tip denetimiyle bulundu ve sessiz kalacak sınıftandı: paylaşılan önbellek belge SÜRÜMÜNE anahtarlıdır, oysa turun diskten okuduğu kaydın sürümü yoktur. Sürümsüz bir kayıt bir kez yazıldığında sonsuza dek taze sayılır ve dosya diskte değişse bile Fikirler paneli o dosya için bayat kalırdı. Editör yolu programı yine paylaşılan önbellekten, tur yolu ise turun kendi ağacından verir; ikinci bir ayrıştırma hiçbir yolda doğmaz.
- **Sınama kapsamının tip denetimi temizlendi.** İki üretici araç düz ESM JavaScript'tir ve bildirim dosyaları olmadığı için onları içe aktaran altı satır editörde kırmızı görünüyordu; sınama kapsamı bu dosyaların tiplerini kaynağın kendisinden çıkaracak biçimde ayarlandı. Ölçüm: beş yapılandırmanın beşi de sıfır tip hatası verir. Elle bildirim dosyası yazmak ikinci bir yüz üretip bayatlayacağı için seçilmedi.

## 0.9.171 — 2026-08-29 (git görünümü dosyanın yerine geçemez)

- **Açık belge haritası artık yalnız `file` şemasındaki belgeleri alıyor.** Bir önceki sürümde tur, açık belgeleri yalnız dosya yoluna göre eşliyordu; oysa editörün açık belge listesi dosyaların yanında git karşılaştırma görünümlerini, çıktı kanallarını ve adsız tamponları da taşır ve bunların yolu aynı dosyayı gösterir. Süzgeçsiz eşleme, bir dosyanın tanısını onun git'teki ESKİ sürümünden üretebiliyordu; kullanıcı o zaman kaynağında bulunmayan bir hatayı panelde görür ve hatayı kendi dosyasında arardı. Kusur canlı pencerede değil kod okumasıyla bulundu ve iki nöbetle bağlandı.

## 0.9.170 — 2026-08-29 (tur artık dosya açmıyor)

- **Olay-tetikli denetim turu hiçbir `.sar` dosyasını `openTextDocument` ile açmıyor.** Founder'ın canlı penceresinde ölçülen tur otuz dört buçuk saniye sürüyordu ve bu sürenin yalnız yaklaşık yedi saniyesi gerçek işti: iki yüz yetmiş altı dosyanın ayrıştırılması ile doğrulanması iki bin yüz kırk dört, çapraz denetim ise sarmal kökünde beş yüz yetmiş dokuz milisaniye ölçüldü. Geri kalan yaklaşık yirmi yedi saniye, her dosya için bir belge modeli kurup dil hizmetlerini uyandıran açma çağrısıydı; oysa turun belgeden istediği yalnız metin, satırlar ve kimliktir.
- **Editörde zaten açık olan belge daima önceliklidir.** Açık belge bellekten alınır ve o dosya için disk hiç okunmaz; böylece kaydedilmemiş bir düzenlemenin tanısı diskteki eski metinden üretilmez ve panel kullanıcının gördüğü metni anlatır.
- **Kapsam ve budama davranışı değişmedi.** Tur yine bütün çalışma alanını gezer, Onaylar kuyruğu yine turun kendi ağacından beslenir ve panel kayıtlarının budanması aynı kümeyle yapılır; bu sürümde değişen tek şey belgenin nereden geldiğidir.
- **Karar saf modüle indi ve nöbete bağlandı.** Belge toplama mantığı editör kabuğundan ayrıldı; beş nöbet açık belge önceliğini, disk yolunu, okunamayan dosyanın turu düşürmemesini, dil süzgecini ve satır yüzünü ölçer ve açık belge önceliği kaldırıldığında süit kırmızıya döner.

## 0.9.169 — 2026-08-29 (ad alanı yürütme kenarlarına indi)

- **Başka projedeki bir Adıma kurulan `bağımlı` ve `besler` kenarı artık çözülüyor.** ORK-4 ayracı bugüne dek belirteçleyicide, kimlik indeksinde ve iki denetim yüzeyinde tanınıyordu; yürütme kenarını kuran graf çekirdeği ise ayraçtan habersizdi. Graf düğümlerini çıplak kodla anahtarladığı için `PRJ-A::KOD-X` yazımlı hedef hiçbir zaman bulunamıyor ve kenar kopuk sayılıyordu. Görünen yüzü şuydu: aynı hedef `referans` kenarında sessizce çözülürken `bağımlı` kenarında kopuk-zincir uyarısı basıyordu.
- **Kardeş depoda yaşayan hedef artık kayıp değil, çapraz-proje kenarı olarak kaydediliyor.** Bu kenarlar yerel sıra hesabına girmez, çünkü hedefleri başka bir kökün grafındadır; fakat ORK-1.2'nin "kenar sessizce düşemez" hükmü gereği ayrı bir sicilde tutulurlar ve kaybolmazlar.
- **Ölçülen sonuç:** laboratuvar deposunun kopuk-zincir uyarısı yediden sıfıra indi ve toplam uyarısı on dörtten yediye düştü; sarmal sıfır hata ile sıfır uyarıda kaldı. Ad alanı kullanmayan bir depo hiçbir ek bedel ödemez, çünkü proje kapsamları yalnız `::` taşıyan bir hedefe rastlanınca hesaplanır.

## 0.9.168 — 2026-08-29 (simge ailesi yüzeye indi)

- **Koni kartı ile konuşma kartı bütünüyle vektörel aileye geçti.** Yirmi beş işaret artık emoji değil, kilitli ailenin gömülü SVG üyesidir; simge kapsayıcısının tema rolünü miras aldığı için hiçbir yere ham renk yazılmaz ve şekil tipi, renk durumu anlatmayı sürdürür. Her simge `aria-hidden` taşır ve metinsel etiketin yerine değil yanına geçer.
- **Aile üç yeni üyeyle kırk üçe çıktı:** anayasa, politika ve tercih. Üçü de ailenin ölçüsündedir, yani yirmi dört birimlik kutu, dolgusuz gövde ve yuvarlatılmış uçlar.
- **Katman teknoloji bağı artık ad alanlı hedefi tanıyor.** Başka projedeki bir Takım ya da Teknolojiye `PRJ-A::KOD-X` yazımıyla bağlanan Katman teknoloji bağı taşımıyor sayılmaz; niteliksiz hedef ise yalnız kendi projesinde çözülür.

## 0.9.167 — 2026-08-29 (çapraz proje ad alanı motorda karşılandı)

- **Başka projedeki hedefe kurulan atıf artık `PRJ-A::KOD-X` yazımıyla ilan edilir.** Belirteçleyici `::` ayracını kimlik parçası olarak tanır, kimlik indeksi kardeş proje köklerini okur ve niteliksiz bir kod yalnız kendi projesinde çözülür; tesadüfî küresel eşleşme artık bağ sayılmaz (ORK-4). Kusurun görünen yüzü şuydu: kapalı ürünün Blokları, açık projenin mevsiminin altında görünüyordu.
- **Yol haritası panelinde bir mevsim yalnız kendi projesinin gövdelerini sarar.** `mevsim` ve `çağır` kenarları ad alanlı hedefi kabul eder; hedefi kardeş depoda olan Blok fazsız sayılmaz.
- **Tanıma gitme, atıf bulma ve atıf dekoru ad alanlı kodu tanır** ve kardeş kökteki tanıma götürür.
- **Olay tetikli tur odaktaki varlığa daraldı ve topolojik sıra kenar imzasıyla bellenir.** Bir `.sar` kaydında hesap çekirdeği dört projeli çalışma alanında 2442 milisaniyeden 2,9 milisaniyeye indi; soğuk açılış turu bilinçli olarak tam kalır, çünkü ilk resmin eksiksiz olması gerekir.
- **Paket tazeliği nöbeti artık kendi kanıtını silmiyor.** Süit koşarken gövdeyi yeniden derleyen çağrı kaldırıldı; bayat gövdeyle üç ardışık koşunun üçü de kırmızı, taze gövdeyle üçü de yeşil verir.
- **Lisans atfı nöbetleri gövde yokken sebebini söyleyerek atlar,** çökmez; gövdeden bağımsız dört hüküm koşmayı sürdürür.

## 0.9.166 — 2026-08-29 (kopyalama satırın üzerinde belirir)

- **Kopyalama eylemi artık satırın üzerine gelindiğinde düğme olarak da beliriyor.** Founder 2026-08-16 gözle doğrulama turunda eylemin çalıştığını fakat keşfedilebilir olmadığını bildirmişti; varlığı bilinmeyen bir eylemi sağ tık menüsü görünür kılmaz. Düğme Gözlemler, Hatırlatıcılar ve Fikirler panellerinin bütün satırlarında yaşar ve Yol Haritası panelindeki koni kartı düğmesinin yerleşimini birebir izler; panel başına ayrı bir desen kurulmadı. Sağ tık menüsündeki girdi yerinde kaldı, çünkü iki erişim yolu birbirini dışlamaz ve ikisi de aynı komuta iner; ikinci bir kopyalama mantığı doğmadığı için iki yol daima aynı pano metnini üretir.
- **Düğmenin simgesi kilitli vektörel aileden geliyor.** Eylem artık satırda sürekli görünür olduğu için işareti de hazır bir ikon kimliği olamazdı; simge, ailenin kopyalama çizimidir ve yolu tek kaynak çizelgesinden türer. Bir nöbet paket bildirimindeki iki yolun çizelgenin ürettiği yollarla birebir tuttuğunu ve dosyaların diskte yaşadığını ölçer.
- **Fikirler panelinin proje satırında kopyalamanın çökmesi giderildi.** Kusur 0.9.162 ile proje kademesi açıldığında doğmuştu ve sağ tık yolunda gizli kalıyordu; ortak pano çevirici düğümün yalnız kademe etiketine bakıyor, Fikir kaydı taşıyan kümeyi tanı kümesi sanıyor ve blok üretimi çöküyordu. Onarım kusurun sınıfını kapatır: küme artık etiketiyle değil taşıdığı kayıtla kabul edilir, yabancı küme sıradaki panele devredilir ve Fikirler paneli kendi proje satırını komşularının kullandığı ortak birleştiriciyle cevaplar. Panele özgü ikinci bir pano biçimi doğmadı.

## 0.9.165 — 2026-08-28 (bir Katman altında departman tekildir)

- **Yeni hüküm: MIM-1.7 · Katman İçinde AltKatman Tekilliği.** Bir Katman altında her çekirdek departman en fazla bir AltKatmanla temsil edilir ve iki AltKatman aynı adı taşıyamaz; o departmanın bütün işleri kendi kademesinin altında Adım olarak yaşar. Kök sebep bir yazım hatası değil bir hüküm boşluğuydu: MIM-1.5 her AltKatmanın tam olarak bir departmanı temsil ettiğini söylüyordu, fakat aynı departmanın kaç kez temsil edilebileceğini hiçbir madde yazmıyordu, dolayısıyla motorun susması da doğaldı. AltKatman bir konu başlığı değil sorumluluk kademesidir; ikiye bölündüğünde kabulün sahibi okunamaz hâle gelir ve yol haritasında bir Adıma giden yol adlarıyla tarif edilemez.
- **Motor bunu hata düzeyinde zorluyor.** Ölçüm Katman kapsamındadır: yalnız bir Katmanın doğrudan kademeleri karşılaştırılır, çünkü iki ayrı Katman aynı departmanı meşru biçimde açabilir. Öneri yapıştırılabilir iskelet taşır ve işin nereye taşınacağını gösterir.

## 0.9.164 — 2026-08-27 (kapsam kusuru sınıf olarak kapatıldı)

- **Kapsam kapısına bağlanmayı unutmak artık sessiz olamıyor.** Founder'ın hükmü şuydu: bir kullanıcı bir projeyi ya da çalışma alanını açtığında bu sorunları hiç yaşamamalıdır. Bu turda ölçülen üç kusurun kökü birdi; paneller kapsamı ayrı ayrı çözüyordu ve üçü de tek köklü bir dünyada doğruydu, iç içe çatı düzeninde kırıldı. Üç nöbet o kökü tutuyor: kapsama kuralı tek evde kalır, panele yazan her yol kapsam kapısından geçer ve odak değiştiğinde bütün yüzeyler aynı turda yeniden basılır. İkincisi mutasyonla kanıtlandı; Onaylar kuyruğu odak kapısından koparıldığında nöbet kırmızıya dönüyor.
- **Onaylar rozetinin odak değişiminden sonra eski sayıda asılı kalmasına karşı savunma kondu.** Belirti yalnız bu panelde görüldü ve komşu üç panel aynı turda doğru sayıya oturdu; aralarındaki tek fark, bu panelin bir webview olmasıdır. Defterin kendisi doğrudur, çünkü durum çubuğu aynı defterden sıfır okur ve panel gövdesi boş basılır. Bu bir savunmadır, teşhis değildir: rozeti tanımsıza çekmek editör tarafında etkisiz kalıyorsa sıfır değerli bir rozet aynı sonucu verir.

## 0.9.163 — 2026-08-27 (Onaylar hangi projenin kapısı olduğunu söylüyor)

- **Onaylar panelinde dosya satırı artık projesini söylüyor.** Founder çatı odağındayken panelin on yedi kapıyı listelediğini ve hiçbirinin hangi projeye ait olduğunun okunamadığını bildirdi. Komşu üç panel proje satırını taşır; bu panel bir webview olduğu için ağaç kademesi eklemek durum yönetimini de büyütürdü, oysa soru kademe değil aidiyet soruyordu. Proje adı bu yüzden dosya satırının gri açıklamasına kondu ve sayının önünde durur: satır kesildiğinde önce sonu kaybolur, dolayısıyla dar panelde kaybolması gereken sayı, kalması gereken ise aidiyettir.
- **Aidiyet kabukta çözülür ve Yol Haritası ile aynı kapıdan gelir.** Saf gövde dosya sisteminden proje kökü aramaz; ikinci bir kök arama yazılsaydı iki panel aynı dosyayı farklı projeye yazabilirdi. Proje çözülemezse satır yalnız sayıyı söyler ve uydurma bir ad basılmaz.

## 0.9.162 — 2026-08-27 (Fikirler hangi projenin olduğunu söylüyor)

- **Fikirler paneli proje kademesini kazandı.** Founder çatı odağındayken üç fikri düz bir liste hâlinde gördü ve hangisinin hangi projeye ait olduğunun okunamadığını bildirdi. Panel tek kademeli bir ağaç çiziyordu ve bu tek köklü düzende doğruydu; çalışma alanı iç içe bir çatıya taşınıp çatı odağı bütün projeleri kapsar hâle gelince aynı liste üç projenin fikirlerini ayrımsız yığdı. Her fikir artık ait olduğu projenin satırının altında yaşıyor, proje satırı adedi söylüyor ve ipucusu proje kodunu taşıyor.
- **Dosya kademesi bilerek açılmadı.** Komşu iki panelde dosya kademesi vardır, çünkü onlar yüzlerce kayıt taşır ve dosya satırı o yığını böler; Fikirler onlarca kat daha seyrek bir hanedir ve dosya kademesi orada yığın bölmez, yalnız her fikri bir tık uzağa iter. Panelin sadeliğini koruyan nöbet kaldırılmadı, yalnız proje kademesine izin verecek biçimde daraltıldı.

## 0.9.161 — 2026-08-27 (dört panelin de kendi sayısı görünür)

- **Hatırlatıcılar, Gözlemler ve Fikirler artık sayı rozeti taşıyor.** Founder hükmü: rozet bugüne dek yalnız Onaylar panelinde vardı ve komşu üç panel sayısını yalnız durum çubuğunda söylüyordu, dolayısıyla bir panelin dolu mu boş mu olduğu ancak o panel açılarak öğreniliyordu. Sayı her panelin kendi listesinden ve durum çubuğunun okuduğu aynı kaynaktan türer; ikinci bir sayaç kurulmadığı için rozet ile durum çubuğu çelişemez. Bir panel boşaldığında rozeti tümüyle kaybolur: boş panelde sıfır yazan bir rozet sürekli bir işaret gibi durur ve dikkat çekmesi gereken sayıları değersizleştirir.
- **Rozet rengi panel başına ayrılamıyor ve bu ölçülmüş bir sınırdır.** Editör bildirimindeki rozet arayüzü yalnız gösterilecek sayıyı ve ipucu metnini taşır; renk alanı yoktur ve rozet rengi tema düzeyinde tek bir değerden gelir. Panelleri ayıran şey bu yüzden renk değil, rozetin yanındaki panel adı ile her rozetin kendi ipucu cümlesidir. Dört ipucu ayrı yazıldı ve her biri neyi saydığını söyler.
- **Rozet kararı tek kaynağa bağlandı.** Dört panel de aynı karara sorar; ikinci bir rozet yazımı kurulsaydı biri sessizce bayatlar ve bir panelin sayısı ötekiyle çelişirdi.

## 0.9.160 — 2026-08-27 (paneller çatıda bütün çalışma alanını gösterir)

- **Kapsam süzgeci artık eşitlik değil kapsama soruyor.** Kusuru Founder canlı pencerede buldu: çatı seçiliyken Hatırlatıcılar, Gözlemler ve Fikirler panelleri boşalıyordu. Sebep ölçüldü; süzgeç dosyanın varlık kökü ile odaktaki kökü birebir karşılaştırıyordu ve iç içe bir çatı düzeninde alt projelerin hiçbir dosyası bu sınavı geçemiyordu. Kural artık kapsama ilişkisidir ve tek yönlüdür: odaktaki kökün altında yaşayan her varlık görünür, üstünde ya da yanında yaşayan görünmez. Böylece çatı bütün çalışma alanını, bir alt proje yalnız kendi evini gösterir. Ters yön bilerek kapalı bırakıldı, çünkü açılsaydı bir alt projede çalışırken kardeş projelerin kayıtları da panele dolar ve odağın kendisi anlamsızlaşırdı.
- **Onaylar paneli de aynı süzgeçten geçiyor.** Ölçüm, kapsam kapısının eklenti gövdesinde yedi yerde çağrıldığını ama onay kuyruğunda hiç çağrılmadığını gösterdi; panel bu yüzden hangi varlık seçili olursa olsun bütün çalışma alanını listeliyor ve kullanıcı komşu panellerle çelişen iki tablo görüyordu. Kuyruk artık öteki üç yüzeyin okuduğu odak kapısına bağlıdır ve odak değişince yeniden yerleşir; ikinci bir zamanlayıcı kurulmadı, çünkü tarama zaten ana tanı hattının anlık görüntüsünden beslenmektedir.
- **Kapsama kuralı tek evde yaşıyor.** Kural yol haritasındaki varlık kümelerini kuran çekirdekte zaten vardı; ikinci bir kopya yazmak yerine o işlev adıyla dışa verildi ve yol ayırıcılarını eşitleyecek biçimde genişletildi. Ad benzerliği taşıyan kardeş bir kökün kapsanan sayılmadığı bir nöbetle kanıtlanır.

## 0.9.159 — 2026-08-27 (adsız satırda kod olduğu gibi kalır)

- **Adı olmayan düğümün kodu artık başlık düzenine sokulmuyor.** Kusuru Founder canlı pencerede buldu: `YTK-A01` gibi adsız bir düğüm Yol Haritası satırında `Ytk A01` görünüyordu, çünkü başlık dönüşümü ad bulunamayınca kodun kendisine uygulanıyordu. Hüküm şudur: dönüşüm yalnız ada uygulanır; kod bir kimliktir, başlık değildir ve yüzeyde olduğu gibi yazılır. Yüzey adı çekirdekte tek kapıdan alınır ve adsız düğümün kodunun aynen kalması sekiz sınamalık bir nöbetle kilitlenmiştir; nöbet, eski yazım geri konduğunda kırmızıya döner.

## 0.9.158 — 2026-08-27 (yol haritası kodu değil adı gösterir)

- **Panel artık kod yazmıyor.** Varlık satırları `PRJ-SARMAL · sarmal` yerine yalnız `Sarmal` diyor: kod makinenin kimliğidir, tip zaten ikonla söylenir ve geliştiricinin satırda okuduğu tek şey addır. Kod kaynakta yerinde durur.
- **Adlar Türkçe başlık düzeninde.** Her sözcüğün ilk harfi büyük, bağlaç ve edatlar küçük; kimlik yazımındaki tire ve alt çizgi sözcük ayracı sayılır, böylece `nexivion-labs` yüzeyde `Nexivion Labs` olur. Büyütme yerel duyarlı yapılır, çünkü varsayılan büyütme Türkçe'de i ile ı ayrımını bozar.
- **Faz'ın zaman bilgisi adın içinden çıktı.** Tarih artık `hedefTarih` alanından türer ve satırın kenarında gün ile ay olarak durur; yıl yalnız içinde bulunulan yıldan farklıysa yazılır. Böylece başlık kısalır, ilerleme sayacı kırpılmaz ve elle yazılmış bir ay adı alanla çelişemez.

## 0.9.156 — 2026-08-25 (yol haritasında mevsimler tarih sırasına dizilir)

- **Kardeş mevsimler artık ad ya da dosya sırasıyla değil tarih sırasıyla dizilir.** Kusuru Founder canlı pencerede buldu: kök proje altında yedi mevsim listeleniyordu ve sıra ne takvimi ne de ilanı yansıtıyordu, çünkü panel mevsimleri Adım grafının rütbesi ve dosya yoluyla, motor ise aynı dosyadaki kardeş mevsimleri satır sırasıyla diziyordu. Hüküm şudur: zaman ekseni tarihten türer. Motor kardeş Fazları `hedefTarih` beyanına göre zincirler, ay hassasiyetli beyan ay sonu sayılır, tarihsiz mevsim dizilişin sonuna düşer ve eşit tarihte kaynak sırası kazanır; panel aynı anahtarı motordan okur ve ikinci bir çeviri yazmaz. Koruma çekirdek süitinde bir nöbetle kuruldu: dosyada geç yazılan erken mevsim önce gelir, tarihsiz mevsim tarihli olanların arkasına düşer.

## 0.9.155 — 2026-08-25 (çalışma alanı satırı kendi istasyon simgesini taşır)

- **Kapsayan ile kapsananın simgesi ayrıştı.** Founder canlı bakışta çalışma alanı satırının projelerle aynı sefer simgesini taşıdığını gösterdi; küme kimliği simgede de ayrışmalıdır. Geometrik satır ailesine istasyon simgesi katıldı: çatı örtüsü altında kapsanan iki birim. Tren dili korunur — lokomotifler istasyonun çatısı altında yaşar: çalışma alanı satırı istasyonu, proje ile uygulama satırları seferi taşır. Seçim tipe bağlı saf bir işlevden okunur ve nöbetle korunur; satır ailesinin sayı ve tekillik nöbetleri yirmi simgelik yeni gerçeğe bağlandı.

## 0.9.154 — 2026-08-24 (yol haritasında varlıklar birbirini kapsayan kümeler gibi görünür)

- **İç içe varlıklar artık kökte kardeş gibi düz listelenmez.** Kusuru Founder canlı pencerede buldu: bir çalışma alanı ilanı başka projeleri klasör olarak kapsadığı hâlde panel kökünde kapsayan ile kapsanan yan yana dört ayrı satır olarak duruyordu. Hüküm şudur: varlıklar birbirini kapsayan kümeler gibi görünür. Panel artık varlık kökleri arasındaki kapsama ilişkisini kurar; kökte yalnız kapsayıcı durur, kapsanan projeler onun altına katlanabilir üyeler olarak iner ve kapsayıcı satır kaç projeyi sardığını açıklamasında söyler. Dosyaların hangi varlığa ait olduğunu bulan çözüm değişmemiştir; yalnız varlıkların birbirini kapsaması ağaca inmiştir.
- **Aktif varlık nabzı iç içe köklerde en derin kümeyi seçer.** Önceki davranış listede ilk eşleşen varlığı aktifliyordu ve iç içe köklerde yanlış kümeye vurabilirdi; çözüm en uzun önek eşleşmesine çevrildi. Küme ilişkisi editör eklentisinden bağımsız saf bir çekirdeğe ayrıldı ve beş sınamalık bir nöbetle korunur; koruma iki yönde bilerek bozularak kanıtlanmıştır: ilişki kurulumu söküldüğünde ve derin seçim ilk eşleşene düşürüldüğünde süit kırmızıya döner.

- **Otuz anlamsal renk kuralı paketin varsayılan ilanından söküldü.** 0.9.149 sürümü dizgi renklerinin dayatmasını kaldırmıştı, buna karşılık anlamsal simge renkleri varsayılan ilanla gelmeye devam ediyordu ve bu kurallar ekrana gerçekten ulaştıkları için seçtiğiniz temanın renklerini eziyordu. Hüküm şudur: renk dayatılmaz ve tam görünüm temayla gelir. Kurulumdan sonra hiçbir şey yazmazsanız Sarmal kaynağını kendi temanız boyar, çünkü dilbilgisi yerleşik TextMate kapsam adları üretir ve anlamsal simgeler o adlara köprülüdür; kanonun kendi paletini isteyen kullanıcı için otuz rengin tamamı iki Sarmal temasında yaşar ve tema seçicisinden tek tıkla gelir. Paleti temaya bağlanmadan kendi çalışma alanına sabitlemek isteyen kullanıcı için giydir komutu açık bir yol olarak durur.
- **Anlamsal vurgunun küresel zorlaması da kalktı.** Paket bugüne kadar anlamsal vurguyu bütün diller ve bütün temalar için varsayılan yoluyla açıyordu; bu tercih temaya aittir ve iki Sarmal teması onu kendi gövdesinde taşır. Sökümün geri dönmemesi üç nöbetle korunur ve üçü de koruma bilerek bozularak kanıtlanmıştır: renk ya da vurgu anahtarlarından biri pakete geri konduğunda süit kırmızıya döner, anlamsal tablo bu deponun kendi tercih dosyasından silindiğinde de döner.

## 0.9.151 — 2026-08-23 (durum kaydının boyut sınırı emekli oldu, panel köken süzgecine geçti)

- **Durum kaydının yedi bin karakterlik boyut sınırı kaldırıldı.** Founder hükmü verdi, çünkü proje büyüdükçe kayıpsız oturum devri sınıra sığmıyor ve sınır anlatıyı kırpmaya zorluyordu; çapraz harita bu tanıyı yeni kanonda zaten emekli ilan etmişti ve motor emekli bir hükmü zorlamayı sürdürüyordu. Bekçi ve sınaması motordan söküldü, durum-boyutu tanısı usulüyle emekli listesine indi ve türetilmiş yüzler tek turda tazelendi. Kusuru Founder canlı pencerede buldu: kaynak düzeldiği hâlde kurulu paket eski bekçinin derlenmiş kopyasını taşıdığı için uyarı sönmemişti; bu sürüm motoru güncel hâliyle paketler ve uyarı söner.
- **Sorunlar panelinin süzgeci tanı kimliğinden üretici kökenine geçti.** Bağımsız denetim şu sızıntıyı ölçmüştü: aynı tanı kimliği iki ayrı üreticide yaşayabildiği için, yalnız komut satırına ayrılmış bir üreticinin uyarısı panele sızabiliyordu. Denetim gövdesi artık her tanıyı doğduğu üreticinin adıyla damgalar ve panel yalnız ilanda panel yüzeyi taşıyan üreticilerin tanılarını geçirir; kapsam ilanındaki elle tutulan tanı kimliği listeleri de tümden söküldü, ilan yalnız üretici ve yüzey taşır. Nöbet süiti sınır ve sızıntı sınamalarıyla genişledi ve iki mutasyonla kanıtlandı.

## 0.9.150 — 2026-08-23 (paketlenmiş motor iki yeni kanon maddesine yetişti)

- **Kanonun iddiasıyla ürünün bilgisi yeniden aynı hizaya geldi.** Kusuru Founder canlı pencerede buldu: Sorunlar paneli, kanonun ORK-3.4 ve YUZ-3.4 maddeleri için "bu hükmün motorda karşılığı yok" diyen iki hata gösteriyordu, oysa aynı denetim kaynaktan koşturulduğunda sıfır hata veriyordu. Ölçüm sebebi açıkça gösterdi: kurulu paket, iki kanon maddesi yazılmadan önce derlenmişti ve kendi taşıdığı tanı sicili eskiydi. Bu sürüm motoru güncel sicille paketler; iki hata söner ve iki yeni gözlem kapısı, yani öncelik beyanı taşımayan Adım ile beklediği iş bittiği hâlde açık duran hatırlatıcı, kullanıcının kendi projesinde de çalışmaya başlar.
- **Aynı kusurun sessizce dönmemesi için bir nöbet kuruldu.** Tanı üçlüsünün dördüncü bir kopyası olduğu, yani paketlenmiş gövdenin üçlünün donmuş bir fotoğrafını taşıdığı ve bu fotoğrafın bayatlayabildiği bu turda kayda geçti. Yeni nöbet, derlenmiş gövdenin motor sicilindeki yüz yetmiş dört kimliğin tamamını taşıdığını ve gövdenin sicil kaynağından eski olmadığını ölçer; bayat gövde yerine konularak kırmızıya döndüğü ve eksik iki kimliği adıyla söylediği gösterildi.

## 0.9.149 — 2026-08-22 (kanon ilandan bulunur, renk dayatılmaz)

- **Tip sistemi kaydı artık sabit klasör adıyla değil ilanla bulunuyor.** Eklenti kanonu bugüne kadar `_Sarmal` adını sabit varsayarak arıyordu; adı farklı olan ya da başka bir yerde yaşayan bir varlıkta arama sonuçsuz kalıyor ve eklenti sessizce gömülü taban kanona düşüyordu. Keşif artık varlık kökünü `*_anadizin.sar` ilanından bulur, belgenin bulunduğu ağaçtan yukarı yürür ve ilan edilmiş adayı ilansız klasöre tercih eder. İlanını henüz yazmamış bir depo da kanonsuz kalmaz, çünkü ilan araması sonuçsuz kalırsa bugünkü tek depo düzenini bulan son çare taraması devreye girer.
- **Sessiz düşüş sona erdi.** Kayıt gerçekten bulunamadığında durum çubuğunda uyarı zeminli görünür bir işaret belirir; ipucu sebebi ve çözümü tam cümlelerle söyler ve kanon bulunduğu anda işaret kendiliğinden kaybolur. İşin akışını kesen bir iletişim kutusu bilinçli olarak seçilmedi, çünkü kutu kapandıktan sonra durumu hiçbir yerden okuyamazsınız.
- **Biçim tercihleri pakete indi.** Satır kaydırma sütunu, sarma girintisi ve kılavuz çizgi tercihleri artık eklentinin kendi ilanından gelir; kurulumdan sonra hiçbir şey yazmayan kullanıcı da aynı biçimi görür. Kendi ayarınız her koşulda üstündür ve bir değer yazdığınızda varsayılan geri çekilir.
- **Renk artık dayatılmıyor.** Eklenti hiçbir dizgi rengini yapılandırmanıza sokmaz. Dilbilgisi yerleşik TextMate kapsam adları üretir ve anlamsal simgeler o adlara köprülenir, dolayısıyla **kendi temanız** Sarmal kaynağını kurulum anında boyar. Kanonun kendi paletini isteyen kullanıcı için iki Sarmal teması pakette hazır bekler ve tema seçicisinden tek tıkla açılır, tek tıkla kapanır.
- **Mini Graf artık mevsim bağını çiziyor.** Bir Blok fiziksel atası olmasa bile bağlandığı Faz'ın altında gruplanır ve bağ kapsama rayıyla görünür. Ölçüm on sekiz mevsim bağının tamamının grafa indiğini, kök sayısının kırk yediden yirmi dokuza düştüğünü gösterdi; köksüz kalan beş Blok'un tamamı mevsim beyan etmeyen ders ve örnek gövdeleridir.

## 0.9.148 — 2026-08-16 (panel metinleri gözle doğrulama turundan geçti)

- **Dört panelin boş durum cümleleri kısaldı ve "siz" üslubuna döndü.** Founder canlı incelemede boş panel açıklamalarının anlaşılır olmadığını bildirdi; cümlelere gömülü ham sözdizimi örnekleri dar panelde kod yığınına dönüyor ve okuyan neyin cümle neyin kod olduğunu ayıramıyordu. Yeni cümleler panelin ne olduğunu ve ne zaman dolacağını birkaç cümlede söyler; sözdizimi örneği metinden çıktı, Türkçe metinde İngilizce yüzey adı geçmez ve düzeltme gerektiren sapmaların gittiği yer ekrandaki adıyla Sorunlar sekmesi olarak anılır. İngilizce sürümler kendi içinde temiz İngilizcedir. Boş durum cümlesinin yapıştırılabilir örnek taşıması hükmü aynı tarihle emekliye ayrıldı ve beş nöbet yeni hükme çekildi.
- **Kullanıcıya dönük bütün cümleler "siz" üslubuna çevrildi.** İpucu kapanış cümleleri, kopyalama uyarısı, kapı ipuçları, mercek ipucu ve mini graf ipuçları dahil olmak üzere kullanıcının okuduğu hiçbir cümle artık sen diliyle konuşmaz. Süit beş yüz on yedi sınamayla yeşildir.
- **Aynı vardiyada VIT-GRAF-A13 zinciri kapandı.** Founder yedi kabul maddesini canlı pencerede tek tek doğruladı; tur iki ardıl iş doğurdu ve bunlar plana VIT-GRAF-A17 (üzerine gelince görünen kopyalama düğmesi) ile VIT-GRAF-A18 (ipucu anlatımının ıslahı) olarak indi.

## 0.9.147 — 2026-08-11 (paketlenmiş motor Katman göçüne yetişti)

- **Katmansız-teknoloji bekçisi artık kanonik kullanır kenarını okuyor.** Kaynak tarafında seksen dört Katman kanonun emrettiği kullanır yazımına göçünce, bir önceki sürümün paketlediği motor bu kenarı tanımadığı için göçen her Katman'ı teknolojisiz sanıp Sorunlar paneline altmış üç sahte uyarı bastı; kusuru Founder canlı pencerede buldu. Bu sürüm motoru güncel bekçiyle paketler: kullanır asıl yoldur, bağımlı yazımı geçiş yedeğidir ve graf çekirdeği kullanır kenarını zemin kaydına indirir. Sahte uyarılar söner; gerçekten teknolojisiz kalan Katman uyarı almaya devam eder. Ders kayda geçti: motor davranışını değiştiren her işleme, kurulu eklentinin aynı vardiyada paketlenip kurulmasını ister, aksi hâlde iki motor aynı kaynağa iki farklı hüküm verir.

## 0.9.146 — 2026-08-10 (düz yazı tonu geri alındı)

- **Bir önceki sürümün düz yazı tonu katmanı söküldü.** Founder canlı görünümde uzun anlatı dizgilerinin okunamaz hâle geldiğini bildirdi; seçilen açıklama tonu koyu temada fazla soluk kalıyordu ve asıl şikayet kaynak boyaması değil okuma modunun görünümüydü. Katman, ayarı ve dil girdileriyle birlikte tamamen kaldırıldı; kaynak dizgileri yeniden tema renginde çizilir. Ders kayda geçti: okunurluğa dokunan bir değişiklik kullanıcının kendi temasında gözle doğrulanmadan kurulmamalıdır.

## 0.9.145 — 2026-08-10 (turuncu duvar söndü — uzun anlatı sakin tona indi)

- **Uzun anlatı dizgileri artık temanın sakin açıklama tonunda çiziliyor.** Founder canlı görünümde kaynağın turuncu bir metin duvarına döndüğünü bildirdi: ne, görev ve koşu gibi alanların uzun metinleri temanın dizgi renginde boyanınca kod ile anlatı ayırt edilemiyordu. Yeni katman altmış dört karakteri aşan dizgi gövdelerini ve üç tırnaklı blokları açıklama tonuna indirir; tırnaklar, kısa kimlik dizgileri, tip adları ve anahtar kelimeler tema renginde vurgulu kalır. Böylece göz kimliği bir bakışta seçer, anlatıyı isteyince okur.
- **Katman kapatılabilir.** Ayarlardan duz yazı tonu kapatıldığında bütün dizgiler yine tema renginde çizilir; eşik ve kapsam kararı sürüm notunda değil kaynak dosyanın kendi başlığında gerekçesiyle yazılıdır.

## 0.9.144 — 2026-08-10 (okuma modundaki yapı ağacı sıklaştı)

- **Yapı ağacı bloğundaki boş satırlar kaldırıldı.** Founder canlı görünümde bloğun seyrek ve çirkin durduğunu bildirdi; ölçüm kanon dosyasında elli dört satırın yirmi yedisinin boş olduğunu gösterdi, çünkü üreteç iç içe olmayan dosyalarda her düğümden sonra boş satır basıyordu. Önizleme artık çizimi sıkıştırarak çizer; üretecin kendisine dokunulmadı, çünkü komut satırı çıktısındaki ferahlık bilinçli bir tercih olabilir ve o karar ayrı bir kapının işidir.

## 0.9.143 — 2026-08-10 (okuma modu artık dışarıdan değişen dosyayı da görüyor)

- **Okuma modundaki önizleme, editör dışından değişen dosyada bayat kalmıyor.** Kusuru Founder canlı kullanımda buldu: bir ajan aracı ya da git işlemi dosyayı değiştirdiğinde önizleme eski görüntüyü göstermeye devam ediyordu, çünkü tazeleme yalnız editör içi yazım olayına bağlıydı ve gizlenen sekme eski çizimini saklıyordu. İki kapak eklendi: dosyanın kendisine bir disk izleyicisi bağlandı ve dışarıdan gelen her değişiklik taze çizim tetikliyor; sekme yeniden görünür olduğunda da çizim tazeleniyor.
- **Kaydedilmemiş değişiklik yoksa gerçek artık diskten okunuyor.** Belge nesnesi dışarıdan değişen dosyada tazelenmemiş olabiliyordu; önizleme, belgede kaydedilmemiş değişiklik varsa editör metnini, yoksa diskteki gerçeği çizer ve iki durumun hangisinde olduğunu kendisi ölçer.

## 0.9.142 — 2026-08-09 (emekli karar komutları dürüstleşti, onay metinleri sadeleşti)

- **Emekli üç karar komutu artık yapmadığı işi vaat etmiyor.** Açıklamalar panelindeki karar yüzeyi bir Founder hükmüyle emekliye ayrılmış ve karar Onaylar panelinin içine taşınmıştı; buna karşılık komutların kullanıcıya görünen adları "Onayla", "Şerhle onayla" ve "Reddet" olarak kalmıştı. Bu adlar bir hüküm vaat ediyor, oysa komut çağrıldığında hiçbir kayıt yazılmıyor ve kullanıcı yalnız Onaylar paneline yönlendiriliyordu. Üç adın her biri artık kararın nerede verildiğini kendi cümlesinde söyler. Komut kimlikleri, görünüş kimliği ve denetleyici kimliği bilerek korunmuştur, dolayısıyla kullanıcının panel yerleşimi ve menü koşulları sıfırlanmaz.
- **Aynı üç komut komut paletinden kaldırıldı.** Palet, karar yazmayan bir onay girdisi sunduğu sürece kuyruk ile karar yüzeyi arasındaki ayrım kullanıcının gözünde yeniden bulanıklaşıyordu. Komutlar satır içi Açıklamalar menüsünde kimliğiyle yaşamaya devam eder; Founder'ın beğendiği satır içi yol sökülmemiştir.
- **Onay yüzeyinin kullanıcıya giden metinlerinden emoji çıktı; süpürge yüzeyin tamamını kapsıyor.** Bu yalnız bir görünüm tercihi değil, aynı zamanda bir doğruluk düzeltmesidir: metinler onay, şerh ve ret satırlarını emojileriyle tarif ediyordu, oysa panelin karar satırları 0.9.138 sürümünde emojiden vektörel simge ailesine geçmişti; yani yardım metni artık var olmayan bir arayüzü anlatıyordu. Yardım ve yönlendirme metinlerinin yanında karar yazıcısının bütün durum ve hata iletileri de sadeleşti: karar zaten işlenirken gelen ikinci tıklama, kimlik çakışması, düzenlemenin uygulanamaması, diske yazılamama, bellekte ve diskte doğrulanamama, belgenin ayrıştırılamaması, ekleme noktasının doğrulanamaması ve bağlamın panoya kopyalanması. Bu iletiler zaten kendi düzey simgesiyle çizilen bir bildirim penceresinde görünüyor; metnin başındaki emoji ikinci ve yürütücüden yürütücüye değişen bir düzey işaretiydi.
- **DÜRÜST SINIR — tek istisna ve gerekçesi.** Satır sonundaki yanıp sönen onay süsü bu turda değiştirilmedi ve emojisini koruyor. Sebebi ölçülmüştür: o süs geribildirim yüzeyindeki ikiziyle aynı desenin iki yarısıdır ve yalnız birini değiştirmek iki yüzeyi ayrıştırırdı. İkisi birlikte ayrı bir işte ele alınacaktır. İstisna kaynakta adıyla yazılıdır ve bir nöbet hem tek olduğunu hem de hâlâ gerçek bir şeyi koruduğunu ölçer; süs emojiden arındığı gün istisnanın kendisi de silinmek zorunda kalır.
- **Kuralı koruyan nöbetin erişimi metin kataloğunun tamamına açıldı.** Önceki hâlinde nöbet elle seçilmiş bir avuç metni ölçüyordu, oysa adı yüzeyin tamamını iddia ediyordu; bu boşlukta yarın eklenen emojili bir metin denetimden geçebilirdi. Nöbet artık kaynaktaki iki sınır işareti arasındaki her metni süpürür ve onay modüllerine gömülmüş bir dizgenin katalogdan kaçmasını da ayrıca ölçer.

## 0.9.141 — 2026-08-09 (Fikirler kendi paneline taşındı)

- **Fikirler artık kenar çubuğunda kendi panelinde yaşıyor.** Hane 0.9.138 sürümünde Hatırlatıcılar panelinin içinde bir bölüm olarak açılmıştı ve yerleşimin geçici olduğu 0.9.140 sürümünün notunda yazılıydı. Yerleşim canlı görünümde ölçüldü: canlı rafa yazılan iki gerçek Fikir panelde bulunamadı, çünkü ikisi de yirmi dokuz hatırlatıcı kaydının altında kalmıştı. Fikir kendi başına bir düşünce evresidir ve başka bir tipin penceresine misafir edilmez; bu yüzden hane kendi görünüşünü, kendi simgesini ve kendi adını kazandı.
- **Panelin beslendiği yol değişmedi.** Kayıtlar yine denetim turunun zaten ürettiği ayrıştırma sonucundan okunur, dosya başına deftere yazılır ve tur sonunda tek kez çizilir; ikinci bir tarama, ikinci bir dosya okuması ve ikinci bir sayaç kurulmadı. Kapsam süzgeci de komşu panellerle aynı kaldı, dolayısıyla bir varlık gizlendiğinde iki panel çelişkili tablo göstermez.
- **İki panel de artık kendi boşluğunu kendi cümlesiyle anlatıyor.** Hatırlatıcılar panelinin boşluk ölçüsü iki haneyi birlikte sayıyordu; hane taşınınca ölçü yalnız hatırlatıcılara döndü ve yeni panel kendi boş durum cümlesini kazandı. Cümle Fikrin ne olduğunu, dönüş tetikleyicisinin neyi söylediğini ve olgunlaşan bir Fikrin Karar'a yükseldiğini anlatır; ayrıca kullanıcıya olduğu gibi yapıştırabileceği bir satır verir.
- **Durum çubuğu artık Fikirleri de kendi adıyla sayıyor.** Sayı yine panelin kendi listesinden türetilir ve ikinci bir sayaç tutulmaz; girdiye tıklandığında Fikirler paneli açılır.

## 0.9.140 — 2026-08-08 (yanlış bir sürüm notu düzeltildi)

- **Bir önceki sürümün Fikir yüzeyi notu yanlıştı ve düzeltildi.** Not, Fikir düğümlerinin artık panelde göründüğünü söylüyordu; oysa bağımsız denetim aynı gün bunun tersini ölçmüştü, çünkü ağaçtaki bütün Fikir düğümleri örnek rafında yaşıyor ve o raf panellerin kapsam dışı evrenindedir. Paneli açıp boş gören kullanıcı haklı olarak eklentiyi kusurlu sanabilirdi. Notun düzeltilmiş hâli yüzeyin kurulduğunu, buna karşılık ancak canlı bir rafa gerçek bir Fikir yazıldığında dolacağını açıkça söyler.
- **Ders kayda geçti.** Kullanıcıya giden sürüm notu ile teslimin kabul kanıtı arasında bugün hiçbir mekanik bağ yoktur; denetimin çürüttüğü bir iddia nota taahhüt olarak girebilmektedir. Bu boşluk hatırlatıcı kuyruğuna alındı ve notun ilgili işin kabul kanıtına bağlanıp bağlanmayacağı ayrıca karara bağlanacaktır.

## 0.9.139 — 2026-08-08 (öncelik kademeleri kanona indi)

- **Öncelik alanının anlamı artık kanonda yazılı.** Bir işin ne kadar acil olduğu bugüne kadar hiçbir yerde tanımlı değildi ve alan şemada durduğu hâlde hiçbir kayıt onu taşımıyordu; hüküm orkestrasyon bölümüne indi ve dört kademenin her birinin anlamı ölçülebilir biçimde yazıldı. En üst kademe yayını ya da başka bir işi fiilen bloklayan işi, ikincisi içinde bulunulan mevsimin işini, üçüncüsü sırasını bekleyen işi, dördüncüsü ise tarih taahhüdü verilmemiş işi gösterir.
- **İki tipin ayrı ayrı konuştuğu kademe kümesi tekleşti.** İş adımları büyük harfli üç kademe, hatırlatıcılar ise küçük harfli dört kademe tanıyordu; aynı kavramın iki biçimde yazılması aynı işin iki yüzeyde farklı aciliyette görünmesine yol açıyordu. Artık iki tip de aynı küçük harfli dörtlüyü kullanır ve emekliye ayrılan eski değerler tamamlama ile denetimden düşer.
- **Öncelik beyanı yürütme sırasını değiştirmez.** Bu sınır bilinçlidir ve hükümde açıkça yazılıdır: sıra yalnız iş grafından deterministik olarak türetilir, çünkü insan beyanının o hesabı bozması aynı plandan farklı koşumlar doğurur.

## 0.9.138 — 2026-08-08 (kurulu paket tazelendi, Fikir yüzeyi kuruldu)

- **Bu sürüm bir sürüm damgası borcunu kapatıyor.** Önceki numara 30 Temmuz'da damgalanmış, buna karşılık eklentiye 5 Ağustos'a kadar iş inmeye devam etmişti; yürütücü aynı numarayı taşıyan paketi tazelemediği için o iş kullanıcının editörüne hiç ulaşmadı. Bundan sonra her paketleme numarayı ilerletir, çünkü ölçüm bu tuzağın sessiz olduğunu ve geliştiriciyi yanılttığını gösterdi.
- **Fikir düğümleri için bir panel yüzeyi kuruldu.** Kanon Fikir'i taahhütsüz bir düşünce olarak tanımlıyordu, oysa yazılan fikrin görüneceği hiçbir yüzey yoktu; artık böyle bir yüzey vardır ve fikrin bekleme sebebi olan dönüş tetikleyicisi de okunabilir biçimde yüzeye çıkar. DÜRÜST SINIR: yüzey ancak canlı bir rafta gerçek bir Fikir düğümü varsa dolar. Örnek rafındaki Fikirler panellerin dışlama evrenindedir ve orada kalırlarsa görünmezler; dolayısıyla bölüm bugün boş açılabilir ve bu bir kusur değil, kapsam kuralının sonucudur. Yerleşim de geçicidir, çünkü Fikirlerin kendi panelini hak ettiğine hükmedilmiştir ve taşıma bir sonraki sürümde yapılacaktır.
- **İlan edilmemiş kaynak dosyası artık sessizce kabul edilmiyor.** Yapı-Önce hükmü bugüne kadar yalnız klasör düzeyinde zorlanıyordu; ilanlı bir rafın altına ilansız bir dosya konulduğunda motor onu görmüyordu. Yeni bekçi bu boşluğu kapatır ve şablon, örnek ile üretilen dosya raflarını yanlış yere düşürmez.
- **Onaylar panelinin arayüz işaretleri emojiden geometrik ikon ailesine geçti.** Emoji yürütücüden yürütücüye farklı çizildiği için panel yüzü tutarsız görünüyordu; otuz parçalık vektörel aile bu tutarsızlığı bitirir ve işaretler editörün kendi rengini alır.
- **Paketlenmiş eklentinin hiç açılamama kusuru kapandı.** Dosya yolları modül yüklenirken çözülüyordu ve paketleme sırasında boşalan bir değer yüzünden paket açılamıyordu; yollar artık ilk gerçek okumaya ertelenir ve üretilen içerik değişmez.

## 0.9.137 — 2026-07-30 (onay yazımı kanıtlandı, kapı beyana bağlandı)

- **Onay yazıcısı artık ekleme noktasını değiştirmeden önce doğruluyor.** Tırnaklı durum değeri, kaymış satır, aynı dosyada yinelenen kod ya da birleşik karakter düzeniyle uyuşmayan kaynak görülürse yazım güvenli biçimde durur; tahminle yanlış Adıma veya dizginin içine kayıt düşmez. Aynı koruma, tamamlandı geribildirimi yazan yüzeye de bağlandı.
- **Ayrıştırma sorunu artık kapanmış kapı ya da başarılı yazım gibi gösterilmiyor.** Bellek, yazım öncesi kaynak ve disk geri okuması ayrı ayrı kanıtlanır; belge okunamıyorsa kapı panelden sessizce düşürülmez ve kullanıcı dosyanın bozulmuş olabileceğini açıkça görür.
- **Onay kapıları serbest metin tahmininden kanonik beyana geçti.** Bir Adım `onayBekler: founder` taşıdığında kabul cümlesinin kalıbına bağlı olmadan Onaylar paneline girer, kararı yazılmışsa yeniden görünmez. Eski kabul cümleleri geçiş dönemi için okunmaya devam eder; böylece mevcut kapılar kaybolmaz.

## 0.9.136 — 2026-07-30 (Onaylar adı ve tutarlı panel yüzü)

- **ONAYLAR panelinin görünen adı kesinleşti.** Ad, Founder kararını bekleyen kapıları doğrudan söyler. Görünüşün iç kimliği bilerek korunmuştur, dolayısıyla kullanıcının panel yerleşimi sıfırlanmaz.
- **Gizlenip yeniden açılan panelde bayat sayı rozeti kalmıyor.** Önceden görünürlük değişimi yalnız gövdeyi yeniliyor, başlıktaki rozet eski sayıda asılı kalabiliyordu; rozet ile gövde artık aynı kurulum kapısından geçiyor ve aynı gerçeği gösteriyor.
- **Beş görünüşün başlığındaki yinelenen simgeler kaldırıldı.** Görünüşün kendi simgesi zaten aynı işi yaptığı için başlıkta ikinci bir simge kanalı tutmak gereksiz gürültü yaratıyordu; Yol Haritası, Hatırlatıcılar, Gözlemler, Onaylar ve Mini Graf aynı yalın başlık düzenine geçti.

## 0.9.135 — 2026-07-30 (Mini Graf hover yükü yarıya indi)

- **Yalnız zemin bağı taşıyan düğümler için çalışamayacak hover seçicileri artık üretilmiyor.** Zemin kenarlarının görünür olmasıyla her fare hareketinde değerlendirilen seçici sayısı 1.366'ya çıkmış ve editörde kasma hissi doğurmuştu; kural yürütme kenarına daraltılınca sayı 694'e indi. Gerçek bağımlılık vurgusu korunurken bu turun eklediği ölü maliyet kaldırıldı.
- **Tam grafın temel ölçek maliyeti dürüstçe açık bırakıldı.** Bu düzeltme hover yükünü önceki tabana döndürür; bütün çalışma alanını tek görünümde çizme kararı değişmediği için büyük grafların yeniden üretim maliyeti bu sürümde çözülmüş sayılmaz.

## 0.9.134 — 2026-07-30 (bağımlılık çizgileri yazıdan ayrıldı)

- **Bağımlılık eğrileri artık düğüm adlarının üzerinden geçmiyor.** Etiket merdiveni yazıları eğri koridoruna taşıyınca çizgiler özellikle Adım adlarıyla çakışmıştı; kavis sınırı etiket sütunundan türetilerek daraltıldı ve yazılara panel zemini renginde ince bir hale verildi.
- **İki koruma birlikte ölçülüyor.** Uzun bağımlılık atlamaları hem kavis tavanını hem de yazı halesini sınar; tema rengi ya da çizim sırası değişip okunabilirliği bozarsa nöbet bunu yakalar.

## 0.9.133 — 2026-07-30 (Mini Graf etiketleri hiyerarşiyi gösteriyor)

- **Blok, Katman, Adım ve Meyve adları artık tek sütunda düz liste gibi görünmüyor.** Mercekler kademeli olduğu hâlde bütün yazılar aynı noktadan başlıyordu; etiket konumu hiyerarşiden türetilerek beş sütunlu bir merdivene dönüştürüldü ve gözün düğümlerde gördüğü kademe yazıda da korundu.
- **Eksik meyve uyarıları genişlik uğruna kırpılmıyor.** İlk denemede alt yazının sonundaki “diskte yok” bilgisi kaybolduğu için bu yol geri alındı; grafın beyan ile gerçek arasındaki farkı söylemesi görsel sıkılıktan daha önemli kabul edildi.

## 0.9.132 — 2026-07-30 (meyve rayı ve zemin bağları Mini Grafa indi)

- **Bir Adımın ürettiği Meyveler artık Mini Grafta görünür.** Her Adım meyve sayısını sürekli gösterir, seçilen Adım ise meyvelerini altında açar; yüzlerce Meyveyi aynı anda çizip planı okunamaz kılmadan hiçbir üretim beyanı saklanmaz. Diskte bulunmayan Meyve, durum rengi uydurmak yerine boş cam ve kesikli çemberle ayrılır.
- **Katmanın Takım ve Teknoloji bağları yürütme bağı gibi çizilmiyor.** Bu ilişkiler sıra değil zemin kurduğu için yumuşak bağımlılık eğrisinden ayrılıp kesikli dirseğe geçti; yapraklara açılan 571 zemin bağı da kaynağının tipinden sınıflandırılarak yanlış yürütme kenarı olmaktan çıkarıldı.
- **Meyve varlığı doğru varlık kökünden ölçülüyor.** Köksüz bir belge açıldığında çalışma alanı köküne düşüp bütün Meyveleri “diskte yok” sayan ikinci odak kapısı kaldırıldı; yapışkan aktif varlık önce gelir. Meyve sayacı ve merceği de aynı kanonik simge kaynağını okur.

## 0.9.131 — 2026-07-29 (kararı verilen kapı geri gelmiyor)

- **Onaylanan kapının yavaş bir tam taramadan sonra yeniden görünmesi engellendi.** Önceden yalnız kirli belgeler eski anlık görüntünün üstüne yazılıyordu; karar yazıcısı belgeyi kaydedip temizlediği anda koruma kalkıyor ve daha önce başlamış tarama kapıyı diriltebiliyordu. Açık belge artık her durumda anlık görüntüden daha güncel kaynak kabul edilir.
- **Kullanıcının açtığı gerekçe kutusu odağı kendiliğinden alıyor, tazeleme ise odağı çalamıyor.** İlk Escape kutudan çıkarak taslağı korur, kapı satırındaki ikinci Escape kapıyı kapatır; böylece iptal ile boş gerekçe arasındaki ayrım kaybolmaz.
- **Bayat bir ikinci tıklama kullanıcıyı suçlamıyor.** Kapı zaten karara bağlanmışsa hiçbir şeyin bozulmadığı ve ikinci kayıt yazılmadığı açıkça bildirilir.

## 0.9.130 — 2026-07-29 (gerekçe kutusu kapının yanına geldi)

- **Şerh ve ret gerekçesi artık pencerenin uzağında değil, seçilen kapının hemen altında yazılıyor.** Founder panel ile eski giriş alanı arasındaki yaklaşık 1.300 piksellik dikkat yolunu bildirdi; konumlandırma imkânı olmadığı ölçülünce kutu panel gövdesine alındı ve üç karar seçeneği onun altına yerleştirildi.
- **Taslak her kapı için ayrı korunuyor.** Kullanıcı başka bir kapıya geçip geri döndüğünde yazdığını yerinde bulur; seçenek başına ayrı kutu açılmaz. Dolu gerekçeyle düz onay seçilirse metin sessizce atılmaz veya karar kendiliğinden şerhe çevrilmez, yazım durur ve yapılması gereken kutunun yanında anlatılır.

## 0.9.129 — 2026-07-29 (karar akışı yanlış hedefe ve yalancı başarıya kapandı)

- **Panel satırları kararlı kimlik kazandı ve tek tık davranışı açıkça kuruldu.** Her yeniden çizimde kimlik değişip açık kapının kapanmasına veya tıklamanın komşu dosyaya düşmesine yol açan kusur giderildi; ayrı “Kapıya git” çocuğu kaldırıldı ve gezinme editörü kirletmeden panel odağını korur.
- **Karar satıra değil kapı koduna yazılıyor.** Dosya arada değişip satırlar kaymış olsa bile gönderilen kod bağlayıcıdır; aynı dosyada yinelenen kod varsa eklenti hedef tahmin etmek yerine açık kimlik hatasıyla durur.
- **Kullanıcının kaydedilmemiş taslağı ve dosya biçimi korunuyor.** Çatışma yalnız belge gerçekten kirliyken sorulur, temiz belgede gereksiz onay çıkmaz. Eklentinin kendi kaydetmesi sırasında otomatik biçimleme yalnız o belge için askıya alınır; böylece karar tek satırı değiştirir, kullanıcının normal kaydetmesi ise biçimlenmeye devam eder.
- **Başarı bildirimi artık üç kanıta bağlıdır.** Kaydetme sonucu, bellekteki değer ve hedefli disk geri okuması doğrulanmadan karar başarılı sayılmaz; aynı kapıda eşzamanlı ikinci yazım engellenir. Şerh ve ret gerekçesi zorunlu tutulur, tarih kullanıcının yerel takviminden alınır ve çizilmeyen editör içi karar penceresi görünür akıştan çıkarılmıştır.

## 0.9.128 — 2026-07-29 (karar satırları ve ortak sayaç yüzeyi)

- **Karar seçenekleri kapının altında görünür hâle geldi.** Kapıya git, onayla, şerhle onayla ve reddet satırları panelin içinde açılır; not yalnız şerh veya ret gerektiğinde sorulur, kutuyu iptal etmekle boş bırakmak aynı işlem sayılmaz.
- **ONAYLAR, Hatırlatıcılar ve Gözlemler sayıları alt şeritte de izlenebilir.** Sayaçlar panellerin zaten tuttuğu kümelerden türetilir ve aynı tazeleme olayını paylaşır; ayrı tarama, zamanlayıcı veya ikinci sayaç kurulmaz. Editörün zaten gösterdiği hata ve uyarı sayıları yinelenmediği için aynı işaret iki kez görünmez.
- **Dosya grupları ilgili teknolojinin simgesini taşıyor.** Eşleme eklentinin dil bildiriminden türetilir; ikinci bir uzantı çizelgesi tutulmadığı için panel ile dosya yüzeyi sessizce ayrışamaz.

## 0.9.123–0.9.127 — 2026-07-29 (ayrı paket durumu yok)

- **Bu numaralar için depoda ayrı bir paket durumu veya sürüm işlemesi bulunmuyor.** Paket 0.9.122'den tek işlemeyle doğrudan 0.9.128'e yükseltilmiştir; bu yüzden 0.9.123–0.9.127 aralığına kullanıcıya dönük değişiklik atfedilmemiş, gerçek davranışlar 0.9.128 kaydında anlatılmıştır.

## 0.9.122 — 2026-07-29 (yanlış geçiş uyarısı kaldırıldı)

- **Kapılar arasında gezinirken her seferinde çıkan engelleyici onay kaldırıldı.** Eski yüzey taslak olup olmadığını göremediği hâlde her geçişte kayıp uyarısı veriyor ve yüzde yüz yanlış alarm üretiyordu; kullanıcıyı önemli uyarıları da okumadan geçmeye alıştıran bu davranış sona erdi.
- **ONAYLAR panelindeki dosya satırı artık kendi teknoloji simgesini güvenilir biçimde gösteriyor.** Simge, eklentinin dil bildirimindeki uzantı ve simge alanlarından türetilir; karşılığı olmayan dosyaya yanlış logo yakıştırılmaz ve ikinci bir eşleme tablosu tutulmaz.

## 0.9.121 — 2026-07-28 (kuyruk ile karar yüzeyi ayrıldı)

- **Açıklamalar paneli artık bütün kuyruğu göstermiyor.** Founder iki paneli yan yana gördü ve aynı kapıları iki yerde birden bulduğunu bildirdi. Kök neden emekli edilmemiş bir kararın kalıntısıydı: açıklama yüzeyi, editörün pencereleri çizmediği bir dönemde yedek olarak kurulmuştu ve o dönem geçtiği hâlde kaldırılmamıştı. Artık ONAYLAR bütün açık kapıların tek kalıcı kuyruğudur; açıklamalar ise yalnız senin seçtiğin tek kapının karar yüzeyidir ve o yüzey ancak sen bir kapıya tıklayınca doğar.
- **Açılış maliyeti kökten düştü.** Onay yüzeyi eskiden etkinleşirken çalışma alanındaki iki yüz doksan dokuz plan dosyasını açıyor ve on üç yorum penceresi yaratıyordu; ikisi de artık sıfırdır. Kapı listesi, tanı hattının zaten ürettiği anlık görüntüden okunur ve ikinci bir tarama turu açılmaz.
- **Dört giriş noktası kısayola dönüştü.** Komut paleti artık ayrı bir liste açmaz, ONAYLAR paneline odaklanır. Panel satırı ve satır üstü mercek aynı karar yüzeyine gider. Kararı yazan tek el değişmedi; kayıt biçimi, damgalar ve daha önce yazılmış kayıtların okunması aynen korunur.
- **Görünüm korundu.** Dosya satırının Sarmal dosya simgesi, kapı satırının sarı mesaj balonu, editör içindeki genişletilmiş bağlam ve yanıt kutusu yerinde durur. Panel, komut ve denetleyici kimlikleri değişmedi, dolayısıyla panel yerleşimin sıfırlanmaz.

## 0.9.120 — 2026-07-28 (ONAYLAR açıklama düzenine geçti)

- **Dosya satırı artık kendi `.sar` simgesini taşıyor.** Founder iki paneli yan yana gördü ve Açıklamalar panelinin düzenini seçti; dosya satırı VS Code'un simge temasından Sarmal simgesini alır, yani panelde de dosya ağacındaki gibi görünür. Etiket açıkça yazılır, böylece mutlak yol etikete sızmaz ve yalnız ipucunda yaşar.
- **Kapı satırı mesaj balonu taşıyor.** Bir kapı Founder'a sorulmuş bir sorudur ve yanıtlanmayı bekler; balon bunu kilit ya da zarftan daha dürüst anlatır. Ata ile çocuk yine ayrı kaynaklardan beslenir, dolayısıyla simgelerinin çakışması yapısal olarak imkânsızdır.

## 0.9.119 — 2026-07-28 (Gözlemler paneli sadeleşti)

- **Gözlemler panelinde şekil kademeyi, renk türü söylüyor.** Önceden simge iki işi birden taşıyordu ve sonuç gürültüydü: aynı kademede üç ayrı şekil yarışıyor, grup satırı ile altındaki kayıtlar aynı simgeyi kullanıyordu. Artık grup satırı katman simgesi taşır, kayıtlar tek tip küçük noktadır ve tür yalnız renkten okunur.
- **Kusur nöbete bağlandı.** Grup satırının çocuklarıyla aynı simgeyi taşıyamayacağı ve kayıt satırlarının tek şekil kullanacağı artık ölçülüyor; ikisi de mutasyonla kanıtlandı.

## 0.9.118 — 2026-07-28 (Gözlemler adı)

- **"Bildirimler" panelinin adı "Gözlemler" oldu.** Eski ad yanlıştı: panel bildirim göndermez, düzeltme istemeyen ölçümleri gösterir. Founder'ın sorusu bunu açığa çıkardı — "bildirim ne demek?" Panelin iç kimliği bilerek korundu, çünkü kimlik değişirse kullanıcının panel yerleşimi sıfırlanır; görünen ad ile iç kimlik ayrı yaşar.
- **Kenar çubuğu simgesi henüz değişmedi.** Simge seçimi Founder kararını bekliyor ve mevcut çizim artık ONAYLAR ile kavramsal olarak çakışıyor.

## 0.9.116 — 2026-07-28 (varlık ayrımı · panel okunabilirliği · metin hijyeni)

- **Mini Graf artık yalnız odaktaki varlığı gösterir ve odak değişince tazelenir.** Önceden çalışma alanının tamamını çiziyor ve odak olayını hiç dinlemiyordu; Sarmal dosyasına bakarken öteki varlığın düğümleri görünüyor, odak değişince görünüm donuyordu. Üç tanı yüzeyinin zaten kullandığı odak kapısına dördüncü tüketici olarak bağlandı.
- **Katman ile AltKatman grafta görsel olarak ayrıldı.** Kusur kanondaydı: iki simge çizelgesi birbirinden ayrışmış ve ikisi de aynı simgeyi taşır olmuştu.
- **Kimlik tekilliği artık varlık sınırına göre ölçülür.** İki bağımsız varlığın aynı kodu ilan etmesi meşrudur ve artık yinelenen kod uyarısı üretmez; önceden iki varlık tek isim uzayı sayılıyordu.
- **Bildirimler paneli okunur hâle geldi.** Mutlak dosya yolları etiket olmaktan çıktı ve ipucuna indi, grup başlıkları çıplak tanı kodu yerine okunabilir söz öbeği taşıyor, ağaç kademeleri tek tipe indi.
- **Üç panel bakışta ayrılır.** Her panelin proje satırı kendi simgesini taşır ve bildirim kayıtları türlerine göre görsel olarak ayrışır; renk yalnız kanonik tema rolünden okunur.
- **Görünüş başlıkları kapsayıcının adını tekrar etmiyor.**
- **Arayüz metinlerinden iç karar numaraları kaldırıldı.** Üzerine gelince açılan açıklamalar, otomatik tamamlama etiketleri ve panel cümleleri artık kuralın kendisini anlatır; numara arayan ajan için köken alanı ayrıca tutulur. Metin hijyeni kapısı zorlanan hâle geldi.


## 0.9.115 — 2026-07-28 (yüzey turu · tanılar üç panele ayrıldı)

- **Tanılar artık üç ayrı yüzeyde yaşıyor.** Düzeltilmesi gereken sapma Problems panelinde, bilinçli olarak sonraya bırakılan iş Hatırlatıcılar panelinde, salt bilgilendirme Bildirimler panelinde durur. Üç doğa aynı yerde yığıldığında gerçek sapma gürültüde kayboluyordu. Yönlendirme kararı motorda tek yerde yaşar; eklenti onu çağırır, ikinci bir eşleme tutmaz.
- **Panel gereksiz yere yeniden çizilmiyor.** Tam proje taramasında Bildirimler paneli yaklaşık yetmiş bir kez yeniden çiziliyordu; artık tur sonunda tam bir kez çizilir.
- **Üç panel de aktif varlık odağına uyar.** Problems bir varlığı gizlerken diğer iki panelin göstermeye devam etmesi kullanıcıya çelişkili iki tablo veriyordu.
- **Mini Graf tek görünüme indi.** Seçim artık grafı bir halkaya daraltmaz; Faz, Blok, Katman, AltKatman ve Adım düğümlerinin tamamı ortak proje rayında ve gerçek bağımlılık ağıyla görünür.
- **Arayüz metinlerinden iç karar numaraları kaldırıldı.** Üzerine gelince açılan açıklamalar, otomatik tamamlama etiketleri ve panel cümleleri artık kuralın kendisini anlatır; numara arayan ajan için köken alanı ayrıca tutulur.
- **Eksik ayar ilan edildi.** Satır içi tanı anahtarı koddan okunuyor fakat paket bildiriminde ilan edilmemişti; kullanıcı onu Ayarlar arayüzünde bulamıyordu.
- **Beceri bütçesi adil paya çevrildi.** Bir Adım için hazırlanan koni promptunda kartlar artık ilk gelenin aldığı sırayla değil, max-min adil bölüşümle yer alır; kırpılan kart damgalanır ve tam metninin adresini söyler.


## 0.9.55 — 2026-07-13 (oturum 39 · panel yalınlaştırma — Founder gözle-bulgusu)

- **En küçük Adım'da TEK sembol (Founder 2026-07-13):** beklemede/geliştirmede satırlarında kutucuk + ayrı durum çemberi (○) BİRLİKTE çiziliyordu — iki sembol kafa karıştırıyordu. Artık checkbox (☐/☑) TEK durum/eylem yüzeyidir; durum RENGİ satır decoration'ından okunur (K-96: geliştirmede=sarı label · tamamlandı=soluk). Yalnız `bloklu`'da checkbox yok → ikon (circle-slash) tek sembol kalır.
- **Katman ↔ AltKatman ayrımı netleşti:** AltKatman ikonu `symbol-module`→`list-tree` — Katman'ın `layers`'ından "içerde/alt modül" hissiyle net ayrılır (eski çift fazla benzerdi).

## 0.9.54 — 2026-07-13 (oturum 38 · RF-T2-A01: MOTOR GÜVEN TURU — panel yüzü)

- **Durum makinesi panelde (Founder kilidi reform ③):** kutucuk/`durumYaz` artık kanon `durumGecisleri` tablosundan geçer — **bloklu→tamamlandı panelden de YAZILAMAZ** (uyarı balonu + görsel geri alma); geri-alma (tamamlandı→beklemede/geliştirmede) yazılır ama status-bar bilgi notu düşer. Üç yazıcı (panel · MCP · koniYaz) aynı tabloyu okur, aynı cümleyi söyler.
- **Öz-bağımlılık panelde:** `bağımlı: [KENDİSİ]` (ve kendi kapsayıcısına bağımlılık) Problems'e HATA düşer — Terra'nın sessiz-atlama deneyi kapandı.
- **Muaf-asimetri kapandı:** `denetleHepsi` (workspace taraması) bilerek-hatalı işaretli dosyaları artık tek-dosya yolu gibi süzer — ders malzemesi paneli kirletemez (kapi_kapsami beyanıyla simetri).
- **Kenar sicili genişledi (çekirdek):** `çağırır/gider/gönderir/sözleşme/koşar` kırık hedefleri panelin tek-dosya denetiminde de görünür.

## 0.9.53 — 2026-07-12 (oturum 37 · RF-T1-A02: LIGHT-TEMA GÖRÜNÜRLÜK ONARIMI)

- **Founder Light bulgusu:** açık temada niyet metinleri ("niyet beyazı" #FFFFFF dizgi) beyaz zeminde KAYBOLUYORDU — EKL-F3-A05'in "açık eşler kanonda bekler, yüzeye uygulama sonra" borcu hiç kapanmamıştı. `[*Light*]` seçicisi settings.json'da çalışır (yasak yalnız configurationDefaults'taydı): renk-uret artık textMate kurallarını İKİ temaya üretir; niyet açık temada MÜREKKEP (#1F1F1F).
- **Kanon açık-paleti tamamlandı:** `sadeRenklerAcik`e tablo/anahtar/kuralAd/kenar eşleri eklendi — textMate'in kullandığı her anahtarın açık eşi var (nöbet testli).
- **Dal çizgileri tema-duyarlı:** sıcak altın glif açık temada koyu BRONZ'a döner (`light: before` override) — çizgiler beyaz zeminde kaybolmaz.
- **Giydir ikizi:** giydir-ayar.ts aynı `[*Light*]` bloğunu dış projelere de yazar (A03 birebirlik nöbeti korunur).

## 0.9.52 — 2026-07-12 (oturum 37 · RF-T1-A01: K-96 RENK KANUNU — reform TUR-1)

- **Renk = YALNIZ durum (K-96, renk kurulu 5/5):** panel satır rengi artık DURUM anahtarından — geliştirmede=**TAM SARI satır** · bloklu=**kırmızı** · bitmiş=**soluk yazı + yeşil-dolu kutu çifti**; bekleyen/kısmi nötr (salience bütçesi). Tip-yazı boyaması söküldü: `sarmal.ray.*` tema-renkleri ve kanon `rayRenkleri` paleti kalktı (tip kimliği = ikon şekli + kod öneki + girinti).
- **Blokaj `!` rozeti köke tırmanır:** altında bloklu Adım olan her kapsayıcı (varlık kökü dahil) `!` rozeti + hover "altında N bloklu adım" alır; ikon rengi çalınmaz. Kapsayıcının kendi `durum: bloklu` beyanı da sayaca girer (renk kurulu BUG ① kapandı).
- **Checkbox = eylem yüzeyi (K-93 ② revize):** kutu beklemede + geliştirmede + tamamlandı'da var, yalnız bloklu'da yok; kutu ve şekil-durumlu ikon birlikte yaşar — satır hizası zıplamaz (BUG ② kapandı). Adım ikonları: boş daire → dönen sync → (dolu kutu yeter) → circle-slash.
- **"Bitti" TEK tanım — `cekirdek/src/durum.ts`:** kapsayıcı durum türetmesi `durumTuret()`e tekleşti (teftişin 4-kopya-3-tanım bulgusu: dag karne · panel sayaç/ikon · denetçi açık-iş). "Sürüyor" evresi geliştirmedeki işi de sayar; 4 yeni birim test.
- **Kırık-dosya karşı-tanısı:** ayrıştırılamayan `.sar` panelden sessiz düşmez — kök satırda "⚠ N dosya ayrıştırılamadı" grubu, tıkla→dosya açılır.
- **Nöbet:** palette-drift süitinde K-95 ray testi yerine üç K-96 testi — ray paleti geri gelemez · kenar pembesi yaşar · dekorasyon anahtarları durum dilinde.
- **Kapsayıcıya tıkla → tanımına git (Founder bulgusu):** Faz/Blok/Katman satırı da artık dosyadaki tanımına atlar (önceden yalnız Adım atlıyordu); ok işareti aç/kapa görevinde kalır.
- **🌀 Çağır-çevrimi (panel aynası):** mevsim Faz'ının `çağır BLK-X` ile kapsadığı kök Blok'lar panelde Faz'ın ALTINA biner (K-91 ③ Provider deseni — kopya değil taşıma); Faz sayacı `[tamam/toplam]` çağrılan vagonların toplamını gösterir, blokaj rozeti mevsime kabarcıklanır. Faz hover'ında 🚄 tarife (`hedefTarih`) görünür. Dürüst sınır: motorun faz-vade AÇIK-İŞ taraması hâlâ fiziksel çocuklara bakar — çağır-içi vade çevrimi RAY-3 kalemi (RF-T5 envanterinde).

## 0.9.41 — 2026-07-12 (oturum 34 · BKM-SNV2-A03: Çalışma Alanını Giydir — F3 görünüm paritesi)

- **Yeni komut — `Sarmal: Çalışma Alanını Giydir`:** dış projede (sinav2 dersi) anlamsal renkler gelir ama textMate biçim kuralları + drift rozetleri + Kuzey Yıldızı ikon teması yalnız çalışma-alanı ayarıyla işlediğinden görünüm YARI-parite kalıyordu. Giydir, kanondaki tüm renk/dekor tablosunu **yalnız Workspace hedefine** yazar — kullanıcı ayarı EZİLMEZ.
- **İlk-tespit teklifi:** imzasız (.sar'lı ama giydirilmemiş) çalışma alanında bir kez sorar: "Giydir · Bu projede sorma" (`sarmal.otoGiydir` ayarı). Bizim repo renk-uret imzalı olduğundan SESSİZ.
- **Rakip susturma (sınırda):** indent-rainbow/errorlens yalnız KURULUYSA ve yalnız susturma anahtarıyla (`excludedLanguages`/`excludePatterns` ekleme — mevcut liste korunur); native karşılıklar zaten girinti.ts + satirici.ts.
- **Tek-tablo nöbeti:** `giydir-ayar.ts` renk-uret.mjs'in runtime ikizi; palette-drift süitine 3 eşitlik testi eklendi (textMate ↔ settings.json · rozet/ikon ↔ settings.json · anlamsal+[*Light*] ↔ package.json) — iki üretici sessizce ayrışamaz.

## 0.9.40 — 2026-07-11 (oturum 34 · BKM-SNV2-A04: siniflama-yüzü K-83 uyumu)

- **Adım şeması koni alanlarını tanır (A5):** `görev:metin · kabul:liste · sınır:metin · dokunulmaz:liste · referans:liste` kanona (kayit.json `semalar.Adım`) tipli-OPSİYONEL işlendi — tamamlama (`·` rozeti) ve imza yardımı kendiliğinden zenginleşti; zorunluluk konisiz-adım bekçisinin işi (çift kapı açılmadı).
- **Çekirdek yanı (aynı tur):** MCP `siniflama{Adım}` "şuraya konabilir: Blok · Faz · Katman" satırının güncel `izinliSarma`dan aktığı test-nöbetiyle sabitlendi — Sınav-2 A1 senaryosu (ajanın Adım'ı yalnız Katman'a konabilir sanması) yeniden üretilemez.

## 0.9.39 — 2026-07-11 (oturum 33 · bug-avı A11: ikinci-yazım körlükleri + kapı tutarlılığı)

- **DÜZELTME — gövde-özellikli alanlar artık görünür (E1):** `durum:`/`ne:` gövdede yazıldığında yol haritası paneli yanlış rozet basıyor, takdir kanalları ve anahat açıklaması boş kalıyordu — üç yüzeyin alan okumaları motorla hizalandı (parametre∪özellik; alanDeger dersi).
- **DÜZELTME — cross-file tanılar kendi düzeyinde (E5a):** DAG/döngü/gizli-bağımlılık tanıları panele sabit KIRMIZI basılıyordu; bilgi/uyarı düzeyleri artık doğru renkte.
- **Panel kapısı genişledi (E5b):** `yinelenen-kod` · `kopuk-zincir` · `kayıp-kenar` bekçileri Problems'a eklendi; hangi bekçinin hangi yüzeyde koştuğu artık beyanlı — `nitelik/kapi_kapsami.sar` (KRR-MUT-2 kapı ayağı).
- Çekirdek yanları (aynı tur): MCP `denetle` örtü-farkında (E2 — `dizin` argümanı + yol'dan find-up) · NVIDIA köprüsünde `güvenlik` rolü kendi kalıbında (E3) · Prizma tırnaklı `kod:` kimliği (E4).

## 0.9.38 — 2026-07-11 (oturum 32 · Founder canlı-test yakalayışı: satır-içi mesaj regresyonu)

- **DÜZELTME — satır-içi tanı mesajları geri geldi:** K-84 varlık-etiketi ("Sarmal · _Sarmal") satır-içi yazıcının `source === "Sarmal"` süzgecini sessizce boşa düşürüyordu — varlık-içi dosyalarda rozet görünüyor ama MESAJ görünmüyordu ("sadece uyarı yazıyor, sorunun ne olduğunu bildirmiyor" — Founder, Döngü testinde yakaladı). Süzgeç `sarmalKaynakli()` oldu; kasaya K-84 regresyon nöbeti eklendi (9/9).

## 0.9.37 — 2026-07-11 (oturum 32 · K-87: DÖNGÜ dile girdi — loop engineering'in evi)

- **Döngü widget'ı (K-87):** tekrarlayan iş artık dilin vatandaşı — `Döngü( kod, tetik, koşar, durunca/turLimiti )`. Tamamlama/hover/renk kanondan tanır (🔁 orkestrasyon ailesi). **Çıkışsız döngü YAZILAMAZ:** durunca ve/veya turLimiti şart — motor daha yazarken uyarır; sahte tetik `geçersiz-enum`.
- **Yeni tanılar:** `kırık-koşar` (koşar hedefi ilan edilmemiş — uyarı) · `durunca-sözlüğü` (koşucunun anlamayacağı durma koşulu — bilgi); Problems'ta canlı.
- **Koşucu (çekirdek):** `sarmal dongu-kos <KOD> [--izle --aralik ms]` — dört tetik (koşul·el·olay·zaman); İLERLEMESİZ-DÖNGÜ bekçisi özdeş iki turu erken keser (çıkış 5: insan baksın); her tur `.sarmal/trace`e yazılır, panel Koşum yüzü okur. `başla('döngü')` koni-dolu şablon verir.

## 0.9.36 — 2026-07-11 (oturum 32 · EKL-F11-A04: imza + tıklanır yollar + kaydette-biçimle — F11 FAZI TAMAM)

- **İmza yardımı:** `Adım(` yazınca parametre imzası KANONDAN açılır — zorunlu/`[isteğe-bağlı]` ayrımı, tür ve izinli değerler (enum) parametre notunda; Sarmal adla-yazım olduğundan aktif parametre virgülle değil son `ad:` sözcesiyle bulunur. Elle liste yok — kanon değişirse imza kendiliğinden değişir.
- **Tıklanır yollar:** `referans:`/`yol:`/`dosya:` alanlarındaki yollar ⌘+tık ile açılır; belge dizini → varlık kökü → çalışma-alanı sırasıyla çözülür; OLMAYAN dosyaya link üretilmez (kırık yol link değildir).
- **Kaydette-biçimle:** `[sarmal]` için `editor.formatOnSave` varsayılan açık (Go/Dart kültürü — Founder onayı); kullanıcı ayarı her zaman üstün.
- Kanıt: gerçek VS Code kasası **9/9**. Bu sürümle **IDE-aşinalık fazı (EKL-F11) TAMAM**: envanterdeki tüm seçili boşluklar kapandı — F12 · ⌥F12 · ⇧F12 · F2 · ⌘T · imza · linkler · formatOnSave + MCP `gezin` + CLI.

## 0.9.35 — 2026-07-11 (oturum 32 · EKL-F11-A03: F2 yeniden-adlandır + ⌘T sembol araması)

- **F2 Yeniden Adlandır:** bir `kod:`u değiştirin — tanım + TÜM atıflar (bağımlı listeleri, `çağır`lar, metin/yorum geçişleri, `.md`/`.ts` dokunuşları) tek WorkspaceEdit'te güncellenir; geri-al tek Cmd+Z. Varlık sınırına saygılı YAZAR: başka varlığın dosyasına dokunmaz. Geçersiz yeni-ad (boşluklu vb.) kapıda reddedilir; dosya-adına yansıyan kodda dürüst bilgi mesajı (dosya taşıma elle — K-85). K-85 göçünün "47 dosyada elle atıf" acısı artık tek tuş.
- **⌘T / Ctrl+T Sembol Araması:** herhangi bir `kod:` YA DA `ad:` yazın, tanımına atlayın — indeks tanımlara ad alanını da taşır (CLI/MCP `gezin` raporu da gösterir).
- Kanıt: gerçek VS Code kasası 8/8 (F2 üç-konumlu edit + ⌘T kod/ad araması otomasyonla doğrulandı) · çekirdek 393 test.

## 0.9.34 — 2026-07-11 (oturum 32 · K-86: kimlik-gezinme kararı + atıf evreni genişledi)

- **K-86 deftere işlendi:** kimlik-gezinme ailesi karar oldu — kod = gezilebilir kimlik, üç yüz tek çekirdek, ajan-yüzü gerekçesi, geniş atıf kapsamı.
- **Atıf evreni .sar+.md+.ts (K-86 ④):** ⇧F12 ve `gezin` artık KARARLAR/CHANGELOG/nitelik raporlarındaki ve kod yorumlarındaki dokunuşları da bulur (kanıt: VIT-K78-A06 atıfları 0→3; K-86'nın 12 dokunuşu tek sorguda). TANIM hep `.sar`'da — md'deki `kod:` satırı tanım üretemez. `.md` kaydetmek `.sar` denetimini tetiklemez (ayrı izleyici).
- **Gerçek VS Code kanıtı:** entegrasyon kasasına F12+⇧F12 testi eklendi (7/7) — test iki kusuru anında yakaladı ve ikisi de düzeltildi: kapsam-dışı (ornek/) açık dosyada F12 ölüydü (aktif belge artık her zaman indekslenir, kapanınca düşer) + referans listesinin tanımı da içerdiği VS Code davranışı.

## 0.9.33 — 2026-07-11 (oturum 32 · EKL-F11-A05: gezinme öğretisi + ajan yüzü)

- **Öğreti (Founder: "kullanıcının öğrenebileceği bir yere yazalım"):** README'ye 🎯 Kimlik gezinme bölümü + ipuçları (⌥F12 peek · kirli-tampon · yinelenen-tanım = drift işareti · varlık sınırı) + kısayol tablosuna F12/⌥F12/⇧F12; Doğuş Rehberi'ne 6. adım "Kimlik gezinme" (medya/rehber/06-gezinme.md).
- **MCP `gezin` aracı (ajanın F12/⇧F12'si):** AI ajanı bir kodun tanımını + tüm atıflarını dosya:satır:sütun ile TEK çağrıda alır — grep zinciri yerine kesin sorgu (daha az araç çağrısı, daha az bağlam). CLI ikizi: `sarmal gezin <KOD> [dizin]` (K-48 üç yüz tek çekirdek).
- **Mimari:** kimlik indeksi çekirdeğe indi (`cekirdek/src/kimlik.ts`) — eklenti/MCP/CLI aynı sınıfı çağırır; testler çekirdek süitine taşındı (391).

## 0.9.32 — 2026-07-11 (oturum 32 · EKL-F11: IDE-aşinalık — kimlik-gezinme)

- **Tanıma-git F12 (EKL-F11-A02):** `bağımlı:`/`uygular:`/`çağır` atıfından (ya da metin/yorum içindeki koddan) tanım düğümüne zıplama — beş ekosistemin (Py/TS/Dart/Rust/Go) ortak kas hafızası Sarmal'da. Yinelenen tanım varsa hepsi listelenir (dürüst ayna).
- **Referans-bul ⇧F12 (EKL-F11-A02):** bir `kod:`un TÜM atıfları panelde — bağımlı listeleri, `çağır`, string/yorum içi metin atıfları dahil. K-84 aktif-varlık sınırına saygılı: Nexivion'dayken Nexivion'da arar, köksüz dosyalar hep görünür.
- **Kimlik indeksi (EKL-F11-A01, altyapı):** çalışma-alanı geneli kod→konum haritası — AST katmanı (tanım + yapısal atıf) + metin katmanı (BÜYÜK-HARF kod deseni; söz-dizimi kırık dosyada da atıflar yaşar). Artımlı: dosya değişince yalnız o dosya taranır (~1.6ms); açılış taraması arka-planda (~180ms/155 dosya). Kaynak: `nitelik/ide_asinalik.md` envanteri (BKM-ARC-A02).

## 0.9.31 — 2026-07-11 (oturum 31 · K-85: adlandırma standardı)

- **Anadizin deseni (K-85 ①):** varlık girişi artık `<varlık>_anadizin.sar` — motor/eklenti sabit `ana.sar` aramaz, desen arar (`anadizinBul`, tek kaynak). Eski `ana.sar` GEÇİŞTE tanınır; denetle `eski-giriş-adı` bilgi tanısıyla yeni ada çağırır (dış projeler kırılmaz).
- **Ad-ayracı denetimi (K-85 ②):** `.sar` adında tire görünce ℹ️ `ad-ayracı` önerisi — Sarmal dosya adlarında ayraç alt-çizgidir (kademeli göç, zorlamaz).
- **Panel/K-84 uyumu:** varlık kökü tespiti (aktif-varlık odağı + kaynak etiketi) anadizin desenini kullanır.

## 0.9.30 — 2026-07-11 (oturum 31 · K-84: Problems aktif-varlık odağı)

- **Aktif-varlık odağı (K-84 ②③ · VIT-K78-A06):** Problems paneli artık bağlam-duyarlı — hangi varlığın (ana.sar kökünün) dosyasındaysanız panel yalnız O projenin tanılarını gösterir: Nexivion'dayken Nexivion, Sarmal'dayken Sarmal. Tüm tanılar kayıt defterinde durur, editör değişince panel yeniden yayınlanır; köksüz dosyaların tanıları hep görünür, köksüz dosyada son varlık yapışkan kalır (panel boşalmaz). Kapatmak için: `sarmal.aktifVarlikOdagi` (kapatınca 0.9.29 etiketiyle gene ayrışır).

## 0.9.29 — 2026-07-11 (oturum 31 · Problems varlık-ayrımı)

- **Problems varlık-ayrımı (VIT-K78-A05):** her tanının kaynağı artık bağlı olduğu varlıkla etiketlenir — `Sarmal · _Sarmal` / `Sarmal · _KapaliUrun` (dosyadan yukarı ana.sar kökü aranır, dizin-başına memo). Filtre kutusuna varlık adı yazınca tek projenin tanıları kalır; "her projenin doğası farklıdır" (Founder) — K-49/K-51 iki-varlık ayrılığının tanı yüzü.

## 0.9.28 — 2026-07-11 (oturum 31 · K-83: panel tip görselleri + rütbe-atlamalı sarma)

- **Panel tip görselleri (K-83 ② · VIT-GRAF-A07):** Yol Haritası kapsayıcı satırları kanon tip simgesiyle başlar (🪵 Blok · 🌿 Faz · 🍃 Katman — kaynak kayit.json, elle emoji yok) ve bitmemiş kapsayıcı ikonu tip rengine boyanır (Blok turuncu · Faz yeşil · Katman mavi, tema-token). K-78 ③ bitti-tiki (gövde-tonu 🪵✔) aynen korunur; Adım satırı değişmez.
- **Rütbe-atlamalı sarma (K-83 ① · BKM-DIL-A02, çekirdek):** ara kademeler isteğe bağlı — Blok doğrudan Katman/Adım, Faz doğrudan Adım sarabilir; TERS sarma yasak kalır. Tek kaynak: kayit.json izinliSarma (gömülü kanon build'de türer).
- **Tek-çocuk önerisi (K-83 ①/ek · BKM-DIL-A03, çekirdek):** tek Adım taşıyan Katman'a / tek Katman taşıyan Faz'a denetim ℹ️ bilgi tanısı verir ("çocuğu yukarı alabilirsin") — kapı/karne etkilenmez. İlk çalıştırma dürüst aynası: kendi planlarımızda 74 öneri.

## 0.9.27 — 2026-07-11 (oturum 31 · kenar grupları)

- **Kenarlar katlanabilir grupta (VIT-GRAF-A06):** Adım genişleyince düz `↳ etkiler · X` satır seli yerine TEK grup satırı gelir — `↳ bağımlı [N]` · `↳ etkiler [N]` (açıklamada ⚡doğrudan·🌊geçişli dökümü), kapalı başlar. Grup açılınca rozetli hedefler aynı tıkla→atla davranışıyla; `… +N daha` kırpma satırı grubun içinde (Founder geri bildirimi: "liste çok uzamış").

## 0.9.26 — 2026-07-11 (oturum 30 · panel gürültü temizliği)

- **Bilerek-hatalı dosyalar paneli kirletmez:** `// sarmal: bilerek-hatalı` işaretli ders dosyaları (ornek/) sekmede açıkken PROBLEMS'a kasıtlı hatalarını dökmez — CLI muafiyetinin ikizi, tek-kaynak regex. 0.9.25'in "açılan belge denetlensin" davranışı bu muafiyetle dengelendi (78 → ~32 gerçek kalem).
- **`sablon/` panel taramasından dışlandı** (CLI YOKSAY ile tutarlı) — şablon dosyaları plan tanısı üretmez.

## 0.9.25 — 2026-07-11 (oturum 30 · açılışta denetim)

- **Açılan `.sar` anında denetlenir:** `onDidOpenTextDocument` kancası eklendi — bir dosyayı açmak (yazmayı beklemeden) canlı denetimi tetikler; çalışma-alanı dışındaki dosyalar da (ör. hızlı deneme dosyaları) satır-içi tanı lenslerini hemen gösterir. Önceden yalnız yazınca ya da çalışma-alanı taramasıyla geliyordu.

## 0.9.24 — 2026-07-11 (oturum 30 · sade dil turu)

- **Sade tanı dili (K-81):** motorun kullanıcıya konuşan tüm metinleri (denetci·dag·kuralci·dogrulayici tanıları + geribildirim hover'ları) içeriden-kodlardan (SD-n·SNF-0·K-nn·"widget"·"çevirmen ajan") arındırıldı; öneriler çalıştırılabilir ipucuna bağlandı ("Geçerli tipleri gör: sarmal siniflama"). Kararlı hata kodları (`.kod`) sabit — davranış aynı, dil sade.

## 0.9.23 — 2026-07-10 (oturum 30 · şablon kütüphanesi)

- **Şablon kütüphanesi (BKM-OLG-A06):** dağınık şablonlar tek `sablon/` kütüphanesine toplandı (proje·blok·adım·**sözleşme**·**arkayüz**·ekran·etmen·mekanizma — eksik olan sözleşme+arkayüz dahil). `sarmal başla <tür>` CLI eklendi; MCP `basla` aracı da aynı tek kaynaktan (`sablon.ts`) okur. Panel `sablon/`'u dışlar (şablon dosyaları plan ağacını kirletmez).

## 0.9.22 — 2026-07-10 (oturum 30 · graf müfettişi)

- **Graf müfettişi (VIT-GRAF-A03):** YOL HARİTASI'nda Adım düğümü genişleyince graf kenarları konuşur — `↳ bağımlı` (hedef rozetli, tıkla→düğüme atla) · `↳ etkiler` (⚡doğrudan/🌊geçişli ileri kapanış) · `↳ kabul: N madde`. Taşan liste sessiz kırpılmaz ("… +N daha").
- **🃏 Koni kartı (VIT-GRAF-A04 · Founder kart fikri):** Adım satırındaki kart düğmesi → webview detay: kod+rozet, görev·kabul·sınır·dokunulmaz·referans, bağımlılar + etkilenenler (tıkla→atla), "dosyada aç". Yalnız okuma — yazım kutucuk/koniYaz kapısında kalır.
- **Kanonik graf yüzü (çekirdek · VIT-GRAF-A01/A02):** `sarmal graf <dizin> [--kok KOD]` — derleyicinin DAG çıktısı determinist JSON (içerme + bağımlılık kenarları + kopuk uçlar + karne); MCP `graf` aracıyla AI da aynı grafı okur.

## 0.9.21 — 2026-07-10 (oturum 29 · açık-işler cephesi)

- **Performans (EKL-F9-A06/A07/A08):** paylaşımlı AST önbelleği (renk·takdir·anahat·dallar·denetim tek parse) + tek kalp atışı (yildiz+takdir+hata-lensi aynı 750ms nabız) + 350ms geciktirici (tuş vuruşu başına tek hesap).
- **Vitrin (K-77):** dört-durum rozet standardı (🟢🟡🔵⛔) panel satırlarında + build-sonu karnesi + `sarmal etki <KOD>` etki-analizi yüzü + biçimlendirici iki-nokta hizalaması.
- **UI hükümleri (K-78):** hata lensi NABIZ atar · Hatırlatıcı ÜNLEM (❗) + yaşam döngüsü (kararlaştı→zincir) · Blok tamamlanma tiki gövde-tonu (adım-yeşili değil).
- **Canlı izleme (HALKA-IZLE):** YOL HARİTASI paneli orkestrasyon konuşmasını gösterir — işlenen Adım altında ✎üretici · 🕵️denetçi · 🛡️güvenlik koşum düğümleri (token+ajan imzası); tıklama tam konuşma webview'i (ham prompt+yanıt).
- **Ağaç yüzü (K-74):** Kitaplık/Raf hover'ında alt-ağaç önizlemesi + README oto-blok üretimi.
- **Yetki sözlüğü (EKL-F9-A10):** L1–L6 RBAC kademeleri kanondan tek-kaynak (tamamlama↔ipucu tutarlı).
- **Commit kapısı (EKL-F9-A11):** kod değişince çekirdek/eklenti testleri otomatik koşar — kırmızı test = commit blok.

## 0.3.0 — 2026-07-03

**v1 hazırlık sürümü** — kullanıma-hazır paketleme.

- ✨ **Başlangıç rehberi (walkthrough):** kurulum sonrası 5 adımlı "Sarmal'a Başla" sayfası — dil, canlı denetim, okuma modu, öğrenim modu, biçimlendirici.
- ⚙️ **Yeni ayar `sarmal.denetim`:** canlı drift tanıları tek ayarla açılıp kapatılabilir.
- 🖼️ Eklenti ikonu (Marketplace/Extensions paneli görünümü).
- 📦 Paket meta verileri: anahtar kelimeler, hata bildirim adresi, komut kategorileri.
- 📖 README kullanıcı yüzüne çevrildi; CHANGELOG ve LICENSE eklendi.

## 0.2.x — 2026-07-02 → 2026-07-03

- 📖 **Okuma modu:** yerli CustomEditor — aynı sekmede kod ↔ kitap görünümü (⇧⌘V); markdown-it + kod boyama (aile renkleri) + highlight.js (yabancı dil çitleri); amber bölüm rozetleri; hatalı belgede zarif Türkçe uyarı.
- 📝 **Belge blokları (`-->|` … `|<--`):** çok satırlı metin/şekil/şema blokları — Markdown akışı + XML bölüm etiketleri; şekiller karaktere karakter korunur.
- ✨ **Biçimlendirici:** nizami girinti + sınır nefesi; belge bloklarının içine dokunmaz.
- 🎓 **Öğrenim modu hover:** her öğe kendini anlatır — kural + "kime ne fayda" (👤🤖⚙️).
- 🌈 Girinti katman renkleri (ağaç gradyanı) + bracket-pair kılavuzları.
- 🧭 Anahat (Outline) ağacı, otomatik tamamlama, 💡 hızlı düzeltmeler.

## 0.1.x — 2026-07-01 → 2026-07-02

- 🌱 İlk sürüm: `.sar` dil tanımı, TextMate + anlamsal renklendirme (aile paleti),
  canlı drift denetimi (Türkçe tanılar + öneri motoru), 7 snippet, dosya ikonu.
