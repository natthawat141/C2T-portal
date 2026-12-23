import assert from "node:assert/strict";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

const base = new URL(memberAddress).origin;
const title = "เวทีธุรกิจไทยจีน · รอบสมาชิก";
const venue = "ห้องเจ้าพระยา ชั้น 2";

await sandbox(async (role) => {
  const staff = await role("programme");
  const root = await role("root");
  const member = await role("c1-e1");
  const other = await role("c1-e91", "c2");
  const start = Date.now() + 36 * 3600000;
  const { id } = await staff.cmd("draft.save", {
    kind: "event",
    title,
    venue,
    description: "แลกเปลี่ยนประสบการณ์บริหารธุรกิจ",
    type: "network",
    starts: new Date(start).toISOString(),
    ends: new Date(start + 2 * 3600000).toISOString(),
    map: "https://maps.google.com/",
  });
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const issues = [];
  const phone = await browser.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  const admin = await browser.newPage({
    viewport: { width: 1320, height: 850 },
    reducedMotion: "reduce",
  });
  for (const page of [phone, admin]) {
    page.setDefaultTimeout(10000);
    page.on("pageerror", (err) => issues.push(err.message));
    page.on("response", (res) => {
      const path = new URL(res.url()).pathname;
      if (
        path.startsWith("/api/") &&
        (res.status() >= 400 || !path.startsWith("/api/v1/office/"))
      )
        issues.push(res.status() + " " + path);
    });
  }
  await phone.addInitScript(() => {
    localStorage.setItem("cuw.lang", "th");
  });
  const shot = (page, name) =>
    page.screenshot({ path: ".local/qa/member-schedule/" + name + ".png" });
  const link = phone.locator('a[href="/events/' + id + '"]');
  const visible = async (actor) =>
    (await actor.get()).meetings.some((row) => row.id === id);
  try {
    await phone.goto(base + "/events?as=c1-e1");
    await phone.locator('a[href^="/events/"]').first().waitFor();
    assert.equal(await link.count(), 0);
    assert.equal(await visible(member), false);
    await admin.goto(
      address + "?as=root&cohort=c1&view=schedule&tab=publish&id=" + id,
    );
    await admin.getByRole("button", { name: /ตรวจและส่ง [1-9]/ }).click();
    const approve = admin.getByRole("button", { name: /อนุมัติและเผยแพร่ให้/ });
    await approve.waitFor();
    assert.equal(await visible(member), false);
    await approve.click();
    await admin.waitForURL(/view=invitations/);
    assert.equal(await visible(member), true);
    assert.equal(await visible(other), false);
    console.log(
      "OK · regular member events exclude drafts, staff approves, invited cohort only",
    );

    await phone.reload();
    await link.waitFor();
    assert((await link.innerText()).includes(title));
    await link.click();
    await phone.getByRole("heading", { name: title, exact: true }).waitFor();
    await phone.getByText(venue, { exact: true }).waitFor();
    const respond = phone.getByRole("button", {
      name: "ยืนยันเข้าร่วม",
      exact: true,
    });
    await respond.waitFor();
    await shot(phone, "invited");
    // A different session answered after this phone opened the invitation.
    const version = (await member.get()).invites.find(
      (r) => r.event === id,
    ).version;
    await member.cmd("member.rsvp", { event: id, version, choice: "no" });
    await respond.click();
    await phone.getByRole("button", { name: "ดูข้อมูลล่าสุด" }).click();
    await respond.waitFor();
    assert.equal(
      (await member.get()).invites.find((r) => r.event === id).rsvp,
      "no",
    );
    await respond.click();
    const going = phone.getByRole("button", {
      name: "ยกเลิกการเข้าร่วม",
      exact: true,
    });
    await going.waitFor();
    await phone.reload();
    await going.waitFor();
    await shot(phone, "confirmed");
    await phone.goto(base + "/programme");
    await link.waitFor();
    await shot(phone, "agenda");
    assert(
      await phone.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );

    const result = await root.get();
    const invite = result.invites.find(
      (row) => row.event === id && row.person === member.ctx.id,
    );
    assert.equal(invite?.rsvp, "yes");
    await admin.goto(
      address +
        "?as=root&cohort=c1&view=invitations&event=" +
        id +
        "&filter=yes",
    );
    const row = admin.getByRole("row").filter({ hasText: member.ctx.name });
    await row.getByText("เข้าร่วม", { exact: true }).waitFor();
    await shot(admin, "staff-confirmed");
    const comment = "ขอรอบสนทนาธุรกิจช่วงเช้า";
    await phone.goto(base + "/office/surveys?id=c1-s0");
    await phone.getByRole("textbox").fill(comment);
    await phone.getByRole("button", { name: "ส่งคำตอบ", exact: true }).click();
    await phone.getByText("ส่งคำตอบแล้ว", { exact: true }).waitFor();
    await phone.reload();
    await phone.getByText("ส่งคำตอบแล้ว", { exact: true }).waitFor();
    await shot(phone, "survey");
    const answer = (await staff.get()).surveys
      .find((r) => r.id === "c1-s0")
      .answers.find((a) => a.person === member.ctx.id);
    assert.equal(answer?.values.legacy[0], comment);
    console.log(
      "OK · member survey retained on reload and programme received that answer",
    );

    assert.deepEqual(issues, []);
    console.log(
      "OK · member confirms on mobile, reload and agenda retain RSVP, admin invitations show the same member",
    );
  } catch (error) {
    console.error(
      "Member",
      (await phone.locator("body").innerText()).slice(-550),
    );
    console.error(
      "Staff",
      (await admin.locator("body").innerText()).slice(-450),
    );
    await Promise.all([
      shot(phone, "member-failure"),
      shot(admin, "staff-failure"),
    ]);
    throw error;
  } finally {
    await browser.close();
  }
}, true);
