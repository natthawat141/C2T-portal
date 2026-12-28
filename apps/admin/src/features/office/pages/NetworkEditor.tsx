import { MultiSelect, Select, TextInput } from "@mantine/core";
import { Plus, X } from "lucide-react";
import type {
  NetworkLink,
  NetworkNode,
  NetworkRequest,
} from "@c2t/types/office";
import { AdminDate } from "@/components/ui/AdminDate";
import { Button, IconButton } from "../components/Controls";
import {
  byId,
  Office,
  dateInput,
  textValue,
  useOffice,
  type Field,
  type Option,
} from "../lib/context";
import { useNetworkRecordEditor } from "./NetworkRecordEditor";
import "./network-editor.css";

const introHint = "เว้นชื่อคู่ค้า ข้อมูลติดต่อ และรายละเอียดดีล";
const asLinks = (value: unknown): NetworkLink[] =>
  Array.isArray(value) ? value : [];

function relationFields(
  options: Option[],
  value: NetworkLink[],
  change: (links: NetworkLink[]) => void,
) {
  const rows = value.length ? value : [{ target: "", label: "" }];
  return (
    <div className="network-links">
      {rows.map((row, i) => {
        const update = (part: Partial<NetworkLink>) =>
          change(
            rows.map((item, j) => (i === j ? { ...item, ...part } : item)),
          );
        return (
          <div className="network-link" key={i}>
            <Select
              label="เชื่อมกับ"
              placeholder="ค้นรายชื่อ"
              searchable
              clearable
              data={options.filter(
                (o) =>
                  o.value === row.target ||
                  !rows.some((r) => r.target === o.value),
              )}
              value={row.target || null}
              onChange={(target) => update({ target: target ?? "" })}
              comboboxProps={{ withinPortal: false }}
            />
            <TextInput
              label="ความสัมพันธ์"
              placeholder="เช่น เคยร่วมงาน"
              maxLength={60}
              value={row.label}
              onChange={(event) => update({ label: event.currentTarget.value })}
            />
            <IconButton
              title={"เอาความสัมพันธ์ที่ " + (i + 1) + " ออก"}
              icon={X}
              disabled={!row.target && !row.label && rows.length === 1}
              onClick={() => change(rows.filter((_, j) => i !== j))}
            />
          </div>
        );
      })}
      {rows.length < Math.min(options.length, 20) && (
        <Button
          icon={Plus}
          kind="quiet"
          disabled={rows.some((r) => !r.target || !r.label.trim())}
          onClick={() => change([...rows, { target: "", label: "" }])}
        >
          เพิ่มความสัมพันธ์
        </Button>
      )}
    </div>
  );
}

export function useNetworkEditor(select: (id: string) => void) {
  const { d, q, run, edit } = useOffice();
  const central = useNetworkRecordEditor(select);
  function profile(node?: NetworkNode) {
    const member = node?.kind === "member";
    // A member may also have an institutional record. A personal edit must
    // never copy its notes, links or revision into this user's notebook.
    const personal = (item?: NetworkNode) =>
      item?.kind === "member" && item.central
        ? (item.personal ?? {
            version: 0,
            topic: "",
            place: "",
            note: "",
            links: [],
            lastContact: "",
          })
        : item;
    const current = personal(node);
    const targets = (d.network?.nodes ?? [])
      .filter(
        (n) =>
          n.id !== node?.id && (n.kind === "member" || n.kind === "contact"),
      )
      .map((n) => ({
        value: n.id,
        label: [n.name, n.company, n.topic].filter(Boolean).join(" · "),
      }));
    const deals = member
      ? []
      : d.deals
          .filter((deal) => deal.contactAllowed && !deal.paused)
          .map((deal) => ({
            value: deal.id,
            label: [deal.name, deal.topic].filter(Boolean).join(" · "),
          }));
    const related: Field[] = [];
    if (targets.length)
      related.push({
        key: "links",
        label: "ความสัมพันธ์",
        optional: true,
        render: (v, set) =>
          relationFields(targets, asLinks(v.links), (links) =>
            set("links", links),
          ),
      });
    const fields: Field[] = [];
    if (!member) fields.push({ key: "name", label: "ชื่อบุคคลหรือบริษัท", max: 120 });
    fields.push(
      {
        key: "topic",
        label: "งานและความเชี่ยวชาญ",
        placeholder: "เช่น นำเข้าอาหารแห้ง",
        max: 100,
        optional: true,
      },
      {
        key: "place",
        label: "พื้นที่",
        optional: true,
        half: true,
        max: 80,
        placeholder: "เมืองหรือประเทศ",
      },
      {
        key: "lastContact",
        label: "คุยล่าสุด",
        optional: true,
        half: true,
        render: (v, set) => (
          <AdminDate
            label="คุยล่าสุด"
            value={textValue(v.lastContact)}
            max={dateInput(d.now).slice(0, 10)}
            onChange={(value) => set("lastContact", value)}
          />
        ),
      },
      {
        key: "note",
        label: "บันทึกส่วนตัว",
        type: "textarea",
        optional: true,
        max: 5000,
        placeholder: "เช่น รู้จักผ่านใคร หรือเคยร่วมงานกันที่ไหน",
      },
    );
    if (!member)
      fields.push({
        key: "shared",
        label: "ให้ทีมค้นเจอหัวข้อนี้",
        type: "check",
        optional: true,
        hint: node?.shared
          ? "เมื่อหยุดแชร์ หรือเปลี่ยนชื่อ บริษัท หัวข้อ หรือพื้นที่ คำขอเดิมจะหายจากหน้าของทั้งสองฝ่าย"
          : "ทีมเห็นเฉพาะหัวข้อ พื้นที่ และผู้ประสาน เว้นชื่อและข้อมูลติดต่อในสองช่องนี้",
      });
    const suggested = node ? undefined : deals.find((r) => r.value === q.event);
    if (deals.length)
      (suggested ? fields : related).push({
        key: "deals",
        label: "ดีลที่เกี่ยวข้อง",
        optional: true,
        render: (v, set) => (
          <MultiSelect
            label={suggested ? "เชื่อมกับดีล" : "ดีลที่เกี่ยวข้อง"}
            description="เฉพาะดีลที่คุณมีสิทธิ์ติดต่อ"
            searchable
            data={deals}
            maxValues={20}
            value={Array.isArray(v.deals) ? v.deals : []}
            onChange={(value) => set("deals", value)}
            comboboxProps={{ withinPortal: false, position: "top" }}
          />
        ),
      });
    if (!member)
      fields.push(
        { key: "company", label: "บริษัท", optional: true, half: true, max: 160 },
        {
          key: "position",
          label: "ตำแหน่ง",
          optional: true,
          half: true,
          max: 100,
        },
        {
          key: "channel",
          label: "ช่องทางติดต่อส่วนตัว",
          hint: "เห็นเฉพาะคุณ",
          optional: true,
          max: 160,
        },
      );
    edit({
      title: member
        ? "บันทึกเกี่ยวกับ " + node.name
        : node
          ? "แก้ไขรายชื่อ"
          : "เพิ่มรายชื่อ",
      note: (
        <Office.Consumer>
          {(context) => {
            if (
              node &&
              personal(byId(context?.d.network?.nodes ?? [], node.id))
                ?.version !== current?.version
            )
              return (
                <p role="alert" className="error">
                  มีการเปลี่ยนแปลงรายการนี้ ร่างยังอยู่
                  คัดลอกข้อความที่ต้องการเก็บก่อนปิดแล้วเปิดรายการล่าสุด
                </p>
              );
            return member
              ? "บันทึกส่วนตัวของคุณ · ชื่อและบริษัทมาจากทะเบียนสมาชิก"
              : "สมุดส่วนตัว · เพิ่มเฉพาะคนรู้จักของคุณ ไม่คัดลอกข้อมูลสมาชิกจากดีล";
          }}
        </Office.Consumer>
      ),
      fields: [...fields, ...related],
      more: related.length
        ? {
            summary:
              targets.length && deals.length && !suggested
                ? "ความสัมพันธ์และดีล"
                : targets.length
                  ? "ความสัมพันธ์"
                  : "ดีลที่เกี่ยวข้อง",
            keys: related.map((f) => f.key),
          }
        : undefined,
      initial: {
        ...(member
          ? {}
          : {
              name: node?.name ?? "",
              company: node?.company ?? "",
              position: node?.position ?? "",
              channel: node?.channel ?? "",
              shared: !!node?.shared,
              deals: node?.deals ?? (suggested ? [suggested.value] : []),
            }),
        topic: current?.topic ?? "",
        place: current?.place ?? "",
        lastContact: current?.lastContact ?? "",
        note: current?.note ?? "",
        links: current?.links ?? [],
      },
      sameRecord: (data) =>
        !node ||
        personal(byId(data.network?.nodes ?? [], node.id))?.version ===
          current?.version,
      validate: (v) => {
        if (v.shared && !textValue(v.topic).trim())
          return "ใส่หัวข้อในงานและความเชี่ยวชาญก่อนแชร์ให้ทีมค้นหา";
        if (asLinks(v.links).some((r) => !!r.target !== !!r.label.trim()))
          return "กรุณาเลือกชื่อและระบุความสัมพันธ์ให้ครบ หรือเอาแถวนั้นออก";
      },
      submit: "บันทึก",
      save: async (values) => {
        const result = await run("network.save", {
          ...values,
          ...(node ? { id: node.id, version: current?.version } : {}),
          links: asLinks(values.links).filter((row) => row.target),
        });
        if (result?.id) select(result.id);
        return result;
      },
    });
  }
  function request(node: NetworkNode) {
    edit({
      title: "ขอให้ " + node.owner + (node.via ? " ช่วยประสาน" : " ช่วยแนะนำ"),
      note: [
        node.topic || node.name,
        node.place,
        node.via && "ผ่าน " + node.via + (node.former ? " (อดีต BD)" : ""),
        node.central && "ส่งคำขอภายในทีมเท่านั้น",
      ]
        .filter(Boolean)
        .join(" · "),
      fields: [
        {
          key: "message",
          label: "เรื่องที่ต้องการให้ช่วย",
          type: "textarea",
          max: 300,
          hint: introHint,
        },
      ],
      sameRecord: (data) =>
        byId(data.network?.nodes ?? [], node.id)?.version === node.version,
      submit: "ส่งคำขอ",
      save: (v) =>
        run("network.request", {
          id: node.id,
          version: node.version,
          message: v.message,
        }),
    });
  }
  function reply(r: NetworkRequest, status: "accepted" | "declined") {
    edit({
      title: status === "accepted" ? "ช่วยประสานให้ " + r.other : "แจ้งว่าไม่สะดวก",
      note: r.message,
      fields: [
        {
          key: "reply",
          label: "ข้อความถึงผู้ขอ",
          type: "textarea",
          optional: true,
          max: 300,
          hint: introHint,
        },
      ],
      sameRecord: (data) =>
        byId(data.network?.requests ?? [], r.id)?.status === "pending",
      submit: "ยืนยัน",
      save: (v) => run("network.reply", { id: r.id, status, reply: v.reply }),
    });
  }
  return { profile, request, reply, ...central };
}
