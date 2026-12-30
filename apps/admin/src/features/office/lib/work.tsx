import type { Person, Invite, OfficeData } from "@c2t/types/office";
import { canTakeCall } from "@c2t/types/office-work";
import {
  ClipboardList,
  FileText,
  MessagesSquare,
  UserRoundCheck,
  UserRoundCog,
  UserRoundMinus,
  CalendarClock,
  PenLine,
  ArrowLeftRight,
} from "lucide-react";
import {
  useOffice,
  reason,
  languageField,
  contactText,
  toOptions,
  byId,
  day,
  dateTime,
  type Field,
  type Edit,
  type Data,
} from "./context";
import { PeopleList, DetailLine } from "../components/Controls";

export const personName = (d: OfficeData, id: string) =>
  byId(d.people, id)?.name || "—";
export const pickPeople = (d: OfficeData) =>
  d.people
    .filter((x) => x.status === "approved")
    .map((p) => ({ value: p.id, label: p.name + " · " + p.student }));
export const personSelect = (d: OfficeData): Field => ({
  key: "person",
  label: "สมาชิก",
  type: "select",
  options: pickPeople(d),
});
export const eventSelect = (d: OfficeData): Field => ({
  key: "event",
  label: "กิจกรรม",
  type: "select",
  options: d.meetings
    .filter((e) => ["published", "done"].includes(e.state))
    .map((e) => ({ value: e.id, label: day(e.starts) + " · " + e.title })),
});
function callAssignmentTime(row: Invite, nextOwner: string, requested: string) {
  if (requested) return dateTime(requested) + " น.";
  if (row.status === "unscheduled") return "ติดตามต่อ · ยังไม่ได้นัด";
  const appointment =
    row.status === "later" && row.due ? dateTime(row.due) + " น." : "";
  if (row.owner === nextOwner && row.status !== "review") {
    return "ผู้รับเดิม · คงคิวเดิม" + (appointment ? " " + appointment : "");
  }
  return appointment ? "คงนัด " + appointment : "เข้าคิวทันที";
}
export function useActions() {
  const env = useOffice();
  const { d, can, go, run, edit } = env;
  const simple = (
    action: string,
    opts: Omit<Edit, "save">,
    fixed: Data = {},
    done?: (id?: string) => void,
  ) =>
    edit({
      ...opts,
      save: async (v) => {
        const payload = { ...v, ...fixed };
        if (action === "need.create" && !payload.callback) delete payload.due;
        const r = await run(action, payload);
        if (r) done?.(r.id);
        return r;
      },
    });
  const personForm = (m?: Person) => {
    const fields: Field[] = [
      { key: "name", label: "ชื่อที่ใช้ลงทะเบียน", max: 120 },
      { key: "contact", label: "อีเมลหรือเบอร์โทรศัพท์", max: 150 },
      { key: "company", label: "บริษัท", optional: true },
      languageField,
    ];
    if (m)
      fields.push(
        { key: "hours", label: "เวลาที่สะดวก (ไทย)", optional: true },
        reason,
      );
    simple(
      m ? "member.edit" : "member.add",
      {
        title: m ? "แก้ข้อมูลสมาชิก" : "เพิ่มสมาชิก · รุ่น " + d.cohort.number,
        note: m
          ? "ชื่อและช่องทางติดต่อเป็นข้อมูลร่วมของสมาชิกทุกรุ่น"
          : "ตรวจสมาชิกจากช่องทางติดต่อก่อนเพิ่ม ระบบจะใช้ Member ID เดิมหากเคยลงเรียน",
        fields,
        initial: m
          ? {
              name: m.name,
              contact: m.contact,
              company: m.company,
              language: m.language,
              hours: m.hours,
            }
          : { language: "zh" },
        submit: m ? "บันทึก" : "เพิ่มเข้าคิวตรวจ",
      },
      m ? { id: m.id } : {},
      (id) => go({ view: "members", id }),
    );
  };
  const addPerson = () => {
    const fields: Field[] = [
      { key: "name", label: "ชื่อที่ใช้ลงทะเบียน", max: 120 },
      { key: "contact", label: "อีเมลหรือเบอร์โทรศัพท์", max: 150 },
      { key: "company", label: "บริษัท", optional: true },
      languageField,
    ];
    edit({
      title: "เพิ่มสมาชิก · รุ่น " + d.cohort.number,
      note: "หากพบช่องทางติดต่อเดิม ระบบจะใช้ Member ID เดิมและสร้างทะเบียนของรุ่นนี้",
      fields,
      initial: { language: "zh" },
      submit: "เพิ่มเข้าคิวตรวจ",
      save: async (v) => {
        const result = await run("member.add", { people: [v] });
        if (result) go({ view: "members", id: result.id });
        return result;
      },
    });
  };
  const managers = d.staff.filter((s) => s.role === "H");
  const teamSize = (team?: string) =>
    d.staff.filter((s) => s.role === "R" && s.team === team).length;
  const supportFor = (m: Person) => {
    if (m.owner || !can("member.assign") || d.staff.some((s) => s.role === "R"))
      return;
    const requester = d.team?.peers.find((p) => p.id === m.rmHandoff?.sender);
    if (requester)
      return {
        label: "แชตกับผู้ส่ง",
        open: () => go({ view: "team", tab: "chat", owner: requester.id }),
      };
    if (can("staff.create") && d.context.pages.includes("staff"))
      return { label: "เพิ่ม RM", open: () => go({ view: "staff" }) };
    if (d.context.pages.includes("team"))
      return {
        label: "ประสานทีม",
        open: () => go({ view: "team", tab: "chat" }),
      };
  };
  const canDispatch =
    can("member.dispatch") &&
    d.cohort.state !== "alumni" &&
    managers.length > 0;
  const dispatch = (people: Person[], done?: () => void) => {
    if (!canDispatch || !people.length) return;
    const choices = managers.filter((s) =>
      people.every((p) => p.rmHandoff?.manager !== s.id),
    );
    if (!choices.length) {
      edit({
        title: "ส่งให้หัวหน้าทีมแล้ว",
        note: "กรุณาเลือกเฉพาะคนที่ยังไม่ได้ส่งให้หัวหน้าคนนี้ หรือมอบหมาย RM โดยตรง",
        submit: "กลับ",
        save: () => true,
      });
      return;
    }
    const subject =
      people.length === 1 ? people[0].name : "สมาชิก " + people.length + " คน";
    simple(
      "member.dispatch",
      {
        title: "ส่งให้หัวหน้า RM",
        note: (
          <>
            <strong>{subject}</strong>
            <div>
              หัวหน้าจะเห็นงานในหน้าวันนี้และเลือก RM หลักให้สมาชิก ขั้นนี้ยังไม่มีข้อความถึงสมาชิก
            </div>
          </>
        ),
        initial: {
          ...(choices.length === 1 ? { owner: choices[0].id } : {}),
          reason: "กรุณาจัด RM ดูแลและทักแนะนำตัวกับสมาชิก",
        },
        fields: [
          {
            key: "owner",
            label: "หัวหน้า RM",
            type: "select",
            placeholder: "เลือกผู้รับเรื่อง",
            dropdownPortal: true,
            options: choices.map((s) => ({
              value: s.id,
              label: [
                s.name,
                s.team,
                teamSize(s.team)
                  ? "RM " + teamSize(s.team) + " คน"
                  : "ทีมนี้ยังไม่มี RM",
              ]
                .filter(Boolean)
                .join(" · "),
            })),
          },
          { ...reason, label: "ข้อความถึงหัวหน้าทีม", type: "textarea", max: 400 },
        ],
        validate: (v, latest) => {
          const selected = byId(choices, String(v.owner)),
            target = byId(latest.staff, selected?.id);
          if (
            !selected ||
            !target ||
            target.role !== "H" ||
            target.team !== selected.team ||
            target.name !== selected.name ||
            latest.context.grant !== d.context.grant ||
            latest.cohort.id !== d.cohort.id
          )
            return "หัวหน้าทีมหรือสิทธิ์เปลี่ยนแล้ว กรุณาตรวจผู้รับใหม่";
          const roster = new Map(latest.people.map((m) => [m.id, m]));
          for (const before of people) {
            const after = roster.get(before.id);
            if (
              !after ||
              after.status !== "approved" ||
              after.owner ||
              after.name !== before.name ||
              after.team !== before.team ||
              after.rmHandoff?.at !== before.rmHandoff?.at ||
              after.coverage !== before.coverage
            )
              return "ทะเบียนหรือผู้รับเปลี่ยนแล้ว กรุณาปิดหน้าต่างแล้วตรวจอีกครั้ง";
            if (after.coverage) return "มีผู้รับเวรอยู่ กรุณาตรวจผู้ดูแลก่อนส่งเรื่อง";
          }
        },
        review: (v) => {
          const target = byId(choices, String(v.owner))!;
          return (
            <>
              <DetailLine
                name="ส่งให้"
                value={[target.name, target.team].filter(Boolean).join(" · ")}
              />
              <DetailLine name="ข้อความ" value={String(v.reason)} />
              {!teamSize(target.team) && (
                <p className="inline-warning">
                  ทีมนี้ยังไม่มี RM ที่รับงานได้ หัวหน้าจะประสานผู้ส่งและระบบจะเตือนให้จัดคนเพิ่ม
                </p>
              )}
              <PeopleList
                names={people.map((p) =>
                  [
                    p.name,
                    p.student,
                    p.rmHandoff && "เดิมรอ " + p.rmHandoff.name,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                )}
              />
              {people.some((p) => p.team !== target.team) && (
                <p className="inline-warning">
                  สมาชิกจะย้ายไปทีมของผู้รับ งานติดตามที่ค้างอยู่จะคืนให้หัวหน้าทีมจัดคนใหม่
                </p>
              )}
            </>
          );
        },
        submit: "ยืนยันส่งให้หัวหน้า",
      },
      { ids: people.map((m) => m.id) },
      done,
    );
  };
  const assign = (people: Person[], cover = false, done?: () => void) => {
    if (!people.length) return;
    const single = people.length === 1 ? people[0] : undefined;
    const selected = single
      ? [single.name, single.student].filter(Boolean).join(" · ")
      : "เลือกสมาชิก " + people.length + " คน";
    const current = (m: Person) =>
      m.assigned ||
      (m.owner
        ? "ไม่พบชื่อ RM เดิม"
        : d.cohort.operationsOwner
          ? "Root ดูแลอยู่"
          : "ยังไม่มี RM");
    const staff = d.staff.filter(
      (s) =>
        s.role === "R" && (d.context.role !== "H" || s.team === d.context.team),
    );
    // Cover rejects the whole batch if anyone is already owned by that RM.
    // A permanent handoff skips only those members.
    const owners = staff.filter((s) =>
      cover
        ? people.every((m) => m.owner !== s.id)
        : people.some((m) => m.owner !== s.id),
    );
    if (!owners.length) {
      const split = cover && !single && staff.length > 0;
      const add =
        !split && can("staff.create") && d.context.pages.includes("staff");
      edit({
        title: !staff.length
          ? "ยังไม่มี RM ที่เลือกได้"
          : cover
            ? "ไม่มีผู้รับเวรที่เลือกได้"
            : "ยังไม่มี RM คนอื่น",
        note: (
          <>
            <strong>{selected}</strong>
            <p>
              {split
                ? "ผู้รับเวรต้องไม่ใช่ RM หลักของสมาชิกที่เลือก ลองแยกเลือกตามผู้ดูแลเดิม"
                : !staff.length
                  ? "ตรวจสิทธิ์ RM ในรุ่นและทีมนี้ก่อนมอบหมาย"
                  : staff[0].name + " ดูแลสมาชิกที่เลือกอยู่แล้ว ต้องมี RM คนอื่นในรุ่นก่อน"}
            </p>
          </>
        ),
        submit: add ? "เปิดบัญชีเจ้าหน้าที่" : "กลับ",
        save: () => {
          if (add) go({ view: "staff" });
          return true;
        },
      });
      return;
    }
    // A revoked RM also leaves an empty owner. A dispatch to the current
    // supervisor and event-only work don't count as a primary assignment.
    const handoffs = new Map(people.map((m) => [m.id, m.rmHandoff?.manager]));
    const firstAssignment =
      !cover &&
      d.context.pages.includes("history") &&
      people.every((m) => !m.owner && !m.coverage) &&
      !d.history.some(
        (entry) =>
          handoffs.has(entry.person) &&
          entry.type === "assignment" &&
          !entry.event &&
          (!entry.owner || entry.owner !== handoffs.get(entry.person)),
      );
    simple(
      cover ? "member.cover" : "member.assign",
      {
        title: cover
          ? "กำหนดผู้รับเวร"
          : single?.owner
            ? "เปลี่ยน RM หลัก"
            : "มอบหมายผู้ดูแลหลัก",
        initial: {
          ...(owners.length === 1 && !cover ? { owner: owners[0].id } : {}),
          ...(firstAssignment ? { reason: "มอบหมายผู้ดูแลครั้งแรกในรุ่นนี้" } : {}),
        },
        note: (
          <>
            <strong>{selected}</strong>
            {single && <div>ผู้ดูแลปัจจุบัน · {current(single)}</div>}
            {single?.rmHandoff && (
              <div>
                ส่งโดย {single.rmHandoff.by} · {single.rmHandoff.note}
              </div>
            )}
            {cover && <div>ผู้รับเวรช่วยดูแลชั่วคราว ผู้ดูแลหลักยังเป็นคนเดิม</div>}
          </>
        ),
        fields: [
          {
            key: "owner",
            label: cover ? "ผู้รับเวร" : "ผู้ดูแลใหม่",
            type: "select",
            placeholder: "เลือก RM ในรุ่นนี้",
            options: owners.map((s) => {
              const load = byId(d.workloads, s.id);
              return {
                value: s.id,
                label: [s.name, s.team, load && "ดูแล " + load.assigned + " คน"]
                  .filter(Boolean)
                  .join(" · "),
              };
            }),
          },
          ...(cover
            ? [
                {
                  key: "until",
                  label: "รับเวรถึง (เวลาไทย)",
                  type: "time" as const,
                },
              ]
            : []),
          { ...reason, max: 400 },
        ],
        validate: (v, latest) => {
          // A retry after a conflict uses the latest revision, but the review
          // still shows the original selection. Never overwrite a new owner.
          const owner = byId(owners, String(v.owner));
          const target = byId(latest.staff, owner?.id);
          if (
            !owner ||
            !target ||
            target.role !== "R" ||
            target.name !== owner.name ||
            target.team !== owner.team ||
            latest.context.grant !== d.context.grant ||
            latest.cohort.id !== d.cohort.id
          )
            return "สิทธิ์หรือข้อมูล RM เปลี่ยนแล้ว กรุณาปิดหน้าต่างแล้วเลือกผู้ดูแลอีกครั้ง";
          const members = new Map(latest.people.map((m) => [m.id, m]));
          for (const before of people) {
            const after = members.get(before.id);
            if (
              !after ||
              after.status !== "approved" ||
              after.name !== before.name ||
              after.owner !== before.owner ||
              after.assigned !== before.assigned ||
              after.rmHandoff?.at !== before.rmHandoff?.at ||
              (!before.owner &&
                latest.cohort.operationsOwner !== d.cohort.operationsOwner) ||
              after.team !== before.team ||
              after.coverage !== before.coverage ||
              after.coverageTo !== before.coverageTo
            )
              return "ทะเบียนหรือผู้ดูแลเปลี่ยนแล้ว กรุณาปิดหน้าต่างแล้วตรวจรายชื่อก่อนมอบหมายอีกครั้ง";
          }
        },
        review: (v) => {
          const owner = byId(owners, String(v.owner))!;
          const changed = people.filter((m) => m.owner !== owner.id);
          const skipped = people.length - changed.length;
          const inactive = changed.filter((m) => !m.activated).length;
          return (
            <>
              <h3>
                {cover ? "รับเวร " : "มอบหมาย "}
                {changed.length} คน
                {skipped > 0 && " · ข้าม " + skipped + " คนที่มี RM คนนี้อยู่แล้ว"}
              </h3>
              {single ? (
                <DetailLine
                  name={cover ? "ผู้รับเวร" : "ผู้ดูแลหลัก"}
                  value={
                    cover ? owner.name : current(single) + " → " + owner.name
                  }
                />
              ) : (
                <PeopleList
                  names={people.map(
                    (m) =>
                      m.name +
                      " · " +
                      (m.owner === owner.id
                        ? "คงเดิม " + owner.name
                        : cover
                          ? owner.name + " รับเวรแทน " + current(m)
                          : current(m) + " → " + owner.name),
                  )}
                />
              )}
              {cover && (
                <DetailLine
                  name="รับเวรถึง"
                  value={dateTime(String(v.until)) + " น."}
                />
              )}
              <DetailLine name="เหตุผล" value={String(v.reason)} />
              {!cover && (
                <>
                  <p>
                    ระบบแจ้งสมาชิกใน Portal และโอนคิวโทรของ RM เดิมกับคำขอที่ยังเปิดอยู่
                    ตรวจผู้รับงานติดตามแยกอีกครั้ง
                  </p>
                  {changed.some((m) => m.team !== owner.team) && (
                    <p className="inline-warning">
                      เมื่อเปลี่ยนทีม งานติดตามที่ยังเปิดอยู่จะคืนให้หัวหน้าทีมจัดคนรับงาน
                    </p>
                  )}
                  {inactive > 0 && (
                    <p>
                      ยังไม่เข้าใช้งาน {inactive} คน · การมอบหมายไม่ส่งลิงก์เชิญ
                      โปรดตรวจคำเชิญแยก
                    </p>
                  )}
                </>
              )}
            </>
          );
        },
        submit: cover ? "ยืนยันการรับเวร" : "ยืนยันและแจ้งสมาชิก",
      },
      { ids: people.map((p) => p.id) },
      done,
    );
  };
  const callAssign = (rows: Invite[], done: () => void) => {
    const people = d.people.filter((p) => rows.some((i) => i.person === p.id));
    const owners = d.staff.filter((s) =>
      people.every((p) => canTakeCall(s, p)),
    );
    if (!owners.length) {
      edit({
        title: "ผู้รับงานต่างทีมกัน",
        note: "ชุดนี้ไม่มีผู้รับผิดชอบร่วมกัน เลือกสมาชิกที่ใช้ภาษาและทีมเดียวกัน หรือตั้ง RM หลักก่อน",
        submit: "กลับไปเลือก",
        save: () => true,
      });
      return;
    }
    simple(
      "call.assign",
      {
        title: "มอบหมายการโทร " + rows.length + " คน",
        note:
          "เฉพาะ " +
          byId(d.meetings, rows[0].event)?.title +
          " · ผู้ดูแลหลักของสมาชิกยังเป็นคนเดิม",
        fields: [
          {
            key: "owner",
            type: "select",
            label: "ผู้รับงาน",
            options: owners.map((s) => ({
              value: s.id,
              label: s.name + " · " + (s.role === "C" ? "ศูนย์บริการ" : "RM"),
            })),
          },
          {
            key: "due",
            type: "time",
            label: "ถึงเวลาติดตาม (ไทย)",
            optional: true,
            hint: "เว้นว่างเพื่อคงนัดเดิม คนที่ติดต่อแล้วแต่ยังไม่ได้นัดจะอยู่ในคิวเดิม",
          },
        ],
        review: (v) => (
          <>
            <h3>ส่งให้ {byId(owners, String(v.owner))?.name}</h3>
            <PeopleList
              names={rows.map(
                (i) =>
                  personName(d, i.person) +
                  " · ผู้รับผิดชอบเดิม " +
                  (i.assigned || "ไม่มี") +
                  " · " +
                  callAssignmentTime(i, String(v.owner), String(v.due || "")),
              )}
            />
          </>
        ),
        submit: "ยืนยันมอบหมาย",
      },
      { ids: rows.map((i) => i.person), event: rows[0].event },
      done,
    );
  };
  const note = (m: Person) =>
    simple(
      "member.note",
      {
        title: "บันทึกภายใน · " + m.name,
        note: "สมาชิกและ BD ไม่เห็นข้อความนี้",
        fields: [{ ...contactText, label: "สาระสำคัญ" }],
        submit: "บันทึกภายใน",
      },
      { person: m.id },
    );
  const createCase = (
    person?: string,
    member = false,
    event?: string,
    origin?: string,
    fromMessage?: string,
  ) => {
    const fields: Field[] = [
      ...(!person && !member ? [personSelect(d)] : []),
      {
        key: "type",
        label: "ส่งถึง",
        type: "select",
        options: toOptions([
          ["private", "ผู้ดูแลประจำตัว"],
          ["general", "ศูนย์บริการกลาง"],
        ]),
      },
      {
        key: "category",
        type: "select",
        label: "ประเภทเรื่อง",
        options: toOptions([
          ["programme", "กิจกรรมและหลักสูตร"],
          ["membership", "สมาชิกภาพ"],
          ["account", "บัญชีผู้ใช้"],
          ["other", "อื่น ๆ"],
        ]),
      },
      {
        ...eventSelect(d),
        label: "กิจกรรมที่เกี่ยวข้อง",
        optional: true,
        when: (v) => v.category === "programme",
      },
      { key: "subject", label: "หัวข้อ", max: 160 },
      contactText,
      {
        key: "priority",
        label: "ความเร่งด่วน",
        type: "select",
        options: toOptions([
          ["normal", "ปกติ"],
          ["high", "เร่งด่วน"],
        ]),
      },
    ];
    simple(
      member ? "member.ask" : "case.create",
      {
        title: "เปิดเคสบริการ",
        fields,
        initial: {
          type: "private",
          priority: "normal",
          category: "programme",
          event: event ?? "",
          ...(fromMessage && {
            subject: Array.from(fromMessage.trim().split("\n")[0])
              .slice(0, 80)
              .join(""),
            text: fromMessage,
          }),
        },
        note: [
          person && "สมาชิก · " + personName(d, person),
          origin && "เชื่อมกับข้อความที่เลือก",
          !member &&
            "ใช้เมื่อจำเป็นต้องมีเลขเคส สมาชิกจะได้รับแจ้งหัวข้อและรายละเอียดนี้เมื่อเปิดเคส",
        ]
          .filter(Boolean)
          .join("\n"),
        submit: "เปิดเคส",
      },
      { ...(person ? { person } : {}), origin },
      (id) =>
        go(
          member ? { view: "portal", tab: "cases", id } : { view: "cases", id },
        ),
    );
  };
  const need = (person?: string, member = false, origin?: string) =>
    simple(
      member ? "member.feedback" : "need.create",
      {
        title: member ? "ขอให้ทีมติดต่อกลับ" : "บันทึกความต้องการ",
        note: origin
          ? "บันทึกสรุปจากแชต ไม่ส่งบทสนทนาให้ BD"
          : person
            ? personName(d, person)
            : "ส่งให้ RM ดูแลก่อน การส่งข้อมูลให้ BD ต้องยืนยันแยกเป็นรายเรื่อง",
        fields: [
          ...(!person && !member ? [personSelect(d)] : []),
          { key: "subject", label: "หัวข้อ", max: 150 },
          { key: "description", label: "รายละเอียด", type: "textarea" },
          ...(!member
            ? [
                {
                  key: "callback",
                  label: "สมาชิกขอให้ติดต่อกลับ",
                  type: "check" as const,
                  optional: true,
                },
                {
                  key: "due",
                  label: "นัดติดต่อกลับ (ถ้ามี)",
                  when: (values: Data) => !!values.callback,
                  type: "time" as const,
                  optional: true,
                },
              ]
            : []),
        ],
        submit: member ? "ขอให้ติดต่อกลับ" : "บันทึกเรื่อง",
      },
      { ...(person ? { person } : {}), origin },
      (id) =>
        go(
          member ? { view: "portal", tab: "needs", id } : { view: "needs", id },
        ),
    );
  const approve = (m: Person, status: string) =>
    simple(
      m.status === "pending" ? "member.review" : "member.status",
      {
        title:
          status === "approved"
            ? "ยืนยันทะเบียนสมาชิก"
            : status === "suspended"
              ? "พักสิทธิ์รุ่นนี้"
              : "ส่งกลับให้ตรวจข้อมูล",
        note: (
          <>
            <DetailLine name="สมาชิก" value={m.name} />
            <DetailLine name="ช่องทางติดต่อ" value={m.contact} />
            <DetailLine name="รุ่น" value={d.cohort.label} />
          </>
        ),
        fields: m.status === "pending" && status === "approved" ? [] : [reason],
        danger: status === "suspended",
        submit:
          status === "approved"
            ? "อนุมัติ"
            : status === "suspended"
              ? "พักสิทธิ์"
              : "ส่งกลับ",
      },
      { id: m.id, status },
      m.status === "pending" && status === "approved" && env.q.id !== m.id
        ? () => go({ view: "members", id: m.id })
        : undefined,
    );
  const personActions = (m: Person) => [
    can("member.edit") && {
      label: "แก้ข้อมูล",
      icon: PenLine,
      run: () => personForm(m),
    },
    m.status === "pending" &&
      can("member.review") && {
        label: "อนุมัติ",
        icon: UserRoundCheck,
        run: () => approve(m, "approved"),
      },
    m.status === "pending" &&
      can("member.review") && {
        label: "ส่งกลับให้ตรวจ",
        icon: ArrowLeftRight,
        run: () => approve(m, "pending"),
      },
    m.status === "approved" &&
      !m.owner &&
      canDispatch &&
      managers.some((s) => s.id !== m.rmHandoff?.manager) && {
        label: m.rmHandoff ? "เปลี่ยนหัวหน้า RM" : "ส่งให้หัวหน้า RM",
        icon: UserRoundCog,
        run: () => dispatch([m]),
      },
    m.status === "approved" &&
      can("member.assign") && {
        label: m.owner ? "เปลี่ยน RM หลัก" : "มอบหมาย RM",
        icon: UserRoundCog,
        run: () => assign([m]),
      },
    m.status === "approved" &&
      can("member.cover") && {
        label: "มอบหมายผู้รับเวร",
        icon: CalendarClock,
        run: () => assign([m], true),
      },
    m.status === "approved" &&
      !m.paused &&
      can("chat.send") && {
        label: "แชตกับสมาชิก",
        icon: MessagesSquare,
        run: () => go({ view: "chats", id: "rm." + m.id, from: "members" }),
      },
    m.status === "approved" &&
      can("member.note") && {
        label: "บันทึกภายใน",
        icon: FileText,
        run: () => note(m),
      },
    m.status === "approved" &&
      can("case.create") && {
        label: "เปิดเคสบริการ",
        icon: MessagesSquare,
        run: () => createCase(m.id),
      },
    m.status === "approved" &&
      can("need.create") && {
        label: "บันทึกความต้องการ",
        icon: ClipboardList,
        run: () => need(m.id),
      },
    m.status === "approved" &&
      can("member.move") &&
      d.courses.length > 1 && {
        label: "ย้ายรุ่น",
        icon: ArrowLeftRight,
        run: () =>
          simple(
            "member.move",
            {
              title: "ย้าย " + m.name + " ออกจากรุ่น " + d.cohort.number,
              note: "ประวัติเดิมยังอยู่ ทะเบียนเดิมจะถูกพักและสร้างทะเบียนรออนุมัติในรุ่นใหม่",
              fields: [
                {
                  key: "target",
                  type: "select",
                  label: "รุ่นปลายทาง",
                  options: d.courses
                    .filter((x) => x.id !== d.cohort.id)
                    .map((x) => ({
                      value: x.id,
                      label: "รุ่น " + x.number + " · " + x.label,
                    })),
                },
                reason,
              ],
              submit: "ยืนยันย้ายรุ่น",
            },
            { id: m.id },
          ),
      },
    m.status !== "pending" &&
      can("member.status") && {
        label: m.status === "approved" ? "พักสิทธิ์" : "รับกลับเข้าเรียน",
        danger: m.status === "approved",
        icon: UserRoundMinus,
        run: () =>
          approve(m, m.status === "approved" ? "suspended" : "approved"),
      },
  ];
  return {
    simple,
    note,
    assign,
    dispatch,
    supportFor,
    canDispatch,
    callAssign,
    addPerson,
    createCase,
    personActions,
    need,
    approve,
  };
}
