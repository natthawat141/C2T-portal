import { byId, useOffice, type Query } from "../lib/context";
import { Tabs } from "./Controls";

export function EventNavigation({ event }: { event?: string }) {
  const { d, q, go, can } = useOffice();
  const e = byId(d.meetings, event);
  if (!event || !e || !["done", "published"].includes(e.state)) return null;
  const routes: { route: Query; title: string }[] = [
    { route: { view: "schedule", id: event }, title: "ภาพรวม" },
    { route: { view: "invitations", event }, title: "คำเชิญและรายชื่อ" },
    { route: { view: "attendance", event }, title: "เช็กชื่อ" },
    { route: { view: "surveys", event }, title: "แบบสำรวจ" },
    { route: { view: "scores", event, tab: "individual" }, title: "คะแนน" },
    ...(e.material ||
    e.materialFiles?.length ||
    (!e.mirror && can("event.materials"))
      ? [
          {
            route: { view: "schedule" as const, id: event, kind: "material" },
            title: "เอกสาร",
          },
        ]
      : []),
  ];
  const allowed = routes.filter((r) => d.context.pages.includes(r.route.view));
  if (allowed.length < 2) return null;
  return (
    <Tabs
      active={q.kind === "material" ? "material" : q.view}
      tabs={allowed.map((x) => ({
        id: x.route.kind || x.route.view,
        label: x.title,
      }))}
      onChange={(id) => {
        const target = allowed.find(
          (x) => (x.route.kind || x.route.view) === id,
        );
        if (target) go(target.route);
      }}
    />
  );
}
