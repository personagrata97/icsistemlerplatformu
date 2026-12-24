-- CreateTable
CREATE TABLE "sutun_secimi" (
    "tur" TEXT NOT NULL,
    "baslik" TEXT NOT NULL,
    "alan" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "updated_at" DATETIME NOT NULL,

    PRIMARY KEY ("tur", "baslik")
);

