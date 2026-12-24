-- Scope, consent, appointment and outcome constraints on application records.
ALTER TABLE "Enrollment" ADD CONSTRAINT "enrollment_scope" UNIQUE ("cohortId",id);
ALTER TABLE "BusinessDeal" ADD CONSTRAINT "deal_enrolment" UNIQUE ("enrollmentId",id);
ALTER TABLE "MemberNeed"
 ADD COLUMN recipient text GENERATED ALWAYS AS (NULLIF(body->>'recipient','')) STORED REFERENCES "Administrator"(id),
 ADD COLUMN channel text GENERATED ALWAYS AS (body->>'via') STORED,
 ADD COLUMN callback boolean GENERATED ALWAYS AS (coalesce((body->>'callback')::boolean,false)) STORED,
 ADD COLUMN follow_up_at timestamptz,
 ADD CONSTRAINT need_scope FOREIGN KEY (scope,enrollment_id) REFERENCES "Enrollment" ("cohortId",id),
 ADD CONSTRAINT need_deal FOREIGN KEY (enrollment_id,deal_id) REFERENCES "BusinessDeal" ("enrollmentId",id),
 ADD CONSTRAINT owner_permission CHECK (NOT allowed OR (
    recipient IS NOT NULL AND channel IS NOT NULL AND channel IN ('portal','chat','call')
    AND coalesce(body->>'consentBy','')=enrollment_id AND length(coalesce(body->>'shared',''))>0
    AND length(coalesce(body->>'recordedBy',''))>0 AND length(coalesce(body->>'confirmedAt',''))>0)),
 ADD CONSTRAINT need_link UNIQUE (scope,item,deal_id);
CREATE TABLE "DealOutcome" (
 scope text NOT NULL,
 item text PRIMARY KEY REFERENCES "BusinessDeal"(id),
 body jsonb NOT NULL,
 need_id text GENERATED ALWAYS AS (body->>'need') STORED NOT NULL,
 value_baht bigint GENERATED ALWAYS AS ((body->>'value')::bigint) STORED CHECK(value_baht >= 0),
 outcome text GENERATED ALWAYS AS (coalesce(body->>'stage','new')) STORED,
 UNIQUE(scope,item),
 FOREIGN KEY(scope,need_id,item) REFERENCES "MemberNeed"(scope,item,deal_id) DEFERRABLE INITIALLY DEFERRED
);
INSERT INTO "DealOutcome" (scope,item,body) SELECT scope,item,body FROM "OfficeFact" WHERE kind='deal';
DELETE FROM "OfficeFact" WHERE kind='deal' AND EXISTS (SELECT 1 FROM "DealOutcome" d WHERE d.scope="OfficeFact".scope AND d.item="OfficeFact".item);
ALTER TABLE "DealReceipt" ADD CONSTRAINT receipt_scope FOREIGN KEY(scope,item) REFERENCES "DealOutcome"(scope,item);
CREATE INDEX callback_due ON "MemberNeed"(scope,follow_up_at) WHERE callback;
