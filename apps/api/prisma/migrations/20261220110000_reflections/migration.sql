-- CreateTable
CREATE TABLE "ReflectionRound" (
    "sessionId" TEXT NOT NULL PRIMARY KEY,
    "closesAt" DATETIME NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'open',
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ReflectionRound_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ProgrammeSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReflectionReply" (
    "enrollmentId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("enrollmentId", "sessionId"),
    CONSTRAINT "ReflectionReply_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReflectionReply_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ReflectionRound" ("sessionId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ReflectionReply_sessionId_status_idx" ON "ReflectionReply"("sessionId", "status");
