# Faz 2 — Ortak Altyapı

Kısaltma: **A**. Faz 1 bittikten sonra başlar. Sıra: A-01 → A-14.

Bu fazın amacı, modüllerin her birinde ayrı ayrı yazılmış aynı işleri tek merkeze toplamaktır. Modül fazlarındaki (Faz 4-8) maddeler bu fazda kurulan yapıları kullanır.

---

## A-01 — Merkezi durum sözlüğü

- **Öncelik:** YÜKSEK
- **Yer:** Kod tabanının tamamı. Durum değerleri serbest metin olarak yazılıyor. Envanter (backend, `status|durum|onayDurumu|state` atamaları):
  - Aynı anlam için farklı yazımlar: `Onaylandı`/`ONAYLANDI`; `Açık`/`ACIK`/`OPEN`; `Aktif`/`AKTIF`/`ACTIVE`; `Kapalı`/`Kapatıldı`/`KAPATILDI`/`CLOSED`; `Reddedildi`/`REDDEDILDI`/`Rejected`; `İptal`/`İptal Edildi`/`IPTAL`; `Tarihi Geçmiş`/`Süresi Geçti`/`Süresi Dolmuş`/`Gecikmiş`; `Beklemede`/`BEKLEMEDE`/`Bekliyor`; `İncelemede`/`INCELEMEDE`/`İnceleniyor`.
  - İngilizce değerler: `ACTIVE`, `ARCHIVED`, `OPEN`, `CLOSED`, `Rejected`, `IN_ACTION`, `ASSIGNED`, `RESPONSE_SUBMITTED`, `SUCCESS`, `running`, `pending`, `failed`, `completed`, `GREEN/YELLOW/RED`.
  - İngilizce kısaltmalı: `CAE Onayı Bekliyor`.
- **Sorun:** Aynı kavram farklı yazıldığı için filtreler, sayaçlar ve panolar kayıtları kaçırıyor (örnek: `status: 'Kapalı'` arayan sorgu `Kapatıldı` kayıtlarını saymaz). Ekranda İngilizce durum görünebiliyor. Renkler her sayfada ayrı belirleniyor.
- **Yapılacak:**
  1. `backend/src/common/status/` klasörünü oluştur. İçine her varlık için bir dosya yaz; her dosya şu yapıda olur:
     ```ts
     export const BULGU_DURUM = {
       TASLAK: { kod: 'TASLAK', ad: 'Taslak', renk: 'gri' },
       ...
     } as const;
     export type BulguDurumKod = keyof typeof BULGU_DURUM;
     ```
     `renk` değeri yalnızca şunlardan biri olur: `gri`, `mavi`, `sari`, `turuncu`, `kirmizi`, `yesil`, `mor`.
  2. Varlıklar ve durum listeleri (kod — ekranda görünen ad — renk). **Bu listeler dışında durum kullanılmaz.**
     - `denetim-durum.ts` (Audit): `PLANLANDI` Planlandı mavi · `HAZIRLIK` Hazırlık mavi · `SAHADA` Saha Çalışmasında sari · `RAPORLAMA` Raporlamada turuncu · `YONETICI_ONAYINDA` Yönetici Onayında mor · `RAPORLANDI` Raporlandı yesil · `IPTAL` İptal Edildi gri · `SILINME_ONAYI_BEKLIYOR` Silinme Onayı Bekliyor kirmizi
     - `bulgu-durum.ts` (Finding): `TASLAK` Taslak gri · `GOZETIM_ONAYINDA` Gözetim Onayında mor · `YONETICI_ONAYINDA` Yönetici Onayında mor · `REVIZYON_GEREKLI` Revizyon Gerekli turuncu · `TEBLIGE_HAZIR` Tebliğe Hazır mavi · `TEBLIG_EDILDI` Tebliğ Edildi mavi · `MUTABAKATTA` Mutabakat Sürecinde sari · `TAKIPTE` Takip Ediliyor sari · `TARIHI_GECMIS` Tarihi Geçmiş kirmizi · `RISK_KABUL_EDILDI` Risk Kabul Edildi turuncu · `DENETIMDE_GIDERILDI` Denetim Esnasında Giderildi yesil · `KAPATILDI` Kapatıldı yesil · `SILINME_ONAYI_BEKLIYOR` Silinme Onayı Bekliyor kirmizi
     - `aksiyon-durum.ts` (birim aksiyonu; bulgu aksiyonu, kontrol eksikliği aksiyonu ve risk aksiyonu ortak kullanır): `ACIK` Açık mavi · `DEVAM_EDIYOR` Devam Ediyor sari · `BIRIM_YANITLADI` Birim Yanıtladı mor · `TAMAMLANDI` Tamamlandı (Doğrulama Bekliyor) turuncu · `DOGRULANDI` Doğrulandı yesil · `REDDEDILDI` Kanıt Yetersiz kirmizi · `TARIHI_GECMIS` Tarihi Geçmiş kirmizi
     - `mutabakat-durum.ts`: `GONDERILDI` Mutabakata Gönderildi mavi · `MUTABIK` Mutabık yesil · `KISMEN_MUTABIK` Kısmen Mutabık sari · `MUTABIK_DEGIL` Mutabık Değil kirmizi · `UST_YONETIMDE` Üst Yönetim Değerlendirmesinde mor · `UZLASILDI` Uzlaşıldı yesil
     - `onay-durum.ts` (silme talebi, süre uzatma, parametre değişikliği, rol değişikliği gibi tüm onay talepleri): `BEKLIYOR` Onay Bekliyor sari · `ONAYLANDI` Onaylandı yesil · `REDDEDILDI` Reddedildi kirmizi · `IPTAL` Geri Çekildi gri
     - `kontrol-test-sonuc.ts`: `ETKIN` Etkin yesil · `KISMEN_ETKIN` Kısmen Etkin sari · `ETKIN_DEGIL` Etkin Değil kirmizi
     - `kontrol-eksiklik-durum.ts`: `ACIK` Açık mavi · `MUTABAKATTA` Mutabakat Sürecinde sari · `AKSIYONDA` Aksiyonda sari · `DOGRULAMA_BEKLIYOR` Doğrulama Bekliyor turuncu · `KAPATILDI` Kapatıldı yesil · `RISK_KABUL_EDILDI` Risk Kabul Edildi turuncu
     - `risk-seviye.ts`: `VERI_YOK` Veri Yok gri · `NORMAL` Normal yesil · `UYARI` Uyarı sari · `LIMIT_ASIMI` Limit Aşımı kirmizi
     - `risk-uyari-durum.ts`: `ACIK` Açık kirmizi · `BIRIME_BILDIRILDI` Birime Bildirildi mavi · `BIRIM_YANITLADI` Birim Yanıtladı mor · `AKSIYONDA` Aksiyonda sari · `KAPATILDI` Kapatıldı yesil
     - `eslesme-durum.ts` (MASAK): `INCELEMEDE` İncelemede sari · `KARAR_ONAYINDA` Karar Onayında mor · `GERCEK_ESLESME` Gerçek Eşleşme kirmizi · `YANLIS_ESLESME` Yanlış Eşleşme yesil
     - `etik-durum.ts`: `YENI` Yeni mavi · `ON_INCELEMEDE` Ön İncelemede sari · `INCELEMEDE` İncelemede sari · `SONUCLANDI` Sonuçlandı yesil · `REDDEDILDI` Değerlendirme Dışı gri
     - `kayit-durum.ts` (genel aktif/pasif): `AKTIF` Aktif yesil · `PASIF` Pasif gri
     - `surum-durum.ts` (ayar sürümleri): `TASLAK` Taslak gri · `ONAY_BEKLIYOR` Onay Bekliyor sari · `YAYINDA` Yürürlükte yesil · `PLANLANDI` Yürürlüğe Girecek mavi · `ARSIV` Arşiv gri
     - `is-durum.ts` (arka plan işleri): `BEKLIYOR` Sırada gri · `CALISIYOR` Çalışıyor mavi · `TAMAMLANDI` Tamamlandı yesil · `HATA` Hata kirmizi
  3. Göç betiği `backend/prisma/migrations/<tarih>_durum_sozlugu/` altında yazılır. Her tablonun durum sütunundaki eski değerler aşağıdaki eşlemeyle yeni koda çevrilir; eşlemede bulunmayan değer kalırsa göç durur ve değeri listeler (sessizce geçmez):
     - Bulgu: `Taslak`→`TASLAK`; `Gözetim Onayında`/`Kontrol Bekliyor`→`GOZETIM_ONAYINDA`; `Müdür Onayında`/`CAE Onayı Bekliyor`→`YONETICI_ONAYINDA`; `Revizyon Gerekli`/`Revizyon Bekliyor`/`Revizyonda`→`REVIZYON_GEREKLI`; `Tebliğe Hazır`→`TEBLIGE_HAZIR`; `Tebliğ Edildi`→`TEBLIG_EDILDI`; `Mutabakata Gönderildi`/`Mutabakat Bekliyor`→`MUTABAKATTA`; `Açık`/`ACIK`/`OPEN`/`Takip Ediliyor`/`Aksiyonda`/`Devam Ediyor`→`TAKIPTE`; `Tarihi Geçmiş`/`Süresi Geçti`/`Süresi Dolmuş`/`Gecikmiş`→`TARIHI_GECMIS`; `Risk Kabul Edildi`→`RISK_KABUL_EDILDI`; `Denetim Esnasında Giderildi`→`DENETIMDE_GIDERILDI`; `Kapatıldı`/`Kapalı`/`KAPATILDI`/`CLOSED`/`Tamamlandı`→`KAPATILDI`; `Silinme Onayı Bekliyor`→`SILINME_ONAYI_BEKLIYOR`.
     - Diğer varlıklar için eşleme, varlığın tablosundaki `SELECT DISTINCT <durum sütunu>` sonucuna göre göç betiğinin başına yorum olarak yazılır ve aynı ilkeyle (anlamca aynı olan tek koda) çevrilir.
  4. Frontend için `frontend/lib/status/` altında aynı dosyalar oluşturulmaz; backend `GET /api/v1/reference/statuses` ucuyla tüm sözlüğü döndürür (yetki: oturum açmış herkes). `frontend/lib/status-store.ts` bu ucu uygulama açılışında bir kez çağırıp bellekte tutar.
  5. `frontend/components/ui/StatusBadge.tsx` yalnızca `varlik` ve `kod` alır (`<StatusBadge varlik="bulgu" kod="TAKIPTE" />`), adı ve rengi sözlükten okur. Bileşene metin ya da renk geçilen her kullanım bu biçime çevrilir. Sayfalardaki `getStatusColor`, `getStatusBadge`, `statusColors` gibi yerel fonksiyonlar silinir (`grep -rnE "getStatus(Color|Badge|Variant)|statusColor" frontend` ile bulunur).
  6. Backend'de durum karşılaştıran her satır sözlük sabitine çevrilir (örnek: `status: 'Kapatıldı'` → `status: BULGU_DURUM.KAPATILDI.kod`). `grep` ile `'Açık'`, `'Kapatıldı'`, `'Onaylandı'` gibi tırnak içi durum metni aranır; sonuç kalmaz.
- **Kabul ölçütü:**
  - `grep -rnE "status: '|durum: '|status === '|durum === '" backend/src frontend/app frontend/components` yalnızca sözlük dosyalarında ve testlerde sonuç verir.
  - Veritabanında her durum sütunu yalnızca sözlükteki kodları içerir (göç sonrası `SELECT DISTINCT` ile doğrulanır).
  - Ekranda İngilizce ya da büyük harf alt çizgili durum görünmez (99 ekran gezilir).
- **Bağımlılık:** —
- **Mevzuat notu:** Bulgu ve aksiyon durum adları kurumun Bulgu Takip Prosedürü'nden gelir (`finding-policy.validator.ts` içinde `OFFICIAL_FINDING_STATUSES`). Ad değişikliği gerekiyorsa `13-mevzuat-sorulari.md` MS-02 cevabına göre yapılır; o cevaba kadar yukarıdaki adlar kullanılır.

## A-02 — Tek API istemcisi

- **Öncelik:** YÜKSEK
- **Yer:**
  - Ayrı ayrı `getHeaders` yazan dosyalar: `frontend/lib/api-client.ts`, `audit-api.ts`, `control-api.ts`, `risk-api.ts`, `sanction-api.ts`, `admin-api.ts`, `profile-api.ts`, `organization-api.ts`, `risk-logger.ts`, `frontend/app/control/reports/page.tsx` (`getAuthHeaders`).
  - Doğrudan `fetch(` kullanan sayfa ve bileşenler: `app/risk/cockpit/page.tsx`, `app/audit/audits/[id]/page.tsx`, `app/audit/fast-track/page.tsx` (3 çağrı), `app/control/reports/page.tsx` (4 çağrı), `app/login/page.tsx`, `components/risk/RiskCockpit.tsx`, `DataUploadModal`, `PartialCopyModal`, `AuditReportSection`, `WorkpaperList`, `EvidenceList`, `context/AuthContext.tsx` (4 çağrı), `context/BackgroundTaskContext.tsx`. Tam liste: `grep -rn "fetch(" frontend/app frontend/components frontend/context`.
- **Sorun:** Her dosya yetki başlığını, 401 sonrası yenilemeyi, hata mesajı çevirisini ve dosya indirmeyi ayrı yapıyor; davranışlar farklı (bazısı oturum düşünce kullanıcıyı girişe atmıyor, bazısı hatayı İngilizce gösteriyor).
- **Yapılacak:**
  1. `frontend/lib/api-client.ts` tek istemci olur ve şu fonksiyonları dışa verir: `apiGet<T>(yol, sorgu?)`, `apiPost<T>(yol, gövde?)`, `apiPut<T>`, `apiPatch<T>`, `apiDelete<T>`, `apiUpload<T>(yol, FormData, ilerlemeGeriÇağırma?)`, `apiDownload(yol, sorgu?, varsayılanDosyaAdı)`.
  2. İstemcinin davranışı: `credentials: 'include'` (G-10 çerezleri); durum değiştiren isteklerde `X-CSRF-Token`; `401` alınırsa bir kez `POST /auth/refresh` dener, başarısızsa `auth-events.ts` üzerinden oturum kapandı olayı yayınlar ve `/login?neden=oturum-sona-erdi` adresine yönlendirir; `403` → `Bu işlem için yetkiniz bulunmuyor.` (sunucu mesajı varsa o); `404` → sunucu mesajı ya da `Kayıt bulunamadı.`; `413` → sunucu mesajı; `5xx` → `İşlem sırasında beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.`; ağ hatası → `Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin.` Hatalar `ApiError` sınıfıyla (`durumKodu`, `mesaj`) fırlatılır.
  3. `apiDownload` dosya adını `Content-Disposition` başlığındaki `filename*=UTF-8''` değerinden çözer (Türkçe karakterli dosya adları bozulmaz).
  4. Modül API dosyaları (`audit-api.ts` vb.) kalır ama yalnızca bu fonksiyonları çağıran ince sarmalayıcılar olur; içlerindeki `getHeaders`, `fetch`, `API_BASE_URL` birleştirmeleri silinir.
  5. Listedeki her doğrudan `fetch(` çağrısı ilgili modül API dosyasına taşınan bir fonksiyonla değiştirilir.
- **Kabul ölçütü:** `grep -rn "fetch(" frontend/app frontend/components frontend/context frontend/lib` yalnızca `api-client.ts` içinde sonuç verir. `grep -rn "getHeaders\|getAuthHeaders" frontend` sonuç vermez. Oturum süresi dolduğunda her modülde kullanıcı girişe yönlendirilir.
- **Bağımlılık:** G-10 ile aynı anda.

## A-03 — Sayı, para, yüzde ve tarih biçimi

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/lib/format-utils.ts`; elle biçimlendirme yapan satırlar: 42 `toFixed(`, 52 `toLocaleDateString(`/`toLocaleString(`, 46 `toISOString().split/slice/substring` (app + components). Ekranda görülen örnekler: "%9.8 Doluluk", "0.0 Saat", "%0.0", "2.0 / 4.0", eşik "0.2", "500000 TL", MASAK listelerinde "2026-12-18 18:53".
- **Yapılacak:**
  1. `format-utils.ts` içine şu fonksiyonları ekle (hepsi `Intl.NumberFormat('tr-TR')` kullanır, boş/geçersiz değerde `—` döner):
     - `formatNumber(deger, ondalik = 0)` → `1.234,5`
     - `formatMoney(deger, ondalik = 2)` → `1.234.567,89 TL`
     - `formatPercent(deger, ondalik = 1, olcek: 'yuzde' | 'oran' = 'yuzde')` → `%12,5` (`olcek='oran'` ise değer 100 ile çarpılır)
     - `formatHours(saat)` → `7,5 saat`
     - `formatDate` ve `formatDateTime` zaten var; çıktılarının `GG.AA.YYYY` ve `GG.AA.YYYY SS:DD` olduğunu doğrulayan test yaz.
  2. `MoneyText`, `PercentText`, `DateDisplay` bileşenleri bu fonksiyonları kullanır. Hiç kullanılmayan `PercentInput` ve `PercentText` (envanter: kullanılmıyor) yüzde gösteren tüm ekranlarda devreye alınır.
  3. Elle biçimlendirme yapan her satır bu fonksiyonlara çevrilir. Yalnızca hesaplama amaçlı `toFixed` (sonucu ekrana yazılmayan) `Math.round(x * 100) / 100` biçimine çevrilir.
  4. Backend'de kullanıcıya dönen metinlerde (bildirim, e-posta, PDF/Word) aynı biçim için `backend/src/common/format.util.ts` oluşturulur ve aynı fonksiyonlar yazılır.
  5. Tarih girişlerinde `DatePicker` bileşeni kullanılır; kullanıcı `GG.AA.YYYY` girer.
- **Kabul ölçütü:** Kabul komutu: `grep -rnE "toFixed\(|toLocaleDateString\(|toLocaleString\(|toISOString\(\)\.(split|slice|substring)" frontend/app frontend/components` sonuç vermez. 99 ekranda ondalık nokta ve ISO tarih görünmez.
- **Bağımlılık:** —

## A-04 — Zamanlanmış işlerin merkezi yönetimi

- **Öncelik:** ORTA
- **Yer:** Koda gömülü zamanlamalar:

  | Dosya | Zaman | İş |
  |---|---|---|
  | `backend/src/audit/ethics.service.ts` | 03:00 her gün | Etik bildirim süre/temizlik işi |
  | `backend/src/audit/ethics.service.ts` | 09:00 her gün | Etik hatırlatma |
  | `backend/src/audit/escalation.service.ts` | 08:00 her gün | Bulgu eskalasyonu |
  | `backend/src/audit/cron.service.ts` | 09:00 her gün | Bulgu termin hatırlatma |
  | `backend/src/audit/cron.service.ts` | Pazartesi 08:00 | Haftalık özet |
  | `backend/src/audit/audit.service.ts` | 00:00 her gün | Çöp kutusu temizliği |
  | `backend/src/audit/kvkk.service.ts` | 00:00 ve 08:00 | Saklama süresi / başvuru |
  | `backend/src/audit/data-retention.service.ts` | 00:00 | Veri saklama |
  | `backend/src/control/control-cron.service.ts` | 00:00 | İç kontrol günlük işleri |
  | `backend/src/risk-engine/risk-cron.service.ts` | 00:00 | Risk hesaplama |
  | `backend/src/sanction/sanction-cron.service.ts` | 06:00 | Liste güncelleme ve tarama |

- **Sorun:** Saatler kodda; değiştirmek için IT'ye kod değişikliği gerekiyor. Altı iş aynı anda (00:00) başlıyor. Bir işin çalışıp çalışmadığı, ne kadar sürdüğü, hata verip vermediği ekrandan görülemiyor.
- **Yapılacak:**
  1. `ScheduledJob` tablosu: `kod` (benzersiz), `ad`, `modul`, `cron`, `etkin` (bool), `sonCalisma`, `sonSure` (ms), `sonDurum` (`is-durum` sözlüğü), `sonHata` (metin). `ScheduledJobRun` tablosu her çalışmayı kayıt altına alır.
  2. `backend/src/common/scheduler/scheduler.service.ts`: uygulama açılışında tablodaki etkin işleri `SchedulerRegistry` ile `CronJob` olarak kaydeder; tablo değişince yeniden kaydeder. Tüm `@Cron(...)` dekoratörleri kaldırılır; işlerin gövdesi `SchedulerService.register('<kod>', handler)` ile bağlanır.
  3. Varsayılan kayıtlar (seed): yukarıdaki tablodaki işler, gece işleri çakışmayacak şekilde: çöp kutusu `00:10`, veri saklama `00:20`, KVKK saklama `00:30`, iç kontrol `00:40`, risk hesaplama `01:00`, etik temizlik `03:00`, MASAK `06:00`, KVKK başvuru `08:00`, eskalasyon `08:15`, haftalık özet `Pazartesi 08:30`, termin hatırlatma `09:00`, etik hatırlatma `09:15`.
  4. Bir iş çalışırken ikinci kez başlatılmaz (tablo satırında `calisiyor` kilidi).
  5. Ayarlar > Zamanlanmış İşler ekranı (Y-09): iş listesi, cron ifadesi yerine seçmeli alanlar ("Her gün", "Haftanın günü", "Saat:dakika"), etkin/pasif anahtarı, "Şimdi Çalıştır", son 30 çalışmanın listesi. Değişiklik `ADMIN:PARAM_EDIT` ile taslak, `ADMIN:PARAM_APPROVE` ile yürürlüğe girer (A-07).
- **Kabul ölçütü:** `grep -rn "@Cron(" backend/src` sonuç vermez. Ayarlar ekranından bir işin saati değiştirildiğinde uygulama yeniden başlatılmadan yeni saatte çalışır.
- **Bağımlılık:** A-07, Y-09

## A-05 — Kalan uçlarda gövde doğrulaması

- **Öncelik:** YÜKSEK
- **Yer:** G-07'de ele alınmayan tüm `@Body() ...: any` uçları (`grep -rn "@Body() [a-zA-Z]*: any" backend/src`).
- **Yapılacak:** Her uç için DTO sınıfı yazılır; sınıflar modül klasöründeki `dto/` altına konur (`audit/dto`, `control/dto`, `risk-engine/dto`, `sanction/dto`, `admin/dto`, `organization/dto`, `profile/dto`, `common/dto`). Servis çağrılarında `...data` yayılımı kaldırılır. `main.ts` içindeki `ValidationPipe` seçeneklerine `forbidNonWhitelisted: true` eklenir.
- **Kabul ölçütü:** `grep -rn "@Body() [a-zA-Z]*: any" backend/src` sonuç vermez. Jest geçer.
- **Bağımlılık:** G-07

## A-06 — Veri modelinde mükerrer ve hatalı tiplerin düzeltilmesi

- **Öncelik:** YÜKSEK
- **Yer:** `backend/prisma/schema.prisma`
- **Sorun ve yapılacak (alt maddeler sırayla, her biri ayrı göç):**
  - **A-06a Metin olarak saklanan tarihler.** Şu alanlar `String` tipinde: `Audit.startDate`, `Audit.endDate`, `AuditPlan.startDate`, `AuditPlan.endDate`, `AuditableUnit.lastAuditDate`, `AuditableUnit.nextAuditDate`, `AuditEducation.date`, `AuditFollowUp.deadline`, `AuditConciliation.responseDate`, `ExtensionRequest.currentDeadline`, `ExtensionRequest.requestedDeadline`, `AuditTimesheet.date`, `User.jobStartDate`, `User.departureDate`. Her biri için: yeni `DateTime?` alan ekle (`<ad>New`), göçte metni tarihe çevir (kabul edilen biçimler `YYYY-MM-DD`, `DD.MM.YYYY`, ISO; çevrilemeyen değerler göç raporuna yazılır ve alan boş bırakılır), kod tüm okuma/yazmalarda yeni alanı kullanacak şekilde güncellenir, eski alan silinir, yeni alanın adı eskisine çevrilir.
  - **A-06b Denetimde çift tarih.** `Audit` modelinde `startDate/endDate` (metin) ile `plannedStartDate/actualStartDate` (tarih) aynı bilgiyi tutuyor. Kalan alanlar: `plannedStartDate`, `plannedEndDate`, `actualStartDate`, `actualEndDate`. `startDate/endDate` kullanan her yer planlanan tarihlere çevrilir ve alanlar silinir.
  - **A-06c Denetim ekibi iki yerde.** `Audit.team` (JSON metin) ile `AuditTeamMember` tablosu. `AuditTeamMember` tek kaynak olur. `team` alanını okuyan/yazan her kod tabloya çevrilir; `governance-config.service.ts` içindeki "team JSON → AuditTeamMember senkronu" kaldırılır; alan silinir. `Audit.supervisor` (metin) silinir, `supervisorId` kalır.
  - **A-06d Denetimde çift birim bağı.** `Audit.unitId` ve `Audit.auditableUnitId`. Denetim evreni kaydı (`auditableUnitId`) tek bağ olur; `unitId` değerleri evrendeki karşılığına taşınır (`AuditableUnit.id`), alan silinir. `audit-risk.service.ts` ve diğer `OR: [{unitId}, {auditableUnitId}]` sorguları sadeleştirilir. `Audit.department` serbest metni teşkilat birimi bağıyla (`orgUnitId`, Y-05) değiştirilir.
  - **A-06e Aksiyon takibi.** `AuditFollowUp`, `FindingAction` ve `ExtensionRequest` aynı işi bölüşüyor. `FindingAction` (aksiyon) + `ActionEvidence` (kanıt) + `ExtensionRequest` (süre uzatma, `findingActionId` bağıyla) kalır. `AuditFollowUp` kayıtları `FindingAction`'a taşınır; model, servisi (`follow-up.service.ts`) ve uçları (`/audit/follow-up*`) silinir; ekranlar `FindingAction` uçlarını kullanır.
  - **A-06f Mutabakat.** `AuditConciliation` ve `ConciliationMessage` iki yapı; ayrıca `ControlDeficiency` içinde bulgu mutabakatının kopyası var. Tek yapı: `Conciliation` (varlık türü `BULGU` | `KONTROL_EKSIKLIGI` | `RISK_UYARISI`, varlık kimliği, durum `mutabakat-durum` sözlüğü) + `ConciliationMessage` (mesaj, ek, yazan, tarih). Eski kayıtlar taşınır, `AuditConciliation` ve `ControlDeficiency` içindeki mutabakat alanları silinir; `conciliation-new.service.ts` ortak servis olur ve `backend/src/common/conciliation/` altına taşınır.
  - **A-06g Kanıt.** `Evidence` (ortak, `kaynakTuru` alanlı) modeli var ama `ActionEvidence`, `RiskActionEvidence`, `ControlActionEvidence` ayrı. Tümü `Evidence`'a taşınır (`kaynakTuru`: `BULGU_AKSIYONU`, `RISK_AKSIYONU`, `KONTROL_AKSIYONU`, `CALISMA_KAGIDI`, `ETIK`); onay alanları (`onayDurumu`, `onaylayanId`, `onayTarihi`, `retGerekcesi`) `Evidence`'a eklenir. Dosya saklama ve indirme tek serviste (`backend/src/common/evidence/`).
  - **A-06h Personel bilgileri.** `User.certifications` (metin) silinir, `UserCertificate` tek kaynak. `AuditEducation` kayıtları `UserTraining`'e taşınır. `User.title` (metin) yerine `jobTitleId` (Y-06), `User.department` yerine `orgUnitId` (Y-05).
  - **A-06i Yaptırım taraması.** `SanctionScreening/SanctionMatch` ile `SanctionScan/SanctionScanResult` iki model. Hangisinin uçlar tarafından kullanıldığı `grep` ile belirlenir; kullanılan kalır (inceleme sırasında `SanctionMatch` aktif), diğerinin kayıtları taşınır ve model silinir.
  - **A-06j Kalite.** `QualityReview/QualityReviewItem/QualityChecklist` ile `QualityMetric/QualityAssessment/QualityAction` iki yapı. `quality.service.ts` hangisini kullanıyorsa o kalır; kullanılmayanın modeli silinir (kayıt varsa taşınır).
  - **A-06k Rapor bölümleri.** `ReportSection`, `ReportFinding`, `ReportIssue` modellerinde `reportId` metin ve yabancı anahtar yok. İlişki (`@relation`) tanımlanır; `turevNo` alanındaki eski önek düzeni (`İS.1.2026/BT`) A-10'daki numaralandırmaya çevrilir.
  - **A-06l Şema içi geliştirici notları.** `schema.prisma` içinde "Note: creatorId mapping missing... Actually, let's keep it simple", "PHAROS AUDIT Son Denetim A1" gibi yorumlar silinir.
- **Kabul ölçütü:** Her alt madde için göç sorunsuz çalışır, `prisma validate` geçer, ilgili ekranlar eski verilerle açılır. Alt madde sonunda silinen alan/model adı `grep` ile kodda aranır, sonuç vermez.
- **Bağımlılık:** A-06d ve A-06h için Y-05/Y-06.

## A-07 — Ortak onay (dört göz) altyapısı ve geçerlilik tarihi

- **Öncelik:** YÜKSEK
- **Yer:** Yeni: `backend/src/common/change-request/`
- **Sorun:** Parametre, eşik, teşkilat, ünvan, iş akışı, rol değişiklikleri tek kişi tarafından yapılıp anında yürürlüğe giriyor (`governance-config.service.ts` yayın varsayılan `true`; `api/risk.controller.ts` `updateLimit`; `admin.service.ts`). Geçerlilik tarihi (ileri tarihte yürürlüğe girme) yok.
- **Yapılacak:**
  1. Genel tablo:
     ```prisma
     model ChangeRequest {
       id             String    @id @default(uuid())
       konu           String    // PARAMETRE | RISK_LIMITI | ORGANIZASYON | UNVAN | IS_AKISI | KULLANICI_ROL | ROL_YETKI | ZAMANLANMIS_IS | AD_GRUP_ESLEME | TEFTIS_AYARI
       modul          String    // AUDIT | CONTROL | RISK | SANCTION | ETHICS | ADMIN
       hedefKimlik    String?
       oncekiJson     String
       sonrakiJson    String
       gerekce        String
       yururlukTarihi DateTime  // varsayılan: onay anı
       talepEdenId    String
       talepTarihi    DateTime  @default(now())
       durum          String    // onay-durum sözlüğü
       karar_verenId  String?
       kararTarihi    DateTime?
       kararNotu      String?
       uygulandi      Boolean   @default(false)
     }
     ```
  2. `ChangeRequestService`: `olustur()`, `onayla(id, kullanıcı, not)`, `reddet(id, kullanıcı, not)`, `geriCek(id, kullanıcı)`. Kurallar: talep eden onaylayamaz; onaycı, `modul` için `PARAM_APPROVE` / `LIMIT_APPROVE` / `ORG_APPROVE` / `ROLE_APPROVE` / `GOVERNANCE_PUBLISH` yetkilerinden konuya uygun olana sahip olmalıdır (eşleme `change-request.rules.ts` içinde sabit tablo); `yururlukTarihi` gelecekteyse onaydan sonra durum `ONAYLANDI` olur ama `uygulandi=false` kalır; her gün 00:05'te çalışan `DEGISIKLIK_UYGULA` zamanlanmış işi yürürlük tarihi gelen talepleri uygular.
  3. Her konu için bir "uygulayıcı" (`apply(konu, hedefKimlik, sonrakiJson)`) yazılır; uygulayıcı ilgili tabloya yazar ve iz kaydı oluşturur.
  4. G-18'deki rol değişikliği talepleri bu tabloyu kullanır (`konu=KULLANICI_ROL` / `ROL_YETKI`); G-18 ayrı tablo oluşturmaz.
  5. Ortak ekran bileşeni: `frontend/components/ui/ChangeRequestPanel.tsx` — önceki/sonraki değerleri yan yana gösterir (değişen alan sarı arka planlı), gerekçe, yürürlük tarihi, Onayla/Reddet butonları. Her ayar ekranının üstünde "Onay bekleyen <n> değişiklik" bağlantısı.
  6. Ayarlar > Onay Bekleyenler ekranı (Y-10): kullanıcının onaylayabileceği tüm talepler.
- **Kabul ölçütü:** Talebi oluşturan kişi onay butonunu görmez ve API `403` döner. İleri tarihli onaylanmış talep, tarihi gelince uygulanır (zamanlanmış iş testi).
- **Bağımlılık:** G-05

## A-08 — Bildirim alıcılarının rol adıyla belirlenmesi

- **Öncelik:** YÜKSEK
- **Yer:** `notificationService.notifyByRole('<görünen ad>', ...)` çağrıları (`grep -rn "notifyByRole(" backend/src`): örnek `sanction.service.ts` (`'Uyum Görevlisi'`, `'Uyum Yöneticisi'`), `control.service.ts` (`'Kontrol Yöneticisi'`).
- **Sorun:** Rolün görünen adı Ayarlar'dan değiştirildiğinde bildirimler kimseye gitmez.
- **Yapılacak:** `notifyByRole` fonksiyonu silinir; yerine `notifyByPermission(modul, eylem, bildirim, kapsam?)` yazılır (yetkiye sahip ve aktif kullanıcıların hepsine gönderir; `kapsam` verilirse `DEPARTMENT` kapsamında ilgili birimle sınırlar). Çağrılar: MASAK eşleşmesi → `SANCTION:MATCH_DECIDE`; kesin eşleşme → `SANCTION:MATCH_APPROVE`; kontrol testi başarısız → `CONTROL:TEST_REVIEW`; diğerleri çağrının bağlamına göre aynı mantıkla.
- **Kabul ölçütü:** `grep -rn "notifyByRole" backend/src` sonuç vermez.
- **Bağımlılık:** G-05

## A-09 — Ölü ve kopya kodun silinmesi

- **Öncelik:** ORTA
- **Yer ve yapılacak:**
  1. `backend/src/audit/audit.service.ts` içinde hiçbir yerden çağrılmayan metotlar silinir (`finding.service.ts`'de güncel kopyaları var): `getAllFindings`, `getFinding`, `checkRecurringFindings`, `createFinding`, `updateFinding`, `getConciliationMessages`, `addConciliationMessage`, `deleteFinding`, `approveDeleteFinding`, `rejectDeleteFinding`, `acceptRisk`, `notifyFinding`, `getExtensionRequests`, `createExtensionRequest`, `handleExtensionRequest`, `getReportWithHistory`, `updateEthicsReport`, `closeEthicsReport`, `generateReport`, `reviewWorkpaper`, `deleteFollowUp`, `getDeletedAudits`, `getDeletedFindings`, `restoreAudit`, `restoreFinding`, `permanentDeleteAudit`, `permanentDeleteFinding`. Silmeden önce her metot için `grep -rn "\.<metot>(" backend/src` çalıştırılır; çağrı bulunursa o metot silinmez ve `uygulama-notlari.md`'ye yazılır.
  2. Hiçbir yerden kullanılmayan frontend bileşenleri silinir: `DpdPieChart`, `LiquidityStressChart`, `ui/FileChip`, `ui/RadioGroup`, `risk/RiskCockpit`, `risk/RiskHeader`, `audit/modals/ConciliationResponseModal`, `audit/modals/FollowUpDetailModal`, `audit/modals/ConciliationViewModal`, `audit/modals/ActionModal`, `audit/modals/FollowUpModal`, `audit/modals/ResolveOverdueModal`, `audit/DocumentHistoryModal`, `audit/EducationActionButtons`, `audit/FindingsTabs`, `audit/IndependenceActionButtons`, `UserInfo`, `KpiCard`, `SearchableSelect`, `AppHeader`, `ProjectionChart`, `AlertBadge`. (`ui/PercentText`, `ui/PercentInput` silinmez; A-03'te kullanılır.) Silmeden önce `grep -rn "<BileşenAdı>" frontend --include=*.tsx --include=*.ts` sıfır sonuç vermelidir.
  3. Başka dosyaya yönlendirmekten ibaret kalıntılar silinir ve çağıranlar asıl dosyayı içe aktarır: `components/ConfirmModal.tsx` (asıl: `components/ui/ConfirmModal.tsx`), `components/RiskSidebar.tsx`, `components/audit/AuditHeader.tsx`.
  4. `frontend/lib/savings-finance-rules.ts` silinir; kurallar backend'den `GET /api/v1/audit/rules/savings-finance` ile okunur (T-02).
  5. `frontend/app/audit/staff/[id]/cv/` yolu silinir (aynı içerik `ozgecmis` sayfasında); bağlantılar `ozgecmis`'e çevrilir.
- **Kabul ölçütü:** Silinen her sembol için `grep` sıfır sonuç; derleme ve testler geçer.
- **Bağımlılık:** A-06e (follow-up silinmesi), T-02

## A-10 — Kayıt numaraları (denetim, bulgu, eksiklik, rapor kodları)

- **Öncelik:** YÜKSEK
- **Yer:** `audit.service.ts` `generateAuditCode`, bulgu kodu üretimi (`finding.service.ts`), `control.service.ts` `createControlTest` içinde `EKS-2026-${count+1}`, rapor numaraları (`report-generator.service.ts`, `partial-report.service.ts`), `backend/scripts/backfill-audit-codes.js`.
- **Sorun:** Ekranda denetim kodları birbirinden farklı biçimlerde: `DAN.01.2026`, `BİR.02.2026`, `SÜR.01.2026`, `İR.03.2024`, `ŞT.03.2024`, `İS.1.2026`, `DEN-2024-001`; merkezi tanım (`common/report-types.ts`) `ŞUB-2026-01` biçimini söylüyor. Bulgu kodu bazen `BUL-001`, bazen ham kimlik (`#cmxtc8x`), bazen boş. Kodlar `count()+1` ile üretildiği için eşzamanlı kayıtta aynı kod iki kayda verilebiliyor, silme sonrası çakışıyor. İç kontrol eksiklik kodunda yıl `2026` sabit.
- **Yapılacak:**
  1. `NumberSequence` tablosu: `anahtar` (örnek `DENETIM:ŞUB:2026`), `sonDeger`. `backend/src/common/sequence/sequence.service.ts` → `next(anahtar)` işlem içinde satır kilidiyle artırır.
  2. Biçimler Ayarlar'dan okunur (Y-02 parametreleri), varsayılanlar:
     - Denetim: `{ONEK}-{YIL}-{SIRA:2}` → `ŞUB-2026-01` (önek `report-types.ts`'deki rapor türü öneki; yönetişimden okunuyor, korunur)
     - Bulgu: `{DENETIM_KODU}/B{SIRA:2}` → `ŞUB-2026-01/B03`
     - Kontrol eksikliği: `EKS-{YIL}-{SIRA:3}` → `EKS-2026-014` (yıl kaydın oluşturulduğu yıl)
     - Risk uyarısı: `RU-{YIL}-{SIRA:4}`
     - Etik bildirim iç numarası (takip kodundan ayrı): `ETK-{YIL}-{SIRA:3}`
  3. Kod, kayıt oluşturulurken bir kez verilir ve değişmez; kayıt silinse bile numara yeniden kullanılmaz.
  4. Var olan kayıtlar için göç: kodu boş ya da biçim dışı kayıtlara yeni biçimde kod verilir; eski kod `eskiKod` alanında saklanır ve detay ekranında "Eski kod" olarak gösterilir. `backend/scripts/backfill-audit-codes.js` bu göçün yerine geçtiği için silinir.
  5. Ekranda kod gösteren her yer `CodeBadge` bileşenini kullanır; kod yoksa `—` gösterilir (ham kimlik asla gösterilmez).
- **Kabul ölçütü:** 50 eşzamanlı bulgu oluşturma testinde kod tekrarı yok. Ekranda `#` ile başlayan ham kimlik görünmez.
- **Bağımlılık:** Y-02

## A-11 — Resmi çıktı (PDF/Word) motorunun tekleştirilmesi

- **Öncelik:** YÜKSEK
- **Yer:** Frontend: `lib/pdf-export.ts`, `lib/pdf-theme.ts`, `lib/word-generator.ts`, `lib/export-utils.ts`, `lib/profile-cv-pdf.ts`, `lib/audit-official-letters.ts`. Backend: `audit/pdf-report.service.ts`, `audit/word-report.service.ts`, `audit/report-generator.service.ts`, `audit/partial-report.service.ts`. Yazı tipleri: `frontend/public/fonts/Arial-*.ttf` ve backend `assets` klasöründeki Arial dosyaları.
- **Sorun:**
  - Aynı türden belgeler iki ayrı motorda (tarayıcıda jsPDF/docx, sunucuda pdfkit/docx-docxtemplater) üretiliyor; görünüm ve içerik farklılaşıyor.
  - `pdf-theme.ts`: Arial yüklenemezse sessizce helvetica'ya geçip Türkçe karakterleri siliyor (`sanitizePdfText`: ş→s, ı→i, İ→I). Resmi raporda "Teftis Kurulu" yazabilir.
  - Arial, Microsoft'a ait lisanslı bir yazı tipidir; dosyalarının repoda dağıtılması lisans sorunu doğurur.
- **Yapılacak:**
  1. Resmi belgeler (denetim raporu, kısmi rapor, bilgi notu, bulgu tebliğ yazısı, resmi yazılar, iç kontrol raporu, risk resmi raporları, MASAK raporları, etik sonuç raporu, özgeçmiş) yalnızca backend'de üretilir. Frontend bu belgeler için `apiDownload` çağırır. Frontend'de yalnızca tablo dışa aktarımı (Excel) kalır.
  2. Backend'de `backend/src/common/documents/` altında tek bir belge motoru: `PdfBuilder` (pdfkit) ve `WordBuilder` (docx). Ortak öğeler tek yerde: kapak, kurum logosu ve tescilli ünvanı (Ayarlar'dan), üst bilgi (belge adı, kod), alt bilgi (sayfa `n / toplam`, gizlilik derecesi, üretim tarihi), başlık düzeyleri, tablo stili, imza bloğu. Renkler `common/brand-colors.ts`'den.
  3. Yazı tipi: yazı tipi dosya yolu `PDF_FONT_REGULAR_PATH` ve `PDF_FONT_BOLD_PATH` ortam değişkenlerinden okunur. Repoda varsayılan olarak açık lisanslı **Noto Sans** (SIL Open Font License) `backend/assets/fonts/NotoSans-Regular.ttf`, `NotoSans-Bold.ttf` bulunur. Kurum Arial lisansına sahipse IT bu değişkenlerle Arial'i gösterir. Arial dosyaları repodan silinir.
  4. Yazı tipi yüklenemezse belge üretilmez ve kullanıcıya şu hata döner: `Belge yazı tipi yüklenemediği için oluşturulamadı. Lütfen sistem yöneticisine bildirin.` `sanitizePdfText` fonksiyonu silinir.
  5. Frontend'deki PDF/Word üretim dosyaları (madde başında listelenen frontend dosyaları), içerdikleri belge türleri backend'e taşındıktan sonra silinir. Taşıma sırası: (a) denetim raporu, (b) kısmi rapor, (c) bulgu tebliğ yazısı ve resmi yazılar (`audit-official-letters.ts`), (d) iç kontrol raporu, (e) özgeçmiş, (f) diğerleri.
  6. Her belge türü için örnek çıktı `docs/plan/ekler/ornek-ciktilar/` altına konmaz (gerçek veri riski); bunun yerine `backend/src/common/documents/__tests__/` altında örnek veriyle üretilen belgenin metninde Türkçe karakterlerin (`ğüşıöçĞÜŞİÖÇ`) bulunduğunu doğrulayan test yazılır.
- **Kabul ölçütü:** `grep -rn "jspdf\|from 'docx'" frontend` sonuç vermez (Excel dışa aktarımı hariç). Yazı tipi yolu yanlış verildiğinde belge üretimi Türkçe hata mesajıyla durur. Repoda `Arial` adlı yazı tipi dosyası yoktur.
- **Bağımlılık:** A-12

## A-12 — Excel dışa aktarma

- **Öncelik:** ORTA
- **Yer:** `frontend/lib/export-utils.ts` ve sayfalardaki "Dışa Aktar" butonları
- **Yapılacak:** Tek fonksiyon: `exportTableToExcel({ dosyaAdi, sayfaAdi, sutunlar: [{ baslik, alan, tur: 'metin'|'sayi'|'para'|'yuzde'|'tarih'|'durum' }], satirlar })`. Kurallar: başlık satırı kalın ve dondurulmuş; `para` hücreleri `#.##0,00 "TL"`, `yuzde` `%0,0`, `tarih` `gg.aa.yyyy` hücre biçiminde gerçek sayı/tarih olarak yazılır (metin değil); `durum` sözlükten Türkçe ada çevrilir; dosya adı `<Sayfa adı>_<GG.AA.YYYY>.xlsx`; ilk satırın üstüne kurum ünvanı, rapor adı ve üretim tarihi/kullanıcı bilgisi yazılır. Tüm "Dışa Aktar" butonları bu fonksiyonu kullanır.
- **Kabul ölçütü:** Dışa aktarılan dosya Excel'de açıldığında tutar sütunu toplanabilir (sayı biçiminde), tarihler sıralanabilir.
- **Bağımlılık:** G-22 (exceljs)

## A-13 — Hata mesajlarının tek yerden çevrilmesi

- **Öncelik:** ORTA
- **Yer:** `backend/src/common/http-exception.filter.ts`, `frontend/lib/error-utils.ts`
- **Yapılacak:** Prisma hataları filtrede Türkçe mesaja çevrilir: `P2002` → `Bu kayıt zaten mevcut.`; `P2025` → `Kayıt bulunamadı.`; `P2003` → `Bu kayıt başka kayıtlarla ilişkili olduğu için işlem yapılamadı.`; diğer tüm beklenmeyen hatalar → `İşlem sırasında beklenmeyen bir hata oluştu.` (ayrıntı yalnızca sunucu günlüğüne). Servislerde `throw new Error('...')` ile atılan ve kullanıcıya ulaşan hatalar uygun Nest istisnasına çevrilir (`BadRequestException`, `NotFoundException` vb.). `ValidationPipe` hata mesajları için Türkçe karşılıklar `common/validation-messages.ts` içinde tanımlanır ve DTO dekoratörlerinde `message` olarak verilir.
- **Kabul ölçütü:** Kullanıcıya İngilizce hata mesajı ulaşmaz (Prisma, class-validator ve Node hataları dahil).
- **Bağımlılık:** A-05

## A-14 — Yapay zekâ yardımcısı (yerel dil modeli)

> **24.12.2026 kararı:** Bu bölüm kaldırıldı. Yardımcının sohbet ve çözümleme uçları çalışmıyordu, ekran koda gömülü metinleri çözümleme sonucu gibi gösteriyordu. Yerine bulgu yazarken kurumun kendi belgelerinde arayan "Dayanak Bul" geldi (`backend/src/documents/dayanak.ts`); dil modeli gerektirmez.

- **Öncelik:** ORTA
- **Yer:** `backend/src/pharos/pharos.service.ts`, `pharos.controller.ts` (`enhance`, `analyze-finding`, `rag-context`, `chat`, `knowledge-base/*`), `frontend/lib/ai-service.ts`, `frontend/app/audit/findings/[id]/page.tsx` ("yapay zekâ önerileri"), bağımlılıklar `@langchain/*`, `langchain`, `@xenova/transformers`.
- **Sorun:** Kurum içinde kurulacak bir dil modeli sunucusuna (Ollama) bağlanıyor; ortam değişkeni adı `AUDITRON_AI_URL` (eski ürün adı). Özelliğin açık/kapalı olduğu ayardan yönetilemiyor; sunucu yoksa ekran hata veriyor. `langchain` paketleri kullanılmıyorsa gereksiz.
- **Yapılacak:**
  1. Ortam değişkeni adları `YAPAY_ZEKA_URL`, `YAPAY_ZEKA_MODEL` olur; `.env.example`'da boş.
  2. Ayarlar parametresi `YAPAY_ZEKA_ETKIN` (varsayılan `false`). `false` iken yapay zekâ butonları ve menüleri hiç görünmez, uçlar `404` döner.
  3. Yapay zekâ çıktısı hiçbir kayda otomatik yazılmaz; kullanıcı "Öneriyi Uygula" demeden alanlar değişmez. Öneri paneli başlığı: `Öneri (yapay zekâ ile üretildi — kontrol edilmeden kullanılmamalıdır)`.
  4. Yapay zekâya gönderilen metinlerde müşteri kimlik bilgisi bulunmaz: gönderimden önce G-13'teki maskeleme uygulanır.
  5. `grep -rn "langchain" backend/src` sonuç vermiyorsa `@langchain/community`, `@langchain/core`, `langchain` bağımlılıkları kaldırılır.
- **Kabul ölçütü:** `YAPAY_ZEKA_ETKIN=false` iken bulgu detayında yapay zekâ ile ilgili hiçbir öğe görünmez. Kodda `AUDITRON` geçmez.
- **Bağımlılık:** Y-02
