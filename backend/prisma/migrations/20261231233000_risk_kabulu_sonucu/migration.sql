-- Talebi sonuçlandıran kişi (ad ve ünvan, o günkü haliyle)
ALTER TABLE "risk_kabulu" ADD COLUMN "sonucVeren" TEXT;
ALTER TABLE "risk_kabulu" ADD COLUMN "sonucVerenUnvan" TEXT;
