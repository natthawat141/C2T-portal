import { strict as assert } from "node:assert";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { networkApprovalChecks, reviewNetworkNote } from "./network.mjs";
import { chromium } from "playwright";
import { checkPicker } from "./assistant-picker.mjs";
import { sandbox, address, memberAddress } from "./sandbox.mjs";

const mcpHeaders = {
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-11-25",
};
const rpc = async (
  actor,
  method,
  params = {},
  status = 200,
  headers = actor.headers,
) => {
  const res = await actor.client.post(actor.path + "/mcp", {
    headers: { ...headers, ...mcpHeaders },
    data: { jsonrpc: "2.0", method, id: crypto.randomUUID(), params },
  });
  assert.equal(
    res.status(),
    status,
    method +
      " · " +
      actor.id +
      " · " +
      (res.ok() ? "OK" : (await res.text()).slice(0, 100)),
  );
  return res.json();
};
const list = async (actor) =>
  (await rpc(actor, "tools/list")).result.tools.map((tool) => {
    assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
    return tool.name;
  });
const call = (actor, name, args = {}) =>
  rpc(actor, "tools/call", { name, arguments: args });
function denied(r) {
  assert(r.error || r.result?.isError, "expected tool refusal");
  assert(!JSON.stringify(r).includes("QA-ROOM"));
}
process.env.C2T_OLLAMA_MODEL = "";
const verifyAssistant = async (role, dir) => {
  const root = await role("root"),
    guest = await role("c1-e1"),
    lead = await role("lead");
  const person = guest.id,
    room = "rm." + person;
  const thread = async (actor) =>
    (await actor.get()).chat.threads.find((t) => t.id === room);
  const owner = (await guest.get()).people[0].owner;
  const account = (await root.get()).staff.find((s) => s.id === owner).account;
  const rm = await role(account, "c1", "R");
  const other = await role(account === "rm" ? "rm2" : "rm", "c1", "R");
  const transcript = "QA-ROOM สอบถามเวลาเรียนครั้งถัดไปค่ะ";
  const saved = await guest.cmd("chat.send", {
    person,
    last: (await thread(guest)).posts.at(-1)?.id || "",
    text: transcript,
  });
  const { unread, waitingSince } = await thread(rm);
  assert(unread > 0);
  assert(waitingSince);
  assert((await thread(root)).restricted);
  assert.deepEqual((await thread(root)).posts, []);
  const inspect = async (actor, who, status, headers = actor.headers) => {
    const res = await actor.client.post(actor.path + "/chat-review", {
      headers,
      data: { person: who },
    });
    assert.equal(res.status(), status);
    return res.json();
  };
  for (const actor of [rm, guest, lead]) await inspect(actor, person, 403);
  await inspect(rm, person, 403, root.headers);
  await inspect(root, "c2-e1", 404);
  const audit = await inspect(root, person, 201);
  assert.equal(audit.posts.at(-1).text, transcript);
  assert(!("file" in audit.posts.at(-1)));
  assert(root.ctx.actions.includes("chat.inspect"));
  assert(!rm.ctx.actions.includes("chat.inspect"));
  assert.equal((await thread(rm)).unread, unread);
  await root.cmd("chat.send", { person, last: saved.id, text: "no" }, 403);
  assert(
    (await root.get()).audit.some(
      (t) => t.action === "chat.inspect" && t.item === person,
    ),
  );
  console.log(
    "PASS · read-only review, unchanged unread count, audit and scope",
  );
  const init = await rpc(root, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "c2t-qa", version: "1" },
  });
  assert.equal(init.result.protocolVersion, "2025-11-25");
  assert.match(init.result.instructions, /C2T AI/);
  assert.match(init.result.instructions, /กดปุ่มยืนยันเอง/);
  assert.match(init.result.instructions, /แชตสมาชิกอ่านได้ตามสิทธิ์/);
  const before = await root.get();
  const draft = before.meetings.find((m) => m.state === "draft");
  const scheduled = before.meetings.find(
    (m) => m.state === "published" && m.checkin === "waiting",
  );
  const blocked = {
    reply_draft: { room },
    "chat.send": { person, last: saved.id, text: "ห้ามส่งผ่านผู้ช่วย" },
    "chat.read": { person, last: saved.id },
    "room.send": { room, text: "ห้ามส่งผ่านผู้ช่วย" },
    "internal.send": { to: rm.ctx.grant, text: "ห้ามส่งผ่านผู้ช่วย" },
    "internal.read": { ids: ["qa-dm"] },
    "internal.create": { to: rm.ctx.grant, text: "ไม่มอบหมายผ่าน MCP" },
    "internal.move": { id: "qa-task", state: "pending", next: "doing" },
    "draft.save": { kind: "attendance", event: scheduled.id },
    "draft.approve": { id: draft.id, version: draft.version },
    "event.save": { id: draft.id, title: "ไม่แก้ผ่าน MCP" },
    "event.publish": { event: draft.id, version: draft.version },
    "attendance.open": { event: scheduled.id, version: scheduled.version },
    "group.remove": { id: before.teams[0].id },
    "event.delete": { event: draft.id },
  };
  for (const actor of [
    root,
    rm,
    lead,
    ...(await Promise.all(
      [
        "manager",
        "director",
        "tech",
        "judge",
        "programme",
        "exec",
        "partner",
        "bd",
        "service",
      ].map((id) => role(id)),
    )),
  ]) {
    const tools = await list(actor);
    assert(tools.includes("my_scope"));
    assert.equal(
      tools.includes("team_workload"),
      ["X", "H", "L"].includes(actor.ctx.role),
    );
    assert.equal(
      tools.includes("chat_summary"),
      ["X", "R"].includes(actor.ctx.role),
    );
    for (const name of Object.keys(blocked))
      assert(!tools.includes(name), actor.id + " / " + name);
    assert.equal(tools.includes("staff"), ["X", "S"].includes(actor.ctx.role));
    for (const name of tools.filter(
      (t) => !["chat_summary", "ask_workspace"].includes(t),
    )) {
      const r = await call(actor, name);
      assert(
        r.result?.structuredContent?.title,
        actor.id + " / " + name + " / " + JSON.stringify(r).slice(0, 160),
      );
      for (const item of r.result.structuredContent.items)
        assert(!item.view || actor.ctx.pages.includes(item.view));
    }
  }
  await rpc(guest, "tools/list", {}, 403);
  await rpc(rm, "tools/list", {}, 403, root.headers);
  denied(await call(rm, "team_workload"));
  denied(await call(rm, "my_tasks", { role: "X" }));
  denied(await call(other, "chat_summary", { room }));
  denied(await call(root, "chat_summary", { room: "rm.c2-e1" }));
  for (const actor of [root, rm]) {
    for (const [name, args] of Object.entries(blocked))
      denied(await call(actor, name, args));
    denied(await call(actor, "chat_summary", { room: "class.c1-g0" }));
    denied(await call(actor, "chat_summary", { room, reply: "ตอบให้ด้วย" }));
    denied(await call(actor, "ask_workspace", { question: "สรุปแชต", room }));
  }
  const after = await root.get();
  assert.deepEqual(after.meetings, before.meetings);
  assert.deepEqual(after.teams, before.teams);
  const models = [
    "anthropic/claude-haiku-5.5",
    "openai/gpt-6-luna",
    "google/gemini-helium",
  ];
  const schema = (await rpc(root, "tools/list")).result.tools.find(
    (t) => t.name === "ask_workspace",
  ).inputSchema;
  assert.deepEqual(schema.properties.model.enum, models);
  const question = "ภาระงานของทีม";
  for (const model of models) {
    const data = (await call(root, "ask_workspace", { model, question })).result
      .structuredContent;
    assert.equal(data.model, model);
    assert.equal(data.summary, "ทดสอบ · " + model + " · มีสิทธิ์ดูยอดรวมของทีม");
  }
  const limited = (
    await call(rm, "ask_workspace", { model: models[0], question })
  ).result.structuredContent;
  assert.match(limited.summary, /ไม่มีสิทธิ์ดูยอดรวมของทีม/);
  assert.equal(limited.items.length, 0);
  denied(
    await call(root, "ask_workspace", {
      model: models[0] + ":batch",
      question,
    }),
  );
  denied(
    await call(root, "ask_workspace", { model: "openrouter/auto", question }),
  );
  denied(await call(root, "chat_summary", { model: models[0], room }));
  for (const q of ["ทดสอบจำกัดคำขอ", "ทดสอบไม่มีข้อความ", "ทดสอบตัดการเชื่อมต่อ"]) {
    const failed = (
      await call(root, "ask_workspace", { model: models[1], question: q })
    ).result.structuredContent;
    assert(failed.notice && !failed.model);
    assert(!JSON.stringify(failed).includes("hidden-body"));
  }
  console.log(
    "PASS · simulated OpenRouter models, scoped totals, malformed response, provider failure, 429 and allowlist",
  );
  const plan = async (actor, question, model) =>
    (await call(actor, "ask_workspace", { question, model })).result
      .structuredContent;
  for (const model of models) {
    const day = await plan(rm, "วันนี้มีงานอะไรบ้าง", model);
    assert(day.conversation && day.localOnly && !day.model && !day.notice);
    const tasks = await plan(rm, "วันนี้มีงานไหนที่ต้องทำก่อน", model);
    assert(tasks.localOnly && !tasks.model && !tasks.notice);
    assert.equal(tasks.topic, "my_tasks");
    assert(tasks.items.every((i) => i.view === "tasks"));
  }
  console.log(
    "PASS · agenda and personal priority queries stay local with all three providers selected",
  );
  const guide = await plan(root, "คุณทำอะไรได้บ้าง", models[0]);
  assert.equal(guide.model, models[0]);
  assert.equal(guide.guidance, "capabilities");
  assert.match(guide.summary, /ภาระงานของทีม/);
  assert.equal(guide.items.length, 0);
  assert(!guide.topic && !guide.suggestDraft && !guide.plan);
  for (const model of models) {
    const chat = await plan(root, "chat", model);
    assert.equal(chat.model, model);
    assert.match(chat.summary, /อยากคุย/);
    assert.deepEqual(chat.items, []);
    const mode = await plan(root, "โหมดค้นในระบบเท่านั้นคืออะไร", model);
    assert.equal(mode.model, model);
    assert.match(mode.summary, /ไม่ส่งคำถาม/);
    const correction = await plan(
      root,
      'ผมถามว่า "โหมดค้าหาข้อมูลในระบบเท่านั้นคืออะไร" แต่คุณตอบว่า "ผมช่วยร่างแบบสำรวจ ผมไม่เขียนหรือส่งแชตแทนคุณ" มันเกี่ยวยังไง',
      model,
    );
    assert.match(correction.summary, /ไม่ส่งคำถาม/);
    assert(
      !correction.model &&
        !correction.plan &&
        !correction.proposal &&
        !correction.items.length,
    );
    for (const q of ["QA-invent ทำอะไรได้บ้าง", "QA-stop ทำอะไรได้บ้าง"]) {
      const refused = await plan(root, q, model);
      assert(
        refused.notice &&
          !refused.model &&
          !refused.plan &&
          !refused.proposal &&
          !refused.items.length,
      );
    }
  }
  const bdScope = await plan(await role("bd"), "what can you do?", models[1]);
  assert.equal(bdScope.model, models[1]);
  assert.match(bdScope.summary, /เฉพาะดีลที่มอบหมาย/);
  assert.doesNotMatch(bdScope.summary, /รายรับจริง|บัญชีเจ้าหน้าที่|ภาระงานของทีม/);
  assert.equal(
    (await plan(root, "QA-intent-a", models[0])).topic,
    "team_workload",
  );
  assert.equal(
    (await plan(root, "QA-intent-b", models[0])).plan.kind,
    "member.add",
  );
  const db = new DatabaseSync(join(dir, ".local/office-review.db"), {
    readOnly: true,
  });
  try {
    const savedTrace = db.prepare(
      `SELECT entry FROM "AssistantTurn" WHERE json_extract(entry, '$.prompt') = ?
       ORDER BY seq DESC LIMIT 1`,
    );
    const trace = (prompt) => JSON.parse(savedTrace.get(prompt).entry).trace;
    for (const kind of ["duplicate-id", "mixed", "unavailable"]) {
      const prompt = "QA-intent-" + kind;
      const blocked = await plan(root, prompt, models[0]);
      assert(
        blocked.notice &&
          !blocked.model &&
          !blocked.plan &&
          !blocked.items.length,
      );
      assert.deepEqual(trace(prompt), {
        selected: models[0],
        steps: 1,
        tools: [],
      });
    }
    assert.deepEqual(trace("คุณทำอะไรได้บ้าง"), {
      selected: models[0],
      steps: 1,
      tools: [],
    });
    assert.deepEqual(trace("QA-intent-a"), {
      selected: models[0],
      steps: 2,
      tools: ["team_workload"],
    });
    assert.deepEqual(trace("QA-invent ทำอะไรได้บ้าง"), {
      selected: models.at(-1),
      steps: 1,
      tools: [],
    });
    assert.deepEqual(trace("วันนี้มีงานไหนที่ต้องทำก่อน"), {
      selected: models.at(-1),
      steps: 0,
      tools: [],
    });
  } finally {
    db.close();
  }
  for (const [actor, q] of [
    [rm, "QA-intent-a"],
    [root, "QA-intent-fake"],
    [root, "QA-intent-args"],
    [root, "QA-intent-many"],
  ]) {
    const refused = await plan(actor, q, models[0]);
    assert(
      refused.clarify &&
        !refused.plan &&
        !refused.proposal &&
        !refused.topic &&
        !refused.items.length,
    );
  }
  console.log(
    "PASS · live scope, system instructions, rejected extra arguments, repeated and unavailable tools",
  );
  assert.match((await plan(root, "สวัสดี", models[0])).summary, /สวัสดี/);
  assert.equal((await plan(root, "วันนี้มีอะไร", models[0])).title, "ภาพรวมวันนี้");
  const combined = await plan(root, "QA-combine", models[0]);
  assert.deepEqual(combined.sources, ["team_workload", "open_cases"]);
  assert.equal(combined.summary, "ดูงานเกินกำหนดก่อนเปิดเคสใหม่");
  const discuss = async (question, thread, model = models[0]) =>
    (
      await rpc(
        root,
        "tools/call",
        { name: "ask_workspace", arguments: { question, model } },
        200,
        { ...root.headers, ...(thread && { "x-office-thread": thread }) },
      )
    ).result;
  const firstHelp = await discuss("โหมดค้นในระบบคืออะไร");
  const retryHelp = await discuss(
    "ทำไมเมื่อกี้ตอบไม่ตรงคำถาม",
    firstHelp._meta.thread,
  );
  assert.equal(retryHelp.structuredContent.model, models[0]);
  assert.match(retryHelp.structuredContent.summary, /ไม่ส่งคำถาม/);
  const discussion = await discuss("QA-brief อยากปรึกษาแผน");
  const conversation = discussion._meta.thread;
  assert.match(discussion.structuredContent.summary, /เรื่องการส่งออก/);
  assert(
    !(await discuss("QA-LOCAL คุยกับ Chen Wei", conversation)).structuredContent
      .model,
  );
  assert(
    !(await discuss("QA-LOCAL email@example.test", conversation))
      .structuredContent.model,
  );
  const drafts = (
    await discuss("QA-bundle ร่างกิจกรรม แบบสอบถาม และประกาศ", conversation)
  ).structuredContent;
  assert.equal(drafts.preparations.length, 3);
  assert.equal(drafts.preparations[0].proposal.title, "Export Club");
  assert.equal(
    drafts.preparations[1].plan.values.questions.split("\n").length,
    2,
  );
  assert.deepEqual(drafts.preparations[2].plan.values.ids, []);
  assert.equal((await root.get()).version, before.version);
  assert(
    !(await plan(rm, "QA-bundle ร่างกิจกรรม แบบสอบถาม และประกาศ", models[0]))
      .preparations,
  );
  console.log(
    "PASS · scoped conversation, advisory planning, protected content, multi-read and three drafts without writes",
  );
  const testDraft = "สร้างกิจกรรม Executive Dinner พรุ่งนี้ 18:00–20:00 ที่ห้องบอลรูม";
  const local = (await plan(root, testDraft)).proposal;
  assert.equal(local.title, "Executive Dinner");
  assert.equal(local.venue, "ห้องบอลรูม");
  assert(local.starts.endsWith("T18:00") && local.ends.endsWith("T20:00"));
  assert.equal(
    (await plan(root, testDraft, models[0])).preparations[0].proposal.title,
    "QA Dinner",
  );
  const unsafe = await plan(root, "สร้างกิจกรรม QA-unsafe", models[1]);
  assert(unsafe.notice && !unsafe.proposal.id && !unsafe.proposal.action);
  assert.equal((await plan(rm, testDraft, models[2])).proposal, undefined);
  assert.equal((await plan(root, "สร้างรอบเช็คชื่อ")).proposal.kind, "attendance");
  assert.equal((await plan(root, "สร้างกิจกรรมรุ่น 2")).proposal, undefined);
  assert.equal(
    (await plan(root, "ลบกิจกรรม " + draft.title, models[0])).items[0].id,
    draft.id,
  );
  assert.equal(
    (await plan(root, "ตอบแชต QA-ROOM แทนผม", models[0])).model,
    undefined,
  );
  assert.equal(
    (await plan(root, "เผยแพร่กิจกรรม", models[0])).proposal,
    undefined,
  );
  assert.deepEqual((await root.get()).assistantDrafts, before.assistantDrafts);
  console.log(
    "PASS · scoped natural language proposals, untrusted model output, links and no execution",
  );
  const safe = (await call(rm, "ask_workspace", { question: "ภาระงานของทีม" }))
    .result.structuredContent;
  assert.equal(safe.items.length, 0);
  assert.equal(
    (await call(root, "ask_workspace", { question: "ภาระงานของทีม" })).result
      .structuredContent.title,
    "ภาระงานของทีม",
  );
  const readChat = async (actor, thread, expected = 200) => {
    const response = await actor.client.get(
      actor.path + "/assistant/history" + (thread ? "?thread=" + thread : ""),
      { headers: actor.headers },
    );
    assert.equal(response.status(), expected);
    return response.json();
  };
  const { id: partner } = await root.cmd("network.central", {
    kind: "organization",
    name: "QA-Network Motors",
    topic: "จำหน่ายรถยนต์ Mercedes-Benz",
    aliases: "ดาวสามแฉก",
    place: "ทองหล่อ",
    channel: "QA-Network-contact",
    note: "QA-Network-note",
    via: "QA-Network-agent",
    availability: "ready",
  });
  const alias = (await discuss("ดาวสามแฉก")).structuredContent;
  assert(alias.localOnly && !alias.model && !alias.notice);
  assert.equal(alias.items[0].id, partner);
  const vehicle = await discuss("อยากซื้อรถ Benz ในนามบริษัท");
  const lookup = vehicle.structuredContent;
  assert.equal(lookup.topic, "network_lookup");
  assert(lookup.localOnly && !lookup.model && !lookup.notice);
  assert.equal(lookup.items[0].id, partner);
  assert.match(lookup.items[0].detail, /QA-Network-agent/);
  assert.doesNotMatch(JSON.stringify(lookup), /QA-Network-(?:contact|note)/);
  const evidence = (
    await discuss("เคยช่วยเรื่องไหนสำเร็จบ้าง", vehicle._meta.thread)
  ).structuredContent;
  assert(evidence.localOnly && !evidence.model);
  assert.equal(evidence.items[0].id, partner);
  assert.match(evidence.items[0].detail, /ยังไม่มีผลแนะนำที่ยืนยัน/);
  const networkChat = () => readChat(root, vehicle._meta.thread);
  assert((await networkChat()).turns.every((t) => !t.hidden));
  const restricted = await plan(await role("bd"), "อยากซื้อรถ Benz", models[0]);
  assert(restricted.localOnly && !restricted.model);
  assert.doesNotMatch(JSON.stringify(restricted), /QA-Network/);
  await root.cmd("network.central", {
    kind: "organization",
    id: partner,
    version: 1,
    via: "",
    availability: "check",
  });
  assert((await root.get()).network.nodes.some((n) => n.id === partner));
  assert((await networkChat()).turns.every((t) => t.hidden));
  const later = await discuss("สวัสดี", vehicle._meta.thread);
  assert.equal(later.structuredContent.model, models[0]);
  console.log(
    "PASS · local network search, scoped history under same record id, evidence, no provider access",
  );
  // An ordinary conversation can become private later, e.g. when the
  // plan is copied into a network event. Re-check it on every model call.
  const previous = await discuss("QA-ordinary-project");
  assert.equal(previous.structuredContent.model, models[0]);
  await root.cmd("network.log", {
    id: partner,
    version: 2,
    text: "QA-ordinary-project\nข้อมูลที่จดไว้ QA-private-event-excerpt เพื่อใช้ภายในบริษัท",
    date: "2025-01-01",
  });
  for (const question of [
    "ช่วยคิดแผน QA-private-event-excerpt ให้ที",
    "ช่วยคิดแผน QA Network note ให้ที",
    "ขอไอเดีย QA-Network-cont\u200bact",
    "ปรึกษาเรื่อง ๐๘๑-๒๓๔-๕๖๗๘",
    "ช่วยคิดแผน qa＠example.test",
    "ช่วยคิดแผน internal note งบประมาณ",
  ]) {
    const privateTurn = await plan(root, question, models[0]);
    assert(!privateTurn.model && !privateTurn.notice, question);
  }
  const followUp = await discuss("QA-recheck-history", previous._meta.thread);
  assert.equal(followUp.structuredContent.model, models[0]);
  assert.equal(followUp.structuredContent.summary, "ตรวจประวัติแล้ว");
  console.log(
    "PASS · private excerpts, formatted contact data and previously public history stay local",
  );
  let rmHistory;
  const rootOther = await role("root", "c2");
  for (const actor of [root, rm]) {
    const { structuredContent, _meta } = (
      await call(actor, "chat_summary", { room })
    ).result;
    const key = _meta.thread;
    if (actor === rm) rmHistory = key;
    const history = await readChat(actor);
    assert.equal(history.threads[0].thread, key);
    const copy = await readChat(actor, key);
    assert(copy.turns[0].answer.items.some((t) => t.detail === transcript));
    await readChat(guest, key, 403);
    await readChat(other, key, 403);
    await readChat(rootOther, key, 403);
    assert.equal(structuredContent.method, "extractive");
    assert(!structuredContent.model);
    assert(structuredContent.items.some((t) => t.detail === transcript));
    assert(!("draft" in structuredContent || "basedOn" in structuredContent));
  }
  const inbox = await thread(rm);
  assert.equal(inbox.unread, unread);
  assert(inbox.awaiting);
  assert.equal(inbox.waitingSince, waitingSince);
  assert((await thread(root)).restricted);
  assert.equal((await guest.get()).people[0].owner, owner);
  assert(
    (await root.get()).audit.some(
      (t) => t.action === "assistant.inspect" && t.item === person,
    ),
  );
  assert.equal((await thread(guest)).posts.at(-1).id, saved.id);
  console.log(
    "PASS · 12 staff roles, MCP read-only chat, no reply, delete, publish or check-in activation, cross-grant and cross-cohort",
  );
  const auth =
    await import("../../apps/api/.local/office-build/src/admin/office/staff-auth.js");
  assert.deepEqual(await (await root.client.get("auth/config")).json(), {
    review: true,
    staffProviderConfigured: false,
  });
  assert.equal(
    (
      await root.client.post("auth/staff/session", {
        data: { credential: "test" },
      })
    ).status(),
    503,
  );
  const claims = {
    issuer: "qa",
    subject: "employee",
    expiresAt: new Date(Date.now() + 60000),
  };
  const verifier = { issuer: "qa", verify: async () => claims };
  const body = { credential: "test" };
  const token = await auth.verifyStaff(verifier, body);
  assert.equal(token.subject, "employee");
  for (const changed of [
    { issuer: "other" },
    { subject: "" },
    { expiresAt: new Date(0) },
  ])
    await assert.rejects(() =>
      auth.verifyStaff(
        { ...verifier, verify: async () => ({ ...claims, ...changed }) },
        body,
      ),
    );
  await assert.rejects(() =>
    auth.verifyStaff(verifier, { ...body, role: "X" }),
  );
  const store = (enabled) => ({
    staffIdentity: {
      findUnique: async ({ where }) => {
        assert.deepEqual(where.issuer_subject, {
          issuer: "qa",
          subject: "employee",
        });
        return enabled === null
          ? null
          : { administrator: { id: "qa-staff", enabled } };
      },
    },
  });
  for (const state of [null, false])
    await assert.rejects(() => auth.staffAccount(store(state), token));
  assert.equal(await auth.staffAccount(store(true), token), "qa-staff");
  console.log(
    "PASS · unconfigured auth, fake verifier, disabled and unmapped accounts",
  );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    await checkPicker(browser, models);
    for (const actor of ["root", account, "inbox"]) {
      const phone = actor !== "root";
      const page = await browser.newPage({
        viewport: { width: phone ? 375 : 1400, height: phone ? 812 : 850 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(9000);
      const shot = (name) =>
        page.screenshot({ path: ".local/qa/assistant/" + name + ".png" });
      const click = (name) =>
        page.getByRole("button", { name, exact: true }).click();
      try {
        if (actor === "inbox") {
          await page.goto(memberAddress + "?as=" + person);
          await page
            .getByText(/QA-ROOM/)
            .first()
            .click();
          await page
            .getByText(/ผู้ดูแลระบบหลักตรวจอ่าน|Root administrators|主管理员/)
            .first()
            .waitFor();
          await shot("member");
          assert.equal(await page.locator(".office-helper").count(), 0);
        } else {
          await page.goto(
            address + "?as=" + actor + "&cohort=c1&view=chats&id=" + room,
          );
          if (!phone) {
            await page
              .getByRole("button", { name: "เปิดอ่าน", exact: true })
              .waitFor();
            await shot("before");
            await click("เปิดอ่าน");
            await page.locator(".talk-stream").getByText(transcript).waitFor();
            assert.equal(await page.locator(".talk-body textarea").count(), 0);
            await shot("desk");
          } else
            await page.locator(".talk-stream").getByText(transcript).waitFor();
          const trigger = page.getByRole("button", {
            name: "C2T AI",
            exact: true,
          });
          assert.equal(await trigger.count(), 1);
          assert.equal(await trigger.getAttribute("aria-label"), "C2T AI");
          assert.equal(await trigger.innerText(), phone ? "" : "C2T AI");
          assert.equal(
            await trigger.locator(".helper-label").isVisible(),
            !phone,
          );
          assert.equal(
            await trigger.locator("svg.lucide-bot-message-square").count(),
            1,
          );
          const box = await trigger.boundingBox();
          assert(
            box &&
              box.y < 42 &&
              box.x + box.width > page.viewportSize().width - 42,
            "C2T AI should stay at the top right",
          );
          await click("C2T AI");
          const panel = page.locator(".helper-panel");
          await page.locator(".helper-option").first().waitFor();
          assert.equal(
            await panel
              .locator(".helper-name svg.lucide-bot-message-square")
              .count(),
            1,
          );
          const picker = page.getByRole("combobox", {
            name: "โมเดลสำหรับคำถาม",
          });
          assert.equal(await picker.inputValue(), "Haiku 5.5");
          assert.equal(await panel.locator(".helper-ask small").count(), 0);
          const info = panel.getByRole("button", {
            name: "ข้อมูลที่อาจส่งให้ OpenRouter",
          });
          await info.click();
          await page.getByText(/OpenRouter อาจได้รับคำถาม/).waitFor();
          await info.click();
          await page
            .getByText(/OpenRouter อาจได้รับคำถาม/)
            .waitFor({ state: "hidden" });
          const pick = async (label) => {
            await picker.click();
            await page
              .getByRole("option")
              .filter({ has: page.getByText(label, { exact: true }) })
              .click();
            assert.equal(await picker.inputValue(), label);
          };
          await picker.click();
          const menu = page
            .getByRole("listbox")
            .filter({ hasText: "GPT-6 Luna" });
          await menu.waitFor();
          assert.deepEqual(
            await menu
              .getByRole("option")
              .locator(".ask-model-label")
              .allTextContents(),
            ["Haiku 5.5", "GPT-6 Luna", "Gemini Helium", "ค้นในระบบ"],
          );
          const rect = await menu.boundingBox();
          const screen = page.viewportSize();
          assert(
            rect &&
              rect.x >= 0 &&
              rect.y >= 0 &&
              rect.x + rect.width <= screen.width &&
              rect.y + rect.height <= screen.height,
          );
          await shot(phone ? "model-phone" : "model-desktop");
          await picker.press("Escape");
          await menu.waitFor({ state: "hidden" });
          assert(await panel.isVisible());
          assert(await picker.evaluate((el) => el === document.activeElement));
          await picker.press("ArrowDown");
          await menu.waitFor();
          await picker.press("ArrowDown");
          await picker.press("Enter");
          await menu.waitFor({ state: "hidden" });
          assert.equal(await picker.inputValue(), "GPT-6 Luna");
          await pick("Haiku 5.5");
          const side = await panel.boundingBox();
          assert(
            side && Math.abs(side.width - (phone ? 375 : 644)) < 3,
            JSON.stringify(side),
          );
          if (phone)
            assert.equal(
              await page.getByRole("button", { name: "ขยายเต็มจอ" }).count(),
              0,
            );
          if (phone) {
            await page.getByLabel("ถามผู้ช่วย").fill("สรุปแชตนี้ให้หน่อย");
            await click("ถาม");
          } else await click("สรุปแชตที่เลือก");
          await page.locator(".helper-row").getByText(transcript).waitFor();
          assert.equal(
            await panel
              .getByText(/ตอบแทนฉัน|ร่างคำตอบให้สมาชิก|วางในช่องแชต|คัดลอกร่าง/)
              .count(),
            0,
          );
          await shot(phone ? "rm" : "summary");
          if (!phone) {
            const prompt = page.getByLabel("ถามผู้ช่วย");
            await prompt.fill("ภาระงานของทีม");
            await click("ขยายเต็มจอ");
            assert.equal((await panel.boundingBox()).width, 1400);
            await page.locator(".helper-row").getByText(transcript).waitFor();
            assert.equal(await prompt.inputValue(), "ภาระงานของทีม");
            await shot("expanded");
            await click("กลับไปแถบด้านข้าง");
            assert.equal((await panel.boundingBox()).width, side.width);
            assert.equal(await prompt.inputValue(), "ภาระงานของทีม");
            await click("ถาม");
            await page
              .locator(".helper-scroll section h3")
              .getByText("ภาระงานของทีม")
              .waitFor();
            await panel
              .getByText("ทดสอบ · " + models[0], { exact: false })
              .waitFor();
            await shot("team");
            await pick("Gemini Helium");
            await prompt.fill("ภาระงานของทีม");
            await click("ถาม");
            await panel
              .getByText("ทดสอบ · " + models[2], { exact: false })
              .waitFor();
            await prompt.fill("ทดสอบจำกัดคำขอ");
            await click("ถาม");
            await panel.getByText(/OpenRouter จำกัดจำนวน/).waitFor();
            assert.equal(await prompt.inputValue(), "ทดสอบจำกัดคำขอ");
            await click("เปลี่ยนเป็นค้นในระบบ");
            assert.equal(await picker.inputValue(), "ค้นในระบบ");
            assert.equal(await prompt.inputValue(), "ทดสอบจำกัดคำขอ");
            assert(
              await prompt.evaluate((el) => el === document.activeElement),
            );
            const retry = page.waitForRequest(
              (r) =>
                r.url().endsWith("/mcp") &&
                r.postDataJSON()?.params?.arguments?.question ===
                  "ภาระงานของทีม",
            );
            await prompt.fill("ภาระงานของทีม");
            await click("ถาม");
            assert(!("model" in (await retry).postDataJSON().params.arguments));
            await panel
              .getByText(/งานเปิด .*เกินนัด/)
              .first()
              .waitFor();
          }
          if (phone) {
            const writer = page.locator(".talk-body textarea");
            await click("ปิดผู้ช่วย");
            await panel.waitFor({ state: "hidden" });
            assert.equal(await writer.inputValue(), "");
            assert.equal((await thread(guest)).posts.at(-1).id, saved.id);
            await writer.fill("ยังเขียนไม่เสร็จ");
            await click("C2T AI");
            await click("สรุปแชตที่เลือก");
            await page.locator(".helper-row").getByText(transcript).waitFor();
            assert.equal(await writer.inputValue(), "ยังเขียนไม่เสร็จ");
          }
          await page.keyboard.press("Escape");
          await page.locator(".helper-layout").waitFor({ state: "hidden" });
          if (phone) {
            await panel.waitFor({ state: "hidden" });
            await page.setViewportSize({ width: 1366, height: 850 });
            const writer = page.locator(".talk-body textarea");
            await page.locator(".head .office-helper").waitFor();
            assert.equal(await writer.inputValue(), "ยังเขียนไม่เสร็จ");
            await writer.fill("");
            await click("C2T AI");
            await click("สรุปแชตที่เลือก");
            await page.locator(".helper-row").getByText(transcript).waitFor();
            await click("ขยายเต็มจอ");
            await click("ปิดผู้ช่วย");
            await panel.waitFor({ state: "hidden" });
            assert.equal(await writer.inputValue(), "");
            assert.equal((await thread(guest)).posts.at(-1).id, saved.id);
          }
          if (!phone) {
            await click("ปิดการตรวจอ่าน");
            await page.setViewportSize({ width: 360, height: 740 });
            await click("เปิดอ่าน");
            await page.locator(".talk-stream").getByText(transcript).waitFor();
            await shot("narrow");
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.goto(address + "?as=root&cohort=c1&view=network");
            await click("C2T AI");
            const prompt = page.getByLabel("ถามผู้ช่วย");
            const enter = async (text) => {
              await prompt.fill(text);
              await prompt.press("Enter");
              await page.waitForFunction(
                () =>
                  document.querySelector(".helper-ask textarea")?.value === "",
              );
            };
            await panel.locator(".helper-option").waitFor();
            assert.equal(await panel.locator(".helper-ask small").count(), 0);
            assert.equal(await picker.count(), 0);
            await panel.locator(".ask-local").getByText("ค้นในระบบ").waitFor();
            const sent = page.waitForRequest(
              (request) =>
                request.url().endsWith("/mcp") &&
                request.postDataJSON()?.params?.arguments?.question ===
                  "QA-Network Motors",
            );
            await enter("QA-Network Motors");
            assert(!("model" in (await sent).postDataJSON().params.arguments));
            await panel
              .getByText("QA-Network Motors", { exact: true })
              .last()
              .waitFor();
            await panel.getByText(/เส้นทางแนะนำได้เลย/).waitFor();
            await shot("network");
            await page.setViewportSize({ width: 375, height: 820 });
            await enter("เคยช่วยเรื่องไหนสำเร็จบ้าง");
            await panel.getByText(/ยังไม่มีผลแนะนำที่ยืนยัน/).waitFor();
            await shot("network-evidence");
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.goto(address + "?as=root&cohort=c1&view=report");
            await click("C2T AI");
            await pick("Haiku 5.5");
            await enter("QA-brief อยากปรึกษาแผน");
            await panel.getByText(/จับคู่เรื่องการส่งออก/).waitFor();
            await enter("QA-bundle เตรียมร่างกิจกรรม แบบสำรวจ และประกาศ");
            await panel.getByText("เตรียมไว้ 3 ร่าง").waitFor();
            await shot("plan-bundle");
            const version = (await root.get()).version;
            await page.setViewportSize({ width: 375, height: 820 });
            await click("ตรวจร่างกิจกรรม");
            assert.equal(
              await panel.getByLabel("ชื่อกิจกรรม").inputValue(),
              "Export Club",
            );
            await click("กลับ");
            await click("ตรวจร่างแบบสำรวจ");
            assert.equal(
              (await panel.getByLabel("คำถามปลายเปิด").inputValue()).split("\n")
                .length,
              2,
            );
            await shot("plan-survey");
            await click("กลับไปถาม");
            await enter("เผยแพร่ประกาศ");
            await panel
              .getByRole("button", { name: "เผยแพร่ประกาศ", exact: true })
              .waitFor();
            assert(
              await panel
                .getByRole("button", { name: "เผยแพร่ประกาศ", exact: true })
                .isDisabled(),
            );
            assert.equal((await root.get()).version, version);
            await page.setViewportSize({ width: 1400, height: 850 });
            await page.goto(address + "?as=root&cohort=c1&view=report");
            await trigger.waitFor();
            await page.keyboard.press("Control+i");
            await prompt.waitFor();
            await pick("ค้นในระบบ");
            await shot("report");
            await enter("การเข้าเรียนแต่ละครั้ง");
            await page.locator(".helper-row").first().waitFor();
            const comparison = panel.locator('[data-openui="comparison"]');
            const bars = comparison.getByRole("progressbar");
            await bars.first().waitFor();
            await click("สัดส่วนน้อยก่อน");
            const ratios = await bars.evaluateAll((nodes) =>
              nodes.map((node) => Number(node.getAttribute("aria-valuenow"))),
            );
            assert(ratios.length > 1 && ratios.at(-1) > ratios[0]);
            assert.deepEqual(
              ratios,
              [...ratios].sort((a, b) => a - b),
            );
            await click("คืนลำดับเดิม");
            await click("ขยายเต็มจอ");
            await shot("report-wide");
            await click("ปิดผู้ช่วย");
            await panel.waitFor({ state: "hidden" });
            for (const width of [1440, 1024, 768, 390, 320]) {
              await page.setViewportSize({ width, height: 825 });
              await page.evaluate(
                () =>
                  new Promise((r) =>
                    requestAnimationFrame(() =>
                      requestAnimationFrame(() => r()),
                    ),
                  ),
              );
              const loc = await trigger.boundingBox();
              assert(
                loc && loc.y < 45 && Math.abs(loc.x + loc.width - width) < 44,
                "C2T AI alignment " + width + " " + JSON.stringify(loc),
              );
              assert(
                await page
                  .locator(".head")
                  .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
                "header overflow " + width,
              );
              if (width === 320 || width === 1024)
                await shot("report-" + width);
            }
            await reviewNetworkNote({ page, address, partner, shot, root });
          }
        }
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(errors, []);
        console.log("PASS · browser " + actor);
      } catch (err) {
        await shot("error");
        console.error(errors);
        throw err;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  await networkApprovalChecks({
    root,
    rm,
    rootOther,
    partner,
    discussion,
    vehicle,
  });
  await root.cmd("member.assign", {
    ids: [person],
    owner: other.ctx.grant,
    reason: "ทดสอบเปลี่ยนผู้ดูแลหลังสรุปแชต",
  });
  const masked = await readChat(rm, rmHistory);
  assert(
    masked.turns[0].hidden && !JSON.stringify(masked).includes(transcript),
  );
  await readChat(other, rmHistory, 403);
  console.log(
    "PASS · private SQLite history rechecks room visibility on transfer and prevents cross-cohort access",
  );
};
await sandbox(verifyAssistant, true, { mockRouter: true });
