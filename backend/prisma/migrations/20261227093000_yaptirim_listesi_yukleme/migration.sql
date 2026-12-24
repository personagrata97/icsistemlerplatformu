-- AlterTable
ALTER TABLE "sanction_match" ADD COLUMN "eslesenAd" TEXT;

-- CreateTable
CREATE TABLE "sanction_list_update" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "listId" TEXT NOT NULL,
    "dosyaAdi" TEXT NOT NULL,
    "dosyaOzeti" TEXT NOT NULL,
    "yayinTarihi" DATETIME,
    "kayitSayisi" INTEGER NOT NULL,
    "eklenen" INTEGER NOT NULL,
    "cikan" INTEGER NOT NULL,
    "degisen" INTEGER NOT NULL,
    "yukleyen" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sanction_list_update_listId_fkey" FOREIGN KEY ("listId") REFERENCES "sanction_list" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_sanction_entity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "listId" TEXT NOT NULL,
    "kaynakNo" TEXT NOT NULL,
    "tur" TEXT NOT NULL DEFAULT 'GERCEK',
    "adSoyad" TEXT NOT NULL,
    "normalizedAd" TEXT NOT NULL,
    "takmaAdlar" TEXT,
    "dogumTarihleri" TEXT,
    "kimlikler" TEXT,
    "uyruk" TEXT,
    "listeyeGirisTarihi" DATETIME,
    "kararNo" TEXT,
    "aciklama" TEXT,
    "ekleyen" TEXT,
    "ozet" TEXT,
    "kimlikDegisimi" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cikarilmaTarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sanction_entity_listId_fkey" FOREIGN KEY ("listId") REFERENCES "sanction_list" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_sanction_entity" ("aciklama", "adSoyad", "created_at", "id", "kararNo", "kaynakNo", "kimlikDegisimi", "kimlikler", "listId", "listeyeGirisTarihi", "normalizedAd", "tur", "uyruk")
SELECT "aciklama", "adSoyad", "created_at", "id", "kararNo", "id", "created_at", CASE WHEN COALESCE("kimlikNo", "pasaportNo") IS NOT NULL THEN json_array(COALESCE("kimlikNo", "pasaportNo")) END, "listId", "listeyeGirisTarihi", "normalizedAd", "tur", "uyruk" FROM "sanction_entity";
DROP TABLE "sanction_entity";
ALTER TABLE "new_sanction_entity" RENAME TO "sanction_entity";
CREATE INDEX "sanction_entity_listId_cikarilmaTarihi_idx" ON "sanction_entity"("listId", "cikarilmaTarihi");
CREATE UNIQUE INDEX "sanction_entity_listId_kaynakNo_key" ON "sanction_entity"("listId", "kaynakNo");
CREATE TABLE "new_sanction_list" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "kaynakUrl" TEXT,
    "sonGuncelleme" DATETIME,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_sanction_list" ("ad", "aktif", "created_at", "id", "kaynakUrl", "kod", "sonGuncelleme") SELECT "ad", "aktif", "created_at", "id", "kaynakUrl", "kod", "sonGuncelleme" FROM "sanction_list";
DROP TABLE "sanction_list";
ALTER TABLE "new_sanction_list" RENAME TO "sanction_list";
CREATE UNIQUE INDEX "sanction_list_kod_key" ON "sanction_list"("kod");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "sanction_list_update_listId_created_at_idx" ON "sanction_list_update"("listId", "created_at");


-- Resmî listeler dosyasından yüklenene kadar güncel sayılmaz
UPDATE "sanction_list" SET "sonGuncelleme" = NULL WHERE "kod" <> 'INTERNAL_BLACK_LIST';
