-- İptal edilen kayıtların durumu bütün akışlarda aynı adla yazılır.
UPDATE "audit" SET "status" = 'İptal Edildi' WHERE "status" = 'İptal';
UPDATE "audit_meeting" SET "status" = 'İptal Edildi' WHERE "status" = 'İptal';
