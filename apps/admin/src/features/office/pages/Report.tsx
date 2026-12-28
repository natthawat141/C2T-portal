import {
  Table as MantineTable,
  UnstyledButton,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { Ratings } from "./OutcomeTables";
import { Numbers } from "./Numbers";
import { BusinessReport } from "./BusinessReport";
import { useState } from "react";
import { ChevronRight, Download } from "lucide-react";
import type { Insight, Person } from "@c2t/types/office";
import { useOffice, byId, fullDate, dateTime, saveFile } from "../lib/context";
import { breakdown, percent, type Breakdown } from "../lib/report";
import { useAssignment } from "../lib/assign";
import { Header, Button, Badge, Tabs, Empty } from "../components/Controls";
import { ByStaff } from "./Cohorts";
import {
  Scope,
  LessonTable,
  Overview,
} from "../components/report/LessonOverview";
import { Roster, Matrix } from "../components/report/Attendance";
import { reportRows } from "../lib/reportExport";

function Surveys({ b }: { b: Breakdown }) {
  const { d, go, can } = useOffice();
  const assign = useAssignment();
  const [selected, set] = useState("");
  const r = byId(d.surveys, selected);
  const waiting =
    r?.eligible
      ?.filter((id) => !r.answers.some((t) => t.person === id))
      .map((id) => byId(d.people, id))
      .filter((p): p is Person => !!p) || [];
  return (
    <>
      <div className="op-reportline">
        <h2>คำตอบตามรอบสำรวจ</h2>
        {can("poll.save") && (
          <Button onClick={() => go({ view: "surveys" })}>จัดการแบบสำรวจ</Button>
        )}
      </div>
      <div className="op-tablewrap">
        <MantineTable className="op-grid">
          <MantineTable.Thead>
            <MantineTable.Tr>
              <MantineTable.Th>แบบสำรวจ / กิจกรรม</MantineTable.Th>
              <MantineTable.Th>ปิดรับ</MantineTable.Th>
              <MantineTable.Th>ตอบ / สิทธิ์</MantineTable.Th>
              <MantineTable.Th>ค้าง</MantineTable.Th>
              <MantineTable.Th>สถานะ</MantineTable.Th>
              <MantineTable.Th>ติดตาม</MantineTable.Th>
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {b.responses.map((x) => (
              <MantineTable.Tr key={x.id}>
                <MantineTable.Td>
                  {d.context.pages.includes("surveys") ? (
                    <MantineAnchor
                      component="button"
                      type="button"
                      className="op-link"
                      onClick={() => go({ view: "surveys", id: x.id })}
                    >
                      {x.title}
                    </MantineAnchor>
                  ) : (
                    <b>{x.title}</b>
                  )}
                  <small>{byId(b.lessons, x.event)?.title}</small>
                </MantineTable.Td>
                <MantineTable.Td>{dateTime(x.until)}</MantineTable.Td>
                <MantineTable.Td>
                  {x.completed} / {x.sent} · {percent(x.completed, x.sent)}
                </MantineTable.Td>
                <MantineTable.Td>{x.sent - x.completed}</MantineTable.Td>
                <MantineTable.Td>
                  <Badge value={x.state} />
                </MantineTable.Td>
                <MantineTable.Td>
                  {byId(d.surveys, x.id)?.eligible?.length &&
                  x.state === "open" &&
                  x.sent > x.completed ? (
                    <Button onClick={() => set(selected === x.id ? "" : x.id)}>
                      ดูคนยังไม่ส่ง
                    </Button>
                  ) : (
                    "—"
                  )}
                </MantineTable.Td>
              </MantineTable.Tr>
            ))}
          </MantineTable.Tbody>
        </MantineTable>
      </div>
      {!b.responses.length && (
        <p className="op-empty">ยังไม่มีรอบสำรวจที่เปิดในช่วงนี้</p>
      )}
      {r && r.status === "open" && (
        <section>
          <div className="op-reportline">
            <h3>
              ยังไม่ส่ง · {r.title} ({waiting.length})
            </h3>
            {can("task.assign") && waiting.length > 0 && (
              <Button
                kind="primary"
                onClick={() =>
                  assign(waiting, "survey", r.id, "ติดตามแบบสำรวจ · " + r.title)
                }
              >
                มอบหมายให้ RM
              </Button>
            )}
          </div>
          <div className="op-watch">
            {waiting.map((p) => (
              <UnstyledButton
                key={p.id}
                onClick={() => go({ view: "members", id: p.id })}
              >
                <span>{p.name}</span>
                {p.assigned || "ยังไม่มีผู้ดูแล"}
              </UnstyledButton>
            ))}
          </div>
        </section>
      )}
      {b.responses.some((p) => p.ratings.length > 0) && (
        <Ratings polls={b.responses} />
      )}
    </>
  );
}

function Compare({ a }: { a: Insight }) {
  const { d, session, switchContext } = useOffice();
  return (
    <>
      <div className="op-reportline">
        <h2>เปรียบเทียบ {a.history.length} รุ่นที่เข้าถึงได้</h2>
      </div>
      {d.overall && (
        <div className="overall">
          <span>
            <b>{d.overall.people}</b> คนไม่ซ้ำ
          </span>
          <span>
            <b>{d.overall.enrollments}</b> ทะเบียนอนุมัติ
          </span>
          <span>
            <b>{d.overall.events}</b> นัดที่ประกาศ
          </span>
          <span>
            <b>{d.overall.groups}</b> กลุ่มเผยแพร่
          </span>
        </div>
      )}
      <div className="op-tablewrap">
        <MantineTable className="op-grid">
          <MantineTable.Thead>
            <MantineTable.Tr>
              <MantineTable.Th>รุ่น</MantineTable.Th>
              <MantineTable.Th>เริ่ม</MantineTable.Th>
              <MantineTable.Th>ผู้เรียน</MantineTable.Th>
              <MantineTable.Th>คาบบังคับที่จบ</MantineTable.Th>
              <MantineTable.Th>มาเรียน / สิทธิ์</MantineTable.Th>
              <MantineTable.Th>ตอบแบบ / สิทธิ์</MantineTable.Th>
            </MantineTable.Tr>
          </MantineTable.Thead>
          <MantineTable.Tbody>
            {a.history.map((r) => (
              <MantineTable.Tr key={r.id}>
                <MantineTable.Td>
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="op-link"
                    onClick={() => {
                      const scope = session.contexts.find(
                        (v) => v.cohort === r.id && v.role === d.context.role,
                      );
                      if (scope) switchContext(scope);
                    }}
                  >
                    {r.name}
                  </MantineAnchor>
                </MantineTable.Td>
                <MantineTable.Td>{fullDate(r.started)}</MantineTable.Td>
                <MantineTable.Td>{r.approved}</MantineTable.Td>
                <MantineTable.Td>{r.lessons}</MantineTable.Td>
                <MantineTable.Td>
                  {r.returns.base
                    ? r.returns.count + " / " + r.returns.base
                    : "—"}
                </MantineTable.Td>
                <MantineTable.Td>
                  {r.answers.base
                    ? r.answers.count + " / " + r.answers.base
                    : "—"}
                </MantineTable.Td>
              </MantineTable.Tr>
            ))}
          </MantineTable.Tbody>
        </MantineTable>
      </div>
      <p className="op-note">
        นับคนไม่ซ้ำด้วย Member ID ตารางแยกสิทธิ์แต่ละรุ่น ผู้เรียนคนเดิมจึงปรากฏได้หลายรุ่น
        ควรเทียบเมื่อผ่านจำนวนคาบใกล้กัน
      </p>
    </>
  );
}
export function Report() {
  const { q: route, d: workspace, go, edit, run, can } = useOffice();
  const insights = workspace.insights;
  if (!insights) return <Empty title="ยังไม่มีรายงานสำหรับบทบาทนี้" />;
  const isBusinessDeveloper = workspace.context.role === "B",
    canViewMembers = workspace.context.pages.includes("members");
  const tabs = [
    ...(!isBusinessDeveloper
      ? [
          ["overview", "ภาพรวม"],
          ["events", "รายกิจกรรม"],
          ...(canViewMembers ? [["people", "รายคน"]] : []),
          ...(workspace.context.role !== "H"
            ? [
                ["surveys", "แบบสำรวจ"],
                ["groups", "กลุ่มและชุมชน"],
              ]
            : []),
        ]
      : []),
    ...(insights.tasks.length ? [["service", "งานและเวลาตอบ"]] : []),
    ...(workspace.workloads.length ? [["staff", "ภาระทีม"]] : []),
    ...(insights.business.length ? [["business", "ธุรกิจ"]] : []),
    ...(insights.engagement.length ? [["retention", "สมาชิกภาพ"]] : []),
    ...(insights.history.length > 1 ? [["compare", "เปรียบเทียบรุ่น"]] : []),
    ...(workspace.metrics.length ? [["other", "ข้อมูลอื่น"]] : []),
  ].map(([id, label]) => ({ id, label }));
  if (!tabs.length) return <Empty title="ยังไม่มีรายงานสำหรับบทบาทนี้" />;
  const tab = (tabs.find((v) => v.id === route.tab) || tabs[0]).id;
  const range = ["events", "overview", "people", "surveys"].includes(tab);
  const categories = [
    ["ภาพรวม", ["overview", "other"]],
    ["การเรียน", ["events", "surveys"]],
    ["สมาชิกและกลุ่ม", ["people", "groups", "retention"]],
    ["งานและทีม", ["service", "staff"]],
    ["ธุรกิจ", ["business"]],
  ] as const;
  const groups = categories.flatMap(([label, ids]) => {
    const items = tabs.filter((t) => (ids as readonly string[]).includes(t.id));
    return items.length
      ? [
          {
            id: items[0].id,
            label: items.length === 1 ? items[0].label : label,
            items,
          },
        ]
      : [];
  });
  const section = groups.find((g) => g.items.some((t) => t.id === tab));
  const change = (value: string) =>
    go({
      view: "report",
      tab: value,
      ...(range && ["overview", "events", "people", "surveys"].includes(value)
        ? { start: route.start, end: route.end, kind: route.kind }
        : {}),
    });
  const summary = breakdown(
    workspace,
    range
      ? {
          ...route,
          owner: tab === "people" ? route.owner : undefined,
          group: tab === "people" ? route.group : undefined,
        }
      : { view: "report" },
  );
  const lesson = tab === "events" && byId(summary.lessons, route.event);
  if (lesson && canViewMembers) return <Roster b={summary} e={lesson} />;
  const compare = tab === "compare";
  const context = compare
    ? "ทุกรุ่นที่เข้าถึงได้"
    : "รุ่น " + workspace.cohort.number + " · " + workspace.cohort.label;
  const download = () => {
    const data = reportRows(workspace, summary, tab);
    const title = tabs.find((v) => v.id === tab)!.label;
    edit({
      title: "ส่งออกยอดรวม · " + title,
      note:
        context +
        " · " +
        (data.length - 1) +
        " รายการ เฉพาะตัวเลขสรุป ไม่รวมชื่อผู้เรียนหรือข้อความ",
      submit: "ดาวน์โหลด CSV",
      save: async () => {
        if (
          !(await run("report.export", {
            category: tab,
            reason: [
              context,
              title,
              ...(range
                ? [
                    route.start || "เริ่มรุ่น",
                    route.end || "ล่าสุด",
                    route.kind || "ทุกประเภท",
                  ]
                : []),
              data[0].join(", "),
              ...(tab === "business" && insights.journey
                ? ["ผลตามเดือนและที่มา, เวลารอ"]
                : []),
              ...(tab === "surveys" &&
              summary.responses.some((v) => v.ratings.length)
                ? ["คะแนนรายข้อรวม"]
                : []),
            ].join(" · "),
          }))
        )
          return false;
        saveFile(
          "c2t-" + (compare ? "all" : workspace.cohort.number) + "-" + tab,
          [
            [
              context,
              title,
              dateTime(workspace.now),
              ...(range
                ? [
                    route.start || "เริ่มรุ่น",
                    route.end || "ล่าสุด",
                    route.kind || "ทุกประเภท",
                  ]
                : []),
            ],
            ...data,
          ],
        );
        return true;
      },
    });
  };
  return (
    <>
      <Header title={compare ? "รายงานข้ามรุ่น" : "รายงาน"} global={compare}>
        {insights.history.length > 1 && (
          <Button onClick={() => change(compare ? "overview" : "compare")}>
            {compare ? "กลับรายงานรุ่น" : "เปรียบเทียบรุ่น"}
          </Button>
        )}
        {can("report.export") && !["people", "staff"].includes(tab) && (
          <Button icon={Download} onClick={download}>
            ส่งออกยอดรวม
          </Button>
        )}
      </Header>
      {!compare && groups.length > 1 && (
        <Tabs active={section?.id ?? ""} tabs={groups} onChange={change} />
      )}
      {section && section.items.length > 1 && (
        <div className="sub-options">
          <Tabs active={tab} tabs={section.items} onChange={change} />
        </div>
      )}
      {tab === "staff" ? (
        <ByStaff />
      ) : (
        <div className="scroll-page op-report">
          <div className="op-title">
            <div>
              <h2>{context}</h2>
              <span>
                {workspace.context.role === "H"
                  ? "เฉพาะทีม " + workspace.context.team
                  : isBusinessDeveloper
                    ? "เฉพาะดีลที่เข้าถึงได้"
                    : compare
                      ? "ข้อมูลสรุป"
                      : "อนุมัติแล้ว " + workspace.cohort.count + " คน"}{" "}
                · {import.meta.env.MODE === "portal" ? "ข้อมูล ณ" : "ข้อมูลสาธิต ณ"}{" "}
                {dateTime(workspace.now)} น. (ไทย)
              </span>
            </div>
            {range && <Scope />}
          </div>
          {tab === "overview" && <Overview a={insights} b={summary} />}
          {tab === "events" && (
            <>
              <LessonTable b={summary} />
              <p className="op-note">
                ผิดนัดนับเฉพาะผู้ยืนยันแล้วขาด ผู้ที่แจ้งลาอยู่ในช่องลาและไม่นำไปโทรตาม
                คนที่มาโดยไม่ได้ยืนยันอยู่ในช่องมาเพิ่ม
              </p>
            </>
          )}
          {tab === "people" && (
            <Matrix
              b={summary}
              key={[
                route.start,
                route.end,
                route.kind,
                route.group,
                route.owner,
              ].join("-")}
            />
          )}
          {tab === "surveys" && <Surveys b={summary} />}
          {tab === "groups" && (
            <>
              <h3>สมาชิกและการร่วมกิจกรรม</h3>
              {insights.groups.length ? (
                <div className="op-tablewrap">
                  <MantineTable className="op-grid">
                    <MantineTable.Thead>
                      <MantineTable.Tr>
                        <MantineTable.Th>กลุ่มเรียน</MantineTable.Th>
                        <MantineTable.Th>สมาชิกปัจจุบัน</MantineTable.Th>
                        <MantineTable.Th>เคยมาเรียน</MantineTable.Th>
                        <MantineTable.Th>มาจริง / สิทธิ์</MantineTable.Th>
                        <MantineTable.Th>สัดส่วน</MantineTable.Th>
                        <MantineTable.Th>เป็นเจ้าภาพ</MantineTable.Th>
                        <MantineTable.Th>ผู้ร่วมจากกลุ่มอื่น</MantineTable.Th>
                      </MantineTable.Tr>
                    </MantineTable.Thead>
                    <MantineTable.Tbody>
                      {insights.groups.map((g) => (
                        <MantineTable.Tr key={g.id}>
                          <MantineTable.Td>
                            {canViewMembers ? (
                              <MantineAnchor
                                component="button"
                                type="button"
                                className="op-link"
                                onClick={() =>
                                  go({
                                    view: "report",
                                    tab: "people",
                                    group: g.id,
                                  })
                                }
                              >
                                {g.name}
                              </MantineAnchor>
                            ) : (
                              g.name
                            )}
                          </MantineTable.Td>
                          <MantineTable.Td>{g.size || "—"}</MantineTable.Td>
                          <MantineTable.Td>{g.visitors}</MantineTable.Td>
                          <MantineTable.Td>
                            {g.presence.base
                              ? g.presence.count + " / " + g.presence.base
                              : "—"}
                          </MantineTable.Td>
                          <MantineTable.Td>
                            {percent(g.presence.count, g.presence.base)}
                          </MantineTable.Td>
                          <MantineTable.Td>{g.hosts} งาน</MantineTable.Td>
                          <MantineTable.Td>
                            {g.hosts ? g.external + " ครั้ง" : "—"}
                          </MantineTable.Td>
                        </MantineTable.Tr>
                      ))}
                    </MantineTable.Tbody>
                  </MantineTable>
                </div>
              ) : (
                <p className="op-empty">ยังไม่มีกลุ่มที่เผยแพร่และเข้าเกณฑ์แสดงผล</p>
              )}
              <p className="op-note">
                ใช้กลุ่มตอนเชิญ คาบก่อนจัดกลุ่มไม่นับย้อนหลัง
                ผู้ร่วมจากกลุ่มอื่นนับคนละครั้งต่องานโดยตัดทุกกลุ่มที่ร่วมจัดออก
              </p>
              {can("room.manage") && (
                <div className="op-actions">
                  <Button
                    onClick={() => go({ view: "chats", tab: "directory" })}
                  >
                    จัดผู้ดูแลห้อง
                  </Button>
                  <Button
                    onClick={() =>
                      go({
                        view: "chats",
                        tab: "directory",
                        filter: "noBackup",
                      })
                    }
                  >
                    ตรวจห้องที่ไม่มีคนสำรอง
                  </Button>
                  <Button onClick={() => go({ view: "chats", tab: "reports" })}>
                    ตรวจเรื่องร้องเรียน
                  </Button>
                </div>
              )}
              <Numbers rows={insights.community} />
            </>
          )}
          {tab === "service" && (
            <>
              <div className="op-reportline">
                <h2>ภาระและเวลารอ</h2>
                {workspace.context.pages.includes("tasks") && (
                  <Button onClick={() => go({ view: "tasks" })}>
                    ดูงานติดตาม
                  </Button>
                )}
              </div>
              <p className="op-note">
                นับตามกำหนดส่งครั้งแรกถึงเวลาที่แสดง ตัดงานยกเลิกออก
                แม้เลื่อนนัดก็ยังใช้กำหนดเดิม
              </p>
              <Numbers
                rows={insights.tasks.filter((t) =>
                  ["onTime", "lateFinish", "dueOpen"].includes(t.id),
                )}
                onOpen={
                  workspace.context.pages.includes("tasks")
                    ? (r) => go({ view: "tasks", tab: r.id, from: "report" })
                    : undefined
                }
              />
              <h3>งานตามกำหนดปัจจุบันและเวลารับงาน</h3>
              <Numbers
                rows={insights.tasks.filter(
                  (t) => !["onTime", "lateFinish", "dueOpen"].includes(t.id),
                )}
              />
              {insights.service && <ChatTimes data={insights.service} />}
            </>
          )}
          {tab === "retention" && (
            <>
              <h3>ระหว่างเรียน</h3>
              <Numbers
                rows={[
                  ...insights.engagement,
                  ...[
                    {
                      id: "visit",
                      name: "เคยมาเรียน",
                      value: insights.attended,
                    },
                    {
                      id: "never",
                      name: "ยังไม่เคยมา",
                      value: insights.noVisits,
                    },
                    {
                      id: "return",
                      name: "มาอย่างน้อย 2 ครั้ง",
                      value: insights.repeat,
                    },
                    {
                      id: "twice",
                      name: "ขาดสองคาบล่าสุด",
                      value: insights.absentTwice,
                    },
                  ].map((x) => ({
                    ...x,
                    total: insights.learnerCount,
                    unit: "คน",
                    note: "เฉพาะผู้มีสิทธิ์ในคาบบังคับที่ตรวจครบ",
                  })),
                  {
                    id: "answered",
                    name: "ผู้ตอบแบบไม่ซ้ำ",
                    value: insights.answered,
                    unit: "คน",
                    note: "เฉพาะรอบปิดที่ระบุตัวได้",
                  },
                ]}
              />
              <div className="op-reportline">
                <h2>หลังจบหลักสูตร</h2>
              </div>
              {insights.alumni.length ? (
                <Numbers
                  rows={insights.alumni.map((t) => ({
                    id: "month" + t.month,
                    name: "กลับมาใช้งานในเดือนที่ " + t.month,
                    value: t.returned,
                    total: t.people,
                    unit: "คน",
                  }))}
                />
              ) : (
                <p className="op-empty">
                  ยังไม่ครบช่วงติดตามหลังจบ จะแสดงเมื่อครบเดือนที่ 3, 6 และ 12
                </p>
              )}
              <p className="op-note">
                นับสมาชิกที่กลับมาร่วมงาน ขอความช่วยเหลือ
                หรือร่วมสนทนาในห้องทางการของเดือนนั้น ตรวจยอดดีลและรายรับแยกในรายงานธุรกิจ
              </p>
            </>
          )}
          {tab === "business" && <BusinessReport a={insights} />}
          {compare && <Compare a={insights} />}
          {tab === "other" &&
            [...new Set(workspace.metrics.map((m) => m.category))].map((g) => (
              <section key={g}>
                <div className="op-reportline">
                  <h2>{g}</h2>
                </div>
                {workspace.metrics
                  .filter((m) => m.category === g)
                  .map((m, i) => (
                    <div className="op-measure" key={i}>
                      <span>{m.label}</span>
                      <b>
                        {m.value}
                        {m.total !== undefined ? " / " + m.total : ""}
                      </b>
                      <span>{m.total ? percent(m.value, m.total) : ""}</span>
                      {m.page && workspace.context.pages.includes(m.page) && (
                        <Button
                          kind="flat"
                          onClick={() =>
                            go({ view: m.page!, filter: m.filter })
                          }
                        >
                          เปิด <ChevronRight size={14} />
                        </Button>
                      )}
                    </div>
                  ))}
              </section>
            ))}
        </div>
      )}
    </>
  );
}

function ChatTimes({ data }: { data: NonNullable<Insight["service"]> }) {
  const { d, can, run, edit, go } = useOffice(),
    h = data.hours;
  const days = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
  const configure = () =>
    edit({
      title: "เวลาบริการแชต · รุ่น " + d.cohort.number,
      note: "ระบุวันและเวลาไทยสำหรับรายงานเท่านั้น มีผลกับคำถามที่เริ่มหลังบันทึก ข้อความนอกเวลายังส่งถึงทีมได้ตามปกติ",
      initial: {
        days: h?.days || [],
        start: h?.start || "",
        end: h?.end || "",
        dates: (h?.dates || []).join("\n"),
      },
      fields: [
        {
          key: "days",
          label: "วันทำการ",
          type: "multi",
          options: days.map((label, i) => ({ value: String(i), label })),
        },
        {
          key: "start",
          label: "เปิดรับ (เวลาไทย)",
          placeholder: "09:00",
          max: 5,
          half: true,
        },
        {
          key: "end",
          label: "สิ้นสุด (เวลาไทย)",
          placeholder: "17:00",
          max: 5,
          half: true,
        },
        {
          key: "dates",
          label: "วันหยุดเพิ่มเติม",
          type: "textarea",
          placeholder: "2027-01-01",
          hint: "ใส่วันละบรรทัด ตามปี ค.ศ. YYYY-MM-DD",
          optional: true,
          max: 3500,
        },
        { key: "reason", label: "เหตุผลการกำหนดเวลาบริการ", max: 400 },
      ],
      validate: (v) =>
        [v.start, v.end].every((x) =>
          /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x)),
        ) && String(v.end) > String(v.start)
          ? undefined
          : "ใส่เวลาเปิดก่อนเวลาปิดในรูปแบบ HH:mm",
      submit: "บันทึกเวลาบริการ",
      save: (v) => run("task.hours", v),
    });
  return (
    <section>
      <div className="op-reportline">
        <h2>การตอบแชตของ RM</h2>
        <div className="op-actions">
          {can("task.hours") && (
            <Button onClick={configure}>ตั้งเวลาบริการ</Button>
          )}
          {can("chat.send") && (
            <Button onClick={() => go({ view: "chats", tab: "waiting" })}>
              ดูแชตรอทีมตอบ
            </Button>
          )}
        </div>
      </div>
      <p className="op-note">
        {h
          ? h.days
              .slice()
              .sort()
              .map((x) => days[Number(x)])
              .join(" ") +
            " " +
            h.start +
            "–" +
            h.end +
            " น. (ไทย) · ยกเว้นวันหยุด " +
            h.dates.length +
            " วัน · เริ่มนับ " +
            dateTime(h.since) +
            " น."
          : "ยังไม่ได้กำหนดเวลาบริการ จึงแสดงเวลาจริงรวมวันหยุด"}{" "}
        · ไม่นับการเปิดอ่านหรือข้อความระบบเป็นการตอบ
      </p>
      <Numbers rows={data.rows} />
    </section>
  );
}
