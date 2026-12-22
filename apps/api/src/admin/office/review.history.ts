import type { FollowUp, Poll, Invite } from "@c2t/types/office";
import {
  createInvite,
  eventDefaults,
  eventMeta,
  meta,
  type Facts,
  now,
} from "./facts.js";
import type { Tx } from "../policy.js";

// Synthetic, isolated review data only. The reporting code never fabricates a point on a chart.
export async function seedLessons(tx: Tx, f: Facts) {
  if (f.get("seed", "insight-1") || !["c1", "c2"].includes(f.scope)) return;
  const cid = f.scope;
  const start = await tx.programmeSession.findFirst({
    where: { cohortId: cid, id: cid + "-s0" },
  });
  if (!start) return;
  const at = (days: number, hours = 0) =>
    new Date(
      start.startsAt.getTime() + days * 86400000 + hours * 3600000,
    ).toISOString();
  const team = new Map(
    (
      await tx.publishedGroupMembership.findMany({ where: { cohortId: cid } })
    ).map((g) => [g.enrollmentId, g.groupId]),
  );
  const roster = f.list<Invite>("invite").filter((i) => i.event === start.id);
  const num = (id: string) => Number(id.split("-e")[1]);
  const count = cid === "c1" ? 3 : 1;
  const m = meta(f);
  f.set("cohort", "main", { ...m, starts: at(-7 * count - 1) });
  f.set("event", start.id, { ...eventMeta(f, start.id), required: true });
  for (const i of roster)
    f.set("invite", i.id, { ...i, cohortGroup: team.get(i.person) || "" });
  for (let k = count; k > 0; k--) {
    const id = cid + "-lab" + k;
    const day = -7 * k;
    const title = [
      "",
      "Executive Exchange",
      "China Market Lab",
      "Opening Forum",
    ][k]!;
    await tx.programmeSession.create({
      data: {
        id,
        cohortId: cid,
        title,
        description: "ห้องเรียนผู้บริหาร · กิจกรรมตัวอย่าง",
        venue: "C2T Member Lounge",
        startsAt: new Date(at(day)),
        endsAt: new Date(at(day, 3)),
        publishedAt: new Date(at(day - 3)),
      },
    });
    f.set("event", id, {
      ...eventDefaults,
      state: "done",
      checkin: "closed",
      required: true,
      capacity: roster.length,
      hostGroup: cid === "c1" ? cid + "-g" + k : undefined,
    });
    const people = roster.filter(
      (i) => num(i.person) <= roster.length - (k - 1) * 3,
    );
    const received: string[] = [];
    await tx.sessionRoster.create({
      data: {
        sessionId: id,
        enrollmentIds: JSON.stringify(people.map((i) => i.person)),
      },
    });
    const marks = people.map((i) => {
      const n = num(i.person);
      const status =
        n % (k * 6 + 4) === 5 && n > 1
          ? "absent"
          : n % 17 === 0
            ? "excused"
            : (n + k) % 7 === 0
              ? "late"
              : "present";
      const inv = createInvite(id, i.person, i.owner, at(day - 1));
      if (status === "present" || status === "late") received.push(i.person);
      f.set<Invite>("invite", inv.id, {
        ...inv,
        rsvp: n % 11 === 0 ? "no" : n % 23 === 0 ? "pending" : "yes",
        cohortGroup: team.get(i.person) || "",
        updated: at(day, 3),
        answerAt: n % 23 !== 0 ? at(day - 2) : undefined,
        status: "done",
        attendance: status,
      });
      return { enrollmentId: i.person, sessionId: id, status } as const;
    });
    await tx.classAttendance.createMany({ data: marks });
    if (cid !== "c1") continue;
    const ref = id + "-review";
    f.set<Poll>("poll", ref, {
      id: ref,
      event: id,
      eligible: received,
      version: 1,
      title: "หลังเรียน · " + title,
      question: "หัวข้อวันนี้ใช้กับธุรกิจของคุณได้แค่ไหน",
      purpose: "ปรับกรณีศึกษาในครั้งต่อไป",
      audience: "present",
      deadline: at(day + 3),
      status: "closed",
      publishedAt: at(day, 4),
      recipients: received.length,
      callback: 0,
      completed: 0,
      answers: [],
      credit: 1,
      questions: [
        {
          id: "takeaway",
          title: "หัวข้อวันนี้ใช้กับธุรกิจของคุณได้แค่ไหน",
          type: "rating",
          required: true,
          options: [],
        },
        {
          id: "interest",
          title: "อยากให้เจาะลึกเรื่องใด",
          type: "single",
          options: ["การหาคู่ค้า", "การขยายตลาด", "การลงทุน"],
          required: true,
        },
        {
          id: "more",
          title: "ข้อเสนอแนะเพิ่มเติม",
          type: "text",
          options: [],
          required: false,
        },
      ],
    });
    for (const person of received.filter(
      (x) => (num(x) * 13) % 100 < 50 + 12 * k,
    )) {
      const n = num(person);
      const key = ref + "." + person;
      f.set("pollAnswer", key, {
        person,
        round: ref,
        at: at(day, 6 + (n % 8)),
        callback: false,
        text: "",
        values: {
          takeaway: [String(5 - ((n + k) % (5 - k)))],
          interest: [
            n % 5 === 0 ? "การลงทุน" : n % 2 ? "การขยายตลาด" : "การหาคู่ค้า",
          ],
          more: n % 6 ? [] : ["อยากได้เวลาแลกเปลี่ยนกับผู้ประกอบการเพิ่ม"],
        },
      });
      f.set("completedPoll", key, true);
    }
  }
  if (cid === "c1") {
    for (const [j, n] of [4, 7, 10, 13, 16, 19].entries()) {
      const id = "sample-follow-" + n;
      const time = (mins: number) =>
        new Date(Date.now() + mins * 60000).toISOString();
      const closed = j < 3;
      const due = time((j - 3) * 80 - 30);
      const owner = cid + "-rm";
      const subject = "นัดติดตามหลังพบทีมหลักสูตร";
      f.set<FollowUp>("follow", id, {
        id,
        source: "care",
        ref: "",
        person: cid + "-e" + n,
        event: "",
        subject,
        owner,
        team: "main",
        instructions: "สอบถามความสะดวกสำหรับการพบทีมครั้งถัดไป",
        state: closed ? "done" : j === 3 ? "waiting" : "pending",
        due,
        firstDue: due,
        created: time(-660),
        accepted: j < 4 ? time(-610 + j * 10) : undefined,
        updated: time(-80),
        ended: closed ? time(-380 + j * 155) : undefined,
        version: 1,
        history: [
          {
            by: "หัวหน้าทีม",
            action: "มอบหมาย",
            owner,
            at: time(-660),
            reason: "ติดตามหลังเรียน",
          },
          ...(closed
            ? [
                {
                  by: "ทีม RM",
                  action: "ปิดงาน",
                  owner,
                  at: time(-380 + j * 155),
                  reason: "ยืนยันเวลานัดแล้ว",
                },
              ]
            : []),
        ],
      });
    }
  }
  f.set("seed", "insight-1", now());
  await f.save(tx, false);
}
