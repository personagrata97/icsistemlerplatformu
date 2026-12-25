# Faz 10 — Veri girişi, dış sistemler ve belge okuma

**İlke:** Veri nereden gelirse gelsin aynı kapıdan girer, aynı kontrollerden geçer. Kaynak değişince modüllerin kodu değişmez. Bağlantıyı kurumun IT'si kurar; bağlantı tanımı, alan eşlemesi ve saat Ayarlar'dan yapılır.

## Bugünkü durum (kod okunarak çıkarıldı)

| Konu | Durum | Yer |
|---|---|---|
| Dosyadan yükleme | Var. Sütun adı eşleme, satır kontrolü, aynı dosyada kayıt çoğalmaması. Yalnızca sözleşme, likidite ve bilanço | `veri-yukleme.service.ts`, `veri-setleri.ts` |
| Ödeme hareketi, müşteri, organizasyon seti | Yok | — |
| Veritabanı, CRM, Qlik Sense bağlantısı | Yok | — |
| Servis hesabı | Yok | — |
| Belge okuma | Yalnızca metin içeren PDF ve Word. Taranmış belge okunmuyor | `pharos.service.ts`, `governance-config.service.ts` |

## Hangi kaynak ne için

| Kaynak | Görevi | Neden |
|---|---|---|
| Kurumun veritabanı ya da veri ambarı | Asıl kaynak | Sözleşme ve ödemenin doğru kaydı burada. IT yalnızca okunabilen görünümler hazırlar; Pharos ana tablolara dokunmaz |
| CRM | Müşteri ve iletişim bilgisi, veritabanında yoksa | Aynı bilgi iki yerden alınmaz; alanın sahibi olan sistem baştan seçilir |
| Qlik Sense | Pharos'tan veri okur | Qlik raporlama aracıdır, oradaki sayı başka yerden hesaplanmıştır. Kaynak yapılırsa farkın nedeni bulunamaz |
| Dosya | İlk kurulum, bağlantısı olmayan veri ve yedek yol | Bağlantı kesilince iş durmaz |

## D-01 — Veri setleri
- **Öncelik:** KRİTİK
- Müşteri (uyruk dahil), sözleşme, sözleşme devri, ödeme hareketi (kanal ve yatıran kişi dahil), teslimat, likidite, bilanço, organizasyon ve personel. Her setin alanları, zorunlulukları, anahtarı ve kontrolleri tek dosyada tanımlanır. IT kılavuzu ve Excel şablonu bu tanımdan üretilir.
- **Kabul ölçütü:** Ödeme hareketi yüklendikten sonra ödeme senaryoları gerçek kayıtla vaka üretir.

## D-02 — Bağlayıcılar
- **Öncelik:** YÜKSEK
- MS SQL, REST servisi ve paylaşılan klasördeki dosya için bağlayıcı. Üçü de D-01'deki kapıya kayıt verir.
- Bağlantı salt okunur hesapla kurulur. Parola ekranda gösterilmez, sunucuda şifreli tutulur. Bağlantı adresi izinli sunucular listesinden seçilir; ekrandan serbest SQL çalıştırılamaz.

## D-03 — Aktarımın güvenilirliği
- **Öncelik:** KRİTİK
- Gece çalışan aktarım, değişen kayıtları alır; haftada bir tam karşılaştırma yapılır.
- Her aktarımda kaynaktaki kayıt sayısı ve tutar toplamı Pharos'takiyle karşılaştırılır. Fark varsa göstergeler yenilenmez, son sağlam veri kullanılır ve ilgililere haber verilir.
- Reddedilen satır nedeniyle listelenir. Risk ve MASAK ekranlarında verinin tarihi görünür.
- **Kabul ölçütü:** Bağlantı aktarımın ortasında kesilir; yarım veri yazılmaz, sonraki çalışma tamamlar.

## D-04 — Qlik Sense'e veri verme
- **Öncelik:** ORTA
- Yalnızca okunabilen raporlama görünümleri: denetim planı, bulgu, aksiyon, kontrol, risk göstergesi. Ayrı hesap kullanılır. ŞİB, etik bildirim, kişisel veri ve işlem kayıtları verilmez.

## D-05 — Belge okuma
- **Öncelik:** YÜKSEK
- **Nerede çalışır:** Kurumun kendi sunucusunda. Belge kurum dışına gönderilmez.
- **Akış:** Belge yüklenir, virüs ve tür kontrolünden geçer. İçinde metin varsa doğrudan okunur; taranmışsa görüntü düzeltilip metne çevrilir. Belgenin türü önerilir, alanları çıkarılır. Ekranda solda belge, sağda alanlar görünür; alan seçilince belgedeki yeri işaretlenir. Kişi onaylamadan hiçbir alan kayda geçmez.
- **Kontroller:** TCKN, VKN ve IBAN kontrol basamağıyla, tarih ve tutar biçimiyle, ad ise kayıttaki müşteriyle karşılaştırılır. Uyuşmayan ya da okunması zayıf alan sarı görünür ve boş onaylanamaz.
- **Kullanım yerleri:**

| Modül | Belge | Kazanç |
|---|---|---|
| MASAK | Kimlik, pasaport, dekont, vekâletname, ticaret sicil gazetesi | ŞİB dosyasının kişi ve işlem alanları dolar |
| MASAK | Dondurma kararı ekleri | Liste yüklemesine taslak |
| Teftiş | Sözleşme, dekont, onay formu | Örneklemdeki kaydın belgeyle karşılaştırılması; aykırılık bulgu önerisi olur |
| Teftiş, İç Kontrol | Birimden gelen kanıt | Metin içinde arama, yanlış belge uyarısı |
| Ayarlar | Taranmış yönetmelik ve prosedür | Belge aranabilir olur |

- **Teknoloji seçimi:** Sunucuda çalışan açık kaynak seçenekler, Türkçe karakterli gerçek olmayan örnek belgelerle ölçülür; seçim alan doğruluğuna göre yapılır. Belge okuma kapalıyken bütün ekranlar elle girişle çalışır.
- **Saklama:** Çıkan metin asıl belgeyle aynı yetkiye ve saklama süresine bağlıdır.
- **Kabul ölçütü:** Düz, eğik, soluk ve telefonla çekilmiş örneklerde alan doğruluğu ölçülür ve kılavuza yazılır. Yanlış okunan TCKN onaya geçemez.

## D-06 — Bilanço ve likidite verisinin mizandan alınması

- **Öncelik:** YÜKSEK
- **Durum:** Planlandı
- **Sorun:** Risk modülünde bilanço ve likidite kalemleri elle giriliyor. Elle giriş hem yavaş hem hataya açık; ekrandaki oranların kaynağı izlenemiyor.
- **Yapılacak:**
  1. Muhasebe sisteminin günlük mizanı veritabanı bağlantısıyla (D-02) kendiliğinden okunur. Bağlantı yokken aynı sütunlu Excel dosyası yüklenir.
  2. "Hesap Eşleştirme" ekranı: hangi hesap kodu ya da kod aralığı hangi bilanço ve likidite kalemine yazılır. Eşleştirme sürümlüdür, ikinci kişinin onayıyla yürürlüğe girer.
  3. Kontroller: borç ve alacak toplamı eşittir, aktif ile pasif denktir, bakiyesi olan hiçbir hesap eşleşmemiş kalmaz. Kontrolden geçmeyen gün hesaba girmez, sorumluya bildirim gider.
  4. Elle giriş yalnızca düzeltme için kalır; gerekçe ve ikinci kişinin onayı aranır.
  5. Oranların ayrıntısında değerin hangi günün mizanından ve hangi hesaplardan geldiği görünür.
- **Kabul ölçütü:** Örnek mizandan hesaplanan bütün oranlar elle yapılan hesapla kuruşu kuruşuna aynıdır.

## Sıra
D-01 → D-03 (dosyayla) → M-02, M-03 → D-02 → D-05 → D-04.
