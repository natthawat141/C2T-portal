import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export const networkProfile = (page) =>
  page.locator("main.office-main .network-profile");

const backToList = (page) =>
  networkProfile(page).getByRole("button", {
    name: "กลับไปยังรายการ",
    exact: true,
  });

export async function expectNetworkPage(page) {
  await backToList(page).waitFor();
  assert.equal(
    await page.locator(".mantine-Drawer-content:visible").count(),
    0,
  );
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.locator("[data-network-id]:visible").count(), 0);
}

export async function returnToNetworkList(page) {
  await expectNetworkPage(page);
  await backToList(page).click();
  await networkProfile(page).waitFor({ state: "hidden" });
  await page.waitForURL(
    (url) =>
      url.searchParams.get("view") === "network" && !url.searchParams.has("id"),
  );
}

// Reuse the authenticated browser's isolated test session to inspect server
// projections. Invalid cross-role operations must fail even without the UI.
export function office(page) {
  const { origin, hostname, searchParams } = new URL(page.url());
  assert.equal(hostname, "127.0.0.1");
  const headers = { "x-office-grant": searchParams.get("grant"), origin };
  const url = origin + "/api/v1/office/cohorts/" + searchParams.get("cohort");
  async function load() {
    const res = await page.request.get(url, { headers });
    assert.equal(res.status(), 200);
    return res.json();
  }
  async function denied(action, data) {
    const { version } = await load();
    const res = await page.request.post(url + "/actions/network." + action, {
      headers,
      data: { request: randomUUID(), version, data },
    });
    assert(
      [403, 404, 409].includes(res.status()),
      action + ": " + res.status(),
    );
  }
  return { load, denied };
}

export async function checkNetwork({
  root,
  rm,
  a,
  b,
  survey,
  btn,
  nav,
  dlg,
  txt,
  shot,
}) {
  const admin = office(root),
    requester = office(a),
    owner = office(b);
  const members = (d) => d.network.nodes.filter((n) => n.kind === "member");
  const initial = await admin.load();
  const students = members(initial);
  assert.equal(students.length, 2);
  assert(
    students.every((n) =>
      n.cohorts.some((c) => c.id === initial.cohort.id && !c.alumni),
    ),
  );
  const min = students.find((n) => n.name === "มิน ทดสอบ");
  assert(min);
  assert.equal(min.owner, "ออม RM");
  const active = await owner.load();
  const deal = active.deals.find((d) => d.topic === survey && d.contactAllowed);
  assert(deal);
  assert.equal(members(active).length, 0);
  assert(
    active.network.nodes.some(
      (n) => n.kind === "referral" && n.name === min.name,
    ),
  );
  assert(!JSON.stringify(active.network).includes("นิด ทดสอบ"));
  assert.deepEqual((await office(rm).load()).network.nodes, []);
  await office(rm).denied("save", { name: "ทดสอบ", topic: "ทดสอบ" });

  const name = "หลิน เหว่ย";
  const topic = "นำเข้าอาหารแห้ง";
  const place = "เซี่ยงไฮ้";
  const company = "Harbour Pantry";
  const note = "นัดคุยเรื่องมะม่วงอบแห้ง\nเตรียมตัวอย่างสินค้า";
  const source = "Siam Cold Link";
  const relation = "เคยร่วมงาน";
  const question = "มีผู้ผลิตชาสนใจส่งออก ช่วยเช็กว่าคู่ค้าสะดวกคุยไหม";
  const reply = "ขอรายการสินค้าและปริมาณต่อเดือนก่อนนัดคุย";
  const list = (p) => p.locator("[data-network-id]");
  const search = async (p, term) => {
    const field = p.getByRole("combobox", { name: "ค้นคน บริษัท หรือเรื่องที่ช่วยได้" });
    await field.fill(term);
    await field.press("Enter");
    assert(!p.url().includes(encodeURIComponent(term)));
  };
  const directory = async (p) => p.getByRole("tab", { name: "ดูข้อมูล" }).click();

  const graph = (p) =>
    networkProfile(p).getByRole("region", { name: "ความเชื่อมโยง" });
  const field = (label) => dlg(b).getByLabel(label);
  const sharing = () => dlg(b).getByRole("checkbox", { name: /ให้ทีมค้นเจอ/ });
  const save = async (p, label = "บันทึก") => {
    await btn(dlg(p), label);
    await p.locator(".edit-body").waitFor({ state: "hidden" });
  };
  const add = async (person, help) => {
    await btn(b, "เพิ่มรายชื่อส่วนตัว");
    await field("ชื่อบุคคลหรือบริษัท").fill(person);
    await field("งานและความเชี่ยวชาญ").fill(help);
    assert.equal(await sharing().isChecked(), false);
  };

  await nav(b, "network");
  await btn(b, "เพิ่มข้อมูล");
  await add(source, "ขนส่งสินค้าแช่เย็น");
  await save(b);
  await graph(b).waitFor();
  await returnToNetworkList(b);
  await add(name, topic);
  await dlg(b).getByLabel("บริษัท", { exact: true }).fill(company);
  await field("ตำแหน่ง").fill("ฝ่ายจัดซื้อ");
  await field("พื้นที่").fill(place);
  await field("บันทึกส่วนตัว").fill(note);
  await field("คุยล่าสุด").fill("2026-01-12");
  await field("คุยล่าสุด").press("Tab");
  await sharing().check();
  await btn(dlg(b), /ความสัมพันธ์|ดีลที่เกี่ยวข้อง/);
  await dlg(b).getByRole("combobox", { name: "เชื่อมกับ" }).click();
  const option = (text) => b.getByRole("option", { name: new RegExp(text) });
  await option(source).waitFor();
  await b.keyboard.press("Escape");
  assert.equal(await field("บันทึกส่วนตัว").inputValue(), note);
  await dlg(b).getByRole("combobox", { name: "เชื่อมกับ" }).click();
  await option(source).click();
  await dlg(b).getByLabel("ความสัมพันธ์", { exact: true }).fill(relation);
  await dlg(b).locator('[data-tour-field="deals"] input:visible').click();
  await option(survey).click();
  await field("บันทึกส่วนตัว").focus();
  await save(b);
  await b.reload();
  const target = graph(b).getByRole("button", { name: new RegExp(source) });
  await target.waitFor();
  await graph(b)
    .getByRole("button", { name: new RegExp(survey) })
    .waitFor();
  await shot(b, "network-owner");
  const { network } = await owner.load();
  const contact = network.nodes.find((n) => n.name === name);
  const privateNode = network.nodes.find((n) => n.name === source);
  assert.deepEqual(contact.links, [
    { target: privateNode.id, label: relation },
  ]);
  assert.deepEqual(contact.deals, [deal.id]);
  assert.equal(contact.lastContact, "2026-01-12");
  assert.equal(contact.note, note);
  await graph(b).getByRole("button", { name: min.name, exact: true }).click();
  await graph(b).getByRole("button", { name, exact: true }).click();
  await target.click();
  await graph(b)
    .getByRole("button", { name: new RegExp(name) })
    .click();
  await target.waitFor();

  const safeProjection = async () => {
    const { network } = await requester.load();
    const raw = JSON.stringify(network);
    for (const secret of [
      min.name,
      "นิด ทดสอบ",
      name,
      contact.id,
      source,
      privateNode.id,
      company,
      "มะม่วงอบแห้ง",
      deal.id,
      survey,
    ]) {
      assert(!raw.includes(secret), "Hidden field in recipient API: " + secret);
    }
    return network;
  };
  const shared = (await safeProjection()).nodes.find(
    (n) => n.kind === "shared" && n.topic === topic,
  );
  assert.equal(shared.place, place);
  assert.equal(shared.owner, "บีดี บี");
  assert(!JSON.stringify((await admin.load()).network).includes("มะม่วงอบแห้ง"));
  await requester.denied("archive", {
    id: contact.id,
    version: contact.version,
  });
  await requester.denied("save", {
    id: contact.id,
    version: contact.version,
    name,
    topic,
  });
  await requester.denied("save", { name, topic, deals: [deal.id] });
  console.log(
    "Network owner notebook, relation and deal persist. API limits the team to the shared topic, area and coordinator.",
  );

  await nav(a, "network");
  await search(a, company);
  assert.equal(await list(a).count(), 0);
  await search(a, "อาหาร เซี่ยงไฮ้");
  await list(a).filter({ hasText: topic }).click();
  await expectNetworkPage(a);
  await networkProfile(a)
    .getByRole("region", { name: "เส้นทางแนะนำ" })
    .waitFor();
  await shot(a, "network-shared-mobile");
  await btn(networkProfile(a), "ขอให้ช่วยแนะนำ");
  await dlg(a).getByLabel("เรื่องที่ต้องการให้ช่วย").fill(question);
  await save(a, "ส่งคำขอ");
  await networkProfile(a).getByText("รอคำตอบ", { exact: true }).waitFor();
  const request = (await safeProjection()).requests.find(
    (r) => r.node === shared.id,
  );
  assert.equal(request.status, "pending");
  await requester.denied("reply", { id: request.id, status: "accepted" });
  await returnToNetworkList(a);
  await list(a).filter({ hasText: topic }).waitFor();
  assert.equal(
    await a
      .getByRole("combobox", { name: "ค้นคน บริษัท หรือเรื่องที่ช่วยได้" })
      .inputValue(),
    "อาหาร เซี่ยงไฮ้",
  );
  await returnToNetworkList(b);
  await btn(b, "กลับไปค้นหา");
  await a.getByRole("tab", { name: /คำขอแนะนำ/ }).click();
  await b.getByRole("tab", { name: /คำขอแนะนำ/ }).click();
  await b.getByText(question, { exact: true }).first().waitFor();
  await shot(b, "network-inbox");
  if (process.env.C2T_PORTAL_LOCAL_ROLES === "1") {
    const { checkLocalRoles } = await import("./portal-local-roles.mjs");
    await checkLocalRoles(new URL(root.url()).origin);
  }
  await btn(b, "ช่วยประสาน");
  await dlg(b).getByLabel("ข้อความถึงผู้ขอ").fill(reply);
  await save(b, "ยืนยัน");
  await a.getByText(reply, { exact: false }).first().waitFor();
  await shot(a, "network-reply");
  assert.equal(
    (await safeProjection()).requests.find((r) => r.id === request.id).status,
    "accepted",
  );

  await b.setViewportSize({ width: 973, height: 820 });
  await directory(b);
  await b.getByLabel("ค้นคน บริษัท หรือเรื่องที่ช่วยได้").fill("มะม่วงอบแห้ง");
  await list(b).filter({ hasText: name }).click();
  await target.waitFor();
  await shot(b, "network-tablet");
  await btn(b, "แก้ไข");
  await sharing().uncheck();
  await save(b);
  const revoked = await safeProjection();
  assert(!revoked.nodes.some((n) => n.id === shared.id));
  assert.equal(revoked.requests.length, 0);
  await requester.denied("request", {
    id: shared.id,
    version: shared.version,
    message: question,
  });
  await a.getByText("ยังไม่มีคำขอแนะนำ", { exact: true }).waitFor();
  await b.setViewportSize({ width: 1366, height: 850 });
  await graph(b).getByRole("button", { name: survey, exact: true }).click();
  await b.getByRole("button", { name, exact: true }).waitFor();
  console.log(
    "Two BDs requested and answered an introduction, removed sharing and denied a stale request.",
  );

  return async () => {
    const after = (await owner.load()).network;
    assert(!after.nodes.some((n) => n.kind === "referral"));
    assert(!JSON.stringify(after).includes(deal.id));
    assert(!JSON.stringify(after).includes(min.name));
    assert.equal(after.nodes.find((n) => n.id === contact.id).note, note);
    await owner.denied("save", { name, topic, deals: [deal.id] });

    await nav(b, "network");
    await directory(b);
    await btn(b, "เปลี่ยนเป็นโหมดกลางคืน");
    await list(b).filter({ hasText: name }).click();
    await target.waitFor();
    await b.locator('html[data-mantine-color-scheme="dark"]').waitFor();
    await shot(b, "network-night");
    await btn(b, "เก็บเข้าคลัง");
    await save(b, "เก็บเข้าคลัง");
    await b.getByRole("combobox", { name: "กรองรายชื่อ" }).click();
    await b.getByRole("option", { name: "คลังรายชื่อ", exact: true }).click();
    await b.getByRole("button", { name: "คืนรายชื่อ", exact: true }).waitFor();
    const archived = (await owner.load()).network;
    assert(!archived.nodes.some((n) => n.id === contact.id));
    assert(archived.archived.some((n) => n.id === contact.id));
    await safeProjection();
    await btn(b, "คืนรายชื่อ");
    await target.waitFor();
    const restored = (await owner.load()).network.nodes.find(
      (n) => n.id === contact.id,
    );
    assert.equal(restored.shared, false);
    assert.equal(restored.note, note);
    assert.deepEqual(restored.deals, []);
    assert.equal((await safeProjection()).requests.length, 0);
    await returnToNetworkList(b);
    await btn(b, "เปลี่ยนเป็นโหมดกลางวัน");
    console.log(
      "BD restored the archived contact with its private note and relationship, without restoring sharing or revoked deals.",
    );

    await root.reload();
    await root.locator("main.office-main").waitFor();
    await nav(root, "network");
    await search(root, min.name);
    await list(root).filter({ hasText: min.name }).click();
    await graph(root).getByText("ผู้เรียน", { exact: true }).waitFor();
    const expertise = "การผลิตชาไทย";
    await networkProfile(root).getByRole("tab", { name: "โน้ต" }).click();
    await btn(root, "เพิ่มบันทึกส่วนตัว");
    assert.equal(
      await dlg(root)
        .getByRole("checkbox", { name: /ให้ทีมค้นเจอ/ })
        .count(),
      0,
    );
    await dlg(root).getByLabel("งานและความเชี่ยวชาญ").fill(expertise);
    await dlg(root).getByLabel("บันทึกส่วนตัว").fill("เตรียมตัวอย่างชา");
    await save(root);
    await networkProfile(root)
      .getByRole("tab", { name: "ข้อมูล", exact: true })
      .click();
    await graph(root).getByText(expertise, { exact: true }).waitFor();
    await shot(root, "network-student");
    await returnToNetworkList(root);
    await nav(root, "schedule");
    await btn(root, "จัดการนัด");
    await txt(root, "จบกิจกรรม");
    await save(root, "ปิดกิจกรรม");
    await nav(root, "cohorts");
    await btn(root, "แก้รุ่น");
    await dlg(root).getByRole("combobox", { name: /สถานะ/ }).click();
    await root.getByRole("option", { name: "จบรุ่นแล้ว" }).click();
    await btn(dlg(root), "ตรวจรายการ");
    await save(root, "ยืนยันแก้รุ่น");
    await nav(root, "network");
    await search(root, min.name);
    await list(root).filter({ hasText: min.name }).click();
    await graph(root).getByText("ศิษย์เก่า", { exact: true }).waitFor();
    await shot(root, "network-alumni");
    const alumni = members(await admin.load());
    assert.equal(alumni.find((n) => n.id === min.id).topic, expertise);
    assert.equal(alumni.find((n) => n.id === min.id).note, "เตรียมตัวอย่างชา");
    assert.deepEqual(
      alumni.map((n) => n.id).sort(),
      students.map((n) => n.id).sort(),
    );
    assert(
      alumni.every((n) =>
        n.cohorts.some((c) => c.id === initial.cohort.id && c.alumni),
      ),
    );
    assert.equal(members(await requester.load()).length, 0);
    assert.equal(members(await owner.load()).length, 0);
    console.log(
      "Withdrawing consent removed the referral and deal link. Both students continued as alumni under the same identities, without external directory access.",
    );

    // Root can rediscover alumni while planning a new cohort. The new
    // course must not inherit enrollments, BD contacts or write access.
    const second = "รุ่นทดสอบเครือข่าย";
    await returnToNetworkList(root);
    await nav(root, "schedule");
    await nav(root, "cohorts");
    await btn(root, "สร้างรุ่น");
    await dlg(root).getByLabel("ชื่อรุ่น").fill(second);
    await btn(dlg(root), "ตรวจรายการ");
    await save(root, "สร้างรุ่น");
    await root
      .getByRole("row")
      .filter({ hasText: second })
      .getByRole("button", { name: "จัดการ", exact: true })
      .click();
    await root.waitForURL(
      (u) =>
        u.searchParams.get("cohort") !== initial.cohort.id &&
        u.searchParams.get("tab") === "manage",
    );
    await nav(root, "network");
    await directory(root);
    await root.getByRole("combobox", { name: "กรองรายชื่อ" }).click();
    await root.getByRole("option", { name: "ศิษย์เก่า", exact: true }).click();
    await root.getByLabel("ค้นคน บริษัท หรือเรื่องที่ช่วยได้").fill(expertise);
    await list(root).filter({ hasText: min.name }).click();
    await graph(root).getByText("ศิษย์เก่า", { exact: true }).waitFor();
    await shot(root, "network-second-cohort");
    const next = await office(root).load();
    const secondUrl = root.url();
    assert.equal(next.cohort.number, 2);
    assert.equal(next.people.length, 0);
    assert.equal(next.network.nodes.length, 2);
    const found = members(next).find((n) => n.id === min.id);
    assert.equal(found.enrollment, undefined);
    assert.equal(found.topic, expertise);
    await office(root).denied("save", {
      id: min.id,
      version: found.version,
      topic: "ข้ามรุ่น",
    });
    await btn(root, "เปิดรุ่น 1");
    await root.waitForURL(
      (u) =>
        u.searchParams.get("cohort") === initial.cohort.id &&
        u.searchParams.get("id") === min.id,
    );
    await networkProfile(root)
      .getByRole("tab", { name: "ข้อมูล", exact: true })
      .click();
    await graph(root).getByText(expertise, { exact: true }).waitFor();
    console.log(
      "Root located a former student from cohort 2 and returned to cohort 1 without copying records.",
    );

    // Re-enroll the same person. One vertex should point to two different
    // registrations, with private notes remaining in their original context.
    await root.goto(secondUrl);
    await returnToNetworkList(root);
    await nav(root, "members");
    await btn(root, "นำเข้ารายชื่อ");
    await dlg(root).locator("textarea").fill("มิน ทดสอบ,min@c2t.test,ชาไทย,th");
    await btn(dlg(root), "ตรวจรายการ");
    await save(root, "เพิ่มเข้าคิวตรวจ");
    await root.getByLabel("เลือกทั้งหน้านี้", { exact: true }).click();
    await btn(root, "อนุมัติที่เลือก 1 คน");
    await save(root, "ยืนยันอนุมัติ 1 คน");
    const returning = members(await office(root).load()).filter(
      (n) => n.id === min.id || n.name === min.name,
    );
    assert.equal(returning.length, 1);
    assert.equal(returning[0].id, min.id);
    assert.notEqual(returning[0].enrollment, min.enrollment);
    assert.deepEqual(
      returning[0].cohorts.map((c) => [c.number, c.alumni]),
      [
        [1, true],
        [2, false],
      ],
    );
    assert.equal(returning[0].cohorts[0].topic, expertise);
    assert(!returning[0].note);
    await nav(root, "network");
    await search(root, expertise);
    await list(root).filter({ hasText: min.name }).click();
    const previous = graph(root).getByRole("button", { name: /^รุ่น 1/ });
    await previous.waitFor();
    await shot(root, "network-returning");
    await previous.click();
    await root.waitForURL(
      (u) =>
        u.searchParams.get("cohort") === initial.cohort.id &&
        u.searchParams.get("id") === min.id,
    );
    await networkProfile(root).getByRole("tab", { name: "โน้ต" }).click();
    await root.getByText("เตรียมตัวอย่างชา", { exact: true }).waitFor();
    console.log(
      "Returning learner kept one identity, both course edges and the original cohort's expertise and note.",
    );
  };
}
