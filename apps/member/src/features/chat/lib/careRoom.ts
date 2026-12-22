import type { ChatThread } from "@/api/portal";
import type { Language } from "@/api/types";

// The staff projection includes the member as the other participant. The
// member projection is an unassigned concierge room with no participant.
export function isStaffRoom(thread: ChatThread) {
  return thread.kind === "concierge" && Boolean(thread.participant);
}

export function careRoomReference(thread: ChatThread, language: Language) {
  if (!isStaffRoom(thread)) return "";
  // Use only an opaque room suffix, never a name/contact or a student ID.
  const suffix = /^care-([\da-f]{8})-[\da-f-]{27}$/i.exec(thread.id)?.[1];
  if (!suffix) return "";
  const label = { en: "Chat", th: "ห้อง", zh: "会话" }[language];
  return label + " · " + suffix.toUpperCase();
}
