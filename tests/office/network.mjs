import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const lookup = async (actor, question) => {
  const res = await actor.client.post(actor.path + "/mcp", {
    headers: {
      ...actor.headers,
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    data: {
      jsonrpc: "2.0",
      id: randomUUID(),
      method: "tools/call",
      params: { name: "ask_workspace", arguments: { question } },
    },
  });
  assert.equal(res.status(), 200);
  const result = (await res.json()).result;
  assert.equal(result.structuredContent.localOnly, true);
  return result;
};

export async function networkChecks(role) {
  const a = await role("bd"),
    b = await role("bd2"),
    other = await role("root", "c2"),
    root = await role("root");
  for (const account of ["lead", "partner", "exec", "c1-e1", "tech"]) {
    const member = await role(account);
    assert.equal((await member.get()).network, undefined);
    assert(!member.ctx.pages.includes("network"));
    await member.cmd("network.save", { name: "ทดสอบ", topic: "ข้อมูล" }, 403);
  }
  const definition = {
    name: "หลิน เหว่ย",
    company: "Harbour Pantry",
    topic: "นำเข้าอาหารแห้ง",
    place: "เซี่ยงไฮ้",
    note: "โน้ตส่วนตัวของคนรู้จัก",
  };
  const request = randomUUID();
  const { id } = await a.cmd("network.save", definition, 201, 0, request);
  assert.equal(
    (await a.cmd("network.save", definition, 201, 0, request)).duplicate,
    true,
  );
  const get = async (actor) => (await actor.get()).network;
  const listing = async () =>
    (await get(b)).nodes.find((n) => n.topic === definition.topic);
  assert(!(await listing()));
  assert(!(await get(root)).nodes.some((n) => n.name === definition.name));
  assert.equal((await get(a)).nodes.filter((n) => n.id === id).length, 1);
  const update = { ...definition, id, version: 1, shared: true };
  await a.cmd(
    "network.save",
    { ...update, topic: "ติดต่อทาง test@example.org" },
    400,
  );
  await a.cmd("network.save", { ...update, place: "โทร 081-234-5678" }, 400);
  await a.cmd("network.save", { ...update, lastContact: "2025-02-30" }, 400);
  await a.cmd("network.save", update);
  await a.cmd("network.save", update, 409);
  const offer = await listing();
  assert.notEqual(offer.id, id);
  assert.deepEqual(Object.keys(offer).sort(), [
    "id",
    "kind",
    "owner",
    "place",
    "topic",
    "version",
  ]);
  assert(!(await get(other)).nodes.some((n) => n.topic === definition.topic));
  await b.cmd(
    "network.save",
    { ...definition, links: [{ target: id, label: "ทดสอบ" }] },
    403,
  );
  await b.cmd(
    "network.save",
    { ...definition, links: [{ target: offer.id, label: "ทดสอบ" }] },
    403,
  );
  const args = {
    id: offer.id,
    version: offer.version,
    message: "ช่วยประสานให้หน่อย",
  };
  await other.cmd("network.request", args, 404);
  const inquiry = await b.cmd("network.request", args);
  await b.cmd("network.request", args, 409);
  assert.equal((await get(root)).requests.length, 0);
  await b.cmd("network.reply", { id: inquiry.id, status: "accepted" }, 403);
  await a.cmd("network.reply", { id: inquiry.id, status: "declined" });
  await a.cmd("network.reply", { id: inquiry.id, status: "accepted" }, 409);
  assert.equal((await get(b)).requests[0].status, "declined");
  const response = await lookup(b, "ใครรู้จักผู้นำเข้าอาหารแห้งในเซี่ยงไฮ้บ้าง");
  const result = response.structuredContent;
  assert.equal(result.items[0]?.id, offer.id, JSON.stringify(result));
  assert.equal(result.items[0]?.view, "network");
  assert(!JSON.stringify(result).includes(definition.name));
  assert(!JSON.stringify(result).includes(definition.company));
  assert(!JSON.stringify(result).includes(definition.note));
  const history = async () => {
    const res = await b.client.get(
      b.path + "/assistant/history?thread=" + response._meta.thread,
      { headers: b.headers },
    );
    return (await res.json()).turns[0];
  };
  assert.equal((await history()).answer.title, result.title);
  await a.cmd("network.save", { ...update, version: 2, shared: false });
  assert(!(await listing()));
  assert.equal((await get(b)).requests.length, 0);
  assert.equal((await history()).hidden, true);
  await a.cmd("network.save", { ...update, version: 3 });
  assert.notEqual((await listing()).id, offer.id);
  await b.cmd("network.request", args, 404);
  assert.equal((await get(b)).requests.length, 0);
  const peer = await a.cmd("network.save", {
    name: "โกดัง",
    topic: "รับฝาก",
    links: [{ target: id, label: "ทำงานร่วมกับ" }],
  });
  await a.cmd("network.archive", { id, version: 4 });
  assert(!(await listing()));
  assert.deepEqual(
    (await get(a)).nodes.find((n) => n.id === peer.id).links,
    [],
  );
  const archived = (await get(a)).archived.find((r) => r.id === id);
  assert.equal(archived.version, 5);
  assert(!(await get(b)).archived.some((r) => r.id === id));
  await b.cmd("network.restore", { id, version: 5 }, 404);
  await a.cmd("network.restore", { id, version: 4 }, 409);
  await a.cmd("network.restore", { id, version: 5 });
  assert.equal((await get(a)).nodes.find((n) => n.id === id).shared, false);
  assert(!(await listing()));
  assert((await get(root)).nodes.some((n) => n.kind === "member"));
  const participant = (await get(root)).nodes.find(
    (n) => n.kind === "member" && n.enrollment,
  );
  await root.cmd(
    "network.save",
    {
      id: participant.id,
      version: participant.version,
      topic: "การตลาด",
      shared: true,
    },
    403,
  );
  await root.cmd("network.save", {
    id: participant.id,
    version: participant.version,
    topic: "การตลาด",
    note: "คุยวันจบรุ่น",
  });
  assert(
    !(await get(await role("root2"))).nodes.some((n) => n.note === "คุยวันจบรุ่น"),
  );
  await a.cmd("network.save", { ...update, version: 6 });
  await root.cmd("grant.revoke", { id: a.ctx.grant, reason: "จบการทำงานในรุ่น" });
  assert(!(await listing()));
  console.log(
    "OK · BD network, grants, private notes, stale writes, per-cohort introductions, local search, historical redaction, unlink and revoke",
  );
}
