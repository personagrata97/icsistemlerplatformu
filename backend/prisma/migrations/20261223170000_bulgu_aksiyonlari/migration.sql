-- Bulgu aksiyonları audit_follow_up ve finding_action, aksiyon belgeleri action_evidence ve evidence tablolarında ayrı ayrı tutuluyordu.
-- Aksiyonlar finding_action, belgeler evidence tablosunda birleştirilir.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_finding_action" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "findingId" TEXT NOT NULL,
    "aksiyonTanimi" TEXT NOT NULL,
    "sorumlu" TEXT,
    "terminTarihi" DATETIME NOT NULL,
    "durum" TEXT NOT NULL DEFAULT 'ACIK',
    "tamamlanmaTarihi" DATETIME,
    "olusturanId" TEXT NOT NULL,
    "notlar" TEXT,
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "lastEscalatedAt" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "finding_action_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "finding" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finding_action_olusturanId_fkey" FOREIGN KEY ("olusturanId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_finding_action" ("id", "findingId", "aksiyonTanimi", "sorumlu", "terminTarihi", "durum", "tamamlanmaTarihi", "olusturanId", "notlar", "escalationLevel", "lastEscalatedAt", "created_at", "updated_at")
SELECT a."id", a."findingId", a."aksiyonTanimi",
    -- Bildirilen kişi sistemde bulunamadığında kaydı giren müfettiş sorumlu yazılıyordu; birimin yazdığı ad esas alınır.
    COALESCE((SELECT t."assignee" FROM "audit_follow_up" t WHERE t."id" = a."id" OR (t."findingId" = a."findingId" AND t."action" = a."aksiyonTanimi") LIMIT 1),
        (SELECT u."displayName" FROM "user" u WHERE u."id" = a."sorumluId" AND a."sorumluId" <> a."olusturanId")),
    a."terminTarihi", CASE a."durum" WHEN 'DEVAM_EDIYOR' THEN 'ACIK' ELSE a."durum" END, a."tamamlanmaTarihi", a."olusturanId", a."notlar",
    COALESCE((SELECT t."escalationLevel" FROM "audit_follow_up" t WHERE t."id" = a."id" OR (t."findingId" = a."findingId" AND t."action" = a."aksiyonTanimi") LIMIT 1), 0),
    (SELECT t."lastEscalatedAt" FROM "audit_follow_up" t WHERE t."id" = a."id" OR (t."findingId" = a."findingId" AND t."action" = a."aksiyonTanimi") LIMIT 1),
    a."created_at", a."updated_at"
FROM "finding_action" a;

INSERT INTO "new_finding_action" ("id", "findingId", "aksiyonTanimi", "sorumlu", "terminTarihi", "durum", "tamamlanmaTarihi", "olusturanId", "notlar", "escalationLevel", "lastEscalatedAt", "created_at", "updated_at")
SELECT t."id", t."findingId", t."action", t."assignee",
    COALESCE(CAST(strftime('%s', t."deadline") AS INTEGER) * 1000, f."dueDate", t."created_at"),
    CASE WHEN t."status" IN ('Kapalı', 'Tamamlandı') THEN 'TAMAMLANDI' WHEN t."status" = 'İptal' THEN 'KAPATILDI' ELSE 'ACIK' END,
    CASE WHEN t."status" IN ('Kapalı', 'Tamamlandı', 'İptal') THEN t."updated_at" END,
    COALESCE((SELECT c."itirazEdenId" FROM "finding_objection" c WHERE c."findingId" = f."id" LIMIT 1), f."createdById", f."submittedById", f."assignedUserId", (SELECT u."id" FROM "user" u ORDER BY u."createdAt" LIMIT 1)),
    t."notes", t."escalationLevel", t."lastEscalatedAt", t."created_at", t."updated_at"
FROM "audit_follow_up" t JOIN "finding" f ON f."id" = t."findingId"
WHERE NOT EXISTS (SELECT 1 FROM "finding_action" a WHERE a."id" = t."id" OR (a."findingId" = t."findingId" AND a."aksiyonTanimi" = t."action"));

INSERT INTO "evidence" ("id", "kaynakTuru", "kaynakId", "dosyaId", "ad", "aciklama", "kanitTuru", "eldeEdilmeTarihi", "yukleyenId", "dogrulandiMi", "dogrulayanId", "dogrulamaTarihi", "gecersizMi", "gecersizlikGerekcesi", "createdAt", "updatedAt")
SELECT e."id", 'AKSIYON', e."aksiyonId", e."dosyaYolu", e."dosyaAdi", e."aciklama", 'Belge', e."yuklemeTarihi", e."yukleyenId",
    e."onayDurumu" = 'ONAYLANDI', CASE WHEN e."onayDurumu" = 'ONAYLANDI' THEN e."onaylayanId" END, CASE WHEN e."onayDurumu" = 'ONAYLANDI' THEN e."onayTarihi" END,
    e."onayDurumu" = 'REDDEDILDI', e."redGerekce", e."created_at", COALESCE(e."onayTarihi", e."created_at")
FROM "action_evidence" e;

DROP TABLE "action_evidence";
DROP TABLE "audit_follow_up";
DROP TABLE "finding_action";
ALTER TABLE "new_finding_action" RENAME TO "finding_action";
CREATE INDEX "finding_action_findingId_idx" ON "finding_action"("findingId");
CREATE INDEX "finding_action_durum_terminTarihi_idx" ON "finding_action"("durum", "terminTarihi");

-- Süre uzatma talebi bulgu için açılır; hiç yazılmayan alan kaldırılır.
ALTER TABLE "extension_request" DROP COLUMN "followUpId";

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
