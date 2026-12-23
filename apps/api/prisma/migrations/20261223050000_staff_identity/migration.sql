CREATE TABLE "StaffIdentity" (
  "issuer" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "administratorId" TEXT NOT NULL,
  PRIMARY KEY ("issuer","subject"),
  CONSTRAINT "StaffIdentity_administratorId_fkey" FOREIGN KEY ("administratorId") REFERENCES "Administrator"("id") ON DELETE CASCADE
);
CREATE INDEX "StaffIdentity_administratorId_idx" ON "StaffIdentity"("administratorId");
