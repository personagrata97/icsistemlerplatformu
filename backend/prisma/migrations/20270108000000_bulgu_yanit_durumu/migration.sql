-- Birimden yeniden yanıt beklenen bulgu "Tebliğ Edildi" durumundadır. "Revizyon Gerekli" yalnızca müfettişin düzelteceği bulgudur.
UPDATE "finding" SET "status" = 'Tebliğ Edildi' WHERE "status" = 'Revizyon Gerekli' AND "notificationDate" IS NOT NULL;
