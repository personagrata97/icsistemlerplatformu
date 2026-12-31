-- Geri gönderilen kayıtların durumu bütün akışlarda aynı adla yazılır.
UPDATE "audit_workpaper" SET "status" = 'Revizyon Gerekli' WHERE "status" = 'Revizyon Bekliyor';
