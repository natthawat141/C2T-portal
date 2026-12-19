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
    db.member.upsert({
      where: { id: memberId },
      create: { id: memberId, displayName: "Demo Member" },
      update: {},
    }),
    db.cohort.upsert({
      where: { id: cohortId },
      create: { id: cohortId, label: "C2T Demo" },
      update: {},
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
  console.log("Local example member, cohort and class ready.");
} finally {
  await db.$disconnect();
}
