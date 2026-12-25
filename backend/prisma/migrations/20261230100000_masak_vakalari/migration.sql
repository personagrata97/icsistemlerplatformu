-- CreateTable
CREATE TABLE "masak_vaka" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "no" TEXT NOT NULL,
    "konu" TEXT NOT NULL,
    "musteriId" TEXT,
    "durum" TEXT NOT NULL DEFAULT 'INCELEMEDE',
    "supheTarihi" DATETIME,
    "sorumluId" TEXT,
    "tipler" TEXT,
    "oneri" TEXT,
    "onerenId" TEXT,
    "oneriTarihi" DATETIME,
    "karar" TEXT,
    "kararVerenId" TEXT,
    "kararTarihi" DATETIME,
    "ilkVakaId" TEXT,
    "dosya" TEXT,
    "erteleme" BOOLEAN NOT NULL DEFAULT false,
    "hazirlayanId" TEXT,
    "hazirTarihi" DATETIME,
    "bildirimTarihi" DATETIME,
    "bildirimNo" TEXT,
    "bildirenId" TEXT,
    "alindi" TEXT,
    "alindiAdi" TEXT,
    "belge" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "masak_uyari" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vakaId" TEXT NOT NULL,
    "kaynak" TEXT NOT NULL,
    "senaryo" TEXT,
    "kaynakAnahtari" TEXT NOT NULL,
    "aciklama" TEXT NOT NULL,
    "tutar" DECIMAL,
    "islemTarihi" DATETIME,
    "olusturanId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "masak_uyari_vakaId_fkey" FOREIGN KEY ("vakaId") REFERENCES "masak_vaka" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "masak_not" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vakaId" TEXT NOT NULL,
    "islem" TEXT,
    "metin" TEXT NOT NULL,
    "yazanId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "masak_not_vakaId_fkey" FOREIGN KEY ("vakaId") REFERENCES "masak_vaka" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "masak_vaka_no_key" ON "masak_vaka"("no");

-- CreateIndex
CREATE INDEX "masak_vaka_musteriId_idx" ON "masak_vaka"("musteriId");

-- CreateIndex
CREATE INDEX "masak_vaka_durum_idx" ON "masak_vaka"("durum");

-- CreateIndex
CREATE INDEX "masak_vaka_ilkVakaId_idx" ON "masak_vaka"("ilkVakaId");

-- CreateIndex
CREATE UNIQUE INDEX "masak_uyari_kaynakAnahtari_key" ON "masak_uyari"("kaynakAnahtari");

-- CreateIndex
CREATE INDEX "masak_uyari_vakaId_idx" ON "masak_uyari"("vakaId");

-- CreateIndex
CREATE INDEX "masak_not_vakaId_idx" ON "masak_not"("vakaId");


-- Eski kayıtlar vakaya ve uyarısına dönüşür; takip kodu vaka numarası olarak kalır.
INSERT INTO "masak_vaka" ("id", "no", "konu", "musteriId", "durum", "karar", "created_at", "updated_at")
SELECT "id", "trackingCode", "customerName", "customerId",
    CASE "status" WHEN 'MASAK_Bildirildi' THEN 'BILDIRILDI' WHEN 'Kapatildi_Suphesiz' THEN 'KAPANDI' ELSE 'INCELEMEDE' END,
    CASE "status" WHEN 'MASAK_Bildirildi' THEN 'BILDIRILSIN' WHEN 'Kapatildi_Suphesiz' THEN 'BILDIRILMESIN' END,
    "created_at", "updated_at"
FROM "suspicious_transaction";
INSERT INTO "masak_uyari" ("id", "vakaId", "kaynak", "senaryo", "kaynakAnahtari", "aciklama", "tutar", "created_at")
SELECT 'u-' || "id", "id", 'SENARYO',
    CASE WHEN "sourceKey" LIKE 'DEVIR-%' THEN 'ERKEN_DEVIR' WHEN "transactionType" = 'ERKEN_CAYMA_DEVIR' THEN 'ERKEN_FESIH' WHEN "transactionType" = 'SMURFING_PARCALAMA' THEN 'PARCALI_ODEME'
        WHEN "transactionType" = 'UCUNCU_SAHIS_IBAN' THEN 'UCUNCU_KISI' WHEN "transactionType" = 'YUKSEK_RISK_UYRUK_PEP' THEN 'COKLU_SOZLESME' ELSE 'YUKSEK_TUTAR' END,
    'ESKI-' || "id", "description", "amount", "created_at"
FROM "suspicious_transaction";
UPDATE "masak_uyari" SET "kaynakAnahtari" = (SELECT MIN("sourceKey") FROM "suspicious_transaction" WHERE 'u-' || "id" = "masak_uyari"."id")
WHERE "id" IN (SELECT 'u-' || MIN("id") FROM "suspicious_transaction" WHERE "sourceKey" IS NOT NULL GROUP BY "sourceKey");
DROP TABLE "suspicious_transaction";
