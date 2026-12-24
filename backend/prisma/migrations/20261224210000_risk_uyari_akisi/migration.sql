-- Risk aksiyonlarının belgeleri ortak kanıt tablosuna taşınır. Dosya adı "<uyarı>_<zaman>_<ad>" biçiminde saklanıyordu.
INSERT INTO "evidence" ("id", "kaynakTuru", "kaynakId", "dosyaId", "ad", "aciklama", "kanitTuru", "eldeEdilmeTarihi", "kaynagi", "yukleyenId",
    "dogrulandiMi", "dogrulayanId", "dogrulamaTarihi", "gecersizMi", "gecersizlikGerekcesi", "createdAt", "updatedAt")
SELECT e."id", 'RISK_AKSIYONU', e."actionId", e."dosyaId",
    CASE WHEN e."dosyaId" IS NULL OR e."dosyaId" = '' THEN e."aciklama"
         WHEN substr(e."dosyaId", 1, length(a."alertId") + 1) = a."alertId" || '_' THEN substr(e."dosyaId", length(a."alertId") + 16) ELSE e."dosyaId" END,
    e."aciklama", 'Belge', e."yuklemeTarihi", a."sorumluBirimId", e."yukleyenId",
    e."onayDurumu" = 'ONAYLANDI', CASE WHEN e."onayDurumu" = 'ONAYLANDI' THEN (SELECT u."id" FROM "user" u WHERE u."id" = e."onaylayanId") END,
    CASE WHEN e."onayDurumu" = 'ONAYLANDI' THEN e."onayTarihi" END,
    e."onayDurumu" = 'REDDEDILDI', CASE WHEN e."onayDurumu" = 'REDDEDILDI' THEN COALESCE(e."rejectionReason", 'Gerekçe yazılmamış.') END,
    e."created_at", COALESCE(e."onayTarihi", e."created_at")
FROM "risk_action_evidence" e JOIN "risk_action" a ON a."id" = e."actionId" WHERE EXISTS (SELECT 1 FROM "user" u WHERE u."id" = e."yukleyenId");
DROP TABLE "risk_action_evidence";

-- Üç göstergenin limiti eski oran ölçeğinde kalmıştı; hesaplama yüzde verdiği için limit hiç çalışmıyordu. Başka bir değere ayarlanmış limitlere dokunulmaz.
UPDATE "risk_limit" SET "esik_deger" = 120 WHERE "kpi_kodu" = 'LCR' AND "seviye" = 'YELLOW' AND "esik_deger" = 1;
UPDATE "risk_limit" SET "esik_deger" = 100 WHERE "kpi_kodu" = 'LCR' AND "seviye" = 'RED' AND "esik_deger" = 0.8;
UPDATE "risk_limit" SET "esik_deger" = 3 WHERE ("kpi_kodu" = 'NPL' AND "seviye" = 'YELLOW' AND "esik_deger" = 0.05) OR ("kpi_kodu" = 'DPD_DAGILIM' AND "seviye" = 'YELLOW' AND "esik_deger" = 0.1);
UPDATE "risk_limit" SET "esik_deger" = 5 WHERE ("kpi_kodu" = 'NPL' AND "seviye" = 'RED' AND "esik_deger" = 0.1) OR ("kpi_kodu" = 'DPD_DAGILIM' AND "seviye" = 'RED' AND "esik_deger" = 0.2);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_risk_action" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "alertId" TEXT NOT NULL,
    "aksiyonTanimi" TEXT NOT NULL,
    "sorumlu" TEXT,
    "terminTarihi" DATETIME NOT NULL,
    "durum" TEXT NOT NULL DEFAULT 'ACIK',
    "tamamlanmaTarihi" DATETIME,
    "olusturanId" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "risk_action_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "uyari" ("uyari_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "risk_action_olusturanId_fkey" FOREIGN KEY ("olusturanId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_risk_action" ("id", "alertId", "aksiyonTanimi", "terminTarihi", "durum", "tamamlanmaTarihi", "olusturanId", "created_at", "updated_at")
SELECT a."id", a."alertId", a."aksiyonTanimi", COALESCE(a."terminTarihi", a."created_at"),
    CASE WHEN a."durum" = 'Tamamlandı' THEN 'TAMAMLANDI'
         WHEN EXISTS (SELECT 1 FROM "evidence" e WHERE e."kaynakTuru" = 'RISK_AKSIYONU' AND e."kaynakId" = a."id" AND e."dogrulandiMi" = 0 AND e."gecersizMi" = 0) THEN 'KANIT_BEKLENIYOR' ELSE 'ACIK' END,
    a."tamamlanmaTarihi",
    COALESCE((SELECT u."id" FROM "user" u WHERE u."id" = a."olusturanId"), (SELECT u."id" FROM "user" u WHERE u."id" = a."sorumluId"), (SELECT u."id" FROM "user" u ORDER BY u."createdAt" LIMIT 1)),
    a."created_at", a."updated_at"
FROM "risk_action" a WHERE EXISTS (SELECT 1 FROM "uyari" u WHERE u."uyari_id" = a."alertId");
DROP TABLE "risk_action";
ALTER TABLE "new_risk_action" RENAME TO "risk_action";
CREATE INDEX "risk_action_alertId_idx" ON "risk_action"("alertId");
CREATE INDEX "risk_action_durum_terminTarihi_idx" ON "risk_action"("durum", "terminTarihi");
CREATE INDEX "risk_action_olusturanId_idx" ON "risk_action"("olusturanId");
CREATE TABLE "new_uyari" (
    "uyari_id" TEXT NOT NULL PRIMARY KEY,
    "tarih" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kpi_kodu" TEXT NOT NULL,
    "senaryo_kodu" TEXT NOT NULL,
    "esik_deger" DECIMAL NOT NULL,
    "gerceklesen_deger" DECIMAL NOT NULL,
    "risk_seviyesi" TEXT NOT NULL,
    "durum" TEXT NOT NULL,
    "mesaj" TEXT,
    "sonOlcumTarihi" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "normaleDonme" DATETIME,
    "birimId" TEXT,
    "atananId" TEXT,
    "atanmaTarihi" DATETIME,
    "iadeGerekcesi" TEXT,
    "birimYaniti" TEXT,
    "yanitGerekcesi" TEXT,
    "yanitTarihi" DATETIME,
    "kapanisGerekcesi" TEXT,
    "kapatanId" TEXT,
    "kapanisTarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "uyari_senaryo_kodu_fkey" FOREIGN KEY ("senaryo_kodu") REFERENCES "senaryo" ("senaryo_kodu") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "uyari_kpi_kodu_fkey" FOREIGN KEY ("kpi_kodu") REFERENCES "risk_kpi" ("kpi_kodu") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "uyari_atananId_fkey" FOREIGN KEY ("atananId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "uyari_kapatanId_fkey" FOREIGN KEY ("kapatanId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_uyari" ("uyari_id", "tarih", "kpi_kodu", "senaryo_kodu", "esik_deger", "gerceklesen_deger", "risk_seviyesi", "durum", "mesaj", "sonOlcumTarihi", "birimId", "atananId", "atanmaTarihi",
    "birimYaniti", "yanitGerekcesi", "yanitTarihi", "kapanisGerekcesi", "created_at")
SELECT x."uyari_id", x."tarih", x."kpi_kodu", x."senaryo_kodu", x."esik_deger", x."gerceklesen_deger", x."risk_seviyesi",
    CASE WHEN x."durum" IN ('Kapalı', 'KAPALI') THEN 'CLOSED' ELSE x."durum" END, x."mesaj", x."tarih", x."birimId",
    (SELECT u."id" FROM "user" u WHERE u."id" = x."atananId"), CASE WHEN x."birimId" IS NOT NULL THEN x."tarih" END,
    x."birimYaniti", x."yanitGerekcesi", x."yanitTarihi", x."kapanisGerekcesi", x."created_at"
FROM "uyari" x;
DROP TABLE "uyari";
ALTER TABLE "new_uyari" RENAME TO "uyari";
CREATE INDEX "uyari_kpi_kodu_senaryo_kodu_durum_idx" ON "uyari"("kpi_kodu", "senaryo_kodu", "durum");
CREATE INDEX "uyari_birimId_idx" ON "uyari"("birimId");
CREATE INDEX "uyari_atananId_idx" ON "uyari"("atananId");
CREATE INDEX "uyari_kapatanId_idx" ON "uyari"("kapatanId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

