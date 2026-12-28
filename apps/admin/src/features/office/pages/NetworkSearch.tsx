import { useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Anchor,
  Autocomplete,
  Pagination,
  UnstyledButton,
} from "@mantine/core";
import { ArrowRight, Search, SearchX, X } from "lucide-react";
import { searchNetwork } from "@c2t/types/network-search";
import type { NetworkNode } from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { Badge, Button, Empty } from "../components/Controls";
import { useOffice, fullDate } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";
import {
  availabilityLabel,
  canAskForIntroduction,
  combine,
  nodeLabel,
  nodeTitle,
  nodeType,
  type NetworkViewProps,
} from "../lib/network-labels";

const choices = (values: string[], label: string) => [
  { value: "", label },
  ...Array.from(new Set(values.filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, "th"))
    .map((value) => ({ value, label: value })),
];
const groups = [
  ["all", "ทั้งหมด"],
  ["person", "บุคคล"],
  ["organization", "องค์กร"],
  ["route", "ผู้แนะนำ"],
];
const pageSize = 10;

function Path({ node: n }: { node: NetworkNode }) {
  const owner =
    n.owner && (n.kind === "shared" ? "ประสานผ่าน " : "ผู้ดูแล ") + n.owner;
  return (
    <div className="n-path">
      {n.availability && (
        <Badge
          value={
            n.availability === "ready"
              ? "yes"
              : n.availability === "closed"
                ? "cancelled"
                : "pending"
          }
        >
          {availabilityLabel(n)}
        </Badge>
      )}
      {n.via && (
        <span>
          {n.kind === "route" ? "ประสานผ่าน " : "รู้จักผ่าน "}
          {n.via}
          {n.former ? " (อดีต BD)" : ""}
        </span>
      )}
      {owner && <span>{owner}</span>}
      {n.backupName && <span>สำรอง {n.backupName}</span>}
      {n.lastContact && <span>คุยล่าสุด {fullDate(n.lastContact)}</span>}
    </div>
  );
}

function Result({
  node: n,
  reason,
  select,
  pending,
}: {
  node: NetworkNode;
  reason: string;
  select: (id: string) => void;
  pending?: string;
}) {
  const { d, can } = useOffice();
  const { request } = useNetworkEditor(select);
  const ask = canAskForIntroduction(n, d.context) && can("network.request");
  const evidence = n.events?.find((event) => event.outcome);
  return (
    <article className="n-hit">
      <div>
        <div className="n-type">{combine(nodeLabel(n), n.place)}</div>
        <h3>
          <Anchor
            component="button"
            data-network-id={n.id}
            onClick={() => select(n.id)}
          >
            {combine(nodeTitle(n), n.company)}
          </Anchor>
        </h3>
        {(n.position || reason) && (
          <p>
            {combine(n.position, reason === nodeTitle(n) ? undefined : reason)}
          </p>
        )}
        {evidence && (
          <small className="n-proof">
            {fullDate(evidence.date || evidence.at)} · {evidence.text}
          </small>
        )}
        <Path node={n} />
      </div>
      <div className="n-hit-actions">
        {pending ? (
          <Button onClick={() => select(n.id)}>{pending}</Button>
        ) : ask ? (
          <Button onClick={() => request(n)}>ขอให้ช่วยแนะนำ</Button>
        ) : (
          <Button kind="flat" onClick={() => select(n.id)}>
            {n.central && n.via && n.canRequest ? "ดูวิธีประสาน" : "ดูรายละเอียด"}
            <ArrowRight size={15} />
          </Button>
        )}
      </div>
    </article>
  );
}

export function NetworkSearch({ data, select }: NetworkViewProps) {
  const { can, edit, run, go, d } = useOffice();
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [place, setPlace] = useState("");
  const [owner, setOwner] = useState("");
  const [scope, setScope] = useState("");
  const [kind, setKind] = useState("all");
  const [page, setPage] = useState(1);
  const area = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const resetPage = () => {
    setPage(1);
    area.current?.scrollTo(0, 0);
  };
  const clearFilters = () => {
    setPlace("");
    setOwner("");
    setScope("");
    setKind("all");
    resetPage();
  };
  const submit = (text: string) => {
    setInput(text);
    setTerm(text.trim());
    setKind("all");
    setOwner("");
    resetPage();
    if (text.trim()) field.current?.blur();
    else field.current?.focus();
  };
  const allowed = useMemo(
    () => data.nodes.filter((n) => n.kind !== "referral"),
    [data.nodes],
  );
  const cohorts = useMemo(() => {
    const numbers = new Map(d.courses.map((c) => [c.id, c.number]));
    numbers.set(d.cohort.id, d.cohort.number);
    for (const n of allowed)
      for (const c of n.cohorts ?? []) numbers.set(c.id, c.number);
    return Array.from(numbers).sort((a, b) => a[1] - b[1]);
  }, [allowed, d.courses, d.cohort]);
  const visible = useMemo(
    () =>
      allowed.filter(
        (n) =>
          (!scope ||
            (n.cohorts?.length
              ? n.cohorts.some((c) => c.id === scope)
              : (n.profileCohort ?? d.cohort.id) === scope)) &&
          (!place ||
            n.place === place ||
            n.cohorts?.some(
              (c) => (!scope || scope === c.id) && c.place === place,
            )) &&
          (!owner || [n.owner, n.via, n.backupName].includes(owner)),
      ),
    [allowed, scope, place, owner, d.cohort.id],
  );
  const suggestions = Array.from(
    new Set(
      visible
        .flatMap((n) => [n.name, n.company, n.topic])
        .filter((s): s is string => !!s),
    ),
  );
  const results = useMemo(
    () => (term ? searchNetwork(visible, term) : []),
    [visible, term],
  );
  const selected = results.filter(
    (r) => kind === "all" || nodeType(r.node) === kind,
  );
  const index = Math.max(
    0,
    Math.min(page - 1, Math.ceil(selected.length / pageSize) - 1),
  );
  const filter = !!(scope || place || owner || kind !== "all");
  const pending = new Map<string, string>();
  for (const r of data.requests) {
    if (
      (r.status === "pending" ||
        (r.central && r.status === "accepted" && !r.outcome)) &&
      (!pending.has(r.node) || (r.incoming && r.status === "pending"))
    )
      pending.set(
        r.node,
        r.status === "accepted"
          ? "กำลังประสาน"
          : r.incoming
            ? "รอคุณตอบ"
            : "รอคำตอบ",
      );
  }
  const showGaps = can("network.gap") && !filter && term.length <= 160;
  const record = () =>
    edit({
      title: "บันทึกเรื่องที่ยังหาไม่ได้",
      note: "เก็บเฉพาะบริการและพื้นที่ให้ทีมวางแผนหาผู้ช่วย ไม่ใส่ชื่อหรือข้อมูลติดต่อของสมาชิก",
      initial: { topic: term, place },
      fields: [
        { key: "topic", label: "บริการที่ต้องการ", max: 160 },
        { key: "place", label: "พื้นที่", optional: true, max: 80 },
      ],
      submit: "บันทึกให้ทีม",
      save: (v) => run("network.gap", v),
    });
  return (
    <div ref={area} className="scroll-page n-search" data-start={!term}>
      <section className="n-inner">
        {!term && <h2>ค้นหาคนและองค์กรในเครือข่าย</h2>}
        <form
          role="search"
          className="n-searchbar"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <Autocomplete
            ref={field}
            maxLength={300}
            aria-label="ค้นคน บริษัท หรือเรื่องที่ช่วยได้"
            placeholder="ค้นหาคน บริษัท หรือบริการ"
            value={input}
            leftSection={<Search size={19} aria-hidden />}
            leftSectionWidth={46}
            autoComplete="off"
            data={input.trim() && input !== term ? suggestions : []}
            limit={5}
            onOptionSubmit={submit}
            onChange={(text) => {
              setInput(text);
              if (!text.trim()) submit("");
            }}
            rightSection={
              input ? (
                <ActionIcon aria-label="ล้างคำค้น" onClick={() => submit("")}>
                  <X size={16} />
                </ActionIcon>
              ) : null
            }
          />
          <Button kind="primary" type="submit" disabled={!input.trim()}>
            ค้นหา
          </Button>
        </form>
        <div className="n-filters">
          {cohorts.length > 1 ? (
            <AdminSelect
              aria-label="ขอบเขตรุ่น"
              value={scope}
              onChange={(s) => {
                setScope(s);
                resetPage();
              }}
              size="xs"
              data={[
                { value: "", label: "ทุกรุ่นที่เข้าถึงได้" },
                ...cohorts.map(([value, number]) => ({
                  value,
                  label: "เฉพาะรุ่น " + number,
                })),
              ]}
            />
          ) : (
            !term && <span>รุ่น {d.cohort.number} · ตามสิทธิ์ของคุณ</span>
          )}
          <AdminSelect
            aria-label="พื้นที่ให้บริการ"
            value={place}
            onChange={(s) => {
              setPlace(s);
              resetPage();
            }}
            size="xs"
            searchable
            data={choices(
              allowed.flatMap((n) => [
                n.place,
                ...(n.cohorts ?? []).map((c) => c.place ?? ""),
              ]),
              "ทุกพื้นที่",
            )}
          />
          {term && (
            <AdminSelect
              aria-label="ผู้ประสาน"
              value={owner}
              onChange={(s) => {
                setOwner(s);
                resetPage();
              }}
              size="xs"
              searchable
              data={choices(
                allowed.flatMap((n) => [
                  n.owner,
                  n.via ?? "",
                  n.backupName ?? "",
                ]),
                "ทุกผู้ประสาน",
              )}
            />
          )}
          {filter && (
            <Button kind="flat" onClick={clearFilters}>
              ล้างตัวกรอง
            </Button>
          )}
        </div>
        {term && (
          <>
            <div className="n-groups" aria-label="ประเภทผลค้น">
              {groups.map(([key, label]) => (
                <UnstyledButton
                  key={key}
                  aria-pressed={kind === key}
                  onClick={() => {
                    setKind(key);
                    resetPage();
                  }}
                >
                  {label}
                </UnstyledButton>
              ))}
            </div>
            <div className="n-count" role="status">
              พบ {selected.length.toLocaleString("th-TH")} รายการ
            </div>
            {!selected.length ? (
              <Empty
                icon={SearchX}
                title="ไม่พบในขอบเขตที่ค้น"
                hint="ลองใช้ชื่อบริการหรือพื้นที่อื่น"
                action={
                  <div className="inline-actions">
                    {filter ? (
                      <Button onClick={clearFilters}>ล้างตัวกรอง</Button>
                    ) : (
                      <Button onClick={() => submit("")}>ค้นหาใหม่</Button>
                    )}
                    {showGaps && (
                      <Button onClick={record}>บันทึกเรื่องที่ยังหาไม่ได้</Button>
                    )}
                    <Button
                      kind="quiet"
                      onClick={() => go({ view: "network", tab: "directory" })}
                    >
                      ดูข้อมูลทั้งหมด
                    </Button>
                  </div>
                }
              />
            ) : (
              <div>
                {selected
                  .slice(index * pageSize, (index + 1) * pageSize)
                  .map((hit) => (
                    <Result
                      key={hit.node.id}
                      node={hit.node}
                      reason={hit.reason}
                      select={select}
                      pending={pending.get(hit.node.id)}
                    />
                  ))}
                {selected.length > pageSize && (
                  <Pagination
                    total={Math.ceil(selected.length / pageSize)}
                    value={index + 1}
                    size="sm"
                    my="lg"
                    onChange={(v) => {
                      setPage(v);
                      area.current?.scrollTo(0, 0);
                    }}
                  />
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
