import { strict as assert } from "node:assert";
import { chromium } from "playwright";
import { sandbox, address } from "./sandbox.mjs";

await sandbox(
  async (role) => {
    const member = await role("c1-e1");
    const root = await role("root");
    const browser = await chromium.launch({
      channel: process.env.C2T_CHROME || "chrome",
    });
    const page = await browser.newPage({
      viewport: { width: 1340, height: 850 },
      reducedMotion: "reduce",
    });
    const issues = [];
    page.on("pageerror", (e) => issues.push(String(e)));
    page.setDefaultTimeout(7000);
    const button = (name) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    const click = (name) => button(name).click();
    const panel = page.locator(".helper-panel");
    const shot = (s) =>
      page.screenshot({ path: ".local/qa/assistant/" + s + ".png" });
    const ask = async (q) => {
      await page.getByLabel("ถามผู้ช่วย").fill(q);
      await click("ถาม");
    };
    const show = async () => {
      await click("Ask AI");
      await panel.locator(".helper-option").first().waitFor();
      assert((await panel.locator(".helper-option").count()) <= 2);
    };
    try {
      await page.goto(address + "?as=root&cohort=c1&view=schedule");
      await show();
      await ask(
        "สร้างกิจกรรม “QA Dinner” วันที่ 2031-01-15 18:00-20:00 ที่ River Room",
      );
      await button("บันทึกร่าง").waitFor();
      assert.equal(
        await panel.getByLabel("ชื่อกิจกรรม").inputValue(),
        "QA Dinner",
      );
      const footer = await button("บันทึกร่าง").boundingBox();
      assert(footer && footer.y + footer.height <= page.viewportSize().height);
      await shot("draft-event");
      await panel.getByRole("combobox", { name: "ประเภท" }).click();
      await page.getByRole("option", { name: "Networking" }).click();
      await ask("เปลี่ยนสถานที่เป็น River Room A");
      await page.waitForFunction(
        () => document.querySelector(".helper-ask textarea")?.value === "",
      );
      assert.equal(
        await panel.getByLabel("สถานที่และห้อง").inputValue(),
        "River Room A",
      );
      await ask("เลื่อนเวลาเป็น 18:30–20:30");
      await page.waitForFunction(
        () => document.querySelector(".helper-ask textarea")?.value === "",
      );
      await ask("ตรวจร่าง");
      const preview = panel.locator(".ask-event");
      await preview.getByText("River Room A").waitFor();
      await preview.getByText("Networking").waitFor();
      await preview.getByText(/18:30.*20:30/).waitFor();
      await shot("draft-event-review");
      await click("แก้ไขร่าง");
      await button("บันทึกร่าง").waitFor();
      await ask("เผยแพร่");
      await button("บันทึกร่างเพื่อตรวจผู้รับ").waitFor();
      assert(
        !(await root.get()).assistantDrafts.some(
          (d) => d.title === "QA Dinner",
        ),
      );
      await click("บันทึกร่างเพื่อตรวจผู้รับ");
      await button("ตรวจรายชื่อเพื่อเผยแพร่").first().waitFor();
      const event = (await root.get()).assistantDrafts.find(
        (e) => e.title === "QA Dinner",
      ).event;
      const visible = async () =>
        (await member.get()).meetings.find((m) => m.id === event);
      assert.equal(await visible(), undefined);
      await page.reload();
      await show();
      await click(/ร่างรอตรวจ/);
      await click("แก้ไขร่าง");
      await panel.getByLabel("สถานที่และห้อง").fill("River Room 2");
      await click("บันทึกร่าง");
      await panel.getByText(/River Room 2/).waitFor();
      await shot("draft-list");
      await click("กลับไปถาม");
      await ask("แก้ร่างกิจกรรม QA Dinner เปลี่ยนสถานที่เป็น River Room 3");
      await button("บันทึกร่าง").waitFor();
      assert.equal(
        await panel.getByLabel("สถานที่และห้อง").inputValue(),
        "River Room 3",
      );
      assert.equal(
        (await root.get()).assistantDrafts.find((e) => e.event === event).venue,
        "River Room 2",
      );
      await click("บันทึกร่าง");
      await panel.getByText(/River Room 3/).waitFor();
      await click("กลับไปถาม");
      await ask("เผยแพร่ร่างกิจกรรม QA Dinner");
      await panel.getByText("ต้องให้เจ้าหน้าที่อนุมัติ").waitFor();
      await panel
        .locator(".helper-row")
        .filter({ hasText: "QA Dinner" })
        .click();
      await click(/ตรวจและส่ง [1-9]/);
      await button(/อนุมัติและเผยแพร่ให้/).waitFor();
      assert.equal(await visible(), undefined);
      await shot("draft-approval");
      await click(/อนุมัติและเผยแพร่ให้/);
      await page.waitForURL(/view=invitations/);
      assert.equal((await visible()).venue, "River Room 3");
      console.log(
        "PASS · AI event edited, restored, hidden until approval and published to member",
      );
      await page.setViewportSize({ width: 375, height: 812 });
      await show();
      await ask("สร้างรอบเช็กชื่อสำหรับกิจกรรม QA Dinner");
      await button("บันทึกร่าง").waitFor();
      await shot("draft-roll-phone");
      await click("บันทึกร่าง");
      await click("ตรวจรายชื่อเพื่อเปิดรอบ");
      await click("ตรวจร่างเช็กชื่อ");
      await button("อนุมัติและเปิดรอบ").waitFor();
      assert.equal((await visible()).checkin, "waiting");
      await shot("draft-roll-approve-phone");
      await click("อนุมัติและเปิดรอบ");
      await button("ปิดรอบ").first().waitFor();
      assert.equal((await visible()).checkin, "open");
      console.log(
        "PASS · mobile roll saved, reviewed, opened only after confirming",
      );
      await show();
      await ask("ลบกิจกรรม QA Dinner");
      await panel.getByText("AI ลบข้อมูลไม่ได้").waitFor();
      await panel
        .locator(".helper-row")
        .filter({ hasText: "QA Dinner" })
        .click();
      await page.waitForURL(/view=schedule/);
      assert.equal(new URL(page.url()).searchParams.get("id"), event);
      assert.equal((await visible()).checkin, "open");
      assert.deepEqual(issues, []);
      console.log(
        "PASS · delete request navigates to the authorized record without changing it",
      );
    } catch (e) {
      console.log((await page.locator("body").innerText()).slice(-600), issues);
      await shot("draft-failure");
      throw e;
    } finally {
      await browser.close();
    }
  },
  true,
  { mockRouter: true },
);
