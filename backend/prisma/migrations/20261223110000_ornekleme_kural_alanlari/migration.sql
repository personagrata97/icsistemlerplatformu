-- AlterTable
ALTER TABLE "musteri" ADD COLUMN "risk_grubu_kodu" TEXT;

-- AlterTable
ALTER TABLE "sozlesme" ADD COLUMN "cekiliste_adi_okundu" BOOLEAN;
ALTER TABLE "sozlesme" ADD COLUMN "en_dusuk_taksit" DECIMAL;
ALTER TABLE "sozlesme" ADD COLUMN "en_yuksek_taksit" DECIMAL;
ALTER TABLE "sozlesme" ADD COLUMN "finansman_konusu" TEXT;
ALTER TABLE "sozlesme" ADD COLUMN "finansman_vadesi" INTEGER;
ALTER TABLE "sozlesme" ADD COLUMN "grup_no" TEXT;
ALTER TABLE "sozlesme" ADD COLUMN "grup_tasarruf_ay_sayisi" INTEGER;
ALTER TABLE "sozlesme" ADD COLUMN "konu_degisikligi_sayisi" INTEGER;
ALTER TABLE "sozlesme" ADD COLUMN "organizasyon_ucreti" DECIMAL;
ALTER TABLE "sozlesme" ADD COLUMN "plan_turu" TEXT;
ALTER TABLE "sozlesme" ADD COLUMN "tahsisat_hakedis_tarihi" DATETIME;
ALTER TABLE "sozlesme" ADD COLUMN "tasarrufta_teminat_alindi" BOOLEAN;
ALTER TABLE "sozlesme" ADD COLUMN "teminat_tesis_tarihi" DATETIME;

-- AlterTable
ALTER TABLE "audit_sample" ADD COLUMN "evrenOzeti" TEXT;
ALTER TABLE "audit_sample" ADD COLUMN "ruleId" TEXT;
ALTER TABLE "audit_sample" ADD COLUMN "secimParametreleri" TEXT;
ALTER TABLE "audit_sample" ADD COLUMN "tohum" INTEGER;

