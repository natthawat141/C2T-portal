// Use the isolated member + staff origins and the real Nest DB from check-operations.
const assert = require("node:assert/strict");
module.exports = async function checkQr({
  db,
  server,
  pageFor,
  headersFor,
  button,
  capture,
  post,
  lead,
}) {
  const base = server.memberUrl;
  const adminApi = base + "api/v1/admin/cohorts/sim/classroom/qr/";
  const api = base + "api/v1/community/qr/";
  const sessionId = "in-session";
  await db.programmeSession.create({
    data: {
      id: sessionId,
      cohortId: "sim",
      title: "China–Thailand Forum",
      venue: "Bangkok",
      description: "QA",
      publishedAt: new Date(Date.now() - 7200000),
      startsAt: new Date(Date.now() - 1800000),
      endsAt: new Date(Date.now() + 3600000),
    },
  });
  await db.member.updateMany({
    where: { id: { in: ["m80", "m81"] } },
    data: { profile: { visibility: "members_only" } },
  });
  const staff = await pageFor("programme");
  const first = await pageFor("p80", false);
  const second = await pageFor("p81", false);
  const privateMember = await pageFor("p82", false);
  const code = async (page) => page.locator(".c2t-qr-code svg").screenshot();
  const scan = async (page, buffer) =>
    page
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "qr.png", mimeType: "image/png", buffer });
  const body = async (page, path, data) => {
    const response = await page.request.post(path, {
      data,
      headers: headersFor(page),
    });
    assert.equal(response.status(), 201);
    return response.json();
  };
  await post(lead, adminApi + "class", { sessionId }, 403);
  await post(staff, adminApi + "class", { sessionId: "past" }, 409);
  await staff.goto(
    server.adminUrl + "?view=attendance&cohort=sim&session=" + sessionId,
  );
  await button(staff, "แสดง QR คาบเรียน");
  const classCode = await code(staff);
  await capture(staff, "qr-class");
  await first.goto(base + "account/qr");
  await code(first);
  await capture(first, "qr-student");
  // Feed the classroom image to a MediaStream without opening physical hardware.
  await first.evaluate(async (png) => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(10);
      window.testCamera = stream.getVideoTracks()[0];
      ctx.drawImage(image, 0, 0);
      return stream;
    };
  }, classCode.toString("base64"));
  await button(first, "สแกน QR ห้องเรียน");
  await first.getByRole("button", { name: "ยืนยันเข้าเรียน" }).waitFor();
  assert.equal(
    await first.evaluate(() => window.testCamera.readyState),
    "ended",
  );
  await first.evaluate(() => {
    delete navigator.mediaDevices.getUserMedia;
  });
  await capture(first, "qr-confirm");
  const count = () => db.classAttendance.count({ where: { sessionId } });
  assert.equal(await count(), 0);
  await button(first, "ยืนยันเข้าเรียน");
  await first
    .getByRole("dialog")
    .getByText("เช็กชื่อสำเร็จ", { exact: true })
    .waitFor();
  await button(first, "เสร็จสิ้น");
  assert.equal(await count(), 1);
  await button(first, "สแกน QR ห้องเรียน");
  await scan(first, classCode);
  await first.getByText(/มีผลเช็กชื่ออยู่แล้ว/).waitFor();
  await button(first, "เสร็จสิ้น");
  assert.equal(await count(), 1);
  const closed = staff.waitForResponse(
    (res) => res.url().endsWith("/qr/close") && res.ok(),
  );
  await button(staff, "ปิดหน้าจอ QR");
  await closed;
  assert.equal(await db.portalQr.count({ where: { purpose: "class" } }), 0);
  await second.goto(base + "account/qr");
  const studentCode = await code(second);
  await lead.goto(
    base + "admin?view=attendance&cohort=sim&session=" + sessionId,
  );
  await button(lead, "สแกน QR ผู้เรียน");
  await scan(lead, studentCode);
  await lead.getByRole("heading", { name: "Member 82" }).waitFor();
  assert.equal(await count(), 1);
  await capture(lead, "qr-staff");
  await button(lead, "ยืนยันมาเรียน");
  await lead.getByText("เช็กชื่อสำเร็จ", { exact: true }).waitFor();
  await second.getByText("เช็กชื่อสำเร็จ", { exact: true }).waitFor();
  assert.equal(await count(), 2);
  const audit = await db.staffAction.findMany({
    where: { permission: "ATT03", action: { startsWith: "attendance.qr." } },
  });
  assert.deepEqual(audit.map((a) => a.entityId).sort(), ["p80", "p81"]);
  await privateMember.goto(base + "account/qr?mode=friend");
  await privateMember.getByText("คุณซ่อนโปรไฟล์อยู่").waitFor();
  await capture(privateMember, "qr-private");
  await privateMember.getByRole("link", { name: "ตั้งค่าการมองเห็น" }).click();
  await privateMember
    .locator('header a[href="/account/qr?mode=friend"]')
    .click();
  await privateMember.getByText("คุณซ่อนโปรไฟล์อยู่").waitFor();
  await second.locator("a[href*='mode=friend']").click();
  const friendCode = await code(second);
  await capture(second, "qr-friend");
  await first.locator("a[href*='mode=friend']").click();
  await button(first, "สแกน QR เพื่อน");
  await scan(first, studentCode);
  await first.getByText("กรุณาใช้ QR จากหน้าเพิ่มเพื่อน").waitFor();
  await button(first, "สแกนอีกครั้ง");
  await scan(first, friendCode);
  await first.getByRole("heading", { name: "Member 82" }).waitFor();
  assert.equal(await db.memberConnection.count(), 0);
  await button(first, "เพิ่มเพื่อน");
  await first.getByText("ส่งคำขอแล้ว", { exact: true }).waitFor();
  await second.getByRole("link", { name: "ดูคำขอเป็นเพื่อน" }).click();
  await button(second, "ยอมรับ");
  await second
    .getByRole("button", { name: "ยอมรับ" })
    .waitFor({ state: "hidden" });
  assert.equal((await db.memberConnection.findFirstOrThrow()).state, "friends");
  // The same friend relationship gates links in the profile detail response.
  const community = base + "api/v1/community/";
  const saveLinks = (
    links,
    visibility = "members_only",
    socialAudience = "friends",
  ) =>
    second.request.put(community + "profile", {
      headers: headersFor(second),
      data: {
        displayName: "Member 82",
        contactDetails: {
          phone: "+12025550123",
          email: "private@example.test",
        },
        organization: "QA Studio",
        position: "CEO",
        location: "Bangkok",
        profileBio: "Member bio",
        bioAudience: socialAudience,
        locationAudience: socialAudience,
        birthDate: null,
        preferredLanguage: "th",
        visibility,
        socialAudience,
        socialLinks: links,
      },
    });
  const shared = [
    { platform: "linkedin", url: "https://www.linkedin.com/in/c2t-demo" },
  ];
  const detail = async (viewer) =>
    (await viewer.request.get(community + "members/m81")).json();
  assert.equal(
    (
      await saveLinks([
        { platform: "linkedin", url: "https://example.org/in/other" },
      ])
    ).status(),
    422,
  );
  assert.ok((await saveLinks(shared)).ok());
  assert.deepEqual((await detail(first)).socialLinks, shared);
  assert.equal((await detail(first)).position, "CEO");
  assert.equal((await detail(first)).contactDetails, undefined);
  const strangerView = await detail(privateMember);
  for (const key of [
    "socialLinks",
    "profileBio",
    "organization",
    "position",
    "location",
  ]) {
    assert.equal(strangerView[key], undefined, key);
  }
  const directory = await (
    await first.request.get(community + "members")
  ).json();
  assert.ok(
    !directory.some(
      (item) => "socialLinks" in item || "contactDetails" in item,
    ),
  );
  assert.ok((await saveLinks(shared, "members_only", "hidden")).ok());
  const friendView = await detail(first);
  for (const key of [
    "socialLinks",
    "profileBio",
    "organization",
    "position",
    "location",
  ]) {
    assert.equal(friendView[key], undefined, key);
  }
  const hiddenWork = await (
    await first.request.get(community + "members")
  ).json();
  assert.ok(!JSON.stringify(hiddenWork).includes("QA Studio"));
  assert.ok((await saveLinks(shared, "hidden", "members_only")).ok());
  assert.equal(
    (await first.request.get(community + "members/m81")).status(),
    404,
  );
  assert.ok((await saveLinks(shared, "members_only", "members_only")).ok());
  assert.deepEqual((await detail(privateMember)).socialLinks, shared);
  const unscoped = await second.request.post(api + "issue", {
    data: { purpose: "friend" },
    headers: { Origin: new URL(base).origin },
  });
  assert.equal(unscoped.status(), 409);
  assert.equal((await unscoped.json()).code, "ENROLLMENT_CHANGED");
  const friend = await body(second, api + "issue", { purpose: "friend" });
  await post(second, api + "friend", { code: friend.code }, 409);
  await post(privateMember, api + "friend", { code: friend.code }, 404);
  await post(
    lead,
    adminApi + "student",
    { code: friend.code, sessionId, confirm: true },
    404,
  );
  await db.memberConnection.updateMany({
    data: { state: "blocked", actorId: "p81" },
  });
  await post(first, api + "friend", { code: friend.code }, 404);
  assert.equal(
    (await first.request.get(community + "members/m81")).status(),
    404,
  );
  assert.ok((await saveLinks([])).ok());
  assert.deepEqual(
    (await (await second.request.get(community + "profile")).json())
      .socialLinks,
    [],
  );
  const token = await body(staff, adminApi + "class", { sessionId });
  await db.classAttendance.create({
    data: { sessionId, enrollmentId: "p82", status: "excused" },
  });
  assert.equal(
    (
      await body(privateMember, api + "class", {
        code: token.code,
        confirm: true,
      })
    ).status,
    "excused",
  );
  await db.portalQr.updateMany({ data: { expiresAt: new Date(0) } });
  await post(first, api + "class", { code: token.code, confirm: true }, 404);
  const live = await body(staff, adminApi + "class", { sessionId });
  await db.staffGrant.updateMany({
    where: { administratorId: "programme" },
    data: { endsAt: new Date(0) },
  });
  await post(first, api + "class", { code: live.code, confirm: true }, 403);
  for (const [lang, width] of [
    ["zh", 360],
    ["en", 320],
  ]) {
    await second.setViewportSize({ width, height: 700 });
    await second.addInitScript((lang) => {
      localStorage.setItem("cuw.lang", lang);
      localStorage.setItem("c2t.languageConfirmed", lang);
    }, lang);
    await second.goto(base + "account/qr");
    await code(second);
    await second
      .getByRole("heading", {
        name: lang === "zh" ? "我的二维码" : "My QR code",
      })
      .waitFor();
    await capture(second, "qr-" + lang);
  }
  console.log(
    "Verified QR check-in in both directions, duplicates, time limits, revoked issuer, protected results, hidden and blocked profiles, friend request and acceptance.",
  );
};
