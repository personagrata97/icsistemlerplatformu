-- Yıllık ve çok yıllık plan tek tabloda, sürümleriyle tutulur; plandaki her denetim ayrı satırdır.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_audit_plan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "startYear" INTEGER NOT NULL,
    "endYear" INTEGER NOT NULL,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'Taslak',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "revisionReason" TEXT,
    "returnReason" TEXT,
    "strategicPlanId" TEXT,
    "createdById" TEXT,
    "submittedById" TEXT,
    "submittedAt" DATETIME,
    "approvedById" TEXT,
    "approvedAt" DATETIME,
    "decisionNo" TEXT,
    "decisionDate" DATETIME,
    "signedDocumentPath" TEXT,
    "signedDocumentName" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "audit_plan_strategicPlanId_fkey" FOREIGN KEY ("strategicPlanId") REFERENCES "audit_plan" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
-- Aynı yılın plan ve revizyonları, oluşturulma sırasıyla sürüm numarası alır.
INSERT INTO "new_audit_plan" ("id", "kind", "startYear", "endYear", "versionNo", "status", "title", "description", "approvedById", "approvedAt", "signedDocumentPath", "signedDocumentName", "created_at", "updated_at")
SELECT p."id", 'Yıllık', p."year", p."year", ROW_NUMBER() OVER (PARTITION BY p."year" ORDER BY p."created_at", p."id"),
    CASE WHEN p."status" IN ('Taslak', 'Onay Bekliyor', 'Onaylandı') THEN p."status" WHEN p."status" = 'İptal' THEN 'Yürürlükten Kalktı' ELSE 'Taslak' END,
    p."title", p."description", (SELECT u."id" FROM "user" u WHERE u."displayName" = p."approvedBy" LIMIT 1), p."approvedAt", p."signedDocumentPath", p."signedDocumentPath", p."created_at", p."updated_at"
FROM "audit_plan" p;
INSERT INTO "new_audit_plan" ("id", "kind", "startYear", "endYear", "versionNo", "status", "title", "description", "approvedById", "approvedAt", "created_at", "updated_at")
SELECT p."id", 'Çok Yıllık', p."startYear", p."endYear", ROW_NUMBER() OVER (PARTITION BY p."startYear", p."endYear" ORDER BY p."created_at", p."id"),
    CASE WHEN p."status" IN ('Taslak', 'Onay Bekliyor', 'Onaylandı') THEN p."status" ELSE 'Yürürlükten Kalktı' END,
    p."title", p."description", (SELECT u."id" FROM "user" u WHERE u."displayName" = p."approvedBy" LIMIT 1), p."approvedAt", p."created_at", p."updated_at"
FROM "multi_year_plan" p;
DROP TABLE "audit_plan";
ALTER TABLE "new_audit_plan" RENAME TO "audit_plan";
CREATE INDEX "audit_plan_status_idx" ON "audit_plan"("status");
CREATE UNIQUE INDEX "audit_plan_kind_startYear_endYear_versionNo_key" ON "audit_plan"("kind", "startYear", "endYear", "versionNo");
-- Bir dönemde yalnızca son onaylı sürüm yürürlüktedir.
UPDATE "audit_plan" SET "status" = 'Yürürlükten Kalktı' WHERE "status" = 'Onaylandı' AND EXISTS (
    SELECT 1 FROM "audit_plan" s WHERE s."kind" = "audit_plan"."kind" AND s."startYear" = "audit_plan"."startYear" AND s."endYear" = "audit_plan"."endYear"
        AND s."status" = 'Onaylandı' AND s."versionNo" > "audit_plan"."versionNo"
);

-- CreateTable
CREATE TABLE "audit_plan_item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL,
    "lineKey" TEXT NOT NULL,
    "auditableUnitId" TEXT NOT NULL,
    "unitName" TEXT NOT NULL,
    "riskLevel" TEXT,
    "title" TEXT NOT NULL,
    "auditType" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "plannedDays" INTEGER NOT NULL DEFAULT 0,
    "rationale" TEXT,
    "auditId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "audit_plan_item_planId_fkey" FOREIGN KEY ("planId") REFERENCES "audit_plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_plan_item_auditableUnitId_fkey" FOREIGN KEY ("auditableUnitId") REFERENCES "auditable_unit" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "audit_plan_item_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
);

-- CreateIndex
CREATE INDEX "audit_plan_item_auditId_idx" ON "audit_plan_item"("auditId");

-- CreateIndex
CREATE INDEX "audit_plan_item_auditableUnitId_idx" ON "audit_plan_item"("auditableUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "audit_plan_item_planId_lineKey_key" ON "audit_plan_item"("planId", "lineKey");

INSERT INTO "audit_plan_item" ("id", "planId", "lineKey", "auditableUnitId", "unitName", "riskLevel", "title", "auditType", "year", "plannedDays", "rationale", "created_at", "updated_at")
SELECT i."id", i."planId", i."id", i."unitId", u."name", u."riskLevel", u."name" || ' Denetimi', 'Birim Denetimi', i."year", COALESCE(i."estimatedDays", 0), i."notes", i."created_at", i."updated_at"
FROM "multi_year_plan_item" i JOIN "auditable_unit" u ON u."id" = i."unitId";
DROP TABLE "multi_year_plan_item";
DROP TABLE "multi_year_plan";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
