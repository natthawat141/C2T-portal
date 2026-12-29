import { z } from "zod";
import type { Tx } from "../policy.js";
import { chooseScope, resolveIdentity, workSession } from "./access.js";
import { assert, check, Facts, fresh, lockOfficeWrites } from "./facts.js";

const profile = z.strictObject({
  expectedUser: z.string(),
  expectedName: z.string(),
  name: z.string().trim().min(1).max(120),
});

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
  if (name === me.name) return me;
  fresh(
    expectedName === me.name,
    "ชื่อเปลี่ยนจากอีกหน้าต่างแล้ว กรุณาปิดและเปิดโปรไฟล์ใหม่เพื่อตรวจสอบ",
  );

  // Workspace and the member-facing care directory read different stores.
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
  return { ...me, name, contexts: me.contexts.map((c) => ({ ...c, name })) };
}
