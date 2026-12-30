# Faz 8: Etik Hat

## [E-04] Bildirimin gelişinden kapanışına kadar akış (yapıldı)

**Bildirim nereden gelirse gelsin tek kayda düşer.**

| Geliş | Ne olur |
| --- | --- |
| Etik Hat sayfası | Giriş istenmez. Kişi adını vermeden ya da vererek bildirir, takip kodu alır. |
| Etik Hat posta kutusu | IMAP ya da Microsoft 365 ile iki dakikada bir okunur. E-posta ancak kayıt oluşunca okundu işaretlenir. Kaydedilemeyen e-posta kutuda kalır, yeniden denenir ve yetkililere bir kez haber verilir. |
| Teftiş Kurulu adresi ya da bir müfettişin kutusu | Kutu okunmaz. Kişi e-postayı Outlook'tan "Yeni Bildirim" penceresine bırakır, form dolar. Aynı e-posta ikinci kez kaydedilmez. |
| Telefon, yüz yüze, dilekçe | "Yeni Bildirim" ile elle kaydedilir. |

**Durumlar:** Yeni, Beyan Bekliyor, İnceleniyor, Sonuç Onayında, Kapatıldı.

**Kurallar**
- Bildirimde adı ya da yalnız kendisini gösteren ünvanı geçen etik yetkilisi o kaydı göremez, haber almaz, aday olamaz. Yetkili bu listeyi gerekçeyle düzeltir. Kimse bildirimi herkese kapatamaz.
- İnceleyen, çıkar çatışması olmadığını beyan etmeden içerik sunucudan gelmez. Çatışma bildirirse bildirim elinden alınır.
- Sonucu sunan kapatamaz. İncelemeden kapatmayı da ikinci kişi onaylar.
- Süre önceliğe göre takvim günüyle işler (7, 15, 30, 45). Ayarlar > İş Akışları ekranından değişir.
- Bağlı bulgu ve denetim yalnızca bildirimde görünür. Bulgu kaydında etik bildirimin izi yoktur.
- Elle kaydeden müfettiş, inceleme kendisine verilmedikçe kaydı yeniden açamaz.

**Kurulumda:** Müdür dışında en az bir kişiye daha Etik Kurulu Üyesi rolü verilir. Yoksa müdür hakkındaki bildirimi görecek kimse kalmaz ve sistem yöneticisi uyarılır.

**Bilinen sınır:** Kayıt numaraları sıralıdır. Kendisinden gizlenen bir bildirim olduğunu, listedeki numara boşluğundan sezen yetkili olabilir. İçeriğe ulaşamaz.

**Testler:** `ethics.service.spec`, `etik-gizlilik.spec`, `eposta-dosyasi.spec`, `gelen.service.spec`
