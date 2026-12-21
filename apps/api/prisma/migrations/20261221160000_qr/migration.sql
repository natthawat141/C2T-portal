CREATE TABLE "PortalQr" (
  "digest" TEXT NOT NULL PRIMARY KEY,
  "purpose" TEXT NOT NULL,
  "cohortId" TEXT NOT NULL,
  "loginHash" TEXT NOT NULL,
  "sessionId" TEXT,
  "expiresAt" DATETIME NOT NULL
);
CREATE INDEX "PortalQr_expiresAt_idx" ON "PortalQr"("expiresAt");

CREATE TABLE "MemberConnection" (
  "firstId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "secondId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "actorId" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  PRIMARY KEY ("firstId", "secondId")
);
CREATE INDEX "MemberConnection_secondId_idx" ON "MemberConnection"("secondId");
