import { test } from "node:test";
import assert from "node:assert/strict";
import type { NetworkNode } from "@c2t/types/office";
import { searchNetwork } from "@c2t/types/network-search";
import { parseNetworkCapture } from "@c2t/types/network-capture";
import { networkResponse } from "../src/admin/office/network-search.js";

function entry(id: string, data: Partial<NetworkNode>): NetworkNode {
  return {
    id,
    kind: "organization",
    central: true,
    owner: "พี่ป้อม",
    topic: "",
    place: "",
    version: 1,
    ...data,
  };
}
const firm = entry("seller", {
  name: "Mercedes-Benz ทองหล่อ",
  aliases: "ดาวสามแฉก",
  topic: "จัดหารถยนต์ในนามบริษัท",
  availability: "ready",
  place: "กรุงเทพฯ",
  backupName: "เมย์",
  events: [
    {
      id: "1",
      at: "2026-11-01",
      text: "ผลการประสาน · แนะนำแล้ว",
      by: "ทีม",
      outcome: "introduced",
    },
  ],
});
const advisor = entry("architect", {
  topic: "สถาปนิก",
  place: "เชียงใหม่",
  availability: "ready",
});
const builder = entry("house", {
  topic: "รับเหมาก่อสร้างบ้านเดี่ยว",
  name: "Habitat",
  place: "เชียงใหม่",
});
const food = entry("food", {
  topic: "นำเข้าอาหารแห้ง",
  place: "เซี่ยงไฮ้",
  kind: "shared",
  source: "hidden-source",
  note: "hidden-note",
  channel: "hidden-channel",
  need: "hidden-need",
});
const nodes = [
  entry("buyer", {
    topic: "ต้องการซื้อรถ Benz",
    need: "ซื้อรถ Benz",
    kind: "person",
  }),
  entry("owner", { topic: "ซื้อรถ Benz แล้ว", kind: "person" }),
  entry("customer", { topic: "ซื้อรถ Benz", kind: "referral" }),
  entry("repair", { topic: "อู่ซ่อมรถยนต์ Benz" }),
  entry("dealer", {
    topic: "รับจัดหารถ Benz",
    kind: "route",
    availability: "check",
  }),
  entry("closed", { topic: "จัดหารถยนต์ Benz", availability: "closed" }),
  advisor,
  firm,
  builder,
  food,
];
const ids = (q: string) => searchNetwork(nodes, q).map((h) => h.node.id);
test("natural queries constrain the service, aliases, area and readiness before ranking", () => {
  for (const q of [
    "อยากซื้อรถ Benz ในนามบริษัท",
    "อยากซื้อรถบริษัท",
    "อยากซื้อเบนซ์",
    "มีใครขายรถเบ๊นซ์มั้ย",
    "I want to buy a Mercedes-Benz",
    "我想买奔驰",
  ])
    assert.deepEqual(ids(q), ["seller", "dealer"], q);
  for (const q of [
    "ใครรู้จัก Benz Tonlor",
    "Benz ทองหล่อ",
    "奔驰 通罗",
    "ดาวสามแฉก",
    "อยากซื้อรถ Benz กรุงเทพฯ",
  ])
    assert.deepEqual(ids(q), ["seller"], q);
  assert.deepEqual(ids("อยากซื้อรถ Benz ที่เชียงใหม่"), []);
  assert.deepEqual(ids("ใครต้องการซื้อรถ Benz"), ["buyer"]);
  assert.deepEqual(ids("ใครกำลังหาลูกค้าชาวจีน"), []);
  const demand = searchNetwork(
    [entry("request", { need: "หาลูกค้าชาวจีน" })],
    "ใครกำลังหาลูกค้าชาวจีน",
  );
  assert.match(demand[0]?.reason ?? "", /กำลังมองหา · หาลูกค้าชาวจีน/);
  assert.deepEqual(ids("ใครพาไปรู้จักได้ถ้าพี่ป้อมไม่อยู่"), ["seller"]);
  assert.deepEqual(ids("อยากสร้างบ้าน"), ["house", "architect"]);
  assert.deepEqual(ids("หาคนสร้างบ้านที่เชียงใหม่"), ["house", "architect"]);
  assert.deepEqual(ids("清迈建房"), ["house", "architect"]);
  assert.deepEqual(ids("สร้างบ้านแถวภูเก็ต"), []);
  assert.deepEqual(ids("ใครรู้จักผู้นำเข้าอาหารแห้งในเซี่ยงไฮ้บ้าง"), ["food"]);
  assert.deepEqual(ids("อาหาร Shanghai"), ["food"]);
  assert.deepEqual(ids("Habtiat"), ["house"]);
  assert.deepEqual(ids("อยากซื้อเรือดำน้ำ"), []);
});
test("only authorized offerings and history supply evidence", () => {
  for (const word of [
    "hidden-source",
    "hidden-note",
    "hidden-channel",
    "hidden-need",
  ])
    assert.deepEqual(ids(word), []);
  assert.deepEqual(searchNetwork([food], "ซื้อรถ"), []);
  const student = entry("returned", {
    kind: "member",
    cohorts: [
      { id: "c1", number: 1, alumni: true, topic: "ชาเขียว" },
      { id: "c2", number: 2, alumni: false },
    ],
  });
  assert.equal(
    searchNetwork([student], "ศิษย์เก่า รุ่น 1 ชาเขียว")[0]?.node.id,
    "returned",
  );
  assert.equal(searchNetwork([student], "ศิษย์เก่า รุ่น 2").length, 0);
  const evidence = "เคยช่วยเรื่องไหนสำเร็จบ้าง";
  assert.equal(networkResponse(nodes, evidence).items.length, 0);
  assert.equal(networkResponse([food], evidence, ["seller"]).items.length, 0);
  assert.match(
    networkResponse(nodes, evidence, ["seller"]).items[0]?.detail ?? "",
    /แนะนำแล้ว 1 ครั้ง/,
  );
});
test("capture keeps the second introduction separate and does not infer a sale or overwrite identity", () => {
  const draft = parseNetworkCapture(
    "วันนี้ไปกินข้าวกับพี่เอ เจ้าของ Benz ทองหล่อ เขากำลังขยายสาขาที่บางนา สนใจหาลูกค้าชาวจีน แล้วก็รู้จักกับเจ้าของบริษัทรับสร้างบ้านชื่อ ABC ด้วย",
  );
  assert.deepEqual(draft, {
    person: "พี่เอ",
    role: "เจ้าของ",
    company: "Benz ทองหล่อ",
    service: "",
    place: "บางนา",
    need: "หาลูกค้าชาวจีน",
    relation: "เจ้าของบริษัทรับสร้างบ้านชื่อ ABC",
  });
  const second = parseNetworkCapture(
    "คุยกับคุณบี รับสร้างบ้านที่เชียงใหม่ ต้องการหาลูกค้าใหม่",
  );
  assert.equal(second.person, "คุณบี");
  assert.equal(second.service, "รับสร้างบ้าน");
  assert.equal(second.place, "เชียงใหม่");
  assert.equal(second.need, "หาลูกค้าใหม่");
  assert.equal(parseNetworkCapture("ไม่มีชื่อระบุไว้").person, "");
  const salesperson = parseNetworkCapture(
    "คุยกับพี่หนึ่ง ฝ่ายขาย บริษัท Mercedes Benz จำหน่ายรถยนต์ที่กรุงเทพ และรู้จักกับพี่ฟ้า",
  );
  assert.equal(salesperson.service, "จำหน่ายรถยนต์");
  assert.equal(salesperson.place, "กรุงเทพ");
  assert.equal(salesperson.relation, "พี่ฟ้า");
  const house = parseNetworkCapture("คุณบี รับออกแบบที่พักอาศัย ต้องการติดต่อบริษัทใหญ่");
  assert.equal(house.service, "รับออกแบบที่พักอาศัย");
  assert.equal(house.place, "");
  assert.equal(house.company, "");
  assert.equal(house.need, "ติดต่อบริษัทใหญ่");
});
