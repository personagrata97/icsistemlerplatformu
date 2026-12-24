-- Bilanço, sistem parametresi içinde JSON olarak saklanıyordu; kendi tablosuna taşınır.
CREATE TABLE "risk_bilanco" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "donemTarihi" DATETIME NOT NULL,
    "odenmisSermaye" DECIMAL NOT NULL,
    "yedekAkceler" DECIMAL NOT NULL DEFAULT 0,
    "gecmisYilKarZarar" DECIMAL NOT NULL DEFAULT 0,
    "donemNetKarZarar" DECIMAL NOT NULL DEFAULT 0,
    "sermayeBenzeriKrediler" DECIMAL NOT NULL DEFAULT 0,
    "indirimKalemleri" DECIMAL NOT NULL DEFAULT 0,
    "tasarrufFonHavuzu" DECIMAL,
    "disMaliYukumluluk" DECIMAL,
    "kaydedenId" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "risk_bilanco_kaydedenId_fkey" FOREIGN KEY ("kaydedenId") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "risk_bilanco_donemTarihi_key" ON "risk_bilanco"("donemTarihi");
CREATE INDEX "risk_bilanco_kaydedenId_idx" ON "risk_bilanco"("kaydedenId");
INSERT OR IGNORE INTO "risk_bilanco" ("id", "donemTarihi", "odenmisSermaye", "yedekAkceler", "gecmisYilKarZarar", "donemNetKarZarar", "sermayeBenzeriKrediler", "indirimKalemleri",
    "tasarrufFonHavuzu", "disMaliYukumluluk", "kaydedenId", "updated_at")
SELECT lower(hex(randomblob(12))), CAST(strftime('%s', json_extract(k.value, '$.donemTarihi')) AS INTEGER) * 1000, json_extract(k.value, '$.odenmisSermaye'),
    COALESCE(json_extract(k.value, '$.yedekAkceler'), 0), COALESCE(json_extract(k.value, '$.gecmisYilKarZarar'), 0), COALESCE(json_extract(k.value, '$.donemNetKarZarar'), 0),
    COALESCE(json_extract(k.value, '$.sermayeBenzeriKrediler'), 0), COALESCE(json_extract(k.value, '$.indirimKalemleri'), 0),
    NULLIF(json_extract(k.value, '$.tasarrufFonHavuzu'), 0), json_extract(k.value, '$.bankaVeDisMaliYukumluluk'),
    (SELECT u."id" FROM "user" u WHERE u."displayName" = json_extract(k.value, '$.guncelleyen') LIMIT 1), CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM "AuditParameter" p, json_each(p."value") k
WHERE p."code" = 'RISK_BILANCO_OZKAYNAK_GECMISI' AND json_valid(p."value") AND strftime('%s', json_extract(k.value, '$.donemTarihi')) IS NOT NULL;
DELETE FROM "AuditParameter" WHERE "code" IN ('RISK_BILANCO_OZKAYNAK_GECMISI', 'RISK_BILANCO_OZKAYNAK_SNAPSHOT');

-- Stres sonuçları her senaryo için günlük özette tutulur; ayrı tablo her ekran açılışında yeni satır yazıyordu.
DROP TABLE "likidite_stres_sonucu";

-- "Gecikme Dağılımı (90+ Gün Oranı)" ile "Takipteki Sözleşme Oranı" aynı ölçüdür; tek göstergede birleştirilir, gecikme grupları onun ayrıntısında yer alır.
UPDATE "uyari" SET "kapanisGerekcesi" = COALESCE("kapanisGerekcesi", 'Gösterge, Takipteki Alacak Oranı ile birleştirildi.'), "durum" = 'ARCHIVED',
    "normaleDonme" = COALESCE("normaleDonme", CAST(strftime('%s', 'now') AS INTEGER) * 1000)
WHERE "kpi_kodu" = 'DPD_DAGILIM' AND "durum" NOT IN ('CLOSED', 'ARCHIVED');
UPDATE "uyari" SET "kpi_kodu" = 'NPL' WHERE "kpi_kodu" = 'DPD_DAGILIM' AND EXISTS (SELECT 1 FROM "risk_kpi" WHERE "kpi_kodu" = 'NPL');
DELETE FROM "gunluk_risk_ozet" WHERE "kpi_kodu" = 'DPD_DAGILIM';
DELETE FROM "risk_limit" WHERE "kpi_kodu" = 'DPD_DAGILIM';
DELETE FROM "risk_kpi" WHERE "kpi_kodu" = 'DPD_DAGILIM' AND NOT EXISTS (SELECT 1 FROM "uyari" WHERE "kpi_kodu" = 'DPD_DAGILIM');

-- Hedef aralığı satırları hiçbir hesapta kullanılmaz; seviye yalnızca erken uyarı ve kritik eşiklerden çıkar.
DELETE FROM "risk_limit" WHERE "seviye" NOT IN ('YELLOW', 'RED');
-- Likidite yeterlilik oranındaki %200 erken uyarı eşiği kodda sabitti; limit tablosuna alınır.
INSERT INTO "risk_limit" ("id", "kpi_kodu", "esik_deger", "karsilastirma", "seviye")
SELECT lower(hex(randomblob(12))), 'LCR', 200, 'LT', 'YELLOW' WHERE EXISTS (SELECT 1 FROM "risk_limit" WHERE "kpi_kodu" = 'LCR')
    AND NOT EXISTS (SELECT 1 FROM "risk_limit" WHERE "kpi_kodu" = 'LCR' AND "esik_deger" = 200);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_senaryo" (
    "senaryo_kodu" TEXT NOT NULL PRIMARY KEY,
    "ad" TEXT NOT NULL,
    "iptalArtisi" REAL NOT NULL DEFAULT 0,
    "gecikmeArtisi" REAL NOT NULL DEFAULT 0,
    "teslimatArtisi" REAL NOT NULL DEFAULT 0,
    "likiditeDususu" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- "likidite_artis" anahtarını hesaplama okumuyordu; artış, eksi düşüş olarak taşınır.
INSERT INTO "new_senaryo" ("senaryo_kodu", "ad", "iptalArtisi", "gecikmeArtisi", "teslimatArtisi", "likiditeDususu", "created_at")
SELECT "senaryo_kodu", "ad", COALESCE(json_extract("parametreler", '$.iptal_artis'), 0), COALESCE(json_extract("parametreler", '$.gecikme_artis'), 0),
    COALESCE(json_extract("parametreler", '$.teslimat_artis'), 0),
    COALESCE(json_extract("parametreler", '$.likidite_dusus'), -json_extract("parametreler", '$.likidite_artis'), 0), "created_at"
FROM "senaryo";
DROP TABLE "senaryo";
ALTER TABLE "new_senaryo" RENAME TO "senaryo";
CREATE UNIQUE INDEX "senaryo_ad_key" ON "senaryo"("ad");
CREATE TABLE "new_gunluk_risk_ozet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tarih" DATETIME NOT NULL,
    "senaryo_kodu" TEXT NOT NULL,
    "kpi_kodu" TEXT NOT NULL,
    "deger" DECIMAL,
    "risk_seviyesi" TEXT,
    "veri_notu" TEXT,
    "detay" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "gunluk_risk_ozet_kpi_kodu_fkey" FOREIGN KEY ("kpi_kodu") REFERENCES "risk_kpi" ("kpi_kodu") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "gunluk_risk_ozet_senaryo_kodu_fkey" FOREIGN KEY ("senaryo_kodu") REFERENCES "senaryo" ("senaryo_kodu") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_gunluk_risk_ozet" ("id", "tarih", "senaryo_kodu", "kpi_kodu", "deger", "risk_seviyesi", "created_at")
SELECT "id", "tarih", "senaryo_kodu", "kpi_kodu", "deger", "risk_seviyesi", "created_at" FROM "gunluk_risk_ozet";
DROP TABLE "gunluk_risk_ozet";
ALTER TABLE "new_gunluk_risk_ozet" RENAME TO "gunluk_risk_ozet";
CREATE UNIQUE INDEX "gunluk_risk_ozet_tarih_senaryo_kodu_kpi_kodu_key" ON "gunluk_risk_ozet"("tarih", "senaryo_kodu", "kpi_kodu");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
