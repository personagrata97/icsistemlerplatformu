-- CreateTable
CREATE TABLE "orneklem_incelemesi" (
    "orneklemId" TEXT NOT NULL,
    "sira" INTEGER NOT NULL,
    "sonuc" TEXT NOT NULL,
    "aciklama" TEXT,
    "hataliTutar" DECIMAL,
    "inceleyenId" TEXT,
    "incelemeAni" DATETIME NOT NULL,

    PRIMARY KEY ("orneklemId", "sira"),
    CONSTRAINT "orneklem_incelemesi_orneklemId_fkey" FOREIGN KEY ("orneklemId") REFERENCES "audit_sample" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "orneklem_incelemesi_inceleyenId_fkey" FOREIGN KEY ("inceleyenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_audit_sample" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "populationSize" INTEGER NOT NULL,
    "sampleSize" INTEGER NOT NULL,
    "confidenceLevel" DECIMAL,
    "errorRate" DECIMAL,
    "expectedErrorRate" DECIMAL,
    "status" TEXT NOT NULL DEFAULT 'İnceleniyor',
    "selectedItems" TEXT,
    "testResult" TEXT,
    "deviationsFound" INTEGER NOT NULL DEFAULT 0,
    "incelenen" INTEGER NOT NULL DEFAULT 0,
    "conclusions" TEXT,
    "notes" TEXT,
    "findingId" TEXT,
    "populationWorkpaperId" TEXT,
    "ruleId" TEXT,
    "tohum" INTEGER,
    "evrenOzeti" TEXT,
    "secimParametreleri" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "creatorId" TEXT,
    "creatorName" TEXT,
    CONSTRAINT "audit_sample_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_sample_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_audit_sample" ("auditId", "conclusions", "confidenceLevel", "created_at", "creatorId", "creatorName", "deviationsFound", "errorRate", "evrenOzeti", "expectedErrorRate", "findingId", "id", "method", "notes", "populationSize", "populationWorkpaperId", "ruleId", "sampleSize", "secimParametreleri", "selectedItems", "status", "testResult", "title", "tohum", "updated_at") SELECT "auditId", "conclusions", "confidenceLevel", "created_at", "creatorId", "creatorName", coalesce("deviationsFound", 0) AS "deviationsFound", "errorRate", "evrenOzeti", "expectedErrorRate", "findingId", "id", "method", "notes", "populationSize", "populationWorkpaperId", "ruleId", "sampleSize", "secimParametreleri", "selectedItems", "status", "testResult", "title", "tohum", "updated_at" FROM "audit_sample";
DROP TABLE "audit_sample";
ALTER TABLE "new_audit_sample" RENAME TO "audit_sample";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Kayıt bazında incelemesi olmayan eski örneklemlerde sonuç korunur
UPDATE "audit_sample" SET "status" = 'İnceleniyor' WHERE "status" IN ('Seçildi', 'Planlandı');
UPDATE "audit_sample" SET "incelenen" = "sampleSize" WHERE "status" <> 'İnceleniyor';
UPDATE "audit_sample" SET "method" = 'Tabakalı' WHERE "method" = 'Katmanlı';
UPDATE "audit_sample" SET "method" = 'Parasal Birim' WHERE "method" = 'MUS';
UPDATE "audit_sample" SET "secimParametreleri" = replace("secimParametreleri", '"kaynak":"VERITABANI"', '"kaynak":"SISTEM"') WHERE "secimParametreleri" IS NOT NULL;
