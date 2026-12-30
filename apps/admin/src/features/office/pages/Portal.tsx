import { MaterialFiles } from "../components/EventMaterials";
import { Anchor as MantineAnchor } from "@mantine/core";

import { MyGrades } from "./Gradebook";
import { MySurveys } from "./Questions";
import { saveCalendar } from "../lib/calendar";
import { AttendanceCode } from "../components/AttendanceCode";
import {
  CalendarPlus,
  MapPin,
  MessageCircle,
  PenLine,
  Plus,
  ShieldCheck,
} from "lucide-react";
import {
  useOffice,
  byId,
  label,
  languageField,
  contactText,
  dateTime,
  fullDate,
  time,
} from "../lib/context";
import { useActions } from "../lib/work";
import {
  Header,
  Tabs,
  Empty,
  Button,
  DetailLine,
  Badge,
  Activity,
} from "../components/Controls";

export function Portal() {
  const { d, q, patch, run, busy, go } = useOffice();
  const { simple, need, createCase } = useActions();
  const me = d.people[0];
  if (!me)
    return (
      <>
        <Header />
        <Empty title="ไม่พบทะเบียนที่เปิดใช้งาน" />
      </>
    );
  const group = byId(d.teams, me.liveGroup);
  const active = q.tab ?? "calendar";
  const select = (tab: string, id?: string) => patch({ tab, id });
  const event = (id: string) => byId(d.meetings, id)?.title;
  const features = d.cohort.features;
  const appeal = (event: string, kind: string) =>
    simple(
      "member.appeal",
      {
        title: kind === "appeal" ? "ขอทบทวนคะแนน" : "ขอทบทวนการเข้าเรียน",
        fields: [{ ...contactText, max: 700 }],
        submit: "ส่งให้ตรวจสอบ",
      },
      { event, kind },
    );
  const respond = (id: string) =>
    simple(
      "member.respond",
      {
        title: "ตอบกลับ · " + byId(d.cases, id)?.ref,
        fields: [{ ...contactText, label: "ข้อความ" }],
        submit: "ส่งข้อความ",
      },
      { id },
    );
  const updateProfile = () =>
    simple("member.profile", {
      title: "เวลาที่สะดวกให้ติดต่อ",
      fields: [
        languageField,
        { key: "hours", label: "ช่วงเวลา (ประเทศไทย)", max: 80 },
        { key: "preferred", label: "ช่องทางที่สะดวก", max: 70 },
      ],
      initial: {
        language: me.language,
        hours: me.hours,
        preferred: me.preferred,
      },
      submit: "บันทึก",
    });
  const post = () =>
    simple("member.post", {
      title: "เขียนโพสต์",
      initial: { audience: "cohort" },
      fields: [
        {
          key: "audience",
          type: "select",
          label: "ผู้เห็นโพสต์",
          options: [
            { value: "cohort", label: "เพื่อนร่วมรุ่น" },
            ...(group ? [{ value: group.id, label: group.name }] : []),
          ],
        },
        { key: "title", label: "หัวข้อ", max: 120 },
        { ...contactText, max: 2000 },
      ],
      submit: "เผยแพร่",
    });
  const confirm = (id: string, consent: boolean) =>
    simple(
      "member.consent",
      {
        title: consent ? "ส่งข้อมูลให้ทีมธุรกิจ" : "ยืนยันการตัดสินใจ",
        note: (
          <>
            <p>{byId(d.needs, id)?.shared}</p>
            <p>
              {consent
                ? "อนุญาตให้ทีมธุรกิจดูชื่อ ช่องทางติดต่อ และข้อความด้านบนเป็นเวลา 30 วัน คุณถอนการอนุญาตได้ทุกเมื่อ"
                : "ทีมธุรกิจจะไม่สามารถเปิดข้อมูลติดต่อสำหรับคำขอนี้ได้"}
            </p>
          </>
        ),
        submit: consent ? "อนุญาตให้ส่งต่อ" : "ยืนยัน",
        danger: !consent,
      },
      { id, consent },
    );
  const ticket = byId(d.cases, q.id);
  return (
    <>
      <Header
        title={me.name}
        aside={
          <span>
            {me.student} · {me.assigned ? "RM " + me.assigned : "รอมอบหมาย RM"}
          </span>
        }
      >
        {import.meta.env.MODE === "office" &&
          ["8917", "8918"].includes(location.port) && (
            <Button
              onClick={() => {
                const url = new URL("/home", location.origin);
                url.port = location.port === "8918" ? "8920" : "8919";
                url.searchParams.set("as", me.id);
                location.assign(url.href);
              }}
            >
              แอปสมาชิก
            </Button>
          )}
        <Button
          kind="primary"
          icon={MessageCircle}
          onClick={() => {
            if (
              import.meta.env.MODE !== "office" ||
              !["8917", "8918"].includes(location.port)
            )
              return go({ view: "chats", id: "rm." + me.id });
            const url = new URL("/office-member.html", location.origin);
            url.port = location.port === "8918" ? "8920" : "8919";
            url.search = new URLSearchParams({
              as: me.id,
              room: "rm." + me.id,
            }).toString();
            location.assign(url.href);
          }}
        >
          แชตกับ RM
        </Button>
      </Header>
      <Tabs
        active={active}
        onChange={(tab) => select(tab)}
        tabs={[
          { id: "calendar", label: "กำหนดการ" },
          {
            id: "notices",
            label: "แจ้งเตือน",
            count: d.notices.filter((n) => n.status === "sent").length,
          },
          {
            id: "cases",
            label: "เคสบริการ",
            count: d.cases.filter((t) => t.state !== "resolved").length,
          },
          {
            id: "needs",
            label: "คำขอของฉัน",
            count: d.needs.filter((n) => n.status === "consent").length,
          },
          { id: "learning", label: "การเรียน" },
          features.includes("community") && { id: "feed", label: "ชุมชน" },
          { id: "profile", label: "ข้อมูลของฉัน" },
        ]}
      />
      <div className="scroll-page">
        <div className="readable portal-pane">
          {active === "calendar" && (
            <>
              {!d.meetings.length && <Empty title="ยังไม่มีนัดในรุ่นนี้" />}
              {[...d.meetings]
                .sort(
                  (a, b) =>
                    Number(b.state === "published") -
                      Number(a.state === "published") ||
                    a.starts.localeCompare(b.starts),
                )
                .map((e) => {
                  const i = d.invites.find((r) => r.event === e.id);
                  if (!i) return null;
                  const live =
                    e.state === "published" && Date.parse(e.ends) > Date.now();
                  const canReply =
                    live &&
                    e.respond !== false &&
                    (!e.replyBy || Date.parse(e.replyBy) > Date.now());
                  return (
                    <section key={e.id}>
                      <div className="section-head">
                        <h3>{e.title}</h3>
                        <Badge
                          value={e.state === "published" ? i.rsvp : e.state}
                        >
                          {e.state === "published"
                            ? i.rsvp === "pending"
                              ? "รอคำตอบ"
                              : label(i.rsvp)
                            : label(e.state)}
                        </Badge>
                      </div>
                      <p>
                        {fullDate(e.starts)} · {time(e.starts)}–{time(e.ends)}{" "}
                        น.
                      </p>
                      <p>
                        {e.venue}{" "}
                        {e.map && (
                          <MantineAnchor
                            href={e.map}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MapPin size={14} />
                            แผนที่
                          </MantineAnchor>
                        )}
                      </p>
                      {e.description && (
                        <p className="muted">{e.description}</p>
                      )}
                      {e.contact && <p>ติดต่อหน้างาน · {e.contact}</p>}
                      <MaterialFiles meeting={e} />
                      {e.material && (
                        <p>
                          <MantineAnchor
                            href={e.material}
                            target="_blank"
                            rel="noreferrer"
                          >
                            เปิดเอกสารประกอบ
                          </MantineAnchor>
                        </p>
                      )}
                      {live && e.respond !== false && e.replyBy && (
                        <p>
                          {canReply
                            ? "ตอบกลับภายใน " + dateTime(e.replyBy)
                            : "ปิดรับคำตอบแล้ว"}
                        </p>
                      )}
                      {live && (
                        <div className="row wrap">
                          <Button
                            kind="flat"
                            icon={CalendarPlus}
                            onClick={() => saveCalendar(e)}
                          >
                            เพิ่มลงปฏิทิน
                          </Button>
                          {(e.required ||
                            (!canReply && e.respond !== false)) && (
                            <Button
                              kind="flat"
                              onClick={() => createCase(undefined, true, e.id)}
                            >
                              แจ้งเหตุให้ทีมดูแล
                            </Button>
                          )}
                        </div>
                      )}
                      <div className="row wrap">
                        {canReply &&
                          (["yes", "no"] as const)
                            .filter(
                              (choice) =>
                                choice !== i.rsvp &&
                                !(choice === "yes" && i.rsvp === "waitlist"),
                            )
                            .map((choice) => (
                              <Button
                                key={choice}
                                kind={choice === "yes" ? "primary" : ""}
                                disabled={busy}
                                onClick={() =>
                                  run("member.rsvp", {
                                    event: e.id,
                                    choice,
                                    version: i.version,
                                  })
                                }
                              >
                                {i.rsvp !== "pending" ? "เปลี่ยนเป็น" : ""}
                                {label(choice)}
                              </Button>
                            ))}
                        {e.checkin === "open" && !i.attendance && (
                          <AttendanceCode member meeting={e} />
                        )}{" "}
                        {i.attendance && <Badge value={i.attendance} />}
                      </div>
                    </section>
                  );
                })}
            </>
          )}
          {active === "notices" && (
            <>
              {!d.notices.length && <Empty title="ยังไม่มีการแจ้งเตือน" />}
              {d.notices.map((n) => (
                <section key={n.id}>
                  <div className="section-head">
                    <h3>{n.title}</h3>
                    <small>{dateTime(n.at)}</small>
                  </div>
                  <p>{n.body}</p>
                  <div className="row">
                    {n.status === "sent" ? (
                      <Button
                        disabled={busy}
                        onClick={() => run("member.read", { id: n.id })}
                      >
                        ทำเครื่องหมายว่าอ่านแล้ว
                      </Button>
                    ) : (
                      <small>อ่านแล้ว</small>
                    )}
                    {n.type !== "announcement" && (
                      <Button
                        kind="flat"
                        onClick={() =>
                          select(
                            ["message", "ticket"].includes(n.type)
                              ? "cases"
                              : n.type === "need"
                                ? "needs"
                                : [
                                      "survey",
                                      "survey-reminder",
                                      "attendance",
                                      "score",
                                      "review",
                                    ].includes(n.type)
                                  ? "learning"
                                  : [
                                        "event",
                                        "reminder",
                                        "change",
                                        "rsvp",
                                      ].includes(n.type)
                                    ? "calendar"
                                    : "profile",
                            ["event", "reminder", "change", "rsvp"].includes(
                              n.type,
                            )
                              ? n.event
                              : n.ref,
                          )
                        }
                      >
                        เปิดรายละเอียด
                      </Button>
                    )}
                  </div>
                </section>
              ))}
            </>
          )}
          {active === "cases" &&
            (ticket ? (
              <>
                <Button onClick={() => select("cases")}>กลับไปทุกเรื่อง</Button>
                <section>
                  <h3>{ticket.subject}</h3>
                  <p>{ticket.description}</p>
                  <small>
                    {ticket.ref} · {label(ticket.state)}
                  </small>
                </section>
                <Activity
                  items={[...ticket.messages].reverse()}
                  empty="ยังไม่มีข้อความเพิ่มเติม"
                />
                <Button kind="primary" onClick={() => respond(ticket.id)}>
                  {ticket.state === "resolved"
                    ? "ตอบและเปิดเรื่องอีกครั้ง"
                    : "ตอบกลับ"}
                </Button>
              </>
            ) : (
              <>
                <div className="section-head">
                  <h2>คำขอบริการของฉัน</h2>
                  <Button onClick={() => createCase(undefined, true)}>
                    เปิดเรื่องใหม่
                  </Button>
                </div>
                {!d.cases.length && <Empty title="ยังไม่มีเรื่องที่เปิดไว้" />}
                {d.cases.map((t) => (
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="portal-link"
                    key={t.id}
                    onClick={() => select("cases", t.id)}
                  >
                    <span>
                      <strong>{t.subject}</strong>
                      <small>{t.messages.at(-1)?.text || t.description}</small>
                    </span>
                    <Badge value={t.state} />
                  </MantineAnchor>
                ))}
              </>
            ))}
          {active === "needs" && (
            <>
              <div className="section-head">
                <h2>คำขอให้ทีมช่วยเหลือ</h2>
                <Button
                  icon={Plus}
                  kind="primary"
                  onClick={() => need(undefined, true)}
                >
                  ขอให้ติดต่อกลับ
                </Button>
              </div>
              {!d.needs.length && <Empty title="ยังไม่มีคำขอ" />}
              {d.needs.map((n) => (
                <section key={n.id}>
                  <div className="section-head">
                    <h3>{n.subject}</h3>
                    <Badge value={n.status} />
                  </div>
                  {n.memberRequest && <p>คำขอของคุณ · {n.memberRequest}</p>}
                  <p>{n.shared || "ทีมดูแลจะติดต่อกลับตามช่องทางที่คุณระบุไว้"}</p>
                  {n.status === "consent" ? (
                    <div className="row wrap">
                      <Button
                        kind="primary"
                        icon={ShieldCheck}
                        onClick={() => confirm(n.id, true)}
                      >
                        อนุญาตให้ส่งต่อ
                      </Button>
                      <Button onClick={() => confirm(n.id, false)}>
                        ไม่อนุญาต
                      </Button>
                    </div>
                  ) : n.status === "closed" ? (
                    <small>ปิดคำขอแล้ว</small>
                  ) : n.consent &&
                    n.until &&
                    Date.parse(n.until) <= Date.parse(d.now) ? (
                    <small>หมดอายุการอนุญาตเมื่อ {dateTime(n.until)} น.</small>
                  ) : n.consent && n.until ? (
                    <div className="row wrap">
                      <small>อนุญาตถึง {dateTime(n.until)} น.</small>
                      <Button onClick={() => confirm(n.id, false)}>
                        ถอนการอนุญาต
                      </Button>
                    </div>
                  ) : null}
                </section>
              ))}
            </>
          )}

          {active === "learning" && (
            <>
              {d.gradebook && <MyGrades sheet={d.gradebook} />}
              <MySurveys />
              <h2>ประวัติการเรียน</h2>
              {d.invites
                .filter(
                  (i) =>
                    i.attendance || d.marks.some((m) => m.event === i.event),
                )
                .map((i) => {
                  const mark = d.marks.find((m) => m.event === i.event);
                  return (
                    <section key={i.id}>
                      <h3>{event(i.event)}</h3>
                      <div className="row wrap">
                        {i.attendance && (
                          <>
                            <Badge value={i.attendance} />
                            <Button
                              kind="flat"
                              disabled={d.reviews.some(
                                (r) =>
                                  r.event === i.event &&
                                  r.kind === "attendance" &&
                                  r.state === "pending",
                              )}
                              onClick={() => appeal(i.event, "attendance")}
                            >
                              ทบทวนการเข้าเรียน
                            </Button>
                          </>
                        )}
                        {mark && (
                          <>
                            <b>{mark.points} คะแนน</b>
                            <Button
                              kind="flat"
                              disabled={d.reviews.some(
                                (r) =>
                                  r.event === i.event &&
                                  r.kind === "appeal" &&
                                  r.state === "pending",
                              )}
                              onClick={() => appeal(i.event, "appeal")}
                            >
                              ทบทวนคะแนน
                            </Button>
                          </>
                        )}
                      </div>
                    </section>
                  );
                })}
              {!d.marks.length && !d.invites.some((i) => i.attendance) && (
                <Empty title="ยังไม่มีประวัติการเรียน" />
              )}
              {d.reviews.map((r) => (
                <section key={r.id}>
                  <div className="section-head">
                    <h3>
                      {label(r.kind)} · {event(r.event)}
                    </h3>
                    <Badge value={r.state} />
                  </div>
                  <p>{r.text}</p>
                  {r.decision && <p>ผลพิจารณา · {r.decision}</p>}
                </section>
              ))}
            </>
          )}
          {active === "feed" && features.includes("community") && (
            <>
              <div className="section-head">
                <h2>ชุมชน</h2>
                <Button icon={PenLine} onClick={post}>
                  เขียนโพสต์
                </Button>
              </div>
              {!d.posts.length && <Empty title="ยังไม่มีโพสต์" />}
              {d.posts.map((p) => (
                <section key={p.id}>
                  <h3>{p.title}</h3>
                  <small>
                    {p.author} ·{" "}
                    {p.audience === "cohort"
                      ? "รุ่นนี้"
                      : p.audience === "global"
                        ? "ทุกรุ่น"
                        : group?.name}{" "}
                    · {dateTime(p.at)}
                  </small>
                  <p>{p.text}</p>
                </section>
              ))}
            </>
          )}
          {active === "profile" && (
            <>
              <div className="section-head">
                <h2>{me.name}</h2>
                <Button icon={PenLine} onClick={updateProfile}>
                  แก้ไขการติดต่อ
                </Button>
              </div>
              <DetailLine name="Member ID" value={me.code} />
              <DetailLine name="Student ID" value={me.student} />
              <DetailLine name="ผู้ดูแล" value={me.assigned || "รอมอบหมาย"} />
              <DetailLine name="ภาษา" value={label(me.language)} />
              <DetailLine name="ช่องทาง" value={me.preferred} />
              <DetailLine name="เวลาที่สะดวก" value={me.hours} />
              {features.includes("cards") && (
                <DetailLine
                  name="บัตรผู้เรียน"
                  value={<Badge value={me.card || "waiting"} />}
                />
              )}
              {me.certificate && (
                <DetailLine name="ใบรับรอง" value={me.certificate} />
              )}
              {group && (
                <>
                  <h3 className="spaced">กลุ่มของฉัน · {group.name}</h3>
                  {d.chat?.threads.some(
                    (t) => t.id === "class." + group.id,
                  ) && (
                    <Button
                      icon={MessageCircle}
                      onClick={() =>
                        go({
                          view: "chats",
                          tab: "groups",
                          id: "class." + group.id,
                        })
                      }
                    >
                      เข้าห้องกลุ่ม
                    </Button>
                  )}
                  {d.gradebook?.board ? (
                    <Button onClick={() => select("learning")}>
                      ดูอันดับและคะแนนกลุ่ม
                    </Button>
                  ) : (
                    [...d.teams]
                      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
                      .map((g, index) => (
                        <DetailLine
                          key={g.id}
                          name={
                            (g.score === undefined ? "" : index + 1 + ". ") +
                            g.name
                          }
                          value={
                            g.score === undefined
                              ? g.published + " คน"
                              : g.score + " คะแนน"
                          }
                        />
                      ))
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
