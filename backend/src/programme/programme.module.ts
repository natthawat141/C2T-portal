import {
  Controller,
  Get,
  Module,
  NotFoundException,
  Param,
} from "@nestjs/common";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";

import { ReflectionController, RoundsController } from "./rounds.controller.js";
function fields({ enrollmentId }: Access) {
  return {
    round: {
      select: {
        eligibleIds: true,
        state: true,
        closesAt: true,
        replies: { where: { enrollmentId }, select: { status: true } },
      },
    },

    id: true,
    title: true,
    description: true,
    venue: true,
    startsAt: true,
    endsAt: true,
  } as const;
}
function describe<
  T extends {
    endsAt: Date;
    round: {
      eligibleIds: string | null;
      state: string;
      closesAt: Date;
      replies: { status: string }[];
    } | null;
  },
>({ round, ...session }: T, enrollmentId: string) {
  const now = new Date();
  const mine = round?.replies[0];
  const visible =
    round?.eligibleIds &&
    (JSON.parse(round.eligibleIds) as string[]).includes(enrollmentId) &&
    session.endsAt <= now &&
    (mine?.status === "submitted" ||
      (round.state === "open" && round.closesAt > now));
  return {
    ...session,
    documentIds: [],
    ...(visible
      ? {
          reflectionClosesAt: round.closesAt,
          reflectionStatus: mine?.status ?? "pending",
        }
      : {}),
  };
}

function visibleTo({ cohortId }: Access) {
  return { cohortId, publishedAt: { lte: new Date() } };
}

@Controller("programme/sessions")
class ProgrammeController {
  constructor(private readonly db: Database) {}

  @Get()
  async list(@CurrentAccess() access: Access) {
    const rows = await this.db.programmeSession.findMany({
      where: visibleTo(access),
      select: fields(access),
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => describe(row, access.enrollmentId));
  }

  @Get(":sessionId")
  async detail(
    @CurrentAccess() access: Access,
    @Param("sessionId") id: string,
  ) {
    const session = await this.db.programmeSession.findFirst({
      where: { id, ...visibleTo(access) },
      select: fields(access),
    });
    if (!session) throw new NotFoundException();
    const result = await this.db.classMark.findUnique({
      where: {
        enrollmentId_sessionId: {
          enrollmentId: access.enrollmentId,
          sessionId: id,
        },
      },
      select: { published: true, points: true },
    });
    return {
      ...describe(session, access.enrollmentId),
      ...(result?.published && session.endsAt <= new Date()
        ? { points: result.points }
        : {}),
    };
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [ProgrammeController, ReflectionController, RoundsController],
})
export class ProgrammeModule {}
