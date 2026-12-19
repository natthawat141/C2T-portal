# C2T Member API

โครงเริ่มต้น NestJS + TypeScript + Prisma บน SQLite สำหรับพัฒนาในเครื่อง อยู่ในแพ็กเกจแยกจาก Vite และอิง [สัญญา Portal](../contracts/openapi.yaml) สาขานี้ยังไม่สลับหน้าเว็บออกจากระบบจำลอง

## เริ่มใช้งานจากโฟลเดอร์ backend

ทดสอบกับ Node.js 22.22.3 และ npm 10.9.8 ค่าเริ่มต้นใช้ได้โดยไม่ต้องสร้างไฟล์ .env

```sh
npm ci
npm run db:setup
npm run dev
```

- ตรวจ [สถานะ API](http://127.0.0.1:3781/api/v1/health) ที่เครื่องนี้ พอร์ตเปลี่ยนได้ด้วย PORT
- คำสั่ง db:setup สร้างตารางตาม migration แล้วเพิ่มสมาชิก รุ่น การลงทะเบียน และคาบตัวอย่าง หากรันซ้ำจะเก็บรายการเดิมไว้ ฐานอยู่ที่ `.local/c2t.db` และไม่เข้า Git
- ถ้าใช้ไฟล์ SQLite แยก ให้ระบุ DATABASE_URL ในรูป `file:./.local/another.db` แล้วใช้ `npm run db:migrate` และ `npm run dev` สคริปต์ seed และ demo จำกัดไว้ที่ฐานพัฒนาตัวอย่างเท่านั้น
- หลังแก้ schema ให้ใช้ `npx prisma migrate dev --name ชื่อการเปลี่ยนแปลง` บนฐานพัฒนาของตน แล้วเริ่ม dev ใหม่เพื่อสร้าง client ให้ตรง schema

เปิดเทอร์มินัลอีกหน้าจากโฟลเดอร์เดียวกัน ทดสอบการอ่านและเพิ่มคำขอจากบัญชีจำลอง

```sh
npm run demo
npm run demo -- --create-request
npm run demo
```

แต่ละรอบใช้ session แบบชั่วคราวสำหรับบัญชีตัวอย่าง อายุไม่เกิน 60 วินาทีและลบเมื่อจบคำสั่ง ไม่มี HTTP endpoint สำหรับข้ามการยืนยันตัวตน ไม่มีการส่งคำขอไปหาทีมงานจริง คำสั่งเพิ่มคำขอจะสร้างแถวใหม่หนึ่งรายการทุกครั้ง

## ขอบเขตที่ทำงานแล้ว

| HTTP | เส้นทางใต้ /api/v1 | ผล |
| --- | --- | --- |
| GET | /health | ตรวจว่าอ่านตารางในฐานได้ ตอบ 200 หรือ 503 |
| GET | /programme/sessions | คาบที่เผยแพร่แล้วในรุ่นที่ใช้งาน เรียงตามเวลา |
| GET | /programme/sessions/:sessionId | รายละเอียดคาบ ใช้กฎเดียวกับหน้ารายการ คืน 404 เมื่อคาบอยู่ต่างรุ่นหรือยังไม่ประกาศ |
| GET | /support/requests | คำขอของการลงทะเบียนที่ใช้งานเท่านั้น |
| POST | /support/requests | บันทึกคำขอพร้อมเลขอ้างอิงและสถานะ received ตรวจ category, subject และ description ตาม [สัญญาคำขอ](../contracts/support.openapi.yaml) |

SessionGuard อ่าน cookie `cuw-session` แล้วตรวจวันหมดอายุและสิทธิ์การลงทะเบียนจากฐานทุกครั้ง ยกเว้น health ไม่มี session หรือหมดอายุได้ 401 ถ้ายังไม่อนุมัติหรือถูกพักได้ 403 เจ้าของคำขอและรุ่นอ้างจาก session ฝั่งเซิร์ฟเวอร์

**ขอบเขตถัดไป** เพิ่มการออกและยกเลิก session ผ่านการยืนยันตัวตนจริง รวมทั้ง GET /session และสิทธิ์คิวเจ้าหน้าที่ก่อนเชื่อมหน้า Portal ทั้งระบบ การแนบเอกสารยังคืน documentIds ว่าง ยังไม่มีแชต การแจ้งเตือน หรือการส่งต่อ RM ห้ามใส่ข้อมูลสมาชิกจริงในเดโม

## ตรวจงาน

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
```

npm test สร้าง client และ build แล้วเปิด NestJS ผ่าน HTTP บนพอร์ตชั่วคราว ใช้ SQLite แยกจากฐานพัฒนา สร้าง migration จากศูนย์ ตรวจสิทธิ์และลองปิดเปิดแอปซ้ำเพื่ออ่านข้อมูลที่บันทึกไว้

## เมื่อพร้อมใช้ Supabase PostgreSQL

1. สร้างฐานทดสอบบน Supabase กำหนดสิทธิ์สำหรับเซิร์ฟเวอร์แยกจากผู้ใช้หน้าเว็บ เก็บข้อมูลเชื่อมต่อฝั่ง Backend เท่านั้น ดู [คู่มือ Supabase สำหรับ Prisma](https://supabase.com/docs/guides/database/prisma)
2. เปลี่ยน datasource เป็น postgresql และเปลี่ยน adapter ที่ src/database รวมถึงการตั้งค่า URL ใน prisma.config.ts ปัจจุบันรับเฉพาะ SQLite
3. เก็บประวัติ SQLite ไว้ สร้างชุด migration ใหม่สำหรับ PostgreSQL ตาม [ข้อจำกัดของ Prisma Migrate](https://www.prisma.io/docs/orm/prisma-migrate/understanding-prisma-migrate/limitations-and-known-issues) ทบทวนชนิดวันเวลา UUID และดัชนีก่อนนำไปใช้
4. ทดสอบสิทธิ์และการบันทึกซ้ำบนฐานทดสอบ PostgreSQL แยกต่างหาก ข้อมูลจำลองและ session ทดสอบไม่ต้องย้าย หากมีข้อมูลที่ต้องเก็บให้วางแผนโอนและตรวจยอดแยกจากการสร้างตาราง
