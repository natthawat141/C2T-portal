// Explicit loopback only. Existing accounts, application databases and
// external identity providers never participate in this suite.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import pg from "pg";
import { install, currentHistory } from "../scripts/portal-schema.mjs";
import { migrationCatalog } from "../apps/api/src/database/portal-history.ts";
import { provision } from "../scripts/identity-manifest.mjs";

const projectRef = "aaaaaaaaaaaaaaaaaaaa";
const issuer = `https://${projectRef}.supabase.co/auth/v1`;
const seed = `
INSERT INTO "Administrator" (id,contact) VALUES ('root','ops@example.test'),('a','dev@example.test');
INSERT INTO "Cohort" (id,label) VALUES ('c1','A'),('c2','B');
INSERT INTO "Member" (id,"displayName",contact) VALUES ('m','A','secretary@example.test'),('n','B','+66812345678'),('p','P',NULL);
INSERT INTO "Enrollment" (id,"memberId","cohortId",status) VALUES ('e1','m','c1','approved'),('e2','m','c2','approved'),('e3','n','c1','approved'),('e4','p','c1','suspended');
INSERT INTO "AdminSession" ("tokenHash","administratorId","expiresAt") VALUES ('old-a','a','2030-01-01');
INSERT INTO "LoginSession" ("tokenHash","enrollmentId","expiresAt") VALUES ('old-m','e1','2030-01-01');
INSERT INTO "StaffIdentity" (issuer,subject,"administratorId") VALUES ('previous','old','a');
`;
test("SQLite additive upgrade leaves existing owners, staff mappings and session provenance intact", () => {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../apps/api/prisma/migrations/", import.meta.url);
  try {
    for (const name of readdirSync(dir)
      .filter((n) => /^\d+_/.test(n))
      .sort()) {
      if (name === "20261228230000_portal_identity") db.exec(seed);
      db.exec(readFileSync(new URL(name + "/migration.sql", dir), "utf8"));
    }
    assert.equal(
      db.prepare('SELECT count(*) AS n FROM "Enrollment"').get().n,
      4,
    );
    assert.equal(
      db
        .prepare("SELECT login FROM \"StaffIdentity\" WHERE subject='old'")
        .get().login,
      null,
    );
    assert.equal(
      db.prepare('SELECT assurance FROM "AdminSession"').get().assurance,
      null,
    );
    assert.equal(
      db.prepare('SELECT "authIssuer" FROM "LoginSession"').get().authIssuer,
      null,
    );
    assert.equal(
      db.prepare('SELECT count(*) AS n FROM "MemberIdentity"').get().n,
      0,
    );
  } finally {
    db.close();
  }
});

async function temporaryPostgres(t) {
  const uri = new URL(process.env.C2T_TEST_POSTGRES_URL ?? "about:blank");
  assert(
    uri.protocol === "postgresql:" &&
      uri.hostname === "127.0.0.1" &&
      !uri.search &&
      !uri.hash,
    "Set C2T_TEST_POSTGRES_URL to a disposable loopback cluster",
  );
  const name = "c2t_identity_test_" + randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: uri.href });
  await admin.connect();
  await admin.query("CREATE DATABASE " + name);
  uri.pathname = "/" + name;
  const db = new pg.Client({ connectionString: uri.href });
  t.after(async () => {
    for (const role of db.createdRoles ?? []) {
      await db.query("RESET ROLE");
      await db.query("DROP OWNED BY " + role);
      await db.query("DROP ROLE " + role);
    }
    await db.end();
    try {
      await admin.query("DROP DATABASE " + name);
    } finally {
      await admin.end();
    }
  });
  await db.connect();
  return db;
}
test("PostgreSQL fresh identity install", async (t) => {
  const db = await temporaryPostgres(t);
  await install(db, { newOnly: true });
  assert(
    currentHistory(
      (
        await db.query(
          "SELECT name,digest FROM c2t.schema_history ORDER BY name",
        )
      ).rows,
    ),
  );
  assert.equal(
    (await db.query('SELECT * FROM c2t."MemberIdentity"')).rowCount,
    0,
  );
});

test("PostgreSQL upgrade from 0005, retry, conflicts, multi-cohort and revocation", async (t) => {
  const db = await temporaryPostgres(t);
  const { migration, migrationNames } = migrationCatalog(
    new URL("../apps/api/prisma/postgres/migrations/", import.meta.url),
  );
  await db.query(
    "CREATE SCHEMA c2t; SET search_path=c2t,pg_catalog; CREATE TABLE schema_history(name text PRIMARY KEY,digest text NOT NULL,applied_at timestamptz DEFAULT now())",
  );
  for (const name of migrationNames.filter((n) => n < "0006")) {
    const { source, digest } = migration(name);
    await db.query(source);
    await db.query("INSERT INTO schema_history(name,digest) VALUES ($1,$2)", [
      name,
      digest,
    ]);
  }
  await db.query(seed);
  await db.query(
    `INSERT INTO "OfficeFact"(scope,kind,item,body) VALUES ('system','trust','root','{"role":"X"}'),('system','trust','a','{"role":"Y","cohort":"c1"}')`,
  );
  await assert.rejects(
    install(db, {
      beforeCommit() {
        throw Error("rollback");
      },
    }),
    /rollback/,
  );
  assert.equal(
    (await db.query(`SELECT to_regclass('c2t."MemberIdentity"') AS t`)).rows[0]
      .t,
    null,
  );
  await install(db);
  await install(db);
  assert.equal(
    (await db.query('SELECT "authIssuer" FROM "LoginSession"')).rows[0]
      .authIssuer,
    null,
  );
  assert.equal(
    (await db.query('SELECT assurance FROM "AdminSession"')).rows[0].assurance,
    null,
  );
  assert.equal(
    (await db.query('SELECT login FROM "StaffIdentity"')).rows[0].login,
    null,
  );
  // Exercise the documented least-privilege role on disposable clusters
  // where the test runner may create roles. Other environments need CREATEDB only.
  const role = "provision_" + randomUUID().replaceAll("-", "");
  const canGrant = (
    await db.query("SELECT rolsuper FROM pg_roles WHERE rolname=current_user")
  ).rows[0].rolsuper;
  if (canGrant) {
    const apiRole = "runtime_" + randomUUID().replaceAll("-", "");
    db.createdRoles = [];
    for (const name of [role, apiRole]) {
      await db.query("CREATE ROLE " + name + " NOLOGIN");
      db.createdRoles.push(name);
    }
    await db.query(
      readFileSync(
        new URL("../scripts/runtime-identity-grants.sql", import.meta.url),
        "utf8",
      ).replaceAll("c2t_runtime", apiRole),
    );
    await db.query("SET ROLE " + apiRole);
    assert(
      currentHistory(
        (
          await db.query(
            "SELECT name,digest FROM c2t.schema_history ORDER BY name",
          )
        ).rows,
      ),
    );
    await db.query('SELECT login, phone FROM c2t."MemberIdentity"');
    await db.query(
      'UPDATE c2t."StaffIdentity" SET "enrollUntil"=NULL WHERE false',
    );
    for (const table of ["LoginSession", "AdminSession"]) {
      await db.query(
        `SELECT "authIssuer","authSubject",assurance FROM c2t."${table}"`,
      );
      await db.query(
        `INSERT INTO c2t."${table}" ("authIssuer","authSubject",assurance) SELECT NULL,NULL,NULL::int WHERE false`,
      );
    }
    for (const forbidden of [
      'SELECT * FROM c2t."IdentityTrust"',
      'UPDATE c2t."StaffIdentity" SET login=NULL WHERE false',
      'DELETE FROM c2t."MemberIdentity" WHERE false',
      'INSERT INTO c2t."MemberIdentity" DEFAULT VALUES',
    ])
      await assert.rejects(db.query(forbidden), /permission denied/);
    await db.query("RESET ROLE");
    await db.query(
      readFileSync(
        new URL("../scripts/runtime-invitation-grants.sql", import.meta.url),
        "utf8",
      ).replaceAll("c2t_runtime", apiRole),
    );
    await db.query("SET ROLE " + apiRole);
    await db.query(
      'INSERT INTO c2t."MemberIdentity" (issuer,subject,"memberId",login) SELECT NULL,NULL,NULL,NULL WHERE false',
    );
    for (const forbidden of [
      'INSERT INTO c2t."MemberIdentity" (phone) SELECT NULL WHERE false',
      'UPDATE c2t."MemberIdentity" SET login=NULL WHERE false',
      'DELETE FROM c2t."MemberIdentity" WHERE false',
    ])
      await assert.rejects(db.query(forbidden), /permission denied/);
    await db.query("RESET ROLE");
    await db.query(
      readFileSync(
        new URL("../scripts/provision-grants.sql", import.meta.url),
        "utf8",
      ).replaceAll("c2t_provision", role),
    );
    await db.query("SET ROLE " + role);
    await assert.rejects(
      db.query('SELECT body FROM c2t."OfficeFact"'),
      /permission denied/,
    );
    await assert.rejects(
      db.query('SELECT "tokenHash" FROM c2t."AdminSession"'),
      /permission denied/,
    );
    await db.query("RESET ROLE");
  }
  const users = new Map();
  let creates = 0;
  const service = {
    async get(id) {
      return users.get(id);
    },
    async create(data) {
      creates++;
      assert(!users.has(data.id));
      users.set(data.id, data);
      return data;
    },
  };
  const task = (overrides) => ({
    action: "link",
    ticket: randomUUID(),
    ownerId: "m",
    scope: "member",
    subject: randomUUID(),
    login: "member@example.test",
    personal: true,
    create: true,
    ...overrides,
  });
  const link = task({ phone: "+66812345677" });
  const fileDir = mkdtempSync(join(tmpdir(), "c2t-identity-"));
  t.after(() => rmSync(fileDir, { force: true, recursive: true }));
  const file = join(fileDir, "test.json");
  writeFileSync(
    file,
    JSON.stringify({ projectRef, approverId: "root", entries: [link] }),
    {
      mode: 0o600,
    },
  );
  const url = new URL(process.env.C2T_TEST_POSTGRES_URL);
  url.pathname = "/" + db.database;
  const cli = spawnSync(
    process.execPath,
    ["scripts/provision-identities.mjs", "--manifest", file],
    {
      env: {
        PATH: process.env.PATH,
        C2T_PROVISION_URL: url.href,
        C2T_SUPABASE_URL: new URL(issuer).origin,
      },
      encoding: "utf8",
      timeout: 15000,
    },
  );
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout), {
    mode: "dry-run",
    rows: [{ row: 1, status: "ready" }],
  });
  const run = async (entries, apply = true, approverId = "root") => {
    if (canGrant) await db.query("SET ROLE " + role);
    try {
      const result = await provision(
        db,
        { projectRef, entries, approverId },
        { issuer, ...(apply ? { apply, provider: service } : {}) },
      );
      assert(!JSON.stringify(result).includes("@"));
      return result.map((row) => row.status);
    } finally {
      if (canGrant) await db.query("RESET ROLE");
    }
  };
  await assert.rejects(
    provision(
      db,
      {
        projectRef: "bbbbbbbbbbbbbbbbbbbb",
        approverId: "root",
        entries: [link],
      },
      { issuer, provider: service, apply: true },
    ),
    /project mismatch/,
  );
  assert.deepEqual(await run([link], false), ["ready"]);
  assert.deepEqual(await run([link], true, "a"), ["approver-inactive"]);
  assert.deepEqual(await run([link, task({ ownerId: "n" })]), [
    "ambiguous",
    "ambiguous",
  ]);
  for (const row of [
    task({ personal: false }),
    task({ login: "secretary@example.test" }),
    task({ login: "+66123456789" }),
  ])
    assert.deepEqual(await run([row]), ["invalid-or-nonpersonal"]);
  assert.deepEqual(await run([task({ ownerId: "p" })]), ["inactive"]);
  assert.deepEqual(await run([task({ phone: "+66812345678" })]), [
    "contact-conflict",
  ]);
  assert.equal(creates, 0);
  // External create succeeded, then the local audit insert failed. A retry
  // must reuse only this request's external identity and never duplicate it.
  await db.query(
    `ALTER TABLE "StaffAction" ADD CONSTRAINT fail_once CHECK(action<>'identity.link')`,
  );
  assert.deepEqual(await run([link]), ["failed-retry"]);
  assert.equal((await db.query('SELECT * FROM "MemberIdentity"')).rowCount, 0);
  await db.query(`ALTER TABLE "StaffAction" DROP CONSTRAINT fail_once`);
  assert.deepEqual(await run([link]), ["applied"]);
  assert.deepEqual(await run([link]), ["already-applied"]);
  assert.deepEqual(await run([{ ...link, ticket: randomUUID() }]), ["linked"]);
  const check = async (row) =>
    (
      await provision(
        db,
        { projectRef, approverId: "root", entries: [row] },
        { issuer, provider: service },
      )
    )[0].status;
  assert.equal(await check(link), "linked");
  assert.equal(creates, 1);
  assert.deepEqual(await run([task({ ownerId: "n" })]), ["conflict"]);
  assert.deepEqual(
    await run([
      task({
        ownerId: "n",
        subject: link.subject,
        login: "another@example.test",
      }),
    ]),
    ["conflict"],
  );
  assert.deepEqual(
    await run([
      task({ ownerId: "n", phone: link.phone, login: "another@example.test" }),
    ]),
    ["conflict"],
  );
  assert.equal(creates, 1);
  const foreign = task({ ownerId: "n", login: "foreign@example.test" });
  users.set(foreign.subject, { id: foreign.subject, email: foreign.login });
  assert.deepEqual(await run([foreign]), ["provider-conflict"]);
  assert.deepEqual(await run([{ ...link, ownerId: "n" }]), ["ticket-conflict"]);
  const revoke = {
    scope: "member",
    action: "revoke",
    ownerId: "m",
    ticket: randomUUID(),
  };
  const change = task({
    action: "replace",
    previousSubject: link.subject,
    login: "new@example.test",
    create: false,
  });
  assert.deepEqual(await run([{ ...change, create: true }]), [
    "invalid-or-nonpersonal",
  ]);
  assert.equal(creates, 1);
  users.set(change.subject, { id: change.subject, email: change.login });
  assert.deepEqual(await run([change]), ["provider-conflict"]);
  assert.equal(await check(link), "linked");
  assert.equal((await db.query('SELECT * FROM "LoginSession"')).rowCount, 1);
  users.get(change.subject).email_confirmed_at = new Date().toISOString();
  assert.deepEqual(await run([change]), ["applied"]);
  assert.equal(await check(link), "missing-mapping");
  assert.equal(await check(change), "linked");
  assert.equal((await db.query('SELECT * FROM "LoginSession"')).rowCount, 0);
  assert.equal(
    (await db.query(`SELECT contact FROM "Member" WHERE id='m'`)).rows[0]
      .contact,
    "secretary@example.test",
  );
  assert.equal(
    (
      await db.query(
        `SELECT count(*)::int AS n FROM "Enrollment" WHERE "memberId"='m'`,
      )
    ).rows[0].n,
    2,
  );
  assert.deepEqual(await run([link]), ["already-applied"]);
  assert.equal(
    (await db.query('SELECT subject FROM "MemberIdentity"')).rows[0].subject,
    change.subject,
  );
  const alt = task({ login: "backup@example.test" });
  const unlink = {
    ...revoke,
    action: "unlink",
    subject: change.subject,
    keepSubject: alt.subject,
  };
  assert.deepEqual(await run([unlink]), ["missing-alternative"]);
  assert.deepEqual(await run([alt]), ["applied"]);
  assert.deepEqual(await run([unlink]), ["provider-conflict"]);
  users.get(alt.subject).email_confirmed_at = new Date().toISOString();
  assert.deepEqual(await run([unlink]), ["applied"]);
  assert.equal(
    (await db.query('SELECT subject FROM "MemberIdentity"')).rows[0].subject,
    alt.subject,
  );
  assert.equal(
    (await db.query('SELECT count(*)::int AS n FROM "Member"')).rows[0].n,
    3,
  );
  const staff = task({
    scope: "admin",
    ownerId: "a",
    create: false,
    subject: alt.subject,
    login: alt.login,
  });
  // The two scopes require independent approvals and use independent mappings.
  assert.equal(
    (await db.query('SELECT * FROM "StaffIdentity" WHERE issuer=$1', [issuer]))
      .rowCount,
    0,
  );
  await db.query(
    'INSERT INTO "StaffIdentity"(issuer,subject,"administratorId") VALUES ($1,$2,$3)',
    [issuer, staff.subject, "a"],
  );
  assert.deepEqual(await run([staff], false), ["backfill"]);
  assert.deepEqual(await run([staff]), ["applied"]);
  const approve = {
    action: "allow-enroll",
    ticket: randomUUID(),
    ownerId: "a",
    scope: "admin",
    subject: staff.subject,
  };
  assert.deepEqual(await run([approve]), ["applied"]);
  assert.equal((await db.query('SELECT * FROM "AdminSession"')).rowCount, 0);
  const readUntil = async () =>
    (
      await db.query(
        `SELECT "enrollUntil" AT TIME ZONE 'UTC' AS "enrollUntil" FROM "StaffIdentity" WHERE issuer=$1`,
        [issuer],
      )
    ).rows[0].enrollUntil;
  assert((await readUntil()) > new Date());
  assert.deepEqual(
    await run([
      { ...revoke, scope: "admin", ownerId: "a", ticket: randomUUID() },
    ]),
    ["applied"],
  );
  assert.deepEqual(await run([approve]), ["already-applied"]);
  assert.equal(await readUntil(), null);
  const swapStaff = task({
    action: "replace",
    scope: "admin",
    ownerId: "a",
    previousSubject: staff.subject,
    subject: change.subject,
    login: change.login,
    create: false,
  });
  const destination = users.get(change.subject);
  for (const factor of [
    { factor_type: "totp", status: "unverified" },
    { factor_type: "phone", status: "verified" },
  ]) {
    destination.factors = [factor];
    assert.deepEqual(await run([swapStaff]), ["provider-conflict"]);
    assert.equal(await check(staff), "linked");
  }
  destination.factors = [{ factor_type: "totp", status: "verified" }];
  assert.deepEqual(await run([swapStaff]), ["applied"]);
  assert.equal(await check(swapStaff), "linked");
  assert.equal(await check(staff), "missing-mapping");
  assert.equal((await db.query('SELECT * FROM "StaffAction"')).rowCount, 8);
  assert.equal((await db.query('SELECT * FROM "MemberIdentity"')).rowCount, 1);
});
