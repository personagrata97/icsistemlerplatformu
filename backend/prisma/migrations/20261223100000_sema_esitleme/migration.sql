-- AlterTable
ALTER TABLE "company_document" ADD COLUMN "extractedRuleDiff" TEXT;
ALTER TABLE "company_document" ADD COLUMN "fileSize" INTEGER;
ALTER TABLE "company_document" ADD COLUMN "mimeType" TEXT;
ALTER TABLE "company_document" ADD COLUMN "originalFileName" TEXT;
ALTER TABLE "company_document" ADD COLUMN "sha256Hash" TEXT;
ALTER TABLE "company_document" ADD COLUMN "storedFilePath" TEXT;
ALTER TABLE "company_document" ADD COLUMN "uploadedByName" TEXT;

-- AlterTable
ALTER TABLE "uyari" ADD COLUMN "atananId" TEXT;
ALTER TABLE "uyari" ADD COLUMN "birimId" TEXT;
ALTER TABLE "uyari" ADD COLUMN "birimYaniti" TEXT;
ALTER TABLE "uyari" ADD COLUMN "kapanisGerekcesi" TEXT;
ALTER TABLE "uyari" ADD COLUMN "yanitGerekcesi" TEXT;
ALTER TABLE "uyari" ADD COLUMN "yanitTarihi" DATETIME;

-- CreateTable
CREATE TABLE "risk_action" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "alertId" TEXT NOT NULL,
    "aksiyonTanimi" TEXT NOT NULL,
    "sorumluId" TEXT,
    "sorumluBirimId" TEXT,
    "terminTarihi" DATETIME,
    "durum" TEXT NOT NULL DEFAULT 'Planlandı',
    "tamamlanmaTarihi" DATETIME,
    "olusturanId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "risk_action_evidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actionId" TEXT NOT NULL,
    "dosyaId" TEXT,
    "aciklama" TEXT NOT NULL,
    "yukleyenId" TEXT NOT NULL,
    "yuklemeTarihi" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "onayDurumu" TEXT NOT NULL DEFAULT 'BEKLEMEDE',
    "onaylayanId" TEXT,
    "onayTarihi" DATETIME,
    "rejectionReason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "risk_action_evidence_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "risk_action" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "governance_config_version" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "versionNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "configJson" TEXT NOT NULL,
    "configHash" TEXT,
    "sourceDocumentId" TEXT,
    "changeSummary" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "publishedById" TEXT,
    "publishedByName" TEXT,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_audit_program" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "sira" INTEGER NOT NULL DEFAULT 1,
    "baslik" TEXT NOT NULL,
    "aciklama" TEXT,
    "sorumluId" TEXT,
    "durum" TEXT NOT NULL DEFAULT 'Planlandı',
    "onayDurumu" TEXT NOT NULL DEFAULT 'Taslak',
    "revisionNote" TEXT,
    "kontrolEdenId" TEXT,
    "kontrolTarihi" DATETIME,
    "onaylayanId" TEXT,
    "onayTarihi" DATETIME,
    "planlananGun" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "audit_program_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_program_sorumluId_fkey" FOREIGN KEY ("sorumluId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_program_kontrolEdenId_fkey" FOREIGN KEY ("kontrolEdenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_program_onaylayanId_fkey" FOREIGN KEY ("onaylayanId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_audit_program" ("aciklama", "auditId", "baslik", "createdAt", "durum", "id", "planlananGun", "sira", "sorumluId", "updatedAt") SELECT "aciklama", "auditId", "baslik", "createdAt", "durum", "id", "planlananGun", "sira", "sorumluId", "updatedAt" FROM "audit_program";
DROP TABLE "audit_program";
ALTER TABLE "new_audit_program" RENAME TO "audit_program";
CREATE INDEX "audit_program_auditId_idx" ON "audit_program"("auditId");
CREATE INDEX "audit_program_sorumluId_idx" ON "audit_program"("sorumluId");
CREATE INDEX "audit_program_onayDurumu_idx" ON "audit_program"("onayDurumu");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "governance_config_version_status_idx" ON "governance_config_version"("status");

-- CreateIndex
CREATE INDEX "governance_config_version_versionNumber_idx" ON "governance_config_version"("versionNumber");

-- CreateIndex
CREATE INDEX "odeme_hareketi_sozlesme_id_idx" ON "odeme_hareketi"("sozlesme_id");

-- CreateIndex
CREATE INDEX "odeme_hareketi_tarih_idx" ON "odeme_hareketi"("tarih");

-- CreateIndex
CREATE INDEX "odeme_hareketi_gecikme_gun_idx" ON "odeme_hareketi"("gecikme_gun");

-- CreateIndex
CREATE INDEX "sanction_entity_listId_idx" ON "sanction_entity"("listId");

-- CreateIndex
CREATE INDEX "sanction_entity_normalizedAd_idx" ON "sanction_entity"("normalizedAd");

-- CreateIndex
CREATE INDEX "sanction_match_musteriId_idx" ON "sanction_match"("musteriId");

-- CreateIndex
CREATE INDEX "sanction_match_entityId_idx" ON "sanction_match"("entityId");

-- CreateIndex
CREATE INDEX "sanction_match_durum_idx" ON "sanction_match"("durum");

-- CreateIndex
CREATE INDEX "sanction_match_created_at_idx" ON "sanction_match"("created_at");

-- CreateIndex
CREATE INDEX "sozlesme_musteri_id_idx" ON "sozlesme"("musteri_id");

-- CreateIndex
CREATE INDEX "sozlesme_durum_idx" ON "sozlesme"("durum");

-- CreateIndex
CREATE INDEX "sozlesme_teslim_tarihi_planlanan_idx" ON "sozlesme"("teslim_tarihi_planlanan");

