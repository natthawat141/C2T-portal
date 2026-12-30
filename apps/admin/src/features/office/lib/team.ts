import type {
  BoardJob,
  InternalMessage,
  TeamData,
  TeamPeer,
} from "@c2t/types/office";
import { useOffice } from "./context";

export const states = {
  pending: "รอรับงาน",
  doing: "กำลังทำ",
  done: "เสร็จแล้ว",
  cancelled: "ยกเลิกแล้ว",
};
export const other = (t: TeamData, item: BoardJob | InternalMessage) =>
  item.to === t.me ? item.from : item.to;
export const title = (p: TeamPeer) =>
  p.name + " · " + p.title + (p.team ? " · " + p.team : "");
export const updated = (item: BoardJob | InternalMessage) =>
  item.kind === "job" ? item.closed || item.accepted || item.at : item.at;

export function useAssign(t: TeamData) {
  const { d, edit, run, patch, q, can } = useOffice();
  return (recipient?: TeamPeer, caseId = q.from) => {
    if (!can("internal.create")) return;
    const targets = t.peers.filter(
      (p) => p.assignable && (!caseId || p.sharedCases.includes(caseId)),
    );
    if (!targets.length) return;
    const ticket = d.cases.find((c) => c.canOpen && c.id === caseId);
    edit({
      title: "มอบงานภายใน",
      note: ticket
        ? "อ้างอิงเคส " + ticket.ref + " · เจ้าของเคสยังเป็นคนเดิม"
        : "ผู้มอบและผู้รับจะเห็นงานนี้ในแชตส่วนตัวและบนบอร์ด",
      initial: { to: recipient?.id || "" },
      fields: [
        {
          key: "to",
          label: "ผู้รับงาน",
          type: "select",
          dropdownPortal: true,
          placeholder: "เลือกเจ้าหน้าที่",
          options: targets.map((p) => ({ value: p.id, label: title(p) })),
        },
        {
          key: "text",
          label: "งานที่ต้องทำ",
          type: "textarea",
          placeholder: "ระบุสิ่งที่ต้องทำและผลที่ต้องการ",
          max: 250,
        },
        {
          key: "due",
          label: "กำหนดเสร็จ (เวลาไทย)",
          type: "time",
          optional: true,
        },
      ],
      submit: "มอบงาน",
      save: async (v) => {
        const result = await run("internal.create", { ...v, caseId });
        if (result)
          patch(
            {
              from: undefined,
              owner: q.tab === "board" ? undefined : String(v.to),
              filter: undefined,
              id: undefined,
            },
            true,
          );
        return result;
      },
    });
  };
}
