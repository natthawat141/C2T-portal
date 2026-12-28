-- The offline identity operator must not read the raw OfficeFact JSON.
CREATE VIEW "IdentityTrust" WITH (security_barrier = true) AS
SELECT item AS "administratorId", body->>'role' AS role
FROM "OfficeFact"
WHERE scope = 'system' AND kind = 'trust'
  AND body->>'role' IN ('X','Y')
  AND (NULLIF(body->>'expires','') IS NULL OR (body->>'expires')::timestamptz > now());

REVOKE ALL ON "IdentityTrust" FROM PUBLIC;
