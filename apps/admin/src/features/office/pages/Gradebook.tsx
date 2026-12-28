import { AdminSelect } from "@/components/ui/AdminSelect";
import { Disclosure } from "@/components/ui/Disclosure";
import {
  Group,
  Drawer,
  Divider,
  Table as MantineTable,
  UnstyledButton,
  NumberInput,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { useRef, useState } from "react";
import {
  ClipboardCheck,
  Trophy,
  Send,
  Settings2,
  Users,
  UsersRound,
  ChevronRight,
  FilePenLine,
  Check,
  TriangleAlert,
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
  Name,
  SearchBox,
  DetailLine,
  PeopleList,
} from "../components/Controls";
import "./gradebook.css";

export function GradeTabs() {
  const { q, go, can } = useOffice();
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
      ].filter(
        (t) => can("score.policy") || ["matrix", "individual"].includes(t.id),
      )}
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
const marks = {
  suggested: { label: "คะแนนแนะนำ", icon: null },
  draft: { label: "รอประกาศ", icon: FilePenLine },
  released: { label: "ประกาศแล้ว", icon: Check },
  review: { label: "ต้องตรวจ", icon: TriangleAlert },
};
function needsReview(x?: LessonGrade) {
  return !!x?.issue && !["รอปิดเช็กชื่อ", "ลา · ไม่นับ"].includes(x.issue);
}
function canPrepare(x?: LessonGrade) {
  return !held(x) && ((!x?.proposal && !x?.release) || !!x?.issue);
}
function canPublish(x?: LessonGrade) {
  return !!x?.proposal && !x.issue;
}
function lessonMark(x: LessonGrade): {
  kind?: keyof typeof marks;
  value: string | number;
  description: string;
} {
  if (x.issue === "ลา · ไม่นับ") return { value: "ลา", description: x.issue };
  if (needsReview(x))
    return { kind: "review", value: "ตรวจ", description: x.issue! };
  const kind = x.proposal ? "draft" : x.release ? "released" : "suggested";
  const value = score(x.proposal || x.release) ?? x.evidence?.recommended;
  if (value == null)
    return { value: "—", description: x.issue || "ยังไม่มีคะแนน" };
  return { kind, value, description: marks[kind].label + " " + value };
}
function Mark({
  kind,
  value,
}: {
  kind?: keyof typeof marks;
  value?: string | number;
}) {
  if (!kind) return <span className="muted">{value}</span>;
  const { icon: Icon, label } = marks[kind];
  return (
    <span className={"grade-mark " + kind}>
      {Icon && <Icon size={13} aria-hidden />}
      {value ?? label}
    </span>
  );
}
function certification(t: Transcript) {
  return t.certified ? "รับรองแล้ว" : t.hold[0] || "พร้อมรับรอง";
}

export function GradeHome({ sheet }: { sheet: Gradebook }) {
  const { q, d, can } = useOffice();
  const { simple } = useActions();
  return (
    <>
      <Header>
        {can("score.release") &&
          d.cohort.scoreMode === "end" &&
          !d.cohort.scoreReleased && (
            <Button
              kind="primary"
              onClick={() =>
                simple("score.release", {
                  title: "เปิดผลคะแนนเมื่อจบรุ่น",
                  note: "สมาชิกแต่ละคนจะเห็นเฉพาะผลที่ประกาศของตัวเอง",
                  fields: [],
                  submit: "เปิดผลให้สมาชิก",
                })
              }
            >
              เปิดผลเมื่อจบรุ่น
            </Button>
          )}
      </Header>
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
  const { d, q, go, patch, can, editing } = useOffice();
  const { simple } = useActions();
  const [search, find] = useState("");
  const [filter, set] = useState("all");
  const { ref, width } = useElementSize();
  const opener = useRef<HTMLButtonElement | null>(null);
  const [origin, setOrigin] = useState<string>();
  const events = sheet.programme.filter((s) => s.weight > 0);
  // Inspecting another cell must not change the batch or lose the filtered row.
  const selected = q.id && origin ? origin : q.event;
  const current = selected
    ? events.find((x) => x.event === selected)
    : (events
        .filter((s) => byId(d.meetings, s.event)?.checkin === "closed")
        .at(-1) ?? events[0]);
  const event = current?.event;
  const meeting = byId(d.meetings, event);
  const get = (t: Transcript, key = event) =>
    t.lessons.find((x) => x.event === key);
  const needle = search.trim().toLowerCase();
  const rows = sheet.transcripts.filter((r) => {
    const student = byId(d.people, r.person)?.student || "";
    if (
      !personName(d, r.person).toLowerCase().includes(needle) &&
      !student.toLowerCase().includes(needle)
    )
      return false;
    if (filter === "review") return needsReview(get(r));
    if (filter === "draft") return canPublish(get(r));
    if (filter === "hold") return r.hold.length > 0;
    if (filter === "eligible") return !r.hold.length && !r.certified;
    if (filter === "ready") return r.certified;
    return true;
  });
  const create = rows.filter((t) => canPrepare(get(t)));
  const publish = rows.filter((t) => canPublish(get(t)));
  const approve = rows.filter((t) => !t.hold.length && !t.certified);
  const track = current && rows.find((t) => t.person === q.id);
  const detailEvent = q.event ?? event;
  const item = track && get(track, detailEvent);
  // Keep the learner and total in view. Other lessons remain in the picker.
  const available = width || 900;
  const compact = available < 660;
  const personWidth = compact
    ? 182
    : Math.max(170, Math.min(295, available * 0.23));
  const totalWidth = compact ? 66 : 76;
  const attendanceWidth = compact ? 0 : 78;
  const statusWidth = compact ? 0 : 146;
  const lessonSpace =
    available - personWidth - totalWidth - attendanceWidth - statusWidth;
  const count = Math.max(1, Math.floor(lessonSpace / (compact ? 68 : 58)));
  const index = current ? events.indexOf(current) : 0;
  const start = Math.max(
    0,
    Math.min(index - Math.floor(count / 2), events.length - count),
  );
  const visible = events.slice(start, start + count);
  const choices = events.map((x, i) => {
    const m = byId(d.meetings, x.event);
    return {
      value: x.event,
      label:
        "คาบ " +
        (i + 1) +
        " · " +
        day(m?.starts) +
        " · " +
        (m?.title || "ไม่พบกิจกรรม"),
    };
  });
  function select(key: string) {
    setOrigin(undefined);
    patch({ event: key, tab: "matrix", id: undefined });
  }
  function inspect(t: Transcript, from: HTMLButtonElement, key = event) {
    opener.current = from;
    setOrigin(event);
    patch({ tab: "matrix", id: t.person, event: key });
  }
  function prepare(batch: Transcript[], key = event) {
    simple(
      "score.prepare",
      {
        title: "เตรียมร่างจากหลักฐาน",
        note: (
          <>
            <p>
              {byId(d.meetings, key)?.title} · {batch.length} คน · เกณฑ์รุ่นที่{" "}
              {sheet.policy.version || "ทดลอง"}
            </p>
            <p>เก็บเป็นร่างให้ตรวจ ระบบคงผลเดิมที่ประกาศไว้จนกว่าจะประกาศใหม่</p>
            <PeopleList
              names={batch.map((t) => {
                const x = get(t, key)!;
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
              (t) => !!get(t, key)?.release || get(t, key)?.proposal?.conduct,
            ),
          },
        ],
        submit: "เตรียมร่าง " + batch.length + " คน",
      },
      { event: key, rows: batch.map((t) => ({ person: t.person })) },
    );
  }
  function release(batch: Transcript[], key = event) {
    simple(
      "score.publish",
      {
        title: "ประกาศผลและแจ้งสมาชิก",
        note: (
          <>
            <p>
              {byId(d.meetings, key)?.title} · เกณฑ์รุ่นที่{" "}
              {sheet.policy.version || "ทดลอง"}
            </p>
            <PeopleList
              names={batch.map(
                (t) =>
                  personName(d, t.person) +
                  " · " +
                  score(get(t, key)?.proposal) +
                  " คะแนน",
              )}
            />
          </>
        ),
        submit: "ประกาศ " + batch.length + " คน",
      },
      { event: key, rows: batch.map((t) => ({ person: t.person })) },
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
  if (!events.length)
    return (
      <Empty
        title="ยังไม่มีคาบที่นับคะแนน"
        action={
          can("score.policy") && (
            <Button onClick={() => go({ view: "scores", tab: "policy" })}>
              กำหนดคาบที่นับผล
            </Button>
          )
        }
      />
    );
  return (
    <div className="grade-area" ref={ref}>
      <div className="grade-toolbar">
        <div className="grade-filters">
          <SearchBox placeholder="ค้นหาผู้เรียน" value={search} onChange={find} />
          <AdminSelect
            aria-label="กรองผลสะสม"
            comboboxProps={{ position: "bottom-end", width: 184 }}
            value={filter}
            onChange={set}
            data={[
              { value: "all", label: "ทุกสถานะ" },
              { value: "review", label: "ต้องตรวจในคาบนี้" },
              { value: "draft", label: "รอประกาศในคาบนี้" },
              { value: "hold", label: "ยังไม่พร้อมรับรอง" },
              { value: "eligible", label: "รอรับรอง" },
              { value: "ready", label: "รับรองแล้ว" },
            ]}
          />
        </div>
        <div className="grade-batch">
          <AdminSelect
            aria-label="คาบที่จัดการ"
            comboboxProps={{
              position: "bottom-start",
              width: "min(344px, calc(100vw - 24px))",
            }}
            placeholder="เลือกคาบ"
            value={event || ""}
            onChange={select}
            data={choices}
            title={meeting?.title}
          />
          {event && can("score.prepare") && create.length > 0 && (
            <Button kind="primary" onClick={() => prepare(create)}>
              เตรียมร่าง {create.length} คน
            </Button>
          )}
          {event && can("score.publish") && publish.length > 0 && (
            <Button kind="primary" icon={Send} onClick={() => release(publish)}>
              ประกาศ {publish.length} คน
            </Button>
          )}
          {event && can("grade.certify") && approve.length > 0 && (
            <Button onClick={() => certify(approve)}>
              รับรอง {approve.length} คน
            </Button>
          )}
        </div>
      </div>
      {!event ? (
        <Empty title="ไม่พบคาบที่เลือก กรุณาเลือกคาบที่นับคะแนน" />
      ) : (
        <>
          <div className="grade-legend">
            <Mark kind="suggested" />
            <Mark kind="draft" />
            <Mark kind="released" />
            <Mark kind="review" />
            <span
              className={
                meeting?.checkin !== "closed"
                  ? "grade-note grade-notice"
                  : "grade-note"
              }
            >
              {meeting?.checkin !== "closed"
                ? "คาบนี้ยังไม่ปิดเช็กชื่อ"
                : "รวมเฉพาะคาบที่ประกาศแล้ว"}
            </span>
          </div>
          <div className="grade-table">
            <MantineTable
              aria-label="ผลสะสมรายคน"
              className="grade-grid"
              layout="fixed"
            >
              <colgroup>
                <col style={{ width: compact ? undefined : personWidth }} />
                {!compact && <col style={{ width: attendanceWidth }} />}
                {visible.map((r) => (
                  <col
                    key={r.event}
                    style={{ width: compact ? 68 : undefined }}
                  />
                ))}
                <col style={{ width: totalWidth }} />
                {!compact && <col style={{ width: statusWidth }} />}
              </colgroup>
              <MantineTable.Thead>
                <MantineTable.Tr>
                  <MantineTable.Th scope="col">
                    ผู้เรียน <span>({rows.length})</span>
                  </MantineTable.Th>
                  {!compact && (
                    <MantineTable.Th scope="col">เข้าเรียน</MantineTable.Th>
                  )}
                  {visible.map((r, i) => {
                    const m = byId(d.meetings, r.event);
                    return (
                      <MantineTable.Th
                        scope="col"
                        className={r.event === event ? "current" : ""}
                        key={r.event}
                      >
                        <UnstyledButton
                          title={m?.title}
                          aria-pressed={r.event === event}
                          onClick={() => select(r.event)}
                        >
                          คาบ {start + i + 1}
                          <small>{day(m?.starts)}</small>
                        </UnstyledButton>
                      </MantineTable.Th>
                    );
                  })}
                  <MantineTable.Th
                    scope="col"
                    className="grade-total"
                    title="รวมเฉพาะคะแนนที่ประกาศแล้ว"
                  >
                    รวม
                  </MantineTable.Th>
                  {!compact && (
                    <MantineTable.Th scope="col" className="grade-status">
                      สถานะรับรอง
                    </MantineTable.Th>
                  )}
                </MantineTable.Tr>
              </MantineTable.Thead>
              <MantineTable.Tbody>
                {rows.map((t) => {
                  const name = personName(d, t.person);
                  const status = certification(t);
                  return (
                    <MantineTable.Tr
                      key={t.person}
                      className={t.person === track?.person ? "picked" : ""}
                    >
                      <MantineTable.Td>
                        <UnstyledButton
                          title={name}
                          onClick={(e) => inspect(t, e.currentTarget)}
                        >
                          <Name
                            value={name}
                            secondary={
                              compact
                                ? status +
                                  " · " +
                                  t.attended +
                                  "/" +
                                  t.sessions +
                                  " คาบ"
                                : undefined
                            }
                          />
                        </UnstyledButton>
                      </MantineTable.Td>
                      {!compact && (
                        <MantineTable.Td>
                          {t.attended}
                          <span className="muted"> / {t.sessions}</span>
                        </MantineTable.Td>
                      )}
                      {visible.map((r, i) => {
                        const lesson = get(t, r.event);
                        const mark = lesson && lessonMark(lesson);
                        const info =
                          choices[start + i].label + " · " + mark?.description;
                        return (
                          <MantineTable.Td
                            key={r.event}
                            className={r.event === event ? "current" : ""}
                          >
                            {mark ? (
                              <UnstyledButton
                                onClick={(e) =>
                                  inspect(t, e.currentTarget, r.event)
                                }
                                title={info}
                                aria-label={name + " · " + info}
                              >
                                <Mark {...mark} />
                              </UnstyledButton>
                            ) : (
                              <span className="muted" title="ไม่ได้อยู่ในรายชื่อคาบนี้">
                                ไม่นับ
                              </span>
                            )}
                          </MantineTable.Td>
                        );
                      })}
                      <MantineTable.Td className="grade-total">
                        <UnstyledButton
                          onClick={(e) => inspect(t, e.currentTarget)}
                          aria-label={
                            name + " · ผลสะสม " + (t.total ?? "ยังไม่มีผล")
                          }
                        >
                          {t.total ?? <span className="muted">—</span>}
                          {compact && <ChevronRight size={14} aria-hidden />}
                        </UnstyledButton>
                      </MantineTable.Td>
                      {!compact && (
                        <MantineTable.Td className="grade-status">
                          <UnstyledButton
                            title={t.hold.join(" · ") || status}
                            onClick={(e) => inspect(t, e.currentTarget)}
                          >
                            <span
                              className={
                                t.certified
                                  ? "certified"
                                  : !t.hold.length
                                    ? "eligible"
                                    : ""
                              }
                            >
                              {status}
                            </span>
                            <ChevronRight size={14} aria-hidden />
                          </UnstyledButton>
                        </MantineTable.Td>
                      )}
                    </MantineTable.Tr>
                  );
                })}
              </MantineTable.Tbody>
            </MantineTable>
            {!rows.length && (
              <Empty
                title="ไม่พบผู้เรียนตามตัวกรอง"
                action={
                  <Button
                    onClick={() => {
                      find("");
                      set("all");
                    }}
                  >
                    ล้างตัวกรอง
                  </Button>
                }
              />
            )}
          </div>
          <Drawer
            opened={!!track}
            closeOnEscape={!editing}
            trapFocus={!editing}
            returnFocus={false}
            onExitTransitionEnd={() => {
              opener.current?.focus({ preventScroll: true });
              opener.current = null;
            }}
            overlayProps={{ backgroundOpacity: 0.17 }}
            onClose={() => select(event)}
            closeButtonProps={{ "aria-label": "ปิดหลักฐาน" }}
            title={
              track && (
                <Name
                  value={personName(d, track.person)}
                  size={34}
                  secondary={byId(d.people, track.person)?.student}
                />
              )
            }
          >
            {track && (
              <div className="grade-detail">
                <Group justify="space-between">
                  <h2>ผลสะสม</h2>
                  <strong>
                    {track.total ?? "—"} <small>/ 100</small>
                  </strong>
                </Group>
                <p>{track.hold.join(" · ") || certification(track)}</p>
                <DetailLine
                  name="เข้าเรียน"
                  value={track.attended + " / " + track.sessions + " คาบ"}
                />
                <DetailLine name="คะแนนหลัก" value={track.base} />
                <DetailLine
                  name="แบบสำรวจ"
                  value={track.base == null ? null : "+" + track.survey}
                />
                <DetailLine
                  name="จิตพิสัย"
                  value={track.base == null ? null : "+" + track.conduct}
                />
                {track.base != null &&
                  track.bonus < track.survey + track.conduct && (
                    <DetailLine name="โบนัสที่ใช้จริง" value={"+" + track.bonus} />
                  )}
                {can("grade.certify") && approve.includes(track) && (
                  <Button onClick={() => certify([track])}>รับรองผล</Button>
                )}
                {(track.hold.includes("รอทบทวน") ||
                  track.hold.includes("มีเรื่องรอพิจารณา")) &&
                  d.context.pages.includes("reviews") && (
                    <Button onClick={() => go({ view: "reviews" })}>
                      ไปที่เรื่องรอตรวจ
                    </Button>
                  )}
                <Divider my="md" />
                <h2>หลักฐานรายคาบ</h2>
                <AdminSelect
                  aria-label="ดูหลักฐานของคาบ"
                  value={detailEvent}
                  data={choices}
                  onChange={(key) => {
                    setOrigin(event);
                    patch({ event: key, tab: "matrix" }, true);
                  }}
                  mb="sm"
                />
                <Proof item={item} />
                <Group gap="xs" mt="md">
                  {can("score.prepare") && canPrepare(item) && (
                    <Button
                      kind="primary"
                      onClick={() => prepare([track], detailEvent)}
                    >
                      เตรียมร่างรายคน
                    </Button>
                  )}
                  {can("score.publish") && canPublish(item) && (
                    <Button
                      kind="primary"
                      onClick={() => release([track], detailEvent)}
                    >
                      ประกาศผลรายคน
                    </Button>
                  )}
                  {can("score.save") && item && (
                    <Button
                      onClick={() =>
                        go({
                          view: "scores",
                          tab: "individual",
                          event: detailEvent,
                          query: personName(d, track.person),
                        })
                      }
                    >
                      แก้คะแนนรายคาบ
                    </Button>
                  )}
                </Group>
              </div>
            )}
          </Drawer>
        </>
      )}
    </div>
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
          <DetailLine name="คะแนนแนะนำ" value={e.recommended + " / 100"} />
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
              decision.assessor
                ? decision.assessor +
                  " · บันทึกโดย " +
                  (d.staff.find((s) => s.account === decision.by)?.name ||
                    (decision.by === d.context.id ? "ฉัน" : "ผู้ดูแลรุ่น"))
                : decision.by === d.context.id
                  ? d.context.name
                  : byId(d.staff, decision.by)?.name || decision.by || "บันทึกเดิม"
            }
          />
          <p>{decision.reason}</p>
        </>
      )}
      {item.proposal && (
        <DetailLine
          name={item.issue ? "ร่างที่ต้องตรวจ" : "รอประกาศ"}
          value={score(item.proposal)}
        />
      )}
      {item.release && (
        <DetailLine name="ผลที่ประกาศแล้ว" value={score(item.release)} />
      )}
      {item.release && d.cohort.scoreMode === "hidden" && (
        <p>รุ่นนี้ซ่อนคะแนนจากสมาชิก</p>
      )}
      {item.release &&
        d.cohort.scoreMode === "end" &&
        !d.cohort.scoreReleased && <p>รอเปิดผลให้สมาชิกเมื่อจบรุ่น</p>}
      {!!item.history?.length && (
        <Disclosure summary={<> ประวัติการประกาศ ({item.history.length}) </>}>
          {item.history.map((x, i) => (
            <p key={i}>
              {dateTime(x.releasedAt)} · {score(x)} คะแนน · {x.reason}
            </p>
          ))}
        </Disclosure>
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
          <NumberInput
            role="spinbutton"
            allowDecimal={false}
            min={min}
            max={max}
            value={Number.isNaN(v[key]) ? "" : v[key]}
            onChange={(nextValue) =>
              set({ ...v, [key]: nextValue === "" ? NaN : Number(nextValue) })
            }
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
            <AdminSelect
              value={v.leave}
              onChange={(nextValue) =>
                set({ ...v, leave: nextValue as GradingRule["leave"] })
              }
              data={[
                { value: "exclude", label: "ไม่นับคาบนั้น" },
                { value: "count", label: "นับเป็น 0 คะแนน" },
              ]}
            />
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
            <UnstyledButton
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
            </UnstyledButton>
            {changed?.event === r.event && (
              <div className="grade-lesson">
                <label>
                  น้ำหนักคาบ
                  <NumberInput
                    role="spinbutton"
                    allowDecimal={false}
                    min={0}
                    max={100}
                    value={changed.weight}
                    onChange={(nextValue) =>
                      mark({ ...changed, weight: Number(nextValue) })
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
                        <NumberInput
                          role="spinbutton"
                          allowDecimal={false}
                          min={0}
                          max={100}
                          value={
                            changed.hosts.find((h) => h.group === t.id)
                              ?.share || ""
                          }
                          placeholder="0"
                          onChange={(nextValue) => {
                            const share = Number(nextValue);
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
              <Disclosure
                key={x.version}
                summary={
                  <>
                    ฉบับ {x.version} · {dateTime(x.at)} · {x.reason}
                  </>
                }
              >
                <p>
                  {controls
                    .map(([key, name]) => name + " " + x[key])
                    .join(" · ")}
                </p>
              </Disclosure>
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
        <AdminSelect
          aria-label="ชุดคะแนนกลุ่ม"
          value={tab}
          onChange={(nextValue) => patch({ kind: nextValue, id: undefined })}
          data={[
            { value: "current", label: "คำนวณจากหลักฐานล่าสุด" },
            ...(sheet.proposed ? [{ value: "pending", label: "รอผู้ตรวจ" }] : []),
            ...(sheet.board
              ? [{ value: "published", label: "ที่สมาชิกเห็น" }]
              : []),
          ]}
        />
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
        <MantineTable className="op-grid">
          <MantineTable.Thead>
            <MantineTable.Tr>
              <MantineTable.Th>กลุ่ม</MantineTable.Th>
              <MantineTable.Th>อันดับ</MantineTable.Th>
              <MantineTable.Th>มา / สิทธิ์</MantineTable.Th>
              <MantineTable.Th>เข้าเรียน</MantineTable.Th>
              <MantineTable.Th>จัดงาน</MantineTable.Th>
              <MantineTable.Th>ผู้เข้าร่วม</MantineTable.Th>
              <MantineTable.Th>รวม</MantineTable.Th>
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {rows.map((g) => (
              <MantineTable.Tr
                key={g.group}
                className={q.id === g.group ? "picked" : ""}
              >
                <MantineTable.Td>
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="op-link"
                    onClick={() => patch({ id: g.group })}
                  >
                    {g.name}
                  </MantineAnchor>
                </MantineTable.Td>
                <MantineTable.Td>{g.rank ?? "—"}</MantineTable.Td>
                <MantineTable.Td>
                  {g.attended} / {g.places}
                </MantineTable.Td>
                <MantineTable.Td>{g.attendancePoints}</MantineTable.Td>
                <MantineTable.Td>
                  {g.hostPoints} ({g.hosts} งาน)
                </MantineTable.Td>
                <MantineTable.Td>
                  {g.guestPoints} ({g.guests})
                </MantineTable.Td>
                <MantineTable.Td>
                  <strong>{g.points ?? "—"}</strong>
                </MantineTable.Td>
              </MantineTable.Tr>
            ))}
          </MantineTable.Tbody>
        </MantineTable>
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
    <Disclosure
      className="survey-history"
      summary={
        <>
          <span>{byId(d.meetings, item.event)?.title}</span>
          {score(result)} คะแนน
        </>
      }
    >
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
    </Disclosure>
  );
}
function MemberRanking({ board }: { board: TeamBoard }) {
  return (
    <>
      <h2>อันดับกลุ่ม</h2>
      <section>
        {board.rows.map((g) => (
          <Disclosure
            className="survey-history"
            key={g.group}
            summary={
              <>
                <span>
                  {g.rank ?? "—"}. {g.name}
                </span>
                <b>{g.points ?? "—"}</b>
              </>
            }
          >
            <GroupDetail g={g} rule={board.rule} />
          </Disclosure>
        ))}
        <small>อัปเดต {dateTime(board.released)} · ไม่นับรวมในคะแนนรายบุคคล</small>
      </section>
    </>
  );
}
