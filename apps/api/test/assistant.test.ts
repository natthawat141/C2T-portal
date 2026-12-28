import assert from "node:assert/strict";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import type { AssistantResult, OfficeData } from "@c2t/types/office";
import {
  askOpenRouter,
  type AgentTrace,
} from "../src/admin/office/assistant-agent.js";
import { models } from "../src/admin/office/openrouter.js";
import { assist, assistantTotals } from "../src/admin/office/assistant.js";
import { privateText } from "../src/admin/office/assistant-context.js";
import {
  assistantHistory,
  checkAssistantTurn,
  conversationHint,
} from "../src/admin/office/assistant-history.js";
import type { Ctx } from "../src/admin/office/facts.js";
import { Input } from "../src/admin/office/input.js";

function fixture() {
  const now = "2031-01-15T09:00:00+07:00";
  const late = "2031-01-15T01:00:00Z";
  const later = "2031-01-15T03:00:00Z";
  const tomorrow = "2031-01-15T17:15:00Z";
  const deals = [
    { id: "later", due: later },
    { id: "late", due: late },
    { id: "returned", due: late, stage: "returned" },
    { id: "paused", due: late, paused: true },
    { id: "next", due: tomorrow },
    { id: "no-date", due: "" },
  ].map((row) => ({
    topic: row.id,
    name: "Demo",
    stage: "new",
    history: [],
    ...row,
  }));
  const cases = [
    { id: "closed", canOpen: true, state: "resolved", due: late },
    { id: "current", canOpen: true, due: later },
    { id: "masked", canOpen: false, due: late },
    { id: "future", canOpen: true, due: tomorrow },
  ].map((row) => ({ subject: "Private case", messages: [], ...row }));
  const d = {
    context: {
      id: "staff",
      role: "B",
      grant: "bd",
      cohort: "c1",
      pages: ["deals", "cases", "tasks"],
      actions: ["deal.work"],
    },
    cohort: { number: 1, state: "active" },
    now,
    deals,
    cases,
    people: [],
    meetings: [],
    staff: [],
    accounts: [],
    invites: [],
    history: [],
    tasks: [],
    needs: [],
    assistantDrafts: [],
    workDrafts: [],
  } as unknown as OfficeData;
  const c = {
    a: d.context,
    cohort: "c1",
    tx: { staffAction: { create: async () => {} } },
  } as unknown as Ctx;
  return { c, d };
}
const ids = (result: AssistantResult) => result.items.map((item) => item.id);

test("deal queue excludes paused and returned deals and compares due instants", async () => {
  const { c, d } = fixture();
  const all = await assist(c, d, "active_deals", {});
  assert.deepEqual(ids(all), ["late", "later", "next", "no-date"]);
  const late = await assist(c, d, "active_deals", { question: "overdue" });
  assert.deepEqual(ids(late), ["late"]);
  assert.deepEqual(Object.values(assistantTotals(late)), ["1 รายการ"]);
});

test("Thai date and overdue follow-ups keep the case or deal queue and Bangkok day", async () => {
  const { c, d } = fixture();
  for (const [topic, expected] of [
    ["active_deals", "next"],
    ["open_cases", "future"],
  ] as const) {
    const result = await assist(c, d, "ask_workspace", {
      question: "แล้วพรุ่งนี้ล่ะ",
      previous: { topic },
    });
    assert.equal(result.topic, topic);
    assert.deepEqual(ids(result), [expected]);
  }
  const cases = await assist(c, d, "ask_workspace", {
    question: "เฉพาะเกินกำหนด",
    previous: { topic: "open_cases" },
  });
  assert.equal(cases.topic, "open_cases");
  assert.deepEqual(ids(cases), [undefined]);
});

test("Thai overdue briefing respects explicit days and provides a follow-up topic", async () => {
  const { c, d } = fixture();
  const first = await assist(c, d, "ask_workspace", {
    question: "วันนี้ดีลไหนเกินนัด",
  });
  assert.equal(first.topic, "active_deals");
  assert.deepEqual(ids(first), ["late"]);
  const tomorrow = await assist(c, d, "ask_workspace", {
    question: "พรุ่งนี้ดีลไหนเกินนัด",
  });
  assert.deepEqual(ids(tomorrow), []);
  const next = await assist(c, d, "ask_workspace", {
    question: "แล้วพรุ่งนี้ล่ะ",
    previous: first,
  });
  assert.deepEqual(ids(next), ["next"]);
});

test("revoking detail access hides the prompt, answer and follow-up context even if the id remains", async () => {
  const { d, c } = fixture();
  for (const topic of ["active_deals", "open_cases"] as const) {
    const answer = await assist(c, d, topic, { question: "today" });
    const entry = {
      prompt: "private request",
      answer: { ...answer, model: "stub" },
    };
    const row = {
      seq: 1,
      thread: "t",
      recorded_at: d.now,
      entry: JSON.stringify(entry),
    };
    const context = {
      ...c,
      tx: { $queryRaw: async () => [row] },
    } as unknown as Ctx;
    const history = async () =>
      (await assistantHistory(context, d, new Input({ thread: "t" })))
        .turns?.[0];
    assert.equal((await history())?.prompt, entry.prompt);
    await checkAssistantTurn(c.a, d.context, entry, async () => d);
    if (topic === "open_cases")
      d.cases.find((t) => t.id === "current")!.canOpen = false;
    else d.deals.find((t) => t.id === "late")!.contactAllowed = false;
    const hidden = await history();
    assert.equal(hidden?.hidden, true);
    assert.notEqual(hidden?.prompt, entry.prompt);
    assert.deepEqual(hidden?.answer.items, []);
    assert.equal(await conversationHint(context, d, "t"), undefined);
    await assert.rejects(
      checkAssistantTurn(c.a, d.context, entry, async () => d),
      ForbiddenException,
    );
  }
});

test("delayed responses recheck current draft actions and local chat avoids extra reads", async () => {
  const { d, c } = fixture();
  const answer: AssistantResult = {
    title: "",
    summary: "",
    items: [],
    proposal: { kind: "event" },
    model: "stub",
  };
  const entry = { prompt: "ร่างกิจกรรม", answer };
  d.context.actions.push("draft.save");
  await assert.rejects(
    checkAssistantTurn(c.a, d.context, entry, async () => d),
    ForbiddenException,
  );
  d.context.actions.push("event.save");
  await checkAssistantTurn(c.a, d.context, entry, async () => d);
  const local = {
    prompt: "สวัสดี",
    answer: { title: "", summary: "", items: [] },
  };
  await checkAssistantTurn(c.a, d.context, local, async () =>
    assert.fail("unexpected projection"),
  );
  await assert.rejects(
    checkAssistantTurn(
      c.a,
      { ...d.context, actions: [] },
      local,
      async () => d,
    ),
    ForbiddenException,
  );
});

test("short direct messages and visible case subjects stay local", () => {
  const { d } = fixture();
  d.chat = {
    threads: [
      { kind: "direct", posts: [{ text: "ผลตรวจปกติ" }, { text: "ครับ" }] },
    ],
  } as unknown as OfficeData["chat"];
  assert.equal(privateText(d, "ช่วยคิดแผนงานครับ"), false);
  assert.equal(privateText(d, "ช่วยวิเคราะห์ ผลตรวจปกติ"), true);
  assert.equal(privateText(d, "ช่วยวิเคราะห์ Private case"), true);
});

test("C2T AI explains the mode and recovers from quoted replies without opening a workflow", async () => {
  const { c, d } = fixture();
  const question = "โหมดค้นหาข้อมูลในระบบเท่านั้นคืออะไร";
  const previous = await assist(c, d, "ask_workspace", { question });
  for (const text of [
    question,
    "้โหมดค้าหาข้อมูลในระบบเท่านั้นคืออะไร",
    "คำว่า “ค้นในระบบ” หมายถึงอะไร",
    "มันเกี่ยวยังไงกับที่ถาม",
    'ผมถามว่า "โหมดค้นในระบบคืออะไร" แต่คุณตอบว่า "ร่างแบบสำรวจ ตอบแชตแทนคุณ" มันเกี่ยวยังไง',
    "ทำไมคุณตอบว่า “สร้างกิจกรรม” ตอนถามโหมดค้นในระบบ",
  ]) {
    const result = await assist(c, d, "ask_workspace", {
      question: text,
      previous,
    });
    assert.equal(result.guidance, "local", text);
    assert.match(result.summary, /ไม่ส่งคำถาม/);
    assert(
      !result.items.length &&
        !result.plan &&
        !result.proposal &&
        !result.reviewDrafts,
    );
  }
  for (const question of [
    "chat",
    "Chat",
    "แชต",
    "ไม่ต้องเปิดแชต",
    "อธิบายคำว่า “ร่างแบบสำรวจ”",
    "ทำไมคุณตอบว่า ‘สร้างกิจกรรม’",
  ]) {
    const result = await assist(c, d, "ask_workspace", { question });
    assert(
      result.conversation &&
        !result.plan &&
        !result.proposal &&
        !result.items.length,
      question,
    );
  }
  assert.equal(privateText(d, "chat"), false);
  assert.equal(privateText(d, "chat กับสมาชิก"), true);
  assert.equal(privateText(d, "แชต 0812345678"), true);
});

test("SDK bounds the loop and never forwards a failed read or private rows", async (t) => {
  const { d } = fixture();
  const env = process.env;
  process.env = {
    ...env,
    NODE_ENV: "development",
    C2T_OFFICE_REVIEW: "local-only",
    C2T_PUBLIC_ORIGIN: "",
    C2T_POSTGRES_URL: "",
    OPENROUTER_API_KEY: "test-only",
  };
  t.after(() => {
    process.env = env;
  });

  const sequence = ["open_cases", "my_tasks", "active_deals"];
  const requests: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const name = sequence[requests.length];
      requests.push(String(options.body));
      return Response.json({
        choices: [
          {
            finish_reason: name ? "tool_calls" : "stop",
            message: {
              role: "assistant",
              content: name ? null : "สรุปแล้วครับ",
              tool_calls: name
                ? [
                    {
                      id: name,
                      type: "function",
                      function: { name, arguments: "{}" },
                    },
                  ]
                : undefined,
            },
          },
        ],
      });
    },
  );
  const trace: AgentTrace = { steps: 0, tools: [] };
  const ask = (fail: boolean) =>
    askOpenRouter(
      models[0],
      "สรุปสิ่งที่ต้องทำ",
      {
        result: { items: [], title: "", summary: "local" },
        totals: {},
        context: { today: "2031-01-15", state: "active", history: [] },
      },
      "C2T AI",
      d.context,
      async (topic) => {
        if (fail) throw new Error("private-exception");
        return {
          result: {
            topic,
            items: [],
            title: "",
            summary: "private-detailed-row",
          },
          totals: { count: "2" },
        };
      },
      trace,
    );
  const failure = await ask(true);
  assert.equal(requests.length, 1);
  assert(failure.notice && !failure.model);
  assert.doesNotMatch(JSON.stringify(failure), /private-exception/);
  requests.length = 0;
  trace.steps = 0;
  trace.tools = [];
  const result = await ask(false);
  assert.equal(result.summary, "สรุปแล้วครับ");
  assert.equal(requests.length, 4);
  assert.equal(trace.steps, 4);
  assert.deepEqual(trace.tools, sequence);
  assert.doesNotMatch(
    requests.join(""),
    /private-detailed-row|private-exception/,
  );
  assert.equal(JSON.parse(requests[3]!).tools, undefined);
  assert.equal(JSON.parse(requests[3]!).tool_choice, undefined);
});
