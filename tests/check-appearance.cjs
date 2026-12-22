const assert = require("node:assert/strict");

async function checkRubyArt(image, scene) {
  await image.waitFor();
  assert.equal(await image.getAttribute("alt"), "");
  await image.evaluate((img) => img.decode());
  assert.ok((await image.getAttribute("src")).includes(scene + "-ruby"));
  return image.boundingBox();
}

// Check the hit areas, not only the glyphs. A badge must never move a tab.
async function checkDock({ page, id }, theme) {
  await page.goto("/home");
  await page.evaluate(
    ({ id, theme }) => localStorage.setItem("c2t.appearance." + id, theme),
    { id, theme },
  );

  for (const language of ["th", "en", "zh"]) {
    await page.evaluate((value) => {
      localStorage.setItem("cuw.lang", value);
      localStorage.setItem("c2t.languageConfirmed", value);
    }, language);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator(`html[data-member-theme="${theme}"]`).waitFor();
    assert.equal(
      await page.locator("html").getAttribute("data-appearance"),
      theme === "classic" ? "classic" : "modern",
    );
    await page
      .locator(
        `html:lang(${language}) .member-dock a[aria-describedby="member-chat-unread"]`,
      )
      .waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 402, 768, 1023]) {
      await page.setViewportSize({ width, height: 844 });
      // Let Chrome finish reflowing the previous tablet width before measuring.
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
      const boxes = await page.locator(".member-dock a").evaluateAll((links) =>
        links.map((link) => {
          const rect = link.getBoundingClientRect();
          const icon = link.querySelector("svg").getBoundingClientRect();
          const label = link
            .querySelector(".k-tabbar-link-icon + span")
            .getBoundingClientRect();
          const badge = link
            .querySelector(".member-dock-badge")
            ?.getBoundingClientRect();
          return {
            width: rect.width,
            bottom: rect.bottom,
            badgeFits:
              badge &&
              badge.top >= rect.top &&
              badge.right <= rect.right &&
              badge.bottom < label.top,
            labelCenter: label.x + label.width / 2,
            labelTop: label.top,
            height: rect.height,
            center: icon.x + icon.width / 2,
            top: icon.y,
            labelHeight: label.height,
            labelWidth: label.width,
          };
        }),
      );
      const name = [theme, language, width].join(" ");
      assert.equal(boxes.length, 5, name);
      assert.ok(boxes[3].badgeFits, name + " unread badge fits the chat tab");
      for (const [index, tab] of boxes.entries()) {
        assert.ok(Math.abs(tab.width - width / 5) < 1, name + " tab width");
        assert.ok(
          tab.height >= 44 && tab.height === boxes[0].height,
          name + " hit area",
        );
        assert.ok(
          Math.abs(tab.center - ((index + 0.5) * width) / 5) < 1,
          name + " icon centre",
        );
        assert.equal(tab.top, boxes[0].top, name + " aligned icons");
        assert.ok(Math.abs(tab.bottom - 844) < 1, name + " pinned to viewport");
        assert.equal(tab.labelTop, boxes[0].labelTop, name + " aligned labels");
        assert.ok(
          Math.abs(tab.labelCenter - tab.center) < 1,
          name + " caption centre",
        );
        assert.ok(
          tab.labelWidth <= tab.width &&
            tab.labelHeight === boxes[0].labelHeight,
          name + " label fit",
        );
      }
    }
  }
  // A narrow desktop window still supports hover. Check spacing and feedback
  // on each target, without treating its date or neighbour as a second button.
  await page.setViewportSize({ width: 732, height: 810 });
  const background = (target) =>
    target.evaluate((el) => getComputedStyle(el).backgroundColor);
  const date = page.locator(".home-date").first();
  const transparent = "rgba(0, 0, 0, 0)";
  assert.equal(await background(date), transparent);
  for (const target of [
    page.locator(".home-date-row").first(),
    page.locator(".home-shortcuts a").first(),
  ]) {
    const normal = await background(target);
    await target.hover();
    await page.waitForFunction(
      ([el, bg]) => getComputedStyle(el).backgroundColor !== bg,
      [await target.elementHandle(), normal],
    );
    const style = await target.evaluate((el) => {
      const css = getComputedStyle(el);
      return [
        parseFloat(css.borderTopLeftRadius),
        parseFloat(css.paddingInlineStart),
      ];
    });
    assert.ok(
      style[0] >= 8 && style[1] >= 6,
      theme + " rounded and inset hover",
    );
    assert.equal(await background(date), transparent);
    await page.mouse.move(2, 2);
    await page.waitForFunction(
      ([el, bg]) => getComputedStyle(el).backgroundColor === bg,
      [await target.elementHandle(), normal],
    );

    // Scrolling cancels the touch. No pressed state should stick to the row.
    const touch = { pointerType: "touch", isPrimary: true };
    await target.dispatchEvent("pointerdown", touch);
    assert.notEqual(await background(target), normal);
    await target.dispatchEvent("pointercancel", touch);
    await page.waitForFunction(
      ([el, bg]) => getComputedStyle(el).backgroundColor === bg,
      [await target.elementHandle(), normal],
    );
  }
  await page.setViewportSize({ width: 1024, height: 844 });
  assert.ok(await page.locator(".member-dock").isHidden());
  assert.ok(await page.locator(".member-top-bar nav").isVisible());
}

module.exports = async function checkAppearance(browser, member, screenshot) {
  const { page, context, id } = await member(browser, "Theme", { width: 390 });
  const other = await member(browser, "DifferentTheme", { width: 320 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const active = (tab, theme) =>
    tab.locator(`html[data-member-theme="${theme}"]`).waitFor();
  const choice = (name) => page.getByRole("radio", { name, exact: true });
  const themeKey = "c2t.appearance." + id;
  const cookiesA = await context.cookies();
  const cookiesB = await other.context.cookies();
  try {
    for (const theme of ["modern", "classic", "ruby"])
      await checkDock(other, theme);
    await page.goto("/account");
    const shortcut = page.getByRole("button", { name: /App theme/ });
    const sheet = page.getByRole("dialog", { name: "App theme" });
    await shortcut.click();
    assert.ok(await choice("Modern").isChecked());
    const rubyName = "Ruby";
    assert.equal(await sheet.getByRole("radio").count(), 3);
    await sheet.getByText(rubyName, { exact: true }).click();
    await active(page, "ruby");
    assert.ok(await choice(rubyName).isChecked());
    await screenshot(page, "appearance-ruby-sheet");
    await sheet.getByText("Classic", { exact: true }).click();
    await active(page, "classic");
    await sheet.getByRole("button", { name: "Done" }).click();
    await page.locator(".member-preferences button:focus").waitFor();
    assert.ok(await shortcut.evaluate((el) => document.activeElement === el));
    assert.match(await shortcut.textContent(), /Classic/);
    await page.reload();
    await shortcut.filter({ hasText: "Classic" }).click();
    await sheet.getByText("Modern", { exact: true }).click();
    await active(page, "modern");
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    assert.match(await shortcut.textContent(), /Modern/);
    assert.equal(new URL(page.url()).pathname, "/account");
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await choice("Modern").waitFor({ state: "attached" });
    assert.ok(await choice("Modern").isChecked());
    await screenshot(page, "appearance-modern");
    const chat = await context.newPage();
    chat.setDefaultTimeout(10000);
    await chat.goto("/chats/rm-concierge");
    const draft = chat.locator("main textarea").first();
    await draft.fill("Unsent message");
    const backdrop = chat.locator(".chat-history > img");
    assert.equal(await backdrop.count(), 0);
    await page
      .locator("label")
      .filter({ has: choice(rubyName) })
      .click();
    await active(chat, "ruby");
    await checkRubyArt(backdrop, "bridge");
    assert.equal(await draft.inputValue(), "Unsent message");
    await page.reload();
    await active(page, "ruby");
    await choice(rubyName).waitFor({ state: "attached" });
    assert.ok(await choice(rubyName).isChecked());
    await screenshot(page, "appearance-ruby");
    await page.goto("/home");
    const hero = page.locator(".home-hero[data-featured]");
    await hero.waitFor();
    const heroImage = hero.locator(".home-art");
    const rubyPicture = await checkRubyArt(heroImage, "roundtable");
    const imageURL = await heroImage.evaluate((img) => img.currentSrc);
    const rubyTitle = await hero.locator("h1").boundingBox();
    assert.ok(rubyTitle.y >= rubyPicture.y + rubyPicture.height);
    assert.ok(await hero.locator(".agenda-date").isVisible());
    assert.match(
      await hero
        .locator(".home-inset")
        .evaluate((el) => getComputedStyle(el).backgroundImage),
      /gradient/,
    );
    await screenshot(page, "home-ruby");
    await page.setViewportSize({ width: 1280, height: 900 });
    // The image and text can reflow on different frames during a resize.
    await page.waitForFunction(() => {
      const card = document.querySelector(".home-hero[data-featured]");
      const art = card?.querySelector(".home-art")?.getBoundingClientRect();
      const info = card?.querySelector(".home-lead")?.getBoundingClientRect();
      return art?.width && info?.width && info.right <= art.left + 1;
    });
    await screenshot(page, "home-ruby-wide");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [route, selector, scene] of [
      ["/programme", ".programme-scenery", "skyline"],
      ["/events", ".programme-scenery", "arrival"],
      ["/group", ".team-cover img", "garden"],
    ]) {
      await page.goto(route);
      await checkRubyArt(page.locator(selector), scene);
      await screenshot(page, scene + "-ruby");
    }
    // Block only the image request, not the Vite module that provides its URL.
    await page.route(imageURL, (route) => route.abort());
    const failed = page.waitForEvent(
      "requestfailed",
      (request) => request.url() === imageURL,
    );
    await page.goto("/home");
    await failed;
    await heroImage.waitFor({ state: "detached" });
    await hero.locator(".home-appointment-actions .member-action").click();
    await page.waitForURL(/\/(programme\/sessions|events)\//);
    await page.unroute(imageURL);
    await page.goto("/account/settings");
    await page
      .locator("label")
      .filter({ has: choice("Classic") })
      .click();
    await active(page, "classic");
    await active(chat, "classic");
    await chat.locator('.chat-history > img[src*="c2t-bridge"]').waitFor();
    assert.equal(await draft.inputValue(), "Unsent message");
    await chat.close();
    await screenshot(page, "appearance-classic");
    await page.reload();
    await choice("Classic").waitFor({ state: "attached" });
    assert.ok(await choice("Classic").isChecked());
    await page.goto("/home");
    const art = page.locator(".home-hero .home-art");
    await art.waitFor();
    await art.evaluate((img) => img.decode());
    const picture = await art.boundingBox();
    const heading = await page.locator(".home-hero h1").boundingBox();
    assert.ok(
      heading.y >= picture.y + picture.height,
      "Classic text is below the picture",
    );
    await screenshot(page, "home-classic");
    // Reuse the same browser storage across two authenticated mock accounts.
    await context.clearCookies();
    await context.addCookies(cookiesB);
    await page.goto("/account/settings");
    await choice("Modern").waitFor({ state: "attached" });
    assert.ok(await choice("Modern").isChecked());
    await context.clearCookies();
    await context.addCookies(cookiesA);
    await page.reload();
    await active(page, "classic");
    await choice("Classic").focus();
    await page.keyboard.press("ArrowLeft");
    await active(page, "modern");
    assert.ok(await choice("Modern").isChecked());
    assert.equal(
      await page.evaluate((k) => localStorage.getItem(k), themeKey),
      "modern",
    );
    await page.evaluate((k) => localStorage.setItem(k, "__proto__"), themeKey);
    await page.addInitScript((k) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === k)
          throw new DOMException("Storage blocked", "SecurityError");
        return original.call(this, key, value);
      };
    }, themeKey);
    await page.reload();
    await choice("Modern").waitFor({ state: "attached" });
    assert.ok(await choice("Modern").isChecked());
    await page
      .locator("label")
      .filter({ has: choice("Classic") })
      .click();
    await active(page, "classic");
    await page.getByText(/Your browser blocked saving it/).waitFor();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.waitForURL("**/home");
    await page.goBack();
    await page.getByText(/Your browser blocked saving it/).waitFor();
    assert.ok(await choice("Classic").isChecked());
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    await page.waitForURL("**/login");
    await active(page, "modern");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await other.context.close();
  }
};
