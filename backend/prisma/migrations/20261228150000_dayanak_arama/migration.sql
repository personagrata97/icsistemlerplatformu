-- Aramaya hazırlanan bölümler belgeden yeniden üretilir; eski tabloda taşınacak bilgi yoktur.
DROP TABLE "document_chunk";
CREATE TABLE "document_chunk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "baslik" TEXT,
    "text" TEXT NOT NULL,
    CONSTRAINT "document_chunk_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ai_document" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "document_chunk_documentId_idx" ON "document_chunk"("documentId");
UPDATE "ai_document" SET "isIndexed" = false, "indexedAt" = NULL, "chunkCount" = 0;
