import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Contact,
  Files,
  Megaphone,
  Search,
  ShieldCheck,
  Trophy,
  UsersRound,
  X,
} from "lucide-react";
import { Link } from "react-router";
import type { ChatMessage, ChatThread } from "@/api/portal";
import { communityApi, type DirectoryMember } from "@/api/community";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ChatPreferences } from "./ChatPreferences";
import { useI18n } from "@/i18n";
import { memberChatCopy, roomTitle } from "@/i18n/memberChat";
import { ChatAvatar } from "./ChatAvatar";
import { PersonAvatar } from "@/components/common/PersonAvatar";
import { ChatMessageAttachment } from "./ChatMessageRow";
import { chatPath } from "../state/chatDraft";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

export type SettingsView =
  "settings" | "sharedFiles" | "permissions" | "groupPeople";
interface ChatSettingsProps {
  view?: SettingsView;
  thread: ChatThread;
  conciergeId?: string;
  messages: ChatMessage[];
  onView: (view?: SettingsView) => void;
  onSearch: () => void;
  earlier: boolean;
  loading: boolean;
  loadEarlier: () => void;
  earlierError: boolean;
  onUpdate: (thread: ChatThread) => void;
}

export function ChatSettings({
  view,
  thread,
  conciergeId,
  messages,
  onView,
  onSearch,
  onUpdate,
  earlier,
  loading,
  loadEarlier,
  earlierError,
}: ChatSettingsProps) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const subgroup = thread.kind === "subgroup";
  const group = subgroup || thread.kind === "cohort";
  const attachments = messages.flatMap((message) =>
    message.attachment && !message.deletedAt ? [message.attachment] : [],
  );
  const row =
    "flex w-full min-h-14 items-center justify-start gap-3 border-b border-cuw-line text-start text-base font-medium text-cuw-navy hover:text-cuw-blue [&>svg:first-child]:text-cuw-blue";
  return (
    <Sheet
      open={!!view}
      onOpenChange={(open) => {
        if (!open) onView();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[26rem]"
      >
        <SheetHeader className="gap-3">
          <div className="flex items-center gap-2">
            {view && view !== "settings" && (
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label={copy.back}
                onClick={() => onView("settings")}
              >
                <ArrowLeft />
              </Button>
            )}
            <SheetTitle className="flex-1 text-lg text-cuw-navy">
              {view && view !== "settings"
                ? copy[view]
                : group
                  ? copy.groupSettings
                  : copy.settings}
            </SheetTitle>
            <Button
              size="icon-lg"
              variant="ghost"
              aria-label={copy.close}
              onClick={() => onView()}
            >
              <X />
            </Button>
          </div>
          <SheetDescription className="flex items-center gap-3">
            <ChatAvatar thread={thread} />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="block text-base font-semibold text-cuw-navy">
                {roomTitle(thread, language)}
              </span>
              {thread.nickname ? thread.title : copy.kinds[thread.kind]}
              {thread.readOnly && (
                <span className="block">{copy.readOnly}</span>
              )}
            </span>
          </SheetDescription>
        </SheetHeader>
        <div
          key={view}
          className="min-h-0 flex-1 overflow-y-auto border-t border-cuw-line px-5 pb-8"
        >
          {view === "settings" && (
            <>
              <ChatPreferences thread={thread} onUpdate={onUpdate} />
              <button className={row} onClick={onSearch}>
                <Search />
                {copy.searchLoaded}
                <ChevronRight className="ml-auto size-4" />
              </button>
              <button className={row} onClick={() => onView("sharedFiles")}>
                <Files />
                {copy.sharedFiles}
                <ChevronRight className="ml-auto size-4" />
              </button>
              {group && (
                <button className={row} onClick={() => onView("groupPeople")}>
                  <UsersRound />
                  {copy.groupPeople}
                  {thread.participants && (
                    <span className="text-cuw-secondary">
                      {thread.participants.length}
                    </span>
                  )}
                  <ChevronRight className="ml-auto size-4" />
                </button>
              )}
              {group && !thread.participants && (
                <>
                  <Link
                    className={row}
                    to={chatPath("programme-announcements")}
                  >
                    <Megaphone />
                    {copy.announcements}
                    <ChevronRight className="ml-auto size-4" />
                  </Link>
                  <Link className={row} to={subgroup ? "/group" : "/events"}>
                    {subgroup ? <Trophy /> : <Calendar />}
                    {subgroup ? copy.groupInfo : copy.activities}
                    <ChevronRight className="ml-auto size-4" />
                  </Link>
                  <button className={row} onClick={() => onView("permissions")}>
                    <ShieldCheck />
                    {copy.permissions}
                    <ChevronRight className="ml-auto size-4" />
                  </button>
                </>
              )}
              {thread.kind === "direct" && thread.participant && (
                <ViewableProfile
                  memberId={thread.participant.id}
                  className={row}
                />
              )}
              <p className="mt-4 text-sm text-cuw-secondary">{copy.personal}</p>
            </>
          )}
          {view === "sharedFiles" && (
            <>
              {["photos", "files"].map((kind) => {
                const photos = kind === "photos";
                const files = attachments.filter(
                  (file) => file.mimeType.startsWith("image/") === photos,
                );
                return (
                  <section key={kind} className="mt-5">
                    <h3 className="mb-2 text-base font-semibold text-cuw-navy">
                      {photos ? copy.photos : copy.files}
                    </h3>
                    {files.length ? (
                      <ul className="space-y-3">
                        {files.map((attachment) => (
                          <li key={attachment.id}>
                            <ChatMessageAttachment
                              threadId={thread.id}
                              attachment={attachment}
                              available
                            />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-cuw-secondary">
                        {photos ? copy.noPhotos : copy.noFiles}
                      </p>
                    )}
                  </section>
                );
              })}
              {earlier && (
                <Button
                  className="mt-5"
                  variant="outline"
                  disabled={loading}
                  onClick={loadEarlier}
                >
                  {loading ? copy.loadingMessages : copy.loadEarlier}
                </Button>
              )}
              {earlierError && <p role="alert">{copy.earlierError}</p>}
            </>
          )}
          {view === "permissions" && (
            <>
              <ul className="divide-y divide-cuw-line text-base text-cuw-navy">
                {[copy.memberRights, copy.directorRights, copy.adminRights].map(
                  (right) => (
                    <li key={right} className="py-4">
                      {right}
                    </li>
                  ),
                )}
              </ul>
              <p className="text-sm leading-6 text-cuw-secondary">
                {copy.groupRules}
              </p>
              {conciergeId && (
                <Button asChild className="mt-5 min-h-11">
                  <Link to={chatPath(conciergeId)}>{copy.talkToTeam}</Link>
                </Button>
              )}
            </>
          )}
          {view === "groupPeople" &&
            (thread.participants ? (
              <ul className="divide-y divide-cuw-line text-base text-cuw-navy">
                {thread.participants.map((member) => (
                  <li key={member.id} className="flex items-center gap-3 py-3">
                    <PersonAvatar
                      name={member.displayName}
                      src={member.avatarUrl}
                      className="size-10"
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {member.displayName}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <People subgroup={subgroup} />
            ))}
          <Button
            variant="outline"
            className="mt-6 min-h-11 w-full"
            onClick={() => onView()}
          >
            {copy.backChat}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Being able to message someone in this cohort does not grant profile access.
function ViewableProfile({
  memberId,
  className,
}: {
  memberId: string;
  className: string;
}) {
  const { language } = useI18n();
  const directory = useProgrammeResource(communityApi.listMembers, true);
  const visible =
    directory.result &&
    "value" in directory.result &&
    directory.result.value.some(
      (member) => member.id === memberId && member.relationship !== "blocked",
    );
  if (!visible) return null;
  return (
    <ScheduleLink
      className={className}
      to={`/members/${encodeURIComponent(memberId)}`}
    >
      <Contact />
      {memberChatCopy[language].profile}
      <ChevronRight className="ml-auto size-4" />
    </ScheduleLink>
  );
}

function People({ subgroup }: { subgroup: boolean }) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const [people, setPeople] = useState<DirectoryMember[] | null>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const load = subgroup
      ? communityApi.getGroup(signal).then((group) => group?.members ?? null)
      : Promise.all([
          communityApi.listMembers(signal),
          communityApi.getProfile(signal),
        ]).then(([members, profile]) =>
          members.filter(
            (m) =>
              m.cohortLabel === profile.cohortLabel &&
              m.relationship !== "blocked",
          ),
        );
    void load.then(
      (items) => {
        if (!signal.aborted) setPeople(items);
      },
      () => {
        if (!signal.aborted) setPeople(null);
      },
    );
    return () => controller.abort();
  }, [subgroup, attempt]);
  if (people === null)
    return (
      <div role="alert" className="pt-5">
        {copy.membersError}
        <Button
          variant="outline"
          onClick={() => {
            setPeople(undefined);
            setAttempt((n) => n + 1);
          }}
        >
          {copy.retry}
        </Button>
      </div>
    );
  if (!people)
    return (
      <p role="status" className="pt-5">
        {copy.loadingMembers}
      </p>
    );
  return (
    <ul className="divide-y divide-cuw-line text-base text-cuw-navy">
      <li className="py-4">{copy.speakerSelf}</li>
      {people.map((person) => (
        <li key={person.id}>
          <ScheduleLink
            className="flex items-center gap-3 py-3 hover:text-cuw-blue"
            to={`/members/${encodeURIComponent(person.id)}`}
          >
            <PersonAvatar
              name={person.displayName}
              src={person.avatarUrl}
              className="size-10"
            />
            <span className="min-w-0 truncate">{person.displayName}</span>
            <ChevronRight className="ml-auto size-4" />
          </ScheduleLink>
        </li>
      ))}
    </ul>
  );
}
