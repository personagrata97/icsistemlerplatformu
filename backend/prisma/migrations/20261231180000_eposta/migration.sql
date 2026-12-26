-- AlterTable
ALTER TABLE "audit_communication" ADD COLUMN "alicilar" TEXT;

-- CreateTable
CREATE TABLE "giden_eposta" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "metin" TEXT NOT NULL,
    "modul" TEXT NOT NULL,
    "konu" TEXT NOT NULL,
    "kime" TEXT NOT NULL,
    "bilgi" TEXT,
    "icerik" TEXT NOT NULL,
    "takvim" TEXT,
    "yanitlanan" TEXT,
    "gizli" BOOLEAN NOT NULL DEFAULT false,
    "durum" TEXT NOT NULL DEFAULT 'BEKLIYOR',
    "deneme" INTEGER NOT NULL DEFAULT 0,
    "sonrakiDeneme" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hata" TEXT,
    "gonderenId" TEXT,
    "hedefTur" TEXT,
    "hedefId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gonderim" DATETIME
);

-- CreateTable
CREATE TABLE "metin_sablonu" (
    "kod" TEXT NOT NULL PRIMARY KEY,
    "konu" TEXT NOT NULL,
    "metin" TEXT NOT NULL,
    "acik" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "bulgu_hatirlatmasi" (
    "bulguId" TEXT NOT NULL,
    "termin" DATETIME NOT NULL,
    "adim" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("bulguId", "termin", "adim")
);

-- AlterTable
ALTER TABLE "audit_meeting" ADD COLUMN "dakika" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "audit_meeting" ADD COLUMN "davetliler" TEXT;
ALTER TABLE "audit_meeting" ADD COLUMN "davetSira" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "audit_meeting" ADD COLUMN "davetTarihi" DATETIME;
ALTER TABLE "notification" ADD COLUMN "epostaBekliyor" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN "epostaBildirimi" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "notification_epostaBekliyor_createdAt_idx" ON "notification"("epostaBekliyor", "createdAt");
-- CreateIndex
CREATE INDEX "giden_eposta_durum_sonrakiDeneme_idx" ON "giden_eposta"("durum", "sonrakiDeneme");

-- CreateIndex
CREATE INDEX "giden_eposta_created_at_idx" ON "giden_eposta"("created_at");

-- CreateIndex
CREATE INDEX "giden_eposta_hedefTur_hedefId_idx" ON "giden_eposta"("hedefTur", "hedefId");

