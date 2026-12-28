import { useLayoutEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { NetworkRequest } from "@c2t/types/office";
import { Button, Empty, Header, Tabs } from "../components/Controls";
import { byId, useOffice } from "../lib/context";
import { NetworkOverview } from "./NetworkOverview";
import { nodeTitle } from "../lib/network-labels";
import { NetworkSearch } from "./NetworkSearch";
import { Introduction, NetworkProfile } from "./NetworkProfile";
import { NetworkCreate } from "./NetworkCreate";
import "./network.css";

type SelectNode = (id: string) => void;
function RequestList({
  requests,
  select,
}: {
  requests: NetworkRequest[];
  select: SelectNode;
}) {
  const waiting = (r: NetworkRequest) => r.incoming && r.status === "pending";
  const ordered = [...requests].sort(
    (a, b) =>
      Number(waiting(b)) - Number(waiting(a)) ||
      (b.repliedAt || b.at).localeCompare(a.repliedAt || a.at),
  );
  if (!requests.length)
    return (
      <Empty
        title="ยังไม่มีคำขอแนะนำ"
        hint="เมื่อคุณขอให้เพื่อนร่วมทีมช่วยแนะนำ หรือมีคนขอให้คุณช่วย จะเห็นคำขอที่นี่"
      />
    );
  return (
    <section className="scroll-page network-requests" aria-label="คำขอแนะนำ">
      {ordered.map((r) => (
        <article key={r.id}>
          <Introduction record={r} select={select} />
        </article>
      ))}
    </section>
  );
}

export function Network() {
  const { q, d, can, go, patch } = useOffice();
  const data = d.network;
  const waiting =
    data?.requests.filter((r) => r.incoming && r.status === "pending").length ??
    0;
  const adding = can("network.save") || can("network.central");
  const tab =
    q.tab === "new" && adding
      ? "new"
      : q.tab === "directory" || q.tab === "requests"
        ? q.tab
        : "search";
  // Only navigate backwards along a path created in this mounted list. A
  // direct link or a different grant must never jump out of the workspace.
  const [visit] = useState(() => crypto.randomUUID());
  const path = history.state?.network;
  const local = path?.visit === visit;
  const opener = useRef<HTMLElement | null>(null);
  const origin = useRef<HTMLDivElement>(null);
  const selected = byId(data?.nodes ?? [], q.id);
  const previous =
    local && q.id ? byId(data?.nodes ?? [], path.previous) : undefined;
  const select = (id: string) => {
    if (q.id === id) return;
    if (!q.id && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
    patch({ id, recordTab: undefined });
    const depth = !q.id ? 1 : local && path.depth ? path.depth + 1 : 0;
    history.replaceState({ network: { visit, depth, previous: q.id } }, "");
  };
  useLayoutEffect(() => {
    if (q.id || !opener.current) return;
    const target = opener.current;
    opener.current = null;
    if (target.isConnected && origin.current?.contains(target)) {
      target.focus({ preventScroll: true });
    }
  }, [q.id]);
  const close = () => {
    if (local && path.depth) history.go(-path.depth);
    else patch({ id: undefined, recordTab: undefined }, true);
  };
  const change = (tab: string) => go({ view: "network", tab });
  return (
    <>
      {!q.id && (
        <Header>
          {adding && tab !== "new" && (
            <Button kind="primary" icon={Plus} onClick={() => change("new")}>
              เพิ่มข้อมูล
            </Button>
          )}
        </Header>
      )}
      <div className="n-origin-view" hidden={!!q.id} ref={origin}>
        {tab === "new" ? (
          <div className="n-back">
            <Button kind="quiet" onClick={() => change("search")}>
              กลับไปค้นหา
            </Button>
            <Button kind="flat" onClick={() => change("directory")}>
              ดูข้อมูล
            </Button>
          </div>
        ) : (
          <Tabs
            active={tab}
            tabs={[
              { id: "search", label: "ค้นหา" },
              { id: "directory", label: "ดูข้อมูล" },
              {
                id: "requests",
                label: "คำขอแนะนำ",
                count: waiting || undefined,
              },
            ]}
            onChange={change}
          />
        )}
        {!data ? (
          <Empty title="ยังเปิดเครือข่ายไม่ได้" hint="กรุณาตรวจรุ่นและสิทธิ์ที่เลือก" />
        ) : tab === "requests" ? (
          <RequestList requests={data.requests} select={select} />
        ) : tab === "directory" ? (
          <NetworkOverview data={data} select={select} />
        ) : tab === "new" ? (
          <NetworkCreate data={data} select={select} />
        ) : (
          <NetworkSearch data={data} select={select} />
        )}
      </div>
      {q.id &&
        (selected ? (
          <NetworkProfile
            node={selected}
            key={selected.id}
            select={select}
            back={close}
            previous={previous && nodeTitle(previous)}
            tab={
              q.recordTab === "notes" || q.recordTab === "history"
                ? q.recordTab
                : "info"
            }
            showTab={(next) => {
              patch({ recordTab: next === "info" ? undefined : next }, true);
              if (local) history.replaceState({ network: path }, "");
            }}
          />
        ) : (
          <>
            <Header />
            <Empty
              title="ไม่พบรายการหรือสิทธิ์เปลี่ยนไปแล้ว"
              action={<Button onClick={close}>กลับไปรายชื่อ</Button>}
            />
          </>
        ))}
    </>
  );
}
