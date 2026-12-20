-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN "completedAt" DATETIME;
ALTER TABLE "Enrollment" ADD COLUMN "createdAt" DATETIME;
ALTER TABLE "Enrollment" ADD COLUMN "draft" JSONB;
ALTER TABLE "Enrollment" ADD COLUMN "studentNumber" INTEGER;

-- AlterTable
ALTER TABLE "Member" ADD COLUMN "contact" TEXT;
ALTER TABLE "Member" ADD COLUMN "profile" JSONB;
ALTER TABLE "Member" ADD COLUMN "registeredName" TEXT;

-- CreateTable
CREATE TABLE "Administrator" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contact" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "AdminSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "administratorId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "AdminSession_administratorId_fkey" FOREIGN KEY ("administratorId") REFERENCES "Administrator" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OtpChallenge" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "digest" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "StaffAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "administratorId" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Cohort" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "number" INTEGER,
    "lastStudentNumber" INTEGER NOT NULL DEFAULT 0,
    "label" TEXT NOT NULL
);
INSERT INTO "new_Cohort" ("id", "label") SELECT "id", "label" FROM "Cohort";
DROP TABLE "Cohort";
ALTER TABLE "new_Cohort" RENAME TO "Cohort";
CREATE UNIQUE INDEX "Cohort_number_key" ON "Cohort"("number");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Administrator_contact_key" ON "Administrator"("contact");

-- CreateIndex
CREATE INDEX "AdminSession_administratorId_idx" ON "AdminSession"("administratorId");

-- CreateIndex
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");

-- CreateIndex
CREATE INDEX "OtpChallenge_expiresAt_idx" ON "OtpChallenge"("expiresAt");

-- CreateIndex
CREATE INDEX "StaffAction_cohortId_occurredAt_idx" ON "StaffAction"("cohortId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_cohortId_studentNumber_key" ON "Enrollment"("cohortId", "studentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Member_contact_key" ON "Member"("contact");
