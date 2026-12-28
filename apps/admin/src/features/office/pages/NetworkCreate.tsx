import { useState } from "react";
import {
  Anchor,
  FileButton,
  Textarea,
  Table,
  UnstyledButton,
} from "@mantine/core";
import {
  ArrowRight,
  Building2,
  FileSpreadsheet,
  Link2,
  NotebookPen,
  UserPlus,
} from "lucide-react";
import { parseNetworkCapture } from "@c2t/types/network-capture";
import type { NetworkNode, NetworkCentralInput } from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { Button } from "../components/Controls";
import { dateInput, saveFile, textValue, useOffice } from "../lib/context";
import { cells } from "../lib/roster";
import { useNetworkEditor } from "./NetworkEditor";
import {
  combine,
  nodeLabel,
  nodeTitle,
  type NetworkViewProps,
} from "../lib/network-labels";

const headings = ["ชื่อ", "บริษัท", "ตำแหน่ง", "ช่วยเรื่อง", "พื้นที่", "ชื่อเรียกอื่น"];
const normalize = (s?: string) =>
  s?.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ") ?? "";
function imported(values: Record<string, unknown>, nodes: NetworkNode[]) {
  const lines = textValue(values.content)
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r?\n/);
  const rows: NetworkCentralInput[] = [];
  const key = (name?: string, company?: string) =>
    JSON.stringify([normalize(name), normalize(company)]);
  const seen = new Set(
    nodes
      .filter((n) => n.central || n.kind === "member")
      .map((n) => key(n.name, n.company)),
  );
  const errors: string[] = [];
  const companyOnly = values.kind === "organization";
  for (const [idx, line] of lines.entries()) {
    if (!line.trim()) continue;
    const parts = cells(line);
    if (idx === 0 && parts[0] === headings[0] && parts[1] === headings[1])
      continue;
    const [
      name,
      company = "",
      position = "",
      topic = "",
      place = "",
      aliases = "",
    ] = parts;
    const msg = (s: string) => errors.push("แถว " + (idx + 1) + " " + s);
    if (!name || parts.length > 6) {
      msg("ตรวจชื่อและจำนวนคอลัมน์");
      continue;
    }
    if (companyOnly && (company || position)) {
      msg("กรอกชื่อองค์กรในช่องชื่อ เว้นช่องบริษัทและตำแหน่ง");
      continue;
    }
    if (parts.some((v, i) => v.length > [120, 160, 100, 160, 80, 300][i])) {
      msg("ข้อมูลยาวเกินกำหนด");
      continue;
    }
    if (seen.has(key(name, company))) {
      msg("ชื่อและบริษัทซ้ำ กรุณาตรวจ " + name);
      continue;
    }
    seen.add(key(name, company));
    rows.push({
      name,
      kind: companyOnly ? "organization" : "person",
      company,
      position,
      topic,
      place,
      aliases,
      source: textValue(values.source).trim(),
      availability: "check",
    });
  }
  if (rows.length > 50) errors.push("นำเข้าได้ไม่เกิน 50 รายการต่อครั้ง");
  if (!rows.length && !errors.length) errors.push("ใส่ข้อมูลอย่างน้อยหนึ่งแถว");
  return { rows, errors };
}
function useNetworkImport({ data, select }: NetworkViewProps) {
  const { edit, run, go } = useOffice();
  return () =>
    edit({
      title: "นำเข้าฐานกลาง C2T",
      note: "ตรวจสิทธิ์ใช้ข้อมูลก่อนนำเข้า รายการใหม่จะรอตรวจสอบและยังรับคำขอแนะนำไม่ได้",
      size: 760,
      initial: { kind: "person", source: "", content: "" },
      fields: [
        {
          key: "kind",
          label: "ประเภท",
          type: "select",
          options: [
            { value: "person", label: "บุคคล" },
            { value: "organization", label: "องค์กร" },
          ],
          half: true,
        },
        {
          key: "source",
          label: "แหล่งข้อมูล",
          placeholder: "เช่น ทะเบียน C2M รุ่น 4",
          max: 160,
          half: true,
        },
        {
          key: "content",
          label: "ตาราง",
          render: (v, set) => (
            <>
              <div className="section-head">
                <FileButton
                  accept=".csv,.tsv,.txt"
                  onChange={async (file) => {
                    if (file)
                      try {
                        if (file.size > 300000) {
                          set("error", "ไฟล์ใหญ่เกิน 300 KB");
                          return;
                        }
                        set("content", await file.text());
                        set("error", "");
                      } catch {
                        set("error", "อ่านไฟล์ไม่สำเร็จ ลองวางข้อมูลลงในช่อง");
                      }
                  }}
                >
                  {(props) => (
                    <Button {...props} icon={FileSpreadsheet}>
                      เลือกไฟล์ CSV
                    </Button>
                  )}
                </FileButton>
                <Anchor
                  component="button"
                  type="button"
                  onClick={() => saveFile("C2T-network", [headings])}
                >
                  ดาวน์โหลดแม่แบบ
                </Anchor>
              </div>
              <Textarea
                mt="sm"
                label="วางตารางจาก Excel หรือ CSV"
                description={headings.join(" · ") + " (ไม่เกิน 50 แถว)"}
                minRows={7}
                autosize
                maxRows={12}
                maxLength={70000}
                value={textValue(v.content)}
                onChange={(e) => {
                  set("content", e.currentTarget.value);
                  set("error", "");
                }}
                error={textValue(v.error) || undefined}
              />
            </>
          ),
        },
        {
          key: "confirm",
          label: "ยืนยันว่าบริษัทนำข้อมูลชุดนี้มาใช้ในเครือข่ายได้",
          type: "check",
        },
      ],
      validate: (v) =>
        textValue(v.error) ||
        imported(v, data.nodes).errors.slice(0, 4).join(" · ") ||
        undefined,
      review: (v) => {
        const { rows } = imported(v, data.nodes);
        return (
          <>
            <h3>
              ตรวจ {rows.length} รายการ · {textValue(v.source)}
            </h3>
            <Table.ScrollContainer minWidth={520}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    {headings.map((h) => (
                      <Table.Th key={h}>{h}</Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {rows.map((r, i) => (
                    <Table.Tr key={i}>
                      {[
                        r.name,
                        r.company,
                        r.position,
                        r.topic,
                        r.place,
                        r.aliases,
                      ].map((value, j) => (
                        <Table.Td key={j}>{value || "—"}</Table.Td>
                      ))}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </>
        );
      },
      submit: "ยืนยันนำเข้า",
      save: async (v) => {
        const { rows, errors } = imported(v, data.nodes);
        if (errors.length) throw Error(errors[0]);
        const result = await run("network.import", {
          rows,
          confirm: v.confirm === true,
        });
        if (result) {
          if (rows.length === 1 && result.id) select(result.id);
          else go({ view: "network", tab: "directory", kind: "check" });
        }
        return result;
      },
    });
}

export function NetworkCreate({ data, select }: NetworkViewProps) {
  const { can, d } = useOffice();
  const { central, profile, link, log } = useNetworkEditor(select);
  const openImport = useNetworkImport({ data, select });
  const [text, write] = useState("");
  const [existing, setExisting] = useState("");
  const [preview, show] = useState(false);
  const clearDraft = () => {
    write("");
    show(false);
    setExisting("");
  };
  const draft = parseNetworkCapture(text);
  const targets = data.nodes.filter((n) => n.central);
  const chosen = targets.find((n) => n.id === existing);
  const adding = can("network.central");
  const choices = targets.map((n) => ({
    value: n.id,
    label: combine(nodeTitle(n), n.company, nodeLabel(n)),
  }));
  const suggested = data.nodes.filter(
    (n) =>
      (n.central || n.kind === "member") &&
      draft.person &&
      n.name?.includes(draft.person),
  );
  const initial = {
    name: draft.person,
    company: draft.company,
    position: draft.role,
    topic: draft.service,
    need: draft.need,
    place: draft.place,
    lastContact: dateInput(d.now).slice(0, 10),
    note: text.trim(),
    source: "บันทึกการพูดคุย",
  };
  const options = [
    ...(adding
      ? [
          { name: "เพิ่มบุคคล", icon: UserPlus, onClick: () => central("person") },
          {
            name: "เพิ่มองค์กร",
            icon: Building2,
            onClick: () => central("organization"),
          },
        ]
      : []),
    ...(can("network.save")
      ? [{ name: "เพิ่มรายชื่อส่วนตัว", icon: NotebookPen, onClick: () => profile() }]
      : []),
    ...(can("network.import")
      ? [{ name: "นำเข้าข้อมูล", icon: FileSpreadsheet, onClick: openImport }]
      : []),
  ];
  return (
    <section className="scroll-page n-create">
      <div className="n-create-body">
        {options.length > 0 && (
          <>
            <h2>เพิ่มข้อมูล</h2>
            <div className="n-create-options">
              {options.map(({ name, icon: Icon, onClick }) => (
                <UnstyledButton key={name} onClick={onClick}>
                  <Icon size={17} />
                  {name}
                  <ArrowRight size={15} />
                </UnstyledButton>
              ))}
            </div>
          </>
        )}
        {can("network.log") && (
          <div className="n-quick">
            <h2>บันทึกการพูดคุย</h2>
            {choices.length > 0 && (
              <div className="n-pick">
                <AdminSelect
                  searchable
                  label="บุคคลหรือองค์กรในฐานกลาง"
                  value={chosen?.id ?? ""}
                  data={[
                    { value: "", label: adding ? "รายใหม่" : "เลือกจากรายชื่อ" },
                    ...choices,
                  ]}
                  onChange={(v) => {
                    setExisting(v);
                    show(false);
                  }}
                />
                {can("network.link") && chosen && (
                  <Button icon={Link2} onClick={() => link(chosen)}>
                    เชื่อมความสัมพันธ์
                  </Button>
                )}
              </div>
            )}
            {!adding && !choices.length ? (
              <p className="muted">
                ยังไม่มีข้อมูลกลางในรุ่นนี้ ให้ Root เพิ่มบุคคลหรือองค์กรก่อนบันทึกการพูดคุย
              </p>
            ) : (
              <>
                <Textarea
                  label="คุยอะไรไว้บ้าง"
                  placeholder="พิมพ์ชื่อ บริษัท เรื่องที่ช่วยได้ หรือสิ่งที่กำลังมองหา"
                  autosize
                  minRows={4}
                  maxRows={10}
                  value={text}
                  maxLength={2000}
                  onChange={(e) => {
                    write(e.currentTarget.value);
                    show(false);
                  }}
                />
                <div className="n-capture-footer">
                  <small>เตรียมร่างในเครื่อง · ตรวจข้อมูลก่อนบันทึกเข้าฐานกลาง</small>
                  <Button
                    kind="primary"
                    disabled={!text.trim() || (!adding && !chosen)}
                    onClick={() =>
                      chosen ? log(chosen, text.trim(), clearDraft) : show(true)
                    }
                  >
                    {chosen ? "ตรวจบันทึก" : "แยกข้อมูลเป็นร่าง"}
                  </Button>
                </div>
                {preview && !chosen && (
                  <div className="n-capture-review">
                    <h3>ตรวจข้อมูลที่พบ</h3>
                    <dl>
                      {[
                        ["บุคคล", draft.person],
                        ["องค์กร", draft.company],
                        ["ตำแหน่ง", draft.role],
                        ["ช่วยเรื่อง", draft.service],
                        ["กำลังมองหา", draft.need],
                        ["พื้นที่", draft.place],
                        ["ความเกี่ยวข้องที่ควรตรวจ", draft.relation],
                      ]
                        .filter(([, v]) => v)
                        .map(([key, v]) => (
                          <div key={key}>
                            <dt>{key}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                    </dl>
                    {draft.relation && (
                      <p>เชื่อมกับรายชื่อที่ถูกต้องได้หลังตรวจและบันทึกแล้ว</p>
                    )}
                    {suggested.length > 0 && (
                      <div className="n-suggestions">
                        อาจมีรายชื่อนี้แล้ว{" "}
                        {suggested.slice(0, 4).map((n) => (
                          <Anchor
                            component="button"
                            key={n.id}
                            onClick={() =>
                              n.central ? setExisting(n.id) : select(n.id)
                            }
                          >
                            {combine(n.name, n.company)}
                          </Anchor>
                        ))}
                      </div>
                    )}
                    <div className="inline-actions">
                      <Button
                        kind="primary"
                        onClick={() =>
                          central("person", initial, undefined, clearDraft)
                        }
                      >
                        แก้ร่างบุคคล
                      </Button>
                      <Button
                        onClick={() =>
                          central(
                            "organization",
                            {
                              ...initial,
                              name: draft.company,
                              company: "",
                              position: "",
                            },
                            undefined,
                            clearDraft,
                          )
                        }
                      >
                        แก้ร่างองค์กร
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        {can("network.save") && !adding && (
          <p className="muted">
            บันทึกรายชื่อไว้ส่วนตัวก่อน แล้วเลือกรายการที่ต้องการให้ทีมขอแนะนำผ่านคุณ
          </p>
        )}
      </div>
    </section>
  );
}
