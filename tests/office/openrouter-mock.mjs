// Loaded into the disposable Office API only. No provider network traffic.
import assert from "node:assert/strict";
assert.equal(process.env.C2T_OFFICE_TEST, "disposable");
assert.equal(process.env.OPENROUTER_API_KEY, "");
process.env.OPENROUTER_API_KEY = "qa-placeholder";
globalThis.fetch = async (url, options) => {
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "error");
  assert.equal(options.headers.Authorization, "Bearer qa-placeholder");
  const { model, messages, tools } = JSON.parse(options.body);
  assert.equal(messages.length, 2);
  const { question, totals } = JSON.parse(messages[1].content);
  assert(
    !/QA-ROOM|rm\.c1|qa-placeholder|Chen Wei|c1-e|@|grant|token/i.test(
      JSON.stringify(messages),
    ),
  );
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /ผู้ช่วยงานหลักสูตร C2T/);
  assert.match(messages[0].content, /ห้ามเขียนหรือตอบแชต/);
  if (question.startsWith("QA-intent-")) {
    assert(
      tools &&
        tools.every(
          (t) =>
            ![
              "chat_summary",
              "chat.send",
              "event.publish",
              "plan.save",
            ].includes(t.function.name),
        ),
    );
    const name = question.endsWith("-b")
      ? "prepare_member_add"
      : question.endsWith("fake")
        ? "event.publish"
        : "team_workload";
    const call = {
      type: "function",
      function: {
        name,
        arguments: question.endsWith("args")
          ? JSON.stringify({ id: "somebody" })
          : "{}",
      },
    };
    return Response.json({
      choices: [
        {
          message: {
            content: null,
            tool_calls: question.endsWith("many") ? [call, call] : [call],
          },
        },
      ],
    });
  }
  if (question === "ทดสอบจำกัดคำขอ")
    return Response.json(
      { error: { message: "hidden-body" } },
      { status: 429 },
    );
  if (question === "ทดสอบตัดการเชื่อมต่อ") throw new Error("hidden-body");
  if (question === "ทดสอบไม่มีข้อความ") return Response.json({ choices: [] });
  if (messages[0].content.includes("แยกข้อมูลกิจกรรม")) {
    const payload = JSON.parse(messages[1].content);
    assert.deepEqual(Object.keys(payload).sort(), ["question", "today"]);
    const fields = question.includes("QA-unsafe")
      ? { title: "forged", action: "event.publish", id: "foreign" }
      : {
          title: "QA Dinner",
          venue: "River Room",
          starts: "2031-01-15T18:00",
          ends: "2031-01-15T20:00",
          type: "network",
        };
    return Response.json({
      choices: [{ message: { content: JSON.stringify(fields) } }],
    });
  }
  const team = Object.hasOwn(totals, "ภาระงานของทีม");
  return Response.json({
    choices: [
      {
        message: {
          content:
            "ทดสอบ · " +
            model +
            " · " +
            (team ? "มีสิทธิ์ดูยอดรวมของทีม" : "ไม่มีสิทธิ์ดูยอดรวมของทีม"),
        },
      },
    ],
  });
};
