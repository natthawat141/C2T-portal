import { z } from "zod";
import { type Ctx, found } from "./facts.js";
import { getObject } from "../../storage/objects.js";
import { type StoredMedia, takeMedia } from "./media.js";
import type { Tx } from "../policy.js";
import { chooseScope, resolveIdentity, workSession } from "./access.js";
import { assert, check, Facts, fresh, lockOfficeWrites } from "./facts.js";

const profile = z.strictObject({
  expectedUser: z.string(),
  expectedName: z.string(),
  expectedAvatar: z.string().nullable().optional(),
  avatarUploadId: z.string().min(1).max(150).nullable().optional(),
  name: z.string().trim().min(1).max(120),
});

export function staffAvatar(c: Ctx, accountId: string) {
  return c.sys.get<StoredMedia>("staffAvatar", accountId)?.file.id;
}

export async function staffAvatarForDownload(c: Ctx, id: string) {
  const own = staffAvatar(c, c.a.id) === id;
  check(c.a.role !== "M" && c.a.role !== "Y");
  if (!own) {
    check(c.a.pages.includes("team"));
    const { canSeePeerAvatar } = await import("./team-access.js");
    check(await canSeePeerAvatar(c, id));
  }
  const avatar = found(
    c.sys.list<StoredMedia>("staffAvatar").find((row) => row.file.id === id),
  );
  return { mime: avatar.file.mime, download: () => getObject(avatar.key) };
}

export async function updateStaffProfile(
  tx: Tx,
  sessionHash: string,
  cohort: string,
  grant: string,
  body: unknown,
) {
  await lockOfficeWrites(tx);
  const identity = await resolveIdentity(tx, sessionHash);
  check(identity.staff, "เฉพาะเจ้าหน้าที่ภายในเท่านั้น");
  const sys = await Facts.load(tx, "system");
  const me = await workSession(tx, sys, identity);
  const actor = chooseScope(me, cohort, grant);
  check(actor.role !== "Y", "เฉพาะเจ้าหน้าที่ภายในเท่านั้น");

  const parsed = profile.safeParse(body);
  assert(parsed.success, "กรุณาระบุเฉพาะชื่อที่แสดงไม่เกิน 120 ตัวอักษร");
  const { name, expectedUser, expectedName } = parsed.data;
  // Root grants are shared across accounts. A second tab can change the cookie.
  check(expectedUser === actor.id, "บัญชีเปลี่ยนแล้ว กรุณาเปิดพื้นที่ทำงานใหม่");
  assert(
    /[\p{L}\p{N}]/u.test(name) &&
      !/[@\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]|\d{7}/u.test(name),
    "กรุณาใช้ชื่อที่แสดงโดยไม่ใส่อีเมลหรือเบอร์โทรศัพท์",
  );
  const { avatarUploadId, expectedAvatar } = parsed.data;
  if (name === me.name && avatarUploadId === undefined) return me;
  if (avatarUploadId !== undefined) {
    fresh(
      expectedAvatar === (actor.avatar ?? null),
      "รูปโปรไฟล์เปลี่ยนจากอีกหน้าต่างแล้ว กรุณาเปิดโปรไฟล์ใหม่",
    );
  }
  fresh(
    expectedName === me.name,
    "ชื่อเปลี่ยนจากอีกหน้าต่างแล้ว กรุณาปิดและเปิดโปรไฟล์ใหม่เพื่อตรวจสอบ",
  );

  // Workspace and the member-facing care directory read different stores.
  if (avatarUploadId === null) sys.remove("staffAvatar", actor.id);
  else if (avatarUploadId) {
    const f = await Facts.load(tx, cohort);
    const picture = takeMedia(f, actor, "avatar", avatarUploadId);
    sys.set("staffAvatar", actor.id, picture);
    await f.save(tx, false);
  }
  sys.set("name", actor.id, name);
  await sys.save(tx, false);
  await tx.administrator.update({
    where: { id: actor.id, enabled: true },
    data: { displayName: name },
  });
  await tx.staffAction.create({
    data: {
      administratorId: actor.id,
      cohortId: actor.cohort,
      action: "staff.profile",
      entityId: actor.id,
      permission: actor.role,
      grantId: actor.grant,
    },
  });
  const avatar = sys.get<StoredMedia>("staffAvatar", actor.id)?.file.id;
  return {
    ...me,
    name,
    contexts: me.contexts.map((c) => ({
      ...c,
      name,
      avatar: c.role === "Y" ? undefined : avatar,
    })),
  };
}
