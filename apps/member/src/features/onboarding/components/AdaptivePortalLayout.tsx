import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import type { OnboardingStep } from "@/api/types";
import { isLocalDemo } from "@/api/portal";
import { useAppearance } from "@/appearance/useAppearance";
import editorial from "@/assets/art/sino-thai-editorial-panel.png";
import wordmark from "@c2t/brand/c2t-wordmark.svg";
import { DemoNavigator } from "./DemoNavigator";
import { EntryLanguageSwitcher } from "./LanguagePickerContent";
import { RouteTransition } from "@/components/common/RouteTransition";
import { LiveMemberPreviewCard } from "./LiveMemberPreviewCard";
import { DraftStatus } from "./DraftStatus";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

const steps: OnboardingStep[] = ["basic", "work", "interests", "review"];

export function AdaptivePortalLayout({
  variant,
  navTitle,
  mobileArtwork,
  onBack,
  activeStepperKey,
  onNavigateStep,
  showLanguage = true,
  showLivePreview = true,
  panelImage = editorial,
  contentWidth = "default",
  footer,
  children,
}: {
  variant: "access" | "welcome" | "onboarding";
  navTitle: string;
  mobileArtwork?: string;
  onBack?: () => void;
  activeStepperKey?: OnboardingStep;
  onNavigateStep?: (step: OnboardingStep) => void;
  showLanguage?: boolean;
  showLivePreview?: boolean;
  panelImage?: string;
  contentWidth?: "default" | "wide";
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const current = activeStepperKey ? steps.indexOf(activeStepperKey) + 1 : 0;
  const progress = (current / steps.length) * 100;
  const welcome = variant === "welcome";
  const access = variant !== "onboarding";
  const showArtwork = useAppearance() === "classic" || welcome;
  const showDemo =
    import.meta.env.DEV && isLocalDemo && params.get("demo") === "1";

  const back = onBack && (
    <Button
      type="button"
      aria-label={t.common.back}
      onClick={onBack}
      variant="ghost"
      className="min-h-11 min-w-11 gap-1 px-0 text-base text-cuw-blue sm:pr-2"
    >
      <ChevronLeft aria-hidden="true" className="size-[22px]" />
      <span>{t.common.back}</span>
    </Button>
  );

  const headerBar = (
    <div
      className={cn(
        "c2t-entry-bar flex min-h-14 items-center gap-2",
        access
          ? "px-4 md:min-h-20 md:px-8"
          : "mx-auto max-w-6xl px-3 md:min-h-[72px] md:px-6",
      )}
      data-back={onBack ? true : undefined}
      data-setup-step={activeStepperKey}
      data-demo={showDemo || undefined}
    >
      {onBack && <div className={cn(!access && "md:hidden")}>{back}</div>}
      <img
        src={wordmark}
        alt={t.brand}
        className={cn(
          "min-w-0 object-contain",
          access ? "h-7 md:hidden" : "h-6 sm:h-8",
        )}
      />
      {activeStepperKey && (
        <span className="text-center font-semibold text-cuw-navy sm:hidden">
          {t.common.progressLabel}
        </span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
        {welcome && showLanguage && <EntryLanguageSwitcher />}
        {showDemo && <DemoNavigator variant="compact" />}
        {activeStepperKey && (
          <span className="pe-2 text-base font-medium tabular-nums text-cuw-blue">
            {current} / {steps.length}
          </span>
        )}
      </div>
    </div>
  );

  if (access)
    return (
      <div
        className={cn(
          "c2t-access min-h-dvh bg-white md:grid md:grid-cols-[46%_minmax(0,1fr)] lg:grid-cols-2",
          welcome && "c2t-welcome",
        )}
      >
        {showArtwork && (
          <aside className="relative hidden h-dvh bg-cuw-blue-soft md:sticky md:top-0 md:block">
            <img
              src={panelImage}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
            <img
              src={wordmark}
              alt={t.brand}
              className="absolute top-[11%] left-1/2 w-[clamp(106px,10vw,162px)] -translate-x-1/2"
            />
          </aside>
        )}
        <div className="c2t-access-stage flex min-w-0 flex-col md:min-h-dvh">
          <header>{headerBar}</header>
          {showArtwork && mobileArtwork && (
            <img
              src={mobileArtwork}
              alt=""
              className={cn(
                "w-full object-cover md:hidden",
                mobileArtwork === editorial
                  ? "h-[clamp(145px,26svh,270px)] object-[50%_60%]"
                  : "h-[clamp(175px,31svh,305px)] object-[50%_60%]",
              )}
            />
          )}
          <main
            aria-label={navTitle}
            className={cn(
              "mx-auto w-full px-5 pb-9 sm:px-9 md:my-auto md:pt-6 md:pb-20",
              contentWidth === "wide" ? "max-w-[588px]" : "max-w-[528px]",
              !mobileArtwork && "pt-[clamp(2rem,9svh,7rem)]",
            )}
          >
            <RouteTransition>{children}</RouteTransition>
            {showLanguage && !welcome && (
              <div className="mt-3 flex justify-center">
                <EntryLanguageSwitcher />
              </div>
            )}
          </main>
          {footer && (
            <footer className="mx-auto flex w-full max-w-[528px] flex-col gap-2 p-5 sm:px-9">
              {footer}
            </footer>
          )}
        </div>
      </div>
    );

  return (
    <div className="c2t-setup flex h-dvh flex-col overflow-hidden bg-white md:h-auto md:min-h-dvh md:overflow-visible md:bg-cuw-surface">
      <header className="relative z-10 shrink-0 border-b bg-white md:sticky md:top-0">
        <div className="md:hidden">
          {headerBar}
          {activeStepperKey && (
            <div className="c2t-setup-progress">
              <Progress
                aria-label={t.common.progressLabel}
                value={progress}
                className="h-[3px] rounded-none"
              />
            </div>
          )}
        </div>
        <div className="mx-auto hidden min-h-[72px] w-full max-w-6xl items-center justify-between gap-4 px-6 md:flex">
          {back}
          {activeStepperKey && (
            <nav
              aria-label={t.common.progressLabel}
              className="flex flex-wrap items-center gap-5 lg:gap-7"
            >
              {steps.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  disabled={!onNavigateStep}
                  aria-current={key === activeStepperKey ? "step" : undefined}
                  onClick={() => onNavigateStep?.(key)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 text-base text-cuw-secondary aria-[current=step]:font-semibold aria-[current=step]:text-cuw-blue hover:text-cuw-blue"
                >
                  <span
                    className={cn(
                      "grid size-7 place-items-center rounded-full border text-sm tabular-nums",
                      key === activeStepperKey
                        ? "border-primary bg-primary text-white"
                        : "border-slate-300 bg-white",
                    )}
                  >
                    {i + 1}
                  </span>
                  {t.stepNames[key]}
                </button>
              ))}
            </nav>
          )}
          {showDemo && <DemoNavigator variant="compact" />}
        </div>
      </header>
      <div className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col md:px-6 md:py-6">
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col md:w-full md:self-center",
            showLivePreview
              ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,34%)] lg:items-start lg:gap-6"
              : "max-w-3xl",
          )}
        >
          <div className="c2t-setup-form flex min-h-0 flex-1 flex-col overflow-hidden md:rounded-2xl md:border md:bg-white md:shadow-[0_8px_35px_#18365908]">
            <main
              aria-label={navTitle}
              className="min-h-0 flex-1 overflow-y-auto md:overflow-visible"
            >
              <div className="c2t-setup-content px-5 py-5 md:p-8">
                <RouteTransition>{children}</RouteTransition>
              </div>
            </main>
            {activeStepperKey && <DraftStatus />}
            {footer && (
              <footer className="flex shrink-0 flex-row-reverse items-center gap-3 border-t bg-white px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:px-8 md:py-5">
                {footer}
              </footer>
            )}
          </div>
          {showLivePreview && <LiveMemberPreviewCard />}
        </div>
      </div>
    </div>
  );
}
