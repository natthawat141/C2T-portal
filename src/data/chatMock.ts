import loginEditorialPhoto from "@/assets/samples/login-editorial.png";
import type { Language } from "@/api/types";

export type ThreadKind =
  "concierge" | "cohort" | "subgroup" | "direct" | "announcement";

export interface ChatAttachment {
  id: string;
  type: "image" | "file";
  name: string;
  meta: string;
  url?: string;
}

export interface HelpTicketPayload {
  ticketId: string;
  category: string;
  subject: string;
  detail: string;
  status: string;
}

export interface ChatMessage {
  id: string;
  sender: "them" | "me" | "system";
  senderName: string;
  text: string;
  time: string;
  statusLabel?: string;
  recalled?: boolean;
  attachment?: ChatAttachment;
  ticket?: HelpTicketPayload;
}

export interface ChatThread {
  id: string;
  kind: ThreadKind;
  title: string;
  subtitle: string;
  pinned?: boolean;
  readOnly?: boolean;
  muted: boolean;
  unread: number;
  lastTime: string;
  avatarUrl?: string;
  emblem?: string;
  emblemTone?: "sapphire" | "soft";
  memberCountLabel: string;
  dateDivider: string;
  messages: ChatMessage[];
}

export function createInitialChatThreads(language: Language): ChatThread[] {
  const isEn = language === "en";
  const isZh = language === "zh";

  return [
    {
      id: "rm-concierge",
      kind: "concierge",
      title: isZh ? "会员关怀团队" : isEn ? "Member Concierge" : "ทีมดูแลสมาชิก",
      subtitle: isZh
        ? "专属顾问 · 随时为您提供协助"
        : isEn
          ? "Member concierge · Ready to assist"
          : "Member concierge · พร้อมช่วยเหลือคุณ",
      pinned: true,
      muted: false,
      unread: 2,
      lastTime: "09:15",
      emblem: "RM",
      emblemTone: "sapphire",
      memberCountLabel: isZh
        ? "1 对 1 专属会员服务 · 工作日及活动期间在线"
        : isEn
          ? "Dedicated 1:1 Care Team · Active during sessions"
          : "บริการดูแลส่วนตัว 1:1 · ทีมดูแล ChinThai RM",
      dateDivider: isZh
        ? "今天 · 12月7日"
        : isEn
          ? "Today · 7 Dec"
          : "วันนี้ · 7 ธ.ค.",
      messages: [
        {
          id: "rm-1",
          sender: "them",
          senderName: isZh
            ? "C2T 服务团队"
            : isEn
              ? "C2T Concierge"
              : "ทีมดูแล C2T",
          text: isZh
            ? "您好 Alex，请问有什么可以帮您安排或协调的吗？"
            : isEn
              ? "Hello Alex, is there anything our concierge team can assist you with today?"
              : "สวัสดีค่ะ คุณ Alex มีสิ่งใดให้เราช่วยดูแลไหมคะ",
          time: "10:24",
        },
        {
          id: "rm-2",
          sender: "me",
          senderName: "Alex Chen",
          text: isZh
            ? "想咨询下周商务参访的行程与参会安排。"
            : isEn
              ? "I'd like to inquire about next week's business site visit."
              : "อยากสอบถามเรื่องการเยี่ยมชมธุรกิจครับ",
          time: "10:26",
          statusLabel: isZh ? "已发送" : isEn ? "Sent" : "ส่งแล้ว",
        },
        {
          id: "rm-3",
          sender: "them",
          senderName: isZh
            ? "C2T 服务团队"
            : isEn
              ? "C2T Concierge"
              : "ทีมดูแล C2T",
          text: isZh
            ? "好的，我们可以立刻为您协调相关行程与对接人员，周六的活动方便出席吗？"
            : isEn
              ? "Certainly — we can coordinate that for you right away. Are you available for Saturday's session?"
              : "ได้เลยค่ะ เราช่วยประสานงานให้ได้ วันเสาร์นี้สะดวกเข้าร่วมกิจกรรมไหมคะ?",
          time: "10:28",
        },
      ],
    },
    {
      id: "cohort-01",
      kind: "cohort",
      title: isZh
        ? "ChinThai 第 1 期"
        : isEn
          ? "ChinThai Cohort 01"
          : "ChinThai รุ่นที่ 1",
      subtitle: isZh
        ? "第一期全体学员与导师群 · 62 位成员"
        : isEn
          ? "All Cohort 01 members & faculty · 62 members"
          : "กลุ่มหลักรุ่นที่ 1 · 62 สมาชิก",
      muted: false,
      unread: 2,
      lastTime: "08:42",
      emblem: "CT 01",
      emblemTone: "sapphire",
      memberCountLabel: isZh
        ? "62 位认证会员 · 第 1 期官方群"
        : isEn
          ? "62 verified members · Cohort 01"
          : "62 สมาชิกยืนยันตัวตน · รุ่นที่ 01",
      dateDivider: isZh
        ? "今天 · 12月7日"
        : isEn
          ? "Today · 7 Dec"
          : "วันนี้ · 7 ธ.ค.",
      messages: [
        {
          id: "c1-1",
          sender: "them",
          senderName: isZh
            ? "王先生 (Wang Li)"
            : isEn
              ? "Wang Li"
              : "คุณหวัง (Wang Li)",
          text: isZh
            ? "期待本周六在课程现场与各位见面！"
            : isEn
              ? "Looking forward to seeing everyone at Saturday's executive session!"
              : "เจอกันที่งานวันเสาร์นี้นะครับ ทุกท่าน",
          time: "08:42",
        },
      ],
    },
    {
      id: "group-a",
      kind: "subgroup",
      title: isZh
        ? "Group A · 研讨小组"
        : isEn
          ? "Group A · Study Group"
          : "Group A · กลุ่มย่อย",
      subtitle: isZh
        ? "6 位学员 · 1 位课程总监"
        : isEn
          ? "6 executives · 1 Programme Director"
          : "6 ผู้เรียน · 1 Programme Director",
      muted: false,
      unread: 0,
      lastTime: "10:32",
      emblem: "GA",
      emblemTone: "soft",
      memberCountLabel: isZh
        ? "6 位学员 · 1 位课程总监"
        : isEn
          ? "6 executives · 1 Programme Director"
          : "6 ผู้เรียน · 1 Programme Director",
      dateDivider: isZh
        ? "今天 · 12月7日"
        : isEn
          ? "Today · 7 Dec"
          : "วันนี้ · 7 ธ.ค.",
      messages: [
        {
          id: "ga-1",
          sender: "them",
          senderName: "Programme Director",
          text: isZh
            ? "周六小组闭门简报日程与参考文件已上传，请提前查阅。"
            : isEn
              ? "Saturday's roundtable schedule and briefing deck are attached below."
              : "กำหนดการกิจกรรมกลุ่มย่อยวันเสาร์และเอกสารประกอบการประชุมอยู่ในข้อความด้านล่างครับ",
          time: "10:30",
          attachment: {
            id: "att-pdf-1",
            type: "file",
            name: "C2T-Module-01-Executive-Briefing.pdf",
            meta: "PDF · 2.4 MB",
          },
        },
        {
          id: "ga-2",
          sender: "them",
          senderName: "Programme Director",
          text: isZh
            ? "上期闭门圆桌交流现场参考氛围。"
            : isEn
              ? "Venue atmosphere preview for our roundtable."
              : "บรรยากาศห้องรับรองสำหรับการประชุมกลุ่มย่อย",
          time: "10:31",
          attachment: {
            id: "att-img-1",
            type: "image",
            name: "executive-roundtable-lounge.png",
            meta: "Photo · 1.2 MB",
            url: loginEditorialPhoto,
          },
        },
        {
          id: "ga-3",
          sender: "me",
          senderName: "Alex Chen",
          text: isZh
            ? "收到，感谢安排。"
            : isEn
              ? "Received, thank you!"
              : "รับทราบครับ ขอบคุณครับ",
          time: "10:32",
          statusLabel: isZh ? "已发送" : isEn ? "Sent" : "ส่งแล้ว",
        },
      ],
    },
    {
      id: "direct-wangli",
      kind: "direct",
      title: "Wang Li",
      subtitle: isZh
        ? "私聊 · 第 1 期会员"
        : isEn
          ? "Direct chat · Cohort 01 Member"
          : "แชตส่วนตัว · สมาชิก รุ่น 01",
      muted: false,
      unread: 0,
      lastTime: isZh ? "昨天" : isEn ? "Yesterday" : "เมื่อวาน",
      emblem: "WL",
      emblemTone: "soft",
      memberCountLabel: isZh
        ? "经双方权限确认的会员私聊"
        : isEn
          ? "Member-to-member direct chat"
          : "การสนทนาส่วนตัวระหว่างสมาชิกตามสิทธิ์รุ่น",
      dateDivider: isZh ? "昨天" : isEn ? "Yesterday" : "เมื่อวาน",
      messages: [
        {
          id: "wl-1",
          sender: "them",
          senderName: "Wang Li",
          text: isZh
            ? "感谢您的引荐与建议，希望下周有机会进一步探讨合作。"
            : isEn
              ? "Thank you for the warm introduction. Let's catch up next week on the cross-border venture."
              : "ขอบคุณสำหรับการแนะนำครับ ไว้พบกันสัปดาห์หน้าเพื่อหารือเพิ่มเติม",
          time: "16:18",
        },
      ],
    },
    {
      id: "announcements",
      kind: "announcement",
      title: isZh
        ? "课程公告"
        : isEn
          ? "Programme Announcements"
          : "ประกาศหลักสูตร",
      subtitle: isZh
        ? "官方通知频道 · 仅管理员发布"
        : isEn
          ? "Official updates · Read-only channel"
          : "ประกาศอย่างเป็นทางการ · อ่านอย่างเดียว",
      readOnly: true,
      muted: false,
      unread: 0,
      lastTime: isZh ? "昨天" : isEn ? "Yesterday" : "เมื่อวาน",
      emblem: "CT",
      emblemTone: "sapphire",
      memberCountLabel: isZh
        ? "官方重要通知频道（只读）"
        : isEn
          ? "Official broadcast channel (Read-only)"
          : "ช่องประกาศสำคัญจากทีมบริหารหลักสูตร (อ่านอย่างเดียว)",
      dateDivider: isZh ? "昨天" : isEn ? "Yesterday" : "เมื่อวาน",
      messages: [
        {
          id: "an-1",
          sender: "them",
          senderName: "ChinThai Program Office",
          text: isZh
            ? "下周课程与商务参访日程已更新：周六 09:30 于 Park Hyatt 集合，若需车辆协调请联系您的专属顾问。"
            : isEn
              ? "Next week's executive schedule is live: Saturday 09:30 at Park Hyatt. Contact your Member Concierge for chauffeur arrangements."
              : "กำหนดการกิจกรรมถัดไป: วันเสาร์ เวลา 09:30 น. ณ Park Hyatt หากต้องการให้ทีมดูแลประสานงานเรื่องการเดินทาง สามารถแจ้งผ่านห้องทีมดูแลสมาชิกได้โดยตรงค่ะ",
          time: "14:00",
        },
      ],
    },
  ];
}
