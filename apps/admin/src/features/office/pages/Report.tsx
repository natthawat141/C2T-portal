import { AdminDate } from "@/components/ui/AdminDate";
import { Disclosure } from "@/components/ui/Disclosure";
import {
  Table as MantineTable,
  UnstyledButton,
  TextInput,
  Checkbox,
  Progress,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { Outcomes, Ratings, Waiting } from "./OutcomeTables";
import { ratingsCsv, journeyCsv } from "../lib/outcomes";
import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Download,
  Filter,
  RotateCcw,
  Search,
  Check,
  Minus,
  Clock3,
  X,
} from "lucide-react";
import type {
  Dimension,
  Insight,
  LessonResult,
  Person,
  OfficeData,
} from "@c2t/types/office";
import {
  useOffice,
  byId,
  day,
  fullDate,
  dateTime,
  label,
  saveFile,
} from "../lib/context";
import {
  breakdown,
  percent,
  here,
  totals,
  type Breakdown,
} from "../lib/report";
import { useAssignment } from "../lib/assign";
import {
  Header,
  Button,
  Name,
  Pick,
  Badge,
  Tabs,
  Empty,
} from "../components/Controls";
import { List } from "../components/List";
import { ByStaff } from "./Cohorts";
const workName = (v: string) =>
  ({ closed: "ตรวจครบ", review: "รอตรวจ", open: "เช็กชื่ออยู่", waiting: "รอเปิด" })[
    v
  ] || label(v);
const fmt = (n: number) => n.toLocaleString("th-TH");
function Numbers({
  rows,
  onOpen,
}: {
  rows: Dimension[];
  onOpen?: (r: Dimension) => void;
}) {
  return (
    <div className="op-numbers">
      {rows.map((r) => (
        <div className="op-measure" key={r.id}>
          <span>
            {r.name}
            {r.note && <small>{r.note}</small>}
          </span>
          <strong>
            {r.total === 0 ? "—" : fmt(r.value)}
            {r.total !== undefined && r.total > 0 && (
              <small> / {fmt(r.total)}</small>
            )}
          </strong>
          <span>
            {r.total === 0 ? "ยังไม่มีฐาน" : r.unit}
            {r.total ? " · " + percent(r.value, r.total) : ""}
          </span>
          {onOpen && (
            <Button
              kind="flat"
              onClick={() => onOpen(r)}
              aria-label={"เปิด " + r.name}
            >
              <ChevronRight size={16} />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
function Bar({ value, total }: { value: number; total: number }) {
  return (
    <Progress
      aria-hidden
      size={7}
      color="#327b8a"
      value={total ? Math.min(100, (100 * value) / total) : 0}
    />
  );
}
function Scope() {
  const { q, patch, go, d } = useOffice();
  const has = !!(q.kind || q.start || q.end || q.group || q.owner);
  const [open, set] = useState(has);
  return (
    <div className="op-scope-tools">
      <Button icon={Filter} aria-expanded={open} onClick={() => set(!open)}>
        {has ? "ใช้ตัวกรองอยู่" : "กรองกิจกรรม"}
      </Button>
      {open && (
        <>
          <label>
            จาก
            <AdminDate
              aria-label="วันที่เริ่ม"
              value={q.start || ""}
              max={q.end}
              onChange={(nextValue) =>
                patch({ start: nextValue || undefined }, true)
              }
            />
          </label>
          <label>
            ถึง
            <AdminDate
              aria-label="วันที่สิ้นสุด"
              value={q.end || ""}
              min={q.start}
              onChange={(nextValue) =>
                patch({ end: nextValue || undefined }, true)
              }
            />
          </label>
          <Pick
            value={q.kind || ""}
            options={[
              { value: "required", label: "เฉพาะคาบบังคับ" },
              { value: "class", label: "ชั้นเรียนทั้งหมด" },
              { value: "event", label: "กิจกรรม" },
              { value: "network", label: "พบปะเครือข่าย" },
            ]}
            label="ทุกประเภท"
            clearable
            width={149}
            onChange={(kind) => patch({ kind: kind || undefined })}
          />
          {q.tab === "people" && d.teams.length > 0 && (
            <Pick
              value={q.group || ""}
              label="กลุ่ม ณ วันเชิญ"
              options={d.teams.map((g) => ({ value: g.id, label: g.name }))}
              clearable
              width={150}
              onChange={(group) => patch({ group: group || undefined })}
            />
          )}
          {q.tab === "people" && d.staff.some((s) => s.role === "R") && (
            <Pick
              value={q.owner || ""}
              label="RM ปัจจุบัน"
              clearable
              width={156}
              options={d.staff
                .filter((s) => s.role === "R")
                .map((t) => ({ value: t.id, label: t.name }))}
              onChange={(owner) => patch({ owner: owner || undefined })}
            />
          )}
        </>
      )}
      {has && (
        <Button
          kind="flat"
          icon={RotateCcw}
          onClick={() => go({ view: "report", tab: q.tab })}
        >
          ล้างตัวกรอง
        </Button>
      )}
    </div>
  );
}

function confirmedLeave(r: LessonResult) {
  return r.state === "closed"
    ? Math.max(0, r.confirmed - r.kept - r.missed)
    : 0;
}
function LessonTable({
  b,
  summary = false,
}: {
  b: Breakdown;
  summary?: boolean;
}) {
  const { d, go, q } = useOffice();
  const drill = d.context.pages.includes("members");
  const rows = summary ? b.closed.slice(-6) : b.lessons.slice().reverse();
  if (!rows.length)
    return (
      <p className="op-empty">
        ยังไม่มีรอบที่{summary ? "ปิดและตรวจครบ" : "อยู่ในช่วงที่เลือก"}
      </p>
    );
  return (
    <div className="op-tablewrap">
      <MantineTable className="op-grid">
        <MantineTable.Thead>
          <MantineTable.Tr>
            <MantineTable.Th>กิจกรรม</MantineTable.Th>
            <MantineTable.Th>ผู้มีสิทธิ์</MantineTable.Th>
            <MantineTable.Th className="op-rate">มาจริง</MantineTable.Th>
            <MantineTable.Th>มาตามนัด</MantineTable.Th>
            <MantineTable.Th>ผิดนัด</MantineTable.Th>
            <MantineTable.Th>มาเพิ่ม</MantineTable.Th>
            <MantineTable.Th>ตอบแบบปิดแล้ว</MantineTable.Th>
            {!summary && (
              <>
                <MantineTable.Th>สาย</MantineTable.Th>
                <MantineTable.Th>ลา</MantineTable.Th>
                <MantineTable.Th>ขาด</MantineTable.Th>
                <MantineTable.Th>สถานะ</MantineTable.Th>
              </>
            )}
          </MantineTable.Tr>
        </MantineTable.Thead>
        <MantineTable.Tbody>
          {rows.map((r) => {
            const done = r.state === "closed";
            const open = (filter = "all") =>
              go({
                ...q,
                view: "report",
                tab: "events",
                event: r.id,
                filter,
                from: summary ? "overview" : "events",
              });
            const amt = (val: number, filter: string, name: string) =>
              !done ? (
                "—"
              ) : val && drill ? (
                <UnstyledButton
                  className="op-drill"
                  onClick={() => open(filter)}
                  aria-label={r.title + " · " + name + " " + val}
                >
                  {val}
                </UnstyledButton>
              ) : (
                val
              );
            return (
              <MantineTable.Tr key={r.id}>
                <MantineTable.Td>
                  {drill ? (
                    <MantineAnchor
                      component="button"
                      type="button"
                      className="op-link"
                      onClick={() => open()}
                    >
                      {r.title}
                    </MantineAnchor>
                  ) : (
                    <b>{r.title}</b>
                  )}
                  <small>
                    {day(r.starts)} · {r.required ? "บังคับ" : "สมัครใจ"}
                  </small>
                </MantineTable.Td>
                <MantineTable.Td>{r.eligible}</MantineTable.Td>
                <MantineTable.Td>
                  {done ? (
                    <div className="op-barrow">
                      <b>{r.present}</b>
                      <Bar value={r.present} total={r.eligible} />
                      <span>{percent(r.present, r.eligible)}</span>
                    </div>
                  ) : r.state === "open" ? (
                    "ระหว่างเช็ก"
                  ) : r.state === "review" ? (
                    r.unknown ? (
                      "รอตรวจ " + r.unknown
                    ) : (
                      "รอใบสำรอง"
                    )
                  ) : (
                    "—"
                  )}
                </MantineTable.Td>
                <MantineTable.Td>
                  {done && r.confirmed ? r.kept + " / " + r.confirmed : "—"}
                  {!!confirmedLeave(r) && (
                    <small>ยืนยันแล้วลา {confirmedLeave(r)}</small>
                  )}
                </MantineTable.Td>
                <MantineTable.Td>
                  {amt(r.missed, "missed", "ยืนยันแล้วไม่มา")}
                </MantineTable.Td>
                <MantineTable.Td>
                  {amt(r.present - r.kept, "walkin", "มาโดยไม่ได้ยืนยัน")}
                </MantineTable.Td>
                <MantineTable.Td>
                  {r.closedRounds
                    ? r.survey.count + " / " + r.survey.base
                    : r.rounds
                      ? "ยังไม่ปิด"
                      : "ไม่มีรอบ"}
                </MantineTable.Td>
                {!summary && (
                  <>
                    <MantineTable.Td>
                      {amt(r.late, "late", "สาย")}
                    </MantineTable.Td>
                    <MantineTable.Td>
                      {amt(r.leave, "excused", "ลา")}
                    </MantineTable.Td>
                    <MantineTable.Td>
                      {amt(r.absent, "absent", "ขาด")}
                    </MantineTable.Td>
                    <MantineTable.Td>
                      <Badge value={done ? "done" : r.state}>
                        {workName(r.state)}
                      </Badge>
                    </MantineTable.Td>
                  </>
                )}
              </MantineTable.Tr>
            );
          })}
        </MantineTable.Tbody>
      </MantineTable>
    </div>
  );
}
function Overview({ b, a }: { b: Breakdown; a: Insight }) {
  const { d, go, q, can } = useOffice();
  const due = a.tasks.find((x) => x.id === "onTime");
  const selected = q.kind && q.kind !== "required" ? "รอบที่เลือก" : "คาบบังคับ";
  const drill = d.context.pages.includes("members");
  const goTab = (tab: string, filter?: string) =>
    go({
      view: "report",
      tab,
      filter,
      start: q.start,
      end: q.end,
      kind: q.kind,
    });
  const absent = drill
    ? b.members.filter((m) => m.streak >= 2).length
    : a.absentTwice;
  const missed = totals(b.closed, (x) => x.missed);
  const review = b.lessons.filter((e) => e.state === "review");
  const narrow = !!(q.kind || q.start || q.end);
  const chats = a.service?.rows.find((r) => r.id === "pendingChats");
  const callbacks = a.business.find((v) => v.id === "noRm");
  const overdue = a.tasks.find((v) => v.id === "overdue");
  const open = b.responses.filter((r) => r.state === "open");
  const noLeader = a.community.find((v) => v.id === "noLeader");
  const lead = ["X", "L", "H"].includes(d.context.role);
  const tasks = [
    ...(drill || !narrow
      ? [
          {
            name: "ขาดเรียน 2 ครั้งล่าสุดติดกัน",
            n: absent,
            unit: "คน",
            do: drill ? () => goTab("people", "risk") : undefined,
          },
        ]
      : []),
    { name: "ยืนยันแล้วไม่มา", n: missed, unit: "ครั้ง", do: () => goTab("events") },
    {
      name: "คาบที่รอตรวจเช็กชื่อหรือใบสำรอง",
      n: review.length,
      unit: "คาบ",
      do:
        review.length > 1 || !drill
          ? () => goTab("events")
          : review.length
            ? () =>
                go(
                  !review[0].unknown && d.context.pages.includes("attendance")
                    ? { view: "attendance", event: review[0].id }
                    : {
                        view: "report",
                        tab: "events",
                        event: review[0].id,
                        filter: review[0].unknown ? "unknown" : "all",
                      },
                )
            : undefined,
    },
    {
      name: "แบบสำรวจที่ยังเปิดรับ",
      n: open.length,
      unit: "รอบ",
      do: a.responses.length ? () => goTab("surveys") : undefined,
    },
    ...(!narrow
      ? [
          {
            name: "แชตที่รอเจ้าหน้าที่ตอบ",
            n: chats?.value || 0,
            unit: "ห้อง",
            do: can("chat.send")
              ? () => go({ view: "chats", tab: "waiting" })
              : () => goTab("service"),
          },
          {
            name: "เกินนัดติดตาม",
            n: overdue?.value || 0,
            unit: "งาน",
            do: lead ? () => go({ view: "tasks", tab: "overdue" }) : undefined,
          },
          {
            name: "คำขอติดต่อที่ไม่มีเจ้าของ",
            n: callbacks?.value || 0,
            unit: "เรื่อง",
            do: d.context.pages.includes("needs")
              ? () => go({ view: "needs", filter: "unassigned" })
              : undefined,
          },
          {
            name: "ห้องที่ยังไม่มีผู้ดูแล",
            n: noLeader?.value || 0,
            unit: "ห้อง",
            do: can("room.manage")
              ? () =>
                  go({ view: "chats", tab: "directory", filter: "noLeader" })
              : undefined,
          },
        ]
      : []),
  ].filter((x) => x.n > 0);
  const previous = b.sample.at(-2),
    latest = b.sample.at(-1);
  const delta =
    previous && latest && previous.eligible && latest.eligible
      ? (100 * latest.present) / latest.eligible -
        (100 * previous.present) / previous.eligible
      : undefined;
  return (
    <>
      <div className="op-kpis">
        <UnstyledButton onClick={() => goTab("events")}>
          <span>
            เข้าเรียนจริง · {selected}
            <ChevronRight size={14} />
          </span>
          <strong>
            {b.eligible ? fmt(b.attended) : "—"}
            <small> / {fmt(b.eligible)} ครั้ง</small>
          </strong>
          <div>
            {percent(b.attended, b.eligible)} · {b.sample.length} รอบที่ตรวจครบ
          </div>
        </UnstyledButton>
        <UnstyledButton onClick={() => goTab("surveys")}>
          <span>
            ตอบแบบสำรวจที่ปิดแล้ว
            <ChevronRight size={14} />
          </span>
          <strong>
            {b.received ? fmt(b.submitted) : "—"}
            <small> / {fmt(b.received)} สิทธิ์</small>
          </strong>
          <div>
            {b.received
              ? percent(b.submitted, b.received) +
                " · " +
                b.polls.length +
                " รอบ"
              : "ยังไม่มีรอบที่ปิด"}
          </div>
        </UnstyledButton>
        {due && !narrow ? (
          <UnstyledButton
            onClick={() => go({ view: "report", tab: "service" })}
          >
            <span>
              ปิดงานทันกำหนดเดิม
              <ChevronRight size={14} />
            </span>
            <strong>
              {due.total ? due.value : "—"}
              <small> / {due.total || 0} งาน</small>
            </strong>
            <div>
              {due.total
                ? percent(due.value, due.total) + " · นับงานที่ครบกำหนดแล้ว"
                : "ยังไม่มีงานครบกำหนด"}
            </div>
          </UnstyledButton>
        ) : (
          <UnstyledButton onClick={() => goTab("events")}>
            <span>
              ยืนยันแล้วมาเรียนตามนัด
              <ChevronRight size={14} />
            </span>
            <strong>
              {totals(b.closed, (r) => r.kept)}
              <small> / {totals(b.closed, (r) => r.confirmed)} ครั้ง</small>
            </strong>
            <div>เฉพาะรอบที่ตรวจครบ</div>
          </UnstyledButton>
        )}
      </div>
      <div className="op-reportline">
        <h2>การเข้าร่วมแต่ละครั้ง</h2>
        <Button kind="flat" onClick={() => goTab("events")}>
          ดูกิจกรรมทั้งหมด <ArrowRight size={14} />
        </Button>
      </div>
      {delta !== undefined && (
        <p className="op-note">
          {latest!.title} · สัดส่วนคนมา
          {delta === 0
            ? "เท่าเดิม"
            : delta > 0
              ? "เพิ่มขึ้น " + Math.abs(delta).toFixed(1) + " จุดเปอร์เซ็นต์"
              : "ลดลง " + Math.abs(delta).toFixed(1) + " จุดเปอร์เซ็นต์"}{" "}
          เมื่อเทียบกับ {previous!.title}
        </p>
      )}
      <LessonTable b={b} summary />
      <div className="op-reportline">
        <h2>เรื่องที่ต้องติดตาม</h2>
      </div>
      <div className="op-watch">
        {tasks.map((t) => (
          <UnstyledButton key={t.name} disabled={!t.do} onClick={t.do}>
            <span>{t.name}</span>
            <strong>
              {fmt(t.n)} {t.unit}
            </strong>
            {t.do && <ChevronRight size={15} />}
          </UnstyledButton>
        ))}
        {!tasks.length && <p>ยังไม่มีงานที่ตรงเงื่อนไข</p>}
      </div>
      <Disclosure className="op-method" summary={<> วิธีนับและขอบเขตข้อมูล </>}>
        <p>
          นับผู้เรียนหนึ่งคนต่อคาบที่ได้รับสิทธิ์ รวมตรงเวลาและสาย วันลายังอยู่ในฐานการมาจริง
          แยกกิจกรรมสมัครใจออกจากคาบบังคับ รอบที่ยังเปิด ยกเลิก
          หรือมีรายชื่อรอตรวจยังไม่รวมในยอดเข้าเรียน
        </p>
        <p>
          แบบสำรวจนับจากผู้มีสิทธิ์ในแต่ละรอบที่ปิดแล้วตามวันจัดกิจกรรม รวมตัวตั้งและตัวหารก่อนคำนวณ
          ผู้ตอบหลายรอบนับได้หลายครั้ง งานที่ยกเลิกถูกตัดออกจากฐานปิดงานตรงเวลา
        </p>
      </Disclosure>
    </>
  );
}

function Roster({ b, e }: { b: Breakdown; e: LessonResult }) {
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

function Matrix({ b }: { b: Breakdown }) {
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

function Surveys({ b }: { b: Breakdown }) {
  const { d, go, can } = useOffice();
  const assign = useAssignment();
  const [selected, set] = useState("");
  const r = byId(d.surveys, selected);
  const waiting =
    r?.eligible
      ?.filter((id) => !r.answers.some((t) => t.person === id))
      .map((id) => byId(d.people, id))
      .filter((p): p is Person => !!p) || [];
  return (
    <>
      <div className="op-reportline">
        <h2>คำตอบตามรอบสำรวจ</h2>
        {can("poll.save") && (
          <Button onClick={() => go({ view: "surveys" })}>จัดการแบบสำรวจ</Button>
        )}
      </div>
      <div className="op-tablewrap">
        <MantineTable className="op-grid">
          <MantineTable.Thead>
            <MantineTable.Tr>
              <MantineTable.Th>แบบสำรวจ / กิจกรรม</MantineTable.Th>
              <MantineTable.Th>ปิดรับ</MantineTable.Th>
              <MantineTable.Th>ตอบ / สิทธิ์</MantineTable.Th>
              <MantineTable.Th>ค้าง</MantineTable.Th>
              <MantineTable.Th>สถานะ</MantineTable.Th>
              <MantineTable.Th>ติดตาม</MantineTable.Th>
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {b.responses.map((x) => (
              <MantineTable.Tr key={x.id}>
                <MantineTable.Td>
                  {d.context.pages.includes("surveys") ? (
                    <MantineAnchor
                      component="button"
                      type="button"
                      className="op-link"
                      onClick={() => go({ view: "surveys", id: x.id })}
                    >
                      {x.title}
                    </MantineAnchor>
                  ) : (
                    <b>{x.title}</b>
                  )}
                  <small>{byId(b.lessons, x.event)?.title}</small>
                </MantineTable.Td>
                <MantineTable.Td>{dateTime(x.until)}</MantineTable.Td>
                <MantineTable.Td>
                  {x.completed} / {x.sent} · {percent(x.completed, x.sent)}
                </MantineTable.Td>
                <MantineTable.Td>{x.sent - x.completed}</MantineTable.Td>
                <MantineTable.Td>
                  <Badge value={x.state} />
                </MantineTable.Td>
                <MantineTable.Td>
                  {byId(d.surveys, x.id)?.eligible?.length &&
                  x.state === "open" &&
                  x.sent > x.completed ? (
                    <Button onClick={() => set(selected === x.id ? "" : x.id)}>
                      ดูคนยังไม่ส่ง
                    </Button>
                  ) : (
                    "—"
                  )}
                </MantineTable.Td>
              </MantineTable.Tr>
            ))}
          </MantineTable.Tbody>
        </MantineTable>
      </div>
      {!b.responses.length && (
        <p className="op-empty">ยังไม่มีรอบสำรวจที่เปิดในช่วงนี้</p>
      )}
      {r && r.status === "open" && (
        <section>
          <div className="op-reportline">
            <h3>
              ยังไม่ส่ง · {r.title} ({waiting.length})
            </h3>
            {can("task.assign") && waiting.length > 0 && (
              <Button
                kind="primary"
                onClick={() =>
                  assign(waiting, "survey", r.id, "ติดตามแบบสำรวจ · " + r.title)
                }
              >
                มอบหมายให้ RM
              </Button>
            )}
          </div>
          <div className="op-watch">
            {waiting.map((p) => (
              <UnstyledButton
                key={p.id}
                onClick={() => go({ view: "members", id: p.id })}
              >
                <span>{p.name}</span>
                {p.assigned || "ยังไม่มีผู้ดูแล"}
              </UnstyledButton>
            ))}
          </div>
        </section>
      )}
      {b.responses.some((p) => p.ratings.length > 0) && (
        <Ratings polls={b.responses} />
      )}
    </>
  );
}

function Compare({ a }: { a: Insight }) {
  const { d, session, switchContext } = useOffice();
  return (
    <>
      <div className="op-reportline">
        <h2>เปรียบเทียบ {a.history.length} รุ่นที่เข้าถึงได้</h2>
      </div>
      {d.overall && (
        <div className="overall">
          <span>
            <b>{d.overall.people}</b> คนไม่ซ้ำ
          </span>
          <span>
            <b>{d.overall.enrollments}</b> ทะเบียนอนุมัติ
          </span>
          <span>
            <b>{d.overall.events}</b> นัดที่ประกาศ
          </span>
          <span>
            <b>{d.overall.groups}</b> กลุ่มเผยแพร่
          </span>
        </div>
      )}
      <div className="op-tablewrap">
        <MantineTable className="op-grid">
          <MantineTable.Thead>
            <MantineTable.Tr>
              <MantineTable.Th>รุ่น</MantineTable.Th>
              <MantineTable.Th>เริ่ม</MantineTable.Th>
              <MantineTable.Th>ผู้เรียน</MantineTable.Th>
              <MantineTable.Th>คาบบังคับที่จบ</MantineTable.Th>
              <MantineTable.Th>มาเรียน / สิทธิ์</MantineTable.Th>
              <MantineTable.Th>ตอบแบบ / สิทธิ์</MantineTable.Th>
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {a.history.map((r) => (
              <MantineTable.Tr key={r.id}>
                <MantineTable.Td>
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="op-link"
                    onClick={() => {
                      const scope = session.contexts.find(
                        (v) => v.cohort === r.id && v.role === d.context.role,
                      );
                      if (scope) switchContext(scope);
                    }}
                  >
                    {r.name}
                  </MantineAnchor>
                </MantineTable.Td>
                <MantineTable.Td>{fullDate(r.started)}</MantineTable.Td>
                <MantineTable.Td>{r.approved}</MantineTable.Td>
                <MantineTable.Td>{r.lessons}</MantineTable.Td>
                <MantineTable.Td>
                  {r.returns.base
                    ? r.returns.count + " / " + r.returns.base
                    : "—"}
                </MantineTable.Td>
                <MantineTable.Td>
                  {r.answers.base
                    ? r.answers.count + " / " + r.answers.base
                    : "—"}
                </MantineTable.Td>
              </MantineTable.Tr>
            ))}
          </MantineTable.Tbody>
        </MantineTable>
      </div>
      <p className="op-note">
        นับคนไม่ซ้ำด้วย Member ID ตารางแยกสิทธิ์แต่ละรุ่น ผู้เรียนคนเดิมจึงปรากฏได้หลายรุ่น
        ควรเทียบเมื่อผ่านจำนวนคาบใกล้กัน
      </p>
    </>
  );
}
function csv(d: OfficeData, b: Breakdown, tab: string): (string | number)[][] {
  const a = d.insights!;
  if (tab === "compare")
    return [
      ["รุ่น", "ผู้เรียน", "คาบบังคับ", "มา", "สิทธิ์เรียน", "ตอบ", "สิทธิ์ตอบ"],
      ...a.history.map((r) => [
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
      ...(tab === "overview" ? b.closed : b.lessons).map((x) => [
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
      ...b.responses.map((x) => [
        x.title,
        byId(b.lessons, x.event)?.title || "",
        label(x.state),
        x.completed,
        x.sent,
        x.sent - x.completed,
      ]),
      ...(b.responses.some((v) => v.ratings.length)
        ? ratingsCsv(b.responses)
        : []),
    ];
  if (tab === "other")
    return [
      ["หมวด", "รายการ", "จำนวน", "ฐาน"],
      ...d.metrics.map((x) => [x.category, x.label, x.value, x.total ?? ""]),
    ];
  const m =
    tab === "service"
      ? [...a.tasks, ...(a.service?.rows || [])]
      : tab === "business"
        ? a.business
        : tab === "groups"
          ? a.community
          : a.engagement;
  const rows: (string | number)[][] = [
    ["รายการ", "จำนวน", "ฐาน", "หน่วย", "รายละเอียด"],
    ...m.map((r) => [
      r.name,
      r.value,
      r.total ?? "",
      r.unit || "",
      r.note || "",
    ]),
  ];
  if (tab === "groups")
    for (const g of a.groups)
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
    for (const t of a.alumni)
      rows.push(["กลับมาใช้งานเดือนที่ " + t.month, t.returned, t.people, "คน", ""]);
  if (tab === "business" && a.journey) rows.push(...journeyCsv(a.journey));
  if (tab === "business")
    for (const t of [...a.stages, ...a.losses])
      rows.push([label(t.label), t.count, "", "ดีล", ""]);
  return rows;
}
function BusinessResults({ a }: { a: Insight }) {
  // The API supplies only the figures visible to this role. Missing income is not zero.
  const follow = new Set([
    "noRm",
    "permission",
    "new",
    "missing",
    "overdue",
    "age",
  ]);
  const pending: Dimension[] = [];
  const summary: Dimension[] = [];
  const detail: Dimension[] = [];
  for (const row of a.business) {
    if (follow.has(row.id)) {
      if (row.value > 0) pending.push(row);
    } else if (row.id === "sources" || row.id === "cycle") detail.push(row);
    else summary.push(row);
  }
  detail.push(...(a.journey?.speed || []));
  return (
    <>
      <div className="op-compare">
        <div>
          <Numbers rows={summary} />
        </div>
        <div>
          {pending.length > 0 && (
            <>
              <h3>งานที่ต้องติดตาม</h3>
              <Numbers rows={pending} />
            </>
          )}
          <h3>ดีลตามสถานะปัจจุบัน</h3>
          {a.stages.map((s) => (
            <div className="op-stage" key={s.label}>
              <span>{label(s.label)}</span>
              <Bar value={s.count} total={totals(a.stages, (g) => g.count)} />
              <b>{s.count}</b>
            </div>
          ))}
          {a.losses.length > 0 && <h3>เหตุผลที่ปิดไม่สำเร็จ</h3>}
          {a.losses.map((s) => (
            <div className="op-stage" key={s.label}>
              <span>{s.label}</span>
              <Bar value={s.count} total={totals(a.losses, (g) => g.count)} />
              <b>{s.count}</b>
            </div>
          ))}
        </div>
      </div>
      {a.journey && <Waiting data={a.journey} />}
      {(a.journey || detail.length > 0) && (
        <Disclosure
          className="op-method"
          summary={
            a.journey ? "ดูรายละเอียดตามเดือน ช่องทาง และระยะเวลา" : "ดูระยะเวลาปิดดีล"
          }
        >
          {a.journey && <Outcomes data={a.journey} />}
          <Numbers rows={detail} />
        </Disclosure>
      )}
    </>
  );
}

export function Report() {
  const { q, d, go, edit, run, can } = useOffice();
  const a = d.insights;
  if (!a) return <Empty title="ยังไม่มีรายงานสำหรับบทบาทนี้" />;
  const bd = d.context.role === "B",
    drill = d.context.pages.includes("members");
  const tabs = [
    ...(!bd
      ? [
          ["overview", "ภาพรวม"],
          ["events", "รายกิจกรรม"],
          ...(drill ? [["people", "รายคน"]] : []),
          ...(d.context.role !== "H"
            ? [
                ["surveys", "แบบสำรวจ"],
                ["groups", "กลุ่มและชุมชน"],
              ]
            : []),
        ]
      : []),
    ...(a.tasks.length ? [["service", "งานและเวลาตอบ"]] : []),
    ...(d.workloads.length ? [["staff", "ภาระทีม"]] : []),
    ...(a.business.length ? [["business", "ธุรกิจ"]] : []),
    ...(a.engagement.length ? [["retention", "สมาชิกภาพ"]] : []),
    ...(a.history.length > 1 ? [["compare", "เปรียบเทียบรุ่น"]] : []),
    ...(d.metrics.length ? [["other", "ข้อมูลอื่น"]] : []),
  ].map(([id, label]) => ({ id, label }));
  const tab = (tabs.find((v) => v.id === q.tab) || tabs[0]).id;
  const range = ["events", "overview", "people", "surveys"].includes(tab);
  const categories = [
    ["ภาพรวม", ["overview", "other"]],
    ["การเรียน", ["events", "surveys"]],
    ["สมาชิกและกลุ่ม", ["people", "groups", "retention"]],
    ["งานและทีม", ["service", "staff"]],
    ["ธุรกิจ", ["business"]],
  ] as const;
  const groups = categories.flatMap(([label, ids]) => {
    const items = tabs.filter((t) => (ids as readonly string[]).includes(t.id));
    return items.length
      ? [
          {
            id: items[0].id,
            label: items.length === 1 ? items[0].label : label,
            items,
          },
        ]
      : [];
  });
  const section = groups.find((g) => g.items.some((t) => t.id === tab));
  const change = (value: string) =>
    go({
      view: "report",
      tab: value,
      ...(range && ["overview", "events", "people", "surveys"].includes(value)
        ? { start: q.start, end: q.end, kind: q.kind }
        : {}),
    });
  const b = breakdown(
    d,
    range
      ? {
          ...q,
          owner: tab === "people" ? q.owner : undefined,
          group: tab === "people" ? q.group : undefined,
        }
      : { view: "report" },
  );
  const e = tab === "events" && byId(b.lessons, q.event);
  if (e && drill) return <Roster b={b} e={e} />;
  const compare = tab === "compare";
  const context = compare
    ? "ทุกรุ่นที่เข้าถึงได้"
    : "รุ่น " + d.cohort.number + " · " + d.cohort.label;
  const download = () => {
    const data = csv(d, b, tab);
    const title = tabs.find((v) => v.id === tab)!.label;
    edit({
      title: "ส่งออกยอดรวม · " + title,
      note:
        context +
        " · " +
        (data.length - 1) +
        " รายการ เฉพาะตัวเลขสรุป ไม่รวมชื่อผู้เรียนหรือข้อความ",
      submit: "ดาวน์โหลด CSV",
      save: async () => {
        if (
          !(await run("report.export", {
            category: tab,
            reason: [
              context,
              title,
              ...(range
                ? [q.start || "เริ่มรุ่น", q.end || "ล่าสุด", q.kind || "ทุกประเภท"]
                : []),
              data[0].join(", "),
              ...(tab === "business" && a.journey
                ? ["ผลตามเดือนและที่มา, เวลารอ"]
                : []),
              ...(tab === "surveys" && b.responses.some((v) => v.ratings.length)
                ? ["คะแนนรายข้อรวม"]
                : []),
            ].join(" · "),
          }))
        )
          return false;
        saveFile("c2t-" + (compare ? "all" : d.cohort.number) + "-" + tab, [
          [
            context,
            title,
            dateTime(d.now),
            ...(range
              ? [q.start || "เริ่มรุ่น", q.end || "ล่าสุด", q.kind || "ทุกประเภท"]
              : []),
          ],
          ...data,
        ]);
        return true;
      },
    });
  };
  return (
    <>
      <Header title={compare ? "รายงานข้ามรุ่น" : "รายงาน"} global={compare}>
        {a.history.length > 1 && (
          <Button onClick={() => change(compare ? "overview" : "compare")}>
            {compare ? "กลับรายงานรุ่น" : "เปรียบเทียบรุ่น"}
          </Button>
        )}
        {can("report.export") && !["people", "staff"].includes(tab) && (
          <Button icon={Download} onClick={download}>
            ส่งออกยอดรวม
          </Button>
        )}
      </Header>
      {!compare && groups.length > 1 && (
        <Tabs active={section?.id ?? ""} tabs={groups} onChange={change} />
      )}
      {section && section.items.length > 1 && (
        <div className="sub-options">
          <Tabs active={tab} tabs={section.items} onChange={change} />
        </div>
      )}
      {tab === "staff" ? (
        <ByStaff />
      ) : (
        <div className="scroll-page op-report">
          <div className="op-title">
            <div>
              <h2>{context}</h2>
              <span>
                {d.context.role === "H"
                  ? "เฉพาะทีม " + d.context.team
                  : bd
                    ? "เฉพาะดีลที่เข้าถึงได้"
                    : compare
                      ? "ข้อมูลสรุป"
                      : "อนุมัติแล้ว " + d.cohort.count + " คน"}{" "}
                · {import.meta.env.MODE === "portal" ? "ข้อมูล ณ" : "ข้อมูลสาธิต ณ"}{" "}
                {dateTime(d.now)} น. (ไทย)
              </span>
            </div>
            {range && <Scope />}
          </div>
          {tab === "overview" && <Overview a={a} b={b} />}
          {tab === "events" && (
            <>
              <LessonTable b={b} />
              <p className="op-note">
                ผิดนัดนับเฉพาะผู้ยืนยันแล้วขาด ผู้ที่แจ้งลาอยู่ในช่องลาและไม่นำไปโทรตาม
                คนที่มาโดยไม่ได้ยืนยันอยู่ในช่องมาเพิ่ม
              </p>
            </>
          )}
          {tab === "people" && (
            <Matrix
              b={b}
              key={[q.start, q.end, q.kind, q.group, q.owner].join("-")}
            />
          )}
          {tab === "surveys" && <Surveys b={b} />}
          {tab === "groups" && (
            <>
              <h3>สมาชิกและการร่วมกิจกรรม</h3>
              {a.groups.length ? (
                <div className="op-tablewrap">
                  <MantineTable className="op-grid">
                    <MantineTable.Thead>
                      <MantineTable.Tr>
                        <MantineTable.Th>กลุ่มเรียน</MantineTable.Th>
                        <MantineTable.Th>สมาชิกปัจจุบัน</MantineTable.Th>
                        <MantineTable.Th>เคยมาเรียน</MantineTable.Th>
                        <MantineTable.Th>มาจริง / สิทธิ์</MantineTable.Th>
                        <MantineTable.Th>สัดส่วน</MantineTable.Th>
                        <MantineTable.Th>เป็นเจ้าภาพ</MantineTable.Th>
                        <MantineTable.Th>ผู้ร่วมจากกลุ่มอื่น</MantineTable.Th>
                      </MantineTable.Tr>
                    </MantineTable.Thead>
                    <MantineTable.Tbody>
                      {a.groups.map((g) => (
                        <MantineTable.Tr key={g.id}>
                          <MantineTable.Td>
                            {drill ? (
                              <MantineAnchor
                                component="button"
                                type="button"
                                className="op-link"
                                onClick={() =>
                                  go({
                                    view: "report",
                                    tab: "people",
                                    group: g.id,
                                  })
                                }
                              >
                                {g.name}
                              </MantineAnchor>
                            ) : (
                              g.name
                            )}
                          </MantineTable.Td>
                          <MantineTable.Td>{g.size || "—"}</MantineTable.Td>
                          <MantineTable.Td>{g.visitors}</MantineTable.Td>
                          <MantineTable.Td>
                            {g.presence.base
                              ? g.presence.count + " / " + g.presence.base
                              : "—"}
                          </MantineTable.Td>
                          <MantineTable.Td>
                            {percent(g.presence.count, g.presence.base)}
                          </MantineTable.Td>
                          <MantineTable.Td>{g.hosts} งาน</MantineTable.Td>
                          <MantineTable.Td>
                            {g.hosts ? g.external + " ครั้ง" : "—"}
                          </MantineTable.Td>
                        </MantineTable.Tr>
                      ))}
                    </MantineTable.Tbody>
                  </MantineTable>
                </div>
              ) : (
                <p className="op-empty">ยังไม่มีกลุ่มที่เผยแพร่และเข้าเกณฑ์แสดงผล</p>
              )}
              <p className="op-note">
                ใช้กลุ่มตอนเชิญ คาบก่อนจัดกลุ่มไม่นับย้อนหลัง
                ผู้ร่วมจากกลุ่มอื่นนับคนละครั้งต่องานโดยตัดทุกกลุ่มที่ร่วมจัดออก
              </p>
              {can("room.manage") && (
                <div className="op-actions">
                  <Button
                    onClick={() => go({ view: "chats", tab: "directory" })}
                  >
                    จัดผู้ดูแลห้อง
                  </Button>
                  <Button
                    onClick={() =>
                      go({
                        view: "chats",
                        tab: "directory",
                        filter: "noBackup",
                      })
                    }
                  >
                    ตรวจห้องที่ไม่มีคนสำรอง
                  </Button>
                  <Button onClick={() => go({ view: "chats", tab: "reports" })}>
                    ตรวจเรื่องร้องเรียน
                  </Button>
                </div>
              )}
              <Numbers rows={a.community} />
            </>
          )}
          {tab === "service" && (
            <>
              <div className="op-reportline">
                <h2>ภาระและเวลารอ</h2>
                {d.context.pages.includes("tasks") && (
                  <Button onClick={() => go({ view: "tasks" })}>
                    ดูงานติดตาม
                  </Button>
                )}
              </div>
              <p className="op-note">
                นับตามกำหนดส่งครั้งแรกถึงเวลาที่แสดง ตัดงานยกเลิกออก
                แม้เลื่อนนัดก็ยังใช้กำหนดเดิม
              </p>
              <Numbers
                rows={a.tasks.filter((t) =>
                  ["onTime", "lateFinish", "dueOpen"].includes(t.id),
                )}
                onOpen={
                  d.context.pages.includes("tasks")
                    ? (r) => go({ view: "tasks", tab: r.id, from: "report" })
                    : undefined
                }
              />
              <h3>งานตามกำหนดปัจจุบันและเวลารับงาน</h3>
              <Numbers
                rows={a.tasks.filter(
                  (t) => !["onTime", "lateFinish", "dueOpen"].includes(t.id),
                )}
              />
              {a.service && <ChatTimes data={a.service} />}
            </>
          )}
          {tab === "retention" && (
            <>
              <h3>ระหว่างเรียน</h3>
              <Numbers
                rows={[
                  ...a.engagement,
                  ...[
                    { id: "visit", name: "เคยมาเรียน", value: a.attended },
                    { id: "never", name: "ยังไม่เคยมา", value: a.noVisits },
                    { id: "return", name: "มาอย่างน้อย 2 ครั้ง", value: a.repeat },
                    {
                      id: "twice",
                      name: "ขาดสองคาบล่าสุด",
                      value: a.absentTwice,
                    },
                  ].map((x) => ({
                    ...x,
                    total: a.learnerCount,
                    unit: "คน",
                    note: "เฉพาะผู้มีสิทธิ์ในคาบบังคับที่ตรวจครบ",
                  })),
                  {
                    id: "answered",
                    name: "ผู้ตอบแบบไม่ซ้ำ",
                    value: a.answered,
                    unit: "คน",
                    note: "เฉพาะรอบปิดที่ระบุตัวได้",
                  },
                ]}
              />
              <div className="op-reportline">
                <h2>หลังจบหลักสูตร</h2>
              </div>
              {a.alumni.length ? (
                <Numbers
                  rows={a.alumni.map((t) => ({
                    id: "month" + t.month,
                    name: "กลับมาใช้งานในเดือนที่ " + t.month,
                    value: t.returned,
                    total: t.people,
                    unit: "คน",
                  }))}
                />
              ) : (
                <p className="op-empty">
                  ยังไม่ครบช่วงติดตามหลังจบ จะแสดงเมื่อครบเดือนที่ 3, 6 และ 12
                </p>
              )}
              <p className="op-note">
                นับสมาชิกที่กลับมาร่วมงาน ขอความช่วยเหลือ
                หรือร่วมสนทนาในห้องทางการของเดือนนั้น ตรวจยอดดีลและรายรับแยกในรายงานธุรกิจ
              </p>
            </>
          )}
          {tab === "business" && (
            <>
              <div className="op-reportline">
                <h2>คำขอและผลดีล</h2>
                {d.context.pages.includes("deals") && (
                  <Button onClick={() => go({ view: "deals" })}>
                    เปิดดีลธุรกิจ
                  </Button>
                )}
              </div>
              <BusinessResults a={a} />
            </>
          )}
          {compare && <Compare a={a} />}
          {tab === "other" &&
            [...new Set(d.metrics.map((m) => m.category))].map((g) => (
              <section key={g}>
                <div className="op-reportline">
                  <h2>{g}</h2>
                </div>
                {d.metrics
                  .filter((m) => m.category === g)
                  .map((m, i) => (
                    <div className="op-measure" key={i}>
                      <span>{m.label}</span>
                      <b>
                        {m.value}
                        {m.total !== undefined ? " / " + m.total : ""}
                      </b>
                      <span>{m.total ? percent(m.value, m.total) : ""}</span>
                      {m.page && d.context.pages.includes(m.page) && (
                        <Button
                          kind="flat"
                          onClick={() =>
                            go({ view: m.page!, filter: m.filter })
                          }
                        >
                          เปิด <ChevronRight size={14} />
                        </Button>
                      )}
                    </div>
                  ))}
              </section>
            ))}
        </div>
      )}
    </>
  );
}

function ChatTimes({ data }: { data: NonNullable<Insight["service"]> }) {
  const { d, can, run, edit, go } = useOffice(),
    h = data.hours;
  const days = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
  const configure = () =>
    edit({
      title: "เวลาบริการแชต · รุ่น " + d.cohort.number,
      note: "ระบุวันและเวลาไทยสำหรับรายงานเท่านั้น มีผลกับคำถามที่เริ่มหลังบันทึก ข้อความนอกเวลายังส่งถึงทีมได้ตามปกติ",
      initial: {
        days: h?.days || [],
        start: h?.start || "",
        end: h?.end || "",
        dates: (h?.dates || []).join("\n"),
      },
      fields: [
        {
          key: "days",
          label: "วันทำการ",
          type: "multi",
          options: days.map((label, i) => ({ value: String(i), label })),
        },
        {
          key: "start",
          label: "เปิดรับ (เวลาไทย)",
          placeholder: "09:00",
          max: 5,
          half: true,
        },
        {
          key: "end",
          label: "สิ้นสุด (เวลาไทย)",
          placeholder: "17:00",
          max: 5,
          half: true,
        },
        {
          key: "dates",
          label: "วันหยุดเพิ่มเติม",
          type: "textarea",
          placeholder: "2027-01-01",
          hint: "ใส่วันละบรรทัด ตามปี ค.ศ. YYYY-MM-DD",
          optional: true,
          max: 3500,
        },
        { key: "reason", label: "เหตุผลการกำหนดเวลาบริการ", max: 400 },
      ],
      validate: (v) =>
        [v.start, v.end].every((x) =>
          /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x)),
        ) && String(v.end) > String(v.start)
          ? undefined
          : "ใส่เวลาเปิดก่อนเวลาปิดในรูปแบบ HH:mm",
      submit: "บันทึกเวลาบริการ",
      save: (v) => run("task.hours", v),
    });
  return (
    <section>
      <div className="op-reportline">
        <h2>การตอบแชตของ RM</h2>
        <div className="op-actions">
          {can("task.hours") && (
            <Button onClick={configure}>ตั้งเวลาบริการ</Button>
          )}
          {can("chat.send") && (
            <Button onClick={() => go({ view: "chats", tab: "waiting" })}>
              ดูแชตรอทีมตอบ
            </Button>
          )}
        </div>
      </div>
      <p className="op-note">
        {h
          ? h.days
              .slice()
              .sort()
              .map((x) => days[Number(x)])
              .join(" ") +
            " " +
            h.start +
            "–" +
            h.end +
            " น. (ไทย) · ยกเว้นวันหยุด " +
            h.dates.length +
            " วัน · เริ่มนับ " +
            dateTime(h.since) +
            " น."
          : "ยังไม่ได้กำหนดเวลาบริการ จึงแสดงเวลาจริงรวมวันหยุด"}{" "}
        · ไม่นับการเปิดอ่านหรือข้อความระบบเป็นการตอบ
      </p>
      <Numbers rows={data.rows} />
    </section>
  );
}
