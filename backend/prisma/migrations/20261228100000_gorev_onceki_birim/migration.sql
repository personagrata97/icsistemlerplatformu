ALTER TABLE "user_promotion" ADD COLUMN "previousDepartment" TEXT;
-- Eski kayıtlardaki kısa ad, ekranın kullandığı ada çevrilir
UPDATE "user_promotion" SET "type" = 'Geçici Görevlendirme' WHERE "type" = 'Geçici Görev';
