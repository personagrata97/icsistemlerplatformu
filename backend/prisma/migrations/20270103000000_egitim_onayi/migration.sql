-- Eğitimin talep ve katılım onayı
ALTER TABLE "user_training" ADD COLUMN "onaylayan" TEXT;
ALTER TABLE "user_training" ADD COLUMN "onayTarihi" DATETIME;
ALTER TABLE "user_training" ADD COLUMN "katilimTarihi" DATETIME;
ALTER TABLE "user_training" ADD COLUMN "kararVeren" TEXT;
ALTER TABLE "user_training" ADD COLUMN "kararTarihi" DATETIME;
ALTER TABLE "user_training" ADD COLUMN "kararNotu" TEXT;
