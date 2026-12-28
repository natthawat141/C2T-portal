import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Response } from "express";
import {
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Access } from "../src/access/session.guard.js";
import { Database } from "../src/database/database.module.js";
import {
  avatarOf,
  avatarReference,
  storeAvatar,
} from "../src/member/avatar.js";
import { MemberController } from "../src/member/community.controller.js";
import { OnboardingController } from "../src/member/onboarding.controller.js";
import { migrateAvatars } from "../scripts/migrate-avatars.js";
import { migrateTestDatabase } from "./migrate.js";

const folder = mkdtempSync(join(tmpdir(), "c2t-member-avatars-"));
process.env.NODE_ENV = "test";
process.env.C2T_STORAGE = "local";
process.env.C2T_OBJECT_DIR = join(folder, "objects");
process.env.DATABASE_URL = "file:" + join(folder, "member.db");
const db = new Database();
const members = new MemberController(db);
const onboarding = new OnboardingController(db);
// A one-pixel grayscale JPEG.
const bytes = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z",
  "base64",
);
const jpeg = "data:image/jpeg;base64," + bytes.toString("base64");

function access(id: string, cohortId = "one"): Access {
  return {
    memberId: id,
    enrollmentId: id + "-enrollment",
    cohortId,
    tokenHash: "",
  };
}
const owner = access("owner");
const peer = access("peer");
const other = access("other", "two");
const form = {
  displayName: "Test",
  organization: "",
  position: "",
  location: "",
  profileBio: "",
  preferredLanguage: "th",
  visibility: "members_only",
  birthDate: null,
};
const draft = {
  ...form,
  step: "review",
  gender: "unspecified",
  genderSelfText: "",
  career: "other",
  industry: "",
  interestsTopics: "",
  networkingGoals: "",
  birthDate: "",
  updatedAt: new Date().toISOString(),
  avatarUrl: jpeg,
};

before(async () => {
  migrateTestDatabase();
  for (const [index, id] of ["one", "two"].entries())
    await db.cohort.create({ data: { id, label: id, number: index + 1 } });
  for (const user of [owner, peer, other, access("legacy"), access("direct")])
    await db.enrollment.create({
      data: {
        id: user.enrollmentId,
        cohort: { connect: { id: user.cohortId } },
        status: "approved",
        member: { create: { id: user.memberId, displayName: user.memberId } },
      },
    });
});

after(async () => {
  await db.$disconnect();
  rmSync(folder, { recursive: true, force: true });
});

async function read(user: Access, url: string) {
  const memberId = url.split("/").at(-2)!;
  const digest = url.split("/").at(-1)!;
  let result: Buffer | undefined;
  const response = {
    set() {
      return this;
    },
    type(mime: string) {
      assert.equal(mime, "image/jpeg");
      return this;
    },
    send(value: Buffer) {
      result = value;
    },
  };
  await members.avatar(user, memberId, digest, response as unknown as Response);
  return result;
}

test("draft and directory resolve through the session and current sharing state", async () => {
  const { url } = avatarReference(owner.memberId, bytes);
  await onboarding.save(owner, draft);
  const enrollment = await db.enrollment.findUniqueOrThrow({
    where: { id: owner.enrollmentId },
  });
  assert.equal(avatarOf(enrollment.draft), url);
  assert.deepEqual(await read(owner, url), bytes);
  await assert.rejects(read(peer, url), NotFoundException);
  await assert.rejects(
    onboarding.save(peer, { ...draft, avatarUrl: url }),
    UnprocessableEntityException,
  );
  await onboarding.save(owner, { ...draft, avatarUrl: url });
  await onboarding.complete(owner, { ...draft, avatarUrl: url });
  const saved = await db.member.findUniqueOrThrow({
    where: { id: owner.memberId },
  });
  assert.equal(avatarOf(saved.profile), url);
  assert.equal((await members.card(owner)).avatarUrl, url);
  assert.equal((await members.detail(peer, owner.memberId)).avatarUrl, url);
  assert.deepEqual(await read(peer, url), bytes);
  await assert.rejects(read(other, url), NotFoundException);
  await members.update(owner, {
    ...form,
    avatarUrl: url,
    visibility: "hidden",
  });
  await assert.rejects(read(peer, url), NotFoundException);
  assert.deepEqual(await read(owner, url), bytes);
  await members.update(owner, form);
  await db.memberConnection.create({
    data: {
      firstId: owner.enrollmentId,
      secondId: peer.enrollmentId,
      state: "blocked",
      actorId: owner.enrollmentId,
    },
  });
  await assert.rejects(read(peer, url), NotFoundException);
  await db.memberConnection.updateMany({
    data: { actorId: peer.enrollmentId },
  });
  await assert.rejects(read(peer, url), NotFoundException);
  await members.update(owner, { ...form, avatarUrl: "" });
  await assert.rejects(read(owner, url), NotFoundException);
  await assert.rejects(
    members.update(owner, { ...form, avatarUrl: url }),
    UnprocessableEntityException,
  );
});

test("onboarding without a draft and profile replacements upload independently", async () => {
  const direct = access("direct");
  await onboarding.complete(direct, draft);
  const prior = (await members.get(direct)).avatarUrl!;
  assert.deepEqual(await read(direct, prior), bytes);
  const next = Buffer.from(bytes);
  next[25] = 7;
  const updated = await members.update(direct, {
    ...form,
    avatarUrl: "data:image/jpeg;base64," + next.toString("base64"),
  });
  assert.notEqual(updated.avatarUrl, prior);
  assert.deepEqual(await read(direct, updated.avatarUrl!), next);
  await assert.rejects(read(direct, prior), NotFoundException);
  await assert.rejects(
    members.update(direct, {
      ...form,
      avatarUrl: "data:image/jpeg;base64,SGVsbG8=",
    }),
    UnprocessableEntityException,
  );
  await assert.rejects(
    storeAvatar(direct.memberId, prior, { avatarUrl: updated.avatarUrl }),
    UnprocessableEntityException,
  );
  assert.equal((await members.get(direct)).avatarUrl, updated.avatarUrl);
});

test("unavailable object storage leaves the previous draft and registration intact", async () => {
  await onboarding.save(other, { ...draft, avatarUrl: "" });
  process.env.C2T_OBJECT_DIR = join(folder, "member.db");
  try {
    await assert.rejects(
      onboarding.save(other, draft),
      ServiceUnavailableException,
    );
    await assert.rejects(
      onboarding.complete(other, draft),
      ServiceUnavailableException,
    );
  } finally {
    process.env.C2T_OBJECT_DIR = join(folder, "objects");
  }
  const row = await db.enrollment.findUniqueOrThrow({
    where: { id: other.enrollmentId },
    include: { member: true },
  });
  assert.equal(row.completedAt, null);
  assert.equal(row.member.profile, null);
  assert.equal(avatarOf(row.draft), "");
});

test("migration is dry by default, preserves unrelated JSON, verifies each photo and resumes", async () => {
  const user = access("legacy");
  await db.member.update({
    where: { id: user.memberId },
    data: { profile: { ...form, avatarUrl: jpeg } },
  });
  await db.enrollment.update({
    where: { id: user.enrollmentId },
    data: { draft },
  });
  assert.equal((await members.get(user)).avatarUrl, jpeg);
  assert.deepEqual(await migrateAvatars(db), {
    found: 2,
    migrated: 0,
    invalid: 0,
    changed: 0,
  });
  assert.equal((await members.get(user)).avatarUrl, jpeg);
  assert.deepEqual(await migrateAvatars(db, true), {
    found: 2,
    migrated: 2,
    invalid: 0,
    changed: 0,
  });
  assert.equal((await migrateAvatars(db, true)).found, 0);
  const { url } = avatarReference(user.memberId, bytes);
  const row = await db.enrollment.findUniqueOrThrow({
    where: { id: user.enrollmentId },
    include: { member: true },
  });
  assert.deepEqual(row.member.profile, { ...form, avatarUrl: url });
  assert.deepEqual(row.draft, { ...draft, avatarUrl: url });
  assert.deepEqual(await read(user, url), bytes);
  const invalid = { ...draft, avatarUrl: "data:image/jpeg;base64,SGVsbG8=" };
  await db.enrollment.update({
    where: { id: user.enrollmentId },
    data: { draft: invalid },
  });
  assert.equal((await migrateAvatars(db, true)).invalid, 1);
  assert.deepEqual(
    (
      await db.enrollment.findUniqueOrThrow({
        where: { id: user.enrollmentId },
      })
    ).draft,
    invalid,
  );
});
