-- Risk uyarısı ya da kontrol eksikliği için teftişin verdiği karar. Kaydın kendisi modülünde kalır, burada yalnızca karar tutulur.
CREATE TABLE "bulgu_adayi_karari" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kaynakTuru" TEXT NOT NULL,
    "kaynakId" TEXT NOT NULL,
    "karar" TEXT NOT NULL,
    "gerekce" TEXT,
    "bulguId" TEXT,
    "kararVerenId" TEXT,
    "tarih" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bulgu_adayi_karari_bulguId_fkey" FOREIGN KEY ("bulguId") REFERENCES "finding" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT "bulgu_adayi_karari_kararVerenId_fkey" FOREIGN KEY ("kararVerenId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE UNIQUE INDEX "bulgu_adayi_karari_kaynakTuru_kaynakId_key" ON "bulgu_adayi_karari"("kaynakTuru", "kaynakId");
CREATE INDEX "bulgu_adayi_karari_bulguId_idx" ON "bulgu_adayi_karari"("bulguId");
CREATE INDEX "bulgu_adayi_karari_kararVerenId_idx" ON "bulgu_adayi_karari"("kararVerenId");
