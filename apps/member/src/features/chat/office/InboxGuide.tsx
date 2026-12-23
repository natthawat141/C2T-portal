import { Guide, GuideDialog, type Lesson } from "@c2t/guide";
import type { OfficeData } from "@c2t/types/office";
import { translateGuide } from "@/i18n/guide";
import { useChatLabels } from "./labels";
import { portalPath } from "./service";

export default function InboxGuide({
  data,
  close,
  select,
  create,
}: {
  data: OfficeData;
  close: () => void;
  select: (id: string) => void;
  create: () => void;
}) {
  const { language, l } = useChatLabels();
  const t = translateGuide(language);
  const direct = data.chat?.threads.find(
    (r) => r.kind === "direct" && !r.restricted,
  );
  const lessons: Lesson[] = [];
  const group = t("แชตและกลุ่ม", "Chats and groups", "聊天与小组");
  const service = t("กิจกรรมและบริการ", "Events and services", "活动与服务");
  const route = (tab: string) => () => location.assign(portalPath(data, tab));
  if (direct)
    lessons.push({
      id: "rm",
      group,
      title: t("คุยกับ RM โดยตรง", "Message your RM", "联系客户经理"),
      terms: "ผู้ดูแล ขอความช่วยเหลือ",
      steps: [
        t(
          "เลือกชื่อในส่วนผู้ดูแลของฉัน ตรวจชื่อผู้รับก่อนพิมพ์",
          "Under My RM, select your RM and check the recipient.",
          "在我的客户经理下选择联系人，核对姓名。",
        ),
        t(
          "พิมพ์ในช่องด้านล่างแล้วกดส่ง คุยทั่วไปได้โดยไม่ต้องเปิดเคส",
          "Type at the bottom and send. Everyday chats do not need a case.",
          "在下方输入后发送。日常交流无需提交服务请求。",
        ),
        t(
          "ถ้าส่งไม่สำเร็จ ให้ตรวจการเชื่อมต่อและสถานะข้อความก่อนลองใหม่",
          "If sending fails, check your connection and message status before retrying.",
          "发送失败时，请先检查网络和消息状态再重试。",
        ),
      ],
      outcome: t(
        "ตรวจว่าข้อความอยู่ในห้องของ RM",
        "Look for your message in the RM conversation.",
        "确认消息出现在客户经理的对话中。",
      ),
      exercise: [
        t(
          "ควรส่งเบอร์ติดต่อในห้องใด",
          "Where should you send your phone number?",
          "应在哪里发送您的电话号码？",
        ),
        l.myRm,
        t("ห้องหลักประจำรุ่น", "Class group", "班级群"),
        t(
          "ห้องรวมมีผู้รับหลายคน",
          "Several people can see a group chat.",
          "群内其他人也可看到消息。",
        ),
      ],
      action: t("เปิดแชตกับ RM", "Open RM chat", "打开客户经理对话"),
      open: () => {
        close();
        select(direct.id);
      },
    });
  lessons.push({
    id: "rooms",
    group,
    title: t(
      "ค้นหาห้องและรับคำเชิญเข้ากลุ่ม",
      "Find chats and respond to invitations",
      "查找聊天并回复邀请",
    ),
    steps: [
      t(
        "เลือก ทั้งหมด แล้วค้นหาด้วยชื่อห้อง หากหาไม่เจอให้ล้างคำค้น",
        "Select All and search by group name. Clear the search if needed.",
        "选择全部，按群名搜索。若找不到，请清除搜索内容。",
      ),
      t(
        "เปิดห้องจากกลุ่มของฉัน ตรวจชื่อกลุ่มก่อนตอบรับหรือปฏิเสธคำเชิญ",
        "Open a room under My groups and verify the name before accepting or declining an invitation.",
        "在我的小组中打开群聊，核对组名后再接受或拒绝邀请。",
      ),
    ],
    outcome: t(
      "เมื่อรับคำเชิญกลุ่มย่อยแล้ว คุณจะเห็นข้อความใหม่หลังเข้าร่วม",
      "You can see new messages sent after joining a member group.",
      "接受小组邀请后，可以看到加入后的新消息。",
    ),
    exercise: [
      t(
        "เมื่อได้คำเชิญ คุณเข้ากลุ่มแล้วหรือยัง",
        "Does an invitation make you a group member?",
        "收到邀请就已加入小组吗？",
      ),
      t("ยัง ต้องตอบรับก่อน", "No, I need to accept it", "还需接受邀请"),
      t("เข้าแล้วทันที", "Yes, automatically", "自动加入"),
      t(
        "ตรวจชื่อกลุ่มก่อนตอบรับ",
        "Check the group before accepting.",
        "接受前请核对组名。",
      ),
    ],
    action: t("ดูห้องทั้งหมด", "View all chats", "查看全部聊天"),
    open: () => {
      close();
      select("");
    },
  });
  if (data.chat?.allowCircles)
    lessons.push({
      id: "circles",
      group,
      title: l.newCircle,
      steps: [
        t(
          "แตะไอคอนเขียนข้างตัวเลือกภาษา ตั้งชื่อกลุ่ม",
          "Choose the compose icon next to the language picker and name your group.",
          "点击语言选项旁的撰写图标，输入小组名称。",
        ),
        t(
          "ค้นหาและเลือกเพื่อนร่วมรุ่น ตรวจรายชื่อก่อนส่งคำเชิญ",
          "Find and select classmates. Check the list before sending invitations.",
          "搜索并选择同学，发送邀请前核对名单。",
        ),
      ],
      outcome: t(
        "เพื่อนต้องตอบรับก่อนจึงจะเห็นข้อความใหม่",
        "Invitees must accept to see new messages.",
        "同学接受邀请后才能看到新消息。",
      ),
      exercise: [
        t(
          "ควรตรวจอะไรก่อนเชิญ",
          "What should you check before inviting people?",
          "邀请前应核对什么？",
        ),
        t("ชื่อกลุ่มและผู้รับ", "Group name and recipients", "组名和收件人"),
        t("จำนวนข้อความที่ยังไม่อ่าน", "Unread count", "未读消息数"),
        t(
          "ตรวจชื่อเพื่อนที่เลือกไว้",
          "Verify the classmates you selected.",
          "请核对所选同学。",
        ),
      ],
      action: t("เปิดแบบฟอร์มสร้างกลุ่ม", "Open group form", "打开新建小组表单"),
      open: () => {
        close();
        create();
      },
    });
  lessons.push({
    id: "schedule",
    group: service,
    title: t("ตอบรับนัดและเช็กชื่อ", "RSVP and check in", "回复邀请与签到"),
    terms: "QR แผนที่",
    steps: [
      t(
        "แตะ กำหนดการและบริการสมาชิก ที่ท้ายรายชื่อแชต",
        "Open Schedule and member services below the chat list. The destination is in Thai.",
        "点击聊天列表底部的日程与会员服务。目标页面为泰语。",
      ),
      t(
        "ตรวจเวลา สถานที่ และแผนที่ เลือกคำตอบในกิจกรรมที่ยังเปิดรับ",
        "Review the venue and time, then respond to an open invitation under กำหนดการ.",
        "在「กำหนดการ」中核对时间和地点，回复开放中的邀请。",
      ),
      t(
        "ที่งาน แสดง QR ของนัดนั้นเมื่อเปิดเช็กชื่อ",
        "Show the session QR code to staff when check-in opens.",
        "签到开放后向工作人员出示该场次的二维码。",
      ),
    ],
    outcome: t(
      "ตรวจคำตอบรับและผลการเช็กชื่อแยกกัน",
      "Check your RSVP and attendance separately.",
      "分别核对邀请回复与签到结果。",
    ),
    exercise: [
      t(
        "QR เข้าเรียนจะใช้เมื่อใด",
        "When do you use the check-in code?",
        "什么时候使用签到码？",
      ),
      t("เมื่อเปิดรอบเช็กชื่อ", "When check-in is open", "开放签到时"),
      t("ตอนตอบรับคำเชิญ", "When replying to the invitation", "回复邀请时"),
      t(
        "ตอบรับล่วงหน้าได้ ส่วนเช็กชื่อทำที่งาน",
        "RSVP in advance and check in at the venue.",
        "可提前回复邀请，到场后再签到。",
      ),
    ],
    action: t("เปิดกำหนดการ", "Open schedule (Thai)", "打开日程（泰语）"),
    open: route("calendar"),
  });
  if (data.cohort.features.includes("surveys"))
    lessons.push({
      id: "survey",
      group: service,
      title: t("ตอบแบบสำรวจหลังเรียน", "Complete a survey", "填写课后问卷"),
      steps: [
        t(
          "เปิดกำหนดการและบริการสมาชิก เลือก การเรียน และแบบสำรวจของกิจกรรม",
          "Open การเรียน (Learning) and choose the survey for your session.",
          "打开「การเรียน」（学习），选择相应课程的问卷。",
        ),
        t(
          "ตอบข้อที่กำหนด เลือกติดต่อกลับเมื่อต้องการ แล้วตรวจทานก่อนส่ง",
          "Answer the required questions, choose whether to request a follow-up, then review and submit.",
          "完成必填项，按需选择回访，核对后提交。",
        ),
      ],
      outcome: t(
        "ตรวจว่าระบบยืนยันการส่งในรอบนั้น",
        "Check for a confirmation on that survey.",
        "确认该问卷显示提交成功。",
      ),
      exercise: [
        t(
          "อยากให้ทีมโทรกลับต้องทำอย่างไร",
          "How do you request a follow-up?",
          "如何请求团队回访？",
        ),
        t("เลือกขอให้ติดต่อกลับ", "Select the follow-up option", "勾选回访选项"),
        t("เพียงเปิดแบบสำรวจ", "Just open the survey", "只打开问卷"),
        t(
          "ให้เลือกคำขอแยกจากคำตอบ",
          "Select the option separately.",
          "请单独选择回访。",
        ),
      ],
      action: t("เปิดการเรียน", "Open learning (Thai)", "打开学习（泰语）"),
      open: route("learning"),
    });
  return (
    <GuideDialog close={close} language={language} member>
      <Guide
        language={language}
        scope={JSON.stringify(["inbox", data.context.id, data.context.cohort])}
        context={
          l.cohort.replace("{n}", String(data.cohort.number)) +
          " · " +
          data.cohort.label
        }
        lessons={lessons}
      />
    </GuideDialog>
  );
}
