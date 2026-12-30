import { chatPreviewText } from "@c2t/types/office-chat";
import { useState } from "react";
import { Badge as Count, Group, Text, UnstyledButton } from "@mantine/core";
import {
  Columns3,
  LockKeyhole,
  MessageSquare,
  Plus,
  UsersRound,
  X,
} from "lucide-react";
import type {
  BoardJob,
  InternalMessage,
  TeamData,
  TeamPeer,
  TeamGroup,
} from "@c2t/types/office";
import {
  Button,
  Empty,
  Header,
  IconButton,
  SearchBox,
  Tabs,
} from "../components/Controls";
import { Board, CaseLink } from "../components/TeamBoard";
import { TeamConversation } from "../components/TeamConversation";
import { TeamIdentity } from "../components/TeamIdentity";
import { byId, day, time, useOffice } from "../lib/context";
import { other, states, title, updated } from "../lib/team";
import { workDate } from "../lib/workCalendar";
import "./team.css";

type Summary = {
  last: BoardJob | InternalMessage;
  pending: number;
};

function summariesOf(t: TeamData) {
  const summaries = new Map<string, Summary>();
  for (const item of [...t.messages, ...t.jobs]) {
    const id = other(t, item);
    const summary = summaries.get(id) ?? { last: item, pending: 0 };
    if (updated(item) > updated(summary.last)) summary.last = item;
    if (
      item.from !== t.me &&
      (item.kind === "message" ? !item.read : item.state === "pending")
    )
      summary.pending++;
    summaries.set(id, summary);
  }
  return summaries;
}

function preview(item: Summary["last"], t: TeamData) {
  if (item.kind === "job") return states[item.state] + " · " + item.text;
  const by =
    item.from === t.me
      ? "คุณ"
      : byId(t.peers, item.from)?.name || item.senderName;
  const prefix = item.to === t.me || !by ? "" : by.split(" ")[0] + " · ";
  return prefix + (chatPreviewText(item) || "เคสที่แชร์");
}

function Contact({
  target,
  t,
  summary,
}: {
  target: TeamPeer | TeamGroup;
  t: TeamData;
  summary?: Summary;
}) {
  const { q, patch } = useOffice();
  const room = "kind" in target;
  const stamp = summary && updated(summary.last);
  const pending = summary?.pending ?? 0;
  const subtitle = room
    ? (target.kind === "all" ? "ห้องรวม" : "กลุ่มย่อย") +
      " · " +
      target.memberCount +
      " คน"
    : target.title + (target.team ? " · " + target.team : "");
  return (
    <UnstyledButton
      className="team-contact"
      aria-current={q.owner === target.id}
      onClick={() => patch({ owner: target.id })}
    >
      <TeamIdentity target={target} />
      <div className="team-identity">
        <Group wrap="nowrap" gap={6}>
          {room && target.kind === "private" && (
            <LockKeyhole size={13} aria-label="กลุ่มย่อย" />
          )}
          <Text size="sm" fw={pending ? 650 : 550} truncate flex={1}>
            {target.name}
          </Text>
          {stamp && (
            <Text size="xs" c="dimmed" component="time" dateTime={stamp}>
              {workDate(stamp) === workDate(new Date().toISOString())
                ? time(stamp)
                : day(stamp)}
            </Text>
          )}
        </Group>
        <Group wrap="nowrap" gap={6}>
          <Text size="xs" c={pending ? undefined : "dimmed"} truncate flex={1}>
            {summary ? preview(summary.last, t) : subtitle}
          </Text>
          {pending > 0 && (
            <Count
              color="blue"
              size="sm"
              aria-label={"ยังไม่อ่านหรือรอรับงาน " + pending}
            >
              {pending}
            </Count>
          )}
        </Group>
      </div>
    </UnstyledButton>
  );
}

function Chat({ t }: { t: TeamData }) {
  const { q, patch, can, edit, run, busy } = useOffice();
  const [search, setSearch] = useState("");
  const matches = t.peers.filter(
    (p) => !q.from || p.sharedCases.includes(q.from),
  );
  const rooms = q.from ? [] : (t.groups ?? []);
  const chosen = byId(matches, q.owner) ?? byId(rooms, q.owner);
  const summaries = summariesOf(t);
  const recentFirst = (a: TeamPeer | TeamGroup, b: TeamPeer | TeamGroup) => {
    const left = summaries.get(a.id),
      right = summaries.get(b.id);
    return (
      Number(!!right?.pending) - Number(!!left?.pending) ||
      (right ? updated(right.last) : "").localeCompare(
        left ? updated(left.last) : "",
      )
    );
  };
  const term = search.trim().toLowerCase();
  const peers = matches
    .filter((p) => title(p).toLowerCase().includes(term))
    .sort(recentFirst);
  const groups = rooms
    .filter((g) => g.name.toLowerCase().includes(term))
    .sort(recentFirst);
  const all = rooms.find((g) => g.kind === "all");
  function createGroup() {
    edit({
      title: "สร้างกลุ่มแชต",
      note: "เฉพาะคุณและเจ้าหน้าที่ที่เลือกในรุ่นนี้จะเห็นข้อความและไฟล์ในกลุ่ม",
      fields: [
        {
          key: "name",
          label: "ชื่อกลุ่ม",
          placeholder: "เช่น ทีมต้อนรับวันเปิดรุ่น",
          max: 80,
          autoFocus: true,
        },
        {
          key: "members",
          label: "ผู้ร่วมแชต",
          type: "multi",
          dropdownPortal: true,
          placeholder: "ค้นหาชื่อหรือบทบาท",
          options: t.peers.map((peer) => ({
            value: peer.id,
            label: title(peer),
          })),
        },
      ],
      submit: "สร้างกลุ่ม",
      save: async (values) => {
        const result = await run("internal.group", values);
        if (result?.id) {
          setSearch("");
          patch({ owner: result.id });
        }
        return result;
      },
    });
  }

  return (
    <div className={"team-chat" + (chosen ? " team-open" : "")}>
      <aside className="team-directory" aria-label="กลุ่มและเจ้าหน้าที่">
        <div className="team-search">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder={q.from ? "ค้นหาชื่อหรือบทบาท" : "ค้นหากลุ่ม ชื่อ หรือบทบาท"}
          />
        </div>
        <div className="team-roster">
          {!q.from && (
            <Group justify="space-between" className="team-section" gap={4}>
              <Text component="h2" size="sm" fw={600}>
                กลุ่มแชต
              </Text>
              {can("internal.group") && (
                <Button
                  kind="flat"
                  icon={Plus}
                  disabled={busy || !t.peers.length}
                  onClick={createGroup}
                >
                  สร้างกลุ่ม
                </Button>
              )}
            </Group>
          )}
          {groups.map((group) => (
            <Contact
              key={group.id}
              t={t}
              target={group}
              summary={summaries.get(group.id)}
            />
          ))}
          {peers.length > 0 && (
            <Text component="h2" size="sm" fw={600} className="team-section">
              ข้อความส่วนตัว
            </Text>
          )}
          {peers.map((peer) => (
            <Contact
              key={peer.id}
              t={t}
              target={peer}
              summary={summaries.get(peer.id)}
            />
          ))}
          {!peers.length && !groups.length && (
            <Empty
              title={
                !matches.length && q.from
                  ? "ไม่มีเจ้าหน้าที่ที่เปิดเคสนี้ได้"
                  : "ไม่พบกลุ่มหรือเจ้าหน้าที่"
              }
              hint={search ? "ลองค้นหาด้วยชื่ออื่น" : undefined}
            />
          )}
        </div>
      </aside>
      {chosen ? (
        <TeamConversation
          target={chosen}
          t={t}
          key={JSON.stringify([t.me, chosen.id, q.from])}
        />
      ) : (
        <div className="team-no-target">
          <Empty
            icon={MessageSquare}
            title={
              q.owner
                ? "เปิดห้องนี้ไม่ได้แล้ว"
                : q.from
                  ? "เลือกเจ้าหน้าที่เพื่อแชร์เคส"
                  : "เริ่มแชตในทีม"
            }
            hint={
              q.from
                ? "แสดงเฉพาะผู้ที่เปิดเคสนี้ได้"
                : "ส่งข้อความ รูป และไฟล์ให้กลุ่มหรือเจ้าหน้าที่แต่ละคน"
            }
            action={
              all && (
                <Button
                  icon={UsersRound}
                  onClick={() => patch({ owner: all.id })}
                >
                  เปิดห้องเจ้าหน้าที่ทั้งรุ่น
                </Button>
              )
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
