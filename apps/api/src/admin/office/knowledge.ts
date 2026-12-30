import { rmSupervisorTitle } from "@c2t/types/office-knowledge";
import type { OfficeKnowledge } from "@c2t/types/office";
import { z } from "zod";
import { portalDb } from "../../database/postgres.js";
import { assert, check, fresh, now, type Ctx, type Facts } from "./facts.js";
import type { Input } from "./input.js";
import { staffLabel } from "./network-directory.js";

// This editable starting point is never a grant, an agent instruction, or
// an approved executive policy. Live numbers come from the scoped snapshot.
const example: OfficeKnowledge = {
  revision: 0,
  sections: {
    about:
      "C2T เริ่มจากแนวคิดให้ผู้บริหารและเจ้าของธุรกิจจีนกับไทยรู้จักกันผ่านการเรียน การดูงาน และการแลกเปลี่ยนประสบการณ์\nทีมดูแลสมาชิกตั้งแต่เข้ารุ่น ระหว่างกิจกรรม และเมื่อต้องการความช่วยเหลือหรือการแนะนำทางธุรกิจหลังจบหลักสูตร",
    direction:
      "ให้สมาชิกทุกคนรู้ว่าจะติดต่อใคร และรู้ว่าเรื่องที่ฝากไว้ถึงขั้นตอนไหนแล้ว\nเริ่มจากตรวจคนที่ยังไม่มี RM งานที่เลยนัด และเรื่องที่ส่งต่อแล้วยังไม่มีผู้รับ จากนั้นทบทวนผลกับทีมจากงานที่เสร็จและหลักฐานที่ตรวจได้",
    rules:
      "เปิดข้อมูลเฉพาะรุ่นและงานที่ได้รับสิทธิ์ เก็บข้อมูลส่วนตัวในรายการงานที่เกี่ยวข้อง\nก่อนส่งโอกาสให้ BD ให้ตรวจความยินยอมของสมาชิกและส่งเฉพาะข้อมูลที่ตกลงกัน\nตรวจผู้รับ เนื้อหา และผลที่จะเกิดขึ้นก่อนยืนยันร่างจาก AI ทุกครั้ง\nแยกมูลค่าดีลที่ปิดได้ออกจากยอดรับเงินจริง ตรวจหลักฐานก่อนยืนยันรายรับ",
    roles: [
      "Root Admin — เผยแพร่แนวทางกลาง ตรวจสิทธิ์ และดูแลงานข้ามรุ่น",
      rmSupervisorTitle.L + " — มอบหมาย RM ตรวจงานค้าง และจัดคิวทั้งรุ่น",
      rmSupervisorTitle.H + " — มอบหมาย RM ตรวจงานค้าง และจัดคิวเฉพาะทีมที่ดูแล",
      "Relationship Manager — ดูแลสมาชิกที่ได้รับมอบหมาย รับงาน บันทึกผลและนัดถัดไป ส่งต่อเมื่อสมาชิกตกลง",
      "Service Center — รับเคสตามภาษา ตอบเรื่องที่รับไว้ และส่งต่อเมื่อเกินขอบเขต",
      "Business Development — รับดีลที่ส่งมา บันทึกความคืบหน้า นัดถัดไป และผลดีลให้ RM ติดตามได้",
      "Programme Admin — จัดทะเบียน ตาราง คำเชิญ เช็กชื่อ และแบบสำรวจ",
      "Programme Director — ตรวจผลการเรียน รับรองคะแนนและพิจารณาคำขอทบทวน",
      "Evaluator — ให้คะแนนกลุ่มในกิจกรรมที่ได้รับมอบหมายและส่งให้ผู้ตรวจ",
      "Executive Viewer — ติดตามตัวเลขรวมและขอให้เจ้าของงานชี้แจงประเด็นที่ต้องตัดสินใจ",
      "Tech Admin — จัดการบัญชีและเปิดสิทธิ์ตามคำอนุมัติ",
    ].join("\n"),
    process: [
      "1. เปิดรุ่นและรับสมาชิก — ฝ่ายหลักสูตรตรวจทะเบียนและอนุมัติ Root Admin หรือหัวหน้า RM เลือกผู้ดูแลให้สมาชิกตามขอบเขตที่ได้รับ RM ติดต่อแนะนำวิธีเข้าเรียน เมื่อสมาชิกเปิดบัญชีแล้วให้ทักในแชต",
      "2. มอบหมายและรับงาน — หัวหน้าระบุผู้รับ ผลที่ต้องการ และกำหนดส่ง ผู้รับตรวจรายละเอียดแล้วรับงานหรือส่งคืนพร้อมเหตุผล",
      "3. จัดกิจกรรม — ฝ่ายหลักสูตรแชร์ร่างให้ทีมตรวจก่อนเผยแพร่ ผู้จัดส่งคำเชิญทั้งรุ่นหรือเฉพาะทีมตามสิทธิ์ RM ตามคนที่ยังไม่ตอบและบันทึกผลติดต่อ หากยังไม่ทราบเวลาติดตาม ให้เว้นไว้แล้วกลับมาที่คิว “ยังไม่ได้นัด” แยกคำตอบรับออกจากผลเช็กชื่อจริง",
      "4. ดูแลสมาชิก — RM ตอบคำถามที่จบในแชตได้เลย ถ้ายังต้องตามเอง กด เก็บไว้ตามต่อ ระบุนัดเมื่อมีการตกลงเวลา ถ้าต้องการให้ทีมช่วย กด ขอให้หัวหน้าช่วย จากแชตแล้วสรุปสิ่งที่คุยกันและสิ่งที่อยากให้ช่วย",
      "5. ส่งโอกาสธุรกิจ — RM สรุปให้หัวหน้าตรวจหรือส่งต่อโดยตรงเมื่อสมาชิกยืนยันชื่อ BD และข้อมูลที่ให้แชร์ BD รับเรื่องหรือคืนพร้อมเหตุผล เมื่อรับแล้ว RM เปิดห้องใหม่กับสมาชิกและ BD ได้ บันทึกผลและนัดครั้งถัดไปในเคส",
      "6. ตรวจผลและปิดงาน — ผู้รับบันทึกผลพร้อมหลักฐานในงานต้นทาง หัวหน้าตรวจสิ่งที่ทำได้จริง หากข้อมูลไม่ครบให้เปิดงานกลับมาติดตาม",
      "7. ทบทวนผลรุ่น — ฝ่ายหลักสูตรตรวจผลการเรียน ทีมดูแลตรวจงานคงค้าง และผู้บริหารทบทวนรายงานรวมก่อนปรับแนวทาง",
    ].join("\n"),
  },
};

export function readKnowledge(sys: Facts) {
  return sys.get<OfficeKnowledge>("knowledge", "current") ?? example;
}

const plain = z
  .string()
  .trim()
  .min(1)
  .max(6000)
  .refine((s) => !/[\p{Cc}]/u.test(s.replace(/[\t\r\n]/g, "")))
  .refine((s) => !/<\/?[a-z][^>]*>/i.test(s));
const publication = z.strictObject({
  revision: z.number().int().nonnegative(),
  sections: z.strictObject({
    about: plain,
    direction: plain,
    rules: plain,
    roles: plain,
    process: plain,
  }),
});

export async function publishKnowledge(c: Ctx, input: Input) {
  check(c.a.role === "X" && c.a.actions.includes("knowledge.publish"));
  const body = publication.safeParse(input.raw);
  assert(body.success, "กรอกข้อความธรรมดาให้ครบ 5 หัวข้อ หัวข้อละไม่เกิน 6,000 ตัวอักษร");
  const { revision, sections } = body.data;
  const conflict = "มีแนวทางฉบับใหม่กว่าแล้ว กรุณาตรวจฉบับล่าสุดก่อนเผยแพร่";
  fresh(readKnowledge(c.sys).revision === revision, conflict);
  const entry: OfficeKnowledge = {
    revision: revision + 1,
    updatedAt: now(),
    updatedBy: staffLabel(c.a.name, c.a.title),
    sections,
  };
  // Claim the revision once in the same transaction as the current copy and
  // staff audit. Keep old texts out of normal system/cohort snapshot loads.
  const id = String(entry.revision);
  const archive = JSON.stringify({
    ...entry,
    author: c.a.id,
    grant: c.a.grant,
  });
  const inserted = portalDb()
    ? await c.tx.$executeRaw`INSERT INTO "OfficeFact"(scope,kind,item,body)
        VALUES ('knowledge-history','revision',${id},${archive}::jsonb)
        ON CONFLICT(scope,kind,item) DO NOTHING`
    : await c.tx.$executeRaw`INSERT INTO OfficeFact(scope,kind,item,body)
        VALUES ('knowledge-history','revision',${id},${archive})
        ON CONFLICT(scope,kind,item) DO NOTHING`;
  fresh(inserted === 1, conflict);
  c.sys.set("knowledge", "current", entry);
  return {
    id: "knowledge:" + id,
    message: "เผยแพร่แนวทางกลางฉบับที่ " + id + " ให้เจ้าหน้าที่ทุกรุ่นแล้ว",
  };
}
