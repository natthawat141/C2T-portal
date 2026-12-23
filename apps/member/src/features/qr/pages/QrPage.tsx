import { enrollmentWarning } from "@/i18n/enrollment";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import {
  CheckCircle2,
  GraduationCap,
  LockKeyhole,
  ScanLine,
  UserRoundPlus,
} from "lucide-react";
import { QrScanner, RollingQr, type Pass, type RollResult } from "@c2t/qr";
import { apiRequest, isLocalDemo, PortalApiError } from "@/api/portal";
import { useI18n } from "@/i18n";
import { useSession } from "@/state/session";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { ScheduleLink, ScheduleBack } from "@/components/layout/ScheduleLink";
import {
  useScheduleScroll,
  useOpenDetail,
} from "@/components/layout/ScheduleScroll";
import { SectionNav } from "@/components/layout/SectionNav";
import "./qr-page.css";

const copy = {
  th: {
    title: "QR ของฉัน",
    back: "กลับ",
    student: "เข้าเรียน",
    friend: "เพิ่มเพื่อน",
    show: "แสดง QR นี้ให้เจ้าหน้าที่เช็กชื่อ",
    share: "ให้เพื่อนร่วมรุ่นสแกนเพื่อส่งคำขอเป็นเพื่อน",
    scan: "สแกน QR ห้องเรียน",
    find: "สแกน QR เพื่อน",
    requests: "ดูคำขอเป็นเพื่อน",
    hidden: "คุณซ่อนโปรไฟล์อยู่",
    visibility: "หากต้องการเพิ่มเพื่อนด้วย QR ให้เปิดโปรไฟล์ให้สมาชิกเห็นก่อน",
    settings: "ตั้งค่าการมองเห็น",
    wrong: "กรุณาใช้ QR ห้องเรียนที่เจ้าหน้าที่เปิดให้",
    wrongFriend: "กรุณาใช้ QR จากหน้าเพิ่มเพื่อน",
    expired: "QR หมดอายุหรือใช้งานไม่ได้ กรุณาขอรหัสใหม่",
    own: "นี่คือ QR ของคุณเอง",
    unavailable: "คาบนี้ยังไม่เปิดเช็กชื่อ ปิดแล้ว หรือไม่มีชื่อคุณในคาบนี้ กรุณาติดต่อเจ้าหน้าที่",
    network: "เชื่อมต่อไม่ได้ กรุณาลองใหม่",
    demo: "เดโมนี้ยังไม่ได้เชื่อมกับห้องเรียนของเจ้าหน้าที่",
    cancel: "ยกเลิก",
    again: "สแกนอีกครั้ง",
    check: "ยืนยันเข้าเรียน",
    wait: "กำลังตรวจสอบ…",
    done: "เสร็จสิ้น",
    success: "เช็กชื่อสำเร็จ",
    existing: "มีผลเช็กชื่ออยู่แล้ว",
    another: "แสดง QR ใหม่",
    present: "มาเรียน",
    absent: "ขาดเรียน",
    late: "มาสาย",
    excused: "ลา",
  },
  en: {
    title: "My QR code",
    back: "Back",
    student: "Check in",
    friend: "Add friends",
    show: "Show this code to staff",
    share: "A classmate can scan to send a friend request",
    scan: "Scan class QR",
    find: "Scan a friend’s QR",
    requests: "View friend requests",
    hidden: "Your profile is hidden",
    visibility: "Make your profile visible to members to add friends by QR.",
    settings: "Profile visibility",
    wrong: "Scan the class QR displayed by staff.",
    wrongFriend: "Scan a code from Add friends.",
    expired: "This QR is invalid or has expired. Ask for a new code.",
    own: "This is your own QR code.",
    unavailable:
      "Check-in is closed or you are not on the class list. Contact staff.",
    network: "Unable to connect. Try again.",
    demo: "This preview is not connected to staff check-in.",
    cancel: "Cancel",
    again: "Scan again",
    check: "Confirm check-in",
    wait: "Checking…",
    done: "Done",
    success: "Checked in",
    existing: "Attendance already recorded",
    another: "Show a new QR",
    present: "Present",
    absent: "Absent",
    late: "Late",
    excused: "Excused",
  },
  zh: {
    title: "我的二维码",
    back: "返回",
    student: "上课签到",
    friend: "添加好友",
    show: "请向工作人员出示此码签到",
    share: "同学扫码后可向你发送好友申请",
    scan: "扫描课堂签到码",
    find: "扫描好友二维码",
    requests: "查看好友申请",
    hidden: "你的个人资料已隐藏",
    visibility: "若想扫码添加好友，请先将个人资料设为成员可见。",
    settings: "设置可见范围",
    wrong: "请扫描工作人员出示的课堂签到码",
    wrongFriend: "请扫描添加好友页面的二维码",
    expired: "二维码已过期或无效，请获取新码。",
    own: "这是你自己的二维码",
    unavailable: "签到未开放或你不在名单上，请联系工作人员。",
    network: "连接失败，请重试",
    demo: "此演示尚未连接工作人员的签到系统。",
    cancel: "取消",
    again: "重新扫码",
    check: "确认签到",
    wait: "正在验证…",
    done: "完成",
    success: "签到成功",
    existing: "已有出勤记录",
    another: "显示新二维码",
    present: "出席",
    absent: "缺席",
    late: "迟到",
    excused: "请假",
  },
};
function post<T>(route: string, body: object, signal?: AbortSignal) {
  return apiRequest<T>("/community/qr/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}
function check(code: string) {
  return post<{ title: string | null }>("status", { code });
}

export default function QrPage() {
  useScheduleScroll();
  const { language } = useI18n();
  const t = copy[language];
  const [query, setQuery] = useSearchParams();
  const { state } = useLocation();
  const friend = query.get("mode") === "friend";
  return (
    <section className="member-qr mx-auto w-full text-cuw-navy">
      <div className="relative flex min-h-11 items-center justify-center">
        <div className="absolute left-0">
          <ScheduleBack iconOnly label={t.back} fallback="/account" />
        </div>
        <h1 className="text-[22px] font-semibold">{t.title}</h1>
      </div>
      <SectionNav
        label={t.title}
        links={[
          {
            href: "/account/qr",
            Icon: GraduationCap,
            label: t.student,
            active: !friend,
          },
          {
            href: "/account/qr?mode=friend",
            Icon: UserRoundPlus,
            label: t.friend,
            active: friend,
          },
        ]}
        onSelect={(event, href) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          setQuery(href.includes("?") ? { mode: "friend" } : {}, {
            replace: true,
            state,
          });
        }}
      />
      <PersonalPass key={String(friend)} friend={friend} />
    </section>
  );
}

function PersonalPass({ friend }: { friend: boolean }) {
  const { language } = useI18n();
  const t = copy[language];
  const { session } = useSession();
  const person = session.profile;
  const name = person?.displayName || person?.registeredName || "";
  const label = friend ? t.find : t.scan;
  const opener = useRef<HTMLButtonElement>(null);
  const [open, show] = useState(false);
  const [checked, setChecked] = useState("");
  const [hidden, setHidden] = useState(false);
  const issue = useCallback(async () => {
    const pass = await post<Pass | { hidden: true }>("issue", {
      purpose: friend ? "friend" : "student",
    });
    setHidden("hidden" in pass);
    return pass;
  }, [friend]);
  return (
    <>
      <div className="member-qr-pass bg-white text-center">
        <div className="flex max-w-full items-center justify-center gap-3">
          <Avatar className="size-11 shrink-0 bg-cuw-blue-soft text-cuw-blue">
            <AvatarImage src={person?.avatarUrl || undefined} alt="" />
            <AvatarFallback>{initials(name)}</AvatarFallback>
          </Avatar>
          <strong className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
            {name}
          </strong>
        </div>
        {checked ? (
          <div role="status" className="grid justify-items-center gap-3 py-10">
            <CheckCircle2 aria-hidden className="text-cuw-blue" size={54} />
            <h2 className="text-xl font-semibold">{t.success}</h2>
            <p>{checked}</p>
            <Button variant="secondary" onClick={() => setChecked("")}>
              {t.another}
            </Button>
          </div>
        ) : (
          <>
            {!hidden && (
              <p className="text-cuw-secondary">{friend ? t.share : t.show}</p>
            )}
            <RollingQr
              language={language}
              issue={issue}
              alt={friend ? t.share : t.show}
              check={!friend && !isLocalDemo ? check : undefined}
              onChecked={setChecked}
              hidden={
                <div className="grid justify-items-center gap-3 py-5">
                  <LockKeyhole
                    aria-hidden
                    className="text-cuw-secondary"
                    size={34}
                  />
                  <h2 className="text-lg font-semibold">{t.hidden}</h2>
                  <p className="text-cuw-secondary">{t.visibility}</p>
                  <Button asChild className="w-full">
                    <ScheduleLink to="/account#profile-visibility">
                      {t.settings}
                    </ScheduleLink>
                  </Button>
                </div>
              }
            />
          </>
        )}
      </div>
      {!hidden && (
        <Button
          size="lg"
          ref={opener}
          className="w-full min-h-[52px] gap-2 text-[17px]"
          onClick={() => show(true)}
        >
          <ScanLine aria-hidden className="size-[23px]" />
          {label}
        </Button>
      )}
      {friend && (
        <ScheduleLink
          to="/friends"
          className="inline-flex min-h-11 items-center justify-center font-medium text-cuw-blue"
        >
          {t.requests}
        </ScheduleLink>
      )}
      <ResponsiveOverlay
        open={open}
        onOpenChange={show}
        title={label}
        returnFocusRef={opener}
      >
        {open && (
          <ReadCode
            friend={friend}
            close={() => show(false)}
            onChecked={setChecked}
          />
        )}
      </ResponsiveOverlay>
    </>
  );
}

function ReadCode({
  friend,
  close,
  onChecked,
}: {
  friend: boolean;
  close: () => void;
  onChecked: (title: string) => void;
}) {
  const { language } = useI18n();
  const t = copy[language];
  const {
    session: { profile },
  } = useSession();
  const open = useOpenDetail();
  const [pass, setPass] = useState("");
  const [result, setResult] = useState<RollResult>();
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function read(code: string, confirm = false) {
    if (!code.startsWith(friend ? "C2T:1:friend:" : "C2T:1:class:")) {
      warn(friend ? t.wrongFriend : t.wrong);
      return;
    }
    if (!friend && isLocalDemo) {
      warn(t.demo);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    try {
      if (friend) {
        const peer = await post<{ id: string }>(
          "friend",
          { code },
          controller.signal,
        );
        if (!controller.signal.aborted)
          open("/members/" + encodeURIComponent(peer.id));
      } else {
        const data = await post<RollResult>(
          "class",
          { code, confirm },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (data.recorded) onChecked(data.title);
        setPass(code);
        setResult(data);
      }
    } catch (e) {
      if (e instanceof PortalApiError && e.code === "ENROLLMENT_CHANGED") {
        warn(enrollmentWarning(language, profile?.cohortLabel ?? ""));
        return;
      }
      warn(
        e instanceof PortalApiError && e.status === 409
          ? friend
            ? t.own
            : t.unavailable
          : e instanceof PortalApiError && e.status < 500
            ? t.expired
            : t.network,
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="grid gap-3 text-center text-cuw-navy">
      {error ? (
        <>
          <p role="alert" className="py-5">
            {error}
          </p>
          <Button
            onClick={() => {
              warn("");
              setResult(undefined);
            }}
          >
            {t.again}
          </Button>
        </>
      ) : busy ? (
        <p role="status" className="py-8">
          {t.wait}
        </p>
      ) : result ? (
        <>
          {result.status && (
            <p role="status" className="text-lg font-semibold text-cuw-blue">
              {result.recorded
                ? t.success
                : t.existing + " · " + t[result.status]}
            </p>
          )}
          <div className="grid gap-1 rounded-2xl bg-cuw-surface p-4 text-left">
            <strong>{result.title}</strong>
            <p>
              {new Intl.DateTimeFormat(language, {
                timeZone: "Asia/Bangkok",
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(result.startsAt))}
            </p>
            <p>{result.venue}</p>
            <p className="mt-2 font-semibold">{result.displayName}</p>
          </div>
          {result.status ? (
            <Button
              onClick={() => {
                close();
              }}
            >
              {t.done}
            </Button>
          ) : (
            <Button onClick={() => void read(pass, true)}>{t.check}</Button>
          )}
        </>
      ) : (
        <QrScanner language={language} onRead={(code) => void read(code)} />
      )}
      {!result?.status && (
        <Button
          variant="ghost"
          onClick={() => {
            request.current?.abort();
            close();
          }}
        >
          {t.cancel}
        </Button>
      )}
    </div>
  );
}
