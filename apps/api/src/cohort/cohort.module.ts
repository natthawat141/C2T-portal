import {
  Controller,
  Get,
  Post,
  HttpCode,
  Param,
  Module,
  NotFoundException,
} from "@nestjs/common";
import {
  CurrentAccess,
  EnrollmentChanged,
  type Access,
} from "../access/session.guard.js";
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
    return this.db.$transaction(async (tx) => {
      const target = await tx.enrollment.findFirst({
        where: { cohortId, memberId: access.memberId, status: "approved" },
      });
      if (!target) throw new NotFoundException();
      const changed = await tx.loginSession.updateMany({
        where: {
          tokenHash: access.tokenHash,
          enrollmentId: access.enrollmentId,
          expiresAt: { gt: new Date() },
          enrollment: { status: "approved", memberId: access.memberId },
        },
        data: { enrollmentId: target.id },
      });
      if (!changed.count) throw new EnrollmentChanged();
      return statusOf(await registration(tx, target.id));
    });
  }
}
@Module({ imports: [DatabaseModule], controllers: [CohortController] })
export class CohortModule {}
