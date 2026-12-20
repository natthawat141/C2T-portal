import { resolve } from "node:path";
import { Database } from "../src/database/database.module.js";
import { databaseUrl } from "../src/database/config.js";

export async function seedOperations(db: Database) {
  if (
    (process.env.NODE_ENV ?? "development") !== "development" ||
    databaseUrl() !== "file:" + resolve(".local/c2t.db")
  )
    throw new Error("Local development data only");
  const cohortId = "demo-cohort";
  const startsAt = new Date();
  startsAt.setUTCDate(startsAt.getUTCDate() + 3);
  startsAt.setUTCHours(6, 0, 0, 0);
  const sessionId = "demo-business-visit";
  await db.$transaction(async (tx) => {
    await tx.programmeSession.upsert({
      where: { id: sessionId },
      create: {
        id: sessionId,
        cohortId,
        title: "Business Site Visit",
        description: "นัดหมายจำลองสำหรับทีม Support",
        venue: "Bangkok · ห้องรับรอง",
        startsAt,
        endsAt: new Date(+startsAt + 7200000),
        publishedAt: new Date(),
      },
      update: {},
    });
    for (const [i, displayName] of [
      "Lin Mei",
      "Chen Wei",
      "ณัฐพล ส.",
      "ปวริศา ว.",
    ].entries()) {
      const id = "demo-follow-up-" + i;
      await tx.member.upsert({
        where: { id },
        create: {
          id,
          displayName,
          registeredName: displayName,
          contact: i === 3 ? "demo-bd@c2t.test" : "+1202555010" + i,
        },
        update: {},
      });
      await tx.enrollment.upsert({
        where: { id },
        create: {
          id,
          memberId: id,
          cohortId,
          createdAt: new Date(),
          status: "approved",
          rmGrantId: i === 2 ? null : "demo-staff-rm",
        },
        update: {},
      });
      if (i === 0 || i === 1) {
        const key = { sessionId, enrollmentId: id };
        await tx.supportCall.upsert({
          where: { enrollmentId_sessionId: key },
          create: {
            ...key,
            outcome: i === 0 ? "retry" : "confirmed",
            nextAt: i === 0 ? new Date(Date.now() + 3600000) : null,
          },
          update: {},
        });
      }
      if (i === 3)
        await tx.businessDeal.upsert({
          where: { id: "demo-referral" },
          create: {
            id: "demo-referral",
            enrollmentId: id,
            topic: "ขอคุยกับพันธมิตรด้านโลจิสติกส์ในเซี่ยงไฮ้",
          },
          update: {},
        });
    }
  });
}
