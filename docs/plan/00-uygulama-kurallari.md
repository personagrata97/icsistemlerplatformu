# 00 — Uygulama Kuralları

Bu dosyadaki kurallar planın her maddesi için geçerlidir. Bir plan maddesi bu kurallardan biriyle çelişirse **bu dosya geçerlidir**.

## 1. Genel davranış kuralları

1. Yalnızca plan maddesinde yazanı yap. Maddede yazmayan bir dosyaya, fonksiyona ya da metne dokunma.
2. "Daha iyi olur" diye ek özellik, ek ekran, ek alan, ek kütüphane ekleme.
3. Bir maddeyi uygularken plan maddesinde yazmayan bir sorunla karşılaşırsan düzeltme; `docs/plan/uygulama-notlari.md` dosyasına (yoksa oluştur) şu biçimde yaz ve devam et:
   `- [Madde kimliği] dosya:satır — gördüğün sorun — neden düzeltmedin (plan dışı)`
4. Bir adım uygulanamıyorsa (dosya yok, sembol yok, test geçmiyor) **tahminle devam etme**. Maddeyi `uygulama-notlari.md` dosyasına "UYGULANAMADI" başlığıyla, nedeniyle birlikte yaz ve bir sonraki maddeye geç.
5. Mevzuata dayanan hiçbir değeri (oran, süre, eşik, tutar, madde numarası, yükümlülük metni) değiştirme. Bu değerler yalnızca `13-mevzuat-sorulari.md` dosyasında "CEVAP" satırı dolu olan maddeler için ve oradaki cevaba göre değiştirilir.
6. Doğru çalışan kodu "temizlik" adına yeniden yazma. Silme işlemi yalnızca maddede açıkça "sil" dendiğinde yapılır.
7. Her madde ayrı bir git kaydı (commit) olur. Kayıt mesajı: `[Madde kimliği] Kısa Türkçe açıklama` (örnek: `[G-01] Sistem yöneticisi yetki atlaması kaldırıldı`).
8. Bir maddenin kabul ölçütlerinden biri sağlanmıyorsa madde bitmiş sayılmaz; bir sonraki maddeye geçilmez (madde 4 hariç).

## 2. Her maddeden sonra çalıştırılacak denetimler

Aşağıdaki komutların hepsi hatasız bitmeden madde tamamlanmış sayılmaz:

```bash
cd backend && npx tsc --noEmit
cd backend && npx jest
cd frontend && npx tsc --noEmit
cd frontend && npx next build
```

Veritabanı şeması değiştiyse ek olarak:

```bash
cd backend && npx prisma validate && npx prisma migrate dev --name <madde-kimligi-kucuk-harf>
```

Bir test, maddenin doğrudan sonucu olarak beklenen davranışı değiştiği için kırılıyorsa test, maddedeki yeni davranışa göre güncellenir. Testi silmek, atlamak (`skip`) ya da beklenen değeri anlamsız hale getirmek yasaktır.

## 3. Metin ve dil kuralları

1. Arayüzde, bildirimde, e-postada, PDF/Word/Excel çıktısında ve hata mesajında görünen her metin Türkçedir.
2. TDK'nın güncel yazım kuralları esastır:
   - Kurum türü kısaltması genel metinde **AŞ** yazılır (A.Ş. değil). Kurumun tescilli ünvanı ise Ayarlar'daki kurum kimliğinden okunur; kod içine kurum adı yazılmaz.
   - **ünvan** yazılır ("unvan" değil; TDK 2023).
   - **kâğıt** (çalışma kâğıdı), **hâlihazırda** gibi düzeltme işaretli yazımlar korunur.
3. Sayı biçimi: ondalık ayırıcı virgül, binlik ayırıcı nokta (`1.234.567,89`). Yüzde işareti sayıdan önce yazılır (`%12,5`). Para birimi sayının sonunda `₺` ya da `TL` (tüm sistemde tek biçim: `TL`).
4. Tarih biçimi: `GG.AA.YYYY`, tarih-saat biçimi `GG.AA.YYYY SS:DD`. Ekranda ISO biçimi (`2026-12-18`) görünmez.
5. Sistem metinlerinde standart ya da kurum atfı bulunmaz: "IIA", "GIAS", "Global Internal Audit Standards", "ISO", "QAIP", "SOX", "Standart 1100", "Standard 9.5" gibi ifadeler kaldırılır. (COSO bileşen ve ilke numaraları iç kontrol kayıtlarında **veri alanı** olarak kalır; sayfa başlığı ve açıklama metinlerinde "COSO 2013" yazmaz.)
6. Abartılı ve yapay ifadeler kullanılmaz. Yasak kelime ve kalıplar: "akıllı", "elit", "kusursuz", "devrim", "yapay zekâ destekli" (yapay zekâ özelliği değilse), "God Mode", "canlı" (gerçek zamanlı değilse), "tertemiz", ünlem işareti (hata uyarıları dahil).
7. Başarı bildirimleri yalnızca kullanıcının başlattığı bir kaydetme/gönderme işleminden sonra gösterilir. Sayfa açılışında "Veriler başarıyla yüklendi" gibi bildirim gösterilmez.
8. Konsol (`console.*`) ve sunucu günlüğü (logger) metinleri kullanıcıya görünmediği için bu kuralın dışındadır; ancak kullanıcıya dönen hata mesajları (`throw new ...Exception('...')`) Türkçe olmak zorundadır.

### 3.1 Terim sözlüğü (bağlayıcı)

Soldaki ifade arayüz ve çıktı metinlerinde görüldüğü her yerde sağdakiyle değiştirilir. Kod içi değişken adları, veritabanı alan adları ve API yolları bu tablonun dışındadır.

| Kaldırılacak | Yerine yazılacak |
|---|---|
| Pharos Audit / Pharos Control / Pharos Risk / Pharos Sanction / Pharos Admin | Teftiş / İç Kontrol / Risk Yönetimi / MASAK Uyum / Ayarlar |
| Dashboard, Cockpit, Overview | Panel (sayfa başlığında modül adıyla: "Teftiş Paneli") |
| CAE, CAE Onayı Bekliyor | Teftiş Kurulu Başkanı ünvanı Ayarlar'dan okunur; durum adı: "Kurul Başkanı Onayında" |
| KPI (risk modülünde) | Risk Göstergesi |
| KRI | Risk Göstergesi |
| KCI | Kontrol Göstergesi |
| RCSA | Birim Öz Değerlendirmesi |
| ToD / Test of Design | Tasarım Etkinliği Testi |
| ToE / Test of Effectiveness | İşleyiş Etkinliği Testi |
| CPE, Eğitim & CPE, Mesleki Eğitim (CPE) | Mesleki Gelişim Eğitimi, eğitim saati için "Eğitim Saati" |
| QAIP | Kalite Güvence ve Geliştirme Programı |
| SLA, SLA Aşımı, SLA Kritik | Yanıt Süresi, Süre Aşımı, Süresi Yaklaşan |
| Timesheet, Zaman Çizelgesi (Timesheet) | Zaman Çizelgesi |
| Whitelist, Beyaz Liste (Whitelist) | Beyaz Liste |
| Blacklist | Kara Liste |
| KYC/AML Skoru | Müşteri Risk Puanı |
| EDD | **13-mevzuat-sorulari.md MS-12 cevabına göre** (önerilen: "Sıkılaştırılmış Tedbirler") |
| PEP | **13-mevzuat-sorulari.md MS-12 cevabına göre** (önerilen: "Siyasi Nüfuz Sahibi Kişi") |
| SDN ID | OFAC Kayıt Numarası |
| US Treasury XML / EU Financial Sanctions XML / UN Security Council XML | ABD Hazine Bakanlığı listesi / AB konsolide listesi / BM Güvenlik Konseyi listesi |
| ISO Hafta | Hafta No |
| Approved / Rejected / Pending / Draft (durum olarak görünüyorsa) | Onaylandı / Reddedildi / Bekliyor / Taslak |
| GREEN / YELLOW / RED (ekranda görünüyorsa) | Normal / Uyarı / Limit Aşımı |
| Unvan (u ile) | Ünvan |
| A.Ş. | AŞ |
| Çalışma kağıdı | Çalışma kâğıdı |
| BKS (iç kontrol kadro sekmesinde) | Kaldırılır; sekme adı "Kadro" |
| Denetçi Kadrosu (iç kontrol ve risk modüllerinde) | Kadro |
| Senkronize Et | Listeyi Güncelle |
| Detay İncele | İncele |

## 4. Kod kuralları

1. Arayüzde yalnızca `frontend/components/ui/` altındaki ortak bileşenler kullanılır. Aynı işi yapan yeni bileşen yazılmaz.
2. Sayı, para, yüzde ve tarih gösterimi yalnızca şu bileşen ve fonksiyonlarla yapılır: `MoneyText`, `PercentText`, `DateDisplay`, `lib/format-utils.ts` içindeki `formatDate`, `formatDateTime` ve Faz 2'de eklenecek `formatNumber`, `formatMoney`, `formatPercent`. Kodda `toFixed(`, `toLocaleString(`, `toLocaleDateString(`, `toISOString().split(` ile ekrana metin üretilmez.
3. Backend'e istek yalnızca `frontend/lib/api-client.ts` üzerinden yapılır (Faz 2 `A-02`). Sayfa ve bileşenlerde doğrudan `fetch(` yazılmaz.
4. Rol kodu karşılaştırması (`roles.includes('...')`, `role === '...'`) yazılmaz. Yetki kontrolü yalnızca yetki koduyla yapılır (Faz 1 `G-05`).
5. Durum değerleri metin olarak yazılmaz; Faz 2 `A-01` ile oluşturulan durum sözlüğündeki sabitler kullanılır.
6. Her yeni ya da değiştirilen backend ucunda (`@Post`, `@Put`, `@Patch`) gövde, `class-validator` dekoratörlü bir DTO sınıfıyla alınır. `@Body() data: any` yazılmaz.
7. Kurum adı, birim adı, ünvan, kişi adı, e-posta, alan adı (domain) kod içine yazılmaz.
8. Yeni veritabanı alanları MS SQL uyumlu tanımlanır (bkz. `12-faz11-temizlik-mssql.md` bölüm "Şema yazım kuralları").

## 5. Kişisel veri ve gizlilik kuralları

1. Repoya gerçek kişi adı, TC kimlik numarası, telefon, e-posta, müşteri verisi konmaz. Örnek veride yalnızca açıkça uydurma veri kullanılır (ör. "Örnek Müşteri 1", TCKN `11111111110`).
2. Etik bildirimlerine ait hiçbir içerik (metin, ek, bildirimci bilgisi) sunucu günlüğüne, iz kaydının `details` alanına ya da bildirim metnine yazılmaz.
3. Şifre, anahtar, token gibi gizli değerler koda, `.env.example` dosyasına ya da günlüğe yazılmaz.

## 6. Bitti sayılma ölçütü (her madde için)

- Maddenin tüm "Kabul ölçütü" satırları sağlanmış olmalı.
- Bölüm 2'deki denetimler hatasız bitmiş olmalı.
- Değiştirilen her ekran tarayıcıda açılmış, konsolda kırmızı hata olmadığı görülmüş olmalı.
- `01-envanter.md` dosyasında maddenin bağlı olduğu dosyaların "Durum" sütunu güncellenmiş olmalı.

## Teslim öncesi uzman denetimi (kullanıcı kararı, 24.12.2026)

Bütün fazlar bittikten sonra sistem aşağıdaki her gözle baştan ayrı ayrı denetlenir. Her denetimin sonucu dosyaya yazılır: neye bakıldı, ne bulundu, ne düzeltildi, ne kaldı. Bulgu düzeltilince aynı hata bütün sistemde aranır ve o denetim yeniden yapılır.

| Göz | Neye bakar |
|---|---|
| Siber güvenlik uzmanı | Yetki atlama, başka birimin kaydına erişim, dosya yükleme, oturum, gizli bilgi, bağımlılık açıkları, sunucu ayarları |
| Yazılımcı | Ölü ve mükerrer kod, eş zamanlı işlem, yarım kalan kayıt, büyük veri, kurulum ve geri dönüş |
| Arayüz uzmanı | Tek tasarım, klavye ve ekran okuyucu, 1280-1440-1920 genişlik, mobil, koyu görünüm, boş ve hatalı durum |
| Eğitimci | Sistemi ilk kez gören kişi yardım almadan işini bitirebiliyor mu, metinler anlaşılıyor mu |
| TFŞ sektör uzmanı | Tasarruf planı, tahsisat, cayma, fesih, organizasyon ücreti ve gösterge hesapları |
| Bankacılık uzmanı | Aynı yapının bankaya uyarlanması; eksik kalan süreç ve oranlar |
| İç denetçi | Plan, program, çalışma kâğıdı, bulgu, rapor, izleme, kalite; bağımsızlık |
| İç kontrolcü | Kontrol tanımı, test, eksiklik, öz değerlendirme, görev ayrılığı |
| Uyum görevlisi | Liste tarama, müşteri incelemesi, ŞİB, gizlilik, süreler |
| Risk yöneticisi | Veri doğruluğu, limit, uyarı, senaryo, rapor; elle hesapla karşılaştırma |

Kalan her risk nedeni ve önlemiyle teslim belgesine yazılır; gizlenen eksik kalmaz.

### Sızma testi ve rakip ölçütü (kullanıcı kararı, 24.12.2026)

- Sistem teslime hazır olunca sızma testi platformun kendi deneme kurulumunda yapılır: oturum, yetki atlama, başka kaydın numarasıyla erişim, enjeksiyon, dosya yükleme, istek sahteciliği, hız sınırı, etik kanalının dış yüzü, sunucu ayarları. Bulunan her açık kapatılır ve test yinelenir.
- Rakip karşılaştırması her modül için ayrı yapılır; Teftiş karşılaştırmasında Ideagen Internal Audit (eski adıyla Pentana) da yer alır. Ölçü denk olmak değil, önde olmaktır. "Öndeyiz" denen her madde ekranda gösterilir.
- Boş veritabanından, yalnızca ekranlar kullanılarak bir şirket kurulur; bulgu tebliği ve açılış toplantısı baştan sona denenir.
- Her menü, sayfa ve düğme için sorulur: Kim kullanır, neden burada, aynısı başka yerde var mı?
