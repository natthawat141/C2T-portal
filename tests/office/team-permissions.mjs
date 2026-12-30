import assert from "node:assert/strict";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

const click = (scope, name) =>
  scope.getByRole("button", { name, exact: true }).click();
const reason = "เปิดทีมดูแลสมาชิกตะวันตก";

await sandbox(async (role) => {
  const [root, backup, tech, manager] = await Promise.all(
    ["root", "root2", "tech", "manager"].map((id) => role(id)),
  );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 850 },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(7900);
  const dialog = page.getByRole("dialog");
  const input = (index) => dialog.locator("input:visible").nth(index);
  const option = (name) => page.getByRole("option", { name });
  const shot = (name) =>
    page.screenshot({
      path: ".local/qa/team/" + name + ".png",
      animations: "disabled",
    });
  const opened = async (view) => {
    await dialog.waitFor({ state: "hidden" });
    await page.waitForURL(
      (url) =>
        url.searchParams.get("view") === view && !!url.searchParams.get("id"),
    );
    return new URL(page.url()).searchParams.get("id");
  };
  async function request(name, position) {
    await page.goto(address + "?as=root&cohort=c1&view=staff");
    await click(page, "เพิ่มเจ้าหน้าที่");
    await input(0).fill(name);
    await input(1).fill(position.toLowerCase() + "-west@example.test");
    await input(2).click();
    await option(/RM · ดูแลสมาชิก.*main/).waitFor();
    assert.equal(await option(/หัวหน้า RM/).count(), 0);
    await page.keyboard.press("Escape");
    await click(dialog, "สร้างบัญชี");
    const user = await opened("staff");
    await click(page, "ขอสิทธิ์ทีม RM");
    assert.match(await input(0).inputValue(), new RegExp(name));
    assert.match(await input(1).inputValue(), /หัวหน้า RM/);
    if (position === "R") {
      await input(1).click();
      await option(/Relationship Manager/).click();
    }
    await input(2).click();
    await option(/ทีมหลัก.*หลิน/).waitFor();
    if (position === "R") await option(/ทีมตะวันตก.*เมธา/).waitFor();
    await shot("permissions-" + position);
    await option(/ทีมตะวันตก/).click();
    await dialog.locator("textarea").fill(reason);
    await click(dialog, "ตรวจรายการ");
    await dialog
      .getByText(/ทีมตะวันตก/)
      .first()
      .waitFor();
    await shot("permissions-review-" + position);
    await click(dialog, "ส่งคำขอ");
    const id = await opened("permissions");
    const data = await root.get();
    const grant = data.grants.find((g) => g.id === id);
    assert.equal(grant.user, user);
    assert.equal(grant.role, position);
    assert.equal(grant.team, "west");
    assert.equal(grant.state, "requested");
    assert(!data.staff.some((s) => s.id === id));
    await root.cmd("grant.review", { id, reason, approve: true }, 403);
    await backup.cmd("grant.review", { id, reason, approve: true });
    await backup.cmd("grant.apply", { id, reason }, 403);
    await tech.cmd("grant.apply", { id, reason });
    const active = (await root.get()).staff.find((s) => s.id === id);
    assert.equal(active?.account, user);
    assert.equal(active?.team, "west");
    assert.equal(active?.role, position);
    return user;
  }
  try {
    const user = await request("เมธา ตะวันตก", "H");
    const data = {
      user,
      role: "R",
      team: "west",
      reason,
      until: new Date(Date.now() + 86400000).toISOString(),
    };
    await manager.cmd("grant.request", data, 403);
    await manager.cmd(
      "grant.request",
      { ...data, role: "H", team: "main" },
      403,
    );
    await request("อนงค์ ตะวันตก", "R");
    await page.goto(address + "?as=root&cohort=c1&view=permissions");
    await click(page, "ขอสิทธิ์");
    await input(1).click();
    const supervisor = option(/หัวหน้า RM/);
    await supervisor.first().waitFor();
    assert.equal(await supervisor.count(), 1);
    await supervisor.click();
    await dialog.getByText("ทั้งรุ่น", { exact: true }).click();
    await dialog.getByText(/ดูแลสมาชิกทั้งรุ่น/).waitFor();
    assert.equal(
      await dialog.locator('[data-tour-field="team"]:visible').count(),
      0,
    );
    await shot("permissions-cohort");
    await dialog.getByText("เฉพาะทีม", { exact: true }).click();
    await dialog.locator('[data-tour-field="team"]:visible').waitFor();
    await dialog.getByText(/ดูแลเฉพาะทีม/).waitFor();
    await page.goto(
      address + "?as=root&cohort=c1&view=permissions&tab=matrix&filter=L",
    );
    const matrix = page.locator(".matrix");
    await matrix.getByText(/ดูแลสมาชิกทั้งรุ่น/).waitFor();
    assert.equal(
      await matrix
        .locator("aside button")
        .filter({ hasText: "หัวหน้า RM" })
        .count(),
      1,
    );
    await matrix.getByText("เฉพาะทีม", { exact: true }).click();
    await matrix.getByText(/ดูแลเฉพาะทีม/).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(address + "?as=manager&cohort=c1&view=permissions");
    await click(page, "ขอสิทธิ์");
    await input(1).click();
    await option(/Relationship Manager/).waitFor();
    assert.equal(await option(/หัวหน้า RM/).count(), 0);
    await page.keyboard.press("Escape");
    await input(2).click();
    await option(/ทีมหลัก/).waitFor();
    assert.equal(await option(/ทีมตะวันตก/).count(), 0);
    await shot("permissions-mobile-manager");
    assert.deepEqual(errors, []);
    console.log(
      "One supervisor option with cohort and team scopes. Team assignments approved independently. Other team access denied.",
    );
  } catch (error) {
    await shot("permissions-issue");
    throw error;
  } finally {
    await browser.close();
  }
}, true);
