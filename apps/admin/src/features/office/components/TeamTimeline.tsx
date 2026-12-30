import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Anchor, Group, Paper, ScrollArea, Stack, Text } from "@mantine/core";
import { Disclosure } from "@/components/ui/Disclosure";
import {
  ArrowDown,
  CalendarDays,
  ChevronRight,
  LockKeyhole,
  MapPin,
  UsersRound,
} from "lucide-react";
import type {
  BoardJob,
  InternalMessage,
  TeamData,
  TeamGroup,
  TeamPeer,
  TeamScheduleDraft,
  TeamScheduleOccurrence,
} from "@c2t/types/office";
import { byId, fullDate, time, useOffice } from "../lib/context";
import { workDate } from "../lib/workCalendar";
import { draftTime, latestShares } from "../lib/scheduleShares";
import { other, updated } from "../lib/team";
import { api } from "../services/http";
import { Button, Empty } from "./Controls";
import { ChatMedia } from "./ChatMedia";
import { CaseLink, Job } from "./TeamBoard";

function SharedSchedule({ schedule }: { schedule: TeamScheduleDraft }) {
  const { d, go, can } = useOffice();
  const latest = latestShares(d.team?.messages);
  const dates = [schedule, ...(schedule.occurrences ?? [])];
  const others = dates.slice(3);
  const sameTitle = dates.every((m) => m.title === schedule.title);
  const sameVenue = dates.every((m) => m.venue === schedule.venue);
  const sameDetail = dates.every((m) => m.detail === schedule.detail);
  function location(venue: string) {
    return (
      venue && (
        <Text size="xs" c="dimmed">
          <MapPin size={14} /> {venue}
        </Text>
      )
    );
  }
  function detail(body?: string) {
    return (
      body && (
        <Text size="sm" className="team-body">
          {body}
        </Text>
      )
    );
  }
  function dateCard(slot: TeamScheduleOccurrence) {
    const current = byId(d.meetings, slot.event);
    const changed =
      (current &&
        (current.version !== slot.version || current.state !== "draft")) ||
      (latest.get(slot.event)?.version ?? 0) > slot.version;
    return (
      <Stack gap={3} key={slot.event}>
        {!sameTitle && (
          <Text size="sm" fw={600}>
            {slot.title}
          </Text>
        )}
        <Text size="sm">
          <CalendarDays size={14} /> {draftTime(slot.start, slot.end)}
        </Text>
        {!sameVenue && location(slot.venue)}
        {!sameDetail && detail(slot.detail)}
        <Group justify="space-between" gap="xs">
          <Text size="xs" c={changed ? "orange" : "dimmed"}>
            ร่างฉบับที่ {slot.version}
            {changed && " · ข้อมูลเปลี่ยนแล้ว"}
          </Text>
          {can("event.save") && current && (
            <Anchor
              component="button"
              type="button"
              size="xs"
              onClick={() => go({ view: "schedule", id: slot.event })}
            >
              {changed ? "เปิดฉบับล่าสุด" : "เปิดร่างกำหนดการ"}{" "}
              <ChevronRight size={13} aria-hidden />
            </Anchor>
          )}
        </Group>
      </Stack>
    );
  }
  return (
    <Paper withBorder p="sm" radius="lg" className="team-schedule">
      <Stack gap="sm">
        <Stack gap={5}>
          <Text size="sm" fw={600}>
            {sameTitle ? schedule.title : "ร่างกำหนดการ"}
            {dates.length > 1 && " · " + dates.length + " นัด"}
          </Text>
          {sameVenue && location(schedule.venue)}
          {sameDetail && detail(schedule.detail)}
        </Stack>
        {dates.slice(0, 3).map(dateCard)}
        {!!others.length && (
          <Disclosure summary={"ดูอีก " + others.length + " นัด"}>
            <ScrollArea.Autosize mah="38vh">
              <Stack gap="md">{others.map(dateCard)}</Stack>
            </ScrollArea.Autosize>
          </Disclosure>
        )}
        <Text size="xs" c="dimmed">
          <LockKeyhole size={13} /> ร่างภายใน · ผู้เรียนไม่เห็นข้อความนี้
        </Text>
      </Stack>
    </Paper>
  );
}

function MessageContent({ post }: { post: InternalMessage }) {
  if (post.schedule) return <SharedSchedule schedule={post.schedule} />;
  const media = !!post.file || !!post.stickerId;
  return (
    <>
      {media && <ChatMedia file={post.file} stickerId={post.stickerId} />}
      {(post.text || post.caseId) && (
        <div className="team-note">
          {post.text && (
            <Text component="p" size="sm" className="team-body">
              {post.text}
            </Text>
          )}
          {post.caseId && <CaseLink id={post.caseId} />}
        </div>
      )}
    </>
  );
}

function MessageLine({
  item,
  t,
  group,
  previous,
}: {
  item: BoardJob | InternalMessage;
  t: TeamData;
  group: boolean;
  previous?: BoardJob | InternalMessage;
}) {
  const mine = item.from === t.me;
  const date = updated(item);
  const startsDay = !previous || workDate(updated(previous)) !== workDate(date);
  const sender = byId(t.peers, item.from);
  const label =
    sender?.name || (item.kind === "message" && item.senderName) || "เจ้าหน้าที่";
  const sameSender =
    previous &&
    item.kind === "message" &&
    previous.kind === "message" &&
    previous.from === item.from &&
    previous.senderName === item.senderName;
  const showSender = group && !mine && (!sameSender || startsDay);
  return (
    <>
      {startsDay && (
        <Text size="xs" c="dimmed" className="team-day">
          {fullDate(date)}
        </Text>
      )}
      <div className={"team-item" + (mine ? " team-sent" : "")}>
        {showSender && (
          <Text size="xs" fw={550} c="dimmed" className="team-body">
            {label}
          </Text>
        )}
        {item.kind === "job" ? (
          <Job job={item} t={t} inline />
        ) : (
          <>
            <MessageContent post={item} />
            <Text component="time" size="xs" c="dimmed" dateTime={item.at}>
              {time(item.at)}
              {mine &&
                (group
                  ? " · อ่านแล้ว " + item.readCount + "/" + item.recipientCount
                  : item.read
                    ? " · อ่านแล้ว"
                    : " · ส่งแล้ว")}
            </Text>
          </>
        )}
      </div>
    </>
  );
}

export function TeamTimeline({
  t,
  target,
}: {
  t: TeamData;
  target: TeamPeer | TeamGroup;
}) {
  const { d, refreshQuietly, editing } = useOffice();
  const log = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const [following, follow] = useState(true);
  const entries = [...t.messages, ...t.jobs]
    .filter((entry) => other(t, entry) === target.id)
    .sort((a, b) => updated(a).localeCompare(updated(b)));
  const incoming = entries.filter(
    (item) => item.kind === "message" && item.from !== t.me && !item.read,
  );
  const unread = incoming
    .slice(0, 100)
    .map((item) => item.id)
    .join(",");
  const reading = useRef("");
  const latest = entries.at(-1);
  const mine = latest?.from === t.me;
  useLayoutEffect(() => {
    const node = log.current;
    const timeline = inside.current;
    if (!node || !timeline || !following) return;
    const bottom = () => {
      node.scrollTop = node.scrollHeight;
    };
    bottom();
    // Media loads and the growing input can both change the visible end.
    const sizes = new ResizeObserver(bottom);
    sizes.observe(node);
    sizes.observe(timeline);
    return () => sizes.disconnect();
  }, [following, latest?.id]);
  useLayoutEffect(() => {
    const node = log.current;
    if (node && mine) node.scrollTop = node.scrollHeight;
  }, [latest?.id, mine]);

  useEffect(() => {
    if (!following || !unread || editing) return;
    // Receipts are independent of other writes. Do not lock a draft mid-keystroke.
    function read() {
      if (document.hidden || reading.current === unread) return;
      reading.current = unread;
      void api
        .post(
          d.context,
          d.version,
          "internal.read",
          { ids: unread.split(",") },
          crypto.randomUUID(),
        )
        .then(() => refreshQuietly())
        .catch(() => {
          if (reading.current === unread) reading.current = "";
        });
    }
    const frame = window.requestAnimationFrame(read);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", read);
    };
  }, [following, unread, editing, d.context, d.version, refreshQuietly]);
  const room = "kind" in target;
  return (
    <div className="team-history">
      <div
        ref={log}
        role="log"
        aria-label="ข้อความภายใน"
        className="team-log"
        onScroll={(event) => {
          const node = event.currentTarget;
          follow(node.scrollHeight - node.scrollTop - node.clientHeight < 40);
        }}
      >
        {!entries.length && (
          <Empty
            icon={room ? UsersRound : LockKeyhole}
            title={room ? "เริ่มคุยในกลุ่ม" : "เริ่มคุยกับเจ้าหน้าที่"}
            hint={
              room
                ? target.kind === "all"
                  ? "เจ้าหน้าที่ทุกทีมในรุ่นนี้จะเห็นข้อความและไฟล์"
                  : "เฉพาะคนที่ร่วมแชตกลุ่มนี้จะเห็นข้อความและไฟล์"
                : "เฉพาะคุณและคู่สนทนาในรุ่นนี้เห็นข้อความนี้"
            }
          />
        )}
        <div ref={inside} className="team-messages">
          {entries.map((item, index) => (
            <MessageLine
              item={item}
              key={item.id}
              t={t}
              previous={entries[index - 1]}
              group={room}
            />
          ))}
        </div>
      </div>
      {!following && (
        <div className="team-jump">
          <Button icon={ArrowDown} onClick={() => follow(true)}>
            {incoming.length
              ? "ข้อความใหม่ " + incoming.length
              : "ลงไปข้อความล่าสุด"}
          </Button>
        </div>
      )}
    </div>
  );
}
