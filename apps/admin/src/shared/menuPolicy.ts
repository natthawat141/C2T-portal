import type { Role } from "@c2t/permissions";

type Screen = { title: string; scopes: Partial<Record<Role, string>> };
const read = "ดูข้อมูล",
  operate = "จัดการ",
  review = "พิจารณา",
  team = "เฉพาะทีม",
  mine = "ที่มอบหมาย",
  request = "ยื่นคำขอ";
const programme = { L: operate, P: operate, D: read };
const matrix = { S: read, L: read, H: read, P: read, D: read };
const screens = {
  summary: {
    title: "ภาพรวมรุ่น",
    scopes: { L: "ทั้งรุ่น", D: "ทั้งรุ่น", V: "สรุปเท่านั้น" },
  },
  reviews: {
    title: "รอพิจารณา",
    scopes: { L: "ยื่นและดำเนินการ", P: "ยื่นและดำเนินการ", D: review },
  },
  members: {
    title: "ทะเบียนสมาชิก",
    scopes: { L: "จัดการและมอบหมาย", P: operate, D: read, H: team, R: mine },
  },
  calls: { title: "โทรตามผู้เรียน", scopes: { L: "ทั้งรุ่น", R: mine } },
  conversations: {
    title: "แชตกับสมาชิก",
    scopes: { R: mine, H: team, L: "ทั้งรุ่น" },
  },
  tickets: {
    title: "คำขอช่วยเหลือ",
    scopes: { L: "ทั้งรุ่น", H: team, C: "คิวภาษา", R: mine },
  },
  deals: { title: "ติดตามดีล", scopes: { B: "ดีลที่ส่งต่อ" } },
  sessions: {
    title: "ตารางเรียน",
    scopes: { ...programme, H: read, R: read, C: read, E: mine },
  },
  attendance: { title: "เช็กชื่อ", scopes: programme },
  groups: { title: "กลุ่มผู้เรียน", scopes: programme },
  rounds: { title: "แบบประเมิน", scopes: programme },
  marks: {
    title: "ให้คะแนน",
    scopes: { D: "บันทึกและประกาศ", E: "คะแนนทีมเฉพาะคาบ" },
  },
  reports: { title: "รายงานรุ่น", scopes: { P: read, L: read, D: read } },
  system: { title: "ภาพรวมระบบ", scopes: { S: read } },
  requests: {
    title: "รายการสิทธิ์",
    scopes: {
      S: "อนุมัติและเปิดใช้",
      P: request,
      D: review,
      L: request,
      H: request,
    },
  },
  people: { title: "บัญชีเจ้าหน้าที่", scopes: { S: operate } },
  matrix: { title: "สิทธิ์ตามบทบาท", scopes: matrix },
  audit: { title: "ประวัติการใช้สิทธิ์", scopes: { S: read } },
} satisfies Record<string, Screen>;

export type Page = keyof typeof screens;
export type AccessPage = Extract<
  Page,
  "system" | "requests" | "people" | "matrix" | "audit"
>;
export type MenuItem = { page: Page; label?: string; count?: number };

export const menuPolicy: Record<Page, Screen> = screens;
export const menuPages = Object.keys(menuPolicy) as Page[];
export function isAccess(page: Page): page is AccessPage {
  return ["system", "requests", "people", "audit", "matrix"].includes(page);
}
export function canSee(page: Page, roles: Role[]) {
  return roles.some((role) => !!menuPolicy[page].scopes[role]);
}

export function destination(view: Page, cohort?: string) {
  return "?" + new URLSearchParams({ view, ...(cohort ? { cohort } : {}) });
}
