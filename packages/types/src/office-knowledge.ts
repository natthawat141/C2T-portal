import type { KnowledgeSection, OfficeData } from "./office.js";

export const chapters = {
  about: "รู้จัก C2T",
  direction: "ทิศทางและเป้าหมาย",
  rules: "กติกาการทำงาน",
  roles: "หน้าที่แต่ละบทบาท",
  process: "ขั้นตอนการทำงาน",
} satisfies Record<KnowledgeSection, string>;
export const chapterKeys = Object.keys(chapters) as KnowledgeSection[];

export function courseProgress(d: OfficeData) {
  const active = d.courses.filter((c) => c.state === "open");
  const finished = d.courses.filter((c) => c.state === "alumni");
  const planned = d.courses.filter((c) => c.state === "planning");
  return {
    active,
    finished,
    planned,
    scope: "รุ่น " + d.cohort.number + " · " + d.cohort.label,
    membership: d.overall
      ? "สมาชิกที่อนุมัติแล้วในรุ่นนี้ " +
        d.cohort.count.toLocaleString("th-TH") +
        " คน · สมาชิกไม่ซ้ำในรุ่นที่คุณดูได้ " +
        d.overall.people.toLocaleString("th-TH") +
        " คน"
      : "สิทธิ์นี้ไม่แสดงจำนวนสมาชิกทั้งรุ่น",
  };
}

// One job, two scopes. Keep previous handbook headings searchable without
// changing a single word in an already published edition.
export const rmSupervisorTitle = {
  H: "หัวหน้า RM · เฉพาะทีม",
  L: "หัวหน้า RM · ทั้งรุ่น",
};

export function roleLine(text: string, title: string) {
  const historical =
    title === rmSupervisorTitle.L
      ? "RM Lead"
      : title === rmSupervisorTitle.H
        ? "RM Manager"
        : undefined;
  const lines = text.split("\n");
  const find = (heading: string) =>
    lines.find(
      (line) =>
        line.split(" — ")[0]?.trim().toLowerCase() === heading.toLowerCase(),
    );
  return find(title) ?? (historical && find(historical));
}
