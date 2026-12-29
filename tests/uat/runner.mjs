import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { memberAddress, address, sandbox } from "../office/sandbox.mjs";
import { actors, prompt, supervisedPrompt } from "./catalog.mjs";
import {
  create,
  current,
  folder,
  pending,
  read,
  record,
  save,
  update,
} from "./queue.mjs";

const deskUrl = "http://127.0.0.1:3919/";
const allowed = new Set([
  new URL(address).origin,
  new URL(memberAddress).origin,
  "http://127.0.0.1:3918",
]);
const capture = (c) => !["04", "05", "12"].includes(c.flow) && c.id !== "Q14";
function project(r) {
  const c = current(r);
  return {
    run: r.id,
    total: r.queue.length,
    count: r.entries.length,
    id: c?.id,
    supervised: r.supervised,
    waiting: pending(r)?.id,
    prompt: r.supervised ? supervisedPrompt : prompt,
    label: c
      ? c.id + " · " + actors[c.actor] + (c.after ? " · ต่อจาก " + c.after : "")
      : "ส่งผลแล้ว",
    task: c?.task ?? "จบรอบทดลองแล้ว รอหัวหน้าตรวจหลักฐาน",
    capture: c && capture(c),
  };
}
function target(c) {
  const member = c.start.startsWith("/");
  const url = member ? new URL(c.start, memberAddress) : new URL(address);
  url.searchParams.set("as", c.actor);
  if (!member) {
    url.searchParams.set("cohort", "c1");
    url.searchParams.set("view", c.start);
  }
  return url;
}
async function launchCard(ctx, c) {
  const page = await ctx.newPage();
  const url = target(c);
  const state = {
    page,
    cardId: c.id,
    start: Date.now(),
    actorVerified: false,
    origin: url.origin,
  };
  page.setDefaultTimeout(12000);
  await page.setViewportSize(
    c.start.startsWith("/")
      ? { width: 390, height: 820 }
      : { width: 1280, height: 800 },
  );
  page.on("response", async (res) => {
    const { origin, pathname } = new URL(res.url());
    if (
      origin !== state.origin ||
      !/^\/api\/v1\/office\/cohorts\/[^/]+$/.test(pathname) ||
      !res.ok()
    )
      return;
    const data = await res.json().catch(() => null);
    const actor = data?.context?.id;
    state.actorVerified =
      actor === c.actor || (c.id === "M04" && actor === "c2-e1");
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" }).catch(() => {
    state.actorVerified = false;
  });
  return state;
}
async function evidence(app, c, r) {
  const page = app?.page;
  const valid =
    page && !page.isClosed() && new URL(page.url()).origin === app.origin;
  const proof = {
    actorVerified: !!(valid && app.actorVerified),
    seconds: Math.round((Date.now() - app.start) / 1000),
  };
  if (proof.actorVerified && capture(c)) {
    const sensitive = await page
      .locator("body")
      .innerText()
      .then((t) => /https?:\/\/|รหัสยืนยัน|OTP|ลิงก์เชิญ|QR Code/i.test(t))
      .catch(() => true);
    if (!sensitive) {
      const file = c.id + ".png";
      await page.screenshot({
        path: join(folder(r.id), file),
        animations: "disabled",
        maskColor: "#64748b",
        mask: [
          page.locator(
            "canvas,svg[role=img],input[type=password],input[type=email],input[type=tel],input[readonly]:not([role=combobox])",
          ),
        ],
        timeout: 4500,
      });
      proof.image = file;
    }
  }
  return proof;
}
export async function run(queue, pilot, { supervised = false } = {}) {
  await sandbox(async () => {
    const browser = await chromium.launch({
      channel: process.env.C2T_CHROME || "chrome",
      headless: !!pilot,
    });
    let end;
    const stop = new Promise((resolve) => {
      end = () => resolve();
    });
    browser.once("disconnected", end);
    process.once("SIGINT", end);
    process.once("SIGTERM", end);
    try {
      const ctx = await browser.newContext({
        locale: "th-TH",
        reducedMotion: "reduce",
        acceptDownloads: false,
        serviceWorkers: "block",
        viewport: { width: 1200, height: 820 },
      });
      const desk = await ctx.newPage();
      const html = readFileSync(
        new URL("./desk.html", import.meta.url),
        "utf8",
      );
      await ctx.route("**/*", (route) => {
        const request = route.request();
        if (request.url() === deskUrl && request.frame() === desk.mainFrame())
          return route.fulfill({
            contentType: "text/html; charset=utf-8",
            body: html,
          });
        if (
          request.frame().page() !== desk &&
          allowed.has(new URL(request.url()).origin)
        )
          return route.continue();
        return route.abort();
      });
      desk.once("close", end);
      const r = create(
        queue,
        pilot
          ? "Playwright · ตรวจด้วยสคริปต์"
          : supervised
            ? "GUI · ตรวจทีละใบ"
            : "GUI · ผู้ทดลอง",
        { supervised },
      );
      save(r);
      console.log("C2T QA · " + folder(r.id) + "/report.md");
      let app,
        busy = false;
      function command(fn) {
        return async ({ frame }, payload) => {
          if (frame !== desk.mainFrame() || frame.url() !== deskUrl || busy)
            throw Error("ตรวจแท็บและใบงานปัจจุบัน");
          const card = current(read(r.id));
          if (!card) throw Error("ยังไม่มีใบงานให้ทำ");
          busy = true;
          try {
            return await fn(payload, card);
          } finally {
            busy = false;
          }
        };
      }
      await desk.exposeBinding(
        "openTask",
        command(async (id, c) => {
          if (c.id !== id) throw Error("ใบงานเปลี่ยนแล้ว");
          if (!app) app = await launchCard(ctx, c);
          if (app.page.isClosed()) throw Error("ปิดหน้างานแล้ว ให้ลงผลว่าติดเงื่อนไข");
          await app.page.bringToFront();
        }),
      );
      await desk.exposeBinding(
        "finishTask",
        command(async (input, c) => {
          if (app?.cardId !== c.id || input.id !== c.id)
            throw Error("เปิดงานก่อนส่งผล");
          const proof = await evidence(app, c, r);
          const next = update(r.id, (draft) => record(draft, input, proof));
          await app.page.close().catch(() => {});
          app = null;
          console.log(
            c.id + " · " + input.result + " · " + (proof.image ?? "ไม่มีภาพ"),
          );
          return project(next);
        }),
      );
      await desk.exposeBinding("loadCard", ({ frame }) => {
        if (frame !== desk.mainFrame() || frame.url() !== deskUrl)
          throw Error("เปิดจากแท็บ C2T QA เท่านั้น");
        return project(read(r.id));
      });
      await desk.goto(deskUrl);
      await desk
        .locator("#actor")
        .filter({ hasText: current(r).id })
        .waitFor();
      await desk.bringToFront();
      console.log(
        "C2T QA · พร้อมทดลอง " + current(r).id + " · " + queue.length + " ใบงาน",
      );
      if (pilot) await pilot({ desk, app: () => app?.page, r });
      else await stop;
    } finally {
      process.off("SIGINT", end);
      process.off("SIGTERM", end);
      await browser.close();
    }
  }, true);
}
