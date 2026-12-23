import { officeMode } from "@/api/officeSession";
import { useScheduleScroll } from "@/components/layout/ScheduleScroll";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { ChevronRight } from "lucide-react";
import { communityApi, type AttendanceRecord } from "@/api/community";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { cn } from "@/lib/utils";
import { CommunityPanel } from "@/components/common/CommunityPanel";
import { ResourceBody } from "@/components/common/ResourceBody";
import { ProgrammeHeader } from "../components/ProgrammeHeader";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

function AttendanceList({ records }: { records: AttendanceRecord[] }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const history = records
    .filter((record) => record.status !== "upcoming")
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  const label = {
    present: copy.attended,
    absent: copy.absent,
  };
  if (!history.length)
    return <p className="text-base text-cuw-secondary">{copy.noAttendance}</p>;
  return (
    <>
      <dl className="mb-2 grid grid-cols-2 gap-2 rounded-2xl bg-cuw-blue-soft p-3 text-center text-cuw-blue">
        {(["present", "absent"] as const).map((status) => (
          <div key={status}>
            <dt className="text-sm text-cuw-secondary">{label[status]}</dt>
            <dd className="mt-1 text-lg font-semibold text-cuw-navy tabular-nums">
              {history.filter((record) => record.status === status).length}
            </dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y divide-cuw-line">
        {history.map((record) => (
          <li key={record.sessionId}>
            <ScheduleLink
              to={
                (officeMode ? "/events/" : "/programme/sessions/") +
                encodeURIComponent(record.sessionId)
              }
              className="member-row -mx-2 flex min-h-12 items-center gap-2 px-2 py-4 text-cuw-navy"
            >
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold [overflow-wrap:anywhere]">
                  {record.title}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <time
                    dateTime={record.startsAt}
                    className="text-sm text-cuw-secondary"
                  >
                    {formatCommunityDate(record.startsAt, language, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                  <span
                    className={cn(
                      "rounded-full px-2 py-1 text-sm font-medium",
                      record.status === "present"
                        ? "bg-cuw-green-soft text-cuw-green"
                        : "bg-cuw-red-soft text-cuw-red-text",
                    )}
                  >
                    {record.status === "present" ? label.present : label.absent}
                  </span>
                </div>
              </div>
              <ChevronRight
                size={20}
                aria-hidden
                className="shrink-0 text-cuw-secondary"
              />
            </ScheduleLink>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ProgrammeAttendancePage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const resource = useProgrammeResource(communityApi.listAttendance, true);
  useScheduleScroll(!!resource.result);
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
