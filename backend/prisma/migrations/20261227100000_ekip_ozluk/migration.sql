-- Sertifikalar tek yerde: kullanıcı satırındaki liste sertifika kayıtlarına taşınır, sütun kalkar.
INSERT INTO "user_certificate" ("id", "userId", "name", "isDeleted", "created_at", "updated_at")
SELECT 'srt' || lower(hex(randomblob(11))), u."id", trim(s.value), false, u."createdAt", u."updatedAt"
FROM "user" u, json_each(CASE WHEN json_valid(u."certifications") AND json_type(u."certifications") = 'array' THEN u."certifications" ELSE json_array(u."certifications") END) s
WHERE trim(coalesce(u."certifications", '')) <> '' AND trim(coalesce(s.value, '')) <> ''
  AND NOT EXISTS (SELECT 1 FROM "user_certificate" c WHERE c."userId" = u."id" AND c."name" = trim(s.value) AND c."isDeleted" = false);
ALTER TABLE "user" DROP COLUMN "certifications";
ALTER TABLE "user" DROP COLUMN "jobDescription";
ALTER TABLE "user" ADD COLUMN "languages" TEXT;
ALTER TABLE "training_batch" ADD COLUMN "modul" TEXT NOT NULL DEFAULT 'AUDIT';
