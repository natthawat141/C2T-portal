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
  await knowledgeChecks(root, rm, a, b, node);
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
  assert(!peer.personal.audit?.length);
  assert(overlay.personal.audit[0].fields.includes("โน้ตหลัก"));
  assert(!JSON.stringify(overlay.audit).includes(overlay.note));
  await root.cmd("network.save", {
    id: m.id,
    version: overlay.personal.version,
    note: "PRIVATE-MEMBER-MEMO",
  });
  const updated = await node(root, m.id);
  assert.equal(updated.personal.topic, overlay.personal.topic);
  assert.equal(updated.personal.note, "PRIVATE-MEMBER-MEMO");
  assert.equal(updated.note, overlay.note);
  assert.deepEqual(updated.audit, overlay.audit);
  assert(
    !JSON.stringify(await node(await role("root2"), m.id)).includes(
      "PRIVATE-MEMBER-MEMO",
    ),
  );
  const edge = {
    id: org.id,
    version: 1,
    link: { target: m.id, label: "ติดต่อผ่าน" },
  };
  await root.cmd("network.link", edge);
  await root.cmd("network.link", edge, 409);
  assert.equal((await node(root, org.id)).links.length, 1);
  assert.equal((await node(rm, org.id)).links.length, 0);
  const linkedChange = (await node(root, org.id)).audit[0];
  assert(linkedChange.fields.includes("ความสัมพันธ์"));
  assert(!(await node(rm, org.id)).audit.some((a) => a.id === linkedChange.id));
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
  assert.deepEqual(linked.audit[0].fields, [
    "ระดับความสัมพันธ์",
    "ที่มา",
    "วันเริ่ม",
    "วันสิ้นสุด",
  ]);
  assert(!JSON.stringify(linked.audit).includes(ended.source));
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
  assert.equal(imported.audit.length, 1);
  assert.match(imported.audit[0].text, /นำเข้า/);
  assert(!JSON.stringify(imported.audit).includes(person.source));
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

async function knowledgeChecks(root, rm, bd, other, node) {
  const kind = "person",
    name = "QA-Name-Only";
  const { id } = await root.cmd("network.central", { kind, name });
  const first = await node(root, id);
  assert.deepEqual(first.audit[0].fields, ["ชื่อ"]);
  assert.equal(first.audit[0].by, root.ctx.name);
  assert(Number.isFinite(Date.parse(first.audit[0].at)));
  const identity = { id, kind, version: first.version };
  await root.cmd(
    "network.central",
    { ...identity, by: "คนอื่น", audit: [] },
    400,
  );
  await root.cmd("network.central", { ...identity, name: "QA-Name-Updated" });
  await root.cmd("network.central", { ...identity, name: "overwrite" }, 409);
  const renamed = await node(root, id);
  assert.equal(renamed.name, "QA-Name-Updated");
  assert.deepEqual(renamed.audit[0].fields, ["ชื่อ"]);
  const record = {
    id,
    kind,
    version: renamed.version,
    channel: "qa-hidden@example.org",
    note: "QA-ROOT-ONLY-TEXT",
    primary: rm.ctx.grant,
    availability: "ready",
    lastContact: "2025-01-11",
  };
  await root.cmd("network.central", record);
  const saved = await node(root, id);
  assert.equal(saved.audit.length, 3);
  assert.equal(
    saved.audit[0].changes.find((x) => x.field === "ผู้ดูแลหลัก").after,
    rm.ctx.name,
  );
  assert.equal(
    saved.audit[0].changes.find((x) => x.field === "สถานะการแนะนำ").after,
    "พร้อมแนะนำ",
  );
  assert.equal(
    saved.audit[0].changes.find((x) => x.field === "วันที่ติดต่อล่าสุด").after,
    record.lastContact,
  );
  assert(!(await node(rm, id)).audit[0].fields.includes("ช่องทางติดต่อ"));
  const memo = {
    id,
    version: saved.version,
    knowledge: true,
    text: "QA-TEAM-KNOWLEDGE",
  };
  await rm.cmd(
    "network.log",
    { ...memo, ai: { source: "assistant", model: "forged" } },
    400,
  );
  await rm.cmd("network.log", { ...memo, date: "2025-01-10" }, 400);
  await bd.cmd("network.log", memo, 403);
  await rm.cmd("network.log", memo);
  await rm.cmd("network.log", memo, 409);
  const current = await node(root, id);
  assert.equal(current.note, record.note);
  assert.equal(current.lastContact, record.lastContact);
  assert.equal(current.events[0].knowledge, true);
  assert.equal(current.events[0].text, memo.text);
  assert.equal(current.audit[0].by, rm.ctx.name);
  assert.equal(current.audit[0].ai, undefined);
  assert.deepEqual(current.audit[0].fields, ["โน้ต"]);
  for (const key of ["id", "at", "by"])
    assert.equal(current.events[0][key], current.audit[0][key]);
  await root.cmd("network.central", {
    id,
    kind,
    version: current.version,
    note: "QA-ROOT-EDIT",
  });
  const patched = await node(root, id);
  assert.deepEqual(patched.audit[0].fields, ["โน้ตหลัก"]);
  assert.equal(patched.channel, record.channel);
  assert.equal(patched.lastContact, record.lastContact);
  assert.equal(patched.name, renamed.name);
  assert.deepEqual(patched.events, current.events);
  await root.cmd("network.central", {
    id,
    kind,
    version: patched.version,
    note: patched.note,
  });
  assert.deepEqual((await node(root, id)).audit, patched.audit);
  for (const secret of [record.note, record.channel, memo.text, patched.note])
    assert(!JSON.stringify(patched.audit).includes(secret));
  const privateRow = await bd.cmd("network.save", {
    name: "QA-PRIVATE-CONTACT",
  });
  const personal = await node(bd, privateRow.id);
  assert.deepEqual(personal.audit[0].fields, ["ชื่อ"]);
  const annotation = {
    id: personal.id,
    version: personal.version,
    note: "QA-PRIVATE-NOTE",
  };
  await bd.cmd("network.save", { ...annotation, shared: true }, 400);
  await other.cmd("network.save", annotation, 404);
  await bd.cmd("network.save", annotation);
  const amended = await node(bd, personal.id);
  assert.equal(amended.name, personal.name);
  assert.equal(amended.note, annotation.note);
  assert.deepEqual(amended.audit[0].fields, ["โน้ตหลัก"]);
  assert(!JSON.stringify(amended.audit).includes(annotation.note));
  assert(!(await node(root, personal.id)));
  assert(!(await node(other, personal.id)));
  console.log(
    "OK · server audit, name-only records, isolated knowledge notes, private patches, no forged authors or stale writes",
  );
}

// Runs in the disposable assistant suite only, using its mocked model turn.
// The server must establish both authors separately and bind the approved text.
export async function networkApprovalChecks({
  root,
  rm,
  rootOther,
  partner,
  discussion,
  vehicle,
}) {
  const load = async () =>
    (await root.get()).network.nodes.find((n) => n.id === partner);
  const before = await load();
  const { summary, model, conversation } = discussion.structuredContent;
  assert(conversation && model && summary);
  const payload = {
    id: partner,
    version: before.version,
    knowledge: true,
    text: summary,
    sourceThread: discussion._meta.thread,
    sourceTurn: discussion._meta.seq,
    approveNote: true,
  };
  await rm.cmd("network.log", payload, 403);
  await rootOther.cmd("network.log", payload, 403);
  await root.cmd(
    "network.log",
    { ...payload, text: summary + " เปลี่ยนเนื้อหา" },
    400,
  );
  await root.cmd("network.log", { ...payload, approveNote: undefined }, 403);
  await root.cmd("network.log", { ...payload, approveNote: false }, 403);
  await root.cmd(
    "network.log",
    { ...payload, sourceTurn: vehicle._meta.seq },
    403,
  );
  await root.cmd(
    "network.log",
    {
      ...payload,
      sourceThread: vehicle._meta.thread,
      sourceTurn: vehicle._meta.seq,
      text: vehicle.structuredContent.summary,
    },
    403,
  );
  assert.deepEqual(await load(), before);
  const request = randomUUID();
  await root.cmd("network.log", payload, 201, 0, request);
  assert((await root.cmd("network.log", payload, 201, 0, request)).duplicate);
  await root.cmd("network.log", payload, 409);
  const after = await load();
  assert.equal(after.version, before.version + 1);
  assert.equal(after.events.length, before.events.length + 1);
  assert.equal(after.audit.length, before.audit.length + 1);
  assert.equal(after.lastContact, before.lastContact);
  assert.equal(after.note, before.note);
  const [event] = after.events,
    [audit] = after.audit;
  assert(event.knowledge && event.text === summary);
  assert.equal(event.id, audit.id);
  assert.equal(event.at, audit.at);
  assert.equal(event.by, root.ctx.name);
  assert.equal(audit.by, root.ctx.name);
  assert.deepEqual(audit.ai, { source: "assistant", model });
  for (const value of [
    summary,
    payload.sourceThread,
    before.channel,
    before.note,
  ])
    assert(!JSON.stringify(audit).includes(value));
  console.log(
    "PASS · approved AI network note bound to the original text, actor, role and cohort, with one human confirmation",
  );
}

export async function reviewNetworkNote({
  page,
  address,
  partner,
  shot,
  root,
}) {
  const load = async () =>
    (await root.get()).network.nodes.find((n) => n.id === partner);
  const before = await load();
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto(
    address +
      "?as=root&cohort=c1&view=network&id=" +
      encodeURIComponent(partner),
  );
  const profile = page.locator(".network-profile");
  await profile.getByRole("tab", { name: "โน้ต" }).click();
  await profile.getByRole("button", { name: "เลือกจาก C2T AI" }).click();
  const chats = profile.getByRole("combobox", { name: "แชตล่าสุดของคุณ" });
  await chats.click();
  await chats.fill("QA-brief");
  await page
    .getByRole("option", { name: /QA-brief/ })
    .first()
    .click();
  const choice = profile.getByRole("button", { name: "ตรวจโน้ต" }).first();
  const sourceURL = page.url();
  await choice.click();
  const review = profile.locator(".n-review");
  const accept = review.getByRole("button", { name: "อนุมัติและเพิ่มโน้ต" });
  await accept.waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(page.url(), sourceURL);
  assert.deepEqual(await load(), before);
  await shot("network-note-review");
  await page.setViewportSize({ width: 1366, height: 820 });
  await shot("network-note-review-wide");
  await review.getByRole("button", { name: "ยกเลิก" }).click();
  await choice.waitFor();
  assert(await choice.evaluate((el) => document.activeElement === el));
  await choice.click();
  await accept.waitFor();
  await page.goBack();
  await choice.waitFor();
  assert.deepEqual(await load(), before);
  await page.setViewportSize({ width: 320, height: 680 });
  await choice.click();
  await accept.waitFor();
  await shot("network-note-review-small");
  assert(await review.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.setViewportSize({ width: 390, height: 820 });
  await accept.click();
  await profile.getByText(/อนุมัติโดย/).waitFor();
  await profile.getByRole("tab", { name: "ประวัติการแก้ไข" }).click();
  await profile.getByText(/ร่างโดย C2T AI/).waitFor();
  await page
    .locator("[data-sonner-toast]")
    .first()
    .waitFor({ state: "hidden" });
  await shot("network-note-approved");
  const after = await load();
  assert.equal(after.version, before.version + 1);
  assert(after.audit[0].ai.model);
  assert.equal(after.audit[0].by, root.ctx.name);
  assert.equal(after.lastContact, before.lastContact);
  assert.equal(after.note, before.note);
}
