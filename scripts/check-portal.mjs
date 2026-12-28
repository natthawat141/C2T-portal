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
if (!localOTP) {
  check(
    env.C2T_OTP_DELIVERY === "resend" &&
      env.C2T_RESEND_API_KEY?.trim() &&
      env.C2T_OTP_FROM?.trim(),
    "ตรวจผู้ให้บริการยืนยันตัวตนและค่าผู้ส่ง สำหรับตัวเชื่อมอีเมลปัจจุบันต้องตั้ง C2T_OTP_DELIVERY, C2T_RESEND_API_KEY และ C2T_OTP_FROM",
  );
}
if (production || env.C2T_OTP_SECRET)
  check(
    Buffer.byteLength(env.C2T_OTP_SECRET?.trim() || "") >= 32,
    "ตั้ง C2T_OTP_SECRET อย่างน้อย 32 ไบต์",
  );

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
          first.success && (localOTP || first.data.includes("@")),
          "กำหนด C2T_FIRST_ROOT ที่รับรหัสได้สำหรับฐานว่าง",
        );
      } else check(account.active, "ตรวจบัญชี Root ที่ยังเปิดใช้งานและมีสิทธิ์อยู่");
      if (env.C2T_OTP_DELIVERY === "resend") {
        const [n] = await tx.$queryRaw`
          SELECT (SELECT count(*)::int FROM c2t."Administrator" WHERE enabled AND position('@' in contact)=0) AS staff,
            (SELECT count(*)::int FROM c2t."Member" m WHERE position('@' in m.contact)=0 AND EXISTS
              (SELECT FROM c2t."Enrollment" e WHERE e."memberId"=m.id AND e.status='approved')) AS members`;
        check(
          !n.staff && !n.members,
          "มีบัญชีที่ไม่มีอีเมลสำหรับรับรหัส เจ้าหน้าที่ " +
            n.staff +
            " คน สมาชิกที่อนุมัติแล้ว " +
            n.members +
            " คน",
        );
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
