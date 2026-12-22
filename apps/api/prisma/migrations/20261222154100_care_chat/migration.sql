ALTER TABLE "Enrollment" ADD COLUMN "careReadThrough" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Enrollment" ADD COLUMN "careMuted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Enrollment" ADD COLUMN "carePinned" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Administrator" ADD COLUMN "displayName" TEXT;
ALTER TABLE "Enrollment" ADD COLUMN "careCoverGrantId" TEXT REFERENCES "StaffGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Enrollment" ADD COLUMN "careCoverUntil" DATETIME;
ALTER TABLE "Enrollment" ADD COLUMN "careLanguage" TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN "authorName" TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN "authorGrantId" TEXT;

CREATE TABLE "CareMessage" (
  "seq" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "staffReadAt" DATETIME,
  "coverUntil" DATETIME,
  "clientMessageId" TEXT,
  "author" TEXT NOT NULL,
  "authorGrantId" TEXT,
  "authorName" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "notice" TEXT,
  "replyToId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CareMessage_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CareMessage_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "CareMessage" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CareMessage_id_key" ON "CareMessage"("id");
CREATE UNIQUE INDEX "CareMessage_enrollmentId_author_clientMessageId_key" ON "CareMessage"("enrollmentId", "author", "clientMessageId");
CREATE INDEX "CareMessage_enrollmentId_seq_idx" ON "CareMessage"("enrollmentId", "seq");
CREATE INDEX "CareMessage_enrollmentId_author_staffReadAt_idx" ON "CareMessage"("enrollmentId", "author", "staffReadAt");
