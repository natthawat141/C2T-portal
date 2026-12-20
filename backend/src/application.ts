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
  catch(error: HttpException, host: ArgumentsHost) {
    const status = error.getStatus();
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .type("application/problem+json")
      .json({
        type: "about:blank",
        title: STATUS_CODES[status] ?? "Error",
        status,
        code: errors[status] ?? "HTTP_ERROR",
      });
  }
}

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["warn", "error"],
  });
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
        (origin && origin !== "http://" + req.get("host")))
    ) {
      return res.status(403).end();
    }
    next();
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
