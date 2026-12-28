import type { NetworkNode } from "@c2t/types/office";

// Match only fields already visible to this actor. A member seeking help in a
// referral is not an offer to help, and private notebook text is not evidence.
export function networkMatches(nodes: NetworkNode[], question: string) {
  const alumni = /ศิษย์เก่า/.test(question);
  const query = question
    .toLowerCase()
    .replace(
      /เครือข่ายธุรกิจ|เครือข่าย|ศิษย์เก่า|รู้จัก|ผู้ประสาน|ใครพอจะแนะนำ|ใครช่วยแนะนำ|ใคร|ช่วยหา|คอนเน[กค]ชั่?น|\b(?:bd network|network|connections?|search|find)\b/g,
      " ",
    )
    .replace(
      /(?:ช่วย|ค้นหา|ค้น|แนะนำ|มีคน|เรามี|ที่อยู่|อยู่ที่|ผู้|เกี่ยวกับ|ด้าน|เรื่อง|แถว|หน่อย|บ้าง|ครับ|ค่ะ|คะ|ได้ไหม|ไหม|ใน|ที่|[?？])/g,
      " ",
    )
    .trim();
  const terms = query
    .split(/\s+/u)
    .filter(
      (word) => word && !["มี", "ขอ", "ดู", "ช่วย", "ทั้งหมด", "ใด"].includes(word),
    );
  return nodes
    .filter(
      (n) =>
        n.kind !== "referral" && (!alumni || n.cohorts?.some((c) => c.alumni)),
    )
    .filter((n) => {
      const facts = [
        n.topic,
        n.place,
        n.name,
        n.position,
        n.company,
        n.owner,
        ...(n.cohorts ?? []).flatMap((c) => [c.topic, c.place]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return terms.every((term) => facts.includes(term));
    });
}
