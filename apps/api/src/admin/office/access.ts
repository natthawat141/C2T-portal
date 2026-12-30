import { rmSupervisorTitle } from "@c2t/types/office-knowledge";
import { canPlan, workKinds } from "@c2t/types/office-plans";
import type {
  OfficeRole,
  PageKey,
  OfficeContext,
  WorkSession,
} from "@c2t/types/office";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { reviewEnabled } from "./staff-auth.js";
import { current, type Tx } from "../policy.js";
import { catalog } from "../catalog.js";
import { type Facts } from "./facts.js";

type Policy = {
  title: string;
  description: string;
  pages: PageKey[];
  actions: string[];
};
const definition = (
  title: string,
  description: string,
  pages: string,
  actions = "",
): Policy => ({
  title,
  description,
  pages: pages.split(" ") as PageKey[],
  actions: [
    ...new Set([
      ...actions.split(" ").filter(Boolean),
      ...(actions.includes("call.log") ? ["call.begin", "call.end"] : []),
    ]),
  ],
});
const room =
  "room.send room.read room.reply room.mute room.report room.appeal room.pin room.participant";
const roomAdmin = "room.manage room.decide";
const direct = "chat.send chat.read";
const programme =
  "member.access course.create course.update course.features event.save event.share event.publish event.materials event.change event.finish event.roster notice.send notice.retry attendance.scan attendance.open attendance.mark attendance.end attendance.backup attendance.reconcile member.add member.review member.edit member.status member.move group.save group.place group.publish group.remove poll.save poll.state poll.remind poll.improve survey.save survey.state card.issue card.revoke post.publish post.moderate certificate.issue";
const care =
  "member.access call.log call.defer member.note member.message case.create case.accept case.decline case.reply case.close case.reopen case.split need.create need.update need.refer need.review deal.more";
const manage =
  "task.remind task.roster task.assign task.move task.cancel task.reopen contact.resume member.assign call.assign case.claim case.transfer case.cancelTransfer case.claimLead member.cover service.update";
const network =
  "network.save network.archive network.restore network.request network.reply";
const networkTeam =
  "network.request network.reply network.outcome network.log network.gap";
const scores =
  "score.policy score.lesson score.prepare team.propose team.confirm score.save score.publish score.revise grade.certify review.decide team.save team.release";
const auth =
  "staff.create staff.suspend staff.restore grant.apply grant.revoke";
const director =
  "work scores reviews attendance surveys groups schedule members report permissions";
export const policies: Record<OfficeRole, Policy> = {
  X: definition(
    "Root Admin",
    "ตรวจอ่านแชต RM รายห้องพร้อมประวัติ อนุมัติสิทธิ์และรับช่วงงานข้ามรุ่น มีประวัติทุกการแก้ไข ห้ามอนุมัติให้ตนเอง",
    "work tasks members queue chats cases history needs deals network cohorts schedule invitations attendance groups surveys scores reviews notices community cards alumni report staff permissions audit",
    [
      programme,
      network,
      networkTeam,
      "network.central network.link network.contribute network.import",
      room,
      roomAdmin,
      direct,
      "chat.inspect chat.takeover task.hours event.remind",
      care,
      manage.replace("case.claimLead ", ""),
      scores,
      auth,
      "need.reassign grant.request grant.review deal.work deal.transfer deal.income deal.partner score.release report.export root.takeover",
    ].join(" "),
  ),
  L: definition(
    rmSupervisorTitle.L,
    "ดูแลสมาชิกทั้งรุ่น จัดคิว มอบหมายผู้ดูแลและรับช่วงเคส ตรวจสรุปและส่งต่อ BD ตามที่สมาชิกอนุญาต",
    "work tasks queue members chats cases history needs deals network invitations schedule attendance notices alumni report permissions",
    [
      care,
      networkTeam,
      manage,
      room,
      roomAdmin,
      direct,
      "chat.takeover task.hours",
      "attendance.scan need.reassign deal.transfer member.add member.review member.edit event.save event.share event.publish event.remind notice.send notice.retry grant.request report.export",
    ].join(" "),
  ),
  H: definition(
    rmSupervisorTitle.H,
    "ดูแลเฉพาะทีม ตรวจเรื่องที่ RM ส่งต่อและมอบให้ BD ตามคำอนุญาต รับช่วงก่อนเปิดแชตส่วนตัว",
    "work tasks queue members chats cases history needs deals invitations schedule notices report permissions",
    room +
      " " +
      direct +
      " chat.takeover " +
      manage +
      " notice.send event.remind member.access call.log call.defer case.accept case.decline case.reply case.close case.reopen case.split need.review need.update need.refer deal.transfer grant.request",
  ),
  R: definition(
    "Relationship Manager",
    "เห็นสมาชิกของตน งานที่รับเวร และเรื่องที่ส่งให้ BD เท่านั้น",
    "work queue tasks members chats cases history needs deals network invitations schedule alumni",
    room +
      " " +
      direct +
      " " +
      care +
      " " +
      networkTeam +
      " task.progress task.accept task.close task.defer task.return",
  ),
  C: definition(
    "Service Center",
    "เห็นคิวกลางตามภาษา เปิดเนื้อหาเมื่อรับเรื่อง และโทรเฉพาะงานที่มอบหมาย",
    "work cases tasks queue chats history schedule",
    room +
      " case.claim case.accept case.decline case.reply case.close case.reopen case.split case.escalate call.log call.defer call.message task.progress task.accept task.close task.defer task.return",
  ),
  P: definition(
    "Programme Admin",
    "ดูแลทะเบียน ตาราง ห้องทางการ และแบบสำรวจ บันทึกร่างคะแนนตามที่ผู้บริหารแจ้ง",
    "work schedule members cohorts invitations attendance groups surveys notices chats community cards reviews report permissions",
    room + " " + roomAdmin + " " + programme + " grant.request report.export",
  ),
  D: definition(
    "Programme Director",
    "ดูข้อมูลการเรียน ประเมินและรับรองผล ไม่มีสิทธิ์ตอบแชตและสั่งงาน RM",
    director,
    scores + " score.release grant.request report.export",
  ),
  B: definition(
    "Business Development",
    "เปิดเฉพาะข้อมูลที่สมาชิกให้ส่งต่อ รับดีล นัดครั้งต่อไป คืนเรื่อง หรือปิดผล",
    "deals network report",
    "deal.accept deal.return deal.work network.contribute " + network,
  ),
  E: definition(
    "Evaluator",
    "ให้คะแนนกลุ่มเฉพาะกิจกรรมที่ได้รับมอบหมาย ส่งให้ Director ตรวจ",
    "scores",
    "team.save",
  ),
  V: definition(
    "Executive Viewer",
    "เห็นสถิติรวม ไม่มีข้อมูลรายบุคคลหรือบทสนทนา",
    "report",
    "report.export",
  ),
  S: definition(
    "Tech Admin",
    "ดูแลบัญชีและเปิดสิทธิ์ตามคำอนุมัติ ไม่มีข้อมูลสมาชิก",
    "staff permissions audit",
    auth,
  ),
  Y: definition(
    "External Partner",
    "อ่านเฉพาะสรุปที่อนุมัติให้คู่ค้าและรายงานความคืบหน้าก่อนหมดเวลา",
    "deals",
    "deal.updatePartner",
  ),
  M: definition(
    "สมาชิก",
    "ตัวอย่างผลที่ส่งถึงสมาชิก ใช้คำตอบจริงในฐานข้อมูลสาธิต",
    "portal chats",
    room +
      " " +
      direct +
      " room.create room.invite room.leave room.helper room.transfer poll.respond member.rsvp member.ask member.respond member.read member.survey member.appeal member.feedback member.profile member.post member.checkin member.consent",
  ),
};
// Home is the default after a grant is selected. It grants no extra records.
// Only internal staff get the full chat page and the shared handbook.
for (const role of [
  "X",
  "L",
  "H",
  "R",
  "C",
  "P",
  "D",
  "B",
  "E",
  "V",
  "S",
] as const) {
  const pages = policies[role].pages;
  if (!pages.includes("work")) pages.unshift("work");
  pages.push("ai", "knowledge");
}
policies.X.actions.push("knowledge.publish", "member.dispatch");
policies.L.actions.push("member.dispatch");
policies.R.actions.push("conversation.open");
for (const role of ["M", "R", "B"] as const)
  policies[role].actions.push("conversation.send", "conversation.read");
// Only operational staff in this cohort can participate. Task assignment
// follows the existing supervisor permission, regardless of other grants.
for (const role of ["X", "L", "H", "R", "C", "P", "B"] as const) {
  const policy = policies[role];
  policy.pages.splice(1, 0, "team");
  policy.actions.push(
    "internal.send",
    "internal.read",
    "internal.move",
    "internal.group",
  );
  if (policy.actions.includes("task.assign"))
    policy.actions.push("internal.create");
  if (policy.actions.includes("event.save")) policy.actions.push("draft.save");
  if (policy.actions.includes("attendance.open"))
    policy.actions.push("draft.approve");
}
// Login and the assignment directory share one policy in both databases.
// A team task grants no access to the member, service ticket or deal.
export function rolePolicy(role: OfficeRole): Policy {
  return policies[role];
}
export const matrix = (Object.keys(policies) as OfficeRole[]).map((role) => ({
  role,
  ...rolePolicy(role),
}));
export const catalogue = Object.entries(catalog).map(
  ([key, [title, roles, description]]) => ({ key, title, roles, description }),
);
export type Identity = { staff?: string; enrollment?: string };
export async function resolveIdentity(tx: Tx, hash: string): Promise<Identity> {
  const s = await tx.adminSession.findUnique({
    where: { tokenHash: hash },
    include: { administrator: true },
  });
  const managed = !!process.env.C2T_AUTH_PROVIDER;
  if (
    s &&
    s.expiresAt > new Date() &&
    s.administrator.enabled &&
    (!managed
      ? !s.authIssuer
      : s.assurance === 2 &&
        s.authIssuer &&
        s.authSubject &&
        (await tx.staffIdentity.findFirst({
          where: {
            issuer: s.authIssuer,
            subject: s.authSubject,
            administratorId: s.administratorId,
          },
          select: { subject: true },
        })))
  )
    return { staff: s.administratorId };
  const m = await tx.loginSession.findUnique({
    where: { tokenHash: hash },
    include: { enrollment: true },
  });
  if (
    m &&
    m.expiresAt > new Date() &&
    m.enrollment.status === "approved" &&
    (!managed
      ? !m.authIssuer
      : (m.assurance === 1 || m.assurance === 2) &&
        m.authIssuer &&
        m.authSubject &&
        (await tx.memberIdentity.findFirst({
          where: {
            issuer: m.authIssuer,
            subject: m.authSubject,
            memberId: m.enrollment.memberId,
          },
          select: { subject: true },
        })))
  )
    return { enrollment: m.enrollmentId };
  throw new UnauthorizedException("เซสชันหมดอายุ กรุณาเลือกบัญชีอีกครั้ง");
}
export async function workSession(
  tx: Tx,
  sys: Facts,
  identity: Identity,
): Promise<WorkSession> {
  const contexts: OfficeContext[] = [];
  const scoreScopes = new Set<string>();
  const user = identity.staff ?? identity.enrollment!;
  let name = sys.get<string>("name", user) ?? "";
  const scope = (
    role: OfficeRole,
    grant: string,
    cohort: string,
    extra: Partial<OfficeContext> = {},
  ) =>
    contexts.push({
      id: user,
      role,
      name,
      avatar:
        role !== "M" && role !== "Y"
          ? sys.get<{ file: { id: string } }>("staffAvatar", user)?.file.id
          : undefined,
      ...rolePolicy(role),
      grant,
      cohort,
      ...extra,
    });
  if (identity.enrollment) {
    const member = await tx.enrollment.findFirstOrThrow({
      where: { id: identity.enrollment, status: "approved" },
      include: { member: true },
    });
    name = member.member.displayName;
    const enrolled = await tx.enrollment.findMany({
      where: { memberId: member.memberId, status: "approved" },
      orderBy: { createdAt: "asc" },
    });
    for (const row of [member, ...enrolled.filter((e) => e.id !== member.id)])
      scope("M", row.id, row.cohortId, { id: row.id });
  } else {
    const staff = await tx.administrator.findUniqueOrThrow({
      where: { id: user, enabled: true },
    });
    name ||= staff.contact;
    const grants = await current(tx, user);
    const special = sys.get<{
      role: "X" | "Y";
      cohort?: string;
      expires?: string;
    }>("trust", user);
    if (
      special &&
      (!special.expires || Date.parse(special.expires) > Date.now())
    ) {
      if (special.role === "X")
        for (const c of await tx.cohort.findMany({
          orderBy: { number: "asc" },
        })) {
          scope("X", "root:" + c.id, c.id);
          const configured = (process.env.C2T_SCORE_PUBLISHERS ?? "")
            .split(",")
            .map((v) => v.trim().toLowerCase());
          if (configured.includes(c.number + "=" + staff.contact.toLowerCase()))
            scoreScopes.add(c.id);
        }
      if (special.role === "Y" && special.cohort)
        scope("Y", "partner:" + user, special.cohort);
    }
    for (const g of grants) {
      if (g.role === "S") {
        for (const c of await tx.cohort.findMany({
          orderBy: { number: "asc" },
        }))
          scope("S", g.id + ":" + c.id, c.id);
      } else if (g.cohortId)
        scope(g.role, g.id, g.cohortId, {
          team: g.team ?? undefined,
          language: g.queue ?? undefined,
          task: g.taskId ?? undefined,
        });
    }
  }
  if (process.env.C2T_POSTGRES_URL) {
    for (const ctx of contexts) {
      if (ctx.role === "P") {
        ctx.pages = [...ctx.pages, "scores"];
        ctx.actions = [...ctx.actions, "score.save"];
      }
      ctx.pages = ctx.pages.filter((p) => p !== "community");
      ctx.actions = ctx.actions.filter(
        (action) =>
          !action.startsWith("post.") &&
          !action.startsWith("member.post") &&
          action !== "deal.partner" &&
          !(
            ctx.role === "X" &&
            !scoreScopes.has(ctx.cohort) &&
            [
              "score.release",
              "score.publish",
              "score.revise",
              "grade.certify",
              "team.release",
              "team.confirm",
              "review.decide",
            ].includes(action)
          ),
      );
    }
  }
  for (const ctx of contexts)
    if (workKinds.some((kind) => canPlan(ctx, kind)))
      ctx.actions = [...ctx.actions, "plan.save", "plan.discard"];
  if (!contexts.length)
    throw new ForbiddenException("บัญชีนี้ยังไม่มีขอบเขตงานที่เปิดใช้");
  return { review: reviewEnabled(), user, name, contexts };
}
export function chooseScope(me: WorkSession, cohort: string, grant: string) {
  const actor = me.contexts.find(
    (c) => c.grant === grant && c.cohort === cohort,
  );
  if (!actor) throw new ForbiddenException("ไม่มีสิทธิ์ในรุ่นหรือบทบาทนี้");
  return actor;
}
export function allow(actor: OfficeContext, action: string) {
  if (!actor.actions.includes(action))
    throw new ForbiddenException("บทบาทนี้ไม่มีสิทธิ์ทำรายการนี้");
}

/** Academic corrections require a deliberate reopen. Member care, appeals and
 * replacing a lost certificate are independent of the teaching calendar. */
export const academicWrite = (action: string) =>
  action !== "score.release" &&
  /^(draft|event|group|score|team|grade|attendance|survey|poll)\.|^member\.(rsvp|checkin|survey|add|review|move)$/.test(
    action,
  );
