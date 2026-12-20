import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { databaseUrl } from "../src/database/config.js";
import { Database } from "../src/database/database.module.js";
import { sessionHash } from "../src/access/session.guard.js";

if (
  (process.env.NODE_ENV ?? "development") !== "development" ||
  databaseUrl() !== "file:" + resolve(".local/c2t.db")
) {
  throw new Error("The demo is limited to the default development database.");
}
const db = new Database();
const token = randomBytes(32).toString("base64url");
const tokenHash = sessionHash(token);
const port = Number(process.env.PORT ?? 3781);
try {
  const enrollment = await db.enrollment.findUniqueOrThrow({
    where: {
      memberId_cohortId: { memberId: "demo-member", cohortId: "demo-cohort" },
    },
  });
  await db.loginSession.create({
    data: {
      enrollmentId: enrollment.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    },
  });

  await call("programme/sessions");
  if (process.argv.includes("--create-request")) {
    await call("support/requests", {
      category: "programme",
      subject: "Demo question",
      description: "ห้องเรียนอยู่ชั้นไหนครับ",
    });
  }
  await call("support/requests");
} finally {
  await db.loginSession.deleteMany({ where: { tokenHash } });
  await db.$disconnect();
}

async function call(path: string, request?: Record<string, string>) {
  const method = request ? "POST" : "GET";
  const response = await fetch("http://127.0.0.1:" + port + "/api/v1/" + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: {
      cookie: "cuw-session=" + token,
      "content-type": "application/json",
    },
    body: request ? JSON.stringify(request) : undefined,
  });
  if (!response.ok) throw new Error(path + " returned " + response.status);
  console.log(method, path, response.status, await response.json());
}
