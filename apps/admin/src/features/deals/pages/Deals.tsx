import {
  closed,
  dealBucket,
  matchesDeal,
  type DealBucket,
  type DealFilter,
} from "../lib/filter";
import { BriefSummary, DealBriefFields } from "@/components/ui/DealBriefFields";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { AdminDate } from "@/components/ui/AdminDate";
import { useSearchParams } from "react-router";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Drawer,
  Group,
  Modal,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
  Anchor as MantineAnchor,
} from "@mantine/core";

import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  CheckCircle2,
  Circle,
  CircleDashed,
  Columns3,
  Handshake,
  List,
  Mail,
  PauseCircle,
  Phone,
  Search,
  UserRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { Deal, Detail } from "@/api/cohortTypes";
import { useWorkClock } from "@/hooks/useWorkClock";
import { dates, bangkok } from "@/shared/dates";
import { message, submit } from "@/api/staffApi";
import "./deals.css";

const stages = {
  new: { label: "รอติดต่อ", icon: CircleDashed },
  contacted: { label: "ติดต่อแล้ว", icon: Circle },
  negotiating: { label: "กำลังเจรจา", icon: Handshake },
  won: { label: "ปิดดีลสำเร็จ", icon: CheckCircle2 },
  lost: { label: "ยุติดีล", icon: XCircle },
} satisfies Record<Deal["stage"], { label: string; icon: LucideIcon }>;
type Stage = Deal["stage"];
const order = Object.keys(stages) as Stage[];
const buckets = {
  new: stages.new,
  "other-new": { label: "รอ BD คนอื่นติดต่อ", icon: UserRound },
  contacted: stages.contacted,
  negotiating: stages.negotiating,
  paused: { label: "พักติดตาม", icon: PauseCircle },
  won: stages.won,
  lost: stages.lost,
} satisfies Record<DealBucket, { label: string; icon: LucideIcon }>;
const columns = Object.keys(buckets) as DealBucket[];
const filters: DealFilter[] = [
  "",
  "due",
  "new",
  "other-new",
  "contacted",
  "negotiating",
  "paused",
  "closed",
  "won",
  "lost",
];
function filterLabel(s: DealFilter) {
  switch (s) {
    case "":
      return "ทั้งหมด";
    case "due":
      return "ถึงนัดติดตาม";
    case "closed":
      return "ปิดแล้ว";
    default:
      return buckets[s].label;
  }
}
const activities: Record<string, string> = {
  "deal.referred": "ทีมดูแลส่งต่อให้ BD",
  "deal.updated": "อัปเดตข้อมูลและนัดติดตาม",
  "deal.new": "รับดีลไว้ติดตาม",
  "deal.claimed": "รับดีลไว้ติดตาม",
  "deal.transfer": "เปลี่ยนผู้รับผิดชอบ",
  "deal.transferred": "เปลี่ยนผู้รับผิดชอบ",
  ...Object.fromEntries(
    order.filter((s) => s !== "new").map((s) => ["deal." + s, stages[s].label]),
  ),
};

type Patch =
  | { stage: Stage; brief?: Deal["brief"]; nextStep: string; nextAt?: string }
  | { stage: "transfer"; ownerId: string; reason?: string };
type ViewProps = { rows: Deal[]; open: (d: Deal) => void };
const ownerName = (d: Deal) => (d.mine ? "ฉัน" : (d.owner ?? "ยังไม่มีผู้ดูแล"));
const stamp = (date: string) => dates.format(new Date(date));

function Status({ stage }: { stage: DealBucket }) {
  const { label, icon: Icon } = buckets[stage];
  return (
    <span className="bd-status" data-stage={stage}>
      <Icon size={14} />
      {label}
    </span>
  );
}
function Contact({ contact }: { contact: string }) {
  if (!contact) return null;
  const email = contact.includes("@");
  return (
    <MantineAnchor
      className="bd-contact"
      href={(email ? "mailto:" : "tel:") + contact}
    >
      {email ? <Mail size={14} /> : <Phone size={14} />}
      {contact}
    </MantineAnchor>
  );
}

function DealTable({ rows, open }: ViewProps) {
  return (
    <Table className="bd-table" highlightOnHover aria-label="รายการดีล">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>หัวข้อและขั้นตอนถัดไป</Table.Th>
          <Table.Th>ผู้ติดต่อ</Table.Th>
          <Table.Th>สถานะ</Table.Th>
          <Table.Th>ผู้รับผิดชอบ</Table.Th>
          <Table.Th>อัปเดตล่าสุด</Table.Th>
          <Table.Th ta="right">ดำเนินการ</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((d) => {
          const edit = d.canEdit && !closed(d.stage);
          return (
            <Table.Tr key={d.id}>
              <Table.Td>
                <UnstyledButton
                  type="button"
                  className="bd-topic"
                  onClick={() => open(d)}
                >
                  {d.topic}
                </UnstyledButton>
                {!closed(d.stage) && d.nextAt && (
                  <div className="bd-secondary">ติดตาม {stamp(d.nextAt)}</div>
                )}
                {d.nextStep && <div className="bd-secondary">{d.nextStep}</div>}
              </Table.Td>
              <Table.Td>
                <div>{d.displayName}</div>
                <Contact contact={d.contact} />
              </Table.Td>
              <Table.Td>
                <Status stage={dealBucket(d)} />
              </Table.Td>
              <Table.Td>
                <span className="bd-owner">
                  <UserRound size={14} />
                  {ownerName(d)}
                </span>
              </Table.Td>
              <Table.Td>
                <time dateTime={d.updatedAt} className="bd-secondary">
                  {stamp(d.updatedAt)}
                </time>
              </Table.Td>
              <Table.Td ta="right">
                <Button
                  variant={edit && !d.owner ? "filled" : "default"}
                  size="xs"
                  radius={6}
                  onClick={() => open(d)}
                >
                  {!edit ? "ดูดีล" : !d.owner ? "รับดีล" : "อัปเดตดีล"}
                </Button>
              </Table.Td>
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}

function Board({ rows, open, filter }: ViewProps & { filter: DealFilter }) {
  const shown = columns.filter(
    (s) => rows.some((d) => dealBucket(d) === s) || (!filter && s in stages),
  );
  return (
    <div className="bd-board" data-filtered={shown.length === 1}>
      {shown.map((s) => {
        const list = rows.filter((row) => dealBucket(row) === s);
        return (
          <section className="bd-column" key={s}>
            <h3>
              <Status stage={s} />
              {list.length}
            </h3>
            {!list.length && <div className="bd-secondary">ยังไม่มีดีล</div>}
            {list.map((d) => (
              <UnstyledButton
                key={d.id}
                type="button"
                className="bd-card"
                onClick={() => open(d)}
              >
                <strong>{d.topic}</strong>
                {!closed(d.stage) && d.nextAt && (
                  <span className="bd-secondary">ติดตาม {stamp(d.nextAt)}</span>
                )}
                <span>{d.displayName}</span>
                {d.nextStep && (
                  <span className="bd-secondary">{d.nextStep}</span>
                )}
                <span className="bd-owner">
                  <UserRound size={14} />
                  {ownerName(d)}
                </span>
              </UnstyledButton>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function DealDrawer({
  deal,
  data,
  done,
  close,
}: {
  deal: Deal;
  data: Detail;
  done: (result: string) => void;
  close: () => void;
}) {
  const cache = useQueryClient();
  const [version, setVersion] = useState(deal.version);
  const [stage, setStage] = useState<Stage>(deal.stage);
  const [note, setNote] = useState("");
  const [brief, setBrief] = useState<Deal["brief"]>();
  const [reason, setReason] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [action, setAction] = useState<"edit" | "transfer">(
    deal.canEdit ? "edit" : "transfer",
  );
  const [discard, setDiscard] = useState(false);
  const save = useMutation({
    mutationFn: (patch: Patch) =>
      submit(
        "/cohorts/" + data.id + "/deals/" + deal.id,
        { version, ...patch },
        "PATCH",
      ),
    onSuccess: async (_, patch) => {
      await cache.invalidateQueries({ queryKey: ["cohorts"] });
      done(
        patch.stage === "transfer"
          ? "ส่งต่อดีลแล้ว"
          : !deal.owner
            ? "รับดีลไว้ติดตามแล้ว"
            : "บันทึกดีลแล้ว · " + stages[patch.stage].label,
      );
    },
    onError: () => void cache.invalidateQueries({ queryKey: ["cohorts"] }),
  });
  const stale = version !== deal.version && !save.isPending;
  const editable = !closed(deal.stage) && (deal.canEdit || deal.canTransfer);
  const candidates = (data.dealOwners ?? []).filter(
    (c) => c.contact !== deal.owner,
  );
  const transfer = action === "transfer";
  const history = deal.history ?? [];
  function requestClose() {
    if (save.isPending) return;
    if (
      note.trim() ||
      ownerId ||
      brief ||
      reason.trim() ||
      stage !== deal.stage
    )
      setDiscard(true);
    else close();
  }
  return (
    <Drawer
      opened
      onClose={requestClose}
      closeOnEscape={!discard}
      trapFocus={!discard}
      title="รายละเอียดดีล"
      size="min(460px, 100vw)"
      padding="md"
      classNames={{ body: "bd-detail" }}
    >
      <Stack gap="md">
        <h2>{deal.topic}</h2>
        <dl>
          <dt>เลขอ้างอิง</dt>
          <dd style={{ overflowWrap: "anywhere" }}>{deal.id}</dd>
          {!closed(deal.stage) && deal.nextAt && (
            <>
              <dt>นัดติดตาม</dt>
              <dd>{stamp(deal.nextAt)}</dd>
            </>
          )}
          <dt>สถานะ</dt>
          <dd>
            <Status stage={dealBucket(deal)} />
          </dd>
          <dt>ผู้ติดต่อ</dt>
          <dd>
            {deal.displayName}
            <br />
            <Contact contact={deal.contact} />
            {!deal.paused && !deal.mine && (
              <Text size="sm" c="dimmed">
                {!deal.owner
                  ? "รับดีลเพื่อดูช่องทางติดต่อและประวัติ"
                  : "ผู้รับผิดชอบดีลเท่านั้นที่ดูช่องทางติดต่อและประวัติได้"}
              </Text>
            )}
          </dd>
          <dt>ผู้รับผิดชอบ</dt>
          <dd>{ownerName(deal)}</dd>
          {deal.nextStep && (
            <>
              <dt>{closed(deal.stage) ? "ผลการปิดดีล" : "ขั้นตอนถัดไป"}</dt>
              <dd>{deal.nextStep}</dd>
            </>
          )}
        </dl>
        <BriefSummary value={deal.brief} />
        {deal.paused ? (
          <Alert color="orange">
            {closed(deal.stage)
              ? "ดีลนี้ปิดแล้ว ข้อมูลผู้ติดต่อถูกซ่อนระหว่างพักสิทธิ์การเรียน"
              : "พักการติดตามระหว่างพักสิทธิ์การเรียน ระบบเก็บข้อมูลเดิมไว้"}
          </Alert>
        ) : stale ? (
          <Alert color="orange">
            ข้อมูลมีการเปลี่ยนแปลง ตรวจสอบรายละเอียดล่าสุดด้านบนก่อนทำต่อ
            <Button
              variant="white"
              size="sm"
              mt="xs"
              onClick={() => {
                setVersion(deal.version);
                setBrief(undefined);
                setReason("");
                setStage(deal.stage);
                setAction(deal.canEdit ? "edit" : "transfer");
                setOwnerId("");
                save.reset();
              }}
            >
              ใช้ข้อมูลล่าสุด
            </Button>
          </Alert>
        ) : editable ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (save.isPending) return;
              if (transfer) {
                if (
                  deal.canTransfer &&
                  candidates.some((c) => c.id === ownerId)
                )
                  save.mutate({
                    stage: "transfer",
                    ownerId,
                    reason: reason.trim() || undefined,
                  });
              } else if (deal.canEdit && note.trim().length >= 2) {
                const nextAt = new FormData(e.currentTarget).get("nextAt");
                save.mutate({
                  stage,
                  nextStep: note.trim(),
                  brief,
                  nextAt: nextAt ? bangkok(nextAt) : undefined,
                });
              }
            }}
          >
            <Stack gap="sm">
              {deal.canEdit && deal.canTransfer && (
                <SegmentedControl
                  fullWidth
                  aria-label="จัดการดีล"
                  value={action}
                  onChange={setAction}
                  data={[
                    { label: "อัปเดตดีล", value: "edit" },
                    { label: "เปลี่ยนผู้ดูแล", value: "transfer" },
                  ]}
                  disabled={save.isPending}
                />
              )}
              {transfer ? (
                <>
                  {" "}
                  <AdminSelect
                    name="ownerId"
                    label="ผู้รับผิดชอบคนใหม่"
                    required
                    data={[
                      { value: "", label: "เลือกผู้ดูแล" },
                      ...candidates.map((c) => ({
                        label: c.contact,
                        value: c.id,
                      })),
                    ]}
                    value={ownerId}
                    onChange={(nextValue) => setOwnerId(nextValue)}
                    disabled={!candidates.length || save.isPending}
                    description={
                      candidates.length
                        ? "ผู้ดูแลคนใหม่จะเป็นคนอัปเดตดีลนี้ต่อ"
                        : "ยังไม่มีเจ้าหน้าที่ BD คนอื่นที่รับดีลในรุ่นนี้ได้"
                    }
                  />
                  <Textarea
                    label="เหตุผลที่ส่งต่อ"
                    minLength={2}
                    maxLength={250}
                    value={reason}
                    onChange={(e) => setReason(e.currentTarget.value)}
                  />
                </>
              ) : (
                <>
                  <AdminSelect
                    name="stage"
                    label="สถานะที่จะบันทึก"
                    value={stage}
                    disabled={save.isPending || !deal.owner}
                    data={order
                      .filter((s) =>
                        !deal.owner
                          ? s === deal.stage
                          : s !== "new" || deal.stage === "new",
                      )
                      .map((s) => ({
                        value: s,
                        label:
                          s === "new"
                            ? deal.owner
                              ? "ยังไม่ได้ติดต่อ"
                              : "รับไว้ติดตาม · ยังไม่ได้ติดต่อ"
                            : stages[s].label,
                      }))}
                    onChange={(nextValue) => {
                      const next = nextValue as Stage;
                      if (closed(next) !== closed(stage)) setNote("");
                      setStage(next);
                    }}
                  />
                  {!closed(stage) && (
                    <AdminDate
                      name="nextAt"
                      withTime
                      label="นัดติดตามครั้งถัดไป (เวลาไทย)"
                      description="เว้นว่างเมื่อไม่มีนัดต่อ"
                      defaultValue={
                        deal.nextAt && Date.parse(deal.nextAt) > Date.now()
                          ? new Date(Date.parse(deal.nextAt) + 7 * 3600000)
                              .toISOString()
                              .slice(0, 16)
                          : ""
                      }
                    />
                  )}
                  <Textarea
                    required
                    name="nextStep"
                    label={
                      stage === "lost"
                        ? "เหตุผลที่ยุติดีล"
                        : stage === "won"
                          ? "ผลที่ตกลง"
                          : "ขั้นตอนถัดไป"
                    }
                    rows={2}
                    minLength={2}
                    maxLength={250}
                    value={note}
                    onChange={(e) => setNote(e.currentTarget.value)}
                    disabled={save.isPending}
                    description="ระบุ 2–250 ตัวอักษร"
                  />
                  {deal.owner && (
                    <DealBriefFields
                      value={brief ?? deal.brief ?? {}}
                      onChange={setBrief}
                    />
                  )}
                  {closed(stage) && (
                    <Alert color="orange">เมื่อปิดดีลแล้วจะไม่สามารถแก้ไขได้อีก</Alert>
                  )}
                </>
              )}
              {save.error && <Alert color="red">{message(save.error)}</Alert>}
              <Button
                type="submit"
                size="sm"
                loading={save.isPending}
                disabled={
                  transfer
                    ? !candidates.some((c) => c.id === ownerId)
                    : note.trim().length < 2 ||
                      (!!brief?.budget && !brief.currency)
                }
                color={!transfer && stage === "lost" ? "red" : undefined}
              >
                {transfer
                  ? "ยืนยันเปลี่ยนผู้ดูแล"
                  : stage === "won"
                    ? "ยืนยันปิดดีลสำเร็จ"
                    : stage === "lost"
                      ? "ยืนยันยุติดีล"
                      : "บันทึกดีล"}
              </Button>
            </Stack>
          </form>
        ) : (
          <Text size="sm" c="dimmed">
            {closed(deal.stage) ? "ดีลนี้ปิดแล้ว" : "เฉพาะผู้ดูแลดีลนี้เท่านั้นที่แก้ไขได้"}
          </Text>
        )}
        <section className="bd-history">
          <h3>ประวัติดีล</h3>
          <ol>
            {history.map((item, i) => (
              <li key={item.occurredAt + i}>
                <Stack gap={2}>
                  <span>
                    {activities[item.action] ?? "อัปเดตดีล"}
                    {item.who && " · " + item.who}
                  </span>
                  {item.owner && item.previousOwner !== item.owner && (
                    <Text size="xs">
                      {item.previousOwner
                        ? item.previousOwner + " → "
                        : "ผู้รับผิดชอบ · "}
                      {item.owner}
                    </Text>
                  )}
                  {item.outcome && <Text size="sm">{item.outcome}</Text>}
                  {item.nextStep && <Text size="sm">{item.nextStep}</Text>}
                  {item.nextAt && (
                    <Text size="xs">นัด {stamp(item.nextAt)}</Text>
                  )}
                </Stack>
                <time dateTime={item.occurredAt}>{stamp(item.occurredAt)}</time>
              </li>
            ))}
            {deal.createdAt &&
              !history.some((h) => h.action === "deal.referred") && (
                <li>
                  ทีมดูแลส่งต่อให้ BD
                  <time dateTime={deal.createdAt}>{stamp(deal.createdAt)}</time>
                </li>
              )}
          </ol>
        </section>
      </Stack>
      {discard && (
        <Modal
          opened
          title="ทิ้งข้อมูลที่ยังไม่ได้บันทึกหรือไม่"
          onClose={() => setDiscard(false)}
          size="sm"
        >
          <Group justify="flex-end" gap={8}>
            <Button
              size="sm"
              variant="default"
              onClick={() => setDiscard(false)}
            >
              แก้ไขต่อ
            </Button>
            <Button size="sm" color="red" onClick={close}>
              ทิ้งข้อมูล
            </Button>
          </Group>
        </Modal>
      )}
    </Drawer>
  );
}

export function Deals({ data }: { data: Detail }) {
  const [selected, select] = useState("");
  const trigger = useRef<HTMLElement | null>(null);
  const [params, changeParams] = useSearchParams();
  const now = useWorkClock();
  const filter = filters.find((v) => v === params.get("filter")) ?? "";
  function setStage(value: DealFilter) {
    const updated = new URLSearchParams(params);
    if (value) updated.set("filter", value);
    else updated.delete("filter");
    changeParams(updated, { replace: true });
  }
  const [owner, setOwner] = useState("");
  const [view, setView] = useState<"list" | "board">("list");
  const [query, search] = useState("");
  const [oldest, sort] = useState(false);
  const [notice, setNotice] = useState("");
  const deal = data.deals.find((d) => d.id === selected);
  const q = query.toLowerCase().trim();
  const matching = data.deals.filter(
    (d) =>
      (!owner ||
        owner === (d.mine ? "mine" : d.owner ? "others" : "unassigned")) &&
      [
        d.id,
        d.topic,
        d.displayName,
        d.contact,
        d.owner,
        d.nextStep,
        d.brief?.company,
        d.brief?.industry,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const rows = matching
    .filter((d) => matchesDeal(d, filter, now))
    .sort(
      (a, b) =>
        (oldest ? 1 : -1) * (Date.parse(a.updatedAt) - Date.parse(b.updatedAt)),
    );
  function closeDrawer() {
    select("");
    trigger.current?.focus({ preventScroll: true });
  }
  function open(d: Deal) {
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setNotice("");
    select(d.id);
  }
  return (
    <div className="bd-workspace">
      <div className="bd-toolbar">
        <SegmentedControl
          aria-label="มุมมองดีล"
          miw={180}
          value={view}
          onChange={setView}
          size="sm"
          radius={7}
          data={[
            {
              label: (
                <Group gap={6} wrap="nowrap" justify="center">
                  <List size={15} />
                  รายการ
                </Group>
              ),
              value: "list",
            },
            {
              label: (
                <Group gap={6} wrap="nowrap" justify="center">
                  <Columns3 size={15} />
                  บอร์ด
                </Group>
              ),
              value: "board",
            },
          ]}
        />
        <TextInput
          aria-label="ค้นหาดีล"
          placeholder="ค้นหาดีล ชื่อ หรือช่องทางติดต่อ"
          leftSection={<Search size={16} />}
          value={query}
          onChange={(e) => search(e.currentTarget.value)}
          type="search"
          className="bd-search"
        />
        <AdminSelect
          aria-label="กรองผู้รับผิดชอบ"
          value={owner}
          onChange={(nextValue) => setOwner(nextValue)}
          data={[
            { value: "", label: "ผู้ดูแลทั้งหมด" },
            { value: "mine", label: "ดีลของฉัน" },
            { value: "unassigned", label: "ยังไม่มีผู้ดูแล" },
            { value: "others", label: "ดีลของคนอื่น" },
          ]}
        />
        <Button
          size="sm"
          variant="default"
          onClick={() => sort(!oldest)}
          leftSection={
            oldest ? (
              <ArrowUpNarrowWide size={15} />
            ) : (
              <ArrowDownWideNarrow size={15} />
            )
          }
        >
          {oldest ? "เก่าสุดก่อน" : "ล่าสุดก่อน"}
        </Button>
      </div>
      <div className="bd-stages" role="group" aria-label="กรองดีล">
        {filters.map((s) => {
          const count = matching.filter((d) => matchesDeal(d, s, now)).length;
          if (s !== filter && !count && (s === "due" || s === "other-new"))
            return null;
          if (
            (s === "won" || s === "lost") &&
            !["closed", "won", "lost"].includes(filter)
          )
            return null;
          return (
            <UnstyledButton
              type="button"
              key={s}
              aria-pressed={filter === s}
              onClick={() => setStage(s)}
            >
              {filterLabel(s)}
              <span>{count}</span>
            </UnstyledButton>
          );
        })}
      </div>
      {notice && (
        <Alert
          color="teal"
          role="status"
          withCloseButton
          onClose={() => setNotice("")}
        >
          {notice}
        </Alert>
      )}
      {!rows.length ? (
        <Stack align="center" gap={8} py={40}>
          <Handshake size={24} color="#67707f" />
          <Text fw={600} size="sm">
            {!data.deals.length ? "ยังไม่มีดีลในรุ่นนี้" : "ไม่พบดีลตามเงื่อนไข"}
          </Text>
          {!data.deals.length ? (
            <Text size="sm" ta="center" c="dimmed">
              ดีลจะเข้าคิวเมื่อทีมดูแลส่งต่อผู้เรียนที่ตกลงให้ติดต่อ
            </Text>
          ) : (
            <Button
              size="sm"
              variant="light"
              onClick={() => {
                setStage("");
                setOwner("");
                search("");
              }}
            >
              ล้างตัวกรอง
            </Button>
          )}
        </Stack>
      ) : view === "board" ? (
        <Board rows={rows} open={open} filter={filter} />
      ) : (
        <DealTable rows={rows} open={open} />
      )}
      {deal && (
        <DealDrawer
          key={deal.id}
          data={data}
          deal={deal}
          close={closeDrawer}
          done={(result) => {
            closeDrawer();
            setNotice(result);
          }}
        />
      )}
    </div>
  );
}
