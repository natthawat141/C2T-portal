import { UnstyledButton } from "@mantine/core";
import { PaperRoster, ReconcileRoster } from "../components/PaperRoster";
import { EventNavigation } from "../components/EventNavigation";
import { AttendanceCode } from "../components/AttendanceCode";
import { Check, DoorClosed, Play } from "lucide-react";
import type { Invite } from "@c2t/types/office";
import {
  useOffice,
  byId,
  dateTime,
  time,
  label,
  picks,
  reason,
  fullDate,
} from "../lib/context";
import { personName, useActions } from "../lib/work";
import { List } from "../components/List";
import {
  Button,
  Name,
  Header,
  EventPick,
  Empty,
  Badge,
  Tabs,
  PeopleList,
  Pick,
} from "../components/Controls";

export function Attendance() {
  const { q, d, patch, can, run } = useOffice();
  const { simple } = useActions();
  const event = q.event || "";
  const meeting = byId(d.meetings, event);
  const order = new Map(d.people.map((person, i) => [person.id, i]));
  const items = d.invites
    .filter((x) => x.event === event)
    .sort((l, r) => (order.get(l.person) ?? 0) - (order.get(r.person) ?? 0));
  const filters = ["missing", "present", "late", "absent", "excused"].map(
    (id) => ({
      id,
      name: id === "missing" ? "ยังไม่เช็ก" : label(id),
      match: (r: Invite) =>
        id === "missing" ? !r.attendance : r.attendance === id,
    }),
  );
  if (!q.event) return <AttendanceSessions />;
  if (!meeting || !["published", "done"].includes(meeting.state))
    return (
      <>
        <Header>
          <EventPick />
        </Header>
        <Empty title="เลือกกิจกรรมที่ประกาศแล้ว" />
      </>
    );
  const open = meeting.checkin === "open",
    closed = meeting.checkin === "closed";
  const change = (rows: Invite[], status: string, done?: () => void) => {
    if (!rows.length) return;
    if (rows.length === 1 && !closed && !rows[0].attendance) {
      void run("attendance.mark", {
        event,
        ids: [rows[0].person],
        status,
      }).then((r) => {
        if (r) done?.();
      });
      return;
    }
    const evidence =
      closed || rows.some((r) => r.attendance && r.attendance !== status);
    simple(
      "attendance.mark",
      {
        title: "บันทึก “" + label(status) + "” " + rows.length + " คน",
        note: (
          <>
            <p>{meeting.title}</p>
            {closed && <p>แก้หลังปิดรอบต้องให้ผู้มีสิทธิ์คนอื่นทบทวนผลการเรียนและใบรับรอง</p>}
            <PeopleList
              names={rows.map(
                (r) =>
                  personName(d, r.person) +
                  " · " +
                  (r.attendance ? label(r.attendance) : "ยังไม่เช็ก"),
              )}
            />
          </>
        ),
        fields: evidence ? [{ ...reason, label: "เหตุผลและหลักฐานการแก้ไข" }] : [],
        submit: "ยืนยันผล",
      },
      { event, ids: rows.map((r) => r.person), status },
      done,
    );
  };
  const proposal = d.assistantDrafts.find(
    (r) => r.kind === "attendance" && r.event === event,
  );
  function setOpen() {
    const missing = items.filter((i) => !i.attendance);
    const reviewMissing =
      open && !proposal && can("attendance.mark") && missing.length > 0;
    simple(
      proposal ? "draft.approve" : open ? "attendance.end" : "attendance.open",
      {
        title: open ? "ปิดรอบเช็กชื่อ" : closed ? "เปิดเช็กชื่ออีกครั้ง" : "เปิดรอบเช็กชื่อ",
        note: reviewMissing ? (
          <>
            <p>
              {meeting!.title} · {dateTime(meeting!.starts)}
            </p>
            <p>ยังไม่เช็ก {missing.length} คน ตรวจรายชื่อก่อนปิดรอบ</p>
            <PeopleList
              names={missing.map((row) => personName(d, row.person))}
            />
            <p>ถ้ายังไม่แน่ใจ ให้เว้นไว้ การแก้หลังปิดรอบต้องให้ผู้มีสิทธิ์คนอื่นทบทวน</p>
          </>
        ) : (
          (proposal
            ? "ร่างโดย " + proposal.by + " · ผู้ได้รับเชิญ " + items.length + " คน\n"
            : "") +
          meeting!.title +
          " · " +
          dateTime(meeting!.starts) +
          " น. · " +
          meeting!.venue +
          " · ยังไม่เช็ก " +
          items.filter((i) => !i.attendance).length +
          " คน" +
          (open ? "\nคนที่ยังไม่เช็กจะคงสถานะเดิมไว้" : "")
        ),
        fields: closed
          ? [reason]
          : reviewMissing
            ? [
                {
                  type: "check",
                  key: "markMissing",
                  optional: true,
                  label:
                    "ตรวจแล้วว่าขาดเรียนทั้ง " +
                    missing.length +
                    " คน ให้บันทึกขาดก่อนปิดรอบ",
                },
              ]
            : [],
        submit: proposal ? "อนุมัติและเปิดรอบ" : open ? "ปิดรอบ" : "เปิดรอบ",
      },
      proposal
        ? {
            kind: "attendance",
            id: proposal.id,
            revision: proposal.revision,
            confirm: true,
          }
        : reviewMissing
          ? { event, absentIds: missing.map((i) => i.person) }
          : { event },
    );
  }
  const editable =
    can("attendance.mark") && (open || closed) && d.cohort.state !== "alumni";
  return (
    <>
      <Header back={{ view: "attendance" }} title={meeting.title}>
        <EventPick />
        <PaperRoster
          key={meeting.id + "-paper"}
          meeting={meeting}
          items={items}
        />
        <AttendanceCode key={meeting.id} meeting={meeting} />
        {!meeting.mirror &&
        can("attendance.open") &&
        d.cohort.state !== "alumni" ? (
          <Button
            icon={open ? DoorClosed : Play}
            kind="primary"
            onClick={setOpen}
          >
            {proposal
              ? "ตรวจร่างเช็กชื่อ"
              : open
                ? "ปิดรอบ"
                : closed
                  ? "เปิดอีกครั้ง"
                  : "เปิดเช็กชื่อ"}
          </Button>
        ) : (
          <Badge value={meeting.checkin} />
        )}
      </Header>
      <EventNavigation event={event} />
      <ReconcileRoster meeting={meeting} items={items} />
      <Tabs
        active={q.filter ?? "all"}
        tabs={[
          { id: "all", label: "รายชื่อ", count: items.length },
          ...filters.map((x) => ({
            id: x.id,
            label: x.name,
            count: items.filter(x.match).length,
          })),
        ]}
        onChange={(filter) => patch({ filter })}
      />
      <List<Invite>
        key={event}
        rows={items}
        filters={filters}
        placeholder="ค้นหาชื่อหรือรหัสผู้เรียน"
        columns={[
          {
            id: "name",
            name: "ชื่อสมาชิก",
            width: 192,
            value: (r) => personName(d, r.person),
            cell: (r) => <Name value={personName(d, r.person)} />,
          },
          {
            id: "code",
            name: "รหัสผู้เรียน",
            width: 125,
            value: (r) => byId(d.people, r.person)?.student ?? "",
            cell: (r) => byId(d.people, r.person)?.student,
          },
          {
            id: "group",
            name: "กลุ่ม",
            width: 105,
            value: (r) =>
              byId(d.teams, byId(d.people, r.person)?.liveGroup)?.name ?? "",
            cell: (r) =>
              byId(d.teams, byId(d.people, r.person)?.liveGroup)?.name ?? "—",
          },
          {
            id: "answer",
            name: "ตอบรับ",
            width: 110,
            value: (r) => r.rsvp,
            cell: (r) => (
              <Badge value={r.rsvp}>
                {r.rsvp === "pending" ? "ยังไม่ตอบ" : label(r.rsvp)}
              </Badge>
            ),
          },
          {
            id: "att",
            name: "เข้าเรียนจริง",
            width: 115,
            value: (r) => r.attendance,
            cell: (r) => (
              <div>
                <Badge value={r.attendance}>
                  {r.attendance ? label(r.attendance) : "ยังไม่เช็ก"}
                </Badge>
                {r.checkedAt && (
                  <small className="check-detail">
                    {time(r.checkedAt)} · {r.checkedVia}
                  </small>
                )}
              </div>
            ),
          },
          ...(editable
            ? [
                {
                  id: "work",
                  name: open ? "บันทึกหน้างาน" : "ขอแก้รายการ",
                  width: 212,
                  cell: (r: Invite) => (
                    <div className="row">
                      {open && !r.attendance && (
                        <Button
                          icon={Check}
                          onClick={() => change([r], "present")}
                        >
                          มาเรียน
                        </Button>
                      )}
                      <Pick
                        width={104}
                        label={
                          closed ? "แก้ไข" : r.attendance ? "เปลี่ยน" : "อื่น ๆ"
                        }
                        value=""
                        options={picks(
                          ["present", "late", "absent", "excused"].filter(
                            (k) => k !== r.attendance,
                          ),
                        )}
                        onChange={(k) => change([r], k)}
                      />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
        bulk={
          editable
            ? (rows, clear) => (
                <>
                  {["present", "late", "absent", "excused"].map((s) => (
                    <Button key={s} onClick={() => change(rows, s, clear)}>
                      {label(s)}
                    </Button>
                  ))}
                </>
              )
            : undefined
        }
        empty="ไม่มีรายชื่อรับเชิญสำหรับรอบนี้"
      />
    </>
  );
}
function AttendanceSessions() {
  const { d, go, can } = useOffice();
  const localDay = (s: string) =>
    new Date(Date.parse(s) + 25200000).toISOString().slice(0, 10);
  const rank = (e: (typeof d.meetings)[number]) =>
    e.checkin === "open"
      ? 0
      : e.checkin === "closed"
        ? 3
        : localDay(e.starts) === localDay(d.now)
          ? 1
          : 2;
  const list = d.meetings
    .filter((e) => ["published", "done"].includes(e.state))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (rank(a) === 3 ? -1 : 1) * a.starts.localeCompare(b.starts),
    );
  return (
    <>
      <Header title="เช็กชื่อ">
        {can("event.save") && (
          <Button onClick={() => go({ view: "schedule" })}>ตารางกิจกรรม</Button>
        )}
      </Header>
      <div className="scroll-page op-pad">
        {!list.length && (
          <Empty
            title="ยังไม่มีกิจกรรมที่ประกาศ"
            hint="เมื่อประกาศกิจกรรมของรุ่นนี้แล้ว จะเปิดเช็กชื่อจากที่นี่ได้"
          />
        )}
        {["กำลังเช็กชื่อ", "วันนี้", "รอเปิดรอบ", "ปิดรอบแล้ว"].map((name, n) => {
          const events = list.filter((e) => rank(e) === n);
          return events.length ? (
            <section className="op-session" key={name}>
              <h2>
                {name} <small>{events.length}</small>
              </h2>
              <div className="op-cards">
                {events.map((e) => {
                  const rows = d.invites.filter((i) => i.event === e.id);
                  const count = rows.filter((i) =>
                    ["present", "late"].includes(i.attendance),
                  ).length;
                  const missing = rows.filter((i) => !i.attendance).length;
                  return (
                    <UnstyledButton
                      key={e.id}
                      onClick={() => go({ view: "attendance", event: e.id })}
                    >
                      <div className="op-card-line">
                        <span>
                          {fullDate(e.starts)} · {time(e.starts)}
                        </span>
                        <Badge
                          value={
                            n === 0 ? "active" : n === 3 ? "done" : "pending"
                          }
                        >
                          {n === 0 ? "เปิดอยู่" : n === 3 ? "ปิดแล้ว" : "ยังไม่เปิด"}
                        </Badge>
                      </div>
                      <strong>{e.title}</strong>
                      <span>{e.venue}</span>
                      <small>
                        รุ่น {d.cohort.number} ·{" "}
                        {e.organizer ||
                          byId(d.staff, d.cohort.coordinator)?.name ||
                          "ทีมหลักสูตร"}
                      </small>
                      <div className="op-card-line">
                        <span>
                          มาแล้ว{" "}
                          <b>
                            {count}/{rows.length}
                          </b>
                        </span>
                        <span
                          className={
                            n === 3 && missing ? "op-alert" : "op-link"
                          }
                        >
                          {n === 3 && missing
                            ? "รอตรวจ " + missing
                            : n === 3
                              ? "ดูผล"
                              : n === 0
                                ? "เข้ารอบ"
                                : "ดูรายชื่อ"}{" "}
                          →
                        </span>
                      </div>
                    </UnstyledButton>
                  );
                })}
              </div>
            </section>
          ) : null;
        })}
      </div>
    </>
  );
}
