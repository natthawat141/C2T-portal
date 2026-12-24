import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

export async function checkAssistant({ url, rootEmail, root, db }) {
  assert.equal(new URL(url).hostname, "127.0.0.1");
  assert.equal(rootEmail, "root@c2t.test");
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const p = await browser.newPage({
    viewport: { width: 845, height: 850 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(5500);
  const out = ".local/ai";
  await mkdir(out, { recursive: true });
  const errors = [],
    writes = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.url().includes("/actions/")) writes.push(r.url().split("/").at(-1));
  });
  p.on("response", (r) => {
    if (
      r.status() >= 400 &&
      !(r.status() === 401 && r.url().endsWith("/session") && !writes.length)
    )
      errors.push(r.url().split("/").at(-1) + " " + r.status());
  });
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const pane = p.locator(".helper-panel");
  const input = pane.getByLabel("ถามผู้ช่วย");
  const ask = async (text) => {
    await input.fill(text);
    await input.press("Enter");
    await p.waitForFunction(
      () => document.querySelector(".helper-ask textarea")?.value === "",
    );
  };
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out + "/" + name + ".png" });
    assert(
      await p.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll(
            ".helper-scroll,.helper-ask,.proposal-form",
          ),
        ].every((x) => x.scrollWidth <= x.clientWidth + 1),
      ),
      name + " overflow",
    );
  };
  const count = async () =>
    Number(
      (
        await db.query(
          'SELECT count(*) as n FROM c2t."OfficeFact" WHERE kind=$1',
          ["privateWork"],
        )
      ).rows[0].n,
    );
  try {
    await p.goto(url + "/admin/");
    await p.locator("input[type=email]").fill(rootEmail);
    await p.locator("button[type=submit]").click();
    await p.locator("input[type=password]").waitFor();
    await p.locator("button[type=submit]").click();
    await p.locator(".office-main").waitFor();
    const open = async (width) => {
      await p.setViewportSize({ width, height: 850 });
      await p.goto(
        url +
          "/admin/?view=alumni&cohort=" +
          first.context.cohort +
          "&grant=" +
          encodeURIComponent(first.context.grant),
      );
      await p.locator(".office-main").waitFor();
      await button("Ask AI").click();
      await button("สร้างร่าง").waitFor();
    };
    const first = await root.load();
    assert.equal(first.cohort.state, "planning");
    await open(845);
    await p.keyboard.press("Escape");
    await pane.waitFor({ state: "hidden" });
    assert((await button("เปิดเมนู").boundingBox()).x > 640);
    await shot("header");
    await button("เปิดเมนู").click();
    await button("ปิดเมนู").waitFor();
    await shot("menu");
    await button("ปิดเมนู").click();
    await button("Ask AI").click();
    await button("สร้างร่าง").waitFor();
    await ask("สร้างหลักสูตร c2t รุ่นที่ 1 ให้หน่อย");
    await button("บันทึกร่าง").waitFor();
    assert.equal(
      (
        await pane.locator(".proposal-form input").first().inputValue()
      ).toUpperCase(),
      "C2T",
    );
    await shot("draft");
    await ask("เปลี่ยนชื่อรุ่นเป็น Executive Edition");
    await ask("เปลี่ยนเป็น 72 คน");
    await ask("เผยแพร่");
    const confirm = button("เผยแพร่และเปิดรุ่น 1");
    await confirm.waitFor();
    await shot("publish");
    assert.deepEqual(writes, []);
    assert.equal(await count(), 0);
    assert.deepEqual((await root.load()).cohort, first.cohort);
    await button("แก้ไขร่าง").click();
    await button("บันทึกร่าง").click();
    await confirm.waitFor();
    assert.equal(await count(), 1);
    assert.deepEqual(writes, ["plan.save"]);
    assert.deepEqual((await root.load()).cohort, first.cohort);
    await open(390);
    await ask("เผยแพร่");
    await confirm.waitFor();
    await shot("mobile");
    assert.deepEqual(writes, ["plan.save"]);
    await confirm.click();
    await pane.getByText("ยืนยันรายการแล้ว", { exact: true }).waitFor();
    const after = await root.load();
    assert.equal(after.courses.length, 1);
    assert.equal(after.cohort.state, "open");
    assert.equal(after.cohort.capacity, 72);
    assert.equal(after.cohort.label, "Executive Edition");
    assert.equal(await count(), 0);
    assert.deepEqual(writes, ["plan.save", "course.update"]);
    console.log(
      "Existing cohort prepared from alumni, private save, re-open on mobile and explicit publish verified",
    );
    await open(1280);
    await ask("สร้างหลักสูตร C2T รุ่นที่ 2 รับ 80 คน");
    await button("บันทึกร่าง").waitFor();
    await ask("เผยแพร่เลย");
    const next = button("เผยแพร่และเปิดรุ่น 2");
    await next.waitFor();
    assert.equal((await root.load()).courses.length, 1);
    await next.click();
    await pane.getByText("ยืนยันรายการแล้ว", { exact: true }).waitFor();
    const created = await root.load();
    assert.equal(created.courses.length, 2);
    assert.equal(created.courses.find((c) => c.number === 2).state, "open");
    assert.equal(created.cohort.capacity, 72);
    assert.equal(await count(), 0);
    console.log(
      "New course saved and confirmed on desktop without copying members",
    );
    await open(375);
    await button("สร้างร่าง").click();
    await p.getByRole("menuitem", { name: "เพิ่มสมาชิก", exact: true }).waitFor();
    await p.getByLabel("ค้นหางานที่ให้ร่าง").fill("สมาชิก");
    await shot("commands");
    await p.getByRole("menuitem", { name: "เพิ่มสมาชิก", exact: true }).click();
    await button("บันทึกร่าง").waitFor();
    await shot("member");
    await button("กลับไปถาม").click();
    const prior = writes.length;
    await ask("พิมพ์แชทตอบสมาชิกให้หน่อย");
    assert.equal(await button("บันทึกร่าง").count(), 0);
    assert.equal(writes.length, prior);
    assert.deepEqual(errors, []);
    console.log("Compact right menu, feature list and chat exclusion verified");
  } catch (e) {
    console.error(
      errors,
      writes,
      (await pane.innerText({ timeout: 500 }).catch(() => "")).slice(-380),
    );
    await p.screenshot({ path: out + "/error.png" });
    throw e;
  } finally {
    await browser.close();
  }
}
