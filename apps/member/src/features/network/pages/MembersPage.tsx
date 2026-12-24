import { chatPath } from "@/features/chat/public";
import type { ChatThread } from "@/api/portal";
import { capabilities } from "@/api/capabilities";
import { officeMode } from "@/api/officeSession";
import { useMemberDetails } from "../hooks/useMemberDetails";
import { socialCopy } from "@/i18n/social";
import { useScheduleScroll } from "@/components/layout/ScheduleScroll";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { ChevronRight, UserRoundPlus, Search, QrCode } from "lucide-react";
import { useOutletContext } from "react-router";
import { communityApi } from "@/api/community";
import { Input } from "@/components/ui/input";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { MemberList } from "../components/CommunityContent";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

export function MembersPage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const resource = useProgrammeResource(communityApi.listMembers);
  const t = socialCopy[language];
  const details = useMemberDetails();
  type Directory = { cohort: string; query: string; friendsOnly: boolean };
  const { directory, setDirectory, concierge } = useOutletContext<{
    concierge?: ChatThread;
    directory: Directory;
    setDirectory: (state: Directory) => void;
  }>();
  const { cohort, query, friendsOnly } = officeMode
    ? { ...directory, cohort: "", friendsOnly: false }
    : directory;
  useScheduleScroll(!!resource.result);
  const lower = query.trim().toLocaleLowerCase();
  const labels = {
    en: {
      search: "Search by name or company",
      cohorts: "All cohorts",
    },
    th: { search: "ชื่อหรือบริษัท", cohorts: "ทุกรุ่น" },
    zh: { search: "姓名或公司", cohorts: "全部期别" },
  }[language];

  return (
    <>
      <section className="network-members mx-auto w-full max-w-3xl px-3 pb-6 pt-3 text-cuw-navy min-[360px]:px-4 sm:px-6 sm:pt-5">
        <ResourceBody resource={resource}>
          {(members) => {
            const visible = members.filter(
              (member) => member.relationship !== "blocked",
            );
            if (import.meta.env.MODE === "portal" && !visible.length)
              return (
                <div className="mx-auto max-w-md space-y-4 px-2 py-8 text-center">
                  <p role="status" className="text-cuw-secondary">
                    {
                      {
                        th: "ยังไม่มีรายชื่อที่เปิดให้คุณเห็นในรุ่นนี้ หากต้องการรู้จักเพื่อนร่วมรุ่น ให้ผู้ดูแลช่วยแนะนำได้",
                        en: "No member profiles are visible to you yet. Your RM can help with introductions.",
                        zh: "本期暂时没有您可查看的会员资料。可联系客户经理协助引荐。",
                      }[language]
                    }
                  </p>
                  <ScheduleLink
                    to={
                      concierge && !concierge.participant
                        ? chatPath(concierge.id)
                        : "/chats"
                    }
                    className="inline-flex min-h-11 items-center gap-2 font-semibold text-cuw-blue"
                  >
                    {
                      {
                        th: "เปิดแชตกับผู้ดูแล",
                        en: "Open RM chat",
                        zh: "打开客户经理聊天",
                      }[language]
                    }
                    <ChevronRight size={18} aria-hidden />
                  </ScheduleLink>
                </div>
              );
            const cohorts = [
              ...new Set(
                visible.flatMap((item) =>
                  item.cohortLabel ? [item.cohortLabel] : [],
                ),
              ),
            ].sort((a, b) => a.localeCompare(b, language, { numeric: true }));
            const incoming = visible.filter(
              (item) => item.relationship === "incoming",
            ).length;
            const results = visible.filter((member) => {
              if (friendsOnly && member.relationship !== "friends")
                return false;
              if (cohort && member.cohortLabel !== cohort) return false;
              if (!lower) return true;
              const localized = details(member);
              return [
                member.displayName,
                member.position,
                member.organization,
                member.industry,
                member.career,
                localized.career,
                localized.position,
              ]
                .join(" ")
                .toLocaleLowerCase()
                .includes(lower);
            });
            return (
              <>
                {capabilities.connected && (
                  <h1 className="mb-3 font-semibold text-xl">{copy.members}</h1>
                )}
                <div className="flex items-center gap-2 sm:gap-3">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-cuw-secondary"
                    />
                    <Input
                      type="search"
                      aria-label={copy.findMembers}
                      placeholder={
                        officeMode
                          ? {
                              th: "ค้นหาชื่อสมาชิก",
                              zh: "搜索会员姓名",
                              en: "Search by name",
                            }[language]
                          : labels.search
                      }
                      value={query}
                      onChange={(event) =>
                        setDirectory({
                          ...directory,
                          query: event.target.value,
                        })
                      }
                      className="min-h-11 rounded-full! border-transparent! bg-[var(--surface-subtle)]! pl-10 pr-2 text-base shadow-none! placeholder:text-cuw-secondary focus-visible:ring-2 focus-visible:ring-cuw-blue"
                    />
                  </div>
                  {!officeMode && (
                    <ScheduleLink
                      to="/account/qr?mode=friend"
                      className="inline-flex size-11 items-center justify-center rounded-full bg-[var(--surface-subtle)]"
                      aria-label={
                        {
                          th: "เพิ่มเพื่อนด้วย QR",
                          en: "Add friends by QR",
                          zh: "扫码加好友",
                        }[language]
                      }
                    >
                      <QrCode aria-hidden size={22} />
                    </ScheduleLink>
                  )}
                </div>
                {!officeMode && (
                  <div className="directory-filters flex flex-wrap items-center gap-x-1 gap-y-2 pt-2 pb-1 text-[15px] font-medium min-[380px]:text-base">
                    <div
                      className="flex items-center gap-1"
                      role="group"
                      aria-label={copy.members}
                    >
                      {[false, true].map((friends) => (
                        <button
                          key={String(friends)}
                          type="button"
                          className="min-h-11 rounded-full px-2.5 text-cuw-secondary hover:bg-cuw-blue-soft aria-pressed:bg-cuw-blue-soft aria-pressed:text-cuw-blue aria-pressed:font-semibold min-[410px]:px-3 sm:px-4"
                          aria-pressed={friendsOnly === friends}
                          onClick={() =>
                            setDirectory({ ...directory, friendsOnly: friends })
                          }
                        >
                          {friends ? t.myFriends : t.all}
                        </button>
                      ))}
                    </div>
                    {cohorts.length > 1 && (
                      <ChoiceSelect
                        aria-label={t.cohort}
                        variant="filter"
                        className="ms-auto min-h-11 max-[359px]:gap-1 max-[359px]:px-2"
                        value={cohort}
                        onValueChange={(value) =>
                          setDirectory({ ...directory, cohort: value })
                        }
                        options={[
                          { value: "", label: labels.cohorts },
                          ...cohorts.map((value) => ({
                            value,
                            label: `${t.cohort} ${Number(value) || value}`,
                          })),
                        ]}
                      />
                    )}
                    <ScheduleLink
                      to="/friends"
                      aria-label={
                        incoming ? `${t.requests} (${incoming})` : t.requests
                      }
                      className="friend-requests flex min-h-12 w-full items-center gap-3 rounded-2xl bg-cuw-surface px-3 text-cuw-blue hover:bg-cuw-blue-soft"
                    >
                      <UserRoundPlus aria-hidden size={21} />
                      {t.requests}
                      {incoming > 0 && (
                        <span className="min-w-6 rounded-full bg-cuw-blue px-1.5 text-center text-sm leading-6 font-semibold text-white tabular-nums">
                          {incoming}
                        </span>
                      )}
                      <ChevronRight size={19} aria-hidden className="ms-auto" />
                    </ScheduleLink>
                  </div>
                )}
                {friendsOnly && !lower && !cohort && !results.length ? (
                  <p
                    role="status"
                    className="py-6 text-center text-cuw-secondary"
                  >
                    {t.noFriends}
                  </p>
                ) : (
                  <MemberList showCohort={!cohort} items={results} />
                )}
              </>
            );
          }}
        </ResourceBody>
      </section>
    </>
  );
}
