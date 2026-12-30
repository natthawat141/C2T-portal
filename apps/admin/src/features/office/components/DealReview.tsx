import { Group, Stack } from "@mantine/core";
import { MessageCircle, Reply, Send } from "lucide-react";
import type { HandoffReview, Need } from "@c2t/types/office";
import { byId, contactText, dateTime, useOffice } from "../lib/context";
import { useActions } from "../lib/work";
import { Avatar, Badge, Button } from "./Controls";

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

export function DealReview({ need: n }: { need: Need }) {
  const { d, can, go } = useOffice();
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
  if (!review && (!canAct || (rm && !isOwner))) return null;
  const write = (action: Action) =>
    simple(
      "need.review",
      {
        title: actionLabels[action],
        note: [person?.name, n.subject, "บันทึกนี้เห็นเฉพาะ RM และหัวหน้าที่ดูแลเรื่องนี้"]
          .filter(Boolean)
          .join(" · "),
        fields: [{ ...contactText, label: prompts[action], max: 1200 }],
        submit: actionLabels[action],
      },
      { id: n.id, action },
    );
  return (
    <Stack component="section" gap="sm" className="spaced last-contact">
      <Group justify="space-between" gap="xs">
        <h3>บันทึกระหว่าง RM กับหัวหน้าทีม</h3>
        {waiting !== "none" && (
          <Badge value="pending">
            {waiting === "rm" ? "รอ RM ตอบ" : "รอหัวหน้าพิจารณา"}
          </Badge>
        )}
      </Group>
      <small>สมาชิกและ BD จะไม่เห็นบันทึกส่วนนี้</small>
      {review && (
        <div className="activity">
          {review.messages
            .slice()
            .reverse()
            .map((item) => (
              <div key={item.id} className="activity-row">
                <Avatar name={item.by} size={27} />
                <div>
                  <div className="activity-line">
                    <strong>{item.by}</strong>
                    <span>{messages[item.action]}</span>
                    <time dateTime={item.at}>{dateTime(item.at)}</time>
                  </div>
                  <p className="preline">{item.text}</p>
                </div>
              </div>
            ))}
        </div>
      )}
      {canAct && (
        <Group gap="xs">
          {isOwner && waiting !== "manager" && (
            <Button
              icon={Send}
              kind={waiting === "rm" ? "primary" : ""}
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
