import { EventNavigation } from "../components/EventNavigation";
import { GradeHome, GradeTabs } from "./Gradebook";
import { Settings2 } from "lucide-react";
import type { Mark, Review } from "@c2t/types/office";
import {
  useOffice,
  byId,
  dateTime,
  reason,
  label,
  firstEvent,
  type Field,
} from "../lib/context";
import { useActions, personName } from "../lib/work";
import { List } from "../components/List";
import {
  Badge,
  Button,
  Header,
  Name,
  Empty,
  EventPick,
  PeopleList,
  DetailLine,
} from "../components/Controls";

type Row = {
  id: string;
  name: string;
  score?: Mark;
  status: string;
  participated?: string;
  attendance?: string;
  certified?: boolean;
};
export function Scores() {
  const { q, d } = useOffice();
  if (
    d.gradebook &&
    !["team", "individual"].includes(
      q.tab || (q.event ? "individual" : "matrix"),
    )
  )
    return <GradeHome sheet={d.gradebook} />;
  return <ByEvent />;
}
function ByEvent() {
  const { d, q, patch, can, edit, run } = useOffice();
  const { simple } = useActions();
  const judge = d.context.role === "E",
    group = judge || q.tab === "team";
  const id =
    q.event ??
    (judge
      ? d.context.task
      : d.meetings.filter((x) => x.state === "done").at(-1)?.id) ??
    firstEvent(d);
  const meeting = byId(d.meetings, id);
  const marks = d.marks.filter((m) => m.event === id);
  const survey = d.surveys.filter(
    (s) =>
      (s.event === id && !s.confidential && s.publishedAt) ||
      (s.event === id && s.legacy && s.status !== "draft"),
  );
  const detail = (person: string) =>
    d.gradebook?.transcripts.find((t) => t.person === person);
  const proof = (person: string) =>
    detail(person)?.lessons.find((l) => l.event === id);
  const enabled =
    !!d.gradebook?.programme.find((r) => r.event === id)?.weight &&
    meeting?.checkin === "closed";
  const teams: Row[] = d.teams
    .filter((g) => g.published > 0)
    .map((g) => {
      const score = marks.find((m) => m.group === g.id);
      return { id: g.id, name: g.name, score, status: score?.state ?? "none" };
    });
  const people: Row[] = d.invites
    .filter((x) => x.event === id)
    .map((i) => {
      const score = marks.find((s) => s.person === i.person);
      return {
        id: i.person,
        name: personName(d, i.person),
        status: score?.state ?? "none",
        score,
        attendance: i.attendance,
        participated: survey.length
          ? survey.filter((s) =>
              s.answers.some((ans) => ans.person === i.person),
            ).length +
            " / " +
            survey.length +
            " · +" +
            (proof(i.person)?.evidence?.extra || 0)
          : "—",
        certified: byId(d.people, i.person)?.certified,
      };
    });
  const rows = group ? teams : people;
  const actions = group
    ? { submit: "team.save", publish: "team.release" }
    : { submit: "score.save", publish: "score.publish" };
  const policy = () =>
    patch({ tab: "policy", event: undefined, id: undefined });
  const numberField: Field = {
    key: "points",
    label: "คะแนนหลัก (0–100)",
    type: "number",
    min: 0,
    max: 100,
    half: !group,
  };
  function score(batch: Row[], clear?: () => void) {
    const first = batch[0];
    const single = batch.length === 1;
    const old = first.score;
    const required = batch.some((r) => r.score?.published !== undefined);
    const fields: Field[] = [numberField];
    if (!group && d.context.role !== "D")
      fields.push({
        key: "assessor",
        label: "ผู้บริหารที่ให้คะแนน",
        optional: d.context.role !== "P",
        max: 120,
      });
    if (!group)
      fields.push({
        key: "bonus",
        label: "จิตพิสัย (0–" + d.cohort.maxBonus + ")",
        type: "number",
        half: true,
        min: 0,
        max: d.cohort.maxBonus,
      });
    fields.push({
      ...reason,
      label: group ? "หลักฐานการให้คะแนน" : "เหตุผลเมื่อให้จิตพิสัยหรือแก้ผล",
      optional: !required && !group,
    });
    edit({
      title:
        (group ? "ส่งคะแนนกลุ่ม" : "บันทึกร่างคะแนน") +
        " · " +
        (single ? first.name : batch.length + " รายการ"),
      note: (
        <>
          <p>{meeting?.title}</p>
          {single && !group && (
            <>
              {proof(first.id)?.issue && <p>{proof(first.id)?.issue}</p>}
              <DetailLine
                name="คะแนนตามหลักฐาน"
                value={proof(first.id)?.evidence?.recommended}
              />
              <DetailLine name="เข้าเรียน" value={label(first.attendance)} />
              <DetailLine name="แบบสำรวจ" value={first.participated} />
            </>
          )}
          {!single && <p>ใช้คะแนนเดียวกันกับทุกคนที่เลือก ตรวจรายชื่อก่อนยืนยัน</p>}
        </>
      ),
      fields,
      initial: {
        points: single
          ? (old?.points ?? proof(first.id)?.evidence?.recommended ?? "")
          : "",
        bonus: single ? (old?.bonus ?? 0) : 0,
        reason: single ? (old?.reason ?? "") : "",
      },
      validate: (v) =>
        !group &&
        (Number(v.bonus) > 0 ||
          batch.some(
            (x) => Number(v.points) !== proof(x.id)?.evidence?.recommended,
          )) &&
        !String(v.reason ?? "").trim()
          ? "ระบุเหตุผลเมื่อให้จิตพิสัยหรือปรับจากหลักฐาน"
          : undefined,
      review: single
        ? undefined
        : (v) => (
            <>
              <h3>
                คะแนนรวม{" "}
                {Math.min(100, Number(v.points) + Number(v.bonus || 0))} คะแนน
              </h3>
              <PeopleList names={batch.map((r) => r.name)} />
            </>
          ),
      submit: group ? "ส่งให้ตรวจ" : "บันทึกร่าง",
      save: async (v) => {
        const result = await run(
          required && !group ? "score.revise" : actions.submit,
          {
            event: id,
            rows: batch.map((x) => ({
              [group ? "group" : "person"]: x.id,
              assessor: v.assessor,
              points: v.points,
              bonus: v.bonus ?? 0,
              reason: v.reason || "",
            })),
            reason: v.reason || "",
          },
        );
        if (result) clear?.();
        return result;
      },
    });
  }
  function release(batch: Row[], clear?: () => void) {
    simple(
      actions.publish,
      {
        title: "ประกาศผล " + batch.length + " รายการ",
        note: (
          <>
            <p>{meeting?.title} · สมาชิกจะได้รับแจ้งเตือนในระบบ</p>
            <PeopleList
              names={batch.map(
                (r) =>
                  r.name +
                  " · " +
                  Math.min(
                    100,
                    (r.score?.points ?? 0) + (r.score?.bonus ?? 0),
                  ) +
                  " คะแนน",
              )}
            />
          </>
        ),
        fields: group ? [reason] : [],
        submit: "ประกาศและแจ้งผล",
      },
      {
        event: id,
        rows: batch.map((r) => ({ [group ? "group" : "person"]: r.id })),
      },
      clear,
    );
  }
  const ready = (r: Row) =>
    group
      ? r.status === "submitted" && r.score?.by !== d.context.id
      : enabled &&
        r.status === "draft" &&
        !!proof(r.id)?.proposal &&
        !proof(r.id)?.issue;
  function certify(batch: Row[], clear?: () => void) {
    simple(
      "grade.certify",
      {
        title: "รับรองผลระดับรุ่น",
        note: (
          <>
            <p>
              ตรวจผลสะสมจากคะแนนหลักถ่วงน้ำหนักและคะแนนเสริมหลังใช้เพดาน เกณฑ์ขั้นต่ำ{" "}
              {d.cohort.threshold} คะแนน ผู้ที่ยังมีคำร้องค้างต้องตรวจให้จบก่อน
            </p>
            <PeopleList names={batch.map((m) => m.name)} />
          </>
        ),
        submit: "รับรองผลการเรียน",
      },
      { ids: batch.map((m) => m.id) },
      clear,
    );
  }
  const selected = rows.filter(ready);
  return (
    <>
      <Header>
        <EventPick past />
        {can("score.policy") && (
          <Button icon={Settings2} onClick={policy}>
            เกณฑ์
          </Button>
        )}
        {can(actions.publish) && !!selected.length && (
          <Button kind="primary" onClick={() => release(selected)}>
            ประกาศ {selected.length} รายการ
          </Button>
        )}
      </Header>
      {!judge && q.event && <EventNavigation event={q.event} />}
      {!judge && <GradeTabs />}
      {!group && meeting && (
        <div className="grade-caption">
          {meeting.checkin !== "closed"
            ? "คาบนี้ยังไม่ปิดเช็กชื่อ"
            : !d.gradebook?.programme.find((x) => x.event === id)?.weight
              ? "คาบนี้ไม่นับคะแนน เลือกน้ำหนักในเกณฑ์ก่อน"
              : "คะแนนหลักคิดตามการเข้าเรียน คะแนนแบบสำรวจคิดจากการส่งครบและใช้เพดานแยกจากจิตพิสัย"}
        </div>
      )}
      {group && (
        <div className="grade-caption">
          ผลประเมินผลงานประจำกิจกรรมจากกรรมการ แยกจากอันดับกลุ่มสะสมของรุ่น
        </div>
      )}
      {!meeting ? (
        <Empty title="ยังไม่มีกิจกรรมที่ให้คะแนนได้" />
      ) : (
        <List<Row>
          rows={rows}
          placeholder={group ? "ค้นหากลุ่ม" : "ค้นหาสมาชิก"}
          filters={[
            { id: "none", name: "ยังไม่มีคะแนน", match: (r) => !r.score },
            { id: "ready", name: "พร้อมประกาศ", match: ready },
            {
              id: "released",
              name: "ประกาศแล้ว",
              match: (r) => r.status === "released",
            },
          ]}
          columns={[
            {
              id: "name",
              name: group ? "กลุ่ม" : "ผู้เรียน",
              width: 180,
              cell: (r) => (group ? r.name : <Name value={r.name} />),
              value: (r) => r.name,
            },
            ...(!group
              ? [
                  {
                    id: "attendance",
                    name: "เข้าเรียน",
                    width: 99,
                    value: (r: Row) => r.attendance ?? "",
                    cell: (r: Row) => (
                      <Badge value={r.attendance || "waiting"}>
                        {r.attendance ? label(r.attendance) : "ยังไม่เช็ก"}
                      </Badge>
                    ),
                  },
                  {
                    id: "survey",
                    name: "แบบสำรวจ",
                    width: 105,
                    value: (r: Row) => r.participated || "",
                    cell: (r: Row) => r.participated,
                  },
                ]
              : []),
            {
              id: "points",
              name: "คะแนน",
              width: 78,
              value: (r) => r.score?.points ?? -1,
              cell: (r) => r.score?.points ?? "—",
            },
            ...(!group
              ? [
                  {
                    id: "bonus",
                    name: "จิตพิสัย",
                    width: 68,
                    value: (r: Row) => r.score?.bonus ?? 0,
                    cell: (r: Row) =>
                      r.score?.bonus ? "+" + r.score.bonus : "—",
                  },
                ]
              : []),
            {
              id: "released",
              name: "ผลที่เห็น",
              width: 82,
              value: (r) => r.score?.published ?? -1,
              cell: (r) => r.score?.published ?? "—",
            },
            {
              id: "status",
              name: "สถานะ",
              width: 125,
              value: (r) => r.status,
              cell: (r) => (
                <Badge value={r.status}>
                  {r.status === "none" ? "ยังไม่ให้คะแนน" : label(r.status)}
                </Badge>
              ),
            },
            {
              id: "reason",
              name: "เหตุผล",
              optional: true,
              value: (r) => r.score?.reason ?? "",
              cell: (r) => r.score?.reason || "—",
            },
            {
              id: "action",
              name: "จัดการ",
              right: true,
              width: 155,
              cell: (r) => (
                <div className="row">
                  <Button
                    disabled={!group && (!enabled || !proof(r.id)?.evidence)}
                    onClick={() => score([r])}
                  >
                    {r.score ? "แก้ไข" : "ให้คะแนน"}
                  </Button>
                  {can(actions.publish) && ready(r) && (
                    <Button kind="quiet" onClick={() => release([r])}>
                      ประกาศ
                    </Button>
                  )}
                  {!group &&
                    r.status === "released" &&
                    can("grade.certify") && (
                      <Button
                        disabled={r.certified || !!detail(r.id)?.hold.length}
                        kind="flat"
                        onClick={() => certify([r])}
                      >
                        {r.certified ? "รับรองแล้ว" : "รับรอง"}
                      </Button>
                    )}
                </div>
              ),
            },
          ]}
          onOpen={(r) =>
            group || (enabled && proof(r.id)?.evidence)
              ? score([r])
              : patch({ tab: "matrix", event: id, id: r.id })
          }
          bulk={(rs, clear) => (
            <>
              <Button
                disabled={
                  !group && (!enabled || rs.some((r) => !proof(r.id)?.evidence))
                }
                onClick={() => score(rs, clear)}
              >
                ให้คะแนนชุดนี้
              </Button>
              {!group && can("grade.certify") && (
                <Button
                  disabled={rs.some(
                    (r) => r.certified || !!detail(r.id)?.hold.length,
                  )}
                  onClick={() => certify(rs, clear)}
                >
                  รับรองผล
                </Button>
              )}
              {can(actions.publish) && (
                <Button
                  kind="primary"
                  disabled={!rs.every(ready)}
                  onClick={() => release(rs, clear)}
                >
                  ประกาศที่เลือก
                </Button>
              )}
            </>
          )}
          empty={group ? "ยังไม่ประกาศกลุ่ม" : "ยังไม่มีรายชื่อสำหรับกิจกรรมนี้"}
        />
      )}
    </>
  );
}
export function Reviews() {
  const { d, q, patch, can, go } = useOffice();
  const { simple } = useActions();
  const r = byId(d.reviews, q.id);
  if (r) {
    const decide = (status: string) =>
      simple(
        "review.decide",
        {
          title: status === "approved" ? "รับคำร้องและแจ้งผล" : "ยืนยันผลเดิม",
          fields: [
            {
              key: "decision",
              label: "คำชี้แจงที่ส่งให้สมาชิก",
              type: "textarea",
              max: 700,
            },
          ],
          submit: "ยืนยันแจ้งผล",
        },
        { id: r.id, status },
      );
    return (
      <>
        <Header title={label(r.kind)} back={{ ...q, id: undefined }}>
          <Badge value={r.state} />
        </Header>
        <div className="scroll-page">
          <div className="readable">
            <DetailLine name="สมาชิก" value={personName(d, r.person)} />
            <DetailLine
              name="กิจกรรม"
              value={byId(d.meetings, r.event)?.title}
            />
            <DetailLine name="คำร้อง" value={r.text} />
            <DetailLine name="รายการที่เปลี่ยน" value={r.details} />
            <DetailLine name="ผลพิจารณา" value={r.decision} />
            {r.state === "pending" && r.by === d.context.id && (
              <p className="inline-warning">
                คุณเป็นผู้บันทึกรายการนี้ ให้ผู้บริหารหรือ Root อีกคนที่ได้รับมอบหมายทบทวนและแจ้งผล
              </p>
            )}
            <div className="inline-actions spaced">
              {can("attendance.mark") && r.kind === "attendance" && (
                <Button
                  onClick={() =>
                    go({
                      view: "attendance",
                      event: r.event,
                      query: personName(d, r.person),
                    })
                  }
                >
                  แก้การเข้าเรียน
                </Button>
              )}
              {can("score.save") && (
                <Button
                  onClick={() =>
                    go({
                      view: "scores",
                      event: r.event,
                      query: personName(d, r.person),
                    })
                  }
                >
                  ตรวจคะแนนและใบรับรอง
                </Button>
              )}
              {can("review.decide") &&
                r.state === "pending" &&
                r.by !== d.context.id && (
                  <>
                    <Button onClick={() => decide("rejected")}>คงผลเดิม</Button>
                    <Button kind="primary" onClick={() => decide("approved")}>
                      รับคำร้องและแจ้งผล
                    </Button>
                  </>
                )}
            </div>
            {r.state === "pending" && (
              <small>ปรับข้อมูลที่เกี่ยวข้องก่อนแจ้งผล คำตัดสินไม่เปลี่ยนตัวเลขอัตโนมัติ</small>
            )}
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <Header />
      <List<Review>
        rows={d.reviews}
        columns={[
          {
            id: "subject",
            name: "คำร้อง",
            width: 235,
            value: (r) => r.text,
            cell: (r) => r.text,
          },
          {
            id: "type",
            name: "ประเภท",
            value: (r) => r.kind,
            cell: (r) => label(r.kind),
          },
          {
            id: "person",
            name: "ผู้เรียน",
            value: (r) => personName(d, r.person),
            cell: (r) => <Name value={personName(d, r.person)} />,
          },
          {
            id: "event",
            name: "กิจกรรม",
            value: (r) => byId(d.meetings, r.event)?.title ?? "",
            cell: (r) => byId(d.meetings, r.event)?.title,
          },
          {
            id: "state",
            name: "สถานะ",
            value: (r) => r.state,
            cell: (r) => <Badge value={r.state} />,
          },
          {
            id: "at",
            name: "สร้างเมื่อ",
            value: (r) => r.at,
            cell: (r) => dateTime(r.at),
          },
        ]}
        onOpen={(r) => patch({ id: r.id })}
        filters={["pending", "approved", "rejected"].map((id) => ({
          id,
          name: label(id),
          match: (r) => r.state === id,
        }))}
        empty="ไม่มีคำร้องที่รอพิจารณา"
      />
    </>
  );
}
