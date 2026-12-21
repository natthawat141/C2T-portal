import { sqliteMode } from "@/api/portal";
import { useOpenDetail, useScheduleScroll } from "./ScheduleScroll";
import { useMemberDetails } from "./useMemberDetails";
import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  BadgeCheck,
  Ellipsis,
  Flag,
  MessageCircle,
  Ban,
  UserPlus,
  UserMinus,
  UsersRound,
} from "lucide-react";
import {
  communityApi,
  type DirectoryMember,
  type RelationshipAction,
  type DirectoryMemberProfile,
} from "@/api/community";
import { chatApi, PortalApiError } from "@/api/portal";
import { PersonAvatar } from "@/components/chat/ChatAvatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { socialCopy } from "@/i18n/social";
import { CommunityHeader, MemberList } from "./CommunityContent";
import { CardViewer } from "./StudentCard";
import { FeedEntry } from "./FeedPage";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";
import { SocialDialog, ReportDialog } from "./SocialDialog";

function RelationshipButtons({
  member,
  reload,
  compact = false,
}: {
  member: DirectoryMember;
  reload: () => void;
  compact?: boolean;
}) {
  const { language } = useI18n();
  const navigate = useOpenDetail();
  const t = socialCopy[language];
  const copy = communityCopy[language];
  const [dialog, setDialog] = useState<
    "options" | "block" | "cancel" | "report" | "unfriend"
  >();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const close = () => {
    setDialog(undefined);
    setError(false);
  };
  const state = member.relationship;
  async function act(action: RelationshipAction | "chat") {
    setBusy(true);
    setError(false);
    try {
      if (action === "chat") {
        const thread = await chatApi.createDirect(member.id);
        navigate("/chats/" + encodeURIComponent(thread.id));
      } else {
        await communityApi.changeRelationship(member.id, action);
        close();
        reload();
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const warning = error && (
    <p role="alert" className="text-sm text-cuw-red-text">
      {copy.saveError}
    </p>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-2 [&_button]:min-h-11 [&_button]:rounded-full">
        {state === "blocked" ? (
          <Button disabled={busy} onClick={() => act("unblock")}>
            {t.unblock}
          </Button>
        ) : (
          <>
            {state === "friends" && (
              <span className="flex items-center gap-1.5 text-sm text-cuw-secondary">
                <UsersRound className="size-4" />
                {t.connected}
              </span>
            )}
            {state === "none" && (
              <Button onClick={() => act("request")} disabled={busy}>
                <UserPlus />
                {t.request}
              </Button>
            )}
            {state === "outgoing" && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setDialog("cancel")}
              >
                {t.pending}
              </Button>
            )}
            {state === "incoming" && (
              <>
                <Button disabled={busy} onClick={() => act("accept")}>
                  {t.accept}
                </Button>
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => act("decline")}
                >
                  {t.decline}
                </Button>
              </>
            )}
            {!compact && member.canMessage && (
              <Button disabled={busy} onClick={() => act("chat")}>
                <MessageCircle />
                {copy.openChat}
              </Button>
            )}
            {!compact && (
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                aria-label={t.options}
                onClick={() => setDialog("options")}
              >
                <Ellipsis />
              </Button>
            )}
          </>
        )}
        {!dialog && warning}
      </div>
      {dialog === "report" ? (
        <ReportDialog
          kind="members"
          id={member.id}
          name={member.displayName}
          close={close}
        />
      ) : (
        dialog && (
          <SocialDialog
            busy={busy}
            close={close}
            title={dialog === "cancel" ? t.cancelRequest : t[dialog]}
            cancel={dialog === "cancel" ? t.keepRequest : undefined}
          >
            <p className="font-medium">{member.displayName}</p>
            {dialog === "options" ? (
              <>
                {state === "friends" && (
                  <Button
                    variant="outline"
                    onClick={() => setDialog("unfriend")}
                  >
                    <UserMinus />
                    {t.unfriend}
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDialog("block")}>
                  <Ban />
                  {t.block}
                </Button>
                {!sqliteMode && (
                  <Button variant="outline" onClick={() => setDialog("report")}>
                    <Flag />
                    {t.reportMember}
                  </Button>
                )}
              </>
            ) : (
              <>
                <p>
                  {dialog === "cancel"
                    ? t.cancelHint
                    : dialog === "unfriend"
                      ? t.unfriendHint
                      : t.blockHint}
                </p>
                <Button
                  disabled={busy}
                  variant="destructive"
                  onClick={() => act(dialog)}
                >
                  {dialog === "cancel"
                    ? t.cancelRequest
                    : dialog === "unfriend"
                      ? t.unfriend
                      : t.confirmBlock}
                </Button>
                {warning}
              </>
            )}
          </SocialDialog>
        )
      )}
    </>
  );
}
export function FriendsPage() {
  const { language } = useI18n();
  const t = socialCopy[language];
  const resource = useProgrammeResource(communityApi.listMembers);
  useScheduleScroll(!!resource.result);
  return (
    <div className="network-friends mx-auto w-full max-w-5xl text-cuw-navy">
      <CommunityHeader title={t.requests} />
      <ResourceBody resource={resource}>
        {(members) => (
          <div className="px-4">
            {(["incoming", "outgoing", "friends", "blocked"] as const).map(
              (state) => {
                const items = members.filter(
                  (member) => member.relationship === state,
                );
                if (
                  !items.length &&
                  (state === "blocked" || state === "outgoing")
                )
                  return null;
                return (
                  <section key={state} className="space-y-2 py-3">
                    <h2 className="text-lg font-semibold">
                      {state === "friends" ? t.myFriends : t[state]}
                    </h2>
                    {items.length ? (
                      <MemberList
                        items={items}
                        actions={
                          state === "incoming" || state === "outgoing"
                            ? (member) => (
                                <RelationshipButtons
                                  member={member}
                                  compact
                                  reload={resource.retry}
                                />
                              )
                            : undefined
                        }
                      />
                    ) : (
                      <p className="text-sm text-cuw-secondary">
                        {state === "incoming" ? t.empty : t.noFriends}
                      </p>
                    )}
                  </section>
                );
              },
            )}
          </div>
        )}
      </ResourceBody>
    </div>
  );
}

function Profile({
  member,
  reload,
}: {
  member: DirectoryMemberProfile;
  reload: () => void;
}) {
  const { language } = useI18n();
  const t = socialCopy[language];
  const copy = communityCopy[language];
  const details = useMemberDetails();
  const { career, location, profileBio, position } = details(member);
  const [showStatus, setShowStatus] = useState(false);
  const blocked = member.relationship === "blocked";
  return (
    <>
      <section className="space-y-2 bg-linear-to-b from-cuw-blue-soft/70 to-white px-5 py-6 text-center [overflow-wrap:anywhere]">
        <PersonAvatar
          name={member.displayName}
          src={member.avatarUrl}
          className="mx-auto size-[88px] text-xl ring-4 ring-white"
        />
        <h2 className="text-2xl font-semibold">{member.displayName}</h2>
        {blocked ? (
          <p>{t.blockedHint}</p>
        ) : (
          <>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-cuw-blue"
              onClick={() => setShowStatus(true)}
            >
              <BadgeCheck className="size-4" />
              {t.verified} · {t.cohort} {member.cohortLabel}
            </button>
            {showStatus && (
              <SocialDialog
                title={t.verified}
                close={() => setShowStatus(false)}
                cancel={t.done}
              >
                {t.verifiedHint}
              </SocialDialog>
            )}
            <p>{[position, member.organization].filter(Boolean).join(" · ")}</p>
            {location && (
              <p className="text-sm text-cuw-secondary">{location}</p>
            )}
            {member.memberNumber && !member.studentCard && (
              <p className="text-sm text-cuw-secondary">
                {copy.memberNumber} · {member.memberNumber}
              </p>
            )}
          </>
        )}
        <RelationshipButtons member={member} reload={reload} />
        {member.relationship === "friends" && member.studentCard && (
          <CardViewer card={member.studentCard} friend />
        )}
        {!sqliteMode && !blocked && !member.canMessage && (
          <p className="text-sm text-cuw-secondary">{t.cross}</p>
        )}
      </section>
      {profileBio && (
        <section className="space-y-2 border-t border-cuw-line px-5 py-4">
          <h2 className="font-semibold">{t.about}</h2>
          <p className="whitespace-pre-wrap text-cuw-secondary [overflow-wrap:anywhere]">
            {profileBio}
          </p>
        </section>
      )}
      {(career || member.industry) && (
        <section className="space-y-2 border-t border-cuw-line px-5 py-4">
          <h2 className="font-semibold">{t.career}</h2>
          <p className="text-cuw-secondary [overflow-wrap:anywhere]">
            {[career, member.industry].filter(Boolean).join(" · ")}
          </p>
        </section>
      )}
      {member.recent.length > 0 && (
        <section>
          <h2 className="border-t border-cuw-line px-5 py-4 font-semibold">
            {t.recent}
          </h2>
          {member.recent.map((post) => (
            <FeedEntry key={post.id} post={post} />
          ))}
        </section>
      )}
      <Link
        className="mx-5 inline-flex min-h-11 items-center gap-2 text-cuw-blue"
        to={sqliteMode ? "/members" : "/feed"}
      >
        <ArrowLeft className="size-4" />
        {sqliteMode ? copy.members : copy.feed}
      </Link>
    </>
  );
}
export function MemberProfilePage() {
  const { language } = useI18n();
  const { memberId = "" } = useParams();
  const load = useCallback(
    (signal: AbortSignal) => communityApi.getMember(memberId, signal),
    [memberId],
  );
  const resource = useProgrammeResource(load);
  useScheduleScroll(!!resource.result);
  const error =
    resource.result && "error" in resource.result
      ? resource.result.error
      : null;
  const unavailable =
    error instanceof PortalApiError && [403, 404, 410].includes(error.status);
  const message = {
    th: "ไม่สามารถดูโปรไฟล์นี้ได้ในขณะนี้",
    en: "This profile is unavailable.",
    zh: "暂时无法查看此个人资料。",
  }[language];
  return (
    <div className="network-profile mx-auto w-full max-w-[660px] text-cuw-navy">
      <CommunityHeader title={socialCopy[language].profile} />
      {unavailable ? (
        <p role="status" className="px-5 py-6 text-base text-cuw-secondary">
          {message}
        </p>
      ) : (
        <ResourceBody resource={resource}>
          {(member) => <Profile member={member} reload={resource.retry} />}
        </ResourceBody>
      )}
    </div>
  );
}
