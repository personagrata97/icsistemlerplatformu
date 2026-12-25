-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_governance_config_version" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kapsam" TEXT NOT NULL DEFAULT 'DENETIM',
    "versionNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "configJson" TEXT NOT NULL,
    "configHash" TEXT,
    "sourceDocumentId" TEXT,
    "changeSummary" TEXT,
    "decisionNote" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "publishedById" TEXT,
    "publishedByName" TEXT,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_governance_config_version" ("changeSummary", "configHash", "configJson", "createdAt", "createdById", "createdByName", "decisionNote", "id", "publishedAt", "publishedById", "publishedByName", "sourceDocumentId", "status", "title", "updatedAt", "versionNumber") SELECT "changeSummary", "configHash", "configJson", "createdAt", "createdById", "createdByName", "decisionNote", "id", "publishedAt", "publishedById", "publishedByName", "sourceDocumentId", "status", "title", "updatedAt", "versionNumber" FROM "governance_config_version";
DROP TABLE "governance_config_version";
ALTER TABLE "new_governance_config_version" RENAME TO "governance_config_version";
CREATE INDEX "governance_config_version_kapsam_status_idx" ON "governance_config_version"("kapsam", "status");
CREATE INDEX "governance_config_version_versionNumber_idx" ON "governance_config_version"("versionNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

