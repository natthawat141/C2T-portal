import type { Deal } from "@c2t/types/office";
import { Drawer, Group, Text } from "@mantine/core";
import { MessagesSquare } from "lucide-react";
import { byId, useOffice } from "../lib/context";
import { Discussion } from "../pages/Chat";
import { Button } from "./Controls";

export function DealConversation({ deal }: { deal: Deal }) {
  const { d, q, patch, edit, run, can } = useOffice();
  if (!deal.canJoinChat) return null;
  const thread = d.dealChats?.find((t) => t.dealId === deal.id);
  const names = [
    deal.name,
    deal.rmName && "RM " + deal.rmName,
    "BD " + deal.assigned,
  ]
    .filter(Boolean)
    .join(" · ");
  const show = () => patch({ section: "conversation" }, true);
  if (!thread) {
    if (!can("conversation.open"))
      return (
        <Text size="sm" c="dimmed">
          เมื่อ {deal.rmName || "RM"} เปิดห้องร่วม คุณจะคุยกับสมาชิกได้ที่นี่
        </Text>
      );
    return (
      <Button
        icon={MessagesSquare}
        onClick={() =>
          edit({
            title: "เปิดห้องร่วมกับสมาชิกและ BD",
            note: (
              <>
                <strong>{names}</strong>
                <p>
                  ทั้งสามคนจะเห็นข้อความแนะนำและบทสนทนาใหม่นับจากนี้
                  ประวัติแชตส่วนตัวและบันทึกภายในจะอยู่ในห้องเดิม
                </p>
              </>
            ),
            fields: [
              {
                key: "text",
                type: "textarea",
                label: "ข้อความแนะนำถึงสมาชิกและ BD",
                placeholder: "แนะนำผู้รับเรื่องและสิ่งที่จะช่วยกันทำต่อ",
                max: 3000,
                autoFocus: true,
              },
            ],
            sameRecord: (current) => {
              const t = byId(current.deals, deal.id);
              return (
                !!t?.canJoinChat &&
                t.owner === deal.owner &&
                t.version === deal.version &&
                !current.dealChats?.some((row) => row.dealId === deal.id)
              );
            },
            submit: "เปิดห้องและส่งข้อความ",
            save: async (v) => {
              const result = await run("conversation.open", {
                deal: deal.id,
                owner: deal.owner,
                version: deal.version,
                text: v.text,
              });
              if (result) show();
              return result;
            },
          })
        }
      >
        เปิดห้องร่วมกับสมาชิกและ BD
      </Button>
    );
  }
  return (
    <>
      <Group gap="xs">
        <Button
          icon={MessagesSquare}
          kind={thread.unread ? "primary" : undefined}
          onClick={show}
        >
          แชตร่วมกับสมาชิก
          {thread.unread ? " · " + thread.unread + " ข้อความใหม่" : ""}
        </Button>
      </Group>
      <Drawer
        position="right"
        title={deal.topic}
        opened={q.section === "conversation"}
        onClose={() => patch({ section: undefined }, true)}
        closeButtonProps={{ "aria-label": "ปิดห้องร่วม" }}
        size="min(540px, 100vw)"
        styles={{
          content: { display: "flex", flexDirection: "column" },
          body: {
            padding: 0,
            display: "flex",
            flexDirection: "column",
            flex: 1,
            minHeight: 0,
          },
        }}
      >
        <Text
          size="sm"
          px="md"
          pb="sm"
          style={{
            overflowWrap: "anywhere",
            borderBottom: "1px solid var(--line)",
          }}
        >
          {names}
        </Text>
        {q.section === "conversation" && (
          <Discussion embedded key={thread.id} thread={thread} />
        )}
      </Drawer>
    </>
  );
}
