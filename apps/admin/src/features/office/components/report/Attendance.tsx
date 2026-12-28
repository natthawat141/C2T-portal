import {
  Table as MantineTable,
  TextInput,
  Checkbox,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { useState } from "react";
import { Search, Check, Minus, Clock3, X } from "lucide-react";
import type { LessonResult } from "@c2t/types/office";
import { useOffice, byId, day, fullDate, label } from "../../lib/context";
import { here, type Breakdown } from "../../lib/report";
import { useAssignment } from "../../lib/assign";
import { Header, Button, Name, Badge, Tabs } from "../Controls";
import { List } from "../List";
import { workName } from "../../lib/reportLabels";

export function Roster({ b, e }: { b: Breakdown; e: LessonResult }) {
  const { q, d, go, patch, can } = useOffice();
  const assign = useAssignment();
  const people = new Map(d.people.map((p) => [p.id, p]));
  const rows = b.rows.filter((r) => r.event === e.id && people.has(r.person));
  const absent = (r: (typeof rows)[number]) => r.attendance === "absent";
  const done = e.state === "closed";
  const filter = q.filter || "all";
  const options = [
    { id: "all", name: "ทุกคน", match: () => true },
    {
      id: "missed",
      name: "ยืนยันแล้วไม่มา",
      match: (i: (typeof rows)[number]) =>
        done && i.rsvp === "yes" && absent(i),
    },
    {
      id: "walkin",
      name: "มาโดยไม่ได้ยืนยัน",
      match: (i: (typeof rows)[number]) => done && i.rsvp !== "yes" && here(i),
    },
    ...["absent", "late", "excused", "unknown"].map((id) => ({
      id,
      name: id === "unknown" ? "รอตรวจ" : label(id),
      match: (i: (typeof rows)[number]) =>
        id === "unknown" ? !i.attendance : i.attendance === id,
    })),
  ];
  const matches = options.find((v) => v.id === filter) || options[0];
  const back = q.from === "overview" ? "overview" : "events";
  return (
    <>
      <Header
        back={{
          view: "report",
          tab: back,
          start: q.start,
          end: q.end,
          kind: q.kind,
        }}
        title={e.title}
      >
        {d.context.pages.includes("attendance") && (
          <Button onClick={() => go({ view: "attendance", event: e.id })}>
            เปิดเช็กชื่อ
          </Button>
        )}
      </Header>
      <div className="op-heading">
        รุ่น {d.cohort.number} · {fullDate(e.starts)} · {workName(e.state)} ·
        มาแล้ว {e.present} จาก {e.eligible} คน
      </div>
      <Tabs
        tabs={options.map((v) => ({
          id: v.id,
          label: v.name,
          count: rows.filter(v.match).length,
        }))}
        active={matches.id}
        onChange={(id) => patch({ filter: id, query: undefined })}
      />
      <List
        tableId={"attendees-" + e.id + "-" + filter}
        key={filter}
        rows={rows.filter(matches.match)}
        columns={[
          {
            id: "member",
            name: "ผู้เรียน",
            width: 182,
            value: (i) => people.get(i.person)!.name,
            cell: (i) => (
              <Name
                value={people.get(i.person)!.name}
                secondary={people.get(i.person)!.student}
              />
            ),
          },
          {
            id: "rsvp",
            name: "ตอบรับ",
            value: (i) => label(i.rsvp),
            cell: (i) => <Badge value={i.rsvp} />,
          },
          {
            id: "result",
            name: "เข้าเรียน",
            value: (i) => label(i.attendance),
            cell: (i) =>
              i.attendance ? <Badge value={i.attendance} /> : "รอตรวจ",
          },
          {
            id: "rm",
            name: "ผู้ดูแล",
            value: (i) => people.get(i.person)!.assigned,
            cell: (i) => people.get(i.person)!.assigned || "—",
          },
          {
            id: "tasks",
            name: "ติดตาม",
            cell: (i) => {
              const t = d.tasks.find(
                (t) =>
                  t.person === i.person &&
                  t.event === e.id &&
                  !["done", "cancelled"].includes(t.state),
              );
              return t ? (
                <Button
                  kind="flat"
                  onClick={() => go({ view: "tasks", id: t.id })}
                >
                  ดูงานที่มีอยู่
                </Button>
              ) : (
                <Button
                  kind="flat"
                  onClick={() => go({ view: "members", id: i.person })}
                >
                  ดูประวัติ
                </Button>
              );
            },
          },
        ]}
        bulk={
          can("task.assign") && done
            ? (selected, clear) => {
                const valid = selected.filter((i) =>
                  filter === "missed"
                    ? i.rsvp === "yes" && absent(i)
                    : i.attendance === "absent",
                );
                return (
                  <Button
                    kind="primary"
                    disabled={valid.length !== selected.length}
                    onClick={() =>
                      assign(
                        valid.map((i) => people.get(i.person)!),
                        filter === "missed" ? "missed" : "attendance",
                        e.id,
                        "ติดตามหลังขาด · " + e.title,
                        clear,
                      )
                    }
                  >
                    {valid.length !== selected.length
                      ? "เลือกเฉพาะผู้ขาดเรียน"
                      : "มอบหมาย " + valid.length + " คน"}
                  </Button>
                );
              }
            : undefined
        }
        onOpen={(r) => go({ view: "members", id: r.person })}
        placeholder="ค้นหาสมาชิกหรือผู้ดูแล"
        empty="ไม่มีรายชื่อในกลุ่มนี้"
      />
    </>
  );
}

export function Matrix({ b }: { b: Breakdown }) {
  const { q, patch, go, can } = useOffice();
  const assign = useAssignment();
  const [picked, set] = useState<string[]>([]);
  const [text, search] = useState("");
  const risk = q.filter === "risk";
  const data = b.members
    .filter(
      (m) =>
        (!risk || m.streak >= 2) &&
        [m.person.student, m.person.name, m.person.assigned]
          .join(" ")
          .toLowerCase()
          .includes(text.toLowerCase()),
    )
    .sort(
      (a, b) =>
        b.streak - a.streak ||
        a.count / a.total - b.count / b.total ||
        a.person.student.localeCompare(b.person.student),
    );
  const selected = data.filter((m) => picked.includes(m.id));
  const toggle = (id: string) =>
    set((p) => (p.includes(id) ? p.filter((v) => v !== id) : [...p, id]));
  const source = selected[0]?.event;
  const eligible =
    selected.length &&
    selected.every((x) => x.event === source && x.streak > 0);
  return (
    <>
      <div className="op-matrix-actions">
        <label className="op-search">
          <Search size={15} />
          <TextInput
            placeholder="ค้นหาชื่อ รหัส หรือ RM"
            value={text}
            onChange={(e) => {
              search(e.target.value);
              set([]);
            }}
          />
        </label>
        <Button
          aria-pressed={risk}
          kind={risk ? "primary" : ""}
          onClick={() => {
            patch({ filter: risk ? undefined : "risk" });
            set([]);
          }}
        >
          ขาด 2 ครั้งติดกัน · {b.members.filter((p) => p.streak >= 2).length}
        </Button>
        <span>{data.length} คน</span>
        {can("task.assign") && selected.length > 0 && (
          <Button
            kind="primary"
            onClick={() =>
              assign(
                selected.map((m) => m.person),
                eligible ? "attendance" : "care",
                eligible ? source : "",
                eligible
                  ? "ติดตามหลังขาดเรียน · " +
                      (byId(b.lessons, source)?.title || "")
                  : "สอบถามความสะดวกในการเข้าเรียน",
                () => set([]),
              )
            }
          >
            มอบหมาย {selected.length} คน
          </Button>
        )}
      </div>
      <div className="op-tablewrap op-scrollgrid">
        <MantineTable className="op-grid op-matrix">
          <MantineTable.Thead>
            <MantineTable.Tr>
              <MantineTable.Th>
                {can("task.assign") && (
                  <Checkbox
                    type="checkbox"
                    aria-label="เลือกทุกคนตามตัวกรอง"
                    checked={
                      selected.length > 0 && selected.length === data.length
                    }
                    onChange={(e) =>
                      set(e.target.checked ? data.map((v) => v.id) : [])
                    }
                  />
                )}
                สมาชิก
              </MantineTable.Th>
              <MantineTable.Th>มา / สิทธิ์</MantineTable.Th>
              <MantineTable.Th>ตอบแบบ</MantineTable.Th>
              {b.sample.map((e, n) => (
                <MantineTable.Th key={e.id}>
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="op-link"
                    title={e.title}
                    onClick={() =>
                      go({ view: "report", tab: "events", event: e.id })
                    }
                  >
                    ครั้ง {n + 1}
                    <small>{day(e.starts)}</small>
                  </MantineAnchor>
                </MantineTable.Th>
              ))}
              <MantineTable.Th>มาล่าสุด</MantineTable.Th>
              <MantineTable.Th>RM ปัจจุบัน</MantineTable.Th>
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {data.map((m) => (
              <MantineTable.Tr key={m.id}>
                <MantineTable.Td>
                  {can("task.assign") && (
                    <Checkbox
                      type="checkbox"
                      aria-label={"เลือก " + m.person.name}
                      checked={picked.includes(m.id)}
                      onChange={() => toggle(m.id)}
                    />
                  )}
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="op-link"
                    onClick={() => go({ view: "members", id: m.id })}
                  >
                    {m.person.name}
                  </MantineAnchor>
                  <small>
                    {m.person.student}{" "}
                    {m.streak > 1 && (
                      <span className="op-alert">ขาด {m.streak} ครั้งติด</span>
                    )}
                  </small>
                </MantineTable.Td>
                <MantineTable.Td>
                  {m.count} / {m.total}
                </MantineTable.Td>
                <MantineTable.Td>
                  {m.answered.base
                    ? m.answered.count + " / " + m.answered.base
                    : "—"}
                </MantineTable.Td>
                {b.sample.map((e) => {
                  const v = m.marks[e.id];
                  const Icon =
                    v === "present"
                      ? Check
                      : v === "late"
                        ? Clock3
                        : v === "absent"
                          ? X
                          : Minus;
                  return (
                    <MantineTable.Td key={e.id}>
                      <span
                        className={"op-mark " + (v || "out")}
                        title={
                          e.title + " · " + (v ? label(v) : "ไม่มีสิทธิ์ในคาบนี้")
                        }
                      >
                        <Icon size={14} />
                        {v === "present"
                          ? "มา"
                          : v === "late"
                            ? "สาย"
                            : v === "absent"
                              ? "ขาด"
                              : v === "excused"
                                ? "ลา"
                                : ""}
                      </span>
                    </MantineTable.Td>
                  );
                })}
                <MantineTable.Td>{m.last ? day(m.last) : "—"}</MantineTable.Td>
                <MantineTable.Td>{m.person.assigned || "—"}</MantineTable.Td>
              </MantineTable.Tr>
            ))}
          </MantineTable.Tbody>
        </MantineTable>
        {!data.length && (
          <p className="op-empty">ไม่พบผู้มีสิทธิ์ในรอบที่ปิดและตรวจครบตามตัวกรอง</p>
        )}
      </div>
      <p className="op-note">
        ขีดในช่องเรียนหมายถึงไม่ได้รับสิทธิ์ในคาบนั้น
        แบบสำรวจนับเฉพาะรอบปิดที่ระบุตัวผู้ตอบได้และตรงช่วงกิจกรรม
      </p>
    </>
  );
}
