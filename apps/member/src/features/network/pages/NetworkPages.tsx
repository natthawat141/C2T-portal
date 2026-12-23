import { capabilities } from "@/api/capabilities";
import { officeMode } from "@/api/officeSession";
import type { ReactNode } from "react";
import {
  ProfileCover,
  ProfileLinks,
  CardViewer,
} from "@/features/account/public";
import { chatApi, PortalApiError } from "@/api/portal";
import {
  useOpenDetail,
  useScheduleScroll,
} from "@/components/layout/ScheduleScroll";
import { useMemberDetails } from "../hooks/useMemberDetails";
import { useCallback, useState } from "react";
import { Navigate, useParams } from "react-router";
import {
  BriefcaseBusiness,
  MapPin,
  GraduationCap,
  BadgeCheck,
  Ellipsis,
  Flag,
  MessageCircle,
  Ban,
  UserPlus,
  UserMinus,
  UserRoundCheck,
} from "lucide-react";
import {
  communityApi,
  type DirectoryMember,
  type RelationshipAction,
  type DirectoryMemberProfile,
} from "@/api/community";
import { PersonAvatar } from "@/components/common/PersonAvatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { socialCopy } from "@/i18n/social";
import { CommunityHeader, MemberList } from "../components/CommunityContent";
import { FeedEntry } from "@/features/feed/public";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";
import { SocialDialog, ReportDialog } from "@/components/common/SocialDialog";

function RelationshipButtons({
  member,
  reload,
  compact = false,
  card,
}: {
  member: DirectoryMember;
  reload: () => void;
  compact?: boolean;
  card?: ReactNode;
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
      <div
        className={
          compact
            ? "flex flex-wrap items-center justify-center gap-2 [&_button]:min-h-11 [&_button]:rounded-full"
            : "mt-4 flex flex-wrap gap-2 [&>button]:min-h-12 [&>button]:min-w-[6.5rem] [&>button]:flex-1 [&>button]:rounded-2xl [&>button]:px-2 [&>button]:text-[15px] max-[360px]:[&>button_svg]:hidden"
        }
      >
        {state === "blocked" ? (
          <Button disabled={busy} onClick={() => act("unblock")}>
            {t.unblock}
          </Button>
        ) : (
          <>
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
            {capabilities.memberChat && !compact && member.canMessage && (
              <Button
                variant={
                  state === "none" || state === "incoming"
                    ? "secondary"
                    : "default"
                }
                disabled={busy}
                onClick={() => act("chat")}
              >
                <MessageCircle />
                {copy.openChat}
              </Button>
            )}
            {card}
          </>
        )}
      </div>
      {!compact && state !== "blocked" && (
        <Button
          className="absolute top-1.5 right-4 rounded-full bg-cuw-surface sm:right-6"
          variant="ghost"
          size="icon"
          disabled={busy}
          aria-label={t.options}
          onClick={() => setDialog("options")}
        >
          <Ellipsis />
        </Button>
      )}
      {!dialog && warning}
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
                {capabilities.memberChat && (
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
  if (officeMode) return <Navigate to="/members" replace />;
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
  const details = useMemberDetails();
  const { career, location, profileBio, position } = details(member);
  const [showStatus, setShowStatus] = useState(false);
  const blocked = member.relationship === "blocked";
  return (
    <>
      <section className="bg-white [overflow-wrap:anywhere]">
        {!blocked && <ProfileCover form={member} compact />}
        <div className="relative px-4 pb-5 sm:px-6">
          <div className="flex items-end justify-between gap-2">
            <PersonAvatar
              name={member.displayName}
              src={blocked ? undefined : member.avatarUrl}
              className={
                blocked
                  ? "mt-4 size-20 text-xl"
                  : "relative -mt-9 size-[88px] text-2xl ring-4 ring-white"
              }
            />
            {!blocked && member.relationship === "friends" && (
              <span className="mr-14 flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-cuw-secondary">
                <UserRoundCheck aria-hidden className="size-[18px]" />
                {t.connected}
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-0.5">
            <h2 className="min-w-0 text-[26px] leading-9 font-semibold">
              {member.displayName}
            </h2>
            {!officeMode && !blocked && member.cohortLabel && (
              <button
                type="button"
                aria-label={t.verified}
                className="grid size-11 shrink-0 place-items-center rounded-full text-cuw-blue hover:bg-cuw-blue-soft"
                onClick={() => setShowStatus(true)}
              >
                <BadgeCheck
                  className="size-[23px] fill-cuw-blue text-white"
                  aria-hidden
                />
              </button>
            )}
          </div>
          {blocked ? (
            <p className="mt-1 text-cuw-secondary">{t.blockedHint}</p>
          ) : (
            <>
              {showStatus && (
                <SocialDialog
                  title={t.verified}
                  close={() => setShowStatus(false)}
                  cancel={t.done}
                >
                  {t.verifiedHint}
                  {member.memberNumber && !member.studentCard && (
                    <p className="text-cuw-secondary [overflow-wrap:anywhere]">
                      {communityCopy[language].memberNumber} ·{" "}
                      {member.memberNumber}
                    </p>
                  )}
                </SocialDialog>
              )}
              {(position || member.organization) && (
                <p className="text-[17px] leading-6">
                  {[position, member.organization].filter(Boolean).join(" · ")}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[15px] leading-6 text-cuw-secondary [&>span]:flex [&>span]:items-center [&>span]:gap-1.5 [&_svg]:shrink-0">
                {member.cohortLabel && (
                  <span>
                    <GraduationCap size={18} aria-hidden />
                    {t.cohort} {member.cohortLabel}
                  </span>
                )}
                {location && (
                  <span>
                    <MapPin size={16} aria-hidden />
                    {location}
                  </span>
                )}
              </div>
            </>
          )}
          {!officeMode && (
            <RelationshipButtons
              member={member}
              reload={reload}
              card={
                member.relationship === "friends" &&
                member.studentCard && (
                  <CardViewer card={member.studentCard} friend />
                )
              }
            />
          )}
          {capabilities.memberChat && !blocked && !member.canMessage && (
            <p className="mt-2 text-sm text-cuw-secondary">{t.cross}</p>
          )}
          {!blocked && <ProfileLinks links={member.socialLinks} />}
        </div>
      </section>
      {!blocked && (profileBio || career || member.industry) && (
        <section className="space-y-2 border-t-[6px] border-cuw-surface bg-white px-4 py-4 [overflow-wrap:anywhere] sm:px-6">
          <h2 className="text-lg font-semibold">
            {profileBio ? t.about : t.career}
          </h2>
          {profileBio && (
            <p className="leading-7 whitespace-pre-wrap">{profileBio}</p>
          )}
          {(career || member.industry) && (
            <p className="flex items-center gap-2 text-[15px] text-cuw-secondary">
              <BriefcaseBusiness className="size-[17px] shrink-0" aria-hidden />
              {profileBio && <span className="sr-only">{t.career}</span>}
              {[career, member.industry].filter(Boolean).join(" · ")}
            </p>
          )}
        </section>
      )}
      {!blocked && member.recent.length > 0 && (
        <section>
          <h2 className="border-t-[6px] border-cuw-surface bg-white px-4 pt-4 pb-1 text-lg font-semibold sm:px-6">
            {t.recent}
          </h2>
          {member.recent.map((post) => (
            <FeedEntry key={post.id} post={post} />
          ))}
        </section>
      )}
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
    <div className="network-profile mx-auto w-full max-w-[660px] bg-white text-cuw-navy">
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
