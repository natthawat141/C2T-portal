-- These invariants live in SQL in the SQLite migration history.
CREATE UNIQUE INDEX "ScoreAppeal_one_open"
  ON "ScoreAppeal" ("enrollmentId", "sessionId") WHERE "state" = 'open';

ALTER TABLE "DealBrief" ADD CONSTRAINT "DealBrief_budget_currency" CHECK (
  ("budget" IS NULL AND "currency" IS NULL) OR
  ("budget" IS NOT NULL AND "budget" BETWEEN 0 AND 999999999999
    AND "currency" IS NOT NULL AND length("currency") = 3)
);

ALTER TABLE "CareCommitment" ADD CONSTRAINT "CareCommitment_completion" CHECK (
  ("completedAt" IS NULL AND "completedBy" IS NULL AND "outcome" IS NULL) OR
  ("completedAt" IS NOT NULL AND "completedBy" IS NOT NULL AND "outcome" IS NOT NULL)
);

-- Prisma DateTime maps to timestamp without time zone. Compare stored UTC
-- with a UTC wall clock independent of the session's TimeZone.
CREATE FUNCTION freeze_ended_rosters() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_cohort text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    target_cohort := NEW."cohortId";
  ELSE
    target_cohort := OLD."cohortId";
  END IF;
  INSERT INTO "SessionRoster" ("sessionId", "enrollmentIds")
  SELECT s."id", (
    SELECT coalesce(json_agg(e."id" ORDER BY e."id")::text, '[]')
    FROM "Enrollment" e
    WHERE e."cohortId" = target_cohort AND e."status" = 'approved'
  )
  FROM "ProgrammeSession" s
  WHERE s."cohortId" = target_cohort AND s."publishedAt" IS NOT NULL
    AND s."endsAt" <= (statement_timestamp() AT TIME ZONE 'UTC')
    AND NOT EXISTS (SELECT 1 FROM "SessionRoster" sr WHERE sr."sessionId" = s."id")
  ON CONFLICT ("sessionId") DO NOTHING;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER freeze_before_admission BEFORE INSERT ON "Enrollment"
  FOR EACH ROW WHEN (NEW."status" = 'approved') EXECUTE FUNCTION freeze_ended_rosters();
CREATE TRIGGER freeze_before_withdrawal BEFORE DELETE ON "Enrollment"
  FOR EACH ROW WHEN (OLD."status" = 'approved') EXECUTE FUNCTION freeze_ended_rosters();
CREATE TRIGGER freeze_before_status BEFORE UPDATE OF "status" ON "Enrollment"
  FOR EACH ROW WHEN (NEW."status" <> OLD."status"
    AND (NEW."status" = 'approved' OR OLD."status" = 'approved'))
  EXECUTE FUNCTION freeze_ended_rosters();
