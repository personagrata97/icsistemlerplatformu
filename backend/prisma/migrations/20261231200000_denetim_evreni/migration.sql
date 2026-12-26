-- Denetim evreni: risk puanı kayıtlardan hesaplanır; süreç, risk ve kontrol kayıtları İç Kontrol envanterine bağlanabilir
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_auditable_unit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "orgUnitId" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Aktif',
    "durumGerekcesi" TEXT,
    "maliEtki" TEXT,
    "islemHacmi" TEXT,
    "suistimal" TEXT,
    "karmasiklik" TEXT,
    "kritiklik" TEXT,
    "calisanSayisi" INTEGER,
    "degisim" TEXT,
    "kontrolEtkinligi" TEXT,
    "degerlendirmeNotu" TEXT,
    "degerlendirildi" DATETIME,
    "degerlendirenId" TEXT,
    "elleSeviye" TEXT,
    "elleGerekce" TEXT,
    "denetimAraligi" INTEGER,
    "zorunluDenetim" BOOLEAN NOT NULL DEFAULT false,
    "zorunluDayanak" TEXT,
    "tahminiGun" INTEGER,
    "oncekiDenetim" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "auditable_unit_orgUnitId_fkey" FOREIGN KEY ("orgUnitId") REFERENCES "org_unit" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "auditable_unit_degerlendirenId_fkey" FOREIGN KEY ("degerlendirenId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
INSERT INTO "new_auditable_unit" (
    "id", "name", "code", "orgUnitId", "description", "status", "maliEtki", "islemHacmi", "karmasiklik", "kritiklik", "calisanSayisi", "kontrolEtkinligi",
    "elleSeviye", "elleGerekce", "denetimAraligi", "zorunluDenetim", "zorunluDayanak", "tahminiGun", "oncekiDenetim", "created_at", "updated_at"
)
SELECT
    u."id", u."name",
    COALESCE(NULLIF(TRIM(u."code"), ''), SUBSTR(UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(u."name", ' ', ''), 'i', 'İ'), 'ı', 'I'), 'ş', 'Ş'), 'ç', 'Ç'), 'ğ', 'Ğ'), 'ö', 'Ö'), 'ü', 'Ü')), 1, 3)),
    COALESCE(u."orgUnitId", (SELECT o."id" FROM "org_unit" o WHERE o."name" = u."name")),
    NULLIF(TRIM(COALESCE(u."description", '') || CASE WHEN TRIM(COALESCE(u."notes", '')) <> '' THEN CHAR(10) || u."notes" ELSE '' END), ''),
    CASE WHEN u."status" = 'Pasif' THEN 'Pasif' ELSE 'Aktif' END,
    CASE WHEN u."financialImpact" IN ('Düşük', 'Orta', 'Yüksek') THEN u."financialImpact" END,
    CASE WHEN u."transactionVolume" IN ('Düşük', 'Orta', 'Yüksek') THEN u."transactionVolume" END,
    CASE WHEN u."inherentRisk" IN ('Düşük', 'Orta', 'Yüksek') THEN u."inherentRisk" END,
    CASE u."businessCriticality" WHEN 'Kritik' THEN 'Yüksek' WHEN 'Yüksek' THEN 'Yüksek' WHEN 'Orta' THEN 'Orta' WHEN 'Normal' THEN 'Orta' WHEN 'Düşük' THEN 'Düşük' END,
    u."employeeCount",
    CASE WHEN u."controlEffectiveness" IN ('Zayıf', 'Orta', 'Güçlü') THEN u."controlEffectiveness" END,
    CASE WHEN u."riskLevel" IN ('Düşük', 'Orta', 'Yüksek', 'Kritik') THEN u."riskLevel" END,
    CASE WHEN u."riskLevel" IN ('Düşük', 'Orta', 'Yüksek', 'Kritik') THEN 'Önceki kayıttaki seviye' END,
    u."auditCycle", COALESCE(u."mandatoryAudit", false), NULLIF(TRIM(u."regulations"), ''), COALESCE(u."estimatedDays", u."previousAuditDays"),
    CASE WHEN u."lastAuditId" IS NULL THEN CAST(STRFTIME('%s', u."lastAuditDate") AS INTEGER) * 1000 END,
    u."created_at", u."updated_at"
FROM "auditable_unit" u;
DROP TABLE "auditable_unit";
ALTER TABLE "new_auditable_unit" RENAME TO "auditable_unit";
CREATE INDEX "auditable_unit_orgUnitId_idx" ON "auditable_unit"("orgUnitId");

ALTER TABLE "process" ADD COLUMN "aktif" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "process_unitId_idx" ON "process"("unitId");

CREATE TABLE "new_risk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "processId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "olasilik" INTEGER,
    "etki" INTEGER,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "risk_processId_fkey" FOREIGN KEY ("processId") REFERENCES "process" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- Olasılık ve etki ayrı tutulmuyordu; aynı seviyeyi veren değerler yazılır
INSERT INTO "new_risk" ("id", "processId", "code", "name", "description", "olasilik", "etki", "created_at", "updated_at")
SELECT r."id", r."processId",
    COALESCE(NULLIF(TRIM(r."code"), ''), 'R-' || SUBSTR('0' || (SELECT COUNT(*) FROM "risk" x JOIN "process" p ON p."id" = x."processId" WHERE p."unitId" = s."unitId" AND x."rowid" <= r."rowid"), -2)),
    r."name", r."description",
    CASE r."level" WHEN 'Kritik' THEN 4 WHEN 'Yüksek' THEN 4 WHEN 'Orta' THEN 3 WHEN 'Düşük' THEN 2 END,
    CASE r."level" WHEN 'Kritik' THEN 5 WHEN 'Yüksek' THEN 4 WHEN 'Orta' THEN 4 WHEN 'Düşük' THEN 3 END,
    r."created_at", r."updated_at"
FROM "risk" r JOIN "process" s ON s."id" = r."processId";
DROP TABLE "risk";
ALTER TABLE "new_risk" RENAME TO "risk";
CREATE INDEX "risk_processId_idx" ON "risk"("processId");

CREATE TABLE "new_control" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "riskId" TEXT NOT NULL,
    "controlItemId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "owner" TEXT,
    "type" TEXT,
    "frequency" TEXT,
    "method" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "control_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "risk" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "control_controlItemId_fkey" FOREIGN KEY ("controlItemId") REFERENCES "control_item" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
INSERT INTO "new_control" ("id", "riskId", "code", "name", "description", "owner", "type", "frequency", "method", "created_at", "updated_at")
SELECT k."id", k."riskId",
    COALESCE(NULLIF(TRIM(k."code"), ''), 'K-' || SUBSTR('0' || (SELECT COUNT(*) FROM "control" x JOIN "risk" y ON y."id" = x."riskId" JOIN "process" p ON p."id" = y."processId" WHERE p."unitId" = s."unitId" AND x."rowid" <= k."rowid"), -2)),
    k."name", k."description", k."owner",
    CASE WHEN k."type" IN ('Önleyici', 'Tespit Edici', 'Düzeltici') THEN k."type" END,
    CASE k."frequency" WHEN 'Çeyreklik' THEN 'Üç Aylık' WHEN 'Anlık' THEN 'Sürekli' WHEN 'İşlem bazında' THEN 'Gerektiğinde'
        ELSE CASE WHEN k."frequency" IN ('Sürekli', 'Günlük', 'Haftalık', 'Aylık', 'Üç Aylık', 'Altı Aylık', 'Yıllık', 'Gerektiğinde') THEN k."frequency" END END,
    CASE WHEN k."source" LIKE '%Oto%' THEN CASE WHEN k."source" LIKE '%Yarı%' THEN 'Yarı Otomatik' ELSE 'Otomatik' END WHEN k."source" LIKE '%Man%' OR k."source" LIKE '%El%' THEN 'Elle' END,
    k."created_at", k."updated_at"
FROM "control" k JOIN "risk" r ON r."id" = k."riskId" JOIN "process" s ON s."id" = r."processId";
DROP TABLE "control";
ALTER TABLE "new_control" RENAME TO "control";
CREATE INDEX "control_riskId_idx" ON "control"("riskId");
CREATE INDEX "control_controlItemId_idx" ON "control"("controlItemId");

UPDATE "audit" SET "auditableUnitId" = "unitId" WHERE "auditableUnitId" IS NULL AND "unitId" IN (SELECT "id" FROM "auditable_unit");
DROP INDEX "audit_unitId_idx";
ALTER TABLE "audit" DROP COLUMN "unitId";
DROP TABLE "AuditParameter";

-- Etik bildirimin birim bağlantısı hiçbir ekranda kullanılmıyordu
CREATE TABLE "new_ethics_report" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT true,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Beklemede',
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
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "ethics_report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ethics_report_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ethics_report" ("anonymous", "assignedAt", "assigneeConflictDeclared", "assigneeId", "closedAt", "closedById", "closingSummary", "created_at", "description", "disciplinaryAction", "disciplinaryActionDetails", "email", "emailMessageId", "emailThreadId", "escalatedAt", "escalationLevel", "id", "internalNotes", "investigationOutcome", "linkedFindingId", "name", "phone", "priority", "recordNo", "reporterId", "reporterName", "slaDeadline", "source", "status", "trackingCode", "type", "updated_at") SELECT "anonymous", "assignedAt", "assigneeConflictDeclared", "assigneeId", "closedAt", "closedById", "closingSummary", "created_at", "description", "disciplinaryAction", "disciplinaryActionDetails", "email", "emailMessageId", "emailThreadId", "escalatedAt", "escalationLevel", "id", "internalNotes", "investigationOutcome", "linkedFindingId", "name", "phone", "priority", "recordNo", "reporterId", "reporterName", "slaDeadline", "source", "status", "trackingCode", "type", "updated_at" FROM "ethics_report";
DROP TABLE "ethics_report";
ALTER TABLE "new_ethics_report" RENAME TO "ethics_report";
CREATE UNIQUE INDEX "ethics_report_trackingCode_key" ON "ethics_report"("trackingCode");
CREATE UNIQUE INDEX "ethics_report_recordNo_key" ON "ethics_report"("recordNo");


PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
