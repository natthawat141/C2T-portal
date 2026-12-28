# C2T Portal · โครงสร้างสำหรับทีมพัฒนา

เปิดโฟลเดอร์ที่มีไฟล์นี้เป็นรากของโปรเจกต์ ใช้ Node.js 22.18 ขึ้นไปในสาย 22 หรือ Node 24 ขึ้นไป ติดตั้งครั้งเดียวด้วย `npm ci` ที่ราก ทั้งสามแอปมีทางเข้า คำสั่ง build และผลลัพธ์ของตัวเอง เชื่อมกันผ่าน HTTP และใช้สัญญาร่วมจาก `packages/` ดู [คำสั่งเปิดแต่ละแอป](README.md#independent-applications) และ [ขั้นตอนทำงาน](AGENTS.md)

## จุดเริ่มต้นของระบบที่ใช้เปิดรุ่น

| งาน | จุดเริ่ม | เจ้าของข้อมูลและกฎ |
| --- | --- | --- |
| เว็บเจ้าหน้าที่ | [office.html](apps/admin/office.html) → [App](apps/admin/src/features/office/App.tsx) → [Page](apps/admin/src/features/office/pages/Page.tsx) | [เส้นทางและรุ่น](apps/admin/src/features/office/lib/route.ts) กับ [การอ่านเบื้องหลัง](apps/admin/src/features/office/hooks/useWorkspacePolling.ts) อยู่คนละส่วน ตัวตรวจสิทธิ์จริงอยู่ใน [access](apps/api/src/admin/office/access.ts) |
| เว็บสมาชิก | [App](apps/member/src/app/App.tsx) → [เซสชันสมาชิก](apps/member/src/api/officeSession.ts) | ทั้งสองแอปใช้ [Office client](packages/api-client/src/office.ts) ตรวจผู้ใช้ รุ่น สิทธิ์และบทบาททุกครั้งที่รับชุดข้อมูล |
| API และฐาน | [main](apps/api/src/main.ts) → [application](apps/api/src/application.ts) → [PortalModule](apps/api/src/portal.module.ts) | [OfficeController](apps/api/src/admin/office/office.controller.ts) รับคำสั่ง ตรวจสิทธิ์ รุ่นข้อมูลและการส่งซ้ำ [snapshot](apps/api/src/admin/office/snapshot.ts) เลือกข้อมูลที่ผู้ใช้เห็นได้ |
| ชุดซ้อม | [office-review](scripts/office-review.mjs) → [office-main](apps/api/src/office-main.ts) | SQLite ในเครื่องเท่านั้น แยกจากเว็บที่ build เพื่อใช้กับ PostgreSQL ดู [ขั้นตอนตรวจค่าจริง](PORTAL-LAUNCH.md#ตรวจค่าก่อนเปิด) |

## การยืนยันตัวตนและสิทธิ์เข้าใช้ Portal

เลือก [Supabase Auth แบบ Managed](https://supabase.com/docs/guides/auth) เพื่อลดงานดูแลเซิร์ฟเวอร์ยืนยันตัวตนของทีม การทดลอง Better Auth จบแล้ว PostgreSQL Portal ใช้ [ตัวเชื่อมฝั่ง NestJS](apps/api/src/access/supabase-provider.ts) ทดสอบด้วยผู้ให้บริการจำลองแล้ว ยังต้องตรวจบัญชีและการส่งรหัสบน staging

[PortalLogin](apps/api/src/admin/office/portal-login.ts) ตรวจหลักฐานผ่าน IdentityProvider และบังคับ TOTP สำหรับเจ้าหน้าที่ [ตัวตรวจบัญชี](apps/api/src/admin/office/identity.ts) ผูก issuer และ subject กับ Member หรือ Administrator ที่อนุมัติแยกกัน [การออกคุกกี้](apps/api/src/admin/office/office-session.ts) และ [สิทธิ์รายรุ่นและงาน](apps/api/src/admin/office/access.ts) อยู่ที่ C2T ช่อง StaffVerifier เดิมปิดในโหมดนี้ ดู [การตัดสินใจและวิธีย้าย](docs/AUTH.md) และ [เกณฑ์ตรวจรับก่อนเปิด](PORTAL-LAUNCH.md#ก่อนรับสมาชิกจริง)

## ผลตรวจโค้ดก่อนเปิดรุ่น 28 ธันวาคม 2026

**ใช้ซ้อมบนข้อมูลสมมติได้ ยังไม่อนุมัติเปิดรับข้อมูลจริง** ประเมินจากโค้ดบนฐาน `047d603` และการแก้รอบนี้ ตรวจจุดเชื่อมต่อและเส้นทางเสี่ยงด้วยข้อมูลสังเคราะห์ การเลือกผู้ให้บริการเข้าสู่ระบบอยู่คนละรอบ การทดสอบยังบังคับสิทธิ์ทุกบัญชี

| ประเด็นและผลกระทบ | การแก้และวิธีตรวจซ้ำ |
| --- | --- |
| ชุดซ้อมอาจรับค่าฐานจริงจากสภาพแวดล้อม และการเริ่ม API เคยตรวจเพียงตารางของ migration เก่า | จำกัด [ตัวแปรสำหรับเดโม](scripts/office-environment.mjs) ตรวจ [ประวัติและสิทธิ์ฐาน](apps/api/src/database/postgres.ts) ก่อนเริ่มบริการ ทดสอบ [ฐานผิดรุ่น](tests/portal.mjs) และ [กู้สำรอง](tests/portal-restore.mjs) |
| การอ่านหน้าระหว่างมีคำสั่งเขียนอาจบันทึกงานติดตามเก่าทับของใหม่และขยับ revision | คำนวณสถานะเพื่อแสดงผลเมื่ออ่าน บันทึกจากคำสั่งหรือ [งานตามเวลา](apps/api/src/admin/office/scheduler.ts) ภายใต้ transaction ตรวจ [อ่านแล้วบันทึกและส่งซ้ำ](apps/api/test/office-projection.test.ts) |
| อ่านประวัติคำสั่ง ข้อความทีมอื่น และรายชื่อซ้ำตามจำนวนร่าง | เลือก receipt ตามคำสั่ง ใช้ [ตัวกรองผู้ร่วมสนทนา](apps/api/src/admin/office/facts.ts) ตรวจสิทธิ์เคสซ้ำใน [team](apps/api/src/admin/office/team.ts) รวมคำขอข้อมูลรุ่นและรายชื่อผู้รับ [30 แบบร่างอ่านรายชื่อครั้งเดียว](apps/api/test/office-projection.test.ts) ตามแนวทาง [Prisma เรื่อง N+1](https://www.prisma.io/docs/orm/v7/prisma-client/queries/advanced/query-optimization-performance) |
| ขณะรอโมเดลอาจมีการถอนสิทธิ์ คำตอบเก่าอาจยังมีชื่อผู้ติดต่อหรือรายละเอียดเคส | [ตรวจสิทธิ์เมื่อรับคำตอบและเปิดประวัติ](apps/api/src/admin/office/assistant-history.ts) กรองข้อความส่วนตัวและใช้ [ขอบเขตวันไทย](apps/api/src/admin/office/assistant-period.ts) ตรวจด้วย [ชุดทดสอบผู้ช่วย](apps/api/test/assistant.test.ts) และผู้ให้บริการจำลอง |
| แจ้งเตือนเลยเวลาหรือส่งอีกครั้งหลังตอบแล้ว งานรุ่นหนึ่งล้มอาจข้ามรุ่นถัดไป | [ตรวจสถานะและผู้รับก่อนส่ง](apps/api/src/admin/office/notifications.ts) ยกเลิกเมื่อหมดสิทธิ์ แยกสถานะอ่านหลังย้ายเวลา [ทดสอบงานรุ่นถัดไปและรอบซ้อน](apps/api/test/office-scheduler.test.ts) |
| การโหลดเบื้องหลังแทรกตอนสลับรุ่น ทำให้ค้างอยู่ในหน้าโหลด | หยุดอ่านบริบทเดิมและทิ้งผลลัพธ์ที่ล้าสมัยตาม [แนวทาง React เรื่องผลตอบกลับสลับลำดับ](https://react.dev/reference/react/useEffect#fetching-data-with-effects) ตรวจ [ชะลอคำตอบและเลื่อนเวลาข้ามรอบอ่าน](tests/office/workspace-state.mjs) |
| หน้า Report เคยรวมการคัดรายงาน การแสดงคาบ ตรวจรายชื่อและส่งออกไว้ 1,696 บรรทัด | เหลือ [หน้าประกอบรายงาน](apps/admin/src/features/office/pages/Report.tsx) 735 บรรทัด แยก [ภาพรวมและรายชื่อ](apps/admin/src/features/office/components/report/) และ [แถวส่งออก](apps/admin/src/features/office/lib/reportExport.ts) ตรวจข้อมูลตามสิทธิ์รวมถึงกรณีไม่มีแท็บ |
| โค้ดไฟล์แนบเคยอ้างข้อมูลหน้าจอย้อนกลับไปที่แชตสองเส้นทาง | ใช้ [กฎเคส](apps/api/src/admin/office/case-access.ts) และ [กฎดีล](apps/api/src/admin/office/deal-access.ts) โดยตรง ตรวจ import แบบคงที่ด้วย [กราฟโมดูล](tests/check-module-graph.mjs) และตรวจขอบเขต import รวม TSX ของแพ็กเกจร่วมด้วย `npm run lint` |
| เมื่อส่งคำสั่งเดิมซ้ำ ระบบกันยอดซ้ำได้ แต่คำตอบครั้งถัดไปขาดเลขรุ่นของข้อมูลที่บันทึก | เก็บเลขรุ่นพร้อมผลคำสั่งใน [transaction เดียวกัน](apps/api/src/admin/office/facts.ts) สำหรับคำสั่งใหม่ ทดสอบ [รับเงินพร้อมกัน 6 คำขอ](tests/portal.mjs) ต้องได้หลักฐานหนึ่งรายการ ทุกคำตอบอ้างเลขรุ่นเดียวกันแม้ส่งซ้ำหลังแก้ยอด ถ้าเปลี่ยนยอดโดยใช้รหัสเดิมต้องได้ HTTP 409 ไม่มีการคาดเดาเลขรุ่นย้อนหลังให้คำสั่งเก่า |
| เครื่องที่ยังไม่ได้สร้าง Prisma client ฝั่ง PostgreSQL และเว็บสาธิตแบบออฟไลน์อาจ build ไม่สำเร็จ | [เตรียม client ทั้งสองตัว](scripts/office-environment.mjs) และเพิ่ม [ตัวแทนฟังก์ชันฝั่งออฟไลน์](apps/member/worker-preview/offline.mjs) ตรวจทั้งกรณีขาด client การติดตั้งใหม่ด้วย lockfile และหน้าตัวอย่างที่ทำงานแยกจาก API |
| กด End ทันทีหลังลดขนาดหน้าต่าง เมนูจำความกว้างของหน้าจอเดิม | [คำนวณจากขนาดหน้าต่างตอนกด](apps/admin/src/features/office/components/ResizableSide.tsx) และ [ทดสอบทั้งภาพกับค่าที่บันทึก](tests/office/appearance.mjs) ความกว้าง 973 px ต้องจำเมนู 282 px |
| กฎตรวจและเพิ่มเลขเวอร์ชันเคยแยกคนละจุดใน controller ทำให้เพิ่มคำสั่งแล้วลืมตรวจบางกรณีได้ | รวมใน [commandRevision](apps/api/src/admin/office/command-revision.ts) ใช้ชื่อ `expectedVersion`, `requestId` และ `commandHash` แทนค่าที่สับสนกันได้ เทียบกฎก่อนและหลังแยกจาก `da43f1f` ให้ผลตรงกัน 155 คำสั่งตามสิทธิ์และอีก 2 คำสั่งจัดการร่าง [คำสั่งใหม่ต้องตรวจและเพิ่มเวอร์ชันเป็นค่าเริ่มต้น](apps/api/test/command-revision.test.ts) |

### ขอบเขตการตรวจ

- ตรวจโครงสร้างไฟล์ JS, MJS, TS และ TSX ใน `apps/*/src` และ `packages/*/src` ยกเว้นโค้ดที่สร้างอัตโนมัติ ก่อนแก้มี 489 ไฟล์ หลังแก้มี 503 ไฟล์ ไฟล์เกิน 1,000 บรรทัดลดจาก 10 เหลือ 9 ใช้จำนวนบรรทัดเพื่อหาจุดที่ควรตรวจหน้าที่ซ้ำซ้อน ไม่ใช้ตัดสินคุณภาพรายไฟล์โดยลำพัง
- ที่ `4cb70da` แยกสำเนาไฟล์ใน Git ลงโฟลเดอร์ว่าง ใช้ Node 22.22.3 และ npm 10.9.8 ติดตั้งจาก lockfile ด้วย `npm ci --offline --no-audit --no-fund` จากแคชในเครื่อง รัน `npm run build:portal` และตรวจไฟล์จาก manifest ผ่านทั้งสองเว็บ การติดตั้งนี้ไม่ได้ตรวจช่องโหว่ของแพ็กเกจ
- ชุดทดสอบ API ผ่าน 50 จาก 50 สัญญา API ของระบบจำลองผ่าน 21 จาก 21 และโครงสร้างผ่าน 10 จาก 10 ทดสอบด้วยข้อมูลสังเคราะห์และฐานแยก ดู [วิธีทวนสอบกับ PostgreSQL](PORTAL-LAUNCH.md#ตรวจรับ-กู้คืน-และย้อนรุ่น)

### ข้อจำกัดที่ยังต้องติดตาม

- **ทีมแพลตฟอร์มก่อนเปิดจริง** ใช้ [ชุดตรวจปล่อยรุ่น](PORTAL-LAUNCH.md#ตรวจรับ-กู้คืน-และย้อนรุ่น) แล้วตรวจสิทธิ์ฐานและการกู้คืนที่ปลายทางสำหรับเปิดจริง ซ้อมจากเว็บผ่าน HTTPS พร้อมภาระงานช่วงเช็กชื่อ วัดเวลาตอบกลับที่ผู้ใช้เจอ กรณีผิดพลาดและเวลารอล็อก เทียบกับเป้าหมายที่ทีมตกลง
- **ทีม API** ฐานทดสอบมีผู้อนุมัติ 128 ทะเบียนใน 2 รุ่นและ 15 กิจกรรม ก่อนปรับตัวกรองแชตทีม วัดผ่าน OfficeController ในเครื่อง 3 รอบ รวม 1,440 คำขอหลัก ไม่มีข้อผิดพลาดในการทดลอง ค่า p95 รายรอบเมื่ออ่านพร้อมกัน 12 งานอยู่ที่ 350–749 ms เมื่อเขียนพร้อมกัน 6 งานอยู่ที่ 116–123 ms โดยเวลารอล็อกและทำคำสั่งล็อกอยู่ที่ 93–105 ms การวัดนี้ใช้ fixture ที่เติมข้อมูลยินยอมเพื่อให้ตรงข้อกำหนดฐาน ไม่รวมเครือข่าย เว็บ หรือเวลาเข้าสู่ระบบ ห้ามใช้แทนผลบนระบบจริง
- **ทีม API ก่อนขยาย** หลังกรองแชต เมื่อเพิ่มข้อความคนอื่น 10,000 แถว การอ่านชุดข้อมูลของ BD ส่งกลับจากฐาน 1,503 แถวเท่าเดิม จากก่อนแก้ 11,503 แถว ฐานยังอาจสแกนข้อมูลจำนวนมาก ประวัติคู่สนทนาของตนและชุดข้อมูลรุ่นที่เปิดยังไม่แบ่งหน้า ชุดข้อมูล Root ที่วัดมีขนาดประมาณ 798 KB ก่อนบีบอัด ควรแบ่งประวัติตามหน้าที่ขอและวัดแผน query กับข้อมูลสะสม รักษาการส่งข้ามรุ่นและคำสั่งซ้ำให้ถูกต้องก่อนเปลี่ยนล็อกร่วม
- **ทีมดูแลการ build** ตรวจขนาดไฟล์หลักของหลังบ้านที่ Vite เตือน 504.52 kB หลังย่อและ 153.31 kB เมื่อบีบอัดด้วย gzip วัดเวลาหน้าแรกบนอุปกรณ์ที่ใช้จริงก่อนแยกไฟล์เพิ่ม ติดตามการเปลี่ยน dependency ผ่าน `better-sqlite3` ซึ่งยังดึง `prebuild-install@7.1.3` ที่ npm แจ้งเลิกดูแล
- **ทีม Workspace เมื่อเปลี่ยนพฤติกรรมครั้งถัดไป** แยกการอ่านรายกลุ่มข้อมูลใน `snapshot.ts` งานจัดกิจกรรมใน `programme.ts` งานติดตามใน `care.ts` และตัวแก้ไขใน `Chat.tsx`, `Gradebook.tsx`, `Schedule.tsx` ทีละงานพร้อมทดสอบ URL ร่าง และการย้อนกลับ คงชื่อฟิลด์บนสายสื่อสาร ใช้ชื่อเต็มเมื่อแยกข้อมูลสถานะในชั้นหน้าจอ
- **ฝ่ายปฏิบัติการ** สถานะอ่านของเจ้าหน้าที่ซิงก์ข้ามแท็บในเบราว์เซอร์เดียว การทดสอบประกาศยืนยันการถึงใน Portal เท่านั้น ตรวจผู้ให้บริการที่ต้องการใช้จริงแยกต่างหาก การกรองข้อความก่อนส่งโมเดลยังอาศัยรูปแบบข้อความ ให้คงโหมดในระบบสำหรับข้อมูลที่ยังไม่ได้อนุมัติให้ส่งออก

## เริ่มจากงานที่ต้องแก้

ตารางถัดไปครอบคลุมแอปเดิมและโหมดจำลองด้วย หากเริ่มจาก Workspace ให้ใช้เส้นทางด้านบนก่อน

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
