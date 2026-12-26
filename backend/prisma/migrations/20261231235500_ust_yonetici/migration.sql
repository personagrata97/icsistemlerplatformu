-- Onaylayan üst yönetici birimin türünden değil organizasyondaki yerinden bulunur
UPDATE "liste_secenegi" SET "ozellik" = NULL WHERE "liste" = 'BIRIM_TURU' AND "ozellik" = 'GMY';
