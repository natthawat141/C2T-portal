import { missingReceipt } from "../lib/business";
import { UnstyledButton } from "@mantine/core";
import {
  ChevronRight,
  ArrowUpRight,
  CalendarDays,
  RefreshCw,
  CheckCheck,
} from "lucide-react";
import type { OfficeData } from "@c2t/types/office";
import {
  useOffice,
  type Query,
  day,
  time,
  dateTime,
  dateInput,
} from "../lib/context";
import { links } from "../lib/navigation";
import { taskTests } from "../lib/tasks";
import {
  Button,
  Header,
  Empty,
  IconButton,
  Tabs,
} from "../components/Controls";

type Item = {
  label: string;
  count: number;
  unit: string;
  priority: number;
  to: Query;
  detail: string;
  action: string;
};
const portal = import.meta.env.MODE === "portal";
const theme = ["เร่งด่วน", "ต้องดำเนินการต่อ", "เตรียมงาน"];
function workItems(d: OfficeData) {
  const tasks: Item[] = [];
  const can = (key: string) => d.context.actions.includes(key);
  const add = (
    priority: number,
    label: string,
    detail: string,
    count: number,
    unit: string,
    action: string,
    to: Query,
  ) => {
    if (count && d.context.pages.includes(to.view))
      tasks.push({ priority, label, detail, count, unit, action, to });
  };
  if (portal && d.context.role === "X" && d.cohort.state !== "alumni") {
    if (!d.cohort.starts)
      add(
        1,
        "ตั้งค่ารุ่นแรก",
        "กำหนดชื่อหลักสูตร วันเรียน และจำนวนที่รับ",
        1,
        "รุ่น",
        "ตั้งค่ารุ่น",
        { view: "cohorts", tab: "manage" },
      );
    if (!d.people.length)
      add(1, "เพิ่มสมาชิกรุ่นนี้", "นำรายชื่อที่ยืนยันแล้วเข้าทะเบียน", 1, "รุ่น", "เปิดทะเบียน", {
        view: "members",
      });
  }
  const now = Date.parse(d.now);
  const tests = taskTests(d.now);
  const my = !can("task.move");
  function addTasks(tab: string, label: string, priority: number) {
    const jobs = d.tasks
      .filter(tests[tab])
      .sort((a, b) => a.due.localeCompare(b.due));
    if (!jobs.length) return;
    const first = jobs[0];
    add(
      priority,
      label,
      first.name + " · " + first.subject + " · " + dateTime(first.due),
      jobs.length,
      "งาน",
      my ? "เริ่มงาน" : "ตรวจงาน",
      { view: "tasks", tab, id: my ? first.id : undefined },
    );
  }
  if (!my) addTasks("returned", "งานรอจัดผู้รับผิดชอบ", 0);
  if (my) addTasks("requested", "หัวหน้าขอความคืบหน้า", 0);
  addTasks("overdue", "งานติดตามเกินกำหนด", 0);
  addTasks("pending", my ? "รอคุณรับงาน" : "ผู้รับยังไม่ยืนยัน", 1);
  addTasks("today", "ครบกำหนดวันนี้", 1);
  addTasks("upcoming", "งานติดตามวันถัดไป", 2);
  const unread =
    d.chat?.threads.filter((t) => t.unread || t.invited).length ?? 0;
  add(1, "แชตที่ยังไม่ได้อ่าน", "ข้อความใหม่และคำเชิญเข้าห้อง", unread, "ห้อง", "เปิดแชต", {
    view: "chats",
    tab: "unread",
  });
  const eligible = d.people.filter((p) => p.status === "approved");
  if (
    portal &&
    d.cohort.state !== "alumni" &&
    eligible.length &&
    can("event.save") &&
    !d.meetings.some((m) => m.state !== "cancelled")
  )
    add(
      1,
      "เพิ่มกิจกรรมแรก",
      "กำหนดวันเรียน สถานที่ และเอกสาร แล้วตรวจรายชื่อก่อนเผยแพร่",
      1,
      "นัด",
      "เปิดตาราง",
      { view: "schedule" },
    );
  const unowned = eligible.filter((p) => !p.owner).length;
  const solo =
    !!d.cohort.operationsOwner && !d.staff.some((s) => s.role === "R");
  if (can("member.assign") && !solo)
    add(
      d.cohort.operationsOwner ? 2 : 0,
      d.cohort.operationsOwner ? "สมาชิกที่ Root ยังดูแลอยู่" : "สมาชิกยังไม่มีผู้ดูแลหลัก",
      d.cohort.operationsOwner
        ? "เลือกสมาชิกเมื่อต้องการส่งต่อให้ RM"
        : "มอบหมาย RM ก่อนเริ่มติดตาม",
      unowned,
      "คน",
      "มอบหมาย",
      { view: "members", filter: "unassigned" },
    );
  if (d.context.pages.includes("cases")) {
    const open = d.cases.filter((t) => t.state !== "resolved");
    const late = open.filter((t) => t.due && Date.parse(t.due) < now);
    if (my)
      add(
        1,
        "เคสที่ฉันรับไว้",
        "ตรวจคำตอบล่าสุดและสิ่งที่ต้องทำต่อ",
        open.filter((t) => t.owner === d.context.grant).length,
        "เคส",
        "เปิดเคสของฉัน",
        { view: "cases", filter: "mine" },
      );
    add(
      0,
      "เคสเกินกำหนด",
      "ตรวจผู้รับผิดชอบและเวลาที่สมาชิกได้รับคำตอบล่าสุด",
      late.length,
      "เคส",
      "ตรวจเคส",
      { view: "cases", filter: "due" },
    );
    add(
      1,
      "เคสรอรับเรื่อง",
      "ตรวจงานที่ส่งต่อมาหรือยังไม่มีผู้รับ",
      open.filter((t) => t.toMe || (!t.owner && !t.offered)).length,
      "เคส",
      "เปิดกล่องบริการ",
      { view: "cases", filter: "received" },
    );
  }
  const pending = d.needs
    .filter((n) => n.callback && n.status === "pending")
    .sort(
      (a, b) =>
        (a.due || "z").localeCompare(b.due || "z") || a.at.localeCompare(b.at),
    );
  const first = pending[0];
  if (first)
    add(
      first.due && Date.parse(first.due) < now ? 0 : 1,
      "สมาชิกขอให้ติดต่อกลับ",
      first.subject + (first.due ? " · " + dateTime(first.due) : ""),
      pending.length,
      "เรื่อง",
      "เปิดคำขอ",
      {
        view: "needs",
        filter: "callback",
        id: pending.length === 1 ? first.id : undefined,
      },
    );
  add(
    1,
    "พร้อมส่งให้ BD",
    "สมาชิกอนุญาตแล้ว",
    d.needs.filter((n) => n.status === "ready" && n.consent).length,
    "เรื่อง",
    "ส่งต่อ",
    { view: "needs", filter: "ready" },
  );
  if (portal && can("deal.more")) {
    const replies = d.deals.filter(
      (t) =>
        t.stage === "returned" &&
        t.owner &&
        !t.paused &&
        t.contactAllowed !== false,
    );
    if (replies.length)
      add(
        1,
        "BD ขอข้อมูลเพิ่ม",
        replies[0].topic + " · " + replies[0].next,
        replies.length,
        "ดีล",
        "ตอบ BD",
        {
          view: "deals",
          filter: "returned",
          id: replies.length === 1 ? replies[0].id : undefined,
        },
      );
  }
  if (portal && can("deal.transfer")) {
    const lateDeals = d.deals.filter(
      (t) =>
        !!t.owner &&
        !t.paused &&
        !!t.due &&
        Date.parse(t.due) < now &&
        ["new", "contacted", "negotiating"].includes(t.stage),
    );
    if (lateDeals.length)
      add(
        0,
        "BD เลยนัดติดตาม",
        lateDeals[0].assigned + " · " + lateDeals[0].topic,
        lateDeals.length,
        "ดีล",
        "ดูดีล",
        {
          view: "deals",
          filter: "overdue",
          id: lateDeals.length === 1 ? lateDeals[0].id : undefined,
        },
      );
  }
  if (can("deal.transfer")) {
    const back = d.deals.filter(
      (t) =>
        !t.paused &&
        !t.owner &&
        !["won", "lost", "withdrawn"].includes(t.stage),
    );
    if (back.length)
      add(
        0,
        "เลือก BD รับช่วง",
        "ยืนยันผู้รับใหม่กับสมาชิก",
        back.length,
        "เรื่อง",
        "ตรวจดีล",
        { view: "deals", id: back[0].id },
      );
  }
  if (can("deal.income")) {
    const waiting = d.deals.filter(missingReceipt);
    if (waiting.length)
      add(
        1,
        "รอยืนยันรายรับจริง",
        "ตรวจยอดกับหลักฐานรับเงิน",
        waiting.length,
        "ดีล",
        "ตรวจยอด",
        { view: "deals", id: waiting[0].id },
      );
  }
  if (can("need.reassign") && !solo)
    add(
      0,
      "คำขอติดต่อที่ยังไม่มีผู้รับ",
      "มอบหมายให้ทีมดูแลคุยกับสมาชิก",
      d.needs.filter(
        (n) =>
          !n.owner &&
          !n.callback &&
          !["referred", "closed", "withdrawn"].includes(n.status),
      ).length,
      "เรื่อง",
      "มอบหมาย",
      { view: "needs", filter: "unassigned" },
    );
  if (can("notice.retry"))
    add(
      0,
      "การแจ้งเตือนส่งไม่ถึง",
      "ตรวจช่องทางและเลือกรายการที่จะส่งซ้ำ",
      d.notices.filter((n) => n.status === "failed").length,
      "รายการ",
      "ตรวจการส่ง",
      { view: "notices", filter: "failed" },
    );
  if (can("review.decide"))
    add(
      0,
      "คำร้องรอทบทวนผล",
      "ตรวจหลักฐานก่อนแจ้งผลให้สมาชิก",
      d.reviews.filter((r) => r.state === "pending" && r.by !== d.context.id)
        .length,
      "เรื่อง",
      "ทบทวน",
      { view: "reviews", filter: "pending" },
    );
  if (can("review.decide"))
    add(
      1,
      "รอผู้มีสิทธิ์อีกคนทบทวน",
      "รายการที่คุณแก้เองต้องให้ผู้มีสิทธิ์อีกคนตรวจ",
      d.reviews.filter((r) => r.state === "pending" && r.by === d.context.id)
        .length,
      "เรื่อง",
      "ดูรายการ",
      { view: "reviews", filter: "pending" },
    );
  for (const m of d.meetings) {
    const event = m.id;
    const rows = d.invites.filter((i) => i.event === event);
    const detail = m.title + " · " + dateTime(m.starts) + " น.";
    if (m.state === "published") {
      if (
        portal &&
        can("attendance.open") &&
        !m.mirror &&
        d.cohort.state !== "alumni"
      ) {
        const remaining = rows.filter((i) => !i.attendance).length;
        const ended = Date.parse(m.ends) <= now;
        if (
          m.checkin === "waiting" &&
          m.required &&
          rows.length &&
          dateInput(m.starts).slice(0, 10) <= dateInput(d.now).slice(0, 10)
        )
          add(
            ended ? 0 : 1,
            ended ? "ยังไม่มีบันทึกเข้าเรียน" : "เตรียมเช็กชื่อวันนี้",
            detail,
            rows.length,
            "คน",
            "เปิดหน้าเช็กชื่อ",
            { view: "attendance", event },
          );
        if (m.checkin === "open" && !remaining)
          add(1, "เช็กชื่อครบแล้ว", detail, 1, "นัด", "ตรวจและปิดรอบ", {
            view: "attendance",
            event,
          });
        if (m.checkin === "closed" && remaining)
          add(
            0,
            "ปิดรอบแล้วแต่ยังมีคนไม่ระบุผล",
            detail,
            remaining,
            "คน",
            "ตรวจรายชื่อ",
            { view: "attendance", event, filter: "missing" },
          );
        if (m.paperDue)
          add(0, "รอตรวจยอดใบเช็กชื่อสำรอง", detail, 1, "นัด", "ตรวจยอด", {
            view: "attendance",
            event,
          });
        if (
          ended &&
          can("event.finish") &&
          m.checkin !== "open" &&
          !m.paperDue &&
          (!m.required || m.checkin === "closed") &&
          (m.checkin !== "closed" || !remaining)
        )
          add(1, "รอจบกิจกรรม", detail, 1, "นัด", "ตรวจกิจกรรม", {
            view: "schedule",
            id: event,
          });
      }
      if (can("attendance.mark") && m.checkin === "open")
        add(
          0,
          "กำลังเช็กชื่อ",
          detail,
          rows.filter((i) => !i.attendance).length,
          "คนที่ยังไม่เช็ก",
          "ลงชื่อ",
          { view: "attendance", event, filter: "missing" },
        );
      if ((can("call.assign") || can("call.log")) && m.respond !== false) {
        const due = rows.filter(
          (i) => !i.shadow && i.rsvp === "pending" && i.status === "due",
        );
        const late = due.filter((i) => i.attempts > 0);
        const waiting = rows.filter(
          (i) => !i.shadow && i.rsvp === "pending" && i.status === "review",
        );
        add(0, "งานโทรที่ต้องตรวจข้อมูล", detail, waiting.length, "คน", "ตรวจคิว", {
          view: "queue",
          event,
          filter: "review",
        });
        add(
          late.length ? 0 : 1,
          "ถึงเวลาติดตามคำตอบ",
          detail + (late.length ? " · เลยนัด " + late.length + " คน" : ""),
          due.length,
          "คน",
          "เปิดคิวโทร",
          { view: "queue", event, filter: "due" },
        );
      }
      if (can("event.roster") && m.respond !== false && !can("call.assign"))
        add(
          1,
          "ยังไม่ตอบคำเชิญ",
          detail,
          rows.filter((i) => i.rsvp === "pending").length,
          "คน",
          "ดูรายชื่อ",
          { view: "invitations", event, filter: "pending" },
        );
    }
    if (m.state === "done" && can("score.publish")) {
      const marks = d.marks.filter((k) => k.event === event);
      add(
        1,
        "ร่างคะแนนรายบุคคล",
        detail,
        marks.filter(
          (k) =>
            k.person &&
            k.state === "draft" &&
            rows.some((i) => i.person === k.person),
        ).length,
        "คน",
        "ตรวจคะแนน",
        { view: "scores", event, filter: "ready" },
      );
      add(
        1,
        "คะแนนกลุ่มรอประกาศ",
        detail,
        marks.filter(
          (k) =>
            k.group &&
            k.state === "submitted" &&
            k.by !== d.context.id &&
            d.teams.some((t) => t.id === k.group && t.published),
        ).length,
        "กลุ่ม",
        "ตรวจคะแนน",
        { view: "scores", event, tab: "team", filter: "ready" },
      );
    }
  }
  if (can("member.review"))
    add(
      1,
      "ทะเบียนรอพิจารณา",
      "ตรวจสมาชิกเดิมก่อนอนุมัติรหัสผู้เรียน",
      d.people.filter((p) => p.status === "pending").length,
      "คน",
      "ตรวจทะเบียน",
      { view: "members", filter: "pending" },
    );
  if (can("grant.review"))
    add(
      1,
      "คำขอสิทธิ์เจ้าหน้าที่",
      "ตรวจขอบเขตและวันสิ้นสุดของสิทธิ์",
      d.grants.filter((g) => g.state === "requested").length,
      "คำขอ",
      "ตรวจสิทธิ์",
      { view: "permissions", filter: "requested" },
    );
  if (can("member.access")) {
    const inactive = eligible.filter((m) => !m.activated);
    if (portal) {
      const groups = [
        ["help", "สมาชิกขอความช่วยเหลือเข้า Portal", "ติดต่อกลับเพื่อตรวจปัญหา"],
        ["failed", "แจ้งวิธีเข้า Portal ไม่สำเร็จ", "ตรวจช่องทางติดต่อและแจ้งสมาชิกอีกครั้ง"],
        ["new", "ยังไม่มีบันทึกการแจ้งเข้า Portal", "แจ้งลิงก์ให้สมาชิก แล้วบันทึกช่องทางที่ใช้"],
        ["notified", "แจ้งแล้ว ยังไม่เข้า Portal", "ตรวจรายชื่อก่อนติดต่อซ้ำ"],
      ] as const;
      for (const [filter, title, description] of groups)
        add(
          filter === "new" || filter === "notified" ? 2 : 1,
          title,
          description,
          inactive.filter((m) => (m.accessState ?? "new") === filter).length,
          "คน",
          "ตรวจรายชื่อ",
          { view: "members", tab: "access", filter },
        );
    } else
      add(
        2,
        "สมาชิกยังไม่เข้าใช้งาน",
        "ตรวจอายุคำเชิญก่อนออกลิงก์ใหม่",
        inactive.length,
        "คน",
        "ดูคำเชิญ",
        { view: "members", tab: "access" },
      );
  }
  if (
    can("group.place") &&
    d.cohort.features.includes("groups") &&
    (!portal || d.teams.length > 0)
  )
    add(
      2,
      "รอจัดกลุ่มเรียน",
      "จัดทุกคนให้ครบก่อนเผยแพร่กลุ่ม",
      eligible.filter((m) => !m.group).length,
      "คน",
      "จัดกลุ่ม",
      { view: "groups", filter: "unassigned" },
    );
  if (can("event.publish"))
    add(
      2,
      "กิจกรรมฉบับร่าง",
      "ตรวจเวลา สถานที่ และรายชื่อผู้รับก่อนส่ง",
      d.meetings.filter((m) => m.state === "draft").length,
      "นัด",
      "ดูร่าง",
      { view: "schedule", filter: "draft" },
    );
  return tasks.sort((a, b) => a.priority - b.priority);
}

export function Work() {
  const { d, q, go, patch, reload, busy } = useOffice();
  const all = workItems(d);
  const priorities = ["all", "0", "1", "2"];
  const tab = priorities.find((id) => id === q.tab) ?? "all";
  const upcoming = d.meetings
    .filter(
      (m) => m.state === "published" && Date.parse(m.ends) > Date.parse(d.now),
    )
    .sort((a, b) => a.starts.localeCompare(b.starts));
  const slices = theme.map((label, index) => ({
    label,
    items: all.filter((t) => t.priority === index),
    index,
  }));
  const relevant = slices.filter(
    (s) => s.items.length && (tab === "all" || tab === String(s.index)),
  );
  const roles = d.context.pages;
  const people = d.people.filter((p) => p.status === "approved");
  const team = d.workloads.filter((x) => x.assigned || x.waiting || x.due);
  const link = roles.includes("cohorts")
    ? "cohorts"
    : roles.includes("report")
      ? "report"
      : "schedule";
  return (
    <>
      <Header>
        <IconButton
          icon={RefreshCw}
          title="อัปเดตรายการ"
          onClick={reload}
          disabled={busy}
        />
        {roles.includes("report") && (
          <Button icon={ArrowUpRight} onClick={() => go({ view: "report" })}>
            รายงานรุ่น
          </Button>
        )}
      </Header>
      <div className="detail work-home">
        <div className="detail-main">
          {(!portal ||
            tab !== "all" ||
            slices.filter((s) => s.items.length).length > 1) && (
            <Tabs
              active={tab}
              onChange={(tab) => patch({ tab })}
              tabs={[
                { id: "all", label: "ทั้งหมด", count: all.length },
                ...slices
                  .filter(
                    (s) => !portal || s.items.length || String(s.index) === tab,
                  )
                  .map((s) => ({
                    id: String(s.index),
                    label: s.index === 1 ? "ต้องทำต่อ" : s.label,
                    count: s.items.length,
                  })),
              ]}
            />
          )}
          <div className="scroll-page work-scroll">
            {!relevant.length && (
              <Empty
                icon={CheckCheck}
                title={
                  tab === "all"
                    ? portal && d.context.role === "R"
                      ? "ไม่มีงานค้างของคุณ"
                      : "ไม่มีงานค้างในรุ่นนี้"
                    : "ไม่มีงานในหมวดนี้"
                }
                action={
                  tab !== "all" ? (
                    <Button onClick={() => patch({ tab: "all" })}>
                      ดูงานทั้งหมด
                    </Button>
                  ) : (
                    <Button onClick={() => go({ view: "schedule" })}>
                      ดูตารางกิจกรรม
                    </Button>
                  )
                }
              />
            )}
            {relevant.map((s) => (
              <section key={s.index}>
                <h2 className={"work-section priority-" + s.index}>
                  <span />
                  {s.label}
                </h2>
                {s.items.map((t) => {
                  const Icon = links[t.to.view][1];
                  return (
                    <UnstyledButton
                      className="work-item"
                      key={t.label + "-" + (t.to.event ?? "")}
                      onClick={() => go(t.to)}
                    >
                      <Icon size={17} />
                      <span className="work-name">
                        <strong>{t.label}</strong>
                        <small>{t.detail}</small>
                      </span>
                      <span className="work-total">
                        {t.count} {t.unit}
                      </span>
                      <span className="work-action">
                        {t.action}
                        <ChevronRight size={14} />
                      </span>
                    </UnstyledButton>
                  );
                })}
              </section>
            ))}
          </div>
        </div>
        <aside className="inspector work-side">
          <section>
            <UnstyledButton
              className="work-title"
              onClick={() => go({ view: link })}
            >
              รุ่น {d.cohort.number} · {d.cohort.label}
              <ChevronRight size={15} />
            </UnstyledButton>
            {roles.includes("members") && (
              <UnstyledButton
                className="work-metric"
                onClick={() => go({ view: "members", filter: "approved" })}
              >
                <span>
                  {d.context.role === "H" ? "สมาชิกในทีม" : "สมาชิกที่อนุมัติแล้ว"}
                </span>
                <strong>{people.length} คน</strong>
              </UnstyledButton>
            )}
            <UnstyledButton
              className="work-metric"
              onClick={() => go({ view: "schedule", filter: "published" })}
            >
              <span>กิจกรรมที่ประกาศ</span>
              <strong>
                {d.meetings.filter((m) => m.state === "published").length} นัด
              </strong>
            </UnstyledButton>
          </section>
          <section>
            <UnstyledButton
              className="work-title"
              onClick={() => go({ view: "schedule" })}
            >
              กิจกรรมถัดไป
              <ChevronRight size={15} />
            </UnstyledButton>
            {!upcoming.length && <small>ยังไม่มีกิจกรรมที่กำลังจะถึง</small>}
            {upcoming.slice(0, 3).map((m) => (
              <UnstyledButton
                key={m.id}
                className="work-next"
                onClick={() => go({ view: "schedule", id: m.id })}
              >
                <CalendarDays size={15} />
                <span>
                  {m.title}
                  <small>
                    {day(m.starts)} · {time(m.starts)}–{time(m.ends)} น.
                  </small>
                </span>
              </UnstyledButton>
            ))}
          </section>
          {team.length > 0 &&
            roles.includes("members") &&
            roles.includes("queue") && (
              <section>
                <h3>ผู้ดูแลหลัก</h3>
                {team
                  .filter((r) => r.assigned)
                  .map((t) => (
                    <UnstyledButton
                      key={t.id}
                      className="work-metric"
                      onClick={() => go({ view: "members", filter: t.id })}
                    >
                      <span>{t.name}</span>
                      <strong>{t.assigned} คน</strong>
                    </UnstyledButton>
                  ))}
              </section>
            )}
          <p className="work-timestamp">อัปเดต {dateTime(d.now)} น. · เวลาไทย</p>
        </aside>
      </div>
    </>
  );
}
