-- Sözleşmenin bugünkü gecikmesi ödeme hareketlerinin arasında "GECIKME" türünde satır olarak tutuluyordu; sözleşmenin kendi alanına taşınır.
ALTER TABLE "sozlesme" ADD COLUMN "gecikme_gun" INTEGER;
ALTER TABLE "sozlesme" ADD COLUMN "geciken_tutar" DECIMAL;
UPDATE "sozlesme" SET "gecikme_gun" = (
    SELECT h."gecikme_gun" FROM "odeme_hareketi" h WHERE h."sozlesme_id" = "sozlesme"."sozlesme_id"
    ORDER BY CASE WHEN h."tip" = 'GECIKME' THEN 0 ELSE 1 END, h."tarih" DESC, h."hareket_id" DESC LIMIT 1
), "geciken_tutar" = (SELECT h."tutar" FROM "odeme_hareketi" h WHERE h."sozlesme_id" = "sozlesme"."sozlesme_id" AND h."tip" = 'GECIKME' ORDER BY h."tarih" DESC LIMIT 1);
DELETE FROM "odeme_hareketi" WHERE "tip" = 'GECIKME';
DROP INDEX "odeme_hareketi_gecikme_gun_idx";
ALTER TABLE "odeme_hareketi" DROP COLUMN "gecikme_gun";
CREATE INDEX "sozlesme_gecikme_gun_idx" ON "sozlesme"("gecikme_gun");
