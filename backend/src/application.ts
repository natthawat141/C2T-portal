import "reflect-metadata";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { STATUS_CODES } from "node:http";
import { AppModule } from "./app.module.js";

const errors: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "MEMBERSHIP_REQUIRED",
  404: "NOT_FOUND",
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
  const app = await NestFactory.create(AppModule, {
    logger: ["warn", "error"],
  });
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
