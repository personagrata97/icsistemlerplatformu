-- İzin talebinin açıldığı modül, kararı veren ve kararın tarihi
ALTER TABLE "user_leave" ADD COLUMN "modul" TEXT;
ALTER TABLE "user_leave" ADD COLUMN "kararVeren" TEXT;
ALTER TABLE "user_leave" ADD COLUMN "kararTarihi" DATETIME;
