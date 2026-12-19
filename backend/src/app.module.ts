import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from "@nestjs/common";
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
  imports: [DatabaseModule, ProgrammeModule, SupportModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: SessionGuard }],
})
export class AppModule {}
