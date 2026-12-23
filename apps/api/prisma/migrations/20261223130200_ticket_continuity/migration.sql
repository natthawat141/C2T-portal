-- Existing tickets keep unknown closure times. Do not infer them from creation time.
ALTER TABLE "SupportRequest" ADD COLUMN "clientRequestId" TEXT;
ALTER TABLE "SupportRequest" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SupportRequest" ADD COLUMN "resolvedAt" DATETIME;
ALTER TABLE "SupportMessage" ADD COLUMN "clientMessageId" TEXT;
CREATE UNIQUE INDEX "SupportRequest_enrollmentId_clientRequestId_key" ON "SupportRequest"("enrollmentId", "clientRequestId");
CREATE UNIQUE INDEX "SupportMessage_requestId_clientMessageId_key" ON "SupportMessage"("requestId", "clientMessageId");
CREATE INDEX "SupportRequest_status_resolvedAt_id_idx" ON "SupportRequest"("status", "resolvedAt", "id");
