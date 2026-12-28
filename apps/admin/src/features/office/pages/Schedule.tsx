import { materialUpload, selection } from "../lib/eventMaterials";
import {
  MaterialPicker,
  MaterialFiles,
  MaterialReview,
} from "../components/EventMaterials";
import { EventNavigation } from "../components/EventNavigation";
import {
  Checkbox,
  UnstyledButton,
  ActionIcon as MantineActionIcon,
  Anchor as MantineAnchor,
} from "@mantine/core";

import { Publish } from "./Publish";
import { useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Ellipsis,
  MapPin,
  MailPlus,
  Plus,
  RefreshCcw,
  Send,
  Users,
  UserRoundCog,
  X,
} from "lucide-react";
import type { Meeting, Invite } from "@c2t/types/office";
import {
  useOffice,
  byId,
  label,
  time,
  dateTime,
  future,
  fullDate,
  picks,
  reason,
  firstEvent,
  dateInput,
  type Field,
  type Data,
} from "../lib/context";
import { useActions, personName } from "../lib/work";
import { List, type Col } from "../components/List";
import {
  Actions,
  Button,
  Badge,
  Name,
  Header,
  Tabs,
  Empty,
  DetailLine,
  EventPick,
  PeopleList,
  IconButton,
} from "../components/Controls";

const materialFields: Field[] = [
  {
    key: "material",
    label: "ลิงก์เอกสารประกอบ",
    type: "url",
    max: 600,
    optional: true,
    placeholder: "https://…",
  },
  {
    key: "materialFiles",
    label: "ไฟล์ประกอบกิจกรรม",
    optional: true,
    render: (v, set, close) => (
      <MaterialPicker
        items={selection(v)}
        change={(items) => set("materialFiles", items)}
        disabled={!close}
      />
    ),
  },
];

function occurrences(v: Data, existing: Meeting[]) {
  const start = Date.parse(String(v.starts)),
    end = Date.parse(String(v.ends));
  if (!Number.isFinite(start + end) || end <= start) return [];
  const weeks = Math.max(1, Math.min(12, Number(v.weeks) || 1));
  return Array.from(
    { length: Math.max(1, Math.min(52, Number(v.repeat) || 1)) },
    (_, index) => {
      const from = start + index * weeks * 7 * 86400000,
        to = from + end - start;
      const overlap = existing.filter(
        (x) =>
          x.id !== v.id &&
          x.state !== "cancelled" &&
          Date.parse(x.starts) < to &&
          Date.parse(x.ends) > from,
      );
      return {
        index: String(index),
        iso: new Date(from).toISOString(),
        overlap,
      };
    },
  );
}
function useEventActions() {
  const { d, run, edit, go, can } = useOffice();
  const { simple } = useActions();
  function save(e?: Meeting, copy = false) {
    const draft = e && !copy;
    const prepare = materialUpload(d.context);
    const activeGroups = d.teams.filter((g) => g.published > 0);
    const fields: Field[] = [
      { key: "title", label: "ชื่อนัด", max: 160 },
      {
        key: "type",
        label: "ประเภท",
        type: "select",
        options: picks(["class", "event", "network"]),
        half: true,
      },
      {
        key: "target",
        label: "เชิญใคร",
        type: "select",
        options: [
          { value: "all", label: "ทั้งรุ่น · ผู้ที่ได้รับอนุมัติ" },
          ...activeGroups.map((t) => ({
            value: t.id,
            label: t.name + " · " + t.published + " คน",
          })),
        ],
        half: true,
      },
      { key: "starts", label: "เริ่ม (เวลาไทย)", type: "time", half: true },
      { key: "ends", label: "สิ้นสุด (เวลาไทย)", type: "time", half: true },
      { key: "venue", label: "สถานที่และห้อง", max: 200, half: true },
      {
        key: "map",
        label: "ลิงก์แผนที่",
        type: "url",
        optional: true,
        placeholder: "https://maps.app.goo.gl/…",
        half: true,
        max: 600,
      },
      {
        key: "capacity",
        label: "ที่นั่ง (0 = ไม่จำกัด)",
        type: "number",
        half: true,
        min: 0,
        max: 1000,
      },
      { key: "organizer", label: "ผู้จัดกิจกรรม", half: true, max: 135 },
      {
        key: "hostGroup",
        label: "กลุ่มเจ้าภาพ (ถ้ามี)",
        type: "select",
        half: true,
        optional: true,
        options: [
          { value: "", label: "ทีมหลักสูตร" },
          ...d.teams
            .filter((t) => t.published > 0)
            .map((t) => ({ value: t.id, label: t.name })),
        ],
      },
      {
        key: "contact",
        label: "เบอร์ติดต่อหน้างาน",
        max: 100,
        optional: true,
        half: true,
      },
      ...materialFields,
      {
        key: "repeat",
        label: "จำนวนครั้งในชุด",
        type: "number",
        half: true,
        min: 1,
        max: 52,
        when: () => !draft,
      },
      {
        key: "weeks",
        label: "ทุกกี่สัปดาห์",
        type: "number",
        half: true,
        min: 1,
        max: 12,
        when: (v) => !draft && Number(v.repeat) > 1,
      },
      {
        key: "skip",
        label: "วันที่จัด",
        render: (v, set) => {
          const days = occurrences(v, d.meetings);
          const skip = Array.isArray(v.skip) ? (v.skip as string[]) : [];
          if (!days.length || (days.length === 1 && !days[0].overlap.length))
            return null;
          return (
            <div className="series-preview">
              <div className="section-head">
                <strong>
                  จัด {days.filter((x) => !skip.includes(x.index)).length} ครั้ง
                </strong>
                {days.length > 1 && <span>นำเครื่องหมายออกเพื่อข้ามวัน</span>}
              </div>
              {days.map((day) => (
                <label key={day.index}>
                  {days.length > 1 && (
                    <Checkbox
                      size="xs"
                      aria-label={fullDate(day.iso)}
                      checked={!skip.includes(day.index)}
                      onChange={() =>
                        set(
                          "skip",
                          skip.includes(day.index)
                            ? skip.filter((n) => n !== day.index)
                            : [...skip, day.index],
                        )
                      }
                    />
                  )}
                  <span>
                    {fullDate(day.iso)} · {time(day.iso)}
                  </span>
                  {day.overlap.length > 0 && (
                    <small>
                      ชนกับ {day.overlap.map((item) => item.title).join(", ")}
                    </small>
                  )}
                </label>
              ))}
            </div>
          );
        },
      },
      {
        key: "informOnly",
        type: "check",
        label: "แจ้งเพื่อทราบ ไม่เปิดรับคำตอบหรือสร้างคิวโทร",
        optional: true,
      },
      {
        key: "replyBy",
        label: "ตอบกลับภายใน",
        type: "time",
        optional: true,
        half: true,
        when: (v) => !v.informOnly,
      },
      {
        key: "remindAt",
        label: "เตือนเฉพาะคนที่ยังไม่ตอบ",
        type: "time",
        optional: true,
        half: true,
        when: (v) => !v.informOnly,
      },
      {
        key: "description",
        label: "รายละเอียดที่สมาชิกเห็น",
        type: "textarea",
        optional: true,
        max: 1500,
      },
      {
        key: "required",
        type: "check",
        label: "กิจกรรมที่ต้องเข้าร่วม",
        optional: true,
      },
    ];
    edit({
      title: draft
        ? "แก้ไขร่างนัด"
        : copy
          ? "คัดลอกกิจกรรม"
          : "สร้างกิจกรรม · รุ่น " + d.cohort.number,
      size: 660,
      note:
        copy && e?.materialFiles?.length
          ? "ไฟล์ส่วนตัวไม่ถูกคัดลอก กรุณาแนบไฟล์ที่ต้องการแจกในนัดใหม่"
          : undefined,
      fields,
      more:
        !e && import.meta.env.MODE === "portal"
          ? {
              summary: "แผนที่ ที่นั่ง ผู้ติดต่อ นัดซ้ำ และการเตือน",
              keys: [
                "map",
                "capacity",
                "hostGroup",
                "contact",
                "repeat",
                "weeks",
                "informOnly",
                "replyBy",
                "remindAt",
              ],
            }
          : undefined,
      initial: {
        type: "class",
        target: "all",
        organizer: d.context.name,
        capacity: 0,
        starts: future(48),
        ends: future(51),
        ...e,
        id: draft ? e.id : "",
        materialFiles: draft ? e.materialFiles : [],
        repeat: 1,
        weeks: 1,
        informOnly: e?.respond === false,
        skip: [],
        ...(copy
          ? {
              starts: future(168),
              ends: future(171),
              replyBy: "",
              remindAt: "",
            }
          : {}),
      },
      validate: (v) =>
        Date.parse(String(v.ends)) <= Date.parse(String(v.starts))
          ? "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม"
          : undefined,
      submit: "เก็บร่าง",
      save: async (v) => {
        const keep =
          Array.isArray(v.skip) && Number(v.repeat) > 1
            ? v.skip.filter((i) => Number(i) < Number(v.repeat))
            : [];
        const r = await run("event.save", {
          ...(await prepare(v)),
          skip: keep,
        });
        if (r) go({ view: "schedule", id: r.id });
        return r;
      },
    });
  }
  function publish(e: Meeting, extra = false) {
    if (!extra) {
      go({ view: "schedule", id: e.id, tab: "publish" });
      return;
    }
    const before = new Set(
      d.invites.filter((i) => i.event === e.id).map((i) => i.person),
    );
    const people = d.people.filter(
      (p) =>
        p.status === "approved" &&
        (e.target === "all" || p.liveGroup === e.target) &&
        !before.has(p.id),
    );
    if (!people.length) {
      edit({
        title: "ไม่มีรายชื่อที่ต้องเชิญเพิ่ม",
        note: "ตรวจทะเบียนและกลุ่มที่เผยแพร่แล้วในรุ่นนี้",
        submit: "ปิด",
        save: () => true,
      });
      return;
    }
    edit({
      title: "เพิ่มผู้รับคำเชิญ",
      size: 540,
      initial: { ids: [] },
      note: (
        <>
          <h3>{e.title}</h3>
          <p>
            {fullDate(e.starts)} · {time(e.starts)}–{time(e.ends)} น.
          </p>
          <p>{e.venue}</p>
        </>
      ),
      fields: [
        {
          key: "ids",
          label: "ผู้รับเพิ่มเติม",
          type: "multi",
          options: people.map((p) => ({
            value: p.id,
            label: p.name + " · " + p.student,
          })),
        },
      ],
      review: (v) => (
        <PeopleList
          names={people
            .filter((p) => (v.ids as string[]).includes(p.id))
            .map((p) => p.name + " · " + p.student)}
        />
      ),
      submit: "ส่งคำเชิญเพิ่ม",
      save: async (v) => {
        const result = await run("event.roster", { event: e.id, ids: v.ids });
        if (result) go({ view: "invitations", event: e.id });
        return result;
      },
    });
  }
  const recorded = (e: Meeting) =>
    e.checkin !== "waiting" ||
    Date.parse(e.starts) <= Date.now() ||
    d.invites.some((i) => i.event === e.id && !!i.attendance) ||
    d.marks.some((m) => m.event === e.id) ||
    d.surveys.some((s) => s.event === e.id && s.completed > 0);
  function change(e: Meeting, cancel = false) {
    const active = d.meetings
      .filter(
        (x) =>
          e.series &&
          x.series === e.series &&
          x.state === "published" &&
          !x.mirror &&
          Date.parse(x.ends) > Date.now(),
      )
      .sort((a, b) => a.starts.localeCompare(b.starts));
    const scope = (v: Data) =>
      v.range === "series"
        ? active
        : v.range === "from"
          ? active.filter((x) => x.starts >= e.starts)
          : [e];
    const dates = (v: Data) =>
      scope(v).map((x) => {
        const delta = Date.parse(x.starts) - Date.parse(e.starts);
        return {
          e: x,
          from: new Date(Date.parse(String(v.starts)) + delta).toISOString(),
          end: new Date(Date.parse(String(v.ends)) + delta).toISOString(),
          rows: d.invites.filter((i) => i.event === x.id),
        };
      });
    const fields: Field[] = [
      {
        key: "range",
        type: "select",
        label: "เปลี่ยนครั้งไหน",
        options: [
          { value: "one", label: "เฉพาะครั้งนี้" },
          { value: "from", label: "ตั้งแต่ครั้งนี้เป็นต้นไป" },
          { value: "series", label: "ทั้งชุดที่ยังไม่สิ้นสุด" },
        ],
        when: () => active.length > 1 && active.some((x) => x.id === e.id),
      },
    ];
    if (!cancel)
      fields.push(
        { key: "starts", type: "time", label: "เริ่ม (เวลาไทย)", half: true },
        { key: "ends", type: "time", label: "จบ (เวลาไทย)", half: true },
        { key: "venue", label: "สถานที่" },
        { key: "map", type: "url", optional: true, label: "ลิงก์แผนที่", max: 600 },
        {
          key: "capacity",
          type: "number",
          label: "จำนวนที่นั่ง (0 = ไม่จำกัด)",
          min: 0,
          max: 1000,
        },
      );
    if (!cancel && e.respond !== false)
      fields.push(
        {
          key: "replyBy",
          label: "ปิดรับคำตอบใหม่",
          optional: true,
          type: "time",
          half: true,
        },
        {
          key: "remindAt",
          label: "เตือนใหม่เฉพาะผู้ยังไม่ตอบ",
          optional: true,
          type: "time",
          half: true,
        },
        {
          key: "reset",
          type: "check",
          label: "ขอให้ทุกคนตอบใหม่",
          optional: true,
        },
      );
    fields.push({ ...reason, label: "เหตุผลที่จะแจ้งผู้เรียน" });
    edit({
      title: cancel ? "ยกเลิกกิจกรรม" : "เปลี่ยนเวลา สถานที่ หรือที่นั่ง",
      note: (
        <>
          <h3>{e.title}</h3>
          <p>
            เดิม {dateTime(e.starts)}–{time(e.ends)} น. · {e.venue}
          </p>
          {e.shared && <p>การเปลี่ยนแปลงนี้ครอบคลุมผู้รับจากรุ่นอื่นด้วย</p>}
          <p>
            ระบบจะหยุดการเตือนเดิมและพักแบบสำรวจที่กำลังรับคำตอบ ตรวจเวลาใหม่ก่อนเปิดอีกครั้ง
          </p>
        </>
      ),
      initial: {
        range: "one",
        starts: e.starts,
        ends: e.ends,
        venue: e.venue,
        map: e.map,
        capacity: e.capacity,
        replyBy: e.replyBy,
        remindAt: e.remindAt,
      },
      fields,
      danger: cancel,
      validate: (v) =>
        scope(v).some(recorded)
          ? "มีนัดที่เริ่มแล้วหรือมีบันทึกผล กรุณาเลือกเฉพาะนัดที่ยังไม่เริ่ม"
          : !cancel &&
              Date.parse(String(v.ends)) <= Date.parse(String(v.starts))
            ? "เวลาจบต้องอยู่หลังเวลาเริ่ม"
            : undefined,
      review: (v) => (
        <>
          <h3>กระทบ {scope(v).length} นัด</h3>
          {dates(v).map((row) => (
            <div key={row.e.id} className="line-row">
              <div>
                <strong>
                  {dateTime(row.e.starts)} →{" "}
                  {cancel ? "ยกเลิก" : dateTime(row.from) + "–" + time(row.end)}
                </strong>
                <p>
                  รุ่นนี้เชิญ {row.rows.length} คน · ตอบรับแล้ว{" "}
                  {row.rows.filter((i) => i.rsvp === "yes").length} คน
                  {row.e.shared ? " · มีผู้รับรุ่นอื่นด้วย" : ""}
                </p>
                <p>
                  บันทึกเช็กชื่อ {row.rows.filter((i) => !!i.attendance).length} ·
                  ตอบแบบสำรวจ{" "}
                  {d.surveys
                    .filter((s) => s.event === row.e.id)
                    .reduce((sum, s) => sum + s.completed, 0)}{" "}
                  · บันทึกคะแนน{" "}
                  {d.marks.filter((m) => m.event === row.e.id).length}
                </p>
              </div>
            </div>
          ))}
          <p>
            {cancel
              ? "หยุดเตือนและปิดคิวโทร"
              : String(v.venue) +
                (v.reset ? " · ขอคำตอบใหม่" : " · เก็บคำตอบเดิม")}
          </p>
          <p>{String(v.reason)}</p>
        </>
      ),
      submit: cancel ? "ยกเลิกและแจ้งผู้รับ" : "บันทึกและแจ้งผู้รับ",
      save: (v) =>
        run("event.change", {
          ...v,
          event: e.id,
          cancel,
          occurrences: scope(v).map((x) => x.id),
        }),
    });
  }
  function updateMaterials(e: Meeting) {
    const prepare = materialUpload(d.context);
    edit({
      title: "จัดการเอกสารประกอบ",
      note: (
        <>
          <h3>{e.title}</h3>
          <p>
            ผู้ได้รับเชิญ{e.shared ? "ทุกรุ่นที่ร่วมกิจกรรม" : "ในรุ่นนี้"}
            จะเห็นรายการใหม่หลังยืนยัน ไฟล์ที่เอาออกจะดาวน์โหลดจากนัดนี้ไม่ได้อีก
          </p>
        </>
      ),
      initial: {
        material: e.material || "",
        materialFiles: e.materialFiles ?? [],
      },
      fields: materialFields,
      review: (v) => <MaterialReview values={v} />,
      submit: "ยืนยันการเผยแพร่",
      save: async (v) =>
        run("event.materials", {
          ...(await prepare(v)),
          event: e.id,
          version: e.version,
        }),
    });
  }
  const actions = (e: Meeting) => [
    can("event.materials") &&
      !e.mirror &&
      ["done", "published"].includes(e.state) && {
        label: "จัดการเอกสารประกอบ",
        icon: ClipboardList,
        run: () => updateMaterials(e),
      },
    can("event.save") && {
      label: "คัดลอกเป็นนัดใหม่",
      icon: Copy,
      run: () => save(e, true),
    },
    can("event.roster") &&
      !e.mirror &&
      e.state === "published" && {
        label: "เชิญผู้เรียนเพิ่ม",
        icon: MailPlus,
        run: () => publish(e, true),
      },
    can("event.change") &&
      !e.mirror &&
      e.state === "published" && {
        disabled: recorded(e),
        label: "เปลี่ยนนัด",
        icon: CalendarDays,
        run: () => change(e),
      },
    can("event.finish") &&
      !e.mirror &&
      e.state === "published" && {
        disabled:
          e.checkin === "open" || (e.required && e.checkin !== "closed"),
        label: "จบกิจกรรม",
        icon: Check,
        run: () =>
          simple(
            "event.finish",
            {
              title: "จบกิจกรรม",
              note:
                e.title +
                " · จบคิวโทรของนัดนี้ ประวัติการมาร่วมคงเดิม แบบสำรวจและผลการเรียนจัดการแยกกัน",
              submit: "ปิดกิจกรรม",
            },
            { event: e.id },
          ),
      },
    can("event.change") &&
      !e.mirror &&
      e.state === "published" && {
        disabled: recorded(e),
        label: "ยกเลิกกิจกรรม",
        icon: X,
        danger: true,
        run: () => change(e, true),
      },
  ];
  return { save, publish, actions, updateMaterials };
}
export function Schedule() {
  const { d, q, patch, can, go } = useOffice();
  const { save, actions } = useEventActions();
  const e = byId(d.meetings, q.id);
  const calendar = q.tab === "calendar";
  const columns: Col<Meeting>[] = [
    {
      id: "title",
      name: "กิจกรรม",
      width: 235,
      value: (e) => e.title,
      cell: (e) => (
        <span className="row">
          <CalendarDays size={15} />
          <span className="ellipsis">{e.title}</span>
        </span>
      ),
    },
    {
      id: "state",
      name: "สถานะ",
      value: (e) => label(e.state),
      cell: (e) => (
        <Badge value={e.state}>
          {e.changed && e.state === "published" ? "เปลี่ยนนัด" : label(e.state)}
        </Badge>
      ),
    },
    {
      id: "starts",
      name: "วันที่",
      width: 112,
      value: (e) => e.starts,
      cell: (e) => fullDate(e.starts),
    },
    {
      id: "time",
      name: "เวลาไทย",
      width: 107,
      value: (e) => time(e.starts),
      cell: (e) => time(e.starts) + "–" + time(e.ends),
    },
    {
      id: "venue",
      name: "สถานที่",
      width: 180,
      value: (e) => e.venue,
      cell: (e) => e.venue,
    },
    {
      id: "organizer",
      name: "ผู้จัด",
      width: 122,
      value: (e) => e.organizer ?? "",
      cell: (e) => e.organizer || "ทีมหลักสูตร",
    },
    {
      id: "invited",
      name: "ตอบรับ / เชิญ",
      width: 105,
      value: (e) =>
        d.invites.filter((i) => i.event === e.id && i.rsvp === "yes").length,
      cell: (e) => {
        const rows = d.invites.filter((i) => i.event === e.id);
        return rows.length
          ? rows.filter((i) => i.rsvp === "yes").length + " / " + rows.length
          : "—";
      },
    },
    {
      id: "menu",
      name: "จัดการ",
      width: 70,
      right: true,
      cell: (e) => (
        <Actions
          items={actions(e)}
          trigger={
            <MantineActionIcon
              variant="subtle"
              size="sm"
              className="more"
              aria-label="จัดการนัด"
            >
              <Ellipsis size={16} />
            </MantineActionIcon>
          }
        />
      ),
    },
  ];
  if (e?.state === "draft" && q.tab === "publish" && can("event.publish"))
    return <Publish key={e.id} meeting={e} />;
  if (e) return <MeetingDetail meeting={e} />;
  return (
    <>
      <Header>
        {can("event.save") && d.cohort.state !== "alumni" && (
          <Button
            data-tour-create=""
            kind="primary"
            icon={Plus}
            onClick={() => save()}
          >
            สร้างกิจกรรม
          </Button>
        )}
      </Header>
      <Tabs
        active={calendar ? "calendar" : "list"}
        onChange={(tab) => patch({ tab, filter: undefined, query: undefined })}
        tabs={[
          {
            id: "list",
            label: "รายการ",
            icon: ClipboardList,
            count: d.meetings.length,
          },
          { id: "calendar", label: "ปฏิทิน", icon: CalendarDays },
        ]}
      />
      {calendar ? (
        <Month />
      ) : (
        <List<Meeting>
          columns={can("event.save") ? columns : columns.slice(0, -1)}
          rows={d.meetings}
          placeholder="กิจกรรม สถานที่ หรือผู้จัด"
          filters={[
            ...[
              "draft",
              "published",
              "done",
              "cancelled",
              "class",
              "event",
              "network",
            ].map((id) => ({
              id,
              name: label(id),
              match: (m: Meeting) => m.state === id || m.type === id,
            })),
            { id: "changed", name: "เปลี่ยนนัด", match: (m) => !!m.changed },
            ...d.teams.map((t) => ({
              id: t.id,
              name: t.name,
              match: (m: Meeting) => m.target === t.id,
            })),
          ]}
          onOpen={(m) => go({ ...q, id: m.id })}
          empty="ยังไม่มีกิจกรรมในรุ่นนี้"
        />
      )}
    </>
  );
}
function Month() {
  const { d, patch } = useOffice();
  const [month, set] = useState(() => new Date());
  const dates = new Date(month.getFullYear(), month.getMonth(), 1),
    weekday = (dates.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <div className="scroll-page">
      <div className="toolbar">
        <div className="row">
          <IconButton
            icon={ChevronLeft}
            title="เดือนก่อน"
            onClick={() =>
              set(new Date(month.getFullYear(), month.getMonth() - 1, 1))
            }
          />
          <h2>
            {month.toLocaleString("th-TH-u-ca-gregory", {
              month: "long",
              year: "numeric",
            })}
          </h2>
          <IconButton
            icon={ChevronRight}
            title="เดือนถัดไป"
            onClick={() =>
              set(new Date(month.getFullYear(), month.getMonth() + 1, 1))
            }
          />
        </div>
        <Button onClick={() => set(new Date())}>วันนี้</Button>
      </div>
      <div className="month">
        {["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."].map((n) => (
          <b key={n}>{n}</b>
        ))}
        {Array.from({ length: Math.ceil((days + weekday) / 7) * 7 }, (_, i) => {
          const date = new Date(
            month.getFullYear(),
            month.getMonth(),
            i + 1 - weekday,
            12,
          );
          const dayStr = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0"),
          ].join("-");
          return (
            <div
              key={dayStr}
              className={date.getMonth() !== month.getMonth() ? "other" : ""}
            >
              <time
                className={
                  dayStr === dateInput(new Date().toISOString()).slice(0, 10)
                    ? "today"
                    : ""
                }
              >
                {date.getDate()}
              </time>
              {d.meetings
                .filter((m) => dateInput(m.starts).startsWith(dayStr))
                .map((m) => (
                  <UnstyledButton
                    key={m.id}
                    title={m.title}
                    onClick={() => patch({ id: m.id })}
                  >
                    <Badge value={m.state}>{time(m.starts)}</Badge> {m.title}
                  </UnstyledButton>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
function MeetingDetail({ meeting: e }: { meeting: Meeting }) {
  const { d, q, go, can } = useOffice();
  const { actions, save, publish, updateMaterials } = useEventActions();
  const rows = d.invites.filter((i) => i.event === e.id);
  const eligible = d.people.filter(
    (p) =>
      p.status === "approved" &&
      (e.target === "all" || e.target === p.liveGroup),
  );
  const pages = d.context.pages;
  const missing = rows.filter((i) => !i.attendance).length;
  const failed = d.notices.filter(
    (n) => n.event === e.id && n.status === "failed",
  ).length;
  const waiting = rows.filter((i) => i.rsvp === "pending" && !i.shadow).length;
  const step =
    failed && pages.includes("notices")
      ? {
          label: "ส่งไม่ถึง " + failed + " รายการ",
          action: () => go({ view: "notices", event: e.id, filter: "failed" }),
        }
      : e.checkin === "open" && pages.includes("attendance")
        ? {
            label: "เช็กชื่ออยู่ · ยังไม่บันทึก " + missing + " คน",
            action: () =>
              go({ view: "attendance", event: e.id, filter: "missing" }),
          }
        : e.checkin === "waiting" && waiting && pages.includes("invitations")
          ? {
              label: "ยังไม่ตอบ " + waiting + " คน",
              action: () =>
                go({ view: "invitations", filter: "pending", event: e.id }),
            }
          : e.checkin === "closed" && missing && pages.includes("attendance")
            ? {
                label: "ตรวจรายชื่อตกหล่น " + missing + " คน",
                action: () =>
                  go({ view: "attendance", event: e.id, filter: "missing" }),
              }
            : e.checkin === "closed" && pages.includes("surveys")
              ? {
                  label: "ตรวจรอบแบบสำรวจ",
                  action: () => go({ view: "surveys", event: e.id }),
                }
              : undefined;
  return (
    <>
      <Header back={{ ...q, id: undefined, kind: undefined }} title={e.title}>
        <Badge value={e.state} />
        {e.state === "draft" && can("event.save") && (
          <Button onClick={() => save(e)}>แก้ร่าง</Button>
        )}
        {e.state === "draft" && can("event.publish") && (
          <Button kind="primary" icon={Send} onClick={() => publish(e)}>
            ตรวจและเผยแพร่
          </Button>
        )}
        {e.state === "published" && pages.includes("invitations") && (
          <Button
            kind="primary"
            icon={Users}
            onClick={() => go({ view: "invitations", event: e.id })}
          >
            ดูคำตอบ
          </Button>
        )}
        <Actions
          items={actions(e)}
          trigger={
            <MantineActionIcon className="iconbtn" aria-label="จัดการกิจกรรม">
              <Ellipsis size={16} />
            </MantineActionIcon>
          }
        />
      </Header>
      <EventNavigation event={e.id} />
      {q.kind === "material" &&
      (e.material || !!e.materialFiles?.length || can("event.materials")) ? (
        <div className="op-pad">
          <h2>{e.title}</h2>
          {can("event.materials") &&
            !e.mirror &&
            ["published", "done"].includes(e.state) && (
              <Button icon={ClipboardList} onClick={() => updateMaterials(e)}>
                จัดการเอกสารประกอบ
              </Button>
            )}
          <MaterialFiles meeting={e} />
          {e.material && (
            <MantineAnchor
              href={e.material}
              target="_blank"
              rel="noreferrer"
              className="op-link"
            >
              เปิดเอกสารประกอบกิจกรรม ↗
            </MantineAnchor>
          )}
        </div>
      ) : (
        <div className="detail">
          <div className="detail-main">
            <div className="scroll-page">
              <div className="readable">
                {step && ["published", "done"].includes(e.state) && (
                  <div className="op-entry survey-line">
                    <span>
                      {e.contact || e.organizer || "ทีมหลักสูตร"} ·{" "}
                      {e.checkin === "waiting" && e.replyBy
                        ? "ตอบภายใน " + dateTime(e.replyBy)
                        : dateTime(e.starts)}
                    </span>
                    <Button onClick={step.action}>
                      {step.label}
                      <ChevronRight size={14} />
                    </Button>
                  </div>
                )}
                <div className="section-head">
                  <h2>{e.state === "draft" ? "ตรวจผู้รับคำเชิญ" : "การเข้าร่วม"}</h2>
                </div>
                {e.state === "draft" ? (
                  <>
                    <p>
                      {byId(d.teams, e.target)?.name ?? "ทั้งรุ่น"} ·{" "}
                      {eligible.length} คน
                    </p>
                    <PeopleList
                      names={eligible.map((m) => m.name + " · " + m.student)}
                    />
                  </>
                ) : (
                  <>
                    {(e.respond === false
                      ? ["info", "failed"]
                      : ["yes", "no", "pending", "failed", "waitlist"]
                    ).map((s) => {
                      const n = rows.filter((i) =>
                        s === "failed" ? i.delivery === s : i.rsvp === s,
                      ).length;
                      return (
                        <UnstyledButton
                          className="line-row"
                          key={s}
                          disabled={!n || !pages.includes("invitations")}
                          onClick={() =>
                            go({ view: "invitations", event: e.id, filter: s })
                          }
                        >
                          <span>{s === "pending" ? "ยังไม่ตอบ" : label(s)}</span>
                          <b>{n} คน</b>
                          {pages.includes("invitations") && (
                            <ChevronRight size={16} />
                          )}
                        </UnstyledButton>
                      );
                    })}
                    {(e.state === "done" || e.checkin !== "waiting") && (
                      <>
                        <DetailLine
                          name="มาจริง"
                          value={
                            rows.filter((i) =>
                              ["present", "late"].includes(i.attendance),
                            ).length + " คน"
                          }
                        />
                        <DetailLine
                          name="ขาด"
                          value={
                            rows.filter((i) => i.attendance === "absent")
                              .length + " คน"
                          }
                        />
                        <DetailLine
                          name="ยังไม่ได้บันทึก"
                          value={
                            rows.filter((i) => !i.attendance).length + " คน"
                          }
                        />
                      </>
                    )}
                    <div className="inline-actions spaced">
                      {e.respond !== false &&
                        pages.includes("queue") &&
                        e.state === "published" && (
                          <Button
                            icon={UserRoundCog}
                            onClick={() => go({ view: "queue", event: e.id })}
                          >
                            คิวโทรติดตาม
                          </Button>
                        )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          <aside className="inspector">
            <section>
              <h3>รายละเอียดกิจกรรม</h3>
              {e.shared && (
                <p>
                  {e.mirror
                    ? "นัดร่วมหลายรุ่น แก้ไขจากรุ่นผู้จัด"
                    : "นัดร่วมหลายรุ่น การเปลี่ยนแปลงจะส่งถึงทุกคน"}
                </p>
              )}
              <p>{e.description || "ไม่มีรายละเอียดเพิ่มเติม"}</p>
            </section>
            <section>
              <DetailLine name="วันที่" value={fullDate(e.starts)} />
              <DetailLine
                name="เวลาไทย"
                value={time(e.starts) + "–" + time(e.ends)}
              />
              <DetailLine name="สถานที่" value={e.venue} />
              {e.organizer && <DetailLine name="ผู้จัด" value={e.organizer} />}
              {e.contact && <DetailLine name="หน้างาน" value={e.contact} />}
              <MaterialFiles meeting={e} />
              {e.material && (
                <MantineAnchor
                  className="row"
                  href={e.material}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ClipboardList size={15} /> เปิดเอกสาร
                </MantineAnchor>
              )}
              {e.map && (
                <MantineAnchor
                  className="row"
                  href={e.map}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin size={15} />
                  เปิดแผนที่
                </MantineAnchor>
              )}
            </section>
            <section>
              <DetailLine name="ประเภท" value={label(e.type)} />
              <DetailLine name="ที่นั่ง" value={e.capacity || "ไม่จำกัด"} />
              <DetailLine name="ตอบภายใน" value={dateTime(e.replyBy)} />
              <DetailLine name="เตือน" value={dateTime(e.remindAt)} />
              <DetailLine
                name="ต้องเข้าร่วม"
                value={e.required ? "ใช่" : "ไม่บังคับ"}
              />
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
export function Invitations() {
  const { d, q, can, go, patch } = useOffice(),
    { callAssign, simple } = useActions();
  const event = q.event ?? firstEvent(d),
    e = byId(d.meetings, event);
  const items = d.invites.filter((i) => i.event === event);
  const filters = [
    "yes",
    "no",
    "pending",
    "due",
    "later",
    "failed",
    "waitlist",
  ].map((id) => ({
    id,
    name: id === "pending" ? "ยังไม่ตอบ" : label(id),
    match: (i: Invite) =>
      id === "failed"
        ? i.delivery === "failed"
        : i.rsvp === id || i.status === id,
  }));
  const canAssign =
    can("call.assign") && e?.respond !== false && e?.state === "published";
  const canQueue = d.context.pages.includes("queue");
  const retry = (rows: Invite[], clear: () => void) => {
    const failed = new Set(
      rows.filter((r) => r.delivery === "failed").map((r) => r.person),
    );
    const ids = d.notices
      .filter(
        (n) =>
          n.event === event &&
          n.status === "failed" &&
          ["event", "change"].includes(n.type) &&
          failed.has(n.person),
      )
      .map((n) => n.id);
    simple(
      "notice.retry",
      {
        title: "ส่งคำเชิญอีกครั้ง",
        note: "ส่งเฉพาะ " + ids.length + " รายการที่ส่งไม่ถึง",
        submit: "ส่งอีกครั้ง",
      },
      { ids },
      clear,
    );
  };
  return (
    <>
      <Header>
        <EventPick />
        {canQueue && e?.respond !== false && (
          <Button
            onClick={() => go({ view: "queue", event })}
            kind="primary"
            icon={UserRoundCog}
          >
            คิวติดตาม
          </Button>
        )}
      </Header>
      <EventNavigation event={event} />
      <Tabs
        active={q.filter ?? "all"}
        onChange={(filter) => patch({ filter, query: undefined })}
        tabs={[
          { id: "all", label: "เชิญทั้งหมด", count: items.length },
          ...filters
            .filter((x) => e?.respond !== false || x.id === "failed")
            .filter((x) => !["later", "due"].includes(x.id))
            .map((x) => ({
              id: x.id,
              label: x.name,
              count: items.filter(x.match).length,
            })),
        ]}
      />
      <List
        key={q.filter}
        rows={items}
        filters={filters}
        placeholder="ค้นหาผู้รับหรือ RM"
        columns={[
          {
            id: "person",
            name: "ผู้รับเชิญ",
            width: 180,
            value: (i) => personName(d, i.person),
            cell: (i) => <Name value={personName(d, i.person)} />,
          },
          {
            id: "rsvp",
            name: "คำตอบ",
            value: (i) => label(i.rsvp),
            cell: (i) => (
              <Badge value={i.rsvp}>
                {i.rsvp === "pending" ? "ยังไม่ตอบ" : label(i.rsvp)}
              </Badge>
            ),
          },
          {
            id: "delivery",
            name: "การส่ง",
            value: (i) => label(i.delivery),
            cell: (i) => <Badge value={i.delivery} />,
          },
          {
            id: "owner",
            name: "ผู้รับงาน",
            width: 145,
            value: (i) => i.assigned,
            cell: (i) =>
              i.shadow
                ? "ติดตามจากอีกรุ่น"
                : i.assigned ||
                  byId(d.people, i.person)?.assigned ||
                  "รอมอบหมาย",
          },
          {
            id: "follow",
            name: "สถานะติดตาม",
            width: 126,
            value: (i) => label(i.status),
            cell: (i) =>
              i.rsvp === "info" ? (
                "ไม่ต้องติดตาม"
              ) : i.shadow ? (
                "เชิญครั้งเดียว"
              ) : i.status === "done" ? (
                "สิ้นสุด"
              ) : (
                <Badge value={i.status} />
              ),
          },
          {
            id: "date",
            name: "ตอบเมื่อ",
            width: 128,
            value: (i) => i.answerAt ?? "",
            cell: (i) => dateTime(i.answerAt),
          },
          {
            id: "next",
            name: "งานถัดไป",
            right: true,
            width: 100,
            cell: (i) =>
              !i.shadow &&
              i.rsvp === "pending" &&
              canQueue &&
              e?.state === "published" ? (
                <Button
                  kind="flat"
                  onClick={() => go({ view: "queue", event, id: i.id })}
                >
                  ติดตาม
                  <ChevronRight size={13} />
                </Button>
              ) : (
                <Button
                  kind="flat"
                  onClick={() => go({ view: "members", id: i.person })}
                >
                  ดูข้อมูล
                </Button>
              ),
          },
        ]}
        bulk={
          canAssign || can("notice.retry")
            ? (rows, clear) => (
                <>
                  {can("notice.retry") &&
                    rows.some((i) => i.delivery === "failed") && (
                      <Button
                        icon={RefreshCcw}
                        onClick={() => retry(rows, clear)}
                      >
                        ส่งซ้ำที่ไม่ถึง
                      </Button>
                    )}
                  {canAssign && (
                    <Button
                      kind="primary"
                      disabled={
                        !rows.some(
                          (i) =>
                            !i.shadow &&
                            i.rsvp === "pending" &&
                            i.status !== "hold",
                        )
                      }
                      onClick={() =>
                        callAssign(
                          rows.filter(
                            (i) =>
                              !i.shadow &&
                              i.rsvp === "pending" &&
                              i.status !== "hold",
                          ),
                          clear,
                        )
                      }
                    >
                      มอบหมายเฉพาะคนที่ยังไม่ตอบ (
                      {
                        rows.filter(
                          (i) =>
                            !i.shadow &&
                            i.rsvp === "pending" &&
                            i.status !== "hold",
                        ).length
                      }
                      )
                    </Button>
                  )}
                </>
              )
            : undefined
        }
        empty="ยังไม่มีผู้รับคำเชิญในนัดนี้"
      />
    </>
  );
}
