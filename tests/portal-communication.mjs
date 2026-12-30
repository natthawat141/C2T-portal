import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export const avatarFixture = () =>
  readFile(new URL("../packages/brand/rm-demo.jpg", import.meta.url));

export async function verifyDealRoom({
  service,
  root,
  rm,
  member,
  one,
  two,
  task,
  fileBody,
}) {
  const actor = (await rm.load()).context;
  const cohort = "cohorts/" + actor.cohort + "/";
  async function upload(purpose, fileName, data) {
    const reply = await fetch(service + cohort + "media/" + purpose, {
      method: "POST",
      headers: {
        cookie: rm.getCookie(),
        "x-office-grant": actor.grant,
        "x-c2t-actor": actor.id,
        "x-c2t-file-name": encodeURIComponent(fileName),
        "content-type": "application/octet-stream",
      },
      body: data,
    });
    assert.equal(reply.status, 201, "Upload " + purpose);
    const file = await reply.json();
    assert.deepEqual(Object.keys(file), ["uploadId"]);
    return file;
  }

  const portrait = await avatarFixture();
  const { uploadId } = await upload("avatar", "ทีม.jpg", portrait);
  await rm.send(cohort + "staff-profile", {
    name: actor.name,
    expectedUser: actor.id,
    expectedName: actor.name,
    expectedAvatar: null,
    avatarUploadId: uploadId,
  });
  const avatar = (await rm.load()).context.avatar;
  assert(
    avatar && (await one.load()).team.peers.some((p) => p.avatar === avatar),
  );
  assert.deepEqual(
    Buffer.from(await (await one.media(avatar, "staff-avatars")).arrayBuffer()),
    portrait,
  );
  assert.equal((await member.media(avatar, "staff-avatars")).status, 403);

  const deal = task.id;
  const owner = (await one.load()).context.id;
  const read = async (user) =>
    (await user.load()).dealChats?.find((t) => t.dealId === deal);
  const memberRooms = async () =>
    (await member.load()).chat.threads.filter((t) => t.kind === "deal");
  const introduction = {
    deal,
    version: task.version,
    owner,
    text: "แนะนำทีมที่จะช่วยประสานงาน",
  };
  await rm.post("conversation.open", introduction, 403);
  await one.post("deal.accept", { id: deal, version: task.version });
  const accepted = (await one.load()).deals.find((t) => t.id === deal);
  assert(!accepted.awaitingAcceptance);
  await rm.post("conversation.open", {
    ...introduction,
    version: accepted.version,
  });
  const room = (await read(rm)).id;
  assert.equal((await read(one)).posts.length, 1);
  assert.equal(
    (await memberRooms()).find((t) => t.id === room).posts.length,
    1,
  );
  for (const user of [root, two]) {
    assert(!(await read(user)));
    await user.post("conversation.send", { room, text: "ไม่ได้รับอนุญาต" }, 403);
  }

  const file = await upload("chat", "รายการ.pdf", fileBody);
  await rm.post("conversation.send", { room, file });
  const post = (await read(one)).posts.at(-1);
  for (const user of [one, rm, member])
    assert.deepEqual(
      Buffer.from(await (await user.media(post.file.id)).arrayBuffer()),
      fileBody,
    );
  await member.post("conversation.send", {
    room,
    quote: post.id,
    stickerId: "thanks",
  });
  const reply = (await read(one)).posts.at(-1);
  assert.equal(reply.stickerId, "thanks");
  assert.equal(reply.quote.id, post.id);
  await one.post("conversation.read", { room, last: reply.id });
  assert.equal((await read(one)).unread, 0);
  console.log(
    "Protected staff avatar, ticket acceptance, shared member conversation with file, sticker, quote and read receipt",
  );
  return async () => {
    for (const user of [one, two, rm, member]) {
      assert.equal((await user.media(post.file.id)).status, 403);
      await user.post("conversation.send", { room, text: "ห้องเก่า" }, 403);
    }
    assert(!(await memberRooms()).some((t) => t.id === room));
    assert(!(await read(one)) && !(await read(two)) && !(await read(rm)));
    console.log(
      "Reassigning the ticket retired the previous room and all its attachment links",
    );
  };
}

// Start with real portal accounts, without the demo's pre-approved manager grant.
export async function verifyManagerDispatch({
  root,
  reviewer,
  clerk,
  manager,
  member,
  person,
  rm,
  rmCtx,
}) {
  const contact = "manager@c2t.test";
  const account = await root.post("staff.create", { name: "manager", contact });
  const reason = "มอบหมายผู้ดูแลทีมหลัก";
  assert((await clerk.load()).accounts.some((a) => a.id === account.id));
  const { id } = await clerk.post("grant.request", {
    user: account.id,
    role: "H",
    team: "main",
    reason,
    until: new Date(Date.now() + 86400000).toISOString(),
  });
  await reviewer.post("grant.review", { id, approve: true, reason });
  await reviewer.post("grant.apply", { id, reason }, 403);
  await root.post("grant.apply", { id, reason });
  const lead = await manager.login(contact);
  assert.equal(lead.role, "H");
  assert.equal(lead.team, rmCtx.team);
  const handoffNote = "ตรวจคนดูแลที่พูดภาษาอังกฤษได้";
  await root.post("member.dispatch", {
    ids: [person],
    owner: lead.grant,
    reason: handoffNote,
  });
  const inbox = (await manager.load()).people.find((p) => p.id === person);
  assert(!inbox.owner);
  assert.equal(inbox.rmHandoff.manager, lead.grant);
  assert(!inbox.rmHandoff.inactive && !inbox.rmHandoff.unstaffed);
  assert.equal(inbox.rmHandoff.note, handoffNote);
  assert(!JSON.stringify(await member.load()).includes(handoffNote));
  await manager.post("member.assign", {
    ids: [person],
    owner: rmCtx.grant,
    reason: "ดูแลรุ่นแรก",
  });
  const assigned = (await rm.load()).people.find((p) => p.id === person);
  assert.equal(assigned.owner, rmCtx.grant);
  assert.equal(assigned.introduction.owner, rmCtx.grant);
  assert(!(await root.load()).people.find((p) => p.id === person).rmHandoff);
  console.log(
    "Portal · independent approval for a new manager, Root dispatch, team assignment and RM introduction",
  );
}
