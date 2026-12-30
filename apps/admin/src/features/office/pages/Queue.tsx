import { AdminDate } from "@/components/ui/AdminDate";
import { Discussion } from "./Chat";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import {
  Checkbox,
  Popover,
  TextInput,
  Progress,
  UnstyledButton,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
  Textarea,
  Anchor as MantineAnchor,
  Fieldset,
} from "@mantine/core";

import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  Clock3,
  ClipboardList,
  FilePenLine,
  Headset,
  History,
  ListChecks,
  MessageCircle,
  MoreHorizontal,
  Phone,
  PhoneOff,
  RefreshCw,
  UserRound,
  UserRoundCog,
} from "lucide-react";
import type { Invite, Person } from "@c2t/types/office";
import { assignableCalls, rmFollowUps } from "@c2t/types/office-work";
import {
  useOffice,
  byId,
  label,
  time,
  dateTime,
  when,
  future,
  fromInput,
  dateInput,
} from "../lib/context";
import {
  deliveryStatus,
  loggedContact,
  nextContact,
  nextInvitationEvent,
} from "../lib/invitations";
import { draftExists, useDraft } from "../lib/drafts";
import { personName, useActions } from "../lib/work";
import {
  Actions,
  Avatar,
  Activity,
  Badge,
  Button,
  DetailLine,
  Header,
  SearchBox,
  Empty,
  IconButton,
  EventPick,
  Tabs,
} from "../components/Controls";

function sorted(rows: Invite[]) {
  const order = (x: Invite) =>
    x.attempts && x.due && Date.parse(x.due) < Date.now()
      ? 0
      : x.attempts
        ? 1
        : 2;
  return [...rows].sort(
    (x, y) =>
      order(x) - order(y) ||
      x.due.localeCompare(y.due) ||
      x.id.localeCompare(y.id),
  );
}
const filters = [
  ["due", "ต้องติดต่อ"],
  ["unscheduled", "ยังไม่ได้นัด"],
  ["later", "นัดไว้ภายหลัง"],
  ["review", "รอหัวหน้าตรวจ"],
  ["hold", "พักการติดต่อ"],
  ["drafts", "แบบร่าง"],
  ["done", "ตอบแล้ว"],
] as const;
function eventRows(rows: Invite[], id: string) {
  return rows.filter((x) => x.event === id && !x.shadow && x.rsvp !== "info");
}
export function Queue() {
  const { d, q, patch, go, can, reload, isMobile } = useOffice();
  const groups = d.context.role === "R" ? rmFollowUps(d) : undefined;
  const event =
      q.event ??
      byId(d.invites, q.id)?.event ??
      groups?.[0]?.meeting.id ??
      nextInvitationEvent(d, true),
    e = byId(d.meetings, event);
  const due =
    groups &&
    new Map(
      groups
        .find((g) => g.meeting.id === event)
        ?.people.map((row) => [row.invite.id, row]),
    );
  const [text, query] = useState(""),
    [filtering, open] = useState(false),
    [force, render] = useState(0);
  const inv = eventRows(d.invites, event);
  const handoffs = assignableCalls(d);
  const filter = q.filter ?? "due";
  const draft = (i: Invite) =>
    draftExists(d.context.id, d.context.grant, d.cohort.id, "call", i.id);
  function matches(i: Invite, f: string): boolean {
    if (f === "due" || f === "late") {
      const ready = due ? due.has(i.id) : i.status === "due";
      return ready && (f === "due" || i.attempts > 0);
    }
    if (f === "yes" || f === "no" || f === "pending") return i.rsvp === f;
    if (f === "drafts") return draft(i);
    if (f === "assignable") return handoffs.has(i.id);
    if (f === "unassigned") return !i.owner && i.rsvp === "pending";
    if (f === "failed") return i.delivery === "failed";
    return i.status === f;
  }
  const options = [
    ...filters,
    ...(can("call.assign")
      ? [
          ["assignable", "พร้อมมอบหมายการโทร"] as const,
          ["unassigned", "ยังไม่มีผู้รับ (ทั้งหมด)"] as const,
        ]
      : []),
  ];
  const rows =
    filter === "due" && due
      ? [...due.values()].map((row) => row.invite)
      : sorted(inv.filter((i) => matches(i, filter)));
  const searchKey = text.trim().toLowerCase();
  const items = searchKey
    ? rows.filter((x) => {
        const person = byId(d.people, x.person);
        return [
          personName(d, x.person),
          person?.code,
          person?.contact,
          x.assigned,
        ]
          .join(" ")
          .toLowerCase()
          .includes(searchKey);
      })
    : rows;
  // A direct link may have gone stale after reassignment. Never substitute another member.
  const active = q.id
    ? byId(filter === "assignable" ? rows : inv, q.id)
    : items[0];

  const unscheduled = inv.filter((i) => matches(i, "unscheduled")).length;
  const answered = inv.filter((i) => i.rsvp !== "pending").length;
  const key = active?.id;
  const select = (id: string) => patch({ event, id, recordTab: undefined });
  useEffect(() => {
    if (!q.id && key && !isMobile && q.tab !== "summary")
      patch({ event, id: key, recordTab: undefined }, true);
  }, [event, key, isMobile, q.id, q.tab, patch]);
  function choose(f: string) {
    query("");
    patch({
      event,
      filter: f,
      id: undefined,
      tab: undefined,
      recordTab: undefined,
    });
    open(false);
  }
  const reset = () => render((n) => n + 1);
  const matchAll = (rows: Invite[]) => rows.filter((i) => i.rsvp === "pending");
  if (q.tab === "summary") {
    const list = [
      {
        label: "ตอบเข้าร่วม",
        value: inv.filter((i) => i.rsvp === "yes").length,
        filter: "yes",
      },
      {
        label: "ไม่เข้าร่วม",
        value: inv.filter((i) => i.rsvp === "no").length,
        filter: "no",
      },
      { label: "ยังไม่ตอบ", value: matchAll(inv).length, filter: "pending" },
      {
        label: "ถึงเวลาติดต่อ",
        value: inv.filter((i) => matches(i, "due")).length,
        filter: "due",
      },
      { label: "ยังไม่ได้นัด", value: unscheduled, filter: "unscheduled" },
      {
        label: "นัดไว้ภายหลัง",
        value: inv.filter((i) => matches(i, "later")).length,
        filter: "later",
      },
      {
        label: "รอหัวหน้าตรวจ",
        value: inv.filter((i) => matches(i, "review")).length,
        filter: "review",
      },
      {
        label: "ส่งไม่ถึง",
        value: inv.filter((i) => i.delivery === "failed").length,
        filter: "failed",
      },
    ];
    return (
      <>
        <Header
          back={{ view: "queue", event, from: q.from }}
          title="สรุปการติดตาม"
        >
          <EventPick defaultEvent={event} />
        </Header>
        <div className="scroll-page">
          <div className="readable summary">
            <h2>{e?.title}</h2>
            <p className="muted">
              {dateTime(e?.starts)} · {e?.venue}
            </p>
            <div className="row">
              <strong>
                ตอบแล้ว {answered} จาก {inv.length} คน
              </strong>
              <Progress
                value={(100 * answered) / (inv.length || 1)}
                aria-label="ตอบรับแล้ว"
              />
            </div>
            {list.map((r) => (
              <UnstyledButton
                className="line-row"
                key={r.filter}
                disabled={!r.value}
                onClick={() =>
                  ["yes", "no"].includes(r.filter) &&
                  d.context.pages.includes("invitations")
                    ? go({ view: "invitations", event, filter: r.filter })
                    : choose(r.filter)
                }
              >
                <span>{r.label}</span>
                <strong>{r.value}</strong>
                <ArrowRight size={15} />
              </UnstyledButton>
            ))}
            <p className="muted">
              การส่งไม่ถึงนับแยกจากคำตอบ สมาชิกอาจตอบผ่านช่องทางอื่นแล้ว
            </p>
          </div>
        </div>
      </>
    );
  }
  if (!e)
    return (
      <>
        <Header back={q.from === "work" ? { view: "work" } : undefined} />
        <Empty
          title="ยังไม่มีนัดให้ติดตาม"
          hint="คิวจะปรากฏหลังทีมหลักสูตรประกาศกิจกรรมและเลือกผู้รับ"
        />
      </>
    );
  const nextId = () => {
    const position = items.findIndex((x) => x.id === active?.id);
    return (
      items[position + 1]?.id ?? items.find((x) => x.id !== active?.id)?.id
    );
  };
  function next() {
    patch({ id: nextId(), recordTab: undefined }, true);
    reset();
  }
  const mobileRecord = isMobile && !!q.id;
  return (
    <>
      <Header
        back={
          mobileRecord
            ? { view: "queue", event, filter, from: q.from }
            : q.from === "work"
              ? { view: "work", event }
              : undefined
        }
        title={mobileRecord ? "บันทึกการติดต่อ" : undefined}
      >
        <EventPick defaultEvent={event} />
        <Button
          icon={ListChecks}
          onClick={() =>
            patch({
              event,
              tab: "summary",
              id: undefined,
              recordTab: undefined,
            })
          }
        >
          สรุป
          <span className="optional-label">
            {answered}/{inv.length}
          </span>
        </Button>
      </Header>
      <div className="queue-container" data-repaint={force}>
        {!mobileRecord && (
          <aside className="queue-list">
            <div className="queue-top">
              <div className="section-head">
                <Popover
                  opened={filtering}
                  onChange={open}
                  position="bottom-start"
                  width={224}
                  withinPortal
                  shadow="md"
                >
                  <Popover.Target>
                    <UnstyledButton
                      className="queue-filter"
                      onClick={() => open(!filtering)}
                    >
                      {options.find((x) => x[0] === filter)?.[1] ??
                        (filter === "yes"
                          ? "เข้าร่วม"
                          : filter === "no"
                            ? "ไม่เข้าร่วม"
                            : filter === "failed"
                              ? "ส่งไม่ถึง"
                              : "ยังไม่ตอบ")}
                      <span>{items.length}</span>
                      <ChevronDown size={15} />
                    </UnstyledButton>
                  </Popover.Target>
                  <Popover.Dropdown>
                    {options.map(([id, name]) => (
                      <UnstyledButton
                        className="filter-line"
                        key={id}
                        onClick={() => choose(id)}
                      >
                        <span>{name}</span>
                        <small>
                          {inv.filter((i) => matches(i, id)).length}
                        </small>
                        {filter === id && <Check size={13} />}
                      </UnstyledButton>
                    ))}
                  </Popover.Dropdown>
                </Popover>
                <IconButton
                  icon={RefreshCw}
                  title="โหลดคิวล่าสุด"
                  onClick={reload}
                />
              </div>
              <SearchBox
                value={text}
                onChange={(v) => {
                  query(v);
                  if (!isMobile)
                    patch({ id: undefined, recordTab: undefined }, true);
                }}
                placeholder="ค้นหาชื่อ เบอร์ หรือผู้ดูแล"
              />
            </div>
            <div className="queue-items">
              {items.map((i) => {
                const person = byId(d.people, i.person);
                return (
                  <UnstyledButton
                    className={
                      "queue-item" +
                      (active?.id === i.id && !isMobile ? " selected" : "")
                    }
                    key={i.id}
                    onClick={() => select(i.id)}
                  >
                    <Avatar size={31} name={person?.name} />
                    <div>
                      <span className="queue-title">
                        {person?.name ?? "สมาชิก"}
                        {draft(i) && <FilePenLine size={13} />}
                        <time>
                          {i.attempts && i.due
                            ? time(i.due)
                            : person?.language.toUpperCase()}
                        </time>
                      </span>
                      <small
                        className={
                          i.delivery === "failed" ||
                          (i.status === "due" && i.attempts)
                            ? "warning-text"
                            : ""
                        }
                      >
                        {nextContact(i)}
                      </small>
                    </div>
                  </UnstyledButton>
                );
              })}
              {!items.length && (
                <Empty
                  title={searchKey ? "ไม่พบรายชื่อ" : "ไม่มีงานในมุมมองนี้"}
                  action={
                    searchKey ? (
                      <Button onClick={() => query("")}>ล้างคำค้น</Button>
                    ) : filter !== "due" ? (
                      <Button onClick={() => choose("due")}>ดูคิวที่ถึงเวลา</Button>
                    ) : undefined
                  }
                />
              )}
            </div>
            <div className="queue-footer">
              {unscheduled > 0 && (
                <UnstyledButton onClick={() => choose("unscheduled")}>
                  <CalendarClock size={14} />
                  ยังไม่ได้นัด <b>{unscheduled}</b>
                </UnstyledButton>
              )}
              <UnstyledButton onClick={() => choose("later")}>
                <Clock3 size={14} />
                นัดภายหลัง <b>{inv.filter((i) => matches(i, "later")).length}</b>
              </UnstyledButton>
              {can("call.assign") ? (
                <UnstyledButton
                  onClick={() =>
                    go({ view: "invitations", event, filter: "pending" })
                  }
                >
                  <UserRoundCog size={14} />
                  จัดคิวโทร
                  <ArrowRight size={14} />
                </UnstyledButton>
              ) : (
                <UnstyledButton onClick={() => choose("drafts")}>
                  <FilePenLine size={14} />
                  แบบร่าง <b>{inv.filter(draft).length}</b>
                </UnstyledButton>
              )}
            </div>
          </aside>
        )}
        {(!isMobile || mobileRecord) &&
          (active && byId(d.people, active.person) ? (
            <Contact
              key={active.id}
              item={active}
              person={byId(d.people, active.person)!}
              stillDue={!due || filter !== "due" || due.has(active.id)}
              threadId={due?.get(active.id)?.threadId}
              onNext={next}
              onDraft={reset}
              nextName={personName(d, byId(items, nextId())?.person ?? "")}
            />
          ) : q.id ? (
            <Empty
              title="ไม่พบงานติดตามนี้ในคิวของคุณ"
              hint="ผู้รับผิดชอบหรือรายชื่ออาจเปลี่ยนไป เลือกงานจากคิวล่าสุด"
              action={
                <Button
                  onClick={() =>
                    choose(filter === "assignable" ? filter : "due")
                  }
                >
                  กลับคิวติดตาม
                </Button>
              }
            />
          ) : (
            <Empty
              title="ไม่มีคนที่ต้องติดต่อตอนนี้"
              hint="เปิดดูรายการนัดหมายภายหลัง หรือดูยอดคำตอบของกิจกรรม"
              action={
                <Button
                  onClick={() =>
                    patch({
                      event,
                      tab: "summary",
                      id: undefined,
                      recordTab: undefined,
                    })
                  }
                >
                  ดูสรุปการติดตาม
                </Button>
              }
            />
          ))}
      </div>
    </>
  );
}
function Contact({
  item: i,
  person: m,
  stillDue,
  threadId,
  onNext,
  onDraft,
  nextName,
}: {
  item: Invite;
  person: Person;
  stillDue: boolean;
  threadId?: string;
  onNext: () => void;
  onDraft: () => void;
  nextName: string;
}) {
  const { d, can, run, busy, go, q, patch } = useOffice();
  const { createCase, callAssign, need, simple } = useActions();
  const calling = !!i.working?.mine;
  const occupied = !!i.working && !calling;
  const [error, setError] = useState("");
  const [partialDate, setPartialDate] = useState(false);
  // A save can finish after the operator opens a different person or page.
  const stillViewing = useRef(true);
  useLayoutEffect(() => {
    stillViewing.current = true;
    return () => {
      stillViewing.current = false;
    };
  }, []);
  const draft = useDraft("call", i.id, {
    version: i.version,
    note: "",
    outcome: "",
    rsvp: "pending",
    next: "",
    review: false,
  });
  const { value: v } = draft;
  const update = (x: Partial<typeof v>) => {
    if (x.outcome || (x.rsvp && x.rsvp !== "pending")) setPartialDate(false);
    draft.update(draft.saved ? x : { ...x, version: i.version });
    setError("");
    onDraft();
  };
  const changed =
    draft.saved && (v.version !== i.version || i.rsvp !== "pending");
  const list = d.history.filter((h) => h.person === m.id);
  const last = list.find((h) => ["call", "note", "message"].includes(h.type));
  const answered = i.rsvp !== "pending";
  const assignable = can("call.assign");
  const assigning = q.filter === "assignable" && assignable;
  const meeting = byId(d.meetings, i.event);
  const rm = d.context.role === "R";
  const activeEvent =
    meeting?.state === "published" &&
    meeting.respond !== false &&
    Date.parse(meeting.ends) > Date.parse(d.now) &&
    (!rm || Date.parse(meeting.starts) > Date.parse(d.now));
  const pending =
    activeEvent &&
    m.status === "approved" &&
    i.status !== "hold" &&
    !m.paused &&
    !answered &&
    !i.attendance;
  const allowed =
    !assigning &&
    pending &&
    stillDue &&
    !occupied &&
    can("call.log") &&
    (!!i.owner || (d.context.role === "X" && !!d.cohort.operationsOwner));
  const followUp =
    rm && (q.filter === "due" || q.filter === "late" || !q.filter);
  const chat = d.chat?.threads.find(
    (t) =>
      t.kind === "direct" &&
      t.person === m.id &&
      (!followUp ||
        (allowed &&
          t.id === threadId &&
          can("chat.send") &&
          !t.restricted &&
          !t.readOnly)),
  );
  const selected = q.id === i.id ? q.recordTab : undefined;
  const tab =
    (selected === "chat" && chat) ||
    selected === "history" ||
    (selected === "cases" && d.context.pages.includes("cases"))
      ? selected
      : "call";
  const setTab = (id: string) =>
    patch({ recordTab: id === "call" ? undefined : id }, true);
  function unavailableReason() {
    if (answered) return "สมาชิกตอบแล้ว · " + label(i.rsvp);
    if (i.attendance) return "บันทึกการเข้าเรียนแล้ว";
    if (!activeEvent) return "พ้นช่วงติดตามการเข้าร่วมแล้ว";
    if (!i.owner) return "ยังไม่มีผู้รับผิดชอบ";
    if (m.paused || i.status === "hold") return "พักการติดตาม";
    return "งานนี้ไม่ได้อยู่ในคิวที่ต้องติดต่อตอนนี้";
  }
  const answeredCall = ["reached", "chat"].includes(v.outcome);
  const schedule = () =>
    simple(
      "call.defer",
      {
        title: "ตั้งนัดติดตาม",
        note: [m.name, meeting?.title, "ตั้งเวลาให้คิวเดิม โดยไม่เพิ่มจำนวนครั้งที่ติดต่อ"]
          .filter(Boolean)
          .join(" · "),
        fields: [
          { key: "next", type: "time", label: "วันและเวลาที่นัดไว้ (เวลาไทย)" },
        ],
        submit: "บันทึกนัด",
      },
      { person: m.id, event: i.event, version: i.version, scheduleOnly: true },
      () => {
        if (stillViewing.current) onNext();
      },
    );
  const needsNext =
    ["retry", "unavailable"].includes(v.outcome) ||
    (answeredCall && v.rsvp === "pending");
  async function save() {
    if (!v.outcome && !changed) {
      setError("เลือกผลการติดต่อก่อนบันทึก");
      return;
    }
    if (needsNext && !changed && !v.review && partialDate) {
      setError("เลือกทั้งวันและเวลา หรือล้างวันนัดเพื่อเก็บไว้ตามต่อ");
      return;
    }
    if (
      (changed || v.review || ["wrong", "declined"].includes(v.outcome)) &&
      !v.note.trim()
    ) {
      setError("ระบุข้อมูลที่ทีมรับช่วงต้องทราบ");
      return;
    }
    const result = await run(
      v.outcome === "retry" && !changed ? "call.defer" : "call.log",
      {
        ...v,
        event: i.event,
        person: m.id,
        noteOnly: changed,
        version: draft.saved ? v.version : i.version,
        next: needsNext && !v.review ? v.next : "",
      },
    );
    if (result) {
      draft.reset();
      if (!stillViewing.current) return;
      if (
        needsNext &&
        !changed &&
        !v.next &&
        !v.review &&
        q.filter &&
        !["due", "late"].includes(q.filter)
      ) {
        patch({ id: undefined, filter: "due", recordTab: undefined }, true);
      } else onNext();
    }
  }
  const profile = () => go({ view: "members", id: m.id });
  return (
    <div className="contact-page">
      <div className="contact-content">
        <div className="contact-title">
          <div className="row">
            <Avatar size={37} name={m.name} />
            <div>
              <div className="row">
                <h2>{m.name}</h2>
                <Badge value={i.rsvp}>
                  {answered ? label(i.rsvp) : "ยังไม่ตอบ"}
                </Badge>
              </div>
              <small>
                {[m.code || m.student, m.company].filter(Boolean).join(" · ")}
              </small>
            </div>
          </div>
          <div className="inline-actions">
            {i.status === "unscheduled" &&
              allowed &&
              !calling &&
              !draft.saved &&
              can("call.defer") && (
                <Button
                  kind="primary"
                  icon={CalendarClock}
                  disabled={busy}
                  onClick={schedule}
                >
                  ตั้งนัดติดตาม
                </Button>
              )}
            {m.contact && !m.contact.includes("@") && (allowed || calling) && (
              <Button
                kind={i.status === "unscheduled" && !calling ? "" : "primary"}
                icon={calling ? PhoneOff : Phone}
                disabled={busy}
                onClick={() =>
                  run(calling ? "call.end" : "call.begin", {
                    event: i.event,
                    person: m.id,
                    version: i.version,
                  })
                }
              >
                {calling ? "จบสายจำลอง" : "จำลองโทร " + m.contact}
              </Button>
            )}
            {can("call.message") && allowed && (
              <IconButton
                icon={MessageCircle}
                title="ส่งข้อความเรื่องนัดนี้"
                onClick={() =>
                  simple(
                    "call.message",
                    {
                      title: "ส่งข้อความถึง " + m.name,
                      note: byId(d.meetings, i.event)?.title,
                      fields: [
                        {
                          key: "text",
                          label: "ข้อความที่ส่งพร้อมชื่อนัด",
                          type: "textarea",
                          max: 1200,
                        },
                      ],
                      submit: "ส่งข้อความ",
                    },
                    { person: m.id, event: i.event },
                  )
                }
              />
            )}
            {chat && (
              <Button icon={MessageCircle} onClick={() => setTab("chat")}>
                แชตกับสมาชิก
              </Button>
            )}
            <Actions
              items={[
                d.context.pages.includes("members") && {
                  label: "เปิดข้อมูลสมาชิก",
                  icon: UserRound,
                  run: profile,
                },
                assignable &&
                  pending && {
                    label: "มอบหมายงานโทร",
                    icon: UserRoundCog,
                    run: () => callAssign([i], () => {}),
                  },
                can("case.create") && {
                  label: "เปิดเคสบริการ",
                  icon: Headset,
                  run: () => createCase(m.id),
                },
                can("need.create") && {
                  label: "บันทึกความต้องการ",
                  icon: ClipboardList,
                  run: () => need(m.id),
                },
              ]}
              trigger={
                <MantineActionIcon
                  className="iconbtn"
                  aria-label="ตัวเลือกเพิ่มเติม"
                >
                  <MoreHorizontal size={16} />
                </MantineActionIcon>
              }
            />
          </div>
        </div>
        <Tabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "call", label: "บันทึกผลติดต่อ", icon: Phone },
            chat && {
              id: "chat",
              label: "แชต",
              count: chat.unread,
              icon: MessageCircle,
            },
            {
              id: "history",
              label: "ประวัติ",
              icon: History,
              count: list.length,
            },
            d.context.pages.includes("cases") && {
              id: "cases",
              label: "เคสบริการ",
              icon: Headset,
              count: d.cases.filter((t) => t.person === m.id).length,
            },
          ]}
        />
        {tab === "chat" && chat ? (
          <Discussion
            embedded={!chat.restricted}
            thread={chat}
            key={chat.id}
            followUp={
              followUp ? { event: i.event, version: i.version } : undefined
            }
          />
        ) : (
          <div className="scroll-page">
            <div className="call-form">
              <div className="inline-detail">
                {label(m.language)} · {m.hours} (ไทย)
                {m.assigned
                  ? " · RM " + m.assigned
                  : d.cohort.operationsOwner
                    ? " · Root ดูแลอยู่"
                    : ""}
                {allowed && m.contact && <div>ช่องทางติดต่อ · {m.contact}</div>}
              </div>
              {tab === "call" && (
                <>
                  {calling && (
                    <div className="inline-warning">
                      <Phone size={15} />
                      กำลังจำลองการโทร · จองงานถึง {time(i.working?.until)} น. ·
                      ไม่มีการโทรออกจริง
                    </div>
                  )}
                  {last && (
                    <div className="last-contact">
                      <div className="section-head">
                        <h3>ติดต่อล่าสุด</h3>
                        <small>
                          {last.by} · {when(last.at)}
                        </small>
                      </div>
                      <p>{last.text}</p>
                    </div>
                  )}
                  {i.delivery === "failed" && (
                    <div className="inline-warning">
                      <AlertCircle size={16} />
                      ส่งคำเชิญไม่ถึง ตรวจช่องทางก่อนติดต่อ
                    </div>
                  )}
                  {changed && (
                    <div className="inline-warning">
                      <AlertCircle size={16} />
                      ข้อมูลเปลี่ยนแล้ว คำตอบล่าสุดคือ{" "}
                      {answered ? label(i.rsvp) : "ยังไม่ตอบ"}{" "}
                      ร่างเดิมจะเก็บเป็นประวัติเท่านั้น
                    </div>
                  )}
                  {occupied && (
                    <div className="inline-warning">
                      กำลังติดตามโดย {i.working?.by} ถึง {time(i.working?.until)}{" "}
                      น. <Button onClick={onNext}>คนถัดไป</Button>
                    </div>
                  )}
                  {!occupied && !allowed && !changed && (
                    <Empty
                      title={unavailableReason()}
                      hint={
                        answered
                          ? "ไม่ต้องโทรตามซ้ำ คำตอบนี้ยังไม่ใช่การเช็กชื่อ"
                          : undefined
                      }
                      action={
                        activeEvent &&
                        !answered &&
                        !i.attendance &&
                        can("contact.resume") &&
                        m.paused ? (
                          <Button
                            onClick={() =>
                              simple(
                                "contact.resume",
                                {
                                  title: "กลับมาติดต่อ " + m.name,
                                  fields: [
                                    {
                                      key: "reason",
                                      label: "อ้างอิงการอนุญาต",
                                      type: "textarea",
                                    },
                                    {
                                      key: "confirmed",
                                      label: "สมาชิกแจ้งว่าให้ติดต่อได้อีกครั้งแล้ว",
                                      type: "check",
                                    },
                                  ],
                                  submit: "ส่งให้ตรวจคิว",
                                },
                                { person: m.id },
                              )
                            }
                          >
                            พิจารณาเปิดการติดต่อ
                          </Button>
                        ) : assignable && pending && !i.owner ? (
                          <Button
                            kind={assigning ? "primary" : undefined}
                            onClick={() =>
                              callAssign([i], () => {
                                if (assigning && stillViewing.current) onNext();
                              })
                            }
                          >
                            มอบหมายการโทร
                          </Button>
                        ) : (
                          <Button
                            onClick={() =>
                              go({
                                view: "queue",
                                event: i.event,
                                filter: "due",
                              })
                            }
                          >
                            กลับคิวติดตาม
                          </Button>
                        )
                      }
                    />
                  )}
                  {(allowed || changed) && (
                    <>
                      {!changed && (
                        <>
                          <Fieldset unstyled legend={<> ผลการติดต่อ </>}>
                            <div className="choice-row">
                              {(
                                [
                                  ["reached", "รับสาย", Phone],
                                  ["unavailable", "ไม่รับสาย", PhoneOff],
                                  ["retry", "ขอให้โทรกลับ", CalendarClock],
                                  [
                                    "chat",
                                    "สมาชิกตอบทางข้อความแล้ว",
                                    MessageCircle,
                                  ],
                                ] as const
                              ).map(([id, name, Icon]) => (
                                <MantineButton
                                  variant="default"
                                  key={id}
                                  type="button"
                                  aria-pressed={v.outcome === id}
                                  onClick={() =>
                                    update({
                                      outcome: id,
                                      next: "",
                                      rsvp: "pending",
                                      review: false,
                                    })
                                  }
                                >
                                  <Icon size={15} />
                                  {name}
                                </MantineButton>
                              ))}
                              <Actions
                                items={[
                                  {
                                    label: "เบอร์ไม่ถูกต้อง",
                                    run: () =>
                                      update({
                                        outcome: "wrong",
                                        review: true,
                                        rsvp: "pending",
                                        next: "",
                                      }),
                                  },
                                  {
                                    label: "ขอหยุดติดต่อ",
                                    run: () =>
                                      update({
                                        outcome: "declined",
                                        rsvp: "pending",
                                        next: "",
                                        review: false,
                                      }),
                                  },
                                ]}
                                trigger={
                                  <MantineButton
                                    variant="default"
                                    aria-pressed={[
                                      "wrong",
                                      "declined",
                                    ].includes(v.outcome)}
                                  >
                                    {v.outcome === "wrong"
                                      ? "เบอร์ผิด"
                                      : v.outcome === "declined"
                                        ? "งดติดต่อ"
                                        : "อื่น ๆ"}
                                    <ChevronDown size={14} />
                                  </MantineButton>
                                }
                              />
                            </div>
                          </Fieldset>
                          {answeredCall && (
                            <Fieldset unstyled legend={<> คำตอบเข้าร่วม </>}>
                              <div className="choice-row">
                                {[
                                  ["yes", "เข้าร่วม"],
                                  ["no", "ไม่เข้าร่วม"],
                                  ["pending", "ยังไม่ตัดสินใจ"],
                                ].map(([id, name]) => (
                                  <MantineButton
                                    variant="default"
                                    key={id}
                                    aria-pressed={v.rsvp === id}
                                    onClick={() =>
                                      update({ rsvp: id, review: false })
                                    }
                                  >
                                    {name}
                                  </MantineButton>
                                ))}
                              </div>
                            </Fieldset>
                          )}
                          {needsNext && (
                            <div className="retry-row">
                              <AdminDate
                                key={v.outcome}
                                withTime
                                label="นัดติดตาม (ถ้ามี · เวลาไทย)"
                                description={
                                  v.review
                                    ? undefined
                                    : "เว้นว่างเพื่อเก็บไว้ในคิวยังไม่ได้นัด"
                                }
                                min={dateInput(future(0))}
                                max={
                                  meeting
                                    ? dateInput(
                                        new Date(
                                          Date.parse(meeting.starts) - 60000,
                                        ).toISOString(),
                                      )
                                    : undefined
                                }
                                value={dateInput(v.next)}
                                disabled={v.review}
                                onPartialChange={setPartialDate}
                                onChange={(nextValue) =>
                                  update({ next: fromInput(nextValue) })
                                }
                              />
                              <Checkbox
                                checked={v.review}
                                label="ให้หัวหน้าตรวจ"
                                onChange={(e) =>
                                  update({ review: e.target.checked })
                                }
                              />
                            </div>
                          )}
                        </>
                      )}
                      <Textarea
                        className="notes-field"
                        label="บันทึกภายใน"
                        rows={4}
                        maxLength={2000}
                        placeholder="สรุปสิ่งที่คุย สิ่งที่รับปาก และเรื่องที่ต้องทำต่อ…"
                        value={v.note}
                        onChange={(e) => update({ note: e.target.value })}
                      />
                      <div className="row">
                        <small>สมาชิกและ BD ไม่เห็นข้อความนี้</small>
                        <div className="space" />
                        {draft.saved && (
                          <MantineAnchor
                            component="button"
                            type="button"
                            className="text-link"
                            onClick={() => {
                              draft.reset();
                              onDraft();
                            }}
                          >
                            ล้างร่าง
                          </MantineAnchor>
                        )}
                      </div>
                      {error && (
                        <div className="error" role="alert">
                          {error}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
              {tab === "history" && <Activity items={list} />}
              {tab === "cases" && (
                <>
                  <div className="section-head">
                    <h2>เคสของ {m.name}</h2>
                    {can("case.create") && (
                      <Button onClick={() => createCase(m.id)}>
                        เปิดเคสใหม่
                      </Button>
                    )}
                  </div>
                  {d.cases
                    .filter((t) => t.person === m.id)
                    .map((t) => (
                      <UnstyledButton
                        className="line-row"
                        key={t.id}
                        onClick={() => go({ view: "cases", id: t.id })}
                      >
                        <span>{t.subject}</span>
                        <Badge value={t.state} />
                      </UnstyledButton>
                    ))}
                  {!d.cases.some((t) => t.person === m.id) && (
                    <Empty title="ยังไม่มีเคสในความรับผิดชอบ" />
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {tab === "call" && (allowed || changed) && (
          <div className="contact-actions">
            <small>
              {draft.saved
                ? "เก็บร่างในแท็บนี้แล้ว"
                : nextName !== "—"
                  ? "ถัดไป · " + nextName
                  : ""}
            </small>
            <div className="space" />
            {nextName !== "—" && <Button onClick={onNext}>ข้ามไปก่อน</Button>}
            <Button kind="primary" disabled={busy} onClick={save}>
              {changed
                ? "เก็บเฉพาะบันทึก"
                : nextName === "—"
                  ? "บันทึกผล"
                  : "บันทึกและไปคนถัดไป"}
              <ArrowRight size={14} />
            </Button>
          </div>
        )}
      </div>
      <aside className="inspector contact-aside">
        <section>
          <h3>รายละเอียดการติดต่อ</h3>
          <DetailLine name="ภาษา" value={label(m.language)} />
          <DetailLine name="เวลาไทย" value={m.hours} />
          <DetailLine
            name="ช่องทาง"
            value={m.preferred || (allowed ? m.contact : "")}
          />
          <DetailLine
            name="ผู้ดูแล"
            value={m.assigned || (d.cohort.operationsOwner ? "Root ดูแลอยู่" : "")}
          />
          <DetailLine name="ผู้รับงาน" value={i.assigned} />
        </section>
        <section>
          <h3>{byId(d.meetings, i.event)?.title}</h3>
          <p className="muted">
            {dateTime(byId(d.meetings, i.event)?.starts)} น.
          </p>
          <p>{byId(d.meetings, i.event)?.venue}</p>
          <DetailLine name="คำเชิญใน Portal" value={deliveryStatus(i)} />
          {i.outreach?.reminder && (
            <DetailLine
              name={i.outreach.reminder.read ? "อ่านคำเตือนแล้ว" : "ส่งคำเตือนแล้ว"}
              value={dateTime(i.outreach.reminder.at)}
            />
          )}
          {i.outreach?.scheduled &&
            i.rsvp === "pending" &&
            !i.outreach.chat &&
            !i.outreach.reminder &&
            !i.last && (
              <DetailLine
                name="ตั้งเวลาเตือน"
                value={dateTime(i.outreach.scheduled)}
              />
            )}
          {i.outreach?.chat && (
            <DetailLine
              name="ทักแชตเรื่องนัดนี้"
              value={i.outreach.chat.by + " · " + dateTime(i.outreach.chat.at)}
            />
          )}
          <DetailLine name="บันทึกผลติดต่อ" value={i.attempts + " ครั้ง"} />
          {i.attempts > 0 && (
            <DetailLine
              name="ผลล่าสุด"
              value={[loggedContact(i), i.outreach?.loggedBy]
                .filter(Boolean)
                .join(" · ")}
            />
          )}
        </section>
        <section>
          {can("case.create") && (
            <Button kind="flat" icon={Headset} onClick={() => createCase(m.id)}>
              เปิดเคสบริการ
            </Button>
          )}
          {can("need.create") && (
            <Button kind="flat" icon={ClipboardList} onClick={() => need(m.id)}>
              บันทึกความต้องการ
            </Button>
          )}
        </section>
      </aside>
    </div>
  );
}
