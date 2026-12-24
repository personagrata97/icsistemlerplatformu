-- CreateTable
CREATE TABLE "numara_duzeni" (
    "anahtar" TEXT NOT NULL PRIMARY KEY,
    "onek" TEXT NOT NULL,
    "bicim" TEXT NOT NULL,
    "hane" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "numara_sayaci" (
    "anahtar" TEXT NOT NULL,
    "yil" INTEGER NOT NULL,
    "son" INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY ("anahtar", "yil")
);

