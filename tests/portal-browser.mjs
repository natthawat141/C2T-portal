import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
export async function verify({ url, root, member, one, rm, empty = false }) {
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const dir = ".local/launch/portal-shots";
  await mkdir(dir, { recursive: true });
  const pages = [];
  const errors = [];
  const open = async (actor, path, width = 1366) => {
    const ctx = await browser.newContext({
      viewport: { width, height: 844 },
      locale: "th-TH",
      reducedMotion: "reduce",
    });
    if (actor) {
      const [name, value] = actor.getCookie().split("=");
      await ctx.addCookies([
        {
          url: url + "/api/v1/office/",
          name,
          value,
          httpOnly: true,
          sameSite: "Strict",
        },
      ]);
    }
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    pages.push(page);
    await page.goto(url + path);
    return page;
  };
  const capture = async (page, label) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: dir + "/" + label + ".png" });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      label + " overflow",
    );
  };
  try {
    const desk = await open(root, "/admin/");
    await desk.locator(".work-home").waitFor();
    if (empty) {
      await desk.getByText("เพิ่มสมาชิกรุ่นนี้", { exact: true }).waitFor();
      await capture(desk, "root-first-run");
      await desk.getByText("ตั้งค่ารุ่นแรก", { exact: true }).click();
      await desk
        .getByRole("button", { name: "แก้รุ่น", exact: true })
        .first()
        .click();
      await desk
        .getByRole("dialog")
        .getByText("ชื่อรุ่น", { exact: false })
        .first()
        .waitFor();
      await desk.goto(url + "/admin/");
      await desk.getByText("เพิ่มสมาชิกรุ่นนี้", { exact: true }).click();
      await desk
        .getByRole("button", { name: "เพิ่มสมาชิก", exact: true })
        .first()
        .click();
      await desk
        .getByRole("dialog")
        .getByText("ชื่อที่ใช้ลงทะเบียน", { exact: false })
        .first()
        .waitFor();
      await desk
        .getByRole("button", { name: "ยกเลิก", exact: true })
        .last()
        .click();
      await desk
        .getByRole("button", { name: "นำเข้ารายชื่อ", exact: true })
        .first()
        .click();
      await desk
        .getByRole("dialog")
        .locator("textarea")
        .first()
        .fill("สมชาย ทดสอบ,member1@c2t.test,ตัวอย่าง,th");
      await capture(desk, "root-import");
      assert.deepEqual(errors, []);
      console.log(
        "First Root can open cohort settings and the member import from Today",
      );
      return;
    }
    await desk.locator(".workspace-switch").click();
    await desk.getByRole("menu").waitFor();
    await capture(desk, "root-menu");
    await desk.keyboard.press("Escape");
    await desk.locator('[data-tour-nav="staff"]').click();
    await desk.getByRole("button", { name: "เพิ่มเจ้าหน้าที่" }).click();
    await desk.getByText("หน้าที่ในรุ่นนี้", { exact: false }).first().waitFor();
    await desk.getByRole("dialog").last().locator("input").nth(2).click();
    await desk.getByText("BD · งานที่ได้รับ", { exact: true }).first().waitFor();
    await capture(desk, "quick-staff");
    const mobile = await open(rm, "/admin/", 375);
    await mobile.locator('[aria-label="เปิดเมนู"]').first().click();
    await mobile.locator('[data-tour-nav="needs"]').click();
    await mobile.getByText("นัดโทรกลับ", { exact: true }).first().click();
    await mobile
      .getByRole("button", { name: "อนุญาตทางโทรศัพท์หรือแชตแล้ว" })
      .click();
    await mobile.getByRole("dialog").last().waitFor();
    await capture(mobile, "rm");
    const sales = await open(one, "/admin/");
    await sales.locator(".work-home").waitFor();
    assert.equal(new URL(sales.url()).searchParams.get("view"), "work");
    assert.equal(await sales.locator('[data-tour-nav="members"]').count(), 0);
    await capture(sales, "bd-home");
    await sales.locator('[data-tour-nav="deals"]').click();
    await sales.waitForURL((u) => u.searchParams.get("view") === "deals");
    await sales.getByText("ติดต่อคู่ค้าเพิ่ม", { exact: true }).first().waitFor();
    assert.equal(await sales.locator('[data-tour-nav="members"]').count(), 0);
    await capture(sales, "bd");
    const student = await open(member, "/programme/documents", 390);
    await student.locator('a[href="https://example.org/slides"]').waitFor();
    await capture(student, "documents");
    await student.goto(url + "/feed");
    await student.waitForURL("**/members");
    await student.goto(url + "/office/scores");
    await student.getByText("71 / 100", { exact: false }).first().waitFor();
    await capture(student, "scores");
    const login = await open(null, "/admin/", 390);
    await login.getByLabel("อีเมลเจ้าหน้าที่").waitFor();
    await capture(login, "signin");
    await login.locator("input[type=email]").fill("webstaff@c2t.test");
    await login.locator("button[type=submit]").click();
    await login.locator("input[type=password]").waitFor();
    await login.locator("button[type=submit]").click();
    await login.locator(".work-home").waitFor();
    const signin = await open(null, "/login", 320);
    await signin.locator("input[type=email]").waitFor();
    await capture(signin, "member-login");
    await signin.locator("input[type=email]").fill("webmember@c2t.test");
    await signin.locator("button[type=submit]").click();
    await signin.locator("input[type=password]").waitFor();
    await signin.locator("button[type=submit]").click();
    await signin.waitForURL("**/home");
    await signin.locator("main").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Desktop + mobile portal, open menus, BD view, member materials, feed redirect, scores and sign-in",
    );
  } catch (e) {
    const last = pages.at(-1);
    if (last) {
      await last.screenshot({ path: dir + "/failure.png" });
      console.log((await last.locator("body").innerText()).slice(0, 370));
    }
    console.log(errors.slice(0, 2));
    throw e;
  } finally {
    await browser.close();
  }
}
