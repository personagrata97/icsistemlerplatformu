# Faz 7 — MASAK Uyum

**Dayanak:** Şüpheli İşlem Bildirim Rehberi (Finansal Kiralama, Faktoring ve Finansman Şirketleri), sürüm 2.0, 12.09.2025 sonrası bildirimler. Rehberin tanımı tasarruf finansman şirketlerini de sayar. Bankalar ayrı rehber kullanır; form alanları ve işlem tipleri kurum türüne göre seçilen bir tanımdan okunur, koda yazılmaz.

**Sınır:** Bildirim MASAK.Online üzerinden, yetkili kişinin girişiyle yapılır. Rehberde sistemden sisteme gönderim tarif edilmiyor. Pharos bildirimi MASAK'a göndermez; hazırlar, onaylatır, takip eder ve saklar. "MASAK.Online Kullanım Kılavuzu" okunduğunda dosya yükleme imkânı görülürse M-06'ya eklenir.

## Bugünkü durum (kod okunarak çıkarıldı)

| Konu | Durum | Yer |
|---|---|---|
| Yaptırım listeleri | Listeyi yükleyen bir yol yoktu; "Güncelle" düğmesi yalnızca tarihi yeniliyor, geliştirme ortamında örnek kişi yazıyordu. M-01 ile kaldırıldı | `sanction-import.service.ts` |
| Şüpheli işlem taraması | 5 senaryo var. İlk üçü ödeme hareketine dayanıyor, ödeme hareketi yükleyen veri seti yok | `masak.service.ts`, `veri-setleri.ts` |
| ŞİB | Vaka listesi. Karar tek kişiyle veriliyor; başvuru numarası, belge, onay, form alanı yok | `masak.service.ts`, `sanction/results` |
| Süre | Taramanın kaydı açtığı günden sayılıyor; şüphenin oluştuğu tarih tutulmuyor | `getCases` |
| Gizlilik | Vakaları `SANCTION:VIEW` yetkisi olan herkes görüyor | `sanction.controller.ts` |
| Sıkılaştırılmış inceleme | "İşlemi reddet ve ŞİB" kararı vaka açmıyor | `reputation-signal.service.ts` |

## M-01 — Yanıltan davranışların kaldırılması
- **Öncelik:** KRİTİK. **Durum:** Yapıldı.
- Sahte liste güncellemesi ve örnek kişiler kaldırıldı. Liste boşken tarama başlamaz. Yüklenmemiş liste ekranda ve günlük görevde bildirilir. Müşteri adı sunucu günlüğüne yazılmaz. Taramadaki 500 müşteri, 500 sözleşme ve 2.000 hareket sınırı kalktı. Karara bağlanan işlem yeniden vaka açmaz; karar sonradan değiştirilemez.

## M-02 — Yaptırım listelerinin yüklenmesi
- **Öncelik:** KRİTİK
- **Yapılacak:**
  1. BM, AB, OFAC ve MASAK listelerinin yayımlanan dosya biçimleri okunur; MASAK için Excel şablonu da kabul edilir. Dosya yüklenmeden önce eklenen, çıkan ve değişen kayıt sayısı gösterilir; onaydan sonra tek işlemde yazılır.
  2. Kurum izin verirse sunucu listeleri kaynağından zamanlanmış görevle alır. İzin yoksa IT'nin belirlediği klasöre konan dosya okunur.
  3. Kayıt sayısı bir önceki sürüme göre belirgin düşerse yükleme durur ve onay ister. Liste belirlenen günden uzun süre yenilenmezse uyum görevlisine haber verilir.
  4. Yeni kayıt gelince yalnızca yeni ve değişen kayıtlar bütün müşterilere karşı taranır.
  5. Kayıtların takma adları da taranır; Latin harflerine farklı çevrilen adlar deneme setiyle ölçülür.
- **Kabul ölçütü:** Her listenin gerçek dosyası yüklenir; kaynaktaki kayıt sayısı ile ekrandaki sayı aynıdır.

## M-03 — ŞİB akışı
- **Öncelik:** KRİTİK
- **Adımlar:** Uyarı → İnceleme → Karar önerisi → Uyum görevlisinin kararı → Bildirim dosyasının hazırlanması → Bildirime hazır → Bildirildi. Sonradan çıkan bilgi, ilk vakaya bağlı yeni bir vakayla ek bildirim olarak gönderilir.

| Adım | Kim yapar | Ne olur |
|---|---|---|
| Uyarı | Senaryo, yaptırım eşleşmesi, sıkılaştırılmış inceleme kararı ya da çalışanın iç bildirimi | Aynı müşterinin uyarıları tek vakada toplanabilir |
| İnceleme | Uyum uzmanı | Müşteri, sözleşme ve hareketler tek ekranda; not ve belge eklenir. Şüphenin oluştuğu tarih zorunludur |
| Karar önerisi | Uyum uzmanı | "Bildirilsin" ya da "Bildirilmesin", gerekçesiyle |
| Karar | Uyum görevlisi | Öneriyi yapan kişi karar veremez. Bildirmeme kararı da gerekçesiyle saklanır |
| Bildirime hazır | Uyum uzmanı | M-04'teki dosya eksiksizse açılır |
| Bildirildi | Uyum görevlisi | MASAK.Online'daki tarih, kayıt numarası ve alındı belgesi girilmeden bu duruma geçilmez |
| Ek bildirim | Uyum uzmanı | Müşterinin taranması sürer; yeni uyarı yeni vaka açar. Ek bildirim her zaman ilk bildirimin numarasına bağlanır |

- **Aciliyet:** Normal, İvedi, Çok İvedi, İşlemin Ertelenmesi Talepli. Erteleme talebinde destekleyen belge ve gerekçe zorunludur; işlem yedi iş günü boyunca "bekletiliyor" görünür ve sürenin sonu izlenir.
- **Süre:** Şüphenin oluştuğu tarihten iş günüyle sayılır; yaklaşınca ve aşılınca yalnızca vakanın yetkililerine haber verilir.
- **İç bildirim:** Her çalışan şüphesini sağ üstteki kullanıcı menüsünden, Şüpheli İşlem Bildir ile iletir; sonucunu göremez, yalnızca alındığını görür.
- **Kabul ölçütü:** Tarama, iç bildirim ve sıkılaştırılmış inceleme kaynaklı üç vaka, üç ayrı kullanıcıyla baştan sona yürütülür. Tek kişi vakayı "Bildirildi" yapamaz.

## M-04 — Bildirim dosyası
- **Öncelik:** KRİTİK
- **Bölümler (rehberdeki sırayla):** A yükümlü, B bildirim, C gerçek kişiler, D tüzel ve diğer kişiler, E işlemler, F şüphe kategorisi, G açıklama.
- **Kurallar:**
  1. Her bildirime tekrar etmeyen kurum referans numarası verilir. Ek bildirim ilk bildirimin numarasını taşır, zincir kurulmaz.
  2. Kategori tektir: suç gelirlerinin aklanması, terörizmin finansmanı ya da kitle imha silahlarının yayılmasının finansmanı. Terörizmin finansmanında örgüt grubu seçilir.
  3. Şüphe kategorisi en az bir, en fazla üçtür. Terörizmin finansmanında SK-23 ya da SK-35, kitle imha silahlarında SK-36 kullanılır.
  4. Açıklama 300 ile 50.000 karakter arasındadır. Önceki bildirimle aynı metin yazılırsa uyarı verilir. Taslak yalnızca olgulardan (tarih, tutar, taraf) kurulur; değerlendirmeyi kişi yazar.
  5. Açıklamada adı geçen kişi ve kuruluş C ya da D bölümünde yoksa uyarı verilir.
  6. Teşebbüs aşamasında kalan işlem "tek işlem" olur. Döviz, bildirim günündeki TCMB gişe alış kuruyla TL'ye çevrilir. Yer alanına şube adı değil ülke, il ve ilçe yazılır.
  7. Parasal olmayan şüphede E bölümü boş kalır, gerekçe açıklamaya yazılır.
- **Çıktı:** Alanlar MASAK.Online'daki sırayla ekranda görünür, her alan tek tıkla kopyalanır; onaylı dosya PDF olarak saklanır.
- **Kabul ölçütü:** Rehberdeki beş tablonun her alanı ya kayıttan dolar ya da eksik olarak listelenir.

## M-05 — Gizlilik
- **Öncelik:** KRİTİK
- Vakalar ayrı bir yetkiyle açılır; `SANCTION:VIEW` yeterli değildir. Vakayı görüntüleyen her kişi kaydedilir.
- E-postada ve bildirimde müşteri adı, "şüpheli işlem" sözü ve vaka numarası geçmez; yalnızca "Bekleyen işiniz var" yazılır.
- Sözleşme, risk ve teftiş ekranlarında müşterinin vakası olduğu gösterilmez. Teftiş modülü yalnızca sayı ve süre bilgisini alır; ayrıntıyı teftiş görevi kapsamında uyum görevlisi açar.
- Qlik Sense ve diğer dış sistemlere ŞİB verisi verilmez.

## M-06 — Senaryolar
- **Öncelik:** YÜKSEK
- Eşik, süre, işlem sayısı ve ülke listesi ekrandan yönetilir; değişiklik ikinci kişinin onayıyla geçerli olur. Değişiklik kaydedilmeden önce geçmiş veride kaç uyarı üreteceği gösterilir.
- Senaryolar rehberdeki şüpheli işlem tiplerine (T-020) bağlanır. Uyruk tek başına vaka açmaz, müşterinin risk puanını artırır.
- Her senaryonun açılan vaka ve bildirime dönüşen vaka sayısı izlenir; sonuç vermeyen senaryo böyle görülür.
- Bildirilmeyen vakalardan dönemsel örnek seçilip başka bir kişi tarafından yeniden incelenir.

- Her senaryo ayrı ayrı açılıp kapatılır; kurum kendi ürününe uymayan senaryoyu kapatır.
- Yaptırım eşleşmesi, müşteri incelemesi ve uyum kuralları ikinci yetkilinin onayıyla sonuçlanır. Modülde tek yetkili varsa kararı kendisi verir.
- Müşteri risk puanı bütün müşteriler için her gece ve her veri yüklemesinden sonra hesaplanır; yüksek riskliye inceleme kendiliğinden açılır.

## M-07 — Bankada kullanım
- **Öncelik:** ORTA. Ağırlık tasarruf finansman şirketindedir; aşağıdakiler onun akışını değiştirmez.

| Konu | Tasarruf finansman şirketi | Banka |
|---|---|---|
| Yaptırım taraması, müşteri incelemesi, vaka akışı, gizlilik, süreler | Var | Aynısı kullanılır |
| Senaryolar | Peşinat, taksit, tahsisat, devir, fesih, çok sayıda sözleşme | Sözleşme senaryoları kapatılabilir; hesap hareketi senaryoları (nakit yatırma ve çekme, gelen paranın hemen çıkması, uyuyan hesabın hareketlenmesi, yurt dışı transfer) yapılacak |
| Veri | Sözleşme ve ödeme hareketi | Hesap ve hesap hareketi veri seti yapılacak (D-01) |
| Bildirim rehberi | Finansal Kiralama, Faktoring ve Finansman Şirketleri rehberi | Banka rehberinin işlem tipleri ve form alanları yapılacak; kurum türü Uyum Kuralları'ndan seçilir |

## Kullanıcının onayı beklenen noktalar
Senaryoların açık ya da kapalı olması, müşteri risk etkenlerinin puanları, inceleme aralığı (12 ay). Ülke listesi, 500.000 TL eşiği, parçalı işlem için 7 gün ve 3 işlem, erken devir için 60 gün, erken fesih için 90 gün.
