CREATE TABLE "AssistantTurn" (
  seq SERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  grant_key TEXT NOT NULL,
  role_key TEXT NOT NULL,
  thread TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  entry TEXT NOT NULL
);
CREATE INDEX assistant_threads ON "AssistantTurn" (owner_key,scope_key,grant_key,role_key,thread,seq DESC);

CREATE FUNCTION protect_assistant_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Assistant history is append-only';
END;
$$;
CREATE TRIGGER assistant_history_no_change
  BEFORE UPDATE OR DELETE OR TRUNCATE ON "AssistantTurn"
  FOR EACH STATEMENT EXECUTE FUNCTION protect_assistant_history();
REVOKE ALL ON "AssistantTurn" FROM PUBLIC;
