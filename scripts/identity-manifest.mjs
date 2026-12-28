import { createHash } from "node:crypto";
import { z } from "zod";
import { currentHistory } from "./portal-schema.mjs";

const owner = z.string().trim().min(1).max(160);
const uuid = z.uuid().toLowerCase();
const base = {
  scope: z.enum(["member", "admin"]),
  ticket: uuid,
  ownerId: owner,
};
const identity = { ...base, subject: uuid };
const personal = {
  ...identity,
  personal: z.literal(true),
  login: z
    .email()
    .toLowerCase()
    .max(254)
    .refine(
      (value) =>
        !/(^|[._+-])(admin|info|team|office|support|contact|assistant|secretary|help|reception|shared|mail|pa|ea|sales|group|billing|hr|crm|เลขา|ฝ่าย|助理|秘书)([0-9]*)([._+@-]|$)/i.test(
          value.split("@")[0],
        ),
    ),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional(),
  create: z.boolean().default(false),
};
const entry = z
  .discriminatedUnion("action", [
    z.strictObject({ ...personal, action: z.literal("link") }),
    z.strictObject({
      ...personal,
      action: z.literal("replace"),
      create: z.literal(false).default(false),
      previousSubject: uuid,
    }),
    z.strictObject({
      ...identity,
      action: z.literal("unlink"),
      keepSubject: uuid,
    }),
    z.strictObject({
      ...identity,
      scope: z.literal("admin"),
      action: z.literal("allow-enroll"),
    }),
    z.strictObject({ ...base, action: z.literal("revoke") }),
  ])
  .refine(
    (x) =>
      !(x.scope === "admin" && x.phone) &&
      (!x.subject ||
        (x.subject !== x.previousSubject && x.subject !== x.keepSubject)),
  );
const manifest = z.strictObject({
  projectRef: z.string().regex(/^[a-z0-9]{20}$/),
  approverId: owner,
  entries: z.array(z.unknown()).min(1).max(1000),
});

function collisions(rows) {
  const seen = new Map(),
    ambiguous = new Set();
  for (const [index, row] of rows.entries()) {
    if (!row || typeof row !== "object") continue;
    const keys =
      typeof row.ticket === "string"
        ? ["ticket:" + row.ticket.toLowerCase()]
        : [];
    for (const value of [
      row.subject,
      row.previousSubject,
      row.keepSubject,
      row.login,
      row.phone,
    ]) {
      if (typeof value === "string" && typeof row.scope === "string")
        keys.push(row.scope + ":" + value.trim().toLowerCase());
    }
    for (const key of keys) {
      if (seen.has(key)) {
        ambiguous.add(seen.get(key));
        ambiguous.add(index);
      }
      seen.set(key, index);
    }
  }
  return ambiguous;
}

const tables = {
  member: { table: 'c2t."MemberIdentity"', owner: '"memberId"' },
  admin: { table: 'c2t."StaffIdentity"', owner: '"administratorId"' },
};

async function approved(db, id) {
  const { rowCount } = await db.query(
    `
 SELECT 1 FROM c2t."Administrator" a JOIN c2t."IdentityTrust" t ON t."administratorId"=a.id
 WHERE a.id=$1 AND a.enabled AND t.role='X' `,
    [id],
  );
  return rowCount === 1;
}

// Read twice. The first pass avoids creating an external account for an
// ineligible owner. The second runs under the same lock as office writes.
async function inspect(db, r, checkProvider = false) {
  const { table, owner } = tables[r.scope];
  if (!(await approved(db, r.approverId))) return "approver-inactive";
  const audit = (
    await db.query('SELECT reason FROM c2t."StaffAction" WHERE id=$1', [
      r.ticket,
    ])
  ).rows[0];
  if (audit && audit.reason !== r.marker) return "ticket-conflict";
  if (audit && !checkProvider) return "already-applied";
  const eligible =
    r.scope === "member"
      ? `SELECT 1 FROM c2t."Member" m WHERE m.id=$1 AND EXISTS
    (SELECT FROM c2t."Enrollment" e WHERE e."memberId"=m.id AND e.status='approved')`
      : `SELECT 1 FROM c2t."Administrator" a WHERE a.id=$1 AND a.enabled AND (
    EXISTS (SELECT FROM c2t."StaffGrant" g WHERE g."administratorId"=a.id AND g.state='active'
       AND g."startsAt"<=now() AND (g."endsAt" IS NULL OR g."endsAt">now()))
    OR EXISTS (SELECT FROM c2t."IdentityTrust" t WHERE t."administratorId"=a.id))`;
  const entity = r.scope === "member" ? 'c2t."Member"' : 'c2t."Administrator"';
  if (r.action === "revoke") {
    return (await db.query(`SELECT 1 FROM ${entity} WHERE id=$1`, [r.ownerId]))
      .rowCount
      ? "ready"
      : "owner-missing";
  }
  if (!(await db.query(eligible, [r.ownerId])).rowCount) return "inactive";
  if (
    r.login &&
    (
      await db.query(
        `SELECT 1 FROM ${entity} WHERE id<>$1 AND lower(trim(contact))=ANY($2) LIMIT 1`,
        [r.ownerId, [r.login, r.phone].filter(Boolean)],
      )
    ).rowCount
  )
    return "contact-conflict";
  const { rows } = await db.query(
    `SELECT subject,${owner} AS owner,login,${r.scope === "member" ? "phone" : "NULL AS phone"}
   FROM ${table} WHERE issuer=$1 AND (subject=ANY($2) OR lower(login)=$3 ${r.scope === "member" ? "OR phone=$4" : ""})`,
    [
      r.issuer,
      [r.subject, r.previousSubject, r.keepSubject].filter(Boolean),
      r.login ?? null,
      ...(r.scope === "member" ? [r.phone ?? null] : []),
    ],
  );
  if (rows.some((x) => x.owner !== r.ownerId)) return "conflict";
  const target = rows.find((x) => x.subject === r.subject);
  if (checkProvider) {
    if (!r.login || !target) return "missing-mapping";
    return target.login === r.login && target.phone === (r.phone ?? null)
      ? "linked"
      : "conflict";
  }
  if (r.action === "unlink") {
    const kept = rows.find((x) => x.subject === r.keepSubject);
    if (!target || !kept?.login) return "missing-alternative";
    return { keep: kept };
  }
  if (r.action === "allow-enroll")
    return target?.login ? { current: target } : "missing-mapping";
  if (
    r.action === "replace" &&
    !rows.some((x) => x.subject === r.previousSubject)
  )
    return "missing-previous";
  if (
    rows.some(
      (x) =>
        x.subject !== r.subject &&
        (x.login === r.login || (r.phone && x.phone === r.phone)),
    )
  )
    return "conflict";
  if (target) {
    if (target.login === r.login && target.phone === (r.phone ?? null))
      return r.action === "link" ? "linked" : "conflict";
    // Explicit backfill of a legacy StaffIdentity with no login.
    if (r.scope === "admin" && target.login === null && r.action === "link")
      return "backfill";
    return "conflict";
  }
  return "ready";
}

async function change(db, r, status) {
  const { table, owner } = tables[r.scope];
  if (r.action === "unlink" || r.action === "replace") {
    await db.query(
      `DELETE FROM ${table} WHERE issuer=$1 AND subject=$2 AND ${owner}=$3`,
      [r.issuer, r.previousSubject ?? r.subject, r.ownerId],
    );
  }
  if (status === "backfill") {
    await db.query(
      'UPDATE c2t."StaffIdentity" SET login=$1 WHERE issuer=$2 AND subject=$3 AND "administratorId"=$4 AND login IS NULL',
      [r.login, r.issuer, r.subject, r.ownerId],
    );
  } else if (r.action === "link" || r.action === "replace") {
    const member = r.scope === "member";
    await db.query(
      `INSERT INTO ${table} (issuer,subject,${owner},login${member ? ",phone" : ""}) VALUES ($1,$2,$3,$4${member ? ",$5" : ""})`,
      [
        r.issuer,
        r.subject,
        r.ownerId,
        r.login,
        ...(member ? [r.phone ?? null] : []),
      ],
    );
  } else if (r.action === "allow-enroll") {
    await db.query(
      `UPDATE c2t."StaffIdentity" SET "enrollUntil"=timezone('UTC',now())+interval '15 minutes' WHERE issuer=$1 AND subject=$2 AND "administratorId"=$3`,
      [r.issuer, r.subject, r.ownerId],
    );
  }
  if (r.action !== "link") {
    if (r.scope === "member")
      await db.query(
        'DELETE FROM c2t."LoginSession" WHERE "enrollmentId" IN (SELECT id FROM c2t."Enrollment" WHERE "memberId"=$1)',
        [r.ownerId],
      );
    else {
      await db.query(
        'DELETE FROM c2t."AdminSession" WHERE "administratorId"=$1',
        [r.ownerId],
      );
      if (r.action === "revoke")
        await db.query(
          'UPDATE c2t."StaffIdentity" SET "enrollUntil"=NULL WHERE "administratorId"=$1',
          [r.ownerId],
        );
    }
  }
  await db.query(
    `INSERT INTO c2t."StaffAction"(id,"administratorId","cohortId",action,"entityId",permission,reason)
   VALUES ($1,$2,'system',$3,$4,$5,$6)`,
    [
      r.ticket,
      r.approverId,
      "identity." + r.action,
      r.ownerId,
      r.scope,
      r.marker,
    ],
  );
}

function matches(user, row) {
  return (
    user?.id === row.subject &&
    user.email?.trim().toLowerCase() === row.login &&
    (!row.phone || user.phone?.replace(/^\+?/, "+") === row.phone) &&
    (!user.banned_until || Date.parse(user.banned_until) <= Date.now()) &&
    !user.deleted_at
  );
}

async function ensureRemote(service, row, plan, apply) {
  if (row.action === "revoke") return true;
  const contact = plan.keep ?? plan.current ?? row;
  let user = await service.get(contact.subject);
  if (!user && row.create && apply && plan === "ready") {
    user = await service.create({
      id: row.subject,
      email: row.login,
      ...(row.phone ? { phone: row.phone } : {}),
      app_metadata: { c2t_request: row.marker },
    });
  }
  if (!matches(user, contact)) return false;
  const hasTotp = user.factors?.some(
    (f) => f.status === "verified" && f.factor_type === "totp",
  );
  // Neither operation may remove a working login before its alternative is
  // usable. Provision a new, unverified destination as an additional link.
  if (row.action === "unlink" || row.action === "replace")
    return (
      Number.isFinite(Date.parse(user.email_confirmed_at)) &&
      (row.scope === "member" || !!hasTotp)
    );
  if (row.action === "allow-enroll") return !hasTotp;
  return (
    !row.create ||
    plan === "linked" ||
    user.app_metadata?.c2t_request === row.marker
  );
}

async function processEntry(db, r, apply, provider) {
  const checkProvider = !!provider && !apply;
  if (checkProvider && !["link", "replace"].includes(r.action))
    return "expected-link-or-replacement";
  const plan = await inspect(db, r, checkProvider);
  if (
    typeof plan === "string" &&
    !["ready", "backfill", "linked"].includes(plan)
  )
    return plan;
  if (provider && !(await ensureRemote(provider, r, plan, apply)))
    return "provider-conflict";
  if (!apply || plan === "linked")
    return typeof plan === "string" ? plan : "ready";
  if (!provider && r.action !== "revoke") throw Error("Missing provider");
  await db.query("BEGIN");
  try {
    await db.query("SELECT pg_advisory_xact_lock(342781011)");
    const current = await inspect(db, r);
    if (JSON.stringify(current) !== JSON.stringify(plan)) {
      await db.query("ROLLBACK");
      return "changed-retry";
    }
    await change(db, r, plan);
    await db.query("COMMIT");
    return "applied";
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

// Requires one dedicated database connection. Results identify rows by file
// position only. Never print query errors, login addresses, or SDK responses.
export async function provision(
  db,
  source,
  { issuer, apply = false, provider },
) {
  const { projectRef, approverId, entries } = manifest.parse(source);
  if (issuer !== `https://${projectRef}.supabase.co/auth/v1`)
    throw Error("Manifest project mismatch");
  const { rows: history } = await db.query(
    "SELECT name,digest FROM c2t.schema_history ORDER BY name",
  );
  if (!currentHistory(history)) throw Error("Migration mismatch");
  const rows = entries.map((value) => entry.safeParse(value).data);
  const dup = collisions(entries),
    results = [];
  for (const [index, row] of rows.entries()) {
    let status = "invalid-or-nonpersonal";
    if (dup.has(index)) status = "ambiguous";
    else if (row) {
      const data = { ...row, issuer, approverId };
      const marker = createHash("sha256")
        .update(JSON.stringify(data))
        .digest("hex");
      try {
        status = await processEntry(db, { ...data, marker }, apply, provider);
      } catch {
        status = "failed-retry";
      }
    }
    results.push({ row: index + 1, status });
  }
  return results;
}
