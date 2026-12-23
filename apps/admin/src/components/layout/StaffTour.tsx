import { useCallback } from "react";
import { Tour, type Transport, type Stop } from "@c2t/guide/tour";
import { sendGuide } from "@c2t/api-client";
import type { Page } from "@/shared/menuPolicy";

const hints: Record<Page, string> = {
  summary: "ดูรุ่นและช่วงเวลาที่กำลังสรุป เทียบจำนวนคนกับฐานที่ใช้คำนวณก่อนอ่านสัดส่วน",
  reviews: "อ่านเหตุผลและผู้ยื่น ตรวจผลกระทบก่อนพิจารณา ห้ามอนุมัติคำขอของตนเอง",
  members: "ค้นด้วยรหัสหรือชื่อสมาชิก ตรวจรุ่น สถานะ และชื่อผู้ดูแลก่อนเปลี่ยนข้อมูล",
  calls: "เลือกนัดและดูประวัติการติดต่อล่าสุด บันทึกผลและเวลาที่ต้องติดต่ออีกครั้ง",
  conversations: "เลือกสมาชิกเพื่อดูข้อความ ตอบกลับหรือนัดติดตาม ตรวจชื่อผู้รับก่อนส่ง",
  tickets: "ดูคิวตามขอบเขตที่ได้รับ ตรวจเจ้าของเรื่องและข้อความล่าสุดก่อนตอบ",
  deals: "เปิดเฉพาะดีลที่ส่งต่อให้ ตรวจสิ่งที่สมาชิกยินยอมและวันนัดถัดไป",
  sessions: "ตรวจวัน เวลาไทย และสถานที่ของนัดก่อนแจ้งสมาชิก",
  attendance: "เลือกคาบที่ถูกต้อง ตรวจรายชื่อและสถานะก่อนบันทึกการเข้าเรียน",
  groups: "ตรวจสมาชิกที่ยังไม่มีกลุ่มและจำนวนคนในแต่ละกลุ่มก่อนจัดกลุ่ม",
  rounds: "ตรวจชื่อคาบ ช่วงรับคำตอบ และจำนวนผู้ส่งก่อนสรุปผล",
  marks: "ตรวจคาบและกลุ่มที่ได้รับมอบหมาย การบันทึกร่างยังไม่ประกาศผล",
  reports: "ดูจำนวนผู้มีสิทธิ์และจำนวนครั้งที่เช็กชื่อแล้ว ก่อนเปรียบเทียบการเข้าเรียน",
  system: "ตรวจรายการบัญชีและคำขอที่ต้องดำเนินการก่อนเปิดสิทธิ์",
  requests: "ตรวจผู้ขอ บทบาท ขอบเขต และวันหมดอายุของคำขอก่อนพิจารณา",
  people: "ค้นเจ้าหน้าที่ ตรวจสถานะบัญชีกับสิทธิ์ที่อนุมัติ แล้วตรวจการใช้งานย้อนหลัง",
  matrix: "เลือกบทบาทแล้วเทียบสิทธิ์การอ่านกับการแก้ไขในรุ่นที่เกี่ยวข้อง",
  audit: "กรองช่วงเวลาและผู้ดำเนินการ ตรวจค่าเดิมและค่าใหม่ของรายการที่ต้องตรวจสอบ",
};
export function StaffTour({
  user,
  cohort,
  active,
  title,
  permissions,
  small,
}: {
  user: string;
  cohort: string;
  active?: Page;
  title: string;
  permissions: string;
  small: boolean;
}) {
  const transport = useCallback<Transport>(
    (input) => sendGuide("/admin/guide/" + encodeURIComponent(cohort), input),
    [cohort],
  );
  const intro: Stop[] = [
    {
      title: "ตรวจขอบเขตงาน",
      text: "ตรวจรุ่นและบทบาทก่อนทำงาน เห็นเมนูตามสิทธิ์ของคุณเท่านั้น",
      target: ".staff-tools select, .staff-heading h1",
    },
  ];
  if (small)
    intro.push({
      target: '.staff-heading button[aria-label="เปิดเมนู"]',
      title: "เปิดเมนู",
      text: "กดเพื่อดูหน้างานที่ได้รับสิทธิ์",
      hit: true,
    });
  if (active)
    intro.push({
      title: "เปิด" + title,
      target: ".staff-links a[aria-current=page]",
      text: "เลือกเมนูที่ไฮไลต์เพื่อกลับมาที่ " + title,
      hit: true,
    });
  const here = [
    {
      title,
      text: active ? hints[active] : "เลือกรุ่นที่ได้รับสิทธิ์เพื่อเริ่มทำงาน",
      target: ".staff-heading h1",
    },
    {
      title: "ตรวจผล",
      text: "หลังทำรายการ ให้โหลดข้อมูลล่าสุดเพื่อตรวจสถานะก่อนทำซ้ำ หากไม่พบรายการให้ตรวจรุ่นที่เลือก",
      target: ".staff-tools",
    },
  ];
  return (
    <Tour
      scope={JSON.stringify(["admin", user, cohort, permissions])}
      transport={transport}
      title="เริ่มใช้หลังบ้าน"
      welcome={title + " · " + here[0].text}
      page={active ?? "home"}
      here={here}
      intro={[...intro, ...here]}
      contact="แจ้งหัวหน้าทีมพร้อมชื่อรุ่น บทบาท และชื่อหน้าที่ใช้ หากขาดสิทธิ์ให้ตรวจขอบเขตบัญชีกับผู้ดูแลระบบ"
      practice={{
        name: "ตรวจรุ่นก่อนเริ่ม",
        steps: [
          {
            title: "มีสองรุ่นเปิดพร้อมกัน",
            text: "พบชื่อซ้ำในรายการ ควรทำอย่างไร",
            choices: ["ตรวจรุ่นและรหัสรายการ", "ใช้รายการแรก"],
            hint: "ชื่อซ้ำกันได้ ให้ตรวจรุ่นและรหัสก่อนทำรายการ",
          },
        ],
        result: "เลือกเฉพาะรุ่นและรายการที่ตรงกับงานก่อนเปลี่ยนข้อมูล",
      }}
    />
  );
}

export function DemoTour({
  cohort,
  page,
  title,
}: {
  cohort: string;
  page: string;
  title: string;
}) {
  const here = [
    {
      target: ".op-heading h1, .op-finder",
      title,
      text: "ดูรายการในรุ่นที่เลือก แล้วเปิดงานที่ต้องดำเนินการก่อน ตรวจชื่อผู้เรียนก่อนยืนยัน",
    },
  ];
  return (
    <Tour
      title="เริ่มงานประจำรุ่น"
      scope={"demo-" + cohort}
      welcome={"รุ่น " + cohort + " · ค้นหางานและตรวจสิ่งที่ต้องทำก่อน"}
      page={page}
      intro={[
        {
          title: "ค้นหางาน",
          text: "ค้นหาชื่องานหรือผู้เรียนจากตรงนี้",
          target: ".op-finder",
        },
        ...here,
      ]}
      here={here}
      contact="แจ้งทีมหลักสูตรพร้อมชื่อรุ่นและชื่องานเพื่อให้ตรวจสอบ"
    />
  );
}
