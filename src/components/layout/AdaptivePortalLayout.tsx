import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import type { OnboardingStep } from "@/api/types";
import { isLocalDemo } from "@/api/portal";
import editorial from "@/assets/art/sino-thai-editorial-panel.png";
import skyline from "@/assets/art/sino-thai-skyline-hero.png";
import wordmark from "@/assets/brand/c2t-wordmark.svg";
import { DemoNavigator } from "@/components/common/DemoNavigator";
import { PauseSetupButton } from "@/components/pickers/PauseContent";
import { EntryLanguageSwitcher } from "@/components/pickers/LanguagePickerContent";
import { RouteTransition } from "@/components/common/RouteTransition";
import { LiveMemberPreviewCard } from "@/components/onboarding/LiveMemberPreviewCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import "./AdaptivePortalLayout.css";

const steps: OnboardingStep[] = ["basic", "work", "interests", "review"];

export function AdaptivePortalLayout({
  variant,
  navTitle,
  mobileArtwork,
  onBack,
  activeStepperKey,
  onNavigateStep,
  pauseDisabled,
  showLivePreview = true,
  panelImage = editorial,
  contentWidth = "default",
  footer,
  children,
}: {
  variant: "access" | "onboarding";
  navTitle: string;
  mobileArtwork?: string;
  onBack?: () => void;
  activeStepperKey?: OnboardingStep;
  onNavigateStep?: (step: OnboardingStep) => void;
  pauseDisabled?: boolean;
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
  const access = variant === "access";
  const showDemo = isLocalDemo && params.get("demo") === "1";

  const back = onBack && (
    <Button
      type="button"
      aria-label={t.common.back}
      onClick={onBack}
      variant="ghost"
      className="min-h-11 min-w-11 gap-1 px-0 text-base text-cuw-blue sm:pr-2"
    >
      <ChevronLeft aria-hidden="true" className="size-[22px]" />
      {t.common.back}
    </Button>
  );

  const headerBar = (
    <div
      className={cn(
        "c2t-entry-bar flex min-h-16 items-center gap-2",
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
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
        {showDemo && <DemoNavigator variant="compact" />}
        <EntryLanguageSwitcher compact={!!activeStepperKey} />
        {activeStepperKey && (
          <PauseSetupButton step={activeStepperKey} disabled={pauseDisabled} />
        )}
      </div>
    </div>
  );

  if (access)
    return (
      <div className="c2t-access min-h-dvh bg-white md:grid md:grid-cols-[46%_minmax(0,1fr)] lg:grid-cols-2">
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
        <div className="flex min-w-0 flex-col md:min-h-dvh">
          <header>{headerBar}</header>
          {mobileArtwork && (
            <img
              src={mobileArtwork}
              alt=""
              className={cn(
                "w-full object-cover md:hidden",
                mobileArtwork === editorial
                  ? "h-[clamp(152px,28svh,300px)] object-[50%_60%]"
                  : "h-[clamp(185px,34svh,350px)] object-[50%_60%]",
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
        {headerBar}
      </header>
      <div className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col md:px-6 md:pb-12">
        <div className="hidden min-h-[76px] items-center justify-between gap-4 md:flex">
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
        </div>
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col md:w-full md:self-center",
            showLivePreview
              ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,34%)] lg:items-start lg:gap-6"
              : "max-w-3xl",
          )}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:rounded-2xl md:border md:bg-white md:shadow-[0_8px_35px_#18365908]">
            <main
              aria-label={navTitle}
              className="min-h-0 flex-1 overflow-y-auto md:overflow-visible"
            >
              {current > 0 && (
                <div className="relative md:hidden">
                  <img
                    className="absolute inset-0 size-full object-cover object-[center_55%]"
                    src={skyline}
                    alt=""
                  />
                  <div className="c2t-setup-progress relative flex min-h-[86px] flex-col items-start justify-center bg-linear-to-r from-white via-white/40 to-transparent px-5 text-base font-medium text-cuw-blue">
                    {t.common.progressLabel}
                    <span className="text-sm tabular-nums text-cuw-secondary">
                      {current} / {steps.length}
                    </span>
                  </div>
                  <Progress
                    aria-label={t.common.progressLabel}
                    aria-valuenow={progress}
                    value={progress}
                    className="h-1 rounded-none"
                  />
                </div>
              )}
              <div className="c2t-setup-content px-5 py-5 md:p-8">
                <RouteTransition>{children}</RouteTransition>
              </div>
            </main>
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
