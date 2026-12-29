import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

// Exercise a built member app against a fully intercepted HTTPS origin.
// No real accounts, email, provider, cookies or deployment are needed.
const root = resolve(
  process.env.C2T_WELCOME_TEST_WEB ?? ".local/portal/member",
);
const shots = resolve(process.env.SHOT_DIR ?? ".local/launch/welcome-ui");
const review = process.argv.includes("--review");
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.C2T_CHROME || "chrome",
});
const origin = "https://portal.test";
const token = randomBytes(32).toString("base64url");
const invitation = "/#invite=" + token;
const email = "learner@example.test";
const errors = [];
const cohort = {
  id: "c2",
  label: "C2T รุ่นที่ 2",
  course: "C2T",
  number: 2,
  features: [],
};
const current = {
  id: "c2-e7",
  grant: "c2-e7",
  role: "M",
  name: "Test learner",
  cohort: "c2",
  actions: ["member.profile"],
  pages: [],
};
const first = { ...current, id: "c1-e5", grant: "c1-e5", cohort: "c1" };
const session = {
  review,
  user: "m1",
  name: current.name,
  contexts: [current, first],
};

async function open({
  width = 1366,
  language = "th",
  path = invitation,
  failure = 0,
  revoke = false,
  named = false,
} = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height: width > 800 ? 850 : 740 },
    reducedMotion: "reduce",
    colorScheme: named && width === 320 ? "dark" : "light",
    serviceWorkers: "block",
  });
  await ctx.addInitScript((lang) => {
    localStorage.setItem("cuw.lang", lang);
    if (!sessionStorage.getItem("c2t.member.enrollment"))
      sessionStorage.setItem("c2t.member.enrollment", "c1-e5");
  }, language);
  const p = await ctx.newPage();
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => errors.push(e.message));
  const calls = [];
  let signedIn = false;
  let reviewed = false;
  let profile = {
    displayName: current.name,
    registeredName: current.name,
    organization: "",
    position: "",
    location: "",
    profileBio: "",
    birthDate: null,
    visibility: "hidden",
    avatarUrl: "",
    preferredLanguage: language,
    cohortLabel: cohort.label,
    tierLabel: "C2T",
  };
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (
      url.origin !== origin ||
      url.search.includes(token) ||
      req.headers().referer?.includes(token)
    ) {
      errors.push("Unexpected origin or exposed invitation");
      return route.abort();
    }
    if (!url.pathname.startsWith("/api/v1/office/")) {
      if (req.isNavigationRequest() && url.pathname === "/home" && signedIn)
        return route.fulfill({
          contentType: "text/html",
          body: "<main>Signed in</main>",
        });
      if (req.isNavigationRequest())
        return route.fulfill({ path: join(root, "index.html") });
      if (!/^\/[\w./-]+$/.test(url.pathname) || url.pathname.includes(".."))
        return route.abort();
      return route.fulfill({ path: join(root, url.pathname) });
    }
    const key = url.pathname.slice("/api/v1/office/".length);
    const data = req.postDataJSON() ?? {};
    calls.push(key);
    const send = (json, status = 200, headers = {}) =>
      route.fulfill({ json, status, headers });
    if (
      key.startsWith("welcome/") &&
      (req.method() !== "POST" || data.token !== token)
    )
      errors.push("Bad welcome request");
    if (key === "welcome/preview") {
      if (failure) {
        const status = failure;
        failure = 0;
        return send({ message: "hidden error" }, status);
      }
      return send({
        cohortName: cohort.label,
        ...(named
          ? { kind: "named", nameHint: "ล•••" }
          : { emailHint: "l••••••@example.test" }),
        expiresAt: "2030-01-02T03:04:05Z",
      });
    }
    if (key === "welcome/request") {
      if (data.phone) errors.push("Phone sent before verification");
      if (data.email === "busy@example.test")
        return send({}, 429, { "Retry-After": "1" });
      return data.email === email
        ? send({ resendCooldownSeconds: 1, localCode: "123456" })
        : send({}, 422);
    }
    if (key === "welcome/verify") {
      if (revoke) return send({}, 410);
      if (data.email !== email || data.code !== "123456") return send({}, 401);
      profile.contactDetails = { email, phone: data.phone };
      if (named) {
        if (data.language !== language)
          errors.push("Wrong invitation language");
        return send({ pendingReview: true });
      }
      signedIn = true;
      return send(session);
    }
    if (key === "session")
      return signedIn
        ? send({ ...session, contexts: [first, current] })
        : send({}, 401);
    if (key === "auth/config") return send({ review, managed: true });
    if (key === "accounts" && review) return send([current]);
    if (key === "auth/member/request" && (review || named)) {
      if (data.contact !== email) return send({}, 422);
      return send({ localCode: "123456", resendCooldownSeconds: 1 });
    }
    if (key === "auth/member/verify" && (review || named)) {
      if (data.contact !== email || data.code !== "123456")
        return send({}, 401);
      if (named && !reviewed) return send({}, 403);
      signedIn = true;
      return send({ ...session, setupProfile: named });
    }
    if (
      key.startsWith("cohorts/") &&
      req.headers()["x-office-grant"] !== current.grant
    )
      errors.push("Wrong grant");
    if (key === "cohorts/c2")
      return send({
        context: current,
        cohort,
        people: [
          {
            id: current.id,
            name: profile.displayName,
            memberId: "m1",
            language,
            status: "approved",
            contact: email,
            hours: "09:00–17:00",
            preferred: "Email",
          },
        ],
        notices: [],
        teams: [],
        invites: [],
        meetings: [],
        cases: [],
        chat: { threads: [], contacts: [] },
      });
    if (key === "cohorts/c2/guide/member") return send({ rows: [] });
    if (key === "cohorts/c2/member-profile") {
      if (req.method() === "POST") {
        if (data.registeredName || data.memberId || data.contact)
          errors.push("Identity fields changed in profile editor");
        profile = { ...profile, ...data };
      }
      return send(profile);
    }
    errors.push("Unexpected request " + key);
    return send({}, 404);
  });
  await p.goto(origin + path);
  return {
    p,
    calls,
    approve: () => {
      reviewed = true;
    },
  };
}
async function shot(p, name) {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: join(shots, (review ? "review-" : "") + name + ".png"),
    fullPage: true,
    animations: "disabled",
  });
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    name + " overflow",
  );
}
const submit = (p) => p.locator("form button[type=submit]").click();
async function safe(p) {
  assert(
    await p.evaluate(
      (secret) =>
        !JSON.stringify([
          location.href,
          history.state,
          localStorage,
          sessionStorage,
          document.body.textContent,
        ]).includes(secret),
      token,
    ),
    "Invitation visible after navigation",
  );
}
try {
  for (const [width, language, pending] of [
    [390, "th", "รอทีมงานอนุมัติ"],
    [320, "en", "Waiting for approval"],
    [1366, "zh", "等待团队审核"],
  ]) {
    const { p, calls, approve } = await open({ width, language, named: true });
    const login = p.locator("#invite-email");
    await login.waitFor();
    await p.getByText("ล•••", { exact: true }).waitFor();
    await safe(p);
    await shot(p, "named-welcome-" + width);
    if (language === "th") {
      await login.fill("invalid@example.test");
      await submit(p);
      await p
        .getByRole("alert")
        .filter({ hasText: /ตรวจสอบอีเมลส่วนตัว/ })
        .waitFor();
      await p.locator("#invite-phone").fill("+66 81-234-5678");
    }
    await login.fill(email);
    await submit(p);
    const otp = p.locator("#invite-code");
    await otp.waitFor();
    assert.equal(await otp.inputValue(), review ? "123456" : "");
    await otp.fill("123456");
    await submit(p);
    const title = p.getByRole("heading", { name: pending });
    await title.waitFor();
    await safe(p);
    assert.equal(await p.locator("form").count(), 0);
    assert.equal(await p.getByText(email, { exact: false }).count(), 0);
    assert(calls.every((key) => key.startsWith("welcome/")));
    await shot(p, "named-review-" + width);
    if (language === "th") {
      await p.getByRole("link", { name: "ไปหน้าเข้าสู่ระบบ" }).click();
      approve();
      await p.locator("#member-login").fill(email);
      await submit(p);
      await p.locator("#member-otp").fill("123456");
      await submit(p);
      await p.locator("#profile-displayName").waitFor();
      assert.equal(new URL(p.url()).search, "?welcome=1");
      assert.equal(await p.locator("#contact-email").inputValue(), email);
      assert.equal(
        await p.locator("#contact-phone").inputValue(),
        "+66812345678",
      );
      assert(!calls.includes("cohorts/c1"));
    }
    await p.context().close();
  }
  for (const [width, language] of [
    [1366, "th"],
    [320, "en"],
    [390, "th"],
    [768, "zh"],
  ]) {
    const { p, calls } = await open({ width, language });
    const login = p.locator("#invite-email");
    await login.waitFor();
    await safe(p);
    assert.deepEqual(calls, ["welcome/preview"]);
    assert.equal(await login.inputValue(), "");
    assert.equal(
      await p.locator("body").getByText(email, { exact: true }).count(),
      0,
    );
    await shot(p, "welcome-" + width);
    if (language === "en") {
      await login.fill(email);
      await p.locator(".c2t-entry-bar button").click();
      await p
        .getByRole("dialog")
        .getByRole("button", { name: /简体中文/ })
        .click();
      await p.getByRole("heading", { name: "欢迎加入 C2T" }).waitFor();
      assert.equal(await login.inputValue(), email);
      await p.reload();
      await p.getByRole("heading", { name: "Activate your account" }).waitFor();
      await safe(p);
      assert.equal(calls.filter((k) => k === "welcome/preview").length, 1);
    }
    if (language !== "th") {
      await p.context().close();
      continue;
    }
    const phone = p.locator("#invite-phone");
    const otp = p.locator("#invite-code");
    if (width === 1366) {
      await login.fill("wrong@example.test");
      await phone.fill("12345");
      await submit(p);
      await p.getByRole("alert").waitFor();
      assert.deepEqual(calls, ["welcome/preview"]);
      await phone.fill("+66 (81) 234-5678");
      await submit(p);
      await p.getByText(/ตรวจสอบอีเมลให้ตรง/).waitFor();
      await login.fill("busy@example.test");
      await submit(p);
      await p.getByText(/ลองหลายครั้ง/).waitFor();
    }
    await login.fill(email);
    await submit(p);
    await otp.waitFor();
    assert.equal(await otp.inputValue(), review ? "123456" : "");
    await safe(p);
    await shot(p, "verify-" + width);
    await otp.fill("999999");
    await otp.press("Enter");
    await p.getByText(/รหัสไม่ถูกต้อง/).waitFor();
    assert.equal(await otp.inputValue(), "");
    await otp.fill("123456");
    await otp.press("Enter");
    await p.locator("#profile-displayName").waitFor();
    await safe(p);
    assert.equal(await p.locator("#contact-email").inputValue(), email);
    assert.equal(
      await p.locator("#contact-phone").inputValue(),
      width === 1366 ? "+66812345678" : "",
    );
    assert(!calls.includes("cohorts/c1"));
    await shot(p, "setup-" + width);
    await p.locator("#profile-displayName").fill("ลลิตา ทดสอบ");
    await p.locator("#profile-organization").fill("C2T Test");
    await p.locator("#contact-phone").fill("0812345678");
    await p.locator("#contact-email").fill("contact@example.test");
    await p.getByRole("button", { name: "บันทึกโปรไฟล์" }).click();
    await p.getByText("บันทึกโปรไฟล์แล้ว", { exact: true }).waitFor();
    await p.reload();
    await p.locator("#profile-displayName").waitFor();
    assert.equal(
      await p.locator("#contact-email").inputValue(),
      "contact@example.test",
    );
    assert.equal(await p.locator("#contact-phone").inputValue(), "0812345678");
    await p.goto(origin + "/account");
    await p.getByRole("heading", { name: "ลลิตา ทดสอบ" }).waitFor();
    await shot(p, "account-" + width);
    await p.getByRole("link", { name: "แก้ไขโปรไฟล์" }).click();
    assert.equal(
      await p.locator("#profile-organization").inputValue(),
      "C2T Test",
    );
    await p.getByRole("link", { name: "ยกเลิก" }).click();
    await p.getByRole("link", { name: "การติดต่อจาก RM" }).click();
    await p.locator("input[name=hours]").waitFor();
    await p.goto(origin + "/account/settings");
    await p.getByRole("link", { name: "แก้ไขโปรไฟล์" }).click();
    await p.getByRole("heading", { name: "แก้ไขโปรไฟล์" }).waitFor();
    await p.getByRole("link", { name: "ยกเลิก" }).click();
    await p.getByRole("heading", { name: "ตั้งค่า", exact: true }).waitFor();
    await p.context().close();
  }
  {
    const { p, calls } = await open({ path: "/#invite=invalid", width: 320 });
    await p.getByRole("alert").waitFor();
    assert.equal(new URL(p.url()).hash, "");
    assert.deepEqual(calls, []);
    await p.context().close();
  }
  {
    const { p, calls } = await open({ revoke: true, width: 390 });
    await p.locator("#invite-email").fill(email);
    await p.locator("#invite-phone").fill("081-234-5678");
    await submit(p);
    await p.getByRole("button", { name: "ขอรหัสใหม่", exact: true }).click();
    await p.getByRole("button", { name: "แก้ไขข้อมูล" }).click();
    assert.equal(await p.locator("#invite-phone").inputValue(), "081-234-5678");
    await submit(p);
    await p.locator("#invite-code").fill("123456");
    await submit(p);
    await p.getByRole("alert").waitFor();
    await p.getByRole("link", { name: /เข้าสู่ระบบ/ }).waitFor();
    assert.equal(calls.filter((k) => k === "welcome/request").length, 3);
    assert.equal(calls.filter((k) => k === "session").length, 0);
    await p.context().close();
  }
  for (const failure of [409, 410, 503]) {
    const { p } = await open({ width: 320, failure });
    await p.getByRole("alert").waitFor();
    await safe(p);
    await shot(p, "error-" + failure);
    if (failure === 503) {
      await p.getByRole("button", { name: "ลองใหม่" }).click();
      await p.locator("#invite-email").waitFor();
    }
    await p.context().close();
  }
  if (review) {
    const { p, calls } = await open({ path: "/login", width: 390 });
    await p.locator('a[href="/home?as=c2-e7"]').waitFor();
    await shot(p, "picker");
    const signIn = p.getByRole("link", { name: "เข้าสู่ระบบด้วยอีเมล" });
    await signIn.click();
    await p.getByRole("link", { name: "กลับไปเลือกสมาชิกสาธิต" }).click();
    await signIn.click();
    await p.locator("#member-login").fill(email);
    await shot(p, "email-sign-in");
    await submit(p);
    assert.equal(await p.locator("#member-otp").inputValue(), "123456");
    await submit(p);
    await p.getByText("Signed in").waitFor();
    assert(
      calls.includes("auth/member/request") &&
        calls.includes("auth/member/verify"),
    );
  } else {
    const { p } = await open({ path: "/login" });
    await p.locator("#member-login").waitFor();
    await shot(p, "login");
    await p.getByRole("link", { name: /เปิดบัญชีด้วยลิงก์เชิญ/ }).click();
    await p.getByRole("heading", { name: "เปิดบัญชีผู้เรียน" }).waitFor();
    await p.getByRole("link", { name: /เข้าสู่ระบบ/ }).click();
    await p.locator("#member-login").waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed named invitation, pending review, post-approval login, email invitation, OTP, enrollment selection, private profile and RM navigation using intercepted member API.",
    review ? "Review" : "Portal",
  );
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
