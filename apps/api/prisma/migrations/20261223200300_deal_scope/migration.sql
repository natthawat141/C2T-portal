-- Default closed to legacy readers. Existing legacy referrals already have
-- an auditable BD01 record. Never infer consent from enrollment alone.
ALTER TABLE "BusinessDeal" ADD COLUMN "officeManaged" BOOLEAN NOT NULL DEFAULT true;
UPDATE "BusinessDeal" SET "officeManaged" = false
WHERE "id" IN (SELECT "entityId" FROM "StaffAction" WHERE "action" = 'deal.referred');
