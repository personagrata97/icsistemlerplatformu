# Faz 9 — Ayarlar, organizasyon ve ekrandan kurulum

**Teslim ölçütü (kullanıcı kararı, 24.12.2026):** Platform yeni bir şirkete kurulurken koda ve arka uca dokunulmaz. IT sunucuyu, veritabanını, AD ve e-posta sunucusu bağlantısını kurar; kalan her şey ekrandan hazırlanır.

**Sıra:** Y-01 ve Y-02, bütün modüllerin yetki ve bildirimlerini etkilediği için modül fazlarından önce yapılır.

## Bugünkü durum (kod okunarak çıkarıldı)

| Konu | Durum | Yer |
|---|---|---|
| Birim ağacı | Var. Sorumlu, e-posta ve bilgi verilecek kişi alanı yok. Formdaki "Denetim Döngüsü" ve "Mevcut Risk Skoru" kaydedilmiyor | `settings/organization`, `OrgUnit` |
| Kişinin birimi | Serbest metin (`User.department`). Ekrandan değiştirilemiyor. Birimin adı değişince kişi, bulgu ve yetki bağı kopuyor | `audit-access.util.ts`, `finding-workflow.service.ts`, `escalation.service.ts`, `profile.service.ts` |
| Kullanıcı ekleme | Yalnızca modül yöneticisi kendi ekibine ekleyebiliyor. Birim kullanıcısı ekleyen ekran yok | `ekip.service.ts`, `admin.controller.ts` |
| İş akışı adımları | Ortak tabloyla yazılı (denetim, bulgu, plan, program, uyarı) ama tablolar kodda | `common/akis.ts` ve onu kullanan 5 dosya |
| Onay kuralları, bulgu süreleri, rapor düzeni | Var, sürümlü. Yalnızca Teftiş için; kaydeden aynı kişi yayımlayabiliyorsa ikinci onay yok | `settings/governance` |
| Bildirim alıcısı | Müdürlük ve komite adresleri koda yazılı | `cron.service.ts`, `escalation.service.ts`, `email.service.ts` |
| Kurum adı | Koda ya da `.env` dosyasına yazılı; e-posta metinleri Ayarlar'daki adı okumuyor | `org-config.ts`, `email.service.ts`, `finding.service.ts` |
| Birim adı ve ünvan listeleri | Yaklaşık 85 yerde koda yazılı | `control-coso.util.ts`, `terminology.ts`, `control/reports`, `PartialCopyModal` ve diğerleri |

## Y-01 — Kişi ve kayıtların birime kimlikle bağlanması
- **Öncelik:** KRİTİK
- **Sorun:** Yetki ve tebliğ, birim adının harfi harfine aynı yazılmasına bağlı. Ad değişince birim kendi bulgusunu göremez, tebliğ kimseye gitmez.
- **Yapılacak:**
  1. `User`, `Audit`, `Finding`, `ControlItem`, `ControlDeficiency`, `RiskKpi`, risk uyarısı ve `CompanyDocument` kayıtlarına `orgUnitId` eklenir. Var olan metinler ada göre eşlenir; eşleşmeyenler raporlanır, tahmin edilmez.
  2. Yetki ve alıcı sorguları `orgUnitId` ile yapılır. Metin alanı, kaydın o günkü birim adı olarak kalır (geçmiş belge değişmez).
  3. Birim birleşir ya da kapanırsa açık kayıtlar seçilen birime devredilir; sonuçlanmış kayıtlar eski birimle kalır. Kullanıcısı ya da açık kaydı olan birim devredilmeden pasifleştirilemez.
- **Kabul ölçütü:** Birimin adı değiştirildikten sonra birim kullanıcısı eski bulgusunu görür, yeni tebliği alır.

## Y-02 — Birim kartı: sorumlu, vekil, e-posta, bilgi verilecekler
- **Öncelik:** KRİTİK
- **Yapılacak:**
  1. `OrgUnit` alanları: sorumlu kişi, vekil, birim e-postası, bilgi verilecek kişiler. "Denetim Döngüsü" ve "Mevcut Risk Skoru" formdan kaldırılır; bunlar denetim evrenindedir.
  2. Bulgu tebliği, açılış ve kapanış toplantısı, bilgi ve belge talebi, hatırlatma ve üst makama bildirim alıcılarını tek hizmet belirler: sorumlu, izindeyse vekili, bilgi olarak birim e-postası ve kartta seçilenler. Gönderim penceresinde alıcılar görünür ve değiştirilebilir.
  3. Alıcısı bulunmayan birime tebliğ yapılamaz; ekran eksik bilgiyi ve düzeltileceği yeri söyler.
- **Kabul ölçütü:** Kodda e-posta adresi kalmaz (`@` araması yalnızca testlerde sonuç verir).

## Y-03 — Kullanıcılar ekranı
- **Öncelik:** YÜKSEK
- **Yapılacak:** Kişi ekleme, birim, ünvan, rol ve durum değiştirme; AD'den ada göre arama; ayrılan kişinin açık işlerinin devri. AD yokken geçici parola ilk girişte değiştirilir (G-20). Yetki veren değişiklik ikinci kişinin onayıyla yürürlüğe girer (G-18).

## Y-04 — İş akışlarının ekrandan değiştirilmesi
- **Öncelik:** KRİTİK
- **Yapılacak:**
  1. Her modülün akışı için ekranda değiştirilebilenler: adımın adı, isteğe bağlı onay adımının açılıp kapatılması, adımı yapabilen rol, onay sırası, zorunlu gerekçe ve belge, adımın süresi, bildirim alacaklar.
  2. Değişikliği modülün müdürü hazırlar, ikinci yetkili onaylar. Yürürlük tarihi verilir. Açık dosya başladığı sürümle sürer; isteğe bağlı olarak gerekçeyle yeni sürüme geçirilir.
  3. Kaydetmeden önce kontrol: çıkışı olmayan adım, yetkilisi bulunmayan adım, kendi işini onaylama. Dört göz kuralı ve silme onayı kapatılamaz.
  4. Akış ekranda çizilerek gösterilir; sürümler karşılaştırılır.
- **Kapsam:** denetim, bulgu, denetim planı, çalışma programı, çalışma kâğıdı, mutabakat, ek süre, izin, kontrol eksikliği, kontrol öz değerlendirmesi, risk uyarısı, yaptırım eşleşmesi, MASAK vakası, etik bildirim.
- **Kabul ölçütü:** Teftiş müdürü bulguya ikinci bir gözetim onayı ekler; yeni bulgu iki onayla, eski bulgu tek onayla ilerler. Kod değişmez.

## Y-05 — Listeler ve metinler
- **Öncelik:** YÜKSEK
- **Yapılacak:** Birim türleri, ünvanlar, denetim türleri, risk kategorileri, bulgu kategorileri, aksiyon türleri, eğitim ve izin türleri ekrandan yönetilir (ad, sıra, aktiflik). Kullanılmış seçenek silinmez, pasifleştirilir. E-posta, yazı ve davet metinleri şablon olarak düzenlenir; kullanılabilen alanlar listeden eklenir ve önizleme gösterilir. Kodda birim adı ve ünvan sabiti kalmaz.

## Y-06 — Excel'den toplu yükleme
- **Öncelik:** YÜKSEK
- **Yapılacak:** Organizasyon, kullanıcılar, ünvanlar, denetim evreni, süreç-risk-kontrol, açık bulgular ve geçmiş denetimler için şablon. Yükleme önce satır satır kontrol edilir, hatalar gösterilir, onaydan sonra tek işlemde yazılır. Aynı dosya ikinci kez yüklenince kayıt çoğalmaz.

## Y-07 — Kurulum ekranı
- **Öncelik:** YÜKSEK
- **Yapılacak:** Kurum bilgileri ve logo, organizasyon, kullanıcılar ve roller, birim sorumluları, tatiller, iş akışları, süre ve limitler, e-posta denemesi, veri bağlantısı. Her adım gerçek kayda bakarak tamam ya da eksik görünür; elle işaretlenmez. Kurulumdan sonra Ayarlar'da eksik kontrolü olarak kalır (örnek: sorumlusu olmayan 3 birim).
- **İlk yönetici:** Sunucuda bir kez çalışan komutla açılır; kodda ve örnek veride parola bulunmaz.

## Y-08 — Ayarların dışa ve içe aktarılması
- **Öncelik:** ORTA
- **Yapılacak:** Ayarlar (parola ve anahtarlar hariç) dosyaya alınır; deneme ortamında hazırlanan kurulum gerçek ortama onayla aktarılır.

## Kabul denemesi
Boş veritabanında, yalnızca ekranlar kullanılarak bir TFŞ ve bir banka örneği kurulur. İkisinde de plan, denetim, açılış toplantısı, bulgu tebliği, birim yanıtı, aksiyon, kontrol eksikliği, risk uyarısı ve etik bildirim uçtan uca denenir. Birim adı değişikliği, sorumlunun ayrılması, birimlerin birleşmesi ve akış değişikliği açık dosyalar varken yapılır.
