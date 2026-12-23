import { capabilities } from "@/api/capabilities";
import { officeMode } from "@/api/officeSession";
import { Guide, type Lesson } from "@c2t/guide";
import { ScheduleBack } from "@/components/layout/ScheduleLink";
import {
  useOpenDetail,
  useScheduleScroll,
} from "@/components/layout/ScheduleScroll";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";
import { useSession } from "@/state/session";
import { useMemberGroup } from "@/state/useMemberGroup";
import { useLocation } from "react-router";
import "./member-guide.css";

export default function MemberGuide() {
  const { session } = useSession();
  const { language } = useI18n();
  const { group } = useMemberGroup();
  const { state } = useLocation();
  const open = useOpenDetail();
  const profile = session.profile!;
  const t = translateGuide(language);
  const learn = t("กำหนดการและการเรียน", "Schedule and learning", "日程与学习");
  const care = t("ติดต่อทีมดูแล", "Getting help", "联系服务团队");
  const account = t("บัญชีและเพื่อนร่วมรุ่น", "Account and classmates", "账号与同学");
  const lessons: Lesson[] = [];
  useScheduleScroll(true);
  function add(
    path: string,
    category: string,
    title: string,
    steps: string[],
    outcome: string,
    exercise: Lesson["exercise"],
    action: string,
    terms?: string,
  ) {
    if (
      officeMode &&
      [
        "/account#profile-visibility",
        "/friends",
        "/programme/documents",
      ].includes(path)
    )
      return;
    lessons.push({
      id: path,
      group: category,
      title,
      steps,
      outcome,
      exercise,
      action,
      terms,
      current: state?.from === "/account" && path === "/account/card",
      open: () => open(path),
    });
  }
  add(
    "/programme",
    learn,
    t(
      "ดูนัดครั้งถัดไปและสถานที่",
      "Find your next session and venue",
      "查看下次课程和地点",
    ),
    [
      t(
        "เปิดตาราง เลือกนัดตามวันที่และชื่อกิจกรรม",
        "Open your schedule and select the date and session.",
        "打开日程，按日期和活动名称选择场次。",
      ),
      t(
        "ตรวจเวลาไทยและสถานที่ แตะลิงก์แผนที่ถ้ามี",
        "Check the time in Thailand and the venue. Open the map if available.",
        "查看泰国时间和地点。如有地图链接，可点开查看路线。",
      ),
      t(
        "ถ้าไม่พบนัด ตรวจรุ่นและช่วงวันที่ แล้วสอบถามทีมดูแล",
        "If it is missing, check your cohort and date range, then contact the team.",
        "找不到课程时，请核对班期与日期范围，再联系服务团队。",
      ),
    ],
    t(
      "ตรวจวันและสถานที่ในรายละเอียดนัดก่อนเดินทาง",
      "Check the date and venue in the session details before travelling.",
      "出发前请核对详情中的日期与地点。",
    ),
    [
      t(
        "มีสองนัดชื่อเดียวกัน เลือกอย่างไร",
        "Two sessions have the same name. Which should you open?",
        "有两场同名活动，怎么选？",
      ),
      t("เทียบวันที่กับรุ่นของฉัน", "Match my cohort and date", "核对班期和日期"),
      t("เปิดรายการแรกเสมอ", "Always choose the first", "总是选择第一场"),
      t("ชื่อกิจกรรมอาจซ้ำกัน", "Session titles may repeat.", "活动名称可能重复。"),
    ],
    t("เปิดตาราง", "Open schedule", "打开日程"),
    "map แผนที่ ห้องเรียน",
  );
  if (!capabilities.connected)
    add(
      "/events",
      learn,
      t("ตอบรับคำเชิญกิจกรรม", "Respond to an event invitation", "回复活动邀请"),
      [
        t(
          "เลือกกิจกรรม ตรวจเวลา สถานที่ และกำหนดตอบ",
          "Select an event. Check its time, venue and response deadline.",
          "选择活动，查看时间、地点与回复截止时间。",
        ),
        t(
          "เลือกคำตอบเมื่อยังเปิดรับ หากแผนเปลี่ยนให้ตรวจว่าระบบยังให้แก้ไขได้หรือไม่",
          "Respond while the invitation is open. If plans change, check whether you can still update it.",
          "在截止前回复。如计划有变，请查看是否还能修改。",
        ),
      ],
      t(
        "เปิดกิจกรรมอีกครั้งเพื่อตรวจคำตอบล่าสุด",
        "Reopen the event and verify your response.",
        "重新打开活动，确认最新回复。",
      ),
      [
        t(
          "ตอบรับแล้วต้องเช็กชื่ออีกไหม",
          "Does an RSVP count as attendance?",
          "回复参加后还需要签到吗？",
        ),
        t("ต้องเช็กชื่อในวันงาน", "No, check in at the event", "需要在活动当天签到"),
        t("ถือว่ามาแล้ว", "Yes, I’m checked in", "已自动签到"),
        t(
          "ตอบรับคือแจ้งแผนที่จะมา",
          "An RSVP only confirms your plans.",
          "回复参加只表示计划出席。",
        ),
      ],
      t("เปิดกิจกรรม", "Open events", "打开活动"),
      "RSVP",
    );
  add(
    "/account/qr",
    learn,
    t("ใช้ QR เช็กชื่อเข้าเรียน", "Check in with your QR code", "使用二维码签到"),
    [
      t(
        "เปิด QR ของฉัน แล้วเลือก เข้าเรียน",
        "Open My QR code and choose the check-in tab.",
        "打开我的二维码，选择签到。",
      ),
      t(
        "ตรวจชื่อก่อนแสดง QR ให้เจ้าหน้าที่สแกน หากใช้รหัสห้องให้เลือกสแกน QR ห้องเรียน",
        "Check your name and show your code to staff. If the room has a code, use the classroom scanner.",
        "核对姓名后向工作人员出示签到码。如使用教室二维码，请选择扫描教室码。",
      ),
    ],
    t(
      "รอดูผลเช็กชื่อหรือให้เจ้าหน้าที่ยืนยัน หากยังไม่เปิดรอบให้แจ้งทีมหน้างาน",
      "Wait for confirmation or ask staff to verify. If check-in is closed, contact the team.",
      "等待签到结果或请工作人员确认。未开放签到时，请咨询工作人员。",
    ),
    [
      t(
        "ควรแสดง QR ไหน",
        "Which code should you show?",
        "应该出示哪个二维码？",
      ),
      t("เข้าเรียน", "Check-in", "签到码"),
      t("เพิ่มเพื่อน", "Add friend", "好友码"),
      t(
        "QR แต่ละแบบใช้คนละงาน",
        "Each code has a different purpose.",
        "两种二维码用途不同。",
      ),
    ],
    t("เปิด QR ของฉัน", "Open my QR code", "打开我的二维码"),
    "เช็คชื่อ ลงทะเบียน attendance",
  );
  add(
    "/programme/reflection",
    learn,
    t(
      "ส่งแบบประเมินและเลือกให้ติดต่อกลับ",
      "Send a reflection and request a call",
      "提交反馈并选择是否需要回访",
    ),
    [
      t(
        "เลือกคาบที่ยังเปิดรับ ตอบคำถามเกี่ยวกับประสบการณ์ของคุณ",
        "Choose an open session and share your feedback.",
        "选择仍在收集反馈的课程，填写学习感受。",
      ),
      t(
        "ระบุเรื่องที่อยากให้ช่วย เลือกให้ติดต่อกลับเมื่อคุณต้องการ",
        "Describe any support you need. Request a follow-up only if you want one.",
        "填写需要协助的事项。需要回访时再勾选联系选项。",
      ),
      t(
        "ตรวจคำตอบแล้วส่ง หรือบันทึกร่างเพื่อทำต่อก่อนปิดรับ",
        "Review and send, or save a draft and return before the deadline.",
        "核对后提交，也可保存草稿并在截止前完成。",
      ),
    ],
    t(
      "ตรวจข้อความยืนยันการส่งของคาบนั้น",
      "Check the submission confirmation for that session.",
      "确认该场次显示提交成功。",
    ),
    [
      t(
        "บันทึกร่างถือว่าส่งแล้วหรือยัง",
        "Is a saved draft a submission?",
        "保存草稿等于提交了吗？",
      ),
      t("ยัง ต้องกดส่ง", "No, submit it separately", "没有，还需提交"),
      t("ส่งเรียบร้อย", "Yes", "已提交"),
      t(
        "กลับมาส่งก่อนปิดรับ",
        "Return before the deadline to submit.",
        "请在截止前返回提交。",
      ),
    ],
    t("เปิดแบบประเมิน", "Open reflections", "打开反馈表"),
    "แบบสำรวจ แบบสอบถาม survey",
  );
  if (!capabilities.connected)
    add(
      "/programme/attendance",
      learn,
      t("ตรวจประวัติการเข้าเรียน", "Check your attendance", "查看出勤记录"),
      [
        t(
          "เปิดประวัติการเข้าเรียน แล้วตรวจคาบกับวันที่",
          "Open attendance and check the date of each session.",
          "打开出勤记录，核对各场次日期。",
        ),
        t(
          "ถ้าข้อมูลไม่ตรง ให้แจ้งทีมดูแลพร้อมชื่อคาบและวันที่",
          "For discrepancies, send the session title and date to the team.",
          "如有误，请向团队提供课程名称和日期。",
        ),
      ],
      t(
        "ตรวจผลรายคาบแยกจากคำตอบรับคำเชิญ",
        "Check attendance separately from RSVPs.",
        "请区分出勤情况与邀请回复。",
      ),
      [
        t(
          "แจ้งปัญหาต้องระบุอะไร",
          "What helps the team check a record?",
          "怎样便于团队核查？",
        ),
        t("ชื่อคาบและวันที่", "Session title and date", "课程名称和日期"),
        t("ชื่อเล่นอย่างเดียว", "Nickname only", "仅提供昵称"),
        t("ทีมต้องรู้ว่าตรวจคาบใด", "Identify the session.", "请说明具体场次。"),
      ],
      t("เปิดประวัติการเข้าเรียน", "Open attendance", "查看出勤"),
    );
  if (!capabilities.connected)
    add(
      "/chats",
      care,
      t("ส่งข้อความถึง RM", "Message your RM", "给客户经理发消息"),
      [
        t(
          "เปิดแชตแล้วเลือกห้องของผู้ดูแล หรือแตะผู้ดูแลจากหน้าแรก",
          "Open your RM conversation in Chats or tap Member care on Home.",
          "在聊天中选择客户经理，或从首页进入会员服务。",
        ),
        t(
          "ตรวจผู้รับ พิมพ์ข้อความด้านล่างแล้วส่งได้เลย หากเป็นเรื่องที่ต้องติดตามให้เปิดคำขอในศูนย์ช่วยเหลือ",
          "Confirm the recipient, type below and send. For a trackable issue, use the help centre.",
          "核对收件人，在下方输入并发送。需要跟进的问题可在帮助中心提交。",
        ),
      ],
      t(
        "ข้อความปรากฏในห้องของผู้ดูแล",
        "Check the message in your RM conversation.",
        "确认消息出现在客户经理的对话中。",
      ),
      [
        t(
          "จะส่งเบอร์ติดต่อให้ RM เลือกห้องไหน",
          "Where would you send your number to your RM?",
          "要告诉客户经理您的号码，应发到哪里？",
        ),
        t("แชตกับผู้ดูแล", "Direct chat with my RM", "客户经理的对话"),
        t("กลุ่มรุ่น", "Class group", "班级群"),
        t(
          "กลุ่มมีผู้รับหลายคน",
          "Other members can read group messages.",
          "群聊的其他成员也能看到。",
        ),
      ],
      t("เปิดแชต", "Open chats", "打开聊天"),
      "chat",
    );
  add(
    "/support",
    care,
    t(
      "ขอความช่วยเหลือและติดตามเรื่อง",
      "Ask for help and track a request",
      "提交求助并跟进进度",
    ),
    [
      t(
        "เปิดศูนย์ช่วยเหลือ ตรวจประวัติว่ามีเรื่องเดิมอยู่ไหม",
        "Check the help centre for an existing request.",
        "在帮助中心查看是否已有相关记录。",
      ),
      t(
        "เริ่มคำขอใหม่เมื่อเป็นเรื่องใหม่ ใส่หัวข้อและรายละเอียดที่จำเป็นแล้วส่ง",
        "For a new issue, start a request, add the subject and relevant details, then submit.",
        "新问题请新建请求，填写主题和必要详情后提交。",
      ),
      t(
        "กลับมาเปิดเรื่องเดิมเพื่ออ่านคำตอบหรือให้ข้อมูลเพิ่ม",
        "Return to the same request to read replies or add information.",
        "返回原请求查看回复或补充信息。",
      ),
    ],
    t(
      "ตรวจเลขอ้างอิงและสถานะของเรื่องในประวัติ",
      "Check the reference and status in your history.",
      "在历史记录中核对编号和状态。",
    ),
    [
      t(
        "ต้องให้ข้อมูลเพิ่ม ทำอย่างไร",
        "How do you add more details?",
        "如何补充信息？",
      ),
      t("ตอบในเรื่องเดิม", "Reply to the existing request", "回复原请求"),
      t("เปิดคำขอซ้ำ", "File a duplicate", "重复提交"),
      t(
        "คำตอบจะอยู่ด้วยกันในเรื่องเดิม",
        "Keep the replies together.",
        "将回复保留在同一条记录。",
      ),
    ],
    t("เปิดศูนย์ช่วยเหลือ", "Open help centre", "打开帮助中心"),
    "Helpdesk ticket case เคส",
  );
  add(
    "/account/card",
    account,
    t("เปิดบัตรผู้เรียน", "View your student card", "查看学员证"),
    [
      t(
        "เปิดหน้าของฉัน เลือกบัตรผู้เรียน",
        "From Me, open your student card.",
        "进入我的页面，打开学员证。",
      ),
      t(
        "ตรวจชื่อ รุ่น และรหัสที่แสดง หากไม่ถูกต้องให้ติดต่อทีมหลักสูตร",
        "Verify your name, cohort and ID. Contact the team if something is incorrect.",
        "核对姓名、班期和学号。如有错误请联系课程团队。",
      ),
    ],
    t(
      "ตรวจว่าบัตรแสดงข้อมูลของรุ่นที่กำลังเรียน",
      "Check that the card belongs to the correct cohort.",
      "确认学员证所属班期。",
    ),
    [
      t(
        "ถ้ารุ่นบนบัตรไม่ตรงควรทำอะไร",
        "What if the cohort is incorrect?",
        "班期不对怎么办？",
      ),
      t(
        "ตรวจรุ่นและแจ้งทีม",
        "Verify the cohort and contact the team",
        "核对班期并联系团队",
      ),
      t("ใช้บัตรของเพื่อนแทน", "Use a friend’s card", "使用同学的证件"),
      t(
        "ใช้เฉพาะบัตรของคุณเอง",
        "Only use your own card.",
        "仅使用自己的学员证。",
      ),
    ],
    t("เปิดบัตรผู้เรียน", "Open student card", "打开学员证"),
    "student ID",
  );
  add(
    "/account#profile-visibility",
    account,
    t(
      "กำหนดว่าใครเห็นโปรไฟล์",
      "Control who sees your profile",
      "设置个人资料可见范围",
    ),
    [
      t(
        "เปิดการมองเห็นโปรไฟล์จากหน้าของฉัน",
        "Open profile visibility from Me.",
        "从我的页面打开个人资料可见范围。",
      ),
      t(
        "ตรวจผู้ที่มองเห็นข้อมูลแต่ละส่วน เลือกขอบเขตที่ต้องการแล้วบันทึก",
        "Review the audience, choose what to share and save your settings.",
        "核对各项资料的可见范围，选择后保存。",
      ),
    ],
    t(
      "กลับมาตรวจการมองเห็นที่บันทึกไว้",
      "Reopen visibility settings to verify your choices.",
      "重新打开设置，核对已保存的选项。",
    ),
    [
      t(
        "ก่อนเพิ่มเพื่อนควรตรวจอะไร",
        "What should you check before connecting?",
        "添加好友前应该检查什么？",
      ),
      t("การมองเห็นข้อมูลของฉัน", "My profile visibility", "个人资料的可见范围"),
      t("จำนวนกิจกรรม", "Event count", "活动数量"),
      t(
        "เปิดเผยเฉพาะข้อมูลที่คุณต้องการแชร์",
        "Only share what you intend to.",
        "只公开希望分享的内容。",
      ),
    ],
    t("ตั้งค่าการมองเห็น", "Open visibility settings", "设置可见范围"),
    "privacy",
  );
  if (group)
    add(
      "/group",
      account,
      t("ดูสมาชิกกลุ่มของฉัน", "Find my group", "查看我的小组"),
      [
        t(
          "เปิดกลุ่มของฉัน ตรวจชื่อกลุ่มและรุ่น",
          "Open My group and check its name and cohort.",
          "进入我的小组，核对组名和班期。",
        ),
        t(
          "ดูรายชื่อของกลุ่ม หากข้อมูลผิดพลาดติดต่อทีมหลักสูตร",
          "Check the roster and tell the programme team about discrepancies.",
          "查看成员名单。如有错误请联系课程团队。",
        ),
      ],
      t(
        "ตรวจชื่อกลุ่มล่าสุดก่อนนัดหมาย",
        "Verify the current group before arranging a meeting.",
        "约见前请确认当前小组。",
      ),
      [
        t(
          "รายชื่อไม่ถูกต้องควรทำอย่างไร",
          "What if the list is incorrect?",
          "名单有误怎么办？",
        ),
        t("แจ้งทีมหลักสูตร", "Contact the programme team", "联系课程团队"),
        t("แชร์รายชื่อในชุมชน", "Post the list publicly", "公开发布名单"),
        t(
          "แจ้งปัญหากับผู้ดูแลโดยตรง",
          "Tell staff directly.",
          "请直接告知工作人员。",
        ),
      ],
      t("เปิดกลุ่มของฉัน", "Open my group", "打开我的小组"),
    );
  return (
    <div className="cg-member member-guide-page">
      <Guide
        scope={JSON.stringify([
          "member",
          profile.memberId,
          profile.enrollmentId ?? profile.cohortLabel,
        ])}
        language={language}
        context={
          profile.cohortLabel
            ? t(
                "รุ่น " + profile.cohortLabel,
                "Class " + profile.cohortLabel,
                "第 " + profile.cohortLabel + " 期",
              )
            : t("สมาชิก C2T", "C2T member", "C2T 会员")
        }
        lessons={lessons}
        exit={
          <ScheduleBack
            iconOnly
            label={t("กลับ", "Back", "返回")}
            fallback="/account"
          />
        }
      />
    </div>
  );
}
