/** Workspace and Portal share an origin except when running the isolated review pair. */
export function memberInvitationUrl(path: string, review: boolean) {
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin || !url.hash.startsWith("#invite="))
    throw new Error("ลิงก์คำเชิญไม่ถูกต้อง");
  if (
    review &&
    ["127.0.0.1", "localhost"].includes(location.hostname) &&
    ["8917", "8918"].includes(location.port)
  ) {
    url.port = location.port === "8918" ? "8920" : "8919";
  }
  return url.href;
}
