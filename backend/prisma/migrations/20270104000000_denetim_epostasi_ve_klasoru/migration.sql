-- CreateTable
CREATE TABLE "denetim_epostasi" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "kimlik" TEXT NOT NULL,
    "konu" TEXT NOT NULL,
    "gonderen" TEXT NOT NULL,
    "alicilar" TEXT NOT NULL,
    "tarih" DATETIME,
    "ekSayisi" INTEGER NOT NULL DEFAULT 0,
    "dosya" TEXT NOT NULL,
    "dosyaAdi" TEXT NOT NULL,
    "ekleyenId" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "denetim_epostasi_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "denetim_epostasi_ekleyenId_fkey" FOREIGN KEY ("ekleyenId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "denetim_klasoru" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "adres" TEXT NOT NULL,
    "aciklama" TEXT,
    "ekleyenId" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "denetim_klasoru_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "denetim_klasoru_ekleyenId_fkey" FOREIGN KEY ("ekleyenId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "denetim_epostasi_auditId_kimlik_key" ON "denetim_epostasi"("auditId", "kimlik");

-- CreateIndex
CREATE INDEX "denetim_klasoru_auditId_idx" ON "denetim_klasoru"("auditId");
