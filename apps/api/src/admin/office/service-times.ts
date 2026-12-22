import type { Dimension, ServiceHours } from "@c2t/types/office";
import { type Ctx, assert, check, now } from "./facts.js";
import type { Input } from "./input.js";

export type Stamp = { enrollmentId: string; author: string; createdAt: Date };
const minute = 60000,
  day = 86400000,
  zone = 7 * 60 * minute;
const clock = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

export function setServiceHours(c: Ctx, p: Input) {
  check(["X", "L"].includes(c.a.role));
  p.text("reason", 400);
  const days = p.ids("days", false, 7);
  const start = p.text("start", 5),
    end = p.text("end", 5);
  const valid = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  assert(
    days.every((d) => /^[0-6]$/.test(d)) &&
      valid(start) &&
      valid(end) &&
      end > start,
    "เลือกวันและเวลาเปิดก่อนเวลาปิดในวันเดียวกัน (เวลาไทย)",
  );
  const dates = p
    .text("dates", 3500, true)
    .split(/[\s,]+/)
    .filter(Boolean);
  assert(
    dates.every(
      (s) =>
        /^\d{4}-\d{2}-\d{2}$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().slice(0, 10) === s,
    ),
    "ระบุวันหยุดตามรูปแบบ YYYY-MM-DD",
  );
  const hours: ServiceHours = {
    start,
    end,
    days,
    dates: [...new Set(dates)].sort(),
    since: now(),
  };
  const current = c.f.get<ServiceHours>("service", "hours");
  assert(
    !current ||
      start !== current.start ||
      end !== current.end ||
      days.slice().sort().join() !== current.days.slice().sort().join() ||
      hours.dates.join() !== current.dates.join(),
    "เวลาบริการยังไม่เปลี่ยน",
  );
  if (current) c.f.set("serviceHistory", current.since, current);
  c.f.set("service", "hours", hours);
  return { message: "บันทึกเวลาบริการรุ่นนี้ เริ่มนับกับข้อความใหม่แล้ว" };
}
export function workingTime(from: number, to: number, h: ServiceHours) {
  if (to <= from) return 0;
  let ms = 0;
  for (
    let midnight = Math.floor((from + zone) / day) * day - zone;
    midnight < to;
    midnight += day
  ) {
    const date = new Date(midnight + zone);
    if (
      !h.days.includes(String(date.getUTCDay())) ||
      h.dates.includes(date.toISOString().slice(0, 10))
    )
      continue;
    const opens = midnight + clock(h.start) * minute,
      closes = midnight + clock(h.end) * minute;
    ms += Math.max(0, Math.min(to, closes) - Math.max(from, opens));
  }
  return ms;
}
// A series of consecutive member messages is one wait. Reassignment, read
// receipts and other system entries do not answer it or reset its age.
export function turns(messages: Stamp[]) {
  const open = new Map<string, number>(),
    closed: { person: string; from: number; to: number }[] = [];
  for (const row of messages) {
    const id = row.enrollmentId,
      at = row.createdAt.getTime();
    if (row.author === "member" && !open.has(id)) open.set(id, at);
    if (row.author === "staff" && open.has(id)) {
      const from = open.get(id)!;
      if (at >= from) closed.push({ person: id, from, to: at });
      open.delete(id);
    }
  }
  return { open, closed };
}
export async function responseStats(
  c: Ctx,
  time: number,
  percentile: (v: number[], q: number) => number | undefined,
) {
  const h = c.f.get<ServiceHours>("service", "hours");
  const messages = await c.tx.careMessage.findMany({
    where: {
      enrollment: { cohortId: c.cohort, status: "approved" },
      author: { in: ["member", "staff"] },
    },
    orderBy: { seq: "asc" },
    select: { enrollmentId: true, createdAt: true, author: true },
  });
  const { open, closed } = turns(messages);
  const recent = closed.filter((x) => x.to >= time - 30 * day && x.to <= time);
  const rows: Dimension[] = [
    {
      id: "pendingChats",
      name: "รอเจ้าหน้าที่ตอบในแชต RM",
      value: open.size,
      unit: "ห้อง",
      note: "นับตั้งแต่ข้อความแรกที่ยังไม่ได้ตอบ",
    },
    {
      id: "answeredChats",
      name: "ตอบสมาชิกแล้วใน 30 วัน",
      value: recent.length,
      unit: "รอบ",
      note:
        new Set(recent.map((x) => x.person)).size +
        " คนไม่ซ้ำ · รวมข้อความต่อเนื่องเป็นรอบเดียว",
    },
  ];
  if (open.size) {
    const first = Math.min(...open.values());
    rows.push({
      id: "longestChat",
      name: "รอแชตนานที่สุด",
      value: Math.max(0, Math.floor((time - first) / minute)),
      unit: "นาที",
      note: "เวลาจริง รวมช่วงปิดบริการ",
    });
  }
  function times(values: number[], key: string, title: string, note: string) {
    if (!values.length) return;
    const elapsed = values.map((v) => v / minute);
    rows.push({
      id: key + "p50",
      name: title + " · ค่ากลาง",
      value: percentile(elapsed, 0.5)!,
      unit: "นาที",
      note: note + " · " + values.length + " รอบ",
    });
    if (values.length >= 10)
      rows.push({
        id: key + "p90",
        name: title + " · 90% ได้รับคำตอบภายใน",
        value: percentile(elapsed, 0.9)!,
        unit: "นาที",
        note: "ไม่รวมรอบที่ยังรออยู่",
      });
  }
  times(
    recent.map((x) => x.to - x.from),
    "elapsed",
    "เวลาถึงคำตอบแรก",
    "30 วันล่าสุด รวมช่วงปิดบริการ",
  );
  if (h) {
    const eligible = recent.filter((x) => x.from >= Date.parse(h.since));
    times(
      eligible.map((x) => workingTime(x.from, x.to, h)),
      "service",
      "เฉพาะเวลาบริการ",
      "เฉพาะรอบใหม่หลังตั้งเวลา",
    );
  }
  const reopens = await c.tx.staffAction.count({
    where: { cohortId: c.cohort, action: "case.reopen" },
  });
  rows.push({
    id: "reopenedCases",
    name: "เจ้าหน้าที่เปิดเคสซ้ำ",
    value: reopens,
    unit: "ครั้ง",
    note: "ไม่นับการคุยทั่วไปในแชต",
  });
  return { hours: h, rows };
}
