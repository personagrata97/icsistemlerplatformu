-- CreateTable
CREATE TABLE "uyum_notu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kaynak" TEXT NOT NULL,
    "kayitId" TEXT NOT NULL,
    "islem" TEXT,
    "metin" TEXT NOT NULL,
    "yazanId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Eski gerekçeler not olarak taşınır
INSERT INTO "uyum_notu" ("id", "kaynak", "kayitId", "islem", "metin", "yazanId", "created_at")
SELECT 'eski-' || m."id", 'ESLESME', m."id", NULL, m."gerekce", (SELECT u."id" FROM "user" u WHERE u."displayName" = m."karariVeren" LIMIT 1), COALESCE(m."kararTarihi", m."created_at") FROM "sanction_match" m WHERE m."gerekce" IS NOT NULL AND trim(m."gerekce") <> '';

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_sanction_match" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "screeningId" TEXT,
    "musteriId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "skor" INTEGER NOT NULL,
    "eslesmeTuru" TEXT NOT NULL,
    "eslesenAd" TEXT,
    "durum" TEXT NOT NULL DEFAULT 'ACIK',
    "ilkDurum" TEXT NOT NULL DEFAULT 'ACIK',
    "oneri" TEXT,
    "onerenId" TEXT,
    "oneriTarihi" DATETIME,
    "kararVerenId" TEXT,
    "kararTarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sanction_match_screeningId_fkey" FOREIGN KEY ("screeningId") REFERENCES "sanction_screening" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "sanction_match_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "sanction_entity" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sanction_match_musteriId_fkey" FOREIGN KEY ("musteriId") REFERENCES "musteri" ("musteri_id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_sanction_match" ("created_at", "durum", "entityId", "eslesenAd", "eslesmeTuru", "id", "kararTarihi", "musteriId", "screeningId", "skor", "ilkDurum", "kararVerenId") SELECT m."created_at", m."durum", m."entityId", m."eslesenAd", m."eslesmeTuru", m."id", m."kararTarihi", m."musteriId", m."screeningId", m."skor", CASE WHEN m."durum" = 'INCELEMEDE' THEN 'INCELEMEDE' ELSE 'ACIK' END, (SELECT u."id" FROM "user" u WHERE u."displayName" = m."karariVeren" LIMIT 1) FROM "sanction_match" m;
DROP TABLE "sanction_match";
ALTER TABLE "new_sanction_match" RENAME TO "sanction_match";
CREATE INDEX "sanction_match_musteriId_idx" ON "sanction_match"("musteriId");
CREATE INDEX "sanction_match_entityId_idx" ON "sanction_match"("entityId");
CREATE INDEX "sanction_match_durum_idx" ON "sanction_match"("durum");
CREATE INDEX "sanction_match_created_at_idx" ON "sanction_match"("created_at");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "uyum_notu_kaynak_kayitId_idx" ON "uyum_notu"("kaynak", "kayitId");

