-- AlterTable
ALTER TABLE "user" ADD COLUMN "geciciSifreBitis" DATETIME;

-- CreateTable
CREATE TABLE "yetki_talebi" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tur" TEXT NOT NULL,
    "hedefKullaniciId" TEXT,
    "hedefRolId" TEXT,
    "hedefAd" TEXT NOT NULL,
    "once" TEXT NOT NULL,
    "sonra" TEXT NOT NULL,
    "fark" TEXT NOT NULL,
    "moduller" TEXT NOT NULL,
    "onaylar" TEXT NOT NULL DEFAULT '[]',
    "gerekce" TEXT NOT NULL,
    "durum" TEXT NOT NULL DEFAULT 'Onay Bekliyor',
    "isteyenId" TEXT NOT NULL,
    "kararVerenId" TEXT,
    "kararNotu" TEXT,
    "kararTarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "yetki_talebi_isteyenId_fkey" FOREIGN KEY ("isteyenId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "yetki_talebi_kararVerenId_fkey" FOREIGN KEY ("kararVerenId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

-- CreateIndex
CREATE INDEX "yetki_talebi_durum_idx" ON "yetki_talebi"("durum");

-- CreateIndex
CREATE INDEX "yetki_talebi_hedefKullaniciId_idx" ON "yetki_talebi"("hedefKullaniciId");

-- CreateIndex
CREATE INDEX "yetki_talebi_hedefRolId_idx" ON "yetki_talebi"("hedefRolId");

