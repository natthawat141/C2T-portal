import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from "@nestjs/common";
import { OtpService } from "./access/otp.service.js";
import { DatabaseModule, Database } from "./database/database.module.js";
import { MaterialController } from "./admin/office/material.controller.js";
import { OfficeController } from "./admin/office/office.controller.js";
import { OfficeScheduler } from "./admin/office/scheduler.js";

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
  controllers: [MaterialController, OfficeController, Health],
  providers: [OtpService, OfficeScheduler],
})
export class PortalModule {}
