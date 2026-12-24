CREATE TABLE "AssistantTurn" (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  grant_key TEXT NOT NULL,
  role_key TEXT NOT NULL,
  thread TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  entry TEXT NOT NULL
);
CREATE INDEX assistant_threads ON "AssistantTurn" (owner_key,scope_key,grant_key,role_key,thread,seq DESC);

CREATE TRIGGER assistant_history_no_update BEFORE UPDATE ON "AssistantTurn"
BEGIN SELECT RAISE(ABORT,'Assistant history is append-only'); END;
CREATE TRIGGER assistant_history_no_delete BEFORE DELETE ON "AssistantTurn"
BEGIN SELECT RAISE(ABORT,'Assistant history is append-only'); END;
CREATE TRIGGER assistant_history_no_replace BEFORE INSERT ON "AssistantTurn"
WHEN EXISTS (SELECT 1 FROM "AssistantTurn" WHERE seq = NEW.seq)
BEGIN SELECT RAISE(ABORT,'Assistant history is append-only'); END;
