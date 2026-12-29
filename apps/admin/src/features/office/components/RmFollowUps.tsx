import {
  CalendarDays,
  ChevronRight,
  ClipboardList,
  MessageCircle,
  Phone,
} from "lucide-react";
import type { RmFollowUpGroup } from "@c2t/types/office-work";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { day, time, useOffice } from "../lib/context";
import { outsideHours } from "../lib/tasks";
import { workDate } from "../lib/workCalendar";
import { Avatar, Button } from "./Controls";
import "./rm-followups.css";

function when(iso: string, now: string) {
  const today = workDate(now);
  const tomorrow = workDate(new Date(Date.parse(now) + 86400000).toISOString());
  const date = workDate(iso);
  const label = date === today ? "วันนี้" : date === tomorrow ? "พรุ่งนี้" : day(iso);
  return label + " " + time(iso) + " น.";
}

export function RmFollowUps({ groups }: { groups: RmFollowUpGroup[] }) {
  const { d, go, q, patch } = useOffice();
  const group = groups.find((g) => g.meeting.id === q.event) ?? groups[0];
  if (!group)
    return <p className="rm-clear">ยังไม่มีสมาชิกที่ต้องตามยืนยันเข้าร่วมตอนนี้</p>;

  const { meeting, people } = group;
  const queue = {
    view: "queue",
    event: meeting.id,
    filter: "due",
    from: "work",
  } as const;
  const callbacks = people.filter((p) => p.invite.attempts > 0).length;
  const replyClosed =
    meeting.replyBy && Date.parse(meeting.replyBy) <= Date.parse(d.now);
  return (
    <section className="rm-followups" aria-label="ติดตามการตอบรับ">
      <div className="rm-overview">
        <div className="rm-goal">
          <h3>
            {meeting.type === "class" ? "ตามยืนยันมาเรียน" : "ตามยืนยันเข้าร่วมกิจกรรม"}{" "}
            {people.length} คน
          </h3>
          <Button kind="primary" onClick={() => go(queue)}>
            ดูคิวทั้งหมด <ChevronRight size={15} aria-hidden />
          </Button>
        </div>
        <div className="rm-meeting">
          {groups.length > 1 ? (
            <AdminSelect
              aria-label="เลือกนัดที่ต้องติดตาม"
              value={meeting.id}
              leftSection={<CalendarDays size={16} aria-hidden />}
              onChange={(event) => patch({ event }, true)}
              data={groups.map(({ meeting: m, people: rows }) => ({
                value: m.id,
                label:
                  m.title +
                  " · " +
                  day(m.starts) +
                  " " +
                  time(m.starts) +
                  " · " +
                  rows.length +
                  " คน",
              }))}
            />
          ) : (
            <strong>
              <CalendarDays size={16} aria-hidden /> {meeting.title}
            </strong>
          )}
          <span>เริ่ม{when(meeting.starts, d.now)}</span>
        </div>
        <div className="rm-summary">
          {meeting.replyBy && (
            <span>
              {replyClosed
                ? "ปิดรับทางระบบแล้ว · บันทึกคำตอบให้สมาชิกได้"
                : "ตอบรับภายใน" + when(meeting.replyBy, d.now)}
            </span>
          )}
          {callbacks > 0 && <strong>นัดติดต่อซ้ำ {callbacks} คน</strong>}
        </div>
      </div>
      {people.slice(0, 3).map(({ invite: i, person, threadId }) => {
        const callable = person.contact && !person.contact.includes("@");
        const target = { ...queue, id: i.id };
        const outside = outsideHours(person.hours, d.now);
        return (
          <div className="rm-contact" key={i.id}>
            <Avatar name={person.name} size={32} />
            <div className="rm-who">
              <strong>{person.name}</strong>
              <small>
                {i.working?.mine
                  ? "กำลังโทร"
                  : i.attempts
                    ? "เลยนัดโทรกลับ " + when(i.due, d.now)
                    : i.delivery === "failed"
                      ? "คำเชิญส่งไม่ถึง"
                      : "ยังไม่ตอบรับ"}
                {person.hours && (
                  <span className={outside ? "rm-outside" : undefined}>
                    {" "}
                    ·{" "}
                    {outside
                      ? "นอกช่วงที่สะดวก (" + person.hours + ")"
                      : "สะดวก " + person.hours}
                  </span>
                )}
              </small>
            </div>
            <div className="rm-actions">
              <Button
                icon={callable ? Phone : ClipboardList}
                onClick={() => go(target)}
                aria-label={(callable ? "เปิดคิวโทร " : "บันทึกผล ") + person.name}
              >
                {callable ? "เปิดคิวโทร" : "บันทึกผล"}
              </Button>
              {threadId && (
                <Button
                  icon={MessageCircle}
                  onClick={() => go({ ...target, recordTab: "chat" })}
                  aria-label={"แชตกับ " + person.name}
                >
                  แชต
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
