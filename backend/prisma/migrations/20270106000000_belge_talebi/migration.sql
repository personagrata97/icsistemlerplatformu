-- CreateTable
CREATE TABLE "belge_talebi" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "birim" TEXT NOT NULL,
    "kisiId" TEXT,
    "yalnizKisi" BOOLEAN NOT NULL DEFAULT false,
    "ad" TEXT NOT NULL,
    "aciklama" TEXT,
    "sonTarih" DATETIME NOT NULL,
    "durum" TEXT NOT NULL,
    "hatirlatmalar" TEXT,
    "isteyenId" TEXT NOT NULL,
    "gonderenId" TEXT,
    "gonderimTarihi" DATETIME,
    "gonderimNotu" TEXT,
    "verilmemeNedeni" TEXT,
    "iadeTarihi" DATETIME,
    "iadeGerekcesi" TEXT,
    "kararVerenId" TEXT,
    "kararTarihi" DATETIME,
    "kararNotu" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "belge_talebi_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "belge_talebi_isteyenId_fkey" FOREIGN KEY ("isteyenId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "belge_talebi_kisiId_fkey" FOREIGN KEY ("kisiId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "belge_talebi_gonderenId_fkey" FOREIGN KEY ("gonderenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "belge_talebi_kararVerenId_fkey" FOREIGN KEY ("kararVerenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "belge_talebi_auditId_idx" ON "belge_talebi"("auditId");

-- CreateIndex
CREATE INDEX "belge_talebi_birim_durum_idx" ON "belge_talebi"("birim", "durum");

