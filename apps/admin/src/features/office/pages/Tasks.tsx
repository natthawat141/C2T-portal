import {
  ArrowRightLeft,
  Check,
  CalendarClock,
  Phone,
  ClipboardCheck,
  CornerUpLeft,
  MessagesSquare,
} from "lucide-react";
import type { TaskRow } from "@c2t/types/office";
import {
  useOffice,
  byId,
  dateTime,
  future,
  reason,
  type Field,
} from "../lib/context";
import { useActions } from "../lib/work";
import {
  Badge,
  Button,
  Header,
  Tabs,
  DetailLine,
  Name,
  Empty,
} from "../components/Controls";
import { List } from "../components/List";
const closed = (r: TaskRow) => ["done", "cancelled"].includes(r.state);
const states = {
  pending: "รอรับงาน",
  active: "กำลังติดตาม",
  waiting: "นัดติดตาม",
  returned: "คืนหัวหน้า",
  done: "ปิดแล้ว",
  cancelled: "ยกเลิก",
};
const status = (r: TaskRow, time: string) =>
  r.offeredToMe
    ? "รอฉันรับช่วง"
    : r.offeredName
      ? "รอ " + r.offeredName + " รับ"
      : closed(r)
        ? states[r.state]
        : r.state === "returned"
          ? "คืนหัวหน้า"
          : (r.due < time ? "เกินนัด · " : "") +
            (r.state === "waiting" && r.waitingFor === "team"
              ? "รอทีม"
              : r.state === "waiting" && r.waitingFor === "member"
                ? "รอสมาชิก"
                : states[r.state]);
const deadline: Field = {
  key: "due",
  label: "นัดครั้งถัดไป (เวลาไทย)",
  type: "time",
};

export function Tasks() {
  const { d, q, patch, can, go } = useOffice();
  const manage = can("task.move");
  const jobs = d.tasks;
  const r = byId(jobs, q.id);
  if (q.id)
    return r ? (
      <TaskDetail row={r} />
    ) : (
      <>
        <Header back={{ view: "tasks" }} />
        <Empty
          title="งานเปลี่ยนผู้รับผิดชอบแล้ว"
          action={
            <Button onClick={() => go({ view: "tasks" })}>กลับรายการ</Button>
          }
        />
      </>
    );
  if (manage && q.tab === "roster") return <Team />;
  const selected = q.tab || "open";
  const tests: Record<string, (r: TaskRow) => boolean> = {
    open: (r) => !closed(r),
    pending: (r) => r.state === "pending" || !!r.offered,
    member: (r) => r.state === "waiting" && r.waitingFor === "member",
    team: (r) => r.state === "waiting" && r.waitingFor === "team",
    today: (r) =>
      !closed(r) &&
      new Date(Date.parse(r.due) + 25200000).toISOString().slice(0, 10) ===
        new Date(Date.parse(d.now) + 25200000).toISOString().slice(0, 10),
    overdue: (r) => !closed(r) && r.due < d.now,
    waiting: (r) => r.state === "waiting",
    returned: (r) => r.state === "returned" || (!r.owner && !closed(r)),
    done: closed,
    all: () => true,
  };
  return (
    <>
      <Header title={manage ? "งานติดตามของทีม" : "งานที่มอบให้ฉัน"}>
        {manage && (
          <Button onClick={() => go({ view: "tasks", tab: "roster" })}>
            ทีมและเวร
          </Button>
        )}
        {manage && (
          <Button kind="primary" onClick={() => go({ view: "members" })}>
            เลือกสมาชิกเพื่อมอบหมาย
          </Button>
        )}
      </Header>
      <Tabs
        tabs={[
          ["open", "งานค้าง"],
          ["pending", "รอรับ"],
          ["today", "วันนี้"],
          ["overdue", "เกินนัด"],
          ["waiting", "นัดทั้งหมด"],
          ["member", "รอสมาชิก"],
          ["team", "รอทีม"],
          ...(manage ? [["returned", "รอจัดคน"]] : []),
          ["done", "ปิดแล้ว"],
          ["all", "ทั้งหมด"],
        ].map(([id, label]) => ({
          id,
          label,
          count: jobs.filter(tests[id]).length,
        }))}
        active={selected}
        onChange={(tab) => patch({ tab, filter: undefined })}
      />
      <List<TaskRow>
        tableId="followup"
        rows={jobs.filter(tests[selected] || tests.open)}
        columns={[
          {
            id: "member",
            name: "สมาชิก",
            width: 180,
            value: (r) => r.name,
            cell: (r) => (
              <Name
                value={r.name}
                secondary={(r.language || "").toUpperCase() + " · " + r.hours}
              />
            ),
          },
          {
            id: "subject",
            name: "งาน",
            width: 178,
            grow: 2,
            value: (r) => r.subject,
            cell: (r) => r.subject,
          },
          {
            id: "due",
            name: "ครบกำหนด",
            width: 135,
            value: (r) => r.due,
            cell: (r) => (
              <span className={!closed(r) && r.due < d.now ? "op-alert" : ""}>
                {dateTime(r.due)}
              </span>
            ),
          },
          {
            id: "owner",
            name: "ผู้รับงาน",
            width: 148,
            value: (r) => r.assignee,
            cell: (r) => r.assignee || "รอจัดคน",
          },
          {
            id: "status",
            name: "สถานะ",
            width: 163,
            value: (r) => r.state,
            cell: (r) => (
              <Badge
                value={
                  closed(r) ? "done" : r.due < d.now ? "failed" : "pending"
                }
              >
                {status(r, d.now)}
              </Badge>
            ),
          },
          {
            id: "open",
            name: "",
            right: true,
            width: 90,
            cell: (r) => (
              <Button kind="flat" onClick={() => patch({ id: r.id })}>
                {(r.mine && r.state === "pending") || r.offeredToMe
                  ? "ดูและรับ"
                  : "เปิดงาน"}
              </Button>
            ),
          },
        ]}
        filters={
          manage
            ? d.staff
                .filter((s) => ["R", "C"].includes(s.role))
                .map((s) => ({
                  id: s.id,
                  name: s.name,
                  match: (r) => r.owner === s.id,
                }))
            : []
        }
        onOpen={(r) => patch({ id: r.id })}
        placeholder="ค้นหาสมาชิก งาน หรือผู้รับ"
        searchText={(r) => [r.subject, r.name, r.assignee].join(" ")}
        empty="ไม่มีงานในรายการนี้"
      />
    </>
  );
}

function TaskDetail({ row: r }: { row: TaskRow }) {
  const { d, q, can, go, run, busy } = useOffice();
  const { simple } = useActions();
  const manage = can("task.move");
  const back = { ...q, id: undefined };
  const base = { id: r.id, revision: r.version };
  const request =
    r.source === "callback" && d.context.pages.includes("needs")
      ? byId(d.needs, r.ref)
      : undefined;
  const enterResult =
    request?.status === "pending" &&
    can("need.update") &&
    !closed(r) &&
    r.mine &&
    r.state !== "pending";
  const record = d.invites.find(
    (x) => x.event === r.event && x.person === r.person,
  );
  const survey = r.source === "survey" ? byId(d.surveys, r.ref) : undefined;
  const canReopen =
    r.source === "care" ||
    (r.source === "callback" &&
      request?.status === "pending" &&
      ["L", "X"].includes(d.context.role)) ||
    (r.source === "survey" &&
      survey?.status === "open" &&
      !survey.confidential &&
      !!survey.eligible?.includes(r.person) &&
      !survey.answers.some((x) => x.person === r.person) &&
      ["L", "X"].includes(d.context.role)) ||
    ((r.source === "missed" || r.source === "attendance") &&
      record?.attendance === "absent" &&
      (r.source === "attendance" || record.rsvp === "yes"));
  const owner: Field = {
    key: "owner",
    label: "ผู้รับช่วง",
    type: "select",
    options: d.staff
      .filter(
        (s) =>
          ["R", "C"].includes(s.role) &&
          s.id !== r.owner &&
          s.team === r.team &&
          (!s.language || s.language === r.language),
      )
      .map((t) => ({ value: t.id, label: t.name })),
  };
  function update(
    action: string,
    title: string,
    fields: Field[],
    leave = false,
  ) {
    simple(
      "task." + action,
      {
        title,
        submit: title,
        note: r.subject + " · " + r.name,
        fields,
        initial: {
          due: r.due > d.now ? r.due : future(24),
          waitingFor: r.waitingFor || "call",
        },
        danger: action === "cancel",
      },
      base,
      () => {
        if (leave) go(back);
      },
    );
  }
  const result = { ...reason, label: "ผลการติดต่อและสิ่งที่รับปาก", max: 600 };
  return (
    <>
      <Header back={back} title={r.name}>
        <Badge value={closed(r) ? "done" : "pending"}>{status(r, d.now)}</Badge>
      </Header>
      <div className="scroll-page">
        <div className="readable op-detail">
          <h2>{r.subject}</h2>
          <p>{r.instructions}</p>
          {request && !enterResult && (manage || closed(r)) && (
            <Button onClick={() => go({ view: "needs", id: r.ref })}>
              ดูคำขอ
            </Button>
          )}
          {enterResult && (
            <p className="op-note">เมื่อลงผลในคำขอ งานติดต่อกลับนี้จะปิดให้เอง</p>
          )}
          {manage && closed(r) && !canReopen && (
            <p className="op-note">เหตุที่ต้องติดตามสิ้นสุดแล้ว ดูผลล่าสุดในประวัติงาน</p>
          )}
          <DetailLine
            name="นัด/กิจกรรม"
            value={byId(d.meetings, r.event)?.title || "ติดตามส่วนตัว"}
          />
          <DetailLine name="มอบให้" value={r.assignee || "รอหัวหน้าจัดคน"} />
          <DetailLine name="กำหนดล่าสุด" value={dateTime(r.due)} />
          {r.due !== r.firstDue && (
            <DetailLine name="กำหนดเดิม" value={dateTime(r.firstDue)} />
          )}
          <DetailLine
            name="ภาษากับเวลาที่สะดวก"
            value={r.language.toUpperCase() + " · " + (r.hours || "ไม่ระบุ")}
          />
          {r.offeredName && (
            <p>
              รอ {r.offeredName} รับช่วง · กำหนดใหม่ {dateTime(r.offeredDue!)} ·{" "}
              {r.assignee} ยังดูแลงานนี้จนกว่าผู้รับใหม่จะยืนยัน
            </p>
          )}
          <div className="op-actions">
            {r.offeredToMe && (
              <>
                <Button
                  kind="primary"
                  disabled={busy}
                  onClick={() => run("task.accept", base)}
                >
                  รับช่วงงานนี้
                </Button>
                <Button
                  onClick={() => update("return", "ไม่รับช่วง", [reason], true)}
                >
                  ไม่รับช่วง
                </Button>
              </>
            )}
            {r.mine &&
              !closed(r) &&
              r.canContact &&
              (r.state === "pending" ? (
                <Button
                  icon={Check}
                  disabled={busy}
                  kind="primary"
                  onClick={() => run("task.accept", base)}
                >
                  รับงาน
                </Button>
              ) : (
                <>
                  {d.chat?.threads.some(
                    (t) => t.person === r.person && !t.restricted,
                  ) && (
                    <Button
                      icon={MessagesSquare}
                      onClick={() =>
                        go({
                          view: "chats",
                          id: "rm." + r.person,
                          from: "tasks",
                          owner: r.id,
                        })
                      }
                    >
                      แชตกับสมาชิก
                    </Button>
                  )}
                  {r.contact && (
                    <a className="btn" href={"tel:" + r.contact}>
                      <Phone size={15} />
                      {r.contact}
                    </a>
                  )}
                  {d.context.pages.includes("members") &&
                    byId(d.people, r.person) && (
                      <Button
                        icon={MessagesSquare}
                        onClick={() => go({ view: "members", id: r.person })}
                      >
                        เปิดประวัติสมาชิก
                      </Button>
                    )}
                  <Button
                    icon={CalendarClock}
                    onClick={() =>
                      update("defer", "นัดติดตาม", [
                        {
                          type: "select",
                          key: "waitingFor",
                          label: "รออะไร",
                          options: [
                            { value: "call", label: "นัดโทร" },
                            { value: "member", label: "รอสมาชิก" },
                            { value: "team", label: "รอทีม" },
                          ],
                        },
                        result,
                        deadline,
                      ])
                    }
                  >
                    นัดครั้งถัดไป
                  </Button>
                  {enterResult ? (
                    <Button
                      icon={ClipboardCheck}
                      kind="primary"
                      onClick={() => go({ view: "needs", id: r.ref })}
                    >
                      ดูคำขอและลงผลการติดต่อ
                    </Button>
                  ) : (
                    <Button
                      icon={ClipboardCheck}
                      kind="primary"
                      onClick={() =>
                        update("close", "บันทึกผลและปิดงาน", [result])
                      }
                    >
                      บันทึกผลและปิดงาน
                    </Button>
                  )}
                </>
              ))}
            {r.mine && !closed(r) && (
              <Button
                icon={CornerUpLeft}
                onClick={() => update("return", "คืนหัวหน้า", [reason], true)}
              >
                คืนหัวหน้า
              </Button>
            )}
            {manage &&
              (!closed(r) || canReopen) &&
              (closed(r) ? (
                <Button
                  onClick={() =>
                    update("reopen", "เปิดงานใหม่", [reason, deadline])
                  }
                >
                  เปิดงานใหม่
                </Button>
              ) : (
                <>
                  <Button
                    icon={ArrowRightLeft}
                    disabled={!owner.options?.length}
                    onClick={() =>
                      update("move", "โอนงาน", [owner, deadline, reason])
                    }
                  >
                    โอนงาน
                  </Button>
                  <Button
                    kind="danger"
                    onClick={() => update("cancel", "ยกเลิกงาน", [reason])}
                  >
                    ยกเลิกงาน
                  </Button>
                </>
              ))}
          </div>
          {r.mine && !r.canContact && !closed(r) && (
            <p>สมาชิกพักการติดต่อแล้ว กรุณาคืนงานให้หัวหน้าตรวจ</p>
          )}
          <h3>ประวัติงาน</h3>
          {r.history
            .slice()
            .reverse()
            .map((u, i) => (
              <div className="op-entry" key={i}>
                <strong>
                  {u.action} · {u.by}
                </strong>
                <small>
                  {dateTime(u.at)} {byId(d.staff, u.owner)?.name}
                </small>
                <p>{u.reason}</p>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}
function Team() {
  const { d, go, can } = useOffice();
  const { simple } = useActions();
  const team = d.staff.filter((t) => ["C", "R"].includes(t.role));
  const items = team.map((t) => {
    const tasks = d.tasks.filter((j) => !closed(j) && j.owner === t.id);
    const duty = t.shift;
    const last = duty?.until || t.validTo;
    return {
      ...t,
      people: d.people.filter(
        (m) => m.owner === t.id && m.status === "approved",
      ).length,
      covered: d.people.filter(
        (m) => m.coverage === t.id && m.coverageTo && m.coverageTo > d.now,
      ).length,
      open: tasks.length,
      late: tasks.filter((j) => j.due < d.now).length,
      available: !duty || (duty.from <= d.now && duty.until > d.now),
      last,
    };
  });
  type Staff = (typeof items)[number];
  const duty = (s: Staff, reset = false) =>
    simple(
      "task.roster",
      {
        title: (reset ? "นำข้อจำกัดเวลาออก" : "ช่วงรับงานใหม่") + " · " + s.name,
        note: "มีผลกับการมอบหมายงานติดตาม งานที่รับไว้ยังอยู่ในความรับผิดชอบเดิม",
        fields: reset
          ? [reason]
          : [
              { key: "from", type: "time", label: "เริ่มรับงาน (เวลาไทย)" },
              { key: "until", type: "time", label: "รับงานถึง (เวลาไทย)" },
              { ...reason, max: 300 },
            ],
        initial: {
          from: s.shift?.from || future(-0.1),
          until: s.shift?.until || future(12),
        },
        submit: reset ? "นำออก" : "กำหนดช่วงรับงาน",
      },
      { id: s.id, reset },
    );
  const jobs = (s: Staff, tab = "open") =>
    go({ view: "tasks", filter: s.id, tab });
  return (
    <>
      <Header back={{ view: "tasks" }} title="ทีมและช่วงรับงาน">
        {can("grant.request") && (
          <Button onClick={() => go({ view: "permissions" })}>ดูสิทธิ์ในรุ่น</Button>
        )}
      </Header>
      <div className="op-heading">
        ภาระรวมคิดจากคิวเชิญและงานติดตามที่ยังค้าง · เปลี่ยนช่วงรับงานได้โดยไม่เปลี่ยนผู้ดูแลหลัก
      </div>
      <List<Staff>
        tableId="roster"
        rows={items}
        searchText={(t) => t.name + " " + t.team}
        placeholder="ค้นหาชื่อหรือทีม"
        columns={[
          {
            id: "staff",
            name: "เจ้าหน้าที่",
            width: 196,
            grow: 2,
            value: (s) => s.name,
            cell: (s) => (
              <Name
                value={s.name}
                secondary={
                  (s.role === "C" ? "Support" : "RM") +
                  " · " +
                  s.team +
                  " · " +
                  (s.language?.toUpperCase() || "ทุกภาษา")
                }
              />
            ),
          },
          {
            id: "duty",
            name: "ช่วงรับงาน",
            width: 185,
            value: (s) => s.last || "",
            cell: (s) => (
              <div>
                {s.shift
                  ? dateTime(s.shift.from) + " – " + dateTime(s.shift.until)
                  : s.validTo
                    ? "ถึง " + dateTime(s.validTo)
                    : "ตามสิทธิ์ในรุ่น"}
                {!s.available && <div className="op-alert">นอกช่วงรับงาน</div>}
              </div>
            ),
          },
          {
            id: "members",
            name: "สมาชิก / รับเวร",
            width: 106,
            value: (s) => s.people,
            cell: (s) => s.people + " / " + s.covered,
          },
          {
            id: "work",
            name: "ภาระรวม",
            width: 85,
            value: (s) => s.activeLoad || 0,
            cell: (s) => s.activeLoad || 0,
          },
          {
            id: "jobs",
            name: "งานติดตาม",
            width: 94,
            value: (s) => s.open,
            cell: (s) =>
              s.open ? (
                <button className="op-link" onClick={() => jobs(s)}>
                  {s.open} งาน
                </button>
              ) : (
                "0"
              ),
          },
          {
            id: "late",
            name: "เกินนัด",
            width: 86,
            value: (s) => s.late,
            cell: (s) =>
              s.late ? (
                <button className="op-alert" onClick={() => jobs(s, "overdue")}>
                  {s.late} งาน
                </button>
              ) : (
                "0"
              ),
          },
          {
            id: "manage",
            name: "ช่วงรับงาน",
            width: 150,
            right: true,
            cell: (s) =>
              can("task.roster") ? (
                <>
                  <Button onClick={() => duty(s)}>ตั้งช่วง</Button>
                  {s.shift && (
                    <Button kind="flat" onClick={() => duty(s, true)}>
                      ล้าง
                    </Button>
                  )}
                </>
              ) : null,
          },
        ]}
        empty="ยังไม่มีผู้รับงานในรุ่นนี้"
        onOpen={(s) => jobs(s)}
      />
    </>
  );
}
