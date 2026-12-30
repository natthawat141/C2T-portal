import { useI18n } from "@/i18n";
import type { Language } from "@/api/types";
const copy = {
  newCircle: ["สร้างกลุ่มย่อย", "New group", "新建小组"],
  close: ["ปิด", "Close", "关闭"],
  name: ["ชื่อกลุ่ม", "Group name", "小组名称"],
  example: ["เช่น นัดพบหลังเลิกเรียน", "e.g. Dinner after class", "例如，课后聚餐"],
  invite: ["เชิญเพื่อนร่วมรุ่น", "Invite classmates", "邀请同学"],
  findPeople: ["ค้นหาชื่อ", "Search names", "搜索姓名"],
  noResults: [
    "ไม่พบเพื่อนร่วมรุ่นที่เชิญได้",
    "No classmates found",
    "未找到可邀请的同学",
  ],
  consent: [
    "ผู้รับต้องตอบรับก่อนจึงจะเห็นข้อความใหม่ในกลุ่ม",
    "Invitees see new messages only after they accept.",
    "受邀者接受邀请后才能看到新消息。",
  ],
  sendInvites: ["ส่งคำเชิญ {n} คน", "Invite {n}", "邀请 {n} 人"],
  invitation: ["คำเชิญเข้าร่วมกลุ่ม", "Group invitation", "小组邀请"],
  hidden: ["ข้อความถูกซ่อน", "Message hidden", "消息已隐藏"],
  you: ["คุณ · ", "You · ", "你 · "],
  unread: ["ยังไม่อ่าน", "Unread", "未读"],
  openSample: ["เปิดแชตสมาชิกสาธิต", "Try the demo inbox", "打开演示聊天"],
  loading: ["กำลังเปิดแชต…", "Opening chats…", "正在打开聊天…"],
  inbox: ["แชต", "Chats", "聊天"],
  cohort: ["รุ่น {n}", "Class {n}", "第 {n} 期"],
  searchChats: ["ค้นหาห้องแชต", "Search chats", "搜索聊天"],
  searchBy: [
    "ค้นหาชื่อผู้ดูแลหรือชื่อกลุ่ม",
    "Search for your RM or a group",
    "搜索客户经理或群聊",
  ],
  all: ["ทั้งหมด", "All", "全部"],
  myRm: ["ผู้ดูแลของฉัน", "My RM", "我的客户经理"],
  myGroups: ["กลุ่มของฉัน", "My groups", "我的小组"],
  caughtUp: ["อ่านครบแล้ว", "All caught up", "没有未读消息"],
  noMatch: ["ไม่พบห้องที่ค้นหา", "No matching chats", "没有匹配的聊天"],
  empty: ["ยังไม่มีห้องที่เปิดให้คุย", "No chats available yet", "暂无可用的聊天"],
  calendar: [
    "กำหนดการและบริการสมาชิก",
    "Schedule and member services",
    "日程与会员服务",
  ],
  noAccess: [
    "ห้องนี้ไม่เปิดให้คุณเข้าถึงแล้ว",
    "You no longer have access to this chat",
    "您已无权访问此聊天",
  ],
  back: ["กลับไปที่แชต", "Back to chats", "返回聊天"],
  choose: ["เลือกห้องเพื่อเริ่มคุย", "Choose a chat", "选择聊天"],
  start: [
    "ส่งข้อความถึงผู้ดูแลหรือเพื่อนในกลุ่มของคุณ",
    "Talk to your RM or your classmates.",
    "给客户经理或同学发消息。",
  ],
  formats: [
    "รูป JPG, PNG, WebP และเอกสาร PDF, Word, Excel, PowerPoint ไม่เกิน 20 MB · วิดีโอ MP4, MOV, WebM ไม่เกิน 50 MB",
    "JPG, PNG, WebP, PDF, Word, Excel or PowerPoint up to 20 MB · MP4, MOV or WebM up to 50 MB",
    "JPG、PNG、WebP、PDF、Word、Excel、PowerPoint 文件上限 20 MB，MP4、MOV、WebM 视频上限 50 MB",
  ],
  photo: ["รูปภาพ", "Photo", "图片"],
  clip: ["วิดีโอ", "Video", "视频"],
  document: ["ไฟล์", "File", "文件"],
  sticker: ["สติกเกอร์", "Sticker", "贴纸"],
  videoError: [
    "เล่นวิดีโอบนอุปกรณ์นี้ไม่ได้ แตะไฟล์เพื่อดาวน์โหลด",
    "Cannot play this video here. Tap the file to download it.",
    "此设备无法播放该视频，点按文件下载。",
  ],
  video: ["เปิดวิดีโอ", "Play video", "播放视频"],
  deal: ["เรื่องธุรกิจของฉัน", "Business enquiries", "我的商务咨询"],
  sharedNotice: [
    "เฉพาะคุณ RM และ BD ผู้รับเรื่อง เห็นข้อความในห้องนี้",
    "Only you, your RM and the assigned BD can see these messages.",
    "仅您、您的客户经理和负责此事的商务专员可见。",
  ],
  backList: ["กลับรายการแชต", "Back to chat list", "返回聊天列表"],
  reviewNotice: [
    "ผู้ดูแลระบบหลักตรวจอ่านแชตนี้ได้เพื่อดูแลคุณภาพบริการ ทุกครั้งที่เปิดตรวจจะมีบันทึก",
    "Root administrators may review this chat for service quality. Each review is logged.",
    "主管理员可为保障服务质量查阅此对话，每次查阅均有记录。",
  ],
  direct: ["ผู้ดูแลประจำตัว · RM", "Relationship manager", "专属客户经理"],
  invited: ["กำลังเชิญคุณเข้ากลุ่ม", "You’ve been invited", "您收到了小组邀请"],
  count: ["{n} คน", "Members · {n}", "{n} 人"],
  managed: [" · ดูแลโดย ", " · Managed by ", " · 群管理员 "],
  info: ["ข้อมูลกลุ่ม", "Group details", "群聊信息"],
  joinPrompt: ["เข้าร่วม {group} หรือไม่", "Join {group}?", "加入「{group}」吗？"],
  joinTerms: [
    "เมื่อเข้าร่วม คุณจะเห็นข้อความนับจากเวลาที่ตอบรับ",
    "You’ll see messages sent after you join.",
    "加入后仅可查看加入后的消息。",
  ],
  join: ["เข้าร่วมกลุ่ม", "Join group", "加入小组"],
  decline: ["ปฏิเสธ", "Decline", "拒绝"],
  pinned: ["ปักหมุด", "Pinned", "置顶"],
  history: ["ประวัติแชต", "Chat history", "聊天记录"],
  startDirect: [
    "พิมพ์ข้อความถึงผู้ดูแลได้เลย",
    "Send a message to your RM",
    "给客户经理发消息",
  ],
  startGroup: ["เริ่มบทสนทนาในกลุ่ม", "Start a group conversation", "发起群聊"],
  staff: ["ทีมงาน", "Staff", "工作人员"],
  hiddenPost: ["ข้อความนี้ถูกซ่อน", "This message is hidden", "此消息已隐藏"],
  options: ["ตัวเลือกข้อความจาก ", "Message options for ", "消息选项 · "],
  latest: ["ไปข้อความล่าสุด", "Jump to latest message", "跳转至最新消息"],
  leave: ["ออกจากกลุ่ม", "Leave group", "退出小组"],
  report: ["รายงานข้อความ", "Report message", "举报消息"],
  actions: ["จัดการข้อความ", "Message actions", "消息操作"],
  unmute: ["เปิดการแจ้งเตือน", "Turn notifications on", "开启通知"],
  mute: ["ปิดการแจ้งเตือน", "Mute notifications", "消息免打扰"],
  owner: ["เจ้าของกลุ่ม", "Group owner", "群主"],
  leaveWarning: [
    "คุณจะไม่สามารถเปิดข้อความและไฟล์ในกลุ่มนี้ได้อีก",
    "You’ll lose access to this group’s messages and files.",
    "退出后将无法查看该群的消息和文件。",
  ],
  confirmLeave: ["ยืนยันออกจากกลุ่ม", "Confirm and leave", "确认退出"],
  reply: ["ตอบกลับ", "Reply", "回复"],
  why: ["เหตุผลที่ให้ทีมตรวจสอบ", "What should our team review?", "请说明举报原因"],
  submitReport: ["ส่งรายงาน", "Submit report", "提交举报"],
  gone: [
    "ข้อความนี้ไม่พร้อมใช้งานแล้ว",
    "This message is no longer available.",
    "该消息已不可用。",
  ],
  readOnly: ["ห้องนี้อ่านได้อย่างเดียว", "This room is read-only.", "此群仅可阅读。"],
  mutedUntil: ["พักการโพสต์ถึง ", "Posting paused until ", "禁言至 "],
  memberOnly: [
    "เปิดได้เฉพาะบัญชีสมาชิกสาธิต",
    "Only demo members can access this chat.",
    "仅演示会员可访问此聊天。",
  ],
  pickDemo: [
    "เลือกบัญชีสมาชิกสาธิตเพื่อเปิดแชต",
    "Choose a demo member to open this chat.",
    "请选择演示会员以打开聊天。",
  ],
  changed: [
    "สลับบัญชีแล้ว กรุณาเปิดหน้านี้ใหม่",
    "Account changed. Please reopen this page.",
    "账号已切换，请重新打开此页面。",
  ],
  pickAgain: [
    "กรุณาเลือกไฟล์อีกครั้ง",
    "Please select the file again.",
    "请重新选择文件。",
  ],
  unavailable: [
    "เปิดไฟล์ไม่ได้ กรุณาตรวจสิทธิ์ในห้องนี้",
    "File unavailable. Check your access to this chat.",
    "无法打开文件，请检查聊天访问权限。",
  ],
  saveError: [
    "บันทึกไม่สำเร็จ โปรดลองอีกครั้ง",
    "Couldn’t save. Please try again.",
    "保存失败，请重试。",
  ],
  lang: ["ภาษา", "Language", "语言"],
  mainRoom: ["ห้องหลัก", "Class chat", "班级群聊"],
  classRoom: ["กลุ่มเรียน", "Study group", "学习小组"],
  circle: ["กลุ่มย่อย", "Member group", "会员小组"],
  image: ["แตะเพื่อเปิดรูป", "Open image", "查看图片"],
  download: ["ดาวน์โหลด", "Download", "下载"],
} as const;
const index = { th: 0, en: 1, zh: 2 } as const;
const strings = (language: Language) =>
  Object.fromEntries(
    Object.entries(copy).map(([key, text]) => [key, text[index[language]]]),
  ) as Record<keyof typeof copy, string>;
const translations = {
  th: strings("th"),
  en: strings("en"),
  zh: strings("zh"),
};
export const locale = { th: "th-TH", en: "en-GB", zh: "zh-CN" };
export function useChatLabels() {
  const { language, setLanguage } = useI18n();
  return {
    l: translations[language],
    language,
    setLanguage,
    region: locale[language],
  };
}
export function serviceMessage(key: keyof typeof copy) {
  const lang = document.documentElement.lang;
  return translations[lang === "en" || lang === "zh" ? lang : "th"][key];
}
