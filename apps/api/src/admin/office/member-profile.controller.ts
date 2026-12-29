import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  Res,
  NotFoundException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Database } from "../../database/database.module.js";
import { avatarOf, avatarUrl, storeAvatar } from "../../member/avatar.js";
import {
  profileOf,
  profileSchema,
  registration,
} from "../../member/profile.js";
import { getObject, isObjectKey } from "../../storage/objects.js";
import { parse } from "../../validation.js";
import type { Tx } from "../policy.js";
import { allow, chooseScope, resolveIdentity, workSession } from "./access.js";
import { check, Facts, fresh, lockOfficeWrites } from "./facts.js";
import { token } from "./office-session.js";
import { reviewEnabled } from "./staff-auth.js";

const officePath = "/api/v1/office/member-avatar/";
const storedPath = "/api/v1/community/avatar/";

async function owner(tx: Tx, req: Request, cohort: string, grant: string) {
  const identity = await resolveIdentity(tx, token(req));
  check(identity.enrollment);
  const session = await workSession(
    tx,
    await Facts.load(tx, "system"),
    identity,
  );
  const actor = chooseScope(session, cohort, grant);
  allow(actor, "member.profile");
  return registration(tx, actor.id);
}

async function present(row: Awaited<ReturnType<typeof registration>>) {
  const profile = profileOf(row);
  profile.displayName = row.member.displayName;
  if (profile.avatarUrl?.startsWith(storedPath)) {
    // Review cookies are separate per tab. An <img> can't send the extra header.
    if (reviewEnabled()) {
      const digest = profile.avatarUrl.split("/").at(-1)!;
      const key = "object:v1:" + digest;
      if (
        !isObjectKey(key) ||
        profile.avatarUrl !== avatarUrl(row.memberId, digest)
      )
        throw new NotFoundException();
      const bytes = await getObject(key);
      profile.avatarUrl = "data:image/jpeg;base64," + bytes.toString("base64");
    } else
      profile.avatarUrl = profile.avatarUrl.replace(storedPath, officePath);
  }
  return profile;
}

@Controller("office")
export class MemberProfileController {
  constructor(private readonly db: Database) {}
  @Get("cohorts/:cohort/member-profile")
  async get(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
  ) {
    return present(await owner(this.db, req, cohort, grant));
  }
  @Post("cohorts/:cohort/member-profile")
  async update(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Body() body: unknown,
  ) {
    const before = await owner(this.db, req, cohort, grant);
    if (
      body &&
      typeof body === "object" &&
      "avatarUrl" in body &&
      typeof body.avatarUrl === "string" &&
      body.avatarUrl.startsWith(officePath)
    )
      body = {
        ...body,
        avatarUrl: body.avatarUrl.replace(officePath, storedPath),
      };
    const patch = parse(profileSchema, body);
    // Do storage IO outside the shared write lock. Recheck the session and photo afterwards.
    if (patch.avatarUrl)
      patch.avatarUrl = await storeAvatar(
        before.memberId,
        patch.avatarUrl,
        before.member.profile,
      );
    const saved = await this.db.$transaction(async (tx) => {
      await lockOfficeWrites(tx);
      const row = await owner(tx, req, cohort, grant);
      fresh(
        row.memberId === before.memberId &&
          avatarOf(row.member.profile) === avatarOf(before.member.profile),
      );
      const profile = profileSchema.parse({
        ...(row.member.profile as object),
        ...patch,
      });
      await tx.member.update({
        where: { id: row.memberId },
        data: {
          profile,
          displayName: profile.displayName,
          registeredName: row.member.registeredName ?? row.member.displayName,
        },
      });
      return registration(tx, row.id);
    });
    return present(saved);
  }
  @Get("member-avatar/:memberId/:digest")
  async avatar(
    @Req() req: Request,
    @Param("memberId") memberId: string,
    @Param("digest") digest: string,
    @Res() res: Response,
  ) {
    const { enrollment } = await resolveIdentity(this.db, token(req));
    check(enrollment);
    const row = await registration(this.db, enrollment);
    const key = "object:v1:" + digest;
    if (
      !isObjectKey(key) ||
      row.memberId !== memberId ||
      avatarOf(row.member.profile) !== avatarUrl(memberId, digest)
    )
      throw new NotFoundException();
    const body = await getObject(key);
    res
      .set("X-Content-Type-Options", "nosniff")
      .set("Cross-Origin-Resource-Policy", "same-origin")
      .type("image/jpeg")
      .send(body);
  }
}
