import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { request } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const ip = "127.0.0.1";
const pins = new Map();

// A short-lived certificate, trusted only by this disposable browser.
// The upstream is always the test Nest instance on IPv4 loopback.
export async function makeProxy() {
  const dir = await mkdtemp(join(tmpdir(), "c2t-auth-tls-"));
  const keyFile = join(dir, "key.pem");
  let key, cert;
  try {
    cert = execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=" + ip,
        "-addext",
        "subjectAltName=IP:" + ip,
        "-keyout",
        keyFile,
      ],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    key = await readFile(keyFile);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const spki = new X509Certificate(cert).publicKey.export({
    type: "spki",
    format: "der",
  });
  let port;
  const server = createServer({ key, cert }, (req, res) => {
    if (
      !port ||
      !req.url.startsWith("/") ||
      req.headers.host !== new URL(origin).host
    ) {
      res.writeHead(400).end();
      return;
    }
    const upstream = request(
      {
        hostname: ip,
        port,
        method: req.method,
        path: req.url,
        headers: {
          ...req.headers,
          "x-forwarded-for": ip,
          "x-forwarded-proto": "https",
        },
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  });
  server.listen(0, ip);
  await once(server, "listening");
  const origin = "https://" + ip + ":" + server.address().port;
  pins.set(origin, createHash("sha256").update(spki).digest("base64"));
  return {
    origin,
    connect(url) {
      const target = new URL(url);
      assert(
        target.protocol === "http:" && target.hostname === ip && target.port,
      );
      port = Number(target.port);
    },
    async close() {
      pins.delete(origin);
      const done = once(server, "close");
      server.close();
      server.closeAllConnections();
      await done;
    },
  };
}

const path = "/api/v1/office";
async function checkCookies(ctx, name) {
  const cookies = (await ctx.cookies()).filter((c) =>
    c.name.startsWith("__Secure-c2t-"),
  );
  assert.equal(cookies.length, name ? 1 : 0);
  if (!name) return;
  const cookie = cookies[0];
  assert.equal(cookie.name, "__Secure-c2t-" + name);
  assert(cookie.httpOnly && cookie.secure && cookie.sameSite === "Strict");
  assert.equal(cookie.domain, ip);
  assert.equal(cookie.path, path);
  assert(
    cookie.expires > Date.now() / 1000 &&
      cookie.expires <= Date.now() / 1000 + (name === "attempt" ? 301 : 1801),
  );
}
async function session(page, role) {
  const state = await page.evaluate(async (api) => {
    const response = await fetch(api + "/session");
    return response.ok
      ? (await response.json()).contexts.map((c) => c.role)
      : response.status;
  }, path);
  if (!role) assert.equal(state, 401);
  else assert(Array.isArray(state) && state[0] === role);
}
async function enterCode(page, code) {
  const field = page.locator("input[type=password]");
  await field.waitFor();
  assert(!(await field.inputValue()));
  await field.fill(code).catch(() => {
    throw new Error("Could not enter test code");
  });
  await page.locator("button[type=submit]").click();
}
export async function checkTls({ url, root, email }) {
  assert(pins.has(url));
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
    args: ["--ignore-certificate-errors-spki-list=" + pins.get(url)],
  });
  try {
    for (const staff of [true, false]) {
      const context = await browser.newContext({
        locale: "th-TH",
        reducedMotion: "reduce",
        serviceWorkers: "block",
        viewport: { width: staff ? 1366 : 390, height: 850 },
      });
      await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === url
          ? route.continue()
          : route.abort(),
      );
      await context.addInitScript(() => localStorage.setItem("cuw.lang", "th"));
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(url + (staff ? "/admin/" : "/login"));
      await page.locator("input[type=email]").fill(staff ? root : email);
      await page.locator("button[type=submit]").click();
      await page.locator("input[type=password]").waitFor();
      await checkCookies(context, "attempt");
      await session(page);
      await enterCode(page, "145723");
      if (staff) {
        await page.getByLabel("รหัส 6 หลักจากแอป").waitFor();
        await checkCookies(context, "attempt");
        await session(page);
        await enterCode(page, "791542");
        await page.locator(".work-home, .desk-start").first().waitFor();
      } else {
        await page.waitForURL(url + "/home");
        await page.locator("main").first().waitFor();
      }
      await checkCookies(context, "office");
      await session(page, staff ? "X" : "M");
      if (staff) {
        if (await page.locator(".desk-start").isVisible()) {
          await page.getByRole("button", { name: "ออกจากระบบ" }).click();
        } else {
          await page.locator(".workspace-switch").click();
          await page.getByRole("menuitem", { name: "ออกจากระบบ" }).click();
        }
      } else {
        await page.goto(url + "/account/settings");
        // A member's saved language can override the browser locale.
        const signout = { name: /^(ออกจากระบบ|Sign out|退出登录)$/ };
        await page.getByRole("button", signout).click();
        await page.getByRole("dialog").getByRole("button", signout).click();
      }
      await page.locator("input[type=email]").waitFor();
      await checkCookies(context);
      await session(page);
      await context.close();
    }
    console.log(
      "HTTPS browser sign-in, MFA gate, Secure HttpOnly Strict cookies and sign-out passed for Root and member",
    );
  } finally {
    await browser.close();
  }
}
