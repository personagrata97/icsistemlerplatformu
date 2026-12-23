-- MASAK uyum işlemleri artık ortak işlem kayıtlarında tutulur; ayrı ve korumasız tablo kaldırılır.
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "sanction_log";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_audit_log" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'update',
    "details" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "auditId" TEXT,
    "changeData" TEXT,
    "ipAddress" TEXT,
    "previousHash" TEXT,
    "hash" TEXT
);
-- Eski kayıtlar yazılış sırasına göre numaralanır; özetleri değişmediği için zincirleri doğrulanabilir kalır.
INSERT INTO "new_audit_log" ("sequence", "kind", "action", "auditId", "changeData", "date", "details", "hash", "id", "ipAddress", "previousHash", "targetId", "targetType", "user")
SELECT ROW_NUMBER() OVER (ORDER BY "id"),
    CASE
        WHEN "targetType" = 'Auth' THEN 'login'
        WHEN "action" IN ('VIEW', 'ETHICS_VIEWED', 'ETHICS_QUERY') THEN 'view'
        WHEN "action" IN ('SİLME', 'TOPLU SİLME') OR "action" LIKE '%Silindi%' OR "action" LIKE '%SILINDI%' THEN 'delete'
        WHEN "action" IN ('YENİ KAYIT', 'TOPLU KAYIT') OR "action" LIKE '%Oluştur%' OR "action" LIKE '%OLUSTUR%' OR "action" LIKE '%Ekle%' OR "action" LIKE '%EKLEN%' THEN 'create'
        ELSE 'update'
    END,
    "action", "auditId", "changeData", "date", "details", "hash", "id", "ipAddress", "previousHash", "targetId", "targetType", "user"
FROM "audit_log";
DROP TABLE "audit_log";
ALTER TABLE "new_audit_log" RENAME TO "audit_log";
CREATE UNIQUE INDEX "audit_log_sequence_key" ON "audit_log"("sequence");
CREATE INDEX "audit_log_targetType_targetId_idx" ON "audit_log"("targetType", "targetId");
CREATE INDEX "audit_log_targetType_sequence_idx" ON "audit_log"("targetType", "sequence");
CREATE INDEX "audit_log_auditId_idx" ON "audit_log"("auditId");
CREATE INDEX "audit_log_date_idx" ON "audit_log"("date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

