import { useState } from "react";
import { Anchor, SegmentedControl } from "@mantine/core";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { NetworkLink, NetworkNode } from "@c2t/types/office";
import { fullDate, useOffice } from "../lib/context";
import { combine as join, nodeTitle as title } from "../lib/network-labels";
import { useNetworkEditor } from "../pages/NetworkEditor";
import { Button, IconButton } from "./Controls";
import "./network-graph.css";

type Edge = {
  key: string;
  label: string;
  name: string;
  detail?: string;
  incoming?: boolean;
  ended?: boolean;
  peer?: NetworkNode;
  open?: () => void;
  edit?: () => void;
};
type Props = {
  node: NetworkNode;
  select: (id: string) => void;
  mode?: "graph" | "list";
};

const companyKey = (name = "") =>
  name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

function useConnections(select: Props["select"]) {
  const { d, can, go, session, switchContext } = useOffice();
  const { link } = useNetworkEditor(select);
  const nodes = d.network?.nodes ?? [];
  const index = new Map(nodes.map((n) => [n.id, n]));
  const relations = new Map<string, Edge[]>();
  for (const from of nodes) {
    const connect = (edge: NetworkLink) => {
      const to = index.get(edge.target);
      if (!to || to.id === from.id) return;
      const locked = from.kind === "route" && from.links?.[0]?.id === edge.id;
      const modify =
        edge.id && !locked && can("network.link")
          ? () => link(from, edge)
          : undefined;
      const detail = join(
        edge.level,
        edge.source,
        edge.start && "ตั้งแต่ " + fullDate(edge.start),
        edge.end && "สิ้นสุด " + fullDate(edge.end),
        edge.detail,
      );
      for (const incoming of [false, true]) {
        const base = incoming ? to : from;
        const peer = incoming ? from : to;
        const rows = relations.get(base.id) ?? [];
        rows.push({
          key: edge.id ?? JSON.stringify([from.id, to.id, edge.label]),
          label: edge.label,
          name: title(peer),
          detail: detail || peer.topic,
          peer,
          incoming,
          ended: !!edge.end,
          edit: modify,
          open: () => select(peer.id),
        });
        relations.set(base.id, rows);
      }
    };
    for (const edge of from.links ?? []) connect(edge);
    for (const edge of from.personal?.links ?? []) connect(edge);
  }

  // Expand the selected branch only. Computed hints are never persisted as links.
  return (node: NetworkNode): Edge[] => {
    if (node.kind === "shared")
      return [
        {
          key: "topic",
          label: "ช่วยเรื่อง",
          name: node.topic,
          detail: node.place,
        },
      ];
    const edges: Edge[] = [...(relations.get(node.id) ?? [])];
    const related = new Set(edges.map((e) => e.peer?.id));
    if (
      node.company &&
      !edges.some(
        (e) =>
          !e.ended &&
          e.peer?.kind === "organization" &&
          companyKey(e.name) === companyKey(node.company),
      )
    )
      edges.push({ key: "company", label: "บริษัท", name: node.company });
    if (node.topic && node.kind !== "referral" && node.topic !== title(node))
      edges.push({
        key: "topic",
        label: "ช่วยเรื่อง",
        name: node.topic,
        detail: node.place,
      });
    for (const cohort of node.cohorts ?? []) {
      const scope =
        cohort.id !== d.cohort.id &&
        session.contexts.find((c) => c.role === "X" && c.cohort === cohort.id);
      edges.push({
        key: "course/" + cohort.id,
        label: cohort.alumni ? "ศิษย์เก่า" : "ผู้เรียน",
        name: "รุ่น " + cohort.number,
        detail: join(cohort.topic, cohort.place),
        open: scope
          ? () => switchContext(scope, { view: "network", id: node.id })
          : undefined,
      });
    }
    const active = new Set<string>();
    for (const deal of d.deals) {
      if (!node.deals?.includes(deal.id) || deal.paused || !deal.contactAllowed)
        continue;
      active.add(deal.id);
      edges.push({
        key: "deal/" + deal.id,
        label: "ดีล",
        name: deal.topic,
        detail: node.kind === "referral" ? node.place : undefined,
        open: () => go({ view: "deals", id: deal.id }),
      });
    }
    const company = node.kind === "referral" ? "" : companyKey(node.company);
    const known = !["", "-", "—", "ไม่ระบุ", "ไม่มี", "n/a"].includes(company);
    if (active.size || known) {
      for (const peer of nodes) {
        if (
          peer.id === node.id ||
          !peer.name ||
          related.has(peer.id) ||
          peer.kind === "shared"
        )
          continue;
        const deal = peer.deals?.some((id) => active.has(id));
        const match =
          known &&
          peer.kind !== "referral" &&
          companyKey(peer.company) === company;
        if (!deal && !match) continue;
        edges.push({
          key: "hint/" + peer.id,
          label: deal ? "ดีลเดียวกัน" : "ชื่อบริษัทตรงกัน",
          name: peer.name,
          detail: peer.kind !== "referral" ? peer.topic : undefined,
          open: () => select(peer.id),
        });
      }
    }
    return edges.sort((a, b) => Number(!!a.ended) - Number(!!b.ended));
  };
}

function Branches({
  edges,
  subject,
  childrenFor,
}: {
  edges: Edge[];
  subject: string;
  childrenFor?: (n: NetworkNode) => Edge[];
}) {
  const [expanded, setExpanded] = useState(false);
  const [branch, setBranch] = useState("");
  const limit = 6;
  if (!edges.length) return <p className="muted">ยังไม่มีข้อมูลเชื่อมโยงเพิ่มเติม</p>;
  return (
    <div className="network-branches">
      <ul>
        {(expanded ? edges : edges.slice(0, limit)).map((edge, index) => {
          const open = edge.key === branch;
          const canExpand = !!(childrenFor && edge.peer && !edge.ended);
          const sentence = edge.incoming
            ? [edge.name, edge.label, subject].join(" ")
            : [subject, edge.label, edge.name].join(" ");
          return (
            <li key={edge.key} aria-label={sentence} data-ended={edge.ended}>
              <div className="network-branch-row">
                <div className="network-edge" data-incoming={edge.incoming}>
                  {edge.edit ? (
                    <Anchor
                      component="button"
                      type="button"
                      aria-label={"แก้ไขความสัมพันธ์ " + edge.label}
                      onClick={edge.edit}
                    >
                      {edge.label}
                    </Anchor>
                  ) : (
                    <span>{edge.label}</span>
                  )}
                </div>
                <div className="network-branch-label">
                  {edge.open ? (
                    <Anchor
                      component="button"
                      type="button"
                      onClick={edge.open}
                    >
                      {edge.name}
                    </Anchor>
                  ) : (
                    <b>{edge.name}</b>
                  )}
                  {edge.detail && <small>{edge.detail}</small>}
                </div>
                {canExpand && (
                  <IconButton
                    title={(open ? "ย่อ" : "ขยาย") + "เส้นทางที่ " + (index + 1)}
                    icon={open ? ChevronUp : ChevronDown}
                    aria-expanded={open}
                    onClick={() => setBranch(open ? "" : edge.key)}
                  />
                )}
              </div>
              {open && childrenFor && edge.peer && (
                <div className="network-children">
                  <Branches
                    key={edge.peer.id}
                    subject={edge.name}
                    edges={childrenFor(edge.peer)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {edges.length > limit && (
        <Button
          kind="quiet"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "แสดงน้อยลง" : "ดูอีก " + (edges.length - limit) + " รายการ"}
        </Button>
      )}
    </div>
  );
}

export function NetworkGraph({ node, select, mode = "graph" }: Props) {
  const connections = useConnections(select);
  const [view, change] = useState<string>(mode);
  const shared = node.kind === "shared";
  const subject = shared ? node.owner : title(node);
  const heading = shared ? "เส้นทางแนะนำ" : "ความเชื่อมโยง";
  const edges = connections(node);
  return (
    <section className="network-graph" aria-label={heading}>
      <div className="section-head">
        <h3>{heading}</h3>
        {!!edges.length && !shared && (
          <SegmentedControl
            aria-label="มุมมองความสัมพันธ์"
            size="xs"
            value={view}
            onChange={change}
            data={[
              { value: "graph", label: "กราฟ" },
              { value: "list", label: "รายการ" },
            ]}
          />
        )}
      </div>
      <div className="network-tree" data-view={view} data-empty={!edges.length}>
        <div className="network-origin">
          <span>
            {shared ? "ขอผ่าน" : "ผู้ดูแล"} <b>{node.owner || "—"}</b>
          </span>
          {!shared && (
            <div className="network-focus">
              <b>{subject}</b>
              {node.position && <small>{node.position}</small>}
            </div>
          )}
        </div>
        <Branches
          key={node.id}
          edges={edges}
          subject={subject}
          childrenFor={(peer) =>
            connections(peer).filter((e) => e.peer?.id !== node.id)
          }
        />
      </div>
    </section>
  );
}
