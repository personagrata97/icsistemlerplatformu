-- Birimin ilettiği belge, yükleyen kişi birim değiştirse de birimin belgesi olarak kalır.
ALTER TABLE "evidence" ADD COLUMN "birimden" BOOLEAN NOT NULL DEFAULT false;
UPDATE "evidence" SET "birimden" = true WHERE "eldeEdilmeYontemi" = 'Birim tarafından iletildi';
-- Termini müfettiş mi verdi, birimin planından mı geldi?
ALTER TABLE "finding" ADD COLUMN "terminBirimden" BOOLEAN NOT NULL DEFAULT false;
