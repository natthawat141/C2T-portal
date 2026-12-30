import { useState } from "react";
import type { Invite, Meeting, OfficeData } from "@c2t/types/office";
import { loadOfficeMember, postOfficeMember } from "@/api/officeSession";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";
import { memberLocale } from "@/i18n/member";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { Button } from "@/components/ui/button";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

function noticeInvitations(data: OfficeData) {
  const meetings = new Map(data.meetings.map((m) => [m.id, m]));
  const mine = new Map(
    data.invites
      .filter((i) => i.person === data.context.id)
      .map((i) => [i.event, i]),
  );
  const latest = new Map<
    string,
    { notice: string; meeting: Meeting; invite: Invite }
  >();
  // Notices arrive newest first. A superseded invitation can remain in read history.
  for (const row of data.notices) {
    if (
      latest.has(row.event) ||
      row.person !== data.context.id ||
      !["event", "change", "reminder"].includes(row.type) ||
      !["sent", "read"].includes(row.status)
    )
      continue;
    const meeting = meetings.get(row.event);
    const invite = mine.get(row.event);
    if (meeting && invite && ["published", "done"].includes(meeting.state))
      latest.set(row.event, { notice: row.id, meeting, invite });
  }
  return latest;
}

function InvitationReply({
  meeting,
  invite,
  disabled,
  onReply,
}: {
  meeting: Meeting;
  invite: Invite;
  disabled: boolean;
  onReply: (choice: "yes" | "no") => void;
}) {
  const { language } = useI18n();
  const t = translateGuide(language);
  const at = new Date(meeting.starts).toLocaleString(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const closed =
    meeting.state !== "published" ||
    Date.parse(meeting.replyBy || meeting.ends) <= Date.now() ||
    Date.parse(meeting.ends) <= Date.now();
  const status =
    invite.rsvp === "yes"
      ? t("ยืนยันเข้าร่วมแล้ว", "Attending", "已确认参加")
      : invite.rsvp === "no"
        ? t("แจ้งไม่เข้าร่วมแล้ว", "Not attending", "已确认不参加")
        : invite.rsvp === "waitlist"
          ? t("อยู่ในคิวสำรอง", "On the waitlist", "候补中")
          : meeting.respond === false || invite.rsvp === "info"
            ? t("แจ้งเพื่อทราบ", "No reply needed", "仅供知悉")
            : closed
              ? t("ปิดรับคำตอบแล้ว", "Replies closed", "回复已截止")
              : "";
  return (
    <>
      <p className="text-sm text-cuw-secondary">
        {at} · {t("เวลาไทย", "Bangkok time", "泰国时间")} · {meeting.venue}
      </p>
      {status ? (
        <p role="status" className="font-medium">
          {status}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 py-2">
          <Button
            disabled={disabled}
            className="min-h-11"
            onClick={() => onReply("yes")}
          >
            {t("เข้าร่วม", "I’ll attend", "参加")}
          </Button>
          {meeting.required ? (
            <Button variant="outline" asChild className="min-h-11">
              <ScheduleLink to="/chats/rm-concierge">
                {t("แจ้งเหตุให้ทีมดูแล", "Contact your RM", "联系客户经理")}
              </ScheduleLink>
            </Button>
          ) : (
            <Button
              disabled={disabled}
              variant="outline"
              className="min-h-11"
              onClick={() => onReply("no")}
            >
              {t("ไม่เข้าร่วม", "Can’t attend", "不参加")}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

export function OfficeNotices({ compact }: { compact: boolean }) {
  const resource = useProgrammeResource(loadOfficeMember, true);
  const { language } = useI18n(),
    t = translateGuide(language);
  const [error, warn] = useState("");
  const [pending, mark] = useState("");
  return (
    <ResourceBody resource={resource}>
      {(d) => {
        const invitations = noticeInvitations(d);
        async function reply(invite: Invite, choice: "yes" | "no") {
          mark(invite.id);
          warn("");
          try {
            await postOfficeMember(d, "member.rsvp", {
              event: invite.event,
              version: invite.version,
              choice,
            });
            resource.retry();
          } catch {
            warn(
              t(
                "ยังบันทึกไม่ได้ กรุณาตรวจคำเชิญล่าสุดก่อนตอบอีกครั้ง",
                "Check the latest invitation before replying again.",
                "请查看最新邀请后重试。",
              ),
            );
            resource.retry();
          } finally {
            mark("");
          }
        }
        const rows = d.notices.filter(
          (n) =>
            n.person === d.context.id &&
            (n.status === "sent" || (!compact && n.status === "read")),
        );
        const surveys = d.surveys.filter(
          (s) => s.status === "open" && !s.submitted,
        );
        const requests = d.context.actions.includes("member.consent")
          ? d.needs.filter(
              (n) =>
                n.person === d.context.id &&
                !!n.shared &&
                (n.status === "consent" ||
                  (n.consent && ["ready", "referred"].includes(n.status))),
            )
          : [];
        async function decide(id: string, consent: boolean) {
          mark(id);
          warn("");
          try {
            await postOfficeMember(d, "member.consent", { id, consent });
            resource.retry();
          } catch {
            warn(
              t(
                "บันทึกไม่ได้ โปรดโหลดใหม่แล้วตรวจข้อมูลอีกครั้ง",
                "Refresh to check the current request before retrying.",
                "请刷新并核对最新请求后重试。",
              ),
            );
          } finally {
            mark("");
          }
        }
        if (!rows.length && !surveys.length && !requests.length) return null;
        return (
          <section className="divide-y divide-cuw-line">
            {requests.length > 0 && compact && (
              <ScheduleLink
                to="/updates"
                className="block py-3 font-medium text-cuw-blue"
              >
                {t(
                  "ตรวจการอนุญาตส่งต่อให้ทีมธุรกิจ",
                  "Review business referrals",
                  "查看业务转介授权",
                )}{" "}
                · {requests.length}
              </ScheduleLink>
            )}
            {!compact &&
              requests.map((n) => {
                const pendingConsent = n.status === "consent";
                const expired = !!n.until && Date.parse(n.until) <= Date.now();
                return (
                  <article
                    key={n.id}
                    className="space-y-2 py-4 [overflow-wrap:anywhere]"
                  >
                    <h3 className="font-semibold">{n.subject}</h3>
                    <p>
                      {t(
                        "ข้อมูลที่ส่งให้ทีมธุรกิจ",
                        "Details shared with our business team",
                        "与业务团队共享的信息",
                      )}
                    </p>
                    <p className="whitespace-pre-wrap">{n.shared}</p>
                    {n.recipientName && (
                      <p>
                        {t(
                          "ผู้รับ BD ภายนอก",
                          "External BD recipient",
                          "外部业务接收人",
                        )}{" "}
                        · {n.recipientName} ·{" "}
                        {n.via === "call"
                          ? t("โทรศัพท์", "Phone", "电话")
                          : n.via === "chat"
                            ? t("แชต", "Chat", "聊天")
                            : "Portal"}
                      </p>
                    )}
                    {pendingConsent ? (
                      <>
                        <p>
                          {t(
                            "ส่งชื่อ ช่องทางติดต่อ หัวข้อและสรุปนี้ให้ผู้รับข้างต้น ถอนการอนุญาตได้ที่นี่ระหว่างดำเนินเรื่อง",
                            "Share your name, contact, topic and summary with this recipient. Withdraw here while active.",
                            "向该接收人提供姓名、联系方式、主题和摘要，办理期间可在此撤回。",
                          )}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            disabled={!!pending}
                            onClick={() => decide(n.id, true)}
                          >
                            {t("อนุญาตให้ส่งต่อ", "Allow referral", "允许转介")}
                          </Button>
                          <Button
                            variant="outline"
                            disabled={!!pending}
                            onClick={() => decide(n.id, false)}
                          >
                            {t("ไม่อนุญาต", "Decline", "拒绝")}
                          </Button>
                        </div>
                      </>
                    ) : expired ? (
                      <p>
                        {t(
                          "การอนุญาตหมดอายุแล้ว",
                          "Permission expired",
                          "授权已过期",
                        )}
                      </p>
                    ) : (
                      <>
                        {n.until && (
                          <p>
                            {t("อนุญาตถึง", "Allowed until", "授权截至")}{" "}
                            {new Date(n.until!).toLocaleString(
                              memberLocale[language],
                              {
                                timeZone: "Asia/Bangkok",
                                timeZoneName: "short",
                              },
                            )}
                          </p>
                        )}
                        <Button
                          variant="outline"
                          disabled={!!pending}
                          onClick={() => decide(n.id, false)}
                        >
                          {t("ถอนการอนุญาต", "Withdraw permission", "撤回授权")}
                        </Button>
                      </>
                    )}
                  </article>
                );
              })}
            {surveys.map((s) => (
              <ScheduleLink
                className="block py-3 font-medium text-cuw-blue"
                key={s.id}
                to={"/office/surveys?id=" + encodeURIComponent(s.id)}
              >
                {t("ตอบแบบสำรวจ", "Complete survey", "填写问卷")} · {s.title}
              </ScheduleLink>
            ))}
            {(compact ? rows.slice(0, 3) : rows).map((n) => {
              const invitation = invitations.get(n.event);
              return (
                <article
                  className="space-y-1 py-3 [overflow-wrap:anywhere]"
                  key={n.id}
                >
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
                  {invitation?.notice === n.id &&
                    d.context.actions.includes("member.rsvp") && (
                      <InvitationReply
                        meeting={invitation.meeting}
                        invite={invitation.invite}
                        disabled={!!pending}
                        onReply={(choice) => reply(invitation.invite, choice)}
                      />
                    )}
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {d.invites.some((i) => i.event === n.event) &&
                      d.meetings.some((m) => m.id === n.event) && (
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
              );
            })}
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
