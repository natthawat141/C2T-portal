import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { currentHistory } from "./portal-schema.mjs";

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

function entryBuilt(file, prefix) {
  try {
    const root = resolve(
      env.C2T_WEB_ROOT || ".local/portal",
      prefix === "/" ? "member" : "admin",
    );
    const html = readFileSync(resolve(root, file), "utf8");
    const paths = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(
      (m) => m[1].split(/[?#]/)[0],
    );
    return (
      paths.some((p) => p.endsWith(".js")) &&
      paths.every((p) => {
        if (!p.startsWith(prefix)) return false;
        const asset = resolve(root, p.slice(prefix.length));
        return (
          asset.startsWith(root + "/") &&
          statSync(asset).isFile() &&
          statSync(asset).size > 0
        );
      })
    );
  } catch {
    return false;
  }
}

console.log(production ? "ตรวจค่าก่อนเปิดจริง" : "ตรวจชุดซ้อม");
check(
  entryBuilt("index.html", "/"),
  "ตรวจไฟล์ Member และไฟล์ที่หน้าแรกอ้างถึงด้วย npm run build:portal:web",
);
check(
  entryBuilt("office.html", "/admin/"),
  "ตรวจไฟล์ Workspace และไฟล์ที่หน้าแรกอ้างถึงด้วย npm run build:portal:web",
);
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
      const history =
        await tx.$queryRaw`SELECT name,digest FROM c2t.schema_history ORDER BY name`;
      if (!currentHistory(history))
        return check(
          false,
          "ประวัติ schema ไม่ตรงกับไฟล์ migration ของแอป ตรวจเวอร์ชันก่อนเปิด",
        );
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
        "อ่านประวัติฐานข้อมูลตรงกับแอป " +
          history.length +
          " ชุด · " +
          (account.empty ? "ฐานว่าง" : "มีข้อมูลแล้ว"),
      );
    });
  } catch {
    check(false, "ตรวจการเชื่อมต่อ สิทธิ์ของบัญชีแอป และ schema c2t ในฐานเป้าหมาย");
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
