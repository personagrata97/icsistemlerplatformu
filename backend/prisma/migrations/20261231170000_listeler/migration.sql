-- Ekrandan yönetilen seçim listeleri
CREATE TABLE "liste_secenegi" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "liste" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "aciklama" TEXT,
    "ozellik" TEXT,
    "sira" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "liste_secenegi_liste_ad_key" ON "liste_secenegi"("liste", "ad");

-- Etik bildirimin konusu kod yerine adıyla tutulur
UPDATE "ethics_report" SET "type" = CASE "type"
    WHEN 'Yolsuzluk' THEN 'Yolsuzluk ve Rüşvet'
    WHEN 'Hırsızlık' THEN 'Hırsızlık, Zimmet ve Varlıkların Kötüye Kullanımı'
    WHEN 'Hırsızlık/Zimmet' THEN 'Hırsızlık, Zimmet ve Varlıkların Kötüye Kullanımı'
    WHEN 'MaliSuclar' THEN 'Mali Suçlar ve Kayıt Hileleri'
    WHEN 'Cikar' THEN 'Çıkar Çatışması'
    WHEN 'Mobbing' THEN 'Mobbing (Psikolojik Taciz)'
    WHEN 'Taciz' THEN 'Cinsel Taciz ve Şiddet'
    WHEN 'Ayrimcilik' THEN 'Ayrımcılık ve Eşitsizlik'
    WHEN 'Ayrımcılık' THEN 'Ayrımcılık ve Eşitsizlik'
    WHEN 'BilgiGuvenligi' THEN 'Bilgi Güvenliği ve KVKK İhlali'
    WHEN 'Bilgi Güvenliği' THEN 'Bilgi Güvenliği ve KVKK İhlali'
    WHEN 'Tedarikci' THEN 'Tedarikçi ve İş Ortağı İhlalleri'
    WHEN 'Mevzuat' THEN 'Mevzuat ve Kurum Politikalarına Aykırılık'
    WHEN 'ISG' THEN 'Çevre, İş Sağlığı ve Güvenliği'
    WHEN 'Itibar' THEN 'Kurum İtibarını Zedeleyici Eylemler'
    WHEN 'Diger' THEN 'Diğer'
    WHEN 'Genel Sikayet' THEN 'Diğer'
    WHEN 'Genel Şikayet' THEN 'Diğer'
    ELSE "type" END;
