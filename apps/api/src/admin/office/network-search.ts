import type { AssistantResult, NetworkNode } from "@c2t/types/office";
import { searchNetwork, type NetworkHit } from "@c2t/types/network-search";

export function networkFollowUp(question: string) {
  return /^(?:แล้ว|เขา|คนนี้|พวกเขา|แต่ละคน|ช่วยดู|ขอดู|สรุป|มี|คนไหน|ใคร|\s)*(?:เคยช่วย|เคยแนะนำ|เคยประสาน|เคยทำอะไร|เคยร่วมงาน|แนะนำสำเร็จ|ผลงาน|ประวัติ(?:การ)?(?:แนะนำ|ร่วมงาน)|ใครช่วยสำเร็จ|มีใครช่วยสำเร็จ).{0,65}$/u.test(
    question,
  );
}

function display(
  hit: NetworkHit,
  history: boolean,
): AssistantResult["items"][number] {
  const n = hit.node;
  const intro = n.via && "ผ่าน " + n.via + (n.former ? " (อดีต BD)" : "");
  const owner =
    n.kind === "shared"
      ? "ผ่าน " + n.owner
      : n.central
        ? (n.availability === "closed"
            ? "พักการแนะนำ"
            : n.availability === "ready"
              ? "ผู้รับเรื่อง "
              : "ตรวจสอบกับ ") + (n.availability === "closed" ? "" : n.owner)
        : n.kind === "member"
          ? "ทะเบียนสมาชิก"
          : "รายชื่อส่วนตัว";
  const successes = n.events?.filter((e) => e.outcome === "introduced") ?? [];
  const latest = successes[0] ?? n.events?.find((e) => e.outcome);
  const evidence = history
    ? [
        successes.length
          ? "แนะนำแล้ว " + successes.length + " ครั้ง"
          : "ยังไม่มีผลแนะนำที่ยืนยัน",
        latest &&
          [
            latest.date ?? latest.at.slice(0, 10),
            latest.text.slice(0, 160),
          ].join(" · "),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  return {
    label: n.name || n.topic,
    detail: [
      n.company,
      hit.reason === n.topic && !n.name ? "" : hit.reason,
      n.place,
      intro,
      owner,
      evidence,
    ]
      .filter(Boolean)
      .join(" · "),
    view: "network",
    id: n.id,
  };
}

// A follow-up takes only ids from the previous authorized response. The current
// projection supplies every displayed field, including evidence and route state.
export function networkResponse(
  nodes: NetworkNode[],
  question: string,
  previousIds?: string[],
) {
  const history = networkFollowUp(question);
  const matches = history
    ? (previousIds ?? []).flatMap((id) => {
        const node = nodes.find((n) => n.id === id && n.kind !== "referral");
        return node ? [{ node, score: 0, reason: node.topic }] : [];
      })
    : searchNetwork(nodes, question);
  const line = history
    ? matches.length
      ? "ประวัติที่ตรวจสอบได้จากผลค้นล่าสุด"
      : "ค้นหาคนหรือบริการในเครือข่ายก่อน แล้วถามต่อถึงประวัติการแนะนำได้ครับ"
    : matches.length
      ? "พบ " +
        matches.length +
        " รายการที่คุณเปิดดูได้" +
        (matches.length > 6 ? " แสดง 6 รายการแรก" : "") +
        " เลือกดูเส้นทางแนะนำได้เลย"
      : "ยังไม่พบในขอบเขตที่คุณดูได้ ลองค้นด้วยหัวข้อสั้น ๆ หรือชื่อเมือง";
  return {
    line,
    items: matches.slice(0, 6).map((hit) => display(hit, history)),
  };
}
