-- AlterTable
ALTER TABLE "LoginSession" ADD COLUMN     "assurance" INTEGER,
ADD COLUMN     "authIssuer" TEXT,
ADD COLUMN     "authSubject" TEXT;

-- AlterTable
ALTER TABLE "StaffIdentity" ADD COLUMN     "enrollUntil" TIMESTAMP(3),
ADD COLUMN     "login" TEXT;

-- AlterTable
ALTER TABLE "AdminSession" ADD COLUMN     "assurance" INTEGER,
ADD COLUMN     "authIssuer" TEXT,
ADD COLUMN     "authSubject" TEXT;

-- CreateTable
CREATE TABLE "MemberIdentity" (
    "issuer" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "login" TEXT,
    "phone" TEXT,

    CONSTRAINT "MemberIdentity_pkey" PRIMARY KEY ("issuer","subject")
);

-- CreateIndex
CREATE INDEX "MemberIdentity_memberId_idx" ON "MemberIdentity"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "MemberIdentity_issuer_login_key" ON "MemberIdentity"("issuer", "login");

-- CreateIndex
CREATE UNIQUE INDEX "MemberIdentity_issuer_phone_key" ON "MemberIdentity"("issuer", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "StaffIdentity_issuer_login_key" ON "StaffIdentity"("issuer", "login");

-- AddForeignKey
ALTER TABLE "MemberIdentity" ADD CONSTRAINT "MemberIdentity_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
