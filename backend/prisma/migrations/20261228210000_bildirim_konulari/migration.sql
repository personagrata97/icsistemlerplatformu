-- Eski bildirimlerin konu adları bugünkü yazımla birleştirilir.
UPDATE "notification" SET "category" = 'Bulgu' WHERE "category" = 'BULGU';
UPDATE "notification" SET "category" = 'Denetim' WHERE "category" IN ('DENETİM', 'Denetim Akışı', 'Görevlendirme');
UPDATE "notification" SET "category" = 'Etik' WHERE "category" = 'ETİK';
UPDATE "notification" SET "category" = 'Bağımsızlık' WHERE "category" = 'BAĞIMSIZLIK';
UPDATE "notification" SET "category" = CASE "module" WHEN 'control' THEN 'İç Kontrol' WHEN 'risk' THEN 'Risk' WHEN 'sanction' THEN 'MASAK Uyum' WHEN 'settings' THEN 'Ayarlar' ELSE 'Genel' END WHERE "category" IN ('SİSTEM', 'UYARI');
