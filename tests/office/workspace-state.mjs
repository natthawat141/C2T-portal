import assert from "node:assert/strict";
import { address, memberAddress } from "./sandbox.mjs";

export async function verifySlowReads(browser) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(12000);
  const gate = Promise.withResolvers();
  try {
    await page.clock.install();
    await page.goto(address + "?as=root&cohort=c1&view=work");
    await page.getByRole("button", { name: "เปลี่ยนรุ่น", exact: true }).click();
    let oldCohortReads = 0;
    await page.route("**/api/v1/office/cohorts/c1", (route) => {
      oldCohortReads++;
      return route.continue();
    });
    await page.route("**/api/v1/office/cohorts/c2", async (route) => {
      const response = await route.fetch();
      await gate.promise;
      await route.fulfill({ response });
    });
    await page
      .getByText(/รุ่น 2 · Executive Edition/)
      .last()
      .click();
    await page.locator(".loader-view").waitFor();
    await page.clock.fastForward(7000);
    gate.resolve();
    await page.waitForURL(/cohort=c2/);
    await page.getByRole("button", { name: "เปลี่ยนรุ่น", exact: true }).waitFor();
    assert.equal(
      oldCohortReads,
      0,
      "a background read must not displace a cohort switch",
    );
  } finally {
    gate.resolve();
    await page.close();
  }
  const changed = await browser.newPage({ reducedMotion: "reduce" });
  try {
    changed.setDefaultTimeout(12000);
    await changed.route("**/api/v1/office/cohorts/c1", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.context.id = "another-user-in-the-same-role";
      await route.fulfill({ response, json });
    });
    await changed.goto(address + "?as=root&cohort=c1&view=work");
    await changed.getByText(/บัญชีหรือสิทธิ์เปลี่ยนแล้ว/).waitFor();
    assert.equal(await changed.locator(".office-main").count(), 0);
  } finally {
    await changed.close();
  }
  const member = await browser.newPage({ reducedMotion: "reduce" });
  const pending = Promise.withResolvers();
  let reads = 0;
  try {
    member.setDefaultTimeout(12000);
    await member.clock.install();
    await member.route("**/api/v1/office/cohorts/c1", async (route) => {
      reads++;
      await pending.promise;
      await route.continue();
    });
    const request = member.waitForRequest("**/api/v1/office/cohorts/c1");
    await member.goto(memberAddress + "?as=c1-e1");
    await request;
    await member.clock.fastForward(7100);
    pending.resolve();
    await member.locator(".club-threads").waitFor();
    assert.equal(reads, 1, "polling must wait for an outstanding chat read");
  } finally {
    pending.resolve();
    await member.close();
  }
  console.log(
    "OK · slow reads cannot displace cohort navigation or starve the inbox",
  );
}
