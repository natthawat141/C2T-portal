import { UnstyledButton } from "@mantine/core";
import { rmFollowUps, workItems } from "@c2t/types/office-work";
import {
  ChevronRight,
  ArrowUpRight,
  CalendarDays,
  RefreshCw,
  CheckCheck,
  BookOpen,
} from "lucide-react";
import { useOffice, day, time, fullDate, type Query } from "../lib/context";
import { links } from "../lib/navigation";
import { WorkCalendar } from "../components/WorkCalendar";
import { WorkAlerts } from "../components/WorkAlerts";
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
const priorities = ["เร่งด่วน", "ต้องทำต่อ", "เตรียมงาน"];

function CohortSummary() {
  const { d, go } = useOffice();
  const can = (view: Query["view"]) => d.context.pages.includes(view);
  const upcoming = d.meetings
    .filter(
      (m) => m.state === "published" && Date.parse(m.ends) > Date.parse(d.now),
    )
    .sort((a, b) => a.starts.localeCompare(b.starts));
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
      {can("schedule") && (
        <section>
          <UnstyledButton
            className="work-title"
            onClick={() => go({ view: "schedule" })}
          >
            กิจกรรมถัดไป <ChevronRight size={15} aria-hidden />
          </UnstyledButton>
          {!upcoming.length && <small>ยังไม่มีกิจกรรมที่กำลังจะถึง</small>}
          {upcoming.slice(0, 3).map((m) => (
            <UnstyledButton
              key={m.id}
              className="work-next"
              onClick={() => go({ view: "schedule", id: m.id })}
            >
              <CalendarDays size={16} aria-hidden />
              <span>
                {m.title}
                <small>
                  {day(m.starts)} · {time(m.starts)}–{time(m.ends)} น.
                </small>
              </span>
            </UnstyledButton>
          ))}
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
  const { d, q, go, patch, reload, busy } = useOffice();
  const rm =
    d.context.role === "R" &&
    d.context.pages.includes("queue") &&
    d.context.actions.includes("call.log");
  const followUps = rmFollowUps(d);
  const items = workItems(d, portal, followUps);
  const welcome = rm
    ? items.find(
        (item) =>
          item.to.view === "members" &&
          item.to.tab === "access" &&
          item.to.filter === "mine",
      )
    : undefined;
  const all = items.filter(
    (item) =>
      item !== welcome &&
      !(rm && item.to.view === "queue" && item.to.filter === "due"),
  );
  const tab = ["0", "1", "2"].includes(q.tab || "") ? q.tab! : "all";
  const slices = priorities.map((label, index) => ({
    id: String(index),
    label,
    items: all.filter((t) => t.priority === index),
  }));
  const relevant = slices.filter(
    (s) => s.items.length && (tab === "all" || s.id === tab),
  );
  const scope =
    "c2t.work.read." +
    JSON.stringify([
      d.context.id,
      d.context.grant,
      d.context.role,
      d.cohort.id,
    ]);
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
                  {rm ? "งานวันนี้ของคุณ" : "คิวงานของคุณ"}
                  {d.context.name?.trim().split(/\s+/)[0]}
                </h2>
                <small>
                  {d.context.title}
                  <time dateTime={d.now}>
                    {weekday.format(new Date(d.now))} {fullDate(d.now)} ·{" "}
                    {time(d.now)} น. เวลาไทย
                  </time>
                </small>
              </div>
              <WorkAlerts
                key={scope}
                scope={scope}
                followUps={followUps}
                visible={relevant.flatMap((s) => s.items)}
              />
            </div>
            {welcome && (
              <UnstyledButton
                className="work-latest rm-welcome"
                onClick={() => go(welcome.to)}
              >
                <BookOpen size={17} aria-hidden />
                <span>
                  <strong>
                    {welcome.label} · {welcome.count} คน
                  </strong>
                  <small>{welcome.detail}</small>
                </span>
                <ChevronRight size={15} aria-hidden />
              </UnstyledButton>
            )}
            {rm && <RmFollowUps key={scope} groups={followUps} />}
          </div>
          <div className="work-scroll">
            {rm && (!!all.length || tab !== "all") && (
              <h3 className="rm-other-heading">งานอื่นของคุณ</h3>
            )}
            {(!!all.length || tab !== "all") && (
              <Tabs
                active={tab}
                onChange={(tab) => patch({ tab })}
                tabs={[
                  { id: "all", label: "ทุกคิว", count: all.length },
                  ...slices.map((s) => ({
                    id: s.id,
                    label: s.label,
                    count: s.items.length,
                  })),
                ]}
              />
            )}
            {!relevant.length &&
              (tab !== "all" || (!followUps.length && !welcome)) && (
                <QueueEmpty filtered={tab !== "all"} />
              )}
            {relevant.map((s) => (
              <section key={s.id} className={"work-section priority-" + s.id}>
                <h3>
                  {s.label}
                  <small>{s.items.length} คิว</small>
                </h3>
                {s.items.map((t) => {
                  const Icon = links[t.to.view][1];
                  return (
                    <UnstyledButton
                      className="work-item"
                      key={t.label + "-" + (t.to.event || "")}
                      onClick={() => go(t.to)}
                    >
                      <Icon size={17} aria-hidden />
                      <span className="work-name">
                        <strong>{t.label}</strong>
                        <small>{t.detail}</small>
                      </span>
                      <span className="work-total">
                        {t.count} {t.unit}
                      </span>
                      <span className="work-action">
                        {t.action}
                        <ChevronRight size={14} aria-hidden />
                      </span>
                    </UnstyledButton>
                  );
                })}
              </section>
            ))}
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
