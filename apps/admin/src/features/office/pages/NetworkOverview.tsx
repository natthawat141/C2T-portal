import { useState } from "react";
import { Anchor, SegmentedControl } from "@mantine/core";
import type { NetworkNode } from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { Button, Empty, Name, SearchBox } from "../components/Controls";
import { List, type Col } from "../components/List";
import { NetworkGraph } from "../components/NetworkGraph";
import { fullDate, useOffice } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";

import {
  combine,
  nodeTitle,
  nodeLabel,
  availabilityLabel,
  nodeType,
  type NetworkViewProps,
} from "../lib/network-labels";
function Archive({ data, select }: NetworkViewProps) {
  const { run, busy } = useOffice();
  const [phrase, set] = useState("");
  const rows = (data.archived ?? []).filter((n) =>
    combine(n.name, n.company)
      .toLowerCase()
      .includes(phrase.trim().toLowerCase()),
  );
  return (
    <section className="scroll-page n-archive">
      <SearchBox value={phrase} onChange={set} placeholder="ค้นรายชื่อในคลัง" />
      {rows.map(({ id, version, name, company }) => (
        <article className="network-archived" key={id}>
          <div>
            <strong>{name}</strong>
            <p>{company}</p>
            <small>คืนเป็นรายชื่อส่วนตัว</small>
          </div>
          <Button
            disabled={busy}
            onClick={async () => {
              if (await run("network.restore", { id, version })) select(id);
            }}
          >
            คืนรายชื่อ
          </Button>
        </article>
      ))}
      {!rows.length && <Empty title="ไม่พบรายชื่อในคลัง" />}
    </section>
  );
}

function Connections({
  nodes,
  select,
}: {
  nodes: NetworkNode[];
  select: (id: string) => void;
}) {
  const { can } = useOffice();
  const [focus, change] = useState("");
  const { link } = useNetworkEditor(select);
  const selected = nodes.find((n) => n.id === focus);
  const names = new Map(nodes.map((x) => [x.id, nodeTitle(x)]));
  const edges = nodes.flatMap((n) =>
    (n.links ?? [])
      .filter((l) => names.has(l.target))
      .map((l, i) => ({ id: l.id ?? n.id + "/" + i, n, l })),
  );
  return (
    <>
      <div className="n-focus">
        <AdminSelect
          searchable
          aria-label="จุดเริ่มต้นของกราฟ"
          placeholder="เลือกคน บริษัท หรือหัวข้อเพื่อดูกราฟ"
          data={nodes.map((n) => ({
            value: n.id,
            label: combine(nodeTitle(n), n.company, nodeLabel(n)),
          }))}
          value={selected?.id ?? ""}
          onChange={change}
        />
        {selected && <Button onClick={() => change("")}>ดูทุกความสัมพันธ์</Button>}
      </div>
      {selected ? (
        <section className="scroll-page n-focus-graph">
          <Anchor component="button" onClick={() => select(selected.id)}>
            เปิดรายละเอียด {nodeTitle(selected)}
          </Anchor>
          <NetworkGraph
            key={selected.id}
            node={selected}
            select={(id) => (names.has(id) ? change(id) : select(id))}
            mode="graph"
          />
        </section>
      ) : (
        <List
          rows={edges}
          tableId="connections"
          noSave
          privateSearch
          matchWords
          placeholder="ค้นความสัมพันธ์"
          empty="ยังไม่มีความสัมพันธ์ที่บันทึกไว้"
          onOpen={(row) => change(row.n.id)}
          columns={[
            {
              id: "who",
              name: "ต้นทาง",
              value: (r) => nodeTitle(r.n),
              cell: (r) => nodeTitle(r.n),
            },
            {
              id: "role",
              name: "ความสัมพันธ์",
              value: (r) => r.l.label,
              cell: (r) => r.l.label,
            },
            {
              id: "company",
              name: "ปลายทาง",
              value: (r) => names.get(r.l.target) ?? "",
              cell: (r) => names.get(r.l.target),
            },
            {
              id: "status",
              name: "สถานะ",
              value: (r) => r.l.end ?? "",
              cell: (r) => (r.l.end ? "ถึง " + fullDate(r.l.end) : "ปัจจุบัน"),
            },
            {
              id: "actions",
              name: "",
              width: 96,
              right: true,
              cell: (r) =>
                r.l.id &&
                !(r.n.kind === "route" && r.n.links?.[0]?.id === r.l.id) &&
                can("network.link") ? (
                  <Button
                    kind="quiet"
                    onClick={(e) => {
                      e.stopPropagation();
                      link(r.n, r.l);
                    }}
                  >
                    แก้ไข
                  </Button>
                ) : (
                  <Button
                    kind="quiet"
                    onClick={(e) => {
                      e.stopPropagation();
                      change(r.n.id);
                    }}
                  >
                    ดูกราฟ
                  </Button>
                ),
            },
          ]}
        />
      )}
    </>
  );
}

export function NetworkOverview({ data, select }: NetworkViewProps) {
  const { q, patch } = useOffice();
  const [owner, pickOwner] = useState("");
  const section = q.section ?? "all";
  const filter = q.kind ?? "all";
  const names = [
    ...new Set(
      data.nodes.flatMap((n) => [n.owner, n.via ?? ""]).filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "th"));
  const options = [
    { value: "all", label: "ทุกรายการ" },
    ...(data.nodes.some((n) => n.central)
      ? [
          { value: "central", label: "ฐานกลาง C2T" },
          { value: "check", label: "รอตรวจสอบ" },
          { value: "single", label: "ผู้ประสานคนเดียว" },
          { value: "former", label: "ผ่านอดีต BD" },
        ]
      : []),
    ...(data.nodes.some((n) => n.kind === "member")
      ? [
          { value: "member", label: "ผู้เรียนและศิษย์เก่า" },
          { value: "alumni", label: "ศิษย์เก่า" },
        ]
      : []),
    { value: "contact", label: "รายชื่อของฉัน" },
    { value: "shared", label: "หัวข้อที่ทีมแชร์" },
    { value: "referral", label: "สมาชิกจากดีล" },
    ...(data.gaps?.length ? [{ value: "gaps", label: "เรื่องที่ยังหาไม่ได้" }] : []),
    ...(data.archived?.length ? [{ value: "archive", label: "คลังรายชื่อ" }] : []),
  ].filter(
    (o) =>
      !["contact", "shared", "referral"].includes(o.value) ||
      data.nodes.some((n) => n.kind === o.value),
  );
  const subset = options.some((o) => o.value === filter) ? filter : "all";
  const filtered = data.nodes.filter(
    (n) =>
      (!owner || owner === n.owner || owner === n.via) &&
      (subset === "all" ||
        subset === n.kind ||
        (subset === "central" && n.central) ||
        (subset === "alumni" && n.cohorts?.some((c) => c.alumni)) ||
        (subset === "single" &&
          n.central &&
          !n.backupName &&
          n.availability !== "closed") ||
        (subset === "former" && n.former) ||
        (subset === "check" && n.availability === "check")),
  );
  const rows = filtered.filter(
    (n) => section === "all" || nodeType(n) === section,
  );
  const columns: Col<NetworkNode>[] = [
    {
      id: "title",
      name: "ชื่อหรือหัวข้อ",
      width: 190,
      grow: 2,
      value: nodeTitle,
      cell: (n) => (
        <span data-network-id={n.id}>
          <Name value={nodeTitle(n)} secondary={nodeLabel(n)} />
        </span>
      ),
    },
    {
      id: "company",
      name: "องค์กร",
      value: (n) => n.company ?? "",
      cell: (n) => n.company || "—",
    },
    {
      id: "role",
      name: "งานและความเชี่ยวชาญ",
      grow: 2,
      value: (n) => n.topic,
      cell: (n) => n.topic || "—",
    },
    {
      id: "via",
      name: "รู้จักผ่าน",
      value: (n) => n.via || "",
      cell: (n) => n.via || "—",
    },
    {
      id: "owner",
      name: "ผู้ประสาน",
      value: (n) => n.owner,
      cell: (n) => n.owner || "—",
    },
    {
      id: "status",
      name: "การแนะนำ",
      value: availabilityLabel,
      cell: (n) => availabilityLabel(n) || "—",
    },
    {
      id: "at",
      name: "คุยล่าสุด",
      value: (n) => n.lastContact ?? "",
      cell: (n) => (n.lastContact ? fullDate(n.lastContact) : "—"),
    },
  ];
  return (
    <>
      <div className="n-controls">
        {subset !== "archive" && subset !== "gaps" && (
          <SegmentedControl
            aria-label="มุมมองเครือข่าย"
            size="xs"
            value={section}
            onChange={(section) => patch({ section, sort: undefined })}
            data={[
              { value: "all", label: "ทั้งหมด" },
              { value: "person", label: "บุคคล" },
              { value: "organization", label: "องค์กร" },
              { value: "links", label: "ความสัมพันธ์" },
            ]}
          />
        )}
        <AdminSelect
          size="xs"
          aria-label="กรองรายชื่อ"
          data={options}
          value={subset}
          onChange={(kind) => {
            pickOwner("");
            patch({
              kind,
              section:
                section === "links" && kind !== "archive" && kind !== "gaps"
                  ? "links"
                  : "all",
              sort: undefined,
            });
          }}
        />
        {names.length > 1 && subset !== "archive" && subset !== "gaps" && (
          <AdminSelect
            size="xs"
            aria-label="กรองตามผู้ประสาน"
            searchable
            data={[
              { value: "", label: "ทุกผู้ประสาน" },
              ...names.map((name) => ({ value: name, label: name })),
            ]}
            value={owner}
            onChange={pickOwner}
          />
        )}
      </div>
      {subset === "gaps" ? (
        <List
          tableId="network-gap"
          rows={data.gaps ?? []}
          noSave
          privateSearch
          matchWords
          placeholder="ค้นบริการที่ทีมยังหาไม่ได้"
          columns={[
            {
              id: "name",
              name: "เรื่องที่ยังหาไม่ได้",
              cell: (r) => r.topic,
              value: (r) => r.topic,
            },
            {
              id: "company",
              name: "พื้นที่",
              cell: (r) => r.place || "—",
              value: (r) => r.place,
            },
            {
              id: "work",
              name: "จำนวนครั้ง",
              right: true,
              cell: (r) => r.count,
              value: (r) => r.count,
            },
            {
              id: "at",
              name: "บันทึกล่าสุด",
              cell: (r) => fullDate(r.at),
              value: (r) => r.at,
            },
          ]}
        />
      ) : subset === "archive" ? (
        <Archive data={data} select={select} />
      ) : section === "links" ? (
        <Connections nodes={filtered} select={select} />
      ) : (
        <List
          key={section + subset + owner}
          tableId={"network-" + section}
          rows={rows}
          noSave
          privateSearch
          matchWords
          columns={columns}
          onOpen={(n) => select(n.id)}
          placeholder="ค้นคน บริษัท หรือเรื่องที่ช่วยได้"
          empty="ไม่มีข้อมูลในมุมมองนี้"
          searchText={(n) =>
            combine(
              nodeTitle(n),
              n.company,
              n.position,
              n.topic,
              n.place,
              n.owner,
              n.note,
              n.via,
              n.aliases,
              nodeLabel(n),
            )
          }
        />
      )}
    </>
  );
}
