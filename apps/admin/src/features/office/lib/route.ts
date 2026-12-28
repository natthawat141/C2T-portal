import type { OfficeContext, WorkSession, PageKey } from "@c2t/types/office";
import type { Query } from "./context";
import { links } from "./navigation";

export const routeParams = () => new URLSearchParams(location.search);
export function readRoute(context: OfficeContext): Query {
  const url = routeParams();
  const view = url.get("view") as PageKey;
  if (!context.pages.includes(view)) return { view: context.pages[0] };
  return {
    view,
    ...Object.fromEntries(
      [
        "id",
        "event",
        "tab",
        "filter",
        "from",
        "query",
        "sort",
        "start",
        "end",
        "group",
        "owner",
        "kind",
        "section",
        "recordTab",
      ].flatMap((k) => (url.get(k) ? [[k, url.get(k)]] : [])),
    ),
  };
}
export function rememberRoute(
  context: OfficeContext,
  route: Query,
  replace = false,
) {
  const url = new URL(location.href);
  url.search = "";
  for (const [key, value] of Object.entries({
    cohort: context.cohort,
    grant: context.grant,
    ...route,
  }))
    if (value) url.searchParams.set(key, value);
  history[replace ? "replaceState" : "pushState"]({}, "", url);
  document.title = links[route.view][0] + " · C2T Workspace";
}
export function chooseContext(session: WorkSession) {
  const url = routeParams(),
    grant = url.get("grant"),
    cohort = url.get("cohort");
  if (cohort || grant)
    return session.contexts.find(
      (context) =>
        (!cohort || context.cohort === cohort) &&
        (!grant || context.grant === grant),
    );
  return session.contexts.length === 1 || session.contexts[0]?.role === "M"
    ? session.contexts[0]
    : undefined;
}
