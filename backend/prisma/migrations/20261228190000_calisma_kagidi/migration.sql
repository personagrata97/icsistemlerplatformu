ALTER TABLE "audit_workpaper" ADD COLUMN "aciklama" TEXT;
ALTER TABLE "audit_workpaper" ADD COLUMN "surumNotu" TEXT;

-- Kodla eklenmiş, dosyası hiç olmayan örnek şablonlar
DELETE FROM "workpaper_template" WHERE "templatePath" LIKE '/templates/%';
