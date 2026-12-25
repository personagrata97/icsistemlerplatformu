-- CreateTable
CREATE TABLE "control_action" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "deficiencyId" TEXT NOT NULL,
    "aksiyonTanimi" TEXT NOT NULL,
    "sorumlu" TEXT,
    "terminTarihi" DATETIME NOT NULL,
    "durum" TEXT NOT NULL DEFAULT 'ACIK',
    "tamamlanmaTarihi" DATETIME,
    "olusturanId" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "control_action_deficiencyId_fkey" FOREIGN KEY ("deficiencyId") REFERENCES "control_deficiency" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "control_action_olusturanId_fkey" FOREIGN KEY ("olusturanId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "control_assessment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "donem" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "sonTarih" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'BIRIMDE',
    "requestedById" TEXT NOT NULL,
    "respondedById" TEXT,
    "respondedAt" DATETIME,
    "reviewerId" TEXT,
    "reviewedAt" DATETIME,
    "returnReason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "control_assessment_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "control_assessment_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "control_assessment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

-- CreateTable
CREATE TABLE "control_assessment_item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assessmentId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "rating" TEXT,
    "justification" TEXT,
    "likelihood" INTEGER,
    "impact" INTEGER,
    CONSTRAINT "control_assessment_item_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "control_assessment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "control_assessment_item_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "control_item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_control_deficiency" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "testId" TEXT,
    "assessmentItemId" TEXT,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "rootCause" TEXT,
    "recommendation" TEXT,
    "responsibleUnit" TEXT NOT NULL,
    "responsibleUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TASLAK',
    "createdById" TEXT NOT NULL,
    "sentToUnitAt" DATETIME,
    "replyDeadline" DATETIME,
    "unitResponse" TEXT,
    "unitResponseReason" TEXT,
    "unitResponseById" TEXT,
    "unitRespondedAt" DATETIME,
    "returnReason" TEXT,
    "kararMakami" TEXT,
    "kararTarihi" DATETIME,
    "kararGerekcesi" TEXT,
    "riskKabul" BOOLEAN NOT NULL DEFAULT false,
    "closingRemarks" TEXT,
    "closedById" TEXT,
    "closedAt" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "control_deficiency_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "control_item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "control_deficiency_testId_fkey" FOREIGN KEY ("testId") REFERENCES "control_test" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "control_deficiency_assessmentItemId_fkey" FOREIGN KEY ("assessmentItemId") REFERENCES "control_assessment_item" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "control_deficiency_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "control_deficiency_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "control_deficiency_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
INSERT INTO "new_control_deficiency" ("id", "code", "controlId", "testId", "severity", "title", "description", "rootCause", "responsibleUnit", "status", "createdById", "sentToUnitAt", "replyDeadline",
    "unitResponse", "unitResponseReason", "unitResponseById", "unitRespondedAt", "closingRemarks", "closedById", "closedAt", "created_at", "updated_at")
SELECT d."id", COALESCE(d."code", 'EKS-' || d."id"), d."controlId", d."testId", d."severity", d."title", d."description", d."rootCause", COALESCE(d."responsibleUnit", c."department"),
    CASE WHEN d."status" IN ('Kapalı', 'Kapatıldı') THEN 'KAPANDI' WHEN d."status" = 'İptal' THEN 'IPTAL' WHEN d."status" = 'Mutabakata Gönderildi' THEN 'BIRIMDE'
        WHEN d."status" = 'Uyuşmazlık' THEN 'YANITLANDI' WHEN d."status" = 'Üst Yönetim Değerlendirmesinde' THEN 'UST_YONETIMDE' WHEN d."status" IN ('Uzlaşıldı', 'Tebliğ Edildi', 'Aksiyonda', 'Gecikmiş') THEN 'AKSIYONDA' ELSE 'TASLAK' END,
    COALESCE(d."sentToUnitById", (SELECT ur."userId" FROM "user_role" ur JOIN "role" r ON r."id" = ur."roleId" WHERE r."code" = 'IC_KONTROL_YONETICISI' LIMIT 1), (SELECT "id" FROM "user" ORDER BY "createdAt" LIMIT 1)), d."sentToUnitAt", d."replyDeadline",
    CASE WHEN d."unitResponse" IN ('KATILIYOR', 'KISMEN_KATILIYOR', 'KATILMIYOR') THEN d."unitResponse" END, d."unitResponseReason", d."unitResponseById", d."unitRespondedAt", d."evaluationReason",
    CASE WHEN d."closedAt" IS NOT NULL THEN d."evaluatedById" END, d."closedAt", d."created_at", d."updated_at"
FROM "control_deficiency" d JOIN "control_item" c ON c."id" = d."controlId" WHERE d."isDeleted" = false;
-- Elle yazılan aksiyon planı, izlenen bir aksiyona; yüklenen belgeler ortak kanıt kaydına dönüşür.
INSERT INTO "control_action" ("id", "deficiencyId", "aksiyonTanimi", "terminTarihi", "durum", "tamamlanmaTarihi", "olusturanId", "created_at", "updated_at")
SELECT 'ka_' || d."id", d."id", d."actionPlan", COALESCE(d."dueDate", d."updated_at"),
    CASE WHEN d."status" IN ('Kapalı', 'Kapatıldı') THEN 'TAMAMLANDI' WHEN d."status" = 'İptal' THEN 'KAPATILDI'
        WHEN EXISTS (SELECT 1 FROM "control_action_evidence" e WHERE e."deficiencyId" = d."id" AND e."approvalStatus" = 'BEKLEMEDE' AND e."filePath" IS NOT NULL) THEN 'KANIT_BEKLENIYOR' ELSE 'ACIK' END,
    d."closedAt", COALESCE(d."unitResponseById", (SELECT ur."userId" FROM "user_role" ur JOIN "role" r ON r."id" = ur."roleId" WHERE r."code" = 'IC_KONTROL_YONETICISI' LIMIT 1), (SELECT "id" FROM "user" ORDER BY "createdAt" LIMIT 1)), d."created_at", d."updated_at"
FROM "control_deficiency" d WHERE d."isDeleted" = false AND d."actionPlan" IS NOT NULL;
INSERT INTO "evidence" ("id", "kaynakTuru", "kaynakId", "dosyaId", "ad", "aciklama", "kanitTuru", "yukleyenId", "dogrulandiMi", "dogrulayanId", "dogrulamaTarihi", "gecersizMi", "gecersizlikGerekcesi", "eldeEdilmeTarihi", "createdAt", "updatedAt")
SELECT e."id", 'KONTROL_AKSIYONU', 'ka_' || e."deficiencyId", e."filePath", e."fileName", e."description", 'Belge', e."uploadedById", e."approvalStatus" = 'ONAYLANDI', e."approvedById", e."approvedAt",
    e."approvalStatus" = 'REDDEDILDI', e."rejectionReason", e."uploadedAt", e."uploadedAt", e."uploadedAt"
FROM "control_action_evidence" e WHERE e."filePath" IS NOT NULL AND EXISTS (SELECT 1 FROM "control_action" a WHERE a."deficiencyId" = e."deficiencyId");
DROP TABLE "control_deficiency";
ALTER TABLE "new_control_deficiency" RENAME TO "control_deficiency";
CREATE UNIQUE INDEX "control_deficiency_code_key" ON "control_deficiency"("code");
CREATE INDEX "control_deficiency_controlId_idx" ON "control_deficiency"("controlId");
CREATE INDEX "control_deficiency_testId_idx" ON "control_deficiency"("testId");
CREATE INDEX "control_deficiency_assessmentItemId_idx" ON "control_deficiency"("assessmentItemId");
CREATE INDEX "control_deficiency_status_idx" ON "control_deficiency"("status");
CREATE INDEX "control_deficiency_responsibleUnit_idx" ON "control_deficiency"("responsibleUnit");
CREATE TABLE "new_control_item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "processName" TEXT,
    "riskTitle" TEXT,
    "dayanak" TEXT,
    "type" TEXT NOT NULL DEFAULT 'Önleyici',
    "method" TEXT NOT NULL DEFAULT 'Otomatik',
    "frequency" TEXT NOT NULL DEFAULT 'Sürekli',
    "department" TEXT NOT NULL,
    "ownerId" TEXT,
    "keyControl" BOOLEAN NOT NULL DEFAULT false,
    "component" TEXT NOT NULL DEFAULT 'Kontrol Faaliyetleri',
    "likelihood" INTEGER,
    "impact" INTEGER,
    "testAraligi" INTEGER NOT NULL DEFAULT 12,
    "status" TEXT NOT NULL DEFAULT 'Aktif',
    "statusReason" TEXT,
    "kutuphaneKodu" TEXT,
    "sonTestTarihi" DATETIME,
    "sonTestSonucu" TEXT,
    "sonrakiTest" DATETIME,
    "creatorId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "control_item_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
INSERT INTO "new_control_item" ("code", "created_at", "creatorId", "department", "description", "frequency", "id", "method", "processName", "riskTitle", "status", "title", "type", "sonrakiTest", "updated_at")
SELECT "code", "created_at", "creatorId", "department", "description", "frequency", "id", "method", "processName", "riskTitle", CASE WHEN "isDeleted" OR "status" <> 'Aktif' THEN 'Pasif' ELSE 'Aktif' END, "title", "type", "created_at" + 31536000000, "updated_at" FROM "control_item";
DROP TABLE "control_item";
ALTER TABLE "new_control_item" RENAME TO "control_item";
CREATE UNIQUE INDEX "control_item_code_key" ON "control_item"("code");
CREATE INDEX "control_item_department_idx" ON "control_item"("department");
CREATE INDEX "control_item_status_idx" ON "control_item"("status");
CREATE INDEX "control_item_ownerId_idx" ON "control_item"("ownerId");
CREATE INDEX "control_item_sonrakiTest_idx" ON "control_item"("sonrakiTest");
CREATE TABLE "new_control_test" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "controlId" TEXT NOT NULL,
    "donemBas" DATETIME NOT NULL,
    "donemSon" DATETIME NOT NULL,
    "testType" TEXT NOT NULL DEFAULT 'ISLEYIS',
    "testMethod" TEXT NOT NULL,
    "testDate" DATETIME NOT NULL,
    "populationSize" INTEGER,
    "sampleSize" INTEGER,
    "deviationCount" INTEGER NOT NULL DEFAULT 0,
    "result" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TASLAK',
    "testerId" TEXT NOT NULL,
    "submittedAt" DATETIME,
    "reviewerId" TEXT,
    "reviewedAt" DATETIME,
    "returnReason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "control_test_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "control_item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "control_test_testerId_fkey" FOREIGN KEY ("testerId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "control_test_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
INSERT INTO "new_control_test" ("controlId", "created_at", "description", "deviationCount", "donemBas", "donemSon", "id", "result", "reviewedAt", "sampleSize", "status", "testDate", "testMethod", "testerId", "updated_at")
SELECT t."controlId", t."created_at", t."description", t."deviationCount", t."testDate", t."testDate", t."id", t."result", t."testDate", t."sampleSize", 'ONAYLANDI', t."testDate", t."testMethod", COALESCE(t."testerId", (SELECT ur."userId" FROM "user_role" ur JOIN "role" r ON r."id" = ur."roleId" WHERE r."code" = 'IC_KONTROL_YONETICISI' LIMIT 1), (SELECT "id" FROM "user" ORDER BY "createdAt" LIMIT 1)), t."updated_at" FROM "control_test" t WHERE t."isDeleted" = false;
DROP TABLE "control_test";
ALTER TABLE "new_control_test" RENAME TO "control_test";
CREATE INDEX "control_test_controlId_idx" ON "control_test"("controlId");
CREATE INDEX "control_test_status_idx" ON "control_test"("status");
CREATE INDEX "control_test_testerId_idx" ON "control_test"("testerId");
CREATE INDEX "control_test_testDate_idx" ON "control_test"("testDate");
DROP TABLE "control_action_evidence";
DROP TABLE "control_self_assessment";
DELETE FROM "AuditParameter" WHERE "code" = 'CONTROL_COSO_KCI_METADATA';
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "control_action_deficiencyId_idx" ON "control_action"("deficiencyId");

-- CreateIndex
CREATE INDEX "control_action_durum_terminTarihi_idx" ON "control_action"("durum", "terminTarihi");

-- CreateIndex
CREATE INDEX "control_action_olusturanId_idx" ON "control_action"("olusturanId");

-- CreateIndex
CREATE INDEX "control_assessment_status_idx" ON "control_assessment"("status");

-- CreateIndex
CREATE INDEX "control_assessment_department_donem_idx" ON "control_assessment"("department", "donem");

-- CreateIndex
CREATE INDEX "control_assessment_item_controlId_idx" ON "control_assessment_item"("controlId");

-- CreateIndex
CREATE UNIQUE INDEX "control_assessment_item_assessmentId_controlId_key" ON "control_assessment_item"("assessmentId", "controlId");

