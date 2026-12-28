import { dealSlice, unownedCallbacks } from "../lib/business";
import { BriefSummary, DealBriefFields } from "@/components/ui/DealBriefFields";
import { UnstyledButton, ActionIcon as MantineActionIcon } from "@mantine/core";
import { useAssignment } from "../lib/assign";
import { useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Columns3,
  CornerUpLeft,
  Ellipsis,
  Handshake,
  List as ListIcon,
  Plus,
  Send,
  UserRoundCheck,
} from "lucide-react";
import type { Deal, Need, OfficeData } from "@c2t/types/office";
import {
  useOffice,
  byId,
  label,
  when,
  dateTime,
  future,
  contactText,
  reason,
  picks,
  type Field,
} from "../lib/context";
import { useActions, personName } from "../lib/work";
import {
  Header,
  Button,
  Actions,
  Name,
  Avatar,
  Empty,
  Activity,
  DetailLine,
  Badge,
  SearchBox,
  Tabs,
} from "../components/Controls";
import { List } from "../components/List";

function useJourneyFilter() {
  const { d, q } = useOffice();
  const entry = d.insights?.journey?.waiting.find(
    (x) => "journey-" + x.key === q.filter,
  );
  if (!q.filter?.startsWith("journey-")) return [];
  return [
    {
      id: q.filter,
      name: entry?.name || "ไม่มีงานค้างในขั้นนี้",
      match: (item: { id: string }) =>
        Boolean(entry?.records?.includes(item.id)),
    },
  ];
}
export function Needs() {
  const assignCallback = useAssignment();
  const focus = useJourneyFilter();
  const { d, q, can, go, patch } = useOffice();
  const { need, simple } = useActions();
  const record = byId(d.needs, q.id);
  const hasBD = d.staff.some((s) => s.role === "B");
  const canSend = can("need.refer") && hasBD;
  if (!record)
    return (
      <>
        <Header
          back={
            q.from === "overview"
              ? { view: "report", tab: "overview" }
              : q.from === "report"
                ? { view: "report", tab: "business" }
                : undefined
          }
        >
          {can("need.create") && (
            <Button kind="primary" icon={Plus} onClick={() => need()}>
              เพิ่มเรื่อง
            </Button>
          )}
        </Header>
        <List<Need>
          rows={
            q.filter === "callback"
              ? [...d.needs].sort(
                  (a, b) =>
                    (a.due || "z").localeCompare(b.due || "z") ||
                    a.at.localeCompare(b.at),
                )
              : d.needs
          }
          columns={[
            {
              id: "subject",
              name: "เรื่องที่ต้องดูแล",
              width: 230,
              value: (n) => n.subject,
              cell: (n) =>
                n.due && n.status === "pending" ? (
                  <div>
                    {n.subject && <span>{n.subject}</span>}
                    <div className="muted">นัด {dateTime(n.due)}</div>
                  </div>
                ) : (
                  n.subject
                ),
            },
            {
              id: "person",
              name: "สมาชิก",
              width: 164,
              value: (n) => personName(d, n.person),
              cell: (n) => <Name value={personName(d, n.person)} />,
            },
            {
              id: "status",
              name: "สถานะ",
              width: 128,
              value: (n) => label(n.status),
              cell: (n) => (
                <Badge value={n.status}>
                  {n.status === "pending" ? "รอติดต่อ" : label(n.status)}
                </Badge>
              ),
            },
            {
              id: "source",
              name: "ที่มา",
              width: 126,
              value: (n) => n.source,
              cell: (n) =>
                n.source === "survey"
                  ? "แบบสำรวจ"
                  : n.source === "member"
                    ? "สมาชิก"
                    : "ทีมดูแล",
            },
            {
              id: "callback",
              name: "ขอติดต่อกลับ",
              width: 105,
              value: (n) => Number(n.callback),
              cell: (n) => (n.callback ? "ขอให้ติดต่อ" : "—"),
            },
            {
              id: "consent",
              name: "ส่งต่อให้ BD",
              value: (n) => Number(n.consent),
              cell: (n) => (n.consent ? "อนุญาตแล้ว" : "ยังไม่อนุญาต"),
            },
            {
              id: "due",
              name: "นัดติดต่อกลับ",
              value: (n) => n.due ?? "",
              cell: (n) => (n.due ? dateTime(n.due) : "—"),
            },
            {
              id: "at",
              name: "สร้างเมื่อ",
              value: (n) => n.at,
              cell: (n) => dateTime(n.at),
            },
          ]}
          filters={[
            ...focus,
            ...(q.filter === unownedCallbacks.id ? [unownedCallbacks] : []),
            {
              id: "callback",
              name: "ขอติดต่อกลับ",
              match: (n) => n.callback && n.status === "pending",
            },
            {
              id: "unassigned",
              name: "รอมอบหมาย",
              match: (n) =>
                !n.owner &&
                !["referred", "closed", "withdrawn"].includes(n.status),
            },
            ...[
              "pending",
              "contacted",
              "consent",
              "ready",
              "referred",
              "declined",
              "closed",
              "withdrawn",
            ].map((id) => ({
              id,
              name: id === "pending" ? "รอติดต่อ" : label(id),
              match: (n: Need) => n.status === id,
            })),
          ]}
          onOpen={(n) => patch({ id: n.id })}
          empty="ยังไม่มีเรื่องให้ติดต่อกลับ"
        />
      </>
    );
  const callbackJob = d.tasks.find(
    (t) =>
      t.source === "callback" && t.ref === record.id && t.state !== "cancelled",
  );
  const n = record,
    m = byId(d.people, n.person),
    linked = byId(d.deals, n.deal);
  const expired =
    ["ready", "referred"].includes(n.status) &&
    !!n.consent &&
    !!n.until &&
    Date.parse(n.until) <= Date.parse(d.now);
  const renew = () =>
    simple(
      "need.update",
      {
        title: "ขอต่ออายุการอนุญาต",
        note: (
          <>
            <p>ให้สมาชิกตรวจและยืนยันขอบเขตเดิมอีกครั้ง สิทธิ์ของคู่ค้าภายนอกจะไม่ต่ออายุด้วย</p>
            <DetailLine name="สมาชิก" value={m?.name} />
            <DetailLine name="หัวข้อ" value={n.subject} />
            <DetailLine name="สรุปที่สมาชิกจะได้รับ" value={n.shared} />
          </>
        ),
        fields: [],
        submit: "ส่งให้สมาชิกตรวจ",
      },
      {
        id: n.id,
        status: "consent",
        text: n.shared,
        owner: n.recipient || linked?.owner,
      },
    );
  const nextOwners = d.staff.filter(
    (s) =>
      s.role === "R" &&
      s.id !== n.owner &&
      (s.id === m?.owner ||
        (s.id === m?.coverage && Date.parse(m.coverageTo ?? "") > Date.now())),
  );
  const recipient: Field = {
    key: "owner",
    label: "BD ที่สมาชิกอนุญาตให้ติดต่อ",
    type: "select",
    options: d.staff
      .filter((s) => s.role === "B")
      .map((s) => ({ value: s.account, label: s.name })),
  };
  const nextAppointment =
    n.due && Date.parse(n.due) > Date.parse(d.now) ? n.due : "";
  const appointment: Field = {
    key: "due",
    type: "time",
    optional: true,
    label: "นัดที่ให้ BD ติดต่อ (ถ้ามี)",
    hint: nextAppointment
      ? "ใช้เวลาที่นัดไว้กับสมาชิก ตรวจเวลาและขอบเขตก่อนส่ง"
      : undefined,
  };
  const recordApproval = () =>
    simple(
      "need.refer",
      {
        title: "บันทึกคำอนุญาตและส่งให้ BD",
        note: "ส่งเฉพาะชื่อ ช่องทางติดต่อ หัวข้อ และสรุปที่ตกลง สมาชิกถอนการอนุญาตได้ใน Portal",
        fields: [
          recipient,
          ...permissionFields,
          { ...contactText, label: "สรุปที่สมาชิกอนุญาต", max: 1200 },
          appointment,
        ],
        initial: { due: nextAppointment },
        submit: "ยืนยันและส่งให้ BD",
      },
      { id: n.id },
      (id) => go({ view: "deals", id }),
    );
  const update = (status: string) =>
    simple(
      "need.update",
      {
        title:
          status === "consent"
            ? "ขออนุญาตส่งต่อให้ BD"
            : status === "closed"
              ? "ปิดคำขอ"
              : "ลงผลการติดต่อ",
        note:
          status === "consent"
            ? "สมาชิกจะตรวจชื่อ ช่องทางติดต่อ หัวข้อ และสรุปด้านล่างก่อนเลือกอนุญาต ข้อมูลอื่นใน CRM จะไม่ถูกส่งต่อ"
            : n.subject,
        fields: [
          ...(status === "consent" ? [recipient] : []),
          {
            ...contactText,
            label: status === "consent" ? "สรุปที่ต้องการส่งให้ BD" : "บันทึกภายใน",
            max: 1200,
          },
        ],
        initial: status === "consent" ? { text: n.shared || "" } : {},
        submit: status === "consent" ? "ส่งให้สมาชิกตรวจ" : "บันทึก",
      },
      { id: n.id, status },
    );
  const refer = () =>
    simple(
      "need.refer",
      {
        title: "ยืนยันส่งต่อทีม BD",
        note: (
          <>
            <DetailLine name="สมาชิก" value={m?.name} />
            <DetailLine name="ช่องทาง" value={m?.contact} />
            <DetailLine name="หัวข้อ" value={n.subject} />
            <DetailLine name="ขอบเขตที่ตกลง" value={n.shared} />
            <DetailLine name="ผู้รับ" value={n.recipientName} />
          </>
        ),
        fields: [appointment],
        initial: { due: nextAppointment },
        submit: "ส่งต่อให้ BD",
      },
      { id: n.id },
      (id) => go({ view: "deals", id }),
    );
  return (
    <>
      <Header back={{ ...q, id: undefined }} title={n.subject}>
        <Badge value={n.status}>
          {n.status === "pending" ? "รอติดต่อ" : label(n.status)}
        </Badge>
        {expired && can("need.update") ? (
          <Button kind="primary" onClick={renew}>
            ขอต่ออายุการอนุญาต
          </Button>
        ) : n.deal ? (
          <Button
            kind="primary"
            onClick={() => go({ view: "deals", id: n.deal })}
          >
            เปิดดีล
            <ArrowRight size={14} />
          </Button>
        ) : !canSend ? null : n.status === "ready" &&
          d.staff.some((s) => s.role === "B" && s.account === n.recipient) ? (
          <Button kind="primary" onClick={refer} icon={Send}>
            ตรวจและส่งให้ BD
          </Button>
        ) : (
          ["contacted", "pending"].includes(n.status) && (
            <Button kind="primary" onClick={() => update("consent")}>
              ขออนุญาตส่งต่อ
            </Button>
          )
        )}
      </Header>
      <div className="detail">
        <div className="detail-main">
          <div className="readable">
            <div className="section-head">
              <h2>{n.subject}</h2>
              <small>{dateTime(n.at)}</small>
            </div>
            <p className="preline">{n.description}</p>
            <div className="spaced">
              <DetailLine
                name="ขอให้ทีมติดต่อกลับ"
                value={n.callback ? "ใช่" : "ยังไม่ได้ระบุ"}
              />
              <DetailLine
                name="อนุญาตให้ส่งต่อ"
                value={
                  expired
                    ? "หมดอายุเมื่อ " + dateTime(n.until)
                    : n.consent
                      ? n.until
                        ? "อนุญาตถึง " + dateTime(n.until)
                        : [
                            n.recipientName,
                            n.via === "call"
                              ? "โทรศัพท์"
                              : n.via === "chat"
                                ? "แชต"
                                : "Portal",
                            dateTime(n.confirmedAt),
                          ].join(" · ")
                      : "ยังไม่ได้รับอนุญาต"
                }
              />
              {n.due && <DetailLine name="นัดติดต่อกลับ" value={dateTime(n.due)} />}
              <DetailLine name="ข้อมูลที่ส่งให้ BD ได้" value={n.shared} />
              {!hasBD &&
                can("need.refer") &&
                !n.deal &&
                ["pending", "contacted", "consent", "ready"].includes(
                  n.status,
                ) && (
                  <p className="inline-warning">
                    รุ่นนี้ยังไม่มี BD ให้ Root เพิ่มบัญชี BD ในรุ่นนี้ก่อนส่งต่อ
                    ระหว่างนี้บันทึกผลติดต่อได้ตามปกติ
                    {can("staff.create") && (
                      <Button onClick={() => go({ view: "staff" })}>
                        เปิดบัญชีเจ้าหน้าที่
                      </Button>
                    )}
                  </p>
                )}
              {canSend &&
                can("need.update") &&
                !n.deal &&
                ["ready", "consent"].includes(n.status) && (
                  <Button onClick={() => update("consent")}>
                    ขออนุญาตใหม่เมื่อเปลี่ยนผู้รับ
                  </Button>
                )}
              {linked && <DetailLine name="ผลจาก BD" value={linked.next} />}
            </div>
            {!n.deal && n.status !== "closed" && (
              <div className="inline-actions spaced">
                {n.status === "pending" &&
                  n.callback &&
                  m &&
                  can("task.assign") &&
                  ["X", "L"].includes(d.context.role) &&
                  (callbackJob ? (
                    <Button
                      onClick={() => go({ view: "tasks", id: callbackJob.id })}
                    >
                      ดูงานติดต่อกลับ
                    </Button>
                  ) : (
                    <Button
                      onClick={() =>
                        assignCallback([m], "callback", n.id, "ติดต่อกลับตามคำขอ")
                      }
                    >
                      มอบหมายให้ติดต่อกลับ
                    </Button>
                  ))}
                {n.status === "pending" && (
                  <Button onClick={() => update("contacted")}>
                    ลงผลการติดต่อ
                  </Button>
                )}
                {canSend &&
                  ["pending", "contacted", "consent"].includes(n.status) && (
                    <Button onClick={recordApproval}>
                      อนุญาตทางโทรศัพท์หรือแชตแล้ว
                    </Button>
                  )}
                <Button onClick={() => update("closed")}>ปิดคำขอ</Button>
              </div>
            )}
            <Activity
              items={d.history.filter(
                (h) =>
                  h.person === n.person &&
                  h.type === "need" &&
                  (!h.topic || h.topic === n.id),
              )}
            />
          </div>
        </div>
        <aside className="inspector">
          <section>
            <h3>ผู้ขอรับบริการ</h3>
            <Name size={34} value={m?.name ?? "—"} secondary={m?.company} />
            <DetailLine name="ติดต่อ" value={m?.contact} />
            <DetailLine name="RM" value={m?.assigned} />
            <DetailLine
              name="เจ้าของคำขอ"
              value={
                byId(d.staff, n.owner)?.name ||
                (d.cohort.operationsOwner ? "Root ผู้ดูแลรุ่น" : "รอมอบหมาย")
              }
            />
            {can("need.reassign") && !n.deal && n.status !== "closed" && (
              <Button
                kind="flat"
                onClick={() =>
                  nextOwners.length
                    ? simple(
                        "need.reassign",
                        {
                          title: "เปลี่ยนเจ้าของคำขอ",
                          fields: [
                            {
                              key: "owner",
                              label: "ส่งให้",
                              type: "select",
                              options: nextOwners.map((s) => ({
                                value: s.id,
                                label: s.name,
                              })),
                            },
                            reason,
                          ],
                          submit: "ยืนยันมอบหมาย",
                        },
                        { id: n.id },
                      )
                    : go({ view: "members", id: n.person })
                }
              >
                {nextOwners.length ? "เปลี่ยนผู้รับผิดชอบ" : "จัดผู้รับเวรที่หน้าสมาชิก"}
              </Button>
            )}
            <Button onClick={() => go({ view: "members", id: n.person })}>
              เปิดข้อมูลสมาชิก
            </Button>
          </section>
        </aside>
      </div>
    </>
  );
}
const stageFor = (t: Deal) =>
  t.paused
    ? "พักการติดตาม"
    : t.owner && t.stage === "new"
      ? "ยังไม่ได้ติดต่อ"
      : t.stage;
const stages = [
  "new",
  "ยังไม่ได้ติดต่อ",
  "พักการติดตาม",
  "contacted",
  "negotiating",
  "returned",
  "won",
  "lost",
  "withdrawn",
];
export function Deals() {
  const focus = useJourneyFilter();
  const { d, q, go, patch } = useOffice();
  const [query, setQuery] = useState("");
  const record = byId(d.deals, q.id);
  const board = q.tab === "board";
  const partner = d.context.role === "Y";
  if (record) return <DealDetail deal={record} />;
  const shownStages = stages.filter(
    (s) =>
      !["พักการติดตาม", "ยังไม่ได้ติดต่อ", "withdrawn"].includes(s) ||
      d.deals.some((t) => stageFor(t) === s),
  );
  const bd = import.meta.env.MODE === "portal" && d.context.role === "B";
  const active = (deal: Deal) =>
    !deal.paused && ["new", "contacted", "negotiating"].includes(deal.stage);
  const rank = (deal: Deal) =>
    !active(deal)
      ? deal.stage === "returned"
        ? 3
        : 4
      : deal.due && Date.parse(deal.due) < Date.parse(d.now)
        ? 0
        : deal.stage === "new" || !deal.due
          ? 1
          : 2;
  const ordered = bd
    ? [...d.deals].sort(
        (a, b) =>
          rank(a) - rank(b) ||
          (active(a) && active(b)
            ? (a.due || "z").localeCompare(b.due || "z")
            : 0),
      )
    : d.deals;
  const rows = ordered.filter((r) =>
    [r.name, r.topic, r.next, r.brief?.company, r.brief?.industry]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Header
        back={
          q.from === "report" ? { view: "report", tab: "business" } : undefined
        }
      />
      {!partner && (
        <Tabs
          active={board ? "board" : "list"}
          onChange={(tab) =>
            patch({ tab, filter: undefined, query: undefined })
          }
          tabs={[
            { id: "list", label: "รายการ", icon: ListIcon },
            { id: "board", label: "ขั้นตอนดีล", icon: Columns3 },
          ]}
        />
      )}
      {board ? (
        <>
          <div className="toolbar">
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder="ค้นหาดีลหรือสมาชิก"
            />
            <small>{rows.length} ดีล</small>
          </div>
          <div className="pipeline">
            {shownStages.map((stage) => {
              const deals = rows.filter((x) => stageFor(x) === stage);
              return (
                <section key={stage}>
                  <div className="section-head">
                    <Badge value={stage} />
                    <small>{deals.length}</small>
                  </div>
                  {deals.map((t) => (
                    <UnstyledButton
                      onClick={() => patch({ id: t.id })}
                      key={t.id}
                    >
                      <strong>{t.topic}</strong>
                      <p>{t.name}</p>
                      <div className="row">
                        <small>
                          {t.due ? "นัด " + dateTime(t.due) : when(t.updated)}
                        </small>
                        <div className="space" />
                        {t.assigned && <Avatar name={t.assigned} size={21} />}
                      </div>
                    </UnstyledButton>
                  ))}
                  {!deals.length && <div className="lane-empty">ไม่มีดีล</div>}
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <List<Deal>
          rows={ordered}
          placeholder="ค้นหาดีล"
          columns={[
            {
              id: "topic",
              name: partner ? "รายละเอียดงาน" : "ชื่อดีล",
              width: 225,
              value: (r) => (partner ? r.description : r.topic),
              cell: (r) =>
                partner ? (
                  r.description
                ) : bd && active(r) ? (
                  <div>
                    <span>{r.topic}</span>
                    <div className={rank(r) === 0 ? "op-alert" : "muted"}>
                      {r.due
                        ? (rank(r) === 0 ? "เลยนัด " : "นัด ") + dateTime(r.due)
                        : "ยังไม่นัดครั้งถัดไป"}
                    </div>
                    {r.next && <div className="muted">{r.next}</div>}
                  </div>
                ) : (
                  r.topic
                ),
            },
            ...(!partner
              ? [
                  {
                    id: "person",
                    name: "สมาชิก",
                    width: 142,
                    value: (r: Deal) => r.name,
                    cell: (r: Deal) => <Name value={r.name} />,
                  },
                ]
              : []),
            {
              id: "stage",
              name: "ขั้นตอน",
              width: 130,
              value: (r) => label(stageFor(r)),
              cell: (r) => <Badge value={stageFor(r)} />,
            },
            ...(!partner
              ? [
                  {
                    id: "owner",
                    name: "ผู้ดูแลดีล",
                    width: 133,
                    value: (r: Deal) => r.assigned,
                    cell: (r: Deal) =>
                      r.assigned ? (
                        <Name value={r.assigned.split(" ")[0]} size={21} />
                      ) : (
                        "รอผู้รับ"
                      ),
                  },
                  {
                    id: "next",
                    name: "ขั้นตอนถัดไป",
                    width: 186,
                    value: (r: Deal) => r.next,
                    cell: (r: Deal) => r.next || "—",
                  },
                ]
              : []),
            {
              id: "due",
              name: partner ? "สิ้นสุดสิทธิ์" : "นัดถัดไป",
              width: 133,
              value: (r) => r.partnerUntil ?? r.due,
              cell: (r) => dateTime(partner ? r.partnerUntil : r.due),
            },
            {
              id: "updated",
              name: "อัปเดตล่าสุด",
              value: (r) => r.updated,
              cell: (r) => when(r.updated),
            },
          ]}
          filters={[
            ...focus,
            ...(q.filter?.startsWith("business-")
              ? [dealSlice(d, q.filter)]
              : []),
            {
              id: "overdue",
              name: "เกินนัดติดตาม",
              match: (r) =>
                active(r) && !!r.due && Date.parse(r.due) < Date.parse(d.now),
            },
            ...shownStages.map((id) => ({
              id,
              name: label(id),
              match: (r: Deal) => stageFor(r) === id,
            })),
          ]}
          onOpen={(r) => go({ ...q, id: r.id })}
          empty={partner ? "ยังไม่มีงานที่เปิดให้เข้าถึง" : "ยังไม่มีดีลในขอบเขตนี้"}
        />
      )}
    </>
  );
}
function DealDetail({ deal: t }: { deal: Deal }) {
  const { d, q, go, can } = useOffice();
  const { simple } = useActions();
  const closed = ["won", "lost", "withdrawn"].includes(t.stage),
    partner = d.context.role === "Y";
  const staff = d.staff
    .filter((x) => x.role === "B")
    .map((x) => ({ value: x.account, label: x.name }));
  const fixed = { id: t.id, version: t.version };
  // These two commands recheck this deal's version and access on the server.
  const sameDeal = (data: OfficeData) =>
    data.deals.some(
      (row) =>
        row.id === t.id &&
        row.owner === t.owner &&
        row.version === t.version &&
        row.stage === t.stage &&
        !row.paused,
    );
  const connections =
    d.network?.nodes.filter((n) => n.deals?.includes(t.id)) ?? [];
  const req = byId(d.needs, t.need);
  const blocked =
    t.paused ||
    (!closed &&
      !!req &&
      (!req.consent ||
        (!!req.until && Date.parse(req.until) <= Date.parse(d.now))));
  const accept = !t.owner && can("deal.work");
  const due: Field = {
    key: "due",
    label: "กำหนดติดตาม (เวลาไทย)",
    type: "time",
  };
  function action(next: string) {
    const more = next === "more";
    const end = ["won", "lost"].includes(next);
    const title = more
      ? "ตอบข้อมูลที่ BD ขอ"
      : accept
        ? "รับดีลนี้"
        : next === "returned"
          ? "ขอข้อมูลจาก RM"
          : end
            ? label(next)
            : "บันทึกขั้นตอนถัดไป";
    const fields: Field[] = [];
    if (!t.owner && d.context.role === "X")
      fields.push({
        key: "owner",
        label: "มอบหมายให้ BD",
        type: "select",
        options: staff,
      });
    if (next === "progress")
      fields.push({
        key: "stage",
        type: "select",
        label: "ขั้นตอน",
        options: [
          ...(t.stage === "new" ? [{ value: "new", label: "ยังไม่ได้ติดต่อ" }] : []),
          ...picks(["contacted", "negotiating"]),
        ],
      });
    fields.push({
      ...contactText,
      label: end
        ? "สรุปผลและเหตุผล"
        : more
          ? "ข้อมูลเพิ่มเติมที่ส่งได้"
          : next === "returned"
            ? "ข้อมูลที่ยังขาด"
            : "แผนดำเนินการที่แจ้ง RM",
      max: 900,
    });
    if (next === "progress" || next === "won")
      fields.push({
        key: "value",
        label: next === "won" ? "มูลค่าที่ตกลงจริง (บาท)" : "มูลค่าประเมิน (บาท)",
        type: "number",
        optional: true,
        min: 0,
        max: 999999999999,
        hint: "เว้นว่างเมื่อยังไม่ทราบ",
      });
    if (next === "lost")
      fields.push({
        key: "loss",
        label: "เหตุผลหลัก",
        type: "select",
        options: picks([
          "ราคา",
          "ช่วงเวลา",
          "ไม่ตรงความต้องการ",
          "เลือกผู้ให้บริการอื่น",
          "ติดต่อไม่ได้",
          "อื่น ๆ",
        ]),
      });
    if (!end) fields.push(due);
    if (next === "progress")
      fields.push({
        key: "brief",
        type: "custom",
        label: "รายละเอียดโอกาสธุรกิจ",
        optional: true,
        render: (v, set) => (
          <DealBriefFields
            value={(v.brief ?? {}) as NonNullable<Deal["brief"]>}
            onChange={(value) => set("brief", value)}
          />
        ),
      });
    simple(
      more ? "deal.more" : "deal.work",
      {
        sameRecord: more ? undefined : sameDeal,
        title,
        note: t.topic,
        initial: {
          due: t.due && Date.parse(t.due) > Date.now() ? t.due : future(24),
          stage: next === "progress" ? t.stage : next,
          ...(next === "progress" ? { brief: t.brief, value: t.value } : {}),
        },
        fields,
        submit: title,
      },
      fixed,
    );
  }
  function transfer() {
    simple(
      "deal.transfer",
      {
        title: "ส่งต่อผู้ดูแลดีล",
        fields: [
          {
            key: "owner",
            label: "ผู้รับใหม่",
            type: "select",
            options: staff.filter((x) => x.value !== t.owner),
          },
          ...permissionFields,
          { ...contactText, label: "สิ่งที่ต้องรับช่วง" },
        ],
        submit: "ส่งต่อ",
      },
      fixed,
    );
  }
  function external() {
    simple(
      "deal.partner",
      {
        title: "มอบหมายเฉพาะงานให้คู่ค้า",
        note: "คู่ค้าเห็นเฉพาะสรุปงานที่กรอก ไม่เห็นชื่อสมาชิกหรือประวัติ CRM",
        fields: [
          {
            key: "partner",
            label: "คู่ค้าที่อนุมัติ",
            type: "select",
            options: d.staff
              .filter((s) => s.role === "Y")
              .map((s) => ({ value: s.id, label: s.name })),
          },
          { ...contactText, label: "สรุปงานที่เปิดให้คู่ค้า" },
          { key: "until", label: "เปิดให้เข้าถึงถึง (ไทย)", type: "time" },
          {
            key: "confirmed",
            label: "ได้รับอนุญาตให้ส่งสรุปนี้แก่คู่ค้ารายนี้แล้ว",
            type: "check",
          },
        ],
        submit: "มอบหมายงาน",
      },
      fixed,
    );
  }
  return (
    <>
      <Header title={t.topic} back={{ ...q, id: undefined }}>
        <Badge value={stageFor(t)} />
        {partner && (
          <Button
            kind="primary"
            onClick={() =>
              simple(
                "deal.updatePartner",
                {
                  title: "รายงานความคืบหน้า",
                  fields: [contactText],
                  submit: "ส่งให้ BD",
                },
                fixed,
              )
            }
          >
            รายงานผล
          </Button>
        )}
        {blocked && !t.paused && (
          <Button onClick={() => go({ view: "needs", id: t.need })}>
            {req?.status === "consent" ? "รอสมาชิกยืนยัน" : "เปิดคำขอที่หมดอายุ"}
          </Button>
        )}
        {!t.paused && t.stage === "won" && can("deal.income") && (
          <Button
            kind="primary"
            onClick={() =>
              simple(
                "deal.income",
                {
                  sameRecord: sameDeal,
                  title: "ยืนยันรายรับจริงของ C2T",
                  note: "ระบุยอดรวมที่ได้รับจริงของดีลนี้ การแก้ยอดจะเก็บประวัติและใช้ยอดล่าสุดในรายงาน",
                  fields: [
                    {
                      key: "income",
                      label: "ยอดรับจริง (บาท)",
                      type: "number",
                      min: 0,
                      max: 999999999999,
                    },
                    {
                      key: "evidence",
                      label: "ที่มาของยอดหรือเลขที่เอกสาร",
                      max: 300,
                    },
                  ],
                  initial: { income: t.income ?? "" },
                  submit: "ยืนยันยอด",
                },
                fixed,
              )
            }
          >
            {t.income === undefined
              ? "ยืนยันรายรับ"
              : "แก้ยอดรับ " + t.income.toLocaleString() + " บาท"}
          </Button>
        )}
        {!closed && accept && can("deal.transfer") && !blocked && (
          <Button onClick={transfer}>มอบหมาย BD ใหม่</Button>
        )}
        {!blocked &&
          !accept &&
          can("deal.work") &&
          !closed &&
          t.stage !== "returned" && (
            <Button
              kind="primary"
              icon={accept ? UserRoundCheck : Plus}
              onClick={() => action(accept ? t.stage : "progress")}
            >
              {accept ? "รับดีล" : "อัปเดตดีล"}
            </Button>
          )}
        {!blocked && can("deal.more") && t.stage === "returned" && (
          <Button kind="primary" onClick={() => action("more")}>
            ตอบคำถาม BD
          </Button>
        )}
        {!blocked &&
          can("deal.work") &&
          !closed &&
          !accept &&
          t.stage !== "returned" && (
            <Actions
              trigger={
                <MantineActionIcon className="iconbtn" aria-label="จัดการดีล">
                  <Ellipsis size={17} />
                </MantineActionIcon>
              }
              items={[
                {
                  label: "ขอข้อมูลเพิ่มจาก RM",
                  icon: CornerUpLeft,
                  run: () => action("returned"),
                },
                can("deal.transfer") && {
                  label: "เปลี่ยนผู้รับผิดชอบ",
                  icon: ArrowLeftRight,
                  run: transfer,
                },
                can("deal.partner") &&
                  d.staff.some((s) => s.role === "Y") && {
                    label: "ส่งงานให้คู่ค้า",
                    icon: Handshake,
                    run: external,
                  },
                { label: "ปิดดีลสำเร็จ", icon: Check, run: () => action("won") },
                { label: "ปิดไม่สำเร็จ", run: () => action("lost"), danger: true },
              ]}
            />
          )}
      </Header>
      {t.receipts?.map((r, i) => (
        <DetailLine
          key={i}
          name={dateTime(r.at) + " · " + r.by}
          value={r.amount.toLocaleString() + " บาท · " + r.evidence}
        />
      ))}
      <div className="detail">
        <div className="detail-main">
          <div className="scroll-page">
            <div className="readable">
              <h2>{partner ? "งานที่ได้รับ" : t.topic}</h2>
              <p className="preline spaced">{t.description}</p>
              {t.next && (
                <div className="last-contact">
                  <div className="section-head">
                    <h3>
                      {closed
                        ? "ผลการเจรจา"
                        : t.stage === "returned"
                          ? "ข้อมูลที่ BD ขอ"
                          : "ขั้นตอนถัดไป"}
                    </h3>
                    <small>{dateTime(t.due)}</small>
                  </div>
                  <p>{t.next}</p>
                </div>
              )}
              <BriefSummary value={t.brief} />
              {connections.length > 0 && (
                <>
                  <div className="section-head spaced">
                    <h3>เครือข่ายที่เกี่ยวข้อง</h3>
                  </div>
                  <div className="inline-actions">
                    {connections.map((n) => (
                      <Button
                        key={n.id}
                        icon={ArrowRight}
                        onClick={() =>
                          go({ view: "network", id: n.id, event: t.id })
                        }
                      >
                        {n.kind === "referral" ? "ดูเส้นทางแนะนำ" : n.name}
                      </Button>
                    ))}
                  </div>
                </>
              )}
              <div className="section-head spaced">
                <h2>ประวัติดีล</h2>
              </div>
              <Activity
                items={t.history}
                empty={
                  accept && !blocked && !closed
                    ? "รับดีลเพื่อดูประวัติการติดตาม"
                    : "ยังไม่มีการบันทึกความคืบหน้า"
                }
              />
            </div>
          </div>
        </div>
        <aside className="inspector">
          {!partner && (
            <section>
              <h3>ข้อมูลที่ได้รับอนุญาต</h3>
              <Name value={t.name} size={31} />
              <DetailLine
                name="ติดต่อ"
                value={
                  t.contact ||
                  (accept && !blocked && !closed
                    ? "รับดีลเพื่อดูช่องทางติดต่อ"
                    : "ไม่ได้เปิดเผย")
                }
              />
              {t.person && d.context.pages.includes("members") && (
                <Button onClick={() => go({ view: "members", id: t.person })}>
                  ดูสมาชิก
                </Button>
              )}
            </section>
          )}
          <section>
            {!partner && (
              <DetailLine name="ผู้ดูแล" value={t.assigned || "รอรับ"} />
            )}
            <DetailLine name="แก้ไข" value={dateTime(t.updated)} />
            {t.partnerUntil && (
              <DetailLine name="คู่ค้าถึง" value={dateTime(t.partnerUntil)} />
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

const permissionFields: Field[] = [
  {
    key: "via",
    type: "select",
    label: "สมาชิกอนุญาตทาง",
    options: [
      { value: "call", label: "โทรศัพท์" },
      { value: "chat", label: "แชต" },
    ],
  },
  {
    key: "confirmed",
    type: "check",
    label: "สมาชิกอนุญาตให้ส่งเรื่องและช่องทางติดต่อแก่ผู้รับคนนี้แล้ว",
  },
];
