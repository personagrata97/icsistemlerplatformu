# Faz 4 — Teftiş Modülü

Kısaltma: **T**. Faz 1-3 bittikten sonra başlar. T-01 ve T-02 sayısal doğruluk hatası olduğu için Faz 1 ile aynı anda da yapılabilir (bağımlılıkları yoktur).

Teftiş modülü platformun en olgun bölümüdür; denetim evreni, risk esaslı plan, program onayı, çalışma kâğıdı gözden geçirme, örnekleme, bulgu onay zinciri (gözetim → yönetici), mutabakat, aksiyon ve kanıt takibi, süre uzatma, eskalasyon, kalite güvence, bağımsızlık beyanı, zaman çizelgesi, kısmi rapor ve resmi raporlama mevcuttur. Aşağıdaki maddeler var olanı bozmadan eksik ve hatalı yerleri düzeltir.

---

## T-01 — Örneklem büyüklüğü hesabı (sayısal hata)

- **Öncelik:** KRİTİK
- **Yer:**
  - `backend/src/audit/sampling.service.ts` `calculateSampleSize` (yaklaşık 351-387. satırlar)
  - `frontend/app/audit/sampling/page.tsx` `calculateSampleSizeValue` (yaklaşık 329-343. satırlar)
  - `frontend/app/audit/sampling/page.tsx` plan düzenleme penceresindeki hesap butonu (yaklaşık 1150-1165. satırlar)
- **Sorun:**
  1. Aynı girdiye üç farklı sonuç veren üç formül var: backend beklenen hata girilmemişse `p=0,5`, girilmişse en az `0,0001`; frontend birinci formül `p` en az `0,01`, `e` en az `0,005`; frontend ikinci formül `p=0,5` sabit.
  2. Backend'de beklenen hata `%0` girildiğinde `p=0,0001` olur ve %95 güven / %5 tolere edilebilir hata için örneklem **1** çıkar. Bu, kontrol testinde tek kayda bakıp kontrolü etkin saymak demektir.
  3. Kontrol testlerinde kullanılan nitelik örneklemesi için normal dağılım yaklaşımı (`n = Z²·p·(1−p)/e²`) uygun değildir; bu formül bir oranı tahmin etmek içindir ve düşük hata oranlarında yanlış sonuç verir. Nitelik örneklemesinde örneklem büyüklüğü binom dağılımıyla bulunur.
  4. Z değeri basamaklı seçiliyor (%97 girilirse 1,96 kullanılıyor) ve tablo iki yerde kopya.
- **Yapılacak:**
  1. `backend/src/audit/sampling/sampling-math.ts` dosyasını oluştur. Bu dosya tüm örneklem hesaplarının tek kaynağıdır ve dış bağımlılık içermez. İçine şu fonksiyonları yaz:
     - `binomCdf(k: number, n: number, p: number): number` — `P(X ≤ k)`, X ~ Binom(n, p). Sayısal kararlılık için logaritmik toplam kullan (`lgamma` yaz: Lanczos yaklaşımı).
     - `attributeSampleSize(params: { guvenDuzeyi: number; tolereEdilebilirOran: number; beklenenOran: number; evren?: number }): { orneklem: number; izinVerilenSapma: number }`
       Algoritma: `n` = 1'den başlayarak artır; her `n` için izin verilen sapma sayısı `k` şöyle bulunur: `beklenenOran = 0` ise `k = 0`, değilse `k = ceil(n × beklenenOran)`; `binomCdf(k, n, tolereEdilebilirOran) ≤ 1 − guvenDuzeyi` sağlanan ilk `n` sonuçtur. Üst sınır 5.000; aşılırsa `BadRequestException('Girilen değerlerle örneklem büyüklüğü 5.000'i aşıyor. Tolere edilebilir oranı artırın veya beklenen oranı düşürün.')`. `beklenenOran >= tolereEdilebilirOran` ise `BadRequestException('Beklenen sapma oranı tolere edilebilir orandan küçük olmalıdır.')`. `evren` verilmişse ve `evren < 5000` ise sonuç sonlu evren düzeltmesiyle küçültülür: `n' = ceil(n / (1 + (n − 1) / evren))`; `n' > evren` olamaz.
     - `attributeUpperLimit(params: { orneklem: number; sapma: number; guvenDuzeyi: number }): number` — tek yönlü Clopper-Pearson üst sınırı: `binomCdf(sapma, orneklem, p) = 1 − guvenDuzeyi` denklemini sağlayan `p`, ikiye bölme (bisection) yöntemiyle, `1e-7` hassasiyetle bulunur. `sapma = orneklem` ise `1` döner.
     - `proportionSampleSize(...)` — yalnızca "oran tahmini" amaçlı örneklemler için mevcut normal yaklaşım formülü korunur ve buraya taşınır (Z değeri `zFromConfidence(güven)` fonksiyonuyla, ters normal dağılım yaklaşımıyla — Acklam algoritması — hesaplanır, tablo kullanılmaz).
     - `musSampleSize(params: { defterDegeri: number; tolereEdilebilirTutar: number; beklenenTutar: number; guvenDuzeyi: number }): number` — parasal birim örneklemesi: güvenilirlik katsayısı `R` = Poisson dağılımında `P(X ≤ 0 | λ) = 1 − güven` sağlayan `λ` (`−ln(1−güven)`); genişletme katsayısı `1,6` (beklenen tutar > 0 ise); `n = ceil(defterDegeri × R / (tolereEdilebilirTutar − beklenenTutar × 1,6))`. Payda ≤ 0 ise `BadRequestException('Beklenen hata tutarı tolere edilebilir tutara göre çok yüksek.')`.
  2. `sampling.service.ts` içindeki `calculateSampleSize` bu fonksiyonları çağıracak şekilde yeniden yazılır. Uç gövdesine `yontem: 'NITELIK' | 'ORAN' | 'MUS'` alanı eklenir; varsayılan `NITELIK`.
  3. Frontend'deki iki hesap kaldırılır; ekran, değer değiştikçe (300 ms gecikmeyle) `POST /api/v1/audit/sampling/calculate-size` ucunu çağırır ve sonucu gösterir. Frontend'de örneklem formülü kalmaz.
  4. Ekranda sonucun altında şu açıklama gösterilir (değerler doldurulur): `%95 güven düzeyinde, tolere edilebilir sapma oranı %5 ve beklenen sapma oranı %0 için gereken örneklem büyüklüğü 59'dur. Örneklemde en fazla 0 sapma bulunursa kontrol etkin kabul edilebilir.`
  5. Güven düzeyi seçenekleri: `%90`, `%95`, `%99` (serbest giriş yok). Seçenekler Ayarlar > Teftiş Ayarları > Örnekleme'den gelir (yönetişim yapısında `sampling` bölümü zaten var).
  6. `backend/src/audit/sampling/sampling-math.spec.ts` dosyasında aşağıdaki beklenen değerler test edilir (bunlar binom dağılımının bilinen sonuçlarıdır):

     | Güven | Tolere edilebilir | Beklenen | Beklenen örneklem |
     |---|---|---|---|
     | %95 | %5 | %0 | 59 |
     | %90 | %5 | %0 | 45 |
     | %95 | %10 | %0 | 29 |
     | %99 | %5 | %0 | 90 |
     | %95 | %5 | %1 | 93 |
     | %90 | %10 | %0 | 22 |
     | %95 | %5 | %2 | 181 |
     | %90 | %5 | %1 | 77 |

     Ayrıca: `attributeUpperLimit({orneklem: 59, sapma: 0, guvenDuzeyi: 0.95})` sonucu `0,0495` ile `0,0510` arasındadır; `musSampleSize({defterDegeri: 1000000, tolereEdilebilirTutar: 50000, beklenenTutar: 0, guvenDuzeyi: 0.95})` sonucu `60`'tır.
- **Kabul ölçütü:** Tablodaki testler geçer. `grep -rnE "1\.96|2\.576|1\.645" frontend backend/src` yalnızca test dosyalarında sonuç verir. Ekranda %0 beklenen hata ile 1 örneklem çıkmaz.
- **Bağımlılık:** —

## T-02 — Mevzuat kural kütüphanesi ile örneklem motorunun uyuşmaması (sayısal hata)

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/audit/savings-finance-rules.ts` (kural tanımları), `backend/src/audit/sampling.service.ts` (kural denetimi; `selectedRule.id === '...'` koşulları, yaklaşık 1040-1360. satırlar), `frontend/lib/savings-finance-rules.ts` (kopya)
- **Sorun:** Örneklem motoru kural kimliklerini kütüphanedekinden farklı yazıyor. Müfettiş aşağıdaki kurallardan birini seçtiğinde koşul (`!selectedRule || selectedRule.id === '<motordaki kimlik>'`) hiç sağlanmadığı için o kuralın denetimi **çalışmıyor** ve ihlal listesi boş geliyor:

  | Motordaki kimlik | Kütüphanedeki kimlik |
  |---|---|
  | `KURAL_02_AZAMI_SOZLESME_TUTAR_SINIRI` | `KURAL_02_AZAMI_SOZLESME_TUTAR_TAVANI` |
  | `KURAL_03_YUKSEK_TUTARLI_SOZLESMELER_VE_PORTFOY_KOTASI` | `KURAL_03_YUKSEK_TUTARLI_SOZLESME_ESIGI_VE_KOTA` |
  | `KURAL_13_CAYMA_14_GUN_IADE` ve `KURAL_14_FESIH_6_AY_IADE` | `KURAL_13_CAYMA_14_GUN_VE_FESIH_6_AY_IADE` (tek kural) |
  | `KURAL_15_TAHSISAT_10_IS_GUNU_VE_KONU_DEGISIKLIGI` | `KURAL_14_TAHSISAT_10_IS_GUNU_VE_KONU_DEGISIKLIGI` |
  | `KURAL_16_SOZLESMESIZ_TAHSILAT_VE_UCUNCU_TARAF` | `KURAL_15_SOZLESMESIZ_TAHSILAT_PROMOSYON_ACENTE_YASAGI` |
  | — (motorda yok) | `KURAL_16_LIKIDITE_YETERLILIK_ORANI_TEBLIGI` |
  | — (motorda yok) | `KURAL_17_KORUYUCU_FINANSAL_RASYOLAR_VE_SUBE_OZKAYNAK` |

  Ayrıca kütüphane frontend'de kopyalanmış (iki kopya arasında 28 satır fark var).
- **Yapılacak:**
  1. `savings-finance-rules.ts` içinde her kurala `kimlik` sabitleri tanımla: `export const KURAL = { K02: 'KURAL_02_AZAMI_SOZLESME_TUTAR_TAVANI', ... } as const;` (kütüphanedeki kimlikler esastır; değiştirilmez).
  2. `sampling.service.ts` içindeki tüm `selectedRule.id === '...'` karşılaştırmaları bu sabitlerle yazılır. 13 numaralı kural tek kural olduğu için motordaki iki denetim (`CAYMA_14_GUN` ve `FESIH_6_AY`) aynı kural kimliğine bağlanır.
  3. Kural denetimleri kural başına bir fonksiyona ayrılır: `backend/src/audit/sampling/rules/k02-azami-tutar.ts` … Her fonksiyon `(satir, parametreler) => Ihlal[]` imzasında olur ve kuralın eşik değerlerini kural kaydındaki dönem parametrelerinden okur (kütüphanede dönem bazlı eşikler zaten var: "Önceki Dönem" / güncel dönem). Eşik değeri fonksiyon içine yazılmaz.
  4. `KURAL_16` ve `KURAL_17` için örneklem verisinden denetlenebilir bir koşul yoksa (bu kurallar şirket düzeyi oranlarla ilgilidir) kural seçim listesinde "Bu kural örneklem verisiyle değil, Risk Yönetimi modülündeki hesaplamayla izlenir" açıklamasıyla seçilemez (devre dışı) gösterilir.
  5. Kütüphane frontend'den silinir; ekran `GET /api/v1/audit/rules/savings-finance` ile okur.
  6. Kural metinleri ve eşik değerleri bu maddede **değiştirilmez**; içerik doğruluğu `13-mevzuat-sorulari.md` MS-07'ye bağlıdır.
  7. Test: `backend/src/audit/sampling/rules/*.spec.ts` — her kural için en az bir ihlal eden ve bir ihlal etmeyen örnek satır. Ayrıca `sampling.service.spec.ts`'ye, kütüphanedeki her kural kimliğinin motorda bir denetim fonksiyonuna ya da "devre dışı" işaretine bağlı olduğunu doğrulayan test eklenir (kimlik uyuşmazlığı bir daha oluşamaz).
- **Kabul ölçütü:** Her kural tek tek seçildiğinde, ihlal içeren örnek veriyle ihlal listesi dolu gelir. Frontend'de `savings-finance-rules.ts` yoktur.
- **Bağımlılık:** —

## T-03 — Örneklem sonucunun değerlendirilmesi

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/audit/sampling.service.ts` sonuç değerlendirme fonksiyonu (`sampleSize, populationSize, deviationsFound, confidenceLevel, tolerableErrorRate` parametreli; yaklaşık 875-930. satırlar)
- **Sorun:** Hiç sapma bulunmadığında kesinlik `0` hesaplanıyor, üst sapma oranı `%0` çıkıyor ve sonuç her zaman "Yeterli" oluyor. Oysa 59 kayıtta 0 sapma bulunmasının anlamı "gerçek sapma oranı %95 güvenle en fazla %5'tir" demektir, "%0'dır" değil.
- **Yapılacak:**
  1. Üst sapma oranı `attributeUpperLimit` (T-01) ile hesaplanır.
  2. Sonuç: üst sapma oranı ≤ tolere edilebilir oran ise `Kontrole güvenilebilir`; değilse `Kontrole güvenilemez`. "Yeterli / Yetersiz" ifadeleri kaldırılır.
  3. Ekranda şu cümle gösterilir: `<n> kayıtlık örneklemde <k> sapma bulunmuştur. %<güven> güven düzeyinde evrendeki sapma oranının üst sınırı %<üst sınır>'dir. Bu değer tolere edilebilir oran olan %<tolere>'in <altındadır/üstündedir>; kontrole <güvenilebilir/güvenilemez>.`
  4. "Evrene yansıtılan tahmini hata sayısı" `round(üst sınır × evren)` olarak gösterilir ve adı `Evrendeki tahmini en fazla sapma sayısı` olur.
  5. "Kontrole güvenilemez" sonucunda ekranda `Bulgu Oluştur` butonu görünür; tıklanınca bulgu formu örneklem bilgileri (örneklem kodu, sapma sayısı, sapmalı kayıtlar) dolu olarak açılır.
- **Kabul ölçütü:** 59 örneklem, 0 sapma, %95, %5 → "güvenilebilir", üst sınır yaklaşık %4,95-5,10. 59 örneklem, 2 sapma → "güvenilemez". Testlerle doğrulanır.
- **Bağımlılık:** T-01

## T-04 — Örneklem seçiminin tekrar üretilebilir olması

- **Öncelik:** YÜKSEK
- **Yer:** `sampling.service.ts` içindeki tüm `.sort(() => 0.5 - Math.random())` ve `Math.random()` kullanımları (rastgele, sistematik, tabakalı, MUS, küme seçimleri)
- **Sorun:** `sort(() => 0.5 − Math.random())` yanlı bir karıştırmadır (her kaydın seçilme olasılığı eşit değildir). Rastgelelik tohumu kaydedilmediği için aynı seçim tekrar üretilemez; denetim kanıtı olarak "bu örneklem nasıl seçildi" sorusu yanıtsız kalır.
- **Yapılacak:**
  1. `sampling-math.ts` içine tohumlu sözde rastgele sayı üreteci ekle: `createRng(tohum: number)` — `mulberry32` algoritması. Fisher-Yates karıştırma: `shuffle<T>(dizi: T[], rng)`.
  2. Her örneklem çalıştırmasında tohum `crypto.randomInt(1, 2**31 − 1)` ile üretilir ve `AuditSample` kaydında `tohum` alanına yazılır (alan yoksa şemaya `Int?` olarak eklenir). Seçimde kullanılan yöntem, parametreler, evren dosyasının SHA-256 özeti ve evren kayıt sayısı da kayda yazılır.
  3. Sistematik seçimde başlangıç noktası ve MUS'ta rastgele başlangıç aynı üreteçle seçilir. MUS seçimi sistematik aralıklı PPS yöntemine çevrilir: `aralık = toplam tutar / n`, rastgele başlangıç `[0, aralık)`, kümülatif tutar her aralık noktasını geçtiğinde o kayıt seçilir; tutarı aralıktan büyük kayıtlar "kesin seçilen" olarak işaretlenir.
  4. Örneklem detayında "Seçimi Doğrula" butonu: aynı evren dosyası yeniden yüklendiğinde, kayıtlı tohum ve parametrelerle seçim tekrar yapılır ve sonucun aynı olup olmadığı gösterilir (`Seçim doğrulandı: aynı <n> kayıt seçildi.` ya da `Seçim farklı: evren dosyası değişmiş olabilir.`).
  5. JSON gövdeli `generateAdvancedSample` ucu kaldırılır (G-16); yalnızca dosyalı uç kalır.
- **Kabul ölçütü:** Aynı dosya ve tohumla iki çalıştırma aynı kayıtları seçer (test). `grep -n "Math.random" backend/src/audit/sampling*` sonuç vermez. 10.000 tekrarlı testte her kaydın seçilme sıklığı beklenen değerden %5'ten fazla sapmaz.
- **Bağımlılık:** T-01

## T-05 — Bulgu Takip Prosedürü kurallarında koda gömülü değerler

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/audit/finding-policy.validator.ts`
- **Sorun:** Süre matrisi yönetişim ayarından okunuyor (iyi), ancak şu değerler koda gömülü: şube bulguları için 60 gün (`60 + branchBonusDays`); süre matrisi üzerine gizli +5 gün tolerans; süre uzatma sınırları (Kritik 30, Yüksek 90, Orta 180, Düşük 270 gün; en fazla 2 uzatma; 2. uzatmada genel müdür yardımcısı onayı); hata mesajlarındaki madde numaraları ("Madde 56", "Madde 195"). Prosedür değiştiğinde kod değişikliği gerekir. Geçersiz tarih girildiğinde doğrulama sessizce geçiyor. Gün farkı saat farkından etkileniyor (`Math.ceil(ms / gün)`).
- **Yapılacak:**
  1. Yönetişim yapısının `findingPolicy` bölümüne (`backend/src/common/governance-config.types.ts`) şu alanları ekle; varsayılan değerleri **bugünkü koddaki değerlerle aynı** olsun: `subeAzamiGun: 60`, `matrisToleransGun: 5`, `uzatmaAzamiSayi: 2`, `uzatmaIlkAzamiGun: { Kritik: 30, Yüksek: 90, Orta: 180, Düşük: 270 }`, `uzatmaIkinciOnayUnvani: 'Genel Müdür Yardımcısı'`, `prosedurMaddeNo: { yilSonu: '56', subeSuresi: '56', uzatma: '195' }`.
  2. Validator bu alanları okur; koddaki sabitler silinir.
  3. Hata mesajları madde numarasını ayardan alır: `Bulgu Takip Prosedürü Madde ${prosedurMaddeNo.uzatma}: ...`.
  4. Geçersiz tarih → `BadRequestException('Geçersiz termin tarihi.')`.
  5. Gün farkı yalnızca takvim günü olarak hesaplanır: her iki tarih `Europe/Istanbul` saat diliminde gün başına yuvarlanır, sonra fark alınır (`backend/src/common/date.util.ts` içine `takvimGunFarki(a, b)` yaz; tüm modüller bunu kullanır).
  6. Teftiş Ayarları ekranında (Y-08) bu alanlar "Bulgu Takip Prosedürü" başlığı altında düzenlenebilir.
  7. Değerlerin doğruluğu `13-mevzuat-sorulari.md` MS-01'e bağlıdır; bu madde değerleri değiştirmez, yalnızca ayara taşır.
- **Kabul ölçütü:** Ayar ekranından şube süresi 90 yapıldığında 75 günlük şube termini kabul edilir (test). Validator dosyasında sayısal sabit kalmaz (`MAX_DAYS_MATRIX` varsayılanı governance varsayılanlarına taşınır).
- **Bağımlılık:** Y-08

## T-06 — Dört göz ilkesinin yöneticiyle atlanabilmesi ve ayara bağlı olması

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/audit/finding.service.ts` `supervisorApprove`, `managerApprove`, `handleExtensionRequest`; `audit.service.ts` program onay fonksiyonları (`supervisorApproveProgram`, `managerApproveProgram`); `reviewWorkpaper` (workpaper.service.ts); yönetişim ayarı `workflow.enforceFourEyesOnApprovals`
- **Sorun:** Kendi hazırladığı bulguyu onaylama engeli `ADMIN` rolündeki kullanıcı için devre dışı (`!this.getRoleCodes(user).includes('ADMIN')`). Ayrıca engel yönetişim ayarıyla tamamen kapatılabiliyor. Dört göz ilkesi teftişin temel kuralıdır; ayarla kapatılmamalıdır.
- **Yapılacak:**
  1. `backend/src/audit/four-eyes.util.ts` oluştur: `assertDifferentPerson(hazirlayanIdleri: string[], onaylayanId: string, mesaj: string)`. Rol istisnası yoktur.
  2. Şu noktalarda çağrılır ve mesajlar şunlardır:
     - Bulgu gözetim onayı: hazırlayan (`submittedById`, `assignedUserId`, `createdById`) ≠ onaylayan → `Kendi hazırladığınız bulguya gözetim onayı veremezsiniz.`
     - Bulgu yönetici onayı: hazırlayan ve gözetim onayını veren ≠ onaylayan → `Hazırladığınız veya gözetim onayı verdiğiniz bulguyu yönetici olarak onaylayamazsınız.` (Kurumda tek yönetici varsa ve aynı kişi gözetim yaptıysa: yöneticinin yerine `AUDIT:FINDING_APPROVE` yetkili başka biri onaylar; yoksa onay verilemez ve mesaj `Bu bulgu için onay verebilecek başka yetkili bulunmuyor.`)
     - Program gözetim ve yönetici onayı: aynı kurallar.
     - Çalışma kâğıdı gözden geçirme: hazırlayan ≠ gözden geçiren.
     - Süre uzatma: talep eden ≠ onaylayan (var; rol istisnası varsa kaldırılır).
     - Silme talebi onayı: talep eden ≠ onaylayan.
  3. `workflow.enforceFourEyesOnApprovals` ayarı yönetişim yapısından ve Teftiş Ayarları ekranından kaldırılır (çekirdek kural, her zaman açık).
- **Kabul ölçütü:** Her noktada aynı kişiyle onay denemesi `403` döner (birim testleri). Kodda `enforceFourEyesOnApprovals` geçmez.
- **Bağımlılık:** G-05

## T-07 — Denetim evreni risk puanı

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/audit/audit-risk.service.ts`
- **Sorun:**
  1. Tüm ağırlıklar koda gömülü: etki/hacim/doğal risk/kontrol/kritiklik/personel ağırlıkları (3/2/2/2/1/1, bölen 33), değişim çarpanı 1,2, zorunlu denetim çarpanı 1,1, bulgu cezaları (kontrole bağlı 15/10/5/2, değil 5/3/1), etik cezaları (öncelik 20/15/8/3, konu 25/10), tarihçe cezası 3/1, test cezası 15, uyarı cezası 15 (yalnızca bu `AuditParameter`'dan), MASAK sinyali `min(20, …)`.
  2. Kontrol etkinliği iki kez sayılıyor: taban puanda (`controlVal × 2`) ve artık risk hesabında indirim katsayısı (0,4/0,7/1,0) olarak.
  3. Cezalar toplanıp 100'de kesildiği için birçok birim tavana vurur ve birimler arasında ayrım kaybolur.
  4. Puanın dökümü saklanmadığı için "bu birim neden 87 puan" sorusu yanıtlanamaz.
  5. Uyarılar birime ad benzerliğiyle bağlanıyor: adında `hazine|finans|risk|operasyon|uyum|genel` geçen her birime sistemik uyarılar ekleniyor (ör. "Genel Müdürlük Arşiv Birimi" de etkilenir).
  6. Etik bildirim türünden "zimmet", "yolsuzluk" gibi kelimeler aranarak puan veriliyor ve etik bildirim sayısı evren puanına giriyor. Evren ekranını gören herkes, bir birimin puanındaki ani artıştan o birim hakkında ihbar olduğunu çıkarabilir.
  7. Risk seviyesi kodu `RED` (İngilizce).
- **Yapılacak:**
  1. Yönetişim yapısına `evrenRiskModeli` bölümü eklenir: `faktorler` (her faktör için ad, ağırlık, değer eşlemesi), `cezalar` (bulgu, tarihçe, kontrol testi, risk uyarısı, MASAK sinyali için birim puan ve **her ceza türü için ayrı tavan**), `etikSinyaliKullan` (varsayılan `false`), `degisimCarpani`, `zorunluDenetimCarpani`. Varsayılanlar bugünkü değerlerdir; yalnızca şu iki değişiklik yapılır: (a) kontrol etkinliği taban puandan çıkarılır, yalnızca artık risk indiriminde kullanılır; (b) ceza türü başına tavan: bulgu 20, tarihçe 10, kontrol testi 15, risk uyarısı 15, MASAK 10.
  2. Hesap tek fonksiyonda: `hesaplaEvrenRiskPuani(birim, girdiler, model): { dogalRisk, artikRisk, dokum: Array<{ kalem, deger, puan }> }`. Döküm `AuditableUnit.riskPuaniDokumu` (JSON) alanına yazılır; hesap tarihi ve model sürümü de saklanır.
  3. Evren detay ekranında "Puan Dökümü" sekmesi: kalem, değer, katkı puanı tablosu ve kullanılan model sürümü.
  4. Uyarı–birim bağı yalnızca kimlikle: risk uyarısının `birimId`'si teşkilat birimi kimliğidir (Y-05). Ad benzerliği ve "sistemik hedef" düzenli ifadesi silinir. Şirket düzeyi uyarıların (LYO, öz kaynak gibi) hangi evren birimlerine yansıyacağı, risk göstergesi tanımındaki `ilgiliEvrenBirimleri` listesiyle belirlenir (R-02).
  5. Etik sinyali: `etikSinyaliKullan=true` ise yalnızca son 12 ayda **sonuçlanmış ve haklı bulunmuş** bildirim sayısı kullanılır; konu metni aranmaz. Evren ekranında etik katkısı ayrı kalem olarak gösterilmez, "Diğer sinyaller" kaleminde toplanır; dökümün etik kısmı yalnızca `ETHICS:VIEW_ALL` yetkilisine görünür.
  6. Seviye kodları A-01 `risk-seviye` sözlüğünden.
- **Kabul ölçütü:** Her birimin dökümündeki kalemlerin toplamı birim puanına eşittir (test). Ağırlık değişikliği Teftiş Ayarları'ndan yapılıp yayımlandığında puanlar yeniden hesaplanır. `grep -n "hazine|finans" audit-risk.service.ts` sonuç vermez.
- **Bağımlılık:** Y-05, Y-08, R-02

## T-08 — Bulgu kapanışında zorunlu alanlar

- **Öncelik:** YÜKSEK
- **Yer:** `finding.service.ts` (durum `KAPATILDI`'ya geçen tüm yollar), `frontend/app/audit/findings/*`
- **Sorun:** Ekranda termin tarihi ve sorumlusu boş olan kapalı bulgular görülüyor.
- **Yapılacak:** Bulgu `KAPATILDI` durumuna yalnızca şu koşullar sağlanınca geçer; sağlanmayan her koşul ayrı satır olarak hata mesajında listelenir:
  - Sorumlu birim ve sorumlu kişi dolu
  - Termin tarihi dolu
  - Her aksiyonun durumu `DOGRULANDI` (A-01 aksiyon sözlüğü) ya da bulgu `RISK_KABUL_EDILDI` yolundan geliyorsa risk kabul gerekçesi ve onay belgesi var
  - Kapanış açıklaması dolu (en az 20 karakter)
  - Kapatan kişi `AUDIT:FINDING_APPROVE` yetkili ve aksiyon kanıtını yükleyen kişiden farklı
  Var olan kapalı bulgular için: koşulu sağlamayanlar "Eksik kapanış bilgisi" filtresiyle listelenir (ekran: Bulgular > filtre), veriye dokunulmaz.
- **Kabul ölçütü:** Termin tarihi boş bulgu kapatılamaz (test). Filtre eksik kayıtları listeler.
- **Bağımlılık:** A-01, A-06e

## T-09 — Yönetişim "onarım" işleminin bulgu durumunu akış dışı değiştirmesi

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/common/governance-config.service.ts` (self-heal / onarım fonksiyonu: bulguları `updateMany` ile `Süresi Geçti` yapan ve `Audit.team` JSON'unu `AuditTeamMember`'a senkronlayan kısım), `governance.controller.ts` `POST /governance/self-heal`
- **Sorun:** Onarım işlemi bulgu durumlarını toplu güncelliyor; bulgu geçmişine ve iz kaydına bu değişiklik ayrı ayrı yazılmıyor. "Tarihi geçmiş" durumuna geçiş bir iş kuralıdır, ayar ekranındaki bir butonla yapılmamalıdır.
- **Yapılacak:**
  1. Onarım fonksiyonu ve ucu silinir. Teşhis (`diagnostics`) ucu kalır ve yalnızca rapor verir.
  2. `BULGU_TARIHI_GECMIS` zamanlanmış işi (A-04, her gün 00:15): termin tarihi geçmiş ve durumu `TAKIPTE` olan bulguları tek tek `TARIHI_GECMIS`'e alır; her bulgu için bulgu geçmişine `Termin tarihi <GG.AA.YYYY> geçtiği için durum "Tarihi Geçmiş" olarak güncellendi.` kaydı ve iz kaydı yazılır.
  3. `Audit.team` senkronu A-06c ile ortadan kalkar.
- **Kabul ölçütü:** `self-heal` ucu yok. Tarihi geçen bulgunun geçmişinde otomatik geçiş kaydı görünür.
- **Bağımlılık:** A-04, A-06c

## T-10 — Sürekli denetim sinyalleri (birleşik güvence)

- **Öncelik:** YÜKSEK
- **Yer:** `audit.service.ts` `getCombinedAssuranceSignals`, `importCombinedSignalToAudit`; `frontend/app/audit/universe/page.tsx` "Birleşik Güvence" paneli
- **Mevcut durum:** İç kontrol eksiklikleri, risk limit aşımları, MASAK eşleşmeleri ve şüpheli işlem kayıtları teftişe sinyal olarak geliyor; müfettiş bir sinyali seçip bir denetime **doğrudan bulgu olarak** aktarabiliyor. (Kullanıcının istediği "LYO aşıldı → risk modülünde uyarı → teftişe bulgu adayı, kararı müfettiş verir" akışının çekirdeği var.)
- **Sorun:** Aktarım doğrudan bulgu oluşturuyor; risk düzeyi otomatik atanıyor (`Kritik`/`Yüksek`); ölçüt alanına sabit mevzuat metni yazılıyor (`'6361 Sayılı Kanun ve BDDK İç Sistemler Yönetmeliği'`, `'COSO İç Kontrol Çerçevesi ve Kurumsal Kontrol Envanteri Standartları'`). Bir sinyalin değerlendirilip değerlendirilmediği, değerlendirilip gerek görülmediyse gerekçesi tutulmuyor; aynı sinyal birden çok kez aktarılabiliyor. Panel denetim evreni sayfasının içinde, ayrı bir iş kuyruğu değil.
- **Yapılacak:**
  1. `AuditSignal` tablosu: `kaynakTuru` (`KONTROL_EKSIKLIGI` | `RISK_UYARISI` | `MASAK_ESLESMESI` | `SUPHELI_ISLEM`), `kaynakKimlik` (kaynak türüyle birlikte benzersiz), `ozet`, `ilgiliEvrenBirimiId`, `tespitTarihi`, `durum` (`YENI` | `DEGERLENDIRMEDE` | `BULGU_ADAYI_OLUSTURULDU` | `GEREK_GORULMEDI`), `degerlendirenId`, `degerlendirmeTarihi`, `gerekce`, `olusturulanBulguId`.
  2. Sinyaller her gece (`TEFTIS_SINYAL_TOPLA` zamanlanmış işi, 01:30) ve kaynak modülde kayıt oluştuğunda olay (`EventEmitter`) ile tabloya eklenir. Eşikler (hangi önem derecesi sinyal sayılır) Teftiş Ayarları'nda: varsayılan iç kontrol eksikliği `Kritik`, `Yüksek` ya da tarihi geçmiş; risk uyarısı seviyesi `LIMIT_ASIMI`; tüm `GERCEK_ESLESME` MASAK kararları; tüm şüpheli işlem bildirimleri.
  3. Teftiş menüsüne "Denetim İşlemleri" bölümüne `Sürekli Denetim Sinyalleri` (`/audit/sinyaller`, yetki `AUDIT:CREATE`) eklenir. Liste sütunları: tespit tarihi, kaynak, özet, ilgili birim, durum, işlem. İşlemler:
     - `Bulgu Adayı Oluştur` → hedef denetim seçilir (yalnızca `PLANLANDI`/`HAZIRLIK`/`SAHADA`/`RAPORLAMA` durumundaki denetimler; uygun denetim yoksa "Yeni denetim talebi" seçeneği yıllık plana plan dışı denetim önerisi olarak düşer); bulgu `TASLAK` durumunda, başlık ve açıklama sinyalden doldurulmuş, **risk düzeyi ve ölçüt boş** oluşturulur; sinyale bulgu bağlanır.
     - `Gerek Görülmedi` → gerekçe zorunlu (en az 20 karakter).
  4. Aynı sinyalden ikinci bulgu adayı oluşturulamaz.
  5. Denetim evreni sayfasındaki "Birleşik Güvence" paneli salt okunur özet olarak kalır (son 30 günün sinyal sayıları kaynak bazında) ve yeni sayfaya bağlantı verir.
  6. Etik bildirimler sinyal kaynağı değildir (gizlilik).
- **Kabul ölçütü:** Risk modülünde bir limit aşımı oluştuğunda sinyal listesinde görünür; müfettiş bulgu adayı oluşturduğunda bulgu taslak, risk düzeyi boş açılır; sinyal ikinci kez dönüştürülemez.
- **Bağımlılık:** A-01, R-03, K-04

## T-11 — Teftişe ait ayrı kontrol kütüphanesi

- **Öncelik:** ORTA
- **Yer:** `frontend/app/audit/controls/page.tsx`, `components/audit/ControlPickerModal.tsx`, `audit.service.ts` `getProcesses/createProcess/.../getAllControls/createControl/...` (AuditableUnit → Process → Risk → Control hiyerarşisi), iç kontrol `ControlItem`
- **Sorun:** Teftişin evren altında tuttuğu süreç-risk-kontrol kayıtları ile iç kontrolün kontrol envanteri iki ayrı liste; aynı kontrol iki yerde farklı adla tutulabiliyor; iç kontrolün test sonucu teftişin gördüğü kontrolle ilişkilendirilemiyor.
- **Yapılacak:** K-01'de kurulan ortak süreç-risk-kontrol kütüphanesi teftişte de kullanılır: teftiş denetim testleri (`AuditTest`) ortak kütüphanedeki kontrole bağlanır; `/audit/controls` sayfası ortak kütüphaneyi salt okunur listeler ve "Bu kontrolün iç kontrol test geçmişi" sekmesini gösterir; teftişin kendi Process/Risk/Control tabloları K-01 göçüyle ortak tablolara taşınır ve silinir.
- **Kabul ölçütü:** Denetim programında test eklerken seçilen kontrol, iç kontrol envanterindeki kontroldür; kontrolün detayında hem iç kontrol testleri hem teftiş testleri görünür.
- **Bağımlılık:** K-01

## T-12 — Plan modellerinin sadeleştirilmesi

- **Öncelik:** ORTA
- **Yer:** `AuditPlan` (yıllık plan satırı, metin tarihli), `Audit`, `MultiYearAuditPlan`; `audit.service.ts` `getPlans/createPlan/updatePlan/deletePlan` (iş mantığı yok, doğrudan Prisma), `multi-year-plan.service.ts`, `frontend/app/audit/plan/*`
- **Sorun:** Yıllık plan hem `AuditPlan` satırları hem de `PLANLANDI` durumlu `Audit` kayıtlarıyla tutulabiliyor; plan onayı, plan revizyonu ve plan sürümü kavramı yok.
- **Yapılacak:**
  1. `AuditPlanVersion` tablosu: `yil`, `surumNo`, `durum` (`surum-durum` sözlüğü), `hazirlayanId`, `onaylayanId`, `onayTarihi`, `onayKarariNo` (Yönetim Kurulu / Denetim Komitesi karar numarası, metin), `aciklama`.
  2. Yıllık plandaki her denetim bir `Audit` kaydıdır ve `planVersionId` ile plan sürümüne bağlıdır; `AuditPlan` tablosundaki satırlar `Audit` kayıtlarına taşınır, tablo silinir.
  3. Plan onayı: `AUDIT:PLAN_APPROVE` yetkilisi onaylar (dört göz: hazırlayan ≠ onaylayan). Onaylanan sürüm değiştirilemez; değişiklik için "Plan Revizyonu" yeni sürüm açar ve değişiklik gerekçesi zorunludur. Ekranda iki sürüm karşılaştırması (eklenen, çıkarılan, tarihi değişen denetimler).
  4. Plan dışı denetim (T-10'dan ya da elle) plana "plan dışı" işaretiyle eklenir ve bir sonraki plan revizyonunda listelenir.
  5. `MultiYearAuditPlan` stratejik (çok yıllık) plan olarak kalır; yıllık plan sürümü hangi çok yıllık plana dayandığını gösterir.
  6. Plan gerçekleşme oranı = (yıl içinde `RAPORLANDI` olan planlı denetim sayısı) / (onaylı son plan sürümündeki denetim sayısı − `IPTAL` olanlar). Formül T-14 metrik servisinde.
- **Kabul ölçütü:** Onaylı plan sürümü düzenlenemez (API `400`). Plan revizyonu karşılaştırma ekranı çalışır.
- **Bağımlılık:** A-01, A-06a, A-06b

## T-13 — Rapor yayımlama ve sürüm kilidi

- **Öncelik:** YÜKSEK
- **Yer:** `report-generator.service.ts`, `partial-report.service.ts`, `pdf-report.service.ts`, `word-report.service.ts`, `frontend/app/audit/reports/*`, `frontend/app/audit/official-reporting/*`
- **Yapılacak:**
  1. Denetim raporu durumları: `TASLAK` → `YONETICI_ONAYINDA` → `YAYIMLANDI`. Yayımlama yetkisi `AUDIT:REPORT_PUBLISH`; hazırlayan yayımlayamaz.
  2. Yayımlanan raporun içeriği (PDF ve Word dosyası, rapor numarası, içerdiği bulguların o anki hali) dondurulur: dosyalar SHA-256 özetiyle saklanır, rapor sayfasında özet gösterilir. Yayım sonrası düzeltme için "Ek/Düzeltme Raporu" yeni rapor olarak açılır; eski rapor değişmez.
  3. Rapor numarası A-10'a göre; rapor türleri ve önekleri `common/report-types.ts`'den (yönetişimle güncelleniyor, korunur).
  4. Belge üretimi A-11 motoruyla.
- **Kabul ölçütü:** Yayımlanmış raporun bulgusunda sonradan yapılan değişiklik, raporun indirilen dosyasını değiştirmez. Hazırlayan yayımla butonunu görmez.
- **Bağımlılık:** A-10, A-11, T-06

## T-14 — Panolar için tek metrik servisi

- **Öncelik:** YÜKSEK
- **Yer:** `audit.service.ts` `getExecutiveStats` (540 satır), `frontend/hooks/useExecutiveCalculations.ts`, `frontend/app/audit/page.tsx`, `frontend/app/audit/executive/page.tsx`, `frontend/lib/audit-utils.ts`
- **Sorun:** Pano rakamları hem backend'de hem frontend kancasında (hook) hesaplanıyor; aynı gösterge iki ekranda farklı çıkabiliyor. Göstergelerin tanımı yazılı değil.
- **Yapılacak:**
  1. `backend/src/audit/metrics/audit-metrics.service.ts` oluştur. Her gösterge bir fonksiyondur ve tanımı JSDoc'ta yazılıdır. Göstergeler ve formülleri:
     - Plan gerçekleşme oranı: T-12'deki formül
     - Açık bulgu sayısı: durumu `KAPATILDI`, `RISK_KABUL_EDILDI`, `DENETIMDE_GIDERILDI`, `TASLAK`, `SILINME_ONAYI_BEKLIYOR` dışındaki bulgular
     - Tarihi geçmiş bulgu oranı: `TARIHI_GECMIS` bulgu sayısı / açık bulgu sayısı
     - Ortalama kapanma süresi (gün): kapanan bulgularda `takvimGunFarki(tebligTarihi, kapanisTarihi)` ortalaması
     - Zamanında kapanma oranı: kapanış tarihi ≤ ilk termin tarihi olan kapanmış bulgular / tüm kapanmış bulgular (uzatma alanlar "zamanında" sayılmaz)
     - Risk düzeyine göre dağılım: açık bulgularda risk düzeyi başına sayı
     - Tekrarlayan bulgu oranı: `tekrarlayan=true` işaretli bulgular / dönemde açılan bulgular
     - Kadro kullanım oranı: zaman çizelgesindeki denetim saatleri / (kişi × iş günü × günlük çalışma saati; günlük saat Ayarlar `TEFTIS_GUNLUK_CALISMA_SAAT`, varsayılan `7,5`)
  2. Tüm teftiş panoları bu servisin uçlarından okur; `useExecutiveCalculations.ts` ve `getExecutiveStats` içindeki hesaplar silinir.
  3. Her pano kartında bilgi ikonu; üzerine gelince göstergenin formülü Türkçe cümleyle görünür.
  4. `audit-metrics.service.spec.ts`: her gösterge için elle hesaplanmış küçük veri setiyle test.
- **Kabul ölçütü:** Teftiş Paneli ve Yönetici Paneli'nde aynı göstergeler aynı değeri gösterir. Frontend'de pano hesabı yapan kod kalmaz.
- **Bağımlılık:** A-01, T-12

## T-15 — Kalite güvence kontrol listesi

- **Öncelik:** ORTA
- **Yer:** `backend/src/audit/quality.service.ts`, `quality.controller.ts`, `frontend/app/audit/quality/*`
- **Sorun:** Kontrol listesi adı ve maddeleri dış standarda atıf yapıyor ("IIA GIAS 2024 (5 Alan / 15 İlke)", "Global Internal Audit Standards (2024)"). Liste koda gömülü olduğundan kurum değiştiremiyor.
- **Yapılacak:**
  1. Kontrol listesi maddeleri `QualityChecklistTemplate` (sürümlü) kayıtlarına taşınır: madde no, bölüm adı, madde metni, puanlama türü. Varsayılan şablon bugünkü maddelerden oluşturulur; madde metinlerinden standart adı, alan/ilke numarası ve "IIA", "GIAS" ifadeleri çıkarılır, içerik (ne değerlendirileceği) korunur. Bölüm adları: `Amaç ve Yetki`, `Etik ve Mesleki Özen`, `Bağımsızlık ve Tarafsızlık`, `Yönetim ve Kaynaklar`, `Denetim Faaliyetinin Yürütülmesi`.
  2. Şablon Teftiş Ayarları'ndan düzenlenir (taslak → onay, A-07).
  3. Ekrandaki "QAIP" ifadeleri terim sözlüğüne göre değiştirilir.
- **Kabul ölçütü:** `grep -rnE "IIA|GIAS|QAIP" backend/src/audit/quality* frontend/app/audit/quality` sonuç vermez.
- **Bağımlılık:** A-07, Y-08

## T-16 — Eskalasyon kademeleri

> **Yapıldı (26.12.2026).** Kapsam genişletildi: bütün e-posta altyapısı yeniden yazıldı. Bkz. uygulama-notlari.md, "E-postalar".

- **Öncelik:** ORTA
- **Yer:** `backend/src/audit/escalation.service.ts`
- **Sorun:** Kademeler (1 gün → birim yöneticisi, 7 gün → Teftiş Kurulu, 30 gün → Yönetim Kurulu / Denetim Komitesi) ve alıcılar koda gömülü.
- **Yapılacak:** Yönetişim `findingPolicy` bölümüne `eskalasyonKademeleri: [{ gecikmeGun: 1, alici: 'BIRIM_YONETICISI' }, { gecikmeGun: 7, alici: 'TEFTIS_YONETIMI' }, { gecikmeGun: 30, alici: 'DENETIM_KOMITESI' }]` eklenir (varsayılanlar bugünkü değerler). `alici` türleri: `BIRIM_YONETICISI` (sorumlu birimin teşkilat kaydındaki yöneticisi, Y-05), `TEFTIS_YONETIMI` (`AUDIT:FINDING_APPROVE` yetkilileri), `DENETIM_KOMITESI` (Ayarlar > Kurum'da tanımlı e-posta listesi). E-posta metinleri `backend/src/email/templates/eskalasyon.hbs` şablonuna taşınır.
- **Kabul ölçütü:** Kademe günleri ayardan değiştirildiğinde eskalasyon işi yeni günlerle çalışır (test).
- **Bağımlılık:** Y-05, Y-08, A-04

## T-17 — Şirket içi mevzuat ve doküman takibi sayfasına erişim

- **Öncelik:** ORTA
- **Yer:** `frontend/app/audit/regulations/page.tsx` (855 satır, "Şirket İçi Mevzuat ve Doküman Takibi"), `backend/src/audit/company-document.*`
- **Sorun:** Sayfaya yalnızca hiçbir yerden açılmayan `GovernanceEngineTab` bileşeninden bağlantı var; kullanıcı bu sayfaya ulaşamıyor. İçerik (iç mevzuatın sürümleri, gözden geçirme tarihi yaklaşan dokümanlar) tüm modülleri ilgilendiriyor.
- **Yapılacak:** Sayfa `frontend/app/settings/kurum-ici-mevzuat/page.tsx` yoluna taşınır ve Ayarlar > Kurum bölümüne `Kurum İçi Mevzuat` adıyla eklenir (yetki: görüntüleme oturum açmış herkes; ekleme/sürüm yükleme `ADMIN:ORG_MANAGE`, `AUDIT:CREATE`, `CONTROL:CREATE` yetkilerinden biri). Bulgu formundaki "ölçüt" alanı bu kütüphaneden doküman ve madde seçmeye izin verir (serbest metin de kalır). Uçlar `/audit/company-documents` yerine `/kurum-ici-mevzuat` altına taşınır.
- **Kabul ölçütü:** Sayfa menüden açılır; bulgu formunda doküman seçilebilir.
- **Bağımlılık:** D-01

## T-18 — KVKK başvuru yönetimi

- **Öncelik:** DÜŞÜK
- **Yer:** `backend/src/audit/kvkk.controller.ts`, `kvkk.service.ts`, `data-retention.service.ts`, şema `DataRetentionPolicy`, `DataSubjectRequest`
- **Sorun:** İlgili kişi başvurularının yönetimi teftişin görevi değildir; teftiş modülünün altında durması gereksizdir. Veri saklama süreleri ise platformun tamamını ilgilendirir.
- **Yapılacak:**
  1. `DataSubjectRequest` modeli, ilgili uçlar ve ekranlar silinir (kayıt varsa göç öncesi Excel'e aktarılıp `uygulama-notlari.md`'ye dosya yeri yazılır).
  2. `DataRetentionPolicy` ve saklama süresi işi Ayarlar'a taşınır (`/settings/parametreler` altında "Veri Saklama Süreleri" bölümü; yetki `ADMIN:PARAM_EDIT` + onay). Saklama süresi dolan kayıtlar silinmez; "saklama süresi dolanlar" listesi üretilir ve imha kararı `ADMIN:PARAM_APPROVE` yetkilisince onaylanır. Etik ve teftiş kayıtları bu listeye ancak ilgili modülün onaycısının da onayıyla girer.
- **Kabul ölçütü:** Teftiş modülünde KVKK başlıklı ekran ve uç kalmaz; saklama süreleri Ayarlar'da.
- **Bağımlılık:** Y-02

## T-19 — Denetim ekibi bağımsızlık ve kapasite denetimleri

- **Öncelik:** ORTA
- **Yer:** `audit.service.ts` `validateIndependence`, `checkParallelAudit`, `checkCapacityOverlap`, `assignTeamMember`
- **Yapılacak:** Bu denetimlerin eşikleri (son kaç ayda o birimde çalışmış olma, paralel denetim sayısı, kapasite aşım yüzdesi) koddan Teftiş Ayarları'na taşınır; varsayılanlar bugünkü koddaki değerlerdir (uygulayıcı her sabiti `uygulama-notlari.md`'ye listeler). Uyarı mı engel mi olacağı her denetim için ayarlanabilir; varsayılan bugünkü davranıştır.
- **Kabul ölçütü:** Üç fonksiyonda sayısal sabit kalmaz.
- **Bağımlılık:** Y-08

## T-20 — Teftiş ayarları ekranının erişilemez olması

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/components/settings/GovernanceEngineTab.tsx` (934 satır; hiçbir yerden içe aktarılmıyor)
- **Sorun:** Sürümlü teftiş ayarlarını (kurum kimliği, rapor türleri, akış seçenekleri, bulgu süre matrisi, örnekleme, kalite periyotları) yöneten ekran yazılmış ama hiçbir menüden açılmıyor; ayarlar ancak API ile değiştirilebiliyor.
- **Yapılacak:** Bileşen `frontend/app/settings/teftis/page.tsx` sayfasına bağlanır (Y-08'de genişletilir). Taslak kaydet, karşılaştır, yayımla (A-07 onay akışıyla), geri al, dışa/içe aktar düğmeleri çalışır. Kurum kimliği bölümü `/settings/kurum` sayfasına ayrılır.
- **Kabul ölçütü:** Ayarlar > Teftiş Ayarları menüden açılır ve bir ayar değişikliği onaydan sonra yürürlüğe girer.
- **Bağımlılık:** D-01, A-07

## T-23 — Raporların sistemde imzalanması

- **Öncelik:** YÜKSEK
- **Durum:** Birinci bölüm yapıldı (24.12.2026)
- **Sorun:** Müdür denetimi sistemde onaylıyor, rapor ise boş "İmza ve Tarih" yerleriyle çıkıyor, elle imzalanıp taranarak geri yükleniyordu.
- **Yapıldı:** Rapor onaylanınca metni dondurulur (`signed_document`, SHA-256 özeti) ve müfettişlerin imzasına açılır. Kişi şifresini yeniden girerek imzalar; PDF'te adı, ünvanı ve imza zamanı yazar. Denetim yeniden açılırsa imzalar geçersiz olur. Dönem raporları, bilgi notları ve İç Kontrol raporları aynı altyapıyı kullanır (`backend/src/imza`). Raporun sistemde mi, sistem dışında mı imzalanacağı Kurum Bilgileri'nden seçilir.
- **Kalan:**
  1. **Güvenli elektronik imza:** Sistemdeki imza kurum içi onay kaydıdır, 5070 sayılı Kanun'daki güvenli elektronik imza değildir. Kurum isterse e-imza sağlayıcısının sunucu bileşeni `ImzaService.imzala` adımına bağlanır: PDF özeti sağlayıcıya gönderilir, imzalı PDF saklanır. Sağlayıcı ve sertifikalar kurumundur (IT). O güne kadar "Sistem dışında" seçilip imzalı PDF yüklenir.
  2. **Belge doğrulama:** PDF'in altına kısa doğrulama kodu yazılır; oturum açan kişi kodu girince belgenin imza kayıtlarını ve dosyanın değişip değişmediğini görür.
  3. **Giden yazılar:** Denetim bildirimi ve resmî yazılar da müdürün sistemdeki imzasıyla çıkar (T-16 ile birlikte).
- **Kabul ölçütü:** Hiçbir belgede "İmza ve Tarih" yazısı kalmaz; imzadan sonra indirilen belge imzalanan metnin aynısıdır.

## T-26 — Denetim yazışmaları ve ortak klasör bağlantıları

- [x] Birimle yazışma Outlook'ta sürer. Müfettiş e-postayı (.msg, .eml) denetimin İletişim sekmesine bırakır. Gönderen, alıcılar, tarih, metin ve ekler dosyadan okunur, özgün dosya değişmeden saklanır. Sistem kimsenin posta kutusunu okumaz.
- [x] Aynı e-posta bir denetime bir kez eklenir. Ekler özgün dosyadan indirilir, program dosyaları inmez.
- [x] E-posta ya da tek bir eki bulguya kanıt olarak eklenir. E-posta silinse de kanıt kalır. Silme gerekçeyle olur ve işlem kaydına yazılır, tamamlanan denetimden silinmez.
- [x] Denetimin Çalışma Kâğıtları sekmesine ortak klasör bağlantısı eklenir. Yalnızca Kurum Bilgileri ekranında tanımlı klasörlerin içi kabul edilir. Sürücü harfi, http adresi ve kök dışına çıkan yol reddedilir.
- [x] Kanıt ve süre uzatma belgelerinde .msg ve .eml de yüklenebilir.

## T-27 — Birimden belge talebi

- [x] Müfettiş denetimin İletişim sekmesinden bir birimden aynı son günle bir ya da birkaç belge ister. Excel'den kopyalanan liste satırlara dağılır. Birim tek bildirim ve tek e-posta alır.
- [x] Birim, Belge Talepleri sayfasından dosyaları gönderir ya da veremeyeceği belge için neden seçip açıklama yazar. Birimin yanıtı müfettiş kabul edene kadar talebi kapatmaz.
- [x] Müfettiş belgeyi kabul eder, gerekçe ve yeni son günle iade eder ya da talebi geri çeker. Yanlış kabul edilen talep yeniden iade edilebilir. Kimse kendi gönderdiği belgeyi kabul edemez.
- [x] Gelen dosya bulguya ya da test adımına kanıt olarak eklenir. Denetime eklenen e-postalar da aynı pencereyle test adımına eklenebilir.
- [x] Son gün hatırlatmaları Denetim Kuralları'ndaki günlere göre gider, tatil günlerinde gönderilmez. Son gün geçince isteyen müfettişe de haber verilir.
- [x] Gizli denetim ve soruşturmada talep yalnızca seçilen kişiye gider, denetimin adı yazmaz.
- [x] Sonuçlanmamış talep varken denetim gözden geçirmeye gönderilemez. Denetim iptal edilince ya da silinince açık talepler kapanır ve birime bildirilir.

