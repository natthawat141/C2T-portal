import {
  isStepCount,
  tool,
  ToolLoopAgent,
  type ToolSet,
  type StepResult,
} from "ai";
import { z } from "zod";
import type {
  AssistantResult,
  AssistantPreparation,
  OfficeContext,
} from "@c2t/types/office";
import { draftOptions, workForms } from "@c2t/types/office-plans";
import { instruction } from "./assistant-dialogue.js";
import { toolsFor, type Action, type Tool } from "./assistant-guide.js";
import {
  openRouterModel,
  ProviderError,
  providerNotice,
  type Model,
} from "./openrouter.js";
import {
  advice,
  providerReads,
  type AgentContext,
} from "./assistant-context.js";

// Model arguments describe content only. The local form owns defaults, links,
// event ids, recipients, deadlines, scores and all actual execution.
const title = z.string().trim().min(1).max(160);
const time = z
  .string()
  .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
  .refine(
    (s) =>
      Number.isFinite(Date.parse(s + "Z")) &&
      new Date(s + "Z").toISOString().slice(0, 16) === s,
  );
const event = z.strictObject({
  title,
  venue: z.string().max(200).optional(),
  type: z.enum(["event", "network", "class"]).optional(),
  starts: time.optional(),
  ends: time.optional(),
  description: z.string().max(1500).optional(),
});
const survey = z.strictObject({
  title,
  purpose: z.string().min(1).max(500),
  questions: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(500)
        .regex(/^[^\n\r]+$/),
    )
    .min(1)
    .max(20),
});
const announcement = z.strictObject({
  title,
  body: z.string().trim().min(1).max(2000),
});
const none = z.strictObject({});
type Output = {
  result: AssistantResult;
  totals: Record<string, string>;
  context?: AgentContext;
};
export type AgentRun = (
  name: Tool,
  args: {
    question?: string;
    room?: string;
    model?: Model;
    screen?: import("./assistant-screen.js").Screen;
  },
) => Promise<Output>;
type Choice = {
  name: string;
  title: string;
  read?: Action;
  draft?: string;
  schema: z.ZodType;
};

function choicesFor(a: OfficeContext, state: string) {
  const choices: Choice[] = toolsFor(a)
    .filter((t) => providerReads.includes(t.name))
    .map(({ name, title }) => ({ name, title, read: name, schema: none }));
  const { plans, event: canEvent, attendance } = draftOptions(a, state);
  const schema = z.strictObject({
    ...(canEvent && { events: z.array(event).max(5).optional() }),
    ...(plans.includes("poll.save") && {
      surveys: z.array(survey).max(5).optional(),
    }),
    ...(plans.includes("notice.send") && {
      announcements: z.array(announcement).max(5).optional(),
    }),
  });
  if (Object.keys(schema.shape).length)
    choices.push({
      name: "prepare_program",
      title:
        "เตรียมร่างที่แก้ไขได้ในครั้งเดียว รวมกิจกรรม แบบสำรวจ และประกาศใน Portal ตามคำขอ อย่างละหลายฉบับได้ รวมไม่เกิน 6 ฉบับ ระบุ starts และ ends เฉพาะที่ทราบ เป็นเวลาไทย YYYY-MM-DDTHH:mm ไม่ใส่เขตเวลา ถ้าไม่ทราบให้เว้น ห้ามส่งหรือเผยแพร่",
      schema,
    });
  for (const k of plans) {
    if (k === "poll.save" || k === "notice.send") continue;
    const draft = "ร่าง " + workForms[k].title;
    choices.push({
      name: "prepare_" + k.replaceAll(".", "_"),
      title: draft,
      draft,
      schema: none,
    });
  }
  if (attendance)
    choices.push({
      name: "prepare_checkin",
      title: "ร่างเช็กชื่อ",
      draft: "ร่างรอบเช็กชื่อ",
      schema: none,
    });
  return choices;
}

type Program = {
  events?: z.infer<typeof event>[];
  surveys?: z.infer<typeof survey>[];
  announcements?: z.infer<typeof announcement>[];
};
async function prepare(
  program: Program,
  run: AgentRun,
  local: AssistantResult,
  question: string,
): Promise<AssistantPreparation[]> {
  const drafts: AssistantPreparation[] = [];
  if (
    (program.events?.length ?? 0) +
      (program.surveys?.length ?? 0) +
      (program.announcements?.length ?? 0) >
    6
  )
    throw new ProviderError("เตรียมได้สูงสุด 6 ร่างต่อครั้ง กรุณาแบ่งคำขอ");
  // The model may repeat the whole original plan when asked to revise one
  // item. Keep only explicitly requested types in that case.
  if (/ปรับ|แก้|เปลี่ยน|แทน|เหลือ|revise|change|replace/i.test(question)) {
    const named = [
      /กิจกรรม|event/i.test(question),
      /แบบสอบถาม|แบบสำรวจ|survey/i.test(question),
      /ประกาศ|announcement/i.test(question),
    ];
    if (named.some(Boolean)) {
      if (!named[0]) delete program.events;
      if (!named[1]) delete program.surveys;
      if (!named[2]) delete program.announcements;
    }
  }
  for (const item of program.events ?? []) {
    const { result } = await run("ask_workspace", { question: "ร่างกิจกรรม" });
    if (result.proposal?.kind !== "event" || result.proposal.id)
      throw new Error();
    drafts.push({ proposal: { kind: "event", ...item } });
  }
  for (const item of program.surveys ?? []) {
    const { result } = await run("ask_workspace", { question: "ร่าง แบบสำรวจ" });
    if (
      result.plan?.kind !== "poll.save" ||
      item.questions.join("\n").length > 4000
    )
      throw new Error();
    const base = local.plan?.kind === "poll.save" ? local.plan : result.plan;
    drafts.push({
      plan: {
        kind: "poll.save",
        values: {
          ...base.values,
          ...item,
          questions: item.questions.join("\n"),
        },
      },
    });
  }
  for (const item of program.announcements ?? []) {
    const { result } = await run("ask_workspace", {
      question: /ทั้งรุ่น|ทุกคน/.test(question)
        ? "ร่างประกาศทั้งรุ่น"
        : "ร่าง ประกาศใน Portal",
    });
    if (result.plan?.kind !== "notice.send") throw new Error();
    drafts.push({
      plan: { kind: "notice.send", values: { ...result.plan.values, ...item } },
    });
  }
  if (!drafts.length) throw new Error();
  return drafts;
}

function safeText(text: string) {
  if (
    /(?:เผยแพร่|อนุมัติ|ส่งข้อความ|ส่งประกาศ|บันทึกเข้าระบบ|ลบข้อมูล|เปิดรุ่น)(?:สำเร็จ|เรียบร้อย|ให้แล้ว|แล้วครับ)|(?:I(?:'ve| have)? |successfully )(?:published|sent|approved|deleted)\b/i.test(
      text,
    )
  )
    throw new ProviderError("ไม่พบหลักฐานการทำรายการ กรุณาตรวจร่างและยืนยันด้วยตัวเอง");
  return text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/^#{1,6} +/gm, "");
}

// Diagnostics contain validated tool names only. Never copy arguments,
// history or provider responses into a second log.
export type AgentTrace = {
  selected?: Model;
  steps: number;
  tools: string[];
};

const maxSteps = 4;

// The SDK represents execution failures as tool results. Stop here so the
// next request can never include an exception or failed arguments.
function failedStep(step: StepResult<ToolSet>) {
  return step.content.some(
    (p) => p.type === "tool-error" || (p.type === "tool-call" && p.invalid),
  );
}

export async function askOpenRouter(
  model: Model,
  question: string,
  initial: Output,
  instructions: string,
  a: OfficeContext,
  run: AgentRun,
  trace: AgentTrace,
): Promise<AssistantResult> {
  const { result: local, context, totals } = initial;
  if (!context) return local;
  const request = instruction(question);
  const advising = advice(request);
  const guidance = local.guidance;
  const contentRequest =
    !guidance &&
    !advising &&
    (local.proposal?.kind === "event" ||
      local.plan?.kind === "poll.save" ||
      local.plan?.kind === "notice.send" ||
      /(?:ร่าง|เตรียม|สร้าง|draft|prepare).*(?:กิจกรรม|แบบสำรวจ|แบบสอบถาม|ประกาศ|event|survey|announcement)/i.test(
        request,
      ));
  const choices = guidance
    ? []
    : choicesFor(a, context.state)
        // A resolved read or a greeting must never turn into a write proposal.
        .filter(
          (c) => !(advising || local.topic || local.conversation) || !!c.read,
        )
        .filter((c) => !contentRequest || c.name === "prepare_program");
  const options = new Map(choices.map((c) => [c.name, c]));
  const required = contentRequest && options.has("prepare_program");
  const deadline = AbortSignal.timeout(35000);
  const reads: AssistantResult[] = [];
  const seen = new Set<string>();
  let localResult: AssistantResult | undefined;
  const tools: ToolSet = {};
  for (const choice of choices) {
    const { name, title: description, read } = choice;
    // Only aggregate reads have an executor. Draft tools stop the SDK loop
    // and are converted into local, reviewable forms below.
    tools[name] = read
      ? tool({
          description,
          inputSchema: none,
          async execute() {
            if (localResult) return {};
            trace.tools.push(name);
            const output = await run(read, { question });
            if (output.result.topic !== read || output.result.localOnly) {
              localResult = output.result;
              return {};
            }
            reads.push(output.result);
            return output.totals;
          },
        })
      : tool({ description, inputSchema: choice.schema });
  }

  try {
    const agent = new ToolLoopAgent({
      model: openRouterModel(model, trace, (calls) => {
        if (required && !calls.length)
          throw new ProviderError("โมเดลยังเตรียมร่างไม่ครบ");
        for (const call of calls) {
          const choice = options.get(call.function.name);
          if (!choice || seen.has(choice.name)) throw new Error();
          if (!choice.read && calls.length > 1)
            throw new ProviderError("แยกคำสั่งอ่านข้อมูลกับการเตรียมร่างแล้วลองอีกครั้ง");
          choice.schema.parse(JSON.parse(call.function.arguments));
          seen.add(choice.name);
        }
      }),
      instructions:
        instructions +
        "\nโมเดลที่เลือก " +
        model +
        (guidance ? "\nรอบนี้ตอบคำถามหรือแก้ความเข้าใจเท่านั้น หัวข้อ " + guidance : "") +
        "\nวันนี้ตามเวลาประเทศไทย " +
        context.today +
        (guidance
          ? ""
          : " ใช้ยอดจาก totals และอ้างชื่อแถวด้วย [[1]] ตามเลขแถวที่ให้ หากมีหลายร่างให้รวมไว้ใน prepare_program ครั้งเดียว เมื่อแก้ร่างให้ส่งเฉพาะร่างที่ขอแก้พร้อมเนื้อหาครบ"),
      tools,
      maxRetries: 0,
      maxOutputTokens: 2800,
      telemetry: { isEnabled: false },
      toolCallConcurrency: 1,
      stopWhen: [
        isStepCount(maxSteps),
        ({ steps }) => !!localResult || failedStep(steps.at(-1)!),
      ],
      prepareStep({ stepNumber }) {
        return {
          activeTools:
            stepNumber >= maxSteps - 1
              ? []
              : Object.keys(tools).filter((name) => !seen.has(name)),
          toolChoice:
            required && stepNumber === 0
              ? { type: "tool", toolName: "prepare_program" }
              : "auto",
        };
      },
    });
    const answer = await agent.generate({
      abortSignal: deadline,
      messages: [
        ...context.history,
        {
          role: "user",
          content: JSON.stringify({ question, totals: advising ? {} : totals }),
        },
      ],
    });
    if (localResult) return localResult;
    const last = answer.steps.at(-1)!;
    if (failedStep(last)) throw new Error();
    const call = last.toolCalls[0];
    if (call) {
      const choice = options.get(call.toolName);
      if (!choice || choice.read || last.toolCalls.length !== 1)
        throw new Error();
      trace.tools.push(choice.name);
      if (choice.draft)
        return (await run("ask_workspace", { question: choice.draft })).result;
      if (choice.name !== "prepare_program") throw new Error();
      const preparations = await prepare(
        call.input as Program,
        run,
        local,
        question,
      );
      return {
        title:
          preparations.length === 1
            ? "เตรียมร่างแล้ว"
            : "เตรียมไว้ " + preparations.length + " ร่าง",
        summary: "ตรวจและแก้ไขได้ทีละรายการ สมาชิกยังไม่เห็นจนกว่าคุณจะยืนยัน",
        items: [],
        preparations,
        model,
        conversation: true,
      };
    }
    if (!last.text.trim() || required) throw new Error();
    const summary = safeText(last.text.trim());
    if (reads.length > 1) {
      return {
        model,
        title: "สรุปข้อมูล",
        summary,
        items: reads.flatMap((r) => r.items.slice(0, 4)),
        sources: reads.flatMap((r) => (r.topic ? [r.topic] : [])),
      };
    }
    const result = reads[0] ?? local;
    if (!reads.length && (local.clarify || local.conversation || advising)) {
      return {
        model,
        title: "",
        summary,
        items: [],
        conversation: true,
        guidance,
      };
    }
    return {
      ...result,
      model,
      summary:
        result.layout === "comparison"
          ? summary.replace(
              /\[\[(\d+)\]\]|แถวที่\s*(\d+)/g,
              (token, ref, row) =>
                result.items[Number(ref ?? row) - 1]?.label ?? token,
            )
          : summary,
    };
  } catch (error) {
    return { ...(reads[0] ?? local), notice: providerNotice(error, deadline) };
  }
}
