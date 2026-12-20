import {
  Controller,
  Get,
  Module,
  NotFoundException,
  Param,
} from "@nestjs/common";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";

const fields = {
  id: true,
  title: true,
  description: true,
  venue: true,
  startsAt: true,
  endsAt: true,
} as const;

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
      select: fields,
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => ({ ...row, documentIds: [] }));
  }

  @Get(":sessionId")
  async detail(
    @CurrentAccess() access: Access,
    @Param("sessionId") id: string,
  ) {
    const session = await this.db.programmeSession.findFirst({
      where: { id, ...visibleTo(access) },
      select: fields,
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
      ...session,
      documentIds: [],
      ...(result?.published ? { points: result.points } : {}),
    };
  }
}

@Module({ imports: [DatabaseModule], controllers: [ProgrammeController] })
export class ProgrammeModule {}
