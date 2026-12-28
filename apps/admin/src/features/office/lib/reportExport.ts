import { ratingsCsv, journeyCsv } from "./outcomes";
import type { OfficeData } from "@c2t/types/office";
import { byId, fullDate, label } from "./context";
import { type Breakdown } from "./report";
import { confirmedLeave, workName } from "./reportLabels";

export function reportRows(
  workspace: OfficeData,
  summary: Breakdown,
  tab: string,
): (string | number)[][] {
  const insights = workspace.insights!;
  if (tab === "compare")
    return [
      ["รุ่น", "ผู้เรียน", "คาบบังคับ", "มา", "สิทธิ์เรียน", "ตอบ", "สิทธิ์ตอบ"],
      ...insights.history.map((r) => [
        r.name,
        r.approved,
        r.lessons,
        r.returns.count,
        r.returns.base,
        r.answers.count,
        r.answers.base,
      ]),
    ];
  if (tab === "events" || tab === "overview")
    return [
      [
        "กิจกรรม",
        "เวลาไทย",
        "สถานะ",
        "ประเภท",
        "มีสิทธิ์",
        "มาจริง",
        "ยืนยัน",
        "มาตามนัด",
        "ยืนยันแล้วขาด (ไม่รวมลา)",
        "ยืนยันแล้วลา",
        "มาเพิ่ม",
        "ลา",
        "ขาด",
        "รอตรวจ",
        "ตอบแบบ",
        "สิทธิ์ตอบ",
      ],
      ...(tab === "overview" ? summary.closed : summary.lessons).map((x) => [
        x.title,
        fullDate(x.starts),
        workName(x.state),
        x.required ? "บังคับ" : "สมัครใจ",
        x.eligible,
        x.present,
        x.confirmed,
        x.state === "closed" ? x.kept : "",
        x.state === "closed" ? x.missed : "",
        x.state === "closed" ? confirmedLeave(x) : "",
        x.state === "closed" ? x.present - x.kept : "",
        x.leave,
        x.absent,
        x.unknown,
        x.survey.count,
        x.survey.base,
      ]),
    ];
  if (tab === "surveys")
    return [
      ["รอบ", "กิจกรรม", "สถานะ", "ตอบ", "ผู้รับ", "ค้าง"],
      ...summary.responses.map((x) => [
        x.title,
        byId(summary.lessons, x.event)?.title || "",
        label(x.state),
        x.completed,
        x.sent,
        x.sent - x.completed,
      ]),
      ...(summary.responses.some((v) => v.ratings.length)
        ? ratingsCsv(summary.responses)
        : []),
    ];
  if (tab === "other")
    return [
      ["หมวด", "รายการ", "จำนวน", "ฐาน"],
      ...workspace.metrics.map((x) => [
        x.category,
        x.label,
        x.value,
        x.total ?? "",
      ]),
    ];
  const metrics =
    tab === "service"
      ? [...insights.tasks, ...(insights.service?.rows || [])]
      : tab === "business"
        ? insights.business
        : tab === "groups"
          ? insights.community
          : insights.engagement;
  const rows: (string | number)[][] = [
    ["รายการ", "จำนวน", "ฐาน", "หน่วย", "รายละเอียด"],
    ...metrics.map((r) => [
      r.name,
      r.value,
      r.total ?? "",
      r.unit || "",
      r.note || "",
    ]),
  ];
  if (tab === "groups")
    for (const g of insights.groups)
      rows.push([
        g.name,
        g.presence.count,
        g.presence.base,
        "ครั้ง",
        "เข้าร่วม " +
          g.visitors +
          " คน · เจ้าภาพ " +
          g.hosts +
          " งาน · คนนอกกลุ่ม " +
          g.external +
          " ครั้ง",
      ]);
  if (tab === "retention")
    for (const t of insights.alumni)
      rows.push(["กลับมาใช้งานเดือนที่ " + t.month, t.returned, t.people, "คน", ""]);
  if (tab === "business" && insights.journey)
    rows.push(...journeyCsv(insights.journey));
  if (tab === "business")
    for (const t of [...insights.stages, ...insights.losses])
      rows.push([label(t.label), t.count, "", "ดีล", ""]);
  return rows;
}
