-- Rapor kayıtları: tür kodu, silinme bilgisi ve Word nüshası JSON metninden kendi sütunlarına taşınır; kullanılmayan rapor tabloları kaldırılır.
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_generated_report" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "reportNo" TEXT,
    "title" TEXT NOT NULL,
    "period" TEXT,
    "summary" TEXT,
    "filePath" TEXT NOT NULL,
    "wordFilePath" TEXT,
    "generatedById" TEXT,
    "generatedBy" TEXT NOT NULL,
    "generatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" DATETIME,
    "deletedBy" TEXT
);
INSERT INTO "new_generated_report" ("id","type","reportNo","title","period","filePath","generatedById","generatedBy","generatedAt","isDeleted","deletedBy")
SELECT r."id",
    CASE
        WHEN r."type" = 'BILGI_NOTU' THEN 'BILGI_NOTU'
        WHEN r."type" LIKE '%Faaliyet%' THEN 'FAALIYET'
        WHEN r."type" LIKE '%Komitesi%' THEN 'DENETIM_KOMITESI'
        WHEN r."type" LIKE 'Yönetim Kurulu%' THEN 'YONETIM_KURULU'
        WHEN r."type" LIKE 'Bulgu Yaş%' THEN 'BULGU_YASLANDIRMA'
        WHEN r."type" LIKE 'Bulgu Öz%' THEN 'BULGU_OZETI'
        WHEN r."type" LIKE 'Risk%' OR r."type" LIKE '%Risk Matrisi' THEN 'RISK_DEGERLENDIRME'
        WHEN r."type" LIKE '%Plan%' THEN 'PLAN_ILERLEME'
        ELSE 'BILGI_SISTEMLERI_DONEM'
    END,
    CASE WHEN json_valid(r."parameters") THEN COALESCE(json_extract(r."parameters", '$.reportNo'), json_extract(r."parameters", '$.reportCode')) END,
    r."title", r."period", r."filePath",
    CASE WHEN r."type" = 'BILGI_NOTU' THEN r."generatedBy" END,
    COALESCE((SELECT u."displayName" FROM "user" u WHERE u."id" = r."generatedBy"), r."generatedBy"),
    r."generatedAt",
    CASE WHEN json_valid(r."parameters") THEN COALESCE(json_extract(r."parameters", '$.isDeleted'), 0) ELSE 0 END,
    CASE WHEN json_valid(r."parameters") THEN json_extract(r."parameters", '$.deletedBy') END
FROM "generated_report" r;
DROP TABLE "generated_report";
ALTER TABLE "new_generated_report" RENAME TO "generated_report";
CREATE INDEX "generated_report_generatedById_idx" ON "generated_report"("generatedById");
DROP TABLE "report_template";
DROP TABLE "report_section";
DROP TABLE "report_finding";
DROP TABLE "report_issue";
PRAGMA foreign_keys=ON;
