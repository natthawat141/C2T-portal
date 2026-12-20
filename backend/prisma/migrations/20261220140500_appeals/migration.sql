CREATE TABLE "ScoreAppeal" (
 "id" TEXT NOT NULL PRIMARY KEY, "cohortId" TEXT NOT NULL, "enrollmentId" TEXT NOT NULL, "sessionId" TEXT NOT NULL,
 "reason" TEXT NOT NULL, "state" TEXT NOT NULL DEFAULT 'open', "response" TEXT, "version" INTEGER NOT NULL DEFAULT 1,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "resolvedAt" DATETIME
);
CREATE INDEX "ScoreAppeal_cohortId_state_idx" ON "ScoreAppeal"("cohortId", "state");
CREATE INDEX "ScoreAppeal_enrollmentId_sessionId_idx" ON "ScoreAppeal"("enrollmentId", "sessionId");
CREATE UNIQUE INDEX "ScoreAppeal_one_open" ON "ScoreAppeal"("enrollmentId", "sessionId") WHERE "state" = 'open';
