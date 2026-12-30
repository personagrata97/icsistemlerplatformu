-- İnceleme sonucunu onaya sunan kişi ve sunduğu tarih
ALTER TABLE "ethics_report" ADD COLUMN "sunanId" TEXT;
ALTER TABLE "ethics_report" ADD COLUMN "sunulmaTarihi" DATETIME;
-- "Beklemede" durumu kalktı. Beyanı verilmemiş incelemeler ayrı aşamadadır.
UPDATE "ethics_report" SET "status" = 'İnceleniyor' WHERE "status" = 'Beklemede' AND "assigneeId" IS NOT NULL;
UPDATE "ethics_report" SET "status" = 'Yeni' WHERE "status" IN ('Beklemede', 'İnceleniyor') AND "assigneeId" IS NULL;
UPDATE "ethics_report" SET "status" = 'Beyan Bekliyor' WHERE "status" = 'İnceleniyor' AND "assigneeConflictDeclared" = 0;
UPDATE "ethics_report" SET "status" = 'Kapatıldı' WHERE "status" = 'Sonuçlandı';
