import assert from "node:assert/strict";
import { address } from "./sandbox.mjs";

// Exercise the real dropdown and API. The disposable server replaces only
// the last hop to OpenRouter. Choosing a model must never submit a prompt.
export async function checkPicker(browser, models) {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 820 },
    reducedMotion: "reduce",
    timezoneId: "Asia/Bangkok",
  });
  page.setDefaultTimeout(15000);
  const askUrl = address + "?as=root&cohort=c1&view=report";
  const panel = page.locator(".helper-panel");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const picker = panel.getByRole("combobox", { name: "โมเดลสำหรับคำถาม" });
  const prompt = panel.getByLabel("ถามผู้ช่วย", { exact: true });
  const list = page.getByRole("listbox", { name: "โมเดลสำหรับคำถาม" });
  const options = list.getByRole("option");
  const errors = [],
    calls = [],
    writes = [];
  const labels = ["Haiku 5.5", "GPT-6 Luna", "Gemini Helium", "ค้นในระบบ"];
  const fullNames = ["Claude Haiku 5.5", ...labels.slice(1)];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    if (r.url().includes("/actions/")) writes.push(r.url());
    if (r.method() !== "POST" || !r.url().endsWith("/mcp")) return;
    const params = r.postDataJSON()?.params;
    if (params?.name === "ask_workspace") calls.push(params.arguments);
  });
  const open = async () => {
    await button("C2T AI").click();
    await picker.waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const choose = async (i) => {
    const old = await prompt.inputValue();
    const count = calls.length;
    await picker.click();
    await options.filter({ hasText: labels[i] }).click();
    await list.waitFor({ state: "hidden" });
    assert.equal(await picker.inputValue(), labels[i]);
    assert.equal(await prompt.inputValue(), old);
    assert.equal(calls.length, count);
  };
  const shot = (name) =>
    page.screenshot({
      path: ".local/qa/assistant/" + name + ".png",
      animations: "disabled",
    });
  try {
    await page.goto(askUrl);
    await open();
    await prompt.fill("ช่วยสรุปงานที่ต้องทำก่อนวันนี้");
    const screens = [
      [1366, 820],
      [973, 760],
      [521, 720],
      [390, 844],
      [375, 812],
      [320, 640],
      [568, 320],
    ];
    for (const [width, height] of screens) {
      await page.setViewportSize({ width, height });
      await picker.click();
      await list.waitFor();
      await page.waitForFunction(
        () =>
          document.querySelector('[role="listbox"]')?.getBoundingClientRect()
            .width > 100,
      );
      const rect = await list.boundingBox();
      assert(
        rect &&
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.width <= width + 0.5 &&
          rect.y + rect.height <= height + 0.5,
        JSON.stringify({ width, height, rect }),
      );
      assert.equal(await options.count(), 4);
      assert.equal(
        await options
          .filter({ hasText: labels[0] })
          .getAttribute("aria-selected"),
        "true",
      );
      assert(
        await picker.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Model name clipped at " + width,
      );
      assert(
        await panel
          .locator(".helper-heading")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Header clipped at " + width,
      );
      assert(
        await options.evaluateAll((os) =>
          os.every(
            (o) => o.clientHeight >= 44 && o.scrollWidth <= o.clientWidth + 1,
          ),
        ),
        "Touch target or width at " + width,
      );
      await shot("models-" + width);
      await picker.press("Escape");
      await list.waitFor({ state: "hidden" });
      assert(await picker.evaluate((el) => el === document.activeElement));
      assert.equal(await prompt.inputValue(), "ช่วยสรุปงานที่ต้องทำก่อนวันนี้");
    }
    await page.setViewportSize({ width: 1366, height: 820 });
    await button("ปิดผู้ช่วย").click();
    await panel.waitFor({ state: "hidden" });
    await button("เปลี่ยนเป็นโหมดกลางคืน").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await open();
    await picker.click();
    await list.waitFor();
    await shot("models-dark");
    await picker.press("Escape");
    await list.waitFor({ state: "hidden" });
    for (const index of [1, 2, 0, 3]) {
      const query = "ภาระงานของทีม";
      await prompt.fill(query);
      await choose(index);
      assert(
        await picker.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      const n = calls.length;
      await prompt.press("Enter");
      await page.waitForFunction(
        () =>
          document.querySelector(".helper-ask textarea")?.value === "" &&
          !document.querySelector(".ask-pending"),
      );
      assert.equal(calls.length, n + 1);
      assert.equal(calls[n].question, query);
      assert.equal(calls[n].model, models[index]);
      const answer = panel.locator(".ask-answer");
      if (index === 3) {
        assert(!Object.hasOwn(calls[n], "model"));
        await answer.locator(".ask-counts").waitFor();
        assert.equal(await answer.locator(".ask-source").count(), 0);
      } else {
        await answer
          .getByText("ทดสอบ · " + models[index], { exact: false })
          .waitFor();
        await answer
          .getByText("ตอบโดย " + fullNames[index], { exact: true })
          .waitFor();
      }
    }
    assert.deepEqual(
      await panel.locator(".ask-earlier .ask-source").allTextContents(),
      [1, 2, 0].map((i) => "ตอบโดย " + fullNames[i]),
    );
    await page.reload();
    await open();
    assert.equal(await picker.inputValue(), labels[3]);
    await choose(1);
    await page.reload();
    await open();
    assert.equal(await picker.inputValue(), labels[1]);
    await page.goto(address + "?as=bd&cohort=c1&view=deals&id=c1-d1");
    await open();
    assert.equal(await picker.inputValue(), labels[0]);
    await page.goto(askUrl);
    await open();
    assert.equal(await picker.inputValue(), labels[1]);
    await page.evaluate(() => {
      const k = Object.keys(sessionStorage).find(
        (k) =>
          k.startsWith("c2t.ask.model.") &&
          sessionStorage.getItem(k) === "openai/gpt-6-luna",
      );
      if (!k) throw Error("Missing scoped choice");
      sessionStorage.setItem(k, "retired/test-model");
    });
    await page.reload();
    await open();
    assert.equal(await picker.inputValue(), labels[3]);
    assert.equal(calls.length, 4);
    await page.setViewportSize({ width: 1366, height: 820 });
    // The discovery shortcut must use the same model path as a typed turn.
    assert.equal(
      await panel.locator(".helper-heading [role=combobox]").count(),
      0,
    );
    assert.equal(await panel.locator(".helper-ask [role=combobox]").count(), 1);
    await choose(1);
    await button("ทำอะไรได้บ้าง").click();
    const answer = panel.locator(".ask-answer");
    await answer.getByText(/ผมช่วยสรุปภาระงานของทีม/).waitFor();
    assert.equal(calls.at(-1).model, models[1]);
    assert.equal(calls.at(-1).question, "ทำอะไรได้บ้าง");
    assert.equal(await answer.getByRole("button").count(), 0);
    await shot("capabilities");
    await prompt.fill("chat");
    await prompt.press("Enter");
    await answer.getByText(/อยากคุยเรื่องอะไร/).waitFor();
    assert.equal(await answer.getByRole("button").count(), 0);
    await button("ขยายเต็มจอ").click();
    await panel.locator(".ai-history .ai-thread").first().waitFor();
    await shot("drawer-sidebar");
    await button("ซ่อนแถบแชต").click();
    await panel.locator(".ai-history").waitFor({ state: "hidden" });
    await button("ประวัติแชต").click();
    await panel.locator(".ai-history .ai-thread").first().waitFor();
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log(
      "PASS · 7 viewport sizes plus dark mode, 4 model options, capability and chat conversations, sidebar, matching payloads and response labels, reload, grant isolation, retired model fallback and no writes",
    );
  } catch (err) {
    await shot("models-failed").catch(() => {});
    throw err;
  } finally {
    await page.close();
  }
}
