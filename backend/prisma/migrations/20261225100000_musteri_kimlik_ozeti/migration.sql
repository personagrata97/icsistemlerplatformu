-- Kimlik numaraları şifreli saklanır; müşteri kimliğiyle ararken anahtarlı özet kullanılır.
ALTER TABLE "musteri" ADD COLUMN "kimlikOzeti" TEXT;
CREATE INDEX "musteri_kimlikOzeti_idx" ON "musteri"("kimlikOzeti");
