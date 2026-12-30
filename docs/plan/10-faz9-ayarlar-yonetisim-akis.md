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

## Y-01 — Birim ve kayıtların bağı
- **Durum:** YAPILDI (25.12.2026). Kod: `backend/src/organization/`, ekran `settings/organization`.
- Birim adı kurumda tektir ve kayıtlarda anahtar olarak durur. Ad değişince kişi, denetim, bulgu, kontrol, eksiklik, uyarı ve belge kayıtlarının hepsi aynı işlemde değişir (`birim-adlari.ts`). Yeni bir tabloya birim adı eklenirse bu listeye de girer.
- Şemada olmayan adlar ekranda listelenir, var olan birime bağlanır ya da şemaya eklenir; tahmin yürütülmez.
- Kişisi, süren işi ya da yürüttüğü modül olan birim, devralacak birim seçilmeden pasife alınamaz. Tamamlanmış kayıtlar eski adla kalır.
- Hiç kullanılmamış birim silinir, kullanılmış olan yalnızca pasife alınır.

## Y-02 — Birim kartı ve ünvanlar
- **Durum:** YAPILDI. Kartta sorumlu, vekil, birim e-postası, bilgi verilecek adresler ve yürüttüğü modüller var; bir birim birden çok modülü yürütebilir. Ünvanlar sıralı listededir, adı değişince kişilerde de değişir.
- **Kalan (T-16 ile):** Tebliğ, toplantı ve hatırlatma alıcılarını karttan okuyan tek hizmet; alıcısı olmayan birimde eksik bilgiyi söyleyen uyarı. Şubenin birim türünden anlaşılması.

## Y-03 — Kullanıcılar ekranı

> **Durum:** Yapıldı (25.12.2026). İşlerin devri (Y-03b) de yapıldı. AD'den ada göre arama G-09 ile gelecek.
- **Öncelik:** YÜKSEK
- **Yapılacak:** Kişi ekleme, birim, ünvan, rol ve durum değiştirme; AD'den ada göre arama; ayrılan kişinin açık işlerinin devri. AD yokken geçici parola ilk girişte değiştirilir (G-20). Yetki veren değişiklik ikinci kişinin onayıyla yürürlüğe girer (G-18).

## Y-03c — Kurum kimliği

- **Durum: YAPILDI (25.12.2026).** Logo, sekme simgesi, kurum rengi ve e-posta uzantıları Kurum Bilgileri ekranından değişir; her değişiklik gerekçeli sürümdür ve eski sürüme dönülebilir (logo dahil).
- Kaynak: `backend/src/common/kurum`. Ekran `kurum/logo`, `kurum/simge` ve `kurum/tema.css` adreslerini okur; belge motoru aynı dosyayı kullanır. Ekranlarda kurum adı, logo dosyası ya da kurum rengi elle yazılmaz (`kurum-kimligi.spec`).
- Logosu değişen ama simge yüklemeyen kurumda sekmede kurumun baş harfleri yazar. Beyaz yazının okunmadığı renk kabul edilmez; koyu temada renk okunana kadar açılır.
- Kalan: e-postalardaki gönderen ve alıcı adresleri T-16 ile organizasyondaki birim kartından okunacak.

## Y-04 — İş akışlarının ekrandan değiştirilmesi
- **Öncelik:** KRİTİK
- **Yapılacak:**
  1. Her modülün akışı için ekranda değiştirilebilenler: adımın adı, isteğe bağlı onay adımının açılıp kapatılması, adımı yapabilen rol, onay sırası, zorunlu gerekçe ve belge, adımın süresi, bildirim alacaklar.
  2. Değişikliği modülün müdürü hazırlar, ikinci yetkili onaylar. Yürürlük tarihi verilir. Açık dosya başladığı sürümle sürer; isteğe bağlı olarak gerekçeyle yeni sürüme geçirilir.
  3. Kaydetmeden önce kontrol: çıkışı olmayan adım, yetkilisi bulunmayan adım, kendi işini onaylama. Dört göz kuralı ve silme onayı kapatılamaz.
  4. Akış ekranda çizilerek gösterilir; sürümler karşılaştırılır.
- **Kapsam:** denetim, bulgu, denetim planı, çalışma programı, çalışma kâğıdı, mutabakat, ek süre, izin, kontrol eksikliği, kontrol öz değerlendirmesi, risk uyarısı, yaptırım eşleşmesi, MASAK vakası, etik bildirim.
- **Kabul ölçütü:** Teftiş müdürü bulguya ikinci bir gözetim onayı ekler; yeni bulgu iki onayla, eski bulgu tek onayla ilerler. Kod değişmez.
- **Yapılan (26.12.2026):** Ayarlar > İş Akışları. 15 akışta ek onay, zorunlu not ve hatırlatma ekrandan eklenir; sürüm, yürürlük tarihi ve ikinci kişi onayı vardır. Ayrıntısı `uygulama-notlari.md` içindedir.
- **Ekranda bilerek değiştirilmeyenler:** Adımı yapabilen rol, Roller ekranından değişir. Aşama ve düğme adları D-01 ile birlikte ele alınır. Dört göz kuralı ve silme onayı kapatılamaz.
- **Kalan:** Mutabakat, ek süre, izin ve etik bildirim ortak akış tablosunu kullanmıyor; bu akışlar kendi maddelerinde (T-16, E-02 devamı) ortak yapıya taşınınca ekranda görünür.

## Y-05 — Listeler ve metinler
- **Öncelik:** YÜKSEK
- **Yapılacak:** Birim türleri, ünvanlar, denetim türleri, risk kategorileri, bulgu kategorileri, aksiyon türleri, eğitim ve izin türleri ekrandan yönetilir (ad, sıra, aktiflik). Kullanılmış seçenek silinmez, pasifleştirilir. E-posta, yazı ve davet metinleri şablon olarak düzenlenir; kullanılabilen alanlar listeden eklenir ve önizleme gösterilir. Kodda birim adı ve ünvan sabiti kalmaz.

- **Yapılan (26.12.2026):** On liste (denetim türleri, bulgu kategorileri, kök nedenler, olay türleri, disiplin önerileri, iki modülün çalışma türleri, etik bildirim konuları, birim türleri, izin türleri) `/settings/lists` ekranından yönetilir. Ünvanların kendi ekranı vardır.
- **Kalan:** Yazı, davet ve e-posta metinlerinin şablonları e-posta altyapısıyla birlikte yapılır (T-16), Y-07'den önce biter. Evrendeki birim türü ve süreç riski kategorileri T-07 ile aynı yapıya bağlanır.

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

## Y-13 — Birimi kim yanıtlar
- **Öncelik:** KRİTİK
- **Durum: YAPILDI (26.12.2026).**
- Birim adına yanıt verebilenler: birimde çalışanlar ile organizasyon kartındaki sorumlu ve vekil. Üçünde de Birim Kullanıcısı rolü aranır. Rol, organizasyon penceresinden sorumlu atanırken tek kutuyla verilir. Yanıtlayanı olmayan birim, Organizasyon ekranında ayrı kartta görünür.
- Birden çok birimden sorumlu kişi portalda birim sütununu ve filtresini görür. Her kayıt kendi biriminin adıyla işlenir. Pasif birimin sorumlusu erişimi kaybeder.
- Yanıtın son günü tebliğde yazılır, yanıt iade edilince baştan işler (`finding.yanitSonTarihi`). Portalda ve bulgu ekranında görünür, yaklaşınca ve geçince birime hatırlatılır, gecikirse üst kademeye bildirilir.
- Termini müfettiş verdiyse birimin aksiyonları o tarihi aşamaz. Daha geç tarih için önce süre uzatma istenir.
- Birimin eklediği belge, ekleyen kişi birim değiştirse de portalda kalır. Müfettişin eklediği belge birime görünmez.
- Doğum günü, kıdem ve terfi kutlamaları yalnızca iç sistemler ekiplerine gösterilir. Birim çalışanından doğum günü istenmez.

**Birimin yanıtı kaçış yolu olmaz (26.12.2026)**
- Kısmen katılan birim katılmadığı noktaları seçer, her biri için en az 20 karakter gerekçe yazar, aksiyon planı yine zorunludur. Müfettiş bu noktalar hakkında görüş yazmadan bulguyu takibe alamaz, birim bu görüşü portalda okur. İç Kontrol eksikliğinde kural aynıdır.
- Risk uyarısında "kısmen" yoktur, ölçülen değerin doğru olup olmadığı sorulur.
- Reddedilen itiraz aynı tebliğ için yinelenemez. Kabul edilen itirazda bulgunun tebliği geri alınır, bulgu düzeltilir ya da silinir.
- Birim adına yanıt veren kişi o yanıtı değerlendiremez, bulguyu kapatamaz.
- İlkinden sonraki süre uzatmada onaylayan üst yöneticinin adı ve onay belgesi zorunludur.
- Aksiyonun sorumlusu boş bırakılamaz.

## Y-14 — Risk kabulü
- **Öncelik:** KRİTİK
- **Durum: YAPILDI (26.12.2026).**
- Talebi birim açar: gerekçe, alacağı önlem ve kabulün bitiş tarihi zorunludur. Süresiz kabul yoktur, en uzun süre Ayarlar > İş Akışları > Risk Kabulü ekranındadır (varsayılan 12 ay).
- Risk Yönetimi görüş verir (`RISK:ACCEPTANCE_REVIEW`). Olumsuz görüş talebi bitirir. Olumlu görüşten sonra birimin bağlı olduğu Genel Müdür Yardımcısı onaylar. Kişi, organizasyon yapısındaki sorumlu ve vekilden bulunur.
- Üst yönetici birimin türünden değil yerinden bulunur: birimin üstünde, Genel Müdürlüğe doğrudan bağlı birimin sorumlusudur. Kuruma göre Genel Müdür Yardımcısı, Direktör ya da Grup Başkanı olabilir. Bulgu doğrudan Genel Müdüre bağlı birimdeyse Genel Müdür onaylar.
- Üst yönetici tanımlı değilse Genel Müdür onaylar.
- Kadro boşluğu: talep beklerken yönetici ayrılırsa onay ertesi sabah bir üste geçer ve geçmişe yazılır. Üstte de kimse yoksa talep bekler, sistem yöneticisi ile Risk Yönetimi haberdar edilir. Yönetici izinde ve vekili yoksa talep yanıt süresi kadar bekler, sonra bir üste geçer.
- Gecikme bildirimi, üst birimin adresi yoksa onun üstündeki birime gider. Bir işi yapacak yetkide hiç kullanıcı kalmadıysa sistem yöneticisine haber verilir. Kritik riskte ikisi de onaylar. Bu kural da Ayarlar > İş Akışları > Risk Kabulü ekranından, Risk Yönetimi yöneticisince değiştirilir. Açık talep, açıldığı günkü kuralla ilerler. Genel Müdür tanımlı değilken kritik risk için talep açılamaz, eksik yöneticinin ünvanı ve hangi birime sorumlu seçileceği ekranda yazar.
- İç sistemler birimlerinin talebini Kurul onaylar. Risk Yönetiminin kendi kaydında görüş adımı yoktur.
- İsteyen, görüş veren ve onaylayan ayrı kişilerdir. Birimin kendi çalışanı onaylayamaz.
- Teftiş Kurulu ve İç Kontrol riski kabul etmez. Mevzuata aykırılık ya da suistimal varsa talebi durdurur.
- Reddedilen ya da durdurulan talep aynı tebliğde yinelenmez, birimin yanıt süresi baştan işler. Geri çekilen talep süreyi uzatmaz.
- Süre bitince kayıt yeniden açılır. Bitişe 30 ve 7 gün kala birime haber verilir. Bekleyen talep yanıt süresi kadar iş gününde bir hatırlatılır.
- Yöneticinin onayı, Risk Kabul Formu'nu imzalamasıdır. Denetim raporunun imzasıyla aynı yapı kullanılır (`src/imza/imza.service.ts`): form onaya gelince metni donar, yönetici şifresiyle imzalar, imzalar PDF'te aynı bölümde çıkar. Talep onaylanmadan biterse atılan imza geçersiz olur.
- Formda ve ekranda onaylayanın ünvanı yazar ("Genel Müdür", "Operasyon Genel Müdür Yardımcısı"), birimin adı yazmaz. Vekil imzalarsa "Genel Müdür Vekili" yazar.
- Risk kabulü isteyip reddedilen birim aynı tespite itiraz edemez, aksiyon planı girer.
- Risk Kabul Formu (PDF) talep sayfasından, bulgudan ve eksiklikten indirilir. Kabul bilgisi denetim raporunda, mutabakat formunda ve İç Kontrol raporunda yazar.

## Y-15 — Birim ekranının adı ve iç sistemler modüllerinde "Birimimiz"
- **Durum: YAPILDI (30.12.2026).** Birim çalışanının ekranı biriminin organizasyon yapısındaki adıyla açılır. Birden çok birime bakan kişi birimini sayfanın üstünden seçer, "Tüm Birimlerim" seçiliyken satırlarda birimin adı yazar.
- Teftiş Kurulu, İç Kontrol, Risk Yönetimi ve MASAK Uyum çalışanı birimine iletilen kayıtları kendi modülünün yan menüsündeki "Birimimiz" bölümünde görür. Birden çok modülü olan kişide bölüm yalnızca birinde çıkar.
- Sayfalar tek yerde tanımlıdır (`BIRIM_SAYFALARI`, `components/portal/BirimSayfasi.tsx`). Bildirim ve e-postadaki `/portal/...` bağlantısı kişinin kendi ekranına yönlenir. Kayıt bildirimi de "Birimimiz" bölümünün bulunduğu modülde görünür.
- Birim, denetimi ancak kendisine yazı, toplantı daveti, belge talebi ya da bulgu gittikten sonra görür. Soruşturma yalnızca tebliğ edilmiş bulgusu varsa görünür. Denetimin iç alanları ve Teftiş Kurulu içindeki aşamaları birime dönmez (`GET portal/audits`).
- Ekranda "portal" sözcüğü geçmez, `yazim.spec.ts` korur.

## Kabul denemesi
Boş veritabanında, yalnızca ekranlar kullanılarak bir TFŞ ve bir banka örneği kurulur. İkisinde de plan, denetim, açılış toplantısı, bulgu tebliği, birim yanıtı, aksiyon, kontrol eksikliği, risk uyarısı ve etik bildirim uçtan uca denenir. Birim adı değişikliği, sorumlunun ayrılması, birimlerin birleşmesi ve akış değişikliği açık dosyalar varken yapılır.

## Y-16 Kişisel talepler ve ekip onayları

- [x] İzin: talep eden de yönetici de aynı aşama görünümünü açar (Talep Edildi, Yönetici Onayında, Onaylandı ya da Reddedildi). Her aşamada kişi, tarih ve saat yazar.
- [x] Talep açılırken kaç iş günü tuttuğu, kimin onaylayacağı ve o günlerdeki görevler görünür. Yönetici karar verirken kişinin işlerini ve ekipte izinli olanları görür.
- [x] Bekleyen izin talebi ve efor, yöneticinin Çalışma Alanım sayfasındaki "Onayımı Bekleyenler" listesine düşer. Bekleyen izin talebi hatırlatılır.
- [x] Onaylanan ama başlamamış izinden vazgeçilir. Yöneticiye ve vekile haber gider.
- [x] Efor ekranları gözden geçirildi.
- [x] Bağımsızlık beyanı yılda bir kez ve her denetimden önce verilir, şifreyle imzalanır. Metni ve cevapları imzalandığı günkü haliyle saklanır, PDF olarak iner. Beyan metinleri Ayarlar > Denetim Kuralları ekranından değişir.
- [x] Verilen beyan değiştirilmez. Durumu değişen kişi yeni beyan verir, eskisi "Yenilendi" olarak kalır.
- [x] Çıkar çatışması bildiren kişi ilgili birimi seçer. Karar verilene kadar yalnızca o birimin denetimleri kapanır. Görev alamaz kararı temiz beyanla ya da yıl değişince kalkmaz.
- [x] Müdür de beyan verir. Kararını beyan inceleme yetkisi olan başka bir kişi verir, böyle biri yoksa sistem yöneticisi uyarılır.
- [x] Eğitim akışı aynı ölçüyle elden geçirilir. Gidilecek eğitim önce talep edilir, biten eğitimde katılım belgesiyle bildirilir, ikisine de yönetici karar verir. Ekip eğitiminde katılanları yönetici kaydeder. Yıllık saate yalnızca onaylanan katılım sayılır.
- [x] Eğitim ücreti: talepte tahmini tutar yazılır, yönetici yılın toplamıyla birlikte görerek onaylar. Eğitim bitince ödenen tutar girilir, tahminden farkı görünür. Ücreti onaylanan eğitim kişi tarafından silinemez, vazgeçilir. İptal edilen ve katılınmayan eğitimin iade alınmayan ücreti harcamada kalır. Ekip eğitiminin ücreti bir kez sayılır. Yılın toplamı ekip ekranında ve Faaliyet Raporunda yer alır.

### Y-17 Denetim Kuralları: görev yasakları ve beyan (yapıldı, 30.12.2026)

- Eski birimini ve danışmanlık verdiği birimi denetleme yasağı ay olarak girilir. 0 yazılırsa kural kalkar. Yıl olarak kaydedilmiş eski sürümler okunurken aya çevrilir.
- Birimde hâlâ çalışan kişi, süre 0 olsa da o birimin denetiminde görev alamaz.
- Yıllık beyan ile denetim öncesi beyan ayrı ayrı açılıp kapanır. İkisi de açık gelir.
