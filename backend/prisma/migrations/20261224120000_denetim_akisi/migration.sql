-- Gözden geçirmeyi bitiren kişi, aynı denetimi müdür olarak onaylayamaz.
ALTER TABLE "audit" ADD COLUMN "reviewedById" TEXT;

-- Aynı aşamanın eski adları tek ada indirilir.
UPDATE "audit" SET "status" = 'Müdür Onayında' WHERE "status" = 'CAE Onayı Bekliyor';
UPDATE "audit" SET "status" = 'Gözden Geçirme' WHERE "status" = 'Raporlanıyor';
UPDATE "audit" SET "status" = 'Tamamlandı' WHERE "status" IN ('Raporlandı', 'Kapalı', 'Kapatıldı', 'Mühürlendi');
UPDATE "audit" SET "status" = 'İptal' WHERE "status" = 'İptal Edildi';
UPDATE "audit" SET "previousStatus" = 'Müdür Onayında' WHERE "previousStatus" = 'CAE Onayı Bekliyor';
UPDATE "audit" SET "previousStatus" = 'Gözden Geçirme' WHERE "previousStatus" = 'Raporlanıyor';
UPDATE "audit" SET "previousStatus" = 'Tamamlandı' WHERE "previousStatus" IN ('Raporlandı', 'Kapalı', 'Kapatıldı', 'Mühürlendi');

-- Ekip tek tabloda tutulur: kişi başına tek satır, üç rol.
DELETE FROM "audit_team_member" WHERE "id" NOT IN (
    SELECT "id" FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "auditId", "userId" ORDER BY "aktif" DESC, "atanmaTarihi") AS sira FROM "audit_team_member") WHERE sira = 1
);
UPDATE "audit_team_member" SET "rol" = 'EKIP_UYESI' WHERE "rol" NOT IN ('EKIP_BASKANI', 'GOZETIM');
UPDATE "audit" SET "supervisorId" = (SELECT u."id" FROM "user" u WHERE u."displayName" = "audit"."supervisor")
    WHERE "supervisorId" IS NULL AND (SELECT count(*) FROM "user" u WHERE u."displayName" = "audit"."supervisor") = 1;
UPDATE "audit" SET "supervisorId" = (SELECT m."userId" FROM "audit_team_member" m WHERE m."auditId" = "audit"."id" AND m."rol" = 'GOZETIM' AND m."aktif" = true LIMIT 1)
    WHERE "supervisorId" IS NULL;
UPDATE "audit_team_member" SET "rol" = 'GOZETIM', "aktif" = true
    WHERE "userId" = (SELECT a."supervisorId" FROM "audit" a WHERE a."id" = "audit_team_member"."auditId");
INSERT INTO "audit_team_member" ("id", "auditId", "userId", "rol", "atanmaTarihi", "planlananGun", "gerceklesenGun", "aktif")
SELECT lower(hex(randomblob(12))), a."id", a."supervisorId", 'GOZETIM', a."created_at", 0, 0, true
FROM "audit" a WHERE a."supervisorId" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "audit_team_member" m WHERE m."auditId" = a."id" AND m."userId" = a."supervisorId");

CREATE TEMP TABLE "eski_ekip" AS
SELECT a."id" AS "auditId", a."created_at" AS "tarih", j."type" AS "tur", j."value" AS "deger",
    CASE WHEN j."type" = 'object' THEN json_extract(j."value", '$.id') ELSE j."value" END AS "kimlik"
FROM "audit" a, json_each(CASE WHEN json_valid(a."team") THEN CASE WHEN json_type(a."team") = 'array' THEN a."team" ELSE '[]' END ELSE '[]' END) j
WHERE a."team" IS NOT NULL;
INSERT INTO "audit_team_member" ("id", "auditId", "userId", "rol", "atanmaTarihi", "planlananGun", "gerceklesenGun", "aktif")
SELECT lower(hex(randomblob(12))), e."auditId", u."id", 'EKIP_UYESI', e."tarih", 0, 0, true
FROM "eski_ekip" e JOIN "user" u ON u."id" = e."kimlik"
WHERE NOT EXISTS (SELECT 1 FROM "audit_team_member" m WHERE m."auditId" = e."auditId" AND m."userId" = u."id")
GROUP BY e."auditId", u."id";
-- Metin alanında yalnızca sistemde kullanıcısı bulunmayan eski ekip adları kalır.
UPDATE "audit" SET "team" = (
    SELECT CASE WHEN count(*) = 0 THEN NULL ELSE json_group_array(CASE WHEN e."tur" = 'object' THEN json_extract(e."deger", '$.name') ELSE e."deger" END) END
    FROM "eski_ekip" e WHERE e."auditId" = "audit"."id" AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = e."kimlik")
) WHERE json_valid("team");
DROP TABLE "eski_ekip";

CREATE UNIQUE INDEX "audit_team_member_auditId_userId_key" ON "audit_team_member"("auditId", "userId");
