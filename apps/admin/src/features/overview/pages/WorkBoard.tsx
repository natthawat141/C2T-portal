import { matchesDeal } from "@/features/deals/public";
import { ShiftReview } from "../components/ShiftReview";
import { useWorkClock } from "@/hooks/useWorkClock";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { Alert, Loader, Button, Badge, Progress, Text } from "@mantine/core";
import {
  ChevronRight,
  ArrowUpRight,
  CalendarDays,
  UsersRound,
  Inbox,
  PhoneCall,
  UserRoundPlus,
  ClipboardCheck,
  MessageSquareText,
  Handshake,
  ListChecks,
  GraduationCap,
  CircleCheck,
  History,
  type LucideIcon,
} from "lucide-react";
import { getClassroom } from "@/features/classroom/public";
import type { Detail } from "@/api/cohortTypes";
import { destination, type Page } from "@/shared/menuPolicy";
import { dates } from "@/shared/dates";
import { message } from "@/api/staffApi";
import "./work-board.css";

type Metric = [string, number, LucideIcon, Page?];
type Task = [string, number, LucideIcon, Page, string?];
const day = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  timeZone: "Asia/Bangkok",
});
const month = new Intl.DateTimeFormat("th-TH", {
  month: "short",
  timeZone: "Asia/Bangkok",
});
const time = new Intl.DateTimeFormat("th-TH", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
});
function TimeBlock({ at }: { at: string }) {
  const date = new Date(at);
  return (
    <time dateTime={at} className="wb-date">
      <b>{day.format(date)}</b>
      {month.format(date)}
    </time>
  );
}
export function Overview({ data }: { data: Detail }) {
  const now = useWorkClock();
  const { learners, classes, open } = data.summary!;
  const lead = data.roles.includes("L"),
    director = data.roles.includes("D"),
    manage = lead || director || data.roles.includes("P");
  const approved = data.members.filter((m) => m.status === "approved");
  const events = data.sessions.filter(
    (s) => s.publishedAt && Date.parse(s.endsAt) > now,
  );
  const due = data.calls.filter((c) => c.nextAt && Date.parse(c.nextAt) <= now);
  const pending = data.reviews.filter((r) => r.canReview || r.canApply);
  const metrics: Metric[] = [
    ["สมาชิกที่ลงทะเบียน", learners, UsersRound, manage ? "members" : undefined],
    ["คาบที่เผยแพร่", classes, CalendarDays, manage ? "sessions" : undefined],
    ["คำขอที่ยังไม่ปิด", open, Inbox, lead ? "tickets" : undefined],
  ];
  if (manage)
    metrics.push(["คำขอเปลี่ยนข้อมูล", pending.length, ClipboardCheck, "reviews"]);
  const tasks: Task[] = [];
  if (lead) {
    const overdueBySession = events
      .map((s) => ({ s, n: due.filter((c) => c.sessionId === s.id).length }))
      .filter((x) => x.n);
    for (const { s, n } of overdueBySession)
      tasks.push([
        "ถึงเวลาโทรซ้ำ · " + s.title,
        n,
        PhoneCall,
        "calls",
        "&filter=due&session=" + s.id,
      ]);
    tasks.push(
      [
        "รอมอบหมายผู้ดูแล",
        approved.filter(
          (m) =>
            !m.rmGrantId || !data.rmOptions.some((r) => r.id === m.rmGrantId),
        ).length,
        UserRoundPlus,
        "members",
        "&filter=available",
      ],
      [
        "รออนุมัติสมาชิก",
        data.members.filter((m) => m.status === "pending").length,
        UsersRound,
        "members",
        "&filter=pending",
      ],
      [
        "คำขอช่วยเหลือที่ยังไม่ปิด",
        data.requests.length,
        MessageSquareText,
        "tickets",
      ],
    );
  }
  if (pending.length)
    tasks.push(["คำขอที่ต้องดำเนินการ", pending.length, ListChecks, "reviews"]);
  if (director) {
    tasks.push(["คำขอตรวจสอบคะแนน", data.openAppeals, ListChecks, "marks"]);
    for (const id of data.pendingTeamScores ?? [])
      tasks.push([
        "รอตรวจคะแนนทีม · " + data.sessions.find((s) => s.id === id)?.title,
        1,
        GraduationCap,
        "marks",
        "&mode=team&session=" + encodeURIComponent(id),
      ]);
    for (const sessionId of new Set(
      data.marks.filter((m) => !m.published).map((m) => m.sessionId),
    ))
      tasks.push([
        "รอประกาศคะแนน · " +
          data.sessions.find((s) => s.id === sessionId)?.title,
        data.marks.filter((m) => m.sessionId === sessionId && !m.published)
          .length,
        GraduationCap,
        "marks",
        "&session=" + sessionId + "&filter=draft",
      ]);
  }
  const hasDeals = data.roles.includes("B");
  const tracked = hasDeals ? data.deals : [];
  const countDeals = (filter: "new" | "paused" | "closed" | "due") =>
    tracked.filter((d) => matchesDeal(d, filter, now)).length;
  if (hasDeals)
    tasks.push(
      ["ดีลที่รอติดต่อ", countDeals("new"), Handshake, "deals", "&filter=new"],
      ["ดีลถึงนัดติดตาม", countDeals("due"), Handshake, "deals", "&filter=due"],
    );
  const active = tasks.filter((t) => t[1] > 0);
  // One deal may be both awaiting first contact and due today.
  const overlap = tracked.filter(
    (d) => matchesDeal(d, "new", now) && matchesDeal(d, "due", now),
  ).length;
  const total = active.reduce((n, t) => n + t[1], 0) - overlap;
  const next = events[0];
  const calls = data.calls.filter((c) => c.sessionId === next?.id);
  const states: [string, number, string, string][] = [
    [
      "ยืนยันมาเรียน",
      calls.filter((c) => c.outcome === "confirmed").length,
      "#2a967a",
      "confirmed",
    ],
    [
      "นัดโทรซ้ำ",
      calls.filter((c) => c.outcome === "retry").length,
      "#e4a044",
      "retry",
    ],
    [
      "มาไม่ได้",
      calls.filter((c) => c.outcome === "unavailable").length,
      "#d45a60",
      "unavailable",
    ],
    [
      "ยังไม่ติดต่อ",
      Math.max(approved.length - calls.length, 0),
      "#d8e1ef",
      "waiting",
    ],
  ];
  return (
    <div className="work-board">
      <div className="wb-stats">
        {metrics.map(([label, n, Icon, page]) => {
          const body = (
            <>
              <div>
                <Icon size={16} />
                {label}
              </div>
              <strong>{n}</strong>
              {page && <ArrowUpRight size={15} />}
            </>
          );
          return page ? (
            <Link key={label} to={destination(page, data.id)}>
              {body}
            </Link>
          ) : (
            <div key={label}>{body}</div>
          );
        })}
      </div>
      {manage && (
        <>
          <div className="wb-grid">
            <section>
              <div className="wb-title">
                <h2>งานของคุณ</h2>
                <span>
                  {active.length} คิว · {total} รายการ
                </span>
                {lead && (
                  <ShiftReview
                    data={data}
                    tasks={active
                      .filter((t) => t[3] !== "calls" && t[3] !== "tickets")
                      .map(([label, count, , page, suffix]) => ({
                        label,
                        count,
                        to: destination(page, data.id) + (suffix ?? ""),
                      }))}
                  />
                )}
              </div>
              {active.map(([label, count, Icon, page, suffix], i) => (
                <Link
                  key={label + i}
                  className="wb-line"
                  to={destination(page, data.id) + (suffix ?? "")}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  <b>{count}</b>
                  <ChevronRight size={15} />
                </Link>
              ))}
              {overlap > 0 && (
                <Text size="sm" c="gray.7" mt="xs">
                  ดีลรอติดต่อ {overlap} รายการถึงนัดแล้ว ยอดรวมนับแต่ละดีลครั้งเดียว
                </Text>
              )}
              {!active.length && (
                <p className="wb-ok">
                  <CircleCheck size={17} />
                  ไม่มีรายการค้างในคิวนี้
                </p>
              )}
              {hasDeals && (
                <div className="wb-follow">
                  <div className="wb-title">
                    <h2>ดีลที่พักและปิดแล้ว</h2>
                  </div>
                  {(["paused", "closed"] as const).map((filter) => (
                    <Link
                      key={filter}
                      className="wb-line"
                      to={destination("deals", data.id) + "&filter=" + filter}
                    >
                      <Handshake size={17} />
                      <span>
                        {filter === "paused" ? "ดีลพักติดตาม" : "ดีลปิดแล้ว"}
                      </span>
                      <b>{countDeals(filter)}</b>
                      <ChevronRight size={15} />
                    </Link>
                  ))}
                </div>
              )}
              {lead && next && (
                <div className="wb-follow">
                  <div className="wb-title">
                    <h2>ติดตามก่อนเรียน</h2>
                    <Link
                      to={destination("calls", data.id) + "&session=" + next.id}
                    >
                      เปิดคิวโทร <ArrowUpRight size={14} />
                    </Link>
                  </div>
                  <p>
                    {next.title} · {dates.format(new Date(next.startsAt))}
                  </p>
                  {approved.length ? (
                    <>
                      <Progress.Root size={9} aria-hidden>
                        {states.map(([label, n, shade]) =>
                          n > 0 ? (
                            <Progress.Section
                              key={label}
                              value={(100 * n) / approved.length}
                              color={shade}
                            />
                          ) : null,
                        )}
                      </Progress.Root>
                      <div className="wb-legend">
                        {states.map(([label, n, shade, filter]) => (
                          <Link
                            key={label}
                            to={
                              destination("calls", data.id) +
                              "&session=" +
                              next.id +
                              "&filter=" +
                              filter
                            }
                          >
                            <i style={{ background: shade }} />
                            {label}
                            <b>{n}</b>
                          </Link>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p>ยังไม่มีผู้เรียนที่อนุมัติแล้ว</p>
                  )}
                </div>
              )}
            </section>
            <section>
              <div className="wb-title">
                <h2>คาบถัดไป</h2>
                <Link to={destination("sessions", data.id)}>
                  ตารางเรียน <ArrowUpRight size={14} />
                </Link>
              </div>
              {events.slice(0, 5).map((s) => (
                <Link
                  key={s.id}
                  className="wb-line wb-meeting"
                  to={destination("sessions", data.id) + "&record=" + s.id}
                >
                  <TimeBlock at={s.startsAt} />
                  <span>
                    {s.title}
                    <small>
                      {time.format(new Date(s.startsAt))}–
                      {time.format(new Date(s.endsAt))} · {s.venue}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </Link>
              ))}
              {!events.length && <p className="wb-ok">ยังไม่มีคาบที่กำลังจะมาถึง</p>}
              {lead && (
                <div className="wb-follow">
                  <div className="wb-title">
                    <h2>ภาระงานทีมดูแล</h2>
                    <Link to={destination("members", data.id)}>
                      มอบหมาย <ArrowUpRight size={14} />
                    </Link>
                  </div>
                  {data.rmOptions.map((r) => {
                    const n = approved.filter(
                      (m) => m.rmGrantId === r.id,
                    ).length;
                    return (
                      <div className="wb-load" key={r.id}>
                        <span>{r.administrator.contact}</span>
                        <Progress
                          flex={1}
                          size={6}
                          aria-hidden
                          color="ink"
                          value={(100 * n) / Math.max(approved.length, 1)}
                        />
                        <b>{n} คน</b>
                      </div>
                    );
                  })}
                  {!data.rmOptions.length && (
                    <Link
                      className="wb-ok"
                      to={destination("requests", data.id)}
                    >
                      ยังไม่มีเจ้าหน้าที่ Support · ขอสิทธิ์ให้ทีม
                    </Link>
                  )}
                </div>
              )}
            </section>
          </div>
          <Link className="wb-jump" to={destination("reports", data.id)}>
            <History size={17} /> ดูรายงานการเข้าเรียนและประวัติการทำงาน{" "}
            <ChevronRight size={15} />
          </Link>
        </>
      )}
    </div>
  );
}
const actions: Record<string, string> = {
  "session.created": "เพิ่มร่างคาบเรียน",
  "session.published": "เผยแพร่คาบเรียน",
  "session.edited": "แก้ไขร่างคาบเรียน",
  "call.confirmed": "ยืนยันมาเรียน",
  "call.unavailable": "แจ้งว่ามาไม่ได้",
  "call.retry": "นัดโทรซ้ำ",
  "enrolled.approved": "เพิ่มผู้เรียน",
  "enrolled.pending": "รออนุมัติผู้เรียน",
  "mark.draft": "บันทึกร่างคะแนน",
  "mark.published": "ประกาศคะแนน",
  "groups.published": "ประกาศกลุ่ม",
  "groups.hidden": "หยุดแสดงกลุ่ม",
  "group.created": "สร้างกลุ่ม",
  "group.assigned": "จัดผู้เรียนเข้ากลุ่ม",
  "group.removed": "ถอดผู้เรียนจากกลุ่ม",
  "group.renamed": "เปลี่ยนชื่อกลุ่ม",
  "attendance.present": "เช็กชื่อมาเรียน",
  "attendance.absent": "เช็กชื่อขาด",
  "attendance.late": "เช็กชื่อมาสาย",
  "attendance.excused": "บันทึกการลา",
  "deal.referred": "ส่งต่อให้ BD",
  "deal.claimed": "รับดีล",
  "deal.transferred": "โอนดีล",
  "deal.contacted": "ติดต่อดีล",
  "deal.negotiating": "เจรจา",
  "deal.won": "ปิดดีล",
  "deal.lost": "ยุติดีล",
  "cohort.created": "เปิดรุ่น",
  "rm.assigned": "มอบหมายผู้ดูแล",
  "rm.removed": "ยกเลิกการมอบหมายผู้ดูแล",
  "request.in_progress": "รับคำขอช่วยเหลือ",
  "request.transfer": "โอนคำขอช่วยเหลือ",
  "request.resolved": "ตอบและปิดคำขอช่วยเหลือ",
  "access.approved": "อนุมัติสิทธิ์เข้าเรียน",
  "access.suspended": "พักสิทธิ์เข้าเรียน",
  "session.hidden": "ถอนคาบที่เผยแพร่",
  "reflection.open": "เปิดรอบประเมิน",
  "reflection.pause": "พักรอบประเมิน",
  "reflection.resume": "เปิดรับคำตอบต่อ",
  "reflection.close": "ปิดรอบประเมิน",
  "suspend.requested": "ยื่นพักสิทธิ์เข้าเรียน",
  "restore.requested": "ยื่นคืนสิทธิ์เข้าเรียน",
  "unpublish.requested": "ยื่นถอนคาบเรียน",
  "suspend.approved": "อนุมัติคำขอพักสิทธิ์",
  "restore.approved": "อนุมัติคำขอคืนสิทธิ์",
  "suspend.active": "ดำเนินการพักสิทธิ์",
  "restore.active": "ดำเนินการคืนสิทธิ์",
  "unpublish.active": "อนุมัติถอนคาบเรียน",
  "suspend.rejected": "ปฏิเสธคำขอพักสิทธิ์",
  "restore.rejected": "ปฏิเสธคำขอคืนสิทธิ์",
  "unpublish.rejected": "ปฏิเสธคำขอถอนคาบเรียน",
};
export function Reports({ data }: { data: Detail }) {
  const query = useQuery({
    queryKey: ["classroom", data.id],
    queryFn: ({ signal }) => getClassroom(data.id, signal),
    refetchInterval: 30000,
    gcTime: 0,
  });
  if (query.isError)
    return (
      <Alert color="red">
        {message(query.error)}{" "}
        <Button onClick={() => void query.refetch()}>ลองใหม่</Button>
      </Alert>
    );
  if (!query.data) return <Loader />;
  const { groups, placements, attendance } = query.data;
  const members = data.members.filter((m) => m.status === "approved");
  const events = data.sessions.filter((s) => s.publishedAt);
  return (
    <div className="work-board">
      <section>
        <div className="wb-title">
          <h2>การเข้าเรียนรายคาบ</h2>
          <Link to={destination("attendance", data.id)}>
            เช็กชื่อ <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="wb-report">
          {events.map((e) => {
            const rows = attendance.filter((a) => a.sessionId === e.id);
            const fixed = query.data.rosters?.find((r) => r.sessionId === e.id);
            const size = fixed?.enrollmentIds.length ?? members.length;
            const count = (key: string) =>
              rows.filter((a) => a.status === key).length;
            return (
              <Link
                className="wb-line"
                key={e.id}
                to={destination("attendance", data.id) + "&session=" + e.id}
              >
                <span>
                  {e.title}
                  <small>
                    {dates.format(new Date(e.startsAt))}
                    {fixed?.legacy ? " · ตรวจสอบรายชื่อเดิม" : ""}
                  </small>
                </span>
                <div className="wb-badges">
                  {Date.parse(e.startsAt) > Date.now() && !rows.length ? (
                    <Badge color="gray" variant="light">
                      ยังไม่เริ่มเรียน
                    </Badge>
                  ) : (
                    [
                      ["มา", count("present")],
                      ["สาย", count("late")],
                      ["ขาด", count("absent")],
                      ["ลา", count("excused")],
                      ["ยังไม่เช็ก", Math.max(0, size - rows.length)],
                    ].map(([label, n], i) => (
                      <Badge
                        key={label}
                        color={["teal", "orange", "red", "indigo", "gray"][i]}
                        variant="light"
                      >
                        {label} {n}
                      </Badge>
                    ))
                  )}
                </div>
                <ChevronRight size={16} />
              </Link>
            );
          })}
        </div>
        {!events.length && <p className="wb-ok">ยังไม่มีคาบที่เผยแพร่</p>}
      </section>
      <div className="wb-grid">
        <section>
          <div className="wb-title">
            <h2>ผู้เรียนในแต่ละกลุ่ม</h2>
            <Link to={destination("groups", data.id)}>
              เปิดกลุ่ม <ArrowUpRight size={14} />
            </Link>
          </div>
          {[...groups, { id: null, name: "ยังไม่มีกลุ่ม" }].map((g) => {
            const n = members.filter(
              (m) =>
                (placements.find((p) => p.enrollmentId === m.id)?.groupId ??
                  null) === g.id,
            ).length;
            return (
              <div className="wb-load" key={g.id ?? "none"}>
                <span>{g.name}</span>
                <Progress
                  flex={1}
                  size={6}
                  aria-hidden
                  color={g.id ? "ink" : "gray"}
                  value={(100 * n) / Math.max(members.length, 1)}
                />
                <b>{n} คน</b>
              </div>
            );
          })}
        </section>
        <section>
          <div className="wb-title">
            <h2>ประวัติงานในรุ่น</h2>
            <span>30 รายการล่าสุด</span>
          </div>
          {!data.history.length && <p className="wb-ok">ยังไม่มีประวัติ</p>}
          {data.history.map((h) => (
            <div className="wb-line" key={h.id}>
              <span>{actions[h.action] ?? h.action}</span>
              <small>{dates.format(new Date(h.occurredAt))}</small>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
