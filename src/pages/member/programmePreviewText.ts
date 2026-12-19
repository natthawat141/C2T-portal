import { isMemberDemo } from "@/api/memberPreview";
import type { Language } from "@/api/types";

// Localise only the fixed demo copy. Never replace a live venue, a member's
// wording or a document supplied by the programme office.
const fixtureText = new Map<string, { th: string; zh: string }>([
  ["Programme team", { th: "ทีมหลักสูตร", zh: "课程团队" }],
  [
    "Member lounge · Bangkok",
    { th: "ห้องรับรองสมาชิก · กรุงเทพฯ", zh: "会员休息室 · 曼谷" },
  ],
  [
    "Programme classroom · Bangkok",
    { th: "ห้องเรียนหลักสูตร · กรุงเทพฯ", zh: "课程教室 · 曼谷" },
  ],
  [
    "Bangkok · Meeting point shared by the programme team",
    {
      th: "กรุงเทพฯ · ทีมหลักสูตรจะแจ้งจุดนัดพบ",
      zh: "曼谷 · 集合地点将由课程团队通知",
    },
  ],
  [
    "A guided discussion on market entry, followed by introductions between members with shared interests.",
    {
      th: "พูดคุยเรื่องการเข้าสู่ตลาดใหม่ จากนั้นทำความรู้จักสมาชิกที่สนใจเรื่องเดียวกัน",
      zh: "讨论如何进入新市场，随后结识有共同兴趣的会员。",
    },
  ],
  [
    "A practical session on comparing business models, choosing a market entry approach and identifying local partners.",
    {
      th: "ฝึกเปรียบเทียบรูปแบบธุรกิจ เลือกวิธีเข้าสู่ตลาด และหาพันธมิตรในพื้นที่",
      zh: "通过实操比较商业模式，选择市场进入方式，寻找当地合作伙伴。",
    },
  ],
  [
    "An introduction to the programme, the cohort and the member services available throughout the course.",
    {
      th: "แนะนำหลักสูตร เพื่อนร่วมรุ่น และบริการสำหรับสมาชิกตลอดหลักสูตร",
      zh: "了解课程、同届学员和课程期间提供的会员服务。",
    },
  ],
  [
    "A guided visit and conversation with local operators working across the region.",
    {
      th: "เยี่ยมชมกิจการและพูดคุยกับผู้ประกอบการท้องถิ่นที่ทำธุรกิจในภูมิภาคนี้",
      zh: "参访企业，与在本地区开展业务的当地经营者交流。",
    },
  ],
  [
    "An evening discussion for cohort members on operating across the Sino–Thai corridor.",
    {
      th: "วงสนทนาช่วงค่ำกับเพื่อนร่วมรุ่นว่าด้วยการทำธุรกิจระหว่างจีนและไทย",
      zh: "与同届会员共话中泰跨境经营经验。",
    },
  ],
  [
    "A dinner for Group A to share experiences from the programme.",
    {
      th: "มื้อค่ำของ Group A เพื่อแลกเปลี่ยนประสบการณ์จากหลักสูตร",
      zh: "Group A 晚餐，分享课程心得。",
    },
  ],
  [
    "Introductions and discussion with members of the founding cohort.",
    {
      th: "พบปะและพูดคุยกับสมาชิกหลักสูตรรุ่นแรก",
      zh: "与首期会员相互认识并交流。",
    },
  ],
  ["09:00 Welcome", { th: "09:00 ต้อนรับ", zh: "09:00 签到与欢迎" }],
  ["09:30 Company visit", { th: "09:30 เยี่ยมชมบริษัท", zh: "09:30 参访企业" }],
  [
    "11:00 Member discussion",
    { th: "11:00 สมาชิกแลกเปลี่ยนความคิดเห็น", zh: "11:00 会员交流" },
  ],
  ["Roundtable agenda", { th: "กำหนดการเสวนา", zh: "圆桌会议议程" }],
  [
    "The discussion topics and preparation for the next session.",
    {
      th: "หัวข้อสนทนาและสิ่งที่ต้องเตรียมก่อนเรียนครั้งถัดไป",
      zh: "下一次课程的讨论主题与课前准备。",
    },
  ],
  ["09:00  Introductions", { th: "09:00  แนะนำตัว", zh: "09:00  自我介绍" }],
  [
    "09:30  Market entry discussion",
    { th: "09:30  สนทนาเรื่องการเข้าสู่ตลาด", zh: "09:30  讨论市场进入策略" },
  ],
  [
    "10:45  Member introductions and shared interests",
    {
      th: "10:45  ทำความรู้จักสมาชิกที่สนใจเรื่องเดียวกัน",
      zh: "10:45  结识有共同兴趣的会员",
    },
  ],
  [
    "11:45  Follow-up actions",
    { th: "11:45  วางแผนติดตามผล", zh: "11:45  确定后续行动" },
  ],
  [
    "Preparation: bring one question and one area where a local introduction would help.",
    {
      th: "เตรียมคำถาม 1 ข้อ และระบุ 1 เรื่องที่อยากให้ช่วยแนะนำผู้ติดต่อในพื้นที่",
      zh: "课前请准备一个问题，并想好希望通过引荐当地人士解决的一件事。",
    },
  ],
  [
    "Sample document for the C2T Portal preview.",
    { th: "เอกสารตัวอย่างสำหรับ C2T Portal", zh: "C2T Portal 演示文档。" },
  ],
]);

export function programmeText(value: string, language: Language) {
  if (!isMemberDemo || language === "en") return value;
  return fixtureText.get(value)?.[language] ?? value;
}
