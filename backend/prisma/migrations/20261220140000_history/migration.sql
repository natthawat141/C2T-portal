CREATE TABLE "SessionRoster" (
 "sessionId" TEXT NOT NULL PRIMARY KEY REFERENCES "ProgrammeSession"("id") ON DELETE CASCADE,
 "enrollmentIds" TEXT NOT NULL,
 "legacy" BOOLEAN NOT NULL DEFAULT false
);
ALTER TABLE "ReflectionRound" ADD COLUMN "eligibleIds" TEXT;
ALTER TABLE "ReflectionRound" ADD COLUMN "legacy" BOOLEAN NOT NULL DEFAULT false;

-- Historic membership cannot always be reconstructed. Flag baseline counts
-- and retain evidence of suspended or withdrawn respondents.
INSERT INTO SessionRoster(sessionId,enrollmentIds,legacy)
SELECT s.id,(SELECT json_group_array(e.id) FROM Enrollment e
 WHERE e.cohortId=s.cohortId AND (e.status='approved' OR EXISTS(
 SELECT 1 FROM ClassAttendance a WHERE a.sessionId=s.id AND a.enrollmentId=e.id))),1
FROM ProgrammeSession s WHERE s.publishedAt IS NOT NULL AND
(julianday(s.endsAt)<=julianday('now') OR EXISTS(SELECT 1 FROM ClassAttendance a WHERE a.sessionId=s.id));
UPDATE ReflectionRound SET legacy=1, eligibleIds=(
 SELECT json_group_array(e.id) FROM Enrollment e JOIN ProgrammeSession s ON e.cohortId=s.cohortId
 WHERE s.id=ReflectionRound.sessionId AND (e.status='approved' OR EXISTS(
 SELECT 1 FROM ReflectionReply r WHERE r.sessionId=s.id AND r.enrollmentId=e.id)));

CREATE TRIGGER freeze_before_admission BEFORE INSERT ON Enrollment
WHEN NEW.status='approved'
BEGIN
 INSERT OR IGNORE INTO SessionRoster(sessionId,enrollmentIds)
 SELECT s.id,(SELECT json_group_array(e.id) FROM Enrollment e WHERE e.cohortId=s.cohortId AND e.status='approved')
 FROM ProgrammeSession s WHERE s.cohortId=NEW.cohortId AND s.publishedAt IS NOT NULL AND julianday(s.endsAt)<=julianday('now')
 AND NOT EXISTS (SELECT 1 FROM SessionRoster sr WHERE sr.sessionId=s.id);
END;
CREATE TRIGGER freeze_before_withdrawal BEFORE DELETE ON Enrollment
WHEN OLD.status='approved'
BEGIN
 INSERT OR IGNORE INTO SessionRoster(sessionId,enrollmentIds)
 SELECT s.id,(SELECT json_group_array(e.id) FROM Enrollment e WHERE e.cohortId=s.cohortId AND e.status='approved')
 FROM ProgrammeSession s WHERE s.cohortId=OLD.cohortId AND s.publishedAt IS NOT NULL AND julianday(s.endsAt)<=julianday('now')
 AND NOT EXISTS (SELECT 1 FROM SessionRoster sr WHERE sr.sessionId=s.id);
END;
CREATE TRIGGER freeze_before_status BEFORE UPDATE OF status ON Enrollment
WHEN NEW.status<>OLD.status AND (NEW.status='approved' OR OLD.status='approved')
BEGIN
 INSERT OR IGNORE INTO SessionRoster(sessionId,enrollmentIds)
 SELECT s.id,(SELECT json_group_array(e.id) FROM Enrollment e WHERE e.cohortId=s.cohortId AND e.status='approved')
 FROM ProgrammeSession s WHERE s.cohortId=OLD.cohortId AND s.publishedAt IS NOT NULL AND julianday(s.endsAt)<=julianday('now')
 AND NOT EXISTS (SELECT 1 FROM SessionRoster sr WHERE sr.sessionId=s.id);
END;
