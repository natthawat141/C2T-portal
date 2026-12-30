import type { OfficeData } from "@c2t/types/office";
import type { WorkAlert } from "@c2t/types/office-work";

// Keep the named review queue in the staff UI only, outside assistant briefings.
export function pendingInviteAlerts(d: OfficeData): WorkAlert[] {
  if (
    !["X", "P"].includes(d.context.role) ||
    !d.context.pages.includes("members") ||
    d.cohort.state === "alumni" ||
    !["member.review", "member.add"].every((key) =>
      d.context.actions.includes(key),
    )
  )
    return [];
  return (d.namedReviews ?? []).map(({ id, version, name, verifiedAt }) => ({
    key: "invite-review:" + id,
    version,
    label: "ตรวจคำเชิญก่อนอนุมัติเข้ารุ่น",
    detail: name + " · ยืนยันอีเมลแล้ว",
    at: verifiedAt,
    to: { view: "work", tab: "invite-review", id, section: version },
  }));
}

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
