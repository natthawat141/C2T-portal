import assert from "node:assert/strict";
import { chromium } from "playwright";
import { sandbox, address, memberAddress } from "./sandbox.mjs";

const actors = [
  "root",
  "rm",
  "lead",
  "manager",
  "service",
  "programme",
  "director",
  "judge",
  "bd",
  "partner",
  "exec",
  "tech",
  "c1-e1",
  "inbox",
];
export async function follow(page) {
  const box = page.locator(".tutor-box");
  await page.locator(".tutor-start").click();
  for (let i = 0; i < 18; i++) {
    await box.waitFor();
    const ring = page.locator(".tutor-ring");
    await ring.waitFor({ timeout: 4000 });
    await (
      await ring.elementHandle()
    ).waitForElementState("stable", { timeout: 4000 });
    const [target, panel] = await Promise.all([
      ring.boundingBox(),
      box.boundingBox(),
    ]);
    const dimensions = page.viewportSize();
    assert(
      panel.x >= 0 &&
        panel.y >= 0 &&
        panel.x + panel.width <= dimensions.width + 1 &&
        panel.y + panel.height <= dimensions.height + 1,
      "hint stays in view",
    );
    const heading = await box.locator(".tutor-heading").count();
    const next = box.locator(".tutor-main");
    const before = await box.innerText();
    if (await next.count()) {
      if (!heading) {
        await next.click();
        await box.waitFor({ state: "hidden" });
        return i;
      }
      await next.click();
    } else {
      const x = target.x + target.width / 2,
        y = target.y + target.height / 2;
      assert(
        x < panel.x ||
          x > panel.x + panel.width ||
          y < panel.y ||
          y > panel.y + panel.height,
        "hint blocks the action",
      );
      await page.mouse.click(x, y);
    }
    await page.waitForFunction(
      (text) => document.querySelector(".tutor-box")?.innerText !== text,
      before,
      { timeout: 3500 },
    );
  }
  throw new Error("Tutorial did not finish");
}

await sandbox(async (role) => {
  const admin = await role("root");
  const endpoint = admin.path + "/guide/office";
  const mark = { topic: "page-work", step: 2, state: "active" };
  const saved = await admin.client.post(endpoint, {
    headers: admin.headers,
    data: mark,
  });
  assert.equal(saved.status(), 201);
  const forged = await admin.client.post(endpoint, {
    headers: admin.headers,
    data: { ...mark, actor: "rm" },
  });
  assert.equal(forged.status(), 422);
  const get = async (actor) =>
    (
      await actor.client.get(actor.path + "/guide/office", {
        headers: actor.headers,
      })
    ).json();
  const other = await role("rm");
  assert.deepEqual((await get(other)).rows, []);
  assert.deepEqual((await get(await role("root", "c2"))).rows, []);
  assert.deepEqual((await get(await role("root"))).rows, [
    { ...mark, completed: false },
  ]);
  assert.equal(
    (
      await other.client.get(other.path + "/guide-summary", {
        headers: other.headers,
      })
    ).status(),
    403,
  );
  assert.equal(
    (
      await admin.client.get(admin.path + "/guide/inbox", {
        headers: admin.headers,
      })
    ).status(),
    403,
  );
  console.log(
    "OK · new sessions restore progress, denied role, foreign cohort, invalid identity and summary access",
  );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    for (const actor of actors) {
      const phone = ["rm", "c1-e1", "inbox"].includes(actor);
      const page = await browser.newPage({
        viewport: { width: phone ? 360 : 1240, height: phone ? 740 : 800 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(8000);
      const failures = [];
      page.on("pageerror", (err) => failures.push(err.message));
      page.on("response", (res) => {
        if (res.status() >= 400 && res.url().includes("/guide"))
          failures.push(res.status());
      });
      page.on("request", (req) => {
        if (
          req.url().includes("/actions/") &&
          !req.url().endsWith("/chat.read")
        )
          failures.push(new URL(req.url()).pathname);
      });
      try {
        const url =
          actor === "inbox"
            ? memberAddress + "?as=c1-e1"
            : address + "?as=" + actor + "&cohort=c1&view=work";
        await page.goto(url + "#tour");
        const count = await follow(page);
        assert(count >= 3);
        await page.locator(".tutor-trigger").click();
        await page
          .locator(".tutor-option")
          .filter({ hasText: /โหมดฝึก|Practice|模拟练习/ })
          .click();
        const box = page.locator(".tutor-box");
        await box.locator(".tutor-option").first().click();
        await box.getByRole("status").waitFor();
        if (actor === "root") {
          for (const [field, answer] of [
            ["พบปะ", "ใช้เวลานี้"],
            ["ห้อง A", "เพิ่มแผนที่ตัวอย่าง"],
            ["", "ทั้งรุ่น · 100 คน"],
            ["", "ตรวจและเผยแพร่ในโหมดฝึก"],
            ["", "ยังไม่ตอบ 22 คน"],
          ]) {
            if (field) await box.locator("input").fill(field);
            await box.getByText(answer, { exact: true }).click();
          }
          await box.getByText(/ไม่มีการสร้างนัด/).waitFor();
          await box.locator(".tutor-main").click();
          await page.reload();
          await page.locator(".tutor-trigger").waitFor();
          await page.locator(".tutor-trigger").click();
          await box.getByText("เริ่มทัวร์ใหม่").waitFor();
          assert.equal(await page.locator(".tutor-start").count(), 0);
        }
        if (actor === "rm") {
          await page.goto(address + "?as=rm&cohort=c1&view=chats");
          await page.locator(".talk-preview").first().click();
          const composer = page.locator(".talk-compose textarea");
          await composer.waitFor();
          await page.locator(".tutor-trigger:visible").click();
          await box.getByText("สอนใช้หน้านี้", { exact: true }).click();
          await box.getByText("ตรวจห้องและผู้รับ").waitFor();
          await box.locator(".tutor-main").click();
          await box.getByText("พิมพ์ข้อความตรงนี้").waitFor();
          await page.waitForFunction(
            () => {
              const hint = document
                .querySelector(".tutor-ring")
                ?.getBoundingClientRect();
              const field = document
                .querySelector(".talk-compose textarea")
                ?.getBoundingClientRect();
              return (
                hint &&
                field &&
                Math.abs(hint.top - field.top) < 5 &&
                Math.abs(hint.bottom - field.bottom) < 5
              );
            },
            null,
            { timeout: 3500 },
          );
          await page.keyboard.press("Escape");
          await box.waitFor({ state: "hidden" });
        }
        assert.deepEqual(failures, []);
        console.log("OK ·", actor, count, "steps + practice");
      } catch (err) {
        console.error(
          actor,
          await page
            .locator(".tutor-box")
            .textContent({ timeout: 500 })
            .catch(() => "no tutorial"),
          failures,
        );
        await page.screenshot({ path: ".local/qa/tour-error.png" });
        throw err;
      } finally {
        await page.close();
      }
    }
    const summary = await (
      await admin.client.get(admin.path + "/guide-summary", {
        headers: admin.headers,
      })
    ).json();
    assert(summary.length > 0 && summary.every((r) => !("actor" in r)));
    assert.equal(
      summary.filter((r) => r.completed).reduce((sum, r) => sum + r.count, 0),
      actors.length,
    );
  } finally {
    await browser.close();
  }
}, true);
