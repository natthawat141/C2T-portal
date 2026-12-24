-- One active owner per deal. Enrolment, assignment and confirmed receipts
-- remain relational even when the workspace adds new presentation fields.
ALTER TABLE "BusinessDeal" ADD CONSTRAINT "BusinessDeal_owner_fk"
 FOREIGN KEY ("ownerId") REFERENCES "Administrator"("id");
CREATE INDEX "BusinessDeal_assignee" ON "BusinessDeal" ("ownerId","enrollmentId");
CREATE TABLE "MemberNeed" (
  scope text NOT NULL REFERENCES "Cohort"(id),
  item text NOT NULL,
  body jsonb NOT NULL,
  enrollment_id text GENERATED ALWAYS AS (body->>'person') STORED NOT NULL REFERENCES "Enrollment"(id),
  deal_id text GENERATED ALWAYS AS (NULLIF(body->>'deal','')) STORED UNIQUE REFERENCES "BusinessDeal"(id),
  allowed boolean GENERATED ALWAYS AS (coalesce((body->>'consent')::boolean,false)) STORED,
  PRIMARY KEY(scope,item),
  CHECK (body->>'id' = item)
);
CREATE INDEX "MemberNeed_person" ON "MemberNeed"(scope,enrollment_id);
CREATE TABLE "DealReceipt" (
  scope text NOT NULL REFERENCES "Cohort"(id),
  item text PRIMARY KEY REFERENCES "BusinessDeal"(id),
  amount bigint NOT NULL CHECK(amount BETWEEN 0 AND 999999999999),
  confirmed_by text NOT NULL REFERENCES "Administrator"(id),
  confirmed_at timestamptz NOT NULL,
  evidence text NOT NULL CHECK(length(trim(evidence))>0)
);
