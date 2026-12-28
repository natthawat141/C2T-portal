import { type ReactNode, useState } from "react";
import { Anchor, SegmentedControl } from "@mantine/core";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Pencil,
} from "lucide-react";
import type { NetworkLink, NetworkNode } from "@c2t/types/office";
import { fullDate, useOffice } from "../lib/context";
import {
  availabilityLabel,
  combine as join,
  nodeTitle as title,
} from "../lib/network-labels";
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
  action?: ReactNode;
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
    // "Known through" is recorded text. A matching name alone isn't proof
    // of identity and must never open or merge another record.
    if (
      node.via &&
      !edges.some(
        (e) =>
          !e.ended &&
          companyKey(e.name) === companyKey(node.via) &&
          /แนะนำ|รู้จักผ่าน/.test(e.label),
      )
    )
      edges.push({
        key: "via",
        label: node.kind === "route" ? "ประสานผ่าน" : "รู้จักผ่าน",
        name: node.via,
        detail: node.former ? "อดีต BD" : undefined,
      });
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
        label: "เชี่ยวชาญ",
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
  graph,
}: {
  edges: Edge[];
  subject: string;
  childrenFor?: (n: NetworkNode) => Edge[];
  graph: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [branch, setBranch] = useState("");
  const limit = childrenFor ? 6 : 3;
  return (
    <div className="network-branches">
      <ul>
        {(expanded ? edges : edges.slice(0, limit)).map((edge, index) => {
          const children =
            childrenFor && edge.peer && !edge.ended
              ? childrenFor(edge.peer)
              : [];
          const open = edge.key === branch && children.length > 0;
          const sentence = edge.incoming
            ? [edge.name, edge.label, subject].join(" ")
            : [subject, edge.label, edge.name].join(" ");
          const Direction = edge.incoming ? ArrowLeft : ArrowRight;
          return (
            <li
              key={edge.key}
              aria-label={sentence}
              data-ended={edge.ended}
              data-expanded={open}
            >
              <div className="network-branch-row">
                <div className="network-edge" data-incoming={edge.incoming}>
                  {graph ? (
                    <span>{edge.label}</span>
                  ) : (
                    <>
                      <Direction aria-hidden size={15} />
                      <span>{edge.label}</span>
                    </>
                  )}
                </div>
                <div className="network-point">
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
                    {edge.peer?.central && !edge.ended && (
                      <small>
                        {join(
                          availabilityLabel(edge.peer),
                          edge.peer.via &&
                            "ผ่าน " +
                              edge.peer.via +
                              (edge.peer.former ? " (อดีต BD)" : ""),
                        )}
                      </small>
                    )}
                  </div>
                  {(edge.edit || children.length > 0) && (
                    <div className="inline-actions">
                      {edge.edit && (
                        <IconButton
                          title={"แก้ไขความสัมพันธ์ " + edge.label}
                          icon={Pencil}
                          onClick={edge.edit}
                        />
                      )}
                      {children.length > 0 && (
                        <Button
                          kind="quiet"
                          aria-label={
                            (open ? "ย่อ" : "ขยาย") + "เส้นทางที่ " + (index + 1)
                          }
                          aria-expanded={open}
                          onClick={() => setBranch(open ? "" : edge.key)}
                        >
                          {open ? "ย่อ" : "ดูต่อ " + children.length}
                          {open ? (
                            <ChevronUp size={15} />
                          ) : (
                            <ChevronDown size={15} />
                          )}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              {open && (
                <div className="network-children">
                  <strong>เชื่อมต่อจาก {edge.name}</strong>
                  <Branches
                    key={edge.key}
                    subject={edge.name}
                    edges={children}
                    graph={false}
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

export function NetworkGraph({ node, select, mode = "graph", action }: Props) {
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
            size="sm"
            value={view}
            onChange={change}
            data={[
              { value: "graph", label: "กราฟ" },
              { value: "list", label: "รายการ" },
            ]}
          />
        )}
        {action}
      </div>
      {edges.length ? (
        <div className="network-tree" data-view={view}>
          <div className="network-origin">
            <strong>
              {shared ? "ขอผ่าน " : ""}
              {subject}
            </strong>
            {!shared && node.position && <small>{node.position}</small>}
            {!shared && node.owner && <small>ผู้ดูแล {node.owner}</small>}
          </div>
          <Branches
            key={node.id}
            edges={edges}
            graph={view === "graph"}
            subject={subject}
            childrenFor={(peer) =>
              connections(peer).filter((e) => e.peer?.id !== node.id)
            }
          />
        </div>
      ) : (
        <p className="muted">ยังไม่มีข้อมูลเชื่อมโยงเพิ่มเติม</p>
      )}
    </section>
  );
}
