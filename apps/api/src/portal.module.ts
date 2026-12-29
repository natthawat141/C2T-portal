import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PortalLogin } from "./admin/office/portal-login.js";
import { LoginController } from "./admin/office/login.controller.js";
import { loginConfig } from "./access/login-config.js";
import {
  IDENTITY_PROVIDER,
  type IdentityProvider,
} from "./access/identity-provider.js";
import { SupabaseProvider } from "./access/supabase-provider.js";
import { OtpService } from "./access/otp.service.js";
import { DatabaseModule, Database } from "./database/database.module.js";
import { MaterialController } from "./admin/office/material.controller.js";
import { InvitationsController } from "./admin/office/invitations.controller.js";
import { MemberProfileController } from "./admin/office/member-profile.controller.js";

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
  controllers: [
    MaterialController,
    InvitationsController,
    MemberProfileController,
    OfficeController,
    LoginController,
    Health,
  ],
  providers: [
    OfficeScheduler,
    {
      provide: IDENTITY_PROVIDER,
      useFactory: () => {
        const config = loginConfig();
        return config ? new SupabaseProvider(config.url, config.key) : null;
      },
    },
    {
      provide: OtpService,
      inject: [Database],
      useFactory: (db: Database) => (loginConfig() ? null : new OtpService(db)),
    },
    {
      provide: PortalLogin,
      inject: [Database, IDENTITY_PROVIDER],
      useFactory: (db: Database, provider: IdentityProvider) => {
        const config = loginConfig();
        return config ? new PortalLogin(db, provider, config) : null;
      },
    },
  ],
})
export class PortalModule {}
