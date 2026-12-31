-- Eski uyarı metinlerindeki noktalı virgül yeni yazımla aynı olur.
UPDATE "uyari" SET "mesaj" = REPLACE("mesaj", ' oldu; ', ' oldu, ') WHERE "mesaj" LIKE '% oldu; %';
