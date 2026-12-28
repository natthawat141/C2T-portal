import { AdminDate } from "@/components/ui/AdminDate";
import { Disclosure } from "@/components/ui/Disclosure";
import {
  Table as MantineTable,
  UnstyledButton,
  Progress,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { reportTarget, unownedCallbacks } from "../../lib/business";
import { useState } from "react";
import { ArrowRight, ChevronRight, Filter, RotateCcw, X } from "lucide-react";
import type { Insight } from "@c2t/types/office";
import { useOffice, day } from "../../lib/context";
import { percent, totals, type Breakdown } from "../../lib/report";
import { Button, Pick, Badge } from "../Controls";
import { confirmedLeave, workName } from "../../lib/reportLabels";

const fmt = (n: number) => n.toLocaleString("th-TH");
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
export function Scope() {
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

export function LessonTable({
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
export function Overview({ b, a }: { b: Breakdown; a: Insight }) {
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
  const callbackList = reportTarget(
    d,
    unownedCallbacks.id,
    callbacks?.value ?? 0,
  );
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
            do: callbackList ? () => go(callbackList) : undefined,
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
            {!!b.eligible && <small> / {fmt(b.eligible)} ครั้ง</small>}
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
            {!!b.received && <small> / {fmt(b.received)} สิทธิ์</small>}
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
              {!!due.total && <small> / {due.total} งาน</small>}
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
        {!tasks.length && <p>ไม่มีเรื่องค้างในช่วงที่เลือก</p>}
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
