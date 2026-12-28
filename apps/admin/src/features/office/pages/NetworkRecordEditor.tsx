import { Anchor, Select, TextInput } from "@mantine/core";
import type {
  NetworkCentralInput,
  NetworkLink,
  NetworkNode,
  NetworkCommands,
} from "@c2t/types/office";
import { AdminDate } from "@/components/ui/AdminDate";
import { DetailLine } from "../components/Controls";
import { combine, nodeTitle } from "../lib/network-labels";
import {
  byId,
  dateInput,
  fullDate,
  textValue,
  toOptions,
  useOffice,
  type Data,
  type Field,
} from "../lib/context";

const availability = toOptions([
  ["check", "ต้องตรวจสอบก่อน"],
  ["ready", "ยินดีรับการแนะนำ"],
  ["closed", "งดรับการแนะนำ"],
]);
const normalize = (text: string) =>
  text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const versionOf = ({ id, version }: NetworkNode) => ({ id, version });
const describe = (node: NetworkNode) =>
  combine(node.name, node.company, node.topic, node.place);
const value = (v: Data, key: string) => textValue(v[key]).trim();

function dateField(
  key: string,
  label: string,
  today: string,
  optional = true,
): Field {
  return {
    key,
    label,
    optional,
    half: true,
    render: (v, set) => (
      <AdminDate
        label={label}
        required={!optional}
        max={today}
        value={textValue(v[key])}
        onChange={(date) => set(key, date)}
      />
    ),
  };
}

function nameField(
  label: string,
  candidates: NetworkNode[],
  select: (id: string) => void,
): Field {
  return {
    key: "name",
    label,
    render: (v, set, close) => {
      const name = textValue(v.name);
      const q = normalize(name);
      const similar =
        q.length >= 2
          ? candidates
              .filter((node) =>
                [node.name, node.aliases].some(
                  (s) => s && normalize(s).includes(q),
                ),
              )
              .slice(0, 4)
          : [];
      return (
        <>
          <TextInput
            label={label}
            maxLength={120}
            required
            value={name}
            onChange={(e) => set("name", e.currentTarget.value)}
          />
          {!!similar.length && close && (
            <div className="network-similar">
              <small>พบชื่อคล้ายกัน เลือกเพื่อเปิดข้อมูลเดิมและยกเลิกร่างนี้</small>
              {similar.map((n) => (
                <Anchor
                  component="button"
                  type="button"
                  key={n.id}
                  onClick={() => {
                    close();
                    select(n.id);
                  }}
                >
                  {describe(n)}
                </Anchor>
              ))}
            </div>
          )}
        </>
      );
    },
  };
}

export function useNetworkRecordEditor(select: (id: string) => void) {
  const { d, edit, run, session } = useOffice();
  const nodes = d.network?.nodes ?? [];
  const today = dateInput(d.now).slice(0, 10);
  const current = (node: NetworkNode) => (data: typeof d) =>
    byId(data.network?.nodes ?? [], node.id)?.version === node.version;
  const centralNodes = nodes.filter((n) => n.central || n.kind === "member");

  function central(
    type: "person" | "organization",
    initial: Partial<NetworkNode> = {},
    existing?: NetworkNode,
    onSaved?: () => void,
  ) {
    const member = existing?.kind === "member";
    const route = existing?.kind === "route";
    const kind = member ? "member" : route ? "route" : type;
    const nameLabel = kind === "organization" ? "ชื่อองค์กร" : "ชื่อบุคคล";
    const source = existing ? (existing.central ? existing : {}) : initial;
    const otherCohort =
      existing?.profileCohort && existing.profileCohort !== d.cohort.id;
    const coordinators = (d.network?.coordinators ?? [])
      .filter(
        ({ id }) =>
          id === "root" ||
          (!member &&
            (otherCohort
              ? id === existing?.primary || id === existing?.backup
              : d.staff.some((s) => s.id === id))),
      )
      .map(({ id, name }) => ({ value: id, label: name }));
    if (!coordinators.some((o) => o.value === "root")) {
      coordinators.unshift({ value: "root", label: "Root Admin" });
    }
    const active = (id?: string) =>
      coordinators.find((opt) => opt.value === id)?.value;
    const primary = active(source.primary) ?? "root";
    const backup = active(source.backup);
    const fields: Field[] = [];
    if (!member && !route)
      fields.push(nameField(nameLabel, existing ? [] : centralNodes, select));
    if (kind === "person") {
      fields.push(
        { key: "company", label: "บริษัท", optional: true, half: true, max: 160 },
        {
          key: "position",
          label: "ตำแหน่ง",
          optional: true,
          half: true,
          max: 100,
        },
      );
    }
    fields.push(
      {
        key: "topic",
        label: "ช่วยเรื่องอะไรได้",
        optional: !route,
        max: 160,
        placeholder: "บริการ ความเชี่ยวชาญ หรือเรื่องที่ช่วยแนะนำได้",
      },
      {
        key: "place",
        label: "พื้นที่ให้บริการ",
        optional: true,
        half: true,
        max: 80,
      },
      {
        key: "availability",
        label: "ความพร้อมรับการแนะนำ",
        type: "select",
        half: true,
        options: availability,
      },
    );
    if (!route)
      fields.push(
        {
          key: "via",
          label: "รู้จักผ่านใคร",
          optional: true,
          half: true,
          max: 120,
        },
        {
          key: "channel",
          label: "ช่องทางประสานงาน",
          optional: true,
          half: true,
          max: 160,
          hint: "แสดงให้ Root เท่านั้น",
        },
      );
    if (!member && coordinators.length > 1)
      fields.push(
        {
          key: "primary",
          label: "ผู้ดูแลภายใน",
          type: "select",
          half: true,
          options: coordinators,
        },
        {
          key: "backup",
          label: "ผู้รับช่วงสำรอง",
          type: "select",
          half: true,
          optional: true,
          options: coordinators,
          placeholder: "ยังไม่ได้เลือก",
        },
      );
    fields.push(
      {
        key: "source",
        label: "ที่มาของข้อมูล",
        optional: true,
        half: true,
        max: 160,
      },
      dateField("lastContact", "คุยล่าสุด", today),
    );
    if (!route)
      fields.push({
        key: "aliases",
        label: "ชื่ออื่นที่ใช้ค้นหา",
        optional: true,
        max: 300,
        placeholder: "คั่นชื่อด้วยเครื่องหมายจุลภาค",
      });
    fields.push(
      { key: "need", label: "กำลังมองหาอะไร", optional: true, max: 500 },
      {
        key: "note",
        label: "บันทึกสำหรับทีม",
        type: "textarea",
        optional: true,
        max: 5000,
        placeholder: "สรุปเรื่องที่ทีมรับช่วงต่อได้ เว้นข้อมูลส่วนตัว",
      },
    );
    const initialValues: Data = {};
    for (const field of fields) {
      initialValues[field.key] = source[field.key as keyof NetworkNode] ?? "";
    }
    initialValues.availability = source.availability ?? "check";
    initialValues.primary = primary;
    initialValues.backup = backup && primary !== backup ? backup : "";
    edit({
      title: !existing
        ? kind === "organization"
          ? "เพิ่มองค์กร"
          : "เพิ่มบุคคล"
        : existing.central
          ? "แก้ไขข้อมูลกลาง"
          : "เพิ่มข้อมูลกลางของสมาชิก",
      note: [
        "ฐานกลาง C2T",
        existing && nodeTitle(existing),
        route && "ประสานผ่าน " + existing.via + " เท่านั้น",
        member && "ข้อมูลนี้แยกจากบันทึกส่วนตัวของคุณ",
        !member && otherCohort && "เปิดรุ่นต้นทางเพื่อเลือกผู้ดูแลคนใหม่",
        coordinators.length === 1 && "ผู้ดูแลภายในคือ Root Admin",
      ]
        .filter(Boolean)
        .join(" · "),
      sameRecord: existing ? current(existing) : undefined,
      initial: initialValues,
      fields,
      more: initial.note
        ? undefined
        : {
            summary: "ข้อมูลเพิ่มเติมและบันทึก",
            keys: ["source", "lastContact", "aliases", "need", "note"],
          },
      validate: (v) => {
        if (!member && !route && !value(v, "name"))
          return "กรุณาระบุ" + nameLabel;
        if (v.primary === v.backup) return "เลือกผู้รับช่วงคนอื่น หรือเว้นว่างไว้ก่อน";
      },
      review: existing?.central
        ? (v) => {
            const changes = fields.filter(
              (field) => initialValues[field.key] !== v[field.key],
            );
            return (
              <div className="network-review">
                <h3>ข้อมูลกลางที่จะเปลี่ยน</h3>
                {!changes.length && <p>ยังไม่มีข้อมูลที่เปลี่ยนแปลง</p>}
                {changes.map((field) => {
                  const label = (x: unknown) =>
                    field.options?.find((o) => o.value === x)?.label ??
                    (textValue(x) || "ไม่ได้ระบุ");
                  return (
                    <DetailLine
                      key={field.key}
                      name={field.label}
                      value={
                        label(initialValues[field.key]) +
                        " → " +
                        label(v[field.key])
                      }
                    />
                  );
                })}
              </div>
            );
          }
        : undefined,
      submit: "บันทึกเข้าฐานกลาง",
      save: async (v) => {
        const body: NetworkCentralInput = {
          kind,
          ...(existing && versionOf(existing)),
          ...Object.fromEntries(fields.map((f) => [f.key, value(v, f.key)])),
        };
        const saved = await run("network.central", body);
        if (saved) onSaved?.();
        if (saved?.id) select(saved.id);
        return saved;
      },
    });
  }

  function log(node: NetworkNode, text = "", onSaved?: () => void) {
    edit({
      title: "บันทึกการพูดคุย",
      note: "ฐานกลาง C2T · " + nodeTitle(node),
      fields: [
        {
          key: "text",
          label: "คุยอะไรและได้ข้อสรุปอย่างไร",
          type: "textarea",
          max: 2000,
          placeholder: "สรุปเรื่องที่คุย สิ่งที่รับปาก และสิ่งที่ต้องทำต่อ",
        },
        dateField("date", "วันที่พูดคุย", today, false),
      ],
      initial: { text, date: today },
      sameRecord: current(node),
      validate: (v) => (!v.date ? "กรุณาระบุวันที่พูดคุย" : undefined),
      submit: "บันทึก",
      save: async (v) => {
        const saved = await run("network.log", {
          ...versionOf(node),
          text: value(v, "text"),
          date: value(v, "date"),
        } satisfies NetworkCommands["network.log"]);
        if (saved) onSaved?.();
        return saved;
      },
    });
  }

  function contribute(node: NetworkNode) {
    edit({
      title: "ส่งหัวข้อเข้าฐานกลาง",
      note: "เลือกเฉพาะข้อมูลที่ทีมใช้ประสานผ่านคุณได้ ชื่อคู่ค้า บริษัท ดีล และบันทึกส่วนตัวยังอยู่ในสมุดของคุณ",
      fields: [
        {
          key: "topic",
          label: "เรื่องที่ให้ทีมติดต่อผ่านคุณ",
          max: 160,
          hint: "เว้นชื่อบุคคล บริษัท และช่องทางติดต่อของคู่ค้า",
        },
        { key: "place", label: "พื้นที่ให้บริการ", optional: true, max: 80 },
        {
          key: "channel",
          label: "ช่องทางติดต่อคุณเมื่อพ้นหน้าที่",
          max: 160,
          placeholder: "ช่องทางธุรกิจของคุณที่อนุญาตให้ทีมใช้",
        },
      ],
      initial: { topic: node.topic, place: node.place },
      sameRecord: current(node),
      review: (v) => (
        <div className="network-review">
          <h3>ข้อมูลที่จะเก็บในฐานกลาง</h3>
          <DetailLine name="เรื่องที่ช่วยได้" value={value(v, "topic")} />
          <DetailLine name="พื้นที่" value={value(v, "place")} />
          <DetailLine name="ประสานผ่าน" value={session.name} />
          <DetailLine
            name="ติดต่อคุณทาง (เฉพาะ Root)"
            value={value(v, "channel")}
          />
          <p>
            เมื่อยืนยัน คุณยินดีให้ C2T เก็บหัวข้อนี้และขอให้คุณแนะนำต่อได้แม้พ้นหน้าที่
            การหยุดแชร์รายชื่อส่วนตัวจะไม่ลบหัวข้อนี้
          </p>
        </div>
      ),
      submit: "ยืนยันให้ทีมใช้ต่อ",
      save: (v) =>
        run("network.contribute", {
          ...versionOf(node),
          topic: value(v, "topic"),
          place: value(v, "place"),
          channel: value(v, "channel"),
          confirm: true,
        } satisfies NetworkCommands["network.contribute"]),
    });
  }

  function link(node: NetworkNode, existing?: NetworkLink) {
    const targets = centralNodes.filter((n) => n.id !== node.id);
    const initial = {
      target: existing?.target ?? "",
      label: existing?.label ?? "",
      level: existing?.level ?? "",
      start: existing?.start ?? "",
      end: existing?.end ?? "",
      source: existing?.source ?? "",
      detail: existing?.detail ?? "",
    };
    const sentence = (v: Data) => {
      const target = byId(targets, value(v, "target"));
      return [
        nodeTitle(node),
        value(v, "label") || "ความสัมพันธ์",
        target ? nodeTitle(target) : "เลือกปลายทาง",
      ].join(" → ");
    };
    edit({
      title: existing ? "แก้ไขความสัมพันธ์" : "เชื่อมความสัมพันธ์",
      note: "ฐานกลาง C2T · ต้นทาง " + nodeTitle(node),
      initial,
      fields: [
        {
          key: "target",
          label: "เชื่อมกับ",
          render: (v, set) => (
            <Select
              label="เชื่อมกับ"
              required
              searchable
              placeholder="ค้นหาบุคคลหรือองค์กร"
              nothingFoundMessage="ไม่พบรายชื่อในฐานกลาง"
              data={targets.map((n) => ({ value: n.id, label: describe(n) }))}
              value={value(v, "target") || null}
              onChange={(id) => set("target", id ?? "")}
              comboboxProps={{ withinPortal: false }}
            />
          ),
        },
        {
          key: "label",
          label: "ความสัมพันธ์",
          placeholder: "เช่น เป็นเจ้าของ ทำงานที่ หรือเคยแนะนำ",
          max: 60,
        },
        {
          key: "preview",
          label: "ทิศทาง",
          optional: true,
          render: (v) => (
            <div className="network-preview" aria-live="polite">
              {sentence(v)}
            </div>
          ),
        },
        {
          key: "level",
          label: "ระดับความสัมพันธ์",
          type: "select",
          optional: true,
          half: true,
          options: ["เคยพบ", "ติดต่อได้โดยตรง", "เคยร่วมงาน", "สนิท"].map((s) => ({
            value: s,
            label: s,
          })),
        },
        { key: "source", label: "ที่มา", optional: true, max: 160, half: true },
        dateField("start", "วันที่เริ่ม", today),
        dateField("end", "วันที่สิ้นสุด", today),
        {
          key: "detail",
          label: "รายละเอียด",
          optional: true,
          type: "textarea",
          max: 500,
          hint: "ถ้าเปลี่ยนตำแหน่งหรือย้ายบริษัท ให้ใส่วันสิ้นสุดเพื่อเก็บประวัติเดิม แล้วเพิ่มความสัมพันธ์ใหม่",
        },
      ],
      sameRecord: current(node),
      validate: (v) => {
        if (!v.target) return "เลือกปลายทางที่ต้องการเชื่อม";
        if (v.end && v.start && value(v, "end") < value(v, "start"))
          return "วันสิ้นสุดต้องไม่อยู่ก่อนวันเริ่ม";
      },
      review: (v) => (
        <div className="network-review">
          {existing && <DetailLine name="เดิม" value={sentence(initial)} />}
          <DetailLine name="ความสัมพันธ์" value={sentence(v)} />
          {v.level ? (
            <DetailLine name="ระดับ" value={value(v, "level")} />
          ) : null}
          {v.start ? (
            <DetailLine name="เริ่ม" value={fullDate(value(v, "start"))} />
          ) : null}
          {v.end ? (
            <DetailLine name="สิ้นสุด" value={fullDate(value(v, "end"))} />
          ) : null}
          {v.source ? (
            <DetailLine name="ที่มา" value={value(v, "source")} />
          ) : null}
          {v.detail ? (
            <DetailLine name="รายละเอียด" value={value(v, "detail")} />
          ) : null}
          <p>
            {v.end
              ? "เก็บเป็นประวัติความสัมพันธ์ในอดีต"
              : "ทีมภายในที่มีสิทธิ์เห็นทั้งสองฝ่ายจะเห็นความสัมพันธ์นี้"}
          </p>
        </div>
      ),
      submit: "บันทึกความสัมพันธ์",
      save: (v) =>
        run("network.link", {
          ...versionOf(node),
          link: {
            ...(existing?.id ? { id: existing.id } : {}),
            target: value(v, "target"),
            label: value(v, "label"),
            level: value(v, "level"),
            source: value(v, "source"),
            detail: value(v, "detail"),
            start: value(v, "start"),
            end: value(v, "end"),
          },
        } satisfies NetworkCommands["network.link"]),
    });
  }
  return { central, log, contribute, link };
}
