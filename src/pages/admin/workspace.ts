import {
  BookOpenCheck,
  CalendarDays,
  Headset,
  Users,
  UserRoundCheck,
} from "lucide-react";

export const kinds = {
  session: {
    icon: CalendarDays,
    color: "ocean",
    nav: "ตารางเรียน",
    action: "เผยแพร่ตารางเรียน",
  },
  care: {
    icon: Headset,
    color: "teal",
    nav: "คำขอถึงทีมดูแล",
    action: "ตอบสมาชิก",
  },
  groups: { icon: Users, color: "grape", nav: "จัดกลุ่ม", action: "ประกาศกลุ่ม" },
  survey: {
    icon: BookOpenCheck,
    color: "orange",
    nav: "แบบประเมิน",
    action: "เปิดแบบประเมิน",
  },
  people: {
    icon: UserRoundCheck,
    color: "cyan",
    nav: "ผู้เรียน",
    action: "ยืนยันสิทธิ์",
  },
} as const;
export type Kind = keyof typeof kinds;
export type View = Kind | "today" | "history";
export type Person = {
  name: string;
  company: string;
  team: string;
  active: boolean;
};
export type Work = { id: string; title: string; done: boolean } & (
  | {
      kind: "session";
      date: string;
      start: string;
      end: string;
      room: string;
      agenda: string;
      checked: boolean;
    }
  | {
      kind: "care";
      person: string;
      message: string;
      reply: string;
      owned: boolean;
    }
  | { kind: "groups" }
  | { kind: "survey"; deadline: string; prompt: string }
  | { kind: "people"; person: string }
);
export type Meeting = Extract<Work, { kind: "session" }>;
export type Activity = { title: string; when: string; taskId: string };
export type Cohort = {
  id: string;
  people: Person[];
  tasks: Work[];
  history: Activity[];
  teams: string[];
  date: string;
};
export const timeZone = "Asia/Bangkok";
export function localDay(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(date);
}
export function addDays(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function dateLabel(date: string, full = false) {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone,
    day: "numeric",
    month: full ? "long" : "short",
    ...(full ? ({ weekday: "long", year: "numeric" } as const) : {}),
  }).format(new Date(date + "T12:00:00+07:00"));
}
export function seed(id: string): Cohort {
  const second = id === "02";
  const teams = second ? ["Jade", "Pearl"] : ["Group A", "Group B", "Group C"];
  const list = second
    ? [
        ["Chen Lin", "Lin Studio"],
        ["พลอย พิชญา", "Sarin"],
        ["Sun Bo", "East Garden"],
        ["ภัทร วงศ์ดี", "P Design"],
        ["Jiang Mei", "Jiang Group"],
        ["ชลิต ชัยศรี", "Chalit Co."],
      ]
    : [
        ["Alex Chen", "East Trade"],
        ["Wang Li", "East Trade"],
        ["พิมพ์ชนก วัฒนา", "Vana Living"],
        ["David Wu", "Pacific Health"],
        ["Mei Lin", "Lumi Studio"],
        ["ณัฐ วงศ์ชัย", "True North"],
        ["Jason Liu", "Light Capital"],
        ["หลิว หยาง", "Sino Works"],
        ["วรินทร์ สุขใจ", "River Ventures"],
        ["Narin S.", "Health Partners"],
        ["หลิน เหม่ย", "Eastbay Health"],
        ["Grace Lu", "Orchid Labs"],
      ];
  const date = localDay();
  const people = list.map(([name, company], i) => ({
    name,
    company,
    active: i < list.length - 1,
    team: i < list.length - 2 ? teams[i % teams.length] : "",
  }));
  const tasks: Work[] = [
    {
      id: "roundtable",
      kind: "session",
      title: second ? "Welcome to C2T" : "Sino–Thai Executive Roundtable",
      date: addDays(date, second ? 7 : 1),
      start: "09:00",
      end: "12:00",
      room: "Member lounge · กรุงเทพฯ",
      agenda: second
        ? "แนะนำหลักสูตรและพบทีมดูแล"
        : "แลกเปลี่ยนประสบการณ์การทำธุรกิจไทย–จีน และพบผู้บริหารในกลุ่มย่อย",
      done: false,
      checked: false,
    },
    {
      id: "rm-148",
      kind: "care",
      title: "สอบถามจุดนัดพบ",
      person: people[1].name,
      message: "ขอทราบจุดนัดพบและวิธีเดินทางไปห้องเรียนครั้งถัดไปครับ",
      owned: false,
      reply: "",
      done: false,
    },
    { id: "team", kind: "groups", title: "ประกาศกลุ่มผู้เรียน", done: false },
    ...(!second
      ? [
          {
            id: "weekly",
            kind: "survey" as const,
            title: "แบบประเมินประจำสัปดาห์",
            deadline: addDays(date, 4),
            prompt: "จากการปฐมนิเทศครั้งนี้ มีเรื่องไหนที่อยากให้ทีมดูแลช่วยเพิ่มเติมบ้าง",
            done: false,
          },
        ]
      : []),
    {
      id: "access",
      kind: "people",
      title: "ตรวจสิทธิ์ผู้เรียนใหม่",
      person: people[people.length - 1].name,
      done: false,
    },
    ...(!second
      ? [
          {
            id: "briefing",
            kind: "session" as const,
            title: "Founding Cohort Briefing",
            date: addDays(date, -2),
            start: "13:00",
            end: "15:00",
            room: "ห้องประชุม C2T",
            agenda: "ปฐมนิเทศและแนะนำทีมดูแล",
            checked: true,
            done: true,
          },
        ]
      : []),
  ];
  return { id, people, tasks, teams, date, history: [] };
}
export function brief(work: Work, c: Cohort) {
  switch (work.kind) {
    case "session":
      return dateLabel(work.date) + " · " + work.start + "–" + work.end + " น.";
    case "care":
      return (
        work.person +
        " · " +
        (work.done ? "ตอบแล้ว" : work.owned ? "กำลังดูแล" : "รอตอบกลับ")
      );
    case "groups": {
      const n = c.people.filter((p) => p.active && !p.team).length;
      return n
        ? "ยังไม่มีกลุ่ม " + n + " คน"
        : c.teams.length +
            " กลุ่ม · " +
            c.people.filter((p) => p.active).length +
            " คน";
    }
    case "survey":
      return "ปิดรับ " + dateLabel(work.deadline) + " · 23:59 น.";
    case "people":
      return (
        work.person +
        " · " +
        c.people.find((p) => p.name === work.person)?.company
      );
  }
}
export function replaceWork(c: Cohort, work: Work) {
  return { ...c, tasks: c.tasks.map((t) => (t.id === work.id ? work : t)) };
}
export function complete(c: Cohort, work: Work) {
  const next = replaceWork(c, { ...work, done: true });
  if (work.kind === "people")
    next.people = c.people.map((p) =>
      p.name === work.person ? { ...p, active: true } : p,
    );
  return next;
}
export function activeSession(c: Cohort) {
  return c.tasks
    .filter(
      (w): w is Meeting =>
        w.kind === "session" &&
        w.done &&
        w.date + "T" + w.end >
          localDay() +
            "T" +
            new Intl.DateTimeFormat("en-GB", {
              timeZone,
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            }).format(new Date()),
    )
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
}
export type Write = (
  next: Cohort,
  log: string,
  taskId: string,
) => Promise<boolean>;
