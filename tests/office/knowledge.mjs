import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sandbox } from "./sandbox.mjs";

await sandbox(async (role, dir) => {
  const root = await role("root");
  const backup = await role("root2", "c2");
  const initial = await root.get();
  const action = "knowledge.publish";
  const template = initial.knowledge;
  assert.equal(template.revision, 0);
  assert(!template.updatedBy && !template.updatedAt);
  assert(Object.values(template.sections).every((s) => s.length));
  assert(root.ctx.actions.includes(action));
  assert.deepEqual(root.ctx.pages.slice(0, 2), ["work", "team"]);
  assert(root.ctx.pages.includes("ai"));
  const sections = {
    ...template.sections,
    direction: "ตรวจงานค้างก่อนเปิดรุ่น\nส่งงานถึงคนที่รับผิดชอบ QA-STAFF-331",
  };
  const update = { revision: 0, sections };
  for (const data of [
    { ...update, updatedBy: "forged" },
    { ...update, sections: { ...sections, roles: "   " } },
    { ...update, sections: { ...sections, rules: "x".repeat(6001) } },
    { ...update, sections: { ...sections, about: "<script>abc</script>" } },
    { ...update, sections: { ...sections, permissions: ["grant.review"] } },
    { revision: 0, sections: { about: "ขาดข้อมูล" } },
    { sections },
  ])
    await root.cmd(action, data, 400, initial.version);
  assert.deepEqual((await root.get()).knowledge, template);

  const request = randomUUID();
  const saved = await root.cmd(action, update, 201, initial.version, request);
  assert.equal(saved.id, "knowledge:1");
  assert(
    (await root.cmd(action, update, 201, initial.version, request)).duplicate,
  );
  const state = await root.get();
  assert.equal(state.version, initial.version);
  assert.equal(state.knowledge.revision, 1);
  assert.equal(state.knowledge.updatedBy, root.ctx.name);
  assert(Number.isFinite(Date.parse(state.knowledge.updatedAt)));
  assert.deepEqual(state.knowledge.sections, sections);
  assert.equal(state.audit.filter((row) => row.action === action).length, 1);
  assert.deepEqual((await backup.get()).knowledge, state.knowledge);
  await backup.cmd(action, update, 409);
  console.log(
    "PASS · plain text, server attribution, cross-cohort version, stale editor, replay and audit",
  );

  for (const id of [
    "lead",
    "rm",
    "manager",
    "service",
    "programme",
    "director",
    "judge",
    "bd",
    "exec",
    "tech",
    "partner",
    "c1-e1",
  ]) {
    const actor = await role(id);
    const data = await actor.get();
    const internal = !["M", "Y"].includes(actor.ctx.role);
    assert.equal(actor.ctx.pages.includes("ai"), internal, id);
    assert.equal(actor.ctx.pages.includes("knowledge"), internal, id);
    assert.equal(actor.ctx.pages.includes("work"), internal, id);
    assert(!actor.ctx.actions.includes(action), id);
    if (internal) {
      assert.equal(actor.ctx.pages[0], "work", id);
      if (actor.ctx.pages.includes("team"))
        assert.equal(actor.ctx.pages[1], "team", id);
      assert.deepEqual(data.knowledge, state.knowledge, id);
      assert(
        sections.roles
          .split("\n")
          .some((s) => s.startsWith(actor.ctx.title + " — ")),
        id,
      );
    } else {
      assert(!Object.hasOwn(data, "knowledge"), id);
      assert(!JSON.stringify(data).includes("QA-STAFF-331"), id);
    }
    if (!["P", "D", "V", "L"].includes(actor.ctx.role)) {
      assert.equal(data.overall, undefined, id);
      assert.equal(data.cohort.count, 0, id);
    }
    await actor.cmd(action, { revision: 1, sections }, 403, data.version);
  }
  console.log(
    "PASS · 11 internal roles share the reference, 1 publisher role, members and external partners excluded",
  );

  const viewer = await role("exec");
  const other = await role("exec", "c2");
  const ask = async (question) => {
    const response = await viewer.client.post(viewer.path + "/mcp", {
      headers: {
        ...viewer.headers,
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
      },
      data: {
        jsonrpc: "2.0",
        id: randomUUID(),
        method: "tools/call",
        params: { name: "ask_workspace", arguments: { question } },
      },
    });
    assert.equal(response.status(), 200);
    const { result } = await response.json();
    assert(result.structuredContent?.localOnly, question);
    return result._meta.thread;
  };
  const history = async (thread) => {
    const response = await viewer.client.get(
      viewer.path + "/assistant/history" + (thread ? "?thread=" + thread : ""),
      { headers: viewer.headers },
    );
    assert.equal(response.status(), 200);
    return response.json();
  };
  const totals = [
    await ask("เรามี user กี่คน"),
    await ask("ตอนนี้งานเราไปถึงไหนแล้ว"),
  ];
  const chapter = await ask("C2T คืออะไร");
  const before = await viewer.get();
  assert.deepEqual(
    before.courses.map((c) => c.id),
    ["c1", "c2"],
  );
  for (const id of totals) {
    const [turn] = (await history(id)).turns;
    assert(turn.answer.summary.includes(before.overall.people + " คน"));
  }
  await backup.cmd("grant.revoke", {
    id: other.ctx.grant,
    reason: "สิ้นสุดหน้าที่ผู้บริหารเฉพาะรุ่น 2",
  });
  assert.deepEqual(
    (await viewer.get()).courses.map((c) => c.id),
    ["c1"],
  );
  const { threads } = await history();
  for (const id of totals) {
    const [turn] = (await history(id)).turns;
    assert(turn.hidden);
    assert.equal(turn.prompt, "ข้อมูลอยู่นอกสิทธิ์ปัจจุบัน");
    assert.equal(threads.find((t) => t.thread === id).title, turn.prompt);
    assert(!turn.answer.summary.includes(before.overall.people + " คน"));
  }
  assert.equal((await history(chapter)).turns[0].prompt, "C2T คืออะไร");
  console.log(
    "PASS · revoking one cohort hides prior aggregate answers and thread titles but preserves shared guidance",
  );

  const next = { ...sections, direction: "QA-STAFF-NEW" };
  await backup.cmd(action, { revision: 1, sections: next });
  const latest = await root.get();
  assert.equal(latest.knowledge.revision, 2);
  assert.equal(latest.knowledge.updatedBy, backup.ctx.name);
  assert.deepEqual(latest.knowledge.sections, next);
  assert(!JSON.stringify(latest).includes("QA-STAFF-331"));

  const db = new DatabaseSync(join(dir, ".local/office-review.db"));
  try {
    const entries = db
      .prepare(
        "SELECT body FROM OfficeFact WHERE scope='knowledge-history' AND kind='revision' ORDER BY item",
      )
      .all()
      .map((r) => JSON.parse(r.body));
    assert.deepEqual(
      entries.map((e) => [e.revision, e.author, e.sections.direction]),
      [
        [1, root.ctx.id, sections.direction],
        [2, backup.ctx.id, next.direction],
      ],
    );
    // Simulate a withdrawn Root grant between reading and publishing.
    db.prepare(
      "DELETE FROM OfficeFact WHERE scope='system' AND kind='trust' AND item=?",
    ).run(backup.ctx.id);
    await backup.cmd(action, { revision: 2, sections }, 403, latest.version);
    assert.deepEqual((await root.get()).knowledge, latest.knowledge);
  } finally {
    db.close();
  }
  console.log(
    "PASS · archived versions, latest-only projection and withdrawn-grant recheck",
  );
});
