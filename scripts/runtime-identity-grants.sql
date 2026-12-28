-- Supplement existing Portal API grants after 0007. Run as schema owner.
-- The API never needs the offline IdentityTrust view or provision role.
GRANT USAGE ON SCHEMA c2t TO c2t_runtime;
GRANT SELECT ON c2t.schema_history, c2t."MemberIdentity", c2t."StaffIdentity" TO c2t_runtime;
GRANT INSERT ON c2t."StaffIdentity" TO c2t_runtime;
GRANT UPDATE ("enrollUntil") ON c2t."StaffIdentity" TO c2t_runtime;
GRANT SELECT ("authIssuer","authSubject",assurance), INSERT ("authIssuer","authSubject",assurance)
  ON c2t."AdminSession", c2t."LoginSession" TO c2t_runtime;
