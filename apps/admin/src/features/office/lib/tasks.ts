import type { TaskRow } from "@c2t/types/office";
import { closed, requested } from "@c2t/types/office-work";
export { closed, requested, taskTests } from "@c2t/types/office-work";
export const taskLabels: Record<string, string> = {
  open: "งานค้าง",
  pending: "รอรับ",
  today: "วันนี้",
  upcoming: "วันถัดไป",
  overdue: "เกินกำหนด",
  waiting: "นัดทั้งหมด",
  member: "รอสมาชิก",
  team: "รอทีม",
  returned: "รอจัดคน",
  done: "ปิดแล้ว",
  all: "ทั้งหมด",
  cancelled: "ยกเลิก",
  requested: "ขอความคืบหน้าแล้ว",
  onTime: "ปิดทันกำหนดเดิม",
  lateFinish: "ปิดล่าช้า",
  dueOpen: "เลยกำหนดเดิมและยังไม่ปิด",
};
export function nextStep(r: TaskRow, manage: boolean) {
  if (closed(r)) return r.state === "done" ? "ปิดงานแล้ว" : "ยกเลิกแล้ว";
  if (r.offeredToMe) return "ตรวจรายละเอียดและรับช่วงงาน";
  if (r.offeredName) return "รอ " + r.offeredName + " ยืนยันรับช่วง";
  if (!r.owner || r.state === "returned") return "หัวหน้าต้องเลือกผู้รับงาน";
  if (!r.canContact && r.mine) return "หยุดติดต่อและคืนงานให้หัวหน้าตรวจ";
  if (r.state === "pending")
    return r.mine ? "รับงานก่อนเริ่มติดต่อ" : "รอ " + r.assignee + " รับงาน";
  if (requested(r))
    return manage ? "รอผู้รับงานแจ้งความคืบหน้า" : "หัวหน้าขอความคืบหน้า กรุณาบันทึกผลล่าสุด";
  if (r.waitingFor === "member") return "ติดตามคำตอบจากสมาชิก";
  if (r.waitingFor === "team") return "ทวงผลจากทีมที่รับเรื่อง";
  if (r.waitingFor === "call") return "โทรกลับตามเวลานัด";
  if (r.state === "waiting") return "ติดตามตามเวลานัด";
  return r.source === "callback"
    ? "ลงผลในคำขอติดต่อกลับ"
    : "ติดตามตามที่มอบหมายและบันทึกผล";
}
export function outsideHours(hours: string | undefined, value: string) {
  const m = hours?.match(/(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})/);
  if (!m || !Number.isFinite(Date.parse(value))) return false;
  const start = Number(m[1]) * 60 + Number(m[2]),
    end = Number(m[3]) * 60 + Number(m[4]);
  const v = new Date(Date.parse(value) + 25200000),
    t = v.getUTCHours() * 60 + v.getUTCMinutes();
  return start <= end ? t < start || t > end : t < start && t > end;
}
