import { createContext, useContext, useState } from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import {
  VisuallyHidden,
  Button,
  Group,
  Progress,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { canPlan, workForms, type WorkKind } from "@c2t/types/office-plans";
import { ChevronRight, ArrowDownWideNarrow } from "lucide-react";
import type { AssistantResult } from "@c2t/types/office";
import { planFields } from "../lib/planFields";
import { useOffice } from "../lib/context";

type Row = AssistantResult["items"][number];
type Binding = {
  draft: (prompt: string) => void;
  answer: AssistantResult;
  model?: string;
  close: () => void;
};
const Data = createContext<Binding | null>(null);
function useResult() {
  const value = useContext(Data);
  if (!value) throw new Error("Missing response context");
  return value;
}
function Brief() {
  const { answer, model } = useResult();
  return (
    <>
      {answer.notice && (
        <p className="helper-notice" role="status">
          {answer.notice} · แสดงผลจากระบบในเครื่อง
        </p>
      )}
      {answer.title && <h3 className="ask-answer-title">{answer.title}</h3>}
      {answer.overdueOnly && !answer.model ? (
        <p>
          {answer.counts?.[1]?.value
            ? (answer.topic === "team_workload" ? "ทีมมี" : "คุณมี") +
              "งานเกินนัด " +
              answer.counts[1].value +
              " งาน"
            : (answer.topic === "team_workload" ? "ทีม" : "คุณ") +
              "ไม่มีงานเกินนัดในช่วงที่เลือกครับ"}
        </p>
      ) : (
        answer.counts?.length && (
          <div className="ask-counts">
            {answer.counts.map((stat) => (
              <div key={stat.label} data-attention={stat.attention}>
                <span>{stat.label}</span>
                <strong>{stat.value}</strong>
              </div>
            ))}
          </div>
        )
      )}
      {answer.counts && !answer.model ? (
        <VisuallyHidden>{answer.summary}</VisuallyHidden>
      ) : (
        <p>
          {answer.model
            ? answer.summary.replace(/\*\*([^*\n]+)\*\*/g, "$1")
            : answer.summary}
        </p>
      )}
      {answer.model && !answer.conversation && (
        <small>{model} · ตรวจสอบข้อมูลก่อนนำไปใช้</small>
      )}
      {answer.method && (
        <small>
          {answer.method === "local-model"
            ? "สรุปโดยโมเดลในเครื่อง"
            : "อ้างอิงข้อความล่าสุดในห้อง"}{" "}
          · อ่านอย่างเดียว
        </small>
      )}
    </>
  );
}
function RecordLine({ row, comparison }: { row: Row; comparison: boolean }) {
  const { d, go } = useOffice();
  const { close } = useResult();
  const { metric, view } = row;
  const ratio =
    comparison && metric && metric.total > 0
      ? (100 * metric.value) / metric.total
      : null;
  const content = (
    <span>
      <strong>{row.label}</strong>
      <small>
        {ratio === null ? row.detail : row.detail.replace(/\s*\([\d.]+%\)/, "")}
      </small>
      {ratio !== null && (
        <Group mt={6} gap="sm" wrap="nowrap">
          <Progress
            flex={1}
            color="var(--text)"
            value={ratio}
            aria-label={row.label}
            size={6}
          />
          <Text component="span" size="sm" fw={500}>
            {Math.round(ratio * 10) / 10}%
          </Text>
        </Group>
      )}
    </span>
  );
  return view && d.context.pages.includes(view) ? (
    <UnstyledButton
      className="helper-row"
      onClick={() => {
        close();
        go({ view, id: row.id, tab: row.tab, event: row.event });
      }}
    >
      {content}
      <ChevronRight size={16} aria-hidden />
    </UnstyledButton>
  ) : (
    <div className="helper-row">{content}</div>
  );
}
function Records({
  layout,
}: {
  layout: NonNullable<AssistantResult["layout"]>;
}) {
  const { answer } = useResult();
  const [ranked, sort] = useState(false);
  const rows = answer.items;
  const compare = layout === "comparison";
  const canRank = compare && rows.filter((x) => x.metric?.total).length > 1;
  const rate = (x: Row) =>
    x.metric?.total ? x.metric.value / x.metric.total : Infinity;
  const titles = {
    comparison: "ผลรายกิจกรรม",
    schedule: "กำหนดการ",
    queue: "รายการที่ต้องติดตาม",
    notes: "รายการที่เกี่ยวข้องในระบบ",
  };
  return (
    <>
      <Group mt="md" mb="xs" justify="space-between" gap="xs">
        <Text component="h4" size="sm" fw={600}>
          {titles[layout]}
        </Text>
        {canRank && (
          <Button
            size="xs"
            variant="default"
            leftSection={<ArrowDownWideNarrow size={14} />}
            aria-pressed={ranked}
            onClick={() => sort((x) => !x)}
          >
            {ranked ? "คืนลำดับเดิม" : "สัดส่วนน้อยก่อน"}
          </Button>
        )}
      </Group>
      {(canRank && ranked
        ? [...rows].sort((a, b) => rate(a) - rate(b))
        : rows
      ).map((row, i) => (
        <RecordLine key={i} row={row} comparison={compare} />
      ))}
    </>
  );
}
const summary = defineComponent({
  name: "Summary",
  description: "Scoped answer and source",
  props: z.object({}),
  component: Brief,
});
const records = defineComponent({
  name: "Records",
  description: "Interactive comparison, agenda or work list",
  props: z.object({
    layout: z.enum(["comparison", "schedule", "queue", "notes"]),
  }),
  component: ({ props }) => <Records layout={props.layout} />,
});
const nextDrafts: Record<string, WorkKind[]> = {
  my_tasks: ["task.assign", "task.progress"],
  open_cases: ["case.create"],
  team_workload: ["task.assign", "task.remind"],
  attendance: ["attendance.mark", "poll.save"],
  survey_responses: ["poll.remind", "poll.save"],
  chat_summary: ["member.note", "task.assign"],
  chat_waiting: ["member.note"],
  active_deals: ["deal.work", "deal.income"],
  crm_summary: ["member.note", "need.create"],
  staff: ["staff.create"],
  grades: ["score.save"],
};
function NextSteps() {
  const { answer, draft } = useResult();
  const { d, can } = useOffice();
  const topic = answer.topic;
  if (
    !topic ||
    topic === "my_scope" ||
    (answer.overdueOnly && !answer.items.length)
  )
    return null;
  const event =
    topic === "next_events" &&
    can("draft.save") &&
    can("event.save") &&
    d.cohort.state !== "alumni";
  const suggestedKinds: WorkKind[] = answer.overdueOnly
    ? [topic === "team_workload" ? "task.remind" : "task.progress"]
    : (nextDrafts[topic] ?? []);
  const kinds = suggestedKinds.filter(
    (kind) =>
      canPlan(d.context, kind) &&
      !planFields(d, { kind, values: {} }).some(
        (field) => field.options && !field.options.length && !field.optional,
      ),
  );
  if (
    !answer.overdueOnly &&
    topic === "team_workload" &&
    !kinds.length &&
    !d.people.some((x) => x.status === "approved")
  ) {
    const next = d.people.some((x) => x.status === "pending")
      ? "member.review"
      : "member.add";
    if (canPlan(d.context, next)) kinds.push(next);
  }
  const prompts = event
    ? ["ร่างกิจกรรม"]
    : kinds.map((k) => "ร่าง" + workForms[k].title);
  if (!prompts.length) return null;
  return (
    <Group mt="md" gap="xs" className="ask-actions">
      {prompts.map((label, i) => (
        <Button
          key={label}
          variant="default"
          onClick={() =>
            draft(event ? label : "ร่าง " + workForms[kinds[i]!].title)
          }
        >
          {label}
        </Button>
      ))}
    </Group>
  );
}
const actions = defineComponent({
  name: "NextSteps",
  description: "Permission-checked draft suggestions for this result",
  props: z.object({}),
  component: NextSteps,
});
const result = defineComponent({
  name: "Result",
  description: "One workspace answer",
  props: z.object({
    blocks: z.array(z.union([summary.ref, records.ref, actions.ref])),
  }),
  component: ({ props, renderNode }) => <>{renderNode(props.blocks)}</>,
});
const library = createLibrary({
  components: [result, summary, records, actions],
  root: "Result",
});

// Generate only the OpenUI layout. Model text, member messages, links and
// record identifiers stay in React bindings and cannot become instructions.
export default function AssistantResponse(binding: Binding) {
  const { answer } = binding;
  const layout =
    answer.layout === "comparison" ||
    answer.layout === "queue" ||
    answer.layout === "schedule"
      ? answer.layout
      : "notes";
  const response = answer.items.length
    ? 'root = Result([intro, list, steps])\nintro = Summary()\nlist = Records("' +
      layout +
      '")\nsteps = NextSteps()'
    : "root = Result([intro, steps])\nintro = Summary()\nsteps = NextSteps()";
  return (
    <Data.Provider value={binding}>
      <div data-openui={layout}>
        <Renderer library={library} response={response} isStreaming={false} />
      </div>
    </Data.Provider>
  );
}
