-- Kurum içinde takip kodu yerine kullanılan kayıt numarası. Eski kayıtların numarasını ve kod özetini uygulama açılışta yazar.
ALTER TABLE "ethics_report" ADD COLUMN "recordNo" TEXT;
CREATE UNIQUE INDEX "ethics_report_recordNo_key" ON "ethics_report"("recordNo");
-- E-posta gövdesi şifresiz ikinci kopya olarak tutuluyordu; metin şifreli açıklama alanındadır.
ALTER TABLE "ethics_report" DROP COLUMN "emailOriginalContent";
