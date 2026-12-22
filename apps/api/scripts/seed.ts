import { ClassroomController } from "../src/admin/classroom/classroom.controller.js";
import { TeamResultController } from "../src/admin/scores/team-result.controller.js";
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
  const rehearsal = process.env.C2T_REHEARSAL === "100";
  if (
    rehearsal &&
    ((await db.cohort.count()) ||
      (await db.member.count()) ||
      (await db.administrator.count()))
  )
    throw new Error("Rehearsal requires an empty local database");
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
      create: {
        contact,
        displayName:
          name === "rm"
            ? "Mali"
            : name === "lead"
              ? "Kanya"
              : name === "support"
                ? "Narin"
                : undefined,
      },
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
  if (rehearsal) {
    // The regular demo has eight approved learners and one pending application.
    const extra = Array.from({ length: 92 }, (_, i) => ({
      id: "trial-" + (i + 9),
      contact: "trial-" + (i + 9) + "@c2t.test",
      displayName: "ผู้เรียนทดสอบ " + (i + 9),
    }));
    await db.member.createMany({ data: extra });
    await db.enrollment.createMany({
      data: extra.map(({ id }) => ({
        id,
        memberId: id,
        cohortId,
        status: "approved" as const,
      })),
    });
  }
  await seedOperations(db);
  const judge = await db.administrator.findUniqueOrThrow({
    where: { contact: "judge@c2t.test" },
  });
  await db.staffGrant.upsert({
    where: { id: "demo-judge-completed" },
    create: {
      id: "demo-judge-completed",
      administratorId: judge.id,
      cohortId,
      role: "E",
      taskId: "demo-programme--5",
      state: "active",
      reason: "ทดลองส่งคะแนนทีมสำหรับคาบที่จบแล้ว",
    },
    update: {},
  });
  if (rehearsal) {
    const classroom = new ClassroomController(db);
    const groups = await classroom.create(preview.id, cohortId, {
      names: Array.from(
        { length: 10 },
        (_, i) => "Group " + String(i + 1).padStart(2, "0"),
      ),
    });
    const members = await db.enrollment.findMany({
      where: { cohortId, status: "approved" },
      orderBy: { memberId: "asc" },
    });
    if (members.length !== 100)
      throw new Error("Unexpected rehearsal class size");
    await classroom.place(preview.id, cohortId, {
      rows: members.map((m, i) => ({
        enrollmentId: m.id,
        version: 0,
        groupId: groups[i % groups.length]!.id,
      })),
    });
    const current = await db.cohort.findUniqueOrThrow({
      where: { id: cohortId },
    });
    const publication = await classroom.publish(preview.id, cohortId, {
      published: true,
      rosterVersion: current.rosterVersion,
    });
    await new TeamResultController(db).change(
      judge.id,
      cohortId,
      "demo-programme--5",
      {
        action: "submit",
        version: 0,
        rosterVersion: publication.rosterVersion,
        results: groups.map((g, i) => ({ groupId: g.id, score: 96 - 2 * i })),
        reason: "คะแนนจำลองจากกิจกรรมกลุ่ม รอ Director ตรวจ",
      },
    );
    console.log(
      "Rehearsal ready with 100 learners, 10 groups and a pending team score review.",
    );
  }
  console.log("Local example member, cohort and class ready.");
} finally {
  await db.$disconnect();
}
