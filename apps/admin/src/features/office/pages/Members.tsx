import {
  CopyButton,
  UnstyledButton,
  ActionIcon as MantineActionIcon,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { SurveyHistory } from "./Surveys";
import { useAssignment } from "../lib/assign";
import { NamedInvitations } from "../components/NamedInvitations";
import { useMemberRequests } from "../components/MemberRequests";
import { MemberOverview } from "./MemberOverview";
import {
  FileUp,
  Phone,
  UserPlus,
  Mail,
  MessageSquare,
  Ellipsis,
  FileText,
  UserRoundCheck,
  Plus,
  CalendarDays,
  UserRoundCog,
  History,
  ClipboardList,
  MessagesSquare,
} from "lucide-react";
import type { Person } from "@c2t/types/office";
import {
  byId,
  useOffice,
  day,
  dateTime,
  label,
  when,
  fullDate,
} from "../lib/context";
import { useActions } from "../lib/work";
import { List, type Col } from "../components/List";
import {
  Badge,
  Button,
  IconButton,
  Name,
  Avatar,
  Header,
  Empty,
  DetailLine,
  Activity,
  Tabs,
  Actions,
  PeopleList,
} from "../components/Controls";
import {
  accessProgress,
  assignmentQueue,
  delegatedToManager,
  rmGreetings,
  rmOnboarding,
} from "@c2t/types/office-work";
import {
  useMemberAccess,
  accessLabels as states,
} from "../hooks/useMemberAccess";
import { useMemberInvitation } from "../hooks/useMemberInvitation";
import { parseRoster } from "../lib/roster";

const fallbackOwner = (active?: string) =>
  active ? "Root ดูแลอยู่" : "รอมอบหมาย";
export function Members() {
  const { d, q, can, go, edit, run, patch } = useOffice();
  const { addPerson, assign, canDispatch, dispatch, personActions, simple } =
    useActions();
  const assignTask = useAssignment();
  const alumni = q.view === "alumni";
  const open = q.id && byId(d.people, q.id);
  const compactActions = useMediaQuery("(max-width: 1080px)");
  const mayInvite =
    (d.context.role === "X" || d.context.role === "P") &&
    can("member.add") &&
    can("member.review") &&
    d.cohort.state !== "alumni";
  const me = d.context.role === "R";
  const coveringRoot = fallbackOwner(d.cohort.operationsOwner);
  const waiting = new Set(assignmentQueue(d).map((p) => p.id));
  const greetings = new Set(rmGreetings(d).map((p) => p.id));
  const hasRM = d.staff.some((s) => s.role === "R");
  function approve(rows: Person[], done: () => void) {
    simple(
      "member.review",
      {
        title: "ตรวจรายชื่อก่อนอนุมัติ",
        note: (
          <>
            <p>
              อนุมัติให้เข้าเรียนในรุ่น {d.cohort.number} ทั้งหมด {rows.length} คน
            </p>
            <PeopleList
              names={rows.map((m) =>
                [m.name, m.contact].filter(Boolean).join(" · "),
              )}
            />
          </>
        ),
        fields: [],
        submit: "ยืนยันอนุมัติ " + rows.length + " คน",
      },
      { ids: rows.map((m) => m.id), status: "approved" },
      done,
    );
  }
  function importPeople() {
    edit({
      title: "นำเข้ารายชื่อ · รุ่น " + d.cohort.number,
      note: "คัดลอกแถวจากตารางตามลำดับ ชื่อ อีเมลหรือโทรศัพท์ บริษัท และภาษา (zh, th, en) ไม่ต้องใส่หัวตาราง หากไม่ระบุภาษาจะใช้ภาษาจีน",
      fields: [
        {
          type: "textarea",
          key: "text",
          label: "รายชื่อ",
          max: 85000,
          placeholder: "Li Fang, li@example.com, Eastway, zh",
        },
      ],
      validate: (v) => parseRoster(v.text).error,
      review: (v) => (
        <>
          <h3>ตรวจ {parseRoster(v.text).rows.length} คนก่อนนำเข้า</h3>
          <PeopleList
            names={parseRoster(v.text).rows.map((x) =>
              [x.name, x.contact, x.company, x.language]
                .filter(Boolean)
                .join(" · "),
            )}
          />
        </>
      ),
      submit: "เพิ่มเข้าคิวตรวจ",
      save: async (v) => {
        const result = await run("member.add", {
          people: parseRoster(v.text).rows,
        });
        if (result) go({ view: "members", filter: "pending" });
        return result;
      },
    });
  }
  const columns: Col<Person>[] = [
    {
      id: "name",
      name: "ชื่อสมาชิก",
      width: 168,
      value: (m) => m.name,
      cell: (m) => (
        <Name
          value={m.name}
          secondary={
            greetings.has(m.id)
              ? "ทักแนะนำตัว"
              : delegatedToManager(m)
                ? "รอหัวหน้าจัด RM"
                : can("member.access") &&
                    !alumni &&
                    m.status === "approved" &&
                    !m.activated
                  ? !m.owner && can("member.assign") && hasRM
                    ? "รอมอบหมาย RM"
                    : m.portalInvitation?.status === "none" &&
                        accessProgress(m) === "new"
                      ? "ยังไม่ได้ออกลิงก์"
                      : "รอเข้าใช้ครั้งแรก"
                  : undefined
          }
        />
      ),
    },
    {
      id: "status",
      name: "สถานะ",
      width: 112,
      value: (m) => m.status,
      cell: (m) => <Badge value={m.status} />,
    },
    {
      id: "company",
      name: "บริษัท",
      width: 130,
      value: (m) => m.company,
      cell: (m) => m.company || "—",
    },
    {
      id: "student",
      name: "รหัสผู้เรียน",
      width: 120,
      value: (m) => m.student,
      cell: (m) => m.student || "—",
    },
    {
      id: "code",
      name: "Member ID",
      width: 105,
      value: (m) => m.code,
      cell: (m) => m.code,
      optional: true,
    },
    {
      id: "contact",
      name: "ช่องทางติดต่อ",
      width: 132,
      value: (m) => m.contact,
      cell: (m) => m.contact || "—",
    },
    {
      id: "language",
      name: "ภาษา",
      width: 82,
      value: (m) => label(m.language),
      cell: (m) => label(m.language),
      optional: true,
    },
    {
      id: "owner",
      name: "ผู้ดูแลหลัก",
      width: 135,
      value: (m) => m.assigned || m.rmHandoff?.name || "",
      cell: (m) =>
        m.rmHandoff ? (
          <span title={m.rmHandoff.name}>
            {m.rmHandoff.inactive
              ? "เลือกหัวหน้าใหม่"
              : m.rmHandoff.manager === d.context.grant
                ? "รอคุณจัด RM"
                : "รอ " + m.rmHandoff.name.split(" ")[0]}
          </span>
        ) : m.assigned ? (
          <Name size={21} value={m.assigned.split(" ")[0]} />
        ) : (
          <span className="muted">
            {m.status === "approved" ? coveringRoot : "—"}
          </span>
        ),
    },
    {
      id: "group",
      name: "กลุ่มเรียน",
      width: 100,
      value: (m) => byId(d.teams, m.liveGroup)?.name ?? "",
      cell: (m) => byId(d.teams, m.liveGroup)?.name || "—",
      optional: !alumni,
    },
    {
      id: "activity",
      name: "ใช้งานล่าสุด",
      width: 100,
      value: (m) => m.lastSeen ?? "",
      cell: (m) =>
        m.lastSeen ? when(m.lastSeen) : m.activated ? "เปิดใช้งาน" : "ยังไม่เข้าใช้",
      optional: !me && !alumni,
    },
    {
      id: "joined",
      name: "ลงทะเบียน",
      width: 98,
      value: (m) => m.created,
      cell: (m) => day(m.created),
      optional: me || alumni,
    },
    {
      id: "more",
      name: "จัดการ",
      width: 78,
      right: true,
      cell: (m) => (
        <Actions
          items={personActions(m)}
          trigger={
            <MantineActionIcon
              variant="subtle"
              size="sm"
              className="more"
              aria-label={"จัดการ " + m.name}
            >
              <Ellipsis size={17} />
            </MantineActionIcon>
          }
        />
      ),
    },
  ];
  if (q.id)
    return open ? (
      <MemberProfile person={open} />
    ) : (
      <>
        <Header back={{ view: q.view }} title="รายละเอียดสมาชิก" />
        <Empty title="ไม่พบสมาชิกในขอบเขตนี้" />
      </>
    );
  if (q.tab === "access" && can("member.access")) return <AccountAccess />;
  if (alumni && d.cohort.state !== "alumni")
    return (
      <>
        <Header />
        <Empty
          title="รุ่นนี้ยังอยู่ระหว่างหลักสูตร"
          hint="เมื่อปิดรุ่น ช่องทางติดต่อและดีลที่ยังเปิดอยู่จะติดตามต่อได้ที่นี่"
          action={
            <Button onClick={() => go({ view: "members" })}>
              เปิดทะเบียนปัจจุบัน
            </Button>
          }
        />
      </>
    );
  if (alumni)
    columns.splice(1, 1, {
      id: "entitlement",
      name: "บริการ",
      width: 140,
      value: (m) => m.extraTo ?? "",
      cell: (m) => (
        <span>
          {m.extraTo && Date.parse(m.extraTo) > Date.now()
            ? "เสริมถึง " + day(m.extraTo)
            : "พื้นฐาน"}
        </span>
      ),
    });
  return (
    <>
      <Header>
        {can("member.access") && !alumni && (
          <Button onClick={() => go({ view: "members", tab: "access" })}>
            ยังไม่เข้าใช้งาน (
            {
              d.people.filter((m) => !m.activated && m.status === "approved")
                .length
            }
            )
          </Button>
        )}
        {can("member.add") && !alumni && (
          <>
            <IconButton
              icon={FileUp}
              title="นำเข้ารายชื่อ"
              onClick={importPeople}
            />
            {mayInvite && compactActions ? (
              <IconButton icon={Plus} title="เพิ่มสมาชิก" onClick={addPerson} />
            ) : (
              <Button
                kind={mayInvite ? "" : "primary"}
                icon={Plus}
                onClick={addPerson}
              >
                เพิ่มสมาชิก
              </Button>
            )}
            {mayInvite && (
              <NamedInvitations
                key={JSON.stringify([
                  d.context.id,
                  d.context.grant,
                  d.context.cohort,
                ])}
              />
            )}
          </>
        )}
      </Header>
      <List
        rows={
          alumni ? d.people.filter((x) => x.status === "approved") : d.people
        }
        columns={columns.filter(
          (c) =>
            !(
              d.context.role === "D" &&
              ["company", "contact", "code", "owner", "more"].includes(c.id)
            ),
        )}
        placeholder="ค้นหาชื่อ บริษัท เบอร์ หรือรหัส"
        searchText={(m) =>
          [m.name, m.company, m.contact, m.code, m.student, m.assigned].join(
            " ",
          )
        }
        filters={[
          {
            id: "pending",
            name: "รอพิจารณา",
            match: (m) => m.status === "pending",
          },
          {
            id: "approved",
            name: "อนุมัติแล้ว",
            match: (m) => m.status === "approved",
          },
          {
            id: "inactive",
            name: "ยังไม่เข้าใช้งาน",
            match: (m) => !m.activated && m.status === "approved",
          },
          {
            id: "suspended",
            name: "พักสิทธิ์",
            match: (m) => m.status === "suspended",
          },
          ...(can("member.assign") || d.context.role === "P"
            ? [
                {
                  id: "unassigned",
                  name: coveringRoot,
                  match: (m: Person) =>
                    can("member.assign")
                      ? waiting.has(m.id)
                      : !m.owner && m.status === "approved",
                },
              ]
            : []),
          ...(can("member.dispatch") && d.people.some(delegatedToManager)
            ? [
                {
                  id: "dispatched",
                  name: "รอหัวหน้าจัด RM",
                  match: delegatedToManager,
                },
              ]
            : []),
          ...(me && greetings.size
            ? [
                {
                  id: "greetings",
                  name: "รอทักแนะนำตัว",
                  match: (m: Person) => greetings.has(m.id),
                },
              ]
            : []),
          ...d.staff
            .filter((s) => s.role === "R")
            .map((s) => ({
              id: s.id,
              name: s.name,
              match: (m: Person) => m.owner === s.id,
            })),
        ]}
        bulk={
          can("member.assign") || (can("member.review") && !alumni)
            ? (rows, clear) =>
                !alumni &&
                rows.every((m) => m.status === "pending") &&
                can("member.review") ? (
                  <Button
                    kind="primary"
                    icon={UserRoundCheck}
                    onClick={() => approve(rows, clear)}
                  >
                    อนุมัติที่เลือก {rows.length} คน
                  </Button>
                ) : !can("member.assign") ? (
                  <small>เลือกเฉพาะรายชื่อที่รอพิจารณา</small>
                ) : (
                  <>
                    {can("task.assign") && (
                      <Button
                        onClick={() =>
                          assignTask(rows, "care", "", "ติดตามสมาชิก", clear)
                        }
                      >
                        ฝากงานติดตาม
                      </Button>
                    )}
                    {alumni && can("service.update") && (
                      <Button
                        onClick={() =>
                          simple(
                            "service.update",
                            {
                              title: "บริการเสริมหลังจบรุ่น",
                              note: "กำหนดช่วงเวลาทดลอง ไม่มีการคิดค่าบริการ เว้นว่างเพื่อคืนสิทธิ์พื้นฐาน",
                              fields: [
                                {
                                  key: "extraTo",
                                  label: "ใช้บริการเสริมถึง",
                                  type: "time",
                                  optional: true,
                                },
                                { key: "reason", label: "เหตุผล" },
                              ],
                              submit: "ยืนยัน",
                            },
                            { ids: rows.map((r) => r.id) },
                            clear,
                          )
                        }
                      >
                        ขอบเขตบริการ
                      </Button>
                    )}
                    {canDispatch &&
                      !alumni &&
                      rows.every(
                        (p) => p.status === "approved" && !p.owner,
                      ) && (
                        <Button
                          kind={hasRM ? "" : "primary"}
                          icon={UserRoundCog}
                          onClick={() => dispatch(rows, clear)}
                        >
                          ส่งให้หัวหน้า RM
                        </Button>
                      )}
                    {!hasRM && d.cohort.operationsOwner ? (
                      <>
                        <small>Root ดูแลอยู่ เพิ่ม RM ก่อนส่งงานหรือจัดเวร</small>
                        {can("staff.create") && (
                          <Button onClick={() => go({ view: "staff" })}>
                            เพิ่มเจ้าหน้าที่
                          </Button>
                        )}
                      </>
                    ) : (
                      <>
                        <Button
                          icon={CalendarDays}
                          disabled={rows.some((m) => m.status !== "approved")}
                          onClick={() => assign(rows, true, clear)}
                        >
                          ผู้รับเวร
                        </Button>
                        <Button
                          icon={UserRoundCog}
                          disabled={rows.some((m) => m.status !== "approved")}
                          kind="primary"
                          onClick={() => assign(rows, false, clear)}
                        >
                          มอบหมายผู้ดูแล
                        </Button>
                      </>
                    )}
                    {rows.some((m) => m.status !== "approved") && (
                      <small>เลือกเฉพาะคนที่อนุมัติแล้ว</small>
                    )}
                  </>
                )
            : undefined
        }
        onOpen={(m) => patch({ id: m.id })}
        empty="ยังไม่มีรายชื่อในรุ่นนี้"
        emptyAction={
          can("member.add") ? (
            <Button icon={UserPlus} onClick={addPerson}>
              เพิ่มสมาชิก
            </Button>
          ) : undefined
        }
      />
    </>
  );
}
function MemberProfile({ person: m }: { person: Person }) {
  const requests = useMemberRequests(m);
  const { d, can, q, go, patch } = useOffice();
  const { note, personActions, assign, createCase, need, approve } =
    useActions();
  const network = d.network?.nodes.find((n) => n.enrollment === m.id);
  const active = m.status === "approved";
  const extra = [
    { id: "activity", label: "ความเคลื่อนไหว", icon: History },
    ...(active && d.context.pages.includes("history")
      ? [{ id: "calls", label: "การโทร", icon: Phone }]
      : []),
    ...(active && can("member.note")
      ? [{ id: "notes", label: "โน้ต", icon: FileText }]
      : []),
  ];
  const service = [
    ...(active && d.context.pages.includes("cases")
      ? [{ id: "cases", label: "เคสบริการ", icon: MessagesSquare }]
      : []),
    ...(active && d.context.pages.includes("needs")
      ? [{ id: "needs", label: "คำขอ", icon: ClipboardList }]
      : []),
  ];
  const academic = active
    ? [
        { id: "schedule", label: "นัดหมาย", icon: CalendarDays },
        ...(d.surveys.length
          ? [{ id: "surveys", label: "แบบสำรวจ", icon: ClipboardList }]
          : []),
      ]
    : [];
  const groups = [
    { id: "overview", label: "ภาพรวม", items: [{ id: "overview" }] },
    { id: "activity", label: "ประวัติการติดต่อ", items: extra },
    { id: service[0]?.id, label: "งานบริการ", items: service },
    { id: "schedule", label: "การเรียน", items: academic },
  ].filter((g) => g.items.length);
  const section =
    groups.find((g) => g.items.some((i) => i.id === q.section)) ?? groups[0];
  const tab = section.items.find((i) => i.id === q.section)?.id ?? section.id;
  const set = (section: string) => patch({ section }, true);
  const history = d.history.filter((x) => x.person === m.id),
    cases = d.cases.filter((x) => x.person === m.id),
    needs = d.needs.filter((x) => x.person === m.id),
    invites = d.invites.filter((x) => x.person === m.id);
  const back =
    q.from === "tasks" && q.owner
      ? { view: "tasks" as const, id: q.owner }
      : q.from === "work"
        ? { view: "work" as const }
        : { ...q, id: undefined, section: undefined };
  return (
    <>
      <Header title={m.name} back={back}>
        <Badge value={m.status} />
        {can("member.review") && m.status === "pending" ? (
          <Button
            kind="primary"
            icon={UserRoundCheck}
            onClick={() => approve(m, "approved")}
          >
            อนุมัติ
          </Button>
        ) : can("member.assign") &&
          active &&
          (tab !== "overview" || d.cohort.state === "alumni") ? (
          <Button icon={UserRoundCog} onClick={() => assign([m])}>
            {m.owner ? "เปลี่ยน RM" : "มอบหมาย RM"}
          </Button>
        ) : null}
        {can("chat.send") && active && (
          <Button
            kind={m.activated ? "primary" : "flat"}
            icon={MessageSquare}
            onClick={() =>
              go({ view: "chats", id: "rm." + m.id, from: "members" })
            }
          >
            แชตกับสมาชิก
          </Button>
        )}
        <Actions
          items={personActions(m)}
          trigger={
            <MantineActionIcon className="iconbtn" aria-label="คำสั่งอื่น">
              <Ellipsis size={16} />
            </MantineActionIcon>
          }
        />
      </Header>
      <div className="detail">
        <div className="detail-main">
          <Tabs
            active={section.id}
            onChange={set}
            tabs={groups.map((g) => ({ id: g.id, label: g.label }))}
          />
          {section.items.length > 1 && (
            <div className="sub-options">
              <Tabs
                active={tab}
                tabs={
                  section.id === "activity"
                    ? extra
                    : section.id === "schedule"
                      ? academic
                      : service
                }
                onChange={set}
              />
            </div>
          )}
          <div className="scroll-page" key={tab}>
            <div className="readable">
              {requests && (tab === "overview" || tab === "needs") && (
                <div style={{ marginBottom: 16 }}>{requests.actions()}</div>
              )}
              {tab === "overview" && (
                <MemberOverview key={m.id} person={m} select={set} />
              )}
              {["activity", "notes", "calls"].includes(tab) && (
                <>
                  <div className="section-head">
                    <h2>
                      {tab === "activity"
                        ? "ความเคลื่อนไหว"
                        : tab === "notes"
                          ? "บันทึกภายใน"
                          : "ประวัติการโทร"}
                    </h2>
                    {can("member.note") && active && (
                      <Button icon={Plus} onClick={() => note(m)}>
                        เพิ่มบันทึก
                      </Button>
                    )}
                  </div>
                  <Activity
                    items={[
                      ...history.filter((h) =>
                        tab === "notes"
                          ? h.type === "note"
                          : tab === "calls"
                            ? h.type === "call"
                            : true,
                      ),
                      ...(tab === "activity"
                        ? [
                            {
                              id: "registration",
                              person: m.id,
                              at: m.created,
                              by: "ทีมหลักสูตร",
                              type: "registration",
                              text:
                                "ลงทะเบียนเรียน · รุ่น " +
                                d.cohort.number +
                                " " +
                                d.cohort.label,
                            },
                          ]
                        : []),
                    ]}
                  />
                </>
              )}
              {tab === "surveys" && <SurveyHistory person={m.id} />}
              {tab === "schedule" && (
                <>
                  {invites.map((i) => (
                    <div className="line-row" key={i.id}>
                      <span>{byId(d.meetings, i.event)?.title}</span>
                      <small>
                        {dateTime(byId(d.meetings, i.event)?.starts)}
                      </small>
                      <Badge value={i.rsvp}>
                        {i.rsvp === "pending" ? "ยังไม่ตอบ" : label(i.rsvp)}
                      </Badge>
                      {i.attendance && <Badge value={i.attendance} />}
                    </div>
                  ))}
                  {!invites.length && <Empty title="ยังไม่มีคำเชิญ" />}
                </>
              )}
              {tab === "cases" && (
                <>
                  <div className="section-head">
                    <h2>เคสบริการ</h2>
                    {can("case.create") && active && (
                      <Button icon={Plus} onClick={() => createCase(m.id)}>
                        เปิดเคส
                      </Button>
                    )}
                  </div>
                  {cases.map((t) => (
                    <UnstyledButton
                      key={t.id}
                      className="line-row"
                      onClick={() => go({ view: "cases", id: t.id })}
                    >
                      <span>{t.subject}</span>
                      <Badge value={t.state} />
                    </UnstyledButton>
                  ))}
                  {!cases.length && <Empty title="ยังไม่มีเคส" />}
                </>
              )}
              {tab === "needs" && (
                <>
                  <div className="section-head">
                    <h2>ความต้องการ</h2>
                    {can("need.create") && active && (
                      <Button icon={Plus} onClick={() => need(m.id)}>
                        บันทึกเรื่อง
                      </Button>
                    )}
                  </div>
                  {needs.map((n) => (
                    <UnstyledButton
                      className="line-row"
                      key={n.id}
                      onClick={() => go({ view: "needs", id: n.id })}
                    >
                      <span>
                        {n.review?.internalTitle ||
                          (n.followUp && n.description.split("\n")[0]) ||
                          n.subject}
                      </span>
                      <Badge value={n.status} />
                    </UnstyledButton>
                  ))}
                  {!needs.length && <Empty title="ยังไม่มีคำขอ" />}
                </>
              )}
            </div>
          </div>
        </div>
        <aside className="inspector">
          <section>
            <div className="identity">
              <Avatar name={m.name} size={44} />
              <div>
                <h2>{m.name}</h2>
                <small>{m.company || m.student}</small>
              </div>
            </div>
            <div className="inline-actions">
              {m.contact && (
                <span className="btn">
                  {m.contact.includes("@") ? (
                    <Mail size={15} />
                  ) : (
                    <Phone size={15} />
                  )}
                  {m.contact}
                </span>
              )}
              {can("chat.send") && active && (
                <IconButton
                  icon={MessageSquare}
                  title="แชตกับสมาชิก"
                  onClick={() =>
                    go({ view: "chats", id: "rm." + m.id, from: "members" })
                  }
                />
              )}
            </div>
          </section>
          <section>
            <h3>ข้อมูลสมาชิก</h3>
            {m.code && <DetailLine name="Member ID" value={m.code} />}
            <DetailLine name="รหัสผู้เรียน" value={m.student} />
            <DetailLine name="รุ่น" value={d.cohort.label} />
            <DetailLine name="กลุ่ม" value={byId(d.teams, m.liveGroup)?.name} />
            <DetailLine name="ลงทะเบียน" value={fullDate(m.created)} />
            <DetailLine
              name="การเข้าใช้รุ่นนี้"
              value={m.activated ? "เข้าใช้แล้ว" : "ยังไม่เข้าใช้"}
            />
            {m.reason && <DetailLine name="หมายเหตุ" value={m.reason} />}
            {network && (
              <Button onClick={() => go({ view: "network", id: network.id })}>
                ดูเครือข่ายธุรกิจ
              </Button>
            )}
          </section>
          {d.context.role !== "D" && (
            <section>
              <h3>การดูแล</h3>
              <DetailLine
                name="ผู้ดูแล"
                value={
                  m.assigned ||
                  (m.rmHandoff
                    ? m.rmHandoff.inactive
                      ? "เลือกหัวหน้าใหม่"
                      : "รอ " + m.rmHandoff.name + " จัด RM"
                    : fallbackOwner(d.cohort.operationsOwner))
                }
              />
              <DetailLine name="ภาษา" value={label(m.language)} />
              <DetailLine name="เวลาที่สะดวก" value={m.hours} />
              <DetailLine name="ช่องทาง" value={m.preferred} />
              {m.coverage && (
                <DetailLine name="รับเวรถึง" value={dateTime(m.coverageTo)} />
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function AccountAccess() {
  const invitations = useMemberInvitation();
  const { d, q, patch, can } = useOffice();
  const { assign } = useActions();
  const { work, action, portal } = useMemberAccess();
  const send = "notified";
  const rows = d.people.filter((m) => !m.activated && m.status === "approved");
  const mine = new Set(rmOnboarding(d).map((m) => m.id));
  const filters = [
    ...(d.context.role === "R"
      ? [
          {
            id: "mine",
            name: "ฉันรับผิดชอบ",
            match: (m: Person) => mine.has(m.id),
          },
        ]
      : []),
    ...Object.entries(states)
      .filter(
        ([id]) =>
          !["sent", "expired"].includes(id) ||
          (!portal && rows.some((m) => accessProgress(m) === id)),
      )
      .map(([id, name]) => ({
        id,
        name,
        match: (m: Person) => accessProgress(m) === id,
      })),
  ];
  return (
    <>
      <Header title="ยังไม่เข้าใช้งาน" back={{ view: "members" }}>
        {portal && (
          <CopyButton value={new URL("/login", location.origin).href}>
            {({ copied, copy }) => (
              <Button onClick={copy} title="ใช้เข้าสู่ระบบด้วยบัญชีเดิม">
                {copied ? (
                  "คัดลอกแล้ว"
                ) : (
                  <>
                    <span>คัดลอกลิงก์เข้า Portal</span> · บัญชีเดิม
                  </>
                )}
              </Button>
            )}
          </CopyButton>
        )}
      </Header>
      <Tabs
        active={q.filter ?? "all"}
        onChange={(filter) => patch({ filter })}
        tabs={[
          { id: "all", label: "ทั้งหมด", count: rows.length },
          ...filters
            .filter((f) => f.id !== "new" || rows.some(f.match))
            .map((f) => ({
              id: f.id,
              label: f.name,
              count: rows.filter(f.match).length,
            })),
        ]}
      />
      <List
        tableId="access"
        rows={rows}
        filters={filters}
        columns={[
          {
            id: "name",
            name: "ผู้เรียน",
            width: 165,
            value: (m) => m.name,
            cell: (m) => <Name value={m.name} secondary={m.student} />,
          },
          {
            id: "state",
            name: "การแจ้งสมาชิก",
            width: 138,
            value: (m) => states[accessProgress(m)],
            cell: (m) => (
              <Badge
                value={
                  accessProgress(m) === "expired" ? "failed" : accessProgress(m)
                }
              >
                {states[accessProgress(m)]}
              </Badge>
            ),
          },
          {
            id: "contact",
            name: "ช่องทางติดต่อ",
            width: 166,
            value: (m) => m.contact,
            cell: (m) => m.contact || "ไม่มีช่องทาง",
          },
          {
            id: "assigned",
            name: "ผู้รับผิดชอบ",
            width: 144,
            value: (m) => m.assigned,
            cell: (m) => m.assigned || fallbackOwner(d.cohort.operationsOwner),
          },
          {
            id: "expiry",
            name: "บันทึกล่าสุด",
            width: 130,
            value: (m) => m.accessAt ?? "",
            cell: (m) => dateTime(m.accessAt),
          },
          {
            id: "action",
            name: "จัดการ",
            right: true,
            width: 164,
            cell: (m) => (
              <div className="row">
                {invitations.allowed &&
                m.portalInvitation?.status !== "accepted" ? (
                  invitations.trigger(m)
                ) : (
                  <Button onClick={() => work([m], send)} disabled={!m.contact}>
                    {action}
                  </Button>
                )}
                <Actions
                  items={[
                    invitations.allowed &&
                      m.portalInvitation?.status !== "accepted" && {
                        label: action,
                        disabled: !m.contact,
                        run: () => work([m], send),
                      },
                    { label: "ส่งไม่ถึง", run: () => work([m], "failed") },
                    { label: "ขอความช่วยเหลือ", run: () => work([m], "help") },
                    can("member.assign") && {
                      label: m.owner ? "เปลี่ยน RM" : "มอบหมาย RM",
                      run: () => assign([m]),
                    },
                  ]}
                  trigger={
                    <MantineActionIcon
                      variant="subtle"
                      size="sm"
                      className="more"
                      aria-label={"จัดการ " + m.name}
                    >
                      <Ellipsis size={17} />
                    </MantineActionIcon>
                  }
                />
              </div>
            ),
          },
        ]}
        onOpen={(m) => patch({ id: m.id })}
        bulk={(selected, clear) => (
          <>
            {can("member.assign") && (
              <Button onClick={() => assign(selected, false, clear)}>
                มอบหมาย RM
              </Button>
            )}
            <Button
              kind="primary"
              disabled={selected.some((m) => !m.contact)}
              onClick={() => work(selected, send, clear)}
            >
              {action} ({selected.length})
            </Button>
          </>
        )}
        empty="ไม่มีผู้เรียนค้างเปิดบัญชีตามเงื่อนไขนี้"
      />
      {invitations.dialog}
    </>
  );
}
