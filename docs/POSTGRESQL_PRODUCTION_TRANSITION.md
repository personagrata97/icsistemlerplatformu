# Emlak Katılım Tasarruf Finansman AŞ — Üretim (PostgreSQL) Geçiş ve Güvenlik Kılavuzu

Bu kılavuz, Pharos İç Sistemler Platformu'nun (İç Denetim, İç Kontrol, Risk Yönetimi ve Yaptırım/MASAK Uyum) geliştirme ortamındaki SQLite veritabanından kurumsal **PostgreSQL** üretim ortamına güvenli şekilde geçirilmesi için gerekli adımları özetler.

## 1. Prisma Datasource ve Veritabanı Geçişi
1. `backend/prisma/schema.prisma` dosyasında `datasource db` bloğunu `provider = "postgresql"` olarak güncelleyin ve `url = env("DATABASE_URL")` kullanın.
2. PostgreSQL üzerinde özel veritabanı kullanıcısı (`icsistemler_app`) ve TLS (`?sslmode=require`) bağlantısı tanımlayın:
   ```env
   DATABASE_URL="postgresql://icsistemler_app:<GUCLU_SIFRE>@db.ic.emlakkatilimtfs.com.tr:5432/icsistemler_prod?sslmode=require"
   ```
3. Üretim migrasyonlarını çalıştırın:
   ```bash
   npx --prefix backend prisma migrate deploy
   ```

## 2. Zorunlu Güvenlik ve Şifreleme Ortam Değişkenleri
`NODE_ENV=production` altında uygulamanın başlayabilmesi ve varsayılan anahtarların devre dışı kalması için aşağıdaki ortam değişkenleri zorunludur:
- `NODE_ENV=production`
- `JWT_SECRET`: En az 64 bayt kriptografik rastgele anahtar (`openssl rand -hex 64`)
- `ENCRYPTION_KEY`: En az 32 bayt AES-256-GCM anahtarı (`openssl rand -hex 32`)
- `LOG_SIGNING_KEY`: En az 32 bayt işlem kaydı imza anahtarı, `JWT_SECRET` ile aynı olamaz (`openssl rand -hex 32`)
- `ENCRYPTION_SALT`: Ortama özel KDF tuz değeri (`openssl rand -hex 16`)
- `ALLOWED_ORIGINS`: Yalnızca kurumsal alan adları (`https://icsistemler.emlakkatilimtfs.com.tr`)
- `PHAROS_ALLOW_REMOTE_MODELS=false`: Kurum dışı model indirmeyi kapalı tutun (hava boşluklu / air-gapped TFŞ uyumu).

## 3. WORM Denetim İzi (AuditLog) Veritabanı Koruması
Uygulama katmanında SHA-256 hash zinciri (`prevHash` → `entryHash`) otomatik işletilmekte ve `/api/v1/health/ready` ucu tarafından son kayıtların zincir bütünlüğü doğrulanmaktadır. PostgreSQL üzerinde ek katman olarak `audit_log` tablosunda `UPDATE` ve `DELETE` işlemlerini engelleyen bir veritabanı trigger'ı tanımlanması önerilir:
```sql
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'WORM Korumasi: audit_log kayitlari degistirilemez veya silinemez';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_log_immutable
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
```

## 4. Yedekleme, İzleme ve Sağlık Kontrolleri
- **Liveness Probe:** `GET /api/v1/health`
- **Readiness & WORM Probe:** `GET /api/v1/health/ready` (DB bağlantısı, WORM hash zinciri bütünlüğü ve bellek RSS kontrolü)
- **Yedekleme:** Günlük otomatik `pg_dump -Fc` şifreli yedek ve haftalık geri yükleme tatbikatı uygulayın.
- **Reverse Proxy / TLS:** Nginx/IIS önünde TLS 1.3 sonlandırma, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff` ve 50 MB upload gövde sınırı yapılandırın.
