// Requires the ordinary member, admin and API builds. No dev server, mock API,
// external identity provider, or real account participates in this check.
import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

const tmp = await mkdtemp(join(tmpdir(), "c2t-built-"));
Object.assign(process.env, {
  NODE_ENV: "development",
  C2T_OTP_DELIVERY: "local",
  DATABASE_URL: "file:" + join(tmp, "test.db"),
});
const host = "127.0.0.1";
const servers = [];
const errors = [];
let app, browser;
async function serve(name, target) {
  const root = fileURLToPath(new URL("../apps/" + name + "/", import.meta.url));
  await access(join(root, "dist/index.html"));
  const server = await preview({
    root,
    configFile: false,
    envDir: false,
    base: name === "admin" ? "/admin/" : "/",
    preview: {
      host,
      port: 0,
      proxy: { "/api/v1": { target, changeOrigin: false } },
    },
  });
  servers.push(server);
  return "http://" + host + ":" + server.httpServer.address().port;
}
async function signIn(page, target, contact, staff = false) {
  const prefix = target + "/api/v1/" + (staff ? "admin/" : "") + "auth/otp/";
  const challenge = await page.request.post(prefix + "request", {
    data: { contact },
  });
  assert.equal(challenge.status(), 200);
  const { localCode } = await challenge.json();
  assert.ok(localCode);
  const result = await page.request.post(prefix + "verify", {
    data: { contact, code: localCode },
  });
  assert.equal(result.status(), 200);
}
async function openPage(width) {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    locale: "th-TH",
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    localStorage.setItem("cuw.lang", "th");
    localStorage.setItem("c2t.languageConfirmed", "th");
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === host ? route.continue() : route.abort();
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400 && path.startsWith("/api/"))
      errors.push(response.status() + " " + path);
  });
  return page;
}
const visible = (page, text) =>
  page
    .getByText(text, { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor();
const postResponse = (page, path) =>
  page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      new URL(r.url()).pathname.endsWith(path),
  );
async function run(postgres) {
  const { createApp, configureApp } =
    await import("../apps/api/dist/src/application.js");
  const { Database } =
    await import("../apps/api/dist/src/database/database.module.js");
  if (postgres) {
    const { Test } = await import("@nestjs/testing");
    const { AppModule } = await import("../apps/api/dist/src/app.module.js");
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Database)
      .useValue(postgres)
      .compile();
    app = configureApp(module.createNestApplication());
    assert.equal(app.get(Database), postgres);
  } else {
    const { migrateTestDatabase } =
      await import("../apps/api/dist/test/migrate.js");
    migrateTestDatabase();
    app = await createApp();
  }
  await app.listen(0, host);
  const db = app.get(Database);
  const target = await app.getUrl();
  const portal = await serve("member", target);
  const office = await serve("admin", target);
  if (process.argv.includes("--service-regressions")) {
    const { checkService } = await import("./service-regressions.mjs");
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH,
    });
    await checkService({ browser, portal, office, target, db, signIn });
    return;
  }
  const cohort = await db.cohort.create({
    data: { number: 1, label: "Bundle QA" },
  });
  const memberContact = "member-bundle@c2t.test",
    rmContact = "rm-bundle@c2t.test";
  const rm = await db.administrator.create({ data: { contact: rmContact } });
  const grant = await db.staffGrant.create({
    data: {
      administratorId: rm.id,
      role: "R",
      cohortId: cohort.id,
      state: "active",
      team: "main",
      reason: "bundle QA",
    },
  });
  const enrollment = await db.enrollment.create({
    data: {
      cohort: { connect: { id: cohort.id } },
      rmGrant: { connect: { id: grant.id } },
      status: "approved",
      studentNumber: 1,
      member: {
        create: {
          displayName: "Bundle Member",
          registeredName: "Bundle Member",
          contact: memberContact,
        },
      },
    },
  });
  const stamp = Date.now();
  for (const [index, status] of [
    "late",
    "excused",
    "absent",
    "present",
  ].entries()) {
    const startsAt = stamp - 86400000 * (index + 1);
    await db.programmeSession.create({
      data: {
        cohortId: cohort.id,
        title: "Session " + status,
        venue: "Bangkok",
        description: "QA",
        startsAt: new Date(startsAt),
        endsAt: new Date(startsAt + 3600000),
        publishedAt: new Date(startsAt - 3600000),
        attendance: { create: { enrollmentId: enrollment.id, status } },
      },
    });
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const member = await openPage(390),
    staff = await openPage(1280);
  await signIn(member, target, memberContact);
  const onboard = await member.request.post(
    target + "/api/v1/onboarding/complete",
    {
      headers: { "X-C2T-Enrollment": enrollment.id },
      data: {
        step: "review",
        displayName: "Bundle Member",
        gender: "unspecified",
        genderSelfText: "",
        location: "Bangkok",
        preferredLanguage: "th",
        career: "other",
        organization: "Company",
        position: "Founder",
        industry: "",
        interestsTopics: "",
        networkingGoals: "",
        profileBio: "Internal",
        visibility: "members_only",
        birthDate: "1980-01-01",
        updatedAt: new Date().toISOString(),
      },
    },
  );
  assert.equal(onboard.status(), 200);
  await signIn(staff, target, rmContact, true);
  await member.goto(portal + "/home");
  await member.locator("a[href='/programme/attendance']").first().click();
  for (const [status, label] of [
    ["late", "มาสาย"],
    ["excused", "ลาได้รับอนุญาต"],
    ["absent", "ขาด"],
  ]) {
    await member
      .getByRole("link", { name: new RegExp("Session " + status) })
      .filter({ hasText: label })
      .waitFor();
  }
  console.log("OK · built member Home → own attendance through Nest");
  await member.goto(portal + "/chats/rm-concierge");
  const composer = member.locator(".chat-composer");
  const query = "Which room is open?";
  await composer.locator("textarea").fill(query);
  const [submitted] = await Promise.all([
    postResponse(member, "/messages"),
    composer.locator('button[type="submit"]').click(),
  ]);
  assert.ok(submitted.ok());
  await staff.goto(office + "/admin/?view=conversations&cohort=" + cohort.id);
  await staff.getByRole("button", { name: /Bundle Member/ }).click();
  await visible(staff, query);
  const reply = "Please enter room 12.";
  await staff.getByLabel("ตอบ Bundle Member").fill(reply);
  const task = "Check door access with organiser";
  await staff.getByRole("checkbox", { name: "นัดติดตามภายในทีม" }).check();
  await staff.getByLabel("งานภายในทีม").fill(task);
  const date = staff.getByPlaceholder("ปี-เดือน-วัน");
  await date.fill(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
  );
  await date.press("Tab");
  await staff.getByLabel("เวลา · กำหนดติดตาม (ไทย)").fill("10:00");
  const [answered] = await Promise.all([
    postResponse(staff, "/messages"),
    staff.getByRole("button", { name: "ส่งและสร้างนัด", exact: true }).click(),
  ]);
  assert.ok(answered.ok());
  await member.reload();
  await visible(member, reply);
  assert.equal(await member.getByText(task, { exact: false }).count(), 0);
  await staff.reload();
  await staff.getByRole("button", { name: "บันทึกผล", exact: true }).click();
  await staff.getByLabel("ผลการติดตามภายในทีม").fill("Door confirmed");
  await staff.getByRole("button", { name: "ปิดงานติดตาม" }).click();
  await staff.getByText(/เสร็จ .*Door confirmed/).waitFor();
  await member.reload();
  await visible(member, reply);
  assert.equal(await member.getByText(/Door confirmed/).count(), 0);
  console.log(
    "OK · built member → assigned RM → persisted reply in separate browser sessions",
  );
  for (const [language, label] of [
    ["th", "ไทย"],
    ["en", "English"],
    ["zh", "中文"],
  ]) {
    const subject = "Course request " + language;
    await member.goto(portal + "/support");
    await member.getByRole("button", { name: /ส่งคำขอใหม่/ }).click();
    await member.locator("#support-language").click();
    await member.getByRole("option", { name: label, exact: true }).click();
    await member.locator("#support-subject").fill(subject);
    await member
      .locator("#support-description")
      .fill("Please confirm tomorrow's schedule.");
    console.log("Sending", language);
    const [response] = await Promise.all([
      postResponse(member, "/support/requests"),
      member
        .locator('form:has(#support-subject) button[type="submit"]')
        .click({ timeout: 7000 }),
    ]);
    assert.ok(response.ok());
    assert.equal((await response.json()).language, language);
    await visible(member, subject);
  }
  const tickets = await db.supportRequest.findMany({
    where: { enrollmentId: enrollment.id },
    select: { language: true },
  });
  assert.deepEqual(tickets.map((t) => t.language).sort(), ["en", "th", "zh"]);
  for (const queue of ["th", "en", "zh"]) {
    const contact = "desk-" + queue + "@c2t.test";
    await db.administrator.create({
      data: {
        contact,
        grants: {
          create: {
            role: "C",
            cohortId: cohort.id,
            state: "active",
            team: "main",
            queue,
            reason: "bundle QA",
          },
        },
      },
    });
    const desk = await openPage(1280);
    await signIn(desk, target, contact, true);
    const response = await desk.request.get(
      office + "/api/v1/admin/cohorts/" + cohort.id,
    );
    assert.equal(response.status(), 200);
    const { requests } = await response.json();
    assert.deepEqual(
      requests.map((row) => row.language),
      [queue],
    );
    assert.equal(requests[0].subject, undefined);
    await desk.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "OK · built support requests persist and reach only their th, en, zh service queues",
  );
}
export async function checkBuilt(postgres) {
  try {
    await run(postgres);
  } catch (error) {
    for (const ctx of browser?.contexts() ?? [])
      for (const page of ctx.pages())
        console.error(
          new URL(page.url()).pathname,
          await page
            .locator("body")
            .innerText({ timeout: 500 })
            .then((text) => text.slice(0, 420))
            .catch(() => ""),
        );
    console.error(errors);
    throw error;
  } finally {
    await browser?.close();
    for (const server of servers) await server.close();
    await app?.close();
    await rm(tmp, { recursive: true, force: true });
  }
}
if (import.meta.main) await checkBuilt();
