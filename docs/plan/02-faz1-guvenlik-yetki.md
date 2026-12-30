# Faz 1 — Güvenlik, Kimlik Doğrulama ve Yetki

Kısaltma: **G**. Bu fazın tüm maddeleri diğer fazlardan önce yapılır. Sıra: G-01 → G-22 (numara sırası).

Faz sonunda sağlanmış olması gerekenler:
- Hiçbir rol, yetki kontrolünü toptan atlayamaz.
- Bilgi teknolojileri sistem yöneticisi teftiş, etik, risk, iç kontrol ve MASAK verisini göremez.
- Kod içinde rol kodu karşılaştırması kalmaz; her kontrol yetki koduyla yapılır.
- Kimlik doğrulama kurumun Active Directory'si üzerinden şifreli bağlantıyla yapılır.

---

## G-01 — Sistem yöneticisinin tüm yetki kontrolünü atlaması

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/auth/guards/permissions.guard.ts`, `canActivate` içinde 39-55. satırlar (`user.roles.includes('ADMIN') || ... 'SUPER_ADMIN' || ... 'SYSTEM_ADMIN'` bloğu)
- **Sorun:** `ADMIN`, `SUPER_ADMIN`, `SYSTEM_ADMIN` rollerinden birine sahip kullanıcı, tüm uçlarda yetki kontrolünü geçiyor. Bilgi teknolojileri yöneticisi teftiş bulgularını, etik ihbarlarını ve müşteri verisini okuyabilir, değiştirebilir. Bu, teftişin bağımsızlığını ve etik hattın gizliliğini ortadan kaldırır. Ayrıca her istekte `AYRICALIKLI_ERISIM_BYPASS` iz kaydı yazıldığı için "Sistem İz Kayıtları" ekranı bu kayıtlarla dolmuş durumda (ekranda 783 ve 873 kayıt, günde 50).
- **Yapılacak:**
  1. `permissions.guard.ts` içindeki yönetici atlama bloğunu (koşul, `logger.warn` satırı ve iz kaydı yazımı dahil) tamamen sil.
  2. `user.roles` dizisinde `ALL:ALL` yetkisine dayanan başka bir atlama varsa onu da sil. `ALL` modülü ve `ALL` eylemi yetki kataloğundan kaldırılır (G-05).
  3. `backend/prisma/seed.ts` içinde `ALL:ALL` yetkisi oluşturan satırı (`permissions.push({ module: 'ALL', action: 'ALL', ... })`) sil.
  4. Var olan veritabanları için `backend/prisma/migrations/` altında yeni bir göç (migration) oluştur: `RolePermission` tablosundan `ALL:ALL` yetkisine bağlı satırları ve `Permission` tablosundan `module='ALL'` satırını siler.
  5. `AuditLog` tablosundaki geçmiş `AYRICALIKLI_ERISIM_BYPASS` kayıtları **silinmez** (iz kaydı değiştirilemez). "Sistem İz Kayıtları" ekranının varsayılan filtresine `action != 'AYRICALIKLI_ERISIM_BYPASS'` eklenir; kullanıcı filtreden "Eski yönetici erişim kayıtları"nı seçerek görebilir.
- **Kabul ölçütü:**
  - `ADMIN` rolündeki kullanıcıyla `GET /api/v1/audit/findings`, `GET /api/v1/risk/summary`, `GET /api/v1/sanction/matches`, `GET /api/v1/control/inventory` istekleri `403` döner.
  - Aynı kullanıcıyla `GET /api/v1/admin/roles` `200` döner.
  - Kod tabanında `PRIVILEGED_ACCESS_BYPASS` ve `AYRICALIKLI_ERISIM_BYPASS` metinleri yalnızca iz kaydı ekranının filtre tanımında geçer (`grep -rn` ile doğrulanır).
- **Bağımlılık:** G-05 ile aynı kayıtta uygulanır (yetki kataloğu olmadan yönetici ayarlar ekranına giremez).

## G-02 — Sabit JWT anahtarı

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/auth/jwt.constants.ts`
- **Sorun:** `NODE_ENV` değeri `production` değilse anahtar `DEVELOPMENT-STATIC-JWT-SECRET-KEY-DEV-2026` oluyor. Kurumda sunucu `NODE_ENV` ayarlanmadan çalıştırılırsa, bu anahtarı bilen herkes istediği kullanıcı adına geçerli oturum belirteci üretebilir.
- **Yapılacak:**
  1. Ortam ayrımını kaldır. `JWT_SECRET` tanımlı değilse ya da 64 karakterden kısaysa, ortam ne olursa olsun şu mesajı yazıp `process.exit(1)` ile kapan: `JWT_SECRET tanımlı değil ya da 64 karakterden kısa. Uygulama başlatılmadı.`
  2. `secret` satırını `secret: process.env.JWT_SECRET as string` yap; varsayılan değeri sil.
  3. `backend/.env.example` dosyasındaki `JWT_SECRET` satırının değerini boş bırak ve üstüne şu açıklamayı yaz: `# Zorunlu. En az 64 karakter. Üretmek için: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`
  4. Jest testleri için `backend/test/setup-env.ts` dosyası oluştur, içinde `process.env.JWT_SECRET = 'a'.repeat(64);` yaz ve `backend/package.json` içindeki jest yapılandırmasına `"setupFiles": ["<rootDir>/../test/setup-env.ts"]` ekle (jest `rootDir` değeri `src` ise yol buna göre).
- **Kabul ölçütü:** `JWT_SECRET` tanımsızken `npm run start:dev` uygulamayı başlatmaz ve yukarıdaki mesajı yazar. Kodda `DEVELOPMENT-STATIC-JWT-SECRET` metni geçmez. Jest geçer.
- **Bağımlılık:** —

## G-03 — Yenileme belirtecinin (refresh token) düz metin saklanması ve sabit süreler

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/auth/auth.service.ts` (`login`, `refresh`, `logout` ve yenileme belirtecini kaydeden kısım), `backend/prisma/schema.prisma` içindeki yenileme belirteci modeli
- **Sorun:** Yenileme belirteci veritabanına olduğu gibi yazılıyor; veritabanını okuyabilen biri oturum çalabilir. Süre koda `setDate(+7)` olarak gömülü, `JWT_REFRESH_EXPIRATION` dikkate alınmıyor. `expires_in: 900` sabit. Yorumda "en fazla 3 oturum" yazıyor, kod 2 uyguluyor.
- **Yapılacak:**
  1. Belirteci kaydederken `crypto.createHash('sha256').update(token).digest('hex')` değerini sakla; düz belirteci saklama. Doğrulamada gelen belirtecin özetini hesaplayıp karşılaştır.
  2. Her yenilemede eski belirteci geçersiz kıl, yenisini üret (rotasyon). Geçersiz kılınmış bir belirteç tekrar kullanılırsa o kullanıcının tüm yenileme belirteçlerini sil ve `OTURUM_YENIDEN_KULLANIM_TESPITI` iz kaydı yaz.
  3. Süreleri yalnızca `jwtConstants.accessTokenExpiration` ve `jwtConstants.refreshTokenExpiration` değerlerinden hesapla. `expires_in` alanını erişim belirtecinin süresinden saniye olarak hesapla (`ms` paketi zaten bağımlılıklarda yoksa `15m`, `1h`, `7d` biçimlerini çözen küçük bir yardımcı yaz: `parseDurationToSeconds`).
  4. Eşzamanlı oturum sayısı Ayarlar parametresinden okunur: parametre kodu `GUVENLIK_AZAMI_OTURUM_SAYISI`, varsayılan `2` (bkz. Y-02). Yorumdaki "maks 3" ifadesini sil.
  5. Var olan düz metin belirteçleri silen bir göç ekle (tüm kullanıcılar bir kez yeniden giriş yapar).
- **Kabul ölçütü:** Veritabanında yenileme belirteci alanında 64 karakterlik onaltılık özet dışında değer yoktur. Aynı yenileme belirteciyle iki kez `POST /auth/refresh` yapıldığında ikincisi `401` döner ve kullanıcının diğer oturumu da düşer. `JWT_ACCESS_EXPIRATION=30m` ayarlandığında girişte `expires_in` `1800` döner.
- **Bağımlılık:** Y-02 (parametre merkezi) henüz yoksa varsayılan değer kullanılır ve Y-02'de parametre bağlanır.

## G-04 — Giriş hata mesajları ve hesap kilidi

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/auth/auth.service.ts` (`validateUser`/`login`), `backend/src/user/user.service.ts` (şifre politikası)
- **Sorun:** Pasif, silinmiş ve kilitli hesaplar için farklı mesajlar dönüyor; bu, kurumda hangi kullanıcı adlarının bulunduğunun deneme yoluyla öğrenilmesine izin verir. Kilit (5 deneme / 15 dakika) ve şifre politikası koda gömülü. Var olmayan kullanıcıyla yapılan başarısız denemeler kaydedilmiyor.
- **Yapılacak:**
  1. Kullanıcı yok, şifre yanlış, hesap pasif, hesap silinmiş durumlarının hepsinde aynı mesajı dön: `Kullanıcı adı veya şifre hatalı.`
  2. Hesap kilitliyse şu mesajı dön: `Hesabınız çok sayıda hatalı deneme nedeniyle geçici olarak kilitlendi. Lütfen daha sonra tekrar deneyin.` (Kilitli mesajı yalnızca doğru şifre girildiğinde değil, kilit süresince her denemede aynıdır.)
  3. Her başarısız denemede (kullanıcı var olsun olmasın) `GIRIS_BASARISIZ` iz kaydı yaz: `details` alanına yalnızca girilen kullanıcı adı ve IP; şifre asla yazılmaz.
  4. Kilit eşiği ve süresi parametreden okunur: `GUVENLIK_HATALI_GIRIS_ESIGI` (varsayılan `5`), `GUVENLIK_KILIT_SURESI_DAKIKA` (varsayılan `15`). Yerel hesap şifre politikası: `GUVENLIK_SIFRE_EN_AZ_UZUNLUK` (varsayılan `12`), `GUVENLIK_SIFRE_BUYUK_HARF` (`true`), `GUVENLIK_SIFRE_RAKAM` (`true`), `GUVENLIK_SIFRE_OZEL_KARAKTER` (`true`).
  5. AD kullanıcısında (`isAdUser = true`) sistem içi kilit uygulanmaz; kilit AD'nin kendi politikasına bırakılır (çift kilit kaldırılır). Başarısız deneme yine kaydedilir.
- **Kabul ölçütü:** Var olmayan kullanıcı ve yanlış şifre aynı mesajı ve aynı HTTP kodunu (`401`) döndürür. 6. hatalı denemede kilit mesajı gelir. İz kaydında şifre geçmez.
- **Bağımlılık:** Y-02

## G-05 — Yetki kataloğunun yeniden kurulması ve koda gömülü rol kontrollerinin kaldırılması

- **Öncelik:** KRİTİK
- **Yer:** Backend'de 34 dosyada 141 satır, frontend'de 221 satır rol kodu karşılaştırması. Listeyi üretmek için:
  ```bash
  grep -rnE "roles?\.(includes|some|find)|roleCodes|role ===|role\.code ===|hasRole\(|isAdmin\(|isAuditorOrAbove\(|isSupervisor\(|isUnitUser\(" backend/src frontend/app frontend/components frontend/lib frontend/context --include=*.ts --include=*.tsx
  ```
  Başlıca dosyalar: `backend/src/audit/audit.service.ts` (`getRoleCodes`, `isAdmin`, `isAuditorOrAbove`, `isUnitUser`, `isSupervisor`), `backend/src/audit/ethics.service.ts` (`isEthicsSupervisorOrAdmin`, `assertNotUnitUser`), `backend/src/auth/guards/independence.guard.ts`, `backend/src/common/data-masking.interceptor.ts`, `backend/src/common/governance.controller.ts` (`ensureGovernanceAdmin`), `backend/src/audit/company-document.controller.ts`, `backend/src/common/secure-file.controller.ts` (`isEthicsAuthorized`), `frontend/lib/auth-constants.ts` (`ROLES`), `frontend/lib/permissions-map.ts`.
- **Sorun:** Seed yalnızca 8 rol oluşturuyor (`ADMIN`, `RISK_ADMIN`, `RISK_VIEWER`, `AUDIT_ADMIN`, `AUDIT_INSPECTOR`, `AUDIT_UNIT`, `SANCTION_ADMIN`, `COMPLIANCE_ADMIN`); kod ise `KURUL_BASKANI`, `AUDIT_MANAGER`, `MUFETTIS`, `GOZETIM_SORUMLUSU`, `TEFTIS_KURULU_BASKANI`, `AUDIT_SUPERVISOR`, `CONTROL_ADMIN` gibi hiç oluşturulmayan rolleri arıyor. Bu kontrollerin çoğu hiçbir zaman eşleşmiyor. Rol adı değiştirildiğinde ya da yeni rol eklendiğinde sistem davranışı öngörülemez hale geliyor. Etik modülü için ayrı yetki yok; eylemler (`VIEW/CREATE/EDIT/DELETE/APPROVE/EXPORT/MANAGE`) görev ayrılığı için fazla kaba.
- **Yapılacak:**
  1. `backend/src/auth/permission-catalog.ts` dosyasını oluştur. Bu dosya sistemdeki tüm yetkilerin tek kaynağıdır. Biçim:
     ```ts
     export interface PermissionDef { module: string; action: string; label: string; description: string; }
     export const PERMISSION_CATALOG: PermissionDef[] = [ ... ];
     ```
     İçine aşağıdaki tablodaki yetkilerin **tamamı** yazılır (`label` sütunu ekranda görünen addır):

     | Modül | Eylem | Ekranda görünen ad |
     |---|---|---|
     | AUDIT | VIEW | Teftiş kayıtlarını görüntüleme |
     | AUDIT | CREATE | Denetim, bulgu ve çalışma kâğıdı oluşturma |
     | AUDIT | EDIT | Teftiş kayıtlarını düzenleme |
     | AUDIT | DELETE | Teftiş kayıtlarını silme talebi |
     | AUDIT | EXPORT | Teftiş verisini dışa aktarma |
     | AUDIT | PLAN_APPROVE | Yıllık denetim planını onaylama |
     | AUDIT | PROGRAM_SUPERVISE | Denetim programını gözetim onayına alma |
     | AUDIT | PROGRAM_APPROVE | Denetim programını onaylama |
     | AUDIT | FINDING_SUPERVISE | Bulguyu gözetim onayından geçirme |
     | AUDIT | FINDING_APPROVE | Bulguyu onaylama ve tebliğe hazırlama |
     | AUDIT | REPORT_PUBLISH | Denetim raporunu yayımlama |
     | AUDIT | DELETE_APPROVE | Silme taleplerini onaylama |
     | AUDIT | STAFF_MANAGE | Teftiş kadrosunu yönetme |
     | AUDIT | QUALITY_MANAGE | Kalite güvence kayıtlarını yönetme |
     | AUDIT | GOVERNANCE_EDIT | Teftiş ayarlarında taslak hazırlama |
     | AUDIT | GOVERNANCE_PUBLISH | Teftiş ayarlarını yayımlama |
     | AUDIT | ROLE_APPROVE | Teftiş rollerinin atanmasını onaylama |
     | AUDIT | UNIT_RESPOND | Birimine tebliğ edilen bulguya yanıt verme |
     | AUDIT | PII_VIEW | Kişisel veriyi maskesiz görme |
     | CONTROL | VIEW | İç kontrol kayıtlarını görüntüleme |
     | CONTROL | CREATE | Kontrol, test ve eksiklik oluşturma |
     | CONTROL | EDIT | İç kontrol kayıtlarını düzenleme |
     | CONTROL | DELETE | İç kontrol kayıtlarını silme |
     | CONTROL | EXPORT | İç kontrol verisini dışa aktarma |
     | CONTROL | TEST_EXECUTE | Kontrol testi yürütme |
     | CONTROL | TEST_REVIEW | Kontrol testini gözden geçirme |
     | CONTROL | DEFICIENCY_CLOSE | Kontrol eksikliğini kapatma |
     | CONTROL | PARAM_EDIT | İç kontrol parametrelerinde taslak hazırlama |
     | CONTROL | PARAM_APPROVE | İç kontrol parametrelerini onaylama |
     | CONTROL | ROLE_APPROVE | İç kontrol rollerinin atanmasını onaylama |
     | CONTROL | UNIT_RESPOND | Birimine bildirilen eksikliğe yanıt verme |
     | RISK | VIEW | Risk kayıtlarını görüntüleme |
     | RISK | DATA_UPLOAD | Risk verisi yükleme |
     | RISK | CALCULATE | Risk hesaplamasını çalıştırma |
     | RISK | EDIT | Risk kayıtlarını düzenleme |
     | RISK | EXPORT | Risk verisini ve resmi raporları dışa aktarma |
     | RISK | LIMIT_EDIT | Limit ve eşiklerde taslak hazırlama |
     | RISK | LIMIT_APPROVE | Limit ve eşikleri onaylama |
     | RISK | ROLE_APPROVE | Risk rollerinin atanmasını onaylama |
     | RISK | UNIT_RESPOND | Birimine bildirilen limit aşımına yanıt verme |
     | SANCTION | VIEW | Tarama kayıtlarını görüntüleme |
     | SANCTION | SCREEN | Tarama başlatma |
     | SANCTION | MATCH_DECIDE | Eşleşme hakkında karar önerme |
     | SANCTION | MATCH_APPROVE | Eşleşme kararını onaylama |
     | SANCTION | LIST_UPDATE | Yaptırım listelerini güncelleme |
     | SANCTION | EXPORT | Tarama verisini dışa aktarma |
     | SANCTION | PARAM_EDIT | Tarama parametrelerinde taslak hazırlama |
     | SANCTION | PARAM_APPROVE | Tarama parametrelerini onaylama |
     | SANCTION | ROLE_APPROVE | MASAK uyum rollerinin atanmasını onaylama |
     | SANCTION | PII_VIEW | Müşteri kimlik bilgisini maskesiz görme |
     | ETHICS | VIEW_ASSIGNED | Kendisine atanan etik bildirimleri görme |
     | ETHICS | VIEW_ALL | Tüm etik bildirimleri görme |
     | ETHICS | ASSIGN | Etik bildirimi inceleyiciye atama |
     | ETHICS | INVESTIGATE | Etik bildirimi inceleme, not ve mesaj yazma |
     | ETHICS | CLOSE | Etik bildirimi sonuçlandırma |
     | ETHICS | PARAM_EDIT | Etik hat ayarlarını düzenleme |
     | ETHICS | ROLE_APPROVE | Etik rollerinin atanmasını onaylama |
     | ADMIN | USER_MANAGE | Kullanıcı yönetimi |
     | ADMIN | ROLE_MANAGE | Rol ve yetki matrisi yönetimi |
     | ADMIN | ORG_MANAGE | Teşkilat ve ünvan tanımlarında taslak hazırlama |
     | ADMIN | ORG_APPROVE | Teşkilat ve ünvan tanımlarını onaylama |
     | ADMIN | PARAM_EDIT | Sistem parametrelerinde taslak hazırlama |
     | ADMIN | PARAM_APPROVE | Sistem parametrelerini onaylama |
     | ADMIN | LOG_VIEW | Sistem iz kayıtlarını görüntüleme |

  2. Uygulama açılışında (`backend/src/auth/auth.module.ts` içinde `OnModuleInit`) katalogdaki her yetki `Permission` tablosuna `upsert` edilir (`module+action` benzersiz anahtar; `description` alanına `label` yazılır). Katalogda olmayan yetkiler silinmez, `isDeprecated` alanı `true` yapılır (alan yoksa şemaya `isDeprecated Boolean @default(false)` eklenir) ve rol ekranında gösterilmez.
  3. Var olan dekoratörlerdeki eski eylemleri yeni eylemlere çevir:
     - `{ module: 'X', action: 'MANAGE' }` → ucun yaptığı işe göre tablodaki karşılığı. Hangi uca hangi eylemin geleceği bu maddenin ekindeki **Uç-yetki eşleme tablosu**nda verilmiştir (`docs/plan/ekler/uc-yetki-eslemesi.md`). Bu ek dosya G-05'in ilk adımı olarak şu yöntemle üretilir: `docs/plan/ekler/` klasörünü oluştur; backend'deki her denetleyici ucunu (yöntem, yol, şu anki dekoratör) listeleyen bir tablo yaz; her satıra yukarıdaki katalogdan **tek** bir yetki yaz. Kural: okuma uçları `VIEW`; kayıt oluşturan uçlar `CREATE`; güncelleyen uçlar `EDIT`; silme talebi `DELETE`; onay/ret uçları ilgili `*_APPROVE`/`*_SUPERVISE`; dışa aktarma `EXPORT`; birim yanıt uçları `UNIT_RESPOND`; etik uçları ETHICS eylemleri. Tablo bittikten sonra dekoratörler tabloya göre değiştirilir.
  4. Servislerdeki rol kontrollerini yetki kontrolüne çevir. Bunun için `backend/src/auth/permission.util.ts` dosyasını oluştur:
     ```ts
     export function hasPermission(user: any, module: string, action: string): boolean
     export function getPermissionScope(user: any, module: string, action: string): 'OWN' | 'DEPARTMENT' | 'ALL' | null
     ```
     `user.permissions` dizisi `jwt.strategy.ts` tarafından zaten üretiliyor; fonksiyonlar bu diziyi okur. Ardından:
     - `isAdmin(user)` çağrılarının her biri, o noktada korunan işe karşılık gelen yetkiyle değiştirilir (örnek: silme onayı → `hasPermission(user,'AUDIT','DELETE_APPROVE')`).
     - `isAuditorOrAbove(user)` → `hasPermission(user,'AUDIT','CREATE')`.
     - `isSupervisor(user)` → `hasPermission(user,'AUDIT','FINDING_SUPERVISE')`.
     - `isUnitUser(user)` → `hasPermission(user,'AUDIT','UNIT_RESPOND') && !hasPermission(user,'AUDIT','CREATE')`.
     - `isEthicsSupervisorOrAdmin(user)` → `hasPermission(user,'ETHICS','VIEW_ALL')`.
     - Diğer tüm rol karşılaştırmaları uç-yetki eşleme tablosundaki yetkiyle değiştirilir.
     - `getRoleCodes`, `isAdmin`, `isAuditorOrAbove`, `isUnitUser`, `isSupervisor` özel metotları silinir.
  5. Frontend'de `frontend/lib/permissions-map.ts` tek kaynak olur: `hasPermission(user, module, action)` fonksiyonu burada tanımlanır. `frontend/lib/auth-constants.ts` içindeki `ROLES` nesnesi silinir. Menü öğeleri, sekmeler, butonlar ve sayfa korumaları yetki koduyla gösterilir/gizlenir. Örnek: "Silme taleplerini onayla" butonu `hasPermission(user,'AUDIT','DELETE_APPROVE')` doğruysa görünür.
  6. Seed ve göç: Aşağıdaki roller oluşturulur (kod — ekranda görünen ad — yetkiler):
     - `SISTEM_YONETICISI` — Sistem Yöneticisi — `ADMIN:USER_MANAGE, ADMIN:ROLE_MANAGE, ADMIN:ORG_MANAGE, ADMIN:PARAM_EDIT, ADMIN:LOG_VIEW`
     - `TEFTIS_KURULU_BASKANI` — Teftiş Kurulu Başkanı — `AUDIT` modülünün `UNIT_RESPOND` dışındaki tüm yetkileri (kapsam `ALL`)
     - `TEFTIS_GOZETIM` — Gözetim Sorumlusu — `AUDIT:VIEW, CREATE, EDIT, DELETE, EXPORT, PROGRAM_SUPERVISE, FINDING_SUPERVISE, PII_VIEW` (kapsam `ALL`)
     - `MUFETTIS` — Müfettiş — `AUDIT:VIEW, CREATE, EDIT, DELETE, EXPORT` (kapsam `OWN`: yalnızca ekibinde olduğu denetimler)
     - `BIRIM_KULLANICISI` — Birim Kullanıcısı — `AUDIT:VIEW, AUDIT:UNIT_RESPOND, CONTROL:VIEW, CONTROL:UNIT_RESPOND, RISK:VIEW, RISK:UNIT_RESPOND` (kapsam `DEPARTMENT`)
     - `IC_KONTROL_YONETICISI` — İç Kontrol Yöneticisi — `CONTROL` modülünün `UNIT_RESPOND` dışındaki tüm yetkileri
     - `IC_KONTROL_UZMANI` — İç Kontrol Uzmanı — `CONTROL:VIEW, CREATE, EDIT, EXPORT, TEST_EXECUTE`
     - `RISK_YONETICISI` — Risk Yönetimi Yöneticisi — `RISK` modülünün `UNIT_RESPOND` dışındaki tüm yetkileri
     - `RISK_UZMANI` — Risk Uzmanı — `RISK:VIEW, DATA_UPLOAD, CALCULATE, EDIT, EXPORT, LIMIT_EDIT`
     - `RISK_IZLEYICI` — Risk İzleyici — `RISK:VIEW`
     - `UYUM_GOREVLISI` — Uyum Görevlisi — `SANCTION` modülünün tüm yetkileri
     - `UYUM_UZMANI` — Uyum Uzmanı — `SANCTION:VIEW, SCREEN, MATCH_DECIDE, LIST_UPDATE, EXPORT, PARAM_EDIT`
     - `ETIK_KURULU` — Etik Kurulu Üyesi — `ETHICS` modülünün tüm yetkileri
     - `ETIK_INCELEYICI` — Etik İnceleyici — `ETHICS:VIEW_ASSIGNED, ETHICS:INVESTIGATE`
     - `ONAYCI_SISTEM` — Sistem Parametre Onaycısı — `ADMIN:PARAM_APPROVE, ADMIN:ORG_APPROVE` (bu rol `SISTEM_YONETICISI` ile aynı kişiye atanamaz, bkz. G-18)

     Eski rol kodlarını yenisine taşıyan göç: `ADMIN`→`SISTEM_YONETICISI`, `AUDIT_ADMIN`→`TEFTIS_KURULU_BASKANI`, `AUDIT_INSPECTOR`→`MUFETTIS`, `AUDIT_UNIT`→`BIRIM_KULLANICISI`, `RISK_ADMIN`→`RISK_YONETICISI`, `RISK_VIEWER`→`RISK_IZLEYICI`, `SANCTION_ADMIN`→`UYUM_GOREVLISI`, `COMPLIANCE_ADMIN`→`IC_KONTROL_YONETICISI`. Göç kullanıcı-rol bağlarını korur; eski roller `isDeleted=true` yapılır.
  7. `PermissionsGuard` yetki reddettiğinde dönen mesaj: `Bu işlem için "<label>" yetkiniz bulunmuyor.` (`<label>` katalogdaki ad). `AUDIT:CREATE` gibi kod kullanıcıya gösterilmez.
- **Kabul ölçütü:**
  - Madde başındaki `grep` komutu backend ve frontend'de sıfır sonuç verir (yalnızca `permission.util.ts` ve `permissions-map.ts` içindeki genel fonksiyonlar hariç).
  - `docs/plan/ekler/uc-yetki-eslemesi.md` dosyasında her uç için tek yetki yazılıdır ve dekoratörler bu tabloyla birebir aynıdır (eşleme testi: `backend/src/auth/permission-catalog.spec.ts` dosyasında tüm denetleyicileri tarayıp her ucun ya `@Public()` ya da katalogda bulunan bir `@RequirePermissions` taşıdığını doğrulayan test yazılır).
  - Ayarlar > Rol ve Yetki ekranında yetkiler tablodaki Türkçe adlarla görünür.
- **Bağımlılık:** G-01

## G-06 — Kapsam (kendi / birimi / tümü) kısıtının uygulanmaması

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/auth/strategies/jwt.strategy.ts` (kapsam hesaplanıyor), `backend/src/auth/guards/permissions.guard.ts` (kullanılmıyor), tüm liste ve detay servisleri
- **Sorun:** Rol-yetki bağında `scope` (`OWN`, `DEPARTMENT`, `ALL`) tutuluyor ve oturumda hesaplanıyor ama hiçbir yerde uygulanmıyor. Bir birim kullanıcısı başka birimin bulgusunun kimliğini bilirse detayını açabilir; bir müfettiş ekibinde olmadığı denetimi görebilir.
- **Yapılacak:**
  1. `backend/src/auth/scope.util.ts` dosyasını oluştur ve şu fonksiyonu yaz:
     `export function buildScopeWhere(user, module, action, entity: 'audit'|'finding'|'controlDeficiency'|'riskAlert'|'riskAction'|'ethicsReport'): object`
     - `ALL` → `{}`
     - `DEPARTMENT` → kullanıcının bağlı olduğu teşkilat birimi kimliği (`user.orgUnitId`, Y-05 ile eklenir; Y-05 bitene kadar `user.department` metni) ile eşleşen kayıtlar. Varlık bazında alan: denetim için `auditableUnitId`, bulgu için `audit.auditableUnitId` ya da `responsibleUnitId`, kontrol eksikliği için `responsibleUnitId`, risk uyarısı için `birimId`, risk aksiyonu için `sorumluBirimId`.
     - `OWN` → denetim ve bulgu için kullanıcının `AuditTeamMember` kaydı bulunan denetimler; etik bildirim için `assigneeId = user.id`; diğerleri için `createdById = user.id`.
  2. Her liste servisinde (`getAllAudits`, `getAllFindings`, `getControlDeficiencies`, `getAllAlerts`, risk aksiyon listesi, `ethics.service.getReports`) sorgu `where` nesnesine `AND: [buildScopeWhere(...)]` eklenir.
  3. Her detay servisinde (`getAudit`, `getFinding`, kontrol eksikliği detayı, uyarı detayı, etik bildirim detayı) kayıt okunduktan sonra aynı koşul doğrulanır; uymuyorsa `NotFoundException('Kayıt bulunamadı.')` atılır (varlığı ele vermemek için 403 değil 404).
  4. Dışa aktarma uçları aynı kapsamı kullanır.
- **Kabul ölçütü:** `backend/src/auth/scope.util.spec.ts` içinde üç kapsam için test. Uçtan uca: A birimi kullanıcısı B biriminin bulgu kimliğiyle `GET /audit/findings/:id` yaptığında `404` alır. Ekibinde olmadığı denetimin kimliğiyle müfettiş `404` alır.
- **Bağımlılık:** G-05; Y-05 sonrası `orgUnitId`'ye geçiş yapılır.

## G-07 — Toplu alan atama (DTO doğrulaması olmayan uçlar)

- **Öncelik:** KRİTİK (bu fazda yalnızca aşağıdaki uçlar; kalan uçlar A-05'te)
- **Yer:** 119 uçta `@Body() data: any` (liste: `grep -rn "@Body() [a-zA-Z]*: any" backend/src`)
- **Sorun:** Gövde doğrulanmadığı için `main.ts`'deki `whitelist: true` işe yaramıyor; istemci `status`, `isDeleted`, `approvedById`, `reporterId`, `createdById` gibi alanları gönderip doğrudan yazdırabiliyor (servisler `...data` ile `create/update` yapıyor).
- **Yapılacak:** Aşağıdaki uçlar için `class-validator` dekoratörlü DTO yaz; DTO'da yalnızca kullanıcının girmesi gereken alanlar bulunur; servis çağrısında `...data` yerine alanlar tek tek aktarılır:
  - `POST /audit/audits`, `PUT /audit/audits/:id`
  - `POST /audit/findings`, `PUT /audit/findings/:id`
  - `PUT /control/deficiencies/:id/status` (durum yalnızca A-01 sözlüğündeki değerlerden biri olabilir)
  - `POST /admin/roles`, `PUT /admin/roles/:id/permissions`, `PUT /admin/users/:id/roles`
  - `POST /audit/ethics` (herkese açık uç: yalnızca `type`, `title`, `description`, `anonymous`, `email`, `priority` kabul edilir; diğer her alan reddedilir)
  - `POST /governance/config`, `POST /governance/import`
  - `PATCH /profile/me` (yalnızca telefon, fotoğraf ve iletişim alanları; `department`, `title`, `roles`, `isActive` kabul edilmez)
  - Tüm `@Public()` uçlar
- **Kabul ölçütü:** Bu uçlara fazladan alan (örnek: `"status":"Kapatıldı"`, `"isDeleted":true`) gönderildiğinde `400` döner (`forbidNonWhitelisted: true` bu DTO'larda etkin). Her DTO için en az bir birim testi.
- **Bağımlılık:** A-01 (durum sözlüğü) için `status` doğrulaması A-01 bitince bağlanır.

## G-08 — Yetki dekoratörü olmayan uçlar

- **Öncelik:** YÜKSEK
- **Yer ve yapılacak:** Aşağıdaki uçlara belirtilen dekoratör eklenir; denetleyici içindeki elle yazılmış rol kontrolleri silinir.

  | Uç | Eklenecek yetki |
  |---|---|
  | `GET /governance/config` | Yetkisiz kalır (tüm oturumlar okur; yalnızca ekranda kullanılan kimlik ve görünüm ayarlarını döndürecek şekilde Y-01'de daraltılır) |
  | `GET /governance/versions`, `GET /governance/versions/:id`, `GET /governance/export`, `GET /governance/diagnostics` | `AUDIT:GOVERNANCE_EDIT` |
  | `POST /governance/config` | `AUDIT:GOVERNANCE_EDIT` |
  | `POST /governance/versions/:id/publish`, `POST /governance/versions/:id/rollback`, `POST /governance/import` | `AUDIT:GOVERNANCE_PUBLISH` |
  | `POST /governance/upload-logo` | `ADMIN:PARAM_EDIT` |
  | `POST /governance/self-heal` | Uç silinir (bkz. T-20) |
  | `POST /audit/company-documents`, `/upload`, `/:id/upload-version`, `/:id/version` | `AUDIT:CREATE` |
  | `GET /organization/tree`, `/units`, `/titles` | Yetkisiz kalır (oturum açmış herkes, seçim listeleri için) |
  | `GET /pharos/status` | Uç ve `pharos` modülü incelenir: yalnızca sürüm bilgisi döndürüyorsa yetkisiz kalır; başka veri döndürüyorsa `ADMIN:LOG_VIEW` |
  | `GET /documents/categories` | `AUDIT:VIEW` |
  | `GET /secure-files/photos/:filename` | Yetkisiz kalır (oturum gerekli) |
  | `GET /secure-files/assets/:filename` | Yetkisiz kalır (oturum gerekli) |
  | `/profile/me/*` (16 uç) | Yetkisiz kalır; servis yalnızca `req.user.id` kaydına işlem yapar (doğrulanır) |
  | `/notifications/*`, `/jobs/:jobId` | Yetkisiz kalır; `jobs` ucu işi başlatan kullanıcı dışındakine `404` döner |

- **Kabul ölçütü:** G-05'te yazılan `permission-catalog.spec.ts` testi, yukarıda "yetkisiz kalır" denen uçları bir izin listesinde tutar; bunların dışında dekoratörsüz uç kalmaz.
- **Bağımlılık:** G-05

## G-09 — Active Directory bağlantısı

- **Durum:** Yapıldı (30.12.2026). Aşağıdaki maddelerden farklı olanlar: `LDAP_CA_CERT_PATH` yalnızca kurumun kendi kök sertifikası varsa gerekir, sertifika doğrulaması her durumda açıktır. Dizinde kapatılan hesap girişte değil, okuma hesabıyla saatte bir yapılan kontrolde pasife alınır, devir ve bildirim kuralları da işler. Roller dizin gruplarından alınmaz, platformdaki yetki talebi ve onay akışıyla verilir. Sürdürülmeyen `ldapjs` yerine `ldapts` kullanılır. Samba etki alanı denetleyicisiyle denendi.

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/auth/ldap.service.ts`, `backend/src/auth/auth.service.ts`
- **Sorun:** Bağlantı `ldap://` (şifresiz) yapılıyor; kullanıcının bilgisayar açılış şifresi ağda açık metin gidiyor. Varsayılan sunucu ve alan adı koda gömülü. Boş şifre kontrolü yok (AD, boş şifreli bind'i anonim bağlantı olarak kabul edebilir; bu durumda herkes herhangi bir kullanıcı adıyla girer). AD'de devre dışı bırakılan kullanıcının sistemdeki durumu güncellenmiyor. AD grubu ile rol eşlemesi yok.
- **Yapılacak:**
  1. `ldapUrl` ve `ldapDomain` getter'larındaki varsayılan değerleri sil. `LDAP_ENABLED=true` iken `LDAP_URL` ya da `LDAP_DOMAIN` tanımsızsa uygulama şu mesajla başlamaz: `LDAP etkin ama LDAP_URL veya LDAP_DOMAIN tanımlı değil.`
  2. `LDAP_URL` `ldaps://` ile başlamıyorsa uygulama şu mesajla başlamaz: `Active Directory bağlantısı yalnızca ldaps:// ile yapılabilir.` (İstisna yok.)
  3. `ldap.createClient` seçeneklerine `tlsOptions: { ca: [fs.readFileSync(process.env.LDAP_CA_CERT_PATH)], rejectUnauthorized: true }` ekle. `LDAP_CA_CERT_PATH` zorunlu ortam değişkeni olur.
  4. `authenticate(username, password)` başında: `password` boşsa, yalnızca boşluktan oluşuyorsa ya da `username` boşsa bind yapmadan `false` dön.
  5. Kullanıcı adındaki `\`, `/`, `*`, `(`, `)`, `\0` karakterlerini reddet (LDAP enjeksiyonu).
  6. Başarılı bind'den sonra aynı oturumla kullanıcının `userAccountControl` ve `memberOf` özniteliklerini oku (`LDAP_BASE_DN` altında `(sAMAccountName=<kullanıcı>)` araması). `userAccountControl & 2` ise (hesap devre dışı) girişi reddet ve sistemdeki kullanıcıyı `isActive=false` yap.
  7. `memberOf` listesini Ayarlar'daki **AD grup – rol eşleme** tablosuyla karşılaştır (Y-07). Eşleme tablosu boşsa rol ataması değiştirilmez. Eşleme varsa: kullanıcının sistemdeki rolleri, eşleşen grupların rolleriyle güncellenir; her değişiklik `AD_ROL_SENKRONU` iz kaydıyla yazılır. AD'den gelen rol değişikliği G-18'deki onay akışından muaftır (onay AD tarafında verilmiş sayılır), ancak teftiş/etik rolleri için eşleme tablosundaki satırın kendisi onaylı olmak zorundadır.
  8. `backend/.env.example` içine şu satırları ekle (değerleri boş): `LDAP_ENABLED=`, `LDAP_URL=`, `LDAP_DOMAIN=`, `LDAP_BASE_DN=`, `LDAP_CA_CERT_PATH=`. Dosya başındaki yorumlarda kurum alan adı geçmez.
- **Kabul ölçütü:** `ldap.service.spec.ts` dosyası: boş şifre bind çağırmadan `false` döner; `ldap://` adresinde servis başlatılamaz; `userAccountControl=514` olan kullanıcı reddedilir. Kodda `emlakkatilimtfs` metni geçmez.
- **Bağımlılık:** Y-07 (eşleme tablosu); Y-07 yoksa adım 7 atlanır ve Y-07'de tamamlanır.
- **Not (kullanıcı için):** Bu yapıyla kullanıcı bilgisayar açılış şifresini giriş ekranına yazar. Şifre yazmadan otomatik giriş (Windows tümleşik oturum) kurumun BT altyapısında ayrıca yapılandırma gerektirir; IT teslim kılavuzunda ayrı başlık olarak anlatılacaktır, bu planda kodlanmaz.

## G-10 — Oturum belirtecinin tarayıcıda saklanması ve sayfa koruması

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/context/AuthContext.tsx` (belirteçler `localStorage`'da ve JavaScript ile yazılan `access_token` çerezinde), `frontend/middleware.ts`, `frontend/next.config.js`, `backend/src/auth/auth.controller.ts`
- **Sorun:** Erişim ve 7 günlük yenileme belirteci `localStorage`'da; sayfaya sızan herhangi bir betik bunları okuyabilir. `middleware.ts` yalnızca çerezin var olup olmadığına bakıyor. Uygulamada içerik güvenlik politikası (CSP) başlığı yok.
- **Yapılacak:**
  1. Backend `POST /auth/login` ve `POST /auth/refresh` yanıtında belirteçleri gövdede döndürmeyi bırak; iki çerez yaz: `pharos_at` (erişim) ve `pharos_rt` (yenileme). Çerez seçenekleri: `httpOnly: true`, `secure: process.env.COOKIE_SECURE !== 'false'`, `sameSite: 'strict'`, `path: '/'` (yenileme çerezi için `path: '/api/v1/auth'`), `maxAge` belirteç süresi.
  2. `jwt.strategy.ts` belirteci önce `pharos_at` çerezinden, yoksa `Authorization` başlığından okur (`ExtractJwt.fromExtractors`). `cookie-parser` paketi `main.ts`'de etkinleştirilir.
  3. `POST /auth/logout` iki çerezi siler ve yenileme belirtecini veritabanından siler.
  4. Durum değiştiren her istekte (POST/PUT/PATCH/DELETE) çift gönderimli CSRF koruması: backend girişte `pharos_csrf` adlı `httpOnly: false` çerez yazar; frontend `api-client.ts` bu değeri `X-CSRF-Token` başlığına koyar; backend'de global bir koruyucu (`CsrfGuard`) çerez ile başlığı karşılaştırır. `@Public()` etik bildirim uçları ve giriş ucu muaftır.
  5. `AuthContext.tsx` içinde `localStorage.setItem('access_token'|'refresh_token', ...)`, `document.cookie = 'access_token=...'` satırlarını sil. Kullanıcı bilgisi `GET /auth/me` ile alınır ve yalnızca bellekte (React durumu) tutulur.
  6. `middleware.ts`: korunan yollarda `pharos_at` çerezi yoksa `/login`'e yönlendir. Herkese açık yollar listesi tam olarak: `/login`, `/ethics`, `/ethics/*`, `/audit/fast-track` (G-11 sonrası `/hizli-onay/*`). `/audit/fast-track` uygulama kabuğu dışına taşınır (G-11).
  7. `next.config.js` içine `headers()` ile tüm yollar için şu başlıklar eklenir: `Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`. (Next.js geliştirme modunda `script-src` için `'unsafe-eval'` yalnızca `NODE_ENV=development` iken eklenir.)
  8. `backend/src/main.ts` içindeki helmet CSP yapılandırmasından `fonts.googleapis.com` ve `fonts.gstatic.com` kaldırılır (kurum içi ağda dış kaynak yok; yazı tipleri yerelde).
- **Kabul ölçütü:** Girişten sonra tarayıcı geliştirici araçlarında `localStorage` içinde belirteç yoktur; `document.cookie` ile `pharos_at` okunamaz. CSRF başlığı olmadan yapılan `POST` `403` döner. Uygulama tüm modüllerde çalışmaya devam eder (99 ekran yeniden gezilir).
- **Bağımlılık:** A-02 (tek API istemcisi) ile aynı anda yapılır.

## G-11 — Hızlı onay (fast-track) bağlantısı

> **Kaldırıldı (26.12.2026).** Oturum açmadan bulgu onaylama yolu tamamen kalktı; e-postadaki düğme portalda bulgunun sayfasını açar, giriş yapmamış kişi önce giriş ekranını görür.

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/audit/audit.controller.ts` 1026-1061. satırlar (`fast-track-details`, `fast-track-authenticate`, `fast-track-approve`, `fast-track-download`), `backend/src/audit/finding.service.ts` (`getFastTrackDetails`, `fastTrackAuthenticate`, `fastTrackApprove`), `frontend/app/audit/fast-track/page.tsx`
- **Sorun:** Bağlantıdaki belirteç adres satırında (`?token=`) taşınıyor; sunucu, vekil sunucu ve tarayıcı geçmişine düşüyor. Sayfa uygulama kabuğu (yan menü, "Genel Bakış" başlığı) içinde açılıyor.
- **Yapılacak:**
  1. E-postadaki bağlantı biçimi `https://<adres>/hizli-onay/<bağlantıKimliği>` olur. `bağlantıKimliği` 32 baytlık rastgele değerin base64url karşılığıdır; veritabanında yalnızca SHA-256 özeti, bulgu kimliği, son geçerlilik tarihi (Ayarlar: `TEFTIS_HIZLI_ONAY_GECERLILIK_SAAT`, varsayılan `72`) ve kullanıldı bilgisi saklanır.
  2. Sayfa açıldığında yalnızca "Bu işlem için kurum kullanıcı adınız ve bilgisayar şifrenizle giriş yapın" formu görünür; bulgu içeriği kimlik doğrulamadan önce gösterilmez. Kimlik doğrulama AD ile yapılır (G-09) ve giriş yapan kişinin bulgunun sorumlu birim yöneticisi olduğu doğrulanır.
  3. Kimlik doğrulamadan sonra 15 dakika geçerli, yalnızca bu bulguya ait işlemler için kullanılabilen bir oturum çerezi (`pharos_ft`, `httpOnly`) yazılır; detay, kanıt indirme ve onay uçları bu çerezle çalışır.
  4. Bağlantı onay işlemi tamamlanınca bir daha kullanılamaz.
  5. Sayfa `frontend/app/hizli-onay/[kimlik]/page.tsx` yoluna taşınır ve `app/layout.tsx` kabuğu yerine sade bir düzen kullanır (logo, başlık "Bulgu Yanıtı ve Onayı", içerik). Eski `/audit/fast-track` yolu kaldırılır.
- **Kabul ölçütü:** Sunucu günlüğünde ve tarayıcı geçmişinde belirteç görünmez. Süresi geçmiş ya da kullanılmış bağlantı şu mesajı verir: `Bu bağlantının süresi dolmuş veya daha önce kullanılmış. Lütfen Teftiş Kurulu ile iletişime geçin.`
- **Bağımlılık:** G-09, G-10

## G-12 — Bağımsızlık beyanı koruyucusu

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/auth/guards/independence.guard.ts`
- **Sorun:** Kullanıcıya gösterilen mesajda "IIA Standart 1100" atfı var. Beyan zorunluluğu olan roller 13 rol kodu olarak koda gömülü. Yeni yılın ilk günü, yeni yıl beyanını vermemiş tüm müfettişler aniden kilitleniyor.
- **Yapılacak:**
  1. Mesajı şu metinle değiştir: `Teftiş kayıtlarına erişebilmek için <YIL> yılı bağımsızlık ve tarafsızlık beyanınızı vermeniz ve beyanınızın onaylanmış olması gerekir. Beyanınızı Çalışma Alanım > Bağımsızlık sekmesinden verebilirsiniz.`
  2. Rol listesini sil. Koruyucu, `AUDIT:CREATE` yetkisine sahip her kullanıcıya uygulanır (`hasPermission`).
  3. Geçiş süresi parametresi: `TEFTIS_BEYAN_GECIS_GUN` (varsayılan `0`, yani bugünkü davranış). Değer `n` ise yeni yılın ilk `n` günü önceki yılın onaylı beyanı yeterli sayılır ve ekranın üstünde şu uyarı görünür: `<YIL> yılı bağımsızlık beyanınızı <SON TARİH> tarihine kadar vermeniz gerekiyor.`
  4. Statü metinleri (`Onaylandı`, `Bekliyor` vb.) A-01 sözlüğünden okunur.
- **Kabul ölçütü:** Kodda `IIA` ve `1100` geçmez. Beyanı olmayan müfettiş teftiş uçlarında `403` ve yukarıdaki mesajı alır; beyanı onaylanan müfettiş erişir (birim testi).
- **Bağımlılık:** G-05, Y-02

## G-13 — Kişisel veri maskeleme

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/common/data-masking.interceptor.ts`
- **Sorun:** Maskesiz görme hakkı olan 22 rol kodu koda gömülü (bir kısmı hiç yok: `YÖNETİCİ`, `DENETİM_MÜDÜRÜ`). Alan adına göre maskeleme yapılıyor; kurum içi e-posta adresleri de maskeleniyor ve bu, birim kullanıcısının yazışma yapmasını engelliyor.
- **Yapılacak:**
  1. Rol listesini sil. İstek hangi modüle aitse (yol önekinden: `/audit`→AUDIT, `/sanction`→SANCTION, `/control`→CONTROL, `/risk`→RISK) kullanıcının o modülde `PII_VIEW` yetkisi varsa maskeleme yapılmaz. CONTROL ve RISK modüllerinde `PII_VIEW` yoktur; bu modüllerde müşteri kimlik alanları her zaman maskelenir.
  2. Maskelenecek alanlar listesi (tam liste): `tckn`, `vkn`, `kimlikNo`, `pasaportNo`, `telefon`, `phone`, `gsm`, `iban`, `adres`, `address`, `dogumTarihi`, `birthDate`. E-posta alanları (`email`) listeden çıkarılır.
  3. Maskeleme biçimi: TCKN/VKN için ilk 3 ve son 2 hane açık (`123******01`), telefon için son 4 hane açık, IBAN için ilk 4 ve son 4 açık, diğerleri tamamen `***`.
- **Kabul ölçütü:** `data-masking.interceptor.spec.ts`: `SANCTION:PII_VIEW` olmayan kullanıcıya TCKN maskeli döner, olana açık döner; e-posta hiçbir durumda maskelenmez.
- **Bağımlılık:** G-05

## G-14 — İz kaydı (değiştirilemez kayıt zinciri)

- **Öncelik:** YÜKSEK
- **Yer:** `backend/src/common/prisma.service.ts` (`$use` ara katmanı, `modelTranslator`), `backend/src/audit/audit-log.service.ts`, `backend/src/common/audit-log-chain.util.ts`, `backend/src/auth/auth.service.ts` (`createWormAuthLog`)
- **Sorun:**
  - Global kayıt izi, işlemi yapan kişiyi verinin içindeki `updatedBy/createdBy/userId` alanlarından tahmin ediyor; bulamazsa "Sistem" yazıyor. IP yok. Güncellemede eski değer yok, silmede silinen içerik yok.
  - Zincir özeti (hash) üç ayrı yerde hesaplanıyor (kopya kod). Eşzamanlı yazımda iki kayıt aynı önceki özete bağlanabiliyor. Birden fazla sunucu örneğinde zincir çatallanır.
  - `AuditLog` kaydının `hash/previousHash` alanlarının "onarım" amacıyla güncellenmesine izin veriliyor; bu, değiştirilemezlik ilkesini deler.
  - Varsayılan kullanıcı adı `System` (İngilizce), hedef türü `General`.
  - `modelTranslator` içinde var olmayan `OrganizationNode` modeli ve yanlış yazımlar ("Ünvan tanımı", "Çalışma kağıdı", "EDD kaydı").
- **Yapılacak:**
  1. `backend/src/common/request-context.ts` oluştur: `AsyncLocalStorage<{ userId?: string; userName?: string; ip?: string; requestId: string; path: string }>`. `app.module.ts`'de global bir ara katman (middleware) her istekte bağlamı doldurur (`userId` JWT doğrulamasından sonra koruyucuda eklenir).
  2. Prisma `$use` ara katmanını Prisma istemci uzantısına (`$extends({ query: { $allModels: { ... } } })`) taşı. Güncelleme ve silme işlemlerinde önce eski kaydı oku; iz kaydına `oldValues` ve `newValues` (yalnızca değişen alanlar) JSON olarak yaz. Kullanıcı ve IP bağlamdan okunur; bağlam yoksa (zamanlanmış iş) kullanıcı `Zamanlanmış görev: <iş adı>` yazılır.
  3. Zincir hesabını tek fonksiyona indir: `audit-log-chain.util.ts` içinde `appendChainedLog(tx, entry)`. Diğer iki kopya (`audit-log.service.ts` ve `auth.service.ts` içindeki) bu fonksiyonu çağırır. Fonksiyon, tek satırlık `AuditLogChainHead` tablosundaki son özeti satır kilidiyle (`SELECT ... FOR UPDATE`, MS SQL'de `WITH (UPDLOCK, ROWLOCK)`) okuyup aynı işlem (transaction) içinde günceller; böylece birden çok sunucu örneğinde de zincir tektir.
  4. `AuditLog` modelinde `update`, `updateMany`, `delete`, `deleteMany`, `upsert` işlemleri istemci uzantısında engellenir (`throw new Error('İz kayıtları değiştirilemez.')`). Onarım kodu silinir. Zincir kırılırsa yapılacak tek şey "Bütünlük Doğrula" ekranında kırık noktayı göstermektir.
  5. Varsayılan değerler: kullanıcı `Sistem`, hedef türü `Genel`.
  6. `modelTranslator` sözlüğünü `backend/src/common/model-labels.ts` dosyasına taşı, `OrganizationNode` satırını sil, yazımları düzelt: `Ünvan tanımı`, `Çalışma kâğıdı`, `Sıkılaştırılmış tedbir kaydı` (MS-12 cevabına göre).
  7. `app.module.ts` 85-92. satırlardaki her isteğin tam adresini yazan günlük kaydı: sorgu dizgisi (query string) yazılmaz; `/audit/ethics` ile başlayan yollar hiç yazılmaz.
- **Kabul ölçütü:** Bir bulgunun risk düzeyi değiştirildiğinde iz kaydında işlemi yapan kişinin kimliği, IP'si, eski ve yeni değer görünür. `prisma.auditLog.update(...)` çağrısı hata verir. İki eşzamanlı yazımla yapılan testte zincir doğrulaması geçer.
- **Bağımlılık:** —

## G-15 — Sağlık ucu bilgi sızdırması

- **Öncelik:** ORTA
- **Yer:** `backend/src/health.controller.ts`
- **Yapılacak:** `GET /health` yalnızca `{ "durum": "çalışıyor" }` döndürür. `auditron` metni, SMTP yapılandırma bilgisi ve sürüm dışı her bilgi kaldırılır. `GET /health/ready` yalnızca veritabanı bağlantısını denetler ve `{ "durum": "hazır" }` ya da `503` döner; iz kaydı zinciri doğrulaması bu uçtan kaldırılıp Ayarlar > Sistem İz Kayıtları > "Bütünlük Doğrula" butonuna (yetki: `ADMIN:LOG_VIEW`) taşınır.
- **Kabul ölçütü:** Oturumsuz `GET /health` yanıtı tek alan içerir.
- **Bağımlılık:** —

## G-16 — İstek boyutu ve dosya yükleme sınırları

- **Öncelik:** ORTA
- **Yer:** `backend/src/main.ts` (50 MB JSON sınırı), tüm `FileInterceptor` kullanımları
- **Yapılacak:**
  1. JSON gövde sınırı `5mb` olur. Örneklem verisi büyük olduğu için örneklem uçları (`/audit/sampling/*`) JSON yerine dosya yüklemeyle çalışır (zaten `generateAdvancedSampleWithFile` var; JSON gövdeli `generateAdvancedSample` ucu kaldırılır — T-04).
  2. Her `FileInterceptor`'a `limits: { fileSize: <değer> }` eklenir. Değer parametreden okunur: `GUVENLIK_AZAMI_DOSYA_MB` (varsayılan `25`). Etik bildirim eki için ayrı parametre `ETIK_AZAMI_DOSYA_MB` (varsayılan `10`).
  3. `file-security.validator.ts` her yüklemede çağrılır (yüklemeyi yapan tüm uçlarda `grep FileInterceptor` ile kontrol edilir).
- **Kabul ölçütü:** 26 MB dosya `413` döner ve mesaj `Dosya boyutu 25 MB sınırını aşıyor.` olur.
- **Bağımlılık:** Y-02

## G-17 — Geliştirici rol değiştirici

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/components/DevRoleSwitcher.tsx` ve onu çağıran tüm düzen (layout) dosyaları (`grep -rn DevRoleSwitcher frontend`)
- **Sorun:** Bileşen gerçek kişi adları içeriyor ve teslim paketinde kalmamalı. Bazı düzenlerde koşulsuz çağrılıyor.
- **Yapılacak:** Bileşen dosyasını ve tüm çağrılarını sil. Geliştirme ortamında farklı rolle deneme için seed'deki örnek kullanıcılar kullanılır.
- **Kabul ölçütü:** `grep -rn DevRoleSwitcher frontend` sonuç vermez.
- **Bağımlılık:** —

## G-18 — Rol atamada görev ayrılığı ve onay

> **Durum:** Yapıldı (25.12.2026). Uygulanan kural `uygulama-notlari.md` içindedir.

- **Öncelik:** KRİTİK
- **Yer:** `backend/src/admin/admin.service.ts` (`updateUserRoles`, `updateRolePermissions`), `frontend/app/settings/page.tsx` (Kullanıcı Rol Atamaları sekmesi)
- **Sorun:** Sistem yöneticisi kendine dahil herkese her rolü tek başına atayabiliyor; kendine teftiş ya da etik rolü verip bu verilere erişebilir. Rol yetkileri de tek kişi tarafından değiştiriliyor. İz kaydına kullanıcı kimliği yerine görünen ad, değişiklikten önceki hal yerine yalnızca yeni liste yazılıyor.
- **Yapılacak:**
  1. Kullanıcı kendi rollerini değiştiremez: `actorId === userId` ise `ForbiddenException('Kendi rollerinizi değiştiremezsiniz.')`.
  2. Rol ve rol-yetki değişiklikleri doğrudan uygulanmaz; A-07'de tanımlanan `ChangeRequest` tablosuna talep olarak yazılır (`konu`: `KULLANICI_ROL` ya da `ROL_YETKI`; `oncekiJson`/`sonrakiJson`: değişiklikten önceki ve sonraki rol ya da yetki listesi). Bu madde A-07'den önce uygulanacağı için A-07'nin 1. ve 2. adımları (tablo ve servis) bu maddeyle birlikte yapılır; A-07'nin kalan adımları Faz 2'de tamamlanır.
  3. Onaycı kuralı: talep edilen değişiklik hangi modülün yetkilerini ekliyor ya da çıkarıyorsa, o modülün `ROLE_APPROVE` yetkisine sahip bir kullanıcı onaylar (AUDIT → Teftiş Kurulu Başkanı, ETHICS → Etik Kurulu, CONTROL → İç Kontrol Yöneticisi, RISK → Risk Yöneticisi, SANCTION → Uyum Görevlisi). Yalnızca ADMIN modülü yetkisi değişiyorsa `ADMIN:PARAM_APPROVE` yetkilisi onaylar. Birden çok modülü etkileyen talep, her modülün onaycısı onaylayınca uygulanır.
  4. Talebi yapan kişi talebi onaylayamaz.
  5. Onaylanınca değişiklik uygulanır ve iz kaydına `oncekiJson`, `sonrakiJson`, talep eden ve onaylayan kullanıcı kimlikleri yazılır.
  6. Ayarlar > Erişim Yönetimi ekranına "Onay Bekleyen Değişiklikler" sekmesi eklenir: sütunlar `Talep Tarihi`, `Talep Eden`, `Tür`, `Hedef`, `Değişiklik` (eklenen yetkiler yeşil, çıkarılanlar kırmızı), `Onaycı Modül`, `İşlem` (Onayla / Reddet, ret açıklaması zorunlu).
  7. Kilitlenme koruması: sistemde hiç `ADMIN:ROLE_MANAGE` yetkili aktif kullanıcı kalmayacaksa talep oluşturulamaz (var olan "son yönetici" kontrolü korunur).
  8. İlk kurulumda onaycı yoksa: seed, `TEFTIS_KURULU_BASKANI`, `ETIK_KURULU`, `IC_KONTROL_YONETICISI`, `RISK_YONETICISI`, `UYUM_GOREVLISI`, `ONAYCI_SISTEM` rollerinin ilk atamasını kurulum betiği (S-02) üzerinden doğrudan yapar; bu tek seferlik atama iz kaydına `KURULUM_ILK_ROL_ATAMASI` olarak yazılır.
- **Kabul ölçütü:** Sistem yöneticisi kendine `MUFETTIS` rolü atamak istediğinde `403`. Başka kullanıcıya `MUFETTIS` rolü atama talebi, `AUDIT:ROLE_APPROVE` yetkili kişi onaylayana kadar uygulanmaz. Birim testleri bu iki senaryoyu kapsar.
- **Bağımlılık:** G-05, A-07 (1. ve 2. adım bu maddeyle birlikte)

## G-19 — Herkese açık etik uçlarında takip kodunun adres satırında taşınması

- **Öncelik:** ORTA
- **Yer:** `backend/src/common/secure-file.controller.ts` `getEthicsFile` (`?trackingCode=`), `backend/src/audit/ethics.controller.ts` `query/:code`, `query/:code/message`, `query/:code/evidence`
- **Yapılacak:** Takip kodu yol ve sorgu parametresi yerine `X-Takip-Kodu` başlığında taşınır. Uç yolları `GET /audit/ethics/query`, `POST /audit/ethics/query/message`, `POST /audit/ethics/query/evidence`, `GET /secure-files/ethics/:filename` olur. Frontend etik sorgu sayfası buna göre güncellenir.
- **Kabul ölçütü:** Sunucu ve vekil sunucu günlüklerinde takip kodu görünmez.
- **Bağımlılık:** E-01

## G-20 — Yerel hesaplar

> **Durum:** Yapıldı (25.12.2026). Uygulanan kural `uygulama-notlari.md` içindedir.

- **Öncelik:** ORTA
- **Yer:** `backend/src/auth/auth.service.ts`, `backend/prisma/schema.prisma` `User`
- **Sorun:** LDAP etkinken de yerel şifreli giriş herkes için açık; örnek kullanıcıların hepsinin şifresi `Test1234!`.
- **Yapılacak:**
  1. `LDAP_ENABLED=true` iken yalnızca `isLocalAccount=true` işaretli kullanıcılar yerel şifreyle girebilir (alan yoksa eklenir, varsayılan `false`). Bu hesap türü acil durum hesabıdır; her girişinde `YEREL_HESAP_GIRISI` iz kaydı yazılır ve `ADMIN:LOG_VIEW` yetkili kullanıcılara bildirim gider.
  2. Seed'de örnek kullanıcıların şifresi sabit yazılmaz; `SEED_DEFAULT_PASSWORD` ortam değişkeninden okunur, tanımsızsa seed çalışmaz (S-01).
- **Kabul ölçütü:** LDAP etkinken `isLocalAccount=false` kullanıcı yerel şifreyle giremez.
- **Bağımlılık:** G-09

## G-21 — Oturum zaman aşımı

- **Öncelik:** DÜŞÜK
- **Yer:** `frontend/context/AuthContext.tsx` (30 dakika boşta kalma süresi sabit)
- **Yapılacak:** Süre `GUVENLIK_BOSTA_KALMA_DAKIKA` parametresinden okunur (varsayılan `30`). Süre dolmadan 2 dakika önce şu pencere açılır: başlık `Oturumunuz sona ermek üzere`, metin `İşlem yapmazsanız oturumunuz 2 dakika içinde kapatılacak.`, butonlar `Oturumu Sürdür` ve `Çıkış Yap`.
- **Kabul ölçütü:** Parametre 5 yapıldığında 3. dakikada pencere açılır.
- **Bağımlılık:** Y-02

## G-22 — Bağımlılık kaynağı

> **Bulgu (30.12.2026):** `backend/package-lock.json`, `package.json` ile uyumsuz (`@nestjs/serve-static` 5.0.4 / 4.0.2 ve eksik paketler). `npm ci` bu yüzden çalışmaz. Teslimden önce kullanılmayan paketler çıkarılıp kilit dosyası yeniden üretilir ve `npm ci` ile denenir.

- **Öncelik:** YÜKSEK
- **Yer:** `backend/package.json`, `frontend/package.json` (`xlsx` paketi `https://cdn.sheetjs.com/...` adresinden)
- **Sorun:** Kurum ağında bu adrese erişim olmadığında `npm ci` 403 hatasıyla durur (inceleme ortamında da durdu).
- **Yapılacak:** `xlsx` bağımlılığı kaldırılır; Excel okuma/yazma her iki tarafta `exceljs` paketiyle yapılır (backend'de zaten bağımlılık). `grep -rn "from 'xlsx'\|require('xlsx')" backend frontend` ile bulunan her kullanım `exceljs` karşılığıyla değiştirilir. Frontend'de büyük dosya okuma için `exceljs` tarayıcı paketi (`exceljs/dist/exceljs.min.js`) kullanılır.
- **Kabul ölçütü:** İnternet erişimi yalnızca npm kayıt defterine açık bir ortamda `npm ci` iki tarafta da başarılı. Excel içe/dışa aktarma işlevleri (örneklem yükleme, risk veri yükleme, MASAK liste yükleme, tablo dışa aktarma) çalışır.
- **Bağımlılık:** —
