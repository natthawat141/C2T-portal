-- AlterTable
ALTER TABLE "StaffAction" ADD COLUMN "grantId" TEXT;
ALTER TABLE "StaffAction" ADD COLUMN "permission" TEXT;
ALTER TABLE "StaffAction" ADD COLUMN "reason" TEXT;

-- CreateTable
CREATE TABLE "StaffGrant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "administratorId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "cohortId" TEXT,
    "team" TEXT,
    "queue" TEXT,
    "taskId" TEXT,
    "startsAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" DATETIME,
    "state" TEXT NOT NULL DEFAULT 'requested',
    "reason" TEXT NOT NULL,
    "requestedBy" TEXT,
    "reviewedBy" TEXT,
    "appliedBy" TEXT,
    "evidence" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StaffGrant_administratorId_fkey" FOREIGN KEY ("administratorId") REFERENCES "Administrator" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StaffGrant_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChangeReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cohortId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "snapshot" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "state" TEXT NOT NULL DEFAULT 'requested',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ChangeReview_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Add nullable references in place. Preserve existing members, requests and logins.
ALTER TABLE "Enrollment" ADD COLUMN "rmGrantId" TEXT REFERENCES "StaffGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Enrollment" ADD COLUMN "team" TEXT NOT NULL DEFAULT 'main';
CREATE INDEX "Enrollment_rmGrantId_idx" ON "Enrollment"("rmGrantId");
ALTER TABLE "SupportRequest" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'th';
ALTER TABLE "SupportRequest" ADD COLUMN "ownerGrantId" TEXT REFERENCES "StaffGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupportRequest" ADD COLUMN "answer" TEXT;
CREATE INDEX "SupportRequest_ownerGrantId_idx" ON "SupportRequest"("ownerGrantId");

-- CreateIndex
CREATE INDEX "StaffGrant_administratorId_state_cohortId_idx" ON "StaffGrant"("administratorId", "state", "cohortId");

-- CreateIndex
CREATE INDEX "StaffGrant_cohortId_role_state_idx" ON "StaffGrant"("cohortId", "role", "state");

-- CreateIndex
CREATE INDEX "ChangeReview_cohortId_state_idx" ON "ChangeReview"("cohortId", "state");

