CREATE TABLE "DealBrief" (
  "dealId" TEXT NOT NULL PRIMARY KEY,
  "company" TEXT,
  "industry" TEXT,
  "opportunity" TEXT,
  "location" TEXT,
  "timeframe" TEXT,
  "budget" BIGINT,
  "currency" TEXT,
  "decisionMaker" TEXT,
  "requirement" TEXT,
  CONSTRAINT "DealBrief_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "BusinessDeal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DealBrief_budget_currency" CHECK (
    ("budget" IS NULL AND "currency" IS NULL)
    OR ("budget" IS NOT NULL AND "budget" BETWEEN 0 AND 999999999999 AND "currency" IS NOT NULL AND length("currency") = 3)
  )
);
CREATE INDEX "DealBrief_opportunity_industry_idx" ON "DealBrief"("opportunity", "industry");
CREATE TABLE "DealActivity" (
  "dealId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "previousStage" TEXT,
  "stage" TEXT NOT NULL,
  "previousOwner" TEXT,
  "ownerId" TEXT,
  "outcome" TEXT,
  "nextStep" TEXT,
  "nextAt" DATETIME,
  "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("dealId", "revision"),
  CONSTRAINT "DealActivity_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "BusinessDeal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "DealActivity_actorId_occurredAt_idx" ON "DealActivity"("actorId", "occurredAt");
