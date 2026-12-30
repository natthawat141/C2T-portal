import assert from "node:assert/strict";
import { chromium } from "playwright";
import { DatabaseSync } from "node:sqlite";
import { basename, join } from "node:path";
import { mkdirSync } from "node:fs";
import { workItems, workAlerts } from "@c2t/types/office-work";
import { sandbox, address } from "./sandbox.mjs";
const shots = ".local/qa/briefing/";
mkdirSync(shots, { recursive: true });

await sandbox(
  async (role, dir) => {
    const gemini = "google/gemini-helium";
    const ask = async (a, question, screen = { view: "work", id: "all" }) => {
      const res = await a.client.post(a.path + "/mcp", {
        headers: {
          ...a.headers,
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-11-25",
        },
        data: {
          jsonrpc: "2.0",
          id: crypto.randomUUID(),
          method: "tools/call",
          params: {
            name: "ask_workspace",
            arguments: { question, screen, model: gemini },
          },
        },
      });
      assert.equal(res.status(), 200);
      const answer = (await res.json()).result.structuredContent;
      assert(
        answer &&
          (answer.localOnly || question.includes("QA-STAFF-PRIVATE")) &&
          !answer.model &&
          !answer.notice &&
          !answer.plan &&
          !answer.proposal,
        question,
      );
      return answer;
    };
    const root = await role("root"),
      rm = await role("rm", "c1", "R"),
      bd = await role("bd"),
      exec = await role("exec"),
      manager = await role("manager"),
      programme = await role("programme");
    const example = await root.get();
    assert((await ask(root, "C2T คืออะไร")).summary.includes("ฉบับตัวอย่าง"));
    assert.match((await ask(root, "C2T สร้างมาเพื่ออะไร")).summary, /เจ้าของธุรกิจ/);
    for (const [query, name] of [
      ["RM Lead", "หัวหน้า RM · ทั้งรุ่น"],
      ["RM Manager", "หัวหน้า RM · เฉพาะทีม"],
    ]) {
      assert(
        (await ask(root, query + " ทำอะไร")).summary.startsWith(name + " — "),
      );
    }
    const supervisor = await ask(root, "หัวหน้า RM ทำอะไร");
    assert.match(supervisor.summary, /หัวหน้า RM · ทั้งรุ่น/);
    assert.match(supervisor.summary, /หัวหน้า RM · เฉพาะทีม/);
    for (const title of ["Root Admin", "Business Development"])
      assert(
        (await ask(root, title + " ทำอะไร")).summary.startsWith(title + " — "),
      );
    assert(
      !(await ask(root, "สมาชิกที่รออนุมัติมีกี่คน")).summary.includes("คน · สมาชิกไม่ซ้ำ"),
    );
    const other = example.courses.find((c) => c.number === 2);
    assert(
      (await ask(root, "สมาชิกในรุ่น 2 มีกี่คน")).summary.includes(
        other ? "อนุมัติแล้ว " + other.count + " คน" : "ไม่แสดงจำนวน",
      ),
    );
    const question = "ตอนนี้งานเราไปถึงไหนแล้ว";
    const rest = await Promise.all(
      ["tech", "lead", "service", "director", "judge"].map((id) => role(id)),
    );
    for (const a of [root, rm, manager, programme, bd, exec, ...rest]) {
      const d = await a.get();
      const groups = workItems(d, false);
      const result = await ask(a, question);
      assert.equal(result.items.length, 0);
      assert(result.conversation);
      assert.equal(result.title, d.context.title + " · รุ่น " + d.cohort.number);
      if (groups.length) {
        assert(result.summary.includes(groups.length + " กลุ่มงาน"));
        assert(
          result.summary.includes(
            "เร่งด่วน " + groups.filter((g) => !g.priority).length + " กลุ่ม",
          ),
        );
        for (const g of groups.slice(0, 4))
          assert(
            result.summary.includes(g.label + " " + g.count + " " + g.unit),
          );
      } else assert(result.summary.includes("ไม่มีคิวค้าง"));
      const roleInfo = await ask(a, "หน้าที่ของฉันคืออะไร");
      assert(roleInfo.summary.includes(d.context.title + " — "));
      assert(roleInfo.summary.includes(d.context.description));
      const people = await ask(a, "เรามี user กี่คน");
      assert(
        people.summary.includes(
          d.overall ? d.overall.people + " คน" : "ไม่แสดงจำนวน",
        ),
      );
    }
    assert.match(
      (await ask(root, "ตอนนี้เปิดรุ่นที่เท่าไหร่ไปแล้ว")).summary,
      /กำลังเปิดรุ่น/,
    );
    assert.match((await ask(rm, "ต้องส่งหลักฐานยังไง")).summary, /600 ตัวอักษร/);
    assert.match(
      (await ask(root, "กฎการทำงานของเรามีอะไรบ้าง")).summary,
      /ความยินยอม/,
    );
    assert.match((await ask(root, "ขั้นตอนการทำงาน")).summary, /ส่งโอกาสธุรกิจ/);
    assert.match(
      (await ask(root, "หน้าที่ของ BD คืออะไร")).summary,
      /Business Development —/,
    );
    assert.match(
      (await ask(root, question, { view: "knowledge", id: "process" })).summary,
      /กลุ่มงาน/,
    );
    assert.match(
      (await ask(root, "C2T คืออะไร สร้างมาเพื่ออะไร")).summary,
      /เจ้าของธุรกิจ/,
    );
    const urgent = await ask(root, "สรุปหน้านี้", { view: "work", id: "0" });
    const queues = workItems(example, false);
    for (const row of queues.filter((i) => i.priority === 0).slice(0, 4))
      assert(urgent.summary.includes(row.label));
    for (const row of queues.filter((i) => i.priority !== 0))
      assert(
        !urgent.summary.includes(row.label + " " + row.count + " " + row.unit),
      );
    const waiting = example.people.filter(
      (p) => p.status === "approved" && !p.owner,
    );
    assert(waiting.length);
    const unassigned = await ask(root, "มีสมาชิกคนไหนยังไม่มี RM บ้าง");
    assert.deepEqual(
      unassigned.items.map((i) => i.id),
      waiting.slice(0, 5).map((p) => p.id),
    );
    assert(!(await ask(bd, "ใครยังไม่มี RM")).items.length);
    const assigned = await ask(rm, "ใครมอบหมายงานมาให้ฉัน");
    const mine = workAlerts(await rm.get()).filter((t) =>
      ["tasks", "team"].includes(t.to.view),
    );
    assert(mine.length);
    assert.deepEqual(
      assigned.items.map((i) => i.label),
      mine.slice(0, 5).map((i) => i.label),
    );
    // Change the next appointment on one synthetic deal only in the disposable test database.
    assert(basename(dir).startsWith("c2t-workspace-"));
    const db = new DatabaseSync(join(dir, ".local/office-review.db"));
    try {
      const deal = (await bd.get()).deals.find((t) => t.id === "c1-d1");
      assert(deal);
      const update = db.prepare(
        "UPDATE BusinessDeal SET nextAt=? WHERE id=? AND officeManaged=1",
      );
      const nextAt = db
        .prepare("SELECT nextAt FROM BusinessDeal WHERE id=?")
        .get(deal.id).nextAt;
      const late = Date.now() - 3 * 86400000;
      assert.equal(
        update.run(
          typeof nextAt === "number" ? late : new Date(late).toISOString(),
          deal.id,
        ).changes,
        1,
      );
      const deals = await ask(bd, "ดีลไหนค้างนาน");
      assert(
        deals.items.some(
          (i) =>
            i.id === deal.id &&
            i.label === deal.topic &&
            i.detail.includes("3 วัน"),
        ),
      );
      assert(
        deals.items.every((i) => i.view === "deals" && i.filter === "overdue"),
      );
      assert(
        !(await ask(await role("bd2"), "ดีลไหนค้างนาน")).items.some(
          (i) => i.id === deal.id,
        ),
      );
      assert(
        (await ask(root, "ดีลไหนเกินนัด")).items.some((i) => i.id === deal.id),
      );
      assert(
        workAlerts(await bd.get()).some(
          (a) => a.to.id === deal.id && a.label.includes("3 วัน"),
        ),
      );
      update.run(null, deal.id);
      assert(
        (await ask(bd, "ดีลไหนยังไม่ได้นัด")).items.some(
          (i) => i.id === deal.id && i.filter === "business-missing",
        ),
      );
      assert(
        !(await ask(bd, "ดีลไหนค้างนาน")).items.some((i) => i.id === deal.id),
      );
      update.run(nextAt, deal.id);
    } finally {
      db.close();
    }
    assert(
      !(await ask(await role("partner"), "ทิศทางของทีม")).summary.includes(
        example.knowledge.sections.direction,
      ),
    );
    console.log(
      "PASS · Home vs. C2T AI, shared queues, 11 grants, role duties, unassigned members, assignment and deal notices. Gemini selected without forwarding.",
    );
    const browser = await chromium.launch({
      channel: process.env.C2T_CHROME || "chrome",
    });
    const errors = [];
    const open = async (as, view, width = 1366, height = 820) => {
      const context = await browser.newContext({
        viewport: { width, height },
        locale: "th-TH",
        timezoneId: "Asia/Bangkok",
        reducedMotion: "reduce",
      });
      const p = await context.newPage();
      p.setDefaultTimeout(18000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(address + "?as=" + as + "&cohort=c1&view=" + view);
      await p.locator(".office-main").waitFor();
      return p;
    };
    const btn = (p, name) =>
      p.getByRole("button", { name, exact: typeof name === "string" });
    const tab = (p, name) => p.getByRole("tab", { name, exact: true });
    const shot = async (p, file) => {
      await p.evaluate(() => document.fonts.ready);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        file,
      );
      await p.screenshot({
        path: shots + file + ".png",
        animations: "disabled",
      });
    };
    let p;
    try {
      p = await open("root", "work");
      const bell = (page) => btn(page, /แจ้งเตือนของฉัน/);
      await bell(p).waitFor();
      await shot(p, "root");
      await btn(p, "C2T AI").click();
      const panel = p.locator(".helper-panel");
      const picker = panel.getByRole("combobox", { name: "โมเดลสำหรับคำถาม" });
      await picker.click();
      await p.getByRole("option", { name: /Gemini Helium/ }).click();
      const prompt = panel.getByLabel("ถามผู้ช่วย", { exact: true });
      await prompt.fill(question);
      await prompt.press("Enter");
      await panel
        .locator(".ask-answer")
        .filter({ hasText: "กลุ่มงาน" })
        .waitFor();
      assert.equal(
        await panel.locator(".helper-row,.helper-notice").count(),
        0,
      );
      await shot(p, "progress");
      await btn(p, "ปิดผู้ช่วย").click();
      await btn(p.locator("nav"), "แนวทางทีม").click();
      const editable = (page) =>
        page.locator('.knowledge-article [contenteditable="true"]');
      const readOnly = async (page) => {
        assert.equal(await editable(page).count(), 0);
        assert.equal(await btn(page, "แก้ไขแนวทาง").count(), 0);
        assert.equal(await btn(page, "ตรวจฉบับก่อนเผยแพร่").count(), 0);
      };
      const replaceText = async (page, value) => {
        await editable(page).click();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.insertText(value);
      };
      const field = editable(p);
      const lines = field.locator("p");
      const preview = btn(p, "ตรวจฉบับก่อนเผยแพร่");
      const review = p.getByRole("heading", {
        name: "ตรวจแนวทางก่อนเผยแพร่",
        exact: true,
      });
      await field.waitFor();
      assert.equal(await btn(p, "แก้ไขแนวทาง").count(), 0);
      await shot(p, "knowledge");
      await tab(p, "ขั้นตอนการทำงาน").click();
      await field.waitFor();
      await shot(p, "process");
      await tab(p, "ทิศทางและเป้าหมาย").click();

      // A direct click in paragraph two must place the caret at the clicked text,
      // without redirecting to a separate field or the start of the document.
      const original = example.knowledge.sections.direction.split("\n");
      const secondParagraph = lines.nth(1);
      await secondParagraph.click({ position: { x: 92, y: 14 } });
      assert.equal(await p.getByRole("dialog").count(), 0);
      const offset = await secondParagraph.evaluate((paragraph) => {
        const selection = window.getSelection();
        if (
          !selection?.isCollapsed ||
          !paragraph.contains(selection.anchorNode)
        )
          return -1;
        const prefix = document.createRange();
        prefix.selectNodeContents(paragraph);
        prefix.setEnd(selection.anchorNode, selection.anchorOffset);
        return prefix.toString().length;
      });
      assert(offset > 0 && offset < original[1].length);
      await p.keyboard.insertText("ทดสอบ");
      assert.deepEqual(await lines.allTextContents(), [
        original[0],
        original[1].slice(0, offset) + "ทดสอบ" + original[1].slice(offset),
      ]);
      await p.keyboard.press("ControlOrMeta+z");
      assert.deepEqual(await lines.allTextContents(), original);

      await secondParagraph.hover();
      await btn(p, "จัดการย่อหน้า").click();
      await p.getByRole("menuitem", { name: "เลื่อนขึ้น", exact: true }).click();
      assert.deepEqual(await lines.allTextContents(), [
        original[1],
        original[0],
      ]);
      await btn(p, "เลิกทำ").click();
      assert.deepEqual(await lines.allTextContents(), original);

      const newText = "ให้สมาชิกทุกคนมีผู้ดูแลและรู้ผลหลังส่งต่อ QA-STAFF-PRIVATE";
      const secondLine = "ข้อความร่างที่ยังไม่ได้ประกาศ";
      await replaceText(p, newText);
      await p.keyboard.press("Enter");
      await p.keyboard.insertText(secondLine);
      assert.deepEqual(await lines.allTextContents(), [newText, secondLine]);
      await shot(p, "knowledge-edit");
      await tab(p, "กติกาการทำงาน").click();
      await tab(p, "ทิศทางและเป้าหมาย").click();
      await lines.nth(1).waitFor();
      assert.deepEqual(await lines.allTextContents(), [newText, secondLine]);
      await p.reload();
      await lines.nth(1).waitFor();
      assert.deepEqual(await lines.allTextContents(), [newText, secondLine]);
      assert.deepEqual((await rm.get()).knowledge, example.knowledge);
      assert(!(await ask(rm, "ทิศทางทีมคืออะไร")).summary.includes(newText));
      await replaceText(p, newText);
      await preview.click();
      await review.waitFor();
      assert.equal(await p.getByRole("dialog").count(), 0);
      await p.getByText(newText, { exact: true }).waitFor();
      await shot(p, "knowledge-review");
      await btn(p, "กลับไปแก้").click();
      await field.waitFor();
      assert.deepEqual(await lines.allTextContents(), [newText]);
      assert.equal((await rm.get()).knowledge.revision, 0);
      await preview.click();
      await btn(p, "เผยแพร่ให้ทุกทีม").click();
      await review.waitFor({ state: "hidden" });
      await field.waitFor();
      const published = (await rm.get()).knowledge;
      assert.equal(published.revision, 1);
      assert.deepEqual(published.sections, {
        ...example.knowledge.sections,
        direction: newText,
      });
      assert((await ask(rm, "ทิศทางทีมคืออะไร")).summary.includes(newText));
      const protectedQuote = await ask(rm, newText);
      assert(!protectedQuote.model);
      await p.setViewportSize({ width: 320, height: 640 });
      await p
        .locator("[data-sonner-toast]")
        .first()
        .waitFor({ state: "hidden" });
      await shot(p, "root-phone");
      const mobileDraft = "ข้อความที่ยังไม่ได้ยืนยัน";
      await replaceText(p, mobileDraft);
      await p.keyboard.press("Escape");
      assert(
        await field.evaluate((el) => !el.contains(document.activeElement)),
      );
      assert.equal(await p.getByRole("dialog").count(), 0);
      assert.deepEqual(await lines.allTextContents(), [mobileDraft]);
      await shot(p, "edit-phone");
      const discard = p.getByRole("dialog");
      await btn(p, "ทิ้งร่าง").click();
      await btn(discard, "แก้ไขต่อ").click();
      await discard.waitFor({ state: "hidden" });
      assert.deepEqual(await lines.allTextContents(), [mobileDraft]);
      await btn(p, "ทิ้งร่าง").click();
      await btn(discard, "ทิ้งการแก้ไข").click();
      await discard.waitFor({ state: "hidden" });
      assert.deepEqual(await lines.allTextContents(), [newText]);
      await p.reload();
      await field.waitFor();
      assert.deepEqual(await lines.allTextContents(), [newText]);
      assert.deepEqual((await rm.get()).knowledge, published);
      await p.context().close();
      p = await open("rm", "work", 390, 844);
      await bell(p).waitFor();
      await shot(p, "rm");
      await bell(p).click();
      await p.locator(".work-alert").first().waitFor();
      await shot(p, "alerts");
      await p
        .locator(".work-alert")
        .filter({ hasText: "แนวทางทีมฉบับที่ 1" })
        .click();
      await tab(p, "ทิศทางและเป้าหมาย").click();
      await p.getByText(newText, { exact: true }).waitFor();
      await readOnly(p);
      await p.setViewportSize({ width: 320, height: 640 });
      await shot(p, "knowledge-phone");
      await btn(p, "C2T AI").click();
      await p.locator(".ask-local").waitFor();
      assert.equal(await p.locator(".ask-model").count(), 0);
      const local = p
        .locator(".helper-panel")
        .getByLabel("ถามผู้ช่วย", { exact: true });
      await local.fill("สรุปหัวข้อนี้");
      await local.press("Enter");
      await p.locator(".ask-answer").filter({ hasText: newText }).waitFor();
      await p.context().close();
      p = await open("bd", "work", 390, 844);
      await bell(p).waitFor();
      await shot(p, "bd");
      const second = await p.context().newPage();
      await second.goto(address + "?as=bd&cohort=c1&view=work");
      await bell(second).waitFor();
      await bell(p).click();
      await btn(p, "อ่านทั้งหมด").click();
      await btn(second, /แจ้งเตือนของฉัน · ยังไม่ได้อ่าน 0 รายการ/).waitFor();
      await second.close();
      await btn(p, "ปิดแจ้งเตือน").click();
      await p.reload();
      await btn(p, /แจ้งเตือนของฉัน · ยังไม่ได้อ่าน 0 รายการ/).waitFor();
      await p.context().close();
      p = await open("manager", "knowledge&tab=roles", 973, 760);
      await p.locator(".chapter-row[data-current]").waitFor();
      await readOnly(p);
      await shot(p, "roles");
      await p.context().close();

      // A newer publication must block stale edits but leave the author's copy available.
      p = await open("root", "knowledge&tab=direction");
      await replaceText(p, mobileDraft);
      const latest = { ...published.sections, direction: "ฉบับล่าสุดจากอีกหน้าต่าง" };
      await root.cmd("knowledge.publish", {
        revision: published.revision,
        sections: latest,
      });
      await p.reload();
      await p
        .getByText(/มีฉบับใหม่/)
        .first()
        .waitFor();
      await editable(p).waitFor();
      assert.deepEqual(await editable(p).locator("p").allTextContents(), [
        mobileDraft,
      ]);
      assert(await btn(p, "ตรวจฉบับก่อนเผยแพร่").isDisabled());
      assert.deepEqual((await rm.get()).knowledge.sections, latest);
      await shot(p, "knowledge-conflict");
      assert.deepEqual(errors, []);
      console.log(
        "PASS · inline paragraphs, undo, reload, review, mobile discard, stale draft, staff alerts and read-only access",
      );
    } catch (e) {
      if (p && !p.isClosed()) {
        await p.screenshot({ path: shots + "failure.png" }).catch(() => {});
        console.error(
          p.url(),
          (await p.locator("body").innerText()).slice(-650),
        );
      }
      throw e;
    } finally {
      await browser.close();
    }
  },
  true,
  { mockRouter: true },
);
