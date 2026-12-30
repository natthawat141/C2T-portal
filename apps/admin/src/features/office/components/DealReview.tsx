import { Group, Stack } from "@mantine/core";
import { LockKeyhole, MessageCircle, Reply, Send } from "lucide-react";
import type { HandoffReview, Need } from "@c2t/types/office";
import { byId, contactText, dateTime, useOffice } from "../lib/context";
import { useActions } from "../lib/work";
import { Avatar, Badge, Button } from "./Controls";
import { teamHeading } from "../lib/teamHeading";
import { ReviewImage } from "./ReviewImage";

type Action = HandoffReview["messages"][number]["action"];
const actionLabels = {
  submit: "ส่งให้หัวหน้าพิจารณา",
  ask: "สอบถาม RM",
  reply: "ตอบหัวหน้า",
  finish: "บันทึกผลการพิจารณา",
};
const prompts = {
  submit: "สมาชิกต้องการอะไร คุยถึงไหนแล้ว และอยากให้หัวหน้าช่วยอะไร",
  ask: "อยากให้ RM ตรวจหรือถามอะไรเพิ่ม",
  reply: "ข้อมูลเพิ่มเติมที่หัวหน้าสอบถาม",
  finish: "ข้อสรุปและสิ่งที่ทีมต้องทำต่อ",
};
const messages = {
  submit: "สรุปจาก RM",
  ask: "คำถามถึง RM",
  reply: "คำตอบจาก RM",
  finish: "ผลการพิจารณา",
};

function currentBrief(n: Need) {
  return n.review?.messages
    .slice()
    .reverse()
    .find((m) => m.action === "submit");
}

export function ReviewSummary({ need: n }: { need: Need }) {
  const { can } = useOffice();
  const brief = currentBrief(n);
  if (!can("need.review") || !brief) return null;
  return (
    <Stack gap={7} className="deal-brief">
      <Group justify="space-between" gap="xs">
        <h3>สรุปจาก RM</h3>
        <Group gap={5} c="var(--muted)">
          <LockKeyhole size={13} />
          <small>เฉพาะทีมดูแล</small>
        </Group>
      </Group>
      <p className="preline">{brief.text}</p>
      {brief.file && <ReviewImage file={brief.file} />}
      <small>
        {brief.by} · {dateTime(brief.at)}
      </small>
    </Stack>
  );
}

export function DealReview({ need: n }: { need: Need }) {
  const { d, can, go, q } = useOffice();
  const { simple } = useActions();
  if (!can("need.review")) return null;
  const person = byId(d.people, n.person);
  const rm = d.context.role === "R";
  const canAct =
    person?.status === "approved" &&
    !["closed", "withdrawn", "declined"].includes(n.status);
  const isOwner = rm && person?.owner === d.context.grant;
  const peer = !rm && d.team?.peers.find((p) => p.id === person?.owner);
  const review = n.review;
  const waiting = review?.waitingFor ?? "none";
  const brief = currentBrief(n);
  const thread =
    review?.messages.filter((item) => item.id !== brief?.id).reverse() ?? [];
  const showActions = canAct && (!rm || (isOwner && waiting !== "manager"));
  const showWaiting =
    waiting !== "none" &&
    (q.view !== "needs" || !["pending", "contacted"].includes(n.status));
  if (!thread.length && !showActions && !showWaiting) return null;
  const write = (action: Action) =>
    simple(
      "need.review",
      {
        title: actionLabels[action],
        note: [
          person?.name,
          teamHeading(n),
          "บันทึกนี้เห็นเฉพาะ RM และหัวหน้าที่ดูแลเรื่องนี้",
        ]
          .filter(Boolean)
          .join(" · "),
        fields: [{ ...contactText, label: prompts[action], max: 1200 }],
        submit: actionLabels[action],
      },
      { id: n.id, action },
    );
  return (
    <Stack component="section" gap="xs" className="spaced">
      {(thread.length > 0 || showWaiting) && (
        <Group justify="space-between" gap="xs">
          <Group gap={6}>
            <LockKeyhole size={14} />
            <h3>คุยภายในทีมดูแล</h3>
          </Group>
          {showWaiting && (
            <Badge value="pending">
              {waiting === "rm" ? "รอ RM ตอบ" : "รอหัวหน้าพิจารณา"}
            </Badge>
          )}
        </Group>
      )}
      {thread.length > 0 && (
        <div className="activity deal-discussion">
          {thread.map((item) => (
            <div key={item.id} className="activity-row">
              <Avatar name={item.by} size={27} />
              <div>
                <div className="activity-line">
                  <strong>{item.by}</strong>
                  <span>{messages[item.action]}</span>
                  <time dateTime={item.at}>{dateTime(item.at)}</time>
                </div>
                <p className="preline">{item.text}</p>
                {item.file && <ReviewImage file={item.file} />}
              </div>
            </div>
          ))}
        </div>
      )}
      {showActions && (
        <Group gap="xs">
          {isOwner && (
            <Button
              icon={Send}
              kind={waiting === "rm" || n.followUp ? "primary" : ""}
              onClick={() => write(waiting === "rm" ? "reply" : "submit")}
            >
              {waiting === "rm" ? actionLabels.reply : actionLabels.submit}
            </Button>
          )}
          {!rm && person?.owner && waiting !== "rm" && (
            <Button icon={Reply} onClick={() => write("ask")}>
              {actionLabels.ask}
            </Button>
          )}
          {!rm && !person?.owner && (
            <Button onClick={() => go({ view: "members", id: n.person })}>
              กำหนด RM เพื่อสอบถาม
            </Button>
          )}
          {!rm && waiting !== "none" && (
            <Button onClick={() => write("finish")}>
              {actionLabels.finish}
            </Button>
          )}
          {peer && (
            <Button
              icon={MessageCircle}
              kind="flat"
              onClick={() => go({ view: "team", tab: "chat", owner: peer.id })}
            >
              แชตกับ RM
            </Button>
          )}
        </Group>
      )}
    </Stack>
  );
}
