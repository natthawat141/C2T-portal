import {
  appointment,
  baht,
  dealStage,
  digits,
  defaultDealNote,
} from "@c2t/types/office-language";
import {
  editableDeal,
  recordedConsent,
  teamTask,
  workForms,
  type WorkPlan,
} from "@c2t/types/office-plans";
import type { OfficeData } from "@c2t/types/office";
import {
  type Field,
  type Option,
  toOptions,
  languageField,
  dateTime,
  fullDate,
} from "./context";

export function planFields(d: OfficeData, plan: WorkPlan): Field[] {
  const { kind, values: v } = plan;
  const byName = (r: { id: string; name: string }) => ({
    value: r.id,
    label: r.name,
  });
  const rm = d.staff.filter(
    (s) =>
      s.role === "R" && (d.context.role !== "H" || s.team === d.context.team),
  );
  const members = d.people
    .filter(
      (m) =>
        m.status === (kind === "member.review" ? "pending" : "approved") &&
        (kind !== "member.access" || !m.activated) &&
        (kind !== "grade.certify" ||
          d.gradebook?.transcripts.some(
            (t) => t.person === m.id && !t.hold.length && !t.certified,
          )) &&
        (kind !== "event.roster" ||
          !d.invites.some((i) => i.event === v.event && i.person === m.id)) &&
        (kind !== "card.revoke" || m.card === "issued") &&
        (kind !== "certificate.issue" || m.certified) &&
        (kind !== "attendance.mark" ||
          d.invites.some((i) => i.event === v.event && i.person === m.id)) &&
        (!kind.startsWith("score.") ||
          d.gradebook?.transcripts.some(
            (t) =>
              t.person === m.id &&
              t.lessons.some(
                (l) =>
                  l.event === v.event &&
                  (kind === "score.save"
                    ? !!l.evidence && !l.release
                    : kind === "score.publish"
                      ? l.proposal && !l.issue
                      : !!l.evidence &&
                        ((!l.proposal && !l.release) || l.issue)),
              ),
          )),
    )
    .map((m) => ({
      value: m.id,
      label: [m.name, m.student].filter(Boolean).join(" · "),
    }));
  const events = d.meetings.filter(
    (e) =>
      !e.mirror &&
      e.state !== "cancelled" &&
      (!kind.startsWith("event.") || e.state === "published") &&
      (kind !== "event.change" || e.checkin === "waiting") &&
      (kind !== "event.finish" ||
        (e.checkin !== "open" && (!e.required || e.checkin === "closed"))) &&
      (kind === "attendance.end"
        ? e.checkin === "open"
        : kind === "attendance.mark"
          ? e.checkin !== "waiting"
          : kind.startsWith("score.")
            ? e.checkin === "closed"
            : e.state !== "draft"),
  );
  const dealRows = d.deals.filter((r) => editableDeal(r, kind, d.context));
  const tasks = d.tasks.filter((t) =>
    teamTask(kind)
      ? kind === "task.reopen"
        ? ["done", "cancelled"].includes(t.state)
        : !["done", "cancelled"].includes(t.state)
      : kind === "task.return"
        ? (t.mine || t.offeredToMe) && !["done", "cancelled"].includes(t.state)
        : kind === "task.accept"
          ? t.offeredToMe || (t.mine && t.state === "pending")
          : t.mine && ["active", "waiting"].includes(t.state),
  );
  const fields: Record<string, Omit<Field, "key">> = {
    course: { label: "ชื่อหลักสูตร", max: 120 },
    number: { label: "เลขรุ่น", type: "number", min: 1, max: 9999, half: true },
    label: { label: "ชื่อรุ่น", max: 120, half: kind === "course.create" },
    venue: { label: "สถานที่", max: 200 },
    hours: { label: "เวลาที่สะดวก", max: 90, optional: true },
    points: { label: "คะแนนหลัก", type: "number", min: 0, max: 100, half: true },
    bonus: {
      label: "คะแนนเพิ่ม",
      type: "number",
      min: 0,
      max: d.gradebook?.policy.maxBonus ?? 0,
      optional: true,
      half: true,
    },
    assessor: {
      label: "ผู้บริหารที่ให้คะแนน",
      max: 120,
      optional: d.context.role !== "P",
    },
    poll: {
      label: "แบบสำรวจ",
      type: "select",
      options: d.surveys
        .filter(
          (r) =>
            !r.legacy &&
            (kind === "poll.remind"
              ? r.status === "open" && !r.confidential
              : ["open", "paused", "draft"].includes(r.status)),
        )
        .map((r) => ({
          value: r.id,
          label: r.title + " · ตอบแล้ว " + r.completed + "/" + r.recipients,
        })),
    },
    state: {
      label: "สถานะใหม่",
      type: "select",
      options: toOptions([
        ["open", "เปิดรับคำตอบ"],
        ["paused", "พักรับคำตอบ"],
        ["closed", "ปิดรับคำตอบ"],
      ]),
    },
    starts:
      kind === "event.change"
        ? { label: "เวลาเริ่ม", type: "time" }
        : { label: "เริ่มหลักสูตร", type: "date", half: true },
    ends:
      kind === "event.change"
        ? { label: "เวลาจบ", type: "time" }
        : { label: "สิ้นสุดหลักสูตร", type: "date", half: true },
    capacity: {
      label: "จำนวนรับ (คน)",
      type: "number",
      min: kind === "event.change" ? 0 : 1,
      max: 1000,
    },
    scoreMode: {
      label: "สมาชิกเห็นคะแนนเมื่อใด",
      type: "select",
      options: toOptions([
        ["hidden", "ซ่อนคะแนน"],
        ["end", "เปิดให้ดูตอนจบ"],
        ...(d.context.actions.includes("score.release") ||
        d.cohort.scoreMode === "during"
          ? [["during", "เมื่อประกาศแต่ละครั้ง"] as [string, string]]
          : []),
      ]),
    },
    name: {
      label:
        kind === "group.save"
          ? "ชื่อกลุ่ม"
          : kind === "staff.create"
            ? "ชื่อเจ้าหน้าที่"
            : "ชื่อสมาชิก",
      max: kind === "group.save" ? 80 : 120,
    },
    contact: {
      label: kind === "staff.create" ? "อีเมลเจ้าหน้าที่" : "อีเมลหรือโทรศัพท์",
      type: kind === "staff.create" ? "email" : "text",
      max: kind === "staff.create" ? 120 : 150,
    },
    language: languageField,
    company: { label: "บริษัท", optional: true, max: 140 },
    role: {
      label: "หน้าที่ในรุ่นนี้",
      type: "select",
      optional: true,
      options: toOptions([
        ["R", "RM · ดูแลสมาชิก"],
        ["B", "BD · เฉพาะดีลที่มอบหมาย"],
        ["P", "ผู้ดูแลหลักสูตร"],
        ["D", "ผู้บริหารหลักสูตร"],
      ]),
      hint: "เว้นว่างเพื่อสร้างเฉพาะบัญชี",
    },
    person: { label: "สมาชิก", type: "select", options: members },
    ids: {
      label: kind === "notice.send" ? "ผู้รับประกาศ" : "สมาชิกที่เลือก",
      type: "multi",
      options: members,
    },
    owner: { label: "มอบหมายให้ RM", type: "select", options: rm.map(byName) },
    owners: { label: "ผู้รับงาน", type: "multi", options: rm.map(byName) },
    via:
      kind === "need.refer"
        ? {
            label: "สมาชิกให้สิทธิ์ทางใด",
            type: "select",
            options: toOptions([
              ["portal", "ยืนยันใน Portal แล้ว"],
              ["call", "อนุญาตทางโทรศัพท์"],
              ["chat", "อนุญาตทางแชต"],
            ]),
          }
        : {
            label: "ช่องทางที่แจ้งแล้ว",
            type: "select",
            options: ["โทรศัพท์", "อีเมล", "แชต", "แจ้งต่อหน้า"].map((value) => ({
              value,
              label: value,
            })),
          },
    reason: {
      label: kind.startsWith("task.") ? "รายละเอียดงาน" : "เหตุผล",
      type: "textarea",
      max: kind === "card.revoke" ? 300 : 400,
    },
    subject: { label: "เรื่อง", max: 150 },
    description: { label: "รายละเอียดที่สมาชิกต้องการ", type: "textarea" },
    text: {
      label:
        kind === "member.note"
          ? "บันทึกภายใน"
          : kind === "need.refer"
            ? "เฉพาะข้อมูลที่สมาชิกอนุญาตให้ส่งต่อ"
            : kind === "need.update"
              ? "ข้อมูลที่จะขออนุญาตส่งให้ BD"
              : kind === "deal.work"
                ? "ผลการคุยหรือสิ่งที่ต้องทำต่อ"
                : "รายละเอียด",
      type: "textarea",
      max: 900,
    },
    next: { label: "นัดครั้งต่อไป", type: "time", optional: true },
    task: {
      label: teamTask(kind) ? "งานติดตาม" : "งานของฉัน",
      type: "select",
      options: tasks.map((t) => ({
        value: t.id,
        label: t.subject + " · " + t.name,
      })),
    },
    waitingFor: {
      label: "รอ",
      type: "select",
      options: toOptions([
        ["member", "สมาชิก"],
        ["team", "ทีมงาน"],
        ["call", "โทรตาม"],
      ]),
    },
    due: {
      label: "นัดติดตาม (เวลาไทย)",
      type: "time",
      optional: ![
        "task.assign",
        "task.defer",
        "task.move",
        "task.reopen",
        "deal.more",
      ].includes(kind),
    },
    need: {
      label: "คำขอของสมาชิก",
      type: "select",
      options: d.needs
        .filter(
          (n) =>
            !n.deal &&
            (kind === "need.refer"
              ? recordedConsent(v)
                ? ["pending", "contacted", "consent"].includes(n.status)
                : n.consent && n.status === "ready"
              : !["withdrawn", "closed"].includes(n.status)),
        )
        .map((n) => ({
          value: n.id,
          label: [
            d.people.find((x) => x.id === n.person)?.name,
            n.subject,
            kind === "need.refer" && !recordedConsent(v) ? n.recipientName : "",
          ]
            .filter(Boolean)
            .join(" · "),
        })),
    },
    bd: {
      label: "BD ที่จะได้รับข้อมูล",
      type: "select",
      options: d.staff
        .filter((m) => m.role === "B")
        .map((m) => ({ value: m.account, label: m.name })),
    },
    deal: {
      label: "ดีลที่เลือก",
      type: "select",
      options: dealRows.map((r) => ({
        value: r.id,
        label: r.topic + " · " + r.name,
      })),
    },
    stage: {
      half: true,
      label: "ผลการติดตาม",
      type: "select",
      options: toOptions([
        ["contacted", "ติดต่อแล้ว"],
        ["negotiating", "กำลังเจรจา"],
        ["returned", "ขอข้อมูลเพิ่มจาก RM"],
        ["won", "ปิดสำเร็จ"],
        ["lost", "ไม่สำเร็จ"],
      ]),
    },
    value: {
      half: true,
      label: "มูลค่าดีล (บาท)",
      type: "number",
      min: 0,
      max: 999999999999,
      optional: true,
    },
    loss: {
      label: "เหตุผลที่ไม่สำเร็จ",
      type: "select",
      options: [
        "ราคา",
        "ช่วงเวลา",
        "ไม่ตรงความต้องการ",
        "เลือกผู้ให้บริการอื่น",
        "ติดต่อไม่ได้",
        "อื่น ๆ",
      ].map((value) => ({ value, label: value })),
    },
    income: {
      label: "รายรับ C2T จริง (บาท)",
      type: "number",
      min: 0,
      max: 999999999999,
    },
    evidence: { label: "หลักฐานยืนยันเงินเข้า", max: 300 },
    event: {
      label: "กิจกรรม",
      type: "select",
      options: events.map((e) => ({
        value: e.id,
        label: e.title + " · " + dateTime(e.starts),
      })),
    },
    title: { label: kind === "poll.save" ? "ชื่อแบบสำรวจ" : "หัวเรื่อง", max: 160 },
    purpose: { label: "วัตถุประสงค์", max: 500 },
    questions: {
      label: "คำถามปลายเปิด",
      type: "textarea",
      hint: "หนึ่งข้อต่อบรรทัด สมาชิกต้องตอบข้อแรก",
      max: 4000,
    },
    deadline: { label: "วันปิดรับคำตอบ", type: "time" },
    audience: {
      label: "ผู้ตอบ",
      type: "select",
      options: toOptions([
        ["all", "ทั้งรุ่น"],
        ["present", "ผู้มาเรียน"],
        ["invited", "ผู้ได้รับเชิญ"],
      ]),
    },
    credit: { label: "คะแนนเมื่อตอบ", type: "number", min: 0, max: 10 },
    body: { label: "ข้อความประกาศ", type: "textarea" },
    scheduled: {
      label: "เวลาส่งใน Portal",
      type: "time",
      hint: "เว้นว่างเพื่อส่งหลังยืนยัน",
      optional: true,
    },
    count: { label: "จำนวนกลุ่ม", type: "number", min: 1, max: 50, half: true },
    limit: { label: "คนต่อกลุ่ม", type: "number", min: 1, max: 1000, half: true },
    group: {
      label: "กลุ่มปลายทาง",
      type: "select",
      options: d.teams.map(byName),
    },
    status: {
      label: "การเข้าเรียน",
      type: "select",
      options: toOptions([
        ["present", "มาเรียน"],
        ["late", "มาสาย"],
        ["excused", "ลา"],
        ["absent", "ขาดเรียน"],
      ]),
    },
  };
  const order =
    kind === "deal.work"
      ? ["deal", "stage", "value", "loss", "text", "due"]
      : workForms[kind].keys;
  return order
    .filter(
      (k) =>
        !(
          kind === "need.refer" &&
          !recordedConsent(v) &&
          ["bd", "text"].includes(k)
        ) &&
        !(k === "role" && d.context.role !== "X") &&
        !(k === "loss" && v.stage !== "lost") &&
        !(k === "due" && ["won", "lost"].includes(String(v.stage))),
    )
    .map((key) => ({ ...fields[key], key }));
}
function display(value: string, options?: Option[]) {
  return (
    options?.find((o) => o.value === value)?.label ??
    (options ? "รายการเปลี่ยนแล้ว" : value)
  );
}
export function describeField(f: Field, v: WorkPlan["values"]) {
  const val = v[f.key];
  if (!val || !val.length) return "—";
  if (Array.isArray(val))
    return val.map((x) => display(x, f.options)).join(", ");
  if (f.key === "value" || f.key === "income")
    return Number(val).toLocaleString("th-TH");
  if (f.type === "date") return fullDate(val);
  if (f.type === "time") return dateTime(val);
  return display(val, f.options);
}
export function validatePlan(plan: WorkPlan, fields: Field[], d: OfficeData) {
  const v = plan.values;
  for (const f of fields) {
    const raw = v[f.key];
    if (!f.optional && !String(raw ?? "").trim()) return "กรุณาระบุ" + f.label;
    if (!raw?.length) continue;
    if (
      f.type === "number" &&
      (!Number.isSafeInteger(Number(raw)) ||
        Number(raw) < (f.min ?? 0) ||
        Number(raw) > (f.max ?? Infinity))
    )
      return "ตรวจ" + f.label;
    if (
      f.options &&
      !(Array.isArray(raw) ? raw : [raw]).every((k) =>
        f.options!.some((o) => o.value === k),
      )
    )
      return "ตรวจ" + f.label + " อีกครั้ง รายการที่เลือกเปลี่ยนไปแล้ว";
    if (f.max && f.type !== "number" && raw.length > f.max)
      return f.label + "ยาวเกินกำหนด";
  }
  if (
    v.starts &&
    v.ends &&
    Date.parse(String(v.starts)) >= Date.parse(String(v.ends))
  )
    return "วันจบต้องอยู่หลังวันเริ่มหลักสูตร";
  if (v.number && d.courses.some((c) => c.number === Number(v.number)))
    return "เลขรุ่นนี้มีอยู่แล้ว ตรวจรุ่นที่ต้องการอีกครั้ง";
  if (plan.kind === "poll.state") {
    const current = d.surveys.find((r) => r.id === v.poll)?.status;
    if (current === v.state || (current === "draft" && v.state !== "open"))
      return "สถานะไม่เปลี่ยน หรือยังไม่เคยเปิดแบบสำรวจ";
  }
  if (plan.kind === "poll.save" && !d.cohort.features.includes("surveys"))
    return "เปิดแบบสำรวจของรุ่นนี้ก่อนเผยแพร่";
  if (
    plan.kind === "group.publish" &&
    (!d.teams.length ||
      d.people.some((m) => m.status === "approved" && !m.group))
  )
    return "จัดกลุ่มให้สมาชิกครบก่อนประกาศ";
  if (
    plan.kind === "score.release" &&
    (d.cohort.scoreReleased || d.cohort.scoreMode !== "end")
  )
    return "ต้องเป็นรุ่นที่รอเปิดผลตอนจบ";
  if (plan.kind === "course.update" && d.cohort.state === "alumni")
    return "ตรวจรุ่นที่ปิดแล้วในหน้าหลักสูตร";
}

// Fill an empty deal only for a single editable match. Never change an
// existing target, recipient or permission in a follow-up message.
export function revisePlan(plan: WorkPlan, prompt: string, d: OfficeData) {
  const keys = workForms[plan.kind].keys;
  const clean = digits(prompt)
    .trim()
    .replace(/(?:ให้หน่อย|หน่อย|ด้วยครับ|ครับ|ค่ะ|ด้วยค่ะ)$/, "")
    .trim();
  const edit = clean.replace(/^(?:ช่วย|กรุณา|แก้ไข|ปรับ|เปลี่ยน|กำหนด|แก้|\s)+/, "");
  if (!/ไหม|หรือเปล่า|เท่าไร|เท่าไหร่|อย่า|ไม่ต้อง|ไม่เอา|[?？]/.test(clean)) {
    const revised = { ...plan.values };
    if (keys.includes("deal") && !revised.deal) {
      const matches = d.deals.filter(
        (t) =>
          editableDeal(t, plan.kind, d.context) &&
          [t.name, t.topic].some(
            (label) =>
              label && edit.toLowerCase().includes(label.toLowerCase()),
          ),
      );
      if (matches.length === 1) revised.deal = matches[0]!.id;
    }
    const amount = baht(edit);
    if (
      amount !== undefined &&
      (keys.includes("value") || keys.includes("income"))
    ) {
      if (!amount) return;
      revised[keys.includes("income") ? "income" : "value"] = amount;
    }
    if (plan.kind === "deal.work" && !/^(?:รายละเอียด|บันทึก|ข้อความ)/.test(edit)) {
      const stage = dealStage(edit);
      if (stage !== undefined) {
        revised.stage = stage;
        if (["won", "lost"].includes(stage)) delete revised.due;
        if (stage !== "lost") delete revised.loss;
        if (
          !revised.text ||
          revised.text === defaultDealNote(String(plan.values.stage))
        )
          revised.text = defaultDealNote(stage);
      }
    }
    if (
      keys.includes("due") &&
      !["won", "lost"].includes(String(revised.stage)) &&
      /นัด|เลื่อน|กำหนด|พรุ่งนี้|มะรืน|วันนี้|เวลา|โมง|\d+:\d+/.test(edit)
    ) {
      const due = appointment(edit, d.now, String(revised.due || ""));
      if (due) revised.due = due;
    }
    if (JSON.stringify(revised) !== JSON.stringify(plan.values)) return revised;
  } else return;
  const count = /^(?:จำนวนรับ|รับ|ความจุ|จำนวน)?\s*(?:เป็น)?\s*(\d+)\s*คน$/.exec(
    edit,
  );
  if (count && keys.includes("capacity"))
    return { ...plan.values, capacity: count[1]! };
  const labels: Record<string, string> = {
    ชื่อหลักสูตร: "course",
    ชื่อรุ่น: "label",
    ชื่อแบบสำรวจ: "title",
    หัวข้อ: "title",
    หัวเรื่อง: "title",
    ชื่อ: "name",
    บริษัท: "company",
    อีเมล: "contact",
    เบอร์โทร: "contact",
    อีเมลเจ้าหน้าที่: "contact",
    เรื่อง: "subject",
    เหตุผล: "reason",
    วัตถุประสงค์: "purpose",
    คำถาม: "questions",
    เนื้อหา: "body",
    ข้อความประกาศ: "body",
    บันทึก: "text",
    รายละเอียด: "description",
    จำนวนรับ: "capacity",
    ความจุ: "capacity",
    สถานที่: "venue",
    มูลค่าดีล: "value",
    ยอดรับ: "income",
    คะแนน: "points",
    วันที่เริ่ม: "starts",
    วันเริ่ม: "starts",
    วันจบ: "ends",
    วันสิ้นสุด: "ends",
  };
  for (const [label, key] of Object.entries(labels)) {
    if (!keys.includes(key) || !edit.startsWith(label)) continue;
    const value = edit
      .slice(label.length)
      .trim()
      .replace(/^(?:เป็น|คือ|[:：])\s*/, "")
      .replace(/^["“]|["”]$/g, "");
    if (!value) continue;
    if (["capacity", "value", "income", "points"].includes(key)) {
      const n = /^([\d,]+)\s*(?:คน|บาท|คะแนน)?$/.exec(value);
      if (n) return { ...plan.values, [key]: n[1]!.replaceAll(",", "") };
    } else if (key === "starts" || key === "ends") {
      if (plan.kind === "event.change") continue;
      if (
        /^\d{4}-\d\d-\d\d$/.test(value) &&
        Number.isFinite(Date.parse(value)) &&
        new Date(value).toISOString().startsWith(value)
      )
        return {
          ...plan.values,
          [key]: new Date(value + "T00:00:00+07:00").toISOString(),
        };
    } else return { ...plan.values, [key]: value };
  }
}
