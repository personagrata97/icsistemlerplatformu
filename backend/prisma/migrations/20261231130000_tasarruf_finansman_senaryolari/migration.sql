-- Devir artık ayrı tabloda; bir sözleşmenin birden çok devri tutulur.
CREATE TABLE "sozlesme_devri" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sozlesme_id" TEXT NOT NULL,
    "tarih" DATETIME NOT NULL,
    "devredenAd" TEXT,
    "devredenKimlik" TEXT,
    "devredenOzeti" TEXT,
    "devralanAd" TEXT,
    "devralanKimlik" TEXT,
    "devralanOzeti" TEXT,
    "yakinlik" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sozlesme_devri_sozlesme_id_fkey" FOREIGN KEY ("sozlesme_id") REFERENCES "sozlesme" ("sozlesme_id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "sozlesme_devri" ("id", "sozlesme_id", "tarih", "devralanAd", "devralanKimlik")
SELECT 'devir-' || "sozlesme_id", "sozlesme_id", "devirTarihi", "devralanAdSoyad", "devralanTckn" FROM "sozlesme" WHERE "devirTarihi" IS NOT NULL;
CREATE UNIQUE INDEX "sozlesme_devri_sozlesme_id_tarih_key" ON "sozlesme_devri"("sozlesme_id", "tarih");
CREATE INDEX "sozlesme_devri_tarih_idx" ON "sozlesme_devri"("tarih");

ALTER TABLE "sozlesme" DROP COLUMN "devirVarMi";
ALTER TABLE "sozlesme" DROP COLUMN "devirTarihi";
ALTER TABLE "sozlesme" DROP COLUMN "devralanTckn";
ALTER TABLE "sozlesme" DROP COLUMN "devralanAdSoyad";
ALTER TABLE "sozlesme" ADD COLUMN "sube" TEXT;

ALTER TABLE "musteri" ADD COLUMN "telefon" TEXT;
ALTER TABLE "musteri" ADD COLUMN "telefonOzeti" TEXT;
ALTER TABLE "musteri" ADD COLUMN "adres" TEXT;
ALTER TABLE "musteri" ADD COLUMN "adresOzeti" TEXT;
ALTER TABLE "musteri" ADD COLUMN "meslek" TEXT;
ALTER TABLE "musteri" ADD COLUMN "aylikGelir" DECIMAL;
CREATE INDEX "musteri_telefonOzeti_idx" ON "musteri"("telefonOzeti");
CREATE INDEX "musteri_adresOzeti_idx" ON "musteri"("adresOzeti");

ALTER TABLE "odeme_hareketi" ADD COLUMN "kanal" TEXT;
ALTER TABLE "odeme_hareketi" ADD COLUMN "odeyenAdSoyad" TEXT;
ALTER TABLE "odeme_hareketi" ADD COLUMN "odeyenKimlik" TEXT;
ALTER TABLE "odeme_hareketi" ADD COLUMN "odeyenOzeti" TEXT;
