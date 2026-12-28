import {
  ArrowRightLeft,
  Check,
  CalendarClock,
  Phone,
  ClipboardCheck,
  CornerUpLeft,
  MessagesSquare,
} from "lucide-react";
import { useMediaQuery } from "@mantine/hooks";
import {
  Drawer,
  Text,
  UnstyledButton,
  Anchor as MantineAnchor,
  Button as MantineButton,
} from "@mantine/core";

import {
  closed,
  requested,
  taskTests,
  taskLabels,
  nextStep,
  outsideHours,
} from "../lib/tasks";
import type { TaskRow } from "@c2t/types/office";
import { taskDue } from "@c2t/types/office-work";
import {
  useOffice,
  byId,
  dateTime,
  future,
  reason,
  type Data,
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
import { List, type Col } from "../components/List";
function activity(r: TaskRow) {
  const events = r.history.slice();
  if (
    !r.offeredToMe &&
    r.accepted &&
    !events.some(
      (h) =>
        h.at === r.accepted ||
        (["รับงาน", "รับช่วงงาน"].includes(h.action) && h.owner === r.owner),
    )
  ) {
    events.push({
      at: r.accepted,
      by: r.assignee,
      owner: r.owner,
      action: "รับงาน",
      reason: "",
    });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
const states = {
  pending: "รอรับงาน",
  active: "กำลังติดตาม",
  waiting: "นัดติดตาม",
  returned: "คืนหัวหน้า",
  done: "ปิดแล้ว",
  cancelled: "ยกเลิก",
};
const status = (r: TaskRow) =>
  r.offeredToMe
    ? "รอฉันรับช่วง"
    : r.offeredName
      ? "รอ " + r.offeredName + " รับ"
      : closed(r)
        ? states[r.state]
        : r.state === "returned"
          ? "คืนหัวหน้า"
          : r.state === "waiting" && r.waitingFor === "team"
            ? "รอทีม"
            : r.state === "waiting" && r.waitingFor === "member"
              ? "รอสมาชิก"
              : states[r.state];
const deadline: Field = {
  key: "due",
  label: "นัดครั้งถัดไป (เวลาไทย)",
  type: "time",
};

// Keep one plain-text record in the existing task history and, on closure,
// the CRM call log. The reference is a pointer, not an uploaded attachment.
function resultText(v: Data) {
  const result = String(v.reason ?? "").trim();
  const ref = String(v.reference ?? "").trim();
  return ref ? result + "\nอ้างอิง · " + ref : result;
}
const contactScope =
  "บันทึกในประวัติงานและประวัติการโทรใน CRM เฉพาะเจ้าหน้าที่ที่มีสิทธิ์ สมาชิกจะไม่ได้รับข้อความ";

export function Tasks() {
  const { d, q, patch, can, go, editing, isMobile, chooseDesk } = useOffice();
  const manage = can("task.move");
  const mid = useMediaQuery("(min-width: 761px) and (max-width: 1330px)");
  const jobs = d.tasks;
  const r = byId(jobs, q.id);
  if (manage && q.tab === "roster") return <Team />;
  const tests = taskTests(d.now);
  const selected = q.tab && Object.hasOwn(tests, q.tab) ? q.tab : "open";
  const primary = ["open", "pending", "overdue", "done", "all"];
  const tabs = primary.includes(selected) ? primary : [...primary, selected];
  const close = () => {
    if (q.from === "members" && q.owner) {
      go({ view: "members", id: q.owner }, true);
      return;
    }
    if (q.from === "personal") {
      patch({ id: undefined, from: undefined }, true);
      chooseDesk(true);
    } else patch({ id: undefined }, true);
  };
  return (
    <>
      <Header
        back={
          q.from === "report" ? { view: "report", tab: "service" } : undefined
        }
        title={manage ? "งานติดตามของทีม" : "งานที่มอบให้ฉัน"}
      >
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
        tabs={tabs.map((id) => ({
          id,
          label: taskLabels[id],
          count: jobs.filter(tests[id]).length,
        }))}
        active={selected}
        onChange={(tab) => patch({ tab, filter: undefined, id: undefined })}
      />
      <List<TaskRow>
        tableId="followup"
        rows={jobs
          .filter(tests[selected])
          .sort(
            (a, b) =>
              Number(closed(a)) - Number(closed(b)) ||
              (closed(a)
                ? b.updated.localeCompare(a.updated)
                : Date.parse(taskDue(a)) - Date.parse(taskDue(b))),
          )}
        columns={(
          [
            {
              id: "member",
              name: "สมาชิก",
              width: mid ? 139 : 160,
              value: (r) => r.name,
              cell: (r) => (
                <Name
                  value={r.name}
                  secondary={
                    isMobile && !mid
                      ? r.subject
                      : r.language.toUpperCase() +
                        " · " +
                        (r.hours || "ไม่ระบุเวลา")
                  }
                />
              ),
            },
            {
              id: "subject",
              name: "งาน",
              width: mid ? 163 : 208,
              grow: 2,
              value: (r) => r.subject,
              cell: (r) => (
                <div className="task-cell">
                  <span>{r.subject}</span>
                  <small>
                    {mid
                      ? (activity(r).at(-1)?.action || status(r)) +
                        " · " +
                        dateTime(activity(r).at(-1)?.at ?? r.updated)
                      : nextStep(r, manage)}
                  </small>
                </div>
              ),
            },
            {
              id: "due",
              name: "ครบกำหนด",
              width: mid ? 111 : 130,
              value: (r) => Date.parse(taskDue(r)),
              cell: (r) => {
                const overdue = tests.overdue(r);
                return (
                  <span className={overdue ? "op-alert" : ""}>
                    {dateTime(taskDue(r))}
                    {overdue && <small className="task-over">เกินกำหนด</small>}
                  </span>
                );
              },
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
              name: mid ? "สถานะ / ผู้รับงาน" : "สถานะ",
              width: mid ? 140 : 127,
              value: (r) => r.state,
              cell: (r) => (
                <div className="task-cell">
                  <Badge
                    value={
                      closed(r)
                        ? "done"
                        : tests.overdue(r)
                          ? "failed"
                          : "pending"
                    }
                  >
                    {status(r)}
                  </Badge>
                  {mid && <small>{r.assignee || "รอจัดคน"}</small>}
                </div>
              ),
            },
            {
              id: "progress",
              name: "ความเคลื่อนไหวล่าสุด",
              width: 185,
              grow: 1,
              value: (r) => activity(r).at(-1)?.at ?? r.updated,
              cell: (r) => (
                <div className="task-cell">
                  <span>{activity(r).at(-1)?.action || states[r.state]}</span>
                  <small>
                    {dateTime(activity(r).at(-1)?.at ?? r.updated)} ·{" "}
                    {activity(r).at(-1)?.by || r.assignee}
                  </small>
                </div>
              ),
            },
            {
              id: "open",
              name: "",
              right: true,
              width: mid ? 80 : 90,
              cell: (r) => (
                <Button
                  data-tour-task=""
                  kind="flat"
                  onClick={() => patch({ id: r.id })}
                >
                  {(r.mine && r.state === "pending") || r.offeredToMe
                    ? "ดูและรับ"
                    : r.state === "done"
                      ? "ดูผล"
                      : "เปิดงาน"}
                </Button>
              ),
            },
          ] satisfies Col<TaskRow>[]
        ).filter((c) => !mid || !["owner", "progress"].includes(c.id))}
        filters={[
          ...[
            "today",
            "waiting",
            "member",
            "team",
            "requested",
            ...(manage ? ["returned"] : []),
            ...(selected === "all" ? ["cancelled"] : []),
          ].map((id) => ({ id, name: taskLabels[id], match: tests[id] })),
          ...(manage
            ? d.staff
                .filter((s) => ["R", "C"].includes(s.role))
                .map((s) => ({
                  id: s.id,
                  name: s.name,
                  match: (r: TaskRow) => r.owner === s.id,
                }))
            : []),
        ]}
        onOpen={(r) => patch({ id: r.id })}
        placeholder="ค้นหาสมาชิก งาน หรือผู้รับ"
        searchText={(r) => [r.subject, r.name, r.assignee].join(" ")}
        empty="ไม่มีงานในรายการนี้"
      />
      {q.id && (
        <Drawer
          opened
          position="right"
          size={isMobile ? "100%" : 536}
          zIndex={190}
          trapFocus={!editing}
          closeOnEscape={!editing}
          closeOnClickOutside={!editing}
          title={
            <strong>
              {r?.name || "รายละเอียดงาน"} · รุ่น {d.cohort.number}
            </strong>
          }
          classNames={{ body: "task-body", header: "task-head" }}
          overlayProps={{ opacity: 0.17 }}
          closeButtonProps={{ "aria-label": "ปิดรายละเอียดงาน" }}
          onClose={close}
        >
          {r ? (
            <TaskDetail key={r.id} row={r} />
          ) : (
            <Empty
              title="งานเปลี่ยนผู้รับผิดชอบหรือไม่มีสิทธิ์แล้ว"
              action={<Button onClick={close}>กลับรายการ</Button>}
            />
          )}
        </Drawer>
      )}
    </>
  );
}

function TaskDetail({ row: r }: { row: TaskRow }) {
  const { d, q, can, go, run, busy, edit } = useOffice();
  const { simple } = useActions();
  const manage = can("task.move");
  const back = { ...q, id: undefined };
  const base = { id: r.id, revision: r.version };
  const entries = activity(r);
  const latest = entries.at(-1);
  const due = taskDue(r);
  const overdue = taskTests(d.now).overdue(r);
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
        note:
          r.subject +
          " · " +
          r.name +
          (action === "defer" ? "\n" + contactScope : ""),
        fields:
          action === "defer"
            ? [
                ...fields,
                {
                  key: "warning",
                  type: "custom",
                  optional: true,
                  label: "",
                  render: (v) =>
                    v.waitingFor === "call" &&
                    outsideHours(r.hours, String(v.due)) ? (
                      <p className="inline-warning" role="alert">
                        นอกเวลาที่สมาชิกสะดวก {r.hours} น. (ไทย)
                        ตรวจเวลาที่ตกลงกันอีกครั้ง
                      </p>
                    ) : null,
                },
              ]
            : fields,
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
  function recordOutcome(action: "progress" | "close") {
    const finish = action === "close";
    edit({
      title: finish ? "บันทึกผลและปิดงาน" : "บันทึกความคืบหน้า",
      note: (
        <div style={{ overflowWrap: "anywhere" }}>
          <Text size="sm" fw={550} c="var(--ink)" mb={6}>
            {r.name} · {r.subject}
          </Text>
          {finish
            ? contactScope
            : "ผู้รับงานและหัวหน้าที่มีสิทธิ์จะเห็นในประวัติงาน งานยังเปิดอยู่ ไม่ลงประวัติการโทรหรือส่งข้อความหาสมาชิก"}
        </div>
      ),
      fields: [
        finish
          ? { ...result, placeholder: "เช่น สมาชิกยืนยันนัดและได้รับแผนที่แล้ว" }
          : {
              ...reason,
              max: 600,
              label: "ทำอะไรแล้วและเหลืออะไรต่อ",
              placeholder: "เช่น ส่งแผนที่แล้ว รอสมาชิกยืนยันนัด",
            },
        {
          key: "reference",
          label: "หลักฐานอ้างอิง (ถ้ามี)",
          placeholder: "เช่น แชต RM 8 ม.ค. 14.00 น.",
          hint: "ระบุแหล่งที่ตรวจย้อนกลับได้หรือเลขเอกสารภายใน โดยเว้นข้อมูลส่วนตัว",
          optional: true,
          max: 600,
        },
      ],
      validate: (v) =>
        resultText(v).length > 600
          ? "ข้อความรวมหลักฐานยาวเกิน 600 ตัวอักษร กรุณาย่ออีก " +
            (resultText(v).length - 600) +
            " ตัวอักษร"
          : undefined,
      review: finish
        ? (v) => (
            <section aria-label="ตรวจผลก่อนปิดงาน" className="op-entry">
              <strong>
                {String(v.reference ?? "").trim()
                  ? "ผลและหลักฐานที่จะบันทึก"
                  : "ผลที่จะบันทึก"}
              </strong>
              <p>{resultText(v)}</p>
              {r.offeredName && (
                <p>การปิดงานจะยกเลิกคำขอให้ {r.offeredName} รับช่วง</p>
              )}
            </section>
          )
        : undefined,
      submit: finish ? "ยืนยันปิดงาน" : "บันทึกความคืบหน้า",
      save: (v) => run("task." + action, { ...base, reason: resultText(v) }),
    });
  }
  return (
    <>
      <div className="op-detail task-detail">
        <Badge value={closed(r) ? "done" : "pending"}>{status(r)}</Badge>
        <h2>{r.subject}</h2>
        <div className="task-next">
          <strong>{nextStep(r, manage)}</strong>
          {latest && (
            <p>
              {!closed(r) && latest.action + " · "}
              {latest.by} · {dateTime(latest.at)}
            </p>
          )}
          {latest?.reason && latest.reason !== r.instructions && (
            <Text
              component="div"
              size="sm"
              mt={6}
              style={{ whiteSpace: "pre-wrap" }}
            >
              {latest.reason}
            </Text>
          )}
        </div>
        {r.waitingFor === "call" &&
          !closed(r) &&
          outsideHours(r.hours, due) && (
            <p className="inline-warning">
              นัดโทรอยู่นอกเวลาที่สมาชิกสะดวก {r.hours} น. (ไทย)
            </p>
          )}
        {r.instructions && (
          <p>
            {closed(r) && <strong>งานที่มอบหมายเดิม · </strong>}
            {r.instructions}
          </p>
        )}
        {r.offeredToMe && (
          <p className="op-note">เมื่อรับช่วงแล้ว คุณจะตรวจประวัติงานก่อนหน้านี้ได้</p>
        )}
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
        <DetailLine
          name={r.offeredToMe && r.offeredDue ? "กำหนดเมื่อรับช่วง" : "กำหนดล่าสุด"}
          value={
            <span className={overdue ? "op-alert" : ""}>
              {dateTime(due)}
              {overdue ? " · เกินกำหนด" : ""}
            </span>
          }
        />
        {due !== r.due && (
          <DetailLine name="กำหนดก่อนรับช่วง" value={dateTime(r.due)} />
        )}
        {r.accepted && (
          <DetailLine name="รับงานเมื่อ" value={dateTime(r.accepted)} />
        )}
        {r.ended && <DetailLine name="สิ้นสุดเมื่อ" value={dateTime(r.ended)} />}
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
          {can("task.remind") &&
            manage &&
            !!r.owner &&
            !closed(r) &&
            !r.offered && (
              <Button
                kind="primary"
                disabled={busy || requested(r)}
                onClick={() =>
                  update("remind", "ขอความคืบหน้า", [
                    { ...reason, label: "ฝากถึงผู้รับงาน" },
                  ])
                }
              >
                {requested(r) ? "รอผู้รับงานอัปเดต" : "ขอความคืบหน้า"}
              </Button>
            )}
          {manage &&
            d.context.pages.includes("members") &&
            byId(d.people, r.person) && (
              <Button
                onClick={() =>
                  go({
                    view: "members",
                    id: r.person,
                    from: "tasks",
                    owner: r.id,
                  })
                }
              >
                เปิดประวัติสมาชิก
              </Button>
            )}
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
                  <MantineButton
                    component="a"
                    className="btn"
                    href={"tel:" + r.contact}
                  >
                    <Phone size={15} />
                    {r.contact}
                  </MantineButton>
                )}
                {d.context.pages.includes("members") &&
                  byId(d.people, r.person) && (
                    <Button
                      icon={MessagesSquare}
                      onClick={() =>
                        go({
                          view: "members",
                          id: r.person,
                          from: "tasks",
                          owner: r.id,
                        })
                      }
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
                {can("task.progress") && (
                  <Button
                    kind={requested(r) ? "primary" : undefined}
                    onClick={() => recordOutcome("progress")}
                  >
                    บันทึกความคืบหน้า
                  </Button>
                )}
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
                    kind={requested(r) ? undefined : "primary"}
                    onClick={() => recordOutcome("close")}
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
        {entries
          .slice()
          .reverse()
          .map((u, i) => {
            const recipient = ["มอบหมาย", "โอนงาน"].includes(u.action)
              ? byId(d.staff, u.owner)?.name
              : undefined;
            return (
              <div className="op-entry" key={i}>
                <strong>
                  {u.action} · {u.by}
                </strong>
                <small>
                  {dateTime(u.at)}
                  {recipient && recipient !== u.by && " · ผู้รับงาน " + recipient}
                </small>
                {u.reason && <p>{u.reason}</p>}
              </div>
            );
          })}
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
                <MantineAnchor
                  component="button"
                  type="button"
                  className="op-link"
                  onClick={() => jobs(s)}
                >
                  {s.open} งาน
                </MantineAnchor>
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
                <UnstyledButton
                  className="op-alert"
                  onClick={() => jobs(s, "overdue")}
                >
                  {s.late} งาน
                </UnstyledButton>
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
