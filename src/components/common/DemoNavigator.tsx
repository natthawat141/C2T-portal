import { useState } from "react";
import { LayoutGrid } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { authApi, type AccessStatus } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { useOnboarding } from "@/state/onboarding";
import { useSession } from "@/state/session";

export function DemoNavigator({
  variant = "light",
}: {
  variant?: "light" | "compact";
}) {
  const { t } = useI18n();
  const { setPendingContact, seedDemoAccess, clearSession } = useSession();
  const { draft, hydrateDraft } = useOnboarding();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(false);

  type DemoItem = {
    label: string;
    path: string;
    status?: AccessStatus;
    completed?: boolean;
  };

  async function go(item: DemoItem) {
    setOpening(true);
    try {
      if (item.path === "/login") {
        await clearSession();
      } else if (item.path === "/verify") {
        const pending = await authApi.requestOtp("alex@demo.com");
        setPendingContact(pending.contact, pending.contactMasked);
      } else {
        const resume = item.path === "/onboarding/resume";
        const result = await seedDemoAccess(item.status, {
          contact: resume ? "pause@demo" : undefined,
          onboardingCompleted: item.completed,
        });
        const existing = result.existingDraft;
        hydrateDraft(
          resume
            ? { ...(existing ?? draft), step: "work", pausedAtStep: "work" }
            : existing,
          result.profile?.registeredName,
        );
      }
      setOpen(false);
      navigate(item.path);
    } catch {
      toast.error(t.common.requestError);
    } finally {
      setOpening(false);
    }
  }

  const groups: Array<{ title: string; items: DemoItem[] }> = [
    {
      title: t.demoNav.groups.access,
      items: [
        { label: t.demoNav.items.login, path: "/login" },
        { label: t.demoNav.items.verify, path: "/verify" },
        {
          label: t.demoNav.items.pending,
          path: "/status/pending",
          status: "pending",
        },
        {
          label: t.demoNav.items.notInvited,
          path: "/status/not-invited",
          status: "not_invited",
        },
        {
          label: t.demoNav.items.suspended,
          path: "/status/suspended",
          status: "suspended",
        },
        { label: t.demoNav.items.welcome, path: "/welcome" },
      ],
    },
    {
      title: t.demoNav.groups.onboarding,
      items: [
        { label: t.demoNav.items.basic, path: "/onboarding/basic" },
        { label: t.demoNav.items.work, path: "/onboarding/work" },
        { label: t.demoNav.items.interests, path: "/onboarding/interests" },
        { label: t.demoNav.items.privacy, path: "/onboarding/privacy" },
        { label: t.demoNav.items.review, path: "/onboarding/review" },
        {
          label: t.demoNav.items.done,
          path: "/onboarding/done",
          completed: true,
        },
      ],
    },
    {
      title: t.demoNav.groups.recovery,
      items: [
        { label: t.demoNav.items.saveError, path: "/onboarding/save-error" },
        { label: t.demoNav.items.resume, path: "/onboarding/resume" },
        {
          label: t.demoNav.items.returning,
          path: "/onboarding/returning",
          completed: true,
        },
      ],
    },
    {
      title: t.demoNav.groups.portal,
      items: [
        { label: t.demoNav.items.home, path: "/home", completed: true },
        { label: t.demoNav.items.chats, path: "/chats", completed: true },
      ],
    },
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={variant === "compact" ? "sm" : "sm"}
          aria-label={t.demoNav.trigger}
          className={cn(
            "px-2.5",
            variant === "compact" ? "h-9 text-[12px]" : "h-9 px-3 text-[13px]",
          )}
        >
          <LayoutGrid
            data-icon="inline-start"
            className="size-3.5 text-slate-500"
          />
          <span className={variant === "compact" ? "hidden sm:inline" : ""}>
            {t.demoNav.trigger}
          </span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 flex flex-col overflow-hidden gap-0"
      >
        <SheetHeader className="shrink-0 px-6 pt-6 pb-4 border-b border-border text-left">
          <div className="flex items-center gap-2">
            <SheetTitle className="text-[18px] text-cuw-navy">
              {t.demoNav.title}
            </SheetTitle>
            <Badge className="bg-blue-50 text-primary border-blue-200/70 text-[11px]">
              Demo
            </Badge>
          </div>
          <SheetDescription className="text-[13px] leading-[19px]">
            {t.demoNav.subtitle}
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0 overflow-hidden px-6 py-4">
          <div className="flex flex-col gap-5 pb-6">
            {groups.map((group, idx) => (
              <div key={group.title} className="flex flex-col gap-2">
                {idx > 0 && <Separator className="mb-2" />}
                <p className="m-0 text-[12px] font-semibold text-muted-foreground tracking-wide">
                  {group.title}
                </p>
                <div className="flex flex-col gap-1.5">
                  {group.items.map((item) => {
                    const isCurrent = location.pathname === item.path;
                    return (
                      <Button
                        key={item.path}
                        type="button"
                        variant={isCurrent ? "secondary" : "ghost"}
                        onClick={() => go(item)}
                        disabled={opening}
                        className={cn(
                          "w-full justify-between h-10 px-3 rounded-[8px] text-[13px] font-medium",
                          isCurrent
                            ? "bg-[#F1F4F8] text-cuw-navy font-semibold border border-[var(--border-hairline)]"
                            : "text-foreground",
                        )}
                      >
                        <span className="truncate">{item.label}</span>
                        {isCurrent && (
                          <span className="text-[11px] font-semibold text-primary shrink-0">
                            Active
                          </span>
                        )}
                      </Button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
