import assert from "node:assert/strict";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

async function ask(actor, question, screen) {
  const res = await actor.client.post(actor.path + "/mcp", {
    headers: {
      ...actor.headers,
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    data: {
      jsonrpc: "2.0",
      method: "tools/call",
      id: crypto.randomUUID(),
      params: { name: "ask_workspace", arguments: { question, screen } },
    },
  });
  assert.equal(res.status(), 200);
  const { result } = await res.json();
  assert(result?.structuredContent, question);
  return result.structuredContent;
}
await sandbox(async (role) => {
  const bd = await role("bd"),
    other = await role("bd2"),
    manager = await role("manager"),
    exec = await role("exec"),
    ops = await role("programme");
  const screen = { view: "deals", id: "c1-d1" };
  const initial = await bd.get();
  const row = initial.deals.find((t) => t.id === screen.id);
  assert.equal(row.stage, "negotiating");
  const digest = await ask(exec, "สรุปว่ารุ่นนี้ปิดดีลไปกี่ดีล มูลค่าเท่าไร ได้รับเงินจริงกี่บาท");
  assert.match(digest.summary, /ปิดสำเร็จ 1 จาก 2/);
  assert.match(digest.summary, /ไม่แสดงรายรับจริง/);
  assert(!JSON.stringify(digest).includes(row.name));
  assert(!(await ask(exec, "แก้ไขข้อมูลสมาชิก Chen Wei")).plan);
  assert(!(await ask(bd, "ยืนยันรายรับจริง 1 ล้านบาท", screen)).plan);
  const agenda = [
    "วันนี้มีงานอะไรบ้าง",
    "โอเค ตอนวันนี้มีงานอะไรบ้างครับ",
    "ผมต้องทำอะไรวันนี้",
    "วันนี้มีอะไรให้ทำบ้าง",
    "วันนี้มีอะไร",
    "วันนี้เรามีอะไรต้องทำกันบ้างนะ",
    "เช้านี้มีงานอะไรบ้าง",
    "วันนี้ฉันต้องทำอะไรบ้างคะ",
    "มีงานอะไรให้ผมทำวันนี้บ้างครับ",
    "วันนี้มี task อะไรบ้าง",
    "สรุปงานวันนี้ให้หน่อย",
    "วันนี้ต้องทำไรบ้าง",
    "งานวันนี้ของฉันมีอะไรบ้าง",
    "พรุ่งนี้ต้องทำอะไรบ้าง",
    "วันนี้มีงานอะไรรึเปล่า",
    "ขอดูงานวันนี้หน่อย",
    "วันนี้มีอะไรต้องทำมั่ง",
    "สวัสดี วันนี้มีงานอะไรบ้าง",
    "วันนี้ผมมีหน้าที่ต้องทำอะไรบ้าง",
  ];
  for (const question of agenda) {
    const r = await ask(bd, question, screen);
    assert(r.localOnly && r.conversation && !r.plan && !r.proposal, question);
    assert.equal(
      r.title,
      "ภาพรวม" + question.match(/วันนี้|พรุ่งนี้|เช้านี้/)[0],
      question,
    );
    assert(
      r.items.every(
        (i) => i.view === "deals" && initial.deals.some((t) => t.id === i.id),
      ),
    );
  }
  const agent = await role("rm");
  const tasks = (await agent.get()).tasks.filter(
    (t) => t.mine && !["done", "cancelled"].includes(t.state),
  );
  const bangkok = (iso) =>
    new Date(Date.parse(iso) + 7 * 3600000).toISOString();
  const today = bangkok(initial.now).slice(0, 10);
  for (const actor of [exec, manager, ops, agent]) {
    const day = await ask(actor, "วันนี้มีงานอะไรบ้าง");
    assert(day.conversation && day.localOnly && !day.plan && !day.proposal);
    assert(!day.items.some((i) => i.view === "deals"));
    if (actor === agent) {
      const due = tasks.filter((t) => bangkok(t.due).slice(0, 10) <= today);
      assert(due.length);
      assert.deepEqual(
        day.items
          .filter((t) => t.view === "tasks")
          .map((t) => t.id)
          .sort(),
        due.map((t) => t.id).sort(),
      );
      const morning = await ask(actor, "เช้านี้มีงานอะไรบ้าง");
      const firstHalf = tasks.filter(
        (t) =>
          bangkok(t.due).slice(0, 10) === today &&
          bangkok(t.due).slice(11, 13) < "12",
      );
      assert.deepEqual(
        morning.items
          .filter((t) => t.view === "tasks")
          .map((t) => t.id)
          .sort(),
        firstHalf.map((t) => t.id).sort(),
      );
    }
  }
  console.log(
    "PASS · " +
      agenda.length +
      " agenda prompts, 5 roles, personal tasks and Bangkok morning checked against source records",
  );
  const appointment = await ask(
    manager,
    "มอบหมายงานติดตามให้ RM โทรยืนยันกับ Chen Wei พรุ่งนี้ 10 โมง",
  );
  const tomorrow = new Date(Date.parse(initial.now) + 31 * 3600000)
    .toISOString()
    .slice(0, 10);
  assert.equal(appointment.plan.values.due, tomorrow + "T03:00:00.000Z");
  assert.equal(appointment.plan.values.subject, "โทรยืนยันกับ Chen Wei");
  const lead = await role("lead");
  const job = await lead.cmd("internal.create", {
    to: agent.ctx.grant,
    text: "ตรวจผังงานพรุ่งนี้กับเจ้าหน้าที่",
    due: tomorrow + "T03:00:00.000Z",
  });
  const assigned = await ask(agent, "พรุ่งนี้ต้องทำอะไรบ้าง");
  assert(
    assigned.localOnly && assigned.summary.includes("ตรวจผังงานพรุ่งนี้กับเจ้าหน้าที่"),
  );
  assert(
    assigned.items.some(
      (i) =>
        i.view === "team" &&
        i.tab === "board" &&
        i.filter === "mine" &&
        i.id === job.id,
    ),
  );
  for (const [actor, prompt] of [
    [agent, "วันนี้มีงานอะไรบ้าง"],
    [lead, "พรุ่งนี้ต้องทำอะไรบ้าง"],
    [await role("rm2"), "พรุ่งนี้ต้องทำอะไรบ้าง"],
  ])
    assert(!(await ask(actor, prompt)).items.some((i) => i.id === job.id));
  await lead.cmd("internal.move", {
    id: job.id,
    state: "pending",
    next: "cancelled",
    result: "ผู้จัดตรวจเรียบร้อยแล้ว",
  });
  assert(
    !(await ask(agent, "พรุ่งนี้ต้องทำอะไรบ้าง")).items.some((i) => i.id === job.id),
  );
  console.log(
    "PASS · private board deadline in recipient's local AI agenda only, date and cancellation checked",
  );
  const team = await ask(manager, "ใครในทีมมีงานเกินนัดบ้าง");
  assert(
    team.items.length && team.items.every((t) => t.view === "tasks" && t.id),
  );
  const next = await ask(ops, "พรุ่งนี้มีกิจกรรมอะไร ต้องตามใครบ้างและใครยังไม่ตอบรับ");
  assert.equal(next.items[0].view, "invitations");
  assert.equal(next.items[0].filter, "pending");
  assert.match(next.items[0].detail, /ยังไม่ตอบ 20 คน/);
  const current = await ask(bd, "ดีลนี้สถานะอะไร", screen);
  assert(current.summary.includes(row.name) && !current.plan);
  assert(
    (await ask(bd, "ดีลนี้อยู่ขั้นตอนไหนแล้ว", screen)).summary.includes(row.name),
  );
  const detail = await ask(bd, "สรุปดีลของ " + row.name, screen);
  assert.equal(detail.title, row.topic);
  assert.equal((await ask(bd, "เปิดหน้าดีลนี้", screen)).items[0].id, row.id);
  assert(
    !JSON.stringify(await ask(other, "ดีลนี้สถานะอะไร", screen)).includes(
      row.name,
    ),
  );
  for (const [question, stage] of [
    ["ช่วยร่างดีลนี้ ยังไม่ปิดสำเร็จ กำลังเจรจาอยู่", "negotiating"],
    ["อัปเดตดีลนี้ ยังไม่ปิดสำเร็จ", ""],
    ["บันทึกดีลนี้ไม่สำเร็จ", "lost"],
    ["ช่วยร่างปิดดีลนี้สำเร็จ มูลค่า ๑.๕ ล้านบาท", "won"],
  ]) {
    const draft = (await ask(bd, question, screen)).plan;
    assert.equal(draft?.values.deal, row.id, question);
    assert.equal(draft.values.stage, stage, question);
    if (stage === "won") assert.equal(draft.values.value, "1500000");
  }
  const named = await ask(
    bd,
    "ช่วยเปิดร่าง ปิดดีล " + row.name + " สำเร็จ มูลค่า 350,000 บาท",
  );
  assert.equal(named.plan.values.deal, row.id);
  assert.equal(named.plan.values.value, "350000");
  assert.equal(
    (await ask(bd, "ปิดดีล Mr. A เรื่องนี้แล้ว ช่วยเปิดแบบร่างไว้หน่อย", screen)).plan
      .values.deal,
    "",
  );
  assert(!(await ask(bd, "ปิดดีลนี้สำเร็จ มูลค่า 1.2 ถึง 1.5 ล้านบาท", screen)).plan);
  assert.equal((await bd.get()).workDrafts.length, 0);
  console.log(
    "PASS · daily conversation, executive totals, RM due time, RSVP queue, scoped deal selection, negation and amounts",
  );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 820 },
    reducedMotion: "reduce",
    timezoneId: "Asia/Bangkok",
  });
  page.setDefaultTimeout(15000);
  const panel = page.locator(".helper-panel");
  const field = panel.getByLabel("ถามผู้ช่วย", { exact: true });
  const errors = [],
    writes = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(msg.text().slice(0, 330));
  });
  page.on("request", (r) => {
    if (r.url().includes("/actions/")) writes.push(r.url().split("/").at(-1));
  });
  const button = (name) => panel.getByRole("button", { name, exact: true });
  const send = async (text) => {
    await field.fill(text);
    await field.press("Enter");
    await page.waitForFunction(
      () =>
        document.querySelector(".helper-ask textarea")?.value === "" &&
        !document.querySelector(".ask-pending"),
    );
  };
  const shot = (name) =>
    page.screenshot({
      path: ".local/qa/assistant/" + name + ".png",
      animations: "disabled",
    });
  const open = async () => {
    await page.getByRole("button", { name: "Ask AI", exact: true }).click();
    await panel.locator(".helper-option").waitFor();
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("aria-label") === "ถามผู้ช่วย",
    );
    assert.equal(await panel.locator(".helper-ask small").count(), 0);
    await panel.locator(".ask-local").getByText("ค้นในระบบเท่านั้น").waitFor();
    assert.equal(
      await panel.getByRole("combobox", { name: "โมเดลสำหรับคำถาม" }).count(),
      0,
    );
  };
  try {
    await page.goto(address + "?as=bd&cohort=c1&view=deals&id=" + screen.id);
    await open();
    await send("วันนี้มีงานอะไรบ้าง");
    await panel.getByText("ภาพรวมวันนี้").waitFor();
    assert.equal(await panel.locator(".ask-answer button").count(), 0);
    await send("ช่วยร่างปิดดีลนี้สำเร็จ มูลค่า 1.5 ล้านบาท");
    const amount = panel.getByRole("spinbutton");
    assert.equal(await amount.inputValue(), "1,500,000");
    const selector = panel.locator(
      '[data-ask-field="stage"] input:not([type=hidden])',
    );
    await selector.click();
    await page.getByRole("option", { name: "กำลังเจรจา" }).waitFor();
    await selector.press("Escape");
    assert.equal(await amount.inputValue(), "1,500,000");
    await selector.click();
    await page.getByRole("option", { name: "กำลังเจรจา" }).click();
    assert.equal(await selector.inputValue(), "กำลังเจรจา");
    await send("เปลี่ยนสถานะเป็นปิดสำเร็จ มูลค่า 4.2 แสนบาท");
    assert.equal(await amount.inputValue(), "420,000");
    await shot("deal-editor");
    await send("โอเค ข้อมูลนี้ถูกต้อง บันทึกเลย");
    const confirm = button("ยืนยันผลดีล");
    await confirm.waitFor();
    assert.equal(await field.inputValue(), "");
    await panel.locator(".ask-deal").getByText("420,000 บาท").waitFor();
    await panel
      .locator(".ask-deal")
      .getByText(/แจ้งสมาชิก/)
      .waitFor();
    assert.deepEqual(writes, []);
    for (const width of [1366, 390, 320]) {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 820 });
      await shot("deal-review-" + width);
      assert(
        await panel.evaluate((root) => {
          const scroll = root.querySelector(".helper-scroll");
          const footer = root.querySelector(".proposal-footer");
          return (
            [root, scroll, footer].every(
              (t) => t.scrollWidth <= t.clientWidth + 1,
            ) &&
            scroll.getBoundingClientRect().bottom <=
              footer.getBoundingClientRect().top + 1 &&
            footer.getBoundingClientRect().bottom <= innerHeight
          );
        }),
      );
    }
    await button("แก้ไขร่าง").click();
    await button("บันทึกร่าง").click();
    await confirm.waitFor();
    assert.equal((await bd.get()).workDrafts.length, 1);
    assert.equal((await other.get()).workDrafts.length, 0);
    assert.equal(
      (await bd.get()).deals.find((t) => t.id === row.id).stage,
      row.stage,
    );
    await page.reload();
    await open();
    await panel.getByRole("button", { name: /ร่างรอตรวจ/ }).click();
    await button("ตรวจร่างเพื่อยืนยัน").click();
    await confirm.click();
    await panel.getByText("ยืนยันรายการแล้ว", { exact: true }).first().waitFor();
    assert.deepEqual(writes, ["plan.save", "deal.work"]);
    const changed = (await bd.get()).deals.find((t) => t.id === row.id);
    assert.equal(changed.stage, "won");
    assert.equal(changed.value, 420000);
    assert.equal(changed.income, undefined);
    const root = await role("root");
    const after = await root.get();
    assert(
      after.notices.some(
        (t) => t.person === "c1-e2" && t.title === "ทีมอัปเดตเรื่องของคุณแล้ว",
      ),
    );
    const rm = await (await role("rm")).get();
    assert(
      rm.deals
        .find((d) => d.id === row.id)
        ?.history.some((t) => t.text === "ปิดดีลสำเร็จ"),
    );
    assert(!JSON.stringify(rm.deals).includes("420000"));
    // The first demo member is the one with a login. Start a new assigned
    // item in this throwaway database and confirm it without saving separately.
    const unassigned = after.deals.find((t) => t.id === "c1-d0");
    await root.cmd("deal.transfer", {
      id: unassigned.id,
      version: unassigned.version,
      owner: "bd",
      confirmed: true,
      via: "call",
      text: "ยืนยันผู้รับในข้อมูลจำลอง",
    });
    await page.setViewportSize({ width: 1366, height: 820 });
    await page.goto(address + "?as=bd&cohort=c1&view=deals&id=c1-d0");
    await page.locator(".office-main").waitFor();
    await page.getByRole("button", { name: "เปลี่ยนเป็นโหมดกลางคืน" }).click();
    await open();
    await send("ดีลนี้ปิดสำเร็จแล้ว ช่วยร่างให้หน่อย มูลค่า 1.5 ล้านบาท");
    await send("ข้อมูลถูกต้อง บันทึกเลย");
    await confirm.waitFor();
    await shot("deal-dark");
    assert.deepEqual(writes, ["plan.save", "deal.work"]);
    await confirm.click();
    await panel.getByText("ยืนยันรายการแล้ว", { exact: true }).first().waitFor();
    assert.deepEqual(writes, [
      "plan.save",
      "deal.work",
      "plan.save",
      "deal.work",
    ]);
    const member = await (await role("c1-e1")).get();
    assert(member.notices.some((t) => t.title === "ทีมอัปเดตเรื่องของคุณแล้ว"));
    assert(!JSON.stringify(member.notices).includes("1500000"));
    assert.deepEqual(errors, []);
    console.log(
      "PASS · Chat to review, private save, mobile reopen, explicit confirmation, RM visibility, member notification, no receipt",
    );
  } catch (e) {
    await shot("assistant-flow-failure");
    console.log(
      (await panel.innerText().catch(() => "")).slice(-450),
      errors,
      writes,
    );
    throw e;
  } finally {
    await browser.close();
  }
}, true);
