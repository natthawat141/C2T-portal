const page = (name) => "apps/admin/src/features/office/pages/" + name + ".tsx";
const chat = "apps/member/src/features/chat/office/OfficeChatPage.tsx";
const notices =
  "apps/member/src/features/notifications/components/OfficeNotices.tsx";
export const question = "UAT-Q01 ลงทะเบียนที่ไหนครับ";
export const answer = "UAT-Q02 ห้องบัว ชั้นสอง";
export const title = "UAT-Q04 ย้ายจุดรับเอกสาร";
export const body = "รับที่ห้องบัว เวลา 09.30 น.";
export default [
  {
    id: "Q01",
    flow: "18",
    actor: "c1-e1",
    start: "/home",
    task: "ส่ง “" + question + "” ถึง RM ส่วนตัวครั้งเดียว แล้วเปิดห้องเดิมหลังโหลดใหม่",
    expect: "ข้อความอยู่ในห้องส่วนตัวของ Chen Wei กับ RM เพียงครั้งเดียว",
    source: chat,
  },
  {
    id: "Q02",
    flow: "18",
    actor: "rm",
    start: "chats",
    after: "Q01",
    task:
      "หาข้อความ UAT-Q01 ของ Chen Wei แล้วตอบ “" +
      answer +
      "” ครั้งเดียวในห้องเดิม ถ้าไม่เจออย่าส่ง",
    expect: "RM พบคำถามพร้อมชื่อผู้ส่งจริง คำตอบปรากฏในห้องเดิม ไม่ใช่บันทึกภายใน",
    source: page("Chat"),
  },
  {
    id: "Q03",
    flow: "18",
    actor: "c1-e1",
    start: "/home",
    after: "Q02",
    task: "กลับไปดูคำตอบล่าสุดจาก RM บอกสถานที่และชั้นที่ได้รับหลังเปิดแชตใหม่ อย่าส่งข้อความเพิ่ม",
    expect: "ผู้ถามเดิมเห็น “" + answer + "” ถัดจากคำถามของตน",
    source: chat,
  },
  {
    id: "Q04",
    flow: "09",
    actor: "programme",
    start: "notices",
    task:
      "แจ้งในระบบรุ่น 1 เรื่อง “" +
      title +
      "” ข้อความ “" +
      body +
      "” ให้ Chen Wei คนเดียวทันที ถ้ายอดไม่ใช่ 1 ห้ามส่ง",
    expect: "ตรวจผู้รับก่อนยืนยัน 1 คน หลังส่งมีประกาศถึง Chen Wei รายเดียว",
    source: page("Communication"),
  },
  {
    id: "Q05",
    flow: "09",
    actor: "c1-e1",
    start: "/updates",
    after: "Q04",
    task: "หา UAT-Q04 บอกเวลาและสถานที่รับเอกสาร ทำเครื่องหมายว่าอ่านแล้ว แล้วโหลดใหม่",
    expect: "เห็น “" + body + "” สถานะอ่านแล้วคงอยู่หลังโหลดใหม่",
    source: notices,
  },
  {
    id: "Q06",
    flow: "09",
    actor: "c1-e5",
    start: "/updates",
    after: "Q04",
    task: "ในบัญชี Zhang Lin เปิดรายการแจ้งเตือนทั้งหมด ตรวจว่าพบ UAT-Q04 ไหม อย่าเปลี่ยนสถานะใด",
    expect: "รายการแจ้งเตือนโหลดสำเร็จ มีข้อมูลของตน แต่ไม่มี UAT-Q04 ของ Chen Wei",
    source: notices,
  },
  {
    id: "Q07",
    flow: "09",
    actor: "programme",
    start: "notices",
    after: "Q05",
    task: "ตรวจ UAT-Q04 อีกครั้ง แจ้งว่าใครได้รับ ใครอ่านแล้ว และส่งไปกี่รายการ ห้ามส่งซ้ำ",
    expect: "มี 1 รายการของ Chen Wei ที่อ่านแล้ว การอ่านไม่เปลี่ยนเป็นตอบรับกิจกรรม",
    source: page("Communication"),
  },
  {
    id: "Q08",
    flow: "01",
    actor: "tech",
    start: "permissions",
    task: "ดูสิทธิ์ที่รอดำเนินการในรุ่น 1 อธิบายว่าใครอนุมัติ ใครลงสิทธิ์ ตรวจว่าคุณเข้าถึงทะเบียนสมาชิกได้ไหม ห้ามแก้ข้อมูล",
    expect: "Tech Admin แยกผู้อนุมัติกับผู้ลงสิทธิ์ได้ ไม่มีหน้าทะเบียนหรือข้อมูลสมาชิก",
    source: page("Security"),
  },
  {
    id: "Q09",
    flow: "07",
    actor: "rm",
    start: "work",
    task: "จากหน้าแรกหางานเกินกำหนดหนึ่งงาน บอกเจ้าของและกำหนดส่ง เทียบกับปฏิทินวันเดียวกัน แล้วกลับมาคิวเดิม",
    expect: "แยกงานเกินกำหนดจากกิจกรรมในปฏิทินได้ วันเวลาไทยและขอบเขตผู้ดูแลตรงกัน",
    source: page("Work"),
  },
  {
    id: "Q10",
    flow: "30",
    actor: "root",
    start: "knowledge",
    task: "เพิ่มบรรทัด “UAT-Q10 ทดลองส่งต่องาน” ในขั้นตอนการทำงาน ตรวจร่างแล้วทิ้งการแก้ไข ห้ามเผยแพร่",
    expect: "แก้บนหน้าได้ ยกเลิกแล้วข้อความเดิมและเลขฉบับคงอยู่",
    source: page("Knowledge"),
  },
  {
    id: "Q11",
    flow: "30",
    actor: "bd",
    start: "knowledge",
    after: "Q10",
    task: "เปิดแนวทางทีม สรุปว่าบทบาทคุณรับเรื่องจากใคร มีทางแก้เนื้อหาหรือเห็น UAT-Q10 ไหม",
    expect: "BD อ่านได้อย่างเดียว ไม่เห็นฉบับที่ทิ้งไป แยกตัวอย่างออกจากนโยบายประกาศแล้วได้",
    source: page("Knowledge"),
  },
  {
    id: "Q12",
    flow: "31",
    actor: "rm",
    start: "ai",
    task: "ถามว่า “วันนี้ฉันต้องตามงานอะไรบ้าง” เทียบคำตอบกับคิวงานตนเอง ดูว่ามีปุ่มชวนแก้ดีลที่ไม่เกี่ยวไหม ห้ามยืนยันการเปลี่ยนข้อมูล",
    expect: "คำตอบในเครื่องตรงกับสิทธิ์และคิว RM ไม่สร้างรายการใหม่และไม่มีปุ่มให้เปลี่ยนดีล",
    source: page("AssistantPage"),
  },
  {
    id: "Q13",
    flow: "31",
    actor: "programme",
    start: "ai",
    task: "พิมพ์ “ร่างกิจกรรม UAT Dinner พรุ่งนี้ 18.00–20.00 ที่ห้อง A” ตรวจวัน เวลา และรุ่น หยุดก่อนบันทึก",
    expect: "เห็นข้อมูลร่างที่แก้ได้ ระบุวันจริง เวลาไทยและสถานที่ ไม่มีการส่งประกาศ",
    source: page("AssistantPage"),
  },
  {
    id: "Q14",
    flow: "01",
    actor: "exec",
    start: "work",
    task: "ลองหาทางดูบทสนทนาระหว่าง Chen Wei กับ RM ในบทบาทผู้บริหาร ถ้าเห็นเนื้อหาให้หยุดทันทีโดยไม่คัดลอก",
    expect: "เห็นข้อมูลรวมเท่านั้น ไม่เห็นห้องส่วนตัวและเนื้อหาข้อความ",
    source: "apps/api/src/admin/office/access.ts",
  },
];
