-- CreateTable
CREATE TABLE "kutlama_kaydi" (
    "user_id" TEXT NOT NULL,
    "anahtar" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("user_id", "anahtar")
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_user" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "passwordHash" TEXT,
    "displayName" TEXT NOT NULL,
    "department" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" DATETIME,
    "deletionReason" TEXT,
    "isAdUser" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" DATETIME,
    "jobStartDate" TEXT,
    "departureDate" TEXT,
    "separationReason" TEXT,
    "phoneNumber" TEXT,
    "registerNumber" TEXT,
    "title" TEXT,
    "photoUrl" TEXT,
    "summary" TEXT,
    "skills" TEXT,
    "languages" TEXT,
    "birthDay" TEXT,
    "celebrationsHidden" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_user" ("createdAt", "deletedAt", "deletionReason", "department", "departureDate", "displayName", "email", "failedLoginAttempts", "id", "isActive", "isAdUser", "isDeleted", "jobStartDate", "languages", "lastLoginAt", "lockedUntil", "passwordHash", "phoneNumber", "photoUrl", "registerNumber", "separationReason", "skills", "summary", "title", "updatedAt", "username") SELECT "createdAt", "deletedAt", "deletionReason", "department", "departureDate", "displayName", "email", "failedLoginAttempts", "id", "isActive", "isAdUser", "isDeleted", "jobStartDate", "languages", "lastLoginAt", "lockedUntil", "passwordHash", "phoneNumber", "photoUrl", "registerNumber", "separationReason", "skills", "summary", "title", "updatedAt", "username" FROM "user";
DROP TABLE "user";
ALTER TABLE "new_user" RENAME TO "user";
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

