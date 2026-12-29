import { useCallback, useState } from "react";
import { useSearchParams, useLocation } from "react-router";
import { RollingQr, QrScanner } from "@c2t/qr";
import { api } from "@c2t/api-client/office";
import type { OfficeData, AttendancePreview, Meeting } from "@c2t/types/office";
import { loadOfficeMember, postOfficeMember } from "@/api/officeSession";
import { translateGuide } from "@/i18n/guide";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";
import { useI18n } from "@/i18n";
import { ScheduleBack, ScheduleLink } from "@/components/layout/ScheduleLink";
import { ResourceBody } from "@/components/common/ResourceBody";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChoiceSelect } from "@/components/ui/select";
import { OfficeSurveys } from "../components/OfficeSurveys";

function Checkin({
  d,
  event,
  refresh,
}: {
  d: OfficeData;
  event: Meeting;
  refresh: () => void;
}) {
  const { language } = useI18n(),
    t = translateGuide(language);
  const [mode, show] = useState<"scan" | "qr">();
  const [check, setCheck] = useState<{
    preview: AttendancePreview;
    code: string;
  }>();
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const invite = d.invites.find(
    (i) => i.event === event.id && i.person === d.context.id,
  );
  const issue = useCallback(
    () => api.issue(d.context, event.id),
    [d.context, event.id],
  );
  const revoke = useCallback(
    (code: string) => {
      void api.revoke(d.context, code).catch(() => {});
    },
    [d.context],
  );
  const opens = Date.parse(event.starts) - 3600000;
  async function scan(code: string) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const preview = await api.inspect(d.context, event.id, code);
      if (preview.person !== d.context.id) throw new Error();
      setCheck({ preview, code });
    } catch {
      warn(
        t(
          "รหัสไม่ตรงหรือหมดอายุ ลองสแกนใหม่",
          "Invalid or expired code. Scan again.",
          "二维码无效或已过期，请重试。",
        ),
      );
      show(undefined);
    } finally {
      wait(false);
    }
  }
  async function confirm() {
    if (!check || busy) return;
    wait(true);
    try {
      await postOfficeMember(d, "member.checkin", {
        event: event.id,
        person: d.context.id,
        code: check.code,
      });
      refresh();
    } catch {
      warn(
        t(
          "ยังไม่ยืนยัน ลองสแกนใหม่",
          "Unable to confirm. Scan again.",
          "未确认，请重试。",
        ),
      );
      show(undefined);
      setCheck(undefined);
    } finally {
      wait(false);
    }
  }
  const mine = t("แสดง QR ของฉัน", "Show my QR", "显示我的二维码");
  return (
    <section className="space-y-3 border-b border-cuw-line py-4">
      <h2 className="text-lg font-semibold">{event.title}</h2>
      <p>{event.venue}</p>
      {invite?.attendance ? (
        <p role="status">
          {["present", "late"].includes(invite.attendance)
            ? t("เช็กชื่อแล้ว", "Checked in", "已签到")
            : t("มีบันทึกการเข้าเรียนแล้ว", "Attendance recorded", "已记录出勤")}
        </p>
      ) : Date.now() < opens ? (
        <p>
          {t(
            "เปิดเช็กชื่อก่อนเริ่ม 1 ชั่วโมง",
            "Check-in starts one hour before class.",
            "上课前一小时开放签到。",
          )}
        </p>
      ) : !mode ? (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              warn("");
              show("qr");
            }}
          >
            {mine}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              warn("");
              show("scan");
            }}
          >
            {t("สแกน QR ห้องเรียน", "Scan room QR", "扫描课堂二维码")}
          </Button>
        </div>
      ) : (
        <>
          {mode === "qr" ? (
            <RollingQr
              language={language}
              alt={mine}
              issue={issue}
              revoke={revoke}
            />
          ) : check ? (
            <div className="space-y-3">
              <p>
                {check.preview.name} · {check.preview.student}
              </p>
              {check.preview.status ? (
                <p>{t("เช็กชื่อแล้ว", "Checked in", "已签到")}</p>
              ) : (
                <Button disabled={busy} onClick={confirm}>
                  {t("ยืนยันมาเรียน", "Confirm attendance", "确认签到")}
                </Button>
              )}
            </div>
          ) : busy ? (
            <p role="status">{t("ตรวจรหัส…", "Checking…", "验证中…")}</p>
          ) : (
            <QrScanner language={language} onRead={(code) => void scan(code)} />
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              show(undefined);
              setCheck(undefined);
            }}
          >
            {t("ปิด", "Close", "关闭")}
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function Scores({ d }: { d: OfficeData }) {
  const { language } = useI18n(),
    t = translateGuide(language);
  const sheet = d.gradebook;
  const me = sheet?.transcripts.find((x) => x.person === d.context.id);
  const rows = sheet?.board?.rows ?? [];
  return (
    <div className="space-y-4">
      {me && me.total !== undefined ? (
        <>
          <strong className="text-3xl tabular-nums">{me.total} / 100</strong>
          <p>
            {t("เข้าเรียน", "Attendance", "出勤")} {me.attended} / {me.sessions}
          </p>
          <dl className="divide-y divide-cuw-line">
            {[
              [t("คะแนนหลักเฉลี่ย", "Base score", "基础分"), me.base],
              [t("แบบสำรวจ", "Surveys", "问卷"), me.survey],
              [t("จิตพิสัย", "Participation", "参与分"), me.conduct],
              [t("คะแนนเสริมที่นับจริง", "Bonus applied", "实际加分"), me.bonus],
            ].map(([name, value]) => (
              <div key={name} className="flex justify-between py-3">
                <dt>{name}</dt>
                <dd>{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
          {me.lessons
            .filter((x) => x.release)
            .map((x) => (
              <p key={x.event}>
                {d.meetings.find((y) => y.id === x.event)?.title} ·{" "}
                {x.release?.base}
              </p>
            ))}
        </>
      ) : (
        <p>
          {t(
            "ยังไม่มีคะแนนที่ประกาศ",
            "No results published yet.",
            "成绩尚未公布。",
          )}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <h2 className="font-semibold">
            {t("คะแนนกลุ่ม", "Group standings", "小组排名")}
          </h2>
          {rows.map((r) => (
            <div key={r.group} className="flex justify-between">
              <span>
                {r.rank}. {r.name}
              </span>
              <strong>{r.points ?? "—"}</strong>
            </div>
          ))}
        </>
      )}
      <ScheduleLink
        className="block py-3 text-cuw-blue"
        to="/programme/attendance"
      >
        {t("ดูประวัติการเข้าเรียน", "Attendance history", "出勤记录")}
      </ScheduleLink>
    </div>
  );
}
function Preferences({ d }: { d: OfficeData }) {
  const me = d.people.find((p) => p.id === d.context.id)!;
  const t = translateGuide(useI18n().language);
  const [language, select] = useState(me.language);
  const [busy, wait] = useState(false);
  const [status, say] = useState("");
  return (
    <form
      className="grid gap-5"
      onChange={() => say("")}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        wait(true);
        try {
          await postOfficeMember(d, "member.profile", {
            hours: f.get("hours"),
            preferred: f.get("preferred"),
            language,
          });
          say(t("บันทึกแล้ว", "Saved", "已保存"));
        } catch {
          say(
            t(
              "บันทึกไม่ได้ ลองอีกครั้ง",
              "Could not save. Try again.",
              "无法保存，请重试。",
            ),
          );
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        {t(
          "ช่วงเวลาที่สะดวก (เวลาไทย)",
          "Preferred hours (Thailand)",
          "方便联系的时段（泰国时间）",
        )}
        <Input name="hours" required maxLength={80} defaultValue={me.hours} />
      </label>
      <label>
        {t("ช่องทางติดต่อ", "Contact channel", "联系方式")}
        <Input
          name="preferred"
          required
          maxLength={70}
          defaultValue={me.preferred}
        />
      </label>
      <ChoiceSelect
        aria-label={t("ภาษาที่สะดวก", "Preferred language", "首选语言")}
        value={language}
        onValueChange={(v) => {
          select(v);
          say("");
        }}
        options={[
          { value: "th", label: "ภาษาไทย" },
          { value: "zh", label: "简体中文" },
          { value: "en", label: "English" },
        ]}
      />
      <Button disabled={busy} type="submit">
        {t("บันทึก", "Save", "保存")}
      </Button>
      <p role="status">{status}</p>
    </form>
  );
}
export default function OfficeLearning() {
  const t = translateGuide(useI18n().language);
  const resource = useProgrammeResource(loadOfficeMember, true);
  const [params] = useSearchParams();
  const id = params.get("event");
  const path = useLocation().pathname;
  const scores = path === "/office/scores",
    surveys = path === "/office/surveys",
    profile = path === "/account/contact";
  const title = profile
    ? t("การติดต่อจาก RM", "RM contact preferences", "客户经理联系方式")
    : surveys
      ? t("แบบสำรวจ", "Surveys", "问卷")
      : scores
        ? t("คะแนนของฉัน", "My scores", "我的成绩")
        : t("เช็กชื่อเข้าเรียน", "Attendance check-in", "签到");
  return (
    <div className="mx-auto w-full max-w-xl space-y-5 px-4 py-4 text-cuw-navy">
      <header className="flex items-center gap-2">
        <ScheduleBack
          iconOnly
          fallback={profile ? "/account" : "/programme"}
          label={t("กลับ", "Back", "返回")}
        />
        <h1 className="text-[22px] font-semibold">{title}</h1>
      </header>
      <ResourceBody resource={resource}>
        {(d) => {
          if (profile) return <Preferences d={d} />;
          if (scores)
            return d.cohort.features.includes("scores") ? (
              <Scores d={d} />
            ) : (
              <p>
                {t(
                  "รุ่นนี้ยังไม่ได้เปิดผลคะแนน",
                  "Results have not been released yet.",
                  "本期暂未公布成绩。",
                )}
              </p>
            );
          if (surveys) return <OfficeSurveys d={d} refresh={resource.retry} />;
          const entries = d.meetings.filter(
            (e) =>
              (!id || e.id === id) &&
              e.state === "published" &&
              e.checkin === "open" &&
              Date.parse(e.ends) > Date.now() &&
              d.invites.some(
                (i) => i.event === e.id && i.person === d.context.id,
              ),
          );
          return entries.length ? (
            entries.map((e) => (
              <Checkin key={e.id} event={e} d={d} refresh={resource.retry} />
            ))
          ) : (
            <>
              <p>
                {t(
                  "ยังไม่มีรอบเช็กชื่อที่เปิดอยู่",
                  "No check-in is open.",
                  "目前未开放签到。",
                )}
              </p>
              <Button variant="outline" onClick={resource.retry}>
                {t("ตรวจอีกครั้ง", "Refresh", "刷新")}
              </Button>
            </>
          );
        }}
      </ResourceBody>
    </div>
  );
}
