import { Component, lazy, Suspense, type ReactNode } from "react";
import { Loader } from "@mantine/core";
import { useOffice } from "../lib/context";
import { Button, Empty } from "../components/Controls";
const Team = lazy(() => import("./Team").then((m) => ({ default: m.Team })));
const Chats = lazy(() => import("./Chat").then((m) => ({ default: m.Chats })));
const Tasks = lazy(() => import("./Tasks").then((m) => ({ default: m.Tasks })));
const AssistantPage = lazy(() => import("./AssistantPage"));
const Knowledge = lazy(() => import("./Knowledge"));
const Work = lazy(() =>
  import("./Work").then((module) => ({ default: module.Work })),
);
const Portal = lazy(() =>
  import("./Portal").then((module) => ({ default: module.Portal })),
);
const Staff = lazy(() =>
  import("./Security").then((module) => ({ default: module.Staff })),
);
const Permissions = lazy(() =>
  import("./Security").then((module) => ({ default: module.Permissions })),
);
const Audit = lazy(() =>
  import("./Security").then((module) => ({ default: module.Audit })),
);
const Notices = lazy(() =>
  import("./Communication").then((module) => ({ default: module.Notices })),
);
const Surveys = lazy(() =>
  import("./Surveys").then((module) => ({ default: module.Surveys })),
);
const Community = lazy(() =>
  import("./Communication").then((module) => ({ default: module.Community })),
);
const Cohorts = lazy(() =>
  import("./Cohorts").then((module) => ({ default: module.Cohorts })),
);
const Cards = lazy(() =>
  import("./Cohorts").then((module) => ({ default: module.Cards })),
);
const Report = lazy(() =>
  import("./Report").then((module) => ({ default: module.Report })),
);
const Scores = lazy(() =>
  import("./Scores").then((module) => ({ default: module.Scores })),
);
const Reviews = lazy(() =>
  import("./Scores").then((module) => ({ default: module.Reviews })),
);
const Attendance = lazy(() =>
  import("./Attendance").then((module) => ({ default: module.Attendance })),
);
const Groups = lazy(() =>
  import("./Groups").then((module) => ({ default: module.Groups })),
);
const Network = lazy(() =>
  import("./Network").then((module) => ({ default: module.Network })),
);
const Deals = lazy(() =>
  import("./Deals").then((module) => ({ default: module.Deals })),
);
const Needs = lazy(() =>
  import("./Deals").then((module) => ({ default: module.Needs })),
);
const Cases = lazy(() =>
  import("./Cases").then((module) => ({ default: module.Cases })),
);
const ContactHistory = lazy(() =>
  import("./Cases").then((module) => ({ default: module.ContactHistory })),
);
const Schedule = lazy(() =>
  import("./Schedule").then((module) => ({ default: module.Schedule })),
);
const Invitations = lazy(() =>
  import("./Schedule").then((module) => ({ default: module.Invitations })),
);
const Members = lazy(() =>
  import("./Members").then((module) => ({ default: module.Members })),
);
const Queue = lazy(() =>
  import("./Queue").then((module) => ({ default: module.Queue })),
);
class WorkspaceError extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <Empty
          title="เปิดพื้นที่งานนี้ไม่ได้"
          hint="ลองเปิดอีกครั้ง หรือเลือกงานอื่นในเมนู"
          action={
            <Button onClick={() => window.location.reload()}>โหลดอีกครั้ง</Button>
          }
        />
      );
    return this.props.children;
  }
}
export function Page() {
  return (
    <WorkspaceError>
      <Suspense
        fallback={
          <div role="status" className="empty">
            <Loader color="gray" size="sm" />
            <small>กำลังเปิดงาน</small>
          </div>
        }
      >
        <CurrentPage />
      </Suspense>
    </WorkspaceError>
  );
}
function CurrentPage() {
  const { q, d } = useOffice();
  switch (q.view) {
    case "team":
      return <Team />;
    case "chats":
      return <Chats />;
    case "tasks":
      return <Tasks />;
    case "ai":
      return (
        <AssistantPage
          key={JSON.stringify([
            d.context.id,
            d.context.grant,
            d.context.role,
            d.cohort.id,
          ])}
        />
      );
    case "knowledge":
      return <Knowledge />;
    case "work":
      return <Work />;
    case "members":
    case "alumni":
      return <Members />;
    case "queue":
      return <Queue />;
    case "schedule":
      return <Schedule />;
    case "invitations":
      return <Invitations />;
    case "cases":
      return <Cases />;
    case "history":
      return <ContactHistory />;
    case "network":
      return <Network />;
    case "deals":
      return <Deals />;
    case "needs":
      return <Needs />;
    case "groups":
      return <Groups />;
    case "attendance":
      return <Attendance />;
    case "scores":
      return <Scores />;
    case "reviews":
      return <Reviews />;
    case "cohorts":
      return <Cohorts />;
    case "cards":
      return <Cards />;
    case "report":
      return <Report />;
    case "notices":
      return <Notices />;
    case "surveys":
      return <Surveys />;
    case "community":
      return <Community />;
    case "staff":
      return <Staff />;
    case "permissions":
      return <Permissions />;
    case "audit":
      return <Audit />;
    case "portal":
      return <Portal />;
  }
}
