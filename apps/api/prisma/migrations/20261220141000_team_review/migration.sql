ALTER TABLE TeamResult ADD COLUMN releasedResults TEXT;
ALTER TABLE TeamResult ADD COLUMN releasedAt DATETIME;
ALTER TABLE TeamResult ADD COLUMN submittedRoster INTEGER;
UPDATE TeamResult SET releasedResults=results, releasedAt=publishedAt WHERE publishedAt IS NOT NULL;
