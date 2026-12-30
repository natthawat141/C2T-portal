import type { OfficeData } from "@c2t/types/office";
import type { WorkAlert } from "@c2t/types/office-work";

// Conversation metadata stays in the current staff view. No message text or
// private room names belong in the shared work briefing or storage keys.
export function chatAlerts(d: OfficeData) {
  const alerts: WorkAlert[] = [];
  const { pages } = d.context;
  const team = d.team;
  if (team && pages.includes("team")) {
    const rooms = new Map(
      [...team.peers, ...team.groups].map((r) => [r.id, r.name]),
    );
    const unseen = new Map<
      string,
      { count: number; at: string; last: string }
    >();
    for (const m of team.messages) {
      if (m.read || m.from === team.me) continue;
      const id = m.to === team.me ? m.from : m.to;
      if (!rooms.has(id)) continue;
      const prev = unseen.get(id);
      unseen.set(id, {
        count: (prev?.count ?? 0) + 1,
        ...(!prev || m.at >= prev.at
          ? { at: m.at, last: m.id }
          : { at: prev.at, last: prev.last }),
      });
    }
    for (const [owner, item] of unseen)
      alerts.push({
        key: "team-chat:" + owner,
        label: "แชตภายใน · " + rooms.get(owner),
        detail: item.count + " ข้อความใหม่",
        version: item.last,
        at: item.at,
        to: { view: "team", tab: "chat", owner },
      });
  }
  if (pages.includes("chats"))
    for (const room of d.chat?.threads ?? []) {
      if (
        !room.unread ||
        room.muted ||
        room.restricted ||
        room.invited ||
        room.kind === "deal"
      )
        continue;
      alerts.push({
        key: "chat:" + room.id,
        label:
          (room.kind === "direct" ? "แชตสมาชิก · " : "แชตกลุ่ม · ") + room.name,
        detail: room.unread + " ข้อความใหม่",
        version: room.posts.at(-1)?.id ?? room.last,
        at: room.last,
        to: {
          view: "chats",
          tab: room.kind === "direct" ? "direct" : "groups",
          id: room.id,
        },
      });
    }
  if (pages.includes("deals"))
    for (const room of d.dealChats ?? []) {
      if (!room.unread || !room.dealId) continue;
      alerts.push({
        key: "deal-chat:" + room.id,
        label: "ห้องร่วมกับสมาชิก · " + room.name,
        detail: room.unread + " ข้อความใหม่",
        version: room.posts.at(-1)?.id ?? room.last,
        at: room.last,
        to: { view: "deals", id: room.dealId, section: "conversation" },
      });
    }
  return alerts;
}

export function alertScope(d: OfficeData) {
  return (
    "c2t.work.read." +
    JSON.stringify([d.context.id, d.context.grant, d.context.role, d.cohort.id])
  );
}
