-- Hızlı onay bağlantısı ve sabit kademe alanları kaldırıldı; hatırlatmalar bulgu_hatirlatmasi tablosunda izlenir
ALTER TABLE "audit_conciliation" DROP COLUMN "magicToken";
ALTER TABLE "finding" DROP COLUMN "escalationLevel";
ALTER TABLE "finding_action" DROP COLUMN "escalationLevel";
ALTER TABLE "finding_action" DROP COLUMN "lastEscalatedAt";
