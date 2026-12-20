-- CreateTable
CREATE TABLE "CohortGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cohortId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "CohortGroup_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClassPlacement" (
    "enrollmentId" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ClassPlacement_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassPlacement_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "CohortGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClassAttendance" (
    "enrollmentId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("enrollmentId", "sessionId"),
    CONSTRAINT "ClassAttendance_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassAttendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ProgrammeSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CohortGroup_cohortId_nameKey_key" ON "CohortGroup"("cohortId", "nameKey");

-- CreateIndex
CREATE INDEX "ClassPlacement_groupId_idx" ON "ClassPlacement"("groupId");

-- CreateIndex
CREATE INDEX "ClassAttendance_sessionId_idx" ON "ClassAttendance"("sessionId");
