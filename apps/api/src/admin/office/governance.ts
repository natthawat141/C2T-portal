import { trackDeal } from "../deal-record.js";
import { releaseFollowUps } from "./follow-ups.js";
import type { CommandResponse, Invite, Need } from "@c2t/types/office";
import {
  type Ctx,
  assert,
  check,
  found,
  now,
  fresh,
  extra,
  addHistory,
  Facts,
  pushNotice,
} from "./facts.js";
import { type Input } from "./input.js";
import { readEvent } from "./programme.js";
import type { CaseMeta } from "./case-access.js";
import { validGrant } from "../policy.js";

/** An unavailable staff grant never leaves an active case out of the lead's queue. */
type Handoff = Pick<Ctx, "tx" | "f" | "cohort" | "request"> & {
  a: { name: string; id?: string };
};
async function transferOpenWork(c: Handoff, grant: string, cohort: string) {
  const { tx } = c;
  const f = c.cohort === cohort ? c.f : await Facts.load(tx, cohort);
  releaseFollowUps(f, grant);
  const { releaseRoomDuties } = await import("./rooms.js");
  releaseRoomDuties(f, grant);
  f.remove("shift", grant);
  const users = await tx.enrollment.findMany({
    where: { cohortId: cohort, rmGrantId: grant },
  });
  for (const e of users) {
    await tx.enrollment.update({
      where: { id: e.id },
      data: { rmGrantId: null },
    });
    addHistory({ ...c, f }, e.id, "assignment", "หัวหน้าทีมรับช่วงเพื่อจัดผู้ดูแลใหม่");
    pushNotice(
      f,
      e.id,
      "assignment",
      "ทีมดูแลรับช่วงแล้ว",
      "หัวหน้าทีมกำลังจัดผู้ดูแลใหม่ คุณส่งข้อความต่อได้",
    );
  }
  for (const inv of f.list<Invite>("invite"))
    if (inv.owner === grant && inv.rsvp === "pending" && !inv.shadow)
      f.set("invite", inv.id, {
        ...inv,
        owner: "",
        status: inv.status === "hold" ? "hold" : "review",
        version: inv.version + 1,
      });
  for (const need of f.list<Need>("need"))
    if (need.owner === grant) f.set("need", need.id, { ...need, owner: "" });
  for (const x of await tx.enrollment.findMany({ where: { cohortId: cohort } }))
    if (extra(f, x.id).coverage === grant)
      f.set("person", x.id, {
        ...extra(f, x.id),
        coverage: "",
        coverageTo: "",
      });
  for (const ticket of await tx.supportRequest.findMany({
    where: { enrollment: { cohortId: cohort }, status: { not: "resolved" } },
  })) {
    const meta = f.get<CaseMeta>("case", ticket.id);
    if (!meta || (meta.offered !== grant && ticket.ownerGrantId !== grant))
      continue;
    f.set("case", ticket.id, {
      ...meta,
      offered: undefined,
      due: undefined,
      waiting: "staff",
      updated: now(),
    });
    addHistory(
      { ...c, f },
      ticket.enrollmentId,
      "case",
      ticket.ownerGrantId === grant
        ? "คืนให้หัวหน้าทีมจัดผู้ดูแลใหม่"
        : "ยกเลิกการส่งต่อเนื่องจากสิทธิ์ผู้รับสิ้นสุด",
      { caseId: ticket.id },
    );
  }
  await tx.supportRequest.updateMany({
    where: {
      ownerGrantId: grant,
      enrollment: { cohortId: cohort },
      status: { not: "resolved" },
    },
    data: { ownerGrantId: null, status: "received" },
  });
  const owner = await tx.staffGrant.findUnique({ where: { id: grant } });
  if (owner?.role === "B") {
    const affected = await tx.businessDeal.findMany({
      where: {
        officeManaged: true,
        ownerId: owner.administratorId,
        enrollment: { cohortId: cohort },
        stage: { notIn: ["won", "lost"] },
      },
    });
    for (const deal of affected) {
      if (f.get<{ stage?: string }>("deal", deal.id)?.stage === "withdrawn")
        continue;
      const saved = await tx.businessDeal.update({
        where: { id: deal.id, version: deal.version },
        data: { ownerId: null, version: { increment: 1 } },
      });
      await trackDeal(
        tx,
        c.a.id ?? "system",
        "deal.released",
        deal,
        saved,
        "ผู้ดูแลเดิมหมดสิทธิ์",
      );
      addHistory(
        { ...c, f },
        deal.enrollmentId,
        "deal",
        "ผู้ดูแลเดิมหมดสิทธิ์ · รอ BD รับช่วง",
        { deal: deal.id },
      );
    }
  }
  if (f !== c.f) await f.save(tx);
}
export async function clearExpiredAssignments(
  tx: Ctx["tx"],
  f: Facts,
  cohort: string,
) {
  const ended = await tx.staffGrant.findMany({
    where: { cohortId: cohort, state: "active", endsAt: { lte: new Date() } },
  });
  for (const grant of ended) {
    await transferOpenWork(
      {
        tx,
        f,
        cohort,
        request: "grant-expiry-" + grant.id,
        a: { name: "ระบบจัดเวร" },
      },
      grant.id,
      cohort,
    );
    await tx.staffGrant.update({
      where: { id: grant.id },
      data: { state: "revoked" },
    });
    await tx.staffAction.create({
      data: {
        administratorId: "system",
        cohortId: cohort,
        action: "grant.expired",
        permission: grant.role,
        entityId: grant.id,
        reason: "สิ้นสุดเวลาตามสิทธิ์ที่อนุมัติ",
      },
    });
  }
  let returned = 0;
  const expired = f
    .list<CaseMeta>("case")
    .some(
      (m) =>
        m.takeover &&
        m.takeoverUntil &&
        Date.parse(m.takeoverUntil) <= Date.now(),
    );
  if (expired)
    for (const ticket of await tx.supportRequest.findMany({
      where: { enrollment: { cohortId: cohort } },
    })) {
      const info = f.get<CaseMeta>("case", ticket.id);
      if (
        !info?.takeover ||
        !info.takeoverUntil ||
        Date.parse(info.takeoverUntil) > Date.now()
      )
        continue;
      const owner = info.previous
        ? await tx.staffGrant.findFirst({
            where: {
              id: info.previous,
              cohortId: cohort,
              state: "active",
              startsAt: { lte: new Date() },
              OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
              administrator: { enabled: true },
            },
          })
        : null;
      const closed = ticket.status === "resolved";
      await tx.supportRequest.update({
        where: { id: ticket.id },
        data: {
          ownerGrantId: owner?.id ?? null,
          status: closed ? "resolved" : owner ? "in_progress" : "received",
        },
      });
      f.set("case", ticket.id, {
        ...info,
        previous: undefined,
        takeover: undefined,
        takeoverUntil: undefined,
        offered: undefined,
        due: undefined,
        waiting: "staff",
        updated: now(),
      });
      addHistory(
        { a: { name: "ระบบจัดเวร" }, f, request: "return-" + ticket.id },
        ticket.enrollmentId,
        "case",
        "สิ้นสุดการรับช่วงฉุกเฉิน · " + (owner ? "ส่งกลับเจ้าของเดิม" : "กลับคิวทีมดูแล"),
        { caseId: ticket.id },
      );
      if (!closed)
        pushNotice(
          f,
          ticket.enrollmentId,
          "ticket",
          "ทีมดูแลรับช่วงต่อแล้ว",
          ticket.reference,
          "",
          ticket.id,
        );
      await tx.staffAction.create({
        data: {
          administratorId: "system",
          action: "root.return",
          cohortId: cohort,
          entityId: ticket.id,
          reason: owner ? "คืนเจ้าของเดิม" : "คืนคิวทีมดูแล",
        },
      });
      returned++;
    }
  return ended.length > 0 || returned > 0;
}
export async function governance(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { a, sys, tx, cohort } = c;
  if (key === "report.export")
    return { id: cohort, message: "บันทึกการส่งออกรายงานสรุปแล้ว" };
  if (key === "staff.create") {
    const contact = p.text("contact", 120).toLowerCase();
    assert(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact), "กรุณาตรวจอีเมลเจ้าหน้าที่");
    const existing = await tx.administrator.findUnique({
      where: { contact },
      include: { grants: { where: { state: "active" } } },
    });
    if (existing) {
      check(
        a.role === "X" &&
          a.id !== existing.id &&
          existing.enabled &&
          !sys.get("trust", existing.id),
        "เลือกบัญชีปกติที่เปิดใช้งาน",
      );
      assert(
        !!p.raw.role && !existing.grants.some((g) => g.cohortId === cohort),
        "มีบัญชีหรือหน้าที่ในรุ่นนี้แล้ว",
      );
      check(
        existing.grants.every((g) => (g.role === "B") === (p.raw.role === "B")),
        "แยกบัญชี BD ออกจากทีมภายใน",
      );
    }
    const account =
      existing ?? (await tx.administrator.create({ data: { contact } }));
    if (!existing) sys.set("name", account.id, p.text("name", 120));
    if (
      !existing &&
      a.role === "X" &&
      process.env.C2T_POSTGRES_URL &&
      !p.raw.role &&
      contact === process.env.C2T_BACKUP_ROOT?.trim().toLowerCase()
    ) {
      check(p.bool("backup"), "ยืนยันการมอบหมาย Root สำรอง");
      sys.set("trust", account.id, { role: "X" });
      return { id: account.id, message: "เปิดบัญชี Root สำรองตามรายชื่อที่กำหนดแล้ว" };
    }
    check(!p.bool("backup"), "บัญชีนี้ไม่อยู่ในรายชื่อ Root สำรอง");
    if (p.has("role") && p.raw.role) {
      check(a.role === "X");
      const role = p.one("role", ["R", "B", "D", "P"]);
      await tx.staffGrant.create({
        data: {
          administratorId: account.id,
          role,
          cohortId: cohort,
          team: role === "R" ? "main" : null,
          state: "active",
          reason: "Root มอบหมายในรุ่นนี้",
          appliedBy: a.id,
        },
      });
      return { id: account.id, message: "สร้างบัญชีและมอบหมายหน้าที่ในรุ่นนี้แล้ว" };
    }
    return { id: account.id, message: "สร้างบัญชีแล้ว ต้องอนุมัติบทบาทก่อนเข้าถึงข้อมูล" };
  }
  if (key === "staff.suspend" || key === "staff.restore") {
    const account = found(
      await tx.administrator.findUnique({ where: { id: p.id() } }),
    );
    check(
      a.id !== account.id && !sys.get("trust", account.id),
      "ห้ามแก้บัญชีตนเองหรือบัญชีพิเศษผ่านเมนูนี้",
    );
    p.text("reason", 500);
    const enabled = key === "staff.restore";
    fresh(enabled !== account.enabled);
    await tx.administrator.update({
      where: { id: account.id },
      data: { enabled },
    });
    if (!enabled) {
      await tx.adminSession.deleteMany({
        where: { administratorId: account.id },
      });
      const grants = await tx.staffGrant.findMany({
        where: { administratorId: account.id, state: "active" },
      });
      for (const g of grants)
        if (g.cohortId) await transferOpenWork(c, g.id, g.cohortId);
      await tx.staffGrant.updateMany({
        where: {
          administratorId: account.id,
          state: { in: ["active", "requested", "approved"] },
        },
        data: { state: "revoked" },
      });
    }
    return {
      id: account.id,
      message: enabled
        ? "เปิดบัญชีใหม่แล้ว กรุณาขอสิทธิ์อีกครั้ง"
        : "พักบัญชีแล้ว โอนงานค้างให้ทีมตรวจ",
    };
  }
  if (key === "grant.request") {
    const user = p.id("user"),
      role = p.one("role", ["R", "H", "C", "L", "P", "D", "E", "B", "S", "V"]);
    const target = found(
      await tx.administrator.findFirst({ where: { id: user, enabled: true } }),
    );
    check(
      user !== a.id && !sys.get("trust", target.id),
      "ห้ามขอสิทธิ์ให้ตนเองหรือบัญชีพิเศษ",
    );
    if (a.role === "H") check(role === "R" || role === "C");
    const team = ["R", "H", "C"].includes(role) ? p.id("team") : null;
    if (a.role === "H") check(team === a.team);
    const queue = role === "C" ? p.one("language", ["th", "zh", "en"]) : null;
    const taskId = role === "E" ? (await readEvent(c, p.id("task"))).id : null;
    const cohortId = role === "S" ? null : cohort;
    const matches = await tx.staffGrant.count({
      where: {
        administratorId: user,
        role,
        cohortId,
        team,
        queue,
        taskId,
        state: { in: ["requested", "approved", "active"] },
        OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
      },
    });
    assert(!matches, "พบสิทธิ์หรือคำขอที่ซ้ำกัน");
    const startsAt =
      p.has("from") && p.raw.from ? new Date(p.date("from")) : new Date();
    const endsAt = new Date(p.date("until", false, true));
    assert(startsAt < endsAt, "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม");
    const g = await tx.staffGrant.create({
      data: {
        administratorId: user,
        role,
        cohortId,
        team,
        queue,
        taskId,
        state: "requested",
        requestedBy: a.id,
        reason: p.text("reason", 500),
        startsAt,
        endsAt,
      },
    });
    return { id: g.id, message: "ส่งคำขอให้ Root Admin พิจารณาแล้ว" };
  }
  const g = found(
    await tx.staffGrant.findFirst({
      where: { id: p.id(), OR: [{ cohortId: cohort }, { cohortId: null }] },
      include: { administrator: true },
    }),
  );
  check(g.administratorId !== a.id && g.administrator.enabled);
  const reason = p.text("reason", 500);
  if (key === "grant.review") {
    fresh(
      g.state === "requested" && (!g.endsAt || g.endsAt > new Date()),
      "คำขอสิ้นสุดแล้ว กรุณาให้ผู้ขอออกคำขอใหม่",
    );
    check(g.requestedBy !== a.id, "ห้ามอนุมัติคำขอที่ตนเป็นผู้ขอ");
    const state = p.bool("approve") ? "approved" : "rejected";
    await tx.staffGrant.update({
      where: { id: g.id },
      data: { reviewedBy: a.id, state, evidence: reason },
    });
    return {
      id: g.id,
      message:
        state === "approved" ? "อนุมัติแล้ว รอ Tech Admin ลงสิทธิ์" : "ส่งคำขอกลับแล้ว",
    };
  }
  if (key === "grant.apply") {
    fresh(
      g.state === "approved" &&
        !!g.reviewedBy &&
        (!g.endsAt || g.endsAt > new Date()),
    );
    check(
      g.reviewedBy !== a.id && g.requestedBy !== a.id && validGrant(g),
      "ผู้ลงสิทธิ์ต้องแยกจากผู้ตัดสินและผู้ขอ",
    );
    await tx.staffGrant.update({
      where: { id: g.id },
      data: {
        state: "active",
        appliedBy: a.id,
        evidence: g.evidence + " · " + reason,
      },
    });
    return { id: g.id, message: "เปิดสิทธิ์ตามขอบเขตที่อนุมัติแล้ว" };
  }
  check(key === "grant.revoke");
  fresh(["requested", "approved", "active"].includes(g.state));
  if (g.state === "active" && g.cohortId)
    await transferOpenWork(c, g.id, g.cohortId);
  await tx.staffGrant.update({
    where: { id: g.id },
    data: { state: "revoked", endsAt: new Date(), evidence: reason },
  });
  return { id: g.id, message: "ถอนสิทธิ์แล้ว · " + now().slice(0, 10) };
}
