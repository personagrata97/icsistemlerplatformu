ALTER TABLE "independence_declaration" ADD COLUMN "birimler" TEXT;
ALTER TABLE "independence_declaration" ADD COLUMN "oncekiId" TEXT;
UPDATE "independence_declaration" SET "conflictDetails" = COALESCE("conflictDetails", "financialDetails", "familyDetails", "previousRoleDetails", "otherIssueDetails");
UPDATE "independence_declaration" SET "status" = CASE "status" WHEN 'Onaylandı' THEN 'Geçerli' WHEN 'Bekliyor' THEN 'Onay Bekliyor' WHEN 'Sorun Var' THEN 'Görev Alamaz' WHEN 'Reddedildi' THEN 'Görev Alamaz' ELSE "status" END;
UPDATE "independence_declaration" SET "declarationType" = 'Denetim' WHERE "auditId" IS NOT NULL;

-- Varsayılan durumun adı değiştiği ve ayrı ayrı açıklama alanları kalktığı için tablo yeniden kurulur.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_independence_declaration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "auditId" TEXT,
    "year" INTEGER,
    "declarationType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Onay Bekliyor',
    "hasConflict" BOOLEAN NOT NULL DEFAULT false,
    "conflictDetails" TEXT,
    "hasFinancialLink" BOOLEAN NOT NULL DEFAULT false,
    "hasFamilyLink" BOOLEAN NOT NULL DEFAULT false,
    "hasPreviousRole" BOOLEAN NOT NULL DEFAULT false,
    "hasOtherIssue" BOOLEAN NOT NULL DEFAULT false,
    "birimler" TEXT,
    "oncekiId" TEXT,
    "declaredAt" DATETIME,
    "reviewedBy" TEXT,
    "reviewedAt" DATETIME,
    "reviewNotes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "independence_declaration_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "independence_declaration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_independence_declaration" SELECT "id","userId","auditId","year","declarationType","status","hasConflict","conflictDetails","hasFinancialLink","hasFamilyLink","hasPreviousRole","hasOtherIssue","birimler","oncekiId","declaredAt","reviewedBy","reviewedAt","reviewNotes","created_at","updated_at" FROM "independence_declaration";
DROP TABLE "independence_declaration";
ALTER TABLE "new_independence_declaration" RENAME TO "independence_declaration";
CREATE INDEX "independence_declaration_userId_auditId_idx" ON "independence_declaration"("userId", "auditId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
