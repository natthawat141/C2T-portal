import { seedOperations } from "./seed-operations.js";
import { Database } from "../src/database/database.module.js";
import { resolve } from "node:path";
import { databaseUrl } from "../src/database/config.js";

if (
  (process.env.NODE_ENV ?? "development") !== "development" ||
  databaseUrl() !== "file:" + resolve(".local/c2t.db")
) {
  throw new Error(
    "Sample data is limited to the default development database.",
  );
}

const db = new Database();
try {
  const memberId = "demo-member";
  const cohortId = "demo-cohort";
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(2, 0, 0, 0);
  await db.$transaction([
    db.administrator.upsert({
      where: { contact: "admin@c2t.test" },
      create: { contact: "admin@c2t.test" },
      update: {},
    }),
    db.member.upsert({
      where: { id: memberId },
      create: {
        id: memberId,
        displayName: "Demo Member",
        registeredName: "Demo Member",
        contact: "member@c2t.test",
      },
      update: { registeredName: "Demo Member", contact: "member@c2t.test" },
    }),
    db.cohort.upsert({
      where: { id: cohortId },
      create: { id: cohortId, label: "C2T Demo", number: 1 },
      update: { number: 1 },
    }),
    db.enrollment.upsert({
      where: { memberId_cohortId: { memberId, cohortId } },
      create: { memberId, cohortId, status: "approved" },
      update: {},
    }),
    db.programmeSession.upsert({
      where: { id: "demo-roundtable" },
      create: {
        id: "demo-roundtable",
        cohortId,
        title: "China–Thailand Roundtable",
        description: "ตัวอย่างนัดหมายสำหรับทดสอบระบบ C2T",
        venue: "Demo room",
        startsAt: tomorrow,
        endsAt: new Date(tomorrow.getTime() + 90 * 60_000),
        publishedAt: new Date(),
      },
      update: {},
    }),
  ]);
  for (const [name, role] of [
    ["support", "L"],
    ["bd", "B"],
    ["super", "S"],
    ["super2", "S"],
    ["director", "D"],
    ["admin", "P"],
    ["lead", "H"],
    ["center", "C"],
    ["rm", "R"],
    ["judge", "E"],
    ["viewer", "V"],
  ] as const) {
    const contact = name + "@c2t.test";
    const administrator = await db.administrator.upsert({
      where: { contact },
      create: { contact },
      update: {},
    });
    const id = "demo-staff-" + name;
    await db.staffGrant.upsert({
      where: { id },
      create: {
        id,
        role,
        administratorId: administrator.id,
        cohortId: role === "S" ? null : cohortId,
        team: ["R", "C", "H"].includes(role) ? "main" : null,
        queue: role === "C" ? "th" : null,
        taskId: role === "E" ? "demo-roundtable" : null,
        state: "active",
        reason: "บัญชีทดสอบเฉพาะเครื่อง",
      },
      update: {},
    });
  }
  // Combined development workspace uses ordinary cohort grants only. Tech stays separate.
  const contact = "workspace@c2t.test";
  const preview = await db.administrator.upsert({
    where: { contact },
    create: { contact },
    update: {},
  });
  for (const role of ["L", "D", "B"] as const) {
    const id = "demo-workspace-" + role;
    await db.staffGrant.upsert({
      where: { id },
      create: {
        id,
        administratorId: preview.id,
        cohortId,
        role,
        state: "active",
        reason: "ทดลองงานข้ามฝ่ายในฐานสาธิต",
      },
      update: {},
    });
  }
  await seedOperations(db);
  console.log("Local example member, cohort and class ready.");
} finally {
  await db.$disconnect();
}
