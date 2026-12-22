import { programmeText } from "../lib/programmePreviewText";
import { scheduleCopy } from "../lib/ScheduleCopy";
import "./CalendarAction.css";
import { memberLocale } from "@/i18n/member";
import { useRef, useState } from "react";
import { ArrowUpRight, CalendarPlus, Download } from "lucide-react";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AppButton } from "@/shared/ui/AppButton";
import { useI18n } from "@/i18n";
import type { Appointment } from "../hooks/agenda";
import { calendarFile, googleCalendarLink } from "../lib/homeCalendar";

const copy = {
  en: {
    title: "Add to calendar",
    file: "Download calendar file",
    fileHint:
      "Open the .ics file in your calendar app and confirm the appointment.",
    google: "Open Google Calendar",
    googleHint:
      "This sends the title, time and venue to Google. Choose Save to add it.",
    cancel: "Cancel",
  },
  th: {
    title: "เพิ่มลงปฏิทิน",
    file: "ดาวน์โหลดไฟล์ปฏิทิน",
    fileHint: "เปิดไฟล์ .ics ในแอปปฏิทิน แล้วยืนยันเพื่อเพิ่มนัด",
    google: "เปิด Google Calendar",
    googleHint:
      "เมื่อเปิด ระบบจะส่งชื่อนัด เวลา และสถานที่ให้ Google จากนั้นเลือกบันทึกเพื่อเพิ่มนัด",
    cancel: "ยกเลิก",
  },
  zh: {
    title: "添加到日历",
    file: "下载日历文件",
    fileHint: "用日历应用打开 .ics 文件，确认添加日程。",
    google: "打开 Google 日历",
    googleHint:
      "打开后会将标题、时间和地点发送给 Google。点击保存即可添加日程。",
    cancel: "取消",
  },
};

export function HomeCalendarAction({ item }: { item: Appointment }) {
  const { language } = useI18n();
  const labels = copy[language];
  const event = { ...item, venue: programmeText(item.venue, language) };
  const time = new Intl.DateTimeFormat(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    dateStyle: "full",
    timeStyle: "short",
    hourCycle: "h23",
  }).formatRange(new Date(item.startsAt), new Date(item.endsAt));
  const [file, setFile] = useState("");
  const [isOpen, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function open() {
    trigger.current = container.current?.querySelector("button") ?? null;
    setFile(calendarFile(event, new Date()));
    setOpen(true);
  }

  return (
    <div ref={container}>
      <button
        type="button"
        className="home-add-calendar"
        aria-label={labels.title}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={open}
      >
        <CalendarPlus aria-hidden size={19} />
        {labels.title}
      </button>
      <ResponsiveOverlay
        open={isOpen}
        onOpenChange={setOpen}
        title={labels.title}
        returnFocusRef={trigger}
      >
        <div className="text-base text-cuw-navy [overflow-wrap:anywhere]">
          <p className="font-semibold">{item.title}</p>
          <p className="mt-1 text-cuw-secondary">
            {time}{" "}
            <span className="inline-block text-sm">
              {scheduleCopy[language].thaiTime}
            </span>
          </p>
          <p className="text-cuw-secondary">{event.venue}</p>
        </div>
        <div className="divide-y divide-cuw-line border-y border-cuw-line">
          <a
            className="home-calendar-option"
            href={`data:text/calendar;charset=utf-8,${encodeURIComponent(file)}`}
            download="C2T.ics"
            onClick={() => setOpen(false)}
          >
            <Download size={21} aria-hidden />
            <span>
              {labels.file}
              <span>{labels.fileHint}</span>
            </span>
          </a>
          <a
            className="home-calendar-option"
            href={googleCalendarLink(event)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <CalendarPlus size={21} aria-hidden />
            <span>
              {labels.google}
              <span>{labels.googleHint}</span>
            </span>
            <ArrowUpRight size={18} aria-hidden />
          </a>
        </div>
        <AppButton
          label={labels.cancel}
          variant="soft"
          onPress={() => setOpen(false)}
        />
      </ResponsiveOverlay>
    </div>
  );
}
