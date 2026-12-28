-- Run as schema owner after 0007, with a dedicated c2t_provision role.
-- Never grant this role to the API process or to a browser identity.
GRANT USAGE ON SCHEMA c2t TO c2t_provision;
GRANT SELECT ON c2t.schema_history, c2t."IdentityTrust" TO c2t_provision;
GRANT SELECT (id, contact) ON c2t."Member" TO c2t_provision;
GRANT SELECT (id, contact, enabled) ON c2t."Administrator" TO c2t_provision;
GRANT SELECT (id, "memberId", status) ON c2t."Enrollment" TO c2t_provision;
GRANT SELECT ("administratorId", state, "startsAt", "endsAt") ON c2t."StaffGrant" TO c2t_provision;
GRANT SELECT, INSERT, DELETE ON c2t."MemberIdentity", c2t."StaffIdentity" TO c2t_provision;
GRANT UPDATE (login, "enrollUntil") ON c2t."StaffIdentity" TO c2t_provision;
GRANT SELECT ("administratorId"), DELETE ON c2t."AdminSession" TO c2t_provision;
GRANT SELECT ("enrollmentId"), DELETE ON c2t."LoginSession" TO c2t_provision;
GRANT SELECT (id, reason), INSERT (id, "administratorId", "cohortId", action, "entityId", permission, reason)
  ON c2t."StaffAction" TO c2t_provision;
