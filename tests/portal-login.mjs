import assert from "node:assert/strict";

// Only the disposable test API returns a code. The release bundle has no
// automatic sign-in path, even when tested on a loopback address.
export async function signInOnLoopback(page, contact) {
  const origin = new URL(page.url()).origin;
  assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
  await page.locator("input[type=email]").fill(contact);
  const response = page.waitForResponse(
    (r) =>
      r.url().startsWith(origin + "/api/v1/office/auth/") &&
      r.url().endsWith("/request") &&
      r.request().method() === "POST",
  );
  await page.locator("button[type=submit]").click();
  const { localCode } = await (await response).json();
  assert(/^\d{6}$/.test(localCode));
  const otp = page.locator("input[type=password]");
  await otp.waitFor();
  const local = await page.locator('meta[name="c2t-local-workspace"]').count();
  assert((await otp.inputValue()) === (local ? localCode : ""));
  await otp.fill(localCode);
  await page.locator("button[type=submit]").click();
}
