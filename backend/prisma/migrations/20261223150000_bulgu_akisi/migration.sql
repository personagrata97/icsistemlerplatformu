-- Bulguyu hazırlayanlar kimlikle tutulur; onaylayanın farklı kişi olması bunlarla denetlenir.
ALTER TABLE "finding" ADD COLUMN "createdById" TEXT;
ALTER TABLE "finding" ADD COLUMN "lastEditedById" TEXT;
-- Silme talebi reddedilince kayıt eski durumuna döner; talebi açan kişi kendi talebini onaylayamaz.
ALTER TABLE "finding" ADD COLUMN "previousStatus" TEXT;
ALTER TABLE "finding" ADD COLUMN "deletionRequestedById" TEXT;
ALTER TABLE "finding" ADD COLUMN "resolvedDuringAudit" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "audit" ADD COLUMN "previousStatus" TEXT;
ALTER TABLE "audit" ADD COLUMN "deletionRequestedById" TEXT;

-- Onay adımları işlem kayıtlarında ve bulgunun geçmişinde tutulur; bu tablo hiçbir ekranda okunmuyordu.
DROP TABLE "finding_approval_log";

-- Aynı aşamanın eski adları tek ada indirilir.
UPDATE "finding" SET "resolvedDuringAudit" = true WHERE "status" = 'Denetim Esnasında Giderildi';
UPDATE "finding" SET "status" = 'Taslak' WHERE "status" IN ('TASLAK', 'Mutabakat Bekliyor');
UPDATE "finding" SET "status" = 'Gözetim Onayında' WHERE "status" IN ('Gözden Geçirme Bekliyor', 'Gözetim Bekliyor', 'İnceleme Bekliyor');
UPDATE "finding" SET "status" = 'Müdür Onayında' WHERE "status" = 'Onay Bekliyor';
UPDATE "finding" SET "status" = 'Revizyon Gerekli' WHERE "status" IN ('Revize İste', 'İade');
UPDATE "finding" SET "status" = 'Tebliğe Hazır' WHERE "status" = 'Onaylandı';
UPDATE "finding" SET "status" = 'Birim Yanıtladı' WHERE "status" = 'Mutabık Değil';
UPDATE "finding" SET "status" = 'Tarihi Geçmiş' WHERE "status" = 'Süresi Geçti';
UPDATE "finding" SET "status" = 'Tamamlandı' WHERE "status" IN ('Kapalı', 'Kapatıldı', 'Kapalı (Mutabık Değil)');
UPDATE "finding" SET "status" = 'Takip Ediliyor' WHERE "status" IN ('Açık', 'Devam Ediyor', 'Aksiyon Bekleniyor') AND "responseDate" IS NOT NULL;
UPDATE "finding" SET "status" = 'Tebliğ Edildi' WHERE "status" IN ('Açık', 'Devam Ediyor', 'Aksiyon Bekleniyor') AND "notificationDate" IS NOT NULL;
UPDATE "finding" SET "status" = 'Tebliğe Hazır' WHERE "status" IN ('Açık', 'Devam Ediyor', 'Aksiyon Bekleniyor');

-- Çalışma programında da hazırlayan ile onaylayan kimlikle ayrılır.
ALTER TABLE "audit_program" ADD COLUMN "createdById" TEXT;
ALTER TABLE "audit_program" ADD COLUMN "submittedById" TEXT;
