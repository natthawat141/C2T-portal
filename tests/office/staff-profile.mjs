import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

const editLabel = "แก้ไขโปรไฟล์ของฉัน";
const staffName = "พิมพ์ชนก 测试";

async function verifyApi(role, dir) {
  const root = await role("root");
  const rm = await role("rm");
  const before = await root.get();
  const profile = (user, override = {}, status = 201, headers = user.headers) =>
    user.client
      .post(user.path + "/staff-profile", {
        headers,
        data: {
          name: "  " + staffName + "  ",
          expectedUser: user.id,
          expectedName: user.ctx.name,
          ...override,
        },
      })
      .then((res) => {
        assert.equal(res.status(), status);
        return res.json();
      });
  await profile(await role("c1-e1"), {}, 403);
  await profile(await role("partner"), {}, 403);
  await profile(rm, {}, 403, root.headers);
  await profile(root, { expectedUser: "root2" }, 403);
  for (const invalid of [
    { role: "X" },
    { id: "rm2" },
    { contact: "other@office.c2t.test" },
    { name: "  " },
    { name: "x".repeat(121) },
    { name: "a@office.c2t.test" },
    { name: "A\nB" },
  ])
    await profile(rm, invalid, 400);
  const saved = await profile(rm);
  assert.equal(saved.user, rm.id);
  assert(saved.contexts.length >= 2);
  assert(saved.contexts.every((context) => context.name === staffName));
  await profile(rm);
  await profile(rm, { name: "ชื่อจากหน้าต่างเก่า" }, 409);
  const after = await root.get();
  assert.deepEqual(
    after.accounts,
    before.accounts.map((row) =>
      row.id === rm.id ? { ...row, name: staffName } : row,
    ),
  );
  const audit = after.audit.filter((entry) => entry.action === "staff.profile");
  assert.equal(audit.length, 1);
  assert.equal(audit[0].item, rm.id);
  assert.equal(audit[0].reason, "");
  assert.equal((await role("rm", "c2")).ctx.name, staffName);
  const db = new DatabaseSync(join(dir, ".local/office-review.db"), {
    readOnly: true,
  });
  try {
    assert.equal(
      db
        .prepare("SELECT displayName FROM Administrator WHERE id = ?")
        .get(rm.id).displayName,
      staffName,
    );
  } finally {
    db.close();
  }
  await rm.client.post("logout", { data: {} });
  await profile(rm, {}, 401);
}

async function verifyEditor(browser, mobile) {
  const width = mobile ? 320 : 1366;
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 568 : 850 },
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  page.setDefaultTimeout(12000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog", { name: editLabel });
  const field = dialog.getByRole("textbox", { name: "ชื่อที่แสดง" });
  const account = page.getByTitle("เลือกบัญชีสาธิต");
  const trigger = mobile ? button("เปิดเมนู") : account;
  const focused = (element) => element.and(page.locator(":focus")).waitFor();
  const open = async () => {
    if (mobile) await button("เปิดเมนู").click();
    await account.press("Enter");
    const item = page.getByRole("menuitem", { name: editLabel });
    await item.click({ trial: true });
    assert(
      await page.getByRole("menu").evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.left >= 0 &&
          rect.right <= innerWidth &&
          rect.bottom <= innerHeight &&
          Array.from(el.querySelectorAll(".profile-option")).every(
            (row) => row.getBoundingClientRect().right <= rect.right,
          )
        );
      }),
    );
    await item.press("Enter");
    await focused(field);
  };
  try {
    await page.goto(address + "?as=root&cohort=c1&view=work");
    if (mobile) {
      await button("เปิดเมนู").click();
      await button("เปลี่ยนเป็นโหมดกลางคืน").click();
      await page.keyboard.press("Escape");
      await page.locator("#office-side").waitFor({ state: "hidden" });
    }
    await open();
    const initial = await field.inputValue();
    await field.fill("ไม่ได้บันทึก");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await focused(trigger);
    await open();
    assert.equal(await field.inputValue(), initial);
    await field.fill("invalid@office.c2t.test");
    await button("บันทึกโปรไฟล์").click();
    await dialog.getByRole("alert").waitFor();
    assert.equal(await field.inputValue(), "invalid@office.c2t.test");
    const updated = mobile ? "ชื่อใหม่ มือถือ".padEnd(120, "中") : "ชื่อใหม่ เดสก์ท็อป";
    await field.fill(updated);
    await page.evaluate(() => document.fonts.ready);
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: join(process.env.SHOT_DIR, "staff-profile-" + width + ".png"),
        animations: "disabled",
      });
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await field.press("Enter");
    await dialog.waitFor({ state: "hidden" });
    await focused(trigger);
    await page.reload();
    await open();
    assert.equal(await field.inputValue(), updated);
  } finally {
    await page.close();
  }
}

await sandbox(async (role, dir) => {
  await verifyApi(role, dir);
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    await verifyEditor(browser, false);
    await verifyEditor(browser, true);
  } finally {
    await browser.close();
  }
  console.log(
    "OK · own staff profile, scope, audit, reload, desktop and mobile",
  );
}, true);
