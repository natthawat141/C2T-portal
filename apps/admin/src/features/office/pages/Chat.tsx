import {
  TextInput,
  UnstyledButton,
  Table as MantineTable,
  ActionIcon as MantineActionIcon,
  Textarea,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { Assistant, type InsertDraft } from "../components/Assistant";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  ArrowLeft,
  CalendarDays,
  Eye,
  Lock,
  Info,
  Pin,
  Flag,
  AtSign,
  Send,
  Reply,
  Search,
  Headset,
  FileText,
  Plus,
  UserPlus,
  Ellipsis,
  UsersRound,
  BellOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  ChatThread,
  ChatPost,
  RoomReport,
  RoomPerson,
} from "@c2t/types/office";
import {
  useOffice,
  reason,
  dateTime,
  future,
  byId,
  time,
  day,
  type Field,
} from "../lib/context";
import { useActions } from "../lib/work";
import { useDraft } from "../lib/drafts";
import { api } from "../services/http";
import { serializeFile } from "../lib/attachment";
import {
  Actions,
  Avatar,
  Button,
  IconButton,
  Header,
  Tabs,
  Empty,
  Name,
} from "../components/Controls";
import { CaseFile, FileChoice } from "../components/CaseFile";
import { ChatInspector } from "../components/ChatInspector";
import "./chat.css";
type Room = ChatThread;
const options = (arr: RoomPerson[]) =>
  arr.map((m) => ({ label: m.name, value: m.id }));
const at: Field = { key: "until", type: "time", label: "ถึง (เวลาไทย)" };
const byRoom = (t: Room) => ({ room: t.id, revision: t.revision });
function useControls() {
  const { d, go } = useOffice();
  const { simple } = useActions();
  const contacts = d.chat?.contacts || [];
  const agents = d.chat?.agents || [];
  function manage(t: Room) {
    const fields: Field[] = [
      {
        key: "manager",
        label: "ผู้ดูแลหลัก",
        type: "select",
        options: options(agents),
        optional: true,
      },
      {
        key: "backup",
        label: "ผู้ดูแลสำรอง",
        type: "select",
        options: options(agents),
        optional: true,
      },
      {
        key: "frozen",
        label: "เก็บเป็นห้องอ่านอย่างเดียว",
        type: "check",
        optional: true,
      },
      reason,
    ];
    simple(
      "room.manage",
      {
        title: "ผู้ดูแล · " + t.name,
        initial: {
          manager: t.manager || "",
          backup: t.backup || "",
          frozen: !!t.frozen,
        },
        note: "สมาชิกจะเห็นชื่อผู้ดูแล ไม่มีสิทธิ์อ่านแชต RM หรือข้อมูลส่วนตัวเพิ่มเติม",
        fields,
        validate: (v) =>
          v.manager && v.manager === v.backup
            ? "เลือกคนสำรองที่แตกต่างจากผู้ดูแลหลัก"
            : !v.manager && !v.frozen
              ? "กรุณาเลือกผู้ดูแลหลัก"
              : "",
        submit: "บันทึกผู้ดูแล",
      },
      byRoom(t),
    );
  }
  function invite(t?: Room) {
    const available = contacts.filter(
      (p) =>
        !t?.members?.some((m) => m.id === p.id) &&
        !t?.invitedPeople?.includes(p.id),
    );
    simple(
      t ? "room.invite" : "room.create",
      {
        title: t ? "ชวนสมาชิก · " + t.name : "สร้างกลุ่มย่อย",
        note: "ผู้รับคำเชิญจะเห็นข้อความหลังจากกดยอมรับเข้ากลุ่ม",
        fields: [
          ...(!t ? [{ key: "name", label: "ชื่อกลุ่ม", max: 72 }] : []),
          {
            key: "ids",
            label: "สมาชิกในรุ่น",
            type: "multi",
            options: options(available),
            placeholder: "ค้นหาด้วยชื่อ",
          },
        ],
        submit: t ? "ส่งคำเชิญ" : "สร้างและเชิญ",
      },
      t ? byRoom(t) : {},
      (id) => go({ view: "chats", id, tab: "groups" }),
    );
  }
  function adjust(t: Room, m: RoomPerson, op: string) {
    const label = (
      {
        remove: "นำออกจากห้อง",
        mute: "พักการโพสต์",
        restore: "คืนสิทธิ์เข้าห้อง",
        helper: m.helper ? "เลิกเป็นผู้ช่วย" : "แต่งตั้งผู้ช่วย",
        transfer: "โอนเจ้าของกลุ่ม",
      } as Record<string, string>
    )[op];
    simple(
      op === "transfer" || op === "helper" ? "room." + op : "room.participant",
      {
        title: label + " · " + m.name,
        note: t.name + " · มีผลเฉพาะแชตนี้ ทะเบียนและคะแนนคงเดิม",
        danger: ["remove", "transfer"].includes(op),
        fields: op === "mute" ? [at, reason] : [reason],
        initial: { until: future(24) },
        submit: label,
      },
      { ...byRoom(t), person: m.id, op },
    );
  }
  return { manage, invite, adjust };
}
export function Chats() {
  const editor = useRef<InsertDraft>(null);
  const { d, q, go, patch, isMobile, can } = useOffice();
  const { invite } = useControls();
  const [term, search] = useState("");
  const member = d.context.role === "M";
  const area = d.chat;
  const { threads, reports } = area || { threads: [], reports: [] };
  const group = (t: Room) => t.kind !== "direct";
  const roomAdmin = can("room.manage");
  const filter = q.tab || (can("chat.send") ? "direct" : "groups");
  const raw = threads.filter((t) =>
    filter === "groups"
      ? group(t)
      : filter === "unread"
        ? t.unread || t.invited
        : filter === "waiting"
          ? t.awaiting
          : filter === "mentions"
            ? t.posts.some((p) => p.mentioned)
            : t.kind === "direct",
  );
  const list = raw
    .filter((t) =>
      [
        t.name,
        t.subtitle,
        t.person && byId(d.people, t.person)?.code,
        t.person && byId(d.people, t.person)?.student,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (filter === "waiting"
          ? (a.waitingSince || "").localeCompare(b.waitingSince || "")
          : 0) ||
        Number(!!b.invited) - Number(!!a.invited) ||
        (d.context.role === "X"
          ? Number(!!b.awaiting) - Number(!!a.awaiting)
          : 0) ||
        Number(!!b.unread) - Number(!!a.unread) ||
        b.last.localeCompare(a.last) ||
        Number(!!a.restricted) - Number(!!b.restricted) ||
        a.name.localeCompare(b.name),
    );
  const first =
    !isMobile && !["directory", "reports", "unread"].includes(filter) && !q.id
      ? list[0]?.id
      : undefined;
  useEffect(() => {
    if (first) patch({ id: first }, true);
  }, [patch, first]);
  if (!area) return <Empty title="บัญชีนี้ไม่มีห้องสนทนา" />;
  const active = byId(threads, q.id || first);
  const out = member
    ? { view: "portal" as const }
    : q.from === "tasks"
      ? { view: "tasks" as const, id: q.owner }
      : q.from === "members"
        ? { view: "members" as const, id: active?.person }
        : undefined;
  const narrowThread = isMobile && active;
  const open = (t: Room) =>
    patch({ id: t.id, tab: filter === "directory" ? "groups" : filter });
  const nav = (
    <Tabs
      active={filter}
      onChange={(tab) => {
        search("");
        go({ view: "chats", tab });
      }}
      tabs={[
        can("chat.send") && {
          id: "direct",
          label: member ? "ผู้ดูแล" : "แชต RM",
          count: threads.filter(
            (t) => !group(t) && (d.context.role === "X" || t.unread),
          ).length,
        },
        !member &&
          can("chat.send") && {
            id: "waiting",
            label: "รอทีมตอบ",
            count: threads.filter((t) => t.awaiting).length,
          },
        (threads.some(group) || roomAdmin) && {
          id: "groups",
          label: member ? "กลุ่มของฉัน" : "ห้องกลุ่ม",
          count: threads.filter((t) => group(t) && (t.unread || t.invited))
            .length,
        },
        {
          id: "unread",
          label: "ยังไม่อ่าน",
          count: threads.filter((t) => t.unread || t.invited).length,
        },
        threads.some(group) && { id: "mentions", label: "กล่าวถึงฉัน" },
        roomAdmin && { id: "directory", label: "จัดการห้อง" },
        (reports.length > 0 || roomAdmin) && {
          id: "reports",
          label: "รายงานข้อความ",
          count: reports.filter((r) => r.state !== "resolved").length,
        },
      ]}
    />
  );
  return (
    <>
      {!narrowThread && (
        <>
          <Header
            title={member ? "แชต" : "แชตสมาชิก"}
            back={out}
            insertDraft={
              active && d.context.role === "R" && active.kind === "direct"
                ? (text, basedOn) => editor.current?.(text, basedOn) ?? false
                : undefined
            }
          >
            {area.allowCircles && (
              <Button icon={Plus} kind="primary" onClick={() => invite()}>
                สร้างกลุ่มย่อย
              </Button>
            )}
            {member && (
              <Button
                icon={Headset}
                onClick={() => go({ view: "portal", tab: "cases" })}
              >
                คำขอบริการ
              </Button>
            )}
          </Header>
          {nav}
        </>
      )}
      {filter === "directory" && roomAdmin ? (
        <Directory rooms={threads.filter(group)} open={open} />
      ) : filter === "reports" ? (
        <Reports rows={reports} />
      ) : (
        <div className="talk-split">
          {!narrowThread && (
            <aside className="talk-list">
              <label className="op-search">
                <Search size={15} />
                <TextInput
                  variant="unstyled"
                  className="admin-field"
                  value={term}
                  onChange={(e) => search(e.target.value)}
                  aria-label="ค้นหาชื่อหรือรหัส"
                  placeholder="ค้นหาชื่อหรือรหัส"
                />
              </label>
              <div className="talk-scroll">
                {list.map((t) => {
                  const u = t.posts.at(-1);
                  return (
                    <UnstyledButton
                      className="talk-preview"
                      aria-current={t.id === active?.id}
                      key={t.id}
                      onClick={() => open(t)}
                    >
                      <Avatar name={t.name} size={36} />
                      <span>
                        <strong>
                          {t.name} {t.muted && <BellOff size={13} />}
                        </strong>
                        <small>
                          {t.invited
                            ? t.subtitle
                            : t.restricted
                              ? d.context.role === "X" && !group(t)
                                ? t.awaiting
                                  ? "รอทีมตอบ · เปิดอ่านได้"
                                  : "เปิดอ่านได้"
                                : "รับช่วงก่อนเข้าห้อง"
                              : u
                                ? (u.self ? "คุณ · " : "") + u.text
                                : t.subtitle}
                        </small>
                      </span>
                      <span>
                        {filter === "waiting" && t.waitingSince ? (
                          <time title={dateTime(t.waitingSince)}>
                            รอ{" "}
                            {Math.max(
                              0,
                              Math.floor(
                                (Date.parse(d.now) -
                                  Date.parse(t.waitingSince)) /
                                  60000,
                              ),
                            )}{" "}
                            นาที
                          </time>
                        ) : (
                          t.last && <time>{day(t.last)}</time>
                        )}
                        {t.unread > 0 ? (
                          <b>{t.unread}</b>
                        ) : t.invited ? (
                          <b>เชิญ</b>
                        ) : t.restricted ? (
                          d.context.role === "X" && !group(t) ? (
                            <Eye size={14} aria-label="เปิดอ่านได้" />
                          ) : (
                            <Lock size={12} />
                          )
                        ) : null}
                      </span>
                    </UnstyledButton>
                  );
                })}
                {!list.length && (
                  <p className="talk-blank">
                    {term
                      ? "ไม่พบห้องที่ค้นหา"
                      : filter === "unread"
                        ? "อ่านครบแล้ว"
                        : filter === "waiting"
                          ? "ไม่มีข้อความรอตอบ"
                          : "ยังไม่มีห้องในรายการนี้"}
                  </p>
                )}
              </div>
            </aside>
          )}
          {active ? (
            <Discussion
              key={active.id}
              thread={active}
              editor={editor}
              back={isMobile ? () => patch({ id: undefined }) : undefined}
            />
          ) : (
            !isMobile && (
              <Empty
                title={q.id ? "ไม่มีสิทธิ์ในห้องนี้แล้ว" : "เลือกห้องสนทนา"}
                hint={
                  q.id
                    ? "ถ้าคุณเพิ่งย้ายกลุ่ม ให้เลือกห้องที่ปรากฏในรายการ"
                    : "เลือกชื่อเพื่ออ่านหรือเริ่มแชตได้เลย"
                }
              />
            )
          )}
        </div>
      )}
    </>
  );
}
function Directory({
  rooms,
  open,
}: {
  rooms: Room[];
  open: (r: Room) => void;
}) {
  const { d, q, patch } = useOffice();
  const all = rooms.filter((t) => t.kind !== "circle");
  const empty = all.filter((t) => !t.managerName && !t.backupName);
  const backup = all.filter((t) => !t.backupName);
  const current =
    q.filter === "noLeader" ? empty : q.filter === "noBackup" ? backup : all;
  const { manage } = useControls();
  return (
    <div className="scroll-page op-pad">
      <div className="op-heading">
        ห้องทางการของรุ่น {d.cohort.number} · รายชื่ออิงทะเบียนที่อนุมัติและกลุ่มที่เผยแพร่แล้ว
      </div>
      <div className="op-actions" style={{ marginBottom: 14 }}>
        {[
          { key: "", label: "ทุกห้อง", rows: all },
          { key: "noLeader", label: "ยังไม่มีผู้ดูแล", rows: empty },
          { key: "noBackup", label: "ยังไม่มีคนสำรอง", rows: backup },
        ].map((x) => (
          <Button
            key={x.key}
            kind={(q.filter || "") === x.key ? "primary" : "quiet"}
            onClick={() => patch({ filter: x.key || undefined })}
          >
            {x.label} {x.rows.length}
          </Button>
        ))}
      </div>
      {current.length ? (
        <div className="op-tablewrap">
          <MantineTable className="op-grid">
            <MantineTable.Thead>
              <MantineTable.Tr>
                <MantineTable.Th>ห้องทางการ</MantineTable.Th>
                <MantineTable.Th>อยู่ในห้อง / ทะเบียน</MantineTable.Th>
                <MantineTable.Th>ผู้ดูแลหลัก</MantineTable.Th>
                <MantineTable.Th>สำรอง</MantineTable.Th>
                <MantineTable.Th>รอตรวจ</MantineTable.Th>
                <MantineTable.Th>จัดการ</MantineTable.Th>
              </MantineTable.Tr>
            </MantineTable.Thead>
            <MantineTable.Tbody>
              {current.map((t) => (
                <MantineTable.Tr key={t.id}>
                  <MantineTable.Td>
                    <MantineAnchor
                      component="button"
                      type="button"
                      className="op-link"
                      onClick={() => open(t)}
                    >
                      {t.name}
                    </MantineAnchor>
                    <small>
                      {t.frozen
                        ? "อ่านอย่างเดียว"
                        : t.kind === "main"
                          ? "ห้องหลัก"
                          : "ห้องประจำกลุ่ม"}
                    </small>
                  </MantineTable.Td>
                  <MantineTable.Td>
                    {t.size} / {t.eligible}
                    {t.size !== t.eligible && (
                      <small className="op-alert">
                        แยกออก {(t.eligible || 0) - (t.size || 0)} คน
                      </small>
                    )}
                  </MantineTable.Td>
                  <MantineTable.Td>
                    {t.managerName || (
                      <span className="op-alert">รอมอบหมาย</span>
                    )}
                  </MantineTable.Td>
                  <MantineTable.Td>{t.backupName || "—"}</MantineTable.Td>
                  <MantineTable.Td>
                    {
                      d.chat!.reports.filter(
                        (x) => x.room === t.id && x.state !== "resolved",
                      ).length
                    }
                  </MantineTable.Td>
                  <MantineTable.Td>
                    <Button kind="flat" onClick={() => manage(t)}>
                      จัดผู้ดูแล
                    </Button>
                    <Button onClick={() => open(t)}>เข้าห้อง</Button>
                  </MantineTable.Td>
                </MantineTable.Tr>
              ))}
            </MantineTable.Tbody>
          </MantineTable>
        </div>
      ) : all.length ? (
        <Empty title="ไม่มีห้องที่ต้องจัดการตามตัวกรองนี้" />
      ) : (
        <Empty title="ยังไม่มีห้องทางการ" hint="เปิดชุมชนในรุ่น หรือเผยแพร่กลุ่มเรียนก่อน" />
      )}
    </div>
  );
}

function Reports({ rows }: { rows: RoomReport[] }) {
  const { simple } = useActions();
  const decision = [
    ["warn", "เตือน"],
    ["hide", "ซ่อนข้อความ"],
    ["mute", "พักการโพสต์"],
    ["remove", "นำออกจากห้อง"],
    ["restore", "คืนข้อความหรือสิทธิ์"],
    ["clear", "ไม่พบการละเมิด"],
  ].map(([value, label]) => ({ value, label }));
  const review = (r: RoomReport, appeal = false) =>
    simple(
      appeal ? "room.appeal" : "room.decide",
      {
        title: appeal ? "ขอทบทวนผล" : "พิจารณาข้อความ",
        note: (
          <p>
            {r.label} · {r.author}
            <br />
            {r.evidence}
          </p>
        ),
        fields: appeal
          ? [reason]
          : [
              {
                key: "decision",
                label: "การดำเนินการ",
                type: "select",
                options: decision,
              },
              { ...at, when: (v) => v.decision === "mute" },
              {
                ...reason,
                label: "เหตุผลที่แจ้งทั้งสองฝ่าย",
                hint: "ไม่ใส่ชื่อผู้รายงานหรือข้อมูลส่วนตัว",
              },
            ],
        submit: appeal ? "ส่งคำขอ" : "ยืนยันและแจ้งผล",
      },
      { report: r.id, version: r.version },
    );
  return (
    <div className="scroll-page">
      <div className="readable">
        {!rows.length && <Empty title="ยังไม่มีรายงานข้อความ" />}
        {rows.map((r) => (
          <section key={r.id} className="op-entry">
            <div className="section-head">
              <h3>{r.label}</h3>
              <span>
                {r.state === "appeal"
                  ? "รอผู้ตรวจคนใหม่"
                  : r.state === "pending"
                    ? "กำลังตรวจ"
                    : "แจ้งผลแล้ว"}
              </span>
            </div>
            <small>
              {dateTime(r.at)} ·{" "}
              {r.byMe
                ? "คุณเป็นผู้รายงาน"
                : r.ownPost
                  ? "ข้อความของคุณ"
                  : "เฉพาะข้อความที่ถูกรายงาน"}
            </small>
            <blockquote>
              {r.author} · {r.evidence}
            </blockquote>
            <p>{r.reason}</p>
            {r.result && (
              <p>
                {decision.find((x) => x.value === r.decision)?.label} ·{" "}
                {r.result}
              </p>
            )}
            {r.appeal && <p>ขอทบทวน · {r.appeal}</p>}
            {r.canReview && r.state !== "resolved" && (
              <Button kind="primary" onClick={() => review(r)}>
                ตรวจและแจ้งผล
              </Button>
            )}
            {r.canAppeal && (
              <Button onClick={() => review(r, true)}>ขอทบทวน</Button>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
function Participants({ t, close }: { t: Room; close: () => void }) {
  const { d } = useOffice();
  const { adjust, manage, invite } = useControls();
  const [name, set] = useState("");
  return (
    <aside className="talk-members">
      <div className="section-head">
        <h2>สมาชิกห้อง ({t.size})</h2>
        <IconButton title="ปิดรายชื่อ" icon={X} onClick={close} />
      </div>
      <p className="op-note">
        {t.managerName
          ? "ดูแลโดย " +
            t.managerName +
            (t.backupName ? " · สำรอง " + t.backupName : "")
          : t.kind === "circle"
            ? "กลุ่มย่อยที่สมาชิกสร้าง"
            : "ทีมหลักสูตรดูแล"}
      </p>
      {t.manage && (
        <Button icon={UsersRound} onClick={() => manage(t)}>
          จัดผู้ดูแล
        </Button>
      )}
      {t.control && t.kind === "circle" && (
        <Button icon={UserPlus} onClick={() => invite(t)}>
          เชิญเข้ากลุ่ม
        </Button>
      )}
      {!!t.invitedPeople?.length && (
        <small>รอตอบรับ {t.invitedPeople.length} คน</small>
      )}
      <label className="op-search">
        <Search size={15} />
        <TextInput
          variant="unstyled"
          className="admin-field"
          aria-label="ค้นหาในห้อง"
          value={name}
          onChange={(e) => set(e.target.value)}
          placeholder="ค้นหาในห้อง"
        />
      </label>
      <div className="talk-scroll">
        {t.members
          ?.filter((m) =>
            m.name.toLowerCase().includes(name.trim().toLowerCase()),
          )
          .map((m) => {
            const change =
              !!t.control &&
              !m.staff &&
              m.id !== d.context.id &&
              !m.owner &&
              (!m.helper || t.owner);
            const muted = !!m.mutedTo && m.mutedTo > d.now;
            return (
              <div className="talk-member" key={m.id}>
                <Name
                  value={m.name}
                  secondary={
                    m.removed
                      ? "นำออกแล้ว"
                      : muted
                        ? "พักถึง " + dateTime(m.mutedTo!)
                        : m.staff
                          ? "เจ้าหน้าที่"
                          : m.owner
                            ? "เจ้าของกลุ่ม"
                            : m.helper
                              ? "ผู้ช่วย"
                              : undefined
                  }
                />
                {change && (
                  <Actions
                    items={[
                      !m.removed &&
                        t.owner && {
                          label: m.helper ? "เลิกเป็นผู้ช่วย" : "แต่งตั้งผู้ช่วย",
                          run: () => adjust(t, m, "helper"),
                        },
                      !m.removed &&
                        t.owner && {
                          label: "โอนเจ้าของ",
                          run: () => adjust(t, m, "transfer"),
                        },
                      (m.removed || muted) && {
                        label: "คืนสิทธิ์",
                        run: () => adjust(t, m, "restore"),
                      },
                      !m.removed && {
                        label: "พักการโพสต์",
                        run: () => adjust(t, m, "mute"),
                      },
                      !m.removed && {
                        label: "นำออกจากห้อง",
                        danger: true,
                        run: () => adjust(t, m, "remove"),
                      },
                    ]}
                    trigger={
                      <MantineActionIcon
                        className="iconbtn"
                        aria-label={"จัดการ " + m.name}
                      >
                        <Ellipsis size={16} />
                      </MantineActionIcon>
                    }
                  />
                )}
              </div>
            );
          })}
      </div>
    </aside>
  );
}
export function Discussion({
  editor,
  thread: t,
  back,
  embedded = false,
}: {
  thread: Room;
  editor?: Ref<InsertDraft>;
  back?: () => void;
  embedded?: boolean;
}) {
  const { d, run, go, can, edit, busy, refreshQuietly } = useOffice();
  const { simple, note, createCase, need } = useActions();
  const direct = t.kind === "direct",
    member = d.context.role === "M";
  const person = t.person ? byId(d.people, t.person) : undefined;
  const [show, toggle] = useState(false);
  const [file, attach] = useState<File | null>(null);
  const [failed, fail] = useState(false);
  const [sending, setSending] = useState(false);
  const latest = t.posts.at(-1)?.id || "";
  const draft = useDraft("chat", t.id, {
    text: "",
    quote: "",
    last: latest,
    event: "",
    mention: "",
  });
  const v = draft.value;
  const changed = draft.saved && v.last !== latest && !sending;
  const update = (value: Partial<typeof v>) =>
    draft.update({ ...value, last: draft.saved ? v.last : latest });
  const quote = byId(t.posts, v.quote);
  const body = useRef<HTMLDivElement>(null),
    field = useRef<HTMLTextAreaElement>(null);
  const seen = useRef(""),
    pin = useRef(true);
  const read = t.unread > 0;
  useEffect(() => {
    if (!read || !latest || seen.current === latest || document.hidden) return;
    const timer = window.setTimeout(() => {
      if (document.hidden || !pin.current) return;
      seen.current = latest;
      api
        .post(
          d.context,
          d.version,
          direct ? "chat.read" : "room.read",
          direct
            ? { person: t.person, last: latest }
            : { room: t.id, last: latest },
          crypto.randomUUID(),
        )
        .then(() => refreshQuietly())
        .catch(() => {
          seen.current = "";
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    d.context,
    d.version,
    read,
    latest,
    direct,
    t.id,
    t.person,
    refreshQuietly,
  ]);
  useEffect(() => {
    const el = body.current;
    if (el && (pin.current || t.posts.at(-1)?.self))
      el.scrollTop = el.scrollHeight;
  }, [latest, t.posts]);
  const view = (id: string) =>
    document
      .getElementById("bubble-" + id)
      ?.scrollIntoView({ block: "center" });
  const take = () =>
    simple(
      "chat.takeover",
      {
        title: "รับช่วงแชต · " + t.name,
        note: "ระบบจะส่งชื่อผู้รับช่วงให้สมาชิกในแชต สิทธิ์อ่านสิ้นสุดตามเวลาที่กำหนด",
        fields: [at, reason],
        initial: { until: future(2) },
        submit: "ยืนยันรับช่วง",
      },
      { person: t.person },
    );
  const leave = () =>
    simple(
      "room.leave",
      {
        title: "ออกจาก " + t.name,
        note: "คุณจะอ่านประวัติและไฟล์ไม่ได้เมื่อออกจากกลุ่ม",
        danger: true,
        submit: "ออกจากกลุ่ม",
      },
      byRoom(t),
      () => go({ view: "chats", tab: "groups" }),
    );
  const send = async () => {
    if (busy || sending || changed || (!v.text.trim() && !file && !v.event))
      return;
    setSending(true);
    try {
      const upload = await serializeFile(file);
      const text = v.text.trim();
      const common = { text, file: upload, quote: v.quote };
      const result = direct
        ? await run("chat.send", { ...common, person: t.person, last: latest })
        : await run("room.send", {
            ...common,
            room: t.id,
            event: v.event,
            mention: v.mention,
          });
      if (result) {
        draft.reset();
        attach(null);
        fail(false);
        pin.current = true;
        field.current?.focus();
      } else fail(true);
    } catch {
      fail(true);
      toast.error("ส่งไฟล์ไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setSending(false);
    }
  };
  const incoming = (p: ChatPost) => {
    update({ quote: p.id });
    field.current?.focus();
  };
  const flag = (p: ChatPost) =>
    simple(
      "room.report",
      {
        title: "รายงานข้อความ",
        note: (
          <p>
            {p.name} · {p.text}
            <br />
            ส่งเฉพาะข้อความนี้ให้ผู้ตรวจ ผู้ถูกรายงานจะไม่เห็นชื่อคุณ
          </p>
        ),
        fields: [reason],
        submit: "ส่งให้ตรวจ",
      },
      { room: t.id, message: p.id },
    );
  const insertDraft: InsertDraft = (text, basedOn) => {
    if (!direct || d.context.role !== "R" || t.restricted || t.readOnly)
      return false;
    if (sending || changed || latest !== basedOn) {
      toast.error("มีข้อความเปลี่ยนไป กรุณาอ่านแชตแล้วร่างใหม่");
      return false;
    }
    if (v.text.trim() || file || v.quote) {
      toast.error("มีร่างเดิมอยู่แล้ว คัดลอกข้อความเพื่อรวมกับร่างเดิมได้");
      return false;
    }
    update({ text });
    window.requestAnimationFrame(() => field.current?.focus());
    return true;
  };
  useImperativeHandle(editor, () => insertDraft);
  const header = (
    <div className="talk-heading">
      {back && (
        <IconButton icon={ArrowLeft} title="กลับรายการแชต" onClick={back} />
      )}
      <Name value={t.name} size={33} secondary={t.subtitle} />
      <span className="talk-grow" />
      {!embedded && <span data-tour-dock="discussion" />}
      {!direct && !t.invited && (
        <IconButton
          title="ดูสมาชิกและผู้ดูแล"
          icon={UsersRound}
          onClick={() => toggle(!show)}
        />
      )}
      {direct && person && !member && !t.restricted && can("member.note") && (
        <Button
          icon={FileText}
          aria-label="โน้ตภายใน"
          title="โน้ตภายใน"
          onClick={() => note(person)}
        >
          <span className="talk-note-label">โน้ตภายใน</span>
        </Button>
      )}
      <Actions
        trigger={
          <MantineActionIcon className="iconbtn" aria-label="จัดการห้อง">
            <Ellipsis size={16} />
          </MantineActionIcon>
        }
        items={[
          direct &&
            !t.restricted &&
            !member &&
            person && {
              label: "ดูข้อมูลสมาชิก",
              icon: Info,
              run: () => go({ view: "members", id: t.person }),
            },
          direct &&
            !t.restricted &&
            can("case.create") && {
              label: "เปิดเคสบริการ",
              run: () => createCase(t.person),
            },
          direct &&
            !t.restricted &&
            member && {
              label: "ขอความช่วยเหลือ",
              run: () => createCase(undefined, true),
            },
          direct &&
            !t.restricted &&
            can("need.create") && {
              label: "บันทึกความต้องการ",
              run: () => need(t.person),
            },
          !direct &&
            !t.invited && {
              label: t.muted ? "เปิดการแจ้งเตือน" : "ปิดการแจ้งเตือน",
              run: () => void run("room.mute", { room: t.id, muted: !t.muted }),
            },
          t.kind === "circle" &&
            !t.invited &&
            member && { label: "ออกจากกลุ่ม", run: leave, danger: true },
        ]}
      />
      {back && !embedded && <Assistant insert={insertDraft} />}
    </div>
  );
  if (t.restricted && direct && can("chat.inspect") && t.person)
    return (
      <ChatInspector
        key={d.context.cohort + t.id}
        header={header}
        person={t.person}
        take={can("chat.takeover") ? take : undefined}
      />
    );
  if (t.restricted)
    return (
      <div className="talk-body">
        {header}
        <Empty
          title="ห้องส่วนตัวของสมาชิกและ RM"
          hint="การรับช่วงจะแจ้งชื่อคุณให้สมาชิกทราบ และเก็บเหตุผลในประวัติ"
          action={
            can("chat.takeover") ? (
              <Button icon={Lock} kind="primary" onClick={take}>
                รับช่วงแชต
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  if (t.invited)
    return (
      <div className="talk-body">
        {header}
        <Empty
          title={"เข้าร่วม " + t.name + " หรือไม่"}
          hint="คุณจะเห็นข้อความตั้งแต่วันที่เข้าห้อง"
          action={
            <div className="op-actions">
              <Button
                onClick={async () => {
                  if (await run("room.reply", { room: t.id, accept: false }))
                    go({ view: "chats", tab: "groups" });
                }}
              >
                ปฏิเสธ
              </Button>
              <Button
                kind="primary"
                onClick={() => run("room.reply", { room: t.id, accept: true })}
              >
                เข้าร่วมกลุ่ม
              </Button>
            </div>
          }
        />
      </div>
    );
  return (
    <section
      className={"talk-body" + (embedded ? " embedded" : "")}
      aria-label={"แชตกับ " + t.name}
    >
      {!embedded && header}
      {t.pinned && (
        <UnstyledButton
          className="talk-pinned"
          onClick={() => view(t.pinned!.id)}
        >
          <Pin size={14} />
          <span>{t.pinned.text}</span>
        </UnstyledButton>
      )}
      <div
        className="talk-stream"
        ref={body}
        role="log"
        aria-live="polite"
        onScroll={(e) => {
          const x = e.currentTarget;
          pin.current = x.scrollHeight - x.scrollTop - x.clientHeight < 65;
        }}
      >
        {!t.posts.length && (
          <div className="talk-hello">
            <Avatar name={t.name} size={44} />
            <h3>{t.name}</h3>
            <p>
              {direct
                ? member
                  ? "ส่งข้อความหาผู้ดูแลได้ที่นี่"
                  : "พิมพ์ทัก " + t.name + " ได้ด้านล่าง"
                : "เริ่มคุยกับสมาชิกในห้องนี้"}
            </p>
          </div>
        )}
        {t.posts.map((m, i) => (
          <div key={m.id} id={"bubble-" + m.id}>
            {(!i || day(t.posts[i - 1].at) !== day(m.at)) && (
              <div className="talk-date">{day(m.at)}</div>
            )}
            {m.system ? (
              <p className="talk-date">{m.text}</p>
            ) : (
              <div className={"talk-wrap" + (m.self ? " mine" : "")}>
                <div className="talk-message">
                  <div className="talk-author">
                    {m.name}
                    {m.staff && <span>เจ้าหน้าที่</span>} <time>{time(m.at)}</time>
                  </div>
                  <div className="talk-bubble">
                    {m.quote && (
                      <UnstyledButton
                        className="talk-quote"
                        onClick={() => view(m.quote!.id)}
                      >
                        {m.quote.name} · {m.quote.text}
                      </UnstyledButton>
                    )}
                    {m.mentioned && <b>กล่าวถึงคุณ · </b>}
                    {m.text}
                    {m.links
                      ?.filter((v) => d.context.pages.includes(v.page))
                      .map((v) => (
                        <Button
                          key={v.id}
                          onClick={() => go({ view: v.page, id: v.id })}
                        >
                          {v.page === "cases" ? "เปิดเคสที่เชื่อม" : "ดูความต้องการ"}
                        </Button>
                      ))}
                    {m.file && (
                      <div>
                        <CaseFile file={m.file} />
                      </div>
                    )}
                    {m.event && byId(d.meetings, m.event) && (
                      <Button
                        icon={CalendarDays}
                        onClick={() =>
                          go(
                            member
                              ? {
                                  view: "portal",
                                  tab: "calendar",
                                  event: m.event,
                                }
                              : { view: "schedule", id: m.event },
                          )
                        }
                      >
                        ดูนัดหมาย
                      </Button>
                    )}
                  </div>
                </div>
                {!m.hidden && (
                  <div className="talk-tools">
                    {!t.readOnly && (
                      <IconButton
                        icon={Reply}
                        title="ตอบกลับข้อความนี้"
                        onClick={() => incoming(m)}
                      />
                    )}
                    <Actions
                      trigger={
                        <MantineActionIcon
                          className="iconbtn"
                          aria-label={"ตัวเลือกข้อความ " + (i + 1)}
                        >
                          <Ellipsis size={15} />
                        </MantineActionIcon>
                      }
                      items={[
                        !t.readOnly && {
                          label: "ตอบกลับข้อความนี้",
                          icon: Reply,
                          run: () => incoming(m),
                        },
                        t.control && {
                          label: t.pinned?.id === m.id ? "เอาหมุดออก" : "ปักหมุด",
                          icon: Pin,
                          run: () =>
                            void run("room.pin", {
                              ...byRoom(t),
                              message: t.pinned?.id === m.id ? "" : m.id,
                            }),
                        },
                        !m.self &&
                          !direct && {
                            label: "รายงานข้อความ",
                            icon: Flag,
                            run: () => flag(m),
                          },
                        direct &&
                          !member &&
                          can("case.create") && {
                            label: "เปิดเคสจากข้อความ",
                            icon: Headset,
                            run: () =>
                              createCase(t.person, false, undefined, m.id),
                          },
                        direct &&
                          !member &&
                          can("need.create") && {
                            label: "บันทึกความต้องการ",
                            icon: FileText,
                            run: () => need(t.person, false, m.id),
                          },
                        direct &&
                          member && {
                            label: "เปิดเรื่องให้ทีมช่วย",
                            icon: Headset,
                            run: () =>
                              createCase(undefined, true, undefined, m.id),
                          },
                      ]}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {member && direct && (
        <div className="review-disclosure">
          ผู้ดูแลระบบหลักตรวจอ่านแชตนี้ได้เพื่อดูแลคุณภาพบริการ ทุกครั้งที่เปิดตรวจจะมีบันทึก
        </div>
      )}
      {t.readOnly ? (
        <div className="talk-pinned">
          <Lock size={14} />
          {t.readOnly.startsWith("พักการโพสต์ถึง ")
            ? "พักการโพสต์ถึง " + dateTime(t.readOnly.split(" ").at(-1)!)
            : t.readOnly}
        </div>
      ) : (
        <div className="talk-compose">
          {changed && (
            <div className="talk-warning">
              มีข้อความใหม่ อ่านก่อนส่งร่างนี้
              <Button
                onClick={() => {
                  view(latest);
                  draft.update({ last: latest });
                  fail(false);
                }}
              >
                อ่านแล้ว ส่งต่อได้
              </Button>
            </div>
          )}
          {failed && !changed && (
            <div className="talk-warning">ยังส่งไม่สำเร็จ เก็บร่างไว้แล้ว</div>
          )}
          {quote && (
            <div className="talk-reply">
              <Reply size={15} />
              <span>
                {quote.name} · {quote.text}
              </span>
              <IconButton
                icon={X}
                title="ยกเลิกตอบกลับ"
                onClick={() => update({ quote: "" })}
              />
            </div>
          )}
          {v.mention && (
            <div className="talk-reply">
              <AtSign size={14} />
              {byId(t.members || [], v.mention)?.name}
              <IconButton
                title="ยกเลิกกล่าวถึง"
                icon={X}
                onClick={() => update({ mention: "" })}
              />
            </div>
          )}
          {v.event && (
            <div className="talk-reply">
              <CalendarDays size={14} />
              {byId(d.meetings, v.event)?.title}
              <IconButton
                title="เอากิจกรรมออก"
                icon={X}
                onClick={() => update({ event: "" })}
              />
            </div>
          )}
          <Textarea
            variant="unstyled"
            className="admin-field"
            ref={field}
            maxLength={3000}
            rows={2}
            aria-label={"ส่งถึง " + t.name}
            placeholder={"ส่งถึง " + t.name + "…"}
            value={v.text}
            disabled={sending}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                !e.repeat &&
                !d.context.pages.includes("portal") &&
                !window.matchMedia("(pointer: coarse)").matches
              ) {
                e.preventDefault();
                void send();
              }
            }}
            onChange={(e) => update({ text: e.target.value })}
          />
          <div className="talk-send">
            <FileChoice
              file={file}
              choose={(x) => {
                attach(x);
                if (x) update({});
              }}
            />
            {!direct && (
              <IconButton
                icon={AtSign}
                title="กล่าวถึงสมาชิก"
                onClick={() =>
                  edit({
                    title: "กล่าวถึงสมาชิก",
                    fields: [
                      {
                        key: "person",
                        type: "select",
                        label: "สมาชิก",
                        options: options(
                          (t.members || []).filter(
                            (m) => !m.removed && m.id !== d.context.id,
                          ),
                        ),
                      },
                    ],
                    submit: "เลือก",
                    save: (x) => {
                      update({ mention: String(x.person) });
                      return true;
                    },
                  })
                }
              />
            )}
            {!direct &&
              t.control &&
              t.kind !== "circle" &&
              d.meetings.some((e) => e.state === "published") && (
                <IconButton
                  icon={CalendarDays}
                  title="แชร์กิจกรรม"
                  onClick={() =>
                    edit({
                      title: "ส่งกิจกรรมเข้าห้อง",
                      fields: [
                        {
                          key: "event",
                          label: "กิจกรรม",
                          type: "select",
                          options: d.meetings
                            .filter((e) => e.state === "published")
                            .map((x) => ({ value: x.id, label: x.title })),
                        },
                      ],
                      submit: "แนบกิจกรรม",
                      save: (x) => {
                        update({ event: String(x.event) });
                        return true;
                      },
                    })
                  }
                />
              )}
            <span className="talk-grow" />
            <Button
              kind="primary"
              icon={Send}
              disabled={
                busy ||
                sending ||
                changed ||
                !(v.text.trim() || file || v.event)
              }
              onClick={() => void send()}
            >
              {sending ? "กำลังส่ง" : failed ? "ลองส่งอีกครั้ง" : "ส่ง"}
            </Button>
          </div>
        </div>
      )}
      {show && <Participants t={t} close={() => toggle(false)} />}
    </section>
  );
}
