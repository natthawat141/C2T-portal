import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import type { Meeting, Invite } from "@c2t/types/office";
import { useOffice, byId, dateTime, reason } from "../lib/context";
import { personName } from "../lib/work";
import { Button } from "./Controls";
import "./paper-roster.css";

type Sheet = {
  title: string;
  time: string;
  asOf: string;
  rows: { name: string; code: string }[];
};

export function PaperRoster({
  meeting,
  items,
}: {
  meeting: Meeting;
  items: Invite[];
}) {
  const { d, can, edit, run } = useOffice();
  const [sheet, setSheet] = useState<Sheet>();
  const canPrint = can("attendance.backup");
  useEffect(() => {
    if (!sheet || !canPrint) return;
    const clean = () => setSheet(undefined);
    window.addEventListener("afterprint", clean, { once: true });
    const id = requestAnimationFrame(() => window.print());
    const timeout = window.setTimeout(clean, 120000);
    return () => {
      window.removeEventListener("afterprint", clean);
      cancelAnimationFrame(id);
      window.clearTimeout(timeout);
    };
  }, [sheet, canPrint]);
  if (
    !items.length ||
    !canPrint ||
    meeting.state !== "published" ||
    meeting.checkin === "closed"
  )
    return null;
  const print = () =>
    edit({
      title: "พิมพ์ทะเบียนสำรอง",
      note: (
        <>
          <p>
            {meeting.title} · รุ่น {d.cohort.number} · {items.length} คน
          </p>
          <p>
            มีเฉพาะชื่อและรหัสผู้เรียนทุกคนในนัดนี้ ใช้เมื่อระบบขัดข้อง
            เก็บไว้กับเจ้าหน้าที่ประจำจุดและรวบรวมทุกฉบับหลังจบงาน
          </p>
          <p>
            หลังปิดเช็กชื่อ ให้บันทึกยอดบนใบสำรองให้ครบแล้วกดตรวจยอด
            แม้จะยกเลิกการพิมพ์หรือไม่ได้ใช้เอกสาร
          </p>
        </>
      ),
      submit: "เตรียมพิมพ์",
      save: async () => {
        const res = await run(
          "attendance.backup",
          { event: meeting.id },
          d.version,
        );
        if (!res) return null;
        setSheet({
          title: "รุ่น " + d.cohort.number + " · " + meeting.title,
          time: dateTime(meeting.starts),
          asOf: dateTime(d.now),
          rows: items.map((r) => ({
            code: byId(d.people, r.person)?.student || "—",
            name: personName(d, r.person),
          })),
        });
        return res;
      },
    });
  return (
    <>
      <Button icon={Printer} onClick={print}>
        ใบสำรอง
      </Button>
      {sheet &&
        createPortal(
          <section className="office-paper-roster" aria-hidden="true">
            <table>
              <thead>
                <tr>
                  <th colSpan={6}>
                    <strong>{sheet.title}</strong>
                    <br />
                    {sheet.time} · รายชื่อ ณ {sheet.asOf} · {sheet.rows.length} คน
                    <br />
                    เจ้าหน้าที่ __________________ จุดลงทะเบียน __________________
                    แผ่นที่ ______
                  </th>
                </tr>
                <tr>
                  <th>ลำดับ</th>
                  <th>รหัสผู้เรียน</th>
                  <th>ชื่อ</th>
                  <th>เวลามาถึง</th>
                  <th>ผลเช็กชื่อ</th>
                  <th>ลงระบบแล้ว</th>
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{r.code}</td>
                    <td>{r.name}</td>
                    <td />
                    <td />
                    <td />
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={6}>
                    เฉพาะทีมลงทะเบียน · ตรวจชื่อและรหัสก่อนลงผล ·
                    ส่งคืนผู้คุมรอบทันทีเมื่อกระทบยอดเสร็จ
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>,
          document.body,
        )}
    </>
  );
}

export function ReconcileRoster({
  meeting,
  items,
}: {
  meeting: Meeting;
  items: Invite[];
}) {
  const { can, d, edit, run } = useOffice();
  if (!meeting.paperDue) return null;
  const count = items.filter((x) => !x.attendance).length;
  const closed = meeting.checkin === "closed";
  const ready = closed && !count;
  const confirm = () =>
    edit({
      title: "ตรวจยอดใบสำรอง",
      note: (
        <>
          <p>
            {meeting.title} · รุ่น {d.cohort.number}
          </p>
          <p>
            มาจริง{" "}
            {
              items.filter(
                (x) => x.attendance === "present" || x.attendance === "late",
              ).length
            }{" "}
            จาก {items.length} คน · เช็กชื่อครบแล้ว
          </p>
          <p>ตรวจทุกฉบับกับยอดในระบบก่อนยืนยัน หากไม่ได้ใช้ใบสำรองให้บันทึกไว้ด้วย</p>
        </>
      ),
      fields: [{ ...reason, label: "ผลการตรวจและผู้รับคืนใบสำรอง" }],
      submit: "ยืนยันว่าตรงกัน",
      save: (v) =>
        run(
          "attendance.reconcile",
          { event: meeting.id, reason: v.reason },
          d.version,
        ),
    });
  return (
    <div className="paper-due">
      <span>
        รอตรวจใบสำรอง ·{" "}
        {ready
          ? "ตรวจยอดก่อนประกาศผล"
          : !closed
            ? "ปิดเช็กชื่อแล้วตรวจยอดกับทะเบียน"
            : "ยังไม่บันทึก " + count + " คน"}
      </span>
      {can("attendance.reconcile") && ready && (
        <Button onClick={confirm}>ตรวจยอดใบสำรอง</Button>
      )}
    </div>
  );
}
