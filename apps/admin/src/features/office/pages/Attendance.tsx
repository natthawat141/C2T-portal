import { AttendanceCode } from "../components/AttendanceCode";
import { Check, DoorClosed, Play } from "lucide-react";
import type { Invite } from "@c2t/types/office";
import {
  useOffice,
  byId,
  day,
  time,
  label,
  picks,
  reason,
  firstEvent,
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
  const event = q.event ?? firstEvent(d);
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
            {closed && (
              <p>แก้หลังปิดรอบจะส่งให้ Director ทบทวนผลการเรียนและใบรับรอง</p>
            )}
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
  function setOpen() {
    simple(
      open ? "attendance.end" : "attendance.open",
      {
        title: open ? "ปิดรอบเช็กชื่อ" : closed ? "เปิดเช็กชื่ออีกครั้ง" : "เปิดรอบเช็กชื่อ",
        note:
          meeting!.title +
          " · " +
          day(meeting!.starts) +
          " · ยังไม่เช็ก " +
          items.filter((i) => !i.attendance).length +
          " คน" +
          (open ? "\nคนที่ยังไม่เช็กจะคงสถานะเดิมไว้" : ""),
        fields: closed ? [reason] : [],
        submit: open ? "ปิดรอบ" : "เปิดรอบ",
      },
      { event },
    );
  }
  const editable = can("attendance.mark") && (open || closed);
  return (
    <>
      <Header>
        <EventPick />
        <AttendanceCode key={meeting.id} meeting={meeting} />
        {!meeting.mirror && can("attendance.open") ? (
          <Button
            icon={open ? DoorClosed : Play}
            kind="primary"
            onClick={setOpen}
          >
            {open ? "ปิดรอบ" : closed ? "เปิดอีกครั้ง" : "เปิดเช็กชื่อ"}
          </Button>
        ) : (
          <Badge value={meeting.checkin} />
        )}
      </Header>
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
