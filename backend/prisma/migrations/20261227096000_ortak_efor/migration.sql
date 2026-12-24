-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_audit_timesheet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "auditId" TEXT,
    "date" TEXT NOT NULL,
    "hours" DECIMAL NOT NULL,
    "activityType" TEXT NOT NULL,
    "description" TEXT,
    "modul" TEXT NOT NULL DEFAULT 'AUDIT',
    "status" TEXT NOT NULL DEFAULT 'Taslak',
    "managerNote" TEXT,
    "approvedById" TEXT,
    "approvedAt" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "audit_timesheet_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_timesheet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_timesheet_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_audit_timesheet" ("activityType", "approvedAt", "approvedById", "auditId", "created_at", "date", "description", "hours", "id", "status", "updated_at", "userId") SELECT "activityType", "approvedAt", "approvedById", "auditId", "created_at", "date", "description", "hours", "id", "status", "updated_at", "userId" FROM "audit_timesheet";
DROP TABLE "audit_timesheet";
ALTER TABLE "new_audit_timesheet" RENAME TO "audit_timesheet";
CREATE INDEX "audit_timesheet_userId_date_idx" ON "audit_timesheet"("userId", "date");
CREATE INDEX "audit_timesheet_modul_status_idx" ON "audit_timesheet"("modul", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Eski kayıtların durum ve çalışma türü adları
UPDATE "audit_timesheet" SET "status" = 'Onay Bekliyor' WHERE "status" = 'Gönderildi';
UPDATE "audit_timesheet" SET "status" = 'Onaylandı' WHERE "status" = 'Tamamlandı';
UPDATE "audit_timesheet" SET "activityType" = 'Eğitim' WHERE "activityType" LIKE 'Eğitim%';
UPDATE "audit_timesheet" SET "activityType" = 'İdari İş' WHERE "activityType" LIKE 'İdari%';
