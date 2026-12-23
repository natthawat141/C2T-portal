# C2T Portal · โครงสร้างสำหรับทีมพัฒนา

เปิดโฟลเดอร์ที่มีไฟล์นี้เป็นรากของโปรเจกต์ ใช้ Node.js 22.18 ขึ้นไปในสาย 22 หรือ Node 24 ขึ้นไป ติดตั้งครั้งเดียวด้วย `npm ci` ที่ราก ทั้งสามแอปมีทางเข้า คำสั่ง build และผลลัพธ์ของตัวเอง เชื่อมกันผ่าน HTTP และใช้สัญญาร่วมจาก `packages/` ดู [คำสั่งเปิดแต่ละแอป](README.md#independent-applications) และ [ขั้นตอนทำงาน](AGENTS.md)

## เริ่มจากงานที่ต้องแก้

| งาน | สมาชิก | เจ้าหน้าที่ | API ที่เกี่ยวข้อง |
| --- | --- | --- | --- |
| คู่มือและแบบฝึก | [พอร์ทัล](apps/member/src/features/guide/pages/MemberGuide.tsx) และ [แชต](apps/member/src/features/chat/office/InboxGuide.tsx) | [บทเรียนตามสิทธิ์](apps/admin/src/features/office/lib/lessons.ts) | ใช้สิทธิ์และเมนูเดิม [ส่วนแสดงคู่มือ](packages/guide/) จำผลใน sessionStorage ไม่มี API ส่งคำตอบ |
| ทัวร์บนหน้าจอ | [พอร์ทัล](apps/member/src/features/guide/MemberTour.tsx) และ [กล่องแชต](apps/member/src/features/chat/office/InboxTour.tsx) | [บทตามสิทธิ์](apps/admin/src/features/office/lib/training.ts) และ [หลังบ้านเดิม](apps/admin/src/components/layout/StaffTour.tsx) | [ทัวร์ร่วม](packages/guide/src/Tour.tsx) และ [ความคืบหน้า](apps/api/src/tour-progress.ts) แยกบัญชี รุ่น บทบาท และแอป ใช้ [ตาราง TourProgress](apps/api/prisma/migrations/20261223030000_tours/migration.sql) |
| เข้าระบบและลงทะเบียน | [access](apps/member/src/features/access/) และ [onboarding](apps/member/src/features/onboarding/) | [auth](apps/admin/src/features/auth/) และ [members](apps/admin/src/features/members/) | [access](apps/api/src/access/) และ [onboarding](apps/api/src/member/onboarding.controller.ts) |
| นัดหมายและแบบประเมิน | [home](apps/member/src/features/home/) และ [schedule](apps/member/src/features/schedule/) | [sessions](apps/admin/src/features/sessions/) และ [assessment](apps/admin/src/features/assessment/) | [programme](apps/api/src/programme/) และ [cohorts](apps/api/src/admin/cohorts/) |
| จัดกลุ่ม เช็กชื่อ และคะแนน | [groups](apps/member/src/features/groups/) และ [qr](apps/member/src/features/qr/) | [classroom](apps/admin/src/features/classroom/) และ [ผลคะแนน](apps/admin/src/features/sessions/components/TeamResults.tsx) | [classroom](apps/api/src/admin/classroom/), [QR](apps/api/src/member/qr.controller.ts) และ [scores](apps/api/src/admin/scores/) |
| โปรไฟล์ บัตร และเครือข่าย | [account](apps/member/src/features/account/) และ [network](apps/member/src/features/network/) | [ทะเบียนและรายละเอียดสมาชิก](apps/admin/src/features/members/components/) | [community](apps/api/src/member/community.controller.ts) และ [profile](apps/api/src/member/profile.ts) |
| บริการสมาชิกและการส่งต่อ | [support](apps/member/src/features/support/) | [care](apps/admin/src/features/care/), [deals](apps/admin/src/features/deals/) และ [overview](apps/admin/src/features/overview/) | [support](apps/api/src/support/) และ [operations](apps/api/src/admin/cohorts/operations.controller.ts) |
| แชต ฟีด แจ้งเตือน | [chat](apps/member/src/features/chat/), [feed](apps/member/src/features/feed/) และ [notifications](apps/member/src/features/notifications/) | ตรวจแหล่งข้อมูลของแต่ละเส้นทาง | [ข้อความกลุ่ม](apps/api/src/member/community.controller.ts) และ [ข้อมูลจำลอง](apps/member/server/) |
| สิทธิ์และเครื่องมือทดสอบ | [สถานะเซสชัน](apps/member/src/state/session.tsx) | [permissions](apps/admin/src/features/permissions/) และ [demo](apps/admin/src/features/demo/) | [policy](apps/api/src/admin/policy.ts) และ [catalog](apps/api/src/admin/catalog.ts) |

ตารางนี้ใช้ตามหาไฟล์ โหมดจำลองทำงานได้มากกว่าบางเส้นทางของ API ตรวจความสามารถจริงจาก [README](README.md) และ [การทดสอบข้ามแอป](tests/check-sqlite.cjs) ก่อนสรุปว่าข้อมูลถึงอีกฝ่าย

## โครงสร้างหน้าบ้านและหลังบ้าน

```text
apps/{member,admin}/src/
  main.tsx            เริ่มแอปและโหลด CSS หลัก
  app/                ประกอบหน้าจอ กำหนดเส้นทางและจุดโหลดหน้า
  features/<งาน>/
    pages/            หน้าจอที่เปิดได้จากเส้นทางหรือเมนู
    components/       ชิ้นส่วนเฉพาะงานและ CSS ที่ใช้ด้วยกัน
    hooks/            การทำงานที่ผูกกับ React
    lib/              ฟังก์ชันเฉพาะงาน
    services/         การเรียกข้อมูลเฉพาะงาน
    state/            สถานะที่ใช้ร่วมภายในงาน
    public.ts         รายการที่ฟีเจอร์อื่นเรียกใช้
  components/         ตัวควบคุมและ layout ที่ใช้ร่วมหลายงาน
  api/                การเรียก HTTP และชนิดข้อมูลของแอป
  shared/             กฎและข้อมูลร่วมของแอปนั้น
```

สร้างเฉพาะโฟลเดอร์ที่มีโค้ดใช้งานจริง เช่น [HomePage.tsx](apps/member/src/features/home/pages/HomePage.tsx) อยู่ข้าง `HomePage.css` เพราะแก้หน้าตาเดียวกัน ส่วน [useChatSearch.ts](apps/member/src/features/chat/hooks/useChatSearch.ts) อยู่กับเมนูและหน้าห้องแชตที่ใช้การค้นหา

- [Member App](apps/member/src/app/App.tsx) กำหนด URL การเข้าใช้งานและ lazy loading ส่วน [MemberPages](apps/member/src/app/MemberPages.ts) รักษากลุ่มหน้าที่เคยโหลดพร้อมกัน การแปล ภาพ ธีมและสไตล์กลางอยู่ใน `i18n/`, `assets/`, `appearance/` และ `styles/`
- [Admin Router](apps/admin/src/app/router.tsx) เปิด [WorkspaceEntry](apps/admin/src/app/WorkspaceEntry.tsx) เลือก [พื้นที่ทำงานที่ต่อ API](apps/admin/src/app/ConnectedAdmin.tsx) หรือเดโมในโหมดพัฒนาเท่านั้น หน้าที่เลือกใช้ `view` และ `cohort` ใน URL รักษาสองค่านี้ให้เปิดลิงก์เดิมได้
- เก็บกฎที่ออกแบบไว้ให้ใช้ข้ามแพลตฟอร์มใน [member/shared](apps/member/src/shared/) เช่น [การเรียงนัด](apps/member/src/shared/agenda.ts) แยก browser storage, DOM, CSS และ React Router ไว้ในชั้นเว็บ [tsconfig.shared.json](apps/member/tsconfig.shared.json) ตรวจส่วนนี้โดยไม่ใช้ DOM ส่วน [admin/shared](apps/admin/src/shared/) เป็นของเจ้าหน้าที่ เช่น ชื่อเมนูและการมองเห็นตามบทบาท
- คงรูปแบบของแต่ละแอป สมาชิกใช้ชุดควบคุมและธีมเดิม หลังบ้านใช้ Mantine สไตล์ใหม่เฉพาะ component ใช้ `.module.css` ได้เมื่อไม่อาศัย selector ร่วม รักษาชื่อคลาสที่ธีมและชุดทดสอบอ้างถึง ระวังการย้าย import ทำให้กฎ CSS ถูกโหลดสลับกัน โดยเฉพาะ CSS ของหน้าตั้งค่าเริ่มต้นที่โหลดก่อน `styles/index.css`

## กฎการนำเข้า

ภายในฟีเจอร์ใช้เส้นทางสัมพัทธ์ เช่น `../components/Referral` ส่วน `@/` ชี้ที่ `src/` ของแต่ละเว็บ การเรียกจากฟีเจอร์อื่นผ่านชื่อที่ส่งออกจาก `public.ts` หรือ `index.ts` เท่านั้น ตัวอย่างใน [ทะเบียนสมาชิก](apps/admin/src/features/members/components/LearnerDrawer.tsx)

```ts
import { Referral } from "@/features/deals/public";
import { getClassroom } from "@/features/classroom/public";
```

ชั้น `app/` เรียกหน้าโดยตรงเพื่อกำหนดการโหลดแต่ละหน้า ฟีเจอร์ที่ต้องพึ่งกันสองทางให้แยกส่วนกลางหรือให้ชั้นประกอบหน้าส่งข้อมูลผ่าน props ใช้ [กฎ ESLint](scripts/import-boundaries.mjs) และ [กรณีทดสอบ](tests/check-architecture.mjs) ตรวจ import, re-export และ dynamic import ที่ระบุชื่อไฟล์โดยตรง

ห้ามนำเข้า source ระหว่างแอป ให้เลือก [types](packages/types/), [api-client](packages/api-client/), [permissions](packages/permissions/), [brand](packages/brand/), [guide](packages/guide/) หรือ [qr](packages/qr/) ตามหน้าที่ รักษา [สัญญา HTTP](contracts/) และยืนยันสิทธิ์ใน API เสมอ การซ่อนเมนูช่วยให้ผู้ใช้เห็นงานที่เกี่ยวข้องเท่านั้น

## ตัวอย่างการตามงานข้ามระบบ

เมื่อจะปรับการจัดกลุ่ม ให้เริ่มที่ [Classroom](apps/admin/src/features/classroom/pages/Classroom.tsx) ตามคำขอผ่าน [บริการห้องเรียน](apps/admin/src/features/classroom/services/classroom.ts) ไปที่ [ClassroomController](apps/api/src/admin/classroom/classroom.controller.ts) ตรวจสิทธิ์และรุ่นที่เลือก จากนั้นตรวจสิ่งที่ผู้เรียนเรียกผ่าน [MemberController](apps/api/src/member/community.controller.ts) ที่ [GroupHub](apps/member/src/features/groups/pages/GroupHub.tsx) ทดลองทั้งก่อนประกาศ หลังประกาศ และบัญชีที่อยู่คนละรุ่น

NestJS ประกอบ controller ผ่าน [AdminModule](apps/api/src/admin/admin.module.ts) และ [MemberModule](apps/api/src/member/member.module.ts) รักษา decorator และลำดับการลงทะเบียนเมื่อย้ายไฟล์ ใช้ import ลงท้าย `.js` ตาม NodeNext ของ API ให้ Prisma สร้าง client เอง ห้ามแก้ไฟล์ที่สร้างใน `src/generated/`

## เกณฑ์ตรวจเมื่อย้ายไฟล์

| สิ่งที่ตรวจ | วิธีตรวจจากรากโปรเจกต์ |
| --- | --- |
| รูปแบบ ขอบเขต import และชนิดข้อมูล | `npm run format:check`, `npm run lint` และ `npm run typecheck` |
| สัญญาของข้อมูลและสิทธิ์ | `npm run test:contract` และ `npm run test:api` |
| แยกผล build และการเข้าสู่ระบบ | `npm run build` ตามด้วย `npm run test:apps` |
| สมาชิกและหลังบ้านเดโม | `npm run review:mobile` สร้างเซิร์ฟเวอร์ชั่วคราวเอง ส่วน `npm run review:admin` ใช้คู่เซิร์ฟเวอร์จำลองจาก `npm run dev:mock` |
| งานที่เขียนแล้วอีกฝ่ายต้องเห็น | `npm run test:sqlite` และ `npm run test:operations` ใช้ API และฐานทดสอบชั่วคราว |

กำหนด `CHROME_PATH` ตามเครื่องหากไม่ได้ใช้ Chromium ของ Playwright แยก `SHOT_DIR` ก่อนและหลัง ทดสอบทั้งลิงก์ตรง `/admin/` และทางเข้าผ่านเว็บสมาชิก `/admin` เปรียบเทียบภาพหลังโหลดฟอนต์และข้อมูลครบ ใช้เวลาและข้อมูลเดียวกันสำหรับภาพที่มีข้อความล่าสุดหรือ QR ตรวจลำดับ CSS ของ production build ควบคู่กับภาพจาก dev ดูขั้นตอนส่งงานใน [AGENTS.md](AGENTS.md)
