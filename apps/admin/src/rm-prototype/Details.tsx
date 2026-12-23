import { AdminDate } from "@/components/ui/AdminDate";
import { useState } from "react";
import {
  Menu,
  Avatar,
  Badge,
  Modal,
  Select,
  UnstyledButton,
  Textarea,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
  Checkbox,
  TextInput,
  Anchor as MantineAnchor,
  Fieldset,
} from "@mantine/core";

import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Clock3,
  Ellipsis,
  FilePenLine,
  Headphones,
  History,
  Languages,
  Phone,
  PhoneOff,
  PhoneCall,
  RotateCcw,
  TicketPlus,
  X,
  CalendarClock,
  CircleCheck,
  PencilLine,
} from "lucide-react";
import {
  type Person,
  type Owner,
  type Draft,
  type Role,
  type Answer,
  type Outcome,
  type DB,
  type Ticket,
  people,
  bucket,
  format,
  addMinutes,
  results,
  responses,
  initials,
  uid,
} from "./model";

export type Update = (fn: (db: DB, p: Person) => void) => void;
export function Portrait({ p }: { p: Person }) {
  return (
    <Avatar
      component="span"
      className={"portrait tint-" + ((p.num - 1) % 6)}
      aria-hidden
      radius="xl"
      styles={{
        placeholder: {
          background: "transparent",
          color: "inherit",
          fontSize: "inherit",
        },
      }}
    >
      {initials(p.name)}
    </Avatar>
  );
}
export function Status({ answer }: { answer: Answer }) {
  return (
    <Badge
      variant="light"
      color={{ waiting: "orange", yes: "teal", no: "red" }[answer]}
      tt="none"
      size="md"
      className="pill"
    >
      {responses[answer]}
    </Badge>
  );
}
export function ContactHistory({
  p,
  now,
  full = false,
}: {
  p: Person;
  now: string;
  full?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const all = expanded || full;
  return (
    <section className="history">
      <div className="line">
        <h3>
          <History /> {full ? "ประวัติการโทร" : "ติดต่อล่าสุด"}
        </h3>
        {!full && (
          <MantineAnchor
            component="button"
            type="button"
            className="link"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "ย่อประวัติ" : "ดูประวัติ"}{" "}
            <ChevronDown size={14} className={expanded ? "turned" : ""} />
          </MantineAnchor>
        )}
      </div>
      {!p.calls.length ? (
        <p className="muted">ยังไม่มีประวัติการโทรในกิจกรรมนี้</p>
      ) : (
        p.calls.slice(0, all ? undefined : 1).map((c, i) => (
          <div className="historyRow" key={i}>
            <div className="line">
              <strong>{c.text}</strong>
              <small>
                {format(c.time, now)} · {c.by}
              </small>
            </div>
            {c.note && <p>{c.note}</p>}
          </div>
        ))
      )}
      {all && (
        <p className="meta">การตอบรับ · {p.via || "ยังไม่มีคำตอบจากสมาชิก"}</p>
      )}
    </section>
  );
}
function CaseDetail({
  t,
  update,
  now,
  role,
}: {
  t: Ticket;
  update: Update;
  now: string;
  role: Role;
}) {
  const [text, setText] = useState("");
  function post(close: boolean) {
    if (!text.trim()) return;
    update((db, p) => {
      const current = p.tickets.find((x) => x.ref === t.ref);
      if (!current) return;
      current.messages.unshift({
        time: db.time,
        text: text.trim(),
        by: people[role],
      });
      current.status = close ? "ปิดแล้ว" : "รอสมาชิก";
    });
    setText("");
  }
  return (
    <section className="caseDetail">
      <div className="line">
        <h3>{t.title}</h3>
        <span className="pill info">{t.status}</span>
      </div>
      <small>
        {t.ref} · ผู้ดูแล {people[t.owner]}
      </small>
      {[...t.messages].reverse().map((m, i) => (
        <div key={i} className="caseMsg">
          <small>
            {m.by} · {format(m.time, now)}
          </small>
          <p>{m.text}</p>
        </div>
      ))}
      {t.status !== "ปิดแล้ว" ? (
        <>
          <Textarea
            placeholder="ข้อความถึงสมาชิก (จำลอง)"
            aria-label="ตอบเคส"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="inline wrap">
            <MantineButton
              variant="default"
              className="secondary"
              disabled={!text.trim()}
              onClick={() => post(true)}
            >
              ตอบและปิดเคส
            </MantineButton>
            <MantineButton
              className="primary"
              disabled={!text.trim()}
              onClick={() => post(false)}
            >
              ตอบและรอสมาชิก
            </MantineButton>
          </div>
        </>
      ) : (
        <MantineButton
          variant="default"
          className="secondary"
          onClick={() =>
            update((_db, p) => {
              p.tickets.find((x) => x.ref === t.ref)!.status = "รอทีมตอบ";
            })
          }
        >
          เปิดเคสอีกครั้ง
        </MantineButton>
      )}
    </section>
  );
}
export function Details({
  p,
  suspended,
  role,
  now,
  d,
  modify,
  dirty,
  startCall,
  active,
  otherCall,
  save,
  clear,
  update,
  busy,
  last,
  onNext,
  completed,
  showCase,
  onCases,
  storageError,
  cancelled,
  scopeChanged,
  end,
  goBack,
}: {
  p: Person;
  suspended?: Owner;
  role: Role;
  now: string;
  d: Draft;
  modify: (patch: Partial<Draft>) => void;
  dirty: boolean;
  startCall: () => void;
  active: boolean;
  otherCall: boolean;
  save: () => void;
  clear: () => void;
  update: Update;
  busy: boolean;
  last: boolean;
  onNext: () => void;
  completed: boolean;
  showCase: boolean;
  onCases: () => void;
  storageError: boolean;
  cancelled: boolean;
  scopeChanged: boolean;
  end: string;
  goBack: () => void;
}) {
  const [modal, setModal] = useState<"bd" | "discard" | "">("");
  const [bd, setBd] = useState("");
  const [consent, setConsent] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState("");
  const collision = d.revision !== p.rev && (!d.sync || d.sync === "offline");
  const ready = bucket(p, now) === "now";
  const later = bucket(p, now) === "later";
  const stopped = cancelled || scopeChanged;
  const attendanceDone =
    p.answer !== "waiting" ||
    (d.outcome === "answered" && ["yes", "no"].includes(d.answer));
  const needsFollow =
    !attendanceDone && d.outcome !== "" && d.outcome !== "wrong";
  const canSchedule = d.outcome !== "wrong";
  const autoClosed = attendanceDone && d.follow && d.purpose === "attendance";
  function patch(data: Partial<Draft>) {
    setError("");
    modify(data);
  }
  const formDisabled = busy || !!d.sync || otherCall;
  function submit() {
    if (!d.sync) {
      if (!d.outcome) {
        setError("เลือกผลการโทรก่อนบันทึก");
        return;
      }
      if (d.outcome === "answered" && !d.answer && p.answer === "waiting") {
        setError("เลือกคำตอบของสมาชิก หรือเลือก “ยังไม่ตัดสินใจ”");
        return;
      }
      if (
        d.follow &&
        canSchedule &&
        !autoClosed &&
        (!d.when ||
          d.when <= now ||
          (d.when >= end && d.purpose === "attendance"))
      ) {
        setError("เลือกเวลานัดในอนาคต หากตามเรื่องเข้าร่วมให้นัดก่อนจบกิจกรรม");
        return;
      }
      if (d.follow && d.purpose === "other" && !d.reason.trim()) {
        setError("ระบุเรื่องอื่นที่ต้องติดต่อกลับ");
        return;
      }
      if (d.request && ((!d.existing && !d.topic.trim()) || !d.detail.trim())) {
        setError("ใส่หัวข้อหรือเลือกเคสเดิม และระบุสิ่งที่ต้องช่วย");
        return;
      }
      if (d.actualTime !== undefined && (!d.actualTime || d.actualTime > now)) {
        setError("กรุณาเลือกเวลาที่โทรจริงไม่เกินเวลาจำลอง");
        return;
      }
    }
    setError("");
    save();
  }
  const issues = p.tickets.filter((t) => t.status !== "ปิดแล้ว");
  const lock = otherCall || stopped || (later && !dirty);
  const canRecord = active || dirty || ready || advanced;
  return (
    <div className="detailFlex">
      <div className="detailScroll" id="person-scroll">
        <div className="personRow pinned">
          <Portrait p={p} />
          <div className="personInfo">
            <div className="inline nameLine">
              <h2 tabIndex={-1} id="person-name">
                {p.name}
              </h2>
              <Status answer={p.answer} />
            </div>
            <div className="meta">
              {p.member} <span>·</span> {p.company}
            </div>
          </div>
          <Menu position="bottom-end" width={222} shadow="md">
            <Menu.Target>
              <MantineActionIcon
                aria-label="เพิ่มเติม"
                className="square secondary"
              >
                <Ellipsis size={19} />
              </MantineActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                leftSection={<BriefcaseBusiness size={16} />}
                onClick={() => setModal("bd")}
              >
                ส่งต่อให้ BD {p.deals.length ? "(" + p.deals.length + ")" : ""}
              </Menu.Item>
              {!showCase && (
                <Menu.Item
                  leftSection={<PencilLine size={16} />}
                  disabled={lock || completed || !!d.sync}
                  onClick={() => {
                    setAdvanced(true);
                    patch({ actualTime: now });
                  }}
                >
                  บันทึกสายที่โทรแล้ว
                </Menu.Item>
              )}
              {dirty && !d.sync && !otherCall && (
                <Menu.Item
                  color="red"
                  leftSection={<RotateCcw size={16} />}
                  onClick={() => setModal("discard")}
                >
                  ล้างร่างของคนนี้
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        </div>
        <div className="contactLine">
          <div className="phoneGroup">
            <span className="inline">
              <Phone size={16} />
              {p.phone}
            </span>
            {!showCase && (
              <MantineButton
                className={"dial " + (active ? "hang" : "")}
                onClick={startCall}
                disabled={
                  !active &&
                  (!ready ||
                    otherCall ||
                    busy ||
                    !!d.sync ||
                    stopped ||
                    now >= end)
                }
              >
                {active ? <PhoneOff size={16} /> : <PhoneCall size={16} />}
                {active ? "วางสาย" : otherCall ? "มีผู้รับแล้ว" : "โทรจำลอง"}
              </MantineButton>
            )}
          </div>
          <span className="inline muted">
            <Languages size={16} />
            {p.lang}
          </span>
          <span className="inline muted">
            <Clock3 size={15} />
            {p.available} (ไทย)
          </span>
        </div>
        {showCase ? (
          <div>
            <div className="line">
              <h3>
                <Headphones /> เคสบริการ
              </h3>
              <MantineAnchor
                component="button"
                type="button"
                className="link"
                onClick={goBack}
              >
                กลับคิวโทร
              </MantineAnchor>
            </div>
            {p.tickets.map((t) => (
              <CaseDetail
                key={t.ref}
                t={t}
                update={update}
                now={now}
                role={role}
              />
            ))}
          </div>
        ) : (
          <>
            {p.due && (
              <div className={"reminder " + (later ? "future" : "")}>
                <CalendarClock size={20} />
                <div>
                  <strong>
                    {p.reason} · {format(p.due, now)}
                  </strong>
                  <span>
                    {p.purpose === "attendance"
                      ? "ติดตามการเข้าร่วมกิจกรรม"
                      : "งานที่รับปากไว้"}
                    {p.due < now ? " · เลยนัดแล้ว" : ""}
                  </span>
                </div>
              </div>
            )}
            {p.review && (
              <p className="notice">
                รอหัวหน้าตรวจ{p.paused ? "ข้อมูลติดต่อ" : "การติดตาม"} · พักการโทร
              </p>
            )}
            {issues.length > 0 && (
              <UnstyledButton className="caseLink" onClick={onCases}>
                <Headphones size={16} /> {issues[0].title} · {issues.length}{" "}
                เคสเปิดอยู่ <ArrowRight size={15} />
              </UnstyledButton>
            )}
            <ContactHistory p={p} now={now} />
            {active && (
              <div className="callLive">
                <i />
                กำลังจำลองสาย · ไม่มีการโทรออกจริง
                <UnstyledButton onClick={startCall}>สิ้นสุดสาย</UnstyledButton>
              </div>
            )}
            {otherCall && (
              <div className="notice">
                {people[p.claim?.split("/")[1] as Role] || "ทีมงาน"} กำลังติดต่ออยู่
                กรุณารอตรวจผล
              </div>
            )}
            {stopped && (
              <div className="notice">
                กิจกรรม{cancelled ? "ถูกยกเลิก" : "เปลี่ยนแปลง"}แล้ว
                ระงับการติดตามจากกำหนดเดิม
              </div>
            )}
            {completed ? (
              <div className="notice success">
                <CircleCheck /> บันทึกแล้ว · ตรวจประวัติด้านบนก่อนทำงานถัดไป
              </div>
            ) : canRecord && !stopped ? (
              <section className="logForm">
                <div className="line">
                  <h3>
                    <FilePenLine /> บันทึกผลการติดต่อ
                  </h3>
                  {dirty && (
                    <small className={storageError ? "warnText" : ""}>
                      {storageError
                        ? "เก็บร่างไม่ได้"
                        : d.sync
                          ? "รอตรวจผล"
                          : "เก็บร่างแล้ว"}
                    </small>
                  )}
                </div>
                {d.sync && (
                  <div className="notice" role="alert">
                    {d.sync === "lost"
                      ? "ยังยืนยันผลไม่ได้ · ตรวจผลเดิมก่อนลองซ้ำ"
                      : d.sync === "partial"
                        ? "บันทึกสายแล้ว · คำขอยังไม่สำเร็จ"
                        : "ออฟไลน์ · ร่างยังอยู่ในเครื่อง ลองบันทึกใหม่ได้"}
                  </div>
                )}
                <Fieldset unstyled disabled={formDisabled}>
                  {d.actualTime !== undefined && (
                    <label>
                      เวลาที่โทรจริง (เวลาไทย)
                      <AdminDate
                        withTime
                        max={now}
                        value={d.actualTime}
                        onChange={(nextValue) =>
                          patch({ actualTime: nextValue })
                        }
                      />
                    </label>
                  )}
                  <div className="fieldLabel">ผลการโทร</div>
                  <div className="choice" role="group" aria-label="ผลการโทร">
                    {(Object.keys(results) as Outcome[]).map((o) => (
                      <MantineButton
                        variant="default"
                        key={o}
                        aria-pressed={d.outcome === o}
                        onClick={() =>
                          patch({
                            outcome: o,
                            answer: "",
                            follow:
                              o === "missed" ||
                              o === "failed" ||
                              (o !== "wrong" && d.follow),
                          })
                        }
                      >
                        {results[o]}
                      </MantineButton>
                    ))}
                  </div>
                  {d.outcome === "answered" && (
                    <>
                      <div className="fieldLabel">คำตอบการเข้าร่วม</div>
                      <div
                        className="choice three"
                        role="group"
                        aria-label="คำตอบการเข้าร่วม"
                      >
                        {(["yes", "no", "waiting"] as Answer[]).map((a) => (
                          <MantineButton
                            variant="default"
                            disabled={
                              (collision && p.answer !== "waiting") ||
                              (a === "waiting" && p.answer !== "waiting")
                            }
                            key={a}
                            aria-pressed={
                              collision && p.answer !== "waiting"
                                ? a === p.answer
                                : d.answer === a
                            }
                            onClick={() =>
                              patch({
                                answer: a,
                                follow:
                                  a === "waiting" ||
                                  (d.purpose === "other" && d.follow),
                              })
                            }
                          >
                            {a === "waiting" ? "ยังไม่ตัดสินใจ" : responses[a]}
                          </MantineButton>
                        ))}
                      </div>
                    </>
                  )}
                  {d.outcome === "wrong" && (
                    <p className="notice">
                      พักเบอร์นี้และส่งให้หัวหน้าตรวจสอบ คำตอบเข้าร่วมคงเดิม
                    </p>
                  )}
                  {canSchedule && (
                    <label className="tick">
                      <Checkbox
                        type="checkbox"
                        checked={d.follow}
                        onChange={(e) =>
                          patch({
                            follow: e.target.checked,
                            purpose: attendanceDone ? "other" : "attendance",
                          })
                        }
                      />
                      <CalendarClock size={16} />
                      นัดโทรกลับ
                    </label>
                  )}
                  {needsFollow && !d.follow && (
                    <small>หากไม่ได้นัดเวลา ระบบจะส่งให้หัวหน้าตรวจงานที่ยังไม่จบ</small>
                  )}
                  {d.follow && canSchedule && (
                    <div className="subFields">
                      <div className="two">
                        <Select
                          label="เรื่องที่ต้องตาม"
                          allowDeselect={false}
                          data={[
                            { label: "การเข้าร่วมกิจกรรม", value: "attendance" },
                            { label: "เรื่องอื่นที่รับปากไว้", value: "other" },
                          ]}
                          value={d.purpose}
                          onChange={(v) =>
                            patch({
                              purpose: v === "other" ? "other" : "attendance",
                            })
                          }
                        />
                        <label>
                          เวลานัด (ไทย UTC+7)
                          <AdminDate
                            aria-label="เวลานัด"
                            withTime
                            min={now}
                            disabled={autoClosed}
                            value={d.when}
                            onChange={(nextValue) => patch({ when: nextValue })}
                          />
                        </label>
                      </div>
                      {!autoClosed && (
                        <div className="quickTime">
                          {[
                            ["อีก 30 นาที", addMinutes(now, 30)],
                            ["วันนี้ 15:00", now.slice(0, 10) + "T15:00"],
                            [
                              "พรุ่งนี้ 15:00",
                              addMinutes(now, 1440).slice(0, 10) + "T15:00",
                            ],
                          ]
                            .filter(
                              ([, date]) =>
                                date > now &&
                                (d.purpose === "other" || date < end),
                            )
                            .map(([label, date]) => (
                              <UnstyledButton
                                key={label}
                                aria-pressed={d.when === date}
                                onClick={() => patch({ when: date })}
                              >
                                {label}
                              </UnstyledButton>
                            ))}
                        </div>
                      )}
                      {autoClosed ? (
                        <small>ยุตินัดตามคำตอบนี้ เพราะสมาชิกตอบแล้ว</small>
                      ) : (
                        <>
                          <TextInput
                            value={d.reason}
                            onChange={(e) => patch({ reason: e.target.value })}
                            placeholder="เหตุผลที่นัดโทรกลับ"
                            aria-label="เหตุผลที่นัดโทรกลับ"
                          />
                          <small>ผู้รับผิดชอบ · {people[p.assigned]}</small>
                        </>
                      )}
                    </div>
                  )}
                  <label>
                    บันทึกภายใน <small>สมาชิกไม่เห็น</small>
                    <Textarea
                      rows={3}
                      value={d.note}
                      onChange={(e) => patch({ note: e.target.value })}
                      placeholder="สรุปสิ่งที่คุย หรือเรื่องที่รับปากไว้…"
                    />
                  </label>
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="link addCase"
                    aria-expanded={d.request}
                    onClick={() => patch({ request: !d.request })}
                  >
                    {d.request ? <X size={16} /> : <TicketPlus size={17} />}
                    {d.request ? "ยกเลิกคำขอที่กำลังกรอก" : "เพิ่มคำขอบริการ"}
                  </MantineAnchor>
                  {d.request && (
                    <div className="subFields">
                      {p.tickets.length > 0 && (
                        <Select
                          label="ตรวจเคสเดิมก่อนเปิดใหม่"
                          allowDeselect={false}
                          data={[
                            { label: "เปิดเคสใหม่", value: "new" },
                            ...p.tickets.map((t) => ({
                              label: t.title,
                              value: t.ref,
                            })),
                          ]}
                          value={d.existing || "new"}
                          onChange={(v) =>
                            patch({ existing: v === "new" ? "" : v || "" })
                          }
                        />
                      )}
                      {!d.existing && (
                        <TextInput
                          value={d.topic}
                          aria-label="หัวข้อคำขอ"
                          placeholder="หัวข้อ เช่น อาหารพิเศษ"
                          onChange={(e) => patch({ topic: e.target.value })}
                        />
                      )}
                      <Textarea
                        value={d.detail}
                        aria-label="รายละเอียดคำขอ"
                        placeholder="รายละเอียดคำขอและสิ่งที่ต้องช่วย"
                        onChange={(e) => patch({ detail: e.target.value })}
                      />
                      {!d.existing ? (
                        <Select
                          label="ผู้รับเคสบริการ"
                          allowDeselect={false}
                          value={
                            d.receiver || (role === "lead" ? p.assigned : role)
                          }
                          onChange={(v) => patch({ receiver: v as Owner })}
                          data={(["pim", "nan"] as Owner[])
                            .filter(
                              (o) =>
                                o !== suspended &&
                                (role === "lead" ||
                                  o === role ||
                                  o === p.owner),
                            )
                            .map((o) => ({
                              value: o,
                              label:
                                people[o] +
                                (o === role
                                  ? " (ฉัน)"
                                  : o === p.owner
                                    ? " (RM หลัก)"
                                    : ""),
                            }))}
                        />
                      ) : (
                        <small>ส่งกลับหาเจ้าของเคสเดิม</small>
                      )}
                      <small>เมื่อบันทึกแล้ว ผู้รับจะพบงานในคิวเคสบริการ</small>
                    </div>
                  )}
                </Fieldset>
              </section>
            ) : (
              <p className="notice info">
                {later
                  ? "ยังไม่ถึงเวลานัด กรุณารอถึงเวลาที่ตกลงไว้"
                  : p.answer === "waiting"
                    ? "ไม่มีงานโทรที่ถึงกำหนด"
                    : "ตอบแล้วทาง" + p.via + " · ไม่ต้องโทรย้ำ"}
              </p>
            )}
          </>
        )}
      </div>
      {!showCase && (
        <footer className="detailBottom">
          {collision && !completed && (
            <div className="notice info" role="status">
              <AlertCircle size={16} />
              {p.answer !== "waiting"
                ? p.name +
                  " " +
                  responses[p.answer] +
                  " · " +
                  p.via +
                  " หยุดตามเรื่องเข้าร่วม เก็บร่างและงานอื่นไว้"
                : "ข้อมูลงานเปลี่ยน กรุณาตรวจสอบก่อนบันทึก"}
            </div>
          )}
          {error && (
            <p className="warnText" role="alert">
              {error}
            </p>
          )}
          <div className="line">
            {!completed && canRecord && !stopped && (
              <MantineButton
                variant="default"
                className="textBtn"
                disabled={busy || active || !!d.sync || storageError || last}
                onClick={onNext}
              >
                ข้าม
              </MantineButton>
            )}
            {completed || !canRecord || stopped ? (
              <MantineButton className="primary" onClick={onNext}>
                {last ? "ดูสรุป" : "ไปคนถัดไป"} <ArrowRight size={17} />
              </MantineButton>
            ) : (
              <MantineButton
                className="primary"
                disabled={busy || otherCall || !dirty || storageError}
                onClick={submit}
              >
                {busy
                  ? "กำลังบันทึก…"
                  : d.sync === "partial"
                    ? "ลองเปิดคำขออีกครั้ง"
                    : d.sync === "lost"
                      ? "ตรวจผลอีกครั้ง"
                      : d.sync === "offline"
                        ? "ลองบันทึกอีกครั้ง"
                        : collision
                          ? "บันทึกและตรวจผล"
                          : last
                            ? "บันทึกและดูสรุป"
                            : "บันทึกและไปคนถัดไป"}{" "}
                <ArrowRight size={17} />
              </MantineButton>
            )}
          </div>
        </footer>
      )}
      <Modal
        opened={modal === "discard"}
        onClose={() => setModal("")}
        title="ล้างร่างของคนนี้?"
      >
        <p>บันทึกที่ยืนยันแล้วจะยังอยู่</p>
        <MantineButton
          className="primary"
          onClick={() => {
            clear();
            setModal("");
          }}
        >
          ล้างร่าง
        </MantineButton>
      </Modal>
      <Modal
        opened={modal === "bd"}
        onClose={() => setModal("")}
        title={"ส่งต่อให้ BD · " + p.name}
      >
        {p.deals.map((x) => (
          <p key={x.ref} className="notice info">
            {x.text} · รอ BD รับ
          </p>
        ))}
        <label>
          สรุปเฉพาะที่สมาชิกอนุญาต
          <Textarea
            aria-label="สรุปให้ BD"
            value={bd}
            onChange={(e) => setBd(e.target.value)}
          />
        </label>
        <label className="tick">
          <Checkbox
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          สมาชิกยอมให้ทีม BD ติดต่อเรื่องนี้
        </label>
        <MantineButton
          className="primary"
          disabled={!bd.trim() || !consent}
          onClick={() => {
            update((db, person) => {
              person.deals.unshift({
                text: bd.trim(),
                ref: uid(),
                time: db.time,
                by: people[role],
              });
            });
            setBd("");
            setConsent(false);
            setModal("");
          }}
        >
          ยืนยันส่งต่อในเดโม
        </MantineButton>
      </Modal>
    </div>
  );
}
