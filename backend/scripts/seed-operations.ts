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
    const owner = await tx.administrator.findUniqueOrThrow({
      where: { contact: "bd@c2t.test" },
    });
    for (const [i, displayName] of [
      "Lin Mei",
      "Chen Wei",
      "ณัฐพล ส.",
      "ปวริศา ว.",
      "Liu Fang",
      "Xu Jian",
      "ธนา พ.",
      "ศรัณย์ ก.",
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
          status: i === 7 ? "pending" : "approved",
          rmGrantId: i === 2 || i === 7 ? null : "demo-staff-rm",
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
      if (i > 3 && i < 7) {
        const stage = (["contacted", "negotiating", "won"] as const)[i - 4]!;
        const leadId = "demo-pipeline-" + i;
        await tx.businessDeal.upsert({
          where: { id: leadId },
          create: {
            id: leadId,
            stage,
            ownerId: owner.id,
            enrollmentId: id,
            topic: [
              "หาผู้แทนจำหน่ายในไทย",
              "จับคู่โรงงานบรรจุภัณฑ์",
              "แนะนำพาร์ตเนอร์ด้านขนส่ง",
            ][i - 4]!,
            nextStep: [
              "นัดคุยกับทีมจัดซื้อ",
              "รอตรวจข้อเสนอร่วมกัน",
              "ทั้งสองฝ่ายนัดเริ่มงานแล้ว",
            ][i - 4]!,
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
    for (const [days, title, venue] of [
      [-5, "Founding Cohort Briefing", "Bangkok · ห้องประชุม 1"],
      [7, "Cross-border Growth Strategy", "Bangkok · ห้องประชุม 2"],
      [14, "Executive Networking Dinner", "Bangkok · Member Lounge"],
    ] as const) {
      const id = "demo-programme-" + days;
      const start = new Date();
      start.setUTCDate(start.getUTCDate() + days);
      start.setUTCHours(days === 14 ? 11 : 2, 0, 0, 0);
      await tx.programmeSession.upsert({
        where: { id },
        create: {
          id,
          cohortId,
          title,
          venue,
          description: "คาบตัวอย่างสำหรับทดสอบหลังบ้าน",
          startsAt: start,
          endsAt: new Date(+start + 7200000),
          publishedAt: new Date(Math.min(Date.now(), +start - 3600000)),
        },
        update: {},
      });
    }
  });
}
