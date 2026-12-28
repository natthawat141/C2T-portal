import { chromium } from "playwright";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

// Load the actual release bundles, intercept every request, use synthetic
// identities and the browser's test authenticator. Nothing leaves this process.
const root = resolve(process.env.C2T_AUTH_TEST_WEB ?? ".local/portal");
const shots = resolve(".local/launch/auth-ui");
await mkdir(shots, { recursive: true });
for (const surface of ["member", "admin"]) {
  const assets = join(root, surface, "assets");
  for (const filename of await readdir(assets)) {
    if (!filename.endsWith(".js")) continue;
    const js = await readFile(join(assets, filename), "utf8");
    const blocked = [
      "localCode",
      "local-profiles",
      "auth/staff/session",
      "x-office-review-tab",
      "เลือกบัญชีสาธิต",
      "เลือกสมาชิกสาธิต",
      "C2T_SUPABASE_SECRET_KEY",
      "C2T_AUTH_STATE_KEY",
      "sb_secret_",
      "alex@demo.com",
    ];
    for (const name of blocked)
      assert(!js.includes(name), surface + " release contains " + name);
  }
}
const origin = "https://portal.test";
const browser = await chromium.launch({
  channel: process.env.C2T_CHROME || "chrome",
});
const errors = [];
const challenge = Buffer.from("local-auth-ui-challenge-12345678").toString(
  "base64url",
);
const dummySetup = {
  qrCode:
    "data:image/svg+xml;base64," +
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="5" y="5" width="90" height="90" fill="none" stroke="#555"/><text x="50" y="56" font-size="16" text-anchor="middle">TEST</text></svg>',
    ).toString("base64"),
  secret: "TESTONLY-DO-NOT-USE",
};
const config = {
  review: false,
  staffProviderConfigured: true,
  managed: true,
  cooldownSeconds: 60,
};
const available = {
  ...config,
  sms: true,
  google: true,
  apple: true,
  passkey: true,
};
const session = { review: false, user: "demo", name: "Test", contexts: [] };
async function open({
  width = 1366,
  language = "th",
  flags = config,
  admin = false,
  setup = false,
  rateLimit = false,
  failed = false,
} = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height: 850 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
    locale: "th-TH",
  });
  await ctx.addInitScript(
    (lang) => localStorage.setItem("cuw.lang", lang),
    language,
  );
  const p = await ctx.newPage(),
    events = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  let signedIn = false;
  await ctx.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const path = url.pathname;
    if (url.origin !== origin) {
      errors.push("External request blocked");
      return route.abort();
    }
    if (path.startsWith("/api/v1/office/")) {
      const endpoint = path.slice("/api/v1/office/".length);
      const body = request.postDataJSON() ?? {};
      events.push({ endpoint, body });
      const json = (data, status = 200, headers = {}) =>
        route.fulfill({ json: data, status, headers });
      if (endpoint === "auth/config") {
        if (failed) {
          failed = false;
          return json({}, 503);
        }
        return json(flags);
      }
      if (endpoint === "session")
        return signedIn ? json(session) : json({}, 401);
      if (endpoint === "desk") return json([]);
      if (endpoint === "logout") {
        signedIn = false;
        return json({ ok: true });
      }
      if (
        endpoint === "auth/admin/request" ||
        endpoint === "auth/member/request"
      ) {
        if (rateLimit) {
          rateLimit = false;
          return json({}, 429, { "Retry-After": "1" });
        }
        return json({ resendCooldownSeconds: 60 });
      }
      if (endpoint === "auth/member/oauth")
        return json({ url: origin + "/provider/" + body.provider });
      if (endpoint === "auth/admin/verify")
        return json({
          mfaRequired: true,
          ...(setup ? { enrollment: dummySetup } : {}),
        });
      if (endpoint === "auth/admin/mfa") {
        if (body.code !== "012345") return json({}, 401);
        signedIn = true;
        return json(session);
      }
      if (endpoint === "auth/member/verify") {
        if (body.code !== "123456") return json({ message: "NOT FOR UI" }, 401);
        if (body.registerPasskey)
          return json({
            registerPasskey: true,
            options: {
              challenge,
              rp: { id: "portal.test", name: "C2T" },
              user: {
                id: "ZGVtbw",
                name: "member@c2t.test",
                displayName: "Test member",
              },
              pubKeyCredParams: [{ type: "public-key", alg: -7 }],
              authenticatorSelection: {
                residentKey: "required",
                userVerification: "required",
              },
              timeout: 5000,
            },
          });
        return json(session);
      }
      if (endpoint === "auth/member/passkey/request")
        return json({
          options: {
            challenge,
            rpId: "portal.test",
            userVerification: "required",
            timeout: 5000,
          },
        });
      if (
        ["auth/member/passkey/verify", "auth/member/passkey/register"].includes(
          endpoint,
        )
      )
        return json(session);
      errors.push("Unexpected API request " + endpoint);
      return json({}, 404);
    }
    if (path === "/home" || path.startsWith("/provider/"))
      return route.fulfill({
        contentType: "text/html",
        body: "<main>Test complete</main>",
      });
    const file =
      path === "/login"
        ? "member/index.html"
        : path === "/admin/"
          ? "admin/office.html"
          : path.startsWith("/admin/")
            ? path.slice(1)
            : "member" + path;
    if (!/^(member|admin)\/[\w./-]+$/.test(file) || file.includes(".."))
      return route.abort();
    return route.fulfill({ path: join(root, file) });
  });
  await p.goto(origin + (admin ? "/admin/" : "/login"));
  await p.locator("form input[type=email], [role=alert]").first().waitFor();
  return { p, events };
}
async function shot(p, name) {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: join(shots, name + ".png"),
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
const submit = (p) => p.locator("button[type=submit]").click();
const otp = (p) => p.locator("input[type=password]");
async function email(p) {
  await p.locator("input[type=email]").fill("user@c2t.test");
  await submit(p);
  await otp(p).waitFor();
  assert.equal(await otp(p).inputValue(), "");
}
try {
  for (const setup of [false, true]) {
    const { p, events } = await open({
      admin: true,
      setup,
      width: setup ? 320 : 1366,
    });
    await shot(p, setup ? "admin-mobile" : "admin");
    await email(p);
    await otp(p).fill("123456");
    await otp(p).press("Enter");
    await p.getByLabel("รหัส 6 หลักจากแอป").waitFor();
    assert.equal(events.filter((e) => e.endpoint === "session").length, 1);
    assert.equal(await otp(p).inputValue(), "");
    assert.equal(await p.locator(".totp-enrollment").count(), Number(setup));
    if (setup) {
      await p.getByRole("button", { name: /สแกนไม่ได้/ }).click();
      await p.getByText(dummySetup.secret).waitFor();
      assert(
        !(await p.evaluate(
          (s) => JSON.stringify([localStorage, sessionStorage]).includes(s),
          dummySetup.secret,
        )),
      );
    } else {
      await p.getByRole("button", { name: "เปลี่ยนเป็นโหมดกลางคืน" }).click();
    }
    await shot(p, setup ? "admin-enrollment" : "admin-totp-dark");
    await otp(p).fill("000000");
    await submit(p);
    await p.getByRole("alert").waitFor();
    assert.equal(await p.locator(".desk-start").count(), 0);
    await otp(p).fill("012345");
    await submit(p);
    await p.locator(".desk-start").waitFor();
    assert.deepEqual(
      events.findLast((e) => e.endpoint === "auth/admin/mfa").body,
      { code: "012345" },
    );
    await p.context().close();
  }
  for (const [language, width] of [
    ["th", 1366],
    ["en", 375],
    ["zh", 320],
  ]) {
    const { p, events } = await open({ width, language });
    assert.equal(
      await p
        .getByText(/Google|Apple|SMS|WeChat|Passkey|通行密钥|พาสคีย์/)
        .count(),
      0,
    );
    await shot(p, "member-" + language);
    await email(p);
    await shot(p, "member-code-" + language);
    await otp(p).fill("000000");
    await submit(p);
    await p.getByRole("alert").waitFor();
    assert(!(await p.locator("body").innerText()).includes("NOT FOR UI"));
    await otp(p).fill("123456");
    await submit(p);
    await p.waitForURL(origin + "/home");
    assert.deepEqual(
      events.findLast((e) => e.endpoint === "auth/member/verify").body,
      { contact: "user@c2t.test", code: "123456" },
    );
    await p.context().close();
  }
  {
    const { p, events } = await open({
      flags: available,
      language: "en",
      width: 375,
      failed: true,
      rateLimit: true,
    });
    await p.getByRole("button", { name: "Retry" }).click();
    await p.getByRole("button", { name: "Use an SMS code" }).click();
    await p.locator("input[type=tel]").fill("+66812345678");
    await submit(p);
    await p.getByRole("alert").waitFor();
    assert(await p.locator("button[type=submit]").isDisabled());
    await p.getByRole("button", { name: "Request code" }).click();
    await otp(p).waitFor();
    assert.deepEqual(
      events.findLast((e) => e.endpoint === "auth/member/request").body,
      { contact: "+66812345678" },
    );
    await otp(p).fill("123456");
    await submit(p);
    await p.waitForURL(origin + "/home");
    await p.context().close();
  }
  for (const name of ["Google", "Apple"]) {
    const { p } = await open({
      flags: available,
      width: name === "Google" ? 320 : 1366,
      language: "en",
    });
    await shot(p, "member-options-" + name);
    await p.getByRole("button", { name: "Sign in with " + name }).click();
    await p.waitForURL(origin + "/provider/" + name.toLowerCase());
    await p.context().close();
  }
  {
    const { p, events } = await open({ flags: available, language: "en" });
    const devtools = await p.context().newCDPSession(p);
    await devtools.send("WebAuthn.enable");
    await devtools.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await email(p);
    await p.getByRole("switch").click();
    await otp(p).fill("123456");
    await submit(p);
    await p.waitForURL(origin + "/home");
    const created = events.find(
      (e) => e.endpoint === "auth/member/passkey/register",
    ).body.credential;
    assert.equal(created.type, "public-key");
    await p.goto(origin + "/login");
    await p.getByRole("button", { name: "Use a passkey" }).click();
    await p.waitForURL(origin + "/home");
    assert.equal(
      events.find((e) => e.endpoint === "auth/member/passkey/verify").body
        .credential.id,
      created.id,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed isolated release UI with mock identity API: email/SMS, MFA enrollment + challenge, OAuth redirects, virtual passkey, TH/EN/ZH, 320–1366 px.",
  );
  console.log("Screenshots", shots);
} finally {
  await browser.close();
}
