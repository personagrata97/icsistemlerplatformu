-- Program adımları ile kontrol testleri tek tabloda birleşir: adım programda planlanır, sahada sonucu girilir ve gözetimce onaylanır.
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
    "onayDurumu" TEXT NOT NULL DEFAULT 'Taslak',
    "revisionNote" TEXT,
    "kontrolEdenId" TEXT,
    "kontrolTarihi" DATETIME,
    "onaylayanId" TEXT,
    "onayTarihi" DATETIME,
    "createdById" TEXT,
    "submittedById" TEXT,
    "planlananGun" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "audit_program_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_program_sorumluId_fkey" FOREIGN KEY ("sorumluId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_program_kontrolEdenId_fkey" FOREIGN KEY ("kontrolEdenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_program_onaylayanId_fkey" FOREIGN KEY ("onaylayanId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_audit_program" ("aciklama", "auditId", "baslik", "createdAt", "createdById", "id", "kontrolEdenId", "kontrolTarihi", "onayDurumu", "onayTarihi", "onaylayanId", "planlananGun", "revisionNote", "sira", "sorumluId", "submittedById", "updatedAt") SELECT "aciklama", "auditId", "baslik", "createdAt", "createdById", "id", "kontrolEdenId", "kontrolTarihi", "onayDurumu", "onayTarihi", "onaylayanId", "planlananGun", "revisionNote", "sira", "sorumluId", "submittedById", "updatedAt" FROM "audit_program";
-- Programa bağlı olmayan testler için denetim başına bir program açılır.
INSERT INTO "new_audit_program" ("id", "auditId", "sira", "baslik", "createdAt", "updatedAt")
SELECT 'prg-test-' || t."auditId", t."auditId", 1 + (SELECT COALESCE(MAX(p."sira"), 0) FROM "audit_program" p WHERE p."auditId" = t."auditId"), 'Kontrol testleri', MIN(t."created_at"), MAX(t."updated_at")
FROM "audit_test" t WHERE t."isDeleted" = 0 GROUP BY t."auditId";
DROP TABLE "audit_program";
ALTER TABLE "new_audit_program" RENAME TO "audit_program";
CREATE INDEX "audit_program_auditId_idx" ON "audit_program"("auditId");
CREATE INDEX "audit_program_sorumluId_idx" ON "audit_program"("sorumluId");
CREATE INDEX "audit_program_onayDurumu_idx" ON "audit_program"("onayDurumu");
CREATE TABLE "new_audit_test" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "programId" TEXT NOT NULL,
    "sira" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "procedure" TEXT,
    "expectedEvidence" TEXT,
    "assigneeId" TEXT,
    "controlId" TEXT,
    "sampleId" TEXT,
    "sampleSize" INTEGER,
    "designEffectiveness" TEXT,
    "operatingEffectiveness" TEXT,
    "testResult" TEXT,
    "conclusion" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Planlandı',
    "testedById" TEXT,
    "submittedById" TEXT,
    "testDate" DATETIME,
    "reviewerId" TEXT,
    "reviewedAt" DATETIME,
    "returnReason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "audit_test_programId_fkey" FOREIGN KEY ("programId") REFERENCES "audit_program" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_test_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "control" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_test_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "audit_sample" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_test_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_test_testedById_fkey" FOREIGN KEY ("testedById") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_test_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
-- Yüklenmiş kanıtlar denetimin çalışma kâğıtlarında durur.
INSERT INTO "new_audit_test" ("id", "programId", "sira", "title", "procedure", "controlId", "sampleSize", "designEffectiveness", "operatingEffectiveness", "testResult", "status", "testedById", "submittedById", "testDate", "reviewerId", "reviewedAt", "created_at", "updated_at")
SELECT t."id", 'prg-test-' || t."auditId", ROW_NUMBER() OVER (PARTITION BY t."auditId" ORDER BY t."created_at", t."id"),
    COALESCE(NULLIF(TRIM(t."title"), ''), (SELECT c."name" FROM "control" c WHERE c."id" = t."controlId"), 'Kontrol testi'), t."procedure", t."controlId", t."sampleSize",
    t."designEffectiveness", t."operatingEffectiveness", CASE WHEN t."testResult" = 'Değerlendirilmedi' THEN 'Uygulanamadı' ELSE t."testResult" END,
    CASE WHEN t."status" IN ('Onay Bekliyor', 'Onaylandı', 'Revizyon', 'Devam Ediyor') THEN t."status" ELSE 'Planlandı' END,
    (SELECT u."id" FROM "user" u WHERE u."displayName" = t."testedBy" LIMIT 1), (SELECT u."id" FROM "user" u WHERE u."displayName" = t."testedBy" LIMIT 1),
    t."testDate", t."reviewerId", t."reviewedAt", t."created_at", t."updated_at"
FROM "audit_test" t WHERE t."isDeleted" = 0;
-- Program adımlarının sonucu onay görmemişti; onaya gönderilmek üzere sürüyor sayılır. Kimlikleri aynı kaldığı için kanıtları bağlı kalır.
INSERT INTO "new_audit_test" ("id", "programId", "sira", "title", "procedure", "expectedEvidence", "assigneeId", "testResult", "conclusion", "status", "testedById", "created_at", "updated_at")
SELECT a."id", a."programId", a."sira", a."testAdimi", a."yontem", a."beklenenKanit", a."sorumluId",
    CASE a."durum" WHEN 'Tamamlandı' THEN 'Başarılı' WHEN 'Bulgu Oluştu' THEN 'Başarısız' END,
    NULLIF(TRIM(COALESCE(a."sonuc", '') || CASE WHEN COALESCE(a."notlar", '') <> '' THEN char(10) || a."notlar" ELSE '' END), ''),
    CASE WHEN a."durum" = 'Planlandı' THEN 'Planlandı' ELSE 'Devam Ediyor' END, CASE WHEN a."durum" <> 'Planlandı' THEN a."sorumluId" END, a."createdAt", a."updatedAt"
FROM "audit_program_step" a;
DROP TABLE "audit_program_step";
DROP TABLE "audit_test";
ALTER TABLE "new_audit_test" RENAME TO "audit_test";
CREATE INDEX "audit_test_programId_idx" ON "audit_test"("programId");
CREATE INDEX "audit_test_controlId_idx" ON "audit_test"("controlId");
CREATE INDEX "audit_test_assigneeId_idx" ON "audit_test"("assigneeId");
CREATE TABLE "new_review_note" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "text" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "findingId" TEXT,
    "workpaperId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "review_note_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "finding" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "review_note_workpaperId_fkey" FOREIGN KEY ("workpaperId") REFERENCES "audit_workpaper" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "review_note_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_review_note" ("authorId", "authorName", "created_at", "findingId", "id", "text", "type", "workpaperId") SELECT "authorId", "authorName", "created_at", "findingId", "id", "text", "type", "workpaperId" FROM "review_note";
DROP TABLE "review_note";
ALTER TABLE "new_review_note" RENAME TO "review_note";
CREATE INDEX "review_note_findingId_idx" ON "review_note"("findingId");
CREATE INDEX "review_note_workpaperId_idx" ON "review_note"("workpaperId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

