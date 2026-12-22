import { lazy } from "react";
import { isLocalDemo } from "@c2t/api-client";

export const Workspace =
  import.meta.env.DEV && isLocalDemo
    ? lazy(() => import("@/features/demo/pages/DemoWorkspace"))
    : lazy(() => import("./ConnectedAdmin"));
