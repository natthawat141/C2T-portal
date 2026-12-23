import { AdminSelect } from "@/components/ui/AdminSelect";
import { Disclosure } from "@/components/ui/Disclosure";
import { Progress, UnstyledButton, TextInput } from "@mantine/core";
import { EventNavigation } from "../components/EventNavigation";
import { audiences, formatAnswers } from "../lib/survey";
import { useState } from "react";
import { Copy, PenLine, Plus, Send, ClipboardList } from "lucide-react";
import type { Poll, Question } from "@c2t/types/office";
import { useOffice, byId, label, dateTime, future } from "../lib/context";
import { useActions } from "../lib/work";
import { useAssignment } from "../lib/assign";
import { Header, Button, Badge, Tabs, Empty } from "../components/Controls";
import { List } from "../components/List";
import { Questionnaire, AnswerDetail } from "./Questions";
import { SurveyEditor } from "./SurveyEditor";

export function Surveys() {
  const { d, can, q, go, patch } = useOffice();
  const edit = can("poll.save") && d.cohort.state !== "alumni";
  const s = byId(d.surveys, q.id);
  const rows = q.event
    ? d.surveys.filter((r) => r.event === q.event)
    : d.surveys;
  if (
    edit &&
    (q.kind === "new" ||
      (s &&
        (q.kind === "copy" ||
          (q.kind === "edit" && !s.legacy && s.status === "draft"))))
  )
    return (
      <SurveyEditor
        key={[q.kind, s?.id, q.event].join(".")}
        original={s}
        copy={q.kind === "copy"}
      />
    );
  if (s) return <Round key={s.id} s={s} />;
  return (
    <>
      <Header>
        {edit && (
          <Button
            kind="primary"
            icon={Plus}
            onClick={() => go({ view: "surveys", kind: "new", event: q.event })}
          >
            สร้างแบบสำรวจ
          </Button>
        )}
      </Header>
      <EventNavigation event={q.event} />
      {q.event && (
        <div className="page-line">
          <span>{byId(d.meetings, q.event)?.title}</span>
          <Button onClick={() => go({ view: "surveys" })}>ดูทุกกิจกรรม</Button>
        </div>
      )}
      {edit && !d.cohort.features.includes("surveys") && (
        <div className="op-alert">
          รุ่นนี้ยังไม่เปิดแบบสำรวจ เก็บร่างได้ เปิดให้สมาชิกตอบที่การตั้งค่ารุ่น
        </div>
      )}
      <List<Poll>
        rows={rows}
        columns={[
          {
            id: "title",
            name: "แบบสำรวจ",
            width: 225,
            value: (r) => r.title,
            cell: (r) => (
              <div>
                {r.title}
                <div className="survey-help">
                  {r.questions?.length} ข้อ ·{" "}
                  {r.confidential
                    ? "ไม่แสดงชื่อ"
                    : r.credit
                      ? "เพิ่มได้ " + r.credit + " คะแนน"
                      : "ไม่มีคะแนน"}
                </div>
              </div>
            ),
          },
          {
            id: "meeting",
            name: "กิจกรรม",
            width: 170,
            value: (r) => byId(d.meetings, r.event)?.title || "",
            cell: (r) => byId(d.meetings, r.event)?.title,
          },
          {
            id: "state",
            name: "สถานะ",
            value: (r) => r.status,
            cell: (r) => <Badge value={r.status} />,
          },
          {
            id: "count",
            name: "ตอบแล้ว / ผู้รับ",
            value: (r) => r.completed,
            cell: (r) =>
              r.recipients ? r.completed + " / " + r.recipients : "ยังไม่แจก",
          },
          {
            id: "deadline",
            name: "ปิดรับ",
            value: (r) => r.deadline,
            cell: (r) => dateTime(r.deadline),
          },
          ...(edit
            ? [
                {
                  id: "copy",
                  name: "",
                  width: 90,
                  value: () => "",
                  cell: (r: Poll) => (
                    <Button
                      icon={Copy}
                      kind="quiet"
                      onClick={(e) => {
                        e.stopPropagation();
                        go({ view: "surveys", id: r.id, kind: "copy" });
                      }}
                    >
                      ทำซ้ำ
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
        filters={["draft", "scheduled", "open", "paused", "closed"].map(
          (id) => ({
            id,
            name: label(id),
            match: (r: Poll) => r.status === id,
          }),
        )}
        onOpen={(r) =>
          patch({ id: r.id, query: undefined, kind: undefined, tab: undefined })
        }
        empty="ยังไม่มีแบบสำรวจสำหรับกิจกรรมนี้"
      />
    </>
  );
}

function Round({ s }: { s: Poll }) {
  const { d, q, go, patch, can } = useOffice();
  const { simple } = useActions();
  const manage = can("poll.state") && d.cohort.state !== "alumni";
  const available = !!s.publishedAt || (s.legacy && s.status !== "draft");
  const closed = s.status === "closed";
  const ready = !s.starts || s.starts <= d.now;
  const event = byId(d.meetings, s.event);
  const audience =
    (s.audience ? audiences[s.audience] : "ตามคำเชิญเดิม") +
    (s.group ? " · " + (byId(d.teams, s.group)?.name || "") : "");
  const openBlocked =
    (!available && !s.legacy && !s.plannedCount) ||
    !d.cohort.features.includes("surveys") ||
    !event ||
    event.state === "cancelled" ||
    event.state === "draft" ||
    (s.audience === "present" && event.checkin !== "closed");
  const blockedReason = !d.cohort.features.includes("surveys")
    ? "เปิดเมนูแบบสำรวจของรุ่นก่อน"
    : event?.state === "draft"
      ? "เผยแพร่กิจกรรมก่อน"
      : event?.state === "cancelled"
        ? "กิจกรรมยกเลิกแล้ว"
        : s.audience === "present" && event?.checkin !== "closed"
          ? "ปิดรอบเช็กชื่อก่อน"
          : "ยังไม่มีผู้รับตามเงื่อนไข";
  const tab = q.tab || (!available ? "preview" : "summary");
  const id = { id: s.id, revision: s.version };
  const change = (status: string, title: string) =>
    simple(
      s.legacy ? "survey.state" : "poll.state",
      {
        title,
        note: (
          <>
            {d.cohort.label} · {event?.title}
            <br />
            {s.title} · {audience}
            <br />
            {s.recipients || s.plannedCount || 0} คน · ตอบแล้ว {s.completed} คน
            {status === "open" && !available && (
              <p>ระบบจะตรึงรายชื่อและแจ้งสมาชิกในแอปทันที</p>
            )}
            {status === "scheduled" && <p>คำนวณผู้รับตามเงื่อนไขอีกครั้งเมื่อเปิดจริง</p>}
            {status === "extend" && (
              <p>เก็บผู้รับและคำตอบเดิมไว้ กดเปิดรับต่อหลังปรับเวลา</p>
            )}
          </>
        ),
        submit: title,
        fields:
          status === "extend"
            ? [{ key: "deadline", label: "ปิดรับใหม่ (เวลาไทย)", type: "time" }]
            : [],
        initial:
          status === "extend"
            ? {
                deadline: new Date(
                  Math.max(Date.parse(s.deadline), Date.now()) + 86400000,
                ).toISOString(),
              }
            : undefined,
      },
      s.legacy ? { event: s.event, status } : { ...id, status },
      () => patch({ tab: "summary" }, true),
    );
  const improve = () =>
    simple(
      "poll.improve",
      {
        title: "บันทึกแผนปรับปรุง",
        fields: [
          {
            key: "text",
            label: "เรื่องที่ต้องปรับในครั้งถัดไป",
            type: "textarea",
            max: 500,
          },
          {
            key: "owner",
            label: "ผู้รับผิดชอบหลักสูตร",
            type: "select",
            options: d.staff
              .filter((x) => x.role === "P")
              .map((x) => ({ value: x.id, label: x.name })),
          },
          { key: "due", type: "time", label: "ทบทวนภายใน (เวลาไทย)" },
          {
            key: "result",
            label: "สิ่งที่เปลี่ยนไปแล้ว",
            type: "textarea",
            optional: true,
            max: 500,
          },
        ],
        initial: s.improvement || { due: future(7 * 24) },
        submit: "บันทึก",
      },
      id,
    );
  return (
    <>
      <Header title={s.title} back={{ view: "surveys", event: q.event }}>
        {manage && (
          <Button
            icon={Copy}
            onClick={() => go({ view: "surveys", id: s.id, kind: "copy" })}
          >
            ทำซ้ำ
          </Button>
        )}
        {manage && s.status === "draft" && !s.legacy && (
          <Button icon={PenLine} onClick={() => patch({ kind: "edit" })}>
            แก้ไขร่าง
          </Button>
        )}
        {manage && s.status === "scheduled" && (
          <Button onClick={() => change("draft", "ยกเลิกเวลาเปิด")}>
            ยกเลิกเวลาเปิด
          </Button>
        )}
        {manage && s.status === "draft" && !ready && (
          <Button
            kind="primary"
            onClick={() => change("scheduled", "ตั้งเวลาเปิดรับ")}
          >
            ตั้งเวลาเปิดรับ
          </Button>
        )}
        {manage && ["draft", "paused"].includes(s.status) && ready && (
          <Button
            disabled={!!openBlocked}
            kind="primary"
            onClick={() => change("open", available ? "เปิดรับต่อ" : "เปิดรับคำตอบ")}
          >
            {available ? "เปิดรับต่อ" : "เปิดรับคำตอบ"}
          </Button>
        )}
        {manage && s.status === "open" && (
          <Button onClick={() => change("paused", "พักรับคำตอบ")}>พักรับ</Button>
        )}
        {manage && available && !closed && (
          <Button onClick={() => change("closed", "ปิดรับคำตอบ")}>ปิดรับ</Button>
        )}
      </Header>
      <div className="op-entry survey-line">
        <div>
          <Badge value={s.status} /> {event?.title} · {audience} ·{" "}
          {s.recipients || s.plannedCount || 0} คน{" "}
          {available ? "" : "(ประมาณการ)"}
          <div className="survey-help">
            {s.starts && "เปิด " + dateTime(s.starts) + " · "}ปิด{" "}
            {dateTime(s.deadline)} ·{" "}
            {s.confidential
              ? "ไม่แสดงชื่อ"
              : s.credit
                ? "คะแนนเสริม +" + s.credit
                : "ไม่มีคะแนน"}
          </div>
        </div>
        <div className="op-actions">
          {manage && available && !s.legacy && event?.state !== "cancelled" && (
            <Button onClick={() => change("extend", "ขยายเวลา")}>
              ขยายเวลา
            </Button>
          )}
          {manage &&
            s.status === "open" &&
            !s.confidential &&
            s.completed < s.recipients && (
              <Button
                icon={Send}
                onClick={() =>
                  simple(
                    "poll.remind",
                    {
                      title: "เตือนเฉพาะคนที่ยังไม่ตอบ",
                      note:
                        "ค้าง " +
                        (s.recipients - s.completed) +
                        " คน ระบบจะข้ามผู้พักการติดต่อและผู้ที่ได้รับการเตือนแล้ววันนี้",
                      submit: "แจ้งเตือนในแอป",
                    },
                    { id: s.id },
                  )
                }
              >
                เตือนผู้ที่ยังไม่ตอบ
              </Button>
            )}
        </div>
      </div>
      {manage && openBlocked && !closed && (
        <div className="op-alert">{blockedReason}</div>
      )}
      <Tabs
        active={tab}
        tabs={[
          { id: "summary", label: "ภาพรวม" },
          { id: "questions", label: "รายข้อ", count: s.questions?.length },
          !s.confidential && {
            id: "people",
            label: "รายบุคคล",
            count: s.completed,
          },
          { id: "preview", label: "ตัวอย่างมือถือ" },
          manage && !s.legacy && { id: "changes", label: "การปรับปรุง" },
        ]}
        onChange={(tab) => patch({ tab, query: undefined })}
      />
      <div className="scroll-page">
        {tab === "preview" && (
          <div className="survey-preview">
            <Questionnaire s={s} preview />
          </div>
        )}
        {tab === "summary" && (
          <div className="survey-overview">
            <h2>{s.title}</h2>
            <p>{s.purpose}</p>
            {available && s.recipients ? (
              <>
                <p>
                  ตอบแล้ว{" "}
                  <strong>
                    {s.completed} จาก {s.recipients} คน
                  </strong>{" "}
                  · {Math.round((100 * s.completed) / s.recipients)}% ·{" "}
                  {closed ? "ไม่ได้ตอบ" : "ยังไม่ตอบ"} {s.recipients - s.completed}{" "}
                  คน
                </p>
                <Progress
                  value={(100 * s.completed) / (s.recipients || 1)}
                  aria-label="สัดส่วนคำตอบ"
                />
              </>
            ) : (
              <p>ยังไม่เปิดรับคำตอบ</p>
            )}
            {s.confidential ? (
              <div className="op-note">
                ไม่แสดงชื่อหรือเวลาตอบ ดูเนื้อหาได้หลังปิดรับและมีผู้ตอบอย่างน้อย 5 คน
              </div>
            ) : (
              manage && (
                <p>
                  ขอให้ RM ติดต่อกลับ {s.callback} คน{" "}
                  {s.lastReminder && " · เตือนล่าสุด " + dateTime(s.lastReminder)}
                </p>
              )
            )}
            <h3>คำถามในรอบนี้</h3>
            {s.questions?.map((x, i) => (
              <UnstyledButton
                className="survey-row"
                key={x.id}
                onClick={() => patch({ tab: "questions", query: x.id })}
              >
                <span>
                  {i + 1}. {x.title}
                </span>
                <span>
                  {manage && s.answers.length
                    ? s.answers.filter((a) => a.values?.[x.id]?.length).length +
                      " คำตอบ"
                    : ""}{" "}
                  ›
                </span>
              </UnstyledButton>
            ))}
            {s.improvement && (
              <div className="op-note">แผนปรับปรุง · {s.improvement.text}</div>
            )}
          </div>
        )}
        {tab === "questions" && <Breakdown s={s} />}
        {!s.confidential && tab === "people" && <Respondents s={s} />}
        {manage && tab === "changes" && !s.legacy && (
          <div className="survey-overview">
            <div className="survey-line">
              <h2>แผนปรับปรุงหลักสูตร</h2>
              <Button icon={PenLine} onClick={improve}>
                {s.improvement ? "แก้ไขแผน" : "บันทึกแผน"}
              </Button>
            </div>
            {s.improvement ? (
              <>
                <p>{s.improvement.text}</p>
                <p>
                  {byId(d.staff, s.improvement.owner)?.name || "ตรวจผู้รับผิดชอบ"} ·
                  ทบทวน {dateTime(s.improvement.due)}
                </p>
                <p>{s.improvement.result || "รอรายงานผล"}</p>
              </>
            ) : (
              <p>ยังไม่มีแผนปรับปรุงสำหรับรอบนี้</p>
            )}
            <h3>ประวัติรอบ</h3>
            {s.edits
              ?.slice()
              .reverse()
              .map((r, i) => (
                <div className="survey-row" key={i}>
                  <span>{r.change}</span>
                  <small>
                    {r.actor} {dateTime(r.at)}
                  </small>
                </div>
              ))}
          </div>
        )}
      </div>
    </>
  );
}
function Breakdown({ s }: { s: Poll }) {
  const { can, q, patch } = useOffice();
  const qs = s.questions || [];
  const selected = byId(qs, q.query);
  if (!can("poll.state") || !s.answers.length)
    return (
      <Empty
        title={
          !can("poll.state")
            ? "สิทธิ์นี้ดูได้เฉพาะสถานะการส่ง"
            : s.confidential
              ? "จะแสดงเมื่อปิดรับและมีผู้ตอบอย่างน้อย 5 คน"
              : "ยังไม่มีคำตอบ"
        }
      />
    );
  return (
    <div className="survey-overview">
      <AdminSelect
        aria-label="เลือกคำถาม"
        value={selected?.id || ""}
        onChange={(nextValue) => patch({ query: nextValue || undefined })}
        data={[
          { value: "", label: "ทุกคำถาม" },
          ...qs.map((x, i) => ({ value: x.id, label: i + 1 + ". " + x.title })),
        ]}
      />
      {(selected ? [selected] : qs).map((item) => (
        <QuestionResult key={item.id} item={item} s={s} />
      ))}
    </div>
  );
}
function QuestionResult({ s, item }: { s: Poll; item: Question }) {
  const shown = s.answers.filter(
    (a) =>
      !item.condition ||
      a.values?.[item.condition.id]?.includes(item.condition.value),
  );
  const valid = shown.filter((a) => a.values?.[item.id]?.length);
  const options =
    item.type === "rating" ? ["1", "2", "3", "4", "5"] : item.options;
  const average =
    valid.reduce(
      (total, a) => total + Number(a.values?.[item.id]?.[0] || 0),
      0,
    ) / valid.length;
  return (
    <div className="survey-result">
      <h3>{item.title}</h3>
      <p className="survey-help">
        ตอบ {valid.length} · ข้ามข้อ {shown.length - valid.length} · ไม่เข้าเงื่อนไข{" "}
        {s.answers.length - shown.length}
        {item.type === "rating" &&
          valid.length > 0 &&
          " · เฉลี่ย " + average.toFixed(2) + " / 5"}
      </p>
      {options.length
        ? options.map((option) => {
            const count = valid.filter((a) =>
              a.values?.[item.id]?.includes(option),
            ).length;
            return (
              <div className="survey-row" key={option}>
                <span>{option}</span>
                <Progress
                  value={(100 * count) / (valid.length || 1)}
                  aria-label="สัดส่วนคำตอบ"
                />
                <strong>{count} คน</strong>
              </div>
            );
          })
        : valid.map((a, i) => (
            <p key={i} className="survey-text">
              {formatAnswers(item, a)}
            </p>
          ))}
    </div>
  );
}
function Respondents({ s }: { s: Poll }) {
  const { can, d, q, patch } = useOffice();
  const assign = useAssignment();
  const [search, find] = useState("");
  const [filter, set] = useState("all");
  const eligible = d.people.filter((m) => s.eligible?.includes(m.id));
  const rows = eligible.filter((m) => {
    const done = s.answers.some((a) => a.person === m.id);
    return (
      (m.name + " " + m.student).toLowerCase().includes(search.toLowerCase()) &&
      (filter === "all" || done === (filter === "done"))
    );
  });
  const waiting = rows.filter((m) => !s.answers.some((a) => a.person === m.id));
  const full = can("poll.state");
  return (
    <div className="op-pad">
      <div className="survey-line">
        <TextInput
          type="search"
          aria-label="ค้นหาผู้ตอบ"
          placeholder="ค้นหาชื่อหรือรหัส"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <AdminSelect
          aria-label="สถานะการตอบ"
          value={filter}
          onChange={(nextValue) => set(nextValue)}
          data={[
            { value: "all", label: "ทุกสถานะ" },
            { value: "done", label: "ตอบแล้ว" },
            { value: "waiting", label: "ยังไม่ตอบ" },
          ]}
        />
        {can("task.assign") && s.status === "open" && waiting.length > 0 && (
          <Button
            onClick={() =>
              assign(waiting, "survey", s.id, "ติดตามแบบสำรวจ " + s.title)
            }
          >
            มอบหมายติดตาม {waiting.length} คน
          </Button>
        )}
      </div>
      {rows.map((m) => {
        const a = s.answers.find((x) => x.person === m.id);
        const open = q.query === m.id;
        return (
          <div key={m.id}>
            <UnstyledButton
              className="survey-row"
              aria-expanded={open}
              disabled={!a || !full}
              onClick={() => patch({ query: open ? undefined : m.id }, true)}
            >
              <span>
                {m.name} · {m.student}
              </span>
              <span>
                {a
                  ? "ตอบแล้ว · " + dateTime(a.at) + (full ? " ›" : "")
                  : s.status === "closed"
                    ? "ไม่ได้ตอบ"
                    : "ยังไม่ตอบ"}
              </span>
            </UnstyledButton>
            {open && full && a && <AnswerDetail s={s} answer={a} />}
          </div>
        );
      })}
      {!rows.length && (
        <Empty title={s.recipients ? "ไม่พบรายชื่อ" : "ยังไม่ได้แจกแบบสำรวจ"} />
      )}
    </div>
  );
}
export function SurveyHistory({ person }: { person: string }) {
  const { d, can } = useOffice();
  const rows = d.surveys.filter(
    (r) => !["draft", "scheduled"].includes(r.status),
  );
  return (
    <>
      <h2>ประวัติแบบสำรวจ</h2>
      {!rows.length && <Empty title="ยังไม่มีแบบสำรวจที่เปิดให้ดู" />}
      {rows.map((r) => {
        const a = r.answers.find((ans) => ans.person === person),
          e = byId(d.meetings, r.event);
        const status = r.confidential
          ? "ไม่แสดงชื่อ"
          : !r.eligible?.includes(person)
            ? "ไม่ได้รับแบบ"
            : a
              ? "ตอบแล้ว · " + dateTime(a.at)
              : r.status === "closed"
                ? "ปิดรับ · ไม่ได้ตอบ"
                : "ยังไม่ตอบ";
        return (
          <Disclosure
            key={r.id}
            className="survey-history"
            summary={
              <>
                <ClipboardList size={16} />
                <span>
                  {r.title}
                  <small>
                    {e?.title} · {dateTime(e?.starts)}
                  </small>
                </span>
                <span>{status}</span>
              </>
            }
          >
            {a && can("poll.state") ? (
              <AnswerDetail s={r} answer={a} />
            ) : (
              <p className="survey-help">
                {r.confidential
                  ? "แบบนี้ไม่เชื่อมคำตอบกับรายชื่อ"
                  : a
                    ? "ดูได้เฉพาะหลักฐานการส่ง"
                    : status}
              </p>
            )}
          </Disclosure>
        );
      })}
    </>
  );
}
