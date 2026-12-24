ALTER TABLE "suspicious_transaction" ADD COLUMN "sourceKey" TEXT;
CREATE INDEX "suspicious_transaction_sourceKey_idx" ON "suspicious_transaction"("sourceKey");
