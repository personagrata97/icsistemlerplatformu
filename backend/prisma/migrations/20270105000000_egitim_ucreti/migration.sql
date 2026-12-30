-- Eğitimin tahmini ve ödenen ücreti
ALTER TABLE "user_training" ADD COLUMN "tahminiUcret" DECIMAL;
ALTER TABLE "user_training" ADD COLUMN "ucret" DECIMAL;
ALTER TABLE "training_batch" ADD COLUMN "tahminiUcret" DECIMAL;
ALTER TABLE "training_batch" ADD COLUMN "ucret" DECIMAL;
