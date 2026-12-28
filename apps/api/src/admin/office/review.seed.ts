import { meta } from "./facts.js";
import { seedLessons } from "./review.history.js";
import type {
  AccessProfile,
  Invite,
  Need,
  OfficeRole,
  Mark,
  Timeline,
  Post,
} from "@c2t/types/office";
import type { Database } from "../../database/database.module.js";
import type { StaffRole } from "../../generated/prisma/client.js";
import { policies } from "./access.js";
import {
  Facts,
  createInvite,
  courseDefaults,
  eventDefaults,
  keyFor,
  now,
  pushNotice,
  uid,
} from "./facts.js";

export const examples: { id: string; role: OfficeRole; name: string }[] = [
  { id: "lead", role: "L", name: "อรพรรณ ศรีสุข" },
  { id: "rm", role: "R", name: "พิมพ์ชนก วงศ์เจริญ" },
  { id: "rm2", role: "R", name: "ณัฐวุฒิ พรชัย" },
  { id: "manager", role: "H", name: "หลิน เหม่ย" },
  { id: "service", role: "C", name: "โจว หนิง" },
  { id: "programme", role: "P", name: "กิตติพงษ์ แสงดี" },
  { id: "director", role: "D", name: "วราภรณ์ ชัยวัฒน์" },
  { id: "judge", role: "E", name: "ชัยวัฒน์ รัตน์" },
  { id: "bd", role: "B", name: "วิภาวี โจว" },
  { id: "bd2", role: "B", name: "วีระ ลิม" },
  { id: "partner", role: "Y", name: "East River Advisory" },
  { id: "exec", role: "V", name: "วรินทร์ กุลธนา" },
  { id: "tech", role: "S", name: "ศรัณย์ พงษ์" },
  { id: "root", role: "X", name: "นภัส ธนกิจ" },
  { id: "c1-e1", role: "M", name: "Chen Wei" },
  { id: "root2", role: "X", name: "ผู้อนุมัติสำรอง" },
];
export const profiles: AccessProfile[] = examples.map(({ id, name, role }) => ({
  id,
  name,
  role,
  title: policies[role].title,
  description: policies[role].description,
}));
const names = [
  "Chen Wei",
  "Li Xiaoyu",
  "Wang Lei",
  "ศิริพร จาง",
  "Zhang Lin",
  "Liu Ming",
  "Alex Chen",
  "Lin Qiao",
  "Xu Jian",
  "Mei Ling",
  "Zhou Hao",
  "ธนา พงศ์พิริยะ",
  "Wu Fang",
  "Narin S.",
  "Yang Rui",
  "Sun Jie",
  "Jiang Min",
  "Guo Li",
  "กัญญา หลิว",
  "Luo Cheng",
];
const companies = [
  "Feng Group",
  "Northstar Capital",
  "Siam Pacific",
  "ธารา กรุ๊ป",
  "Lotus Partners",
  "Bluebay Trading",
  "Jade Ventures",
  "Yangtze Holdings",
  "Aurora Hospitality",
  "Meridian Realty",
  "Sino Logistics",
  "Rivergate Group",
];
const dt = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();
const at = (days: number, hour: number) => {
  // Resolve the calendar day in Bangkok before converting the requested hour to UTC.
  const d = new Date(Date.now() + 7 * 3_600_000);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour - 7, 0, 0, 0);
  return d.toISOString();
};
export const officeRole = (id: string) =>
  examples.find((e) => e.id === id)?.role;
export async function seedReview(db: Database) {
  await db.$transaction(
    async (tx) => {
      const sys = await Facts.load(tx, "system");
      if (sys.get("review", "seed")) {
        if (
          !sys.get("trust", "root2") &&
          !(await tx.administrator.findUnique({ where: { id: "root2" } }))
        ) {
          await tx.administrator.create({
            data: { id: "root2", contact: "root2@office.c2t.test" },
          });
          sys.set("name", "root2", "ผู้อนุมัติสำรอง");
          sys.set("trust", "root2", { role: "X" });
          await sys.save(tx, false);
        }
        for (const co of await tx.cohort.findMany({ select: { id: true } }))
          await completeLogs(tx, co.id);
        return;
      }
      if ((await tx.administrator.count()) || (await tx.cohort.count()))
        throw new Error(
          "The review launcher only accepts a fresh, isolated database.",
        );
      for (const acc of examples) {
        if (acc.role === "M") continue;
        await tx.administrator.create({
          data: { id: acc.id, contact: acc.id + "@office.c2t.test" },
        });
        sys.set("name", acc.id, acc.name);
        if (acc.role === "X" || acc.role === "Y")
          sys.set("trust", acc.id, {
            role: acc.role,
            cohort: acc.role === "Y" ? "c1" : undefined,
          });
        if (acc.role === "S")
          await tx.staffGrant.create({
            data: {
              id: "grant-tech",
              role: "S",
              administratorId: acc.id,
              state: "active",
              reason: "ดูแลระบบสาธิต",
            },
          });
      }
      await tx.administrator.create({
        data: { id: "onboarding", contact: "new.team@office.c2t.test" },
      });
      sys.set("name", "onboarding", "ภัทรา คงดี");
      for (const number of [1, 2]) {
        const cohort = "c" + number;
        const n = number === 1 ? 100 : 28;
        const f = await Facts.load(tx, cohort);
        const first = number === 1;
        const group = (i: number) => cohort + "-g" + (i % 10);
        const grant = (key: string) => cohort + "-" + key;
        const session = (i: number) => cohort + "-s" + i;
        const person = (i: number) => cohort + "-e" + (i + 1);
        const owner = (i: number) =>
          i === 19 ? "" : grant(i % 3 === 2 ? "rm2" : "rm");
        await tx.cohort.create({
          data: {
            id: cohort,
            number,
            label: first ? "Founding Edition" : "Executive Edition",
            groupsPublished: first,
            lastStudentNumber: n,
          },
        });
        f.set("cohort", "main", {
          ...courseDefaults,
          state: "open",
          starts: at(-14, 9),
          ends: at(85, 17),
          capacity: first ? 110 : 60,
          features: first
            ? ["groups", "surveys", "scores", "community", "cards", "circles"]
            : ["community", "cards"],
          coordinator: grant("programme"),
        });
        for (const acc of examples.filter(
          (x) => !["M", "S", "X", "Y"].includes(x.role),
        )) {
          await tx.staffGrant.create({
            data: {
              id: grant(acc.id),
              administratorId: acc.id,
              role: acc.role as StaffRole,
              state: "active",
              cohortId: cohort,
              team: ["R", "H", "C"].includes(acc.role)
                ? acc.id === "rm2"
                  ? "west"
                  : "main"
                : null,
              queue: acc.role === "C" ? "zh" : null,
              taskId: acc.role === "E" ? session(0) : null,
              reason: "ดูแลรุ่น " + number,
            },
          });
        }
        if (first)
          await tx.staffGrant.create({
            data: {
              id: "waiting",
              administratorId: "onboarding",
              role: "R",
              cohortId: cohort,
              team: "main",
              state: "requested",
              requestedBy: "lead",
              endsAt: new Date(at(110, 19)),
              reason: "เพิ่มผู้ดูแลช่วงกิจกรรมเยี่ยมชมธุรกิจ",
            },
          });
        const roster = Array.from({ length: n }, (_, i) => person(i));
        const memberId = (i: number) =>
          "member-" + String((first ? 0 : 90) + i + 1).padStart(4, "0");
        const records = Array.from({ length: n + 2 }, (_, i) => {
          const sequence = i + (first ? 0 : 90);
          const lang = i % 4 === 3 ? "th" : i % 5 === 4 ? "en" : "zh";
          f.set("person", person(i), {
            code: "M-" + String(sequence + 1).padStart(4, "0"),
            language: lang,
            company: companies[sequence % companies.length],
            hours: i % 3 === 0 ? "09:00–17:00" : "10:00–18:00",
            preferred: lang === "zh" ? "WeChat" : "โทรศัพท์",
            activated: i < n - 3,
            ...(i >= n - 3
              ? {
                  accessState:
                    i === n - 3 ? "failed" : i === n - 2 ? "help" : "sent",
                  accessUntil: i === n - 1 ? dt(-10) : "",
                  accessAt: dt(-82),
                }
              : {}),
            card: i < n - 3 ? "issued" : "",
            lastSeen: i < n - 3 ? dt(-50 - i * 4) : "",
          });
          return {
            id: memberId(i),
            displayName:
              sequence < 20
                ? names[sequence]!
                : [
                    "Jin",
                    "Wei",
                    "Fan",
                    "Liu",
                    "Wang",
                    "Zheng",
                    "Zhou",
                    "Xu",
                    "Chan",
                    "Gu",
                    "Huang",
                    "Wu",
                  ][sequence % 12] +
                  " " +
                  [
                    "Yun",
                    "Yue",
                    "Jun",
                    "Ming",
                    "Yan",
                    "Kun",
                    "Tao",
                    "Yu",
                    "Zhi",
                    "Shan",
                  ][Math.floor(sequence / 12) - 1],
            contact: "+1202555" + String(1000 + sequence),
          };
        });
        await tx.member.createMany({
          data: first ? records : records.slice(12),
        });
        await tx.enrollment.createMany({
          data: records.map((m, i) => ({
            id: person(i),
            memberId: m.id,
            cohortId: cohort,
            status: i < n ? ("approved" as const) : ("pending" as const),
            studentNumber: i < n ? i + 1 : null,
            rmGrantId: i < n ? owner(i) || null : null,
            team: owner(i).endsWith("rm2") ? "west" : "main",
            createdAt: new Date(dt(-17000 + i * 17)),
            completedAt: i < n - 3 ? new Date(dt(-16500 + i * 17)) : null,
          })),
        });
        if (first) {
          for (let j = 0; j < 10; j++) {
            const id = group(j),
              name = "Group " + String.fromCharCode(65 + j);
            await tx.cohortGroup.create({
              data: { id, cohortId: cohort, name, nameKey: name.toLowerCase() },
            });
            const people = roster.filter((_, i) => i % 10 === j);
            await tx.publishedGroup.create({
              data: {
                groupId: id,
                cohortId: cohort,
                name,
                enrollmentIds: JSON.stringify(people),
              },
            });
            f.set("limit", id, 12);
            const mark: Mark = {
              id: keyFor(session(0), id),
              event: session(0),
              group: id,
              person: "",
              points: 95 - 3 * j,
              bonus: 0,
              reason: "การนำเสนอกรณีศึกษา",
              state: "released",
              by: "director",
              version: 1,
              published: 95 - 3 * j,
            };
            f.set("groupScore", mark.id, mark);
          }
          await tx.publishedGroupMembership.createMany({
            data: roster.map((e, i) => ({
              cohortId: cohort,
              groupId: group(i),
              enrollmentId: e,
            })),
          });
          await tx.classPlacement.createMany({
            data: roster.map((e, i) => ({
              groupId: group(i),
              enrollmentId: e,
            })),
          });
        }
        for (const [j, title] of [
          "Founding Cohort Briefing",
          "Executive Roundtable",
          "Business Site Visit",
          "China–Thailand Leadership Forum",
          "Networking Dinner",
        ].entries()) {
          const days = [-6, 1, 8, 15, 22][j]!;
          const id = session(j);
          const venue = [
            "C2T Member Lounge",
            "The Peninsula Bangkok",
            "Eastern Economic Corridor",
            "Queen Sirikit National Convention Center",
            "Mandarin Oriental Bangkok",
          ][j]!;
          await tx.programmeSession.create({
            data: {
              id,
              title,
              venue,
              description: "พบปะผู้บริหารและแลกเปลี่ยนมุมมองธุรกิจจีน–ไทย",
              startsAt: new Date(at(days, 9)),
              endsAt: new Date(at(days, 12)),
              publishedAt: j < 3 ? new Date(dt(-5000)) : null,
              cohortId: cohort,
            },
          });
          f.set("event", id, {
            ...eventDefaults,
            state: j === 0 ? "done" : j < 3 ? "published" : "draft",
            checkin: j === 0 ? "closed" : "waiting",
            capacity: n,
            type: j < 2 ? "class" : "event",
            map:
              "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(venue),
            replyBy: j === 1 ? at(days, 8) : at(days - 1, 18),
            required: j === 1,
          });
          if (j >= 3) continue;
          await tx.sessionRoster.create({
            data: { sessionId: id, enrollmentIds: JSON.stringify(roster) },
          });
          for (let i = 0; i < n; i++) {
            const inv: Invite = createInvite(
              id,
              person(i),
              owner(i),
              dt(-i * 7 - 35),
            );
            const unanswered =
              j === 0 ? 0 : j === 1 ? Math.floor(n * 0.2) : Math.ceil(n * 0.6);
            if (i >= unanswered) {
              inv.rsvp = i < n - Math.ceil(n * 0.1) ? "yes" : "no";
              inv.status = "done";
              inv.answerAt = dt(-170 - i * 5);
            } else if (i >= Math.ceil(unanswered * 0.75)) {
              inv.status = "later";
              inv.due = dt(30 + i * 7);
              inv.attempts = 1;
              inv.outcome = "retry";
            }
            if (j === 1 && [2, 8, 21].includes(i)) inv.delivery = "failed";
            if (j === 1 && i === 3) inv.owner = grant("service");
            if (j === 1 && [0, 4, 6].includes(i)) {
              inv.attempts = 1;
              inv.outcome = "retry";
              inv.last = dt(-1440 - i * 5);
            }
            if (j === 0)
              inv.attendance =
                i % 13 === 4 ? "absent" : i % 7 === 0 ? "late" : "present";
            f.set("invite", inv.id, inv);
            pushNotice(
              f,
              inv.person,
              "event",
              title,
              "กรุณาตอบรับการเข้าร่วม · " + venue,
              id,
              id,
              {
                status: inv.delivery,
                at: dt(-3600 - j * 100),
                reason: inv.delivery === "failed" ? "ช่องทางเดิมติดต่อไม่ได้" : "",
              },
            );
          }
        }
        await tx.classAttendance.createMany({
          data: roster.map((e, i) => ({
            enrollmentId: e,
            sessionId: session(0),
            status:
              i % 13 === 4
                ? ("absent" as const)
                : i % 7 === 0
                  ? ("late" as const)
                  : ("present" as const),
          })),
        });
        await tx.classMark.createMany({
          data: roster.map((e, i) => ({
            enrollmentId: e,
            sessionId: session(0),
            points: i % 13 === 4 ? 0 : 70 + (i % 24),
            published: i % 4 !== 1,
          })),
        });
        if (first) {
          await tx.reflectionRound.create({
            data: {
              sessionId: session(0),
              eligibleIds: JSON.stringify(roster),
              closesAt: new Date(at(3, 18)),
            },
          });
          f.set("survey", session(0), {
            title: "ประสบการณ์สัปดาห์แรก",
            question: "มีเรื่องใดที่อยากให้ทีมช่วยต่อเป็นพิเศษ?",
            visible: true,
          });
          await tx.reflectionReply.createMany({
            data: roster.slice(2, 34).map((e, i) => ({
              enrollmentId: e,
              sessionId: session(0),
              status: "submitted" as const,
              answers: {
                text:
                  i === 0 ? "ต้องการเยี่ยมชมพื้นที่ธุรกิจ" : "สนใจกรณีศึกษาจากโครงการจริง",
                callback: i === 0,
              },
            })),
          });
        }
        for (const [i, subject] of [
          "ขอพิกัดทางเข้าห้องประชุม",
          "เปลี่ยนชื่อภาษาอังกฤษบนบัตร",
          "ขอข้อมูลที่จอดรถ",
          "ขอสไลด์สรุปการบรรยาย",
          "แจ้งเลื่อนเวลาเข้าร่วม",
          "แนะนำคู่ค้าด้านโลจิสติกส์",
          "ต้องการใบเสร็จหลักสูตร",
        ].entries()) {
          const id = cohort + "-t" + i;
          const own =
            i === 0 || i === 4
              ? grant("rm")
              : i === 3
                ? grant("service")
                : null;
          await tx.supportRequest.create({
            data: {
              id,
              reference: "HD-" + number + String(78 - i).padStart(4, "0"),
              subject,
              description:
                [
                  "请问明天的会议从哪个入口进去？",
                  "ชื่อบนบัตรสะกดไม่ตรงกับชื่อที่ลงทะเบียนไว้",
                  "ขอเส้นทางเข้าที่จอดรถและจุดนัดพบด้วยครับ",
                ][i] || subject,
              language: i === 6 ? "th" : "zh",
              enrollmentId: person(i),
              category: i === 1 ? "membership" : "programme",
              ownerGrantId: own,
              status: own ? "in_progress" : "received",
              createdAt: new Date(dt(-12 - i * 115)),
            },
          });
          f.set("case", id, {
            type: i === 0 ? "private" : "general",
            priority: i % 4 === 0 ? "high" : "normal",
            updated: dt(-12 - i * 115),
          });
        }
        for (const [i, subject] of [
          "พื้นที่คลังสินค้าใกล้กรุงเทพฯ",
          "นัดพบผู้ประกอบการสินค้าเกษตร",
          "เยี่ยมชมพื้นที่ธุรกิจ",
          "พันธมิตรนำเข้าสินค้า",
          "พื้นที่จัดแสดงสินค้า",
          "สำนักงานใจกลางเมือง",
          "ที่ปรึกษาด้านโลจิสติกส์",
        ].entries()) {
          const id = cohort + "-n" + i;
          const need: Need = {
            id,
            person: person(i),
            subject,
            description: "อยากทราบตัวเลือกและขอนัดคุยกับทีมที่เกี่ยวข้อง",
            callback: true,
            consent: i !== 2,
            at: dt(-2000 - i * 15),
            source: i === 2 ? "survey" : "rm",
            owner: owner(i),
            status: i === 2 ? "pending" : "referred",
            shared: i !== 2 ? "สรุปโจทย์และช่องทางติดต่อ" : "",
            until: at(30, 12),
          };
          if (i !== 2) {
            const deal = cohort + "-d" + i;
            need.deal = deal;
            const stage = (
              [
                "new",
                "negotiating",
                "new",
                "contacted",
                "won",
                "lost",
                "new",
              ] as const
            )[i]!;
            await tx.businessDeal.create({
              data: {
                id: deal,
                enrollmentId: person(i),
                topic: subject,
                stage,
                ownerId: stage === "new" ? null : "bd",
                nextStep: i === 0 ? "รอทีม BD รับเรื่อง" : "ติดตามข้อเสนอ",
                nextAt: new Date(dt(1400 + i * 20)),
              },
            });
            f.set("deal", deal, {
              need: id,
              description: "สมาชิกต้องการนัดคุยเรื่อง " + subject,
              contactAllowed: true,
              ...(i === 1
                ? {
                    partner: "partner",
                    partnerUntil: at(7, 16),
                    partnerNote: "ขอทางเลือกสำหรับการจัดงานเจรจาธุรกิจ",
                  }
                : {}),
            });
          }
          f.set("need", id, need);
        }
        for (const [i, text] of [
          "ขอให้โทรตามช่วงเช้า ใช้ภาษาจีนเป็นหลัก",
          "โทรแล้ว ยังไม่สะดวกคุย ขอให้ติดต่อตอนเช้า",
          "ส่งกำหนดการและลิงก์แผนที่ให้แล้ว",
        ].entries()) {
          const id = uid();
          f.set<Timeline>("log", id, {
            id,
            person: person(0),
            type: i === 1 ? "call" : i === 0 ? "note" : "message",
            by: examples[1]!.name,
            at: dt(-1450 * i - 125),
            text,
            visible: i === 2,
            event: session(1),
          });
        }
        const post = uid();
        f.set<Post>("post", post, {
          id: post,
          author: "ทีมหลักสูตร",
          title: "รายละเอียดการเดินทางสำหรับสัปดาห์นี้",
          text: "จุดลงทะเบียนอยู่ที่ล็อบบี้ชั้นหนึ่ง เปิดรับก่อนกิจกรรม 30 นาที",
          audience: "cohort",
          status: "published",
          at: dt(-240),
        });
        await f.save(tx);
        await completeLogs(tx, cohort);
      }
      sys.set("review", "seed", now());
      await sys.save(tx);
    },
    { timeout: 60000 },
  );
}

async function completeLogs(tx: import("../policy.js").Tx, cohort: string) {
  const f = await Facts.load(tx, cohort);
  if (!["c1", "c2"].includes(cohort)) return;
  if (cohort === "c2" && !f.get("seed", "arrival-demo")) {
    const id = "c2-door";
    const approved = await tx.enrollment.findMany({
      where: { cohortId: cohort, status: "approved" },
    });
    const startsAt = new Date(dt(-5)),
      endsAt = new Date(dt(235));
    await tx.programmeSession.create({
      data: {
        id,
        cohortId: cohort,
        title: "ซ้อมเช็กชื่อหน้างาน",
        description: "ห้องสาธิตการสแกนและลงชื่อโดยเจ้าหน้าที่",
        venue: "Registration desk · C2T Demo",
        startsAt,
        endsAt,
        publishedAt: new Date(dt(-10)),
      },
    });
    f.set("event", id, {
      ...eventDefaults,
      state: "published",
      checkin: "open",
      capacity: approved.length,
      type: "event",
      respond: false,
      organizer: "ทีมหน้างาน",
    });
    for (const row of approved) {
      const invite = createInvite(id, row.id, "", now());
      f.set("invite", invite.id, { ...invite, rsvp: "info", status: "hold" });
    }
    await tx.sessionRoster.create({
      data: {
        sessionId: id,
        enrollmentIds: JSON.stringify(approved.map((r) => r.id)),
      },
    });
    f.set("seed", "arrival-demo", true);
    await f.save(tx);
  }
  if (!f.get("seed", "demo-answer-window")) {
    const first = cohort + "-s1";
    const item = f.get<{ version: number; replyBy: string; state: string }>(
      "event",
      first,
    );
    const event = await tx.programmeSession.findUnique({
      where: { id: first },
    });
    if (item && item.version === 1 && item.state === "published" && event)
      f.set("event", first, {
        ...item,
        replyBy: new Date(event.startsAt.getTime() - 3600000).toISOString(),
      });
    f.set("seed", "demo-answer-window", true);
    await f.save(tx, false);
  }
  if (!f.get("seed", "activation-queue")) {
    const size = cohort === "c1" ? 100 : 28;
    for (let i = 0; i < 3; i++) {
      const id = cohort + "-e" + (size - 2 + i);
      const m = f.get<{ accessState?: string; activated: boolean }>(
        "person",
        id,
      );
      if (m && !m.activated && !m.accessState)
        f.set("person", id, {
          ...m,
          accessState: ["failed", "help", "sent"][i],
          accessAt: dt(-82),
          accessUntil: i === 2 ? dt(-10) : "",
        });
    }
    f.set("seed", "activation-queue", true);
    await f.save(tx, false);
  }
  await seedLessons(tx, f);
  if (cohort === "c1" && !f.get("seed", "conversation-1")) {
    const co = meta(f);
    if (!co.features.includes("circles"))
      f.set("cohort", "main", { ...co, features: [...co.features, "circles"] });
    if (!(await tx.careMessage.count({ where: { enrollmentId: "c1-e1" } }))) {
      for (const [n, text] of [
        "สวัสดีครับ พรุ่งนี้มีแผนที่จุดลงทะเบียนไหมครับ",
        "สวัสดีค่ะ คุณ Chen จุดลงทะเบียนอยู่ชั้น 2 ค่ะ ใช้ลิงก์แผนที่ในกำหนดการได้เลยนะคะ",
        "ขอบคุณครับ ถ้ามาถึงก่อนเริ่มงานสักครึ่งชั่วโมง เข้าพื้นที่ได้เลยไหมครับ",
      ].entries()) {
        const date = new Date(Date.now() - (25 - n * 7) * 60000);
        await tx.careMessage.create({
          data: {
            enrollmentId: "c1-e1",
            text,
            author: n === 1 ? "staff" : "member",
            authorName: n === 1 ? "พิมพ์ชนก วงศ์เจริญ" : "Chen Wei",
            authorGrantId: n === 1 ? "c1-rm" : null,
            createdAt: date,
            staffReadAt: n === 0 ? date : null,
          },
        });
      }
    }
    for (const [index, g] of (
      await tx.publishedGroup.findMany({
        where: { cohortId: cohort },
        orderBy: { name: "asc" },
      })
    ).entries()) {
      const id = "class." + g.groupId;
      if (index < 9 && !f.get("room", id))
        f.set("room", id, {
          id,
          kind: "class",
          group: g.groupId,
          name: g.name,
          people: [],
          invites: [],
          revision: 1,
          manager: index % 2 ? "c1-rm2" : "c1-rm",
          backup: "c1-programme",
        });
    }
    f.set("seed", "conversation-1", true);
    await f.save(tx);
  }
  if (f.get("seed", "examples-v2")) return;
  if (cohort === "c1") {
    const person = "c1-e5",
      event = "c1-s0",
      id = "review-presence";
    if (
      !f.get("review", id) &&
      (await tx.enrollment.findUnique({ where: { id: person } }))
    ) {
      f.set("review", id, {
        id,
        person,
        event,
        kind: "attendance",
        state: "pending",
        by: person,
        at: dt(-90),
        text: "ลงชื่อที่โต๊ะด้านหน้าก่อนเข้าห้อง แต่ประวัติแสดงว่าขาดเรียน รบกวนตรวจรายชื่ออีกครั้ง",
      });
    }
    const t = f.get<{ updated: string }>("case", "c1-t0");
    if (t && !f.list<Timeline>("log").some((h) => h.caseId === "c1-t0")) {
      const initial = dt(-43);
      const note = uid();
      f.set("case", "c1-t0", {
        ...t,
        event: "c1-s1",
        waiting: "staff",
        updated: initial,
      });
      f.set<Timeline>("log", note, {
        id: note,
        person: "c1-e1",
        caseId: "c1-t0",
        at: initial,
        by: examples[1]!.name,
        type: "note",
        text: "ตรวจจุดจอดรถและทางเข้าหลักกับทีมสถานที่ก่อนแจ้งสมาชิก",
        visible: false,
      });
    }
    const task = f.get<{ updated: string }>("case", "c1-t3");
    if (task && !f.list<Timeline>("log").some((h) => h.caseId === "c1-t3"))
      f.set("case", "c1-t3", { ...task, due: dt(150), offered: "c1-rm" });
  }
  f.set("seed", "examples-v2", true);
  if (f.get("seed", "logs")) {
    await f.save(tx);
    return;
  }
  const list = f.list<Timeline>("log");
  for (const i of f.list<Invite>("invite")) {
    if (
      !i.attempts ||
      list.some(
        (x) =>
          x.event === i.event && x.person === i.person && x.type === "call",
      )
    )
      continue;
    const id = uid(),
      by =
        examples.find((x) => i.owner === cohort + "-" + x.id)?.name ?? "ทีมดูแล";
    f.set<Timeline>("log", id, {
      id,
      person: i.person,
      type: "call",
      event: i.event,
      by,
      at: i.last || dt(-1400),
      text: "สมาชิกกำลังตรวจตารางนัด ขอให้โทรกลับเพื่อยืนยันอีกครั้ง",
      next: i.due,
      status: "นัดโทรกลับ",
      owner: i.owner,
    });
  }
  f.set("seed", "logs", true);
  await f.save(tx);
}
