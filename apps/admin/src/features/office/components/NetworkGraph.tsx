import { useState } from "react";
import { Anchor } from "@mantine/core";
import type { NetworkNode } from "@c2t/types/office";
import { useOffice } from "../lib/context";
import { Button } from "./Controls";
import "./network-graph.css";

type Edge = {
  key: string;
  label: string;
  name: string;
  detail?: string;
  incoming?: boolean;
  open?: () => void;
};

const companyKey = (name = "") =>
  name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

function connections(
  node: NetworkNode,
  nodes: NetworkNode[],
  activeDeals: Set<string>,
  select: (id: string) => void,
) {
  const edges: Edge[] = [];
  const related = new Set<string>();
  const local = nodes.filter(
    (n) => n.kind === "contact" || n.kind === "member",
  );
  const byId = new Map(local.map((n) => [n.id, n]));
  function link(
    peer: NetworkNode | undefined,
    label: string,
    incoming = false,
  ) {
    if (!peer?.name || peer.id === node.id) return;
    related.add(peer.id);
    edges.push({
      key: [incoming, peer.id, label].join("/"),
      label,
      incoming,
      name: peer.name,
      detail: peer.kind === "referral" ? undefined : peer.topic,
      open: () => select(peer.id),
    });
  }
  for (const edge of node.links ?? []) link(byId.get(edge.target), edge.label);
  for (const peer of local) {
    for (const edge of peer.links ?? []) {
      if (edge.target === node.id) link(peer, edge.label, true);
    }
  }
  // A deal can be traversed both ways while both endpoints remain authorized.
  if (activeDeals.size) {
    for (const peer of nodes) {
      if (
        peer.kind !== "shared" &&
        !related.has(peer.id) &&
        peer.deals?.some((id) => activeDeals.has(id))
      )
        link(peer, "ดีลเดียวกัน");
    }
  }
  // A matching company name is a discovery hint, never a recorded introduction.
  const company = companyKey(node.company);
  if (
    node.kind !== "referral" &&
    company &&
    !["-", "—", "ไม่ระบุ", "ไม่มี", "n/a"].includes(company)
  ) {
    for (const peer of local) {
      if (!related.has(peer.id) && companyKey(peer.company) === company)
        link(peer, "ชื่อบริษัทตรงกัน");
    }
  }
  return edges;
}

function Branches({ edges, subject }: { edges: Edge[]; subject: string }) {
  const [expanded, setExpanded] = useState(false);
  const limit = 6;
  return (
    <div className="network-branches">
      <ul>
        {(expanded ? edges : edges.slice(0, limit)).map((edge) => (
          <li
            key={edge.key}
            aria-label={
              edge.incoming
                ? [edge.name, edge.label, subject].join(" ")
                : [subject, edge.label, edge.name].join(" ")
            }
          >
            <span className="network-edge" data-incoming={edge.incoming}>
              <span>{edge.label}</span>
            </span>
            <div>
              {edge.open ? (
                <Anchor component="button" type="button" onClick={edge.open}>
                  {edge.name}
                </Anchor>
              ) : (
                <b>{edge.name}</b>
              )}
              {edge.detail && <small>{edge.detail}</small>}
            </div>
          </li>
        ))}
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

export function NetworkGraph({
  node,
  select,
}: {
  node: NetworkNode;
  select: (id: string) => void;
}) {
  const { d, go, session, switchContext } = useOffice();
  const shared = node.kind === "shared";
  const heading = shared ? "เส้นทางแนะนำ" : "ความเชื่อมโยง";
  const subject = shared ? node.owner : node.name || node.topic;
  const edges: Edge[] = [];
  if (shared) {
    edges.push({
      key: "topic",
      label: "ช่วยเรื่อง",
      name: node.topic,
      detail: node.place,
    });
  } else {
    if (node.company)
      edges.push({ key: "company", label: "บริษัท", name: node.company });
    if (node.topic && node.kind !== "referral")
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
        detail: [cohort.topic, cohort.place].filter(Boolean).join(" · "),
        open: scope
          ? () => switchContext(scope, { view: "network", id: node.id })
          : undefined,
      });
    }
    const linked = new Set(node.deals);
    const activeDeals = new Set<string>();
    for (const deal of d.deals) {
      if (!linked.has(deal.id) || deal.paused || !deal.contactAllowed) continue;
      activeDeals.add(deal.id);
      edges.push({
        key: "deal/" + deal.id,
        label: "ดีล",
        name: deal.topic,
        detail: node.kind === "referral" ? node.place : undefined,
        open: () => go({ view: "deals", id: deal.id }),
      });
    }
    edges.push(
      ...connections(node, d.network?.nodes ?? [], activeDeals, select),
    );
  }
  return (
    <section className="network-graph" aria-label={heading}>
      <h3>{heading}</h3>
      <div className="network-tree">
        <div className="network-origin">
          <b>{shared ? "คุณ" : node.owner}</b>
          <span className="network-edge">
            <span>{shared ? "ขอผ่าน" : "ดูแล"}</span>
          </span>
          <div className="network-focus">
            <b>{subject}</b>
            {shared ? (
              <small>ผู้ประสาน</small>
            ) : (
              node.position && <small>{node.position}</small>
            )}
          </div>
        </div>
        <Branches key={node.id} edges={edges} subject={subject} />
      </div>
    </section>
  );
}
