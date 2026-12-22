import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createAccessMockMiddleware } from "./accessMock.mjs";
import { createPortalMockApi } from "./mock-api.mjs";

const fixtureClock = Date.parse("2026-12-14T12:00:00.000Z");
const access = createAccessMockMiddleware();
const handle = createPortalMockApi({ now: () => fixtureClock });
const handleProtected = createPortalMockApi({
  now: () => fixtureClock,
  resolveMembership: access.resolveMembership,
  listApprovedMembers: access.listApprovedMembers,
});
const server = createServer((request, response) => {
  void handle(request, response, () => response.writeHead(404).end());
});
const protectedServer = createServer((request, response) => {
  access.middleware(request, response, () => {
    void handleProtected(request, response, () =>
      response.writeHead(404).end(),
    );
  });
});

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve(`http://127.0.0.1:${server.address().port}/api/v1`);
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

let base;
let protectedBase;

before(async () => {
  [base, protectedBase] = await Promise.all([
    listen(server),
    listen(protectedServer),
  ]);
});

after(async () => {
  await Promise.all([close(server), close(protectedServer)]);
});

function createClient(id = randomUUID()) {
  return (path, { method = "GET", body } = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        "X-CUW-Demo-Client": id,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
}

const concierge = "/chat/threads/rm-concierge";
const messages = `${concierge}/messages`;

test("programme sessions link to their downloadable documents", async () => {
  const get = createClient();
  const list = await get("/programme/sessions");
  assert.equal(list.status, 200);
  const sessions = await list.json();
  assert.ok(sessions.length >= 2);
  assert.ok(
    sessions.some((session) => Date.parse(session.startsAt) > fixtureClock),
  );
  assert.ok(
    sessions.some((session) => Date.parse(session.endsAt) < fixtureClock),
  );

  const [first] = sessions;
  const detail = await get(`/programme/sessions/${first.id}`);
  assert.deepEqual(await detail.json(), first);

  const docsResponse = await get("/programme/documents");
  const documents = await docsResponse.json();
  const document = documents.find((item) => item.id === first.documentIds[0]);
  assert.equal(document.sessionId, first.id);
  assert.equal("content" in document, false);

  const download = await get(`/programme/documents/${document.id}/download`);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("Content-Type"), /^text\/plain/);
  assert.ok(
    download.headers.get("Content-Disposition")?.includes(document.fileName),
  );
  assert.match(await download.text(), /Roundtable/);

  const missing = await get("/programme/sessions/unknown");
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).code, "not_found");
});

test("concurrent retries reuse the message and mutation is isolated per client", async () => {
  const firstClient = createClient();
  const secondClient = createClient();
  const request = {
    method: "POST",
    body: { clientMessageId: "retry-1", text: "Hello team" },
  };
  const concurrent = await Promise.all([
    firstClient(messages, request),
    firstClient(messages, request),
  ]);
  assert.deepEqual(
    concurrent.map((response) => response.status).sort(),
    [200, 201],
  );
  const [first, retry] = await Promise.all(
    concurrent.map((response) => response.json()),
  );
  assert.deepEqual(retry, first);
  assert.equal(first.clientMessageId, "retry-1");

  const conflict = await firstClient(messages, {
    method: "POST",
    body: { ...request.body, text: "Changed text" },
  });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).code, "message_id_conflict");

  const member = await (await firstClient(messages)).json();
  assert.equal(
    member.items.filter((message) => message.id === first.id).length,
    1,
  );
  const other = await (await secondClient(messages)).json();
  assert.ok(other.items.every((message) => message.id !== first.id));

  const partial = await firstClient(
    `${concierge}/read?through=${member.firstUnreadId}`,
    { method: "PUT" },
  );
  assert.equal(partial.status, 204);
  const remaining = (await (await firstClient("/chat/threads")).json()).find(
    (room) => room.id === "rm-concierge",
  );
  assert.equal(remaining.unread, 1);
  assert.notEqual(remaining.firstUnreadId, member.firstUnreadId);
  assert.equal(
    (await firstClient(`${concierge}/read?through=bogus`, { method: "PUT" }))
      .status,
    404,
  );
  const read = await firstClient(`${concierge}/read`, { method: "PUT" });
  await firstClient(`${concierge}/read?through=${member.firstUnreadId}`, {
    method: "PUT",
  });
  assert.equal(read.status, 204);
  const mine = await (await firstClient("/chat/threads")).json();
  const theirs = await (await secondClient("/chat/threads")).json();
  assert.equal(mine.find((thread) => thread.id === "rm-concierge").unread, 0);
  assert.equal(theirs.find((thread) => thread.id === "rm-concierge").unread, 2);
});

test("preview contexts remain isolated via cookie fallback", async () => {
  const list = await fetch(`${base}/chat/threads`);
  const cookie = list.headers.get("Set-Cookie")?.split(";")[0];
  assert.match(cookie, /^cuw_demo_session=/);
  const sent = await fetch(`${base}${messages}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      clientMessageId: "cookie-test",
      text: "Preview send",
    }),
  });
  assert.equal(sent.status, 201);
  const sameContext = await (
    await fetch(`${base}${messages}`, { headers: { Cookie: cookie } })
  ).json();
  const newContext = await (await fetch(`${base}${messages}`)).json();
  assert.equal(sameContext.items.at(-1).clientMessageId, "cookie-test");
  assert.ok(
    newContext.items.every(
      ({ clientMessageId }) => clientMessageId !== "cookie-test",
    ),
  );
});

test("protected fixture routes require an approved session and retain chat by member", async () => {
  const tabId = randomUUID();
  const call = (
    path,
    { body, cookie, method = body === undefined ? "GET" : "POST" } = {},
  ) =>
    fetch(`${protectedBase}${path}`, {
      method,
      headers: {
        "X-CUW-Demo-Client": tabId,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const cookieFrom = (response) =>
    response.headers.get("Set-Cookie")?.split(";")[0];
  const signIn = async (contact, oldCookie) => {
    const challenge = await call("/auth/otp/request", {
      body: { contact },
      cookie: oldCookie,
    });
    assert.equal(challenge.status, 200);
    await challenge.json();
    const verified = await call("/auth/otp/verify", {
      body: { contact, code: "123456" },
      cookie: cookieFrom(challenge),
    });
    assert.equal((await verified.json()).ok, true);
    return cookieFrom(verified);
  };

  const programme = "/programme/sessions";
  const blocked = await call(programme);
  assert.equal(blocked.status, 401);
  assert.equal((await blocked.json()).code, "session_required");
  const forged = await call(messages, {
    cookie: `cuw-demo-access=${randomUUID()}`,
  });
  assert.equal(forged.status, 401);
  await forged.json();

  const pending = await signIn("pending-contract-test@example.test");
  for (const route of [programme, messages]) {
    const denied = await call(route, { cookie: pending });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).code, "membership_required");
  }

  const contact = "first-contract-test@example.test";
  const first = await signIn(contact, pending);
  const approved = await call(programme, { cookie: first });
  assert.equal(approved.status, 200);
  await approved.json();

  const sent = await call(messages, {
    body: {
      clientMessageId: "private-scope",
      text: "Message from account one",
    },
    cookie: first,
  });
  assert.equal(sent.status, 201);
  await sent.json();
  const before = await (await call(messages, { cookie: first })).json();
  assert.equal(before.items.at(-1).clientMessageId, "private-scope");

  const logout = await call("/session", { method: "DELETE", cookie: first });
  assert.equal(logout.status, 204);
  const oldCookie = await call(messages, { cookie: first });
  assert.equal(oldCookie.status, 401);
  await oldCookie.json();

  const second = await signIn("second-contract-test@example.test");
  assert.notEqual(second, first);
  const afterSwitch = await (await call(messages, { cookie: second })).json();
  assert.ok(
    afterSwitch.items.every(
      ({ clientMessageId }) => clientMessageId !== "private-scope",
    ),
  );

  const sameMember = await signIn(contact, second);
  assert.notEqual(sameMember, first);
  const afterReturn = await (
    await call(messages, { cookie: sameMember })
  ).json();
  assert.equal(afterReturn.items.at(-1).clientMessageId, "private-scope");
});

test("message history paginates without duplicating messages and validates failed writes", async () => {
  const client = createClient();
  for (let i = 1; i <= 21; i += 1) {
    const inserted = await client(messages, {
      method: "POST",
      body: { clientMessageId: `sample-${i}`, text: `Sample message ${i}` },
    });
    assert.equal(inserted.status, 201);
    await inserted.json();
  }

  const latest = await (await client(messages)).json();
  assert.equal(latest.items.length, 20);
  assert.equal(latest.items.at(-1).clientMessageId, "sample-21");
  const history = await (
    await client(`${messages}?cursor=${encodeURIComponent(latest.nextCursor)}`)
  ).json();
  assert.equal(history.items.length, 3);
  assert.equal(history.items.at(-1).clientMessageId, "sample-1");
  assert.equal(history.nextCursor, null);
  assert.equal(
    new Set([...latest.items, ...history.items].map((message) => message.id))
      .size,
    23,
  );

  const cursor = await client(`${messages}?cursor=unknown`);
  assert.equal(cursor.status, 400);
  assert.equal((await cursor.json()).code, "invalid_cursor");

  const blank = await client(messages, {
    method: "POST",
    body: { clientMessageId: "blank", text: " " },
  });
  assert.equal(blank.status, 422);
  assert.equal((await blank.json()).code, "invalid_message");

  const announcement = await client(
    "/chat/threads/programme-announcements/messages",
    {
      method: "POST",
      body: { clientMessageId: "blocked", text: "Should not send" },
    },
  );
  assert.equal(announcement.status, 403);
  assert.equal((await announcement.json()).code, "thread_read_only");
});

async function signedInMember(contact) {
  let cookie;
  const call = async (path, { method = "GET", body, file, name } = {}) => {
    const response = await fetch(`${protectedBase}${path}`, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(file
          ? {
              "Content-Type": file.type,
              "X-CUW-File-Name": encodeURIComponent(name),
            }
          : {}),
      },
      body: body === undefined ? file : JSON.stringify(body),
    });
    cookie = response.headers.get("Set-Cookie")?.split(";")[0] ?? cookie;
    return response;
  };
  const challenge = await call("/auth/otp/request", {
    method: "POST",
    body: { contact },
  });
  assert.equal(challenge.status, 200);
  await challenge.json();
  const response = await call("/auth/otp/verify", {
    method: "POST",
    body: { contact, code: "123456" },
  });
  const verification = await response.json();
  assert.equal(verification.status, "approved");
  return {
    id: verification.profile.memberId,
    call,
    async json(path, operation, expected = 200) {
      const result = await call(path, operation);
      assert.equal(result.status, expected);
      return result.json();
    },
  };
}

test("members can resume and submit their own reflection for a completed session", async () => {
  const [alice, bob] = await Promise.all([
    signedInMember("reflection-alice@example.test"),
    signedInMember("reflection-bob@example.test"),
  ]);
  const reflectionStatus = async (member) =>
    (await member.json("/programme/sessions")).find(
      (item) => item.id === "founding-briefing",
    ).reflectionStatus;
  assert.equal(await reflectionStatus(alice), "pending");
  const path = "/programme/sessions/founding-briefing/reflection";
  const draft = {
    learning: "",
    support: " More case studies ",
    contactRequested: false,
    status: "draft",
  };
  const put = (body) => ({ method: "PUT", body });

  const anonymous = await fetch(`${protectedBase}${path}`);
  assert.equal(anonymous.status, 401);
  await anonymous.json();
  assert.equal(await alice.json(path), null);

  const saved = await alice.json(path, put(draft));
  assert.equal(saved.support, "More case studies");
  assert.equal(await reflectionStatus(alice), "draft");
  assert.deepEqual(await alice.json(path), saved);
  assert.equal(await bob.json(path), null);
  await alice.json(
    path,
    put({ ...draft, support: " ", status: "submitted" }),
    400,
  );
  await alice.json(
    "/programme/sessions/programme-roundtable/reflection",
    undefined,
    404,
  );

  const submission = { ...saved, status: "submitted" };
  assert.deepEqual(await alice.json(path, put(submission)), submission);
  assert.deepEqual(await alice.json(path, put(submission)), submission);
  await alice.json(path, put(draft), 409);
  assert.deepEqual(await alice.json(path), submission);
  assert.equal(await reflectionStatus(alice), "submitted");
  assert.equal(await reflectionStatus(bob), "pending");
});

test("independently authenticated members exchange private messages, replies, files, stickers and reactions", async () => {
  const [alice, bob, outsider] = await Promise.all([
    signedInMember("chat-alice@example.test"),
    signedInMember("chat-bob@example.test"),
    signedInMember("chat-outsider@example.test"),
  ]);
  const names = await alice.json("/chat/members");
  assert.ok(names.some(({ id }) => id === bob.id));
  assert.ok(!names.some(({ id }) => id === alice.id));
  const start = (memberId) => ({ method: "POST", body: { memberId } });
  const direct = await alice.json("/chat/threads/direct", start(bob.id));
  const same = await bob.json("/chat/threads/direct", start(alice.id));
  assert.equal(direct.id, same.id);
  assert.equal(direct.participant.id, bob.id);
  assert.equal(same.participant.id, alice.id);
  const thread = `/chat/threads/${direct.id}`;
  const items = `${thread}/messages`;
  assert.equal((await outsider.call(items)).status, 404);
  assert.ok(
    (await outsider.json("/chat/threads")).every(({ id }) => id !== direct.id),
  );

  const original = await alice.json(
    items,
    {
      method: "POST",
      body: {
        clientMessageId: "from-alice",
        text: "Welcome",
        stickerId: "hello",
      },
    },
    201,
  );
  const incoming = (await bob.json(items)).items.at(-1);
  assert.equal(incoming.id, original.id);
  assert.equal(incoming.sender, "participant");
  assert.equal(incoming.authorId, alice.id);
  assert.equal(incoming.stickerId, "hello");
  assert.equal(incoming.clientMessageId, undefined);
  const reply = await bob.json(
    items,
    {
      method: "POST",
      body: {
        clientMessageId: "from-bob",
        stickerId: "thanks",
        replyToId: original.id,
      },
    },
    201,
  );
  assert.equal(reply.replyTo.id, original.id);

  const reacted = await alice.json(`${items}/${reply.id}/reaction`, {
    method: "PUT",
    body: { emoji: "👍", active: true },
  });
  assert.deepEqual(reacted.reactions, [
    { emoji: "👍", count: 1, reacted: true },
  ]);
  const responseToBob = (await bob.json(items)).items.find(
    ({ id }) => id === reply.id,
  );
  assert.deepEqual(responseToBob.reactions, [
    { emoji: "👍", count: 1, reacted: false },
  ]);

  assert.equal(
    (
      await bob.call(`${items}/${original.id}`, {
        method: "PATCH",
        body: { text: "unauthorized edit" },
      })
    ).status,
    403,
  );
  const edited = await alice.json(`${items}/${original.id}`, {
    method: "PATCH",
    body: { text: "Edited greeting" },
  });
  assert.ok(edited.editedAt);
  assert.equal(
    (await bob.json(items)).items.at(-1).replyTo.text,
    "Edited greeting",
  );

  const attachment = await alice.json(
    `${thread}/attachments`,
    {
      method: "POST",
      file: new Blob(["Synthetic member document"], { type: "text/plain" }),
      name: "เอกสาร.txt",
    },
    201,
  );
  const download = `${thread}/attachments/${attachment.id}`;
  assert.equal((await bob.call(download)).status, 404);
  const documented = await alice.json(
    items,
    {
      method: "POST",
      body: { clientMessageId: "attachment-1", attachmentId: attachment.id },
    },
    201,
  );
  const received = await bob.call(download);
  assert.equal(received.status, 200);
  assert.match(received.headers.get("Content-Disposition"), /^attachment/);
  assert.equal(received.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(await received.text(), "Synthetic member document");
  assert.equal((await outsider.call(download)).status, 404);
  const invalidAttachment = await alice.call(`${thread}/attachments`, {
    method: "POST",
    file: new Blob(["not a PNG"], { type: "image/png" }),
    name: "fake.png",
  });
  assert.equal(invalidAttachment.status, 415);

  await alice.json(`${items}/${documented.id}`, { method: "DELETE" });
  assert.equal((await bob.call(download)).status, 404);
  const deleted = (await bob.json(items)).items.at(-1);
  assert.ok(deleted.deletedAt);
  assert.equal(deleted.text, "");
  assert.equal(deleted.attachment, undefined);
});

test("group threads share messages and keep unread and mute state per member", async () => {
  const [one, two, three] = await Promise.all([
    signedInMember("group-first@example.test"),
    signedInMember("group-second@example.test"),
    signedInMember("group-third@example.test"),
  ]);
  const thread = "/chat/threads/group-a";
  const getGroup = async (member) =>
    (await member.json("/chat/threads")).find(({ id }) => id === "group-a");
  const initial = await getGroup(two);
  const first = await one.json(
    `${thread}/messages`,
    {
      method: "POST",
      body: { clientMessageId: "group-1", text: "A shared room message" },
    },
    201,
  );
  const other = await two.json(`${thread}/messages`);
  assert.equal(other.items.at(-1).id, first.id);
  assert.equal((await getGroup(two)).unread, initial.unread + 1);
  assert.ok((await getGroup(three)).unread > 0);
  assert.equal(
    (await two.call(`${thread}/read`, { method: "PUT" })).status,
    204,
  );
  assert.equal((await getGroup(two)).unread, 0);
  assert.ok((await getGroup(three)).unread > 0);
  assert.equal(
    (await two.json(`${thread}/mute`, { method: "PUT", body: { muted: true } }))
      .muted,
    true,
  );
  assert.equal((await getGroup(one)).muted, false);
});

test("the approved demo care role can reply to individual member rooms without exposing them to other members", async () => {
  const [member, other, staff] = await Promise.all([
    signedInMember("care-member@example.test"),
    signedInMember("care-other@example.test"),
    signedInMember("care@demo.test"),
  ]);
  const initial = await member.json(
    messages,
    {
      method: "POST",
      body: {
        clientMessageId: "care-request",
        text: "Can I get help with my programme?",
      },
    },
    201,
  );
  const staffInbox = await staff.json("/chat/threads");
  assert.ok(staffInbox.every(({ kind }) => kind === "concierge"));
  const staffRoom = staffInbox.find(
    ({ participant }) => participant?.id === member.id,
  );
  assert.equal(staffRoom.id, `care-${member.id}`);
  const staffMessages = `/chat/threads/${staffRoom.id}/messages`;
  assert.equal((await staff.json(staffMessages)).items.at(-1).id, initial.id);
  const reply = await staff.json(
    staffMessages,
    {
      method: "POST",
      body: {
        clientMessageId: "care-reply",
        text: "Happy to help.",
        replyToId: initial.id,
      },
    },
    201,
  );
  const memberView = (await member.json(messages)).items.at(-1);
  assert.equal(memberView.id, reply.id);
  assert.equal(memberView.sender, "team");
  assert.equal(memberView.replyTo.id, initial.id);
  assert.ok(
    (await other.json(messages)).items.every(({ id }) => id !== reply.id),
  );
  assert.equal((await other.call(staffMessages)).status, 404);
});

test("chat hide, recall, pagination, permission, account isolation", async () => {
  const a = await signedInMember("hide-a@example.test"),
    b = await signedInMember("hide-b@example.test");
  const open = (id) => ({ method: "POST", body: { memberId: id } });
  assert.equal(
    (await a.json("/chat/threads/direct", open("wang-li"))).id,
    "direct-wang",
  );
  assert.equal(
    (await a.call("/chat/threads/direct", open("narin-s"))).status,
    404,
  );
  const { id } = await a.json("/chat/threads/direct", open(b.id));
  const room = "/chat/threads/" + id,
    path = room + "/messages";
  const file = await a.json(
    room + "/attachments",
    {
      method: "POST",
      file: new Blob(["sample text"], { type: "text/plain" }),
      name: "note.txt",
    },
    201,
  );
  const post = (user, key, props) =>
    user.json(
      path,
      { method: "POST", body: { clientMessageId: key, text: key, ...props } },
      201,
    );
  const m = await post(a, "secret", { attachmentId: file.id });
  const quote = await post(a, "quote", { replyToId: m.id });
  const removal = path + "/" + m.id;
  assert.equal((await b.call(removal, { method: "DELETE" })).status, 403);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await b.call(removal + "?scope=me", { method: "DELETE" })).status,
      204,
    );
  assert.equal((await b.call(room + "/attachments/" + file.id)).status, 404);
  assert.equal((await a.call(room + "/attachments/" + file.id)).status, 200);
  let visible = await b.json(path);
  assert.deepEqual(visible.hiddenIds, [m.id]);
  assert.equal(visible.items.length, 1);
  assert.equal(visible.items[0].replyTo, undefined);
  assert.equal((await a.json(path)).items[1].replyTo.text, "secret");
  const other = await post(a, "other", { stickerId: "thanks" });
  for (let i = 0; i < 23; i++) await post(a, "more" + i);
  await a.json(path + "/" + other.id, { method: "DELETE" });
  visible = await b.json(path);
  assert.equal(visible.items.length, 20);
  assert.deepEqual(visible.recalledIds, [other.id]);
  const older = await b.json(path + "?cursor=" + visible.nextCursor);
  assert.ok(older.items.find((v) => v.id === other.id).deletedAt);
  assert.ok(!older.items.some((v) => v.id === m.id));
  assert.equal(
    (await a.call(path + "/" + quote.id + "?scope=me", { method: "DELETE" }))
      .status,
    204,
  );
  assert.ok(
    (await b.json(path + "?cursor=" + visible.nextCursor)).items.some(
      (v) => v.id === quote.id,
    ),
  );
});

test("pins and direct-chat nicknames belong only to the signed-in member", async () => {
  const contact = "pin-alice@example.test";
  const [alice, bob] = await Promise.all([
    signedInMember(contact),
    signedInMember("pin-bob@example.test"),
  ]);
  const put = (body) => ({ method: "PUT", body });
  const direct = await alice.json("/chat/threads/direct", {
    method: "POST",
    body: { memberId: bob.id },
  });
  const room = "/chat/threads/" + direct.id;
  const list = async (member, id) =>
    (await member.json("/chat/threads")).find((thread) => thread.id === id);
  assert.equal(
    (await alice.json(concierge + "/pin", put({ pinned: false }))).pinned,
    false,
  );
  await alice.json(room + "/pin", put({ pinned: true }));
  const named = await alice.json(
    room + "/nickname",
    put({ nickname: "  คุณบ๊อบ  " }),
  );
  assert.equal(named.title, direct.title);
  assert.equal(named.nickname, "คุณบ๊อบ");
  assert.equal(named.pinned, true);
  assert.equal((await list(bob, direct.id)).nickname, undefined);
  assert.equal((await list(bob, direct.id)).pinned, false);
  const again = await signedInMember(contact);
  assert.deepEqual(await list(again, direct.id), named);
  assert.equal((await list(again, "rm-concierge")).pinned, false);
  await again.json(room + "/nickname", put({ nickname: "" }));
  assert.equal((await list(again, direct.id)).nickname, undefined);
  await again.json(room + "/pin", put({ pinned: "true" }), 422);
  await again.json(room + "/nickname", put({ nickname: "あ".repeat(41) }), 422);
  await again.json(concierge + "/nickname", put({ nickname: "team" }), 404);
});

test("member-created subgroups isolate participants, messages and caller preferences", async () => {
  const [alice, bob, chai, outsider, staff] = await Promise.all(
    [
      "create-alice",
      "create-bob",
      "create-chai",
      "create-outsider",
      "care",
    ].map((name) => signedInMember(name + "@demo.test")),
  );
  const path = "/chat/threads/group";
  const group = (memberIds, title = " Bangkok • 上海 ") => ({
    method: "POST",
    body: { title, memberIds },
  });
  for (const ids of [[], [alice.id], [bob.id, bob.id], [""]]) {
    await alice.json(path, group(ids), 422);
  }
  await alice.json(path, group([bob.id], " "), 422);
  await alice.json(path, group([bob.id], "a".repeat(61)), 422);
  await alice.json(path, group([bob.id, "unavailable"]), 404);
  await alice.json(path, group(["narin-s"]), 404);
  await staff.json(path, group([bob.id]), 404);
  const created = await alice.json(path, group([bob.id, chai.id]), 201);
  assert.equal(created.title, "Bangkok • 上海");
  assert.equal(created.kind, "subgroup");
  assert.equal(created.participant, undefined);
  assert.deepEqual(
    created.participants.map((person) => person.id),
    [alice.id, bob.id, chai.id],
  );
  const room = "/chat/threads/" + created.id;
  const find = async (member) =>
    (await member.json("/chat/threads")).find(
      (thread) => thread.id === created.id,
    );
  const put = (body) => ({ method: "PUT", body });
  assert.deepEqual(await find(chai), created);
  await bob.json(room + "/pin", put({ pinned: true }));
  await bob.json(room + "/mute", put({ muted: true }));
  const message = {
    method: "POST",
    body: { clientMessageId: "subgroup-message", text: "สวัสดีครับ" },
  };
  await alice.json(room + "/messages", message, 201);
  assert.equal(
    (await bob.json(room + "/messages")).items[0].text,
    message.body.text,
  );
  const own = await find(bob);
  assert.equal(own.pinned, true);
  assert.equal(own.muted, true);
  assert.equal(own.unread, 1);
  assert.equal((await find(chai)).pinned, false);
  assert.equal((await find(chai)).muted, false);
  assert.equal((await find(alice)).unread, 0);
  for (const member of [outsider, staff]) {
    assert.equal(await find(member), undefined);
    await member.json(room + "/messages", undefined, 404);
    await member.json(room + "/messages", message, 404);
    await member.json(room + "/pin", put({ pinned: true }), 404);
    await member.json(room + "/read", put({}), 404);
  }
  const pair = await alice.json(path, group(["wang-li"]), 201);
  assert.deepEqual(
    pair.participants.map((person) => person.id),
    [alice.id, "wang-li"],
  );
});
