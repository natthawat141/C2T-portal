import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import pg from "pg";
import { install } from "../scripts/portal-schema.mjs";
const uri = new URL(process.env.C2T_TEST_POSTGRES_URL || "about:blank");
assert(
  uri.hostname === "127.0.0.1" &&
    uri.protocol === "postgresql:" &&
    !uri.search &&
    !uri.hash,
  "Use an isolated local PostgreSQL instance",
);
const newName = "c2t_test_" + randomUUID().replaceAll("-", "");
const admin = new pg.Client({ connectionString: uri.href });
await admin.connect();
await admin.query("CREATE DATABASE " + newName);
uri.pathname = "/" + newName;
const db = new pg.Client({ connectionString: uri.href });
const rootEmail = "root@c2t.test";
const objectDirectory = mkdtempSync(resolve(tmpdir(), "c2t-file-test-"));
for (const key of Object.keys(process.env))
  if (/^C2T_(R2_|SUPABASE_|AUTH_|FIRST_ROOT_|PROVISION_)/.test(key))
    delete process.env[key];
Object.assign(process.env, {
  C2T_STORAGE: "local",
  C2T_OBJECT_DIR: objectDirectory,
  C2T_POSTGRES_URL: uri.href,
  C2T_WEB_ROOT: resolve(".local/portal"),
  C2T_FIRST_ROOT: rootEmail,
  C2T_SCORE_PUBLISHERS: "1=" + rootEmail,
  C2T_BACKUP_ROOT: "backup@c2t.test",
  NODE_ENV: "development",
  C2T_OTP_DELIVERY: "local",
});
for (const k of [
  "C2T_OFFICE_REVIEW",
  "C2T_PUBLIC_ORIGIN",
  "C2T_OLLAMA_MODEL",
  "C2T_RESEND_API_KEY",
  "OPENROUTER_API_KEY",
  "open_router_api_key",
])
  delete process.env[k];
let app;
function preflight(status, flags = [], overrides = {}) {
  const result = spawnSync(
    process.execPath,
    ["scripts/check-portal.mjs", ...flags],
    {
      encoding: "utf8",
      timeout: 20000,
      env: { ...process.env, ...overrides },
    },
  );
  assert.equal(result.status, status, result.stderr);
  const summary = result.stderr + result.stdout;
  assert(!summary.includes(rootEmail));
  assert(!summary.includes(uri.href));
  return summary;
}
async function run() {
  await db.connect();
  await install(db, { newOnly: true });
  await install(db);
  await assert.rejects(install(db, { newOnly: true }), /EXISTS/);
  if (process.env.C2T_PORTAL_BROWSER) {
    assert.match(preflight(0), /ฐานว่าง/);
    assert.match(preflight(1, ["--production"]), /NODE_ENV/);
    assert.match(preflight(1, [], { C2T_FIRST_ROOT: "" }), /C2T_FIRST_ROOT/);
    assert.match(
      preflight(1, [], { C2T_WEB_ROOT: resolve(".local/missing-" + newName) }),
      /build:portal:web/,
    );
  }
  // Both the read-only preflight and the API startup hook must reject the
  // same drift, including when no browser scenario runs.
  const { PostgresDatabase } =
    await import("../apps/api/dist/src/database/postgres.js");
  const startup = new PostgresDatabase();
  const original = (
    await db.query(
      "SELECT digest FROM c2t.schema_history WHERE name='0001_baseline'",
    )
  ).rows[0].digest;
  await db.query(
    "UPDATE c2t.schema_history SET digest='drift' WHERE name='0001_baseline'",
  );
  try {
    if (process.env.C2T_PORTAL_BROWSER) assert.match(preflight(1), /migration/);
    await assert.rejects(startup.onModuleInit(), /migration history mismatch/);
    const { rows } = await db.query(
      "SELECT digest FROM c2t.schema_history WHERE name='0001_baseline'",
    );
    assert.equal(rows[0].digest, "drift");
  } finally {
    await startup.$disconnect();
    await db.query(
      "UPDATE c2t.schema_history SET digest=$1 WHERE name='0001_baseline'",
      [original],
    );
  }
  console.log(
    "Portal startup detects migration drift without changing the database",
  );
  const { createApp } = await import("../apps/api/dist/src/application.js");
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  const url = await app.getUrl();
  if (process.env.C2T_PORTAL_COURSE_DAY === "1") {
    const { rehearse } = await import("./portal-day.mjs");
    await rehearse({ url, rootEmail });
    if (process.env.C2T_PORTAL_ROSTER === "1") {
      const {
        rows: [counts],
      } = await db.query(
        `SELECT COUNT(*)::int AS approved, count(distinct "memberId")::int AS members, count(distinct "studentNumber")::int AS students, count("rmGrantId")::int AS assigned FROM c2t."Enrollment" WHERE status='approved'`,
      );
      assert.deepEqual(counts, {
        approved: 100,
        members: 100,
        students: 100,
        assigned: 100,
      });
      const numbered = await db.query(
        `SELECT m.contact FROM c2t."Enrollment" e JOIN c2t."Member" m ON e."memberId"=m.id ORDER BY e."studentNumber"`,
      );
      assert.deepEqual(
        numbered.rows.map((r) => r.contact),
        Array.from(
          { length: 100 },
          (_, i) => "learner" + String(i + 1).padStart(3, "0") + "@c2t.test",
        ),
      );
      console.log(
        "100 members, spreadsheet order, distinct student numbers, manual outreach and RM assignment intact across pages",
      );
    }
    return;
  }
  const service = url + "/api/v1/office/";
  function client() {
    let cookie = "",
      ctx;
    const send = async (path, body, expected) => {
      const res = await fetch(service + path, {
        headers: {
          cookie,
          "content-type": "application/json",
          "x-office-grant": ctx?.grant || "",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-11-25",
        },
        method: body ? "POST" : "GET",
        body: JSON.stringify(body),
      });
      if (res.headers.get("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      const data = await res.json();
      assert(
        expected ? res.status === expected : res.ok,
        path + " " + res.status + " " + (data.message ?? ""),
      );
      return data;
    };
    const load = () => send("cohorts/" + ctx.cohort);
    const post = async (
      action,
      data,
      status,
      request = randomUUID(),
      version,
    ) =>
      send(
        "cohorts/" + ctx.cohort + "/actions/" + action,
        { version: version ?? (await load()).version, request, data },
        status,
      );
    return {
      load,
      post,
      send,
      getCookie: () => cookie,
      media: (id, kind = "files") =>
        fetch(service + "cohorts/" + ctx.cohort + "/" + kind + "/" + id, {
          headers: { cookie, "x-office-grant": ctx.grant },
        }),
      tool: (name, args = {}) =>
        send("cohorts/" + ctx.cohort + "/mcp", {
          jsonrpc: "2.0",
          id: randomUUID(),
          method: "tools/call",
          params: { name, arguments: args },
        }),
      login: async (contact, scope = "admin") => {
        const { localCode } = await send("auth/" + scope + "/request", {
          contact,
        });
        assert(localCode);
        const info = await send("auth/" + scope + "/verify", {
          contact,
          code: localCode,
        });
        assert.equal(info.review, false);
        ctx = info.contexts[0];
        return ctx;
      },
    };
  }
  const root = client(),
    member = client(),
    rm = client(),
    one = client(),
    two = client(),
    director = client();
  const r = await root.login(rootEmail);
  assert.equal(r.role, "X");
  if (process.env.C2T_PORTAL_ASSISTANT === "1") {
    const { checkAssistant } = await import("./portal-assistant.mjs");
    await checkAssistant({ url, rootEmail, root, db });
    const { checkPlans } = await import("./portal-plans.mjs");
    await checkPlans({ root, rm, one, two, member, director, r, client });
    return;
  }
  const first = await root.load();
  assert.equal(first.people.length, 0);
  assert.equal(first.courses.length, 1);
  assert.equal(first.context.pages.includes("community"), false);
  assert.equal((await fetch(url + "/api/v1/admin/session")).status, 404);
  assert(!(await fetch(service + "accounts")).ok);
  if (process.env.C2T_PORTAL_BROWSER)
    await (
      await import("./portal-browser.mjs")
    ).verify({ url, root, empty: true });
  // Induce an audit insert failure inside this scratch database. Neither row may survive.
  await db.query(
    `ALTER TABLE c2t."StaffAction" ADD CONSTRAINT simulated_failure CHECK(action <> 'member.add') NOT VALID`,
  );
  app.useLogger(false);
  await root.post(
    "member.add",
    {
      people: [
        { name: "Rollback", language: "th", contact: "rollback@c2t.test" },
      ],
    },
    500,
  );
  await db.query(
    'ALTER TABLE c2t."StaffAction" DROP CONSTRAINT simulated_failure',
  );
  assert.equal(
    (await db.query('SELECT count(*)::int AS total FROM c2t."Member"')).rows[0]
      .total,
    0,
  );
  assert.equal((await root.load()).version, first.version);
  const { id: person } = await root.post("member.add", {
    people: [
      { name: "สมาชิก ทดสอบ", language: "th", contact: "member@c2t.test" },
    ],
  });
  await root.post("member.review", { id: person, status: "approved" });
  if (process.env.C2T_PORTAL_BROWSER) {
    assert.match(preflight(0, [], { C2T_FIRST_ROOT: "" }), /มีข้อมูลแล้ว/);
    await db.query(
      `UPDATE c2t."Member" SET contact='0812345678' WHERE contact='member@c2t.test'`,
    );
    const result = preflight(1, ["--production"], {
      NODE_ENV: "production",
      C2T_PUBLIC_ORIGIN: "https://portal.c2t.test",
      C2T_OTP_SECRET: randomUUID(),
      C2T_OTP_DELIVERY: "resend",
      C2T_RESEND_API_KEY: "simulated",
      C2T_OTP_FROM: "demo@c2t.test",
    });
    assert.match(result, /C2T_AUTH_PROVIDER=supabase/);
    const missing = preflight(1, [], {
      C2T_FIRST_ROOT: "",
      C2T_AUTH_PROVIDER: "supabase",
      C2T_PUBLIC_ORIGIN: "https://portal.c2t.test",
      C2T_OTP_DELIVERY: "",
      C2T_SUPABASE_URL: "https://aaaaaaaaaaaaaaaaaaaa.supabase.co",
      C2T_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + randomUUID(),
      C2T_AUTH_STATE_KEY: randomUUID().replaceAll("-", "").repeat(2),
    });
    assert.match(missing, /สมาชิกที่อนุมัติแล้ว 1 คน/);
    assert(!missing.includes("0812345678"));
    assert(!result.includes("0812345678"));
    await db.query(
      `UPDATE c2t."Member" SET contact='member@c2t.test' WHERE contact='0812345678'`,
    );
  }
  const registration = async () =>
    (await root.load()).people.find((p) => p.id === person);
  assert.equal((await registration()).accessState, "new");
  assert(!(await registration()).accessUntil);
  const outreach = { ids: [person], mode: "notified", via: "โทรศัพท์" };
  await root.post(
    "member.access",
    { ...outreach, mode: "resend", reason: "legacy" },
    400,
  );
  await root.post("member.access", { ...outreach, via: "" }, 400);
  await root.post("member.access", {
    ...outreach,
    mode: "help",
    reason: "ช่วยเข้าใช้งาน",
  });
  assert.equal((await registration()).accessState, "help");
  await root.post("member.access", outreach);
  assert.equal((await registration()).accessState, "notified");
  assert.equal((await registration()).activated, false);
  const m = await member.login("member@c2t.test", "member");
  assert.equal((await registration()).activated, true);
  await root.post("member.access", outreach, 409);
  assert.equal(m.id, person);
  const fileBody = Buffer.from("%PDF-1.4\nC2T TEST\n%%EOF");
  await root.post("chat.send", {
    person,
    text: "ยินดีต้อนรับ",
    file: {
      name: "ตาราง.pdf",
      mime: "application/pdf",
      data: fileBody.toString("base64"),
    },
  });
  const fileId = (await member.load()).chat.threads
    .find((t) => t.kind === "direct")
    .posts.at(-1).file.id;
  assert.deepEqual(
    Buffer.from(await (await member.media(fileId)).arrayBuffer()),
    fileBody,
  );
  const { objectKey } = await import("../apps/api/dist/src/storage/objects.js");
  const stored = (
    await db.query(
      'SELECT body,"objectKey","byteSize" FROM c2t."OfficeFile" WHERE id=$1',
      [fileId],
    )
  ).rows[0];
  assert.deepEqual(stored, {
    body: null,
    objectKey: objectKey(fileBody),
    byteSize: fileBody.length,
  });
  // Rehearse upgrading a previously stored binary on a disposable database.
  await db.query(
    'UPDATE c2t."OfficeFile" SET body=$1,"objectKey"=NULL,"byteSize"=NULL WHERE id=$2',
    [fileBody, fileId],
  );
  assert.deepEqual(
    Buffer.from(await (await member.media(fileId)).arrayBuffer()),
    fileBody,
  );
  for (const expected of [1, 0]) {
    const result = spawnSync(
      process.execPath,
      ["apps/api/dist/scripts/migrate-office-files.js", "--apply"],
      { env: { ...process.env, DATABASE_URL: "" }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).migrated, expected);
  }
  assert.deepEqual(
    Buffer.from(await (await member.media(fileId)).arrayBuffer()),
    fileBody,
  );
  const firstChat = (await member.load()).chat.threads.find(
    (t) => t.kind === "direct",
  );
  const fromChat = await member.post("chat.send", {
    person,
    text: "ช่วยโทรกลับเรื่องเวลา",
    last: firstChat.posts.at(-1).id,
  });
  const callAt = new Date(Date.now() + 7200000).toISOString();
  const initialNeed = await root.post("need.create", {
    person,
    subject: "นัดโทรกลับ",
    origin: fromChat.id,
    description: "สอบถามเวลา",
    callback: true,
    due: callAt,
  });
  const noCall = await root.post("need.create", {
    person,
    subject: "เก็บข้อมูล",
    origin: fromChat.id,
    description: "ไม่มีคำขอโทรกลับ",
    callback: false,
  });
  const calls = (await root.load()).insights.journey.waiting.find(
    (w) => w.key === "pending",
  );
  assert(
    calls.records.includes(initialNeed.id) &&
      !calls.records.includes(noCall.id),
  );
  await root.post("staff.create", {
    name: "ผู้ดูแลสำรอง",
    contact: "backup@c2t.test",
    backup: true,
  });
  const backup = client();
  const assistantRoot = await backup.login("backup@c2t.test");
  assert.equal(assistantRoot.role, "X");
  assert(!assistantRoot.actions.includes("score.publish"));
  assert((await backup.load()).needs.some((n) => n.id === initialNeed.id));
  await backup.post("score.release", {}, 403);
  await root.post("group.save", { name: "กลุ่มทดสอบ", limit: 50 });
  const group = (await root.load()).teams[0].id;
  await root.post("group.place", { moves: [{ person, group }] });
  await root.post("group.publish", {});
  await member.post("room.send", { room: "class." + group, text: "เอกสารกลุ่ม" });
  await member.post("room.send", { room: "main." + r.cohort, text: "ตารางรุ่น" });
  assert(
    JSON.stringify(await root.tool("official_topics")).includes("แจ้งสมาชิก"),
  );
  assert((await member.load()).chat.threads.some((t) => t.kind === "main"));
  await member.post("member.post", { text: "feed" }, 403);
  console.log(
    "Empty install, Root, enrolment, direct and cohort chat, feed paused",
  );
  async function staff(name, role, user) {
    const contact = name + "@c2t.test";
    await root.post("staff.create", { name, role, contact });
    const a = await user.login(contact);
    assert.equal(a.role, role);
    return a;
  }
  const rmCtx = await staff("rm", "R", rm),
    a = await staff("one", "B", one),
    b = await staff("two", "B", two);
  await staff("director", "D", director);
  const board = (await root.load()).team;
  assert(board.peers.some((p) => p.id === rmCtx.grant && p.assignable));
  assert(board.peers.some((p) => p.id === a.grant && p.assignable));
  assert(a.pages.includes("team") && a.actions.includes("deal.work"));
  const boardTask = await root.post("internal.create", {
    to: a.grant,
    text: "จัดทำรายชื่อผู้ให้คำปรึกษา",
  });
  const boardNote = await root.post("internal.send", {
    to: a.grant,
    stickerId: "thanks",
  });
  const incoming = (await one.load()).team;
  assert.equal(incoming.waiting, 1);
  assert.equal(
    incoming.messages.find((m) => m.id === boardNote.id)?.stickerId,
    "thanks",
  );
  assert.equal((await two.load()).team.jobs.length, 0);
  const acceptBoard = { id: boardTask.id, state: "pending", next: "doing" };
  await two.post("internal.move", acceptBoard, 403);
  await one.post("internal.move", acceptBoard);
  await one.post("internal.move", {
    id: boardTask.id,
    state: "doing",
    next: "done",
    result: "ส่งรายชื่อแล้ว",
  });
  assert.equal(
    (await root.load()).team.jobs.find((j) => j.id === boardTask.id)?.result,
    "ส่งรายชื่อแล้ว",
  );
  const privateGroup = await root.post("internal.group", {
    name: "ประสานงานรุ่นแรก",
    members: [a.grant, rmCtx.grant],
  });
  const groupNote = await one.post("internal.send", {
    to: privateGroup.id,
    text: "ตรวจวันนัด",
  });
  assert.equal(
    (await rm.load()).team.messages.find((m) => m.id === groupNote.id)?.text,
    "ตรวจวันนัด",
  );
  assert(!(await two.load()).team.groups.some((g) => g.id === privateGroup.id));
  await two.post("internal.read", { ids: [groupNote.id] }, 403);
  await rm.post("internal.read", { ids: [groupNote.id] });
  assert.equal(
    (await one.load()).team.messages.find((m) => m.id === groupNote.id)
      ?.readCount,
    1,
  );
  assert(
    !(await root.load()).team.messages.find((m) => m.id === groupNote.id)?.read,
  );
  console.log(
    "BD accepts and closes an assigned task, with scoped group messages and receipts",
  );
  const clerk = client();
  await staff("clerk", "P", clerk);
  const { verifyManagerDispatch } = await import("./portal-communication.mjs");
  await verifyManagerDispatch({
    root,
    reviewer: backup,
    clerk,
    manager: client(),
    member,
    person,
    rm,
    rmCtx,
  });
  assert(!(await one.media(fileId)).ok);
  assert(
    (await rm.load()).needs.some(
      (n) =>
        n.id === initialNeed.id && n.owner === rmCtx.grant && n.due === callAt,
    ),
  );
  assert(JSON.stringify(await rm.tool("crm_summary")).includes("นัดโทรกลับ"));
  const need = async (subject) =>
    (
      await rm.post("need.create", {
        person,
        subject,
        description: "ข้อมูลภายใน RM",
        callback: true,
        due: callAt,
      })
    ).id;
  const id = await need("เรื่องหนึ่ง");
  await rm.post("need.update", {
    id,
    status: "consent",
    owner: a.id,
    text: "ขอข้อมูลบริการ",
  });
  assert.equal(
    (await member.load()).needs.find((n) => n.id === id).recipientName,
    "one",
  );
  await rm.post("need.refer", { id }, 409);
  await member.post("member.consent", { id, consent: true });
  const deal = (await rm.post("need.refer", { id })).id;
  const beforeAnotherDeal = await one.load();
  assert.equal(beforeAnotherDeal.deals[0].due, callAt);
  const id2 = await need("เรื่องสอง");
  await rm.post(
    "need.refer",
    { id: id2, via: "call", owner: b.id, text: "ขอนัด", confirmed: false },
    403,
  );
  const other = (
    await rm.post("need.refer", {
      id: id2,
      via: "chat",
      owner: b.id,
      text: "ขอนัด",
      confirmed: true,
    })
  ).id;
  let d1 = await one.load(),
    d2 = await two.load();
  assert.deepEqual(
    d1.deals.map((x) => x.id),
    [deal],
  );
  assert.deepEqual(
    d2.deals.map((x) => x.id),
    [other],
  );
  assert(
    !JSON.stringify(d1).includes("เรื่องสอง") &&
      !JSON.stringify(d1).includes("ข้อมูลภายใน RM"),
  );
  const cmd = {
    id: deal,
    version: d1.deals[0].version,
    stage: "won",
    value: 1000000,
    text: "ตกลงแล้ว",
  };
  await two.post("deal.work", cmd, 403);
  await one.post("deal.work", { ...cmd, income: 25000 }, 403);
  assert.equal(d2.deals[0].due, callAt);
  assert.notEqual(d1.version, beforeAnotherDeal.version);
  await one.post(
    "deal.work",
    cmd,
    undefined,
    randomUUID(),
    beforeAnotherDeal.version,
  );
  await one.post("deal.work", cmd, 409);
  let won = (await root.load()).deals.find((t) => t.id === deal);
  assert.equal(won.value, 1000000);
  assert.equal(won.income, undefined);
  const pay = {
    id: deal,
    version: won.version,
    income: 24500,
    evidence: "ใบรับเงินทดสอบ",
  };
  await one.post("deal.income", pay, 403);
  const token = randomUUID();
  // Retries can arrive before the first response. All callers must observe
  // the same commit even though their workspace version becomes stale.
  const submittedVersion = (await root.load()).version;
  const retries = await Promise.all(
    Array.from({ length: 6 }, () =>
      root.post("deal.income", pay, undefined, token, submittedVersion),
    ),
  );
  assert.equal(retries.filter((r) => r.duplicate).length, 5);
  for (const reply of retries)
    assert.equal(reply.version, submittedVersion + 1);
  assert((await root.post("deal.income", pay, undefined, token)).duplicate);
  await root.post("deal.income", { ...pay, income: 1 }, 409, token);
  const savedDeal = (await root.load()).deals.find((t) => t.id === deal);
  assert.equal(savedDeal.receipts.length, 1);
  assert.equal(savedDeal.income, pay.income);
  console.log(
    "Six simultaneous income submissions produced one receipt and five replays",
  );
  await root.post("deal.income", pay, 409);
  await root.post("deal.income", {
    ...pay,
    version: pay.version + 1,
    income: 25000,
    evidence: "ยอดแก้ไขทดสอบ",
  });
  const lateReplay = await root.post("deal.income", pay, undefined, token);
  assert(lateReplay.duplicate);
  assert.equal(lateReplay.version, retries[0].version);
  const report = await root.load();
  assert.equal(report.deals.find((t) => t.id === deal).receipts.length, 2);
  assert.equal(
    report.insights.business.find((x) => x.id === "รายรับ C2T ที่ยืนยัน").value,
    25000,
  );
  assert.equal((await one.load()).deals[0].income, undefined);
  await member.post("member.consent", { id: id2, consent: false });
  assert.equal((await two.load()).deals.length, 0);
  await two.post(
    "deal.work",
    { ...cmd, id: other, version: d2.deals[0].version },
    403,
  );
  console.log(
    "RM, two separate assignments, consent, revocation, receipts and corrected totals",
  );
  const settings = { features: first.cohort.features, scoreMode: "end" };
  await root.post("course.features", settings);
  assert.equal((await member.load()).gradebook, undefined);
  const date = (h) => new Date(Date.now() + h * 3600000).toISOString();
  await root.post("course.update", {
    ...first.cohort,
    state: "open",
    starts: date(-1),
    ends: date(2800),
  });
  const config = {
    title: "พบคู่ค้าไทยจีน",
    starts: date(5),
    ends: date(7),
    venue: "กรุงเทพฯ",
    material: "https://example.org/slides",
    type: "class",
    target: "all",
    required: true,
  };
  await root.post(
    "event.save",
    { ...config, material: "file:///tmp/invalid" },
    400,
  );
  const { id: event } = await root.post("event.save", config);
  assert.equal((await member.load()).meetings.length, 0);
  const audience = { event, cohorts: [r.cohort] };
  const { fingerprint } = await root.send(
    "cohorts/" + r.cohort + "/audience",
    audience,
  );
  await root.post("event.publish", { ...audience, fingerprint, ids: [person] });
  const invited = await member.load();
  assert.equal(invited.meetings[0].material, config.material);
  assert(invited.meetings[0].publishedAt);
  await member.post("member.rsvp", {
    event,
    version: invited.invites[0].version,
    choice: "yes",
  });
  await root.post("attendance.open", { event });
  await root.post("attendance.mark", {
    event,
    ids: [person],
    status: "present",
  });
  await root.post(
    "attendance.end",
    { event, markMissing: true, absentIds: [person] },
    409,
  );
  assert.equal(
    (await member.load()).invites.find((i) => i.event === event).attendance,
    "present",
  );
  await root.post("attendance.end", { event });
  await root.post("attendance.mark", {
    event,
    ids: [person],
    status: "late",
    reason: "ตรวจเวลาเข้าห้องแล้ว",
  });
  const poll = (
    await root.post("poll.save", {
      title: "หลังเรียน",
      event,
      purpose: "ปรับกิจกรรม",
      audience: "all",
      deadline: date(24),
      credit: 1,
      questions: [
        { id: "topic", title: "สนใจเรื่องใด", type: "text", required: true },
      ],
    })
  ).id;
  await root.post("poll.state", { id: poll, status: "open", revision: 1 });
  await member.post("poll.respond", {
    id: poll,
    values: { topic: ["การเดินทาง"] },
    callback: true,
    request: "โทรกลับเรื่องทริป",
  });
  await member.post(
    "poll.respond",
    {
      id: poll,
      values: { topic: ["การเดินทาง"] },
      callback: true,
      request: "โทรกลับเรื่องทริป",
    },
    409,
  );
  assert.equal(
    (await rm.load()).needs.filter((n) => n.source === "survey" && n.callback)
      .length,
    1,
  );
  const response = (await root.load()).surveys.find((x) => x.id === poll);
  await root.post("poll.state", {
    id: poll,
    status: "closed",
    revision: response.version,
  });
  assert(
    (await rm.load()).needs.some((n) => n.source === "survey" && n.callback),
  );
  const correction = (await director.load()).reviews.find(
    (x) => x.state === "pending" && x.event === event,
  );
  assert(correction);
  await director.post("review.decide", {
    id: correction.id,
    status: "approved",
    decision: "ทวนหลักฐานเวลาเข้าห้องแล้ว",
  });
  const rows = [
    {
      person,
      points: 70,
      bonus: 0,
      assessor: "ผู้บริหารหลักสูตร",
      reason: "ตรวจเวลาเข้าเรียน",
    },
  ];
  await clerk.post("score.save", { event, rows });
  await clerk.post("score.publish", { event, rows }, 403);
  await director.post("score.publish", { event, rows });
  const hidden = await member.load();
  assert.equal(hidden.marks.length, 0);
  assert(!hidden.notices.some((n) => n.type === "score"));
  console.log(
    "Published materials, RSVP, attendance correction, survey callback, delegated draft",
  );
  await rm.post("score.release", {}, 403);
  await director.post("score.release", {});
  const result = await member.load();
  assert.equal(result.marks[0].points, 71);
  assert(result.gradebook);
  assert.equal(result.gradebook.transcripts.length, 1);
  await director.post("score.release", {}, 403);
  await root.post("course.features", { ...settings, scoreMode: "hidden" });
  const masked = await member.load();
  assert(
    !masked.gradebook &&
      !masked.marks.length &&
      !masked.notices.some((n) => n.type === "score"),
  );
  assert((await director.load()).gradebook);
  await root.post("course.features", { ...settings, scoreMode: "during" });
  assert.equal((await member.load()).marks[0].points, 71);
  console.log("Three score modes and instructor-only decisions");
  await root.post("course.features", {
    ...settings,
    scoreMode: "during",
    topicSummary: true,
  });
  const addMember = async (name) => {
    const account = client(),
      contact = name + "@c2t.test";
    const { id } = await root.post("member.add", {
      people: [{ name, contact, language: "zh" }],
    });
    await root.post("member.review", { id, status: "approved" });
    await account.login(contact, "member");
    return account;
  };
  const m2 = await addMember("alpha-2"),
    m3 = await addMember("alpha-3");
  const sendTopic = (user) =>
    user.post("room.send", {
      room: "main." + r.cohort,
      text: "เวลาเรียน · PRIVATE_CONTENT",
    });
  await sendTopic(member);
  await sendTopic(m2);
  assert(
    !JSON.stringify(await root.tool("official_topics")).includes(
      "วันเวลาและสถานที่",
    ),
  );
  await sendTopic(m3);
  const topics = JSON.stringify(await root.tool("official_topics"));
  assert(
    topics.includes("วันเวลาและสถานที่") &&
      !topics.includes("PRIVATE_CONTENT") &&
      !topics.includes("alpha-3"),
  );
  assert(
    !JSON.stringify(await one.tool("official_topics")).includes(
      "วันเวลาและสถานที่",
    ),
  );
  console.log("Official-room topic threshold and scoped assistant");
  const pendingId = await need("ติดต่อคู่ค้าเพิ่ม");
  const open = (
    await rm.post("need.refer", {
      id: pendingId,
      owner: a.id,
      text: "นัดดูงาน",
      via: "call",
      confirmed: true,
    })
  ).id;
  const { verifyDealRoom } = await import("./portal-communication.mjs");
  let task = (await one.load()).deals.find((t) => t.id === open);
  const verifyRetired = await verifyDealRoom({
    service,
    root,
    rm,
    member,
    one,
    two,
    task,
    fileBody,
  });
  task = (await one.load()).deals.find((t) => t.id === open);
  await root.post("deal.transfer", {
    id: open,
    version: task.version,
    owner: b.id,
    confirmed: true,
    via: "call",
    text: "เปลี่ยนผู้รับผิดชอบตามที่สมาชิกตกลง",
    shared: "ต้องการผู้เชี่ยวชาญวางแผนการขนส่งไปเซี่ยงไฮ้",
  });
  await verifyRetired();
  assert(!(await one.load()).deals.some((t) => t.id === open));
  await one.post("deal.work", { ...cmd, id: open, version: task.version }, 403);
  const transferred = (await two.load()).deals.find((t) => t.id === open);
  assert.equal(transferred.description, "ต้องการผู้เชี่ยวชาญวางแผนการขนส่งไปเซี่ยงไฮ้");
  assert(!JSON.stringify(transferred).includes("เปลี่ยนผู้รับผิดชอบตามที่สมาชิกตกลง"));
  await root.post("staff.suspend", { id: b.id, reason: "ยุติการดูแล" });
  await two.send("session", undefined, 401);
  assert(!(await one.load()).deals.some((t) => t.id === open));
  task = (await root.load()).deals.find((t) => t.id === open);
  assert(!task.owner);
  await root.post("deal.transfer", {
    id: open,
    version: task.version,
    owner: a.id,
    confirmed: true,
    via: "chat",
    text: "ขออนุญาตใหม่แล้ว",
  });
  assert((await one.load()).deals.some((t) => t.id === open));
  console.log("Reassignment and immediate account suspension");
  await root.post("staff.create", {
    name: "Browser staff",
    contact: "webstaff@c2t.test",
    role: "R",
  });
  const browserMember = await root.post("member.add", {
    people: [
      { name: "Web member", contact: "webmember@c2t.test", language: "en" },
    ],
  });
  await root.post("member.review", {
    id: browserMember.id,
    status: "approved",
  });
  if (process.env.C2T_RESTORE_TEST)
    await (
      await import("./portal-restore.mjs")
    ).verify({ uri, db, admin, fileBody, newName });
  if (process.env.C2T_PORTAL_BROWSER)
    await (
      await import("./portal-browser.mjs")
    ).verify({ url, root, member, one, rm });
  const next = await root.post("course.create", {
    number: 2,
    label: "รุ่นใหม่",
    course: "C2T",
    capacity: 100,
    starts: date(5),
    ends: date(1200),
  });
  const otherScope = (await root.send("session")).contexts.find(
    (x) => x.cohort === next.id,
  );
  assert(!otherScope.actions.includes("score.publish"));
  await one.send("cohorts/" + next.id, undefined, 403);
  await rm.send("cohorts/" + next.id, undefined, 403);
  const switched = client();
  const enter = async (user, scope) => {
    const ctx = (await user.send("session")).contexts.find(
      (x) => x.cohort === scope,
    );
    assert(ctx);
    return ctx;
  };
  const scope2 = await enter(root, next.id);
  const postIn = async (action, data) => {
    const head = {
        "x-office-grant": scope2.grant,
        cookie: root.getCookie(),
        "content-type": "application/json",
      },
      dest = service + "cohorts/" + scope2.cohort;
    const current = await (await fetch(dest, { headers: head })).json();
    const result = await fetch(dest + "/actions/" + action, {
      headers: head,
      method: "POST",
      body: JSON.stringify({
        version: current.version,
        request: randomUUID(),
        data,
      }),
    });
    assert(result.ok, action);
    return result.json();
  };
  const added = await postIn("member.add", {
    people: [
      { name: "สมาชิก ทดสอบ", language: "th", contact: "member@c2t.test" },
    ],
  });
  await postIn("member.review", { id: added.id, status: "approved" });
  const second = await enter(member, next.id);
  assert.notEqual(second.id, m.id);
  const result2 = await (
    await fetch(service + "cohorts/" + next.id, {
      headers: { cookie: member.getCookie(), "x-office-grant": second.grant },
    })
  ).json();
  assert.equal(
    result2.people[0].memberId,
    (await member.load()).people[0].memberId,
  );
  assert.equal(result2.meetings.length, 0);
  assert.equal(result2.needs.length, 0);
  await switched.send("session", undefined, 401);
  const pending = (
    await root.post("member.add", {
      people: [
        { name: "Pending", language: "th", contact: "pending@c2t.test" },
      ],
    })
  ).id;
  const checkBatch = await root.load();
  await root.post(
    "member.review",
    { ids: [pending, person], status: "approved" },
    400,
  );
  await root.post(
    "member.review",
    { ids: [pending, pending], status: "approved" },
    400,
  );
  await one.post("member.review", { ids: [pending], status: "approved" }, 403);
  const beforeRestart = await root.load();
  assert.equal(beforeRestart.version, checkBatch.version);
  assert.equal(
    beforeRestart.people.find((p) => p.id === pending).status,
    "pending",
  );
  console.log(
    "Stale attendance, mixed registrations and same-deal edits were blocked",
  );
  if (process.env.C2T_ROLLBACK_TEST) {
    await app.close();
    app = undefined;
    const prior = await import("../.local/launch/rollback/src/application.js");
    process.env.C2T_WEB_ROOT = resolve(".local/launch/rollback/web");
    app = await prior.createApp();
    await app.listen(0, "127.0.0.1");
    const target = await app.getUrl();
    const read = await fetch(target + "/api/v1/office/cohorts/" + r.cohort, {
      headers: { cookie: root.getCookie(), "x-office-grant": r.grant },
    });
    const afterRestart = await read.json();
    assert(read.ok);
    assert.equal(afterRestart.version, beforeRestart.version);
    assert.deepEqual(afterRestart.needs, beforeRestart.needs);
    assert.deepEqual(afterRestart.deals, beforeRestart.deals);
    assert.deepEqual(afterRestart.marks, beforeRestart.marks);
    assert.equal((await fetch(target + "/admin/")).status, 200);
    console.log(
      "Previous compatible app reads the latest queue, deals, income and marks",
    );
    await app.close();
    process.env.C2T_WEB_ROOT = resolve(".local/portal");
    app = await createApp();
    await app.listen(Number(new URL(url).port), "127.0.0.1");
  }
  await member.send("logout", {});
  await member.send("session", undefined, 401);
  console.log(
    "Shared member identity across two isolated enrolments and logout",
  );
}
try {
  await run();
} finally {
  if (app) await app.close();
  await db.end();
  await admin.query("DROP DATABASE " + newName);
  await admin.end();
  rmSync(objectDirectory, { recursive: true, force: true });
}
