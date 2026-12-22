// Synthetic clock. ISO values in this prototype are Bangkok wall times, not instants.
export const start = "2026-12-21T10:30";
export const people = { pim: "พิมพ์ชนก", nan: "นันทนา", lead: "ภัทรา" };
export type Role = keyof typeof people;
export type Owner = "pim" | "nan";
export const events = [
  {
    id: "e1",
    cohort: 1,
    title: "Executive Roundtable",
    date: "23 ธ.ค. 2026",
    hours: "09:00–12:00",
    end: "2026-12-23T12:00",
    size: 100,
  },
  {
    id: "e2",
    cohort: 1,
    title: "Business Site Visit",
    date: "28 ธ.ค. 2026",
    hours: "13:00–16:00",
    end: "2026-12-28T16:00",
    size: 100,
  },
  {
    id: "e3",
    cohort: 2,
    title: "Welcome Dinner",
    date: "25 ธ.ค. 2026",
    hours: "18:00–20:00",
    end: "2026-12-25T20:00",
    size: 80,
  },
];
export type Meeting = (typeof events)[number];
export const results = {
  answered: "รับสาย",
  missed: "ไม่รับสาย",
  failed: "ติดต่อไม่ได้",
  wrong: "เบอร์ผิด",
};
export type Outcome = keyof typeof results;
export const responses = { waiting: "ยังไม่ตอบ", yes: "ยืนยันมา", no: "ไม่มา" };
export type Answer = keyof typeof responses;
export type Note = {
  time: string;
  by: string;
  text: string;
  note?: string;
  ref?: string;
};
export type Ticket = {
  ref: string;
  owner: Owner;
  title: string;
  body: string;
  status: "รอทีมตอบ" | "รอสมาชิก" | "ปิดแล้ว";
  messages: Note[];
};
export type Draft = {
  outcome: Outcome | "";
  answer: Answer | "";
  note: string;
  follow: boolean;
  when: string;
  purpose: "attendance" | "other";
  reason: string;
  request: boolean;
  receiver?: Owner;
  topic: string;
  detail: string;
  existing: string;
  action: string;
  revision: number;
  sync?: "lost" | "partial" | "offline";
  actualTime?: string;
};
export type Person = {
  id: string;
  num: number;
  member: string;
  name: string;
  phone: string;
  lang: string;
  company: string;
  available: string;
  owner: Owner;
  assigned: Owner;
  sent: boolean;
  answer: Answer;
  via: string;
  due: string;
  reason: string;
  purpose: "attendance" | "other";
  calls: Note[];
  tickets: Ticket[];
  deals: Note[];
  claim?: string;
  rev: number;
  paused?: boolean;
  review?: boolean;
  ownerNotice?: string;
};
export type Room = {
  members: Person[];
  cancelled: boolean;
  title: string;
  day: string;
  changes: number;
  end?: string;
};
export type DB = {
  suspended?: Owner;
  time: string;
  rooms: Record<string, Room>;
  drafts: Record<string, Draft>;
};
export type Failure = "none" | "lost" | "partial" | "offline";
export type View =
  | "queue"
  | "members"
  | "tickets"
  | "history"
  | "assign"
  | "drafts"
  | "overdue"
  | "first";
export type Tab = "now" | "later" | "done";
export const storageKey = "c2t.rm.preview.v1";
export const draftKey = (role: Role, id: string) => role + "/" + id;
export const uid = () => crypto.randomUUID();
export function addMinutes(iso: string, mins: number) {
  return new Date(Date.parse(iso + "Z") + mins * 60000)
    .toISOString()
    .slice(0, 16);
}
export function format(iso: string, now: string) {
  if (!iso) return "";
  const day = iso.slice(0, 10);
  return (
    (day === now.slice(0, 10)
      ? "วันนี้"
      : day === addMinutes(now, 1440).slice(0, 10)
        ? "พรุ่งนี้"
        : day === addMinutes(now, -1440).slice(0, 10)
          ? "เมื่อวาน"
          : new Intl.DateTimeFormat("th-TH", {
              day: "numeric",
              month: "short",
              timeZone: "UTC",
            }).format(new Date(iso + "Z"))) +
    " " +
    iso.slice(-5)
  );
}
const names = [
  "Wang Li",
  "Chen Wei",
  "Li Jun",
  "Zhang Min",
  "อภิชา วัฒนากุล",
  "Liu Yang",
  "สมฤดี สุขสวัสดิ์",
  "Lin Mei",
  "Xu Jian",
  "Tang Ning",
  "กิตติ ธำรงชัย",
  "Yang Hui",
  "Fang Lei",
  "Cheng Yu",
  "Anita Chan",
  "Deng Lin",
  "ชัญญา พิริยะ",
  "Sun Tao",
  "Gao Xin",
  "Wu Xiang",
];
const given = [
  "Yun",
  "Qian",
  "Xia",
  "Ming",
  "Wei",
  "Min",
  "Shan",
  "Li",
  "Yue",
  "Hua",
];
const surnames = [
  "Zhao",
  "Guo",
  "Wu",
  "Zhou",
  "Hu",
  "Huang",
  "Xu",
  "Sun",
  "He",
  "Ma",
];
const companies = [
  "Jade River Capital",
  "Feng Group",
  "Mayfair Trading",
  "Eastbridge Ventures",
  "Siam Horizon",
  "Blue Lake Group",
  "Orchid Partners",
  "Long River Holdings",
  "Atlas Foods",
  "Pearl Industries",
];
export function initials(name: string) {
  return name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2);
}
function seedPerson(event: Meeting, n: number): Person {
  const i =
    event.id === "e1"
      ? n
      : event.id === "e2"
        ? (n + 7) % 100
        : n === 0
          ? 0
          : n + 100;
  const member = "M-" + String(i + 1).padStart(4, "0");
  const name =
    names[i] ??
    surnames[Math.floor((i - 20) / 10) % 10] +
      " " +
      given[i % 10] +
      (i >= 120
        ? " " + String.fromCharCode(65 + Math.floor((i - 120) / 10))
        : "");
  const lang = /^[ก-๙]/.test(name) ? "ไทย" : i % 3 === 2 ? "อังกฤษ" : "จีน";
  const owner =
    n < 12 || (n >= 15 && n < 19) || (n >= 20 && n % 2 === 0) ? "pim" : "nan";
  const pending = event.id === "e1" ? 20 : event.id === "e2" ? 11 : 16;
  const answer: Answer =
    n < pending ? "waiting" : n >= event.size - 10 ? "no" : "yes";
  const due =
    answer === "waiting"
      ? n >= pending - 5
        ? addMinutes(start, 270 + (n - (pending - 5)) * 90)
        : n === 0
          ? addMinutes(start, -30)
          : n === 1
            ? addMinutes(start, -15)
            : start
      : "";
  const contacted = n < 3 || n >= pending - 5 || n === 6;
  const calls: Note[] = contacted
    ? [
        {
          time: addMinutes(start, -1040 - n),
          by: people[owner],
          text:
            n === 0
              ? "รับสาย · ขอให้โทรกลับเวลา 10:00 น."
              : n === 1
                ? "ไม่รับสาย · นัดลองอีกครั้ง"
                : n === 2
                  ? "รับสาย · ขอเช็กตารางก่อน"
                  : answer === "waiting"
                    ? "รับสาย · รอตัดสินใจ"
                    : responses[answer],
          note: n === 0 ? "สะดวกคุยภาษาจีนช่วงเช้า สนใจรายละเอียดการเดินทาง" : "",
          ref: "seed",
        },
      ]
    : [];
  const tickets: Ticket[] =
    n === 1 && event.id === "e1"
      ? [
          {
            ref: "HD-001",
            owner,
            title: "ขอแผนที่จุดจอดรถ",
            body: "รบกวนส่งตำแหน่งที่จอดรถด้วยครับ",
            status: "รอทีมตอบ",
            messages: [
              {
                by: name,
                text: "รบกวนส่งตำแหน่งที่จอดรถด้วยครับ",
                time: addMinutes(start, -20),
              },
            ],
          },
        ]
      : [];
  return {
    num: n + 1,
    id: event.id + "-" + member,
    member,
    name,
    lang,
    company: companies[i % 10],
    phone:
      (lang === "ไทย" ? "+66 8X" : "+86 13X") + " •••• " + String(1201 + i),
    available: n === 0 ? "09:00–12:00" : "09:00–17:00",
    owner,
    assigned: owner,
    sent: ![3, 30, 51].includes(n),
    answer,
    via: answer === "waiting" ? "" : "แอปสมาชิก · 20 ธ.ค.",
    due,
    reason:
      n < 2 || n >= pending - 5
        ? "นัดโทรกลับ"
        : !contacted
          ? "ยังไม่เคยโทร"
          : "รอคำตอบ",
    purpose: "attendance",
    calls,
    tickets,
    deals: [],
    rev: 0,
  };
}
export function seed(): DB {
  return {
    time: start,
    drafts: {},
    rooms: Object.fromEntries(
      events.map((event) => [
        event.id,
        {
          members: Array.from({ length: event.size }, (_, n) =>
            seedPerson(event, n),
          ),
          cancelled: false,
          title: event.title,
          day: event.date,
          changes: 0,
        },
      ]),
    ),
  };
}
export function readDB(): DB {
  const value = localStorage.getItem(storageKey);
  return value ? JSON.parse(value) : seed();
}
export function emptyDraft(rev: number): Draft {
  return {
    outcome: "",
    answer: "",
    note: "",
    follow: false,
    when: "",
    purpose: "attendance",
    reason: "",
    request: false,
    topic: "",
    detail: "",
    existing: "",
    action: uid(),
    revision: rev,
  };
}
export function bucket(p: Person, now: string): Tab {
  return !p.due || p.paused ? "done" : p.due > now ? "later" : "now";
}
export const allowed = (role: Role, p: Person) =>
  role === "lead" || p.assigned === role;
export function reply(p: Person, status: Answer, db: DB) {
  p.answer = status;
  p.via = "แอปสมาชิก · " + format(db.time, "2026-12-01T00:00");
  if (p.purpose === "attendance") {
    p.due = "";
    p.reason = "";
    if (!p.paused) p.review = false;
  }
  p.rev++;
}
export function dbOwner(p: Person, d: Draft, role: Role) {
  return d.receiver || (role === "lead" ? p.assigned : role);
}
function changeOwner(p: Person, to: Owner) {
  if (p.owner !== to)
    p.ownerNotice =
      "เปลี่ยนผู้ดูแลของคุณจาก" + people[p.owner] + " เป็น" + people[to] + " แล้ว";
  p.owner = to;
}
export function transfer(p: Person, to: Owner) {
  p.assigned = to;
  changeOwner(p, to);
  p.tickets.forEach((ticket) => {
    ticket.owner = to;
  });
  delete p.claim;
  p.rev++;
}
// One-time call delegation leaves case ownership intact. A staffing change moves all open work.
export function handover(db: DB, from: Owner) {
  const to = from === "pim" ? "nan" : "pim";
  for (const r of Object.values(db.rooms))
    for (const p of r.members) {
      if (p.assigned === from || p.owner === from) {
        if (p.assigned === from) p.assigned = to;
        if (p.owner === from) changeOwner(p, to);
        if (p.claim?.endsWith("/" + from)) delete p.claim;
        p.rev++;
      }
      for (const t of p.tickets) if (t.owner === from) t.owner = to;
    }
  for (const draft of Object.values(db.drafts))
    if (draft.receiver === from) draft.receiver = to;
  db.suspended = from;
}
export function openRequest(p: Person, d: Draft, now: string, role: Role) {
  if (p.tickets.some((t) => t.messages.some((m) => m.ref === d.action))) return;
  const msg = {
    time: now,
    by: people[role],
    text: d.detail.trim() || d.topic.trim(),
    ref: d.action,
  };
  const t = p.tickets.find((t) => t.ref === d.existing);
  if (t) {
    t.messages.unshift(msg);
    t.status = "รอทีมตอบ";
  } else
    p.tickets.unshift({
      ref: "HD-" + p.id + "-" + (p.tickets.length + 1),
      owner: dbOwner(p, d, role),
      title: d.topic.trim(),
      body: msg.text,
      status: "รอทีมตอบ",
      messages: [msg],
    });
}
export function logCall(p: Person, d: Draft, db: DB, role: Role) {
  if (!d.outcome || p.calls.some((c) => c.ref === d.action)) return;
  if (d.outcome === "answered" && d.answer && d.answer !== "waiting") {
    p.answer = d.answer;
    p.via =
      "โทรศัพท์ · " +
      people[role] +
      " " +
      format(d.actualTime || db.time, "2026-12-01T00:00");
  }
  const follow =
    d.follow &&
    (d.purpose === "other" || p.answer === "waiting") &&
    d.outcome !== "wrong";
  const status =
    d.outcome === "answered" && d.answer
      ? " · " + (d.answer === "waiting" ? "ยังไม่ตัดสินใจ" : responses[d.answer])
      : "";
  const note = d.note.trim();
  const description =
    results[d.outcome] +
    status +
    (follow
      ? " · นัด " + format(d.when, "2026-12-01T00:00") + " " + d.reason
      : "");
  p.calls.unshift({
    time: d.actualTime || db.time,
    by: people[role],
    text: description,
    note,
    ref: d.action,
  });
  p.due = follow ? d.when : "";
  p.purpose = follow ? d.purpose : "attendance";
  p.reason = follow ? d.reason.trim() || "นัดโทรกลับ" : "";
  p.paused = d.outcome === "wrong";
  p.review = p.paused || (!follow && p.answer === "waiting");
  p.rev++;
  delete p.claim;
}
