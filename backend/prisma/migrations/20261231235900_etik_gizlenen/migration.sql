-- Bildirimde adı geçen yetkili o bildirimi göremez.
CREATE TABLE "etik_gizlenen" (
    "reportId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kaynak" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("reportId", "userId"),
    CONSTRAINT "etik_gizlenen_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ethics_report" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "etik_gizlenen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "etik_gizlenen_userId_idx" ON "etik_gizlenen"("userId");

-- Bildirimin kuruma ulaştığı tarih. Elle kaydedilen bildirim daha önce gelmiş olabilir, süre bu tarihten sayılır.
ALTER TABLE "ethics_report" ADD COLUMN "gelisTarihi" DATETIME;
-- Çıkar çatışması beyanından önce inceleyiciye gösterilen adlar (şifreli)
ALTER TABLE "ethics_report" ADD COLUMN "adiGecenler" TEXT;
