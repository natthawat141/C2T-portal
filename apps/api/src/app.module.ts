import {
  MemberQrController,
  StaffQrController,
} from "./member/qr.controller.js";
import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from "@nestjs/common";
import { AccessModule } from "./access/access.module.js";
import { AdminModule } from "./admin/admin.module.js";
import { CohortModule } from "./cohort/cohort.module.js";
import { MemberModule } from "./member/member.module.js";
import { APP_GUARD } from "@nestjs/core";
import { Public, SessionGuard } from "./access/session.guard.js";
import { Database, DatabaseModule } from "./database/database.module.js";
import { ProgrammeModule } from "./programme/programme.module.js";
import { SupportModule } from "./support/support.module.js";

@Controller("health")
class HealthController {
  constructor(private readonly db: Database) {}

  @Public(true)
  @Get()
  async check() {
    try {
      await this.db.cohort.findFirst({ select: { id: true } });
      return { status: "ok" };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}

@Module({
  imports: [
    DatabaseModule,
    AccessModule,
    AdminModule,
    CohortModule,
    MemberModule,
    ProgrammeModule,
    SupportModule,
  ],
  controllers: [HealthController, MemberQrController, StaffQrController],
  providers: [{ provide: APP_GUARD, useClass: SessionGuard }],
})
export class AppModule {}
