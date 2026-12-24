-- Yetkinlik puanı, kişinin profiline yazdığı becerilerle aynı alanda tutuluyordu; her değerlendirme gerekçesiyle ayrı kayıt olur.
CREATE TABLE "yetkinlik_puani" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "modul" TEXT NOT NULL,
    "alan" TEXT NOT NULL,
    "puan" INTEGER NOT NULL,
    "gerekce" TEXT NOT NULL,
    "degerlendirenId" TEXT,
    "tarih" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "yetkinlik_puani_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "yetkinlik_puani_degerlendirenId_fkey" FOREIGN KEY ("degerlendirenId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE INDEX "yetkinlik_puani_modul_userId_tarih_idx" ON "yetkinlik_puani"("modul", "userId", "tarih");
