import { apiRequest, PortalApiError } from "@/api/portal";
export const names = {
  L: "Support Lead",
  R: "Support",
  B: "BD",
  D: "Program Director",
  S: "Tech Admin",
  P: "Program Admin",
  H: "RM Manager",
  C: "Service Center",
  E: "Evaluator",
  V: "Executive Viewer",
};
export type Role = keyof typeof names;
export type Grant = {
  id: string;
  role: Role;
  cohortId: string | null;
  team: string | null;
  queue: string | null;
  taskId: string | null;
  startsAt: string;
  endsAt: string | null;
};
export type Staff = { id: string; contact: string; grants: Grant[] };
export type Cohort = { id: string; number: number; label: string };
export const bangkok = (input: FormDataEntryValue | undefined) =>
  String(input) + ":00+07:00";
export const dates = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});
export function message(error: unknown) {
  if (error instanceof PortalApiError) {
    switch (error.status) {
      case 401:
        return "รหัสไม่ถูกต้องหรือหมดอายุ กรุณาลองใหม่";
      case 403:
        return "คุณไม่มีสิทธิ์ทำรายการนี้ กรุณาตรวจสอบบทบาทและขอบเขตงาน";
      case 404:
        return "ไม่พบบัญชีหรือรายการในรุ่นนี้";
      case 409:
        return "รายการซ้ำหรือสถานะเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่";
      case 422:
        return "ตรวจสอบข้อมูล อีเมลหรือเบอร์โทร และเวลาเริ่มและสิ้นสุดอีกครั้ง";
      case 429:
        return "โปรดรอ 30 วินาทีก่อนขอรหัสใหม่";
    }
  }
  return "ติดต่อระบบไม่ได้ กรุณาลองอีกครั้ง";
}
export function submit<T>(path: string, body: unknown, method = "POST") {
  return apiRequest<T>("/admin" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
export function destination(
  view: import("./StaffShell").Page,
  cohort?: string,
) {
  return "?" + new URLSearchParams({ view, ...(cohort ? { cohort } : {}) });
}
