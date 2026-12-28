import { useEffect, useRef, useState } from "react";
import { Drawer } from "@mantine/core";
import { ArrowLeft, Maximize2, Minimize2, Plus } from "lucide-react";
import type { NetworkRequest } from "@c2t/types/office";
import {
  Button,
  Empty,
  Header,
  IconButton,
  Tabs,
} from "../components/Controls";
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

function ProfilePanel({
  select,
  close,
}: {
  select: SelectNode;
  close: () => void;
}) {
  const { q, d, editing } = useOffice();
  const [wide, setWide] = useState(false);
  const [section, showSection] = useState({ id: q.id, tab: "info" });
  const [trail, setTrail] = useState<string[]>([]);
  const nodes = d.network?.nodes ?? [];
  const current = byId(nodes, q.id);
  // Re-resolve every step against the current projection. Never cache profiles.
  const previous = byId(nodes, trail.at(-1));
  const visit = (id: string) => {
    if (current && current.id !== id) {
      setTrail((path) =>
        path.includes(id)
          ? path.slice(0, path.indexOf(id))
          : [...path, current.id],
      );
    }
    select(id);
  };
  if (editing) return null;
  return (
    <Drawer
      opened
      title={
        <span className="n-profile-toolbar">
          {previous ? (
            <Button
              kind="quiet"
              icon={ArrowLeft}
              aria-label={"กลับไปที่ " + nodeTitle(previous)}
              onClick={() => visit(previous.id)}
            >
              <span>{nodeTitle(previous)}</span>
            </Button>
          ) : (
            "ข้อมูลเครือข่าย"
          )}
          <IconButton
            icon={wide ? Minimize2 : Maximize2}
            title={wide ? "ย่อหน้าต่าง" : "ขยายเต็มจอ"}
            onClick={() => setWide(!wide)}
          />
        </span>
      }
      onClose={close}
      size={wide ? "100vw" : "min(100vw, 880px)"}
      position="right"
      classNames={{ body: "n-profile-body", header: "n-profile-header" }}
      closeButtonProps={{ "aria-label": "ปิดรายละเอียด" }}
      overlayProps={{ opacity: 0.16 }}
    >
      {current ? (
        <NetworkProfile
          node={current}
          key={current.id}
          select={visit}
          back={close}
          tab={section.id === current.id ? section.tab : "info"}
          showTab={(tab) => showSection({ id: current.id, tab })}
        />
      ) : (
        <Empty
          title="ไม่พบรายการหรือสิทธิ์เปลี่ยนไปแล้ว"
          action={<Button onClick={close}>กลับไปรายชื่อ</Button>}
        />
      )}
    </Drawer>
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
  const opener = useRef<HTMLElement | null>(null);
  const select = (id: string) => {
    if (!q.id && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
    patch({ id }, !!q.id);
  };
  useEffect(() => {
    if (q.id || !opener.current) return;
    const target = opener.current;
    opener.current = null;
    if (target.isConnected && document.activeElement === document.body) {
      target.focus({ preventScroll: true });
    }
  }, [q.id]);
  const close = () => patch({ id: undefined }, true);
  const change = (tab: string) => go({ view: "network", tab });
  return (
    <>
      <Header>
        {adding && tab !== "new" && (
          <Button kind="primary" icon={Plus} onClick={() => change("new")}>
            เพิ่มข้อมูล
          </Button>
        )}
      </Header>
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
            { id: "requests", label: "คำขอแนะนำ", count: waiting || undefined },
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
      {q.id && (
        <ProfilePanel key={d.context.grant} select={select} close={close} />
      )}
    </>
  );
}
