// Exercise the generated PostgreSQL client in an ephemeral cluster. No TCP,
// no external database. --web also runs the built apps on loopback HTTP.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const api = join(root, "apps/api");
const base = join(api, ".local/pg-prisma");
const schema = join(api, "prisma/postgres/schema.prisma");
const sql = ["0001_baseline", "0006_portal_identity"]
  .map((name) =>
    readFileSync(
      join(api, "prisma/postgres/migrations", name, "migration.sql"),
      "utf8",
    ),
  )
  .join("\n");
const load = createRequire(join(base, "check.cjs"));
const { PrismaPg } = load("@prisma/adapter-pg");
const { Client } = load("pg");
assert.equal(process.platform, "darwin");
assert.equal(process.arch, "arm64");
const native = join(
  base,
  "node_modules/@embedded-postgres/darwin-arm64/native/bin",
);
const env = {
  HOME: base,
  PATH: process.env.PATH,
  LANG: "C",
  TZ: "UTC",
  PRISMA_HIDE_UPDATE_MESSAGE: "1",
};
const cluster = mkdtempSync(join(base, "exercise-"));
const socket = mkdtempSync("/tmp/c2t-pg-");
const data = join(cluster, "db");
const run = (bin, args) =>
  execFileSync(bin, args, { cwd: cluster, env, encoding: "utf8" });
const pg = (...args) =>
  run(join(native, "pg_ctl"), ["-D", data, "-w", "-t", "25", ...args]);
let started = false;
try {
  const config = join(cluster, "exercise.config.ts");
  writeFileSync(
    config,
    'export default {datasource:{url:"postgresql://127.0.0.1:1/offline"}};',
  );
  run(process.execPath, [
    join(root, "node_modules/prisma/build/index.js"),
    "generate",
    "--config",
    config,
    "--schema",
    schema,
  ]);
  run(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "--ignoreConfig",
    "--module",
    "NodeNext",
    "--target",
    "ES2022",
    "--skipLibCheck",
    "--outDir",
    join(cluster, "client"),
    join(api, ".local/generated-postgres/client.ts"),
  ]);
  const { PrismaClient } = await import(
    pathToFileURL(join(cluster, "client/client.js")).href
  );
  run(join(native, "initdb"), [
    "-D",
    data,
    "--username=c2t_exercise",
    "--auth-local=trust",
    "--auth-host=reject",
    "--locale=C",
    "--encoding=UTF8",
    "--no-sync",
  ]);
  pg(
    "-o",
    `-c listen_addresses='' -k ${socket} -c unix_socket_permissions=0700 -c timezone=UTC`,
    "-l",
    join(cluster, "pg.log"),
    "start",
  );
  started = true;
  const connection = {
    host: socket,
    port: 5432,
    database: "postgres",
    user: "c2t_exercise",
    ssl: false,
    connectionTimeoutMillis: 5000,
  };
  const bootstrap = new Client(connection);
  try {
    await bootstrap.connect();
    const checks = await bootstrap.query(
      "SELECT current_setting('server_version') AS version, current_setting('listen_addresses') AS interfaces, current_setting('data_directory') AS dir",
    );
    assert.equal(checks.rows[0].interfaces, "");
    assert.equal(checks.rows[0].dir, data);
    await bootstrap.query(sql);
    await bootstrap.query(`
      CREATE ROLE c2t_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
      GRANT USAGE ON SCHEMA public TO c2t_runtime;
      GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO c2t_runtime;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO c2t_runtime;
      GRANT DELETE ON "OtpChallenge", "LoginSession", "AdminSession" TO c2t_runtime;
    `);
    console.log(
      "PostgreSQL",
      checks.rows[0].version,
      "baseline and identity projection loaded on private socket",
    );
  } finally {
    await bootstrap.end();
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ ...connection, user: "c2t_runtime" }),
  });
  try {
    await prisma.$connect();
    const [actor] =
      await prisma.$queryRaw`SELECT current_user::text AS name, current_setting('is_superuser') AS superuser`;
    assert.equal(actor.name, "c2t_runtime");
    assert.equal(actor.superuser, "off");
    console.log("Verified Prisma connection as non-superuser");
    await exercise(prisma);
    if (process.argv.includes("--web")) {
      const { checkBuilt } = await import("../tests/check-built-connected.mjs");
      await checkBuilt(prisma);
      assert.equal(
        await prisma.supportRequest.count({
          where: { enrollment: { cohort: { number: 1 } } },
        }),
        3,
      );
      console.log(
        "Nest HTTP, member and RM bundles verified against PostgreSQL",
      );
    }
  } finally {
    await prisma.$disconnect();
  }
} finally {
  if (started || existsSync(join(data, "postmaster.pid")))
    pg("-m", "fast", "stop");
  rmSync(cluster, { recursive: true, force: true });
  rmSync(socket, { recursive: true, force: true });
}

async function exercise(prisma) {
  const member = await prisma.member.create({
    data: { displayName: "Test member" },
  });
  const [course, other] = await prisma.$transaction(
    ["A", "B"].map((label) => prisma.cohort.create({ data: { label } })),
  );
  const first = await prisma.enrollment.create({
    data: {
      memberId: member.id,
      cohortId: course.id,
      status: "approved",
      studentNumber: 1,
    },
  });
  await prisma.enrollment.create({
    data: {
      memberId: member.id,
      cohortId: other.id,
      status: "approved",
      studentNumber: 1,
    },
  });
  const found = await prisma.member.findUniqueOrThrow({
    where: { id: member.id },
    include: { enrollments: true },
  });
  assert.equal(found.enrollments.length, 2);
  await assert.rejects(
    prisma.enrollment.create({
      data: { memberId: member.id, cohortId: course.id },
    }),
    (error) => error.code === "P2002",
  );
  const enrollmentId = first.id;
  const staff = await prisma.administrator.create({
    data: { contact: "rm@example.invalid" },
  });
  const rm = await prisma.staffGrant.create({
    data: {
      administratorId: staff.id,
      role: "R",
      cohortId: course.id,
      state: "active",
      reason: "test",
    },
  });
  const thread = await prisma.$transaction(async (tx) => {
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: { rmGrantId: rm.id },
    });
    const msg = await tx.careMessage.create({
      data: {
        enrollmentId,
        author: "member",
        authorName: "M",
        clientMessageId: "member-1",
        text: "Please contact me",
      },
    });
    return tx.careMessage.create({
      data: {
        enrollmentId,
        author: "staff",
        authorName: "RM",
        authorGrantId: rm.id,
        text: "Tomorrow",
        replyToId: msg.id,
        commitment: {
          create: {
            subject: "Call",
            promisedBy: rm.id,
            dueAt: new Date("2027-01-02T09:00:00Z"),
          },
        },
      },
    });
  });
  const reply = await prisma.careMessage.findUniqueOrThrow({
    where: { id: thread.id },
    include: { replyTo: true, commitment: true },
  });
  assert.equal(reply.replyTo.clientMessageId, "member-1");
  assert.equal(
    reply.commitment.dueAt.toISOString(),
    "2027-01-02T09:00:00.000Z",
  );
  const ticket = await prisma.supportRequest.create({
    data: {
      category: "account",
      reference: "TEST-1",
      enrollmentId,
      ownerGrantId: rm.id,
      subject: "Login",
      description: "Need help",
      messages: { create: { author: "member", text: "Test request" } },
    },
    include: { messages: true },
  });
  assert.equal(ticket.messages.length, 1);
  assert.equal(
    await prisma.supportRequest.count({
      where: { enrollment: { cohortId: other.id } },
    }),
    0,
  );
  console.log(
    "Member across two cohorts, RM reply and commitment, scoped ticket passed",
  );
  const row = await prisma.businessDeal.create({
    data: {
      enrollmentId,
      topic: "Test referral",
      brief: { create: { budget: 5500000000n, currency: "CNY" } },
    },
  });
  const attempts = await Promise.all(
    ["first", "second"].map((ownerId) =>
      prisma.businessDeal.updateMany({
        where: { id: row.id, version: row.version, ownerId: null },
        data: { ownerId, version: { increment: 1 } },
      }),
    ),
  );
  assert.equal(attempts[0].count + attempts[1].count, 1);
  const deal = await prisma.businessDeal.findUniqueOrThrow({
    where: { id: row.id },
    include: { brief: true },
  });
  assert.equal(deal.stage, "new");
  assert.equal(deal.brief.budget, 5500000000n);
  const fail = new Error("rehearse rollback");
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      await tx.businessDeal.update({
        where: { id: row.id, version: deal.version },
        data: { stage: "contacted", version: { increment: 1 } },
      });
      await tx.dealActivity.create({
        data: {
          dealId: row.id,
          revision: deal.version + 1,
          actorId: deal.ownerId,
          stage: "contacted",
          kind: "deal.contacted",
        },
      });
      assert.equal(
        await tx.dealActivity.count({ where: { dealId: row.id } }),
        1,
      );
      throw fail;
    }),
    (error) => error === fail,
  );
  const restored = await prisma.businessDeal.findUniqueOrThrow({
    where: { id: row.id },
    include: { activities: true },
  });
  assert.equal(restored.stage, "new");
  assert.equal(restored.version, deal.version);
  assert.equal(restored.activities.length, 0);
  const ref = { scope: course.id, kind: "case", item: ticket.id };
  await prisma.officeFact.create({
    data: { ...ref, body: { state: "opened" } },
  });
  const fact = await prisma.officeFact.findUniqueOrThrow({
    where: { scope_kind_item: ref },
  });
  assert.equal(fact.body.state, "opened");
  console.log(
    "Concurrent deal claim, budget bigint, transaction rollback and Office JSONB passed",
  );
}
