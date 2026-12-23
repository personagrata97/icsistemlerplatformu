-- Bulgu formunda doldurulan ama saklanmayan alanlar
ALTER TABLE "finding" ADD COLUMN "effect" TEXT;
ALTER TABLE "finding" ADD COLUMN "solutionCategory" TEXT;
ALTER TABLE "finding" ADD COLUMN "regulatoryRisk" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "finding" ADD COLUMN "tags" TEXT;
