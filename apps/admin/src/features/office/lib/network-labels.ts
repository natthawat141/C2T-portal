import type {
  NetworkData,
  NetworkNode,
  OfficeContext,
} from "@c2t/types/office";
export const nodeTitle = (n: NetworkNode) => n.name || n.topic;
export const combine = (...parts: (string | undefined)[]) =>
  [...new Set(parts.filter(Boolean))].join(" · ");
export const nodeLabel = (n: NetworkNode) => {
  switch (n.kind) {
    case "member":
      return (n.cohorts ?? [])
        .map((c) => (c.alumni ? "ศิษย์เก่า รุ่น " : "ผู้เรียน รุ่น ") + c.number)
        .join(" · ");
    case "shared":
      return "ทีมแชร์หัวข้อ";
    case "referral":
      return "สมาชิกจากดีล";
    case "contact":
      return n.shared ? "ส่วนตัว · แชร์หัวข้อแล้ว" : "ส่วนตัว";
    case "person":
      return n.former ? "อดีต BD" : "บุคคล";
    case "organization":
      return "องค์กร";
    case "route":
      return n.former ? "ผ่านอดีต BD" : "ผู้แนะนำ";
  }
};
export const availabilityLabel = (n: NetworkNode) =>
  n.availability === "closed"
    ? "พักการแนะนำ"
    : n.availability === "check"
      ? "รอตรวจสอบ"
      : n.availability === "ready"
        ? "พร้อมแนะนำ"
        : "";
// Match the assigned recipient of central requests. A coordinator can
// contact the introducer directly instead of generating work for themselves.
export function canAskForIntroduction(
  node: NetworkNode,
  context: OfficeContext,
) {
  if (node.kind === "shared") return true;
  if (!node.canRequest) return false;
  const assigned =
    node.primary === "root"
      ? context.role === "X"
      : node.primary === context.grant;
  return !node.central || !assigned;
}
export const nodeType = (n: NetworkNode) =>
  n.kind === "organization"
    ? "organization"
    : n.kind === "route" || n.kind === "shared"
      ? "route"
      : "person";
export type NetworkViewProps = {
  data: NetworkData;
  select: (id: string) => void;
};
