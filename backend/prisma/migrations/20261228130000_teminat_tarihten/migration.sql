-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_sozlesme" (
    "sozlesme_id" TEXT NOT NULL PRIMARY KEY,
    "musteri_id" TEXT NOT NULL,
    "toplam_tutar" DECIMAL NOT NULL,
    "vade" INTEGER NOT NULL,
    "taksit_tutari" DECIMAL NOT NULL,
    "baslangic_tarihi" DATETIME NOT NULL,
    "teslim_tarihi_planlanan" DATETIME,
    "teslim_tarihi_gerceklesen" DATETIME,
    "durum" TEXT NOT NULL,
    "gecikme_gun" INTEGER,
    "geciken_tutar" DECIMAL,
    "iptal_durumu" BOOLEAN NOT NULL DEFAULT false,
    "iptal_tarihi" DATETIME,
    "iptal_nedeni" TEXT,
    "fesihTalepTarihi" DATETIME,
    "fesihTalepEden" TEXT,
    "devirVarMi" BOOLEAN NOT NULL DEFAULT false,
    "devirTarihi" DATETIME,
    "devralanTckn" TEXT,
    "devralanAdSoyad" TEXT,
    "finansman_konusu" TEXT,
    "plan_turu" TEXT,
    "cekiliste_adi_okundu" BOOLEAN,
    "grup_no" TEXT,
    "grup_tasarruf_ay_sayisi" INTEGER,
    "finansman_vadesi" INTEGER,
    "en_dusuk_taksit" DECIMAL,
    "en_yuksek_taksit" DECIMAL,
    "organizasyon_ucreti" DECIMAL,
    "tahsisat_hakedis_tarihi" DATETIME,
    "konu_degisikligi_sayisi" INTEGER,
    "teminat_tesis_tarihi" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sozlesme_musteri_id_fkey" FOREIGN KEY ("musteri_id") REFERENCES "musteri" ("musteri_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_sozlesme" ("baslangic_tarihi", "cekiliste_adi_okundu", "created_at", "devirTarihi", "devirVarMi", "devralanAdSoyad", "devralanTckn", "durum", "en_dusuk_taksit", "en_yuksek_taksit", "fesihTalepEden", "fesihTalepTarihi", "finansman_konusu", "finansman_vadesi", "geciken_tutar", "gecikme_gun", "grup_no", "grup_tasarruf_ay_sayisi", "iptal_durumu", "iptal_nedeni", "iptal_tarihi", "konu_degisikligi_sayisi", "musteri_id", "organizasyon_ucreti", "plan_turu", "sozlesme_id", "tahsisat_hakedis_tarihi", "taksit_tutari", "teminat_tesis_tarihi", "teslim_tarihi_gerceklesen", "teslim_tarihi_planlanan", "toplam_tutar", "vade") SELECT "baslangic_tarihi", "cekiliste_adi_okundu", "created_at", "devirTarihi", "devirVarMi", "devralanAdSoyad", "devralanTckn", "durum", "en_dusuk_taksit", "en_yuksek_taksit", "fesihTalepEden", "fesihTalepTarihi", "finansman_konusu", "finansman_vadesi", "geciken_tutar", "gecikme_gun", "grup_no", "grup_tasarruf_ay_sayisi", "iptal_durumu", "iptal_nedeni", "iptal_tarihi", "konu_degisikligi_sayisi", "musteri_id", "organizasyon_ucreti", "plan_turu", "sozlesme_id", "tahsisat_hakedis_tarihi", "taksit_tutari", "teminat_tesis_tarihi", "teslim_tarihi_gerceklesen", "teslim_tarihi_planlanan", "toplam_tutar", "vade" FROM "sozlesme";
DROP TABLE "sozlesme";
ALTER TABLE "new_sozlesme" RENAME TO "sozlesme";
CREATE INDEX "sozlesme_musteri_id_idx" ON "sozlesme"("musteri_id");
CREATE INDEX "sozlesme_durum_idx" ON "sozlesme"("durum");
CREATE INDEX "sozlesme_teslim_tarihi_planlanan_idx" ON "sozlesme"("teslim_tarihi_planlanan");
CREATE INDEX "sozlesme_gecikme_gun_idx" ON "sozlesme"("gecikme_gun");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
