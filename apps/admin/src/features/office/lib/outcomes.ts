import type { Journey, OutcomeRow, Pulse } from "@c2t/types/office";
export const names = [
  "คนไม่ซ้ำ",
  "เรื่อง",
  "ขอให้ติดต่อ",
  "สรุปโจทย์",
  "อนุญาต",
  "ส่งต่อ",
  "BD รับ",
  "ชนะ",
  "แพ้",
  "ถอน",
];
export const measures = (x: OutcomeRow) => [
  x.people,
  x.requests,
  x.callback,
  x.confirmed,
  x.consent,
  x.referred,
  x.pickedUp,
  x.won,
  x.lost,
  x.withdrawn,
];
export const waitHeading = [
  "ขั้นที่ค้าง",
  "จำนวนเรื่อง",
  "มีเวลาครบ",
  "มัธยฐาน (ชม.)",
  "นานที่สุด (ชม.)",
];
export const waitCells = (r: Journey["waiting"][number]) => [
  r.name,
  r.count,
  r.timed,
  r.median ?? "—",
  r.oldest ?? "—",
];
export function journeyCsv(data: Journey) {
  return [
    ["เดือนเริ่มคำขอ", ...names],
    ...data.months.map((r) => [r.name, ...measures(r)]),
    ["ช่องทาง", ...names],
    ...data.channels.map((r) => [r.name, ...measures(r)]),
    waitHeading,
    ...data.waiting.map(waitCells),
    ...data.speed.map((x) => [x.name, x.value, x.unit || "", x.note || ""]),
  ];
}
const levels = [1, 2, 3, 4, 5];
export const ratingHead = [
  "คำถาม",
  "เข้าเงื่อนไข",
  "ตอบ",
  "ข้าม",
  ...levels.map((n) => n + " คะแนน"),
  "เฉลี่ย",
];
export function ratingsCsv(polls: Pulse[]) {
  return [
    ["รอบ", ...ratingHead],
    ...polls.flatMap((p) =>
      p.ratings.map((q) => [
        p.title,
        q.name,
        q.shown,
        q.count,
        q.shown - q.count,
        ...q.distribution,
        (q.sum / q.count).toFixed(2),
      ]),
    ),
  ];
}
