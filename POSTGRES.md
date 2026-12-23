# PostgreSQL สำหรับ C2T

ชุดนี้ใช้ซ้อมสร้างฐานข้อมูลว่าง ตรวจความต่างของโครงสร้างและทดสอบเว็บกับ Nest ผ่านฐานชั่วคราว แอปที่รันอยู่ใช้ SQLite ตามเดิม ยังไม่มีการย้ายข้อมูลจริงหรือสลับฐานข้อมูลของผู้ใช้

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

ต้นฉบับอยู่ที่ `apps/api/prisma/schema.prisma` และข้อจำกัด SQL เพิ่มเติมอยู่ใน `apps/api/prisma/postgres/invariants.sql` ส่วน `scripts/postgres-prepare.mjs` เติมความสัมพันธ์ที่มีใน SQL เดิม รวมถึง OfficeFact และ OfficeFile ซึ่งระบบสาธิตสร้างตอนเริ่มทำงาน

ก่อนนำ baseline ไปใช้ครั้งแรก สามารถสร้างไฟล์ใน `apps/api/prisma/postgres/` ใหม่ด้วย `node scripts/postgres-prepare.mjs --write --verify` แล้วตรวจ diff ของ `schema.prisma` และ `migrations/0001_baseline/migration.sql` เมื่อมีฐานที่ใช้งาน baseline แล้วให้ตรึงไฟล์นั้นและจัดทำ migration ลำดับต่อไปแยกต่างหาก

## สิ่งที่ต้องทำก่อนสลับจริง

1. แยก Prisma config, client และ PostgreSQL adapter ออกจาก `apps/api/src/database` ที่ยังอ่านเฉพาะ `file:` และใช้ better-sqlite3 เก็บการเชื่อมต่อ production กับสิทธิ์ทำ migration แยกจากสิทธิ์ใช้งานทั่วไป ทดสอบเวลา UTC ทุก connection
2. ย้ายคำสั่ง SQLite ใน `admin/office/facts.ts` และ `attachments.ts` ไปใช้ Prisma หรือ PostgreSQL ที่รองรับ JSONB, boolean และ bytea รวมถึง upsert แบบ transaction คงขอบเขตรุ่นและสิทธิ์เดิม
3. ซ้อมนำเข้าสำเนาที่ปิดข้อมูลระบุตัวบุคคล ตรวจจำนวนและความสัมพันธ์ทุกตาราง แปลงเวลาเป็น UTC ตรวจเลขลำดับข้อความและปรับ sequence ตรวจสิทธิ์การส่งต่อดีลและประวัติการมอบหมายโดยเฉพาะ ขณะนำเข้าต้องรักษา SessionRoster เดิมก่อนเปิดใช้งานทริกเกอร์กับข้อมูลใหม่
4. ทดสอบ API และหน้าจอบน PostgreSQL รุ่นเดียวกับปลายทาง รวมถึงการแก้ไขพร้อมกัน การรับงานซ้ำ การถอนความยินยอม และการกู้จาก backup การย้อน DDL ในฐานว่างยังไม่ได้พิสูจน์การกู้ข้อมูลหลังมีการเขียนจริง
5. ก่อนเปิดใช้ ให้กำหนดช่วงหยุดเขียน ตรวจยอดหลังย้ายและทดสอบคืนระบบใน staging ให้ผ่าน เก็บฐานเดิมและจุดกู้ข้อมูลจนตรวจความถูกต้องหลังสลับเสร็จ หากมีรายการใหม่หลังสลับ ต้องกระทบยอดรายการนั้นก่อนย้อนกลับ
