import { createHash, randomBytes } from "node:crypto";
import {
  type Ctx,
  assert,
  check,
  eventMeta,
  findInvite,
  fmtStudent,
  found,
  fresh,
  getPerson,
} from "./facts.js";
import { Input } from "./input.js";
import { allow, resolveIdentity, workSession } from "./access.js";
import { readEvent } from "./programme.js";
import { sharedAttendance } from "./shared-events.js";
import type { AttendancePreview } from "@c2t/types/office";

const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
async function opened(c: Ctx, id: string) {
  const e = await readEvent(c, id);
  const details = eventMeta(c.f, id);
  assert(
    details.state === "published" && details.checkin === "open",
    "ยังไม่เปิด QR หรือปิดรอบเช็กชื่อแล้ว",
  );
  const now = Date.now();
  assert(
    e.publishedAt &&
      e.startsAt.getTime() <= now + 3600000 &&
      e.endsAt.getTime() > now,
    "QR ใช้ได้ตั้งแต่ 60 นาทีก่อนเริ่มจนถึงเวลาจบ",
  );
  return e;
}

export async function issueRoll(c: Ctx, p: Input, loginHash: string) {
  const self = c.a.role === "M";
  allow(c.a, self ? "member.checkin" : "attendance.open");
  if (p.bool("revoke")) {
    await c.tx.portalQr.deleteMany({
      where: {
        digest: hash(p.text("code", 128)),
        cohortId: c.cohort,
        loginHash,
      },
    });
    return { ok: true };
  }
  const e = await opened(c, p.id("event"));
  if (self) fresh(!findInvite(c, e.id, c.a.id).attendance, "บันทึกการมาเรียนแล้ว");
  const kind = self ? "student" : "class";
  const code = "C2T:1:" + kind + ":" + randomBytes(24).toString("base64url");
  const now = Date.now();
  const expiresAt = new Date(Math.min(now + 120000, e.endsAt.getTime()));
  const purpose = "office:" + kind + ":" + eventMeta(c.f, e.id).version;
  await c.tx.portalQr.deleteMany({
    where: {
      OR: [
        { expiresAt: { lte: new Date(now) } },
        { cohortId: c.cohort, sessionId: e.id, loginHash, purpose },
      ],
    },
  });
  await c.tx.portalQr.create({
    data: {
      digest: hash(code),
      purpose,
      cohortId: c.cohort,
      sessionId: e.id,
      loginHash,
      expiresAt,
    },
  });
  return { code, validForMs: expiresAt.getTime() - now };
}

export async function inspectRoll(
  c: Ctx,
  p: Input,
): Promise<AttendancePreview> {
  const self = c.a.role === "M";
  allow(c.a, self ? "member.checkin" : "attendance.scan");
  const code = p.text("code", 128);
  const e = await opened(c, p.id("event"));
  const kind = self ? "class" : "student";
  assert(
    new RegExp("^C2T:1:" + kind + ":[A-Za-z0-9_-]{32}$").test(code),
    self ? "ให้สแกน QR ของคาบที่กำลังเข้าเรียน" : "ให้สมาชิกเปิด QR เข้าเรียนของคาบนี้",
  );
  const expected = "office:" + kind + ":" + eventMeta(c.f, e.id).version;
  const qr = await c.tx.portalQr.findUnique({ where: { digest: hash(code) } });
  fresh(
    qr &&
      qr.cohortId === c.cohort &&
      qr.sessionId === e.id &&
      qr.purpose === expected &&
      qr.expiresAt > new Date(),
    "รหัสหมดอายุหรือมาจากนัดอื่น กรุณาเปิดรหัสใหม่",
  );
  const pass = found(qr);
  const issuer = await resolveIdentity(c.tx, pass.loginHash).catch(() => null);
  fresh(issuer, "ผู้เปิดรหัสออกจากระบบไปแล้ว");
  const account = await workSession(c.tx, c.sys, found(issuer));
  const sender = account.contexts.find(
    (x) =>
      x.cohort === c.cohort &&
      (self ? x.actions.includes("attendance.open") : x.role === "M"),
  );
  fresh(sender, "สิทธิ์ผู้เปิดรหัสเปลี่ยนแล้ว");
  const id = self ? c.a.id : found(sender).id;
  const invite = findInvite(c, e.id, id);
  const person = await getPerson(c, id);
  const batch = found(
    await c.tx.cohort.findUnique({ where: { id: c.cohort } }),
  );
  const record = await c.tx.classAttendance.findUnique({
    where: { enrollmentId_sessionId: { enrollmentId: id, sessionId: e.id } },
  });
  return {
    person: id,
    title: e.title,
    starts: e.startsAt.toISOString(),
    venue: e.venue,
    student: fmtStudent(person.studentNumber, batch.number),
    name: person.member.displayName,
    status: record?.status ?? invite.attendance ?? "",
    until: pass.expiresAt.toISOString(),
  };
}

export async function confirmRoll(c: Ctx, key: string, p: Input) {
  const self = c.a.role === "M";
  check(key === (self ? "member.checkin" : "attendance.scan"));
  const who = await inspectRoll(c, p);
  fresh(!who.status, "บันทึกการมาเรียนแล้ว");
  check(who.person === p.id("person"));
  const body = new Input({
    event: p.id("event"),
    ids: [who.person],
    status: "present",
    reason: self ? "สมาชิกสแกนรหัสห้อง" : "เจ้าหน้าที่สแกนรหัสผู้เรียน",
  });
  const result = await sharedAttendance(c, key, body);
  if (!self)
    await c.tx.portalQr.deleteMany({
      where: { digest: hash(p.text("code", 128)) },
    });
  return { ...result, id: who.person, message: "เช็กชื่อ " + who.name + " แล้ว" };
}
