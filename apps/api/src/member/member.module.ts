import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { OnboardingController } from "./onboarding.controller.js";
import { MemberController } from "./community.controller.js";

@Module({
  imports: [DatabaseModule],
  controllers: [OnboardingController, MemberController],
})
export class MemberModule {}
