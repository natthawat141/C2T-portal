import { Anchor, Autocomplete, Select, TextInput } from "@mantine/core";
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
            data-autofocus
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
    if (!route) {
      // Suggestions come from central records only. Picking a name does not
      // create a relationship or grant access to the other record.
      const names = Array.from(
        new Set(
          centralNodes.flatMap((node) =>
            node.central && node.id !== existing?.id && node.name
              ? [node.name]
              : [],
          ),
        ),
      );
      fields.push({
        key: "via",
        label: "รู้จักผ่านใคร",
        optional: true,
        half: true,
        render: (v, set) => (
          <Autocomplete
            label="รู้จักผ่านใคร"
            placeholder="พิมพ์ชื่อหรือเลือกจากรายชื่อ"
            autoComplete="off"
            maxLength={120}
            limit={5}
            data={value(v, "via") ? names : []}
            value={textValue(v.via)}
            onChange={(name) => set("via", name)}
            comboboxProps={{ withinPortal: false }}
          />
        ),
      });
    }
    fields.push({
      key: "source",
      label: "ที่มา",
      optional: true,
      half: !route,
      max: 160,
      placeholder: "เช่น งานพบปะ C2M รุ่น 4",
    });
    const details: Field[] = [];
    const topic: Field = {
      key: "topic",
      label: route ? "หัวข้อที่ฝากแนะนำ" : "งานและความเชี่ยวชาญ",
      optional: !route,
      max: 160,
      placeholder: route ? undefined : "เช่น รับสร้างบ้าน ออกแบบภายใน",
    };
    if (route) fields.unshift(topic);
    else details.push(topic);
    details.push({
      key: "place",
      label: "พื้นที่",
      optional: true,
      half: !route,
      max: 80,
    });
    if (!route)
      details.push({
        key: "aliases",
        label: "ชื่ออื่นที่ใช้ค้นหา",
        optional: true,
        half: true,
        max: 300,
        placeholder: "คั่นชื่อด้วยเครื่องหมายจุลภาค",
      });
    if (!route)
      details.push({
        key: "channel",
        label: "ช่องทางประสานงาน",
        optional: true,
        max: 160,
        hint: "เฉพาะ Root เห็นช่องทางนี้",
      });
    details.push(
      {
        key: "availability",
        label: "ความพร้อมรับการแนะนำ",
        type: "select",
        half: true,
        options: availability,
      },
      dateField("lastContact", "คุยล่าสุด", today),
    );
    if (!member && coordinators.length > 1)
      details.push(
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
    fields.push(...details);
    const initialValues: Data = {};
    for (const field of fields) {
      initialValues[field.key] = source[field.key as keyof NetworkNode] ?? "";
    }
    initialValues.availability = source.availability ?? "check";
    initialValues.primary = primary;
    initialValues.backup = backup && primary !== backup ? backup : "";
    const changes = (v: Data) =>
      fields.filter(({ key }) =>
        existing?.central
          ? value(v, key) !== value(initialValues, key)
          : !!value(v, key),
      );
    edit({
      title: !existing
        ? kind === "organization"
          ? "เพิ่มองค์กร"
          : "เพิ่มบุคคล"
        : existing.central
          ? "แก้ไขข้อมูลกลาง"
          : "เพิ่มข้อมูลกลางของสมาชิก",
      note: [
        existing
          ? "ฐานกลาง C2T"
          : "ใส่ชื่อเพื่อบันทึกในฐานกลาง C2T แล้วเติมข้อมูลอื่นภายหลังได้",
        existing && nodeTitle(existing),
        route && "ประสานผ่าน " + existing.via + " เท่านั้น",
        member && "ข้อมูลนี้แยกจากบันทึกส่วนตัวของคุณ",
        !member && otherCohort && "เปิดรุ่นต้นทางเพื่อเลือกผู้ดูแลคนใหม่",
      ]
        .filter(Boolean)
        .join(" · "),
      sameRecord: existing ? current(existing) : undefined,
      initial: initialValues,
      fields,
      more: {
        summary: "รายละเอียดเพิ่มเติม",
        keys: details.map((field) => field.key),
      },
      validate: (v) => {
        if (!member && !route && !value(v, "name"))
          return "กรุณาระบุ" + nameLabel;
        if (v.primary === v.backup) return "เลือกผู้รับช่วงคนอื่น หรือเว้นว่างไว้ก่อน";
      },
      review: existing?.central
        ? (v) => {
            const modified = changes(v);
            return (
              <div className="network-review">
                <h3>ข้อมูลกลางที่จะเปลี่ยน</h3>
                {!modified.length && <p>ยังไม่มีข้อมูลที่เปลี่ยนแปลง</p>}
                {modified.map((field) => {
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
          ...Object.fromEntries(
            changes(v).map((f) => [f.key, value(v, f.key)]),
          ),
        };
        const saved = await run("network.central", body);
        if (saved?.id) select(saved.id);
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
  return { central, contribute, link };
}
