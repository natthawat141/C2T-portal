import {
  CalendarCheck,
  Eye,
  EyeOff,
  Plus,
  RefreshCcw,
  Send,
} from "lucide-react";
import type { Post, Notice } from "@c2t/types/office";
import {
  useOffice,
  byId,
  label,
  dateTime,
  reason,
  contactText,
} from "../lib/context";
import { personName, useActions } from "../lib/work";
import {
  Header,
  Button,
  DetailLine,
  Name,
  Badge,
  PeopleList,
  Tabs,
} from "../components/Controls";
import { List } from "../components/List";
export function Notices() {
  const { d, q, can, patch, edit, run, go } = useOffice();
  const { simple } = useActions();
  const groups = ["failed", "scheduled", "sent", "read", "cancelled"];
  const notices = q.event
    ? d.notices.filter((n) => n.event === q.event)
    : d.notices;
  const feature = (n: Notice) =>
    ["event", "reminder", "change", "announcement"].includes(n.type);
  function retry(rows: Notice[], clear?: () => void) {
    const eligible = rows.filter((r) => r.status === "failed" && feature(r));
    simple(
      "notice.retry",
      {
        title: "ส่งอีกครั้ง " + eligible.length + " รายการ",
        note: (
          <PeopleList
            names={eligible.map(
              (x) => personName(d, x.person) + " · " + x.title,
            )}
          />
        ),
        submit: "ยืนยันส่งซ้ำ",
      },
      { ids: eligible.map((r) => r.id) },
      clear,
    );
  }
  function compose() {
    const manager = d.context.role === "H";
    const scope = manager ? "ทีม " + d.context.team : "ทั้งรุ่น";
    const people = d.people.filter(
      (p) => p.status === "approved" && (!manager || p.team === d.context.team),
    );
    const targets = [
      { value: "all", label: scope + " · " + people.length + " คน" },
      ...d.teams
        .filter((x) => x.published)
        .flatMap((x) => {
          const count = people.filter((p) => p.liveGroup === x.id).length;
          return count
            ? [{ value: x.id, label: x.name + " · " + count + " คน" }]
            : [];
        }),
      { value: "select", label: "เลือกรายคน" },
    ];
    const preview = (v: Record<string, unknown>) =>
      v.target === "all"
        ? people
        : v.target === "select"
          ? people.filter((m) => Array.isArray(v.ids) && v.ids.includes(m.id))
          : people.filter((m) => m.liveGroup === v.target);
    edit({
      title: "แจ้งสมาชิกในระบบ",
      note:
        "รุ่น " +
        d.cohort.number +
        " · " +
        scope +
        (can("event.remind")
          ? " · ส่งใน Portal เท่านั้น หากต้องการให้ผู้เรียนตอบเข้าร่วม ให้เลือก “เตือนและดูคำตอบ”"
          : " · ส่งใน Portal เท่านั้น หากต้องการคำตอบเข้าร่วม ให้ส่งคำเชิญจากตารางกิจกรรม"),
      initial: { target: "all" },
      fields: [
        { key: "target", type: "select", label: "ผู้รับ", options: targets },
        {
          key: "ids",
          type: "multi",
          label: "รายชื่อ",
          options: people.map((m) => ({
            value: m.id,
            label: m.name + " · " + m.student,
          })),
          when: (v) => v.target === "select",
        },
        { key: "title", label: "หัวเรื่อง", max: 160 },
        { key: "body", type: "textarea", label: "ข้อความ", max: 2000 },
        {
          key: "scheduled",
          type: "time",
          label: "เวลาส่ง (ไทย)",
          hint: "เว้นว่างเพื่อส่งทันที",
          optional: true,
        },
      ],
      validate: (v) => (!preview(v).length ? "ไม่มีผู้รับในขอบเขตนี้" : undefined),
      review: (v) => (
        <>
          <h3>{String(v.title)}</h3>
          <p className="preline">{String(v.body)}</p>
          <div className="section-head spaced">
            <strong>ผู้รับ {preview(v).length} คน</strong>
            <small>
              {v.scheduled ? dateTime(String(v.scheduled)) : "ส่งทันที"}
            </small>
          </div>
          <PeopleList names={preview(v).map((p) => p.name)} />
        </>
      ),
      submit: "ยืนยันส่ง",
      save: (v) =>
        run(
          "notice.send",
          { ...v, ids: preview(v).map((m) => m.id) },
          d.version,
        ),
    });
  }
  const detail = byId(notices, q.id);
  if (detail)
    return (
      <>
        <Header back={{ ...q, id: undefined }} title="รายละเอียดการแจ้งเตือน">
          {can("notice.retry") &&
            detail.status === "failed" &&
            feature(detail) && (
              <Button
                kind="primary"
                icon={RefreshCcw}
                onClick={() => retry([detail])}
              >
                ส่งอีกครั้ง
              </Button>
            )}
        </Header>
        <div className="scroll-page">
          <div className="readable">
            <h2>{detail.title}</h2>
            <p className="preline spaced">{detail.body}</p>
            <DetailLine name="ผู้รับ" value={personName(d, detail.person)} />
            <DetailLine name="สถานะ" value={<Badge value={detail.status} />} />
            <DetailLine name="เหตุผล" value={detail.reason} />
            <DetailLine
              name="เวลาส่ง"
              value={dateTime(detail.scheduled || detail.at)}
            />
            <DetailLine name="จำนวนครั้ง" value={detail.attempts} />
          </div>
        </div>
      </>
    );
  return (
    <>
      <Header>
        {can("event.remind") && d.context.pages.includes("invitations") && (
          <Button
            icon={CalendarCheck}
            onClick={() => go({ view: "invitations", event: q.event })}
          >
            เตือนและดูคำตอบ
          </Button>
        )}
        {can("notice.send") && (
          <Button kind="primary" icon={Send} onClick={compose}>
            สร้างประกาศ
          </Button>
        )}
      </Header>
      {d.context.role === "H" && (
        <div className="page-line">
          <p>ประกาศที่คุณส่งให้ทีม {d.context.team}</p>
        </div>
      )}
      {q.event && (
        <div className="page-line">
          {byId(d.meetings, q.event)?.title}
          <Button
            onClick={() => patch({ event: undefined, filter: undefined })}
          >
            ทุกกิจกรรม
          </Button>
        </div>
      )}
      <Tabs
        active={q.filter || "all"}
        onChange={(filter) => patch({ filter, query: undefined })}
        tabs={[
          { id: "all", label: "ทั้งหมด", count: notices.length },
          ...groups.map((id) => ({
            id,
            label: label(id),
            count: notices.filter((n) => n.status === id).length,
          })),
        ]}
      />
      <List<Notice>
        key={q.filter}
        rows={notices}
        columns={[
          {
            id: "title",
            name: "เรื่อง",
            width: 230,
            value: (n) => n.title,
            cell: (n) => n.title,
          },
          {
            id: "receiver",
            name: "ผู้รับ",
            width: 167,
            value: (n) => personName(d, n.person),
            cell: (n) => <Name value={personName(d, n.person)} />,
          },
          {
            id: "status",
            name: "สถานะ",
            value: (n) => label(n.status),
            cell: (n) => <Badge value={n.status} />,
          },
          {
            id: "at",
            name: "เวลาไทย",
            width: 126,
            value: (n) => n.scheduled || n.at,
            cell: (n) => dateTime(n.scheduled || n.at),
          },
          {
            id: "reason",
            name: "รายละเอียด",
            width: 190,
            value: (n) => n.reason || n.body,
            cell: (n) => n.reason || n.body,
          },
          {
            id: "attempts",
            name: "จำนวนครั้ง",
            width: 82,
            value: (n) => n.attempts,
            cell: (n) => n.attempts,
          },
        ]}
        filters={groups.map((id) => ({
          id,
          name: label(id),
          match: (n) => n.status === id,
        }))}
        onOpen={(n) => patch({ id: n.id })}
        bulk={
          can("notice.retry")
            ? (rows, clear) => (
                <Button
                  disabled={
                    !rows.some((r) => feature(r) && r.status === "failed")
                  }
                  kind="primary"
                  icon={RefreshCcw}
                  onClick={() => retry(rows, clear)}
                >
                  ส่งซ้ำเฉพาะที่ไม่ถึง
                </Button>
              )
            : undefined
        }
      />
    </>
  );
}
export function Community() {
  const { d, q, patch } = useOffice();
  const { simple } = useActions();
  const p = byId(d.posts, q.id);
  const create = () =>
    simple("post.publish", {
      title: "ประกาศในชุมชน",
      fields: [
        {
          key: "audience",
          label: "พื้นที่เผยแพร่",
          type: "select",
          options: [
            { value: "cohort", label: "เฉพาะรุ่น " + d.cohort.number },
            ...(d.context.role === "X"
              ? [{ value: "global", label: "ส่วนกลางทุกหลักสูตร" }]
              : []),
            ...d.teams
              .filter((g) => g.published)
              .map((t) => ({ value: t.id, label: t.name })),
          ],
        },
        { key: "title", label: "หัวข้อ", max: 180 },
        { ...contactText, max: 3000 },
      ],
      initial: { audience: "cohort" },
      submit: "เผยแพร่",
    });
  if (p) {
    const hide = p.status === "published";
    return (
      <>
        <Header title={p.title} back={{ ...q, id: undefined }}>
          {(p.audience !== "global" || d.context.role === "X") && (
            <Button
              icon={hide ? EyeOff : Eye}
              onClick={() =>
                simple(
                  "post.moderate",
                  {
                    title: hide ? "ซ่อนโพสต์" : "แสดงโพสต์อีกครั้ง",
                    fields: [reason],
                    submit: "ยืนยัน",
                    danger: hide,
                  },
                  { id: p.id, state: hide ? "hidden" : "published" },
                )
              }
            >
              {hide ? "ซ่อนโพสต์" : "คืนโพสต์"}
            </Button>
          )}
        </Header>
        <div className="scroll-page">
          <div className="readable">
            <div className="section-head">
              <Name value={p.author} secondary={dateTime(p.at)} />
              <Badge value={p.status} />
            </div>
            <h2>{p.title}</h2>
            <p className="preline spaced">{p.text}</p>
            {p.reason && <DetailLine name="เหตุผลการปรับ" value={p.reason} />}
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <Header>
        <Button kind="primary" icon={Plus} onClick={create}>
          สร้างประกาศ
        </Button>
      </Header>
      <List<Post>
        rows={d.posts}
        columns={[
          {
            id: "title",
            name: "โพสต์",
            width: 260,
            value: (r) => r.title,
            cell: (r) => r.title,
          },
          {
            id: "author",
            name: "ผู้เขียน",
            width: 150,
            value: (r) => r.author,
            cell: (r) => <Name value={r.author} />,
          },
          {
            id: "group",
            name: "พื้นที่",
            value: (r) => r.audience,
            cell: (r) =>
              r.audience === "global"
                ? "ส่วนกลาง"
                : r.audience === "cohort"
                  ? "เฉพาะรุ่น"
                  : byId(d.teams, r.audience)?.name,
          },
          {
            id: "status",
            name: "สถานะ",
            value: (r) => r.status,
            cell: (r) => <Badge value={r.status} />,
          },
          {
            id: "at",
            name: "โพสต์เมื่อ",
            value: (r) => r.at,
            cell: (r) => dateTime(r.at),
          },
        ]}
        filters={["published", "hidden"].map((id) => ({
          id,
          name: label(id),
          match: (r) => r.status === id,
        }))}
        onOpen={(x) => patch({ id: x.id })}
        empty="ยังไม่มีโพสต์ในรุ่นนี้"
      />
    </>
  );
}
