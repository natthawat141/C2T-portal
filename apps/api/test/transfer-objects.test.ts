import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { transferObjects } from "../scripts/transfer-objects.js";
import { Database } from "../src/database/database.module.js";
import { getObject, putObject } from "../src/storage/objects.js";

test("export and restore only referenced objects, reject corrupt or unsafe snapshots", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "c2t-transfer-"));
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: "file:" + join(root, "source.db"),
    C2T_POSTGRES_URL: "",
    C2T_STORAGE: "local",
    C2T_OBJECT_DIR: join(root, "source"),
  });
  const db = new Database();
  t.after(async () => {
    await db.$disconnect();
    rmSync(root, { recursive: true, force: true });
  });
  const pdf = Buffer.from("%PDF-1.4");
  const image = Buffer.from([255, 216, 255, 217]);
  const clip = Buffer.from("mp4 demo");
  const key = await putObject(pdf, "application/pdf");
  const avatar = await putObject(image, "image/jpeg");
  const material = await putObject(clip, "video/mp4");
  await putObject(Buffer.from("unrelated"), "text/plain");
  await db.$executeRaw`CREATE TABLE OfficeFile (objectKey TEXT,mime TEXT,byteSize INTEGER)`;
  await db.$executeRaw`INSERT INTO OfficeFile VALUES (${key},'application/pdf',${pdf.length})`;
  const prefix = join(root, "backup");
  const plan = await transferObjects(db, "--export", prefix);
  assert.equal(plan.objects, 1);
  assert(!existsSync(prefix));
  await db.$executeRaw`CREATE TABLE OfficeFact (kind TEXT,body TEXT)`;
  const attachment = JSON.stringify({
    key: material,
    file: { size: clip.length, mime: "video/mp4" },
  });
  await db.$executeRaw`INSERT INTO OfficeFact VALUES ('eventMaterial',${attachment}),('eventMaterial',${attachment})`;
  const profile = JSON.stringify({
    avatarUrl: "/api/v1/community/avatar/owner/" + avatar.split(":").at(-1),
  });
  await db.$executeRaw`CREATE TABLE Member (profile TEXT)`;
  await db.$executeRaw`INSERT INTO Member VALUES (${profile})`;
  await db.$executeRaw`CREATE TABLE Enrollment (draft TEXT)`;
  await db.$executeRaw`INSERT INTO Enrollment VALUES (${profile})`;
  await assert.rejects(transferObjects(db, "--export", "../outside", true));
  mkdirSync(join(root, "tracked", ".git"), { recursive: true });
  await assert.rejects(
    transferObjects(db, "--export", join(root, "tracked", "unsafe"), true),
  );
  const { folder, objects } = await transferObjects(
    db,
    "--export",
    prefix,
    true,
  );
  assert(folder && folder !== prefix);
  assert.equal(objects, 3);
  assert.equal(statSync(folder).mode & 0o077, 0);
  assert.equal(readdirSync(folder).length, 3);
  const target = join(root, "target");
  process.env.C2T_OBJECT_DIR = target;
  await assert.rejects(
    transferObjects(db, "--export", join(root, "partial"), true),
  );
  assert(!readdirSync(root).some((name) => name.startsWith("partial-")));
  const imagePath = join(folder, avatar.slice("object:v1:".length));
  assert.equal(statSync(imagePath).mode & 0o077, 0);
  writeFileSync(imagePath, Buffer.alloc(image.length));
  await assert.rejects(
    transferObjects(db, "--import", folder, true),
    /integrity/,
  );
  assert(!existsSync(target));
  unlinkSync(imagePath);
  await assert.rejects(transferObjects(db, "--import", folder, true));
  const alternate = join(root, "alternate");
  writeFileSync(alternate, image, { mode: 0o600 });
  symlinkSync(alternate, imagePath);
  await assert.rejects(transferObjects(db, "--import", folder, true));
  unlinkSync(imagePath);
  writeFileSync(imagePath, image, { mode: 0o600 });
  assert.equal((await transferObjects(db, "--import", folder)).objects, 3);
  assert(!existsSync(target));
  await transferObjects(db, "--import", folder, true);
  assert.deepEqual(await getObject(key), pdf);
  assert.deepEqual(await getObject(material), clip);
  assert.deepEqual(await getObject(avatar), image);
  assert.equal(
    (await transferObjects(db, "--import", folder, true)).objects,
    3,
  );
});
