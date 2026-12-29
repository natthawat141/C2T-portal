-- Only for deployments opting into C2T_AUTH_INVITE_SIGNUP=1.
-- No ability to update an existing identity, bind a phone or remove an account.
GRANT INSERT (issuer, subject, "memberId", login)
  ON c2t."MemberIdentity" TO c2t_runtime;
