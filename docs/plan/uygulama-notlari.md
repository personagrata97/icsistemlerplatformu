# Uygulama Notları

Bu dosya, planın uygulanması sırasında yapılanları, bulunan yeni sorunları ve teslim ölçütlerini tutar.

## Teslim ölçütleri

Bir ekran veya dosya, aşağıdakilerin tamamı kontrol edilmeden bitmiş sayılmaz.

| # | Ölçüt | Nasıl doğrulanır |
|---|---|---|
| 1 | Ortak bileşen kullanımı: tablo, pencere, düğme, sekme, form, tarih, rozet | Dosyada elle yazılmış karşılığı kalmadığı aranır |
| 2 | Dil: Türkçe, sade; yabancı terim, abartı ve standart atfı yok | Metin taraması ve ekran kontrolü |
| 3 | Yetki: sunucuda denetlenir, ekrandaki gizleme tek önlem değildir | Yetkisiz kullanıcıyla uç denenir |
| 4 | Uç durumlar: boş liste, uzun metin, geçersiz tarih, çift gönderim, eş zamanlı değişiklik, büyük dosya, bağlantı kesilmesi | Test veya ekran denemesi |
| 5 | Akış: her durumdan çıkış vardır; görevler ayrılığı korunur | Baştan sona rol değiştirerek deneme |
| 6 | Yetim kayıt, sayfa, uç, tablo ve ayar kalmaz | Kullanım araması |
| 7 | Hesaplar ve tarihler | Bağımsız elle hesapla karşılaştıran test |
| 8 | PDF, Word ve Excel çıktıları | Dosya üretilip açılarak bakılır |
| 9 | Modüller arası bağ | Kaynak kayıttan hedef kayda ve geriye gidilir |
| 10 | Kuruma özgü değerler ayardan gelir; banka ve başka kurumlara uyarlanabilir | Kodda sabit değer araması |
| 11 | Dış sistemler: CRM, veritabanı, Qlik Sense, Active Directory, e-posta sunucusu | Kaynaktan bağımsız arayüz ve deneme bağlantısı |
| 12 | Birimlere otomatik e-posta: birim adresi, sorumlu, bilgi alıcısı ve şablonlar ayarlardan yönetilir | Deneme sunucusuna gönderim |
| 13 | Başarım: sayfa boyutu, sorgu sayısı, gereksiz bağımlılık | Derleme çıktısı ve sorgu kaydı |
| 14 | Boyut, hizalama, simetri ve orantı: aynı işin düğmesi, boşluğu, yazı boyu ve sütun düzeni her ekranda aynı | 1280, 1440 ve 1920 genişlikte, koyu görünümde ve uzun metinle ekran kontrolü |

Kontrol edilemeyen her nokta, nedeni ile birlikte bu dosyada açıkça yazılır.

## Yapılanlar


### 23 Aralık 2026

- **T-01, T-02, T-03, T-04:** Örnekleme motoru ve ekranı yenilendi. Büyüklük hesabı, seçim, kural denetimi ve değerlendirme sunucudadır; ekran yalnızca gösterir. Mevzuat kurallarının ön yüzdeki kopyası kaldırıldı, tek kaynak `backend/src/audit/savings-finance-rules.ts`. Dosyadan ve veritabanından seçim, doğrulama, sonuç, bulgu oluşturma, silme, PDF ve Excel tarayıcıda denendi.
- **Sekme adresi:** Sayfa içi sekmeler `useUrlTab` ile adreste (`?tab=`) tutulur; bağlantı doğrudan sekmeyi açar, yenilemede sekme kaybolmaz.
- **Ortak seçim kutusu:** `CustomSelect` klavyeyle açılır ve gezilir; ekran okuyucuya tanıtılır. Esc yalnızca listeyi kapatır, pencereyi kapatmaz.
- **PDF tabloları:** Ortak tema `getCorporateAutoTableTheme(doc)`; diğer çıktılar da sırası geldikçe buna geçirilecek.
- **İşlem kaydı kilitlenmesi:** İşlem (transaction) içindeki kayıtlar işlem bittikten sonra yazılır.
- **Birim ekranı:** Birim kullanıcısı bulgu, eksiklik ve risk aksiyonlarını yalnızca kendi ekranında görür ve yanıtlar. Birim kullanıcısına uçlar varsayılan olarak kapalıdır; açık olanlar `@BirimeAcik()` ile işaretlenir.
- **Bağımsızlık beyanı:** Bütün ekranlar aynı servisi kullanır. Saha rolleri yıllık beyan vermeden denetim kayıtlarını açamaz; Teftiş Müdürü yıllık beyandan muaftır. Çatışma bildirilen denetim herkese, müdüre de, kapalıdır.
- **İstek sınırı:** Sınır kullanıcı ve IP başına sayılır; aynı istek iki kez sayılmaz. Sunucu önünde ayrı makinede ters vekil varsa `TRUST_PROXY` tanımlanır.
- **E-01:** Etik hatta IP adresi, IP özeti ve tarayıcı bilgisi tutulmaz. Takip kodu, mesaj ve not metni işlem kaydına, sunucu günlüğüne ve kurul e-postasına yazılmaz. Takip koduyla sorgulayan kişi inceleme notunu, görevli müfettişi ve kurum içi mesajları göremez. Kullanılmayan ikinci uç takımı (`audit/ethics-reports`) kaldırıldı.
- **Tek menü ve çerçeve:** Modüllerin menüsü ve sayfa sekmeleri `frontend/lib/navigation.ts` dosyasındadır. Sayfa kendi başlığını yazmazsa menüdeki ad görünür.
- **Derleme:** `tsconfig.build.json` ile yalnızca `src` derlenir; kökteki deneme betikleri ürüne girmez.
- **Mükerrer servis kodu:** `audit.service.ts` içinde hiç çağrılmayan 25 yöntem (bulgu, silme, süre uzatma ve çöp kutusu kopyaları, 1.130 satır) kaldırıldı. Bulgu işlemlerinin tek yeri `finding.service.ts`.
- **G-01, G-05: Yetkiler:**
  - Yetkilerin ve hazır rollerin tek tanımı `backend/src/auth/permission-catalog.ts` dosyasındadır; uygulama açılırken veritabanıyla eşitlenir. Uçların gerektirdiği yetkiler `uc-yetki-listesi.md` dosyasında listelenir (`UC_LISTESI_YAZ=1 npx jest permission-catalog` ile yeniden üretilir).
  - Hiçbir rol denetimi atlamaz. Sistem yöneticisi yalnızca Ayarlar modülünü açar; iç sistemler kayıtlarını görmez. Kodda rol adına göre karar verilmez, yalnızca yetkiye bakılır.
  - Menüde görünen sayfa ile açılabilen sayfa aynı kurala bağlıdır. Düğmeler `Button`, `TableActions` ve `PageToolbar` bileşenlerindeki `yetki` alanıyla gizlenir; asıl denetim sunucudadır.
  - Rol ve yetki ekranı Türkçe adlarla ve modül modül gösterilir. Rol silmek için gerekçe zorunludur ve saklanır. Kişi kendi rolünü değiştiremez; rol yönetebilen son kullanıcının yetkisi kaldırılamaz.
  - Kurum Bilgileri'ni (ünvan, logo, belge biçimi, imza yöntemi) yalnızca sistem yöneticisi, Denetim Kuralları'nı yalnızca Teftiş Kurulu yönetimi görür ve değiştirir. Yayımlama yetkisi olmayan kişinin değişikliği onaya gider.
  - Denetim planı: onaylayanı ve onay zamanını sunucu yazar; imzalı belge yoksa onaylanmaz; onaylı planı yalnızca onay yetkisi olan değiştirir veya siler.
  - İç kontrol eksikliğini yalnızca karar yetkisi olan kapatır.
  - Özgeçmiş ayrıntısı kişinin kendisine ve ekip yöneticilerine açıktır.
- **G-14: İşlem kayıtları:**
  - Bütün modüllerin kayıtları tek tabloda ve tek uçtadır: `GET /logs?module=`. Her modülün kaydını yalnızca o modülün `LOG_VIEW` yetkisi olan görür; arama, süzme, sıralama ve sayfalama sunucuda yapılır. Ekranların tamamı `ModuleLogsPage`, bir kaydın geçmişi `HistoryTimeline` bileşenidir.
  - Kaydı yalnızca sunucu yazar; tarayıcıdan kayıt metni gönderilen uçlar ve çağrılar kaldırıldı. Kullanıcı ve IP adresi doğrulanmış oturumdan alınır; zamanlanmış görevler görev adıyla yazılır.
  - Değişen alanlar eski ve yeni değeriyle, Türkçe adıyla görünür (`common/logs/log-fields.ts`). Parola, TCKN, telefon, maaş gibi alanların değeri kayda girmez.
  - Kayıtlar değiştirilemez ve silinemez; her kayıt bir öncekine `LOG_SIGNING_KEY` ile imzalanarak bağlanır. "Kayıt Bütünlüğü" kartı zinciri doğrular. Sınırı: en sondaki kayıtların veritabanından silinmesi zincirden anlaşılmaz; canlıda uygulamanın veritabanı kullanıcısına bu tabloda güncelleme ve silme izni verilmemelidir.
  - Rol ve yetki değişiklikleri yetki adlarıyla, risk veri yüklemeleri dosya adı ve kayıt sayısıyla, senaryo hesaplamaları senaryo adlarıyla yazılır.
  - Yaptırım modülünün ayrı kayıt tablosu (`sanction_log`) kaldırıldı. Eski veritabanı `backend/scripts/veritabani-guncelle.js` ile güncellenir.
- **G-15 (sağlık ucu):** Oturumsuz erişilen `/health` ve `/health/ready` yalnızca çalışma ve veritabanı durumunu söyler; yapılandırma, sürüm ya da kayıt sayısı vermez.
- **E-02 ve G-19: Etik bildirimlerin gizliliği:**
  - Takip kodunun kendisi saklanmaz, yalnızca geri döndürülemeyen özeti durur. Kod bildirim yapılırken bir kez gösterilir; kurum içinde bildirim kayıt numarasıyla (ETK-2026-0001) anılır.
  - Kod adreste taşınmaz, `X-Takip-Kodu` başlığında gönderilir. Bildirim sahibinin istekleri oturum bilgisi içermez.
  - Kimlik, açıklama, mesaj, inceleme notu, kapanış özeti ve disiplin ayrıntısı şifreli saklanır. Anonim bildirimde gönderilmiş kimlik bilgisi hiç yazılmaz.
  - Atanan müfettiş çıkar çatışması beyanı vermeden bildirimde işlem yapamaz; denetim artık sunucudadır.
  - Şifreleme tek yerdedir: `backend/src/common/field-crypto.ts` (AES-256-GCM; eski AES-256-CBC değerleri okur). `ENCRYPTION_KEY` ve `ENCRYPTION_SALT` kurulumdan sonra değiştirilmez; değişirse şifreli veriler ve takip kodları kullanılamaz.
- **T-06: Bulgu akışı:**
  - Durumların ve işlemlerin tek tanımı `backend/src/audit/finding-workflow.ts` tablosudur: hangi durumdan, hangi yetkiyle, hangi koşulla. Ekran yalnızca sunucunun verdiği işlemleri gösterir; `status` alanı düzenleme uçlarından değiştirilemez.
  - Hazırlayan kişi kendi bulgusuna gözetim veya müdür onayı veremez, kendi silme ve süre uzatma talebini karara bağlayamaz. Onaya giden bulgunun içeriği kilitlenir.
  - Onaya göndermeden önce zorunlu alanlar sunucuda aranır. Kapanış notu yalnızca kapatma işleminde yazılır.
  - Bulgu yalnızca görevli olunan denetime açılır. Bulgu numarasını sunucu verir; numara alınmışsa sıradakine geçer.
  - Kanıt dosyaları sunucuda saklanır, listeden indirilir; indirme, doğrulama ve geçersiz kılma bulguyu görebilen kişiye açıktır.
  - Birim yanıtı, itiraz, aksiyon, süre uzatma ve yazışmalar bulgu sayfasında tek sekmededir.
  - Geçmişte adlandırılmış işlem ile onun veri değişikliği tek satırdır.
- **Ortak form etiketi:** Etiketler ve zorunlu alan yıldızı `components/ui/FieldLabel.tsx` bileşenindedir.
- **Koyu tema:** Zemin, yazı ve kenarlık renklerinin açık ve koyu karşılıkları `frontend/lib/theme-colors.ts` tablosundadır; Tailwind sınıfları bu tabloya bağlıdır, sayfada ayrıca koyu renk yazılmaz. Yazdırılan sayfalar açık kalır. Bütün menü sayfaları iki temada yazı ve zemin karşıtlığı ölçülerek tarandı. Kurumsal yeşil düğmede beyaz yazının karşıtlığı 3,6'dır; renk kurum rengi olduğu için değiştirilmedi.
- **Ana panel kartları:** Ortak bileşen `components/ui/ActionCards.tsx`. Kart, saydığı kayıtların listesini açar. İç kontrol kartlarının adları saydıkları kayıtlarla eşlendi.
- **Bulgu aksiyonları (A-06e):** Aksiyonlar yalnızca `finding_action`, belgeleri yalnızca `evidence` tablosundadır (`kaynakTuru` `AKSIYON`); `audit_follow_up` ve `action_evidence` kaldırıldı, kayıtlar göçle taşındı. Durumlar, gecikme ve "vadesi yaklaşan" tanımı `audit/finding-action.ts` içindedir; ana panel, Aksiyon Takibi ve termin bildirimi aynı tanımı kullanır.
  - Aksiyonu ve belgesini birim portaldan bildirir. Takip aşamasındaki belge bir aksiyona bağlanır; belgesi olmayan aksiyon varken bulgu doğrulamaya gönderilemez. Takipteki bulguya birim yeni aksiyon ekleyebilir, termini bulgunun terminini geçemez.
  - Belge kararını gözetim yetkilisi verir. Kabulde aksiyon, son aksiyonla birlikte bulgu ilerler; rette aksiyon açılır, bulgu takibe döner ve belgeyi yükleyen bilgilendirilir.
  - Risk kabulüyle sonuçlanan bulgunun aksiyonları "Yapılmadan Kapandı" olur; önceden açık kalıp gecikmiş sayılıyorlardı.
  - Kalıcı silinen bulgunun kanıt kayıtları ve dosyaları da silinir; önceden sahipsiz kalıyorlardı.

**Menü kuralı:** Bir sayfaya "menüde yok" demeden önce üst çubuk, sekmeler, sayfa içi bağlantılar ve git geçmişi taranır. Bilerek başka yerden açılan sayfa menüye eklenmez.

**Açık kalanlar**
- Sunucuda yapılan aramalar SQLite'ta Türkçe büyük ve küçük harfi eşlemez (`ö` ile `Ö`); MS SQL'de Türkçe karşılaştırma düzeniyle çözülür, geçişte denenecek.
- Etik: E-01'den önce yazılmış işlem kayıtlarında IP özeti ve takip kodu durur; ekranda gizlenir. Teslimde boş veritabanıyla başlanmalıdır.
- Risk: Verisi olmayan gösterge "Düşük" görünüyor; "Veri yok" olmalı.
- Bulgu, başlığı önceki bir bulguya benziyorsa oluşturulurken kendiliğinden "tekrar eden" işaretleniyor; öneri olarak gösterilip kararı müfettişe bırakılmalı (T-07).
- Onaydan sonra bulgunun sorumlu müfettişi değiştirilemiyor; müfettiş ayrılırsa devir ekranı gerekiyor (T-07).
- Silinmiş personeli listeleme ve geri yükleme yöntemleri (`audit-staff.service.ts`) hiçbir uca bağlı değil; Ayarlar incelemesinde ya bağlanacak ya kaldırılacak.
- Docker kurulumu PostgreSQL tablolarını `db push` ile oluşturur; geçiş dosyaları SQLite içindir. MS SQL'e geçişte (Faz 12) geçişler hedef veritabanı için yeniden üretilecek, uzun kayıt alanları `NVarChar(Max)` olacak.
- `alert.controller.ts` ve `control.controller.ts` içindeki birim kullanıcısı dalları artık çalışmıyor (birim yalnızca portalı kullanır); G-06 ile kaldırılacak. Birim adına yanıt giren eski uçlar da (`unit-response`) o maddede değerlendirilecek.
- `DocumentHistoryModal` ve `lib/risk-api.ts` içindeki `submitUnitResponse` hiçbir yerden çağrılmıyor.
- Sayfalarda iç içe iki `<main>` öğesi var (`LayoutWrapper` ve `ModuleShell`); ekran okuyucu için teke indirilecek (Faz 3).

## G-03, G-04, G-10, G-21 ve A-02 (istek katmanı): Oturum

- **Karar:** İmzalı erişim ve yenileme jetonları kaldırıldı. Oturum sunucuda durur; tarayıcıda sayfadaki betiklerin okuyamadığı tek bir çerez (`pharos_oturum`) vardır, veritabanında yalnızca özeti saklanır. Çıkış, hesap kapatma ve rol değişikliği bir sonraki istekte geçerlidir. `JWT_SECRET` ve ilgili ayarlar kalktı.
- **Süreler:** 30 dakika işlem yapılmazsa, en geç 12 saat sonunda kapanır; bir kullanıcının en çok iki açık oturumu olur (`backend/src/auth/session-policy.ts`; Y-02'de Ayarlar'a bağlanacak). Beş hatalı denemede hesap 15 dakika kilitlenir.
- **Boşta kalma:** Son işlem zamanı sekmeler arasında ortaktır; boşta kalan sekme çalışılan sekmeyi kapatmaz. Bitmeden iki dakika önce uyarılır. Uzun form dolduran kullanıcının oturumu sunucuda da açık tutulur. Bildirim sayacı gibi kendiliğinden giden istekler oturumu uzatmaz.
- **İstekler:** Arayüzdeki bütün istekler `frontend/lib/http.ts` içindeki `istek` işlevinden geçer. Tarayıcı yalnızca arayüzün adresine bağlanır; `NEXT_PUBLIC_API_URL` ve `CORS_ORIGIN` kaldırıldı. Etik bildirim ve sorgulama istekleri çerezsiz gider, bildirim oturumu açık çalışana bağlanamaz.
- **Etik adresi:** `etik.` ile başlayan adresten yalnızca bildirim ve sorgulama sayfaları ile bunların uçları açılır. Önceden bütün uçlar bu adresten de erişilebilirdi.
- **Düzeltilen yan hatalar:** Personel fotoğrafı yayımlanmayan klasöre yazılıyordu, hiç görünmüyordu. Docker kurulumunda arayüz arka uca ulaşamıyordu (adres derleme sırasında gerekli). Risk, İç Kontrol ve MASAK ekranları oturumu hiç yenilemiyordu.
- **G-22'de kaldırılacak paketler:** `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt` ve tür paketleri.
- **Sırada, bu işte bulunan:** Denetim süresi resmi tatilleri yurt dışındaki `date.nager.at` adresinden okuyor; adres artık içerik güvenliği ilkesiyle de kapalı. İş günü hesabı yedi yerde ayrı yazılmış, `holiday` tablosunun ekranı yok. Tek iş günü takvimi yapılacak.
- **Tasarım birliği (kullanıcı isteği):** "Kaydı aç" işleminin 13 ayrı adı, işlem sütununun dört ayrı başlığı var. İşlem adı, simgesi, rengi ve sırası tek sözlükten gelecek; ardından her pencere (ilk olarak bulgu yazma) yerleşim, boyut ve içerik bakımından tek tek ele alınacak.
- **Giriş ekranı:** Etik Hat'ın yeri kendi adresidir; giriş ekranında büyük kart yerine tek satırlık bağlantı kaldı. E-posta ile giriş desteklenmediği için alan adı "Kullanıcı Adı" oldu.

## Ortak düzen ve denetim akışı (24.12.2026)

- **İş günü takvimi:** Resmî tatiller platformun içinde hesaplanır; dinî bayramlar ve idari tatiller Ayarlar'daki takvimden yönetilir. Dış siteye çıkılmaz. Süre hesapları tek yerdedir (`backend/src/common/is-gunu.ts`).
- **İşlem sözlüğü:** Tablo işlemlerinin adı, simgesi, rengi ve sırası `frontend/lib/islemler.ts` dosyasındadır. Yeni ekran bu kodları kullanır, kendi düğmesini yazmaz.
- **Pencere kuralları:** Başlık yalnızca türü söyler (Yeni X, X'i Düzenle, X Detayı); kaydın adı alt başlıktadır. Alt bölüm `ModalFooter` ile kurulur: Vazgeç ya da Kapat, varsa ikincil düğme, en sağda asıl düğme. Yazılan bilgi yanlışlıkla kapanınca kaybolmaz.
- **Denetim durumu gövdeyle değişmez:** Yeni denetim yalnızca Taslak ya da Planlandı açılır. Sonraki her adım `POST /audit/audits/:id/workflow` işlemidir. Hangi işlemi kimin, hangi durumda yapabileceği `backend/src/audit/denetim-akisi.ts` tablosundadır; ekrandaki düğmeler de bu tablodan gelir. Bulgu akışıyla aynı motoru (`common/akis.ts`) ve aynı düğme bileşenini (`AkisIslemleri`) kullanır.
- **Dört göz:** Gözden geçirmeyi bitiren ya da ekipte görev alan kişi aynı denetimi müdür olarak tamamlayamaz. Silme talebini başka bir yetkili onaylar.
- **Denetim ekibi tek yerde:** `audit_team_member` tablosu. Metin olarak yazılmış eski ekipler geçişte kullanıcılarla eşlenir; eşlenemeyen adlar kayıtta kalır.
- **Çakışmalar:** Aynı birimde süren denetim, ekip üyesinin başka görevi ya da izni kullanıcıya sorulur; onaylarsa kaydedilir. Bağımsızlık engeli onayla geçilemez.
- **Bu işte bulunup düzeltilen hatalar:** Müfettiş, beyanı onaylansa da denetimin çalışma sekmelerini açamıyordu. Çıkar çatışması bildirimi denetim sayfasından gönderilemiyordu. Bir müfettiş başkasının beyanını okuyabiliyordu. İmzalı rapor yükleniyor ama hiçbir yerde görünmüyordu. Denetim listesindeki sayılar ve süzgeçler yalnızca açık sayfadaki 10 kaydı görüyordu. İlerleme çubukları dolmuyordu. Örnek veri betiği boş veritabanında yarıda kalıyordu.
- **Personel yetkinliği önerisi pencereden çıkarıldı:** Gerekli veri listeye hiç gelmediği için hiç çalışmamıştı. Kaynak planlaması ele alınırken sunucuda hesaplanıp ekip seçimine bağlanacak.
- **G-07'ye eklenen:** Gövdesi `any` olan 136 uç var. Örnek: `POST /audit/units` eksik alanla 500 veriyor. Doğrulama iletilerinin bir kısmı İngilizce.

## T-12: Denetim planı (24.12.2026)

- **Yıllık ve çok yıllık plan tek yapıdır:** `audit_plan` (sürüm) ve `audit_plan_item` (plandaki denetim). T-12 metnindeki `planVersionId` yerine plan satırı kendi kaydıdır ve açılan denetime bağlanır; böylece onaylı planın içeriği denetim sonradan değişse de aynı kalır. Eski kayıtlar geçişte taşındı.
- **Akış:** Taslak, Onay Bekliyor, Onaylandı, Yürürlükten Kalktı. Kurallar `backend/src/audit/plan/plan-akisi.ts` içindedir. Onaya gönderen kişi onaylayamaz; onay için Yönetim Kurulu karar numarası, tarihi ve imzalı PDF gerekir. Onaylı plan değişmez, gerekçeli plan revizyonu açılır. Yeni sürüm onaylanana kadar eskisi yürürlüktedir.
- **Yetki:** Planı gözetim sorumlusu ve müdür hazırlar, müdür onaylar. Taslak ve onay bekleyen sürümü yalnızca bu yetkililer görür. Kurulu sistemde hazır "Gözetim Sorumlusu" rolüne "Denetim planını hazırlama" yetkisi Ayarlar'dan verilmelidir (yeni kurulumda hazır gelir).
- **Denetim plandan açılır:** Onaylı plandaki satırda "Denetimi Aç"; birim ve tür plandan gelir. Planda olmayan denetimler "Plan Dışı" sekmesinde listelenir ve sıradaki revizyona tek işlemle eklenir.
- **Hesaplar:** Kullanılabilir süre, denetçilerin iş günlerinden onaylı izinler düşülerek bulunur. Gerçekleşme oranı tamamlanan / (plandaki, iptaller hariç) denetimdir. Kalite ekranındaki oran da aynı hesaptan gelir.
- **Düzeltilen eski hatalar:** Plana eklenen denetim ve kaynak hiç kaydedilmiyordu. Çok yıllık plan, onay yetkisi olmadan "Onaylandı" yapılabiliyor, onaylı plandan satır silinebiliyordu. Silme başarısız olunca "Plan silindi" yazıyordu.
- **Ortaklaştırılanlar:** Dosya indirme `frontend/lib/dosya-indir.ts` (16 ayrı kopya kaldırıldı), takvim çizelgesi `components/ui/ZamanCizelgesi.tsx` (denetim ve plan sayfaları), yüklenen dosya işlemleri `backend/src/common/yuklenen-dosya.ts` (kalan yerler G-16'da).
- **Sonraya kalan:** Eğitim ve idari işler için ayrılan süre payı (Y-02), yaklaşan ama açılmamış denetim hatırlatması (T-16), panolarda plan gerçekleşmesi (T-14).
- **Not:** `86df3de` kaydının başlığındaki "T-05" yanlıştır; iş T-06 ve T-19 kapsamındadır.

## T-21: Çalışma programı ve saha testleri (24.12.2026)

- **Tek kayıt, tek sekme:** Eskiden program adımları ve saha testleri ayrı tablolarda ve ayrı sekmelerdeydi, birbirini görmüyordu. Artık `audit_program` altında `audit_test` adımları vardır; adım planlanır, sahada sonucu ve kanıtı girilir, onaylanır, gerekirse aynı pencereden bulgu yazılır. Eski kayıtlar geçişte taşındı.
- **Akışlar:** `backend/src/audit/program/program-akisi.ts`. Program: Taslak, gözetim onayı, müdür onayı, revizyon. Adım: sonuç girişi, onaya gönderme, onay ya da gerekçeli revizyon. Çalışan kendi adımını, hazırlayan kendi programını onaylayamaz.
- **Denetim akışına bağı:** Onaylı program yokken saha başlamaz (ayar açıksa); sonucu onaya gönderilmemiş adım varken gözden geçirmeye, onaylanmamış adım varken müdüre gönderilemez.
- **Tutarlılık kuralı:** Tasarımı ya da işleyişi etkin olmayan kontrolün testi "Başarılı" kaydedilemez.
- **Bulgu bağı:** Testten yazılan bulgu, kontrolün risk ve sürecini kendiliğinden alır; kanıt zinciri yalnızca bulgunun kendi adımının kanıtlarını gösterir.
- **Çıkar çatışması:** Çatışma bildiren kişi o denetimi hiçbir listede ve ekranda göremez (`catismasiz`).
- **Ortak bileşenler:** `DataTable` içinde yalnızca kaydın adı koyu yazılır, uzun metin tek kelimeye sıkışmaz. `Modal` için `kaydedilmemis` özelliği eklendi.
- **Sonraya kalan:** Programın PDF çıktısı, onay bekleyen adımların iş listesinde görünmesi (T-14).
- **G-07 ara durumu:** Gövde kuralları (`common/alanlar.ts`) kuruldu. Henüz çevrilmemiş denetleyiciler `common/govde.spec.ts` içindeki `KALAN` listesindedir; liste boşalınca iş biter.

## T-22: Denetim yazışmaları ve toplantıları (24.12.2026)

- **Kapatılan açık:** Yazışma ve toplantı uçlarında denetim bazlı kontrol yoktu; teftişi görebilen herkes her denetimin yazışmasını okuyup değiştirebiliyordu. Artık denetimi göremeyen okuyamaz, görevli olmayan değiştiremez. Mükerrer toplantı uçları kaldırıldı.
- **Çalışmayan ekran:** Yazışma ve toplantılar hiç listelenmiyor, toplantıyı düzenlemek yeni kayıt açıyordu. İletişim sekmesi `AuditIletisimTab` olarak yeniden yazıldı.
- **PDF:** Resmî yazının PDF'i penceredeki metinden üretilir (`lib/audit-official-letters.ts`, `yaziPdfIndir`). Eskiden düzenlenen metin PDF'e yansımıyordu.
- **Kurallar:** Gönderilen yazı değişmez ve silinmez. Gerçekleşen toplantı ileri tarihli olamaz, görüşülenler yazılmadan kaydedilemez.
- **Yapılacak:** "Gönderildi" şu an yalnızca kayıt durumudur. Yazının birim portalında görünmesi ve e-postayla iletilmesi T-16 altyapısıyla yapılacak; o zamana kadar ekran yazıyı kendisi iletmez.

## Eski uygulama dosyalarının silinmesi (24.12.2026)

- `frontend/public/apps` (103 dosya, 60 MB) ve `frontend/public/mock_report.html` kullanıcının onayıyla silindi. Eski, bağımsız teftiş ve yaptırım uygulamasıydı; hiçbir ekran kullanmıyordu ve giriş yapmadan açılabiliyordu.
- İçindeki 11 haneli numaralar MASAK'ın yayımladığı malvarlığı dondurma listelerindendi (Aralık 2025 öncesi). Tarama için güncel liste, sistemin kendi yükleme ekranından alınmalıdır.
- Dosyalar git geçmişinde ve `main` dalında durur. Teslimde geçmişsiz temiz bir depo verilmesi önerilir.

## Ortak kanıt, ortak aksiyon takibi ve risk uyarı akışı (A-06g, G-07)

- **Kanıt tek yerde:** Kanıtın saklanması, indirilmesi, doğrulanması, geçersiz kılınması ve silinmesi `backend/src/common/kanit` içindedir. Modül yalnızca kendi kayıt türünü tanımlar (kim görür, kim karar verir, karar neyi değiştirir). Adresler `/kanit/...` altında; ekran `components/shared/kanit`.
- **Aksiyon tek yerde:** Kodlar ve süzgeçler `backend/src/common/aksiyon.ts`, ekran `components/shared/aksiyon`. Teftiş ve Risk aynı Aksiyon Takibi ekranını kullanır.
- **Uyarı akışı** `backend/src/alert-system/uyari-akisi.ts` tablosundadır: Yeni, Birim Yanıtı Bekleniyor, Birim Yanıtladı, Aksiyon Sürüyor, Kapandı. Birim yalnızca portaldan yanıt verir; risk ekibi birim adına yanıt veremez.
- **Uyarının doğması:** Önceden ekrandan ya da Excel yüklemesiyle yapılan hesaplama uyarı üretmiyordu. Artık her hesaplamanın sonunda limitler denetlenir. Bir göstergenin tek açık uyarısı olur; aşım sürerse güncellenir. Uyarı yalnızca gerçekleşen (baz) değerden doğar, stres senaryosundan doğmaz. Verisi girilmemiş likidite ve öz kaynak göstergesi aşım sayılmaz.
- **Kapatma:** Bitmemiş aksiyon varken kapatılamaz; ayrıca en az bir aksiyon tamamlanmış ya da gösterge limitin içine dönmüş olmalıdır. Aşım sürerken kapatılan uyarı, gösterge limitin içine dönmedikçe ya da aşım ağırlaşmadıkça yeniden açılmaz.
- **Teftişe bildirim:** Kritik aşımda Teftiş Kurulu Müdürüne bildirim gider; bulguya dönüştürüp dönüştürmeyeceğine teftiş karar verir. Plan önerilerindeki risk uyarısı sayısı yanlış alana baktığı için hep 0 çıkıyordu, düzeltildi.
- **Limit birimleri:** Üç göstergenin limiti oran (1,2) olarak, değeri yüzde (120) olarak tutuluyordu; limitler sistemin öteki yerlerindeki yüzde değerlerine çevrildi. Sayılar değişmedi.
- Risk'in geri dönüşüm kutusu kaldırıldı: hiçbir işlem oraya kayıt düşürmüyordu. Likidite pozisyonunu silmek artık `RISK:DELETE` yetkisi ister.
- Göstergeler ekranlarda koduyla değil adıyla görünür.

## Risk göstergeleri, senaryolar ve veri yükleme (R-01, R-02, R-03)

- **Tek hesap yeri:** 15 gösterge `backend/src/risk-engine/gostergeler.ts` içinde saf işlevlerle hesaplanır. Eski 12 ayrı hesaplayıcı, `api`, `liquidity-stress` ve `scenario-engine` klasörleri kaldırıldı; aynı oran üç yerde üç farklı hesaplanıyordu.
- **Limitler** ekrandan, gerekçe yazılarak değişir; eşiklerin sırası denetlenir. Senaryolar ekrandan eklenir, baz senaryo silinemez.
- **Veri yükleme:** Şablon, sütun tanımından üretilir. Dosya önce denetlenir, hatalı satırlar nedeniyle listelenir, sonra yüklenir. Verisi olmayan gösterge sıfır değil "hesaplanamadı" görünür.
- **BDDK raporları:** Haftalık likidite ve aylık takipteki alacak raporu kayıtlı veriden üretilir. Kurum ve rapor kodları ortam değişkenindedir (`BDDK_*`).
- **Ekranlar:** Ana Panel, Likidite ve Öz Kaynak, Sözleşme Portföyü, Senaryo Analizi. "Cockpit" ve "envanter" sayfaları aynı bilgiyi tekrarladığı için kaldırıldı.

## Ortak ekip ve yetkinlik ekranı

- Personel ekleme, eğitim ve yetkinlik `backend/src/ekip` ile `components/shared` içindedir. Modül yöneticisi yalnızca kendi ekibini yönetir.
- Yetkinlik puanını yönetici gerekçesiyle verir; kişi yalnızca kendi puanını görür. Puanlar `yetkinlik_puani` tablosunda geçmişiyle durur. Ünvandan otomatik puan üretimi kaldırıldı.

## Metin dili

- Ekran metinlerinde "-malıdır", "-maktadır" kalıbı kullanılmaz; `backend/src/common/yazim.spec.ts` bunu, "ünvan" ve "AŞ" yazımını denetler. Resmî yazı, imzalı beyan ve rapor metinleri bu kuralın dışındadır.
- Sayfanın kendini anlattığı renkli kutular kaldırıldı.

## Ekran kontrol listesi

Her sayfa, sekme ve pencere bu sorulardan geçer; biri bile "hayır" ise ekran bitmiş sayılmaz. Açık ve koyu temada, 1280, 1440, 1920 ve telefon genişliğinde bakılır.

1. **Gerekli mi, yeri doğru mu?** Aynı iş başka yerde yapılıyor mu? Menüdeki, sekmedeki ve sayfa başlığındaki adı aynı mı?
2. **İçerik tam mı?** O işi yapan kişinin ihtiyaç duyduğu her alan var mı, işe yaramayan alan var mı? Alanların sırası işin sırası mı?
3. **Ortak bileşen mi?** Tablo, düğme, rozet, tarih, tutar, kişi, boş durum, yükleniyor durumu ve hata iletisi ortak bileşenden mi geliyor?
4. **Ad birliği:** Aynı işlem her ekranda aynı ad, simge, renk ve sırayla mı geçiyor?
5. **Yerleşim:** Boyut, boşluk, hizalama ve oranlar öteki ekranlarla aynı mı? Taşan, kesilen, sıkışan metin var mı?
6. **Pencereler:** Boyutu içeriğine uygun mu? Zorunlu alanlar belli mi? Kaydedilmemiş bilgi yanlışlıkla kaybolabilir mi? Klavyeyle kullanılabiliyor mu?
7. **Metin:** Doğal, kısa ve TDK'ya uygun mu? İngilizce sözcük, standart atfı, abartılı ifade ya da ham kod var mı?
8. **Yetki:** Her rolle açıldığında yalnızca yapabileceği işlemler mi görünüyor, sunucu da aynı kuralı uyguluyor mu?
9. **Doğruluk:** Sayılar, oranlar ve süreler elle hesapla tutuyor mu? Kart ile liste aynı sonucu mu veriyor?
10. **Uç durumlar:** Hiç kayıt, tek kayıt, binlerce kayıt, çok uzun metin, bağlantı kesintisi, aynı anda iki kişinin işlemi.
11. **Çıktılar:** PDF, Word ve Excel ekranla aynı bilgiyi mi veriyor, dosya adı anlamlı mı?
12. **Bağlantılar:** Kayıttan ilgili denetime, bulguya, riske ve geçmişine gidilebiliyor mu? Veriyi üreten modülle bağı kurulu mu?

## Renk ve gösterim (A-06) ile Bulgu Adayları (T-10)

- **Renk:** `lib/anlam.ts` tek kaynaktır. Kırmızı limit aşımı, gecikme ve ret; turuncu bekleyen; yeşil tamamlanan; mavi süren iş ve bilgi; gri taslak, planlandı, iptal ve veri yoktur. Kartın rengi neyi saydığını gösterir; sayı sıfır olsa da değişmez. Risk seviyelerinin kendi ölçeği `lib/risk-colors.ts` içindedir. Ekranda elle renk sınıfı seçilmez.
- **Kayıt no ve tarih:** Kayıt numaraları `CodeBadge` ya da tabloda `type: 'code'`, tarihler `type: 'date'` ile gösterilir. Tarihin yanında simge yoktur.
- **Bulgu Adayları (`/audit/finding-candidates`):** Limitini aşan risk göstergeleri ile önemi yüksek ya da süresi geçmiş kontrol eksiklikleri listelenir. Bulgu açılıp açılmayacağına, hangi denetime yazılacağına ve risk seviyesine müfettiş karar verir. Gerek görülmediyse gerekçesi yazılır. Kaynak kayda yazılmaz.
- **MASAK kayıtları aday listesine girmez:** Şüpheli işlem ve müşteri eşleşmeleri gizlidir; eski panel bunları denetim yetkisi olan herkese gösteriyordu. Eşleşmeden açılan kontrol eksikliğine müşteri adı ve kimlik numarası yazılmaz.
- **Limit durumu:** Risk göstergelerinde Limit Aşımı, Erken Uyarı ve Limit İçinde adları kullanılır.

## Ekip takvimi

- `Ekip Takvimi` sekmesi Teftiş ve İç Kontrolde aynı bileşendir (`components/shared/EkipTakvimi.tsx`, `GET audit|control/team/calendar`). Onaylı izinler, eğitimler ve görevler gerçek kayıtlardan gelir. Teftişteki eski ekran koda yazılmış denetim adları, toplantılar ve %85 doluluk gösteriyordu.
- Çalışılabilir gün, üç aydaki iş günlerinden izin ve eğitim günleri çıkarılarak bulunur. Aynı güne denk gelen görevler bir gün sayılır. İznin türü bu ekranda gösterilmez; görmeye yetkili olunmayan denetimin adı yazılmaz.

## Kurulumun ekrandan yapılması

Maddeler: `10-faz9-ayarlar-yonetisim-akis.md`. Birim ve ünvan listesi artık her açılışta ilk hâline döndürülmüyor; önceden ekrandan pasifleştirilen teftiş ünvanı sunucu yeniden başlayınca geri geliyordu.
- **M-01: MASAK Uyum'da yanıltan davranışlar:** Liste güncelleme düğmesi hiçbir kaynaktan veri almıyordu; kaldırıldı. Liste yükleme M-02'de yapılacak, o zamana kadar liste sayfası boş listeleri kırmızı uyarıyla gösterir ve liste yokken tarama başlamaz. Dört liste sayfası tek bileşende (`YaptirimListesi`). Şüpheli işlem vakası, onu açan işlemin anahtarını (`sourceKey`) taşır. Geliştirme veritabanlarında önceki sürümün yazdığı örnek kişiler durabilir (`masak-1`, `ofac-1`, `un-1`, `eu-1` gibi kimlikler); M-02 yüklemesi bunları listeden çıkarır.
- **D-01 (ödeme hareketi):** Ödeme hareketleri dosyadan yüklenir (`veri-setleri.ts`, `ODEME`). Sözleşmesi sistemde olmayan satır incelemede ve yüklemede reddedilir. IBAN ve alacaklı kimliği şifreli saklanır; IBAN varsa sahipliğinin doğrulanıp doğrulanmadığı zorunludur. Yükleyen kişi şüpheli işlem sonucunu görmez, uyum ekibine kayıt ayrıntısı içermeyen bildirim gider. Şüpheli işlem taraması artık her sabah da çalışır; geç gelen dosyada bir önceki son ödemeden başlar.
- **Ekran adları (kullanıcı isteği, 24.12.2026):** Sayfanın adı, simgesi ve açıklaması yalnızca `frontend/lib/navigation.ts` içinde yazılır. Sol menü, üst çubuk, sayfa sekmeleri, geri bağlantısı ve tarayıcı sekmesi aynı tanımı okur; `PageHeader` kaldırıldı, sayfa kendi adını yazamaz. Kayıt sayfasında alt satıra `useKayitBasligi` ile kaydın numarası ve adı gelir. `ekranlar.spec.ts` tanımsız sayfayı, 60 karakteri geçen ya da abartılı açıklamayı ve aynı adlı iki sayfayı reddeder. Yaptırım listeleri menüde tek başlıkta toplandı, listeler sekme oldu.

## M-02 Yaptırım listeleri ve tarama

- **Listeler:** MASAK, BM, OFAC ve AB listeleri resmî dosyalarından yüklenir; dosyanın hangi liste olduğu içeriğinden anlaşılır. Yüklemeden önce eklenecek, çıkacak ve değişecek kayıtlar gösterilir. Kayıtların onda birinden fazlası çıkacaksa ya da dosya yüklü olandan eskiyse onay istenir. Yarım inmiş dosya kabul edilmez.
- **Listeleri alma yolları:** Ekrandan dosya yükleme; sunucudaki klasör (`YAPTIRIM_KLASORU`, her gece okunur); "Listeleri kaynağından al" ayarı açıksa yayımlandığı adresten indirme. Ayar kapalı gelir, sunucunun internete çıkışı gerekir.
- **Tarama:** Her gece bütün müşteriler; liste yenilenince yalnızca yeni ve değişen kayıtlar; veri yüklenince yalnızca yeni müşteriler taranır. Yanlış bulunan eşleşme, listedeki kimlik bilgisi değişmedikçe yeniden açılmaz.
- **Karşılaştırma:** Kimlik numarası, ad, diğer adlar, farklı çevrim yazımları ve benzer adlar; doğum tarihi puanı artırır ya da düşürür. Rakam ayırt edicidir ("Depo 1" ile "Depo 2" eşleşmez).
- **Gerçek listelerle ölçüm (24.12.2026):** MASAK 2.300, BM 1.008, OFAC 19.635, AB 8.009 kayıt. MASAK tablosundaki 2.301 satırdan biri birebir yinelenendir. 20.000 örnek müşteri yaklaşık 4 saniyede tarandı.
- **Siyasi nüfuz sahibi kişiler:** Eski ekrandaki seçenek aynı yaptırım listelerine baktığı için kaldırıldı. Resmî bir liste yayımlanmadığından bu kontrol, müşteri beyanı ya da satın alınacak bir liste ile yapılabilir; liste alınırsa aynı yükleme altyapısına yeni kaynak olarak eklenir.

## A-10 Elle yazılmış parçaların dökümü (24.12.2026)

238 ekran dosyası tarandı. Merkezi olmayan parçalar ve sayıları:

| Parça | Yer | Dosya |
|---|---|---|
| Elle yazılmış arama metni | 57 | 55 |
| Elle yazılmış filtre alanı | 93 | 45 |
| Elle verilmiş renk | 125 | 10 |
| Ortak başlık yerine elle başlık | 61 | 29 |
| Elle etiket | 13 | 7 |
| Elle tarih biçimi | 11 | 10 |
| Renk geçişi | 8 | 5 |
| Ham düğme, giriş, tablo | 29 | 14 |
| Tarayıcı ipucu | 8 | 8 |

Sıra: arama ve filtreler, renkler, başlık ve etiketler, kalanlar. Sayılar `backend/src/common/merkezilik.spec.ts` ile sınırlanır; test yalnızca azalmaya izin verir.

**1. adım, arama ve filtreler (24.12.2026):** Aranan alanlar ekranda bir kez tanımlanır; kutudaki yazı, arama, filtre adları ve seçenekleri bu tanımdan çıkar (`frontend/lib/alanlar.ts`, `hooks/useListe.ts`, `hooks/useSunucuListesi.ts`). Sunucuda arama `backend/src/common/arama.ts` ile Türkçe büyük ve küçük harfe duyarsızdır. Elle arama metni 57'den 1'e, filtre alanı 93'ten 6'ya indi; kalanlar baştan yazılacak kalite ekranındadır.

**2. adım, renkler (24.12.2026):** Grafik renkleri `frontend/lib/grafik.ts` dosyasından gelir, ekranda grafik rengi seçilmez. Dağılımlar `DagilimListesi`, grafik ipuçları `GrafikIpucu` ile gösterilir. Elle renk 125'ten 53'e indi; kalanlar hızlı onay sayfası (G-11), İç Kontrol raporları, özgeçmiş çıktısı ve hata sayfasıdır.
- Soruşturma raporu ortak PDF şablonundan üretilir. Bildirimde bulunan kişi rapora ve kişi rolleri listesine girmez; eski kayıtta varsa belgeye yazılmaz.
- Ana paneldeki aylık grafikte ayın son günü sayılmıyor, bir bulgu iki ayda birden sayılabiliyordu; düzeltildi. Sonuçlanma ayı doğrulama ya da risk kabulü tarihinden alınır.

## A-08 PDF motoru, ipucu, pencere boyu, modül adı (24.12.2026)
- Ekrandan alınan bütün PDF'ler `frontend/lib/pdf-belgesi.ts` ile çizilir. Hiza kuralı: tutar sağa, uzun metin sola, ötekiler ortaya; başlık kolonuyla aynı hizada. Sığmayan tablo ikinci tabloda sürer, satır ya da kolon atılmaz. Resmî yazı ve özgeçmiş ayrı düzen kullanır. Sunucudaki pdfkit çıktıları aynı kurala henüz bağlanmadı.
- Örneklem PDF'inde kolonları kullanıcı seçer; öneri test sonucu, seçim ölçütü, kayıt no ve tutarı öne alır, boş kolonu dışarıda bırakır.
- Tarayıcı ipucu kalmadı, yenisi de eklenemez (`merkezilik.spec.ts`). İpucu kuralı `Tooltip.tsx` başında yazılı.
- Pencerenin üst kenarı sabittir, açıkken küçülmez. Sekmeli ve adımlı pencerede `sabitYukseklik` verilir.
- Modül adı logonun altında; menü kapalıyken ve telefonda sayfa başlığının üstünde. Sekme adı "Sayfa | Modül | Pharos".

## A-08 Belge motoru: bulgu düzeni ve rapor merkezi
- Bütün PDF ve Word belgeleri sunucuda `backend/src/common/belge` ile çizilir. Bulgu tek biçimde `bulgu()` ile yazılır: başlık şeridinde numara, ad, risk ve durum; altında etiketi solda, metni sağda satırlar. Otuz uzun bulguluk rapor 21 sayfadır; `belge.spec.ts` sayfa sayısını denetler.
- İçindekiler sayfasını motor kendisi ekler: yalnızca kapaklı ve altı sayfadan uzun raporda, bulguların sayfa numarasıyla.
- Raporlar ve Resmî Raporlama ekranları `/audit/reports` altında birleşti. Rapor türlerinin tek listesi `backend/src/audit/rapor/rapor-turleri.ts`; adları `governance-config.types.ts` içindedir.
- Rapor hazırlanırken PDF ve Word birlikte saklanır; sonradan indirilen dosya değişmez.
- Dönem raporları bütün denetimleri kapsadığı için `AUDIT:PERIOD_REPORT` yetkisi ister (Müdür, Gözetim Sorumlusu). Müfettiş yalnızca kendi bilgi notlarını görür.
- Kalite Güvence Raporu başka bir raporun içeriğini basıyordu; T-15 yazılana kadar listeden çıkarıldı.

## İşlem kayıtları, gezinti ve gözetim yetkisi (24.12.2026)

- Reddedilen istekler (403), istek sınırı aşımı (429) ve başarısız girişler `Güvenlik` türüyle kaydedilir. Aynı kişinin aynı uçtaki denemesi beş dakikada bir yazılır; Etik Hat'ta adres ve takip kodu tutulmaz.
- Kayıt bütünlüğü her gece 03.15'te denetlenir, sonuç `log_check` tablosunda durur. Son kontrolde görülen son kaydın özeti mühürlü saklandığı için kayıtların sondan silinmesi de yakalanır.
- Aynı istekte yazılan kayıtlar `request_id` ile bağlanır. `LOG_FILE_DIR` verilirse kayıtlar ayrıca günlük `.jsonl` dosyasına yazılır; veritabanına yazılamayan kayıt da kaybolmaz.
- Excel çıktıları `kitabiIndir` üzerinden iner ve hangi listenin kaç kaydının alındığı işlem kayıtlarına düşer.
- `IndependenceGuard`, adreste ya da gövdede geçen denetim, bulgu ve çalışma kâğıdını kullanıcının görüp göremediğine bakar; göremiyorsa 404 döner.
- Geri düğmesi yalnızca üst çubuktadır (`ustSayfa`, `lib/gezinti.ts`). Listeye dönüldüğünde arama, süzgeç, sıra ve sayfa korunur.
- Gözetim sorumluluğu denetim bazındadır (`gozetimindeki`). Rolü Müfettiş olan kişi gözetim sorumlusu olarak atandığı denetimin kanıt, aksiyon ve kapatma kararlarını verir.

## Dosyadaki sütunların tanınması (24.12.2026)

- Tek yer: `backend/src/common/sutun-tanima.ts`. Yazım farkı ve eş anlamlı sözcük (numarası, no, nu, ID; kontrat, akit; bedel, tutar) kendiliğinden eşleşir. Yazım hatası ya da kısaltma yalnızca önerilir, kullanıcı onaylamadan yüklenmez. İki alana eşit uzaklıktaki ad için öneri yapılmaz.
- Kullanıcı her sütunu elle eşleştirebilir. Seçim `sutun_secimi` tablosunda saklanır ve sonraki dosyada kullanılır; yüklemenin işlem kaydına yazılır.
- Yeni eş ad `veri-setleri.ts` içindeki `esAdlar` alanına, yeni eş anlamlı sözcük `ES_SOZCUKLER` listesine eklenir.
- Dosya birden çok sayfa içerirse başlıkları en iyi uyan sayfa okunur. CSV'de UTF-8, UTF-16 ve Windows-1254 tanınır.
- Teminat kuralı tarihlerden çalışır; şablonda "Tasarrufta Teminat Alındı" sütunu yoktur.

## Kutlamalar (24.12.2026)

- Doğum günü, kıdem yılı ve terfi (`backend/src/profile/kutlama.ts`). Kişiye oturum açınca bir kez pencere açılır; aynı birimdekiler modülün ilk ekranında ve Çalışma Alanım'da görür, "Kutla" ile kendi yazdığı mesajı gönderir.
- Doğum gününü kişi kendisi girer; yalnızca ay ve gün tutulur, yaş hesaplanmaz, işlem kaydında değeri görünmez. Kişi kutlamalarını ekibine kapatabilir.
- Doğum günü ve kıdem yılı o gün ve izleyen üç gün, terfi bir hafta gösterilir. Kurum Bilgileri'nden tamamen kapatılabilir.

## Dayanak Bul (24.12.2026)

- Bulgu detayındaki "Mevzuat ve Risk Analizi" kaldırıldı: risk seviyesini kelimeden tahmin ediyor, koda gömülü kanun cümlelerini sonuç gibi gösteriyordu.
- Yerine bulgu penceresinde Kriter alanının yanında "Dayanak Bul" var. Bilgi Bankası'ndaki mevzuat ve birim prosedürlerinde madde madde arar, seçilen maddeyi kaynağıyla ekler. Teftiş Kurulu belgeleri, raporlar ve şablonlar aranmaz.
- Bulgu kanıtları artık hiçbir arama belleğine alınmaz; önceki kod, bulgu ayrıca gizli işaretlenmedikçe kanıtı bütün denetim ve iç kontrol kullanıcılarının arayabildiği belleğe gönderiyordu.
- Metni olmayan (taranmış) PDF'ler aranamaz, pencerede adlarıyla yazılır; bunun için D-05 (OCR) beklenir.
- Modül adları kurumdaki adlarıyla: Teftiş Kurulu, İç Kontrol ve Uyum, Risk Yönetimi, MASAK Uyum. Tek kaynak `frontend/lib/navigation.ts`.

## Kayıt numaraları (24.12.2026)

- Bütün numaralar `backend/src/common/numara` servisinden alınır (`numaralar.sonraki('BULGU', { onek })`). Yeni bir kayıt türü `NUMARA_TURLERI` listesine eklenir; ayar ekranı, sıra ve benzersizlik oradan çalışır.
- Sıra `numara_sayaci` tablosunda tür ve yıl bazında tutulur: silinen kaydın numarası yeniden verilmez, aynı anda açılan kayıtlar çakışmaz.
- Kısaltma, biçim ve hane sayısı Ayarlar > Kayıt Numaraları'ndan değişir. Her modülün satırını kendi yöneticisi ya da sistem yöneticisi düzenler. Eski kayıtların numarası değişmez.
- Eski ayar ekranındaki rapor kodları denetim numaralarını etkilemiyordu; kodda başka bir liste vardı. Yeni denetimlerde kurumun tanımlı kısaltmaları kullanılır: bilgi teknolojileri BİS (önceden BT), takip İZL (önceden TAK).
- İç Kontrol raporunun numarası tarayıcıda değil sunucuda verilir.

## Kurum Bilgileri ve Denetim Kuralları

- Ayarlar iki kapsama ayrıldı (`common/parametre-farki.ts`): KURUM ve DENETIM. Her kapsamın sürüm numarası ayrıdır; bir kapsamın onayı ya da geri dönüşü ötekinin değerlerine dokunmaz.
- Denetim kurallarında başka yayımlama yetkilisi varsa değişiklik onun onayıyla, yoksa doğrudan yürürlüğe girer. Gerekçe zorunludur; hazırlayan kendi değişikliğini onaylayamaz.
- Bulgu süreleri, şube üst sınırı, kabul edilen pay, uzatma ve yıl sonu dönemi tek kaynaktan okunur: sunucuda `audit/bulgu-suresi.ts`, ekranda `lib/bulgu-suresi.ts`; ikisinin aynı sonucu verdiğini test denetler. Değerler değişmedi, yalnızca koddan ayara taşındı.
- Kayıt Numaraları'nda kişi yalnızca kendi modülünün satırlarını görür.
- En az örneklem sayıları örnekleme ekranında, Kontrol Sıklığı seçilince uygulanır. Denetim sıklığı ve kalite aralıklarının hesaba bağlanması T-07 ve T-15 maddelerindedir.
- `platform-shell.css` kaldırıldı; stiller `globals.css` ve `dark-mode.css` içindedir. Kart kendi altına boşluk koymaz, aralığı bulunduğu yer verir.

## Tarih, saat ve çalışma kâğıdı

- Kişinin sistemde yaptığı iş (hazırlama, onay, karar, yükleme, tebliğ) tarih ve saatle; termin, dönem, karar ve test tarihi yalnızca tarihle yazılır. Sunucuda tek yazım `common/tarih.ts` içindedir ve Türkiye saatini kullanır; başka yerde tarih yazılmadığını test denetler.
- Test adımı yapılan çalışmayı, sonucu, kanıtı, bulguyu ve onayı zaten tutar; müfettiş aynı bilgiyi ikinci kez yazmaz. Çalışma kâğıdının PDF ve Word hali adımdan üretilir. Program sekmesindeki "Çalışma Kâğıtları" sonucu girilmiş bütün adımları tek dosyada verir.
- Dosya olarak yüklenen çalışma kâğıdına onay sayfası üretilir: künye, hazırlayan, gözden geçiren, onaylayan, revizyon notları ve sürümler. Onaylanmamış belge TASLAK filigranı taşır.
- Durum renkleri belgede ve ekranda aynı listeden gelir (`common/belge/durumlar.ts`, `lib/anlam.ts`); ayrılırlarsa test durur.

## M-03, M-04, M-05: Şüpheli işlem vakası ve bildirim dosyası (25.12.2026)

- **Kod:** `backend/src/sanction/vaka/` (akış `vaka-akisi.ts`, form tanımı ve denetimi `bildirim-formu.ts`, MASAK kodları `masak-kodlari.ts`, senaryolar `senaryolar.ts`); ekranlar `frontend/app/sanction/cases`, `frontend/components/sanction/vaka`.
- **Yetki:** Vakayı yalnızca "inceleme" (`SANCTION:CASE_WORK`) ya da "karar" (`SANCTION:CASE_DECIDE`) yetkisi olan görür. Yaptırım ekranlarını görme yetkisi, müdürlük ya da sistem yöneticiliği yetmez. İşlem kayıtlarında da vakalar bu iki yetkiye açıktır, değerler gizli yazılır.
- **Karar ayrılığı:** Öneren kişi karar veremez; kurumda başka karar yetkilisi yoksa verebilir ve kayda geçer.
- **Form:** Bölümler ve alanlar sunucudaki tanımdan çizilir. MASAK formu değişirse yalnızca `bildirim-formu.ts` ve `masak-kodlari.ts` değişir.
- **Gönderim:** Bildirim MASAK.Online'dan elle yapılır; Pharos dosyayı hazırlar, denetler, tarih, kayıt numarası ve alındıyı saklar. Bildirim kaydedilince PDF nüshası dondurulur.
- **Numara:** Vaka numarası VKA ile başlar; vaka bildirilmeden de kapanabildiği için ŞİB kısaltması kullanılmadı.
- **Deneme hesabı:** `npm run demo:roller`, uyum uzmanı rolündeki `uyum_uzmani` hesabını ekler.

## Örnekleme (25.12.2026)

- **Akış:** Tek pencere (kayıtlar, filtre, yöntem, büyüklük), ardından ayrıntı sayfası (`/audit/sampling/[id]`). Seçilen her kayıt Uygun, Aykırı ya da İncelenemedi olarak işaretlenir; sonuç bütün kayıtlar incelenince hesaplanır.
- **Yöntem açıklamaları:** `sampling/yontemler.ts` ile `frontend/lib/sampling-yontemleri.ts` aynıdır, test denetler. Ekran, PDF ve Excel aynı metni yazar.
- **Sonuç:** `sampling/orneklem-sonucu.ts` tek cümle, hesap satırları ve öneri üretir. Parasal Birim yönteminde hata TL olarak hesaplanır. Küme, Yargısal ve yalnız aykırı kayıtlardan yapılan seçimler evrene genellenmez. İncelenemeyen kayıt aykırı sayılır.
- **Sistemdeki kayıtlar:** Kural taraması kayıtların tamamına uygulanır, sayıları örneklemden ayrı yazılır. Taramanın bulduğu sonuç müfettişe öneri olarak gelir, kaydedilene kadar kayıt incelenmiş sayılmaz. Aykırı çıkan kaydı uygun işaretlemek açıklama ister.
- **Yetki:** Denetimde görevli olmayan kişi örneklem oluşturamaz, kayıt inceleyemez; göremediği denetimin örneklemi sayılara da girmez.
- **Kanaat:** Hesaplanan sonuçtan farklı kanaat en az 20 karakter gerekçe ister.
- **Mevzuat kuralları:** `savings-finance-rules.ts` metinleri yeniden yazıldı, sınır değerleri değişmedi. Kural seçilince bulgunun başlığı, kriteri, etkisi ve önerisi dolar; tespit ve kök neden boş kalır, çünkü bunlar inceleme yapılmadan yazılamaz.

## Kullanıcılar, roller ve yetki talepleri (25.12.2026)

- **Ekranlar:** `/settings/users`, `/settings/roles`, `/settings/access-requests`. Sunucu tarafı `backend/src/admin`.
- **Onay:** Yetki veren her değişiklik, yetkinin ait olduğu modülde `ROLE_APPROVE` yetkisi olan kişinin onayına gider; birden çok modülü ilgilendiriyorsa hepsi onaylar. Yalnızca yetki kaldıran değişiklik hemen uygulanır. Onaylayabilecek ikinci kişi yoksa değişiklik uygulanır ve bu durum işlem kaydına yazılır.
- **Hesap devralma:** Modül yetkisi olan birinin şifresini sıfırlamak ya da kullanıcı adını değiştirmek de onay ister. Geçici şifreyi onaylayan kişi görür.
- **Kendi hesabı:** Kimse kendi rolünü, taşıdığı rolün yetkilerini ya da kendi şifresini yönetici ekranından değiştiremez. Son rol yöneticisinin yetkisi kaldırılamaz.
- **Görev ayrılığı:** Teftiş Kurulu ile öteki iç sistem görevleri aynı kişide birleşirse uyarı çıkar, işlem engellenmez.
- **Yerel hesap:** Geçici şifre bir kez gösterilir, 72 saat geçerlidir, ilk girişte değiştirilir (en az 12 karakter).
- **Tablo genişliği:** `grow` verilen sütun kalan yeri alır; öteki sütunlar kendi `width` değerini korur.

## İş devri (25.12.2026)

- **Ekran:** Ekip listesinde "İşleri Devret". Kişi pasife alınınca açık işi varsa pencere kendiliğinden açılır; yöneticiye giden bildirim aynı pencereyi açar (`/{modül}/staff?devir={kişi}`). Birimlerde çalışan ve ekipte görünmeyen kişinin işi de buradan devredilir.
- **Sunucu:** `backend/src/devir`. Yeni bir iş türü eklenince `turler` tablosuna ve `ekip/acik-isler.ts` sayımına eklenir.
- **Kural:** Denetimde bağımsızlık kuralı aranır; gözetim sorumlusu aynı denetimin çalışmasını, ekipteki kişi aynı denetimin gözetimini devralamaz. Sonucu onaya gitmiş test adımı hazırlayanın üzerinde kalır. Birimin sorumluluğu aynı birimdeki birine geçer. Etik bildirimi yalnızca atama yetkisi olan devreder.
- **Sonuç:** Devredilemeyen iş yerinde kalır, nedeni kaydın altında yazar.

## İş akışları (26.12.2026)

- **Ekran:** `/settings/workflows`. Her modülün yöneticisi yalnızca kendi modülünün akışlarını görür. Sunucu tarafı `backend/src/common/akis-ayari`.
- **Yeni akış eklemek:** `akisKur` çağrısına tanım verilir, servis açılışta `akisBagla` ile kaydını bağlar ve her durum değişikliğinden sonra `akisIlerledi` çağırır. Ek onay alabilen işlemin tablosuna `ekOnay` yazılır. Akışın kodu `AKIS_KODLARI` listesine eklenir.
- **Sürüm:** Kayıt, açıldığı gün yürürlükte olan kurallarla ilerler. "Devam eden kayıtlar da" seçilen sürüm eski kayıtlara da uygulanır; takılan kayıt da bu yolla açılır.
- **Onay:** Değişikliği hazırlayandan başka bir yetkili onaylar. Yetki tek kişideyse değişiklik hemen yürürlüğe girer.
- **Ek onay:** Kaydı hazırlayan veremez, veren kişi asıl işlemi yapamaz. Kayıt durum değiştirince ya da iade edilince önceki ek onaylar geçersiz olur. Ayrı kişi sayısı yetmiyorsa kural kaydedilmez. Akışta görevli rol pasife alınmaz ve silinmez.
- **Not:** Zorunluluk yalnızca sıkılaştırılır.
- **Hatırlatma:** Hafta içi 08.45'te çalışır. Süre iş günüdür; bildirim, sıradaki işlemi yapabilecek kişilere gider ve aynı aralıkla yinelenir.
- **Uçlardaki yetki:** `workflow` uçları modülün görüntüleme yetkisini ister; hangi işlemi kimin yapacağına akış tablosu karar verir.

## Listeler (26.12.2026)

- **Ekran:** `/settings/lists`. Her modülün yöneticisi kendi listelerini, sistem yöneticisi hepsini görür (`common/ayar-sahibi.ts`; kayıt numaraları da aynı kuralı kullanır). Sunucu tarafı `backend/src/common/listeler`.
- **Yeni liste eklemek:** `LISTELER` tablosuna adı, modülü, varsayılanları ve hangi kayıtlarda geçtiği yazılır. Ekran, sayım, ad değişikliği ve eşleştirme bu tablodan çalışır. Gelen değer `@Listeden` ya da `listedeOlmali` ile denetlenir; ekranda `useSecenekler` kullanılır.
- **Sistemdeki etkisi:** Kod seçeneğin adına değil özelliğine bakar (örnek: `SUBE`, `SORUSTURMA`, `YILLIK`). Ad değişince davranış bozulmaz.
- **Ad değişikliği:** Kayıtlarda da değişir. İmzalı belgelerin içeriği değişmez. Denetim türünde kısaltma ve numara sırası yeni ada geçer.
- **Silme:** Kayıtta geçen seçenek silinmez, pasife alınır. Listede en az bir etkin seçenek kalır.
- **Şube bulgusu:** Şube süreleri birimin adına değil, organizasyon yapısındaki türüne ve denetim türüne göre uygulanır.
- **Uç yetkisi:** Uca konan `@OturumYeterli` ya da `@RequirePermissions`, sınıfa konan kuralın önüne geçer.

## E-postalar (26.12.2026)

- **Ekran:** `/settings/emails` (Metinler, Gönderilenler, Bağlantı). Her modülün yöneticisi kendi metinlerini düzenler. Sunucu tarafı `backend/src/eposta`.
- **Göndermek:** `epostaEkle(db, metinKodu, {...})` e-postayı kuyruğa yazar; işi yapan veritabanı işleminin içinde çağrılır, iş geri alınırsa e-posta da çıkmaz. Dakikada bir çalışan görev gönderir, geçici hatada aralıkları artırarak yeniden dener.
- **Yeni metin eklemek:** `sablonlar.ts` içindeki `METINLER` tablosuna adı, modülü, alanları ve varsayılan metni yazılır. Ekran ve denetimler bu tablodan çalışır.
- **Alıcılar:** Birimin adresi, sorumlusu (izindeyse vekili de) ve bilgi adresleri organizasyon kartından gelir. Kurum dışı adrese yalnızca etik bildirim sahibine yanıt gider.
- **Kişisel bildirimler:** `warning` ve `error` türündeki bildirim iş bekler; iki dakika içinde okunmazsa e-postayla da gider. Kişi bunu Bilgilerim'den kapatabilir. Etik ve MASAK bildirimlerinde yalnızca başlık ve bağlantı yazılır.
- **Bulgu takibi:** `audit/bulgu-takibi.service.ts`, her sabah 08.00. Hatırlatma günleri ve gecikme kademeleri Denetim Kuralları'ndan okunur. Tatilde e-posta çıkmaz, kaçan gün sonraki iş günü tamamlanır; aynı adım iki kez gönderilmez.
- **Toplantı:** Davet takvim kaydıyla gider. Tarih, yer ya da davetli değişince aynı kayıt güncellenir, iptalde takvimden kalkar.
- **Etik Hat:** Gelen e-posta bildirim açar; bildirim sahibinin yanıtı aynı bildirime bağlanır, otomatik yanıtlar alınmaz.

## Denetim evreni (26.12.2026, T-07 ve T-11)

- Kod: `backend/src/audit/evren/` (hesap, akış, servis, uçlar), `frontend/components/audit/evren/`, `frontend/lib/evren*.ts`.
- Risk puanı saklanmaz, istendiğinde kayıtlardan hesaplanır. Dökümdeki satırların toplamı puana eşittir. Ağırlık, eşik ve tavanlar Denetim Kuralları > Risk ve Denetim Sıklığı'ndadır.
- Altı ölçüt vardır; her seviyenin yazılı karşılığı `DegerlendirmePenceresi.tsx` içindedir. Suistimale Açıklık ayrı bir ölçüttür. Son bir yılda değişenler tek tek işaretlenir.
- Etik bildirimler, MASAK vakaları ve gizli denetimler puana girmez: puandaki artış, birim hakkında bildirim olduğunu belli ederdi.
- Danışmanlık, takip ve soruşturma "son denetim" sayılmaz.
- Eski kayıtların seviyesi korunur; birim yeniden değerlendirilene kadar "değerlendirme bekliyor" görünür.
- Süreç kontrolleri İç Kontrol envanterine bağlanabilir. Bağlı kontrolün bilgisi İç Kontrol'den okunur, burada değiştirilmez.

## Suistimal ve gelir kaybı kuralları (26.12.2026)

- `backend/src/audit/suistimal-kurallari.ts` dokuz kural içerir (TFS-RSK-01..09); denetimleri `sampling/rules/kural-motoru.ts` içindedir. Mevzuat kurallarından ayrı tutulur: işaretlenen kayıt aykırı değil, incelenecek kayıttır.
- Örneklemde kural seçilmezse yalnızca mevzuat kuralları uygulanır; böylece eski örneklemler aynı sonucu verir. `BUTUN_SUISTIMAL` seçilirse dokuz kural birlikte uygulanır.
- Kullanıcı onayı bekleyen eşikler: ücretin tahsili için 180 gün, benzer sözleşmelerden sapma %25 (en az 20 benzer sözleşme varsa), teslimattan sonra ilk taksit için 90 gün.
- Hazır kontroller (`control/kontrol-kutuphanesi.ts`) aynı bakışla yazıldı: TFS-01 artık süresi geçen ücret iadelerini inceler; TFS-11..15 eklendi.

## Telefon görünümü

- Tablolar 640 pikselin altında karta dönüşür (`data-kart`). Kartın başlığı ilk iki sütundaki addır; ad daha sağdaysa sütuna `baslik: true` verilir. Boş alan gizlenir, tek düğme kodun yanında durur.
- Kayıt sayfalarının kartı `.kayit-karti`, sayı kartları `StatCard`, sekmeler `SegmentedTabs` ile çizilir; ölçü bu bileşenlerde değişir.
- Ekran ekran telefon kontrolü bütün modüller bittikten sonra yapılacak.
