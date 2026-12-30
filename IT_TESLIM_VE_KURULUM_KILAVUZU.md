# Emlak Katılım Tasarruf Finansman AŞ — İç Sistemler Platformu
## Kurumsal IT Devir-Teslim, Kurulum, Veritabanı Geçişi ve Güvenlik Kılavuzu

Bu doküman, **Pharos İç Sistemler Platformu**'nun (Teftiş Kurulu Müdürlüğü, İç Kontrol Müdürlüğü, Risk Yönetimi Müdürlüğü, Yaptırım/MASAK & Uyum, Etik Hat ve Yönetişim/Ayarlar) kurumsal IT ortamına (Test / UAT / Canlı) güvenli kurulumu, devreye alınması ve işletilmesi için **tek yetkili kurulum rehberi**dir.

---

## 1. Sistem Mimarisi ve Teknoloji Yığını

| Katman | Teknoloji | Varsayılan Port | Sağlık Ucu |
| :--- | :--- | :---: | :--- |
| **Frontend (Web UI)** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS | `3010` | `/` |
| **Backend (REST API)** | NestJS 10, TypeScript, Prisma ORM 5 (Tekil Singleton Havuz), PDFKit, Mammoth, Helmet | `3001` | `GET /api/v1/health` |
| **Veritabanı (Yerel Geliştirme)** | SQLite (`backend/prisma/dev.db`) | Yerel dosya | Prisma Client |
| **Veritabanı (Kurumsal Üretim)** | PostgreSQL 15+ (Docker Compose ile hazır) veya MS SQL Server 2019+ | `5432` / `1433` | `pg_isready` / Prisma |
| **Dosya Depolama** | Sunucu disk hacmi (`backend/uploads` ve `backend/private_uploads`) | — | `/api/v1/secure-files/*` |

---

## 2. Kurulum Seçenekleri

### Seçenek A — Docker Compose + PostgreSQL 15 (Önerilen Kurumsal Üretim Kurulumu)

1. Kök dizindeki `.env.example` dosyasını `.env` olarak kopyalayın:
   ```bash
   cp .env.example .env
   ```
2. `.env` içinde zorunlu kriptografik sırları ve kurum alan adlarını doldurun (`POSTGRES_PASSWORD`, `ENCRYPTION_KEY`, `LOG_SIGNING_KEY`, `FRONTEND_URL`, `NEXT_PUBLIC_ETHICS_URL`):
   ```bash
   node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('LOG_SIGNING_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   ```
   > **Açılış denetimi:** `POSTGRES_PASSWORD`, `ENCRYPTION_KEY` veya `LOG_SIGNING_KEY` tanımlanmazsa, kısaysa ya da örnek değerde bırakılırsa uygulama başlamaz ve nedenini yazar.
   > `LOG_SIGNING_KEY` işlem kayıtlarını imzalar. Kurulumdan sonra değiştirilmez ve yedeği veritabanı yedeğinden ayrı yerde saklanır; değişirse eski kayıtların bütünlüğü doğrulanamaz.
3. Servisleri derleyip başlatın (Dockerfile üretim derlemesinde Prisma sağlayıcısını otomatik `postgresql` olarak yapılandırır, root dışı `node` kullanıcısıyla çalışır ve TLS sertifika doğrulamasını sıkı tutar):
   ```bash
   docker compose up -d --build
   ```
4. İlk kurulumda başlangıç rol, yetki ve yönetici hesabını oluşturun:
   ```bash
   docker compose exec backend npm run prisma:seed
   ```
5. Sağlık kontrolünü doğrulayın:
   ```bash
   curl -fsS http://localhost:3001/api/v1/health
   ```

---

### Seçenek B — Doğrudan Sunucu Kurulumu (Node.js 20+ LTS — Linux / Windows Server)

#### Ön Gereksinimler
- **Node.js:** v20 LTS veya v22 LTS (`npm` v10+)
- **Disk Alanı:** En az 10 GB (PDF raporları, çalışma kâğıtları ve kanıt arşivleri için yedeklemeli paylaşımlı disk önerilir)

#### Adım 1 — Ortam Değişkenlerini Hazırlayın
1. `backend/.env.example` → `backend/.env` olarak kopyalayın; `NODE_ENV=production` olduğunu denetleyin. `backend` klasöründe `node scripts/anahtar-uret.js` komutu boş olan `ENCRYPTION_KEY` ve `LOG_SIGNING_KEY` değerlerini üretir; var olan anahtarlara dokunmaz.
2. `frontend/.env.example` → `frontend/.env.production` (yerelde `.env.local`) olarak kopyalayın; `INTERNAL_API_URL` değerine arka ucun adresini yazın. Tarayıcı yalnızca arayüzün adresine bağlanır, `/api` isteklerini arka uca arayüz sunucusu iletir; bu değer derleme sırasında okunduğu için değişince arayüz yeniden derlenir.

#### Adım 2 — Kurumsal Veritabanı Geçişi (SQLite → PostgreSQL / MS SQL Server)
1. `backend/prisma/schema.prisma` içindeki `datasource db` bloğunu hedef veritabanına güncelleyin:
   ```prisma
   datasource db {
     provider = "postgresql" // veya "sqlserver"
     url      = env("DATABASE_URL")
   }
   ```
2. `backend/.env` içindeki `DATABASE_URL` bağlantı dizesini güncelleyin:
   - **PostgreSQL:** `DATABASE_URL="postgresql://icsistemler_app:PAROLA@db.kurum.local:5432/icsistemler?schema=public"`
   - **MS SQL:** `DATABASE_URL="sqlserver://db.kurum.local:1433;database=icsistemler;user=icsistemler_app;password=PAROLA;encrypt=true;trustServerCertificate=false"`
3. Şemayı oluşturun, derleyin ve başlangıç yetkilerini yükleyin:
   ```bash
   cd backend
   npm ci --legacy-peer-deps
   npx prisma generate
   npx prisma db push          # İlk kurulum (NOT: --accept-data-loss üretimde KESİNLİKLE kullanılmaz)
   npm run prisma:seed
   npm run build

   cd ../frontend
   npm ci --legacy-peer-deps
   npm run build
   ```

#### Adım 3 — Üretim Çalıştırma (PM2 / systemd / Windows Service)
```bash
# Backend
cd backend && npm run start:prod

# Frontend
cd frontend && npm run start -- -p 3010
```

---

## 2.1. İzole Etik Portalı Subdomain Mimarisi (`etik.emlakkatilimtfs.com.tr`)

Platform ek bir uygulama kurmaya gerek kalmadan iki ayrı alan adı üzerinden izole olarak yayınlanır:
- **`icsistemler.emlakkatilimtfs.com.tr` (Yalnızca Kurum İçi / VPN):** İç Denetim, İç Kontrol ve Uyum, Risk Yönetimi, Yaptırım/MASAK ve Yönetişim modülleri. Giriş ekranındaki *"Etik İhbar Hattı → Portala Git"* butonu `NEXT_PUBLIC_ETHICS_URL=https://etik.emlakkatilimtfs.com.tr` tanımlandığında ayrı sekmede izole etik portalına yönlendirir.
- **`etik.emlakkatilimtfs.com.tr` (İzole Anonim İhbar Portalı — İsteğe Bağlı Dış/DMZ Erişim):** `frontend/middleware.ts` gelen `Host` başlığı `etik.emlakkatilimtfs.com.tr` (veya `etik.*`) olduğunda `/` adresini otomatik `/ethics` portalına yönlendirir ve `/login`, `/audit`, `/control`, `/risk`, `/sanction`, `/settings` gibi tüm iç yönetim yollarını kapatır.

### Örnek Kurumsal Reverse Proxy (Nginx) Yapılandırması
```nginx
# 1) Ana Yönetim Paneli (Sadece kurum içi intranet / VPN IP aralığına açık)
server {
    listen 443 ssl http2;
    server_name icsistemler.emlakkatilimtfs.com.tr;
    # allow 10.0.0.0/8; deny all;

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:3010;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

# 2) İzole Etik İhbar Portalı (Yalnızca halka açık etik uçları geçirilir)
server {
    listen 443 ssl http2;
    server_name etik.emlakkatilimtfs.com.tr;

    # Yalnızca halka açık etik bildirim (POST /api/v1/audit/ethics) ve takip sorgulama (/query/*) uçları
    location = /api/v1/audit/ethics {
        limit_except POST OPTIONS { deny all; }
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /api/v1/audit/ethics/query/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Diğer tüm /api/* uçları etik subdomain üzerinde kesin olarak kapalı
    location /api/ {
        return 403;
    }

    location / {
        proxy_pass http://127.0.0.1:3010;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 3. Kurumsal Entegrasyonlar (Parametrik & Güvenli Fallback)

| Entegrasyon | Ortam Değişkenleri | Fallback Davranışı |
| :--- | :--- | :--- |
| **Active Directory / LDAP** | `LDAP_ENABLED`, `LDAP_URL`, `LDAP_DOMAIN`, `LDAP_CA_CERT_PATH`, `LDAP_BASE_DN`, `LDAP_BIND_DN`, `LDAP_BIND_PASSWORD` | `LDAP_ENABLED=false` ise kullanıcılar platformdaki yerel hesaplarıyla girer. Geçici şifre 72 saat geçerlidir ve ilk girişte değiştirilir. LDAP açıkken yerel hesap yalnızca acil durum içindir; her girişi sistem yöneticilerine bildirilir. |
| **E-posta (SMTP)** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Ayarlı değilse bildirimler yalnızca sistem içinde görünür. |
| **E-posta (Microsoft 365)** | `M365_TENANT_ID`, `M365_CLIENT_ID`, `M365_CLIENT_SECRET`, `SMTP_FROM` | Uygulama kaydına `Mail.Send` uygulama izni verilir. İzin Exchange'de gönderen posta kutularıyla sınırlanır. Sunucu `login.microsoftonline.com` ve `graph.microsoft.com` adreslerine çıkabilmelidir. |
| **Etik Hat posta kutusu** | `ETHICS_EMAIL_HOST`, `ETHICS_EMAIL_PORT`, `ETHICS_EMAIL_USER`, `ETHICS_EMAIL_PASSWORD` | Tanımlı değilse etik bildirimler yalnızca formdan ve elle kayıttan alınır. Kutuyu uygulama hesabından başka kimse okuyamamalıdır, kutuya gelen e-posta başka adrese otomatik iletilmemelidir. E-posta ancak bildirim kaydı oluşunca okundu işaretlenir. Microsoft 365 kullanılıyorsa yalnızca `ETHICS_EMAIL_USER` yazılır, uygulama kaydına bu kutu için `Mail.ReadWrite` izni eklenir. Posta sunucusunun sertifikası kurumun kendi kök sertifikasıyla imzalıysa kök sertifika dosyasının yolu `NODE_EXTRA_CA_CERTS` ile verilir. Teftiş Kurulu Müdürü hakkında bildirim gelirse onu görebilecek biri olması için en az bir kişiye daha Etik Kurulu Üyesi rolü verilir. |

**Active Directory bağlantısı:**

- `LDAP_URL` yalnızca `ldaps://` ile başlar, örneğin `ldaps://dc01.kurum.local`. Birden çok etki alanı denetleyicisi virgülle yazılır. Adres sertifikadaki adla aynı olmalıdır. `LDAP_ENABLED=true` iken adres ya da `LDAP_DOMAIN` eksikse uygulama başlamaz.
- Sunucu 636 numaralı kapıdan etki alanı denetleyicisine erişebilmelidir. Sertifika kurumun kendi kök sertifikasıyla imzalıysa kök sertifikanın PEM dosyası `LDAP_CA_CERT_PATH` ile verilir. Sertifika doğrulaması kapatılamaz.
- `LDAP_BIND_DN` için yalnızca okuma yetkisi olan, süresi dolmayan bir hizmet hesabı açın. Bu hesapla platform saatte bir dizine bakar, kapatılmış ya da süresi dolmuş hesapları pasife alır, açık oturumlarını kapatır ve sistem yöneticilerine bildirir. Tanımlanmazsa kapatılan hesap yeni giriş yapamaz, ancak açık oturumu süresi dolana kadar sürer.
- Kullanıcı adları Active Directory'deki oturum açma adıyla (`sAMAccountName`) aynı yazılır. Roller platformda verilir, dizin grupları rol atamaz.
- Platform şirket hesabının şifresini saklamaz ve değiştirmez. Aynı şifre rapor ve form imzalarken yeniden sorulur.
- Hatalı denemeler Active Directory'nin kendi kilitleme kuralıyla sayılır.
- Dizine ulaşılamadığında yalnızca yerel acil durum hesabıyla girilebilir. En az bir yerel sistem yöneticisi hesabı açık tutun.

**E-postanın denenmesi:** Ayarlar > E-postalar > Bağlantı sekmesinde eksik ayarlar yazar ve deneme e-postası gönderilir. Gönderilemeyen e-postalar aynı ekranın Gönderilenler sekmesinde nedeniyle görünür ve yeniden gönderilir. E-posta metinlerini her modülün yöneticisi bu ekrandan değiştirir. Birimlerin adresleri Ayarlar > Organizasyon Yapısı'nda, birimin kartında tutulur; e-posta yalnızca Kurum Bilgileri'nde yazılı uzantılara gider.

---

## 4. Mevzuat (6361 / BDDK / MASAK / IIA IPPF) ve Güvenlik Mimarisi

- **Kimlik Doğrulama & Kaba Kuvvet Koruması:** JWT Access (`15m`) + Refresh (`7d`), eşzamanlı oturum kontrolü, `ThrottlerGuard` hız sınırlaması.
- **RBAC ve Yetki Ayrılığı (SoD):**
  - 33 backend controller'ın tamamı `JwtAuthGuard` + `PermissionsGuard` (`@RequirePermissions`) veya yönetici rol koruması altındadır.
  - Modüller arası yetki sızıntısı kapatılmıştır; yalnızca `ADMIN` / `SUPER_ADMIN` / `SYSTEM_ADMIN` platform geneli geçiş yetkisine sahiptir.
  - Çalışma kâğıdı, denetim programı ve bulgu onaylarında 4-göz prensibi (SoD) ile bağımsızlık beyanı kontrolü (`IndependenceGuard`) aktiftir.
- **IDOR, Dosya ve XSS Güvenliği:**
  - Tüm gizli çalışma kâğıtları, raporlar, bağımsızlık beyanları ve kanıtlar `/api/v1/secure-files/*` ve `/api/v1/documents/*` üzerinden oturum + yetki + kanonik dizin sınır kontrolü + `path.basename` + `X-Content-Type-Options: nosniff` başlığı ile sunulur.
  - `.docx` HTML önizlemeleri hem sunucu hem istemci katmanında XSS sanitizasyonundan geçirilir.
- **KVKK Maskeleme, AES-256 Şifreleme ve WORM Denetim İzi:**
  - `DataMaskingInterceptor` ile yetkisiz rollerde hassas PII alanları (`tckn`, `vkn`, `iban`, `telefon`, `eposta`, `adres`) maskelenir; `passwordHash` tüm rollerden koşulsuz temizlenir.
  - Etik Hat hassas alanları **AES-256-GCM** (`ENCRYPTION_KEY`, `ENCRYPTION_SALT`) ile şifrelenir.
- **İşlem kayıtları:** Kayıtlar birbirine SHA-256 özetiyle bağlıdır; değiştirilen, aradan ya da sondan silinen kayıt gece kontrolünde ortaya çıkar. Uygulamanın veritabanı kullanıcısına `audit_log` tablosunda UPDATE ve DELETE yetkisi vermeyin. Kayıtları güvenlik izleme sistemine (SIEM) almak için `LOG_FILE_DIR` ayarına bir klasör yazın.
- **6361 Sayılı TFŞ 3 Dönemli Tahsisat Kural Motoru:** `savings-allocation.calculator.ts` sözleşme tarihine ve noter çekiliş durumuna göre 150/180 gün bekleme ve %40/%45 asgari tasarruf oranlarını denetler.
- **Oturum:** Giriş yapılınca tarayıcıya sayfadaki betiklerin okuyamadığı tek bir çerez verilir; oturumun kendisi sunucudadır, 30 dakika işlem yapılmazsa ya da 12 saat sonunda kapanır, bir kullanıcının en çok iki oturumu açık kalır. Rol, yetki ya da hesap durumu değişince bir sonraki istekte geçerli olur. Canlı ortamda platform yalnızca `https` ile açılır; `http` ile açılırsa tarayıcı oturum çerezini saklamaz.
- **HTTP Güvenlik Başlıkları:** İçerik güvenliği ilkesi, HSTS ve Referrer-Policy başlıkları aktiftir, başka adreslerden gelen tarayıcı isteklerine izin verilmez; Dockerfile'larda TLS doğrulaması (`strict-ssl`) açıktır.

---

## 5. Canlıya Geçiş Öncesi IT Onay Kontrol Listesi

- [ ] `.env` (Docker) veya `backend/.env` içinde `NODE_ENV=production`, `ENCRYPTION_KEY` (32+ byte), `LOG_SIGNING_KEY` (32+ byte) ve güçlü veritabanı parolası tanımlandı.
- [ ] `FRONTEND_URL` kurumun HTTPS adresine ayarlandı, `COOKIE_SECURE=true` bırakıldı (TLS 1.2/1.3 kurumsal reverse proxy arkasında).
- [ ] Örnek veri hesapları (`admin`, `mudur` vb.) Ayarlar > Kullanıcılar ekranından pasife alındı ya da silindi.
- [ ] En az iki sistem yöneticisi tanımlandı. Kimse kendi rolünü ve şifresini yönetici ekranından değiştiremez.
- [ ] Ayarlar > Kurum Bilgileri'nde ünvan, logo, sekme simgesi, kurum rengi ve e-posta uzantıları girildi.
- [ ] LDAP açıksa bir kullanıcıyla giriş ve bir rapor imzası denendi, bir hesap dizinde kapatılıp bir saat içinde platformda pasife alındığı görüldü.
- [ ] LDAP açıksa kişilerin yerel hesapları "Şirket Hesabına Bağla" ile dönüştürüldü.
- [ ] Veritabanı (günlük artımlı + haftalık tam) ile `backend/uploads` ve `backend/private_uploads` dizinleri eş zamanlı yedekleme kapsamına alındı (6361 / BDDK 10 yıllık saklama yükümlülüğü).
- [ ] `GET /api/v1/health` ucu kurum içi izleme (monitoring/SIEM) sistemine eklendi.
