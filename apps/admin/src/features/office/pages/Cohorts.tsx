import { useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  PenLine,
  Plus,
  Settings2,
} from "lucide-react";
import type {
  Course,
  Person,
  Metric,
  MeetingRollup,
  TeamLoad,
} from "@c2t/types/office";
import {
  useOffice,
  byId,
  label,
  fullDate,
  future,
  dateTime,
  saveFile,
  picks,
  reason,
  type Field,
} from "../lib/context";
import { useActions } from "../lib/work";
import {
  Header,
  Button,
  Name,
  DetailLine,
  PeopleList,
  Tabs,
  Badge,
} from "../components/Controls";
import { List } from "../components/List";

export function Cohorts() {
  const { d, can, switchContext, session, go } = useOffice();
  const { simple } = useActions();
  const cfg = d.cohort;
  const features = [
    ["groups", "กลุ่มและแชตกลุ่ม"],
    ["surveys", "แบบสำรวจ"],
    ["scores", "ผลคะแนน"],
    ["community", "ชุมชน"],
    ["cards", "บัตรผู้เรียน"],
  ];
  const active = (r: Course) => r.id === cfg.id;
  function open(row: Course) {
    if (active(row)) {
      configure();
      return;
    }
    const ctx = session.contexts.find(
      (x) => x.cohort === row.id && x.role === d.context.role,
    );
    if (ctx) switchContext(ctx);
  }
  function configure(create = false, copy = false) {
    const fields: Field[] = [
      { key: "course", label: "หลักสูตร", max: 120 },
      { key: "label", label: "ชื่อรุ่น", max: 120, half: true },
    ];
    if (create)
      fields.push({
        key: "number",
        label: "เลขรุ่น",
        type: "number",
        min: 1,
        max: 9999,
        half: true,
      });
    else
      fields.push({
        key: "state",
        label: "สถานะ",
        type: "select",
        options: picks(["planning", "open", "alumni"]),
        half: true,
      });
    fields.push(
      { key: "starts", label: "เริ่มหลักสูตร", type: "date", half: true },
      { key: "ends", label: "สิ้นสุด", type: "date", half: true },
      {
        key: "capacity",
        label: "จำนวนรับ",
        type: "number",
        min: 1,
        max: 1000,
        half: true,
      },
    );
    if (create)
      fields.push({
        key: "copy",
        label: "คัดลอกกำหนดการและฟีเจอร์จากรุ่น " + cfg.number + " เป็นร่าง",
        type: "check",
        optional: true,
      });
    else
      fields.push({
        key: "coordinator",
        type: "select",
        label: "ผู้ประสานงานหลัก",
        options: d.staff
          .filter((s) => s.role === "P")
          .map((s) => ({ value: s.id, label: s.name })),
        half: true,
        optional: true,
      });
    simple(create ? "course.create" : "course.update", {
      title: create ? "สร้างรุ่นใหม่" : "จัดการรุ่น " + cfg.number,
      size: 580,
      fields,
      initial: create
        ? {
            course: cfg.course,
            label: "",
            number: Math.max(...d.courses.map((x) => x.number)) + 1,
            starts: future(168),
            ends: future(168 + 16 * 168),
            capacity: cfg.capacity,
            copy,
          }
        : { ...cfg },
      review: (v) => (
        <>
          <DetailLine name="หลักสูตร" value={String(v.course)} />
          <DetailLine
            name="รุ่น"
            value={String(v.number) + " · " + String(v.label)}
          />
          <DetailLine name="รับได้" value={String(v.capacity) + " คน"} />
          <DetailLine
            name="สถานะ"
            value={create ? "เตรียมเปิด" : label(String(v.state))}
          />
          {v.state === "alumni" && (
            <p>แจ้งสมาชิกที่ได้รับอนุมัติทุกคน ประวัติ สิทธิ์การติดต่อ RM และดีลที่ยังเปิดจะคงอยู่</p>
          )}
          {!!v.copy && <p>คัดลอกตารางเป็นร่าง ไม่คัดลอกสมาชิก ทีมงาน คำตอบหรือคะแนน</p>}
        </>
      ),
      submit: create ? "สร้างรุ่น" : "ยืนยันแก้รุ่น",
    });
  }
  function gates() {
    simple("course.features", {
      title: "ฟีเจอร์สำหรับสมาชิก · รุ่น " + cfg.number,
      note: "การปิดเมนูจะเก็บข้อมูลเดิมไว้ กลุ่มจะเห็นได้เมื่อเผยแพร่การจัดกลุ่มแล้ว",
      initial: { features: cfg.features },
      fields: [
        {
          key: "features",
          label: "เปิดให้เห็น",
          type: "multi",
          optional: true,
          options: features.map(([value, label]) => ({ value, label })),
        },
      ],
      submit: "บันทึกเมนู",
    });
  }
  return (
    <>
      <Header>
        {can("course.create") && (
          <Button kind="primary" icon={Plus} onClick={() => configure(true)}>
            สร้างรุ่น
          </Button>
        )}
      </Header>
      <div className="detail">
        <div className="detail-main">
          <Overall />
          <List<Course>
            rows={d.courses}
            placeholder="ค้นหาหลักสูตร รุ่น"
            columns={[
              {
                id: "name",
                name: "รุ่น",
                width: 210,
                value: (r) => r.number + " " + r.label,
                cell: (r) => (
                  <span className="row">
                    {active(r) && <Check size={15} />}รุ่น {r.number} · {r.label}
                  </span>
                ),
              },
              {
                id: "course",
                name: "หลักสูตร",
                width: 165,
                value: (r) => r.course,
                cell: (r) => r.course,
                optional: true,
              },
              {
                id: "state",
                name: "สถานะ",
                value: (r) => r.state,
                cell: (r) => <Badge value={r.state} />,
              },
              {
                id: "capacity",
                name: "สมาชิก / รับ",
                width: 114,
                value: (r) => r.count,
                cell: (r) => r.count + " / " + r.capacity,
              },
              {
                id: "events",
                name: "กิจกรรม",
                width: 87,
                value: (r) => r.events,
                cell: (r) => r.events,
              },
              {
                id: "starts",
                name: "เริ่ม",
                value: (r) => r.starts,
                cell: (r) => fullDate(r.starts),
              },
              {
                id: "active",
                name: "เปิด",
                width: 80,
                cell: (r) => (
                  <Button kind="flat" onClick={() => open(r)}>
                    {active(r) ? "แก้ไข" : "สลับ"}
                  </Button>
                ),
              },
            ]}
            onOpen={open}
          />
        </div>
        <aside className="inspector">
          <section>
            <h3>
              รุ่น {cfg.number} · {cfg.label}
            </h3>
            <p>{cfg.course}</p>
            <DetailLine name="เปิดรับ" value={cfg.capacity + " คน"} />
            <DetailLine name="เริ่ม" value={fullDate(cfg.starts)} />
            <DetailLine name="สิ้นสุด" value={fullDate(cfg.ends)} />
            <DetailLine
              name="ผู้ประสาน"
              value={byId(d.staff, cfg.coordinator)?.name}
            />
            <div className="inline-actions">
              <Button onClick={() => configure()} icon={PenLine}>
                แก้รุ่น
              </Button>
              <Button onClick={() => configure(true, true)} icon={Copy}>
                คัดลอก
              </Button>
            </div>
          </section>
          <section>
            <div className="section-head">
              <strong>เมนูที่สมาชิกเห็น</strong>
              <Button onClick={gates} icon={Settings2}>
                จัดการ
              </Button>
            </div>
            {features.map(([id, name]) => (
              <div className="line-row" key={id}>
                <span>{name}</span>
                <Badge value={cfg.features.includes(id) ? "active" : "hidden"}>
                  {cfg.features.includes(id)
                    ? id === "groups" && !cfg.published
                      ? "รอจัดกลุ่ม"
                      : "เปิด"
                    : "ปิด"}
                </Badge>
              </div>
            ))}
          </section>
          <section>
            <h3>ทีมรับผิดชอบ</h3>
            <p>{d.staff.length} สิทธิ์ปฏิบัติงานในรุ่น</p>
            <Button kind="flat" onClick={() => go({ view: "permissions" })}>
              จัดการสิทธิ์ทีม <ChevronRight size={14} />
            </Button>
          </section>
        </aside>
      </div>
    </>
  );
}
export function Cards() {
  const { d, q, go, patch, can } = useOffice();
  const { simple } = useActions();
  const certificates = q.tab === "certificate";
  const people = d.people.filter((x) => x.status === "approved");
  function issue(rows: Person[], revoke = false, done?: () => void) {
    const replace = rows.some((r) => r.card === "issued");
    const action = certificates
      ? "certificate.issue"
      : revoke
        ? "card.revoke"
        : "card.issue";
    simple(
      action,
      {
        title: certificates
          ? "ออกใบรับรอง"
          : revoke
            ? "ระงับบัตรผู้เรียน"
            : replace
              ? "ออกบัตรใหม่"
              : "ออกบัตรผู้เรียน",
        note: (
          <>
            <p>
              รุ่น {d.cohort.number} · แจ้งสมาชิก {rows.length} คน
            </p>
            <PeopleList names={rows.map((m) => m.name + " · " + m.student)} />
          </>
        ),
        fields: !certificates && (replace || revoke) ? [reason] : [],
        submit: revoke ? "ยืนยันระงับ" : "ยืนยันและแจ้งสมาชิก",
        danger: revoke,
      },
      { ids: rows.map((x) => x.id) },
      done,
    );
  }
  return (
    <>
      <Header />
      <Tabs
        active={certificates ? "certificate" : "card"}
        onChange={(tab) => patch({ tab, filter: undefined, query: undefined })}
        tabs={[
          {
            id: "card",
            label: "บัตรผู้เรียน",
            count: people.filter((m) => m.card === "issued").length,
          },
          {
            id: "certificate",
            label: "ใบรับรอง",
            count: people.filter((m) => m.certificate).length,
          },
        ]}
      />
      <List<Person>
        rows={people}
        placeholder="ค้นหาชื่อหรือรหัส"
        columns={[
          {
            id: "name",
            name: "ชื่อสมาชิก",
            width: 180,
            value: (m) => m.name,
            cell: (m) => <Name value={m.name} />,
          },
          {
            id: "code",
            name: "Member ID",
            value: (m) => m.code,
            cell: (m) => m.code,
          },
          {
            id: "student",
            name: "รหัสผู้เรียน",
            value: (m) => m.student,
            cell: (m) => m.student,
          },
          {
            id: "status",
            name: "สถานะ",
            width: 142,
            value: (m) => (certificates ? m.certificate : m.card),
            cell: (m) =>
              certificates ? (
                <Badge value={m.certified ? "approved" : "pending"}>
                  {m.certified ? m.certificate || "พร้อมออก" : "รอรับรองผล"}
                </Badge>
              ) : (
                <Badge value={m.card || "waiting"}>
                  {m.card === "issued"
                    ? "ออกแล้ว"
                    : m.card === "revoked"
                      ? "ระงับ"
                      : "ยังไม่ออก"}
                </Badge>
              ),
          },
          {
            id: "work",
            name: "จัดการ",
            width: 185,
            cell: (m) => (
              <div className="row">
                {can(certificates ? "certificate.issue" : "card.issue") && (
                  <Button
                    disabled={
                      certificates
                        ? !m.certified || !!m.certificate
                        : !d.cohort.features.includes("cards")
                    }
                    onClick={() => issue([m])}
                  >
                    {certificates
                      ? "ออกใบรับรอง"
                      : m.card === "issued"
                        ? "ออกใหม่"
                        : "ออกบัตร"}
                  </Button>
                )}
                {!certificates && m.card === "issued" && (
                  <Button kind="flat" onClick={() => issue([m], true)}>
                    ระงับ
                  </Button>
                )}
              </div>
            ),
          },
        ]}
        filters={[
          {
            id: "ready",
            name: "รอออก",
            match: (m) =>
              certificates ? m.certified && !m.certificate : !m.card,
          },
          {
            id: "issued",
            name: "ออกแล้ว",
            match: (m) =>
              certificates ? !!m.certificate : m.card === "issued",
          },
        ]}
        bulk={(rows, clear) => (
          <Button
            kind="primary"
            disabled={
              certificates
                ? rows.some((m) => !m.certified || !!m.certificate)
                : !d.cohort.features.includes("cards")
            }
            onClick={() => issue(rows, false, clear)}
          >
            ออกให้ {rows.length} คน
          </Button>
        )}
        onOpen={(m) => go({ view: "members", id: m.id })}
      />
    </>
  );
}
function Overall() {
  const { d } = useOffice();
  const v = d.overall;
  if (!v) return null;
  return (
    <div className="overall">
      <strong>{d.courses.length} รุ่นในความรับผิดชอบ</strong>
      <span>
        <b>{v.people}</b> คนไม่ซ้ำ
      </span>
      <span>
        <b>{v.enrollments}</b> ทะเบียนอนุมัติ
      </span>
      <span>
        <b>{v.events}</b> นัดที่ประกาศ
      </span>
      <span>
        <b>{v.groups}</b> กลุ่มเผยแพร่
      </span>
    </div>
  );
}
function ratio(value: number, total: number) {
  return total
    ? value + " / " + total + " · " + Math.round((100 * value) / total) + "%"
    : "ไม่มีฐานคำนวณ";
}
function ByEvent() {
  const { d, go } = useOffice();
  const pages = d.context.pages;
  const work = pages.includes("queue");
  const drill = (r: MeetingRollup) =>
    work && r.due
      ? go({ view: "queue", event: r.id })
      : pages.includes("invitations")
        ? go({ view: "invitations", event: r.id })
        : pages.includes("attendance")
          ? go({ view: "attendance", event: r.id })
          : undefined;
  return (
    <>
      <div className="page-line">
        <span>อัตราตอบจากผู้รับเชิญ · อัตรามาตามนัดจากผู้ที่ยืนยันเข้าร่วม</span>
      </div>
      <List<MeetingRollup>
        tableId="activity"
        rows={d.eventStats}
        placeholder="ค้นหากิจกรรม"
        columns={[
          {
            id: "event",
            name: "นัด",
            width: 213,
            value: (r) => r.title,
            cell: (r) => r.title,
          },
          {
            id: "when",
            name: "วันจัดงาน",
            width: 97,
            value: (r) => r.starts,
            cell: (r) => fullDate(r.starts),
          },
          {
            id: "scope",
            name: "กลุ่มผู้รับ",
            width: 103,
            value: (r) => r.target,
            cell: (r) => r.target,
          },
          {
            id: "answered",
            name: "ตอบแล้ว / เชิญ",
            width: 151,
            value: (r) => r.responded,
            cell: (r) => ratio(r.responded, r.invited),
          },
          {
            id: "attendance",
            name: "มาตามนัด / ยืนยัน",
            width: 155,
            value: (r) => r.attendedConfirmed,
            cell: (r) =>
              r.missing === r.invited
                ? "ยังไม่เช็กชื่อ"
                : ratio(r.attendedConfirmed, r.confirmed),
          },
          {
            id: "present",
            name: "มาจริง",
            width: 74,
            value: (r) => r.present,
            cell: (r) => r.present,
          },
          {
            id: "absent",
            name: "ขาด",
            width: 68,
            value: (r) => r.absent,
            cell: (r) => r.absent,
          },
          {
            id: "due",
            name: "ถึงคิวโทร",
            width: 94,
            value: (r) => r.due,
            cell: (r) =>
              r.due && work ? (
                <button
                  className="text-link"
                  onClick={() => go({ view: "queue", event: r.id })}
                >
                  {r.due} คน
                </button>
              ) : (
                r.due
              ),
          },
          {
            id: "pending",
            name: "นัดภายหลัง",
            width: 100,
            optional: true,
            value: (r) => r.later,
            cell: (r) => r.later,
          },
          {
            id: "review",
            name: "รอหัวหน้า",
            width: 100,
            optional: true,
            value: (r) => r.review,
            cell: (r) => r.review,
          },
          {
            id: "failed",
            name: "ส่งไม่ถึง",
            width: 93,
            value: (r) => r.failed,
            cell: (r) => r.failed,
          },
        ]}
        onOpen={
          work || pages.includes("invitations") || pages.includes("attendance")
            ? drill
            : undefined
        }
        empty="ยังไม่มีกิจกรรมที่ประกาศ"
      />
    </>
  );
}
function ByStaff() {
  const { d, go } = useOffice();
  return (
    <List<TeamLoad>
      rows={d.workloads}
      tableId="staff"
      placeholder="ค้นหาผู้ดูแล"
      columns={[
        {
          id: "by",
          name: "เจ้าของงาน",
          width: 185,
          value: (r) => r.name,
          cell: (r) =>
            r.id === "unassigned" ? r.name : <Name value={r.name} />,
        },
        {
          id: "assigned",
          name: "ดูแลหลัก",
          value: (r) => r.assigned,
          cell: (r) => r.assigned,
        },
        {
          id: "unreached",
          name: "ยังไม่ติดต่อ",
          value: (r) => r.unreached,
          cell: (r) => r.unreached,
        },
        { id: "due", name: "ถึงคิวโทร", value: (r) => r.due, cell: (r) => r.due },
        {
          id: "late",
          name: "เลยเวลานัด",
          value: (r) => r.late,
          cell: (r) => r.late,
        },
        {
          id: "waiting",
          name: "เคสที่ดูแล",
          value: (r) => r.waiting,
          cell: (r) => r.waiting,
        },
        {
          id: "work",
          name: "ดูงาน",
          width: 120,
          cell: (r) =>
            r.assigned ? (
              <Button
                kind="flat"
                onClick={() => go({ view: "members", filter: r.id })}
              >
                ดูสมาชิก
              </Button>
            ) : r.waiting ? (
              <Button
                kind="flat"
                onClick={() => go({ view: "cases", query: r.name })}
              >
                ดูเคส
              </Button>
            ) : null,
        },
      ]}
    />
  );
}
export function Report() {
  const { d, go, run, can, edit } = useOffice();
  const [tab, setTab] = useState("ทั้งหมด");
  const events = tab === "รายกิจกรรม",
    staff = tab === "ภาระทีม";
  const pages = [
    "ทั้งหมด",
    ...(d.eventStats?.length ? ["รายกิจกรรม"] : []),
    ...(d.workloads?.length ? ["ภาระทีม"] : []),
  ];
  const groups = [...new Set(d.metrics.map((r) => r.category))];
  const rows = d.metrics.filter((x) => tab === "ทั้งหมด" || x.category === tab);
  function exportReport() {
    edit({
      title: "ส่งออกยอดสรุป",
      note:
        "รุ่น " +
        d.cohort.number +
        " · " +
        rows.length +
        " ตัวชี้วัด เฉพาะยอดรวมที่แสดงอยู่ ไม่มีรายชื่อหรือข้อความ",
      submit: "ดาวน์โหลด CSV",
      save: async () => {
        if (!(await run("report.export", { category: tab }))) return false;
        saveFile("c2t-cohort-" + d.cohort.number, [
          ["หมวด", "รายการ", "จำนวน", "ฐาน"],
          ...rows.map((x) => [x.category, x.label, x.value, x.total ?? ""]),
        ]);
        return true;
      },
    });
  }
  return (
    <>
      <Header>
        {!events && !staff && can("report.export") && (
          <Button icon={Download} onClick={exportReport}>
            ส่งออกยอดรวม
          </Button>
        )}
      </Header>
      <Tabs
        tabs={[...pages, ...groups].map((id) => ({ id, label: id }))}
        active={tab}
        onChange={setTab}
      />
      {events ? (
        <ByEvent />
      ) : staff ? (
        <ByStaff />
      ) : (
        <div className="scroll-page">
          <div className="report">
            <div className="section-head">
              <h2>
                รุ่น {d.cohort.number} · {d.cohort.label}
              </h2>
              <small>ข้อมูล ณ {dateTime(d.now)} น.</small>
            </div>
            {tab === "ทั้งหมด" && <Overall />}
            {groups
              .filter((g) => tab === "ทั้งหมด" || g === tab)
              .map((group) => (
                <section key={group}>
                  <h3>{group}</h3>
                  {rows
                    .filter((m) => m.category === group)
                    .map((r: Metric) => (
                      <div className="metric" key={r.label}>
                        <span>{r.label}</span>
                        <b>{r.value}</b>
                        <small>
                          {r.total === undefined
                            ? ""
                            : r.total
                              ? "จาก " + r.total
                              : "ไม่มีฐาน"}
                        </small>
                        {r.total ? (
                          <progress max={r.total} value={r.value} />
                        ) : (
                          <span />
                        )}
                        {r.page ? (
                          <Button
                            kind="flat"
                            onClick={() =>
                              go({ view: r.page!, filter: r.filter })
                            }
                          >
                            เปิด
                            <ChevronRight size={13} />
                          </Button>
                        ) : (
                          <span />
                        )}
                      </div>
                    ))}
                </section>
              ))}
          </div>
        </div>
      )}
    </>
  );
}
