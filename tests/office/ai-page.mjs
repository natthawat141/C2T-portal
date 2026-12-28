import assert from "node:assert/strict";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

await sandbox(
  async (role) => {
    const browser = await chromium.launch({
      channel: process.env.C2T_CHROME || "chrome",
    });
    const root = await role("root");
    const page = await browser.newPage({
      viewport: { width: 1366, height: 820 },
      locale: "th-TH",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const nav = (view) => page.locator('[data-tour-nav="' + view + '"]');
    const ai = page.locator(".ai-page");
    const model = ai.getByRole("combobox", { name: "โมเดลสำหรับคำถาม" });
    const models = page.getByRole("listbox", { name: "โมเดลสำหรับคำถาม" });
    const box = page.getByRole("textbox", { name: "ถามผู้ช่วย" });
    const id = () => new URL(page.url()).searchParams.get("id");
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name,
      );
      await page.screenshot({
        path: ".local/qa/ai-page/" + name + ".png",
        animations: "disabled",
      });
    };
    const send = async (text) => {
      await box.fill(text);
      await box.press("Enter");
      await page
        .locator(".ask-current .ask-question")
        .filter({ hasText: text })
        .waitFor();
      await page.locator(".ask-pending").waitFor({ state: "hidden" });
    };
    const checkModelHover = async (name) => {
      const choice = await model.inputValue();
      const options = models.getByRole("option");
      const checked = models.locator("[data-checked]");
      const highlighted = models.locator("[data-combobox-selected]");
      const fills = () =>
        options.evaluateAll((rows) =>
          rows.map((row) => getComputedStyle(row).backgroundColor),
        );
      await model.click();
      await options.nth(2).hover();
      const [first, second, hovered, last] = await fills();
      assert.equal(first, second);
      assert.equal(first, last);
      assert.notEqual(first, hovered);
      assert.equal(await checked.innerText(), choice);
      await shot(name);
      // Keep the pointer still. Only the keyboard target should light up.
      await model.press("ArrowDown");
      await highlighted.waitFor();
      assert.equal(
        await highlighted.getAttribute("id"),
        await model.getAttribute("aria-activedescendant"),
      );
      assert.equal(
        (await fills()).filter((color) => color !== first).length,
        1,
      );
      await options.nth(1).hover();
      assert.equal(await highlighted.count(), 0);
      assert.deepEqual(await fills(), [first, hovered, first, first]);
      assert.equal(await checked.innerText(), choice);
      await model.press("Escape");
      await models.waitFor({ state: "hidden" });
      assert.equal(await model.inputValue(), choice);
      assert(
        await model.evaluate(
          (el) =>
            el === document.activeElement &&
            getComputedStyle(el).outlineStyle !== "none",
        ),
      );
    };
    try {
      // At the mobile breakpoint both drawers leave part of the page visible.
      await page.setViewportSize({ width: 880, height: 820 });
      await page.goto(address + "?as=root&cohort=c1&view=work");
      const menuButton = button("เปิดเมนู");
      await menuButton.waitFor();
      const trigger = await menuButton.boundingBox();
      assert(trigger && trigger.x < 48);
      await menuButton.click();
      const menu = page.getByRole("dialog", { name: "เมนู", exact: true });
      await button("ปิดเมนู").click({ trial: true });
      const left = await menu.boundingBox();
      assert(left && Math.abs(left.x) < 1 && left.width < 880);
      await shot("workspace-menu-left");
      await button("ปิดเมนู").click();
      await menu.waitFor({ state: "hidden" });
      await button("C2T AI").click();
      await button("ปิดผู้ช่วย").click({ trial: true });
      const right = await page.locator(".helper-panel").boundingBox();
      assert(right && right.x > 0 && Math.abs(right.x + right.width - 880) < 1);
      await shot("quick-ai-right");
      await page.getByRole("combobox", { name: "โมเดลสำหรับคำถาม" }).click();
      await page.getByRole("option", { name: /ค้นในระบบ/ }).click();
      const question = "ตอนนี้งานเราไปถึงไหนแล้ว";
      await send(question);
      await page.locator(".helper-panel .ask-answer").waitFor();
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 1366, height: 820 });
      await nav("ai").click();
      await ai.locator(".ask-intro").waitFor();
      assert.equal(await button("C2T AI").count(), 0);
      const history = page.locator(".ai-thread");
      const previous = history.filter({ hasText: question });
      await previous.waitFor();
      await shot("welcome");
      await ai.getByRole("combobox", { name: "โมเดลสำหรับคำถาม" }).click();
      await page.getByRole("option", { name: /Gemini Helium/ }).waitFor();
      await shot("models");
      await page.keyboard.press("Escape");
      await button("งานวันนี้").click();
      await ai.locator(".ask-answer").waitFor();
      await history.filter({ hasText: "วันนี้มีงานอะไรบ้าง" }).waitFor();
      const first = id();
      assert(first);
      await box.fill("รอถามต่อ");
      await previous.click();
      await ai.locator(".ask-earlier").filter({ hasText: question }).waitFor();
      assert.equal(await box.inputValue(), "");
      const original = id();
      assert(original && original !== first);
      await send("หน้าที่ของฉันคืออะไร");
      await ai
        .locator(".ask-answer")
        .filter({ hasText: "Root Admin" })
        .waitFor();
      assert.equal(id(), original);
      await history.filter({ hasText: question }).waitFor();
      assert.equal(await history.count(), 2);
      await shot("continued");
      await checkModelHover("hover-models");
      const next = history.filter({ hasText: "วันนี้มีงานอะไรบ้าง" });
      await next.hover();
      assert.equal(await previous.getAttribute("aria-current"), "page");
      assert.equal(await next.getAttribute("aria-current"), null);
      assert.equal(id(), original);
      await shot("hover-history");
      // A failed switch must not restore an out-of-date transcript or leave
      // the next prompt detached from the selected conversation.
      await page.route(
        (url) =>
          url.pathname.endsWith("/assistant/history") &&
          url.searchParams.get("thread") === first,
        (route) => route.fulfill({ status: 503, json: {} }),
        { times: 1 },
      );
      await history.filter({ hasText: "วันนี้มีงานอะไรบ้าง" }).click();
      await ai.locator(".ai-conversation [role=alert]").waitFor();
      await previous.click();
      await ai.locator(".ask-earlier").nth(1).waitFor();
      assert.equal(id(), original);
      await page.reload();
      await ai.locator(".ask-earlier").nth(1).waitFor();
      assert.equal(id(), original);
      const search = page.getByLabel("ค้นหาชื่อแชต");
      await search.fill("วันนี้มีงาน");
      assert.equal(await history.count(), 1);
      await history.click();
      await ai.locator(".ask-earlier").waitFor();
      assert.equal(id(), first);
      await box.fill("รอถามต่อ");
      await button("ล้างคำค้น").click();
      await previous.click();
      await ai.locator(".ask-earlier").nth(1).waitFor();
      await history.filter({ hasText: "วันนี้มีงานอะไรบ้าง" }).click();
      await ai.locator(".ask-earlier").waitFor();
      assert.equal(await box.inputValue(), "รอถามต่อ");
      await button("แชตใหม่").click();
      await ai.locator(".ask-intro").waitFor();
      assert.equal(id(), null);
      assert.equal(await box.inputValue(), "");
      await button("เปลี่ยนเป็นโหมดกลางคืน").click();
      await button("เปลี่ยนเป็นโหมดกลางวัน").waitFor();
      await checkModelHover("hover-models-dark");
      const before = (await root.get()).meetings.length;
      await send(
        "สร้างกิจกรรม “QA Dinner” วันที่ 2031-01-15 18:00-20:00 ที่ River Room",
      );
      await button("บันทึกร่าง").waitFor();
      assert.equal(await page.getByLabel("ชื่อกิจกรรม").inputValue(), "QA Dinner");
      assert(await button("แชตใหม่").isDisabled());
      assert.equal((await root.get()).meetings.length, before);
      await shot("draft-dark");
      await page.reload();
      await ai.locator(".ask-earlier").waitFor();
      assert.equal(await button("บันทึกร่าง").count(), 0);
      await page.setViewportSize({ width: 390, height: 844 });
      await button("ประวัติแชต").click();
      await page.getByRole("dialog").locator(".ai-thread").nth(2).waitFor();
      await shot("phone-history");
      await previous.click();
      await ai.locator(".ask-earlier").nth(1).waitFor();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await shot("phone-chat");
      await button("แชตใหม่").click();
      await ai.locator(".ask-intro").waitFor();
      await shot("phone-new");
      await page.setViewportSize({ width: 320, height: 730 });
      await model.click();
      const gemini = page.getByRole("option", { name: /Gemini Helium/ });
      await gemini.waitFor();
      const option = await gemini.boundingBox();
      assert(option && option.x >= 0 && option.x + option.width <= 320);
      await shot("phone-models");
      await gemini.click();
      assert.equal(await model.inputValue(), "Gemini Helium");
      assert.equal(
        await model.evaluate((el) => getComputedStyle(el).outlineStyle),
        "none",
      );
      assert.equal(await box.inputValue(), "");

      const other = await browser.newPage();
      other.setDefaultTimeout(12000);
      await other.goto(
        address + "?as=bd&cohort=c1&view=ai&id=" + encodeURIComponent(original),
      );
      await other.locator(".ai-conversation [role=alert]").waitFor();
      assert(!(await other.locator(".ai-page").innerText()).includes(question));
      await other
        .locator(".ai-history")
        .getByRole("button", { name: "แชตใหม่" })
        .click();
      await other.locator(".ask-intro").waitFor();
      assert.deepEqual(errors, []);
      console.log(
        "PASS · AI page navigation, shared history, search, resume, unsent text, reload, model menu, draft review, mobile, role isolation",
      );
    } catch (error) {
      await shot("failure").catch(() => {});
      console.log(
        page.url(),
        (await page.locator(".office-main").innerText()).slice(-750),
      );
      throw error;
    } finally {
      await browser.close();
    }
  },
  true,
  { mockRouter: true },
);
