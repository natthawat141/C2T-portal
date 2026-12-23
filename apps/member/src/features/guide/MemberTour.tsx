import { officeMode, memberGuide } from "@/api/officeSession";
import {
  Tour,
  type Stop,
  type Transport,
  type Exercise,
} from "@c2t/guide/tour";
import { sendGuide, sqliteMode } from "@c2t/api-client";
import { useLocation, useNavigate } from "react-router";
import { translateGuide } from "@/i18n/guide";
import { useI18n } from "@/i18n";
import "./member-tour.css";

const send: Transport = (mark) =>
  officeMode ? memberGuide(mark) : sendGuide("/onboarding/guide", mark);
const top = "main h1, main h2";
const nav = (href: string) => 'nav a[href="' + href + '"]';
export default function MemberTour({ scope }: { scope: string }) {
  const { language } = useI18n();
  const t = translateGuide(language);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const home = pathname === "/home";
  const schedule = t("นัดถัดไปและกิจกรรม", "Schedule and events", "日程和活动");
  const card = t("บัตรผู้เรียน", "Student card", "学员证");
  const qr = t("เช็กชื่อหน้างาน", "Check in", "现场签到");
  const rm = t("ติดต่อทีมดูแล", "Contact your RM", "联系客户经理");
  const learn = t("การเรียนและผลของฉัน", "Learning and results", "学习与成绩");
  const steps: Stop[] = [
    {
      target: nav("/programme"),
      title: schedule,
      text: t(
        "เปิดตารางเพื่อดูวัน เวลา สถานที่ และแผนที่ของนัดถัดไป",
        "Open the schedule for your next session, time, venue and map.",
        "在日程中查看下一课的时间、地点和地图。",
      ),
    },
    {
      target: '.member-top-bar a[href="/account/qr"]',
      title: qr,
      text: t(
        "เมื่อถึงงาน แตะ QR ของฉัน แล้วเลือกเช็กชื่อ ตรวจชื่อนัดก่อนให้เจ้าหน้าที่สแกน",
        "At the venue open My QR code, select Check-in and verify the session before showing staff.",
        "到场后打开我的二维码，选择签到。请核对场次再向工作人员出示。",
      ),
    },
    {
      target: nav(sqliteMode ? "/support" : "/chats"),
      title: rm,
      text: sqliteMode
        ? t(
            "เปิดช่วยเหลือเพื่อถามทีมหลักสูตรและติดตามคำตอบ",
            "Open Help for programme support and replies.",
            "打开帮助联系课程团队并查看回复。",
          )
        : t(
            "เปิดแชตแล้วเลือกห้องทีมดูแลเพื่อคุยกับ RM ตรวจผู้รับก่อนส่งเรื่องส่วนตัว",
            "Open Chats and choose Member care to speak with your RM. Check the recipient before sending private details.",
            "打开聊天，选择会员服务与客户经理沟通。发送私人信息前请确认收件人。",
          ),
    },
    {
      target: nav("/account"),
      title: card,
      text: t(
        "กดเมนู ฉัน เพื่อหาบัตรผู้เรียน",
        "Open Me to find your student card.",
        "点按“我”查找学员证。",
      ),
      hit: true,
    },
    {
      target: 'main a[href="/account/card"]',
      title: card,
      text: t(
        "เปิดบัตรจากตรงนี้ ตรวจชื่อ รุ่น และรหัสผู้เรียน",
        "Open your card here to verify your name, class and student ID.",
        "从这里打开学员证，核对姓名、期次和学号。",
      ),
    },
    {
      target: nav("/programme"),
      title: learn,
      text: t(
        "กดตารางเพื่อดูข้อมูลการเรียนของคุณ",
        "Open Schedule to find your learning details.",
        "点按日程查看学习详情。",
      ),
      hit: true,
    },
    {
      target: sqliteMode ? top : 'main a[href="/programme?learning=1"]',
      title: learn,
      text: sqliteMode
        ? t(
            "เปิดคาบที่เกี่ยวข้องเพื่อตรวจเวลาและแบบประเมินที่เปิดอยู่",
            "Open a session to check its time and available feedback.",
            "打开对应课程查看时间和可填写的问卷。",
          )
        : t(
            "เปิดการเรียนเพื่อดูแบบประเมิน ประวัติการเข้าเรียน และผลที่ประกาศแล้ว",
            "Open Learning for feedback, attendance and published results.",
            "打开学习，查看问卷、出勤记录和已公布的成绩。",
          ),
    },
  ];
  const intro = home
    ? steps
    : [
        {
          target: nav("/home"),
          title: t("เริ่มที่หน้าหลัก", "Start at Home", "从首页开始"),
          text: t("กดหน้าหลักเพื่อเริ่มทัวร์", "Tap Home to start.", "点按首页开始。"),
          hit: true,
        },
        ...steps,
      ];
  const pages: Record<string, Stop[]> = {
    "/home": [
      {
        target:
          "main .home-appointment-actions a, main .home-shortcuts a, main .home-care, main h1",
        title: schedule,
        text: t(
          "แตะนัดเพื่ออ่านเวลาและสถานที่ ถ้ายังไม่มีนัดให้เปิดตาราง",
          "Open the next appointment to check its time and venue. If none is shown, check Schedule.",
          "打开下一场活动查看时间和地点。若没有活动，请查看日程。",
        ),
      },
      steps[1],
      steps[2],
    ],
    "/account": [
      steps[4],
      { ...steps[1], target: 'main a[href="/account/qr"]' },
      {
        target: 'main a[href="/account/guide"]',
        title: t("ค้นหาวิธีใช้", "Find instructions", "查找说明"),
        text: t(
          "ค้นหาตามเรื่องที่ต้องการ เช่น QR หรือบัตร",
          "Search by topic, such as QR or card.",
          "搜索主题，如二维码或学员证。",
        ),
      },
    ],
    "/programme": [
      {
        target: top,
        title: schedule,
        text: t(
          "ตรวจช่วงวันที่แล้วแตะนัดเพื่ออ่านสถานที่และเวลาไทย",
          "Check the date range. Open a session for the venue and Thailand time.",
          "检查日期范围，打开场次查看地点和泰国时间。",
        ),
      },
      steps[6],
    ],
    "/programme/reflection": [
      {
        target: "main textarea, main h1",
        title: t("แบบประเมินหลังเรียน", "Session feedback", "课后反馈"),
        text: t(
          "ตรวจชื่อคาบ เลือกคะแนน และเขียนข้อเสนอแนะ ตรวจคำตอบก่อนส่ง",
          "Check the session, choose a rating and add feedback. Review before sending.",
          "核对课程、评分并填写建议。提交前请复核。",
        ),
      },
    ],
    "/chats": [
      {
        target: "main input",
        title: rm,
        text: t(
          "ค้นหาห้องทีมดูแลก่อนส่งข้อความส่วนตัว",
          "Find Member care before sending private details.",
          "发送私人信息前请找到会员服务。",
        ),
      },
      {
        target: 'main a[href="/support"]',
        title: t("ขอให้ช่วยติดตาม", "Request follow-up", "请求跟进"),
        text: t(
          "หากเรื่องนี้ต้องมีผู้รับผิดชอบ ให้เปิดศูนย์ช่วยเหลือ",
          "Open the Help Center if someone needs to track your request.",
          "如需专人跟进，请打开帮助中心。",
        ),
      },
    ],
    "/support": [
      {
        target: "main h1",
        title: rm,
        text: t(
          "เลือกคำขอใหม่เพื่อให้ทีมติดตาม ตรวจเรื่องเดิมก่อนส่งซ้ำ",
          "Open a new request for follow-up. Check existing requests before submitting again.",
          "如需跟进请新建请求，避免重复提交。",
        ),
      },
    ],
    "/events": [
      {
        target: top,
        title: schedule,
        text: t(
          "เปิดกิจกรรม ตรวจวันและสถานที่ เลือกตอบรับ แล้วตรวจสถานะคำตอบล่าสุด",
          "Open an event, verify the date and venue, RSVP and check your response.",
          "打开活动，核对时间地点后回复邀请并检查状态。",
        ),
      },
    ],
    "/group": [
      {
        target: top,
        title: t("กลุ่มของฉัน", "My group", "我的小组"),
        text: t(
          "ตรวจชื่อกลุ่มและสมาชิกปัจจุบันก่อนนัดพบ หากรายชื่อไม่ตรงให้แจ้งทีมดูแล",
          "Check your group and roster before meeting. Report errors to the team.",
          "见面前请核对小组与成员，有误请联系服务团队。",
        ),
      },
    ],
    "/programme/attendance": [
      {
        target: top,
        title: learn,
        text: t(
          "ตรวจวันที่และสถานะของแต่ละคาบ ถ้าไม่ตรงให้แจ้งชื่อคาบกับทีมดูแล",
          "Check each session date and status. Give the team the session name to report a correction.",
          "核对各场次日期与出勤状态。需更正请提供场次名称。",
        ),
      },
    ],
    "/account/card": [{ ...steps[4], target: "main h1,main h2,main img" }],
    "/account/qr": [{ ...steps[1], target: "main h1,main h2,main button" }],
    "/members": [
      {
        target: top,
        title: t("ค้นหาเพื่อน", "Find members", "查找会员"),
        text: t(
          "ค้นหาชื่อและตรวจรุ่นก่อนเปิดโปรไฟล์ ใช้เฉพาะข้อมูลที่สมาชิกเลือกแชร์",
          "Search by name and check the class. Respect the profile visibility chosen by members.",
          "按姓名搜索并核对期次。仅使用会员选择公开的信息。",
        ),
      },
    ],
    "/feed": [
      {
        target: top,
        title: t("ชุมชน", "Community", "社区"),
        text: t(
          "ตรวจว่าใครเห็นโพสต์ได้ก่อนแชร์ เรื่องส่วนตัวให้ส่งตรงถึง RM",
          "Check your audience before sharing. Send private matters directly to your RM.",
          "发布前请确认可见范围。私人事项请直接联系客户经理。",
        ),
      },
    ],
  };
  const practice: Exercise = {
    name: qr,
    steps: [
      {
        title: schedule,
        text: t(
          "พรุ่งนี้มีสองนัดชื่อเดียวกัน คุณจะเลือกอย่างไร",
          "Two sessions have the same name. Which do you open?",
          "明天有两场同名活动，如何选择？",
        ),
        choices: [
          t("ตรวจเวลาและสถานที่", "Match time and venue", "核对时间地点"),
          t("เลือกรายการแรก", "Always pick the first", "直接选第一场"),
        ],
        hint: t(
          "ชื่อซ้ำได้ ให้ดูเวลาและสถานที่ด้วย",
          "Match the venue and time, too.",
          "还需核对地点和时间。",
        ),
      },
      {
        title: qr,
        text: t(
          "ถึงงานแล้ว ต้องให้เจ้าหน้าที่สแกนรหัสใด",
          "At the venue, which QR should staff scan?",
          "到场后应该向工作人员出示哪个二维码？",
        ),
        choices: [
          t("เช็กชื่อของคาบนี้", "This session’s check-in code", "本场签到码"),
          t("เพิ่มเพื่อน", "Add friend", "添加好友"),
        ],
        hint: t(
          "รหัสเพิ่มเพื่อนไม่บันทึกการเข้าเรียน",
          "Adding friends does not record attendance.",
          "添加好友不会记录出勤。",
        ),
      },
    ],
    result: t(
      "ที่หน้างานจริง ให้ตรวจสถานะการเข้าเรียนหลังสแกนด้วย",
      "At the venue, verify your attendance after scanning.",
      "现场扫码后请确认出勤状态。",
    ),
  };
  return (
    <Tour
      member
      scope={"member-" + scope}
      lang={language}
      transport={send}
      disabled={!pages[pathname]}
      auto={home}
      title={t("รู้จักแอปสมาชิก", "Explore your member app", "了解会员应用")}
      welcome={t(
        "ลองดูนัด เช็กชื่อ หาบัตร ติดต่อ RM และดูผลการเรียน",
        "Find your schedule, check-in code, card, RM and learning results.",
        "查找日程、签到码、学员证、客户经理和学习成绩。",
      )}
      intro={intro}
      page={pathname.slice(1).replaceAll("/", "-")}
      here={pages[pathname] || []}
      practice={practice}
      guide={() => navigate("/account/guide", { state: { from: pathname } })}
      support={() => navigate("/support")}
    />
  );
}
