import type { Question, Answer } from "@c2t/types/office";
export const visible = (q: Question, values: Record<string, string[]>) =>
  !q.condition || values[q.condition.id]?.includes(q.condition.value);
export const formatAnswers = (q: Question, ans: Answer) => {
  const map = ans.values || {};
  if (!visible(q, map)) return "ข้ามตามเงื่อนไข";
  const v = map[q.id] || [];
  return v.length
    ? v
        .map((x) => (q.type === "datetime" ? x.replace("T", " ") + " น." : x))
        .join(" · ")
    : ans.text || "ข้ามข้อ";
};
export const audiences = {
  all: "ทั้งรุ่น",
  invited: "ผู้ได้รับเชิญ",
  present: "ผู้ที่มาจริง",
  group: "เฉพาะกลุ่ม",
};
