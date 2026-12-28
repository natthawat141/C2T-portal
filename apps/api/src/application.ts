import { loginConfig } from "./access/login-config.js";
import { resolve } from "node:path";
import { static as serve } from "express";
import { portalDb } from "./database/postgres.js";
import { PortalModule } from "./portal.module.js";
import "reflect-metadata";
import { validateStorage } from "./storage/objects.js";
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
  if (process.env.NODE_ENV === "production" && !portalDb())
    throw Error("PostgreSQL is required in production");
  loginConfig();
  validateStorage();
  const app = await NestFactory.create<NestExpressApplication>(
    portalDb() ? PortalModule : (await import("./app.module.js")).AppModule,
    {
      logger: ["warn", "error"],
    },
  );
  return configureApp(app, allowedOrigin);
}

export function configureApp(
  app: NestExpressApplication,
  allowedOrigin = publicOrigin(),
) {
  if (process.env.C2T_AUTH_PROVIDER && allowedOrigin) {
    // The trusted local reverse proxy overwrites client-supplied X-Forwarded-For.
    if (process.env.C2T_TRUST_LOOPBACK_PROXY === "1")
      app.set("trust proxy", "loopback");
    app.use(
      "/api/v1/office",
      (req: Request, res: Response, next: NextFunction) => {
        if (
          !["GET", "HEAD"].includes(req.method) &&
          req.get("origin") !== allowedOrigin
        )
          return res.status(403).end();
        next();
      },
    );
  }
  app.useBodyParser("json", { limit: portalDb() ? "3mb" : "256kb" });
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
  const web = process.env.C2T_WEB_ROOT;
  if (portalDb() && web) {
    const root = resolve(web);
    app.use(
      "/admin",
      serve(resolve(root, "admin"), { index: "office.html", redirect: false }),
    );
    app.use(serve(resolve(root, "member"), { index: "index.html" }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        req.method !== "GET" ||
        req.path.startsWith("/api") ||
        !req.accepts("html") ||
        req.path.includes(".")
      )
        return next();
      return res.sendFile(
        /^\/admin(\/|$)/.test(req.path)
          ? "admin/office.html"
          : "member/index.html",
        { root },
      );
    });
  }
  app.setGlobalPrefix("api/v1");
  if (!portalDb()) app.useGlobalFilters(new ProblemFilter(app.get(Database)));
  return app;
}
