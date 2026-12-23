import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
} from "@nestjs/common";
import { StaffId, StaffNeeds, SessionScope } from "../access/session.guard.js";
import { Database } from "../database/database.module.js";
import { current } from "./policy.js";
import { progress } from "../tour-progress.js";

@SessionScope("admin")
@Controller("admin/guide")
export class StaffTourController {
  constructor(private readonly db: Database) {}
  private handle(actor: string, cohort: string, body?: unknown) {
    return this.db.$transaction(async (tx) => {
      const grants = (await current(tx, actor)).filter(
        (g) => g.cohortId === cohort || (!g.cohortId && cohort === "global"),
      );
      if (!grants.length) throw new ForbiddenException();
      const role = Array.from(new Set(grants.map((g) => g.role)))
        .sort()
        .join("-");
      return progress(tx, { surface: "admin", cohort, actor, role }, body);
    });
  }
  @StaffNeeds("self")
  @Get(":cohort")
  read(@StaffId() id: string, @Param("cohort") cohort: string) {
    return this.handle(id, cohort);
  }
  @StaffNeeds("self")
  @Post(":cohort")
  save(
    @StaffId() id: string,
    @Param("cohort") cohort: string,
    @Body() body: unknown,
  ) {
    return this.handle(id, cohort, body ?? null);
  }
}
