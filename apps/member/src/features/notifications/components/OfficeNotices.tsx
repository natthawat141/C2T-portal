import { useState } from "react";
import { loadOfficeMember, postOfficeMember } from "@/api/officeSession";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";
import { memberLocale } from "@/i18n/member";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { Button } from "@/components/ui/button";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

export function OfficeNotices({ compact }: { compact: boolean }) {
  const resource = useProgrammeResource(loadOfficeMember, true);
  const { language } = useI18n(),
    t = translateGuide(language);
  const [error, warn] = useState("");
  const [pending, mark] = useState("");
  return (
    <ResourceBody resource={resource}>
      {(d) => {
        const rows = d.notices.filter(
          (n) =>
            n.person === d.context.id &&
            (n.status === "sent" || (!compact && n.status === "read")),
        );
        const surveys = d.surveys.filter(
          (s) => s.status === "open" && !s.submitted,
        );
        if (!rows.length && !surveys.length) return null;
        return (
          <section className="divide-y divide-cuw-line">
            {surveys.map((s) => (
              <ScheduleLink
                className="block py-3 font-medium text-cuw-blue"
                key={s.id}
                to={"/office/surveys?id=" + encodeURIComponent(s.id)}
              >
                {t("ตอบแบบสำรวจ", "Complete survey", "填写问卷")} · {s.title}
              </ScheduleLink>
            ))}
            {(compact ? rows.slice(0, 3) : rows).map((n) => (
              <article className="space-y-1 py-3" key={n.id}>
                <h3 className="font-semibold">{n.title}</h3>
                <time className="text-sm text-cuw-secondary">
                  {new Date(n.at).toLocaleString(memberLocale[language], {
                    timeZone: "Asia/Bangkok",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {n.body}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {d.invites.some((i) => i.event === n.event) && (
                    <ScheduleLink
                      className="text-cuw-blue"
                      to={"/events/" + encodeURIComponent(n.event)}
                    >
                      {t("ดูนัด", "View event", "查看活动")}
                    </ScheduleLink>
                  )}
                  {n.status === "sent" ? (
                    <Button
                      disabled={!!pending}
                      variant="ghost"
                      onClick={async () => {
                        mark(n.id);
                        warn("");
                        try {
                          await postOfficeMember(d, "member.read", {
                            id: n.id,
                          });
                          resource.retry();
                        } catch {
                          warn(
                            t(
                              "บันทึกไม่ได้ ลองอีกครั้ง",
                              "Please try again.",
                              "请重试。",
                            ),
                          );
                        } finally {
                          mark("");
                        }
                      }}
                    >
                      {t("ทำเครื่องหมายว่าอ่านแล้ว", "Mark as read", "标为已读")}
                    </Button>
                  ) : (
                    <span>{t("อ่านแล้ว", "Read", "已读")}</span>
                  )}
                </div>
              </article>
            ))}
            {compact && rows.length > 3 && (
              <ScheduleLink className="block py-3 text-cuw-blue" to="/updates">
                {t("ดูทั้งหมด", "View all", "查看全部")}
              </ScheduleLink>
            )}
            {error && <p role="alert">{error}</p>}
          </section>
        );
      }}
    </ResourceBody>
  );
}
