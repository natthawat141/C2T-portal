CREATE TABLE "CareCommitment" (
  "messageId" TEXT NOT NULL PRIMARY KEY,
  "promisedBy" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "dueAt" DATETIME NOT NULL,
  "completedAt" DATETIME,
  "completedBy" TEXT,
  "outcome" TEXT,
  CONSTRAINT "CareCommitment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "CareMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK (("completedAt" IS NULL AND "completedBy" IS NULL AND "outcome" IS NULL) OR
         ("completedAt" IS NOT NULL AND "completedBy" IS NOT NULL AND "outcome" IS NOT NULL))
);
CREATE INDEX "CareCommitment_completedAt_dueAt_idx" ON "CareCommitment" ("completedAt", "dueAt");
