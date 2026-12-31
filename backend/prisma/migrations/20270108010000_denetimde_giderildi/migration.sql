-- Durumun adı kısaldı, listelerde öteki sütunlara yer kalır.
UPDATE "finding" SET "status" = 'Denetimde Giderildi' WHERE "status" = 'Denetim Esnasında Giderildi';
UPDATE "finding" SET "previousStatus" = 'Denetimde Giderildi' WHERE "previousStatus" = 'Denetim Esnasında Giderildi';
