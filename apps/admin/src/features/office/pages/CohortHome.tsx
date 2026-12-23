import { Disclosure } from "@/components/ui/Disclosure";
import { UnstyledButton } from "@mantine/core";
import { ChevronRight, PenLine, Settings2 } from "lucide-react";
import {
  useOffice,
  dateTime,
  fullDate,
  label,
  type Query,
} from "../lib/context";
import { links } from "../lib/navigation";
import { Badge, Button, Header } from "../components/Controls";
import "./cohort.css";

export function CloseSummary() {
  const { d } = useOffice();
  const live = d.meetings.filter((e) => e.state === "published");
  const waiting = d.surveys.filter((x) =>
    ["scheduled", "open", "paused"].includes(x.status),
  );
  const missing = d.people.filter((p) => p.status === "approved" && !p.owner);
  const deals = d.deals.filter(
    (x) => !["won", "lost", "withdrawn"].includes(x.stage),
  );
  const open = d.tasks.filter((t) => !["done", "cancelled"].includes(t.state));
  return (
    <div className="cohort-close">
      <strong>ตรวจงานก่อนจบรุ่น {d.cohort.number}</strong>
      <p>
        กิจกรรมที่ยังไม่จบ {live.length} · แบบสำรวจค้าง {waiting.length} · เรื่องรอตรวจ{" "}
        {d.reviews.filter((r) => r.state === "pending").length}
      </p>
      <p>
        สมาชิกยังไม่มี RM {missing.length} คน{" "}
        {d.context.pages.includes("tasks")
          ? " · งานติดตามค้าง " + open.length + " งาน"
          : ""}
        {d.context.pages.includes("deals")
          ? " · ดีลที่ต้องดูแลต่อ " + deals.length + " เรื่อง"
          : ""}
      </p>
      <p>การจบรุ่นจะหยุดแก้ไขงานเรียน แจ้งสมาชิก และคง RM เดิมกับดีลที่กำลังดูแลไว้</p>
      {(live.length > 0 || waiting.length > 0) && (
        <p role="alert" className="op-alert">
          จบหรือยกเลิกกิจกรรมและปิดแบบสำรวจที่ค้างก่อนจบรุ่น
        </p>
      )}
    </div>
  );
}
export function CohortHome({
  settings,
  features,
}: {
  settings: () => void;
  features: () => void;
}) {
  const { d, go } = useOffice(),
    cfg = d.cohort;
  const published = d.meetings.filter((e) => e.state === "published");
  const dates = published
    .slice()
    .sort(
      (a, b) =>
        Number(b.checkin === "open") - Number(a.checkin === "open") ||
        a.starts.localeCompare(b.starts),
    );
  const active = d.people.filter((m) => m.status === "approved");
  const missing = active.filter((m) => !m.owner);
  const groups = d.teams.filter((t) => t.published > 0);
  const current = d.surveys.filter((s) => s.status === "open");
  const waiting = d.reviews.filter((r) => r.state === "pending");
  const seats: { route: Query; count: string; title?: string }[] = [
    {
      route: { view: "members" },
      count: cfg.count + " / " + cfg.capacity + " คน",
    },
    { route: { view: "schedule" }, count: published.length + " นัดที่ประกาศ" },
    {
      route: { view: "attendance" },
      count: published.filter((e) => e.checkin === "open").length + " รอบเปิดอยู่",
    },
    { route: { view: "groups" }, count: groups.length + " กลุ่มเผยแพร่" },
    { route: { view: "surveys" }, count: current.length + " รอบเปิดอยู่" },
    {
      route: { view: "scores" },
      count: d.gradebook
        ? d.gradebook.transcripts.filter((t) => t.certified).length +
          " คนรับรองแล้ว"
        : "ดูผลการเรียน",
    },
    {
      route: { view: "cards", tab: "certificate" },
      count: active.filter((m) => m.certificate).length + " ใบ",
    },
    {
      route: { view: "chats", tab: "directory" },
      title: "จัดการห้องแชต",
      count: "ห้องรุ่นและกลุ่ม",
    },
    {
      route: { view: "tasks" },
      count:
        d.tasks.filter((t) => !["done", "cancelled"].includes(t.state)).length +
        " งานค้าง",
    },
    {
      route: { view: "permissions" },
      title: "ทีมและสิทธิ์ในรุ่น",
      count: d.staff.length + " สิทธิ์",
    },
    { route: { view: "report" }, count: "ดูรายงานรุ่น" },
  ];
  const jumps = seats.filter((x) => d.context.pages.includes(x.route.view));
  const failed = d.notices.filter((n) => n.status === "failed");
  const todo: { title: string; route: Query }[] = [
    ...(failed.length
      ? [
          {
            title: "ส่งไม่ถึง " + failed.length + " รายการ",
            route: { view: "notices" as const, filter: "failed" },
          },
        ]
      : []),
    ...(missing.length
      ? [
          {
            title: "ยังไม่มี RM " + missing.length + " คน",
            route: { view: "members" as const, filter: "unassigned" },
          },
        ]
      : []),
    ...(waiting.length
      ? [
          {
            title: "เรื่องรอตรวจ " + waiting.length + " เรื่อง",
            route: { view: "reviews" as const },
          },
        ]
      : []),
    ...(current.length
      ? [
          {
            title: "แบบสำรวจกำลังรับคำตอบ " + current.length + " รอบ",
            route: { view: "surveys" as const, filter: "open" },
          },
        ]
      : []),
    ...(!cfg.published && cfg.features.includes("groups")
      ? [{ title: "ยังไม่เผยแพร่กลุ่ม", route: { view: "groups" as const } }]
      : []),
  ];
  return (
    <>
      <Header title={"จัดการรุ่น " + cfg.number} back={{ view: "cohorts" }}>
        <Button icon={Settings2} onClick={features}>
          เมนูสมาชิก
        </Button>
        <Button icon={PenLine} onClick={settings}>
          แก้รุ่น
        </Button>
      </Header>
      <div className="scroll-page">
        <div className="cohort-layout">
          <div className="cohort-focus">
            <div className="cohort-title">
              <h2>{cfg.label}</h2>
              <Badge value={cfg.state} />
            </div>
            <p>
              {cfg.course} · {fullDate(cfg.starts)} – {fullDate(cfg.ends)}
            </p>
            <p>
              อนุมัติแล้ว {cfg.count} จาก {cfg.capacity} คน · มีกลุ่ม {groups.length}{" "}
              กลุ่ม · กิจกรรมทั้งหมด {d.meetings.length} ครั้ง
            </p>
            <h3>กิจกรรมที่กำลังจัด</h3>
            {dates.map((e) => {
              const inv = d.invites.filter((i) => i.event === e.id);
              const answered = inv.filter((i) => i.rsvp === "yes").length;
              const attended = inv.filter((i) =>
                ["present", "late"].includes(i.attendance),
              ).length;
              return (
                <div className="cohort-link" key={e.id}>
                  <UnstyledButton
                    onClick={() => go({ view: "schedule", id: e.id })}
                  >
                    <strong>{e.title}</strong>
                    <small>
                      {dateTime(e.starts)} น. · {e.venue}
                    </small>
                  </UnstyledButton>
                  <span>
                    {e.checkin === "waiting"
                      ? e.respond === false
                        ? inv.length + " ผู้รับ"
                        : "ตอบรับ " + answered + " / " + inv.length
                      : "มาจริง " + attended + " / " + inv.length}
                  </span>
                  <Button
                    kind={e.checkin === "open" ? "primary" : "quiet"}
                    onClick={() =>
                      go(
                        e.checkin === "waiting" && e.respond !== false
                          ? { view: "invitations", event: e.id }
                          : { view: "attendance", event: e.id },
                      )
                    }
                  >
                    {e.checkin === "waiting" && e.respond !== false
                      ? "ดูคำตอบ"
                      : e.checkin === "closed"
                        ? "ตรวจรายชื่อ"
                        : "เช็กชื่อ"}
                  </Button>
                </div>
              );
            })}
            {!dates.length && <p>ยังไม่มีกิจกรรมที่ประกาศอยู่</p>}
            <Button kind="flat" onClick={() => go({ view: "schedule" })}>
              เปิดตารางและสร้างกิจกรรม <ChevronRight size={14} />
            </Button>
            <h3>งานของรุ่นนี้</h3>
            {todo
              .filter((x) => d.context.pages.includes(x.route.view))
              .map((x) => (
                <UnstyledButton
                  className="cohort-index"
                  key={x.title}
                  onClick={() => go(x.route)}
                >
                  {x.title}
                  <ChevronRight size={15} />
                </UnstyledButton>
              ))}
            {!todo.length && <p>ไม่มีรายการที่ต้องจัดการเพิ่มเติม</p>}
            <Disclosure summary={<> ความพร้อมก่อนจบรุ่น </>}>
              <CloseSummary />
            </Disclosure>
          </div>
          <aside>
            <h3>จัดการรุ่น {cfg.number}</h3>
            {jumps.map(({ route, count, title }) => {
              const [text, Icon] = links[route.view];
              return (
                <UnstyledButton
                  className="cohort-index"
                  key={route.view}
                  onClick={() => go(route)}
                >
                  <Icon size={16} />
                  <span>{title || text}</span>
                  <small>{count}</small>
                  <ChevronRight size={13} />
                </UnstyledButton>
              );
            })}
            <h3>เมนูสมาชิกที่เปิดอยู่</h3>
            <p>
              {cfg.features
                .map(
                  (x) =>
                    ({
                      cards: "บัตร",
                      scores: "ผลคะแนน",
                      community: "ชุมชน",
                      groups: "กลุ่ม",
                      surveys: "แบบสำรวจ",
                      circles: "ห้องย่อย",
                    })[x] || label(x),
                )
                .join(" · ") || "ยังไม่ได้เปิด"}
            </p>
          </aside>
        </div>
      </div>
    </>
  );
}
