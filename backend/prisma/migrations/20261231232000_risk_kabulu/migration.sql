-- Birimin risk kabulü talebi: Risk Yönetimi görüş verir, birimin bağlı olduğu en üst yönetici onaylar.
CREATE TABLE "risk_kabulu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kaynak" TEXT NOT NULL,
    "kayitId" TEXT NOT NULL,
    "kayitNo" TEXT,
    "konu" TEXT NOT NULL,
    "seviye" TEXT NOT NULL,
    "birim" TEXT NOT NULL,
    "durum" TEXT NOT NULL,
    "gerekce" TEXT NOT NULL,
    "onlem" TEXT NOT NULL,
    "bitisTarihi" DATETIME NOT NULL,
    "isteyenId" TEXT NOT NULL,
    "gorus" TEXT,
    "gorusMetni" TEXT,
    "gorusVerenId" TEXT,
    "gorusTarihi" DATETIME,
    "onayBirimi" TEXT,
    "onaylar" TEXT NOT NULL DEFAULT '[]',
    "sonucNotu" TEXT,
    "sonucTarihi" DATETIME,
    "sonHatirlatma" INTEGER,
    "asamaTarihi" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "risk_kabulu_isteyenId_fkey" FOREIGN KEY ("isteyenId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "risk_kabulu_gorusVerenId_fkey" FOREIGN KEY ("gorusVerenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "risk_kabulu_kaynak_kayitId_idx" ON "risk_kabulu"("kaynak", "kayitId");
CREATE INDEX "risk_kabulu_durum_idx" ON "risk_kabulu"("durum");
CREATE INDEX "risk_kabulu_birim_idx" ON "risk_kabulu"("birim");
CREATE INDEX "risk_kabulu_onayBirimi_idx" ON "risk_kabulu"("onayBirimi");

-- Onaylayacak yönetici birim türünden bulunur.
UPDATE "liste_secenegi" SET "ozellik" = 'GMY' WHERE "liste" = 'BIRIM_TURU' AND "ad" = 'Genel Müdür Yardımcılığı' AND "ozellik" IS NULL;
UPDATE "liste_secenegi" SET "ozellik" = 'GM' WHERE "liste" = 'BIRIM_TURU' AND "ad" = 'Genel Müdürlük' AND "ozellik" IS NULL;
UPDATE "liste_secenegi" SET "ozellik" = 'KURUL' WHERE "liste" = 'BIRIM_TURU' AND "ad" = 'Kurul' AND "ozellik" IS NULL;
