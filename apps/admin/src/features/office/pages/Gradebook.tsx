import { useState } from "react";
import {
  ClipboardCheck,
  Trophy,
  Send,
  Settings2,
  Users,
  UsersRound,
  ChevronRight,
  X,
} from "lucide-react";
import type {
  Decision,
  Gradebook,
  LessonGrade,
  Transcript,
  LeagueEntry,
  TeamBoard,
  LessonRule,
  GradingRule,
} from "@c2t/types/office";
import { byId, dateTime, day, label, useOffice, reason } from "../lib/context";
import { personName, useActions } from "../lib/work";
import {
  Button,
  Header,
  Tabs,
  Empty,
  IconButton,
  DetailLine,
  PeopleList,
} from "../components/Controls";
import "./gradebook.css";

export function GradeTabs() {
  const { q, go } = useOffice();
  return (
    <Tabs
      active={q.tab || (q.event ? "individual" : "matrix")}
      onChange={(tab) =>
        go({
          view: "scores",
          tab,
          event: tab === "individual" || tab === "team" ? q.event : undefined,
        })
      }
      tabs={[
        { id: "matrix", label: "ผลสะสม", icon: ClipboardCheck },
        { id: "individual", label: "คะแนนรายคาบ", icon: Users },
        { id: "league", label: "อันดับกลุ่ม", icon: Trophy },
        { id: "team", label: "ประเมินงานกลุ่ม", icon: UsersRound },
        { id: "policy", label: "เกณฑ์และน้ำหนัก", icon: Settings2 },
      ]}
    />
  );
}
function held(x?: LessonGrade) {
  return (
    !x?.evidence ||
    (!!x.issue && !["ตรวจร่างใหม่", "หลักฐานเปลี่ยน"].includes(x.issue))
  );
}
function score(x?: Decision) {
  return x
    ? Math.min(100, x.base + x.conduct + (x.evidence?.extra || 0))
    : undefined;
}
function cell(x: LessonGrade) {
  if (x.issue === "ลา · ไม่นับ") return "ลา";
  if (x.issue && x.issue !== "รอปิดเช็กชื่อ") return "ตรวจ";
  if (x.proposal) return (score(x.proposal) ?? "—") + " *";
  return x.release
    ? score(x.release)
    : x.evidence
      ? "แนะ " + x.evidence.recommended
      : "—";
}

export function GradeHome({ sheet }: { sheet: Gradebook }) {
  const { q } = useOffice();
  return (
    <>
      <Header />
      <GradeTabs />
      {q.tab === "policy" ? (
        <Settings sheet={sheet} />
      ) : q.tab === "league" ? (
        <League sheet={sheet} />
      ) : (
        <Matrix sheet={sheet} />
      )}
    </>
  );
}

function Matrix({ sheet }: { sheet: Gradebook }) {
  const { d, q, go, patch } = useOffice();
  const { simple } = useActions();
  const [search, find] = useState("");
  const [filter, set] = useState("all");
  const rows = sheet.transcripts.filter(
    (r) =>
      personName(d, r.person).toLowerCase().includes(search.toLowerCase()) &&
      (filter === "all" ||
        (filter === "hold" && r.hold.length > 0) ||
        (filter === "eligible" && !r.hold.length && !r.certified) ||
        (filter === "ready" && r.certified)),
  );
  const events = sheet.programme.filter((s) => s.weight > 0);
  const current =
    events.find((x) => x.event === q.event) ??
    events
      .filter((s) => byId(d.meetings, s.event)?.checkin === "closed")
      .at(-1) ??
    events[0];
  const event = current?.event;
  const meeting = byId(d.meetings, event);
  const get = (t: Transcript, key = event) =>
    t.lessons.find((x) => x.event === key);
  const create = rows.filter((t) => {
    const x = get(t);
    return !held(x) && ((!x?.proposal && !x?.release) || !!x?.issue);
  });
  const publish = rows.filter((t) => {
    const x = get(t);
    return !!x?.proposal && !x.issue;
  });
  const approve = rows.filter((t) => !t.hold.length && !t.certified);
  const track = sheet.transcripts.find((t) => t.person === q.id);
  function prepare(batch: Transcript[]) {
    simple(
      "score.prepare",
      {
        title: "เตรียมร่างจากหลักฐาน",
        note: (
          <>
            <p>
              {meeting?.title} · {batch.length} คน · เกณฑ์รุ่นที่{" "}
              {sheet.policy.version || "ทดลอง"}
            </p>
            <p>เก็บเป็นร่างให้ตรวจ ระบบคงผลเดิมที่ประกาศไว้จนกว่าจะประกาศใหม่</p>
            <PeopleList
              names={batch.map((t) => {
                const x = get(t)!;
                const e = x.evidence!;
                return (
                  personName(d, t.person) +
                  " · " +
                  label(e.status) +
                  " " +
                  e.recommended +
                  " · แบบสำรวจ +" +
                  e.extra +
                  (x.release ? " · เดิม " + score(x.release) : "")
                );
              })}
            />
          </>
        ),
        fields: [
          {
            ...reason,
            label: "เหตุผลการปรับร่าง",
            optional: !batch.some(
              (t) => !!get(t)?.release || get(t)?.proposal?.conduct,
            ),
          },
        ],
        submit: "เตรียมร่าง " + batch.length + " คน",
      },
      { event, rows: batch.map((t) => ({ person: t.person })) },
    );
  }
  function release(batch: Transcript[]) {
    simple(
      "score.publish",
      {
        title: "ประกาศผลและแจ้งสมาชิก",
        note: (
          <>
            <p>
              {meeting?.title} · เกณฑ์รุ่นที่ {sheet.policy.version || "ทดลอง"}
            </p>
            <PeopleList
              names={batch.map(
                (t) =>
                  personName(d, t.person) +
                  " · " +
                  score(get(t)?.proposal) +
                  " คะแนน",
              )}
            />
          </>
        ),
        submit: "ประกาศ " + batch.length + " คน",
      },
      { event, rows: batch.map((t) => ({ person: t.person })) },
    );
  }
  function certify(batch: Transcript[]) {
    simple(
      "grade.certify",
      {
        title: "รับรองผลสะสม",
        note: (
          <>
            <p>เฉพาะผู้ผ่านเกณฑ์ทั้งการเข้าร่วมและคะแนนที่ไม่มีงานทบทวนค้าง</p>
            <PeopleList
              names={batch.map(
                (t) => personName(d, t.person) + " · " + t.total + " คะแนน",
              )}
            />
          </>
        ),
        submit: "รับรอง " + batch.length + " คน",
      },
      { ids: batch.map((t) => t.person) },
    );
  }
  return (
    <>
      <div className="grade-bar">
        <input
          type="search"
          aria-label="ค้นหาผู้เรียน"
          placeholder="ค้นหาผู้เรียน"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <select
          aria-label="กรองผลสะสม"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          <option value="all">ทุกสถานะ</option>
          <option value="hold">ยังไม่พร้อมรับรอง</option>
          <option value="eligible">รอรับรอง</option>
          <option value="ready">รับรองแล้ว</option>
        </select>
        <select
          aria-label="คาบที่จัดการ"
          value={event || ""}
          onChange={(e) =>
            patch({ event: e.target.value, tab: "matrix", id: undefined })
          }
        >
          {events.map((x) => {
            const m = byId(d.meetings, x.event);
            return (
              <option value={x.event} key={x.event}>
                {day(m?.starts)} · {m?.title}
              </option>
            );
          })}
        </select>
        {create.length > 0 && (
          <Button kind="primary" onClick={() => prepare(create)}>
            เตรียมร่าง {create.length} คน
          </Button>
        )}
        {publish.length > 0 && (
          <Button kind="primary" icon={Send} onClick={() => release(publish)}>
            ประกาศ {publish.length} คน
          </Button>
        )}
        {approve.length > 0 && (
          <Button onClick={() => certify(approve)}>
            รับรอง {approve.length} คน
          </Button>
        )}
      </div>
      {!events.length ? (
        <Empty
          title="ยังไม่มีคาบที่นับคะแนน"
          action={
            <Button onClick={() => go({ view: "scores", tab: "policy" })}>
              กำหนดคาบที่นับผล
            </Button>
          }
        />
      ) : (
        <>
          <div className="grade-caption">
            ผลสะสมจากคาบที่ประกาศแล้ว · แนะ = คะแนนจากหลักฐาน · * รอประกาศ · —
            ยังไม่มีผล · เลือกช่องเพื่อตรวจหลักฐาน
            {meeting &&
              meeting.checkin !== "closed" &&
              " · คาบที่เลือกยังไม่ปิดเช็กชื่อ"}
          </div>
          <div className="grade-area">
            <div className="grade-table">
              <table className="op-grid">
                <thead>
                  <tr>
                    <th>ผู้เรียน ({rows.length})</th>
                    {events.map((r, i) => {
                      const m = byId(d.meetings, r.event);
                      return (
                        <th
                          className={r.event === event ? "current" : ""}
                          key={r.event}
                        >
                          <button
                            title={m?.title}
                            onClick={() =>
                              patch({
                                event: r.event,
                                tab: "matrix",
                                id: undefined,
                              })
                            }
                          >
                            ครั้ง {i + 1}
                            <small>{day(m?.starts)}</small>
                          </button>
                        </th>
                      );
                    })}
                    <th>มาเรียน</th>
                    <th>หลัก</th>
                    <th>สำรวจ</th>
                    <th>จิตพิสัย</th>
                    <th>รวม</th>
                    <th>ใบรับรอง</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => (
                    <tr
                      key={t.person}
                      className={q.id === t.person ? "picked" : ""}
                    >
                      <td>
                        <button
                          onClick={() =>
                            patch({ tab: "matrix", id: t.person, event })
                          }
                        >
                          {personName(d, t.person)}
                        </button>
                      </td>
                      {events.map((r) => {
                        const x = get(t, r.event);
                        return (
                          <td
                            key={r.event}
                            className={r.event === event ? "current" : ""}
                          >
                            {!x ? (
                              <span className="muted" title="ไม่ได้อยู่ในรายชื่อคาบนี้">
                                ไม่เกี่ยวข้อง
                              </span>
                            ) : (
                              <button
                                onClick={() =>
                                  patch({
                                    tab: "matrix",
                                    id: t.person,
                                    event: r.event,
                                  })
                                }
                                aria-label={
                                  personName(d, t.person) +
                                  " " +
                                  byId(d.meetings, r.event)?.title
                                }
                                className={
                                  x.issue && x.issue !== "รอปิดเช็กชื่อ"
                                    ? "warning"
                                    : x.proposal || !x.release
                                      ? "pending"
                                      : ""
                                }
                              >
                                {cell(x)}
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td>
                        {t.attended} / {t.sessions}
                      </td>
                      <td>{t.base ?? "—"}</td>
                      <td>{t.base == null ? "—" : "+" + t.survey}</td>
                      <td>{t.base == null ? "—" : "+" + t.conduct}</td>
                      <td>
                        <strong>{t.total ?? "—"}</strong>
                      </td>
                      <td>
                        <button
                          title={t.hold.join(" · ")}
                          onClick={() =>
                            patch({ tab: "matrix", id: t.person, event })
                          }
                        >
                          {t.certified ? "รับรองแล้ว" : t.hold[0] || "พร้อมรับรอง"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <Empty title="ไม่พบผู้เรียนตามตัวกรอง" />}
            </div>
            {track && (
              <aside className="grade-panel" aria-label="หลักฐานคะแนน">
                <div className="survey-line">
                  <h2>{personName(d, track.person)}</h2>
                  <IconButton
                    title="ปิดหลักฐาน"
                    icon={X}
                    onClick={() => patch({ id: undefined })}
                  />
                </div>
                <h3>{meeting?.title}</h3>
                <Proof item={get(track)} />
                <div className="op-actions">
                  {create.includes(track) && (
                    <Button onClick={() => prepare([track])}>
                      เตรียมร่างรายคน
                    </Button>
                  )}
                  {publish.includes(track) && (
                    <Button kind="primary" onClick={() => release([track])}>
                      ประกาศผลรายคน
                    </Button>
                  )}
                  <Button
                    onClick={() =>
                      go({
                        view: "scores",
                        tab: "individual",
                        event,
                        query: personName(d, track.person),
                      })
                    }
                  >
                    แก้คะแนนรายคาบ
                  </Button>
                </div>
                <h3>ผลสะสม · {track.total ?? "—"}</h3>
                <p>
                  {track.hold.join(" · ") ||
                    (track.certified ? "รับรองแล้ว" : "พร้อมรับรอง")}
                </p>
                {approve.includes(track) && (
                  <Button onClick={() => certify([track])}>รับรองผล</Button>
                )}
                {track.hold.includes("รอทบทวน") && (
                  <Button onClick={() => go({ view: "reviews" })}>
                    ไปที่เรื่องรอตรวจ
                  </Button>
                )}
              </aside>
            )}
          </div>
        </>
      )}
    </>
  );
}
function Proof({ item }: { item?: LessonGrade }) {
  const { d } = useOffice();
  if (!item) return <p>ไม่ได้อยู่ในรายชื่อคาบนี้</p>;
  const e = item.evidence;
  const decision = item.proposal || item.release;
  return (
    <div className="grade-proof">
      {item.issue && <p className="warning">{item.issue}</p>}
      {e && (
        <>
          <DetailLine
            name="เวลาเข้าเรียน"
            value={
              label(e.status) + (e.checked ? " · " + dateTime(e.checked) : "")
            }
          />
          <DetailLine name="แนะนำ" value={e.recommended + " / 100"} />
          <DetailLine name="น้ำหนัก" value={e.weight + " เท่า"} />
          <DetailLine name="แบบสำรวจ" value={"+" + e.extra} />
          {e.credited.map((x) => (
            <p key={x.round}>
              {x.title} · +{x.value}
            </p>
          ))}
        </>
      )}
      {decision && (
        <>
          <DetailLine name="คะแนนหลัก" value={decision.base} />
          <DetailLine name="จิตพิสัย" value={"+" + decision.conduct} />
          <DetailLine
            name="ผู้แก้"
            value={
              decision.by === d.context.id
                ? d.context.name
                : byId(d.staff, decision.by)?.name || decision.by || "บันทึกเดิม"
            }
          />
          <p>{decision.reason}</p>
        </>
      )}
      {item.release && <p>ผลที่สมาชิกเห็น · {score(item.release)}</p>}
      {!!item.history?.length && (
        <details>
          <summary>ประวัติการประกาศ ({item.history.length})</summary>
          {item.history.map((x, i) => (
            <p key={i}>
              {dateTime(x.releasedAt)} · {score(x)} คะแนน · {x.reason}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

const controls = [
  ["threshold", "คะแนนขั้นต่ำเพื่อรับรอง", 0, 100],
  ["minPresence", "เข้าเรียนจริงขั้นต่ำ (%)", 0, 100],
  ["late", "คะแนนหลักเมื่อมาสาย", 0, 100],
  ["perSession", "เพดานแบบสำรวจต่อคาบ", 0, 10],
  ["maxBonus", "คะแนนเสริมรวมสูงสุด", 0, 100],
  ["attendanceWeight", "น้ำหนักการเข้าเรียน", 0, 100],
  ["hostWeight", "น้ำหนักการเป็นเจ้าภาพ", 0, 100],
  ["visitorWeight", "น้ำหนักผู้ร่วมงาน", 0, 100],
  ["hostGoal", "จำนวนงานที่ตั้งเป้า", 1, 1000],
  ["visitorGoal", "เป้าผู้ร่วมงานสะสม", 1, 100000],
] as const;
function Settings({ sheet }: { sheet: Gradebook }) {
  const { d, edit, run, busy } = useOffice();
  const [v, set] = useState<GradingRule>(sheet.policy);
  const [changed, mark] = useState<LessonRule>();
  const sum =
    Number(v.attendanceWeight) + Number(v.hostWeight) + Number(v.visitorWeight);
  const invalid =
    sum !== 100 ||
    Number(v.perSession) > Number(v.maxBonus) ||
    controls.some(
      ([key, , min, max]) =>
        !Number.isInteger(v[key]) || v[key] < min || v[key] > max,
    );
  const check = (r: GradingRule) =>
    sheet.transcripts.filter(
      (t) =>
        t.total !== undefined &&
        t.total >= r.threshold &&
        t.sessions &&
        (t.attended * 100) / t.sessions >= r.minPresence,
    ).length;
  const sample = Math.min(
    100,
    Math.round(((800 + Number(v.late) * 2) * 100) / 12) / 100 +
      Math.min(v.maxBonus, Math.min(v.perSession, 1) * 8 + 2),
  );
  const confirm = () =>
    edit({
      title: "บันทึกเกณฑ์ฉบับใหม่",
      note: (
        <>
          <p>
            {d.cohort.label} · ฉบับที่ {sheet.policy.version + 1}
          </p>
          <p>
            จากยอดประกาศปัจจุบัน มี {check(v)} คนที่ถึงเกณฑ์คะแนนและการมาเรียน เทียบกับเดิม{" "}
            {check(sheet.policy)} คน ผลนี้ยังไม่รวมการคำนวณใหม่หรืองานที่ต้องทบทวน
          </p>
          <p>ระบบจะให้ตรวจผลที่อิงเกณฑ์เก่าก่อนรับรองครั้งต่อไป</p>
        </>
      ),
      fields: [reason],
      submit: "ยืนยันเกณฑ์",
      save: async (data) => {
        const res = await run("score.policy", { ...v, ...data });
        if (res) set({ ...v, version: v.version + 1 });
        return res;
      },
    });
  const inputs = (start: number, end: number) => (
    <div className="grade-fields">
      {controls.slice(start, end).map(([key, name, min, max]) => (
        <label key={key}>
          {name}
          <input
            type="number"
            min={min}
            max={max}
            value={Number.isNaN(v[key]) ? "" : v[key]}
            onChange={(e) => set({ ...v, [key]: e.target.valueAsNumber })}
          />
        </label>
      ))}
    </div>
  );
  function saveLesson(change: LessonRule) {
    edit({
      title: byId(d.meetings, change.event)?.title || "ตั้งค่าคาบ",
      note:
        "น้ำหนัก " +
        change.weight +
        " · เจ้าภาพ " +
        change.hosts
          .map(
            (h) =>
              (byId(d.teams, h.group)?.name || "กลุ่ม") + " " + h.share + "%",
          )
          .join(" / "),
      fields: [reason],
      submit: "บันทึกคาบ",
      save: async (x) => {
        const result = await run("score.lesson", { ...change, ...x });
        if (result) mark(undefined);
        return result;
      },
    });
  }
  return (
    <div className="scroll-page">
      <div className="grade-rules">
        <div className="survey-line">
          <h2>เกณฑ์รายบุคคล</h2>
          <span className="muted">
            {sheet.policy.version
              ? "ฉบับ " +
                sheet.policy.version +
                " · " +
                dateTime(sheet.policy.at)
              : "ค่าเริ่มต้นสำหรับทดสอบ"}
          </span>
          <Button kind="primary" disabled={busy || invalid} onClick={confirm}>
            ตรวจผลก่อนบันทึก
          </Button>
        </div>
        {inputs(0, 5)}
        <div className="grade-bar">
          <label>
            เมื่อได้รับอนุญาตให้ลา{" "}
            <select
              value={v.leave}
              onChange={(e) =>
                set({ ...v, leave: e.target.value as GradingRule["leave"] })
              }
            >
              <option value="exclude">ไม่นับคาบนั้น</option>
              <option value="count">นับเป็น 0 คะแนน</option>
            </select>
          </label>
        </div>
        <p>
          เฉลี่ยคะแนนหลักตามน้ำหนักในคาบที่มีรายชื่อ ตรงเวลาได้ 100 ขาดได้ 0
          คะแนนเสริมรวมจากการตอบแบบสำรวจและจิตพิสัย ผลสุทธิสูงสุด 100
        </p>
        <div className="op-note">
          ตัวอย่าง 12 คาบ มา 8 สาย 2 ขาด 2 ตอบแบบ 8 คาบ คาบละ 1 คะแนน จิตพิสัย 2 ·
          รวม {invalid ? "—" : round2(sample)} คะแนน
        </div>
        <h2>เกณฑ์อันดับกลุ่ม</h2>
        {inputs(5, 10)}
        <p className={invalid ? "warning" : ""}>
          รวมน้ำหนัก {sum || 0} / 100 ·
          สัดส่วนการเข้าเรียนคิดจากรายชื่อประจำกลุ่มวันที่เปิดเช็กชื่อ ไม่นับงานยกเลิก
        </p>
        {invalid && (
          <div role="alert" className="op-alert">
            ตรวจน้ำหนักรวมและคะแนนเสริมต่อคาบ ต้องอยู่ในเพดานของรุ่น
          </div>
        )}
        <h2>คาบที่นับคะแนนและกลุ่มเจ้าภาพ</h2>
        <p>
          น้ำหนัก 0 จะไม่นับคะแนนส่วนบุคคลและการมาเรียนของกลุ่ม
          ระบุเจ้าภาพเพื่อให้เครดิตการจัดงานได้
        </p>
        {sheet.programme.map((r) => (
          <div key={r.event}>
            <button
              className="survey-row"
              onClick={() =>
                mark(
                  changed?.event === r.event
                    ? undefined
                    : { ...r, hosts: r.hosts.slice() },
                )
              }
            >
              <span>
                {byId(d.meetings, r.event)?.title}
                <small>
                  {r.hosts
                    .map(
                      (t) => byId(d.teams, t.group)?.name + " " + t.share + "%",
                    )
                    .join(" / ") || "ทีมหลักสูตร"}
                </small>
              </span>
              <span>{r.weight ? "น้ำหนัก " + r.weight : "ไม่นับคาบ"}</span>
              <ChevronRight size={15} />
            </button>
            {changed?.event === r.event && (
              <div className="grade-lesson">
                <label>
                  น้ำหนักคาบ
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={changed.weight}
                    onChange={(e) =>
                      mark({ ...changed, weight: Number(e.target.value) })
                    }
                  />
                </label>
                <p>ส่วนแบ่งเจ้าภาพรวมกัน 100% เว้นว่างถ้าทีมหลักสูตรเป็นผู้จัด</p>
                <div className="grade-fields">
                  {d.teams
                    .filter((t) => t.published)
                    .map((t) => (
                      <label key={t.id}>
                        {t.name} (%)
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={
                            changed.hosts.find((h) => h.group === t.id)
                              ?.share || ""
                          }
                          placeholder="0"
                          onChange={(e) => {
                            const share = Number(e.target.value);
                            const hosts = changed.hosts.filter(
                              (h) => h.group !== t.id,
                            );
                            if (share) hosts.push({ group: t.id, share });
                            mark({ ...changed, hosts });
                          }}
                        />
                      </label>
                    ))}
                </div>
                <div className="survey-line">
                  <span>
                    รวม {changed.hosts.reduce((n, h) => n + h.share, 0)}%
                  </span>
                  <Button
                    disabled={
                      busy ||
                      (!!changed.hosts.length &&
                        changed.hosts.reduce((n, h) => n + h.share, 0) !== 100)
                    }
                    kind="primary"
                    onClick={() => saveLesson(changed)}
                  >
                    ตรวจคาบนี้
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
        {sheet.policies.length > 0 && (
          <>
            <h2>ประวัติเกณฑ์</h2>
            {sheet.policies.map((x) => (
              <details key={x.version}>
                <summary>
                  ฉบับ {x.version} · {dateTime(x.at)} · {x.reason}
                </summary>
                <p>
                  {controls
                    .map(([key, name]) => name + " " + x[key])
                    .join(" · ")}
                </p>
              </details>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
function round2(v: number) {
  return Math.round(v * 100) / 100;
}
function League({ sheet }: { sheet: Gradebook }) {
  const { d, q, patch } = useOffice();
  const { simple } = useActions();
  const tab = q.kind || "current";
  const board =
    tab === "published"
      ? sheet.board
      : tab === "pending"
        ? sheet.proposed
        : undefined;
  const rows = board?.rows ?? sheet.preview ?? [];
  const myself = sheet.proposed?.by === d.context.id;
  const act = (approve: boolean) =>
    simple(approve ? "team.confirm" : "team.propose", {
      title: approve ? "ตรวจและประกาศอันดับ" : "ส่งอันดับให้ผู้ตรวจอีกคน",
      note: (
        <>
          <p>
            {d.cohort.label} · {rows.length} กลุ่ม{" "}
            {sheet.proposed && !approve ? "· แทนที่รายการรอตรวจเดิม" : ""}
          </p>
          <PeopleList
            names={rows.map((r) => r.name + " · " + (r.points ?? "ไม่มีผล"))}
          />
        </>
      ),
      fields: [reason],
      submit: approve ? "ประกาศและแจ้งสมาชิก" : "ส่งให้ตรวจ",
    });
  return (
    <div className="scroll-page">
      <div className="grade-bar">
        <select
          aria-label="ชุดคะแนนกลุ่ม"
          value={tab}
          onChange={(e) => patch({ kind: e.target.value, id: undefined })}
        >
          <option value="current">คำนวณจากหลักฐานล่าสุด</option>
          {sheet.proposed && <option value="pending">รอผู้ตรวจ</option>}
          {sheet.board && <option value="published">ที่สมาชิกเห็น</option>}
        </select>
        {tab === "current" && (
          <Button
            disabled={!rows.some((r) => r.rank)}
            kind="primary"
            onClick={() => act(false)}
          >
            ส่งตรวจอันดับ
          </Button>
        )}
        {sheet.proposed &&
          tab !== "published" &&
          (myself ? (
            <span>รอ Director หรือ Root อีกคนตรวจ</span>
          ) : (
            <Button
              kind="primary"
              disabled={sheet.stale}
              onClick={() => act(true)}
            >
              ตรวจและประกาศอันดับ
            </Button>
          ))}
      </div>
      {(sheet.stale || sheet.boardChanged) && (
        <div className="op-alert">
          มีหลักฐานเปลี่ยน ตรวจอันดับใหม่และส่งให้ผู้อนุมัติอีกครั้ง ผลที่สมาชิกเห็นยังคงเดิม
        </div>
      )}
      <div className="grade-caption">
        นับคนที่มาจริงครั้งเดียวต่องาน ยกเว้นกลุ่มเจ้าภาพ แบ่งเครดิตตามสัดส่วนผู้จัด ·
        คลิกกลุ่มเพื่อดูที่มา
      </div>
      {board && (
        <p className="op-note">
          {dateTime(board.released || board.at)} · {board.reason}
        </p>
      )}
      <div className="op-tablewrap">
        <table className="op-grid">
          <thead>
            <tr>
              <th>กลุ่ม</th>
              <th>อันดับ</th>
              <th>มา / สิทธิ์</th>
              <th>เข้าเรียน</th>
              <th>จัดงาน</th>
              <th>ผู้เข้าร่วม</th>
              <th>รวม</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.group} className={q.id === g.group ? "picked" : ""}>
                <td>
                  <button
                    className="op-link"
                    onClick={() => patch({ id: g.group })}
                  >
                    {g.name}
                  </button>
                </td>
                <td>{g.rank ?? "—"}</td>
                <td>
                  {g.attended} / {g.places}
                </td>
                <td>{g.attendancePoints}</td>
                <td>
                  {g.hostPoints} ({g.hosts} งาน)
                </td>
                <td>
                  {g.guestPoints} ({g.guests})
                </td>
                <td>
                  <strong>{g.points ?? "—"}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <Empty title="ยังไม่มีกลุ่มที่เผยแพร่" />}
      {rows
        .filter((x) => x.group === q.id)
        .map((x) => (
          <GroupDetail key={x.group} g={x} rule={board?.rule ?? sheet.policy} />
        ))}
    </div>
  );
}
function GroupDetail({ g, rule }: { g: LeagueEntry; rule: GradingRule }) {
  return (
    <div className="grade-proof op-pad">
      <h3>
        {g.name} · {g.points ?? "—"} / 100
      </h3>
      <p>
        เข้าเรียน {g.attended}/{g.places} · {g.attendancePoints} จาก{" "}
        {rule.attendanceWeight} คะแนน
      </p>
      <p>
        จัด {g.hosts}/{rule.hostGoal} งาน · {g.hostPoints} จาก {rule.hostWeight}{" "}
        คะแนน
      </p>
      <p>
        เครดิตผู้มาร่วม {g.guests}/{rule.visitorGoal} · {g.guestPoints} จาก{" "}
        {rule.visitorWeight} คะแนน
      </p>
      {g.events.map((h) => (
        <div key={h.event} className="survey-row">
          <span>{h.title}</span>
          <span>
            {h.visitors} คน · ส่วนแบ่ง {h.share}%
          </span>
        </div>
      ))}
    </div>
  );
}
export function MyGrades({ sheet }: { sheet: Gradebook }) {
  const me = sheet.transcripts[0];
  const rule = sheet.policy;
  if (!me) return null;
  return (
    <>
      <h2>คะแนนของฉัน</h2>
      <section className="grade-proof">
        <h3>
          {me.total === undefined
            ? "ยังไม่มีผลที่ประกาศ"
            : me.total + " / 100 คะแนน"}
        </h3>
        <p>
          มาเรียน {me.attended} จาก {me.sessions} คาบ · ขั้นต่ำ {rule.minPresence}%
        </p>
        {me.base !== undefined && (
          <>
            <p>
              คะแนนหลักเฉลี่ย {me.base} · แบบสำรวจ +{me.survey} · จิตพิสัย +
              {me.conduct}
            </p>
            <p>
              นับคะแนนเสริม {me.bonus} จากเพดาน {rule.maxBonus} · ผ่านที่{" "}
              {rule.threshold} คะแนน
            </p>
          </>
        )}
        <p>
          {me.certified
            ? "รับรองแล้ว"
            : me.hold
                .map((x) => (x === "รอประกาศผล" ? "รอผลเพิ่มเติม" : x))
                .join(" · ") || "รอการรับรอง"}
        </p>
        {me.lessons
          .filter((l) => l.release)
          .map((l) => (
            <MyEvidence key={l.event} item={l} />
          ))}
      </section>
      {sheet.board && <MemberRanking board={sheet.board} />}
    </>
  );
}
function MyEvidence({ item }: { item: LessonGrade }) {
  const { d } = useOffice();
  const result = item.release!;
  const e = result.evidence;
  return (
    <details className="survey-history">
      <summary>
        <span>{byId(d.meetings, item.event)?.title}</span>
        {score(result)} คะแนน
      </summary>
      <p>
        {e ? label(e.status) + " · น้ำหนัก " + e.weight : "ผลเดิม"} · คะแนนหลัก{" "}
        {result.base} · จิตพิสัย +{result.conduct}
      </p>
      {e?.credited.map((y) => (
        <p key={y.round}>
          {y.title} · +{y.value}
        </p>
      ))}
      {e && (
        <p>
          เครดิตแบบสำรวจหลังใช้เพดาน +{e.extra} · เกณฑ์ฉบับ {e.version || "ทดลอง"}
        </p>
      )}
    </details>
  );
}
function MemberRanking({ board }: { board: TeamBoard }) {
  return (
    <>
      <h2>อันดับกลุ่ม</h2>
      <section>
        {board.rows.map((g) => (
          <details className="survey-history" key={g.group}>
            <summary>
              <span>
                {g.rank ?? "—"}. {g.name}
              </span>
              <b>{g.points ?? "—"}</b>
            </summary>
            <GroupDetail g={g} rule={board.rule} />
          </details>
        ))}
        <small>อัปเดต {dateTime(board.released)} · ไม่นับรวมในคะแนนรายบุคคล</small>
      </section>
    </>
  );
}
