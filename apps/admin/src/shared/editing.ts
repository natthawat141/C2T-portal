export type Editor = "cohort" | "member" | "session";
export const titles = {
  cohort: "สร้างรุ่น",
  member: "เพิ่มสมาชิก",
  session: "เพิ่มนัดหมาย",
};

export type Dialog = {
  title: string;
  target: string;
  path: string;
  body: Record<string, string>;
  answer?: boolean;
  request?: boolean;
};
export const kinds = {
  suspend: "ระงับสิทธิ์",
  restore: "คืนสิทธิ์",
  unpublish: "หยุดเผยแพร่",
};
