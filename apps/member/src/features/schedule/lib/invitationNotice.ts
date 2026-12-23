import type { Language } from "@/api/types";
import type { MemberEvent } from "@/shared/models";
import { communityCopy } from "@/i18n/community";

export function invitationNotice(
  event: MemberEvent,
  language: Language,
  now: number,
) {
  const invitation = event.invitation;
  if (!invitation) return;
  if (invitation.state === "waitlist")
    return {
      th: "อยู่ในรายชื่อสำรอง",
      en: "On the waiting list",
      zh: "已加入候补名单",
    }[language];
  if (invitation.state === "info")
    return {
      th: "แจ้งเพื่อทราบ ไม่ต้องตอบรับ",
      en: "No response needed",
      zh: "无需回复",
    }[language];
  if (
    event.rsvp === null &&
    (!invitation.closesAt || Date.parse(invitation.closesAt) <= now)
  )
    return communityCopy[language].rsvpClosed;
}
