import "reflect-metadata";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { STATUS_CODES } from "node:http";
import { Database } from "./database/database.module.js";
import { EnrollmentChanged } from "./access/session.guard.js";
import { AppModule } from "./app.module.js";

const errors: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "MEMBERSHIP_REQUIRED",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "RATE_LIMITED",
  422: "VALIDATION_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

@Catch(HttpException)
class ProblemFilter implements ExceptionFilter {
  constructor(private readonly db: Database) {}
  async catch(error: HttpException, host: ArgumentsHost) {
    const status = error.getStatus();
    const req = host
      .switchToHttp()
      .getRequest<Request & { administratorId?: string }>();
    const problem = error.getResponse();
    const duplicate =
      status === 409 &&
      typeof problem === "object" &&
      "code" in problem &&
      problem.code === "DEAL_EXISTS" &&
      "reference" in problem &&
      typeof problem.reference === "string"
        ? problem.reference
        : undefined;
    const denied = status === 403 && req.administratorId;
    if (denied) {
      // Use only the static route template. IDs, request bodies and cookies stay out of the log.
      const template =
        typeof req.route?.path === "string" ? req.route.path : "admin";
      await this.db.staffAction
        .create({
          data: {
            administratorId: denied,
            cohortId: "system",
            action: "staff.denied",
            entityId: "system",
            reason: req.method + " " + template,
          },
        })
        .catch(() => console.error("Could not audit denied staff access"));
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .type("application/problem+json")
      .json({
        type: "about:blank",
        title: STATUS_CODES[status] ?? "Error",
        status,
        code:
          error instanceof EnrollmentChanged
            ? "ENROLLMENT_CHANGED"
            : denied
              ? "STAFF_FORBIDDEN"
              : error.message === "OTP_EMAIL_REQUIRED"
                ? "OTP_EMAIL_REQUIRED"
                : duplicate
                  ? "DEAL_EXISTS"
                  : (errors[status] ?? "HTTP_ERROR"),
        ...(duplicate ? { detail: duplicate } : {}),
      });
  }
}

export function publicOrigin() {
  const configured = process.env.C2T_PUBLIC_ORIGIN;
  if (!configured && process.env.NODE_ENV !== "production") return;
  if (
    !configured ||
    !configured.startsWith("https://") ||
    new URL(configured).origin !== configured
  )
    throw new Error("C2T_PUBLIC_ORIGIN must be the exact HTTPS origin");
  return configured;
}
export async function createApp() {
  const allowedOrigin = publicOrigin();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["warn", "error"],
  });
  return configureApp(app, allowedOrigin);
}

export function configureApp(
  app: NestExpressApplication,
  allowedOrigin = publicOrigin(),
) {
  app.useBodyParser("json", { limit: "256kb" });
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.get("origin");
    if (
      process.env.C2T_OTP_DELIVERY === "local" &&
      !["localhost", "127.0.0.1"].includes(req.hostname)
    )
      return res.status(403).end();
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (req.get("sec-fetch-site") === "cross-site" ||
        (origin && origin !== (allowedOrigin ?? "http://" + req.get("host"))))
    ) {
      return res.status(403).end();
    }
    next();
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new ProblemFilter(app.get(Database)));
  return app;
}
