import { useLayoutEffect, useRef } from "react";
import {
  Anchor,
  Badge as Count,
  Group,
  Paper,
  SegmentedControl,
  Stack,
  Text,
} from "@mantine/core";
import { Check, ClipboardList, Link2, MessageSquare, Plus } from "lucide-react";
import type { BoardJob, TeamData } from "@c2t/types/office";
import { Button } from "./Controls";
import { byId, dateTime, useOffice } from "../lib/context";
import { other, states, updated, useAssign } from "../lib/team";

export function CaseLink({ id }: { id: string }) {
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

export function Job({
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
              color={
                job.state === "done"
                  ? "green"
                  : job.state === "pending"
                    ? "orange"
                    : job.state === "doing"
                      ? "blue"
                      : "gray"
              }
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

export function Board({ t }: { t: TeamData }) {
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
