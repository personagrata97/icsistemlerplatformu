-- Aynı adla birden çok kez açılmış ünvan ve birimler; ad artık tektir.
DELETE FROM "job_title" WHERE "id" NOT IN (SELECT MIN("id") FROM "job_title" GROUP BY "module", "name");
UPDATE "job_title" SET "name" = "name" || ' (' || "module" || ')' WHERE "id" NOT IN (SELECT MIN("id") FROM "job_title" GROUP BY "name");
UPDATE "org_unit" SET "name" = "name" || ' (' || "code" || ')' WHERE "id" NOT IN (SELECT MIN("id") FROM "org_unit" GROUP BY "name");

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_job_title" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "cadre" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_job_title" ("cadre", "createdAt", "id", "isActive", "module", "name", "updatedAt") SELECT "cadre", "createdAt", "id", "isActive", "module", "name", "updatedAt" FROM "job_title";
DROP TABLE "job_title";
ALTER TABLE "new_job_title" RENAME TO "job_title";
CREATE UNIQUE INDEX "job_title_name_key" ON "job_title"("name");
CREATE TABLE "new_org_unit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "moduller" TEXT NOT NULL DEFAULT '',
    "sorumluId" TEXT,
    "vekilId" TEXT,
    "eposta" TEXT,
    "bilgiEpostalari" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "org_unit_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "org_unit" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "org_unit_sorumluId_fkey" FOREIGN KEY ("sorumluId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "org_unit_vekilId_fkey" FOREIGN KEY ("vekilId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_org_unit" ("code", "createdAt", "id", "isActive", "name", "parentId", "sortOrder", "type", "updatedAt") SELECT "code", "createdAt", "id", "isActive", "name", "parentId", "sortOrder", "type", "updatedAt" FROM "org_unit";
DROP TABLE "org_unit";
ALTER TABLE "new_org_unit" RENAME TO "org_unit";
CREATE UNIQUE INDEX "org_unit_code_key" ON "org_unit"("code");
CREATE UNIQUE INDEX "org_unit_name_key" ON "org_unit"("name");
CREATE INDEX "org_unit_parentId_idx" ON "org_unit"("parentId");
CREATE INDEX "org_unit_sorumluId_idx" ON "org_unit"("sorumluId");
CREATE INDEX "org_unit_vekilId_idx" ON "org_unit"("vekilId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Hazır gelen birimlerin türü, modülü ve kodu
UPDATE "org_unit" SET "type" = 'Kurul' WHERE "code" = 'YK';
UPDATE "org_unit" SET "type" = 'Genel Müdür Yardımcılığı' WHERE "code" IN ('HAZINE_GMY', 'OPS_GMY');
UPDATE "org_unit" SET "type" = 'Birim' WHERE "type" = 'Departman';
UPDATE "org_unit" SET "moduller" = 'audit' WHERE "code" = 'TEFTIS';
UPDATE "org_unit" SET "moduller" = 'control' WHERE "code" = 'IC_KONTROL';
UPDATE "org_unit" SET "moduller" = 'sanction' WHERE "code" = 'UYUM_BIRIMI';
UPDATE "org_unit" SET "moduller" = 'risk' WHERE "code" = 'RISK_YONETIMI';
UPDATE "org_unit" SET "code" = CASE "code"
    WHEN 'TEFTIS' THEN 'TEFTİŞ' WHEN 'IC_KONTROL' THEN 'İÇ-KONTROL' WHEN 'UYUM_BIRIMI' THEN 'UYUM' WHEN 'RISK_YONETIMI' THEN 'RİSK'
    WHEN 'HAZINE_GMY' THEN 'HAZİNE-GMY' WHEN 'MALI_DIR' THEN 'MALİ-DİR' WHEN 'BUTCE_SRV' THEN 'BÜTÇE-SRV' WHEN 'FINANS_SRV' THEN 'FİNANS-SRV' WHEN 'TAHSISAT_SRV' THEN 'TAHSİSAT-SRV'
    WHEN 'BT_MUD' THEN 'BT-MÜD' ELSE REPLACE("code", '_', '-') END
WHERE "code" LIKE '%\_%' ESCAPE '\' OR "code" = 'TEFTIS';

-- Hazır yapıda eksik kalan birimler; yalnızca bağlanacakları birim duruyorsa eklenir.
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-ops-dir', 'OPS-DİR', 'Operasyon Direktörlüğü', 'Direktörlük', u."id", 1, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'OPS-GMY' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'OPS-DİR' OR x."name" = 'Operasyon Direktörlüğü');
UPDATE "org_unit" SET "parentId" = 'birim-ops-dir' WHERE "code" IN ('OPS-SRV', 'TAHSİSAT-SRV') AND "parentId" = (SELECT "id" FROM "org_unit" WHERE "code" = 'OPS-GMY') AND EXISTS (SELECT 1 FROM "org_unit" WHERE "id" = 'birim-ops-dir');
UPDATE "org_unit" SET "sortOrder" = 4 WHERE "code" = 'BT-MÜD' AND "sortOrder" = 3;
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-destek-srv', 'DESTEK-SRV', 'Destek Hizmetleri Servisi', 'Servis', u."id", 4, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'MALİ-DİR' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'DESTEK-SRV' OR x."name" = 'Destek Hizmetleri Servisi');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-satis-gmy', 'SATIŞ-GMY', 'Satış ve Pazarlama Genel Müdür Yardımcılığı', 'Genel Müdür Yardımcılığı', u."id", 3, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'GM' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'SATIŞ-GMY' OR x."name" = 'Satış ve Pazarlama Genel Müdür Yardımcılığı');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-satis-dir', 'SATIŞ-DİR', 'Satış ve Pazarlama Direktörlüğü', 'Direktörlük', u."id", 1, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'SATIŞ-GMY' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'SATIŞ-DİR' OR x."name" = 'Satış ve Pazarlama Direktörlüğü');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-satis-mud', 'SATIŞ-MÜD', 'Satış ve Pazarlama Müdürlüğü', 'Müdürlük', u."id", 1, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'SATIŞ-DİR' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'SATIŞ-MÜD' OR x."name" = 'Satış ve Pazarlama Müdürlüğü');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-subeler', 'ŞUBELER', 'Şubeler', 'Birim', u."id", 1, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'SATIŞ-MÜD' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'ŞUBELER' OR x."name" = 'Şubeler');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-satis-srv', 'SATIŞ-SRV', 'Satış Servisi', 'Servis', u."id", 2, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'SATIŞ-MÜD' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'SATIŞ-SRV' OR x."name" = 'Satış Servisi');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-crm-srv', 'CRM-SRV', 'CRM ve Performans Servisi', 'Servis', u."id", 3, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'SATIŞ-MÜD' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'CRM-SRV' OR x."name" = 'CRM ve Performans Servisi');
INSERT INTO "org_unit" ("id", "code", "name", "type", "parentId", "sortOrder", "updatedAt")
SELECT 'birim-ic-kontrol', 'İÇ-KONTROL-BRM', 'İç Kontrol Birimi', 'Birim', u."id", 0, CURRENT_TIMESTAMP FROM "org_unit" u
WHERE u."code" = 'İÇ-KONTROL' AND NOT EXISTS (SELECT 1 FROM "org_unit" x WHERE x."code" = 'İÇ-KONTROL-BRM' OR x."name" = 'İç Kontrol Birimi');
