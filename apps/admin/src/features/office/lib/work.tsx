import type { Person, Invite, OfficeData } from "@c2t/types/office";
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
        const r = await run(action, { ...v, ...fixed });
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
  const assign = (people: Person[], cover = false, done?: () => void) => {
    const owners = d.staff.filter((s) => s.role === "R");
    if (!owners.length && d.cohort.operationsOwner) {
      edit({
        title: "ยังไม่มี RM ในรุ่นนี้",
        note: "Root ดูแลสมาชิกอยู่ เพิ่มบัญชี RM ในรุ่นนี้ก่อนมอบหมาย",
        submit: can("staff.create") ? "เปิดบัญชีเจ้าหน้าที่" : "กลับ",
        save: () => {
          if (can("staff.create")) go({ view: "staff" });
          return true;
        },
      });
      return;
    }
    const firstAssignment =
      !!d.cohort.operationsOwner && !cover && people.every((m) => !m.owner);
    simple(
      cover ? "member.cover" : "member.assign",
      {
        title: cover ? "กำหนดผู้รับเวร" : "มอบหมายผู้ดูแลหลัก",
        initial: {
          ...(owners.length === 1 && !cover ? { owner: owners[0].id } : {}),
          ...(firstAssignment
            ? { reason: "รับช่วงดูแลจาก Root พร้อมงานและนัดที่ค้าง" }
            : {}),
        },
        note:
          "รุ่น " +
          d.cohort.number +
          " · " +
          people.length +
          " คน" +
          (cover
            ? " · เจ้าของเดิมยังดูแลอยู่"
            : " · โอนคิวโทร คำขอติดต่อ นัด และงานบริการที่ยังเปิดอยู่ไปด้วย"),
        fields: [
          {
            key: "owner",
            label: cover ? "ผู้รับเวร" : "ผู้ดูแลใหม่",
            type: "select",
            options: owners.map((s) => ({
              value: s.id,
              label: s.name + " · " + s.team,
            })),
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
          reason,
        ],
        review: (v) => (
          <>
            <h3>ส่งให้ {byId(owners, String(v.owner))?.name}</h3>
            <PeopleList
              names={people.map(
                (m) =>
                  m.name +
                  " · เดิม " +
                  (m.assigned || (firstAssignment ? "Root" : "ยังไม่มี RM")),
              )}
            />
          </>
        ),
        submit: cover ? "ยืนยันการรับเวร" : "ยืนยันและแจ้งสมาชิก",
      },
      { ids: people.map((p) => p.id) },
      done,
    );
  };
  const callAssign = (rows: Invite[], done: () => void) => {
    const people = d.people.filter((p) => rows.some((i) => i.person === p.id));
    const owners = d.staff.filter((s) =>
      people.every(
        (p) =>
          (s.role === "R" && (s.id === p.owner || s.id === p.coverage)) ||
          (s.role === "C" && s.language === p.language && s.team === p.team),
      ),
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
            hint: "หากไม่ระบุ จะเข้าคิวทันที",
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
                  (i.assigned || "ไม่มี"),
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
        },
        note: origin
          ? "เชื่อมกับข้อความที่เลือก เฉพาะรายละเอียดที่กรอกจะเข้าเคส"
          : person
            ? "สมาชิก · " + personName(d, person)
            : undefined,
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
      can("member.assign") && {
        label: "เปลี่ยน RM หลัก",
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
    callAssign,
    addPerson,
    createCase,
    personActions,
    need,
    approve,
  };
}
