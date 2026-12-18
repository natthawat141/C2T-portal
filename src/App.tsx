import { lazy, Suspense } from "react";
import { MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { Toaster } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChooseLanguageFirst } from "@/components/pickers/LanguagePickerContent";
import { LanguageProvider } from "@/i18n";
import AccessStatusPage from "@/pages/access/AccessStatusPage";
import ApprovedWelcomePage from "@/pages/access/ApprovedWelcomePage";
import LoginHelpPage from "@/pages/access/LoginHelpPage";
import LoginLanguagePage from "@/pages/access/LoginLanguagePage";
import LoginPage from "@/pages/access/LoginPage";
import VerifyPage from "@/pages/access/VerifyPage";
import { RequireApproved } from "@/pages/onboarding/RequireApproved";
import { OnboardingProvider } from "@/state/onboarding";
import { SessionProvider } from "@/state/session";

const MemberPortalLayout = lazy(
  () => import("@/components/layout/MemberPortalLayout"),
);
const MemberChatWorkspace = lazy(async () => ({
  default: (await import("@/components/chat/MemberChatWorkspace"))
    .MemberChatWorkspace,
}));
const HomePage = lazy(async () => ({
  default: (await import("@/pages/member")).HomePage,
}));
const ProgrammeDocumentsPage = lazy(async () => ({
  default: (await import("@/pages/member")).ProgrammeDocumentsPage,
}));
const ProgrammePage = lazy(async () => ({
  default: (await import("@/pages/member")).ProgrammePage,
}));
const ProgrammeSessionPage = lazy(async () => ({
  default: (await import("@/pages/member")).ProgrammeSessionPage,
}));
const ProgrammeReflectionPage = lazy(async () => ({
  default: (await import("@/pages/member")).ProgrammeReflectionPage,
}));
const EventsPage = lazy(async () => ({
  default: (await import("@/pages/member")).EventsPage,
}));
const EventDetailPage = lazy(async () => ({
  default: (await import("@/pages/member")).EventDetailPage,
}));
const FeedPage = lazy(async () => ({
  default: (await import("@/pages/member")).FeedPage,
}));
const MemberProfilePage = lazy(async () => ({
  default: (await import("@/pages/member/NetworkPages")).MemberProfilePage,
}));
const FriendsPage = lazy(async () => ({
  default: (await import("@/pages/member/NetworkPages")).FriendsPage,
}));
const UpdatesPage = lazy(() => import("@/pages/member/UpdatesPage"));
const AccountPage = lazy(async () => ({
  default: (await import("@/pages/member")).AccountPage,
}));
const MemberCardPage = lazy(async () => ({
  default: (await import("@/pages/member")).MemberCardPage,
}));
const ProgrammeAttendancePage = lazy(async () => ({
  default: (await import("@/pages/member")).ProgrammeAttendancePage,
}));
const GroupPage = lazy(async () => ({
  default: (await import("@/pages/member")).GroupPage,
}));
const MembersPage = lazy(async () => ({
  default: (await import("@/pages/member")).MembersPage,
}));
const SettingsPage = lazy(() => import("@/pages/member/SettingsPage"));
const SupportPage = lazy(() => import("@/pages/support/SupportPage"));
const CareerPickerPage = lazy(
  () => import("@/pages/onboarding/CareerPickerPage"),
);
const DataPurposePage = lazy(
  () => import("@/pages/onboarding/DataPurposePage"),
);
const GenderPickerPage = lazy(
  () => import("@/pages/onboarding/GenderPickerPage"),
);
const GenderSelfPage = lazy(() => import("@/pages/onboarding/GenderSelfPage"));
const OnboardingBasicPage = lazy(
  () => import("@/pages/onboarding/OnboardingBasicPage"),
);
const OnboardingDonePage = lazy(
  () => import("@/pages/onboarding/OnboardingDonePage"),
);
const OnboardingInterestsPage = lazy(
  () => import("@/pages/onboarding/OnboardingInterestsPage"),
);
const OnboardingLanguagePage = lazy(
  () => import("@/pages/onboarding/OnboardingLanguagePage"),
);
const OnboardingPrivacyPage = lazy(
  () => import("@/pages/onboarding/OnboardingPrivacyPage"),
);
const OnboardingReviewPage = lazy(
  () => import("@/pages/onboarding/OnboardingReviewPage"),
);
const OnboardingWorkPage = lazy(
  () => import("@/pages/onboarding/OnboardingWorkPage"),
);
const PausePage = lazy(() => import("@/pages/onboarding/PausePage"));
const ResumePage = lazy(() => import("@/pages/onboarding/ResumePage"));
const ReturningPage = lazy(() => import("@/pages/onboarding/ReturningPage"));
const SaveErrorPage = lazy(() => import("@/pages/onboarding/SaveErrorPage"));

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <LanguageProvider>
            <SessionProvider>
              <OnboardingProvider>
                <BrowserRouter>
                  <Suspense
                    fallback={
                      <div className="grid min-h-dvh place-items-center">
                        <Spinner />
                      </div>
                    }
                  >
                    <Routes>
                      <Route
                        path="/"
                        element={<Navigate to="/login" replace />}
                      />
                      <Route
                        path="/login"
                        element={
                          <ChooseLanguageFirst>
                            <LoginPage />
                          </ChooseLanguageFirst>
                        }
                      />
                      <Route
                        path="/login/language"
                        element={<LoginLanguagePage />}
                      />
                      <Route path="/login/help" element={<LoginHelpPage />} />
                      <Route path="/verify" element={<VerifyPage />} />
                      <Route
                        path="/status/pending"
                        element={<AccessStatusPage status="pending" />}
                      />
                      <Route
                        path="/status/not-invited"
                        element={<AccessStatusPage status="not_invited" />}
                      />
                      <Route
                        path="/status/suspended"
                        element={<AccessStatusPage status="suspended" />}
                      />
                      <Route
                        path="/welcome"
                        element={<ApprovedWelcomePage />}
                      />

                      <Route
                        path="/onboarding/basic"
                        element={
                          <RequireApproved>
                            <ChooseLanguageFirst>
                              <OnboardingBasicPage />
                            </ChooseLanguageFirst>
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/gender"
                        element={
                          <RequireApproved>
                            <GenderPickerPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/gender/self"
                        element={
                          <RequireApproved>
                            <GenderSelfPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/language"
                        element={
                          <RequireApproved>
                            <OnboardingLanguagePage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/work"
                        element={
                          <RequireApproved>
                            <OnboardingWorkPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/career"
                        element={
                          <RequireApproved>
                            <CareerPickerPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/interests"
                        element={
                          <RequireApproved>
                            <OnboardingInterestsPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/privacy"
                        element={
                          <RequireApproved>
                            <OnboardingPrivacyPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/data-purpose"
                        element={
                          <RequireApproved>
                            <DataPurposePage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/review"
                        element={
                          <RequireApproved>
                            <OnboardingReviewPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/done"
                        element={
                          <RequireApproved>
                            <OnboardingDonePage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/save-error"
                        element={
                          <RequireApproved>
                            <SaveErrorPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/pause"
                        element={
                          <RequireApproved>
                            <PausePage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/resume"
                        element={
                          <RequireApproved>
                            <ResumePage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        path="/onboarding/returning"
                        element={
                          <RequireApproved>
                            <ReturningPage />
                          </RequireApproved>
                        }
                      />
                      <Route
                        element={
                          <RequireApproved>
                            <MemberPortalLayout />
                          </RequireApproved>
                        }
                      >
                        <Route path="/home" element={<HomePage />} />
                        <Route path="/programme" element={<ProgrammePage />} />
                        <Route
                          path="/programme/sessions/:sessionId"
                          element={<ProgrammeSessionPage />}
                        />
                        <Route
                          path="/programme/documents"
                          element={<ProgrammeDocumentsPage />}
                        />
                        <Route
                          path="/programme/attendance"
                          element={<ProgrammeAttendancePage />}
                        />
                        <Route
                          path="/programme/reflection"
                          element={<ProgrammeReflectionPage />}
                        />
                        <Route path="/events" element={<EventsPage />} />
                        <Route
                          path="/events/:eventId"
                          element={<EventDetailPage />}
                        />
                        <Route path="/account/edit" element={<AccountPage />} />
                        <Route path="/updates" element={<UpdatesPage />} />
                        <Route path="/friends" element={<FriendsPage />} />
                        <Route
                          path="/members/:memberId"
                          element={<MemberProfilePage />}
                        />
                        <Route path="/feed" element={<FeedPage />} />
                        <Route path="/account" element={<AccountPage />} />
                        <Route
                          path="/account/settings"
                          element={<SettingsPage />}
                        />
                        <Route
                          path="/account/card"
                          element={<MemberCardPage />}
                        />
                        <Route
                          path="/me"
                          element={<Navigate to="/account" replace />}
                        />
                        <Route path="/group" element={<GroupPage />} />
                        <Route path="/members" element={<MembersPage />} />
                        <Route path="/support" element={<SupportPage />} />
                        <Route
                          path="/chats/:threadId?"
                          element={<MemberChatWorkspace />}
                        />
                      </Route>
                      <Route
                        path="*"
                        element={<Navigate to="/login" replace />}
                      />
                    </Routes>
                  </Suspense>
                </BrowserRouter>
                <Toaster
                  position="top-center"
                  offset={{ top: 16 }}
                  mobileOffset={{ top: 58 }}
                  theme="light"
                  richColors
                />
              </OnboardingProvider>
            </SessionProvider>
          </LanguageProvider>
        </TooltipProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
