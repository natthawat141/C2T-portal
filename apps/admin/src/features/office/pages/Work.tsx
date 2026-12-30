import { lazy, Suspense } from "react";
import { pendingInviteAlerts } from "../lib/invitation";
import { UnstyledButton } from "@mantine/core";
import { rmFollowUps, workItems } from "@c2t/types/office-work";
import {
  ChevronRight,
  ArrowUpRight,
  CalendarDays,
  RefreshCw,
  CheckCheck,
  BookOpen,
  MessagesSquare,
  UserRoundCheck,
} from "lucide-react";
import { useOffice, day, time, fullDate, type Query } from "../lib/context";
import { links } from "../lib/navigation";
import { workBoard, priorities } from "../lib/workBoard";
import {
  WorkFocus,
  AssignFollowUp,
  WelcomeTasks,
  WorkRequests,
} from "../components/WorkFocus";
import { WorkCards, DealCards } from "../components/WorkCards";
import { WorkCalendar } from "../components/WorkCalendar";
import { alertScope } from "../lib/chatAlerts";
import { RmFollowUps } from "../components/RmFollowUps";
import {
  Button,
  Header,
  Empty,
  IconButton,
  Tabs,
} from "../components/Controls";
import "./work.css";

const weekday = new Intl.DateTimeFormat("th-TH", {
  weekday: "long",
  timeZone: "Asia/Bangkok",
});
const portal = import.meta.env.MODE === "portal";

function NextSessions() {
  const { d, go } = useOffice();
  if (!d.context.pages.includes("schedule")) return null;
  const upcoming = d.meetings
    .filter(
      (m) => m.state === "published" && Date.parse(m.ends) > Date.parse(d.now),
    )
    .sort((a, b) => a.starts.localeCompare(b.starts));
  const sessions = upcoming.filter(
    (m, i) =>
      upcoming.findIndex(
        (row) => (row.type === "class") === (m.type === "class"),
      ) === i,
  );
  if (!sessions.length)
    return (
      <div className="work-sessions">
        <Button
          kind="flat"
          icon={CalendarDays}
          onClick={() => go({ view: "schedule" })}
        >
          ยังไม่มีนัดที่ประกาศ · ดูตารางรุ่น
        </Button>
      </div>
    );
  return (
    <div className="work-sessions">
      {sessions.map((m) => (
        <UnstyledButton
          key={m.id}
          className="work-next"
          data-lesson={m.type === "class"}
          onClick={() => go({ view: "schedule", id: m.id })}
        >
          {m.type === "class" ? (
            <BookOpen size={16} aria-hidden />
          ) : (
            <CalendarDays size={16} aria-hidden />
          )}
          <span>
            <strong>
              {m.type === "class" ? "เรียน" : "กิจกรรม"} · {day(m.starts)} ·{" "}
              {time(m.starts)}–{time(m.ends)} น.
            </strong>
            <span className="work-excerpt">{m.title}</span>
          </span>
          <ChevronRight size={14} aria-hidden />
        </UnstyledButton>
      ))}
    </div>
  );
}

const NamedInvitations = lazy(() =>
  import("../components/NamedInvitations").then((m) => ({
    default: m.NamedInvitations,
  })),
);

function CohortSummary() {
  const { d, go } = useOffice();
  const can = (view: Query["view"]) => d.context.pages.includes(view);
  const team = d.workloads.filter((t) => t.assigned);
  const target = can("cohorts")
    ? "cohorts"
    : can("report")
      ? "report"
      : can("schedule")
        ? "schedule"
        : undefined;
  const title = "รุ่น " + d.cohort.number + " · " + d.cohort.label;
  return (
    <aside className="work-side">
      {can("knowledge") && (
        <section>
          <UnstyledButton
            className="work-next"
            onClick={() => go({ view: "knowledge" })}
          >
            <BookOpen size={18} aria-hidden />
            <span>
              <strong>แนวทางทีม</strong>
              <small>
                {d.knowledge?.revision
                  ? "ฉบับที่ " + d.knowledge.revision + " · "
                  : ""}
                ทิศทาง กฎ และขั้นตอนทำงาน
              </small>
            </span>
            <ChevronRight size={15} aria-hidden />
          </UnstyledButton>
        </section>
      )}
      {target && (
        <section>
          <UnstyledButton
            className="work-title"
            onClick={() => go({ view: target })}
          >
            {title}
            <ChevronRight size={15} aria-hidden />
          </UnstyledButton>
          {can("members") && (
            <UnstyledButton
              className="work-metric"
              onClick={() => go({ view: "members", filter: "approved" })}
            >
              <span>
                {d.context.role === "H" ? "สมาชิกในทีม" : "สมาชิกที่อนุมัติแล้ว"}
              </span>
              <strong>
                {d.people.filter((p) => p.status === "approved").length} คน
              </strong>
            </UnstyledButton>
          )}
          {can("schedule") && (
            <UnstyledButton
              className="work-metric"
              onClick={() => go({ view: "schedule", filter: "published" })}
            >
              <span>กิจกรรมที่ประกาศ</span>
              <strong>
                {d.meetings.filter((m) => m.state === "published").length} นัด
              </strong>
            </UnstyledButton>
          )}
          {d.context.role === "V" &&
            d.metrics
              .filter((m) => ["ผู้เรียนที่อนุมัติแล้ว", "ปิดสำเร็จ"].includes(m.label))
              .map((m) => (
                <UnstyledButton
                  className="work-metric"
                  key={m.label}
                  onClick={() => go({ view: "report", tab: "other" })}
                >
                  <span>{m.label}</span>
                  <strong>
                    {m.value} {m.category === "ธุรกิจ" ? "ดีล" : "คน"}
                  </strong>
                </UnstyledButton>
              ))}
          {d.context.role === "B" && can("deals") && (
            <UnstyledButton
              className="work-metric"
              onClick={() => go({ view: "deals" })}
            >
              <span>ดีลในความดูแล</span>
              <strong>{d.deals.length} ดีล</strong>
            </UnstyledButton>
          )}
        </section>
      )}
      {team.length > 0 && can("members") && can("queue") && (
        <section>
          <h3>ผู้ดูแลหลัก</h3>
          {team.map((t) => (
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
    </aside>
  );
}

function QueueEmpty({ filtered }: { filtered: boolean }) {
  const { d, go, patch } = useOffice();
  const target = d.context.pages.find((page) =>
    ["deals", "schedule", "report", "scores", "staff"].includes(page),
  );
  return (
    <Empty
      icon={CheckCheck}
      title={
        filtered
          ? "ไม่มีงานในหมวดนี้"
          : d.context.role === "B" && !d.deals.length
            ? "ยังไม่มีดีลในขอบเขตนี้"
            : "ไม่มีงานค้างของคุณ"
      }
      action={
        filtered ? (
          <Button onClick={() => patch({ tab: "all" })}>ดูงานทั้งหมด</Button>
        ) : (
          target && (
            <Button onClick={() => go({ view: target })}>
              ดู{links[target][0]}
            </Button>
          )
        )
      }
    />
  );
}

export function Work() {
  const { d, q, go, patch, reload, busy, can } = useOffice();
  const rm =
    d.context.role === "R" &&
    d.context.pages.includes("queue") &&
    d.context.actions.includes("call.log");
  const followUps = rmFollowUps(d);
  const items = workItems(d, portal, followUps);
  const pending = pendingInviteAlerts(d);
  const welcome = rm
    ? items.find(
        (item) =>
          item.to.view === "members" &&
          item.to.tab === "access" &&
          item.to.filter === "mine",
      )
    : undefined;
  const intro = rm
    ? items.find((t) => t.to.section === "introduction")
    : undefined;
  const all = items.filter(
    (item) =>
      item !== welcome &&
      item !== intro &&
      !(rm && item.to.view === "queue" && item.to.filter === "due"),
  );
  const bd = d.context.role === "B" && d.context.pages.includes("deals");
  const board = workBoard(d, all);
  const tab = ["0", "1", "2", "all"].includes(q.tab || "") ? q.tab : undefined;
  const queues = tab ? all : board.remaining;
  const visible = tab
    ? queues.filter((t) => tab === "all" || String(t.priority) === tab)
    : queues.slice(0, queues.length > 6 ? 4 : 6);
  const showAll =
    !!tab || queues.length > visible.length || (!bd && all.length > 1);
  const hiddenUrgent = tab
    ? 0
    : queues.slice(visible.length).filter((t) => !t.priority).length;
  const manage = can("task.move") && d.context.pages.includes("tasks");
  const name = d.context.name?.trim().split(/\s+/)[0];
  const heading = bd ? "ดีลของคุณ" : board.manager ? "งานทีมของคุณ" : "งานวันนี้ของคุณ";
  const scope = alertScope(d);
  return (
    <>
      <Header>
        <IconButton
          icon={RefreshCw}
          title="อัปเดตรายการ"
          onClick={reload}
          disabled={busy}
        />
        {d.context.pages.includes("report") && (
          <Button icon={ArrowUpRight} onClick={() => go({ view: "report" })}>
            รายงานรุ่น
          </Button>
        )}
      </Header>
      <div className={"work-home scroll-page" + (rm ? " rm-home" : "")}>
        <div className="work-grid">
          <div className="work-heading">
            <div className="work-intro">
              <div>
                <h2>
                  {heading}
                  {name}
                </h2>
                <small>
                  {d.context.title}
                  <time dateTime={d.now}>
                    {weekday.format(new Date(d.now))} {fullDate(d.now)} ·{" "}
                    {time(d.now)} น. เวลาไทย
                  </time>
                </small>
              </div>
            </div>
            {!tab && <NextSessions />}
            {!tab && <WorkRequests key={scope} board={board} />}
            {!tab && pending.length > 0 && (
              <UnstyledButton
                className="work-latest"
                onClick={() => go(pending[0].to)}
              >
                <UserRoundCheck size={17} aria-hidden />
                <span>
                  <strong>
                    {pending[0].label} · {pending.length} คน
                  </strong>
                  <small>{pending[0].detail}</small>
                </span>
                <ChevronRight size={15} aria-hidden />
              </UnstyledButton>
            )}
            {q.tab === "invite-review" && !portal && (
              <Suspense fallback={null}>
                <NamedInvitations
                  key={JSON.stringify([scope, q.id, q.section])}
                  direct
                />
              </Suspense>
            )}
            {!tab && <WorkFocus board={board} />}
            {rm && <WorkRequests key={"saved" + scope} board={board} saved />}
            {!tab && bd && board.deals.length > 1 && (
              <section className="work-more-deals">
                <h3>ดีลถัดไป</h3>
                <DealCards deals={board.deals.slice(1, 5)} />
              </section>
            )}
            {!tab && manage && (
              <div className="work-team">
                <AssignFollowUp key={scope} />
                <Button
                  kind="flat"
                  onClick={() => go({ view: "tasks", tab: "roster" })}
                >
                  ดูภาระงานทีม <ChevronRight size={14} aria-hidden />
                </Button>
              </div>
            )}
            {!tab && bd && !!d.deals.length && (
              <div className="work-team">
                <Button onClick={() => go({ view: "deals" })}>
                  ดูดีลทั้งหมด ({d.deals.length})
                </Button>
              </div>
            )}
            {intro && (
              <UnstyledButton
                className="work-latest rm-introduction"
                onClick={() => go(intro.to)}
              >
                <MessagesSquare size={17} aria-hidden />
                <span>
                  <strong>
                    {intro.label} · {intro.count} คน
                  </strong>
                  <small>{intro.detail}</small>
                </span>
                <ChevronRight size={15} aria-hidden />
              </UnstyledButton>
            )}
            {welcome && <WelcomeTasks item={welcome} />}
            {rm && <RmFollowUps key={scope} groups={followUps} />}
          </div>
          <div className={"work-scroll" + (tab ? " work-expanded" : "")}>
            <div className="work-tools">
              {(!!visible.length || tab) && (
                <h3>
                  {tab
                    ? "คิวงานทั้งหมด"
                    : board.manager
                      ? "ติดตามงานทีม"
                      : rm || board.focus || bd
                        ? "งานอื่นที่ต้องดู"
                        : "งานที่ต้องจัดการ"}
                </h3>
              )}
              <div>
                {hiddenUrgent > 0 && (
                  <small className="work-late">
                    เร่งด่วนอีก {hiddenUrgent} คิว
                  </small>
                )}
                {showAll && (
                  <Button
                    kind="flat"
                    onClick={() => patch({ tab: tab ? undefined : "all" })}
                  >
                    {tab ? "กลับหน้าสรุป" : "ดูทุกคิว (" + all.length + ")"}
                  </Button>
                )}
              </div>
            </div>
            {tab && (
              <Tabs
                active={tab}
                onChange={(tab) => patch({ tab })}
                tabs={[
                  { id: "all", label: "ทุกคิว", count: all.length },
                  ...priorities.map((label, i) => ({
                    id: String(i),
                    label,
                    count: all.filter((t) => t.priority === i).length,
                  })),
                ]}
              />
            )}
            {!!visible.length && <WorkCards items={visible} />}
            {!visible.length &&
              (tab ||
                (!board.focus &&
                  !board.reviews.length &&
                  !board.notes.length &&
                  !board.deals.length &&
                  !followUps.length &&
                  !welcome &&
                  !intro)) && <QueueEmpty filtered={!!tab && tab !== "all"} />}
          </div>
          <div className="work-rail">
            <WorkCalendar followUps={followUps} />
            <CohortSummary />
          </div>
        </div>
      </div>
    </>
  );
}
