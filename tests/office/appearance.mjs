import assert from "node:assert/strict";

export async function checkAppearance(page, shot) {
  const initial = page.viewportSize();
  const side = page.locator("#office-side");
  const grip = page.getByRole("separator", { name: "ปรับความกว้างเมนูด้านข้าง" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const day = button("เปลี่ยนเป็นโหมดกลางวัน");
  const night = button("เปลี่ยนเป็นโหมดกลางคืน");
  const setWidth = async (width) =>
    page.setViewportSize({ width, height: initial.height });
  const checkWidth = async (width) => {
    await page.locator("#office-side").waitFor();
    await page.waitForFunction(
      (expected) =>
        document.querySelector("#office-side")?.getBoundingClientRect()
          .width === expected,
      width,
      { timeout: 3000 },
    );
    assert.equal(await grip.getAttribute("aria-valuenow"), String(width));
    assert(
      await page
        .locator("main.office-main")
        .evaluate((el) => el.clientWidth >= 675),
    );
  };
  const drag = async (distance) => {
    const box = await grip.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 12 });
    await page.mouse.up();
  };
  await setWidth(1366);
  await checkWidth(222);
  await night.click();
  await day.waitFor();
  const contrast = async () => {
    assert.equal(
      await page.locator("html").getAttribute("data-mantine-color-scheme"),
      "dark",
    );
    const matches = await page
      .locator(".office-app, .head, .side")
      .evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backgroundColor),
      );
    assert(
      matches.length >= 2 && matches.every((c) => /^rgb\(\d{1,2},/.test(c)),
      JSON.stringify(matches),
    );
  };
  await contrast();
  await drag(70);
  await checkWidth(292);
  await shot(page, "night");
  await page.reload();
  await page.locator(".work-home").waitFor();
  await checkWidth(292);
  await contrast();
  await drag(-200);
  await checkWidth(55);
  assert(await day.isVisible());
  await shot(page, "rail");
  await grip.press("Enter");
  await checkWidth(292);
  await grip.press("ArrowLeft");
  await checkWidth(280);
  await grip.press("Home");
  await checkWidth(55);
  await drag(211);
  await checkWidth(266);
  await button("ย่อเมนู").click();
  await button("ขยายเมนู").click();
  await checkWidth(266);
  await setWidth(973);
  await grip.press("End");
  await checkWidth(282);
  await page.waitForFunction(
    () => localStorage.getItem("office.nav.width") === "282",
  );
  await shot(page, "tablet");
  await setWidth(390);
  await button("เปิดเมนู").click();
  await day.click({ trial: true });
  assert.equal(await grip.count(), 0);
  const drawer = await page
    .getByRole("dialog", { name: "เมนู", exact: true })
    .boundingBox();
  assert(drawer && Math.abs(drawer.x) < 1 && drawer.width < 390);
  await shot(page, "mobile-menu");
  await day.click();
  await night.click();
  await page.keyboard.press("Escape");
  await side.waitFor({ state: "hidden" });
  await shot(page, "night-mobile");
  await setWidth(initial.width);
  await checkWidth(282);
  await grip.dblclick();
  await checkWidth(222);
  await day.click();
  await night.waitFor();
  await shot(page, "day");
  assert.equal(
    await page.locator("html").getAttribute("data-mantine-color-scheme"),
    "light",
  );
  console.log(
    "OK · Workspace night mode, drag, collapse, keyboard, tablet, mobile drawer, restore on reload",
  );
}
