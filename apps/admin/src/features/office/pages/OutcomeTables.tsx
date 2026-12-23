import { Table as MantineTable, Anchor as MantineAnchor } from "@mantine/core";
import { useOffice } from "../lib/context";
import { useState } from "react";
import type { Journey, Pulse } from "@c2t/types/office";
import { Tabs } from "../components/Controls";

import {
  names,
  measures,
  waitHeading,
  waitCells,
  ratingHead,
} from "../lib/outcomes";
export function Outcomes({ data }: { data: Journey }) {
  const { go } = useOffice();
  const [view, select] = useState("months");
  const months = view === "months";
  const rows = months ? data.months : data.channels;
  return (
    <>
      <div className="op-reportline">
        <h3>จากคำขอถึงผลดีล</h3>
        <Tabs
          tabs={[
            { id: "months", label: "เดือนเริ่มคำขอ" },
            { id: "sources", label: "ช่องทางที่มา" },
          ]}
          active={view}
          onChange={select}
        />
      </div>
      {rows.length > 0 && (
        <div className="op-tablewrap">
          <MantineTable className="op-grid" aria-label="ผลคำขอ">
            <MantineTable.Thead>
              <MantineTable.Tr>
                <MantineTable.Th>{months ? "เปิดเรื่อง" : "ที่มา"}</MantineTable.Th>
                {names.map((n) => (
                  <MantineTable.Th key={n}>{n}</MantineTable.Th>
                ))}
              </MantineTable.Tr>
            </MantineTable.Thead>
            <MantineTable.Tbody>
              {rows.map((r) => (
                <MantineTable.Tr key={r.name}>
                  <MantineTable.Td>{r.name}</MantineTable.Td>
                  {measures(r).map((v, i) => (
                    <MantineTable.Td key={names[i]}>{v}</MantineTable.Td>
                  ))}
                </MantineTable.Tr>
              ))}
            </MantineTable.Tbody>
          </MantineTable>
        </div>
      )}
      {data.limited && <p className="op-note">ซ่อนแถวที่มีสมาชิกน้อยกว่า 5 คน</p>}
      {!rows.length && !data.limited && (
        <p className="op-note">ยังไม่มีคำขอในรุ่นนี้</p>
      )}
      {rows.length > 0 && (
        <p className="op-note">
          นับคนไม่ซ้ำในแต่ละแถว เรื่องหนึ่งผ่านได้หลายขั้น รวมเรื่องที่ RM เปิดเองด้วย โดย
          “สรุปโจทย์” เริ่มเมื่อส่งขออนุญาตจากสมาชิก
        </p>
      )}
      {data.waiting.length > 0 && (
        <>
          <h3 className="op-wait-title">เรื่องที่ยังรอคนรับช่วง</h3>
          <div className="op-tablewrap">
            <MantineTable className="op-grid" aria-label="เวลารอในแต่ละขั้น">
              <MantineTable.Thead>
                <MantineTable.Tr>
                  {waitHeading.map((t) => (
                    <MantineTable.Th key={t}>{t}</MantineTable.Th>
                  ))}
                </MantineTable.Tr>
              </MantineTable.Thead>
              <MantineTable.Tbody>
                {data.waiting.map((entry) => (
                  <MantineTable.Tr key={entry.name}>
                    {waitCells(entry).map((v, i) => (
                      <MantineTable.Td key={waitHeading[i]}>
                        {!i && entry.records?.length === entry.count ? (
                          <MantineAnchor
                            component="button"
                            type="button"
                            className="op-link"
                            onClick={() =>
                              go({
                                view:
                                  entry.key === "pickup" ? "deals" : "needs",
                                filter: "journey-" + entry.key,
                                from: "report",
                              })
                            }
                          >
                            {v}
                          </MantineAnchor>
                        ) : (
                          v
                        )}
                      </MantineTable.Td>
                    ))}
                  </MantineTable.Tr>
                ))}
              </MantineTable.Tbody>
            </MantineTable>
          </div>
          <p className="op-note">
            นับเวลาจริงรวมวันหยุด ตัดรายการที่ขาดเวลาเริ่มขั้นออกจากการคำนวณเวลา
          </p>
        </>
      )}
    </>
  );
}

export function Ratings({ polls }: { polls: Pulse[] }) {
  return (
    <>
      <div className="op-reportline">
        <h2>ความเห็นรายข้อ</h2>
      </div>
      <div className="op-tablewrap">
        <MantineTable className="op-grid" aria-label="คะแนนแบบสำรวจรายข้อ">
          <MantineTable.Thead>
            <MantineTable.Tr>
              {ratingHead.map((n) => (
                <MantineTable.Th key={n}>{n}</MantineTable.Th>
              ))}
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {polls.flatMap((p) =>
              p.ratings.map((q, n) => (
                <MantineTable.Tr key={p.id + n}>
                  <MantineTable.Td className="op-question-title">
                    {q.name}
                    <small>{p.title}</small>
                  </MantineTable.Td>
                  <MantineTable.Td>{q.shown}</MantineTable.Td>
                  <MantineTable.Td>{q.count}</MantineTable.Td>
                  <MantineTable.Td>{q.shown - q.count}</MantineTable.Td>
                  {q.distribution.map((count, i) => (
                    <MantineTable.Td key={i}>
                      <span
                        className="op-dist"
                        style={{
                          backgroundSize: (100 * count) / q.count + "% 100%",
                        }}
                      >
                        {count}
                      </span>
                    </MantineTable.Td>
                  ))}
                  <MantineTable.Td>
                    <strong>{(q.sum / q.count).toFixed(2)}</strong>
                  </MantineTable.Td>
                </MantineTable.Tr>
              )),
            )}
          </MantineTable.Tbody>
        </MantineTable>
      </div>
      <p className="op-note">
        นับจากแบบที่ส่งแล้วและเข้าเงื่อนไขของข้อนั้น แสดงเมื่อมีอย่างน้อย 5 คำตอบ
        แบบไม่ระบุชื่อจะแสดงเมื่อปิดรอบ
      </p>
    </>
  );
}
