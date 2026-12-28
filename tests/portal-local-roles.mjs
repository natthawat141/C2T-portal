import assert from "node:assert/strict";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";

import { createLocalPortal } from "../scripts/start-portal-local.mjs";
import {
  expectNetworkPage,
  networkProfile,
  returnToNetworkList,
} from "./portal-network.mjs";

// Both servers share only the disposable database created by tests/portal.mjs.
export async function checkLocalRoles(normal) {
  assert.equal(new URL(normal).hostname, "127.0.0.1");
  assert(
    /^\/c2t_test_[a-f0-9]{32}$/.test(
      new URL(process.env.C2T_POSTGRES_URL).pathname,
    ),
  );
  const root = process.env.C2T_WEB_ROOT;
  const app = await createLocalPortal();
  try {
    await app.listen(0, "127.0.0.1");
    await verifyRoles(await app.getUrl(), normal);
  } finally {
    await app.close();
    process.env.C2T_WEB_ROOT = root;
  }
}

async function verifyRoles(origin, normal) {
  const endpoint = "/api/v1/office/local-profiles";
  const directory = ".local/net";
  const trigger = "สลับสิทธิ์ทดสอบ";
  const contacts = new Map([
    ["a@c2t.test", "B"],
    ["b@c2t.test", "B"],
    ["root@c2t.test", "X"],
    ["rm@c2t.test", "R"],
  ]);
  const assets = ".local/portal/admin/assets";
  {
    const scripts = (await readdir(assets)).filter((f) => f.endsWith(".js"));
    assert(scripts.length);
    for (const script of scripts) {
      const source = await readFile(assets + "/" + script, "utf8");
      assert(
        !source.includes("local-profiles") && !source.includes(trigger),
        "Dev picker present in normal Portal build: " + script,
      );
    }
    console.log("Normal Portal assets exclude local account switching.");
  }
  if (normal) {
    const response = await fetch(normal + endpoint, { redirect: "error" });
    assert(
      [403, 404].includes(response.status),
      "Normal server exposed local profiles",
    );
    console.log("Normal server rejected the local profiles route.");
  }
  const result = await fetch(origin + endpoint, { redirect: "error" });
  assert.equal(
    result.status,
    200,
    "Start the local role picker on the network rehearsal server.",
  );
  for (const headers of [
    { "x-forwarded-for": "192.0.2.1" },
    { origin: "https://example.org" },
  ]) {
    assert.equal((await fetch(origin + endpoint, { headers })).status, 403);
  }
  const profiles = await result.json();
  assert(profiles.every((p) => p.contact.endsWith("@c2t.test")));
  const grant = new Map();
  for (const [contact, role] of contacts) {
    const profile = profiles.find(
      (p) => p.contact === contact && p.role === role,
    );
    assert(profile?.grant, "Missing test profile for " + contact);
    grant.set(contact, profile.grant);
  }

  await mkdir(directory, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 850 },
      locale: "th-TH",
      timezoneId: "Asia/Bangkok",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.name));
    await context.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (["data:", "blob:"].includes(url.protocol)) return route.continue();
      if (url.origin !== origin) return route.abort();
      if (request.method() !== "GET" && request.method() !== "HEAD") {
        if (
          !/^\/api\/v1\/office\/auth\/admin\/(request|verify)$/.test(
            url.pathname,
          ) ||
          !contacts.has(request.postDataJSON()?.contact)
        ) {
          errors.push("Unexpected write during role switch");
          return route.abort();
        }
      }
      return route.continue();
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const picker = button(trigger);
    const menu = page.getByRole("menu");
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name + " overflow",
      );
      if (await menu.isVisible()) {
        const box = await menu.boundingBox();
        const size = page.viewportSize();
        assert(
          box.x >= -1 &&
            box.x + box.width <= size.width + 1 &&
            box.y >= -1 &&
            box.y + box.height <= size.height + 1,
          name + " off-screen menu",
        );
      }
      await page.screenshot({ path: directory + "/role-" + name + ".png" });
    };
    async function open() {
      // The desktop picker can still be visible for a frame after resizing.
      // Wait for the mobile drawer trigger before locating the new picker.
      if (page.viewportSize().width <= 880) {
        await button("เปิดเมนู")
          .and(page.locator('[aria-haspopup="dialog"]'))
          .click();
        await page.getByRole("dialog", { name: "เมนู" }).waitFor();
      }
      await picker.click();
      await menu.waitFor();
    }
    const item = (contact) =>
      menu.getByRole("menuitem", {
        name: new RegExp(contact.replace(".", "\\.")),
      });
    async function select(contact, view, tab = null, login = false) {
      assert(contacts.has(contact));
      const target = login
        ? page.getByRole("button", {
            name: new RegExp(contact.replace(".", "\\.")),
          })
        : item(contact);
      const verified = page.waitForResponse(
        (response) =>
          response.url() === origin + "/api/v1/office/auth/admin/verify",
      );
      await target.click();
      assert((await verified).ok());
      await page.waitForURL(
        (u) => u.searchParams.get("grant") === grant.get(contact),
      );
      await page.locator("main.office-main").waitFor();
      const params = new URL(page.url()).searchParams;
      assert.equal(params.get("view"), view);
      assert.equal(params.get("tab"), tab);
      for (const key of ["id", "event", "filter", "query", "owner", "as"])
        assert(!params.has(key), key + " leaked across roles");
    }

    await page.goto(origin + "/admin/?view=network&tab=requests");
    await page.getByRole("button", { name: /b@c2t\.test/ }).waitFor();
    await shot("login");
    await select("b@c2t.test", "network", "requests", true);
    const request = page.getByText(/มีผู้ผลิตชาสนใจส่งออก/).first();
    await request.waitFor();
    await button("ช่วยประสาน").waitFor();
    await open();
    await item("a@c2t.test").waitFor();
    await shot("desktop");
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    await page.waitForFunction(
      (name) => document.activeElement?.getAttribute("aria-label") === name,
      trigger,
    );
    await picker.press("Enter");
    await select("a@c2t.test", "network", "requests");
    await request.waitFor();
    assert.equal(await button("ช่วยประสาน").count(), 0);
    assert(!(await page.locator("body").innerText()).includes("หลิน เหว่ย"));
    await page.reload();
    await request.waitFor();
    assert.equal(
      new URL(page.url()).searchParams.get("grant"),
      grant.get("a@c2t.test"),
    );
    await page.getByRole("tab", { name: "ดูข้อมูล" }).click();
    const search = page.getByLabel("ค้นคน บริษัท หรือเรื่องที่ช่วยได้");
    const rows = page.locator("[data-network-id]");
    await search.fill("Harbour Pantry");
    assert.equal(await rows.count(), 0);
    await search.fill("อาหาร เซี่ยงไฮ้");
    const shared = rows.filter({ hasText: "นำเข้าอาหารแห้ง" });
    await shared.click();
    await page.waitForURL((u) => u.searchParams.has("id"));
    await expectNetworkPage(page);
    await page.keyboard.press("Escape");
    await networkProfile(page).waitFor({ state: "hidden" });
    await shared.waitFor();
    assert.equal(await search.inputValue(), "อาหาร เซี่ยงไฮ้");
    assert(!new URL(page.url()).searchParams.has("id"));
    await open();
    await select("b@c2t.test", "network");
    await page.getByRole("tab", { name: "ดูข้อมูล" }).click();
    assert.equal(await search.inputValue(), "");
    await search.fill("Harbour Pantry");
    await rows.filter({ hasText: "หลิน เหว่ย" }).click();
    await networkProfile(page).getByRole("tab", { name: "โน้ต" }).click();
    await networkProfile(page)
      .getByText(/นัดคุยเรื่องมะม่วงอบแห้ง/)
      .first()
      .waitFor();

    await returnToNetworkList(page);
    assert.equal(await search.inputValue(), "Harbour Pantry");
    await page.setViewportSize({ width: 390, height: 844 });
    await open();
    await item("root@c2t.test").waitFor();
    await shot("mobile");
    await select("root@c2t.test", "network");
    await page.getByRole("tab", { name: "ดูข้อมูล" }).click();
    await rows.filter({ hasText: "มิน ทดสอบ" }).first().waitFor();
    assert(!(await page.locator("body").innerText()).includes("มะม่วงอบแห้ง"));
    await page.setViewportSize({ width: 320, height: 650 });
    await open();
    await item("rm@c2t.test").waitFor();
    await shot("compact");
    await select("rm@c2t.test", "network");
    await page.getByRole("tab", { name: "ดูข้อมูล" }).click();
    assert.equal(await rows.count(), 0);
    await button("เปิดเมนู").click();
    await picker.waitFor();
    assert.equal(await page.locator('[data-tour-nav="network"]').count(), 1);
    await shot("rm");
    assert.deepEqual(errors, []);
    console.log(
      "Local picker passed login, keyboard, BD B/A, Root, RM, reload, link cleanup and 320–1366 px. No business writes.",
    );
  } finally {
    await browser.close();
  }
}
