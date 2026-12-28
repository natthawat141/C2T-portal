# PostgreSQL สำหรับ C2T

[คู่มือชุดเปิดรุ่นและการกู้คืน](../PORTAL-LAUNCH.md) เป็นจุดเริ่มสำหรับ Portal ปัจจุบัน NestJS ใช้ PostgreSQL เมื่อกำหนด `C2T_POSTGRES_URL` บททดสอบด้านล่างใช้ตรวจ baseline เดิมและเปรียบเทียบฐานชั่วคราว คำสั่งเหล่านี้ไม่ติดตั้งส่วนเพิ่มของระบบเปิดรุ่น

## ตรวจซ้ำจากโฟลเดอร์ portal-workspace

ใช้ Node 22.18 ขึ้นไปตามโครงการและ Prisma จาก workspace ที่ติดตั้งตาม lockfile แล้ว

```sh
node scripts/postgres-prepare.mjs --check
```

คำสั่งนี้ประกอบแบบจำลองจาก `apps/api/prisma/schema.prisma` ตรวจด้วย Prisma และเรียก `migrate diff --from-empty` ในโฟลเดอร์ชั่วคราว โดยใช้ config แยกที่ไม่มีรหัสผ่าน ตรวจว่าไฟล์ที่บันทึกไว้ตรงกับผลใหม่ ไม่อ่าน URL ของฐานข้อมูลจริงมาเชื่อมต่อ

ซ้อมสร้างและย้อน transaction ด้วย PGlite ที่ติดตั้งเฉพาะใน `.local` ไม่เปลี่ยน dependency ของแอป

```sh
mkdir -p .local/pg-verify
npm install --prefix "$PWD/.local/pg-verify" --ignore-scripts --no-save --no-audit --no-fund @electric-sql/pglite@0.6.4
node scripts/postgres-prepare.mjs --verify
```

การตรวจใช้ฐานข้อมูลในหน่วยความจำสองชุด

- SQLite เล่น migration ของโครงการตามลำดับ เพื่อตรวจชื่อตาราง คอลัมน์ ดัชนีที่ตั้งชื่อ ทริกเกอร์ และพฤติกรรม foreign key เมื่อแก้ไขหรือลบ
- PGlite รัน DDL ภายใน transaction แล้วย้อนกลับจนเหลือศูนย์ตาราง จากนั้นรันใหม่และยืนยันผลจริงของการตรึงรายชื่อก่อนเพิ่ม ถอน และพักสิทธิ์ การลบรายชื่อตามกิจกรรม การป้องกันอุทธรณ์เปิดซ้ำ งบประมาณคู่สกุลเงิน และการปิดงานที่รับปากสมาชิกครบข้อมูล รวมถึงตรวจ JSONB และไฟล์ bytea

## ทดสอบ Prisma กับ PostgreSQL 18.7 บน macOS Apple Silicon

รันจากรากโครงการหลังตรวจ baseline ด้วย `--check` แล้ว ใช้บัญชีเครื่องทั่วไป ชุดทดสอบนี้ติดตั้งเครื่องมือในโฟลเดอร์แยกและไม่ใช้ URL ของแอป

```sh
mkdir -p apps/api/.local/pg-prisma
npm install --prefix "$PWD/apps/api/.local/pg-prisma" --ignore-scripts --no-save --no-audit --no-fund @embedded-postgres/darwin-arm64@18.7.0-beta.19 @prisma/adapter-pg@7.10.1 pg@8.23.1
node scripts/postgres-prisma-check.mjs
```

สคริปต์สร้าง Prisma Client แยกที่ `apps/api/.local/generated-postgres` เปิด PostgreSQL ชั่วคราวผ่าน Unix socket ส่วนตัว ปิด TCP และตรวจตำแหน่งข้อมูลก่อนโหลด baseline แยกบัญชีติดตั้งออกจากบัญชีทดสอบที่อ่าน เพิ่ม และแก้ข้อมูลได้ พร้อมสิทธิ์ลบเฉพาะรหัส OTP และเซสชันเข้าสู่ระบบ เมื่อจบการทดสอบจะปิด process และลบ cluster ชั่วคราว

กรณีทดสอบครอบคลุมสมาชิกหนึ่งคนในสองรุ่น การปฏิเสธทะเบียนซ้ำ การตอบกลับพร้อมนัดของ RM เคสที่กรองตามรุ่น การแย่งรับดีล งบประมาณเกิน 32 บิต และการเขียนอ่าน JSONB ระหว่างเปลี่ยนสถานะดีล สคริปต์จำลองข้อผิดพลาดหลังเขียนประวัติเพื่อตรวจว่าทั้งสถานะ เวอร์ชัน และประวัติกลับสู่ค่าเดิมพร้อมกัน

## ทดสอบหน้าเว็บกับ PostgreSQL ชั่วคราว

หลังติดตั้งเครื่องมือด้านบนและ Chromium ของ Playwright หรือกำหนด `CHROME_PATH` ให้ชี้ไปยัง Chrome ให้รัน

```sh
npm run build
node scripts/postgres-prisma-check.mjs --web
```

ชุดทดสอบใช้ Nest TestingModule แทนที่ Database ด้วย Prisma PostgreSQL เฉพาะรอบนี้ ใช้ controller, middleware, guard และไฟล์ build ของเว็บทั้งสองฝั่ง รันบน loopback ด้วยรหัสทดสอบในเครื่อง ตรวจประวัติเข้าเรียน ส่งข้อความหา RM เจ้าหน้าที่ตอบพร้อมนัด ปิดนัดโดยไม่เปิดเผยบันทึกให้สมาชิก และตรวจคิวเคสไทย อังกฤษ จีน มีการตรวจจำนวนเคสใน PostgreSQL หลังปิดเบราว์เซอร์อีกครั้ง

พบคำเตือนจาก `pg@8.23.1` ผ่าน `@prisma/adapter-pg@7.10.1` เรื่องคำสั่งซ้อนบน connection เดียวใน transaction แม้ชุดทดสอบผ่าน ให้ทดสอบคู่เวอร์ชันและพฤติกรรมพร้อมกันอีกครั้งก่อนสลับฐานหรืออัปเกรดเป็น pg 9 ชุดนี้ยังไม่ครอบคลุม Office ทั้งระบบ ต้นทาง OTP ภายนอก หรือการเปิดใช้ด้วยตัวเชื่อมฐานจริงของ production

## เมื่อแก้โครงสร้าง

ตรึง `0001_baseline` และไฟล์ migration ที่ติดตั้งแล้ว ห้ามสร้าง baseline ทับประวัติที่ใช้กับฐานโครงการ แยก SQL ใหม่ใน `apps/api/prisma/postgres/migrations` ไล่ลำดับ ตรวจทั้งการสร้างฐานว่างและการอัปเกรดจากสำเนาเดิม เปรียบเทียบสิทธิ์ของบัญชีแอปหลังเปลี่ยนตาราง

ชุดสร้าง Prisma client ใน [generate-postgres.mjs](../scripts/generate-postgres.mjs) อิง `apps/api/prisma/postgres/schema.prisma` ส่วนตารางที่เพิ่มด้วย SQL ให้ตรวจ [migration](../apps/api/prisma/postgres/migrations) คู่กับคำสั่งอ่านเขียนใน Office ทดสอบธุรกรรม สิทธิ์ข้ามรุ่น การถอนการอนุญาต และการกู้จากสำเนาด้วย [ชุดทดสอบ PostgreSQL](../tests/portal.mjs) ก่อนนำขึ้นใช้
