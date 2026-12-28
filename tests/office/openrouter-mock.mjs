// Loaded into the disposable Office API only. No provider network traffic.
import assert from "node:assert/strict";
assert.equal(process.env.C2T_OFFICE_TEST, "disposable");
assert.equal(process.env.OPENROUTER_API_KEY, "");
process.env.OPENROUTER_API_KEY = "qa-placeholder";
globalThis.fetch = async (url, options) => {
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "error");
  const headers = new Headers(options.headers);
  assert.equal(headers.get("authorization"), "Bearer qa-placeholder");
  assert.match(headers.get("user-agent"), /ai-sdk-agent\/tool-loop/);
  assert.equal(JSON.parse(options.body).max_tokens, 2800);
  const { model, messages, tools } = JSON.parse(options.body);
  assert(messages.length >= 2);
  assert.doesNotMatch(
    options.body,
    /QA-STAFF-PRIVATE|QA-private-event|QA Network note|๐๘๑-๒๓๔|qa＠example|internal note งบประมาณ/i,
  );
  // The SDK sends system instructions as content parts. Keep checking the
  // complete request above, then normalize only text for the semantic checks.
  for (const message of messages) {
    if (Array.isArray(message.content)) {
      assert(
        message.content.every(
          (part) => part.type === "text" && typeof part.text === "string",
        ),
      );
      message.content = message.content.map((part) => part.text).join("");
    }
  }
  const { question, totals } = JSON.parse(
    messages.findLast((m) => m.role === "user").content,
  );
  const tool = (name, args = {}) => ({
    id: "call-" + name,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  });
  const response = (content, tool_calls) =>
    Response.json({
      model,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content, tool_calls },
          finish_reason: tool_calls?.length ? "tool_calls" : "stop",
        },
      ],
    });
  assert(
    !/QA-ROOM|QA-Network|ดาวสามแฉก|อยากซื้อรถ Benz|เคยช่วยเรื่องไหนสำเร็จ|rm\.c1|qa-placeholder|Chen Wei|c1-e|@|grant|token/i.test(
      JSON.stringify(messages),
    ),
  );
  const checkTotals = (totals) => {
    for (const [key, value] of Object.entries(totals)) {
      assert.match(
        key,
        /^(?:งานที่ต้องทำก่อน|ภาระงานของทีม|กิจกรรมถัดไป|ผลตอบแบบสำรวจ|เคสบริการที่ยังเปิด|ดีลที่ต้องติดตาม|การเข้าเรียนแต่ละครั้ง|สรุปผลคะแนน|แถวที่ \d+)$/,
      );
      assert.match(
        value,
        /^(?:งานเปิด \d+ งาน · เกินนัด \d+ งาน|\d+ รายการ|\d+ จาก \d+)$/,
      );
    }
  };
  checkTotals(totals);
  messages
    .filter((m) => m.role === "tool")
    .forEach((m) => checkTotals(JSON.parse(m.content)));
  assert(
    !tools?.some((t) =>
      [
        "network_lookup",
        "crm_summary",
        "official_topics",
        "chat_summary",
      ].includes(t.function.name),
    ),
  );
  assert.doesNotMatch(
    messages[0].content,
    /network_lookup|crm_summary|official_topics|chat_summary/,
  );
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /ผู้ช่วยงานหลักสูตร C2T/);
  assert.match(messages[0].content, /บทบาทของผู้ถามคือ/);
  assert.match(messages[0].content, /กดปุ่มยืนยันเอง/);
  assert(!tools?.some((t) => t.function.name === "my_scope"));
  if (messages[0].content.includes("รอบนี้ตอบคำถามหรือแก้ความเข้าใจเท่านั้น")) {
    assert.equal(tools, undefined);
    assert.deepEqual(totals, {});
    assert(messages[0].content.includes(model));
    if (question.includes("QA-invent"))
      return response(null, [tool("prepare_member_add")]);
    if (question.includes("QA-stop"))
      return response(null, [tool("event.publish")]);
    if (messages[0].content.includes("หัวข้อ local"))
      return response("ค้นในระบบไม่ส่งคำถามไปยังโมเดลภายนอกครับ");
    if (messages[0].content.includes("หัวข้อ chat"))
      return response("อยากคุยเรื่องอะไรครับ");
    if (question === "what can you do?") {
      assert(!messages[0].content.includes("ภาระงานของทีม"));
      assert(messages[0].content.includes("เฉพาะดีลที่มอบหมาย"));
      return response("ผมช่วยดูเฉพาะดีลที่มอบหมายให้คุณครับ");
    }
    assert.match(messages[0].content, /ภาระงานของทีม/);
    return response("ผมช่วยสรุปภาระงานของทีมให้คุณได้ครับ");
  }
  if (question === "QA-recheck-history") {
    assert(!options.body.includes("QA-ordinary-project"));
    return response("ตรวจประวัติแล้ว");
  }
  if (question === "สวัสดี") return response("สวัสดีครับ มีอะไรให้ช่วยครับ");
  if (question.includes("QA-brief"))
    return response("ลองจัดช่วงจับคู่เรื่องการส่งออก 20 นาที");
  if (question === "QA-combine") {
    if (messages.at(-1).role === "tool") {
      assert.deepEqual(
        messages.slice(-2).map((x) => x.tool_call_id),
        ["call-team_workload", "call-open_cases"],
      );
      assert.deepEqual(
        messages.slice(-2).map((m) => Object.keys(JSON.parse(m.content))),
        [["ภาระงานของทีม"], ["เคสบริการที่ยังเปิด"]],
      );
      assert(
        !/name|member|account|id|label/.test(
          JSON.stringify(messages.slice(-2).map((x) => x.content)),
        ),
      );
      return response("ดูงานเกินกำหนดก่อนเปิดเคสใหม่");
    }
    return response(null, [tool("team_workload"), tool("open_cases")]);
  }
  if (question.includes("QA-bundle")) {
    assert(
      messages.some(
        (m) => m.role === "assistant" && m.content.includes("จับคู่เรื่องการส่งออก"),
      ),
    );
    assert(messages.every((m) => !m.content?.includes("QA-LOCAL")));
    return response(null, [
      tool("prepare_program", {
        events: [
          {
            title: "Export Club",
            venue: "Hall",
            type: "network",
            starts: "2031-01-15T18:00",
            ends: "2031-01-15T20:00",
            description: "จับคู่เรื่องการส่งออก",
          },
        ],
        surveys: [
          {
            title: "Export",
            purpose: "ความสนใจ",
            questions: ["สนใจตลาดใด", "สนใจอะไรอีก"],
          },
        ],
        announcements: [
          { title: "Export invite", body: "พบกันในงาน Export Club" },
        ],
      }),
    ]);
  }
  if (messages.at(-1).role === "tool") return response("ตรวจข้อมูลแล้ว");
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
      id: "qa-call",
      type: "function",
      function: {
        name,
        arguments: question.endsWith("args")
          ? JSON.stringify({ id: "somebody" })
          : "{}",
      },
    };
    if (question.endsWith("-duplicate-id"))
      return response(null, [call, { ...tool("open_cases"), id: call.id }]);
    if (question.endsWith("-mixed"))
      return response(null, [call, tool("prepare_member_add")]);
    if (question.endsWith("-unavailable"))
      return response(null, [call, tool("event.publish")]);
    return response(null, question.endsWith("many") ? [call, call] : [call]);
  }
  if (question === "ทดสอบจำกัดคำขอ")
    return Response.json(
      { error: { message: "hidden-body" } },
      { status: 429 },
    );
  if (question === "ทดสอบตัดการเชื่อมต่อ") throw new Error("hidden-body");
  if (question === "ทดสอบไม่มีข้อความ") return Response.json({ choices: [] });
  if (
    JSON.parse(options.body).tool_choice?.function?.name === "prepare_program"
  ) {
    const fields = question.includes("QA-unsafe")
      ? { title: "forged", action: "event.publish", id: "foreign" }
      : {
          title: "QA Dinner",
          venue: "River Room",
          starts: "2031-01-15T18:00",
          ends: "2031-01-15T20:00",
          type: "network",
        };
    return response(null, [tool("prepare_program", { events: [fields] })]);
  }
  const team = Object.hasOwn(totals, "ภาระงานของทีม");
  return response(
    "ทดสอบ · " +
      model +
      " · " +
      (team ? "มีสิทธิ์ดูยอดรวมของทีม" : "ไม่มีสิทธิ์ดูยอดรวมของทีม"),
  );
};
