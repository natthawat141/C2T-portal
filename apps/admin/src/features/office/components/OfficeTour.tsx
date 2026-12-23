import { useCallback, useState } from "react";
import { Tour, type Transport, type SummaryRow } from "@c2t/guide/tour";
import { api } from "../services/http";
import { training } from "../lib/training";
import { useOffice } from "../lib/context";
import type { OfficeContext } from "@c2t/types/office";

function Aggregate({ actor }: { actor: OfficeContext }) {
  const { d } = useOffice();
  const [rows, read] = useState<SummaryRow[]>();
  const [error, warn] = useState(false);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) {
          warn(false);
          api
            .tourSummary<SummaryRow[]>(actor)
            .then(read)
            .catch(() => warn(true));
        }
      }}
    >
      <summary>จุดที่ผู้ใช้หยุดเรียนในรุ่นนี้</summary>
      {error ? (
        "โหลดข้อมูลไม่สำเร็จ"
      ) : !rows ? (
        "กำลังอ่านข้อมูล"
      ) : rows.length === 0 ? (
        "ยังไม่มีคนเริ่มทัวร์"
      ) : (
        <>
          <small>
            สถานะล่าสุดของแต่ละบัญชีตามบทบาท การหยุดอาจเกิดจากข้ามหรือเปลี่ยนหน้า
          </small>
          <table>
            <thead>
              <tr>
                <th>บทบาท</th>
                <th>ขั้น</th>
                <th>สถานะ</th>
                <th>คน</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>
                    {r.surface === "inbox"
                      ? "แชต"
                      : (d.matrix.find((x) => x.role === r.role)?.title ??
                        r.role)}
                  </td>
                  <td>{r.state === "done" ? "—" : r.step + 1}</td>
                  <td>
                    {
                      {
                        active: "ยังไม่จบ",
                        skipped: "ข้าม",
                        done: "จบแล้ว",
                        stuck: "ติดขั้นนี้",
                      }[r.state]
                    }
                  </td>
                  <td>{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </details>
  );
}
export default function OfficeTour({
  guide,
  hidden,
}: {
  guide: () => void;
  hidden: boolean;
}) {
  const env = useOffice();
  const { d, q, session, go } = env;
  const { role, grant, cohort } = d.context;
  const send = useCallback<Transport>(
    (input) => api.tour({ cohort, grant }, "office", input),
    [cohort, grant],
  );
  const isMember = role === "M";
  const coordinator = d.staff.find((s) => s.id === d.cohort.coordinator)?.name;
  return (
    <Tour
      {...training(env)}
      scope={JSON.stringify(["office", session.user, cohort, grant])}
      member={isMember}
      disabled={hidden}
      transport={send}
      guide={guide}
      page={
        q.view +
        (q.view === "portal"
          ? "-" +
            ([
              "learning",
              "notices",
              "cases",
              "needs",
              "feed",
              "profile",
            ].includes(q.tab ?? "")
              ? q.tab
              : "calendar")
          : q.id
            ? "-detail"
            : "")
      }
      support={
        isMember && d.context.pages.includes("chats")
          ? () => go({ view: "chats", tab: "direct" })
          : undefined
      }
      contact={
        "แจ้ง" +
        (coordinator || "ผู้ประสานงานประจำรุ่น") +
        " ระบุชื่อหน้า รุ่น และขั้นตอนที่ติด หากเป็นปัญหาสิทธิ์ให้ผู้ดูแลตรวจบทบาทและวันหมดอายุ หลีกเลี่ยงการส่งข้อมูลส่วนตัวของสมาชิก"
      }
      extra={role === "X" ? <Aggregate actor={d.context} /> : undefined}
    />
  );
}
