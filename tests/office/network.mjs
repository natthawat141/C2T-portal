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
  for (const account of ["manager", "partner", "exec", "c1-e1", "tech"]) {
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
  await directoryChecks(role, root, a, b, other, participant);
  await a.cmd("network.save", { ...update, version: 6 });
  await root.cmd("grant.revoke", { id: a.ctx.grant, reason: "จบการทำงานในรุ่น" });
  assert(!(await listing()));
  await afterDeparture(role, root, b);
  console.log(
    "OK · BD network, grants, private notes, stale writes, per-cohort introductions, local search, historical redaction, unlink and revoke",
  );
}

async function directoryChecks(role, root, a, b, other, member) {
  const rm = await role("rm2", "c1", "R"),
    lead = await role("lead"),
    elsewhere = await role("rm", "c2", "R");
  const get = async (actor) => (await actor.get()).network;
  const node = async (actor, id) =>
    (await get(actor)).nodes.find((n) => n.id === id);
  const fields = {
    name: "Siam Motors",
    kind: "organization",
    topic: "รับจัดหารถองค์กร",
    aliases: "เบนซ์ Mercedes",
    availability: "ready",
    channel: "official@example.org",
    primary: rm.ctx.grant,
    backup: lead.ctx.grant,
  };
  for (const actor of [rm, lead, a, b])
    await actor.cmd("network.central", fields, 403);
  await root.cmd("network.central", { ...fields, primary: a.ctx.grant }, 403);
  const org = await root.cmd("network.central", fields);
  await root.cmd("network.central", fields, 409);
  assert.equal((await node(other, org.id)).owner, rm.ctx.name);
  assert.equal((await node(rm, org.id)).channel, undefined);
  for (const actor of [a, b, elsewhere]) assert(!(await node(actor, org.id)));
  await importAndGapChecks(root, rm, b, other, elsewhere);
  const m = await node(root, member.id);
  const sameMember = await node(other, m.id);
  assert.equal(sameMember.name, m.name);
  assert(!(await node(await role("root2", "c2"), m.id)).note);
  assert.equal((await get(other)).nodes.filter((n) => n.id === m.id).length, 1);
  assert(sameMember.cohorts.some((c) => c.id === "c1"));
  await root.cmd("network.central", {
    id: m.id,
    version: m.version,
    kind: "member",
    topic: "บริการรถองค์กร",
    note: "บันทึกองค์กร",
  });
  const overlay = await node(root, m.id);
  assert.equal(overlay.personal.note, "คุยวันจบรุ่น");
  assert.equal(overlay.note, "บันทึกองค์กร");
  const peer = await node(await role("root2"), m.id);
  assert.equal(peer.note, overlay.note);
  assert(!peer.personal.note);
  const edge = {
    id: org.id,
    version: 1,
    link: { target: m.id, label: "ติดต่อผ่าน" },
  };
  await root.cmd("network.link", edge);
  await root.cmd("network.link", edge, 409);
  assert.equal((await node(root, org.id)).links.length, 1);
  assert.equal((await node(rm, org.id)).links.length, 0);
  assert(!JSON.stringify(await get(rm)).includes(m.id));
  await rm.cmd("network.log", {
    id: org.id,
    version: 2,
    text: "ขอใบเสนอราคา",
    date: "2025-01-01",
  });
  assert.equal((await node(root, org.id)).events[0].by, rm.ctx.name);
  await rm.cmd(
    "network.log",
    { id: org.id, version: 2, text: "ข้อมูลเดิม", date: "2025-01-01" },
    409,
  );
  const currentOrg = await node(root, org.id);
  const ended = {
    ...currentOrg.links[0],
    level: "ร่วมงาน",
    source: "พบที่งาน",
    start: "2025-02-01",
    end: "2025-01-31",
  };
  const endLink = { id: org.id, version: currentOrg.version, link: ended };
  await root.cmd("network.link", endLink, 400);
  ended.end = "2025-02-02";
  await rm.cmd("network.link", endLink, 403);
  await root.cmd("network.link", endLink);
  const linked = await node(other, org.id);
  assert.equal(linked.links[0].end, ended.end);
  assert.equal(linked.links[0].source, ended.source);
  await root.cmd(
    "network.link",
    {
      id: org.id,
      version: linked.version,
      link: { target: org.id, label: "รู้จัก" },
    },
    400,
  );
  const privateFields = {
    name: "PRIVATE-PARTNER",
    company: "SECRET-ORG",
    topic: "not for sharing",
    note: "only for the BD",
    channel: "person@example.org",
  };
  const { id } = await a.cmd("network.save", privateFields);
  const input = {
    id,
    version: 1,
    confirm: true,
    channel: "bd@example.org",
    topic: "จัดหารถในนามบริษัท",
    place: "บางนา",
  };
  await a.cmd("network.contribute", { ...input, confirm: false }, 400);
  await a.cmd(
    "network.contribute",
    { ...input, channel: privateFields.channel },
    400,
  );
  await a.cmd(
    "network.contribute",
    { ...input, topic: privateFields.company },
    400,
  );
  await a.cmd(
    "network.contribute",
    { ...input, topic: "โทร ๐๘๑-๒๓๔-๕๖๗๘" },
    400,
  );
  await a.cmd(
    "network.contribute",
    { ...input, channel: privateFields.name },
    400,
  );
  await a.cmd("network.contribute", input);
  await a.cmd("network.contribute", input, 409);
  const route = (await get(root)).nodes.find((n) => n.kind === "route");
  assert.equal(route.former, false);
  assert.equal(route.channel, input.channel);
  assert.notEqual(route.id, id);
  assert.equal((await node(root, route.links[0].target)).name, a.ctx.name);
  assert.equal((await node(rm, route.id)).channel, undefined);
  assert(!JSON.stringify(await get(b)).includes(route.id));
  for (const value of [...Object.values(privateFields), id])
    assert(!JSON.stringify(await get(root)).includes(value));
  await root.cmd(
    "network.link",
    {
      id: route.id,
      version: route.version,
      link: { ...route.links[0], target: org.id },
    },
    403,
  );
  const inquiry = {
    id: route.id,
    version: route.version,
    message: "ขอให้แนะนำ",
  };
  await rm.cmd("network.request", inquiry);
  await rm.cmd("network.request", inquiry, 409);
  const transfer = await root.cmd("network.request", {
    id: org.id,
    version: linked.version,
    message: "ขอให้ช่วยประสาน",
  });
  await lead.cmd("network.reply", { id: transfer.id, status: "accepted" }, 403);
  await rm.cmd("network.reply", { id: transfer.id, status: "accepted" });
  await root.cmd("grant.revoke", {
    id: rm.ctx.grant,
    reason: "เปลี่ยนทีมรับช่วงงาน",
  });
  assert.equal((await node(other, org.id)).owner, lead.ctx.name);
  assert(
    (await get(lead)).requests.some((r) => r.id === transfer.id && r.incoming),
  );
  await lead.cmd("network.outcome", { id: transfer.id, outcome: "introduced" });
  assert.equal((await node(root, org.id)).events[0].outcome, "introduced");
}

async function afterDeparture(role, root, b) {
  const get = async (actor) => (await actor.get()).network;
  const d = await get(root);
  const route = d.nodes.find((n) => n.kind === "route");
  assert(route.former);
  assert(d.nodes.find((n) => n.id === route.links[0].target).former);
  const request = d.requests.find((r) => r.node === route.id);
  assert(request.incoming);
  await root.cmd("network.reply", { id: request.id, status: "accepted" });
  await root.cmd("network.outcome", { id: request.id, outcome: "introduced" });
  await root.cmd(
    "network.outcome",
    { id: request.id, outcome: "introduced" },
    409,
  );
  await root.cmd("network.central", {
    id: route.id,
    kind: route.kind,
    version: route.version + 1,
    availability: "closed",
  });
  const closed = (await get(root)).nodes.find((n) => n.id === route.id);
  assert(!closed.channel && !closed.canRequest);
  await root.cmd(
    "network.request",
    { id: closed.id, version: closed.version, message: "ขอแนะนำอีกครั้ง" },
    403,
  );
  assert(!(await get(b)).nodes.some((n) => n.central));
  const reason = "เริ่มสัญญาใหม่";
  const lead = await role("lead"),
    tech = await role("tech");
  const grant = await lead.cmd("grant.request", {
    user: "bd",
    role: "B",
    reason,
    until: new Date(Date.now() + 86400000).toISOString(),
  });
  await root.cmd("grant.review", { id: grant.id, reason, approve: true });
  await tech.cmd("grant.apply", { id: grant.id, reason });
  const rejoined = await role("bd", "c1", "B");
  const newScope = await get(rejoined);
  assert(!newScope.nodes.some((n) => n.kind === "contact" || n.central));
  assert(!newScope.archived.length && !newScope.requests.length);
  const privateContact = await rejoined.cmd("network.save", {
    name: "ผู้ช่วยคนใหม่",
    topic: "รับสร้างบ้าน",
  });
  await rejoined.cmd("network.contribute", {
    id: privateContact.id,
    version: 1,
    topic: "รับสร้างบ้าน",
    channel: "bd@example.org",
    confirm: true,
  });
  const updated = (await get(root)).nodes.filter((n) => n.kind === "route");
  assert.equal(updated.length, 2);
  assert(updated.every((n) => n.links[0].target === route.links[0].target));
  assert.equal(updated.find((n) => n.id === route.id).availability, "closed");
  assert.equal(updated.find((n) => n.id !== route.id).former, false);
  await root.cmd("grant.revoke", { id: lead.ctx.grant, reason: "สิ้นสุดการดูแล" });
  assert.equal(
    (await get(root)).nodes.find((n) => n.name === "Siam Motors").primary,
    "root",
  );
}

async function importAndGapChecks(root, rm, bd, other, elsewhere) {
  const get = async (actor) => (await actor.get()).network;
  const person = {
    kind: "person",
    source: "C2M 8",
    name: "Kai",
    company: "HomeLab",
    availability: "ready",
  };
  const organization = {
    kind: "organization",
    source: "C2M 8",
    name: "HomeLab",
    topic: "สร้างบ้าน",
  };
  const payload = { confirm: true, rows: [person, organization] };
  await rm.cmd("network.import", payload, 403);
  await root.cmd("network.import", { ...payload, confirm: false }, 400);
  await root.cmd(
    "network.import",
    { confirm: true, rows: [{ ...person, source: "" }] },
    400,
  );
  await root.cmd(
    "network.import",
    { confirm: true, rows: Array(51).fill(person) },
    400,
  );
  await root.cmd(
    "network.import",
    { confirm: true, rows: [person, { ...person, name: "K AI" }] },
    409,
  );
  await root.cmd(
    "network.import",
    { confirm: true, rows: [person, { ...organization, name: "Siam Motors" }] },
    409,
  );
  assert(!(await get(root)).nodes.some((n) => n.name === person.name));
  const request = randomUUID();
  const saved = await root.cmd("network.import", payload, 201, 0, request);
  assert.equal(saved.count, 2);
  assert.equal(
    (await root.cmd("network.import", payload, 201, 0, request)).duplicate,
    true,
  );
  await other.cmd("network.import", payload, 409);
  const imported = (await get(root)).nodes.find((n) => n.id === saved.id);
  assert.equal(imported.availability, "check");
  await rm.cmd(
    "network.request",
    { id: imported.id, version: imported.version, message: "ขอแนะนำ" },
    403,
  );
  const gap = { topic: "งานตกแต่งภายใน", place: "กรุงเทพ" };
  await bd.cmd("network.gap", gap, 403);
  await rm.cmd("network.gap", { ...gap, topic: "x@example.org" }, 400);
  await rm.cmd("network.gap", gap);
  await root.cmd("network.gap", { ...gap, topic: "งาน ตกแต่งภายใน" });
  await other.cmd("network.gap", gap);
  assert.equal((await get(root)).gaps[0].count, 3);
  assert.equal((await get(rm)).gaps[0].count, 2);
  assert.equal((await get(elsewhere)).gaps[0].count, 1);
  assert(!(await get(bd)).gaps);
  console.log(
    "OK · C2M import atomicity, safe retry, scoped gap counts and unverified introductions",
  );
}
