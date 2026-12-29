import { statSync } from "node:fs";
import { verifyPortalAssets } from "./portal-assets.mjs";

const env = process.env;
const production =
  env.NODE_ENV === "production" || process.argv.includes("--production");
let failures = 0;
function check(ok, message) {
  if (!ok) {
    failures++;
    console.error("✗ " + message);
  }
}

console.log(production ? "ตรวจค่าก่อนเปิดจริง" : "ตรวจชุดซ้อม");
try {
  verifyPortalAssets(env.C2T_WEB_ROOT || ".local/portal");
} catch {
  check(
    false,
    "ตรวจไฟล์ Member และ Workspace พร้อม .vite/manifest.json และไฟล์ทุกหน้าด้วย npm run build:portal:web ห้ามใช้ชุดสลับสิทธิ์ในเครื่อง",
  );
}
check(!env.C2T_OFFICE_REVIEW, "ปิด C2T_OFFICE_REVIEW");
if (production) check(env.NODE_ENV === "production", "ตั้ง NODE_ENV=production");
if (production || env.C2T_PUBLIC_ORIGIN) {
  const origin = env.C2T_PUBLIC_ORIGIN;
  check(
    origin?.startsWith("https://") &&
      URL.canParse(origin) &&
      new URL(origin).origin === origin,
    "ตรวจ C2T_PUBLIC_ORIGIN ให้เป็นต้นทาง HTTPS ที่ไม่มีพาธ",
  );
}

if (production || env.C2T_STORAGE) {
  try {
    const { validateStorage } =
      await import("../apps/api/dist/src/storage/objects.js");
    validateStorage();
    if (
      production &&
      (env.C2T_STORAGE !== "r2" ||
        env.C2T_R2_PREFIX !== "prod" ||
        env.C2T_R2_AUTH === "wrangler")
    )
      throw Error();
  } catch {
    check(
      false,
      "ตรวจค่า R2 สำหรับไฟล์ส่วนตัว รวมถึงบัคเก็ต สิทธิ์และ prefix แยกตามสภาพแวดล้อม",
    );
  }
}

const localOTP =
  !production &&
  env.NODE_ENV === "development" &&
  env.C2T_OTP_DELIVERY === "local";
let managed;
try {
  const { loginConfig } =
    await import("../apps/api/dist/src/access/login-config.js");
  managed = loginConfig(env);
  if (production && !managed) throw Error();
} catch {
  check(
    false,
    "ตรวจ C2T_AUTH_PROVIDER=supabase, URL, publishable key, C2T_AUTH_STATE_KEY และค่า Root เริ่มต้น ปิด OTP เดิมและแยกคีย์ provision",
  );
}

async function verifyDatabase() {
  let modules;
  try {
    modules = await Promise.all([
      import("../apps/api/dist/src/database/postgres.js"),
      import("../apps/api/dist/src/validation.js"),
    ]);
    statSync("apps/api/dist/src/main.js");
  } catch {
    check(false, "ตรวจไฟล์ API และ dependencies ด้วย npm run build:api");
    return;
  }
  const [{ PostgresDatabase }, { contactSchema }] = modules;
  if (!env.C2T_POSTGRES_URL)
    return check(false, "ระบุ C2T_POSTGRES_URL ของบัญชีแอป");
  let db;
  try {
    db = new PostgresDatabase();
    await db.onModuleInit();
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [account] = await tx.$queryRaw`
        SELECT NOT EXISTS (SELECT FROM c2t."Administrator") AND NOT EXISTS (SELECT FROM c2t."Cohort") AS empty,
          EXISTS (
            SELECT FROM c2t."Administrator" a
            JOIN c2t."OfficeFact" f ON a.id=f.item AND f.scope='system' AND f.kind='trust'
            WHERE a.enabled AND f.body->>'role'='X' AND
              (NULLIF(f.body->>'expires','') IS NULL OR (f.body->>'expires')::timestamptz > now())
          ) AS active`;
      if (account.empty) {
        const first = contactSchema.safeParse(env.C2T_FIRST_ROOT);
        check(
          first.success &&
            (localOTP ||
              (managed &&
                first.data.includes("@") &&
                env.C2T_FIRST_ROOT_SUBJECT &&
                Date.parse(env.C2T_FIRST_ROOT_ENROLL_UNTIL) > Date.now() &&
                Date.parse(env.C2T_FIRST_ROOT_ENROLL_UNTIL) <=
                  Date.now() + 900000)),
          "กำหนด C2T_FIRST_ROOT ที่รับรหัสได้สำหรับฐานว่าง",
        );
      } else check(account.active, "ตรวจบัญชี Root ที่ยังเปิดใช้งานและมีสิทธิ์อยู่");
      if (managed && !account.empty) {
        const issuer = managed.url + "/auth/v1";
        const [status] = await tx.$queryRaw`
         SELECT (SELECT count(*)::int FROM c2t."Administrator" a WHERE enabled AND NOT EXISTS
          (SELECT FROM c2t."StaffIdentity" i WHERE i."administratorId"=a.id AND i.issuer=${issuer} AND i.login IS NOT NULL)) AS staff,
          (SELECT count(*)::int FROM c2t."Member" m WHERE EXISTS
            (SELECT FROM c2t."Enrollment" e WHERE e."memberId"=m.id AND e.status='approved')
            AND NOT EXISTS (SELECT FROM c2t."MemberIdentity" i WHERE i."memberId"=m.id AND i.issuer=${issuer}
              AND (i.login IS NOT NULL OR (${managed.flags.sms} AND i.phone IS NOT NULL)))
            AND NOT (${managed.inviteSignup} AND EXISTS (
              SELECT FROM c2t."Enrollment" e JOIN c2t."OfficeFact" f
                ON f.scope='welcome:enrollment:'||e.id AND f.kind='account' AND f.item='invite'
              WHERE e."memberId"=m.id AND e.status='approved'
                AND f.body->>'issuer'=${issuer} AND f.body->>'member'=m.id
                AND f.body->>'cohort'=e."cohortId" AND NOT f.body ? 'subject'
                AND NOT f.body ? 'acceptedAt' AND NOT f.body ? 'revoked'
                AND (f.body->>'expiresAt')::timestamptz>now()
            ))) AS members,
          (SELECT count(*)::int FROM c2t."AdminSession" WHERE "expiresAt">now() AND (assurance IS DISTINCT FROM 2 OR "authSubject" IS NULL OR "authIssuer" IS DISTINCT FROM ${issuer}))
          + (SELECT count(*)::int FROM c2t."LoginSession" WHERE "expiresAt">now() AND (assurance IS NULL OR assurance NOT IN (1,2) OR "authSubject" IS NULL OR "authIssuer" IS DISTINCT FROM ${issuer})) AS stale`;
        check(
          !status.staff && !status.members,
          "ยังไม่มีช่องทางที่ผูกไว้ เจ้าหน้าที่ " +
            status.staff +
            " คน สมาชิกที่อนุมัติแล้ว " +
            status.members +
            " คน",
        );
        check(!status.stale, "ต้องยกเลิกเซสชันเก่าก่อนเปลี่ยนระบบ");
      }
      console.log(
        "อ่านประวัติฐานข้อมูลตรงกับแอป · " + (account.empty ? "ฐานว่าง" : "มีข้อมูลแล้ว"),
      );
    });
  } catch {
    check(
      false,
      "ตรวจการเชื่อมต่อ ประวัติ migration และสิทธิ์บัญชีแอปใน schema c2t รวมถึงตารางและลำดับเลข AssistantTurn",
    );
  } finally {
    await db?.$disconnect();
  }
}
await verifyDatabase();
if (failures) {
  console.error("มี " + failures + " จุดที่ต้องแก้");
  process.exitCode = 1;
} else
  console.log("ผ่านการตรวจไฟล์ การตั้งค่า และฐานแบบอ่านอย่างเดียว ยังไม่ได้ทดสอบการส่งรหัส");
