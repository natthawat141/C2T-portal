import {
  Controller,
  Get,
  Headers,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { fileTypeFromBuffer } from "file-type";
import { materialMaxBytes, materialTypes } from "@c2t/types/office";
import { Database } from "../../database/database.module.js";
import { getObject, putObject } from "../../storage/objects.js";
import { allow } from "./access.js";
import {
  type Ctx,
  assert,
  check,
  lockOfficeWrites,
  meta,
  uid,
} from "./facts.js";
import { canUpload, stageMedia } from "./media.js";
import { context } from "./office.controller.js";
import { materialForDownload, stageMaterial } from "./materials.js";
import { readEvent } from "./programme.js";

const txOptions = { timeout: 30000, maxWait: 8000 };
function allowUpload(c: Ctx) {
  allow(c.a, "event.save");
  check(meta(c.f).state !== "alumni");
}

async function readUpload(req: Request, avatar = false) {
  assert(
    req.is("application/octet-stream") && !req.get("content-encoding"),
    "ต้องส่งไฟล์โดยตรง",
  );
  let name = "";
  try {
    name = decodeURIComponent(req.get("x-c2t-file-name") ?? "").trim();
  } catch {
    // Reject malformed header encoding just like an empty file name.
  }
  const extension = name.split(".").at(-1)?.toLowerCase() ?? "";
  assert(
    name.length <= 150 &&
      name.length > extension.length + 1 &&
      /^[\p{L}\p{M}\p{N} _().-]+$/u.test(name) &&
      Object.hasOwn(materialTypes, extension),
    "ชื่อหรือนามสกุลไฟล์ไม่ถูกต้อง",
  );
  const mime = materialTypes[extension as keyof typeof materialTypes];
  const size = Number(req.get("content-length"));
  assert(Number.isSafeInteger(size) && size > 0, "ต้องระบุขนาดไฟล์");
  if (avatar)
    assert(
      mime.startsWith("image/") && size <= 524288,
      "เลือกรูปโปรไฟล์ไม่เกิน 512 KB",
    );
  if (size > materialMaxBytes(mime)) throw new PayloadTooLargeException();

  // The browser sends a File directly. Keep one bounded buffer, with no
  // base64 inflation, JSON body limit changes, or DB connection while reading.
  const bytes = Buffer.allocUnsafe(size);
  let offset = 0;
  for await (const chunk of req) {
    assert(
      Buffer.isBuffer(chunk) && offset + chunk.length <= size,
      "ขนาดไฟล์ไม่ตรง",
    );
    offset += chunk.copy(bytes, offset);
  }
  assert(offset === size, "ได้รับไฟล์ไม่ครบ");
  const actual = await fileTypeFromBuffer(bytes).catch(() => undefined);
  assert(actual?.mime === mime, "ชนิดไฟล์ไม่ตรงกับนามสกุล");
  return { file: { id: uid(), name, size, mime }, bytes };
}

@Controller("office/cohorts/:cohort")
export class MaterialController {
  constructor(private readonly db: Database) {}

  @Post("materials")
  async upload(
    @Param("cohort") cohort: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
  ) {
    const owner = await this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      allowUpload(c);
      return c.a.id;
    }, txOptions);
    const { file, bytes } = await readUpload(req);
    const key = await putObject(bytes, file.mime);
    await this.db.$transaction(async (tx) => {
      await lockOfficeWrites(tx);
      const { c, reconciled } = await context(tx, req, cohort, grant);
      allowUpload(c);
      check(c.a.id === owner);
      stageMaterial(c, file, key);
      await c.f.save(tx, reconciled);
      await tx.staffAction.create({
        data: {
          administratorId: owner,
          cohortId: cohort,
          action: "event.material.upload",
          entityId: file.id,
          permission: c.a.role,
        },
      });
    }, txOptions);
    return file;
  }

  @Post("media/:purpose")
  async media(
    @Param("cohort") cohort: string,
    @Param("purpose") purpose: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
    @Headers("x-c2t-actor") actor: string,
  ) {
    const authorize = (c: Ctx) => {
      check(actor === c.a.id);
      canUpload(c.a, purpose);
      return purpose;
    };
    const kind = await this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      return authorize(c);
    }, txOptions);
    const { file, bytes } = await readUpload(req, kind === "avatar");
    if (kind === "review")
      assert(file.mime.startsWith("image/"), "แนบรูป JPG, PNG หรือ WebP");
    const key = await putObject(bytes, file.mime);
    await this.db.$transaction(async (tx) => {
      await lockOfficeWrites(tx);
      const { c, reconciled } = await context(tx, req, cohort, grant);
      stageMedia(c.f, c.a, authorize(c), { file, key });
      await c.f.save(tx, reconciled);
    }, txOptions);
    return { uploadId: file.id };
  }

  @Get("events/:event/materials/:id")
  async download(
    @Param("cohort") cohort: string,
    @Param("event") event: string,
    @Param("id") id: string,
    @Req() req: Request,
    @Headers("x-office-grant") grant: string,
    @Res() res: Response,
  ) {
    const { key, file } = await this.db.$transaction(async (tx) => {
      const { c } = await context(tx, req, cohort, grant);
      const session = await readEvent(c, event);
      if (c.a.role === "M") check(session.publishedAt);
      return materialForDownload(c, event, id);
    }, txOptions);
    const bytes = await getObject(key);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
    );
    res.type(file.mime).send(bytes);
  }
}
