-- AlterTable
ALTER TABLE "sanction_parameter" ADD COLUMN "onerenId" TEXT;
ALTER TABLE "sanction_parameter" ADD COLUMN "oneri" TEXT;
ALTER TABLE "sanction_parameter" ADD COLUMN "oneriGerekce" TEXT;
ALTER TABLE "sanction_parameter" ADD COLUMN "oneriTarihi" DATETIME;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "enhanced_due_diligence";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "reputation_signal";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "musteri_riski" (
    "musteriId" TEXT NOT NULL PRIMARY KEY,
    "puan" INTEGER NOT NULL,
    "seviye" TEXT NOT NULL,
    "nedenler" TEXT NOT NULL,
    "hesapTarihi" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "musteri_riski_musteriId_fkey" FOREIGN KEY ("musteriId") REFERENCES "musteri" ("musteri_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "musteri_incelemesi" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "no" TEXT NOT NULL,
    "musteriId" TEXT NOT NULL,
    "neden" TEXT NOT NULL,
    "aciklama" TEXT NOT NULL,
    "durum" TEXT NOT NULL DEFAULT 'INCELEMEDE',
    "sorumluId" TEXT,
    "baslatanId" TEXT,
    "bilgiler" TEXT,
    "kaynaklar" TEXT,
    "sonuc" TEXT,
    "sonrakiTarih" DATETIME,
    "riskPuani" INTEGER,
    "onerenId" TEXT,
    "oneriTarihi" DATETIME,
    "kararVerenId" TEXT,
    "kararTarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "musteri_incelemesi_musteriId_fkey" FOREIGN KEY ("musteriId") REFERENCES "musteri" ("musteri_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "musteri_riski_seviye_idx" ON "musteri_riski"("seviye");

-- CreateIndex
CREATE UNIQUE INDEX "musteri_incelemesi_no_key" ON "musteri_incelemesi"("no");

-- CreateIndex
CREATE INDEX "musteri_incelemesi_musteriId_idx" ON "musteri_incelemesi"("musteriId");

-- CreateIndex
CREATE INDEX "musteri_incelemesi_durum_idx" ON "musteri_incelemesi"("durum");

