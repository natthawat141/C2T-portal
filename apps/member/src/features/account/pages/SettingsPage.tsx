import { capabilities } from "@/api/capabilities";
import { officeMode } from "@/api/officeSession";
import { AppearancePicker } from "@/appearance/AppearancePicker";
import { chatApi, type ChatThread } from "@/api/portal";
import { ScheduleBack } from "@/components/layout/ScheduleLink";
import { useMemberGroup, visibleRooms } from "@/state/useMemberGroup";
import { alertLabels } from "@/i18n/notifications";
import { useAlerts, type AlertPrefs } from "@/features/notifications/public";
import { roomTitle } from "@/i18n/memberChat";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Bell,
  ChevronRight,
  CircleHelp,
  LockKeyhole,
  LogOut,
  Phone,
  UserRoundPen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { LuxuryLanguageSwitcher } from "@/components/common/LuxuryLanguageSwitcher";
import { Switch } from "@/components/ui/switch";
import { useSession } from "@/state/session";
import { useI18n } from "@/i18n";
import { accountCopy } from "@/i18n/account";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { CommunityPanel } from "@/components/common/CommunityPanel";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

function RoomToggle({ thread }: { thread: ChatThread }) {
  const { language } = useI18n();
  const [muted, setMuted] = useState(thread.muted);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  async function change(checked: boolean) {
    setStatus("saving");
    try {
      const updated = await chatApi.setMuted(thread.id, !checked);
      setMuted(updated.muted);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }
  return (
    <li>
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-1">
        <span className="min-w-0 break-words">
          {roomTitle(thread, language)}
        </span>
        <Switch
          className="me-1"
          checked={!muted}
          disabled={status === "saving"}
          onCheckedChange={change}
        />
      </label>
      {status === "error" && (
        <p role="alert" className="text-cuw-red-text">
          {communityCopy[language].saveError}
        </p>
      )}
    </li>
  );
}

function AlertSettings() {
  const { language } = useI18n();
  const { prefs, save } = useAlerts();
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#alerts")
      document.getElementById("alerts")?.scrollIntoView({ block: "start" });
  }, [hash]);
  const labels = alertLabels[language];
  const [result, setResult] = useState<"saved" | "error">();
  return (
    <section
      id="alerts"
      className="scroll-mt-20 border-b border-cuw-line pb-5 mb-5"
    >
      <h2 className="text-lg font-semibold">{labels.settings}</h2>
      {(Object.keys(prefs) as (keyof AlertPrefs)[]).map((key) => (
        <label
          key={key}
          className="flex min-h-14 cursor-pointer items-center justify-between gap-2 px-1"
        >
          <span>{labels[key]}</span>
          <Switch
            className="me-1"
            checked={prefs[key]}
            onCheckedChange={(v) => {
              try {
                save({ ...prefs, [key]: v });
                setResult("saved");
              } catch {
                setResult("error");
              }
            }}
          />
        </label>
      ))}
      {result && (
        <p
          role={result === "saved" ? "status" : "alert"}
          className={
            result === "saved"
              ? "pt-2 text-cuw-green"
              : "pt-2 text-cuw-red-text"
          }
        >
          {result === "saved"
            ? labels.saved
            : communityCopy[language].saveError}
        </p>
      )}
    </section>
  );
}
function SignOut() {
  const { language } = useI18n();
  const copy = accountCopy[language];
  const member = memberCopy[language];
  const navigate = useNavigate();
  const { clearSession } = useSession();
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");
  async function signOut() {
    setStatus("pending");
    try {
      await clearSession();
      navigate("/login", { replace: true });
    } catch {
      setStatus("error");
    }
  }
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) setStatus("idle");
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="min-h-12 w-full text-base text-cuw-red-text"
        >
          <LogOut aria-hidden="true" />
          {member.signOut}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="p-6">
        <DialogTitle className="text-xl">{copy.confirm}</DialogTitle>
        <DialogDescription className="text-base">
          {officeMode
            ? {
                th: "กลับมาเข้าสู่ระบบได้ด้วยอีเมลที่ใช้เปิดบัญชี C2T",
                en: "Sign in again with the email you used to activate your C2T account.",
                zh: "可使用激活 C2T 账号时的邮箱重新登录。",
              }[language]
            : copy.hint}
        </DialogDescription>
        {status === "error" && (
          <p role="alert" className="text-cuw-red-text">
            {member.signOutFailed}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={status === "pending"}
            >
              {copy.cancel}
            </Button>
          </DialogClose>
          <Button
            onClick={signOut}
            className="min-h-11"
            disabled={status === "pending"}
          >
            {member.signOut}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function SettingsPage() {
  const { language } = useI18n();
  const copy = accountCopy[language];
  const community = communityCopy[language];
  const { group } = useMemberGroup();
  const threads = useProgrammeResource(chatApi.listThreads);
  const row = "flex min-h-14 items-center gap-3 font-medium text-cuw-navy";
  return (
    <div className="member-settings mx-auto w-full max-w-2xl space-y-4 text-cuw-navy">
      <header className="flex items-center gap-1">
        <ScheduleBack
          iconOnly
          fallback="/account"
          label={community.backToAccount}
        />
        <h1 className="text-[22px] font-semibold">{copy.settings}</h1>
      </header>
      <AppearancePicker />
      <CommunityPanel>
        <div className="settings-links -my-2">
          {[
            {
              url: officeMode
                ? "/account/edit"
                : "/account#profile-displayName",
              icon: UserRoundPen,
              label: copy.edit,
            },
            ...(officeMode
              ? [
                  {
                    url: "/account/contact",
                    icon: Phone,
                    label: copy.rmContact,
                  },
                ]
              : []),
            {
              url: "/account#profile-visibility",
              icon: LockKeyhole,
              label: community.visibility,
            },
            {
              url: "/support",
              icon: CircleHelp,
              label: memberCopy[language].openHelpCenter,
            },
          ]
            .filter(
              (x) => !officeMode || x.url !== "/account#profile-visibility",
            )
            .map(({ url, icon: Icon, label }) => (
              <Link
                to={url}
                key={url}
                state={{ from: "settings" }}
                className={row}
              >
                <Icon size={20} aria-hidden="true" />
                {label}
                <ChevronRight
                  size={18}
                  className="ms-auto"
                  aria-hidden="true"
                />
              </Link>
            ))}
          <LuxuryLanguageSwitcher rowLabel={community.language} />
        </div>
      </CommunityPanel>
      {!capabilities.connected && (
        <CommunityPanel label={copy.alerts}>
          <AlertSettings />
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Bell size={20} aria-hidden="true" />
            {copy.alerts}
          </h2>
          <p className="mt-2 text-[15px] leading-6 text-cuw-secondary">
            {copy.alertsHint}
          </p>
          <ResourceBody resource={threads}>
            {(rooms) => (
              <ul className="mt-3 divide-y divide-cuw-line">
                {(officeMode
                  ? rooms.filter((r) => r.canMute)
                  : visibleRooms(rooms, group)
                ).map((r) => (
                  <RoomToggle key={r.id} thread={r} />
                ))}
              </ul>
            )}
          </ResourceBody>
        </CommunityPanel>
      )}
      <CommunityPanel>
        <h2 className="text-lg font-semibold">{copy.data}</h2>
        <div className="settings-links">
          {(["access", "remove"] as const).map((kind) => (
            <Link to={`/support?data=${kind}`} key={kind} className={row}>
              {copy[kind]}
              <ChevronRight
                className="ms-auto shrink-0"
                size={18}
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </CommunityPanel>
      <SignOut />
    </div>
  );
}
