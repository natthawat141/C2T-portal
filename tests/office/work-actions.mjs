import assert from "node:assert/strict";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

await sandbox(async (role) => {
  const root = await role("root");
  const rm = await role("rm", "c1", "R");
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    const page = await browser.newPage({
      locale: "th-TH",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const home = page.locator(".work-home");
    const focus = home.locator(".work-focus");
    const button = (scope, name) =>
      scope.getByRole("button", { name, exact: true });
    const open = async (as, width) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(address + "?as=" + as + "&cohort=c1&view=work");
      await home.waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (process.env.SHOT_DIR)
        await page.screenshot({
          path: process.env.SHOT_DIR + "/work-" + as + ".png",
          animations: "disabled",
        });
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            [
              ...document.querySelectorAll(
                ".work-home, .work-focus, .work-direct, .work-sessions",
              ),
            ].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
        as + " Home overflow at " + width,
      );
    };
    const reason = (dialog) =>
      dialog.locator('[data-tour-field="reason"] textarea:visible');
    const confirm = async (dialog, label, first = false) => {
      if (first) {
        assert(await reason(dialog).isEditable());
        assert.equal(
          await reason(dialog).inputValue(),
          "มอบหมายผู้ดูแลครั้งแรกในรุ่นนี้",
        );
      } else await reason(dialog).fill("ตรวจการเข้าใช้และช่วยเหลือสมาชิกก่อนเริ่มเรียน");
      await button(dialog, "ตรวจรายการ").click();
      await button(dialog, label).waitFor();
      const review = await dialog.innerText();
      assert(review.includes(name) && review.includes(rm.ctx.name));
      await button(dialog, label).click();
      await dialog.waitFor({ state: "hidden" });
    };

    // A matching call agent can take a single invitation before a primary RM is set.
    const service = await role("service");
    const waiting = (await root.get()).people.find((p) => p.id === "c1-e20");
    const { contact, company, hours } = waiting;
    await root.cmd("member.edit", {
      id: waiting.id,
      name: waiting.name,
      contact,
      company,
      hours,
      language: "zh",
      reason: "ใช้ภาษาจีนสำหรับทดสอบคิวโทร",
    });
    await open("manager", 1440);
    await home
      .getByRole("button", { name: /มอบหมายการโทร/ })
      .first()
      .click();
    await page.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "queue" && q.get("filter") === "assignable",
    );
    const event = new URL(page.url()).searchParams.get("event");
    await button(page, "มอบหมายการโทร").click();
    const call = page.getByRole("dialog", { name: /มอบหมายการโทร 1 คน/ });
    await call.locator('[data-tour-field="owner"] input:visible').click();
    await page.getByRole("option", { name: service.ctx.name }).click();
    await button(call, "ตรวจรายการ").click();
    await button(call, "ยืนยันมอบหมาย").click();
    await call.waitFor({ state: "hidden" });
    assert(
      (await service.get()).invites.some(
        (i) =>
          i.event === event &&
          i.person === waiting.id &&
          i.owner === service.ctx.grant,
      ),
    );
    assert(!(await root.get()).people.find((p) => p.id === waiting.id).owner);
    console.log(
      "PASS · scoped call assignment from Home without changing the primary RM",
    );
    // The unassigned learner in the fixture already uses the portal. Make the
    // only pending handoff a new learner so we can follow it into the RM inbox.
    await root.cmd("member.assign", {
      ids: ["c1-e20"],
      owner: rm.ctx.grant,
      reason: "จัดผู้ดูแลให้สมาชิกเดิม",
    });
    const name = "Home Handoff";
    const { id } = await root.cmd("member.add", {
      people: [{ name, contact: "handoff@example.test", language: "th" }],
    });
    await root.cmd("member.review", { id, status: "approved" });
    assert(!(await rm.get()).people.some((p) => p.id === id));

    await open("root", 390);
    const queues = home.getByRole("button", { name: /^ดูทุกคิว/ });
    await queues.click();
    await home.locator('.work-expanded [data-tour-tab="0"]').waitFor();
    const all = await home.locator(".work-item").count();
    assert(all > 4);
    await home.locator('[data-tour-tab="0"]').click();
    await home
      .locator(".work-item:not(.priority-0)")
      .first()
      .waitFor({ state: "hidden" });
    await home.locator(".work-item.priority-0").first().waitFor();
    assert.equal(await home.locator(".work-item:not(.priority-0)").count(), 0);
    assert(await home.locator(".work-item.priority-0").count());
    await button(home, "กลับหน้าสรุป").click();
    const assign = button(focus, "มอบหมาย RM");
    await focus.getByText(name, { exact: false }).first().waitFor();
    await assign.click();
    const ownership = page.getByRole("dialog", { name: "มอบหมายผู้ดูแลหลัก" });
    await ownership.locator('[data-tour-field="owner"] input:visible').click();
    await page.getByRole("option", { name: rm.ctx.name }).click();
    await confirm(ownership, "ยืนยันและแจ้งสมาชิก", true);
    await assign.waitFor({ state: "hidden" });
    assert(await home.isVisible());
    assert.equal(
      (await root.get()).people.find((p) => p.id === id).owner,
      rm.ctx.grant,
    );
    await page.reload();
    await home.waitFor();
    assert.equal(await assign.count(), 0);

    await open("rm", 390);
    const intro = home.locator(".work-direct").filter({ hasText: name });
    await intro.getByText(name, { exact: true }).waitFor();
    const row = await intro
      .locator(".work-next")
      .filter({ hasText: name })
      .innerText();
    assert(row.includes("handoff@example.test") && row.includes("ส่งอีเมล"));
    assert.doesNotMatch(row, /โทร|สะดวก/);
    await home.locator(".rm-welcome").click();
    await page.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "members" &&
        q.get("tab") === "access" &&
        q.get("filter") === "mine",
    );
    await page.getByText(name, { exact: true }).first().click();
    await page.locator(".member-onboarding").waitFor();
    assert.equal(new URL(page.url()).searchParams.get("id"), id);

    for (const as of ["manager", "lead"]) {
      await open(as, as === "manager" ? 320 : 1440);
      await button(home, "มอบหมายงานติดตาม").click();
      const picker = page.getByRole("dialog", {
        name: "มอบหมายงานติดตาม",
        exact: true,
      });
      await picker.getByPlaceholder("ค้นหาชื่อหรือรหัสผู้เรียน").fill(name);
      await page.getByRole("option", { name }).click();
      await button(picker, "เลือกผู้รับงาน").click();
      const task = page.getByRole("dialog", { name: /มอบหมายงานติดตาม · รุ่น/ });
      const subject = "ติดตามการเข้าเรียนจาก " + as;
      await task
        .locator('[data-tour-field="subject"] input:visible')
        .fill(subject);
      await confirm(task, "ยืนยันมอบหมาย");
      const after = await rm.get();
      const jobs = after.tasks.filter(
        (t) => t.person === id && t.subject === subject,
      );
      assert.equal(jobs.length, 1);
      assert(jobs[0].mine && jobs[0].state === "pending");
      assert.equal(after.people.find((p) => p.id === id).owner, rm.ctx.grant);
      if (as === "manager") {
        const job = jobs[0];
        await rm.cmd("task.return", {
          id: job.id,
          revision: job.version,
          reason: "ขอให้หัวหน้าทีมจัดผู้รับผิดชอบใหม่",
        });
        await page.reload();
        await focus.getByText(new RegExp(subject)).waitFor();
        await button(focus, "เลือกผู้รับงานใหม่").click();
        await page.waitForURL(
          ({ searchParams: q }) =>
            q.get("view") === "tasks" &&
            q.get("tab") === "returned" &&
            q.get("id") === job.id,
        );
        const move = button(page.getByRole("dialog"), "โอนงาน");
        await move.waitFor();
        assert(await move.isEnabled());
      }
    }

    const privateMemo = "ทบทวนเอกสารก่อนคุยเรื่องส่งออก";
    const { id: note } = await rm.cmd("need.create", {
      person: id,
      followUp: true,
      text: privateMemo,
    });
    const subject = "ขอที่ปรึกษาโลจิสติกส์";
    const { id: request } = await rm.cmd("need.create", {
      person: id,
      handoff: true,
      text: subject + "\nต้องการคุยเรื่องค่าขนส่งทางเรือ",
    });
    await open("rm", 390);
    const noteRow = home
      .locator(".work-requests button")
      .filter({ hasText: privateMemo });
    await noteRow.first().waitFor();
    assert.equal(await noteRow.count(), 1);
    assert(!(await noteRow.innerText()).includes("นัด"));
    await noteRow.click();
    await page.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "needs" && q.get("id") === note,
    );
    for (const [as, width] of [
      ["root", 1440],
      ["manager", 973],
      ["lead", 320],
    ]) {
      await open(as, width);
      const row = home
        .locator(".work-requests button")
        .filter({ hasText: subject });
      await row.first().waitFor();
      assert.equal(await row.count(), 1);
      assert(!(await home.innerText()).includes(privateMemo));
      const brief = await row.innerText();
      assert(
        brief.includes(name) &&
          brief.includes(rm.ctx.name) &&
          brief.includes("ค่าขนส่งทางเรือ"),
      );
      assert((await row.boundingBox()).y < 640);
      const scheduled = await home.locator(".work-sessions").innerText();
      for (const meeting of (await root.get()).meetings) {
        if (meeting.state === "draft")
          assert(!scheduled.includes(meeting.title));
      }
      assert(
        scheduled.includes("Executive Roundtable") &&
          scheduled.includes("Business Site Visit"),
      );
      if (as === "manager") {
        await page.locator(".work-bell").click();
        const alert = page.locator(".work-alert").filter({ hasText: subject });
        await alert.first().waitFor();
        assert.equal(await alert.count(), 1);
        const text = await alert.innerText();
        assert(text.includes(name) && text.includes(rm.ctx.name));
        if (process.env.SHOT_DIR)
          await page.screenshot({
            path: process.env.SHOT_DIR + "/manager-alert.png",
            animations: "disabled",
          });
        await alert.click();
      } else await row.click();
      await page.waitForURL(
        ({ searchParams: q }) =>
          q.get("view") === "needs" && q.get("id") === request,
      );
    }
    console.log(
      "PASS · RM private memo without a time, direct request to Root, team and cohort supervisors, published classes and activities",
    );

    const bd = await role("bd");
    const next = (await bd.get()).deals
      .filter(
        (t) =>
          t.owner === bd.id &&
          !t.paused &&
          ["new", "contacted", "negotiating"].includes(t.stage),
      )
      .sort((a, b) => a.due.localeCompare(b.due))[0];
    assert(next);
    await open("bd", 320);
    assert.equal(
      await home
        .getByRole("button", { name: /มอบหมาย RM|มอบหมายงานติดตาม/ })
        .count(),
      0,
    );
    await focus.getByText(next.topic).first().waitFor();
    await button(focus, "เปิดดีล").first().click();
    await page.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "deals" && q.get("id") === next.id,
    );
    await page
      .getByRole("heading", { name: next.topic, exact: true })
      .first()
      .waitFor();
    await root.cmd("grant.revoke", {
      id: rm.ctx.grant,
      reason: "ทดสอบมอบหมายใหม่หลังคืนสิทธิ์",
    });
    await page.goto(address + "?as=root&cohort=c1&view=members&id=" + id);
    await button(page.locator(".member-onboarding"), "มอบหมาย RM").click();
    await ownership.waitFor();
    assert.equal(await reason(ownership).inputValue(), "");
    assert.deepEqual(errors, []);
    console.log(
      "PASS · Root handoff, RM access, manager and lead assignments, scoped BD action and narrow layouts",
    );
  } finally {
    await browser.close();
  }
}, true);
