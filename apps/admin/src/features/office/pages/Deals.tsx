import { activeDeal as active, reviewQueue } from "@c2t/types/office-work";
import {
  dealSlice,
  ticketRef,
  unownedCallbacks,
  dealPriority,
  orderedDeals,
} from "../lib/business";
import { BriefSummary, DealBriefFields } from "@/components/ui/DealBriefFields";
import { UnstyledButton, ActionIcon as MantineActionIcon } from "@mantine/core";
import { useAssignment } from "../lib/assign";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  Columns3,
  CornerUpLeft,
  Ellipsis,
  Handshake,
  List as ListIcon,
  Plus,
  Send,
} from "lucide-react";
import type { Deal, Need, OfficeData } from "@c2t/types/office";
import {
  useOffice,
  byId,
  label,
  when,
  dateTime,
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
import { teamHeading } from "../lib/teamHeading";
import { DealReview, ReviewSummary } from "../components/DealReview";
import { DealConversation } from "../components/DealConversation";
import { DealProgress, DealTicket } from "../components/DealTicket";
import "./deals.css";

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
function requestStatus(n: Need) {
  if (n.status !== "pending" && n.status !== "contacted")
    return label(n.status);
  if (n.followUp) return "รอติดตาม";
  if (n.review?.waitingFor === "manager") return "รอหัวหน้าพิจารณา";
  if (n.review?.waitingFor === "rm") return "รอ RM ตอบ";
  return n.status === "pending" ? "รอติดต่อ" : label(n.status);
}

export function Needs() {
  const assignCallback = useAssignment();
  const focus = useJourneyFilter();
  const { d, q, can, go, patch } = useOffice();
  const { need, simple } = useActions();
  const record = byId(d.needs, q.id);
  const reviews = new Set(reviewQueue(d).map((n) => n.id));
  const manager = d.context.role === "H";
  const hasBD = d.staff.some((s) => s.role === "B");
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
              value: teamHeading,
              cell: (n) =>
                n.due && n.status === "pending" ? (
                  <div>
                    <span>{teamHeading(n)}</span>
                    <div className="muted">นัด {dateTime(n.due)}</div>
                  </div>
                ) : (
                  teamHeading(n)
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
              width: 148,
              value: requestStatus,
              cell: (n) => <Badge value={n.status}>{requestStatus(n)}</Badge>,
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
              id: "handoff",
              name: d.context.role === "R" ? "หัวหน้ารอคำตอบ" : "RM ขอให้พิจารณา",
              match: (n) => reviews.has(n.id),
            },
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
  const canSend = can("need.refer") && hasBD && !m?.paused && !n.followUp;
  const heading = teamHeading(n);
  const closeLabel = n.followUp ? "ปิดการติดตาม" : "ปิดคำขอ";
  const contactLabel = n.followUp ? "บันทึกผล" : "ลงผลการติดต่อ";
  const expired =
    (!linked || !!linked.owner) &&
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
              ? closeLabel
              : contactLabel,
        note:
          status === "consent"
            ? "สมาชิกจะตรวจชื่อ ช่องทางติดต่อ หัวข้อ และสรุปด้านล่างก่อนเลือกอนุญาต ข้อมูลอื่นใน CRM จะไม่ถูกส่งต่อ"
            : heading,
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
      <Header back={{ ...q, id: undefined }} title={heading}>
        <Badge value={n.status}>{requestStatus(n)}</Badge>
        {!m?.paused && expired && can("need.update") ? (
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
              ขอสมาชิกอนุญาตส่งให้ BD
            </Button>
          )
        )}
      </Header>
      <div className="detail">
        <div className="detail-main">
          <div className="readable">
            <div className="section-head">
              <h2 className="preline">{heading}</h2>
              <small>{dateTime(n.at)}</small>
            </div>
            {m && (
              <div className="section-head spaced">
                <Name value={m.name} size={34} secondary={m.company} />
                <small>RM · {m.assigned || "ยังไม่มอบหมาย"}</small>
              </div>
            )}
            {m?.paused && (
              <p className="inline-warning">
                สมาชิกขอพักการติดต่อ รอสมาชิกอนุญาตให้ติดต่ออีกครั้งก่อนส่งต่อให้ BD
              </p>
            )}
            {n.description && n.description !== heading && (
              <p className="preline">{n.description}</p>
            )}
            <ReviewSummary need={n} />
            <DealReview need={n} />
            {n.followUp ? (
              n.due && <DetailLine name="นัดติดตาม" value={dateTime(n.due)} />
            ) : (
              <div className="spaced">
                {(n.callback || !n.review) && (
                  <DetailLine
                    name="ขอให้ทีมติดต่อกลับ"
                    value={n.callback ? "ใช่" : "ยังไม่ได้ระบุ"}
                  />
                )}

                <DetailLine
                  name="การส่งต่อให้ BD"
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
                        : n.status === "consent"
                          ? "รอสมาชิกยืนยัน"
                          : "ยังไม่ได้รับอนุญาต"
                  }
                />
                {n.due && (
                  <DetailLine name="นัดติดต่อกลับ" value={dateTime(n.due)} />
                )}
                {n.shared && (
                  <DetailLine
                    name={n.consent ? "ข้อมูลที่ส่งให้ BD ได้" : "สรุปที่ขออนุญาต"}
                    value={n.shared}
                  />
                )}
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
            )}
            {!n.deal && n.status !== "closed" && (
              <div className="inline-actions spaced">
                {n.status === "pending" &&
                  n.callback &&
                  m &&
                  !m.paused &&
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
                {!manager &&
                  (n.status === "pending" ||
                    (n.followUp && n.status === "contacted")) && (
                    <Button onClick={() => update("contacted")}>
                      {contactLabel}
                    </Button>
                  )}
                {canSend &&
                  ["pending", "contacted", "consent"].includes(n.status) && (
                    <Button onClick={recordApproval}>
                      อนุญาตทางโทรศัพท์หรือแชตแล้ว
                    </Button>
                  )}
                {!manager && (
                  <Button onClick={() => update("closed")}>{closeLabel}</Button>
                )}
              </div>
            )}
            {!manager && (
              <Activity
                items={d.history.filter(
                  (h) =>
                    h.person === n.person &&
                    h.type === "need" &&
                    h.topic === n.id,
                )}
              />
            )}
          </div>
        </div>
        <aside className="inspector">
          <section>
            <h3>ติดต่อสมาชิก</h3>
            <DetailLine
              name="ช่องทาง"
              value={m?.paused ? "พักการติดต่อ" : m?.contact}
            />
            <DetailLine
              name="เจ้าของคำขอ"
              value={
                byId(d.staff, n.owner)?.name ||
                (d.cohort.operationsOwner ? "Root ผู้ดูแลรุ่น" : "รอมอบหมาย")
              }
            />
            {can("need.reassign") &&
              !n.followUp &&
              !n.deal &&
              n.status !== "closed" && (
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
const stageFor = (t: Deal) => {
  if (t.paused) return "พักการติดตาม";
  if (["won", "lost", "withdrawn"].includes(t.stage)) return t.stage;
  if (t.need && !t.owner) return "new";
  if (t.contactAllowed === false) return "รออนุญาต";
  if (t.awaitingAcceptance) return "pickup";
  return t.stage === "new" ? "ยังไม่ได้ติดต่อ" : t.stage;
};
const stageName = (stage: string) =>
  stage === "pickup"
    ? "รอ BD รับเรื่อง"
    : stage === "new"
      ? "รอมอบหมาย BD"
      : label(stage);
const stages = [
  "new",
  "pickup",
  "รออนุญาต",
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
      ![
        "พักการติดตาม",
        "ยังไม่ได้ติดต่อ",
        "withdrawn",
        "pickup",
        "รออนุญาต",
        "new",
      ].includes(s) ||
      s === q.filter ||
      d.deals.some((t) => stageFor(t) === s),
  );
  const bd = d.context.role === "B";
  const rank = (deal: Deal) => dealPriority(deal, d.now);
  const ordered = bd ? orderedDeals(d.deals, d.now) : d.deals;
  const rows = ordered.filter((r) =>
    [ticketRef(r), r.name, r.topic, r.next, r.brief?.company, r.brief?.industry]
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
              placeholder="ค้นหาเลขเคส ดีล หรือสมาชิก"
            />
            <small>{rows.length} ดีล</small>
          </div>
          <div className="pipeline">
            {shownStages.map((stage) => {
              const deals = rows.filter((x) => stageFor(x) === stage);
              return (
                <section key={stage}>
                  <div className="section-head">
                    <Badge value={stage === "pickup" ? "pending" : stage}>
                      {stageName(stage)}
                    </Badge>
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
          placeholder={partner ? "ค้นหางาน" : "ค้นหาเลขเคส ดีล หรือสมาชิก"}
          columns={[
            {
              id: "topic",
              name: partner ? "รายละเอียดงาน" : "ชื่อดีล",
              width: 225,
              value: (r) =>
                partner ? r.description : r.topic + " " + ticketRef(r),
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
              value: (r) => stageName(stageFor(r)),
              cell: (r) => (
                <Badge value={r.awaitingAcceptance ? "pending" : stageFor(r)}>
                  {stageName(stageFor(r))}
                </Badge>
              ),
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
              name: stageName(id),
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
  const { d, q, go, can, run } = useOffice();
  const { simple } = useActions();
  const closed = ["won", "lost", "withdrawn"].includes(t.stage),
    partner = d.context.role === "Y";
  const staff = d.staff
    .filter((x) => x.role === "B" && x.account !== t.owner)
    .map((x) => ({ value: x.account, label: x.name }));
  const fixed = { id: t.id, version: t.version };
  // Changes must still refer to this exact assignment when the dialog submits.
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
  const requestHistory = req
    ? d.history.filter(
        (h) =>
          h.type === "need" && h.topic === req.id && h.person === req.person,
      )
    : [];
  const blocked =
    !!t.paused ||
    (!closed && !partner && (t.owner ? !t.contactAllowed : !req?.consent));
  const open = !blocked && !closed && !partner;
  const canAccept = open && t.awaitingAcceptance && can("deal.accept");
  const canTransfer = open && can("deal.transfer");
  const canReturn = open && !!t.owner && can("deal.return");
  const canWork =
    open && !!t.owner && t.stage !== "returned" && can("deal.work");
  const due: Field = {
    key: "due",
    label: "กำหนดติดตาม (ถ้ามี · เวลาไทย)",
    optional: true,
    type: "time",
  };
  const appointment =
    t.due && Date.parse(t.due) > Date.parse(d.now) ? t.due : "";
  function action(next: string) {
    const more = next === "more";
    const end = ["won", "lost"].includes(next);
    const title = more
      ? "ตอบข้อมูลที่ BD ขอ"
      : next === "returned"
        ? "ขอข้อมูลจาก RM"
        : end
          ? label(next)
          : "บันทึกขั้นตอนถัดไป";
    const fields: Field[] = [];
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
        sameRecord: sameDeal,
        title,
        note: t.topic,
        initial: {
          due: appointment,
          stage: next === "progress" ? t.stage : next,
          ...(next === "progress" ? { brief: t.brief, value: t.value } : {}),
        },
        fields,
        submit: title,
      },
      fixed,
    );
  }
  function returnTicket() {
    simple(
      "deal.return",
      {
        sameRecord: sameDeal,
        title: "คืนเรื่องให้หัวหน้าทีม",
        note: "เมื่อส่งคืน คุณจะเปิดข้อมูลและห้องคุยของเคสนี้ไม่ได้จนกว่าจะได้รับมอบหมายใหม่",
        fields: [{ ...contactText, label: "เหตุผลที่คืนและสิ่งที่ต้องทำต่อ", max: 900 }],
        submit: "ยืนยันส่งคืน",
      },
      fixed,
      () => go({ view: "deals" }),
    );
  }
  function transfer() {
    const reassignment = !!t.owner || !!t.released;
    simple(
      "deal.transfer",
      {
        sameRecord: sameDeal,
        title: t.owner ? "เปลี่ยน BD" : "มอบหมาย BD",
        note: (
          <>
            <DetailLine name="สมาชิก" value={t.name} />
            <DetailLine name="เรื่อง" value={t.topic} />
            <p>
              แจ้งชื่อผู้รับและขอบเขตข้อมูลกับสมาชิกก่อนส่ง ระบบจะเปิดชื่อและช่องทางติดต่อให้ผู้รับคนนี้
            </p>
          </>
        ),
        fields: [
          {
            key: "owner",
            label: "ผู้รับผิดชอบ BD",
            type: "select",
            options: staff,
          },
          {
            ...contactText,
            key: "shared",
            label: "สรุปที่สมาชิกอนุญาตให้ BD เห็น",
            hint: "ระบุสิ่งที่ต้องช่วยและผลที่ต้องการ เฉพาะข้อมูลที่ตกลงกับสมาชิก",
            max: 1200,
          },
          ...permissionFields,
          {
            ...contactText,
            label: reassignment
              ? "เหตุผลที่เปลี่ยน BD (เฉพาะทีมดูแล)"
              : "เหตุผลที่มอบหมาย (ถ้ามี · เฉพาะทีมดูแล)",
            optional: !reassignment,
            max: 900,
          },
          { ...due, hint: "ระบุเฉพาะเมื่อนัดกับสมาชิกแล้ว" },
        ],
        initial: { shared: t.description, due: appointment },
        submit: "ยืนยันมอบหมาย",
      },
      { ...fixed, replaceAppointment: true },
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
      <Header
        title={partner ? t.topic : ticketRef(t)}
        back={{ ...q, id: undefined }}
      >
        <Badge value={t.awaitingAcceptance ? "pending" : stageFor(t)}>
          {stageName(stageFor(t))}
        </Badge>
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
        {canWork && (
          <Button
            kind={t.awaitingAcceptance ? "" : "primary"}
            icon={Plus}
            onClick={() => action("progress")}
          >
            อัปเดตดีล
          </Button>
        )}
        {open && t.owner && can("deal.more") && t.stage === "returned" && (
          <Button kind="primary" onClick={() => action("more")}>
            ตอบคำถาม BD
          </Button>
        )}
        {canWork && (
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
              {partner ? (
                <>
                  <h2>งานที่ได้รับ</h2>
                  <p className="preline spaced">{t.description}</p>
                </>
              ) : (
                <DealTicket
                  deal={t}
                  need={req}
                  closed={closed}
                  blocked={blocked}
                  hasBD={staff.length > 0}
                  onAssign={
                    canTransfer && (!t.owner || staff.length)
                      ? transfer
                      : undefined
                  }
                  onAskRM={
                    canReturn && canWork && !canAccept
                      ? () => action("returned")
                      : undefined
                  }
                  onReturn={canReturn ? returnTicket : undefined}
                  onAccept={
                    canAccept ? () => void run("deal.accept", fixed) : undefined
                  }
                />
              )}
              {t.canJoinChat && (
                <div className="spaced">
                  <DealConversation deal={t} />
                </div>
              )}
              {req && <DealReview need={req} />}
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
              {t.history.length ? (
                <Activity items={t.history} />
              ) : (
                <p className="muted">
                  {t.assignedAt
                    ? "มอบหมายให้ " +
                      t.assigned +
                      " เมื่อ " +
                      dateTime(t.assignedAt)
                    : "ยังไม่มีบันทึกเพิ่มเติม"}
                </p>
              )}
              {req &&
                (requestHistory.length > 0 ||
                  (req.description && req.description !== t.description)) && (
                  <>
                    <div className="section-head spaced">
                      <h3>ประวัติคำขอต้นทาง</h3>
                      <small>{dateTime(req.at)}</small>
                    </div>
                    {req.description && req.description !== t.description && (
                      <p className="preline spaced">{req.description}</p>
                    )}
                    {requestHistory.length > 0 && (
                      <Activity items={requestHistory} />
                    )}
                  </>
                )}
            </div>
          </div>
        </div>
        {partner ? (
          <aside className="inspector">
            <section>
              <DetailLine name="แก้ไข" value={dateTime(t.updated)} />
              {t.partnerUntil && (
                <DetailLine name="คู่ค้าถึง" value={dateTime(t.partnerUntil)} />
              )}
            </section>
          </aside>
        ) : (
          <DealProgress deal={t} need={req} closed={closed} />
        )}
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
