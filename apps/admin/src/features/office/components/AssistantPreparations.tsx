import { Button, Group, Stack, Text } from "@mantine/core";
import type { AssistantPreparation } from "@c2t/types/office";
import type { ActivePlan } from "./AssistantWork";
import { workForms } from "@c2t/types/office-plans";

export type Candidate = {
  key: string;
  content: AssistantPreparation;
  edited?: ActivePlan;
  done?: string;
};
export function Preparations({
  rows,
  open,
}: {
  rows: Candidate[];
  open: (r: Candidate) => void;
}) {
  return (
    <Stack gap="xs" aria-label="ร่างในแชต">
      {rows.map((row) => {
        const { plan, proposal } = row.content;
        const values = row.edited?.values ?? plan?.values;
        const name = plan ? workForms[plan.kind].title : "กิจกรรม";
        const title = String(values?.title || proposal?.title || name);
        const date =
          proposal?.starts &&
          new Date(proposal.starts + "+07:00").toLocaleString("th-TH", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Bangkok",
          });
        const detail = proposal
          ? [
              date &&
                date + (proposal.ends ? "–" + proposal.ends.slice(11, 16) : ""),
              proposal.venue,
              proposal.description,
            ]
              .filter(Boolean)
              .join(" · ")
          : String(values?.questions || values?.body || "");
        return (
          <Stack gap={5} key={row.key} className="assistant-review">
            <Text fw={600}>{title}</Text>
            {detail && !row.done && (
              <Text size="sm" lineClamp={2}>
                {detail}
              </Text>
            )}
            <Group gap="xs" justify="space-between">
              {row.done ? (
                <Text c="dimmed" size="sm">
                  {row.done}
                </Text>
              ) : (
                <Button variant="default" onClick={() => open(row)}>
                  ตรวจร่าง{name}
                </Button>
              )}
            </Group>
          </Stack>
        );
      })}
    </Stack>
  );
}
