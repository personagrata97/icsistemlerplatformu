-- CreateTable
CREATE TABLE "signed_document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kaynak" TEXT NOT NULL,
    "kaynakId" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "icerik" TEXT NOT NULL,
    "ozet" TEXT NOT NULL,
    "yontem" TEXT NOT NULL,
    "durum" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "document_signature" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "belgeId" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "sira" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT,
    "yetki" TEXT,
    "ad" TEXT,
    "unvan" TEXT NOT NULL,
    "imzaTarihi" DATETIME,
    "cikarmaGerekcesi" TEXT,
    CONSTRAINT "document_signature_belgeId_fkey" FOREIGN KEY ("belgeId") REFERENCES "signed_document" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_generated_report" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "reportNo" TEXT,
    "title" TEXT NOT NULL,
    "period" TEXT,
    "summary" TEXT,
    "filePath" TEXT,
    "wordFilePath" TEXT,
    "generatedById" TEXT,
    "generatedBy" TEXT NOT NULL,
    "generatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" DATETIME,
    "deletedBy" TEXT
);
INSERT INTO "new_generated_report" ("deletedAt", "deletedBy", "filePath", "generatedAt", "generatedBy", "generatedById", "id", "isDeleted", "period", "reportNo", "summary", "title", "type", "wordFilePath") SELECT "deletedAt", "deletedBy", "filePath", "generatedAt", "generatedBy", "generatedById", "id", "isDeleted", "period", "reportNo", "summary", "title", "type", "wordFilePath" FROM "generated_report";
DROP TABLE "generated_report";
ALTER TABLE "new_generated_report" RENAME TO "generated_report";
CREATE INDEX "generated_report_generatedById_idx" ON "generated_report"("generatedById");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "signed_document_kaynak_kaynakId_idx" ON "signed_document"("kaynak", "kaynakId");

-- CreateIndex
CREATE INDEX "signed_document_durum_idx" ON "signed_document"("durum");

-- CreateIndex
CREATE INDEX "document_signature_belgeId_idx" ON "document_signature"("belgeId");

-- CreateIndex
CREATE INDEX "document_signature_userId_idx" ON "document_signature"("userId");

