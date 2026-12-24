# İç Sistemler Platformu — Geliştirme Planı

Bu klasör, platformun baştan sona elden geçirilmesi için hazırlanan uygulama planıdır.
Plan; kodu yazacak kişi ya da yapay zekâ **hiçbir karar vermeden**, yalnızca yazılanı uygulayacak biçimde hazırlanmıştır.

- İnceleme tarihi: Aralık 2026
- İncelenen sürüm: `main` dalı, `4230ff9` numaralı kayıt (845 dosya, yaklaşık 146.000 satır)
- İnceleme yöntemi: kodun okunması, aranması ve platformun yerelde çalıştırılıp 99 ekranın tek tek açılıp görüntülenmesi

## Okuma sırası (değiştirilemez)

| Sıra | Dosya | İçerik | Başlamadan önce bitmiş olması gereken |
|---|---|---|---|
| 1 | [00-uygulama-kurallari.md](00-uygulama-kurallari.md) | Uygulayıcının uyacağı kesin kurallar, terim sözlüğü, her işin bitti sayılma ölçütü | — |
| 2 | [01-envanter.md](01-envanter.md) | Repodaki her dosyanın listesi ve hangi plan maddesine bağlı olduğu | 00 |
| 3 | [02-faz1-guvenlik-yetki.md](02-faz1-guvenlik-yetki.md) | Güvenlik, kimlik doğrulama (AD), yetki ve görev ayrılığı | 00 |
| 4 | [03-faz2-ortak-altyapi.md](03-faz2-ortak-altyapi.md) | Merkezi durum sözlüğü, API istemcisi, biçimlendirme, iz kaydı, zamanlanmış işler, DTO doğrulaması, veri modeli birleştirme | Faz 1 |
| 5 | [04-faz3-tasarim-dili-metin.md](04-faz3-tasarim-dili-metin.md) | Ekran düzeni, menü, başlık, renk, boş durum, Türkçe metin ve terimler | Faz 2 |
| 6 | [05-faz4-teftis.md](05-faz4-teftis.md) | Teftiş modülü | Faz 1-3 |
| 7 | [06-faz5-ic-kontrol.md](06-faz5-ic-kontrol.md) | İç Kontrol modülü | Faz 1-3 |
| 8 | [07-faz6-risk.md](07-faz6-risk.md) | Risk Yönetimi modülü | Faz 1-3 |
| 9 | [08-faz7-masak.md](08-faz7-masak.md) | MASAK Uyum (yaptırım taraması) modülü | Faz 1-3 |
| 10 | [09-faz8-etik.md](09-faz8-etik.md) | Etik Hat | Faz 1 (Faz 8'in E-01, E-02, E-03 maddeleri Faz 1 ile birlikte yapılır) |
| 11 | [10-faz9-ayarlar-yonetisim-akis.md](10-faz9-ayarlar-yonetisim-akis.md) | Ayarlar, organizasyon, ünvan, ekrandan kurulum, parametre merkezi, sürümlü iş akışları | Faz 2 |
| 12 | [11-faz10-entegrasyon.md](11-faz10-entegrasyon.md) | Kurum sistemleriyle (veritabanı, CRM, Qlik Sense) entegrasyona hazırlık | Faz 2 |
| 13 | [12-faz11-temizlik-mssql.md](12-faz11-temizlik-mssql.md) | Repo temizliği, kurulum, MS SQL uyumu, teslim hazırlığı | Tüm fazlar |
| — | [13-mevzuat-sorulari.md](13-mevzuat-sorulari.md) | Mevzuata dayanan ve kullanıcının onayı beklenen noktalar | **Bu dosyadaki maddeler cevaplanmadan ilgili plan maddeleri uygulanmaz** |

> **Yazım durumu (24.12.2026):** 00, 02, 03, 04, 05 ve 10 numaralı dosyalar yazıldı. 01, 06, 07, 08, 09, 11, 12 ve 13 numaralı dosyalar henüz yazılmadı; her fazın dosyası o faza başlamadan önce kod okunarak yazılır.

## Madde biçimi

Her plan maddesi şu alanlardan oluşur:

- **Kimlik**: Faz kısaltması ve sıra numarası (örnek: `G-03` = Güvenlik fazı 3. madde)
- **Öncelik**: `KRİTİK` (veri sızıntısı, yanlış sonuç, bağımsızlık ihlali), `YÜKSEK` (iş akışını bozan ya da yanlış yönlendiren), `ORTA` (tutarsızlık, mükerrerlik), `DÜŞÜK` (görünüm, sadeleştirme)
- **Yer**: Dosya yolu ve sembol adı (fonksiyon, sınıf, bileşen). Satır numarası verilmişse yalnızca yön göstermek içindir; satır kaymışsa sembol adıyla bulunur.
- **Sorun**: Ne yanlış ve neden önemli
- **Yapılacak**: Adım adım, kesin değerlerle
- **Kabul ölçütü**: İşin bittiğini kanıtlayan, denetlenebilir koşullar
- **Bağımlılık**: Önce bitmesi gereken maddeler

## Öncelik özeti

En önce yapılması gerekenler (sırayla):

1. `G-01` Sistem yöneticisinin tüm yetki kontrolünü atlaması (bağımsızlık ihlali)
2. `E-01` Anonim etik bildirimlerde bildirimcinin IP adresinden bulunabilmesi
3. `E-02` Etik bildirimleri şifresiz yazan ve tümünü döken ikinci uç seti
4. `G-02` Sabit JWT anahtarı
5. `T-01` Örneklem büyüklüğü hesabının yanlış sonuç vermesi (beklenen hata %0 girilince 1 örnek)
6. `T-02` Mevzuat kural kütüphanesi kimliklerinin örneklem motoruyla uyuşmaması (seçilen kural hiç çalışmıyor)
7. `R-01` Risk eşiklerinin üç ayrı yerde ve birbiriyle çelişkili tanımlanması
8. `S-01` Seed betiğinin çalıştırıldığında veriyi silmesi
