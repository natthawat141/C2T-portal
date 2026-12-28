import { confirmedInput, consume, storePlan } from "./work-plans.js";
import { OtpService } from "../../access/otp.service.js";
import { portalDb } from "../../database/postgres.js";
import { portalAccount } from "./first-run.js";
import { publishKnowledge } from "./knowledge.js";
import { networkCommand } from "./network.js";
import { teamCommand } from "./team.js";
import {
  draftCommand,
  allowDraft,
  checkDraftAudience,
} from "./assistant-drafts.js";
import { progress, tourSummary } from "../../tour-progress.js";
import { directCommand, reviewConversation } from "./direct.js";
import { roomCommand } from "./rooms.js";
import {
  visibleTasks,
  followUps,
  stopFollowUps,
  reconcileRequests,
} from "./follow-ups.js";
import { polls, launchPolls } from "./polls.js";
import {
  Body,
  Inject,
  Optional,
  Controller,
  Get,
  Post,
  Param,
  Req,
  Res,
  Headers,
  ForbiddenException,
  HttpException,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import { randomBytes, createHash } from "node:crypto";
import type { Request, Response } from "express";
import { parseCookie } from "cookie";
import { Database } from "../../database/database.module.js";
import type { Tx } from "../policy.js";
import type { CommandResponse, OfficeContext } from "@c2t/types/office";
import {
  STAFF_VERIFIER,
  requireReview,
  reviewEnabled,
  staffAccount,
  verifyStaff,
  type StaffVerifier,
} from "./staff-auth.js";
import { followable } from "./assistant-guide.js";
import { privateText, canDiscuss } from "./assistant-context.js";
import { assist, assistantTotals } from "./assistant.js";
import {
  appendTurn,
  assistantHistory,
  approvedNetworkNote,
  conversationHint,
  agentContext,
  assistantFollowUp,
} from "./assistant-history.js";
import { serveMcp } from "./office-mcp.js";
import { Input } from "./input.js";
import {
  Facts,
  meta,
  now,
  type Ctx,
  assert,
  check,
  found,
  fresh,
  staffFor,
} from "./facts.js";
import {
  academicWrite,
  resolveIdentity,
  workSession,
  allow,
  chooseScope,
  policies,
} from "./access.js";
import { profiles } from "./review.seed.js";
import { describe, project } from "./snapshot.js";
import { issueRoll, inspectRoll, confirmRoll } from "./roll.js";
import { programme, deliverDue } from "./programme.js";
import { care } from "./care.js";
import { learning } from "./learning.js";
import {
  audience,
  sharedAttendance,
  sharedChange,
  publishAcross,
} from "./shared-events.js";
import { readCaseFile } from "./attachments.js";
import { governance, clearExpiredAssignments } from "./governance.js";

const cookie = (req: Request) => {
  if (portalDb() && process.env.NODE_ENV !== "production")
    return "c2t-development";
  if (!reviewEnabled()) return "__Secure-c2t-office";
  const suffix = req.get("x-office-review-tab");
  assert(!suffix || /^[a-f0-9]{20}$/.test(suffix), "เปิดหน้าสาธิตใหม่เพื่อตรวจบัญชี");
  return "c2t-office-review" + (suffix ? "-" + suffix : "");
};
const options = {
  httpOnly: true,
  secure:
    !reviewEnabled() && (!portalDb() || process.env.NODE_ENV === "production"),
  path: "/api/v1/office",
  sameSite: "strict" as const,
};
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const token = (r: Request) =>
  digest(parseCookie(r.headers.cookie ?? "")[cookie(r)] ?? "");
const txOptions = { timeout: 30000, maxWait: 8000 };

async function write(c: Ctx, action: string, p: Input) {
  if (action === "knowledge.publish") return publishKnowledge(c, p);
  if (action === "score.release") {
    const info = meta(c.f);
    check(
      info.scoreMode === "end" &&
        !info.scoreReleased &&
        info.features.includes("scores"),
    );
    c.f.set("cohort", "main", { ...info, scoreReleased: true });
    return { id: c.cohort, message: "เปิดให้สมาชิกดูคะแนนของตนแล้ว" };
  }
  if (meta(c.f).state === "alumni" && academicWrite(action))
    assert(false, "รุ่นนี้จบแล้ว เปิดรุ่นอีกครั้งก่อนแก้ข้อมูลหลักสูตร");
  if (action.startsWith("internal.")) return teamCommand(c, action, p);
  if (action.startsWith("draft.")) return draftCommand(c, action, p);
  if (action.startsWith("room.")) return roomCommand(c, action, p);
  if (action.startsWith("chat.") || action === "member.message")
    return directCommand(c, action, p);
  if (action.startsWith("poll.")) return polls(c, action, p);
  if (action.startsWith("task.")) return followUps(c, action, p);
  if (action === "event.publish") {
    checkDraftAudience(c, p);
    return publishAcross(c, p);
  }
  if (
    action === "event.change" ||
    action === "event.finish" ||
    action === "event.roster"
  )
    return sharedChange(c, action, p);
  if (action === "member.checkin" || action === "attendance.scan")
    return confirmRoll(c, action, p);
  if (["attendance.backup", "attendance.reconcile"].includes(action))
    return learning(c, action, p);
  if (action.startsWith("attendance.")) return sharedAttendance(c, action, p);
  if (/^(grant|staff|report)\./.test(action)) return governance(c, action, p);
  if (
    /^(group|survey|score|attendance|team|grade|review)\.|^member\.(profile|post|checkin|appeal|survey)$/.test(
      action,
    )
  )
    return learning(c, action, p);
  if (
    /^(contact|call|case|need|deal|root)\.|^member\.(rsvp|message|respond|ask|note|read|feedback|consent)$/.test(
      action,
    )
  )
    return care(c, action, p);
  return programme(c, action, p);
}
async function context(
  tx: Tx,
  r: Request,
  cohort: string,
  grant: string,
  request = "",
) {
  const sys = await Facts.load(tx, "system");
  const identity = await resolveIdentity(tx, token(r));
  const me = await workSession(tx, sys, identity);
  const a = chooseScope(me, cohort, grant);
  const f = await Facts.load(tx, cohort);
  const staff = await staffFor(tx, sys, cohort);
  if (await reconcileRequests({ f, tx, cohort })) await f.save(tx);
  return {
    c: {
      tx,
      sys,
      f,
      a,
      cohort,
      staff,
      request,
      workstation: digest(token(r) + "|" + (r.get("x-office-window") ?? "")),
      contexts: me.contexts,
    },
    contexts: me.contexts,
  };
}
async function expire(tx: Tx, r: Request) {
  const tokenHash = token(r);
  await tx.adminSession.deleteMany({ where: { tokenHash } });
  await tx.loginSession.deleteMany({ where: { tokenHash } });
}
export async function scheduled(tx: Tx, cohort: string) {
  const f = await Facts.load(tx, cohort);
  const members = await tx.enrollment.findMany({
    where: { cohortId: cohort, status: "approved" },
    select: { id: true },
  });
  const expired = await clearExpiredAssignments(tx, f, cohort);
  const launches = await launchPolls(tx, f);
  const changes = await reconcileRequests({ tx, f, cohort });
  if (
    deliverDue(f, new Set(members.map((x) => x.id))) ||
    expired ||
    launches ||
    changes
  )
    await f.save(tx);
}
async function auditDenied(db: Database, actor: OfficeContext | undefined) {
  if (!actor || actor.role === "M") return;
  await db.staffAction
    .create({
      data: {
        administratorId: actor.id,
        cohortId: actor.cohort,
        action: "office.denied",
        entityId: "office",
        permission: actor.role,
      },
    })
    .catch(() => console.error("Office review audit unavailable"));
}
/** Both surfaces verify a server session. Review entry is disabled on PostgreSQL. */
@Controller("office")
export class OfficeController {
  constructor(
    private readonly db: Database,
    @Optional()
    @Inject(STAFF_VERIFIER)
    private readonly verifier?: StaffVerifier,
    @Optional() private readonly otp?: OtpService,
  ) {}
  private async tourOwner(
    tx: Tx,
    req: Request,
    cohort: string,
    grant: string,
    surface: string,
  ) {
    const identity = await resolveIdentity(tx, token(req));
    const me = await workSession(tx, await Facts.load(tx, "system"), identity);
    const a = chooseScope(me, cohort, grant);
    if (
      surface !== "office" &&
      !(["inbox", "member"].includes(surface) && a.role === "M")
    )
      throw new ForbiddenException();
    return { surface, cohort, role: a.role, actor: me.user };
  }
  @Get("cohorts/:cohort/guide/:surface")
  readTour(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("surface") surface: string,
  ) {
    return this.db.$transaction(
      async (tx) =>
        progress(tx, await this.tourOwner(tx, req, cohort, grant, surface)),
      txOptions,
    );
  }
  @Post("cohorts/:cohort/guide/:surface")
  writeTour(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("surface") surface: string,
    @Body() body: unknown,
  ) {
    return this.db.$transaction(
      async (tx) =>
        progress(
          tx,
          await this.tourOwner(tx, req, cohort, grant, surface),
          body ?? null,
        ),
      txOptions,
    );
  }
  @Get("cohorts/:cohort/guide-summary")
  guideSummary(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const owner = await this.tourOwner(tx, req, cohort, grant, "office");
      if (owner.role !== "X") throw new ForbiddenException();
      return tourSummary(tx, cohort);
    }, txOptions);
  }
  @Get("accounts")
  async examples() {
    requireReview();
    const sys = await Facts.load(this.db, "system");
    check(!!sys.get("review", "seed"));
    const accounts = await this.db.administrator.findMany({
      where: { enabled: true },
      include: { grants: { where: { state: "active" } } },
    });
    const approved = await this.db.enrollment.findMany({
      where: { status: "approved" },
      orderBy: { id: "asc" },
      select: {
        id: true,
        memberId: true,
        member: { select: { displayName: true } },
      },
    });
    const sample = approved.find((e) => e.id === "c1-e1");
    const rows = profiles.filter(
      (p) =>
        p.role !== "M" &&
        accounts.some(
          (x) => x.id === p.id && (x.grants.length || sys.get("trust", x.id)),
        ),
    );
    const members = new Set<string>();
    for (const m of [
      ...(sample ? [sample] : []),
      ...approved.filter(
        (e) =>
          ["c1-e91", "c1-e5", "c2-e1", "c1-e98", "c1-e99", "c1-e100"].includes(
            e.id,
          ) || !/^c[12]-e\d+$/.test(e.id),
      ),
    ]) {
      if (members.has(m.memberId)) continue;
      members.add(m.memberId);
      rows.push({
        id: m.id,
        role: "M",
        name: m.member.displayName,
        title: policies.M.title,
        description:
          approved.filter((p) => p.memberId === m.memberId).length > 1
            ? "สมาชิกหลายรุ่น · เลือกสลับรุ่นเพื่อดูสิทธิ์แยกกัน"
            : policies.M.description,
      });
    }
    for (const a of accounts) {
      if (rows.some((y) => y.id === a.id) || !a.grants.length) continue;
      const role = a.grants[0]!.role;
      rows.push({
        id: a.id,
        title: policies[role].title,
        name: sys.get<string>("name", a.id) ?? a.contact,
        description: policies[role].description,
        role,
      });
    }
    return rows.sort(
      (a, b) => Number(b.id === "root") - Number(a.id === "root"),
    );
  }
  @Post("session")
  async enter(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    requireReview();
    const id = new Input(raw).id();
    const which = found(
      (await this.examples()).find((x) => x.id === id),
      "ไม่พบบัญชีสาธิต",
    );
    return this.startSession(req, res, { review: which });
  }
  @Get("auth/config")
  authConfig() {
    return {
      review: reviewEnabled(),
      staffProviderConfigured: !reviewEnabled() && !!this.verifier,
    };
  }
  @Post("auth/:scope/request")
  begin(
    @Param("scope") scope: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    check(portalDb() && this.otp && (scope === "admin" || scope === "member"));
    return this.otp.request(scope, body, res);
  }
  @Post("auth/:scope/verify")
  async finish(
    @Param("scope") scope: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    check(portalDb() && this.otp && (scope === "admin" || scope === "member"));
    const contact = await this.otp.verify(scope, body);
    if (!contact) throw new UnauthorizedException();
    return this.startSession(req, res, { contact, scope });
  }
  @Post("auth/staff/session")
  async signIn(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    const verified = await verifyStaff(
      reviewEnabled() ? undefined : this.verifier,
      raw,
    );
    return this.startSession(req, res, { verified });
  }
  private async startSession(
    req: Request,
    res: Response,
    entry:
      | { contact: string; scope: "admin" | "member" }
      | { review: { id: string; role: string } }
      | { verified: Awaited<ReturnType<typeof verifyStaff>> },
  ) {
    const value = randomBytes(32).toString("base64url");
    const limit = 8 * 60 * 60 * 1000;
    const maxAge =
      "verified" in entry
        ? Math.min(limit, entry.verified.expiresAt.getTime() - Date.now())
        : limit;
    if (maxAge <= 0) throw new UnauthorizedException();
    const session = {
      tokenHash: digest(value),
      expiresAt: new Date(Date.now() + maxAge),
    };
    const data = await this.db.$transaction(async (tx) => {
      if (portalDb())
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(342781011)`;
      const portal =
        "contact" in entry
          ? await portalAccount(tx, entry.contact, entry.scope)
          : undefined;
      await expire(tx, req);
      const sys = await Facts.load(tx, "system");
      const member =
        portal?.member ?? ("review" in entry && entry.review.role === "M");
      const id =
        "review" in entry
          ? entry.review.id
          : "verified" in entry
            ? await staffAccount(tx, entry.verified)
            : portal!.id;
      if (member) {
        const e = found(
          await tx.enrollment.findFirst({ where: { id, status: "approved" } }),
        );
        await tx.loginSession.create({
          data: { ...session, enrollmentId: e.id },
        });
        const f = await Facts.load(tx, e.cohortId);
        f.set("person", e.id, {
          ...f.get<object>("person", e.id),
          activated: true,
          lastSeen: now(),
        });
        await f.save(tx, false);
      } else
        await tx.adminSession.create({
          data: { ...session, administratorId: id },
        });
      const login = await workSession(
        tx,
        sys,
        member ? { enrollment: id } : { staff: id },
      );
      if (!member)
        await tx.staffAction.create({
          data: {
            administratorId: id,
            cohortId: login.contexts[0]!.cohort,
            action: "staff.enter",
            entityId: id,
            permission: login.contexts[0]!.role,
          },
        });
      return { ...login, review: "review" in entry };
    }, txOptions);
    res.cookie(cookie(req), value, { ...options, maxAge });
    return data;
  }
  @Get("session")
  async me(@Req() req: Request) {
    return this.db.$transaction(
      async (tx) =>
        workSession(
          tx,
          await Facts.load(tx, "system"),
          await resolveIdentity(tx, token(req)),
        ),
      txOptions,
    );
  }
  @Get("desk")
  async desk(@Req() req: Request) {
    return this.db.$transaction(async (tx) => {
      const me = await workSession(
        tx,
        await Facts.load(tx, "system"),
        await resolveIdentity(tx, token(req)),
      );
      const rows = [];
      for (const scope of me.contexts) {
        const {
          id,
          label,
          course,
          number,
          state,
          starts,
          ends,
          count,
          capacity,
          events,
        } = await describe(tx, await Facts.load(tx, scope.cohort));
        rows.push({
          id,
          grant: scope.grant,
          label,
          course,
          number,
          state,
          starts,
          ends,
          ...(["P", "D", "X", "V", "L"].includes(scope.role)
            ? { count, capacity, events }
            : {}),
        });
      }
      return rows.sort(
        (a, b) =>
          Number(a.state === "alumni") - Number(b.state === "alumni") ||
          a.number - b.number,
      );
    }, txOptions);
  }
  @Get("cohorts/:cohort/personal")
  async personal(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      check(c.a.role === "R" && c.a.pages.includes("tasks"));
      const members = await tx.enrollment.findMany({
        where: { cohortId: cohort },
        select: {
          id: true,
          team: true,
          status: true,
          rmGrantId: true,
          member: { select: { displayName: true, contact: true } },
        },
      });
      return visibleTasks(c, new Map(members.map((m) => [m.id, m])))
        .filter((t) => !["done", "cancelled"].includes(t.state))
        .map(({ id, name, subject, state, due, offeredToMe, waitingFor }) => ({
          id,
          name,
          subject,
          state,
          due,
          offeredToMe,
          waitingFor,
        }));
    }, txOptions);
  }
  @Post("logout")
  async exit(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await expire(this.db, req);
    res.clearCookie(cookie(req), options);
    return { ok: true };
  }
  @Post("cohorts/:cohort/roll/:mode")
  async roll(
    @Param("cohort") cohort: string,
    @Param("mode") mode: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
    @Body() body: unknown,
  ) {
    return this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      assert(mode === "preview" || mode === "issue", "ไม่พบคำสั่งเช็กชื่อ");
      const p = new Input(body);
      if (mode === "preview") return inspectRoll(c, p);
      return issueRoll(c, p, token(req));
    }, txOptions);
  }
  @Post("cohorts/:cohort/audience")
  async audienceOf(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
    @Body() body: unknown,
  ) {
    return this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      allow(c.a, "event.publish");
      const p = new Input(body);
      return audience(c, p.id("event"), p.ids("cohorts"));
    }, txOptions);
  }
  @Get("cohorts/:cohort/assistant/history")
  history(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const { c, contexts } = await context(tx, req, cohort, grant);
      check(c.a.role !== "M");
      return assistantHistory(
        c,
        await project(c, contexts),
        new Input(req.query),
      );
    }, txOptions);
  }
  @Post("cohorts/:cohort/assistant/follow-up")
  followUp(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
    @Body() body: unknown,
  ) {
    return this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      check(c.a.role !== "M");
      return assistantFollowUp(c, new Input(body));
    }, txOptions);
  }
  @Get("cohorts/:cohort/mcp")
  rejectStream(@Res() res: Response) {
    res.setHeader("Allow", "POST");
    res.status(405).end();
  }
  @Post("cohorts/:cohort/mcp")
  async mcp(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Res() res: Response,
    @Headers("x-office-grant") grant: string,
    @Body() raw: unknown,
  ) {
    assert(
      !Array.isArray(raw) && JSON.stringify(raw || {}).length <= 16384,
      "รองรับคำขอทีละรายการเท่านั้น",
    );
    const scope = await this.db.$transaction(
      async (tx) => (await context(tx, req, cohort, grant)).c.a,
      txOptions,
    );
    check(scope.role !== "M");
    const output = await serveMcp(
      scope,
      (name, args) =>
        this.db.$transaction(async (tx) => {
          const { c, contexts } = await context(tx, req, cohort, grant);
          check(
            c.a.id === scope.id &&
              c.a.grant === scope.grant &&
              c.a.role === scope.role,
          );
          const data = await project(c, contexts);
          const thread = req.get("x-office-thread");
          const previous =
            thread && args.question && followable(args.question)
              ? await conversationHint(c, data, thread)
              : undefined;
          const result = await assist(c, data, name, { ...args, previous });
          return {
            result,
            totals: assistantTotals(result),
            context:
              args.model &&
              args.question &&
              args.screen?.view !== "knowledge" &&
              canDiscuss(result) &&
              !privateText(data, args.question)
                ? await agentContext(c, data, thread)
                : undefined,
          };
        }, txOptions),
      raw,
      req.get("accept") || "",
      (entry) =>
        this.db.$transaction(async (tx) => {
          const { c } = await context(tx, req, cohort, grant);
          check(
            c.a.id === scope.id &&
              c.a.grant === scope.grant &&
              c.a.role === scope.role,
          );
          return appendTurn(c, req.get("x-office-thread"), entry);
        }, txOptions),
      req.get("mcp-protocol-version"),
    );
    res.status(output.status).type("application/json").end(output.body);
  }
  @Post("cohorts/:cohort/chat-review")
  async inspectChat(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
    @Body() raw: unknown,
  ) {
    const p = new Input(raw);
    return this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      return reviewConversation(
        c,
        p.id("person"),
        p.has("before") ? p.num("before", 1, 2147483647) : undefined,
      );
    }, txOptions);
  }
  @Get("cohorts/:cohort/files/:id")
  async file(
    @Param("cohort") cohort: string,
    @Param("id") id: string,
    @Req() r: Request,
    @Headers("x-office-grant") grant: string,
    @Res() response: Response,
  ) {
    const result = await this.db.$transaction(async (tx) => {
      const { c } = await context(tx, r, cohort, grant);
      return readCaseFile(c, id);
    }, txOptions);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader(
      "Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(result.fileName),
    );
    response.type(result.mime).send(result.body);
  }
  @Get("cohorts/:cohort")
  async view(
    @Param("cohort") cohort: string,
    @Req() r: Request,
    @Headers("x-office-grant") grant: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const { c, contexts } = await context(tx, r, cohort, grant);
      return project(c, contexts);
    }, txOptions);
  }
  @Post("cohorts/:cohort/actions/:action")
  async command(
    @Param("cohort") cohort: string,
    @Param("action") action: string,
    @Req() r: Request,
    @Headers("x-office-grant") grant: string,
    @Body() body: unknown,
  ) {
    const envelope = new Input(body),
      request = envelope.id("request"),
      version = envelope.num("version", 0, 1e9);
    const data = new Input(envelope.raw.data);
    assert(request.length >= 16, "ขาดรหัสการบันทึก");
    let actor: OfficeContext | undefined;
    try {
      return await this.db.$transaction(async (tx) => {
        if (portalDb())
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(342781011)`;
        const { c, contexts } = await context(tx, r, cohort, grant, request);
        actor = c.a;
        allow(c.a, action);
        if (action.startsWith("draft.")) allowDraft(c.a, action, data);
        const digestKey = digest(JSON.stringify([c.a.id, c.a.grant, request]));
        const bodyKey = digest(JSON.stringify([action, data.raw]));
        const receipt = c.f.get<{ hash: string; result: CommandResponse }>(
          "receipt",
          digestKey,
        );
        if (receipt) {
          fresh(receipt.hash === bodyKey, "รหัสการบันทึกนี้ใช้กับเนื้อหาอื่นแล้ว");
          return { ...receipt.result, duplicate: true };
        }
        if (
          ![
            "internal.send",
            "internal.read",
            "internal.create",
            "internal.move",
            "chat.read",
            "chat.send",
            "room.read",
            "room.send",
            "room.mute",
            "room.report",
            "room.decide",
            "room.appeal",
            "room.reply",
            "call.begin",
            "call.end",
            "call.log",
            "call.defer",
            "member.rsvp",
            "member.read",
            "member.respond",
            "case.reply",
            "member.note",
            "member.message",
            "task.progress",
            "task.remind",
            "task.assign",
            "task.close",
            "task.accept",
            "task.return",
            "task.defer",
            "task.move",
            "task.cancel",
            "task.reopen",
            // The shared staff reference has its own cross-cohort revision.
            "knowledge.publish",
            // Network writes check the visible node version or pending introduction under the same lock.
            "network.save",
            "network.archive",
            "network.restore",
            "network.request",
            "network.reply",
            "network.central",
            "network.contribute",
            "network.link",
            "network.log",
            "network.outcome",
            "network.import",
            "network.gap",
            // deal.work and deal.income both require the current deal version.
            // Recheck ownership and permission inside this transaction.
            "deal.work",
            "deal.income",
            "poll.respond",
            "report.export",
          ].includes(action)
        )
          fresh(c.f.version === version);
        const saving = action === "plan.save" || action === "plan.discard";
        const confirming = !saving && data.has("draftId");
        if (confirming)
          fresh(c.f.version === version, "ข้อมูลเปลี่ยนแล้ว กรุณาเปิดร่างเพื่อตรวจอีกครั้ง");
        const execute = confirming
          ? confirmedInput(c, await project(c, contexts), action, data)
          : data;
        const networkData = action.startsWith("network.")
          ? await project(c, contexts)
          : undefined;
        const result: CommandResponse = saving
          ? storePlan(c, await project(c, contexts), action, data)
          : networkData
            ? networkCommand(
                c,
                networkData,
                action,
                execute,
                await approvedNetworkNote(c, networkData, action, execute),
              )
            : await write(c, action, execute);
        if (confirming) {
          if (action === "poll.save") {
            allow(c.a, "poll.state");
            const id = found(result.id);
            const published = await polls(
              c,
              "poll.state",
              new Input({ id, revision: 1, status: "open" }),
            );
            result.message = published.message;
          }
          if (data.has("assistantThread")) {
            result.assistantTurn = await appendTurn(
              c,
              data.id("assistantThread"),
              {
                prompt: "กดยืนยันรายการ",
                answer: {
                  title: "ยืนยันรายการแล้ว",
                  summary: result.message,
                  items: [],
                },
              },
            );
          }
          consume(c, data);
        }
        if (action === "poll.respond" || action === "member.survey")
          stopFollowUps(
            c.f,
            c.a.id,
            "ตอบแบบสำรวจแล้ว",
            (t) => t.source === "survey" && t.ref === result.id,
          );
        if (action === "member.status" && data.raw.status === "suspended")
          stopFollowUps(c.f, data.id(), "พักทะเบียน");

        if (!saving) await reconcileRequests(c);
        if (c.a.role !== "M")
          await tx.staffAction.create({
            data: {
              administratorId: c.a.id,
              cohortId: cohort,
              action,
              entityId: result.id ?? cohort,
              permission: c.a.role,
              reason:
                !action.startsWith("internal.") &&
                !action.startsWith("network.") &&
                typeof execute.raw.reason === "string"
                  ? execute.raw.reason.substring(0, 500)
                  : null,
            },
          });
        c.f.set("receipt", digestKey, { hash: bodyKey, result });
        await c.f.save(
          tx,
          !saving &&
            action !== "knowledge.publish" &&
            !action.startsWith("network.") &&
            ![
              "call.begin",
              "call.end",
              "chat.send",
              "internal.send",
              "internal.read",
              "internal.create",
              "internal.move",
              "chat.read",
              "room.send",
              "room.read",
              "room.mute",
            ].includes(action),
        );
        await c.sys.save(tx, false);
        return { ...result, version: c.f.version };
      }, txOptions);
    } catch (e) {
      if (e instanceof ForbiddenException) await auditDenied(this.db, actor);
      if (e instanceof HttpException) throw e;
      const code = typeof e === "object" && e && "code" in e ? e.code : "";
      if (
        code === "P2002" ||
        code === "P2034" ||
        code === "P1008" ||
        code === "P2025"
      )
        throw new ConflictException("มีข้อมูลซ้ำหรือมีผู้ปรับข้อมูลนี้ไปแล้ว ลองโหลดอีกครั้ง");
      if (code === "P2028")
        throw new UnauthorizedException("เซสชันคำสั่งหมดเวลา กรุณาตรวจข้อมูลใหม่");
      throw e;
    }
  }
}
