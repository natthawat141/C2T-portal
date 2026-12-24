import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from "@nestjs/common";
import { OtpService } from "./access/otp.service.js";
import { DatabaseModule, Database } from "./database/database.module.js";
import {
  OfficeController,
  scheduled,
} from "./admin/office/office.controller.js";

@Controller("health")
class Health {
  constructor(private readonly db: Database) {}
  @Get()
  async health() {
    try {
      await this.db.cohort.count();
      return { status: "ok" };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}

// Only the workspace API owns programme, care, deals and grades in this build.
// The SQLite controllers, sample account switcher and seed launcher stay isolated.
@Module({
  imports: [DatabaseModule],
  controllers: [OfficeController, Health],
  providers: [OtpService],
})
export class PortalModule {
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly db: Database) {}
  onModuleInit() {
    let busy = false;
    this.timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        for (const { id } of await this.db.cohort.findMany({
          select: { id: true },
        }))
          await this.db.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(342781011)`;
            await scheduled(tx, id);
          });
      } catch {
        console.warn("C2T scheduled work deferred");
      } finally {
        busy = false;
      }
    }, 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
}
