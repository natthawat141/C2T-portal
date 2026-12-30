import { BellRing, ChevronRight, RefreshCcw, UserRoundCog } from "lucide-react";
import type { Invite } from "@c2t/types/office";
import { EventNavigation } from "../components/EventNavigation";
import {
  Button,
  Badge,
  Name,
  Header,
  Tabs,
  EventPick,
  PeopleList,
} from "../components/Controls";
import { List, type FilterItem } from "../components/List";
import { byId, useOffice, dateTime, label } from "../lib/context";
import {
  deliveryStatus,
  hasContact,
  lastContact,
  nextContact,
  nextInvitationEvent,
} from "../lib/invitations";
import { useActions, personName } from "../lib/work";

const ready = (i: Invite) => !!i.outreach?.canRemind;
const assignable = (i: Invite) =>
  !i.shadow && i.rsvp === "pending" && !i.working && i.status !== "hold";

export function Invitations() {
  const { d, q, can, go, patch, edit, run } = useOffice();
  const { callAssign, simple } = useActions();
  const published = d.meetings.filter(
    (m) => m.state === "published" || m.state === "done",
  );
  const event = q.event ?? nextInvitationEvent(d);
  const e = byId(published, event);
  const items = e ? d.invites.filter((i) => i.event === event) : [];
  const canQueue = d.context.pages.includes("queue");
  const asking = !!e && e.respond !== false;
  const canFollowUp =
    asking &&
    e.state === "published" &&
    Date.parse(d.context.role === "R" ? e.starts : e.ends) > Date.parse(d.now);
  const canAssign = can("call.assign") && canFollowUp;
  const canRemind =
    can("event.remind") &&
    asking &&
    e.state === "published" &&
    Date.parse(e.replyBy || e.starts) > Date.parse(d.now);
  const eligible = items.filter(ready);
  const scope =
    d.context.role === "R"
      ? "งานที่คุณดูแล"
      : d.context.role === "H"
        ? "ทีม " + d.context.team
        : "รุ่น " + d.cohort.number;
  const filters: FilterItem<Invite>[] = [
    { id: "pending", name: "ยังไม่ตอบ", match: (i) => i.rsvp === "pending" },
    { id: "yes", name: "เข้าร่วม", match: (i) => i.rsvp === "yes" },
    { id: "no", name: "ไม่เข้าร่วม", match: (i) => i.rsvp === "no" },
    { id: "waitlist", name: "คิวสำรอง", match: (i) => i.rsvp === "waitlist" },
    {
      id: "failed",
      name: "ส่งไม่ถึง",
      match: (i) => !i.shadow && i.delivery === "failed",
    },
    {
      id: "unsent",
      name: "ยังไม่ส่ง",
      match: (i) => !i.shadow && i.delivery === "pending",
    },
    {
      id: "sent",
      name: "ส่งแล้ว ยังไม่กดอ่าน",
      match: (i) => !i.shadow && i.delivery === "sent",
    },
    {
      id: "read",
      name: "อ่านแล้ว",
      match: (i) => !i.shadow && i.delivery === "read",
    },
    { id: "info", name: "แจ้งเพื่อทราบ", match: (i) => i.rsvp === "info" },
  ];
  if (canQueue && asking)
    filters.push(
      {
        id: "contacted",
        name: "ติดตามแล้ว",
        match: (i) => !i.shadow && hasContact(i),
      },
      { id: "chat", name: "ทักแชตเรื่องนัดแล้ว", match: (i) => !!i.outreach?.chat },
      {
        id: "reminder",
        name: "ส่งคำเตือนแล้ว",
        match: (i) => !!i.outreach?.reminder,
      },
      {
        id: "logged",
        name: "บันทึกผลติดต่อแล้ว",
        match: (i) => !i.shadow && i.attempts > 0 && !!i.last,
      },
      {
        id: "untouched",
        name: "ยังไม่ทัก",
        match: (i) => assignable(i) && !hasContact(i),
      },
      {
        id: "due",
        name: "ถึงเวลาติดต่อ",
        match: (i) => !i.shadow && i.status === "due",
      },
      {
        id: "unscheduled",
        name: "ยังไม่ได้นัด",
        match: (i) => !i.shadow && i.status === "unscheduled",
      },
      {
        id: "later",
        name: "นัดไว้ภายหลัง",
        match: (i) => !i.shadow && i.status === "later",
      },
      {
        id: "review",
        name: "รอหัวหน้าตรวจ",
        match: (i) => !i.shadow && i.status === "review",
      },
      {
        id: "hold",
        name: "พักการติดต่อ",
        match: (i) => !i.shadow && i.status === "hold",
      },
    );
  if (canRemind) filters.push({ id: "ready", name: "พร้อมเตือน", match: ready });
  const tabs = asking
    ? ["pending", "yes", "no", "contacted", "untouched", "failed", "waitlist"]
    : ["read", "sent", "unsent", "failed"];
  const active =
    q.filter && filters.some((f) => f.id === q.filter) ? q.filter : "all";

  function remind(rows: Invite[], clear?: () => void) {
    const targets = rows.filter(ready);
    if (!e || !targets.length) return;
    const scheduled = targets.filter((i) => i.outreach?.scheduled).length;
    edit({
      title: "เตือนผู้ยังไม่ตอบ " + targets.length + " คน",
      note: (
        <>
          <h3>{e.title}</h3>
          <p>
            {scope} · {dateTime(e.starts)} น. · {e.venue}
          </p>
          <p>ส่งใน Portal ให้คนที่ยังไม่มีการติดตามเรื่องนัดนี้เท่านั้น</p>
          {scheduled > 0 && <p>ส่งตอนนี้แทนการเตือนที่ตั้งเวลาไว้ {scheduled} คน</p>}
        </>
      ),
      fields: [
        { key: "body", type: "textarea", label: "ข้อความถึงผู้เรียน", max: 1200 },
      ],
      initial: {
        body:
          "กรุณายืนยันการเข้าร่วม " +
          e.title +
          " วันที่ " +
          dateTime(e.starts) +
          " น." +
          (e.replyBy ? " ภายใน " + dateTime(e.replyBy) + " น." : ""),
      },
      review: (v) => (
        <>
          <p className="preline">{String(v.body)}</p>
          <strong>รายชื่อผู้รับ {targets.length} คน</strong>
          <PeopleList names={targets.map((i) => personName(d, i.person))} />
        </>
      ),
      submit: "ยืนยันส่ง " + targets.length + " คน",
      save: async (v) => {
        const result = await run(
          "event.remind",
          {
            event: e.id,
            version: e.version,
            ids: targets.map((i) => i.person),
            body: v.body,
          },
          d.version,
        );
        if (result) clear?.();
        return result;
      },
    });
  }
  function retry(rows: Invite[], clear: () => void) {
    const failed = new Set(
      rows
        .filter((r) => !r.shadow && r.delivery === "failed")
        .map((r) => r.person),
    );
    const ids = d.notices
      .filter(
        (n) =>
          n.event === event &&
          n.status === "failed" &&
          ["event", "change"].includes(n.type) &&
          failed.has(n.person),
      )
      .map((n) => n.id);
    simple(
      "notice.retry",
      {
        title: "ส่งคำเชิญอีกครั้ง",
        note: "ส่งเฉพาะ " + ids.length + " รายการที่ส่งไม่ถึง",
        submit: "ส่งอีกครั้ง",
      },
      { ids },
      clear,
    );
  }
  const owner = (i: Invite) =>
    i.shadow
      ? "ติดตามจากอีกรุ่น"
      : i.assigned || byId(d.people, i.person)?.assigned || "รอมอบหมาย";
  return (
    <>
      <Header>
        <EventPick defaultEvent={event} />
        {canQueue && asking && (
          <Button
            onClick={() => go({ view: "queue", event })}
            icon={UserRoundCog}
          >
            คิวติดตาม
          </Button>
        )}
      </Header>
      <EventNavigation event={event} />
      {!!e && (
        <div className="page-line">
          <div>
            <strong>
              {scope} · ส่งใน Portal แล้ว{" "}
              {
                items.filter(
                  (i) => !i.shadow && ["sent", "read"].includes(i.delivery),
                ).length
              }{" "}
              จาก {items.filter((i) => !i.shadow).length} คน
            </strong>
            <p>
              กดอ่านคำเชิญ{" "}
              {items.filter((i) => !i.shadow && i.delivery === "read").length}{" "}
              คน
              {asking && (
                <>
                  {" "}
                  · ตอบแล้ว{" "}
                  {
                    items.filter((i) => !["pending", "info"].includes(i.rsvp))
                      .length
                  }{" "}
                  คน
                </>
              )}
              {e.replyBy && <> · ปิดรับ {dateTime(e.replyBy)} น.</>}
            </p>
          </div>
          {canRemind &&
            !q.query &&
            ["all", "pending", "ready"].includes(active) &&
            !!eligible.length && (
              <Button
                kind="primary"
                icon={BellRing}
                onClick={() => remind(eligible)}
              >
                เตือนผู้ยังไม่ตอบ ({eligible.length})
              </Button>
            )}
        </div>
      )}
      <Tabs
        active={active}
        onChange={(filter) => patch({ filter, query: undefined })}
        tabs={[
          { id: "all", label: "เชิญทั้งหมด", count: items.length },
          ...filters
            .filter((f) => tabs.includes(f.id) || active === f.id)
            .map((f) => ({
              id: f.id,
              label: f.name,
              count: items.filter(f.match).length,
            })),
        ]}
      />
      <List<Invite>
        key={event + ":" + q.filter}
        rows={items}
        filters={filters}
        placeholder="ค้นหาผู้รับหรือ RM"
        columns={[
          {
            id: "person",
            name: "ผู้รับเชิญ",
            width: 177,
            value: (i) => personName(d, i.person),
            cell: (i) => (
              <Name
                value={personName(d, i.person)}
                secondary={
                  canQueue && canFollowUp && i.rsvp === "pending"
                    ? nextContact(i)
                    : undefined
                }
              />
            ),
          },
          {
            id: "rsvp",
            name: "คำตอบ",
            width: 116,
            value: (i) => (i.rsvp === "pending" ? "ยังไม่ตอบ" : label(i.rsvp)),
            cell: (i) => (
              <span className="name-lines">
                <Badge value={i.rsvp}>
                  {i.rsvp === "pending" ? "ยังไม่ตอบ" : label(i.rsvp)}
                </Badge>
                {i.answerAt && <small>{dateTime(i.answerAt)}</small>}
              </span>
            ),
          },
          {
            id: "delivery",
            name: "คำเชิญใน Portal",
            width: 129,
            value: deliveryStatus,
            cell: (i) => (
              <span className="name-lines">
                <span>{deliveryStatus(i)}</span>
                {i.outreach?.invitedAt && (
                  <small>{dateTime(i.outreach.invitedAt)}</small>
                )}
              </span>
            ),
          },
          ...(canQueue && asking
            ? [
                {
                  id: "at",
                  name: "ติดตามล่าสุด",
                  width: 197,
                  value: (i: Invite) => {
                    const contact = lastContact(i);
                    return [contact.text, contact.by]
                      .filter(Boolean)
                      .join(" · ");
                  },
                  cell: (i: Invite) => {
                    const contact = lastContact(i);
                    return i.shadow ? (
                      "—"
                    ) : (
                      <span className="name-lines">
                        <span>{contact.text}</span>
                        {contact.by && <small>{contact.by}</small>}
                      </span>
                    );
                  },
                },
                {
                  id: "owner",
                  name: "ผู้รับงาน",
                  width: 155,
                  value: owner,
                  cell: owner,
                },
              ]
            : []),
          {
            id: "date",
            name: "ตอบเมื่อ",
            width: 128,
            optional: true,
            value: (i) => i.answerAt ?? "",
            cell: (i) => dateTime(i.answerAt),
          },
          {
            id: "next",
            name: "งานถัดไป",
            right: true,
            width: 95,
            cell: (i) =>
              !i.shadow && i.rsvp === "pending" && canQueue && canFollowUp ? (
                <Button
                  kind="flat"
                  onClick={() =>
                    go({ view: "queue", event, id: i.id, filter: i.status })
                  }
                >
                  {i.status === "later" || i.status === "hold"
                    ? "ดูคิว"
                    : "ติดตาม"}
                  <ChevronRight size={13} />
                </Button>
              ) : (
                <Button
                  kind="flat"
                  onClick={() => go({ view: "members", id: i.person })}
                >
                  ดูข้อมูล
                </Button>
              ),
          },
        ]}
        bulk={
          canAssign || can("notice.retry") || canRemind
            ? (rows, clear) => {
                const candidates = rows.filter(assignable);
                const selected = rows.filter(ready);
                return (
                  <>
                    {can("notice.retry") &&
                      rows.some(
                        (i) => !i.shadow && i.delivery === "failed",
                      ) && (
                        <Button
                          icon={RefreshCcw}
                          onClick={() => retry(rows, clear)}
                        >
                          ส่งซ้ำที่ไม่ถึง
                        </Button>
                      )}
                    {canRemind && !!selected.length && (
                      <Button
                        icon={BellRing}
                        onClick={() => remind(selected, clear)}
                      >
                        เตือนที่เลือก ({selected.length})
                      </Button>
                    )}
                    {canAssign && (
                      <Button
                        kind="primary"
                        disabled={!candidates.length}
                        onClick={() => callAssign(candidates, clear)}
                      >
                        มอบหมายเฉพาะคนที่ยังไม่ตอบ ({candidates.length})
                      </Button>
                    )}
                  </>
                );
              }
            : undefined
        }
        empty="ยังไม่มีผู้รับคำเชิญในนัดนี้"
      />
    </>
  );
}
