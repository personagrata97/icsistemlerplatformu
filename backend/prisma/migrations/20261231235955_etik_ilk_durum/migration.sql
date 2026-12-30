-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ethics_report" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT true,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Yeni',
    "source" TEXT DEFAULT 'Etik Hat',
    "trackingCode" TEXT NOT NULL,
    "recordNo" TEXT,
    "reporterId" TEXT,
    "reporterName" TEXT,
    "assigneeId" TEXT,
    "assignedAt" DATETIME,
    "internalNotes" TEXT,
    "slaDeadline" DATETIME,
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "escalatedAt" DATETIME,
    "investigationOutcome" TEXT,
    "closingSummary" TEXT,
    "disciplinaryAction" BOOLEAN,
    "closedAt" DATETIME,
    "closedById" TEXT,
    "assigneeConflictDeclared" BOOLEAN NOT NULL DEFAULT false,
    "linkedFindingId" TEXT,
    "emailMessageId" TEXT,
    "emailThreadId" TEXT,
    "disciplinaryActionDetails" TEXT,
    "gelisTarihi" DATETIME,
    "adiGecenler" TEXT,
    "sunanId" TEXT,
    "sunulmaTarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "ethics_report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ethics_report_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ethics_report" ("adiGecenler", "anonymous", "assignedAt", "assigneeConflictDeclared", "assigneeId", "closedAt", "closedById", "closingSummary", "created_at", "description", "disciplinaryAction", "disciplinaryActionDetails", "email", "emailMessageId", "emailThreadId", "escalatedAt", "escalationLevel", "gelisTarihi", "id", "internalNotes", "investigationOutcome", "linkedFindingId", "name", "phone", "priority", "recordNo", "reporterId", "reporterName", "slaDeadline", "source", "status", "sunanId", "sunulmaTarihi", "trackingCode", "type", "updated_at") SELECT "adiGecenler", "anonymous", "assignedAt", "assigneeConflictDeclared", "assigneeId", "closedAt", "closedById", "closingSummary", "created_at", "description", "disciplinaryAction", "disciplinaryActionDetails", "email", "emailMessageId", "emailThreadId", "escalatedAt", "escalationLevel", "gelisTarihi", "id", "internalNotes", "investigationOutcome", "linkedFindingId", "name", "phone", "priority", "recordNo", "reporterId", "reporterName", "slaDeadline", "source", "status", "sunanId", "sunulmaTarihi", "trackingCode", "type", "updated_at" FROM "ethics_report";
DROP TABLE "ethics_report";
ALTER TABLE "new_ethics_report" RENAME TO "ethics_report";
CREATE UNIQUE INDEX "ethics_report_trackingCode_key" ON "ethics_report"("trackingCode");
CREATE UNIQUE INDEX "ethics_report_recordNo_key" ON "ethics_report"("recordNo");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

