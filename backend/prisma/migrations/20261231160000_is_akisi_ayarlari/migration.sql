-- CreateTable
CREATE TABLE "is_akisi_surumu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "akis" TEXT NOT NULL,
    "surumNo" INTEGER NOT NULL,
    "durum" TEXT NOT NULL,
    "ayar" TEXT NOT NULL,
    "acikKayitlar" BOOLEAN NOT NULL DEFAULT false,
    "yururluk" DATETIME NOT NULL,
    "gerekce" TEXT NOT NULL,
    "hazirlayanId" TEXT NOT NULL,
    "kararVerenId" TEXT,
    "kararTarihi" DATETIME,
    "kararNotu" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "is_akisi_surumu_hazirlayanId_fkey" FOREIGN KEY ("hazirlayanId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "is_akisi_surumu_kararVerenId_fkey" FOREIGN KEY ("kararVerenId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

-- CreateTable
CREATE TABLE "ek_onay" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "akis" TEXT NOT NULL,
    "kayitId" TEXT NOT NULL,
    "islem" TEXT NOT NULL,
    "adim" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "durum" TEXT NOT NULL,
    "acikAnahtar" TEXT NOT NULL,
    "acik" BOOLEAN NOT NULL DEFAULT true,
    "onaylayanId" TEXT NOT NULL,
    "aciklama" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ek_onay_onaylayanId_fkey" FOREIGN KEY ("onaylayanId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

-- CreateIndex
CREATE UNIQUE INDEX "is_akisi_surumu_akis_surumNo_key" ON "is_akisi_surumu"("akis", "surumNo");

-- CreateIndex
CREATE UNIQUE INDEX "ek_onay_acikAnahtar_key" ON "ek_onay"("acikAnahtar");

-- CreateIndex
CREATE INDEX "ek_onay_akis_kayitId_acik_idx" ON "ek_onay"("akis", "kayitId", "acik");

-- CreateTable
CREATE TABLE "bekleyen_is" (
    "akis" TEXT NOT NULL,
    "kayitId" TEXT NOT NULL,
    "durum" TEXT NOT NULL,
    "giris" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sonHatirlatma" DATETIME,

    PRIMARY KEY ("akis", "kayitId")
);
