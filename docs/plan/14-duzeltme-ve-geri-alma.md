# 14. Düzeltme, geri alma ve silme kuralı

Her kayıtta aynı kural geçer. Akışı olan kayıtlarda kural, modülün akış tablosundadır (`*-akisi.ts`, `finding-workflow.ts`); `common/geri-donus.spec.ts` geri dönüşü olmayan bir aşama kalırsa testi düşürür.

| Aşama | Düzeltme | Geri alma | Silme |
|---|---|---|---|
| Taslak, hazırlık | Serbest | Gerekmez | Yapılır, kayda geçer |
| Onayda | Yapılmaz | Gönderen geri çeker; onaylayan gerekçeyle iade eder | Yapılmaz |
| Birimde | Yapılmaz | Yetkili, gerekçeyle geri alır; birime haber verilir | Yapılmaz |
| Onaylı, imzalı, kapanmış | Üzerine yazılmaz | Gerekçeyle yeniden açılır ya da yeni sürüm çıkar; eskisi saklanır | Yapılmaz |
| İşlem kaydı | Yapılmaz | Yapılmaz | Yapılmaz |

Ekranda silme, iptal ve geri alma üç nokta menüsündedir (`gorunum: 'kaldirma'`). İşlem o anda yapılamıyorsa nedeni adının altında yazar.

## Kayıt türleri

| Kayıt | Hazırlıkta | Onayda ya da birimde | Sonuçlandıktan sonra |
|---|---|---|---|
| Denetim | Düzenle, silme talebi | Geri Çek, Sahaya İade Et, Gözden Geçirmeye İade Et; süre ve silme talebi geri çekilir | Yeniden Aç (imzalar geçersiz olur) |
| Denetim planı | Düzenle, Sil | Onaydan geri dönüş | Plan Revizyonu (yeni sürüm) |
| Çalışma programı, test adımı | Düzenle, Sil | Revizyon İste | Yeniden açma, Taslağa Geri Al |
| Çalışma kâğıdı | Yeni sürüm, Sil (gerekçe) | Revizyon İste | Yeniden Aç; sonra yeni sürüm yüklenir |
| Bulgu | Düzenle, silme talebi | Geri Çek, Revizyon İste, Yanıtı İade Et, Tebliği Geri Al | Yeniden Aç |
| Bulgu, risk ve kontrol aksiyonu | Yanıtla birlikte düzeltilir | Gerekçeyle düzeltilir ya da yapılmadan kapatılır | Bulgu yeniden açılır |
| Risk kabulü talebi | - | İade Et, Düzelt ve Gönder, Geri Çek (gerekçe) | Kabulü Sona Erdir (gerekçe). Reddedilen talep aynı tebliğde yinelenmez |
| Süre uzatma talebi | - | Gönderen geri çeker | Yeni talep |
| Örneklem | Kayıtların sonucu değiştirilir ya da kaldırılır; Sil (gerekçe) | - | Yeniden Aç (gerekçe); inceleme sonuçları kalır, kanaat yeniden verilir. Bulguya dönüşen ya da onaylı test adımına bağlı örneklem açılmaz |
| Denetim evreni | Birim, süreç, risk ve kontrol düzenlenir; kullanılmamış birim silinir | - | Birim gerekçeyle pasife alınır, Etkinleştir; süreç, risk ve kontrol çıkarılır, Geri Yükle |
| Yazı, toplantı | Düzenle, Sil | Gönderilen yazı gerekçeyle taslağa döner | Gerçekleşen toplantı düzeltilir, silinmez |
| Kontrol | Düzenle, Sil (testi yoksa) | - | Yürürlükten Kaldır, Yürürlüğe Al |
| Kontrol testi, eksiklik, öz değerlendirme | Düzenle, Sil | Geri Çek, İade Et | Yeniden Aç |
| Risk uyarısı | Birime Ata | Yanıtı İade Et, Birimden Geri Al | Yeniden Aç (yeni açık uyarı yoksa) |
| Bilanço, likidite pozisyonu | Düzenle | - | Sil (gerekçe) |
| Şüpheli işlem vakası | Bilgileri Düzenle; not silinmez | Öneriyi Geri Çek, İncelemeye İade Et, Dosyayı Düzeltmeye Al, Kararı Geri Al | Bildirilmeyen vaka Yeniden Aç; gönderilen bildirim değişmez, Ek Bildirim Başlat |
| Yaptırım eşleşmesi | Not silinmez | Geri Çek, İade Et | Yeniden İncele (gerekçe) |
| Müşteri incelemesi | Düzenle | Geri Çek, İade Et | Yeniden Aç (gerekçe) |
| Uyum kuralı | Gerekçeli öneri | Öneren geri çeker, ikinci yetkili geri çevirir | Yeni öneri |
| Etik bildirimi | Not eklenir | Başkasına atanır | Yeniden Aç (gerekçe) |
| İzin, efor, eğitim, özlük | Kişi düzenler | Yetkili karar verir | Gerekçeyle iptal ya da düzeltme |
| Personel | Düzenle | - | Gerekçeyle pasife alınır, silinmez |
| Belge (Bilgi Bankası) | Yeni sürüm | - | Gerekçeyle silinir; imzalı rapor silinmez |
| Organizasyon birimi, ünvan | Düzenle (ad bütün kayıtlarda değişir), kullanılmamışsa Sil | - | Gerekçeyle pasife alınır, işleri devredilir; Etkinleştir |
| Kullanıcı | Bilgileri düzenlenir; hiç girmemiş ve kayda geçmemiş hesap silinir | Rol, şifre ve kullanıcı adı değişikliği onayda beklerken geri çekilir ya da gerekçeyle reddedilir | Gerekçeyle pasife alınır, önceki rolleriyle etkinleştirilir |
| Rol | Kuruma özel rol düzenlenir, kimsede yoksa silinir | Yetki veren değişiklik onayda beklerken geri çekilir ya da reddedilir | Pasife alınır, etkinleştirilir; hazır rol ilk hâline döndürülür |
| Denetim kuralları, kurum bilgileri | Gerekçeli değişiklik | İkinci yetkili onaylar | Eski sürüme dönülür |

## Kuralın henüz uygulanmadığı kayıtlar

| Kayıt | Madde |
|---|---|
| İmzalanmış raporun gerekçeli revizyonu | T-25 |
| Kalite değerlendirmesi | T-15 |
| Kurum içi mevzuat | T-17 |
