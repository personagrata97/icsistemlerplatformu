ALTER TABLE "audit_log" ADD COLUMN "requestId" TEXT;
ALTER TABLE "audit_log" ADD COLUMN "device" TEXT;
CREATE INDEX "audit_log_requestId_idx" ON "audit_log"("requestId");
CREATE TABLE "log_check" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedBy" TEXT NOT NULL,
    "totalChecked" INTEGER NOT NULL,
    "brokenCount" INTEGER NOT NULL,
    "brokenSequence" INTEGER,
    "brokenDate" DATETIME,
    "missingTail" BOOLEAN NOT NULL DEFAULT false,
    "lastSequence" INTEGER NOT NULL,
    "lastHash" TEXT NOT NULL,
    "seal" TEXT NOT NULL
);
CREATE INDEX "log_check_date_idx" ON "log_check"("date");
