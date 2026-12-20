CREATE TABLE TeamResult (
 sessionId TEXT NOT NULL PRIMARY KEY REFERENCES ProgrammeSession(id) ON DELETE CASCADE,
 results TEXT NOT NULL,
 submittedBy TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 publishedAt DATETIME,
 approvedBy TEXT,
 reason TEXT NOT NULL,
 returned BOOLEAN NOT NULL DEFAULT false
);
