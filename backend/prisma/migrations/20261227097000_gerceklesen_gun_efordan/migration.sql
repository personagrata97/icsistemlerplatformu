-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_audit_team_member" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rol" TEXT NOT NULL,
    "atanmaTarihi" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "planlananGun" INTEGER NOT NULL DEFAULT 0,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "audit_team_member_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "audit_team_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_audit_team_member" ("aktif", "atanmaTarihi", "auditId", "id", "planlananGun", "rol", "userId") SELECT "aktif", "atanmaTarihi", "auditId", "id", "planlananGun", "rol", "userId" FROM "audit_team_member";
DROP TABLE "audit_team_member";
ALTER TABLE "new_audit_team_member" RENAME TO "audit_team_member";
CREATE INDEX "audit_team_member_auditId_idx" ON "audit_team_member"("auditId");
CREATE INDEX "audit_team_member_userId_idx" ON "audit_team_member"("userId");
CREATE UNIQUE INDEX "audit_team_member_auditId_userId_key" ON "audit_team_member"("auditId", "userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

