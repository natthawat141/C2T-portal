import { useMemberDetails } from "./useMemberDetails";
import { socialCopy } from "@/i18n/social";
import { useState } from "react";
import { ChevronRight, UserRoundPlus, Search } from "lucide-react";
import { Link } from "react-router";
import { communityApi, type AttendanceRecord } from "@/api/community";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { cn } from "@/lib/utils";
import { CommunityPanel, MemberList, NetworkNav } from "./CommunityContent";
import { ResourceBody } from "./ProgrammeContent";
import { ProgrammeHeader } from "./ProgrammeHeader";
import { useProgrammeResource } from "./useProgrammeResource";

function AttendanceList({ records }: { records: AttendanceRecord[] }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const label = {
    present: copy.attended,
    absent: copy.absent,
    upcoming: copy.upcoming,
  };
  if (records.length === 0)
    return <p className="text-sm text-cuw-secondary">{copy.noAttendance}</p>;

  return (
    <>
      <dl className="mb-4 grid grid-cols-3 divide-x divide-cuw-line border-b border-cuw-line pb-4 text-center">
        {(["present", "absent", "upcoming"] as const).map((status) => (
          <div key={status} className="px-1">
            <dt className="text-xs text-cuw-secondary">{label[status]}</dt>
            <dd className="mt-1 text-lg font-semibold text-cuw-navy tabular-nums">
              {records.filter((record) => record.status === status).length}
            </dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y divide-cuw-line">
        {[...records]
          .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
          .map((record) => (
            <li
              key={record.sessionId}
              className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-1 last:pb-1"
            >
              <div className="min-w-0">
                <Link
                  to={`/programme/sessions/${encodeURIComponent(record.sessionId)}`}
                  className="break-words text-sm font-semibold text-cuw-navy hover:underline"
                >
                  {record.title}
                </Link>
                <time
                  dateTime={record.startsAt}
                  className="mt-1 block text-[13px] text-cuw-secondary"
                >
                  {formatCommunityDate(record.startsAt, language, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </div>
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium",
                  record.status === "present"
                    ? "bg-cuw-green-soft text-cuw-green"
                    : record.status === "absent"
                      ? "bg-cuw-red-soft text-cuw-red-text"
                      : "bg-cuw-blue-soft text-cuw-blue",
                )}
              >
                {label[record.status]}
              </span>
            </li>
          ))}
      </ul>
    </>
  );
}

export function ProgrammeAttendancePage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const resource = useProgrammeResource(communityApi.listAttendance);
  return (
    <div className="space-y-4 sm:space-y-5">
      <ProgrammeHeader
        title={copy.attendance}
        description={copy.attendanceSummary}
      />
      <CommunityPanel label={copy.attendance}>
        <ResourceBody resource={resource}>
          {(records) => <AttendanceList records={records} />}
        </ResourceBody>
      </CommunityPanel>
    </div>
  );
}

export { GroupPage } from "./GroupHub";

export function MembersPage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const resource = useProgrammeResource(communityApi.listMembers);
  const t = socialCopy[language];
  const details = useMemberDetails();
  const [cohort, setCohort] = useState("");
  const [query, setQuery] = useState("");
  const lower = query.trim().toLocaleLowerCase();

  const placeholder = {
    en: "Name, company or role",
    th: "ชื่อ บริษัท หรือตำแหน่ง",
    zh: copy.findMembers,
  }[language];

  return (
    <>
      <NetworkNav title={copy.members} />
      <section className="mx-auto w-full max-w-5xl px-4 pb-6 pt-4 sm:px-6 sm:pt-6">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-cuw-secondary"
          />
          <Input
            type="search"
            aria-label={copy.findMembers}
            placeholder={placeholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="rounded-2xl border-transparent bg-cuw-blue-soft pl-12 text-base placeholder:text-cuw-secondary"
          />
        </div>
        <ResourceBody resource={resource}>
          {(members) => {
            const visible = members.filter(
              (member) => member.relationship !== "blocked",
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
            return (
              <>
                <div
                  role="group"
                  aria-label={t.cohort}
                  className="flex flex-wrap items-center gap-1.5 py-3 sm:gap-3"
                >
                  {["", ...cohorts].map((value) => (
                    <button
                      type="button"
                      key={value}
                      className="min-h-11 rounded-full border border-cuw-line px-2.5 text-[15px] font-medium text-cuw-secondary hover:border-cuw-blue aria-pressed:border-cuw-blue aria-pressed:bg-cuw-blue-soft aria-pressed:text-cuw-blue min-[380px]:px-4 sm:text-base"
                      aria-pressed={cohort === value}
                      onClick={() => setCohort(value)}
                    >
                      {value
                        ? t.cohort + " " + (Number(value) || value)
                        : t.all}
                    </button>
                  ))}
                </div>
                <Link
                  className="flex min-h-16 items-center gap-3 border-y border-cuw-line font-medium text-cuw-blue hover:bg-cuw-surface"
                  to="/friends"
                >
                  <span className="grid w-12 place-items-center sm:w-14">
                    <UserRoundPlus aria-hidden size={23} />
                  </span>
                  {t.requests}
                  {incoming > 0 && (
                    <span className="rounded-full bg-cuw-blue px-2 py-0.5 text-sm font-semibold tabular-nums text-white">
                      {incoming}
                    </span>
                  )}
                  <ChevronRight
                    className="ml-auto size-5 shrink-0"
                    aria-hidden
                  />
                </Link>
                <MemberList
                  showCohort={!cohort}
                  items={visible.filter(
                    (member) =>
                      (!cohort || member.cohortLabel === cohort) &&
                      [
                        member.displayName,
                        member.position,
                        member.organization,
                        member.industry,
                        member.career,
                        details(member).career,
                        details(member).position,
                      ]
                        .join(" ")
                        .toLocaleLowerCase()
                        .includes(lower),
                  )}
                />
              </>
            );
          }}
        </ResourceBody>
      </section>
    </>
  );
}
