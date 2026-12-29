import { officeMode } from "@/api/officeSession";
import { lazy, Suspense } from "react";
import { useTouchFeedback } from "@/hooks/useTouchFeedback";
import { MotionConfig } from "motion/react";
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
} from "react-router";
import { UnsavedChangesGuard } from "@/components/common/UnsavedChangesGuard";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { Toaster } from "@/components/ui/sonner";
import { PortalLoading } from "@/components/common/SessionScreen";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FirstVisit } from "@/features/onboarding/components/FirstVisit";
import { LanguageProvider } from "@/i18n";
import AccessStatusPage from "@/features/access/pages/AccessStatusPage";
import ApprovedWelcomePage from "@/features/access/pages/ApprovedWelcomePage";
import LoginHelpPage from "@/features/access/pages/LoginHelpPage";
import LoginLanguagePage from "@/features/access/pages/LoginLanguagePage";
import { RequireApproved } from "@/features/access/components/RequireApproved";
import { OnboardingProvider } from "@/features/onboarding/state/onboarding";
import { SessionProvider } from "@/state/session";
// Keep entry styles after the appearance picker and before the global theme overrides.
import "@/features/onboarding/components/AdaptivePortalLayout.css";

const OfficeLearning = lazy(
  () => import("@/features/schedule/pages/OfficeLearning"),
);
const QrPage = lazy(() => import("@/features/qr/pages/QrPage"));
const LoginPage = lazy(() =>
  import.meta.env.MODE === "portal" || officeMode
    ? import("@/features/access/pages/OfficeLogin")
    : import.meta.env.MODE === "worker-preview"
      ? import("@/features/access/pages/PreviewEntry")
      : import("@/features/access/pages/LoginPage"),
);
const VerifyPage =
  import.meta.env.MODE === "portal" || officeMode
    ? LoginPage
    : lazy(() => import("@/features/access/pages/VerifyPage"));
const MemberPortalLayout = lazy(() => import("./layout/MemberPortalLayout"));
const MemberChatWorkspace = lazy(async () => ({
  default: officeMode
    ? (await import("@/features/chat/office/OfficeChatPage")).OfficeChatPage
    : (await import("@/features/chat/pages/MemberChatWorkspace"))
        .MemberChatWorkspace,
}));
const HomePage = lazy(async () => ({
  default: (await import("./MemberPages")).HomePage,
}));
const ProgrammeDocumentsPage = lazy(async () => ({
  default: (await import("./MemberPages")).ProgrammeDocumentsPage,
}));
const ProgrammePage = lazy(async () => ({
  default: (await import("./MemberPages")).ProgrammePage,
}));
const ProgrammeSessionPage = lazy(async () => ({
  default: (await import("./MemberPages")).ProgrammeSessionPage,
}));
const ProgrammeReflectionPage = lazy(async () => ({
  default: (await import("./MemberPages")).ProgrammeReflectionPage,
}));
const EventsPage = lazy(async () => ({
  default: (await import("./MemberPages")).EventsPage,
}));
const EventDetailPage = lazy(async () => ({
  default: (await import("./MemberPages")).EventDetailPage,
}));
const FeedPage = lazy(async () => ({
  default: (await import("./MemberPages")).FeedPage,
}));
const MemberProfilePage = lazy(async () => ({
  default: (await import("@/features/network/pages/NetworkPages"))
    .MemberProfilePage,
}));
const FriendsPage = lazy(async () => ({
  default: (await import("@/features/network/pages/NetworkPages")).FriendsPage,
}));
const UpdatesPage = lazy(
  () => import("@/features/notifications/pages/UpdatesPage"),
);
const AccountPage = lazy(async () => ({
  default: (await import("./MemberPages")).AccountPage,
}));
const MemberGuide = lazy(() => import("@/features/guide/pages/MemberGuide"));
const MemberCardPage = lazy(async () => ({
  default: (await import("./MemberPages")).MemberCardPage,
}));
const ProgrammeAttendancePage = lazy(async () => ({
  default: (await import("./MemberPages")).ProgrammeAttendancePage,
}));
const GroupPage = lazy(async () => ({
  default: (await import("./MemberPages")).GroupPage,
}));
const MembersPage = lazy(async () => ({
  default: (await import("./MemberPages")).MembersPage,
}));
const SettingsPage = lazy(
  () => import("@/features/account/pages/SettingsPage"),
);
const SupportPage = lazy(() => import("@/features/support/pages/SupportPage"));
const CareerPickerPage = lazy(
  () => import("@/features/onboarding/pages/CareerPickerPage"),
);
const DataPurposePage = lazy(
  () => import("@/features/onboarding/pages/DataPurposePage"),
);
const GenderPickerPage = lazy(
  () => import("@/features/onboarding/pages/GenderPickerPage"),
);
const GenderSelfPage = lazy(
  () => import("@/features/onboarding/pages/GenderSelfPage"),
);
const OnboardingBasicPage = lazy(
  () => import("@/features/onboarding/pages/OnboardingBasicPage"),
);
const OnboardingDonePage = lazy(
  () => import("@/features/onboarding/pages/OnboardingDonePage"),
);
const OnboardingInterestsPage = lazy(
  () => import("@/features/onboarding/pages/OnboardingInterestsPage"),
);
const OnboardingLanguagePage = lazy(
  () => import("@/features/onboarding/pages/OnboardingLanguagePage"),
);
const OnboardingReviewPage = lazy(
  () => import("@/features/onboarding/pages/OnboardingReviewPage"),
);
const OnboardingWorkPage = lazy(
  () => import("@/features/onboarding/pages/OnboardingWorkPage"),
);
const PausePage = lazy(() => import("@/features/onboarding/pages/PausePage"));
const ResumePage = lazy(() => import("@/features/onboarding/pages/ResumePage"));
const ReturningPage = lazy(
  () => import("@/features/onboarding/pages/ReturningPage"),
);
const SaveErrorPage = lazy(
  () => import("@/features/onboarding/pages/SaveErrorPage"),
);

function PortalFrame() {
  return (
    <ErrorBoundary>
      <SessionProvider>
        <OnboardingProvider>
          <UnsavedChangesGuard>
            <Suspense fallback={<PortalLoading />}>
              <Outlet />
            </Suspense>
          </UnsavedChangesGuard>
          <Toaster
            position="top-center"
            offset={{ top: 16 }}
            mobileOffset={{ top: 58 }}
            theme="light"
            richColors
          />
        </OnboardingProvider>
      </SessionProvider>
    </ErrorBoundary>
  );
}

function createMemberRoutes() {
  return createRoutesFromElements(
    <Route element={<PortalFrame />}>
      <Route
        path="/"
        element={<Navigate to={officeMode ? "/home" : "/login"} replace />}
      />
      <Route
        path="/login"
        element={
          officeMode ? (
            <LoginPage />
          ) : (
            <FirstVisit>
              <LoginPage />
            </FirstVisit>
          )
        }
      />
      <Route path="/login/language" element={<LoginLanguagePage />} />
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
        element={
          officeMode ? (
            <LoginPage />
          ) : (
            <FirstVisit>
              <ApprovedWelcomePage />
            </FirstVisit>
          )
        }
      />

      <Route
        path="/onboarding/basic"
        element={
          <RequireApproved>
            <FirstVisit>
              <OnboardingBasicPage />
            </FirstVisit>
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
            <Navigate to="/onboarding/review" replace />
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
          element={
            officeMode ? (
              <Navigate to="/office/surveys" replace />
            ) : (
              <ProgrammeReflectionPage />
            )
          }
        />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:eventId" element={<EventDetailPage />} />
        <Route path="/account/edit" element={<AccountPage />} />
        {officeMode && (
          <Route path="/account/contact" element={<OfficeLearning />} />
        )}
        <Route path="/updates" element={<UpdatesPage />} />
        <Route
          path="/friends"
          element={
            officeMode ? <Navigate to="/members" replace /> : <FriendsPage />
          }
        />
        <Route path="/members/:memberId" element={<MemberProfilePage />} />
        <Route
          path="/feed"
          element={
            import.meta.env.MODE === "portal" ? (
              <Navigate to="/members" replace />
            ) : (
              <FeedPage />
            )
          }
        />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/account/settings" element={<SettingsPage />} />
        <Route
          path="/account/qr"
          element={officeMode ? <OfficeLearning /> : <QrPage />}
        />
        {officeMode &&
          ["surveys", "scores", "checkin"].map((key) => (
            <Route
              key={key}
              path={"/office/" + key}
              element={<OfficeLearning />}
            />
          ))}
        <Route path="/account/guide" element={<MemberGuide />} />
        <Route path="/account/card" element={<MemberCardPage />} />
        <Route path="/me" element={<Navigate to="/account" replace />} />
        <Route path="/group" element={<GroupPage />} />
        <Route path="/members" element={<MembersPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/chats/:threadId?" element={<MemberChatWorkspace />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Route>,
  );
}

const router = createBrowserRouter(createMemberRoutes());

export default function App() {
  useTouchFeedback();
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <LanguageProvider>
            <RouterProvider router={router} />
          </LanguageProvider>
        </TooltipProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
