import { useState } from "react";
import { Group, Modal, Stack, Text, UnstyledButton } from "@mantine/core";
import {
  ArrowLeft,
  ChevronRight,
  LockKeyhole,
  Plus,
  UsersRound,
  X,
} from "lucide-react";
import type { TeamData, TeamGroup, TeamPeer } from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { byId, useOffice } from "../lib/context";
import { useDraft } from "../lib/drafts";
import { useAssign } from "../lib/team";
import { Button, IconButton } from "./Controls";
import { ChatComposer, type ChatParts } from "./ChatMedia";
import { TeamIdentity } from "./TeamIdentity";
import { CaseLink } from "./TeamBoard";
import { TeamTimeline } from "./TeamTimeline";

function RoomMembers({
  room,
  t,
}: {
  room: Extract<TeamGroup, { kind: "private" }>;
  t: TeamData;
}) {
  const { d, patch } = useOffice();
  const [opened, setOpened] = useState(false);
  return (
    <>
      <IconButton
        icon={UsersRound}
        title="ดูผู้ร่วมแชต"
        onClick={() => setOpened(true)}
      />
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={"ผู้ร่วมแชต · " + room.memberCount + " คน"}
        centered
        closeButtonProps={{ "aria-label": "ปิดรายชื่อ" }}
      >
        <Stack gap="sm">
          <Text size="sm" fw={600} className="team-body">
            {room.name}
          </Text>
          <Text size="sm" c="dimmed" className="team-body">
            {d.context.name} · คุณ
          </Text>
          {room.members.map((id) => {
            const peer = byId(t.peers, id);
            return peer ? (
              <UnstyledButton
                key={peer.id}
                className="team-room-member"
                onClick={() => {
                  setOpened(false);
                  patch({ owner: id });
                }}
              >
                <TeamIdentity target={peer} size={30} />
                <div className="team-identity">
                  <Text size="sm" fw={500}>
                    {peer.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {peer.title}
                  </Text>
                </div>
                <ChevronRight size={15} aria-label="แชตส่วนตัว" />
              </UnstyledButton>
            ) : null;
          })}
        </Stack>
      </Modal>
    </>
  );
}

export function TeamConversation({
  t,
  target,
}: {
  t: TeamData;
  target: TeamPeer | TeamGroup;
}) {
  const { q, patch, busy, d, run } = useOffice();
  const assign = useAssign(t);
  const draft = useDraft(
    "internal",
    JSON.stringify([target.id, q.from || ""]),
    { text: "", caseId: "" },
  );
  const room = "kind" in target;
  const caseId = room ? undefined : q.from || draft.value.caseId || undefined;
  const unavailable = room
    ? target.memberCount < 2
    : !!caseId && !target.sharedCases.includes(caseId);
  const options = room
    ? []
    : d.cases.filter((c) => c.canOpen && target.sharedCases.includes(c.id));
  const send = async (parts: ChatParts) => {
    if (busy || unavailable) return false;
    const result = await run("internal.send", {
      to: target.id,
      ...parts,
      caseId,
    });
    if (!result) return false;
    draft.reset();
    if (q.from) patch({ from: undefined }, true);
    return true;
  };
  return (
    <section className="team-thread" aria-label={"แชตกับ " + target.name}>
      <div className="team-target">
        <div className="team-back">
          <IconButton
            icon={ArrowLeft}
            title="รายชื่อเจ้าหน้าที่"
            onClick={() => patch({ owner: undefined })}
          />
        </div>
        <TeamIdentity target={target} size={32} />
        <div className="team-identity">
          <Text size="sm" fw={600} truncate title={target.name}>
            {target.name}
          </Text>
          <Text size="xs" c="dimmed" truncate>
            {room
              ? (target.kind === "all"
                  ? "ห้องรวม · รุ่น " + d.cohort.number
                  : "กลุ่มย่อย") +
                " · " +
                target.memberCount +
                " คน"
              : target.title + (target.team ? " · " + target.team : "")}
          </Text>
        </div>
        {room && target.kind === "private" && (
          <RoomMembers room={target} t={t} />
        )}
        {!room && target.assignable && (
          <Button
            icon={Plus}
            disabled={unavailable}
            onClick={() => assign(target, caseId)}
          >
            มอบงาน
          </Button>
        )}
      </div>
      <TeamTimeline t={t} target={target} />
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
        {room && unavailable ? (
          <Text size="sm" c="dimmed">
            ขณะนี้มีคุณคนเดียวในห้องนี้
          </Text>
        ) : (
          <ChatComposer
            label="พิมพ์ข้อความภายใน"
            placeholder={room ? "ส่งข้อความถึง" + target.name : "พิมพ์ข้อความภายในทีม"}
            value={draft.value.text}
            onChange={(text) => draft.update({ text })}
            onSend={send}
            disabled={unavailable}
            hasContext={!!caseId}
          >
            {!caseId && options.length > 0 && (
              <AdminSelect
                aria-label="แนบเคสที่ทั้งคู่เปิดได้"
                searchable
                value=""
                placeholder="แนบเคส"
                nothingFoundMessage="ไม่พบเคสที่เปิดได้ทั้งคู่"
                comboboxProps={{
                  position: "top",
                  width: "min(320px, calc(100vw - 24px))",
                  withinPortal: true,
                }}
                data={options.map((c) => ({
                  value: c.id,
                  label: c.ref + " · " + c.subject,
                }))}
                onChange={(id) => id && draft.update({ caseId: id })}
                className="compact-select"
              />
            )}
          </ChatComposer>
        )}
        <Text size="xs" c="dimmed">
          <LockKeyhole size={13} />{" "}
          {room
            ? target.kind === "all"
              ? "ทุกทีมในรุ่นนี้เห็นข้อความ · ผู้เรียนไม่เห็น"
              : "เฉพาะผู้ร่วมแชตกลุ่มนี้"
            : "แชตส่วนตัว · รุ่น " + d.cohort.number}
          {draft.saved ? " · เก็บร่างไว้แล้ว" : ""}
        </Text>
      </div>
    </section>
  );
}
