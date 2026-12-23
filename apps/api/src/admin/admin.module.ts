import { StaffTourController } from "./tour.controller.js";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { AdminCareController } from "./cohorts/care.controller.js";
import { AdminController } from "./cohorts/admin.controller.js";
import { ClassroomController } from "./classroom/classroom.controller.js";
import { OperationsController } from "./cohorts/operations.controller.js";
import { TeamResultController } from "./scores/team-result.controller.js";
import { GrantsController } from "./grants.controller.js";
import {
  MemberAppealsController,
  StaffAppealsController,
} from "./scores/appeals.controller.js";
import { ReviewsController } from "./cohorts/reviews.controller.js";

@Module({
  imports: [DatabaseModule],
  controllers: [
    StaffTourController,
    AdminController,
    AdminCareController,
    MemberAppealsController,
    StaffAppealsController,
    OperationsController,
    TeamResultController,
    ClassroomController,
    GrantsController,
    ReviewsController,
  ],
})
export class AdminModule {}
