import "reflect-metadata";
import { validateStorage } from "./storage/objects.js";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import { resolve } from "node:path";
import { lstatSync, realpathSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Database, DatabaseModule } from "./database/database.module.js";
import { databaseUrl } from "./database/config.js";
import { MaterialController } from "./admin/office/material.controller.js";
import { InvitationsController } from "./admin/office/invitations.controller.js";
import { MemberProfileController } from "./admin/office/member-profile.controller.js";
import { OtpService } from "./access/otp.service.js";
import { OfficeController } from "./admin/office/office.controller.js";
import { OfficeScheduler } from "./admin/office/scheduler.js";
import { installExtension } from "./admin/office/facts.js";
import { seedReview } from "./admin/office/review.seed.js";

@Module({
  imports: [DatabaseModule],
  controllers: [
    MaterialController,
    InvitationsController,
    MemberProfileController,
    OfficeController,
  ],
  providers: [OfficeScheduler, OtpService],
})
class OfficeReviewModule {}
async function run() {
  const qa = process.env.C2T_OFFICE_TEST === "disposable";
  const port = qa ? 3918 : 3917;
  const allowed = [
    "127.0.0.1:" + port,
    "127.0.0.1:" + (qa ? 8918 : 8917),
    "127.0.0.1:" + (qa ? 8920 : 8919),
  ];
  const path = resolve(".local/office-review.db");
  if (
    process.env.C2T_POSTGRES_URL ||
    process.env.C2T_OFFICE_REVIEW !== "local-only" ||
    process.env.NODE_ENV !== "development" ||
    databaseUrl() !== "file:" + path ||
    realpathSync(path) !== path ||
    !lstatSync(path).isFile()
  )
    throw new Error(
      "Run the isolated office review launcher from apps/api. No other DB is allowed.",
    );
  // Only the loopback API reads the one key. Never load a parent env into Vite or tests.
  if (
    !qa &&
    !process.env.OPENROUTER_API_KEY &&
    !process.env.open_router_api_key
  ) {
    const file = resolve("../../../.env.local");
    if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
      const env = parseEnv(readFileSync(file, "utf8"));
      const key = env.open_router_api_key || env.OPENROUTER_API_KEY;
      if (key?.trim()) process.env.OPENROUTER_API_KEY = key.trim();
    }
  }
  validateStorage();
  const app = await NestFactory.create<NestExpressApplication>(
    OfficeReviewModule,
    { logger: ["error", "warn"] },
  );
  app.useBodyParser("json", { limit: "3mb" });
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    const host = req.get("host");
    if (
      !allowed.includes(host ?? "") ||
      req.get("sec-fetch-site") === "cross-site"
    )
      return res.status(403).end();
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (req.get("origin") !== "http://" + host ||
        (!req.is("application/json") &&
          !(
            req.method === "POST" &&
            /^\/api\/v1\/office\/cohorts\/[^/]+\/(?:materials|media\/(?:chat|avatar|review))$/.test(
              req.path,
            ) &&
            req.is("application/octet-stream")
          )))
    )
      return res.status(403).end();
    next();
  });
  app.setGlobalPrefix("api/v1");
  const db = app.get(Database);
  await installExtension(db);
  await seedReview(db);
  await app.listen(port, "127.0.0.1");
  app.enableShutdownHooks();
  console.log(
    "C2T Office API · local review on 127.0.0.1:" + port + "/api/v1/office",
  );
}
void run();
