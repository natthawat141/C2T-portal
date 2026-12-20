import {
  Controller,
  Get,
  Post,
  HttpCode,
  Param,
  Module,
  NotFoundException,
} from "@nestjs/common";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";
import { registration, statusOf } from "../member/profile.js";

@Controller("cohorts")
class CohortController {
  constructor(private readonly db: Database) {}
  @Get()
  async list(@CurrentAccess() access: Access) {
    const rows = await this.db.enrollment.findMany({
      where: { memberId: access.memberId, status: "approved" },
      select: { cohort: { select: { id: true, label: true, number: true } } },
      orderBy: { cohort: { number: "desc" } },
    });
    return rows.map(({ cohort }) => ({
      ...cohort,
      current: cohort.id === access.cohortId,
    }));
  }
  @Post(":cohortId/select")
  @HttpCode(200)
  async select(
    @CurrentAccess() access: Access,
    @Param("cohortId") cohortId: string,
  ) {
    const target = await this.db.enrollment.findFirst({
      where: { cohortId, memberId: access.memberId, status: "approved" },
    });
    if (!target) throw new NotFoundException();
    await this.db.loginSession.update({
      where: { tokenHash: access.tokenHash },
      data: { enrollmentId: target.id },
    });
    return statusOf(await registration(this.db, target.id));
  }
}
@Module({ imports: [DatabaseModule], controllers: [CohortController] })
export class CohortModule {}
