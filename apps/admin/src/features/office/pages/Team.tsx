import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Anchor,
  Badge as Count,
  Group,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
  UnstyledButton,
} from "@mantine/core";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Columns3,
  Link2,
  LockKeyhole,
  MessageSquare,
  Plus,
  Send,
  X,
} from "lucide-react";
import type {
  BoardJob,
  InternalMessage,
  TeamData,
  TeamPeer,
} from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import {
  Avatar,
  Button,
  Empty,
  Header,
  IconButton,
  SearchBox,
  Tabs,
} from "../components/Controls";
import { byId, dateTime, useOffice } from "../lib/context";
import { useDraft } from "../lib/drafts";
import "./team.css";

const states = {
  pending: "รอรับงาน",
  doing: "กำลังทำ",
  done: "เสร็จแล้ว",
  cancelled: "ยกเลิกแล้ว",
};
const other = (t: TeamData, item: BoardJob | InternalMessage) =>
  item.from === t.me ? item.to : item.from;
const title = (p: TeamPeer) =>
  p.name + " · " + p.title + (p.team ? " · " + p.team : "");
const updated = (item: BoardJob | InternalMessage) =>
  item.kind === "job" ? item.closed || item.accepted || item.at : item.at;

function useAssign(t: TeamData) {
  const { d, edit, run, patch, q, can } = useOffice();
  return (recipient?: TeamPeer, caseId = q.from) => {
    if (!can("internal.create")) return;
    const targets = t.peers.filter(
      (p) => p.assignable && (!caseId || p.sharedCases.includes(caseId)),
    );
    if (!targets.length) return;
    const ticket = d.cases.find((c) => c.canOpen && c.id === caseId);
    edit({
      title: "มอบงานภายใน",
      note: ticket
        ? "อ้างอิงเคส " + ticket.ref + " · เจ้าของเคสยังเป็นคนเดิม"
        : "ผู้มอบและผู้รับจะเห็นงานนี้ในแชตส่วนตัวและบนบอร์ด",
      initial: { to: recipient?.id || "" },
      fields: [
        {
          key: "to",
          label: "ผู้รับงาน",
          type: "select",
          placeholder: "เลือกเจ้าหน้าที่",
          options: targets.map((p) => ({ value: p.id, label: title(p) })),
        },
        {
          key: "text",
          label: "งานที่ต้องทำ",
          type: "textarea",
          placeholder: "ระบุสิ่งที่ต้องทำและผลที่ต้องการ",
          max: 250,
        },
        {
          key: "due",
          label: "กำหนดเสร็จ (เวลาไทย)",
          type: "time",
          optional: true,
        },
      ],
      submit: "มอบงาน",
      save: async (v) => {
        const result = await run("internal.create", { ...v, caseId });
        if (result)
          patch(
            {
              from: undefined,
              owner: q.tab === "board" ? undefined : String(v.to),
              filter: undefined,
              id: undefined,
            },
            true,
          );
        return result;
      },
    });
  };
}

function CaseLink({ id }: { id: string }) {
  const { d, go } = useOffice();
  const ticket = d.cases.find((c) => c.id === id && c.canOpen);
  return ticket ? (
    <Anchor
      component="button"
      type="button"
      onClick={() => go({ view: "cases", id })}
    >
      <Link2 size={14} /> เปิดเคส {ticket.ref}
    </Anchor>
  ) : null;
}

function Job({
  job,
  t,
  inline = false,
  selected = false,
}: {
  job: BoardJob;
  t: TeamData;
  inline?: boolean;
  selected?: boolean;
}) {
  const { go, edit, busy, run, can } = useOffice();
  const peer = byId(t.peers, other(t, job));
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!selected || !card.current) return;
    card.current.focus({ preventScroll: true });
    card.current.scrollIntoView({ block: "center", inline: "nearest" });
  }, [selected]);
  if (!peer) return null;
  const mine = job.to === t.me;
  const active = !job.closed;
  const overdue = active && job.due && Date.parse(job.due) < Date.now();
  const move = (next: "done" | "cancelled") => {
    const done = next === "done";
    edit({
      title: done ? "แจ้งผลงาน" : "ยกเลิกงานภายใน",
      note: job.text + " · " + peer.name,
      fields: [
        {
          key: "result",
          label: done ? "ผลที่ได้" : "เหตุผลที่ยกเลิก",
          type: "textarea",
          max: 1000,
        },
      ],
      danger: !done,
      submit: done ? "บันทึกผลและปิดงาน" : "ยืนยันยกเลิกงาน",
      save: (v) =>
        run("internal.move", { id: job.id, state: job.state, next, ...v }),
    });
  };
  return (
    <Paper
      withBorder
      p="sm"
      radius="md"
      className="team-job"
      ref={card}
      tabIndex={selected ? -1 : undefined}
      data-selected={selected || undefined}
      role="group"
      aria-label={job.text}
      aria-current={selected || undefined}
    >
      <Stack gap={6}>
        <Group gap={6} justify="space-between">
          <Text size="xs" c="dimmed">
            {inline ? (
              <>
                <ClipboardList size={14} /> {mine ? "มอบให้ฉัน" : "ฉันมอบงาน"}
              </>
            ) : mine ? (
              "จาก " + peer.name
            ) : (
              "ให้ " + peer.name
            )}
          </Text>
          {(inline || job.closed) && (
            <Count
              color={job.state === "done" ? "green" : "gray"}
              variant="light"
              tt="none"
            >
              {states[job.state]}
            </Count>
          )}
        </Group>
        <Text size="sm" fw={550} className="team-body">
          {job.text}
        </Text>
        {job.caseId && <CaseLink id={job.caseId} />}
        {job.due && (
          <Text size="xs" c={overdue ? "red" : "dimmed"}>
            {overdue ? "เกินกำหนด" : "กำหนดเสร็จ"} · {dateTime(job.due)}
          </Text>
        )}
        {job.result && (
          <Text size="sm" className="team-body">
            {job.state === "done" ? "ผลที่ได้" : "เหตุผล"} · {job.result}
          </Text>
        )}
        <Text size="xs" c="dimmed">
          {job.closed ? "ปิดเมื่อ" : job.accepted ? "รับเมื่อ" : "มอบเมื่อ"}{" "}
          {dateTime(updated(job))}
        </Text>
        <Group justify="space-between" gap="xs">
          {!inline && (
            <Button
              kind="flat"
              icon={MessageSquare}
              onClick={() => go({ view: "team", tab: "chat", owner: peer.id })}
            >
              คุยกับ{mine ? "ผู้มอบ" : "ผู้รับ"}
            </Button>
          )}
          {mine && active && (
            <Button
              kind="primary"
              icon={Check}
              disabled={busy}
              onClick={() =>
                job.state === "pending"
                  ? void run("internal.move", {
                      id: job.id,
                      state: job.state,
                      next: "doing",
                    })
                  : move("done")
              }
            >
              {job.state === "pending" ? "รับงาน" : "แจ้งผลงาน"}
            </Button>
          )}
          {!mine && active && peer.assignable && can("internal.create") && (
            <Button
              kind="quiet"
              disabled={busy}
              onClick={() => move("cancelled")}
            >
              ยกเลิกงาน
            </Button>
          )}
        </Group>
      </Stack>
    </Paper>
  );
}

function Board({ t }: { t: TeamData }) {
  const { q, patch, can } = useOffice();
  const assign = useAssign(t);
  const filter = q.filter || "all";
  const jobs = t.jobs.filter((j) =>
    filter === "mine"
      ? j.to === t.me
      : filter === "sent"
        ? j.from === t.me
        : filter === "late"
          ? !!j.due && !j.closed && Date.parse(j.due) < Date.now()
          : true,
  );
  const columns = [
    { label: "รอรับงาน", list: jobs.filter((x) => x.state === "pending") },
    { label: "กำลังทำ", list: jobs.filter((x) => x.state === "doing") },
    { label: "ปิดแล้ว", list: jobs.filter((x) => !!x.closed) },
  ];
  const permitted = t.peers.some(
    (p) => p.assignable && (!q.from || p.sharedCases.includes(q.from)),
  );
  return (
    <div className="team-board">
      <Group justify="space-between" p="sm" gap="xs">
        <SegmentedControl
          size="xs"
          value={filter}
          onChange={(s) => patch({ filter: s, id: undefined }, true)}
          data={[
            { value: "all", label: "ทั้งหมด" },
            { value: "mine", label: "ฉันรับ" },
            ...(can("internal.create")
              ? [{ value: "sent", label: "ฉันมอบ" }]
              : []),
            { value: "late", label: "เกินกำหนด" },
          ]}
        />
        {can("internal.create") && (
          <Button
            kind="primary"
            icon={Plus}
            onClick={() => assign()}
            disabled={!permitted}
          >
            มอบงาน{q.from ? "จากเคสนี้" : ""}
          </Button>
        )}
      </Group>
      {q.from && !permitted && (
        <Text size="sm" px="md" pb="sm">
          ไม่มีผู้รับงานที่เปิดเคสนี้ได้
        </Text>
      )}
      {q.id && !jobs.some((job) => job.id === q.id) && (
        <Text role="status" size="sm" c="dimmed" px="md" pb="sm">
          ไม่พบงานนี้ในรายการที่คุณเปิดได้
        </Text>
      )}
      <div className="team-columns">
        {columns.map(({ label, list }) => (
          <section key={label} aria-label={label}>
            <Group gap="xs" mb="sm">
              <h3>{label}</h3>
              <Count variant="light" color="gray">
                {list.length}
              </Count>
            </Group>
            <Stack gap="xs">
              {list
                .sort((a, b) =>
                  a.closed && b.closed
                    ? b.closed.localeCompare(a.closed)
                    : (a.due || "Z").localeCompare(b.due || "Z"),
                )
                .map((j) => (
                  <Job key={j.id} job={j} t={t} selected={j.id === q.id} />
                ))}
              {!list.length && (
                <Text size="sm" c="dimmed">
                  ยังไม่มีงานในขั้นนี้
                </Text>
              )}
            </Stack>
          </section>
        ))}
      </div>
    </div>
  );
}
function Thread({ t, peer }: { t: TeamData; peer: TeamPeer }) {
  const { q, patch, busy, d, run } = useOffice();
  const assign = useAssign(t);
  const draft = useDraft("internal", JSON.stringify([peer.id, q.from || ""]), {
    text: "",
    caseId: "",
  });
  const caseId = q.from || draft.value.caseId || undefined;
  const unavailable = !!caseId && !peer.sharedCases.includes(caseId);
  const entries = [...t.messages, ...t.jobs]
    .filter((i) => other(t, i) === peer.id)
    .sort((a, b) => updated(a).localeCompare(updated(b)));
  const unread = t.messages
    .filter((i) => i.to === t.me && i.from === peer.id && !i.read)
    .slice(0, 100)
    .map((i) => i.id)
    .join(",");
  const reading = useRef("");
  useEffect(() => {
    if (!unread || busy || document.hidden || reading.current === unread)
      return;
    reading.current = unread;
    void run("internal.read", { ids: unread.split(",") });
  }, [busy, unread, run]);
  const log = useRef<HTMLDivElement>(null);
  const latest = entries.at(-1)?.id;
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [latest]);
  const input = useRef<HTMLTextAreaElement>(null);
  const send = async () => {
    if (busy || unavailable || (!draft.value.text.trim() && !caseId)) return;
    const result = await run("internal.send", {
      to: peer.id,
      text: draft.value.text,
      caseId,
    });
    if (result) {
      draft.reset();
      if (q.from) patch({ from: undefined }, true);
      input.current?.focus();
    }
  };
  const options = d.cases.filter(
    (c) => c.canOpen && peer.sharedCases.includes(c.id),
  );
  return (
    <section className="team-thread" aria-label={"แชตกับ " + peer.name}>
      <div className="team-target">
        <div className="team-back">
          <IconButton
            icon={ArrowLeft}
            title="รายชื่อเจ้าหน้าที่"
            onClick={() => patch({ owner: undefined })}
          />
        </div>
        <div className="team-identity">
          <Text size="sm" fw={600}>
            {peer.name}
          </Text>
          <Text size="xs" c="dimmed">
            {peer.title}
            {peer.team ? " · " + peer.team : ""}
          </Text>
        </div>
        {peer.assignable && (
          <Button
            icon={Plus}
            disabled={unavailable}
            onClick={() => assign(peer, caseId)}
          >
            มอบงาน
          </Button>
        )}
      </div>
      <div ref={log} role="log" aria-label="ข้อความภายใน" className="team-log">
        {!entries.length && (
          <Empty
            icon={LockKeyhole}
            title="เริ่มคุยกับเจ้าหน้าที่"
            hint="เฉพาะคุณและคู่สนทนาในรุ่นนี้เห็นข้อความนี้"
          />
        )}
        {entries.map((i) => (
          <div
            key={i.id}
            className={"team-item" + (i.from === t.me ? " team-sent" : "")}
          >
            {i.kind === "job" ? (
              <Job job={i} t={t} inline />
            ) : (
              <>
                <div className="team-note">
                  {i.text && <p className="team-body">{i.text}</p>}
                  {i.caseId && <CaseLink id={i.caseId} />}
                </div>
                <small>
                  {dateTime(i.at)}
                  {i.from === t.me && (i.read ? " · อ่านแล้ว" : " · ส่งแล้ว")}
                </small>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="team-compose">
        {!q.from && caseId && (
          <Group gap="xs">
            {unavailable ? (
              <Text size="sm" c="red">
                สิทธิ์เข้าถึงเคสเปลี่ยนไป ตรวจร่างก่อนส่ง
              </Text>
            ) : (
              <CaseLink id={caseId} />
            )}
            <IconButton
              icon={X}
              title="นำเคสออก"
              onClick={() => draft.update({ caseId: "" })}
            />
          </Group>
        )}
        {!caseId && options.length > 0 && (
          <AdminSelect
            aria-label="แนบเคสที่ทั้งคู่เปิดได้"
            searchable
            value=""
            placeholder="แนบเคสที่ทั้งคู่เปิดได้"
            data={options.map((c) => ({
              value: c.id,
              label: c.ref + " · " + c.subject,
            }))}
            onChange={(id) => id && draft.update({ caseId: id })}
            className="compact-select"
          />
        )}
        <Group gap="xs" wrap="nowrap" align="end">
          <Textarea
            ref={input}
            aria-label="พิมพ์ข้อความภายใน"
            placeholder="พิมพ์ข้อความภายในทีม"
            autosize
            minRows={2}
            maxRows={5}
            maxLength={3000}
            value={draft.value.text}
            onChange={(e) => draft.update({ text: e.currentTarget.value })}
            readOnly={busy}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                !e.shiftKey
              ) {
                e.preventDefault();
                void send();
              }
            }}
            flex={1}
            miw={0}
          />
          <Button
            kind="primary"
            icon={Send}
            onClick={() => void send()}
            disabled={
              busy || unavailable || (!draft.value.text.trim() && !caseId)
            }
          >
            ส่ง
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          <LockKeyhole size={13} /> เฉพาะเจ้าหน้าที่ · รุ่น {d.cohort.number}
          {draft.saved ? " · เก็บร่างไว้แล้ว" : ""}
        </Text>
      </div>
    </section>
  );
}

function Chat({ t }: { t: TeamData }) {
  const { q, patch } = useOffice();
  const [search, setSearch] = useState("");
  const matches = t.peers.filter(
    (p) => !q.from || p.sharedCases.includes(q.from),
  );
  const chosen = byId(matches, q.owner);
  const summaries = new Map<
    string,
    { last: BoardJob | InternalMessage; pending: number }
  >();
  for (const item of [...t.messages, ...t.jobs]) {
    const peer = other(t, item);
    const summary = summaries.get(peer) ?? { last: item, pending: 0 };
    if (updated(item) > updated(summary.last)) summary.last = item;
    if (
      item.to === t.me &&
      (item.kind === "message" ? !item.read : item.state === "pending")
    )
      summary.pending++;
    summaries.set(peer, summary);
  }
  const peers = matches
    .filter((p) => title(p).toLowerCase().includes(search.trim().toLowerCase()))
    .map((p) => {
      const { last, pending } = summaries.get(p.id) ?? { pending: 0 };
      return { p, last, pending };
    })
    .sort(
      (a, b) =>
        Number(!!b.pending) - Number(!!a.pending) ||
        (b.last ? updated(b.last) : "").localeCompare(
          a.last ? updated(a.last) : "",
        ),
    );
  return (
    <div className={"team-chat" + (chosen ? " team-open" : "")}>
      <aside className="team-directory">
        <div className="team-search">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาชื่อหรือบทบาท"
          />
        </div>
        <div className="team-roster">
          {peers.map(({ p, last, pending }) => (
            <UnstyledButton
              className="team-contact"
              key={p.id}
              aria-current={chosen?.id === p.id}
              onClick={() => patch({ owner: p.id })}
            >
              <Avatar name={p.name} />
              <div className="team-identity">
                <Text size="sm" fw={550} truncate>
                  {p.name}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {p.title}
                  {p.team ? " · " + p.team : ""}
                </Text>
                {last && (
                  <Text size="xs" truncate>
                    {last.kind === "job" ? states[last.state] + " · " : ""}
                    {last.text || "เคสที่แชร์"}
                  </Text>
                )}
              </div>
              {pending > 0 && (
                <Count color="ink" size="sm">
                  {pending}
                </Count>
              )}
            </UnstyledButton>
          ))}
          {!peers.length && (
            <Empty
              title={
                !matches.length && q.from
                  ? "ไม่มีเจ้าหน้าที่ที่เปิดเคสนี้ได้"
                  : "ไม่พบเจ้าหน้าที่"
              }
              hint={search ? "ลองค้นหาด้วยชื่ออื่น" : undefined}
            />
          )}
        </div>
      </aside>
      {chosen ? (
        <Thread
          peer={chosen}
          t={t}
          key={JSON.stringify([t.me, chosen.id, q.from])}
        />
      ) : (
        <div className="team-no-target">
          <Empty
            icon={MessageSquare}
            title={q.owner ? "เปิดห้องนี้ไม่ได้แล้ว" : "เลือกเจ้าหน้าที่เพื่อเริ่มแชต"}
            hint={
              q.from
                ? "แสดงเฉพาะผู้ที่เปิดเคสนี้ได้"
                : "ข้อความและงานในห้องนี้เห็นเฉพาะคู่สนทนา"
            }
          />
        </div>
      )}
    </div>
  );
}

export function Team() {
  const { d, q, patch } = useOffice();
  const board = q.tab === "board";
  const t = d.team;
  const ticket = d.cases.find((c) => c.id === q.from && c.canOpen);
  return (
    <>
      <Header
        title="พื้นที่ทีม"
        back={ticket ? { view: "cases", id: ticket.id } : undefined}
      />
      {t && (
        <Tabs
          active={board ? "board" : "chat"}
          onChange={(tab) => patch({ tab, filter: undefined, id: undefined })}
          tabs={[
            {
              id: "chat",
              label: "แชตภายใน",
              icon: MessageSquare,
              count: t.unread || undefined,
            },
            {
              id: "board",
              label: "บอร์ดงาน",
              icon: Columns3,
              count: t.waiting || undefined,
            },
          ]}
        />
      )}
      {q.from && (
        <Group gap="xs" px="md" py="xs" className="team-case">
          {ticket ? (
            <>
              <CaseLink id={ticket.id} />
              <Text size="xs" c="dimmed">
                แนบลิงก์เท่านั้น · เจ้าของเคสยังเป็นคนเดิม
              </Text>
            </>
          ) : (
            <Text size="sm">ไม่สามารถอ้างอิงเคสนี้ได้</Text>
          )}
          <IconButton
            icon={X}
            title="นำเคสออก"
            onClick={() => patch({ from: undefined }, true)}
          />
        </Group>
      )}
      {!t || (q.from && !ticket) ? (
        <Empty title="ตรวจสอบสิทธิ์หรือเลือกรุ่นอีกครั้ง" />
      ) : board ? (
        <Board t={t} />
      ) : (
        <Chat t={t} />
      )}
    </>
  );
}
