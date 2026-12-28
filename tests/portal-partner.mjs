import assert from "node:assert/strict";
import {
  expectNetworkPage,
  networkProfile as profile,
  office,
  returnToNetworkList,
} from "./portal-network.mjs";

export async function checkPartner({
  root,
  login,
  btn,
  dlg,
  nav,
  shot,
  opt,
  staff,
}) {
  const capture = async (p, name) => {
    await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
    await shot(p, name);
  };
  const search = async (p, term) => {
    const field = p.getByRole("combobox", { name: "ค้นคน บริษัท หรือเรื่องที่ช่วยได้" });
    await field.fill(term);
    await field.press("Enter");
    assert(!p.url().includes(encodeURIComponent(term)));
  };
  const pick = async (p, field, value) => {
    await dlg(p).getByRole("combobox", { name: field }).click();
    await opt(p, value);
  };
  const save = async (p, label) => {
    await btn(dlg(p), label);
    await p.locator(".edit-body").waitFor({ state: "hidden" });
  };
  const company = "Mercedes-Benz ทองหล่อ";
  const secret = "contact@dealer.test";
  const car = "อยากซื้อรถบริษัท";
  const list = (p) => p.locator("[data-network-id]");
  const showNetwork = async (p) => {
    await nav(p, "network");
    await p.getByRole("search").waitFor();
  };
  await showNetwork(root);
  await capture(root, "partner-home");
  await btn(root, "เพิ่มข้อมูล");
  await btn(root, "เพิ่มองค์กร");
  await dlg(root).getByLabel("ชื่อองค์กร").fill(company);
  await btn(dlg(root), "รายละเอียดเพิ่มเติม");
  await dlg(root).getByLabel("งานและความเชี่ยวชาญ").fill("จัดหารถยนต์ในนามบริษัท");
  await dlg(root).getByLabel("พื้นที่", { exact: true }).fill("กรุงเทพฯ");
  await dlg(root).getByRole("combobox", { name: "รู้จักผ่านใคร" }).fill("คุณป้อม");
  await dlg(root).getByLabel("ช่องทางประสานงาน").fill(secret);
  await pick(root, /ความพร้อมรับ/, "ยินดีรับการแนะนำ");
  await save(root, "บันทึกเข้าฐานกลาง");
  await profile(root).getByText(company, { exact: true }).first().waitFor();
  await returnToNetworkList(root);
  const tab = (p, name) =>
    profile(p).getByRole("tab", { name, exact: true }).click();
  const findBuilder = async (p) =>
    (await office(p).load()).network.nodes.find((n) => n.name === "คุณบี");
  assert.equal(await root.getByText("บันทึกการพูดคุย", { exact: true }).count(), 0);
  await btn(root, "เพิ่มบุคคล");
  await dlg(root).getByLabel("ชื่อบุคคล").fill("คุณบี");
  await capture(root, "partner-name");
  await save(root, "บันทึกเข้าฐานกลาง");
  await profile(root).waitFor();
  const created = await findBuilder(root);
  assert(created && !created.lastContact && !created.note && !created.topic);
  assert.equal(await profile(root).getByText("บันทึกการพูดคุย").count(), 0);
  await tab(root, "โน้ต");
  const note = "คนรู้จักเก่าจาก C2M รุ่นแรก\nพี่ป้อมเคยแนะนำให้ทีมออกแบบ";
  await btn(profile(root), "เขียนโน้ต");
  await dlg(root).getByLabel("โน้ต").fill(note);
  await save(root, "บันทึกโน้ต");
  await profile(root)
    .getByText(/คนรู้จักเก่าจาก C2M/)
    .waitFor();
  await btn(profile(root), "แก้ไขโน้ต");
  await dlg(root)
    .getByLabel("โน้ต")
    .fill(note + "ที่เชียงใหม่");
  await save(root, "บันทึกโน้ต");
  await profile(root)
    .getByText(/ทีมออกแบบที่เชียงใหม่/)
    .waitFor();
  await btn(profile(root), "เลือกจาก C2T AI");
  await profile(root)
    .getByText(/ยังไม่มีประวัติ C2T AI/)
    .waitFor();
  await expectNetworkPage(root);
  await btn(profile(root), "ปิดตัวเลือก");
  await tab(root, "ข้อมูล");
  await btn(profile(root), "แก้ไขข้อมูลกลาง");
  const via = dlg(root).getByRole("combobox", { name: "รู้จักผ่านใคร" });
  // Click the field after the drawer opens, as a user would. Filling during
  // mount races the initial keyboard focus on the person's name.
  await via.click();
  await via.fill("Mercedes");
  assert.equal(await dlg(root).getByLabel("ชื่อบุคคล").inputValue(), "คุณบี");
  await root.getByRole("option", { name: company }).waitFor();
  await via.press("Escape");
  await via.fill("พี่ป้อม");
  await dlg(root).getByLabel("ที่มา", { exact: true }).fill("C2M รุ่นแรก");
  await btn(dlg(root), "รายละเอียดเพิ่มเติม");
  await dlg(root).getByLabel("งานและความเชี่ยวชาญ").fill("รับสร้างบ้าน");
  await dlg(root).getByLabel("พื้นที่", { exact: true }).fill("เชียงใหม่");
  await btn(dlg(root), "ตรวจรายการ");
  await save(root, "บันทึกเข้าฐานกลาง");
  await profile(root).getByText("พี่ป้อม", { exact: true }).first().waitFor();
  const builder = await findBuilder(root);
  assert.equal(builder.note, note + "ที่เชียงใหม่");
  assert(!builder.lastContact);
  assert(!JSON.stringify(builder.audit).includes("ออกแบบที่เชียงใหม่"));
  await capture(root, "partner-builder");
  await tab(root, "ประวัติการแก้ไข");
  await profile(root)
    .locator(".n-history")
    .getByText(/งานและความเชี่ยวชาญ/)
    .waitFor();
  await profile(root).getByText("เพิ่มข้อมูลในทะเบียนกลางแล้ว").waitFor();
  await capture(root, "partner-history");
  await returnToNetworkList(root);
  console.log(
    "Partner · name-only record, editable notebook, relationship, no invented call date, field history",
  );
  await btn(root, "นำเข้าข้อมูล");
  await dlg(root).getByLabel("แหล่งข้อมูล").fill("C2M ชุดจำลอง");
  const csv = dlg(root).getByLabel("วางตารางจาก Excel หรือ CSV");
  const row =
    "ภัทรา ทดสอบ,Mercedes-Benz ทองหล่อ,ผู้จัดการฝ่ายขาย,จำหน่ายรถยนต์,กรุงเทพฯ,คุณภัทร";
  await csv.fill(row + "\n" + row);
  await dlg(root).getByRole("checkbox").check();
  await btn(dlg(root), "ตรวจรายการ");
  await root
    .getByText(/ชื่อและบริษัทซ้ำ/)
    .first()
    .waitFor();
  await csv.fill(row + "\nนิชา ทดสอบ,北方汽车,ที่ปรึกษา,จัดหารถยนต์บริษัท,กรุงเทพฯ,");
  await btn(dlg(root), "ตรวจรายการ");
  await dlg(root)
    .getByText(/ตรวจ 2 รายการ/)
    .waitFor();
  await save(root, "ยืนยันนำเข้า");
  const person = list(root).filter({ hasText: "ภัทรา ทดสอบ" });
  await person.click();
  await expectNetworkPage(root);
  await btn(profile(root), "เชื่อมความสัมพันธ์");
  await pick(root, /เชื่อมกับ/, /^Mercedes-Benz/);
  await dlg(root)
    .getByPlaceholder(/เช่น เป็นเจ้าของ/)
    .fill("ทำงานที่");
  await pick(root, /ระดับความสัมพันธ์/, "เคยร่วมงาน");
  await btn(dlg(root), "ตรวจรายการ");
  await save(root, "บันทึกความสัมพันธ์");
  await profile(root)
    .getByText(/ทำงานที่/)
    .first()
    .waitFor();
  await capture(root, "partner-graph");
  await btn(profile(root), "ขยายเส้นทางที่ 1");
  await profile(root).getByRole("button", { name: "ย่อเส้นทางที่ 1" }).waitFor();
  await capture(root, "partner-expanded");
  const personUrl = root.url();
  await btn(profile(root), company);
  await profile(root)
    .getByRole("heading", { name: company, exact: true })
    .waitFor();
  await expectNetworkPage(root);
  assert.notEqual(
    new URL(root.url()).searchParams.get("id"),
    new URL(personUrl).searchParams.get("id"),
  );
  assert.equal(
    await profile(root).getByRole("button", { name: "ขอให้ช่วยแนะนำ" }).count(),
    0,
  );
  await root.goBack();
  await root.waitForURL(personUrl);
  await profile(root)
    .getByRole("heading", { name: "ภัทรา ทดสอบ", exact: true })
    .waitFor();
  await profile(root).getByRole("button", { name: "แก้ไขข้อมูลกลาง" }).waitFor();
  await returnToNetworkList(root);
  await person.waitFor();
  await capture(root, "partner-directory");
  await root.getByRole("tab", { name: "ค้นหา", exact: true }).click();
  await search(root, car);
  await list(root).filter({ hasText: company }).first().waitFor();
  await capture(root, "partner-results");
  await search(root, "สร้างบ้านที่เชียงใหม่");
  await list(root).first().waitFor();
  assert.equal(await list(root).count(), 1);
  console.log(
    "Partner · duplicate warning, C2M preview, directed link, car and builder searches",
  );
  const rm = await login("rm@c2t.test", false, 390);
  await showNetwork(rm);
  const ctx = await office(rm).load();
  assert(!JSON.stringify(ctx.network).includes(secret));
  assert.equal(await rm.getByRole("button", { name: "บันทึกการคุย" }).count(), 0);
  await search(rm, "คุณบี");
  await list(rm).filter({ hasText: "คุณบี" }).first().click();
  await expectNetworkPage(rm);
  assert.equal(
    await profile(rm).getByRole("button", { name: "แก้ไขข้อมูลกลาง" }).count(),
    0,
  );
  await tab(rm, "โน้ต");
  await btn(profile(rm), "เพิ่มโน้ต");
  await dlg(rm).getByLabel("โน้ต").fill("เคยทำโครงการร่วมกับทีมสถาปนิก");
  await save(rm, "บันทึกโน้ต");
  await profile(rm).getByText("เคยทำโครงการร่วมกับทีมสถาปนิก").waitFor();
  assert(!(await findBuilder(root)).lastContact);
  await capture(rm, "partner-notes-mobile");
  await returnToNetworkList(rm);
  const field = rm.getByRole("combobox", { name: "ค้นคน บริษัท หรือเรื่องที่ช่วยได้" });
  assert.equal(await field.inputValue(), "คุณบี");
  // A short viewport makes the last match a meaningful scroll-restoration test.
  const initialSize = rm.viewportSize();
  await rm.setViewportSize({ width: 390, height: 480 });
  await search(rm, car);
  await rm.getByRole("button", { name: "ขอให้ช่วยแนะนำ" }).waitFor();
  const resultsUrl = rm.url();
  const last = list(rm).last();
  await last.scrollIntoViewIfNeeded();
  await last.focus();
  const resultId = await last.getAttribute("data-network-id");
  assert(resultId);
  const position = await rm.locator(".n-search").evaluate((el) => el.scrollTop);
  assert(position > 0, "Expected a result below the first screen");
  await last.press("Enter");
  await expectNetworkPage(rm);
  await rm.waitForURL((url) => url.searchParams.get("id") === resultId);
  assert.equal(await rm.getByRole("search").count(), 0);
  await rm.goBack();
  await rm.waitForURL(resultsUrl);
  await last.waitFor();
  assert.equal(await field.inputValue(), car);
  assert.equal(await last.getAttribute("data-network-id"), resultId);
  await rm.waitForFunction(
    (id) => document.activeElement?.getAttribute("data-network-id") === id,
    resultId,
  );
  assert(
    Math.abs(
      (await rm.locator(".n-search").evaluate((el) => el.scrollTop)) - position,
    ) <= 1,
  );
  await rm.setViewportSize(initialSize);
  await field.scrollIntoViewIfNeeded();
  await capture(rm, "partner-mobile");
  await btn(rm, "ขอให้ช่วยแนะนำ");
  const message = "ต้องการรถบริษัท 2 คัน สะดวกนัดดูรถวันศุกร์";
  await dlg(rm).getByLabel("เรื่องที่ต้องการให้ช่วย").fill(message);
  await save(rm, "ส่งคำขอ");
  await root.reload();
  await root.getByRole("tab", { name: /คำขอแนะนำ/ }).click();
  await root.getByText(message, { exact: true }).waitFor();
  await btn(root, "ช่วยประสาน");
  await save(root, "ยืนยัน");
  await btn(root, "บันทึกผลการแนะนำ");
  await pick(root, /ผลการประสาน/, "แนะนำแล้ว");
  await save(root, "บันทึกผล");
  assert.equal(
    (await office(rm).load()).network.requests[0].outcome,
    "introduced",
  );
  await rm.setViewportSize({ width: 320, height: 680 });
  await search(rm, "รับจัดงานสัมมนานอกสถานที่");
  await btn(rm, "บันทึกเรื่องที่ยังหาไม่ได้");
  await save(rm, "บันทึกให้ทีม");
  assert.equal((await office(root).load()).network.gaps[0].count, 1);
  await capture(rm, "partner-compact");
  console.log("Partner · RM to Root introduction, outcome and demand recorded");

  await nav(root, "staff");
  await staff("กานต์ BD", "a@c2t.test", /BD ·/);
  await staff("นที BD", "b@c2t.test", /BD ·/);
  const a = await login("a@c2t.test");
  const b = await login("b@c2t.test");
  await showNetwork(a);
  await showNetwork(b);
  await btn(a, "เพิ่มข้อมูล");
  await btn(a, "เพิ่มรายชื่อส่วนตัว");
  const privateName = "ศิวกร ส่วนตัว";
  const route = "จัดหารถยนต์นำเข้าสำหรับผู้บริหาร";
  const channel = "kant@agency.test";
  await dlg(a).getByLabel("ชื่อบุคคลหรือบริษัท").fill(privateName);
  await dlg(a).getByLabel("งานและความเชี่ยวชาญ").fill(route);
  await dlg(a).getByLabel("บันทึกส่วนตัว").fill("ข้อมูลเฉพาะคนดูแล");
  await save(a, "บันทึก");
  await btn(profile(a), "ส่งหัวข้อเข้าฐานกลาง");
  await dlg(a).getByLabel("ช่องทางติดต่อคุณเมื่อพ้นหน้าที่").fill(channel);
  await btn(dlg(a), "ตรวจรายการ");
  assert(!(await dlg(a).innerText()).includes(privateName));
  assert(
    !(await office(root).load()).network.nodes.some((n) => n.kind === "route"),
  );
  await capture(a, "partner-consent");
  await save(a, "ยืนยันให้ทีมใช้ต่อ");
  const projection = async (p) => (await office(p).load()).network;
  assert(!(await projection(b)).nodes.some((n) => n.central));
  assert(!JSON.stringify(await projection(rm)).includes(channel));
  assert(!JSON.stringify(await projection(root)).includes(privateName));
  await root.reload();
  await root.locator("main.office-main").waitFor();
  const url = new URL(root.url());
  const grant = new URL(a.url()).searchParams.get("grant");
  assert(
    grant &&
      grant ===
        (await office(root).load()).grants.find((g) => g.name === "กานต์ BD").id,
  );
  url.searchParams.set("view", "permissions");
  url.searchParams.set("id", grant);
  await root.goto(url.href);
  await btn(root, "ถอนสิทธิ์");
  await dlg(root).getByLabel(/เหตุผล/).fill("สิ้นสุดหน้าที่ในรุ่นทดสอบ");
  await save(root, "ถอนสิทธิ์");
  const central = await projection(root);
  const keep = central.nodes.find((n) => n.kind === "route");
  assert(keep.former && keep.canRequest);
  assert.equal(keep.channel, channel);
  assert(!JSON.stringify(central).includes(privateName));
  assert(!JSON.stringify(central).includes("ข้อมูลเฉพาะคนดูแล"));
  assert(!(await projection(b)).nodes.some((n) => n.central));
  await showNetwork(root);
  await search(root, car);
  await root
    .getByText(/ผ่าน กานต์ BD .อดีต BD/)
    .first()
    .waitFor();
  await capture(root, "partner-handover");
  await btn(root, "เปลี่ยนเป็นโหมดกลางคืน");
  await root.locator('html[data-mantine-color-scheme="dark"]').waitFor();
  await capture(root, "partner-night");
  console.log(
    "Partner · departing BD retained as introducer, private fields excluded from Root, RM and BD",
  );
}
