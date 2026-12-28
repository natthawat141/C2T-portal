import { useLayoutEffect, useRef, useState } from "react";
import { Anchor, UnstyledButton } from "@mantine/core";
import { ArrowLeft, Plus } from "lucide-react";
import type { NetworkNode, NetworkRequest } from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import {
  Badge,
  Button,
  Empty,
  Header,
  SearchBox,
  Tabs,
} from "../components/Controls";
import { NetworkGraph } from "../components/NetworkGraph";
import { byId, dateTime, fullDate, useOffice } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";
import "./network.css";

const join = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" · ");
const title = (node: NetworkNode) => node.name || node.topic;
const matches = (node: NetworkNode, terms: string[]) => {
  const fields = join(
    node.name,
    node.company,
    node.position,
    node.topic,
    node.place,
    node.note,
    node.owner,
    ...(node.cohorts ?? []).map((c) =>
      join((c.alumni ? "ศิษย์เก่า " : "") + "รุ่น " + c.number, c.topic, c.place),
    ),
  ).toLowerCase();
  return terms.every((term) => fields.includes(term));
};
function source(node: NetworkNode) {
  switch (node.kind) {
    case "shared":
      return "ประสานผ่าน " + node.owner;
    case "referral":
      return "สมาชิกจากดีลที่ได้รับ";
    case "contact":
      return node.shared ? "แชร์หัวข้อแล้ว" : "ส่วนตัว";
    case "member":
      return (node.cohorts ?? [])
        .map((c) => (c.alumni ? "ศิษย์เก่า" : "ผู้เรียน") + " รุ่น " + c.number)
        .join(" · ");
  }
}
const status = {
  pending: "รอคำตอบ",
  accepted: "รับประสานแล้ว",
  declined: "ไม่สะดวก",
};

type SelectNode = (id: string) => void;
function RequestList({
  requests,
  select,
}: {
  requests: NetworkRequest[];
  select: SelectNode;
}) {
  const { d, can } = useOffice();
  const { reply } = useNetworkEditor(select);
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
      {ordered.map((r) => {
        const node = byId(d.network?.nodes ?? [], r.node);
        return (
          <article key={r.id}>
            <div className="section-head">
              <h2>
                {node ? (
                  <Anchor component="button" onClick={() => select(node.id)}>
                    {join(node.name, r.topic)}
                  </Anchor>
                ) : (
                  r.topic
                )}
              </h2>
              <Badge value={r.status === "accepted" ? "yes" : r.status}>
                {waiting(r) ? "รอคุณตอบ" : status[r.status]}
              </Badge>
            </div>
            <small>
              {r.incoming
                ? r.other + " ขอให้คุณช่วย"
                : "คุณขอให้ " + r.other + " ช่วย"}{" "}
              · {dateTime(r.at)}
            </small>
            <p>{r.message}</p>
            {r.reply && (
              <p>
                <strong>{r.incoming ? "คุณ" : r.other}ตอบ</strong> · {r.reply}
              </p>
            )}
            {waiting(r) && can("network.reply") && (
              <div className="inline-actions">
                <Button kind="primary" onClick={() => reply(r, "accepted")}>
                  ช่วยประสาน
                </Button>
                <Button onClick={() => reply(r, "declined")}>ไม่สะดวก</Button>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function NodePage({
  node,
  select,
  back,
}: {
  node: NetworkNode;
  select: SelectNode;
  back: () => void;
}) {
  const { d, session, can, go, edit, run, switchContext, patch } = useOffice();
  const { profile, request } = useNetworkEditor(select);
  const own = node.kind === "contact";
  const shared = node.kind === "shared";
  const member = node.kind === "member";
  const editable = own || !!node.enrollment;
  const otherScope =
    member && !node.enrollment
      ? session.contexts.find(
          (c) => c.role === "X" && c.cohort === node.profileCohort,
        )
      : undefined;
  const requests = (d.network?.requests ?? []).filter(
    (r) => r.node === node.id,
  );
  const pending = requests.some((r) => r.status === "pending");
  const latest = shared
    ? requests.sort((a, b) => b.at.localeCompare(a.at))[0]
    : undefined;
  const archive = () =>
    edit({
      title: "เก็บรายชื่อนี้เข้าคลัง",
      note:
        node.name +
        " จะหายจากเครือข่ายและหยุดแชร์ คืนรายชื่อได้จากคลัง แต่คำขอแนะนำเดิมจะไม่กลับมา",
      submit: "เก็บเข้าคลัง",
      danger: true,
      sameRecord: (data) =>
        byId(data.network?.nodes ?? [], node.id)?.version === node.version,
      save: async () => {
        const result = await run("network.archive", {
          id: node.id,
          version: node.version,
        });
        if (result) back();
        return result;
      },
    });
  return (
    <article className="network-page" aria-label={title(node)}>
      <Button
        className="network-back"
        kind="flat"
        icon={ArrowLeft}
        onClick={back}
      >
        กลับไปรายชื่อ
      </Button>
      <div className="section-head">
        <div>
          <h2>{title(node)}</h2>
          <p className="muted">
            {join(
              node.position,
              node.company,
              shared ? undefined : node.topic,
              node.place,
            )}
          </p>
        </div>
        <div className="inline-actions">
          {node.enrollment && (
            <Button
              onClick={() => go({ view: "members", id: node.enrollment })}
            >
              เปิดทะเบียน
            </Button>
          )}
          {otherScope && (
            <Button
              onClick={() =>
                switchContext(otherScope, { view: "network", id: node.id })
              }
            >
              เปิดรุ่น {d.courses.find((c) => c.id === otherScope.cohort)?.number}
            </Button>
          )}
          {editable && can("network.save") && (
            <Button onClick={() => profile(node)}>แก้ไข</Button>
          )}
          {shared && !pending && can("network.request") && (
            <Button kind="primary" onClick={() => request(node)}>
              ขอให้ช่วยแนะนำ
            </Button>
          )}
        </div>
      </div>
      <div className="network-info">
        <span>
          {own
            ? node.shared
              ? "ทีมเห็นเฉพาะหัวข้อ พื้นที่ และชื่อคุณ"
              : "เห็นเฉพาะคุณ"
            : source(node)}
        </span>
        {node.lastContact && <span>คุยล่าสุด {fullDate(node.lastContact)}</span>}
        {requests.length > 0 && (
          <Button
            kind="quiet"
            onClick={() => patch({ tab: "requests", id: undefined })}
          >
            {latest
              ? status[latest.status]
              : pending
                ? "มีคำขอรอคุณตอบ"
                : "ดูคำขอแนะนำ"}
          </Button>
        )}
      </div>
      {latest?.reply && (
        <div className="network-notes">
          <h3>คำตอบจาก {latest.other}</h3>
          <p>{latest.reply}</p>
        </div>
      )}
      {(editable || (member && node.note)) && (
        <section className="network-notes">
          <h3>บันทึกส่วนตัว</h3>
          {node.note ? (
            <p>{node.note}</p>
          ) : (
            <Anchor component="button" onClick={() => profile(node)}>
              เพิ่มบันทึก
            </Anchor>
          )}
        </section>
      )}
      <NetworkGraph node={node} select={select} />
      {own && can("network.archive") && (
        <Button kind="flat" onClick={archive}>
          เก็บเข้าคลัง
        </Button>
      )}
    </article>
  );
}

export function Network() {
  const { q, d, can, go, patch, run, busy } = useOffice();
  const [search, setSearch] = useState("");
  const { nodes, requests } = d.network ?? { nodes: [], requests: [] };
  const archived = d.network?.archived ?? [];
  const inbox = q.tab === "requests";
  const waiting = requests.filter(
    (r) => r.incoming && r.status === "pending",
  ).length;
  const terms = search.trim().toLowerCase().split(/\s+/);
  const options = [
    { value: "all", label: "ทั้งหมด" },
    { value: "contact", label: "รายชื่อของฉัน" },
    { value: "shared", label: "หัวข้อที่ทีมแชร์" },
    ...(d.context.role === "X"
      ? [
          { value: "member", label: "ผู้เรียนและศิษย์เก่า" },
          { value: "alumni", label: "ศิษย์เก่า" },
        ]
      : [{ value: "referral", label: "สมาชิกจากดีล" }]),
    ...(archived.length ? [{ value: "archive", label: "คลังรายชื่อ" }] : []),
  ];
  const filter = options.find((o) => o.value === q.filter)?.value ?? "all";
  const archive = filter === "archive";
  const stored = archive
    ? archived.filter((n) =>
        terms.every((term) =>
          join(n.name, n.company).toLowerCase().includes(term),
        ),
      )
    : [];
  const rows = nodes.filter(
    (n) =>
      (filter === "all" ||
        n.kind === filter ||
        (filter === "alumni" && n.cohorts?.some((c) => c.alumni))) &&
      matches(n, terms),
  );
  const current = q.id ? byId(nodes, q.id) : rows[0];
  function select(id: string) {
    const visible = rows.some((n) => n.id === id);
    if (!visible) setSearch("");
    go({ view: "network", id, filter: visible ? q.filter : undefined });
  }
  const { profile } = useNetworkEditor(select);
  const side = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!q.id || !side.current) return;
    if (!side.current.offsetWidth)
      detail.current?.focus({ preventScroll: true });
    else
      side.current
        .querySelector('[aria-current="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [q.id, inbox]);
  function back() {
    const previous = side.current?.querySelector<HTMLButtonElement>(
      '[aria-current="true"]',
    );
    patch({ id: undefined }, true);
    requestAnimationFrame(() => previous?.focus());
  }
  return (
    <>
      <Header>
        {can("network.save") && (
          <Button icon={Plus} kind="primary" onClick={() => profile()}>
            เพิ่มรายชื่อ
          </Button>
        )}
      </Header>
      <Tabs
        active={inbox ? "requests" : "directory"}
        tabs={[
          { id: "directory", label: "เครือข่าย" },
          { id: "requests", label: "คำขอแนะนำ", count: waiting || undefined },
        ]}
        onChange={(tab) => patch({ tab, id: undefined })}
      />
      {!d.network ? (
        <Empty title="ยังเปิดเครือข่ายไม่ได้" hint="กรุณาตรวจรุ่นและสิทธิ์ที่เลือก" />
      ) : inbox ? (
        <RequestList requests={requests} select={select} />
      ) : !nodes.length && !archived.length ? (
        <Empty
          title="ยังไม่มีรายชื่อในเครือข่าย"
          hint="กดเพิ่มรายชื่อ ใส่ชื่อและเรื่องที่ช่วยได้ คุณเลือกแชร์หัวข้อให้ทีมค้นเจอได้ภายหลัง"
        />
      ) : (
        <div
          className="network-layout"
          data-detail={!archive && !!q.id}
          data-archive={archive}
        >
          <div className="network-sidebar">
            <div className="network-search">
              <SearchBox
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  if (q.id) patch({ id: undefined }, true);
                }}
                placeholder="ค้นคน บริษัท หรือเรื่องที่ช่วยได้"
              />
              <div className="row">
                <AdminSelect
                  aria-label="กรองรายชื่อ"
                  data={options}
                  size="xs"
                  value={filter}
                  onChange={(value) => {
                    if (archive || value === "archive") setSearch("");
                    patch({ filter: value, id: undefined });
                  }}
                />
                <small role="status">
                  {rows.length + stored.length} รายการ
                </small>
              </div>
            </div>
            <div className="network-rows" ref={side}>
              {rows.map((n) => (
                <UnstyledButton
                  key={n.id}
                  data-network-id={n.id}
                  aria-current={current?.id === n.id}
                  onClick={() => select(n.id)}
                >
                  <strong>{title(n)}</strong>
                  <span>
                    {join(
                      n.company,
                      n.kind === "shared" ? undefined : n.topic,
                      n.place,
                    )}
                  </span>
                  <small>{source(n)}</small>
                </UnstyledButton>
              ))}
              {stored.map(({ id, name, company, version }) => (
                <div className="network-archived" key={id}>
                  <div>
                    <strong>{name}</strong>
                    <p>{company}</p>
                    <small>คืนเป็นรายชื่อส่วนตัว</small>
                  </div>
                  {can("network.restore") && (
                    <Button
                      disabled={busy}
                      onClick={async () => {
                        const result = await run("network.restore", {
                          id,
                          version,
                        });
                        if (result) select(id);
                      }}
                    >
                      คืนรายชื่อ
                    </Button>
                  )}
                </div>
              ))}
              {!rows.length && !stored.length && (
                <Empty
                  title="ไม่พบรายการ"
                  action={
                    !nodes.length && !archive ? (
                      <Button
                        onClick={() => {
                          setSearch("");
                          patch({ filter: "archive", id: undefined });
                        }}
                      >
                        เปิดคลังรายชื่อ
                      </Button>
                    ) : (
                      <Button
                        onClick={() => {
                          setSearch("");
                          patch({ filter: undefined, id: undefined });
                        }}
                      >
                        ล้างตัวกรอง
                      </Button>
                    )
                  }
                />
              )}
            </div>
          </div>
          <div
            className="network-detail"
            ref={detail}
            tabIndex={-1}
            key={current?.id}
          >
            {current ? (
              <NodePage node={current} select={select} back={back} />
            ) : q.id ? (
              <Empty
                title="ไม่พบรายการหรือสิทธิ์เปลี่ยนไปแล้ว"
                action={<Button onClick={back}>กลับไปรายชื่อ</Button>}
              />
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
