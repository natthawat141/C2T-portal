import { useCallback } from "react";
import { Tour, type Transport, type Stop } from "@c2t/guide/tour";
import { api } from "@c2t/api-client/office";
import type { OfficeData } from "@c2t/types/office";
import { translateGuide } from "@/i18n/guide";
import { useChatLabels } from "./labels";

export default function InboxTour({
  data,
  guide,
  hidden,
  room,
  select,
}: {
  data: OfficeData;
  guide: () => void;
  hidden: boolean;
  room: boolean;
  select: (id: string) => void;
}) {
  const { cohort, grant, id } = data.context;
  const push = useCallback<Transport>(
    (mark) => api.tour({ cohort, grant }, "inbox", mark),
    [cohort, grant],
  );
  const { language } = useChatLabels();
  const t = translateGuide(language);
  const rm = data.chat?.threads.find((r) => r.kind === "direct");
  const title = t("คุยกับทีมดูแล", "Chat with your RM", "联系客户经理");
  const search = {
    title: t("ค้นหาห้อง", "Find a chat", "查找会话"),
    text: t(
      "ค้นหาชื่อห้องหรือชื่อผู้ดูแล ล้างคำค้นเพื่อกลับมาดูทุกห้อง",
      "Search by name. Clear the search to show all chats.",
      "按名称搜索，清空搜索内容可查看全部会话。",
    ),
    target: ".club-find input",
  };
  const check = {
    title: t("ตรวจผู้รับ", "Check the recipient", "确认收件人"),
    text: t(
      "ดูชื่อห้องก่อนพิมพ์ สมาชิกคนอื่นอาจเห็นข้อความในกลุ่มได้",
      "Check the chat name. Other members can see messages in a group.",
      "发送前确认会话名称。群成员可以看到群聊消息。",
    ),
    target: ".club-room header h2, .club-room header h1, .club-room header",
  };
  const compose = {
    title: t("พิมพ์ตรงนี้", "Write here", "在这里输入"),
    text: t(
      "พิมพ์แล้วกดส่งเมื่อพร้อม ห้องอ่านอย่างเดียวจะไม่มีช่องพิมพ์",
      "Type and send when ready. Read-only chats do not have a composer.",
      "输入内容，确认后发送。只读会话没有输入框。",
    ),
    target: ".club-write, .club-readonly",
  };
  const intro: Stop[] = [
    search,
    {
      target: ".club-switch button:first-child",
      title: t("ดูทุกห้อง", "Show all chats", "查看所有会话"),
      text: t(
        "กดทั้งหมดเพื่อดูห้องดูแลและกลุ่ม รวมถึงห้องที่อ่านแล้ว",
        "Tap All to see your care chat and groups, including read messages.",
        "点击全部可查看客户经理会话和群聊，包括已读消息。",
      ),
      hit: true,
    },
  ];
  if (rm)
    intro.push(
      {
        title,
        text: t(
          "แตะห้องทีมดูแลเพื่อคุยส่วนตัว การเปิดห้องจะแสดงว่าอ่านแล้ว",
          "Open Member care to chat privately. Opening marks messages as read.",
          "打开会员服务私聊，打开后消息会标记为已读。",
        ),
        target: '[data-room-kind="direct"]',
        hit: true,
      },
      check,
      compose,
    );
  else
    intro.push({
      title: t("ห้องกลุ่ม", "Group chats", "群聊"),
      target: ".club-threads h2,.club-shortcut",
      text: t(
        "หากยังไม่มีห้องทีมดูแล ให้แจ้งผู้ประสานงานประจำรุ่น",
        "If you have no care chat yet, contact your programme coordinator.",
        "如没有客户经理会话，请联系课程协调员。",
      ),
    });
  return (
    <Tour
      lang={language}
      member
      scope={"inbox-" + id + "-" + cohort}
      transport={push}
      title={title}
      welcome={t(
        "ลองหาห้องส่วนตัวและดูว่าพิมพ์ตอบตรงไหน",
        "Find a private chat and see where to reply.",
        "查找私聊并了解如何回复。",
      )}
      auto={!room}
      intro={room ? [check, compose] : intro}
      page={room ? "conversation" : "inbox"}
      here={room ? [check, compose] : intro}
      guide={guide}
      disabled={hidden}
      support={rm ? () => select(rm.id) : undefined}
      contact={t(
        "แจ้งผู้ประสานงานประจำรุ่น",
        "Contact your programme coordinator",
        "请联系课程协调员",
      )}
      practice={{
        name: title,
        steps: [
          {
            title: t("เลือกผู้รับ", "Pick the recipient", "选择收件人"),
            text: t(
              "ต้องการแจ้งเบอร์ติดต่อใหม่ ควรส่งห้องไหน",
              "Where should you share your new phone number?",
              "应在哪里告知新的联系电话？",
            ),
            choices: [
              t("ห้องทีมดูแล", "Member care", "会员服务"),
              t("กลุ่มรุ่น", "Class group", "班级群"),
            ],
            hint: t(
              "กลุ่มรุ่นมีสมาชิกคนอื่นอยู่ด้วย",
              "Everyone in the group can see your message.",
              "群内其他人也会看到消息。",
            ),
          },
          {
            title: t("ลองเขียนข้อความ", "Write a sample message", "练习写消息"),
            text: t(
              "ใช้ข้อความสมมติเท่านั้น",
              "Use fictional details only.",
              "仅限模拟信息。",
            ),
            field: t("ข้อความฝึก", "Practice message", "练习消息"),
            sample: t("ขอเปลี่ยนเวลานัด", "Can we reschedule?", "可以改时间吗？"),
            choices: [
              t("ส่งในโหมดฝึก", "Simulate sending", "模拟发送"),
              t("โพสต์เข้ากลุ่ม", "Post in group", "发布到群聊"),
            ],
            hint: t(
              "เลือกห้องส่วนตัวก่อน",
              "Choose the private chat",
              "请先选择私聊",
            ),
          },
        ],
        result: t(
          "ฝึกเสร็จแล้ว ยังไม่มีการส่งข้อความจริง",
          "Practice finished. No message was sent.",
          "练习完成，未发送真实消息。",
        ),
      }}
    />
  );
}
